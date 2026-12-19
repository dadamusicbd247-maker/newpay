import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { BrandsService } from '../brands/brands.service';
import { clientCredOptionKey, decryptClientPassword, encryptClientPassword } from '../../common/cred-vault';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly brands: BrandsService,
    @InjectQueue('webhook-queue') private readonly webhookQueue: Queue,
    @InjectQueue('sms-ingest-queue') private readonly smsQueue: Queue,
  ) {}

  private async isDeviceOnline(deviceId: string, lastSeenAt?: Date | null): Promise<boolean> {
    const val = await this.redis.getJson<{ online: boolean }>(`device:online:${deviceId}`);
    if (val !== null) return Boolean(val.online);
    if (lastSeenAt) {
      return Date.now() - new Date(lastSeenAt).getTime() <= 180_000;
    }
    return false;
  }

  async getDashboard() {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      totalBrands,
      totalWallets,
      totalDevices,
      txAgg,
      todayAgg,
      pendingTx,
      webhookCounts,
      smsCounts,
      recentTransactions,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: 'ACTIVE' } }),
      this.prisma.user.count({ where: { status: 'SUSPENDED' } }),
      this.prisma.brand.count(),
      this.prisma.userWalletSetting.count({ where: { isActive: true } }),
      this.prisma.device.count(),
      this.prisma.transaction.aggregate({ where: { status: 'COMPLETED' }, _sum: { amount: true }, _count: true }),
      this.prisma.transaction.aggregate({ where: { status: 'COMPLETED', createdAt: { gte: startOfToday } }, _sum: { amount: true }, _count: true }),
      this.prisma.transaction.count({ where: { status: 'PENDING' } }),
      this.webhookQueue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed'),
      this.smsQueue.getJobCounts('waiting', 'active', 'completed', 'failed'),
      this.prisma.transaction.findMany({
        include: {
          user: { select: { id: true, email: true, firstName: true, lastName: true } },
          brand: { select: { name: true, domain: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    const [allDevices, recentSmsLogs] = await Promise.all([
      this.prisma.device.findMany({
        include: { user: { select: { id: true, email: true, firstName: true, lastName: true, status: true } } },
        orderBy: { lastSeenAt: 'desc' },
      }),
      this.prisma.smsLog.findMany({
        include: { user: { select: { email: true, firstName: true } } },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
    ]);
    const liveDevices = await Promise.all(
      allDevices.map(async (d) => ({
        id: d.id,
        name: d.name,
        userEmail: d.userEmail,
        deviceKey: d.deviceKey,
        status: d.status,
        lastSeenAt: d.lastSeenAt,
        isOnline: d.status === 'ACTIVE' && d.user.status === 'ACTIVE' && (await this.isDeviceOnline(d.id, d.lastSeenAt)),
        user: d.user,
      })),
    );
    const onlineDevices = liveDevices.filter((d) => d.isOnline).length;

    return {
      stats: {
        totalUsers,
        activeUsers,
        suspendedUsers,
        totalBrands,
        totalWallets,
        totalDevices,
        onlineDevices,
        completedVolume: Number(txAgg._sum.amount ?? 0),
        completedCount: txAgg._count,
        todayVolume: Number(todayAgg._sum.amount ?? 0),
        todayCount: todayAgg._count,
        pendingTx,
      },
      queues: {
        webhooks: webhookCounts,
        smsIngest: smsCounts,
      },
      recentTransactions: recentTransactions.map((t) => ({ ...t, amount: Number(t.amount) })),
      liveDevices,
      recentSmsLogs: recentSmsLogs.map((s) => ({
        ...s,
        parsedAmount: s.parsedAmount !== null ? Number(s.parsedAmount) : null,
      })),
    };
  }

  async listUsers() {
    const [users, credRows, subCounts] = await Promise.all([
      this.prisma.user.findMany({
        where: { layer: 'OWNER' },
        include: {
          brands: {
            select: {
              id: true,
              name: true,
              domain: true,
              apiKey: true,
              secretKey: true,
              allowedIps: true,
              status: true,
              _count: { select: { walletSettings: true } },
            },
          },
          devices: {
            select: { id: true, status: true, lastSeenAt: true },
          },
          _count: { select: { brands: true, transactions: true, devices: true, walletSettings: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      this.prisma.systemOption.findMany({ where: { key: { startsWith: 'client_cred:' } } }),
      this.prisma.user.groupBy({
        by: ['rootOwnerId'],
        where: { rootOwnerId: { not: null } },
        _count: true,
      }),
    ]);

    const credMap = new Map<string, string | null>();
    for (const r of credRows) {
      credMap.set(r.key, decryptClientPassword(r.value));
    }
    const subCountMap = new Map<string, number>();
    for (const row of subCounts) {
      if (row.rootOwnerId) subCountMap.set(row.rootOwnerId, row._count);
    }

    return Promise.all(
      users.map(async ({ passwordHash: _pw, devices, ...u }) => {
        let onlineDevices = 0;
        if (u.status === 'ACTIVE') {
          for (const d of devices) {
            if (d.status === 'ACTIVE' && (await this.isDeviceOnline(d.id, d.lastSeenAt))) {
              onlineDevices++;
            }
          }
        }
        return {
          ...u,
          balance: Number(u.balance),
          onlineDevices,
          subAccountsCount: subCountMap.get(u.id) ?? 0,
          savedPassword: credMap.get(clientCredOptionKey(u.id)) ?? null,
        };
      }),
    );
  }

  /** Owner creates a new Client account with Email & Password */
  async createClient(dto: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    phone?: string;
    brandName?: string;
    brandDomain?: string;
    initialIp?: string;
  }) {
    const cleanEmail = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      throw new BadRequestException('A client with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const refCode = 'BP-' + crypto.randomBytes(4).toString('hex').toUpperCase();

    const user = await this.prisma.user.create({
      data: {
        email: cleanEmail,
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        phone: dto.phone?.trim() || null,
        passwordHash,
        referralCode: refCode,
        status: 'ACTIVE',
      },
    });

    await this.prisma.systemOption.upsert({
      where: { key: clientCredOptionKey(user.id) },
      update: { value: encryptClientPassword(dto.password) },
      create: { key: clientCredOptionKey(user.id), value: encryptClientPassword(dto.password) },
    });

    // Optionally pre-create their first brand if Owner entered one
    if (dto.brandName && dto.brandDomain) {
      await this.brands.create(user.id, {
        name: dto.brandName,
        domain: dto.brandDomain,
        initialIp: dto.initialIp,
      });
    }

    const { passwordHash: _pw, ...safeUser } = user;
    return { ...safeUser, balance: Number(safeUser.balance), savedPassword: dto.password };
  }

  /** Owner toggles Client ACTIVE / SUSPENDED with instant Redis API-KEY invalidation */
  async setUserStatus(userId: string, status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED') {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Client not found');
    const updated = await this.prisma.user.update({ where: { id: userId }, data: { status } });
    await this.brands.invalidateUserBrandCaches(userId);
    return { id: updated.id, status: updated.status };
  }

  /** Owner resets any Client's password */
  async resetClientPassword(userId: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Client not found');
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    await this.prisma.systemOption.upsert({
      where: { key: clientCredOptionKey(userId) },
      update: { value: encryptClientPassword(newPassword) },
      create: { key: clientCredOptionKey(userId), value: encryptClientPassword(newPassword) },
    });
    return { success: true, message: `Password updated for ${user.email}` };
  }

  async deleteClient(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Client not found');
    await this.brands.invalidateUserBrandCaches(userId);
    await this.prisma.systemOption.deleteMany({ where: { key: clientCredOptionKey(userId) } });
    await this.prisma.user.delete({ where: { id: userId } });
    return { deleted: true };
  }

  /** Global Brands, Secret Keys & VPS IP Whitelist monitor for Owner */
  async listAllBrands() {
    const rows = await this.prisma.brand.findMany({
      include: {
        user: { select: { id: true, email: true, firstName: true, lastName: true, status: true } },
        walletSettings: { orderBy: { createdAt: 'desc' } },
        _count: { select: { transactions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((b) => {
      const isOff = b.status !== 'ACTIVE' || b.user.status !== 'ACTIVE';
      const hasIps = Array.isArray(b.allowedIps) && b.allowedIps.length > 0;
      const hasSecret = Boolean(b.secretKey);
      const apiState = isOff
        ? 'SUSPENDED'
        : hasIps && hasSecret
          ? 'ACTIVE_READY'
          : 'NO_IP_BLOCKED';
      return {
        ...b,
        feeValue: Number(b.feeValue),
        apiState,
      };
    });
  }

  /** Owner toggles any Brand ACTIVE <-> SUSPENDED with immediate Redis cache invalidation */
  async toggleBrandStatus(brandId: string) {
    const brand = await this.prisma.brand.findUnique({ where: { id: brandId } });
    if (!brand) throw new NotFoundException('Brand not found');
    const nextStatus = brand.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const updated = await this.prisma.brand.update({
      where: { id: brandId },
      data: { status: nextStatus },
    });
    await this.redis.del(`brand:apikey:${brand.apiKey}`);
    return updated;
  }

  /** Owner-only: Rotate Brand API-KEY */
  async rotateBrandApiKey(brandId: string) {
    const brand = await this.prisma.brand.findUnique({ where: { id: brandId } });
    if (!brand) throw new NotFoundException('Brand not found');
    const newApiKey = 'bp_live_' + crypto.randomBytes(18).toString('hex');
    const updated = await this.prisma.brand.update({
      where: { id: brandId },
      data: { apiKey: newApiKey },
    });
    await this.redis.del(`brand:apikey:${brand.apiKey}`);
    return updated;
  }

  /** Owner-only: Regenerate Brand X-SECRET-KEY */
  async rotateBrandSecretKey(brandId: string) {
    const brand = await this.prisma.brand.findUnique({ where: { id: brandId } });
    if (!brand) throw new NotFoundException('Brand not found');
    const newSecret = 'bp_sec_' + crypto.randomBytes(24).toString('hex');
    const updated = await this.prisma.brand.update({
      where: { id: brandId },
      data: { secretKey: newSecret },
    });
    await this.redis.del(`brand:apikey:${brand.apiKey}`);
    return updated;
  }

  /** Owner-only: Delete Brand permanently */
  async deleteBrandByAdmin(brandId: string) {
    const brand = await this.prisma.brand.findUnique({ where: { id: brandId } });
    if (!brand) throw new NotFoundException('Brand not found');
    await this.redis.del(`brand:apikey:${brand.apiKey}`);
    await this.prisma.brand.delete({ where: { id: brandId } });
    return { deleted: true };
  }

  /** Full Client Overflow Inspector for Owner */
  async getClientOverview(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Client not found');

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [brands, devices, smsLogs, transactions, webhooks, totalAgg, todayAgg, subAccountsRaw] = await Promise.all([
      this.prisma.brand.findMany({
        where: { userId },
        include: { walletSettings: { where: { userId }, orderBy: { createdAt: 'desc' } }, _count: { select: { transactions: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.device.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
      this.prisma.smsLog.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 25 }),
      this.prisma.transaction.findMany({
        where: { userId },
        include: { brand: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.webhookDelivery.findMany({
        where: { session: { userId } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.transaction.aggregate({ where: { userId, status: 'COMPLETED' }, _sum: { amount: true }, _count: true }),
      this.prisma.transaction.aggregate({ where: { userId, status: 'COMPLETED', createdAt: { gte: startOfToday } }, _sum: { amount: true }, _count: true }),
      this.prisma.user.findMany({
        where: { rootOwnerId: userId },
        include: {
          parent: { select: { email: true, firstName: true, layer: true, agentCode: true } },
          devices: { select: { id: true, status: true, lastSeenAt: true } },
          walletSettings: { select: { id: true, gatewayCode: true, accountType: true, accountValue: true, isActive: true } },
          _count: { select: { children: true, walletSettings: true, devices: true, transactions: true } },
        },
        orderBy: [{ layer: 'asc' }, { createdAt: 'desc' }],
      }),
    ]);

    const subIds = subAccountsRaw.map((s) => s.id);
    const subTxAggs = subIds.length
      ? await this.prisma.transaction.groupBy({
          by: ['userId'],
          where: { userId: { in: subIds }, status: 'COMPLETED' },
          _sum: { amount: true },
          _count: true,
        })
      : [];
    const subTxMap = new Map<string, { volume: number; count: number }>();
    for (const a of subTxAggs) {
      subTxMap.set(a.userId, { volume: Number(a._sum.amount ?? 0), count: a._count });
    }

    const subAccounts = await Promise.all(
      subAccountsRaw.map(async ({ passwordHash: _p, devices: sDevs, ...s }) => {
        let onlineDevices = 0;
        if (s.status === 'ACTIVE' && user.status === 'ACTIVE') {
          for (const d of sDevs) {
            if (d.status === 'ACTIVE' && (await this.isDeviceOnline(d.id, d.lastSeenAt))) {
              onlineDevices++;
            }
          }
        }
        const tx = subTxMap.get(s.id) || { volume: 0, count: 0 };
        return {
          ...s,
          balance: Number(s.balance),
          onlineDevices,
          completedVolume: tx.volume,
          completedCount: tx.count,
        };
      }),
    );

    const enrichedDevices = await Promise.all(
      devices.map(async (d) => ({
        ...d,
        isOnline: d.status === 'ACTIVE' && user.status === 'ACTIVE' && (await this.isDeviceOnline(d.id, d.lastSeenAt)),
      })),
    );

    const { passwordHash: _pw, ...safeUser } = user;
    return {
      client: { ...safeUser, balance: Number(safeUser.balance) },
      stats: {
        totalVolume: Number(totalAgg._sum.amount ?? 0),
        totalCompleted: totalAgg._count,
        todayVolume: Number(todayAgg._sum.amount ?? 0),
        todayCompleted: todayAgg._count,
      },
      brands,
      devices: enrichedDevices,
      subAccounts,
      smsLogs: smsLogs.map((s) => ({ ...s, parsedAmount: s.parsedAmount !== null ? Number(s.parsedAmount) : null })),
      transactions: transactions.map((t) => ({ ...t, amount: Number(t.amount) })),
      webhooks,
    };
  }

  async listGateways() {
    return this.prisma.paymentGateway.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  async toggleDeviceStatus(deviceId: string) {
    const dev = await this.prisma.device.findUnique({ where: { id: deviceId } });
    if (!dev) throw new NotFoundException('Device not found');
    const nextStatus = dev.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    if (nextStatus !== 'ACTIVE') {
      await this.redis.setJson(`device:online:${deviceId}`, { online: false }, 600);
    }
    return this.prisma.device.update({
      where: { id: deviceId },
      data: { status: nextStatus },
    });
  }

  async deleteDeviceByAdmin(deviceId: string) {
    const dev = await this.prisma.device.findUnique({ where: { id: deviceId } });
    if (!dev) throw new NotFoundException('Device not found');
    await this.redis.del(`device:online:${deviceId}`);
    await this.prisma.device.delete({ where: { id: deviceId } });
    return { deleted: true };
  }

  async toggleGateway(id: string) {
    const gw = await this.prisma.paymentGateway.findUnique({ where: { id } });
    if (!gw) throw new NotFoundException('Gateway not found');
    return this.prisma.paymentGateway.update({ where: { id }, data: { isActive: !gw.isActive } });
  }

  async updateGateway(
    id: string,
    dto: { name?: string; accentColor?: string; logoUrl?: string | null; isActive?: boolean; sortOrder?: number },
  ) {
    const gw = await this.prisma.paymentGateway.findUnique({ where: { id } });
    if (!gw) throw new NotFoundException('Gateway not found');

    const data: Record<string, any> = {};
    if (dto.name !== undefined && dto.name.trim()) data.name = dto.name.trim();
    if (dto.accentColor !== undefined && dto.accentColor.trim()) data.accentColor = dto.accentColor.trim();
    if (dto.logoUrl !== undefined) data.logoUrl = dto.logoUrl ? dto.logoUrl.trim() : null;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.sortOrder !== undefined && Number.isFinite(dto.sortOrder)) data.sortOrder = Math.max(1, Math.floor(dto.sortOrder));

    return this.prisma.paymentGateway.update({ where: { id }, data });
  }

  private defaultCheckoutDesign() {
    return {
      headerTitle: 'PAY SERVICE',
      logoUrl: null as string | null,
      headerBgStart: '#1B4B8A',
      headerBgEnd: '#006B3E',
      primaryColor: '#006B3E',
      cardStyle: 'cashier' as 'cashier' | 'clean' | 'gradient' | 'minimal',
      language: 'bn' as 'bn' | 'en' | 'bn-en',
      showTimer: false,
      showOrderMeta: false,
      footerText: 'Secured by BijliPay Automated Verification',
      customNotice: '',
    };
  }

  async getCheckoutDesign() {
    const [rowV2, rowLegacy] = await Promise.all([
      this.prisma.systemOption.findUnique({ where: { key: 'checkout_design_v2' } }),
      this.prisma.systemOption.findUnique({ where: { key: 'checkout_design' } }),
    ]);
    const defaults = this.defaultCheckoutDesign();
    if (rowV2?.value) {
      try {
        return { ...defaults, ...JSON.parse(rowV2.value) };
      } catch {
        return defaults;
      }
    }
    if (rowLegacy?.value) {
      try {
        const legacy = JSON.parse(rowLegacy.value);
        return { ...defaults, ...(legacy?.logoUrl ? { logoUrl: legacy.logoUrl } : {}) };
      } catch {
        return defaults;
      }
    }
    return defaults;
  }

  async saveCheckoutDesign(dto: Record<string, any>) {
    const current = await this.getCheckoutDesign();
    const merged = {
      ...current,
      ...(dto.headerTitle !== undefined ? { headerTitle: String(dto.headerTitle).trim() || current.headerTitle } : {}),
      ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl ? String(dto.logoUrl).trim() : null } : {}),
      ...(dto.headerBgStart !== undefined ? { headerBgStart: String(dto.headerBgStart).trim() || current.headerBgStart } : {}),
      ...(dto.headerBgEnd !== undefined ? { headerBgEnd: String(dto.headerBgEnd).trim() || current.headerBgEnd } : {}),
      ...(dto.primaryColor !== undefined ? { primaryColor: String(dto.primaryColor).trim() || current.primaryColor } : {}),
      ...(dto.cardStyle !== undefined && ['cashier', 'clean', 'gradient', 'minimal'].includes(dto.cardStyle) ? { cardStyle: dto.cardStyle } : {}),
      ...(dto.language !== undefined && ['bn-en', 'en', 'bn'].includes(dto.language) ? { language: dto.language } : {}),
      ...(dto.showTimer !== undefined ? { showTimer: Boolean(dto.showTimer) } : {}),
      ...(dto.showOrderMeta !== undefined ? { showOrderMeta: Boolean(dto.showOrderMeta) } : {}),
      ...(dto.footerText !== undefined ? { footerText: String(dto.footerText).trim() } : {}),
      ...(dto.customNotice !== undefined ? { customNotice: String(dto.customNotice).trim() } : {}),
    };

    await this.prisma.systemOption.upsert({
      where: { key: 'checkout_design_v2' },
      update: { value: JSON.stringify(merged) },
      create: { key: 'checkout_design_v2', value: JSON.stringify(merged) },
    });
    return merged;
  }

  async getSiteBranding() {
    const defaults = { brandName: 'BijliPay', logoUrl: '/bijlipay-logo.svg' };
    const row = await this.prisma.systemOption.findUnique({ where: { key: 'site_branding' } });
    if (!row?.value) return defaults;
    try {
      const parsed = JSON.parse(row.value);
      return {
        brandName: parsed.brandName || defaults.brandName,
        logoUrl: parsed.logoUrl || defaults.logoUrl,
      };
    } catch {
      return defaults;
    }
  }

  async saveSiteBranding(dto: { brandName?: string; logoUrl?: string | null }) {
    const current = await this.getSiteBranding();
    const merged = {
      brandName: dto.brandName !== undefined && dto.brandName.trim() ? dto.brandName.trim() : current.brandName,
      logoUrl: dto.logoUrl !== undefined ? (dto.logoUrl?.trim() || '/bijlipay-logo.svg') : current.logoUrl,
    };
    await this.prisma.systemOption.upsert({
      where: { key: 'site_branding' },
      update: { value: JSON.stringify(merged) },
      create: { key: 'site_branding', value: JSON.stringify(merged) },
    });
    return merged;
  }

  async listWebhooks() {
    return this.prisma.webhookDelivery.findMany({
      include: { session: { select: { transactionId: true, brand: { select: { name: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async listTickets() {
    return this.prisma.ticket.findMany({
      include: { user: { select: { email: true, firstName: true } }, messages: true },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async replyTicket(ticketId: string, staffEmail: string, message: string) {
    const ticket = await this.prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException('Ticket not found');
    await this.prisma.ticketMessage.create({
      data: { ticketId, author: staffEmail, isStaff: true, message },
    });
    return this.prisma.ticket.update({
      where: { id: ticketId },
      data: { status: 'ANSWERED' },
      include: { messages: true },
    });
  }
}
