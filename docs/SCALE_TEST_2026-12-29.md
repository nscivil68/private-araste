# گزارش تست ظرفیت ایزوله آراسته — ۲۰۲۶-۱۲-۲۹

## خلاصهٔ اجرایی

تست روی checkout همان commit `dcc0feefd4bfc172f29ce99b4b3f8e6779749417` انجام شد. یک محیط جدا روی پورت `3100` با `DATA_DIR=/tmp/arasteh-isolated/.data-loadtest` و seed آزمایشی بالا آمد و هیچ `DATABASE_URL` یا `REDIS_URL` مشترکی به آن داده نشد؛ بنابراین تست به دیتابیس و کاربران واقعی دسترسی نداشت.

نتیجهٔ اصلی: برنامه در workload عمومی و read-only کاملاً قفل نکرد، اما در مقیاس یک‌میلیون virtual user با ۵۰۰ اتصال فعال، معیار پذیرش خطای کمتر از `0.1%` را رد کرد. نتیجهٔ واقعی این اجرا `1.265%` خطا و `10,940` timeout بود. بنابراین فعلاً نمی‌توان گفت آراسته در برابر ورود همزمان یک‌میلیون کاربر بدون مشکل است.

این آزمایش یک‌میلیون اتصال TCP همزمان نبود. ابزار Rust در این اجرا حداکثر ۵۰۰ درخواست فعال داشت و برای هر virtual user یک درخواست به endpoint ارسال کرد. برای ادعای یک‌میلیون اتصال واقعی، چند load generator، load balancer و محیط staging با منابع و file descriptorهای مستقل لازم است.

## محیط و ایمنی تست

- کد: commit `dcc0feefd4bfc172f29ce99b4b3f8e6779749417`
- اجرای برنامه: Node/Vite در `NODE_ENV=development`، پورت `3100`
- ذخیره‌سازی: file-store موقت در `/tmp/arasteh-isolated/.data-loadtest`
- دیتابیس مشترک: متصل نشد
- Redis مشترک: متصل نشد
- endpoint سلامت: `GET /healthz` با HTTP `200`
- endpointهای smoke: `/api/v1/cities` و `/api/v1/categories` با HTTP `200`
- generator: `rust/target/release/arasteh-loadtest`
- timeout همهٔ تست‌های بار: `10s`
- برنامهٔ اصلی و شاخهٔ Git آن در طول تست تغییر نکردند.

## نتایج baseline

| مسیر | کاربران مجازی | concurrency واقعی | درخواست | موفق | خطا | timeout | نرخ خطا | RPS | p50 | p95 | p99 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `/api/v1/cities` | 10,000 | 100 | 10,000 | 10,000 | 0 | 0 | 0% | 2,408.63 | 33.52ms | 37.44ms | 54.79ms |
| `/api/v1/cities` | 10,000 | 500 | 10,000 | 10,000 | 0 | 0 | 0% | 2,780.38 | 83.50ms | 93.23ms | 3,478.29ms |
| `/api/v1/cities` | 10,000 | 1,000 | 10,000 | 10,000 | 0 | 0 | 0% | 2,293.75 | 173.69ms | 3,059.61ms | 3,771.25ms |
| `/api/v1/cities` | 10,000 | 5,000 | 10,000 | 10,000 | 0 | 0 | 0% | 1,048.54 | 1,507.88ms | 3,640.39ms | 4,104.02ms |

نکته: صفر بودن خطا در baselineهای کوچک به معنی سالم‌بودن tail latency نیست؛ از concurrency ۵۰۰ به بالا p99 جهش شدید دارد.

## تست یک‌میلیون virtual user

سناریو:

```bash
./rust/target/release/arasteh-loadtest \
  --base-url http://127.0.0.1:3100 \
  --path /api/v1/cities \
  --users 1000000 \
  --concurrency 500 \
  --timeout-ms 10000 \
  --duration-secs 900
```

خروجی:

| شاخص | نتیجه |
|---|---:|
| virtual user درخواست‌شده | 1,000,000 |
| درخواست اجراشده | 1,000,000 |
| concurrency واقعی | 500 |
| پاسخ موفق | 987,350 |
| خطا | 12,650 |
| timeout | 10,940 |
| نرخ خطا | **1.265%** |
| throughput | 2,674.32 RPS |
| p50 | 41.23ms |
| p95 | 138.31ms |
| p99 | **10,000.44ms** |
| پاسخ 2xx | 987,350 |
| پاسخ 4xx | 0 |
| پاسخ 5xx | 0 |

کد خروجی generator برابر `2` بود، چون خطا/timeout وجود داشت. این شکست، شکست ظرفیت در این workload است؛ نه crash کامل برنامه.

پس از تحویل خروجی تست، سرویس موقت ایزوله با exit code `137` متوقف شد. این توقف بعد از تکمیل یک‌میلیون درخواست رخ داد و در آمار درخواست‌ها محاسبه نشده است؛ علت دقیق (فشار حافظه یا خاتمهٔ اجباری محیط اجرا) از این داده به‌تنهایی قطعی نیست، اما یک علامت فشار منابع است و باید در staging پایدار با پایش OOM/cgroup دوباره بررسی شود.

## نتیجه پس از اصلاح عملکرد

برای تفکیک مشکل کد از محدودیت development، پاسخ‌های عمومی catalog به‌صورت JSON ازپیش‌serializeشده cache شدند و telemetry موفقیت‌های پرتکرار catalog با نمونه‌برداری bounded اجرا می‌شود؛ خطاها و عملیات نوشتنی همچنان کامل ثبت می‌شوند. سپس build production با `NODE_ENV=production`، چهار worker (`WEB_CONCURRENCY=4`)، file-store موقت و بدون `DATABASE_URL` یا `REDIS_URL` واقعی روی پورت `3101` اجرا شد.

