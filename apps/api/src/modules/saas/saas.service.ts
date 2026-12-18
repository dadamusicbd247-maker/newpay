import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { PaymentsService } from '../payments/payments.service';

@Injectable()
export class SaasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
  ) {}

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
    const [user, activePlan, brandCount, deviceCount, completedAgg, pendingCount, failedCount, recentTx, recentWebhooks, unmatchedSms] =
      await Promise.all([
        this.prisma.user.findUnique({ where: { id: userId }, select: { firstName: true, lastName: true, email: true, balance: true, referralCode: true } }),
        this.prisma.userPlan.findFirst({ where: { userId, isActive: true }, include: { plan: true }, orderBy: { expiresAt: 'desc' } }),
        this.prisma.brand.count({ where: { userId } }),
        this.prisma.device.count({ where: { userId } }),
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

    return {
      user: { ...user, balance: Number(user?.balance ?? 0) },
      activePlan,
      stats: {
        totalVolume: Number(completedAgg._sum.amount ?? 0),
        completedCount: completedAgg._count,
        pendingCount,
        failedCount,
        brandCount,
        deviceCount,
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
}
