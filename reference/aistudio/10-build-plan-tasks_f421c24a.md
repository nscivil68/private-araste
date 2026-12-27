# 10 — نقشه ساخت: فازها، تسک‌ها، معیار پذیرش و پرامپت

قاعده: هر فاز **قابل‌اجرا و قابل‌نمایش** است. پایان هر فاز: تست‌ها سبز، مستندات به‌روز، دمو توضیح داده شود. زمان‌ها تخمینی برای یک نفر + هوش مصنوعی هستند و به ساعات کاری شما بستگی دارند.

## Phase 0 — پایه پروژه (۱–۲ هفته)
**تسک‌ها:** ساخت monorepo (pnpm/Turborepo)، پیکربندی eslint/prettier/tsconfig، `apps/api` NestJS+Fastify با health و OpenAPI، `apps/web` و `apps/admin` Next.js با RTL + Tailwind + فونت وزیرمتن، `packages/ui` (tokens + چند کامپوننت)، `packages/shared` (messages/fa، zod، enums)، docker-compose local (postgres+postgis, redis, meili, minio, clamav)، Drizzle + migrator + seed، dependency-cruiser قوانین ماژول، CI پایه، logger با `request_id`، GlitchTip DSN، Fake adapters.
**پذیرش:** `pnpm dev` همه را بالا می‌آورد؛ `GET /v1/health` سبز؛ CI سبز؛ مرز ماژول با تست منفی (import غیرمجاز fail می‌شود).
**پرامپت:** «`CLAUDE.md` و `docs/02` و `docs/09` را بخوان. Phase 0 را اجرا کن. اول ساختار پوشه‌ها و لیست فایل‌ها را بده، سپس بساز. در پایان دستور اجرا و تست را بنویس.»

## Phase 1 — هویت و دسترسی (۱–۲ هفته)
ماژول identity: OTP (Fake SMS)، session/refresh چرخشی، JWT، نقش‌ها، Guardهای سراسری (`@Public/@Roles`)، rate limit (Redis)، CASL، audit log، ۲FA ادمین، API clients. UI: `/login` (OTP) با انیمیشن، ثبت نام، پروفایل من.
**پذیرش:** تست‌های امنیتی OTP/refresh reuse؛ endpoint بدون decorator ⇒ استارت fail؛ تست BOLA پایه.
**پرامپت:** «`docs/03` (identity,platform) و `docs/04` (Auth) و `docs/05` را بخوان. Phase 1 را بساز: migration، ماژول، تست، UI ورود.»

## Phase 2 — کاتالوگ، پروفایل ارائه‌دهنده، احراز هویت و رسانه (۲–۳ هفته)
catalog (service_types با ریسک/مخاطب/مدارک)، media (presign، ClamAV، پردازش تصویر/ویدیو)، providers (ایجاد/ویرایش پروفایل، لینک‌ها، social_posts، خدمات با audience/delivery_mode، نمونه‌کار، پرسنل، ساعات کاری)، verification (ویزارد مدارک موبایلی + صف ادمین + تأیید/رد + audit + لینک امضاشده). UI پنل ارائه‌دهنده و صف ادمین.
**پذیرش:** ارائه‌دهنده بدون تأیید public نمی‌شود؛ مدارک فقط با لینک ۵دقیقه‌ای و ثبت audit؛ سطح ۳ بدون مدرک لازم خدمت منتشر نمی‌کند.

## Phase 3 — کشف، نقشه و مکان (۲ هفته)
search (Meilisearch + PostGIS)، فیلتر مخاطب سمت سرور، `ST_DWithin`، service-area (شعاع/چندضلعی)، `/covers`، هزینه سفر، کش Redis، SEO SSR/ISR پروفایل. UI: خانه، جستجو لیست+نقشه، شعاع، «می‌آیند به محل من»، کنترل ترسیم محدوده در پنل ارائه‌دهنده.
**پذیرش:** ماتریس تست جنسیت×خدمت×endpoint سبز؛ p95 جستجو < 300ms روی ۱۰k داده seed؛ مرد هرگز خدمت صرفاً بانوان نمی‌بیند (حتی با URL مستقیم).

