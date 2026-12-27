import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Award,
  Briefcase,
  Building2,
  Check,
  Clipboard,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  History,
  Home,
  Inbox,
  LayoutTemplate,
  MapPin,
  Paintbrush,
  PanelBottom,
  PanelTop,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShoppingBag,
  Trash2,
  Upload,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { CUSTOM_WIDGET_CATALOG } from '../lib/studioHelpers';
import {
  AUDIENCE_CONDITION_LABELS,
  POPUP_PAGE_OPTIONS,
  STUDIO_SYSTEM_TEMPLATES,
} from '../lib/studioProCatalog';
import { getJalaaliDateFull, toPersianDigits } from '../shared/fa';
import type {
  CmsBlock,
  CmsBlockType,
  CmsCustomPage,
  StudioAudienceCondition,
  StudioConfig,
  StudioFormSubmission,
  StudioPopup,
  StudioPopupFrequency,
  StudioPopupPosition,
  StudioPopupSize,
  StudioPopupTargetPage,
  StudioPopupTrigger,
  StudioSystemTemplateKey,
} from '../shared/types';

/* ==================== THEME BUILDER HUB MODAL ==================== */

const TEMPLATE_ICONS: Record<string, typeof Home> = {
  Building2,
  UserCheck,
  MapPin,
  ShoppingBag,
  User,
  Briefcase,
  Award,
  PanelTop,
  PanelBottom,
};

