import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('webhook-queue') private readonly webhookQueue: Queue,
    @InjectQueue('sms-ingest-queue') private readonly smsQueue: Queue,
  ) {}

  async getDashboard() {
    const [
      totalUsers,
      activeUsers,
      totalBrands,
      totalDevices,
      txAgg,
      pendingTx,
      pendingTickets,
      webhookCounts,
      smsCounts,
      recentTransactions,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: 'ACTIVE' } }),
      this.prisma.brand.count(),
      this.prisma.device.count(),
      this.prisma.transaction.aggregate({ where: { status: 'COMPLETED' }, _sum: { amount: true }, _count: true }),
      this.prisma.transaction.count({ where: { status: 'PENDING' } }),
      this.prisma.ticket.count({ where: { status: 'PENDING' } }),
      this.webhookQueue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed'),
      this.smsQueue.getJobCounts('waiting', 'active', 'completed', 'failed'),
      this.prisma.transaction.findMany({
        include: {
          user: { select: { email: true, firstName: true, lastName: true } },
          brand: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 15,
      }),
    ]);

    return {
      stats: {
        totalUsers,
        activeUsers,
        totalBrands,
        totalDevices,
        completedVolume: Number(txAgg._sum.amount ?? 0),
        completedCount: txAgg._count,
        pendingTx,
        pendingTickets,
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
      include: { _count: { select: { brands: true, transactions: true, devices: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return users.map(({ passwordHash: _pw, ...u }) => ({ ...u, balance: Number(u.balance) }));
  }

  async setUserStatus(userId: string, status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED') {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const updated = await this.prisma.user.update({ where: { id: userId }, data: { status } });
    return { id: updated.id, status: updated.status };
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
