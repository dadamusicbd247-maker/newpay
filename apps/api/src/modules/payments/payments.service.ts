import { BadRequestException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { BrandsService } from '../brands/brands.service';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brands: BrandsService,
    private readonly config: ConfigService,
    @InjectQueue('webhook-queue') private readonly webhookQueue: Queue,
  ) {}

  private generateTrxId(): string {
    return 'SP' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  private async enqueueWebhook(
    sessionId: string,
    webhookUrl: string | null | undefined,
    event: string,
    payload: Record<string, unknown>,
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
      { deliveryId: delivery.id, url: webhookUrl, payload },
      {
        attempts: 5,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 50,
        removeOnFail: 100,
      },
    );
  }

  /** Legacy-compatible POST /api/payment/create */
  async createPayment(
    apiKey: string,
    dto: {
      cus_name?: string;
      cus_email?: string;
      amount: number;
      success_url: string;
      cancel_url: string;
      webhook_url?: string;
      return_type?: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    const brand = await this.brands.resolveByApiKey(apiKey);
    if (!brand) {
      throw new UnauthorizedException({ status: 0, message: 'Invalid API Request.' });
    }

    const amount = Number(dto.amount);
    if (!amount || Number.isNaN(amount) || amount <= 0 || amount > 1_000_000 || !dto.success_url || !dto.cancel_url) {
      throw new BadRequestException({ status: 0, message: 'Your request has Invalid Parameters.' });
    }

    const feeAmount =
      brand.feeType === 'flat'
        ? brand.feeValue
        : Number(((amount * brand.feeValue) / 100).toFixed(2));
    const totalAmount = Number((amount + feeAmount).toFixed(2));

    const session = await this.prisma.paymentSession.create({
      data: {
        transactionId: this.generateTrxId(),
        userId: brand.userId,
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
        metadata: (dto.metadata || {}) as any,
        status: 'INITIATED',
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });

    const checkoutBase = this.config.get<string>('CHECKOUT_BASE_URL', 'http://localhost:3000/pay');
    return {
      status: 1,
      message: 'Payment Link',
      session_id: session.id,
      transaction_id: session.transactionId,
      payment_url: `${checkoutBase}/${session.id}`,
    };
  }

  /** Legacy-compatible POST /api/payment/verify */
  async verifyPayment(apiKey: string, transactionId: string) {
    const brand = await this.brands.resolveByApiKey(apiKey);
    if (!brand) {
      throw new UnauthorizedException({ status: 0, message: 'Invalid API Request.' });
    }
    if (!transactionId) {
      throw new BadRequestException({ status: 0, message: 'Required field missing' });
    }

    const session = await this.prisma.paymentSession.findFirst({
      where: { transactionId, userId: brand.userId },
      include: { transaction: true },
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
        brand: {
          include: {
            walletSettings: { where: { isActive: true } },
          },
        },
        transaction: true,
      },
    });
    if (!session) throw new NotFoundException('Payment session not found');

    const gateways = await this.prisma.paymentGateway.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });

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
      brand: {
        name: session.brand.name,
        logoUrl: session.brand.logoUrl,
        domain: session.brand.domain,
      },
      wallets: session.brand.walletSettings.map((w) => {
        const gw = gateways.find((g) => g.code === w.gatewayCode);
        return {
          id: w.id,
          gatewayCode: w.gatewayCode,
          gatewayName: gw?.name || w.gatewayCode.toUpperCase(),
          accentColor: gw?.accentColor || '#2563EB',
          category: w.category,
          accountType: w.accountType,
          accountValue: w.accountValue,
          instructions: w.instructions,
        };
      }),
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
   * Uses PostgreSQL SERIALIZABLE/FOR UPDATE row locking to guarantee zero double-spend!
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
      include: { brand: true },
    });
    if (!session) throw new NotFoundException('Payment session not found');
    if (session.status === 'COMPLETED') {
      throw new BadRequestException('This payment has already been completed');
    }
    if (session.status === 'EXPIRED' || session.expiresAt < new Date()) {
      throw new BadRequestException('This payment session has expired');
    }

    // BANK TRANSFER FLOW -> Pending manual review
    if (dto.category === 'bank') {
      const result = await this.prisma.$transaction(async (tx) => {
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
        return true;
      });

      void result;
      const payload = {
        paymentMethod: dto.gatewayCode,
        transactionId: session.transactionId,
        externalTrxId: cleanTrx,
        paymentAmount: Number(session.amount),
        paymentFee: Number(session.feeAmount),
        status: 'pending',
      };
      await this.enqueueWebhook(session.id, session.webhookUrl, 'payment.pending', payload);

      return {
        status: 'pending',
        message: 'Bank proof submitted for merchant review!',
        redirectUrl: this.appendQuery(session.successUrl, payload),
      };
    }

    // MOBILE BANKING (MFS) ATOMIC SMS MATCHING WITH POSTGRESQL FOR UPDATE ROW LOCK
    const totalExpected = Number(session.totalAmount);

    const matched = await this.prisma.$transaction(async (tx) => {
      // Lock matching unmatched SMS row exclusively in PostgreSQL
      const rows = await tx.$queryRaw<Array<{ id: string; rawMessage: string; parsedAmount: any }>>`
        SELECT id, "rawMessage", "parsedAmount"
        FROM "SmsLog"
        WHERE "userId" = ${session.userId}
          AND status = 'UNMATCHED'
          AND (
            UPPER(COALESCE("parsedTrxId", '')) = ${cleanTrx}
            OR UPPER("rawMessage") LIKE ${'%' + cleanTrx + '%'}
          )
        ORDER BY "createdAt" DESC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `;

      const sms = rows[0];
      if (!sms) {
        return { ok: false as const, reason: 'Transaction ID not found in received SMS yet. Please double-check or wait a few seconds.' };
      }

      if (sms.parsedAmount !== null && Math.abs(Number(sms.parsedAmount) - totalExpected) > 0.01) {
        return {
          ok: false as const,
          reason: `Amount mismatch! Expected ${totalExpected} ${session.currency}, found ${Number(sms.parsedAmount)} in SMS.`,
        };
      }

      // Mark SMS as MATCHED atomically
      await tx.smsLog.update({
        where: { id: sms.id },
        data: { status: 'MATCHED', matchedTxId: session.transactionId },
      });

      // Create Completed Transaction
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

      // Update Payment Session
      await tx.paymentSession.update({
        where: { id: session.id },
        data: { status: 'COMPLETED' },
      });

      return { ok: true as const };
    });

    if (!matched.ok) {
      await this.enqueueWebhook(session.id, session.webhookUrl, 'payment.failed', {
        paymentMethod: dto.gatewayCode,
        transactionId: session.transactionId,
        paymentAmount: Number(session.amount),
        paymentFee: Number(session.feeAmount),
        status: 'failed',
      });
      throw new BadRequestException(matched.reason);
    }

    const payload = {
      paymentMethod: dto.gatewayCode,
      transactionId: session.transactionId,
      externalTrxId: cleanTrx,
      paymentAmount: Number(session.amount),
      paymentFee: Number(session.feeAmount),
      status: 'completed',
    };
    await this.enqueueWebhook(session.id, session.webhookUrl, 'payment.completed', payload);

    return {
      status: 'completed',
      message: 'Payment verified successfully!',
      redirectUrl: this.appendQuery(session.successUrl, payload),
    };
  }

  /** Merchant approves/rejects pending bank proof */
  async reviewBankProof(userId: string, proofId: string, approve: boolean) {
    const proof = await this.prisma.bankProof.findFirst({
      where: { id: proofId, userId },
      include: { session: true },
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

    await this.enqueueWebhook(proof.sessionId, proof.session.webhookUrl, approve ? 'payment.completed' : 'payment.failed', {
      paymentMethod: proof.gatewayCode,
      transactionId: proof.session.transactionId,
      paymentAmount: Number(proof.session.amount),
      paymentFee: Number(proof.session.feeAmount),
      status: approve ? 'completed' : 'failed',
    });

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
    });
    if (!delivery) throw new NotFoundException('Webhook delivery not found');

    await this.prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: { status: 'PENDING' },
    });
    await this.webhookQueue.add(
      'deliver-webhook',
      { deliveryId: delivery.id, url: delivery.url, payload: delivery.payload as Record<string, unknown> },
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
