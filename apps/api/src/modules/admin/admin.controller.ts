import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { AdminGuard } from '../auth/auth.guards';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { AdminService } from './admin.service';

class CreateClientDto {
  @IsString()
  firstName!: string;

  @IsString()
  lastName!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  brandName?: string;

  @IsOptional()
  @IsString()
  brandDomain?: string;

  @IsOptional()
  @IsString()
  initialIp?: string;
}

class UpdateStatusDto {
  @IsIn(['ACTIVE', 'INACTIVE', 'SUSPENDED'])
  status!: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
}

class ResetPasswordDto {
  @IsString()
  @MinLength(6)
  newPassword!: string;
}

class ReplyTicketDto {
  @IsString()
  message!: string;
}

@ApiTags('Owner Control Panel')
@ApiBearerAuth()
@UseGuards(AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('dashboard')
  dashboard() {
    return this.admin.getDashboard();
  }

  @Get('users')
  listUsers() {
    return this.admin.listUsers();
  }

  @Post('users')
  createClient(@Body() dto: CreateClientDto) {
    return this.admin.createClient(dto);
  }

  @Get('users/:id/overview')
  getClientOverview(@Param('id') id: string) {
    return this.admin.getClientOverview(id);
  }

  @Post('users/:id/status')
  setUserStatus(@Param('id') id: string, @Body() dto: UpdateStatusDto) {
    return this.admin.setUserStatus(id, dto.status);
  }

  @Post('users/:id/reset-password')
  resetPassword(@Param('id') id: string, @Body() dto: ResetPasswordDto) {
    return this.admin.resetClientPassword(id, dto.newPassword);
  }

  @Delete('users/:id')
  deleteClient(@Param('id') id: string) {
    return this.admin.deleteClient(id);
  }

  @Get('gateways')
  listGateways() {
    return this.admin.listGateways();
  }

  @Post('gateways/:id/toggle')
  toggleGateway(@Param('id') id: string) {
    return this.admin.toggleGateway(id);
  }

  @Get('webhooks')
  listWebhooks() {
    return this.admin.listWebhooks();
  }

  @Get('tickets')
  listTickets() {
    return this.admin.listTickets();
  }

  @Post('tickets/:id/reply')
  replyTicket(@Param('id') id: string, @CurrentUser() adminUser: AuthUser, @Body() dto: ReplyTicketDto) {
    return this.admin.replyTicket(id, adminUser.email, dto.message);
  }
}
