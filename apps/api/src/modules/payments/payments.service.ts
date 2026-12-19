import { BadRequestException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import * as crypto from 'crypto';
import { isIncomingCreditSms, isOfficialMfsSender } from '@sorolpay/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { isUserChainActive } from '../../common/layer-utils';
import { BrandsService, ResolvedBrandAuth } from '../brands/brands.service';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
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

    // Optional Layer Routing: route payment to a specific Admin / Super Agent / Master Agent via agent_code
    const rawAgentCode = String(dto.agent_code || (baseMeta as any).agent_code || '').trim();
    let targetUserId = brand.userId;
    let resolvedAgentCode: string | null = null;
    let resolvedAgentLayer: string = 'OWNER';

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
      resolvedAgentCode = targetAgent.agentCode;
      resolvedAgentLayer = targetAgent.layer;
      (baseMeta as any).agent_code = targetAgent.agentCode;
      (baseMeta as any).agent_layer = targetAgent.layer;
    }

    const session = await this.prisma.paymentSession.create({
      data: {
        transactionId: this.generateTrxId(),
        userId: targetUserId,
        brandId: brand.id,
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
      agent_code: resolvedAgentCode,
      agent_layer: resolvedAgentLayer,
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
      agent_code: session.user?.agentCode ?? null,
      agent_layer: session.user?.layer ?? 'OWNER',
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
        transaction: true,
      },
    });
    if (!session) throw new NotFoundException('Payment session not found');
    if (
      session.user.status !== 'ACTIVE' ||
      session.brand.status !== 'ACTIVE' ||
      !(await isUserChainActive(this.prisma, session.userId))
    ) {
      throw new ForbiddenException('Merchant or agent account is currently suspended.');
    }

    // Load ONLY the target user's (Owner or specific Admin/Super/Master Agent's) active payment numbers!
    const targetWalletSettings = await this.prisma.userWalletSetting.findMany({
      where: {
        userId: session.userId,
        brandId: session.brandId,
        isActive: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const [gateways, designRowV2, designRowLegacy] = await Promise.all([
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

    // Detect method requested by the integrating website (e.g. bKash / Nagad / Rocket / Upay)
    const metaObj = (session.metadata && typeof session.metadata === 'object' ? session.metadata : {}) as Record<string, any>;
    const preferredMethod = String(metaObj.method || metaObj.payment_method || '').trim().toLowerCase() || null;
    const matchedWallets = preferredMethod
      ? allActiveWallets.filter((w) => w.gatewayCode.toLowerCase() === preferredMethod)
      : [];
    const lockedMethod = Boolean(preferredMethod && matchedWallets.length > 0);
    const exposedWallets = lockedMethod ? matchedWallets : allActiveWallets;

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
      include: { brand: true, user: { select: { status: true } } },
    });
    if (!session) throw new NotFoundException('Payment session not found');
    if (session.user.status !== 'ACTIVE' || session.brand.status !== 'ACTIVE') {
      throw new ForbiddenException('Merchant account is currently suspended.');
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
      const rows = await tx.$queryRaw<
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
      agent_code: metaForWebhook.agent_code || null,
      agent_layer: metaForWebhook.agent_layer || 'OWNER',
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
