import { BadRequestException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import * as crypto from 'crypto';
import { isIncomingCreditSms, isOfficialMfsSender } from '@sorolpay/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { isUserChainActive } from '../../common/layer-utils';
import { BrandsService, ResolvedBrandAuth } from '../brands/brands.service';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly brands: BrandsService,
    private readonly config: ConfigService,
    @InjectQueue('webhook-queue') private readonly webhookQueue: Queue,
  ) {}

  private generateTrxId(): string {
    return 'BP' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  private async enqueueWebhook(
    sessionId: string,
    webhookUrl: string | null | undefined,
    event: string,
    payload: Record<string, unknown>,
    secretKey?: string | null,
  ) {
    if (!webhookUrl) return;
    const delivery = await this.prisma.webhookDelivery.create({
      data: {
        sessionId,
        url: webhookUrl,
        event,
        payload: payload as any,
        status: 'PENDING',
      },
    });
    await this.webhookQueue.add(
      'deliver-webhook',
      { deliveryId: delivery.id, url: webhookUrl, payload, secretKey },
      {
        attempts: 5,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 50,
        removeOnFail: 100,
      },
    );
  }

  /**
   * Enforces 3-layer security:
   * 1. Active Client + Active Brand API-KEY
   * 2. Secret Key (X-SECRET-KEY)
   * 3. Mandatory VPS IP Whitelist
   */
  private async authorizeBrandRequest(
    apiKey: string,
    secretKey: string,
    callerIp: string,
    bypassSecurity = false,
  ): Promise<ResolvedBrandAuth> {
    const brand = await this.brands.resolveByApiKey(apiKey);
    if (!brand) {
      throw new UnauthorizedException({ status: 0, message: 'Invalid API-KEY.' });
    }
    if (brand.userStatus !== 'ACTIVE' || brand.brandStatus !== 'ACTIVE') {
      throw new ForbiddenException({ status: 0, message: 'Merchant account or brand is suspended by Owner.' });
    }

    if (!bypassSecurity) {
      // Layer 2: Secret Key validation (required whenever brand has a secretKey configured)
      if (brand.secretKey) {
        const providedSecret = String(secretKey || '').trim();
        if (!providedSecret || providedSecret !== brand.secretKey) {
          throw new UnauthorizedException({
            status: 0,
            message: 'Invalid or missing Secret Key (send X-SECRET-KEY header).',
          });
        }
      }

      // Layer 3: Mandatory VPS IP Whitelist
      const allowed = Array.isArray(brand.allowedIps) ? brand.allowedIps : [];
      if (allowed.length === 0) {
        throw new ForbiddenException({
          status: 0,
          message: `No VPS IP is whitelisted for brand "${brand.name}". Add your server IP (${callerIp || 'unknown'}) in dashboard first.`,
        });
      }
      if (!callerIp || !allowed.includes(callerIp)) {
        throw new ForbiddenException({
          status: 0,
          message: `Access denied: VPS IP (${callerIp || 'unknown'}) is not whitelisted for this brand.`,
        });
      }
    }

    return brand;
  }

  private async isDeviceOnline(deviceId: string, lastSeenAt?: Date | null): Promise<boolean> {
    const val = await this.redis.getJson<{ online: boolean }>(`device:online:${deviceId}`);
    if (val !== null) return Boolean(val.online);
    if (lastSeenAt) {
      return Date.now() - new Date(lastSeenAt).getTime() <= 180_000;
    }
    return false;
  }

  /**
   * Owner-Only API (via whitelisted VPS + API-KEY + X-SECRET-KEY):
   * POST /api/agent-key/create
   * Automatically creates (or returns existing) App Key for any 6Play iGaming downline agent under this Brand.
   */
  async createOrGetAgentKey(
    apiKey: string,
    secretKey: string,
    callerIp: string,
    dto: { agent_username?: string; layer?: string; name?: string; regenerate?: boolean },
  ) {
    const brand = await this.authorizeBrandRequest(apiKey, secretKey, callerIp, false);
    const cleanUsername = String(dto?.agent_username || '').trim().toLowerCase();
    if (!cleanUsername || !/^[a-z0-9._-]{2,64}$/i.test(cleanUsername)) {
      throw new BadRequestException({
        status: 0,
        message: 'Valid agent_username is required (2-64 chars: letters, numbers, _, -, .).',
      });
    }
    const cleanLayer = String(dto?.layer || 'AGENT').trim().toUpperCase().slice(0, 32);
    const displayName = String(dto?.name || `${cleanUsername} (${cleanLayer})`).trim().slice(0, 80);

    const ownerUser = await this.prisma.user.findUnique({
      where: { id: brand.userId },
      select: { email: true },
    });
    if (!ownerUser) {
      throw new NotFoundException({ status: 0, message: 'Brand owner not found' });
    }

    const existing = await this.prisma.device.findFirst({
      where: {
        brandId: brand.id,
        agentUsername: { equals: cleanUsername, mode: 'insensitive' },
      },
    });

    if (existing) {
      if (dto?.regenerate) {
        const newKey = 'bp_app_' + crypto.randomBytes(14).toString('hex');
        const updated = await this.prisma.device.update({
          where: { id: existing.id },
          data: {
            deviceKey: newKey,
            agentLayer: cleanLayer,
            name: displayName,
            status: 'ACTIVE',
          },
        });
        await this.redis.setJson(`device:online:${existing.id}`, { online: false }, 600);
        return {
          status: 1,
          created: false,
          regenerated: true,
          app_key: updated.deviceKey,
          agent_username: updated.agentUsername,
          layer: updated.agentLayer,
          active: updated.status === 'ACTIVE',
          is_online: false,
        };
      }

      const isOnline = existing.status === 'ACTIVE' && (await this.isDeviceOnline(existing.id, existing.lastSeenAt));
      return {
        status: 1,
        created: false,
        regenerated: false,
        app_key: existing.deviceKey,
        agent_username: existing.agentUsername,
        layer: existing.agentLayer,
        active: existing.status === 'ACTIVE',
        is_online: isOnline,
      };
    }

    const appKey = 'bp_app_' + crypto.randomBytes(14).toString('hex');
    const created = await this.prisma.device.create({
      data: {
        userId: brand.userId,
        brandId: brand.id,
        name: displayName,
        agentUsername: cleanUsername,
        agentLayer: cleanLayer,
        userEmail: ownerUser.email,
        deviceKey: appKey,
        status: 'ACTIVE',
      },
    });

    return {
      status: 1,
      created: true,
      regenerated: false,
      app_key: created.deviceKey,
      agent_username: created.agentUsername,
      layer: created.agentLayer,
      active: true,
      is_online: false,
    };
  }

  /**
   * Owner-Only API: POST /api/agent-key/toggle
   * Allows ONLY the site Owner (from whitelisted VPS) to turn an agent's App Key ON or OFF.
   */
  async toggleAgentKey(
    apiKey: string,
    secretKey: string,
    callerIp: string,
    dto: { app_key?: string; agent_username?: string; active?: boolean },
  ) {
    const brand = await this.authorizeBrandRequest(apiKey, secretKey, callerIp, false);
    const cleanKey = String(dto?.app_key || '').trim();
    const cleanUsername = String(dto?.agent_username || '').trim().toLowerCase();

    if (!cleanKey && !cleanUsername) {
      throw new BadRequestException({ status: 0, message: 'Provide app_key or agent_username.' });
    }

    const device = await this.prisma.device.findFirst({
      where: {
        userId: brand.userId,
        ...(cleanKey
          ? { deviceKey: cleanKey }
          : { brandId: brand.id, agentUsername: { equals: cleanUsername, mode: 'insensitive' } }),
      },
    });
    if (!device) {
      throw new NotFoundException({ status: 0, message: 'Agent App Key not found for this brand.' });
    }

    const nextActive = typeof dto?.active === 'boolean' ? dto.active : device.status !== 'ACTIVE';
    const nextStatus = nextActive ? 'ACTIVE' : 'SUSPENDED';

    const updated = await this.prisma.device.update({
      where: { id: device.id },
      data: { status: nextStatus },
    });

    if (!nextActive) {
      await this.redis.setJson(`device:online:${device.id}`, { online: false }, 600);
    }

    return {
      status: 1,
      app_key: updated.deviceKey,
      agent_username: updated.agentUsername,
      layer: updated.agentLayer,
      active: updated.status === 'ACTIVE',
      message: nextActive ? 'Agent App Key turned ON' : 'Agent App Key turned OFF',
    };
  }

  /**
   * Owner-Only API: POST /api/agent-key/list
   * Lists all agent App Keys, online status, and completed deposit accounting under this brand.
   */
  async listAgentKeys(apiKey: string, secretKey: string, callerIp: string) {
    const brand = await this.authorizeBrandRequest(apiKey, secretKey, callerIp, false);
    const devices = await this.prisma.device.findMany({
      where: { userId: brand.userId, OR: [{ brandId: brand.id }, { brandId: null }] },
      orderBy: { createdAt: 'desc' },
    });

    const deviceIds = devices.map((d) => d.id);
    const txAggs = deviceIds.length
      ? await this.prisma.paymentSession.groupBy({
          by: ['deviceId'],
          where: { deviceId: { in: deviceIds }, status: 'COMPLETED' },
          _sum: { amount: true },
          _count: true,
        })
      : [];
    const txMap = new Map<string, { count: number; volume: number }>();
    for (const row of txAggs) {
      if (row.deviceId) {
        txMap.set(row.deviceId, { count: row._count, volume: Number(row._sum.amount ?? 0) });
      }
    }

    const items = await Promise.all(
      devices.map(async (d) => {
        const agg = txMap.get(d.id) || { count: 0, volume: 0 };
        const isOnline = d.status === 'ACTIVE' && (await this.isDeviceOnline(d.id, d.lastSeenAt));
        return {
          app_key: d.deviceKey,
          agent_username: d.agentUsername || d.name,
          layer: d.agentLayer || 'OWNER',
          active: d.status === 'ACTIVE',
          is_online: isOnline,
          last_seen_at: d.lastSeenAt,
          completed_tx: agg.count,
          completed_volume: agg.volume,
        };
      }),
    );

    return { status: 1, count: items.length, agents: items };
  }

  /** POST /api/payment/create */
  async createPayment(
    apiKey: string,
    secretKey: string,
    callerIp: string,
    dto: {
      cus_name?: string;
      cus_email?: string;
      amount: number;
      success_url: string;
      cancel_url: string;
      webhook_url?: string;
      return_type?: string;
      method?: string;
      payment_method?: string;
      app_key?: string;
      device_key?: string;
      receiver_number?: string;
      wallet_number?: string;
      account_type?: string;
      agent_username?: string;
      agent_code?: string;
      metadata?: Record<string, unknown>;
    },
    bypassSecurity = false,
  ) {
    const brand = await this.authorizeBrandRequest(apiKey, secretKey, callerIp, bypassSecurity);

    const amount = Number(dto.amount);
    if (!amount || Number.isNaN(amount) || amount <= 0 || amount > 1_000_000 || !dto.success_url || !dto.cancel_url) {
      throw new BadRequestException({ status: 0, message: 'Your request has Invalid Parameters.' });
    }

    const feeAmount =
      brand.feeType === 'flat'
        ? brand.feeValue
        : Number(((amount * brand.feeValue) / 100).toFixed(2));
    const totalAmount = Number((amount + feeAmount).toFixed(2));

    const baseMeta = dto.metadata && typeof dto.metadata === 'object' ? { ...dto.metadata } : {};
    const requestedMethod = String(
      dto.method || dto.payment_method || (baseMeta as any).method || (baseMeta as any).payment_method || '',
    )
      .trim()
      .toLowerCase();
    if (requestedMethod) {
      (baseMeta as any).method = requestedMethod;
    }

    // Direct 6Play iGaming App-Key Routing (1 domain, 1 VPS, per-agent SMS isolation & agent-panel receiver number)
    const rawAppKey = String(dto.app_key || dto.device_key || (baseMeta as any).app_key || '').trim();
    const rawReceiverNumber = String(dto.receiver_number || dto.wallet_number || (baseMeta as any).receiver_number || '').trim();
    const rawAccountType = String(dto.account_type || (baseMeta as any).account_type || 'personal').trim().toLowerCase();

    let targetUserId = brand.userId;
    let targetDeviceId: string | null = null;
    let resolvedAgentUsername: string | null = String(dto.agent_username || (baseMeta as any).agent_username || '').trim() || null;
    let resolvedAgentLayer: string = 'OWNER';

    if (rawAppKey) {
      const device = await this.prisma.device.findFirst({
        where: {
          deviceKey: rawAppKey,
          userId: brand.userId,
        },
        select: { id: true, status: true, brandId: true, agentUsername: true, agentLayer: true, name: true },
      });
      if (!device || (device.brandId && device.brandId !== brand.id)) {
        throw new BadRequestException({ status: 0, message: 'Invalid app_key for this brand.' });
      }
      if (device.status !== 'ACTIVE') {
        throw new ForbiddenException({ status: 0, message: 'This agent App Key is currently turned OFF by Owner.' });
      }
      targetDeviceId = device.id;
      resolvedAgentUsername = device.agentUsername || resolvedAgentUsername || device.name;
      resolvedAgentLayer = device.agentLayer || 'AGENT';
      (baseMeta as any).agent_username = resolvedAgentUsername;
      (baseMeta as any).agent_layer = resolvedAgentLayer;
      if (rawReceiverNumber) {
        (baseMeta as any).receiver_number = rawReceiverNumber;
        (baseMeta as any).account_type = rawAccountType;
      }
    } else {
      // Legacy optional agent_code fallback
      const rawAgentCode = String(dto.agent_code || (baseMeta as any).agent_code || '').trim();
      if (rawAgentCode) {
        const targetAgent = await this.prisma.user.findFirst({
          where: {
            agentCode: { equals: rawAgentCode, mode: 'insensitive' },
            OR: [{ rootOwnerId: brand.userId }, { id: brand.userId }],
          },
          select: { id: true, status: true, layer: true, agentCode: true },
        });
        if (!targetAgent) {
          throw new BadRequestException({ status: 0, message: `Unknown agent_code: ${rawAgentCode}` });
        }
        if (targetAgent.status !== 'ACTIVE' || !(await isUserChainActive(this.prisma, targetAgent.id))) {
          throw new ForbiddenException({ status: 0, message: `Agent "${rawAgentCode}" is currently suspended.` });
        }
        targetUserId = targetAgent.id;
        resolvedAgentUsername = targetAgent.agentCode;
        resolvedAgentLayer = targetAgent.layer;
        (baseMeta as any).agent_code = targetAgent.agentCode;
        (baseMeta as any).agent_layer = targetAgent.layer;
      }
    }

    const session = await this.prisma.paymentSession.create({
      data: {
        transactionId: this.generateTrxId(),
        userId: targetUserId,
        brandId: brand.id,
        deviceId: targetDeviceId,
        agentUsername: resolvedAgentUsername,
        agentLayer: resolvedAgentLayer,
        receiverNumber: rawReceiverNumber || null,
        receiverAccountType: rawReceiverNumber ? rawAccountType : null,
        customerName: dto.cus_name || 'Customer',
        customerEmail: dto.cus_email || 'customer@example.com',
        amount,
        feeAmount,
        totalAmount,
        currency: brand.currency,
        successUrl: dto.success_url,
        cancelUrl: dto.cancel_url,
        webhookUrl: dto.webhook_url || null,
        returnType: dto.return_type || 'GET',
        metadata: baseMeta as any,
        status: 'INITIATED',
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });

    const checkoutBase = this.config.get<string>('CHECKOUT_BASE_URL', 'https://bijliplay.online/pay');
    return {
      status: 1,
      message: 'Payment Link',
      session_id: session.id,
      transaction_id: session.transactionId,
      agent_username: resolvedAgentUsername,
      agent_layer: resolvedAgentLayer,
      receiver_number: session.receiverNumber,
      payment_url: `${checkoutBase}/${session.id}`,
    };
  }

  /** Authenticated Client / Sub-Agent Quick Test Payment from Dashboard */
  async createMerchantTestPayment(userId: string, brandId: string, amount: number, originUrl: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, layer: true, rootOwnerId: true, agentCode: true },
    });
    if (!user) throw new NotFoundException('Account not found');
    const brandOwnerId = user.layer === 'OWNER' ? user.id : user.rootOwnerId || user.id;
    const brand = await this.prisma.brand.findFirst({ where: { id: brandId, userId: brandOwnerId } });
    if (!brand) throw new NotFoundException('Brand not found');
    const cleanOrigin = (originUrl || this.config.get<string>('WEB_URL', 'https://bijliplay.online')).replace(/\/+$/, '');
    return this.createPayment(
      brand.apiKey,
      brand.secretKey || '',
      'dashboard-test',
      {
        cus_name: 'Test Customer',
        cus_email: 'test@bijliplay.online',
        amount,
        agent_code: user.layer !== 'OWNER' ? user.agentCode || undefined : undefined,
        success_url: `${cleanOrigin}/dashboard?paid=1`,
        cancel_url: `${cleanOrigin}/dashboard?cancel=1`,
      },
      true,
    );
  }

  /** POST /api/payment/verify */
  async verifyPayment(apiKey: string, secretKey: string, callerIp: string, transactionId: string) {
    const brand = await this.authorizeBrandRequest(apiKey, secretKey, callerIp, false);
    if (!transactionId) {
      throw new BadRequestException({ status: 0, message: 'Required field missing' });
    }

    const session = await this.prisma.paymentSession.findFirst({
      where: { transactionId, brandId: brand.id },
      include: { transaction: true, user: { select: { agentCode: true, layer: true } } },
    });

    if (!session) {
      return { status: 0, message: 'failed' };
    }

    const status =
      session.status === 'COMPLETED'
        ? 'COMPLETED'
        : session.status === 'PENDING'
          ? 'PENDING'
          : 'ERROR';

    return {
      cus_name: session.customerName,
      cus_email: session.customerEmail,
      amount: Number(session.amount),
      fee_amount: Number(session.feeAmount),
      transaction_id: session.transactionId,
      agent_username: session.agentUsername ?? session.user?.agentCode ?? null,
      agent_layer: session.agentLayer ?? session.user?.layer ?? 'OWNER',
      receiver_number: session.receiverNumber ?? null,
      metadata: session.metadata,
      payment_method: session.transaction?.gatewayCode ?? null,
      external_trx_id: session.transaction?.externalTrxId ?? null,
      status,
    };
  }

  /** Public Checkout Session loader for /pay/[id] */
  async getCheckoutSession(sessionId: string) {
    const session = await this.prisma.paymentSession.findUnique({
      where: { id: sessionId },
      include: {
        user: { select: { id: true, status: true, layer: true, agentCode: true } },
        brand: true,
        device: { select: { id: true, status: true, agentUsername: true, agentLayer: true } },
        transaction: true,
      },
    });
    if (!session) throw new NotFoundException('Payment session not found');
    if (
      session.user.status !== 'ACTIVE' ||
      session.brand.status !== 'ACTIVE' ||
      !(await isUserChainActive(this.prisma, session.userId))
    ) {
      throw new ForbiddenException('Merchant account is currently suspended.');
    }
    if (session.deviceId && (!session.device || session.device.status !== 'ACTIVE')) {
      throw new ForbiddenException('This agent App Key has been turned OFF by the Owner.');
    }

    const [targetWalletSettings, gateways, designRowV2, designRowLegacy] = await Promise.all([
      session.receiverNumber
        ? Promise.resolve([])
        : this.prisma.userWalletSetting.findMany({
            where: {
              userId: session.userId,
              brandId: session.brandId,
              isActive: true,
            },
            orderBy: { createdAt: 'desc' },
          }),
      this.prisma.paymentGateway.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.systemOption.findUnique({ where: { key: 'checkout_design_v2' } }),
      this.prisma.systemOption.findUnique({ where: { key: 'checkout_design' } }),
    ]);
    const activeGatewayCodes = new Set(gateways.map((g) => g.code));

    const defaultDesign = {
      headerTitle: 'PAY SERVICE',
      logoUrl: null as string | null,
      headerBgStart: '#1B4B8A',
      headerBgEnd: '#006B3E',
      primaryColor: '#006B3E',
      cardStyle: 'cashier',
      language: 'bn',
      showTimer: false,
      showOrderMeta: false,
      footerText: 'Secured by BijliPay Automated Verification',
      customNotice: '',
    };
    let checkoutDesign = defaultDesign;
    if (designRowV2?.value) {
      try {
        checkoutDesign = { ...defaultDesign, ...JSON.parse(designRowV2.value) };
      } catch {
        checkoutDesign = defaultDesign;
      }
    } else if (designRowLegacy?.value) {
      try {
        const legacy = JSON.parse(designRowLegacy.value);
        checkoutDesign = {
          ...defaultDesign,
          ...(legacy?.logoUrl ? { logoUrl: legacy.logoUrl } : {}),
        };
      } catch {
        checkoutDesign = defaultDesign;
      }
    }

    // Detect method requested by the integrating website (e.g. bKash / Nagad / Rocket / Upay)
    const metaObj = (session.metadata && typeof session.metadata === 'object' ? session.metadata : {}) as Record<string, any>;
    const preferredMethod = String(metaObj.method || metaObj.payment_method || '').trim().toLowerCase() || null;

    let exposedWallets: Array<{
      id: string;
      gatewayCode: string;
      gatewayName: string;
      accentColor: string;
      logoUrl: string | null;
      category: string;
      accountType: string;
      accountValue: string;
      instructions: string | null;
    }> = [];
    let lockedMethod = false;

    if (session.receiverNumber) {
      // Dynamic Agent-Panel Number Mode (6Play Admin/Super/Master sets number directly in 6Play panel!)
      const gwCode = preferredMethod || 'bkash';
      const gw = gateways.find((g) => g.code.toLowerCase() === gwCode);
      exposedWallets = [
        {
          id: `dynamic-${session.id}`,
          gatewayCode: gw?.code || gwCode,
          gatewayName: gw?.name || gwCode.toUpperCase(),
          accentColor: gw?.accentColor || '#E2136E',
          logoUrl: gw?.logoUrl || null,
          category: gw?.category || 'mobile',
          accountType: session.receiverAccountType || 'personal',
          accountValue: session.receiverNumber,
          instructions: null,
        },
      ];
      lockedMethod = true;
    } else {
      const allActiveWallets = targetWalletSettings
        .filter((w) => activeGatewayCodes.has(w.gatewayCode))
        .map((w) => {
          const gw = gateways.find((g) => g.code === w.gatewayCode);
          return {
            id: w.id,
            gatewayCode: w.gatewayCode,
            gatewayName: gw?.name || w.gatewayCode.toUpperCase(),
            accentColor: gw?.accentColor || '#2563EB',
            logoUrl: gw?.logoUrl || null,
            category: w.category,
            accountType: w.accountType,
            accountValue: w.accountValue,
            instructions: w.instructions,
          };
        });

      const matchedWallets = preferredMethod
        ? allActiveWallets.filter((w) => w.gatewayCode.toLowerCase() === preferredMethod)
        : [];
      lockedMethod = Boolean(preferredMethod && matchedWallets.length > 0);
      exposedWallets = lockedMethod ? matchedWallets : allActiveWallets;
    }

    return {
      id: session.id,
      transactionId: session.transactionId,
      status: session.status,
      customerName: session.customerName,
      customerEmail: session.customerEmail,
      amount: Number(session.amount),
      feeAmount: Number(session.feeAmount),
      totalAmount: Number(session.totalAmount),
      currency: session.currency,
      successUrl: session.successUrl,
      cancelUrl: session.cancelUrl,
      expiresAt: session.expiresAt,
      preferredMethod,
      lockedMethod,
      checkoutDesign,
      brand: {
        name: session.brand.name,
        logoUrl: session.brand.logoUrl,
        domain: session.brand.domain,
      },
      wallets: exposedWallets,
      transaction: session.transaction
        ? {
            gatewayCode: session.transaction.gatewayCode,
            externalTrxId: session.transaction.externalTrxId,
            status: session.transaction.status,
          }
        : null,
    };
  }

  /**
   * Customer submits TrxID or Bank Reference at checkout.
   * Uses PostgreSQL FOR UPDATE SKIP LOCKED atomic locking to prevent double-spend.
   */
  async submitCheckout(
    sessionId: string,
    dto: { gatewayCode: string; category: string; trxId: string; proofUrl?: string },
  ) {
    const cleanTrx = dto.trxId.trim().toUpperCase();
    if (cleanTrx.length < 6) {
      throw new BadRequestException('Transaction ID must be at least 6 characters');
    }

    const session = await this.prisma.paymentSession.findUnique({
      where: { id: sessionId },
      include: {
        brand: true,
        user: { select: { status: true } },
        device: { select: { id: true, status: true } },
      },
    });
    if (!session) throw new NotFoundException('Payment session not found');
    if (session.user.status !== 'ACTIVE' || session.brand.status !== 'ACTIVE') {
      throw new ForbiddenException('Merchant account is currently suspended.');
    }
    if (session.deviceId && (!session.device || session.device.status !== 'ACTIVE')) {
      throw new ForbiddenException('This agent App Key has been turned OFF by the Owner.');
    }
    if (session.status === 'COMPLETED') {
      throw new BadRequestException('This payment has already been completed');
    }
    if (session.status === 'EXPIRED' || session.expiresAt < new Date()) {
      throw new BadRequestException('This payment session has expired');
    }

    if (dto.category === 'bank') {
      await this.prisma.$transaction(async (tx) => {
        await tx.bankProof.create({
          data: {
            sessionId: session.id,
            userId: session.userId,
            brandId: session.brandId,
            gatewayCode: dto.gatewayCode,
            referenceNo: cleanTrx,
            proofUrl: dto.proofUrl,
            status: 'PENDING',
          },
        });
        await tx.transaction.upsert({
          where: { sessionId: session.id },
          update: { gatewayCode: dto.gatewayCode, externalTrxId: cleanTrx, status: 'PENDING' },
          create: {
            sessionId: session.id,
            userId: session.userId,
            brandId: session.brandId,
            transactionId: session.transactionId,
            gatewayCode: dto.gatewayCode,
            externalTrxId: cleanTrx,
            amount: session.totalAmount,
            feeAmount: session.feeAmount,
            currency: session.currency,
            message: `Bank transfer proof submitted (${cleanTrx})`,
            status: 'PENDING',
          },
        });
        await tx.paymentSession.update({
          where: { id: session.id },
          data: { status: 'PENDING' },
        });
      });

      const payload = {
        paymentMethod: dto.gatewayCode,
        transactionId: session.transactionId,
        externalTrxId: cleanTrx,
        paymentAmount: Number(session.amount),
        paymentFee: Number(session.feeAmount),
        status: 'pending',
      };
      await this.enqueueWebhook(session.id, session.webhookUrl, 'payment.pending', payload, session.brand.secretKey);

      return {
        status: 'pending',
        message: 'Bank proof submitted for merchant review!',
        redirectUrl: this.appendQuery(session.successUrl, payload),
      };
    }

    const totalExpected = Number(session.totalAmount);
    const expectedMethod = dto.gatewayCode.trim().toLowerCase();
    const matched = await this.prisma.$transaction(async (tx) => {
      // STRICT DEVICE ISOLATION: if session is routed to a specific agent App Key (deviceId),
      // match ONLY SMS received on THAT exact agent's Android phone!
      const rows = session.deviceId
        ? await tx.$queryRaw<
            Array<{ id: string; address: string; rawMessage: string; parsedAmount: any; detectedMethod: string | null }>
          >`
            SELECT id, address, "rawMessage", "parsedAmount", "detectedMethod"
            FROM "SmsLog"
            WHERE "userId" = ${session.userId}
              AND "deviceId" = ${session.deviceId}
              AND status = 'UNMATCHED'
              AND UPPER(COALESCE("parsedTrxId", '')) = ${cleanTrx}
              AND LOWER(COALESCE("detectedMethod", '')) = ${expectedMethod}
              AND "parsedAmount" IS NOT NULL
              AND "createdAt" >= NOW() - INTERVAL '12 hours'
            ORDER BY "createdAt" DESC
            LIMIT 1
            FOR UPDATE SKIP LOCKED
          `
        : await tx.$queryRaw<
            Array<{ id: string; address: string; rawMessage: string; parsedAmount: any; detectedMethod: string | null }>
          >`
            SELECT id, address, "rawMessage", "parsedAmount", "detectedMethod"
            FROM "SmsLog"
            WHERE "userId" = ${session.userId}
              AND status = 'UNMATCHED'
              AND UPPER(COALESCE("parsedTrxId", '')) = ${cleanTrx}
              AND LOWER(COALESCE("detectedMethod", '')) = ${expectedMethod}
              AND "parsedAmount" IS NOT NULL
              AND "createdAt" >= NOW() - INTERVAL '12 hours'
            ORDER BY "createdAt" DESC
            LIMIT 1
            FOR UPDATE SKIP LOCKED
          `;

      const sms = rows[0];
      if (!sms) {
        return { ok: false as const, reason: 'Transaction ID not found in verified official SMS yet. Please double-check method & TrxID or wait a few seconds.' };
      }

      if (!isOfficialMfsSender(sms.address) || !isIncomingCreditSms(sms.rawMessage)) {
        return {
          ok: false as const,
          reason: 'Rejected: SMS did not come from an official MFS deposit sender.',
        };
      }

      if (sms.parsedAmount === null || Math.abs(Number(sms.parsedAmount) - totalExpected) > 0.01) {
        return {
          ok: false as const,
          reason: `Amount mismatch! Expected ${totalExpected} ${session.currency}, found ${Number(sms.parsedAmount)} in SMS.`,
        };
      }

      await tx.smsLog.update({
        where: { id: sms.id },
        data: { status: 'MATCHED', matchedTxId: session.transactionId },
      });

      await tx.transaction.create({
        data: {
          sessionId: session.id,
          userId: session.userId,
          brandId: session.brandId,
          transactionId: session.transactionId,
          gatewayCode: dto.gatewayCode,
          externalTrxId: cleanTrx,
          amount: session.totalAmount,
          feeAmount: session.feeAmount,
          currency: session.currency,
          message: sms.rawMessage,
          status: 'COMPLETED',
        },
      });

      await tx.paymentSession.update({
        where: { id: session.id },
        data: { status: 'COMPLETED' },
      });

      return { ok: true as const };
    });

    if (!matched.ok) {
      await this.enqueueWebhook(
        session.id,
        session.webhookUrl,
        'payment.failed',
        {
          paymentMethod: dto.gatewayCode,
          transactionId: session.transactionId,
          paymentAmount: Number(session.amount),
          paymentFee: Number(session.feeAmount),
          status: 'failed',
        },
        session.brand.secretKey,
      );
      throw new BadRequestException(matched.reason);
    }

    const metaForWebhook = (session.metadata && typeof session.metadata === 'object' ? session.metadata : {}) as Record<string, any>;
    const payload = {
      paymentMethod: dto.gatewayCode,
      transactionId: session.transactionId,
      externalTrxId: cleanTrx,
      paymentAmount: Number(session.amount),
      paymentFee: Number(session.feeAmount),
      agent_username: session.agentUsername || metaForWebhook.agent_username || null,
      agent_layer: session.agentLayer || metaForWebhook.agent_layer || 'OWNER',
      receiver_number: session.receiverNumber || null,
      metadata: metaForWebhook,
      status: 'completed',
    };
    await this.enqueueWebhook(session.id, session.webhookUrl, 'payment.completed', payload, session.brand.secretKey);

    return {
      status: 'completed',
      message: 'Payment verified successfully!',
      redirectUrl: this.appendQuery(session.successUrl, payload),
    };
  }

  async reviewBankProof(userId: string, proofId: string, approve: boolean) {
    const proof = await this.prisma.bankProof.findFirst({
      where: { id: proofId, userId },
      include: { session: { include: { brand: true } } },
    });
    if (!proof) throw new NotFoundException('Bank proof not found');

    const newStatus = approve ? 'COMPLETED' : 'FAILED';
    await this.prisma.$transaction(async (tx) => {
      await tx.bankProof.update({
        where: { id: proof.id },
        data: { status: newStatus, reviewedAt: new Date() },
      });
      await tx.paymentSession.update({
        where: { id: proof.sessionId },
        data: { status: newStatus },
      });
      await tx.transaction.updateMany({
        where: { sessionId: proof.sessionId },
        data: { status: newStatus },
      });
    });

    await this.enqueueWebhook(
      proof.sessionId,
      proof.session.webhookUrl,
      approve ? 'payment.completed' : 'payment.failed',
      {
        paymentMethod: proof.gatewayCode,
        transactionId: proof.session.transactionId,
        paymentAmount: Number(proof.session.amount),
        paymentFee: Number(proof.session.feeAmount),
        status: approve ? 'completed' : 'failed',
      },
      proof.session.brand.secretKey,
    );

    return { id: proof.id, status: newStatus };
  }

  async listMerchantTransactions(userId: string) {
    return this.prisma.transaction.findMany({
      where: { userId },
      include: {
        brand: { select: { name: true, domain: true } },
        session: {
          select: {
            customerName: true,
            customerEmail: true,
            agentUsername: true,
            agentLayer: true,
            receiverNumber: true,
            webhookDeliveries: { orderBy: { createdAt: 'desc' }, take: 3 },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async listBankProofs(userId: string) {
    return this.prisma.bankProof.findMany({
      where: { userId },
      include: { brand: { select: { name: true } }, session: { select: { customerName: true, amount: true, transactionId: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async resendWebhook(userId: string, deliveryId: string) {
    const delivery = await this.prisma.webhookDelivery.findFirst({
      where: { id: deliveryId, session: { userId } },
      include: { session: { include: { brand: true } } },
    });
    if (!delivery) throw new NotFoundException('Webhook delivery not found');

    await this.prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: { status: 'PENDING' },
    });
    await this.webhookQueue.add(
      'deliver-webhook',
      {
        deliveryId: delivery.id,
        url: delivery.url,
        payload: delivery.payload as Record<string, unknown>,
        secretKey: delivery.session.brand.secretKey,
      },
      { attempts: 5, backoff: { type: 'exponential', delay: 5000 } },
    );
    return { queued: true, deliveryId: delivery.id };
  }

  private appendQuery(baseUrl: string, params: Record<string, unknown>): string {
    try {
      const url = new URL(baseUrl);
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
      }
      return url.toString();
    } catch {
      return baseUrl;
    }
  }
}
