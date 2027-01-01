import { motion, useReducedMotion } from 'motion/react';
import { Activity, ArrowDownLeft, ArrowUpLeft, BarChart3, CircleDollarSign, Users } from 'lucide-react';
import { formatToman, toPersianDigits } from '../shared/fa';

export interface AnalyticsPoint {
  label: string;
  value: number;
}

export interface AnalyticsKpi {
  label: string;
  value: string;
  detail?: string;
  tone?: 'green' | 'blue' | 'pink' | 'amber';
}

export interface AnalyticsSegment {
  label: string;
  value: number;
  tone: 'green' | 'blue' | 'pink' | 'amber';
}

interface WorkspaceAnalyticsPanelProps {
  title: string;
  subtitle: string;
  trendTitle: string;
  points: AnalyticsPoint[];
  kpis: AnalyticsKpi[];
  segments?: AnalyticsSegment[];
  insight?: string;
  compact?: boolean;
}

const toneClasses = {
  green: { bar: 'bg-emerald-500', dot: 'bg-emerald-500', icon: 'text-emerald-600 dark:text-emerald-300', soft: 'bg-emerald-50 dark:bg-emerald-950/35' },
  blue: { bar: 'bg-sky-500', dot: 'bg-sky-500', icon: 'text-sky-600 dark:text-sky-300', soft: 'bg-sky-50 dark:bg-sky-950/35' },
  pink: { bar: 'bg-pink-500', dot: 'bg-pink-500', icon: 'text-pink-600 dark:text-pink-300', soft: 'bg-pink-50 dark:bg-pink-950/35' },
  amber: { bar: 'bg-amber-500', dot: 'bg-amber-500', icon: 'text-amber-600 dark:text-amber-300', soft: 'bg-amber-50 dark:bg-amber-950/35' },
};

