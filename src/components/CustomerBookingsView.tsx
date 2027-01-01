import { useEffect, useState } from 'react';
import {
  Award,
  Bell,
  BellOff,
  BellRing,
  CalendarCheck2,
  Check,
  Copy,
  CreditCard,
  Gift,
  Heart,
  HeartHandshake,
  Moon,
  RefreshCw,
  Send,
  Smartphone,
  Sparkles,
  Sun,
  User as UserIcon,
  Vibrate,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  getAlertPreferences,
  getOsNotificationPermission,
  requestOsNotificationPermission,
  setAlertPreferences,
  triggerNotificationFeedback,
} from '../lib/feedback';
import type { StudioDynamicContext, StudioViewerContext } from '../lib/studioProCatalog';
import {
  BOOKING_STATUS_LABEL,
  NOTIFICATION_REACTIONS,
  NOTIFICATION_REACTION_META,
  formatToman,
  getJalaaliDateFull,
  getJalaaliDayLabel,
  toPersianDigits,
} from '../shared/fa';
import { CUSTOMER_AVATAR_PRESETS, getDefaultAvatarUrl } from '../shared/avatars';
import { getTehranTodayJalali } from '../shared/jalali';
import type {
  AftercareCard,
  Booking,
  BookingStatus,
  CustomerStampCardItem,
  LoyaltyTier,
  NotificationItem,
  NotificationReactionEmoji,
  PointTransaction,
  ProviderCustomerOffer,
  PublicProviderCard,
  RebookReminderItem,
  RewardVoucher,
  StudioPublicConfig,
  User,
} from '../shared/types';
import { Tactile3DSprite } from './ArastehIcons3D';
import { WorkspaceAnalyticsPanel } from './WorkspaceAnalyticsPanel';
import {
  AftercareCardModal,
  CustomerAftercareSection,
  CustomerGiftCardsSection,
  CustomerStampCardsSection,
  CustomerWaitlistSection,
  RebookRemindersStrip,
} from './CustomerLoyaltySuite';
import { JalaliBirthdayFields, StampCardVisual } from './LoyaltyVisualCards';
import { MiniStampCardPreview, TEST_SMS_BANNER_EVENT } from './LiveNotificationCenter';
import { ShimmerBlock, WeakStatusBadge, type WeakTone } from './SnappPrimitives';
import { StudioTemplateLayout } from './StudioTemplateLayout';

const EMOJI_RATINGS: { value: number; emoji: string; label: string }[] = [
  { value: 1, emoji: '😞', label: 'بسیار ضعیف' },
  { value: 2, emoji: '😕', label: 'ضعیف' },
  { value: 3, emoji: '😐', label: 'متوسط' },
  { value: 4, emoji: '😊', label: 'خوب' },
  { value: 5, emoji: '🤩', label: 'عالی' },
];

const QUICK_REVIEW_CHIPS = [
  'برخورد عالی متخصص',
  'رعایت کامل بهداشت',
  'دقیق و سر وقت',
  'نتیجه فوق‌العاده',
];

interface LoyaltyResponse {
  pointsBalance: number;
  tier: LoyaltyTier;
  tierLabel: string;
  nextTierLabel: string | null;
  nextTierMin: number | null;
  progressPct: number;
  transactions: PointTransaction[];
  vouchers: RewardVoucher[];
  providerOffers?: ProviderCustomerOffer[];
  providerStreaks?: { providerId: string; providerName: string; completedVisits: number }[];
  rebookReminders?: RebookReminderItem[];
  stampCards?: CustomerStampCardItem[];
  aftercareCount?: number;
  waitlistCount?: number;
  activeGiftCardCount?: number;
  activeGiftCardBalance?: number;
  birthdayInfo?: { daysUntil: number; label: string } | null;
  catalog: {
    id: string;
    title: string;
    subtitle: string;
    discountAmount: number;
    pointsCost: number;
  }[];
}

export type AccountSubTab = 'bookings' | 'points' | 'favorites' | 'notifications' | 'profile';
type ClubSubTab = 'overview' | 'stamps' | 'gifts' | 'aftercare' | 'waitlist';

interface CustomerBookingsViewProps {
  user: User | null;
  favorites: string[];
  allProviders: PublicProviderCard[];
  isDark: boolean;
  initialTab?: AccountSubTab;
  onTabChange?: (tab: AccountSubTab) => void;
  onToggleTheme: () => void;
  onOpenProvider: (p: PublicProviderCard) => void;
  onOpenProviderById?: (providerId: string) => void;
  onQuickRebook?: (providerId: string, serviceId?: string, staffId?: string) => void;
  onRequireAuth: () => void;
  onLogout: () => void;
  onUserUpdated: (user: User) => void;
  studio?: StudioPublicConfig;
  dynamicContext?: StudioDynamicContext;
  viewer?: StudioViewerContext;
  onStudioAction?: (action: string) => void;
}

