import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import {
  evaluateDisplayCondition,
  isSlotBlock,
  resolveGlobalWidgetBlock,
  type StudioDynamicContext,
  type StudioViewerContext,
} from '../lib/studioProCatalog';
import type {
  CmsBlock,
  CmsBlockType,
  StudioPopup,
  StudioPopupTargetPage,
  StudioPublicConfig,
} from '../shared/types';
import { StudioBlockRenderer } from './StudioBlockRenderer';

export interface StudioTemplateLayoutProps {
  /** Published custom blocks from studio.systemTemplates[key].blocks (undefined = render untouched default order) */
  blocks?: CmsBlock[];
  /** Default slot rendering order when no custom template is active */
  defaultOrder: CmsBlockType[];
  /** Live interactive React renderer for each slot type on this page */
  slots: Partial<Record<CmsBlockType, (block?: CmsBlock) => ReactNode>>;
  studio?: StudioPublicConfig;
  dynamicContext?: StudioDynamicContext;
  viewer?: StudioViewerContext;
  pageKey?: string;
  onAction?: (action: string) => void;
  onOpenProvider?: (providerId: string) => void;
  /** Optional wrapper classes around custom injected blocks (so they align with the page container) */
  customBlockWrapperClass?: string;
}

/**
 * Runtime Elementor Pro layout engine used across all system pages and dynamic templates.
 * When no custom template blocks are configured, renders the exact default slot elements
 * with zero wrapper overhead so verified layouts stay pixel-identical.
 */
export function StudioTemplateLayout({
  blocks,
  defaultOrder,
  slots,
  studio,
  dynamicContext,
  viewer,
  pageKey,
  onAction,
  onOpenProvider,
  customBlockWrapperClass = 'my-4',
}: StudioTemplateLayoutProps) {
  if (!blocks || blocks.length === 0) {
    return (
      <>
        {defaultOrder.map((type) => {
          const fn = slots[type];
          if (!fn) return null;
          return <Fragment key={type}>{fn(undefined)}</Fragment>;
        })}
      </>
    );
  }

  const sorted = [...blocks].sort((a, b) => a.order - b.order);

  return (
    <>
      {sorted.map((raw) => {
        if (!raw.visible) return null;
        if (!evaluateDisplayCondition(raw.displayCondition, viewer)) return null;
        const resolved = resolveGlobalWidgetBlock(raw, studio?.templates);

        if (isSlotBlock(resolved.type)) {
          const fn = slots[resolved.type];
          if (!fn) return null;
          const node = fn(resolved);
          if (!node) return null;
          const anchorId = resolved.style?.anchorId;
          const visCls = [
            resolved.style?.hideMobile ? 'hidden sm:block' : '',
            resolved.style?.hideTablet ? 'sm:hidden lg:block' : '',
            resolved.style?.hideDesktop ? 'lg:hidden' : '',
          ]
            .filter(Boolean)
            .join(' ');
          const hasSpacing =
            Boolean(resolved.style?.marginPx?.top) ||
            Boolean(resolved.style?.marginPx?.bottom) ||
            Boolean(anchorId) ||
            Boolean(visCls);
          if (!hasSpacing) return <Fragment key={resolved.id}>{node}</Fragment>;
          return (
            <div
              key={resolved.id}
              id={anchorId || undefined}
              className={visCls || undefined}
              style={{
                marginTop: resolved.style?.marginPx?.top ? `${resolved.style.marginPx.top}px` : undefined,
                marginBottom: resolved.style?.marginPx?.bottom ? `${resolved.style.marginPx.bottom}px` : undefined,
              }}
            >
              {node}
            </div>
          );
        }

        return (
          <div key={resolved.id} className={customBlockWrapperClass}>
            <StudioBlockRenderer
              block={resolved}
              onAction={onAction}
              onOpenProvider={onOpenProvider}
              dynamicContext={dynamicContext}
              viewer={viewer}
              pageKey={pageKey}
              studioTemplates={studio?.templates}
            />
          </div>
        );
      })}
    </>
  );
}

/* ==================== CUSTOM HEADER ANNOUNCEMENT / FOOTER ==================== */

export function StudioGlobalPartRenderer({
  blocks,
  studio,
  dynamicContext,
  viewer,
  pageKey,
  onAction,
  onOpenProvider,
  className = '',
}: {
  blocks?: CmsBlock[];
  studio?: StudioPublicConfig;
  dynamicContext?: StudioDynamicContext;
  viewer?: StudioViewerContext;
  pageKey?: string;
  onAction?: (action: string) => void;
  onOpenProvider?: (providerId: string) => void;
  className?: string;
}) {
  if (!blocks || blocks.length === 0) return null;
  const visible = [...blocks]
    .filter((b) => b.visible && evaluateDisplayCondition(b.displayCondition, viewer))
    .sort((a, b) => a.order - b.order);
  if (visible.length === 0) return null;
  return (
    <div className={className}>
      {visible.map((raw) => {
        const resolved = resolveGlobalWidgetBlock(raw, studio?.templates);
        return (
          <StudioBlockRenderer
            key={resolved.id}
            block={resolved}
            onAction={onAction}
            onOpenProvider={onOpenProvider}
            dynamicContext={dynamicContext}
            viewer={viewer}
            pageKey={pageKey}
            studioTemplates={studio?.templates}
          />
        );
      })}
    </div>
  );
}

/* ==================== LIVE POPUP HOST ==================== */

function getPopupStorageKey(id: string) {
  return `arasteh_popup_seen_${id}`;
}

