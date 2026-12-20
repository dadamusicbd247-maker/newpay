#!/bin/sh
set -e

echo "Syncing PostgreSQL schema with Prisma..."
npx prisma db push --skip-generate --accept-data-loss

if [ "$AUTO_SEED" = "true" ]; then
  echo "Running idempotent seed..."
  npx tsx prisma/seed.ts || true
fi

echo "Starting NestJS API server..."
exec node dist/main.js
