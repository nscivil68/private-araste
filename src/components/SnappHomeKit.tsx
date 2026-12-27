import { useEffect, useState, type ReactNode } from 'react';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { triggerTapHaptic } from '../lib/feedback';
import { formatDistanceLabel, formatToman, toPersianDigits } from '../shared/fa';
import type { Product, PublicProviderCard, ServiceType } from '../shared/types';
import {
  CategoryIcon3D,
  ClubDiamond3D,
  Interactive3DTile,
  ProBadge3D,
  StopwatchBadge3D,
  Tactile3DSprite,
  getCategoryPastelDiscClass,
} from './ArastehIcons3D';
import type { AccountSubTab } from './CustomerBookingsView';

/* ==================== RESILIENT IMAGE WITH FALLBACK ==================== */

function SafeThumb({
  src,
  alt,
  className,
  fallbackLabel,
}: {
  src?: string;
  alt: string;
  className: string;
  fallbackLabel?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[var(--tray)] text-[var(--mut)] ${className}`}
        aria-label={fallbackLabel || alt}
      >
        <Sparkles className="h-6 w-6 opacity-50" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

/* ==================== SECTION HEADER ==================== */

export type AccentMarker = 'magenta' | 'green' | 'blue' | 'coral' | 'amber' | 'teal' | 'purple';

const MARKER_COLORS: Record<AccentMarker, string> = {
  magenta: 'bg-gradient-to-br from-[#FF3B9A] to-[#C8006B]',
  green: 'bg-gradient-to-br from-[#34D375] to-[#178E48]',
  blue: 'bg-gradient-to-br from-[#3B8EF3] to-[#1353B5]',
  coral: 'bg-gradient-to-br from-[#FF6464] to-[#D61F26]',
  amber: 'bg-gradient-to-br from-[#FCD34D] to-[#D99100]',
  teal: 'bg-gradient-to-br from-[#2DD4BF] to-[#00857D]',
  purple: 'bg-gradient-to-br from-[#A78BFA] to-[#623BD0]',
};

export function SnappSectionHeader({
  marker,
  title,
  subtitle,
  trailing,
}: {
  marker: AccentMarker;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`h-3.5 w-3.5 shrink-0 rounded-[4px] shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.5)] ${MARKER_COLORS[marker]}`}
          />
          <h2 className="text-[15px] sm:text-lg font-extrabold text-[var(--ink)] tracking-tight leading-snug">
            {title}
          </h2>
        </div>
        {subtitle && <p className="mt-1 text-xs text-[var(--mut)] leading-relaxed">{subtitle}</p>}
      </div>
      {trailing && <div className="shrink-0">{trailing}</div>}
    </div>
  );
}

/* ==================== LIVE CAMPAIGN COUNTDOWN (3D Stopwatch Pill) ==================== */

export function SnappCountdown({ endsAt }: { endsAt?: string }) {
  const [remainingSec, setRemainingSec] = useState<number>(0);

  useEffect(() => {
    if (!endsAt) {
      setRemainingSec(0);
      return;
    }
    const targetMs = new Date(endsAt).getTime();
    if (!Number.isFinite(targetMs)) {
      setRemainingSec(0);
      return;
    }
    const update = () => {
      const diff = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [endsAt]);

  if (remainingSec <= 0 || remainingSec > 72 * 3600) return null;

  const hrs = String(Math.floor(remainingSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((remainingSec % 3600) / 60)).padStart(2, '0');
  const secs = String(remainingSec % 60).padStart(2, '0');

  return (
    <div
      dir="ltr"
      aria-label="زمان باقی‌مانده پیشنهاد"
      className="inline-flex items-center gap-2 rounded-full bg-[var(--tray)] pe-3 ps-1 py-0.5 text-xs font-extrabold text-[var(--ink)] tabular-nums"
    >
      <StopwatchBadge3D className="h-7 w-7" />
      <span className="inline-flex items-center gap-1">
        <span>{toPersianDigits(hrs)}</span>
        <span className="text-[var(--mut)]">:</span>
        <span>{toPersianDigits(mins)}</span>
        <span className="text-[var(--mut)]">:</span>
        <span className="text-[var(--danger)]">{toPersianDigits(secs)}</span>
      </span>
    </div>
  );
}

/* ==================== MAIN BANNER CAROUSEL ==================== */

export interface CarouselSlide {
  id: string;
  kicker?: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  ctaLabel: string;
  onAction: () => void;
}

export function SnappBannerCarousel({ slides }: { slides: CarouselSlide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = slides.length;
  const safeIndex = count > 0 ? index % count : 0;
  const active = slides[safeIndex];

  useEffect(() => {
    if (count <= 1 || paused) return;
    const reduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % count);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  if (!active) return null;

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative overflow-hidden rounded-[20px] snapp-card-shadow bg-[#141A24] min-h-[178px] sm:min-h-[214px] lg:h-full select-none"
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={active.id}
          initial={{ opacity: 0.25 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0.25 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          onClick={() => {
            triggerTapHaptic(6);
            active.onAction();
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              active.onAction();
            }
          }}
          className="group relative h-full min-h-[178px] sm:min-h-[214px] w-full cursor-pointer flex items-center"
        >
          <SafeThumb
            src={active.imageUrl}
            alt={active.title}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-l from-[#101620]/92 via-[#101620]/62 to-[#101620]/18"
          />

          <div className="relative z-10 w-full px-5 pt-5 pb-10 sm:px-7 sm:pt-7 sm:pb-12 max-w-[78%] sm:max-w-[68%] space-y-2 text-white">
            {active.kicker && (
              <div className="text-[11px] font-bold text-[#6EE7A0]">{active.kicker}</div>
            )}
            <h3 className="text-base sm:text-xl lg:text-[26px] font-extrabold leading-snug [text-wrap:balance]">
              {active.title}
            </h3>
            <p className="text-xs sm:text-sm text-white/85 line-clamp-2 leading-relaxed">
              {active.subtitle}
            </p>
            <div className="pt-1.5">
              <span className="inline-flex min-h-[36px] items-center justify-center rounded-xl bg-white px-4 py-1.5 text-xs font-extrabold text-[#1F2430] shadow-sm transition-transform duration-150 group-hover:scale-[1.03] whitespace-nowrap">
                {active.ctaLabel}
              </span>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      {count > 1 && (
        <>
          <div className="hidden lg:flex items-center gap-1.5 absolute bottom-3.5 end-4 z-20">
            <button
              type="button"
              aria-label="اسلاید قبلی"
              onClick={() => {
                triggerTapHaptic(6);
                setIndex((prev) => (prev - 1 + count) % count);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm hover:bg-black/65 transition-transform active:scale-90"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="اسلاید بعدی"
              onClick={() => {
                triggerTapHaptic(6);
                setIndex((prev) => (prev + 1) % count);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm hover:bg-black/65 transition-transform active:scale-90"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="absolute bottom-3 inset-x-0 z-20 flex justify-center pointer-events-none">
            <div className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-white/30 dark:bg-black/45 px-2.5 py-1.5 backdrop-blur-sm">
              {slides.map((s, idx) => {
                const isActive = idx === safeIndex;
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`نمایش اسلاید ${toPersianDigits(idx + 1)}`}
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => {
                      triggerTapHaptic(5);
                      setIndex(idx);
                    }}
                    className={`h-1.5 w-1.5 rounded-full bg-white transition-transform duration-200 ${
                      isActive ? 'scale-125 opacity-100' : 'opacity-50 hover:opacity-80'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ==================== HORIZONTAL PROVIDER DEAL CARD ==================== */

export function SnappProviderDealCard({
  provider,
  onOpen,
  className = '',
}: {
  provider: PublicProviderCard;
  onOpen: (provider: PublicProviderCard) => void;
  className?: string;
}) {
  const minPrice = provider.services.reduce<number | null>(
    (acc, srv) => (acc === null || srv.priceMin < acc ? srv.priceMin : acc),
    null
  );
  const leadService = provider.services[0]?.title;
  const distText = formatDistanceLabel(provider.distanceM);

  return (
    <button
      type="button"
      onClick={() => {
        triggerTapHaptic(6);
        onOpen(provider);
      }}
      className={`group flex flex-col justify-between overflow-hidden rounded-[18px] bg-[var(--card)] snapp-card-shadow text-start transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 active:scale-[0.98] ${className}`}
    >
      <div className="flex w-full items-start gap-3.5 p-3.5">
        <div className="h-[92px] w-[92px] shrink-0 overflow-hidden rounded-[14px] bg-[var(--tray)]">
          <SafeThumb
            src={provider.coverUrl || provider.avatarUrl}
            alt={provider.displayName}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
          <h3 className="text-[13px] sm:text-sm font-extrabold text-[var(--ink)] leading-snug line-clamp-2">
            {provider.displayName}
          </h3>
          <p className="text-xs text-[var(--mut)] truncate">
            {leadService || provider.neighborhood}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--mut)] tabular-nums">
            <span className="inline-flex items-center gap-0.5 font-bold text-[var(--ink)]">
              <Star className="h-3.5 w-3.5 fill-[#F5B400] text-[#F5B400]" />
              {toPersianDigits(provider.ratingAvg.toFixed(1))}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{provider.neighborhood}</span>
            {distText && (
              <>
                <span aria-hidden="true">·</span>
                <span>{distText}</span>
              </>
            )}
            {provider.supportsAtCustomer && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[var(--primary)]">اعزام سیار</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex w-full items-center justify-between gap-2 border-t border-[var(--line)]/65 px-3.5 py-2.5">
        <div className="flex items-baseline gap-1.5 min-w-0 tabular-nums">
          {minPrice !== null ? (
            <>
              <span className="text-[11px] font-medium text-[var(--mut)]">شروع از</span>
              <span className="truncate text-[13px] font-extrabold text-[var(--ink)]">
                {formatToman(minPrice)}
              </span>
            </>
          ) : (
            <span className="text-xs font-bold text-[var(--mut)]">مشاهده خدمات و تعرفه</span>
          )}
        </div>
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--primary)] text-[var(--primary)] transition-colors group-hover:bg-[var(--primary)] group-hover:text-white"
        >
          <ChevronLeft className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
        </span>
      </div>
    </button>
  );
}

