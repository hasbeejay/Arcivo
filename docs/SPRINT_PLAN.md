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
| Headless Chrome verification of search, filters, tags CRUD, collections CRUD, drag-to-add, remove item, context-menu rename/delete, clean console | Taimur Sajid | ✅ Done (search/CRUD milestone) |
| Live API metadata verification against YouTube, Spotify, GitHub, X, Open Library, generic pages and fallback links | Haseeb Jalil | ✅ Done |
| README rewrite to match the real endpoints, schema, scripts, universal metadata flow and limitations | All members | ✅ Done |
| Sprint plan document (this file) | Haseeb Jalil | ✅ Done |
| Regression checks: demo login, light/dark, compact layout, reduced motion, extension sync | All members | ✅ Verified |

**Sprint demo:** `npm test --workspace=apps/api`, `npm run test:e2e --workspace=apps/api`, `npm run build`, and a live workspace walkthrough.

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
| Extension automated E2E | Popup/content flow built and type-checked; API extension token sync verified | Add Playwright/puppeteer extension harness if required for submission. |

---

## Test & Verification Commands

```bash
# Unit tests (Vitest)
npm test --workspace=apps/api

# E2E tests (requires PostgreSQL via docker compose)
npm run test:e2e --workspace=apps/api

# Type-checked production builds
npm run build --workspace=apps/api
npm run build --workspace=apps/web
```

At the close of Sprint 6 the suite reports **18 unit tests** and **54 E2E tests** passing (54 = app/auth/resources/folders + notes/profile/folder management + search/tags/collections/favorites + universal metadata preview/refresh/hints/Music/validation assertions).
