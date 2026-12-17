import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';

@Processor('maintenance-queue')
export class MaintenanceProcessor extends WorkerHost {
  private readonly logger = new Logger(MaintenanceProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name === 'expire-sessions') {
      const res = await this.prisma.paymentSession.updateMany({
        where: {
          status: 'INITIATED',
          expiresAt: { lt: new Date() },
        },
        data: { status: 'EXPIRED' },
      });
      if (res.count > 0) {
        this.logger.log(`Expired ${res.count} stale payment sessions`);
      }

      // Expire old user plans
      await this.prisma.userPlan.updateMany({
        where: { isActive: true, expiresAt: { lt: new Date() } },
        data: { isActive: false },
      });
    }
  }
}
