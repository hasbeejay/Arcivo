# Arcivo — Iteration / Sprint Plan

This document completes **Section 11 (Iteration / Sprint Plan)** of the Arcivo project proposal. It maps the 12-week build to six two-week iterations, lists the owner(s) from the project team, and records the implementation status of every deliverable at the end of the semester.

- **Course:** Full Stack Web Development Lab (CS-301 L) — Semester Project
- **Class:** BSCS 5A — Fall 2026
- **Team:** Haseeb Jalil (Lead), Taimur Sajid, M. Uzair, Sharuf Khan
- **Cadence:** 6 sprints × 2 weeks (Sep 7 – Nov 27, 2026), followed by final verification and documentation wrap-up in December 2026.
- **Ceremonies:** Sprint planning on day 1, mid-sprint checkpoint, and a demo + retrospective on the final day of each sprint.

---

## Sprint Calendar

| Sprint | Dates (2026) | Theme | Primary Owner(s) |
| :--- | :--- | :--- | :--- |
| **Sprint 1** | Sep 7 – Sep 18 | Foundation, data model & authentication | Haseeb Jalil, Sharuf Khan |
| **Sprint 2** | Sep 21 – Oct 2 | macOS-style desktop shell & Finder workspace | Taimur Sajid, Haseeb Jalil |
| **Sprint 3** | Oct 5 – Oct 16 | Archival pipeline, resource CRUD & Chrome extension | Haseeb Jalil, Sharuf Khan |
| **Sprint 4** | Oct 19 – Oct 30 | Notes, profile settings, personalization & desktop polish | M. Uzair, Taimur Sajid |
| **Sprint 5** | Nov 2 – Nov 13 | Search, PostgreSQL indexing, tags, collections & metadata APIs | Sharuf Khan, Haseeb Jalil, M. Uzair, Taimur Sajid |
| **Sprint 6** | Nov 16 – Nov 27 | Hardening, automated tests, browser verification & documentation | All members |
| **Wrap-up** | Dec 2026 | Final regression pass and README / sprint-plan accuracy audit | Haseeb Jalil |

---

## Sprint Details

### Sprint 1 — Foundation, Data Model & Authentication
**Dates:** Sep 7 – Sep 18, 2026  
**Goal:** A running monorepo with a PostgreSQL schema and working account sessions.

| Deliverable | Owner | Status |
| :--- | :--- | :--- |
| npm workspaces monorepo (`apps/api`, `apps/web`, `apps/extension`) and Docker PostgreSQL 16 container | Haseeb Jalil | ✅ Done |
| Prisma schema + migrations for `users`, `folders`, `resources`, `notes`, `tags`, `resource_tags` | Haseeb Jalil | ✅ Done |
| NestJS bootstrap, global `/api/v1` prefix, validation pipes, CORS | Haseeb Jalil | ✅ Done |
| Email/password auth (bcrypt), JWT access + refresh tokens, refresh rotation | Haseeb Jalil | ✅ Done |
| Protected route guard + current-user decorator used by every module | Haseeb Jalil | ✅ Done |
| Extension token endpoint (`POST /auth/extension-token`, 90-day token) | Sharuf Khan | ✅ Done |
| Google Identity Services sign-in endpoint (enabled when `GOOGLE_CLIENT_ID` is configured) | Haseeb Jalil | ✅ Implemented; runtime credentials not yet provisioned |
| React/Vite/Tailwind shell, design tokens (sage `#96B49E`, cream `#FFCEAB`, coral `#FF847C`, raspberry `#E84A5F`, ink `#2A363B`) | Taimur Sajid | ✅ Done |

**Sprint demo:** register/login with curl and the web app, inspect tables in PostgreSQL.

---

### Sprint 2 — macOS-Style Desktop Shell & Finder Workspace
**Dates:** Sep 21 – Oct 2, 2026  
**Goal:** A desktop-grade workspace that feels like a real operating system.

