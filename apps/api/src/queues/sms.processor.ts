import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { parseMfsSms } from '@sorolpay/shared';
import { PrismaService } from '../prisma/prisma.service';

export interface SmsIngestPayload {
  userId: string;
  address: string;
  rawMessage: string;
}

@Processor('sms-ingest-queue')
export class SmsProcessor extends WorkerHost {
  private readonly logger = new Logger(SmsProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<SmsIngestPayload>): Promise<void> {
    const { userId, address, rawMessage } = job.data;
    const parsed = parseMfsSms(address, rawMessage);

    // Deduplicate by parsedTrxId for this merchant if present
    if (parsed.trxId) {
      const exists = await this.prisma.smsLog.findFirst({
        where: { userId, parsedTrxId: parsed.trxId },
      });
      if (exists) {
        this.logger.debug(`Duplicate SMS TrxID ${parsed.trxId} ignored for user ${userId}`);
        return;
      }
    }

    await this.prisma.smsLog.create({
      data: {
        userId,
        address,
        rawMessage,
        detectedMethod: parsed.detectedMethod,
        parsedTrxId: parsed.trxId,
        parsedAmount: parsed.amount !== null ? parsed.amount : undefined,
        senderNumber: parsed.senderNumber,
        status: 'UNMATCHED',
      },
    });
    this.logger.log(`Ingested SMS for user ${userId} (method=${parsed.detectedMethod}, trx=${parsed.trxId}, amt=${parsed.amount})`);
  }
}
