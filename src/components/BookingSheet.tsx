import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BellRing,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Gift,
  Home,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { triggerNotificationFeedback } from '../lib/feedback';
import { formatDistanceLabel, formatToman, getJalaaliDayLabel, toPersianDigits } from '../shared/fa';
import { addDaysYmd, getTehranTodayYmd } from '../shared/jalali';
import { WAITLIST_WINDOW_LABELS, formatStampRewardText } from '../shared/loyalty';
import type {
  AvailableSlot,
  Booking,
  DayPromo,
  DigitalGiftCard,
  GeoPoint,
  ProviderCustomerOffer,
  ProviderService,
  PublicProviderCard,
  PublicStaffMember,
  RewardVoucher,
  ServiceType,
  User,
  WaitlistEntry,
  WaitlistTimeWindow,
} from '../shared/types';
import { SpecialistAvatar } from './SpecialistProfileView';

interface BookingSheetProps {
  provider: PublicProviderCard;
  initialService?: ProviderService;
  initialStaffId?: string;
  categories: ServiceType[];
  userLocation: GeoPoint;
  user?: User | null;
  onClose: () => void;
  onSuccess: (booking: Booking) => void;
  onRequireAuth: () => void;
}

function getNextDates(count = 10): string[] {
  const today = getTehranTodayYmd();
  const arr: string[] = [];
  for (let i = 0; i < count; i++) {
    arr.push(addDaysYmd(today, i));
  }
  return arr;
}

