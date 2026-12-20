import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString } from 'class-validator';
import { Request } from 'express';
import { MerchantGuard } from '../auth/auth.guards';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { DevicesService } from './devices.service';

class CreateDeviceDto {
  @IsString()
  name!: string;
}

@ApiTags('Android Devices & SMS Sync')
@Controller()
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  /** Android App connect (VPN ON) — supports app_key / device_key alone or with user_email */
  @Post('api/device-connect')
  deviceConnect(@Body() body: any, @Req() req: Request) {
    const email = body.user_email ?? (req.query.user_email as string) ?? '';
    const key = body.app_key ?? body.device_key ?? (req.query.app_key as string) ?? (req.query.device_key as string);
    const ip = body.device_ip ?? (req.query.device_ip as string) ?? req.ip;
    return this.devices.connectDevice(email, key, ip);
  }

  /** Android App disconnect (VPN OFF) */
  @Post('api/device-disconnect')
  deviceDisconnect(@Body() body: any, @Req() req: Request) {
    const email = body.user_email ?? (req.query.user_email as string) ?? '';
    const key = body.app_key ?? body.device_key ?? (req.query.app_key as string) ?? (req.query.device_key as string);
    return this.devices.disconnectDevice(email, key);
  }

  /** Android App live heartbeat & admin state sync */
  @Post('api/device-heartbeat')
  deviceHeartbeat(@Body() body: any, @Req() req: Request) {
    const email = body.user_email ?? (req.query.user_email as string) ?? '';
    const key = body.app_key ?? body.device_key ?? (req.query.app_key as string) ?? (req.query.device_key as string);
    const ip = body.device_ip ?? (req.query.device_ip as string) ?? req.ip;
    const isConnected = body.is_connected !== false && body.is_connected !== 'false';
    return this.devices.heartbeatDevice(email, key, ip, isConnected);
  }

  /** Android App SMS Push endpoint */
  @Post('api/add-data')
  addData(@Body() body: any, @Req() req: Request) {
    const email = body.user_email ?? (req.query.user_email as string) ?? '';
    const key = body.app_key ?? body.device_key ?? (req.query.app_key as string) ?? (req.query.device_key as string);
    const ip = body.device_ip ?? (req.query.device_ip as string) ?? req.ip;
    const address = body.address ?? (req.query.address as string) ?? '';
    const message = body.message ?? (req.query.message as string) ?? '';
    return this.devices.ingestFromDevice(email, key, ip, address, message);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Get('merchant/devices')
  listDevices(@CurrentUser() user: AuthUser) {
    return this.devices.listDevices(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Post('merchant/devices')
  createDevice(@CurrentUser() user: AuthUser, @Body() dto: CreateDeviceDto) {
    return this.devices.createDevice(user.id, user.email, dto.name);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Post('merchant/devices/:id/toggle')
  toggleDevice(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.devices.toggleDevice(user.id, id);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Delete('merchant/devices/:id')
  deleteDevice(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.devices.deleteDevice(user.id, id);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Get('merchant/sms-logs')
  listSmsLogs(@CurrentUser() user: AuthUser) {
    return this.devices.listSmsLogs(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(MerchantGuard)
  @Delete('merchant/sms-logs/:id')
  deleteSmsLog(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.devices.deleteSmsLog(user.id, id);
  }
}
