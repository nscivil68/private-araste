import { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Gift,
  History,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Tag,
  Users,
  Wallet,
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
import type { CustomerDossier, ProviderCustomerOffer, ProviderService } from '../shared/types';

interface CustomerDossierSectionProps {
  dossier: CustomerDossier;
  bookingId?: string;
  services: ProviderService[];
  justConfirmed?: boolean;
  onOfferCreated: () => void;
  onNotice: (type: 'ok' | 'err', text: string) => void;
}

export function CustomerDossierSection({
  dossier,
  bookingId,
  services,
  justConfirmed,
  onOfferCreated,
  onNotice,
}: CustomerDossierSectionProps) {
  const [showVipForm, setShowVipForm] = useState<boolean>(Boolean(justConfirmed));
  const [targetScope, setTargetScope] = useState<'single' | 'club_all'>('single');
  const [serviceId, setServiceId] = useState<string>('any');
  const [discountPct, setDiscountPct] = useState<number>(20);
  const [validDays, setValidDays] = useState<number>(30);
  const [message, setMessage] = useState<string>(
    `سپاس از انتخاب و همراهی شما؛ این تخفیف اختصاصی برای مراجعه بعدی تقدیم شما می‌شود.`
  );
  const [sendingOffer, setSendingOffer] = useState(false);
  const [sendingCashback, setSendingCashback] = useState(false);
  const [lastCreatedOffer, setLastCreatedOffer] = useState<ProviderCustomerOffer | null>(null);

  const handleSendVipOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingOffer(true);
    try {
      const payload: Record<string, unknown> = {
        targetScope,
        serviceId: serviceId === 'any' ? undefined : serviceId,
        discountPct,
        validDays,
        message,
      };
      if (targetScope === 'single') {
        if (bookingId) payload.bookingId = bookingId;
        else if (dossier.crmClientId) payload.clientId = dossier.crmClientId;
      }

      const res = await apiFetch<{ createdCount: number; offers: ProviderCustomerOffer[] }>(
        '/provider/mine/vip-offers',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      triggerNotificationFeedback('ok');
      setLastCreatedOffer(res.offers[0] || null);
      onNotice(
        'ok',
        targetScope === 'club_all'
          ? `تخفیف اختصاصی ${toPersianDigits(discountPct)}٪ برای ${toPersianDigits(res.createdCount)} عضو باشگاه مشتریان ارسال شد.`
          : `کد تخفیف اختصاصی ${res.offers[0]?.code || ''} (${toPersianDigits(discountPct)}٪) برای ${dossier.name} ارسال شد.`
      );
      onOfferCreated();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ارسال تخفیف اختصاصی');
    } finally {
      setSendingOffer(false);
    }
  };

  const handleGiftWallet = async (amount: number) => {
    if (!dossier.crmClientId) return;
    setSendingCashback(true);
    try {
      await apiFetch(`/provider/mine/clients/${dossier.crmClientId}/gift-cashback`, {
        method: 'POST',
        body: JSON.stringify({ amount }),
      });
      triggerNotificationFeedback('ok');
      onNotice('ok', `مبلغ ${formatToman(amount)} اعتبار وفاداری به کیف پول ${dossier.name} اضافه شد.`);
      onOfferCreated();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در شارژ اعتبار هدیه');
    } finally {
      setSendingCashback(false);
    }
  };

  const latestPast = dossier.history[0];

  return (
    <div className="space-y-4">
      {justConfirmed && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#1F9D6B]/40 bg-[#1F9D6B]/10 px-4 py-3 text-xs text-[#1F9D6B]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="font-semibold">
            نوبت با موفقیت تأیید شد — مشخصات کامل، عکس پروفایل و سوابق مراجعات سرویس‌گیرنده در اختیار شماست.
          </span>
        </div>
      )}

      {/* Customer Identity Profile Card */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src={dossier.avatarUrl}
              alt={dossier.name}
              className="h-16 w-16 rounded-2xl border border-[var(--line)] object-cover bg-[var(--card)] shrink-0"
            />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold text-[var(--ink)]">{dossier.name}</span>
                {dossier.profileVerified && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1F9D6B]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>هویت تأییدشده</span>
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-[var(--mut)] tabular-nums">
                <span className="inline-flex items-center gap-1 font-medium text-[var(--ink)]">
                  <Phone className="h-3 w-3 text-[#E8457F]" />
                  {toPersianDigits(dossier.mobile)}
                </span>
                {dossier.gender && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{dossier.gender === 'female' ? 'بانوان' : 'آقایان'}</span>
                  </>
                )}
                {dossier.cityName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {dossier.cityName}
                    </span>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                <span className="text-[#9C42B8]">{dossier.vipRankLabel}</span>
                <span aria-hidden="true" className="text-[var(--mut)]">·</span>
                <span className="inline-flex items-center gap-1 text-[#3B6FF0] tabular-nums">
                  <Award className="h-3 w-3" />
                  سطح {dossier.clubTierLabel} ({toPersianDigits(dossier.clubPoints)} امتیاز آراسته‌کلاب)
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowVipForm((v) => !v)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl brand-gradient px-4 py-2.5 text-xs font-semibold text-white shrink-0"
          >
            <Gift className="h-4 w-4" />
            <span>{showVipForm ? 'بستن فرم هدیه وفاداری' : 'ارسال تخفیف یا هدیه وفاداری'}</span>
          </button>
        </div>

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-2.5">
            <div className="text-[11px] text-[var(--mut)]">تعداد مراجعات</div>
            <div className="mt-0.5 font-bold text-[var(--ink)] tabular-nums">
              {toPersianDigits(dossier.visitsCount)} مراجعه
            </div>
          </div>
          <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-2.5">
            <div className="text-[11px] text-[var(--mut)]">مجموع پرداختی</div>
            <div className="mt-0.5 font-bold text-[var(--ink)] tabular-nums">
              {formatToman(dossier.totalSpent)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-2.5">
            <div className="text-[11px] text-[var(--mut)]">کیف پول نزد شما</div>
            <div className="mt-0.5 font-bold text-[#1F9D6B] tabular-nums">
              {formatToman(dossier.loyaltyBalance)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-2.5">
            <div className="text-[11px] text-[var(--mut)]">سابقه عدم حضور</div>
            <div
              className={`mt-0.5 font-bold tabular-nums ${
                dossier.noShowCount > 0 ? 'text-[#D97706]' : 'text-[var(--ink)]'
              }`}
            >
              {dossier.noShowCount > 0 ? `${toPersianDigits(dossier.noShowCount)} بار` : 'خوش‌قول (۰)'}
            </div>
          </div>
        </div>

        {/* Service History Timeline at This Center */}
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink)]">
              <History className="h-4 w-4 text-[#E8457F]" />
              <span>تاریخچه مراجعات و خدمات قبلی این مشتری نزد شما</span>
            </div>
            {dossier.favoriteServices.length > 0 && (
              <span className="text-[11px] text-[#3B6FF0]">
                خدمت محبوب: {dossier.favoriteServices[0]}
              </span>
            )}
          </div>

          {dossier.history.length === 0 ? (
            <div className="rounded-lg bg-[var(--surface)] px-3 py-2.5 text-xs text-[var(--mut)]">
              این شخص تاکنون سابقه خدمت قبلی نزد شما نداشته است (اولین مراجعه — فرصت عالی برای وفادارسازی).
            </div>
          ) : (
            <>
              <div className="rounded-lg bg-[#E8457F]/5 border border-[#E8457F]/20 px-3 py-2 text-xs text-[var(--ink)]">
                این مراجعه‌کننده پیش‌تر <strong className="tabular-nums">{toPersianDigits(dossier.history.length)}</strong>{' '}
                نوبت نزد شما داشته و در تاریخ{' '}
                <strong>{getJalaaliDayLabel(latestPast.date)}</strong> از خدمت{' '}
                <strong>«{latestPast.serviceTitle}»</strong> استفاده کرده است.
              </div>
              <div className="space-y-2 max-h-44 overflow-y-auto">
                {dossier.history.map((item) => (
                  <div
                    key={item.bookingId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b border-[var(--line)] pb-2 text-xs last:border-b-0 last:pb-0"
                  >
                    <div className="space-y-0.5">
                      <div className="font-semibold text-[var(--ink)]">{item.serviceTitle}</div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--mut)] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {getJalaaliDayLabel(item.date)} ساعت {toPersianDigits(item.startTime)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{BOOKING_STATUS_LABEL[item.status]}</span>
                        {item.staffName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>متخصص: {item.staffName}</span>
                          </>
                        )}
                      </div>
                      {item.internalNote && (
                        <div className="text-[11px] text-[#D97706]">یادداشت داخلی قبلی: {item.internalNote}</div>
                      )}
                    </div>
                    <span className="font-bold text-[var(--ink)] tabular-nums shrink-0">
                      {formatToman(item.priceSnapshot)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          {dossier.activePackages.length > 0 && (
            <div className="border-t border-[var(--line)] pt-2 text-[11px] text-[#1F9D6B] space-y-1">
              {dossier.activePackages.map((pk) => (
                <div key={pk.id} className="flex justify-between">
                  <span>پکیج فعال: {pk.title}</span>
                  <span className="font-bold tabular-nums">
                    {toPersianDigits(pk.usedSessions)} از {toPersianDigits(pk.totalSessions)} جلسه مصرف‌شده
                  </span>
                </div>
              ))}
            </div>
          )}

          {dossier.crmNotes && (
            <div className="border-t border-[var(--line)] pt-2 text-[11px] text-[var(--mut)]">
              یادداشت پرونده مشتری (CRM): <span className="text-[var(--ink)]">{dossier.crmNotes}</span>
            </div>
          )}
        </div>

        {/* Active VIP Offers already waiting for this customer */}
        {dossier.activeVipOffers.length > 0 && (
          <div className="rounded-xl border border-[#1F9D6B]/30 bg-[#1F9D6B]/5 p-3 space-y-1.5 text-xs">
            <div className="font-bold text-[#1F9D6B] flex items-center gap-1.5">
              <Tag className="h-3.5 w-3.5" />
              <span>تخفیف‌های اختصاصی فعال برای این مشتری ({toPersianDigits(dossier.activeVipOffers.length)} مورد)</span>
            </div>
            {dossier.activeVipOffers.map((of) => (
              <div key={of.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink)]">
                <span>
                  <strong className="font-mono-tabular text-[#1F9D6B]">{of.code}</strong> —{' '}
                  {toPersianDigits(of.discountPct)}٪ روی «{of.serviceTitle}»
                </span>
                <span className="text-[var(--mut)] tabular-nums">انقضا: {getJalaaliDateFull(of.expiresAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Expandable VIP Discount & Loyalty Gift Sender */}
      {showVipForm && (
        <form
          onSubmit={handleSendVipOffer}
          className="rounded-2xl border border-[#E8457F]/35 bg-[#E8457F]/5 p-4 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#D6246E]">
              <Sparkles className="h-4 w-4" />
              <span>ارسال تخفیف اختصاصی سرویس و هدیه وفاداری</span>
            </div>
            {dossier.crmClientId && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={sendingCashback}
                  onClick={() => handleGiftWallet(50000)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#1F9D6B]/40 bg-[var(--card)] px-2.5 py-1 text-[11px] font-semibold text-[#1F9D6B] hover:bg-[#1F9D6B]/10"
                >
                  <Wallet className="h-3 w-3" />
                  <span>+۵۰ هزار هدیه کیف پول</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--card)] p-1 border border-[var(--line)]">
            <button
              type="button"
              onClick={() => setTargetScope('single')}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                targetScope === 'single' ? 'bg-[#E8457F] text-white' : 'text-[var(--mut)]'
              }`}
            >
              فقط برای {dossier.name}
            </button>
            <button
              type="button"
              onClick={() => setTargetScope('club_all')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-semibold transition-colors ${
                targetScope === 'club_all' ? 'bg-[#9C42B8] text-white' : 'text-[var(--mut)]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>کل باشگاه مشتریان من</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[var(--ink)] mb-1">خدمت مشمول تخفیف</label>
              <select
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--ink)]"
              >
                <option value="any">همه خدمات مرکز (آزاد)</option>
                {services.map((srv) => (
                  <option key={srv.id} value={srv.id}>
                    {srv.title} ({formatToman(srv.priceMin)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--ink)] mb-1">درصد تخفیف</label>
              <select
                value={discountPct}
                onChange={(e) => setDiscountPct(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--ink)] tabular-nums"
              >
                {[10, 15, 20, 25, 30, 40].map((pct) => (
                  <option key={pct} value={pct}>
                    {toPersianDigits(pct)}٪ تخفیف
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-medium text-[var(--ink)] mb-1">پیام قدردانی و دعوت مجدد</label>
              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--ink)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--ink)] mb-1">مهلت اعتبار</label>
              <select
                value={validDays}
                onChange={(e) => setValidDays(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--ink)] tabular-nums"
              >
                <option value={14}>۱۴ روز</option>
                <option value={30}>۳۰ روز</option>
                <option value={60}>۶۰ روز</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {lastCreatedOffer ? (
              <span className="text-xs font-semibold text-[#1F9D6B] tabular-nums">
                کد صادرشده: <strong className="font-mono-tabular">{lastCreatedOffer.code}</strong> (در باشگاه مشتری ثبت شد)
              </span>
            ) : (
              <span className="text-[11px] text-[var(--mut)]">
                کد تخفیف بلافاصله در حساب و اعلان مشتری نمایش داده می‌شود.
              </span>
            )}
            <button
              type="submit"
              disabled={sendingOffer}
              className="rounded-xl brand-gradient px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {sendingOffer
                ? 'در حال ارسال...'
                : targetScope === 'club_all'
                ? 'ارسال به کل باشگاه مشتریان'
                : 'ارسال تخفیف اختصاصی'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
