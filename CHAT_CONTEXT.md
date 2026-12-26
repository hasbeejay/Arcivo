# Arcivo — Full Chat Context & Handoff

> **Document purpose:** Complete context of the Arcivo build conversation from the original project objective through the final universal-link-metadata delivery, the extension v2 companion work, and the web download/install flow.  
> **Last updated:** December 26, 2026  
> **Repository:** `/Users/hasbeejay/Desktop/Semester Projects/Arcivo`  
> **Branch:** `main`

---

## 1. Project Identity

- **Project:** Arcivo — Personal Internet Archive & Digital Knowledge Management System
- **Course:** Full Stack Web Development Lab (CS-301 L) — Semester Project
- **Class:** BSCS 5A — Fall 2026
- **Team:** Haseeb Jalil (Lead), Taimur Sajid, M. Uzair, Sharuf Khan
- **Proposal reference:** `proposal.pdf` (Section 11 = Iteration / Sprint Plan)
- **Monorepo:**
  - `apps/api` — NestJS 11 + Prisma 6 + PostgreSQL 16
  - `apps/web` — React 18 + Vite 6 + Tailwind CSS + Motion
  - `apps/extension` — Chrome Extension Manifest V3
  - `docs/SPRINT_PLAN.md` — six-sprint plan + status + deferred backlog

### Branding / UI constraints (must preserve)

- Polished macOS-style desktop shell: menu bar, dock with magnification, movable/minimizable/zoomable windows, desktop icons, Finder window, Notes window, Settings window, Spotlight (`⌘K`/`⌘Space`), context menus, keyboard shortcuts.
- Palette anchored on:
  - Sage `#96B49E`
  - Cream `#FFCEAB`
  - Coral `#FF847C`
  - Raspberry `#E84A5F`
  - Ink `#2A363B`
- Reduced-motion support and persisted appearance preferences.
- Demo account: `demo@arcivo.app` / `Demo1234!`.
- Auth: email/password, refresh-token rotation, optional Google Sign-In (runtime credentials currently absent).
- Chrome extension uses the same backend and extension JWTs (90-day `POST /auth/extension-token`).

---

## 2. Original Objective (Earlier Conversation)

Match the Arcivo `/app` desktop to `proposal.pdf` and deliver:

1. Server-side search/filtering with PostgreSQL indexing.
2. Complete 24 CRUD operations across:
   - Resource
   - Folder
   - Note
   - Tag
   - Collection
   - Favorite
3. Metadata APIs and enrichment.
4. Sprint plan/docs accuracy.
5. Preserve the existing polished macOS desktop, Finder, Notes, Settings, context menus, dock, auth, extension sync, demo login, palette, reduced motion, and Chrome extension sync.

Earlier demo/build state before the universal-metadata work was committed at:

```text
7f10287 feat: server-side search, filters, indexing, tags/collections/favorites CRUD and metadata enrichment
```

That commit already included:
- Search ranking (`ts_rank_cd` + trigram similarity, `websearch_to_tsquery`), filters (`q`, `type`, `folderId`, `favorite`, `tags` AND, `anyTags` OR, `sort`, `limit`), `/search` combined resource + note search.
- Generated `tsvector` columns, GIN indexes, trigram indexes, planner B-tree indexes.
- Full CRUD/API modules for Resources, Folders, Notes, Tags, Collections (+ ordered items), Favorites.
- Finder UI filters, active filter pills, Collections sidebar, drag-to-collection, context menus.
- Settings → Tags management.
- Initial metadata layer: Open Graph via Cheerio, Open Library → Google Books, YouTube Data API key-gated, fallback.
- 47 E2E tests and 11 unit tests at that milestone.
- Earlier headless Chrome verification of search/filter/tag/collection/context-menu flows.

---

## 3. User's Core Follow-Up Requirement

The user then emphasized the main archive goal (exact prompt):

> "basicallly our arcivo will fetch metadata from any link, it might be instagram linjk, houte, anywebsite, any web thing like books, etc, and more like reels, sporify songs, or anything else, our main goal is to present it as an archive with irganised stuff, links metadata thats all that matters, forexample user is on a website and opens the extension, pastes the link and it has to fetch the metadsta and store in his archive, also when he adds the link in the archive, it hapens there too you know what i mean?"

