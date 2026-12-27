import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Minus,
  Package,
  Plus,
  Printer,
  Search,
  Star,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { triggerTapHaptic } from '../lib/feedback';
import {
  BOOKING_STATUS_LABEL,
  formatToman,
  getJalaaliDateFull,
  getJalaaliDayLabel,
  getJalaaliNumericDate,
  toEnglishDigits,
  toPersianDigits,
} from '../shared/fa';
import { formatJalaliMonthTitle, getTehranTodayJalali, getTehranTodayYmd, shiftJalaliMonth } from '../shared/jalali';
import type {
  InventoryMovementType,
  PaymentMethod,
  PayrollLedgerKind,
  StaffCompensationType,
  StaffInventoryItem,
  StaffSelfPortalResponse,
  StudioPublicConfig,
  User,
} from '../shared/types';
import type { StudioDynamicContext, StudioViewerContext } from '../lib/studioProCatalog';
import type { ProviderSection, ProviderShellSummary } from './ProviderWorkspaceShell';
import { ShimmerBlock } from './SnappPrimitives';
import { StudioTemplateLayout } from './StudioTemplateLayout';

export type StaffSection = 'staff_overview' | 'staff_earnings' | 'staff_bookings' | 'staff_inventory';

interface StaffProfilePortalProps {
  user: User;
  section: StaffSection;
  onSectionChange: (next: ProviderSection) => void;
  onSummaryChange?: (summary: ProviderShellSummary) => void;
  onSwitchToCustomer?: () => void;
  studio?: StudioPublicConfig;
  dynamicContext?: StudioDynamicContext;
  viewer?: StudioViewerContext;
  onStudioAction?: (action: string) => void;
}

const COMP_LABEL: Record<StaffCompensationType, string> = {
  commission: 'پورسانتی',
  fixed: 'حقوق ثابت',
  fixed_plus_commission: 'ثابت + پورسانت',
};

const METHOD_LABEL: Record<PaymentMethod, string> = {
  pos: 'کارتخوان',
  cash: 'نقدی',
  card_transfer: 'کارت‌به‌کارت',
  credit: 'نسیه',
};

const PAYROLL_KIND_LABEL: Record<PayrollLedgerKind, string> = {
  settlement: 'تسویه حقوق و پورسانت',
  salary: 'حقوق ثابت',
  commission: 'پورسانت',
  advance: 'مساعده',
  bonus: 'پاداش',
};

const MOV_LABEL: Record<InventoryMovementType, string> = {
  consume: 'برداشت مصرفی',
  restock: 'ورود به انبار',
  return: 'مرجوع به انبار',
  waste: 'ضایعات',
  adjustment: 'انبارگردانی',
};

