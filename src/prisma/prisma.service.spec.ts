import { describe, it, expect, vi } from 'vitest';

const mockConnect = vi.fn().mockResolvedValue(undefined);
const mockDisconnect = vi.fn().mockResolvedValue(undefined);
const mockPoolEnd = vi.fn().mockResolvedValue(undefined);

vi.mock('pg', () => {
  return {
    Pool: class {
      end = mockPoolEnd;
    },
  };
});

vi.mock('@prisma/adapter-pg', () => {
  return {
    PrismaPg: class {},
  };
});

vi.mock('@prisma/client', () => {
  return {
    PrismaClient: class {
      $connect = mockConnect;
      $disconnect = mockDisconnect;
    },
  };
});

import { PrismaService } from './prisma.service';

describe('PrismaService', () => {
  it('should connect on module init and disconnect on module destroy', async () => {
    const service = new PrismaService();

    await service.onModuleInit();
    expect(mockConnect).toHaveBeenCalledTimes(1);

    await service.onModuleDestroy();
    expect(mockDisconnect).toHaveBeenCalledTimes(1);
    expect(mockPoolEnd).toHaveBeenCalledTimes(1);
  });
});