## Phase 4 — رزرو و اعلان (۲ هفته)
booking (availability، ایجاد idempotent با constraint، state machine، expiry worker، لغو/تغییر)، notification (in-app، WebPush VAPID، SMS، تجربه صدا/لرزش/نور هنگام باز بودن اپ، ترجیحات)، UI: رزرو، نوبت‌ها، درخواست‌ها، HeadsUp.
**پذیرش:** رزرو همزمان دو کاربر ⇒ یکی ۴۰۹؛ هر رویداد اعلان درست و SMS پشتیبان؛ تست‌های e2e جریان رزرو.

## Phase 5 — نظرات، علاقه‌مندی، نمایش شماره، لینک‌ها (۱ هفته)
reviews، favorites، reports، `contact` با سهمیه و `contact_views`، پروفایل غنی (لینک‌ها، گرید پست‌ها، ویدیو)، پروفایل مشتری.
**پذیرش:** شماره هیچ‌جا در لیست/SSR نیست؛ سهمیه کار می‌کند.

## Phase 6 — اشتراک، پروموشن، پرداخت (۱–۲ هفته)
billing: plans، subscription trial/promo، `PaymentPort` (Fake + یک درگاه واقعی)، callback idempotent، کرون انقضا، محدودیت‌های پلن. UI: صفحه اشتراک ارائه‌دهنده + تنظیم `promo_end_date` در ادمین.

## Phase 7 — پنل ادمین کامل + CMS (۲–۳ هفته)
Overview، کاتالوگ خدمات (CRUD)، مدیریت کاربران/ارائه‌دهندگان، گزارش‌ها/تخلفات، لاگ و سلامت، audit viewer، **Puck** با بلوک‌ها، نسخه/انتشار/بازگشت/زمان‌بندی، تنظیمات تم، ISR revalidate.
**پذیرش:** ادمین صفحه اول را بدون کد بازچینی و منتشر می‌کند؛ انتشار → وب در ≤ ۶۰ثانیه.

## Phase 8 — تبلیغات و درآمد (۲–۳ هفته)
ads: placements (قیمت/ظرفیت)، تقویم اشغال، کمپین (ساخت/تأیید/رد/توقف) با بررسی انطباق، slot_bookings، فاکتور، Offer builder، حل جایگاه در `/home` و `/search`، رویداد impression/click، rollup worker، **گزارش ارائه‌دهنده** (KPI، قیف، heatmap، CSV/PDF)، انتساب ۷روزه.
**پذیرش:** فروش بیش از ظرفیت غیرممکن؛ کمپین سطح ۳ با واژه ممنوع ثبت نمی‌شود؛ برچسب «تبلیغ»؛ گزارش با داده seed درست.

## Phase 9 — فروشگاه محصولات (۲ هفته)
market: فروشنده، محصول، گالری، وضعیت‌ها، moderation، inquiries، لیست ممنوعه، UI فروشنده و خریدار، شماره فروشنده با قانون نمایش.

## Phase 10 — سخت‌سازی، کارایی، لانچ (۲ هفته)
تست بار k6، تنظیم کش/ایندکس، CSP/هدرها، pentest سبک (چک‌لیست OWASP)، بکاپ و تست بازیابی، Prometheus/Grafana/هشدار، لیست لانچ (اینماد، قوانین، SEO، sitemap، آنالیتیکس بدون PII)، بتا محدود.
**اختیاری بعد:** پوسته بومی (Capacitor) برای صدای اعلان سفارشی، API شرکا و اسنپ، ادغام اینستاگرام، پرداخت آنلاین، چت.

## الگوی پرامپت برای هر تسک
```
Context: Phase <N>, module <name>. Read docs/<files>.
Goal: <one sentence>.
Deliver: migration, domain+application code, API (zod DTO strict, @Roles, ownership in query), tests (unit+integration+BOLA), OpenAPI regen, UI (mobile-first, motion per docs/06), docs update.
Constraints: respect module boundaries; no secrets; Persian copy in messages/fa.ts.
Finish with: how to run, tests run, what's next.
```

## چک‌لیست قبل از لانچ
[ ] مدارک سطح ۳ فقط پس از تأیید دستی [ ] وکیل: قوانین، حریم خصوصی، تبلیغات [ ] اینماد [ ] بکاپ+بازیابی تست‌شده [ ] هشدارها [ ] تست بار [ ] OTP/پیامک پایدار با fallback [ ] CDN/WAF [ ] ۲FA ادمین [ ] پروموشن ۶ماهه تنظیم [ ] صفحات ثابت [ ] seed شهرها و دسته‌ها.
