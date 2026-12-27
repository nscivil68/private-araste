import {
  JALALI_MONTHS,
  getTehranTodayJalali,
  jalaliMonthLength,
  jalaliToYmd,
  toFaDigits,
} from './jalali';
import type {
  GiftCardOccasion,
  GiftCardTheme,
  LoyaltyTier,
  ProviderBirthdaySettings,
  StampCardConfig,
  StampCardTheme,
  WaitlistTimeWindow,
} from './types';

export const DEFAULT_BIRTHDAY_SETTINGS: ProviderBirthdaySettings = {
  remindDaysBefore: 7,
  autoSendGift: false,
  defaultDiscountPct: 20,
  defaultGiftCashback: 0,
  validDays: 14,
  messageTemplate:
    'تولدت مبارک {name} عزیز! به مناسبت روز تولد شما، این هدیه اختصاصی از طرف {salon} برایتان فعال شد.',
};

export const DEFAULT_STAMP_CARD_CONFIG: StampCardConfig = {
  enabled: false,
  title: 'کارت وفاداری مراجعات',
  targetStamps: 5,
  rewardType: 'percent',
  rewardValue: 30,
  rewardLabel: '۳۰٪ تخفیف روی نوبت بعدی',
  rewardValidDays: 45,
  theme: 'teal',
};

export const GIFT_OCCASION_LABELS: Record<GiftCardOccasion, string> = {
  birthday: 'تولد',
  anniversary: 'سالگرد و مناسبت خاص',
  thanks: 'سپاسگزاری',
  celebration: 'جشن و تبریک',
  custom: 'هدیه آزاد',
};

export const WAITLIST_WINDOW_LABELS: Record<WaitlistTimeWindow, string> = {
  any: 'هر ساعتی آزاد شود',
  morning: 'صبح (۰۹ تا ۱۳)',
  afternoon: 'ظهر (۱۳ تا ۱۷)',
  evening: 'عصر (۱۷ تا ۲۱)',
};

export interface GiftCardThemeStyle {
  id: GiftCardTheme;
  label: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
  mutedClass: string;
  accentClass: string;
  codeBgClass: string;
}

export const GIFT_CARD_THEMES: Record<GiftCardTheme, GiftCardThemeStyle> = {
  obsidian_gold: {
    id: 'obsidian_gold',
    label: 'مشکی و طلایی',
    bgClass: 'bg-gradient-to-br from-[#14171C] via-[#1E222B] to-[#0D1014]',
    borderClass: 'border-[#C9A65B]/45',
    textClass: 'text-[#FAF6EE]',
    mutedClass: 'text-[#D6C7A3]',
    accentClass: 'text-[#E3C278]',
    codeBgClass: 'bg-white/10 border-[#E3C278]/35 text-[#FAF6EE]',
  },
  emerald_silk: {
    id: 'emerald_silk',
    label: 'زمردی کلاسیک',
    bgClass: 'bg-gradient-to-br from-[#0B3527] via-[#12513C] to-[#0A2B20]',
    borderClass: 'border-[#6EE7B7]/35',
    textClass: 'text-white',
    mutedClass: 'text-[#BFEAD8]',
    accentClass: 'text-[#6EE7B7]',
    codeBgClass: 'bg-black/20 border-white/25 text-white',
  },
  teal_atelier: {
    id: 'teal_atelier',
    label: 'سبزآبی آتلیه',
    bgClass: 'bg-gradient-to-br from-[#082E30] via-[#0F4D4F] to-[#0A3436]',
    borderClass: 'border-[#5EEAD4]/35',
    textClass: 'text-white',
    mutedClass: 'text-[#BCECE6]',
    accentClass: 'text-[#5EEAD4]',
    codeBgClass: 'bg-black/20 border-white/25 text-white',
  },
  rose_velvet: {
    id: 'rose_velvet',
    label: 'عنابی مخملی',
    bgClass: 'bg-gradient-to-br from-[#4A1727] via-[#682138] to-[#36101C]',
    borderClass: 'border-[#F3B6C8]/35',
    textClass: 'text-[#FFF7F9]',
    mutedClass: 'text-[#F0C6D3]',
    accentClass: 'text-[#F8C8D7]',
    codeBgClass: 'bg-black/20 border-white/25 text-white',
  },
  pearl_sage: {
    id: 'pearl_sage',
    label: 'مرواریدی روشن',
    bgClass: 'bg-gradient-to-br from-[#F5F7F5] via-[#EBF0EC] to-[#E2E9E4]',
    borderClass: 'border-[#1E3A2F]/20',
    textClass: 'text-[#15251E]',
    mutedClass: 'text-[#4A6156]',
    accentClass: 'text-[#166534]',
    codeBgClass: 'bg-white/85 border-[#15251E]/15 text-[#15251E]',
  },
};

