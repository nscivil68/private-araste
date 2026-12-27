# 09 — استقرار، CI/CD، لاگ و مانیتورینگ

## ۱. محیط‌ها
`local` (Docker Compose با Fakeها) · `staging` (VPS کوچک، داده ساختگی) · `production`. پیکربندی با env؛ `.env.example` کامل و بدون راز.

## ۲. Docker Compose (production)
سرویس‌ها: `traefik` (TLS، rate limit پایه)، `web`، `admin`، `api`، `worker` (همان image api با entry دیگر)، `postgres` (postgis)، `pgbouncer`، `redis`، `meilisearch`، `minio`، `clamav`، `glitchtip`+`glitchtip-worker`، (فاز بعد: `prometheus`, `grafana`, `loki`, `tempo/jaeger`, `otel-collector`). شبکه‌ها: `public` (فقط traefik)، `internal` (بقیه). Healthcheck و `restart: unless-stopped` برای همه؛ منابع (mem/cpu limit) تنظیم شود.

## ۳. متغیرهای محیطی (فهرست)
`NODE_ENV, APP_URL, ADMIN_URL, API_URL, DATABASE_URL, REDIS_URL, MEILI_URL, MEILI_KEY, S3_ENDPOINT, S3_ACCESS_KEY, S3_SECRET_KEY, S3_BUCKET_PUBLIC, S3_BUCKET_PRIVATE, JWT_PRIVATE_KEY, JWT_PUBLIC_KEY, JWT_KID, REFRESH_PEPPER, DATA_ENC_KEY (base64 32B), DATA_HMAC_KEY, SMS_PROVIDER, SMS_API_KEY, PAYMENT_PROVIDER, PAYMENT_MERCHANT_ID, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, NAJVA_API_KEY, NESHAN_API_KEY, NESHAN_MAP_KEY, CLAMAV_HOST, GLITCHTIP_DSN, OTEL_EXPORTER_OTLP_ENDPOINT, CDN_PURGE_TOKEN`.

## ۴. CI/CD (GitHub Actions یا GitLab CI)
1. `install` (pnpm cache) → `lint` → `typecheck` → `deps-boundaries` (dependency-cruiser) → `test:unit` → `test:integration` (services: postgres+postgis, redis) → `openapi:check` (diff قرارداد) → `build` → `security` (gitleaks, pnpm audit, semgrep, trivy) → `e2e` (Playwright روی staging/preview).
2. استقرار: build image → push registry → `docker compose pull && up -d` با **migrate قبل از استارت** (`db:migrate` جدا و idempotent) → smoke test → rollback آسان (tag قبلی).
3. مهاجرت‌ها backward-compatible (expand → migrate → contract).

## ۵. لاگ، ردیابی، خطا
- **pino JSON** با `request_id` (از هدر یا تولید جدید)، `user_id` (هش‌شده یا شناسه)، `module`، `latency_ms`. ماسک PII.
- Correlation: `request_id` در پاسخ (`X-Request-Id`) و در همه لاگ‌های worker (با job metadata).
- **خطای کد**: GlitchTip/Sentry (DSN)، source map.
- **ردیابی**: OpenTelemetry (HTTP، DB، Redis، BullMQ) ⇒ Tempo/Jaeger (فاز ۹).
- **متریک**: Prometheus (`http_request_duration`, `http_5xx`, `queue_depth`, `booking_created_total`, `otp_sent_total`, `sms_fail_total`, `cache_hit_ratio`, `ads_impressions_total`) + Grafana.
- **هشدار**: نرخ ۵xx، p95، backlog صف، شکست پیامک/درگاه، دیسک، گواهی ⇒ تلگرام/پیامک مالک.
- **صفحه لاگ ادمین (MVP)**: جستجو در لاگ‌های اخیر (جدول `platform.app_logs` محدود/یا Loki) با `request_id`.

## ۶. بکاپ و بازیابی
Postgres: `pg_dump` شبانه + WAL archiving (اختیاری)؛ MinIO: sync به storage دوم؛ رمزنگاری بکاپ؛ نگهداری ۳۰ روز؛ **تست بازیابی ماهانه** و ثبت نتیجه. RPO ≤ ۲۴h (هدف بهبود به ۱h)، RTO ≤ ۴h.

## ۷. مقیاس
گام‌ها: ۱) CDN+کش+ایندکس ۲) افزایش منابع VPS ۳) جدا کردن worker ۴) read replica ۵) سرور دوم API پشت load balancer ۶) استخراج ماژول. هر گام فقط با داده (متریک) توجیه شود.

## ۸. CDN/DNS
دامنه‌ها: `app.`, `admin.`, `api.`, `cdn.`. کش لبه: استاتیک/تصویر/ویدیو؛ bypass برای `/v1/*` مگر endpointهای عمومی با `Cache-Control` صریح. Purge هنگام انتشار صفحه CMS.

## ۹. Runbookها (فایل‌های `infra/runbooks/*.md`)
قطع پیامک ⇒ سوئیچ provider · قطع درگاه ⇒ پیام و retry · افزایش بار ⇒ فعال‌کردن feature flagهای degrade · نشت کلید ⇒ چرخش کلیدها · بازیابی DB.
