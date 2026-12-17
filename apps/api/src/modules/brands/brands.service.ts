import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';

@Injectable()
export class BrandsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async listForUser(userId: string) {
    return this.prisma.brand.findMany({
      where: { userId },
      include: { walletSettings: true, _count: { select: { transactions: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(userId: string, dto: { name: string; domain: string; feeValue?: number; feeType?: string; currency?: string; logoUrl?: string }) {
    const plan = await this.prisma.userPlan.findFirst({
      where: { userId, isActive: true, expiresAt: { gt: new Date() } },
      orderBy: { expiresAt: 'desc' },
    });
    const count = await this.prisma.brand.count({ where: { userId } });
    if (plan && count >= plan.maxBrands) {
      throw new BadRequestException(`Your active plan allows up to ${plan.maxBrands} brands`);
    }

    const apiKey = 'sp_live_' + crypto.randomBytes(20).toString('hex');
    return this.prisma.brand.create({
      data: {
        userId,
        name: dto.name,
        domain: dto.domain,
        apiKey,
        feeValue: dto.feeValue ?? 0,
        feeType: dto.feeType ?? 'percent',
        currency: dto.currency ?? 'BDT',
        logoUrl: dto.logoUrl,
      },
    });
  }

  async rotateKey(userId: string, brandId: string) {
    const brand = await this.prisma.brand.findFirst({ where: { id: brandId, userId } });
    if (!brand) throw new NotFoundException('Brand not found');
    const oldKey = brand.apiKey;
    const newKey = 'sp_live_' + crypto.randomBytes(20).toString('hex');
    const updated = await this.prisma.brand.update({
      where: { id: brandId },
      data: { apiKey: newKey },
    });
    await this.redis.del(`brand:apikey:${oldKey}`);
    return updated;
  }

  async upsertWallet(
    userId: string,
    brandId: string,
    dto: { gatewayCode: string; category: string; accountType: string; accountValue: string; instructions?: string; isActive?: boolean },
  ) {
    const brand = await this.prisma.brand.findFirst({ where: { id: brandId, userId } });
    if (!brand) throw new NotFoundException('Brand not found');

    return this.prisma.userWalletSetting.upsert({
      where: {
        brandId_gatewayCode_accountType: {
          brandId,
          gatewayCode: dto.gatewayCode,
          accountType: dto.accountType || 'personal',
        },
      },
      update: {
        accountValue: dto.accountValue,
        instructions: dto.instructions,
        category: dto.category,
        isActive: dto.isActive ?? true,
      },
      create: {
        userId,
        brandId,
        gatewayCode: dto.gatewayCode,
        category: dto.category,
        accountType: dto.accountType || 'personal',
        accountValue: dto.accountValue,
        instructions: dto.instructions,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async resolveByApiKey(apiKey: string) {
    const cacheKey = `brand:apikey:${apiKey}`;
    const cached = await this.redis.getJson<{ id: string; userId: string; name: string; feeValue: number; feeType: string; currency: string; logoUrl: string | null }>(cacheKey);
    if (cached) return cached;

    const brand = await this.prisma.brand.findFirst({
      where: { apiKey, status: 'ACTIVE', user: { status: 'ACTIVE' } },
    });
    if (!brand) return null;

    const value = {
      id: brand.id,
      userId: brand.userId,
      name: brand.name,
      feeValue: Number(brand.feeValue),
      feeType: brand.feeType,
      currency: brand.currency,
      logoUrl: brand.logoUrl,
    };
    await this.redis.setJson(cacheKey, value, 120);
    return value;
  }
}