function formatMinutesFa(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${toPersianDigits(m)} دقیقه`;
  if (m === 0) return `${toPersianDigits(h)} ساعت`;
  return `${toPersianDigits(h)} ساعت و ${toPersianDigits(m)} دقیقه`;
}

export function StaffProfilePortal({
  user,
  section,
  onSectionChange,
  onSummaryChange,
  onSwitchToCustomer,
  studio,
  dynamicContext,
  viewer,
  onStudioAction,
}: StaffProfilePortalProps) {
  const currentJmonth = useMemo(() => getTehranTodayJalali().jmonth, []);
  const todayYmd = useMemo(() => getTehranTodayYmd(), []);

  const [jmonth, setJmonth] = useState(currentJmonth);
  const [data, setData] = useState<StaffSelfPortalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Bookings filter
  const [bookingFilter, setBookingFilter] = useState<'upcoming' | 'completed' | 'all'>('upcoming');

  // Inventory withdrawal UI
  const [invSearch, setInvSearch] = useState('');
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);
  const [activeItem, setActiveItem] = useState<StaffInventoryItem | null>(null);
  const [modalType, setModalType] = useState<'consume' | 'return'>('consume');
  const [modalQty, setModalQty] = useState('1');
  const [modalBookingId, setModalBookingId] = useState('');
  const [modalNote, setModalNote] = useState('');
  const [modalErr, setModalErr] = useState<string | null>(null);
  const [savingModal, setSavingModal] = useState(false);

  const loadPortal = useCallback(async (targetMonth: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<StaffSelfPortalResponse>(`/staff/me?jmonth=${encodeURIComponent(targetMonth)}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت اطلاعات پروفایل متخصص');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortal(jmonth);
  }, [jmonth, user.id, loadPortal]);

  useEffect(() => {
    if (!onSummaryChange) return;
    if (data) {
      onSummaryChange({
        businessName: data.profile.name,
        avatarUrl: data.profile.avatarUrl,
        roleLabel: `${data.profile.title} · ${data.salon.displayName}`,
        pendingCount: 0,
        todayCount: data.performance.upcomingBookingsCount,
        recallCount: 0,
        lowStockCount: 0,
        inquiriesCount: 0,
      });
    } else {
      onSummaryChange({
        businessName: `${user.firstName} ${user.lastName}`.trim() || 'پروفایل متخصص',
        avatarUrl: user.avatarUrl,
        roleLabel: 'پروفایل متخصص سالن',
        pendingCount: 0,
        todayCount: 0,
        recallCount: 0,
        lowStockCount: 0,
        inquiriesCount: 0,
      });
    }
  }, [data, user, onSummaryChange]);

  useEffect(() => {
    if (!activeItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveItem(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeItem]);

  const handleQuickWithdraw = async (item: StaffInventoryItem, qty: number) => {
    triggerTapHaptic(8);
    setWithdrawingId(item.id);
    setNotice(null);
    try {
      const res = await apiFetch<{ item: StaffInventoryItem }>(`/staff/me/inventory/${item.id}/withdraw`, {
        method: 'POST',
        body: JSON.stringify({ type: 'consume', qty }),
      });
      setNotice({
        type: 'ok',
        text: `برداشت ${toPersianDigits(qty)} ${item.unit} از «${item.name}» ثبت و از انبار کسر شد (موجودی باقیمانده: ${toPersianDigits(res.item.stock)} ${item.unit}).`,
      });
      await loadPortal(jmonth);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ثبت برداشت' });
    } finally {
      setWithdrawingId(null);
    }
  };

  const handleSubmitModalWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    setModalErr(null);
    setSavingModal(true);
    try {
      const qty = Math.round(Number(toEnglishDigits(modalQty)) || 0);
      const res = await apiFetch<{ item: StaffInventoryItem }>(`/staff/me/inventory/${activeItem.id}/withdraw`, {
        method: 'POST',
        body: JSON.stringify({
          type: modalType,
          qty,
          bookingId: modalBookingId || undefined,
          note: modalNote.trim() || undefined,
        }),
      });
      setNotice({
        type: 'ok',
        text:
          modalType === 'consume'
            ? `برداشت ${toPersianDigits(qty)} ${activeItem.unit} از «${activeItem.name}» ثبت شد (مانده انبار: ${toPersianDigits(res.item.stock)}).`
            : `مرجوع ${toPersianDigits(qty)} ${activeItem.unit} از «${activeItem.name}» به انبار ثبت شد (مانده جدید: ${toPersianDigits(res.item.stock)}).`,
      });
      setActiveItem(null);
      await loadPortal(jmonth);
    } catch (err) {
      setModalErr(err instanceof Error ? err.message : 'خطا در ثبت تراکنش');
    } finally {
      setSavingModal(false);
    }
  };

  const filteredBookings = useMemo(() => {
    const list = data?.bookings || [];
    if (bookingFilter === 'upcoming') {
      return list.filter((b) => (b.status === 'pending' || b.status === 'confirmed') && b.date >= todayYmd);
    }
    if (bookingFilter === 'completed') {
      return list.filter((b) => b.status === 'completed' || b.paymentStatus === 'paid');
    }
    return list;
  }, [data?.bookings, bookingFilter, todayYmd]);

  const filteredInventory = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return (data?.inventory || []).filter(
      (i) => !q || `${i.name} ${i.category || ''}`.toLowerCase().includes(q)
    );
  }, [data?.inventory, invSearch]);

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <ShimmerBlock className="h-36 w-full rounded-[24px]" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <ShimmerBlock className="h-24 rounded-[20px]" />
          <ShimmerBlock className="h-24 rounded-[20px]" />
          <ShimmerBlock className="h-24 rounded-[20px]" />
          <ShimmerBlock className="h-24 rounded-[20px]" />
        </div>
        <ShimmerBlock className="h-64 w-full rounded-[22px]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-lg rounded-[24px] border border-[var(--line)] bg-[var(--card)] p-8 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface)] text-[var(--mut)]">
          <Wallet className="h-6 w-6" />
        </div>
        <h2 className="text-base font-extrabold text-[var(--ink)]">دسترسی به پروفایل متخصص در دسترس نیست</h2>
        <p className="text-xs leading-relaxed text-[var(--mut)]">
          {error || 'این بخش فقط برای نیروهای سرویس‌دهنده فعال که شماره موبایل آن‌ها توسط مدیر سالن ثبت شده قابل مشاهده است.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => loadPortal(jmonth)}
            className="min-h-[40px] rounded-xl bg-[var(--primary)] px-4 text-xs font-extrabold text-white"
          >
            تلاش مجدد
          </button>
          {onSwitchToCustomer && (
            <button
              type="button"
              onClick={onSwitchToCustomer}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--line)] px-4 text-xs font-bold text-[var(--ink)]"
            >
              <ArrowRight className="h-4 w-4" />
              <span>بازگشت به نمای مشتری</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const { profile, salon, performance, payroll, periodLabel } = data;
  const contractSummary =
    profile.compensationType === 'fixed'
      ? `حقوق ثابت (${formatToman(profile.baseSalary)})`
      : profile.compensationType === 'commission'
      ? `پورسانت ${toPersianDigits(profile.commissionPct)}٪`
      : `ثابت + ${toPersianDigits(profile.commissionPct)}٪ پورسانت`;

  const upcomingList = data.bookings.filter(
    (b) => (b.status === 'pending' || b.status === 'confirmed') && b.date >= todayYmd
  );

  const staffTpl = studio?.systemTemplates?.staff_portal;
  const staffCtx: StudioDynamicContext = {
    ...dynamicContext,
    staff: {
      id: data.profile.id,
      name: data.profile.name,
      title: data.profile.title,
    },
    salon: {
      name: data.salon.displayName,
      neighborhood: data.salon.neighborhood,
    },
  };

  return (
    <div className="space-y-5">
      <StudioTemplateLayout
        blocks={staffTpl?.enabled ? staffTpl.blocks : undefined}
        defaultOrder={['SlotStaffWorkspace']}
        studio={studio}
        dynamicContext={staffCtx}
        viewer={viewer}
        pageKey="tpl:staff_portal"
        onAction={onStudioAction}
        customBlockWrapperClass="my-4"
        slots={{
          SlotStaffWorkspace: () => (
            <div className="space-y-5">
      {notice && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs font-bold ${
            notice.type === 'ok'
              ? 'bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]'
              : 'bg-[var(--status-err-bg)] text-[var(--status-err-ink)]'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="بستن پیام">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Jalali Month Switcher (shown on overview & earnings) */}
      {(section === 'staff_overview' || section === 'staff_earnings') && (
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--card)] p-1">
            <button
              type="button"
              aria-label="ماه قبل"
              onClick={() => setJmonth((m) => shiftJalaliMonth(m, -1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink)] hover:bg-[var(--surface)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="min-w-[110px] px-2 text-center text-xs font-extrabold text-[var(--ink)] tabular-nums">
              {formatJalaliMonthTitle(jmonth)}
            </span>
            <button
              type="button"
              aria-label="ماه بعد"
              onClick={() => setJmonth((m) => shiftJalaliMonth(m, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink)] hover:bg-[var(--surface)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
          {jmonth !== currentJmonth && (
            <button
              type="button"
              onClick={() => setJmonth(currentJmonth)}
              className="text-xs font-bold text-[var(--pro-ink)] hover:underline"
            >
              ماه جاری
            </button>
          )}
        </div>
      )}

      {/* 1. OVERVIEW */}
      {section === 'staff_overview' && (
        <div className="space-y-5">
          <section className="pro-hero-gradient rounded-[24px] p-5 sm:p-6 text-white">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 rounded-2xl border-2 border-white/25 object-cover shrink-0 bg-white/10"
                />
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-semibold text-[#99F6E4]">
                    {salon.displayName} · {salon.neighborhood}
                  </div>
                  <h1 className="text-xl sm:text-2xl font-extrabold truncate">{profile.name}</h1>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-white/85 tabular-nums">
                    <span>{profile.title}</span>
                    <span aria-hidden="true">·</span>
                    <span>{profile.employmentType === 'freelance' ? 'همکار آزاد' : 'پرسنل داخل سالن'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{contractSummary}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {toPersianDigits(profile.ratingAvg.toFixed(1))} ({toPersianDigits(profile.ratingCount)} نظر)
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSectionChange('staff_inventory')}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-xs font-extrabold text-[#0B3B39] hover:bg-[#F0FDFA] whitespace-nowrap shrink-0"
              >
                <Package className="h-4 w-4" />
                <span>ثبت برداشت از انبار</span>
              </button>
            </div>
          </section>

          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
              <div className="text-xs font-medium text-[var(--mut)]">درآمد خدمات شما ({periodLabel})</div>
              <div className="mt-1.5 text-lg sm:text-xl font-extrabold text-[var(--ink)] tabular-nums">
                {formatToman(performance.serviceRevenue)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
                میانگین هر خدمت: {formatToman(performance.avgTicket)}
              </div>
            </div>
            <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
              <div className="text-xs font-medium text-[var(--mut)]">خالص قابل دریافت شما</div>
              <div className="mt-1.5 text-lg sm:text-xl font-extrabold text-[var(--pro-ink)] tabular-nums">
                {formatToman(payroll.netPayable)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
                {COMP_LABEL[profile.compensationType]}
                {payroll.bonuses > 0 ? ` · پاداش: ${formatToman(payroll.bonuses)}` : ''}
              </div>
            </div>
            <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
              <div className="text-xs font-medium text-[var(--mut)]">مانده تسویه‌نشده</div>
              <div
                className={`mt-1.5 text-lg sm:text-xl font-extrabold tabular-nums ${
                  payroll.pendingAmount > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatToman(payroll.pendingAmount)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
                دریافتی تا الان: {formatToman(payroll.paidTotal)}
              </div>
            </div>
            <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
              <div className="text-xs font-medium text-[var(--mut)]">کارکرد ماه</div>
              <div className="mt-1.5 text-lg sm:text-xl font-extrabold text-[var(--ink)] tabular-nums">
                {toPersianDigits(performance.completedBookingsCount)} نوبت
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
                {formatMinutesFa(performance.workedMinutes)} · {toPersianDigits(performance.upcomingBookingsCount)}{' '}
                پیش‌رو
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section className="lg:col-span-7 rounded-[20px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-3.5">
                <h2 className="text-sm font-extrabold text-[var(--ink)]">نوبت‌های پیش‌روی شما</h2>
                <button
                  type="button"
                  onClick={() => onSectionChange('staff_bookings')}
                  className="text-xs font-bold text-[var(--pro-ink)] hover:underline"
                >
                  مشاهده همه
                </button>
              </div>
              {upcomingList.length === 0 ? (
                <p className="px-5 py-10 text-center text-xs text-[var(--mut)]">
                  نوبت پیش‌رویی در برنامه شما ثبت نشده است.
                </p>
              ) : (
                <div className="divide-y divide-[var(--line)]">
                  {upcomingList.slice(0, 6).map((b) => (
                    <div key={b.id} className="flex items-center justify-between gap-3 px-5 py-3.5 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--ink)] truncate">
                          {b.customerName} · {b.serviceTitle}
                        </div>
                        <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {getJalaaliDayLabel(b.date)}، ساعت {toPersianDigits(b.startTime)} ·{' '}
                          {BOOKING_STATUS_LABEL[b.status]}
                        </div>
                      </div>
                      <span className="font-bold text-[var(--ink)] tabular-nums shrink-0">
                        {formatToman(b.priceSnapshot)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="lg:col-span-5 rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-[var(--ink)]">خلاصه مالی و دیدگاه مشتریان</h2>
                <button
                  type="button"
                  onClick={() => onSectionChange('staff_earnings')}
                  className="text-xs font-bold text-[var(--pro-ink)] hover:underline"
                >
                  فیش کامل
                </button>
              </div>
              <div className="divide-y divide-[var(--line)] text-xs tabular-nums">
                <div className="flex justify-between py-2">
                  <span className="text-[var(--mut)]">حقوق ثابت</span>
                  <span className="font-bold text-[var(--ink)]">{formatToman(payroll.baseSalary)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[var(--mut)]">
                    پورسانت ({toPersianDigits(payroll.commissionPct)}٪)
                  </span>
                  <span className="font-bold text-[var(--ink)]">{formatToman(payroll.earnedCommission)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[var(--mut)]">پاداش‌ها</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    {formatToman(payroll.bonuses)}
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[var(--mut)]">برداشت انبار این ماه</span>
                  <span className="font-bold text-[var(--ink)]">
                    {toPersianDigits(performance.inventoryWithdrawalsCount)} بار (
                    {toPersianDigits(performance.totalWithdrawalsUnits)} واحد)
                  </span>
                </div>
              </div>

              {data.reviews.length > 0 && (
                <div className="border-t border-[var(--line)] pt-3 space-y-2">
                  <div className="text-xs font-bold text-[var(--ink)]">آخرین نظرات مشتریان شما</div>
                  {data.reviews.slice(0, 2).map((rv) => (
                    <div key={rv.id} className="rounded-xl bg-[var(--surface)] p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[var(--ink)]">{rv.customerName}</span>
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          {toPersianDigits(rv.staffRating ?? rv.rating)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--mut)] leading-relaxed">{rv.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* 2. EARNINGS & PAYSLIP */}
      {section === 'staff_earnings' && (
        <div className="space-y-5">
          <section className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <div className="text-[11px] font-bold text-[var(--pro-ink)]">{salon.displayName}</div>
                <h2 className="text-base font-extrabold text-[var(--ink)] mt-0.5">
                  فیش حقوقی {profile.name} · {periodLabel}
                </h2>
                <div className="text-xs text-[var(--mut)] mt-0.5">{contractSummary}</div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--line)] px-3.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] print:hidden"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>چاپ فیش</span>
              </button>
            </div>

            <div className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] text-xs tabular-nums">
              <div className="flex justify-between px-4 py-3">
                <span className="text-[var(--mut)]">حقوق ثابت ماهانه</span>
                <span className="font-bold text-[var(--ink)]">{formatToman(payroll.baseSalary)}</span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-[var(--mut)]">
                  پورسانت ({toPersianDigits(payroll.commissionPct)}٪ از درآمد{' '}
                  {formatToman(payroll.commissionBaseRevenue)})
                </span>
                <span className="font-bold text-[var(--ink)]">{formatToman(payroll.earnedCommission)}</span>
              </div>
              {payroll.adjustments
                .filter((a) => a.kind === 'bonus')
                .map((a) => (
                  <div key={a.id} className="flex justify-between px-4 py-3">
                    <span className="text-emerald-700 dark:text-emerald-400">پاداش: {a.title}</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      + {formatToman(a.amount)}
                    </span>
                  </div>
                ))}
              {payroll.adjustments
                .filter((a) => a.kind === 'deduction')
                .map((a) => (
                  <div key={a.id} className="flex justify-between px-4 py-3">
                    <span className="text-rose-700 dark:text-rose-400">کسور: {a.title}</span>
                    <span className="font-bold text-rose-700 dark:text-rose-400">− {formatToman(a.amount)}</span>
                  </div>
                ))}
              <div className="flex justify-between bg-[var(--bg-soft)] px-4 py-3 font-extrabold">
                <span className="text-[var(--ink)]">جمع خالص قابل دریافت</span>
                <span className="text-[var(--ink)]">{formatToman(payroll.netPayable)}</span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-[var(--mut)]">پرداختی‌ها و مساعده‌های دریافت‌شده</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                  − {formatToman(payroll.paidTotal)}
                </span>
              </div>
              <div className="flex justify-between bg-[var(--pro-soft)] px-4 py-3.5 text-sm font-extrabold">
                <span className="text-[var(--ink)]">مانده تسویه‌نشده</span>
                <span className="text-[var(--pro-ink)]">{formatToman(payroll.pendingAmount)}</span>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
              <div className="border-b border-[var(--line)] px-5 py-3.5 text-sm font-extrabold text-[var(--ink)]">
                پرداختی‌های سالن به شما ({periodLabel})
              </div>
              {payroll.payments.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-[var(--mut)]">پرداختی در این ماه ثبت نشده است.</p>
              ) : (
                <div className="divide-y divide-[var(--line)] text-xs">
                  {payroll.payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 px-5 py-3 tabular-nums">
                      <div>
                        <div className="font-bold text-[var(--ink)]">
                          {p.payrollKind ? PAYROLL_KIND_LABEL[p.payrollKind] : p.category}
                        </div>
                        <div className="text-[11px] text-[var(--mut)]">
                          {getJalaaliNumericDate(p.date)} · {METHOD_LABEL[p.method]}
                          {p.note ? ` · ${p.note}` : ''}
                        </div>
                      </div>
                      <span className="font-extrabold text-emerald-700 dark:text-emerald-400">
                        {formatToman(p.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
              <div className="border-b border-[var(--line)] px-5 py-3.5 text-sm font-extrabold text-[var(--ink)]">
                ریز خدمات و درآمدهای ثبت‌شده ({periodLabel})
              </div>
              {data.recentEarnings.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-[var(--mut)]">
                  درآمد خدمتی در این ماه به نام شما ثبت نشده است.
                </p>
              ) : (
                <div className="divide-y divide-[var(--line)] text-xs">
                  {data.recentEarnings.map((e) => (
                    <div key={e.id} className="flex items-center justify-between gap-2 px-5 py-3 tabular-nums">
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--ink)] truncate">{e.title}</div>
                        <div className="text-[11px] text-[var(--mut)]">
                          {getJalaaliNumericDate(e.date)} · {METHOD_LABEL[e.method]}
                        </div>
                      </div>
                      <span className="font-bold text-[var(--ink)] shrink-0">{formatToman(e.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* 3. BOOKINGS */}
      {section === 'staff_bookings' && (
        <section className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--ink)]">
              <Calendar className="h-4 w-4 text-[var(--pro-ink)]" />
              <span>نوبت‌های اختصاصی شما</span>
            </div>
            <div className="flex items-center gap-1 rounded-xl bg-[var(--surface)] p-1">
              {(
                [
                  { id: 'upcoming', label: 'پیش‌رو' },
                  { id: 'completed', label: 'انجام‌شده' },
                  { id: 'all', label: 'همه' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setBookingFilter(f.id)}
                  className={`rounded-lg px-3 py-1.5 text-[11px] font-bold whitespace-nowrap ${
                    bookingFilter === f.id ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredBookings.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-[var(--mut)]">
              نوبتی در این دسته‌بندی برای شما ثبت نشده است.
            </div>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {filteredBookings.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs hover:bg-[var(--bg-soft)]/50"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-extrabold text-[var(--ink)]">
                      {b.customerName} · {b.serviceTitle}
                    </div>
                    <div className="text-[11px] text-[var(--mut)] tabular-nums">
                      {getJalaaliDayLabel(b.date)}، ساعت {toPersianDigits(b.startTime)} تا {toPersianDigits(b.endTime)}{' '}
                      · {b.source === 'walk_in' ? 'حضوری' : b.source === 'phone' ? 'تلفنی' : 'آنلاین'} ·{' '}
                      <span
                        className={
                          b.status === 'completed' || b.status === 'confirmed'
                            ? 'font-bold text-[var(--pro-ink)]'
                            : b.status === 'pending'
                            ? 'font-bold text-amber-700 dark:text-amber-400'
                            : 'font-bold text-rose-700 dark:text-rose-400'
                        }
                      >
                        {BOOKING_STATUS_LABEL[b.status]}
                      </span>
                    </div>
                  </div>
                  <div className="text-end tabular-nums shrink-0">
                    <div className="font-extrabold text-[var(--ink)]">{formatToman(b.priceSnapshot)}</div>
                    {b.paymentStatus && (
                      <div className="text-[10px] text-[var(--mut)]">
                        {b.paymentStatus === 'paid'
                          ? 'تسویه‌شده'
                          : b.paymentStatus === 'credit'
                          ? 'نسیه'
                          : 'در انتظار تسویه'}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. INVENTORY WITHDRAWAL */}
      {section === 'staff_inventory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-7 rounded-[20px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
            <div className="space-y-3 border-b border-[var(--line)] p-4">
              <div>
                <h2 className="text-sm font-extrabold text-[var(--ink)]">برداشت مواد مصرفی از انبار سالن</h2>
                <p className="text-[11px] text-[var(--mut)] mt-0.5">
                  تعداد مصرفی را انتخاب و ثبت کنید تا به‌صورت خودکار از موجودی انبار کسر و در کاردکس ذخیره شود.
                </p>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--mut)]" />
                <input
                  type="search"
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                  placeholder="جستجوی نام کالا یا دسته‌بندی..."
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] ps-9 pe-3 text-xs text-[var(--ink)]"
                />
              </div>
            </div>

            {filteredInventory.length === 0 ? (
              <p className="px-5 py-10 text-center text-xs text-[var(--mut)]">کالایی یافت نشد.</p>
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {filteredInventory.map((item) => {
                  const qty = qtyMap[item.id] ?? 1;
                  const busy = withdrawingId === item.id;
                  const isOut = item.stock <= 0;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-[var(--ink)] truncate">{item.name}</div>
                        <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                          {item.category ? `${item.category} · ` : ''}
                          موجودی:{' '}
                          <strong
                            className={
                              isOut
                                ? 'text-rose-700 dark:text-rose-400'
                                : item.isLow
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-[var(--ink)]'
                            }
                          >
                            {toPersianDigits(item.stock)} {item.unit}
                          </strong>
                          {item.isLow && !isOut ? ' · کمبود موجودی' : ''}
                          {isOut ? ' · ناموجود' : ''}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <div className="inline-flex items-center rounded-xl border border-[var(--line)] bg-[var(--bg)]">
                          <button
                            type="button"
                            aria-label="کاهش"
                            disabled={isOut || qty <= 1}
                            onClick={() => setQtyMap((p) => ({ ...p, [item.id]: Math.max(1, qty - 1) }))}
                            className="flex h-8 w-8 items-center justify-center text-[var(--ink)] disabled:opacity-40"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[26px] text-center font-extrabold tabular-nums text-[var(--ink)]">
                            {toPersianDigits(qty)}
                          </span>
                          <button
                            type="button"
                            aria-label="افزایش"
                            disabled={isOut || qty >= item.stock}
                            onClick={() =>
                              setQtyMap((p) => ({ ...p, [item.id]: Math.min(item.stock, qty + 1) }))
                            }
                            className="flex h-8 w-8 items-center justify-center text-[var(--ink)] disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={busy || isOut || qty > item.stock}
                          onClick={() => handleQuickWithdraw(item, qty)}
                          className="min-h-[34px] rounded-xl bg-[var(--primary)] px-3 text-xs font-bold text-white hover:bg-[var(--acc-deep)] disabled:opacity-40 whitespace-nowrap"
                        >
                          ثبت برداشت
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveItem(item);
                            setModalType('consume');
                            setModalQty(String(qty));
                            setModalBookingId('');
                            setModalNote('');
                            setModalErr(null);
                          }}
                          className="min-h-[34px] rounded-xl border border-[var(--line)] px-2.5 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap"
                        >
                          با توضیح / مرجوع
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 rounded-[20px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
            <div className="border-b border-[var(--line)] px-4 py-3.5 text-sm font-extrabold text-[var(--ink)]">
              تاریخچه برداشت‌های من ({toPersianDigits(data.myMovements.length)})
            </div>
            {data.myMovements.length === 0 ? (
              <p className="px-4 py-10 text-center text-xs text-[var(--mut)]">
                هنوز برداشتی به نام شما ثبت نشده است.
              </p>
            ) : (
              <div className="divide-y divide-[var(--line)] max-h-[520px] overflow-y-auto text-xs">
                {data.myMovements.map((m) => {
                  const isReturn = m.delta > 0;
                  return (
                    <div key={m.id} className="flex items-start justify-between gap-2.5 px-4 py-3">
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--ink)] truncate">{m.itemName}</div>
                        <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                          {MOV_LABEL[m.type]} · {getJalaaliDateFull(m.createdAt)}
                        </div>
                        {m.note && <div className="text-[11px] text-[var(--mut)] mt-0.5">{m.note}</div>}
                      </div>
                      <span
                        className={`inline-flex items-center gap-0.5 font-extrabold tabular-nums shrink-0 ${
                          isReturn ? 'text-[var(--pro-ink)]' : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {isReturn ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                        {isReturn ? `+${toPersianDigits(m.delta)}` : toPersianDigits(m.delta)} {m.unit}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Detailed Withdraw / Return Modal */}
      {activeItem && (
        <div
          onClick={() => setActiveItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitModalWithdraw}
            className="w-full max-w-md rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--ink)]">{activeItem.name}</h3>
                <div className="text-[11px] text-[var(--mut)] tabular-nums">
                  موجودی فعلی: {toPersianDigits(activeItem.stock)} {activeItem.unit}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                aria-label="بستن"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--mut)] hover:bg-[var(--surface)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalErr && (
              <div className="rounded-xl bg-[var(--status-err-bg)] px-3 py-2 text-xs font-bold text-[var(--status-err-ink)]">
                {modalErr}
              </div>
            )}

            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface)] p-1">
              <button
                type="button"
                onClick={() => setModalType('consume')}
                className={`rounded-lg py-2 text-xs font-bold ${
                  modalType === 'consume' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'
                }`}
              >
                برداشت مصرفی
              </button>
              <button
                type="button"
                onClick={() => setModalType('return')}
                className={`rounded-lg py-2 text-xs font-bold ${
                  modalType === 'return' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'
                }`}
              >
                مرجوع به انبار
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                تعداد ({activeItem.unit})
              </label>
              <input
                type="number"
                min={1}
                max={500}
                required
                value={modalQty}
                onChange={(e) => setModalQty(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-sm font-bold tabular-nums text-[var(--ink)]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ink)] mb-1">اتصال به نوبت شما (اختیاری)</label>
              <select
                value={modalBookingId}
                onChange={(e) => setModalBookingId(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
              >
                <option value="">بدون اتصال به نوبت</option>
                {data.bookings.slice(0, 15).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.customerName} · {b.serviceTitle} ({getJalaaliNumericDate(b.date)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ink)] mb-1">یادداشت (اختیاری)</label>
              <input
                type="text"
                value={modalNote}
                onChange={(e) => setModalNote(e.target.value)}
                placeholder="مثلاً: استفاده در اتاق لیزر ۲"
                className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] pt-3">
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="min-h-[38px] rounded-xl border border-[var(--line)] px-4 text-xs font-bold text-[var(--ink)]"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingModal}
                className="min-h-[38px] rounded-xl bg-[var(--primary)] px-4 text-xs font-extrabold text-white disabled:opacity-50"
              >
                {savingModal ? 'در حال ثبت...' : modalType === 'consume' ? 'ثبت برداشت' : 'ثبت مرجوعی'}
              </button>
            </div>
          </form>
        </div>
      )}
            </div>
          ),
        }}
      />
    </div>
  );
}