Interpreted requirements:
- **Universal metadata fetching from any http(s) link.**
- Show and store:
  - title
  - description
  - thumbnail
  - favicon
  - site/source name
  - author/channel/artist/owner
  - media type/kind
  - duration for audio/video when available
- **Extension flow:** open popup → paste/edit any link (prefilled from active tab) → live metadata preview → choose folder/tags → save into archive.
- **Web archive flow:** adding a link in `/app` (Save modal) fetches and previews the same metadata before saving, and cards/drawer visibly present it.
- Music links (Spotify, SoundCloud, etc.) must be first-class archive items (`MUSIC` resource type / music kind).
- Metadata enrichment must be best-effort and never block saving a link.
- Turkish-style original typos were interpreted semantically: "houte" = YouTube, "sporify" = Spotify, "irganised" = organized, "metadsta" = metadata, "linjk" = link.

---

## 4. Architecture & Implementation Decisions

### 4.1 Database / Prisma

- Added `MUSIC` to `ResourceType` enum.
- Added `Resource` fields:
  - `siteName` (`site_name`)
  - `author`
  - `durationMinutes` (`duration_minutes`, nullable int)
- New migration:

```text
apps/api/prisma/migrations/20261220090000_rich_link_metadata/migration.sql
```

- Migration already applied locally with:
  ```bash
  cd apps/api
  npx prisma migrate deploy
  npx prisma generate
  ```
- Migration count is now **7**:
  1. `20261114142103_init`
  2. `20261114193419_auth_google`
  3. `20261115090000_workspace_metadata`
  4. `20261127090000_usernames`
  5. `20261219090000_search_tags_collections`
  6. `20261219090500_tag_color_default`
  7. `20261220090000_rich_link_metadata`

### 4.2 API Scraper Architecture

Files:
- `apps/api/src/modules/scraper/metadata.utils.ts`
  - shared metadata types
  - ISBN extraction
  - ISO-8601 duration + seconds → minutes conversion
  - URL resource-type inference
  - deterministic URL fallback metadata
  - merge helpers
- `apps/api/src/modules/scraper/page-parsers.ts`
  - pure parsers:
    - `parseHtmlMetadata` — Open Graph, Twitter cards, JSON-LD, title, meta description, author, favicon, relative URL resolution
    - `parseSpotifyEmbed` — parses `__NEXT_DATA__` from Spotify embed pages
    - `parseTweetEmbed` — parses X/Twitter oEmbed blockquote text/author
- `apps/api/src/modules/scraper/scraper.service.ts`
  - provider adapters and orchestration
  - re-exports parser/helper symbols for tests and consumers

Provider flow:
1. **Generic HTML page** (`OG`, `twitter:*`, JSON-LD, meta description, author, favicon) via Axios + Cheerio, 6-second timeout.
2. **YouTube**
   - oEmbed (`https://www.youtube.com/oembed?format=json&url=...`)
   - deterministic `i.ytimg.com` thumbnail fallback
   - if `YOUTUBE_API_KEY` is set, YouTube Data API v3 (`snippet,contentDetails`) adds description/duration
3. **Spotify**
   - oEmbed + embed page `__NEXT_DATA__`
   - extracts title, artists, duration, cover art; type `MUSIC`
4. **X / Twitter**
   - oEmbed at `publish.twitter.com/oembed`
   - type `THREAD`, author, text
5. **GitHub**
   - REST API `api.github.com/repos/:owner/:repo`
   - description includes language/stars metadata; author = owner; OG image thumbnail; type `CODE`
6. **SoundCloud / Vimeo / TikTok** — oEmbed (best-effort)
7. **Instagram** — embed-page best-effort + deterministic fallback (often blocked by login walls)
8. **Books**
   - Open Library Books API first when ISBN detected on `openlibrary.org`, `books.google`, `goodreads`
   - Google Books API fallback when Open Library misses; optional `GOOGLE_BOOKS_API_KEY`
