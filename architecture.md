# Arasteh architecture

## Product scope

Arasteh remains the existing full product. The public storefront, discovery, booking, authentication, customer workspace, provider workspace, seller marketplace, admin dashboard, CMS and studio tools continue to run from the React application and Express API. Payments, loyalty, audit, security settings, inventory and multi-instance synchronization remain part of the same application.

## Runtime

The site uses React 19 and Vite for the browser bundle. Express serves the API and the built SPA from the same Node.js 22 container. The listener binds to `0.0.0.0` and honors the platform `PORT` value, defaulting to `3000`. `/healthz` is unauthenticated and is used by the container health check and WebDev deployment.

The WebDev project enables the managed server, MySQL-compatible database and Redis. The filesystem is treated as ephemeral. JSON files are used only as a one-time import source or a local fallback when no database is configured.

## Data architecture

PostgreSQL schemas were flattened into MySQL-compatible table names because the managed database does not provide PostgreSQL schemas, JSONB, arrays, `RETURNING`, GiST exclusion constraints, advisory locks or `LISTEN/NOTIFY`.

| Product area | Managed table strategy |
| --- | --- |
| Identity | `identity_users`, `identity_user_security` |
| Booking | `booking_bookings` |
| Billing | `billing_payments` |
| Audit | `platform_audit_logs` with append-only triggers |
| Generic application state | `platform_documents(collection, id, data, version, seq, updated_at)` |
| Migrations | `platform_schema_migrations` |
| Future durable events | `platform_outbox` |

The application owns forward-only, checksummed migrations. Migration execution is serialized with a MySQL named lock. Database JSON values are serialized at write time and normalized at read time because `mysql2` may return JSON columns as strings or parsed objects.

Booking overlap protection uses a MySQL named resource lock, followed by an overlap query and insert inside a transaction. Payment settlement uses an atomic `init` to `paid` update. Optimistic versions protect ordinary document and typed-row sync writes.

## Multi-instance behavior

Redis provides shared refresh-session state and rate limiting. It also carries the `arasteh_changes` pub/sub channel. Each instance publishes committed ordinary sync mutations, booking writes and payment transitions. Subscribers apply remote rows in place so cached object references remain valid. A subscriber reconnect is followed by a full database hydration to reconcile missed events.

Redis is a disposable coordination layer, not the source of truth. Durable state is always stored in the managed database.

## Authentication and browser embedding

Refresh tokens are stored in an HttpOnly cookie. The cookie uses `SameSite=None; Secure` when the request arrives through the HTTPS WebDev proxy or in production, so login works inside the cross-site Preview iframe. Plain HTTP development keeps `SameSite=Lax`. The API keeps CSRF checks on cookie-authenticated refresh and logout requests.

## Deployment contract

The container build installs dependencies, builds the Vite frontend and bundles the Express entrypoint. The published deployment uses the root `Dockerfile` and an unauthenticated `/healthz` health path. Production configuration must provide `DATABASE_URL`, `REDIS_URL`, `SESSION_SECRET` and `APP_URL`. OTP and real payment settings are configured separately through secure WebDev secrets before production use.

In production, the Node entrypoint uses up to four cluster workers, selected by `WEB_CONCURRENCY` or the available CPU count. Workers share the listening port and use managed Redis/MySQL for cross-process state. Public discovery responses use bounded short-TTL memory caching and CDN-friendly `Cache-Control` headers; authenticated and write paths are not treated as publicly cacheable.

The Rust `arasteh-loadtest` crate provides bounded-worker load generation and JSON percentile output. The one-million virtual-user result and its limits are recorded in `docs/SCALE_TEST.md`; it is a capacity measurement for a defined read-only workload, not a guarantee of one million simultaneous TCP connections.

Provider portfolio and story media uses the authenticated `/provider/mine/media` raw-binary endpoint. The server validates image/video magic bytes, caps each upload at 50 MB, writes it with a generated UUID filename under the configured uploads volume and serves it through the safe `/api/v1/media/:filename` route. A portfolio document stores the media URL and kind; a story uses the same document shape with `placement: story` and an `expiresAt` 24 hours after publication. Public provider responses exclude expired stories and render images or native video players without exposing filesystem paths.

The site is intentionally configured with explicit publication rather than auto-publish. A checkpoint is pushed to the canonical `main` branch before publication.

Map cartography is bundled local vector data: the React map renders roads, named streets, alleys and neighborhoods without tile, geocoder or map-provider requests. Provider engagement is a durable state collection synchronized through the existing MySQL-compatible document layer; public profile and discovery cards expose bounded share, reach, view and watch-time counters, while the event endpoint applies IP-based rate limits.

The customer map/search view has stable map-first entry points at `/map` and `/?view=map`. These entry points initialize the existing search surface directly and suppress only the first-visit onboarding overlay; they do not replace the storefront or bypass the existing provider, booking, profile or API flows.

Location discovery requests `navigator.geolocation` on entry and keeps the precise device point only in client memory for nearby search and the private map center. Permission denial, unsupported browsers and privacy choices fall back to the bundled Tehran neighborhood index and a local manual place search; no device coordinates are persisted as public provider data.