export interface StampCardThemeStyle {
  id: StampCardTheme;
  label: string;
  shellClass: string;
  textClass: string;
  mutedClass: string;
  accentTextClass: string;
  filledSlotClass: string;
  emptySlotClass: string;
  dividerClass: string;
}

export const STAMP_CARD_THEMES: Record<StampCardTheme, StampCardThemeStyle> = {
  teal: {
    id: 'teal',
    label: 'سبزآبی',
    shellClass: 'bg-gradient-to-br from-[#082E30] via-[#0E4A4B] to-[#0B393B] border-[#5EEAD4]/25',
    textClass: 'text-white',
    mutedClass: 'text-[#C2ECE7]',
    accentTextClass: 'text-[#5EEAD4]',
    filledSlotClass: 'bg-[#5EEAD4] text-[#062426] border-[#5EEAD4]',
    emptySlotClass: 'bg-white/8 text-white/55 border-white/25 border-dashed',
    dividerClass: 'border-white/15',
  },
  emerald: {
    id: 'emerald',
    label: 'زمردی',
    shellClass: 'bg-gradient-to-br from-[#0B3626] via-[#135A40] to-[#0C3F2C] border-[#6EE7B7]/25',
    textClass: 'text-white',
    mutedClass: 'text-[#C4ECDC]',
    accentTextClass: 'text-[#6EE7B7]',
    filledSlotClass: 'bg-[#6EE7B7] text-[#07261B] border-[#6EE7B7]',
    emptySlotClass: 'bg-white/8 text-white/55 border-white/25 border-dashed',
    dividerClass: 'border-white/15',
  },
  obsidian: {
    id: 'obsidian',
    label: 'ذغالی طلایی',
    shellClass: 'bg-gradient-to-br from-[#15181E] via-[#20252E] to-[#111419] border-[#D8B467]/35',
    textClass: 'text-[#FAF6EE]',
    mutedClass: 'text-[#D2C5A8]',
    accentTextClass: 'text-[#E6C57B]',
    filledSlotClass: 'bg-[#E6C57B] text-[#17130B] border-[#E6C57B]',
    emptySlotClass: 'bg-white/8 text-white/50 border-[#E6C57B]/30 border-dashed',
    dividerClass: 'border-white/15',
  },
  amber: {
    id: 'amber',
    label: 'کهربایی گرم',
    shellClass: 'bg-gradient-to-br from-[#45230A] via-[#663610] to-[#3B1D08] border-[#FCD34D]/30',
    textClass: 'text-[#FFFBEB]',
    mutedClass: 'text-[#F6DCAC]',
    accentTextClass: 'text-[#FCD34D]',
    filledSlotClass: 'bg-[#FCD34D] text-[#2F1604] border-[#FCD34D]',
    emptySlotClass: 'bg-white/8 text-white/50 border-[#FCD34D]/30 border-dashed',
    dividerClass: 'border-white/15',
  },
  rose: {
    id: 'rose',
    label: 'رز تیره',
    shellClass: 'bg-gradient-to-br from-[#4A1828] via-[#6B233A] to-[#39121F] border-[#F5B8CB]/30',
    textClass: 'text-[#FFF7FA]',
    mutedClass: 'text-[#F0C8D5]',
    accentTextClass: 'text-[#F9C6D6]',
    filledSlotClass: 'bg-[#F9C6D6] text-[#3B0F1E] border-[#F9C6D6]',
    emptySlotClass: 'bg-white/8 text-white/50 border-[#F9C6D6]/30 border-dashed',
    dividerClass: 'border-white/15',
  },
};