export function CustomerBookingsView({
  user,
  favorites,
  allProviders,
  isDark,
  initialTab,
  onTabChange,
  onToggleTheme,
  onOpenProvider,
  onOpenProviderById,
  onQuickRebook,
  onRequireAuth,
  onLogout,
  onUserUpdated,
  studio,
  dynamicContext,
  viewer,
  onStudioAction,
}: CustomerBookingsViewProps) {
  const [subTab, setSubTab] = useState<AccountSubTab>(initialTab || 'bookings');
  const [clubTab, setClubTab] = useState<ClubSubTab>('overview');

  const selectSubTab = (tab: AccountSubTab) => {
    setSubTab(tab);
    onTabChange?.(tab);
  };
  const [orderFilter, setOrderFilter] = useState<'all' | BookingStatus>('all');
  const [accountLoading, setAccountLoading] = useState(false);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [aftercareCards, setAftercareCards] = useState<AftercareCard[]>([]);
  const [activeAftercareModal, setActiveAftercareModal] = useState<AftercareCard | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loyalty, setLoyalty] = useState<LoyaltyResponse | null>(null);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<Booking | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || getDefaultAvatarUrl(user?.gender));
  const [birthMonth, setBirthMonth] = useState<number | ''>(user?.birthMonth || '');
  const [birthDay, setBirthDay] = useState<number | ''>(user?.birthDay || '');
  const [birthYear, setBirthYear] = useState<number | ''>(user?.birthYear || '');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [alertPrefs, setAlertPrefsState] = useState(() => getAlertPreferences());
  const [osPerm, setOsPerm] = useState<NotificationPermission | 'unsupported'>(() => getOsNotificationPermission());
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [reactingId, setReactingId] = useState<string | null>(null);
  const [markingAllRead, setMarkingAllRead] = useState(false);

  const loadAccountData = () => {
    if (!user) return;
    setAccountLoading(true);
    Promise.all([
      apiFetch<{ items: Booking[] }>('/bookings?role=customer')
        .then((res) => setBookings(res.items))
        .catch(() => {}),
      apiFetch<{ items: NotificationItem[] }>('/notifications')
        .then((res) => setNotifications(res.items))
        .catch(() => {}),
      apiFetch<{ items: AftercareCard[] }>('/loyalty/aftercare')
        .then((res) => setAftercareCards(res.items || []))
        .catch(() => {}),
      apiFetch<LoyaltyResponse>('/loyalty/me')
        .then((res) => {
          setLoyalty(res);
          if (typeof res.pointsBalance === 'number' && res.pointsBalance !== user.pointsBalance) {
            onUserUpdated({ ...user, pointsBalance: res.pointsBalance });
          }
        })
        .catch(() => {}),
    ]).finally(() => setAccountLoading(false));
  };

  useEffect(() => {
    if (initialTab) setSubTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    loadAccountData();
    setFirstName(user?.firstName || '');
    setLastName(user?.lastName || '');
    setAvatarUrl(user?.avatarUrl || getDefaultAvatarUrl(user?.gender));
    setBirthMonth(user?.birthMonth || '');
    setBirthDay(user?.birthDay || '');
    setBirthYear(user?.birthYear || '');
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    const onLiveNotifs = () => {
      apiFetch<{ items: NotificationItem[] }>('/notifications')
        .then((res) => setNotifications(res.items || []))
        .catch(() => {});
    };
    window.addEventListener('arasteh:notifications-updated', onLiveNotifs);
    return () => window.removeEventListener('arasteh:notifications-updated', onLiveNotifs);
  }, [user?.id]);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg py-16 px-4 text-center space-y-4">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[var(--tray)]">
          <Tactile3DSprite
            name={subTab === 'points' ? 'club' : 'orders'}
            className="h-16 w-16"
            shadowClass="w-10 h-2"
          />
        </div>
        <h2 className="text-xl font-extrabold text-[var(--ink)]">
          {subTab === 'points' ? 'باشگاه امتیاز و تخفیف‌های آراسته‌کلاب' : 'حساب کاربری و باشگاه امتیاز آراسته'}
        </h2>
        <p className="text-sm text-[var(--mut)]">
          {subTab === 'points'
            ? 'با هر نوبت موفق امتیاز بگیرید و آن‌ها را به کدهای تخفیف نقدی و پیشنهادهای VIP تبدیل کنید.'
            : 'برای مشاهده تاریخچه رزروها، دریافت امتیاز با هر نوبت، تبدیل امتیاز به کد تخفیف و مدیریت علاقه‌مندی‌ها وارد شوید.'}
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="min-h-[48px] rounded-xl bg-[var(--primary)] px-6 text-sm font-bold text-white hover:bg-[var(--acc-deep)] transition-colors"
        >
          ورود با شماره موبایل
        </button>
      </div>
    );
  }

  const handleCancelBooking = async (bookingId: string) => {
    try {
      await apiFetch(`/bookings/${bookingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled', reason: 'لغو توسط مراجعه‌کننده' }),
      });
      triggerNotificationFeedback('no');
      loadAccountData();
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'خطا در لغو نوبت');
    }
  };

  const handleToggleReminder = async (bk: Booking) => {
    const nextEnabled = bk.smsReminderEnabled === false;
    try {
      const res = await apiFetch<{ booking: Booking }>(`/bookings/${bk.id}/reminder`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      setFeedbackMsg(
        nextEnabled
          ? res.booking.smsReminderStatus === 'scheduled'
            ? 'یادآوری پیامکی ۱ روز قبل برای این نوبت فعال و زمان‌بندی شد.'
            : 'یادآوری فعال شد (به دلیل فاصله کمتر از ۲۴ ساعت تا نوبت، ارسال خودکار ۲۴ ساعته رد شد).'
          : 'یادآوری پیامکی این نوبت غیرفعال شد.'
      );
      loadAccountData();
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'خطا در تغییر تنظیم یادآوری');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    try {
      const res = await apiFetch<{ pointsAwarded?: number }>(`/bookings/${reviewTarget.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment }),
      });
      setReviewTarget(null);
      setReviewComment('');
      setFeedbackMsg(
        res.pointsAwarded
          ? `نظر شما ثبت شد و ${toPersianDigits(res.pointsAwarded)} امتیاز آراسته‌کلاب دریافت کردید.`
          : 'نظر شما با موفقیت ثبت شد.'
      );
      triggerNotificationFeedback('ok');
      loadAccountData();
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'خطا در ثبت نظر');
    }
  };

  const handleRedeemReward = async (rewardId: string) => {
    setRedeemingId(rewardId);
    setFeedbackMsg(null);
    try {
      const res = await apiFetch<{ voucher: RewardVoucher; pointsBalance: number }>('/loyalty/redeem', {
        method: 'POST',
        body: JSON.stringify({ rewardId }),
      });
      setFeedbackMsg(`کد جایزه «${res.voucher.code}» به ارزش ${formatToman(res.voucher.discountAmount)} صادر شد و در رزرو قابل استفاده است.`);
      triggerNotificationFeedback('ok');
      onUserUpdated({ ...user, pointsBalance: res.pointsBalance });
      loadAccountData();
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'خطا در دریافت کد جایزه');
    } finally {
      setRedeemingId(null);
    }
  };

  const handleCopyCode = (code: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const hasBirthday = Boolean(birthMonth && birthDay);
      const res = await apiFetch<{ user: User }>('/me', {
        method: 'PATCH',
        body: JSON.stringify({
          firstName,
          lastName,
          avatarUrl,
          birthMonth: hasBirthday ? Number(birthMonth) : null,
          birthDay: hasBirthday ? Number(birthDay) : null,
          birthYear: hasBirthday && birthYear ? Number(birthYear) : null,
        }),
      });
      onUserUpdated(res.user);
      loadAccountData();
      setFeedbackMsg('اطلاعات، تاریخ تولد و تصویر پروفایل با موفقیت ذخیره شد.');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'خطا در ذخیره پروفایل');
    }
  };

  const favProviders = allProviders.filter((p) => favorites.includes(p.id));
  const pointsCount = loyalty?.pointsBalance ?? user.pointsBalance ?? 0;
  const activeAvatar = user.avatarUrl || getDefaultAvatarUrl(user.gender);
  const activeCreditToman = (loyalty?.vouchers || [])
    .filter((v) => v.status === 'active')
    .reduce((sum, v) => sum + v.discountAmount, 0);

  const customerCompleted = bookings.filter((booking) => booking.status === 'completed');
  const customerCommitted = bookings.filter(
    (booking) => booking.status === 'confirmed' || booking.status === 'pending'
  );
  const customerTotalSpent = customerCompleted.reduce(
    (sum, booking) => sum + booking.priceSnapshot + booking.travelFee,
    0
  );
  const customerMonthKey = getTehranTodayJalali().ymd.slice(0, 7);
  const customerMonthSpent = customerCompleted
    .filter((booking) => booking.date.startsWith(customerMonthKey))
    .reduce((sum, booking) => sum + booking.priceSnapshot + booking.travelFee, 0);
  const customerMonthPlan = customerMonthSpent + customerCommitted
    .filter((booking) => booking.date.startsWith(customerMonthKey))
    .reduce((sum, booking) => sum + booking.priceSnapshot + booking.travelFee, 0);
  const customerSpendTrend = bookings
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-8)
    .map((booking) => ({ label: booking.date.slice(5), value: booking.priceSnapshot + booking.travelFee }));

  const filteredBookings =
    orderFilter === 'all' ? bookings : bookings.filter((b) => b.status === orderFilter);

  const getBookingTone = (status: BookingStatus): WeakTone => {
    if (status === 'confirmed' || status === 'completed') return 'ok';
    if (status === 'pending') return 'warn';
    if (status === 'cancelled' || status === 'rejected') return 'err';
    return 'neutral';
  };

  const accountTpl = studio?.systemTemplates?.customer_account;
  const accountCtx: StudioDynamicContext = {
    ...dynamicContext,
    user: {
      ...dynamicContext?.user,
      name: `${user.firstName} ${user.lastName}`.trim(),
      mobile: user.mobile,
    },
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 space-y-6">
      <StudioTemplateLayout
        blocks={accountTpl?.enabled ? accountTpl.blocks : undefined}
        defaultOrder={['SlotCustomerAccount']}
        studio={studio}
        dynamicContext={accountCtx}
        viewer={viewer}
        pageKey="tpl:customer_account"
        onAction={onStudioAction}
        onOpenProvider={onOpenProviderById}
        customBlockWrapperClass="my-4"
        slots={{
          SlotCustomerAccount: () => (
            <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5 shadow-[var(--shadow-sm)]">
        <div className="flex items-center gap-3.5">
          <img
            src={activeAvatar}
            alt={user.firstName}
            className="h-14 w-14 rounded-2xl border border-[var(--line)] object-cover bg-[var(--surface)] shrink-0"
          />
          <div>
            <h1 className="text-xl font-extrabold text-[var(--ink)]">
              {user.firstName} {user.lastName}
            </h1>
            <p className="text-xs text-[var(--mut)] mt-0.5 tabular-nums">
              {toPersianDigits(user.mobile)} · {user.gender === 'female' ? 'حساب بانوان' : 'حساب آقایان'} ·{' '}
              <button
                type="button"
                onClick={() => selectSubTab('points')}
                className="font-bold text-[var(--primary)] hover:underline"
              >
                {toPersianDigits(pointsCount)} امتیاز ({loyalty?.tierLabel || 'برنزی'})
              </button>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--line)] px-3 text-xs font-semibold text-[var(--ink)] hover:border-[var(--primary)]"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span>{isDark ? 'حالت روز' : 'حالت شب'}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[40px] rounded-xl bg-[var(--status-err-bg)] px-3.5 text-xs font-bold text-[var(--status-err-ink)]"
          >
            خروج
          </button>
        </div>
      </div>

      <WorkspaceAnalyticsPanel
        title="تصویر مالی شخصی"
        subtitle="هزینه‌های ثبت‌شده، تعهدات فعال و برنامهٔ تقریبی همین ماه"
        trendTitle="روند مبلغ نوبت‌ها"
        points={customerSpendTrend}
        kpis={[
          { label: 'کل هزینه انجام‌شده', value: formatToman(customerTotalSpent), detail: `${toPersianDigits(customerCompleted.length)} نوبت تکمیل‌شده`, tone: 'green' },
          { label: 'هزینه این ماه', value: formatToman(customerMonthSpent), detail: 'پرداخت/ثبت‌شده', tone: 'blue' },
          { label: 'برنامه این ماه', value: formatToman(customerMonthPlan), detail: 'با احتساب نوبت‌های فعال', tone: 'pink' },
          { label: 'تعهدات فعال', value: formatToman(customerCommitted.reduce((sum, booking) => sum + booking.priceSnapshot + booking.travelFee, 0)), detail: `${toPersianDigits(customerCommitted.length)} نوبت`, tone: 'amber' },
        ]}
        segments={[
          { label: 'انجام‌شده', value: customerCompleted.length, tone: 'green' },
          { label: 'در انتظار یا تأییدشده', value: customerCommitted.length, tone: 'blue' },
          { label: 'لغوشده/ردشده', value: bookings.filter((booking) => booking.status === 'cancelled' || booking.status === 'rejected').length, tone: 'pink' },
        ]}
        insight={customerMonthPlan > customerMonthSpent ? 'با تکمیل نوبت‌های فعال، مبلغ برنامهٔ این ماه به‌روزرسانی می‌شود.' : 'هزینهٔ این ماه بر اساس نوبت‌های ثبت‌شده محاسبه شده است.'}
      />

      {feedbackMsg && (
        <div className="rounded-2xl bg-[var(--status-ok-bg)] px-4 py-3 text-xs font-bold text-[var(--status-ok-ink)]">
          {feedbackMsg}
        </div>
      )}

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {[
          { id: 'bookings', label: `سفارش‌ها و نوبت‌ها (${toPersianDigits(bookings.length)})`, icon: CalendarCheck2 },
          { id: 'points', label: `آراسته‌کلاب (${toPersianDigits(pointsCount)})`, icon: Award },
          { id: 'favorites', label: `علاقه‌مندی‌ها (${toPersianDigits(favProviders.length)})`, icon: Heart },
          { id: 'notifications', label: `اعلان‌ها (${toPersianDigits(notifications.length)})`, icon: Bell },
          { id: 'profile', label: 'تنظیمات پروفایل', icon: UserIcon },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => selectSubTab(t.id as AccountSubTab)}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                subTab === t.id
                  ? 'bg-[var(--primary)] text-white'
                  : 'border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:border-[var(--primary)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === 'bookings' && (
        <div className="space-y-4">
          <RebookRemindersStrip items={loyalty?.rebookReminders || []} onQuickRebook={onQuickRebook} />
          {/* Spec §8 Order Center Filter Bar */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {[
              { id: 'all', label: 'همه سفارش‌ها و نوبت‌ها' },
              { id: 'pending', label: 'در انتظار تایید' },
              { id: 'confirmed', label: 'تاییدشده' },
              { id: 'completed', label: 'انجام‌شده' },
              { id: 'cancelled', label: 'لغوشده' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setOrderFilter(f.id as typeof orderFilter)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  orderFilter === f.id
                    ? 'bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]'
                    : 'border border-[var(--line)] bg-[var(--card)] text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {accountLoading && bookings.length === 0 ? (
            <div className="space-y-3">
              <ShimmerBlock className="h-24 w-full" />
              <ShimmerBlock className="h-24 w-full" />
            </div>
          ) : filteredBookings.length === 0 ? (
            <div className="rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-8 text-center space-y-2">
              <div className="text-sm font-extrabold text-[var(--ink)]">سفارش یا نوبتی نداشته‌اید</div>
              <p className="text-xs text-[var(--mut)]">
                {orderFilter === 'all'
                  ? 'از بخش سرویس‌ها و نقشه، مرکز زیبایی یا کلینیک دلخواه خود را رزرو کنید.'
                  : 'در این فیلتر وضعیتی نوبتی ثبت نشده است.'}
              </p>
            </div>
          ) : (
            filteredBookings.map((bk) => (
              <div
                key={bk.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-4 shadow-[var(--shadow-sm)]"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-[var(--ink)]">{bk.serviceTitle}</span>
                    <WeakStatusBadge tone={getBookingTone(bk.status)}>
                      {BOOKING_STATUS_LABEL[bk.status]}
                    </WeakStatusBadge>
                  </div>
                  <div className="text-xs text-[var(--mut)]">
                    {bk.providerName} · {getJalaaliDayLabel(bk.date)} ساعت {toPersianDigits(bk.startTime)}
                    {bk.staffName ? (
                      <>
                        {' · '}
                        <span className="font-semibold text-[var(--ink)]">متخصص: {bk.staffName}</span>
                        {bk.staffAssignmentMode === 'auto' ? ' (انتخاب خودکار)' : ''}
                      </>
                    ) : null}
                    {bk.source === 'phone' ? ' · ثبت تلفنی (منشی)' : bk.source === 'walk_in' ? ' · ثبت حضوری' : ''}
                  </div>
                  <div className="text-xs font-semibold text-[var(--ink)] tabular-nums">
                    {formatToman(bk.priceSnapshot)}
                    {bk.dayPromoDiscount ? ` · آفر روز: ${formatToman(bk.dayPromoDiscount)} کسر` : ''}
                    {bk.vipOfferDiscount ? ` · تخفیف اختصاصی: ${formatToman(bk.vipOfferDiscount)} کسر` : ''}
                    {bk.voucherDiscount ? ` · کد باشگاه: ${formatToman(bk.voucherDiscount)} کسر` : ''}
                    {bk.giftCardDiscount ? ` · کارت هدیه: ${formatToman(bk.giftCardDiscount)} کسر` : ''}
                    {bk.pointsEarned ? ` · +${toPersianDigits(bk.pointsEarned)} امتیاز` : ''}
                  </div>
                  {(bk.status === 'pending' || bk.status === 'confirmed') && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--mut)] pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        {bk.smsReminderEnabled === false ? (
                          <BellOff className="h-3.5 w-3.5" />
                        ) : (
                          <Bell className="h-3.5 w-3.5 text-[var(--primary)]" />
                        )}
                        <span>
                          یادآوری پیامکی ۱ روز قبل:{' '}
                          {bk.smsReminderStatus === 'scheduled'
                            ? 'فعال و زمان‌بندی‌شده'
                            : bk.smsReminderStatus === 'sent'
                            ? 'ارسال شد'
                            : bk.smsReminderStatus === 'sandbox_sent'
                            ? 'ثبت شد (آزمایشی)'
                            : bk.smsReminderStatus === 'skipped_past'
                            ? 'کمتر از ۲۴ ساعت تا نوبت'
                            : 'غیرفعال'}
                        </span>
                      </span>
                      {bk.smsReminderStatus !== 'sent' && bk.smsReminderStatus !== 'sandbox_sent' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => handleToggleReminder(bk)}
                            className="font-semibold text-[var(--primary)] hover:underline"
                          >
                            {bk.smsReminderEnabled === false ? 'فعال کردن' : 'غیرفعال کردن'}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {(bk.status === 'pending' || bk.status === 'confirmed') && (
                    <button
                      type="button"
                      onClick={() => handleCancelBooking(bk.id)}
                      className="min-h-[40px] rounded-xl bg-[var(--status-err-bg)] px-3.5 text-xs font-bold text-[var(--status-err-ink)] whitespace-nowrap"
                    >
                      لغو نوبت
                    </button>
                  )}
                  {bk.status === 'completed' && (() => {
                    const matchedAftercare = aftercareCards.find((ac) => ac.bookingId === bk.id);
                    return matchedAftercare ? (
                      <button
                        type="button"
                        onClick={() => setActiveAftercareModal(matchedAftercare)}
                        className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap cursor-pointer"
                      >
                        <HeartHandshake className="h-3.5 w-3.5 text-[var(--primary)]" />
                        <span>کارت مراقبت</span>
                      </button>
                    ) : null;
                  })()}
                  {(bk.status === 'completed' || bk.status === 'cancelled') && onQuickRebook && (
                    <button
                      type="button"
                      onClick={() => onQuickRebook(bk.providerId, bk.serviceId, bk.staffId)}
                      className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-[var(--primary)]/40 bg-[var(--status-ok-bg)]/50 px-3 text-xs font-bold text-[var(--status-ok-ink)] whitespace-nowrap cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>رزرو مجدد</span>
                    </button>
                  )}
                  {bk.status === 'completed' && (
                    <button
                      type="button"
                      onClick={() => {
                        setReviewRating(5);
                        setReviewComment('');
                        setReviewTarget(bk);
                      }}
                      className="min-h-[40px] rounded-xl bg-[var(--primary)] px-3.5 text-xs font-bold text-white hover:bg-[var(--acc-deep)] whitespace-nowrap"
                    >
                      ثبت امتیاز (+۵۰)
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'points' && (
        <div className="space-y-6">
          {/* Club Segmented Sub-Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {[
              { id: 'overview', label: 'نمای کلی و امتیازها', icon: Sparkles },
              { id: 'stamps', label: 'کارت‌های مهر', icon: Award, count: loyalty?.stampCards?.length },
              { id: 'gifts', label: 'تولد و کارت هدیه', icon: Gift, count: loyalty?.activeGiftCardCount },
              { id: 'aftercare', label: 'مراقبت و پرونده', icon: HeartHandshake, count: loyalty?.aftercareCount ?? aftercareCards.length },
              { id: 'waitlist', label: 'لیست انتظار', icon: BellRing, count: loyalty?.waitlistCount },
            ].map((ct) => {
              const Icon = ct.icon;
              const active = clubTab === ct.id;
              return (
                <button
                  key={ct.id}
                  type="button"
                  onClick={() => setClubTab(ct.id as ClubSubTab)}
                  className={`h-10 inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--primary)] bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]'
                      : 'border-[var(--line)] bg-[var(--card)] text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{ct.label}</span>
                  {typeof ct.count === 'number' && ct.count > 0 && (
                    <span className="rounded-md bg-black/10 dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-black tabular-nums">
                      {toPersianDigits(ct.count)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {clubTab === 'stamps' && (
            <CustomerStampCardsSection
              cards={loyalty?.stampCards || []}
              onCopyCode={handleCopyCode}
              onQuickRebook={onQuickRebook}
            />
          )}

          {clubTab === 'gifts' && (
            <CustomerGiftCardsSection
              user={user}
              birthdayInfo={loyalty?.birthdayInfo || null}
              onBirthdaySaved={loadAccountData}
              onCopyCode={handleCopyCode}
              onNotice={(_type, text) => setFeedbackMsg(text)}
            />
          )}

          {clubTab === 'aftercare' && (
            <CustomerAftercareSection
              onQuickRebook={onQuickRebook}
              onNotice={(_type, text) => setFeedbackMsg(text)}
            />
          )}

          {clubTab === 'waitlist' && (
            <CustomerWaitlistSection
              onQuickRebook={onQuickRebook}
              onNotice={(_type, text) => setFeedbackMsg(text)}
            />
          )}

          {clubTab === 'overview' && (
          <div className="space-y-6">
          <RebookRemindersStrip items={loyalty?.rebookReminders || []} onQuickRebook={onQuickRebook} />

          {/* Snapp-Club Style Tier & Balance Card */}
          <div className="rounded-[22px] plum-gradient p-6 text-white space-y-4 shadow-[var(--shadow-card)]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs text-white/85">
                  <Sparkles className="h-4 w-4 text-[#00DD7F]" />
                  <span>باشگاه مشتریان آراسته‌کلاب و کیف پول تخفیف</span>
                </div>
                <div className="text-3xl font-extrabold tabular-nums">
                  {toPersianDigits(pointsCount)} <span className="text-sm font-medium">امتیاز فعال</span>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="rounded-2xl bg-white/15 px-4 py-2.5 text-center backdrop-blur-sm">
                  <div className="inline-flex items-center gap-1 text-[11px] text-white/80">
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>اعتبار کد و کارت هدیه</span>
                  </div>
                  <div className="text-sm font-extrabold tabular-nums mt-0.5">
                    {formatToman(activeCreditToman + (loyalty?.activeGiftCardBalance || 0))}
                  </div>
                </div>
                <div className="rounded-2xl bg-white/15 px-4 py-2.5 text-center backdrop-blur-sm">
                  <div className="text-[11px] text-white/80">سطح فعلی</div>
                  <div className="text-base font-extrabold">سطح {loyalty?.tierLabel || 'برنزی'}</div>
                </div>
              </div>
            </div>

            {loyalty?.nextTierLabel && loyalty.nextTierMin ? (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-white/85 tabular-nums">
                  <span>پیشرفت تا سطح {loyalty.nextTierLabel}</span>
                  <span>
                    {toPersianDigits(Math.max(0, loyalty.nextTierMin - pointsCount))} امتیاز باقی‌مانده
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full bg-[#00DD7F] transition-all"
                    style={{ width: `${Math.max(6, loyalty.progressPct)}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="text-xs text-white/90">
                شما در بالاترین سطح باشگاه (الماس) قرار دارید و بیشترین اولویت جوایز را دریافت می‌کنید.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 text-xs">
              <div className="rounded-xl bg-white/10 p-3">
                <div className="font-bold">تکمیل هر نوبت</div>
                <div className="text-white/80 mt-0.5 tabular-nums">+۱۰۰ امتیاز پایه + ۱۰ امتیاز هر ۱۰۰ هزار تومان</div>
              </div>
              <div className="rounded-xl bg-white/10 p-3">
                <div className="font-bold">ثبت نظر پس از خدمت</div>
                <div className="text-white/80 mt-0.5 tabular-nums">+۵۰ امتیاز فوری</div>
              </div>
              <div className="rounded-xl bg-white/10 p-3">
                <div className="font-bold">استفاده در رزرو آنلاین</div>
                <div className="text-white/80 mt-0.5">کسر آنی از مبلغ نوبت در زمان ثبت</div>
              </div>
            </div>
          </div>

          {/* Exclusive Offers & Gifts from Salons/Clinics */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--ink)]">
                <Sparkles className="h-4 w-4 text-[var(--primary)]" />
                <span>پیشنهادهای آراسته‌کلاب و هدایای اختصاصی مراکز برای شما</span>
              </div>
              <span className="text-[11px] text-[var(--mut)]">
                قابل انتخاب مستقیم هنگام رزرو آنلاین نوبت در همان مرکز
              </span>
            </div>
            {(loyalty?.providerOffers || []).length === 0 ? (
              <div className="rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-5 text-xs text-[var(--mut)]">
                در حال حاضر تخفیف اختصاصی فعالی از مراکز برای شما ثبت نشده است. با رزرو و تکمیل نوبت، از تخفیف‌های وفاداری مراکز بهره‌مند شوید.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(loyalty?.providerOffers || []).map((of) => (
                  <div
                    key={of.id}
                    className="rounded-[22px] border border-[var(--primary)]/30 bg-[var(--card)] p-4 flex flex-col justify-between space-y-3 shadow-[var(--shadow-sm)]"
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={of.providerAvatarUrl || '/src/assets/images/hero_beauty_clinic_1797239264627.jpg'}
                        alt={of.providerName}
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 rounded-xl object-cover shrink-0 border border-[var(--line)]"
                      />
                      <div className="min-w-0 space-y-1">
                        <WeakStatusBadge tone={of.kind === 'birthday' ? 'warn' : 'ok'} className="tabular-nums">
                          {of.kind === 'birthday' ? 'هدیه تولد' : of.kind === 'stamp_reward' ? 'جایزه کارت مهر' : 'تخفیف VIP'} ·{' '}
                          {of.discountAmountFixed && of.discountAmountFixed > 0
                            ? formatToman(of.discountAmountFixed)
                            : `${toPersianDigits(of.discountPct)}٪`}{' '}
                          — {of.providerName}
                        </WeakStatusBadge>
                        <div className="text-xs font-bold text-[var(--ink)] truncate">
                          مشمول: {of.serviceTitle}
                        </div>
                        {of.message && <p className="text-[11px] text-[var(--mut)] leading-relaxed">{of.message}</p>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2.5 text-[11px]">
                      <div className="tabular-nums text-[var(--mut)]">
                        کد: <strong className="font-mono-tabular text-[var(--ink)]">{of.code}</strong> · انقضا:{' '}
                        {getJalaaliDateFull(of.expiresAt)}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(of.code)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-1.5 font-semibold text-[var(--ink)]"
                        >
                          {copiedCode === of.code ? (
                            <Check className="h-3 w-3 text-[var(--primary)]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedCode === of.code ? 'کپی شد' : 'کپی کد'}</span>
                        </button>
                        {onOpenProviderById && (
                          <button
                            type="button"
                            onClick={() => onOpenProviderById(of.providerId)}
                            className="rounded-lg bg-[var(--primary)] px-3 py-1.5 font-bold text-white"
                          >
                            استفاده و رزرو
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Stamp Cards Preview */}
          {(loyalty?.stampCards || []).length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--ink)]">
                  <Award className="h-4 w-4 text-[var(--primary)]" />
                  <span>کارت‌های مهر وفاداری شما</span>
                </div>
                <button
                  type="button"
                  onClick={() => setClubTab('stamps')}
                  className="text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer"
                >
                  مشاهده همه ({toPersianDigits(loyalty!.stampCards!.length)})
                </button>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {loyalty!.stampCards!.slice(0, 2).map((sc) => (
                  <StampCardVisual
                    key={sc.providerId}
                    providerName={sc.providerName}
                    config={sc.config}
                    currentStamps={sc.currentStamps}
                    completedCardsCount={sc.completedCardsCount}
                    activeRewardCode={sc.activeRewardCode}
                    compact
                    onCopyCode={handleCopyCode}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Reward Redemption Catalog */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--ink)]">
              <Gift className="h-4 w-4 text-[var(--primary)]" />
              <span>تبدیل امتیاز به کد تخفیف و جایزه</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(loyalty?.catalog || []).map((item) => {
                const canAfford = pointsCount >= item.pointsCost;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-4 space-y-4 shadow-[var(--shadow-sm)]"
                  >
                    <div className="space-y-1.5">
                      <div className="text-sm font-extrabold text-[var(--ink)]">{item.title}</div>
                      <p className="text-xs text-[var(--mut)]">{item.subtitle}</p>
                      <div className="pt-1 text-xs font-extrabold text-[var(--primary)] tabular-nums">
                        هزینه: {toPersianDigits(item.pointsCost)} امتیاز
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford || redeemingId === item.id}
                      onClick={() => handleRedeemReward(item.id)}
                      className="min-h-[44px] w-full rounded-xl bg-[var(--primary)] text-xs font-bold text-white hover:bg-[var(--acc-deep)] disabled:opacity-45 transition-colors"
                    >
                      {redeemingId === item.id
                        ? 'در حال صدور کد...'
                        : canAfford
                        ? 'دریافت کد تخفیف'
                        : `نیازمند ${toPersianDigits(item.pointsCost - pointsCount)} امتیاز بیشتر`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Vouchers + Point Ledger */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[var(--ink)]">کدهای تخفیف دریافت‌شده من</h3>
              {(loyalty?.vouchers || []).length === 0 ? (
                <p className="text-xs text-[var(--mut)] py-4">هنوز امتیازی را به کد تخفیف تبدیل نکرده‌اید.</p>
              ) : (
                <div className="space-y-2.5">
                  {(loyalty?.vouchers || []).map((v) => (
                    <div
                      key={v.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                        v.status === 'active'
                          ? 'border-[var(--primary)]/30 bg-[var(--status-ok-bg)]/45'
                          : 'border-[var(--line)] bg-[var(--surface)] opacity-60'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-[var(--ink)]">{v.title}</div>
                        <div className="text-[11px] text-[var(--mut)] tabular-nums mt-0.5">
                          کد: <strong className="font-mono-tabular text-[var(--ink)]">{v.code}</strong> ·{' '}
                          {v.status === 'active' ? 'آماده استفاده در رزرو' : 'مصرف‌شده'}
                        </div>
                      </div>
                      {v.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => handleCopyCode(v.code)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ink)]"
                        >
                          {copiedCode === v.code ? (
                            <Check className="h-3.5 w-3.5 text-[var(--primary)]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>کپی</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[var(--ink)]">تاریخچه دریافت و مصرف امتیاز</h3>
              {(loyalty?.transactions || []).length === 0 ? (
                <p className="text-xs text-[var(--mut)] py-4">تراکنش امتیازی ثبت نشده است.</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {(loyalty?.transactions || []).map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-3 border-b border-[var(--line)] pb-2 text-xs last:border-b-0"
                    >
                      <div>
                        <div className="font-medium text-[var(--ink)]">{tx.reason}</div>
                        <div className="text-[11px] text-[var(--mut)] tabular-nums">
                          {getJalaaliDateFull(tx.createdAt)}
                        </div>
                      </div>
                      <span
                        className={`font-bold tabular-nums shrink-0 ${
                          tx.kind === 'earn' ? 'text-[var(--primary)]' : 'text-[var(--danger)]'
                        }`}
                      >
                        {tx.kind === 'earn' ? '+' : '-'}
                        {toPersianDigits(tx.points)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          </div>
          )}
        </div>
      )}

      {subTab === 'favorites' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {favProviders.length === 0 ? (
            <div className="sm:col-span-2 rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-8 text-center text-sm text-[var(--mut)]">
              فهرست علاقه‌مندی‌های شما خالی است.
            </div>
          ) : (
            favProviders.map((p) => (
              <div
                key={p.id}
                onClick={() => onOpenProvider(p)}
                className="flex cursor-pointer items-center gap-4 rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-3.5 hover:border-[var(--primary)] transition-colors"
              >
                <img
                  src={p.avatarUrl}
                  alt={p.displayName}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[var(--ink)] truncate">{p.displayName}</div>
                  <div className="text-xs text-[var(--mut)] mt-0.5 tabular-nums">
                    {p.neighborhood} · ★ {toPersianDigits(p.ratingAvg.toFixed(1))}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'notifications' && (() => {
        const unreadCount = notifications.filter((n) => !n.readAt).length;
        const cardKindLabel: Record<string, string> = {
          stamp_card: 'کارت مهر وفاداری',
          vip_offer: 'تخفیف اختصاصی',
          birthday: 'هدیه تولد',
          aftercare: 'کارت مراقبت',
          gift_card: 'کارت هدیه',
          message: 'پیام سالن',
        };

        const toggleSound = () => {
          const next = !alertPrefs.soundEnabled;
          setAlertPreferences({ soundEnabled: next });
          setAlertPrefsState((p) => ({ ...p, soundEnabled: next }));
          if (next) triggerNotificationFeedback('info', true);
        };

        const toggleVibrate = () => {
          const next = !alertPrefs.vibrateEnabled;
          setAlertPreferences({ vibrateEnabled: next });
          setAlertPrefsState((p) => ({ ...p, vibrateEnabled: next }));
          if (next) triggerNotificationFeedback('info', true);
        };

        const handleEnableOsPush = async () => {
          const perm = await requestOsNotificationPermission();
          setOsPerm(perm);
          if (perm === 'granted') {
            triggerNotificationFeedback('ok', true);
            setFeedbackMsg('اعلان‌های روی گوشی فعال شد.');
          } else if (perm === 'denied') {
            setFeedbackMsg('دسترسی اعلان توسط مرورگر مسدود شده است؛ می‌توانید از تنظیمات مرورگر فعال کنید.');
          }
        };

        const handleMarkAllRead = async () => {
          setMarkingAllRead(true);
          try {
            await apiFetch('/notifications/read-all', { method: 'PATCH' });
            const nowIso = new Date().toISOString();
            setNotifications((prev) => prev.map((item) => (item.readAt ? item : { ...item, readAt: nowIso })));
          } catch {
            setFeedbackMsg('خطا در علامت‌گذاری اعلان‌ها.');
          } finally {
            setMarkingAllRead(false);
          }
        };

        const handleReact = async (id: string, reaction?: NotificationReactionEmoji, reactionNote?: string) => {
          setReactingId(id);
          try {
            const res = await apiFetch<{ notification: NotificationItem }>(`/notifications/${id}/react`, {
              method: 'PATCH',
              body: JSON.stringify({ reaction, reactionNote }),
            });
            setNotifications((prev) => prev.map((item) => (item.id === id ? res.notification : item)));
            if (reactionNote !== undefined) {
              setReplyOpenId(null);
              setReplyDraft('');
              setFeedbackMsg('واکنش و پیام کوتاه شما برای سالن ارسال شد.');
            }
          } catch (err) {
            setFeedbackMsg(err instanceof Error ? err.message : 'ثبت واکنش ناموفق بود.');
          } finally {
            setReactingId(null);
          }
        };

        const handleCopyOfferCode = (code: string) => {
          navigator.clipboard?.writeText(code).catch(() => {});
          setCopiedCode(code);
          setTimeout(() => setCopiedCode(null), 1800);
        };

        return (
          <div className="space-y-3.5">
            {/* Phone-style Alert Preferences & Test Panel */}
            <div className="rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--ink)]">
                  <BellRing className="h-4 w-4 text-[var(--primary)]" />
                  <span>تنظیمات زنگ پیامک، ویبره و اعلان روی گوشی</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleSound}
                    className={`h-8 inline-flex items-center gap-1.5 rounded-xl border px-3 text-[11px] font-bold cursor-pointer ${
                      alertPrefs.soundEnabled
                        ? 'border-[var(--primary)]/40 bg-[var(--primary)]/10 text-[var(--primary)]'
                        : 'border-[var(--line)] bg-[var(--bg)] text-[var(--mut)]'
                    }`}
                  >
                    {alertPrefs.soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                    <span>زنگ پیامک: {alertPrefs.soundEnabled ? 'روشن' : 'خاموش'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleVibrate}
                    className={`h-8 inline-flex items-center gap-1.5 rounded-xl border px-3 text-[11px] font-bold cursor-pointer ${
                      alertPrefs.vibrateEnabled
                        ? 'border-[var(--primary)]/40 bg-[var(--primary)]/10 text-[var(--primary)]'
                        : 'border-[var(--line)] bg-[var(--bg)] text-[var(--mut)]'
                    }`}
                  >
                    <Vibrate className="h-3.5 w-3.5" />
                    <span>ویبره موبایل: {alertPrefs.vibrateEnabled ? 'روشن' : 'خاموش'}</span>
                  </button>
                  {osPerm === 'granted' ? (
                    <span className="h-8 inline-flex items-center gap-1.5 rounded-xl bg-[var(--status-ok-bg)] px-3 text-[11px] font-bold text-[var(--status-ok-ink)]">
                      <Smartphone className="h-3.5 w-3.5" />
                      اعلان گوشی فعال است
                    </span>
                  ) : osPerm !== 'unsupported' ? (
                    <button
                      type="button"
                      onClick={handleEnableOsPush}
                      className="h-8 inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--surface)] px-3 text-[11px] font-bold text-[var(--ink)] cursor-pointer"
                    >
                      <Bell className="h-3.5 w-3.5 text-[var(--primary)]" />
                      فعال‌سازی اعلان روی گوشی
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => {
                    triggerNotificationFeedback('sms', true);
                    window.dispatchEvent(new CustomEvent(TEST_SMS_BANNER_EVENT));
                  }}
                  className="h-9 inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-xs font-bold text-white hover:opacity-95 cursor-pointer"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  تست آلارم پیامک، صدا و ویبره
                </button>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => triggerNotificationFeedback('new', true)}
                    className="h-8 rounded-lg border border-[var(--line)] px-2.5 text-[11px] font-bold text-[var(--blue)] cursor-pointer"
                  >
                    رزرو جدید
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerNotificationFeedback('ok', true)}
                    className="h-8 rounded-lg border border-[var(--line)] px-2.5 text-[11px] font-bold text-[var(--primary)] cursor-pointer"
                  >
                    تأیید نوبت
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerNotificationFeedback('no', true)}
                    className="h-8 rounded-lg border border-[var(--line)] px-2.5 text-[11px] font-bold text-[var(--danger)] cursor-pointer"
                  >
                    لغو / رد
                  </button>
                </div>
              </div>
            </div>

            {/* Header & Mark all read */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="text-xs font-bold text-[var(--ink)] tabular-nums">
                همه پیام‌ها و کارت‌های وفاداری ({toPersianDigits(notifications.length)})
                {unreadCount > 0 && (
                  <span className="mr-2 rounded-md bg-[var(--primary)]/15 px-2 py-0.5 text-[10px] font-extrabold text-[var(--primary)]">
                    {toPersianDigits(unreadCount)} خوانده‌نشده
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markingAllRead}
                  onClick={handleMarkAllRead}
                  className="h-8 inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 text-[11px] font-bold text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5 text-[var(--primary)]" />
                  خواندن همه
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <div className="rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-10 text-center space-y-2">
                <BellOff className="h-7 w-7 mx-auto text-[var(--mut)]" />
                <div className="text-xs font-bold text-[var(--ink)]">هنوز پیامی دریافت نکرده‌اید</div>
                <p className="text-[11px] text-[var(--mut)]">
                  به محض ارسال کارت مهر وفاداری، پیام سالن یا تأیید نوبت، اعلان همراه با صدا و ویبره اینجا نمایش داده می‌شود.
                </p>
              </div>
            ) : (
              notifications.map((n) => {
                const isUnread = !n.readAt;
                const badgeText = n.cardKind ? cardKindLabel[n.cardKind] : n.type === 'loyalty.stamp_card' ? 'کارت مهر وفاداری' : n.type === 'salon.message' ? 'پیام سالن' : undefined;
                const isReplyOpen = replyOpenId === n.id;
                const showOfferChip = Boolean(n.offerCode && n.offerCode !== n.stampCardMeta?.rewardCode);
                const savedReactionMeta = n.reaction ? NOTIFICATION_REACTION_META[n.reaction] : undefined;

                return (
                  <div
                    key={n.id}
                    className={`rounded-[22px] border bg-[var(--card)] p-4 space-y-3 transition-colors ${
                      isUnread ? 'border-[var(--primary)]/60 ring-1 ring-[var(--primary)]/15' : 'border-[var(--line)]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {n.senderAvatarUrl ? (
                        <img
                          src={n.senderAvatarUrl}
                          alt={n.senderProviderName || 'سالن'}
                          referrerPolicy="no-referrer"
                          className="h-10 w-10 rounded-xl object-cover shrink-0 border border-[var(--line)]"
                        />
                      ) : (
                        <div className="h-10 w-10 rounded-xl bg-[var(--surface)] text-[var(--primary)] flex items-center justify-center shrink-0">
                          {n.stampCardMeta ? <Award className="h-5 w-5" /> : <Bell className="h-4 w-4" />}
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            {isUnread && <span className="h-2 w-2 rounded-full bg-[var(--primary)] shrink-0" />}
                            {n.senderProviderName && (
                              <span className="font-bold text-[var(--primary)] truncate">{n.senderProviderName}</span>
                            )}
                            {badgeText && (
                              <span className="rounded-md bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--mut)]">
                                {badgeText}
                              </span>
                            )}
                          </div>
                          <span className="text-[var(--mut)] tabular-nums shrink-0">{getJalaaliDateFull(n.createdAt)}</span>
                        </div>
                        <div className="text-xs sm:text-sm font-extrabold text-[var(--ink)]">{n.title}</div>
                        <p className="text-xs text-[var(--mut)] leading-relaxed whitespace-pre-line">{n.body}</p>
                      </div>
                    </div>

                    {n.stampCardMeta && (
                      <MiniStampCardPreview
                        meta={n.stampCardMeta}
                        providerName={n.senderProviderName}
                        onCopyCode={handleCopyOfferCode}
                      />
                    )}

                    {showOfferChip && n.offerCode && (
                      <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary)]/8 px-3 py-1.5 text-xs">
                        <Sparkles className="h-3.5 w-3.5 text-[var(--primary)] shrink-0" />
                        <span className="text-[var(--mut)]">کد اختصاصی:</span>
                        <span dir="ltr" className="font-mono font-bold text-[var(--ink)] tracking-wider">
                          {n.offerCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyOfferCode(n.offerCode!)}
                          className="inline-flex items-center gap-1 rounded-md bg-[var(--card)] border border-[var(--line)] px-2 py-0.5 text-[10px] font-bold text-[var(--ink)] cursor-pointer"
                        >
                          {copiedCode === n.offerCode ? <Check className="h-3 w-3 text-[var(--primary)]" /> : <Copy className="h-3 w-3" />}
                          {copiedCode === n.offerCode ? 'کپی شد' : 'کپی'}
                        </button>
                      </div>
                    )}

                    {/* Reactions & quick reply */}
                    <div className="pt-2.5 border-t border-[var(--line)] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          {NOTIFICATION_REACTIONS.map((r) => {
                            const selected = n.reaction === r.key;
                            return (
                              <button
                                key={r.key}
                                type="button"
                                disabled={reactingId === n.id}
                                onClick={() => handleReact(n.id, r.key)}
                                title={r.label}
                                className={`h-8 inline-flex items-center gap-1 rounded-lg border px-2 text-xs transition-all cursor-pointer ${
                                  selected
                                    ? 'border-[var(--primary)] bg-[var(--primary)]/12 text-[var(--primary)] font-bold'
                                    : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] hover:bg-[var(--surface)]'
                                }`}
                              >
                                <span className="text-sm leading-none">{r.emoji}</span>
                                <span className="text-[10px] hidden sm:inline">{r.label}</span>
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (isReplyOpen) {
                              setReplyOpenId(null);
                              setReplyDraft('');
                            } else {
                              setReplyOpenId(n.id);
                              setReplyDraft(n.reactionNote || '');
                            }
                          }}
                          className="h-8 rounded-lg border border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--surface)] px-2.5 text-[11px] font-bold text-[var(--ink)] cursor-pointer"
                        >
                          {n.reactionNote ? 'ویرایش پاسخ کوتاه' : 'ارسال پاسخ کوتاه'}
                        </button>
                      </div>

                      {(savedReactionMeta || n.reactionNote) && !isReplyOpen && (
                        <div className="rounded-xl bg-[var(--surface)] px-3 py-2 text-[11px] text-[var(--ink)] flex flex-wrap items-center gap-1.5">
                          <span className="text-[var(--mut)]">واکنش شما:</span>
                          {savedReactionMeta && <span className="font-bold">{savedReactionMeta.emoji} {savedReactionMeta.label}</span>}
                          {n.reactionNote && <span className="text-[var(--ink)]">«{n.reactionNote}»</span>}
                        </div>
                      )}

                      {isReplyOpen && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleReact(n.id, n.reaction || 'heart', replyDraft.trim());
                          }}
                          className="flex gap-2"
                        >
                          <input
                            type="text"
                            maxLength={240}
                            value={replyDraft}
                            onChange={(e) => setReplyDraft(e.target.value)}
                            placeholder="پاسخ کوتاه یا تشکر برای سالن بنویسید..."
                            className="flex-1 h-9 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                          />
                          <button
                            type="submit"
                            disabled={reactingId === n.id || !replyDraft.trim()}
                            className="h-9 inline-flex items-center gap-1 rounded-xl bg-[var(--primary)] px-3 text-xs font-bold text-white disabled:opacity-50 cursor-pointer shrink-0"
                          >
                            <Send className="h-3.5 w-3.5" />
                            ارسال
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        );
      })()}

      {subTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="max-w-lg rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              انتخاب تصویر پروفایل (هنگام رزرو نوبت برای متخصص نمایش داده می‌شود)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {CUSTOMER_AVATAR_PRESETS.map((preset) => {
                const selected = avatarUrl === preset.url;
                return (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setAvatarUrl(preset.url)}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-2.5 transition-colors ${
                      selected
                        ? 'border-[var(--primary)] bg-[var(--status-ok-bg)]/50'
                        : 'border-[var(--line)] bg-[var(--bg-soft)] hover:border-[var(--mut)]'
                    }`}
                  >
                    <img src={preset.url} alt={preset.label} className="h-12 w-12 rounded-full object-cover" />
                    <span className="text-[11px] font-medium text-[var(--ink)]">{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1">نام</label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3.5 text-sm text-[var(--ink)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1">نام خانوادگی</label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3.5 text-sm text-[var(--ink)]"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--ink)]">
              تاریخ تولد شمسی (برای دریافت هدیه و یادآوری تخفیف تولد به سالن‌ها)
            </label>
            <JalaliBirthdayFields
              idPrefix="profile-bday"
              month={birthMonth}
              day={birthDay}
              year={birthYear}
              onChange={(next) => {
                setBirthMonth(next.month);
                setBirthDay(next.day);
                setBirthYear(next.year);
              }}
            />
          </div>
          <div className="rounded-xl bg-[var(--surface)] p-3 text-xs text-[var(--mut)]">
            جنسیت حساب ({user.gender === 'female' ? 'بانوان' : 'آقایان'}) از فرآیند احراز هویت ثبت شده و تنها با درخواست پشتیبانی تغییر می‌کند.
          </div>
          <button type="submit" className="min-h-[44px] rounded-xl bg-[var(--primary)] px-5 text-xs font-bold text-white hover:bg-[var(--acc-deep)]">
            ذخیره تغییرات پروفایل
          </button>
        </form>
      )}

      {/* Review Modal with Snapp-style Emoji Rating Bar (Spec §5 & §7) */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md rounded-t-[28px] sm:rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-4 shadow-2xl"
          >
            <div>
              <h3 className="text-base font-extrabold text-[var(--ink)]">
                خدمت‌تان در «{reviewTarget.providerName}» چطور بود؟
              </h3>
              <p className="mt-0.5 text-xs text-[var(--mut)]">
                {reviewTarget.serviceTitle}
                {reviewTarget.staffName ? ` · متخصص: ${reviewTarget.staffName} (امتیاز برای سالن و متخصص ثبت می‌شود)` : ''}
              </p>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {EMOJI_RATINGS.map((em) => {
                const active = reviewRating === em.value;
                return (
                  <button
                    key={em.value}
                    type="button"
                    onClick={() => setReviewRating(em.value)}
                    className={`flex flex-col items-center justify-center gap-1 rounded-2xl border py-2.5 transition-all ${
                      active
                        ? 'border-[var(--primary)] bg-[var(--status-ok-bg)] scale-[1.03]'
                        : 'border-[var(--line)] bg-[var(--bg-soft)] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <span className="text-2xl leading-none" aria-hidden="true">
                      {em.emoji}
                    </span>
                    <span className="text-[10px] font-bold text-[var(--ink)]">{em.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Quick Praise Chips */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REVIEW_CHIPS.map((chip) => {
                const included = reviewComment.includes(chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      if (!included) {
                        setReviewComment((prev) => (prev.trim() ? `${prev.trim()} · ${chip}` : chip));
                      }
                    }}
                    className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      included
                        ? 'bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]'
                        : 'border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--mut)] hover:text-[var(--ink)]'
                    }`}
                  >
                    + {chip}
                  </button>
                );
              })}
            </div>

            <textarea
              rows={3}
              required
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="تجربه خود از کیفیت خدمت، محیط و برخورد متخصص را بنویسید..."
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-3 text-xs text-[var(--ink)] focus:border-[var(--primary)] focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="min-h-[44px] rounded-xl border border-[var(--line)] px-4 text-xs font-semibold text-[var(--ink)]"
              >
                انصراف
              </button>
              <button type="submit" className="min-h-[44px] rounded-xl bg-[var(--primary)] px-5 text-xs font-bold text-white hover:bg-[var(--acc-deep)]">
                ثبت نظر و دریافت +۵۰ امتیاز
              </button>
            </div>
          </form>
        </div>
      )}
      <AftercareCardModal
        card={activeAftercareModal}
        onClose={() => setActiveAftercareModal(null)}
        onCardUpdated={(updated) => {
          setActiveAftercareModal(updated);
          setAftercareCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        }}
        onQuickRebook={onQuickRebook}
      />
            </div>
          ),
        }}
      />
    </div>
  );
}
