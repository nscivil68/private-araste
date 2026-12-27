import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  CreditCard,
  FileText,
  HeartHandshake,
  Lock,
  Minus,
  Plus,
  Printer,
  Receipt,
  Save,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { triggerNotificationFeedback } from '../lib/feedback';
import { BOOKING_STATUS_LABEL, formatToman, getJalaaliDateFull, getJalaaliDayLabel, toPersianDigits } from '../shared/fa';
import type {
  AftercareCard,
  Booking,
  BookingInvoiceItem,
  CustomerDossier,
  PaymentMethod,
  ProviderService,
} from '../shared/types';
import { AftercareEditorPanel } from './AftercareEditorPanel';
import { CustomerDossierSection } from './CustomerDossierSection';

interface BookingDetailsModalProps {
  booking: Booking | null;
  providerName: string;
  services?: ProviderService[];
  justConfirmed?: boolean;
  initialDossier?: CustomerDossier | null;
  onClose: () => void;
  onSaved: (updated: Booking) => void;
  onNotice: (type: 'ok' | 'err', text: string) => void;
}

const METHOD_OPTIONS: { id: PaymentMethod; label: string }[] = [
  { id: 'pos', label: 'کارتخوان' },
  { id: 'card_transfer', label: 'کارت‌به‌کارت' },
  { id: 'cash', label: 'نقدی' },
  { id: 'credit', label: 'نسیه' },
];