/* ==================== HORIZONTAL PRODUCT DEAL CARD ==================== */

export function SnappProductDealCard({
  product,
  onOpen,
  className = '',
}: {
  product: Product;
  onOpen: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        triggerTapHaptic(6);
        onOpen();
      }}
      className={`group flex flex-col justify-between overflow-hidden rounded-[18px] bg-[var(--card)] snapp-card-shadow text-start transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 active:scale-[0.98] ${className}`}
    >
      <div className="flex w-full items-start gap-3.5 p-3.5">
        <div className="h-[92px] w-[92px] shrink-0 overflow-hidden rounded-[14px] bg-[var(--tray)]">
          <SafeThumb
            src={product.imageUrl}
            alt={product.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
          <h3 className="text-[13px] sm:text-sm font-extrabold text-[var(--ink)] leading-snug line-clamp-2">
            {product.title}
          </h3>
          <p className="text-xs text-[var(--mut)] truncate">{product.brand}</p>
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--mut)] truncate">
            <span className="truncate">{product.sellerName}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{product.categoryName}</span>
          </div>
        </div>
      </div>

      <div className="flex w-full items-center justify-between gap-2 border-t border-[var(--line)]/65 px-3.5 py-2.5">
        <span className="truncate text-[13px] font-extrabold text-[var(--ink)] tabular-nums">
          {formatToman(product.price)}
        </span>
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--primary)] text-[var(--primary)] transition-colors group-hover:bg-[var(--primary)] group-hover:text-white"
        >
          <ChevronLeft className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
        </span>
      </div>
    </button>
  );
}

