import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BookmarkPlus,
  Copy,
  CornerRightUp,
  Eye,
  EyeOff,
  Globe,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  Trash2,
  Type,
} from 'lucide-react';
import {
  BRAND_COLOR_PRESETS,
  BUILTIN_BLOCK_META,
  CUSTOM_WIDGET_CATALOG,
  isContainerBlock,
  isCustomBlock,
  makeBlockId,
  normalizeHex,
  STUDIO_ICON_OPTIONS,
  SURFACE_TONE_OPTIONS,
} from '../lib/studioHelpers';
import { isProWidgetType, isSlotBlock, SLOT_BLOCK_META } from '../lib/studioProCatalog';
import { toPersianDigits } from '../shared/fa';
import type {
  CmsBlock,
  CmsBlockItem,
  CmsBlockStyle,
  CmsCustomPage,
  StudioConfig,
  StudioLogoMode,
  StudioMediaAsset,
  StudioSurfaceTone,
  StudioThemeConfig,
} from '../shared/types';
import { StudioDynamicIcon } from './StudioBlockRenderer';
import { StudioBrandLogo } from './StudioBrandLogo';
import { StudioMediaPicker } from './StudioMediaPicker';
import {
  DynamicTagPicker,
  ProAdvancedControls,
  ProSiteSettingsPanel,
  ProWidgetContentInspector,
  SlotBlockInspector,
} from './StudioProInspector';

export interface ActionOption {
  value: string;
  label: string;
}

/* ==================== SMALL REUSABLE CONTROLS ==================== */

function SectionGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2.5 border-b border-[var(--line)] pb-4 last:border-b-0 last:pb-0">
      <div className="text-[11px] font-extrabold text-[var(--mut)]">{title}</div>
      {children}
    </div>
  );
}

function RangeField({
  label,
  value,
  min,
  max,
  step = 1,
  unit = 'px',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold text-[var(--ink)]">{label}</span>
        <span className="font-mono-tabular text-[var(--mut)] tabular-nums" dir="ltr">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--primary)] cursor-pointer"
      />
    </div>
  );
}

function ColorField({
  label,
  value,
  fallback = '#22A958',
  onChange,
  onClear,
}: {
  label: string;
  value: string | undefined;
  fallback?: string;
  onChange: (hex: string) => void;
  onClear?: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-[11px]">
      <span className="font-semibold text-[var(--ink)] truncate">{label}</span>
      <div className="flex items-center gap-1.5 shrink-0">
        {value && onClear && (
          <button
            type="button"
            onClick={onClear}
            title="پاک کردن رنگ"
            className="text-[10px] text-[var(--mut)] hover:text-rose-600"
          >
            پاک
          </button>
        )}
        <span className="font-mono-tabular text-[10px] text-[var(--mut)]" dir="ltr">
          {value || 'پیش‌فرض'}
        </span>
        <input
          type="color"
          value={normalizeHex(value, fallback)}
          onChange={(e) => onChange(e.target.value)}
          className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
        />
      </div>
    </div>
  );
}

