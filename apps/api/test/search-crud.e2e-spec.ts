import { vi } from 'vitest';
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
  const username = `e2e_search_${stamp}`;
  const otherUsername = username + '_b';
  const password = 'SuperSecret123!';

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
      .send({ username, password, age: 21, occupation: 'Student' })
      .expect(201);
    token = first.body.accessToken;

    const second = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username: otherUsername, password, age: 21, occupation: 'Student' })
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
      where: { username: { in: [username, otherUsername] } },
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
      expect(res.body.notes[0].title).toBe('Remember the tsvector chapter about ranking.');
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

  describe('universal link metadata preview and refresh', () => {
    it('requires authentication for preview and metadata refresh', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/resources/preview')
        .send({ url: 'https://example.com/article' })
        .expect(401);

      await request(app.getHttpServer())
        .post(`/api/v1/resources/${bookId}/refresh-metadata`)
        .expect(401);
    });

    it('previews deterministic fallback metadata in offline tests', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/resources/preview')
        .set(auth(token))
        .send({ url: 'https://example.com/some-article' })
        .expect(200);

      expect(res.body.title).toBe('example.com');
      expect(res.body.resourceType).toBe('GENERAL');
      expect(res.body.kind).toBe('article');
      expect(res.body.source).toBe('fallback');
      expect(res.body.faviconUrl).toContain('example.com');
      expect(res.body.thumbnailUrl).toBeNull();
    });

    it('uses active-tab page metadata hints for previews', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/resources/preview')
        .set(auth(token))
        .send({
          url: 'https://example.com/field-guide',
          pageMetadata: {
            title: 'Field Guide to Metadata',
            description: 'How link previews are assembled.',
            thumbnailUrl: 'https://cdn.example.com/guide.jpg',
            faviconUrl: 'https://example.com/favicon.ico',
            siteName: 'Example Notes',
            author: 'Ada Lovelace',
          },
        })
        .expect(200);

      expect(res.body.title).toBe('Field Guide to Metadata');
      expect(res.body.description).toBe('How link previews are assembled.');
      expect(res.body.thumbnailUrl).toBe('https://cdn.example.com/guide.jpg');
      expect(res.body.siteName).toBe('Example Notes');
      expect(res.body.author).toBe('Ada Lovelace');
      expect(res.body.source).toBe('page');
      expect(res.body.resourceType).toBe('ARTICLE');
    });

    it('previews music links as MUSIC resources', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/resources/preview')
        .set(auth(token))
        .send({
          url: 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
          pageMetadata: {
            title: 'Never Gonna Give You Up',
            description: 'Song by Rick Astley',
            author: 'Rick Astley',
            siteName: 'Spotify',
          },
        })
        .expect(200);

      expect(res.body.resourceType).toBe('MUSIC');
      expect(res.body.kind).toBe('music');
      expect(res.body.author).toBe('Rick Astley');
      expect(res.body.readingMinutes).toBe(3);
    });

    it('stores page metadata hints when creating resources', async () => {
      const reel = await request(app.getHttpServer())
        .post('/api/v1/resources')
        .set(auth(token))
        .send({
          url: 'https://www.instagram.com/reel/CqNJj7PM4vC/',
          tags: ['reels'],
          pageMetadata: {
            title: 'Reel by @chef',
            description: 'A pasta trick worth saving.',
            thumbnailUrl: 'https://cdn.example.com/reel.jpg',
            faviconUrl: 'https://www.instagram.com/favicon.ico',
            siteName: 'Instagram',
            author: '@chef',
          },
        })
        .expect(201);

      expect(reel.body.resourceType).toBe('VIDEO');
      expect(reel.body.title).toBe('Reel by @chef');
      expect(reel.body.description).toBe('A pasta trick worth saving.');
      expect(reel.body.thumbnailUrl).toBe('https://cdn.example.com/reel.jpg');
      expect(reel.body.faviconUrl).toBe('https://www.instagram.com/favicon.ico');
      expect(reel.body.siteName).toBe('Instagram');
      expect(reel.body.author).toBe('@chef');

      const song = await request(app.getHttpServer())
        .post('/api/v1/resources')
        .set(auth(token))
        .send({
          url: 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
          tags: ['music'],
          pageMetadata: {
            title: 'Never Gonna Give You Up',
            description: 'Song by Rick Astley on Spotify',
            thumbnailUrl: 'https://cdn.example.com/cover.jpg',
            siteName: 'Spotify',
            author: 'Rick Astley',
          },
        })
        .expect(201);

      expect(song.body.resourceType).toBe('MUSIC');
      expect(song.body.siteName).toBe('Spotify');
      expect(song.body.author).toBe('Rick Astley');
      expect(song.body.readingMinutes).toBe(3);

      const musicList = await request(app.getHttpServer())
        .get('/api/v1/resources?type=music')
        .set(auth(token))
        .expect(200);
      expect(musicList.body.map((item: { id: string }) => item.id)).toContain(song.body.id);

      const search = await request(app.getHttpServer())
        .get('/api/v1/resources?q=rick%20astley')
        .set(auth(token))
        .expect(200);
      expect(search.body.map((item: { id: string }) => item.id)).toContain(song.body.id);
    });

    it('keeps chosen tab previews private and preserves user edits during preview repair', async () => {
      const server = app.getHttpServer();
      const link = { url: 'https://example.org/notes', title: 'Personal title' };
      const tabPreview = 'data:image/jpeg;base64,/9j/2Q==';
      const saved = await request(server).post('/api/v1/resources').set(auth(token))
        .send({ ...link, tabPreview }).expect(201);
      const path = `/api/v1/resources/${saved.body.id}`;
      await request(server).post(path + '/refresh-preview').set(auth(otherToken)).expect(404);
      await request(server).post(path + '/refresh-preview').set(auth(token)).expect(200, { thumbnailUrl: tabPreview });
      const result = await request(server).get(path).set(auth(token)).expect(200);
      expect(result.body).toMatchObject({ ...link, thumbnailUrl: tabPreview });
      await request(server).post('/api/v1/resources').set(auth(token))
        .send({ ...link, tabPreview: 'data:text/html;base64,QQ==' }).expect(400);
    });

    it('refreshes metadata for owned resources only', async () => {
      const refreshed = await request(app.getHttpServer())
        .post(`/api/v1/resources/${bookId}/refresh-metadata`)
        .set(auth(token))
        .expect(200);
      expect(refreshed.body.id).toBe(bookId);
      expect(refreshed.body.title).toBe('Learning PostgreSQL');

      await request(app.getHttpServer())
        .post(`/api/v1/resources/${bookId}/refresh-metadata`)
        .set(auth(otherToken))
        .expect(404);

      await request(app.getHttpServer())
        .post('/api/v1/resources/00000000-0000-0000-0000-000000000000/refresh-metadata')
        .set(auth(token))
        .expect(404);
    });

    it('rejects unknown page metadata fields and invalid URLs', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/resources/preview')
        .set(auth(token))
        .send({
          url: 'https://example.com/article',
          pageMetadata: { title: 'Hi', unexpected: 'nope' },
        })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/v1/resources/preview')
        .set(auth(token))
        .send({ url: 'javascript:alert(1)' })
        .expect(400);
    });
  });

  it('detects tracked variants and serializes competing URL saves per account', async () => {
    const server = app.getHttpServer();
    const url = 'https://EXAMPLE.com/postgresql-indexing/?utm_source=feed#read';
    const preview = await request(server).post('/api/v1/resources/preview').set(auth(token)).send({ url }).expect(200);
    expect(preview.body.duplicate.id).toBe(indexingId);
    await request(server).post('/api/v1/resources').set(auth(token)).send({ url }).expect(409);
    const both = await Promise.all([url, 'https://example.com/postgresql-indexing'].map(link =>
      request(server).post('/api/v1/resources').set(auth(otherToken)).send({ url: link })));
    expect(both.map(r => r.status).sort()).toEqual([201,409]);
  });

  it('updates smart membership and scopes FRIDAY to the folder intersection', async () => {
    const server = app.getHttpServer();
    const created = await request(server).post('/api/v1/collections').set(auth(token))
      .send({ name: 'Auto', rules: { kind: 'article', domain: 'example.com', annotated: true } }).expect(201);
    const id = created.body.id;
    expect(created.body.items.map((r: { id: string }) => r.id)).toContain(indexingId);
    const path = '/api/v1/collections/' + id;
    await request(server).post(path+'/items').set(auth(token)).send({ resourceId: bookId }).expect(400);
    const changed = await request(server).patch(path).set(auth(token)).send({ rules: { kind: 'article' } }).expect(200);
    expect(changed.body.items.map((r: { id: string }) => r.id)).toContain(reactId);
    const fake = vi.fn(async (_url: string, _opts: RequestInit) => new Response(JSON.stringify({
      candidates: [{content: { parts: [{ text: 'Study the index.' }] }}],
    })));
    vi.stubGlobal('fetch',fake);
    vi.stubEnv('GEMINI_API_KEY','test-only');
    try {
      const ask = (data: object, t = token) => request(server).post('/api/v1/friday').set(auth(t)).send(data);
      const selection = { type:'collection', id, folderId:researchFolderId };
      await ask(selection,otherToken).expect(404);
      await ask({ type:'save', id:indexingId },otherToken).expect(404);
      expect(fake).not.toHaveBeenCalled();
      const summary = await ask(selection).expect(200);
      expect(summary.body.answer).toBe('Study the index.');
      const prompt = String(fake.mock.calls[0][1].body);
      expect(prompt).toContain('tsvector');
      expect(prompt).not.toContain('React Server Components');
      expect(prompt).not.toContain('test-only');
      await ask({type:'save',id:indexingId,question:'Next step?',history:'Study the index.'}).expect(200);
      expect(String(fake.mock.calls[1][1].body)).toContain('Next step?');
      const notes = await request(server).get('/api/v1/notes').set(auth(token)).expect(200);
      const noteId = notes.body.find((n: { resourceId: string }) => n.resourceId === indexingId).id;
      await ask({ type:'note', id:noteId }).expect(200);
      await ask({ type:'note', id:noteId },otherToken).expect(404);
      await ask({ type:'folder', id:researchFolderId }).expect(200);
      await ask({ type: 'chat' }).expect(400);
      await ask({ type: 'save' }).expect(400);
      await ask({ type: 'chat', question: 'Suggest study techniques' }).expect(200);
      const general = String(fake.mock.calls.at(-1)![1].body);
      expect(general).toContain('No archive data is attached');
      expect(general).not.toContain('tsvector');
      const event = (text: string, finishReason?: string) => 'data: ' + JSON.stringify({
        candidates: [{ content: { parts: [{ thought: true, text: 'private' }, { text }] }, finishReason }],
      }) + '\r\n\r\n';
      const payload = new TextEncoder().encode(event('Study ✦') + event(' now', 'STOP'));
      fake.mockResolvedValueOnce(new Response(new ReadableStream({
        start(controller) {
          for (const byte of payload) controller.enqueue(Uint8Array.of(byte));
          controller.close();
        },
      })));
      const streamed = await ask({ ...selection, stream: true }).expect(200);
      expect(streamed.text.trim().split('\n').map((s: string) => JSON.parse(s))).toEqual([
        { delta: 'Study ✦' }, { delta: ' now' }, { done: true, partial: false },
      ]);
      expect(fake.mock.calls.at(-1)![0]).toContain(':streamGenerateContent?alt=sse');
      fake.mockResolvedValueOnce(new Response(event('unfinished')));
      const cut = await ask({ ...selection, stream: true }).expect(200);
      expect(cut.text).toContain('interrupted');
      expect(cut.text).not.toContain('private');
      await ask({ ...selection, stream: true }, otherToken).expect(404);
      vi.stubEnv('GEMINI_API_KEY','');
      await ask(selection).expect(503);
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });

  it('restores deleted archive items with links and keeps the bin private', async () => {
    const { id: userId } = await prisma.user.findUniqueOrThrow({ where: { username } });
    const folder = await prisma.folder.create({ data: { userId, name: 'Recover me' } });
    const tag = await prisma.tag.create({ data: { userId, name: 'recoverable' } });
    const collection = await prisma.collection.create({ data: { userId, name: 'Recovery' } });
    const save = await prisma.resource.create({ data: {
      userId, title: 'Saved page', url: 'https://example.com/recover', folderId: folder.id,
      isFavorite: true, tags: { create: { tagId: tag.id } },
      collections: { create: { collectionId: collection.id, position: 4 } },
    } });
    const note = await prisma.note.create({ data: {
      userId, title: 'Linked', contentMarkdown: 'Keep this', resourceId: save.id,
    } });
    const http = request(app.getHttpServer());
    const bin = '/api/v1/recycle-bin';
    const remove = async (route: string, id: string, title: string) => {
      await http.delete('/api/v1/' + route + '/' + id).set(auth(token)).expect(200);
      const { body } = await http.get(bin).set(auth(token)).expect(200);
      const entry = body.find((item: { title: string }) => item.title === title);
      expect(entry).not.toHaveProperty('payload');
      return bin + '/' + entry.id;
    };
    for (const [route, id, title] of [
      ['resources', save.id, save.title], ['notes', note.id, note.title],
      ['folders', folder.id, folder.name], ['tags', tag.id, tag.name],
      ['collections', collection.id, collection.name],
    ]) {
      const path = await remove(route, id, title);
      await http.post(path + '/restore').set(auth(otherToken)).expect(404);
      await http.delete(path).set(auth(otherToken)).expect(404);
      await http.post(path + '/restore').set(auth(token)).expect(200);
      await http.post(path + '/restore').set(auth(token)).expect(404);
      const restored = await prisma.resource.findUniqueOrThrow({
        where: { id: save.id }, include: { notes: true, tags: true, collections: true },
      });
      expect(restored).toMatchObject({
        folderId: folder.id, isFavorite: true,
        tags: [{ tagId: tag.id }], notes: [{ id: note.id, contentMarkdown: 'Keep this' }],
        collections: [{ collectionId: collection.id, position: 4 }],
      });
    }
    const savedPath = await remove('resources', save.id, save.title);
    const duplicate = await prisma.resource.create({ data: {
      userId, title: 'Saved again', url: save.url + '?utm_source=share',
    } });
    await http.post(savedPath + '/restore').set(auth(token)).expect(409);
    await prisma.resource.delete({ where: { id: duplicate.id } });
    await http.post(savedPath + '/restore').set(auth(token)).expect(200);
    const path = await remove('tags', tag.id, tag.name);
    await prisma.tag.create({ data: { userId, name: tag.name } });
    await http.post(path + '/restore').set(auth(token)).expect(409);
    await http.delete(path).set(auth(token)).expect(200);
    await http.post(path + '/restore').set(auth(token)).expect(404);
    const first = await remove('notes', note.id, note.title);
    const second = await remove('folders', folder.id, folder.name);
    const ids = [first, second].map(url => url.split('/').pop());
    const later = await remove('resources', save.id, save.title);
    await http.delete(bin).set(auth(token)).send({ ids: [] }).expect(400);
    await http.delete(bin).set(auth(otherToken)).send({ ids }).expect(200, { count: 0 });
    await http.delete(bin).set(auth(token)).send({ ids }).expect(200, { count: 2 });
    await http.post(first + '/restore').set(auth(token)).expect(404);
    await http.post(second + '/restore').set(auth(token)).expect(404);
    await http.post(later + '/restore').set(auth(token)).expect(200);
  }, 20000);
});
