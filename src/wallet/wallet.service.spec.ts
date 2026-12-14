import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { TransactionType } from '@prisma/client';
import { WalletService } from './wallet.service';
import { PrismaService } from '../prisma/prisma.service';

describe('WalletService', () => {
  let service: WalletService;

  const mockPrisma: any = {
    wallet: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    transaction: {
      create: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
    $transaction: vi.fn((arg: any) => {
      if (typeof arg === 'function') {
        return arg(mockPrisma);
      }
      return Promise.all(arg);
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WalletService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<WalletService>(WalletService);
    vi.clearAllMocks();
  });

  describe('getBalance', () => {
    it('should return user wallet balance', async () => {
      mockPrisma.wallet.findUnique.mockResolvedValue({
        id: 'w-1',
        balance: 250.5,
        currency: 'USDT',
        updatedAt: new Date(),
        user: { id: 'u-1', username: 'alice' },
      });

      const res = await service.getBalance('u-1');
      expect(res.balance).toBe(250.5);
      expect(res.username).toBe('alice');
    });

    it('should throw NotFoundException if wallet does not exist', async () => {
      mockPrisma.wallet.findUnique.mockResolvedValue(null);

      await expect(service.getBalance('u-999')).rejects.toThrow(NotFoundException);
    });
  });

  describe('deposit', () => {
    it('should deposit balance and create transaction', async () => {
      mockPrisma.wallet.findUnique.mockResolvedValue({ id: 'w-1', balance: 100 });
      mockPrisma.wallet.update.mockResolvedValue({ id: 'w-1', balance: 300 });
      mockPrisma.transaction.create.mockResolvedValue({
        id: 'tx-1',
        type: TransactionType.DEPOSIT,
        amount: 200,
      });

      const res = await service.deposit('u-1', { amount: 200, description: 'Top up' });
      expect(res.balance).toBe(300);
      expect(res.transaction.amount).toBe(200);
    });

    it('should throw NotFoundException when depositing to non-existent wallet', async () => {
      mockPrisma.wallet.findUnique.mockResolvedValue(null);

      await expect(service.deposit('u-999', { amount: 100 })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('transfer', () => {
    it('should throw NotFoundException if sender wallet is not found', async () => {
      mockPrisma.wallet.findUnique.mockResolvedValue(null);

      await expect(
        service.transfer('u-999', { toUsername: 'bob', amount: 50 }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException when transferring to self', async () => {
      mockPrisma.wallet.findUnique.mockResolvedValue({
        id: 'w-1',
        balance: 500,
        user: { username: 'alice' },
      });

      await expect(
        service.transfer('u-1', { toUsername: 'alice', amount: 50 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if recipient does not exist', async () => {
      mockPrisma.wallet.findUnique.mockResolvedValue({
        id: 'w-1',
        balance: 500,
        user: { username: 'alice' },
      });
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.transfer('u-1', { toUsername: 'unknown', amount: 50 }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException when transferring with insufficient balance', async () => {
      mockPrisma.wallet.findUnique
        .mockResolvedValueOnce({
          id: 'w-1',
          balance: 50,
          user: { username: 'alice' },
        })
        .mockResolvedValueOnce({
          id: 'w-1',
          balance: 50,
        });

      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'u-2',
        username: 'bob',
        wallet: { id: 'w-2', balance: 0 },
      });

      await expect(
        service.transfer('u-1', { toUsername: 'bob', amount: 100 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should successfully transfer balance between wallets', async () => {
      mockPrisma.wallet.findUnique
        .mockResolvedValueOnce({
          id: 'w-1',
          balance: 500,
          user: { username: 'alice' },
        })
        .mockResolvedValueOnce({
          id: 'w-1',
          balance: 500,
        });

      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'u-2',
        username: 'bob',
        wallet: { id: 'w-2', balance: 100 },
      });

      mockPrisma.wallet.update
        .mockResolvedValueOnce({ id: 'w-1', balance: 350 })
        .mockResolvedValueOnce({ id: 'w-2', balance: 250 });

      mockPrisma.transaction.create.mockResolvedValue({
        id: 'tx-2',
        type: TransactionType.TRANSFER,
        amount: 150,
      });

      const res = await service.transfer('u-1', { toUsername: 'bob', amount: 150 });
      expect(res.remainingBalance).toBe(350);
      expect(res.transaction.amount).toBe(150);
    });
  });

  describe('getTopTransactionsByUser', () => {
    it('should throw NotFoundException if user wallet does not exist', async () => {
      mockPrisma.wallet.findUnique.mockResolvedValue(null);

      await expect(service.getTopTransactionsByUser('u-999')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should return top N transactions for a user', async () => {
      mockPrisma.wallet.findUnique.mockResolvedValue({ id: 'w-1' });
      mockPrisma.transaction.findMany.mockResolvedValue([
        {
          id: 'tx-1',
          type: TransactionType.DEPOSIT,
          amount: 1000,
          description: 'Initial deposit',
          senderWallet: null,
          receiverWallet: { user: { username: 'alice' } },
          createdAt: new Date(),
        },
        {
          id: 'tx-2',
          type: TransactionType.TRANSFER,
          amount: 500,
          description: 'Transfer to bob',
          senderWallet: { user: { username: 'alice' } },
          receiverWallet: { user: { username: 'bob' } },
          createdAt: new Date(),
        },
      ]);

      const res = await service.getTopTransactionsByUser('u-1', 5);
      expect(res).toHaveLength(2);
      expect(res[0].sender).toBe('SYSTEM');
      expect(res[1].sender).toBe('alice');
      expect(res[1].receiver).toBe('bob');
    });
  });

  describe('getOverallTopTransactingUsers', () => {
    it('should rank users by total transaction volume descending', async () => {
      mockPrisma.user.findMany.mockResolvedValue([
        {
          id: 'u-1',
          username: 'alice',
          wallet: {
            id: 'w-1',
            balance: 200,
            sentTransactions: [{ amount: 100 }],
            receivedTransactions: [{ amount: 300 }],
          },
        },
        {
          id: 'u-2',
          username: 'bob',
          wallet: {
            id: 'w-2',
            balance: 900,
            sentTransactions: [{ amount: 500 }],
            receivedTransactions: [{ amount: 1000 }],
          },
        },
      ]);

      const res = await service.getOverallTopTransactingUsers(10);
      expect(res).toHaveLength(2);
      expect(res[0].username).toBe('bob');
      expect(res[0].totalVolume).toBe(1500);
      expect(res[0].totalTransactions).toBe(2);
      expect(res[1].username).toBe('alice');
      expect(res[1].totalVolume).toBe(400);
    });
  });

  describe('getAllTransactionsPaginated', () => {
    it('should return paginated transactions without filters', async () => {
      mockPrisma.transaction.count.mockResolvedValue(1);
      mockPrisma.transaction.findMany.mockResolvedValue([
        {
          id: 'tx-1',
          type: TransactionType.DEPOSIT,
          amount: 500,
          description: 'Deposit',
          senderWallet: null,
          receiverWallet: { user: { username: 'alice' } },
          createdAt: new Date(),
        },
      ]);

      const res = await service.getAllTransactionsPaginated({});
      expect(res.data).toHaveLength(1);
      expect(res.data[0].sender).toBe('SYSTEM');
      expect(res.meta).toEqual({
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
      });
    });

    it('should filter transactions by type and search query', async () => {
      mockPrisma.transaction.count.mockResolvedValue(1);
      mockPrisma.transaction.findMany.mockResolvedValue([
        {
          id: 'tx-2',
          type: TransactionType.TRANSFER,
          amount: 250,
          description: 'Invoice #10',
          senderWallet: { user: { username: 'alice' } },
          receiverWallet: { user: { username: 'bob' } },
          createdAt: new Date(),
        },
      ]);

      const res = await service.getAllTransactionsPaginated({
        page: 1,
        limit: 5,
        type: TransactionType.TRANSFER,
        search: 'alice',
      });

      expect(res.data).toHaveLength(1);
      expect(res.data[0].sender).toBe('alice');
      expect(res.meta.limit).toBe(5);
    });
  });
});