export interface AftercarePreset {
  id: string;
  label: string;
  title: string;
  durationLabel: string;
  dos: string[];
  donts: string[];
  nextVisitDays: number;
  formulaPlaceholder: string;
}

export const AFTERCARE_PRESETS: AftercarePreset[] = [
  {
    id: 'facial',
    label: 'فیشال و پاکسازی',
    title: 'مراقبت‌های بعد از پاکسازی و فیشال پوست',
    durationLabel: 'تا ۷۲ ساعت آینده',
    dos: [
      'استفاده منظم از ضدآفتاب فاقد چربی با SPF 50 هنگام خروج از منزل',
      'نوشیدن آب کافی و استفاده از آبرسان ملایم و بدون عطر',
      'تعویض روبالشی با روبالشی تمیز در شب اول',
    ],
    donts: [
      'عدم آرایش سنگین تا ۲۴ ساعت پس از فیشال',
      'پرهیز از لایه‌بردار، رتینول، اسکراب و اسیدهای پوستی تا ۴ روز',
      'عدم رفتن به سونا، استخر و حمام خیلی داغ تا ۴۸ ساعت',
    ],
    nextVisitDays: 28,
    formulaPlaceholder: 'مثلاً: پوست مختلط دهیدراته · ماسک آلژینات تسکین‌دهنده + سرم هیالورونیک',
  },
  {
    id: 'laser',
    label: 'لیزر موهای زائد',
    title: 'مراقبت‌های بعد از جلسه لیزر موهای زائد',
    durationLabel: 'تا ۷ روز آینده',
    dos: [
      'استفاده از ژل آلوئه‌ورا یا کرم ترمیم‌کننده زینک در صورت قرمزی خفیف',
      'پوشیدن لباس نخی و آزاد روی نواحی تحت درمان در ۲۴ ساعت اول',
      'تمدید ضدآفتاب روی نواحی باز (صورت، دست‌ها و گردن)',
    ],
    donts: [
      'عدم استحمام با آب داغ و پرهیز از لیف کشیدن تا ۴۸ ساعت',
      'عدم استفاده از بند، موم، اپیلیدی یا موچین بین جلسات (فقط شیو)',
      'پرهیز از آفتاب گرفتن و سولاریوم تا ۲ هفته',
    ],
    nextVisitDays: 35,
    formulaPlaceholder: 'مثلاً: الکساندرایت · انرژی ۱۴ ژول · پالس ۳ میلی‌ثانیه · کولینگ متوسط',
  },
  {
    id: 'nails',
    label: 'کاشت و ترمیم ناخن',
    title: 'مراقبت‌های بعد از کاشت و لمینت ناخن',
    durationLabel: 'تا زمان ترمیم بعدی',
    dos: [
      'استفاده روزانه از روغن کوتیکول برای حفظ رطوبت اطراف ناخن',
      'پوشیدن دستکش هنگام شست‌وشو و کار با مواد شوینده',
      'مراجعه به‌موقع جهت ترمیم برای جلوگیری از هواگرفتگی',
    ],
    donts: [
      'عدم استفاده از ناخن برای باز کردن درِ قوطی یا کندن برچسب',
      'عدم کندن یا سوهان‌کشی غیراصولی لاک‌ژل در منزل',
      'پرهیز از تماس طولانی با آب بسیار داغ در ۲۴ ساعت اول',
    ],
    nextVisitDays: 21,
    formulaPlaceholder: 'مثلاً: بیلدرژل شیری · فرم بادامی کوتاه · لاک‌ژل Nude 14',
  },
  {
    id: 'hair_color',
    label: 'رنگ و دکلره مو',
    title: 'مراقبت‌های بعد از رنگ، لایت و دکلره مو',
    durationLabel: 'تا ۱۴ روز آینده',
    dos: [
      'شست‌وشوی مو با آب ولرم و شامپوی بدون سولفات مخصوص موهای رنگ‌شده',
      'استفاده از ماسک موی آبرسان در ساقه مو (دور از ریشه) پس از حمام',
      'اعمال سرم محافظ حرارت پیش از سشوار یا اتو مو',
    ],
    donts: [
      'عدم شست‌وشوی مو تا ۴۸ ساعت پس از رنگ برای تثبیت پیگمنت',
      'پرهیز از کلر استخر و آب بسیار داغ در هفته اول',
      'عدم شانه زدن خشن زمانی که مو کاملاً خیس است',
    ],
    nextVisitDays: 30,
    formulaPlaceholder: 'مثلاً: پایه ۸ · رنگساژ ۷.۱ دودی + ۸.۲ بژ · اکسیدان ۶٪',
  },
  {
    id: 'keratin',
    label: 'کراتین و احیا',
    title: 'مراقبت‌های بعد از کراتین و پروتئین‌تراپی',
    durationLabel: 'تا ۱ ماه آینده',
    dos: [
      'خشک کردن کامل مو با باد ملایم سشوار پس از هر استحمام',
      'استفاده منحصراً از شامپو و ماسک فری‌سولفات و بدون کلرید سدیم',
      'باز گذاشتن مو یا استفاده از کش ساتن آزاد هنگام خواب',
    ],
    donts: [
      'پرهیز از خیس شدن مو و تعریق شدید تا ۷۲ ساعت اول (در صورت نیاز)',
      'عدم استفاده از کلیپس سفت، بافت محکم یا گیره تا ۴۸ ساعت',
      'عدم استفاده از رنگ و دکلره تا حداقل ۱۴ روز پس از احیا',
    ],
    nextVisitDays: 90,
    formulaPlaceholder: 'مثلاً: پروتئین سرد برزیلی · دمای اتو ۲۰۰ درجه · موی متوسط',
  },
  {
    id: 'brows_lashes',
    label: 'میکرو و مژه',
    title: 'مراقبت‌های بعد از میکروبلیدینگ / اکستنشن مژه',
    durationLabel: 'تا ۱۰ روز آینده',
    dos: [
      'تمیز و خشک نگه داشتن ناحیه کارشده طبق زمان‌بندی اعلام‌شده',
      'شانه زدن ملایم با براش تمیز (برای مژه) از روز دوم به بعد',
      'استفاده از پماد توصیه‌شده به مقدار بسیار نازک (برای میکرو)',
    ],
    donts: [
      'عدم تماس مستقیم آب، بخار سونا و شوینده‌های روغنی تا ۴۸ تا ۷۲ ساعت',
      'پرهیز از خاراندن، مالش چشم و کندن پوسته‌های ریز در دوره ترمیم',
      'عدم خوابیدن روی صورت در شب‌های اول',
    ],
    nextVisitDays: 21,
    formulaPlaceholder: 'مثلاً: مژه والیوم سبک · فر C · سایز ۸ تا ۱۱ · مدل گربه‌ای ملایم',
  },
];

