import { useState } from 'react';
import { MessageSquare, Search, ShoppingBag, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { StudioDynamicContext, StudioViewerContext } from '../lib/studioProCatalog';
import { formatToman } from '../shared/fa';
import type { Product, StudioPublicConfig } from '../shared/types';
import { StudioTemplateLayout } from './StudioTemplateLayout';

interface MarketplaceViewProps {
  products: Product[];
  studio?: StudioPublicConfig;
  dynamicContext?: StudioDynamicContext;
  viewer?: StudioViewerContext;
  onStudioAction?: (action: string) => void;
  onOpenProvider?: (providerId: string) => void;
  onRequireAuth: () => void;
}

export function MarketplaceView({
  products,
  studio,
  dynamicContext,
  viewer,
  onStudioAction,
  onOpenProvider,
  onRequireAuth,
}: MarketplaceViewProps) {
  const [query, setQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [message, setMessage] = useState('سلام، لطفاً درباره موجودی و روش ارسال این محصول راهنمایی بفرمایید.');
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const filtered = products.filter(
    (p) =>
      !query.trim() ||
      `${p.title} ${p.brand} ${p.categoryName}`.toLowerCase().includes(query.trim().toLowerCase())
  );

  const handleSendInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setSending(true);
    setSentNotice(null);
    try {
      await apiFetch(`/products/${selectedProduct.id}/inquiries`, {
        method: 'POST',
        body: JSON.stringify({ message }),
      });
      setSentNotice('درخواست استعلام و خرید مستقیم برای فروشنده ارسال شد.');
    } catch (err: unknown) {
      const er = err as { code?: string; message?: string };
      if (er.code === 'UNAUTHORIZED') {
        onRequireAuth();
      } else {
        setSentNotice(er.message || 'خطا در ارسال درخواست');
      }
    } finally {
      setSending(false);
    }
  };

  const shopTpl = studio?.systemTemplates?.shop;

  return (
    <div className="mx-auto max-w-7xl px-4 lg:px-8 py-6 space-y-6">
      <StudioTemplateLayout
        blocks={shopTpl?.enabled ? shopTpl.blocks : undefined}
        defaultOrder={['SlotShopCatalog']}
        studio={studio}
        dynamicContext={dynamicContext}
        viewer={viewer}
        pageKey="tpl:shop"
        onAction={onStudioAction}
        onOpenProvider={onOpenProvider}
        customBlockWrapperClass="my-4"
        slots={{
          SlotShopCatalog: () => (
            <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)]">فروشگاه محصولات مراقبتی</h1>
          <p className="mt-1 text-xs text-[var(--mut)]">
            خرید مستقیم از فروشندگان احراز هویت‌شده بدون واسطه مالی
          </p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--mut)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجوی سرم، کرم، برند..."
            className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] py-2.5 pe-4 ps-10 text-xs text-[var(--ink)] focus:border-[#E8457F] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((pr) => (
          <article
            key={pr.id}
            onClick={() => {
              setSelectedProduct(pr);
              setSentNotice(null);
            }}
            className="group cursor-pointer overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--card)] transition-transform duration-200 hover:-translate-y-0.5"
          >
            <div className="aspect-square w-full overflow-hidden bg-[var(--surface)]">
              <img
                src={pr.imageUrl}
                alt={pr.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </div>
            <div className="p-4 space-y-2">
              <div className="text-xs text-[var(--mut)]">
                {pr.brand} · {pr.categoryName}
              </div>
              <h3 className="text-sm font-bold text-[var(--ink)] line-clamp-2">{pr.title}</h3>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--line)]">
                <span className="text-xs text-[var(--mut)]">{pr.sellerName}</span>
                <span className="text-sm font-bold text-[var(--ink)] tabular-nums">
                  {formatToman(pr.price)}
                </span>
              </div>
            </div>
          </article>
        ))}
      </div>
            </div>
          ),
        }}
      />

      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl border border-[var(--line)] bg-[var(--card)] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs text-[var(--mut)]">
                  {selectedProduct.brand} · {selectedProduct.sellerName}
                </div>
                <h2 className="mt-1 text-lg font-bold text-[var(--ink)]">{selectedProduct.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                aria-label="بستن"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--mut)] hover:bg-[var(--surface)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <img
                src={selectedProduct.imageUrl}
                alt={selectedProduct.title}
                referrerPolicy="no-referrer"
                className="aspect-square w-full rounded-2xl border border-[var(--line)] object-cover"
              />
              <div className="flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-[var(--mut)]">{selectedProduct.description}</p>
                  <div className="space-y-1.5 border-t border-[var(--line)] pt-3 text-xs">
                    {Object.entries(selectedProduct.attributes).map(([k, v]) => (
                      <div key={k} className="flex justify-between">
                        <span className="text-[var(--mut)]">{k}:</span>
                        <span className="font-medium text-[var(--ink)]">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border-t border-[var(--line)] pt-3">
                  <div className="text-xs text-[var(--mut)]">قیمت اعلامی فروشنده</div>
                  <div className="text-xl font-bold text-[var(--ink)] tabular-nums">
                    {formatToman(selectedProduct.price)}
                  </div>
                </div>
              </div>
            </div>

            {sentNotice && (
              <div className="rounded-xl border border-[#1F9D6B]/30 bg-[#1F9D6B]/10 px-4 py-2.5 text-xs text-[#1F9D6B]">
                {sentNotice}
              </div>
            )}

            <form onSubmit={handleSendInquiry} className="space-y-3 border-t border-[var(--line)] pt-4">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                <MessageSquare className="h-3.5 w-3.5 text-[#E8457F]" />
                <span>ارسال درخواست خرید / هماهنگی مستقیم با فروشنده</span>
              </label>
              <textarea
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-xs text-[var(--ink)]"
              />
              <button
                type="submit"
                disabled={sending}
                className="flex w-full items-center justify-center gap-2 rounded-xl brand-gradient py-3 text-sm font-semibold text-white"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>{sending ? 'در حال ارسال...' : 'ثبت درخواست خرید و استعلام'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
