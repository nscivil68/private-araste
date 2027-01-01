import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Copy,
  CreditCard,
  Download,
  Eye,
  FileJson,
  FileSpreadsheet,
  FileText,
  Gift,
  HeartHandshake,
  MessageSquare,
  Paintbrush,
  Palette,
  Puzzle,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  AUDIT_ACTION_LABELS_FA,
  exportJsonFile,
  exportRowsToCsv,
  formatUptimeFa,
  ROLE_LABELS_FA,
  type AdminOverviewPayload,
} from '../lib/studioHelpers';
import {
  BOOKING_STATUS_LABEL,
  formatToman,
  getJalaaliDateFull,
  getJalaaliNumericDate,
  RISK_TIER_LABEL,
  toPersianDigits,
  VERIFICATION_STATUS_LABEL,
} from '../shared/fa';
import type {
  AftercareCard,
  AuditLogEntry,
  AppLogEntry,
  Booking,
  BookingStatus,
  LedgerEntry,
  SalonClient,
  SmsReminderLog,
  User,
  UserRole,
} from '../shared/types';
import type { StudioSection } from './AdminDashboardView';
import { WorkspaceAnalyticsPanel } from './WorkspaceAnalyticsPanel';

export interface BookingInspectPayload {
  booking: Booking;
  provider: {
    id: string;
    displayName: string;
    slug: string;
    neighborhood: string;
    phoneMasked?: string;
    verificationStatus: string;
    isPublic: boolean;
    maxRiskTier: number;
  } | null;
  specialist: {
    id: string;
    name: string;
    title: string;
    mobile?: string;
    compensationType?: string;
    commissionPct: number;
    isActive: boolean;
  } | null;
  customer: {
    id: string;
    firstName: string;
    lastName: string;
    mobile: string;
    status: string;
    pointsBalance: number;
    createdAt: string;
  } | null;
  salonClient: SalonClient | null;
  smsLogs: SmsReminderLog[];
  aftercareCard: AftercareCard | null;
  ledgerEntries: LedgerEntry[];
  auditLogs: AuditLogEntry[];
  relatedLogs: AppLogEntry[];
}

export function getBookingStatusClass(status: BookingStatus): string {
  switch (status) {
    case 'confirmed':
      return 'bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300';
    case 'completed':
      return 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300';
    case 'pending':
      return 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300';
    case 'no_show':
      return 'bg-purple-50 text-purple-800 dark:bg-purple-950/40 dark:text-purple-300';
    case 'cancelled':
    case 'rejected':
      return 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300';
    default:
      return 'bg-[var(--surface)] text-[var(--mut)]';
  }
}