export function BookingDetailsModal({
  booking,
  providerName,
  services = [],
  justConfirmed = false,
  initialDossier = null,
  onClose,
  onSaved,
  onNotice,
}: BookingDetailsModalProps) {
  const [internalNote, setInternalNote] = useState('');
  const [items, setItems] = useState<BookingInvoiceItem[]>([]);
  const [discount, setDiscount] = useState(0);
  const [discountPctInput, setDiscountPctInput] = useState<number>(0);

  // Center services dropdown selector state
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [isCustomMode, setIsCustomMode] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newQty, setNewQty] = useState(1);
  const [newPrice, setNewPrice] = useState(0);

  // Direct settlement state
  const [showSettlePanel, setShowSettlePanel] = useState(false);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('pos');
  const [useLoyaltyWallet, setUseLoyaltyWallet] = useState(false);

  const [saving, setSaving] = useState(false);
  const [dossier, setDossier] = useState<CustomerDossier | null>(initialDossier);
  const [loadingDossier, setLoadingDossier] = useState(false);
  const [aftercareCard, setAftercareCard] = useState<AftercareCard | null>(null);
  const [showAftercareEditor, setShowAftercareEditor] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const fetchBookingDossier = (bookingId: string) => {
    setLoadingDossier(true);
    apiFetch<{ booking: Booking; customerDossier?: CustomerDossier; aftercareCard?: AftercareCard | null }>(
      `/provider/mine/bookings/${bookingId}`
    )
      .then((res) => {
        if (res.customerDossier) setDossier(res.customerDossier);
        setAftercareCard(res.aftercareCard || null);
        if (res.booking?.internalNote !== undefined) {
          setInternalNote(res.booking.internalNote || '');
        }
      })
      .catch(() => {})
      .finally(() => setLoadingDossier(false));
  };

  useEffect(() => {
    if (!booking) return;
    setInternalNote(booking.internalNote || '');
    setDiscount(booking.invoiceDiscount || 0);
    setDiscountPctInput(0);
    setDossier(initialDossier);
    setAftercareCard(null);
    setShowAftercareEditor(false);
    setDropdownOpen(false);
    setSelectedServiceId('');
    setIsCustomMode(false);
    setNewTitle('');
    setNewQty(1);
    setNewPrice(0);
    setShowSettlePanel(false);
    setSettleMethod('pos');
    setUseLoyaltyWallet(false);
    if (booking.invoiceItems && booking.invoiceItems.length > 0) {
      setItems(booking.invoiceItems);
    } else {
      setItems([
        {
          id: `item-main-${booking.id}`,
          title: booking.serviceTitle,
          qty: 1,
          unitPrice: booking.priceSnapshot,
        },
      ]);
    }
    fetchBookingDossier(booking.id);
  }, [booking?.id, initialDossier]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    if (dropdownOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [dropdownOpen]);

  if (!booking) return null;

  const activeServices = services.filter((s) => s.isActive !== false);
  const subtotal = items.reduce((s, item) => s + item.qty * item.unitPrice, 0);
  const safeDiscount = Math.min(subtotal, Math.max(0, discount));
  const invoiceTotal = Math.max(0, subtotal - safeDiscount);
  const depositPaid = booking.depositAmount || 0;
  const availableLoyalty = Math.max(0, dossier?.loyaltyBalance || 0);
  const remainingBeforeLoyalty = Math.max(0, invoiceTotal - depositPaid - (booking.loyaltyUsed || 0));
  const loyaltyDeduction =
    booking.paymentStatus === 'paid'
      ? 0
      : useLoyaltyWallet
      ? Math.min(availableLoyalty, remainingBeforeLoyalty)
      : 0;
  const remainingDue = Math.max(0, remainingBeforeLoyalty - loyaltyDeduction);

  const handleSelectCatalogService = (srv: ProviderService) => {
    setIsCustomMode(false);
    setSelectedServiceId(srv.id);
    setNewTitle(srv.title);
    setNewPrice(srv.priceMin);
    setNewQty(1);
    setDropdownOpen(false);
  };

  const handleSelectCustomMode = () => {
    setIsCustomMode(true);
    setSelectedServiceId('custom');
    setNewTitle('');
    setNewPrice(250000);
    setNewQty(1);
    setDropdownOpen(false);
  };

  const handleAddItem = () => {
    const titleToAdd = newTitle.trim();
    if (!titleToAdd) return;
    const qtyToAdd = Math.max(1, newQty);
    const priceToAdd = Math.max(0, newPrice);

    setItems((prev) => {
      const existingIdx = prev.findIndex(
        (it) => it.title === titleToAdd && it.unitPrice === priceToAdd
      );
      if (existingIdx >= 0) {
        return prev.map((it, idx) =>
          idx === existingIdx ? { ...it, qty: it.qty + qtyToAdd } : it
        );
      }
      return [
        ...prev,
        {
          id: `item-${Date.now().toString(36)}`,
          title: titleToAdd,
          qty: qtyToAdd,
          unitPrice: priceToAdd,
        },
      ];
    });
    setSelectedServiceId('');
    setIsCustomMode(false);
    setNewTitle('');
    setNewQty(1);
    setNewPrice(0);
  };

  const handleUpdateQty = (id: string, delta: number) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, qty: Math.max(1, it.qty + delta) } : it))
    );
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleApplyDiscountPct = (pct: number) => {
    const clampedPct = Math.max(0, Math.min(100, pct));
    setDiscountPctInput(clampedPct);
    setDiscount(Math.round((subtotal * clampedPct) / 100));
  };

  const handleDiscountAmountChange = (val: number) => {
    const clamped = Math.max(0, Math.min(subtotal, val));
    setDiscount(clamped);
    setDiscountPctInput(subtotal > 0 ? Math.round((clamped / subtotal) * 100) : 0);
  };

  const handleSaveDetails = async (issueInvoice: boolean) => {
    setSaving(true);
    try {
      const res = await apiFetch<{ booking: Booking }>(`/provider/mine/bookings/${booking.id}/details`, {
        method: 'PATCH',
        body: JSON.stringify({
          internalNote,
          invoiceItems: items,
          invoiceDiscount: safeDiscount,
          issueInvoice,
        }),
      });
      onNotice(
        'ok',
        issueInvoice
          ? 'یادداشت داخلی و فاکتور نوبت با موفقیت ثبت و صادر شد.'
          : 'یادداشت داخلی نوبت ذخیره شد.'
      );
      onSaved(res.booking);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ذخیره جزئیات نوبت');
    } finally {
      setSaving(false);
    }
  };

  const handleSettleInvoice = async () => {
    if (items.length === 0) return;
    setSaving(true);
    try {
      await apiFetch<{ booking: Booking }>(`/provider/mine/bookings/${booking.id}/details`, {
        method: 'PATCH',
        body: JSON.stringify({
          internalNote,
          invoiceItems: items,
          invoiceDiscount: safeDiscount,
          issueInvoice: true,
        }),
      });
      const settleRes = await apiFetch<{ booking: Booking; earnedCashback: number }>(
        `/provider/mine/bookings/${booking.id}/settle`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount: invoiceTotal,
            method: settleMethod,
            useLoyaltyAmount: loyaltyDeduction,
          }),
        }
      );
      triggerNotificationFeedback('ok');
      onNotice(
        'ok',
        settleRes.earnedCashback > 0
          ? `فاکتور به جمع کل ${formatToman(invoiceTotal)} تسویه شد و ${formatToman(settleRes.earnedCashback)} اعتبار وفاداری به مشتری تعلق گرفت.`
          : `فاکتور به جمع کل ${formatToman(invoiceTotal)} در صندوق تسویه و ثبت شد.`
      );
      setShowSettlePanel(false);
      fetchBookingDossier(booking.id);
      onSaved(settleRes.booking);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در تسویه نهایی فاکتور');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadInvoiceCsv = () => {
    const safeCell = (val: string | number) => {
      const s = String(val).replace(/"/g, '""');
      const guarded = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${guarded}"`;
    };
    const header = ['شماره فاکتور', 'مراجعه کننده', 'شرح ردیف', 'تعداد', 'مبلغ واحد (تومان)', 'جمع ردیف'];
    const rows = items.map((it) => [
      safeCell(booking.invoiceNo || booking.id),
      safeCell(booking.customerName),
      safeCell(it.title),
      safeCell(it.qty),
      safeCell(it.unitPrice),
      safeCell(it.qty * it.unitPrice),
    ]);
    rows.push(['', '', safeCell('تخفیف فاکتور'), '', '', safeCell(-safeDiscount)]);
    rows.push(['', '', safeCell('جمع کل فاکتور'), '', '', safeCell(invoiceTotal)]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-${booking.invoiceNo || booking.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const canSettleHere =
    booking.paymentStatus !== 'paid' && booking.status !== 'cancelled' && booking.status !== 'rejected';

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="my-6 w-full max-w-3xl rounded-2xl border border-[var(--line)] bg-[var(--card)] p-6 space-y-5 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-base font-bold text-[var(--ink)]">
              <FileText className="h-5 w-5 text-[#E8457F]" />
              <span>پرونده مشتری، جزئیات نوبت و فاکتور</span>
              {booking.invoiceNo && (
                <>
                  <span aria-hidden="true" className="text-[var(--mut)] font-normal">·</span>
                  <span className="text-xs font-mono-tabular text-[#3B6FF0]">{booking.invoiceNo}</span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--mut)] tabular-nums">
              <span className="font-semibold text-[var(--ink)]">{booking.serviceTitle}</span>
              <span aria-hidden="true">·</span>
              <span>{getJalaaliDayLabel(booking.date)} ساعت {toPersianDigits(booking.startTime)}</span>
              <span aria-hidden="true">·</span>
              <span>{BOOKING_STATUS_LABEL[booking.status]}</span>
              {booking.vipOfferCode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#1F9D6B] font-semibold">با کد VIP: {booking.vipOfferCode}</span>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن جزئیات نوبت"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--mut)] hover:bg-[var(--surface)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Full Customer Profile, Avatar, Service Visit History & VIP Offer Sender */}
        {loadingDossier && !dossier ? (
          <div className="h-32 animate-pulse rounded-2xl bg-[var(--surface)]" />
        ) : dossier ? (
          <CustomerDossierSection
            dossier={dossier}
            bookingId={booking.id}
            services={services}
            justConfirmed={justConfirmed}
            onOfferCreated={() => {
              fetchBookingDossier(booking.id);
              onSaved(booking);
            }}
            onNotice={onNotice}
          />
        ) : null}

        {/* Booking Meta */}
        {(booking.staffName || booking.note) && (
          <div className="rounded-xl bg-[var(--surface)] p-3.5 text-xs space-y-1">
            {booking.staffName && (
              <div className="text-[var(--ink)]">
                <span className="text-[var(--mut)]">متخصص انجام‌دهنده: </span>
                <strong>{booking.staffName}</strong>
              </div>
            )}
            {booking.note && (
              <div className="text-[var(--mut)]">
                یادداشت مشتری/پذیرش: <span className="text-[var(--ink)]">{booking.note}</span>
              </div>
            )}
          </div>
        )}

        {/* Section 1: Provider-Only Internal Note */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink)]">
              <Lock className="h-3.5 w-3.5 text-[#D97706]" />
              <span>یادداشت داخلی مرکز (محرمانه پرسنل و پزشک)</span>
            </label>
            <span className="text-[11px] text-[var(--mut)]">برای مشتری نمایش داده نمی‌شود</span>
          </div>
          <textarea
            rows={2}
            value={internalNote}
            onChange={(e) => setInternalNote(e.target.value)}
            placeholder="مثلاً: فرمول رنگ ترکیبی، درجه شات لیزر، حساسیت پوستی یا نکات پیگیری جلسه بعد..."
            className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-xs text-[var(--ink)]"
          />
          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveDetails(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[#E8457F] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5 text-[#E8457F]" />
              <span>ذخیره یادداشت داخلی</span>
            </button>
          </div>
        </div>

        {/* Section 1.5: Customer-Facing Aftercare Card & Beauty Formula (strictly separate from private note) */}
        <div className="space-y-3 border-t border-[var(--line)] pt-4">
          <button
            type="button"
            onClick={() => setShowAftercareEditor((v) => !v)}
            className="flex w-full items-center justify-between gap-2 text-start cursor-pointer"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink)]">
              <HeartHandshake className="h-4 w-4 text-[var(--pro)]" />
              <span>کارت مراقبت بعد از خدمت و فرمول زیبایی (ارسال برای مشتری)</span>
              {aftercareCard && (
                <span className="rounded-md bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)] px-2 py-0.5 text-[10px] font-bold">
                  ثبت‌شده
                </span>
              )}
            </div>
            <ChevronDown
              className={`h-4 w-4 text-[var(--mut)] transition-transform ${showAftercareEditor ? 'rotate-180' : ''}`}
            />
          </button>

          {showAftercareEditor && (
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg-soft)] p-4">
              <AftercareEditorPanel
                bookingId={booking.id}
                initialCard={aftercareCard}
                customerName={booking.customerName}
                customerMobile={booking.customerMobile || ''}
                serviceId={booking.serviceId}
                serviceTitle={booking.serviceTitle}
                staffId={booking.staffId}
                onSaved={(savedCard) => {
                  setAftercareCard(savedCard);
                  setShowAftercareEditor(false);
                  onNotice('ok', 'کارت مراقبت و فرمول زیبایی برای مشتری ثبت و ارسال شد.');
                }}
                onCancel={() => setShowAftercareEditor(false)}
                onError={(msg) => onNotice('err', msg)}
              />
            </div>
          )}
        </div>

        {/* Section 2: Invoice Builder */}
        <div className="space-y-3 border-t border-[var(--line)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink)]">
              <Receipt className="h-4 w-4 text-[#1F9D6B]" />
              <span>پیش‌نمایش فاکتور و افزودن خدمات مرکز ({providerName})</span>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              {booking.paymentStatus === 'paid' && (
                <span className="inline-flex items-center gap-1 font-semibold text-[#1F9D6B]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>تسویه‌شده در صندوق</span>
                </span>
              )}
              {booking.invoiceIssuedAt && (
                <span className="text-[#3B6FF0] tabular-nums">
                  صادرشده در {getJalaaliDateFull(booking.invoiceIssuedAt)}
                </span>
              )}
            </div>
          </div>

          {/* Existing Items Table */}
          <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
            <table className="w-full text-start text-xs">
              <thead className="bg-[var(--surface)] text-[var(--mut)]">
                <tr>
                  <th className="p-2.5 text-start">شرح خدمت</th>
                  <th className="p-2.5 text-start">تعداد</th>
                  <th className="p-2.5 text-start">مبلغ واحد</th>
                  <th className="p-2.5 text-start">جمع ردیف</th>
                  <th className="p-2.5 text-start">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="p-2.5 font-medium text-[var(--ink)]">{it.title}</td>
                    <td className="p-2.5">
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-1.5 py-0.5 tabular-nums">
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(it.id, -1)}
                          aria-label="کاهش تعداد"
                          className="text-[var(--mut)] hover:text-[var(--ink)]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[16px] text-center font-semibold text-[var(--ink)]">
                          {toPersianDigits(it.qty)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(it.id, 1)}
                          aria-label="افزایش تعداد"
                          className="text-[var(--mut)] hover:text-[var(--ink)]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                    <td className="p-2.5 tabular-nums text-[var(--mut)]">{formatToman(it.unitPrice)}</td>
                    <td className="p-2.5 tabular-nums font-semibold text-[var(--ink)]">
                      {formatToman(it.qty * it.unitPrice)}
                    </td>
                    <td className="p-2.5">
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(it.id)}
                        aria-label="حذف ردیف"
                        className="text-[var(--mut)] hover:text-[#D64545]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Add Service via Center Catalog Dropdown (Auto-Populates Price) */}
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)]/60 p-3 space-y-2.5">
            <div className="text-[11px] font-semibold text-[var(--ink)]">
              افزودن خدمت جدید به فاکتور (انتخاب از لیست خدمات مرکز و درج خودکار تعرفه)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
              {/* Clickable Dropdown of All Center Services */}
              <div ref={dropdownRef} className="relative sm:col-span-6">
                <button
                  type="button"
                  onClick={() => setDropdownOpen((o) => !o)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs text-start hover:border-[#E8457F] transition-colors"
                >
                  <span className={newTitle ? 'font-semibold text-[var(--ink)] truncate' : 'text-[var(--mut)] truncate'}>
                    {isCustomMode
                      ? 'قلم یا خدمت دلخواه (تایپ دستی)'
                      : newTitle
                      ? newTitle
                      : `انتخاب خدمت از لیست خدمات مرکز (${toPersianDigits(activeServices.length)} خدمت)...`}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[var(--mut)] shrink-0 transition-transform ${
                      dropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {dropdownOpen && (
                  <div className="absolute inset-x-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border border-[var(--line)] bg-[var(--card)] shadow-xl divide-y divide-[var(--line)]">
                    {activeServices.length === 0 ? (
                      <div className="p-3 text-xs text-[var(--mut)]">خدمتی برای این مرکز ثبت نشده است.</div>
                    ) : (
                      activeServices.map((srv) => {
                        const isPicked = selectedServiceId === srv.id;
                        return (
                          <button
                            key={srv.id}
                            type="button"
                            onClick={() => handleSelectCatalogService(srv)}
                            className={`flex w-full items-center justify-between gap-3 px-3 py-2.5 text-start text-xs transition-colors hover:bg-[#E8457F]/5 ${
                              isPicked ? 'bg-[#E8457F]/10' : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[var(--ink)] truncate">{srv.title}</div>
                              <div className="text-[11px] text-[var(--mut)] tabular-nums">
                                مدت: {toPersianDigits(srv.durationMin)} دقیقه
                              </div>
                            </div>
                            <span className="font-bold text-[#E8457F] tabular-nums shrink-0">
                              {formatToman(srv.priceMin)}
                            </span>
                          </button>
                        );
                      })
                    )}
                    <button
                      type="button"
                      onClick={handleSelectCustomMode}
                      className="flex w-full items-center justify-between px-3 py-2 text-start text-[11px] font-semibold text-[#3B6FF0] hover:bg-[var(--surface)]"
                    >
                      <span>+ افزودن مورد متفرقه / قلم مصرفی خارج از لیست</span>
                    </button>
                  </div>
                )}

                {isCustomMode && (
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="عنوان قلم مصرفی یا خدمت را بنویسید..."
                    className="mt-2 w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--ink)]"
                  />
                )}
              </div>

              <div className="sm:col-span-2">
                <input
                  type="number"
                  min={1}
                  value={newQty}
                  onChange={(e) => setNewQty(Math.max(1, Number(e.target.value)))}
                  aria-label="تعداد"
                  title="تعداد"
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-2.5 py-2 text-xs font-mono-tabular text-[var(--ink)]"
                />
              </div>

              <div className="sm:col-span-2">
                <input
                  type="number"
                  min={0}
                  value={newPrice}
                  onChange={(e) => setNewPrice(Math.max(0, Number(e.target.value)))}
                  aria-label="قیمت واحد (تومان)"
                  placeholder="قیمت (تومان)"
                  title="قیمت خدمت (تومان)"
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-2.5 py-2 text-xs font-mono-tabular text-[var(--ink)]"
                />
              </div>

              <button
                type="button"
                disabled={!newTitle.trim()}
                onClick={handleAddItem}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl brand-gradient px-3 py-2 text-xs font-semibold text-white disabled:opacity-45 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>افزودن</span>
              </button>
            </div>
          </div>

          {/* Discount & Grand Total Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 text-xs">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="font-semibold text-[var(--ink)]">اعمال تخفیف روی فاکتور</label>
                <span className="text-[11px] text-[var(--mut)] tabular-nums">
                  {discountPctInput > 0 ? `معادل ${toPersianDigits(discountPctInput)}٪` : 'بدون تخفیف'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[0, 5, 10, 15, 20, 30].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => handleApplyDiscountPct(pct)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors ${
                      discountPctInput === pct
                        ? 'border-[#E8457F] bg-[#E8457F] text-white'
                        : 'border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:border-[#E8457F]'
                    }`}
                  >
                    {pct === 0 ? '۰٪' : `${toPersianDigits(pct)}٪`}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-[11px] text-[var(--mut)] mb-1">یا مبلغ تخفیف دلخواه (تومان)</label>
                <input
                  type="number"
                  min={0}
                  max={subtotal}
                  value={discount}
                  onChange={(e) => handleDiscountAmountChange(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-mono-tabular text-[var(--ink)]"
                />
              </div>
            </div>

            <div className="flex flex-col justify-between space-y-2 tabular-nums">
              <div className="space-y-1.5">
                <div className="flex justify-between text-[var(--mut)]">
                  <span>جمع کل خدمات ({toPersianDigits(items.reduce((s, i) => s + i.qty, 0))} ردیف):</span>
                  <span>{formatToman(subtotal)}</span>
                </div>
                {safeDiscount > 0 && (
                  <div className="flex justify-between text-[#D64545] font-medium">
                    <span>تخفیف اعمال‌شده:</span>
                    <span>−{formatToman(safeDiscount)}</span>
                  </div>
                )}
              </div>

              <div className="border-t border-[var(--line)] pt-2.5 space-y-1.5">
                <div className="flex justify-between items-center font-extrabold text-[var(--ink)] text-base">
                  <span>جمع کل فاکتور:</span>
                  <span>{formatToman(invoiceTotal)}</span>
                </div>
                {depositPaid > 0 && (
                  <div className="flex justify-between text-[#3B6FF0]">
                    <span>بیعانه دریافت‌شده قبلی:</span>
                    <span>−{formatToman(depositPaid)}</span>
                  </div>
                )}
                {loyaltyDeduction > 0 && (
                  <div className="flex justify-between text-[#1F9D6B]">
                    <span>کسر از کیف پول مشتری:</span>
                    <span>−{formatToman(loyaltyDeduction)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-[#1F9D6B] text-sm">
                  <span>{booking.paymentStatus === 'paid' ? 'وضعیت پرداخت:' : 'مبلغ نهایی قابل تسویه:'}</span>
                  <span>{booking.paymentStatus === 'paid' ? 'تسویه کامل انجام شد' : formatToman(remainingDue)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Direct Settlement Drawer inside Invoice Footer */}
          {canSettleHere && showSettlePanel && (
            <div className="rounded-xl border border-[#1F9D6B]/40 bg-[#1F9D6B]/5 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#1F9D6B] flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4" />
                  <span>تسویه جمع کل فاکتور ({formatToman(remainingDue)}) و ثبت در صندوق</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowSettlePanel(false)}
                  className="text-[var(--mut)] hover:text-[var(--ink)]"
                >
                  انصراف
                </button>
              </div>

              {availableLoyalty > 0 && (
                <label className="flex items-center justify-between gap-2 rounded-xl border border-[#1F9D6B]/30 bg-[var(--card)] px-3 py-2 cursor-pointer">
                  <span className="flex items-center gap-2 text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={useLoyaltyWallet}
                      onChange={(e) => setUseLoyaltyWallet(e.target.checked)}
                      className="accent-[#1F9D6B]"
                    />
                    <span>کسر از کیف پول وفاداری مشتری (موجودی: {formatToman(availableLoyalty)})</span>
                  </span>
                  <Wallet className="h-4 w-4 text-[#1F9D6B]" />
                </label>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {METHOD_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSettleMethod(m.id)}
                    className={`rounded-xl border py-2 text-xs font-semibold transition-colors ${
                      settleMethod === m.id
                        ? 'border-[#1F9D6B] bg-[#1F9D6B] text-white'
                        : 'border-[var(--line)] bg-[var(--card)] text-[var(--ink)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={saving || items.length === 0}
                onClick={handleSettleInvoice}
                className="w-full rounded-xl bg-[#1F9D6B] py-2.5 text-xs font-bold text-white hover:opacity-95 disabled:opacity-50 tabular-nums"
              >
                {saving
                  ? 'در حال ثبت تسویه...'
                  : `تأیید و تسویه نهایی فاکتور (${formatToman(remainingDue)})`}
              </button>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadInvoiceCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[#3B6FF0]"
              >
                <FileText className="h-3.5 w-3.5 text-[#3B6FF0]" />
                <span>دانلود فاکتور (CSV)</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[#E8457F]"
              >
                <Printer className="h-3.5 w-3.5 text-[#E8457F]" />
                <span>چاپ فاکتور</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving || items.length === 0}
                onClick={() => handleSaveDetails(true)}
                className="rounded-xl border border-[#E8457F] px-4 py-2 text-xs font-semibold text-[#E8457F] hover:bg-[#E8457F]/5 disabled:opacity-50"
              >
                {saving ? 'در حال ثبت...' : booking.invoiceNo ? 'بروزرسانی فاکتور' : 'صدور پیش‌فاکتور'}
              </button>
              {canSettleHere && !showSettlePanel && (
                <button
                  type="button"
                  disabled={saving || items.length === 0}
                  onClick={() => setShowSettlePanel(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl brand-gradient px-5 py-2 text-xs font-semibold text-white disabled:opacity-50 tabular-nums"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>تسویه جمع کل ({formatToman(remainingDue)})</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
