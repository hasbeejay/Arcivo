# Arcivo — Your Personal Internet Archive & Knowledge Workspace

[![NestJS](https://img.shields.io/badge/Backend-NestJS-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![React](https://img.shields.io/badge/Frontend-React%20%2B%20Vite-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL-336791?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma](https://img.shields.io/badge/ORM-Prisma-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![TypeScript](https://img.shields.io/badge/Language-TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Chrome Extension](https://img.shields.io/badge/Extension-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![Tailwind CSS](https://img.shields.io/badge/UI-Tailwind%20CSS-38B2AC?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

> **Full Stack Web Development Lab (CS-301 L) — Semester Project**  
> **Class:** BSCS 5A — Fall 2026  
> **Team:** Haseeb Jalil (Lead), Taimur Sajid, M. Uzair, Sharuf Khan

---

## Project Overview

Arcivo is a full-stack personal internet archive and knowledge workspace. After signing in, users land on a macOS-inspired desktop with a menu bar, magnifying dock, movable/minimizable windows, desktop icons, and a Finder-style explorer. Saved resources live in folders, can be tagged, favorited, collected into curated lists, annotated with markdown notes, searched with ranked full-text search, and filtered server-side by type, folder, tag, and favorite status.

### Implemented Features
- **macOS-style desktop:** menu bar, magnifying dock, animated window manager (focus, genie minimize, zoom, compact breakpoint), persisted desktop icons with drag layout, folder/collection/desktop context menus, Spotlight (`⌘K`/`⌘Space`), keyboard shortcuts.
- **Finder explorer:** smart views (All Saves, Liked, Recent, Notes), library kinds, folders, **Collections** (create inline, drag saves in, remove saves, rename/delete via context menu), grid/list layouts, sorting.
- **Search & filters:** debounced server-side search (`GET /resources?q=...`) with relevance ranking, fuzzy/prefix matching, note/tag/folder-name matching; filter popover for **type, tags (AND), folder, Liked only**; active filter pills; sort by relevance/newest/oldest/title.
- **Complete CRUD for 6 entities:** Resources, Folders, Notes (standalone + resource-linked), Tags, Collections (+ ordered items), Favorites.
- **Metadata enrichment on save:** Open Graph scraper via Cheerio; Open Library and Google Books book adapters; YouTube Data API v3 when a key is configured (with thumbnail fallback otherwise).
- **Appearance & account:** light/dark theme, hue/preset accents, wallpapers + custom wallpaper upload, reduced-motion support, profile name/username/avatar upload, password change, account dropdown with Log Out.
- **Notes app:** standalone markdown notes window with CRUD, plus notes attached to resources.
- **Chrome extension (MV3):** email/password sign-in, session storage, save the active tab into a folder with tags; shared backend with the web app.
- **Demo account:** `demo@arcivo.app` / `Demo1234!` (also shows on the `/auth` page).

### Not Implemented (honest status)
- Google Gemini AI summaries/tags are **not implemented**; `aiSummary` is an empty array and the UI shows an empty state.
- Reader-mode snapshots (`@mozilla/readability`) are **not implemented**; `hasSnapshot` is always `false`.
- Google Sign-In is fully wired in API/web, but requires a real OAuth client ID. Without `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` the API returns `503` for `/auth/google` and the web button is disabled with a setup hint.
- YouTube Data API v3 only runs when `YOUTUBE_API_KEY` is set; otherwise links use a deterministic thumbnail and title/description fallback.

See [docs/SPRINT_PLAN.md](docs/SPRINT_PLAN.md) for the full iteration plan, ownership, status and deferred backlog.

---

## Monorepo Architecture

```
Arcivo/
├── apps/
│   ├── api/                      # NestJS REST API + metadata scraper
│   │   ├── prisma/
│   │   │   ├── schema.prisma     # User, Folder, Resource, Note, Tag, ResourceTag, Collection, CollectionItem
│   │   │   └── migrations/       # 6 migrations incl. FTS/trigram/planner indexes + collections
│   │   ├── src/
│   │   │   ├── modules/
│   │   │   │   ├── auth/         # Register/login/refresh/me/profile/password/extension token
│   │   │   │   ├── folders/      # Folder CRUD + default starter folders
│   │   │   │   ├── resources/    # Resource CRUD, ranked search, filters, metadata enrichment
│   │   │   │   ├── notes/        # Standalone/linked note CRUD
│   │   │   │   ├── tags/         # Tag CRUD with counts
│   │   │   │   ├── collections/  # Collection CRUD + ordered items
│   │   │   │   ├── favorites/    # Favorites list/add/remove
│   │   │   │   ├── search/       # Combined resource + note search with excerpts
│   │   │   │   └── scraper/      # Open Graph, Open Library, Google Books, YouTube adapter
│   │   │   └── database/         # PrismaService
│   │   └── test/                 # Vitest E2E specs (app, auth, resources, notes/profile, search-crud)
│   │
│   ├── web/                      # React 18 + Vite + Tailwind + Motion frontend
│   │   └── src/
│   │       ├── desktop/          # Desktop, Finder, SettingsWindow, NotesWindow, Dock, MenuBar, Window, Spotlight, ContextMenu
│   │       ├── components/       # workspace ResourceCard/Drawer/SaveModal, auth, ui, welcome
│   │       ├── data/             # workspace types/palette/labels
│   │       ├── hooks/            # appearance, theme
│   │       ├── lib/              # axios client + typed resource/folder/tag/collection/favorite/search calls
│   │       ├── pages/            # WelcomePage, AuthPage
│   │       └── store/            # Zustand auth store
│   │
│   └── extension/                # Chrome Extension (Manifest V3)
│       └── src/
│           ├── background/       # service worker
│           ├── content/          # content script bridge
│           ├── popup/            # login + save UI
│           └── lib/              # API client + chrome.storage session
│
├── docs/SPRINT_PLAN.md
├── docker-compose.yml            # PostgreSQL 16 (arcivo-postgres)
└── package.json                  # npm workspaces scripts
```

---

## Tech Stack

| Layer | Technology | Notes |
| :--- | :--- | :--- |
| **Backend** | NestJS 11 + TypeScript | Modular controllers/services/DTO validation via `class-validator`. |
| **Database** | PostgreSQL 16 (Docker) | Full-text search, `pg_trgm`, GIN + B-tree indexes, relational integrity. |
| **ORM / Migrations** | Prisma 6 | Type-safe client; SQL migrations checked into `apps/api/prisma/migrations`. |
| **Frontend** | React 18 + Vite 6 + TypeScript | Lazy-loaded workspace, Zustand auth, Axios client with refresh retry. |
| **Styling / Motion** | Tailwind CSS + Lucide + Motion | Palette anchored in sage `#96B49E`, cream `#FFCEAB`, coral `#FF847C`, raspberry `#E84A5F`, ink `#2A363B`; reduced-motion respected. |
| **Scraping** | Axios + Cheerio | Open Graph tags, Open Library API, Google Books API, YouTube Data API v3 (key-gated). |
| **Extension** | Chrome Manifest V3 | Popup + background service worker + content script. |
| **Tests** | Vitest + Supertest + SWC | 11 unit tests, 47 E2E tests. |

---

## 24 CRUD Operations Matrix

| Entity | Create | Read | Update | Delete |
| :--- | :--- | :--- | :--- | :--- |
| **Resource** | `POST /resources` (scrapes/enriches metadata) | `GET /resources`, `GET /resources/:id` | `PATCH /resources/:id` (title, description, type, folder, tags, favorite, note) | `DELETE /resources/:id` |
| **Folder** | `POST /folders` | `GET /folders` (with counts) | `PATCH /folders/:id` (name, color, description) | `DELETE /folders/:id` (resources unfiled) |
| **Note** | `POST /notes` or `note` field on resource | `GET /notes` or resource `note` | `PATCH /notes/:id` | `DELETE /notes/:id` |
| **Tag** | `POST /tags` (auto-created on save too) | `GET /tags` (with counts) | `PATCH /tags/:id` (rename/recolor) | `DELETE /tags/:id` (unlinks from resources) |
| **Collection** | `POST /collections` (+ optional `resourceIds`) | `GET /collections`, `GET /collections/:id` | `PATCH /collections/:id`; add/remove items via `POST /:id/items`, `DELETE /:id/items/:resourceId` | `DELETE /collections/:id` |
| **Favorite** | `POST /favorites/:resourceId` | `GET /favorites` (+ `GET /resources?favorite=true`) | `PATCH /resources/:id { isFavorite }` (or `POST /favorites/:resourceId`) | `DELETE /favorites/:resourceId` |

All operations are scoped to the authenticated user; cross-account reads/writes return `404` and duplicate tag/collection names return `409`.

---

## Search, Indexing & Filters

Migration `apps/api/prisma/migrations/20261219090000_search_tags_collections/migration.sql` adds:

- **Generated full-text columns**
  - `resources.search_vector` = weighted `tsvector` (title `A`, description `B`, ai_summary `B`, url `C`).
  - `notes.search_vector` = weighted `tsvector` (title `A`, content_markdown `B`).
  - Stored generated columns stay in sync automatically on writes.
- **GIN full-text indexes** on both `search_vector` columns.
- **Trigram fuzzy/partial indexes** (`pg_trgm`): `resources.title`, `resources.description`, `resources.url`, `tags.name`, `notes.title`.
- **Planner B-tree indexes**: `(user_id, created_at DESC)`, `(user_id, folder_id)`, `(user_id, resource_type)`, `(user_id, is_favorite)`, `(user_id, is_archived)` on resources; `(user_id, updated_at DESC)` on notes; `user_id` on tags/folders; unique `(user_id, name)` on tags/collections.
- **Collections tables** `collections`, `collection_items` with cascading foreign keys and ordered positions.

### Query Parameters for `GET /api/v1/resources`

| Param | Type | Behaviour |
| :--- | :--- | :--- |
| `q` | string (≤120) | Ranked full-text + fuzzy search. Ranking = `ts_rank_cd(search_vector, websearch_to_tsquery('english', q)) + similarity(title, q)`; also matches `ILIKE` across title/description/url/tag name/note title+body/folder name. Falls back to Prisma `contains` if raw SQL fails. |
| `type` | ResourceType enum (case-insensitive) | `ARTICLE`, `VIDEO`, `BOOK`, `PAPER`, `CODE`, `THREAD`, `GENERAL` |
| `folderId` | UUID | Resources in that folder (ownership validated on writes). |
| `favorite` | boolean (`true`/`false`) | Filter liked state. |
| `tags` | comma-separated names | **AND** semantics: every listed tag must be attached. |
| `anyTags` | comma-separated names | **OR** semantics: at least one listed tag. |
| `sort` | `newest` (default), `oldest`, `title`, `relevance` | When `q` is present the default is relevance ranking; explicit `newest`/`oldest`/`title` overrides ranking order. |
| `limit` | integer 1–200 (default 200) | Max rows returned. |

`GET /api/v1/search?q=...` returns `{ query, resources, notes }` where resource results follow the same filters/ranking and notes are ranked via `notes.search_vector` + `ILIKE` with plain-text excerpts.

---

## External Metadata APIs

| Integration | Endpoint / Library | Trigger | Status |
| :--- | :--- | :--- | :--- |
| Universal Open Graph | Cheerio fetch of target URL (`og:title`, `og:description`, `og:image`, `<title>`) | Any URL on resource create; fast favicon service URL | ✅ Live (best-effort, 6 s timeout, skipped under `NODE_ENV=test`) |
| Open Library Books API | `https://openlibrary.org/api/books?bibkeys=ISBN:{isbn}&format=json&jscmd=data` | ISBN in URL path/query on `openlibrary.org`, `books.google`, `goodreads` | ✅ Live (tried first) |
| Google Books API | `https://www.googleapis.com/books/v1/volumes` | Same ISBN URLs when Open Library misses; `books.google` volume `id` URLs | ✅ Live (optional `GOOGLE_BOOKS_API_KEY`) |
| YouTube Data API v3 | `https://www.googleapis.com/youtube/v3/videos` (`snippet,contentDetails`) | `youtube.com` / `youtu.be` links | ✅ Implemented, **key-gated** by `YOUTUBE_API_KEY`; falls back to `img.youtube.com` thumbnail + title when key is absent |
| Google Gemini AI | — | — | ❌ Not implemented (see Backlog) |
| Readability snapshots | — | — | ❌ Not implemented (see Backlog) |

Scraped `thumbnailUrl` and `faviconUrl` are stored on `Resource` and returned by the API. Metadata enrichment runs on create only and is best-effort: scrape failures never block saving.

---

## REST API Directory (`/api/v1`)

All routes except `/auth/register`, `/auth/login`, `/auth/google`, `/auth/refresh` require `Authorization: Bearer <access-or-extension-token>`.

### Authentication (`/auth`)
- `POST /register` — `{ email, password, fullName }` → user + access/refresh tokens.
- `POST /login` — `{ email, password }` → user + tokens.
- `POST /google` — Google ID token exchange (`503` if `GOOGLE_CLIENT_ID` missing).
- `POST /refresh` — `{ refreshToken }` → rotated token pair.
- `GET /me` — current profile.
- `PATCH /profile` — `{ fullName?, username?, avatarUrl? }` (username uniqueness `409`, unsafe avatar URLs `400`).
- `PATCH /password` — `{ currentPassword?, newPassword }` (Google-only accounts may omit current password; wrong current password `401`).
- `POST /extension-token` — long-lived (default 90 d) extension JWT accepted by the same auth guard.

Token claims include `type` (`access` | `refresh` | `extension`); refresh tokens are accepted only by `/auth/refresh`.

### Resources (`/resources`)
- `GET /` — list/search/filter with query params above; returns resources with folder, tags, latest note, reading time, `thumbnailUrl`, `faviconUrl`, `hasSnapshot`, `aiSummary`.
- `POST /` — `{ url, title?, description?, resourceType?, folderId?, tags?, note? }` → creates resource, upserts tags, optional note, enriches metadata. Invalid URL `400`; unknown folder `404`.
- `GET /:id` — resource detail (`404` if not owned).
- `PATCH /:id` — update title, description, resourceType, folderId (or `null` to unfile), tags, note, isFavorite.
- `DELETE /:id` — permanently delete (`{ deleted: true }`).

### Folders (`/folders`)
- `GET /` — list folders with resource counts (new users receive Research, University, Web Development, Inspiration).
- `POST /` — `{ name, color?, description? }`.
- `PATCH /:id` — rename/recolor/update description.
- `DELETE /:id` — delete folder; resources inside become unfiled.

### Notes (`/notes`)
- `GET /` — list notes (newest updated first), optionally filtered by `resourceId`.
- `POST /` — `{ title?, contentMarkdown?, resourceId? }` (standalone or linked).
- `PATCH /:id` — update title, markdown, or resource link (`resourceId: null` unlinks).
- `DELETE /:id`.

### Tags (`/tags`)
- `GET /` — list tags with usage counts, ordered by name.
- `POST /` — `{ name, color? }`; name trimmed/lowercased/whitespace-collapsed; duplicate `409`; default color `#96B49E`.
- `PATCH /:id` — `{ name?, color? }`; duplicate `409`.
- `DELETE /:id` — delete tag and unlink it from resources.

### Collections (`/collections`)
- `GET /` — list collections with ordered items and count.
- `POST /` — `{ name, description?, color?, icon?, resourceIds? }`; duplicate name `409`; foreign resource `404`; items stored in given order.
- `GET /:id` — one collection with items.
- `PATCH /:id` — `{ name?, description?, color?, icon? }`.
- `DELETE /:id`.
- `POST /:id/items` — `{ resourceId }` adds an item at the end (idempotent if already present).
- `DELETE /:id/items/:resourceId` — removes an item.

### Favorites (`/favorites`)
- `GET /` — liked resources (newest first).
- `POST /:resourceId` — mark favorite.
- `DELETE /:resourceId` — remove favorite.

### Search (`/search`)
- `GET /?q=...` — `{ query, resources, notes }` combined ranked search; accepts the same filter params as `/resources`.

### Validation / errors
DTOs use `ValidationPipe` with `whitelist: true`, `transform: true`, `forbidNonWhitelisted: true`. Missing resources/folders/notes/tags/collections and cross-account access return `404`; validation errors `400`; conflicts `409`; auth failures `401`.

---

## Database Schema (ERD)

```mermaid
erDiagram
    USERS ||--o{ FOLDERS : owns
    USERS ||--o{ RESOURCES : saves
    USERS ||--o{ NOTES : writes
    USERS ||--o{ TAGS : creates
    USERS ||--o{ COLLECTIONS : curates
    FOLDERS ||--o{ RESOURCES : contains
    RESOURCES ||--o{ NOTES : references
    RESOURCES ||--o{ RESOURCE_TAGS : has
    TAGS ||--o{ RESOURCE_TAGS : labels
    COLLECTIONS ||--o{ COLLECTION_ITEMS : contains
    RESOURCES ||--o{ COLLECTION_ITEMS : included_in

    USERS {
        uuid id PK
        string email UK
        string password_hash "nullable for Google-only accounts"
        string google_id UK
        boolean email_verified
        string full_name
        string username UK
        string avatar_url
        datetime created_at
    }
    FOLDERS {
        uuid id PK
        uuid user_id FK
        string name
        string color
        string description
    }
    RESOURCES {
        uuid id PK
        uuid user_id FK
        uuid folder_id FK
        string url
        string title
        string description
        string thumbnail_url
        string favicon_url
        enum resource_type
        int reading_minutes
        text ai_summary
        boolean is_favorite
        boolean is_archived
        tsvector search_vector "generated, GIN indexed"
    }
    NOTES {
        uuid id PK
        uuid user_id FK
        uuid resource_id FK "nullable for standalone notes"
        string title
        text content_markdown
        tsvector search_vector "generated, GIN indexed"
    }
    TAGS {
        uuid id PK
        uuid user_id FK
        string name "unique per user, lowercase"
        string color "default #96B49E"
    }
    COLLECTIONS {
        uuid id PK
        uuid user_id FK
        string name "unique per user"
        string description
        string color
        string icon
    }
    COLLECTION_ITEMS {
        uuid collection_id PK,FK
        uuid resource_id PK,FK
        int position
        datetime added_at
    }
    RESOURCE_TAGS {
        uuid resource_id PK,FK
        uuid tag_id PK,FK
    }
```

---

## Team Members & Responsibilities

| Member | Roll Number | Primary Responsibility |
| :--- | :--- | :--- |
| **Haseeb Jalil** *(Lead)* | `241908` | Architecture, NestJS backend, Prisma schema/migrations, search & indexing, tags/collections/favorites modules, scraper & book/YouTube adapters, tests. |
| **Taimur Sajid** | `241839` | Frontend lead, macOS desktop shell, Finder explorer/filters/collections UI, settings appearance, desktop icons, context menus. |
| **M. Uzair** | `241875` | Standalone Notes app, markdown editing, resource detail drawer, tag management UI. |
| **Sharuf Khan** | `231633` | Chrome Extension (Manifest V3), extension token sync, search endpoint/notes search, deployment. |

---

## Quick Start

### 1. Prerequisites
- Node.js 20+ (tested on Node 24)
- Docker Desktop / Docker Engine (for PostgreSQL 16)
- Git

### 2. Install
```bash
git clone https://github.com/hasbeejay/Arcivo.git
cd Arcivo
npm install
```

### 3. Start PostgreSQL
```bash
docker compose up -d
```
This starts `arcivo-postgres` on `localhost:5432` with user `arcivo_user`, password `arcivo_password`, database `arcivo_db`.

### 4. Environment Files
```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
cp apps/extension/.env.example apps/extension/.env
```
Default values work locally. Optional keys:
```env
# apps/api/.env
GOOGLE_CLIENT_ID=""         # enables POST /auth/google
VITE… (web) VITE_GOOGLE_CLIENT_ID=""  # must match GOOGLE_CLIENT_ID
YOUTUBE_API_KEY=""          # enables YouTube Data API v3 metadata
GOOGLE_BOOKS_API_KEY=""     # optional Google Books key (works without for public queries)
GEMINI_API_KEY=""           # reserved; AI summaries not implemented
```
Leave `NODE_ENV=test` unset for dev; under test runs metadata scraping is skipped so tests are offline/deterministic.

### 5. Migrate Database
```bash
cd apps/api
npx prisma migrate deploy
npx prisma generate
cd ../..
```

### 6. Run Dev Servers
```bash
# terminal 1 — NestJS API on http://localhost:4000/api/v1
npm run dev:api

# terminal 2 — Vite web app on http://localhost:5173
npm run dev:web
```
Open `http://localhost:5173`, go to **Open workspace** / `/auth`, and sign in with the seeded demo account (`demo@arcivo.app` / `Demo1234!`) or register a new account.

> **Google Sign-In setup (optional):** create a Web OAuth client ID at Google Cloud Console, add `http://localhost:5173` as an authorized JavaScript origin, and set the same client ID in `apps/api/.env` (`GOOGLE_CLIENT_ID`) and `apps/web/.env` (`VITE_GOOGLE_CLIENT_ID`). Restart both servers.

### 7. Load the Chrome Extension
1. Build: `npm run build --workspace=apps/extension`.
2. Open `chrome://extensions`, enable **Developer mode**.
3. **Load unpacked** → select `apps/extension/dist`.
4. The popup signs in with email/password (or demo account), stores a 90-day extension token in `chrome.storage.local`, and archives the active tab to a folder with optional tags. The API must be reachable at `http://localhost:4000`.

---

## Tests & Verification

```bash
# API unit tests (scraper helpers + adapters)
npm test --workspace=apps/api

# API E2E tests (requires Docker PostgreSQL running)
npm run test:e2e --workspace=apps/api

# Builds
npm run build --workspace=apps/api
npm run build --workspace=apps/web
npm run build --workspace=apps/extension
```

Current verified status:
- **Unit:** 11/11 passing (`src/app.controller.spec.ts`, `src/modules/scraper/scraper.service.spec.ts`).
- **E2E:** 47/47 passing (`test/app.e2e-spec.ts`, `auth.e2e-spec.ts`, `resources.e2e-spec.ts`, `notes-profile.e2e-spec.ts`, `search-crud.e2e-spec.ts`), including ranked search, tag/folder/type/favorite/limit filters, search endpoint notes, tags CRUD/conflicts/ownership, collections CRUD/items/ownership, favorites isolation.
- **UI:** headless Chrome verification of server search (`q=postgres&sort=relevance`), filter requests (`type`, `favorite`, `tags`), tag AND filtering, collection create/drag-add/remove, collection rename/delete via context menu, Settings → Tags create/rename/delete, and zero console errors.

---

## Deployment Notes

- **Database:** hosted PostgreSQL (Neon/Supabase); run `prisma migrate deploy` during release.
- **API:** containerized NestJS on Render/Railway; set `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_URL`, and optional integration keys.
- **Web:** Vercel/static build of `apps/web/dist`; point `VITE_API_URL` at the deployed API origin.
- **Extension:** rebuild with the production `VITE_API_URL` and update `host_permissions` in `apps/extension/manifest.json`.

---

## Documentation

- [Sprint Plan & Status](docs/SPRINT_PLAN.md)
- Proposal: [`proposal.pdf`](proposal.pdf)

---

## License
MIT — see [LICENSE](LICENSE).
