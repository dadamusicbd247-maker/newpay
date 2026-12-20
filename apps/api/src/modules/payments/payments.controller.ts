import { Body, Controller, Get, Headers, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, IsString } from 'class-validator';
import { Request } from 'express';
import { MerchantGuard } from '../auth/auth.guards';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { PaymentsService } from './payments.service';

class SubmitCheckoutDto {
  @IsString()
  gatewayCode!: string;

  @IsString()
  category!: string;

  @IsString()
  trxId!: string;

  @IsOptional()
  @IsString()
  proofUrl?: string;
}

class ReviewBankDto {
  @IsBoolean()
  approve!: boolean;
}

class TestPaymentDto {
  @IsString()
  brandId!: string;

  @IsNumber()
  amount!: number;

  @IsOptional()
  @IsString()
  originUrl?: string;
}

function extractCallerIp(req: Request): string {
  const cfIp = String(req.headers['cf-connecting-ip'] || '').trim();
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const realIp = String(req.headers['x-real-ip'] || '').trim();
  const raw = cfIp || fwd || realIp || req.ip || req.socket?.remoteAddress || '';
  return raw.replace(/^::ffff:/, '').trim();
}

@ApiTags('Payments & Checkout')
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @ApiHeader({ name: 'API-KEY', required: true })
  @ApiHeader({ name: 'X-SECRET-KEY', required: true })
  @Post('api/agent-key/create')
  createAgentKey(
    @Headers('api-key') headerKey: string,
    @Headers('x-secret-key') headerSecret: string,
    @Query('api_key') queryKey: string,
    @Body() body: any,
    @Req() req: Request,
  ) {
    const apiKey = body?.api_key || queryKey || headerKey || '';
    const secretKey = headerSecret || body?.secret_key || '';
    return this.payments.createOrGetAgentKey(apiKey, secretKey, extractCallerIp(req), body);
  }

  @ApiHeader({ name: 'API-KEY', required: true })
  @ApiHeader({ name: 'X-SECRET-KEY', required: true })
  @Post('api/agent-key/toggle')
  toggleAgentKey(
    @Headers('api-key') headerKey: string,
    @Headers('x-secret-key') headerSecret: string,
    @Query('api_key') queryKey: string,
    @Body() body: any,
    @Req() req: Request,
  ) {
    const apiKey = body?.api_key || queryKey || headerKey || '';
    const secretKey = headerSecret || body?.secret_key || '';
    return this.payments.toggleAgentKey(apiKey, secretKey, extractCallerIp(req), body);
  }

  @ApiHeader({ name: 'API-KEY', required: true })
  @ApiHeader({ name: 'X-SECRET-KEY', required: true })
  @Post('api/agent-key/list')
  listAgentKeys(
    @Headers('api-key') headerKey: string,
    @Headers('x-secret-key') headerSecret: string,
    @Query('api_key') queryKey: string,
    @Body() body: any,
    @Req() req: Request,
  ) {
    const apiKey = body?.api_key || queryKey || headerKey || '';
    const secretKey = headerSecret || body?.secret_key || '';
    return this.payments.listAgentKeys(apiKey, secretKey, extractCallerIp(req));
  }

  @ApiHeader({ name: 'API-KEY', required: true })
  @ApiHeader({ name: 'X-SECRET-KEY', required: true })
  @Post('api/payment/create')
  createPayment(
    @Headers('api-key') headerKey: string,
    @Headers('x-secret-key') headerSecret: string,
    @Query('api_key') queryKey: string,
    @Body() body: any,
    @Req() req: Request,
  ) {
    const apiKey = body?.api_key || queryKey || headerKey || '';
    const secretKey = headerSecret || body?.secret_key || '';
    return this.payments.createPayment(apiKey, secretKey, extractCallerIp(req), body);
  }

  @ApiHeader({ name: 'API-KEY', required: true })
  @ApiHeader({ name: 'X-SECRET-KEY', required: true })
  @Post('api/payment/verify')
  verifyPayment(
    @Headers('api-key') headerKey: string,
    @Headers('x-secret-key') headerSecret: string,
    @Query('api_key') queryKey: string,
    @Body() body: any,
    @Req() req: Request,
  ) {
    const apiKey = body?.api_key || queryKey || headerKey || '';
    const secretKey = headerSecret || body?.secret_key || '';
    return this.payments.verifyPayment(apiKey, secretKey, extractCallerIp(req), body?.transaction_id);
  }

  @Get('api/checkout/:id')
  getCheckout(@Param('id') id: string) {
    return this.payments.getCheckoutSession(id);
  }

  @Post('api/checkout/:id/submit')
  submitCheckout(@Param('id') id: string, @Body() dto: SubmitCheckoutDto) {
    return this.payments.submitCheckout(id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Post('merchant/test-payment')
  createTestPayment(@CurrentUser() user: AuthUser, @Body() dto: TestPaymentDto) {
    return this.payments.createMerchantTestPayment(user.id, dto.brandId, dto.amount, dto.originUrl || '');
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Get('merchant/transactions')
  listTransactions(@CurrentUser() user: AuthUser) {
    return this.payments.listMerchantTransactions(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Get('merchant/bank-proofs')
  listBankProofs(@CurrentUser() user: AuthUser) {
    return this.payments.listBankProofs(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Post('merchant/bank-proofs/:id/review')
  reviewBank(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ReviewBankDto) {
    return this.payments.reviewBankProof(user.id, id, dto.approve);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Post('merchant/webhooks/:id/resend')
  resendWebhook(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.payments.resendWebhook(user.id, id);
  }
}
