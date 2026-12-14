import 'dotenv/config';
import { PrismaClient, Role, TransactionType } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import * as bcrypt from 'bcrypt';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  const adminPassword = await bcrypt.hash('admin123', 10);
  const userPassword = await bcrypt.hash('user123', 10);

  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      password: adminPassword,
      role: Role.ADMIN,
      wallet: { create: { balance: 10000, currency: 'USDT' } },
    },
    include: { wallet: true },
  });

  const alice = await prisma.user.upsert({
    where: { username: 'alice' },
    update: {},
    create: {
      username: 'alice',
      password: userPassword,
      role: Role.USER,
      wallet: { create: { balance: 2500, currency: 'USDT' } },
    },
    include: { wallet: true },
  });

  const bob = await prisma.user.upsert({
    where: { username: 'bob' },
    update: {},
    create: {
      username: 'bob',
      password: userPassword,
      role: Role.USER,
      wallet: { create: { balance: 1750, currency: 'USDT' } },
    },
    include: { wallet: true },
  });

  if (alice.wallet && bob.wallet && admin.wallet) {
    await prisma.transaction.createMany({
      data: [
        {
          type: TransactionType.DEPOSIT,
          amount: 3000,
          description: 'Initial deposit Alice',
          receiverWalletId: alice.wallet.id,
        },
        {
          type: TransactionType.DEPOSIT,
          amount: 1250,
          description: 'Initial deposit Bob',
          receiverWalletId: bob.wallet.id,
        },
        {
          type: TransactionType.TRANSFER,
          amount: 500,
          description: 'Payment for freelance design',
          senderWalletId: alice.wallet.id,
          receiverWalletId: bob.wallet.id,
        },
      ],
    });
  }

  console.log('Seed completed! Admin login -> admin / admin123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });