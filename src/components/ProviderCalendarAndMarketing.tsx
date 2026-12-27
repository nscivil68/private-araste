import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Megaphone,
  Percent,
  Save,
  ShieldCheck,
  Sparkles,
  Tag,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { getJalaaliDayLabel, toEnglishDigits, toPersianDigits, WEEKDAYS_FA } from '../shared/fa';
import {
  formatJalaliMonthTitle,
  formatJalaliSlash,
  getTehranTodayJalali,
  getTehranTodayYmd,
  shiftJalaliMonth,
} from '../shared/jalali';
import type { DayPromo, ProviderProfile, WorkingHour } from '../shared/types';

interface CalendarSlotInfo {
  time: string;
  available: boolean;
  isBlockedByProvider: boolean;
  isBooked: boolean;
  booking?: {
    id: string;
    customerName: string;
    serviceTitle: string;
    status: string;
    startTime: string;
    endTime: string;
  };
}

interface CalendarDayItem {
  date: string;
  jalaliDay: string;
  jalaliYmd?: string;
  jalaliMonth: string;
  weekdayFa: string;
  weekdayIndex: number;
  isToday: boolean;
  status: 'closed' | 'full' | 'partial' | 'empty';
  isClosed: boolean;
  bookedCount: number;
  availableCount: number;
  openSlotsCount: number;
  occupancyPct: number;
  promo: DayPromo | null;
  blockedTimes: string[];
  customOpenTimes: string[];
  slots: CalendarSlotInfo[];
}

interface CalendarResponse {
  month: string;
  jmonth?: string;
  jMonthTitle?: string;
  today: string;
  workingHours: WorkingHour[];
  days: CalendarDayItem[];
  upcomingEmptyDates: { date: string; jalaliLabel: string; availableCount: number }[];
  candidateSlots: string[];
}

interface MarketingPlan {
  brandPositioning: {
    headline: string;
    suggestedBio: string;
    brandVoiceTip: string;
  };
  emptySlotCampaign: {
    targetDate: string;
    suggestedPromoTitle: string;
    suggestedDiscountPct: number;
    hookMessage: string;
  };
  socialContent: {
    format: string;
    title: string;
    caption: string;
    cta: string;
  }[];
  retentionPlaybook: {
    recallMessage: string;
    loyaltyAdvice: string;
  };
}

interface ProviderCalendarAndMarketingProps {
  mode: 'calendar' | 'marketing';
  provider: ProviderProfile;
  onRefresh: () => void;
  onNotice: (type: 'ok' | 'err', text: string) => void;
}

