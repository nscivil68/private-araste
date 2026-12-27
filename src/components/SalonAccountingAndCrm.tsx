import { useState } from 'react';
import {
  BellRing,
  BookOpen,
  CalendarPlus,
  Check,
  Copy,
  Gift,
  History,
  MessageCircle,
  Plus,
  Sparkles,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { triggerNotificationFeedback } from '../lib/feedback';
import { formatToman, getJalaaliDateFull, getJalaaliDayLabel, toPersianDigits } from '../shared/fa';
import { formatJalaliBirthday } from '../shared/loyalty';
import type {
  AccountingReportResponse,
  CustomerDossier,
  LedgerEntry,
  ProviderCustomerOffer,
  ProviderService,
  ProviderStaff,
  SalonClient,
} from '../shared/types';
import { CustomerDossierSection } from './CustomerDossierSection';
import { JalaliDatePicker } from './JalaliDatePicker';
import { JalaliBirthdayFields } from './LoyaltyVisualCards';
import { SalonAccountingSuite } from './SalonAccountingSuite';

export interface AccountingSummary {
  todayIncome: number;
  todayExpense: number;
  todayNet: number;
  monthIncome: number;
  monthExpense: number;
  monthNet: number;
  totalCustomerDebt: number;
}

export interface RecallAlert {
  clientId: string;
  clientName: string;
  clientMobile: string;
  lastVisitDate: string;
  nextRecallDate: string;
  serviceTitle: string;
  loyaltyBalance: number;
}

export interface SalonAnalytics {
  profitMarginPct: number;
  repeatClientRatePct: number;
  noShowCount: number;
  lowStockCount: number;
  topServices: { title: string; count: number; revenue: number }[];
  hourlyDistribution: { slot: string; count: number }[];
  staffPayouts: {
    staffId: string;
    name: string;
    title: string;
    commissionPct: number;
    revenue: number;
    earnedCommission: number;
    paidCommission: number;
    pendingCommission: number;
  }[];
}

interface SalonAccountingAndCrmProps {
  mode: 'accounting' | 'crm';
  providerName?: string;
  cashbackPct?: number;
  ledger?: LedgerEntry[];
  summary: AccountingSummary;
  analytics?: SalonAnalytics;
  initialReport?: AccountingReportResponse | null;
  recallAlerts?: RecallAlert[];
  staff: ProviderStaff[];
  allStaff?: ProviderStaff[];
  clients: SalonClient[];
  services?: ProviderService[];
  vipOffers?: ProviderCustomerOffer[];
  onRefresh: () => void;
  onNotice: (type: 'ok' | 'err', text: string) => void;
  onBookClient: (client: SalonClient) => void;
  onOpenOperations?: () => void;
}

export function SalonAccountingAndCrm({
  mode,
  providerName = 'مرکز زیبایی آراسته',
  cashbackPct = 5,
  summary,
  analytics,
  initialReport,
  recallAlerts = [],
  staff,
  allStaff,
  clients,
  services = [],
  vipOffers = [],
  onRefresh,
  onNotice,
  onBookClient,
  onOpenOperations,
}: SalonAccountingAndCrmProps) {

  // CRM & Staff forms
  const [clientSearch, setClientSearch] = useState('');
  const [editingNotes, setEditingNotes] = useState<Record<string, string>>({});
  const [editingRecallDates, setEditingRecallDates] = useState<Record<string, string>>({});
  const [editingBirthdays, setEditingBirthdays] = useState<
    Record<string, { month: number | ''; day: number | ''; year: number | '' }>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cashbackInput, setCashbackInput] = useState<number>(cashbackPct);
  const [newClientName, setNewClientName] = useState('');
  const [newClientMobile, setNewClientMobile] = useState('');
  const [newClientNote, setNewClientNote] = useState('');
  const [newClientBday, setNewClientBday] = useState<{ month: number | ''; day: number | ''; year: number | '' }>({
    month: '',
    day: '',
    year: '',
  });
  const [staffName, setStaffName] = useState('');
  const [staffTitle, setStaffTitle] = useState('');
  const [staffPct, setStaffPct] = useState(35);

  // Client Dossier Modal & Club-Wide / Targeted VIP Discount Creator
  const [activeDossier, setActiveDossier] = useState<CustomerDossier | null>(null);
  const [dossierLoadingId, setDossierLoadingId] = useState<string | null>(null);
  const [vipScope, setVipScope] = useState<'club_all' | 'single'>('club_all');
  const [vipClientId, setVipClientId] = useState<string>(clients[0]?.id || '');
  const [vipServiceId, setVipServiceId] = useState<string>('any');
  const [vipDiscountPct, setVipDiscountPct] = useState<number>(15);
  const [vipValidDays, setVipValidDays] = useState<number>(30);
  const [vipMessage, setVipMessage] = useState<string>(
    'سپاس از همراهی شما؛ این تخفیف اختصاصی اعضای باشگاه برای رزرو بعدی در دسترس شماست.'
  );
  const [sendingVip, setSendingVip] = useState(false);

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/provider/mine/clients', {
        method: 'POST',
        body: JSON.stringify({
          name: newClientName,
          mobile: newClientMobile,
          notes: newClientNote,
          ...(newClientBday.month && newClientBday.day
            ? {
                birthMonth: Number(newClientBday.month),
                birthDay: Number(newClientBday.day),
                birthYear: newClientBday.year ? Number(newClientBday.year) : undefined,
              }
            : {}),
        }),
      });
      setNewClientName('');
      setNewClientMobile('');
      setNewClientNote('');
      setNewClientBday({ month: '', day: '', year: '' });
      onNotice('ok', 'پرونده جدید مشتری ایجاد شد.');
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ثبت پرونده');
    }
  };

  const handleSaveClientDetails = async (cli: SalonClient) => {
    const notes = editingNotes[cli.id] !== undefined ? editingNotes[cli.id] : cli.notes;
    const nextRecallDate = editingRecallDates[cli.id] !== undefined ? editingRecallDates[cli.id] : cli.nextRecallDate;
    const editedBday = editingBirthdays[cli.id];
    const bdayPayload = editedBday
      ? editedBday.month && editedBday.day
        ? {
            birthMonth: Number(editedBday.month),
            birthDay: Number(editedBday.day),
            birthYear: editedBday.year ? Number(editedBday.year) : undefined,
          }
        : { birthMonth: null, birthDay: null, birthYear: null }
      : {};
    try {
      await apiFetch(`/provider/mine/clients/${cli.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ notes, nextRecallDate, ...bdayPayload }),
      });
      onNotice('ok', 'تغییرات پرونده مشتری ذخیره شد.');
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'ذخیره تغییرات ناموفق بود.');
    }
  };

  const handleSettleDebt = async (client: SalonClient) => {
    try {
      await apiFetch(`/provider/mine/clients/${client.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ settleDebtAmount: client.debtAmount, method: 'pos' }),
      });
      onNotice('ok', `بدهی ${client.name} تسویه شد و در صندوق ثبت گردید.`);
      onRefresh();
    } catch {
      // ignore
    }
  };

  const handleSaveCashbackPct = async () => {
    try {
      await apiFetch('/provider/mine', {
        method: 'PATCH',
        body: JSON.stringify({ cashbackPct: cashbackInput }),
      });
      onNotice('ok', `نرخ اعتبار برگشتی مشتریان روی ${toPersianDigits(cashbackInput)}٪ تنظیم شد.`);
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات');
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/provider/mine/staff', {
        method: 'POST',
        body: JSON.stringify({ name: staffName, title: staffTitle, commissionPct: staffPct }),
      });
      setStaffName('');
      setStaffTitle('');
      onNotice('ok', 'همکار جدید به فهرست پرسنل سالن اضافه شد.');
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در افزودن پرسنل');
    }
  };

  const handleOpenClientDossier = async (cliId: string) => {
    setDossierLoadingId(cliId);
    try {
      const res = await apiFetch<{ dossier: CustomerDossier }>(`/provider/mine/clients/${cliId}/dossier`);
      setActiveDossier(res.dossier);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در دریافت پرونده سوابق مشتری');
    } finally {
      setDossierLoadingId(null);
    }
  };

  const handleSendClubVipOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vipScope === 'single' && !vipClientId) {
      onNotice('err', 'لطفاً مشتری مورد نظر را انتخاب کنید.');
      return;
    }
    setSendingVip(true);
    try {
      const res = await apiFetch<{ createdCount: number; offers: ProviderCustomerOffer[] }>(
        '/provider/mine/vip-offers',
        {
          method: 'POST',
          body: JSON.stringify({
            targetScope: vipScope,
            clientId: vipScope === 'single' ? vipClientId : undefined,
            serviceId: vipServiceId === 'any' ? undefined : vipServiceId,
            discountPct: vipDiscountPct,
            validDays: vipValidDays,
            message: vipMessage,
          }),
        }
      );
      triggerNotificationFeedback('ok');
      onNotice(
        'ok',
        vipScope === 'club_all'
          ? `تخفیف اختصاصی ${toPersianDigits(vipDiscountPct)}٪ برای ${toPersianDigits(res.createdCount)} عضو باشگاه مشتریان صادر شد.`
          : `کد تخفیف ${res.offers[0]?.code || ''} (${toPersianDigits(vipDiscountPct)}٪) برای مشتری ارسال شد.`
      );
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در صدور تخفیف باشگاه');
    } finally {
      setSendingVip(false);
    }
  };

  const buildRecallMessage = (alert: RecallAlert) => {
    const creditLine =
      alert.loyaltyBalance > 0
        ? ` همچنین مبلغ ${formatToman(alert.loyaltyBalance)} اعتبار هدیه در کیف پول شما نزد ما فعال است.`
        : '';
    return `سلام ${alert.clientName} عزیز؛ از ${providerName} پیام می‌دهیم. وقت «${alert.serviceTitle}» شما فرارسیده است.${creditLine} برای هماهنگی ساعت مراجعه پاسخ دهید.`;
  };

  const handleCopyRecallMessage = async (alert: RecallAlert) => {
    try {
      await navigator.clipboard.writeText(buildRecallMessage(alert));
      setCopiedId(alert.clientId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const buildSafeWhatsAppUrl = (mobile: string, text: string): string | null => {
    const cleaned = mobile.replace(/\D/g, '');
    if (!/^09\d{9}$/.test(cleaned)) return null;
    return `https://wa.me/98${cleaned.slice(1)}?text=${encodeURIComponent(text)}`;
  };

  if (mode === 'accounting') {
    return (
      <SalonAccountingSuite
        providerName={providerName}
        allStaff={allStaff || staff}
        initialReport={initialReport}
        summary={summary}
        analytics={analytics}
        onRefresh={onRefresh}
        onNotice={onNotice}
        onOpenOperations={onOpenOperations}
      />
    );
  }

  // CRM, Recall Alerts & Loyalty Wallet Mode
  const filteredClients = clients.filter(
    (c) => !clientSearch.trim() || `${c.name} ${c.mobile}`.includes(clientSearch.trim())
  );

  return (
    <div className="space-y-6">
      {/* Smart Recall & Retention Alerts */}
      {recallAlerts.length > 0 && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
              <BellRing className="h-4 w-4 text-[#E8457F]" />
              <span>یادآور بازگشت مشتریان ({toPersianDigits(recallAlerts.length)} مشتری در نوبت پیگیری)</span>
            </div>
            <span className="text-[11px] text-[var(--mut)]">پیام آماده را کپی کنید یا مستقیم در واتساپ بفرستید</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recallAlerts.map((alert) => {
              const waUrl = buildSafeWhatsAppUrl(alert.clientMobile, buildRecallMessage(alert));
              const isCopied = copiedId === alert.clientId;
              return (
                <div
                  key={alert.clientId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-bold text-[var(--ink)] truncate">
                      {alert.clientName} · {toPersianDigits(alert.clientMobile)}
                    </div>
                    <div className="text-[11px] text-[var(--mut)] truncate">
                      {alert.serviceTitle} · آخرین مراجعه: {getJalaaliDayLabel(alert.lastVisitDate)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyRecallMessage(alert)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ink)] whitespace-nowrap"
                    >
                      {isCopied ? <Check className="h-3 w-3 text-[#1F9D6B]" /> : <Copy className="h-3 w-3" />}
                      <span>{isCopied ? 'کپی شد' : 'کپی پیام'}</span>
                    </button>
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#1F9D6B] px-2.5 py-1.5 text-[11px] font-semibold text-white whitespace-nowrap"
                      >
                        <MessageCircle className="h-3 w-3" />
                        <span>واتساپ</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
              <BookOpen className="h-4 w-4 text-[#E8457F]" />
              <span>پرونده مراجعه‌کنندگان سالن و یادداشت‌های تخصصی</span>
            </div>
            <input
              type="search"
              value={clientSearch}
              onChange={(e) => setClientSearch(e.target.value)}
              placeholder="جستجوی نام یا موبایل مشتری..."
              className="w-60 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 text-xs"
            />
          </div>

          <div className="space-y-3">
            {filteredClients.map((cli) => {
              const noteVal = editingNotes[cli.id] !== undefined ? editingNotes[cli.id] : cli.notes;
              const recallVal =
                editingRecallDates[cli.id] !== undefined ? editingRecallDates[cli.id] : cli.nextRecallDate || '';
              return (
                <div key={cli.id} className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={cli.avatarUrl || '/avatars/avatar-f-1.svg'}
                        alt={cli.name}
                        className="h-11 w-11 rounded-full border border-[var(--line)] object-cover shrink-0 bg-[var(--surface)]"
                      />
                      <div>
                        <div className="text-sm font-bold text-[var(--ink)]">{cli.name}</div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--mut)] mt-0.5 tabular-nums">
                          <span>{toPersianDigits(cli.mobile)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{toPersianDigits(cli.visitsCount)} مراجعه</span>
                          <span aria-hidden="true">·</span>
                          <span>کل پرداختی: {formatToman(cli.totalSpent)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#1F9D6B] font-medium">
                            کیف پول وفاداری: {formatToman(cli.loyaltyBalance || 0)}
                          </span>
                          {(cli.noShowCount || 0) > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#D97706] font-medium">
                                عدم حضور: {toPersianDigits(cli.noShowCount || 0)} بار
                              </span>
                            </>
                          )}
                          {cli.birthMonth && cli.birthDay && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[var(--pro)] font-medium">
                                تولد: {formatJalaliBirthday(cli.birthMonth, cli.birthDay, cli.birthYear)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {cli.debtAmount > 0 && (
                        <button
                          type="button"
                          onClick={() => handleSettleDebt(cli)}
                          className="rounded-xl border border-[#D97706]/40 bg-[#D97706]/10 px-3 py-1.5 text-xs font-semibold text-[#D97706] tabular-nums"
                        >
                          تسویه بدهی ({formatToman(cli.debtAmount)})
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={dossierLoadingId === cli.id}
                        onClick={() => handleOpenClientDossier(cli.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#9C42B8]/40 bg-[#9C42B8]/5 px-3 py-1.5 text-xs font-semibold text-[#9C42B8] hover:bg-[#9C42B8]/10 disabled:opacity-50"
                      >
                        <History className="h-3.5 w-3.5" />
                        <span>{dossierLoadingId === cli.id ? 'در حال دریافت...' : 'سوابق و هدیه VIP'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onBookClient(cli)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[#E8457F]"
                      >
                        <CalendarPlus className="h-3.5 w-3.5 text-[#E8457F]" />
                        <span>نوبت جدید</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={noteVal}
                      onChange={(e) => setEditingNotes((prev) => ({ ...prev, [cli.id]: e.target.value }))}
                      placeholder="فرمول رنگ مو، درجه لیزر یا یادداشت پوستی مشتری..."
                      className="sm:col-span-7 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                    />
                    <JalaliDatePicker
                      value={recallVal}
                      onChange={(val) => setEditingRecallDates((prev) => ({ ...prev, [cli.id]: val }))}
                      allowClear
                      placeholder="یادآور مراجعه (شمسی)"
                      title="تاریخ یادآور مراجعه بعدی"
                      className="sm:col-span-3"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveClientDetails(cli)}
                      className="sm:col-span-2 rounded-xl bg-[var(--ink)] px-3 py-2 text-xs font-semibold text-[var(--card)] whitespace-nowrap"
                    >
                      ذخیره
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-[var(--mut)] shrink-0">تاریخ تولد (شمسی):</span>
                    <div className="w-60">
                      <JalaliBirthdayFields
                        idPrefix={`cli-bday-${cli.id}`}
                        compact
                        month={editingBirthdays[cli.id]?.month ?? cli.birthMonth ?? ''}
                        day={editingBirthdays[cli.id]?.day ?? cli.birthDay ?? ''}
                        year={editingBirthdays[cli.id]?.year ?? cli.birthYear ?? ''}
                        onChange={(next) => setEditingBirthdays((prev) => ({ ...prev, [cli.id]: next }))}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Add Client + VIP Service Discount Creator + Loyalty Cashback + Manage Staff */}
        <div className="lg:col-span-4 space-y-5">
          {/* VIP Service Discount Creator (Single Client or Full Salon Club) */}
          <form
            onSubmit={handleSendClubVipOffer}
            className="rounded-2xl border border-[#9C42B8]/35 bg-[#9C42B8]/5 p-5 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[#9C42B8]">
              <Gift className="h-4 w-4" />
              <span>ارسال تخفیف اختصاصی به باشگاه یا مشتری</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--card)] p-1 border border-[var(--line)]">
              <button
                type="button"
                onClick={() => setVipScope('club_all')}
                className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                  vipScope === 'club_all' ? 'bg-[#9C42B8] text-white' : 'text-[var(--mut)]'
                }`}
              >
                کل باشگاه ({toPersianDigits(clients.length)})
              </button>
              <button
                type="button"
                onClick={() => setVipScope('single')}
                className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                  vipScope === 'single' ? 'bg-[#E8457F] text-white' : 'text-[var(--mut)]'
                }`}
              >
                یک مشتری خاص
              </button>
            </div>

            {vipScope === 'single' && (
              <select
                value={vipClientId}
                onChange={(e) => setVipClientId(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--ink)]"
              >
                <option value="">انتخاب مشتری...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({toPersianDigits(c.mobile)})
                  </option>
                ))}
              </select>
            )}

            <select
              value={vipServiceId}
              onChange={(e) => setVipServiceId(e.target.value)}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--ink)]"
            >
              <option value="any">همه خدمات مرکز</option>
              {services.map((srv) => (
                <option key={srv.id} value={srv.id}>
                  {srv.title}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={vipDiscountPct}
                onChange={(e) => setVipDiscountPct(Number(e.target.value))}
                className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs tabular-nums"
              >
                {[10, 15, 20, 25, 30, 40].map((pct) => (
                  <option key={pct} value={pct}>
                    {toPersianDigits(pct)}٪ تخفیف
                  </option>
                ))}
              </select>
              <select
                value={vipValidDays}
                onChange={(e) => setVipValidDays(Number(e.target.value))}
                className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs tabular-nums"
              >
                <option value={14}>اعتبار ۱۴ روز</option>
                <option value={30}>اعتبار ۳۰ روز</option>
                <option value={60}>اعتبار ۶۰ روز</option>
              </select>
            </div>

            <input
              type="text"
              value={vipMessage}
              onChange={(e) => setVipMessage(e.target.value)}
              placeholder="پیام اختصاصی..."
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs"
            />

            <button
              type="submit"
              disabled={sendingVip}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl brand-gradient py-2.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{sendingVip ? 'در حال ارسال...' : 'ارسال کد تخفیف VIP'}</span>
            </button>

            {vipOffers.length > 0 && (
              <div className="border-t border-[var(--line)] pt-2.5 space-y-1.5 max-h-44 overflow-y-auto">
                <div className="text-[11px] font-bold text-[var(--ink)]">
                  کدهای تخفیف صادرشده ({toPersianDigits(vipOffers.length)})
                </div>
                {vipOffers.slice(0, 6).map((of) => (
                  <div
                    key={of.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[var(--card)] px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--ink)] truncate">
                        <span className="font-mono-tabular text-[#9C42B8]">{of.code}</span> · {of.clientName}
                      </div>
                      <div className="text-[10px] text-[var(--mut)] truncate">
                        {toPersianDigits(of.discountPct)}٪ روی {of.serviceTitle} ·{' '}
                        {getJalaaliDateFull(of.expiresAt)}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 font-semibold ${
                        of.status === 'active' ? 'text-[#1F9D6B]' : 'text-[var(--mut)]'
                      }`}
                    >
                      {of.status === 'active' ? 'فعال' : 'مصرف‌شده'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </form>

          <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
              <Wallet className="h-4 w-4 text-[#1F9D6B]" />
              <span>تنظیم اعتبار برگشتی باشگاه (Cashback)</span>
            </div>
            <p className="text-[11px] text-[var(--mut)]">
              بعد از هر تسویه نقدی یا کارتخوان، این درصد به‌عنوان اعتبار هدیه فقط برای خرج در همین مرکز به کیف پول مشتری اضافه می‌شود.
            </p>
            <div className="flex gap-2">
              <input
                type="number"
                min={0}
                max={25}
                value={cashbackInput}
                onChange={(e) => setCashbackInput(Number(e.target.value))}
                className="w-24 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
              />
              <button
                type="button"
                onClick={handleSaveCashbackPct}
                className="flex-1 rounded-xl border border-[#1F9D6B] py-2 text-xs font-semibold text-[#1F9D6B] hover:bg-[#1F9D6B]/10"
              >
                ذخیره نرخ ({toPersianDigits(cashbackInput)}٪)
              </button>
            </div>
          </div>

          <form onSubmit={handleAddClient} className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
              <Plus className="h-4 w-4 text-[#E8457F]" />
              <span>ایجاد پرونده مشتری جدید</span>
            </div>
            <input
              type="text"
              required
              value={newClientName}
              onChange={(e) => setNewClientName(e.target.value)}
              placeholder="نام و نام خانوادگی"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
            />
            <input
              type="tel"
              dir="ltr"
              value={newClientMobile}
              onChange={(e) => setNewClientMobile(e.target.value)}
              placeholder="0912..."
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
            />
            <input
              type="text"
              value={newClientNote}
              onChange={(e) => setNewClientNote(e.target.value)}
              placeholder="یادداشت پرونده (اختیاری)"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
            />
            <div className="space-y-1">
              <label className="block text-[11px] text-[var(--mut)]">تاریخ تولد شمسی (برای یادآور ۷ روز قبل)</label>
              <JalaliBirthdayFields
                idPrefix="new-cli-bday"
                compact
                month={newClientBday.month}
                day={newClientBday.day}
                year={newClientBday.year}
                onChange={setNewClientBday}
              />
            </div>
            <button type="submit" className="w-full rounded-xl brand-gradient py-2.5 text-xs font-semibold text-white">
              ثبت پرونده
            </button>
          </form>

          <form onSubmit={handleAddStaff} className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
              <Users className="h-4 w-4 text-[#3B6FF0]" />
              <span>افزودن همکار / متخصص سالن</span>
            </div>
            <input
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="نام متخصص"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={staffTitle}
                onChange={(e) => setStaffTitle(e.target.value)}
                placeholder="تخصص (مثلاً: ناخن)"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              />
              <input
                type="number"
                min={0}
                max={90}
                value={staffPct}
                onChange={(e) => setStaffPct(Number(e.target.value))}
                placeholder="پورسانت ٪"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl border border-[var(--line)] py-2.5 text-xs font-semibold text-[var(--ink)] hover:border-[#E8457F]"
            >
              افزودن به تیم سالن
            </button>
          </form>
        </div>
      </div>

      {/* Client Full Dossier Modal */}
      {activeDossier && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="my-6 w-full max-w-3xl rounded-2xl border border-[var(--line)] bg-[var(--card)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <div className="text-base font-bold text-[var(--ink)]">
                پرونده جامع و تاریخچه خدمات {activeDossier.name}
              </div>
              <button
                type="button"
                onClick={() => setActiveDossier(null)}
                aria-label="بستن پرونده مشتری"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--mut)] hover:bg-[var(--surface)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <CustomerDossierSection
              dossier={activeDossier}
              services={services}
              onOfferCreated={() => {
                if (activeDossier.crmClientId) {
                  handleOpenClientDossier(activeDossier.crmClientId);
                }
                onRefresh();
              }}
              onNotice={onNotice}
            />
          </div>
        </div>
      )}
    </div>
  );
}