function canShowPopupByFrequency(popup: StudioPopup): boolean {
  if (popup.frequency === 'always') return true;
  try {
    if (popup.frequency === 'once_session') {
      return sessionStorage.getItem(getPopupStorageKey(popup.id)) !== '1';
    }
    if (popup.frequency === 'once_day') {
      const ts = Number(localStorage.getItem(getPopupStorageKey(popup.id)) || 0);
      return Date.now() - ts > 24 * 60 * 60 * 1000;
    }
  } catch {
    return true;
  }
  return true;
}

function markPopupSeen(popup: StudioPopup) {
  try {
    if (popup.frequency === 'once_session') {
      sessionStorage.setItem(getPopupStorageKey(popup.id), '1');
    } else if (popup.frequency === 'once_day') {
      localStorage.setItem(getPopupStorageKey(popup.id), String(Date.now()));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function StudioPopupHost({
  studio,
  currentPage,
  viewer,
  dynamicContext,
  forcedPopupId,
  onClearForced,
  onAction,
  onOpenProvider,
}: {
  studio?: StudioPublicConfig;
  currentPage: StudioPopupTargetPage | 'other';
  viewer?: StudioViewerContext;
  dynamicContext?: StudioDynamicContext;
  forcedPopupId: string | null;
  onClearForced: () => void;
  onAction?: (action: string) => void;
  onOpenProvider?: (providerId: string) => void;
}) {
  const [activePopup, setActivePopup] = useState<StudioPopup | null>(null);
  const popups = studio?.popups || [];

  const close = useCallback(() => {
    setActivePopup(null);
    onClearForced();
  }, [onClearForced]);

  // Triggered explicitly by button action popup:<id>
  useEffect(() => {
    if (!forcedPopupId) return;
    const found = popups.find((p) => p.id === forcedPopupId);
    if (found) setActivePopup(found);
    else onClearForced();
  }, [forcedPopupId, popups, onClearForced]);

  // Automatic delay (>= 10s) and scroll triggers
  useEffect(() => {
    if (currentPage === 'other' || activePopup) return;
    const eligible = popups.filter(
      (p) =>
        p.enabled &&
        p.trigger !== 'click' &&
        (p.pages.includes('all') || p.pages.includes(currentPage)) &&
        evaluateDisplayCondition({ audience: p.audience }, viewer) &&
        canShowPopupByFrequency(p)
    );
    if (eligible.length === 0) return;

    const timers: number[] = [];
    for (const p of eligible.filter((x) => x.trigger === 'delay')) {
      const delayMs = Math.max(10, p.delaySec || 12) * 1000;
      const t = window.setTimeout(() => {
        if (!canShowPopupByFrequency(p)) return;
        markPopupSeen(p);
        setActivePopup(p);
      }, delayMs);
      timers.push(t);
    }

    const scrollPopups = eligible.filter((x) => x.trigger === 'scroll');
    const onScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = (window.scrollY / maxScroll) * 100;
      for (const p of scrollPopups) {
        if (pct >= Math.max(10, p.scrollPct || 45) && canShowPopupByFrequency(p)) {
          markPopupSeen(p);
          setActivePopup(p);
          window.removeEventListener('scroll', onScroll);
          break;
        }
      }
    };
    if (scrollPopups.length > 0) {
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('scroll', onScroll);
    };
  }, [popups, currentPage, viewer, activePopup]);

  // ESC to close
  useEffect(() => {
    if (!activePopup) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activePopup, close]);

  if (!activePopup) return null;

  const sizeCls =
    activePopup.size === 'sm' ? 'max-w-md' : activePopup.size === 'lg' ? 'max-w-3xl' : 'max-w-xl';
  const wrapCls =
    activePopup.position === 'bottom-sheet'
      ? 'items-end justify-center p-0 sm:p-4'
      : activePopup.position === 'slide-end'
        ? 'items-end sm:items-stretch justify-end p-0 sm:p-4'
        : 'items-center justify-center p-4';
  const overlayAlpha = Math.max(0, Math.min(85, activePopup.overlayOpacity ?? 55)) / 100;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activePopup.name}
      className={`fixed inset-0 z-50 flex ${wrapCls}`}
      style={{ backgroundColor: `rgba(10, 14, 22, ${overlayAlpha})` }}
      onClick={close}
    >
      <div
        className={`relative w-full ${sizeCls} max-h-[88vh] overflow-y-auto rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-2xl p-4 sm:p-5 space-y-3 studio-motion-zoom-in ${
          activePopup.position === 'bottom-sheet' ? 'rounded-b-none sm:rounded-b-2xl' : ''
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={close}
          aria-label="بستن پنجره"
          className="absolute top-3 end-3 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--pill-active)]"
        >
          <X className="h-4 w-4" />
        </button>
        {activePopup.blocks
          .filter((b) => b.visible)
          .sort((a, b) => a.order - b.order)
          .map((raw) => {
            const resolved = resolveGlobalWidgetBlock(raw, studio?.templates);
            return (
              <StudioBlockRenderer
                key={resolved.id}
                block={resolved}
                dynamicContext={dynamicContext}
                viewer={viewer}
                pageKey={`popup:${activePopup.id}`}
                studioTemplates={studio?.templates}
                onOpenProvider={(pid) => {
                  close();
                  onOpenProvider?.(pid);
                }}
                onAction={(act) => {
                  close();
                  onAction?.(act);
                }}
              />
            );
          })}
      </div>
    </div>
  );
}
