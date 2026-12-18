import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as crypto from 'crypto';
import { parseMfsSms } from '@sorolpay/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';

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
    const rows = await this.prisma.device.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });
    return Promise.all(
      rows.map(async (d) => ({
        ...d,
        isOnline: d.status === 'ACTIVE' && (await this.isDeviceOnline(d.id, d.lastSeenAt)),
      })),
    );
  }

  async createDevice(userId: string, userEmail: string, name: string) {
    const deviceKey = 'dev_' + crypto.randomBytes(16).toString('hex');
    const created = await this.prisma.device.create({
      data: { userId, userEmail: userEmail.trim().toLowerCase(), name: name.trim(), deviceKey },
    });
    return { ...created, isOnline: false };
  }

  async deleteDevice(userId: string, deviceId: string) {
    const dev = await this.prisma.device.findFirst({ where: { id: deviceId, userId } });
    if (!dev) throw new NotFoundException('Device not found');
    await this.setDeviceOffline(deviceId);
    await this.prisma.device.delete({ where: { id: deviceId } });
    return { deleted: true };
  }

  /** Hassle-free Android app handshake: only Merchant Email + Device Key required */
  async connectDevice(userEmail: string, deviceKey: string, deviceIp?: string) {
    const cleanEmail = String(userEmail || '').trim().toLowerCase();
    const cleanKey = String(deviceKey || '').trim();
    if (!cleanEmail || !cleanKey) {
      return { status: '0', code: 'INVALID_INPUT', message: 'Merchant Email and Device Key are required' };
    }

    const device = await this.prisma.device.findFirst({
      where: {
        deviceKey: cleanKey,
        userEmail: { equals: cleanEmail, mode: 'insensitive' },
      },
      include: { user: { select: { status: true } } },
    });

    if (!device) {
      return { status: '0', code: 'DEVICE_DELETED', message: 'Invalid or deleted device credentials' };
    }

    if (device.status !== 'ACTIVE' || device.user.status !== 'ACTIVE') {
      await this.setDeviceOffline(device.id);
      return {
        status: '0',
        code: 'ADMIN_DISABLED',
        message: 'Device is turned OFF by Admin. Contact Owner or re-connect when enabled.',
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

    return {
      status: '1',
      code: 'CONNECTED',
      deviceName: device.name,
      deviceId: device.id,
      message: device.userId,
    };
  }

  /** Android app VPN OFF button: mark device immediately OFFLINE */
  async disconnectDevice(userEmail: string, deviceKey: string) {
    const cleanEmail = String(userEmail || '').trim().toLowerCase();
    const cleanKey = String(deviceKey || '').trim();
    if (!cleanEmail || !cleanKey) {
      return { status: '0', code: 'INVALID_INPUT', message: 'Missing credentials' };
    }

    const device = await this.prisma.device.findFirst({
      where: {
        deviceKey: cleanKey,
        userEmail: { equals: cleanEmail, mode: 'insensitive' },
      },
      include: { user: { select: { status: true } } },
    });

    if (!device) {
      return { status: '0', code: 'DEVICE_DELETED', message: 'Device was deleted by admin' };
    }

    await this.setDeviceOffline(device.id);

    if (device.status !== 'ACTIVE' || device.user.status !== 'ACTIVE') {
      return { status: '0', code: 'ADMIN_DISABLED', message: 'Device turned OFF by admin' };
    }

    return { status: '1', code: 'DISCONNECTED', message: 'Device disconnected' };
  }

  /** Periodic heartbeat from Android app to refresh ONLINE status and detect Admin OFF/DELETE */
  async heartbeatDevice(userEmail: string, deviceKey: string, deviceIp?: string, isConnected?: boolean) {
    const cleanEmail = String(userEmail || '').trim().toLowerCase();
    const cleanKey = String(deviceKey || '').trim();
    if (!cleanEmail || !cleanKey) {
      return { status: '0', code: 'INVALID_INPUT', message: 'Missing credentials' };
    }

    const device = await this.prisma.device.findFirst({
      where: {
        deviceKey: cleanKey,
        userEmail: { equals: cleanEmail, mode: 'insensitive' },
      },
      include: { user: { select: { status: true } } },
    });

    if (!device) {
      return { status: '0', code: 'DEVICE_DELETED', message: 'Device was deleted by admin' };
    }

    if (device.status !== 'ACTIVE' || device.user.status !== 'ACTIVE') {
      await this.setDeviceOffline(device.id);
      return { status: '0', code: 'ADMIN_DISABLED', message: 'Device turned OFF by admin' };
    }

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
      return { status: '1', code: 'CONNECTED', deviceName: device.name, message: 'Online' };
    }

    await this.setDeviceOffline(device.id);
    return { status: '1', code: 'DISCONNECTED', deviceName: device.name, message: 'Offline' };
  }

  /** Android SMS ingest: POST /api/add-data (5-Layer Anti-Fake-SMS Shield) */
  async ingestFromDevice(userEmail: string, deviceKey: string, deviceIp: string, address: string, message: string) {
    const conn = await this.connectDevice(userEmail, deviceKey, deviceIp);
    if (conn.status !== '1' || !message) {
      return { status: '0', code: conn.code || 'FAILED', message: conn.message || 'Failed to connect or invalid device' };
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
      { userId: conn.message, address: address.trim(), rawMessage: message.trim() },
      { attempts: 3, backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: true },
    );

    return { status: 1, code: 'QUEUED', message: 'Data queued successfully' };
  }

  /** Direct manual SMS insert for merchant dashboard & testing */
  async addManualSms(userId: string, address: string, message: string) {
    if (!message.trim()) throw new BadRequestException('Message is required');
    const parsed = parseMfsSms(address, message);
    if (!parsed.isOfficialSender) {
      throw new BadRequestException('Sender must be an official MFS Sender ID (e.g. bKash, NAGAD, 16216, upay)');
    }
    if (!parsed.isIncomingCredit) {
      throw new BadRequestException('Only incoming deposit SMS messages are accepted');
    }
    if (!parsed.trxId || parsed.amount === null) {
      throw new BadRequestException('SMS must contain a valid TrxID and Tk/BDT amount');
    }
    return this.prisma.smsLog.create({
      data: {
        userId,
        address: address.trim(),
        rawMessage: message.trim(),
        detectedMethod: parsed.detectedMethod,
        parsedTrxId: parsed.trxId,
        parsedAmount: parsed.amount,
        senderNumber: parsed.senderNumber,
        status: 'UNMATCHED',
      },
    });
  }

  async listSmsLogs(userId: string) {
    return this.prisma.smsLog.findMany({
      where: { userId },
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
