import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { BrandsService } from '../brands/brands.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brands: BrandsService,
    @InjectQueue('webhook-queue') private readonly webhookQueue: Queue,
    @InjectQueue('sms-ingest-queue') private readonly smsQueue: Queue,
  ) {}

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

    return {
      stats: {
        totalUsers,
        activeUsers,
        suspendedUsers,
        totalBrands,
        totalWallets,
        totalDevices,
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
    };
  }

  async listUsers() {
    const users = await this.prisma.user.findMany({
      include: {
        brands: {
          select: { id: true, name: true, domain: true, allowedIps: true, status: true, _count: { select: { walletSettings: true } } },
        },
        _count: { select: { brands: true, transactions: true, devices: true, walletSettings: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return users.map(({ passwordHash: _pw, ...u }) => ({ ...u, balance: Number(u.balance) }));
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

    // Optionally pre-create their first brand if Owner entered one
    if (dto.brandName && dto.brandDomain) {
      await this.brands.create(user.id, {
        name: dto.brandName,
        domain: dto.brandDomain,
        initialIp: dto.initialIp,
      });
    }

    const { passwordHash: _pw, ...safeUser } = user;
    return { ...safeUser, balance: Number(safeUser.balance) };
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
    return { success: true, message: `Password updated for ${user.email}` };
  }

  async deleteClient(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Client not found');
    await this.brands.invalidateUserBrandCaches(userId);
    await this.prisma.user.delete({ where: { id: userId } });
    return { deleted: true };
  }

  /** Full Client Overflow Inspector for Owner */
  async getClientOverview(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Client not found');

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [brands, devices, smsLogs, transactions, webhooks, totalAgg, todayAgg] = await Promise.all([
      this.prisma.brand.findMany({
        where: { userId },
        include: { walletSettings: { orderBy: { createdAt: 'desc' } }, _count: { select: { transactions: true } } },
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
    ]);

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
      devices,
      smsLogs: smsLogs.map((s) => ({ ...s, parsedAmount: s.parsedAmount !== null ? Number(s.parsedAmount) : null })),
      transactions: transactions.map((t) => ({ ...t, amount: Number(t.amount) })),
      webhooks,
    };
  }

  async listGateways() {
    return this.prisma.paymentGateway.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  async toggleGateway(id: string) {
    const gw = await this.prisma.paymentGateway.findUnique({ where: { id } });
    if (!gw) throw new NotFoundException('Gateway not found');
    return this.prisma.paymentGateway.update({ where: { id }, data: { isActive: !gw.isActive } });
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
