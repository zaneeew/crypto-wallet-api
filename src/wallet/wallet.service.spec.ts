import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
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
    $transaction: vi.fn((cb: any) => cb(mockPrisma)),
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

  it('should deposit balance and create transaction', async () => {
    mockPrisma.wallet.findUnique.mockResolvedValue({ id: 'w-1', balance: 100 });
    mockPrisma.wallet.update.mockResolvedValue({ id: 'w-1', balance: 300 });
    mockPrisma.transaction.create.mockResolvedValue({
      id: 'tx-1',
      type: 'DEPOSIT',
      amount: 200,
    });

    const res = await service.deposit('u-1', { amount: 200 });
    expect(res.balance).toBe(300);
    expect(res.transaction.amount).toBe(200);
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
      type: 'TRANSFER',
      amount: 150,
    });

    const res = await service.transfer('u-1', { toUsername: 'bob', amount: 150 });
    expect(res.remainingBalance).toBe(350);
    expect(res.transaction.amount).toBe(150);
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
});