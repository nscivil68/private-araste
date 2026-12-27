import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Briefcase,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileSpreadsheet,
  HeartHandshake,
  MapPin,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { toPersianDigits } from '../shared/fa';
import { ArastehLogoMark } from './ArastehLogoMark';

interface SplashOnboardingProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onComplete: (targetView?: 'home' | 'provider') => void;
}

interface SplashSlide {
  id: string;
  stepNumber: string;
  eyebrow: string;
  title: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  imageCaptionTitle: string;
  imageCaptionDetail: string;
  highlights: {
    title: string;
    detail: string;
    icon: typeof Compass;
  }[];
}

const SLIDES: SplashSlide[] = [
  {
    id: 'discover',
    stepNumber: '۰۱',
    eyebrow: 'کشف و رزرو هوشمند',
    title: 'بهترین سالن‌ها و کلینیک‌ها، دقیقاً در نزدیکی شما',
    description:
      'با تفکیک هوشمند خدمات بانوان و آقایان، روی نقشه زنده جستجو کنید، ساعات خالی واقعی را ببینید و در چند ثانیه نوبت خود را قطعی کنید.',
    imageUrl: '/src/assets/images/splash_smart_booking_1797323465355.jpg',
    imageAlt: 'فضای مدرن و آرامش‌بخش سالن زیبایی و کلینیک آراسته',
    imageCaptionTitle: 'تهران · شیراز · اصفهان',
    imageCaptionDetail: 'رزرو حضوری در مرکز یا اعزام متخصص به محل شما با زمان‌بندی شفاف',
    highlights: [
      {
        title: 'نقشه زنده و شعاع محله',
        detail: 'پیدا کردن نزدیک‌ترین مراکز یا متخصصان سیار بر اساس موقعیت دقیق شما',
        icon: MapPin,
      },
      {
        title: 'تفکیک تخصصی بانوان و آقایان',
        detail: 'نمایش دقیق خدمات مراقبت پوست، لیزر، زیبایی و پیرایش متناسب با انتخاب شما',
        icon: Compass,
      },
      {
        title: 'تقویم آنلاین بدون تماس تلفنی',
        detail: 'مشاهده اسلات‌های آزاد واقعی و انتخاب سریع زمان و متخصص دلخواه',
        icon: CalendarCheck2,
      },
    ],
  },
  {
    id: 'trust',
    stepNumber: '۰۲',
    eyebrow: 'اصالت، ایمنی و آراسته‌کلاب',
    title: 'احراز هویت تخصصی همراه با باشگاه امتیاز و تخفیف VIP',
    description:
      'پیش از رزرو، سطح ریسک پزشکی و مجوزهای هر مرکز را شفاف ببینید و با هر نوبت موفق، امتیاز وفاداری و هدایای اختصاصی بگیرید.',
    imageUrl: '/src/assets/images/splash_verified_club_1797323465716.jpg',
    imageAlt: 'سرم‌ها و ابزار مراقبت پوست کلینیکی در آراسته',
    imageCaptionTitle: 'تضمین اصالت خدمات و کالا',
    imageCaptionDetail: 'تفکیک خدمات پزشکی، پیراپزشکی و مراقبتی با نظارت و امتیازدهی واقعی',
    highlights: [
      {
        title: 'احراز مدارک پزشکی و صنفی',
        detail: 'نمایش شفاف سطح نظارت پزشک و تاییدیه‌های بهداشتی روی پروفایل هر مرکز',
        icon: ShieldCheck,
      },
      {
        title: 'آراسته‌کلاب و امتیاز پلکانی',
        detail: 'کسب امتیاز با هر مراجعه و آزادسازی خودکار کش‌بک و تخفیف‌های ویژه مشتریان ثابت',
        icon: Award,
      },
      {
        title: 'فروشگاه اصیل مراقبت پوست و مو',
        detail: 'خرید محصولات معتبر تجویز‌شده در کنار نوبت‌های زیبایی با تضمین اصالت',
        icon: Sparkles,
      },
    ],
  },
  {
    id: 'suite',
    stepNumber: '۰۳',
    eyebrow: 'دستیار کامل سالن و کلینیک',
    title: 'مدیریت تقویم، پرونده مشتری، فاکتور و حسابداری در یک پنل',
    description:
      'یک دستیار همه‌فن‌حریف برای سالن‌داران و پزشکان؛ از نمایش روزهای پر و آزاد تا شناخت سوابق مراجعه‌کننده و صدور فاکتور فوری.',
    imageUrl: '/src/assets/images/splash_salon_suite_1797323465706.jpg',
    imageAlt: 'میز مدیریت هوشمند و تقویم دیجیتال سالن در آراسته',
    imageCaptionTitle: 'پنل یکپارچه متخصصان آراسته',
    imageCaptionDetail: 'تقویم ظرفیت، تاریخچه مراجعین، باشگاه وفاداری مرکز و تراز مالی روزانه',
    highlights: [
      {
        title: 'تقویم هوشمند و کمپین تخفیف',
        detail: 'تنظیم ساعات نوبت‌دهی، روزهای پرتخفیف و ثبت سریع مشتریان حضوری (Walk-in)',
        icon: Users,
      },
      {
        title: 'پرونده مشتری و آفر اختصاصی VIP',
        detail: 'مشاهده پروفایل و سوابق دقیق خدمات مشتری هنگام تایید نوبت و ارسال تخفیف وفاداری',
        icon: HeartHandshake,
      },
      {
        title: 'پیش‌فاکتور کشویی و صندوق روزانه',
        detail: 'انتخاب مستقیم از فهرست خدمات مرکز، اعمال تخفیف، تسویه آنی و گزارش درآمد روزانه',
        icon: FileSpreadsheet,
      },
    ],
  },
];

