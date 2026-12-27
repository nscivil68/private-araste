import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Info,
  LayoutGrid,
  List,
  MessageSquare,
  PhoneCall,
  RefreshCw,
  Search,
  Send,
  Star,
  UserCheck,
  UserPlus,
  UserX,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { triggerNotificationFeedback } from '../lib/feedback';
import {
  BOOKING_STATUS_LABEL,
  formatToman,
  getJalaaliDateFull,
  getJalaaliDayLabel,
  toPersianDigits,
} from '../shared/fa';
import { addDaysYmd, getTehranTodayYmd } from '../shared/jalali';
import {
  DEFAULT_SMS_REMINDER_TEMPLATE,
  type AvailableSlot,
  type Booking,
  type CustomerDossier,
  type PaymentMethod,
  type ProviderService,
  type ProviderStaff,
  type SalonClient,
  type SmsReminderLog,
  type SmsReminderStatus,
} from '../shared/types';
import { JalaliDatePicker } from './JalaliDatePicker';

interface SalonReceptionDeskProps {
  providerId: string;
  providerName: string;
  services: ProviderService[];
  staff: ProviderStaff[];
  bookings: Booking[];
  clients: SalonClient[];
  cashbackPct?: number;
  smsReminderEnabled?: boolean;
  smsReminderTemplate?: string;
  smsReminders?: SmsReminderLog[];
  smsGatewayConfigured?: boolean;
  prefillClient?: SalonClient | null;
  onClearPrefill?: () => void;
  onOpenDetails?: (booking: Booking, justConfirmed?: boolean, dossier?: CustomerDossier | null) => void;
  onRefresh: () => void;
  onNotice: (type: 'ok' | 'err', text: string) => void;
}

