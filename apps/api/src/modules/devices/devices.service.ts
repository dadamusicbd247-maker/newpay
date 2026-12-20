import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as crypto from 'crypto';
import { parseMfsSms } from '@sorolpay/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { isUserChainActive } from '../../common/layer-utils';

const DEVICE_ONLINE_TTL_SEC = 180;

@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    @InjectQueue('sms-ingest-queue') private readonly smsQueue: Queue,
  ) {}

  private onlineKey(deviceId: string) {
    return `device:online:${deviceId}`;
  }

  async isDeviceOnline(deviceId: string, lastSeenAt?: Date | null): Promise<boolean> {
    const val = await this.redis.getJson<{ online: boolean }>(this.onlineKey(deviceId));
    if (val !== null) return Boolean(val.online);
    if (lastSeenAt) {
      return Date.now() - new Date(lastSeenAt).getTime() <= DEVICE_ONLINE_TTL_SEC * 1000;
    }
    return false;
  }

  async setDeviceOffline(deviceId: string): Promise<void> {
    await this.redis.setJson(this.onlineKey(deviceId), { online: false }, 600);
  }

  async listDevices(userId: string) {
    const rows = await this.prisma.device.findMany({
      where: { userId },
      include: { brand: { select: { id: true, name: true, domain: true } } },
      orderBy: { createdAt: 'desc' },
    });

    const deviceIds = rows.map((d) => d.id);
    const txRows = deviceIds.length
      ? await this.prisma.paymentSession.groupBy({
          by: ['deviceId'],
          where: { deviceId: { in: deviceIds }, status: 'COMPLETED' },
          _sum: { amount: true },
          _count: true,
        })
      : [];
    const txMap = new Map<string, { count: number; volume: number }>();
    for (const r of txRows) {
      if (r.deviceId) {
        txMap.set(r.deviceId, { count: r._count, volume: Number(r._sum.amount ?? 0) });
      }
    }

    return Promise.all(
      rows.map(async (d) => {
        const agg = txMap.get(d.id) || { count: 0, volume: 0 };
        return {
          ...d,
          completedCount: agg.count,
          completedVolume: agg.volume,
          isOnline: d.status === 'ACTIVE' && (await this.isDeviceOnline(d.id, d.lastSeenAt)),
        };
      }),
    );
  }

  async createDevice(userId: string, userEmail: string, name: string) {
    const deviceKey = 'bp_app_' + crypto.randomBytes(14).toString('hex');
    const created = await this.prisma.device.create({
      data: { userId, userEmail: userEmail.trim().toLowerCase(), name: name.trim(), deviceKey },
    });
    return { ...created, completedCount: 0, completedVolume: 0, isOnline: false };
  }

  async toggleDevice(userId: string, deviceId: string) {
    const dev = await this.prisma.device.findFirst({ where: { id: deviceId, userId } });
    if (!dev) throw new NotFoundException('Device not found');
    const nextStatus = dev.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    if (nextStatus !== 'ACTIVE') {
      await this.setDeviceOffline(deviceId);
    }
    return this.prisma.device.update({
      where: { id: deviceId },
      data: { status: nextStatus },
    });
  }

  async deleteDevice(userId: string, deviceId: string) {
    const dev = await this.prisma.device.findFirst({ where: { id: deviceId, userId } });
    if (!dev) throw new NotFoundException('Device not found');
    await this.setDeviceOffline(deviceId);
    await this.prisma.device.delete({ where: { id: deviceId } });
    return { deleted: true };
  }

  private async findDeviceByKey(deviceKey: string, userEmail?: string) {
    const cleanKey = String(deviceKey || '').trim();
    const cleanEmail = String(userEmail || '').trim().toLowerCase();
    if (!cleanKey) return null;
    return this.prisma.device.findFirst({
      where: {
        deviceKey: cleanKey,
        ...(cleanEmail ? { userEmail: { equals: cleanEmail, mode: 'insensitive' } } : {}),
      },
      include: { user: { select: { status: true } } },
    });
  }

  /** Hassle-free Android app handshake: works with ONLY App Key (1-field v2.2+) OR Email + Device Key (v2.1) */
  async connectDevice(userEmail: string, deviceKey: string, deviceIp?: string) {
    const cleanKey = String(deviceKey || '').trim();
    if (!cleanKey) {
      return { status: '0', code: 'INVALID_INPUT', message: 'App Key is required' };
    }

    const device = await this.findDeviceByKey(cleanKey, userEmail);

    if (!device) {
      return { status: '0', code: 'DEVICE_DELETED', message: 'Invalid or deleted App Key' };
    }

    if (device.status !== 'ACTIVE' || device.user.status !== 'ACTIVE' || !(await isUserChainActive(this.prisma, device.userId))) {
      await this.setDeviceOffline(device.id);
      return {
        status: '0',
        code: 'ADMIN_DISABLED',
        message: 'App Key is turned OFF by Owner.',
      };
    }

    const now = new Date();
    await this.prisma.device.update({
      where: { id: device.id },
      data: {
        ...(deviceIp ? { deviceIp } : {}),
        lastSeenAt: now,
      },
    });
    await this.redis.setJson(
      this.onlineKey(device.id),
      { online: true, lastPingAt: now.toISOString(), deviceIp: deviceIp || null },
      DEVICE_ONLINE_TTL_SEC,
    );

    const displayName = device.agentUsername
      ? `${device.agentUsername}${device.agentLayer ? ` (${device.agentLayer})` : ''}`
      : device.name;

    return {
      status: '1',
      code: 'CONNECTED',
      deviceName: displayName,
      deviceId: device.id,
      agentUsername: device.agentUsername || null,
      agentLayer: device.agentLayer || null,
      message: device.userId,
    };
  }

  /** Android app VPN OFF button: mark device immediately OFFLINE */
  async disconnectDevice(userEmail: string, deviceKey: string) {
    const cleanKey = String(deviceKey || '').trim();
    if (!cleanKey) {
      return { status: '0', code: 'INVALID_INPUT', message: 'Missing App Key' };
    }

    const device = await this.findDeviceByKey(cleanKey, userEmail);

    if (!device) {
      return { status: '0', code: 'DEVICE_DELETED', message: 'App Key was deleted by Owner' };
    }

    await this.setDeviceOffline(device.id);

    if (device.status !== 'ACTIVE' || device.user.status !== 'ACTIVE') {
      return { status: '0', code: 'ADMIN_DISABLED', message: 'App Key turned OFF by Owner' };
    }

    return { status: '1', code: 'DISCONNECTED', message: 'Device disconnected' };
  }

  /** Periodic heartbeat from Android app to refresh ONLINE status and detect Owner OFF/DELETE */
  async heartbeatDevice(userEmail: string, deviceKey: string, deviceIp?: string, isConnected?: boolean) {
    const cleanKey = String(deviceKey || '').trim();
    if (!cleanKey) {
      return { status: '0', code: 'INVALID_INPUT', message: 'Missing App Key' };
    }

    const device = await this.findDeviceByKey(cleanKey, userEmail);

    if (!device) {
      return { status: '0', code: 'DEVICE_DELETED', message: 'App Key was deleted by Owner' };
    }

    if (device.status !== 'ACTIVE' || device.user.status !== 'ACTIVE' || !(await isUserChainActive(this.prisma, device.userId))) {
      await this.setDeviceOffline(device.id);
      return { status: '0', code: 'ADMIN_DISABLED', message: 'App Key turned OFF by Owner' };
    }

    const displayName = device.agentUsername
      ? `${device.agentUsername}${device.agentLayer ? ` (${device.agentLayer})` : ''}`
      : device.name;

    if (isConnected) {
      const now = new Date();
      await this.prisma.device.update({
        where: { id: device.id },
        data: { lastSeenAt: now, ...(deviceIp ? { deviceIp } : {}) },
      });
      await this.redis.setJson(
        this.onlineKey(device.id),
        { online: true, lastPingAt: now.toISOString(), deviceIp: deviceIp || null },
        DEVICE_ONLINE_TTL_SEC,
      );
      return { status: '1', code: 'CONNECTED', deviceName: displayName, message: 'Online' };
    }

    await this.setDeviceOffline(device.id);
    return { status: '1', code: 'DISCONNECTED', deviceName: displayName, message: 'Offline' };
  }

  /** Android SMS ingest: POST /api/add-data (5-Layer Anti-Fake-SMS Shield + per-device isolation) */
  async ingestFromDevice(userEmail: string, deviceKey: string, deviceIp: string, address: string, message: string) {
    const conn = await this.connectDevice(userEmail, deviceKey, deviceIp);
    if (conn.status !== '1' || !message) {
      return { status: '0', code: conn.code || 'FAILED', message: conn.message || 'Failed to connect or invalid App Key' };
    }

    const parsed = parseMfsSms(address, message);
    if (!parsed.isOfficialSender) {
      return { status: '0', code: 'UNOFFICIAL_SENDER', message: 'Rejected: Sender is not an official MFS Sender ID' };
    }
    if (!parsed.isIncomingCredit) {
      return { status: '0', code: 'NOT_INCOMING_CREDIT', message: 'Ignored: Outgoing or non-deposit SMS' };
    }
    if (!parsed.trxId || parsed.amount === null || parsed.amount <= 0) {
      return { status: '0', code: 'INVALID_MFS_SMS', message: 'Ignored: Missing valid TrxID or amount' };
    }

    await this.smsQueue.add(
      'ingest-sms',
      { userId: conn.message, deviceId: conn.deviceId, address: address.trim(), rawMessage: message.trim() },
      { attempts: 3, backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: true },
    );

    return { status: 1, code: 'QUEUED', message: 'Data queued successfully' };
  }

  async listSmsLogs(userId: string) {
    return this.prisma.smsLog.findMany({
      where: { userId },
      include: { device: { select: { name: true, agentUsername: true, agentLayer: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async deleteSmsLog(userId: string, id: string) {
    const row = await this.prisma.smsLog.findFirst({ where: { id, userId } });
    if (!row) throw new NotFoundException('SMS log not found');
    await this.prisma.smsLog.delete({ where: { id } });
    return { deleted: true };
  }
}
