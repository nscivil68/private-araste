import { useState } from 'react';
import {
  Award,
  Briefcase,
  Building2,
  Database,
  Globe,
  Link2Off,
  MapPin,
  Plus,
  ShoppingBag,
  Star,
  Trash2,
  User,
  UserCheck,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { makeBlockId, STUDIO_ICON_OPTIONS } from '../lib/studioHelpers';
import {
  AUDIENCE_CONDITION_LABELS,
  DYNAMIC_TAG_CATALOG,
  SLOT_BLOCK_META,
  type StudioDynamicContext,
} from '../lib/studioProCatalog';
import type {
  CmsBlock,
  CmsBlockItem,
  CmsBlockStyle,
  CmsCustomPage,
  StudioAudienceCondition,
  StudioConfig,
  StudioDesignSystem,
  StudioEditorAccessLevel,
  StudioFormFieldType,
  StudioHeaderOptions,
  StudioMotionPreset,
  StudioNavItem,
} from '../shared/types';
import { StudioMediaPicker } from './StudioMediaPicker';

const INPUT_CLS =
  'w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--ink)] focus:border-[var(--primary)] focus:outline-none';
const LABEL_CLS = 'block text-[11px] font-semibold text-[var(--mut)] mb-1';

/* ==================== DYNAMIC TAG PICKER ==================== */

export function DynamicTagPicker({ onInsert }: { onInsert: (token: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="درج داده پویا (Dynamic Tag)"
        className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--studio-ink)] hover:border-[var(--primary)]"
      >
        <Database className="h-3 w-3" />
        <span>پویا</span>
      </button>
      {open && (
        <div className="absolute end-0 top-full z-40 mt-1 w-56 max-h-64 overflow-y-auto rounded-xl border border-[var(--line)] bg-[var(--card)] p-1.5 shadow-xl">
          <div className="px-2 py-1 text-[10px] font-bold text-[var(--mut)] border-b border-[var(--line)] mb-1">
            درج برچسب پویا در متن
          </div>
          {DYNAMIC_TAG_CATALOG.map((tag) => (
            <button
              key={tag.token}
              type="button"
              onClick={() => {
                onInsert(tag.token);
                setOpen(false);
              }}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-start text-[11px] hover:bg-[var(--surface)]"
            >
              <span className="font-semibold text-[var(--ink)] truncate">{tag.label}</span>
              <span className="text-[10px] text-[var(--mut)] shrink-0">{tag.group}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ==================== COMPACT ACTION SELECT ==================== */

function CompactActionSelect({
  value,
  onChange,
  pages,
  popups,
}: {
  value: string;
  onChange: (next: string) => void;
  pages?: CmsCustomPage[];
  popups?: StudioConfig['popups'];
}) {
  const isUrl = value.startsWith('url:');
  const isTel = value.startsWith('tel:');
  const isAnchor = value.startsWith('anchor:');
  const selectVal = isUrl ? '__url__' : isTel ? '__tel__' : isAnchor ? '__anchor__' : value || 'none';
  return (
    <div className="space-y-1.5">
      <select
        value={selectVal}
        onChange={(e) => {
          const v = e.target.value;
          if (v === '__url__') onChange('url:https://');
          else if (v === '__tel__') onChange('tel:021');
          else if (v === '__anchor__') onChange('anchor:section-1');
          else onChange(v);
        }}
        className={INPUT_CLS}
      >
        <option value="none">بدون لینک</option>
        <option value="home">صفحه اصلی</option>
        <option value="search">نقشه و جستجو</option>
        <option value="shop">فروشگاه</option>
        <option value="club">باشگاه آراسته‌کلاب</option>
        <option value="bookings">نوبت‌های من</option>
        <option value="provider">پنل سرویس‌دهنده</option>
        <option value="staff_portal">پورتال متخصص همکار</option>
        <option value="mobile">خدمات در محل</option>
        <option value="auth">پنجره ورود / ثبت‌نام</option>
        <option value="book">شروع رزرو نوبت</option>
        {pages && pages.length > 0 && (
          <optgroup label="صفحات اختصاصی">
            {pages.map((p) => (
              <option key={p.id} value={`page:${p.slug}`}>
                صفحه: {p.title}
              </option>
            ))}
          </optgroup>
        )}
        {popups && popups.length > 0 && (
          <optgroup label="باز کردن پاپ‌آپ">
            {popups.map((p) => (
              <option key={p.id} value={`popup:${p.id}`}>
                پاپ‌آپ: {p.name}
              </option>
            ))}
          </optgroup>
        )}
        <option value="__anchor__">اسکرول به بخش (#شناسه)</option>
        <option value="__tel__">تماس تلفنی</option>
        <option value="__url__">لینک وب‌سایت خارجی</option>
      </select>
      {isUrl && (
        <input
          type="url"
          dir="ltr"
          value={value.slice(4)}
          onChange={(e) => onChange(`url:${e.target.value}`)}
          placeholder="https://example.com"
          className={INPUT_CLS}
        />
      )}
      {isTel && (
        <input
          type="tel"
          dir="ltr"
          value={value.slice(4)}
          onChange={(e) => onChange(`tel:${e.target.value}`)}
          placeholder="02188001234"
          className={INPUT_CLS}
        />
      )}
      {isAnchor && (
        <input
          type="text"
          dir="ltr"
          value={value.slice(7)}
          onChange={(e) => onChange(`anchor:${e.target.value.replace(/[^a-zA-Z0-9_-]/g, '')}`)}
          placeholder="pricing"
          className={INPUT_CLS}
        />
      )}
    </div>
  );
}

/* ==================== PRO WIDGET CONTENT INSPECTOR ==================== */

export function ProWidgetContentInspector({
  block,
  studio,
  customPages,
  onPatchProp,
  onPatchItems,
  onMediaChanged,
}: {
  block: CmsBlock;
  studio: StudioConfig;
  customPages: CmsCustomPage[];
  onPatchProp: (key: string, val: string | number | boolean) => void;
  onPatchItems: (items: CmsBlockItem[]) => void;
  onMediaChanged: () => void;
}) {
  const s = (k: string, fb = '') => (typeof block.props[k] === 'string' ? (block.props[k] as string) : fb);
  const items = block.items || [];
  const updateItem = (idx: number, patch: Partial<CmsBlockItem>) => {
    const next = items.map((it, i) => (i === idx ? { ...it, ...patch } : it));
    onPatchItems(next);
  };
  const removeItem = (idx: number) => onPatchItems(items.filter((_, i) => i !== idx));
  const addItem = (item: CmsBlockItem) => onPatchItems([...items, item]);
  const media = studio.media || [];

  const textWithTag = (label: string, key: string, multiline = false) => (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-[11px] font-semibold text-[var(--mut)]">{label}</label>
        <DynamicTagPicker onInsert={(tok) => onPatchProp(key, `${s(key)} ${tok}`.trim())} />
      </div>
      {multiline ? (
        <textarea rows={2} value={s(key)} onChange={(e) => onPatchProp(key, e.target.value)} className={INPUT_CLS} />
      ) : (
        <input type="text" value={s(key)} onChange={(e) => onPatchProp(key, e.target.value)} className={INPUT_CLS} />
      )}
    </div>
  );

  switch (block.type) {
    case 'CustomFormBlock':
      return (
        <div className="space-y-3">
          {textWithTag('عنوان فرم', 'heading')}
          {textWithTag('توضیح زیرعنوان', 'subtitle', true)}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={LABEL_CLS}>متن دکمه ارسال</label>
              <input value={s('submitLabel', 'ارسال')} onChange={(e) => onPatchProp('submitLabel', e.target.value)} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>تعداد ستون</label>
              <select value={String(block.props.columns ?? 2)} onChange={(e) => onPatchProp('columns', Number(e.target.value))} className={INPUT_CLS}>
                <option value="1">۱ ستونه</option>
                <option value="2">۲ ستونه</option>
              </select>
            </div>
          </div>
          {textWithTag('پیام موفقیت پس از ارسال', 'successMessage')}
          <div className="pt-2 border-t border-[var(--line)] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[var(--ink)]">فیلدهای فرم ({items.length})</span>
              <button
                type="button"
                onClick={() => addItem({ id: makeBlockId('f'), title: 'فیلد جدید', body: '', fieldType: 'text', required: false })}
                className="inline-flex items-center gap-1 rounded-md bg-[var(--studio-soft)] px-2 py-1 text-[10px] font-bold text-[var(--studio-ink)]"
              >
                <Plus className="h-3 w-3" />
                افزودن فیلد
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={it.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-2.5 space-y-2">
                <div className="flex items-center gap-1.5">
                  <input value={it.title} onChange={(e) => updateItem(idx, { title: e.target.value })} placeholder="برچسب فیلد" className={INPUT_CLS} />
                  <button type="button" onClick={() => removeItem(idx)} className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={it.fieldType || 'text'}
                    onChange={(e) => updateItem(idx, { fieldType: e.target.value as StudioFormFieldType })}
                    className={INPUT_CLS}
                  >
                    <option value="text">متن کوتاه</option>
                    <option value="tel">شماره تماس</option>
                    <option value="email">ایمیل</option>
                    <option value="textarea">متن چندخطی</option>
                    <option value="select">لیست کشویی</option>
                    <option value="checkbox">چک‌باکس تأیید</option>
                  </select>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium px-1.5">
                    <input type="checkbox" checked={Boolean(it.required)} onChange={(e) => updateItem(idx, { required: e.target.checked })} />
                    الزامی
                  </label>
                </div>
                {it.fieldType !== 'checkbox' && (
                  <input value={it.body} onChange={(e) => updateItem(idx, { body: e.target.value })} placeholder="متن راهنما (Placeholder)" className={INPUT_CLS} />
                )}
                {it.fieldType === 'select' && (
                  <input value={it.options || ''} onChange={(e) => updateItem(idx, { options: e.target.value })} placeholder="گزینه‌ها با ویرگول: گزینه ۱, گزینه ۲" className={INPUT_CLS} />
                )}
              </div>
            ))}
          </div>
        </div>
      );

    case 'CustomCountdownBlock':
      return (
        <div className="space-y-3">
          {textWithTag('عنوان شمارشگر', 'heading')}
          {textWithTag('توضیح', 'subtitle')}
          <div>
            <label className={LABEL_CLS}>تاریخ و ساعت پایان (میلادی)</label>
            <input type="datetime-local" dir="ltr" value={s('targetDate')} onChange={(e) => onPatchProp('targetDate', e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>سبک نمایش</label>
            <select value={s('variant', 'boxed')} onChange={(e) => onPatchProp('variant', e.target.value)} className={INPUT_CLS}>
              <option value="boxed">جعبه‌ای مدرن</option>
              <option value="inline">خطی ساده</option>
            </select>
          </div>
          {textWithTag('پیام پس از اتمام', 'expiredText')}
          <div>
            <label className={LABEL_CLS}>متن دکمه (اختیاری)</label>
            <input value={s('ctaLabel')} onChange={(e) => onPatchProp('ctaLabel', e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>اقدام دکمه</label>
            <CompactActionSelect value={s('ctaAction', 'none')} onChange={(v) => onPatchProp('ctaAction', v)} pages={customPages} popups={studio.popups} />
          </div>
        </div>
      );

    case 'CustomTabsBlock':
      return (
        <div className="space-y-3">
          {textWithTag('عنوان بخش تب‌ها', 'heading')}
          <div>
            <label className={LABEL_CLS}>ظاهر تب‌ها</label>
            <select value={s('variant', 'underline')} onChange={(e) => onPatchProp('variant', e.target.value)} className={INPUT_CLS}>
              <option value="underline">خط زیر تب فعال</option>
              <option value="buttons">دکمه‌ای</option>
            </select>
          </div>
          <div className="space-y-2 pt-2 border-t border-[var(--line)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold">تب‌ها ({items.length})</span>
              <button type="button" onClick={() => addItem({ id: makeBlockId('t'), title: 'تب جدید', body: 'توضیحات تب...', icon: 'Sparkles' })} className="inline-flex items-center gap-1 rounded-md bg-[var(--studio-soft)] px-2 py-1 text-[10px] font-bold text-[var(--studio-ink)]">
                <Plus className="h-3 w-3" /> افزودن تب
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={it.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-2.5 space-y-2">
                <div className="flex items-center gap-1.5">
                  <input value={it.title} onChange={(e) => updateItem(idx, { title: e.target.value })} placeholder="عنوان تب" className={INPUT_CLS} />
                  <button type="button" onClick={() => removeItem(idx)} className="p-1 text-rose-500 rounded"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                <select value={it.icon || ''} onChange={(e) => updateItem(idx, { icon: e.target.value })} className={INPUT_CLS}>
                  <option value="">بدون آیکن</option>
                  {STUDIO_ICON_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                <textarea rows={2} value={it.body} onChange={(e) => updateItem(idx, { body: e.target.value })} placeholder="متن محتوای تب" className={INPUT_CLS} />
                <StudioMediaPicker label="تصویر تب (اختیاری)" value={it.imageUrl || ''} mediaLibrary={media} onChange={(u) => updateItem(idx, { imageUrl: u })} onMediaUploaded={onMediaChanged} onMediaDeleted={onMediaChanged} />
              </div>
            ))}
          </div>
        </div>
      );

    case 'CustomGalleryBlock':
      return (
        <div className="space-y-3">
          {textWithTag('عنوان گالری', 'heading')}
          <div className="grid grid-cols-3 gap-1.5">
            <div>
              <label className={LABEL_CLS}>چیدمان</label>
              <select value={s('layout', 'grid')} onChange={(e) => onPatchProp('layout', e.target.value)} className={INPUT_CLS}>
                <option value="grid">شبکه</option>
                <option value="slider">اسلایدر</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>ستون</label>
              <select value={String(block.props.columns ?? 3)} onChange={(e) => onPatchProp('columns', Number(e.target.value))} className={INPUT_CLS}>
                <option value="2">۲</option>
                <option value="3">۳</option>
                <option value="4">۴</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>نسبت</label>
              <select value={s('aspect', '4/3')} onChange={(e) => onPatchProp('aspect', e.target.value)} className={INPUT_CLS}>
                <option value="4/3">۴:۳</option>
                <option value="1/1">مربع</option>
                <option value="16/9">عریض</option>
              </select>
            </div>
          </div>
          <div className="space-y-2 pt-2 border-t border-[var(--line)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold">تصاویر ({items.length})</span>
              <button type="button" onClick={() => addItem({ id: makeBlockId('g'), title: 'تصویر جدید', body: '', imageUrl: '/src/assets/images/clinic_reception_luxury_1797497275234.jpg' })} className="inline-flex items-center gap-1 rounded-md bg-[var(--studio-soft)] px-2 py-1 text-[10px] font-bold text-[var(--studio-ink)]">
                <Plus className="h-3 w-3" /> تصویر جدید
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={it.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-2 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input value={it.title} onChange={(e) => updateItem(idx, { title: e.target.value })} placeholder="عنوان" className={INPUT_CLS} />
                  <button type="button" onClick={() => removeItem(idx)} className="p-1 text-rose-500 rounded"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                <input value={it.body} onChange={(e) => updateItem(idx, { body: e.target.value })} placeholder="زیرنویس کوتاه" className={INPUT_CLS} />
                <StudioMediaPicker label="عکس" value={it.imageUrl || ''} mediaLibrary={media} onChange={(u) => updateItem(idx, { imageUrl: u })} onMediaUploaded={onMediaChanged} onMediaDeleted={onMediaChanged} />
              </div>
            ))}
          </div>
        </div>
      );

    case 'CustomSliderBlock':
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={LABEL_CLS}>ارتفاع (پیکسل)</label>
              <input type="number" min={180} max={540} value={Number(block.props.heightPx ?? 320)} onChange={(e) => onPatchProp('heightPx', Number(e.target.value))} className={INPUT_CLS} />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium pt-5">
              <input type="checkbox" checked={block.props.autoplay !== false} onChange={(e) => onPatchProp('autoplay', e.target.checked)} />
              پخش خودکار
            </label>
          </div>
          <div className="space-y-2 pt-2 border-t border-[var(--line)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold">اسلایدها ({items.length})</span>
              <button type="button" onClick={() => addItem({ id: makeBlockId('s'), title: 'اسلاید جدید', body: '', badge: '', meta: 'مشاهده', linkAction: 'search', imageUrl: '/src/assets/images/hero_beauty_clinic_1797239264627.jpg' })} className="inline-flex items-center gap-1 rounded-md bg-[var(--studio-soft)] px-2 py-1 text-[10px] font-bold text-[var(--studio-ink)]">
                <Plus className="h-3 w-3" /> اسلاید جدید
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={it.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-2 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input value={it.title} onChange={(e) => updateItem(idx, { title: e.target.value })} placeholder="تیتر اسلاید" className={INPUT_CLS} />
                  <button type="button" onClick={() => removeItem(idx)} className="p-1 text-rose-500 rounded"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                <input value={it.badge || ''} onChange={(e) => updateItem(idx, { badge: e.target.value })} placeholder="برچسب بالا" className={INPUT_CLS} />
                <textarea rows={2} value={it.body} onChange={(e) => updateItem(idx, { body: e.target.value })} placeholder="توضیح" className={INPUT_CLS} />
                <input value={it.meta || ''} onChange={(e) => updateItem(idx, { meta: e.target.value })} placeholder="متن دکمه" className={INPUT_CLS} />
                <CompactActionSelect value={it.linkAction || 'none'} onChange={(v) => updateItem(idx, { linkAction: v })} pages={customPages} popups={studio.popups} />
                <StudioMediaPicker label="تصویر پس‌زمینه" value={it.imageUrl || ''} mediaLibrary={media} onChange={(u) => updateItem(idx, { imageUrl: u })} onMediaUploaded={onMediaChanged} onMediaDeleted={onMediaChanged} />
              </div>
            ))}
          </div>
        </div>
      );

    case 'CustomBeforeAfterBlock':
      return (
        <div className="space-y-3">
          {textWithTag('عنوان', 'heading')}
          {textWithTag('توضیح کوتاه', 'subtitle')}
          {textWithTag('زیرنویس مقایسه', 'caption')}
          <StudioMediaPicker label="تصویر «قبل»" value={s('beforeUrl')} mediaLibrary={media} onChange={(u) => onPatchProp('beforeUrl', u)} onMediaUploaded={onMediaChanged} onMediaDeleted={onMediaChanged} />
          <StudioMediaPicker label="تصویر «بعد»" value={s('afterUrl')} mediaLibrary={media} onChange={(u) => onPatchProp('afterUrl', u)} onMediaUploaded={onMediaChanged} onMediaDeleted={onMediaChanged} />
        </div>
      );

    case 'CustomPriceListBlock':
      return (
        <div className="space-y-3">
          {textWithTag('عنوان لیست', 'heading')}
          {textWithTag('زیرعنوان', 'subtitle')}
          <div>
            <label className={LABEL_CLS}>متن دکمه اقدام</label>
            <input value={s('ctaLabel')} onChange={(e) => onPatchProp('ctaLabel', e.target.value)} className={INPUT_CLS} />
          </div>
          <CompactActionSelect value={s('ctaAction', 'none')} onChange={(v) => onPatchProp('ctaAction', v)} pages={customPages} popups={studio.popups} />
          <div className="space-y-2 pt-2 border-t border-[var(--line)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold">ردیف‌های تعرفه ({items.length})</span>
              <button type="button" onClick={() => addItem({ id: makeBlockId('p'), title: 'خدمت جدید', body: '۶۰ دقیقه', price: '۵۰۰٬۰۰۰ تومان' })} className="inline-flex items-center gap-1 rounded-md bg-[var(--studio-soft)] px-2 py-1 text-[10px] font-bold text-[var(--studio-ink)]">
                <Plus className="h-3 w-3" /> ردیف جدید
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={it.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-2 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input value={it.title} onChange={(e) => updateItem(idx, { title: e.target.value })} placeholder="نام خدمت" className={INPUT_CLS} />
                  <button type="button" onClick={() => removeItem(idx)} className="p-1 text-rose-500 rounded"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                <input value={it.price || ''} onChange={(e) => updateItem(idx, { price: e.target.value })} placeholder="مثلاً ۸۵۰٬۰۰۰ تومان" className={INPUT_CLS} />
                <input value={it.body} onChange={(e) => updateItem(idx, { body: e.target.value })} placeholder="مدت یا توضیح" className={INPUT_CLS} />
                <StudioMediaPicker label="تصویر کوچک (اختیاری)" value={it.imageUrl || ''} mediaLibrary={media} onChange={(u) => updateItem(idx, { imageUrl: u })} onMediaUploaded={onMediaChanged} onMediaDeleted={onMediaChanged} />
              </div>
            ))}
          </div>
        </div>
      );

    case 'CustomLoopGridBlock':
      return (
        <div className="space-y-3">
          {textWithTag('عنوان بخش', 'heading')}
          {textWithTag('زیرعنوان', 'subtitle')}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={LABEL_CLS}>منبع داده زنده</label>
              <select value={s('source', 'providers')} onChange={(e) => onPatchProp('source', e.target.value)} className={INPUT_CLS}>
                <option value="providers">کلینیک‌ها و سالن‌ها</option>
                <option value="products">محصولات فروشگاه</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>تعداد نمایش</label>
              <input type="number" min={1} max={12} value={Number(block.props.maxItems ?? 4)} onChange={(e) => onPatchProp('maxItems', Number(e.target.value))} className={INPUT_CLS} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={LABEL_CLS}>تعداد ستون</label>
              <select value={String(block.props.columns ?? 4)} onChange={(e) => onPatchProp('columns', Number(e.target.value))} className={INPUT_CLS}>
                <option value="2">۲ ستون</option>
                <option value="3">۳ ستون</option>
                <option value="4">۴ ستون</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>مرتب‌سازی</label>
              <select value={s('sortBy', 'rating')} onChange={(e) => onPatchProp('sortBy', e.target.value)} className={INPUT_CLS}>
                <option value="rating">بالاترین امتیاز</option>
                <option value="distance">نزدیک‌ترین</option>
                <option value="popular">محبوب‌ترین</option>
              </select>
            </div>
          </div>
          <div>
            <label className={LABEL_CLS}>متن لینک «مشاهده همه»</label>
            <input value={s('ctaLabel')} onChange={(e) => onPatchProp('ctaLabel', e.target.value)} className={INPUT_CLS} />
          </div>
          <CompactActionSelect value={s('ctaAction', 'search')} onChange={(v) => onPatchProp('ctaAction', v)} pages={customPages} popups={studio.popups} />
        </div>
      );

    case 'CustomProgressBlock':
      return (
        <div className="space-y-3">
          {textWithTag('عنوان', 'heading')}
          <div className="space-y-2 pt-2 border-t border-[var(--line)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold">نوارها ({items.length})</span>
              <button type="button" onClick={() => addItem({ id: makeBlockId('pr'), title: 'شاخص جدید', body: '', valueNum: 90 })} className="inline-flex items-center gap-1 rounded-md bg-[var(--studio-soft)] px-2 py-1 text-[10px] font-bold text-[var(--studio-ink)]">
                <Plus className="h-3 w-3" /> افزودن
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={it.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-2 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input value={it.title} onChange={(e) => updateItem(idx, { title: e.target.value })} className={INPUT_CLS} />
                  <button type="button" onClick={() => removeItem(idx)} className="p-1 text-rose-500 rounded"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                <div className="flex items-center gap-2">
                  <input type="range" min={0} max={100} value={Number(it.valueNum ?? 85)} onChange={(e) => updateItem(idx, { valueNum: Number(e.target.value) })} className="flex-1" />
                  <span className="text-xs font-bold tabular-nums w-9 text-end">{it.valueNum ?? 85}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      );

    case 'CustomStepsBlock':
      return (
        <div className="space-y-3">
          {textWithTag('عنوان', 'heading')}
          <div>
            <label className={LABEL_CLS}>چیدمان</label>
            <select value={s('layout', 'horizontal')} onChange={(e) => onPatchProp('layout', e.target.value)} className={INPUT_CLS}>
              <option value="horizontal">افقی (کنار هم)</option>
              <option value="vertical">عمودی (تایم‌لاین)</option>
            </select>
          </div>
          <div className="space-y-2 pt-2 border-t border-[var(--line)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold">مراحل ({items.length})</span>
              <button type="button" onClick={() => addItem({ id: makeBlockId('st'), title: 'مرحله جدید', body: '' })} className="inline-flex items-center gap-1 rounded-md bg-[var(--studio-soft)] px-2 py-1 text-[10px] font-bold text-[var(--studio-ink)]">
                <Plus className="h-3 w-3" /> مرحله جدید
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={it.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-2 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input value={it.title} onChange={(e) => updateItem(idx, { title: e.target.value })} placeholder="عنوان مرحله" className={INPUT_CLS} />
                  <button type="button" onClick={() => removeItem(idx)} className="p-1 text-rose-500 rounded"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                <textarea rows={2} value={it.body} onChange={(e) => updateItem(idx, { body: e.target.value })} placeholder="توضیح" className={INPUT_CLS} />
              </div>
            ))}
          </div>
        </div>
      );

    case 'CustomVideoBlock':
      return (
        <div className="space-y-3">
          {textWithTag('عنوان ویدیو', 'heading')}
          <div>
            <label className={LABEL_CLS}>لینک ویدیو (آپارات، یوتیوب یا ویمئو)</label>
            <input type="url" dir="ltr" value={s('videoUrl')} onChange={(e) => onPatchProp('videoUrl', e.target.value)} placeholder="https://www.aparat.com/v/..." className={INPUT_CLS} />
            <p className="mt-1 text-[10px] text-[var(--mut)]">برای امنیت، فقط لینک‌های https آپارات، یوتیوب و ویمئو مجاز است.</p>
          </div>
          <StudioMediaPicker label="تصویر پوستر" value={s('posterUrl')} mediaLibrary={media} onChange={(u) => onPatchProp('posterUrl', u)} onMediaUploaded={onMediaChanged} onMediaDeleted={onMediaChanged} />
          {textWithTag('زیرنویس', 'caption')}
          <div>
            <label className={LABEL_CLS}>نسبت تصویر</label>
            <select value={s('aspect', '16/9')} onChange={(e) => onPatchProp('aspect', e.target.value)} className={INPUT_CLS}>
              <option value="16/9">۱۶:۹ (استاندارد)</option>
              <option value="4/3">۴:۳</option>
              <option value="1/1">مربع</option>
            </select>
          </div>
        </div>
      );

    case 'CustomSocialIconsBlock':
      return (
        <div className="space-y-3">
          {textWithTag('عنوان', 'heading')}
          <label className="inline-flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={block.props.showLabels !== false} onChange={(e) => onPatchProp('showLabels', e.target.checked)} />
            نمایش نام شبکه کنار آیکن
          </label>
          <div className="space-y-2 pt-2 border-t border-[var(--line)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold">لینک‌ها ({items.length})</span>
              <button type="button" onClick={() => addItem({ id: makeBlockId('so'), title: 'اینستاگرام', body: 'instagram', linkAction: 'url:https://instagram.com' })} className="inline-flex items-center gap-1 rounded-md bg-[var(--studio-soft)] px-2 py-1 text-[10px] font-bold text-[var(--studio-ink)]">
                <Plus className="h-3 w-3" /> لینک جدید
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={it.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-2 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <select value={it.body || 'instagram'} onChange={(e) => updateItem(idx, { body: e.target.value })} className={INPUT_CLS}>
                    <option value="instagram">اینستاگرام</option>
                    <option value="whatsapp">واتساپ</option>
                    <option value="telegram">تلگرام</option>
                    <option value="bale">بله</option>
                    <option value="phone">تماس تلفنی</option>
                    <option value="website">وب‌سایت</option>
                  </select>
                  <button type="button" onClick={() => removeItem(idx)} className="p-1 text-rose-500 rounded"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                <input value={it.title} onChange={(e) => updateItem(idx, { title: e.target.value })} placeholder="عنوان نمایشی" className={INPUT_CLS} />
                <CompactActionSelect value={it.linkAction || 'none'} onChange={(v) => updateItem(idx, { linkAction: v })} pages={customPages} popups={studio.popups} />
              </div>
            ))}
          </div>
        </div>
      );

    default:
      return null;
  }
}