export function isValidJalaliMonthDay(month: number, day: number, year?: number): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  if (year !== undefined) {
    if (!Number.isInteger(year) || year < 1280 || year > 1420) return false;
    return day <= jalaliMonthLength(year, month);
  }
  const maxDay = month <= 6 ? 31 : 30;
  return day <= maxDay;
}

export function formatJalaliBirthday(month?: number, day?: number, year?: number): string {
  if (!month || !day || month < 1 || month > 12 || day < 1 || day > 31) return '';
  const monthName = JALALI_MONTHS[month - 1];
  if (year && year >= 1280) {
    return `${toFaDigits(day)} ${monthName} ${toFaDigits(year)}`;
  }
  return `${toFaDigits(day)} ${monthName}`;
}

function diffYmdDays(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split('-').map(Number);
  const [ty, tm, td] = toYmd.split('-').map(Number);
  const a = Date.UTC(fy, fm - 1, fd, 12, 0, 0);
  const b = Date.UTC(ty, tm - 1, td, 12, 0, 0);
  return Math.round((b - a) / 86_400_000);
}

export function getNextJalaliBirthdayInfo(
  birthMonth: number,
  birthDay: number,
  todayOverride?: { jy: number; ymd: string }
): {
  daysUntil: number;
  targetJalaliYear: number;
  nextBirthdayYmd: string;
  label: string;
} {
  const today = todayOverride || getTehranTodayJalali();
  const buildForYear = (jy: number) => {
    const safeDay = Math.min(birthDay, jalaliMonthLength(jy, birthMonth));
    return jalaliToYmd(jy, birthMonth, safeDay);
  };
  let targetYear = today.jy;
  let candidateYmd = buildForYear(targetYear);
  if (candidateYmd < today.ymd) {
    targetYear += 1;
    candidateYmd = buildForYear(targetYear);
  }
  const daysUntil = Math.max(0, diffYmdDays(today.ymd, candidateYmd));
  return {
    daysUntil,
    targetJalaliYear: targetYear,
    nextBirthdayYmd: candidateYmd,
    label: formatJalaliBirthday(birthMonth, birthDay),
  };
}

