import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Plus,
  Printer,
  Search,
  Star,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  formatToman,
  getJalaaliDayLabel,
  getJalaaliNumericDate,
  toEnglishDigits,
  toPersianDigits,
} from '../shared/fa';
import {
  formatJalaliMonthTitle,
  formatJalaliSlash,
  getTehranTodayJalali,
  getTehranTodayYmd,
  shiftJalaliMonth,
} from '../shared/jalali';
import type {
  AccountingReportResponse,
  LedgerEntry,
  PaymentMethod,
  PayrollLedgerKind,
  ProviderStaff,
  StaffCompensationType,
  StaffPayrollRow,
} from '../shared/types';
import { JalaliDatePicker } from './JalaliDatePicker';
import type { AccountingSummary, SalonAnalytics } from './SalonAccountingAndCrm';

interface SalonAccountingSuiteProps {
  providerName: string;
  allStaff: ProviderStaff[];
  initialReport?: AccountingReportResponse | null;
  summary: AccountingSummary;
  analytics?: SalonAnalytics;
  onRefresh: () => void;
  onNotice: (type: 'ok' | 'err', text: string) => void;
  onOpenOperations?: () => void;
}

type AccountingTab = 'pnl' | 'performance' | 'payroll' | 'ledger';

const METHOD_LABEL: Record<PaymentMethod, string> = {
  pos: 'کارتخوان',
  cash: 'نقدی',
  card_transfer: 'کارت‌به‌کارت',
  credit: 'نسیه',
};

const COMP_LABEL: Record<StaffCompensationType, string> = {
  commission: 'فقط پورسانت',
  fixed: 'فقط حقوق ثابت',
  fixed_plus_commission: 'ثابت + پورسانت',
};

const PAYROLL_KIND_LABEL: Record<PayrollLedgerKind, string> = {
  settlement: 'تسویه حقوق و پورسانت',
  salary: 'پرداخت حقوق ثابت',
  commission: 'پرداخت پورسانت',
  advance: 'مساعده',
  bonus: 'پاداش نقدی',
};

const EXPENSE_CATEGORIES = [
  'مواد مصرفی و کلینیک',
  'اجاره و شارژ ساختمان',
  'قبوض و اینترنت',
  'تبلیغات و بازاریابی',
  'تعمیر و نگهداری تجهیزات',
  'پذیرایی و هزینه جاری',
  'پرداخت حقوق ثابت پرسنل',
  'پرداخت پورسانت پرسنل',
  'مساعده پرسنل',
  'سایر هزینه‌ها',
];

const INCOME_CATEGORIES = [
  'خدمات حضوری',
  'رزرو آنلاین آراسته',
  'فروش محصول در سالن',
  'فروش پکیج درمانی',
  'تسویه بدهی مشتری',
  'سایر درآمدها',
];

function formatMinutesFa(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${toPersianDigits(m)} دقیقه`;
  if (m === 0) return `${toPersianDigits(h)} ساعت`;
  return `${toPersianDigits(h)} ساعت و ${toPersianDigits(m)} دقیقه`;
}

function safeCsvCell(val: string | number): string {
  const s = String(val ?? '').replace(/"/g, '""');
  const guarded = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${guarded}"`;
}

function formatSignedToman(amount: number): string {
  if (amount < 0) return `− ${formatToman(Math.abs(amount))}`;
  return formatToman(amount);
}

