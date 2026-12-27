# محیط تست بصری — React ← Rust gateway ← Node API

این compose برای آزمون legacy gateway Rust است. سرویس Rust در این محیط هنوز از PostgreSQL محلی استفاده می‌کند. مسیر production سایت آراسته از Dockerfile اصلی، Node API، دیتابیس MySQL-compatible مدیریت‌شده و Redis مدیریت‌شده استفاده می‌کند.

## اجرا

**با Docker (ساده‌ترین):**

```sh
docker compose -f docker-compose.rust.yml up --build
```

سپس `http://localhost:8080` را باز کنید.

**بدون Docker (Node ≥ 22 و Rust ≥ 1.85):** `./scripts/visual-env.sh`

## حساب‌های دمو

مشتری `09121111111` · ارائه‌دهنده `09123333333` · فروشنده `09124444444` · ادمین `09120000001`

## چه چیزی را بررسی کنید

| بررسی | چگونه |
|---|---|
| UI کامل | صفحه‌ها، ورود، جستجو، رزرو و پنل‌ها |
| مسیرهای native Rust | DevTools ← Network ← هدر `x-served-by: rust` |
| هم‌ارزی Node و Rust | `python3 scripts/parity.py http://localhost:3000 http://localhost:8080` |
| سلامت و متریک | `/readyz` و `/metrics` |
| rate limit | یازده درخواست OTP در دقیقه ⇒ `429` با `Retry-After` |

## تست‌ها

`cd rust && cargo test` قرارداد gateway را بررسی می‌کند. تست‌های Node در مسیر production دیگر PostgreSQL embedded را راه‌اندازی نمی‌کنند. تست‌های migration و write باید با `manus-webdev-test` روی دیتابیس ایزوله اجرا شوند. جزئیات در `docs/MYSQL_MIGRATION.md` آمده است.

نقشهٔ معماری Rust: `docs/RUST_ARCHITECTURE.md` · اعداد سرعت: `docs/RUST_BENCHMARK.md`