export function BookingSheet({
  provider,
  initialService,
  initialStaffId,
  categories,
  userLocation,
  user,
  onClose,
  onSuccess,
  onRequireAuth,
}: BookingSheetProps) {
  const [selectedService, setSelectedService] = useState<ProviderService>(
    initialService || provider.services[0]
  );
  const [providerStaff, setProviderStaff] = useState<PublicStaffMember[]>(provider.staff || []);
  const [selectedStaffId, setSelectedStaffId] = useState<string>(initialStaffId || 'auto');
  const [locationType, setLocationType] = useState<'provider' | 'customer'>(
    selectedService.deliveryMode === 'at_customer' ? 'customer' : 'provider'
  );
  const [customerAddress, setCustomerAddress] = useState('تهران، محدوده ونک، خیابان ملاصدرا');
  const [coverage, setCoverage] = useState<{ covered: boolean; travelFee: number; distanceM: number | null } | null>(null);
  const [dates] = useState<string[]>(() => getNextDates(10));
  const [selectedDate, setSelectedDate] = useState<string>(dates[0]);
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [isClosedDay, setIsClosedDay] = useState(false);
  const [isStaffOnLeave, setIsStaffOnLeave] = useState(false);
  const [eligibleStaffCount, setEligibleStaffCount] = useState(0);
  const [dayPromo, setDayPromo] = useState<DayPromo | null>(null);
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [smsReminderEnabled, setSmsReminderEnabled] = useState(true);
  const [activeVouchers, setActiveVouchers] = useState<RewardVoucher[]>([]);
  const [selectedVoucherCode, setSelectedVoucherCode] = useState<string>('');
  const [providerVipOffers, setProviderVipOffers] = useState<ProviderCustomerOffer[]>([]);
  const [selectedVipOfferCode, setSelectedVipOfferCode] = useState<string>('');
  const [myGiftCards, setMyGiftCards] = useState<DigitalGiftCard[]>([]);
  const [giftCardInput, setGiftCardInput] = useState('');
  const [appliedGiftCard, setAppliedGiftCard] = useState<{
    code: string;
    remainingAmount: number;
    providerName: string;
  } | null>(null);
  const [giftCardError, setGiftCardError] = useState<string | null>(null);
  const [checkingGiftCard, setCheckingGiftCard] = useState(false);

  // Smart loyalty-priority waitlist
  const [showWaitlistForm, setShowWaitlistForm] = useState(false);
  const [waitlistWindow, setWaitlistWindow] = useState<WaitlistTimeWindow>('any');
  const [waitlistNote, setWaitlistNote] = useState('');
  const [joiningWaitlist, setJoiningWaitlist] = useState(false);
  const [joinedWaitlist, setJoinedWaitlist] = useState<{ entry: WaitlistEntry; queuePosition?: number } | null>(null);

  const [note, setNote] = useState('');
  const [intakeConsent, setIntakeConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  const stInfo = categories.find((c) => c.id === selectedService.serviceTypeId);
  const needsIntake = Boolean(stInfo?.requiresIntakeForm);

  // Hydrate specialist roster if launched from a slim cached card
  useEffect(() => {
    if (Array.isArray(provider.staff)) {
      setProviderStaff(provider.staff);
      return;
    }
    let active = true;
    apiFetch<{ staff?: PublicStaffMember[]; provider?: PublicProviderCard }>(`/providers/${provider.id}`)
      .then((res) => {
        if (active) setProviderStaff(res.staff || res.provider?.staff || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [provider.id, provider.staff]);

  const eligibleStaff = useMemo(() => {
    return providerStaff.filter(
      (st) => !st.serviceIds || st.serviceIds.length === 0 || st.serviceIds.includes(selectedService.id)
    );
  }, [providerStaff, selectedService.id]);

  // Reset specialist selection when switching to a service that person doesn't perform
  useEffect(() => {
    if (selectedStaffId === 'auto') return;
    if (!eligibleStaff.some((st) => st.id === selectedStaffId)) {
      setSelectedStaffId('auto');
    }
  }, [eligibleStaff, selectedStaffId]);

  const selectedStaffObj = useMemo(
    () => (selectedStaffId !== 'auto' ? eligibleStaff.find((st) => st.id === selectedStaffId) : undefined),
    [eligibleStaff, selectedStaffId]
  );

  useEffect(() => {
    if (selectedService.deliveryMode === 'in_place') setLocationType('provider');
    else if (selectedService.deliveryMode === 'at_customer') setLocationType('customer');
  }, [selectedService]);

  useEffect(() => {
    if (!user) {
      setActiveVouchers([]);
      setSelectedVoucherCode('');
      setProviderVipOffers([]);
      setSelectedVipOfferCode('');
      setMyGiftCards([]);
      setAppliedGiftCard(null);
      return;
    }
    apiFetch<{ vouchers: RewardVoucher[]; providerOffers?: ProviderCustomerOffer[] }>('/loyalty/me')
      .then((res) => {
        setActiveVouchers((res.vouchers || []).filter((v) => v.status === 'active'));
        const matchingProviderOffers = (res.providerOffers || []).filter(
          (of) => of.providerId === provider.id && of.status === 'active'
        );
        setProviderVipOffers(matchingProviderOffers);
      })
      .catch(() => {});
    apiFetch<{ received: DigitalGiftCard[] }>('/gift-cards/mine')
      .then((res) => {
        const nowMs = Date.now();
        setMyGiftCards(
          (res.received || []).filter(
            (g) =>
              (g.status === 'active' || g.status === 'partially_used') &&
              g.remainingAmount > 0 &&
              new Date(g.expiresAt).getTime() > nowMs &&
              (!g.providerId || g.providerId === provider.id)
          )
        );
      })
      .catch(() => {});
  }, [user?.id, provider.id]);

  useEffect(() => {
    if (!selectedVipOfferCode) return;
    const current = providerVipOffers.find((of) => of.code === selectedVipOfferCode);
    if (current && current.serviceId && current.serviceId !== selectedService.id) {
      setSelectedVipOfferCode('');
    }
  }, [selectedService.id, providerVipOffers, selectedVipOfferCode]);

  useEffect(() => {
    let active = true;
    setLoadingSlots(true);
    setJoinedWaitlist(null);
    const staffParam = selectedStaffId && selectedStaffId !== 'auto' ? `&staff_id=${encodeURIComponent(selectedStaffId)}` : '&staff_id=auto';
    apiFetch<{
      slots: AvailableSlot[];
      isClosedDay?: boolean;
      isStaffOnLeave?: boolean;
      eligibleStaffCount?: number;
      promo?: DayPromo | null;
    }>(`/providers/${provider.id}/availability?service_id=${selectedService.id}&date=${selectedDate}${staffParam}`)
      .then((res) => {
        if (!active) return;
        setSlots(res.slots);
        setIsClosedDay(Boolean(res.isClosedDay));
        setIsStaffOnLeave(Boolean(res.isStaffOnLeave));
        setEligibleStaffCount(res.eligibleStaffCount ?? 0);
        setDayPromo(res.promo || null);
        setSelectedTime((prev) => {
          if (prev && res.slots.some((s) => s.time === prev && s.available)) return prev;
          return res.slots.find((s) => s.available)?.time || '';
        });
      })
      .catch(() => {
        if (!active) return;
        setSlots([]);
        setIsClosedDay(false);
        setIsStaffOnLeave(false);
        setDayPromo(null);
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [provider.id, selectedService.id, selectedDate, selectedStaffId]);

  useEffect(() => {
    if (locationType === 'customer') {
      apiFetch<{ covered: boolean; travelFee: number; distanceM: number | null }>(
        `/providers/${provider.id}/covers?lat=${userLocation.lat}&lng=${userLocation.lng}`
      )
        .then(setCoverage)
        .catch(() => setCoverage(null));
    } else {
      setCoverage(null);
    }
  }, [locationType, provider.id, userLocation]);

  const promoDiscount =
    dayPromo && dayPromo.isActive && dayPromo.discountPct > 0
      ? Math.round((selectedService.priceMin * dayPromo.discountPct) / 100)
      : 0;
  const baseAfterDayPromo = Math.max(0, selectedService.priceMin - promoDiscount);
  const chosenVipOffer = providerVipOffers.find(
    (of) => of.code === selectedVipOfferCode && (!of.serviceId || of.serviceId === selectedService.id)
  );
  const vipOfferDiscount = chosenVipOffer
    ? chosenVipOffer.discountAmountFixed && chosenVipOffer.discountAmountFixed > 0
      ? Math.min(baseAfterDayPromo, chosenVipOffer.discountAmountFixed)
      : Math.round((baseAfterDayPromo * chosenVipOffer.discountPct) / 100)
    : 0;
  const chosenVoucher = activeVouchers.find((v) => v.code === selectedVoucherCode);
  const voucherDiscount = chosenVoucher
    ? Math.min(Math.max(0, selectedService.priceMin - promoDiscount - vipOfferDiscount), chosenVoucher.discountAmount)
    : 0;
  const subtotalBeforeGift =
    Math.max(0, selectedService.priceMin - promoDiscount - vipOfferDiscount - voucherDiscount) +
    (coverage?.travelFee || 0);
  const giftCardDiscount = appliedGiftCard
    ? Math.min(subtotalBeforeGift, appliedGiftCard.remainingAmount)
    : 0;
  const finalPayable = Math.max(0, subtotalBeforeGift - giftCardDiscount);

  const handleValidateGiftCard = async (overrideCode?: string) => {
    const code = (overrideCode ?? giftCardInput).trim().toUpperCase();
    setGiftCardError(null);
    if (!code) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    setCheckingGiftCard(true);
    try {
      const res = await apiFetch<{
        code: string;
        remainingAmount: number;
        providerName: string;
      }>('/gift-cards/validate', {
        method: 'POST',
        body: JSON.stringify({ code, providerId: provider.id, amount: subtotalBeforeGift }),
      });
      setAppliedGiftCard(res);
      setGiftCardInput(res.code);
    } catch (err) {
      setAppliedGiftCard(null);
      setGiftCardError(err instanceof Error ? err.message : 'کد کارت هدیه معتبر نیست.');
    } finally {
      setCheckingGiftCard(false);
    }
  };

  const handleJoinWaitlist = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setJoiningWaitlist(true);
    setError(null);
    try {
      const res = await apiFetch<{ entry: WaitlistEntry; queuePosition?: number }>('/waitlist', {
        method: 'POST',
        body: JSON.stringify({
          providerId: provider.id,
          serviceId: selectedService.id,
          staffId: selectedStaffId !== 'auto' ? selectedStaffId : undefined,
          preferredDate: selectedDate,
          timeWindow: waitlistWindow,
          note: waitlistNote.trim(),
        }),
      });
      setJoinedWaitlist(res);
      triggerNotificationFeedback('ok');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'عضویت در لیست انتظار ناموفق بود.');
    } finally {
      setJoiningWaitlist(false);
    }
  };

  const handleConfirm = async () => {
    setError(null);
    if (isClosedDay) {
      setError('این روز در تقویم مرکز تعطیل است. لطفاً تاریخ دیگری انتخاب کنید.');
      return;
    }
    if (isStaffOnLeave && selectedStaffId !== 'auto') {
      setError('متخصص انتخاب‌شده در این تاریخ در مرخصی است. روز دیگری انتخاب کنید یا گزینه انتخاب خودکار را بزنید.');
      return;
    }
    if (!selectedTime) {
      setError('لطفاً یکی از ساعت‌های آزاد را انتخاب کنید.');
      return;
    }
    if (needsIntake && !intakeConsent) {
      setError('تأیید فرم ارزیابی سلامت و رضایت‌نامه آگاهانه برای این خدمت الزامی است.');
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `bk-${provider.id}-${selectedService.id}-${selectedStaffId}-${selectedDate}-${selectedTime}-${
        smsReminderEnabled ? 'sms1' : 'sms0'
      }-${selectedVoucherCode || 'none'}-${chosenVipOffer?.code || 'novip'}-${appliedGiftCard?.code || 'nogc'}`;
      const res = await apiFetch<{ booking: Booking }>('/bookings', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          providerId: provider.id,
          serviceId: selectedService.id,
          staffId: selectedStaffId,
          smsReminderEnabled,
          date: selectedDate,
          startTime: selectedTime,
          locationType,
          customerAddress: locationType === 'customer' ? customerAddress : undefined,
          customerLocation: locationType === 'customer' ? userLocation : undefined,
          voucherCode: selectedVoucherCode || undefined,
          vipOfferCode: chosenVipOffer?.code || undefined,
          giftCardCode: appliedGiftCard?.code || undefined,
          note,
          intakeConsent,
        }),
      });
      triggerNotificationFeedback(res.booking.status === 'confirmed' ? 'ok' : 'new');
      setConfirmedBooking(res.booking);
      onSuccess(res.booking);
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      if (e.code === 'UNAUTHORIZED') {
        onRequireAuth();
      } else {
        setError(e.message || 'خطا در ثبت رزرو');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const noFreeSlots = !loadingSlots && slots.length > 0 && slots.every((s) => !s.available);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[var(--ink)]">رزرو نوبت آنلاین</h2>
            <p className="text-xs text-[var(--mut)] truncate">{provider.displayName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--mut)] hover:bg-[var(--surface)] shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {confirmedBooking ? (
          <div className="py-5 text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#1F9D6B]/15 text-[#1F9D6B]">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-[var(--ink)]">
                {confirmedBooking.status === 'confirmed' ? 'نوبت شما قطعی و تأیید شد' : 'درخواست نوبت ثبت شد'}
              </h3>
              <p className="text-xs text-[var(--mut)]">
                {confirmedBooking.serviceTitle} · {getJalaaliDayLabel(confirmedBooking.date)} ساعت{' '}
                {toPersianDigits(confirmedBooking.startTime)}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 text-xs text-[var(--ink)] space-y-2 text-start">
              {confirmedBooking.staffName && (
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
                  <span className="text-[var(--mut)]">متخصص اختصاص‌یافته:</span>
                  <span className="font-bold text-[var(--ink)]">
                    {confirmedBooking.staffName}
                    {confirmedBooking.staffAssignmentMode === 'auto' ? (
                      <span className="text-[11px] font-medium text-[var(--primary)] ms-1">(انتخاب خودکار)</span>
                    ) : null}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--mut)]">یادآوری پیامکی ۱ روز قبل:</span>
                <span
                  className={`font-semibold ${
                    confirmedBooking.smsReminderStatus === 'scheduled'
                      ? 'text-[#1F9D6B]'
                      : 'text-[var(--mut)]'
                  }`}
                >
                  {confirmedBooking.smsReminderStatus === 'scheduled'
                    ? 'زمان‌بندی شد (۲۴ ساعت قبل)'
                    : confirmedBooking.smsReminderStatus === 'skipped_past'
                    ? 'کمتر از ۲۴ ساعت تا نوبت'
                    : 'غیرفعال'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--mut)]">مبلغ برآوردی پرداخت در محل:</span>
                <span className="font-bold tabular-nums">{formatToman(confirmedBooking.priceSnapshot)}</span>
              </div>
              {confirmedBooking.dayPromoDiscount ? (
                <div className="flex justify-between text-[#9C42B8]">
                  <span>{confirmedBooking.dayPromoTitle || 'پیشنهاد ویژه روز'}:</span>
                  <span className="tabular-nums">- {formatToman(confirmedBooking.dayPromoDiscount)}</span>
                </div>
              ) : null}
              {confirmedBooking.vipOfferDiscount ? (
                <div className="flex justify-between text-[var(--primary)]">
                  <span>تخفیف اختصاصی مرکز ({confirmedBooking.vipOfferCode}):</span>
                  <span className="tabular-nums">- {formatToman(confirmedBooking.vipOfferDiscount)}</span>
                </div>
              ) : null}
              {confirmedBooking.voucherDiscount ? (
                <div className="flex justify-between text-[#1F9D6B]">
                  <span>کد باشگاه آراسته ({confirmedBooking.voucherCode}):</span>
                  <span className="tabular-nums">- {formatToman(confirmedBooking.voucherDiscount)}</span>
                </div>
              ) : null}
              {confirmedBooking.giftCardDiscount ? (
                <div className="flex justify-between text-[#1F9D6B]">
                  <span>کارت هدیه دیجیتال ({confirmedBooking.giftCardCode}):</span>
                  <span className="tabular-nums">- {formatToman(confirmedBooking.giftCardDiscount)}</span>
                </div>
              ) : null}
              {confirmedBooking.travelFee > 0 && (
                <div className="flex justify-between">
                  <span className="text-[var(--mut)]">هزینه ایاب‌وذهاب:</span>
                  <span className="tabular-nums">{formatToman(confirmedBooking.travelFee)}</span>
                </div>
              )}
              <div className="pt-1 text-[11px] text-[#1F9D6B] text-center">
                پس از انجام نوبت، امتیاز آراسته‌کلاب به حساب شما اضافه خواهد شد.
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl brand-gradient py-3 text-sm font-semibold text-white"
            >
              مشاهده در نوبت‌های من
            </button>
          </div>
        ) : (
          <>
            {error && (
              <div className="rounded-xl border border-[#D64545]/30 bg-[#D64545]/10 p-3 text-xs text-[#D64545]">
                {error}
              </div>
            )}

            {/* Step 1: Service */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[var(--ink)]">۱. انتخاب خدمت</label>
              <div className="space-y-2">
                {provider.services.map((srv) => (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => setSelectedService(srv)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-start transition-colors ${
                      selectedService.id === srv.id
                        ? 'border-[var(--primary)] bg-[var(--primary)]/5'
                        : 'border-[var(--line)] hover:border-[var(--mut)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ink)]">{srv.title}</div>
                      <div className="text-[11px] text-[var(--mut)] tabular-nums">
                        {toPersianDigits(srv.durationMin)} دقیقه
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[var(--ink)] tabular-nums whitespace-nowrap shrink-0">
                      {formatToman(srv.priceMin)}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Step 2: Specialist Picker (shown when salon has specialists for this service) */}
            {eligibleStaff.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                    <Users className="h-3.5 w-3.5 text-[var(--primary)]" />
                    <span>۲. انتخاب متخصص</span>
                  </label>
                  <span className="text-[11px] text-[var(--mut)] tabular-nums">
                    {toPersianDigits(eligibleStaff.length)} متخصص برای این خدمت
                  </span>
                </div>

                {/* Smart Auto-Assign Default Option */}
                <button
                  type="button"
                  onClick={() => setSelectedStaffId('auto')}
                  className={`flex w-full items-center gap-3 rounded-xl border p-3 text-start transition-colors ${
                    selectedStaffId === 'auto'
                      ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                      : 'border-[var(--line)] bg-[var(--bg)] hover:border-[var(--mut)]'
                  }`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--primary)]/15 text-[var(--primary)] shrink-0">
                    <Wand2 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink)]">
                      <span>انتخاب خودکار (اولین متخصص آزاد)</span>
                    </div>
                    <p className="text-[11px] text-[var(--mut)] mt-0.5 leading-snug">
                      بالاترین امتیازِ آزاد در ساعت انتخابی شما به‌صورت خودکار رزرو می‌شود.
                    </p>
                  </div>
                </button>

                {/* Specific Specialists Sorted by Rating */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {eligibleStaff.map((st, idx) => {
                    const active = selectedStaffId === st.id;
                    const offOnDate = Boolean(st.offDates?.includes(selectedDate));
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setSelectedStaffId(st.id)}
                        className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-start transition-colors ${
                          active
                            ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                            : 'border-[var(--line)] bg-[var(--card)] hover:border-[var(--mut)]'
                        } ${offOnDate ? 'opacity-70' : ''}`}
                      >
                        <SpecialistAvatar
                          name={st.name}
                          avatarUrl={st.avatarUrl}
                          className="h-10 w-10 rounded-full"
                          textClassName="text-xs"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-[var(--ink)] truncate">{st.name}</span>
                            {idx === 0 && eligibleStaff.length > 1 && (
                              <span className="text-[10px] font-semibold text-[var(--primary)] whitespace-nowrap shrink-0">
                                بالاترین امتیاز
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--mut)] truncate">{st.title}</div>
                          <div className="flex items-center gap-1 text-[11px] text-[var(--ink)] tabular-nums mt-0.5">
                            <Star className="h-3 w-3 fill-[#E8A317] text-[#E8A317]" />
                            <span className="font-semibold">{toPersianDigits(st.ratingAvg.toFixed(1))}</span>
                            <span className="text-[var(--mut)]">· {toPersianDigits(st.ratingCount)} نظر</span>
                            {offOnDate && (
                              <span className="text-[#D97706] ms-1">· مرخصی</span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Delivery Location */}
            {selectedService.deliveryMode === 'both' && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[var(--ink)]">محل انجام خدمت</label>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--surface)] p-1">
                  <button
                    type="button"
                    onClick={() => setLocationType('provider')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-medium ${
                      locationType === 'provider' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'
                    }`}
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>مراجعه به مرکز</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocationType('customer')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-medium ${
                      locationType === 'customer' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'
                    }`}
                  >
                    <Home className="h-3.5 w-3.5" />
                    <span>اعزام به محل من</span>
                  </button>
                </div>
              </div>
            )}

            {locationType === 'customer' && (
              <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
                <label className="block text-xs font-medium text-[var(--ink)]">نشانی دقیق شما</label>
                <input
                  type="text"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--ink)]"
                />
                {coverage && (
                  <div className={`text-xs ${coverage.covered ? 'text-[#1F9D6B]' : 'text-[#D64545]'}`}>
                    {coverage.covered
                      ? `محدوده شما تحت پوشش است (${formatDistanceLabel(coverage.distanceM || 0)}) · هزینه ایاب‌وذهاب: ${
                          coverage.travelFee === 0 ? 'رایگان' : formatToman(coverage.travelFee)
                        }`
                      : 'موقعیت فعلی شما خارج از محدوده پوشش این متخصص است.'}
                  </div>
                )}
              </div>
            )}

            {/* Step 3: Date & Slot */}
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                <Calendar className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>{eligibleStaff.length > 0 ? '۳. انتخاب روز' : '۲. انتخاب روز'}</span>
              </label>
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                {dates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelectedDate(d)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      selectedDate === d
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                        : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                    }`}
                  >
                    {getJalaaliDayLabel(d)}
                  </button>
                ))}
              </div>
            </div>

            {dayPromo && dayPromo.isActive && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#9C42B8]/30 bg-[#9C42B8]/10 px-3.5 py-2.5 text-xs text-[#9C42B8]">
                <span className="inline-flex items-center gap-1.5 font-bold">
                  <Tag className="h-3.5 w-3.5" />
                  <span>{dayPromo.title}</span>
                </span>
                <span className="font-extrabold tabular-nums">
                  {toPersianDigits(dayPromo.discountPct)}٪ کاهش تعرفه ({formatToman(promoDiscount)})
                </span>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                  <Clock className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>
                    ساعت‌های آزاد
                    {selectedStaffObj ? ` (${selectedStaffObj.name})` : ''}
                  </span>
                </label>
                {selectedStaffId === 'auto' && eligibleStaffCount > 1 && !isClosedDay && (
                  <span className="text-[11px] text-[var(--mut)]">ظرفیت هم‌زمان نمایش داده می‌شود</span>
                )}
              </div>

              {isClosedDay ? (
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 text-center text-xs text-[var(--mut)]">
                  این روز توسط ارائه‌دهنده به عنوان روز غیرفعال/تعطیل ثبت شده است.
                </div>
              ) : isStaffOnLeave && selectedStaffObj ? (
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 text-center text-xs text-[var(--mut)] space-y-2.5">
                  <p>{selectedStaffObj.name} در این تاریخ در مرخصی است. روز دیگری انتخاب کنید یا از انتخاب خودکار استفاده کنید.</p>
                  {eligibleStaff.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSelectedStaffId('auto')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      <span>تغییر به انتخاب خودکار</span>
                    </button>
                  )}
                </div>
              ) : noFreeSlots ? (
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 text-center text-xs text-[var(--mut)] space-y-2">
                  <p>
                    {selectedStaffObj
                      ? `تمامی نوبت‌های ${selectedStaffObj.name} در این روز تکمیل شده است.`
                      : 'تمامی نوبت‌های این روز تکمیل شده است. لطفاً روز دیگری انتخاب کنید.'}
                  </p>
                  {selectedStaffObj && eligibleStaff.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSelectedStaffId('auto')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--primary)] px-3 py-1.5 text-xs font-semibold text-[var(--primary)]"
                    >
                      مشاهده ساعات آزاد سایر متخصصان
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {slots.map((s) => {
                    const showCapacity =
                      selectedStaffId === 'auto' &&
                      eligibleStaffCount > 1 &&
                      s.available &&
                      (s.availableStaffCount ?? 0) > 0;
                    const active = selectedTime === s.time;
                    return (
                      <button
                        key={s.time}
                        type="button"
                        disabled={!s.available}
                        onClick={() => setSelectedTime(s.time)}
                        className={`flex flex-col items-center justify-center rounded-xl border py-2 px-1 text-xs font-semibold tabular-nums transition-colors ${
                          !s.available
                            ? 'border-[var(--line)] bg-[var(--surface)] text-[var(--mut)] line-through opacity-50'
                            : active
                            ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                            : 'border-[var(--line)] text-[var(--ink)] hover:border-[var(--primary)]'
                        }`}
                      >
                        <span>{toPersianDigits(s.time)}</span>
                        {showCapacity && (
                          <span
                            className={`text-[10px] font-medium mt-0.5 ${
                              active ? 'text-white/90' : 'text-[var(--mut)]'
                            }`}
                          >
                            {toPersianDigits(s.availableStaffCount!)} نفر آزاد
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Smart Loyalty-Priority Waitlist */}
              {!isClosedDay && (
                <div className="pt-1">
                  {!noFreeSlots && !isStaffOnLeave && !showWaitlistForm && !joinedWaitlist ? (
                    <button
                      type="button"
                      onClick={() => setShowWaitlistForm(true)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      <span>ساعت دلخواه‌تان پر است؟ عضویت در لیست انتظار هوشمند (با اولویت وفاداری)</span>
                    </button>
                  ) : (
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[var(--ink)]">
                          <BellRing className="h-3.5 w-3.5 text-[var(--primary)]" />
                          <span>لیست انتظار هوشمند با اولویت سطح وفاداری</span>
                        </span>
                        {!noFreeSlots && !isStaffOnLeave && (
                          <button
                            type="button"
                            onClick={() => setShowWaitlistForm(false)}
                            className="text-[11px] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                          >
                            بستن
                          </button>
                        )}
                      </div>

                      {joinedWaitlist ? (
                        <div className="rounded-xl bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)] p-3 text-[11px] font-semibold leading-relaxed tabular-nums">
                          شما در صف انتظار هوشمند {getJalaaliDayLabel(joinedWaitlist.entry.preferredDate)} ثبت شدید (سطح{' '}
                          {joinedWaitlist.entry.loyaltyTierLabel} · امتیاز صف{' '}
                          {toPersianDigits(joinedWaitlist.entry.priorityScore)}
                          {joinedWaitlist.queuePosition ? ` · نفر ${toPersianDigits(joinedWaitlist.queuePosition)} در صف` : ''}).
                          به‌محض لغو نوبت، فوری به شما اطلاع می‌دهیم.
                        </div>
                      ) : (
                        <>
                          <p className="text-[11px] text-[var(--mut)] leading-relaxed">
                            به‌محض خالی شدن نوبت در {getJalaaliDayLabel(selectedDate)}، بر اساس سطح آراسته‌کلاب و سابقه مراجعه شما در این مرکز، زودتر مطلع می‌شوید.
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <select
                              value={waitlistWindow}
                              onChange={(e) => setWaitlistWindow(e.target.value as WaitlistTimeWindow)}
                              className="h-9 rounded-xl border border-[var(--line)] bg-[var(--card)] px-2.5 text-xs text-[var(--ink)]"
                            >
                              {(Object.keys(WAITLIST_WINDOW_LABELS) as WaitlistTimeWindow[]).map((k) => (
                                <option key={k} value={k}>
                                  {WAITLIST_WINDOW_LABELS[k]}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={waitlistNote}
                              onChange={(e) => setWaitlistNote(e.target.value)}
                              placeholder="ساعت ترجیحی یا نکته (اختیاری)"
                              className="h-9 rounded-xl border border-[var(--line)] bg-[var(--card)] px-2.5 text-xs text-[var(--ink)]"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={joiningWaitlist}
                            onClick={handleJoinWaitlist}
                            className="h-9 w-full rounded-xl bg-[var(--primary)] text-white font-bold text-xs hover:bg-[var(--acc-deep)] disabled:opacity-60 cursor-pointer"
                          >
                            {joiningWaitlist ? 'در حال ثبت...' : 'عضویت در لیست انتظار هوشمند'}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Provider-Issued Exclusive VIP Discount Selector */}
            {providerVipOffers.length > 0 && (
              <div className="space-y-2 rounded-xl border border-[var(--primary)]/35 bg-[var(--primary)]/5 p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--primary)]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>تخفیف اختصاصی شما از {provider.displayName} ({toPersianDigits(providerVipOffers.length)} مورد)</span>
                </div>
                <div className="space-y-1.5">
                  {providerVipOffers.map((of) => {
                    const eligible = !of.serviceId || of.serviceId === selectedService.id;
                    const active = chosenVipOffer?.code === of.code;
                    return (
                      <button
                        key={of.id}
                        type="button"
                        disabled={!eligible}
                        onClick={() => setSelectedVipOfferCode(active ? '' : of.code)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border p-2.5 text-start text-xs transition-colors ${
                          !eligible
                            ? 'border-[var(--line)] bg-[var(--surface)] opacity-55 cursor-not-allowed'
                            : active
                            ? 'border-[var(--primary)] bg-[var(--card)] shadow-sm'
                            : 'border-[var(--line)] bg-[var(--card)] hover:border-[var(--primary)]/60'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-bold text-[var(--ink)] tabular-nums">
                            {of.kind === 'birthday' ? 'هدیه تولد · ' : of.kind === 'stamp_reward' ? 'جایزه کارت مهر · ' : ''}
                            {of.discountAmountFixed && of.discountAmountFixed > 0
                              ? `${formatToman(of.discountAmountFixed)} تخفیف`
                              : `${toPersianDigits(of.discountPct)}٪ تخفیف`}{' '}
                            روی «{of.serviceTitle}»
                          </div>
                          <div className="text-[11px] text-[var(--mut)] truncate">
                            کد {of.code}
                            {!eligible ? ' · برای اعمال، خدمت مربوطه را از بالا انتخاب کنید' : of.message ? ` · ${of.message}` : ''}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                            active
                              ? 'bg-[var(--primary)] text-white'
                              : eligible
                              ? 'border border-[var(--primary)]/40 text-[var(--primary)]'
                              : 'text-[var(--mut)]'
                          }`}
                        >
                          {active ? 'اعمال‌شده' : eligible ? 'اعمال تخفیف' : 'خدمت دیگر'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Club Active Voucher Selector */}
            {activeVouchers.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-[#1F9D6B]/30 bg-[#1F9D6B]/5 p-3">
                <label className="flex items-center gap-1.5 text-xs font-bold text-[#1F9D6B]">
                  <Gift className="h-3.5 w-3.5" />
                  <span>کد تخفیف باشگاه امتیاز آراسته‌کلاب ({toPersianDigits(activeVouchers.length)} کد فعال)</span>
                </label>
                <select
                  value={selectedVoucherCode}
                  onChange={(e) => setSelectedVoucherCode(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--ink)]"
                >
                  <option value="">بدون استفاده از کد جایزه</option>
                  {activeVouchers.map((v) => (
                    <option key={v.id} value={v.code}>
                      {v.code} — {v.title} ({formatToman(v.discountAmount)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Digital Gift Card Input & Picker */}
            <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--ink)]">
                <span className="inline-flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>کد کارت هدیه دیجیتال</span>
                </span>
                {myGiftCards.length > 0 && !appliedGiftCard && (
                  <span className="text-[11px] font-normal text-[var(--mut)] tabular-nums">
                    {toPersianDigits(myGiftCards.length)} کارت قابل استفاده
                  </span>
                )}
              </div>

              {appliedGiftCard ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)] px-3 py-2 text-xs">
                  <div className="min-w-0 tabular-nums">
                    <span dir="ltr" className="font-mono font-bold">{appliedGiftCard.code}</span>
                    <span className="mx-1.5">·</span>
                    <span className="font-bold">کسر {formatToman(giftCardDiscount)}</span>
                    <span className="text-[10px] opacity-85 block">
                      موجودی کارت: {formatToman(appliedGiftCard.remainingAmount)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedGiftCard(null);
                      setGiftCardInput('');
                      setGiftCardError(null);
                    }}
                    className="rounded-lg bg-black/10 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap cursor-pointer"
                  >
                    حذف
                  </button>
                </div>
              ) : (
                <>
                  {myGiftCards.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {myGiftCards.map((gc) => (
                        <button
                          key={gc.id}
                          type="button"
                          onClick={() => handleValidateGiftCard(gc.code)}
                          className="rounded-lg border border-[var(--line)] bg-[var(--card)] hover:border-[var(--primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)] tabular-nums cursor-pointer"
                        >
                          <span dir="ltr" className="font-mono">{gc.code}</span> · {formatToman(gc.remainingAmount)}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={giftCardInput}
                      onChange={(e) => setGiftCardInput(e.target.value.toUpperCase())}
                      placeholder="GIFT-XXXX-XXXX"
                      className="flex-1 h-9 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 text-xs font-mono text-center uppercase text-[var(--ink)]"
                    />
                    <button
                      type="button"
                      disabled={checkingGiftCard || !giftCardInput.trim()}
                      onClick={() => handleValidateGiftCard()}
                      className="h-9 rounded-xl border border-[var(--primary)] text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white disabled:opacity-45 px-3.5 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer"
                    >
                      {checkingGiftCard ? '...' : 'اعمال'}
                    </button>
                  </div>
                  {giftCardError && <div className="text-[11px] text-[var(--danger)]">{giftCardError}</div>}
                </>
              )}
            </div>

            {/* 24-Hour SMS Reminder Toggle */}
            <label className="flex items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 text-xs text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={smsReminderEnabled}
                onChange={(e) => setSmsReminderEnabled(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
              />
              <span className="space-y-0.5 leading-relaxed">
                <span className="flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                  <Bell className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>ارسال پیامک یادآوری ۱ روز قبل از نوبت</span>
                </span>
                <span className="block text-[11px] text-[var(--mut)]">
                  {user?.mobile
                    ? `۲۴ ساعت پیش از نوبت به شماره ${toPersianDigits(user.mobile)} و اعلان برنامه ارسال می‌شود.`
                    : 'پس از ورود، ۲۴ ساعت پیش از نوبت به شماره موبایل شما یادآوری می‌شود.'}
                </span>
              </span>
            </label>

            {needsIntake && (
              <label className="flex items-start gap-2.5 rounded-xl border border-[#1F9D6B]/30 bg-[#1F9D6B]/10 p-3.5 text-xs text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={intakeConsent}
                  onChange={(e) => setIntakeConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#1F9D6B]"
                />
                <span className="leading-relaxed">
                  <ShieldCheck className="inline h-3.5 w-3.5 text-[#1F9D6B] me-1" />
                  فرم ارزیابی سلامت (سابقه حساسیت، دارو و بارداری) را مرور کردم و رضایت‌نامه آگاهانه خدمات تخصصی را تأیید می‌کنم.
                </span>
              </label>
            )}

            <div>
              <label className="block text-xs font-semibold text-[var(--ink)] mb-1">توضیح برای متخصص (اختیاری)</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="نکته خاصی درباره پوست، طرح یا زمان مراجعه دارید بنویسید..."
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-xs text-[var(--ink)]"
              />
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
              <div>
                <div className="text-[11px] text-[var(--mut)]">مبلغ نهایی (پرداخت در محل)</div>
                <div className="text-base font-bold text-[var(--ink)] tabular-nums">
                  {formatToman(finalPayable)}
                </div>
                {(promoDiscount > 0 || vipOfferDiscount > 0 || voucherDiscount > 0 || giftCardDiscount > 0) && (
                  <div className="text-[10px] text-[#1F9D6B] tabular-nums">
                    مجموع کسرشده: {formatToman(promoDiscount + vipOfferDiscount + voucherDiscount + giftCardDiscount)}
                  </div>
                )}
                {provider.stampCard?.enabled && (
                  <div className="inline-flex items-center gap-1 text-[10px] text-[var(--mut)] mt-0.5 tabular-nums">
                    <Award className="h-3 w-3 text-[var(--primary)]" />
                    <span>+۱ مهر روی کارت وفاداری ({toPersianDigits(provider.stampCard.targetStamps)} مهر = {formatStampRewardText(provider.stampCard)})</span>
                  </div>
                )}
              </div>
              <button
                type="button"
                disabled={
                  submitting ||
                  isClosedDay ||
                  (isStaffOnLeave && selectedStaffId !== 'auto') ||
                  !selectedTime ||
                  (locationType === 'customer' && coverage !== null && !coverage.covered)
                }
                onClick={handleConfirm}
                className="rounded-xl brand-gradient px-6 py-3 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {submitting ? 'در حال ثبت...' : 'تأیید و ثبت نوبت'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