function ActionField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: ActionOption[];
  onChange: (next: string) => void;
}) {
  const isExternal = value.startsWith('url:');
  const isAnchor = value.startsWith('anchor:');
  const isTel = value.startsWith('tel:');
  const selectVal = isExternal
    ? '__external__'
    : isAnchor
    ? '__anchor__'
    : isTel
    ? '__tel__'
    : options.some((o) => o.value === value)
    ? value
    : 'search';
  const extUrl = isExternal ? value.slice(4) : '';
  const anchorVal = isAnchor ? value.slice(7) : '';
  const telVal = isTel ? value.slice(4) : '';

  return (
    <div className="space-y-1.5">
      <label className="block text-[11px] font-semibold text-[var(--ink)]">{label}</label>
      <select
        value={selectVal}
        onChange={(e) => {
          const v = e.target.value;
          if (v === '__external__') onChange('url:https://');
          else if (v === '__anchor__') onChange('anchor:section-1');
          else if (v === '__tel__') onChange('tel:+982100000000');
          else onChange(v);
        }}
        className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        <option value="__anchor__">اسکرول به بخش (#ID)</option>
        <option value="__tel__">تماس تلفنی (tel:)</option>
        <option value="__external__">لینک خارجی (https://...)</option>
      </select>
      {isExternal && (
        <input
          type="url"
          dir="ltr"
          value={extUrl}
          onChange={(e) => onChange(`url:${e.target.value}`)}
          placeholder="https://example.com"
          className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
        />
      )}
      {isAnchor && (
        <input
          type="text"
          dir="ltr"
          value={anchorVal}
          onChange={(e) => onChange(`anchor:${e.target.value.replace(/[^a-zA-Z0-9_-]/g, '')}`)}
          placeholder="pricing"
          className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
        />
      )}
      {isTel && (
        <input
          type="tel"
          dir="ltr"
          value={telVal}
          onChange={(e) => onChange(`tel:${e.target.value.replace(/[^0-9+]/g, '')}`)}
          placeholder="+982100000000"
          className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
        />
      )}
    </div>
  );
}

function IconSelectField({
  label,
  value,
  allowNone = false,
  onChange,
}: {
  label: string;
  value: string;
  allowNone?: boolean;
  onChange: (next: string) => void;
}) {
  return (
    <div className="space-y-1">
      <label className="block text-[11px] font-semibold text-[var(--ink)]">{label}</label>
      <div className="grid grid-cols-6 gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-1.5 max-h-36 overflow-y-auto">
        {allowNone && (
          <button
            type="button"
            onClick={() => onChange('')}
            title="بدون آیکن"
            className={`flex h-8 items-center justify-center rounded-md text-[10px] font-bold transition-colors ${
              !value ? 'bg-[var(--primary)] text-white' : 'text-[var(--mut)] hover:bg-[var(--surface)]'
            }`}
          >
            خالی
          </button>
        )}
        {STUDIO_ICON_OPTIONS.map((ic) => {
          const active = value === ic.value;
          return (
            <button
              key={ic.value}
              type="button"
              onClick={() => onChange(ic.value)}
              title={ic.label}
              className={`flex h-8 items-center justify-center rounded-md transition-colors ${
                active ? 'bg-[var(--primary)] text-white' : 'text-[var(--ink)] hover:bg-[var(--surface)]'
              }`}
            >
              <StudioDynamicIcon name={ic.value} className="h-4 w-4" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ItemsEditor({
  items,
  titleLabel,
  bodyLabel,
  showBody = true,
  showIcon = false,
  addLabel,
  onChange,
}: {
  items: CmsBlockItem[];
  titleLabel: string;
  bodyLabel?: string;
  showBody?: boolean;
  showIcon?: boolean;
  addLabel: string;
  onChange: (next: CmsBlockItem[]) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-[var(--ink)]">
          آیتم‌ها ({toPersianDigits(items.length)})
        </span>
        <button
          type="button"
          onClick={() =>
            onChange([
              ...items,
              { id: makeBlockId('it'), title: 'آیتم جدید', body: showBody ? 'توضیح کوتاه...' : '', icon: showIcon ? 'Star' : undefined },
            ])
          }
          className="inline-flex items-center gap-1 rounded-md bg-[var(--studio-soft)] px-2 py-1 text-[11px] font-bold text-[var(--studio-ink)] hover:opacity-90"
        >
          <Plus className="h-3 w-3" />
          {addLabel}
        </button>
      </div>
      <div className="space-y-2">
        {items.map((it, idx) => (
          <div key={it.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-[var(--mut)]">مورد {toPersianDigits(idx + 1)}</span>
              {items.length > 1 && (
                <button
                  type="button"
                  onClick={() => onChange(items.filter((_, i) => i !== idx))}
                  className="text-[var(--mut)] hover:text-rose-600"
                  title="حذف مورد"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <input
              type="text"
              value={it.title}
              placeholder={titleLabel}
              onChange={(e) => onChange(items.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)))}
              className="h-8 w-full rounded-md border border-[var(--line)] bg-[var(--card)] px-2.5 text-xs text-[var(--ink)]"
            />
            {showBody && (
              <textarea
                rows={2}
                value={it.body}
                placeholder={bodyLabel}
                onChange={(e) => onChange(items.map((x, i) => (i === idx ? { ...x, body: e.target.value } : x)))}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
              />
            )}
            {showIcon && (
              <select
                value={it.icon || 'Sparkles'}
                onChange={(e) => onChange(items.map((x, i) => (i === idx ? { ...x, icon: e.target.value } : x)))}
                className="h-8 w-full rounded-md border border-[var(--line)] bg-[var(--card)] px-2 text-xs text-[var(--ink)]"
              >
                {STUDIO_ICON_OPTIONS.map((ic) => (
                  <option key={ic.value} value={ic.value}>
                    آیکن: {ic.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==================== SITE SETTINGS & LOGO PANEL ==================== */

export function StudioSiteSettingsPanel({
  theme,
  promoBannerText,
  enablePromoBanner,
  mediaLibrary,
  saving,
  dirty,
  onChangeTheme,
  onChangePromo,
  onMediaUploaded,
  onMediaDeleted,
  onSaveNow,
  studio,
  customPages,
  onProSaved,
  onProError,
  onOpenHeaderPart,
  onOpenFooterPart,
}: {
  theme: StudioThemeConfig;
  promoBannerText: string;
  enablePromoBanner: boolean;
  mediaLibrary: StudioMediaAsset[];
  saving: boolean;
  dirty: boolean;
  onChangeTheme: (next: StudioThemeConfig) => void;
  onChangePromo: (text: string, enabled: boolean) => void;
  onMediaUploaded: (asset: StudioMediaAsset) => void;
  onMediaDeleted: (id: string) => void;
  onSaveNow: () => void;
  studio?: StudioConfig;
  customPages?: CmsCustomPage[];
  onProSaved?: (msg: string) => void;
  onProError?: (msg: string) => void;
  onOpenHeaderPart?: () => void;
  onOpenFooterPart?: () => void;
}) {
  const mode: StudioLogoMode = theme.logoMode || 'logo_and_text';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
        <div>
          <div className="text-xs font-extrabold text-[var(--ink)]">هویت برند، لوگو و تنظیمات سایت</div>
          <div className="text-[10px] text-[var(--mut)] mt-0.5">تغییرات مستقیماً روی هدر و کل سایت اعمال می‌شود</div>
        </div>
        {dirty && (
          <button
            type="button"
            disabled={saving}
            onClick={onSaveNow}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--primary)] px-2.5 text-[11px] font-bold text-white disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="h-3 w-3" />
            ذخیره
          </button>
        )}
      </div>

      <SectionGroup title="لوگوی اصلی سایت">
        <div className="flex items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface)] py-3 px-4">
          <StudioBrandLogo theme={theme} accentColor={normalizeHex(theme.primaryHex, '#22A958')} />
        </div>

        <StudioMediaPicker
          label="تصویر لوگو (تم روشن)"
          value={theme.logoUrl || ''}
          mediaLibrary={mediaLibrary}
          onChange={(url) => onChangeTheme({ ...theme, logoUrl: url })}
          onMediaUploaded={onMediaUploaded}
          onMediaDeleted={onMediaDeleted}
          placeholder="آپلود PNG شفاف"
          compact
        />

        <StudioMediaPicker
          label="تصویر لوگو (تم تیره — اختیاری)"
          value={theme.logoDarkUrl || ''}
          mediaLibrary={mediaLibrary}
          onChange={(url) => onChangeTheme({ ...theme, logoDarkUrl: url })}
          onMediaUploaded={onMediaUploaded}
          onMediaDeleted={onMediaDeleted}
          placeholder="همان لوگوی اصلی"
          compact
        />

        <div className="space-y-1">
          <label className="block text-[11px] font-semibold text-[var(--ink)]">حالت نمایش لوگو در هدر</label>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--surface)] p-1 text-[10px] font-bold">
            {[
              { v: 'logo_and_text', l: 'لوگو + نام' },
              { v: 'logo_only', l: 'فقط لوگو' },
              { v: 'text_only', l: 'فقط نام' },
            ].map((m) => (
              <button
                key={m.v}
                type="button"
                onClick={() => onChangeTheme({ ...theme, logoMode: m.v as StudioLogoMode })}
                className={`rounded-md py-1.5 whitespace-nowrap ${mode === m.v ? 'bg-[var(--card)] text-[var(--studio-ink)] shadow-sm' : 'text-[var(--mut)]'}`}
              >
                {m.l}
              </button>
            ))}
          </div>
        </div>

        <RangeField
          label="ارتفاع لوگو"
          value={theme.logoHeightPx ?? 32}
          min={20}
          max={56}
          onChange={(v) => onChangeTheme({ ...theme, logoHeightPx: v })}
        />
        <RangeField
          label="گردی گوشه لوگو"
          value={theme.logoRadiusPx ?? 8}
          min={0}
          max={28}
          onChange={(v) => onChangeTheme({ ...theme, logoRadiusPx: v })}
        />

        {!theme.logoUrl && (
          <IconSelectField
            label="یا انتخاب نشان آیکنی برای لوگو"
            value={theme.logoIcon || ''}
            allowNone
            onChange={(v) => onChangeTheme({ ...theme, logoIcon: v })}
          />
        )}
      </SectionGroup>

      <SectionGroup title="نام برند و هدر">
        <div className="space-y-2">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">نام برند</label>
            <input
              type="text"
              value={theme.brandName}
              onChange={(e) => onChangeTheme({ ...theme, brandName: e.target.value })}
              className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">شعار کوتاه</label>
            <input
              type="text"
              value={theme.tagline}
              onChange={(e) => onChangeTheme({ ...theme, tagline: e.target.value })}
              className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن دکمه ورود در هدر</label>
            <input
              type="text"
              value={theme.headerCtaLabel || ''}
              placeholder="ورود / ثبت‌نام"
              onChange={(e) => onChangeTheme({ ...theme, headerCtaLabel: e.target.value })}
              className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
            />
          </div>
          <ColorField
            label="رنگ پس‌زمینه هدر"
            value={theme.headerBgHex}
            fallback="#FFFFFF"
            onChange={(hex) => onChangeTheme({ ...theme, headerBgHex: hex })}
            onClear={() => onChangeTheme({ ...theme, headerBgHex: '' })}
          />
        </div>
      </SectionGroup>

      <SectionGroup title="رنگ‌بندی کلی سایت">
        <div className="grid grid-cols-2 gap-1.5">
          {BRAND_COLOR_PRESETS.slice(0, 6).map((p) => {
            const active = theme.primaryHex.toLowerCase() === p.primary.toLowerCase();
            return (
              <button
                key={p.name}
                type="button"
                onClick={() => onChangeTheme({ ...theme, primaryHex: p.primary, accentHex: p.accent })}
                className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10px] font-semibold ${
                  active ? 'border-[var(--primary)] bg-[var(--studio-soft)] text-[var(--studio-ink)]' : 'border-[var(--line)] text-[var(--ink)]'
                }`}
              >
                <span className="h-3.5 w-3.5 rounded-full shrink-0 border border-black/15" style={{ backgroundColor: p.primary }} />
                <span className="truncate">{p.name}</span>
              </button>
            );
          })}
        </div>
        <ColorField
          label="رنگ اصلی برند"
          value={theme.primaryHex}
          fallback="#22A958"
          onChange={(hex) => onChangeTheme({ ...theme, primaryHex: hex })}
        />
        <ColorField
          label="رنگ مکمل"
          value={theme.accentHex}
          fallback="#0B63E5"
          onChange={(hex) => onChangeTheme({ ...theme, accentHex: hex })}
        />
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--surface)] p-1 text-[10px] font-bold">
          {[
            { v: 'sharp', l: 'کلاسیک' },
            { v: 'rounded', l: 'استاندارد' },
            { v: 'soft', l: 'خیلی گرد' },
          ].map((r) => (
            <button
              key={r.v}
              type="button"
              onClick={() => onChangeTheme({ ...theme, radiusPreset: r.v as StudioThemeConfig['radiusPreset'] })}
              className={`rounded-md py-1.5 ${theme.radiusPreset === r.v ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'}`}
            >
              {r.l}
            </button>
          ))}
        </div>
      </SectionGroup>

      <SectionGroup title="نوار بالا و فوتر">
        <label className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink)] cursor-pointer">
          <span>نمایش نوار اطلاعیه بالای صفحه اول</span>
          <input
            type="checkbox"
            checked={enablePromoBanner}
            onChange={(e) => onChangePromo(promoBannerText, e.target.checked)}
            className="h-4 w-4 accent-[var(--primary)]"
          />
        </label>
        <input
          type="text"
          value={promoBannerText}
          onChange={(e) => onChangePromo(e.target.value, enablePromoBanner)}
          placeholder="متن نوار اطلاع‌رسانی..."
          className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
        />
        <div>
          <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن پایین صفحه (فوتر)</label>
          <textarea
            rows={2}
            value={theme.footerText}
            onChange={(e) => onChangeTheme({ ...theme, footerText: e.target.value })}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
          />
        </div>
      </SectionGroup>
      {studio && customPages && onProSaved && onProError && onOpenHeaderPart && onOpenFooterPart && (
        <div className="pt-2 border-t border-[var(--line)]">
          <ProSiteSettingsPanel
            studio={studio}
            customPages={customPages}
            onSaved={onProSaved}
            onError={onProError}
            onOpenHeaderPart={onOpenHeaderPart}
            onOpenFooterPart={onOpenFooterPart}
          />
        </div>
      )}
    </div>
  );
}

/* ==================== ELEMENTOR 3-TAB INSPECTOR ==================== */

export function StudioElementInspector({
  block,
  parentId,
  target,
  subTab,
  onSubTabChange,
  heroHeadline,
  heroSubheadline,
  promoBannerText,
  onChangeHero,
  actionOptions,
  mediaLibrary,
  onMediaUploaded,
  onMediaDeleted,
  onUpdate,
  onSelectParent,
  onAddColumnToContainer,
  onOpenWidgetsForContainer,
  onDuplicate,
  onToggleVisible,
  onDelete,
  onSaveAsTemplate,
  studio,
  customPages,
  onMediaChanged,
  onSaveAsGlobal,
  onEditGlobalTemplate,
  onUnlinkGlobal,
}: {
  block: CmsBlock;
  parentId: string | null;
  target: string;
  subTab: 'content' | 'style' | 'advanced';
  onSubTabChange: (t: 'content' | 'style' | 'advanced') => void;
  heroHeadline: string;
  heroSubheadline: string;
  promoBannerText: string;
  onChangeHero: (field: 'headline' | 'subheadline' | 'promo', val: string) => void;
  actionOptions: ActionOption[];
  mediaLibrary: StudioMediaAsset[];
  onMediaUploaded: (asset: StudioMediaAsset) => void;
  onMediaDeleted: (id: string) => void;
  onUpdate: (updater: (b: CmsBlock) => CmsBlock) => void;
  onSelectParent: () => void;
  onAddColumnToContainer: (id: string) => void;
  onOpenWidgetsForContainer: (id: string) => void;
  onDuplicate: (id: string) => void;
  onToggleVisible: (id: string) => void;
  onDelete: (id: string) => void;
  onSaveAsTemplate: (block: CmsBlock) => void;
  studio?: StudioConfig;
  customPages?: CmsCustomPage[];
  onMediaChanged?: () => void;
  onSaveAsGlobal?: (block: CmsBlock) => void;
  onEditGlobalTemplate?: (tplId: string) => void;
  onUnlinkGlobal?: (blockId: string) => void;
}) {
  const custom = isCustomBlock(block.type);
  const slotBlock = isSlotBlock(block.type);
  const proWidget = custom && isProWidgetType(block.type);
  const container = isContainerBlock(block.type);
  const st: CmsBlockStyle = block.style || {};

  const setProp = (key: string, val: string | number | boolean) =>
    onUpdate((b) => ({ ...b, props: { ...b.props, [key]: val } }));

  const setStyle = (patch: Partial<CmsBlockStyle>) =>
    onUpdate((b) => ({ ...b, style: { ...(b.style || {}), ...patch } }));

  const typeLabel = custom
    ? CUSTOM_WIDGET_CATALOG.find((w) => w.type === block.type)?.label || block.type
    : SLOT_BLOCK_META[block.type]?.label || BUILTIN_BLOCK_META[block.type]?.label || block.type;

  const primaryTextKey = (['text', 'headline', 'title', 'heading', 'label', 'body'] as const).find(
    (k) => typeof block.props[k] === 'string'
  );

  const activeTab = custom ? subTab : 'content';

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold text-[var(--mut)]">{typeLabel}</div>
          <div className="text-xs font-extrabold text-[var(--ink)] truncate">{block.title}</div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {parentId && (
            <button
              type="button"
              onClick={onSelectParent}
              title="انتخاب کانتینر والد"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)]"
            >
              <CornerRightUp className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleVisible(block.id)}
            title={block.visible ? 'مخفی کردن' : 'نمایش دادن'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)]"
          >
            {block.visible ? <Eye className="h-3.5 w-3.5 text-emerald-600" /> : <EyeOff className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* 3 Elementor Tabs */}
      {custom && (
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--surface)] p-1 text-[11px] font-bold">
          {[
            { id: 'content', label: container ? 'طرح‌بندی' : 'محتوا', icon: Type },
            { id: 'style', label: 'استایل', icon: Palette },
            { id: 'advanced', label: 'پیشرفته', icon: Settings2 },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSubTabChange(t.id as typeof subTab)}
                className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 whitespace-nowrap transition-colors ${
                  active ? 'bg-[var(--card)] text-[var(--studio-ink)] shadow-sm' : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* ==================== TAB 1: CONTENT / LAYOUT ==================== */}
      {activeTab === 'content' && (
        <div className="space-y-4">
          {!custom && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">عنوان نمایشی بخش</label>
                <input
                  type="text"
                  value={block.title}
                  onChange={(e) => onUpdate((b) => ({ ...b, title: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>

              {block.type === 'HeroBlock' && target === 'home' && (
                <>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">تیتر اصلی اسلایدر</label>
                    <input
                      type="text"
                      value={heroHeadline}
                      onChange={(e) => onChangeHero('headline', e.target.value)}
                      className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">زیرتیتر توضیحی</label>
                    <textarea
                      rows={3}
                      value={heroSubheadline}
                      onChange={(e) => onChangeHero('subheadline', e.target.value)}
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs text-[var(--ink)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن نوار اطلاعیه بالا</label>
                    <input
                      type="text"
                      value={promoBannerText}
                      onChange={(e) => onChangeHero('promo', e.target.value)}
                      className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                    />
                  </div>
                </>
              )}

              {block.type === 'FeaturedProvidersBlock' && (
                <>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">زیرعنوان</label>
                    <input
                      type="text"
                      value={String(block.props.subtitle || '')}
                      onChange={(e) => setProp('subtitle', e.target.value)}
                      className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                    />
                  </div>
                  <RangeField
                    label="حداکثر تعداد کارت"
                    value={Number(block.props.maxItems) || 6}
                    min={2}
                    max={12}
                    unit=""
                    onChange={(v) => setProp('maxItems', v)}
                  />
                </>
              )}

              {(block.type === 'ProductsRailBlock' || block.type === 'ClubRewardsBlock') && (
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">زیرعنوان</label>
                  <input
                    type="text"
                    value={String(block.props.subtitle || '')}
                    onChange={(e) => setProp('subtitle', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                  />
                </div>
              )}

              {block.type === 'ProviderCtaBlock' && (
                <>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">تیتر بنر دعوت</label>
                    <input
                      type="text"
                      value={String(block.props.headline || '')}
                      onChange={(e) => setProp('headline', e.target.value)}
                      className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">توضیحات</label>
                    <textarea
                      rows={2}
                      value={String(block.props.subline || '')}
                      onChange={(e) => setProp('subline', e.target.value)}
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs text-[var(--ink)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن دکمه</label>
                    <input
                      type="text"
                      value={String(block.props.ctaLabel || '')}
                      onChange={(e) => setProp('ctaLabel', e.target.value)}
                      className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                    />
                  </div>
                </>
              )}

              {slotBlock && <SlotBlockInspector block={block} onPatchProp={setProp} />}

              {slotBlock && studio && (
                <ProAdvancedControls
                  block={block}
                  studio={studio}
                  onPatchStyle={setStyle}
                  onPatchBlock={(patch) => onUpdate((b) => ({ ...b, ...patch }))}
                />
              )}

              <p className="text-[11px] text-[var(--mut)] leading-relaxed">
                این بخش از داده‌های زنده سایت پر می‌شود. می‌توانید آن را مخفی یا حذف کنید و هر زمان از تب «المان‌ها» دوباره اضافه نمایید.
              </p>

              <button
                type="button"
                onClick={() => onDelete(block.id)}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/30"
              >
                <Trash2 className="h-3.5 w-3.5" />
                حذف از این صفحه
              </button>
            </div>
          )}

          {/* PRO WIDGETS CONTENT */}
          {proWidget && studio && customPages && (
            <ProWidgetContentInspector
              block={block}
              studio={studio}
              customPages={customPages}
              onPatchProp={setProp}
              onPatchItems={(items) => onUpdate((b) => ({ ...b, items }))}
              onMediaChanged={() => onMediaChanged?.()}
            />
          )}

          {/* QUICK DYNAMIC TAG INSERT FOR STANDARD WIDGETS */}
          {custom && !proWidget && !container && primaryTextKey && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2">
              <span className="text-[11px] font-semibold text-[var(--mut)]">درج داده پویا در متن اصلی</span>
              <DynamicTagPicker
                onInsert={(token) => {
                  const cur = String(block.props[primaryTextKey] || '');
                  setProp(primaryTextKey, cur ? `${cur} ${token}` : token);
                }}
              />
            </div>
          )}

          {/* CONTAINER LAYOUT */}
          {block.type === 'CustomContainerBlock' && (
            <>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenWidgetsForContainer(block.id)}
                  className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-[var(--primary)] px-2.5 text-[11px] font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  افزودن المان داخل
                </button>
                <button
                  type="button"
                  onClick={() => onAddColumnToContainer(block.id)}
                  className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--primary)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  افزودن ستون
                </button>
              </div>

              <SectionGroup title="نوع چیدمان کانتینر">
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--surface)] p-1 text-[11px] font-bold">
                  {[
                    { v: 'flex-col', l: 'ستونی' },
                    { v: 'flex-row', l: 'افقی' },
                    { v: 'grid', l: 'شبکه (گرید)' },
                  ].map((m) => (
                    <button
                      key={m.v}
                      type="button"
                      onClick={() => setProp('layout', m.v)}
                      className={`rounded-md py-1.5 whitespace-nowrap ${
                        String(block.props.layout || 'flex-col') === m.v
                          ? 'bg-[var(--card)] text-[var(--studio-ink)] shadow-sm'
                          : 'text-[var(--mut)]'
                      }`}
                    >
                      {m.l}
                    </button>
                  ))}
                </div>

                {String(block.props.layout || 'flex-col') === 'grid' && (
                  <>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-[var(--ink)]">تعداد ستون دسکتاپ</label>
                      <div className="grid grid-cols-6 gap-1">
                        {[1, 2, 3, 4, 5, 6].map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setProp('columns', c)}
                            className={`h-8 rounded-lg border text-xs font-bold tabular-nums ${
                              (Number(block.props.columns) || 2) === c
                                ? 'border-[var(--primary)] bg-[var(--studio-soft)] text-[var(--studio-ink)]'
                                : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                            }`}
                          >
                            {toPersianDigits(c)}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-[var(--ink)]">تعداد ستون موبایل</label>
                      <div className="grid grid-cols-2 gap-1">
                        {[1, 2].map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setProp('mobileColumns', c)}
                            className={`h-8 rounded-lg border text-xs font-bold tabular-nums ${
                              (Number(block.props.mobileColumns) || 1) === c
                                ? 'border-[var(--primary)] bg-[var(--studio-soft)] text-[var(--studio-ink)]'
                                : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                            }`}
                          >
                            {toPersianDigits(c)} ستون
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                <RangeField
                  label="فاصله بین المان‌ها (Gap)"
                  value={Number(block.props.gap ?? 16)}
                  min={0}
                  max={64}
                  step={2}
                  onChange={(v) => setProp('gap', v)}
                />

                {String(block.props.layout || 'flex-col') !== 'grid' && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">چینش محور اصلی</label>
                      <select
                        value={String(block.props.justify || 'start')}
                        onChange={(e) => setProp('justify', e.target.value)}
                        className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                      >
                        <option value="start">ابتدا (راست)</option>
                        <option value="center">وسط</option>
                        <option value="end">انتها (چپ)</option>
                        <option value="between">فاصله یکنواخت</option>
                        <option value="around">فضای اطراف برابر</option>
                      </select>
                    </div>
                    {String(block.props.layout) === 'flex-row' && (
                      <label className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink)] cursor-pointer">
                        <span>شکستن خودکار به خط بعد (Wrap)</span>
                        <input
                          type="checkbox"
                          checked={block.props.wrap !== false}
                          onChange={(e) => setProp('wrap', e.target.checked)}
                          className="h-4 w-4 accent-[var(--primary)]"
                        />
                      </label>
                    )}
                  </>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">تراز عرضی آیتم‌ها</label>
                  <select
                    value={String(block.props.alignItems || 'stretch')}
                    onChange={(e) => setProp('alignItems', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                  >
                    <option value="stretch">هم‌ارتفاع (کشیده)</option>
                    <option value="start">ابتدا</option>
                    <option value="center">وسط</option>
                    <option value="end">انتها</option>
                  </select>
                </div>
              </SectionGroup>
            </>
          )}

          {/* HEADING */}
          {block.type === 'CustomHeadingBlock' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن سرتیتر</label>
                <textarea
                  rows={2}
                  value={String(block.props.text || '')}
                  onChange={(e) => setProp('text', e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs text-[var(--ink)]"
                />
              </div>
              <div className="grid grid-cols-4 gap-1 rounded-lg bg-[var(--surface)] p-1 text-xs font-bold">
                {(['h1', 'h2', 'h3', 'h4'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setProp('tag', t)}
                    className={`rounded-md py-1 uppercase ${String(block.props.tag || 'h2') === t ? 'bg-[var(--card)] text-[var(--studio-ink)] shadow-sm' : 'text-[var(--mut)]'}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <ActionField
                label="لینک سرتیتر (اختیاری)"
                value={String(block.props.linkAction || 'none')}
                options={actionOptions}
                onChange={(v) => setProp('linkAction', v)}
              />
            </div>
          )}

          {/* TEXT */}
          {block.type === 'CustomTextBlock' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن</label>
                <textarea
                  rows={6}
                  value={String(block.props.text || '')}
                  onChange={(e) => setProp('text', e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs text-[var(--ink)] leading-relaxed"
                />
              </div>
              <label className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink)] cursor-pointer">
                <span>نمایش هر خط به‌صورت لیست بولت‌دار</span>
                <input
                  type="checkbox"
                  checked={Boolean(block.props.asList)}
                  onChange={(e) => setProp('asList', e.target.checked)}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
              </label>
            </div>
          )}

          {/* IMAGE */}
          {block.type === 'CustomImageBlock' && (
            <div className="space-y-3">
              <StudioMediaPicker
                label="تصویر"
                value={String(block.props.imageUrl || '')}
                mediaLibrary={mediaLibrary}
                onChange={(url) => setProp('imageUrl', url)}
                onMediaUploaded={onMediaUploaded}
                onMediaDeleted={onMediaDeleted}
              />
              <RangeField
                label="ارتفاع تصویر"
                value={Number(block.props.heightPx || 220)}
                min={80}
                max={600}
                step={4}
                onChange={(v) => setProp('heightPx', v)}
              />
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">نحوه نمایش تصویر</label>
                <select
                  value={String(block.props.objectFit || 'cover')}
                  onChange={(e) => setProp('objectFit', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                >
                  <option value="cover">پر کردن کادر (Cover)</option>
                  <option value="contain">نمایش کامل بدون برش (Contain)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">زیرنویس تصویر (اختیاری)</label>
                <input
                  type="text"
                  value={String(block.props.caption || '')}
                  onChange={(e) => setProp('caption', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <ActionField
                label="لینک روی تصویر"
                value={String(block.props.linkAction || 'none')}
                options={actionOptions}
                onChange={(v) => setProp('linkAction', v)}
              />
            </div>
          )}

          {/* BUTTON */}
          {block.type === 'CustomButtonBlock' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن دکمه</label>
                <input
                  type="text"
                  value={String(block.props.label || '')}
                  onChange={(e) => setProp('label', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <ActionField
                label="مقصد دکمه"
                value={String(block.props.ctaAction || 'search')}
                options={actionOptions}
                onChange={(v) => setProp('ctaAction', v)}
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">مدل دکمه</label>
                  <select
                    value={String(block.props.variant || 'solid')}
                    onChange={(e) => setProp('variant', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-xs text-[var(--ink)]"
                  >
                    <option value="solid">توپر</option>
                    <option value="outline">خط‌دار</option>
                    <option value="soft">نرم</option>
                    <option value="ghost">متنی</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">اندازه</label>
                  <select
                    value={String(block.props.size || 'md')}
                    onChange={(e) => setProp('size', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-xs text-[var(--ink)]"
                  >
                    <option value="sm">کوچک</option>
                    <option value="md">متوسط</option>
                    <option value="lg">بزرگ</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink)] cursor-pointer">
                <span>تمام‌عرض</span>
                <input
                  type="checkbox"
                  checked={Boolean(block.props.fullWidth)}
                  onChange={(e) => setProp('fullWidth', e.target.checked)}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
              </label>
              <IconSelectField
                label="آیکن دکمه (اختیاری)"
                value={String(block.props.icon || '')}
                allowNone
                onChange={(v) => setProp('icon', v)}
              />
            </div>
          )}

          {/* ICON BOX */}
          {block.type === 'CustomIconBoxBlock' && (
            <div className="space-y-3">
              <IconSelectField
                label="آیکن"
                value={String(block.props.icon || 'ShieldCheck')}
                onChange={(v) => setProp('icon', v)}
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">جایگاه آیکن</label>
                  <select
                    value={String(block.props.iconPosition || 'top')}
                    onChange={(e) => setProp('iconPosition', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-xs text-[var(--ink)]"
                  >
                    <option value="top">بالای متن</option>
                    <option value="start">کنار متن</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">استایل آیکن</label>
                  <select
                    value={String(block.props.iconStyle || 'soft')}
                    onChange={(e) => setProp('iconStyle', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-xs text-[var(--ink)]"
                  >
                    <option value="soft">نرم</option>
                    <option value="filled">توپر</option>
                    <option value="framed">قاب‌دار</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">عنوان</label>
                <input
                  type="text"
                  value={String(block.props.title || '')}
                  onChange={(e) => setProp('title', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">توضیحات</label>
                <textarea
                  rows={3}
                  value={String(block.props.body || '')}
                  onChange={(e) => setProp('body', e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs text-[var(--ink)]"
                />
              </div>
              <ActionField
                label="لینک (اختیاری)"
                value={String(block.props.linkAction || 'none')}
                options={actionOptions}
                onChange={(v) => setProp('linkAction', v)}
              />
            </div>
          )}

          {/* CUSTOM CARD */}
          {block.type === 'CustomCardBlock' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">نوع چیدمان کارت</label>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--surface)] p-1 text-[10px] font-bold">
                  {[
                    { v: 'vertical', l: 'عمودی' },
                    { v: 'horizontal', l: 'افقی' },
                    { v: 'overlay', l: 'تمام‌تصویر' },
                  ].map((m) => (
                    <button
                      key={m.v}
                      type="button"
                      onClick={() => setProp('variant', m.v)}
                      className={`rounded-md py-1.5 ${String(block.props.variant || 'vertical') === m.v ? 'bg-[var(--card)] text-[var(--studio-ink)] shadow-sm' : 'text-[var(--mut)]'}`}
                    >
                      {m.l}
                    </button>
                  ))}
                </div>
              </div>
              <StudioMediaPicker
                label="تصویر کارت (یا خالی برای کارت متنی)"
                value={String(block.props.imageUrl || '')}
                mediaLibrary={mediaLibrary}
                onChange={(url) => setProp('imageUrl', url)}
                onMediaUploaded={onMediaUploaded}
                onMediaDeleted={onMediaDeleted}
                compact
              />
              {Boolean(block.props.imageUrl) && String(block.props.variant || 'vertical') !== 'horizontal' && (
                <RangeField
                  label="ارتفاع تصویر کارت"
                  value={Number(block.props.imageHeightPx || 168)}
                  min={100}
                  max={400}
                  step={4}
                  onChange={(v) => setProp('imageHeightPx', v)}
                />
              )}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">روتیتر / دسته‌بندی</label>
                <input
                  type="text"
                  value={String(block.props.kicker || '')}
                  onChange={(e) => setProp('kicker', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">عنوان کارت</label>
                <input
                  type="text"
                  value={String(block.props.headline || '')}
                  onChange={(e) => setProp('headline', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">توضیحات</label>
                <textarea
                  rows={3}
                  value={String(block.props.body || '')}
                  onChange={(e) => setProp('body', e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs text-[var(--ink)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">قیمت / عدد برجسته</label>
                  <input
                    type="text"
                    value={String(block.props.priceText || '')}
                    placeholder="از ۶۵۰٬۰۰۰ تومان"
                    onChange={(e) => setProp('priceText', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-xs text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن فرعی (زمان/تخفیف)</label>
                  <input
                    type="text"
                    value={String(block.props.metaText || '')}
                    placeholder="۶۰ دقیقه"
                    onChange={(e) => setProp('metaText', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-xs text-[var(--ink)]"
                  />
                </div>
              </div>
              <RangeField
                label="تعداد ستاره (۰ = مخفی)"
                value={Number(block.props.rating ?? 0)}
                min={0}
                max={5}
                unit=""
                onChange={(v) => setProp('rating', v)}
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن دکمه</label>
                  <input
                    type="text"
                    value={String(block.props.ctaLabel || '')}
                    placeholder="خالی = بدون دکمه"
                    onChange={(e) => setProp('ctaLabel', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-xs text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">مدل دکمه</label>
                  <select
                    value={String(block.props.ctaVariant || 'solid')}
                    onChange={(e) => setProp('ctaVariant', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-xs text-[var(--ink)]"
                  >
                    <option value="solid">توپر</option>
                    <option value="outline">خط‌دار</option>
                  </select>
                </div>
              </div>
              <ActionField
                label="مقصد دکمه / کلیک کارت"
                value={String(block.props.ctaAction || 'search')}
                options={actionOptions}
                onChange={(v) => setProp('ctaAction', v)}
              />
              {String(block.props.variant || 'vertical') !== 'overlay' && (
                <IconSelectField
                  label="آیکن کارت (اختیاری)"
                  value={String(block.props.icon || '')}
                  allowNone
                  onChange={(v) => setProp('icon', v)}
                />
              )}
            </div>
          )}

          {/* PRICING CARD */}
          {block.type === 'CustomPricingCardBlock' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">نام پکیج / پلن</label>
                <input
                  type="text"
                  value={String(block.props.name || '')}
                  onChange={(e) => setProp('name', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">زیرعنوان کوتاه</label>
                <input
                  type="text"
                  value={String(block.props.subtitle || '')}
                  onChange={(e) => setProp('subtitle', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">قیمت</label>
                  <input
                    type="text"
                    value={String(block.props.price || '')}
                    onChange={(e) => setProp('price', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-xs text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">دوره / واحد</label>
                  <input
                    type="text"
                    value={String(block.props.period || '')}
                    onChange={(e) => setProp('period', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-xs text-[var(--ink)]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">برچسب بالای کارت</label>
                <input
                  type="text"
                  value={String(block.props.badge || '')}
                  onChange={(e) => setProp('badge', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <label className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink)] cursor-pointer">
                <span>برجسته‌سازی به‌عنوان پکیج پیشنهادی</span>
                <input
                  type="checkbox"
                  checked={Boolean(block.props.highlighted)}
                  onChange={(e) => setProp('highlighted', e.target.checked)}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
              </label>
              <ItemsEditor
                items={block.items || []}
                titleLabel="عنوان ویژگی"
                showBody={false}
                addLabel="افزودن ویژگی"
                onChange={(items) => onUpdate((b) => ({ ...b, items }))}
              />
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن دکمه</label>
                <input
                  type="text"
                  value={String(block.props.ctaLabel || '')}
                  onChange={(e) => setProp('ctaLabel', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <ActionField
                label="مقصد دکمه"
                value={String(block.props.ctaAction || 'search')}
                options={actionOptions}
                onChange={(v) => setProp('ctaAction', v)}
              />
            </div>
          )}

          {/* TESTIMONIAL */}
          {block.type === 'CustomTestimonialBlock' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن نظر مشتری</label>
                <textarea
                  rows={4}
                  value={String(block.props.quote || '')}
                  onChange={(e) => setProp('quote', e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">نام نویسنده</label>
                <input
                  type="text"
                  value={String(block.props.author || '')}
                  onChange={(e) => setProp('author', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">سمت / شهر / خدمت</label>
                <input
                  type="text"
                  value={String(block.props.role || '')}
                  onChange={(e) => setProp('role', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <StudioMediaPicker
                label="عکس پروفایل (اختیاری)"
                value={String(block.props.avatarUrl || '')}
                mediaLibrary={mediaLibrary}
                onChange={(url) => setProp('avatarUrl', url)}
                onMediaUploaded={onMediaUploaded}
                onMediaDeleted={onMediaDeleted}
                compact
              />
              <RangeField
                label="امتیاز (ستاره)"
                value={Number(block.props.rating ?? 5)}
                min={0}
                max={5}
                unit=""
                onChange={(v) => setProp('rating', v)}
              />
            </div>
          )}

          {/* SPACER */}
          {block.type === 'CustomSpacerBlock' && (
            <RangeField
              label="ارتفاع فاصله خالی"
              value={Number(block.props.heightPx ?? 32)}
              min={8}
              max={240}
              step={4}
              onChange={(v) => setProp('heightPx', v)}
            />
          )}

          {/* DIVIDER */}
          {block.type === 'CustomDividerBlock' && (
            <div className="space-y-3">
              <label className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink)] cursor-pointer">
                <span>نمایش خط</span>
                <input
                  type="checkbox"
                  checked={block.props.showLine !== false}
                  onChange={(e) => setProp('showLine', e.target.checked)}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
              </label>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن میانی (اختیاری)</label>
                <input
                  type="text"
                  value={String(block.props.label || '')}
                  onChange={(e) => setProp('label', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">نوع خط</label>
                <select
                  value={st.borderStyle || 'solid'}
                  onChange={(e) => setStyle({ borderStyle: e.target.value as CmsBlockStyle['borderStyle'] })}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                >
                  <option value="solid">ممتد</option>
                  <option value="dashed">خط‌چین</option>
                  <option value="dotted">نقطه‌چین</option>
                </select>
              </div>
              <ColorField
                label="رنگ خط"
                value={st.borderColor}
                fallback="#CBD0D8"
                onChange={(hex) => setStyle({ borderColor: hex })}
                onClear={() => setStyle({ borderColor: undefined })}
              />
            </div>
          )}

          {/* EXISTING SECTION BLOCKS */}
          {block.type === 'CustomNoticeBlock' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن اطلاعیه</label>
                <textarea
                  rows={3}
                  value={String(block.props.text || '')}
                  onChange={(e) => setProp('text', e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن دکمه</label>
                <input
                  type="text"
                  value={String(block.props.ctaLabel || '')}
                  onChange={(e) => setProp('ctaLabel', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <ActionField
                label="مقصد دکمه"
                value={String(block.props.ctaAction || 'search')}
                options={actionOptions}
                onChange={(v) => setProp('ctaAction', v)}
              />
            </div>
          )}

          {(block.type === 'CustomBannerBlock' || block.type === 'CustomSplitBlock' || block.type === 'CustomCtaBlock') && (
            <div className="space-y-3">
              {(block.type === 'CustomBannerBlock' || block.type === 'CustomSplitBlock') && (
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">روتیتر</label>
                  <input
                    type="text"
                    value={String(block.props.kicker || '')}
                    onChange={(e) => setProp('kicker', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">تیتر اصلی</label>
                <input
                  type="text"
                  value={String(block.props.headline || '')}
                  onChange={(e) => setProp('headline', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن توضیحات</label>
                <textarea
                  rows={3}
                  value={String(block.props.body || '')}
                  onChange={(e) => setProp('body', e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs text-[var(--ink)]"
                />
              </div>
              {(block.type === 'CustomBannerBlock' || block.type === 'CustomSplitBlock') && (
                <StudioMediaPicker
                  label="تصویر"
                  value={String(block.props.imageUrl || '')}
                  mediaLibrary={mediaLibrary}
                  onChange={(url) => setProp('imageUrl', url)}
                  onMediaUploaded={onMediaUploaded}
                  onMediaDeleted={onMediaDeleted}
                  compact
                />
              )}
              {block.type === 'CustomSplitBlock' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">جایگاه تصویر</label>
                  <select
                    value={String(block.props.imageSide || 'end')}
                    onChange={(e) => setProp('imageSide', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                  >
                    <option value="end">سمت چپ (متن راست)</option>
                    <option value="start">سمت راست (متن چپ)</option>
                  </select>
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن دکمه اصلی</label>
                <input
                  type="text"
                  value={String(block.props.ctaLabel || '')}
                  onChange={(e) => setProp('ctaLabel', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              <ActionField
                label="مقصد دکمه اصلی"
                value={String(block.props.ctaAction || 'search')}
                options={actionOptions}
                onChange={(v) => setProp('ctaAction', v)}
              />
              {block.type === 'CustomCtaBlock' && (
                <>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">متن دکمه دوم (اختیاری)</label>
                    <input
                      type="text"
                      value={String(block.props.secondaryLabel || '')}
                      onChange={(e) => setProp('secondaryLabel', e.target.value)}
                      className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                    />
                  </div>
                  <ActionField
                    label="مقصد دکمه دوم"
                    value={String(block.props.secondaryAction || 'none')}
                    options={actionOptions}
                    onChange={(v) => setProp('secondaryAction', v)}
                  />
                </>
              )}
            </div>
          )}

          {(block.type === 'CustomFeatureGridBlock' || block.type === 'CustomStatsBlock' || block.type === 'CustomFaqBlock') && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">عنوان بخش</label>
                <input
                  type="text"
                  value={String(block.props.heading || '')}
                  onChange={(e) => setProp('heading', e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                />
              </div>
              {block.type === 'CustomFeatureGridBlock' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">زیرعنوان</label>
                  <input
                    type="text"
                    value={String(block.props.subtitle || '')}
                    onChange={(e) => setProp('subtitle', e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                  />
                </div>
              )}
              <ItemsEditor
                items={block.items || []}
                titleLabel={block.type === 'CustomStatsBlock' ? 'عدد (مثلاً +۱۲۰)' : block.type === 'CustomFaqBlock' ? 'پرسش' : 'عنوان کارت'}
                bodyLabel={block.type === 'CustomStatsBlock' ? 'شرح کوتاه' : block.type === 'CustomFaqBlock' ? 'پاسخ' : 'توضیحات'}
                showIcon={block.type === 'CustomFeatureGridBlock'}
                addLabel={block.type === 'CustomFaqBlock' ? 'افزودن سوال' : block.type === 'CustomStatsBlock' ? 'افزودن آمار' : 'افزودن کارت'}
                onChange={(items) => onUpdate((b) => ({ ...b, items }))}
              />
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: STYLE ==================== */}
      {custom && activeTab === 'style' && (
        <div className="space-y-4">
          {block.type !== 'CustomButtonBlock' && block.type !== 'CustomSpacerBlock' && block.type !== 'CustomDividerBlock' && block.type !== 'CustomImageBlock' && (
            <SectionGroup title="پس‌زمینه">
              <div className="grid grid-cols-5 gap-1 rounded-lg bg-[var(--surface)] p-1 text-[10px] font-bold">
                {[
                  { v: 'tone', l: 'پالت' },
                  { v: 'color', l: 'رنگ' },
                  { v: 'gradient', l: 'گرادینت' },
                  { v: 'image', l: 'عکس' },
                  { v: 'transparent', l: 'شفاف' },
                ].map((m) => (
                  <button
                    key={m.v}
                    type="button"
                    onClick={() => setStyle({ bgType: m.v as CmsBlockStyle['bgType'] })}
                    className={`rounded-md py-1.5 ${
                      (st.bgType || (block.type === 'CustomContainerBlock' || block.type === 'CustomHeadingBlock' || block.type === 'CustomTextBlock' ? 'transparent' : 'tone')) === m.v
                        ? 'bg-[var(--card)] text-[var(--studio-ink)] shadow-sm'
                        : 'text-[var(--mut)]'
                    }`}
                  >
                    {m.l}
                  </button>
                ))}
              </div>

              {(st.bgType || (block.type === 'CustomContainerBlock' || block.type === 'CustomHeadingBlock' || block.type === 'CustomTextBlock' ? 'transparent' : 'tone')) === 'tone' && (
                <div className="grid grid-cols-3 gap-1.5">
                  {SURFACE_TONE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setStyle({ bgType: 'tone', bgTone: opt.value as StudioSurfaceTone })}
                      className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10px] font-semibold ${
                        (st.bgTone || 'plain') === opt.value
                          ? 'border-[var(--primary)] bg-[var(--studio-soft)] text-[var(--studio-ink)]'
                          : 'border-[var(--line)] text-[var(--ink)]'
                      }`}
                    >
                      <span className="h-3 w-3 rounded-full shrink-0 border border-black/15" style={{ background: opt.swatch }} />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {st.bgType === 'color' && (
                <ColorField
                  label="رنگ پس‌زمینه"
                  value={st.bgColor}
                  fallback="#FFFFFF"
                  onChange={(hex) => setStyle({ bgColor: hex })}
                />
              )}

              {st.bgType === 'gradient' && (
                <div className="space-y-2">
                  <ColorField
                    label="رنگ شروع"
                    value={st.bgGradientFrom}
                    fallback="#146341"
                    onChange={(hex) => setStyle({ bgGradientFrom: hex })}
                  />
                  <ColorField
                    label="رنگ پایان"
                    value={st.bgGradientTo}
                    fallback="#22A958"
                    onChange={(hex) => setStyle({ bgGradientTo: hex })}
                  />
                  <RangeField
                    label="زاویه گرادینت"
                    value={st.bgGradientAngle ?? 120}
                    min={0}
                    max={360}
                    step={5}
                    unit="°"
                    onChange={(v) => setStyle({ bgGradientAngle: v })}
                  />
                </div>
              )}

              {st.bgType === 'image' && (
                <div className="space-y-2">
                  <StudioMediaPicker
                    label="تصویر پس‌زمینه"
                    value={st.bgImageUrl || ''}
                    mediaLibrary={mediaLibrary}
                    onChange={(url) => setStyle({ bgImageUrl: url })}
                    onMediaUploaded={onMediaUploaded}
                    onMediaDeleted={onMediaDeleted}
                    compact
                  />
                  <RangeField
                    label="تیرگی لایه روی عکس"
                    value={st.bgOverlayOpacity ?? 45}
                    min={0}
                    max={90}
                    unit="%"
                    onChange={(v) => setStyle({ bgOverlayOpacity: v })}
                  />
                </div>
              )}
            </SectionGroup>
          )}

          {block.type === 'CustomButtonBlock' && (
            <SectionGroup title="رنگ دکمه">
              <ColorField
                label="رنگ پس‌زمینه / کادر دکمه"
                value={st.bgColor}
                fallback="#22A958"
                onChange={(hex) => setStyle({ bgColor: hex })}
                onClear={() => setStyle({ bgColor: undefined })}
              />
              <ColorField
                label="رنگ متن دکمه"
                value={st.textColor}
                fallback="#FFFFFF"
                onChange={(hex) => setStyle({ textColor: hex })}
                onClear={() => setStyle({ textColor: undefined })}
              />
            </SectionGroup>
          )}

          {block.type !== 'CustomSpacerBlock' && block.type !== 'CustomImageBlock' && block.type !== 'CustomButtonBlock' && (
            <SectionGroup title="رنگ متن و تاکید">
              <ColorField
                label="رنگ متن سفارشی"
                value={st.textColor}
                fallback="#1F2430"
                onChange={(hex) => setStyle({ textColor: hex })}
                onClear={() => setStyle({ textColor: undefined })}
              />
              {(block.type === 'CustomCardBlock' || block.type === 'CustomIconBoxBlock' || block.type === 'CustomPricingCardBlock') && (
                <ColorField
                  label="رنگ تاکید (آیکن / قیمت / دکمه)"
                  value={st.accentColor}
                  fallback="#22A958"
                  onChange={(hex) => setStyle({ accentColor: hex })}
                  onClear={() => setStyle({ accentColor: undefined })}
                />
              )}
            </SectionGroup>
          )}

          {(block.type === 'CustomHeadingBlock' || block.type === 'CustomTextBlock') && (
            <SectionGroup title="تایپوگرافی">
              <RangeField
                label="اندازه فونت"
                value={st.fontSize || (block.type === 'CustomHeadingBlock' ? 24 : 14)}
                min={11}
                max={64}
                onChange={(v) => setStyle({ fontSize: v })}
              />
              <select
                value={st.fontWeight || (block.type === 'CustomHeadingBlock' ? '800' : '400')}
                onChange={(e) => setStyle({ fontWeight: e.target.value as CmsBlockStyle['fontWeight'] })}
                className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
              >
                <option value="400">معمولی (۴۰۰)</option>
                <option value="500">متوسط (۵۰۰)</option>
                <option value="600">نیمه‌ضخیم (۶۰۰)</option>
                <option value="700">ضخیم (۷۰۰)</option>
                <option value="800">خیلی ضخیم (۸۰۰)</option>
              </select>
            </SectionGroup>
          )}

          {block.type !== 'CustomSpacerBlock' && block.type !== 'CustomContainerBlock' && (
            <SectionGroup title="چیدمان افقی">
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--surface)] p-1">
                {[
                  { v: 'start', icon: AlignRight, l: 'راست' },
                  { v: 'center', icon: AlignCenter, l: 'وسط' },
                  { v: 'end', icon: AlignLeft, l: 'چپ' },
                ].map((a) => {
                  const Icon = a.icon;
                  return (
                    <button
                      key={a.v}
                      type="button"
                      onClick={() => setStyle({ align: a.v as CmsBlockStyle['align'] })}
                      className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-bold ${
                        (st.align || 'start') === a.v ? 'bg-[var(--card)] text-[var(--studio-ink)] shadow-sm' : 'text-[var(--mut)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {a.l}
                    </button>
                  );
                })}
              </div>
            </SectionGroup>
          )}

          <SectionGroup title="کادر، گردی و سایه">
            <RangeField
              label="گردی گوشه‌ها"
              value={typeof st.radiusPx === 'number' ? st.radiusPx : st.radius === 'sharp' ? 8 : st.radius === 'soft' ? 24 : 16}
              min={0}
              max={64}
              onChange={(v) => setStyle({ radiusPx: v })}
            />
            <RangeField
              label="ضخامت حاشیه (Border)"
              value={st.borderWidth ?? 0}
              min={0}
              max={8}
              onChange={(v) => setStyle({ borderWidth: v, borderStyle: st.borderStyle || 'solid', borderColor: st.borderColor || '#E3E6EC' })}
            />
            {(st.borderWidth ?? 0) > 0 && (
              <div className="space-y-2">
                <select
                  value={st.borderStyle || 'solid'}
                  onChange={(e) => setStyle({ borderStyle: e.target.value as CmsBlockStyle['borderStyle'] })}
                  className="h-8 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-xs text-[var(--ink)]"
                >
                  <option value="solid">خط ممتد</option>
                  <option value="dashed">خط‌چین</option>
                  <option value="dotted">نقطه‌چین</option>
                </select>
                <ColorField
                  label="رنگ حاشیه"
                  value={st.borderColor}
                  fallback="#E3E6EC"
                  onChange={(hex) => setStyle({ borderColor: hex })}
                />
              </div>
            )}
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-[var(--surface)] p-1 text-[10px] font-bold">
              {[
                { v: 'none', l: 'بدون' },
                { v: 'sm', l: 'ملایم' },
                { v: 'md', l: 'متوسط' },
                { v: 'lg', l: 'قوی' },
              ].map((s) => (
                <button
                  key={s.v}
                  type="button"
                  onClick={() => setStyle({ shadow: s.v as CmsBlockStyle['shadow'] })}
                  className={`rounded-md py-1.5 ${(st.shadow || 'none') === s.v ? 'bg-[var(--card)] text-[var(--studio-ink)] shadow-sm' : 'text-[var(--mut)]'}`}
                >
                  {s.l}
                </button>
              ))}
            </div>
            <label className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink)] cursor-pointer pt-1">
              <span>حرکت نرم رو به بالا هنگام هاور</span>
              <input
                type="checkbox"
                checked={Boolean(st.hoverLift)}
                onChange={(e) => setStyle({ hoverLift: e.target.checked })}
                className="h-4 w-4 accent-[var(--primary)]"
              />
            </label>
          </SectionGroup>
        </div>
      )}

      {/* ==================== TAB 3: ADVANCED ==================== */}
      {custom && activeTab === 'advanced' && (
        <div className="space-y-4">
          <SectionGroup title="شناسایی و عرض">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">نام در درخت لایه‌ها</label>
              <input
                type="text"
                value={block.title}
                onChange={(e) => onUpdate((b) => ({ ...b, title: e.target.value }))}
                className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
              />
            </div>
            {parentId && (
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">اشغال ستون در گرید (Col Span)</label>
                <div className="grid grid-cols-6 gap-1">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setStyle({ colSpan: n as 1 | 2 | 3 | 4 | 5 | 6 })}
                      className={`h-8 rounded-lg border text-xs font-bold tabular-nums ${
                        (st.colSpan || 1) === n
                          ? 'border-[var(--primary)] bg-[var(--studio-soft)] text-[var(--studio-ink)]'
                          : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                      }`}
                    >
                      {toPersianDigits(n)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">حداکثر عرض</label>
              <select
                value={st.maxWidth || 'full'}
                onChange={(e) => setStyle({ maxWidth: e.target.value as CmsBlockStyle['maxWidth'] })}
                className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
              >
                <option value="full">تمام‌عرض</option>
                <option value="xl">بسیار عریض (XL)</option>
                <option value="lg">عریض (LG)</option>
                <option value="md">متوسط (MD)</option>
                <option value="sm">باریک (SM)</option>
              </select>
            </div>
            <RangeField
              label="حداقل ارتفاع"
              value={st.minHeight ?? 0}
              min={0}
              max={600}
              step={10}
              onChange={(v) => setStyle({ minHeight: v })}
            />
            <RangeField
              label="شفافیت (Opacity)"
              value={st.opacity ?? 100}
              min={10}
              max={100}
              unit="%"
              onChange={(v) => setStyle({ opacity: v })}
            />
          </SectionGroup>

          <SectionGroup title="فاصله داخلی (Padding) و بیرونی">
            <div className="grid grid-cols-4 gap-1.5 text-[10px]">
              {(['top', 'right', 'bottom', 'left'] as const).map((side) => {
                const labels = { top: 'بالا', right: 'راست', bottom: 'پایین', left: 'چپ' };
                const cur = st.paddingPx?.[side] ?? 0;
                return (
                  <label key={side} className="space-y-1 text-center">
                    <span className="block text-[var(--mut)] font-semibold">{labels[side]}</span>
                    <input
                      type="number"
                      min={0}
                      max={160}
                      value={cur}
                      onChange={(e) =>
                        setStyle({
                          paddingPx: {
                            top: st.paddingPx?.top ?? 0,
                            right: st.paddingPx?.right ?? 0,
                            bottom: st.paddingPx?.bottom ?? 0,
                            left: st.paddingPx?.left ?? 0,
                            [side]: Math.max(0, Math.min(160, Number(e.target.value) || 0)),
                          },
                        })
                      }
                      className="h-8 w-full rounded-md border border-[var(--line)] bg-[var(--bg)] px-1 text-center text-xs tabular-nums text-[var(--ink)]"
                    />
                  </label>
                );
              })}
            </div>
            {st.paddingPx && (
              <button
                type="button"
                onClick={() => setStyle({ paddingPx: undefined })}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--mut)] hover:text-[var(--ink)]"
              >
                <RotateCcw className="h-3 w-3" />
                بازگشت به فاصله پیش‌فرض
              </button>
            )}
            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <label className="space-y-1">
                <span className="block text-[var(--mut)] font-semibold">فاصله از بالا (px)</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={st.marginPx?.top ?? 0}
                  onChange={(e) =>
                    setStyle({
                      marginPx: { top: Math.max(0, Math.min(120, Number(e.target.value) || 0)), bottom: st.marginPx?.bottom ?? 0 },
                    })
                  }
                  className="h-8 w-full rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 text-xs tabular-nums text-[var(--ink)]"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[var(--mut)] font-semibold">فاصله از پایین (px)</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={st.marginPx?.bottom ?? 0}
                  onChange={(e) =>
                    setStyle({
                      marginPx: { top: st.marginPx?.top ?? 0, bottom: Math.max(0, Math.min(120, Number(e.target.value) || 0)) },
                    })
                  }
                  className="h-8 w-full rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 text-xs tabular-nums text-[var(--ink)]"
                />
              </label>
            </div>
          </SectionGroup>

          <SectionGroup title="نمایش واکنش‌گرا">
            <label className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink)] cursor-pointer">
              <span>مخفی در دسکتاپ</span>
              <input
                type="checkbox"
                checked={Boolean(st.hideDesktop)}
                onChange={(e) => setStyle({ hideDesktop: e.target.checked })}
                className="h-4 w-4 accent-[var(--primary)]"
              />
            </label>
            <label className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink)] cursor-pointer">
              <span>مخفی در موبایل</span>
              <input
                type="checkbox"
                checked={Boolean(st.hideMobile)}
                onChange={(e) => setStyle({ hideMobile: e.target.checked })}
                className="h-4 w-4 accent-[var(--primary)]"
              />
            </label>
          </SectionGroup>

          {studio && (
            <ProAdvancedControls
              block={block}
              studio={studio}
              onPatchStyle={setStyle}
              onPatchBlock={(patch) => onUpdate((b) => ({ ...b, ...patch }))}
              onEditGlobalTemplate={onEditGlobalTemplate}
              onUnlinkGlobal={onUnlinkGlobal ? () => onUnlinkGlobal(block.id) : undefined}
            />
          )}

          <SectionGroup title="عملیات سریع">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onSaveAsTemplate(block)}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[11px] font-bold text-[var(--ink)] hover:border-[var(--primary)]"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                ذخیره قالب
              </button>
              <button
                type="button"
                onClick={() => onDuplicate(block.id)}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[11px] font-bold text-[var(--ink)] hover:border-[var(--primary)]"
              >
                <Copy className="h-3.5 w-3.5" />
                کپی کردن
              </button>
            </div>
            {onSaveAsGlobal && !block.globalTemplateId && (
              <button
                type="button"
                onClick={() => onSaveAsGlobal(block)}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50/70 text-[11px] font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
              >
                <Globe className="h-3.5 w-3.5" />
                ذخیره به‌عنوان ویجت سراسری
              </button>
            )}
            <button
              type="button"
              onClick={() => onDelete(block.id)}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/30"
            >
              <Trash2 className="h-3.5 w-3.5" />
              حذف این المان
            </button>
          </SectionGroup>
        </div>
      )}
    </div>
  );
}
