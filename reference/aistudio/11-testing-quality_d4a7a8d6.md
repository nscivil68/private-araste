# 11 — تست و کیفیت

## هرم تست
- **Unit** (Vitest/Jest): دامنه (state machineها، محاسبه هزینه سفر، فیلتر مخاطب، انتساب تبلیغ، محاسبه KPI). هدف پوشش > ۸۰٪ دامنه.
- **Integration** (Testcontainers: Postgres+PostGIS، Redis): ریپازیتوری‌ها، constraintها (EXCLUDE رزرو، slot_bookings یکتا)، کوئری‌های مکانی، migrationها (up/down).
- **Contract**: `openapi.json` در CI diff می‌شود؛ تغییر شکستن‌پذیر بدون bump نسخه fail.
- **E2E** (Playwright): جریان‌ها: ثبت‌نام OTP ⇒ ارائه‌دهنده + مدارک ⇒ ادمین تأیید ⇒ مشتری جستجو ⇒ رزرو ⇒ اعلان ⇒ تأیید ⇒ نظر؛ جریان محدوده سیار؛ جریان کمپین ⇒ نمایش ⇒ گزارش؛ ویرایش صفحه ⇒ انتشار.
- **Security tests**: ماتریس BOLA/BFLA (هر endpoint با کاربر دیگر/نقش دیگر)، OTP brute force/rate limit، refresh reuse، آپلود فایل مخرب/MIME جعلی، XSS در بیو/نظر، افشای شماره، دور زدن فیلتر جنسیتی (URL مستقیم، API، ads).
- **Load (k6)**: سناریوهای جستجو، پروفایل، `/home`، رزرو؛ آستانه: p95 < 300ms خواندن، < 600ms رزرو؛ خطا < ۱٪؛ با ۵۰۰ کاربر همزمان اولیه روی staging؛ تست spike و soak.
- **A11y/Perf**: axe در CI، Lighthouse CI (LCP<2.5s, CLS<0.1)، بودجه JS.
- **Visual**: اسنپ‌شات‌های Playwright برای صفحات کلیدی (۳۹۰px و دسکتاپ، حالت شب/روز).

## دروازه‌های CI (merge-blocking)
lint، typecheck، boundaries، unit، integration، openapi diff، build، security scans، e2e smoke.

## داده تست
seed قطعی (faker با seed ثابت): ۵۰۰ ارائه‌دهنده در چند شهر، خدمات با مخاطب‌های مختلف، رزرو، نظر، کمپین، آمار. اسکریپت `pnpm db:seed:demo`.

## تعریف «تمام» برای یک ویژگی
کد + تست + مستند + مشاهده‌پذیری + چک امنیتی + بازبینی بصری با نمونه مرجع.
