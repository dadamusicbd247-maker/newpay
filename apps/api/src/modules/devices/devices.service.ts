import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as crypto from 'crypto';
import { parseMfsSms } from '@sorolpay/shared';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('sms-ingest-queue') private readonly smsQueue: Queue,
  ) {}

  async listDevices(userId: string) {
    return this.prisma.device.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });
  }

  async createDevice(userId: string, userEmail: string, name: string) {
    const deviceKey = 'dev_' + crypto.randomBytes(16).toString('hex');
    return this.prisma.device.create({
      data: { userId, userEmail: userEmail.trim().toLowerCase(), name: name.trim(), deviceKey },
    });
  }

  async deleteDevice(userId: string, deviceId: string) {
    const dev = await this.prisma.device.findFirst({ where: { id: deviceId, userId } });
    if (!dev) throw new NotFoundException('Device not found');
    await this.prisma.device.delete({ where: { id: deviceId } });
    return { deleted: true };
  }

  /** Hassle-free Android app handshake: only Merchant Email + Device Key required */
  async connectDevice(userEmail: string, deviceKey: string, deviceIp?: string) {
    const cleanEmail = String(userEmail || '').trim().toLowerCase();
    const cleanKey = String(deviceKey || '').trim();
    if (!cleanEmail || !cleanKey) {
      return { status: '0', message: 'Merchant Email and Device Key are required' };
    }

    const device = await this.prisma.device.findFirst({
      where: {
        deviceKey: cleanKey,
        status: 'ACTIVE',
        userEmail: { equals: cleanEmail, mode: 'insensitive' },
      },
      include: { user: { select: { status: true } } },
    });
    if (!device) {
      return { status: '0', message: 'Invalid Merchant Email or Device Key' };
    }
    if (device.user.status !== 'ACTIVE') {
      return { status: '0', message: 'Account is suspended by Owner' };
    }

    await this.prisma.device.update({
      where: { id: device.id },
      data: {
        ...(deviceIp ? { deviceIp } : {}),
        lastSeenAt: new Date(),
      },
    });
    return { status: '1', message: device.userId };
  }

  /** Legacy-compatible Android SMS ingest: POST /api/add-data */
  async ingestFromDevice(userEmail: string, deviceKey: string, deviceIp: string, address: string, message: string) {
    const conn = await this.connectDevice(userEmail, deviceKey, deviceIp);
    if (conn.status !== '1' || !message) {
      return { status: '0', message: 'Failed to connect or invalid device' };
    }

    await this.smsQueue.add(
      'ingest-sms',
      { userId: conn.message, address: address || 'unknown', rawMessage: message },
      { attempts: 3, backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: true },
    );

    return { status: 1, message: 'Data queued successfully' };
  }

  /** Direct manual SMS insert for merchant dashboard & testing */
  async addManualSms(userId: string, address: string, message: string) {
    if (!message.trim()) throw new BadRequestException('Message is required');
    const parsed = parseMfsSms(address, message);
    return this.prisma.smsLog.create({
      data: {
        userId,
        address: address || parsed.detectedMethod || 'manual',
        rawMessage: message.trim(),
        detectedMethod: parsed.detectedMethod,
        parsedTrxId: parsed.trxId,
        parsedAmount: parsed.amount !== null ? parsed.amount : undefined,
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
