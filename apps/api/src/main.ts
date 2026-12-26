import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { fileURLToPath } from 'node:url';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { json, urlencoded, type Express } from 'express';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.use(json({ limit: '5mb' }));
  app.use(urlencoded({ extended: true, limit: '5mb' }));

  if (process.env.RENDER === 'true') {
    const web = fileURLToPath(new URL('../../web/dist/', import.meta.url));
    app.useStaticAssets(web);
    const server: Express = app.getHttpAdapter().getInstance();
    server.get(['/auth', '/app'], (_req, res) => {
      res.sendFile('index.html', { root: web });
    });
  }

  // Enable CORS for frontend and browser extension
  app.enableCors({
    origin: [
      process.env.CLIENT_URL ?? process.env.RENDER_EXTERNAL_URL ?? 'http://localhost:5173',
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
