import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

export interface WebhookJobPayload {
  deliveryId: string;
  url: string;
  payload: Record<string, unknown>;
  secretKey?: string | null;
}

@Processor('webhook-queue')
export class WebhookProcessor extends WorkerHost {
  private readonly logger = new Logger(WebhookProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<WebhookJobPayload>): Promise<void> {
    const { deliveryId, url, payload, secretKey } = job.data;
    const attempt = job.attemptsMade + 1;
    const bodyStr = JSON.stringify(payload);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': 'BijliPay-Webhook/2.0',
        'X-BijliPay-Delivery': deliveryId,
      };
      if (secretKey) {
        const sig = crypto.createHmac('sha256', secretKey).update(bodyStr).digest('hex');
        headers['X-BijliPay-Signature'] = sig;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: bodyStr,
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
      throw err;
    }
  }
}
