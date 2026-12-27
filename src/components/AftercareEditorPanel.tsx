import React, { useEffect, useState } from 'react';
import { Check, Plus, Save, Sparkles, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { toPersianDigits } from '../shared/fa';
import { AFTERCARE_PRESETS, type AftercarePreset } from '../shared/loyalty';
import type { AftercareCard } from '../shared/types';

interface AftercareEditorPanelProps {
  bookingId?: string;
  initialCard?: AftercareCard | null;
  customerName?: string;
  customerMobile?: string;
  serviceId?: string;
  serviceTitle?: string;
  staffId?: string;
  onSaved: (card: AftercareCard) => void;
  onCancel?: () => void;
  onError?: (msg: string) => void;
  allowClientInput?: boolean;
}

export function AftercareEditorPanel({
  bookingId,
  initialCard,
  customerName = '',
  customerMobile = '',
  serviceId,
  serviceTitle = '',
  staffId,
  onSaved,
  onCancel,
  onError,
  allowClientInput = false,
}: AftercareEditorPanelProps) {
  const [clientName, setClientName] = useState(initialCard?.customerName || customerName);
  const [clientMobile, setClientMobile] = useState(initialCard?.customerMobile || customerMobile);
  const [srvTitle, setSrvTitle] = useState(initialCard?.serviceTitle || serviceTitle);
  const [title, setTitle] = useState(initialCard?.title || '');
  const [durationLabel, setDurationLabel] = useState(initialCard?.durationLabel || 'تا ۷۲ ساعت آینده');
  const [dos, setDos] = useState<string[]>(initialCard?.dos || []);
  const [donts, setDonts] = useState<string[]>(initialCard?.donts || []);
  const [newDo, setNewDo] = useState('');
  const [newDont, setNewDont] = useState('');
  const [beautyFormula, setBeautyFormula] = useState(initialCard?.beautyFormula || '');
  const [productsRecommended, setProductsRecommended] = useState(initialCard?.productsRecommended || '');
  const [nextVisitDays, setNextVisitDays] = useState<string>(
    initialCard?.nextVisitDays ? String(initialCard.nextVisitDays) : ''
  );
  const [extraNote, setExtraNote] = useState(initialCard?.extraNote || '');
  const [formulaPlaceholder, setFormulaPlaceholder] = useState(
    'مثلاً: کد رنگ، درجه انرژی لیزر، نوع ژل یا محصولات مصرفی این جلسه (برای مشتری نمایش داده می‌شود)'
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialCard) {
      setClientName(initialCard.customerName);
      setClientMobile(initialCard.customerMobile);
      setSrvTitle(initialCard.serviceTitle);
      setTitle(initialCard.title);
      setDurationLabel(initialCard.durationLabel);
      setDos(initialCard.dos);
      setDonts(initialCard.donts);
      setBeautyFormula(initialCard.beautyFormula || '');
      setProductsRecommended(initialCard.productsRecommended || '');
      setNextVisitDays(initialCard.nextVisitDays ? String(initialCard.nextVisitDays) : '');
      setExtraNote(initialCard.extraNote || '');
    } else if (customerName) {
      setClientName(customerName);
      setClientMobile(customerMobile);
      setSrvTitle(serviceTitle);
    }
  }, [initialCard, customerName, customerMobile, serviceTitle]);

  const applyPreset = (preset: AftercarePreset) => {
    setTitle(preset.title);
    setDurationLabel(preset.durationLabel);
    setDos([...preset.dos]);
    setDonts([...preset.donts]);
    setNextVisitDays(String(preset.nextVisitDays));
    setFormulaPlaceholder(preset.formulaPlaceholder);
    if (!srvTitle) setSrvTitle(preset.label);
  };

  const addDo = () => {
    const val = newDo.trim();
    if (!val || dos.length >= 15) return;
    setDos((prev) => [...prev, val]);
    setNewDo('');
  };

  const addDont = () => {
    const val = newDont.trim();
    if (!val || donts.length >= 15) return;
    setDonts((prev) => [...prev, val]);
    setNewDont('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onError?.('عنوان کارت مراقبت را وارد کنید یا یکی از الگوهای آماده را انتخاب کنید.');
      return;
    }
    if (allowClientInput && !clientName.trim()) {
      onError?.('نام مشتری را وارد کنید.');
      return;
    }
    setSaving(true);
    try {
      const endpoint = bookingId
        ? `/provider/mine/bookings/${bookingId}/aftercare`
        : '/provider/mine/loyalty/aftercare';
      const payload = {
        id: initialCard?.id,
        bookingId,
        customerName: clientName.trim(),
        customerMobile: clientMobile.trim(),
        serviceId,
        serviceTitle: srvTitle.trim() || serviceTitle,
        staffId,
        title: title.trim(),
        durationLabel: durationLabel.trim() || 'تا ۷۲ ساعت آینده',
        dos,
        donts,
        beautyFormula: beautyFormula.trim(),
        productsRecommended: productsRecommended.trim(),
        nextVisitDays: nextVisitDays ? Number(nextVisitDays) : undefined,
        extraNote: extraNote.trim(),
      };
      const res = await apiFetch<{ card: AftercareCard }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onSaved(res.card);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'ذخیره کارت مراقبت با خطا مواجه شد.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--pro)]';

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-xl bg-[var(--surface)] px-3 py-2 text-[11px] text-[var(--mut)]">
        این کارت به همراه فرمول زیبایی به‌صورت مستقیم در بخش <strong className="text-[var(--ink)]">«مراقبت و پرونده»</strong> مشتری نمایش داده می‌شود و کاملاً جدا از یادداشت محرمانه داخلی سالن است.
      </div>

      {/* Quick Presets */}
      <div>
        <div className="text-[11px] font-bold text-[var(--mut)] mb-2 flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-[var(--pro)]" />
          انتخاب الگوی آماده با یک کلیک
        </div>
        <div className="flex flex-wrap gap-1.5">
          {AFTERCARE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className="rounded-xl border border-[var(--line)] bg-[var(--card)] hover:bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {allowClientInput && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            placeholder="نام مشتری *"
            className={inputCls}
            required
          />
          <input
            type="tel"
            dir="ltr"
            value={clientMobile}
            onChange={(e) => setClientMobile(e.target.value)}
            placeholder="0912..."
            className={`${inputCls} text-right`}
          />
          <input
            type="text"
            value={srvTitle}
            onChange={(e) => setSrvTitle(e.target.value)}
            placeholder="نام خدمت انجام‌شده"
            className={inputCls}
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">عنوان کارت مراقبت *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="مثلاً: مراقبت‌های بعد از هیدروفیشال"
            className={inputCls}
            required
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">بازه مراقبت</label>
          <input
            type="text"
            value={durationLabel}
            onChange={(e) => setDurationLabel(e.target.value)}
            placeholder="تا ۷۲ ساعت آینده"
            className={inputCls}
          />
        </div>
      </div>

      {/* Dos & Donts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="space-y-2">
          <label className="block text-[11px] font-bold text-[var(--status-ok-ink)]">
            بایدها و توصیه‌ها ({toPersianDigits(dos.length)})
          </label>
          <div className="space-y-1.5">
            {dos.map((item, idx) => (
              <div
                key={`${idx}-${item.slice(0, 12)}`}
                className="flex items-start justify-between gap-2 rounded-xl bg-[var(--status-ok-bg)]/55 px-2.5 py-1.5 text-xs text-[var(--ink)]"
              >
                <span className="flex items-start gap-1.5 min-w-0">
                  <Check className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[var(--status-ok-ink)]" />
                  <span className="leading-relaxed">{item}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setDos((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-[var(--mut)] hover:text-[var(--danger)] shrink-0 p-0.5 cursor-pointer"
                  aria-label="حذف توصیه"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={newDo}
              onChange={(e) => setNewDo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addDo();
                }
              }}
              placeholder="افزودن توصیه جدید..."
              className={inputCls}
            />
            <button
              type="button"
              onClick={addDo}
              className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--card)] hover:bg-[var(--surface)] text-[var(--ink)] cursor-pointer"
              aria-label="افزودن به بایدها"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-[11px] font-bold text-[var(--status-err-ink)]">
            نبایدها و پرهیزها ({toPersianDigits(donts.length)})
          </label>
          <div className="space-y-1.5">
            {donts.map((item, idx) => (
              <div
                key={`${idx}-${item.slice(0, 12)}`}
                className="flex items-start justify-between gap-2 rounded-xl bg-[var(--status-err-bg)]/55 px-2.5 py-1.5 text-xs text-[var(--ink)]"
              >
                <span className="flex items-start gap-1.5 min-w-0">
                  <X className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[var(--status-err-ink)]" />
                  <span className="leading-relaxed">{item}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setDonts((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-[var(--mut)] hover:text-[var(--danger)] shrink-0 p-0.5 cursor-pointer"
                  aria-label="حذف پرهیز"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={newDont}
              onChange={(e) => setNewDont(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addDont();
                }
              }}
              placeholder="افزودن مورد پرهیز..."
              className={inputCls}
            />
            <button
              type="button"
              onClick={addDont}
              className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--card)] hover:bg-[var(--surface)] text-[var(--ink)] cursor-pointer"
              aria-label="افزودن به نبایدها"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Beauty Formula & Products */}
      <div>
        <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">
          فرمول زیبایی ثبت‌شده در پرونده مشتری (قابل مشاهده برای مشتری)
        </label>
        <input
          type="text"
          value={beautyFormula}
          onChange={(e) => setBeautyFormula(e.target.value)}
          placeholder={formulaPlaceholder}
          className={inputCls}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">محصولات مراقبتی پیشنهادی</label>
          <input
            type="text"
            value={productsRecommended}
            onChange={(e) => setProductsRecommended(e.target.value)}
            placeholder="مثلاً: سرم هیالورونیک، ضدآفتاب SPF50 فاقد چربی"
            className={inputCls}
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">زمان پیشنهادی جلسه بعد (روز)</label>
          <input
            type="number"
            min={1}
            max={365}
            dir="ltr"
            value={nextVisitDays}
            onChange={(e) => setNextVisitDays(e.target.value)}
            placeholder="مثلاً 28"
            className={`${inputCls} text-center tabular-nums`}
          />
        </div>
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">توضیح تکمیلی متخصص</label>
        <textarea
          rows={2}
          value={extraNote}
          onChange={(e) => setExtraNote(e.target.value)}
          placeholder="نکته پایانی یا علامت هشدار که مشتری باید بداند..."
          className={inputCls}
        />
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="h-10 rounded-xl border border-[var(--line)] bg-[var(--card)] hover:bg-[var(--surface)] px-4 text-xs font-bold text-[var(--ink)] whitespace-nowrap cursor-pointer"
          >
            انصراف
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-[var(--pro)] text-white hover:opacity-95 disabled:opacity-60 px-4 text-xs font-bold whitespace-nowrap cursor-pointer"
        >
          <Save className="h-4 w-4" />
          {saving ? 'در حال ارسال...' : initialCard ? 'به‌روزرسانی و ارسال به مشتری' : 'ثبت و ارسال کارت مراقبت'}
        </button>
      </div>
    </form>
  );
}