export function ThemeBuilderHubModal({
  open,
  onClose,
  studio,
  customPages,
  homeBlockCount,
  activeTarget,
  onSelectTarget,
  onResetSystemTemplate,
  onCreatePage,
  onCreatePopup,
  onDeletePopup,
}: {
  open: boolean;
  onClose: () => void;
  studio: StudioConfig;
  customPages: CmsCustomPage[];
  homeBlockCount: number;
  activeTarget: string;
  onSelectTarget: (target: string) => void;
  onResetSystemTemplate: (key: StudioSystemTemplateKey) => void;
  onCreatePage: () => void;
  onCreatePopup: () => void;
  onDeletePopup: (id: string) => void;
}) {
  if (!open) return null;
  const sysMap = studio.systemTemplates || {};
  const popups = studio.popups || [];
  const globals = (studio.templates || []).filter((t) => t.isGlobal);

  const groups: { id: 'parts' | 'customer' | 'dynamic' | 'partner'; label: string }[] = [
    { id: 'dynamic', label: 'قالب‌های پویا (صفحات کلینیک و متخصص)' },
    { id: 'customer', label: 'صفحات مشتری و فروشگاه' },
    { id: 'partner', label: 'پنل سرویس‌دهنده و پورتال متخصص' },
    { id: 'parts', label: 'بخش‌های سراسری سایت (هدر و فوتر)' },
  ];

  const pick = (t: string) => {
    onSelectTarget(t);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-2xl border border-[var(--line)] bg-[var(--card)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <LayoutTemplate className="h-5 w-5 text-[var(--studio-ink)]" />
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[var(--ink)]">مرکز طراحی تمام صفحات (Theme Builder)</h2>
              <p className="text-[11px] text-[var(--mut)]">هر صفحه، قالب پویا، فوتر یا پاپ‌آپ را برای ویرایش کامل انتخاب کنید</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => { onClose(); onCreatePopup(); }} className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-bold hover:border-[var(--primary)] whitespace-nowrap">
              <Plus className="h-3.5 w-3.5" /> پاپ‌آپ جدید
            </button>
            <button type="button" onClick={() => { onClose(); onCreatePage(); }} className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-bold text-white whitespace-nowrap">
              <Plus className="h-3.5 w-3.5" /> صفحه جدید
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--surface)]"><X className="h-4 w-4" /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Home Card */}
          <div className="space-y-2">
            <h3 className="text-xs font-extrabold text-[var(--mut)]">صفحه نخست اپلیکیشن</h3>
            <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${activeTarget === 'home' ? 'border-[var(--primary)] bg-[var(--studio-soft)]/50' : 'border-[var(--line)] bg-[var(--bg-soft)]'}`}>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary)] text-white"><Home className="h-5 w-5" /></div>
                <div>
                  <div className="text-xs sm:text-sm font-extrabold text-[var(--ink)]">صفحه اصلی (خانه)</div>
                  <div className="text-[11px] text-[var(--mut)]">{toPersianDigits(homeBlockCount)} بخش فعال در ساختار صفحه</div>
                </div>
              </div>
              <button type="button" onClick={() => pick('home')} className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 py-2 text-xs font-bold text-white">
                <Paintbrush className="h-3.5 w-3.5" /> طراحی صفحه
              </button>
            </div>
          </div>

          {/* System Template Groups */}
          {groups.map((g) => {
            const list = STUDIO_SYSTEM_TEMPLATES.filter((t) => t.group === g.id);
            return (
              <div key={g.id} className="space-y-2.5">
                <h3 className="text-xs font-extrabold text-[var(--mut)]">{g.label}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {list.map((meta) => {
                    const saved = sysMap[meta.key];
                    const isCustom = Boolean(saved && saved.enabled);
                    const targetKey = `tpl:${meta.key}`;
                    const Icon = TEMPLATE_ICONS[meta.icon] || LayoutTemplate;
                    return (
                      <div key={meta.key} className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 ${activeTarget === targetKey ? 'border-[var(--primary)] bg-[var(--studio-soft)]/40' : 'border-[var(--line)] bg-[var(--bg-soft)]'}`}>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--card)] border border-[var(--line)] text-[var(--studio-ink)]">
                              <Icon className="h-4 w-4" />
                            </div>
                            <span className={`text-[10px] font-bold ${isCustom ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--mut)]'}`}>
                              {isCustom ? `سفارشی (${toPersianDigits(saved!.blocks.length)} بخش)` : 'چیدمان پیش‌فرض'}
                            </span>
                          </div>
                          <div className="text-xs font-extrabold text-[var(--ink)]">{meta.title}</div>
                          <p className="text-[11px] leading-relaxed text-[var(--mut)] line-clamp-2">{meta.description}</p>
                        </div>
                        <div className="flex items-center gap-1.5 pt-1">
                          <button type="button" onClick={() => pick(targetKey)} className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--card)] border border-[var(--line)] py-1.5 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--primary)]">
                            <Paintbrush className="h-3 w-3" /> طراحی
                          </button>
                          {saved && (
                            <button type="button" title="بازگشت به پیش‌فرض" onClick={() => onResetSystemTemplate(meta.key)} className="p-1.5 rounded-lg border border-[var(--line)] text-[var(--mut)] hover:text-rose-500">
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Popups */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-extrabold text-[var(--mut)]">پاپ‌آپ‌ها و پنجره‌های کمپین ({toPersianDigits(popups.length)})</h3>
            {popups.length === 0 ? (
              <p className="text-xs text-[var(--mut)] rounded-xl border border-dashed border-[var(--line)] p-4 text-center">
                هنوز پاپ‌آپی نساخته‌اید. روی «پاپ‌آپ جدید» بزنید تا با همین صفحه‌ساز بصری پاپ‌آپ طراحی کنید.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {popups.map((p) => (
                  <div key={p.id} className="flex flex-col justify-between gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-3.5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[var(--ink)] truncate">{p.name}</span>
                        <span className={`text-[10px] font-bold ${p.enabled ? 'text-emerald-600' : 'text-[var(--mut)]'}`}>{p.enabled ? 'فعال' : 'غیرفعال'}</span>
                      </div>
                      <div className="mt-1 text-[11px] text-[var(--mut)]">
                        محرک: {p.trigger === 'click' ? 'کلیک روی دکمه' : p.trigger === 'scroll' ? `اسکرول ${toPersianDigits(p.scrollPct)}٪` : `پس از ${toPersianDigits(p.delaySec)} ثانیه`}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => pick(`popup:${p.id}`)} className="flex-1 rounded-lg bg-[var(--card)] border border-[var(--line)] py-1.5 text-[11px] font-bold hover:border-[var(--primary)]">طراحی</button>
                      <button type="button" onClick={() => onDeletePopup(p.id)} className="p-1.5 rounded-lg border border-[var(--line)] text-rose-500"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Custom Pages */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-extrabold text-[var(--mut)]">صفحات اختصاصی ({toPersianDigits(customPages.length)})</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {customPages.map((pg) => (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => pick(pg.id)}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-start hover:border-[var(--primary)] ${activeTarget === pg.id ? 'border-[var(--primary)] bg-[var(--studio-soft)]/40' : 'border-[var(--line)] bg-[var(--bg-soft)]'}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 text-[var(--studio-ink)] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--ink)] truncate">{pg.title}</div>
                      <div className="text-[10px] text-[var(--mut)] truncate" dir="ltr">/{pg.slug}</div>
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold shrink-0 ${pg.published ? 'text-emerald-600' : 'text-[var(--mut)]'}`}>{pg.published ? 'منتشر' : 'پیش‌نویس'}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Global Widgets */}
          {globals.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold text-[var(--mut)]">ویجت‌های سراسری متصل ({toPersianDigits(globals.length)})</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {globals.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => pick(`global:${g.id}`)}
                    className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-50/50 dark:bg-amber-950/20 p-3 text-start hover:border-amber-500"
                  >
                    <Globe className="h-4 w-4 text-amber-600 shrink-0" />
                    <div className="text-xs font-bold text-[var(--ink)] truncate">{g.name}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ==================== POPUP SETTINGS MODAL ==================== */

export function PopupSettingsModal({
  open,
  popup,
  onClose,
  onSaved,
  onError,
}: {
  open: boolean;
  popup: StudioPopup | null;
  onClose: () => void;
  onSaved: (saved: StudioPopup, isNew: boolean) => void;
  onError: (msg: string) => void;
}) {
  const [name, setName] = useState(popup?.name || 'پیشنهاد ویژه فصل');
  const [enabled, setEnabled] = useState(popup ? popup.enabled : true);
  const [trigger, setTrigger] = useState<StudioPopupTrigger>(popup?.trigger || 'delay');
  const [delaySec, setDelaySec] = useState(popup?.delaySec ?? 15);
  const [scrollPct, setScrollPct] = useState(popup?.scrollPct ?? 45);
  const [pages, setPages] = useState<StudioPopupTargetPage[]>(popup?.pages || ['home']);
  const [audience, setAudience] = useState<StudioAudienceCondition>(popup?.audience || 'all');
  const [frequency, setFrequency] = useState<StudioPopupFrequency>(popup?.frequency || 'once_session');
  const [position, setPosition] = useState<StudioPopupPosition>(popup?.position || 'center');
  const [size, setSize] = useState<StudioPopupSize>(popup?.size || 'md');
  const [overlayOpacity, setOverlayOpacity] = useState(popup?.overlayOpacity ?? 55);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(popup?.name || 'پیشنهاد ویژه فصل');
    setEnabled(popup ? popup.enabled : true);
    setTrigger(popup?.trigger || 'delay');
    setDelaySec(popup?.delaySec ?? 15);
    setScrollPct(popup?.scrollPct ?? 45);
    setPages(popup?.pages || ['home']);
    setAudience(popup?.audience || 'all');
    setFrequency(popup?.frequency || 'once_session');
    setPosition(popup?.position || 'center');
    setSize(popup?.size || 'md');
    setOverlayOpacity(popup?.overlayOpacity ?? 55);
  }, [open, popup]);

  if (!open) return null;

  const togglePage = (p: StudioPopupTargetPage) => {
    setPages((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const submit = async () => {
    setSaving(true);
    try {
      const payload = {
        name,
        enabled,
        trigger,
        delaySec: Math.max(10, delaySec),
        scrollPct,
        pages: pages.length > 0 ? pages : ['home'],
        audience,
        frequency,
        position,
        size,
        overlayOpacity,
      };
      if (popup) {
        const res = await apiFetch<{ popup: StudioPopup }>(`/admin/studio/popups/${popup.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onSaved(res.popup, false);
      } else {
        const res = await apiFetch<{ popup: StudioPopup }>('/admin/studio/popups', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onSaved(res.popup, true);
      }
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ذخیره پاپ‌آپ');
    } finally {
      setSaving(false);
    }
  };

  const cls = 'w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs text-[var(--ink)]';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold">{popup ? 'تنظیمات پاپ‌آپ' : 'ساخت پاپ‌آپ جدید'}</h3>
          <button type="button" onClick={onClose}><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-[11px] font-semibold text-[var(--mut)] block mb-1">نام پاپ‌آپ</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className={cls} />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            پاپ‌آپ فعال و آماده نمایش باشد
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-semibold text-[var(--mut)] block mb-1">نحوه باز شدن</label>
              <select value={trigger} onChange={(e) => setTrigger(e.target.value as StudioPopupTrigger)} className={cls}>
                <option value="delay">تأخیر زمانی (حداقل ۱۰ ثانیه)</option>
                <option value="scroll">درصد اسکرول صفحه</option>
                <option value="click">فقط با کلیک دکمه</option>
              </select>
            </div>
            {trigger === 'delay' && (
              <div>
                <label className="text-[11px] font-semibold text-[var(--mut)] block mb-1">تأخیر (ثانیه)</label>
                <input type="number" min={10} max={120} value={delaySec} onChange={(e) => setDelaySec(Number(e.target.value))} className={cls} />
              </div>
            )}
            {trigger === 'scroll' && (
              <div>
                <label className="text-[11px] font-semibold text-[var(--mut)] block mb-1">درصد اسکرول</label>
                <input type="number" min={10} max={95} value={scrollPct} onChange={(e) => setScrollPct(Number(e.target.value))} className={cls} />
              </div>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-[var(--mut)] block mb-1">موقعیت</label>
              <select value={position} onChange={(e) => setPosition(e.target.value as StudioPopupPosition)} className={cls}>
                <option value="center">مرکز صفحه</option>
                <option value="bottom-sheet">شیت پایین</option>
                <option value="slide-end">کشویی کنار</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[var(--mut)] block mb-1">اندازه</label>
              <select value={size} onChange={(e) => setSize(e.target.value as StudioPopupSize)} className={cls}>
                <option value="sm">کوچک</option>
                <option value="md">متوسط</option>
                <option value="lg">بزرگ</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[var(--mut)] block mb-1">تکرار نمایش</label>
              <select value={frequency} onChange={(e) => setFrequency(e.target.value as StudioPopupFrequency)} className={cls}>
                <option value="once_session">یک‌بار در نشست</option>
                <option value="once_day">یک‌بار در روز</option>
                <option value="always">هر بار</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-semibold text-[var(--mut)] block mb-1">مخاطب هدف</label>
              <select value={audience} onChange={(e) => setAudience(e.target.value as StudioAudienceCondition)} className={cls}>
                {AUDIENCE_CONDITION_LABELS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[var(--mut)] block mb-1">تیرگی پس‌زمینه ({overlayOpacity}٪)</label>
              <input type="range" min={0} max={85} value={overlayOpacity} onChange={(e) => setOverlayOpacity(Number(e.target.value))} className="w-full mt-2" />
            </div>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-[var(--mut)] block mb-1.5">نمایش در کدام صفحات؟</label>
            <div className="flex flex-wrap gap-1.5">
              {POPUP_PAGE_OPTIONS.map((po) => {
                const active = pages.includes(po.value);
                return (
                  <button
                    key={po.value}
                    type="button"
                    onClick={() => togglePage(po.value)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${active ? 'border-[var(--primary)] bg-[var(--studio-soft)] text-[var(--studio-ink)]' : 'border-[var(--line)] text-[var(--mut)]'}`}
                  >
                    {po.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-[var(--line)] px-4 py-2 text-xs font-bold">انصراف</button>
          <button type="button" disabled={saving} onClick={submit} className="rounded-lg bg-[var(--primary)] px-5 py-2 text-xs font-bold text-white">
            {saving ? 'در حال ذخیره...' : popup ? 'ذخیره تنظیمات' : 'ساخت و شروع طراحی'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== COMMAND FINDER (CTRL+K) ==================== */

export function CommandFinderModal({
  open,
  onClose,
  studio,
  customPages,
  onSelectTarget,
  onAddWidget,
  onOpenTool,
}: {
  open: boolean;
  onClose: () => void;
  studio: StudioConfig;
  customPages: CmsCustomPage[];
  onSelectTarget: (target: string) => void;
  onAddWidget: (type: CmsBlockType) => void;
  onOpenTool: (tool: 'hub' | 'revisions' | 'submissions' | 'json' | 'site' | 'new_popup' | 'new_page') => void;
}) {
  const [q, setQ] = useState('');
  useEffect(() => {
    if (open) setQ('');
  }, [open]);

  const entries = useMemo(() => {
    const list: { id: string; label: string; group: string; run: () => void }[] = [
      { id: 'home', label: 'صفحه اصلی (خانه)', group: 'صفحه', run: () => onSelectTarget('home') },
      ...STUDIO_SYSTEM_TEMPLATES.map((t) => ({ id: `tpl:${t.key}`, label: t.title, group: 'قالب سیستمی', run: () => onSelectTarget(`tpl:${t.key}`) })),
      ...customPages.map((p) => ({ id: p.id, label: p.title, group: 'صفحه اختصاصی', run: () => onSelectTarget(p.id) })),
      ...(studio.popups || []).map((p) => ({ id: `popup:${p.id}`, label: p.name, group: 'پاپ‌آپ', run: () => onSelectTarget(`popup:${p.id}`) })),
      ...(studio.templates || []).filter((t) => t.isGlobal).map((g) => ({ id: `global:${g.id}`, label: g.name, group: 'ویجت سراسری', run: () => onSelectTarget(`global:${g.id}`) })),
      ...CUSTOM_WIDGET_CATALOG.map((w) => ({ id: `w:${w.type}`, label: `افزودن ویجت: ${w.label}`, group: 'المان', run: () => onAddWidget(w.type) })),
      { id: 't-hub', label: 'باز کردن مرکز تمام صفحات (Theme Builder)', group: 'ابزار', run: () => onOpenTool('hub') },
      { id: 't-rev', label: 'مشاهده تاریخچه نسخه‌ها و بازیابی', group: 'ابزار', run: () => onOpenTool('revisions') },
      { id: 't-sub', label: 'صندوق پیام‌های فرم‌های ارسالی', group: 'ابزار', run: () => onOpenTool('submissions') },
      { id: 't-json', label: 'خروجی / ورودی فایل JSON طراحی', group: 'ابزار', run: () => onOpenTool('json') },
      { id: 't-site', label: 'تنظیمات سایت، لوگو و سیستم طراحی', group: 'ابزار', run: () => onOpenTool('site') },
      { id: 't-npop', label: 'ساخت پاپ‌آپ جدید', group: 'ابزار', run: () => onOpenTool('new_popup') },
      { id: 't-npg', label: 'ساخت صفحه اختصاصی جدید', group: 'ابزار', run: () => onOpenTool('new_page') },
    ];
    const term = q.trim().toLowerCase();
    if (!term) return list.slice(0, 14);
    return list.filter((e) => e.label.toLowerCase().includes(term) || e.group.toLowerCase().includes(term)).slice(0, 18);
  }, [q, studio, customPages, onSelectTarget, onAddWidget, onOpenTool]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-4 pt-20" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl border border-[var(--line)] bg-[var(--card)] shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-[var(--line)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--mut)]" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجوی صفحه، قالب، پاپ‌آپ، ویجت یا ابزار..."
            className="flex-1 bg-transparent text-xs sm:text-sm text-[var(--ink)] focus:outline-none"
          />
          <kbd className="text-[10px] text-[var(--mut)] border border-[var(--line)] rounded px-1.5 py-0.5">ESC</kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-1.5">
          {entries.length === 0 ? (
            <p className="p-4 text-center text-xs text-[var(--mut)]">موردی یافت نشد.</p>
          ) : (
            entries.map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => {
                  e.run();
                  onClose();
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-start text-xs hover:bg-[var(--surface)]"
              >
                <span className="font-semibold text-[var(--ink)] truncate">{e.label}</span>
                <span className="text-[10px] text-[var(--mut)] shrink-0">{e.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ==================== REVISION HISTORY MODAL ==================== */

interface RevisionRow {
  id: string;
  targetKey: string;
  label: string;
  blockCount: number;
  createdAt: string;
}

export function RevisionHistoryModal({
  open,
  targetKey,
  onClose,
  onRestored,
  onError,
}: {
  open: boolean;
  targetKey: string;
  onClose: () => void;
  onRestored: (blocks: CmsBlock[]) => void;
  onError: (msg: string) => void;
}) {
  const [rows, setRows] = useState<RevisionRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    apiFetch<{ revisions: RevisionRow[] }>(`/admin/studio/revisions?target=${encodeURIComponent(targetKey)}`)
      .then((res) => setRows(res.revisions || []))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, [open, targetKey]);

  if (!open) return null;

  const restore = async (id: string) => {
    try {
      const res = await apiFetch<{ blocks: CmsBlock[] }>(`/admin/studio/revisions/${id}/restore`, { method: 'POST' });
      onRestored(res.blocks);
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در بازیابی نسخه');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="w-full max-w-md max-h-[80vh] flex flex-col rounded-2xl border border-[var(--line)] bg-[var(--card)] shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-extrabold"><History className="h-4 w-4 text-[var(--studio-ink)]" /> تاریخچه نسخه‌ها</div>
          <button type="button" onClick={onClose}><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {loading ? (
            <p className="p-4 text-center text-xs text-[var(--mut)]">در حال بارگذاری...</p>
          ) : rows.length === 0 ? (
            <p className="p-6 text-center text-xs text-[var(--mut)]">هنوز نسخه قبلی برای این صفحه ذخیره نشده است. با هر بار انتشار، یک نسخه خودکار ثبت می‌شود.</p>
          ) : (
            rows.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--ink)] truncate">{r.label}</div>
                  <div className="text-[10px] text-[var(--mut)] mt-0.5 tabular-nums">
                    {getJalaaliDateFull(r.createdAt)} · {toPersianDigits(r.blockCount)} بخش
                  </div>
                </div>
                <button type="button" onClick={() => restore(r.id)} className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary)] px-2.5 py-1.5 text-[11px] font-bold text-white shrink-0">
                  <RotateCcw className="h-3 w-3" /> بازیابی
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ==================== JSON EXPORT / IMPORT MODAL ==================== */

export function JsonExportImportModal({
  open,
  targetKey,
  targetTitle,
  blocks,
  homeBlocks,
  studio,
  onClose,
  onImported,
  onError,
}: {
  open: boolean;
  targetKey: string;
  targetTitle: string;
  blocks: CmsBlock[];
  homeBlocks: CmsBlock[];
  studio: StudioConfig;
  onClose: () => void;
  onImported: (msg: string, blocks?: CmsBlock[]) => void;
  onError: (msg: string) => void;
}) {
  const [rawJson, setRawJson] = useState('');
  const [importing, setImporting] = useState(false);

  if (!open) return null;

  const downloadFile = (filename: string, obj: unknown) => {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async () => {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      onError('متن JSON معتبر نیست. لطفاً فایل خروجی استاندارد وارد کنید.');
      return;
    }
    setImporting(true);
    try {
      if (parsed.type === 'arasteh-studio-kit' && parsed.kit) {
        await apiFetch('/admin/studio/import', { method: 'POST', body: JSON.stringify({ mode: 'kit', kit: parsed.kit }) });
        onImported('بسته کامل طراحی (Kit) با موفقیت درون‌ریزی و اعتبارسنجی شد.');
        onClose();
      } else if (Array.isArray(parsed.blocks)) {
        const res = await apiFetch<{ blocks: CmsBlock[] }>('/admin/studio/import', {
          method: 'POST',
          body: JSON.stringify({ mode: 'target', targetKey, blocks: parsed.blocks }),
        });
        onImported('طراحی صفحه با موفقیت درون‌ریزی شد.', res.blocks);
        onClose();
      } else {
        onError('ساختار فایل باید شامل آرایه blocks یا بسته کیت باشد.');
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در درون‌ریزی');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold">خروجی و ورودی JSON (المنتور کیت)</h3>
          <button type="button" onClick={onClose}><X className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => downloadFile(`arasteh-${targetKey.replace(/[^a-z0-9_-]/gi, '-')}.json`, { type: 'arasteh-page', targetKey, title: targetTitle, blocks })}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] py-2.5 text-xs font-bold hover:border-[var(--primary)]"
          >
            <Download className="h-4 w-4" /> خروجی همین صفحه
          </button>
          <button
            type="button"
            onClick={() => downloadFile('arasteh-full-kit.json', { type: 'arasteh-studio-kit', kit: { homeBlocks, systemTemplates: studio.systemTemplates || {}, designSystem: studio.designSystem || {} } })}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] py-2.5 text-xs font-bold hover:border-[var(--primary)]"
          >
            <Download className="h-4 w-4" /> خروجی کل کیت سایت
          </button>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-bold block">درون‌ریزی (چسباندن محتوای JSON)</label>
          <textarea
            rows={6}
            dir="ltr"
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            placeholder='{"type":"arasteh-page","blocks":[...]}'
            className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 font-mono text-[11px] focus:border-[var(--primary)] focus:outline-none"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-[var(--line)] px-4 py-2 text-xs font-bold">بستن</button>
          <button type="button" disabled={importing || !rawJson.trim()} onClick={handleImport} className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
            <Upload className="h-3.5 w-3.5" /> {importing ? 'در حال اعمال...' : 'درون‌ریزی ایمن'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== FORM SUBMISSIONS INBOX ==================== */

function csvSafeCell(raw: string): string {
  const s = String(raw ?? '').replace(/"/g, '""');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized}"`;
}

export function FormSubmissionsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [list, setList] = useState<StudioFormSubmission[]>([]);
  const [loading, setLoading] = useState(false);

  const load = () => {
    setLoading(true);
    apiFetch<{ submissions: StudioFormSubmission[] }>('/admin/studio/submissions')
      .then((r) => setList(r.submissions || []))
      .catch(() => setList([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (open) load();
  }, [open]);

  if (!open) return null;

  const setStatus = async (id: string, status: 'read' | 'archived') => {
    await apiFetch(`/admin/studio/submissions/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }).catch(() => {});
    setList((prev) => prev.map((x) => (x.id === id ? { ...x, status } : x)));
  };

  const del = async (id: string) => {
    await apiFetch(`/admin/studio/submissions/${id}`, { method: 'DELETE' }).catch(() => {});
    setList((prev) => prev.filter((x) => x.id !== id));
  };

  const exportCsv = () => {
    const header = ['شناسه', 'فرم', 'صفحه', 'وضعیت', 'تاریخ', 'اطلاعات'].map(csvSafeCell).join(',');
    const rows = list.map((s) =>
      [s.id, s.formTitle, s.pageKey, s.status, s.createdAt, s.fields.map((f) => `${f.label}: ${f.value}`).join(' | ')]
        .map(csvSafeCell)
        .join(',')
    );
    const blob = new Blob([`\uFEFF${[header, ...rows].join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'arasteh-form-submissions.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl border border-[var(--line)] bg-[var(--card)] shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-extrabold"><Inbox className="h-4 w-4 text-[var(--studio-ink)]" /> صندوق پیام‌های فرم‌ساز ({toPersianDigits(list.length)})</div>
          <div className="flex items-center gap-2">
            {list.length > 0 && (
              <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-[11px] font-bold hover:border-[var(--primary)]">
                <Download className="h-3.5 w-3.5" /> خروجی CSV
              </button>
            )}
            <button type="button" onClick={onClose}><X className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading ? (
            <p className="p-6 text-center text-xs text-[var(--mut)]">در حال بارگذاری...</p>
          ) : list.length === 0 ? (
            <p className="p-8 text-center text-xs text-[var(--mut)]">هنوز پیامی از طریق ویجت «فرم‌ساز پیشرفته» ارسال نشده است.</p>
          ) : (
            list.map((s) => (
              <div key={s.id} className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold text-[var(--ink)]">{s.formTitle}</span>
                    <span className="ms-2 text-[10px] text-[var(--mut)] tabular-nums">{getJalaaliDateFull(s.createdAt)}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`text-[10px] font-bold ${s.status === 'new' ? 'text-emerald-600' : 'text-[var(--mut)]'}`}>
                      {s.status === 'new' ? 'جدید' : s.status === 'read' ? 'خوانده‌شده' : 'بایگانی'}
                    </span>
                    {s.status !== 'read' && <button type="button" title="خوانده شد" onClick={() => setStatus(s.id, 'read')} className="p-1 rounded hover:bg-[var(--card)]"><Check className="h-3.5 w-3.5 text-emerald-600" /></button>}
                    {s.status !== 'archived' && <button type="button" title="بایگانی" onClick={() => setStatus(s.id, 'archived')} className="p-1 rounded hover:bg-[var(--card)]"><Archive className="h-3.5 w-3.5 text-[var(--mut)]" /></button>}
                    <button type="button" title="حذف" onClick={() => del(s.id)} className="p-1 rounded hover:bg-[var(--card)]"><Trash2 className="h-3.5 w-3.5 text-rose-500" /></button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {s.fields.map((f, i) => (
                    <div key={i} className="rounded-lg bg-[var(--card)] border border-[var(--line)] px-2.5 py-1.5">
                      <span className="text-[10px] text-[var(--mut)] block">{f.label}</span>
                      <span className="font-semibold text-[var(--ink)] break-words">{f.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ==================== RIGHT-CLICK CONTEXT MENU ==================== */

export interface CanvasContextMenuState {
  x: number;
  y: number;
  block: CmsBlock;
}

export function CanvasContextMenu({
  menu,
  hasClipboardBlock,
  hasClipboardStyle,
  isCustom,
  onClose,
  onCopyBlock,
  onPasteBlock,
  onCopyStyle,
  onPasteStyle,
  onDuplicate,
  onToggleVisible,
  onSaveTemplate,
  onSaveGlobal,
  onDelete,
}: {
  menu: CanvasContextMenuState | null;
  hasClipboardBlock: boolean;
  hasClipboardStyle: boolean;
  isCustom: boolean;
  onClose: () => void;
  onCopyBlock: () => void;
  onPasteBlock: () => void;
  onCopyStyle: () => void;
  onPasteStyle: () => void;
  onDuplicate: () => void;
  onToggleVisible: () => void;
  onSaveTemplate: () => void;
  onSaveGlobal: () => void;
  onDelete: () => void;
}) {
  if (!menu) return null;
  const left = Math.min(window.innerWidth - 220, Math.max(8, menu.x));
  const top = Math.min(window.innerHeight - 310, Math.max(8, menu.y));
  const btn = 'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface)] disabled:opacity-40';

  return (
    <div className="fixed inset-0 z-50" onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }}>
      <div
        className="fixed w-52 rounded-xl border border-[var(--line)] bg-[var(--card)] p-1.5 shadow-2xl space-y-0.5"
        style={{ left: `${left}px`, top: `${top}px` }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-2.5 py-1 text-[10px] font-bold text-[var(--mut)] border-b border-[var(--line)] truncate mb-0.5">
          {menu.block.title}
        </div>
        {isCustom && <button type="button" className={btn} onClick={() => { onCopyBlock(); onClose(); }}><Copy className="h-3.5 w-3.5" /> کپی المان</button>}
        <button type="button" disabled={!hasClipboardBlock} className={btn} onClick={() => { onPasteBlock(); onClose(); }}><Clipboard className="h-3.5 w-3.5" /> جای‌گذاری بعد از این</button>
        <button type="button" className={btn} onClick={() => { onCopyStyle(); onClose(); }}><ExternalLink className="h-3.5 w-3.5" /> کپی استایل</button>
        <button type="button" disabled={!hasClipboardStyle} className={btn} onClick={() => { onPasteStyle(); onClose(); }}><Paintbrush className="h-3.5 w-3.5" /> جای‌گذاری استایل</button>
        {isCustom && <button type="button" className={btn} onClick={() => { onDuplicate(); onClose(); }}><Copy className="h-3.5 w-3.5" /> تکثیر (Ctrl+D)</button>}
        <button type="button" className={btn} onClick={() => { onToggleVisible(); onClose(); }}>
          {menu.block.visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {menu.block.visible ? 'مخفی کردن' : 'نمایش دادن'}
        </button>
        {isCustom && (
          <>
            <div className="my-0.5 border-t border-[var(--line)]" />
            <button type="button" className={btn} onClick={() => { onSaveTemplate(); onClose(); }}><Save className="h-3.5 w-3.5" /> ذخیره به‌عنوان قالب</button>
            <button type="button" className={btn} onClick={() => { onSaveGlobal(); onClose(); }}><Globe className="h-3.5 w-3.5 text-amber-600" /> ذخیره به‌عنوان ویجت سراسری</button>
            <div className="my-0.5 border-t border-[var(--line)]" />
            <button type="button" className={`${btn} text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30`} onClick={() => { onDelete(); onClose(); }}><Trash2 className="h-3.5 w-3.5" /> حذف</button>
          </>
        )}
      </div>
    </div>
  );
}
