import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { WalletService } from './wallet.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DepositDto } from './dto/deposit.dto';
import { TransferDto } from './dto/transfer.dto';
import { TransactionQueryDto } from './dto/transaction-query.dto';

@UseGuards(JwtAuthGuard)
@Controller('wallets')
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Get('balance')
  getMyBalance(@Request() req: any) {
    return this.walletService.getBalance(req.user.userId);
  }

  @Get(':userId/balance')
  getUserBalance(@Param('userId') userId: string) {
    return this.walletService.getBalance(userId);
  }

  @Post('deposit')
  deposit(@Request() req: any, @Body() dto: DepositDto) {
    return this.walletService.deposit(req.user.userId, dto);
  }

  @Post('transfer')
  transfer(@Request() req: any, @Body() dto: TransferDto) {
    return this.walletService.transfer(req.user.userId, dto);
  }

  @Get('transactions/top-me')
  getMyTopTransactions(
    @Request() req: any,
    @Query('limit', new DefaultValuePipe(5), ParseIntPipe) limit: number,
  ) {
    return this.walletService.getTopTransactionsByUser(req.user.userId, limit);
  }

  @Get('transactions/top-user/:userId')
  getTopTransactionsByUser(
    @Param('userId') userId: string,
    @Query('limit', new DefaultValuePipe(5), ParseIntPipe) limit: number,
  ) {
    return this.walletService.getTopTransactionsByUser(userId, limit);
  }

  @Get('transactions/top-users')
  getOverallTopUsers(
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ) {
    return this.walletService.getOverallTopTransactingUsers(limit);
  }

  @Get('transactions')
  getAllTransactions(@Query() query: TransactionQueryDto) {
    return this.walletService.getAllTransactionsPaginated(query);
  }
}