Notifications use an authenticated `/api/v1/notifications/stream` Server-Sent Events endpoint. Each active device opens its own stream with the in-memory bearer token, receives notification snapshots and reconnects automatically. A bounded polling fallback covers older proxies or browsers, while the durable notification collection remains the source of truth and existing OS/in-app feedback is preserved.
Background delivery extends this path with `public/sw.js`, browser `PushManager.subscribe` and authenticated `/api/v1/notifications/push-subscription` registration/deletion. `pushSubscriptions` is a durable generic-sync collection keyed by user and endpoint. Server notification creation goes through one best-effort publisher that sends to every active device and removes stale 404/410 endpoints. VAPID public/private/subject values are read only from runtime environment variables; the private key is never bundled or committed. A user gesture is required for the «فعال‌سازی اعلان‌های پس‌زمینه» control.

OTP uses a single WebOTP-compatible primary text input configuration (`inputMode=numeric`, `pattern=[0-9]*`, `dir=ltr`, `autoComplete=one-time-code`) with six-box rendering and a WebOTP `AbortController` that is cancelled when the OTP step exits. SMS includes the valid `APP_URL` host suffix only when available; code values are never persisted in the URL or returned to production clients.

## Developer Command Center and maintenance assistant

The existing observability panel remains the operational surface for logs, metrics and audit. Runtime logs are grouped into durable `developerIncidents` by a SHA-256 fingerprint derived from level, module, message, route and status. Each incident stores severity, category, occurrence count, request/log references, diagnosis, confidence and a Persian runbook. `developerFixProposals` stores the human-reviewable files/diffs, rationale, test plan and approval or rollback references. `developerScanRuns` records manual and nightly scan execution.

The assistant is server-side only. `server/developerAssistant.ts` calls the WebDev built-in LLM proxy through `server/_core/llm.ts`, selects a currently available free project model from the live project catalog, requests strict structured JSON, and falls back to deterministic runbook guidance when the model is unavailable. No client code receives the built-in credential. The assistant can diagnose and propose a patch, but the approval endpoint only records explicit human approval; it does not write source files or push main. Applying a proposal is intentionally a separate sandbox/test-branch operation so lint, test, build, diff review and rollback can be completed before any repository change.

Nightly scanning is application-native rather than an external automation. A Tehran-time scheduler inspects the persisted error/warning stream, updates incident fingerprints, records a scan run and creates in-app system notifications for active administrators. Detection and consequential code changes are separate: the scan never edits production, and every approval/rejection is appended to the existing audit trail.

## Design direction

The existing Arasteh visual language is retained rather than replaced. It is a low-probability choice of **Persian service marketplace with tactile editorial commerce** (estimated probability 0.07), with **quiet clinical utility** (0.04) and **generic SaaS dashboard minimalism** (0.02) as rejected alternatives.

### Design movement

The interface combines Persian editorial commerce with tactile mobile marketplace patterns. It uses large rounded surfaces, soft green brand accents, focused pink category signals and compact operational panels.

### Core principles

- Make discovery and booking readable before adding operational detail.
- Keep customer, provider, seller and admin workspaces role-gated but visually related.
- Use direct Persian copy, clear status labels and visible next actions.
- Preserve object identity and in-place updates in live operational views.

### Color philosophy

Green communicates trust, care and successful completion. Pink marks beauty categories and promotional emphasis. Warm off-white surfaces keep dense panels legible, while dark mode uses deep green-black surfaces instead of pure black.

### Layout paradigm

The storefront follows a vertical mobile-first feed with drawer-based navigation, map/search surfaces and bottom-oriented action clusters. Workspaces use a shell with a persistent contextual rail and focused panels rather than one undifferentiated dashboard grid.

### Signature elements

The Arasteh loop mark, soft category discs and tactile cards recur across storefront and workspace surfaces. Status chips use compact Persian labels and color rather than large decorative banners.

### Interaction and animation

Interactions should feel immediate and physical. Use short opacity, scale and slide transitions for sheets, drawers and cards. Avoid animation that delays booking, checkout or data-entry actions. Respect reduced-motion preferences.

### Typography and voice

Use the existing Persian-friendly system stack and tabular numerals for prices and operational counts. Headlines are warm and specific. CTAs are action-first, such as «رزرو نوبت» and «ورود به پنل سالن». Avoid generic welcome copy.

### Brand essence

Arasteh helps people find, book and operate beauty and care services in one Persian marketplace. Its personality is **warm, practical and trustworthy**.

### Wordmark and signature color

The loop mark represents a continuous care journey from discovery to aftercare. Arasteh green, centered on `#22A958`, is the ownable signature color used for trust and successful actions.

### Developer command center visual direction

The developer dashboard extends the Arasteh language with a Figma-inspired operational shell: a deep slate hero surface for live system status, compact telemetry tiles, rounded modular KPI cards, and teal/emerald status accents. This is a visual treatment for the admin workspace only; product behavior, role-gated routes, auditability and existing data contracts remain unchanged. The dashboard should stay RTL-first, readable at dense desktop widths and collapse into the existing mobile navigation without introducing decorative imagery that competes with operational information.
