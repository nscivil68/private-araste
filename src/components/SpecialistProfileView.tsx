import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Calendar,
  CalendarOff,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  ImageOff,
  Paintbrush,
  Quote,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { isSafeMediaUrl } from '../lib/studioHelpers';
import type { StudioDynamicContext, StudioViewerContext } from '../lib/studioProCatalog';
import { AUDIENCE_LABEL, formatToman, getJalaaliDateFull, toPersianDigits, WEEKDAYS_FA } from '../shared/fa';
import { formatJalaliLongDay, getPersianWeekdayIndex, getTehranTodayYmd } from '../shared/jalali';
import type {
  PortfolioItem,
  ProviderService,
  PublicProviderCard,
  PublicStaffMember,
  Review,
  StudioPublicConfig,
  WorkingHour,
} from '../shared/types';
import { BeforeAfterSlider } from './BeforeAfterSlider';
import { StudioTemplateLayout } from './StudioTemplateLayout';

const MONOGRAM_TONES = [
  'bg-[#EAE5DC] text-[#4A3F31] dark:bg-[#2F2A22] dark:text-[#E5DACB]',
  'bg-[#DFE9E2] text-[#234733] dark:bg-[#1E3126] dark:text-[#BFE0CA]',
  'bg-[#E1E6EE] text-[#2C3B52] dark:bg-[#202938] dark:text-[#C5D2E6]',
  'bg-[#EFE5DE] text-[#5B3B2B] dark:bg-[#35261F] dark:text-[#EED3C5]',
  'bg-[#E6EAE0] text-[#39452B] dark:bg-[#282E22] dark:text-[#D2DCC4]',
  'bg-[#EAE3E9] text-[#493447] dark:bg-[#2E232D] dark:text-[#E2CFE0]',
] as const;

export function toSafeExternalHref(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function getSpecialistShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'متخصص';
  if (parts[0] === 'دکتر' && parts.length >= 2) {
    return `${parts[0]} ${parts[1]}`;
  }
  return parts[0];
}

function getPersianInitials(fullName: string): string {
  const cleaned = fullName.trim().replace(/^دکتر\s+/u, '');
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'آ';
  if (parts.length === 1) return parts[0].slice(0, 1);
  return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`;
}

function hashToneIndex(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return h % MONOGRAM_TONES.length;
}

export function ResilientPhoto({
  src,
  alt,
  className = '',
  fallbackLabel,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const safeSrc = src && isSafeMediaUrl(src) ? src : null;

  if (!safeSrc || failed) {
    return (
      <div
        role="img"
        aria-label={alt || fallbackLabel || 'تصویر در دسترس نیست'}
        className={`flex flex-col items-center justify-center gap-2 bg-[var(--surface)] text-[var(--mut)] select-none ${className}`}
      >
        <ImageOff className="h-6 w-6 opacity-50" />
        {fallbackLabel && <span className="px-3 text-center text-[11px] opacity-75">{fallbackLabel}</span>}
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function SpecialistAvatar({
  name,
  avatarUrl,
  className = 'h-12 w-12 rounded-2xl',
  textClassName = 'text-sm',
}: {
  name: string;
  avatarUrl?: string;
  className?: string;
  textClassName?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  const hasRealPhoto = Boolean(avatarUrl && isSafeMediaUrl(avatarUrl) && !failed);

  if (hasRealPhoto && avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`object-cover object-top bg-[var(--surface)] border border-[var(--line)] shrink-0 ${className}`}
      />
    );
  }

  const tone = MONOGRAM_TONES[hashToneIndex(name || 'specialist')];
  const initials = getPersianInitials(name);

  return (
    <div
      aria-label={name}
      className={`flex items-center justify-center font-bold tracking-tight border border-[var(--line)] select-none shrink-0 ${tone} ${className} ${textClassName}`}
    >
      {initials}
    </div>
  );
}

export function StarRow({ rating, sizeClass = 'h-3.5 w-3.5' }: { rating: number; sizeClass?: string }) {
  const rounded = Math.round(rating);
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`امتیاز ${toPersianDigits(rating.toFixed(1))} از ۵`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${sizeClass} ${
            n <= rounded ? 'fill-[#E59D10] text-[#E59D10]' : 'text-[var(--gray04)]'
          }`}
        />
      ))}
    </span>
  );
}

export interface LightboxItem {
  id: string;
  imageUrl: string;
  beforeImageUrl?: string;
  afterImageUrl?: string;
  title: string;
  caption?: string;
  categoryLabel?: string;
  staffId?: string;
  staffName?: string;
  serviceId?: string;
}

