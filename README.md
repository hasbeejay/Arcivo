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
> **Team:** Haseeb Jalil (Lead, [@hasbeejay](https://github.com/hasbeejay)), Taimur Sajid, M. Uzair, Sharuf Khan

---

## Project Overview

Arcivo is a full-stack personal internet archive and knowledge workspace. After signing in, users land on a macOS-inspired desktop with a menu bar, magnifying dock, movable/minimizable windows, desktop icons, and a Finder-style explorer. Saved resources live in folders, can be tagged, favorited, collected into curated lists, annotated with markdown notes, searched with ranked full-text search, and filtered server-side by type, folder, tag, and favorite status.

**Core archive flow:** save **any** link — articles, YouTube videos, Instagram reels, Spotify/SoundCloud music, books, GitHub repos, X/Twitter threads, or any website. Arcivo fetches its metadata (title, description, thumbnail, favicon, site name, author, duration when available) and stores it as an organized archive item, both from the web app's Save modal (with live preview) and from the Chrome extension (paste any link or use the active tab, preview the metadata, then save).

### Implemented Features
- **macOS-style desktop:** menu bar, magnifying dock, fade on minimize and restore, wallpaper transitions, zoom and compact layouts, persisted desktop icons with drag layout, folder creation from the desktop context menu, Spotlight (`⌘K`/`⌘Space`), keyboard shortcuts.
- **Folder icons** — Select a default style in Settings → Appearance or right-click a folder and choose Customize folder. Style preferences and widget positions are stored in this browser.
- **Desktop widgets** — Drag widgets to move them, or use Arrange to see them above open windows. The handles also support arrow keys. Select Arrange → Reset to return to the original positions. In Settings → Appearance, toggle the clock, calendar, weather and seven-day archive chart. Choose a city on the weather card to enable [Open-Meteo](https://open-meteo.com/) forecasts. City search and weather requests go directly to Open-Meteo.
- **Recycle Bin** — Open it in Finder or from the Arcivo menu to restore deleted saves, notes, folders, collections and tags. Empty Bin asks for confirmation and permanently removes the listed items. Restore related items in reverse deletion order to recover their links. Restoring a folder leaves saves you have moved elsewhere in their new location.
- **Finder explorer:** smart views (All Saves, Liked, Recent, Notes), library kinds including **Music**, folders, **Collections** (create inline, drag saves in, remove saves, rename/delete via context menu), grid/list layouts, sorting.
- **Search & filters:** debounced server-side search (`GET /resources?q=...`) with relevance ranking, fuzzy/prefix matching, note/tag/folder-name matching; filter popover for **type (incl. Music), tags (AND), folder, Liked only**; active filter pills; sort by relevance/newest/oldest/title.
- **Complete CRUD for 6 entities:** Resources, Folders, Notes (standalone + resource-linked), Tags, Collections (+ ordered items), Favorites.
- **Universal metadata enrichment:** provider-aware scraper for **any http(s) link**: generic Open Graph/Twitter/JSON-LD HTML parsing; YouTube oEmbed (YouTube Data API v3 when a key is configured); Spotify oEmbed + embed payload; X/Twitter oEmbed; Instagram embed (best-effort) + fallback; GitHub repo API; SoundCloud/Vimeo/TikTok oEmbed; Open Library → Google Books; deterministic URL fallback that still saves the link. Results store `title`, `description`, `thumbnailUrl`, `faviconUrl`, `siteName`, `author`, `durationMinutes`, and a `MUSIC` resource type.
- **Live preview & metadata refresh:** `POST /resources/preview` previews fetched metadata in the web Save modal and the extension popup before saving; `POST /resources/:id/refresh-metadata` re-fetches metadata for an existing archive item from the resource drawer.
- **Appearance & account:** light/dark theme, hue/preset accents, wallpapers + custom wallpaper upload, reduced-motion support, profile name/username/avatar upload, password change, account dropdown with Log Out.
- **Notes app:** standalone markdown notes window with CRUD, plus notes attached to resources.
- **Chrome extension v2.0 (MV3 companion):** the same Arcivo account in your toolbar. The popup has **Save**, **Library** and **Collections** tabs plus a full **Options** page. Save the active tab or any pasted link with live metadata preview, active-tab DOM hints, screenshot preview, folder, tags (0–10), an optional note and collections; queues saves offline and retries automatically when the API returns. Library search/filters (query, folder, type, favorites, sort), favorites toggle, resource detail editing (folder, tags, note, collections, metadata refresh, delete/restore), and collections browsing (including smart collections) all work from the popup. The background service worker adds quick save (`Alt+Shift+S`), context menus for pages/links/images/selections (selection → note), omnibox `arcivo <query or URL>`, badge/notifications and workspace sync. Username/email sign-in stores a 90-day extension token in `chrome.storage.local`.
- **Extension download & install flow:** clicking **Download extension** on the home page (`#extension`), the signed-in desktop menu bar / **Arcivo → Get Chrome Extension**, or **Settings → Library & Sync** immediately downloads `arcivo-extension.zip` and opens a step-by-step install dialog (`Unzip → chrome://extensions → Developer mode → Load unpacked → sign in`). Home also offers **See install steps** without downloading, and the dialog has **Download again** plus a copy-address button. Chrome forbids websites from silently installing extensions, so the final **Load unpacked** click is a one-time user step in `chrome://extensions`; the zip has `manifest.json` at its root and is packaged by `npm run package:extension` into `apps/web/public/downloads/arcivo-extension.zip`.
- **Demo account:** `demo@arcivo.app` / `Demo1234!` (also shows on the `/auth` page).

### Not Implemented (honest status)
- Google Gemini AI summaries/tags are **not implemented**; `aiSummary` is an empty array and the UI shows an empty state.
- Reader-mode snapshots (`@mozilla/readability`) are **not implemented**; `hasSnapshot` is always `false`.
- Google Sign-In is fully wired in API/web, but requires a real OAuth client ID. Without `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` the API returns `503` for `/auth/google` and the web button stays hidden until the web client ID is set.
- Instagram and some social sites block server-side scraping; those links are archived with best-effort/fallback metadata, and the extension can contribute metadata extracted from the active tab's DOM.
- YouTube works without a key via oEmbed + thumbnail fallback; duration and richer description require `YOUTUBE_API_KEY` (YouTube Data API v3).

See [docs/SPRINT_PLAN.md](docs/SPRINT_PLAN.md) for the full iteration plan, ownership, status and deferred backlog.

---

## Monorepo Architecture

```
Arcivo/
├── apps/
│   ├── api/                      # NestJS REST API + metadata scraper
│   │   ├── prisma/
│   │   │   ├── schema.prisma     # User, Folder, Resource, Note, Tag, ResourceTag, Collection, CollectionItem
│   │   │   └── migrations/       # 7 migrations incl. FTS/trigram/planner indexes, collections, rich metadata + MUSIC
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
│   │   │   │   └── scraper/      # Universal metadata: OG/Twitter/JSON-LD, YouTube, Spotify, X, GitHub, books, fallback
│   │   │   └── database/         # PrismaService
│   │   └── test/                 # Vitest E2E specs (app, auth, resources, notes/profile, search-crud)
│   │
│   ├── web/                      # React 18 + Vite + Tailwind + Motion frontend
│   │   ├── public/downloads/     # arcivo-extension.zip served at /downloads/arcivo-extension.zip
│   │   └── src/
│   │       ├── desktop/          # Desktop, Finder, SettingsWindow, NotesWindow, Dock, MenuBar, Window, Spotlight, ContextMenu
│   │       ├── components/       # workspace ResourceCard/Drawer/SaveModal, ExtensionInstall provider + dialog, auth, ui, welcome
│   │       ├── data/             # workspace types/palette/labels
│   │       ├── hooks/            # appearance, theme
│   │       ├── lib/              # axios client + typed resource/folder/tag/collection/favorite/search calls
│   │       ├── pages/            # WelcomePage (with #extension download band), AuthPage
│   │       └── store/            # Zustand auth store
│   │
│   └── extension/                # Chrome Extension v2 (Manifest V3)
│       ├── manifest.json         # source of truth; copied to public/manifest.json for Vite
│       ├── public/               # manifest.json + icons/ (16/32/48/128)
│       ├── scripts/package.mjs   # dependency-free zip packager → apps/web/public/downloads
│       └── src/
│           ├── background/       # service worker: quick save, context menus, omnibox, offline retry, badge, notifications
│           ├── components/       # shared popup/options UI (TagEditor)
│           ├── content/          # content script bridge (standalone, no imports)
│           ├── popup/            # Popup shell + SaveTab, LibraryTab, ResourceDetail, CollectionsTab, LoginView
│           ├── options/          # Options page (account, saving defaults, connection, tools & shortcuts, about)
│           ├── lib/              # API client, chrome storage/session, metadata, theme, types
│           ├── styles.css        # shared Tailwind styles for popup, options and extension pages
│           └── ui.tsx            # shared React primitives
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
| **Scraping** | Axios + Cheerio | Generic OG/Twitter/JSON-LD parsing plus YouTube, Spotify, X/Twitter, GitHub, SoundCloud/Vimeo/TikTok, Open Library and Google Books adapters with deterministic fallback. |
| **Extension** | Chrome Manifest V3 | Popup + background service worker + `<all_urls>` content script for DOM metadata fallback and paste-link archiving. |
| **Tests** | Vitest + Supertest + SWC | 18 unit tests, 54 E2E tests. |

---

## 24 CRUD Operations Matrix

| Entity | Create | Read | Update | Delete |
| :--- | :--- | :--- | :--- | :--- |
| **Resource** | `POST /resources` (scrapes/enriches metadata; accepts optional `pageMetadata` hints) | `GET /resources`, `GET /resources/:id` | `PATCH /resources/:id` (title, description, type, folder, tags, favorite, note) | `DELETE /resources/:id` |
| **Folder** | `POST /folders` | `GET /folders` (with counts) | `PATCH /folders/:id` (name, color, description) | `DELETE /folders/:id` (resources unfiled) |
| **Note** | `POST /notes` or `note` field on resource | `GET /notes` or resource `note` | `PATCH /notes/:id` | `DELETE /notes/:id` |
| **Tag** | `POST /tags` (auto-created on save too) | `GET /tags` (with counts) | `PATCH /tags/:id` (rename/recolor) | `DELETE /tags/:id` (unlinks from resources) |
| **Collection** | `POST /collections` (+ optional `resourceIds`) | `GET /collections`, `GET /collections/:id` | `PATCH /collections/:id`; add/remove items via `POST /:id/items`, `DELETE /:id/items/:resourceId` | `DELETE /collections/:id` |
| **Recycle Bin** | Automatic on item deletion | `GET /recycle-bin` | `POST /recycle-bin/:id/restore` | `DELETE /recycle-bin/:id` or `DELETE /recycle-bin` with confirmed `ids` (permanent) |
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
| `type` | ResourceType enum (case-insensitive) | `ARTICLE`, `VIDEO`, `BOOK`, `PAPER`, `CODE`, `THREAD`, `MUSIC`, `GENERAL` |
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
| Generic Open Graph / Twitter / JSON-LD | Cheerio fetch of target URL (`og:*`, `twitter:*`, JSON-LD, `<title>`, meta description, author, favicon) | Any http(s) URL on preview/create/refresh; relative URLs resolved | ✅ Live (best-effort, 6 s timeout, skipped under `NODE_ENV=test`) |
| YouTube | oEmbed (`youtube.com/oembed`) + `i.ytimg.com` thumbnail; YouTube Data API v3 (`snippet,contentDetails`) | `youtube.com`, `youtu.be`, Shorts | ✅ Live via oEmbed; Data API **key-gated** by `YOUTUBE_API_KEY` for duration/description |
| Spotify | oEmbed + embed page `__NEXT_DATA__` payload | `open.spotify.com` tracks/episodes/albums/playlists | ✅ Live (music kind, artist, duration, cover art) |
| X / Twitter | oEmbed (`publish.twitter.com/oembed`) | `twitter.com`, `x.com` status links | ✅ Live (thread kind, author, text) |
| GitHub | REST API (`api.github.com/repos/:owner/:repo`) | Repo links (fallback for gists/other) | ✅ Live (code kind, description, language, stars, owner, OG image) |
| SoundCloud / Vimeo | oEmbed endpoints | Matching links | ✅ Live (best-effort) |
| TikTok | Public post metadata and oEmbed | Video, photo, and short share links | Best-effort. Artwork can expire. |
| Instagram | Public post and captioned embed metadata | Post, reel, and share links | Best-effort. The extension can use metadata from the active tab. |
| Medium | Public page metadata and author or publication RSS feed | Articles listed in the current feed | The fallback matches the article ID before using any feed metadata. |
| Open Library Books API | `https://openlibrary.org/api/books?bibkeys=ISBN:{isbn}&format=json&jscmd=data` | ISBN in URL path/query on `openlibrary.org`, `books.google`, `goodreads` | ✅ Live (tried first) |
| Google Books API | `https://www.googleapis.com/books/v1/volumes` | Same ISBN URLs when Open Library misses; `books.google` volume `id` URLs | Set `GOOGLE_BOOKS_API_KEY` for identified requests |
| Deterministic fallback | URL hostname + path parsing | Any URL whose providers fail/time out | ✅ Always succeeds (`source: "fallback"`) |
| Google Gemini AI | — | — | ❌ Not implemented (see Backlog) |
| Readability snapshots | — | — | ❌ Not implemented (see Backlog) |

Scraped `title`, `description`, `thumbnailUrl`, `faviconUrl`, `siteName`, `author`, `durationMinutes`, `readingMinutes`, and `resourceType` are stored on `Resource` and returned by the API. Metadata enrichment runs on create (and on `/preview` / `/refresh-metadata`) and is best-effort: scrape failures never block saving. When the scraper falls back and the caller supplied `pageMetadata` hints (e.g. from the extension's active tab DOM), the hints enrich the stored record.

---

### Archive previews

Grid, list and details use the same thumbnail. Visible saves with missing or broken images request an image-only refresh. Arcivo looks for publisher artwork, JSON-LD images, video posters, editorial images, direct image URLs and Open Library covers. A site that supplies no usable artwork shows source information. Remote image URLs can expire.

The Chrome popup also offers **Use visible tab screenshot as preview** for the current HTTP(S) tab. This captures the visible area only when clicked. Inspect or remove the image before saving. The popup sends the compressed JPEG (up to 65,536 data URL characters) to your archive only when you save. The screenshot stays in the database across metadata refreshes. Reload the unpacked extension and any already-open source tabs after rebuilding.

## REST API Directory (`/api/v1`)

All routes except `/auth/register`, `/auth/login`, `/auth/google`, `/auth/refresh` require `Authorization: Bearer <access-or-extension-token>`.

### Authentication (`/auth`)
- `POST /register` — `{ username, password }` → user + access/refresh tokens.
- `POST /login` — `{ username, password }` or `{ email, password }` for existing accounts → user + tokens.
- `POST /google` — Google ID token exchange (`503` if `GOOGLE_CLIENT_ID` missing).
- `POST /refresh` — `{ refreshToken }` → rotated token pair.
- `GET /me` — current profile.
- `PATCH /profile` — `{ fullName?, username?, avatarUrl? }` (username uniqueness `409`, unsafe avatar URLs `400`).
- `PATCH /password` — `{ currentPassword?, newPassword }` (Google-only accounts may omit current password; wrong current password `401`).
- `POST /extension-token` — long-lived (default 90 d) extension JWT accepted by the same auth guard.

Token claims include `type` (`access` | `refresh` | `extension`); refresh tokens are accepted only by `/auth/refresh`.

### Resources (`/resources`)
- `GET /` — list/search/filter with query params above; returns resources with folder, tags, latest note, reading time, `durationMinutes`, `thumbnailUrl`, `faviconUrl`, `siteName`, `author`, `hasSnapshot`, `aiSummary`.
- `POST /preview` — `{ url, pageMetadata? }` → fetch metadata without saving (`title`, `description`, `resourceType`, `kind`, `thumbnailUrl`, `faviconUrl`, `siteName`, `author`, `durationMinutes`, `readingMinutes`, `source`). Used by the web Save modal and extension popup.
- `POST /` — `{ url, title?, description?, resourceType?, folderId?, tags?, note?, tabPreview?, pageMetadata? }` → creates resource, upserts tags, optional note, enriches metadata. `pageMetadata` accepts `{ title?, description?, thumbnailUrl?, faviconUrl?, siteName?, author? }`. Invalid URL or unknown nested field `400`; unknown folder `404`.
- `GET /:id` — resource detail (`404` if not owned).
- `PATCH /:id` — update title, description, resourceType, folderId (or `null` to unfile), tags, note, isFavorite.
- `POST /:id/refresh-preview` — repair thumbnail only for an owned link. Leaves titles, notes, descriptions and captured previews intact.
- `POST /:id/refresh-metadata` — re-fetch metadata for an owned resource and update stored fields (ownership checked, `404` otherwise; no-op under `NODE_ENV=test`).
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
        string site_name
        string author
        enum resource_type "ARTICLE|VIDEO|BOOK|PAPER|CODE|THREAD|MUSIC|GENERAL"
        int reading_minutes
        int duration_minutes "nullable, audio/video length"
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

### Supabase option

Arcivo uses Supabase as hosted PostgreSQL behind NestJS and Prisma. Existing login, JWTs, and client API endpoints stay unchanged. Use a fresh Supabase project and keep the `arcivo` schema outside the Data API’s exposed schemas. See [Supabase connection options](https://supabase.com/docs/guides/database/connecting-to-postgres) and [Data API security](https://supabase.com/docs/guides/api/securing-your-api).

1. Use Node 20.12+ or Node 22+ for the Supabase scripts. Configure the normal API environment as in step 4. Keep the local `DATABASE_URL` unchanged.
2. If needed, copy `apps/api/.env.supabase.example` to `apps/api/.env.supabase`. In Supabase, choose **Connect → Session pooler → URI** on port 5432. Paste the URI into `SUPABASE_DATABASE_URL`, leaving its password placeholder intact. Put the database password into `SUPABASE_DB_PASSWORD`. The script URL-encodes it. An already encoded complete URI also works with the password field empty. For deployment these two variables can come from host secrets.
3. Run the following from the repository root. The check is read-only. Deploy applies pending migrations to the hosted database. Start uses the compiled API, so stop any existing local API on the same port before switching.

```bash
npm run prisma:generate --workspace=apps/api
npm run db:supabase:check
npm run db:supabase:deploy
npm run build:api
npm run start:supabase
```

For live API development, use `npm run dev:supabase` instead of the build and start commands after deployment. Both startup modes verify the private schema, search extension and table access. Use the usual web and extension clients. This profile requires TLS, uses three session connections, and targets the `arcivo` schema. The migration installs `pg_trgm` for search. If that extension already belongs to another schema, the preflight stops to avoid moving a shared extension. A fresh project is simplest.

Migrations create the structure only. Existing local accounts, archives and notes require a separate data transfer. Keep tests on a local database. To return to local development, stop the hosted API process and run `npm run dev:api` with Docker running. Never store credentials in a Vite or extension variable.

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
GOOGLE_BOOKS_API_KEY=""     # identifies public Google Books API requests
GEMINI_API_KEY=""           # enables FRIDAY chat and summaries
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
Open `http://localhost:5173`, go to **Open workspace** / `/auth`, and sign in or create an account. Choose 3–30 letters, numbers or underscores for your username and at least 8 characters for your password. Usernames are case-insensitive. No email or one-time code is required.

> **Google Sign-In setup (optional):** create a Web OAuth client ID at Google Cloud Console, add `http://localhost` and the exact web origins you use (e.g. `http://localhost:5173` and `http://localhost:5174`) as authorized JavaScript origins, and set the same client ID in `apps/api/.env` (`GOOGLE_CLIENT_ID`) and `apps/web/.env` (`VITE_GOOGLE_CLIENT_ID`). Restart both servers.

### 7. Install the Chrome Extension
**From the web app (recommended):** start the API and web dev server, then open `http://localhost:5173`. Click **Download extension** on the home page (or sign in and use **Get extension** in the menu bar, **Arcivo → Get Chrome Extension**, or **Settings → Library & Sync → Download extension**). The browser downloads `arcivo-extension.zip` immediately and opens a five-step install dialog. Unzip the download, visit `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, choose the extracted `arcivo-extension` folder (which contains `manifest.json`), pin Arcivo, and sign in with the same account as your workspace.

**From source / for development:**
1. Build: `npm run build:extension` (or `npm run package:extension` to also refresh the zip served by the web app).
2. Open `chrome://extensions`, enable **Developer mode**.
3. **Load unpacked** → select `apps/extension/dist`.
4. Reload the unpacked extension and any already-open source tabs after rebuilding.

The extension signs in with username and password or an existing email login, stores a 90-day extension token in `chrome.storage.local`, and pre-fills the active tab's URL. Users can paste/edit **any** http(s) link, preview fetched metadata (title, description, thumbnail, source, author, duration), capture the visible tab as a preview screenshot, choose a folder, up to 10 tags, an optional note and collections, and save it to the archive. The content script supplies DOM metadata fallback for the active tab. Quick save (`Alt+Shift+S`), right-click context menus (archive page, link, image link, or selection as a note), `arcivo <query>` in the address bar, and **Options** extend the popup. The API must be reachable at `http://localhost:4000` by default (change **Connection settings** in Options, or adjust `host_permissions` for deployed API URLs).

**Offline behavior:** if the API cannot be reached, saves are queued in `chrome.storage.local` (Library shows a pending badge) and retried by the background worker via `RETRY_PENDING`/a 5-minute alarm; the queue count is available from Options. Duplicate links return a clear “already archived” result instead of creating a second copy.

**Packaging:** `npm run package:extension` runs the extension build (`tsc && vite build`) and then `apps/extension/scripts/package.mjs`, which writes `apps/web/public/downloads/arcivo-extension.zip` using only Node built-ins (no system `zip` needed). Vite serves/copies it to `/downloads/arcivo-extension.zip`; the root `npm run build` runs `build:api → package:extension → build:web` so the served zip matches the built extension.

---

### Managing saved links

Open a card in Finder and choose **Edit link** to change its title, description, folder, tags or note. Press Enter or type a comma to finish a tag. **Delete** asks for confirmation and removes the link from collections. Linked notes remain available in Notes.

Set `VITE_WEB_URL` in `apps/extension/.env` to the complete workspace address (for example, `http://localhost:5174/app` when using port 5174). Rebuild and reload the extension after changing it. After a save, the popup signals matching workspace tabs to fetch new links using their own sessions. Returning to a workspace also checks for new saves.

## Tests & Verification

```bash
# API unit tests (scraper helpers + adapters)
npm test --workspace=apps/api

# API E2E tests (requires Docker PostgreSQL running)
npm run test:e2e --workspace=apps/api

# Web unit tests (reminders)
node --test apps/web/test/reminders.test.mjs

# Type-checked production builds
npm run build:api
npm run build:web
npm run build:extension

# Extension build + package into apps/web/public/downloads/arcivo-extension.zip
npm run package:extension

# Verify the packaged zip
unzip -t apps/web/public/downloads/arcivo-extension.zip
```

Current verified status:
- **API unit:** 48/48 passing (`src/app.controller.spec.ts`, `src/modules/scraper/scraper.service.spec.ts`).
- **API E2E:** 75/75 passing (`test/app.e2e-spec.ts`, `auth.e2e-spec.ts`, `resources.e2e-spec.ts`, `notes-profile.e2e-spec.ts`, `search-crud.e2e-spec.ts`), including ranked search, tag/folder/type/favorite/limit filters, search endpoint notes, tags/collections/favorites CRUD, universal metadata preview, page metadata hints, Music preview/filter/search, resource metadata refresh ownership, and DTO validation.
- **Web:** `node --test apps/web/test/reminders.test.mjs` passes (4/4); `npm run build:web` (`tsc -b && vite build`) passes and emits `dist/downloads/arcivo-extension.zip`.
- **Extension:** `npm run package:extension` passes (`tsc && vite build` + zip 14 files, manifest at zip root, `unzip -t` clean; standalone `content.js` has no imports).
- **Chrome extension v2 headless E2E:** popup sign-in, session storage, tabs/options render, background `PING → PONG`; offline save queued (`pending:1`) → `RETRY_PENDING` saved (`attempted:1, saved:1, remaining:0`), duplicate detected, badge `2` in `#E84A5F`, zero service-worker exceptions.
- **Web download/install UI headless E2E:** home `#extension` section renders; home **Download extension** downloads `arcivo-extension.zip` and opens the install dialog; Escape closes; **See install steps** opens the dialog without another download; signed-in `/app` shows **Get extension** and **Arcivo → Get Chrome Extension**, both download and open the dialog; **Settings → Library & Sync** shows the v2.0 · MV3 panel with inline steps and working **Download extension** / **Install instructions** / **Sync now**.
- **Live metadata check:** demo login and `POST /resources/preview` verified against live YouTube, Spotify, GitHub, X, Open Library, generic page and Instagram fallback URLs.
- **Earlier UI milestone:** headless Chrome verification of server search, filters, tags CRUD, collections CRUD, drag-add/remove, context-menu rename/delete, Settings → Tags, zero console errors; Save modal live preview and Music/rich metadata rendering.

---

## Deployment Notes

- **Database:** hosted PostgreSQL (Neon/Supabase); run `prisma migrate deploy` during release.
- **API:** containerized NestJS on Render/Railway; set `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_URL`, and optional integration keys.
- **Web:** Vercel/static build of `apps/web/dist`; point `VITE_API_URL` at the deployed API origin. `npm run build` (or `package:extension` before `build:web`) regenerates `apps/web/public/downloads/arcivo-extension.zip` so the download link stays current.
- **Extension:** rebuild with the production `VITE_API_URL` and update `host_permissions` in `apps/extension/manifest.json` (and `public/manifest.json`), then run `npm run package:extension`. Chrome does not allow a web page to install an extension silently; users download the zip and complete the one-time **Load unpacked** step in `chrome://extensions`. Publishing to the Chrome Web Store would remove that step in the future.

---

## Documentation

- [Sprint Plan & Status](docs/SPRINT_PLAN.md)
- Proposal: [`proposal.pdf`](proposal.pdf)

---

## License
MIT — see [LICENSE](LICENSE).


## Window overview

Swipe up with three fingers on a touchscreen, click the menu bar grid, press F3, or hold Option/Alt and scroll up. Use the arrow keys and Enter or click a preview to bring any open or minimized window forward. Swipe down, hold Option/Alt and scroll down, click the backdrop, or press Escape to return without switching.

The gesture requires the browser to receive three distinct touch points. Mac trackpads may invoke system Mission Control instead. Use the grid button when a gesture or shortcut is reserved by the operating system.

## Finder tools and FRIDAY

- Finder → **Smart collection** creates a rule set. Every selected rule must match. Start in a folder to preselect it. Change a smart collection with **Edit rules**. Ordinary collections still support drag and drop.
- Finder → **Knowledge graph** explores one node at a time. Choose a connected node or search the whole graph. Notes link through their attached save and through existing tags written as #hashtags.
- Open **FRIDAY** from the dock or Spotlight. General chat shares only your messages with Gemini. Choosing a note, save, folder or collection starts a separate summary and chat. Switch sources to revisit conversations in memory until you close the window. **New chat** resets general chat.
- Click the sparkle beside a note or save, or use **Open with FRIDAY** in a folder, collection or save's details. Single-clicking a desktop folder starts its summary. Double-click to open the folder in Finder. A folder summary can be narrowed to the saves that are also members of a collection. Chat history resets on scope change or close.
- Duplicate detection ignores campaign parameters, trailing slashes and ordinary page anchors. It keeps meaningful query parameters and hash routes. Concurrent duplicate creates return HTTP 409. Existing copies remain intact.

### Local setup

Apply the checked-in migrations and regenerate Prisma before starting an updated API. From the project root run

```sh
node_modules/.bin/prisma migrate deploy --schema apps/api/prisma/schema.prisma
npm run prisma:generate --workspace=apps/api
```

Set `GEMINI_API_KEY` in the API process environment or its working directory's ignored `.env`. When running `node apps/api/dist/main.js` from the project root, the root `.env` takes precedence over `apps/api/.env`. Set `GEMINI_MODEL` to override the default `gemini-3.5-flash-lite`. Restart the API after configuration. Never put this key in a web or extension build.

When a source is selected, FRIDAY sends its text, saved metadata and linked notes to Google Gemini, followed by the last ten chat messages (up to 16,000 characters) on subsequent requests. Single saves may include stored snapshot text. FRIDAY does not fetch the original page. Input beyond 100,000 source characters is truncated with a notice. Replies stream into the window or summary bubble. Stop interrupts a reply and Try again restarts it. Only complete replies enter conversation history. Responses are displayed in memory and never saved as notes. The server limits requests to 20 per account per minute per process.