9. **Deterministic fallback** — hostname/path-derived title, description, favicon, type; always succeeds.

Other scraper behavior:
- Metadata cache enabled normally; disabled under `NODE_ENV=test`.
- Under `NODE_ENV=test`, network scraping is skipped and deterministic fallback/hints are used so tests are offline/repeatable.
- `buildFallbackMetadata` maps inferred `article` to `general`, so preview fallback for a generic URL returns `resourceType: "GENERAL"` and `kind: "article"`.

### 4.3 API Endpoints / DTOs

New endpoints:
- `POST /api/v1/resources/preview` (auth required)
  - body: `{ url, pageMetadata? }`
  - returns metadata without saving:
    `url`, `title`, `description`, `resourceType`, `kind`, `thumbnailUrl`, `faviconUrl`, `siteName`, `author`, `durationMinutes`, `readingMinutes`, `source`
- `POST /api/v1/resources/:id/refresh-metadata` (auth + ownership required)
  - re-fetches metadata and updates stored fields
  - cross-account / missing resource → `404`
  - no-op returning current resource under `NODE_ENV=test`

Resource create changes:
- `POST /resources` accepts optional nested `pageMetadata`:
  ```ts
  {
    title?: string;
    description?: string;
    thumbnailUrl?: string;
    faviconUrl?: string;
    siteName?: string;
    author?: string;
  }
  ```
- `CreateResourceDto` rejects unknown fields (global `ValidationPipe` uses `whitelist: true`, `forbidNonWhitelisted: true`).
- Scraper result is preferred over hints unless scraper returns `source: "fallback"`.
- Complete hints can short-circuit network for non-rich generic providers; in test mode no network is used and hints/fallback are deterministic.
- `pageMetadata` DTO added at `apps/api/src/modules/resources/dto/page-metadata.dto.ts`.
- Preview DTO added at `apps/api/src/modules/resources/dto/preview-resource.dto.ts`.
- `ResourcesService` updates include metadata merge, preview, refresh, and rich response fields.
- `ResourcesController` exposes both new authenticated routes.

### 4.4 Web App Changes

Files:
- `apps/web/src/data/workspace.ts`
  - `ResourceKind` now includes `'music'`
  - `kindMeta.music` added (label `Music`, gradient, `Music2` icon)
  - `WorkspaceResource` gains `durationMinutes`, `siteName`, `author`
  - `guessKind` recognizes Spotify/SoundCloud/Bandcamp/Apple Music, YouTube/Vimeo/TikTok/Twitch, Instagram reels, papers, code, threads, books
  - `resourceTimeLabel(kind, readingMinutes, durationMinutes)`:
    - music → `N min listen`
    - video → `N min watch`
    - otherwise reading time
- `apps/web/src/lib/resources.ts`
  - `ApiResourceType` includes `MUSIC`
  - mapping between API types and UI kinds includes `music`
  - API resource mapper maps `siteName`, `author`, `durationMinutes`
  - `previewResource(url)` calls `POST /resources/preview`
  - `refreshResourceMetadata(id)` calls `POST /resources/:id/refresh-metadata`
- `apps/web/src/components/workspace/SaveModal.tsx`
  - debounced (420 ms) live metadata preview when valid URL typed
  - shows loading state, fetched thumbnail, favicon, title, description, site, author, kind badge, duration/time label, “Metadata found”
  - graceful error message; saving remains possible
  - copy updated from old reader-copy wording to metadata-focused wording
  - save CTA “Archive link”; footer “Link + fetched metadata stored”
- `apps/web/src/components/workspace/ResourceCard.tsx`
  - rich thumbnail cover image with error hide
  - favicon, site name, author, duration/time label
  - grid card site/favicons and list metadata updated
- `apps/web/src/components/workspace/ResourceDrawer.tsx`
  - rich thumbnail header + favicon/site/source
  - author + duration/time label
  - “Refresh metadata” button with loading/error state
  - honest empty AI summary copy
  - `onRefreshMetadata` prop