/* ==================== SLOT BLOCK INSPECTOR ==================== */

export function SlotBlockInspector({
  block,
  onPatchProp,
}: {
  block: CmsBlock;
  onPatchProp: (key: string, val: string | number | boolean) => void;
}) {
  const meta = SLOT_BLOCK_META[block.type];
  if (!meta) return null;
  const conf = meta.configurable || [];
  return (
    <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-3">
      <div>
        <div className="text-xs font-extrabold text-[var(--ink)]">{meta.label}</div>
        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--mut)]">{meta.desc}</p>
      </div>
      {conf.includes('heroVariant') && block.type === 'SlotProviderHero' && (
        <div>
          <label className={LABEL_CLS}>سبک نمایش گالری بالا</label>
          <select value={String(block.props.heroVariant || 'mosaic')} onChange={(e) => onPatchProp('heroVariant', e.target.value)} className={INPUT_CLS}>
            <option value="mosaic">موزاییک ۵ تصویر (پیشنهادی)</option>
            <option value="banner">یک تصویر عریض تمام‌عرض</option>
          </select>
        </div>
      )}
      {conf.includes('compactKpis') && (
        <label className="inline-flex items-center gap-2 text-xs font-medium">
          <input type="checkbox" checked={Boolean(block.props.compactKpis)} onChange={(e) => onPatchProp('compactKpis', e.target.checked)} />
          نمایش فشرده شاخص‌ها
        </label>
      )}
      {conf.includes('defaultTab') && block.type === 'SlotProviderTabs' && (
        <div>
          <label className={LABEL_CLS}>تب پیش‌فرض هنگام باز شدن صفحه</label>
          <select value={String(block.props.defaultTab || 'overview')} onChange={(e) => onPatchProp('defaultTab', e.target.value)} className={INPUT_CLS}>
            <option value="overview">معرفی و نمای کلی</option>
            <option value="services">خدمات و تعرفه</option>
            <option value="staff">متخصصان</option>
            <option value="portfolio">نمونه‌کارها</option>
            <option value="reviews">نظرات مراجعین</option>
          </select>
        </div>
      )}
      {conf.includes('showHighlights') && (
        <label className="inline-flex items-center gap-2 text-xs font-medium">
          <input type="checkbox" checked={block.props.showHighlights !== false} onChange={(e) => onPatchProp('showHighlights', e.target.checked)} />
          نمایش نقاط قوت و ویژگی‌های برجسته
        </label>
      )}
      {conf.includes('showStickyRail') && (
        <label className="inline-flex items-center gap-2 text-xs font-medium">
          <input type="checkbox" checked={block.props.showStickyRail !== false} onChange={(e) => onPatchProp('showStickyRail', e.target.checked)} />
          نمایش ستون کناری چسبان رزرو در دسکتاپ
        </label>
      )}
      <p className="text-[10px] leading-relaxed text-[var(--mut)]">
        می‌توانید این بخش را مخفی کنید، جابه‌جا نمایید، یا از تب «المان‌ها» هر ویجتی (مثل فرم، بنر، شمارشگر یا متن با تگ پویا) را بالا و پایین آن قرار دهید.
      </p>
    </div>
  );
}

