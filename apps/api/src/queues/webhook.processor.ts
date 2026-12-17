import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';

export interface WebhookJobPayload {
  deliveryId: string;
  url: string;
  payload: Record<string, unknown>;
}

@Processor('webhook-queue')
export class WebhookProcessor extends WorkerHost {
  private readonly logger = new Logger(WebhookProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<WebhookJobPayload>): Promise<void> {
    const { deliveryId, url, payload } = job.data;
    const attempt = job.attemptsMade + 1;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'SorolPay-Webhook/2.0',
          'X-SorolPay-Delivery': deliveryId,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }

      await this.prisma.webhookDelivery.update({
        where: { id: deliveryId },
        data: {
          attempts: attempt,
          lastHttpStatus: res.status,
          lastError: null,
          status: 'DELIVERED',
          deliveredAt: new Date(),
        },
      });
      this.logger.log(`Webhook ${deliveryId} delivered to ${url} (HTTP ${res.status})`);
    } catch (err: any) {
      const msg = err?.message || 'Unknown webhook error';
      const maxAttempts = job.opts.attempts ?? 5;
      await this.prisma.webhookDelivery.update({
        where: { id: deliveryId },
        data: {
          attempts: attempt,
          lastError: msg.slice(0, 500),
          status: attempt >= maxAttempts ? 'FAILED' : 'PENDING',
        },
      });
      this.logger.warn(`Webhook ${deliveryId} attempt ${attempt}/${maxAttempts} failed: ${msg}`);
      throw err; // Let BullMQ retry with exponential backoff
    }
  }
}
