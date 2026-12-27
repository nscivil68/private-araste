import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Paintbrush,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  BRAND_COLOR_PRESETS,
  exportRowsToCsv,
  normalizeHex,
  STUDIO_ICON_OPTIONS,
  type AdminOverviewPayload,
} from '../lib/studioHelpers';
import { formatToman, getJalaaliDateFull, getJalaaliNumericDate, toPersianDigits } from '../shared/fa';
import { getTehranTodayYmd } from '../shared/jalali';
import type {
  CmsCustomPage,
  CustomQuickTile,
  PlatformTransaction,
  PlatformTxKind,
  StudioFeatureFlags,
  StudioLogoMode,
  StudioMediaAsset,
  StudioThemeConfig,
  Subscription,
  SubscriptionDurationMonths,
  SubscriptionPlan,
} from '../shared/types';
import { StudioDynamicIcon } from './StudioBlockRenderer';
import { StudioBrandLogo } from './StudioBrandLogo';
import { StudioMediaPicker } from './StudioMediaPicker';

interface PanelCallbacks {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
  onRefresh: (refreshHome?: boolean) => void;
}

/* ==================== 1. GLOBAL APPEARANCE & BRAND THEME ==================== */
export function StudioAppearancePanel({
  data,
  onSuccess,
  onError,
  onRefresh,
}: { data: AdminOverviewPayload } & PanelCallbacks) {
  const [theme, setTheme] = useState<StudioThemeConfig>(data.studio.theme);
  const [promoText, setPromoText] = useState(data.cmsHome.promoBannerText);
  const [enablePromo, setEnablePromo] = useState(data.studio.features.enablePromoBanner);
  const [mediaLibrary, setMediaLibrary] = useState<StudioMediaAsset[]>(() => data.studio.media || []);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTheme(data.studio.theme);
    setPromoText(data.cmsHome.promoBannerText);
    setEnablePromo(data.studio.features.enablePromoBanner);
  }, [data.studio.theme, data.cmsHome.promoBannerText, data.studio.features.enablePromoBanner]);

  useEffect(() => {
    setMediaLibrary(data.studio.media || []);
  }, [data.studio.media]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiFetch('/admin/studio/theme', {
        method: 'PUT',
        body: JSON.stringify({ ...theme, promoBannerText: promoText, enablePromoBanner: enablePromo }),
      });
      onSuccess('ظاهر، لوگو، رنگ‌بندی و هویت برند با موفقیت ذخیره و در سایت اعمال شد.');
      onRefresh(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ذخیره ظاهر سایت');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setTheme({
      brandName: 'آراسته',
      tagline: 'رزرو آنلاین کلینیک‌های معتبر و سالن‌های زیبایی',
      logoUrl: '',
      logoDarkUrl: '',
      logoIcon: '',
      logoMode: 'logo_and_text',
      logoHeightPx: 34,
      logoRadiusPx: 8,
      headerBgHex: '',
      headerCtaLabel: 'ورود / ثبت‌نام',
      primaryHex: '#22A958',
      accentHex: '#0B63E5',
      radiusPreset: 'rounded',
      defaultDark: false,
      footerText: '© ۱۴۰۵ آراسته — پلتفرم هوشمند رزرو خدمات زیبایی، مراقبت پوست و فروشگاه تخصصی',
    });
  };

  const logoMode: StudioLogoMode = theme.logoMode || 'logo_and_text';
  const previewRadius = theme.radiusPreset === 'sharp' ? 'rounded-md' : theme.radiusPreset === 'soft' ? 'rounded-2xl' : 'rounded-xl';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 space-y-6">
        <div>
          <h2 className="text-base font-extrabold text-[var(--ink)]">ظاهر، لوگو، نام برند و رنگ‌بندی کل سایت</h2>
          <p className="text-xs text-[var(--mut)] mt-1">
            هر تغییری که اینجا ذخیره کنید، بلافاصله روی لوگو، رنگ دکمه‌ها، نام برند و ظاهر صفحه مشتریان اعمال می‌شود.
          </p>
        </div>

        {/* Logo & Emblem Settings */}
        <div className="space-y-4 rounded-xl border border-[var(--line)] bg-[var(--bg)]/60 p-4">
          <div className="text-xs font-extrabold text-[var(--ink)]">لوگو و نشان برند</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <StudioMediaPicker
              label="تصویر لوگوی اصلی (تم روشن)"
              value={theme.logoUrl || ''}
              mediaLibrary={mediaLibrary}
              onChange={(url) => setTheme({ ...theme, logoUrl: url })}
              onMediaUploaded={(asset) => setMediaLibrary((prev) => [asset, ...prev.filter((m) => m.id !== asset.id)])}
              onMediaDeleted={(id) => {
                const removed = mediaLibrary.find((m) => m.id === id);
                setMediaLibrary((prev) => prev.filter((m) => m.id !== id));
                if (removed) {
                  setTheme((prev) => ({
                    ...prev,
                    logoUrl: prev.logoUrl === removed.url ? '' : prev.logoUrl,
                    logoDarkUrl: prev.logoDarkUrl === removed.url ? '' : prev.logoDarkUrl,
                  }));
                }
              }}
              compact
            />
            <StudioMediaPicker
              label="لوگوی تم تیره (اختیاری)"
              value={theme.logoDarkUrl || ''}
              mediaLibrary={mediaLibrary}
              onChange={(url) => setTheme({ ...theme, logoDarkUrl: url })}
              onMediaUploaded={(asset) => setMediaLibrary((prev) => [asset, ...prev.filter((m) => m.id !== asset.id)])}
              onMediaDeleted={(id) => {
                const removed = mediaLibrary.find((m) => m.id === id);
                setMediaLibrary((prev) => prev.filter((m) => m.id !== id));
                if (removed) {
                  setTheme((prev) => ({
                    ...prev,
                    logoUrl: prev.logoUrl === removed.url ? '' : prev.logoUrl,
                    logoDarkUrl: prev.logoDarkUrl === removed.url ? '' : prev.logoDarkUrl,
                  }));
                }
              }}
              compact
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">نحوه نمایش در هدر</label>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--surface)] p-1 text-[11px] font-semibold">
                {(
                  [
                    { v: 'logo_and_text', l: 'لوگو + نام' },
                    { v: 'logo_only', l: 'فقط لوگو' },
                    { v: 'text_only', l: 'فقط نام' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.v}
                    type="button"
                    onClick={() => setTheme({ ...theme, logoMode: m.v })}
                    className={`rounded-md py-1.5 ${logoMode === m.v ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'}`}
                  >
                    {m.l}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--ink)] mb-1">آیکن نشانگر (در نبود تصویر لوگو)</label>
              <select
                value={theme.logoIcon || ''}
                onChange={(e) => setTheme({ ...theme, logoIcon: e.target.value })}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-2 text-xs text-[var(--ink)]"
              >
                <option value="">بدون آیکن</option>
                {STUDIO_ICON_OPTIONS.map((ic) => (
                  <option key={ic.value} value={ic.value}>
                    {ic.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[var(--ink)]">ارتفاع لوگو</span>
                <span className="font-mono-tabular text-[var(--mut)]" dir="ltr">{theme.logoHeightPx || 34}px</span>
              </div>
              <input
                type="range"
                min={20}
                max={56}
                value={theme.logoHeightPx || 34}
                onChange={(e) => setTheme({ ...theme, logoHeightPx: Number(e.target.value) })}
                className="w-full accent-[var(--primary)]"
              />
            </label>
            <label className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[var(--ink)]">گردی گوشه لوگو</span>
                <span className="font-mono-tabular text-[var(--mut)]" dir="ltr">{theme.logoRadiusPx ?? 8}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={28}
                value={theme.logoRadiusPx ?? 8}
                onChange={(e) => setTheme({ ...theme, logoRadiusPx: Number(e.target.value) })}
                className="w-full accent-[var(--primary)]"
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--ink)] mb-1">نام برند (نمایش در هدر)</label>
            <input
              type="text"
              value={theme.brandName}
              onChange={(e) => setTheme({ ...theme, brandName: e.target.value })}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--ink)] mb-1">شعار کوتاه برند</label>
            <input
              type="text"
              value={theme.tagline}
              onChange={(e) => setTheme({ ...theme, tagline: e.target.value })}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--ink)] mb-1">متن دکمه ورود در هدر</label>
            <input
              type="text"
              value={theme.headerCtaLabel || ''}
              onChange={(e) => setTheme({ ...theme, headerCtaLabel: e.target.value })}
              placeholder="ورود / ثبت‌نام"
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
            />
          </div>
          <label className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs self-end min-h-[38px]">
            <span className="font-semibold text-[var(--ink)]">پس‌زمینه هدر (اختیاری)</span>
            <span className="flex items-center gap-2">
              {theme.headerBgHex && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setTheme({ ...theme, headerBgHex: '' });
                  }}
                  className="text-[10px] font-bold text-[var(--mut)] hover:text-red-600"
                >
                  حذف
                </button>
              )}
              <input
                type="color"
                value={normalizeHex(theme.headerBgHex, '#FFFFFF')}
                onChange={(e) => setTheme({ ...theme, headerBgHex: e.target.value })}
                className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
              />
            </span>
          </label>
        </div>

        <div className="space-y-2.5">
          <label className="block text-xs font-semibold text-[var(--ink)]">پالت‌های آماده رنگ</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {BRAND_COLOR_PRESETS.map((p) => {
              const active = theme.primaryHex.toLowerCase() === p.primary.toLowerCase();
              return (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => setTheme({ ...theme, primaryHex: p.primary, accentHex: p.accent })}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                    active ? 'border-[var(--primary)] bg-[var(--studio-soft)] text-[var(--studio-ink)]' : 'border-[var(--line)] text-[var(--ink)] hover:bg-[var(--surface)]'
                  }`}
                >
                  <span className="h-4 w-4 rounded-full shrink-0 border border-black/15" style={{ backgroundColor: p.primary }} />
                  <span className="truncate">{p.name}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <label className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs">
              <span className="font-semibold text-[var(--ink)]">رنگ اصلی (دکمه‌ها و لوگو)</span>
              <span className="flex items-center gap-2">
                <span className="font-mono-tabular text-[11px] text-[var(--mut)]" dir="ltr">{theme.primaryHex}</span>
                <input
                  type="color"
                  value={normalizeHex(theme.primaryHex, '#22A958')}
                  onChange={(e) => setTheme({ ...theme, primaryHex: e.target.value })}
                  className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent"
                />
              </span>
            </label>
            <label className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs">
              <span className="font-semibold text-[var(--ink)]">رنگ مکمل</span>
              <span className="flex items-center gap-2">
                <span className="font-mono-tabular text-[11px] text-[var(--mut)]" dir="ltr">{theme.accentHex}</span>
                <input
                  type="color"
                  value={normalizeHex(theme.accentHex, '#0B63E5')}
                  onChange={(e) => setTheme({ ...theme, accentHex: e.target.value })}
                  className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent"
                />
              </span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">گردی دکمه‌ها و کارت‌ها</label>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--surface)] p-1 text-xs font-semibold">
              {[
                { v: 'sharp', l: 'کلاسیک' },
                { v: 'rounded', l: 'استاندارد' },
                { v: 'soft', l: 'خیلی گرد' },
              ].map((r) => (
                <button
                  key={r.v}
                  type="button"
                  onClick={() => setTheme({ ...theme, radiusPreset: r.v as StudioThemeConfig['radiusPreset'] })}
                  className={`rounded-md py-1.5 ${theme.radiusPreset === r.v ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'}`}
                >
                  {r.l}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-end">
            <label className="flex w-full items-center justify-between rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-xs cursor-pointer">
              <span className="font-semibold text-[var(--ink)]">حالت پیش‌فرض تیره برای کاربران جدید</span>
              <input
                type="checkbox"
                checked={theme.defaultDark}
                onChange={(e) => setTheme({ ...theme, defaultDark: e.target.checked })}
                className="h-4 w-4 accent-[var(--primary)]"
              />
            </label>
          </div>
        </div>

        <div className="space-y-3 border-t border-[var(--line)] pt-4">
          <label className="flex items-center justify-between text-xs font-semibold text-[var(--ink)] cursor-pointer">
            <span>نمایش نوار اطلاع‌رسانی بالای صفحه اول</span>
            <input
              type="checkbox"
              checked={enablePromo}
              onChange={(e) => setEnablePromo(e.target.checked)}
              className="h-4 w-4 accent-[var(--primary)]"
            />
          </label>
          <input
            type="text"
            value={promoText}
            onChange={(e) => setPromoText(e.target.value)}
            placeholder="متن نوار بالای سایت..."
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
          />
          <div>
            <label className="block text-xs font-semibold text-[var(--ink)] mb-1">متن پایین صفحه (فوتر)</label>
            <input
              type="text"
              value={theme.footerText}
              onChange={(e) => setTheme({ ...theme, footerText: e.target.value })}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--line)] px-3.5 text-xs font-semibold text-[var(--mut)] hover:text-[var(--ink)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            بازگردانی به رنگ پیش‌فرض
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-5 text-xs font-bold text-white hover:bg-[var(--acc-deep)] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'در حال ذخیره...' : 'ذخیره و اعمال ظاهر'}
          </button>
        </div>
      </div>

      {/* Live Mini Preview */}
      <div className="lg:col-span-5 rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3 lg:sticky lg:top-20">
        <div className="text-xs font-bold text-[var(--mut)]">پیش‌نمایش زنده هویت سایت</div>
        <div className={`overflow-hidden border border-[var(--line)] ${previewRadius} ${theme.defaultDark ? 'bg-[#14171C] text-white' : 'bg-white text-[#1F2430]'}`}>
          {enablePromo && promoText && (
            <div className="px-3 py-1.5 text-center text-[10px] font-bold text-white" style={{ backgroundColor: theme.primaryHex }}>
              {promoText}
            </div>
          )}
          <div
            className="flex items-center justify-between px-4 h-12 border-b border-black/10 dark:border-white/10"
            style={!theme.defaultDark && theme.headerBgHex ? { backgroundColor: normalizeHex(theme.headerBgHex, '#FFFFFF') } : undefined}
          >
            <StudioBrandLogo
              theme={theme}
              isDark={theme.defaultDark}
              compact
              accentColor={theme.primaryHex}
              textClassName="text-base font-extrabold"
            />
            <span className={`px-3 py-1 text-[10px] font-bold text-white whitespace-nowrap ${previewRadius}`} style={{ backgroundColor: theme.primaryHex }}>
              {theme.headerCtaLabel?.trim() || 'ورود / ثبت‌نام'}
            </span>
          </div>
          <div className="p-4 space-y-3">
            <div className={`p-4 text-white ${previewRadius}`} style={{ backgroundColor: theme.primaryHex }}>
              <div className="text-sm font-extrabold">{theme.brandName}</div>
              <div className="text-[11px] opacity-90 mt-1">{theme.tagline}</div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className={`p-3 border border-black/10 ${previewRadius} text-xs font-bold`}>رزرو آنلاین</div>
              <div className={`p-3 text-white ${previewRadius} text-xs font-bold`} style={{ backgroundColor: theme.accentHex }}>فروشگاه</div>
            </div>
            <div className="pt-2 border-t border-black/10 text-[10px] opacity-70 text-center">{theme.footerText}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==================== 2. WORDPRESS-STYLE CUSTOM PAGES ==================== */
export function StudioPagesPanel({
  data,
  onOpenInBuilder,
  onPreviewPage,
  onSuccess,
  onError,
  onRefresh,
}: {
  data: AdminOverviewPayload;
  onOpenInBuilder: (pageId: string) => void;
  onPreviewPage: (slug: string) => void;
} & PanelCallbacks) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [showInNav, setShowInNav] = useState(false);
  const [showInFooter, setShowInFooter] = useState(true);
  const [published, setPublished] = useState(true);
  const [creating, setCreating] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await apiFetch<{ page: CmsCustomPage }>('/admin/studio/pages', {
        method: 'POST',
        body: JSON.stringify({ title, slug, description, showInNav, showInFooter, published }),
      });
      setTitle('');
      setSlug('');
      setDescription('');
      onSuccess(`صفحه «${res.page.title}» ساخته شد. اکنون می‌توانید آن را در صفحه‌ساز طراحی کنید.`);
      onRefresh(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ساخت صفحه جدید');
    } finally {
      setCreating(false);
    }
  };

  const toggleFlag = async (pg: CmsCustomPage, field: 'published' | 'showInNav' | 'showInFooter') => {
    try {
      await apiFetch(`/admin/studio/pages/${pg.id}`, {
        method: 'PUT',
        body: JSON.stringify({ [field]: !pg[field] }),
      });
      onRefresh(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در تغییر وضعیت صفحه');
    }
  };

  const handleDelete = async (pg: CmsCustomPage) => {
    try {
      await apiFetch(`/admin/studio/pages/${pg.id}`, { method: 'DELETE' });
      onSuccess(`صفحه «${pg.title}» حذف شد.`);
      onRefresh(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در حذف صفحه');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form onSubmit={handleCreate} className="lg:col-span-4 rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3.5">
        <div>
          <h2 className="text-sm font-extrabold text-[var(--ink)]">ساخت صفحه جدید</h2>
          <p className="text-[11px] text-[var(--mut)] mt-0.5">مثل «درباره ما»، «تماس با ما»، «کمپین ویژه» یا «سوالات متداول».</p>
        </div>
        <div>
          <label className="block text-xs font-semibold text-[var(--ink)] mb-1">عنوان صفحه</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="مثلاً: جشنواره ویژه بهار"
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[var(--ink)] mb-1">نشانی کوتاه انگلیسی</label>
          <input
            type="text"
            required
            dir="ltr"
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
            placeholder="spring-offer"
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular text-[var(--ink)]"
          />
          <div className="text-[10px] text-[var(--mut)] mt-1 font-mono-tabular" dir="ltr">/?page={slug || 'spring-offer'}</div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-[var(--ink)] mb-1">توضیح کوتاه (اختیاری)</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
          />
        </div>
        <div className="space-y-2 pt-1 text-xs text-[var(--ink)]">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} className="accent-[var(--primary)]" />
            <span>بلافاصله منتشر شود</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={showInNav} onChange={(e) => setShowInNav(e.target.checked)} className="accent-[var(--primary)]" />
            <span>نمایش لینک در منوی بالای سایت</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={showInFooter} onChange={(e) => setShowInFooter(e.target.checked)} className="accent-[var(--primary)]" />
            <span>نمایش لینک در پایین صفحه (فوتر)</span>
          </label>
        </div>
        <button
          type="submit"
          disabled={creating}
          className="inline-flex w-full min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[var(--primary)] text-xs font-bold text-white hover:bg-[var(--acc-deep)] disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {creating ? 'در حال ساخت...' : 'ساخت صفحه'}
        </button>
      </form>

      <div className="lg:col-span-8 rounded-xl border border-[var(--line)] bg-[var(--card)] divide-y divide-[var(--line)]">
        <div className="px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-[var(--ink)]">صفحه اصلی سایت</h3>
            <p className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
              نسخه {toPersianDigits(data.cmsHome.version)} · {toPersianDigits(data.cmsHome.blocks.length)} بخش · آخرین ویرایش {getJalaaliDateFull(data.cmsHome.updatedAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenInBuilder('home')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 text-xs font-bold text-white whitespace-nowrap shrink-0"
          >
            <Paintbrush className="h-3.5 w-3.5" />
            ویرایش با صفحه‌ساز
          </button>
        </div>

        {data.customPages.length === 0 ? (
          <div className="p-10 text-center text-xs text-[var(--mut)]">هنوز صفحه اختصاصی نساخته‌اید.</div>
        ) : (
          data.customPages.map((pg) => (
            <div key={pg.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
                  <FileText className="h-4 w-4 text-[var(--studio-ink)] shrink-0" />
                  <span className="truncate">{pg.title}</span>
                </div>
                <div className="text-[11px] text-[var(--mut)] tabular-nums">
                  <span dir="ltr" className="font-mono-tabular">/?page={pg.slug}</span>
                  {' · '}
                  {pg.published ? 'منتشرشده' : 'پیش‌نویس'}
                  {' · '}
                  {toPersianDigits(pg.blocks.length)} بخش
                </div>
                <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-[var(--mut)]">
                  <button type="button" onClick={() => toggleFlag(pg, 'published')} className="hover:text-[var(--ink)] underline-offset-4 hover:underline">
                    {pg.published ? 'تبدیل به پیش‌نویس' : 'انتشار صفحه'}
                  </button>
                  <button type="button" onClick={() => toggleFlag(pg, 'showInNav')} className="hover:text-[var(--ink)] underline-offset-4 hover:underline">
                    {pg.showInNav ? 'حذف از منوی بالا' : 'افزودن به منوی بالا'}
                  </button>
                  <button type="button" onClick={() => toggleFlag(pg, 'showInFooter')} className="hover:text-[var(--ink)] underline-offset-4 hover:underline">
                    {pg.showInFooter ? 'حذف از فوتر' : 'افزودن به فوتر'}
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenInBuilder(pg.id)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[var(--studio-soft)] px-3 text-xs font-bold text-[var(--studio-ink)] hover:opacity-90 whitespace-nowrap"
                >
                  <Paintbrush className="h-3.5 w-3.5" />
                  طراحی
                </button>
                <button
                  type="button"
                  onClick={() => onPreviewPage(pg.slug)}
                  className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ink)] hover:border-[var(--primary)]"
                  title="مشاهده صفحه"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(pg)}
                  className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-[var(--line)] text-[var(--mut)] hover:text-red-600 hover:border-red-300"
                  title="حذف صفحه"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ==================== 3. PLUGINS / FEATURE FLAGS & CUSTOM TILES ==================== */
export function StudioFeaturesPanel({
  data,
  onSuccess,
  onError,
  onRefresh,
}: { data: AdminOverviewPayload } & PanelCallbacks) {
  const [features, setFeatures] = useState<StudioFeatureFlags>(data.studio.features);
  const [tiles, setTiles] = useState<CustomQuickTile[]>(data.studio.customTiles);
  const [tileTitle, setTileTitle] = useState('');
  const [tileIcon, setTileIcon] = useState('Gift');
  const [tileTone, setTileTone] = useState<CustomQuickTile['tone']>('indigo');
  const [tileAction, setTileAction] = useState('club');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFeatures(data.studio.features);
    setTiles(data.studio.customTiles);
  }, [data.studio.features, data.studio.customTiles]);

  const featureRows: { key: keyof StudioFeatureFlags; title: string; desc: string }[] = [
    { key: 'enableShop', title: 'فروشگاه محصولات مراقبتی', desc: 'نمایش بخش فروشگاه در صفحه اصلی، منوی بالا و نوار پایین موبایل.' },
    { key: 'enableMobileVisit', title: 'اعزام متخصص به محل (سیار)', desc: 'امکان ثبت درخواست خدمات زیبایی در منزل یا محل کار مشتری.' },
    { key: 'enableClub', title: 'باشگاه مشتریان (آراسته‌کلاب)', desc: 'کسب امتیاز وفاداری و دریافت کدهای تخفیف نقدی برای مراجعه‌کنندگان.' },
    { key: 'enableStories', title: 'نوار استوری‌های ویژه', desc: 'نمایش استوری‌های تبلیغاتی و معرفی مراکز در بالای صفحه.' },
    { key: 'enableMapPreview', title: 'نقشه مراکز اطراف در صفحه اول', desc: 'نمایش پیش‌نمایش زنده نقشه مراکز نزدیک کاربر.' },
    { key: 'enableProviderRegistration', title: 'بخش دعوت از سرویس‌دهندگان', desc: 'نمایش بنر عضویت سالن‌ها و کلینیک‌ها در آراسته‌پرو.' },
    { key: 'enablePromoBanner', title: 'نوار اطلاع‌رسانی بالای سایت', desc: 'نوار باریک رنگی در بالاترین نقطه صفحه مشتریان برای اخبار مهم.' },
  ];

  const handleAddTile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tileTitle.trim() || tiles.length >= 8) return;
    setTiles((prev) => [
      ...prev,
      {
        id: `tile-${Date.now().toString(36)}`,
        title: tileTitle.trim(),
        icon: tileIcon,
        action: tileAction,
        tone: tileTone,
        enabled: true,
      },
    ]);
    setTileTitle('');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiFetch('/admin/studio/features', {
        method: 'PUT',
        body: JSON.stringify({ features, customTiles: tiles }),
      });
      onSuccess('تنظیمات امکانات و میانبرهای جدید با موفقیت ذخیره شد.');
      onRefresh(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ذخیره امکانات');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] divide-y divide-[var(--line)]">
        <div className="p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[var(--ink)]">افزونه‌ها و ماژول‌های فعال سایت</h2>
            <p className="text-xs text-[var(--mut)] mt-0.5">هر قابلیت برنامه را می‌توانید با یک کلیک روشن یا خاموش کنید.</p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 text-xs font-bold text-white hover:bg-[var(--acc-deep)] disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'در حال ذخیره...' : 'ذخیره همه تغییرات'}
          </button>
        </div>

        {featureRows.map((row) => {
          const checked = Boolean(features[row.key]);
          return (
            <div key={row.key} className="px-5 py-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs sm:text-sm font-bold text-[var(--ink)]">{row.title}</div>
                <div className="text-[11px] text-[var(--mut)] mt-0.5">{row.desc}</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                onClick={() => setFeatures({ ...features, [row.key]: !checked })}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  checked ? 'bg-emerald-600' : 'bg-[var(--line)]'
                }`}
              >
                <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? '-translate-x-6' : '-translate-x-1'}`} />
              </button>
            </div>
          );
        })}

        {/* Maintenance Mode */}
        <div className="p-5 bg-amber-50/50 dark:bg-amber-950/15 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-xs sm:text-sm font-bold text-[var(--ink)]">حالت تعمیرات و به‌روزرسانی</div>
              <div className="text-[11px] text-[var(--mut)] mt-0.5">
                با روشن کردن این گزینه، مشتریان پیام تعمیرات را می‌بینند اما شما به عنوان مدیر همچنان به استودیو دسترسی دارید.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={features.maintenanceMode}
              onClick={() => setFeatures({ ...features, maintenanceMode: !features.maintenanceMode })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                features.maintenanceMode ? 'bg-amber-600' : 'bg-[var(--line)]'
              }`}
            >
              <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${features.maintenanceMode ? '-translate-x-6' : '-translate-x-1'}`} />
            </button>
          </div>
          {features.maintenanceMode && (
            <input
              type="text"
              value={features.maintenanceMessage}
              onChange={(e) => setFeatures({ ...features, maintenanceMessage: e.target.value })}
              placeholder="پیام نمایش داده‌شده به کاربران..."
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--ink)]"
            />
          )}
        </div>
      </div>

      {/* Add Custom Quick Feature Tile */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
        <div>
          <h3 className="text-sm font-extrabold text-[var(--ink)]">افزودن میانبر / سرویس جدید به صفحه اصلی</h3>
          <p className="text-[11px] text-[var(--mut)] mt-0.5">
            می‌خواهید یک صفحه یا امکان جدید (مثلاً «مشاوره رایگان»، «جشنواره عید» یا «آموزش») به دکمه‌های سریع صفحه اول اضافه کنید؟ اینجا بسازید و بعد «ذخیره همه تغییرات» را بزنید.
          </p>
        </div>

        <form onSubmit={handleAddTile} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          <input
            type="text"
            required
            value={tileTitle}
            onChange={(e) => setTileTitle(e.target.value)}
            placeholder="عنوان دکمه (مثلاً: درباره ما)"
            className="sm:col-span-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
          />
          <select value={tileIcon} onChange={(e) => setTileIcon(e.target.value)} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs">
            <option value="Gift">هدیه</option>
            <option value="Sparkles">ستاره زیبایی</option>
            <option value="Percent">تخفیف</option>
            <option value="BookOpen">راهنما / مقاله</option>
            <option value="PhoneCall">پشتیبانی</option>
            <option value="Zap">پیشنهاد فوری</option>
            <option value="Heart">ویژه</option>
            <option value="Star">برگزیده</option>
          </select>
          <select value={tileAction} onChange={(e) => setTileAction(e.target.value)} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs">
            <option value="club">آراسته‌کلاب</option>
            <option value="search">نقشه و مراکز</option>
            <option value="shop">فروشگاه</option>
            <option value="mobile">اعزام سیار</option>
            <option value="provider">پنل سرویس‌دهنده</option>
            {data.customPages.map((pg) => (
              <option key={pg.id} value={`page:${pg.slug}`}>صفحه: {pg.title}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <select value={tileTone} onChange={(e) => setTileTone(e.target.value as CustomQuickTile['tone'])} className="w-20 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-2 text-xs">
              <option value="indigo">نیلی</option>
              <option value="emerald">سبز</option>
              <option value="teal">فیروزه‌ای</option>
              <option value="blue">آبی</option>
              <option value="amber">طلایی</option>
              <option value="rose">قرمز</option>
            </select>
            <button type="submit" className="flex-1 inline-flex items-center justify-center rounded-lg bg-[var(--primary)] px-3 text-xs font-bold text-white whitespace-nowrap">
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </form>

        {tiles.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            {tiles.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <StudioDynamicIcon name={t.icon} className="h-4 w-4 text-[var(--studio-ink)] shrink-0" />
                  <span className="font-semibold truncate">{t.title}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setTiles((prev) => prev.filter((x) => x.id !== t.id))}
                  className="text-[var(--mut)] hover:text-red-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 4. SUBSCRIPTION PLANS & PRICING STUDIO ==================== */
function getPlanDuration(pl: Pick<SubscriptionPlan, 'durationMonths'>): SubscriptionDurationMonths {
  if (pl.durationMonths === 12) return 12;
  if (pl.durationMonths === 6) return 6;
  return 1;
}

function getPlanTotalAmount(pl: Pick<SubscriptionPlan, 'durationMonths' | 'priceMonthly' | 'priceTotal' | 'yearlyDiscountPct'>): number {
  if (typeof pl.priceTotal === 'number' && Number.isFinite(pl.priceTotal) && pl.priceTotal >= 0) {
    return Math.round(pl.priceTotal);
  }
  const months = getPlanDuration(pl);
  const base = Math.max(0, Math.round(pl.priceMonthly * months));
  const discount = Math.max(0, Math.min(80, pl.yearlyDiscountPct || 0));
  return months === 12 && discount > 0 ? Math.round(base * (1 - discount / 100)) : base;
}

function getDaysLeftCount(endsAt: string, refNowMs?: number): number {
  const ms = new Date(endsAt).getTime();
  if (!Number.isFinite(ms)) return 0;
  if (!refNowMs || !Number.isFinite(refNowMs)) return 0;
  return Math.ceil((ms - refNowMs) / 86_400_000);
}

const DURATION_LABEL_FA: Record<SubscriptionDurationMonths, string> = {
  1: '۱ ماهه',
  6: '۶ ماهه',
  12: '۱۲ ماهه',
};

export function StudioPlansPanel({
  data,
  onSuccess,
  onError,
  onRefresh,
}: { data: AdminOverviewPayload } & PanelCallbacks) {
  const [editing, setEditing] = useState<Partial<SubscriptionPlan> | null>(null);
  const [featuresText, setFeaturesText] = useState('');
  const [saving, setSaving] = useState(false);
  const [checkingReminders, setCheckingReminders] = useState(false);
  const [sendingSubId, setSendingSubId] = useState<string | null>(null);
  const [savingFreeLimits, setSavingFreeLimits] = useState(false);
  const [savingSellerFreeLimits, setSavingSellerFreeLimits] = useState(false);

  const serverNowMs = useMemo(() => {
    const t = new Date(data.serverNowIso || '').getTime();
    return Number.isFinite(t) ? t : 0;
  }, [data.serverNowIso]);

  const freePlan = useMemo(
    () =>
      data.plans.find((p) => p.audience === 'provider' && p.code === 'provider_free') ||
      data.plans.find((p) => p.audience === 'provider' && getPlanTotalAmount(p) === 0),
    [data.plans]
  );

  const sellerFreePlan = useMemo(
    () =>
      data.plans.find((p) => p.audience === 'seller' && p.code === 'seller_free') ||
      data.plans.find((p) => p.audience === 'seller' && getPlanTotalAmount(p) === 0),
    [data.plans]
  );

  const [freeDraft, setFreeDraft] = useState({
    maxServices: 10,
    maxPortfolio: 12,
    maxStaff: 3,
    maxMonthlyLedgerTx: 40,
    maxMonthlyStories: 6,
    maxMonthlySms: 30,
    maxMonthlyVipOffers: 5,
  });

  const [sellerFreeDraft, setSellerFreeDraft] = useState({
    maxProducts: 10,
    maxMonthlyLedgerTx: 30,
    maxMonthlyInquiryReplies: 20,
    maxInventoryItems: 25,
  });

  useEffect(() => {
    if (!freePlan) return;
    setFreeDraft({
      maxServices: freePlan.limits.maxServices ?? 10,
      maxPortfolio: freePlan.limits.maxPortfolio ?? 12,
      maxStaff: freePlan.limits.maxStaff ?? 3,
      maxMonthlyLedgerTx: freePlan.limits.maxMonthlyLedgerTx ?? 40,
      maxMonthlyStories: freePlan.limits.maxMonthlyStories ?? 6,
      maxMonthlySms: freePlan.limits.maxMonthlySms ?? 30,
      maxMonthlyVipOffers: freePlan.limits.maxMonthlyVipOffers ?? 5,
    });
  }, [freePlan]);

  useEffect(() => {
    if (!sellerFreePlan) return;
    setSellerFreeDraft({
      maxProducts: sellerFreePlan.limits.maxProducts ?? 10,
      maxMonthlyLedgerTx: sellerFreePlan.limits.maxMonthlyLedgerTx ?? 30,
      maxMonthlyInquiryReplies: sellerFreePlan.limits.maxMonthlyInquiryReplies ?? 20,
      maxInventoryItems: sellerFreePlan.limits.maxInventoryItems ?? 25,
    });
  }, [sellerFreePlan]);

  const handleSaveFreeLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFreeLimits(true);
    try {
      await apiFetch('/admin/plans/free-limits', {
        method: 'PATCH',
        body: JSON.stringify(freeDraft),
      });
      onSuccess('سهمیه‌های ماهانه پلن رایگان سالن بلافاصله ذخیره و روی سرور اعمال شد.');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ذخیره سهمیه پلن رایگان سالن');
    } finally {
      setSavingFreeLimits(false);
    }
  };

  const handleSaveSellerFreeLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSellerFreeLimits(true);
    try {
      await apiFetch('/admin/plans/seller-free-limits', {
        method: 'PATCH',
        body: JSON.stringify(sellerFreeDraft),
      });
      onSuccess('سهمیه‌های ماهانه پلن رایگان فروشگاه بلافاصله ذخیره و روی سرور اعمال شد.');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ذخیره سهمیه پلن رایگان فروشگاه');
    } finally {
      setSavingSellerFreeLimits(false);
    }
  };

  const openEditor = (plan?: SubscriptionPlan) => {
    if (plan) {
      const dm = getPlanDuration(plan);
      setEditing({
        ...plan,
        durationMonths: dm,
        priceTotal: getPlanTotalAmount(plan),
        limits: { ...plan.limits },
      });
      setFeaturesText((plan.features || []).join('\n'));
    } else {
      setEditing({
        name: '',
        audience: 'provider',
        description: '',
        badge: '',
        durationMonths: 1,
        priceTotal: 890000,
        priceMonthly: 890000,
        yearlyDiscountPct: 0,
        isActive: true,
        limits: { maxServices: 40, maxPortfolio: 60, featuredPriority: false, adDiscountPct: 5 },
      });
      setFeaturesText('تقویم آنلاین شمسی و رزرو ۲۴ ساعته\nصفحه اختصاصی سالن و متخصصان\nیادآور خودکار یک هفته قبل از پایان اشتراک');
    }
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const dm = getPlanDuration(editing);
      const total = Math.max(0, Math.round(Number(editing.priceTotal ?? (editing.priceMonthly || 0) * dm)));
      const payload = {
        ...editing,
        durationMonths: dm,
        priceTotal: total,
        priceMonthly: Math.round(total / dm),
        features: featuresText.split('\n').map((s) => s.trim()).filter(Boolean),
      };
      if (editing.id) {
        await apiFetch(`/admin/plans/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        onSuccess('قیمت و مشخصات پلن اشتراک بروزرسانی شد.');
      } else {
        await apiFetch('/admin/plans', { method: 'POST', body: JSON.stringify(payload) });
        onSuccess('پلن اشتراک جدید با موفقیت ساخته شد.');
      }
      setEditing(null);
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ذخیره پلن اشتراک');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePlan = async (id: number) => {
    try {
      await apiFetch(`/admin/plans/${id}`, { method: 'DELETE' });
      onSuccess('پلن اشتراک حذف شد.');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در حذف پلن');
    }
  };

  const handleUpdateSub = async (subId: string, body: Record<string, unknown>, msg: string) => {
    try {
      await apiFetch(`/admin/subscriptions/${subId}`, { method: 'PATCH', body: JSON.stringify(body) });
      onSuccess(msg);
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در بروزرسانی اشتراک');
    }
  };

  const handleCheckExpiryReminders = async () => {
    setCheckingReminders(true);
    try {
      const res = await apiFetch<{ remindersSent: number; expiredMarked: number }>(
        '/admin/subscriptions/check-expiry-reminders',
        { method: 'POST' }
      );
      onSuccess(
        `بررسی انجام شد: ${toPersianDigits(res.remindersSent)} یادآور ۷ روزه ارسال و ${toPersianDigits(res.expiredMarked)} اشتراک منقضی علامت‌گذاری شد.`
      );
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در بررسی یادآورهای انقضا');
    } finally {
      setCheckingReminders(false);
    }
  };

  const handleSendSubReminder = async (sub: Subscription) => {
    setSendingSubId(sub.id);
    try {
      await apiFetch(`/admin/subscriptions/${sub.id}/send-expiry-reminder`, { method: 'POST' });
      onSuccess(`یادآور انقضا برای «${resolveSubjectName(sub.subjectType, sub.subjectId)}» ارسال شد.`);
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ارسال یادآور');
    } finally {
      setSendingSubId(null);
    }
  };

  const resolveSubjectName = (type: 'provider' | 'seller', id: string) => {
    if (type === 'provider') return data.providers.find((p) => p.id === id)?.displayName || id;
    return data.sellers.find((s) => s.id === id)?.shopName || id;
  };

  const sortedPlans = useMemo(
    () =>
      [...data.plans].sort((a, b) => {
        if (a.audience !== b.audience) return a.audience === 'provider' ? -1 : 1;
        return getPlanDuration(a) - getPlanDuration(b);
      }),
    [data.plans]
  );

  const expiringSoonSubs = useMemo(
    () =>
      data.subscriptions.filter((s) => {
        if (s.status !== 'active' && s.status !== 'trial') return false;
        const d = getDaysLeftCount(s.endsAt, serverNowMs);
        return d > 0 && d <= 7;
      }),
    [data.subscriptions, serverNowMs]
  );

  const recentSubTransactions = useMemo(
    () =>
      data.platformTransactions
        .filter((t) => t.kind === 'income' && t.category.includes('اشتراک'))
        .slice(0, 12),
    [data.platformTransactions]
  );

  const activePaidCount =
    data.kpis.activePaidSubscriptions ??
    data.subscriptions.filter((s) => s.status === 'active' && !s.isPromo).length;
  const subRevenueTotal =
    data.kpis.subscriptionRevenueTotal ??
    recentSubTransactions.reduce((sum, t) => sum + t.amount, 0);
  const providerPlansCount = data.plans.filter((p) => p.audience === 'provider' && p.isActive !== false).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[var(--ink)]">پلن‌های اشتراک (۱ ماهه، ۶ ماهه و ۱۲ ماهه) و فعال‌سازی آنی</h2>
          <p className="text-xs text-[var(--mut)] mt-0.5 tabular-nums">
            پس از پرداخت هر سرویس‌دهنده، اشتراکش همان لحظه فعال و اینجا ثبت می‌شود. سیستم به‌صورت خودکار ۷ روز قبل از پایان اعتبار، یادآور انقضا می‌فرستد.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={checkingReminders}
            onClick={handleCheckExpiryReminders}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] px-3.5 text-xs font-bold text-[var(--ink)] hover:border-amber-500 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Bell className="h-3.5 w-3.5 text-amber-600" />
            {checkingReminders ? 'در حال بررسی...' : 'بررسی یادآورهای ۷ روزه'}
          </button>
          <button
            type="button"
            onClick={() => openEditor()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 text-xs font-bold text-white hover:bg-[var(--acc-deep)] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            ساخت پلن جدید
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--mut)]">
            <span>پلن‌های فعال سالن</span>
            <CreditCard className="h-4 w-4 text-[var(--primary)]" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-[var(--ink)]">{toPersianDigits(providerPlansCount)} پلن</div>
          <div className="mt-0.5 text-[11px] text-[var(--mut)]">۱ ماهه · ۶ ماهه · ۱۲ ماهه</div>
        </div>
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--mut)]">
            <span>اشتراک‌های فعال پولی</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-emerald-700 dark:text-emerald-400">
            {toPersianDigits(activePaidCount)}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--mut)]">فعال‌سازی آنی پس از پرداخت</div>
        </div>
        <div className={`rounded-xl border p-4 ${expiringSoonSubs.length > 0 ? 'border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30' : 'border-[var(--line)] bg-[var(--card)]'}`}>
          <div className="flex items-center justify-between text-[11px] text-[var(--mut)]">
            <span>در حال انقضا (۷ روز آینده)</span>
            <CalendarClock className={`h-4 w-4 ${expiringSoonSubs.length > 0 ? 'text-amber-600' : 'text-[var(--mut)]'}`} />
          </div>
          <div className={`mt-1.5 text-xl font-extrabold ${expiringSoonSubs.length > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-[var(--ink)]'}`}>
            {toPersianDigits(expiringSoonSubs.length)}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--mut)]">هشدار خودکار فعال است</div>
        </div>
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--mut)]">
            <span>درآمد ثبت‌شده اشتراک‌ها</span>
            <Wallet className="h-4 w-4 text-[var(--primary)]" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold text-[var(--ink)]">{formatToman(subRevenueTotal)}</div>
          <div className="mt-0.5 text-[11px] text-[var(--mut)]">{toPersianDigits(recentSubTransactions.length)} تراکنش اخیر</div>
        </div>
      </div>

      {/* Direct Free Plan Monthly Quota Editor */}
      {freePlan && (
        <form
          onSubmit={handleSaveFreeLimits}
          className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-[var(--ink)]">
                تنظیم سریع سهمیه ماهانه پلن رایگان
              </h3>
              <p className="text-[11px] text-[var(--mut)] mt-0.5 leading-relaxed">
                هر تغییری بلافاصله روی دیتابیس ذخیره می‌شود. محاسبه دوره ماهانه و انقضای اشتراک فقط از ساعت دیتابیس خوانده می‌شود و با تغییر تاریخ سیستم کاربر قابل دست‌کاری نیست.
              </p>
            </div>
            <button
              type="submit"
              disabled={savingFreeLimits}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 text-xs font-bold text-white hover:bg-[var(--acc-deep)] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {savingFreeLimits ? 'در حال ذخیره...' : 'ذخیره سهمیه‌های پلن رایگان'}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 tabular-nums">
            {[
              { key: 'maxServices' as const, label: 'خدمات فعال', min: 1, max: 5000 },
              { key: 'maxPortfolio' as const, label: 'گالری نمونه‌کار', min: 1, max: 5000 },
              { key: 'maxStaff' as const, label: 'پرسنل / کاربر فعال', min: 1, max: 1000 },
              { key: 'maxMonthlyLedgerTx' as const, label: 'تراکنش مالی / ماه', min: 1, max: 50000 },
              { key: 'maxMonthlyStories' as const, label: 'استوری / محتوا / ماه', min: 0, max: 5000 },
              { key: 'maxMonthlySms' as const, label: 'پیامک یادآوری / ماه', min: 0, max: 50000 },
              { key: 'maxMonthlyVipOffers' as const, label: 'آفر باشگاه / ماه', min: 0, max: 5000 },
            ].map((field) => (
              <div key={field.key} className="space-y-1">
                <label className="block text-[11px] font-semibold text-[var(--mut)] truncate" title={field.label}>
                  {field.label}
                </label>
                <input
                  type="number"
                  min={field.min}
                  max={field.max}
                  required
                  value={freeDraft[field.key]}
                  onChange={(e) =>
                    setFreeDraft((prev) => ({
                      ...prev,
                      [field.key]: Math.max(field.min, Math.min(field.max, Math.round(Number(e.target.value) || field.min))),
                    }))
                  }
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs font-bold text-[var(--ink)] tabular-nums"
                />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--mut)] border-t border-[var(--line)] pt-2.5">
            <span>
              در پلن رایگان، افزودن مشتری، حفظ تاریخچه و رزرو آنلاین توسط مشتریان همیشه باز می‌ماند.
            </span>
            {data.serverNowIso && (
              <span className="tabular-nums font-semibold text-[var(--ink)]">
                ساعت مرجع دیتابیس: {getJalaaliNumericDate(data.serverNowIso)}
              </span>
            )}
          </div>
        </form>
      )}

      {/* Direct Seller Free Plan Monthly Quota Editor */}
      {sellerFreePlan && (
        <form
          onSubmit={handleSaveSellerFreeLimits}
          className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-[var(--ink)]">
                تنظیم سریع سهمیه ماهانه پلن رایگان فروشگاه
              </h3>
              <p className="text-[11px] text-[var(--mut)] mt-0.5 leading-relaxed">
                سقف محصولات فعال، حسابداری ماهانه، پاسخ استعلام‌ها و اقلام انبار فروشگاه‌ها در پلن رایگان. سالن‌هایی که پلن ۱۲ ماهه دارند به‌صورت خودکار دسترسی کامل و رایگان به فروشگاه می‌گیرند.
              </p>
            </div>
            <button
              type="submit"
              disabled={savingSellerFreeLimits}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {savingSellerFreeLimits ? 'در حال ذخیره...' : 'ذخیره سهمیه‌های فروشگاه'}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
            {[
              { key: 'maxProducts' as const, label: 'محصولات فعال', min: 1, max: 5000 },
              { key: 'maxMonthlyLedgerTx' as const, label: 'تراکنش حسابداری / ماه', min: 1, max: 50000 },
              { key: 'maxMonthlyInquiryReplies' as const, label: 'پاسخ استعلام / ماه', min: 0, max: 50000 },
              { key: 'maxInventoryItems' as const, label: 'اقلام انبار', min: 1, max: 5000 },
            ].map((field) => (
              <div key={field.key} className="space-y-1">
                <label className="block text-[11px] font-semibold text-[var(--mut)] truncate" title={field.label}>
                  {field.label}
                </label>
                <input
                  type="number"
                  min={field.min}
                  max={field.max}
                  required
                  value={sellerFreeDraft[field.key]}
                  onChange={(e) =>
                    setSellerFreeDraft((prev) => ({
                      ...prev,
                      [field.key]: Math.max(field.min, Math.min(field.max, Math.round(Number(e.target.value) || field.min))),
                    }))
                  }
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs font-bold text-[var(--ink)] tabular-nums"
                />
              </div>
            ))}
          </div>
          <div className="text-[11px] text-[var(--mut)] border-t border-[var(--line)] pt-2.5">
            در پلن رایگان فروشگاه نیز ثبت و نگهداری مشتریان همیشه باز است و تاریخچه خریدها محفوظ می‌ماند.
          </div>
        </form>
      )}

      {/* Expiring Soon Alert Banner */}
      {expiringSoonSubs.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 dark:border-amber-800 dark:bg-amber-950/40 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{toPersianDigits(expiringSoonSubs.length)} اشتراک تا ۷ روز آینده منقضی می‌شود</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {expiringSoonSubs.map((sub) => (
              <div
                key={sub.id}
                className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-[var(--card)] px-3 py-1.5 text-[11px] tabular-nums"
              >
                <span className="font-bold text-[var(--ink)]">{resolveSubjectName(sub.subjectType, sub.subjectId)}</span>
                <span className="text-amber-700 dark:text-amber-400 font-semibold">
                  {toPersianDigits(getDaysLeftCount(sub.endsAt, serverNowMs))} روز مانده
                </span>
                <button
                  type="button"
                  disabled={sendingSubId === sub.id}
                  onClick={() => handleSendSubReminder(sub)}
                  className="text-[11px] font-bold text-[var(--primary)] hover:underline cursor-pointer disabled:opacity-50"
                >
                  {sub.expiryReminderSentForEndsAt === sub.endsAt ? 'ارسال مجدد یادآور' : 'ارسال یادآور'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inline Editor Card */}
      {editing && (
        <form onSubmit={handleSavePlan} className="rounded-xl border-2 border-[var(--primary)] bg-[var(--card)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[var(--ink)]">
              {editing.id ? `ویرایش پلن: ${editing.name}` : 'ساخت پلن اشتراک جدید'}
            </h3>
            <button type="button" onClick={() => setEditing(null)} className="text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold mb-1">نام پلن</label>
              <input
                type="text"
                required
                value={editing.name || ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">مدت زمان اشتراک</label>
              <select
                value={getPlanDuration(editing)}
                onChange={(e) => {
                  const dm = Number(e.target.value) as SubscriptionDurationMonths;
                  setEditing({ ...editing, durationMonths: dm });
                }}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              >
                <option value={1}>۱ ماهه (۳۰ روز)</option>
                <option value={6}>۶ ماهه (۱۸۰ روز)</option>
                <option value={12}>۱۲ ماهه / سالانه (۳۶۵ روز)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">مناسب برای</label>
              <select
                value={editing.audience || 'provider'}
                onChange={(e) => setEditing({ ...editing, audience: e.target.value as 'provider' | 'seller' })}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              >
                <option value="provider">سرویس‌دهنده / کلینیک / سالن</option>
                <option value="seller">فروشنده فروشگاه</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">قیمت کل دوره (تومان)</label>
              <input
                type="number"
                min={0}
                step={10000}
                value={editing.priceTotal ?? 0}
                onChange={(e) => {
                  const total = Number(e.target.value) || 0;
                  const dm = getPlanDuration(editing);
                  setEditing({ ...editing, priceTotal: total, priceMonthly: Math.round(total / dm) });
                }}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
              />
              <div className="mt-1 text-[10px] text-[var(--mut)] tabular-nums">
                معادل ماهانه: {formatToman(Math.round((editing.priceTotal || 0) / getPlanDuration(editing)))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">برچسب نمایش (اختیاری)</label>
              <input
                type="text"
                value={editing.badge || ''}
                onChange={(e) => setEditing({ ...editing, badge: e.target.value })}
                placeholder="مثلاً پرفروش‌ترین"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">درصد تخفیف نمایشی (٪)</label>
              <input
                type="number"
                min={0}
                max={80}
                value={editing.yearlyDiscountPct ?? 0}
                onChange={(e) => setEditing({ ...editing, yearlyDiscountPct: Number(e.target.value) })}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">حداکثر تعداد خدمت / محصول</label>
              <input
                type="number"
                min={1}
                value={editing.limits?.maxServices ?? 10}
                onChange={(e) => setEditing({ ...editing, limits: { ...editing.limits!, maxServices: Number(e.target.value) } })}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">حداکثر گالری نمونه‌کار</label>
              <input
                type="number"
                min={1}
                value={editing.limits?.maxPortfolio ?? 20}
                onChange={(e) => setEditing({ ...editing, limits: { ...editing.limits!, maxPortfolio: Number(e.target.value) } })}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">سقف پرسنل / کاربر فعال</label>
              <input
                type="number"
                min={1}
                value={editing.limits?.maxStaff ?? 2}
                onChange={(e) => setEditing({ ...editing, limits: { ...editing.limits!, maxStaff: Number(e.target.value) } })}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">سقف تراکنش مالی در ماه</label>
              <input
                type="number"
                min={1}
                value={editing.limits?.maxMonthlyLedgerTx ?? 15}
                onChange={(e) => setEditing({ ...editing, limits: { ...editing.limits!, maxMonthlyLedgerTx: Number(e.target.value) } })}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">سقف استوری / محتوای جدید در ماه</label>
              <input
                type="number"
                min={0}
                value={editing.limits?.maxMonthlyStories ?? 2}
                onChange={(e) => setEditing({ ...editing, limits: { ...editing.limits!, maxMonthlyStories: Number(e.target.value) } })}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">سقف پیامک یادآوری در ماه</label>
              <input
                type="number"
                min={0}
                value={editing.limits?.maxMonthlySms ?? 10}
                onChange={(e) => setEditing({ ...editing, limits: { ...editing.limits!, maxMonthlySms: Number(e.target.value) } })}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">سقف آفر باشگاه مشتریان در ماه</label>
              <input
                type="number"
                min={0}
                value={editing.limits?.maxMonthlyVipOffers ?? 2}
                onChange={(e) => setEditing({ ...editing, limits: { ...editing.limits!, maxMonthlyVipOffers: Number(e.target.value) } })}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">تخفیف تبلیغات در این پلن (٪)</label>
              <input
                type="number"
                min={0}
                max={80}
                value={editing.limits?.adDiscountPct ?? 0}
                onChange={(e) => setEditing({ ...editing, limits: { ...editing.limits!, adDiscountPct: Number(e.target.value) } })}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
              />
            </div>
            {editing.audience === 'seller' && (
              <>
                <div>
                  <label className="block text-xs font-semibold mb-1">حداکثر محصولات فعال فروشگاه</label>
                  <input
                    type="number"
                    min={1}
                    value={editing.limits?.maxProducts ?? 10}
                    onChange={(e) => setEditing({ ...editing, limits: { ...editing.limits!, maxProducts: Number(e.target.value) } })}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">سقف پاسخ استعلام در ماه</label>
                  <input
                    type="number"
                    min={0}
                    value={editing.limits?.maxMonthlyInquiryReplies ?? 20}
                    onChange={(e) => setEditing({ ...editing, limits: { ...editing.limits!, maxMonthlyInquiryReplies: Number(e.target.value) } })}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">حداکثر اقلام انبار فروشگاه</label>
                  <input
                    type="number"
                    min={1}
                    value={editing.limits?.maxInventoryItems ?? 25}
                    onChange={(e) => setEditing({ ...editing, limits: { ...editing.limits!, maxInventoryItems: Number(e.target.value) } })}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
                  />
                </div>
              </>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold mb-1">توضیح کوتاه پلن</label>
              <input
                type="text"
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">امکانات پلن (هر مورد در یک خط)</label>
              <textarea
                rows={3}
                value={featuresText}
                onChange={(e) => setFeaturesText(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editing.limits?.unlimitedAccess)}
                  onChange={(e) => setEditing({ ...editing, limits: { ...editing.limits!, unlimitedAccess: e.target.checked } })}
                  className="accent-[var(--primary)]"
                />
                <span>دسترسی کامل و نامحدود (ویژه پلن پولی)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editing.limits?.featuredPriority)}
                  onChange={(e) => setEditing({ ...editing, limits: { ...editing.limits!, featuredPriority: e.target.checked } })}
                  className="accent-[var(--primary)]"
                />
                <span>اولویت نمایش در نتایج جستجو</span>
              </label>
              {editing.audience === 'provider' && (
                <label className="flex items-center gap-2 cursor-pointer text-emerald-700 dark:text-emerald-400 font-bold">
                  <input
                    type="checkbox"
                    checked={Boolean(editing.limits?.includesFreeShop)}
                    onChange={(e) => setEditing({ ...editing, limits: { ...editing.limits!, includesFreeShop: e.target.checked } })}
                    className="accent-emerald-600"
                  />
                  <span>شامل استفاده رایگان از تمام امکانات فروشگاه</span>
                </label>
              )}
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.isActive !== false}
                  onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                  className="accent-[var(--primary)]"
                />
                <span>فعال و قابل انتخاب برای کاربران</span>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-[var(--line)] px-4 py-2 text-xs font-semibold cursor-pointer">انصراف</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-[var(--primary)] px-5 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer">
                {saving ? 'در حال ذخیره...' : 'ذخیره پلن'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {sortedPlans.map((pl) => {
          const dm = getPlanDuration(pl);
          const total = getPlanTotalAmount(pl);
          const monthlyEq = Math.round(total / dm);
          return (
            <div
              key={pl.id}
              className={`flex flex-col rounded-xl border bg-[var(--card)] p-5 ${
                dm === 6 && pl.audience === 'provider'
                  ? 'border-[var(--primary)] ring-1 ring-[var(--primary)]/20'
                  : 'border-[var(--line)]'
              } ${pl.isActive === false ? 'opacity-55' : ''}`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                <span className="text-[var(--studio-ink)]">
                  {pl.audience === 'seller' ? 'ویژه فروشندگان' : `سرویس‌دهنده · ${DURATION_LABEL_FA[dm]}`}
                  {pl.isActive === false ? ' · غیرفعال' : ''}
                </span>
                {pl.badge && (
                  <span className="rounded-md bg-[var(--studio-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--studio-ink)]">
                    {pl.badge}
                  </span>
                )}
              </div>
              <h3 className="text-sm font-extrabold text-[var(--ink)] mt-1.5">{pl.name}</h3>
              {pl.description && <p className="text-[11px] text-[var(--mut)] mt-1 leading-relaxed">{pl.description}</p>}
              <div className="mt-4 pb-4 border-b border-[var(--line)] tabular-nums">
                <div className="text-xl font-extrabold text-[var(--ink)]">
                  {total === 0 ? 'رایگان' : formatToman(total)}
                  {total > 0 && <span className="text-xs font-medium text-[var(--mut)]"> / {DURATION_LABEL_FA[dm]}</span>}
                </div>
                {dm > 1 && total > 0 && (
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                    معادل {formatToman(monthlyEq)} در ماه
                    {(pl.yearlyDiscountPct ?? 0) > 0 ? ` · ${toPersianDigits(pl.yearlyDiscountPct!)}٪ صرفه‌جویی` : ''}
                  </div>
                )}
              </div>
              <ul className="py-4 space-y-2 text-xs text-[var(--ink)] flex-1">
                <li className="flex items-center gap-2 font-bold">
                  <Check className={`h-3.5 w-3.5 shrink-0 ${pl.limits.unlimitedAccess ? 'text-emerald-600' : 'text-amber-600'}`} />
                  <span>{pl.limits.unlimitedAccess ? 'دسترسی کامل و نامحدود به تمام امکانات' : 'سهمیه ماهانه محدود (بازنشانی اول ماه)'}</span>
                </li>
                {!pl.limits.unlimitedAccess && (
                  <li className="text-[11px] text-[var(--mut)] tabular-nums pe-1">
                    {toPersianDigits(pl.limits.maxStaff ?? 2)} پرسنل · {toPersianDigits(pl.limits.maxMonthlyLedgerTx ?? 15)} تراکنش/ماه · {toPersianDigits(pl.limits.maxMonthlyStories ?? 2)} استوری/ماه · {toPersianDigits(pl.limits.maxMonthlySms ?? 10)} پیامک/ماه
                  </li>
                )}
                <li className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span className="tabular-nums">سقف {toPersianDigits(pl.limits.maxServices)} {pl.audience === 'seller' ? 'محصول' : 'خدمت'}</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span className="tabular-nums">{toPersianDigits(pl.limits.adDiscountPct)}٪ تخفیف تبلیغات</span>
                </li>
                {(pl.features || []).slice(0, 4).map((ft) => (
                  <li key={ft} className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>{ft}</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-center gap-2 pt-2 border-t border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => openEditor(pl)}
                  className="flex-1 inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  ویرایش قیمت
                </button>
                <button
                  type="button"
                  onClick={() => handleDeletePlan(pl.id)}
                  className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-lg border border-[var(--line)] text-[var(--mut)] hover:text-red-600 cursor-pointer"
                  title="حذف پلن"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Subscribers */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-[var(--ink)]">اشتراک‌های فعال مراکز و فروشگاه‌ها</h3>
            <p className="text-[11px] text-[var(--mut)] mt-0.5">
              امکان فعال‌سازی، تمدید سریع ۱/۶/۱۲ ماهه و ارسال مستقیم یادآور انقضا برای هر سالن
            </p>
          </div>
          <span className="text-[11px] font-bold text-[var(--mut)] tabular-nums">
            {toPersianDigits(data.subscriptions.length)} اشتراک
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-[var(--surface)] text-[var(--mut)]">
              <tr>
                <th className="px-4 py-3 text-start">کسب‌وکار</th>
                <th className="px-4 py-3 text-start">پلن فعلی</th>
                <th className="px-4 py-3 text-start">وضعیت</th>
                <th className="px-4 py-3 text-start">انقضا / باقیمانده</th>
                <th className="px-4 py-3 text-start">آخرین پرداخت</th>
                <th className="px-4 py-3 text-start">عملیات سریع</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)] tabular-nums">
              {data.subscriptions.map((sub) => {
                const daysLeft = getDaysLeftCount(sub.endsAt, serverNowMs);
                const isExpiring = (sub.status === 'active' || sub.status === 'trial') && daysLeft > 0 && daysLeft <= 7;
                const isExpired = sub.status === 'expired' || (serverNowMs > 0 && daysLeft <= 0);
                return (
                  <tr key={sub.id} className="hover:bg-[var(--surface)]/50">
                    <td className="px-4 py-3 font-bold text-[var(--ink)] whitespace-nowrap">
                      {resolveSubjectName(sub.subjectType, sub.subjectId)}
                      <div className="text-[10px] font-normal text-[var(--mut)]">
                        {sub.subjectType === 'seller' ? 'فروشنده' : 'سالن / کلینیک'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={sub.planId}
                        onChange={(e) => handleUpdateSub(sub.id, { planId: Number(e.target.value) }, 'پلن اشتراک تغییر کرد.')}
                        className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs"
                      >
                        {data.plans.map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={sub.status}
                        onChange={(e) => handleUpdateSub(sub.id, { status: e.target.value }, 'وضعیت اشتراک بروزرسانی شد.')}
                        className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs"
                      >
                        <option value="trial">دوره رایگان / آزمایشی</option>
                        <option value="active">فعال (پولی)</option>
                        <option value="expired">منقضی‌شده</option>
                        <option value="cancelled">لغوشده</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="text-[var(--ink)] font-semibold">{getJalaaliNumericDate(sub.endsAt)}</div>
                      <div
                        className={`text-[10px] font-bold ${
                          isExpired ? 'text-red-600' : isExpiring ? 'text-amber-600' : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {isExpired ? 'منقضی شده' : `${toPersianDigits(daysLeft)} روز مانده`}
                        {sub.expiryReminderSentForEndsAt === sub.endsAt ? ' · یادآور ارسال شد' : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {sub.amountPaid !== undefined ? (
                        <div>
                          <div className="font-bold text-[var(--ink)]">{formatToman(sub.amountPaid)}</div>
                          {sub.lastPaymentRef && (
                            <div className="font-mono-tabular text-[10px] text-[var(--mut)]" dir="ltr">
                              {sub.lastPaymentRef}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[var(--mut)]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleUpdateSub(sub.id, { extendDays: 30 }, 'اشتراک ۳۰ روز تمدید و فعال شد.')}
                          className="rounded-md border border-[var(--line)] px-2 py-1 text-[10px] font-bold text-[var(--studio-ink)] hover:bg-[var(--studio-soft)] cursor-pointer"
                        >
                          +۱ ماه
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateSub(sub.id, { extendDays: 180 }, 'اشتراک ۶ ماه تمدید و فعال شد.')}
                          className="rounded-md border border-[var(--line)] px-2 py-1 text-[10px] font-bold text-[var(--studio-ink)] hover:bg-[var(--studio-soft)] cursor-pointer"
                        >
                          +۶ ماه
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateSub(sub.id, { extendDays: 365 }, 'اشتراک ۱۲ ماه تمدید و فعال شد.')}
                          className="rounded-md border border-[var(--line)] px-2 py-1 text-[10px] font-bold text-[var(--studio-ink)] hover:bg-[var(--studio-soft)] cursor-pointer"
                        >
                          +۱۲ ماه
                        </button>
                        {sub.subjectType === 'provider' && (() => {
                          const freePl = data.plans.find((p) => p.code === 'provider_free' || getPlanTotalAmount(p) === 0);
                          if (!freePl) return null;
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateSub(
                                  sub.id,
                                  { planId: freePl.id, status: 'trial' },
                                  'کسب‌وکار به پلن رایگان (سهمیه ماهانه محدود) منتقل شد؛ هیچ اطلاعاتی حذف نشد.'
                                )
                              }
                              className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[10px] font-bold text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                            >
                              رایگان
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          disabled={sendingSubId === sub.id}
                          onClick={() => handleSendSubReminder(sub)}
                          className="rounded-md border border-amber-300 bg-amber-50/70 px-2 py-1 text-[10px] font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                        >
                          یادآور
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Subscription Payments */}
      {recentSubTransactions.length > 0 && (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--line)]">
            <h3 className="text-sm font-extrabold text-[var(--ink)]">پرداخت‌های اخیر اشتراک‌ها</h3>
          </div>
          <div className="divide-y divide-[var(--line)] text-xs tabular-nums">
            {recentSubTransactions.map((tx) => (
              <div key={tx.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[var(--ink)] truncate">{tx.title}</div>
                  {tx.note && <div className="text-[11px] text-[var(--mut)] mt-0.5 truncate">{tx.note}</div>}
                </div>
                <div className="text-end shrink-0">
                  <div className="font-extrabold text-emerald-700 dark:text-emerald-400">+{formatToman(tx.amount)}</div>
                  <div className="text-[10px] text-[var(--mut)]">{getJalaaliDateFull(tx.createdAt)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 5. PLATFORM FINANCE & COMMISSIONS HUB ==================== */
export function StudioFinancePanel({
  data,
  onSuccess,
  onError,
  onRefresh,
}: { data: AdminOverviewPayload } & PanelCallbacks) {
  const [commissionPct, setCommissionPct] = useState(data.settings.platformCommissionPct);
  const [taxPct, setTaxPct] = useState(data.settings.taxPct);
  const [filterKind, setFilterKind] = useState<'all' | 'income' | 'outflow'>('all');

  const [kind, setKind] = useState<PlatformTxKind>('income');
  const [category, setCategory] = useState('اشتراک سرویس‌دهنده');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PlatformTransaction['method']>('gateway');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCommissionPct(data.settings.platformCommissionPct);
    setTaxPct(data.settings.taxPct);
  }, [data.settings.platformCommissionPct, data.settings.taxPct]);

  const handleSaveRates = async () => {
    try {
      await apiFetch('/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ platformCommissionPct: commissionPct, taxPct }),
      });
      onSuccess('نرخ کمیسیون و مالیات پلتفرم ذخیره شد.');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ذخیره نرخ‌ها');
    }
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/admin/finance/transactions', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          category,
          title,
          amount: Number(amount),
          method,
          date: getTehranTodayYmd(),
          note,
        }),
      });
      setTitle('');
      setAmount('');
      setNote('');
      onSuccess('تراکنش مالی جدید ثبت شد.');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ثبت تراکنش');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTx = async (id: string) => {
    try {
      await apiFetch(`/admin/finance/transactions/${id}`, { method: 'DELETE' });
      onSuccess('تراکنش حذف شد.');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در حذف تراکنش');
    }
  };

  const filtered = useMemo(() => {
    return data.platformTransactions.filter((t) => {
      if (filterKind === 'income') return t.kind === 'income';
      if (filterKind === 'outflow') return t.kind !== 'income';
      return true;
    });
  }, [data.platformTransactions, filterKind]);

  const breakdown = useMemo(() => {
    const map = new Map<string, { label: string; amount: number; isIncome: boolean }>();
    for (const tx of data.platformTransactions) {
      const key = `${tx.kind === 'income' ? '+' : '-'}:${tx.category}`;
      const prev = map.get(key) || { label: tx.category, amount: 0, isIncome: tx.kind === 'income' };
      prev.amount += tx.amount;
      map.set(key, prev);
    }
    const list = Array.from(map.values()).sort((a, b) => b.amount - a.amount);
    const max = Math.max(1, ...list.map((i) => i.amount));
    return { list, max };
  }, [data.platformTransactions]);

  const kindLabel: Record<PlatformTxKind, string> = {
    income: 'درآمد',
    expense: 'هزینه',
    payout: 'تسویه با مرکز',
    refund: 'بازگشت وجه',
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      'arasteh-finance-ledger.csv',
      ['تاریخ', 'نوع', 'دسته‌بندی', 'شرح', 'مبلغ (تومان)', 'توضیح'],
      filtered.map((t) => [getJalaaliNumericDate(t.date), kindLabel[t.kind], t.category, t.title, t.amount, t.note || ''])
    );
  };

  const estimatedCommission = Math.round((data.kpis.totalBookingGmv * commissionPct) / 100);

  return (
    <div className="space-y-6">
      {/* 4-column financial KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'کل درآمد پلتفرم', val: formatToman(data.kpis.platformIncome), tone: 'text-emerald-700 dark:text-emerald-400' },
          { label: 'هزینه‌ها و تسویه‌ها', val: formatToman(data.kpis.platformOutflow), tone: 'text-red-700 dark:text-red-400' },
          { label: 'مانده خالص صندوق', val: formatToman(data.kpis.platformNet), tone: 'text-[var(--ink)]' },
          { label: 'گردش رزروهای کل سایت', val: formatToman(data.kpis.totalBookingGmv), tone: 'text-[var(--studio-ink)]' },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-4">
            <div className="text-xs text-[var(--mut)]">{k.label}</div>
            <div className={`mt-1.5 text-base sm:text-lg font-extrabold tabular-nums ${k.tone}`}>{k.val}</div>
          </div>
        ))}
      </div>

      {/* Commission & Tax bar */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-extrabold text-[var(--ink)]">تنظیم کمیسیون و مالیات</h3>
          <p className="text-xs text-[var(--mut)] tabular-nums">
            سهم کمیسیون برآوردی از رزروهای فعلی سایت ({toPersianDigits(commissionPct)}٪): <strong className="text-[var(--ink)]">{formatToman(estimatedCommission)}</strong>
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">کمیسیون رزرو (٪)</label>
            <input
              type="number"
              min={0}
              max={50}
              step={0.5}
              value={commissionPct}
              onChange={(e) => setCommissionPct(Number(e.target.value))}
              className="w-24 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">مالیات بر ارزش افزوده (٪)</label>
            <input
              type="number"
              min={0}
              max={30}
              value={taxPct}
              onChange={(e) => setTaxPct(Number(e.target.value))}
              className="w-24 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveRates}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 text-xs font-bold text-white whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" />
            ذخیره نرخ‌ها
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* New Transaction Form */}
        <form onSubmit={handleAddTx} className="lg:col-span-4 rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[var(--ink)]">ثبت تراکنش جدید</h3>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={kind}
              onChange={(e) => {
                const next = e.target.value as PlatformTxKind;
                setKind(next);
                setCategory(next === 'income' ? 'اشتراک سرویس‌دهنده' : next === 'payout' ? 'تسویه با کلینیک' : 'زیرساخت و پیامک');
              }}
              className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs"
            >
              <option value="income">درآمد</option>
              <option value="expense">هزینه</option>
              <option value="payout">تسویه با مرکز</option>
              <option value="refund">بازگشت وجه</option>
            </select>
            <select value={method} onChange={(e) => setMethod(e.target.value as PlatformTransaction['method'])} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs">
              <option value="gateway">درگاه بانکی</option>
              <option value="card_transfer">کارت به کارت / پایا</option>
              <option value="pos">کارت‌خوان</option>
              <option value="cash">نقدی</option>
            </select>
          </div>
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="دسته‌بندی (مثلاً: تبلیغات)"
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
          />
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="شرح تراکنش..."
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
          />
          <input
            type="number"
            required
            min={1000}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="مبلغ به تومان"
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="یادداشت (اختیاری)"
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[var(--primary)] text-xs font-bold text-white disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {saving ? 'در حال ثبت...' : 'ثبت در دفتر مالی'}
          </button>
        </form>

        {/* Breakdown + Ledger */}
        <div className="lg:col-span-8 space-y-6">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--ink)]">تفکیک درآمد و هزینه بر اساس دسته</h3>
            {breakdown.list.map((item) => (
              <div key={`${item.isIncome}-${item.label}`} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--ink)]">{item.label}</span>
                  <span className={`font-bold tabular-nums ${item.isIncome ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                    {item.isIncome ? '+' : '−'} {formatToman(item.amount)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--surface)] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${item.isIncome ? 'bg-emerald-600' : 'bg-red-500'}`}
                    style={{ width: `${Math.max(4, Math.round((item.amount / breakdown.max) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-lg bg-[var(--surface)] p-1 text-xs font-semibold">
                {[
                  { id: 'all', l: 'همه' },
                  { id: 'income', l: 'درآمدها' },
                  { id: 'outflow', l: 'هزینه و تسویه' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterKind(f.id as typeof filterKind)}
                    className={`rounded-md px-3 py-1 ${filterKind === f.id ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'}`}
                  >
                    {f.l}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold text-[var(--ink)] hover:border-[var(--primary)]"
              >
                <Download className="h-3.5 w-3.5" />
                خروجی اکسل (CSV)
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="bg-[var(--surface)] text-[var(--mut)]">
                  <tr>
                    <th className="px-4 py-2.5 text-start">شرح</th>
                    <th className="px-4 py-2.5 text-start">دسته</th>
                    <th className="px-4 py-2.5 text-start">تاریخ</th>
                    <th className="px-4 py-2.5 text-end">مبلغ</th>
                    <th className="px-3 py-2.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[var(--mut)]">تراکنشی در این فیلتر ثبت نشده است.</td>
                    </tr>
                  ) : (
                    filtered.map((tx) => (
                      <tr key={tx.id} className="hover:bg-[var(--surface)]/50">
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-[var(--ink)]">{tx.title}</div>
                          {tx.note && <div className="text-[11px] text-[var(--mut)]">{tx.note}</div>}
                        </td>
                        <td className="px-4 py-2.5 text-[var(--mut)] whitespace-nowrap">{tx.category}</td>
                        <td className="px-4 py-2.5 text-[var(--mut)] tabular-nums whitespace-nowrap">{getJalaaliNumericDate(tx.date)}</td>
                        <td className={`px-4 py-2.5 text-end font-bold tabular-nums whitespace-nowrap ${tx.kind === 'income' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                          {tx.kind === 'income' ? '+' : '−'} {formatToman(tx.amount)}
                        </td>
                        <td className="px-3 py-2.5">
                          <button type="button" onClick={() => handleDeleteTx(tx.id)} className="text-[var(--mut)] hover:text-red-600" title="حذف">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
