# گزارش تست ظرفیت Arasteh

## نتیجه کوتاه

با load generator نوشته‌شده با Rust، یک میلیون virtual user به endpoint عمومی `GET /api/v1/cities` فرستاده شد. این آزمایش یک میلیون connection هم‌زمان نبود؛ ۵۰۰ connection فعال، یک میلیون درخواست را در یک بازه تولید کردند. نتیجهٔ چهار worker با timeout ده‌ثانیه‌ای:

- درخواست‌ها: `1,000,000`
- پاسخ موفق: `1,000,000`
- خطا و timeout: `0`
- throughput: حدود `5,334 RPS`
- p50: `88.52ms`
- p95: `120.33ms`
- p99: `162.95ms`

## مقایسهٔ پله‌ها

| topology | concurrency | timeout | موفق | خطا | نرخ خطا | p95 | p99 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| یک Node worker | 500 | 5s | 972,453 | 27,547 | 2.755% | 148.71ms | 5,001ms |
| دو Node worker | 500 | 5s | 990,525 | 9,475 | 0.948% | 57.40ms | 1,323ms |
| چهار Node worker | 500 | 5s | 999,834 | 166 | 0.017% | 113.28ms | 150.49ms |
| چهار Node worker | 500 | 10s | 1,000,000 | 0 | 0% | 120.33ms | 162.95ms |

## تغییرات اعمال‌شده

- `rust/crates/arasteh-loadtest`: ابزار bounded worker pool با connection reuse، histogram percentile و خروجی JSON.
- production Node با `WEB_CONCURRENCY` یا تعداد CPUهای موجود تا سقف چهار worker اجرا می‌شود؛ shutdown و respawn امن است.
- `/home` cache کوتاه‌مدت و bounded دارد تا محاسبه‌های تکراری روی state در هر درخواست انجام نشود.
- `/cities`، `/categories` و `/home` هدرهای HTTP cache مناسب CDN دارند.

## تفسیر و محدودیت

این نتیجه نشان می‌دهد topology چهار worker در این workload read-only قفل نمی‌کند و معیار پیشنهادی خطای کمتر از ۰٫۱٪ را رد می‌کند. این نتیجه تضمین یک میلیون کاربر هم‌زمان یا workloadهای login، booking، payment و upload نیست. یک میلیون connection هم‌زمان باید در محیط staging چند generator، با اندازهٔ واقعی CPU/RAM، load balancer، file descriptors، TLS، MySQL و Redis تست شود.

قبل از انتشار واقعی، برای مسیرهای نوشتنی باید تست جداگانهٔ رزرو هم‌زمان، payment idempotency، pool wait، Redis latency/eviction، graceful shutdown و soak چندساعته اجرا شود. ظرفیت نهایی با تعداد replica، RPS پیک، درصد کاربران هم‌زمان و اندازهٔ پاسخ تعیین می‌شود؛ نه فقط تعداد ثبت‌نام‌شده‌ها.

## اجرای مجدد

```bash
cargo run --manifest-path rust/Cargo.toml -p arasteh-loadtest --release -- \
  --base-url http://127.0.0.1:3000 \
  --path /api/v1/cities \
  --users 1000000 \
  --concurrency 500 \
  --timeout-ms 10000 \
  --duration-secs 900
```
