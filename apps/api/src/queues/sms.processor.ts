import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { parseMfsSms } from '@sorolpay/shared';
import { PrismaService } from '../prisma/prisma.service';

export interface SmsIngestPayload {
  userId: string;
  deviceId?: string | null;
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
    const { userId, deviceId, address, rawMessage } = job.data;
    const parsed = parseMfsSms(address, rawMessage);

    // Double-check 5-layer anti-fake-SMS rules inside worker
    if (!parsed.isOfficialSender || !parsed.isIncomingCredit || !parsed.trxId || parsed.amount === null || parsed.amount <= 0) {
      this.logger.warn(
        `Rejected non-deposit or unofficial SMS for user ${userId} (addr=${address}, official=${parsed.isOfficialSender}, incoming=${parsed.isIncomingCredit}, trx=${parsed.trxId})`,
      );
      return;
    }

    // Deduplicate by parsedTrxId + method (+ deviceId when scoped) for this merchant
    const exists = await this.prisma.smsLog.findFirst({
      where: {
        userId,
        ...(deviceId ? { deviceId } : {}),
        parsedTrxId: parsed.trxId,
        detectedMethod: parsed.detectedMethod,
      },
    });
    if (exists) {
      this.logger.debug(`Duplicate SMS TrxID ${parsed.trxId} ignored for user ${userId}`);
      return;
    }

    await this.prisma.smsLog.create({
      data: {
        userId,
        deviceId: deviceId || null,
        address: address.trim(),
        rawMessage: rawMessage.trim(),
        detectedMethod: parsed.detectedMethod,
        parsedTrxId: parsed.trxId,
        parsedAmount: parsed.amount,
        senderNumber: parsed.senderNumber,
        status: 'UNMATCHED',
      },
    });
    this.logger.log(`Ingested verified SMS for user ${userId} (device=${deviceId || 'default'}, method=${parsed.detectedMethod}, trx=${parsed.trxId}, amt=${parsed.amount})`);
  }
}
