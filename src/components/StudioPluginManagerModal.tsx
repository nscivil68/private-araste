import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Loader2, Puzzle, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { mergeStudioPlugins } from '../lib/studioPluginCatalog';
import type { StudioPlugin } from '../shared/types';

interface StudioPluginManagerModalProps {
  open: boolean;
  onClose: () => void;
  initialPlugins?: StudioPlugin[];
  onChanged?: () => void;
}

export function StudioPluginManagerModal({ open, onClose, initialPlugins, onChanged }: StudioPluginManagerModalProps) {
  const [plugins, setPlugins] = useState<StudioPlugin[]>(() => mergeStudioPlugins(initialPlugins));
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError('');
    apiFetch<{ plugins: StudioPlugin[] }>('/admin/studio/plugins')
      .then((res) => setPlugins(mergeStudioPlugins(res.plugins)))
      .catch((err) => setError(err instanceof Error ? err.message : 'دریافت افزونه‌ها انجام نشد.'))
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  const toggle = async (plugin: StudioPlugin) => {
    setBusyId(plugin.id);
    setError('');
    try {
      const res = await apiFetch<{ plugin: StudioPlugin }>(`/admin/studio/plugins/${encodeURIComponent(plugin.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: plugin.status !== 'active' }),
      });
      setPlugins((current) => current.map((item) => (item.id === plugin.id ? res.plugin : item)));
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تغییر وضعیت افزونه انجام نشد.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-labelledby="studio-plugin-title">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--studio-soft)] text-[var(--studio-ink)]"><Puzzle className="h-5 w-5" /></span>
            <div><h2 id="studio-plugin-title" className="text-base font-extrabold">افزونه‌های صفحه‌ساز</h2><p className="mt-0.5 text-xs text-[var(--mut)]">ویجت‌ها را بدون نوشتن کد به صفحه‌ساز اضافه یا غیرفعال کنید.</p></div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-[var(--mut)] hover:bg-[var(--surface)]" aria-label="بستن"><X className="h-4 w-4" /></button>
        </div>
        <div className="max-h-[calc(90vh-76px)] overflow-y-auto p-5">
          {loading ? <div className="flex items-center justify-center gap-2 py-12 text-sm text-[var(--mut)]"><Loader2 className="h-4 w-4 animate-spin" /> در حال بارگذاری افزونه‌ها…</div> : (
            <div className="grid gap-3 md:grid-cols-2">
              {plugins.map((plugin) => {
                const active = plugin.status === 'active';
                return <article key={plugin.id} className={`rounded-2xl border p-4 transition-colors ${active ? 'border-[var(--primary)]/40 bg-[var(--primary)]/[0.04]' : 'border-[var(--line)] bg-[var(--bg)]'}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><div className="flex items-center gap-2"><h3 className="truncate text-sm font-extrabold">{plugin.name}</h3>{active && <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--primary)]" />}</div><p className="mt-1 text-xs leading-6 text-[var(--mut)]">{plugin.description}</p></div>
                    <button type="button" disabled={busyId === plugin.id} onClick={() => toggle(plugin)} className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-2 text-[11px] font-bold ${active ? 'bg-[var(--primary)] text-white' : 'border border-[var(--line)] text-[var(--ink)] hover:border-[var(--primary)]'}`}>{busyId === plugin.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : active ? 'فعال' : 'فعال‌سازی'}</button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">{plugin.widgetTypes.length ? plugin.widgetTypes.map((type) => <span key={type} className="rounded-md bg-[var(--surface)] px-2 py-1 text-[10px] text-[var(--mut)]">{type.replace('Custom', '').replace('Block', '')}</span>) : <span className="text-[10px] text-[var(--mut)]">قابلیت‌های محتوای پویا و قالب‌ساز</span>}</div>
                  <div className="mt-3 flex items-center gap-2 text-[10px] text-[var(--mut)]"><Download className="h-3 w-3" /> نسخه {plugin.version} · {plugin.author}</div>
                </article>;
              })}
            </div>
          )}
          {error && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
          <p className="mt-5 text-[11px] leading-6 text-[var(--mut)]">افزونه‌های داخلی از رجیستری امن آراسته می‌آیند. نصب کد اجرایی دلخواه، دسترسی به secretها و اجرای HTML/JavaScript خام مجاز نیست.</p>
        </div>
      </div>
    </div>
  );
}