- `apps/web/src/desktop/Finder.tsx`
  - `music` added to kind order and plural labels; music filter/sidebar library view works
- `apps/web/src/desktop/types.ts`
  - `kindTitles.music = 'Music'`
- `apps/web/src/desktop/Desktop.tsx`
  - `handleRefreshMetadata` calls API, updates resource list, toast; error toast
  - passes `onRefreshMetadata` to drawer

### 4.5 Chrome Extension Changes

Files:
- `apps/extension/manifest.json`
  - content scripts on `<all_urls>`
  - API host permission `http://localhost:4000/*`
- `apps/extension/src/content/content.ts`
  - extracts OG/Twitter/JSON-LD/favicon/author metadata from active tab DOM
  - message bridge responding to `GET_DOM_METADATA`
- `apps/extension/src/lib/metadata.ts`
  - metadata type + `pickPageMetadata` filtering to only DTO-allowed fields (`title`, `description`, `thumbnailUrl`, `faviconUrl`, `siteName`, `author`)
- `apps/extension/src/lib/api.ts`
  - preview/save types and API calls
- `apps/extension/src/popup/Popup.tsx`
  - editable URL field prefilled from active tab
  - deep-link support; “Use current tab” action
  - debounced live preview via `/resources/preview`
  - sends DOM `pageMetadata` hints for active tab (and strips invalid fields)
  - top-level `title` omitted from create payload; metadata carried via `pageMetadata`
  - displays preview title, description, thumbnail, site/favicon, author, duration/kind
  - save to chosen folder with optional tags; success shows stored metadata
  - manual fallback if tab DOM extraction unavailable
- Existing auth/session/background service worker preserved.

Important validation note: extension `pageMetadata` must only contain DTO-whitelisted keys; including extras like `url` would yield `400` because of `forbidNonWhitelisted`.

---

## 5. Work Timeline & Bugs Fixed During This Session

1. Resumed from checkpoint with API/extension/web changes largely implemented but uncommitted; docs and final verification pending.
2. Rebuilt web after UI edits; fixed TypeScript error:
   - `src/desktop/types.ts` missing `music` property in `kindTitles` → added `music: 'Music'`.
3. Rebuilt extension and web successfully.
4. Reworked API scraper unit tests:
   - `vi.mock('axios')` broke internal service axios calls until pure parsers/helpers were re-exported from `scraper.service.ts`; test imports were switched to pure re-exports.
   - JSON-LD `byArtist` sometimes is an array → `firstString(node.byArtist)` now handles it.
   - GitHub description builder originally ignored metadata when description existed → now joins description + language/stars metadata bits.
5. Extended E2E tests in `search-crud.e2e-spec.ts` for:
   - preview/refresh auth requirement
   - deterministic fallback preview
   - active-tab page metadata hints
   - Spotify/Music preview
   - creating resources with `pageMetadata` (Instagram reel + Spotify track)
   - `type=music` and metadata search
   - metadata refresh ownership checks / missing ID
   - rejecting unknown nested fields and invalid URL schemes
   - Corrected fallback expectation from `ARTICLE` to `GENERAL` based on actual service behavior.
6. Ran API unit tests and E2E tests after fixes:
   - 18 unit passed
   - 54 E2E passed
7. Live verification:
   - API started on `http://localhost:4000/api/v1`
   - Web dev server started on `http://localhost:5174` (port 5173 is occupied by an unrelated project)
   - Demo login (`demo@arcivo.app` / `Demo1234!`) succeeded
   - `POST /resources/preview` verified live with:
     - YouTube → title, author, thumbnail, `VIDEO`, `source: youtube`
     - Spotify → `MUSIC`, artist, 4-minute duration, cover art, `source: spotify`
     - GitHub → `CODE`, description with language/stars, owner, OG thumbnail, `source: github`
     - Instagram reel → fallback metadata (`VIDEO`, source `fallback`) due to login-wall/embed limitations
     - X/Twitter → `THREAD`, text and author, `source: twitter`
     - Open Library (tested edition ID URL) → page scrape fallback `BOOK`
     - Example.com → `ARTICLE`, title/description/favicon from generic page parse
