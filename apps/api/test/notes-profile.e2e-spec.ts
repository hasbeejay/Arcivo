import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('Notes, profile and folder management (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;

  const stamp = Date.now();
  const username = `e2e_notes_${stamp}`;
  const otherUsername = username + '_b';
  const password = 'SuperSecret123!';

  let token = '';
  let otherToken = '';
  let noteId = '';
  let folderId = '';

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

    const first = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username, password, age: 21, occupation: 'Student' })
      .expect(201);
    token = first.body.accessToken;

    const second = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username: otherUsername, password, age: 21, occupation: 'Student' })
      .expect(201);
    otherToken = second.body.accessToken;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { username: { in: [username, otherUsername, `specuser${stamp}`] } },
    });
    await prisma.$disconnect();
    await app.close();
  });

  it('creates, lists, updates and deletes standalone notes', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Seminar plan', contentMarkdown: '# Plan\n- bring slides' })
      .expect(201);

    noteId = created.body.id;
    expect(created.body.title).toBe('Seminar plan');
    expect(created.body.resourceId).toBeNull();

    const list = await request(app.getHttpServer())
      .get('/api/v1/notes')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(list.body.some((note: { id: string }) => note.id === noteId)).toBe(true);

    const patched = await request(app.getHttpServer())
      .patch(`/api/v1/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ contentMarkdown: '# Plan\n- bring slides\n- book room' })
      .expect(200);
    expect(patched.body.title).toBe('Seminar plan');
    expect(patched.body.contentMarkdown).toContain('book room');

    await request(app.getHttpServer())
      .delete(`/api/v1/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  it('titles new notes on first autosave and supports explicit regeneration', async () => {
    const auth = `Bearer ${token}`;
    const server = app.getHttpServer();
    const created = await request(server).post('/api/v1/notes').set('Authorization', auth).send({}).expect(201);
    const path = `/api/v1/notes/${created.body.id}`;
    const saved = await request(server).patch(path).set('Authorization', auth)
      .send({ title: 'Untitled note', contentMarkdown: '# **Study plan**\nRead chapter 3' }).expect(200);
    expect(saved.body.title).toBe('Study plan');
    const updated = await request(server).patch(path).set('Authorization', auth)
      .send({ title: 'Untitled note', contentMarkdown: 'Review slides' }).expect(200);
    expect(updated.body.title).toBe('Review slides');
  });

  it('requires authentication for notes', async () => {
    await request(app.getHttpServer()).get('/api/v1/notes').expect(401);
  });

  it('does not leak notes across accounts', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Private note' })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/notes/${created.body.id}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ title: 'Hijacked' })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/notes/${created.body.id}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/notes/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  it('updates the profile customization fields and generated email', async () => {
    const patched = await request(app.getHttpServer())
      .patch('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Renamed Spec',
        username: `specuser${stamp}`,
        avatarUrl: 'data:image/png;base64,iVBORw0KGgo=',
        age: 29,
        occupation: 'Researcher',
        bio: 'Collecting papers and field notes.',
        location: 'Lahore, Pakistan',
        website: 'https://example.com',
      })
      .expect(200);

    expect(patched.body.fullName).toBe('Renamed Spec');
    expect(patched.body.username).toBe(`specuser${stamp}`);
    expect(patched.body.email).toBe(`specuser${stamp}@arcivo.app`);
    expect(patched.body.avatarUrl).toContain('data:image/png');
    expect(patched.body.age).toBe(29);
    expect(patched.body.occupation).toBe('Researcher');
    expect(patched.body.bio).toBe('Collecting papers and field notes.');
    expect(patched.body.location).toBe('Lahore, Pakistan');
    expect(patched.body.website).toBe('https://example.com');

    const me = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(me.body.fullName).toBe('Renamed Spec');
    expect(me.body.username).toBe(`specuser${stamp}`);
    expect(me.body.email).toBe(`specuser${stamp}@arcivo.app`);
    expect(me.body.occupation).toBe('Researcher');
  });

  it('rejects unsafe avatar and website values and duplicate usernames', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ avatarUrl: 'javascript:alert(1)' })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ website: 'javascript:alert(1)' })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ age: 12 })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ username: `specuser${stamp}` })
      .expect(409);
  });

  it('changes the password after verifying the current one', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/auth/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: password, newPassword: 'weakpassword' })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/api/v1/auth/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'wrong-password', newPassword: 'AnotherSecret123!' })
      .expect(401);

    await request(app.getHttpServer())
      .patch('/api/v1/auth/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: password, newPassword: 'AnotherSecret123!' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: `specuser${stamp}`, password })
      .expect(401);

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: `specuser${stamp}`, password: 'AnotherSecret123!' })
      .expect(200);
    token = login.body.accessToken;
  });

  it('renames and deletes folders', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/folders')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Temp folder', color: '#96B49E' })
      .expect(201);
    folderId = created.body.id;

    const renamed = await request(app.getHttpServer())
      .patch(`/api/v1/folders/${folderId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Renamed folder' })
      .expect(200);
    expect(renamed.body.name).toBe('Renamed folder');

    await request(app.getHttpServer())
      .patch(`/api/v1/folders/${folderId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ name: 'Hijacked' })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/folders/${folderId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/folders/${folderId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });
});