| Deliverable | Owner | Status |
| :--- | :--- | :--- |
| Desktop shell: menu bar, dock with magnification, window manager (focus, minimize/genie, zoom, bounds, compact breakpoint) | Taimur Sajid | ✅ Done |
| Finder window: sidebar (smart views, library kinds, folders), grid/list views, sort, cards | Taimur Sajid | ✅ Done |
| Four starter folders seeded per account (Research, University, Web Development, Inspiration) | Haseeb Jalil | ✅ Done |
| Resource card animations + staggered entry | Taimur Sajid | ✅ Done |
| Persistent desktop icons with drag-to-arrange, sort and reset commands | Taimur Sajid | ✅ Done |
| Save modal (`⌘N`) and resource detail drawer | M. Uzair, Taimur Sajid | ✅ Done |
| Demo account (`demo@arcivo.app` / `Demo1234!`) for evaluators | Haseeb Jalil | ✅ Done |

**Sprint demo:** open Finder, browse folders, drag desktop icons, open the Save modal.

---

### Sprint 3 — Archival Pipeline, Resource CRUD & Chrome Extension
**Dates:** Oct 5 – Oct 16, 2026  
**Goal:** Save pages from the web and extension, then manage them end to end.

| Deliverable | Owner | Status |
| :--- | :--- | :--- |
| Resource CRUD (`GET/POST/GET :id/PATCH/DELETE /resources`) scoped to the authenticated user | Haseeb Jalil | ✅ Done |
| URL validation, inferred resource type, default reading times, folder ownership checks | Haseeb Jalil | ✅ Done |
| Universal metadata scraper for any link: generic Open Graph/Twitter/JSON-LD HTML parsing + favicon/author extraction | Haseeb Jalil | ✅ Done |
| Platform adapters: YouTube oEmbed (+ key-gated Data API), Spotify embed, X/Twitter oEmbed, GitHub API, SoundCloud/Vimeo/TikTok oEmbed, Instagram best-effort fallback; Open Library + Google Books | Haseeb Jalil | ✅ Done |
| Folders CRUD (`GET/POST/PATCH/DELETE /folders`) with rename/delete context menus and drag-to-folder | Taimur Sajid, Haseeb Jalil | ✅ Done |
| Chrome extension (Manifest V3): popup login, session storage, editable link paste/current-tab flow, live metadata preview, active-tab DOM metadata hints, save into folder + optional tags, sign out | Sharuf Khan | ✅ Done |
| Extension background service worker + content script bridge | Sharuf Khan | ✅ Done |
| Favorites toggle + Liked smart view | Taimur Sajid | ✅ Done |

**Sprint demo:** save an article, a YouTube link and an ISBN URL; archive the active tab from Chrome and see it in Finder.

---

### Sprint 4 — Notes, Profile Settings, Personalization & Desktop Polish
**Dates:** Oct 19 – Oct 30, 2026  
**Goal:** Complete the knowledge-management loop and make the desktop personal.

| Deliverable | Owner | Status |
| :--- | :--- | :--- |
| Resource-linked notes in resource create/update | M. Uzair | ✅ Done |
| Standalone Notes app (`GET/POST/PATCH/DELETE /notes`) with markdown editor + preview | M. Uzair | ✅ Done |
| Notes smart view in Finder + standalone Notes window in dock | Taimur Sajid, M. Uzair | ✅ Done |
| Profile settings: display name, username, avatar URL/upload, password change | Haseeb Jalil, Taimur Sajid | ✅ Done |
| Appearance customization: light/dark theme, accent presets, wallpapers, custom wallpaper upload | Taimur Sajid | ✅ Done |
| Reduced-motion support and persisted appearance preferences | Taimur Sajid | ✅ Done |
| Context menus for desktop, folders, collections; account dropdown with Log Out | Taimur Sajid | ✅ Done |
| E2E coverage for notes, profile and folder operations | Haseeb Jalil | ✅ Done |

**Sprint demo:** write a standalone note, attach a note to a save, change profile/avatar and switch wallpapers/themes.

---

### Sprint 5 — Search, Indexing, Taxonomy & Metadata APIs
**Dates:** Nov 2 – Nov 13, 2026  
**Goal:** Find anything instantly and organize saves with real taxonomy CRUD.

