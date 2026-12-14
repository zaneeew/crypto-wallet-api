import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DepositDto } from './dto/deposit.dto';
import { TransferDto } from './dto/transfer.dto';
import { TransactionQueryDto } from './dto/transaction-query.dto';

@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  async getBalance(userId: string) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
      include: {
        user: {
          select: { id: true, username: true },
        },
      },
    });

    if (!wallet) {
      throw new NotFoundException('Wallet not found for this user');
    }

    return {
      walletId: wallet.id,
      userId: wallet.user.id,
      username: wallet.user.username,
      balance: Number(wallet.balance),
      currency: wallet.currency,
      updatedAt: wallet.updatedAt,
    };
  }

  async deposit(userId: string, dto: DepositDto) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
    });

    if (!wallet) {
      throw new NotFoundException('Wallet not found');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedWallet = await tx.wallet.update({
        where: { id: wallet.id },
        data: {
          balance: { increment: dto.amount },
        },
      });

      const transaction = await tx.transaction.create({
        data: {
          type: TransactionType.DEPOSIT,
          amount: dto.amount,
          description: dto.description || 'Wallet deposit',
          receiverWalletId: wallet.id,
        },
      });

      return { updatedWallet, transaction };
    });

    return {
      message: 'Deposit successful',
      balance: Number(result.updatedWallet.balance),
      transaction: {
        ...result.transaction,
        amount: Number(result.transaction.amount),
      },
    };
  }

  async transfer(senderUserId: string, dto: TransferDto) {
    const senderWallet = await this.prisma.wallet.findUnique({
      where: { userId: senderUserId },
      include: { user: true },
    });

    if (!senderWallet) {
      throw new NotFoundException('Sender wallet not found');
    }

    if (senderWallet.user.username === dto.toUsername) {
      throw new BadRequestException('Cannot transfer to your own wallet');
    }

    const receiverUser = await this.prisma.user.findUnique({
      where: { username: dto.toUsername },
      include: { wallet: true },
    });

    if (!receiverUser || !receiverUser.wallet) {
      throw new NotFoundException(`Recipient user "${dto.toUsername}" not found`);
    }

    const receiverWalletId = receiverUser.wallet.id;

    const result = await this.prisma.$transaction(async (tx) => {
      const freshSender = await tx.wallet.findUnique({
        where: { id: senderWallet.id },
      });

      if (!freshSender || Number(freshSender.balance) < dto.amount) {
        throw new BadRequestException('Insufficient wallet balance');
      }

      const updatedSender = await tx.wallet.update({
        where: { id: senderWallet.id },
        data: { balance: { decrement: dto.amount } },
      });

      await tx.wallet.update({
        where: { id: receiverWalletId },
        data: { balance: { increment: dto.amount } },
      });

      const transaction = await tx.transaction.create({
        data: {
          type: TransactionType.TRANSFER,
          amount: dto.amount,
          description:
            dto.description ||
            `Transfer from ${senderWallet.user.username} to ${receiverUser.username}`,
          senderWalletId: senderWallet.id,
          receiverWalletId,
        },
      });

      return { updatedSender, transaction };
    });

    return {
      message: 'Transfer successful',
      remainingBalance: Number(result.updatedSender.balance),
      transaction: {
        ...result.transaction,
        amount: Number(result.transaction.amount),
      },
    };
  }

  async getTopTransactionsByUser(userId: string, limit = 5) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
    });

    if (!wallet) {
      throw new NotFoundException('Wallet not found');
    }

    const transactions = await this.prisma.transaction.findMany({
      where: {
        OR: [
          { senderWalletId: wallet.id },
          { receiverWalletId: wallet.id },
        ],
      },
      orderBy: { amount: 'desc' },
      take: limit,
      include: {
        senderWallet: { include: { user: { select: { username: true } } } },
        receiverWallet: { include: { user: { select: { username: true } } } },
      },
    });

    return transactions.map((tx) => ({
      id: tx.id,
      type: tx.type,
      amount: Number(tx.amount),
      description: tx.description,
      sender: tx.senderWallet?.user.username || 'SYSTEM',
      receiver: tx.receiverWallet.user.username,
      createdAt: tx.createdAt,
    }));
  }

  async getOverallTopTransactingUsers(limit = 10) {
    const users = await this.prisma.user.findMany({
      where: { wallet: { isNot: null } },
      select: {
        id: true,
        username: true,
        wallet: {
          select: {
            id: true,
            balance: true,
            sentTransactions: { select: { amount: true } },
            receivedTransactions: { select: { amount: true } },
          },
        },
      },
    });

    const ranked = users
      .map((user) => {
        const sentVolume =
          user.wallet?.sentTransactions.reduce(
            (sum, t) => sum + Number(t.amount),
            0,
          ) || 0;
        const receivedVolume =
          user.wallet?.receivedTransactions.reduce(
            (sum, t) => sum + Number(t.amount),
            0,
          ) || 0;
        const totalTransactions =
          (user.wallet?.sentTransactions.length || 0) +
          (user.wallet?.receivedTransactions.length || 0);

        return {
          userId: user.id,
          username: user.username,
          currentBalance: user.wallet ? Number(user.wallet.balance) : 0,
          totalTransactions,
          totalVolume: sentVolume + receivedVolume,
        };
      })
      .sort((a, b) => b.totalVolume - a.totalVolume)
      .slice(0, limit);

    return ranked;
  }

  async getAllTransactionsPaginated(query: TransactionQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const where: Prisma.TransactionWhereInput = {};

    if (query.type) {
      where.type = query.type;
    }

    if (query.search) {
      where.OR = [
        { description: { contains: query.search, mode: 'insensitive' } },
        {
          senderWallet: {
            user: { username: { contains: query.search, mode: 'insensitive' } },
          },
        },
        {
          receiverWallet: {
            user: { username: { contains: query.search, mode: 'insensitive' } },
          },
        },
      ];
    }

    const [total, items] = await this.prisma.$transaction([
      this.prisma.transaction.count({ where }),
      this.prisma.transaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          senderWallet: { include: { user: { select: { username: true } } } },
          receiverWallet: { include: { user: { select: { username: true } } } },
        },
      }),
    ]);

    return {
      data: items.map((tx) => ({
        id: tx.id,
        type: tx.type,
        amount: Number(tx.amount),
        description: tx.description,
        sender: tx.senderWallet?.user.username || 'SYSTEM',
        receiver: tx.receiverWallet.user.username,
        createdAt: tx.createdAt,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}