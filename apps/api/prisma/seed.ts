import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { SUPPORTED_GATEWAYS } from '@sorolpay/shared';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding SorolPay v2 PostgreSQL database...');

  // 1. Roles
  const superRole = await prisma.role.upsert({
    where: { name: 'Super Admin' },
    update: {},
    create: {
      name: 'Super Admin',
      description: 'Full platform access',
      isSuper: true,
      permissions: { all: true },
    },
  });

  // 2. Super Admin Staff
  const adminHash = await bcrypt.hash('admin123', 10);
  await prisma.staff.upsert({
    where: { email: 'admin@sorolpay.com' },
    update: {},
    create: {
      email: 'admin@sorolpay.com',
      firstName: 'Super',
      lastName: 'Admin',
      passwordHash: adminHash,
      roleId: superRole.id,
    },
  });

  // 3. Payment Gateways
  for (let i = 0; i < SUPPORTED_GATEWAYS.length; i++) {
    const gw = SUPPORTED_GATEWAYS[i];
    await prisma.paymentGateway.upsert({
      where: { code: gw.code },
      update: { name: gw.name, category: gw.category, accentColor: gw.accent, sortOrder: i + 1 },
      create: {
        code: gw.code,
        name: gw.name,
        category: gw.category,
        accentColor: gw.accent,
        sortOrder: i + 1,
        isActive: true,
      },
    });
  }

  // 4. Plans
  const starter = await prisma.plan.upsert({
    where: { slug: 'starter' },
    update: {},
    create: {
      slug: 'starter',
      name: 'Starter',
      description: 'Best for solo merchants & small shops',
      price: 299,
      finalPrice: 199,
      durationDays: 30,
      maxBrands: 1,
      maxDevices: 1,
      maxTxPerMonth: 1000,
      sortOrder: 1,
    },
  });

  const business = await prisma.plan.upsert({
    where: { slug: 'business' },
    update: {},
    create: {
      slug: 'business',
      name: 'Business',
      description: 'Multi-brand automated gateway with priority webhooks',
      price: 699,
      finalPrice: 499,
      durationDays: 30,
      maxBrands: 5,
      maxDevices: 3,
      maxTxPerMonth: 10000,
      sortOrder: 2,
    },
  });

  await prisma.plan.upsert({
    where: { slug: 'enterprise' },
    update: {},
    create: {
      slug: 'enterprise',
      name: 'Enterprise',
      description: 'High-volume merchants & agencies',
      price: 1499,
      finalPrice: 999,
      durationDays: 30,
      maxBrands: 25,
      maxDevices: 10,
      maxTxPerMonth: 100000,
      sortOrder: 3,
    },
  });

  // 5. Demo Merchant
  const demoHash = await bcrypt.hash('demo123', 10);
  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@sorolpay.com' },
    update: {},
    create: {
      email: 'demo@sorolpay.com',
      firstName: 'Demo',
      lastName: 'Merchant',
      phone: '01700000000',
      passwordHash: demoHash,
      balance: 5000,
      referralCode: 'SOROL-DEMO1',
      kycVerified: true,
    },
  });

  // Active Business Plan for demo user
  const existingPlan = await prisma.userPlan.findFirst({ where: { userId: demoUser.id, isActive: true } });
  if (!existingPlan) {
    await prisma.userPlan.create({
      data: {
        userId: demoUser.id,
        planId: business.id,
        pricePaid: business.finalPrice,
        maxBrands: business.maxBrands,
        maxDevices: business.maxDevices,
        maxTx: business.maxTxPerMonth,
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      },
    });
  }

  // 6. Demo Brand (with default secret key & AkSpin VPS IP whitelisted for immediate testing)
  const demoBrand = await prisma.brand.upsert({
    where: { apiKey: 'demo_brand_key_123456' },
    update: {},
    create: {
      userId: demoUser.id,
      name: 'BijliPay Demo Store',
      domain: 'akspin.com',
      ip: '13.140.68.149',
      apiKey: 'demo_brand_key_123456',
      secretKey: 'bp_sec_demo_secret_key_123456',
      allowedIps: ['13.140.68.149'],
      feeValue: 0,
      feeType: 'percent',
      currency: 'BDT',
    },
  });
  // Ensure existing demo brand has secretKey and default VPS IP populated if null/empty
  if (!demoBrand.secretKey || !demoBrand.allowedIps?.length) {
    await prisma.brand.update({
      where: { id: demoBrand.id },
      data: {
        ...(!demoBrand.secretKey ? { secretKey: 'bp_sec_demo_secret_key_123456' } : {}),
        ...(!demoBrand.allowedIps?.length ? { allowedIps: ['13.140.68.149'] } : {}),
      },
    });
  }

  // 7. Demo Wallets (bKash, Nagad, Rocket, Bank)
  const wallets = [
    { gatewayCode: 'bkash', category: 'mobile', accountType: 'personal', accountValue: '01711000001', instructions: 'bKash App থেকে Send Money করে নিচে TrxID দিন।' },
    { gatewayCode: 'nagad', category: 'mobile', accountType: 'personal', accountValue: '01811000002', instructions: 'Nagad App থেকে Send Money করে নিচে TrxID দিন।' },
    { gatewayCode: 'rocket', category: 'mobile', accountType: 'personal', accountValue: '01911000003', instructions: 'Rocket থেকে Send Money করে নিচে TrxID দিন।' },
    { gatewayCode: 'bank', category: 'bank', accountType: 'bank', accountValue: 'BRAC Bank • A/C: 1501204567890001', instructions: 'ব্যাংক ট্রান্সফার করে নিচে Reference/Slip নম্বর দিন।' },
  ];

  for (const w of wallets) {
    await prisma.userWalletSetting.upsert({
      where: {
        brandId_gatewayCode_accountType: {
          brandId: demoBrand.id,
          gatewayCode: w.gatewayCode,
          accountType: w.accountType,
        },
      },
      update: {},
      create: {
        userId: demoUser.id,
        brandId: demoBrand.id,
        ...w,
      },
    });
  }

  // 8. Demo Device
  await prisma.device.upsert({
    where: { deviceKey: 'demo_device_key_123456' },
    update: {},
    create: {
      userId: demoUser.id,
      name: 'Demo Android Phone',
      userEmail: demoUser.email,
      deviceKey: 'demo_device_key_123456',
    },
  });

  // 9. FAQs
  const faqCount = await prisma.faq.count();
  if (faqCount === 0) {
    await prisma.faq.createMany({
      data: [
        { question: 'SorolPay v2 কীভাবে কাজ করে?', answer: 'মার্চেন্টের ব্র্যান্ড API-KEY দিয়ে পেমেন্ট লিংক তৈরি হয়, কাস্টমার bKash/Nagad/Rocket-এ টাকা পাঠিয়ে TrxID দেয় এবং Android SMS সিঙ্ক থেকে PostgreSQL অ্যাটমিক লকিং দিয়ে সাথে সাথে ভেরিফাই হয়ে ওয়েবহুক চলে যায়।', sortOrder: 1 },
        { question: 'পুরনো WordPress বা WHMCS প্লাগইন কি কাজ করবে?', answer: 'হ্যাঁ! /api/payment/create, /api/payment/verify এবং /api/add-data ১০০% ব্যাকওয়ার্ড-কম্প্যাটিবল রাখা হয়েছে।', sortOrder: 2 },
        { question: 'ওয়েবহুক ফেইল হলে কী হবে?', answer: 'Redis + BullMQ কিউ স্বয়ংক্রিয়ভাবে ৫ বার এক্সপোনেনশিয়াল ব্যাকঅফ রিট্রাই করে এবং ড্যাশবোর্ড থেকে ম্যানুয়ালি রিসেন্ড করা যায়।', sortOrder: 3 },
      ],
    });
  }

  // 10. System Options
  const options = [
    ['site_name', 'SorolPay'],
    ['currency_symbol', '৳'],
    ['currency_code', 'BDT'],
    ['maintenance_mode', '0'],
  ];
  for (const [key, value] of options) {
    await prisma.systemOption.upsert({ where: { key }, update: {}, create: { key, value } });
  }

  console.log('Seed completed! (Admin: admin@sorolpay.com/admin123 | Merchant: demo@sorolpay.com/demo123)');
  void starter;
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