| سناریو | درخواست | concurrency | موفق | خطا | timeout | نرخ خطا | RPS | p50 | p95 | p99 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `/api/v1/cities` production-like | 1,000,000 | 500 | 1,000,000 | 0 | 0 | **0%** | **11,671.38** | 40.07ms | 65.25ms | **95.09ms** |
| `/api/v1/categories` production-like | 100,000 | 1,000 | 100,000 | 0 | 0 | **0%** | 11,043.88 | 76.32ms | 93.56ms | 154.44ms |
| `/api/v1/cities` production-like | 10,000 | 10,000 | 10,000 | 0 | 0 | **0%** | 5,786.94 | 647.00ms | 842.23ms | 875.09ms |

در baseline چهارworker، throughput در concurrency=500 از `2,780.38` به `7,739.80 RPS` رسید و p99 از `3,478.29ms` به `1,183.13ms` کاهش یافت. این نتیجه معیار خطای کمتر از `0.1%` را برای همین workload read-only پاس می‌کند؛ اما همچنان معادل یک‌میلیون اتصال TCP همزمان یا ظرفیت مسیرهای write نیست.

## تست مسیر دیگر و فشار اتصال

| مسیر | کاربران مجازی | concurrency | موفق | خطا | timeout | نرخ خطا | RPS | p50 | p95 | p99 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `/api/v1/categories` | 100,000 | 1,000 | 98,454 | 1,546 | 1,495 | 1.546% | 2,284.50 | 215.53ms | 433.88ms | 10,000.89ms |
| `/api/v1/cities` | 10,000 | 10,000 | 9,009 | 991 | 991 | 9.910% | 940.61 | 1,532.96ms | 10,001.23ms | 10,001.91ms |

## منابع و گلوگاه‌های مشاهده‌شده

- در لحظهٔ فشار، process مربوط به Node ایزوله حدود `90.8% CPU` و `541,220 KB RSS` نشان داد؛ این یک snapshot از process اصلی است، نه پروفایل کامل چندساعته.
- از concurrency ۵۰۰ به بالا، p99 به چند ثانیه می‌رسد و در تست‌های بزرگ به سقف timeout ده‌ثانیه‌ای می‌چسبد.
- از concurrency ۱۰٬۰۰۰، حدود ده درصد درخواست‌ها timeout شدند؛ بنابراین محدودیت عملی فعلی پیش از «یک‌میلیون کاربر»، صف event loop/worker و ظرفیت پاسخ‌گویی همزمان است.
- چون این محیط file-store و `NODE_ENV=development` بود، نمی‌توان از این اجرا نتیجه گرفت که MySQL pool، Redis latency/eviction، TLS، CDN، load balancer یا چهار worker production چه رفتاری دارند.
- statusهای 4xx و 5xx مشاهده نشد؛ خطاها عمدتاً timeout شبکه/پاسخ بودند.

## مسیرهایی که عمداً اجرا نشدند

مسیرهای login/OTP، booking، payment، notification، upload، Web Push و write-heavy عمداً روی این محیط بدون MySQL/Redis مستقل اجرا نشدند؛ اجرای آن‌ها روی shared database خلاف شرط ایمنی بود. برای نتیجهٔ معتبر باید compose یا VM جدا با MySQL و Redis موقت، migration کامل، fixtureهای آزمایشی و providerهای جعلی SMS/payment ساخته شود. در این اجرا هیچ کاربر واقعی، رزرو واقعی یا تراکنش مالی تغییر نکرد.

## نتیجه و تصمیم انتشار

اجرای اولیهٔ development تک‌worker معیار را رد کرده بود، اما بعد از اصلاح و اجرای production-like چهارworker، همان معیار (`<0.1%` خطا در workload read-only با ۵۰۰ اتصال فعال) با `0%` خطا پاس شد. این یک رفع معتبر برای گلوگاه read-only مشاهده‌شده است؛ بااین‌حال انتشار با ادعای پشتیبانی از یک‌میلیون اتصال همزمان هنوز قابل تأیید نیست و مسیرهای write، MySQL، Redis، TLS و load balancer باید جداگانه تست شوند.

### اقدامات اصلاحی پیشنهادی

1. استفاده از topology چهارworker و cache پاسخ‌های public read در production؛ این بخش در کد اعمال و تست شد.
2. افزودن instrumentation برای event-loop lag، تعداد active requests، queue depth و زمان انتظار pool.
3. استفاده از MySQL/Redis مستقل و اندازه‌گیری pool wait، query latency، slow query و Redis hit/miss/eviction.
4. اجرای soak حداقل چندساعته و تست recovery/graceful shutdown.
5. تست جداگانهٔ booking با idempotency و conflict protection، سپس login/OTP جعلی، notification و upload با fixtureهای isolated.
6. برای ظرفیت بالاتر از یک generator، اجرای چند generator مستقل پشت load balancer و ثبت ظرفیت واقعی TCP/file descriptor/TLS.

## بازتولید

```bash
NODE_ENV=development \
PORT=3100 \
DATA_DIR=/tmp/arasteh-isolated/.data-loadtest \
SEED_DEMO_DATA=true \
SANDBOX_OTP_IN_RESPONSE=true \
npm run dev

./rust/target/release/arasteh-loadtest \
  --base-url http://127.0.0.1:3100 \
  --path /api/v1/cities \
  --users 1000000 \
  --concurrency 500 \
  --timeout-ms 10000 \
  --duration-secs 900
```