/* ==================== SPLIT FEATURE PROMO CARD ==================== */

export function SnappSplitPromoCard({
  bannerClass,
  headline,
  subline,
  imageUrl,
  imageAlt,
  icon,
  iconBgClass = 'bg-[var(--tray)]',
  footerText,
  ctaLabel,
  onAction,
}: {
  bannerClass: string;
  headline: string;
  subline: string;
  imageUrl: string;
  imageAlt: string;
  icon: ReactNode;
  iconBgClass?: string;
  footerText: string;
  ctaLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-[18px] bg-[var(--card)] snapp-card-shadow">
      <div
        className={`relative flex min-h-[136px] sm:min-h-[154px] items-center justify-between gap-4 overflow-hidden px-5 py-5 sm:px-6 text-white ${bannerClass}`}
      >
        <div className="min-w-0 space-y-1.5">
          <h3 className="text-base sm:text-xl font-extrabold leading-snug [text-wrap:balance]">
            {headline}
          </h3>
          <p className="text-xs text-white/90 leading-relaxed line-clamp-2">{subline}</p>
        </div>
        <div className="h-24 w-28 sm:h-28 sm:w-36 shrink-0 overflow-hidden rounded-2xl shadow-lg ring-2 ring-white/25">
          <SafeThumb
            src={imageUrl}
            alt={imageAlt}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between gap-3 bg-[var(--card)] px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.45)] ${iconBgClass}`}
          >
            {icon}
          </div>
          <span className="text-xs sm:text-[13px] font-bold text-[var(--ink)] leading-snug line-clamp-2">
            {footerText}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            triggerTapHaptic(8);
            onAction();
          }}
          className="min-h-[40px] shrink-0 rounded-xl border border-[var(--primary)] px-4 py-2 text-xs font-extrabold text-[var(--primary)] transition-all duration-150 hover:bg-[var(--primary)] hover:text-white active:scale-95 whitespace-nowrap"
        >
          {ctaLabel}
        </button>
      </div>
    </div>
  );
}

/* ==================== CLUB REWARD CARD ==================== */

export interface ClubRewardTier {
  id: string;
  title: string;
  discountLabel: string;
  pointsCost: number;
  bannerClass: string;
  emblemClass: string;
  imageUrl: string;
}

export const ARASTEH_CLUB_TIERS: ClubRewardTier[] = [
  {
    id: 'voucher-150',
    title: 'کد تخفیف ۱۵۰ هزار تومانی خدمات',
    discountLabel: '۱۵۰٬۰۰۰ تومان تخفیف',
    pointsCost: 200,
    bannerClass: 'snapp-banner-amber',
    emblemClass: 'bg-gradient-to-br from-[#FDE047] to-[#D97706] text-[#1F2430] shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.7),0_4px_10px_rgba(217,119,6,0.3)]',
    imageUrl: '/src/assets/images/product_serum_luxury_1797239265661.jpg',
  },
  {
    id: 'voucher-300',
    title: 'کد تخفیف ۳۰۰ هزار تومانی رزرو',
    discountLabel: '۳۰۰٬۰۰۰ تومان تخفیف',
    pointsCost: 350,
    bannerClass: 'snapp-banner-green',
    emblemClass: 'bg-gradient-to-br from-[#4ADE80] to-[#15803D] text-white shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.55),0_4px_10px_rgba(21,128,61,0.3)]',
    imageUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
  },
  {
    id: 'voucher-500',
    title: 'کد تخفیف ۵۰۰ هزار تومانی ویژه',
    discountLabel: '۵۰۰٬۰۰۰ تومان تخفیف',
    pointsCost: 550,
    bannerClass: 'snapp-banner-plum',
    emblemClass: 'bg-gradient-to-br from-[#C4B5FD] to-[#6D28D9] text-white shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.55),0_4px_10px_rgba(109,40,217,0.3)]',
    imageUrl: '/src/assets/images/splash_verified_club_1797323465716.jpg',
  },
];

export function SnappClubRewardCard({
  tier,
  userLoggedIn,
  userPoints,
  onOpen,
  className = '',
}: {
  tier: ClubRewardTier;
  userLoggedIn: boolean;
  userPoints: number;
  onOpen: () => void;
  className?: string;
}) {
  const canRedeem = userLoggedIn && userPoints >= tier.pointsCost;
  const hint = canRedeem
    ? 'امتیاز کافی برای دریافت کد'
    : userLoggedIn
    ? `${toPersianDigits(tier.pointsCost - userPoints)} امتیاز تا دریافت کد`
    : 'با هر نوبت موفق امتیاز بگیرید';

  return (
    <button
      type="button"
      onClick={() => {
        triggerTapHaptic(6);
        onOpen();
      }}
      className={`group flex flex-col justify-between overflow-hidden rounded-[18px] bg-[var(--card)] snapp-card-shadow text-start transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 active:scale-[0.98] ${className}`}
    >
      <div className={`relative flex h-28 w-full items-center justify-between gap-3 overflow-hidden px-4 text-white ${tier.bannerClass}`}>
        <div className="space-y-1">
          <div className="text-[11px] font-bold text-white/85">جایزه آراسته‌کلاب</div>
          <div className="text-base sm:text-lg font-extrabold tabular-nums">{tier.discountLabel}</div>
        </div>
        <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl shadow-md ring-2 ring-white/25">
          <SafeThumb
            src={tier.imageUrl}
            alt={tier.title}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        </div>
      </div>

      <div className="w-full space-y-2.5 p-4">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110 group-hover:-rotate-6 ${tier.emblemClass}`}
          >
            <Award className="h-5 w-5" />
          </div>
          <div className="text-sm font-extrabold text-[var(--ink)] leading-snug line-clamp-1">
            {tier.title}
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--tray)] px-2.5 py-1.5 text-xs font-bold text-[var(--ink)] tabular-nums">
          <ClubDiamond3D className="h-4 w-4 shrink-0 transition-transform duration-300 group-hover:scale-125 group-hover:rotate-12" />
          <span>امتیاز مورد نیاز: {toPersianDigits(tier.pointsCost)}</span>
        </div>
      </div>

      <div className="flex w-full items-center justify-between gap-2 border-t border-[var(--line)]/65 px-4 py-3">
        <span className="truncate text-[11px] font-medium text-[var(--mut)] tabular-nums">{hint}</span>
        <span className="shrink-0 text-xs font-extrabold text-[var(--primary)] group-hover:underline">
          مشاهده
        </span>
      </div>
    </button>
  );
}