8. Headless Chrome verification against `http://localhost:5174/app` using a temporary account:
   - Opened Save modal via `⌘N`
   - Entered Spotify track URL
   - Observed:
     - live preview: “Never Gonna Give You Up”, “Spotify · Rick Astley”, description, “Music”, “4 min listen”, “Metadata found”, thumbnail image loaded
     - saving created resource; card showed title, `min listen`, author, site, thumbnail
     - drawer showed rich header, source, refresh button
     - clicking “Refresh metadata” triggered success toast “Metadata refreshed”
     - **zero console errors**
   - Temp account deleted from DB afterward; headless Chrome stopped.
9. Updated documentation:
   - `README.md`
     - universal metadata overview
     - rich fields / MUSIC / preview + refresh endpoints
     - migration count 7
     - scraper modules / providers table
     - extension paste-link preview flow
     - 18 unit / 54 E2E counts
     - honest limitations (Gemini, Readability, Google creds, Instagram walls, optional YouTube key)
     - verified status including live metadata check and headless UI verification
   - `docs/SPRINT_PLAN.md`
     - Sprint 3/5/6 deliverables updated for universal scraper, extension DOM hints, migration, preview/refresh, rich web UI
     - test counts updated to 18 unit / 54 E2E
     - backlog updated for Instagram best-effort, YouTube oEmbed/key-gated Data API, extension automated E2E
     - final test summary updated.
10. Final checks before committing:
    - API build passed (`nest build`)
    - Web build passed (`tsc -b && vite build`)
    - Extension build passed (`tsc && vite build`)
    - API unit 18/18 passed
    - E2E 54/54 passed
11. Git state:
    - Earlier commit `da45b80 updated backend` already contained backend + extension rich metadata changes (made before this continuation).
    - Commit `1cfdec3 feat: universal link metadata preview, music kind and archive UI` added:
      - tests + parser fixes
      - web metadata UI
      - docs updates
    - Working tree clean at completion.
12. Dev servers and headless Chrome were stopped; verification account cleaned up.

---

## 6. Current Files / Inventory

### API
- `apps/api/prisma/schema.prisma` — `MUSIC`, `site_name`, `author`, `duration_minutes`
- `apps/api/prisma/migrations/20261220090000_rich_link_metadata/migration.sql`
- `apps/api/src/modules/scraper/metadata.utils.ts`
- `apps/api/src/modules/scraper/page-parsers.ts`
- `apps/api/src/modules/scraper/scraper.service.ts`
- `apps/api/src/modules/scraper/scraper.service.spec.ts`
- `apps/api/src/modules/resources/resources.service.ts`
- `apps/api/src/modules/resources/resources.controller.ts`
- `apps/api/src/modules/resources/dto/create-resource.dto.ts`
- `apps/api/src/modules/resources/dto/page-metadata.dto.ts`
- `apps/api/src/modules/resources/dto/preview-resource.dto.ts`
- `apps/api/test/search-crud.e2e-spec.ts`

### Web
- `apps/web/src/data/workspace.ts`
- `apps/web/src/lib/resources.ts`
- `apps/web/src/components/workspace/SaveModal.tsx`
- `apps/web/src/components/workspace/ResourceCard.tsx`
- `apps/web/src/components/workspace/ResourceDrawer.tsx`
- `apps/web/src/desktop/Desktop.tsx`
- `apps/web/src/desktop/Finder.tsx`
- `apps/web/src/desktop/types.ts`

### Extension
- `apps/extension/manifest.json`
- `apps/extension/src/content/content.ts`
- `apps/extension/src/lib/api.ts`
- `apps/extension/src/lib/metadata.ts`
- `apps/extension/src/popup/Popup.tsx`
- Build output: `apps/extension/dist/`

### Docs / Context
- `README.md`
- `docs/SPRINT_PLAN.md`
- `CHAT_CONTEXT.md` (this file)

### Build outputs
- `apps/api/dist/`
- `apps/web/dist/`
- `apps/extension/dist/`

---

## 7. Test & Build Commands

