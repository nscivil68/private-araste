export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

export const PERSIAN_WEEKDAYS = [
  'شنبه',
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
] as const;

export const PERSIAN_WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const;

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toFaDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function toEnDigits(input: string): string {
  return String(input)
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

function div(a: number, b: number): number {
  return Math.trunc(a / b);
}

function mod(a: number, b: number): number {
  return a - div(a, b) * b;
}

const JALALI_BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097,
  2192, 2262, 2324, 2394, 2456, 3178,
];

function jalCal(jy: number): { leap: number; gy: number; march: number } {
  const bl = JALALI_BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  let jm = 0;
  let jump = 0;

  for (let i = 1; i < bl; i += 1) {
    jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ += div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ += div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn: number): { gy: number; gm: number; gd: number } {
  let j = 4 * jdn + 139361631;
  j += div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn: number): { jy: number; jm: number; jd: number } {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;

  if (k >= 0) {
    if (k <= 185) {
      const jm = 1 + div(k, 31);
      const jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }

  const jm = 7 + div(k, 30);
  const jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

export function gregorianToJalali(gy: number, gm: number, gd: number): { jy: number; jm: number; jd: number } {
  return d2j(g2d(gy, gm, gd));
}

export function jalaliToGregorian(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number } {
  return d2g(j2d(jy, jm, jd));
}

export function isLeapJalaliYear(jy: number): boolean {
  return jalCal(jy).leap === 0;
}

export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isLeapJalaliYear(jy) ? 30 : 29;
}

export function ymdToJalali(ymd: string): { jy: number; jm: number; jd: number } {
  const [gy, gm, gd] = ymd.split('-').map(Number);
  if (!gy || !gm || !gd) {
    const today = getTehranTodayYmd();
    const [ty, tm, td] = today.split('-').map(Number);
    return gregorianToJalali(ty, tm, td);
  }
  return gregorianToJalali(gy, gm, gd);
}

export function jalaliToYmd(jy: number, jm: number, jd: number): string {
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
  return `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

export function getTehranNowParts(baseDate: Date = new Date()): {
  gy: number;
  gm: number;
  gd: number;
  hour: number;
  minute: number;
  ymd: string;
} {
  try {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = fmt.formatToParts(baseDate);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
    const gy = get('year');
    const gm = get('month');
    const gd = get('day');
    const hour = get('hour') % 24;
    const minute = get('minute');
    const ymd = `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
    return { gy, gm, gd, hour, minute, ymd };
  } catch {
    // Iran Standard Time fallback: UTC+03:30
    const tehranMs = baseDate.getTime() + 210 * 60_000;
    const d = new Date(tehranMs);
    const gy = d.getUTCFullYear();
    const gm = d.getUTCMonth() + 1;
    const gd = d.getUTCDate();
    return {
      gy,
      gm,
      gd,
      hour: d.getUTCHours(),
      minute: d.getUTCMinutes(),
      ymd: `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`,
    };
  }
}

export function getTehranTodayYmd(): string {
  return getTehranNowParts().ymd;
}

export function addDaysYmd(ymd: string, offsetDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

export function getTehranTodayJalali(): {
  jy: number;
  jm: number;
  jd: number;
  jmonth: string;
  jymd: string;
  ymd: string;
} {
  const ymd = getTehranTodayYmd();
  const { jy, jm, jd } = ymdToJalali(ymd);
  return {
    jy,
    jm,
    jd,
    jmonth: `${jy}-${String(jm).padStart(2, '0')}`,
    jymd: `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`,
    ymd,
  };
}

export function shiftJalaliMonth(jmonth: string, delta: number): string {
  const [rawY, rawM] = jmonth.split('-').map(Number);
  if (!rawY || !rawM) return getTehranTodayJalali().jmonth;
  const totalMonths = rawY * 12 + (rawM - 1) + delta;
  const nextY = Math.floor(totalMonths / 12);
  const nextM = (totalMonths % 12) + 1;
  return `${nextY}-${String(nextM).padStart(2, '0')}`;
}

export function getPersianWeekdayIndex(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  if (Number.isNaN(dt.getTime())) return 0;
  return (dt.getUTCDay() + 1) % 7;
}

export function formatJalaliSlash(ymd: string, persianDigits = true): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return persianDigits ? toFaDigits(ymd) : ymd;
  const { jy, jm, jd } = ymdToJalali(ymd);
  const out = `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
  return persianDigits ? toFaDigits(out) : out;
}

export function formatJalaliMonthTitle(jmonth: string): string {
  const [jy, jm] = jmonth.split('-').map(Number);
  if (!jy || !jm || jm < 1 || jm > 12) return toFaDigits(jmonth);
  return `${JALALI_MONTHS[jm - 1]} ${toFaDigits(jy)}`;
}

export function formatJalaliShortDay(ymd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return toFaDigits(ymd);
  const { jm, jd } = ymdToJalali(ymd);
  const wd = PERSIAN_WEEKDAYS[getPersianWeekdayIndex(ymd)];
  return `${wd} ${toFaDigits(jd)} ${JALALI_MONTHS[jm - 1]}`;
}

export function formatJalaliLongDay(ymd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return toFaDigits(ymd);
  const { jy, jm, jd } = ymdToJalali(ymd);
  const wd = PERSIAN_WEEKDAYS[getPersianWeekdayIndex(ymd)];
  return `${wd} ${toFaDigits(jd)} ${JALALI_MONTHS[jm - 1]} ${toFaDigits(jy)}`;
}

export function formatTehranDateTime(isoString: string): string {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return toFaDigits(isoString);
  const { ymd, hour, minute } = getTehranNowParts(dt);
  const { jy, jm, jd } = ymdToJalali(ymd);
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `${toFaDigits(jd)} ${JALALI_MONTHS[jm - 1]} ${toFaDigits(jy)}، ساعت ${toFaDigits(`${hh}:${mm}`)}`;
}
