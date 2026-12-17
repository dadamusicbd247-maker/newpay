import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { IsNumber, IsOptional, IsString } from 'class-validator';
import { MerchantGuard } from '../auth/auth.guards';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { SaasService } from './saas.service';

class CreateInvoiceDto {
  @IsString()
  brandId!: string;

  @IsString()
  customerName!: string;

  @IsString()
  customerEmail!: string;

  @IsOptional()
  @IsString()
  customerPhone?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber()
  amount!: number;
}

class CreateTicketDto {
  @IsString()
  subject!: string;

  @IsString()
  description!: string;
}

@ApiTags('Public & Merchant SaaS')
@Controller()
export class SaasController {
  constructor(
    private readonly saas: SaasService,
    private readonly config: ConfigService,
  ) {}

  @Get('public/landing')
  publicLanding() {
    return this.saas.getPublicLanding();
  }

  @Post('public/invoice/:slug/pay')
  payInvoice(@Param('slug') slug: string) {
    const webUrl = this.config.get<string>('WEB_URL', 'http://localhost:3000');
    return this.saas.payInvoice(slug, webUrl);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Get('merchant/dashboard')
  dashboard(@CurrentUser() user: AuthUser) {
    return this.saas.getMerchantDashboard(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Get('merchant/invoices')
  listInvoices(@CurrentUser() user: AuthUser) {
    return this.saas.listInvoices(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Post('merchant/invoices')
  createInvoice(@CurrentUser() user: AuthUser, @Body() dto: CreateInvoiceDto) {
    return this.saas.createInvoice(user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Get('merchant/plans')
  listPlans(@CurrentUser() user: AuthUser) {
    return this.saas.listPlans(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Post('merchant/plans/:id/subscribe')
  subscribePlan(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.saas.subscribePlan(user.id, id);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Get('merchant/tickets')
  listTickets(@CurrentUser() user: AuthUser) {
    return this.saas.listTickets(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Post('merchant/tickets')
  createTicket(@CurrentUser() user: AuthUser, @Body() dto: CreateTicketDto) {
    return this.saas.createTicket(user.id, user.email, dto.subject, dto.description);
  }
}
