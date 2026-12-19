import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { clientCredOptionKey, decryptClientPassword, encryptClientPassword } from '../../common/cred-vault';
import { isDescendantOf, LAYER_LABELS, NEXT_CHILD_LAYER } from '../../common/layer-utils';
import { PaymentsService } from '../payments/payments.service';

@Injectable()
export class SaasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly payments: PaymentsService,
  ) {}

  private async isDeviceOnline(deviceId: string, lastSeenAt?: Date | null): Promise<boolean> {
    const val = await this.redis.getJson<{ online: boolean }>(`device:online:${deviceId}`);
    if (val !== null) return Boolean(val.online);
    if (lastSeenAt) {
      return Date.now() - new Date(lastSeenAt).getTime() <= 180_000;
    }
    return false;
  }

  async getPublicLanding() {
    const [plans, gateways, faqs, blogs] = await Promise.all([
      this.prisma.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.paymentGateway.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.faq.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.blog.findMany({ where: { isPublished: true }, orderBy: { createdAt: 'desc' }, take: 6 }),
    ]);
    return { plans, gateways, faqs, blogs };
  }

  async getMerchantDashboard(userId: string) {
    const [user, activePlan, brandCount, deviceCount, directChildCount, completedAgg, pendingCount, failedCount, recentTx, recentWebhooks, unmatchedSms] =
      await Promise.all([
        this.prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            balance: true,
            referralCode: true,
            layer: true,
            agentCode: true,
            rootOwnerId: true,
          },
        }),
        this.prisma.userPlan.findFirst({ where: { userId, isActive: true }, include: { plan: true }, orderBy: { expiresAt: 'desc' } }),
        this.prisma.brand.count({ where: { userId } }),
        this.prisma.device.count({ where: { userId } }),
        this.prisma.user.count({ where: { parentId: userId } }),
        this.prisma.transaction.aggregate({ where: { userId, status: 'COMPLETED' }, _sum: { amount: true }, _count: true }),
        this.prisma.transaction.count({ where: { userId, status: 'PENDING' } }),
        this.prisma.transaction.count({ where: { userId, status: 'FAILED' } }),
        this.prisma.transaction.findMany({
          where: { userId },
          include: { brand: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
        this.prisma.webhookDelivery.findMany({
          where: { session: { userId } },
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
        this.prisma.smsLog.count({ where: { userId, status: 'UNMATCHED' } }),
      ]);

    const layer = user?.layer || 'OWNER';
    const nextChildLayer = NEXT_CHILD_LAYER[layer];

    return {
      user: {
        ...user,
        layer,
        layerLabel: LAYER_LABELS[layer],
        nextChildLayer,
        nextChildLabel: nextChildLayer ? LAYER_LABELS[nextChildLayer] : null,
        balance: Number(user?.balance ?? 0),
      },
      activePlan,
      stats: {
        totalVolume: Number(completedAgg._sum.amount ?? 0),
        completedCount: completedAgg._count,
        pendingCount,
        failedCount,
        brandCount,
        deviceCount,
        directChildCount,
        unmatchedSms,
      },
      recentTransactions: recentTx.map((t) => ({ ...t, amount: Number(t.amount), feeAmount: Number(t.feeAmount) })),
      recentWebhooks,
    };
  }

  async listInvoices(userId: string) {
    return this.prisma.invoice.findMany({
      where: { userId },
      include: { brand: { select: { name: true, apiKey: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createInvoice(
    userId: string,
    dto: { brandId: string; customerName: string; customerEmail: string; customerPhone?: string; description?: string; amount: number },
  ) {
    const brand = await this.prisma.brand.findFirst({ where: { id: dto.brandId, userId } });
    if (!brand) throw new NotFoundException('Brand not found');
    const slug = 'inv-' + crypto.randomBytes(5).toString('hex');
    return this.prisma.invoice.create({
      data: {
        slug,
        userId,
        brandId: brand.id,
        customerName: dto.customerName,
        customerEmail: dto.customerEmail,
        customerPhone: dto.customerPhone,
        description: dto.description,
        amount: dto.amount,
        currency: brand.currency,
      },
    });
  }

  async payInvoice(slug: string, returnBaseUrl: string) {
    const inv = await this.prisma.invoice.findUnique({ where: { slug }, include: { brand: true } });
    if (!inv || !inv.isActive) throw new NotFoundException('Invoice not found');
    return this.payments.createPayment(
      inv.brand.apiKey,
      inv.brand.secretKey || '',
      'invoice-internal',
      {
        cus_name: inv.customerName,
        cus_email: inv.customerEmail,
        amount: Number(inv.amount),
        success_url: `${returnBaseUrl}/invoice/${inv.slug}?status=success`,
        cancel_url: `${returnBaseUrl}/invoice/${inv.slug}?status=cancel`,
        metadata: { invoiceSlug: inv.slug },
      },
      true,
    );
  }

  async listPlans(userId: string) {
    const [plans, activePlan] = await Promise.all([
      this.prisma.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.userPlan.findFirst({ where: { userId, isActive: true }, include: { plan: true } }),
    ]);
    return { plans, activePlan };
  }

  async subscribePlan(userId: string, planId: string) {
    const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!plan || !plan.isActive) throw new NotFoundException('Plan not found');

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const cost = Number(plan.finalPrice);
    if (Number(user.balance) < cost) {
      throw new BadRequestException(`Insufficient balance. Need ${cost} BDT.`);
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { balance: { decrement: cost } } });
      await tx.userPlan.updateMany({ where: { userId, isActive: true }, data: { isActive: false } });
      const created = await tx.userPlan.create({
        data: {
          userId,
          planId: plan.id,
          pricePaid: cost,
          maxBrands: plan.maxBrands,
          maxDevices: plan.maxDevices,
          maxTx: plan.maxTxPerMonth,
          expiresAt: new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000),
          isActive: true,
        },
      });
      await tx.walletLedger.create({
        data: { userId, type: 'plan_purchase', amount: -cost, note: `Subscribed to ${plan.name}` },
      });
      return created;
    });
  }

  async listTickets(userId: string) {
    return this.prisma.ticket.findMany({
      where: { userId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async createTicket(userId: string, email: string, subject: string, description: string) {
    return this.prisma.ticket.create({
      data: {
        userId,
        subject,
        description,
        messages: { create: { author: email, isStaff: false, message: description } },
      },
      include: { messages: true },
    });
  }

  // =========================================================================
  // CHAIN LAYER MANAGEMENT: OWNER -> ADMIN -> SUPER_AGENT -> MASTER_AGENT
  // =========================================================================

  private async collectDescendantIds(actorId: string, rootOwnerId: string): Promise<Set<string>> {
    const allInTenant = await this.prisma.user.findMany({
      where: { rootOwnerId },
      select: { id: true, parentId: true },
    });
    const byParent = new Map<string, string[]>();
    for (const u of allInTenant) {
      if (!u.parentId) continue;
      const list = byParent.get(u.parentId) || [];
      list.push(u.id);
      byParent.set(u.parentId, list);
    }
    const result = new Set<string>();
    const queue = [...(byParent.get(actorId) || [])];
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (result.has(id)) continue;
      result.add(id);
      for (const next of byParent.get(id) || []) {
        queue.push(next);
      }
    }
    return result;
  }

  async listSubLayers(actorId: string) {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { id: true, layer: true, rootOwnerId: true, agentCode: true },
    });
    if (!actor) throw new NotFoundException('Account not found');

    const rootOwnerId = actor.layer === 'OWNER' ? actor.id : actor.rootOwnerId || actor.id;
    const nextChildLayer = NEXT_CHILD_LAYER[actor.layer];
    const descIds = await this.collectDescendantIds(actor.id, rootOwnerId);
    const idList = Array.from(descIds);

    if (idList.length === 0) {
      return {
        myLayer: actor.layer,
        myLayerLabel: LAYER_LABELS[actor.layer],
        nextChildLayer,
        nextChildLabel: nextChildLayer ? LAYER_LABELS[nextChildLayer] : null,
        directChildren: [],
        allDownline: [],
      };
    }

    const [rows, credRows, txAggs] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: idList } },
        include: {
          parent: { select: { id: true, email: true, firstName: true, lastName: true, layer: true, agentCode: true } },
          devices: { select: { id: true, status: true, lastSeenAt: true } },
          walletSettings: { select: { id: true, gatewayCode: true, accountType: true, accountValue: true, isActive: true } },
          _count: { select: { children: true, walletSettings: true, devices: true, transactions: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.systemOption.findMany({
        where: { key: { in: idList.map((id) => clientCredOptionKey(id)) } },
      }),
      this.prisma.transaction.groupBy({
        by: ['userId'],
        where: { userId: { in: idList }, status: 'COMPLETED' },
        _sum: { amount: true },
        _count: true,
      }),
    ]);

    const credMap = new Map<string, string | null>();
    for (const c of credRows) {
      credMap.set(c.key, decryptClientPassword(c.value));
    }
    const txMap = new Map<string, { volume: number; count: number }>();
    for (const agg of txAggs) {
      txMap.set(agg.userId, { volume: Number(agg._sum.amount ?? 0), count: agg._count });
    }

    const enriched = await Promise.all(
      rows.map(async ({ passwordHash: _pw, devices, ...u }) => {
        let onlineDevices = 0;
        if (u.status === 'ACTIVE') {
          for (const d of devices) {
            if (d.status === 'ACTIVE' && (await this.isDeviceOnline(d.id, d.lastSeenAt))) {
              onlineDevices++;
            }
          }
        }
        const txStats = txMap.get(u.id) || { volume: 0, count: 0 };
        return {
          ...u,
          layerLabel: LAYER_LABELS[u.layer],
          balance: Number(u.balance),
          onlineDevices,
          completedVolume: txStats.volume,
          completedCount: txStats.count,
          savedPassword: credMap.get(clientCredOptionKey(u.id)) ?? null,
          isDirectChild: u.parentId === actor.id,
        };
      }),
    );

    return {
      myLayer: actor.layer,
      myLayerLabel: LAYER_LABELS[actor.layer],
      nextChildLayer,
      nextChildLabel: nextChildLayer ? LAYER_LABELS[nextChildLayer] : null,
      directChildren: enriched.filter((x) => x.isDirectChild),
      allDownline: enriched,
    };
  }

  async createSubLayer(
    actorId: string,
    dto: { firstName: string; lastName?: string; email: string; password: string; agentCode: string; phone?: string },
  ) {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { id: true, layer: true, rootOwnerId: true, status: true },
    });
    if (!actor || actor.status !== 'ACTIVE') {
      throw new ForbiddenException('Account is not active');
    }

    const childLayer = NEXT_CHILD_LAYER[actor.layer];
    if (!childLayer) {
      throw new ForbiddenException('Master Agent is the final layer and cannot create further sub-accounts.');
    }

    const rootOwnerId = actor.layer === 'OWNER' ? actor.id : actor.rootOwnerId || actor.id;
    const cleanEmail = dto.email.trim().toLowerCase();
    const cleanCode = dto.agentCode.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (cleanCode.length < 2) {
      throw new BadRequestException('Agent Code must be at least 2 characters (letters, numbers, _ or -)');
    }

    const [existingEmail, existingCode] = await Promise.all([
      this.prisma.user.findUnique({ where: { email: cleanEmail } }),
      this.prisma.user.findFirst({ where: { rootOwnerId, agentCode: cleanCode } }),
    ]);
    if (existingEmail) {
      throw new BadRequestException('An account with this email already exists');
    }
    if (existingCode) {
      throw new BadRequestException(`Agent Code "${cleanCode}" is already used under this website`);
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const refCode = 'AG-' + crypto.randomBytes(4).toString('hex').toUpperCase();

    const created = await this.prisma.user.create({
      data: {
        email: cleanEmail,
        firstName: dto.firstName.trim(),
        lastName: (dto.lastName || '').trim() || LAYER_LABELS[childLayer],
        phone: dto.phone?.trim() || null,
        passwordHash,
        referralCode: refCode,
        status: 'ACTIVE',
        layer: childLayer,
        agentCode: cleanCode,
        parentId: actor.id,
        rootOwnerId,
      },
    });

    await this.prisma.systemOption.upsert({
      where: { key: clientCredOptionKey(created.id) },
      update: { value: encryptClientPassword(dto.password) },
      create: { key: clientCredOptionKey(created.id), value: encryptClientPassword(dto.password) },
    });

    const { passwordHash: _pw, ...safe } = created;
    return {
      ...safe,
      layerLabel: LAYER_LABELS[created.layer],
      balance: Number(safe.balance),
      savedPassword: dto.password,
    };
  }

  async toggleSubLayerStatus(actorId: string, targetId: string) {
    if (!(await isDescendantOf(this.prisma, actorId, targetId))) {
      throw new ForbiddenException('You can only manage accounts under your own chain');
    }
    const target = await this.prisma.user.findUnique({ where: { id: targetId } });
    if (!target) throw new NotFoundException('Sub-account not found');
    const nextStatus = target.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const updated = await this.prisma.user.update({
      where: { id: targetId },
      data: { status: nextStatus },
    });
    return { id: updated.id, status: updated.status };
  }

  async resetSubLayerPassword(actorId: string, targetId: string, newPassword: string) {
    if (!(await isDescendantOf(this.prisma, actorId, targetId))) {
      throw new ForbiddenException('You can only reset passwords for accounts under your own chain');
    }
    const target = await this.prisma.user.findUnique({ where: { id: targetId } });
    if (!target) throw new NotFoundException('Sub-account not found');
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({ where: { id: targetId }, data: { passwordHash } });
    await this.prisma.systemOption.upsert({
      where: { key: clientCredOptionKey(targetId) },
      update: { value: encryptClientPassword(newPassword) },
      create: { key: clientCredOptionKey(targetId), value: encryptClientPassword(newPassword) },
    });
    return { success: true, message: `Password updated for ${target.email}` };
  }

  async deleteSubLayer(actorId: string, targetId: string) {
    if (!(await isDescendantOf(this.prisma, actorId, targetId))) {
      throw new ForbiddenException('You can only delete accounts under your own chain');
    }
    await this.prisma.systemOption.deleteMany({ where: { key: clientCredOptionKey(targetId) } });
    await this.prisma.user.delete({ where: { id: targetId } });
    return { deleted: true };
  }
}