export function ProviderCalendarAndMarketing({
  mode,
  provider,
  onRefresh,
  onNotice,
}: ProviderCalendarAndMarketingProps) {
  const [month, setMonth] = useState<string>(() => getTehranTodayJalali().jmonth);
  const [calendarData, setCalendarData] = useState<CalendarResponse | null>(null);
  const [loadingCal, setLoadingCal] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(() => getTehranTodayYmd());

  // Day editor draft
  const [dayIsClosed, setDayIsClosed] = useState(false);
  const [blockedTimes, setBlockedTimes] = useState<string[]>([]);
  const [promoEnabled, setPromoEnabled] = useState(false);
  const [promoTitle, setPromoTitle] = useState('');
  const [promoPct, setPromoPct] = useState(15);
  const [savingDay, setSavingDay] = useState(false);

  // Weekly hours draft
  const [weeklyDraft, setWeeklyDraft] = useState<WorkingHour[]>(provider.workingHours);
  const [showWeeklyEditor, setShowWeeklyEditor] = useState(false);
  const [savingWeekly, setSavingWeekly] = useState(false);

  // Marketing AI Assistant state
  const [goal, setGoal] = useState('تکمیل ظرفیت روزهای خالی پیش‌رو و افزایش رزروهای وفادار');
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [marketingPlan, setMarketingPlan] = useState<MarketingPlan | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadCalendar = (targetMonth = month) => {
    setLoadingCal(true);
    apiFetch<CalendarResponse>(`/provider/mine/calendar?jmonth=${targetMonth}`)
      .then((res) => {
        setCalendarData(res);
        setWeeklyDraft(
          [0, 1, 2, 3, 4, 5, 6].map((w) => {
            const found = res.workingHours.find((wh) => wh.weekday === w);
            return found || { weekday: w, startTime: '09:30', endTime: '20:00', isOff: w === 6 };
          })
        );
        const matchToday = res.days.find((d) => d.date === selectedDate) || res.days.find((d) => d.isToday) || res.days[0];
        if (matchToday) {
          setSelectedDate(matchToday.date);
          syncDayDraft(matchToday);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingCal(false));
  };

  const syncDayDraft = (day: CalendarDayItem) => {
    setDayIsClosed(day.isClosed);
    setBlockedTimes(day.blockedTimes || []);
    if (day.promo && day.promo.isActive) {
      setPromoEnabled(true);
      setPromoTitle(day.promo.title);
      setPromoPct(day.promo.discountPct);
    } else {
      setPromoEnabled(false);
      setPromoTitle(
        provider.maxRiskTier === 3 ? 'پیشنهاد فصلی مراقبت پوست' : 'تخفیف ویژه ظرفیت خالی'
      );
      setPromoPct(15);
    }
  };

  useEffect(() => {
    loadCalendar(month);
  }, [month, provider.id]);

  const selectedDayObj = calendarData?.days.find((d) => d.date === selectedDate) || null;

  const handleSelectDay = (day: CalendarDayItem) => {
    setSelectedDate(day.date);
    syncDayDraft(day);
  };

  const toggleSlotBlock = (time: string) => {
    setBlockedTimes((prev) =>
      prev.includes(time) ? prev.filter((t) => t !== time) : [...prev, time]
    );
  };

  const handleSaveDay = async () => {
    if (!selectedDate) return;
    setSavingDay(true);
    try {
      await apiFetch('/provider/mine/calendar/day', {
        method: 'PUT',
        body: JSON.stringify({
          date: selectedDate,
          isClosed: dayIsClosed,
          blockedTimes,
          promo: promoEnabled
            ? {
                title: promoTitle.trim() || (provider.maxRiskTier === 3 ? 'پیشنهاد فصلی مرکز' : 'تخفیف ویژه روزانه'),
                discountPct: promoPct,
                isActive: true,
              }
            : { isActive: false, title: '', discountPct: 0 },
        }),
      });
      onNotice('ok', `برنامه و وضعیت ${getJalaaliDayLabel(selectedDate)} با موفقیت ذخیره شد.`);
      loadCalendar(month);
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ذخیره برنامه روز');
    } finally {
      setSavingDay(false);
    }
  };

  const handleSaveWeeklyHours = async () => {
    setSavingWeekly(true);
    try {
      await apiFetch('/provider/mine/working-hours', {
        method: 'PUT',
        body: JSON.stringify({ workingHours: weeklyDraft }),
      });
      onNotice('ok', 'ساعات کاری ثابت هفتگی مرکز به‌روزرسانی شد.');
      setShowWeeklyEditor(false);
      loadCalendar(month);
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ذخیره ساعات هفتگی');
    } finally {
      setSavingWeekly(false);
    }
  };

  const handleGenerateMarketing = async () => {
    setGeneratingAi(true);
    setAiError(null);
    try {
      const res = await apiFetch<{ plan: MarketingPlan }>('/provider/mine/marketing-assistant', {
        method: 'POST',
        body: JSON.stringify({ goal }),
      });
      setMarketingPlan(res.plan);
      onNotice('ok', 'استراتژی اختصاصی مارکتینگ و برندینگ با تحلیل تقویم سالن آماده شد.');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'خطا در تولید برنامه مارکتینگ');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleApplyBio = async (newBio: string) => {
    try {
      await apiFetch('/provider/mine', {
        method: 'PATCH',
        body: JSON.stringify({ bio: newBio }),
      });
      onNotice('ok', 'معرفی و بیوگرافی برند در پروفایل عمومی شما اعمال شد.');
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ثبت بیوگرافی');
    }
  };

  const handleApplyCampaignToCalendar = async (camp: MarketingPlan['emptySlotCampaign']) => {
    try {
      await apiFetch('/provider/mine/calendar/day', {
        method: 'PUT',
        body: JSON.stringify({
          date: camp.targetDate,
          isClosed: false,
          promo: {
            title: camp.suggestedPromoTitle,
            discountPct: Math.min(40, Math.max(5, Math.round(camp.suggestedDiscountPct || 15))),
            isActive: true,
            note: camp.hookMessage,
          },
        }),
      });
      onNotice('ok', `پیشنهاد «${camp.suggestedPromoTitle}» روی تاریخ ${getJalaaliDayLabel(camp.targetDate)} تقویم فعال شد.`);
      loadCalendar(month);
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ثبت آفر روی تقویم');
    }
  };

  const copyText = (id: string, text: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const days = calendarData?.days || [];
  const fullDaysCount = days.filter((d) => d.status === 'full').length;
  const partialDaysCount = days.filter((d) => d.status === 'partial').length;
  const emptyDaysCount = days.filter((d) => d.status === 'empty').length;
  const promoDaysCount = days.filter((d) => Boolean(d.promo?.isActive)).length;
  const firstWeekdayOffset = days.length > 0 ? days[0].weekdayIndex : 0;

  const monthTitle = calendarData?.jMonthTitle || formatJalaliMonthTitle(month);

  const promoPresets =
    provider.maxRiskTier === 3
      ? ['پیشنهاد فصلی مراقبت پوست', 'ظرفیت ویژه میان‌هفته کلینیک', 'بسته مراقبتی روشن‌سازی']
      : ['تخفیف ویژه روز خلوت', 'آفر نوبت‌های صبح', 'کمپین آخر هفته سالن'];

  if (mode === 'marketing') {
    const emptyDates = calendarData?.upcomingEmptyDates || [];
    return (
      <div className="space-y-6">
        {/* Live Empty-Day Radar + Compliance Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--ink)]">
                <TrendingUp className="h-4 w-4 text-[var(--ai)]" />
                <span>رادار ظرفیت خالی ۱۴ روز آینده</span>
              </div>
              <span className="rounded-lg bg-[var(--status-ok-bg)] px-2.5 py-1 text-xs font-bold text-[var(--status-ok-ink)] tabular-nums">
                {toPersianDigits(emptyDates.length)} روز کاملاً خالی شناسایی شد
              </span>
            </div>
            {emptyDates.length === 0 ? (
              <p className="text-xs text-[var(--mut)]">
                ظرفیت روزهای پیش‌رو پر یا نیمه‌پر است؛ می‌توانید بر برندینگ و افزایش میانگین فاکتور تمرکز کنید.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {emptyDates.slice(0, 7).map((ed) => (
                  <button
                    key={ed.date}
                    type="button"
                    onClick={() =>
                      setGoal(
                        `طراحی پیشنهاد جذاب و متن تبلیغاتی برای تکمیل ظرفیت تاریخ ${ed.jalaliLabel} (${formatJalaliSlash(ed.date)}) که ${toPersianDigits(ed.availableCount)} ساعت خالی دارد`
                      )
                    }
                    className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--ink)] hover:border-[var(--ai)] transition-colors text-start"
                  >
                    <span className="font-bold">{ed.jalaliLabel}</span>
                    <span className="text-[11px] text-[var(--primary)] ms-1.5 tabular-nums font-semibold">
                      ({toPersianDigits(ed.availableCount)} وقت آزاد)
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[22px] border border-[var(--line)] bg-[var(--status-ai-bg)] p-5 flex flex-col justify-between space-y-2 text-[var(--status-ai-ink)]">
            <div className="flex items-center gap-2 text-xs font-extrabold">
              <ShieldCheck className="h-4 w-4" />
              <span>سپر انطباق تبلیغاتی برند</span>
            </div>
            <p className="text-xs leading-relaxed opacity-90">
              {provider.maxRiskTier === 3
                ? 'مرکز شما در سطح ۳ نظام پزشکی است؛ دستیار برندینگ خودکار از واژه‌های ممنوعه پرهیز کرده و متن‌های علمی و مجاز تولید می‌کند.'
                : 'مرکز شما در سطح ۱/۲ زیبایی است؛ دستیار مارکتینگ پیشنهادهای تخفیف‌دار و کمپین‌های فصلی پرجاذبه طراحی می‌کند.'}
            </p>
          </div>
        </div>

        {/* Strategy Generator Form */}
        <div className="rounded-[22px] border border-[var(--ai)]/25 bg-[var(--card)] p-5 space-y-4 shadow-[var(--shadow-sm)]">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--ink)]">
            <Sparkles className="h-4 w-4 text-[var(--ai)]" />
            <span>متخصص هوشمند مارکتینگ، برندینگ و افزایش فروش سالن</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              'تکمیل ظرفیت روزهای خالی پیش‌رو و افزایش رزروهای وفادار',
              'بازنویسی حرفه‌ای بیوگرافی برند برای اعتمادسازی مراجعان جدید',
              'ایده ۳ ریلز و استوری پربازده اینستاگرام متناسب با خدمات سالن',
              'طراحی پیام بازگشت برای مشتریان غیرفعال در باشگاه CRM',
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setGoal(preset)}
                className={`rounded-xl border px-3 py-1.5 text-xs transition-colors ${
                  goal === preset
                    ? 'border-[var(--ai)] bg-[var(--status-ai-bg)] text-[var(--status-ai-ink)] font-bold'
                    : 'border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="هدف مارکتینگ یا دغدغه برندینگ خود را بنویسید..."
              className="h-11 flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3.5 text-xs text-[var(--ink)] focus:border-[var(--ai)] focus:outline-none"
            />
            <button
              type="button"
              disabled={generatingAi}
              onClick={handleGenerateMarketing}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl ai-gradient px-5 text-xs font-bold text-white whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Megaphone className="h-4 w-4" />
              <span>{generatingAi ? 'در حال تحلیل تقویم و تدوین...' : 'دریافت برنامه مارکتینگ و برندینگ'}</span>
            </button>
          </div>

          {aiError && (
            <div className="flex items-start gap-2 rounded-xl bg-[var(--status-err-bg)] p-3.5 text-xs text-[var(--status-err-ink)]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{aiError}</span>
            </div>
          )}
        </div>

        {/* AI Output Panels */}
        {marketingPlan && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Brand Positioning Card */}
              <div className="rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[var(--secondary)]">۱. هویت برند و بیوگرافی پیشنهادی</span>
                  <button
                    type="button"
                    onClick={() => handleApplyBio(marketingPlan.brandPositioning.suggestedBio)}
                    className="rounded-xl bg-[var(--blue)] px-3 py-1.5 text-[11px] font-bold text-white hover:opacity-90"
                  >
                    اعمال مستقیم روی پروفایل من
                  </button>
                </div>
                <div className="text-sm font-extrabold text-[var(--ink)]">{marketingPlan.brandPositioning.headline}</div>
                <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-3 text-xs leading-relaxed text-[var(--ink)]">
                  {marketingPlan.brandPositioning.suggestedBio}
                </div>
                <div className="text-xs text-[var(--mut)]">
                  <strong className="text-[var(--ink)]">لحن برند:</strong> {marketingPlan.brandPositioning.brandVoiceTip}
                </div>
              </div>

              {/* Empty Slot Campaign Card */}
              <div className="rounded-[22px] border border-[var(--ai)]/30 bg-[var(--card)] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[var(--ai)]">۲. کمپین پر کردن روز خالی تقویم</span>
                  <button
                    type="button"
                    onClick={() => handleApplyCampaignToCalendar(marketingPlan.emptySlotCampaign)}
                    className="rounded-xl bg-[var(--primary)] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[var(--acc-deep)]"
                  >
                    فعال‌سازی روی تقویم ({getJalaaliDayLabel(marketingPlan.emptySlotCampaign.targetDate)})
                  </button>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[var(--status-ai-bg)] px-3.5 py-2.5 text-xs">
                  <span className="font-bold text-[var(--ink)]">
                    {marketingPlan.emptySlotCampaign.suggestedPromoTitle}
                  </span>
                  <span className="font-extrabold text-[var(--status-ai-ink)] tabular-nums">
                    {toPersianDigits(marketingPlan.emptySlotCampaign.suggestedDiscountPct)}٪ پیشنهاد
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[var(--mut)]">
                  {marketingPlan.emptySlotCampaign.hookMessage}
                </p>
              </div>
            </div>

            {/* Social Content Cards */}
            <div className="space-y-3">
              <h3 className="text-sm font-extrabold text-[var(--ink)]">۳. تقویم محتوای اینستاگرام، ریلز و استوری</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {marketingPlan.socialContent.map((sc, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col justify-between rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-4 space-y-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="rounded-lg bg-[var(--status-ai-bg)] px-2 py-0.5 font-bold text-[var(--status-ai-ink)]">
                          {sc.format}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText(`sc-${idx}`, `${sc.title}\n\n${sc.caption}\n\n${sc.cta}`)}
                          className="inline-flex items-center gap-1 text-[var(--mut)] hover:text-[var(--ink)]"
                        >
                          {copiedId === `sc-${idx}` ? (
                            <Check className="h-3.5 w-3.5 text-[var(--primary)]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>کپی متن</span>
                        </button>
                      </div>
                      <div className="text-xs font-bold text-[var(--ink)]">{sc.title}</div>
                      <p className="text-xs leading-relaxed text-[var(--mut)]">{sc.caption}</p>
                    </div>
                    <div className="border-t border-[var(--line)] pt-2 text-[11px] font-bold text-[var(--primary)]">
                      دعوت به اقدام: {sc.cta}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Retention Playbook */}
            <div className="rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-[var(--primary)]">۴. برنامه وفادارسازی و بازگشت مشتریان قدیمی</h3>
                <button
                  type="button"
                  onClick={() => copyText('recall-msg', marketingPlan.retentionPlaybook.recallMessage)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)]"
                >
                  {copiedId === 'recall-msg' ? <Check className="h-3 w-3 text-[var(--primary)]" /> : <Copy className="h-3 w-3" />}
                  <span>کپی پیامک / واتساپ</span>
                </button>
              </div>
              <div className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-3 text-xs leading-relaxed text-[var(--ink)]">
                {marketingPlan.retentionPlaybook.recallMessage}
              </div>
              <p className="text-xs text-[var(--mut)]">{marketingPlan.retentionPlaybook.loyaltyAdvice}</p>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== CALENDAR & SCHEDULE VIEW ====================
  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
          <div className="text-xs text-[var(--mut)]">روزهای پر (تکمیل ظرفیت)</div>
          <div className="mt-1 text-xl font-bold text-[#D6246E] tabular-nums">
            {toPersianDigits(fullDaysCount)} روز
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
          <div className="text-xs text-[var(--mut)]">روزهای دارای نوبت (نیمه‌پر)</div>
          <div className="mt-1 text-xl font-bold text-[#3B6FF0] tabular-nums">
            {toPersianDigits(partialDaysCount)} روز
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
          <div className="text-xs text-[var(--mut)]">روزهای کاملاً خالی آماده رزرو</div>
          <div className="mt-1 text-xl font-bold text-[#1F9D6B] tabular-nums">
            {toPersianDigits(emptyDaysCount)} روز
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
          <div className="text-xs text-[var(--mut)]">روزهای دارای تخفیف / آفر فعال</div>
          <div className="mt-1 text-xl font-bold text-[#9C42B8] tabular-nums">
            {toPersianDigits(promoDaysCount)} روز
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Monthly Interactive Calendar Grid */}
        <div className="lg:col-span-7 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#E8457F]" />
              <h2 className="text-sm font-bold text-[var(--ink)]">تقویم ظرفیت و تخفیف‌های {monthTitle}</h2>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMonth((m) => shiftJalaliMonth(m, -1))}
                aria-label="ماه قبل"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ink)] hover:border-[#E8457F]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const todayJ = getTehranTodayJalali();
                  setSelectedDate(todayJ.ymd);
                  setMonth(todayJ.jmonth);
                }}
                className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ink)]"
              >
                امروز
              </button>
              <button
                type="button"
                onClick={() => setMonth((m) => shiftJalaliMonth(m, 1))}
                aria-label="ماه بعد"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ink)] hover:border-[#E8457F]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Explicit Status Legend */}
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--mut)] border-b border-[var(--line)] pb-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#D6246E]" />
              <span>پر (تکمیل)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#3B6FF0]" />
              <span>نیمه‌پر</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#1F9D6B]" />
              <span>خالی</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--mut)]/40" />
              <span>تعطیل</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Tag className="h-3 w-3 text-[#9C42B8]" />
              <span>دارای تخفیف / آفر</span>
            </span>
          </div>

          {loadingCal && days.length === 0 ? (
            <div className="h-72 animate-pulse rounded-xl bg-[var(--surface)]" />
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-[var(--mut)]">
                {WEEKDAYS_FA.map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: firstWeekdayOffset }).map((_, i) => (
                  <div key={`pad-${i}`} className="h-20 rounded-xl bg-[var(--surface)]/30" />
                ))}
                {days.map((d) => {
                  const isSelected = d.date === selectedDate;
                  const statusTone =
                    d.status === 'closed'
                      ? 'border-[var(--line)] bg-[var(--surface)]/60 text-[var(--mut)]'
                      : d.status === 'full'
                      ? 'border-[#D6246E]/40 bg-[#D6246E]/10 text-[var(--ink)]'
                      : d.status === 'partial'
                      ? 'border-[#3B6FF0]/40 bg-[#3B6FF0]/10 text-[var(--ink)]'
                      : 'border-[#1F9D6B]/30 bg-[#1F9D6B]/5 text-[var(--ink)]';

                  const statusLabel =
                    d.status === 'closed'
                      ? 'تعطیل'
                      : d.status === 'full'
                      ? 'پر'
                      : d.status === 'partial'
                      ? `${toPersianDigits(d.bookedCount)} نوبت`
                      : 'خالی';

                  const statusTextColor =
                    d.status === 'closed'
                      ? 'text-[var(--mut)]'
                      : d.status === 'full'
                      ? 'text-[#D6246E]'
                      : d.status === 'partial'
                      ? 'text-[#3B6FF0]'
                      : 'text-[#1F9D6B]';

                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => handleSelectDay(d)}
                      className={`relative flex h-20 flex-col justify-between rounded-xl border p-2 text-start transition-all ${statusTone} ${
                        isSelected ? 'ring-2 ring-[#E8457F] shadow-sm' : 'hover:border-[#E8457F]/60'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className={`text-xs font-bold tabular-nums ${d.isToday ? 'text-[#E8457F]' : ''}`}>
                          {d.jalaliDay}
                        </span>
                        {d.promo?.isActive && (
                          <span className="text-[10px] font-bold text-[#9C42B8] tabular-nums">
                            {toPersianDigits(d.promo.discountPct)}٪
                          </span>
                        )}
                      </div>
                      <div className="space-y-0.5 w-full">
                        <div className={`text-[10px] font-bold truncate ${statusTextColor}`}>
                          {statusLabel}
                        </div>
                        {d.status !== 'closed' && (
                          <div className="h-1 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                            <div
                              className={`h-full ${
                                d.status === 'full'
                                  ? 'bg-[#D6246E]'
                                  : d.status === 'partial'
                                  ? 'bg-[#3B6FF0]'
                                  : 'bg-[#1F9D6B]'
                              }`}
                              style={{ width: `${Math.max(d.status === 'empty' ? 12 : 20, d.occupancyPct)}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Weekly Fixed Schedule Toggle */}
          <div className="border-t border-[var(--line)] pt-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--ink)]">برنامه ساعات کاری ثابت هفتگی مرکز</span>
              <button
                type="button"
                onClick={() => setShowWeeklyEditor((v) => !v)}
                className="text-xs font-semibold text-[#3B6FF0] hover:underline"
              >
                {showWeeklyEditor ? 'بستن جدول هفتگی' : 'ویرایش ساعات هفته'}
              </button>
            </div>
            {showWeeklyEditor && (
              <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
                {weeklyDraft.map((row) => (
                  <div key={row.weekday} className="grid grid-cols-12 items-center gap-2 text-xs">
                    <span className="col-span-3 font-semibold text-[var(--ink)]">
                      {WEEKDAYS_FA[row.weekday]}
                    </span>
                    <label className="col-span-3 inline-flex items-center gap-1.5 text-[11px] text-[var(--mut)]">
                      <input
                        type="checkbox"
                        checked={Boolean(row.isOff)}
                        onChange={(e) =>
                          setWeeklyDraft((prev) =>
                            prev.map((w) => (w.weekday === row.weekday ? { ...w, isOff: e.target.checked } : w))
                          )
                        }
                        className="accent-[#D6246E]"
                      />
                      <span>تعطیل</span>
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      disabled={row.isOff}
                      value={toPersianDigits(row.startTime)}
                      onChange={(e) => {
                        const val = toEnglishDigits(e.target.value);
                        setWeeklyDraft((prev) =>
                          prev.map((w) => (w.weekday === row.weekday ? { ...w, startTime: val } : w))
                        );
                      }}
                      className="col-span-3 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 py-1 text-center tabular-nums disabled:opacity-40"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      disabled={row.isOff}
                      value={toPersianDigits(row.endTime)}
                      onChange={(e) => {
                        const val = toEnglishDigits(e.target.value);
                        setWeeklyDraft((prev) =>
                          prev.map((w) => (w.weekday === row.weekday ? { ...w, endTime: val } : w))
                        );
                      }}
                      className="col-span-3 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 py-1 text-center tabular-nums disabled:opacity-40"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  disabled={savingWeekly}
                  onClick={handleSaveWeeklyHours}
                  className="w-full rounded-xl bg-[var(--ink)] py-2 text-xs font-semibold text-[var(--card)] disabled:opacity-50"
                >
                  {savingWeekly ? 'در حال ذخیره...' : 'ذخیره ساعات ثابت هفته'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Selected Day Schedule, Hourly Toggles & Daily Discount Inspector */}
        <div className="lg:col-span-5 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-5">
          {selectedDayObj ? (
            <>
              <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[var(--ink)]">
                    مدیریت روز {getJalaaliDayLabel(selectedDayObj.date)}
                  </h3>
                  <p className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                    {selectedDayObj.jalaliYmd || formatJalaliSlash(selectedDayObj.date)} ·{' '}
                    {toPersianDigits(selectedDayObj.bookedCount)} نوبت رزرو‌شده ·{' '}
                    {toPersianDigits(selectedDayObj.availableCount)} ساعت آزاد
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDayIsClosed((c) => !c)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                    dayIsClosed
                      ? 'bg-[#D64545]/15 text-[#D64545] border border-[#D64545]/30'
                      : 'bg-[#1F9D6B]/15 text-[#1F9D6B] border border-[#1F9D6B]/30'
                  }`}
                >
                  {dayIsClosed ? 'این روز تعطیل است' : 'این روز فعال است'}
                </button>
              </div>

              {/* Hourly Slot Availability Selector */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[var(--ink)]">
                    <Clock className="h-3.5 w-3.5 text-[#3B6FF0]" />
                    <span>ساعات نوبت‌دهی این روز</span>
                  </span>
                  <span className="text-[11px] text-[var(--mut)]">برای بستن یا باز کردن ساعت کلیک کنید</span>
                </div>
                {dayIsClosed ? (
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 text-center text-xs text-[var(--mut)]">
                    این روز به عنوان تعطیل علامت‌گذاری شده است و نوبت جدیدی در سایت پذیرش نمی‌شود.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {selectedDayObj.slots.map((slot) => {
                      const isManuallyBlocked = blockedTimes.includes(slot.time);
                      if (slot.isBooked && slot.booking) {
                        return (
                          <div
                            key={slot.time}
                            className="rounded-xl border border-[#3B6FF0]/40 bg-[#3B6FF0]/10 p-2 text-start"
                          >
                            <div className="text-xs font-bold text-[#3B6FF0] tabular-nums">
                              {toPersianDigits(slot.time)}
                            </div>
                            <div className="text-[10px] font-semibold text-[var(--ink)] truncate">
                              {slot.booking.customerName}
                            </div>
                          </div>
                        );
                      }
                      return (
                        <button
                          key={slot.time}
                          type="button"
                          onClick={() => toggleSlotBlock(slot.time)}
                          className={`rounded-xl border p-2 text-start transition-colors ${
                            isManuallyBlocked
                              ? 'border-[var(--line)] bg-[var(--surface)] text-[var(--mut)] line-through opacity-65'
                              : 'border-[#1F9D6B]/30 bg-[#1F9D6B]/5 text-[var(--ink)] hover:border-[#E8457F]'
                          }`}
                        >
                          <div className="text-xs font-bold tabular-nums">{toPersianDigits(slot.time)}</div>
                          <div className="text-[10px] text-[var(--mut)]">
                            {isManuallyBlocked ? 'بسته توسط شما' : 'آزاد برای رزرو'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Daily Discount / Offer Section */}
              <div className="space-y-3 border-t border-[var(--line)] pt-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink)]">
                    <Percent className="h-3.5 w-3.5 text-[#9C42B8]" />
                    <span>تخفیف / پیشنهاد ویژه این روز</span>
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={promoEnabled}
                      onChange={(e) => setPromoEnabled(e.target.checked)}
                      className="accent-[#9C42B8]"
                    />
                    <span>فعال باشد</span>
                  </label>
                </div>

                {promoEnabled && (
                  <div className="space-y-3 rounded-xl border border-[#9C42B8]/30 bg-[#9C42B8]/5 p-3.5">
                    <div className="flex flex-wrap gap-1.5">
                      {promoPresets.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setPromoTitle(preset)}
                          className="rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 text-[11px] text-[var(--ink)] hover:border-[#9C42B8]"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--mut)] mb-1">عنوان کمپین روز</label>
                      <input
                        type="text"
                        value={promoTitle}
                        onChange={(e) => setPromoTitle(e.target.value)}
                        className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--ink)]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-[var(--mut)]">درصد کاهش تعرفه برای مراجعه‌کننده</span>
                        <span className="font-bold text-[#9C42B8] tabular-nums">{toPersianDigits(promoPct)}٪</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={50}
                        step={5}
                        value={promoPct}
                        onChange={(e) => setPromoPct(Number(e.target.value))}
                        className="w-full accent-[#9C42B8]"
                      />
                    </div>
                    {provider.maxRiskTier === 3 && (
                      <p className="text-[11px] text-[var(--mut)]">
                        نکته نظام پزشکی: در عنوان پیشنهاد کلینیک‌های سطح ۳ از واژه‌هایی مانند «پیشنهاد فصلی» یا «ظرفیت ویژه» استفاده کنید.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={savingDay}
                onClick={handleSaveDay}
                className="flex w-full items-center justify-center gap-2 rounded-xl brand-gradient py-3 text-xs font-bold text-white disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{savingDay ? 'در حال ذخیره تغییرات...' : 'ذخیره وضعیت، ساعات و تخفیف این روز'}</span>
              </button>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-[var(--mut)]">
              یکی از روزهای تقویم را انتخاب کنید.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
