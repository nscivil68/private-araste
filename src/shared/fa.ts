import {
  formatJalaliLongDay,
  formatJalaliShortDay,
  formatJalaliSlash,
  formatTehranDateTime,
  toEnDigits,
  toFaDigits,
} from './jalali';
import type { Audience, BookingStatus, RiskTier, VerificationStatus } from './types';

export function toPersianDigits(input: string | number): string {
  return toFaDigits(input);
}

export function toEnglishDigits(input: string): string {
  return toEnDigits(input);
}

export function formatToman(amount: number): string {
  return `${toFaDigits(amount.toLocaleString('en-US'))} تومان`;
}

export function formatDistanceLabel(meters?: number): string {
  if (meters === undefined) return '';
  if (meters < 1000) return `${toFaDigits(Math.round(meters))} متر`;
  return `${toFaDigits((meters / 1000).toFixed(1))} کیلومتر`;
}

export function formatTimeLabel(hhmm: string): string {
  return toFaDigits(hhmm);
}

export const WEEKDAYS_FA = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];

export function getJalaaliDayLabel(isoDate: string): string {
  return formatJalaliShortDay(isoDate);
}

export function getJalaaliDayLongLabel(isoDate: string): string {
  return formatJalaliLongDay(isoDate);
}

export function getJalaaliNumericDate(isoDate: string): string {
  return formatJalaliSlash(isoDate, true);
}

export function getJalaaliDateFull(isoString: string): string {
  return formatTehranDateTime(isoString);
}

export const AUDIENCE_LABEL: Record<Audience, string> = {
  women: 'بانوان',
  men: 'آقایان',
  both: 'بانوان و آقایان',
};

export const RISK_TIER_LABEL: Record<RiskTier, string> = {
  1: 'سطح ۱ · غیرپزشکی',
  2: 'سطح ۲ · پیراپزشکی',
  3: 'سطح ۳ · پزشکی و کلینیکی',
};

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  pending: 'در انتظار تأیید',
  confirmed: 'تأیید شده',
  rejected: 'رد شده',
  cancelled: 'لغو شده',
  expired: 'منقضی شده',
  completed: 'انجام شده',
  no_show: 'عدم حضور',
};

export const VERIFICATION_STATUS_LABEL: Record<VerificationStatus, string> = {
  draft: 'پیش‌نویس',
  submitted: 'در صف بررسی',
  approved: 'تأیید شده',
  rejected: 'نیازمند اصلاح',
  suspended: 'تعلیق شده',
};

export const DOC_TYPE_LABEL: Record<string, string> = {
  national_card: 'کارت ملی',
  selfie: 'تصویر سلفی احراز',
  license: 'پروانه کسب / جواز صنفی',
  medical_council_card: 'کارت نظام پزشکی',
  business_permit: 'مجوز مرکز / کلینیک',
  degree: 'مدرک تخصصی معتبر',
};

export const COPY = {
  brandName: 'آراسته',
  brandTagline: 'رزرو هوشمند زیبایی، کلینیک‌های سلامت و فروشگاه مراقبتی',
  promoNotice: '۶ ماه اول عضویت متخصصان و فروشگاه‌ها بدون هزینه اشتراک فعال است',
  attributionNote: 'روش محاسبه: انتساب آخرین کلیک در بازه ۷ روزه. شاخص ROAS برآوردی است.',
};

export const NOTIFICATION_REACTIONS = [
  { key: 'heart', emoji: '❤️', label: 'ممنون' },
  { key: 'thumbs_up', emoji: '👍', label: 'عالیه' },
  { key: 'sparkles', emoji: '😍', label: 'ذوق‌زده' },
  { key: 'fire', emoji: '🔥', label: 'فوق‌العاده' },
  { key: 'smile', emoji: '😊', label: 'سپاس' },
] as const;

export const NOTIFICATION_REACTION_META: Record<string, { emoji: string; label: string }> = {
  heart: { emoji: '❤️', label: 'ممنون' },
  thumbs_up: { emoji: '👍', label: 'عالیه' },
  sparkles: { emoji: '😍', label: 'ذوق‌زده' },
  fire: { emoji: '🔥', label: 'فوق‌العاده' },
  smile: { emoji: '😊', label: 'سپاس' },
};
