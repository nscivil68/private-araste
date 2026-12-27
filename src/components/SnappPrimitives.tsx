import { useEffect, type ReactNode } from 'react';
import {
  Award,
  Bell,
  Briefcase,
  CalendarCheck2,
  ChevronLeft,
  Compass,
  CreditCard,
  Gift,
  Heart,
  HelpCircle,
  MapPin,
  Moon,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { triggerTapHaptic } from '../lib/feedback';
import { getDefaultAvatarUrl } from '../shared/avatars';
import { BOOKING_STATUS_LABEL, formatToman, getJalaaliDayLabel, toPersianDigits } from '../shared/fa';
import type { Booking, GeoPoint, User } from '../shared/types';
import { ProBadge3D, Tactile3DSprite } from './ArastehIcons3D';
import type { AccountSubTab } from './CustomerBookingsView';

export interface TehranNeighborhoodPreset {
  id: string;
  label: string;
  subtitle: string;
  point: GeoPoint;
}

export const TEHRAN_NEIGHBORHOODS: TehranNeighborhoodPreset[] = [
  { id: 'vanak', label: 'ونک و ملاصدرا', subtitle: 'مرکز کلینیک‌ها', point: { lat: 35.7575, lng: 51.41 } },
  { id: 'jordan', label: 'جردن و الهیه', subtitle: 'شمال تهران', point: { lat: 35.7855, lng: 51.422 } },
  { id: 'saadat', label: 'سعادت‌آباد', subtitle: 'شمال‌غرب', point: { lat: 35.7815, lng: 51.374 } },
  { id: 'shahrak', label: 'شهرک غرب', subtitle: 'فاز ۱ تا ۶', point: { lat: 35.7602, lng: 51.3665 } },
  { id: 'tehranpars', label: 'تهرانپارس', subtitle: 'شرق تهران', point: { lat: 35.7365, lng: 51.531 } },
];

export function ShimmerBlock({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`snapp-shimmer rounded-[22px] ${className}`} />;
}

export function ProviderCardShimmer() {
  return (
    <div className="overflow-hidden rounded-[22px] border border-[var(--line)] bg-[var(--card)]">
      <ShimmerBlock className="aspect-[4/3] w-full rounded-none" />
      <div className="space-y-3 p-4">
        <ShimmerBlock className="h-4 w-2/3 rounded-lg" />
        <ShimmerBlock className="h-3 w-full rounded-lg" />
        <div className="flex items-center justify-between pt-2">
          <ShimmerBlock className="h-3 w-24 rounded-lg" />
          <ShimmerBlock className="h-3 w-20 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export function HomeShimmer() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 space-y-3.5">
          <ShimmerBlock className="h-12 w-full rounded-[14px]" />
          <ShimmerBlock className="h-[60px] w-full rounded-[16px]" />
          <div className="grid grid-cols-3 gap-3 rounded-[24px] bg-[var(--tray)] p-3">
            <ShimmerBlock className="h-24 rounded-[18px]" />
            <ShimmerBlock className="h-24 rounded-[18px]" />
            <ShimmerBlock className="h-24 rounded-[18px]" />
          </div>
          <div className="grid grid-cols-4 gap-3">
            <ShimmerBlock className="h-[74px] rounded-[18px]" />
            <ShimmerBlock className="h-[74px] rounded-[18px]" />
            <ShimmerBlock className="h-[74px] rounded-[18px]" />
            <ShimmerBlock className="h-[74px] rounded-[18px]" />
          </div>
        </div>
        <ShimmerBlock className="lg:col-span-6 h-48 lg:h-auto min-h-[200px] rounded-[20px]" />
      </div>
      <div className="flex gap-4 overflow-hidden">
        <ShimmerBlock className="h-[68px] w-[68px] shrink-0 rounded-full" />
        <ShimmerBlock className="h-[68px] w-[68px] shrink-0 rounded-full" />
        <ShimmerBlock className="h-[68px] w-[68px] shrink-0 rounded-full" />
        <ShimmerBlock className="h-[68px] w-[68px] shrink-0 rounded-full" />
        <ShimmerBlock className="h-[68px] w-[68px] shrink-0 rounded-full" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <ShimmerBlock className="h-44 rounded-[18px]" />
        <ShimmerBlock className="h-44 rounded-[18px]" />
        <ShimmerBlock className="h-44 rounded-[18px]" />
      </div>
    </div>
  );
}

export type WeakTone = 'ok' | 'warn' | 'err' | 'ai' | 'neutral';

export function WeakStatusBadge({
  tone = 'ok',
  children,
  className = '',
}: {
  tone?: WeakTone;
  children: ReactNode;
  className?: string;
}) {
  const styles: Record<WeakTone, string> = {
    ok: 'bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]',
    warn: 'bg-[var(--status-warn-bg)] text-[var(--status-warn-ink)]',
    err: 'bg-[var(--status-err-bg)] text-[var(--status-err-ink)]',
    ai: 'bg-[var(--status-ai-bg)] text-[var(--status-ai-ink)]',
    neutral: 'bg-[var(--surface)] text-[var(--mut)]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${styles[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export interface IconCellProps {
  icon: typeof Award;
  iconTone?: WeakTone | 'pro';
  leadingNode?: ReactNode;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  onClick?: () => void;
  divided?: boolean;
}

export function IconCell({
  icon: Icon,
  iconTone = 'ok',
  leadingNode,
  title,
  subtitle,
  trailing,
  onClick,
  divided = true,
}: IconCellProps) {
  const iconToneMap: Record<NonNullable<IconCellProps['iconTone']>, string> = {
    ok: 'bg-[var(--status-ok-bg)] text-[var(--primary)]',
    warn: 'bg-[var(--status-warn-bg)] text-[var(--status-warn-ink)]',
    err: 'bg-[var(--status-err-bg)] text-[var(--danger)]',
    ai: 'bg-[var(--status-ai-bg)] text-[var(--ai)]',
    neutral: 'bg-[var(--surface)] text-[var(--ink)]',
    pro: 'bg-[#00A399]/15 text-[var(--pro)]',
  };

  return (
    <button
      type="button"
      onClick={() => {
        triggerTapHaptic(6);
        onClick?.();
      }}
      className={`group flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-start transition-colors hover:bg-[var(--bg-soft)] active:bg-[var(--surface)] ${
        divided ? 'border-b border-[var(--line)] last:border-b-0' : ''
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        {leadingNode ? (
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--tray)]">
            {leadingNode}
          </div>
        ) : (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${iconToneMap[iconTone]}`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
        <div className="min-w-0">
          <div className="truncate text-sm font-bold text-[var(--ink)]">{title}</div>
          {subtitle && <div className="mt-0.5 truncate text-xs text-[var(--mut)]">{subtitle}</div>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {trailing}
        <ChevronLeft className="h-4 w-4 text-[var(--mut)] transition-transform duration-200 group-hover:-translate-x-0.5" />
      </div>
    </button>
  );
}

interface BookingStateCardProps {
  user: User | null;
  activeBooking: Booking | null;
  selectedNeighborhood: TehranNeighborhoodPreset;
  onSelectNeighborhood: (preset: TehranNeighborhoodPreset) => void;
  onOpenBookings: () => void;
  onQuickExplore: (mode: 'nearby' | 'at_customer') => void;
}

export function BookingStateCard({
  user,
  activeBooking,
  selectedNeighborhood,
  onSelectNeighborhood,
  onOpenBookings,
  onQuickExplore,
}: BookingStateCardProps) {
  if (user && activeBooking) {
    const tone: WeakTone =
      activeBooking.status === 'confirmed'
        ? 'ok'
        : activeBooking.status === 'pending'
        ? 'warn'
        : 'neutral';

    return (
      <section className="rounded-[18px] bg-[var(--card)] p-4 sm:p-5 snapp-card-shadow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[var(--status-ok-bg)]">
              <Tactile3DSprite name="booking" className="h-10 w-10" shadowClass="w-6 h-1.5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[var(--mut)]">وضعیت نوبت فعال شما</span>
                <WeakStatusBadge tone={tone}>{BOOKING_STATUS_LABEL[activeBooking.status]}</WeakStatusBadge>
              </div>
              <div className="truncate text-sm sm:text-base font-extrabold text-[var(--ink)]">
                {activeBooking.serviceTitle} · {activeBooking.providerName}
              </div>
              <div className="text-xs text-[var(--mut)] tabular-nums">
                {getJalaaliDayLabel(activeBooking.date)} ساعت {toPersianDigits(activeBooking.startTime)} ·{' '}
                {formatToman(activeBooking.priceSnapshot)}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBookings}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-white hover:bg-[var(--acc-deep)] transition-colors whitespace-nowrap shrink-0"
          >
            <span>مدیریت نوبت</span>
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-[18px] bg-[var(--card)] p-4 sm:p-5 snapp-card-shadow space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--status-ok-bg)] text-[var(--primary)]">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-extrabold text-[var(--ink)]">کجا هستید؟ انتخاب سریع محله و نوبت</div>
            <div className="text-xs text-[var(--mut)]">
              محدوده فعلی: <strong className="text-[var(--ink)]">{selectedNeighborhood.label}</strong> · پیشنهاد هوشمند بر اساس موقعیت
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onQuickExplore('nearby')}
            className="min-h-[40px] rounded-xl bg-[var(--primary)] px-3.5 text-xs font-bold text-white hover:bg-[var(--acc-deep)] transition-colors whitespace-nowrap"
          >
            مراکز نزدیک من
          </button>
          <button
            type="button"
            onClick={() => onQuickExplore('at_customer')}
            className="min-h-[40px] rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] transition-colors whitespace-nowrap"
          >
            اعزام متخصص به محل
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {TEHRAN_NEIGHBORHOODS.map((nb) => {
          const active = nb.id === selectedNeighborhood.id;
          return (
            <button
              key={nb.id}
              type="button"
              onClick={() => onSelectNeighborhood(nb)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]'
                  : 'border border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>{nb.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

interface SideDrawerProps {
  isOpen: boolean;
  user: User | null;
  isDark: boolean;
  isPartner?: boolean;
  activeBookingsCount: number;
  favoritesCount: number;
  onClose: () => void;
  onRequireAuth: () => void;
  onToggleTheme: () => void;
  onNavigateAccountTab: (tab?: AccountSubTab) => void;
  onNavigateSearch: () => void;
  onNavigateShop?: () => void;
  onNavigateProvider: () => void;
  onNavigateAdmin?: () => void;
  onReplaySplash: () => void;
}

export function SideDrawer({
  isOpen,
  user,
  isDark,
  isPartner = false,
  activeBookingsCount,
  favoritesCount,
  onClose,
  onRequireAuth,
  onToggleTheme,
  onNavigateAccountTab,
  onNavigateSearch,
  onNavigateShop,
  onNavigateProvider,
  onNavigateAdmin,
  onReplaySplash,
}: SideDrawerProps) {
  const activeAvatar = user?.avatarUrl || getDefaultAvatarUrl(user?.gender);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-start bg-black/50 backdrop-blur-[2px]"
        >
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="منوی آراسته من"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-[360px] flex-col overflow-y-auto bg-[var(--card)] text-[var(--ink)] shadow-2xl"
          >
            {/* Header Profile (Spec §1.2) */}
            <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] p-4">
              <div className="flex items-center gap-3 min-w-0">
                {user ? (
                  <img
                    src={activeAvatar}
                    alt={user.firstName}
                    className="h-12 w-12 rounded-2xl border border-[var(--line)] object-cover shrink-0"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--status-ok-bg)] text-[var(--primary)] shrink-0">
                    <UserIcon className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate text-sm font-extrabold text-[var(--ink)]">
                    {user ? `${user.firstName} ${user.lastName}` : 'مهمان آراسته'}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      if (user) onNavigateAccountTab('profile');
                      else onRequireAuth();
                    }}
                    className="mt-0.5 text-xs font-semibold text-[var(--primary)] hover:underline"
                  >
                    {user ? 'نمایش اطلاعات کاربری' : 'ورود / عضویت با موبایل'}
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن منو"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--mut)] hover:bg-[var(--surface)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Club + Pro Priority Cards */}
            <div className="border-b border-[var(--line)]">
              <IconCell
                icon={Award}
                iconTone="ok"
                leadingNode={<Tactile3DSprite name="club" className="h-9 w-9" shadowClass="w-6 h-1" />}
                title="آراسته‌کلاب"
                subtitle="باشگاه مشتریان و تبدیل امتیاز به تخفیف"
                trailing={
                  <WeakStatusBadge tone="ok" className="tabular-nums">
                    {toPersianDigits(user?.pointsBalance ?? 0)} امتیاز
                  </WeakStatusBadge>
                }
                onClick={() => {
                  onClose();
                  onNavigateAccountTab('points');
                }}
              />
              <IconCell
                icon={Briefcase}
                iconTone="pro"
                leadingNode={<ProBadge3D className="h-10 w-10 text-xs" />}
                title={isPartner ? 'بازگشت به پنل سرویس‌دهنده' : 'ورود سرویس‌دهنده (آراسته‌پرو)'}
                subtitle={
                  isPartner
                    ? 'خروج از نمای مشتری و بازگشت به میز کار مرکز'
                    : 'پنل اختصاصی سالن‌ها، کلینیک‌ها و فروشگاه‌ها'
                }
                trailing={
                  <WeakStatusBadge tone="ok">{isPartner ? 'میز کار من' : '۶ ماه رایگان'}</WeakStatusBadge>
                }
                onClick={() => {
                  onClose();
                  onNavigateProvider();
                }}
              />
            </div>

            {/* Dynamic Safety & Verification Banner (Spec §1.2 Item 4) */}
            <div className="p-4 border-b border-[var(--line)]">
              <div className="rounded-[18px] bg-[var(--status-ok-bg)] p-3.5 text-[var(--status-ok-ink)] space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>چک‌آپ ایمنی و اصالت پزشکی آراسته</span>
                </div>
                <p className="text-[11px] leading-relaxed opacity-90">
                  تمامی مراکز سطح ۳ تحت نظارت مستقیم پزشک احراز هویت شده‌اند و خدمات زیبایی با شفافیت کامل ریسک ارائه می‌شوند.
                </p>
              </div>
            </div>

            {/* Standard IconCell Menu Rows (Spec §1.2 & §1.3) */}
            <div className="flex-1">
              <IconCell
                icon={CalendarCheck2}
                iconTone="neutral"
                leadingNode={<Tactile3DSprite name="orders" className="h-9 w-9" shadowClass="w-6 h-1" />}
                title="نوبت‌ها و سفارش‌های من"
                subtitle="پیگیری وضعیت، امتیازدهی ایموجی و تاریخچه"
                trailing={
                  activeBookingsCount > 0 ? (
                    <WeakStatusBadge tone="warn" className="tabular-nums">
                      {toPersianDigits(activeBookingsCount)} فعال
                    </WeakStatusBadge>
                  ) : null
                }
                onClick={() => {
                  onClose();
                  onNavigateAccountTab('bookings');
                }}
              />
              <IconCell
                icon={CreditCard}
                iconTone="neutral"
                title="کیف پول و اعتبار تخفیف"
                subtitle="کدهای جایزه آراسته‌کلاب و آفرهای VIP"
                onClick={() => {
                  onClose();
                  onNavigateAccountTab('points');
                }}
              />
              <IconCell
                icon={Heart}
                iconTone="neutral"
                title="مکان‌ها و مراکز منتخب"
                subtitle="مراکز ذخیره‌شده شما در تهران"
                trailing={
                  favoritesCount > 0 ? (
                    <span className="text-xs font-bold text-[var(--mut)] tabular-nums">
                      {toPersianDigits(favoritesCount)}
                    </span>
                  ) : null
                }
                onClick={() => {
                  onClose();
                  onNavigateAccountTab('favorites');
                }}
              />
              <IconCell
                icon={Gift}
                iconTone="ai"
                title="تخفیف‌ها و جایزه‌ها"
                subtitle="کدهای اختصاصی دریافت‌شده از سالن‌ها"
                onClick={() => {
                  onClose();
                  onNavigateAccountTab('points');
                }}
              />
              <IconCell
                icon={Bell}
                iconTone="neutral"
                title="پیام‌ها و اعلان‌ها"
                subtitle="یادآوری نوبت و تاییدیه‌های سالن"
                onClick={() => {
                  onClose();
                  onNavigateAccountTab('notifications');
                }}
              />
              {onNavigateShop && (
                <IconCell
                  icon={ShoppingBag}
                  iconTone="neutral"
                  leadingNode={<Tactile3DSprite name="shop" className="h-9 w-9" shadowClass="w-6 h-1" />}
                  title="فروشگاه محصولات مراقبتی"
                  subtitle="سرم‌ها و محصولات تخصصی با اصالت کالا"
                  onClick={() => {
                    onClose();
                    onNavigateShop();
                  }}
                />
              )}
              <IconCell
                icon={Compass}
                iconTone="neutral"
                title="نقشه مراکز اطراف و خدمات سیار"
                subtitle="جستجو بر اساس محله و اعزام متخصص"
                onClick={() => {
                  onClose();
                  onNavigateSearch();
                }}
              />
              <IconCell
                icon={isDark ? Sun : Moon}
                iconTone="neutral"
                title={isDark ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
                subtitle="تطبیق خودکار با استاندارد رنگ روز و شب"
                onClick={onToggleTheme}
              />
              <IconCell
                icon={Sparkles}
                iconTone="ok"
                title="معرفی سه‌صفحه‌ای آراسته"
                subtitle="مشاهده مجدد اسلایدهای راهنمای پلتفرم"
                onClick={() => {
                  onClose();
                  onReplaySplash();
                }}
              />
              {onNavigateAdmin && user?.roles.includes('admin') && (
                <IconCell
                  icon={ShieldCheck}
                  iconTone="ai"
                  title="پنل مدیریت پلتفرم"
                  subtitle="احراز هویت مراکز، مدیریت محتوا و گزارش‌ها"
                  onClick={() => {
                    onClose();
                    onNavigateAdmin();
                  }}
                />
              )}
              <IconCell
                icon={HelpCircle}
                iconTone="neutral"
                title="پشتیبانی و راهنمای رزرو"
                subtitle="شماره پشتیبانی: ۰۲۱-۸۸۰۰۴۴۲۰"
                divided={false}
                onClick={() => {
                  onClose();
                  onNavigateAccountTab('profile');
                }}
              />
            </div>

            <div className="border-t border-[var(--line)] bg-[var(--bg-soft)] px-4 py-3 text-center text-[11px] text-[var(--mut)]">
              پلتفرم زیبایی، سلامت و مدیریت سالن‌های آراسته
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
