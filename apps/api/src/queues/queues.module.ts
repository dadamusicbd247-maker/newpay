import { Global, Module, OnModuleInit } from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { WebhookProcessor } from './webhook.processor';
import { SmsProcessor } from './sms.processor';
import { MaintenanceProcessor } from './maintenance.processor';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('REDIS_HOST', '127.0.0.1'),
          port: Number(config.get<string>('REDIS_PORT', '6379')),
          password: config.get<string>('REDIS_PASSWORD') || undefined,
        },
      }),
    }),
    BullModule.registerQueue(
      { name: 'webhook-queue' },
      { name: 'sms-ingest-queue' },
      { name: 'maintenance-queue' },
    ),
  ],
  providers: [WebhookProcessor, SmsProcessor, MaintenanceProcessor],
  exports: [BullModule],
})
export class QueuesModule implements OnModuleInit {
  constructor(
    @InjectQueue('maintenance-queue') private readonly maintenanceQueue: Queue,
  ) {}

  async onModuleInit() {
    // Schedule session/plan expiration every 5 minutes
    await this.maintenanceQueue.add(
      'expire-sessions',
      {},
      {
        repeat: { every: 5 * 60 * 1000 },
        jobId: 'expire-sessions-repeatable',
        removeOnComplete: true,
        removeOnFail: 20,
      },
    );
  }
}
