import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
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

  it('should register a new user with default USER role and empty wallet', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue({
      id: 'user-1',
      username: 'alice',
      role: Role.USER,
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

  it('should register a user with explicit ADMIN role and handle null wallet', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue({
      id: 'user-2',
      username: 'superadmin',
      role: Role.ADMIN,
      createdAt: new Date(),
      wallet: null,
    });

    const result = await service.register({
      username: 'superadmin',
      password: 'password123',
      role: Role.ADMIN,
    });

    expect(result.user.role).toBe(Role.ADMIN);
    expect(result.user.wallet).toBeNull();
  });

  it('should throw ConflictException if username already exists', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'user-1', username: 'alice' });

    await expect(
      service.register({ username: 'alice', password: 'password123' }),
    ).rejects.toThrow(ConflictException);
  });

  it('should return access_token and balance on valid login', async () => {
    const hashedPassword = await bcrypt.hash('password123', 10);
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      username: 'alice',
      password: hashedPassword,
      role: Role.ADMIN,
      wallet: { id: 'wallet-1', balance: 150 },
    });

    const result = await service.login({
      username: 'alice',
      password: 'password123',
    });

    expect(result.access_token).toBe('mock-jwt-token');
    expect(result.user.balance).toBe(150);
  });

  it('should return balance 0 on login if user has no wallet', async () => {
    const hashedPassword = await bcrypt.hash('password123', 10);
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      username: 'alice',
      password: hashedPassword,
      role: Role.USER,
      wallet: null,
    });

    const result = await service.login({
      username: 'alice',
      password: 'password123',
    });

    expect(result.user.balance).toBe(0);
  });

  it('should throw UnauthorizedException when user is not found', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.login({ username: 'unknown', password: 'password123' }),
    ).rejects.toThrow(UnauthorizedException);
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