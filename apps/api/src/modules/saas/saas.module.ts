import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { SaasController } from './saas.controller';
import { SaasService } from './saas.service';

@Module({
  imports: [PaymentsModule],
  controllers: [SaasController],
  providers: [SaasService],
})
export class SaasModule {}
