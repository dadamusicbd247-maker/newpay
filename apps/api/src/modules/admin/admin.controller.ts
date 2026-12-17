import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsString } from 'class-validator';
import { AdminGuard } from '../auth/auth.guards';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { AdminService } from './admin.service';

class UpdateStatusDto {
  @IsIn(['ACTIVE', 'INACTIVE', 'SUSPENDED'])
  status!: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
}

class ReplyTicketDto {
  @IsString()
  message!: string;
}

@ApiTags('Super Admin')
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

  @Post('users/:id/status')
  setUserStatus(@Param('id') id: string, @Body() dto: UpdateStatusDto) {
    return this.admin.setUserStatus(id, dto.status);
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