const BOARD_SLOTS = ['09:30', '10:30', '11:30', '12:30', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'];

const TEMPLATE_TOKENS: { token: string; label: string }[] = [
  { token: '{name}', label: 'نام مشتری' },
  { token: '{service}', label: 'خدمت' },
  { token: '{staff}', label: 'نام متخصص' },
  { token: '{salon}', label: 'نام سالن' },
  { token: '{date}', label: 'تاریخ' },
  { token: '{time}', label: 'ساعت' },
];

function normalizeDigits(raw: string): string {
  return raw
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\D/g, '');
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function getSmsStatusLabel(status?: SmsReminderStatus): { text: string; tone: string } | null {
  if (!status || status === 'disabled') return null;
  switch (status) {
    case 'scheduled':
      return { text: 'یادآوری زمان‌بندی‌شده', tone: 'text-[#3B6FF0]' };
    case 'sent':
      return { text: 'پیامک یادآوری ارسال شد', tone: 'text-[#1F9D6B]' };
    case 'sandbox_sent':
      return { text: 'یادآوری ثبت شد (آزمایشی)', tone: 'text-[#1F9D6B]' };
    case 'failed':
      return { text: 'ارسال پیامک ناموفق', tone: 'text-[#D64545]' };
    case 'skipped_past':
      return { text: 'کمتر از ۲۴ ساعت تا نوبت', tone: 'text-[var(--mut)]' };
    case 'cancelled':
      return { text: 'یادآوری لغو شد', tone: 'text-[var(--mut)]' };
    default:
      return null;
  }
}

export function SalonReceptionDesk({
  providerId,
  providerName,
  services,
  staff,
  bookings,
  clients,
  cashbackPct = 5,
  smsReminderEnabled: salonSmsDefault = true,
  smsReminderTemplate: salonSmsTemplate = DEFAULT_SMS_REMINDER_TEMPLATE,
  smsReminders = [],
  smsGatewayConfigured = false,
  prefillClient,
  onClearPrefill,
  onOpenDetails,
  onRefresh,
  onNotice,
}: SalonReceptionDeskProps) {
  const today = getTehranTodayYmd();
  const tomorrow = addDaysYmd(today, 1);
  const dayAfter = addDaysYmd(today, 2);

  const formRef = useRef<HTMLFormElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  // Receptionist manual/phone booking form state
  const [source, setSource] = useState<'phone' | 'walk_in'>('phone');
  const [callerQuery, setCallerQuery] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [serviceId, setServiceId] = useState(services[0]?.id || '');
  const [staffId, setStaffId] = useState<string>('auto');
  const [date, setDate] = useState(today);
  const [startTime, setStartTime] = useState('');
  const [customPrice, setCustomPrice] = useState<number>(services[0]?.priceMin || 0);
  const [depositAmount, setDepositAmount] = useState<number>(0);
  const [depositMethod, setDepositMethod] = useState<'card_transfer' | 'pos' | 'cash'>('card_transfer');
  const [sendSmsReminder, setSendSmsReminder] = useState<boolean>(salonSmsDefault);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Live availability slots for the form
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [isClosedDay, setIsClosedDay] = useState(false);
  const [isStaffOnLeave, setIsStaffOnLeave] = useState(false);
  const [eligibleStaffCount, setEligibleStaffCount] = useState(0);

  // Right-side desk view tabs
  const [deskTab, setDeskTab] = useState<'board' | 'list' | 'sms'>(() => (staff.length > 1 ? 'board' : 'list'));
  const [boardDate, setBoardDate] = useState(today);
  const [boardServiceFilter, setBoardServiceFilter] = useState<string>('all');

  // List filters
  const [filterDate, setFilterDate] = useState<'all' | 'today'>('all');
  const [filterStaffId, setFilterStaffId] = useState<string>('all');
  const [filterSource, setFilterSource] = useState<'all' | 'online' | 'phone' | 'walk_in'>('all');

  // SMS queue & template editor state
  const [smsEnabledDraft, setSmsEnabledDraft] = useState<boolean>(salonSmsDefault);
  const [smsTemplateDraft, setSmsTemplateDraft] = useState<string>(
    salonSmsTemplate || DEFAULT_SMS_REMINDER_TEMPLATE
  );
  const [savingSmsSettings, setSavingSmsSettings] = useState(false);
  const [runningDueSms, setRunningDueSms] = useState(false);
  const [sendingBookingSmsId, setSendingBookingSmsId] = useState<string | null>(null);
  const [localSmsLogs, setLocalSmsLogs] = useState<SmsReminderLog[]>(smsReminders);

  // Settle modal state
  const [settleTarget, setSettleTarget] = useState<Booking | null>(null);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('pos');
  const [settleAmount, setSettleAmount] = useState<number>(0);
  const [useLoyalty, setUseLoyalty] = useState<boolean>(false);

  useEffect(() => {
    setLocalSmsLogs(smsReminders);
  }, [smsReminders]);

  useEffect(() => {
    setSmsEnabledDraft(salonSmsDefault);
    setSmsTemplateDraft(salonSmsTemplate || DEFAULT_SMS_REMINDER_TEMPLATE);
  }, [salonSmsDefault, salonSmsTemplate]);

  useEffect(() => {
    if (!serviceId && services[0]) {
      setServiceId(services[0].id);
      setCustomPrice(services[0].priceMin);
    }
  }, [services, serviceId]);

  useEffect(() => {
    if (prefillClient) {
      setCustomerName(prefillClient.name);
      setCustomerMobile(prefillClient.mobile === 'ثبت‌نشده' ? '' : prefillClient.mobile);
      setCallerQuery('');
      onClearPrefill?.();
    }
  }, [prefillClient, onClearPrefill]);

  const activeStaff = useMemo(() => staff.filter((st) => st.isActive), [staff]);

  const eligibleStaff = useMemo(() => {
    if (!serviceId) return activeStaff;
    return activeStaff.filter(
      (st) => !st.serviceIds || st.serviceIds.length === 0 || st.serviceIds.includes(serviceId)
    );
  }, [activeStaff, serviceId]);

  useEffect(() => {
    if (staffId === 'auto') return;
    if (!eligibleStaff.some((st) => st.id === staffId)) {
      setStaffId('auto');
    }
  }, [eligibleStaff, staffId]);

  // Fetch live staff-aware availability slots for the reception form
  useEffect(() => {
    if (!providerId || !serviceId || !date) return;
    let active = true;
    setSlotsLoading(true);
    const staffParam = staffId && staffId !== 'auto' ? `&staff_id=${encodeURIComponent(staffId)}` : '&staff_id=auto';
    apiFetch<{
      slots: AvailableSlot[];
      isClosedDay?: boolean;
      isStaffOnLeave?: boolean;
      eligibleStaffCount?: number;
    }>(`/providers/${providerId}/availability?service_id=${serviceId}&date=${date}${staffParam}`)
      .then((res) => {
        if (!active) return;
        setSlots(res.slots || []);
        setIsClosedDay(Boolean(res.isClosedDay));
        setIsStaffOnLeave(Boolean(res.isStaffOnLeave));
        setEligibleStaffCount(res.eligibleStaffCount ?? 0);
        setStartTime((prev) => {
          if (prev && res.slots.some((s) => s.time === prev && s.available)) return prev;
          return res.slots.find((s) => s.available)?.time || '';
        });
      })
      .catch(() => {
        if (!active) return;
        setSlots([]);
        setIsClosedDay(false);
        setIsStaffOnLeave(false);
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [providerId, serviceId, date, staffId, bookings]);

  const normalizedInputMobile = normalizeDigits(customerMobile);
  const hasValidMobile = /^09\d{9}$/.test(normalizedInputMobile);

  const callerSuggestions = useMemo(() => {
    const q = callerQuery.trim();
    if (!q) return [];
    const qDigits = normalizeDigits(q);
    return clients
      .filter((c) => {
        if (c.name.includes(q)) return true;
        if (qDigits && normalizeDigits(c.mobile).includes(qDigits)) return true;
        return false;
      })
      .slice(0, 5);
  }, [clients, callerQuery]);

  const matchedClient = useMemo(
    () =>
      clients.find(
        (c) =>
          (normalizedInputMobile.length >= 9 && normalizeDigits(c.mobile) === normalizedInputMobile) ||
          (customerName.trim() && c.name === customerName.trim())
      ),
    [clients, normalizedInputMobile, customerName]
  );

  const selectedStaffObj = activeStaff.find((st) => st.id === staffId);

  const handleSelectService = (id: string) => {
    setServiceId(id);
    const srv = services.find((s) => s.id === id);
    if (srv) setCustomPrice(srv.priceMin);
  };

  const handlePickBoardCell = (member: ProviderStaff, slotTime: string) => {
    setDate(boardDate);
    setStaffId(member.id);
    setStartTime(slotTime);
    if (
      member.serviceIds &&
      member.serviceIds.length > 0 &&
      !member.serviceIds.includes(serviceId)
    ) {
      const firstSrv = services.find((s) => member.serviceIds!.includes(s.id));
      if (firstSrv) {
        setServiceId(firstSrv.id);
        setCustomPrice(firstSrv.priceMin);
      }
    }
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    setTimeout(() => nameInputRef.current?.focus(), 180);
  };

  const handleCreateManualBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startTime) {
      onNotice('err', 'لطفاً یکی از ساعت‌های آزاد را انتخاب کنید.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ booking: Booking }>('/provider/mine/manual-booking', {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          customerMobile,
          serviceId,
          staffId: staffId || 'auto',
          date,
          startTime,
          source,
          price: customPrice,
          depositAmount,
          depositMethod,
          smsReminderEnabled: hasValidMobile ? sendSmsReminder : false,
          note,
        }),
      });
      triggerNotificationFeedback('ok');
      const bk = res.booking;
      const staffPart = bk.staffName
        ? ` با ${bk.staffName}${bk.staffAssignmentMode === 'auto' ? ' (انتخاب خودکار)' : ''}`
        : '';
      const smsPart =
        bk.smsReminderStatus === 'scheduled'
          ? ' و یادآوری پیامکی ۱ روز قبل زمان‌بندی شد.'
          : depositAmount > 0
          ? ' و بیعانه در صندوق ثبت شد.'
          : '.';
      onNotice(
        'ok',
        `نوبت ${source === 'phone' ? 'تلفنی' : 'حضوری'} ${bk.customerName}${staffPart} ثبت شد${smsPart}`
      );
      setCustomerName('');
      setCustomerMobile('');
      setCallerQuery('');
      setDepositAmount(0);
      setNote('');
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ثبت نوبت');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSmsSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSmsSettings(true);
    try {
      await apiFetch('/provider/mine/sms-settings', {
        method: 'PATCH',
        body: JSON.stringify({ enabled: smsEnabledDraft, template: smsTemplateDraft }),
      });
      setSendSmsReminder(smsEnabledDraft);
      onNotice('ok', 'تنظیمات و متن پیامک یادآوری ۲۴ ساعته ذخیره شد.');
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات پیامک');
    } finally {
      setSavingSmsSettings(false);
    }
  };

  const handleRunDueSms = async () => {
    setRunningDueSms(true);
    try {
      const res = await apiFetch<{ processed: number; sent: number; failed: number; items: SmsReminderLog[] }>(
        '/provider/mine/sms-reminders/run-due',
        { method: 'POST' }
      );
      setLocalSmsLogs(res.items || []);
      if (res.processed === 0) {
        onNotice('ok', 'در حال حاضر پیامک سررسیدشده‌ای برای ارسال وجود ندارد.');
      } else {
        onNotice(
          'ok',
          `${toPersianDigits(res.processed)} پیامک سررسیدشده بررسی شد (${toPersianDigits(res.sent)} ثبت/ارسال موفق).`
        );
      }
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در بررسی سررسید پیامک‌ها');
    } finally {
      setRunningDueSms(false);
    }
  };

  const handleSendReminderNow = async (booking: Booking) => {
    setSendingBookingSmsId(booking.id);
    try {
      const res = await apiFetch<{ reminder: SmsReminderLog; smsGatewayConfigured: boolean }>(
        `/provider/mine/bookings/${booking.id}/send-reminder`,
        { method: 'POST' }
      );
      setLocalSmsLogs((prev) => [res.reminder, ...prev.filter((i) => i.id !== res.reminder.id)]);
      if (res.reminder.status === 'sent') {
        onNotice('ok', `پیامک یادآوری برای ${booking.customerName} ارسال شد.`);
      } else if (res.reminder.status === 'sandbox_sent') {
        onNotice(
          'ok',
          `یادآوری ${booking.customerName} در حالت آزمایشی ثبت و در اعلان مشتری قرار گرفت.`
        );
      } else {
        onNotice('err', res.reminder.errorMessage || 'ارسال پیامک با خطا مواجه شد.');
      }
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ارسال پیامک یادآوری');
    } finally {
      setSendingBookingSmsId(null);
    }
  };

  const settleTargetClient = settleTarget
    ? clients.find(
        (c) =>
          (settleTarget.customerMobile && normalizeDigits(c.mobile) === normalizeDigits(settleTarget.customerMobile)) ||
          c.name === settleTarget.customerName
      )
    : undefined;
  const targetDeposit = settleTarget?.depositAmount || 0;
  const targetRemainingBeforeLoyalty = Math.max(0, settleAmount - targetDeposit);
  const availableLoyalty = settleTargetClient?.loyaltyBalance || 0;
  const loyaltyApplied = useLoyalty ? Math.min(availableLoyalty, targetRemainingBeforeLoyalty) : 0;
  const netPayable = Math.max(0, targetRemainingBeforeLoyalty - loyaltyApplied);
  const expectedCashback =
    settleMethod !== 'credit' && cashbackPct > 0 ? Math.round((netPayable * cashbackPct) / 100) : 0;

  const handleSettleBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget) return;
    try {
      const res = await apiFetch<{ earnedCashback?: number }>(`/provider/mine/bookings/${settleTarget.id}/settle`, {
        method: 'POST',
        body: JSON.stringify({
          method: settleMethod,
          amount: settleAmount,
          useLoyaltyAmount: loyaltyApplied,
        }),
      });
      triggerNotificationFeedback('ok');
      setSettleTarget(null);
      onNotice(
        'ok',
        res.earnedCashback && res.earnedCashback > 0
          ? `خدمت تکمیل شد، سند در صندوق ثبت گردید و ${formatToman(res.earnedCashback)} اعتبار وفاداری به مشتری افزوده شد.`
          : 'خدمت تکمیل شد و سند درآمد در صندوق روزانه ثبت گردید.'
      );
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در تسویه نوبت');
    }
  };

  const handleStatusChange = async (
    bookingId: string,
    status: 'confirmed' | 'rejected' | 'cancelled' | 'no_show'
  ) => {
    try {
      const res = await apiFetch<{ booking: Booking; customerDossier?: CustomerDossier }>(`/bookings/${bookingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      triggerNotificationFeedback(status === 'confirmed' ? 'ok' : 'no');
      if (status === 'no_show') {
        onNotice('ok', 'عدم حضور در پرونده مشتری ثبت شد و یادآور پیامکی لغو گردید.');
      } else if (status === 'confirmed' && onOpenDetails) {
        onNotice('ok', 'نوبت تأیید شد — مشخصات و تاریخچه سرویس‌گیرنده آماده مشاهده است.');
        onOpenDetails(res.booking, true, res.customerDossier || null);
      } else if (status === 'cancelled' || status === 'rejected') {
        onNotice('ok', 'وضعیت نوبت به‌روزرسانی شد و یادآور پیامکی آن لغو گردید.');
      }
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در تغییر وضعیت');
    }
  };

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (filterDate === 'today' && b.date !== today) return false;
      if (filterStaffId !== 'all' && b.staffId !== filterStaffId) return false;
      if (filterSource !== 'all') {
        const src = b.source || 'online';
        if (src !== filterSource) return false;
      }
      return true;
    });
  }, [bookings, filterDate, filterStaffId, filterSource, today]);

  const boardStaffColumns = useMemo(() => {
    if (boardServiceFilter === 'all') return activeStaff;
    return activeStaff.filter(
      (st) => !st.serviceIds || st.serviceIds.length === 0 || st.serviceIds.includes(boardServiceFilter)
    );
  }, [activeStaff, boardServiceFilter]);

  const boardDayBookings = useMemo(
    () =>
      bookings.filter(
        (b) => b.date === boardDate && (b.status === 'pending' || b.status === 'confirmed')
      ),
    [bookings, boardDate]
  );

  const sampleSmsPreview = useMemo(() => {
    const sampleSrv = services[0]?.title || 'مانیکور روسی';
    const sampleStf = activeStaff[0]?.name || providerName;
    return (smsTemplateDraft || DEFAULT_SMS_REMINDER_TEMPLATE)
      .replaceAll('{name}', 'سارا احمدی')
      .replaceAll('{service}', sampleSrv)
      .replaceAll('{staff}', sampleStf)
      .replaceAll('{salon}', providerName)
      .replaceAll('{date}', getJalaaliDayLabel(tomorrow))
      .replaceAll('{time}', '۱۱:۳۰');
  }, [smsTemplateDraft, services, activeStaff, providerName, tomorrow]);

  const scheduledSmsCount = localSmsLogs.filter((r) => r.status === 'scheduled').length;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Receptionist Phone / Walk-in Booking Form */}
      <form
        ref={formRef}
        onSubmit={handleCreateManualBooking}
        className="xl:col-span-5 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
            <CalendarPlus className="h-4 w-4 text-[var(--primary)]" />
            <span>میز پذیرش منشی (ثبت تلفنی و حضوری)</span>
          </div>
        </div>

        {/* Source Switcher: Phone First */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--surface)] p-1">
          <button
            type="button"
            onClick={() => setSource('phone')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
              source === 'phone' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'
            }`}
          >
            <PhoneCall className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span>تماس تلفنی</span>
          </button>
          <button
            type="button"
            onClick={() => setSource('walk_in')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
              source === 'walk_in' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>مراجعه حضوری</span>
          </button>
        </div>

        {/* Fast Caller Search */}
        {clients.length > 0 && (
          <div className="relative">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--mut)]" />
              <input
                type="text"
                value={callerQuery}
                onChange={(e) => setCallerQuery(e.target.value)}
                placeholder="جستجوی سریع مراجع قبلی با نام یا شماره..."
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] ps-8 pe-3 py-2 text-xs text-[var(--ink)]"
              />
            </div>
            {callerSuggestions.length > 0 && (
              <div className="mt-1 rounded-xl border border-[var(--line)] bg-[var(--card)] divide-y divide-[var(--line)] shadow-lg">
                {callerSuggestions.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCustomerName(c.name);
                      setCustomerMobile(c.mobile === 'ثبت‌نشده' ? '' : c.mobile);
                      setCallerQuery('');
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-xs hover:bg-[var(--surface)]"
                  >
                    <span className="font-semibold text-[var(--ink)]">{c.name}</span>
                    <span dir="ltr" className="text-[11px] text-[var(--mut)] font-mono-tabular">
                      {c.mobile}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[var(--ink)] mb-1">نام مراجعه‌کننده</label>
            <input
              ref={nameInputRef}
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="نام و نام خانوادگی"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink)] mb-1">شماره موبایل (برای پیامک)</label>
            <input
              type="tel"
              dir="ltr"
              value={customerMobile}
              onChange={(e) => setCustomerMobile(e.target.value)}
              placeholder="0912..."
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular text-[var(--ink)]"
            />
          </div>
        </div>

        {/* Client Loyalty & No-Show Banner */}
        {matchedClient && (
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-[11px] space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[var(--ink)] font-semibold">
                پرونده مشتری یافت شد · {toPersianDigits(matchedClient.visitsCount)} مراجعه
              </span>
              <span className="text-[#1F9D6B] font-semibold tabular-nums">
                کیف پول: {formatToman(matchedClient.loyaltyBalance || 0)}
              </span>
            </div>
            {(matchedClient.noShowCount || 0) > 0 && (
              <div className="flex items-center gap-1.5 text-[#D97706] font-medium">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span className="tabular-nums">
                  {toPersianDigits(matchedClient.noShowCount || 0)} سابقه عدم حضور — دریافت بیعانه پیشنهاد می‌شود.
                </span>
              </div>
            )}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[var(--ink)] mb-1">خدمت</label>
          <select
            value={serviceId}
            onChange={(e) => handleSelectService(e.target.value)}
            className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
          >
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({formatToman(s.priceMin)})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[var(--ink)] mb-1">متخصص</label>
            <select
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
            >
              <option value="auto">
                {eligibleStaff.length > 0 ? 'انتخاب هوشمند (اولین آزاد)' : 'بدون تخصیص'}
              </option>
              {eligibleStaff.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name} (★ {toPersianDigits((st.ratingAvg ?? 4.8).toFixed(1))})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink)] mb-1">مبلغ کل (تومان)</label>
            <input
              type="number"
              min={0}
              value={customPrice}
              onChange={(e) => setCustomPrice(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular text-[var(--ink)]"
            />
          </div>
        </div>

        {/* Date + Quick Day Buttons */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-[var(--ink)]">تاریخ نوبت (شمسی)</label>
            <div className="flex items-center gap-1.5 text-[11px]">
              {[
                { label: 'امروز', val: today },
                { label: 'فردا', val: tomorrow },
                { label: 'پس‌فردا', val: dayAfter },
              ].map((d) => (
                <button
                  key={d.val}
                  type="button"
                  onClick={() => setDate(d.val)}
                  className={`rounded-lg px-2 py-0.5 font-medium transition-colors ${
                    date === d.val
                      ? 'bg-[var(--primary)] text-white'
                      : 'bg-[var(--surface)] text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
          <JalaliDatePicker value={date} onChange={setDate} />
        </div>

        {/* Live Availability Time Slots */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-[var(--ink)]">ساعت آزاد</label>
            {staffId === 'auto' && eligibleStaffCount > 1 && !isClosedDay && (
              <span className="text-[11px] text-[var(--mut)] tabular-nums">
                از میان {toPersianDigits(eligibleStaffCount)} متخصص
              </span>
            )}
          </div>
          {isClosedDay ? (
            <div className="rounded-xl border border-[#D64545]/30 bg-[#D64545]/10 px-3 py-2.5 text-[11px] text-[#D64545]">
              این روز در تقویم سالن بسته است. از بخش تقویم آن را باز کنید یا روز دیگری بزنید.
            </div>
          ) : isStaffOnLeave && selectedStaffObj ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D97706]/30 bg-[#D97706]/10 px-3 py-2 text-[11px] text-[#D97706]">
              <span>{selectedStaffObj.name} در این تاریخ مرخصی است.</span>
              <button
                type="button"
                onClick={() => setStaffId('auto')}
                className="font-bold underline whitespace-nowrap shrink-0"
              >
                انتخاب هوشمند
              </button>
            </div>
          ) : slotsLoading && slots.length === 0 ? (
            <div className="text-xs text-[var(--mut)] py-2">در حال بررسی ظرفیت...</div>
          ) : (
            <div className="grid grid-cols-4 gap-1.5">
              {slots.map((s) => {
                const active = startTime === s.time;
                const showFree =
                  staffId === 'auto' && eligibleStaffCount > 1 && s.available && (s.availableStaffCount ?? 0) > 0;
                return (
                  <button
                    key={s.time}
                    type="button"
                    disabled={!s.available}
                    onClick={() => setStartTime(s.time)}
                    className={`flex flex-col items-center justify-center rounded-xl border py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                      !s.available
                        ? 'border-[var(--line)] bg-[var(--surface)] text-[var(--mut)] line-through opacity-45'
                        : active
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                        : 'border-[var(--line)] text-[var(--ink)] hover:border-[var(--primary)]'
                    }`}
                  >
                    <span>{toPersianDigits(s.time)}</span>
                    {showFree && (
                      <span className={`text-[10px] font-medium ${active ? 'text-white/90' : 'text-[var(--mut)]'}`}>
                        {toPersianDigits(s.availableStaffCount!)} آزاد
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 24-Hour SMS Reminder Toggle */}
        <label className="flex items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={sendSmsReminder && hasValidMobile}
            disabled={!hasValidMobile}
            onChange={(e) => setSendSmsReminder(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
          />
          <span className="leading-snug">
            <span className="font-semibold text-[var(--ink)]">ارسال پیامک یادآوری ۱ روز قبل از نوبت</span>
            <span className="block text-[11px] text-[var(--mut)] mt-0.5">
              {hasValidMobile
                ? '۲۴ ساعت پیش از نوبت (در صورت فاصله بیشتر از یک روز) به‌صورت خودکار زمان‌بندی می‌شود.'
                : 'برای فعال شدن یادآوری پیامکی، شماره موبایل ۱۱ رقمی مشتری را وارد کنید.'}
            </span>
          </span>
        </label>

        {/* Deposit */}
        <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[var(--line)]">
          <div>
            <label className="block text-[11px] font-medium text-[var(--ink)] mb-1">بیعانه دریافتی (اختیاری)</label>
            <input
              type="number"
              min={0}
              value={depositAmount}
              onChange={(e) => setDepositAmount(Number(e.target.value))}
              placeholder="۰ تومان"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular text-[var(--ink)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[var(--ink)] mb-1">روش واریز بیعانه</label>
            <select
              value={depositMethod}
              onChange={(e) => setDepositMethod(e.target.value as 'card_transfer' | 'pos' | 'cash')}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
            >
              <option value="card_transfer">کارت‌به‌کارت</option>
              <option value="pos">کارتخوان</option>
              <option value="cash">نقدی</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--ink)] mb-1">یادداشت پذیرش (اختیاری)</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="توضیحات درخواست مشتری یا تماس تلفنی..."
            className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || isClosedDay || (isStaffOnLeave && staffId !== 'auto') || !startTime}
          className="w-full rounded-xl brand-gradient py-3 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
        >
          {submitting
            ? 'در حال ثبت...'
            : source === 'phone'
            ? 'ثبت نوبت تلفنی در تقویم'
            : 'ثبت نوبت حضوری در تقویم'}
        </button>
      </form>

      {/* Right: 3-Tab Operations Workspace (Board / List / SMS Reminders) */}
      <div className="xl:col-span-7 space-y-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setDeskTab('board')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                deskTab === 'board' ? 'bg-[var(--ink)] text-[var(--card)]' : 'bg-[var(--surface)] text-[var(--mut)]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>جدول متخصصان</span>
            </button>
            <button
              type="button"
              onClick={() => setDeskTab('list')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                deskTab === 'list' ? 'bg-[var(--ink)] text-[var(--card)]' : 'bg-[var(--surface)] text-[var(--mut)]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>فهرست نوبت‌ها ({toPersianDigits(bookings.length)})</span>
            </button>
            <button
              type="button"
              onClick={() => setDeskTab('sms')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                deskTab === 'sms' ? 'bg-[var(--ink)] text-[var(--card)]' : 'bg-[var(--surface)] text-[var(--mut)]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>
                پیامک‌های یادآوری
                {scheduledSmsCount > 0 ? ` (${toPersianDigits(scheduledSmsCount)})` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* TAB 1: Multi-Specialist Daily Column Board */}
        {deskTab === 'board' && (
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-44">
                  <JalaliDatePicker value={boardDate} onChange={setBoardDate} />
                </div>
                <div className="flex items-center gap-1 rounded-xl bg-[var(--surface)] p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setBoardDate(today)}
                    className={`rounded-lg px-2.5 py-1 font-medium whitespace-nowrap ${
                      boardDate === today ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'
                    }`}
                  >
                    امروز
                  </button>
                  <button
                    type="button"
                    onClick={() => setBoardDate(tomorrow)}
                    className={`rounded-lg px-2.5 py-1 font-medium whitespace-nowrap ${
                      boardDate === tomorrow ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'
                    }`}
                  >
                    فردا
                  </button>
                </div>
              </div>

              <select
                value={boardServiceFilter}
                onChange={(e) => setBoardServiceFilter(e.target.value)}
                className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
              >
                <option value="all">همه متخصصان ({toPersianDigits(activeStaff.length)})</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    متخصصان {s.title}
                  </option>
                ))}
              </select>
            </div>

            {boardStaffColumns.length === 0 ? (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-8 text-center text-xs text-[var(--mut)]">
                هنوز متخصص فعالی برای این فیلتر ثبت نشده است. از بخش «عملیات و انبار ← متخصصان، خدمات و شیفت‌ها» همکاران را اضافه کنید.
              </div>
            ) : (
              <>
                <p className="text-[11px] text-[var(--mut)]">
                  روی هر خانه خالی کلیک کنید تا همان متخصص، تاریخ و ساعت در فرم پذیرش آماده ثبت شود.
                </p>
                <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[var(--line)] bg-[var(--surface)]">
                        <th className="sticky start-0 z-10 bg-[var(--surface)] px-3 py-2.5 text-start font-semibold text-[var(--mut)] whitespace-nowrap w-16">
                          ساعت
                        </th>
                        {boardStaffColumns.map((st) => {
                          const off = Boolean(st.offDates?.includes(boardDate));
                          return (
                            <th
                              key={st.id}
                              className="border-s border-[var(--line)] px-2.5 py-2 text-start font-semibold min-w-[140px]"
                            >
                              <div className="flex items-center gap-2">
                                <img
                                  src={st.avatarUrl || '/avatars/avatar-f-1.svg'}
                                  alt={st.name}
                                  referrerPolicy="no-referrer"
                                  className="h-7 w-7 rounded-full border border-[var(--line)] object-cover bg-[var(--card)] shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-[var(--ink)] truncate">{st.name}</div>
                                  <div className="flex items-center gap-1 text-[10px] font-medium tabular-nums">
                                    {off ? (
                                      <span className="text-[#D97706]">در مرخصی</span>
                                    ) : (
                                      <>
                                        <Star className="h-2.5 w-2.5 fill-[#E8A317] text-[#E8A317]" />
                                        <span className="text-[var(--mut)]">
                                          {toPersianDigits((st.ratingAvg ?? 4.8).toFixed(1))}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {BOARD_SLOTS.map((slotTime) => {
                        const slotStart = toMinutes(slotTime);
                        const slotEnd = slotStart + 45;
                        return (
                          <tr key={slotTime}>
                            <td className="sticky start-0 z-10 bg-[var(--card)] px-3 py-2 font-bold text-[var(--ink)] tabular-nums whitespace-nowrap">
                              {toPersianDigits(slotTime)}
                            </td>
                            {boardStaffColumns.map((st) => {
                              const off = Boolean(st.offDates?.includes(boardDate));
                              const bk = boardDayBookings.find(
                                (b) =>
                                  b.staffId === st.id &&
                                  slotStart < toMinutes(b.endTime) &&
                                  slotEnd > toMinutes(b.startTime)
                              );
                              return (
                                <td key={st.id} className="border-s border-[var(--line)] p-1.5 align-top">
                                  {off ? (
                                    <div className="flex h-11 items-center justify-center rounded-lg bg-[var(--surface)] text-[10px] text-[var(--mut)]">
                                      مرخصی
                                    </div>
                                  ) : bk ? (
                                    <button
                                      type="button"
                                      onClick={() => onOpenDetails?.(bk)}
                                      className={`flex w-full min-h-[44px] flex-col justify-center rounded-lg border px-2 py-1 text-start transition-colors ${
                                        bk.source === 'phone'
                                          ? 'border-[#3B6FF0]/35 bg-[#3B6FF0]/10 hover:bg-[#3B6FF0]/15'
                                          : bk.status === 'pending'
                                          ? 'border-[#D97706]/35 bg-[#D97706]/10 hover:bg-[#D97706]/15'
                                          : 'border-[var(--primary)]/35 bg-[var(--primary)]/10 hover:bg-[var(--primary)]/15'
                                      }`}
                                    >
                                      <span className="text-[11px] font-bold text-[var(--ink)] truncate w-full">
                                        {bk.customerName}
                                      </span>
                                      <span className="text-[10px] text-[var(--mut)] truncate w-full">
                                        {bk.source === 'phone'
                                          ? 'تلفنی'
                                          : bk.source === 'walk_in'
                                          ? 'حضوری'
                                          : 'آنلاین'}{' '}
                                        · {bk.serviceTitle}
                                      </span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handlePickBoardCell(st, slotTime)}
                                      className="flex h-11 w-full items-center justify-center rounded-lg border border-dashed border-[var(--line)] text-[11px] text-[var(--mut)] hover:border-[var(--primary)] hover:bg-[var(--primary)]/5 hover:text-[var(--primary)] transition-colors"
                                    >
                                      + رزرو
                                    </button>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 2: Unified Booking List */}
        {deskTab === 'list' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink)]">
                <Clock className="h-4 w-4 text-[var(--primary)]" />
                <span>{toPersianDigits(filteredBookings.length)} نوبت</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-xl bg-[var(--surface)] p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setFilterDate('all')}
                    className={`rounded-lg px-2.5 py-1 font-medium whitespace-nowrap ${
                      filterDate === 'all' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'
                    }`}
                  >
                    همه روزها
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterDate('today')}
                    className={`rounded-lg px-2.5 py-1 font-medium whitespace-nowrap ${
                      filterDate === 'today' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'
                    }`}
                  >
                    فقط امروز
                  </button>
                </div>
                <select
                  value={filterSource}
                  onChange={(e) => setFilterSource(e.target.value as typeof filterSource)}
                  className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
                >
                  <option value="all">همه روش‌ها</option>
                  <option value="online">آنلاین</option>
                  <option value="phone">تلفنی (منشی)</option>
                  <option value="walk_in">حضوری</option>
                </select>
                <select
                  value={filterStaffId}
                  onChange={(e) => setFilterStaffId(e.target.value)}
                  className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
                >
                  <option value="all">همه پرسنل</option>
                  {activeStaff.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-3">
              {filteredBookings.length === 0 ? (
                <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center text-xs text-[var(--mut)]">
                  نوبتی با فیلترهای انتخابی یافت نشد.
                </div>
              ) : (
                filteredBookings.map((bk) => {
                  const sourceLabel =
                    bk.source === 'walk_in' ? 'حضوری' : bk.source === 'phone' ? 'تلفنی (منشی)' : 'آنلاین';
                  const smsInfo = getSmsStatusLabel(bk.smsReminderStatus);
                  const canManualSms =
                    (bk.status === 'pending' || bk.status === 'confirmed') &&
                    /^09\d{9}$/.test(normalizeDigits(bk.customerMobile || ''));
                  return (
                    <div
                      key={bk.id}
                      className="flex flex-col gap-3 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4"
                    >
                      <div className="flex items-start gap-3">
                        <img
                          src={bk.customerAvatarUrl || '/avatars/avatar-f-1.svg'}
                          alt={bk.customerName}
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 rounded-full border border-[var(--line)] object-cover shrink-0 bg-[var(--surface)]"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold text-[var(--ink)]">
                            <span>{bk.customerName}</span>
                            <span aria-hidden="true" className="text-[var(--mut)] font-normal">·</span>
                            <span className="text-xs font-semibold text-[#3B6FF0]">{sourceLabel}</span>
                            {bk.customerMobile && (
                              <>
                                <span aria-hidden="true" className="text-[var(--mut)] font-normal">·</span>
                                <span dir="ltr" className="text-[11px] font-normal font-mono-tabular text-[var(--mut)]">
                                  {bk.customerMobile}
                                </span>
                              </>
                            )}
                          </div>
                          <div className="text-xs text-[var(--mut)]">
                            {bk.serviceTitle}
                            {bk.staffName ? (
                              <>
                                {' · '}
                                <span className="text-[var(--ink)] font-medium">متخصص: {bk.staffName}</span>
                                {bk.staffAssignmentMode === 'auto' ? ' (انتخاب خودکار)' : ''}
                              </>
                            ) : null}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink)] tabular-nums">
                            <span>
                              {getJalaaliDayLabel(bk.date)} ساعت {toPersianDigits(bk.startTime)}
                            </span>
                            <span aria-hidden="true" className="text-[var(--mut)]">·</span>
                            <span>{BOOKING_STATUS_LABEL[bk.status]}</span>
                            <span aria-hidden="true" className="text-[var(--mut)]">·</span>
                            <span className="font-semibold">{formatToman(bk.priceSnapshot)}</span>
                            {bk.depositAmount && bk.depositAmount > 0 ? (
                              <>
                                <span aria-hidden="true" className="text-[var(--mut)]">·</span>
                                <span className="text-[#3B6FF0] font-medium">بیعانه: {formatToman(bk.depositAmount)}</span>
                              </>
                            ) : null}
                            {bk.paymentStatus === 'paid' && (
                              <>
                                <span aria-hidden="true" className="text-[var(--mut)]">·</span>
                                <span className="text-[#1F9D6B] font-medium">تسویه‌شده</span>
                              </>
                            )}
                            {bk.paymentStatus === 'credit' && (
                              <>
                                <span aria-hidden="true" className="text-[var(--mut)]">·</span>
                                <span className="text-[#D97706] font-medium">نسیه</span>
                              </>
                            )}
                            {smsInfo && (
                              <>
                                <span aria-hidden="true" className="text-[var(--mut)]">·</span>
                                <span className={`font-medium ${smsInfo.tone}`}>{smsInfo.text}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--line)]">
                        {onOpenDetails && (
                          <button
                            type="button"
                            onClick={() => onOpenDetails(bk)}
                            className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[#3B6FF0] whitespace-nowrap shrink-0"
                          >
                            <FileText className="h-3.5 w-3.5 text-[#3B6FF0]" />
                            <span>جزئیات و فاکتور</span>
                          </button>
                        )}
                        {canManualSms && (
                          <button
                            type="button"
                            disabled={sendingBookingSmsId === bk.id}
                            onClick={() => handleSendReminderNow(bk)}
                            className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--primary)] disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            <Send className="h-3.5 w-3.5 text-[var(--primary)]" />
                            <span>{sendingBookingSmsId === bk.id ? 'در حال ارسال...' : 'ارسال یادآوری'}</span>
                          </button>
                        )}
                        {bk.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStatusChange(bk.id, 'confirmed')}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#1F9D6B] px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                            >
                              <Check className="h-3.5 w-3.5" />
                              تأیید
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStatusChange(bk.id, 'rejected')}
                              className="rounded-xl border border-[#D64545]/30 px-3 py-1.5 text-xs font-semibold text-[#D64545] whitespace-nowrap shrink-0"
                            >
                              رد
                            </button>
                          </>
                        )}
                        {(bk.status === 'confirmed' || (bk.status === 'completed' && bk.paymentStatus !== 'paid')) && (
                          <button
                            type="button"
                            onClick={() => {
                              const itemsSubtotal = (bk.invoiceItems || []).reduce((s, it) => s + it.qty * it.unitPrice, 0);
                              const computedTotal =
                                itemsSubtotal > 0 ? Math.max(0, itemsSubtotal - (bk.invoiceDiscount || 0)) : bk.priceSnapshot;
                              setSettleTarget(bk);
                              setSettleAmount(computedTotal);
                              setSettleMethod('pos');
                              setUseLoyalty(false);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl brand-gradient px-3.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            <span>تسویه و صندوق</span>
                          </button>
                        )}
                        {bk.status === 'confirmed' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStatusChange(bk.id, 'no_show')}
                              className="inline-flex items-center gap-1 rounded-xl border border-[#D97706]/40 px-3 py-1.5 text-xs font-medium text-[#D97706] whitespace-nowrap shrink-0"
                            >
                              <UserX className="h-3.5 w-3.5" />
                              <span>عدم حضور</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStatusChange(bk.id, 'cancelled')}
                              className="rounded-xl border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--mut)] hover:text-[#D64545] whitespace-nowrap shrink-0"
                            >
                              لغو
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: 24-Hour SMS Reminders Queue & Template */}
        {deskTab === 'sms' && (
          <div className="space-y-4">
            {/* Honest Gateway Status Notice */}
            <div
              className={`flex items-start gap-2.5 rounded-2xl border p-4 text-xs leading-relaxed ${
                smsGatewayConfigured
                  ? 'border-[#1F9D6B]/30 bg-[#1F9D6B]/10 text-[#1F9D6B]'
                  : 'border-[#D97706]/30 bg-[#D97706]/10 text-[var(--ink)]'
              }`}
            >
              {smsGatewayConfigured ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#1F9D6B]" />
              ) : (
                <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#D97706]" />
              )}
              <div>
                <div className="font-bold">
                  {smsGatewayConfigured
                    ? 'درگاه پیامک متصل و فعال است'
                    : 'حالت آزمایشی (بدون ارسال پیامک واقعی به سیم‌کارت)'}
                </div>
                <p className="mt-0.5 text-[11px] opacity-90">
                  {smsGatewayConfigured
                    ? 'یادآوری‌ها ۲۴ ساعت پیش از هر نوبت به‌صورت خودکار از طریق درگاه پیامک ارسال و همچنین در اعلان‌های مشتری ثبت می‌شوند.'
                    : 'تا زمانی که مشخصات پنل پیامک در تنظیمات سرور وارد نشده باشد، پیامک‌ها فقط در این فهرست و بخش اعلان‌های داخل برنامه مشتری ثبت می‌شوند. برای ارسال واقعی، آدرس و کلید پنل پیامک را در تنظیمات سرور ثبت کنید.'}
                </p>
              </div>
            </div>

            {/* Settings & Editable Template */}
            <form
              onSubmit={handleSaveSmsSettings}
              className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink)]">
                  <Bell className="h-4 w-4 text-[var(--primary)]" />
                  <span>تنظیمات و متن پیامک یادآوری (۲۴ ساعت قبل)</span>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={smsEnabledDraft}
                    onChange={(e) => setSmsEnabledDraft(e.target.checked)}
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  <span>ارسال خودکار فعال باشد</span>
                </label>
              </div>

              <textarea
                rows={3}
                maxLength={280}
                value={smsTemplateDraft}
                onChange={(e) => setSmsTemplateDraft(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-xs leading-relaxed text-[var(--ink)]"
              />

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[var(--mut)]">درج متغیر:</span>
                {TEMPLATE_TOKENS.map((item) => (
                  <button
                    key={item.token}
                    type="button"
                    onClick={() => setSmsTemplateDraft((prev) => `${prev}${prev.endsWith(' ') ? '' : ' '}${item.token}`)}
                    className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--primary)]"
                  >
                    + {item.label}
                  </button>
                ))}
              </div>

              <div className="rounded-xl bg-[var(--surface)] p-3 text-[11px] text-[var(--mut)] space-y-1">
                <div className="font-semibold text-[var(--ink)]">پیش‌نمایش نمونه پیامک:</div>
                <p className="leading-relaxed">{sampleSmsPreview}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingSmsSettings}
                  className="rounded-xl brand-gradient px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 whitespace-nowrap"
                >
                  {savingSmsSettings ? 'در حال ذخیره...' : 'ذخیره تنظیمات پیامک'}
                </button>
                <button
                  type="button"
                  disabled={runningDueSms}
                  onClick={handleRunDueSms}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--primary)] disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${runningDueSms ? 'animate-spin' : ''}`} />
                  <span>بررسی و ارسال سررسیدها</span>
                </button>
              </div>
            </form>

            {/* SMS Log List */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-[var(--ink)]">
                صف و گزارش یادآوری‌ها ({toPersianDigits(localSmsLogs.length)})
              </div>
              {localSmsLogs.length === 0 ? (
                <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center text-xs text-[var(--mut)]">
                  هنوز یادآوری پیامکی ثبت نشده است. با ثبت هر نوبت (آنلاین یا تلفنی) با فاصله بیش از ۲۴ ساعت، یادآوری به‌صورت خودکار اینجا زمان‌بندی می‌شود.
                </div>
              ) : (
                localSmsLogs.map((item) => {
                  const st = getSmsStatusLabel(item.status) || { text: 'ثبت‌شده', tone: 'text-[var(--mut)]' };
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-3.5 space-y-1.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-[var(--ink)]">{item.customerName}</span>
                          <span aria-hidden="true" className="text-[var(--mut)]">·</span>
                          <span dir="ltr" className="font-mono-tabular text-[11px] text-[var(--mut)]">
                            {item.recipientMobile}
                          </span>
                          <span aria-hidden="true" className="text-[var(--mut)]">·</span>
                          <span className="text-[11px] text-[var(--mut)]">
                            {item.trigger === 'auto_24h' ? 'خودکار ۲۴ ساعته' : 'ارسال دستی'}
                          </span>
                        </div>
                        <span className={`text-[11px] font-bold ${st.tone}`}>{st.text}</span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-[var(--ink)] bg-[var(--surface)] rounded-xl px-3 py-2">
                        {item.message}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--mut)] tabular-nums">
                        <span>
                          نوبت: {getJalaaliDayLabel(item.bookingDate)} ساعت {toPersianDigits(item.bookingTime)}
                        </span>
                        {item.staffName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>متخصص: {item.staffName}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>
                          {item.sentAt
                            ? `زمان ارسال: ${getJalaaliDateFull(item.sentAt)}`
                            : `موعد ارسال: ${getJalaaliDateFull(item.scheduledFor)}`}
                        </span>
                      </div>
                      {item.errorMessage && (
                        <div className="text-[11px] text-[#D64545]">{item.errorMessage}</div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Settlement Modal with Deposit + Loyalty Wallet Deduction */}
      {settleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSettleBooking}
            className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--card)] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-base font-bold text-[var(--ink)]">
                <UserCheck className="h-5 w-5 text-[#1F9D6B]" />
                <span>تکمیل خدمت و تسویه صندوق</span>
              </div>
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--mut)] hover:bg-[var(--surface)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[var(--surface)] p-3 text-xs space-y-1">
              <div className="font-semibold text-[var(--ink)]">{settleTarget.customerName}</div>
              <div className="text-[var(--mut)]">
                {settleTarget.serviceTitle}
                {settleTarget.staffName ? ` · متخصص: ${settleTarget.staffName}` : ''}
              </div>
              {targetDeposit > 0 && (
                <div className="text-[#3B6FF0] font-medium tabular-nums pt-0.5">
                  بیعانه قبلی کسرشده: {formatToman(targetDeposit)}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1">مبلغ کل فاکتور (تومان)</label>
              <input
                type="number"
                required
                value={settleAmount}
                onChange={(e) => setSettleAmount(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-mono-tabular text-[var(--ink)]"
              />
            </div>

            {availableLoyalty > 0 && (
              <label className="flex items-center justify-between gap-2 rounded-xl border border-[#1F9D6B]/30 bg-[#1F9D6B]/5 px-3 py-2.5 text-xs cursor-pointer">
                <span className="flex items-center gap-2 text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={useLoyalty}
                    onChange={(e) => setUseLoyalty(e.target.checked)}
                    className="accent-[#1F9D6B]"
                  />
                  <span>کسر از کیف پول مشتری ({formatToman(availableLoyalty)})</span>
                </span>
                <Wallet className="h-4 w-4 text-[#1F9D6B]" />
              </label>
            )}

            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1.5">روش تسویه مانده</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'pos', label: 'دستگاه کارتخوان' },
                  { id: 'card_transfer', label: 'کارت‌به‌کارت' },
                  { id: 'cash', label: 'پرداخت نقدی' },
                  { id: 'credit', label: 'نسیه (حساب دفتری)' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSettleMethod(m.id as PaymentMethod)}
                    className={`rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                      settleMethod === m.id
                        ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                        : 'border-[var(--line)] text-[var(--ink)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[var(--surface)] px-3.5 py-2.5 text-xs space-y-1 tabular-nums">
              <div className="flex justify-between font-bold text-[var(--ink)]">
                <span>مبلغ دریافتی نهایی:</span>
                <span>{formatToman(netPayable)}</span>
              </div>
              {expectedCashback > 0 && (
                <div className="flex justify-between text-[#1F9D6B]">
                  <span>پاداش اعتبار برگشتی ({toPersianDigits(cashbackPct)}٪):</span>
                  <span>+{formatToman(expectedCashback)}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              className="w-full rounded-xl brand-gradient py-3 text-sm font-semibold text-white"
            >
              تأیید نهایی و ثبت سند صندوق
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
