# 06 — طراحی فرانت: Design System، حرکت و صفحه‌ها

> **هدف:** اپ مینیمال، پریمیوم، جذاب و پرانیمیشن؛ حس «سوپراپ حرفه‌ای» (الهام: اسنپ) با شخصیت زیبایی. نمونه‌های HTML در `reference/` (`arasteh-v3-animated.html` اپ مشتری، `arasteh-v2-prototype.html` منطق جنسیت/نقشه/اعلان، `arasteh-admin-monetization.html` ادمین، `arasteh-ad-report.html` گزارش تبلیغات، `arasteh-prototype.html` ادمین/ویرایشگر) را باز کن؛ ظاهر و حرکت همان‌هاست. این نمونه‌ها را به کامپوننت‌های واقعی React تبدیل کن، نه اینکه HTML را کپی کنی.

## ۱. اصول
1. موبایل‌فرست (۳۶۰–۴۳۰px)، سپس دسکتاپ. 2. RTL با **CSS logical properties** (`ms-*`, `ps-*`, `start/end`). 3. سرعت: LCP < 2.5s، CLS < 0.1، JS بخش‌بندی‌شده، تصاویر `next/image` + blur placeholder. 4. دسترس‌پذیری AA، کنتراست، فوکوس‌رینگ، `aria-*`. 5. `prefers-reduced-motion` ⇒ انیمیشن‌های تزئینی خاموش. 6. هر متن در `messages/fa.ts`.

## ۲. Design tokens (`packages/ui/tokens`)
```
colors:  bg #FBF7F4  ink #1B1220  mut #8C8394  line #EFE7E4  card #fff
         acc #E8457F  acc2 #FF8A65  ok #1F9D6B  warn #E8A317  danger #D64545  info #3B6FF0
         plum gradient: 145deg #2A1236 → #5B1F58 → #B8326C
         brand gradient: 135deg #FF5C93 → #FF8A65
dark:    bg #120C16  ink #F7EEF4  card #1E1526  line #2B2033  mut #A89CB2
radius:  sm 12  md 16  lg 22  xl 30  pill 999
shadow:  card 0 10 34 rgba(60,20,50,.10)   glow 0 12 26 rgba(232,69,127,.4)
font:    Vazirmatn (variable)  sizes: 11 12 13.5 15 17 20 25 32
spacing: 4-based. Container padding 18px mobile.
audience colors: women #D6246E on #FFE4EE · men #2F5BDC on #E3ECFF · both #6A42D8 on #EEE6FF
```
حالت شب/روز با CSS variables و کلاس `dark` روی `html`.

## ۳. Motion (کتابخانه Motion + CSS)
| الگو | توضیح |
|---|---|
| Splash | لوگوی خطی draw (stroke-dashoffset) → پر شدن نقطه → نام fade-up → ذرات صاعد؛ ۳٫۳ثانیه سپس exit با scale+fade؛ فقط بار اول نشست |
| Entrance | هیرو از بالا، کلمات سلام staggered با blur→sharp، استوری‌ها pop با چرخش |
| Scroll reveal | `IntersectionObserver`: `opacity+translateY 22px`، stagger 70ms |
| Hero parallax | بلاب‌ها و عنوان با اسکرول (translate) |
| Card focus | در کاروسل افقی کارت مرکز بزرگ‌تر/روشن‌تر؛ tilt سه‌بعدی روی hover/pointer (فقط دستگاه با hover) |
| Press | ripple روی دکمه‌ها؛ `scale(.96)` active |
| Heart | burst قلب‌های رنگی |
| Count-up | اعداد آمار با easeOutCubic ۱۱۰۰ms |
| Tab bar | کپسول شیشه‌ای، تب فعال با گرادیان و برچسب بازشونده + jiggle آیکون |
| Screen transition | پروفایل با slide+scale؛ sheet با spring از پایین |
| Booking success | تیک draw + کنفتی + صدا/لرزش |
| Map | پین‌ها drop با bounce هنگام ورود؛ دایره شعاع با موج radar |
| Offer | shimmer ورقه نور، تایمر flip |
| Story viewer | Ken Burns روی پس‌زمینه، progress bars ۴٫۲ثانیه، tap برای بعدی |
| Skeleton | shimmer برای لودینگ |
قانون: انیمیشن‌ها با `transform/opacity`؛ بدون layout thrash؛ روی دستگاه ضعیف (`navigator.hardwareConcurrency<=4`) افکت‌های سنگین (tilt/ذرات) خاموش.

## ۴. کامپوننت‌های پایه (`packages/ui`)
Button (primary/acc/ghost/white, sizes, loading), IconButton (glass), Chip, SegmentedControl (با رنگ مخاطب), Switch, Input/Select/Textarea, Slider, Card, GlassPanel, Badge/Pill (verified/audience/status), Avatar (تصویر یا تصویرسازی fallback), Rating, StatTile (count-up), Tabs (sticky), BottomNav, Sheet/Drawer, Modal, Toast/HeadsUp (انواع new/ok/no), Skeleton, EmptyState, Stepper (ویزارد), DayPicker (جلالی)، SlotGrid, BeforeAfterSlider, MediaGallery (masonry)، VideoPlayer (poster→HLS)، MapView (MapLibre+Neshan)، RadiusControl، PolygonDrawer، ProviderCard (large/compact)، ServiceRow، ProductCard، OfferBanner، StoryRing/StoryViewer، Funnel، LineChart، Heatmap، Donut، DataTable (ادمین)، FileDropzone/CameraCapture، ConfirmDialog.

