import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Globe,
  Instagram,
  MapPin,
  MessageCircle,
  Phone,
  Play,
  Send,
  Star,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { getSafeExternalUrl, isSafeMediaUrl } from '../lib/studioHelpers';
import {
  getSafeVideoEmbedUrl,
  resolveDynamicTags,
  type StudioDynamicContext,
} from '../lib/studioProCatalog';
import { formatToman, toPersianDigits } from '../shared/fa';
import type { CmsBlock, Product, PublicProviderCard } from '../shared/types';
import { BeforeAfterSlider } from './BeforeAfterSlider';
import { StudioDynamicIcon } from './StudioBlockRenderer';

export interface ProWidgetSurface {
  className: string;
  inline: CSSProperties;
  isDarkSurface: boolean;
  mutedClass: string;
  tone: { btn: string; btnSecondary: string; subCard: string };
}

interface StudioProWidgetProps {
  block: CmsBlock;
  surf: ProWidgetSurface;
  maxW: string;
  visibilityClass: string;
  centered: boolean;
  isPreview?: boolean;
  viewportOverride?: 'desktop' | 'tablet' | 'mobile';
  dynamicContext?: StudioDynamicContext;
  pageKey?: string;
  onAction?: (action: string) => void;
  onOpenProvider?: (providerId: string) => void;
}

