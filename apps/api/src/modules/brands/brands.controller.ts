import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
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
  @IsNumber()
  feeValue?: number;

  @IsOptional()
  @IsString()
  feeType?: string;

  @IsOptional()
  @IsString()
  currency?: string;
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

@ApiTags('Merchant Brands & Wallets')
@ApiBearerAuth()
@UseGuards(MerchantGuard)
@Controller('merchant/brands')
export class BrandsController {
  constructor(private readonly brands: BrandsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.brands.listForUser(user.id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBrandDto) {
    return this.brands.create(user.id, dto);
  }

  @Post(':id/rotate-key')
  rotateKey(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.brands.rotateKey(user.id, id);
  }

  @Post(':id/wallets')
  upsertWallet(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpsertWalletDto) {
    return this.brands.upsertWallet(user.id, id, dto);
  }
}