export function suggestRepeatIntervalDays(serviceTitle: string, serviceTypeId?: number): number {
  const t = (serviceTitle || '').toLowerCase();
  if (/ناخن|مانیکور|لمینت|ژلیش|کاشت/.test(t) || serviceTypeId === 4) return 21;
  if (/مژه|لیفت|ابرو|اصلاح صورت/.test(t)) return 21;
  if (/ریش|فید|پیرایش|اصلاح سر/.test(t) || serviceTypeId === 3) return 14;
  if (/کراتین|پروتئین|بوتاکس مو/.test(t)) return 90;
  if (/لیزر|الکساندرایت/.test(t) || serviceTypeId === 5) return 35;
  if (/مزوتراپی|تزریق|فیلر|بوتاکس/.test(t) || serviceTypeId === 6) return 45;
  if (/ماساژ|فیزیوتراپی/.test(t) || serviceTypeId === 7) return 14;
  if (/فیشال|پاکسازی|هیدروفیشال|پوست/.test(t) || serviceTypeId === 1) return 28;
  if (/رنگ|لایت|دکلره|مو/.test(t) || serviceTypeId === 2) return 30;
  return 30;
}

export function formatStampRewardText(cfg: Pick<StampCardConfig, 'rewardType' | 'rewardValue' | 'rewardLabel'>): string {
  if (cfg.rewardLabel && cfg.rewardLabel.trim()) return cfg.rewardLabel.trim();
  if (cfg.rewardType === 'free_service') return 'یک نوبت رایگان';
  if (cfg.rewardType === 'fixed') return `${toFaDigits(cfg.rewardValue.toLocaleString('en-US'))} تومان تخفیف`;
  return `${toFaDigits(cfg.rewardValue)}٪ تخفیف`;
}

export function calculateWaitlistPriority(
  tier: LoyaltyTier,
  points: number,
  completedVisitsAtProvider: number
): number {
  const tierWeight: Record<LoyaltyTier, number> = {
    diamond: 400,
    gold: 300,
    silver: 200,
    bronze: 100,
  };
  return (
    (tierWeight[tier] || 100) +
    Math.min(20, Math.max(0, completedVisitsAtProvider)) * 25 +
    Math.min(100, Math.floor(Math.max(0, points) / 50))
  );
}

export function matchesWaitlistWindow(timeWindow: WaitlistTimeWindow, hhmm: string): boolean {
  if (timeWindow === 'any') return true;
  const hour = Number((hhmm || '12:00').split(':')[0]);
  if (!Number.isFinite(hour)) return true;
  if (timeWindow === 'morning') return hour < 13;
  if (timeWindow === 'afternoon') return hour >= 13 && hour < 17;
  if (timeWindow === 'evening') return hour >= 17;
  return true;
}

export function ymdDaysDiff(fromYmd: string, toYmd: string): number {
  return diffYmdDays(fromYmd, toYmd);
}
