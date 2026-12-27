# 02 — معماری

## ۱. تصمیم: Modular Monolith (قابل‌جداسازی)
یک **deployable** برای API؛ ماژول‌ها با مرز سخت. دلیل: تیم یک‌نفره، هزینه عملیاتی کم، یک دیباگ/بکاپ؛ و مسیر روشن برای استخراج میکروسرویس بعدی.

### قوانین مرز (CI آن‌ها را چک می‌کند)
1. هر ماژول schema مستقل Postgres دارد؛ **هیچ کوئری/FK بین schemaها** (فقط UUID).
2. ارتباط ماژول‌ها فقط از `public/` (سرویس‌های رابط) یا **رویداد دامنه**.
3. `dependency-cruiser` قانون‌های: عدم import از `internal/` ماژول دیگر، عدم چرخه، عدم import کنترلر ماژول دیگر.
4. هر ماژول: `domain/`, `application/`, `infrastructure/`, `api/`, `public/`, `tests/`.
5. رویدادها از `EventBus` (in-process، با Outbox برای رویدادهای مهم) عبور می‌کنند؛ بعداً به RabbitMQ منتقل می‌شوند.

## ۲. ماژول‌ها
| ماژول | مسئولیت | schema |
|---|---|---|
| identity | OTP، توکن‌ها، کاربران، نقش‌ها، احراز هویت (مدارک)، کلیدهای API | `identity` |
| catalog | دسته‌ها/انواع خدمت، سطح ریسک، قوانین مدارک | `catalog` |
| providers | پروفایل، پرسنل، خدمات، نمونه‌کار، لینک‌ها، ساعات کاری، محدوده خدمت، نمایش شماره | `provider` |
| booking | رزرو، دسترسی‌پذیری (availability)، دوره‌ها (packages)، فرم ارزیابی، یادآورها | `booking` |
| market | فروشنده، محصول، درخواست خرید | `market` |
| billing | پلن، اشتراک، پروموشن، پرداخت‌ها، فاکتورها | `billing` |
| engage | نظر، علاقه‌مندی، گزارش تخلف | `engage` |
| notification | اعلان درون‌برنامه، Web Push، پیامک، ترجیحات | `notify` |
| media | آپلود امضاشده، پردازش تصویر/ویدیو، URLها | `media` |
| search | ایندکس Meilisearch + کوئری مکانی | — (روی دیتابیس‌های دیگر) |
| ads | جایگاه، کمپین، اسلات، رویداد، آمار، پیشنهاد ویژه، گزارش | `ads` |
| cms | صفحات Puck، نسخه‌ها، تنظیمات سراسری | `cms` |
| platform | تنظیمات، شهرها، audit log، health | `platform` |

## ۳. نمای کلی
```
Browser/PWA ──► CDN/WAF (ArvanCloud) ──► Reverse proxy (Traefik/Nginx)
                                  ├─► apps/web   (Next.js SSR/ISR)  customer + provider portal
                                  ├─► apps/admin (Next.js)          separate domain, 2FA, IP allowlist optional
                                  └─► apps/api   (NestJS/Fastify)   /v1/*
apps/api ─► PostgreSQL(+PostGIS) ─► (later) read replica
         ─► Redis (cache, rate limit, BullMQ, sessions blocklist)
         ─► Meilisearch ─► MinIO(S3) ─► ClamAV
         ─► Adapters: SMS, Payment, WebPush/Najva, Neshan
Workers (same codebase, separate process): media, notifications, ads stats rollup, booking expiry, reminders
```

## ۴. جریان داده کلیدی
- **جستجو**: `GET /v1/search` → validate → فیلتر جنسیتی (از session/query) → PostGIS `ST_DWithin` + Meilisearch برای متن → ترکیب → کش Redis (کلید گردشده) → پاسخ.
- **رزرو**: ایجاد با `Idempotency-Key` → تراکنش با constraint `EXCLUDE` → رویداد `booking.created` → worker اعلان به ارائه‌دهنده (push+SMS) → تأیید/رد → رویداد → اعلان به مشتری با نوع کانال مخصوص.
- **تبلیغ**: Placement query انتخاب کمپین‌های `active` با هدف‌گیری (شهر/دسته/مخاطب) → رویداد impression در Redis → rollup به `ads.daily_stats` هر ۵ دقیقه.

## ۵. مقیاس‌پذیری (الزامات)
1. **کش لبه**: صفحات عمومی (پروفایل، محصول، دسته‌ها) ISR با `revalidate` ۶۰ ثانیه + invalidation هنگام ویرایش؛ CDN برای استاتیک/تصویر/ویدیو.
2. **stateless** بودن API/Web؛ فایل فقط در object storage.
3. Redis برای کش خواندن‌های پرتکرار، rate limit، صف.
4. PgBouncer (pool)، ایندکس‌های مکانی/زمانی، `EXPLAIN` برای کوئری‌های داغ، فقط read-replica برای خواندن‌های غیرحساس (بعداً).
5. کارهای سنگین فقط در صف (پیامک، تصویر/ویدیو، ایندکس، آمار).
6. **حفاظت**: rate limit بر اساس هزینه endpoint، timeout + circuit breaker برای سرویس‌های بیرونی، stale-while-revalidate/قفل در برابر cache stampede، feature flags برای خاموش کردن قابلیت‌های غیرضروری تحت فشار.
7. تست بار k6 قبل از لانچ (`11`).

## ۶. مسیر استخراج به میکروسرویس (فقط با اندازه‌گیری)
ترتیب محتمل: `notification` و `media` → `search` → `booking`. روش: ماژول را در همان monorepo به app جدا منتقل کن، اینترفیس `public/` را با کلاینت HTTP/RPC پیاده‌سازی کن، دیتابیس آن schema را جدا کن، ترافیک را تدریجی منتقل کن.

## ۷. ساختار مخزن
```
arasteh/
  CLAUDE.md  docs/  reference/
  apps/
    api/src/{modules/<module>/{domain,application,infrastructure,api,public,tests},common,main.ts,worker.ts}
    web/ (Next.js: app/(customer), app/(provider), app/(seller), app/api/revalidate)
    admin/ (Next.js: app/(dashboard)/{overview,verifications,catalog,pages,ads,reports,logs,settings})
  packages/
    ui/ (design system components + motion)
    shared/ (zod schemas, enums, messages/fa.ts, jalali utils)
    api-client/ (generated from OpenAPI)
    config/ (eslint, tsconfig, tailwind preset, dependency-cruiser)
  infra/ (docker-compose*.yml, traefik, nginx, grafana, backup scripts)
  db/ (migrations/*.sql, seeds/)
```

## ۸. Adapters (قراردادها)
هر سرویس بیرونی یک interface + پیاده‌سازی Fake (برای dev/test) + پیاده‌سازی واقعی:
`SmsPort` (Kavenegar و مانند آن)، `PaymentPort` (درگاه ایرانی)، `PushPort` (WebPush VAPID + Najva)، `MapsPort` (Neshan geocode/distance)، `StoragePort` (S3/MinIO)، `AvScanPort` (ClamAV). انتخاب با env.
