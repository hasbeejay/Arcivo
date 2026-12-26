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
  const deletionUsername = `e2e_delete_${Date.now()}`;
  const password = 'SuperSecret123!';
  const age = 22;
  const occupation = 'Student';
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
      where: { username: { in: [username, deletionUsername] } },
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

  it('requires a valid username, strong password, age and occupation', async () => {
    const invalidInputs = [
      { password, age, occupation },
      { username: 'a b', password, age, occupation },
      { username, password: 'short', age, occupation },
      { username, password: 'SuperSecret123', age, occupation },
      { username, password: 'supersecret123!', age, occupation },
      { username, password: 'SUPERSECRET123!', age, occupation },
      { username, password: 'SuperSecret!!!', age, occupation },
      { username, password: '🎶'.repeat(20), age, occupation },
      { username, password, occupation },
      { username, password, age: 12, occupation },
      { username, password, age, occupation: 'a' },
      { username, password, age },
    ];
    for (const input of invalidInputs) {
      await request(app.getHttpServer()).post('/api/v1/auth/register').send(input).expect(400);
    }
    await request(app.getHttpServer()).post('/api/v1/auth/login').send({ password }).expect(400);
  });

  it('registers a new account, generates an email and returns tokens', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username, password, age, occupation })
      .expect(201);

    expect(res.body.user.email).toBe(`${username}@arcivo.app`);
    expect(res.body.user.username).toBe(username);
    expect(res.body.user.fullName).toBe(username);
    expect(res.body.user.age).toBe(age);
    expect(res.body.user.occupation).toBe(occupation);
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
    expect(res.body.isNewUser).toBe(true);
  });

  it('checks username availability live and suggests alternatives', async () => {
    const available = await request(app.getHttpServer())
      .get('/api/v1/auth/username-availability')
      .query({ username: `${username}_new` })
      .expect(200);
    expect(available.body).toMatchObject({
      valid: true,
      available: true,
      suggestions: [],
    });

    const taken = await request(app.getHttpServer())
      .get('/api/v1/auth/username-availability')
      .query({ username: username.toUpperCase() })
      .expect(200);
    expect(taken.body.valid).toBe(true);
    expect(taken.body.available).toBe(false);
    expect(taken.body.suggestions.length).toBeGreaterThan(0);
    for (const suggestion of taken.body.suggestions as string[]) {
      expect(suggestion).toMatch(/^[a-z0-9_]{3,30}$/);
      expect(suggestion).not.toBe(username);
    }

    const invalid = await request(app.getHttpServer())
      .get('/api/v1/auth/username-availability')
      .query({ username: 'a b' })
      .expect(200);
    expect(invalid.body).toMatchObject({ valid: false, available: false, suggestions: [] });
  });

  it('rejects a duplicate username ignoring case', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username: username.toUpperCase(), password, age, occupation })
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
      .send({ username, password: 'WrongPassword123!' })
      .expect(401);
  });

  it('logs in and returns tokens', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username, password })
      .expect(200);

    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
    expect(res.body.isNewUser).toBe(false);
    accessToken = res.body.accessToken;
    refreshToken = res.body.refreshToken;
  });

  it('logs in with the generated @arcivo.app email', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: `${username}@arcivo.app`, password })
      .expect(200);

    expect(res.body.user.username).toBe(username);
    expect(res.body.user.email).toBe(`${username}@arcivo.app`);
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

  describe('account deletion', () => {
    let token = '';
    let userId = '';
    let deletionRefreshToken = '';

    it('registers a dedicated account for deletion tests', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ username: deletionUsername, password, age, occupation })
        .expect(201);

      token = res.body.accessToken;
      deletionRefreshToken = res.body.refreshToken;
      userId = res.body.user.id;
      expect(res.body.user.deletionScheduledFor).toBeNull();
      expect(
        await prisma.folder.count({ where: { userId } }),
      ).toBeGreaterThan(0);
    });

    it('rejects a missing or incorrect password when scheduling deletion', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/delete-account')
        .set('Authorization', `Bearer ${token}`)
        .send({})
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/v1/auth/delete-account')
        .set('Authorization', `Bearer ${token}`)
        .send({ password: 'WrongPassword123!' })
        .expect(401);

      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(user.deletionScheduledFor).toBeNull();
    });

    it('requires authentication to schedule deletion', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/delete-account')
        .send({ password })
        .expect(401);
    });

    it('schedules deletion 7 days out with the user password', async () => {
      const before = Date.now();
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/delete-account')
        .set('Authorization', `Bearer ${token}`)
        .send({ password })
        .expect(200);

      expect(res.body.deletionScheduledFor).toBeTruthy();
      const deadline = new Date(res.body.deletionScheduledFor).getTime();
      const sevenDays = 7 * 24 * 60 * 60 * 1000;
      expect(deadline).toBeGreaterThanOrEqual(before + sevenDays - 5000);
      expect(deadline).toBeLessThanOrEqual(Date.now() + sevenDays + 5000);
    });

    it('keeps the username unavailable while deletion is pending', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/auth/username-availability')
        .query({ username: deletionUsername })
        .expect(200);
      expect(res.body.available).toBe(false);

      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ username: deletionUsername, password, age, occupation })
        .expect(409);
    });

    it('does not cancel a pending deletion on token refresh', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: deletionRefreshToken })
        .expect(200);
      expect(res.body.user.deletionScheduledFor).toBeTruthy();

      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(user.deletionScheduledFor).not.toBeNull();
    });

    it('cancels a scheduled deletion through the cancel endpoint', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/cancel-deletion')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body.deletionScheduledFor).toBeNull();
    });

    it('preserves a scheduled deletion when the user logs back in', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/delete-account')
        .set('Authorization', `Bearer ${token}`)
        .send({ password })
        .expect(200);

      const login = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ username: deletionUsername, password })
        .expect(200);

      expect(login.body.user.deletionScheduledFor).toBeTruthy();
      expect(login.body.isNewUser).toBe(false);
      token = login.body.accessToken;
      deletionRefreshToken = login.body.refreshToken;

      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(user.deletionScheduledFor).not.toBeNull();
    });

    it('cancels a scheduled deletion through the cancel endpoint after logging back in', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/cancel-deletion')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body.deletionScheduledFor).toBeNull();

      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(user.deletionScheduledFor).toBeNull();
    });

    it('purges the account after the deadline, cascades data and frees the username', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/delete-account')
        .set('Authorization', `Bearer ${token}`)
        .send({ password })
        .expect(200);

      await prisma.user.update({
        where: { id: userId },
        data: { deletionScheduledFor: new Date(Date.now() - 1000) },
      });

      const available = await request(app.getHttpServer())
        .get('/api/v1/auth/username-availability')
        .query({ username: deletionUsername })
        .expect(200);
      expect(available.body.available).toBe(true);

      expect(await prisma.user.findUnique({ where: { id: userId } })).toBeNull();
      expect(await prisma.folder.count({ where: { userId } })).toBe(0);

      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);

      const reRegistered = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ username: deletionUsername, password, age, occupation })
        .expect(201);
      expect(reRegistered.body.user.username).toBe(deletionUsername);
    });
  });
});
