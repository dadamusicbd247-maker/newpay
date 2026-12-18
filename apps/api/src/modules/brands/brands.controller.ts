import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, IsString } from 'class-validator';
import { MerchantGuard } from '../auth/auth.guards';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { BrandsService } from './brands.service';

class CreateBrandDto {
  @IsString()
  name!: string;

  @IsString()
  domain!: string;

  @IsOptional()
  @IsString()
  initialIp?: string;

  @IsOptional()
  @IsNumber()
  feeValue?: number;

  @IsOptional()
  @IsString()
  feeType?: string;

  @IsOptional()
  @IsString()
  currency?: string;
}

class IpWhitelistDto {
  @IsString()
  ip!: string;
}

class UpsertWalletDto {
  @IsString()
  gatewayCode!: string;

  @IsString()
  category!: string;

  @IsString()
  accountType!: string;

  @IsString()
  accountValue!: string;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@ApiTags('Client Brands, Security & Wallets')
@ApiBearerAuth()
@UseGuards(MerchantGuard)
@Controller('merchant')
export class BrandsController {
  constructor(private readonly brands: BrandsService) {}

  @Get('brands')
  list(@CurrentUser() user: AuthUser) {
    return this.brands.listForUser(user.id);
  }

  @Post('brands')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBrandDto) {
    return this.brands.create(user.id, dto);
  }

  @Delete('brands/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.brands.deleteBrand(user.id, id);
  }

  @Post('brands/:id/rotate-key')
  rotateKey(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.brands.rotateKey(user.id, id);
  }

  @Post('brands/:id/generate-secret')
  generateSecret(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.brands.generateSecretKey(user.id, id);
  }

  @Post('brands/:id/ips')
  addIp(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: IpWhitelistDto) {
    return this.brands.addAllowedIp(user.id, id, dto.ip);
  }

  @Delete('brands/:id/ips')
  removeIp(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: IpWhitelistDto) {
    return this.brands.removeAllowedIp(user.id, id, dto.ip);
  }

  @Post('brands/:id/wallets')
  upsertWallet(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpsertWalletDto) {
    return this.brands.upsertWallet(user.id, id, dto);
  }

  @Patch('wallets/:walletId/toggle')
  toggleWallet(@CurrentUser() user: AuthUser, @Param('walletId') walletId: string) {
    return this.brands.toggleWallet(user.id, walletId);
  }

  @Delete('wallets/:walletId')
  deleteWallet(@CurrentUser() user: AuthUser, @Param('walletId') walletId: string) {
    return this.brands.deleteWallet(user.id, walletId);
  }
}
