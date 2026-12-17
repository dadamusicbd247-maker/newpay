import { Body, Controller, Get, Headers, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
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

@ApiTags('Payments & Checkout')
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  /** Legacy + v2 Payment Creation */
  @ApiHeader({ name: 'API-KEY', required: true })
  @Post('api/payment/create')
  createPayment(
    @Headers('api-key') headerKey: string,
    @Query('api_key') queryKey: string,
    @Body() body: any,
  ) {
    const apiKey = body?.api_key || queryKey || headerKey || '';
    return this.payments.createPayment(apiKey, body);
  }

  /** Legacy + v2 Payment Verification */
  @ApiHeader({ name: 'API-KEY', required: true })
  @Post('api/payment/verify')
  verifyPayment(
    @Headers('api-key') headerKey: string,
    @Query('api_key') queryKey: string,
    @Body() body: any,
  ) {
    const apiKey = body?.api_key || queryKey || headerKey || '';
    return this.payments.verifyPayment(apiKey, body?.transaction_id);
  }

  /** Public Checkout Session Data */
  @Get('api/checkout/:id')
  getCheckout(@Param('id') id: string) {
    return this.payments.getCheckoutSession(id);
  }

  /** Public Checkout Submission */
  @Post('api/checkout/:id/submit')
  submitCheckout(@Param('id') id: string, @Body() dto: SubmitCheckoutDto) {
    return this.payments.submitCheckout(id, dto);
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