```bash
# Unit tests
cd apps/api && npm test -- --reporter=dot

# E2E tests (requires Postgres container running)
cd apps/api && npm run test:e2e -- --reporter=dot

# Production builds
npm run build --workspace=apps/api
npm run build --workspace=apps/web
npm run build --workspace=apps/extension

# Apply DB migration
cd apps/api && npx prisma migrate deploy && npx prisma generate
```

PostgreSQL:
- Docker container `arcivo-postgres` on `localhost:5432`
- user `arcivo_user`
- password `arcivo_password`
- database `arcivo_db`

Dev servers (stopped after verification):
- API: `npm run start:dev` in `apps/api` → `http://localhost:4000/api/v1`
- Web: `npm run dev -- --port 5174` in `apps/web` → `http://localhost:5174` (5173 occupied by another project)

Extension:
- Build `npm run build --workspace=apps/extension`
- Load unpacked `apps/extension/dist` in `chrome://extensions`
- API must be reachable at `http://localhost:4000`

---

## 8. Final Verified Results

- **API unit tests:** 18/18 passing (2 files)
- **API E2E tests:** 54/54 passing (5 suites)
- **Builds:** API, web, extension all passing
- **Live API preview:** verified with real network requests for YouTube, Spotify, GitHub, X, Open Library, generic page, Instagram fallback
- **Headless UI:**
  - Save modal live Spotify preview verified
  - Saved card + thumbnail/author/site/`min listen` verified
  - Drawer refresh metadata toast verified
  - Zero console errors
- **Git HEAD:** `1cfdec3 feat: universal link metadata preview, music kind and archive UI` (parent `da45b80 updated backend`, earlier milestone `7f10287`)
- **Working tree:** clean after commit; temp verification account deleted; dev servers/Chrome stopped

---

## 9. Known Limitations / Deferred Items (Honest Status)

1. **Google Gemini AI summaries/tags** — not implemented. `aiSummary` remains empty; UI shows honest empty state. `GEMINI_API_KEY` reserved only.
2. **Readability reader snapshots** — not implemented. `hasSnapshot` always `false`.
3. **Google Sign-In runtime** — fully wired but requires `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID`; currently API returns `503` and web button shows setup hint.
4. **YouTube rich metadata** — works live via oEmbed + thumbnail without a key; duration/richer description need `YOUTUBE_API_KEY` (Data API v3).
5. **Instagram / login-walled social sites** — server-side scraping is best-effort and often falls back. Extension content-script DOM hints help when the active tab is already loaded; direct server-only Instagram metadata remains limited.
6. **Extension automated E2E** — popup/content build and type-check pass; API extension-token sync was verified in earlier work; no Playwright/Chrome extension automation harness yet.
7. **Lint** — `oxlint` was previously reported broken in the environment; not rerun.

---

## 10. Commit History Relevant to This Chat

```text
1cfdec3 feat: universal link metadata preview, music kind and archive UI
da45b80 updated backend
7f10287 feat: server-side search, filters, indexing, tags/collections/favorites CRUD and metadata enrichment
4bcb68b Make extension archive tags optional by default
20261114142103_init (and earlier workspace/auth/search migrations)
```

---

## 11. Current Request That Produced This File

Final user request:

> "now write a full cintext of this chat in a file and keep the file in main directory, full conetxt from start to this end"

Action taken: created `CHAT_CONTEXT.md` in the repository root with the full available conversation context, implementation details, verification results, file inventory, limitations and handoff instructions. Earlier earlier-conversation details are reconstructed from the conversation checkpoint plus the visible continuation; no additional hidden conversation content is assumed.

---

## 12. Follow-Up Work (December 26, 2026) — Extension v2 & Web Download/Install Flow

### User requests
1. Expand the Chrome extension into a full-featured Arcivo companion (Save, Library, Collections, settings, offline queue, quick save, etc.).
2. Add extension download + instructions on the main home page, the signed-in app page, and Settings, so clicking downloads the extension and attaches it to Chrome.

### What shipped

