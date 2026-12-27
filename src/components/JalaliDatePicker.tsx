import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  formatJalaliMonthTitle,
  formatJalaliShortDay,
  formatJalaliSlash,
  getPersianWeekdayIndex,
  getTehranTodayJalali,
  getTehranTodayYmd,
  jalaliMonthLength,
  jalaliToYmd,
  PERSIAN_WEEKDAYS_SHORT,
  shiftJalaliMonth,
  toFaDigits,
  ymdToJalali,
} from '../shared/jalali';

interface JalaliDatePickerProps {
  value: string;
  onChange: (ymd: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  className?: string;
  title?: string;
}

export function JalaliDatePicker({
  value,
  onChange,
  placeholder = 'انتخاب تاریخ شمسی',
  allowClear = false,
  className = '',
  title,
}: JalaliDatePickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const todayYmd = getTehranTodayYmd();
  const initialJmonth = useMemo(() => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const { jy, jm } = ymdToJalali(value);
      return `${jy}-${String(jm).padStart(2, '0')}`;
    }
    return getTehranTodayJalali().jmonth;
  }, [value]);

  const [viewMonth, setViewMonth] = useState<string>(initialJmonth);

  useEffect(() => {
    if (open) {
      setViewMonth(initialJmonth);
    }
  }, [open, initialJmonth]);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const [viewJy, viewJm] = viewMonth.split('-').map(Number);
  const daysCount = jalaliMonthLength(viewJy, viewJm);
  const firstDayYmd = jalaliToYmd(viewJy, viewJm, 1);
  const firstOffset = getPersianWeekdayIndex(firstDayYmd);

  const dayCells = useMemo(() => {
    const arr: { jd: number; ymd: string }[] = [];
    for (let jd = 1; jd <= daysCount; jd += 1) {
      arr.push({ jd, ymd: jalaliToYmd(viewJy, viewJm, jd) });
    }
    return arr;
  }, [daysCount, viewJy, viewJm]);

  const hasValidValue = /^\d{4}-\d{2}-\d{2}$/.test(value);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        title={title}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] hover:border-[#00D170] transition-colors"
      >
        <span className="inline-flex items-center gap-1.5 truncate tabular-nums">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-[#00D170]" />
          {hasValidValue ? (
            <span className="truncate font-medium">
              {formatJalaliSlash(value)} · {formatJalaliShortDay(value)}
            </span>
          ) : (
            <span className="text-[var(--mut)]">{placeholder}</span>
          )}
        </span>
        {allowClear && hasValidValue && (
          <span
            role="button"
            tabIndex={0}
            aria-label="پاک کردن تاریخ"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                onChange('');
              }
            }}
            className="rounded p-0.5 text-[var(--mut)] hover:text-[#D64545]"
          >
            <X className="h-3 w-3" />
          </span>
        )}
      </button>

      {open && (
        <div className="absolute start-0 top-full z-40 mt-1.5 w-72 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-3.5 shadow-2xl space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setViewMonth((m) => shiftJalaliMonth(m, -1))}
              aria-label="ماه قبل"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ink)] hover:border-[#00D170]"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <span className="text-xs font-bold text-[var(--ink)] tabular-nums">
              {formatJalaliMonthTitle(viewMonth)}
            </span>
            <button
              type="button"
              onClick={() => setViewMonth((m) => shiftJalaliMonth(m, 1))}
              aria-label="ماه بعد"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ink)] hover:border-[#00D170]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[var(--mut)]">
            {PERSIAN_WEEKDAYS_SHORT.map((w) => (
              <div key={w} className="py-0.5">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstOffset }).map((_, i) => (
              <div key={`pad-${i}`} className="h-8" />
            ))}
            {dayCells.map((c) => {
              const isSelected = c.ymd === value;
              const isToday = c.ymd === todayYmd;
              return (
                <button
                  key={c.ymd}
                  type="button"
                  onClick={() => {
                    onChange(c.ymd);
                    setOpen(false);
                  }}
                  className={`flex h-8 w-full items-center justify-center rounded-lg text-xs font-medium tabular-nums transition-colors ${
                    isSelected
                      ? 'brand-gradient font-bold text-white'
                      : isToday
                      ? 'border border-[#00D170] bg-[#00D170]/10 font-bold text-[#00D170]'
                      : 'text-[var(--ink)] hover:bg-[var(--surface)]'
                  }`}
                >
                  {toFaDigits(c.jd)}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-[var(--line)] pt-2 text-[11px]">
            <button
              type="button"
              onClick={() => {
                onChange(todayYmd);
                setOpen(false);
              }}
              className="font-semibold text-[#00D170] hover:underline"
            >
              انتخاب امروز ({formatJalaliSlash(todayYmd)})
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[var(--mut)] hover:text-[var(--ink)]"
            >
              بستن
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