export function BookingInspectModal({
  bookingId,
  onClose,
  onStatusUpdated,
  onSuccess,
  onError,
}: {
  bookingId: string | null;
  onClose: () => void;
  onStatusUpdated: () => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [inspect, setInspect] = useState<BookingInspectPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [savingStatus, setSavingStatus] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    if (!bookingId) {
      setInspect(null);
      return;
    }
    let active = true;
    setLoading(true);
    setReason('');
    apiFetch<BookingInspectPayload>(`/admin/bookings/${encodeURIComponent(bookingId)}/inspect`)
      .then((res) => {
        if (!active) return;
        setInspect(res);
        setNote(res.booking.internalNote || '');
      })
      .catch((err) => {
        if (!active) return;
        onError(err instanceof Error ? err.message : 'خطا در دریافت پرونده نوبت');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bookingId, onError]);

  if (!bookingId) return null;

  const applyStatus = async (status: BookingStatus) => {
    setSavingStatus(true);
    try {
      await apiFetch(`/admin/bookings/${encodeURIComponent(bookingId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason: reason.trim(), notifyCustomer }),
      });
      const updated = await apiFetch<BookingInspectPayload>(
        `/admin/bookings/${encodeURIComponent(bookingId)}/inspect`
      );
      setInspect(updated);
      setReason('');
      onSuccess(`وضعیت نوبت به «${BOOKING_STATUS_LABEL[status]}» تغییر یافت.`);
      onStatusUpdated();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تغییر وضعیت ناموفق بود.');
    } finally {
      setSavingStatus(false);
    }
  };

  const saveNote = async () => {
    setSavingNote(true);
    try {
      await apiFetch(`/admin/bookings/${encodeURIComponent(bookingId)}/note`, {
        method: 'PATCH',
        body: JSON.stringify({ internalNote: note }),
      });
      onSuccess('یادداشت پشتیبانی روی پرونده نوبت ذخیره شد.');
      onStatusUpdated();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'ذخیره یادداشت ناموفق بود.');
    } finally {
      setSavingNote(false);
    }
  };

  const bk = inspect?.booking;
  const totalAmount = bk ? (bk.priceSnapshot || 0) + (bk.travelFee || 0) : 0;
  const smsStatusFa: Record<string, string> = {
    scheduled: 'در صف ارسال',
    sent: 'ارسال‌شده',
    failed: 'ناموفق',
    cancelled: 'لغوشده',
  };

  const handleExportDossierJson = () => {
    if (!inspect || !bk) return;
    exportJsonFile(`arasteh-booking-${bk.id}.json`, inspect);
    onSuccess(`فایل JSON پرونده نوبت ${bk.id} آماده دانلود شد.`);
  };

  const handleExportDossierCsv = () => {
    if (!inspect || !bk) return;
    exportRowsToCsv(
      `arasteh-booking-${bk.id}.csv`,
      [
        'شناسه نوبت',
        'وضعیت',
        'نام مشتری',
        'موبایل مشتری',
        'مرکز / سالن',
        'متخصص',
        'خدمت',
        'تاریخ',
        'ساعت',
        'مبلغ کل (تومان)',
        'تخفیف کارت هدیه',
        'تعداد عدم حضور',
        'دلیل لغو / تغییر وضعیت',
        'یادداشت داخلی پشتیبانی',
        'تعداد پیامک‌ها',
      ],
      [
        [
          bk.id,
          BOOKING_STATUS_LABEL[bk.status],
          bk.customerName,
          inspect.customer?.mobile || bk.customerMobile || '',
          inspect.provider?.displayName || bk.providerName,
          inspect.specialist?.name || bk.staffName || '',
          bk.serviceTitle,
          getJalaaliNumericDate(bk.date),
          bk.startTime,
          totalAmount,
          bk.giftCardDiscount || 0,
          inspect.salonClient?.noShowCount || 0,
          bk.cancelReason || '',
          bk.internalNote || '',
          inspect.smsLogs.length,
        ],
      ]
    );
    onSuccess(`فایل اکسل (CSV) پرونده نوبت ${bk.id} آماده دانلود شد.`);
  };

  const handleCopyDossierSummary = async () => {
    if (!inspect || !bk) return;
    const lines = [
      `پرونده نوبت آراسته — ${bk.id}`,
      `وضعیت: ${BOOKING_STATUS_LABEL[bk.status]}`,
      `خدمت: ${bk.serviceTitle}`,
      `تاریخ و ساعت: ${getJalaaliNumericDate(bk.date)} ساعت ${bk.startTime}`,
      `مشتری: ${bk.customerName} (${inspect.customer?.mobile || bk.customerMobile || '—'})`,
      `سالن: ${inspect.provider?.displayName || bk.providerName}`,
      `متخصص: ${inspect.specialist?.name || bk.staffName || 'تخصیص‌یافته نشده'}`,
      `مبلغ کل: ${formatToman(totalAmount)}`,
      bk.giftCardDiscount ? `کارت هدیه: ${formatToman(bk.giftCardDiscount)}` : '',
      inspect.salonClient ? `مراجعه: ${inspect.salonClient.visitsCount} | عدم حضور: ${inspect.salonClient.noShowCount || 0}` : '',
      bk.cancelReason ? `دلیل لغو/تغییر وضعیت: ${bk.cancelReason}` : '',
      bk.internalNote ? `یادداشت پشتیبانی: ${bk.internalNote}` : '',
      `تعداد پیامک‌ها: ${inspect.smsLogs.length}`,
      `اسناد دفتر کل: ${inspect.ledgerEntries.length}`,
    ].filter(Boolean);
    const text = lines.join('\n');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', 'true');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      onSuccess('متن خلاصه پرونده در حافظه کپی شد.');
    } catch {
      onError('کپی متن پرونده ممکن نشد. لطفاً از دکمه دانلود استفاده کنید.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--line)]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-extrabold text-[var(--ink)]">پرونده ۳۶۰ درجه نوبت</h3>
              <span className="font-mono-tabular text-[11px] text-[var(--mut)]" dir="ltr">
                {bookingId}
              </span>
              {bk && (
                <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${getBookingStatusClass(bk.status)}`}>
                  {BOOKING_STATUS_LABEL[bk.status]}
                </span>
              )}
            </div>
            {bk && (
              <div className="text-xs text-[var(--mut)] mt-1 tabular-nums">
                {bk.serviceTitle} · {getJalaaliNumericDate(bk.date)} ساعت {toPersianDigits(bk.startTime)} · مبلغ:{' '}
                <strong className="text-[var(--ink)]">{formatToman(totalAmount)}</strong>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-[var(--surface)] text-[var(--ink)]"
            aria-label="بستن"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading || !inspect || !bk ? (
          <div className="py-12 text-center text-xs text-[var(--mut)]">در حال بارگذاری جزئیات کامل پرونده...</div>
        ) : (
          <div className="space-y-5 text-xs">
            {/* Download / Copy Actions */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
              <span className="text-[11px] font-bold text-[var(--mut)] ms-1">خروجی پرونده:</span>
              <button
                type="button"
                onClick={handleExportDossierJson}
                className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 text-xs font-bold text-white cursor-pointer"
              >
                <FileJson className="h-3.5 w-3.5" />
                دانلود پرونده (JSON)
              </button>
              <button
                type="button"
                onClick={handleExportDossierCsv}
                className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] px-3.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                دانلود اکسل (CSV)
              </button>
              <button
                type="button"
                onClick={handleCopyDossierSummary}
                className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                کپی متن پرونده
              </button>
            </div>

            {/* Override Controls */}
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)]/55 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-extrabold text-[var(--ink)]">اقدام سریع پشتیبانی و تغییر وضعیت</div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--mut)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyCustomer}
                    onChange={(e) => setNotifyCustomer(e.target.checked)}
                    className="accent-[var(--primary)]"
                  />
                  ارسال اعلان تغییر وضعیت به مشتری
                </label>
              </div>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="توضیح یا دلیل تغییر وضعیت (اختیاری — در گزارش ممیزی ثبت می‌شود)..."
                className="w-full h-9 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-xs"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={savingStatus || bk.status === 'confirmed'}
                  onClick={() => applyStatus('confirmed')}
                  className="h-9 inline-flex items-center gap-1 rounded-lg bg-sky-600 text-white px-3.5 text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  تأیید نوبت
                </button>
                <button
                  type="button"
                  disabled={savingStatus || bk.status === 'completed'}
                  onClick={() => applyStatus('completed')}
                  className="h-9 inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-3.5 text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  انجام شد
                </button>
                <button
                  type="button"
                  disabled={savingStatus || bk.status === 'no_show'}
                  onClick={() => applyStatus('no_show')}
                  className="h-9 inline-flex items-center gap-1 rounded-lg bg-purple-600 text-white px-3.5 text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  <UserX className="h-3.5 w-3.5" />
                  عدم حضور
                </button>
                <button
                  type="button"
                  disabled={savingStatus || bk.status === 'cancelled'}
                  onClick={() => applyStatus('cancelled')}
                  className="h-9 inline-flex items-center gap-1 rounded-lg border border-red-300 bg-[var(--bg)] text-red-600 px-3.5 text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  لغو نوبت
                </button>
                <button
                  type="button"
                  disabled={savingStatus || bk.status === 'rejected'}
                  onClick={() => applyStatus('rejected')}
                  className="h-9 inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] px-3.5 text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  رد درخواست
                </button>
              </div>
              {bk.cancelReason && (
                <div className="text-[11px] text-red-600">آخرین دلیل ثبت‌شده: {bk.cancelReason}</div>
              )}
            </div>

            {/* 3-Party Info Grid: Customer, Salon, Specialist */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-xl border border-[var(--line)] p-3.5 space-y-1">
                <div className="text-[11px] font-bold text-[var(--mut)]">مشتری</div>
                <div className="font-extrabold text-[var(--ink)]">{bk.customerName}</div>
                <div className="font-mono-tabular text-[var(--ink)]" dir="ltr">
                  {inspect.customer?.mobile || bk.customerMobile || '—'}
                </div>
                {inspect.customer && (
                  <div className="text-[11px] text-[var(--mut)] tabular-nums">
                    وضعیت: {inspect.customer.status === 'active' ? 'فعال' : 'مسدود'} · امتیاز:{' '}
                    {toPersianDigits(inspect.customer.pointsBalance)}
                  </div>
                )}
                {inspect.salonClient && (
                  <div className="text-[11px] text-[var(--mut)] tabular-nums">
                    مراجعه: {toPersianDigits(inspect.salonClient.visitsCount)} · عدم حضور:{' '}
                    <span className={inspect.salonClient.noShowCount ? 'text-purple-600 font-bold' : ''}>
                      {toPersianDigits(inspect.salonClient.noShowCount || 0)}
                    </span>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[var(--line)] p-3.5 space-y-1">
                <div className="text-[11px] font-bold text-[var(--mut)]">مرکز / سالن</div>
                <div className="font-extrabold text-[var(--ink)]">
                  {inspect.provider?.displayName || bk.providerName}
                </div>
                <div className="text-[11px] text-[var(--mut)]">
                  {inspect.provider?.neighborhood || '—'} ·{' '}
                  {inspect.provider?.isPublic ? 'منتشرشده' : 'مخفی'}
                </div>
                {inspect.provider?.phoneMasked && (
                  <div className="font-mono-tabular text-[11px] text-[var(--ink)]" dir="ltr">
                    {inspect.provider.phoneMasked}
                  </div>
                )}
                <div className="text-[11px] text-[var(--mut)]">
                  تأییدیه: {inspect.provider?.verificationStatus ? VERIFICATION_STATUS_LABEL[inspect.provider.verificationStatus as keyof typeof VERIFICATION_STATUS_LABEL] || inspect.provider.verificationStatus : '—'}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--line)] p-3.5 space-y-1">
                <div className="text-[11px] font-bold text-[var(--mut)]">متخصص</div>
                <div className="font-extrabold text-[var(--ink)]">
                  {inspect.specialist?.name || bk.staffName || 'تخصیص‌یافته نشده'}
                </div>
                <div className="text-[11px] text-[var(--mut)]">{inspect.specialist?.title || '—'}</div>
                {inspect.specialist?.mobile && (
                  <div className="font-mono-tabular text-[11px] text-[var(--ink)]" dir="ltr">
                    {inspect.specialist.mobile}
                  </div>
                )}
                {inspect.specialist && (
                  <div className="text-[11px] text-[var(--mut)] tabular-nums">
                    پورسانت: {toPersianDigits(inspect.specialist.commissionPct)}٪ ·{' '}
                    {inspect.specialist.isActive ? 'فعال' : 'غیرفعال'}
                  </div>
                )}
              </div>
            </div>

            {/* Financials & Loyalty summary */}
            <div className="rounded-xl border border-[var(--line)] p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
              <div>
                <div className="text-[11px] text-[var(--mut)]">مبلغ پایه + ایاب‌ذهاب</div>
                <div className="font-extrabold text-[var(--ink)] mt-0.5">{formatToman(totalAmount)}</div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--mut)]">کارت هدیه استفاده‌شده</div>
                <div className="font-bold text-[var(--ink)] mt-0.5">
                  {bk.giftCardDiscount ? formatToman(bk.giftCardDiscount) : '—'}
                  {bk.giftCardRefunded ? ' (بازگشت‌شده)' : ''}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--mut)]">امتیاز و مهر وفاداری</div>
                <div className="font-bold text-[var(--ink)] mt-0.5">
                  {bk.pointsEarned ? `+${toPersianDigits(bk.pointsEarned)} امتیاز` : '۰ امتیاز'}
                  {bk.stampAwarded ? ' · مهر ثبت‌شده' : ''}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--mut)]">ثبت تسویه در دفتر کل</div>
                <div className="font-bold text-[var(--ink)] mt-0.5">
                  {inspect.ledgerEntries.length > 0
                    ? `${toPersianDigits(inspect.ledgerEntries.length)} سند مالی`
                    : 'تسویه‌نشده'}
                </div>
              </div>
            </div>

            {/* Internal Support Note */}
            <div className="space-y-2">
              <div className="font-extrabold text-[var(--ink)]">یادداشت داخلی پشتیبانی (مشتری نمی‌بیند)</div>
              <div className="flex flex-col sm:flex-row gap-2">
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="جزئیات پیگیری، تماس با سالن یا مشتری، یا نتیجه بررسی..."
                  className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5 text-xs"
                />
                <button
                  type="button"
                  disabled={savingNote}
                  onClick={saveNote}
                  className="h-10 sm:self-end inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 text-xs font-bold text-white whitespace-nowrap disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  ذخیره یادداشت
                </button>
              </div>
            </div>

            {/* SMS & Aftercare */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-[var(--line)] p-3.5 space-y-2">
                <div className="font-extrabold text-[var(--ink)]">
                  تاریخچه پیامک یادآور ({toPersianDigits(inspect.smsLogs.length)})
                </div>
                {inspect.smsLogs.length === 0 ? (
                  <p className="text-[11px] text-[var(--mut)]">پیامکی برای این نوبت ثبت نشده است.</p>
                ) : (
                  <div className="space-y-1.5">
                    {inspect.smsLogs.map((s) => (
                      <div key={s.id} className="rounded-lg bg-[var(--surface)] px-2.5 py-2 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[var(--ink)]">{smsStatusFa[s.status] || s.status}</span>
                          <span className="text-[var(--mut)] font-mono-tabular" dir="ltr">
                            {s.recipientMobile}
                          </span>
                        </div>
                        <div className="text-[var(--mut)] mt-0.5 truncate">{s.message}</div>
                        {s.errorMessage && <div className="text-red-600 mt-0.5">خطا: {s.errorMessage}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[var(--line)] p-3.5 space-y-2">
                <div className="font-extrabold text-[var(--ink)]">کارت مراقبت بعد از خدمت</div>
                {!inspect.aftercareCard ? (
                  <p className="text-[11px] text-[var(--mut)]">کارت مراقبتی برای این نوبت ثبت نشده است.</p>
                ) : (
                  <div className="space-y-1 text-[11px]">
                    <div className="font-bold text-[var(--ink)]">{inspect.aftercareCard.title}</div>
                    {inspect.aftercareCard.beautyFormula && (
                      <div className="text-[var(--mut)]">فرمول: {inspect.aftercareCard.beautyFormula}</div>
                    )}
                    <div className="text-[var(--mut)] tabular-nums">
                      توصیه‌ها: {toPersianDigits(inspect.aftercareCard.dos.length)} · پرهیز:{' '}
                      {toPersianDigits(inspect.aftercareCard.donts.length)}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Audit & App Logs */}
            {(inspect.auditLogs.length > 0 || inspect.relatedLogs.length > 0) && (
              <div className="rounded-xl border border-[var(--line)] p-3.5 space-y-2">
                <div className="font-extrabold text-[var(--ink)]">لاگ‌ها و تاریخچه تغییرات این نوبت</div>
                <div className="space-y-1 text-[11px] max-h-40 overflow-y-auto">
                  {inspect.auditLogs.map((a) => (
                    <div key={a.id} className="flex flex-wrap justify-between gap-2 py-1 border-b border-[var(--line)] last:border-0">
                      <span className="text-[var(--ink)] font-semibold">
                        {AUDIT_ACTION_LABELS_FA[a.action] || a.action}{' '}
                        <span className="text-[var(--mut)] font-normal">
                          ({ROLE_LABELS_FA[a.actorRole as UserRole] || a.actorRole})
                        </span>
                      </span>
                      <span className="text-[var(--mut)] tabular-nums">{getJalaaliDateFull(a.createdAt)}</span>
                    </div>
                  ))}
                  {inspect.relatedLogs.map((l) => (
                    <div key={l.id} className="flex flex-wrap justify-between gap-2 py-1 border-b border-[var(--line)] last:border-0">
                      <span className={l.level === 'error' ? 'text-red-600' : l.level === 'warn' ? 'text-amber-600' : 'text-[var(--mut)]'}>
                        {l.message}
                      </span>
                      <span className="text-[var(--mut)] tabular-nums">{getJalaaliDateFull(l.createdAt)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function DeveloperOverviewHub({
  data,
  user,
  exportingZip,
  onDownloadZip,
  onNavigate,
  onOpenBuilder,
  onSuccess,
  onError,
  onRefresh,
  onInspectBooking,
}: {
  data: AdminOverviewPayload;
  user: User;
  exportingZip: boolean;
  onDownloadZip: () => void;
  onNavigate: (s: StudioSection) => void;
  onOpenBuilder: (target: string) => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
  onRefresh: (refreshHome?: boolean) => void;
  onInspectBooking: (bookingId: string) => void;
}) {
  const [bkStatusFilter, setBkStatusFilter] = useState<'all' | BookingStatus>('all');
  const [bkProviderFilter, setBkProviderFilter] = useState<string>('all');
  const [bkQuery, setBkQuery] = useState('');
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [logLevelFilter, setLogLevelFilter] = useState<'all' | 'error' | 'warn'>('all');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const stats = useMemo(() => {
    if (data.bookingStats) return data.bookingStats;
    const all = data.bookings;
    const completedGmv = all
      .filter((b) => b.status === 'completed')
      .reduce((s, b) => s + (b.priceSnapshot || 0) + (b.travelFee || 0), 0);
    const confirmedGmv = all
      .filter((b) => b.status === 'confirmed')
      .reduce((s, b) => s + (b.priceSnapshot || 0) + (b.travelFee || 0), 0);
    return {
      total: all.length,
      pending: all.filter((b) => b.status === 'pending').length,
      confirmed: all.filter((b) => b.status === 'confirmed').length,
      completed: all.filter((b) => b.status === 'completed').length,
      cancelled: all.filter((b) => b.status === 'cancelled').length,
      rejected: all.filter((b) => b.status === 'rejected').length,
      noShow: all.filter((b) => b.status === 'no_show').length,
      expired: all.filter((b) => b.status === 'expired').length,
      todayCount: 0,
      completedGmv,
      confirmedGmv,
      cancelledGmv: 0,
      noShowGmv: 0,
      grossBookingGmv: completedGmv + confirmedGmv,
      estimatedCommission: 0,
    };
  }, [data.bookingStats, data.bookings]);

  const filteredBookings = useMemo(() => {
    const q = bkQuery.trim().toLowerCase();
    return data.bookings
      .filter((b) => {
        if (bkStatusFilter === 'cancelled') {
          if (b.status !== 'cancelled' && b.status !== 'rejected') return false;
        } else if (bkStatusFilter !== 'all' && b.status !== bkStatusFilter) {
          return false;
        }
        if (bkProviderFilter !== 'all' && b.providerId !== bkProviderFilter) return false;
        if (!q) return true;
        return `${b.id} ${b.customerName} ${b.customerMobile || ''} ${b.providerName} ${b.serviceTitle} ${b.staffName || ''}`
          .toLowerCase()
          .includes(q);
      })
      .slice(0, 12);
  }, [data.bookings, bkStatusFilter, bkProviderFilter, bkQuery]);

  const filteredOverviewLogs = useMemo(() => {
    return data.appLogs
      .filter((l) => logLevelFilter === 'all' || l.level === logLevelFilter)
      .slice(0, 8);
  }, [data.appLogs, logLevelFilter]);

  const handleQuickStatus = async (bkId: string, nextStatus: BookingStatus) => {
    setBusyBookingId(bkId);
    try {
      await apiFetch(`/admin/bookings/${encodeURIComponent(bkId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, notifyCustomer: true }),
      });
      onSuccess(`وضعیت نوبت به «${BOOKING_STATUS_LABEL[nextStatus]}» تغییر کرد.`);
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تغییر وضعیت نوبت ناموفق بود.');
    } finally {
      setBusyBookingId(null);
    }
  };

  const pendingProductsCount = data.products.filter((p) => p.status === 'pending_review').length;
  const totalErrors = data.kpis.errorLogsCount;
  const frontendErrors = data.kpis.frontendErrorsCount ?? data.telemetry.clientErrors;
  const smsFailed = data.kpis.smsFailedCount ?? 0;
  const pendingSubs = data.kpis.pendingSubmissionsCount ?? 0;
  const errorRatePct =
    data.telemetry.totalRequests > 0
      ? ((data.telemetry.errorRequests / data.telemetry.totalRequests) * 100).toFixed(1)
      : '0';

  return (
    <div className="space-y-6">
      {/* Figma-inspired command header: dark operational surface + live telemetry */}
      <div className="relative overflow-hidden rounded-[28px] border border-slate-800 bg-[linear-gradient(120deg,#0f172a_0%,#172033_58%,#0f766e_145%)] p-5 text-white shadow-[0_18px_45px_rgba(15,23,42,0.18)] sm:p-6">
        <div className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-teal-400/10 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-300">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-300/10 px-2.5 py-1 text-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_0_4px_rgba(110,231,183,0.12)]" />
                سیستم زنده
              </span>
              <span>مرکز کنترل توسعه‌دهنده</span>
              <span className="text-slate-500">·</span>
              <span className="tabular-nums">سلام {user.firstName}</span>
            </div>
            <h1 className="text-xl font-extrabold leading-tight sm:text-2xl">همه‌چیز برای تصمیم‌گیری سریع، در یک نگاه</h1>
            <p className="max-w-xl text-xs leading-relaxed text-slate-300 sm:text-sm">
              نوبت‌ها، درآمد، عملکرد سالن‌ها و خطاهای زنده را از همین پیشخوان مدیریت کنید و فقط با چند کلیک وارد ابزار موردنیاز شوید.
            </p>
          </div>
          <div className="grid min-w-[280px] flex-1 grid-cols-2 gap-2 sm:max-w-[380px]">
            {[
              { label: 'آپتایم', value: formatUptimeFa(data.telemetry.uptimeSec, toPersianDigits) },
              { label: 'پاسخ متوسط', value: `${toPersianDigits(data.telemetry.avgLatencyMs)}ms` },
              { label: 'درخواست‌ها', value: toPersianDigits(data.telemetry.totalRequests) },
              { label: 'نرخ خطا', value: `${toPersianDigits(errorRatePct)}٪` },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-white/10 bg-white/[0.08] px-3.5 py-3 backdrop-blur-sm">
                <div className="text-[10px] font-semibold text-slate-400">{item.label}</div>
                <div className="mt-1 text-sm font-extrabold tabular-nums text-white">{item.value}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="relative mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={() => onRefresh()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-xs font-bold text-white transition-colors hover:bg-white/20 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            بروزرسانی زنده
          </button>
          <button
            type="button"
            disabled={exportingZip}
            onClick={onDownloadZip}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-extrabold text-slate-900 transition-colors hover:bg-teal-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>{exportingZip ? 'در حال بسته‌بندی...' : 'دانلود ZIP پروژه'}</span>
          </button>
          <span className="ms-auto text-[11px] text-slate-400 tabular-nums">خطای مرورگر: {toPersianDigits(frontendErrors)} · پیامک ناموفق: {toPersianDigits(smsFailed)}</span>
        </div>
      </div>

      <WorkspaceAnalyticsPanel
        title="تحلیل عملیاتی پلتفرم"
        subtitle="روند رزرو، گردش مالی و سلامت سرویس با داده‌های زندهٔ مرکز کنترل"
        trendTitle="روند روزانهٔ رزروها"
        points={(() => {
          const byDate = new Map<string, number>();
          data.bookings.forEach((booking) => byDate.set(booking.date, (byDate.get(booking.date) || 0) + 1));
          return Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b)).slice(-8).map(([label, value]) => ({ label: label.slice(5), value }));
        })()}
        kpis={[
          { label: 'کاربران فعال', value: toPersianDigits(data.kpis.activeUsers), detail: `${toPersianDigits(data.kpis.activeProviders)} سرویس‌دهنده`, tone: 'green' },
          { label: 'گردش ناخالص رزرو', value: formatToman(data.kpis.totalBookingGmv), detail: `${toPersianDigits(stats.completed)} رزرو انجام‌شده`, tone: 'blue' },
          { label: 'درآمد خالص پلتفرم', value: formatToman(data.kpis.platformNet), detail: `${toPersianDigits(data.kpis.activeSubscriptions)} اشتراک فعال`, tone: 'pink' },
          { label: 'رخدادهای خطا', value: toPersianDigits(totalErrors), detail: `نرخ درخواست ${toPersianDigits(errorRatePct)}٪`, tone: totalErrors > 0 ? 'amber' : 'green' },
        ]}
        segments={[
          { label: 'انجام‌شده', value: stats.completed, tone: 'green' },
          { label: 'در انتظار/تأییدشده', value: stats.pending + stats.confirmed, tone: 'blue' },
          { label: 'لغوشده/ردشده', value: stats.cancelled + stats.rejected, tone: 'pink' },
          { label: 'عدم حضور', value: stats.noShow, tone: 'amber' },
        ]}
        insight={totalErrors > 0 ? `${toPersianDigits(totalErrors)} خطای ثبت‌شده نیازمند بررسی در لاگ‌هاست.` : 'رخداد خطای عملیاتی ثبت‌شده‌ای در دادهٔ فعلی دیده نمی‌شود.'}
      />

      {/* Primary 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('operations')}
          className="group rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 text-start shadow-[0_8px_24px_rgba(15,23,42,0.04)] transition-all hover:-translate-y-0.5 hover:border-[var(--primary)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[var(--mut)]">
            <span>کل نوبت‌ها و وضعیت‌ها</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-[var(--primary)] dark:bg-emerald-950/40"><Calendar className="h-4 w-4" /></span>
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-[var(--ink)] tabular-nums">
            {toPersianDigits(stats.total)} نوبت
          </div>
          <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
            امروز {toPersianDigits(stats.todayCount)} · منتظر {toPersianDigits(stats.pending)} · انجام{' '}
            {toPersianDigits(stats.completed)} · عدم حضور {toPersianDigits(stats.noShow)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('finance')}
          className="group rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 text-start shadow-[0_8px_24px_rgba(15,23,42,0.04)] transition-all hover:-translate-y-0.5 hover:border-[var(--primary)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[var(--mut)]">
            <span>گردش نوبت‌ها و درآمد سالن‌ها</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-emerald-600 dark:bg-sky-950/40"><Wallet className="h-4 w-4" /></span>
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-[var(--ink)] tabular-nums">
            {formatToman(stats.grossBookingGmv)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
            دفتر کل سالن‌ها: {formatToman(data.kpis.salonsLedgerIncome ?? 0)} · کمیسیون تخمینی:{' '}
            {formatToman(stats.estimatedCommission)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('finance')}
          className="group rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 text-start shadow-[0_8px_24px_rgba(15,23,42,0.04)] transition-all hover:-translate-y-0.5 hover:border-[var(--primary)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[var(--mut)]">
            <span>درآمد پلتفرم و کارت هدیه</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-[var(--studio-ink)] dark:bg-violet-950/40"><CreditCard className="h-4 w-4" /></span>
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-[var(--ink)] tabular-nums">
            {formatToman(data.kpis.platformIncome)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
            خالص: {formatToman(data.kpis.platformNet)} · {toPersianDigits(data.kpis.activeSubscriptions)} اشتراک ·{' '}
            {toPersianDigits(data.kpis.giftCardsCount ?? 0)} کارت هدیه
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('logs')}
          className="group rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 text-start shadow-[0_8px_24px_rgba(15,23,42,0.04)] transition-all hover:-translate-y-0.5 hover:border-[var(--primary)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[var(--mut)]">
            <span>خطاها، هشدارها و پیامک</span>
            <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${totalErrors > 0 || smsFailed > 0 ? 'bg-red-50 text-red-600 dark:bg-red-950/40' : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40'}`}><Activity className="h-4 w-4" /></span>
          </div>
          <div
            className={`mt-1.5 text-xl font-extrabold tabular-nums ${
              totalErrors > 0 || smsFailed > 0 ? 'text-red-600 dark:text-red-400' : 'text-[var(--ink)]'
            }`}
          >
            {toPersianDigits(totalErrors)} خطا
          </div>
          <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
            مرورگر {toPersianDigits(frontendErrors)} · هشدار {toPersianDigits(data.kpis.warnLogsCount ?? 0)} · پیامک ناموفق{' '}
            {toPersianDigits(smsFailed)}
          </div>
        </button>
      </div>

      {/* Clickable Booking Status Breakdown Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {(
          [
            { id: 'all' as const, label: 'همه نوبت‌ها', count: stats.total, cls: 'text-[var(--ink)]' },
            { id: 'pending' as const, label: 'در انتظار تأیید', count: stats.pending, cls: 'text-amber-700 dark:text-amber-400' },
            { id: 'confirmed' as const, label: 'تأیید شده', count: stats.confirmed, cls: 'text-sky-700 dark:text-sky-400' },
            { id: 'completed' as const, label: 'انجام شده', count: stats.completed, cls: 'text-emerald-700 dark:text-emerald-400' },
            { id: 'no_show' as const, label: 'عدم حضور', count: stats.noShow, cls: 'text-purple-700 dark:text-purple-400' },
            { id: 'cancelled' as const, label: 'لغو شده', count: stats.cancelled + stats.rejected, cls: 'text-red-600 dark:text-red-400' },
          ] as const
        ).map((item) => {
          const active = bkStatusFilter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setBkStatusFilter(item.id)}
              className={`rounded-xl border px-3.5 py-2.5 text-start transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--primary)] bg-[var(--studio-soft)]'
                  : 'border-[var(--line)] bg-[var(--card)] hover:border-[var(--primary)]'
              }`}
            >
              <div className="text-[11px] text-[var(--mut)]">{item.label}</div>
              <div className={`mt-0.5 text-lg font-extrabold tabular-nums ${item.cls}`}>
                {toPersianDigits(item.count)}
              </div>
            </button>
          );
        })}
      </div>

      {/* Inline Live Booking Support Console */}
      <section className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
        <div className="p-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-[var(--ink)]">مدیریت سریع نوبت‌ها و پرونده‌ها</h2>
            <p className="text-[11px] text-[var(--mut)] mt-0.5">
              تأیید، تکمیل، ثبت عدم حضور، لغو (با بازگشت خودکار کارت هدیه و اطلاع صف انتظار) و باز کردن پرونده ۳۶۰ درجه.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[var(--mut)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={bkQuery}
                onChange={(e) => setBkQuery(e.target.value)}
                placeholder="جستجوی نام، موبایل، سالن، شناسه..."
                className="h-9 w-52 rounded-lg border border-[var(--line)] bg-[var(--bg)] ps-8 pe-3 text-xs"
              />
            </div>
            <select
              value={bkProviderFilter}
              onChange={(e) => setBkProviderFilter(e.target.value)}
              className="h-9 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs"
            >
              <option value="all">همه سالن‌ها و کلینیک‌ها</option>
              {data.providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayName}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onNavigate('operations')}
              className="h-9 rounded-lg border border-[var(--line)] px-3 text-xs font-bold text-[var(--studio-ink)] hover:border-[var(--primary)] cursor-pointer whitespace-nowrap"
            >
              همه نوبت‌ها ({toPersianDigits(stats.total)})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-[var(--surface)] text-[var(--mut)]">
              <tr>
                <th className="px-4 py-2.5 text-start">مشتری و تماس</th>
                <th className="px-4 py-2.5 text-start">مرکز / خدمت / متخصص</th>
                <th className="px-4 py-2.5 text-start">زمان</th>
                <th className="px-4 py-2.5 text-start">مبلغ</th>
                <th className="px-4 py-2.5 text-start">وضعیت</th>
                <th className="px-4 py-2.5 text-end">عملیات پشتیبانی</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {filteredBookings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-[var(--mut)]">
                    نوبتی مطابق فیلتر انتخابی یافت نشد.
                  </td>
                </tr>
              ) : (
                filteredBookings.map((bk) => {
                  const busy = busyBookingId === bk.id;
                  const amount = (bk.priceSnapshot || 0) + (bk.travelFee || 0);
                  return (
                    <tr key={bk.id} className="hover:bg-[var(--surface)]/40">
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="font-bold text-[var(--ink)]">{bk.customerName}</div>
                        <div className="text-[11px] text-[var(--mut)] font-mono-tabular" dir="ltr">
                          {bk.customerMobile || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-[var(--ink)]">{bk.providerName}</div>
                        <div className="text-[11px] text-[var(--mut)]">
                          {bk.serviceTitle}
                          {bk.staffName ? ` · ${bk.staffName}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 tabular-nums whitespace-nowrap text-[var(--mut)]">
                        <div>{getJalaaliNumericDate(bk.date)}</div>
                        <div className="text-[11px]">{toPersianDigits(bk.startTime)}</div>
                      </td>
                      <td className="px-4 py-2.5 tabular-nums font-bold text-[var(--ink)] whitespace-nowrap">
                        {formatToman(amount)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${getBookingStatusClass(bk.status)}`}>
                          {BOOKING_STATUS_LABEL[bk.status]}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {bk.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleQuickStatus(bk.id, 'confirmed')}
                              className="rounded-md bg-sky-600 text-white px-2 py-1 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                            >
                              تأیید
                            </button>
                          )}
                          {(bk.status === 'pending' || bk.status === 'confirmed') && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleQuickStatus(bk.id, 'completed')}
                                className="rounded-md bg-emerald-600 text-white px-2 py-1 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                              >
                                انجام
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleQuickStatus(bk.id, 'no_show')}
                                className="rounded-md bg-purple-600 text-white px-2 py-1 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                              >
                                عدم حضور
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleQuickStatus(bk.id, 'cancelled')}
                                className="rounded-md border border-red-300 text-red-600 px-2 py-1 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                              >
                                لغو
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => onInspectBooking(bk.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-1 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                          >
                            <Eye className="h-3 w-3" />
                            پرونده
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Salon Revenue & Performance Overview */}
      {data.providerStats && data.providerStats.length > 0 && (
        <section className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
          <div className="p-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-[var(--ink)]">درآمد، پرونده‌ها و عملکرد سالن‌ها و کلینیک‌ها</h2>
              <p className="text-[11px] text-[var(--mut)] mt-0.5">
                مقایسه گردش نوبت‌ها، دفتر کل سالن، تعداد متخصصان، مشتریان ثبت‌شده و آمار عدم حضور.
              </p>
            </div>
            <span className="text-[11px] text-[var(--mut)] tabular-nums">
              کل متخصصان: {toPersianDigits(data.kpis.totalStaffCount ?? 0)} · پرونده مشتریان:{' '}
              {toPersianDigits(data.kpis.totalClientsCount ?? 0)} · کارت مراقبت:{' '}
              {toPersianDigits(data.kpis.totalAftercareCount ?? 0)}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-[var(--surface)] text-[var(--mut)]">
                <tr>
                  <th className="px-4 py-2.5 text-start">مرکز</th>
                  <th className="px-4 py-2.5 text-start">نوبت‌ها (منتظر/انجام/عدم حضور)</th>
                  <th className="px-4 py-2.5 text-start">گردش نوبت‌ها</th>
                  <th className="px-4 py-2.5 text-start">دفتر کل (درآمد / خالص)</th>
                  <th className="px-4 py-2.5 text-start">تیم و پرونده</th>
                  <th className="px-4 py-2.5 text-start">وضعیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)] tabular-nums">
                {data.providerStats.map((ps) => (
                  <tr key={ps.id} className="hover:bg-[var(--surface)]/40">
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="font-bold text-[var(--ink)]">{ps.displayName}</div>
                      <div className="text-[11px] text-[var(--mut)]">
                        {ps.neighborhood} · {RISK_TIER_LABEL[ps.maxRiskTier]}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="font-bold text-[var(--ink)]">{toPersianDigits(ps.bookingCount)}</span>{' '}
                      <span className="text-[11px] text-[var(--mut)]">
                        ({toPersianDigits(ps.pendingCount)} / {toPersianDigits(ps.completedCount)} /{' '}
                        <span className={ps.noShowCount > 0 ? 'text-purple-600 font-bold' : ''}>
                          {toPersianDigits(ps.noShowCount)}
                        </span>
                        )
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-bold text-[var(--ink)] whitespace-nowrap">
                      {formatToman(ps.bookingGmv)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatToman(ps.ledgerIncome)}
                      </div>
                      <div className="text-[11px] text-[var(--mut)]">خالص: {formatToman(ps.ledgerNet)}</div>
                    </td>
                    <td className="px-4 py-2.5 text-[11px] text-[var(--mut)] whitespace-nowrap">
                      {toPersianDigits(ps.staffCount)} متخصص · {toPersianDigits(ps.clientCount)} پرونده ·{' '}
                      {toPersianDigits(ps.activeWaitlistCount)} صف
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-[11px] font-bold">
                      <span className={ps.isPublic ? 'text-emerald-700 dark:text-emerald-400' : 'text-[var(--mut)]'}>
                        {ps.isPublic ? 'منتشرشده' : 'مخفی'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Lower Split: Pending Cases / Alerts + Live Errors & Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[var(--ink)]">پرونده‌ها و موارد منتظر بررسی</h3>
            <button
              type="button"
              onClick={() => onNavigate('operations')}
              className="text-xs font-bold text-[var(--studio-ink)] hover:underline cursor-pointer"
            >
              مدیریت کامل
            </button>
          </div>
          {data.kpis.pendingVerifications === 0 &&
          pendingProductsCount === 0 &&
          smsFailed === 0 &&
          pendingSubs === 0 ? (
            <p className="text-xs text-[var(--mut)] py-4">
              همه پرونده‌های احراز هویت، محصولات، پیامک‌ها و فرم‌های پشتیبانی بررسی شده‌اند.
            </p>
          ) : (
            <div className="divide-y divide-[var(--line)] text-xs">
              {data.verifications
                .filter((v) => v.status === 'submitted')
                .map((v) => (
                  <div key={v.id} className="py-2.5 flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--ink)]">احراز هویت: {v.subjectName}</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('operations')}
                      className="text-[11px] font-bold text-[var(--studio-ink)] hover:underline cursor-pointer"
                    >
                      بررسی
                    </button>
                  </div>
                ))}
              {data.products
                .filter((p) => p.status === 'pending_review')
                .map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--ink)]">محصول جدید: {p.title}</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('operations')}
                      className="text-[11px] font-bold text-[var(--studio-ink)] hover:underline cursor-pointer"
                    >
                      بررسی
                    </button>
                  </div>
                ))}
              {smsFailed > 0 && (
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="font-semibold text-red-600 inline-flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {toPersianDigits(smsFailed)} پیامک یادآور ناموفق
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('logs')}
                    className="text-[11px] font-bold text-red-600 hover:underline cursor-pointer"
                  >
                    مشاهده خطا
                  </button>
                </div>
              )}
              {pendingSubs > 0 && (
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--ink)]">
                    {toPersianDigits(pendingSubs)} پیام/فرم جدید از کاربران
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('operations')}
                    className="text-[11px] font-bold text-[var(--studio-ink)] hover:underline cursor-pointer"
                  >
                    بررسی
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[var(--ink)]">آخرین لاگ‌ها و خطاهای زنده</h3>
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-0.5 rounded-lg bg-[var(--surface)] p-0.5 text-[11px] font-bold">
                {(
                  [
                    { id: 'all', l: 'همه' },
                    { id: 'error', l: 'خطا' },
                    { id: 'warn', l: 'هشدار' },
                  ] as const
                ).map((lv) => (
                  <button
                    key={lv.id}
                    type="button"
                    onClick={() => setLogLevelFilter(lv.id)}
                    className={`rounded-md px-2 py-0.5 cursor-pointer ${
                      logLevelFilter === lv.id ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'
                    }`}
                  >
                    {lv.l}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('logs')}
                className="text-xs font-bold text-[var(--studio-ink)] hover:underline cursor-pointer"
              >
                کنسول کامل
              </button>
            </div>
          </div>
          <div className="divide-y divide-[var(--line)] text-xs max-h-[290px] overflow-y-auto">
            {filteredOverviewLogs.length === 0 ? (
              <div className="py-6 text-center text-[var(--mut)]">هیچ خطا یا هشداری مطابق فیلتر ثبت نشده است.</div>
            ) : (
              filteredOverviewLogs.map((l) => {
                const open = expandedLogId === l.id;
                return (
                  <div key={l.id} className="py-2">
                    <button
                      type="button"
                      onClick={() => setExpandedLogId(open ? null : l.id)}
                      className="flex w-full items-center justify-between gap-2 text-start cursor-pointer"
                    >
                      <span className="truncate text-[var(--ink)]">
                        <strong
                          className={
                            l.level === 'error'
                              ? 'text-red-600 me-1.5'
                              : l.level === 'warn'
                              ? 'text-amber-600 me-1.5'
                              : 'text-emerald-600 me-1.5'
                          }
                        >
                          {l.level === 'error' ? 'خطا' : l.level === 'warn' ? 'هشدار' : 'ثبت'}
                        </strong>
                        {l.message}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[10px] text-[var(--mut)] tabular-nums shrink-0">
                        {getJalaaliDateFull(l.createdAt)}
                        <ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} />
                      </span>
                    </button>
                    {open && (
                      <div className="mt-1.5 rounded-lg bg-[var(--surface)] p-2.5 text-[11px] text-[var(--mut)] space-y-1">
                        <div>
                          کد پیگیری: <span className="font-mono-tabular text-[var(--ink)]" dir="ltr">{l.requestId}</span> · بخش: {l.module} · منبع: {l.source === 'frontend' ? 'مرورگر' : 'سرور'}
                        </div>
                        {l.path && (
                          <div className="font-mono-tabular text-[var(--ink)]" dir="ltr">
                            {l.method ? `${l.method} ` : ''}{l.path} {l.statusCode ? `(${l.statusCode})` : ''}
                          </div>
                        )}
                        {l.details && (
                          <pre className="whitespace-pre-wrap break-all rounded bg-[var(--bg)] p-2 font-mono-tabular text-[10px] text-[var(--ink)]" dir="ltr">
                            {l.details}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Compact Quick-Start Shortcuts */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          { title: 'صفحه‌ساز بصری', icon: Paintbrush, action: () => onOpenBuilder('home') },
          { title: 'پلن‌ها و اشتراک', icon: CreditCard, action: () => onNavigate('plans') },
          { title: 'مالی و کمیسیون', icon: Wallet, action: () => onNavigate('finance') },
          { title: 'کاربران و نقش‌ها', icon: Users, action: () => onNavigate('audience') },
          { title: 'ظاهر و رنگ‌بندی', icon: Palette, action: () => onNavigate('appearance') },
          { title: 'افزونه‌ها و ماژول', icon: Puzzle, action: () => onNavigate('features') },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              onClick={card.action}
              className="flex items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 py-3 text-start hover:border-[var(--primary)] transition-colors cursor-pointer"
            >
              <Icon className="h-4 w-4 text-[var(--studio-ink)] shrink-0" />
              <span className="text-xs font-bold text-[var(--ink)] truncate">{card.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DeveloperDossiersSubView({
  data,
  kind,
}: {
  data: AdminOverviewPayload;
  kind: 'specialists' | 'dossiers' | 'support_forms';
}) {
  const [query, setQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState('all');

  if (kind === 'specialists') {
    const list = (data.staff || []).filter((st) => {
      if (providerFilter !== 'all' && st.providerId !== providerFilter) return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return `${st.name} ${st.title} ${st.providerName} ${st.mobile || ''}`.toLowerCase().includes(q);
    });
    const compLabel: Record<string, string> = {
      commission_only: 'فقط پورسانت',
      fixed_salary: 'حقوق ثابت',
      hybrid: 'ثابت + پورسانت',
    };
    return (
      <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
        <div className="p-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[var(--primary)]" />
            <h3 className="text-sm font-extrabold text-[var(--ink)]">
              همه متخصصان و نیروهای سالن‌ها ({toPersianDigits(list.length)})
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجوی نام، عنوان یا موبایل..."
              className="h-9 w-52 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-xs"
            />
            <select
              value={providerFilter}
              onChange={(e) => setProviderFilter(e.target.value)}
              className="h-9 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs"
            >
              <option value="all">همه سالن‌ها</option>
              {data.providers.map((p) => (
                <option key={p.id} value={p.id}>{p.displayName}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-[var(--surface)] text-[var(--mut)]">
              <tr>
                <th className="px-4 py-2.5 text-start">متخصص</th>
                <th className="px-4 py-2.5 text-start">سالن / مرکز</th>
                <th className="px-4 py-2.5 text-start">موبایل</th>
                <th className="px-4 py-2.5 text-start">مدل تسویه</th>
                <th className="px-4 py-2.5 text-start">امتیاز</th>
                <th className="px-4 py-2.5 text-start">وضعیت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)] tabular-nums">
              {list.map((st) => (
                <tr key={st.id} className="hover:bg-[var(--surface)]/40">
                  <td className="px-4 py-2.5">
                    <div className="font-bold text-[var(--ink)]">{st.name}</div>
                    <div className="text-[11px] text-[var(--mut)]">{st.title}</div>
                  </td>
                  <td className="px-4 py-2.5 text-[var(--ink)]">{st.providerName}</td>
                  <td className="px-4 py-2.5 font-mono-tabular text-[var(--mut)]" dir="ltr">{st.mobile || '—'}</td>
                  <td className="px-4 py-2.5 text-[var(--mut)]">
                    {compLabel[st.compensationType || ''] || 'پورسانت'} · {toPersianDigits(st.commissionPct)}٪
                    {st.baseSalary ? ` + ${formatToman(st.baseSalary)}` : ''}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--ink)]">
                    {st.ratingAvg ? toPersianDigits(st.ratingAvg.toFixed(1)) : '—'}
                  </td>
                  <td className={`px-4 py-2.5 font-bold ${st.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-[var(--mut)]'}`}>
                    {st.isActive ? 'فعال' : 'غیرفعال'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (kind === 'support_forms') {
    const subs = data.formSubmissions || [];
    return (
      <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
        <div className="p-4 border-b border-[var(--line)] flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[var(--primary)]" />
          <h3 className="text-sm font-extrabold text-[var(--ink)]">
            فرم‌ها و درخواست‌های پشتیبانی ({toPersianDigits(subs.length)})
          </h3>
        </div>
        {subs.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--mut)]">هنوز فرم یا درخواستی ثبت نشده است.</div>
        ) : (
          <div className="divide-y divide-[var(--line)] text-xs">
            {subs.map((sub) => (
              <div key={sub.id} className="p-4 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[var(--ink)]">{sub.formTitle || 'فرم سایت'}</span>
                  <span className="text-[11px] text-[var(--mut)] tabular-nums">{getJalaaliDateFull(sub.createdAt)}</span>
                </div>
                <div className="flex flex-wrap gap-3 text-[11px] text-[var(--mut)]">
                  {sub.fields.map((f, idx) => (
                    <span key={`${f.label}-${idx}`}>
                      <strong className="text-[var(--ink)]">{f.label}:</strong> {f.value}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // dossiers: CRM clients + Aftercare + Gift cards + Waitlist summary
  const clients = (data.salonClients || []).filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${c.name} ${c.mobile} ${c.providerName || ''}`.toLowerCase().includes(q);
  });
  const aftercare = data.aftercareCards || [];
  const giftCards = data.giftCards || [];
  const waitlist = data.waitlistEntries || [];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-3.5">
          <div className="text-[11px] text-[var(--mut)] inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5" /> پرونده‌های مشتریان</div>
          <div className="mt-1 text-lg font-extrabold text-[var(--ink)]">{toPersianDigits(data.kpis.totalClientsCount ?? clients.length)}</div>
        </div>
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-3.5">
          <div className="text-[11px] text-[var(--mut)] inline-flex items-center gap-1"><HeartHandshake className="h-3.5 w-3.5" /> کارت‌های مراقبت</div>
          <div className="mt-1 text-lg font-extrabold text-[var(--ink)]">{toPersianDigits(data.kpis.totalAftercareCount ?? aftercare.length)}</div>
        </div>
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-3.5">
          <div className="text-[11px] text-[var(--mut)] inline-flex items-center gap-1"><Gift className="h-3.5 w-3.5" /> کارت‌های هدیه</div>
          <div className="mt-1 text-lg font-extrabold text-[var(--ink)]">{toPersianDigits(data.kpis.giftCardsCount ?? giftCards.length)}</div>
          <div className="text-[10px] text-[var(--mut)]">باقیمانده: {formatToman(data.kpis.giftCardsRemainingTotal ?? 0)}</div>
        </div>
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-3.5">
          <div className="text-[11px] text-[var(--mut)] inline-flex items-center gap-1"><Briefcase className="h-3.5 w-3.5" /> صف انتظار فعال</div>
          <div className="mt-1 text-lg font-extrabold text-[var(--ink)]">{toPersianDigits(data.kpis.activeWaitlistCount ?? waitlist.length)}</div>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
        <div className="p-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[var(--ink)]">پرونده مشتریان سالن‌ها ({toPersianDigits(clients.length)})</h3>
          <div className="flex items-center gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجوی نام، موبایل یا سالن..."
              className="h-9 w-56 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-xs"
            />
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  'arasteh-dossiers.csv',
                  ['شناسه', 'نام مشتری', 'موبایل', 'سالن', 'تعداد مراجعه', 'عدم حضور', 'جمع پرداخت (تومان)', 'آخرین مراجعه'],
                  clients.map((c) => [
                    c.id,
                    c.name,
                    c.mobile,
                    c.providerName || c.providerId,
                    c.visitsCount,
                    c.noShowCount || 0,
                    c.totalSpent || 0,
                    c.lastVisitDate ? getJalaaliNumericDate(c.lastVisitDate) : '',
                  ])
                )
              }
              className="h-9 inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              خروجی اکسل
            </button>
            <button
              type="button"
              onClick={() => exportJsonFile('arasteh-dossiers.json', { clients, aftercare, giftCards, waitlist })}
              className="h-9 inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold cursor-pointer"
            >
              <FileJson className="h-3.5 w-3.5" />
              خروجی JSON
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-[var(--surface)] text-[var(--mut)]">
              <tr>
                <th className="px-4 py-2.5 text-start">نام مشتری</th>
                <th className="px-4 py-2.5 text-start">سالن</th>
                <th className="px-4 py-2.5 text-start">موبایل</th>
                <th className="px-4 py-2.5 text-start">مراجعه / عدم حضور</th>
                <th className="px-4 py-2.5 text-start">جمع پرداخت</th>
                <th className="px-4 py-2.5 text-start">آخرین مراجعه</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)] tabular-nums">
              {clients.slice(0, 80).map((c) => (
                <tr key={c.id} className="hover:bg-[var(--surface)]/40">
                  <td className="px-4 py-2.5 font-bold text-[var(--ink)]">{c.name}</td>
                  <td className="px-4 py-2.5 text-[var(--mut)]">{c.providerName || c.providerId}</td>
                  <td className="px-4 py-2.5 font-mono-tabular text-[var(--ink)]" dir="ltr">{c.mobile}</td>
                  <td className="px-4 py-2.5">
                    {toPersianDigits(c.visitsCount)} /{' '}
                    <span className={c.noShowCount ? 'text-purple-600 font-bold' : 'text-[var(--mut)]'}>
                      {toPersianDigits(c.noShowCount || 0)}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-[var(--ink)]">{formatToman(c.totalSpent || 0)}</td>
                  <td className="px-4 py-2.5 text-[var(--mut)]">{c.lastVisitDate ? getJalaaliNumericDate(c.lastVisitDate) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Gift Cards & Recent Aftercare */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--line)] text-xs font-extrabold text-[var(--ink)]">
            کارت‌های هدیه صادرشده ({toPersianDigits(giftCards.length)})
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-[var(--line)] text-xs tabular-nums">
            {giftCards.map((g) => (
              <div key={g.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[var(--ink)] font-mono-tabular" dir="ltr">{g.code}</div>
                  <div className="text-[11px] text-[var(--mut)] truncate">{g.recipientName} · {g.providerName}</div>
                </div>
                <div className="text-end shrink-0">
                  <div className="font-bold text-[var(--ink)]">{formatToman(g.remainingAmount)}</div>
                  <div className="text-[10px] text-[var(--mut)]">از {formatToman(g.initialAmount)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--line)] text-xs font-extrabold text-[var(--ink)]">
            آخرین کارت‌های مراقبت ({toPersianDigits(aftercare.length)})
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-[var(--line)] text-xs">
            {aftercare.map((a) => (
              <div key={a.id} className="px-4 py-2.5 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--ink)]">{a.title}</span>
                  <span className="text-[10px] text-[var(--mut)] tabular-nums">{getJalaaliNumericDate(a.createdAt)}</span>
                </div>
                <div className="text-[11px] text-[var(--mut)]">
                  {a.customerName} · {a.providerName} · {a.serviceTitle}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Shield icon reference for quick visual consistency */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)]/50 px-4 py-2.5 text-[11px] text-[var(--mut)] inline-flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-[var(--primary)] shrink-0" />
        تمام دسترسی‌های بررسی پرونده و تغییر وضعیت با نقش مدیر یا پشتیبانی کنترل و در گزارش ممیزی ثبت می‌شوند.
      </div>
    </div>
  );
}
