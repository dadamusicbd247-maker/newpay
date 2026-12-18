import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { PrismaService } from './prisma/prisma.service';
import { RedisModule } from './redis/redis.module';
import { QueuesModule } from './queues/queues.module';
import { AuthModule } from './modules/auth/auth.module';
import { BrandsModule } from './modules/brands/brands.module';
import { DevicesModule } from './modules/devices/devices.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { SaasModule } from './modules/saas/saas.module';
import { AdminModule } from './modules/admin/admin.module';

@Controller()
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('health')
  health() {
    return { status: 'ok', service: 'bijlipay-api', timestamp: new Date().toISOString() };
  }

  @Get('api/branding')
  async getPublicBranding() {
    const defaults = { brandName: 'BijliPay', logoUrl: '/bijlipay-logo.svg' };
    try {
      const row = await this.prisma.systemOption.findUnique({ where: { key: 'site_branding' } });
      if (!row?.value) return defaults;
      const parsed = JSON.parse(row.value);
      return {
        brandName: parsed.brandName || defaults.brandName,
        logoUrl: parsed.logoUrl || defaults.logoUrl,
      };
    } catch {
      return defaults;
    }
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    RedisModule,
    QueuesModule,
    AuthModule,
    BrandsModule,
    DevicesModule,
    PaymentsModule,
    SaasModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
