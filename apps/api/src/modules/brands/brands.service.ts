import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';

export interface ResolvedBrandAuth {
  id: string;
  userId: string;
  name: string;
  feeValue: number;
  feeType: string;
  currency: string;
  logoUrl: string | null;
  secretKey: string | null;
  allowedIps: string[];
  brandStatus: string;
  userStatus: string;
}

const IP_REGEX = /^(?:(?:\d{1,3}\.){3}\d{1,3}|[a-fA-F0-9:]+)$/;

@Injectable()
export class BrandsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async listForUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, layer: true, rootOwnerId: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const brandOwnerId = user.layer === 'OWNER' ? user.id : user.rootOwnerId || user.id;
    const brands = await this.prisma.brand.findMany({
      where: { userId: brandOwnerId },
      include: {
        walletSettings: {
          where: { userId },
          orderBy: { createdAt: 'desc' },
        },
        _count: { select: { transactions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Sub-layers (Admin / Super Agent / Master Agent) NEVER see VPS IP Whitelist or API/Secret Keys
    if (user.layer !== 'OWNER') {
      return brands.map(({ apiKey: _ak, secretKey: _sk, allowedIps: _ips, ip: _ip, ...safe }) => safe);
    }
    return brands;
  }

  async create(
    userId: string,
    dto: { name: string; domain: string; feeValue?: number; feeType?: string; currency?: string; logoUrl?: string; initialIp?: string },
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { layer: true } });
    if (!user || user.layer !== 'OWNER') {
      throw new ForbiddenException('Only Website Main Owner can create Brands');
    }

    const apiKey = 'bp_live_' + crypto.randomBytes(18).toString('hex');
    const secretKey = 'bp_sec_' + crypto.randomBytes(24).toString('hex');
    const allowedIps: string[] = [];
    if (dto.initialIp && dto.initialIp.trim()) {
      const cleanIp = dto.initialIp.trim().replace(/^::ffff:/, '');
      if (!IP_REGEX.test(cleanIp)) throw new BadRequestException('Invalid VPS IP address format');
      allowedIps.push(cleanIp);
    }

    return this.prisma.brand.create({
      data: {
        userId,
        name: dto.name.trim(),
        domain: dto.domain.trim(),
        ip: allowedIps[0] ?? null,
        apiKey,
        secretKey,
        allowedIps,
        feeValue: dto.feeValue ?? 0,
        feeType: dto.feeType ?? 'percent',
        currency: dto.currency ?? 'BDT',
        logoUrl: dto.logoUrl,
      },
      include: { walletSettings: true },
    });
  }

  async deleteBrand(userId: string, brandId: string) {
    const brand = await this.prisma.brand.findFirst({ where: { id: brandId, userId } });
    if (!brand) throw new NotFoundException('Brand not found');
    await this.prisma.brand.delete({ where: { id: brandId } });
    await this.redis.del(`brand:apikey:${brand.apiKey}`);
    return { deleted: true };
  }

  async rotateKey(userId: string, brandId: string) {
    const brand = await this.prisma.brand.findFirst({ where: { id: brandId, userId } });
    if (!brand) throw new NotFoundException('Brand not found');
    const oldKey = brand.apiKey;
    const newKey = 'bp_live_' + crypto.randomBytes(18).toString('hex');
    const updated = await this.prisma.brand.update({
      where: { id: brandId },
      data: { apiKey: newKey },
    });
    await this.redis.del(`brand:apikey:${oldKey}`);
    return updated;
  }

  async generateSecretKey(userId: string, brandId: string) {
    const brand = await this.prisma.brand.findFirst({ where: { id: brandId, userId } });
    if (!brand) throw new NotFoundException('Brand not found');
    const newSecret = 'bp_sec_' + crypto.randomBytes(24).toString('hex');
    const updated = await this.prisma.brand.update({
      where: { id: brandId },
      data: { secretKey: newSecret },
    });
    await this.redis.del(`brand:apikey:${brand.apiKey}`);
    return updated;
  }

  async addAllowedIp(userId: string, brandId: string, rawIp: string) {
    const brand = await this.prisma.brand.findFirst({ where: { id: brandId, userId } });
    if (!brand) throw new NotFoundException('Brand not found');

    const cleanIp = String(rawIp || '').trim().replace(/^::ffff:/, '');
    if (!cleanIp || !IP_REGEX.test(cleanIp)) {
      throw new BadRequestException('Please enter a valid IPv4 or IPv6 address (e.g. 13.140.68.149)');
    }

    const current = Array.isArray(brand.allowedIps) ? brand.allowedIps : [];
    if (current.includes(cleanIp)) {
      return brand;
    }

    const updated = await this.prisma.brand.update({
      where: { id: brandId },
      data: {
        allowedIps: [...current, cleanIp],
        ip: cleanIp,
      },
    });
    await this.redis.del(`brand:apikey:${brand.apiKey}`);
    return updated;
  }

  async removeAllowedIp(userId: string, brandId: string, rawIp: string) {
    const brand = await this.prisma.brand.findFirst({ where: { id: brandId, userId } });
    if (!brand) throw new NotFoundException('Brand not found');

    const cleanIp = String(rawIp || '').trim().replace(/^::ffff:/, '');
    const next = (brand.allowedIps || []).filter((ip) => ip !== cleanIp);
    const updated = await this.prisma.brand.update({
      where: { id: brandId },
      data: { allowedIps: next, ip: next[0] ?? null },
    });
    await this.redis.del(`brand:apikey:${brand.apiKey}`);
    return updated;
  }

  async upsertWallet(
    userId: string,
    brandId: string,
    dto: { gatewayCode: string; category: string; accountType: string; accountValue: string; instructions?: string; isActive?: boolean },
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, layer: true, rootOwnerId: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const brandOwnerId = user.layer === 'OWNER' ? user.id : user.rootOwnerId || user.id;
    const brand = await this.prisma.brand.findFirst({ where: { id: brandId, userId: brandOwnerId } });
    if (!brand) throw new NotFoundException('Brand not found');

    return this.prisma.userWalletSetting.upsert({
      where: {
        userId_brandId_gatewayCode_accountType: {
          userId,
          brandId,
          gatewayCode: dto.gatewayCode,
          accountType: dto.accountType || 'personal',
        },
      },
      update: {
        accountValue: dto.accountValue.trim(),
        instructions: dto.instructions?.trim() || null,
        category: dto.category,
        isActive: dto.isActive ?? true,
      },
      create: {
        userId,
        brandId,
        gatewayCode: dto.gatewayCode,
        category: dto.category,
        accountType: dto.accountType || 'personal',
        accountValue: dto.accountValue.trim(),
        instructions: dto.instructions?.trim() || null,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async toggleWallet(userId: string, walletId: string) {
    const w = await this.prisma.userWalletSetting.findFirst({ where: { id: walletId, userId } });
    if (!w) throw new NotFoundException('Wallet not found');
    return this.prisma.userWalletSetting.update({
      where: { id: walletId },
      data: { isActive: !w.isActive },
    });
  }

  async deleteWallet(userId: string, walletId: string) {
    const w = await this.prisma.userWalletSetting.findFirst({ where: { id: walletId, userId } });
    if (!w) throw new NotFoundException('Wallet not found');
    await this.prisma.userWalletSetting.delete({ where: { id: walletId } });
    return { deleted: true };
  }

  async invalidateUserBrandCaches(userId: string) {
    const brands = await this.prisma.brand.findMany({ where: { userId }, select: { apiKey: true } });
    for (const b of brands) {
      await this.redis.del(`brand:apikey:${b.apiKey}`);
    }
  }

  async resolveByApiKey(apiKey: string): Promise<ResolvedBrandAuth | null> {
    if (!apiKey) return null;
    const cacheKey = `brand:apikey:${apiKey}`;
    const cached = await this.redis.getJson<ResolvedBrandAuth>(cacheKey);
    if (cached) return cached;

    const brand = await this.prisma.brand.findFirst({
      where: { apiKey },
      include: { user: { select: { status: true } } },
    });
    if (!brand) return null;

    const value: ResolvedBrandAuth = {
      id: brand.id,
      userId: brand.userId,
      name: brand.name,
      feeValue: Number(brand.feeValue),
      feeType: brand.feeType,
      currency: brand.currency,
      logoUrl: brand.logoUrl,
      secretKey: brand.secretKey,
      allowedIps: brand.allowedIps || [],
      brandStatus: brand.status,
      userStatus: brand.user.status,
    };
    await this.redis.setJson(cacheKey, value, 60);
    return value;
  }
}
