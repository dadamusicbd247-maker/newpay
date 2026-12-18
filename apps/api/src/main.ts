import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(helmet());
  app.use(json({ limit: '4mb' }));
  app.use(urlencoded({ extended: true, limit: '4mb' }));
  app.enableCors({ origin: true, credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Redirect any legacy /docs or /api/docs visits to our branded BijliPay public documentation
  const publicDocsUrl = `${(process.env.WEB_URL || 'https://bijliplay.online').replace(/\/$/, '')}/docs`;
  const httpAdapter = app.getHttpAdapter().getInstance();
  httpAdapter.get(['/docs', '/api/docs'], (_req: unknown, res: { redirect: (code: number, url: string) => void }) => {
    res.redirect(302, publicDocsUrl);
  });

  const port = Number(process.env.PORT || 4000);
  await app.listen(port);
  console.log(`BijliPay API listening on http://localhost:${port}`);
}

bootstrap();