| Deliverable | Owner | Status |
| :--- | :--- | :--- |
| Migration `20261219090000_search_tags_collections`: generated `tsvector` columns on `resources` and `notes` | Haseeb Jalil | ✅ Done |
| GIN full-text indexes + `pg_trgm` GIN trigram indexes + planner B-tree indexes for filters | Haseeb Jalil | ✅ Done |
| Ranked search (`ts_rank_cd` + `similarity`, `websearch_to_tsquery`) with ILIKE fallback across title/description/URL/tags/notes/folder | Sharuf Khan, Haseeb Jalil | ✅ Done |
| `GET /resources` query filters: `q`, `type`, `folderId`, `favorite`, `tags` (AND), `anyTags` (OR), `limit`, `sort` incl. `relevance` | Haseeb Jalil | ✅ Done |
| `GET /search` returning ranked resources **and** note hits with excerpts | Sharuf Khan | ✅ Done |
| Tags CRUD module (`GET/POST/PATCH/DELETE /tags`) with lowercase normalization, color, counts, 409 conflicts, ownership isolation | M. Uzair, Haseeb Jalil | ✅ Done |
| Collections CRUD (`GET/POST/GET :id/PATCH/DELETE /collections`) + ordered item add/remove endpoints | Haseeb Jalil | ✅ Done |
| Favorites module (`GET /favorites`, `POST /favorites/:resourceId`, `DELETE /favorites/:resourceId`) | Haseeb Jalil | ✅ Done |
| Finder UI: debounced server search + relevance sort, filter popover (type, tags, folder, Liked only), active filter pills, Collections sidebar, drag-to-collection, remove from collection | Taimur Sajid | ✅ Done |
| Settings → Tags tab: create, rename, recolor, delete tags | M. Uzair, Taimur Sajid | ✅ Done |
| Metadata APIs wired into `ResourcesService` (universal multi-provider scraper, hints merge, deterministic fallback) | Haseeb Jalil | ✅ Done |
| Migration `20261220090000_rich_link_metadata`: `MUSIC` resource type + `site_name`, `author`, `duration_minutes` columns | Haseeb Jalil | ✅ Done |
| Pre-save metadata preview (`POST /resources/preview`) and metadata refresh (`POST /resources/:id/refresh-metadata`) endpoints | Haseeb Jalil | ✅ Done |
| Web Save modal live metadata preview + Music kind filter/labels + card/drawer thumbnail, favicon, site, author, duration and refresh action | Taimur Sajid, M. Uzair | ✅ Done |
| Tag color default aligned to sage `#96B49E` (`20261219090500_tag_color_default`) | Haseeb Jalil | ✅ Done |

**Sprint demo:** search with fuzzy terms, combine type + tag + Liked filters, create a collection, drag a save into it, rename a tag.

---

### Sprint 6 — Hardening, Automated Tests, Browser Verification & Documentation
**Dates:** Nov 16 – Nov 27, 2026 (final wrap-up Dec 2026)  
**Goal:** Confidence in every requirement and documentation that matches the code.

