# 05 — امنیت (الزامی؛ قابل مذاکره نیست)

اصل: **دفاع لایه‌ای + کمترین دسترسی + رد پیش‌فرض (deny by default)**. بزرگ‌ترین ریسک: دسترسی به منابع دیگران (BOLA) و نشت مدارک هویتی/داده سلامت.

## ۱. نگاشت به OWASP API Security Top 10 (2023)
| ریسک | کنترل در این پروژه |
|---|---|
| API1 BOLA | مالکیت در **خود کوئری** (`WHERE id=:id AND owner_user_id=:uid`)؛ policy با CASL؛ تست خودکار «کاربر B به منبع کاربر A» برای هر endpoint |
| API2 Broken Auth | OTP با محدودیت، access JWT کوتاه، refresh چرخشی + تشخیص استفاده مجدد، ۲FA برای ادمین |
| API3 BOPLA | DTO با allowlist (zod `.strict()`)؛ `role`, `verification_status`, `gender`, `rating_*` هرگز از ورودی پذیرفته نمی‌شوند؛ پاسخ‌ها با serializer صریح |
| API4 Resource Consumption | rate limit بر اساس هزینه، محدودیت اندازه بدنه/آپلود/صفحه، timeout، صف |
| API5 BFLA | `@Roles()` اجباری؛ مسیرهای ادمین جدا و ممیزی‌شده |
| API6 Sensitive Business Flows | محدودیت OTP/پیامک، سهمیه نمایش شماره، ضد اسکرپ، idempotency رزرو، ضد سوءاستفاده کمپین/نظر |
| API7 SSRF | هیچ fetch به URL کاربر بدون allowlist؛ پیش‌نمایش لینک فقط با allowlist/سرویس ایزوله |
| API8 Misconfiguration | helmet، CORS محدود، خطاها بدون stack، پورت‌های بسته، تنظیمات امن پیش‌فرض |
| API9 Inventory | یک OpenAPI، نسخه‌بندی، حذف endpoint قدیمی، اسکن مسیرهای ثبت‌نشده |
| API10 Unsafe Consumption | اعتبارسنجی پاسخ درگاه/پیامک/نقشه (zod)، timeout، circuit breaker |

## ۲. احراز هویت و نشست
- OTP: ۶ رقم، اعتبار ۲ دقیقه، ذخیره **هش**، حداکثر ۵ تلاش، قفل ۱۵ دقیقه. حدود: هر موبایل ۱ درخواست/۶۰ثانیه و ۵/ساعت؛ هر IP ۲۰/ساعت؛ هر device ۱۰/ساعت؛ آشکارساز pumping (الگوی شماره‌های متوالی) + CAPTCHA (چالش CDN/Turnstile معادل) پس از آستانه.
- Access JWT: ۱۵ دقیقه، الگوریتم EdDSA/RS256، `kid` و چرخش کلید، claims حداقلی (`sub`, `roles`, `sid`).
- Refresh: opaque تصادفی ۳۲ بایت، هش در DB، **چرخشی** با `family_id`؛ استفاده مجدد توکن قدیمی ⇒ ابطال کل خانواده. کوکی `HttpOnly; Secure; SameSite=Lax; Path=/v1/auth`. CSRF: هدر سفارشی + بررسی `Origin`.
- ادمین: ۲FA (TOTP) اجباری، نشست کوتاه (۸ ساعت)، دامنه جدا، (اختیاری) IP allowlist، ثبت هر ورود.
- کلید API: `prefix.secret`، ذخیره هش، scopes، نمایش یک‌بار، rate limit جدا.

## ۳. مجوزدهی
- نقش‌ها + **policy مالکیت** (CASL). Guard سراسری: اگر endpoint `@Public()` یا `@Roles()` نداشته باشد، استارت برنامه fail می‌شود.
- جنسیت مخاطب و سطح ریسک در لایه کوئری اعمال می‌شود، نه UI.
- بررسی تعلق: ارائه‌دهنده فقط رزروهای خودش؛ staff فقط تقویم خودش؛ پشتیبان بدون دسترسی مالی؛ finance بدون دسترسی مدارک.

