import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;

  const username = `e2e_auth_${Date.now()}`;
  const password = 'SuperSecret123';
  let accessToken = '';
  let refreshToken = '';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();

    prisma = new PrismaClient();
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { username: { in: [username] } },
    });
    await prisma.$disconnect();
    await app.close();
  });

  it('rejects invalid registration payloads', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'not-an-email', password: '123', fullName: 'X' })
      .expect(400);
  });

  it('requires a valid username and password', async () => {
    for (const input of [{ password }, { username: 'a b', password }, { username, password: 'short' },
      { username, password: '🎶'.repeat(20) }]) {
      await request(app.getHttpServer()).post('/api/v1/auth/register').send(input).expect(400);
    }
    await request(app.getHttpServer()).post('/api/v1/auth/login').send({ password }).expect(400);
  });

  it('registers a new account and returns tokens', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username, password })
      .expect(201);

    expect(res.body.user.email).toBeNull();
    expect(res.body.user.username).toBe(username);
    expect(res.body.user.fullName).toBe(username);
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
  });

  it('rejects a duplicate username ignoring case', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username: username.toUpperCase(), password })
      .expect(409);
  });

  it('supports legacy email-only accounts', async () => {
    const email = username + '@example.com';
    const { passwordHash } = await prisma.user.findUniqueOrThrow({ where: { username } });
    const old = await prisma.user.create({ data: { email, fullName: 'Legacy', passwordHash } });
    try {
      const result = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email, password }).expect(200);
      expect(result.body.user.id).toBe(old.id);
    } finally {
      await prisma.user.delete({ where: { id: old.id } });
    }
  });

  it('rejects an incorrect password', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username, password: 'WrongPassword123' })
      .expect(401);
  });

  it('logs in and returns tokens', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username, password })
      .expect(200);

    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
    accessToken = res.body.accessToken;
    refreshToken = res.body.refreshToken;
  });

  it('returns the current user for a valid access token', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(res.body.username).toBe(username);
  });

  it('rejects /me without a token', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
  });

  it('refreshes an expired access token', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken })
      .expect(200);

    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
    accessToken = res.body.accessToken;
  });

  it('issues an extension token that authenticates like an access token', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/extension-token')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(res.body.token).toBeTruthy();

    const me = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${res.body.token}`)
      .expect(200);

    expect(me.body.username).toBe(username);
  });

  it('does not accept a refresh token as an access token', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${refreshToken}`)
      .expect(401);
  });
});