| Deliverable | Owner | Status |
| :--- | :--- | :--- |
| API unit tests for metadata helpers, OG/JSON-LD/Spotify/X parsers, YouTube (oEmbed + keyed Data API), Spotify, GitHub, X, Open Library → Google Books fallback and URL fallback | Haseeb Jalil | ✅ 18 unit tests passing |
| API E2E suites: app, auth, resources/folders, notes/profile, and `search-crud.e2e-spec.ts` (incl. preview/refresh, metadata hints, Music, validation, ownership) | Haseeb Jalil, Sharuf Khan | ✅ 54 E2E tests passing |
| Web production build (`tsc -b && vite build`), API build (`nest build`) and extension build (`tsc && vite build`) | Taimur Sajid, Haseeb Jalil, Sharuf Khan | ✅ Passing |
| Extension package script (`npm run package:extension` → dependency-free zip at `apps/web/public/downloads/arcivo-extension.zip`, manifest at root), wired into root `npm run build` (`build:api → package:extension → build:web`) | Haseeb Jalil, Sharuf Khan | ✅ Done |
| Extension v2 companion: popup **Save / Library / Collections** tabs, full **Options** page, live search/filters, favorites, resource detail editing, metadata refresh, collections (incl. smart collections), screenshot preview, tag editor, context menus, `Alt+Shift+S` quick save, `arcivo` omnibox, badge/notifications, offline queue + background retry, workspace sync, icons v2.0.0 | Sharuf Khan, Haseeb Jalil | ✅ Done |
| Web extension download & install UX: shared `ExtensionInstallProvider` / dialog (5-step instructions, copy `chrome://extensions`, Download again, Escape/backdrop close), home page `#extension` band, signed-in menu bar **Get extension** + **Arcivo → Get Chrome Extension**, **Settings → Library & Sync** panel with inline steps and buttons | Haseeb Jalil, Taimur Sajid | ✅ Done |
| Headless Chrome verification of extension v2 (popup sign-in, tabs/options, background `PING`, offline queue/retry, duplicate, badge) and web download/install flows (home, `/app`, Settings) | Haseeb Jalil | ✅ Done |
| Web reminders unit tests (`node --test apps/web/test/reminders.test.mjs`) | Taimur Sajid | ✅ 4/4 passing |
| Headless Chrome verification of search, filters, tags CRUD, collections CRUD, drag-to-add, remove item, context-menu rename/delete, clean console | Taimur Sajid | ✅ Done (search/CRUD milestone) |
| Live API metadata verification against YouTube, Spotify, GitHub, X, Open Library, generic pages and fallback links | Haseeb Jalil | ✅ Done |
| README rewrite to match the real endpoints, schema, scripts, universal metadata flow and limitations | All members | ✅ Done |
| Sprint plan document (this file) | Haseeb Jalil | ✅ Done |
| Regression checks: demo login, light/dark, compact layout, reduced motion, extension sync | All members | ✅ Verified |

**Sprint demo:** `npm test --workspace=apps/api`, `npm run test:e2e --workspace=apps/api`, `npm run build`, and a live workspace walkthrough.

---

### Post-Sprint Extension v2 & Download Experience (Dec 2026)
**Goal:** Make the Chrome companion a complete Arcivo surface and give every user an obvious way to install it.

| Deliverable | Owner | Status |
| :--- | :--- | :--- |
| Extension v2.0.0 MV3 manifest: shared popup/options styles, standalone content script, module service worker, icons, `Alt+Shift+S` quick save command, `arcivo` omnibox keyword, optional `http(s)` host permissions for custom APIs | Sharuf Khan, Haseeb Jalil | ✅ Done |
| Popup **Save** tab: active tab / pasted link, live metadata preview, DOM hints, screenshot preview, folder create/select, up to 10 tags, optional note, collection picker, offline queue feedback, duplicate warning | Sharuf Khan | ✅ Done |
| Popup **Library** tab: server search (query, folder, type, favorites, sort), infinite "load more", favorite toggle, resource detail drawer/editor (folder, tags, note, collections, refresh metadata, delete), pending offline count + retry | Sharuf Khan | ✅ Done |
| Popup **Collections** tab: collection list/create/delete, smart-collection badge, item previews, remove items | Sharuf Khan | ✅ Done |
| **Options** page (`options.html`, opens in a tab): account/sign-out, queued save count, saving defaults (folder, tags, auto-screenshot, notifications), connection settings (API + workspace URL, permission request), tools (save all open tabs, retry queued saves), shortcuts reference, about | Sharuf Khan | ✅ Done |
| Background service worker in `src/background/service-worker.ts`: `ARCHIVE_SAVED` workspace sync, badge count/color, notifications, context menus (page/link/image/selection note), quick save command, omnibox search/URL save, pending retries via alarm, `PING`/`GET_PENDING_COUNT`/`RETRY_PENDING`/`SAVE_ALL_TABS` messages | Sharuf Khan, Haseeb Jalil | ✅ Done |
| Web `ExtensionInstall` provider + accessible dialog: triggers `arcivo-extension.zip` download and opens install instructions; `showInstructions` opens without re-downloading; sticky footer with **Download again** / **Done**; copy `chrome://extensions`; Escape, backdrop and focus restore | Haseeb Jalil | ✅ Done |
| Entry points: home page nav **Extension** + `#extension` band with direct download / **See install steps** / inline 3-step card; signed-in `MenuBar` toolbar **Get extension** button and **Arcivo → Get Chrome Extension** menu item; **Settings → Library & Sync** Chrome extension panel with v2.0 · MV3 badge, inline steps, **Download extension**, **Install instructions**, **Sync now** | Haseeb Jalil, Taimur Sajid | ✅ Done |
| Packaging: `apps/extension/scripts/package.mjs` (Node built-ins deflate/CRC32, UTF-8 names, skips `.DS_Store`, stores incompressible files) + root `package:extension` and updated `build` order | Haseeb Jalil | ✅ Done |
| Verification: extension build + zip integrity (`unzip -t`, 14 files, manifest at root, ~113.7 KB); headless Chrome extension E2E (login, `PING`, offline queue → retry, duplicate, badge color `#E84A5F`); headless web E2E (home, `/app`, Settings, modal Escape/backdrop, no extra download from steps); `npm run build:web` | Haseeb Jalil, Sharuf Khan | ✅ Passing |