## ۵. صفحه‌ها — اپ مشتری (`apps/web`)
`/` خانه (بلوک‌های CMS + داده زنده) · `/search` · `/p/[slug]` پروفایل · `/book/[providerId]` رزرو (sheet/چندمرحله‌ای) · `/bookings` · `/me` · `/favorites` · `/shop` · `/shop/[id]` · `/notifications` · `/login` (OTP) · `/onboarding` · صفحات ثابت CMS.
**خانه (ترتیب بلوک‌ها پیش‌فرض):** Hero (مکان، زنگ، سلام، انتخاب مخاطب، جستجو) → Stories → Categories → OfferBanner(ها از ads) → برترین‌ها نزدیک شما (کارت‌های بزرگ) → نقشه اطراف با اسلایدر شعاع → فروشگاه → CTA متخصصان.
**پروفایل:** هدر پارالاکس با آواتار → نام/نشان تأییدشده/نشان «می‌آید به محل شما» → آمار (امتیاز، نظر، سابقه) → دکمه‌های لینک (واتس‌اپ، بله، اینستاگرام، وب‌سایت) → کارت شماره (قوانین نمایش) → تب‌ها (خدمات با نشان مخاطب، نمونه‌کار با اسلایدر قبل/بعد و ویدیو، نظرات، موقعیت+مسیریابی) → CTA ثابت.

## ۶. صفحه‌ها — پنل ارائه‌دهنده (`apps/web/(provider)`)
`/provider` داشبورد · `/provider/requests` · `/provider/calendar` · `/provider/services` (انتخابگر مخاطب بانوان/آقایان/هر دو، شیوه ارائه، دوره‌ها) · `/provider/service-area` (نقشه: شعاع یا ترسیم چندضلعی + هزینه سفر + نمایش وضعیت پوشش نقطه نمونه) · `/provider/portfolio` · `/provider/profile` (لینک‌ها، نمایش شماره، عکس/کاور/ویدیو) · `/provider/verification` (ویزارد مدارک با دوربین، نوار پیشرفت، ذخیره مرحله‌ای) · `/provider/reviews` · `/provider/billing` · `/provider/ads` · `/provider/ads/[id]/report`.
**گزارش تبلیغات:** KPI (نمایش، کلیک، CTR، رزرو منتسب، هزینه هر رزرو، ROAS)، نمودار روزانه با tooltip، قیف، نقشه حرارتی روز×ساعت، مخاطبان (جنسیت/محله/دستگاه)، بودجه، مقایسه با میانگین دسته، پیشنهادهای خودکار، مقایسه جایگاه، خروجی CSV/PDF. توضیح روش انتساب (کلیک ۷ روز) در صفحه.

## ۷. پنل ادمین (`apps/admin`، دسکتاپ‌محور)
Sidebar تیره. بخش‌ها: **نمای کلی** · **احراز هویت** (صف، نمایش مدارک، تأیید/رد با دلیل) · **کاتالوگ خدمات** (ساخت/ویرایش با ریسک/مخاطب/مدارک/قوانین تبلیغ) · **صفحات (Puck)** · **تبلیغات** (جایگاه‌ها و قیمت، تقویم اشغال، کمپین‌ها و تأیید، ساخت پیشنهاد ویژه، فاکتورها) · **کاربران/ارائه‌دهندگان/فروشندگان** · **گزارش‌ها و تخلفات** · **تنظیمات** (پلن‌ها، پروموشن ۶ماهه، واژه‌های ممنوع، تم) · **لاگ و عیب‌یابی** (لاگ زنده، جستجوی `request_id`، سلامت سرویس‌ها، صف‌ها) · **ممیزی**.

### ویرایشگر صفحه (Puck)
بلوک‌ها (هر کدام کامپوننت React با schema فیلد): `HeroBlock, StoriesBlock, CategoryGridBlock, OfferCarouselBlock (داده از ads), FeaturedProvidersBlock (فیلتر: شهر/دسته/تعداد), MapNearbyBlock, ProductsRailBlock, BannerBlock, RichTextBlock, ImageBlock, ButtonBlock, FaqBlock, FooterBlock, SpacerBlock, ProviderCtaBlock`. قابلیت‌ها: درگ‌اند‌دراپ، پیش‌نمایش موبایل/دسکتاپ، پیش‌نویس/انتشار/زمان‌بندی، تاریخچه نسخه و بازگشت، تنظیمات SEO، تنظیمات سراسری (رنگ، فونت، لوگو). افزودن «نوع بلوک جدید» نیازمند کد است؛ بلوک‌های بالا باید از ابتدا غنی باشند. خروجی JSON با zod اعتبارسنجی و sanitize می‌شود؛ رندر در `apps/web` با ISR (`revalidateTag('page:<slug>')`).

## ۸. نقشه
MapLibre + نشان (تایل/geocode/distance). کنترل شعاع (۱–۵۰ کیلومتر)، خوشه‌بندی پین‌ها در زوم دور، «جستجو در این ناحیه»، پین کاربر با pulse، دایره شعاع. ترسیم چندضلعی با Turf (حداکثر ۲۰ نقطه، اعتبارسنجی self-intersection). اگر مجوز GPS رد شد ⇒ انتخاب دستی روی نقشه/جستجوی آدرس. فاصله/زمان واقعی (Distance Matrix) فقط برای ۵ نتیجه برتر و با کش.

## ۹. وضعیت‌های UI
هر صفحه: loading (skeleton)، empty، error (با دکمه تلاش مجدد و `request_id`)، offline (PWA). فرم‌ها: اعتبارسنجی لحظه‌ای، پیام فارسی.

## ۱۰. PWA
manifest، آیکون، service worker (cache استاتیک + stale-while-revalidate برای APIهای عمومی)، Web Push، پیام «نصب اپ» هوشمند.
