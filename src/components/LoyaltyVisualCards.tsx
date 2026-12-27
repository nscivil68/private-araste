import React from 'react';
import { Award, Check, Copy, Gift, Sparkles } from 'lucide-react';
import { formatToman, getJalaaliNumericDate, toPersianDigits } from '../shared/fa';
import { JALALI_MONTHS, jalaliMonthLength } from '../shared/jalali';
import {
  GIFT_CARD_THEMES,
  GIFT_OCCASION_LABELS,
  STAMP_CARD_THEMES,
  formatStampRewardText,
} from '../shared/loyalty';
import type {
  DigitalGiftCard,
  GiftCardOccasion,
  GiftCardTheme,
  StampCardConfig,
} from '../shared/types';

interface StampCardVisualProps {
  providerName: string;
  config: StampCardConfig;
  currentStamps: number;
  completedCardsCount?: number;
  activeRewardCode?: string;
  compact?: boolean;
  onCopyCode?: (code: string) => void;
  className?: string;
}

export function StampCardVisual({
  providerName,
  config,
  currentStamps,
  completedCardsCount = 0,
  activeRewardCode,
  compact = false,
  onCopyCode,
  className = '',
}: StampCardVisualProps) {
  const theme = STAMP_CARD_THEMES[config.theme || 'teal'] || STAMP_CARD_THEMES.teal;
  const target = Math.max(3, Math.min(12, config.targetStamps || 5));
  const filled = Math.max(0, Math.min(target, currentStamps));
  const remaining = Math.max(0, target - filled);
  const rewardText = formatStampRewardText(config);
  const slots = Array.from({ length: target }, (_, i) => i);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border ${theme.shellClass} ${
        compact ? 'p-4' : 'p-5'
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className={`text-[11px] font-semibold truncate ${theme.mutedClass}`}>
            {providerName}
          </div>
          <h4 className={`${compact ? 'text-sm' : 'text-base'} font-extrabold mt-0.5 truncate ${theme.textClass}`}>
            {config.title || 'کارت وفاداری مراجعات'}
          </h4>
        </div>
        <div className="text-left shrink-0 tabular-nums">
          <div className={`${compact ? 'text-base' : 'text-lg'} font-black leading-none ${theme.accentTextClass}`}>
            {toPersianDigits(filled)}/{toPersianDigits(target)}
          </div>
          <div className={`text-[10px] mt-1 ${theme.mutedClass}`}>مهر ثبت‌شده</div>
        </div>
      </div>

      <div
        className={`mt-4 grid gap-2 ${
          target <= 5
            ? 'grid-cols-5'
            : target === 6
              ? 'grid-cols-6'
              : target <= 8
                ? 'grid-cols-4 sm:grid-cols-8'
                : 'grid-cols-5 sm:grid-cols-6'
        }`}
      >
        {slots.map((idx) => {
          const isFilled = idx < filled;
          const isRewardSlot = idx === target - 1;
          return (
            <div
              key={idx}
              aria-label={isFilled ? `مهر ${toPersianDigits(idx + 1)} ثبت شده` : `جای مهر ${toPersianDigits(idx + 1)}`}
              className={`flex items-center justify-center rounded-xl border transition-colors tabular-nums ${
                compact ? 'h-9 text-xs' : 'h-11 text-xs'
              } ${isFilled ? `${theme.filledSlotClass} font-black` : `${theme.emptySlotClass} font-semibold`}`}
            >
              {isFilled ? (
                <Check className="h-4 w-4 stroke-[3]" />
              ) : isRewardSlot ? (
                <Gift className="h-4 w-4" />
              ) : (
                toPersianDigits(idx + 1)
              )}
            </div>
          );
        })}
      </div>

      <div className={`mt-4 pt-3 border-t ${theme.dividerClass} flex flex-wrap items-center justify-between gap-2 text-xs`}>
        <div className={`flex items-center gap-1.5 min-w-0 ${theme.textClass}`}>
          <Award className={`h-4 w-4 shrink-0 ${theme.accentTextClass}`} />
          <span className="font-bold truncate">جایزه: {rewardText}</span>
        </div>
        <div className={`text-[11px] tabular-nums ${theme.mutedClass}`}>
          {activeRewardCode
            ? 'کد جایزه آماده استفاده است'
            : `${toPersianDigits(remaining)} مراجعه تا جایزه بعدی`}
          {completedCardsCount > 0 ? ` · ${toPersianDigits(completedCardsCount)} بار تکمیل` : ''}
        </div>
      </div>

      {activeRewardCode && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-black/25 border border-white/20 px-3 py-2 text-xs text-white">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className={`h-3.5 w-3.5 shrink-0 ${theme.accentTextClass}`} />
            <span className="truncate font-semibold">کد فعال جایزه:</span>
            <span dir="ltr" className="font-mono font-bold tracking-wider">
              {activeRewardCode}
            </span>
          </div>
          {onCopyCode && (
            <button
              type="button"
              onClick={() => onCopyCode(activeRewardCode)}
              className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="h-3 w-3" />
              کپی
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface GiftCardVisualProps {
  code?: string;
  amount: number;
  remainingAmount?: number;
  providerName: string;
  recipientName: string;
  senderName: string;
  occasion: GiftCardOccasion;
  message: string;
  theme: GiftCardTheme;
  expiresAt?: string;
  status?: DigitalGiftCard['status'];
  paymentMode?: DigitalGiftCard['paymentMode'];
  onCopyCode?: (code: string) => void;
  className?: string;
}

export function GiftCardVisual({
  code,
  amount,
  remainingAmount,
  providerName,
  recipientName,
  senderName,
  occasion,
  message,
  theme,
  expiresAt,
  status,
  paymentMode,
  onCopyCode,
  className = '',
}: GiftCardVisualProps) {
  const style = GIFT_CARD_THEMES[theme] || GIFT_CARD_THEMES.obsidian_gold;
  const shownBalance = remainingAmount !== undefined ? remainingAmount : amount;
  const isPartiallyUsed = remainingAmount !== undefined && remainingAmount > 0 && remainingAmount < amount;
  const isRedeemed = status === 'redeemed' || (remainingAmount !== undefined && remainingAmount <= 0);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border p-5 flex flex-col justify-between min-h-[210px] ${style.bgClass} ${style.borderClass} ${
        isRedeemed ? 'opacity-75' : ''
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className={`flex items-center gap-1.5 text-[11px] font-semibold ${style.mutedClass}`}>
            <Gift className={`h-3.5 w-3.5 shrink-0 ${style.accentClass}`} />
            <span>کارت هدیه دیجیتال · {GIFT_OCCASION_LABELS[occasion] || 'هدیه'}</span>
          </div>
          <div className={`text-sm font-extrabold mt-1 truncate ${style.textClass}`}>
            {providerName || 'تمامی مراکز آراسته'}
          </div>
        </div>
        <div className="text-left shrink-0 tabular-nums">
          <div className={`text-lg font-black leading-tight ${style.accentClass}`}>
            {formatToman(shownBalance)}
          </div>
          {isPartiallyUsed && (
            <div className={`text-[10px] mt-0.5 ${style.mutedClass}`}>
              باقیمانده از {formatToman(amount)}
            </div>
          )}
          {isRedeemed && (
            <div className={`text-[10px] mt-0.5 font-bold ${style.mutedClass}`}>مصرف‌شده</div>
          )}
        </div>
      </div>

      <div className="my-4">
        <div className={`text-xs font-bold ${style.textClass}`}>
          تقدیم به: {recipientName || 'نام گیرنده'}
        </div>
        {message && (
          <p className={`text-xs mt-1 leading-relaxed line-clamp-2 ${style.mutedClass}`}>
            «{message}»
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-current/10">
        <div className={`text-[11px] ${style.mutedClass}`}>
          از طرف: <span className={`font-bold ${style.textClass}`}>{senderName || 'شما'}</span>
          {expiresAt && (
            <span className="tabular-nums"> · اعتبار تا {getJalaaliNumericDate(expiresAt.slice(0, 10))}</span>
          )}
          {paymentMode === 'sandbox_demo' && <span> · صدور نمایشی</span>}
        </div>

        {code ? (
          <div className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs ${style.codeBgClass}`}>
            <span dir="ltr" className="font-mono font-bold tracking-wider">
              {code}
            </span>
            {onCopyCode && (
              <button
                type="button"
                onClick={() => onCopyCode(code)}
                className="opacity-80 hover:opacity-100 cursor-pointer"
                aria-label="کپی کد کارت هدیه"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : (
          <span className={`text-[11px] font-mono opacity-75 ${style.mutedClass}`} dir="ltr">
            GIFT-XXXX-XXXX
          </span>
        )}
      </div>
    </div>
  );
}

interface JalaliBirthdayFieldsProps {
  month: number | '';
  day: number | '';
  year?: number | '';
  showYear?: boolean;
  onChange: (next: { month: number | ''; day: number | ''; year: number | '' }) => void;
  compact?: boolean;
  idPrefix?: string;
}

export function JalaliBirthdayFields({
  month,
  day,
  year = '',
  showYear = true,
  onChange,
  compact = false,
  idPrefix = 'bday',
}: JalaliBirthdayFieldsProps) {
  const numericYear = typeof year === 'number' && year >= 1280 ? year : 1375;
  const maxDays =
    typeof month === 'number' && month >= 1 && month <= 12
      ? jalaliMonthLength(numericYear, month)
      : 31;

  const fieldCls = `w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)] tabular-nums ${
    compact ? 'h-9 px-2.5 text-xs' : 'h-10 px-3 text-xs'
  }`;

  const handleMonth = (val: string) => {
    const m = val ? Number(val) : '';
    let nextDay = day;
    if (typeof m === 'number' && typeof nextDay === 'number') {
      const limit = jalaliMonthLength(numericYear, m);
      if (nextDay > limit) nextDay = limit;
    }
    onChange({ month: m, day: nextDay, year });
  };

  const handleDay = (val: string) => {
    onChange({ month, day: val ? Number(val) : '', year });
  };

  const handleYear = (val: string) => {
    const cleaned = val.replace(/\D/g, '').slice(0, 4);
    const y = cleaned ? Number(cleaned) : '';
    let nextDay = day;
    if (typeof y === 'number' && y >= 1280 && typeof month === 'number' && typeof nextDay === 'number') {
      const limit = jalaliMonthLength(y, month);
      if (nextDay > limit) nextDay = limit;
    }
    onChange({ month, day: nextDay, year: y });
  };

  return (
    <div className={`grid gap-2 ${showYear ? 'grid-cols-3' : 'grid-cols-2'}`}>
      <select
        id={`${idPrefix}-day`}
        value={day}
        onChange={(e) => handleDay(e.target.value)}
        aria-label="روز تولد"
        className={fieldCls}
      >
        <option value="">روز</option>
        {Array.from({ length: maxDays }, (_, i) => i + 1).map((d) => (
          <option key={d} value={d}>
            {toPersianDigits(d)}
          </option>
        ))}
      </select>

      <select
        id={`${idPrefix}-month`}
        value={month}
        onChange={(e) => handleMonth(e.target.value)}
        aria-label="ماه تولد"
        className={fieldCls}
      >
        <option value="">ماه</option>
        {JALALI_MONTHS.map((label, idx) => (
          <option key={label} value={idx + 1}>
            {label}
          </option>
        ))}
      </select>

      {showYear && (
        <input
          id={`${idPrefix}-year`}
          type="text"
          inputMode="numeric"
          dir="ltr"
          placeholder="سال (اختیاری)"
          value={year === '' ? '' : String(year)}
          onChange={(e) => handleYear(e.target.value)}
          aria-label="سال تولد شمسی (اختیاری)"
          className={`${fieldCls} text-center`}
        />
      )}
    </div>
  );
}
