import { useRef, useState } from 'react';
import { Check, Image as ImageIcon, Link2, Trash2, Upload, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { isSafeMediaUrl, STUDIO_MEDIA_GALLERY, uploadStudioMediaFile } from '../lib/studioHelpers';
import { toPersianDigits } from '../shared/fa';
import type { StudioMediaAsset } from '../shared/types';

interface StudioMediaPickerProps {
  label?: string;
  value: string;
  mediaLibrary: StudioMediaAsset[];
  onChange: (url: string) => void;
  onMediaUploaded?: (asset: StudioMediaAsset) => void;
  onMediaDeleted?: (id: string) => void;
  compact?: boolean;
  placeholder?: string;
}

export function StudioMediaPicker({
  label,
  value,
  mediaLibrary,
  onChange,
  onMediaUploaded,
  onMediaDeleted,
  compact = false,
  placeholder = 'بدون تصویر',
}: StudioMediaPickerProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'uploads' | 'gallery' | 'url'>('uploads');
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState(value);
  const [draggingFile, setDraggingFile] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const safeValue = isSafeMediaUrl(value) ? value : '';

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const asset = await uploadStudioMediaFile(file);
      onMediaUploaded?.(asset);
      onChange(asset.url);
      setUrlInput(asset.url);
      setTab('uploads');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در آپلود تصویر');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleDeleteAsset = async (asset: StudioMediaAsset) => {
    setDeletingId(asset.id);
    setError(null);
    try {
      await apiFetch(`/admin/studio/media/${asset.id}`, { method: 'DELETE' });
      onMediaDeleted?.(asset.id);
      if (value === asset.url) onChange('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در حذف تصویر');
    } finally {
      setDeletingId(null);
    }
  };

  const handleApplyUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      onChange('');
      setOpen(false);
      return;
    }
    if (!isSafeMediaUrl(trimmed)) {
      setError('نشانی باید با https:// یا از تصاویر داخلی سایت باشد.');
      return;
    }
    setError(null);
    onChange(trimmed);
    setOpen(false);
  };

  const formatSize = (bytes: number) => {
    if (bytes >= 1024 * 1024) return `${toPersianDigits((bytes / (1024 * 1024)).toFixed(1))} مگابایت`;
    return `${toPersianDigits(Math.max(1, Math.round(bytes / 1024)))} کیلوبایت`;
  };

  return (
    <div className="space-y-1.5">
      {label && <label className="block text-[11px] font-semibold text-[var(--ink)]">{label}</label>}
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      <div className={`flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] ${compact ? 'p-1.5' : 'p-2'}`}>
        <button
          type="button"
          onClick={() => {
            setUrlInput(value);
            setError(null);
            setOpen(true);
          }}
          className={`relative shrink-0 overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--surface)] flex items-center justify-center ${
            compact ? 'h-10 w-10' : 'h-12 w-12'
          }`}
          title="باز کردن کتابخانه رسانه"
        >
          {safeValue ? (
            <img src={safeValue} alt={label || 'تصویر'} referrerPolicy="no-referrer" className="h-full w-full object-contain" />
          ) : (
            <ImageIcon className="h-4 w-4 text-[var(--mut)]" />
          )}
        </button>

        <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--studio-soft)] px-2.5 text-[11px] font-bold text-[var(--studio-ink)] hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{uploading ? 'آپلود...' : 'آپلود'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setUrlInput(value);
              setError(null);
              setOpen(true);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 text-[11px] font-semibold text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap"
          >
            <ImageIcon className="h-3.5 w-3.5 text-[var(--mut)]" />
            <span>گالری</span>
          </button>
          {safeValue && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label="حذف تصویر"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--mut)] hover:text-rose-600 hover:border-rose-300"
              title="حذف تصویر"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          {!safeValue && !compact && (
            <span className="text-[10px] text-[var(--mut)] truncate">{placeholder}</span>
          )}
        </div>
      </div>

      {error && !open && <p className="text-[10px] font-semibold text-rose-600">{error}</p>}

      {open && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--card)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--ink)]">کتابخانه رسانه و آپلود تصویر</h3>
                <p className="text-[11px] text-[var(--mut)] mt-0.5">فرمت‌های مجاز: PNG، JPG و WebP (حداکثر ۲ مگابایت)</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="بستن"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--mut)] hover:bg-[var(--surface)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 border-b border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-xs font-bold">
              {[
                { id: 'uploads', label: `فایل‌های من (${toPersianDigits(mediaLibrary.length)})` },
                { id: 'gallery', label: `گالری آماده (${toPersianDigits(STUDIO_MEDIA_GALLERY.length)})` },
                { id: 'url', label: 'لینک مستقیم تصویر' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id as typeof tab);
                    setError(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 whitespace-nowrap transition-colors ${
                    tab === t.id ? 'bg-[var(--card)] text-[var(--studio-ink)] shadow-sm' : 'text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {error && (
                <div className="rounded-xl bg-[var(--status-err-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--status-err-ink)]">
                  {error}
                </div>
              )}

              {tab === 'uploads' && (
                <>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDraggingFile(true);
                    }}
                    onDragLeave={() => setDraggingFile(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDraggingFile(false);
                      handleFile(e.dataTransfer.files?.[0]);
                    }}
                    onClick={() => !uploading && fileRef.current?.click()}
                    className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                      draggingFile
                        ? 'border-[var(--primary)] bg-[var(--studio-soft)]'
                        : 'border-[var(--line)] bg-[var(--bg)] hover:border-[var(--primary)]'
                    }`}
                  >
                    <Upload className="mx-auto h-6 w-6 text-[var(--studio-ink)]" />
                    <p className="mt-2 text-xs font-bold text-[var(--ink)]">
                      {uploading ? 'در حال آپلود و بررسی تصویر...' : 'تصویر را اینجا بکشید و رها کنید یا کلیک کنید'}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--mut)]">مناسب برای لوگو، کارت خدمات، بنر و پس‌زمینه کانتینر</p>
                  </div>

                  {mediaLibrary.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[var(--mut)]">هنوز تصویری آپلود نکرده‌اید.</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {mediaLibrary.map((asset) => {
                        const active = value === asset.url;
                        return (
                          <div
                            key={asset.id}
                            className={`group relative overflow-hidden rounded-xl border-2 bg-[var(--bg)] ${
                              active ? 'border-[var(--primary)]' : 'border-[var(--line)] hover:border-[var(--primary)]/60'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onChange(asset.url);
                                setOpen(false);
                              }}
                              className="block w-full text-start"
                            >
                              <div className="aspect-square bg-[var(--surface)] p-1.5 flex items-center justify-center overflow-hidden">
                                <img
                                  src={asset.url}
                                  alt={asset.label}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-contain rounded-md"
                                />
                              </div>
                              <div className="px-2 py-1.5">
                                <div className="truncate text-[11px] font-semibold text-[var(--ink)]">{asset.label}</div>
                                <div className="text-[10px] text-[var(--mut)] tabular-nums">{formatSize(asset.size)}</div>
                              </div>
                            </button>
                            {active && (
                              <span className="absolute top-1.5 end-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--primary)] text-white">
                                <Check className="h-3 w-3" />
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={deletingId === asset.id}
                              onClick={() => handleDeleteAsset(asset)}
                              aria-label="حذف فایل"
                              className="absolute top-1.5 start-1.5 flex h-6 w-6 items-center justify-center rounded-md bg-black/65 text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-rose-600 transition-opacity"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {tab === 'gallery' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {STUDIO_MEDIA_GALLERY.map((img) => {
                    const active = value === img.url;
                    return (
                      <button
                        key={img.url}
                        type="button"
                        onClick={() => {
                          onChange(img.url);
                          setOpen(false);
                        }}
                        className={`relative overflow-hidden rounded-xl border-2 bg-[var(--bg)] text-start ${
                          active ? 'border-[var(--primary)]' : 'border-[var(--line)] hover:border-[var(--primary)]/60'
                        }`}
                      >
                        <div className="aspect-[4/3] bg-[var(--surface)] overflow-hidden">
                          <img src={img.url} alt={img.label} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                        </div>
                        <div className="px-2 py-1.5 text-[11px] font-semibold text-[var(--ink)] truncate">{img.label}</div>
                        {active && (
                          <span className="absolute top-1.5 end-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--primary)] text-white">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {tab === 'url' && (
                <div className="space-y-3 py-2">
                  <label className="block text-xs font-semibold text-[var(--ink)]">نشانی اینترنتی تصویر (HTTPS)</label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Link2 className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-[var(--mut)]" />
                      <input
                        type="url"
                        dir="ltr"
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        placeholder="https://example.com/logo.png"
                        className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] ps-9 pe-3 text-xs text-[var(--ink)]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyUrl}
                      className="h-10 rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-white whitespace-nowrap"
                    >
                      اعمال لینک
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
