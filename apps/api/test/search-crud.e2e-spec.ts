import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('Search, filters, tags, collections and favorites (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;

  const stamp = Date.now();
  const email = `e2e-search-spec-${stamp}@example.com`;
  const otherEmail = `e2e-search-spec-other-${stamp}@example.com`;
  const password = 'SuperSecret123';

  let token = '';
  let otherToken = '';
  let researchFolderId = '';
  let universityFolderId = '';

  let indexingId = '';
  let reactId = '';
  let bookId = '';
  let videoId = '';

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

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
      .send({ email, password, fullName: 'Search Spec' })
      .expect(201);
    token = first.body.accessToken;

    const second = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: otherEmail, password, fullName: 'Other Spec' })
      .expect(201);
    otherToken = second.body.accessToken;

    const folders = await request(app.getHttpServer())
      .get('/api/v1/folders')
      .set(auth(token))
      .expect(200);
    researchFolderId = folders.body[0].id;
    universityFolderId = folders.body[1].id;

    const seed = [
      {
        url: 'https://example.com/postgresql-indexing',
        title: 'PostgreSQL Indexing Guide',
        description: 'Deep dive into GIN indexes and full-text search.',
        resourceType: 'ARTICLE',
        folderId: researchFolderId,
        tags: ['backend', 'Postgres'],
        note: 'Remember the tsvector chapter about ranking.',
      },
      {
        url: 'https://example.com/react-server-components',
        title: 'React Server Components',
        description: 'Frontend rendering patterns for modern apps.',
        resourceType: 'ARTICLE',
        tags: ['frontend'],
      },
      {
        url: 'https://example.com/learning-postgresql',
        title: 'Learning PostgreSQL',
        description: 'A practical book about relational databases.',
        resourceType: 'BOOK',
        folderId: universityFolderId,
        tags: ['backend', 'books'],
      },
      {
        url: 'https://example.com/rust-async-talk',
        title: 'Rust Async Talk',
        description: 'Runtime internals and async schedulers.',
        resourceType: 'VIDEO',
        tags: ['rust', 'backend'],
      },
    ];

    const created = [];
    for (const payload of seed) {
      const res = await request(app.getHttpServer())
        .post('/api/v1/resources')
        .set(auth(token))
        .send(payload)
        .expect(201);
      created.push(res.body.id);
    }
    [indexingId, reactId, bookId, videoId] = created;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: { startsWith: 'e2e-search-spec-' } },
    });
    await prisma.$disconnect();
    await app.close();
  });

  describe('search and filters', () => {
    it('requires authentication', async () => {
      await request(app.getHttpServer()).get('/api/v1/search').expect(401);
      await request(app.getHttpServer()).get('/api/v1/tags').expect(401);
      await request(app.getHttpServer()).get('/api/v1/collections').expect(401);
      await request(app.getHttpServer()).get('/api/v1/favorites').expect(401);
    });

    it('ranks full-text matches and returns matching rows', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/resources?q=full-text%20search')
        .set(auth(token))
        .expect(200);

      expect(res.body.map((item: { id: string }) => item.id)).toEqual([indexingId]);
    });

    it('supports prefix / fuzzy matching', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/resources?q=postgre')
        .set(auth(token))
        .expect(200);

      expect(res.body.map((item: { id: string }) => item.id).sort()).toEqual(
        [indexingId, bookId].sort(),
      );
    });

    it('finds resources by tag, note, and folder name', async () => {
      const byTag = await request(app.getHttpServer())
        .get('/api/v1/resources?q=rust')
        .set(auth(token))
        .expect(200);
      expect(byTag.body.map((item: { id: string }) => item.id)).toEqual([videoId]);

      const byNote = await request(app.getHttpServer())
        .get('/api/v1/resources?q=tsvector')
        .set(auth(token))
        .expect(200);
      expect(byNote.body.map((item: { id: string }) => item.id)).toEqual([indexingId]);

      const byFolder = await request(app.getHttpServer())
        .get('/api/v1/resources?q=university')
        .set(auth(token))
        .expect(200);
      expect(byFolder.body.map((item: { id: string }) => item.id)).toEqual([bookId]);
    });

    it('filters by type, folder, favorite and tag conjunctions', async () => {
      const videos = await request(app.getHttpServer())
        .get('/api/v1/resources?type=video')
        .set(auth(token))
        .expect(200);
      expect(videos.body.map((item: { id: string }) => item.id)).toEqual([videoId]);

      const books = await request(app.getHttpServer())
        .get('/api/v1/resources?type=book')
        .set(auth(token))
        .expect(200);
      expect(books.body.map((item: { id: string }) => item.id)).toEqual([bookId]);

      const inFolder = await request(app.getHttpServer())
        .get(`/api/v1/resources?folderId=${researchFolderId}`)
        .set(auth(token))
        .expect(200);
      expect(inFolder.body.map((item: { id: string }) => item.id)).toEqual([indexingId]);

      const allTags = await request(app.getHttpServer())
        .get('/api/v1/resources?tags=backend,postgres')
        .set(auth(token))
        .expect(200);
      expect(allTags.body.map((item: { id: string }) => item.id)).toEqual([indexingId]);

      const anyTags = await request(app.getHttpServer())
        .get('/api/v1/resources?anyTags=rust,frontend')
        .set(auth(token))
        .expect(200);
      expect(anyTags.body.map((item: { id: string }) => item.id).sort()).toEqual(
        [videoId, reactId].sort(),
      );
    });

    it('combines search with filters, sorting and limits', async () => {
      const scoped = await request(app.getHttpServer())
        .get('/api/v1/resources?q=postgresql&type=BOOK')
        .set(auth(token))
        .expect(200);
      expect(scoped.body.map((item: { id: string }) => item.id)).toEqual([bookId]);

      const titles = await request(app.getHttpServer())
        .get('/api/v1/resources?sort=title')
        .set(auth(token))
        .expect(200);
      expect(titles.body.map((item: { title: string }) => item.title)).toEqual([
        'Learning PostgreSQL',
        'PostgreSQL Indexing Guide',
        'React Server Components',
        'Rust Async Talk',
      ]);

      const limited = await request(app.getHttpServer())
        .get('/api/v1/resources?limit=2')
        .set(auth(token))
        .expect(200);
      expect(limited.body).toHaveLength(2);
    });

    it('returns resources and notes from the search endpoint', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/search?q=tsvector')
        .set(auth(token))
        .expect(200);

      expect(res.body.query).toBe('tsvector');
      expect(res.body.resources.map((item: { id: string }) => item.id)).toEqual([indexingId]);
      expect(res.body.notes).toHaveLength(1);
      expect(res.body.notes[0].title).toBe('Quick note');
      expect(res.body.notes[0].excerpt).toContain('tsvector');
      expect(res.body.notes[0].resourceId).toBe(indexingId);
    });

    it('does not leak other accounts resources through search', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/search?q=postgresql')
        .set(auth(otherToken))
        .expect(200);
      expect(res.body.resources).toEqual([]);
      expect(res.body.notes).toEqual([]);
    });
  });

  describe('tags CRUD', () => {
    let tagId = '';

    it('lists auto-created tags with resource counts', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/tags')
        .set(auth(token))
        .expect(200);

      expect(res.body.map((tag: { name: string }) => tag.name)).toEqual(
        expect.arrayContaining(['backend', 'postgres', 'frontend', 'books', 'rust']),
      );
      const backend = res.body.find((tag: { name: string }) => tag.name === 'backend');
      expect(backend.count).toBe(3);
      expect(backend.color).toBe('#96B49E');
    });

    it('creates a normalized tag and rejects duplicates', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/v1/tags')
        .set(auth(token))
        .send({ name: '  Machine   Learning  ', color: '#E84A5F' })
        .expect(201);

      expect(created.body.name).toBe('machine learning');
      expect(created.body.color).toBe('#E84A5F');
      expect(created.body.count).toBe(0);
      tagId = created.body.id;

      await request(app.getHttpServer())
        .post('/api/v1/tags')
        .set(auth(token))
        .send({ name: 'machine learning' })
        .expect(409);
    });

    it('renames, recolors, and protects tags across accounts', async () => {
      const patched = await request(app.getHttpServer())
        .patch(`/api/v1/tags/${tagId}`)
        .set(auth(token))
        .send({ name: 'ml', color: '#FF847C' })
        .expect(200);
      expect(patched.body.name).toBe('ml');
      expect(patched.body.color).toBe('#FF847C');

      await request(app.getHttpServer())
        .patch(`/api/v1/tags/${tagId}`)
        .set(auth(token))
        .send({ name: 'rust' })
        .expect(409);

      await request(app.getHttpServer())
        .patch(`/api/v1/tags/${tagId}`)
        .set(auth(otherToken))
        .send({ name: 'hijacked' })
        .expect(404);

      await request(app.getHttpServer())
        .delete(`/api/v1/tags/${tagId}`)
        .set(auth(otherToken))
        .expect(404);

      await request(app.getHttpServer())
        .delete(`/api/v1/tags/${tagId}`)
        .set(auth(token))
        .expect(200);

      await request(app.getHttpServer())
        .delete(`/api/v1/tags/${tagId}`)
        .set(auth(token))
        .expect(404);
    });
  });

  describe('collections CRUD', () => {
    let collectionId = '';

    it('creates a collection with resources in order', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/collections')
        .set(auth(token))
        .send({
          name: 'Weekend Reading',
          description: 'Calm picks',
          color: '#FF847C',
          resourceIds: [bookId, indexingId],
        })
        .expect(201);

      collectionId = res.body.id;
      expect(res.body.name).toBe('Weekend Reading');
      expect(res.body.description).toBe('Calm picks');
      expect(res.body.color).toBe('#FF847C');
      expect(res.body.count).toBe(2);
      expect(res.body.items.map((item: { id: string }) => item.id)).toEqual([bookId, indexingId]);
    });

    it('rejects duplicate names and foreign resources', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/collections')
        .set(auth(token))
        .send({ name: 'Weekend Reading' })
        .expect(409);

      const otherResources = await request(app.getHttpServer())
        .post('/api/v1/resources')
        .set(auth(otherToken))
        .send({ url: 'https://example.com/other', title: 'Other' })
        .expect(201);

      await request(app.getHttpServer())
        .post('/api/v1/collections')
        .set(auth(token))
        .send({ name: 'Stolen', resourceIds: [otherResources.body.id] })
        .expect(404);
    });

    it('lists, reads, and updates collections', async () => {
      const list = await request(app.getHttpServer())
        .get('/api/v1/collections')
        .set(auth(token))
        .expect(200);
      expect(list.body).toHaveLength(1);
      expect(list.body[0].id).toBe(collectionId);

      const single = await request(app.getHttpServer())
        .get(`/api/v1/collections/${collectionId}`)
        .set(auth(token))
        .expect(200);
      expect(single.body.items).toHaveLength(2);

      const patched = await request(app.getHttpServer())
        .patch(`/api/v1/collections/${collectionId}`)
        .set(auth(token))
        .send({ name: 'Weekend Reads', color: '#96B49E' })
        .expect(200);
      expect(patched.body.name).toBe('Weekend Reads');
      expect(patched.body.color).toBe('#96B49E');
    });

    it('adds and removes items and prevents cross-account access', async () => {
      const added = await request(app.getHttpServer())
        .post(`/api/v1/collections/${collectionId}/items`)
        .set(auth(token))
        .send({ resourceId: videoId })
        .expect(201);
      expect(added.body.count).toBe(3);
      expect(added.body.items.map((item: { id: string }) => item.id)).toEqual([
        bookId,
        indexingId,
        videoId,
      ]);

      // Adding the same resource twice is idempotent.
      const again = await request(app.getHttpServer())
        .post(`/api/v1/collections/${collectionId}/items`)
        .set(auth(token))
        .send({ resourceId: videoId })
        .expect(201);
      expect(again.body.count).toBe(3);

      const removed = await request(app.getHttpServer())
        .delete(`/api/v1/collections/${collectionId}/items/${bookId}`)
        .set(auth(token))
        .expect(200);
      expect(removed.body.items.map((item: { id: string }) => item.id)).toEqual([
        indexingId,
        videoId,
      ]);

      await request(app.getHttpServer())
        .get(`/api/v1/collections/${collectionId}`)
        .set(auth(otherToken))
        .expect(404);

      await request(app.getHttpServer())
        .patch(`/api/v1/collections/${collectionId}`)
        .set(auth(otherToken))
        .send({ name: 'Hijacked' })
        .expect(404);

      await request(app.getHttpServer())
        .post(`/api/v1/collections/${collectionId}/items`)
        .set(auth(otherToken))
        .send({ resourceId: bookId })
        .expect(404);

      await request(app.getHttpServer())
        .delete(`/api/v1/collections/${collectionId}`)
        .set(auth(otherToken))
        .expect(404);
    });

    it('deletes a collection', async () => {
      await request(app.getHttpServer())
        .delete(`/api/v1/collections/${collectionId}`)
        .set(auth(token))
        .expect(200);

      await request(app.getHttpServer())
        .get(`/api/v1/collections/${collectionId}`)
        .set(auth(token))
        .expect(404);
    });
  });

  describe('favorites endpoints', () => {
    it('adds, lists, removes and isolates favorites', async () => {
      const added = await request(app.getHttpServer())
        .post(`/api/v1/favorites/${bookId}`)
        .set(auth(token))
        .expect(201);
      expect(added.body.isFavorite).toBe(true);

      const list = await request(app.getHttpServer())
        .get('/api/v1/favorites')
        .set(auth(token))
        .expect(200);
      expect(list.body.map((item: { id: string }) => item.id)).toEqual([bookId]);

      const filtered = await request(app.getHttpServer())
        .get('/api/v1/resources?favorite=true')
        .set(auth(token))
        .expect(200);
      expect(filtered.body.map((item: { id: string }) => item.id)).toEqual([bookId]);

      const removed = await request(app.getHttpServer())
        .delete(`/api/v1/favorites/${bookId}`)
        .set(auth(token))
        .expect(200);
      expect(removed.body.isFavorite).toBe(false);

      const empty = await request(app.getHttpServer())
        .get('/api/v1/favorites')
        .set(auth(token))
        .expect(200);
      expect(empty.body).toEqual([]);

      await request(app.getHttpServer())
        .post(`/api/v1/favorites/${bookId}`)
        .set(auth(otherToken))
        .expect(404);
    });
  });
});
