import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsIn, IsNumber, IsOptional, IsString, MinLength } from 'class-validator';
import { AdminGuard } from '../auth/auth.guards';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { AdminService } from './admin.service';

class CreateClientDto {
  @IsString()
  firstName!: string;

  @IsString()
  lastName!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  brandName?: string;

  @IsOptional()
  @IsString()
  brandDomain?: string;

  @IsOptional()
  @IsString()
  initialIp?: string;
}

class UpdateStatusDto {
  @IsIn(['ACTIVE', 'INACTIVE', 'SUSPENDED'])
  status!: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
}

class ResetPasswordDto {
  @IsString()
  @MinLength(6)
  newPassword!: string;
}

class ReplyTicketDto {
  @IsString()
  message!: string;
}

class UpdateGatewayDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  accentColor?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  sortOrder?: number;
}

class CheckoutDesignDto {
  @IsOptional()
  @IsString()
  headerTitle?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string | null;

  @IsOptional()
  @IsString()
  headerBgStart?: string;

  @IsOptional()
  @IsString()
  headerBgEnd?: string;

  @IsOptional()
  @IsString()
  primaryColor?: string;

  @IsOptional()
  @IsIn(['cashier', 'clean', 'gradient', 'minimal'])
  cardStyle?: 'cashier' | 'clean' | 'gradient' | 'minimal';

  @IsOptional()
  @IsIn(['bn-en', 'en', 'bn'])
  language?: 'bn-en' | 'en' | 'bn';

  @IsOptional()
  @IsBoolean()
  showTimer?: boolean;

  @IsOptional()
  @IsBoolean()
  showOrderMeta?: boolean;

  @IsOptional()
  @IsString()
  footerText?: string;

  @IsOptional()
  @IsString()
  customNotice?: string;
}

class SiteBrandingDto {
  @IsOptional()
  @IsString()
  brandName?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string | null;
}

@ApiTags('Owner Control Panel')
@ApiBearerAuth()
@UseGuards(AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('dashboard')
  dashboard() {
    return this.admin.getDashboard();
  }

  @Get('users')
  listUsers() {
    return this.admin.listUsers();
  }

  @Post('users')
  createClient(@Body() dto: CreateClientDto) {
    return this.admin.createClient(dto);
  }

  @Get('users/:id/overview')
  getClientOverview(@Param('id') id: string) {
    return this.admin.getClientOverview(id);
  }

  @Post('users/:id/status')
  setUserStatus(@Param('id') id: string, @Body() dto: UpdateStatusDto) {
    return this.admin.setUserStatus(id, dto.status);
  }

  @Post('users/:id/reset-password')
  resetPassword(@Param('id') id: string, @Body() dto: ResetPasswordDto) {
    return this.admin.resetClientPassword(id, dto.newPassword);
  }

  @Delete('users/:id')
  deleteClient(@Param('id') id: string) {
    return this.admin.deleteClient(id);
  }

  @Get('gateways')
  listGateways() {
    return this.admin.listGateways();
  }

  @Post('gateways/:id/toggle')
  toggleGateway(@Param('id') id: string) {
    return this.admin.toggleGateway(id);
  }

  @Patch('gateways/:id')
  updateGateway(@Param('id') id: string, @Body() dto: UpdateGatewayDto) {
    return this.admin.updateGateway(id, dto);
  }

  @Get('checkout-design')
  getCheckoutDesign() {
    return this.admin.getCheckoutDesign();
  }

  @Post('checkout-design')
  saveCheckoutDesign(@Body() dto: CheckoutDesignDto) {
    return this.admin.saveCheckoutDesign(dto);
  }

  @Get('branding')
  getBranding() {
    return this.admin.getSiteBranding();
  }

  @Post('branding')
  saveBranding(@Body() dto: SiteBrandingDto) {
    return this.admin.saveSiteBranding(dto);
  }

  @Post('devices/:id/toggle')
  toggleDevice(@Param('id') id: string) {
    return this.admin.toggleDeviceStatus(id);
  }

  @Delete('devices/:id')
  deleteDevice(@Param('id') id: string) {
    return this.admin.deleteDeviceByAdmin(id);
  }

  @Get('brands')
  listAllBrands() {
    return this.admin.listAllBrands();
  }

  @Post('brands/:id/toggle')
  toggleBrand(@Param('id') id: string) {
    return this.admin.toggleBrandStatus(id);
  }

  @Post('brands/:id/rotate-key')
  rotateBrandKey(@Param('id') id: string) {
    return this.admin.rotateBrandApiKey(id);
  }

  @Post('brands/:id/rotate-secret')
  rotateBrandSecret(@Param('id') id: string) {
    return this.admin.rotateBrandSecretKey(id);
  }

  @Delete('brands/:id')
  deleteBrand(@Param('id') id: string) {
    return this.admin.deleteBrandByAdmin(id);
  }

  @Get('webhooks')
  listWebhooks() {
    return this.admin.listWebhooks();
  }

  @Get('tickets')
  listTickets() {
    return this.admin.listTickets();
  }

  @Post('tickets/:id/reply')
  replyTicket(@Param('id') id: string, @CurrentUser() adminUser: AuthUser, @Body() dto: ReplyTicketDto) {
    return this.admin.replyTicket(id, adminUser.email, dto.message);
  }
}