#### Extension v2.0.0 (`apps/extension`)
- **Popup shell (`src/popup/Popup.tsx`)** with header, account/sync controls, workspace refresh, “open in window”, Options button, and tabs **Save / Library / Collections**.
- **SaveTab (`src/popup/SaveTab.tsx`)**: active tab or pasted link, live metadata preview (`POST /resources/preview`), active-tab DOM hints, optional visible-tab screenshot preview (compressed data URL), folder select/create, up to 10 tags, optional note, collection picker, duplicate warning, success state with library/workspace links, offline queue feedback, reset.
- **LibraryTab (`src/popup/LibraryTab.tsx`)**: debounced server search (query, folder, type, favorites only, sort), load-more pagination, favorite toggle, resource cards, pending offline banner/retry, empty states, opens ResourceDetail.
- **ResourceDetail (`src/popup/ResourceDetail.tsx`)**: preview/favicon, favorite, open original/delete/restore confirm, edit folder/tags/note, metadata refresh, collection membership add/remove, unsaved-change tracking, notices.
- **CollectionsTab (`src/popup/CollectionsTab.tsx`)**: create/delete collections, smart-collection handling (rules-editable only in workspace), item previews with thumbnails, remove items, empty states.
- **Options page (`options.html`, `src/options/Options.tsx`)**: account/sign-out, queued-save count + retry, saving defaults (folder, default tags, auto-screenshot, notifications), connection settings (API/workspace URL with custom-origin permission request), tools (save all open tabs up to 60, retry queued saves), shortcuts reference, about.
- **Background service worker (`src/background/service-worker.ts`)**: `PING`, `ARCHIVE_SAVED` workspace sync, badge count/color (`#E84A5F`), notifications, context menus (archive page / link / image link / save selection as note), `quick-save-page` command (`Alt+Shift+S`), omnibox keyword `arcivo` (search + URL save), bulk tab save, offline pending retry via alarm, `GET_PENDING_COUNT`, `RETRY_PENDING`, `SAVE_ALL_TABS`, `clearSession` on 401/403.
- **Content script (`src/content/content.ts`)**: standalone (no imports/exports), DOM metadata extraction + selection bridge.
- **Shared modules**: `src/lib/{api,browser,config,metadata,storage,theme,types}.ts`, `src/components/TagEditor.tsx`, `src/styles.css` (shared Tailwind for popup/options/full mode), `src/ui.tsx`.
- **Manifest v2.0.0**: permissions `activeTab`, `storage`, `tabs`, `contextMenus`, `notifications`, `alarms`; host permissions `localhost:4000`/`127.0.0.1:4000`, optional `http://*/*` + `https://*/*`; module service worker `assets/background.js`; commands + omnibox + options page; icons in `public/icons/`; `manifest.json` and `public/manifest.json` identical.
- **Vite multi-entry**: popup, options, background, content; shared chunks; manifest copied from `public/`.

#### Web download & install UX (`apps/web`)
- **Downloadable package**: `apps/extension/scripts/package.mjs` (dependency-free Node zip writer) produces `apps/web/public/downloads/arcivo-extension.zip` (14 files, ~113.6 KB, `manifest.json` at root). Extension script `"package"`; root scripts `"package:extension"` and updated `"build"` (`build:api → package:extension → build:web`).
- **`src/components/ExtensionInstall.tsx`**: exports `triggerExtensionDownload`, `ExtensionInstallProvider`, `useExtensionInstall` (`downloadAndShow`, `showInstructions({ downloaded })`), and an accessible portal dialog with 5 steps (Unzip → Open `chrome://extensions` → Developer mode → Load unpacked → Sign in), copy-address button, “Download started” / fresh-download banners, security note (Chrome forbids silent installs), sticky footer with **Download again** / **Done**, Escape + backdrop close, body scroll lock, focus restore.
- **`src/Root.tsx`**: wraps router/routes in `ExtensionInstallProvider`.
- **Home page (`src/pages/WelcomePage.tsx` + `public.css`)**: nav link **Extension**; `#extension` band with **Download extension** (downloads + opens dialog), **See install steps** (dialog only), feature bullets, 3-step install card, disclaimer; responsive light/dark styles.
- **Signed-in desktop (`src/desktop/MenuBar.tsx`)**: toolbar **Get extension** button (icon + label at `lg`) and **Arcivo → Get Chrome Extension** menu item — both call `downloadAndShow()`.
- **Settings (`src/desktop/SettingsWindow.tsx`, Library & Sync)**: replaced old `Live` panel with Chrome extension panel — v2.0 · MV3 badge, description, 3 inline steps, **Download extension**, **Install instructions**, **Sync now**.

