import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';

export interface JwtPayload {
  sub: string;
  email: string;
  role: 'merchant' | 'admin';
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('JWT_SECRET', 'sorolpay-v2-secret'),
    });
  }

  async validate(payload: JwtPayload) {
    if (payload.role === 'admin') {
      const staff = await this.prisma.staff.findUnique({
        where: { id: payload.sub },
        include: { role: true },
      });
      if (!staff || staff.status !== 'ACTIVE') {
        throw new UnauthorizedException('Admin account inactive');
      }
      return { id: staff.id, email: staff.email, role: 'admin' as const, isSuper: staff.role.isSuper, permissions: staff.role.permissions };
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Merchant account inactive');
    }
    return { id: user.id, email: user.email, role: 'merchant' as const };
  }
}