## ۴. داده‌های حساس
- **مدارک هویتی**: bucket خصوصی، بدون URL عمومی، دسترسی فقط با لینک امضاشده ۵ دقیقه‌ای فقط برای `admin/support` و ثبت در `audit_logs` (چه کسی/کدام مدرک/چه زمانی). اسکن ClamAV، حذف EXIF، محدودیت نوع/حجم، تغییر نام تصادفی.
- **رمزنگاری ستونی** (AES-256-GCM envelope؛ کلید داده از env/KMS با چرخش): `national_code_enc`, `license_no_enc`, `intake_forms.answers_enc`, `measurements.data_enc`. جستجو/یکتایی با `HMAC-SHA256` (blind index).
- **داده سلامت** (intake, measurements): دسترسی فقط مشتری + ارائه‌دهنده‌ای که رزرو فعال/سابقه دارد؛ رضایت‌نامه با نسخه متن؛ امکان حذف؛ هرگز در لاگ/آنالیتیکس.
- **شماره موبایل**: فقط مطابق `contact_visibility`؛ هرگز در لیست‌ها؛ سهمیه روزانه افشا؛ ثبت `contact_views`.
- **لاگ‌ها**: ماسک PII (موبایل: `0912***6789`)، بدون توکن/OTP/مدارک.
- حذف حساب: ناشناس‌سازی و حذف مدارک طبق سیاست (با نگهداری لازم قانونی).

## ۵. آپلود فایل
1. `presign` با `purpose`, `content_type`, `size` (allowlist: jpeg/png/webp، mp4/webm؛ سقف عکس ۱۰MB، ویدیو ۵۰MB/۶۰ثانیه).
2. آپلود مستقیم به storage؛ `complete` ⇒ صف: sniff واقعی MIME، ClamAV، حذف EXIF، تغییر اندازه/فشرده‌سازی، ویدیو ⇒ poster + HLS.
3. تا زمان `ready/clean` فایل عمومی نمی‌شود. مدارک هرگز پردازش عمومی نمی‌شوند.

## ۶. وب و مرورگر
- **CSP** سخت (nonce)، `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` (geolocation فقط self)، HSTS، `frame-ancestors 'none'`.
- XSS: escape خروجی، sanitize محتوای کاربر (بیو، نظر) با allowlist؛ بدون `dangerouslySetInnerHTML` مگر خروجی sanitize‌شده (مثلاً embed).
- لینک‌های بیرونی: `rel="noopener noreferrer nofollow ugc"`؛ اعتبارسنجی دامنه لینک‌ها (واتس‌اپ/بله/اینستاگرام allowlist، وب‌سایت با اسکیمای https).
- CORS: فقط دامنه‌های خودی؛ کوکی‌ها SameSite؛ بدون wildcard با credentials.

## ۷. شبکه و زیرساخت
- فقط ۸۰/۴۴۳ عمومی؛ Postgres/Redis/MinIO/Meili فقط در شبکه داخلی Docker؛ SSH با کلید، بدون root، fail2ban، فایروال.
- CDN/WAF: DDoS لایه ۳/۴ و ۷، Rate limit لبه برای `/auth/*` و `/search`، چالش برای ربات.
- TLS 1.2+، OCSP stapling، تمدید خودکار گواهی.
- بکاپ رمزنگاری‌شده روزانه Postgres + object storage؛ **تست بازیابی ماهانه**؛ نگهداری ۳۰ روز.
- Secrets: فقط env/Secret manager؛ چرخش کلیدها؛ بدون commit؛ `gitleaks` در CI.

## ۸. زنجیره تأمین و CI
`pnpm audit`/Dependabot، `trivy` برای image، SAST (`semgrep`)، `gitleaks`، lockfile الزامی، imageهای pin‌شده، کاربر non-root در کانتینر، SBOM اختیاری.

## ۹. ضد سوءاستفاده
نظر فقط از رزرو `completed`؛ شناسایی نظرات انبوه؛ کمپین/محتوا فیلتر واژه‌های ممنوع (`platform.settings.banned_ad_terms`)؛ گزارش تخلف؛ ضد تقلب کلیک/نمایش تبلیغ (dedupe per session، حذف ربات‌ها)؛ حداکثر تعداد رزرو pending برای هر کاربر.

## ۱۰. پاسخ به رخداد
runbook: شناسایی ← مهار (بلاک کاربر/کلید/جدا کردن سرویس) ← ریشه‌یابی از `request_id` و `audit_logs` ← اطلاع‌رسانی طبق قانون ← اصلاح و تست. تمرین سالانه.

## ۱۱. چک‌لیست هر PR
- [ ] endpoint جدید `@Roles/@Public` دارد، DTO strict، مالکیت در کوئری، تست BOLA
- [ ] rate limit مناسب، بدون داده حساس در لاگ
- [ ] ورودی‌های فایل/URL اعتبارسنجی شده
- [ ] تغییر ادمین ⇒ `audit_logs`
- [ ] وابستگی جدید اسکن شد