export function SalonAccountingSuite({
  providerName,
  allStaff,
  initialReport,
  summary,
  analytics,
  onRefresh,
  onNotice,
  onOpenOperations,
}: SalonAccountingSuiteProps) {
  const currentJmonth = useMemo(() => getTehranTodayJalali().jmonth, []);
  const todayYmd = useMemo(() => getTehranTodayYmd(), []);

  const [tab, setTab] = useState<AccountingTab>('pnl');
  const [jmonth, setJmonth] = useState(initialReport?.jmonth || currentJmonth);
  const [scope, setScope] = useState<'month' | 'all'>('month');
  const [report, setReport] = useState<AccountingReportResponse | null>(initialReport || null);
  const [loading, setLoading] = useState(!initialReport);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Ledger form state
  const [lKind, setLKind] = useState<'income' | 'expense'>('expense');
  const [lCategory, setLCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [lTitle, setLTitle] = useState('');
  const [lAmount, setLAmount] = useState('450000');
  const [lMethod, setLMethod] = useState<PaymentMethod>('pos');
  const [lDate, setLDate] = useState(todayYmd);
  const [lStaffId, setLStaffId] = useState('');
  const [lClientName, setLClientName] = useState('');
  const [lNote, setLNote] = useState('');
  const [savingLedger, setSavingLedger] = useState(false);

  // Ledger filters & inline delete
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerKindFilter, setLedgerKindFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [ledgerMethodFilter, setLedgerMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [confirmDeleteLedgerId, setConfirmDeleteLedgerId] = useState<string | null>(null);

  // Payout modal
  const [payoutRow, setPayoutRow] = useState<StaffPayrollRow | null>(null);
  const [payKind, setPayKind] = useState<PayrollLedgerKind>('settlement');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('card_transfer');
  const [payDate, setPayDate] = useState(todayYmd);
  const [payNote, setPayNote] = useState('');
  const [savingPay, setSavingPay] = useState(false);

  // Bonus / Deduction modal
  const [adjRow, setAdjRow] = useState<StaffPayrollRow | null>(null);
  const [adjKind, setAdjKind] = useState<'bonus' | 'deduction'>('bonus');
  const [adjTitle, setAdjTitle] = useState('');
  const [adjAmount, setAdjAmount] = useState('');
  const [savingAdj, setSavingAdj] = useState(false);
  const [confirmDeleteAdjId, setConfirmDeleteAdjId] = useState<string | null>(null);

  // Payslip / Detail modal
  const [payslipRow, setPayslipRow] = useState<StaffPayrollRow | null>(null);

  const fetchReport = useCallback(
    async (targetMonth: string, targetScope: 'month' | 'all') => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await apiFetch<AccountingReportResponse>(
          `/provider/mine/accounting?jmonth=${encodeURIComponent(targetMonth)}&scope=${targetScope}`
        );
        setReport(res);
        setAdjRow((prev) => (prev ? res.payrollRows.find((r) => r.staffId === prev.staffId) || null : null));
        setPayslipRow((prev) => (prev ? res.payrollRows.find((r) => r.staffId === prev.staffId) || null : null));
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'خطا در دریافت گزارش حسابداری');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (initialReport && jmonth === initialReport.jmonth && scope === initialReport.scope) {
      setReport(initialReport);
      setAdjRow((prev) =>
        prev ? initialReport.payrollRows.find((r) => r.staffId === prev.staffId) || null : null
      );
      setPayslipRow((prev) =>
        prev ? initialReport.payrollRows.find((r) => r.staffId === prev.staffId) || null : null
      );
      setLoading(false);
    }
  }, [initialReport, jmonth, scope]);

  useEffect(() => {
    if (initialReport && jmonth === initialReport.jmonth && scope === initialReport.scope) return;
    fetchReport(jmonth, scope);
  }, [jmonth, scope, fetchReport, initialReport]);

  useEffect(() => {
    if (!payoutRow && !adjRow && !payslipRow) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPayoutRow(null);
        setAdjRow(null);
        setPayslipRow(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [payoutRow, adjRow, payslipRow]);

  const reloadAll = async () => {
    await fetchReport(jmonth, scope);
    onRefresh();
  };

  const handleAddLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Math.round(Number(toEnglishDigits(lAmount)) || 0);
    if (!lTitle.trim() || numeric <= 0) {
      onNotice('err', 'عنوان و مبلغ معتبر برای سند وارد کنید.');
      return;
    }
    setSavingLedger(true);
    try {
      await apiFetch('/provider/mine/ledger', {
        method: 'POST',
        body: JSON.stringify({
          kind: lKind,
          category: lCategory,
          title: lTitle.trim(),
          amount: numeric,
          method: lMethod,
          date: lDate || todayYmd,
          staffId: lStaffId || undefined,
          clientName: lClientName.trim() || undefined,
          note: lNote.trim() || undefined,
        }),
      });
      setLTitle('');
      setLClientName('');
      setLNote('');
      onNotice('ok', 'سند جدید در دفتر روزنامه سالن ثبت شد.');
      await reloadAll();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ثبت سند');
    } finally {
      setSavingLedger(false);
    }
  };

  const handleDeleteLedger = async (entryId: string) => {
    try {
      await apiFetch(`/provider/mine/ledger/${entryId}`, { method: 'DELETE' });
      setConfirmDeleteLedgerId(null);
      onNotice('ok', 'سند از دفتر روزنامه حذف شد.');
      await reloadAll();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در حذف سند');
    }
  };

  const openPayoutModal = (row: StaffPayrollRow) => {
    setPayoutRow(row);
    const defaultKind: PayrollLedgerKind =
      row.compensationType === 'fixed'
        ? 'salary'
        : row.compensationType === 'commission'
        ? 'commission'
        : 'settlement';
    setPayKind(defaultKind);
    setPayAmount(String(row.pendingAmount > 0 ? row.pendingAmount : 0));
    setPayMethod('card_transfer');
    setPayDate(todayYmd);
    setPayNote('');
  };

  const handleSubmitPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutRow) return;
    const numeric = Math.round(Number(toEnglishDigits(payAmount)) || 0);
    if (numeric <= 0) {
      onNotice('err', 'مبلغ پرداخت باید بزرگ‌تر از صفر باشد.');
      return;
    }
    setSavingPay(true);
    try {
      await apiFetch(`/provider/mine/staff/${payoutRow.staffId}/payout`, {
        method: 'POST',
        body: JSON.stringify({
          payrollKind: payKind,
          amount: numeric,
          method: payMethod,
          date: payDate || todayYmd,
          jmonth,
          note: payNote.trim() || undefined,
        }),
      });
      onNotice('ok', `پرداخت ${formatToman(numeric)} برای ${payoutRow.name} ثبت و از صندوق کسر شد.`);
      setPayoutRow(null);
      await reloadAll();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ثبت پرداخت پرسنل');
    } finally {
      setSavingPay(false);
    }
  };

  const openAdjModal = (row: StaffPayrollRow) => {
    setAdjRow(row);
    setAdjKind('bonus');
    setAdjTitle('');
    setAdjAmount('');
    setConfirmDeleteAdjId(null);
  };

  const handleSubmitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjRow) return;
    const numeric = Math.round(Number(toEnglishDigits(adjAmount)) || 0);
    if (!adjTitle.trim() || numeric <= 0) {
      onNotice('err', 'عنوان و مبلغ معتبر وارد کنید.');
      return;
    }
    setSavingAdj(true);
    try {
      await apiFetch(`/provider/mine/staff/${adjRow.staffId}/adjustments`, {
        method: 'POST',
        body: JSON.stringify({
          kind: adjKind,
          title: adjTitle.trim(),
          amount: numeric,
          jmonth,
        }),
      });
      setAdjTitle('');
      setAdjAmount('');
      onNotice('ok', adjKind === 'bonus' ? 'پاداش با موفقیت ثبت شد.' : 'کسور حقوق با موفقیت ثبت شد.');
      await reloadAll();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ثبت پاداش یا کسور');
    } finally {
      setSavingAdj(false);
    }
  };

  const handleDeleteAdjustment = async (adjId: string) => {
    try {
      await apiFetch(`/provider/mine/staff/adjustments/${adjId}`, { method: 'DELETE' });
      setConfirmDeleteAdjId(null);
      onNotice('ok', 'ردیف تعدیل حقوق حذف شد.');
      await reloadAll();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در حذف ردیف');
    }
  };

  const filteredLedger = useMemo(() => {
    const entries = report?.ledger || [];
    const q = ledgerSearch.trim().toLowerCase();
    return entries.filter((l) => {
      if (ledgerKindFilter !== 'all' && l.kind !== ledgerKindFilter) return false;
      if (ledgerMethodFilter !== 'all' && l.method !== ledgerMethodFilter) return false;
      if (q) {
        const hay = `${l.title} ${l.category} ${l.staffName || ''} ${l.clientName || ''} ${l.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [report?.ledger, ledgerSearch, ledgerKindFilter, ledgerMethodFilter]);

  const handleExportLedgerCsv = () => {
    const entries = report?.ledger || [];
    const header = ['تاریخ (شمسی)', 'نوع', 'دسته', 'شرح سند', 'مبلغ (تومان)', 'روش پرداخت', 'پرسنل', 'مشتری', 'یادداشت'];
    const rows = entries.map((l: LedgerEntry) => [
      safeCsvCell(formatJalaliSlash(l.date, true)),
      safeCsvCell(l.kind === 'income' ? 'درآمد' : 'هزینه'),
      safeCsvCell(l.category),
      safeCsvCell(l.title),
      safeCsvCell(l.amount),
      safeCsvCell(METHOD_LABEL[l.method]),
      safeCsvCell(l.staffName || '-'),
      safeCsvCell(l.clientName || '-'),
      safeCsvCell(l.note || '-'),
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `arasteh-accounting-${scope === 'all' ? 'all' : jmonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPayrollCsv = () => {
    const rowsData = report?.payrollRows || [];
    const header = [
      'نام و نام خانوادگی',
      'سمت',
      'نقش',
      'نوع همکاری',
      'مدل حقوقی',
      'درآمد خدمات',
      'حقوق ثابت',
      'درصد پورسانت',
      'پورسانت کسب‌شده',
      'پاداش',
      'کسور',
      'خالص قابل پرداخت',
      'پرداخت‌شده',
      'مانده',
    ];
    const rows = rowsData.map((r) => [
      safeCsvCell(r.name),
      safeCsvCell(r.title),
      safeCsvCell(r.staffRole === 'support' ? 'اداری / پشتیبانی' : 'سرویس‌دهنده'),
      safeCsvCell(r.employmentType === 'freelance' ? 'آزاد' : 'داخل سالن'),
      safeCsvCell(COMP_LABEL[r.compensationType]),
      safeCsvCell(r.serviceRevenue),
      safeCsvCell(r.baseSalary),
      safeCsvCell(`${r.commissionPct}%`),
      safeCsvCell(r.earnedCommission),
      safeCsvCell(r.bonuses),
      safeCsvCell(r.deductions),
      safeCsvCell(r.netPayable),
      safeCsvCell(r.paidTotal),
      safeCsvCell(r.pendingAmount),
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `arasteh-payroll-${jmonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const monthTitle = formatJalaliMonthTitle(jmonth);
  const totals = report?.totals;
  const maxMethodAmount = Math.max(1, ...(report?.paymentMethods.map((m) => m.amount) || [1]));
  const maxServiceRev = Math.max(1, ...(analytics?.topServices.map((s) => s.revenue) || [1]));
  const maxHourCount = Math.max(1, ...(analytics?.hourlyDistribution.map((h) => h.count) || [1]));

  const renderPayrollTable = (rows: StaffPayrollRow[], isSupport: boolean) => {
    if (rows.length === 0) {
      return (
        <p className="px-4 py-6 text-center text-xs text-[var(--mut)]">
          {isSupport
            ? 'هیچ نیروی اداری یا پشتیبانی (منشی) تعریف نشده است.'
            : 'هیچ نیروی سرویس‌دهنده‌ای تعریف نشده است.'}
        </p>
      );
    }
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-start text-xs">
          <thead className="bg-[var(--surface)] text-[var(--mut)]">
            <tr>
              <th className="px-3.5 py-3 text-start font-bold whitespace-nowrap">نام و مدل قرارداد</th>
              {!isSupport && <th className="px-3 py-3 text-start font-bold whitespace-nowrap">درآمد خدمات</th>}
              <th className="px-3 py-3 text-start font-bold whitespace-nowrap">حقوق ثابت</th>
              {!isSupport && <th className="px-3 py-3 text-start font-bold whitespace-nowrap">پورسانت</th>}
              <th className="px-3 py-3 text-start font-bold whitespace-nowrap">پاداش / کسور</th>
              <th className="px-3 py-3 text-start font-bold whitespace-nowrap">خالص پرداختنی</th>
              <th className="px-3 py-3 text-start font-bold whitespace-nowrap">پرداخت‌شده</th>
              <th className="px-3 py-3 text-start font-bold whitespace-nowrap">مانده</th>
              <th className="px-3.5 py-3 text-start font-bold whitespace-nowrap">عملیات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {rows.map((row) => (
              <tr key={row.staffId} className="hover:bg-[var(--bg-soft)]/50">
                <td className="px-3.5 py-3">
                  <div className="font-extrabold text-[var(--ink)] whitespace-nowrap">
                    {row.name}
                    {!row.isActive && (
                      <span className="ms-1.5 text-[10px] font-semibold text-[var(--mut)]">(غیرفعال)</span>
                    )}
                  </div>
                  <div className="text-[11px] text-[var(--mut)] mt-0.5 whitespace-nowrap">
                    {row.title} · {COMP_LABEL[row.compensationType]}
                    {!isSupport ? ` · ${row.employmentType === 'freelance' ? 'آزاد' : 'داخل سالن'}` : ''}
                  </div>
                </td>
                {!isSupport && (
                  <td className="px-3 py-3 tabular-nums whitespace-nowrap text-[var(--ink)]">
                    {formatToman(row.serviceRevenue)}
                  </td>
                )}
                <td className="px-3 py-3 tabular-nums whitespace-nowrap text-[var(--ink)]">
                  {row.baseSalary > 0 ? formatToman(row.baseSalary) : '—'}
                </td>
                {!isSupport && (
                  <td className="px-3 py-3 tabular-nums whitespace-nowrap">
                    {row.compensationType === 'fixed' ? (
                      <span className="text-[var(--mut)]">—</span>
                    ) : (
                      <div>
                        <div className="font-semibold text-[var(--ink)]">{formatToman(row.earnedCommission)}</div>
                        <div className="text-[10px] text-[var(--mut)]">{toPersianDigits(row.commissionPct)}٪</div>
                      </div>
                    )}
                  </td>
                )}
                <td className="px-3 py-3 tabular-nums whitespace-nowrap text-[11px]">
                  {row.bonuses === 0 && row.deductions === 0 ? (
                    <span className="text-[var(--mut)]">—</span>
                  ) : (
                    <div className="space-y-0.5">
                      {row.bonuses > 0 && (
                        <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                          +{formatToman(row.bonuses)}
                        </div>
                      )}
                      {row.deductions > 0 && (
                        <div className="font-semibold text-rose-700 dark:text-rose-400">
                          −{formatToman(row.deductions)}
                        </div>
                      )}
                    </div>
                  )}
                </td>
                <td className="px-3 py-3 tabular-nums whitespace-nowrap font-extrabold text-[var(--ink)]">
                  {formatToman(row.netPayable)}
                </td>
                <td className="px-3 py-3 tabular-nums whitespace-nowrap">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatToman(row.paidTotal)}
                  </div>
                  {row.advances > 0 && (
                    <div className="text-[10px] text-[var(--mut)]">مساعده: {formatToman(row.advances)}</div>
                  )}
                </td>
                <td className="px-3 py-3 tabular-nums whitespace-nowrap">
                  {row.pendingAmount > 0 ? (
                    <span className="font-extrabold text-amber-700 dark:text-amber-400">
                      {formatToman(row.pendingAmount)}
                    </span>
                  ) : (
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">تسویه کامل</span>
                  )}
                </td>
                <td className="px-3.5 py-3 whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openPayoutModal(row)}
                      className="min-h-[32px] rounded-lg bg-[var(--primary)] px-2.5 text-[11px] font-bold text-white hover:bg-[var(--acc-deep)] whitespace-nowrap"
                    >
                      ثبت پرداخت
                    </button>
                    <button
                      type="button"
                      onClick={() => openAdjModal(row)}
                      className="min-h-[32px] rounded-lg border border-[var(--line)] px-2.5 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap"
                    >
                      پاداش / کسر
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayslipRow(row)}
                      className="min-h-[32px] rounded-lg px-2 text-[11px] font-bold text-[var(--pro-ink)] hover:bg-[var(--surface)] whitespace-nowrap"
                    >
                      فیش
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div>
      <div className={`space-y-5 ${payslipRow ? 'print:hidden' : ''}`}>
      {/* Period Selector & Global Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[var(--line)] bg-[var(--card)] px-4 py-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-1">
            <button
              type="button"
              aria-label="ماه قبل"
              onClick={() => setJmonth((m) => shiftJalaliMonth(m, -1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink)] hover:bg-[var(--surface)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="min-w-[110px] px-2 text-center text-xs font-extrabold text-[var(--ink)] tabular-nums">
              {monthTitle}
            </span>
            <button
              type="button"
              aria-label="ماه بعد"
              onClick={() => setJmonth((m) => shiftJalaliMonth(m, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink)] hover:bg-[var(--surface)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>

          {jmonth !== currentJmonth && (
            <button
              type="button"
              onClick={() => setJmonth(currentJmonth)}
              className="text-xs font-bold text-[var(--pro-ink)] hover:underline whitespace-nowrap"
            >
              بازگشت به ماه جاری
            </button>
          )}

          <div className="flex items-center gap-1 rounded-xl bg-[var(--surface)] p-1">
            <button
              type="button"
              onClick={() => setScope('month')}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                scope === 'month' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'
              }`}
            >
              ماه انتخابی
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                scope === 'all' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'
              }`}
            >
              کل دوره
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={tab === 'payroll' || tab === 'performance' ? handleExportPayrollCsv : handleExportLedgerCsv}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[var(--pro-ink)]" />
            <span>خروجی اکسل</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5 text-[var(--mut)]" />
            <span>چاپ گزارش</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1 rounded-xl bg-[var(--surface)] p-1 overflow-x-auto no-scrollbar max-w-full print:hidden">
        {(
          [
            { id: 'pnl', label: 'نمای کلی و سود و زیان', icon: BarChart3 },
            {
              id: 'performance',
              label: `عملکرد نیروهای سرویس‌دهنده (${toPersianDigits(report?.serviceStaffPerformance.length || 0)})`,
              icon: Award,
            },
            {
              id: 'payroll',
              label: `حقوق، دستمزد و تسویه (${toPersianDigits(report?.payrollRows.length || 0)})`,
              icon: Users,
            },
            {
              id: 'ledger',
              label: `دفتر روزنامه و صندوق (${toPersianDigits(report?.ledger.length || 0)})`,
              icon: BookOpen,
            },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold whitespace-nowrap shrink-0 transition-colors tabular-nums ${
                active ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {loadError && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--status-err-bg)] px-4 py-3 text-xs font-bold text-[var(--status-err-ink)]">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => fetchReport(jmonth, scope)}
            className="underline whitespace-nowrap"
          >
            تلاش مجدد
          </button>
        </div>
      )}

      {loading && !report && (
        <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-10 text-center text-xs text-[var(--mut)]">
          در حال محاسبه تراز و گزارش مالی...
        </div>
      )}

      {/* TAB 1: P&L & Overview */}
      {tab === 'pnl' && report && totals && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
              <div className="text-xs font-medium text-[var(--mut)]">درآمد وصول‌شده ({report.periodLabel})</div>
              <div className="mt-1.5 text-lg sm:text-xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatToman(totals.collectedIncome)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
                امروز: {formatToman(summary.todayIncome)}
                {totals.creditIncome > 0 ? ` · نسیه: ${formatToman(totals.creditIncome)}` : ''}
              </div>
            </div>
            <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
              <div className="text-xs font-medium text-[var(--mut)]">هزینه‌های ثبت‌شده</div>
              <div className="mt-1.5 text-lg sm:text-xl font-extrabold text-rose-700 dark:text-rose-400 tabular-nums">
                {formatToman(totals.recordedExpense)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
                امروز: {formatToman(summary.todayExpense)} · مصرف مواد: {formatToman(totals.consumablesUsedCost)}
              </div>
            </div>
            <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
              <div className="text-xs font-medium text-[var(--mut)]">مانده حقوق و پورسانت ({monthTitle})</div>
              <div
                className={`mt-1.5 text-lg sm:text-xl font-extrabold tabular-nums ${
                  totals.totalPayrollPending > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatToman(totals.totalPayrollPending)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
                پرداختی: {formatToman(totals.totalPayrollPaid)} از {formatToman(totals.totalPayrollNetPayable)}
              </div>
            </div>
            <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
              <div className="text-xs font-medium text-[var(--mut)]">سود عملیاتی پس از مانده حقوق</div>
              <div
                className={`mt-1.5 text-lg sm:text-xl font-extrabold tabular-nums ${
                  totals.operatingNetAfterPayroll >= 0
                    ? 'text-[var(--pro-ink)]'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {formatSignedToman(totals.operatingNetAfterPayroll)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
                تراز نقدی: {formatSignedToman(totals.cashNet)} · حاشیه سود: {toPersianDigits(totals.profitMarginPct)}٪
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Structured P&L Statement */}
            <section className="lg:col-span-7 rounded-[20px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--ink)]">صورت سود و زیان · {providerName}</h3>
                  <p className="text-[11px] text-[var(--mut)] mt-0.5">دوره گزارش: {report.periodLabel}</p>
                </div>
                <FileText className="h-4 w-4 text-[var(--pro-ink)]" />
              </div>

              <div className="divide-y divide-[var(--line)] text-xs">
                <div className="bg-[var(--surface)]/70 px-5 py-2 font-extrabold text-emerald-700 dark:text-emerald-400">
                  درآمدها به تفکیک سرفصل
                </div>
                {report.incomeByCategory.length === 0 ? (
                  <div className="px-5 py-3 text-[var(--mut)]">درآمدی در این دوره ثبت نشده است.</div>
                ) : (
                  report.incomeByCategory.map((row) => (
                    <div key={row.category} className="flex items-center justify-between gap-2 px-5 py-2.5">
                      <span className="text-[var(--ink)]">
                        {row.category}{' '}
                        <span className="text-[11px] text-[var(--mut)] tabular-nums">
                          ({toPersianDigits(row.count)} سند)
                        </span>
                      </span>
                      <span className="font-bold text-[var(--ink)] tabular-nums">{formatToman(row.amount)}</span>
                    </div>
                  ))
                )}
                <div className="flex items-center justify-between px-5 py-2.5 bg-[var(--bg-soft)] font-extrabold">
                  <span className="text-[var(--ink)]">جمع کل درآمد وصول‌شده</span>
                  <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatToman(totals.collectedIncome)}
                  </span>
                </div>

                <div className="bg-[var(--surface)]/70 px-5 py-2 font-extrabold text-rose-700 dark:text-rose-400">
                  هزینه‌های ثبت‌شده در صندوق
                </div>
                {report.expenseByCategory.length === 0 ? (
                  <div className="px-5 py-3 text-[var(--mut)]">هزینه‌ای در این دوره ثبت نشده است.</div>
                ) : (
                  report.expenseByCategory.map((row) => (
                    <div key={row.category} className="flex items-center justify-between gap-2 px-5 py-2.5">
                      <span className="text-[var(--ink)]">
                        {row.category}{' '}
                        <span className="text-[11px] text-[var(--mut)] tabular-nums">
                          ({toPersianDigits(row.count)} سند)
                        </span>
                      </span>
                      <span className="font-bold text-[var(--ink)] tabular-nums">{formatToman(row.amount)}</span>
                    </div>
                  ))
                )}
                <div className="flex items-center justify-between px-5 py-2.5 bg-[var(--bg-soft)] font-extrabold">
                  <span className="text-[var(--ink)]">جمع کل هزینه‌های ثبت‌شده</span>
                  <span className="text-rose-700 dark:text-rose-400 tabular-nums">
                    {formatToman(totals.recordedExpense)}
                  </span>
                </div>

                <div className="flex items-center justify-between px-5 py-3">
                  <span className="font-bold text-[var(--ink)]">تراز نقدی صندوق (درآمد − هزینه)</span>
                  <span className="font-extrabold tabular-nums text-[var(--ink)]">
                    {formatSignedToman(totals.cashNet)}
                  </span>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <span className="text-[var(--mut)]">کسر: مانده حقوق و پورسانت پرداخت‌نشده ({monthTitle})</span>
                  <span className="font-bold tabular-nums text-amber-700 dark:text-amber-400">
                    − {formatToman(totals.totalPayrollPending)}
                  </span>
                </div>
                <div className="flex items-center justify-between px-5 py-3.5 bg-[var(--pro-soft)] text-sm font-extrabold">
                  <span className="text-[var(--ink)]">سود عملیاتی خالص دوره</span>
                  <span className="tabular-nums text-[var(--pro-ink)]">
                    {formatSignedToman(totals.operatingNetAfterPayroll)}
                  </span>
                </div>
              </div>

              <div className="border-t border-[var(--line)] bg-[var(--bg-soft)]/50 px-5 py-3 text-[11px] text-[var(--mut)] leading-relaxed tabular-nums">
                اقلام آماری (بدون شمارش مضاعف در تراز نقدی): بهای تمام‌شده مواد مصرفی طبق کاردکس{' '}
                <strong className="text-[var(--ink)]">{formatToman(totals.consumablesUsedCost)}</strong> · ارزش موجودی
                فعلی انبار <strong className="text-[var(--ink)]">{formatToman(totals.inventoryStockValue)}</strong> ·
                مانده طلب از مشتریان <strong className="text-[var(--ink)]">{formatToman(totals.totalCustomerDebt)}</strong>
              </div>
            </section>

            {/* Right Column: Payment Methods + Analytics */}
            <div className="lg:col-span-5 space-y-5">
              <section className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-3.5">
                <h3 className="text-sm font-extrabold text-[var(--ink)]">تفکیک درآمد بر اساس روش پرداخت</h3>
                <div className="space-y-3">
                  {report.paymentMethods.map((pm) => {
                    const pct = pm.amount > 0 ? Math.round((pm.amount / maxMethodAmount) * 100) : 0;
                    return (
                      <div key={pm.method} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--ink)]">{METHOD_LABEL[pm.method]}</span>
                          <span className="text-[var(--mut)] tabular-nums">
                            {toPersianDigits(pm.count)} تراکنش ·{' '}
                            <strong className="text-[var(--ink)]">{formatToman(pm.amount)}</strong>
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--surface)] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pm.method === 'credit' ? 'bg-amber-500' : 'bg-[var(--primary)]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {analytics && (
                <>
                  <section className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
                    <h3 className="text-sm font-extrabold text-[var(--ink)]">خدمات پربازده سالن</h3>
                    {analytics.topServices.length === 0 ? (
                      <p className="text-xs text-[var(--mut)]">پس از ثبت نوبت‌ها رتبه‌بندی نمایش داده می‌شود.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {analytics.topServices.map((srv) => (
                          <div key={srv.title} className="space-y-1 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-[var(--ink)] truncate">{srv.title}</span>
                              <span className="text-[var(--mut)] tabular-nums shrink-0">
                                {toPersianDigits(srv.count)} نوبت · {formatToman(srv.revenue)}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-[var(--surface)] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[var(--primary)]"
                                style={{ width: `${Math.round((srv.revenue / maxServiceRev) * 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
                    <h3 className="text-sm font-extrabold text-[var(--ink)]">توزیع ساعات شلوغ سالن</h3>
                    <div className="grid grid-cols-4 gap-3 pt-1">
                      {analytics.hourlyDistribution.map((h) => {
                        const pct = Math.round((h.count / maxHourCount) * 100);
                        return (
                          <div key={h.slot} className="flex flex-col items-center gap-1.5 text-center">
                            <div className="h-20 w-full rounded-xl bg-[var(--surface)] flex items-end justify-center p-1.5">
                              <div
                                className="w-full rounded-lg bg-[var(--primary)]/85"
                                style={{ height: `${Math.max(12, pct)}%` }}
                              />
                            </div>
                            <div className="text-[11px] font-bold text-[var(--ink)]">{h.slot}</div>
                            <div className="text-[10px] text-[var(--mut)] tabular-nums">
                              {toPersianDigits(h.count)} نوبت
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Service Staff Performance (Strictly excludes support/receptionist) */}
      {tab === 'performance' && report && (
        <section className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
            <div>
              <h3 className="text-sm font-extrabold text-[var(--ink)]">
                عملکرد و درآمدزایی نیروهای سرویس‌دهنده · {monthTitle}
              </h3>
              <p className="text-[11px] text-[var(--mut)] mt-0.5">
                شامل نیروهای داخل سالن و همکاران آزاد ارائه‌دهنده خدمت. پرسنل اداری و منشی فقط در بخش حقوق و دستمزد
                محاسبه می‌شوند.
              </p>
            </div>
            {onOpenOperations && (
              <button
                type="button"
                onClick={onOpenOperations}
                className="text-xs font-bold text-[var(--pro-ink)] hover:underline whitespace-nowrap"
              >
                مدیریت پرسنل و قراردادها
              </button>
            )}
          </div>

          {report.serviceStaffPerformance.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-[var(--mut)]">
              هنوز نیروی سرویس‌دهنده‌ای برای این مرکز تعریف نشده است.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="bg-[var(--surface)] text-[var(--mut)]">
                  <tr>
                    <th className="px-4 py-3 text-start font-bold whitespace-nowrap">متخصص</th>
                    <th className="px-3 py-3 text-start font-bold whitespace-nowrap">نوبت‌ها</th>
                    <th className="px-3 py-3 text-start font-bold whitespace-nowrap">ساعت کارکرد</th>
                    <th className="px-3 py-3 text-start font-bold whitespace-nowrap">امتیاز</th>
                    <th className="px-3 py-3 text-start font-bold whitespace-nowrap">درآمد ایجادشده</th>
                    <th className="px-3 py-3 text-start font-bold whitespace-nowrap">کل استحقاق</th>
                    <th className="px-3 py-3 text-start font-bold whitespace-nowrap">مصرف مواد</th>
                    <th className="px-3 py-3 text-start font-bold whitespace-nowrap">سود خالص سالن</th>
                    <th className="px-4 py-3 text-start font-bold whitespace-nowrap">جزئیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {report.serviceStaffPerformance.map((row) => (
                    <tr key={row.staffId} className="hover:bg-[var(--bg-soft)]/50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5 min-w-[180px]">
                          <img
                            src={row.avatarUrl || '/avatars/avatar-f-1.svg'}
                            alt={row.name}
                            referrerPolicy="no-referrer"
                            className="h-9 w-9 rounded-full border border-[var(--line)] object-cover shrink-0 bg-[var(--surface)]"
                          />
                          <div className="min-w-0">
                            <div className="font-extrabold text-[var(--ink)] truncate">{row.name}</div>
                            <div className="text-[11px] text-[var(--mut)] truncate">
                              {row.title} · {row.employmentType === 'freelance' ? 'آزاد' : 'داخل سالن'} ·{' '}
                              <span
                                className={
                                  row.hasSelfProfile ? 'text-[var(--pro-ink)] font-semibold' : ''
                                }
                              >
                                {row.hasSelfProfile ? 'پروفایل فعال' : 'بدون موبایل ورود'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 tabular-nums whitespace-nowrap">
                        <div className="font-bold text-[var(--ink)]">
                          {toPersianDigits(row.completedBookingsCount)} انجام‌شده
                        </div>
                        <div className="text-[10px] text-[var(--mut)]">
                          {toPersianDigits(row.upcomingBookingsCount)} پیش‌رو
                        </div>
                      </td>
                      <td className="px-3 py-3 tabular-nums whitespace-nowrap text-[var(--ink)]">
                        {formatMinutesFa(row.workedMinutes)}
                      </td>
                      <td className="px-3 py-3 tabular-nums whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-bold text-[var(--ink)]">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {toPersianDigits(row.ratingAvg.toFixed(1))}
                        </span>
                      </td>
                      <td className="px-3 py-3 tabular-nums whitespace-nowrap font-bold text-[var(--ink)]">
                        {formatToman(row.serviceRevenue)}
                      </td>
                      <td className="px-3 py-3 tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-[var(--ink)]">{formatToman(row.netPayable)}</div>
                        <div className="text-[10px] text-[var(--mut)]">{COMP_LABEL[row.compensationType]}</div>
                      </td>
                      <td className="px-3 py-3 tabular-nums whitespace-nowrap text-[var(--mut)]">
                        {row.inventoryConsumableCost > 0 ? formatToman(row.inventoryConsumableCost) : '—'}
                      </td>
                      <td className="px-3 py-3 tabular-nums whitespace-nowrap font-extrabold">
                        <span
                          className={
                            row.salonNetContribution >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }
                        >
                          {formatSignedToman(row.salonNetContribution)}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPayslipRow(row)}
                          className="min-h-[32px] rounded-lg border border-[var(--line)] px-2.5 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--primary)]"
                        >
                          جزئیات و فیش
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Payroll & Settlement */}
      {tab === 'payroll' && report && totals && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[var(--line)] bg-[var(--bg-soft)] px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
              <span className="font-bold text-[var(--ink)]">دوره حقوق: {monthTitle}</span>
              <span className="text-[var(--mut)]">
                کل قابل پرداخت:{' '}
                <strong className="text-[var(--ink)]">{formatToman(totals.totalPayrollNetPayable)}</strong>
              </span>
              <span className="text-[var(--mut)]">
                پرداخت‌شده:{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">
                  {formatToman(totals.totalPayrollPaid)}
                </strong>
              </span>
              <span className="text-[var(--mut)]">
                مانده تسویه:{' '}
                <strong className="text-amber-700 dark:text-amber-400">
                  {formatToman(totals.totalPayrollPending)}
                </strong>
              </span>
            </div>
            {onOpenOperations && (
              <button
                type="button"
                onClick={onOpenOperations}
                className="text-xs font-extrabold text-[var(--pro-ink)] hover:underline whitespace-nowrap"
              >
                ویرایش حقوق و مدل قرارداد پرسنل
              </button>
            )}
          </div>

          <section className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
            <div className="border-b border-[var(--line)] px-4 py-3.5">
              <h3 className="text-sm font-extrabold text-[var(--ink)]">
                نیروهای سرویس‌دهنده ({toPersianDigits(report.serviceStaffPerformance.length)})
              </h3>
            </div>
            {renderPayrollTable(report.serviceStaffPerformance, false)}
          </section>

          <section className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
            <div className="border-b border-[var(--line)] px-4 py-3.5">
              <h3 className="text-sm font-extrabold text-[var(--ink)]">
                پرسنل اداری و پشتیبانی ({toPersianDigits(report.supportStaffPayroll.length)})
              </h3>
              <p className="text-[11px] text-[var(--mut)] mt-0.5">
                منشی، پذیرش و کادر پشتیبانی — فقط در لیست حقوق لحاظ می‌شوند و پروفایل تخصصی یا صف رزرو ندارند.
              </p>
            </div>
            {renderPayrollTable(report.supportStaffPayroll, true)}
          </section>
        </div>
      )}

      {/* TAB 4: Journal Ledger */}
      {tab === 'ledger' && report && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleAddLedger}
            className="lg:col-span-4 rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-3.5 print:hidden"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--ink)]">
              <Wallet className="h-4 w-4 text-[var(--pro-ink)]" />
              <span>ثبت سند جدید در صندوق</span>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface)] p-1">
              <button
                type="button"
                onClick={() => {
                  setLKind('income');
                  setLCategory(INCOME_CATEGORIES[0]);
                }}
                className={`rounded-lg py-2 text-xs font-bold transition-colors ${
                  lKind === 'income'
                    ? 'bg-[var(--card)] text-emerald-700 dark:text-emerald-400 shadow-sm'
                    : 'text-[var(--mut)]'
                }`}
              >
                درآمد
              </button>
              <button
                type="button"
                onClick={() => {
                  setLKind('expense');
                  setLCategory(EXPENSE_CATEGORIES[0]);
                }}
                className={`rounded-lg py-2 text-xs font-bold transition-colors ${
                  lKind === 'expense'
                    ? 'bg-[var(--card)] text-rose-700 dark:text-rose-400 shadow-sm'
                    : 'text-[var(--mut)]'
                }`}
              >
                هزینه
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ink)] mb-1">تاریخ سند (شمسی)</label>
              <JalaliDatePicker value={lDate} onChange={setLDate} className="w-full" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ink)] mb-1">سرفصل / دسته‌بندی</label>
              <select
                value={lCategory}
                onChange={(e) => setLCategory(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
              >
                {(lKind === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ink)] mb-1">شرح سند</label>
              <input
                type="text"
                required
                value={lTitle}
                onChange={(e) => setLTitle(e.target.value)}
                placeholder={lKind === 'expense' ? 'مثلاً: قبض برق یا خرید لوازم' : 'مثلاً: فروش سرم یا خدمت حضوری'}
                className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">مبلغ (تومان)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={lAmount}
                  onChange={(e) => setLAmount(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs tabular-nums text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">روش پرداخت</label>
                <select
                  value={lMethod}
                  onChange={(e) => setLMethod(e.target.value as PaymentMethod)}
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
                >
                  <option value="pos">کارتخوان</option>
                  <option value="card_transfer">کارت‌به‌کارت</option>
                  <option value="cash">نقدی</option>
                  {lKind === 'income' && <option value="credit">نسیه</option>}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ink)] mb-1">پرسنل مرتبط (اختیاری)</label>
              <select
                value={lStaffId}
                onChange={(e) => setLStaffId(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
              >
                <option value="">بدون انتساب به پرسنل</option>
                {allStaff.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.title})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={lClientName}
                onChange={(e) => setLClientName(e.target.value)}
                placeholder="نام مشتری (اختیاری)"
                className="h-10 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
              />
              <input
                type="text"
                value={lNote}
                onChange={(e) => setLNote(e.target.value)}
                placeholder="یادداشت (اختیاری)"
                className="h-10 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
              />
            </div>

            <button
              type="submit"
              disabled={savingLedger}
              className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] text-xs font-extrabold text-white hover:bg-[var(--acc-deep)] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{savingLedger ? 'در حال ثبت...' : 'ثبت سند در دفتر روزنامه'}</span>
            </button>
          </form>

          <section className="lg:col-span-8 rounded-[20px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] p-4 print:hidden">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--mut)]" />
                <input
                  type="search"
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="جستجوی شرح سند، سرفصل یا نام..."
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] ps-9 pe-3 text-xs text-[var(--ink)]"
                />
              </div>
              <div className="flex items-center gap-1 rounded-xl bg-[var(--surface)] p-1">
                {(
                  [
                    { id: 'all', label: 'همه' },
                    { id: 'income', label: 'درآمدها' },
                    { id: 'expense', label: 'هزینه‌ها' },
                  ] as const
                ).map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setLedgerKindFilter(k.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap ${
                      ledgerKindFilter === k.id
                        ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                        : 'text-[var(--mut)]'
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
              <select
                value={ledgerMethodFilter}
                onChange={(e) => setLedgerMethodFilter(e.target.value as 'all' | PaymentMethod)}
                aria-label="فیلتر روش پرداخت"
                className="h-10 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
              >
                <option value="all">همه روش‌ها</option>
                {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {METHOD_LABEL[m]}
                  </option>
                ))}
              </select>
            </div>

            {filteredLedger.length === 0 ? (
              <div className="px-6 py-12 text-center text-xs text-[var(--mut)]">
                سندی در این بازه و فیلتر یافت نشد.
              </div>
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {filteredLedger.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-[var(--bg-soft)]/50"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`mt-0.5 flex h-7 w-7 items-center justify-center rounded-lg shrink-0 ${
                          entry.kind === 'income'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                            : 'bg-rose-500/12 text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {entry.kind === 'income' ? (
                          <ArrowDownLeft className="h-3.5 w-3.5" />
                        ) : (
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--ink)] truncate">{entry.title}</div>
                        <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                          {entry.category} · {METHOD_LABEL[entry.method]} · {getJalaaliDayLabel(entry.date)}
                          {entry.staffName ? ` · ${entry.staffName}` : ''}
                          {entry.note ? ` · ${entry.note}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`font-extrabold tabular-nums whitespace-nowrap ${
                          entry.kind === 'income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {entry.kind === 'income' ? '+' : '−'} {formatToman(entry.amount)}
                      </span>
                      {confirmDeleteLedgerId === entry.id ? (
                        <div className="inline-flex items-center gap-1 print:hidden">
                          <button
                            type="button"
                            onClick={() => handleDeleteLedger(entry.id)}
                            className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-bold text-white"
                          >
                            حذف
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLedgerId(null)}
                            className="rounded-lg px-1.5 py-1 text-[10px] font-bold text-[var(--mut)]"
                          >
                            لغو
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteLedgerId(entry.id)}
                          aria-label="حذف سند"
                          className="text-[var(--mut)] hover:text-rose-600 print:hidden"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
      </div>

      {/* Payout Modal */}
      {payoutRow && (
        <div
          onClick={() => setPayoutRow(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitPayout}
            className="w-full max-w-md rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--ink)]">ثبت پرداخت · {payoutRow.name}</h3>
                <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                  بابت {monthTitle} · مانده فعلی: {formatToman(payoutRow.pendingAmount)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPayoutRow(null)}
                aria-label="بستن"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--mut)] hover:bg-[var(--surface)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ink)] mb-1">بابت</label>
              <select
                value={payKind}
                onChange={(e) => setPayKind(e.target.value as PayrollLedgerKind)}
                className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
              >
                {(Object.keys(PAYROLL_KIND_LABEL) as PayrollLedgerKind[]).map((k) => (
                  <option key={k} value={k}>
                    {PAYROLL_KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--ink)]">مبلغ پرداخت (تومان)</label>
              <input
                type="number"
                min={1}
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-sm font-extrabold tabular-nums text-[var(--ink)]"
              />
              <div className="flex flex-wrap gap-1.5">
                {payoutRow.pendingAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(payoutRow.pendingAmount))}
                    className="rounded-lg border border-[var(--line)] px-2.5 py-1 text-[11px] font-bold text-[var(--pro-ink)] tabular-nums"
                  >
                    کل مانده ({formatToman(payoutRow.pendingAmount)})
                  </button>
                )}
                {payoutRow.baseSalary > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPayKind('salary');
                      setPayAmount(String(payoutRow.baseSalary));
                    }}
                    className="rounded-lg border border-[var(--line)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink)] tabular-nums"
                  >
                    حقوق ثابت
                  </button>
                )}
                {payoutRow.earnedCommission > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPayKind('commission');
                      setPayAmount(String(payoutRow.earnedCommission));
                    }}
                    className="rounded-lg border border-[var(--line)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink)] tabular-nums"
                  >
                    پورسانت
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">روش پرداخت</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
                >
                  <option value="card_transfer">کارت‌به‌کارت</option>
                  <option value="pos">کارتخوان</option>
                  <option value="cash">نقدی</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">تاریخ پرداخت</label>
                <JalaliDatePicker value={payDate} onChange={setPayDate} className="w-full" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ink)] mb-1">یادداشت (اختیاری)</label>
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="شماره پیگیری یا توضیح واریز"
                className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] pt-3">
              <button
                type="button"
                onClick={() => setPayoutRow(null)}
                className="min-h-[40px] rounded-xl border border-[var(--line)] px-4 text-xs font-bold text-[var(--ink)]"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingPay}
                className="min-h-[40px] rounded-xl bg-[var(--primary)] px-5 text-xs font-extrabold text-white hover:bg-[var(--acc-deep)] disabled:opacity-50"
              >
                {savingPay ? 'در حال ثبت...' : 'ثبت سند پرداخت'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bonus / Deduction Modal */}
      {adjRow && (
        <div
          onClick={() => setAdjRow(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--ink)]">پاداش و کسور · {adjRow.name}</h3>
                <div className="text-[11px] text-[var(--mut)] mt-0.5">ماه {monthTitle}</div>
              </div>
              <button
                type="button"
                onClick={() => setAdjRow(null)}
                aria-label="بستن"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--mut)] hover:bg-[var(--surface)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitAdjustment} className="space-y-3">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface)] p-1">
                <button
                  type="button"
                  onClick={() => setAdjKind('bonus')}
                  className={`rounded-lg py-2 text-xs font-bold ${
                    adjKind === 'bonus'
                      ? 'bg-[var(--card)] text-emerald-700 dark:text-emerald-400 shadow-sm'
                      : 'text-[var(--mut)]'
                  }`}
                >
                  پاداش / اضافه
                </button>
                <button
                  type="button"
                  onClick={() => setAdjKind('deduction')}
                  className={`rounded-lg py-2 text-xs font-bold ${
                    adjKind === 'deduction'
                      ? 'bg-[var(--card)] text-rose-700 dark:text-rose-400 shadow-sm'
                      : 'text-[var(--mut)]'
                  }`}
                >
                  کسور / جریمه
                </button>
              </div>
              <input
                type="text"
                required
                value={adjTitle}
                onChange={(e) => setAdjTitle(e.target.value)}
                placeholder={adjKind === 'bonus' ? 'مثلاً: پاداش رضایت مشتریان' : 'مثلاً: کسر غیبت یا تأخیر'}
                className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
              />
              <input
                type="number"
                min={1}
                required
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                placeholder="مبلغ (تومان)"
                className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs tabular-nums text-[var(--ink)]"
              />
              <button
                type="submit"
                disabled={savingAdj}
                className="min-h-[40px] w-full rounded-xl bg-[var(--primary)] text-xs font-extrabold text-white hover:bg-[var(--acc-deep)] disabled:opacity-50"
              >
                {savingAdj ? 'در حال ثبت...' : adjKind === 'bonus' ? 'افزودن پاداش' : 'ثبت کسور'}
              </button>
            </form>

            <div className="border-t border-[var(--line)] pt-3 space-y-2 max-h-52 overflow-y-auto">
              <div className="text-xs font-bold text-[var(--ink)]">موارد ثبت‌شده این ماه</div>
              {adjRow.adjustments.length === 0 ? (
                <p className="text-[11px] text-[var(--mut)]">موردی برای این ماه ثبت نشده است.</p>
              ) : (
                adjRow.adjustments.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--ink)] truncate">{a.title}</div>
                      <div
                        className={`text-[11px] font-bold tabular-nums ${
                          a.kind === 'bonus'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {a.kind === 'bonus' ? '+' : '−'} {formatToman(a.amount)}
                      </div>
                    </div>
                    {confirmDeleteAdjId === a.id ? (
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteAdjustment(a.id)}
                          className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-bold text-white"
                        >
                          حذف
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAdjId(null)}
                          className="px-1.5 text-[10px] text-[var(--mut)]"
                        >
                          لغو
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAdjId(a.id)}
                        aria-label="حذف ردیف"
                        className="text-[var(--mut)] hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Printable Payslip & Performance Modal */}
      {payslipRow && (
        <div
          onClick={() => setPayslipRow(null)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 backdrop-blur-sm p-4 overflow-y-auto print:static print:inset-auto print:block print:overflow-visible print:bg-transparent print:p-0 print:backdrop-blur-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="my-6 w-full max-w-xl rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 space-y-4 shadow-2xl print:my-0 print:max-w-none print:rounded-none print:border-0 print:shadow-none"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <div className="text-[11px] font-bold text-[var(--pro-ink)]">{providerName}</div>
                <h3 className="text-base font-extrabold text-[var(--ink)] mt-0.5">
                  فیش حقوقی و خلاصه کارکرد · {monthTitle}
                </h3>
                <div className="text-xs text-[var(--mut)] mt-0.5">
                  {payslipRow.name} · {payslipRow.title} · {COMP_LABEL[payslipRow.compensationType]}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPayslipRow(null)}
                aria-label="بستن فیش"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--mut)] hover:bg-[var(--surface)] print:hidden"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {payslipRow.staffRole === 'service' && (
              <div className="grid grid-cols-3 gap-2.5 text-center text-xs tabular-nums">
                <div className="rounded-xl bg-[var(--surface)] p-3">
                  <div className="text-[11px] text-[var(--mut)]">نوبت انجام‌شده</div>
                  <div className="font-extrabold text-[var(--ink)] mt-0.5">
                    {toPersianDigits(payslipRow.completedBookingsCount)}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--surface)] p-3">
                  <div className="text-[11px] text-[var(--mut)]">ساعت کارکرد</div>
                  <div className="font-extrabold text-[var(--ink)] mt-0.5">
                    {formatMinutesFa(payslipRow.workedMinutes)}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--surface)] p-3">
                  <div className="text-[11px] text-[var(--mut)]">درآمد خدمات</div>
                  <div className="font-extrabold text-[var(--ink)] mt-0.5">
                    {formatToman(payslipRow.serviceRevenue)}
                  </div>
                </div>
              </div>
            )}

            <div className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] text-xs tabular-nums">
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-[var(--mut)]">حقوق ثابت ماهانه</span>
                <span className="font-bold text-[var(--ink)]">{formatToman(payslipRow.baseSalary)}</span>
              </div>
              {payslipRow.staffRole === 'service' && (
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-[var(--mut)]">
                    پورسانت ({toPersianDigits(payslipRow.commissionPct)}٪ از{' '}
                    {formatToman(payslipRow.serviceRevenue)})
                  </span>
                  <span className="font-bold text-[var(--ink)]">{formatToman(payslipRow.earnedCommission)}</span>
                </div>
              )}
              {payslipRow.adjustments
                .filter((a) => a.kind === 'bonus')
                .map((a) => (
                  <div key={a.id} className="flex justify-between px-4 py-2.5">
                    <span className="text-emerald-700 dark:text-emerald-400">پاداش: {a.title}</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      + {formatToman(a.amount)}
                    </span>
                  </div>
                ))}
              {payslipRow.adjustments
                .filter((a) => a.kind === 'deduction')
                .map((a) => (
                  <div key={a.id} className="flex justify-between px-4 py-2.5">
                    <span className="text-rose-700 dark:text-rose-400">کسور: {a.title}</span>
                    <span className="font-bold text-rose-700 dark:text-rose-400">− {formatToman(a.amount)}</span>
                  </div>
                ))}
              <div className="flex justify-between bg-[var(--bg-soft)] px-4 py-3 font-extrabold">
                <span className="text-[var(--ink)]">خالص قابل پرداخت</span>
                <span className="text-[var(--ink)]">{formatToman(payslipRow.netPayable)}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-[var(--mut)]">جمع پرداختی‌ها و مساعده‌ها</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                  − {formatToman(payslipRow.paidTotal)}
                </span>
              </div>
              <div className="flex justify-between bg-[var(--pro-soft)] px-4 py-3 text-sm font-extrabold">
                <span className="text-[var(--ink)]">مانده تسویه‌نشده</span>
                <span className="text-[var(--pro-ink)]">{formatToman(payslipRow.pendingAmount)}</span>
              </div>
            </div>

            {payslipRow.payments.length > 0 && (
              <div className="space-y-1.5 text-xs">
                <div className="font-bold text-[var(--ink)]">ریز پرداختی‌ها در {monthTitle}</div>
                <div className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)]">
                  {payslipRow.payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 px-3.5 py-2 tabular-nums">
                      <span className="text-[var(--mut)]">
                        {p.payrollKind ? PAYROLL_KIND_LABEL[p.payrollKind] : p.category} ·{' '}
                        {getJalaaliNumericDate(p.date)} · {METHOD_LABEL[p.method]}
                      </span>
                      <span className="font-bold text-[var(--ink)]">{formatToman(p.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] pt-3 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-extrabold text-white"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>چاپ فیش</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