**Note on Chrome security:** a website cannot silently install a Chrome extension. The implemented flow downloads the zip immediately and explains the one-time `chrome://extensions` → **Developer mode** → **Load unpacked** step; the extension then signs in and syncs with the same account.

---

## Backlog / Deferred Items

These items appeared in the original proposal but are intentionally **not** claimed as complete. They are candidates for the next iteration:

| Item | Current state | Reason / next step |
| :--- | :--- | :--- |
| Google Gemini AI summaries + suggested tags | Not implemented (`aiSummary` column and 3-bullet UI exist; API returns empty) | Add an AI module with `GEMINI_API_KEY`; keep graceful empty state when key is absent. |
| Readability reader snapshots | Not implemented (`contentSnapshot` field exists; `hasSnapshot` is always `false`) | Add `@mozilla/readability` + `jsdom` capture pipeline on resource create. |
| Instagram / login-walled social metadata | Best-effort embed scrape + deterministic URL fallback; often no thumbnail/author due to login walls | Use the extension's active-tab DOM hints, or add a provider API/proxy if richer Instagram metadata is required. |
| YouTube Data API v3 rich metadata (duration/description) | oEmbed + thumbnail live without a key; Data API is key-gated by `YOUTUBE_API_KEY` | Add `YOUTUBE_API_KEY` to `apps/api/.env` to enable duration/description fetch. |
| Google Sign-In live | Implemented; returns 503 until configured | Create OAuth Web client ID and set `GOOGLE_CLIENT_ID` (API) and `VITE_GOOGLE_CLIENT_ID` (web). |
| Extension automated E2E | Extension v2 popup/background/content/options built and type-checked; background offline queue/retry, duplicate handling, badge and popup sign-in verified with headless Chrome CDP scripts; web download/install flow verified end to end | Add a committed Playwright/Chrome extension harness if required for submission (current scripts live in temp, not in the repo). |
| Chrome Web Store distribution | Download zip + one-time **Load unpacked** instructions implemented | Publish the built extension to the Chrome Web Store if a one-click install without Developer mode is desired; Chrome forbids silent website-initiated installs. |

---

## Test & Verification Commands

```bash
# API unit tests (Vitest)
npm test --workspace=apps/api

# API E2E tests (requires PostgreSQL via docker compose)
npm run test:e2e --workspace=apps/api

# Web reminder unit tests
node --test apps/web/test/reminders.test.mjs

# Type-checked production builds
npm run build:api
npm run build:web
npm run build:extension

# Extension build + regenerate the downloadable zip
npm run package:extension

# Root build (api → package extension zip → web)
npm run build
```

At the close of Sprint 6 the API suite reports **48 unit tests** and **75 E2E tests** passing; the web reminders suite reports **4/4**; `npm run package:extension` produces a valid 14-file zip (`unzip -t` clean) with `manifest.json` at the root, and all three production builds plus the web download/install and extension background flows were verified in headless Chrome.