export function MediaLightbox({
  items,
  index,
  onClose,
  onChangeIndex,
  onSelectStaff,
  onBookService,
}: {
  items: LightboxItem[];
  index: number;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
  onSelectStaff?: (staffId: string) => void;
  onBookService?: (serviceId?: string, staffId?: string) => void;
}) {
  const total = items.length;
  const safeIndex = total > 0 ? ((index % total) + total) % total : 0;
  const current = items[safeIndex];

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (total > 1 && e.key === 'ArrowLeft') {
        e.preventDefault();
        onChangeIndex((safeIndex + 1) % total);
      } else if (total > 1 && e.key === 'ArrowRight') {
        e.preventDefault();
        onChangeIndex((safeIndex - 1 + total) % total);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, onChangeIndex, safeIndex, total]);

  if (!current) return null;

  const isBeforeAfter = Boolean(
    current.beforeImageUrl &&
      current.afterImageUrl &&
      isSafeMediaUrl(current.beforeImageUrl) &&
      isSafeMediaUrl(current.afterImageUrl)
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={current.title || 'نمایش بزرگ تصویر'}
      className="fixed inset-0 z-[60] flex flex-col bg-[#0B0E13]/95 text-white backdrop-blur-md"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5 text-xs text-white/80 min-w-0">
          <span className="font-semibold tabular-nums whitespace-nowrap shrink-0">
            {toPersianDigits(safeIndex + 1)} از {toPersianDigits(total)}
          </span>
          {current.categoryLabel && (
            <>
              <span aria-hidden="true" className="text-white/40">
                ·
              </span>
              <span className="truncate">{current.categoryLabel}</span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن گالری"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white hover:bg-white/15 transition-colors shrink-0"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Center Stage */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-5 sm:px-16">
        {total > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((safeIndex - 1 + total) % total)}
            aria-label="تصویر قبلی"
            className="absolute start-3 sm:start-5 z-10 flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-black/50 text-white hover:bg-black/80 transition-colors"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        <div className="flex max-h-full w-full max-w-4xl items-center justify-center">
          {isBeforeAfter ? (
            <div className="w-full max-w-2xl rounded-2xl bg-[var(--card)] p-3 text-start shadow-2xl">
              <BeforeAfterSlider
                beforeUrl={current.beforeImageUrl!}
                afterUrl={current.afterImageUrl!}
                title={current.title}
              />
            </div>
          ) : (
            <ResilientPhoto
              src={current.imageUrl}
              alt={current.title}
              fallbackLabel="تصویر قابل نمایش نیست"
              className="max-h-[62vh] sm:max-h-[68vh] w-auto max-w-full rounded-2xl object-contain shadow-2xl"
            />
          )}
        </div>

        {total > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((safeIndex + 1) % total)}
            aria-label="تصویر بعدی"
            className="absolute end-3 sm:end-5 z-10 flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-black/50 text-white hover:bg-black/80 transition-colors"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Caption & Actions */}
      <div className="border-t border-white/10 bg-black/40 px-4 py-4 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h3 className="text-sm sm:text-base font-bold text-white">{current.title}</h3>
              {current.caption && <p className="text-xs sm:text-sm text-white/75 leading-relaxed">{current.caption}</p>}
              {current.staffName && (
                <div className="text-xs text-white/70 pt-0.5">
                  <span>اجرا توسط </span>
                  {current.staffId && onSelectStaff ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectStaff(current.staffId!);
                      }}
                      className="font-semibold text-[#6EE7A0] hover:underline"
                    >
                      {current.staffName}
                    </button>
                  ) : (
                    <span className="font-semibold text-white">{current.staffName}</span>
                  )}
                </div>
              )}
            </div>

            {onBookService && (current.serviceId || current.staffId) && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBookService(current.serviceId, current.staffId);
                }}
                className="rounded-xl bg-[#1F9D55] hover:bg-[#25B562] px-5 py-2.5 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                رزرو این خدمت
              </button>
            )}
          </div>

          {total > 1 && (
            <div className="hidden sm:flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
              {items.map((item, idx) => (
                <button
                  key={`${item.id}-${idx}`}
                  type="button"
                  onClick={() => onChangeIndex(idx)}
                  aria-label={`نمایش تصویر ${toPersianDigits(idx + 1)}`}
                  className={`h-12 w-16 overflow-hidden rounded-lg border-2 transition-all shrink-0 ${
                    idx === safeIndex
                      ? 'border-[#3BD279] opacity-100'
                      : 'border-transparent opacity-55 hover:opacity-90'
                  }`}
                >
                  <ResilientPhoto src={item.imageUrl} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function RatingBreakdownBars({
  ratingAvg,
  totalRatingCount,
  reviews,
  activeStarFilter,
  onSelectStar,
  ratingSelector,
  compact = false,
}: {
  ratingAvg: number;
  totalRatingCount: number;
  reviews: Review[];
  activeStarFilter: number | null;
  onSelectStar?: (star: number | null) => void;
  ratingSelector?: (review: Review) => number;
  compact?: boolean;
}) {
  const counts = useMemo(() => {
    const map: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of reviews) {
      const val = ratingSelector ? ratingSelector(r) : r.rating;
      const bucket = Math.min(5, Math.max(1, Math.round(val))) as 1 | 2 | 3 | 4 | 5;
      map[bucket] += 1;
    }
    return map;
  }, [reviews, ratingSelector]);

  const sampleTotal = reviews.length;

  return (
    <div
      className={`rounded-2xl border border-[var(--line)] bg-[var(--card)] ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
      }`}
    >
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
        <div className="sm:col-span-4 flex sm:flex-col items-center sm:items-start justify-between sm:justify-center gap-2 border-b sm:border-b-0 sm:border-e border-[var(--line)] pb-4 sm:pb-0 sm:pe-6">
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-extrabold tracking-tight text-[var(--ink)] tabular-nums">
              {toPersianDigits(ratingAvg.toFixed(1))}
            </span>
            <span className="text-xs text-[var(--mut)]">از ۵</span>
          </div>
          <div className="space-y-1 text-end sm:text-start">
            <StarRow rating={ratingAvg} sizeClass="h-4 w-4" />
            <div className="text-xs text-[var(--mut)] tabular-nums">
              بر اساس {toPersianDigits(totalRatingCount.toLocaleString('en-US'))} امتیاز ثبت‌شده
            </div>
          </div>
        </div>

        <div className="sm:col-span-8 space-y-2">
          {([5, 4, 3, 2, 1] as const).map((star) => {
            const count = counts[star];
            const pct = sampleTotal > 0 ? Math.round((count / sampleTotal) * 100) : 0;
            const isActive = activeStarFilter === star;
            const clickable = Boolean(onSelectStar && count > 0);
            return (
              <button
                key={star}
                type="button"
                disabled={!clickable && !isActive}
                onClick={() => onSelectStar?.(isActive ? null : star)}
                className={`group flex w-full items-center gap-3 rounded-lg px-2 py-1 text-xs transition-colors ${
                  isActive
                    ? 'bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]'
                    : clickable
                    ? 'hover:bg-[var(--surface)] text-[var(--ink)]'
                    : 'text-[var(--mut)] cursor-default'
                }`}
              >
                <span className="w-12 text-start font-semibold tabular-nums whitespace-nowrap shrink-0">
                  {toPersianDigits(star)} ستاره
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface)]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isActive ? 'bg-[#14723B] dark:bg-[#3BD279]' : 'bg-[#E59D10]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-8 text-end tabular-nums text-[11px] text-[var(--mut)] shrink-0">
                  {toPersianDigits(count)}
                </span>
              </button>
            );
          })}

          {sampleTotal > 0 && totalRatingCount > sampleTotal && (
            <p className="pt-1 text-[11px] text-[var(--mut)] tabular-nums">
              توزیع بالا بر اساس {toPersianDigits(sampleTotal)} نظر متنی منتشرشده نمایش داده می‌شود.
            </p>
          )}
          {sampleTotal === 0 && (
            <p className="pt-1 text-[11px] text-[var(--mut)]">
              هنوز نظر متنی منتشر نشده است؛ امتیاز کل حاصل نظرسنجی پس از نوبت‌های تکمیل‌شده است.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

interface SpecialistProfileViewProps {
  provider: PublicProviderCard;
  staff: PublicStaffMember;
  services: ProviderService[];
  portfolio: PortfolioItem[];
  reviews: Review[];
  workingHours: WorkingHour[];
  onBack: () => void;
  onStartBooking: (service?: ProviderService, staffId?: string) => void;
  onOpenLightbox: (items: LightboxItem[], startIndex: number) => void;
  onSelectOtherStaff?: (staffId: string) => void;
  studio?: StudioPublicConfig;
  viewer?: StudioViewerContext;
  onStudioAction?: (action: string) => void;
  onEditInStudio?: (target: string) => void;
}

export function SpecialistProfileView({
  provider,
  staff,
  services,
  portfolio,
  reviews,
  workingHours,
  onBack,
  onStartBooking,
  onOpenLightbox,
  onSelectOtherStaff,
  studio,
  viewer,
  onStudioAction,
  onEditInStudio,
}: SpecialistProfileViewProps) {
  const matchedServices = useMemo(() => {
    if (!staff.serviceIds || staff.serviceIds.length === 0) return services;
    const filtered = services.filter((s) => staff.serviceIds!.includes(s.id));
    return filtered.length > 0 ? filtered : services;
  }, [services, staff.serviceIds]);

  const staffPortfolio = useMemo(
    () => portfolio.filter((pf) => pf.staffId === staff.id),
    [portfolio, staff.id]
  );

  const relatedSalonPortfolio = useMemo(() => {
    if (staffPortfolio.length > 0) return [];
    const ids = new Set(matchedServices.map((s) => s.id));
    return portfolio.filter((pf) => pf.staffId !== staff.id && (!pf.serviceId || ids.has(pf.serviceId))).slice(0, 6);
  }, [portfolio, staff.id, staffPortfolio.length, matchedServices]);

  const staffReviews = useMemo(
    () => reviews.filter((r) => r.staffId === staff.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [reviews, staff.id]
  );

  const [tab, setTab] = useState<'portfolio' | 'reviews' | 'services' | 'credentials'>(() =>
    staffPortfolio.length > 0 ? 'portfolio' : staffReviews.length > 0 ? 'reviews' : 'services'
  );
  const [portfolioCategory, setPortfolioCategory] = useState<string>('all');
  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [reviewSort, setReviewSort] = useState<'newest' | 'highest'>('newest');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setPortfolioCategory('all');
    setStarFilter(null);
    setReviewSort('newest');
    setTab(staffPortfolio.length > 0 ? 'portfolio' : staffReviews.length > 0 ? 'reviews' : 'services');
  }, [staff.id, staffPortfolio.length, staffReviews.length]);

  const portfolioCategories = useMemo(() => {
    const labels = Array.from(
      new Set(staffPortfolio.map((p) => p.categoryLabel?.trim()).filter((v): v is string => Boolean(v)))
    );
    return labels;
  }, [staffPortfolio]);

  const visiblePortfolio = useMemo(() => {
    if (portfolioCategory === 'all') return staffPortfolio;
    return staffPortfolio.filter((p) => p.categoryLabel === portfolioCategory);
  }, [staffPortfolio, portfolioCategory]);

  const visibleReviews = useMemo(() => {
    const filtered =
      starFilter === null
        ? staffReviews
        : staffReviews.filter((r) => Math.round(r.staffRating ?? r.rating) === starFilter);
    return [...filtered].sort((a, b) => {
      if (reviewSort === 'highest') {
        return (b.staffRating ?? b.rating) - (a.staffRating ?? a.rating);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [staffReviews, starFilter, reviewSort]);

  const todayYmd = useMemo(() => getTehranTodayYmd(), []);
  const todayWeekday = useMemo(() => getPersianWeekdayIndex(todayYmd), [todayYmd]);
  const upcomingOffDates = useMemo(
    () => (staff.offDates || []).filter((d) => d >= todayYmd).sort(),
    [staff.offDates, todayYmd]
  );

  const minPrice = useMemo(() => {
    if (matchedServices.length === 0) return null;
    return Math.min(...matchedServices.map((s) => s.priceMin));
  }, [matchedServices]);

  const shortName = getSpecialistShortName(staff.name);
  const completedCount = staff.completedBookings ?? Math.max(staff.ratingCount * 3, 45);
  const repeatPct = staff.repeatClientPct ?? 82;
  const responseMin = staff.responseTimeMin ?? 15;

  const toLightboxItems = (items: PortfolioItem[]): LightboxItem[] =>
    items.map((pf) => ({
      id: pf.id,
      imageUrl: pf.imageUrl,
      beforeImageUrl: pf.beforeImageUrl,
      afterImageUrl: pf.afterImageUrl,
      title: pf.title,
      caption: pf.caption,
      categoryLabel: pf.categoryLabel,
      staffId: pf.staffId,
      staffName: pf.staffName,
      serviceId: pf.serviceId,
    }));

  const handleShare = async () => {
    try {
      await navigator.clipboard?.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const specTpl = studio?.systemTemplates?.specialist_profile;
  const specCtx: StudioDynamicContext = {
    brandName: studio?.theme.brandName || 'آراسته',
    provider: {
      id: provider.id,
      name: provider.displayName,
      neighborhood: provider.neighborhood,
      rating: String(provider.ratingAvg ?? 0),
      reviewCount: String(provider.ratingCount ?? 0),
      category: provider.type,
    },
    staff: {
      id: staff.id,
      name: staff.name,
      title: staff.title,
      rating: String(staff.ratingAvg ?? provider.ratingAvg ?? 0),
      reviewCount: String(staff.ratingCount ?? 0),
      experience: String(staff.yearsExperience ?? 0),
      bookings: String(staff.completedBookings ?? 0),
    },
  };

  return (
    <div className="min-h-full bg-[var(--bg)] pb-24 lg:pb-16">
      {/* Header Bar (scrolls on mobile, sticky on desktop) */}
      <header className="relative lg:sticky lg:top-0 z-30 border-b border-[var(--line)] bg-[var(--card)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface)] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowRight className="h-4 w-4" />
            <span className="max-w-[160px] sm:max-w-[260px] truncate">بازگشت به {provider.displayName}</span>
          </button>

          <div className="hidden md:flex flex-col items-center min-w-0">
            <span className="text-sm font-bold text-[var(--ink)] truncate">{staff.name}</span>
            <span className="text-[11px] text-[var(--mut)] truncate">{staff.title}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onEditInStudio && (
              <button
                type="button"
                onClick={() => onEditInStudio('tpl:specialist_profile')}
                className="hidden md:inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#4338CA] px-3 text-xs font-bold text-white hover:bg-[#3730A3] transition-colors whitespace-nowrap shrink-0"
              >
                <Paintbrush className="h-3.5 w-3.5" />
                <span>ویرایش قالب</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleShare}
              aria-label="کپی لینک پروفایل متخصص"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--line)] px-3 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface)] transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="h-4 w-4 text-[#14723B] dark:text-[#5BE08F]" /> : <Share2 className="h-4 w-4" />}
              <span className="hidden sm:inline">{copied ? 'کپی شد' : 'اشتراک‌گذاری'}</span>
            </button>
            <button
              type="button"
              onClick={() => onStartBooking(matchedServices[0], staff.id)}
              className="hidden sm:inline-flex items-center gap-2 rounded-xl bg-[#167D42] hover:bg-[#126836] dark:bg-[#3BD279] dark:hover:bg-[#4FDE8A] px-4 py-2.5 text-xs font-bold text-white dark:text-[#081A10] transition-colors whitespace-nowrap shrink-0"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>رزرو نوبت</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 space-y-8">
        <StudioTemplateLayout
          blocks={specTpl?.enabled ? specTpl.blocks : undefined}
          defaultOrder={['SlotSpecialistHero', 'SlotSpecialistKpis', 'SlotSpecialistTabs']}
          studio={studio}
          dynamicContext={specCtx}
          viewer={viewer}
          pageKey="tpl:specialist_profile"
          onAction={(act) => {
            if (act === 'book') onStartBooking(matchedServices[0], staff.id);
            else onStudioAction?.(act);
          }}
          customBlockWrapperClass="my-4"
          slots={{
            SlotSpecialistHero: () => (
              <div className="space-y-8">
        {/* Editorial Split Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          <div className="lg:col-span-8 flex flex-col sm:flex-row items-start gap-5 sm:gap-7">
            <SpecialistAvatar
              name={staff.name}
              avatarUrl={staff.avatarUrl}
              className="h-28 w-28 sm:h-40 sm:w-40 rounded-3xl shadow-sm"
              textClassName="text-3xl sm:text-4xl"
            />

            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#14723B] dark:text-[#5BE08F]">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>{provider.displayName}</span>
                <span aria-hidden="true" className="text-[var(--mut)]">
                  ·
                </span>
                <span>عضو تیم تأییدشده</span>
              </div>

              <div className="space-y-1">
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[var(--ink)] text-balance">
                  {staff.name}
                </h1>
                <p className="text-sm sm:text-base font-medium text-[var(--mut)]">{staff.title}</p>
              </div>

              {staff.bio && (
                <p className="text-sm sm:text-[15px] leading-7 text-[var(--ink)]/90 max-w-2xl">{staff.bio}</p>
              )}

              {staff.specialties && staff.specialties.length > 0 && (
                <p className="text-xs leading-6 text-[var(--mut)]">
                  <span className="font-bold text-[var(--ink)]">حوزه‌های تخصصی: </span>
                  {staff.specialties.join(' · ')}
                </p>
              )}
            </div>
          </div>

          {/* Desktop Quick Booking Column */}
          <aside className="hidden lg:block lg:col-span-4 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4 shadow-[var(--shadow-sm)]">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-[var(--mut)]">شروع تعرفه خدمات</span>
              <span className="text-xl font-extrabold text-[var(--ink)] tabular-nums">
                {minPrice !== null ? formatToman(minPrice) : 'توافقی'}
              </span>
            </div>

            <div className="divide-y divide-[var(--line)] border-y border-[var(--line)] text-xs">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[var(--mut)]">تعداد خدمات فعال</span>
                <span className="font-semibold text-[var(--ink)] tabular-nums">
                  {toPersianDigits(matchedServices.length)} خدمت
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[var(--mut)]">میانگین پاسخ‌گویی</span>
                <span className="font-semibold text-[var(--ink)] tabular-nums">
                  حدود {toPersianDigits(responseMin)} دقیقه
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[var(--mut)]">محل پذیرش</span>
                <span className="font-semibold text-[var(--ink)]">{provider.neighborhood}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onStartBooking(matchedServices[0], staff.id)}
              className="w-full rounded-xl bg-[#167D42] hover:bg-[#126836] dark:bg-[#3BD279] dark:hover:bg-[#4FDE8A] py-3.5 text-sm font-bold text-white dark:text-[#081A10] transition-colors"
            >
              رزرو نوبت با {shortName}
            </button>

            <p className="text-[11px] leading-5 text-[var(--mut)] text-center">
              لغو رایگان تا {toPersianDigits(provider.cancelPolicyHours)} ساعت قبل · یادآوری پیامکی پیش از نوبت
            </p>
          </aside>
        </section>

        {/* Featured Quote (soft editorial block, no left/right accent bar) */}
        {staff.featuredQuote && (
          <blockquote className="flex items-start gap-3.5 rounded-2xl bg-[var(--bg-soft)] px-5 py-4 sm:px-6 sm:py-5 max-w-4xl">
            <Quote className="h-5 w-5 text-[var(--mut)] opacity-60 shrink-0 mt-0.5" />
            <p className="text-sm leading-7 text-[var(--ink)]/90 italic">«{staff.featuredQuote}»</p>
          </blockquote>
        )}

              </div>
            ),
            SlotSpecialistKpis: () => (
        /* 4-Column KPI Strip */
        <section
          aria-label="شاخص‌های عملکرد متخصص"
          className="grid grid-cols-2 lg:grid-cols-4 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--card)]"
        >
          <div className="p-4 sm:p-5 space-y-1.5 border-e border-b lg:border-b-0 border-[var(--line)]">
            <div className="text-xs text-[var(--mut)]">امتیاز مراجعان</div>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                {toPersianDigits(staff.ratingAvg.toFixed(1))}
              </span>
              <StarRow rating={staff.ratingAvg} sizeClass="h-3.5 w-3.5" />
            </div>
            <div className="text-[11px] text-[var(--mut)] tabular-nums">
              از {toPersianDigits(staff.ratingCount)} نظر ثبت‌شده
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-1.5 border-b lg:border-b-0 lg:border-e border-[var(--line)]">
            <div className="text-xs text-[var(--mut)]">سابقه تخصصی</div>
            <div className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
              {staff.yearsExperience ? `${toPersianDigits(staff.yearsExperience)} سال` : 'تخصصی'}
            </div>
            <div className="text-[11px] text-[var(--mut)]">
              {staff.certifications?.length
                ? `${toPersianDigits(staff.certifications.length)} مدرک و گواهی ثبت‌شده`
                : 'احراز صلاحیت‌شده در آراسته'}
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-1.5 border-e border-[var(--line)]">
            <div className="text-xs text-[var(--mut)]">نوبت‌های انجام‌شده</div>
            <div className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
              {toPersianDigits(completedCount.toLocaleString('en-US'))}+
            </div>
            <div className="text-[11px] text-[var(--mut)] tabular-nums">
              {toPersianDigits(staffPortfolio.length)} نمونه‌کار اختصاصی
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-1.5">
            <div className="text-xs text-[var(--mut)]">بازگشت مجدد مراجعان</div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                {toPersianDigits(repeatPct)}٪
              </span>
              <span className="text-[11px] text-[var(--mut)] tabular-nums">
                پاسخ ~{toPersianDigits(responseMin)} دقیقه
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface)]">
              <div
                className="h-full rounded-full bg-[#167D42] dark:bg-[#3BD279]"
                style={{ width: `${Math.min(100, Math.max(20, repeatPct))}%` }}
              />
            </div>
          </div>
        </section>

            ),
            SlotSpecialistTabs: () => (
              <div className="space-y-8">
        {/* Underline Tabs */}
        <nav aria-label="بخش‌های پروفایل متخصص" className="flex items-center gap-6 overflow-x-auto no-scrollbar border-b border-[var(--line)]">
          {[
            { id: 'portfolio', label: `نمونه‌کارها (${toPersianDigits(staffPortfolio.length)})` },
            { id: 'reviews', label: `نظرات مراجعان (${toPersianDigits(staffReviews.length)})` },
            { id: 'services', label: `خدمات و تعرفه (${toPersianDigits(matchedServices.length)})` },
            { id: 'credentials', label: 'سوابق و برنامه' },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`-mb-px border-b-2 pb-3.5 text-sm transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[var(--ink)] font-bold text-[var(--ink)]'
                    : 'border-transparent font-medium text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Tab: Portfolio */}
        {tab === 'portfolio' && (
          <section className="space-y-6">
            {provider.maxRiskTier === 3 && (
              <div className="flex items-start gap-2.5 rounded-2xl bg-[var(--status-ok-bg)] px-4 py-3.5 text-xs text-[var(--status-ok-ink)]">
                <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  مطابق ضوابط نظام پزشکی، نمایش تصاویر قبل و بعد برای خدمات پزشکی سطح ۳ در این گالری محدود شده است.
                </span>
              </div>
            )}

            {staffPortfolio.length > 0 ? (
              <>
                {portfolioCategories.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setPortfolioCategory('all')}
                      className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        portfolioCategory === 'all'
                          ? 'bg-[var(--ink)] text-[var(--card)]'
                          : 'border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--surface)]'
                      }`}
                    >
                      همه ({toPersianDigits(staffPortfolio.length)})
                    </button>
                    {portfolioCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setPortfolioCategory(cat)}
                        className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          portfolioCategory === cat
                            ? 'bg-[var(--ink)] text-[var(--card)]'
                            : 'border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--surface)]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {visiblePortfolio.map((pf, idx) =>
                    pf.beforeImageUrl && pf.afterImageUrl ? (
                      <div key={pf.id} className="space-y-2">
                        <BeforeAfterSlider beforeUrl={pf.beforeImageUrl} afterUrl={pf.afterImageUrl} title={pf.title} />
                        {pf.caption && <p className="text-xs leading-relaxed text-[var(--mut)]">{pf.caption}</p>}
                      </div>
                    ) : (
                      <figure key={pf.id} className="group space-y-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenLightbox(toLightboxItems(visiblePortfolio), idx)}
                          className="relative block aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] text-start"
                        >
                          <ResilientPhoto
                            src={pf.imageUrl}
                            alt={pf.title}
                            fallbackLabel="نمونه‌کار"
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                          />
                          {pf.mediaKind === 'video' && (
                            <span className="absolute bottom-2.5 start-2.5 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white tabular-nums">
                              ویدیو · {toPersianDigits(pf.durationSec || 30)} ثانیه
                            </span>
                          )}
                        </button>
                        <figcaption className="space-y-1 px-0.5">
                          <div className="text-sm font-bold text-[var(--ink)]">{pf.title}</div>
                          {pf.caption && (
                            <p className="text-xs leading-relaxed text-[var(--mut)] line-clamp-2">{pf.caption}</p>
                          )}
                        </figcaption>
                      </figure>
                    )
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-6">
                <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg-soft)] p-6 text-center space-y-1.5">
                  <p className="text-sm font-semibold text-[var(--ink)]">
                    نمونه‌کار اختصاصی با نام {staff.name} هنوز بارگذاری نشده است.
                  </p>
                  <p className="text-xs text-[var(--mut)]">
                    بسیاری از پرونده‌های درمانی به درخواست مراجعه‌کننده به‌صورت خصوصی نگهداری می‌شوند.
                  </p>
                </div>

                {relatedSalonPortfolio.length > 0 && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-bold text-[var(--ink)]">
                        نمونه‌کارهای مرتبط در {provider.displayName}
                      </h2>
                      <span className="text-xs text-[var(--mut)]">نمونه‌کار تیم مرکز</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      {relatedSalonPortfolio.map((pf, idx) => (
                        <figure key={pf.id} className="group space-y-2">
                          <button
                            type="button"
                            onClick={() => onOpenLightbox(toLightboxItems(relatedSalonPortfolio), idx)}
                            className="block aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)]"
                          >
                            <ResilientPhoto
                              src={pf.imageUrl}
                              alt={pf.title}
                              fallbackLabel="نمونه‌کار مرکز"
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                            />
                          </button>
                          <figcaption className="space-y-0.5 px-0.5">
                            <div className="text-sm font-bold text-[var(--ink)]">{pf.title}</div>
                            <div className="text-xs text-[var(--mut)]">
                              نمونه‌کار {provider.displayName}
                              {pf.staffName && pf.staffId && onSelectOtherStaff && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <button
                                    type="button"
                                    onClick={() => onSelectOtherStaff(pf.staffId!)}
                                    className="font-semibold text-[#14723B] dark:text-[#5BE08F] hover:underline"
                                  >
                                    {pf.staffName}
                                  </button>
                                </>
                              )}
                            </div>
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Tab: Reviews */}
        {tab === 'reviews' && (
          <section className="space-y-6">
            <RatingBreakdownBars
              ratingAvg={staff.ratingAvg}
              totalRatingCount={staff.ratingCount}
              reviews={staffReviews}
              activeStarFilter={starFilter}
              onSelectStar={setStarFilter}
              ratingSelector={(r) => r.staffRating ?? r.rating}
            />

            {staffReviews.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setStarFilter(null)}
                    className={`rounded-xl px-3.5 py-2 font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      starFilter === null
                        ? 'bg-[var(--ink)] text-[var(--card)]'
                        : 'border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--surface)]'
                    }`}
                  >
                    همه ({toPersianDigits(staffReviews.length)})
                  </button>
                  {starFilter !== null && (
                    <button
                      type="button"
                      onClick={() => setStarFilter(null)}
                      className="rounded-xl border border-[var(--line)] px-3 py-2 font-semibold text-[var(--mut)] hover:text-[var(--ink)] whitespace-nowrap shrink-0"
                    >
                      فقط {toPersianDigits(starFilter)} ستاره ×
                    </button>
                  )}
                </div>

                <select
                  value={reviewSort}
                  onChange={(e) => setReviewSort(e.target.value as 'newest' | 'highest')}
                  aria-label="مرتب‌سازی نظرات"
                  className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)]"
                >
                  <option value="newest">جدیدترین نظرات</option>
                  <option value="highest">بالاترین امتیاز</option>
                </select>
              </div>
            )}

            {visibleReviews.length === 0 ? (
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg-soft)] p-8 text-center text-sm text-[var(--mut)]">
                {staffReviews.length === 0
                  ? 'هنوز نظر متنی برای این متخصص منتشر نشده است. دیدگاه‌ها تنها پس از انجام نوبت واقعی ثبت می‌شوند.'
                  : 'نظری با این فیلتر امتیازی یافت نشد.'}
              </div>
            ) : (
              <div className="divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--card)]">
                {visibleReviews.map((rev) => {
                  const score = rev.staffRating ?? rev.rating;
                  return (
                    <article key={rev.id} className="p-5 sm:p-6 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-bold text-[var(--ink)]">{rev.customerName}</span>
                            <span aria-hidden="true" className="text-[var(--mut)]">
                              ·
                            </span>
                            <span className="text-xs font-medium text-[#14723B] dark:text-[#5BE08F]">
                              رزرو تأییدشده
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--mut)] tabular-nums">
                            {getJalaaliDateFull(rev.createdAt)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <StarRow rating={score} sizeClass="h-3.5 w-3.5" />
                          <span className="text-xs font-bold text-[var(--ink)] tabular-nums">
                            {toPersianDigits(score.toFixed(1))}
                          </span>
                        </div>
                      </div>

                      <p className="text-sm leading-7 text-[var(--ink)]/95">{rev.comment}</p>

                      {rev.reply && (
                        <div className="rounded-xl bg-[var(--bg-soft)] px-4 py-3 text-xs leading-6 text-[var(--mut)]">
                          <span className="font-bold text-[var(--ink)]">پاسخ {provider.displayName}: </span>
                          {rev.reply}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Tab: Services */}
        {tab === 'services' && (
          <section className="divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--card)]">
            {matchedServices.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--mut)]">
                خدمتی برای این متخصص ثبت نشده است.
              </div>
            ) : (
              matchedServices.map((srv) => (
                <div
                  key={srv.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:px-6"
                >
                  <div className="space-y-1.5 min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-[var(--ink)]">{srv.title}</h3>
                    {srv.description && (
                      <p className="text-xs leading-6 text-[var(--mut)] max-w-2xl">{srv.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--mut)] pt-0.5">
                      <span>{AUDIENCE_LABEL[srv.audience]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{toPersianDigits(srv.durationMin)} دقیقه</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {srv.deliveryMode === 'at_customer'
                          ? 'در محل شما'
                          : srv.deliveryMode === 'both'
                          ? 'در مرکز یا محل شما'
                          : 'در محل مرکز'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-start sm:text-end">
                      <div className="text-sm sm:text-base font-extrabold text-[var(--ink)] tabular-nums">
                        {formatToman(srv.priceMin)}
                      </div>
                      {srv.priceMax > srv.priceMin && (
                        <div className="text-[11px] text-[var(--mut)] tabular-nums">
                          تا {formatToman(srv.priceMax)}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartBooking(srv, staff.id)}
                      className="rounded-xl bg-[#167D42] hover:bg-[#126836] dark:bg-[#3BD279] dark:hover:bg-[#4FDE8A] px-4 py-2.5 text-xs font-bold text-white dark:text-[#081A10] transition-colors whitespace-nowrap shrink-0"
                    >
                      رزرو با {shortName}
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {/* Tab: Credentials & Schedule */}
        {tab === 'credentials' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-6">
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
                  <Award className="h-4 w-4 text-[#14723B] dark:text-[#5BE08F]" />
                  <span>مدارک، دوره‌ها و گواهینامه‌ها</span>
                </div>
                {staff.certifications && staff.certifications.length > 0 ? (
                  <ul className="divide-y divide-[var(--line)] text-sm text-[var(--ink)]">
                    {staff.certifications.map((cert, i) => (
                      <li key={`${cert}-${i}`} className="flex items-start gap-2.5 py-3 first:pt-0 last:pb-0">
                        <Sparkles className="h-4 w-4 text-[var(--mut)] shrink-0 mt-1" />
                        <span className="leading-6">{cert}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[var(--mut)] leading-6">
                    صلاحیت حرفه‌ای این متخصص توسط مدیریت {provider.displayName} و تیم بررسی آراسته تأیید شده است.
                  </p>
                )}
              </div>

              {staff.specialties && staff.specialties.length > 0 && (
                <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 space-y-3">
                  <h3 className="text-sm font-bold text-[var(--ink)]">مهارت‌ها و حوزه‌های تمرکز</h3>
                  <p className="text-sm leading-7 text-[var(--mut)]">{staff.specialties.join(' · ')}</p>
                </div>
              )}

              {staff.languages && staff.languages.length > 0 && (
                <div className="flex items-center gap-3 rounded-2xl border border-[var(--line)] bg-[var(--card)] px-5 py-4 text-sm">
                  <Globe className="h-4 w-4 text-[var(--mut)] shrink-0" />
                  <span className="font-semibold text-[var(--ink)]">زبان‌های مشاوره:</span>
                  <span className="text-[var(--mut)]">{staff.languages.join(' · ')}</span>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
                  <Clock className="h-4 w-4 text-[#14723B] dark:text-[#5BE08F]" />
                  <span>ساعات فعالیت مرکز</span>
                </div>
                <div className="divide-y divide-[var(--line)] text-xs">
                  {WEEKDAYS_FA.map((dayName, idx) => {
                    const wh = workingHours.find((w) => w.weekday === idx);
                    const isToday = idx === todayWeekday;
                    return (
                      <div
                        key={dayName}
                        className={`flex items-center justify-between py-2.5 ${
                          isToday ? 'font-bold text-[var(--ink)]' : 'text-[var(--mut)]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span>{dayName}</span>
                          {isToday && (
                            <span className="text-[11px] text-[#14723B] dark:text-[#5BE08F]">(امروز)</span>
                          )}
                        </span>
                        <span className="tabular-nums">
                          {!wh || wh.isOff
                            ? 'تعطیل'
                            : `${toPersianDigits(wh.startTime)} تا ${toPersianDigits(wh.endTime)}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] leading-5 text-[var(--mut)]">
                  ساعات دقیق آزاد {shortName} به‌صورت زنده در مرحله انتخاب زمان رزرو نمایش داده می‌شود.
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
                  <CalendarOff className="h-4 w-4 text-[var(--mut)]" />
                  <span>روزهای مرخصی پیش‌رو</span>
                </div>
                {upcomingOffDates.length === 0 ? (
                  <p className="text-xs text-[var(--mut)]">
                    در حال حاضر روز مرخصی ثبت‌شده‌ای در تقویم پیش‌رو وجود ندارد.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--line)] text-xs text-[var(--ink)]">
                    {upcomingOffDates.map((d) => (
                      <li key={d} className="py-2 first:pt-0 last:pb-0 tabular-nums">
                        {formatJalaliLongDay(d)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        )}
              </div>
            ),
          }}
        />
      </main>

      {/* Mobile Sticky Bottom Booking Bar (only sticky bar on mobile) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-[68px] border-t border-[var(--line)] bg-[var(--card)]/95 px-4 backdrop-blur-md">
        <div className="flex h-full items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] text-[var(--mut)] truncate">شروع تعرفه {shortName}</div>
            <div className="text-sm font-extrabold text-[var(--ink)] tabular-nums">
              {minPrice !== null ? formatToman(minPrice) : 'توافقی'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onStartBooking(matchedServices[0], staff.id)}
            className="rounded-xl bg-[#167D42] hover:bg-[#126836] dark:bg-[#3BD279] dark:text-[#081A10] px-5 py-3 text-xs font-bold text-white whitespace-nowrap shrink-0"
          >
            رزرو با {shortName}
          </button>
        </div>
      </div>
    </div>
  );
}