/* ==================== PRO ADVANCED CONTROLS ==================== */

export function ProAdvancedControls({
  block,
  studio,
  onPatchStyle,
  onPatchBlock,
  onEditGlobalTemplate,
  onUnlinkGlobal,
}: {
  block: CmsBlock;
  studio: StudioConfig;
  onPatchStyle: (patch: Partial<CmsBlockStyle>) => void;
  onPatchBlock: (patch: Partial<CmsBlock>) => void;
  onEditGlobalTemplate?: (tplId: string) => void;
  onUnlinkGlobal?: () => void;
}) {
  const st = block.style || {};
  const linkedTpl = block.globalTemplateId
    ? (studio.templates || []).find((t) => t.id === block.globalTemplateId)
    : undefined;

  return (
    <div className="space-y-3 pt-2 border-t border-[var(--line)]">
      {block.globalTemplateId && (
        <div className="rounded-xl border border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-800 dark:text-amber-200">
            <Globe className="h-3.5 w-3.5" />
            <span>ویجت سراسری: {linkedTpl?.name || 'متصل'}</span>
          </div>
          <p className="text-[10px] text-amber-700 dark:text-amber-300 leading-relaxed">
            ویرایش منبع این ویجت در تمام صفحاتی که از آن استفاده کرده‌اید اعمال می‌شود.
          </p>
          <div className="flex gap-1.5">
            {onEditGlobalTemplate && linkedTpl && (
              <button type="button" onClick={() => onEditGlobalTemplate(linkedTpl.id)} className="flex-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-bold text-white">
                ویرایش سراسری
              </button>
            )}
            {onUnlinkGlobal && (
              <button type="button" onClick={onUnlinkGlobal} className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 dark:text-amber-200">
                <Link2Off className="h-3 w-3" />
                جدا کردن
              </button>
            )}
          </div>
        </div>
      )}

      <div>
        <label className={LABEL_CLS}>شرط نمایش بر اساس کاربر</label>
        <select
          value={block.displayCondition?.audience || 'all'}
          onChange={(e) => {
            const audience = e.target.value as StudioAudienceCondition;
            onPatchBlock({ displayCondition: audience === 'all' ? undefined : { audience } });
          }}
          className={INPUT_CLS}
        >
          {AUDIENCE_CONDITION_LABELS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={LABEL_CLS}>انیمیشن ورود</label>
          <select
            value={st.motion || 'none'}
            onChange={(e) => onPatchStyle({ motion: e.target.value as StudioMotionPreset })}
            className={INPUT_CLS}
          >
            <option value="none">بدون انیمیشن</option>
            <option value="fade-up">محو به بالا</option>
            <option value="fade-in">ظاهر شدن نرم</option>
            <option value="zoom-in">بزرگ‌نمایی ظریف</option>
            <option value="slide-start">لغزش از کنار</option>
          </select>
        </div>
        <div>
          <label className={LABEL_CLS}>تأخیر (ms)</label>
          <input
            type="number"
            min={0}
            max={800}
            step={50}
            value={st.motionDelay ?? 0}
            onChange={(e) => onPatchStyle({ motionDelay: Number(e.target.value) })}
            className={INPUT_CLS}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={LABEL_CLS}>فاصله خطوط (Line Height)</label>
          <input
            type="number"
            min={1}
            max={2.6}
            step={0.1}
            value={st.lineHeight ?? ''}
            placeholder="پیش‌فرض"
            onChange={(e) => onPatchStyle({ lineHeight: e.target.value ? Number(e.target.value) : undefined })}
            className={INPUT_CLS}
          />
        </div>
        <div>
          <label className={LABEL_CLS}>تاری پس‌زمینه (Blur px)</label>
          <input
            type="number"
            min={0}
            max={24}
            value={st.backdropBlur ?? 0}
            onChange={(e) => onPatchStyle({ backdropBlur: Number(e.target.value) })}
            className={INPUT_CLS}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-[11px] font-medium">
        <label className="inline-flex items-center gap-1.5">
          <input type="checkbox" checked={Boolean(st.hideTablet)} onChange={(e) => onPatchStyle({ hideTablet: e.target.checked })} />
          مخفی در تبلت
        </label>
        <label className="inline-flex items-center gap-1.5">
          <input type="checkbox" checked={Boolean(st.hoverScale)} onChange={(e) => onPatchStyle({ hoverScale: e.target.checked })} />
          بزرگ‌نمایی در هاور
        </label>
        <label className="inline-flex items-center gap-1.5">
          <input type="checkbox" checked={Boolean(st.sticky)} onChange={(e) => onPatchStyle({ sticky: e.target.checked })} />
          چسبان (Sticky)
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={LABEL_CLS}>شناسه لنگر (Anchor ID)</label>
          <input
            type="text"
            dir="ltr"
            value={st.anchorId || ''}
            placeholder="pricing"
            onChange={(e) => onPatchStyle({ anchorId: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '') })}
            className={INPUT_CLS}
          />
        </div>
        <div>
          <label className={LABEL_CLS}>لایه عمق (Z-Index)</label>
          <input
            type="number"
            min={0}
            max={40}
            value={st.zIndex ?? 0}
            onChange={(e) => onPatchStyle({ zIndex: Number(e.target.value) })}
            className={INPUT_CLS}
          />
        </div>
      </div>
    </div>
  );
}

