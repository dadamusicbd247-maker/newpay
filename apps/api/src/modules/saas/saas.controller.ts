import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { IsEmail, IsNumber, IsOptional, IsString, MinLength } from 'class-validator';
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

class CreateSubLayerDto {
  @IsString()
  firstName!: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;

  @IsString()
  agentCode!: string;

  @IsOptional()
  @IsString()
  phone?: string;
}

class ResetSubPasswordDto {
  @IsString()
  @MinLength(6)
  newPassword!: string;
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

  // Chain Layer Management: OWNER -> ADMIN -> SUPER_AGENT -> MASTER_AGENT
  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Get('merchant/layers')
  listSubLayers(@CurrentUser() user: AuthUser) {
    return this.saas.listSubLayers(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Post('merchant/layers')
  createSubLayer(@CurrentUser() user: AuthUser, @Body() dto: CreateSubLayerDto) {
    return this.saas.createSubLayer(user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Post('merchant/layers/:id/toggle')
  toggleSubLayer(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.saas.toggleSubLayerStatus(user.id, id);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Post('merchant/layers/:id/reset-password')
  resetSubLayerPassword(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ResetSubPasswordDto,
  ) {
    return this.saas.resetSubLayerPassword(user.id, id, dto.newPassword);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Delete('merchant/layers/:id')
  deleteSubLayer(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.saas.deleteSubLayer(user.id, id);
  }
}
