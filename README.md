# Crypto Wallet REST API (NestJS + Prisma v7 + PostgreSQL)

Backend REST API for a Crypto Wallet application built with **NestJS**, **PostgreSQL**, and **Prisma ORM v7**.

## Tech Stack

- **Framework:** NestJS (Node.js + TypeScript)
- **Database:** PostgreSQL 16
- **ORM:** Prisma v7 (`@prisma/adapter-pg`)
- **Authentication:** JWT (`@nestjs/jwt` + `passport-jwt`)
- **Testing:** Vitest

## Getting Started

### 1. Install Dependencies

\`\`\`bash
npm install
\`\`\`

### 2. Start PostgreSQL & Run Migrations

\`\`\`bash
docker-compose up -d
npx prisma generate
npx prisma migrate dev
\`\`\`

### 3. Seed Sample Data

Creates default admin (`admin` / `admin123`) and sample users (`alice`, `bob`):
\`\`\`bash
npx tsx prisma/seed.ts
\`\`\`

### 4. Run the Application & Tests

\`\`\`bash

# Development mode

npm run start:dev

# Run unit tests

npm run test
\`\`\`

## API Endpoints

| Method | Endpoint                                              | Auth   | Description                                                       |
| :----- | :---------------------------------------------------- | :----- | :---------------------------------------------------------------- |
| `POST` | `/auth/register`                                      | Public | Register new user & create wallet                                 |
| `POST` | `/auth/login`                                         | Public | Login & retrieve JWT token                                        |
| `GET`  | `/wallets/balance`                                    | Bearer | Read authenticated user's wallet balance                          |
| `POST` | `/wallets/deposit`                                    | Bearer | Deposit funds into wallet                                         |
| `POST` | `/wallets/transfer`                                   | Bearer | Atomic transfer between wallets                                   |
| `GET`  | `/wallets/transactions/top-me?limit=5`                | Bearer | List Top N transactions by value for current user                 |
| `GET`  | `/wallets/transactions/top-user/:userId?limit=5`      | Bearer | List Top N transactions by value per user                         |
| `GET`  | `/wallets/transactions/top-users?limit=10`            | Bearer | List overall top transacting users by value                       |
| `GET`  | `/wallets/transactions?page=1&limit=10&search=&type=` | Bearer | Paginated transaction list with search & filter (Admin Dashboard) |