/* ==================== GLOBAL DESIGN SYSTEM + HEADER NAV + ROLE MANAGER ==================== */

export function ProSiteSettingsPanel({
  studio,
  customPages,
  onSaved,
  onError,
  onOpenHeaderPart,
  onOpenFooterPart,
}: {
  studio: StudioConfig;
  customPages: CmsCustomPage[];
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
  onOpenHeaderPart: () => void;
  onOpenFooterPart: () => void;
}) {
  const [ds, setDs] = useState<StudioDesignSystem>(studio.designSystem || {});
  const [nav, setNav] = useState<StudioNavItem[]>(
    studio.headerNav && studio.headerNav.length > 0
      ? studio.headerNav
      : [
          { id: 'nav-home', label: 'خانه', action: 'home', audience: 'all', enabled: true },
          { id: 'nav-search', label: 'نقشه و رزرو', action: 'search', audience: 'all', enabled: true },
          { id: 'nav-shop', label: 'فروشگاه', action: 'shop', audience: 'all', enabled: true },
          { id: 'nav-provider', label: 'پنل سرویس‌دهنده', action: 'provider', audience: 'all', enabled: true },
        ]
  );
  const [hdr, setHdr] = useState<StudioHeaderOptions>(studio.headerOptions || { sticky: true, showBorder: true, showThemeToggle: true });
  const [roleLvl, setRoleLvl] = useState<StudioEditorAccessLevel>(
    studio.roleManager?.contentEditorAccess || 'full_design'
  );
  const [saving, setSaving] = useState(false);

  const saveAll = async () => {
    setSaving(true);
    try {
      await apiFetch('/admin/studio/design-system', {
        method: 'PUT',
        body: JSON.stringify({ designSystem: ds, headerNav: nav, headerOptions: hdr }),
      });
      onSaved('سیستم طراحی و تنظیمات منوی هدر ذخیره و منتشر شد.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ذخیره سیستم طراحی');
    } finally {
      setSaving(false);
    }
  };

  const saveRole = async (next: StudioEditorAccessLevel) => {
    setRoleLvl(next);
    try {
      await apiFetch('/admin/studio/role-manager', {
        method: 'PUT',
        body: JSON.stringify({ contentEditorAccess: next }),
      });
      onSaved('سطح دسترسی ویرایشگر محتوا بروزرسانی شد.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'فقط مدیر اصلی می‌تواند سطح دسترسی نقش‌ها را تغییر دهد.');
    }
  };

  return (
    <div className="space-y-4 pt-3 border-t border-[var(--line)]">
      {/* Header / Footer Parts Shortcuts */}
      <div className="space-y-2">
        <div className="text-[11px] font-extrabold text-[var(--ink)]">بخش‌های سراسری سایت (Theme Parts)</div>
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" onClick={onOpenHeaderPart} className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-2 text-[11px] font-bold hover:border-[var(--primary)]">
            طراحی نوار بالای هدر
          </button>
          <button type="button" onClick={onOpenFooterPart} className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-2 text-[11px] font-bold hover:border-[var(--primary)]">
            طراحی فوتر سراسری
          </button>
        </div>
      </div>

      {/* Global Design System */}
      <div className="space-y-2 pt-2 border-t border-[var(--line)]">
        <div className="text-[11px] font-extrabold text-[var(--ink)]">تایپوگرافی و ابعاد سراسری</div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={LABEL_CLS}>مقیاس فونت ({ds.baseFontScale ?? 100}٪)</label>
            <input type="range" min={92} max={112} value={ds.baseFontScale ?? 100} onChange={(e) => setDs((p) => ({ ...p, baseFontScale: Number(e.target.value) }))} className="w-full" />
          </div>
          <div>
            <label className={LABEL_CLS}>وزن تیترها</label>
            <select value={ds.headingWeight || '800'} onChange={(e) => setDs((p) => ({ ...p, headingWeight: e.target.value as '700' | '800' | '900' }))} className={INPUT_CLS}>
              <option value="700">ضخیم (۷۰۰)</option>
              <option value="800">خیلی ضخیم (۸۰۰)</option>
              <option value="900">فوق ضخیم (۹۰۰)</option>
            </select>
          </div>
          <div>
            <label className={LABEL_CLS}>حداکثر عرض سایت (px)</label>
            <input type="number" min={1024} max={1480} step={20} value={ds.contentMaxWidthPx ?? 1280} onChange={(e) => setDs((p) => ({ ...p, contentMaxWidthPx: Number(e.target.value) }))} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>رنگ مکمل (ثانویه)</label>
            <input type="color" value={ds.secondaryHex || '#0B63E5'} onChange={(e) => setDs((p) => ({ ...p, secondaryHex: e.target.value }))} className="h-8 w-full rounded border border-[var(--line)] bg-transparent p-0.5" />
          </div>
        </div>
      </div>

      {/* Header Navigation Builder */}
      <div className="space-y-2 pt-2 border-t border-[var(--line)]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-extrabold text-[var(--ink)]">سازنده منوی هدر</span>
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
            <input type="checkbox" checked={Boolean(hdr.useCustomNav)} onChange={(e) => setHdr((p) => ({ ...p, useCustomNav: e.target.checked }))} />
            فعال‌سازی منوی سفارشی
          </label>
        </div>
        <div className="flex flex-wrap gap-3 text-[11px]">
          <label className="inline-flex items-center gap-1">
            <input type="checkbox" checked={hdr.sticky !== false} onChange={(e) => setHdr((p) => ({ ...p, sticky: e.target.checked }))} />
            هدر چسبان
          </label>
          <label className="inline-flex items-center gap-1">
            <input type="checkbox" checked={hdr.showBorder !== false} onChange={(e) => setHdr((p) => ({ ...p, showBorder: e.target.checked }))} />
            خط زیر هدر
          </label>
          <label className="inline-flex items-center gap-1">
            <input type="checkbox" checked={hdr.showThemeToggle !== false} onChange={(e) => setHdr((p) => ({ ...p, showThemeToggle: e.target.checked }))} />
            دکمه تم شب/روز
          </label>
        </div>
        {hdr.useCustomNav && (
          <div className="space-y-1.5">
            {nav.map((item, idx) => (
              <div key={item.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-2 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input value={item.label} onChange={(e) => setNav((prev) => prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))} placeholder="عنوان لینک" className={INPUT_CLS} />
                  <button type="button" onClick={() => setNav((prev) => prev.filter((_, i) => i !== idx))} className="p-1 text-rose-500 rounded"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                <CompactActionSelect value={item.action} onChange={(v) => setNav((prev) => prev.map((x, i) => (i === idx ? { ...x, action: v } : x)))} pages={customPages} popups={studio.popups} />
              </div>
            ))}
            {nav.length < 8 && (
              <button
                type="button"
                onClick={() => setNav((prev) => [...prev, { id: makeBlockId('nav'), label: 'لینک جدید', action: 'search', audience: 'all', enabled: true }])}
                className="w-full rounded-lg border border-dashed border-[var(--line)] py-1.5 text-[11px] font-bold text-[var(--studio-ink)] hover:border-[var(--primary)]"
              >
                + افزودن آیتم منو
              </button>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={saving}
        onClick={saveAll}
        className="w-full rounded-xl bg-[var(--primary)] py-2 text-xs font-bold text-white hover:opacity-95 disabled:opacity-60"
      >
        {saving ? 'در حال ذخیره...' : 'ذخیره سیستم طراحی و منو'}
      </button>

      {/* Role Manager */}
      <div className="space-y-1.5 pt-2 border-t border-[var(--line)]">
        <label className="text-[11px] font-extrabold text-[var(--ink)] block">مدیر نقش‌ها (دسترسی ویرایشگر محتوا)</label>
        <select value={roleLvl} onChange={(e) => saveRole(e.target.value as StudioEditorAccessLevel)} className={INPUT_CLS}>
          <option value="full_design">دسترسی کامل طراحی (ساختار + محتوا)</option>
          <option value="content_only">فقط ویرایش متن‌ها (بدون تغییر چیدمان)</option>
          <option value="no_access">بدون دسترسی به صفحه‌ساز</option>
        </select>
      </div>
    </div>
  );
}

/* ==================== LIVE SLOT PREVIEW INSIDE CANVAS ==================== */

export function ProSlotCanvasPreview({
  block,
  ctx,
}: {
  block: CmsBlock;
  ctx: StudioDynamicContext;
}) {
  const meta = SLOT_BLOCK_META[block.type];
  const label = meta?.label || block.title;

  if (block.type === 'SlotProviderHero') {
    const isBanner = block.props.heroVariant === 'banner';
    return (
      <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--card)]">
        {isBanner ? (
          <div className="h-52 relative">
            <img src="/src/assets/images/clinic_reception_luxury_1797497275234.jpg" alt="" className="h-full w-full object-cover" />
            <span className="absolute top-3 start-3 rounded-lg bg-black/65 px-2.5 py-1 text-[10px] font-bold text-white">{label}</span>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-1.5 h-52 p-1.5 relative">
            <img src="/src/assets/images/clinic_reception_luxury_1797497275234.jpg" alt="" className="col-span-2 row-span-2 h-full w-full object-cover rounded-xl" />
            <img src="/src/assets/images/clinic_laser_suite_1797497275594.jpg" alt="" className="h-full w-full object-cover rounded-lg" />
            <img src="/src/assets/images/portfolio_hydrafacial_glow_1797497276666.jpg" alt="" className="h-full w-full object-cover rounded-lg" />
            <img src="/src/assets/images/specialist_doctor_female_1797497278870.jpg" alt="" className="h-full w-full object-cover rounded-lg" />
            <img src="/src/assets/images/portfolio_russian_manicure_1797497277459.jpg" alt="" className="h-full w-full object-cover rounded-lg" />
            <span className="absolute top-3 start-3 rounded-lg bg-black/65 px-2.5 py-1 text-[10px] font-bold text-white">{label}</span>
          </div>
        )}
      </div>
    );
  }

  if (block.type === 'SlotProviderHeader') {
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--primary)]/15 text-[var(--primary)]">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <div className="text-sm font-extrabold text-[var(--ink)]">{ctx.provider?.name}</div>
            <div className="text-xs text-[var(--mut)] flex items-center gap-2 mt-0.5">
              <span>{ctx.provider?.neighborhood}، تهران</span>
              <span className="inline-flex items-center gap-0.5 text-[var(--ink)] font-bold"><Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {ctx.provider?.rating}</span>
            </div>
          </div>
        </div>
        <span className="rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white">رزرو نوبت آنلاین</span>
      </div>
    );
  }

  if (block.type === 'SlotProviderKpis' || block.type === 'SlotSpecialistKpis') {
    const kpis =
      block.type === 'SlotSpecialistKpis'
        ? [
            { v: ctx.staff?.rating || '۴.۹', l: 'امتیاز تخصصی' },
            { v: ctx.staff?.reviewCount || '۸۶', l: 'نظر مراجعین' },
            { v: ctx.staff?.experience || '۹ سال', l: 'سابقه فعالیت' },
            { v: ctx.staff?.bookings || '۶۴۰', l: 'نوبت موفق' },
          ]
        : [
            { v: ctx.provider?.rating || '۴.۹', l: 'امتیاز کل' },
            { v: ctx.provider?.reviewCount || '۱۴۲', l: 'دیدگاه ثبت‌شده' },
            { v: ctx.provider?.experience || '۱۱ سال', l: 'سابقه مرکز' },
            { v: ctx.provider?.staffCount || '۶', l: 'متخصص فعال' },
          ];
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] grid grid-cols-2 sm:grid-cols-4 divide-x divide-x-reverse divide-[var(--line)]">
        {kpis.map((k) => (
          <div key={k.l} className={block.props.compactKpis ? 'p-2.5 text-center' : 'p-4 text-center'}>
            <div className="text-lg font-extrabold text-[var(--ink)] tabular-nums">{k.v}</div>
            <div className="text-[11px] text-[var(--mut)]">{k.l}</div>
          </div>
        ))}
      </div>
    );
  }

  if (block.type === 'SlotSpecialistHero') {
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
        <div className="sm:col-span-4 aspect-[4/3] rounded-xl overflow-hidden bg-[var(--surface)]">
          <img src="/src/assets/images/specialist_doctor_female_1797497278870.jpg" alt="" className="h-full w-full object-cover" />
        </div>
        <div className="sm:col-span-8 space-y-2">
          <div className="text-[11px] font-semibold text-[var(--primary)]">{ctx.provider?.name}</div>
          <div className="text-lg font-extrabold text-[var(--ink)]">{ctx.staff?.name}</div>
          <div className="text-xs text-[var(--mut)]">{ctx.staff?.title}</div>
          <div className="pt-1">
            <span className="inline-block rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white">رزرو مستقیم با {ctx.staff?.name}</span>
          </div>
        </div>
      </div>
    );
  }

  const iconMap: Record<string, typeof Building2> = {
    SlotProviderTabs: Building2,
    SlotSpecialistTabs: UserCheck,
    SlotSearchExplorer: MapPin,
    SlotShopCatalog: ShoppingBag,
    SlotCustomerAccount: User,
    SlotProviderWorkspace: Briefcase,
    SlotStaffWorkspace: Award,
  };
  const Icon = iconMap[block.type] || Building2;
  return (
    <div className="rounded-2xl border border-dashed border-[var(--primary)]/45 bg-[var(--card)] p-6 text-center space-y-2">
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--studio-soft)] text-[var(--studio-ink)]">
        <Icon className="h-5 w-5" />
      </div>
      <div className="text-sm font-extrabold text-[var(--ink)]">{label}</div>
      <p className="text-xs text-[var(--mut)] max-w-md mx-auto">{meta?.desc}</p>
      <div className="text-[10px] font-semibold text-[var(--studio-ink)]">
        بخش زنده اپلیکیشن — هنگام مشاهده کاربران، داده‌های واقعی اینجا نمایش داده می‌شود
      </div>
    </div>
  );
}