function s(val: string | number | boolean | undefined, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function n(val: string | number | boolean | undefined, fallback: number): number {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

function triggerLink(action: string, isPreview?: boolean, onAction?: (a: string) => void) {
  if (isPreview || !action || action === 'none') return;
  if (action.startsWith('url:')) {
    const ext = getSafeExternalUrl(action);
    if (ext && onAction) onAction(`url:${ext}`);
    return;
  }
  onAction?.(action);
}

/* ==================== FORM BUILDER ==================== */

function ProFormWidget({
  block,
  surf,
  maxW,
  visibilityClass,
  centered,
  isPreview,
  viewportOverride,
  dynamicContext,
  pageKey,
}: StudioProWidgetProps) {
  const fields = block.items || [];
  const [values, setValues] = useState<Record<string, string>>({});
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const heading = resolveDynamicTags(s(block.props.heading, block.title), dynamicContext);
  const subtitle = resolveDynamicTags(s(block.props.subtitle), dynamicContext);
  const submitLabel = resolveDynamicTags(s(block.props.submitLabel, 'ارسال فرم'), dynamicContext);
  const successMessage = resolveDynamicTags(
    s(block.props.successMessage, 'اطلاعات شما با موفقیت ثبت شد.'),
    dynamicContext
  );
  const formId = s(block.props.formId, block.id);
  const cols = n(block.props.columns, 2);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isPreview) {
      setSubmitted(true);
      return;
    }
    setError(null);
    const payloadFields: { label: string; value: string }[] = [];
    for (const f of fields) {
      const fType = f.fieldType || 'text';
      const val = fType === 'checkbox' ? (checks[f.id] ? 'بله' : '') : (values[f.id] || '').trim();
      if (f.required && !val) {
        setError(`لطفاً فیلد «${f.title}» را تکمیل کنید.`);
        return;
      }
      if (val) payloadFields.push({ label: f.title || 'فیلد', value: val });
    }
    if (payloadFields.length === 0) {
      setError('لطفاً حداقل یک فیلد را تکمیل کنید.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/studio/forms/${encodeURIComponent(formId)}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          formTitle: heading || block.title,
          pageKey: pageKey || 'site',
          fields: payloadFields,
        }),
      });
      setSubmitted(true);
      setValues({});
      setChecks({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارسال فرم. دوباره تلاش کنید.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls = surf.isDarkSurface
    ? 'w-full rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder:text-white/55 focus:border-white focus:outline-none'
    : 'w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-xs sm:text-sm text-[var(--ink)] placeholder:text-[var(--mut)] focus:border-[var(--primary)] focus:outline-none';

  return (
    <section className={`relative overflow-hidden ${maxW} ${visibilityClass} ${surf.className} space-y-4`} style={surf.inline}>
      {(heading || subtitle) && (
        <div className={centered ? 'text-center mx-auto max-w-xl' : ''}>
          {heading && <h2 className="text-base sm:text-xl font-extrabold text-balance">{heading}</h2>}
          {subtitle && <p className={`mt-1 text-xs sm:text-sm leading-relaxed ${surf.mutedClass}`}>{subtitle}</p>}
        </div>
      )}

      {submitted ? (
        <div className={`rounded-xl p-5 text-center space-y-2 ${surf.tone.subCard}`}>
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
          <p className="text-sm font-bold">{successMessage}</p>
          <button
            type="button"
            onClick={() => setSubmitted(false)}
            className={`mt-1 text-xs font-semibold underline ${surf.mutedClass}`}
          >
            ارسال پاسخ جدید
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div
            className={`grid gap-3 ${
              viewportOverride === 'mobile' || cols === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
            }`}
          >
            {fields.map((f) => {
              const fType = f.fieldType || 'text';
              const spanFull = fType === 'textarea' || fType === 'checkbox' ? 'sm:col-span-2' : '';
              const options = (f.options || '')
                .split(/[,،]/)
                .map((o) => o.trim())
                .filter(Boolean);
              return (
                <div key={f.id} className={`space-y-1 ${spanFull}`}>
                  {fType !== 'checkbox' && (
                    <label className="block text-xs font-semibold">
                      {f.title}
                      {f.required && <span className="text-rose-500 ms-0.5">*</span>}
                    </label>
                  )}
                  {fType === 'textarea' ? (
                    <textarea
                      rows={3}
                      placeholder={f.body}
                      value={values[f.id] || ''}
                      onChange={(e) => setValues((p) => ({ ...p, [f.id]: e.target.value }))}
                      className={inputCls}
                    />
                  ) : fType === 'select' ? (
                    <select
                      value={values[f.id] || ''}
                      onChange={(e) => setValues((p) => ({ ...p, [f.id]: e.target.value }))}
                      className={inputCls}
                    >
                      <option value="">{f.body || 'انتخاب کنید...'}</option>
                      {options.map((opt) => (
                        <option key={opt} value={opt} className="text-[#111827]">
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : fType === 'checkbox' ? (
                    <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={Boolean(checks[f.id])}
                        onChange={(e) => setChecks((p) => ({ ...p, [f.id]: e.target.checked }))}
                        className="h-4 w-4 rounded accent-[var(--primary)]"
                      />
                      <span>
                        {f.title}
                        {f.required && <span className="text-rose-500 ms-0.5">*</span>}
                      </span>
                    </label>
                  ) : (
                    <input
                      type={fType}
                      dir={fType === 'tel' || fType === 'email' ? 'ltr' : 'rtl'}
                      placeholder={f.body}
                      value={values[f.id] || ''}
                      onChange={(e) => setValues((p) => ({ ...p, [f.id]: e.target.value }))}
                      className={inputCls}
                    />
                  )}
                </div>
              );
            })}
          </div>
          {error && <p className="text-xs font-semibold text-rose-500">{error}</p>}
          <div className={centered ? 'flex justify-center' : ''}>
            <button
              type="submit"
              disabled={submitting}
              className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-6 text-xs sm:text-sm font-bold transition-opacity disabled:opacity-60 whitespace-nowrap ${surf.tone.btn}`}
            >
              <span>{submitting ? 'در حال ارسال...' : submitLabel}</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

/* ==================== COUNTDOWN ==================== */

function ProCountdownWidget({
  block,
  surf,
  maxW,
  visibilityClass,
  centered,
  isPreview,
  dynamicContext,
  onAction,
}: StudioProWidgetProps) {
  const targetStr = s(block.props.targetDate);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const targetMs = targetStr ? Date.parse(targetStr) : NaN;
  const diff = Number.isFinite(targetMs) ? Math.max(0, Math.floor((targetMs - now) / 1000)) : 0;
  const expired = Number.isFinite(targetMs) && diff === 0;
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  const secs = diff % 60;

  const heading = resolveDynamicTags(s(block.props.heading), dynamicContext);
  const subtitle = resolveDynamicTags(s(block.props.subtitle), dynamicContext);
  const expiredText = resolveDynamicTags(s(block.props.expiredText, 'مهلت این پیشنهاد به پایان رسیده است.'), dynamicContext);
  const ctaLabel = resolveDynamicTags(s(block.props.ctaLabel), dynamicContext);
  const ctaAction = s(block.props.ctaAction, 'none');
  const variant = s(block.props.variant, 'boxed');

  const units = [
    { v: days, l: 'روز' },
    { v: hours, l: 'ساعت' },
    { v: mins, l: 'دقیقه' },
    { v: secs, l: 'ثانیه' },
  ];

  return (
    <section
      className={`relative overflow-hidden ${maxW} ${visibilityClass} ${surf.className} flex flex-col gap-4 ${
        centered ? 'items-center text-center' : 'sm:flex-row sm:items-center sm:justify-between'
      }`}
      style={surf.inline}
    >
      <div className="space-y-1">
        {heading && <h2 className="text-base sm:text-xl font-extrabold text-balance">{heading}</h2>}
        {subtitle && <p className={`text-xs sm:text-sm ${surf.mutedClass}`}>{subtitle}</p>}
      </div>

      {expired && !isPreview ? (
        <p className="text-xs sm:text-sm font-bold">{expiredText}</p>
      ) : (
        <div className="flex items-center gap-2 sm:gap-3" dir="ltr">
          {units.map((u) => (
            <div
              key={u.l}
              className={
                variant === 'inline'
                  ? 'px-2 text-center'
                  : `min-w-[54px] sm:min-w-[64px] rounded-xl px-2.5 py-2 text-center ${surf.tone.subCard}`
              }
            >
              <div className="text-lg sm:text-2xl font-extrabold tabular-nums leading-none">
                {toPersianDigits(String(u.v).padStart(2, '0'))}
              </div>
              <div className={`mt-1 text-[10px] sm:text-[11px] font-medium ${surf.mutedClass}`}>{u.l}</div>
            </div>
          ))}
        </div>
      )}

      {ctaLabel && ctaAction !== 'none' && (
        <button
          type="button"
          onClick={() => triggerLink(ctaAction, isPreview, onAction)}
          className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl px-5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 ${surf.tone.btn}`}
        >
          <span>{ctaLabel}</span>
          <ChevronLeft className="h-4 w-4" />
        </button>
      )}
    </section>
  );
}

/* ==================== TABS ==================== */

function ProTabsWidget({
  block,
  surf,
  maxW,
  visibilityClass,
  centered,
  viewportOverride,
  dynamicContext,
}: StudioProWidgetProps) {
  const items = block.items || [];
  const [activeId, setActiveId] = useState(items[0]?.id || '');
  const active = items.find((i) => i.id === activeId) || items[0];
  const heading = resolveDynamicTags(s(block.props.heading), dynamicContext);
  const variant = s(block.props.variant, 'underline');

  return (
    <section className={`relative overflow-hidden ${maxW} ${visibilityClass} ${surf.className} space-y-4`} style={surf.inline}>
      {heading && <h2 className={`text-base sm:text-xl font-extrabold ${centered ? 'text-center' : ''}`}>{heading}</h2>}
      <div
        className={`flex gap-1 overflow-x-auto no-scrollbar ${
          variant === 'underline'
            ? `border-b ${surf.isDarkSurface ? 'border-white/15' : 'border-[var(--line)]'}`
            : ''
        } ${centered ? 'justify-center' : ''}`}
      >
        {items.map((it) => {
          const isAct = active?.id === it.id;
          return (
            <button
              key={it.id}
              type="button"
              onClick={() => setActiveId(it.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors ${
                variant === 'underline'
                  ? isAct
                    ? surf.isDarkSurface
                      ? 'border-b-2 border-white text-white'
                      : 'border-b-2 border-[var(--primary)] text-[var(--primary)]'
                    : `${surf.mutedClass} hover:opacity-100`
                  : isAct
                    ? `rounded-xl ${surf.tone.btn}`
                    : `rounded-xl ${surf.mutedClass} hover:bg-black/5 dark:hover:bg-white/5`
              }`}
            >
              {it.icon && <StudioDynamicIcon name={it.icon} className="h-4 w-4" />}
              <span>{resolveDynamicTags(it.title, dynamicContext)}</span>
            </button>
          );
        })}
      </div>
      {active && (
        <div
          className={`grid gap-5 items-center pt-1 ${
            active.imageUrl && isSafeMediaUrl(active.imageUrl) && viewportOverride !== 'mobile'
              ? 'grid-cols-1 md:grid-cols-12'
              : 'grid-cols-1'
          }`}
        >
          <div className={active.imageUrl && viewportOverride !== 'mobile' ? 'md:col-span-7 space-y-2' : 'space-y-2'}>
            <h3 className="text-sm sm:text-lg font-extrabold">{resolveDynamicTags(active.title, dynamicContext)}</h3>
            <p className={`text-xs sm:text-sm leading-relaxed whitespace-pre-line ${surf.mutedClass}`}>
              {resolveDynamicTags(active.body, dynamicContext)}
            </p>
          </div>
          {active.imageUrl && isSafeMediaUrl(active.imageUrl) && (
            <div className={viewportOverride !== 'mobile' ? 'md:col-span-5' : ''}>
              <div className="aspect-[4/3] overflow-hidden rounded-xl bg-[var(--surface)]">
                <img src={active.imageUrl} alt={active.title} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ==================== GALLERY WITH LIGHTBOX ==================== */

function ProGalleryWidget({
  block,
  surf,
  maxW,
  visibilityClass,
  centered,
  isPreview,
  viewportOverride,
  dynamicContext,
}: StudioProWidgetProps) {
  const items = block.items || [];
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const heading = resolveDynamicTags(s(block.props.heading), dynamicContext);
  const layout = s(block.props.layout, 'grid');
  const cols = n(block.props.columns, 3);
  const aspect = s(block.props.aspect, '4/3');
  const aspectCls = aspect === '1/1' ? 'aspect-square' : aspect === '16/9' ? 'aspect-video' : 'aspect-[4/3]';
  const colCls =
    viewportOverride === 'mobile'
      ? 'grid-cols-2'
      : cols === 2
        ? 'grid-cols-2'
        : cols === 4
          ? 'grid-cols-2 lg:grid-cols-4'
          : 'grid-cols-2 md:grid-cols-3';

  return (
    <section className={`relative ${maxW} ${visibilityClass} ${surf.className} space-y-3.5`} style={surf.inline}>
      {heading && <h2 className={`text-base sm:text-xl font-extrabold ${centered ? 'text-center' : ''}`}>{heading}</h2>}
      <div
        className={
          layout === 'slider'
            ? 'flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1'
            : `grid gap-3 ${colCls}`
        }
      >
        {items.map((it, idx) => {
          const url = it.imageUrl || '';
          return (
            <button
              key={it.id}
              type="button"
              onClick={() => !isPreview && url && setLightboxIdx(idx)}
              className={`group relative overflow-hidden rounded-xl bg-[var(--surface)] text-start ${aspectCls} ${
                layout === 'slider' ? 'w-[72%] sm:w-[38%] shrink-0 snap-start' : 'w-full'
              }`}
            >
              {url && isSafeMediaUrl(url) ? (
                <img
                  src={url}
                  alt={it.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs text-[var(--mut)]">بدون تصویر</div>
              )}
              {(it.title || it.body) && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-3 text-white">
                  {it.title && <div className="text-xs font-bold line-clamp-1">{it.title}</div>}
                  {it.body && <div className="text-[10px] text-white/80 line-clamp-1">{it.body}</div>}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {lightboxIdx !== null && items[lightboxIdx] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <div className="relative max-w-4xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxIdx(null)}
              aria-label="بستن"
              className="absolute -top-11 end-0 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={items[lightboxIdx].imageUrl}
              alt={items[lightboxIdx].title}
              referrerPolicy="no-referrer"
              className="max-h-[78vh] w-full rounded-2xl object-contain bg-black"
            />
            {items[lightboxIdx].title && (
              <p className="mt-3 text-center text-sm font-bold text-white">{items[lightboxIdx].title}</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/* ==================== SLIDER ==================== */

function ProSliderWidget({
  block,
  surf,
  maxW,
  visibilityClass,
  isPreview,
  dynamicContext,
  onAction,
}: StudioProWidgetProps) {
  const items = block.items || [];
  const [idx, setIdx] = useState(0);
  const autoplay = block.props.autoplay !== false && !isPreview;
  const intervalSec = Math.max(3, Math.min(15, n(block.props.intervalSec, 6)));
  const heightPx = Math.max(180, Math.min(540, n(block.props.heightPx, 320)));

  useEffect(() => {
    if (!autoplay || items.length <= 1) return;
    const t = window.setInterval(() => setIdx((i) => (i + 1) % items.length), intervalSec * 1000);
    return () => window.clearInterval(t);
  }, [autoplay, items.length, intervalSec]);

  if (items.length === 0) return null;
  const slide = items[idx % items.length];

  return (
    <section
      className={`relative overflow-hidden ${maxW} ${visibilityClass} ${surf.className}`}
      style={{ ...surf.inline, height: `${heightPx}px`, padding: 0 }}
    >
      {slide.imageUrl && isSafeMediaUrl(slide.imageUrl) && (
        <img
          src={slide.imageUrl}
          alt={slide.title}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/15" />
      <div className="relative z-10 flex h-full flex-col justify-end p-6 sm:p-10 text-white max-w-2xl gap-2">
        {slide.badge && <span className="text-xs font-semibold text-white/85">{resolveDynamicTags(slide.badge, dynamicContext)}</span>}
        <h2 className="text-xl sm:text-3xl font-extrabold leading-tight text-balance">
          {resolveDynamicTags(slide.title, dynamicContext)}
        </h2>
        {slide.body && <p className="text-xs sm:text-sm text-white/85 leading-relaxed">{resolveDynamicTags(slide.body, dynamicContext)}</p>}
        {slide.meta && slide.linkAction && slide.linkAction !== 'none' && (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => triggerLink(slide.linkAction!, isPreview, onAction)}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-white px-5 text-xs sm:text-sm font-bold text-[#111827] hover:bg-white/90 whitespace-nowrap"
            >
              <span>{resolveDynamicTags(slide.meta, dynamicContext)}</span>
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {items.length > 1 && (
        <>
          <div className="absolute bottom-4 end-4 z-20 flex items-center gap-1.5">
            <button
              type="button"
              aria-label="قبلی"
              onClick={() => setIdx((i) => (i - 1 + items.length) % items.length)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/70"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="بعدی"
              onClick={() => setIdx((i) => (i + 1) % items.length)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/70"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
          <div className="absolute bottom-4 start-1/2 -translate-x-1/2 z-20 flex gap-1.5">
            {items.map((it, i) => (
              <button
                key={it.id}
                type="button"
                aria-label={`اسلاید ${i + 1}`}
                onClick={() => setIdx(i)}
                className={`h-1.5 rounded-full transition-all ${i === idx % items.length ? 'w-6 bg-white' : 'w-1.5 bg-white/45'}`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/* ==================== LOOP GRID (LIVE DATA) ==================== */

function ProLoopGridWidget({
  block,
  surf,
  maxW,
  visibilityClass,
  isPreview,
  viewportOverride,
  dynamicContext,
  onAction,
  onOpenProvider,
}: StudioProWidgetProps) {
  const source = s(block.props.source, 'providers');
  const maxItems = Math.max(1, Math.min(12, n(block.props.maxItems, 4)));
  const cols = Math.max(1, Math.min(4, n(block.props.columns, 4)));
  const heading = resolveDynamicTags(s(block.props.heading), dynamicContext);
  const subtitle = resolveDynamicTags(s(block.props.subtitle), dynamicContext);
  const ctaLabel = resolveDynamicTags(s(block.props.ctaLabel), dynamicContext);
  const ctaAction = s(block.props.ctaAction, source === 'products' ? 'shop' : 'search');

  const [providers, setProviders] = useState<PublicProviderCard[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    setLoaded(false);
    if (source === 'products') {
      apiFetch<{ items?: Product[]; products?: Product[] }>('/products')
        .then((res) => {
          if (!active) return;
          const list = Array.isArray(res.products) ? res.products : Array.isArray(res.items) ? res.items : [];
          setProducts(list.slice(0, maxItems));
        })
        .catch(() => {})
        .finally(() => active && setLoaded(true));
    } else {
      const sort = s(block.props.sortBy, 'rating');
      apiFetch<{ items?: PublicProviderCard[]; providers?: PublicProviderCard[] }>(
        `/providers?sort=${encodeURIComponent(sort)}&limit=${maxItems}`
      )
        .then((res) => {
          if (!active) return;
          const list = Array.isArray(res.providers) ? res.providers : Array.isArray(res.items) ? res.items : [];
          setProviders(list.slice(0, maxItems));
        })
        .catch(() => {})
        .finally(() => active && setLoaded(true));
    }
    return () => {
      active = false;
    };
  }, [source, maxItems, block.props.sortBy]);

  const gridCls =
    viewportOverride === 'mobile'
      ? 'grid-cols-1'
      : cols === 1
        ? 'grid-cols-1'
        : cols === 2
          ? 'grid-cols-1 sm:grid-cols-2'
          : cols === 3
            ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  return (
    <section className={`relative ${maxW} ${visibilityClass} ${surf.className} space-y-4`} style={surf.inline}>
      {(heading || ctaLabel) && (
        <div className="flex items-end justify-between gap-3">
          <div>
            {heading && <h2 className="text-base sm:text-xl font-extrabold">{heading}</h2>}
            {subtitle && <p className={`mt-0.5 text-xs ${surf.mutedClass}`}>{subtitle}</p>}
          </div>
          {ctaLabel && ctaAction !== 'none' && (
            <button
              type="button"
              onClick={() => triggerLink(ctaAction, isPreview, onAction)}
              className="inline-flex items-center gap-0.5 text-xs font-bold text-[var(--primary)] whitespace-nowrap shrink-0"
            >
              <span>{ctaLabel}</span>
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {!loaded ? (
        <div className={`grid gap-3 ${gridCls}`}>
          {Array.from({ length: Math.min(maxItems, 4) }).map((_, i) => (
            <div key={i} className="h-44 rounded-xl bg-[var(--surface)]" />
          ))}
        </div>
      ) : source === 'products' ? (
        <div className={`grid gap-3 ${gridCls}`}>
          {products.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => triggerLink('shop', isPreview, onAction)}
              className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--card)] text-start transition-colors hover:border-[var(--primary)]"
            >
              <div className="aspect-[4/3] bg-[var(--surface)] overflow-hidden">
                {p.imageUrl && isSafeMediaUrl(p.imageUrl) && (
                  <img src={p.imageUrl} alt={p.title} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="p-3 space-y-1">
                <div className="text-xs font-bold text-[var(--ink)] line-clamp-1">{p.title}</div>
                <div className="text-xs font-extrabold text-[var(--primary)] tabular-nums">{formatToman(p.price)}</div>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className={`grid gap-3 ${gridCls}`}>
          {providers.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                if (isPreview) return;
                if (onOpenProvider) onOpenProvider(p.id);
                else onAction?.('search');
              }}
              className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--card)] text-start transition-colors hover:border-[var(--primary)]"
            >
              <div className="aspect-[16/10] bg-[var(--surface)] overflow-hidden">
                {(p.coverUrl || p.avatarUrl) && isSafeMediaUrl(p.coverUrl || p.avatarUrl) && (
                  <img
                    src={p.coverUrl || p.avatarUrl}
                    alt={p.displayName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="p-3 space-y-1">
                <div className="text-xs font-bold text-[var(--ink)] line-clamp-1">{p.displayName}</div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--mut)]">
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="h-3 w-3 shrink-0" />
                    {p.neighborhood || 'تهران'}
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-bold text-[var(--ink)] tabular-nums shrink-0">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    {toPersianDigits((p.ratingAvg || 4.8).toFixed(1))}
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/* ==================== VIDEO ==================== */

function ProVideoWidget({ block, surf, maxW, visibilityClass, centered, isPreview, dynamicContext }: StudioProWidgetProps) {
  const [playing, setPlaying] = useState(false);
  const heading = resolveDynamicTags(s(block.props.heading), dynamicContext);
  const caption = resolveDynamicTags(s(block.props.caption), dynamicContext);
  const posterUrl = s(block.props.posterUrl);
  const embedUrl = getSafeVideoEmbedUrl(s(block.props.videoUrl));
  const aspect = s(block.props.aspect, '16/9');
  const aspectCls = aspect === '4/3' ? 'aspect-[4/3]' : aspect === '1/1' ? 'aspect-square' : 'aspect-video';

  return (
    <section className={`relative ${maxW} ${visibilityClass} ${surf.className} space-y-2.5`} style={surf.inline}>
      {heading && <h2 className={`text-base sm:text-xl font-extrabold ${centered ? 'text-center' : ''}`}>{heading}</h2>}
      <div className={`relative overflow-hidden rounded-2xl bg-black ${aspectCls}`}>
        {playing && embedUrl && !isPreview ? (
          <iframe
            src={embedUrl}
            title={heading || 'ویدیو'}
            className="h-full w-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-presentation"
            referrerPolicy="no-referrer"
          />
        ) : (
          <>
            {posterUrl && isSafeMediaUrl(posterUrl) && (
              <img src={posterUrl} alt={heading || 'پوستر ویدیو'} referrerPolicy="no-referrer" className="h-full w-full object-cover opacity-85" />
            )}
            <div className="absolute inset-0 flex items-center justify-center bg-black/25">
              <button
                type="button"
                disabled={!embedUrl || isPreview}
                onClick={() => embedUrl && setPlaying(true)}
                aria-label="پخش ویدیو"
                className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#111827] shadow-xl transition-transform hover:scale-105 disabled:opacity-75"
              >
                <Play className="h-6 w-6 fill-current ms-0.5" />
              </button>
            </div>
          </>
        )}
      </div>
      {caption && <p className={`text-xs ${surf.mutedClass} ${centered ? 'text-center' : ''}`}>{caption}</p>}
    </section>
  );
}

/* ==================== MAIN DISPATCHER ==================== */

export function StudioProWidgetRenderer(props: StudioProWidgetProps) {
  const { block, surf, maxW, visibilityClass, centered, isPreview, viewportOverride, dynamicContext, onAction } = props;

  switch (block.type) {
    case 'CustomFormBlock':
      return <ProFormWidget {...props} />;
    case 'CustomCountdownBlock':
      return <ProCountdownWidget {...props} />;
    case 'CustomTabsBlock':
      return <ProTabsWidget {...props} />;
    case 'CustomGalleryBlock':
      return <ProGalleryWidget {...props} />;
    case 'CustomSliderBlock':
      return <ProSliderWidget {...props} />;
    case 'CustomLoopGridBlock':
      return <ProLoopGridWidget {...props} />;
    case 'CustomVideoBlock':
      return <ProVideoWidget {...props} />;

    case 'CustomBeforeAfterBlock': {
      const heading = resolveDynamicTags(s(block.props.heading), dynamicContext);
      const subtitle = resolveDynamicTags(s(block.props.subtitle), dynamicContext);
      const caption = resolveDynamicTags(s(block.props.caption), dynamicContext);
      const beforeUrl = s(block.props.beforeUrl, '/src/assets/images/provider_skincare_facial_1797239265278.jpg');
      const afterUrl = s(block.props.afterUrl, '/src/assets/images/portfolio_hydrafacial_glow_1797497276666.jpg');
      return (
        <section className={`relative ${maxW} ${visibilityClass} ${surf.className} space-y-3`} style={surf.inline}>
          {(heading || subtitle) && (
            <div className={centered ? 'text-center' : ''}>
              {heading && <h2 className="text-base sm:text-xl font-extrabold">{heading}</h2>}
              {subtitle && <p className={`mt-0.5 text-xs ${surf.mutedClass}`}>{subtitle}</p>}
            </div>
          )}
          <div className="max-w-2xl mx-auto">
            <BeforeAfterSlider beforeUrl={beforeUrl} afterUrl={afterUrl} title={caption || heading || 'مقایسه'} />
          </div>
        </section>
      );
    }

    case 'CustomPriceListBlock': {
      const heading = resolveDynamicTags(s(block.props.heading), dynamicContext);
      const subtitle = resolveDynamicTags(s(block.props.subtitle), dynamicContext);
      const ctaLabel = resolveDynamicTags(s(block.props.ctaLabel), dynamicContext);
      const ctaAction = s(block.props.ctaAction, 'none');
      const items = block.items || [];
      return (
        <section className={`relative ${maxW} ${visibilityClass} ${surf.className} space-y-4`} style={surf.inline}>
          {(heading || ctaLabel) && (
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                {heading && <h2 className="text-base sm:text-xl font-extrabold">{heading}</h2>}
                {subtitle && <p className={`mt-0.5 text-xs ${surf.mutedClass}`}>{subtitle}</p>}
              </div>
              {ctaLabel && ctaAction !== 'none' && (
                <button
                  type="button"
                  onClick={() => triggerLink(ctaAction, isPreview, onAction)}
                  className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-4 text-xs font-bold whitespace-nowrap ${surf.tone.btn}`}
                >
                  <span>{ctaLabel}</span>
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
          <div className={`divide-y ${surf.isDarkSurface ? 'divide-white/15' : 'divide-[var(--line)]'}`}>
            {items.map((it) => (
              <div key={it.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                {it.imageUrl && isSafeMediaUrl(it.imageUrl) && (
                  <img
                    src={it.imageUrl}
                    alt={it.title}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 rounded-xl object-cover shrink-0 bg-[var(--surface)]"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xs sm:text-sm font-bold truncate">{resolveDynamicTags(it.title, dynamicContext)}</span>
                    <span className={`flex-1 border-b border-dotted ${surf.isDarkSurface ? 'border-white/25' : 'border-[var(--line)]'}`} />
                    {it.price && <span className="text-xs sm:text-sm font-extrabold tabular-nums shrink-0">{it.price}</span>}
                  </div>
                  {it.body && <p className={`mt-0.5 text-[11px] sm:text-xs ${surf.mutedClass}`}>{resolveDynamicTags(it.body, dynamicContext)}</p>}
                </div>
              </div>
            ))}
          </div>
        </section>
      );
    }

    case 'CustomProgressBlock': {
      const heading = resolveDynamicTags(s(block.props.heading), dynamicContext);
      const items = block.items || [];
      return (
        <section className={`relative ${maxW} ${visibilityClass} ${surf.className} space-y-4`} style={surf.inline}>
          {heading && <h2 className={`text-base sm:text-xl font-extrabold ${centered ? 'text-center' : ''}`}>{heading}</h2>}
          <div className="space-y-3">
            {items.map((it) => {
              const pct = Math.max(0, Math.min(100, Number(it.valueNum ?? 85)));
              return (
                <div key={it.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>{resolveDynamicTags(it.title, dynamicContext)}</span>
                    <span className="tabular-nums">{toPersianDigits(pct)}٪</span>
                  </div>
                  <div className={`h-2 w-full overflow-hidden rounded-full ${surf.isDarkSurface ? 'bg-white/15' : 'bg-[var(--surface)]'}`}>
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: block.style?.accentColor || (surf.isDarkSurface ? '#FFFFFF' : 'var(--primary)'),
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    case 'CustomStepsBlock': {
      const heading = resolveDynamicTags(s(block.props.heading), dynamicContext);
      const layout = s(block.props.layout, 'horizontal');
      const items = block.items || [];
      const horizontal = layout === 'horizontal' && viewportOverride !== 'mobile';
      return (
        <section className={`relative ${maxW} ${visibilityClass} ${surf.className} space-y-5`} style={surf.inline}>
          {heading && <h2 className={`text-base sm:text-xl font-extrabold ${centered ? 'text-center' : ''}`}>{heading}</h2>}
          <div className={horizontal ? `grid gap-4 ${items.length >= 4 ? 'sm:grid-cols-4' : items.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}` : 'space-y-4'}>
            {items.map((it, i) => (
              <div key={it.id} className={`flex ${horizontal ? 'flex-col gap-2.5' : 'items-start gap-3.5'}`}>
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold tabular-nums ${surf.isDarkSurface ? 'bg-white text-[#111827]' : 'bg-[var(--primary)] text-white'}`}>
                  {toPersianDigits(i + 1)}
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold">{resolveDynamicTags(it.title, dynamicContext)}</h3>
                  <p className={`text-xs leading-relaxed ${surf.mutedClass}`}>{resolveDynamicTags(it.body, dynamicContext)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      );
    }

    case 'CustomSocialIconsBlock': {
      const heading = resolveDynamicTags(s(block.props.heading), dynamicContext);
      const showLabels = block.props.showLabels !== false;
      const items = block.items || [];
      const renderNetIcon = (net: string) => {
        switch (net) {
          case 'instagram':
            return <Instagram className="h-4 w-4" />;
          case 'whatsapp':
            return <MessageCircle className="h-4 w-4" />;
          case 'telegram':
          case 'bale':
            return <Send className="h-4 w-4" />;
          case 'phone':
            return <Phone className="h-4 w-4" />;
          default:
            return <Globe className="h-4 w-4" />;
        }
      };
      return (
        <section className={`relative ${maxW} ${visibilityClass} ${surf.className} space-y-2.5`} style={surf.inline}>
          {heading && <h3 className={`text-sm font-bold ${centered ? 'text-center' : ''}`}>{heading}</h3>}
          <div className={`flex flex-wrap gap-2 ${centered ? 'justify-center' : ''}`}>
            {items.map((it) => {
              const action = it.linkAction || 'none';
              const isTel = action.startsWith('tel:');
              const ext = getSafeExternalUrl(action);
              const cls = `inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                surf.isDarkSurface
                  ? 'border-white/20 text-white hover:bg-white/10'
                  : 'border-[var(--line)] text-[var(--ink)] hover:border-[var(--primary)]'
              }`;
              if (!isPreview && isTel) {
                return (
                  <a key={it.id} href={action} className={cls}>
                    {renderNetIcon(it.body)}
                    {showLabels && <span>{it.title}</span>}
                  </a>
                );
              }
              if (!isPreview && ext) {
                return (
                  <a key={it.id} href={ext} target="_blank" rel="noopener noreferrer" className={cls}>
                    {renderNetIcon(it.body)}
                    {showLabels && <span>{it.title}</span>}
                  </a>
                );
              }
              return (
                <button key={it.id} type="button" onClick={() => triggerLink(action, isPreview, onAction)} className={cls}>
                  {renderNetIcon(it.body)}
                  {showLabels && <span>{it.title}</span>}
                </button>
              );
            })}
          </div>
        </section>
      );
    }

    default:
      return null;
  }
}
