# معماری Rust — طراحی و نقشهٔ مهاجرت (Strangler)

## چرا مرحله‌ای؟
منطق سرور فعلی ≈ ۱۰ هزار خط و ~۱۷۰ endpoint است. بازنویسی یک‌جا یعنی ماه‌ها بدون خروجی قابل‌دیدن و ریسک بالای رفتار متفاوت. به‌جای آن: یک **gateway Rust** جلوی همه می‌نشیند و هر ماژول را وقتی در Rust بازنویسی و با Node «هم‌ارزی‌سنجی» شد، از Node برمی‌دارد. در هر لحظه کل سیستم کار می‌کند، فرانت‌اند (React) **بدون هیچ تغییری** باقی می‌ماند.

```
 Browser ──► CDN ──► arasteh-gateway (Rust, axum)
                      │  • SPA + هدرهای امنیتی/CSP/HSTS، کش immutable
                      │  • rate-limit لبه (Redis مشترک؛ per-user / per-IP)
                      │  • load-shedding، request-id، /metrics (Prometheus)
                      │  • endpointهای مهاجرت‌شده (بومی از MySQL + کش + invalidation با Redis Pub/Sub)
                      └─► proxy استریمی ──► Node API (legacy)  ──► MySQL-compatible ◄── Rust
                                                      └────────► Redis (نشست‌ها و change-feed مشترک)
```
قراردادهای مشترک تضمین می‌کنند هر دو runtime هم‌زمان کنار هم کار کنند:
- **توکن دسترسی**: HKDF-SHA256 + HMAC-SHA256 با همان قالب؛ Rust توکن‌های Node را تأیید می‌کند (تست cross-language با توکن‌های تولیدشده توسط خود Node).
- **نشست/ابطال**: کلیدهای Redis (`kv:sess:*`, `kv:rev:*`, `kv:ue:*`) با همان ساختار.
- **دادهٔ مشترک**: همان MySQL-compatible (`platform_documents` + جدول‌های تایپ‌شده)، هم‌گام با همان Redis change-feed (`arasteh_changes`).

## ساختار workspace (`rust/`)
| crate | مسئولیت |
|---|---|
| `arasteh-core` | توکن (سازگار با Node)، TOTP (RFC 6238)، نرمال‌سازی فارسی/فیلتر واژه‌های ممنوع — بدون وابستگی سنگین، قابل استفادهٔ مجدد در همهٔ سرویس‌های آینده |
| `arasteh-gateway` | edge: SPA، proxy، rate-limit، metrics، endpointهای بومی (`/cities`, `/categories`)، invalidator کش |
| (بعدی) `arasteh-domain` | مدل‌ها و قواعد کسب‌وکار (رزرو، اشتراک، وفاداری) |
| (بعدی) `arasteh-api` | endpointهای بومی با sqlx؛ جایگزین Node |

## موج‌های مهاجرت (به ترتیب ریسک/سود)
| موج | محتوا | وضعیت |
|---|---|---|
| ۰ | gateway: SPA، proxy، سپر لبه، metrics | ✅ |
| ۱ | خواندن‌های عمومی داغ: `cities`, `categories` ✅؛ سپس `plans`, `home`, `providers/:id`, `search` (فیلتر جنسیتی سمت سرور + فاصله) | شروع شد |
| ۲ | هویت: OTP، نشست و refresh چرخشی، 2FA، `/me` (توکن/KV از قبل سازگار) | بعدی |
| ۳ | رزرو: availability، ایجاد (قفل نام‌گذاری‌شدهٔ MySQL)، وضعیت‌ها، worker انقضا | |
| ۴ | پرداخت/اشتراک (درگاه، callback اتمیک)، اعلان‌ها (SSE به‌جای polling) | |
| ۵ | پورتال ارائه‌دهنده (۵۸)، فروشنده (۱۲)، وفاداری/هدیه | |
| ۶ | ادمین (۵۱) و CMS؛ خاموش‌کردن Node | |

## روش هم‌ارزی‌سنجی (پیش از برداشتن هر endpoint از Node)
`scripts/parity.py` همان درخواست را به Node و Rust می‌فرستد و JSON پاسخ‌ها را (پس از حذف فیلدهای پویا) مقایسه می‌کند؛ endpoint فقط با پاس شدن parity، تست‌های واحد/یکپارچه و یک دورهٔ canary روی ترافیک واقعی سوئیچ می‌شود (نرخ ۵xx و p95 در `/metrics`).

## اهداف عملکردی (قابل‌اندازه‌گیری، نه ادعا)
- سربار gateway روی proxy: < ۱ms در p50؛ endpointهای بومی کش‌شده: ده‌ها هزار rps به‌ازای هر هسته.
- حافظهٔ ثابت و بدون GC؛ بدون event-loop واحد که با کار سنگین یک درخواست بلاک شود.
- اعداد واقعی اندازه‌گیری‌شده در `docs/RUST_BENCHMARK.md` (در صورت اجرا).

## چه چیزی عمداً هنوز در Node است
تمام منطق کسب‌وکار موج ۲ به بعد. بازنویسی بدون parity-test = ریسک رگرسیون؛ به همین دلیل هیچ endpoint بدون معادل تست‌شده منتقل نشده است.