function makeLinePath(points: AnalyticsPoint[], width: number, height: number) {
  if (points.length === 0) return '';
  const max = Math.max(1, ...points.map((p) => p.value));
  const min = Math.min(0, ...points.map((p) => p.value));
  const range = Math.max(1, max - min);
  return points
    .map((point, index) => {
      const x = points.length === 1 ? width / 2 : (index / (points.length - 1)) * width;
      const y = height - ((point.value - min) / range) * (height - 12) - 6;
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

export function WorkspaceAnalyticsPanel({
  title,
  subtitle,
  trendTitle,
  points,
  kpis,
  segments = [],
  insight,
  compact = false,
}: WorkspaceAnalyticsPanelProps) {
  const reduceMotion = useReducedMotion();
  const maxPoint = Math.max(1, ...points.map((point) => point.value));
  const totalSegments = Math.max(1, segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0));
  const linePath = makeLinePath(points, 560, 170);
  const areaPath = linePath ? `${linePath} L 560 170 L 0 170 Z` : '';

  return (
    <section className="overflow-hidden rounded-[24px] border border-[var(--line)] bg-[var(--card)] shadow-[0_12px_34px_rgba(15,23,42,0.05)]" aria-label={title}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] px-4 py-4 sm:px-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--studio-soft)] text-[var(--studio-ink)]">
              <BarChart3 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-[var(--ink)]">{title}</h2>
              <p className="mt-0.5 text-[11px] text-[var(--mut)]">{subtitle}</p>
            </div>
          </div>
        </div>
        {insight && (
          <div className="max-w-full rounded-xl bg-[var(--status-ok-bg)] px-3 py-2 text-[11px] font-bold leading-relaxed text-[var(--status-ok-ink)] sm:max-w-[290px]">
            {insight}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5 p-3.5 sm:grid-cols-4 sm:gap-3 sm:p-5">
        {kpis.map((kpi, index) => {
          const tone = toneClasses[kpi.tone || ['green', 'blue', 'pink', 'amber'][index % 4] as keyof typeof toneClasses];
          return (
            <motion.div
              key={kpi.label}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: index * 0.05 }}
              className={`rounded-2xl px-3 py-3 ${tone.soft}`}
            >
              <div className="text-[10px] font-semibold text-[var(--mut)]">{kpi.label}</div>
              <div className={`mt-1 text-sm font-extrabold tabular-nums ${tone.icon}`}>{kpi.value}</div>
              {kpi.detail && <div className="mt-0.5 text-[10px] text-[var(--mut)]">{kpi.detail}</div>}
            </motion.div>
          );
        })}
      </div>

      <div className={`grid gap-4 border-t border-[var(--line)] p-3.5 sm:p-5 ${segments.length ? 'lg:grid-cols-[1.35fr_0.65fr]' : ''}`}>
        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-[var(--ink)]">{trendTitle}</h3>
            <span className="text-[10px] text-[var(--mut)]">روند واقعی ثبت‌شده</span>
          </div>
          <div className={`${compact ? 'h-32' : 'h-44'} w-full overflow-hidden rounded-2xl bg-[var(--surface)] px-2 py-3`}>
            {points.length > 0 ? (
              <svg viewBox="0 0 560 170" className="h-full w-full overflow-visible" role="img" aria-label={trendTitle} preserveAspectRatio="none">
                <path d={areaPath} fill="currentColor" className="text-emerald-500/10" />
                <motion.path
                  d={linePath}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-[var(--primary)]"
                  initial={reduceMotion ? false : { pathLength: 0, opacity: 0.4 }}
                  animate={reduceMotion ? undefined : { pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.8, ease: 'easeOut' }}
                />
                {points.map((point, index) => {
                  const x = points.length === 1 ? 280 : (index / (points.length - 1)) * 560;
                  const y = 170 - ((point.value - Math.min(0, ...points.map((p) => p.value))) / Math.max(1, maxPoint - Math.min(0, ...points.map((p) => p.value)))) * 158;
                  return <circle key={`${point.label}-${index}`} cx={x} cy={y} r="4.5" className="fill-[var(--card)] stroke-[var(--primary)]" strokeWidth="3" />;
                })}
              </svg>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[var(--mut)]">هنوز دادهٔ کافی برای رسم روند وجود ندارد.</div>
            )}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-[10px] text-[var(--mut)] sm:grid-cols-4">
            {points.slice(-4).map((point) => <span key={point.label} className="truncate">{point.label}: <b className="tabular-nums text-[var(--ink)]">{toPersianDigits(point.value.toLocaleString('en-US'))}</b></span>)}
          </div>
        </div>

        {segments.length > 0 && (
          <div className="min-w-0 rounded-2xl bg-[var(--surface)] p-3.5">
            <div className="mb-3 flex items-center gap-2 text-xs font-extrabold text-[var(--ink)]"><Users className="h-4 w-4 text-[var(--primary)]" /> تفکیک ترکیب آمار</div>
            <div className="space-y-3">
              {segments.map((segment) => {
                const tone = toneClasses[segment.tone];
                const percent = Math.round((Math.max(0, segment.value) / totalSegments) * 100);
                return (
                  <div key={segment.label}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                      <span className="flex min-w-0 items-center gap-1.5 text-[var(--mut)]"><span className={`h-2 w-2 shrink-0 rounded-full ${tone.dot}`} />{segment.label}</span>
                      <span className="font-extrabold tabular-nums text-[var(--ink)]">{toPersianDigits(segment.value.toLocaleString('en-US'))} · {toPersianDigits(percent)}٪</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--line)]"><motion.div className={`h-full rounded-full ${tone.bar}`} initial={{ width: 0 }} animate={{ width: `${percent}%` }} transition={{ duration: 0.7, ease: 'easeOut' }} /></div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export function AnalyticsKpiIcon({ type }: { type: 'income' | 'expense' | 'activity' }) {
  if (type === 'income') return <ArrowUpLeft className="h-4 w-4" />;
  if (type === 'expense') return <ArrowDownLeft className="h-4 w-4" />;
  if (type === 'activity') return <Activity className="h-4 w-4" />;
  return <CircleDollarSign className="h-4 w-4" />;
}

export { formatToman };