export function SplashOnboarding({
  isDark,
  onToggleTheme,
  onComplete,
}: SplashOnboardingProps) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const prefersReducedMotion = useReducedMotion();
  const touchStartX = useRef<number | null>(null);

  const current = SLIDES[step];
  const isLast = step === SLIDES.length - 1;

  const goToStep = useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0 || nextIndex >= SLIDES.length || nextIndex === step) return;
      setDirection(nextIndex > step ? 1 : -1);
      setStep(nextIndex);
    },
    [step]
  );

  const handleNext = useCallback(() => {
    if (isLast) {
      onComplete('home');
    } else {
      goToStep(step + 1);
    }
  }, [goToStep, isLast, onComplete, step]);

  const handlePrev = useCallback(() => {
    if (step > 0) {
      goToStep(step - 1);
    }
  }, [goToStep, step]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onComplete('home');
      } else if (e.key === 'ArrowLeft') {
        handleNext();
      } else if (e.key === 'ArrowRight') {
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev, onComplete]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="معرفی سه‌مرحله‌ای پلتفرم آراسته"
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[var(--bg)] text-[var(--ink)]"
      onTouchStart={(e) => {
        touchStartX.current = e.changedTouches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const deltaX = endX - touchStartX.current;
        touchStartX.current = null;
        if (deltaX < -48) {
          handleNext();
        } else if (deltaX > 48) {
          handlePrev();
        }
      }}
    >
      {/* Top Bar */}
      <header className="mx-auto flex h-16 w-full max-w-7xl shrink-0 items-center justify-between px-4 sm:px-8 border-b border-[var(--line)]/70">
        <span className="inline-flex items-center gap-2 text-xl font-extrabold tracking-tight text-[var(--ink)] whitespace-nowrap">
          <ArastehLogoMark size={30} />
          <span>آراسته</span>
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:border-[#00D170] transition-colors"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => onComplete('home')}
            className="min-h-[44px] rounded-xl px-4 text-xs font-semibold text-[var(--mut)] hover:bg-[var(--surface)] hover:text-[var(--ink)] transition-colors whitespace-nowrap"
          >
            رد کردن و ورود
          </button>
        </div>
      </header>

      {/* Main Split Editorial Stage */}
      <main className="mx-auto flex w-full max-w-7xl flex-1 items-center px-4 py-5 sm:px-8 sm:py-8">
        <div className="grid w-full grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-10">
          {/* Copy & Interactive Highlights Column */}
          <div className="order-2 flex flex-col justify-between space-y-6 lg:order-1 lg:col-span-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={current.id}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: direction > 0 ? -18 : 18 }
                }
                animate={{ opacity: 1, x: 0 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: direction > 0 ? 18 : -18 }
                }
                transition={{ duration: 0.28, ease: 'easeOut' }}
                className="space-y-6"
              >
                {/* Unboxed Typographic Metadata (Zero-Pill Rule) */}
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--mut)] tabular-nums">
                  <span className="text-[var(--primary)] font-extrabold">
                    {current.stepNumber} / ۰۳
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{current.eyebrow}</span>
                </div>

                <div className="space-y-3">
                  <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-[var(--ink)] sm:text-4xl [text-wrap:balance]">
                    {current.title}
                  </h1>
                  <p className="max-w-xl text-sm leading-relaxed text-[var(--mut)] sm:text-base">
                    {current.description}
                  </p>
                </div>

                {/* Hairline-separated concrete capability rows */}
                <div className="divide-y divide-[var(--line)] rounded-[22px] border border-[var(--line)] bg-[var(--card)]">
                  {current.highlights.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.title}
                        className="flex items-start gap-3.5 p-4"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--status-ok-bg)] text-[var(--primary)]">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-sm font-bold text-[var(--ink)]">
                            {item.title}
                          </div>
                          <p className="text-xs leading-relaxed text-[var(--mut)]">
                            {item.detail}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Bottom Step Indicator & Action Controls */}
            <div className="space-y-4 pt-2">
              {/* Interactive 3-page progress switcher */}
              <div
                className="flex items-center gap-2"
                role="tablist"
                aria-label="صفحات معرفی آراسته"
              >
                {SLIDES.map((s, idx) => {
                  const active = idx === step;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={`صفحه ${toPersianDigits(idx + 1)}: ${s.eyebrow}`}
                      onClick={() => goToStep(idx)}
                      className="group flex h-11 items-center focus:outline-none"
                    >
                      <span
                        className={`block h-2 rounded-full transition-all duration-300 ${
                          active
                            ? 'w-10 brand-gradient'
                            : 'w-2.5 bg-[var(--line)] group-hover:bg-[#00D170]/50'
                        }`}
                      />
                    </button>
                  );
                })}
                <span className="ms-auto text-xs font-medium text-[var(--mut)] tabular-nums">
                  صفحه {toPersianDigits(step + 1)} از {toPersianDigits(SLIDES.length)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {step > 0 && (
                  <button
                    type="button"
                    onClick={handlePrev}
                    className="inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-4 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] transition-colors whitespace-nowrap"
                  >
                    <ChevronRight className="h-4 w-4" />
                    <span>صفحه قبل</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-6 text-sm font-extrabold text-white shadow-sm hover:bg-[var(--acc-deep)] active:scale-[0.99] transition-all whitespace-nowrap"
                >
                  <span>
                    {isLast ? 'ورود و شروع کاوش در آراسته' : 'ادامه به صفحه بعد'}
                  </span>
                  <ChevronLeft className="h-4 w-4" />
                </button>

                {isLast && (
                  <button
                    type="button"
                    onClick={() => onComplete('provider')}
                    className="inline-flex min-h-[52px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--card)] px-5 text-xs font-bold text-[var(--ink)] hover:border-[var(--pro)] transition-colors whitespace-nowrap"
                  >
                    <Briefcase className="h-4 w-4 text-[var(--pro)]" />
                    <span>ورود سرویس‌دهنده</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Visual Editorial Showcase Column */}
          <div className="order-1 flex lg:order-2 lg:col-span-6">
            <div className="relative flex min-h-[280px] w-full overflow-hidden rounded-3xl border border-[var(--line)] plum-gradient sm:min-h-[380px] lg:min-h-[540px]">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={current.id}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 1.03 }
                  }
                  animate={{ opacity: 1, scale: 1 }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.98 }
                  }
                  transition={{ duration: 0.35, ease: 'easeOut' }}
                  className="relative h-full w-full"
                >
                  <img
                    src={current.imageUrl}
                    alt={current.imageAlt}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />

                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1B1220]/90 via-[#1B1220]/25 to-transparent" />

                  <div className="absolute inset-x-4 bottom-4 sm:inset-x-6 sm:bottom-6 rounded-2xl border border-white/15 bg-[#1B1220]/70 p-4 text-white backdrop-blur-md">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold text-[#00D170]">
                        {current.imageCaptionTitle}
                      </span>
                      <span className="text-[11px] text-white/70 tabular-nums">
                        {current.stepNumber} · آراسته
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-white/90">
                      {current.imageCaptionDetail}
                    </p>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
