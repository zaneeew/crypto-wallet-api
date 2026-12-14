import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';

describe('AuthService', () => {
  let service: AuthService;

  const mockPrisma = {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  };

  const mockJwtService = {
    signAsync: vi.fn().mockResolvedValue('mock-jwt-token'),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    vi.clearAllMocks();
  });

  it('should register a new user with an empty wallet', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue({
      id: 'user-1',
      username: 'alice',
      role: 'USER',
      createdAt: new Date(),
      wallet: { id: 'wallet-1', balance: 0, currency: 'USDT' },
    });

    const result = await service.register({
      username: 'alice',
      password: 'password123',
    });

    expect(result.user.username).toBe('alice');
    expect(result.user.wallet?.balance).toBe(0);
  });

  it('should throw ConflictException if username already exists', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'user-1', username: 'alice' });

    await expect(
      service.register({ username: 'alice', password: 'password123' }),
    ).rejects.toThrow(ConflictException);
  });

  it('should return access_token on valid login', async () => {
    const hashedPassword = await bcrypt.hash('password123', 10);
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      username: 'alice',
      password: hashedPassword,
      role: 'ADMIN',
      wallet: { id: 'wallet-1', balance: 150 },
    });

    const result = await service.login({
      username: 'alice',
      password: 'password123',
    });

    expect(result.access_token).toBe('mock-jwt-token');
    expect(result.user.balance).toBe(150);
  });

  it('should throw UnauthorizedException on invalid password', async () => {
    const hashedPassword = await bcrypt.hash('password123', 10);
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      username: 'alice',
      password: hashedPassword,
    });

    await expect(
      service.login({ username: 'alice', password: 'wrongpassword' }),
    ).rejects.toThrow(UnauthorizedException);
  });
});