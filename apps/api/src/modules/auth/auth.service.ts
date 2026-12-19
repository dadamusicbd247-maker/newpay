import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { clientCredOptionKey, encryptClientPassword } from '../../common/cred-vault';
import { isUserChainActive } from '../../common/layer-utils';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async merchantSignup(dto: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    phone?: string;
    referralCode?: string;
  }) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase() } });
    if (existing) {
      throw new BadRequestException('Email is already registered');
    }

    let referredById: string | undefined;
    if (dto.referralCode) {
      const ref = await this.prisma.user.findUnique({ where: { referralCode: dto.referralCode } });
      if (ref) referredById = ref.id;
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const refCode = 'SP-' + crypto.randomBytes(4).toString('hex').toUpperCase();

    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase(),
        firstName: dto.firstName,
        lastName: dto.lastName,
        phone: dto.phone,
        passwordHash,
        referralCode: refCode,
        referredById,
      },
    });

    // Assign default starter plan if available
    const starter = await this.prisma.plan.findFirst({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } });
    if (starter) {
      await this.prisma.userPlan.create({
        data: {
          userId: user.id,
          planId: starter.id,
          pricePaid: 0,
          maxBrands: starter.maxBrands,
          maxDevices: starter.maxDevices,
          maxTx: starter.maxTxPerMonth,
          expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });
    }

    const token = this.jwt.sign({ sub: user.id, email: user.email, role: 'merchant' });
    return {
      accessToken: token,
      user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: 'merchant' },
    };
  }

  async merchantLogin(email: string, password: string, ip?: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (user.status !== 'ACTIVE' || !(await isUserChainActive(this.prisma, user.id))) {
      throw new UnauthorizedException('Account or parent account is suspended or inactive');
    }

    await this.prisma.activityLog.create({
      data: { userId: user.id, ip, activity: 'Merchant Login' },
    });

    const token = this.jwt.sign({ sub: user.id, email: user.email, role: 'merchant' });
    return {
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        layer: user.layer,
        agentCode: user.agentCode,
        balance: Number(user.balance),
        role: 'merchant',
      },
    };
  }

  async adminLogin(email: string, password: string, ip?: string) {
    const staff = await this.prisma.staff.findUnique({
      where: { email: email.toLowerCase() },
      include: { role: true },
    });
    if (!staff || !(await bcrypt.compare(password, staff.passwordHash))) {
      throw new UnauthorizedException('Invalid admin email or password');
    }
    if (staff.status !== 'ACTIVE') {
      throw new UnauthorizedException('Admin account is inactive');
    }

    await this.prisma.activityLog.create({
      data: { staffId: staff.id, ip, activity: 'Admin Login' },
    });

    const token = this.jwt.sign({ sub: staff.id, email: staff.email, role: 'admin' });
    return {
      accessToken: token,
      user: {
        id: staff.id,
        email: staff.email,
        firstName: staff.firstName,
        lastName: staff.lastName,
        roleName: staff.role.name,
        role: 'admin',
      },
    };
  }

  async getProfile(id: string, role: 'merchant' | 'admin') {
    if (role === 'admin') {
      const staff = await this.prisma.staff.findUnique({
        where: { id },
        select: { id: true, email: true, firstName: true, lastName: true, status: true, role: true },
      });
      return { ...staff, role: 'admin' };
    }
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        balance: true,
        referralCode: true,
        referralBalance: true,
        kycVerified: true,
        status: true,
        layer: true,
        agentCode: true,
        rootOwnerId: true,
        createdAt: true,
      },
    });
    return { ...user, balance: Number(user?.balance ?? 0), role: 'merchant' };
  }

  async changePassword(id: string, role: 'merchant' | 'admin', currentPassword: string, newPassword: string) {
    if (role === 'admin') {
      const staff = await this.prisma.staff.findUnique({ where: { id } });
      if (!staff || !(await bcrypt.compare(currentPassword, staff.passwordHash))) {
        throw new UnauthorizedException('Current password is incorrect');
      }
      const passwordHash = await bcrypt.hash(newPassword, 10);
      await this.prisma.staff.update({ where: { id }, data: { passwordHash } });
      return { success: true, message: 'Owner password updated successfully' };
    }
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({ where: { id }, data: { passwordHash } });
    await this.prisma.systemOption.upsert({
      where: { key: clientCredOptionKey(id) },
      update: { value: encryptClientPassword(newPassword) },
      create: { key: clientCredOptionKey(id), value: encryptClientPassword(newPassword) },
    });
    return { success: true, message: 'Password updated successfully' };
  }
}
