import { Module } from '@nestjs/common';
import { BrandsModule } from '../brands/brands.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [BrandsModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
