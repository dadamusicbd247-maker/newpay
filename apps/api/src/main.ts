import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(helmet());
  app.enableCors({ origin: true, credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const swaggerCfg = new DocumentBuilder()
    .setTitle('SorolPay v2 API')
    .setDescription('Enterprise Automated Payment Gateway — NestJS + PostgreSQL + Redis BullMQ')
    .setVersion('2.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', name: 'API-KEY', in: 'header' }, 'API-KEY')
    .build();
  const doc = SwaggerModule.createDocument(app, swaggerCfg);
  SwaggerModule.setup('api/docs', app, doc);

  const port = Number(process.env.PORT || 4000);
  await app.listen(port);
  console.log(`SorolPay v2 NestJS API listening on http://localhost:${port} (Swagger: /api/docs)`);
}

bootstrap();
