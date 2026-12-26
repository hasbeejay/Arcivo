import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { fileURLToPath } from 'node:url';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { json, urlencoded, type Express } from 'express';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const serveWeb = process.env.ARCIVO_SERVE_WEB === 'true';
  if (serveWeb && (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET)) {
    throw new Error('Configure both JWT secrets before starting the hosted workspace.');
  }
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.use(json({ limit: '5mb' }));
  app.use(urlencoded({ extended: true, limit: '5mb' }));

  if (serveWeb) {
    const root = fileURLToPath(new URL('../../web/dist/', import.meta.url));
    app.useStaticAssets(root);
    const server: Express = app.getHttpAdapter().getInstance();
    server.get(['/auth', '/app'], (_request, response) => response.sendFile('index.html', { root }));
  }

  // Enable CORS for frontend and browser extension
  app.enableCors({
    origin: [
      process.env.CLIENT_URL ?? 'http://localhost:5173',
      /^chrome-extension:\/\/.*/,
    ],
    credentials: true,
  });

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Global API prefix
  app.setGlobalPrefix('api/v1');

  const port = process.env.PORT ?? 4000;
  await app.listen(port);
  console.log(`🚀 Arcivo API server running on: http://localhost:${port}/api/v1`);
}

await bootstrap();