### Verification (Dec 26, 2026)
- `npm run package:extension`: extension `tsc && vite build` passed (popup 74.07 kB, options 25.05 kB, background 12.72 kB, content 7.00 kB, shared styles/metadata); zip 14 files (113.6 KB), `unzip -t` clean, manifest at root, zip manifest SHA-256 matches `apps/extension/manifest.json`; `dist/assets/content.js` standalone with no imports/exports.
- `npm run build:web`: `tsc -b && vite build` passed; `dist/downloads/arcivo-extension.zip` emitted; served zip SHA-256 matched package file; `curl /downloads/arcivo-extension.zip` → `200`, `application/zip`.
- Extension headless Chrome E2E (port 9333, profile `arcivo-chrome-ext-e2e`, extension loaded via CDP `Extensions.loadUnpacked`): popup sign-in session stored; popup tabs + Save form render; background `PING → {"status":"PONG","version":"2.0.0"}`; offline save to unreachable API queued (`pending:1`) then `RETRY_PENDING` saved (`attempted:1, saved:1, remaining:0`); duplicate returned `status:"duplicate"`; badge text `2`, color `[232,74,95]`; no SW exceptions.
- Web headless Chrome E2E (port 9334): home nav/section render; home **Download extension** downloaded `arcivo-extension.zip` and opened dialog; Escape closed; **See install steps** opened dialog without extra download; logged in as `exttester26@arcivo.app`, `/app` showed **Get extension** button, menu items include **Get Chrome Extension**, both download+open dialog; Settings → Library & Sync shows panel with steps; settings **Download extension** downloaded and opened dialog.
- `npm test --workspace=apps/api`: 48/48 passing.
- `npm run test:e2e --workspace=apps/api`: 75/75 passing (a first run had 5 transient failures; a clean rerun passed all 75).
- `node --test apps/web/test/reminders.test.mjs`: 4/4 passing.
- Note: test helper scripts (`cdp.mjs`, `test5.mjs`, `test6.mjs`, `test-web-ext.mjs`) live in the OS temp directory, not in the repo; test user `exttester26@arcivo.app` / `Password123!` exists in local DB with an extra `Offline Queue Test` save from background E2E.

### Git state at end of Dec 26 work
- Commit `29dd212 Expand extension into a full archive companion` contains the extension v2 code, `package.mjs`, extension v2 manifest/icons, web `ExtensionInstall.tsx`, `Root.tsx`, `WelcomePage.tsx`, `public.css`, `MenuBar.tsx`, `SettingsWindow.tsx`, `package.json` scripts and the generated zip.
- Subsequent uncommitted edits: popup cleanup (`SaveTab.tsx`, `LibraryTab.tsx`, `ResourceDetail.tsx`, `CollectionsTab.tsx`), sticky modal footer in `ExtensionInstall.tsx`, regenerated `arcivo-extension.zip`, and docs updates (`README.md`, `docs/SPRINT_PLAN.md`, `CHAT_CONTEXT.md`).
- **Important limitation:** Chrome does not let a website install an extension silently. The web buttons download the zip and show instructions; the user must complete the one-time **Load unpacked** step in `chrome://extensions` (or the extension would need to be published on the Chrome Web Store).

### Commands to know
```bash
npm run package:extension   # build extension + regenerate apps/web/public/downloads/arcivo-extension.zip
npm run build:extension     # tsc && vite build only
npm run build:web           # tsc -b && vite build (copies public/downloads into dist)
npm run build               # build:api → package:extension → build:web
node --test apps/web/test/reminders.test.mjs
```
