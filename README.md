# SorolPay v2 — Coolify Production Ready (`bijliplay.online`)

Automated Payment Gateway built with **NestJS 11 + PostgreSQL 16 (Prisma) + Redis 7 (BullMQ) + Next.js 15**.

## Deploy to Coolify (1-Click Docker Compose)

1. Push ONLY the `sorolpay-v2` folder to your GitHub repository:
   ```bash
   cd "sorolpay-v2"
   git init
   git add .
   git commit -m "Initial SorolPay v2 release"
   git branch -M main
   git remote add origin https://github.com/<your-user>/<your-repo>.git
   git push -u origin main
   ```

2. Point your DNS (`bijliplay.online`) A records to your Coolify VPS IP:
   - `bijliplay.online` → `<VPS_IP>`
   - `api.bijliplay.online` → `<VPS_IP>`

3. In **Coolify**:
   - Click **New Resource → Git Repository** → select your repo
   - Build Pack: **Docker Compose** (uses `docker-compose.yml`)
   - Assign Domains in Coolify Service settings:
     - `web` service (port `3000`) → `https://bijliplay.online`
     - `api` service (port `4000`) → `https://api.bijliplay.online`
   - Set **Environment Variables** in Coolify:
     ```env
     POSTGRES_USER=sorolpay
     POSTGRES_PASSWORD=<set-strong-password>
     POSTGRES_DB=sorolpay_v2
     JWT_SECRET=<set-random-32-char-secret>
     WEB_URL=https://bijliplay.online
     CHECKOUT_BASE_URL=https://bijliplay.online/pay
     API_BASE_URL=https://api.bijliplay.online
     NEXT_PUBLIC_API_URL=https://api.bijliplay.online
     NEXT_PUBLIC_APP_NAME=BijliPay
     AUTO_SEED=true
     ```
   - Click **Deploy**!
   - On first start, the `api` container automatically runs `prisma db push` and seeds the database (`AUTO_SEED=true`).

## Live URLs After Deploy
- **Main Site & Checkout:** `https://bijliplay.online`
- **Merchant Login:** `https://bijliplay.online/sign-in` (`demo@sorolpay.com` / `demo123`)
- **Super Admin Panel:** `https://bijliplay.online/admin/sign-in` (`admin@sorolpay.com` / `admin123`)
- **Swagger API Docs:** `https://api.bijliplay.online/api/docs`
- **Payment API:** `https://api.bijliplay.online/api/payment/create` & `/api/payment/verify`
- **Android SMS App API:** `https://api.bijliplay.online/api/device-connect` & `/api/add-data`

> **Security Tip:** After logging in for the first time, change the default `admin@sorolpay.com` and `demo@sorolpay.com` passwords and set `AUTO_SEED=false` in Coolify!
