# Arasteh product requirements

## Product continuity

The deployment must preserve the existing Arasteh product rather than replace it with a static marketing page or a reduced demo. The existing React screens and Express API remain the product surface.

The public experience must include service discovery, city and category browsing, provider profiles, search, marketplace browsing, custom CMS pages and booking entry points. The authenticated experience must include customer bookings and account functions. Provider, seller and admin roles must retain their role-gated workspaces and studio/CMS tools.

## Business capabilities

The application must keep authentication, OTP/session handling, booking creation and conflict protection, provider/staff scheduling, payment initiation and settlement, loyalty, notifications, marketplace products and inquiries, inventory, accounting/ledger tools, audit logging and security controls.

The application must support multiple API instances. Shared sessions and rate limits use managed Redis. Durable state and optimistic versions use the managed MySQL-compatible database.

## Data requirements

All durable application state must live in managed database tables after the one-time legacy import. The deployment must not depend on writable container files for correctness. Audit entries remain append-only. Payments cannot regress from `paid` to `init`. Booking overlap checks must remain safe when requests arrive concurrently on different instances.

Migrations must be forward-only and checksummed. A fresh isolated database must be able to apply all committed migrations. Production and Preview use the same managed database, so destructive validation must run in an isolated test environment.

## Deployment requirements

The production container must build from the committed repository, listen on the runtime `PORT`, expose `/healthz` without authentication and serve the built SPA alongside the API. The deployment must use secure WebDev configuration for secrets and must not commit credentials.

Required production values are `DATABASE_URL`, `REDIS_URL`, `SESSION_SECRET` and an HTTPS `APP_URL`. Real SMS and payment credentials are required before enabling live OTP and gateway payments. Demo seeding must remain disabled in production unless the operator explicitly opts in.

## Acceptance checks

- `npm run lint` passes.
- `npm run build` produces both `dist` and `dist-server`.
- The managed database accepts TLS connections and all migrations apply in an isolated empty database.
- Preview responds successfully at `/healthz`, `/readyz`, `/api/v1/cities`, `/api/v1/categories`, `/manus-routes.json` and the home page.
- Booking and payment database paths use MySQL-safe SQL and do not rely on PostgreSQL-only features.
- Ordinary sync inserts, updates and deletes publish Redis change events.
- Production must use bounded multi-worker execution and CDN-compatible caching for public read traffic; a Rust load generator must measure defined workloads without creating unbounded local tasks.
- For the documented read-only one-million-virtual-user workload, the production-like four-worker topology must keep error rate below 0.1% at 500 active connections; write-heavy and one-million-simultaneous-connection capacity require separate staging tests.
- Provider owners must be able to select and upload PNG/JPG/WebP images or MP4/MOV/WebM videos directly from the provider workspace, publish them as portfolio items or 24-hour stories, preview videos in the workspace and see active stories on the public provider profile.
- Provider media uploads must be magic-byte validated, limited to 50 MB per file, stored under a safe generated filename and served with media-appropriate MIME headers; story content expires from public view after 24 hours.
- The independent in-app map must expose local street, alley and neighborhood labels from bundled vector data without runtime map-provider APIs. A salon or selected map point must produce a shareable deep link for Web Share or clipboard fallback.
- Public salon cards and profiles must show durable engagement metrics for share count, estimated reach, profile views and story watch time. Engagement events must be rate-limited and persisted through the existing store/database sync layer.
- The project has a committed `app.config.ts` logo asset and a canonical `main` checkpoint.
- The map and booking surface must be directly revisitable from `/map` or `/?view=map` without the first-visit onboarding overlay, so Preview and published users can inspect the complete interactive map immediately.
- On first entry, the customer must be asked for device location permission; when granted, the map and nearby search use the exact private device coordinates as their center. If permission is denied or unavailable, manual place search and bundled neighborhood choices remain fully usable.
- Messages, booking creation, confirmation, rejection and cancellation must reach every active customer/provider device in near real time without requiring a page refresh. Browser/device notification permission and an in-app live banner are part of the delivery path.
- OTP SMS must use a WebOTP-compatible `@origin #code` suffix when a valid HTTPS `APP_URL` exists; the client must keep OTP codes in memory only, support Persian/English digits, numeric mobile/tablet keyboards, paste and manual fallback.
- Background notifications must use an authenticated Web Push subscription flow, a public Service Worker asset and runtime-only VAPID configuration. All active subscriptions for a user receive notifications best-effort; expired 404/410 subscriptions are removed without failing the business request.
- Publication is explicit and the final public URL is reported only after publication succeeds.

## Developer Command Center

- داشبورد توسعه‌دهنده باید لاگ‌های backend و frontend را با جست‌وجو، فیلتر سطح و منبع، request ID، مسیر، status code، جزئیات و export نشان دهد.
- خطاهای هم‌ریشه باید با fingerprint، severity، category، تعداد تکرار، آخرین مشاهده، request ID و ارجاع به لاگ‌ها به‌صورت incident تجمیع شوند.
- هر incident باید دفترچهٔ رفع مشکل، تشخیص و confidence داشته باشد و از دکمهٔ «تحلیل مشکل» برای تولید راه‌حل ساختاریافته استفاده کند.
- دستیار برنامه‌نویس باید فقط از مدل داخلی سمت سرور استفاده کند؛ credential مدل هرگز در client قرار نگیرد و خروجی تحلیل به‌صورت audit ثبت شود.
- diff پیشنهادی باید قبل از هر تغییر قابل مشاهده باشد. رد یا نبود تأیید انسانی نباید هیچ فایل، main یا production را تغییر دهد.
- برای هر پیشنهاد اصلاح باید test plan شامل lint، test، build و diff check ثبت شود و وضعیت approval/rejection/rollback قابل پیگیری باشد.
- اسکن کامل برنامه باید به‌صورت nightly job متعلق به خود آراسته اجرا شود، رخدادهای جدید را در notification ادمین گزارش کند و اجرای دستی نیز در داشبورد در دسترس باشد.
