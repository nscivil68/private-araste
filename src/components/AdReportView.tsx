import { useEffect, useState } from 'react';
import { Download, Info, TrendingUp } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { COPY, formatToman, getJalaaliDayLabel, toPersianDigits, WEEKDAYS_FA } from '../shared/fa';
import type { AdReportData } from '../shared/types';

interface AdReportViewProps {
  campaignId?: string;
}

export function AdReportView({ campaignId }: AdReportViewProps) {
  const [report, setReport] = useState<AdReportData | null>(null);
  const [hoverDayIdx, setHoverDayIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs = campaignId ? `?campaignId=${encodeURIComponent(campaignId)}` : '';
    apiFetch<AdReportData>(`/provider/mine/ad-reports${qs}`)
      .then(setReport)
      .catch(() => setReport(null))
      .finally(() => setLoading(false));
  }, [campaignId]);

  const handleDownloadCsv = () => {
    if (!report) return;
    const header = ['تاریخ', 'نمایش', 'کلیک', 'بازدید پروفایل', 'شروع رزرو', 'رزرو نهایی'];
    const rows = report.daily.map((d) => [
      d.day,
      d.impressions,
      d.clicks,
      d.profileViews,
      d.bookingStarts,
      d.bookings,
    ]);
    const csvContent = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `arasteh-ad-report-${report.campaign.id}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-[var(--surface)]" />;
  }

  if (!report) {
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center text-sm text-[var(--mut)]">
        گزارش عملکرد تبلیغاتی برای نمایش یافت نشد.
      </div>
    );
  }

  const { summary, daily, heatmap, audienceSplit } = report;
  const maxImp = Math.max(1, ...daily.map((d) => d.impressions));
  const funnelSteps = [
    { label: 'نمایش تبلیغ', val: summary.impressions },
    { label: 'کلیک روی تبلیغ', val: summary.clicks },
    { label: 'بازدید پروفایل', val: summary.profileViews },
    { label: 'شروع فرآیند رزرو', val: summary.bookingStarts },
    { label: 'رزرو نهایی منتسب', val: summary.bookings },
  ];
  const maxFunnel = Math.max(1, funnelSteps[0].val);

  const timeBuckets = ['۰-۳', '۳-۶', '۶-۹', '۹-۱۲', '۱۲-۱۵', '۱۵-۱۸', '۱۸-۲۱', '۲۱-۲۴'];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[var(--ink)]">{report.campaign.title}</h2>
          <p className="text-xs text-[var(--mut)] mt-0.5">
            جایگاه: {report.campaign.placementCode} · بودجه مصرفی: {formatToman(report.campaign.spent)}
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--card)] px-4 py-2.5 text-xs font-semibold text-[var(--ink)] hover:border-[#E8457F]"
        >
          <Download className="h-4 w-4 text-[#E8457F]" />
          <span>خروجی CSV</span>
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'نمایش کل', val: toPersianDigits(summary.impressions.toLocaleString('en-US')) },
          { label: 'کلیک', val: toPersianDigits(summary.clicks.toLocaleString('en-US')) },
          { label: 'نرخ کلیک (CTR)', val: `${toPersianDigits(summary.ctr)}٪` },
          { label: 'رزرو منتسب', val: toPersianDigits(summary.bookings) },
          { label: 'هزینه هر رزرو', val: formatToman(summary.costPerBooking) },
          { label: 'بازده برآوردی (ROAS)', val: `${toPersianDigits(summary.estimatedRoas)}×` },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
            <div className="text-[11px] text-[var(--mut)]">{kpi.label}</div>
            <div className="mt-1.5 text-base font-bold text-[var(--ink)] tabular-nums">{kpi.val}</div>
          </div>
        ))}
      </div>

      {/* Daily Trend + Conversion Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--ink)]">روند روزانه نمایش و کلیک</h3>
            <span className="inline-flex items-center gap-1 text-xs text-[#1F9D6B] tabular-nums">
              <TrendingUp className="h-3.5 w-3.5" />
              میانگین CTR دسته: {toPersianDigits(report.benchmarkCtr)}٪
            </span>
          </div>

          <div className="relative h-52 w-full">
            <svg viewBox="0 0 600 180" className="h-full w-full overflow-visible">
              {daily.map((d, idx) => {
                const barW = 48;
                const gap = (600 - daily.length * barW) / (daily.length + 1);
                const x = gap + idx * (barW + gap);
                const h = Math.max(8, (d.impressions / maxImp) * 135);
                const y = 148 - h;
                const clickH = Math.max(4, (d.clicks / maxImp) * 135 * 6);
                const isHover = hoverDayIdx === idx;
                return (
                  <g
                    key={d.day}
                    onMouseEnter={() => setHoverDayIdx(idx)}
                    onMouseLeave={() => setHoverDayIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      rx={8}
                      fill={isHover ? '#E8457F' : '#E8457F'}
                      fillOpacity={isHover ? 0.35 : 0.18}
                    />
                    <rect
                      x={x + 12}
                      y={148 - Math.min(h, clickH)}
                      width={barW - 24}
                      height={Math.min(h, clickH)}
                      rx={5}
                      fill="#E8457F"
                    />
                    <text
                      x={x + barW / 2}
                      y={168}
                      textAnchor="middle"
                      className="fill-[var(--mut)] text-[10px]"
                    >
                      {getJalaaliDayLabel(d.day).split(' ')[0]}
                    </text>
                  </g>
                );
              })}
            </svg>
            {hoverDayIdx !== null && daily[hoverDayIdx] && (
              <div className="absolute top-1 start-2 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs shadow-md tabular-nums">
                <div className="font-semibold text-[var(--ink)]">{getJalaaliDayLabel(daily[hoverDayIdx].day)}</div>
                <div className="text-[var(--mut)]">
                  نمایش: {toPersianDigits(daily[hoverDayIdx].impressions)} · کلیک: {toPersianDigits(daily[hoverDayIdx].clicks)} · رزرو:{' '}
                  {toPersianDigits(daily[hoverDayIdx].bookings)}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Conversion Funnel */}
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3.5">
          <h3 className="text-sm font-bold text-[var(--ink)]">قیف تبدیل تبلیغ به رزرو</h3>
          <div className="space-y-3">
            {funnelSteps.map((step) => {
              const pct = Math.max(4, Math.round((step.val / maxFunnel) * 100));
              return (
                <div key={step.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--mut)]">{step.label}</span>
                    <span className="font-semibold text-[var(--ink)] tabular-nums">
                      {toPersianDigits(step.val.toLocaleString('en-US'))}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                    <div
                      className="h-full rounded-full brand-gradient transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Heatmap + Audience Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
          <h3 className="text-sm font-bold text-[var(--ink)]">نقشه حرارتی ساعات پربازدید (روز × ساعت)</h3>
          <div className="overflow-x-auto">
            <div className="min-w-[460px] space-y-1.5">
              <div className="grid grid-cols-9 gap-1.5 text-[10px] text-[var(--mut)] text-center">
                <div />
                {timeBuckets.map((tb) => (
                  <div key={tb}>{tb}</div>
                ))}
              </div>
              {heatmap.map((row, dayIdx) => (
                <div key={dayIdx} className="grid grid-cols-9 gap-1.5 items-center">
                  <div className="text-[11px] text-[var(--mut)] truncate">{WEEKDAYS_FA[dayIdx]}</div>
                  {row.map((val, colIdx) => (
                    <div
                      key={colIdx}
                      title={`${WEEKDAYS_FA[dayIdx]} ساعت ${timeBuckets[colIdx]}: شدت ${toPersianDigits(val)}٪`}
                      className="h-6 rounded-md transition-opacity"
                      style={{
                        backgroundColor: '#E8457F',
                        opacity: Math.max(0.1, val / 100),
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
          <h3 className="text-sm font-bold text-[var(--ink)]">ترکیب مخاطبان</h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--mut)]">بانوان / آقایان</span>
              <span className="font-semibold text-[var(--ink)] tabular-nums">
                {toPersianDigits(audienceSplit.womenPct)}٪ / {toPersianDigits(audienceSplit.menPct)}٪
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--mut)]">موبایل / دسکتاپ</span>
              <span className="font-semibold text-[var(--ink)] tabular-nums">
                {toPersianDigits(audienceSplit.mobilePct)}٪ / {toPersianDigits(audienceSplit.desktopPct)}٪
              </span>
            </div>
          </div>

          <div className="border-t border-[var(--line)] pt-3 space-y-2">
            <div className="text-xs font-semibold text-[var(--ink)]">محله‌های پرترافیک</div>
            {audienceSplit.topNeighborhoods.map((nh) => (
              <div key={nh.name} className="flex items-center justify-between text-xs">
                <span className="text-[var(--mut)]">{nh.name}</span>
                <span className="font-medium text-[var(--ink)] tabular-nums">{toPersianDigits(nh.pct)}٪</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Mandatory Attribution Disclaimer */}
      <div className="flex items-center gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--mut)]">
        <Info className="h-4 w-4 text-[#3B6FF0] shrink-0" />
        <span>{COPY.attributionNote}</span>
      </div>
    </div>
  );
}
