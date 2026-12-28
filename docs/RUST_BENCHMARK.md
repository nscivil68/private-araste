# بنچمارک gateway Rust در برابر Node (اندازه‌گیری واقعی)

شرایط: **یک هستهٔ CPU مشترک** بین Node، MySQL-compatible، Redis، gateway و خود ابزار تست (`ab -n 6000 -c 32`)؛ سخت‌افزار ضعیف و مقایسه‌ای است، نه ظرفیت نهایی. rate-limiter با `RATE_LIMIT_SCALE` بالا رفته (فقط برای تست؛ در production ممنوع).

| سناریو | rps | میانگین | p99 |
|---|---:|---:|---:|
| Node مستقیم — `/cities` | 1 782 | 17.9ms | 76ms |
| **Rust بومی — `/cities`** (MySQL + کش + Redis invalidation) | **8 743** | **3.7ms** | **5ms** |
| Node مستقیم — `/search` | 1 479 | 21.6ms | 34ms |
| از gateway (proxy) — `/search` | 1 101 | 29.1ms | 65ms |
| SPA (فایل ایستا) از gateway | 11 215 | — | 7ms |

## نتیجه‌گیری صادقانه
- **endpointهای بومی Rust ≈ ۴٫۹× پرسرعت‌تر و p99 ≈ ۱۵× کمتر** (و هم‌ارزی خروجی با Node با `scripts/parity.py` تأیید شده).
- **endpointهایی که هنوز proxy می‌شوند کندتر می‌شوند** (≈ −۲۵٪ rps روی یک هسته)، چون یک hop اضافه است و همان CPU را با Node شریک است. روی سرور چندهسته‌ای/جدا این سربار بسیار کمتر است ولی صفر نیست. یعنی سود واقعی فقط با **منتقل‌شدن endpoint به Rust** می‌آید، نه با گذاشتن gateway جلوی Node؛ ترتیب موج‌ها در `RUST_ARCHITECTURE.md` بر همین اساس است (اول `search`/`home`/`providers`).
- بنچمارک قبلی (ردیف‌های gateway) به‌دلیل 429 لبه نامعتبر بود و کنار گذاشته شد؛ limiter لبه درست کار می‌کند.