/* ==================== ALL SERVICES BOTTOM SHEET / MODAL ==================== */

export function AllServicesSheet({
  isOpen,
  categories,
  isAdmin,
  onClose,
  onSelectCategory,
  onNavigateSearch,
  onNavigateShop,
  onNavigateAccount,
  onNavigateProvider,
  onNavigateAdmin,
}: {
  isOpen: boolean;
  categories: ServiceType[];
  isAdmin: boolean;
  onClose: () => void;
  onSelectCategory: (categoryId?: number) => void;
  onNavigateSearch: (mode: 'nearby' | 'at_customer') => void;
  onNavigateShop: () => void;
  onNavigateAccount: (tab: AccountSubTab) => void;
  onNavigateProvider: () => void;
  onNavigateAdmin: () => void;
}) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const quickShortcuts: {
    id: string;
    label: string;
    art: ReactNode;
    onClick: () => void;
  }[] = [
    {
      id: 'map',
      label: 'نقشه و رزرو',
      art: <Tactile3DSprite name="booking" className="h-12 w-12" shadowClass="w-8 h-1.5" />,
      onClick: () => {
        onClose();
        onNavigateSearch('nearby');
      },
    },
    {
      id: 'mobile',
      label: 'اعزام سیار',
      art: <Tactile3DSprite name="mobile" className="h-12 w-12" shadowClass="w-8 h-1.5" />,
      onClick: () => {
        onClose();
        onNavigateSearch('at_customer');
      },
    },
    {
      id: 'shop',
      label: 'فروشگاه',
      art: <Tactile3DSprite name="shop" className="h-12 w-12" shadowClass="w-8 h-1.5" />,
      onClick: () => {
        onClose();
        onNavigateShop();
      },
    },
    {
      id: 'bookings',
      label: 'نوبت‌های من',
      art: <Tactile3DSprite name="orders" className="h-12 w-12" shadowClass="w-8 h-1.5" />,
      onClick: () => {
        onClose();
        onNavigateAccount('bookings');
      },
    },
    {
      id: 'club',
      label: 'آراسته‌کلاب',
      art: <Tactile3DSprite name="club" className="h-12 w-12" shadowClass="w-8 h-1.5" />,
      onClick: () => {
        onClose();
        onNavigateAccount('points');
      },
    },
    {
      id: 'pro',
      label: 'آراسته‌پرو',
      art: <ProBadge3D className="h-11 w-11 text-[13px] rounded-2xl" />,
      onClick: () => {
        onClose();
        onNavigateProvider();
      },
    },
    ...(isAdmin
      ? [
          {
            id: 'admin',
            label: 'مدیریت',
            art: (
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F43F7E] to-[#9F1239] text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.5),0_4px_10px_rgba(159,18,57,0.3)] transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3">
                <ShieldCheck className="h-5 w-5" />
              </span>
            ),
            onClick: () => {
              onClose();
              onNavigateAdmin();
            },
          },
        ]
      : []),
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 backdrop-blur-[2px]"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="همه سرویس‌های آراسته"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[84vh] overflow-y-auto rounded-t-[28px] md:rounded-[24px] bg-[var(--card)] text-[var(--ink)] shadow-2xl pb-safe"
          >
            <div className="sticky top-0 z-10 bg-[var(--card)]/95 backdrop-blur-md px-5 pt-3 pb-3.5 border-b border-[var(--line)]/70">
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[var(--line)] md:hidden" />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="snapp-fab-gradient flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm">
                    <LayoutGrid className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-[var(--ink)]">همه سرویس‌های آراسته</h2>
                    <p className="text-[11px] text-[var(--mut)]">دسترسی سریع به بخش‌ها و دسته‌بندی‌ها</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    triggerTapHaptic(6);
                    onClose();
                  }}
                  aria-label="بستن فهرست سرویس‌ها"
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--mut)] hover:bg-[var(--tray)] active:scale-90 transition-transform"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-6">
              <div className="space-y-3">
                <h3 className="text-xs font-extrabold text-[var(--mut)]">دسترسی سریع</h3>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                  {quickShortcuts.map((item) => (
                    <Interactive3DTile
                      key={item.id}
                      onClick={item.onClick}
                      className="flex flex-col items-center gap-2 rounded-2xl bg-[var(--tray)] p-3 text-center"
                    >
                      <div className="flex h-12 w-12 items-center justify-center">{item.art}</div>
                      <span className="text-[11px] font-bold text-[var(--ink)] leading-tight whitespace-nowrap">
                        {item.label}
                      </span>
                    </Interactive3DTile>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold text-[var(--mut)]">دسته‌بندی خدمات زیبایی و سلامت</h3>
                  <button
                    type="button"
                    onClick={() => {
                      triggerTapHaptic(6);
                      onClose();
                      onSelectCategory(undefined);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--primary)] hover:underline"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>نمایش همه</span>
                  </button>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-x-3 gap-y-4">
                  {categories.map((cat, idx) => (
                    <Interactive3DTile
                      key={cat.id}
                      onClick={() => {
                        onClose();
                        onSelectCategory(cat.id);
                      }}
                      className="flex flex-col items-center gap-2 text-center"
                    >
                      <div
                        className={`flex h-16 w-16 items-center justify-center rounded-full ${getCategoryPastelDiscClass(idx)}`}
                      >
                        <CategoryIcon3D icon={cat.icon} slug={cat.slug} className="h-11 w-11" />
                      </div>
                      <span className="text-[11px] font-semibold text-[var(--ink)] leading-snug line-clamp-2">
                        {cat.name}
                      </span>
                    </Interactive3DTile>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
