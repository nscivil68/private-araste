import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  BellRing,
  Cake,
  Calendar,
  Check,
  Clock,
  Gift,
  HeartHandshake,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  formatToman,
  getJalaaliDayLabel,
  getJalaaliNumericDate,
  toPersianDigits,
} from '../shared/fa';
import {
  GIFT_CARD_THEMES,
  GIFT_OCCASION_LABELS,
  WAITLIST_WINDOW_LABELS,
} from '../shared/loyalty';
import type {
  AftercareCard,
  CustomerStampCardItem,
  DigitalGiftCard,
  GiftCardOccasion,
  GiftCardTheme,
  PublicProviderCard,
  RebookReminderItem,
  User,
  WaitlistEntry,
} from '../shared/types';
import { GiftCardVisual, JalaliBirthdayFields, StampCardVisual } from './LoyaltyVisualCards';

export interface CustomerWaitlistItem extends WaitlistEntry {
  queuePosition?: number;
}

export function RebookRemindersStrip({
  items,
  onQuickRebook,
}: {
  items: RebookReminderItem[];
  onQuickRebook?: (providerId: string, serviceId?: string, staffId?: string) => void;
}) {
  if (!items || items.length === 0) return null;

  return (
    <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <RefreshCw className="h-4 w-4 text-[var(--primary)] shrink-0" />
          <h3 className="text-sm font-extrabold text-[var(--ink)] truncate">
            یادآور هوشمند ترمیم و تمدید
          </h3>
        </div>
        <span className="text-[11px] text-[var(--mut)] tabular-nums shrink-0">
          {toPersianDigits(items.length)} مورد پیشنهادی
        </span>
      </div>

      <div className="divide-y divide-[var(--line)]">
        {items.slice(0, 4).map((item) => {
          const isOverdue = item.daysUntilDue <= 0;
          const timingLabel =
            item.daysUntilDue < 0
              ? `${toPersianDigits(Math.abs(item.daysUntilDue))} روز از موعد گذشته`
              : item.daysUntilDue === 0
                ? 'موعد ترمیم امروز است'
                : `${toPersianDigits(item.daysUntilDue)} روز تا موعد ترمیم`;

          return (
            <div
              key={item.lastBookingId}
              className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-xs font-extrabold text-[var(--ink)]">{item.serviceTitle}</span>
                  <span
                    className={`text-[11px] font-bold tabular-nums ${
                      isOverdue ? 'text-[var(--status-warn-ink)]' : 'text-[var(--primary)]'
                    }`}
                  >
                    · {timingLabel}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--mut)] mt-0.5 truncate">
                  {item.providerName}
                  {item.staffName ? ` · متخصص: ${item.staffName}` : ''}
                  <span className="tabular-nums">
                    {' '}· آخرین مراجعه {getJalaaliNumericDate(item.lastVisitDate)}
                  </span>
                </div>
              </div>

              {onQuickRebook && (
                <button
                  type="button"
                  onClick={() => onQuickRebook(item.providerId, item.serviceId, item.staffId)}
                  className="h-9 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] text-white hover:bg-[var(--acc-deep)] px-3.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  رزرو مجدد
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function CustomerStampCardsSection({
  cards,
  onCopyCode,
  onQuickRebook,
}: {
  cards: CustomerStampCardItem[];
  onCopyCode: (code: string) => void;
  onQuickRebook?: (providerId: string) => void;
}) {
  if (!cards || cards.length === 0) {
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center">
        <Award className="h-8 w-8 text-[var(--mut)] mx-auto mb-2.5" />
        <div className="text-sm font-extrabold text-[var(--ink)]">هنوز کارت مهر فعالی ندارید</div>
        <p className="text-xs text-[var(--mut)] mt-1 max-w-md mx-auto leading-relaxed">
          پس از انجام اولین نوبت در سالن‌ها و کلینیک‌هایی که کارت مهر وفاداری را فعال کرده‌اند، مهر شما به‌صورت خودکار اینجا ثبت می‌شود و با تکمیل کارت، کد جایزه دریافت می‌کنید.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {cards.map((card) => (
        <div key={card.providerId} className="space-y-2">
          <StampCardVisual
            providerName={card.providerName}
            config={card.config}
            currentStamps={card.currentStamps}
            completedCardsCount={card.completedCardsCount}
            activeRewardCode={card.activeRewardCode}
            onCopyCode={onCopyCode}
          />
          {onQuickRebook && (
            <div className="flex items-center justify-between px-1 text-[11px] text-[var(--mut)]">
              <span className="tabular-nums">مجموع مراجعات تکمیل‌شده: {toPersianDigits(card.completedVisits)}</span>
              <button
                type="button"
                onClick={() => onQuickRebook(card.providerId)}
                className="font-bold text-[var(--primary)] hover:underline whitespace-nowrap cursor-pointer"
              >
                رزرو نوبت بعدی در این مرکز
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

const PRESET_AMOUNTS = [500_000, 1_000_000, 2_000_000, 5_000_000];

export function CustomerGiftCardsSection({
  user,
  birthdayInfo,
  onBirthdaySaved,
  onCopyCode,
  onNotice,
}: {
  user: User;
  birthdayInfo: { daysUntil: number; label: string } | null;
  onBirthdaySaved?: () => void;
  onCopyCode: (code: string) => void;
  onNotice: (type: 'ok' | 'err', text: string) => void;
}) {
  const [received, setReceived] = useState<DigitalGiftCard[]>([]);
  const [sent, setSent] = useState<DigitalGiftCard[]>([]);
  const [providers, setProviders] = useState<Pick<PublicProviderCard, 'id' | 'displayName'>[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  // Quick birthday form when unset
  const [bMonth, setBMonth] = useState<number | ''>(user.birthMonth || '');
  const [bDay, setBDay] = useState<number | ''>(user.birthDay || '');
  const [savingBirthday, setSavingBirthday] = useState(false);

  // Create gift card form
  const [recipientName, setRecipientName] = useState('');
  const [recipientMobile, setRecipientMobile] = useState('');
  const [amount, setAmount] = useState<number>(1_000_000);
  const [providerId, setProviderId] = useState<string>('');
  const [occasion, setOccasion] = useState<GiftCardOccasion>('birthday');
  const [theme, setTheme] = useState<GiftCardTheme>('obsidian_gold');
  const [message, setMessage] = useState('تولدت مبارک! با این کارت هدیه هر خدمتی دوست داری با خیال راحت رزرو کن.');
  const [submitting, setSubmitting] = useState(false);

  const onNoticeRef = useRef(onNotice);
  useEffect(() => {
    onNoticeRef.current = onNotice;
  }, [onNotice]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [gcRes, homeRes] = await Promise.all([
        apiFetch<{ received: DigitalGiftCard[]; sent: DigitalGiftCard[] }>('/gift-cards/mine'),
        apiFetch<{ items?: PublicProviderCard[] }>('/search').catch(
          () => ({ items: [] as PublicProviderCard[] })
        ),
      ]);
      setReceived(gcRes.received || []);
      setSent(gcRes.sent || []);
      const list = homeRes.items || [];
      setProviders(list.map((p) => ({ id: p.id, displayName: p.displayName })));
    } catch (err) {
      onNoticeRef.current('err', err instanceof Error ? err.message : 'خطا در بارگذاری کارت‌های هدیه.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveQuickBirthday = async () => {
    if (!bMonth || !bDay) {
      onNotice('err', 'روز و ماه تولد خود را انتخاب کنید.');
      return;
    }
    setSavingBirthday(true);
    try {
      await apiFetch('/me', {
        method: 'PATCH',
        body: JSON.stringify({ birthMonth: Number(bMonth), birthDay: Number(bDay) }),
      });
      onNotice('ok', 'تاریخ تولد شما ثبت شد؛ از این پس سالن‌ها از ۷ روز قبل یادآوری هدیه تولد شما را دریافت می‌کنند.');
      onBirthdaySaved?.();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'ثبت تاریخ تولد ناموفق بود.');
    } finally {
      setSavingBirthday(false);
    }
  };

  const handleCreateGiftCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ giftCard: DigitalGiftCard }>('/gift-cards', {
        method: 'POST',
        body: JSON.stringify({
          recipientName: recipientName.trim(),
          recipientMobile: recipientMobile.trim(),
          amount,
          providerId: providerId || undefined,
          occasion,
          theme,
          message: message.trim(),
        }),
      });
      setSent((prev) => [res.giftCard, ...prev]);
      setShowCreate(false);
      setRecipientName('');
      setRecipientMobile('');
      onNotice('ok', `کارت هدیه با کد ${res.giftCard.code} صادر شد و برای گیرنده قابل استفاده است.`);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'صدور کارت هدیه ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedProviderName =
    providers.find((p) => p.id === providerId)?.displayName || 'تمامی مراکز آراسته';
  const senderFullName = `${user.firstName} ${user.lastName}`.trim() || 'شما';
  const inputCls =
    'w-full h-10 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--primary)]';

  return (
    <div className="space-y-5">
      {/* Birthday Banner */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
        {birthdayInfo ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Cake className="h-5 w-5 text-[var(--primary)] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[var(--ink)]">
                  تاریخ تولد ثبت‌شده: {birthdayInfo.label}
                </div>
                <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                  {birthdayInfo.daysUntil === 0
                    ? 'تولدت مبارک! تخفیف‌های تولد فعال‌شده در تب نمای کلی قابل مشاهده است.'
                    : `${toPersianDigits(birthdayInfo.daysUntil)} روز تا تولد شما · سالن‌های مراجعه‌شده از یک هفته قبل برای ارسال هدیه تولد مطلع می‌شوند.`}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Cake className="h-5 w-5 text-[var(--primary)] shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-extrabold text-[var(--ink)]">
                  تاریخ تولدتان را ثبت کنید تا هدیه و تخفیف تولد بگیرید
                </div>
                <p className="text-[11px] text-[var(--mut)] mt-0.5">
                  سالن‌ها و کلینیک‌های مورد علاقه‌تان ۷ روز قبل از تولد شما یادآور می‌گیرند تا کد تخفیف اختصاصی برایتان فعال کنند.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="w-48">
                <JalaliBirthdayFields
                  month={bMonth}
                  day={bDay}
                  showYear={false}
                  compact
                  onChange={(n) => {
                    setBMonth(n.month);
                    setBDay(n.day);
                  }}
                />
              </div>
              <button
                type="button"
                disabled={savingBirthday}
                onClick={handleSaveQuickBirthday}
                className="h-9 rounded-xl bg-[var(--primary)] text-white hover:bg-[var(--acc-deep)] disabled:opacity-60 px-3.5 text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                {savingBirthday ? '...' : 'ثبت'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Header & Toggle Create */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold text-[var(--ink)]">کارت‌های هدیه دیجیتال</h3>
          <p className="text-[11px] text-[var(--mut)] mt-0.5">
            کارت‌های دریافتی را هنگام رزرو آنلاین وارد کنید یا برای عزیزانتان کارت هدیه اختصاصی بفرستید.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((s) => !s)}
          className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] text-white hover:bg-[var(--acc-deep)] px-4 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showCreate ? <X className="h-4 w-4" /> : <Gift className="h-4 w-4" />}
          {showCreate ? 'بستن فرم صدور' : 'ارسال کارت هدیه جدید'}
        </button>
      </div>

      {/* Create Gift Card Form */}
      {showCreate && (
        <form
          onSubmit={handleCreateGiftCard}
          className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5"
        >
          <div className="lg:col-span-7 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">نام گیرنده *</label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="مثلاً: نیلوفر کریمی"
                  className={inputCls}
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">موبایل گیرنده *</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={recipientMobile}
                  onChange={(e) => setRecipientMobile(e.target.value)}
                  placeholder="09121234567"
                  className={`${inputCls} text-right tabular-nums`}
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">مبلغ هدیه (تومان)</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {PRESET_AMOUNTS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAmount(val)}
                    className={`h-8 rounded-xl border px-3 text-[11px] font-bold tabular-nums whitespace-nowrap cursor-pointer ${
                      amount === val
                        ? 'border-[var(--primary)] bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]'
                        : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                    }`}
                  >
                    {formatToman(val)}
                  </button>
                ))}
              </div>
              <input
                type="number"
                dir="ltr"
                min={100000}
                max={50000000}
                step={50000}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value) || 0)}
                className={`${inputCls} text-right tabular-nums`}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">قابل استفاده در</label>
                <select value={providerId} onChange={(e) => setProviderId(e.target.value)} className={inputCls}>
                  <option value="">همه مراکز و کلینیک‌های آراسته</option>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      فقط {p.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">مناسبت</label>
                <select
                  value={occasion}
                  onChange={(e) => setOccasion(e.target.value as GiftCardOccasion)}
                  className={inputCls}
                >
                  {(Object.keys(GIFT_OCCASION_LABELS) as GiftCardOccasion[]).map((k) => (
                    <option key={k} value={k}>
                      {GIFT_OCCASION_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1.5">طرح کارت</label>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(GIFT_CARD_THEMES) as GiftCardTheme[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTheme(t)}
                    className={`h-8 rounded-xl border px-3 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      theme === t
                        ? 'border-[var(--primary)] bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]'
                        : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                    }`}
                  >
                    {GIFT_CARD_THEMES[t].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">متن تبریک و یادداشت</label>
              <textarea
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={260}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-xs text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-[var(--mut)]">
                توجه: پرداخت آنلاین در حالت آزمایشی است و کارت بلافاصله صادر می‌شود (اعتبار ۱۸۰ روزه).
              </span>
              <button
                type="submit"
                disabled={submitting}
                className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] text-white hover:bg-[var(--acc-deep)] disabled:opacity-60 px-5 text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                <Send className="h-4 w-4" />
                {submitting ? 'در حال صدور...' : 'صدور و ارسال کارت هدیه'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-center">
            <div className="text-[11px] font-semibold text-[var(--mut)] mb-2">پیش‌نمایش کارت</div>
            <GiftCardVisual
              amount={amount || 0}
              providerName={selectedProviderName}
              recipientName={recipientName}
              senderName={senderFullName}
              occasion={occasion}
              message={message}
              theme={theme}
            />
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center text-xs text-[var(--mut)]">
          در حال بارگذاری کارت‌های هدیه...
        </div>
      ) : (
        <div className="space-y-5">
          <div>
            <h4 className="text-xs font-extrabold text-[var(--ink)] mb-2.5 tabular-nums">
              کارت‌های دریافتی من ({toPersianDigits(received.length)})
            </h4>
            {received.length === 0 ? (
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-6 text-center text-xs text-[var(--mut)]">
                هنوز کارت هدیه‌ای به شماره موبایل شما ارسال نشده است.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {received.map((gc) => (
                  <GiftCardVisual
                    key={gc.id}
                    code={gc.code}
                    amount={gc.initialAmount}
                    remainingAmount={gc.remainingAmount}
                    providerName={gc.providerName}
                    recipientName={gc.recipientName}
                    senderName={gc.senderName}
                    occasion={gc.occasion}
                    message={gc.message}
                    theme={gc.theme}
                    expiresAt={gc.expiresAt}
                    status={gc.status}
                    paymentMode={gc.paymentMode}
                    onCopyCode={onCopyCode}
                  />
                ))}
              </div>
            )}
          </div>

          {sent.length > 0 && (
            <div>
              <h4 className="text-xs font-extrabold text-[var(--ink)] mb-2.5 tabular-nums">
                کارت‌های ارسال‌شده توسط شما ({toPersianDigits(sent.length)})
              </h4>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {sent.map((gc) => (
                  <GiftCardVisual
                    key={gc.id}
                    code={gc.code}
                    amount={gc.initialAmount}
                    remainingAmount={gc.remainingAmount}
                    providerName={gc.providerName}
                    recipientName={gc.recipientName}
                    senderName={gc.senderName}
                    occasion={gc.occasion}
                    message={gc.message}
                    theme={gc.theme}
                    expiresAt={gc.expiresAt}
                    status={gc.status}
                    paymentMode={gc.paymentMode}
                    onCopyCode={onCopyCode}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AftercareCardView({
  card,
  onToggleDo,
  onQuickRebook,
}: {
  card: AftercareCard;
  onToggleDo: (card: AftercareCard, index: number) => void;
  onQuickRebook?: (providerId: string, serviceId?: string, staffId?: string) => void;
}) {
  const checkedCount = card.checkedDoIndices?.length || 0;

  return (
    <article className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-[var(--primary)]">
            {card.providerName} · {card.serviceTitle}
            {card.staffName ? ` · ${card.staffName}` : ''}
          </div>
          <h4 className="text-sm font-extrabold text-[var(--ink)] mt-0.5">{card.title}</h4>
          <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
            {card.durationLabel} · ثبت‌شده در {getJalaaliNumericDate(card.createdAt.slice(0, 10))}
          </div>
        </div>
        {card.nextVisitDate && onQuickRebook && (
          <button
            type="button"
            onClick={() => onQuickRebook(card.providerId, card.serviceId, card.staffId)}
            className="h-9 inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--bg-soft)] px-3 text-xs font-bold text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Calendar className="h-3.5 w-3.5 text-[var(--primary)]" />
            رزرو جلسه بعد ({getJalaaliNumericDate(card.nextVisitDate)})
          </button>
        )}
      </div>

      {card.beautyFormula && (
        <div className="rounded-xl bg-[var(--surface)] px-3.5 py-2.5 text-xs">
          <div className="text-[11px] font-bold text-[var(--mut)] flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
            فرمول زیبایی ذخیره‌شده در پرونده شما
          </div>
          <div className="text-[var(--ink)] font-semibold mt-1 leading-relaxed">{card.beautyFormula}</div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {card.dos.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-[var(--status-ok-ink)] tabular-nums">
              <span>کارهایی که باید انجام دهید</span>
              <span>
                {toPersianDigits(checkedCount)}/{toPersianDigits(card.dos.length)} انجام‌شده
              </span>
            </div>
            <div className="space-y-1.5">
              {card.dos.map((item, idx) => {
                const checked = card.checkedDoIndices?.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onToggleDo(card, idx)}
                    className={`w-full text-right flex items-start gap-2 rounded-xl px-3 py-2 text-xs transition-colors cursor-pointer ${
                      checked
                        ? 'bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]'
                        : 'bg-[var(--bg-soft)] text-[var(--ink)] hover:bg-[var(--surface)]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 h-4 w-4 rounded-md border flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-[var(--primary)] border-[var(--primary)] text-white'
                          : 'border-[var(--gray04)] bg-[var(--bg)]'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <span className={`leading-relaxed ${checked ? 'line-through opacity-80' : ''}`}>
                      {item}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {card.donts.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-[var(--status-err-ink)]">موارد پرهیز</div>
            <ul className="space-y-1.5">
              {card.donts.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-xl bg-[var(--status-err-bg)]/55 px-3 py-2 text-xs text-[var(--ink)] leading-relaxed"
                >
                  <X className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[var(--status-err-ink)]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {(card.productsRecommended || card.extraNote) && (
        <div className="pt-3 border-t border-[var(--line)] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {card.productsRecommended && (
            <div>
              <span className="text-[11px] font-bold text-[var(--mut)] block">محصولات مراقبتی پیشنهادی</span>
              <span className="text-[var(--ink)] mt-0.5 block leading-relaxed">{card.productsRecommended}</span>
            </div>
          )}
          {card.extraNote && (
            <div>
              <span className="text-[11px] font-bold text-[var(--mut)] block">نکته متخصص</span>
              <span className="text-[var(--ink)] mt-0.5 block leading-relaxed">{card.extraNote}</span>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export function CustomerAftercareSection({
  onQuickRebook,
  onNotice,
}: {
  onQuickRebook?: (providerId: string, serviceId?: string, staffId?: string) => void;
  onNotice: (type: 'ok' | 'err', text: string) => void;
}) {
  const [cards, setCards] = useState<AftercareCard[]>([]);
  const [loading, setLoading] = useState(true);

  const onNoticeRef = useRef(onNotice);
  useEffect(() => {
    onNoticeRef.current = onNotice;
  }, [onNotice]);

  useEffect(() => {
    apiFetch<{ items: AftercareCard[] }>('/loyalty/aftercare')
      .then((res) => setCards(res.items || []))
      .catch((err) => onNoticeRef.current('err', err instanceof Error ? err.message : 'خطا در دریافت کارت‌های مراقبت.'))
      .finally(() => setLoading(false));
  }, []);

  const handleToggleDo = async (card: AftercareCard, index: number) => {
    const prev = card.checkedDoIndices || [];
    const next = prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index].sort((a, b) => a - b);
    setCards((list) => list.map((c) => (c.id === card.id ? { ...c, checkedDoIndices: next } : c)));
    try {
      const res = await apiFetch<{ card: AftercareCard }>(`/loyalty/aftercare/${card.id}/check`, {
        method: 'PATCH',
        body: JSON.stringify({ checkedDoIndices: next }),
      });
      setCards((list) => list.map((c) => (c.id === card.id ? res.card : c)));
    } catch {
      setCards((list) => list.map((c) => (c.id === card.id ? { ...c, checkedDoIndices: prev } : c)));
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center text-xs text-[var(--mut)]">
        در حال بارگذاری کارت‌های مراقبت...
      </div>
    );
  }

  if (cards.length === 0) {
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center">
        <HeartHandshake className="h-8 w-8 text-[var(--mut)] mx-auto mb-2.5" />
        <div className="text-sm font-extrabold text-[var(--ink)]">پرونده مراقبتی شما هنوز خالی است</div>
        <p className="text-xs text-[var(--mut)] mt-1 max-w-md mx-auto leading-relaxed">
          هر زمان پس از انجام خدمت، متخصص یا سالن دستورالعمل مراقبت بعد از کار و فرمول زیبایی شما (مثل کد رنگ یا تنظیمات لیزر) را ثبت کند، به‌طور دائمی اینجا نگهداری می‌شود.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {cards.map((card) => (
        <AftercareCardView
          key={card.id}
          card={card}
          onToggleDo={handleToggleDo}
          onQuickRebook={onQuickRebook}
        />
      ))}
    </div>
  );
}

export function AftercareCardModal({
  card,
  onClose,
  onCardUpdated,
  onQuickRebook,
}: {
  card: AftercareCard | null;
  onClose: () => void;
  onCardUpdated?: (card: AftercareCard) => void;
  onQuickRebook?: (providerId: string, serviceId?: string, staffId?: string) => void;
}) {
  if (!card) return null;

  const handleToggleDo = async (target: AftercareCard, index: number) => {
    const prev = target.checkedDoIndices || [];
    const next = prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index].sort((a, b) => a - b);
    try {
      const res = await apiFetch<{ card: AftercareCard }>(`/loyalty/aftercare/${target.id}/check`, {
        method: 'PATCH',
        body: JSON.stringify({ checkedDoIndices: next }),
      });
      onCardUpdated?.(res.card);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg)] border border-[var(--line)] p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-extrabold text-[var(--ink)]">کارت مراقبت بعد از خدمت</h3>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 inline-flex items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--ink)] cursor-pointer"
            aria-label="بستن"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <AftercareCardView
          card={card}
          onToggleDo={handleToggleDo}
          onQuickRebook={
            onQuickRebook
              ? (pid, sid, stid) => {
                  onClose();
                  onQuickRebook(pid, sid, stid);
                }
              : undefined
          }
        />
      </div>
    </div>
  );
}

const WAITLIST_STATUS_META: Record<
  WaitlistEntry['status'],
  { label: string; cls: string }
> = {
  waiting: { label: 'در صف انتظار', cls: 'bg-[var(--surface)] text-[var(--ink)]' },
  notified: { label: 'نوبت خالی شد — آماده رزرو', cls: 'bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]' },
  booked: { label: 'رزرو انجام شد', cls: 'bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]' },
  cancelled: { label: 'لغوشده', cls: 'bg-[var(--surface)] text-[var(--mut)]' },
  expired: { label: 'منقضی‌شده', cls: 'bg-[var(--surface)] text-[var(--mut)]' },
};

export function CustomerWaitlistSection({
  onQuickRebook,
  onNotice,
}: {
  onQuickRebook?: (providerId: string, serviceId?: string, staffId?: string) => void;
  onNotice: (type: 'ok' | 'err', text: string) => void;
}) {
  const [items, setItems] = useState<CustomerWaitlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const onNoticeRef = useRef(onNotice);
  useEffect(() => {
    onNoticeRef.current = onNotice;
  }, [onNotice]);

  useEffect(() => {
    apiFetch<{ items: CustomerWaitlistItem[] }>('/waitlist/mine')
      .then((res) => setItems(res.items || []))
      .catch((err) => onNoticeRef.current('err', err instanceof Error ? err.message : 'خطا در بارگذاری لیست انتظار.'))
      .finally(() => setLoading(false));
  }, []);

  const handleCancel = async (id: string) => {
    setCancellingId(id);
    try {
      await apiFetch(`/waitlist/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.map((w) => (w.id === id ? { ...w, status: 'cancelled', queuePosition: undefined } : w)));
      onNotice('ok', 'درخواست شما از لیست انتظار حذف شد.');
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'لغو درخواست ناموفق بود.');
    } finally {
      setCancellingId(null);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center text-xs text-[var(--mut)]">
        در حال بارگذاری لیست انتظار...
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center">
        <BellRing className="h-8 w-8 text-[var(--mut)] mx-auto mb-2.5" />
        <div className="text-sm font-extrabold text-[var(--ink)]">در هیچ لیست انتظاری عضو نیستید</div>
        <p className="text-xs text-[var(--mut)] mt-1 max-w-md mx-auto leading-relaxed">
          وقتی ساعت دلخواه‌تان در صفحه رزرو پر بود، وارد لیست انتظار هوشمند شوید. هرچه سطح آراسته‌کلاب شما بالاتر باشد، با خالی شدن نوبت زودتر مطلع می‌شوید.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] divide-y divide-[var(--line)]">
      {items.map((w) => {
        const meta = WAITLIST_STATUS_META[w.status] || WAITLIST_STATUS_META.waiting;
        return (
          <div
            key={w.id}
            className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-extrabold text-[var(--ink)]">{w.serviceTitle}</span>
                <span className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}>
                  {meta.label}
                </span>
              </div>
              <div className="text-[11px] text-[var(--mut)]">
                {w.providerName}
                {w.staffName ? ` · ${w.staffName}` : ' · هر متخصص آزاد'}
                {' · '}
                {getJalaaliDayLabel(w.preferredDate)} · {WAITLIST_WINDOW_LABELS[w.timeWindow]}
              </div>
              <div className="text-[11px] text-[var(--mut)] flex flex-wrap items-center gap-x-2 tabular-nums">
                <span className="inline-flex items-center gap-1 text-[var(--ink)] font-semibold">
                  <Clock className="h-3 w-3 text-[var(--primary)]" />
                  سطح {w.loyaltyTierLabel} · امتیاز صف {toPersianDigits(w.priorityScore)}
                </span>
                {w.queuePosition && (
                  <span className="text-[var(--primary)] font-bold">
                    · نفر {toPersianDigits(w.queuePosition)} در صف
                  </span>
                )}
                {w.notifiedSlot && (
                  <span className="text-[var(--status-ok-ink)] font-bold">
                    · ساعت آزادشده: {toPersianDigits(w.notifiedSlot)}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {w.status === 'notified' && onQuickRebook && (
                <button
                  type="button"
                  onClick={() => onQuickRebook(w.providerId, w.serviceId, w.staffId)}
                  className="h-9 rounded-xl bg-[var(--primary)] text-white hover:bg-[var(--acc-deep)] px-3.5 text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  رزرو همین نوبت
                </button>
              )}
              {(w.status === 'waiting' || w.status === 'notified') && (
                <button
                  type="button"
                  disabled={cancellingId === w.id}
                  onClick={() => handleCancel(w.id)}
                  className="h-9 inline-flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--mut)] hover:text-[var(--danger)] whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  لغو
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
