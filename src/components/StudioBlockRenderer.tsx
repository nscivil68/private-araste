import { useState, type CSSProperties, type ReactNode } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Clock,
  Crown,
  Flower2,
  Gem,
  Gift,
  Heart,
  Image as ImageIcon,
  Layers,
  MapPin,
  MessageCircle,
  Percent,
  PhoneCall,
  Quote,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Users,
  Zap,
} from 'lucide-react';
import { getSafeExternalUrl, isSafeMediaUrl, normalizeHex } from '../lib/studioHelpers';
import {
  evaluateDisplayCondition,
  isProWidgetType,
  resolveDynamicTags,
  resolveGlobalWidgetBlock,
  type StudioDynamicContext,
  type StudioViewerContext,
} from '../lib/studioProCatalog';
import type { CmsBlock, CmsBlockStyle, StudioSavedTemplate, StudioSurfaceTone } from '../shared/types';
import { StudioProWidgetRenderer } from './StudioProWidgets';

export function StudioDynamicIcon({ name, className = 'h-5 w-5' }: { name?: string; className?: string }) {
  switch (name) {
    case 'Scissors':
      return <Scissors className={className} />;
    case 'Crown':
      return <Crown className={className} />;
    case 'Flower2':
      return <Flower2 className={className} />;
    case 'Gem':
      return <Gem className={className} />;
    case 'Award':
      return <Award className={className} />;
    case 'Gift':
      return <Gift className={className} />;
    case 'Calendar':
      return <Calendar className={className} />;
    case 'Clock':
      return <Clock className={className} />;
    case 'ShoppingBag':
      return <ShoppingBag className={className} />;
    case 'MapPin':
      return <MapPin className={className} />;
    case 'Star':
      return <Star className={className} />;
    case 'Heart':
      return <Heart className={className} />;
    case 'ShieldCheck':
      return <ShieldCheck className={className} />;
    case 'Zap':
      return <Zap className={className} />;
    case 'Percent':
      return <Percent className={className} />;
    case 'Tag':
      return <Tag className={className} />;
    case 'Users':
      return <Users className={className} />;
    case 'CheckCircle2':
      return <CheckCircle2 className={className} />;
    case 'MessageCircle':
      return <MessageCircle className={className} />;
    case 'BookOpen':
      return <BookOpen className={className} />;
    case 'PhoneCall':
      return <PhoneCall className={className} />;
    case 'Camera':
      return <Camera className={className} />;
    case 'Layers':
      return <Layers className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

function getToneClasses(tone: StudioSurfaceTone = 'plain') {
  switch (tone) {
    case 'brand':
      return {
        wrap: 'bg-[var(--primary)] text-white',
        isDarkSurface: true,
        muted: 'text-white/85',
        btn: 'bg-white text-[#111827] hover:bg-white/90',
        btnSecondary: 'border border-white/35 text-white hover:bg-white/10',
        subCard: 'bg-white/12 border border-white/15',
      };
    case 'emerald':
      return {
        wrap: 'snapp-strip-emerald text-white',
        isDarkSurface: true,
        muted: 'text-white/85',
        btn: 'bg-white text-[#0D3D2B] hover:bg-white/90',
        btnSecondary: 'border border-white/35 text-white hover:bg-white/10',
        subCard: 'bg-white/12 border border-white/15',
      };
    case 'teal':
      return {
        wrap: 'pro-hero-gradient text-white',
        isDarkSurface: true,
        muted: 'text-white/85',
        btn: 'bg-white text-[#072A2B] hover:bg-white/90',
        btnSecondary: 'border border-white/35 text-white hover:bg-white/10',
        subCard: 'bg-white/12 border border-white/15',
      };
    case 'blue':
      return {
        wrap: 'snapp-banner-blue text-white',
        isDarkSurface: true,
        muted: 'text-white/85',
        btn: 'bg-white text-[#104FA8] hover:bg-white/90',
        btnSecondary: 'border border-white/35 text-white hover:bg-white/10',
        subCard: 'bg-white/12 border border-white/15',
      };
    case 'indigo':
      return {
        wrap: 'bg-gradient-to-l from-[#1E1B4B] via-[#312E81] to-[#4338CA] text-white',
        isDarkSurface: true,
        muted: 'text-indigo-100/90',
        btn: 'bg-white text-[#1E1B4B] hover:bg-white/90',
        btnSecondary: 'border border-white/35 text-white hover:bg-white/10',
        subCard: 'bg-white/12 border border-white/15',
      };
    case 'amber':
      return {
        wrap: 'bg-[#FEF3D1] text-[#451A03] border border-[#F5B400]/40 dark:bg-[#3A2D12] dark:text-[#FEF3C7] dark:border-[#F5B400]/30',
        isDarkSurface: false,
        muted: 'text-[#78350F] dark:text-[#FDE68A]',
        btn: 'bg-[#451A03] text-white hover:bg-[#451A03]/90 dark:bg-[#F5B400] dark:text-[#1F1605]',
        btnSecondary: 'border border-[#78350F]/30 text-[#451A03] dark:border-[#FDE68A]/35 dark:text-[#FEF3C7]',
        subCard: 'bg-white/65 dark:bg-black/20 border border-[#F5B400]/25',
      };
    case 'slate':
      return {
        wrap: 'bg-[#111827] text-white dark:bg-[#0B0F17] border border-white/10',
        isDarkSurface: true,
        muted: 'text-slate-300',
        btn: 'bg-white text-[#111827] hover:bg-slate-100',
        btnSecondary: 'border border-white/25 text-white hover:bg-white/10',
        subCard: 'bg-white/8 border border-white/10',
      };
    case 'soft':
      return {
        wrap: 'bg-[var(--tray)] text-[var(--ink)] border border-[var(--line)]/70',
        isDarkSurface: false,
        muted: 'text-[var(--mut)]',
        btn: 'bg-[var(--primary)] text-white hover:opacity-95',
        btnSecondary: 'border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:border-[var(--primary)]',
        subCard: 'bg-[var(--card)] border border-[var(--line)]',
      };
    case 'plain':
    default:
      return {
        wrap: 'bg-[var(--card)] text-[var(--ink)] border border-[var(--line)]',
        isDarkSurface: false,
        muted: 'text-[var(--mut)]',
        btn: 'bg-[var(--primary)] text-white hover:opacity-95',
        btnSecondary: 'border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--ink)] hover:border-[var(--primary)]',
        subCard: 'bg-[var(--bg-soft)] border border-[var(--line)]',
      };
  }
}

function getPaddingClass(pad?: 'compact' | 'normal' | 'spacious'): string {
  if (pad === 'compact') return 'p-3.5 sm:p-4';
  if (pad === 'spacious') return 'p-6 sm:p-10';
  return 'p-5 sm:p-7';
}

function getRadiusClass(radius?: 'sharp' | 'rounded' | 'soft'): string {
  if (radius === 'sharp') return 'rounded-lg';
  if (radius === 'soft') return 'rounded-3xl';
  return 'rounded-2xl';
}

function getShadowClass(shadow?: CmsBlockStyle['shadow']): string {
  if (shadow === 'sm') return 'shadow-sm';
  if (shadow === 'md') return 'shadow-md';
  if (shadow === 'lg') return 'shadow-xl';
  return '';
}

function getMaxWidthClass(mw?: CmsBlockStyle['maxWidth']): string {
  if (mw === 'sm') return 'max-w-md mx-auto w-full';
  if (mw === 'md') return 'max-w-2xl mx-auto w-full';
  if (mw === 'lg') return 'max-w-4xl mx-auto w-full';
  if (mw === 'xl') return 'max-w-6xl mx-auto w-full';
  return 'w-full';
}

function isHexDark(hex: string): boolean {
  const clean = normalizeHex(hex, '#FFFFFF').slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 < 145;
}

export function getColSpanClass(colSpan: number | undefined, viewportOverride?: 'desktop' | 'tablet' | 'mobile'): string {
  const n = Math.min(6, Math.max(1, Number(colSpan) || 1));
  if (n <= 1) return '';
  if (viewportOverride === 'mobile') return 'col-span-full';
  const mapDesktop: Record<number, string> = {
    2: 'md:col-span-2',
    3: 'md:col-span-3',
    4: 'md:col-span-4',
    5: 'md:col-span-5',
    6: 'md:col-span-6',
  };
  return mapDesktop[n] || '';
}

function getGridColsClass(
  cols: number,
  mobileCols: number,
  viewportOverride?: 'desktop' | 'tablet' | 'mobile'
): string {
  const c = Math.min(6, Math.max(1, cols));
  const mc = Math.min(2, Math.max(1, mobileCols));
  if (viewportOverride === 'mobile') return mc === 2 ? 'grid-cols-2' : 'grid-cols-1';
  if (viewportOverride === 'tablet') {
    const tc = c >= 4 ? 2 : Math.min(c, 2);
    return tc === 2 ? 'grid-cols-2' : 'grid-cols-1';
  }
  const desktopMap: Record<number, string> = {
    1: 'md:grid-cols-1',
    2: 'md:grid-cols-2',
    3: 'md:grid-cols-3',
    4: 'md:grid-cols-4',
    5: 'md:grid-cols-5',
    6: 'md:grid-cols-6',
  };
  return `${mc === 2 ? 'grid-cols-2' : 'grid-cols-1'} ${desktopMap[c] || 'md:grid-cols-2'}`;
}

function str(val: string | number | boolean | undefined, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function num(val: string | number | boolean | undefined, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function buildSurfaceStyle(
  style: CmsBlockStyle | undefined,
  opts: { defaultTransparent?: boolean; skipPadding?: boolean } = {}
): {
  className: string;
  inline: CSSProperties;
  isDarkSurface: boolean;
  mutedClass: string;
  tone: ReturnType<typeof getToneClasses>;
  bgImageUrl: string;
  overlayOpacity: number;
} {
  const tone = getToneClasses(style?.bgTone);
  const bgType = style?.bgType ?? (opts.defaultTransparent ? 'transparent' : 'tone');
  const inline: CSSProperties = {};
  const classes: string[] = [];
  let isDarkSurface = bgType === 'tone' ? tone.isDarkSurface : false;
  let bgImageUrl = '';
  const overlayOpacity = Math.min(90, Math.max(0, style?.bgOverlayOpacity ?? 45)) / 100;

  if (bgType === 'tone') {
    classes.push(tone.wrap);
  } else if (bgType === 'color') {
    const bg = normalizeHex(style?.bgColor, '#FFFFFF');
    inline.backgroundColor = bg;
    isDarkSurface = isHexDark(bg);
    classes.push(isDarkSurface ? 'text-white' : 'text-[var(--ink)]');
  } else if (bgType === 'gradient') {
    const from = normalizeHex(style?.bgGradientFrom, '#146341');
    const to = normalizeHex(style?.bgGradientTo, '#22A958');
    const angle = style?.bgGradientAngle ?? 120;
    inline.backgroundImage = `linear-gradient(${angle}deg, ${from}, ${to})`;
    isDarkSurface = isHexDark(from) || isHexDark(to);
    classes.push(isDarkSurface ? 'text-white' : 'text-[var(--ink)]');
  } else if (bgType === 'image' && isSafeMediaUrl(style?.bgImageUrl)) {
    bgImageUrl = style!.bgImageUrl!;
    isDarkSurface = true;
    classes.push('text-white');
  } else {
    classes.push('bg-transparent');
  }

  if (style?.textColor) {
    inline.color = normalizeHex(style.textColor, '#1F2430');
  }

  if (!opts.skipPadding) {
    if (style?.paddingPx) {
      inline.padding = `${style.paddingPx.top}px ${style.paddingPx.right}px ${style.paddingPx.bottom}px ${style.paddingPx.left}px`;
    } else if (bgType !== 'transparent' || style?.padding) {
      classes.push(getPaddingClass(style?.padding));
    }
  }

  if (style?.marginPx) {
    inline.marginTop = `${style.marginPx.top}px`;
    inline.marginBottom = `${style.marginPx.bottom}px`;
  }

  if (typeof style?.radiusPx === 'number') {
    inline.borderRadius = `${style.radiusPx}px`;
  } else if (bgType !== 'transparent' || style?.radius) {
    classes.push(getRadiusClass(style?.radius));
  }

  if (typeof style?.borderWidth === 'number') {
    if (style.borderWidth === 0) {
      inline.borderWidth = '0px';
    } else {
      inline.borderWidth = `${style.borderWidth}px`;
      inline.borderStyle = style.borderStyle || 'solid';
      inline.borderColor = normalizeHex(style.borderColor, '#E3E6EC');
    }
  }

  if (style?.shadow) classes.push(getShadowClass(style.shadow));
  if (style?.minHeight && style.minHeight > 0) inline.minHeight = `${style.minHeight}px`;
  if (typeof style?.opacity === 'number' && style.opacity < 100) inline.opacity = style.opacity / 100;
  if (style?.hoverLift) classes.push('transition-transform duration-200 hover:-translate-y-0.5');
  if (style?.hoverScale) classes.push('transition-transform duration-200 hover:scale-[1.02]');
  if (style?.backdropBlur && style.backdropBlur > 0) {
    inline.backdropFilter = `blur(${style.backdropBlur}px)`;
    inline.WebkitBackdropFilter = `blur(${style.backdropBlur}px)`;
  }
  if (typeof style?.lineHeight === 'number') inline.lineHeight = style.lineHeight;
  if (typeof style?.letterSpacing === 'number') inline.letterSpacing = `${style.letterSpacing}px`;

  const mutedClass = style?.textColor
    ? 'opacity-80'
    : bgType === 'tone'
    ? tone.muted
    : isDarkSurface
    ? 'text-white/80'
    : 'text-[var(--mut)]';

  return { className: classes.filter(Boolean).join(' '), inline, isDarkSurface, mutedClass, tone, bgImageUrl, overlayOpacity };
}

function ActionButton({
  action,
  label,
  className,
  style,
  isPreview,
  onAction,
  icon,
  showArrow = false,
  onDoubleClick,
}: {
  action?: string;
  label: string;
  className: string;
  style?: CSSProperties;
  isPreview?: boolean;
  onAction?: (a: string) => void;
  icon?: string;
  showArrow?: boolean;
  onDoubleClick?: () => void;
}) {
  const extUrl = getSafeExternalUrl(action);
  const inner = (
    <>
      {icon && <StudioDynamicIcon name={icon} className="h-4 w-4 shrink-0" />}
      <span>{label}</span>
      {showArrow && <ChevronLeft className="h-3.5 w-3.5 shrink-0" />}
    </>
  );

  if (extUrl && !isPreview) {
    return (
      <a href={extUrl} target="_blank" rel="noopener noreferrer" className={className} style={style}>
        {inner}
      </a>
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        if (isPreview) {
          e.preventDefault();
          return;
        }
        if (action && action !== 'none') onAction?.(action);
      }}
      onDoubleClick={onDoubleClick}
      className={className}
      style={style}
    >
      {inner}
    </button>
  );
}

function BgImageLayer({ url, overlayOpacity }: { url: string; overlayOpacity: number }) {
  if (!url) return null;
  return (
    <>
      <img
        src={url}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-black pointer-events-none"
        style={{ opacity: overlayOpacity }}
      />
    </>
  );
}

function SafeImageBox({
  url,
  alt,
  className = 'h-full w-full object-cover',
  fallbackClass = 'h-full w-full flex items-center justify-center bg-[var(--surface)] text-[var(--mut)]',
}: {
  url: string;
  alt: string;
  className?: string;
  fallbackClass?: string;
}) {
  const [failedUrl, setFailedUrl] = useState('');
  const safe = isSafeMediaUrl(url) ? url : '';
  const failed = Boolean(safe && failedUrl === safe);
  if (!safe || failed) {
    return (
      <div className={fallbackClass}>
        <ImageIcon className="h-7 w-7 opacity-40" />
      </div>
    );
  }
  return <img src={safe} alt={alt} referrerPolicy="no-referrer" onError={() => setFailedUrl(safe)} className={className} />;
}

export interface StudioBlockRendererProps {
  block: CmsBlock;
  onAction?: (action: string) => void;
  onOpenProvider?: (providerId: string) => void;
  isPreview?: boolean;
  isSelected?: boolean;
  viewportOverride?: 'desktop' | 'tablet' | 'mobile';
  dynamicContext?: StudioDynamicContext;
  viewer?: StudioViewerContext;
  pageKey?: string;
  studioTemplates?: StudioSavedTemplate[];
  onInlineChange?: (blockId: string, propKey: string, value: string) => void;
  renderContainerChild?: (child: CmsBlock, index: number, parent: CmsBlock) => ReactNode;
  renderContainerEmpty?: (container: CmsBlock) => ReactNode;
  renderContainerAppend?: (container: CmsBlock) => ReactNode;
}

const SKIP_DYNAMIC_KEYS = new Set([
  'imageUrl',
  'avatarUrl',
  'bgImageUrl',
  'beforeUrl',
  'afterUrl',
  'posterUrl',
  'videoUrl',
  'ctaAction',
  'secondaryAction',
  'linkAction',
  'cardAction',
  'action',
  'formId',
  'icon',
  'tag',
  'layout',
  'variant',
  'size',
  'targetDate',
]);

function applyDynamicContextToBlock(block: CmsBlock, ctx?: StudioDynamicContext): CmsBlock {
  if (!ctx) return block;
  let propsChanged = false;
  const nextProps: Record<string, string | number | boolean> = { ...block.props };
  for (const [k, v] of Object.entries(nextProps)) {
    if (typeof v === 'string' && !SKIP_DYNAMIC_KEYS.has(k) && v.includes('{{')) {
      const resolved = resolveDynamicTags(v, ctx);
      if (resolved !== v) {
        nextProps[k] = resolved;
        propsChanged = true;
      }
    }
  }
  let itemsChanged = false;
  const nextItems = block.items?.map((it) => {
    const t = it.title.includes('{{') ? resolveDynamicTags(it.title, ctx) : it.title;
    const b = it.body.includes('{{') ? resolveDynamicTags(it.body, ctx) : it.body;
    const m = it.meta && it.meta.includes('{{') ? resolveDynamicTags(it.meta, ctx) : it.meta;
    if (t !== it.title || b !== it.body || m !== it.meta) {
      itemsChanged = true;
      return { ...it, title: t, body: b, meta: m };
    }
    return it;
  });
  if (!propsChanged && !itemsChanged) return block;
  return { ...block, props: nextProps, items: nextItems };
}

export function StudioBlockRenderer(props: StudioBlockRendererProps) {
  const { block: rawBlock, isPreview = false, viewer, studioTemplates } = props;
  if (!isPreview && !evaluateDisplayCondition(rawBlock.displayCondition, viewer)) {
    return null;
  }
  const linked = resolveGlobalWidgetBlock(rawBlock, studioTemplates);
  const st = linked.style;
  const motionCls =
    !isPreview && st?.motion && st.motion !== 'none' ? `studio-motion-${st.motion}` : '';
  const needsWrapper =
    Boolean(st?.anchorId) ||
    Boolean(!isPreview && st?.sticky) ||
    Boolean(typeof st?.zIndex === 'number' && st.zIndex > 0) ||
    Boolean(motionCls);

  const inner = <StudioBlockRendererInner {...props} block={linked} />;
  if (!needsWrapper) return inner;
  return (
    <div
      id={st?.anchorId || undefined}
      className={motionCls || undefined}
      style={{
        position: !isPreview && st?.sticky ? 'sticky' : undefined,
        top: !isPreview && st?.sticky ? `${st?.stickyOffset ?? 72}px` : undefined,
        zIndex: typeof st?.zIndex === 'number' && st.zIndex > 0 ? st.zIndex : undefined,
        animationDelay: motionCls && st?.motionDelay ? `${st.motionDelay}ms` : undefined,
      }}
    >
      {inner}
    </div>
  );
}

function StudioBlockRendererInner({
  block: rawBlock,
  onAction,
  onOpenProvider,
  isPreview = false,
  isSelected = false,
  viewportOverride,
  dynamicContext,
  viewer,
  pageKey,
  studioTemplates,
  onInlineChange,
  renderContainerChild,
  renderContainerEmpty,
  renderContainerAppend,
}: StudioBlockRendererProps) {
  const [openFaqId, setOpenFaqId] = useState<string | null>(rawBlock.items?.[0]?.id ?? null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const block = editingKey ? rawBlock : applyDynamicContextToBlock(rawBlock, dynamicContext);
  const align = block.style?.align || 'start';
  const alignText = align === 'center' ? 'text-center' : align === 'end' ? 'text-end' : 'text-start';
  const alignItems = align === 'center' ? 'items-center' : align === 'end' ? 'items-end' : 'items-start';
  const centered = align === 'center';

  const startInline = (key: string) => {
    if (!isPreview || !onInlineChange) return;
    setEditingKey(key);
  };

  const visibilityClass = isPreview
    ? ''
    : [
        block.style?.hideMobile ? 'hidden sm:block' : '',
        block.style?.hideTablet ? 'sm:hidden lg:block' : '',
        block.style?.hideDesktop ? 'lg:hidden' : '',
      ]
        .filter(Boolean)
        .join(' ');

  const maxW = getMaxWidthClass(block.style?.maxWidth);

  if (isProWidgetType(block.type)) {
    const defaultTransparent =
      block.type === 'CustomGalleryBlock' ||
      block.type === 'CustomSliderBlock' ||
      block.type === 'CustomLoopGridBlock' ||
      block.type === 'CustomVideoBlock' ||
      block.type === 'CustomSocialIconsBlock';
    const surf = buildSurfaceStyle(block.style, { defaultTransparent });
    return (
      <StudioProWidgetRenderer
        block={block}
        surf={surf}
        maxW={maxW}
        visibilityClass={visibilityClass}
        centered={centered}
        isPreview={isPreview}
        viewportOverride={viewportOverride}
        dynamicContext={dynamicContext}
        pageKey={pageKey}
        onAction={onAction}
        onOpenProvider={onOpenProvider}
      />
    );
  }

  switch (block.type) {
    /* ==================== CONTAINER (FLEX / GRID) ==================== */
    case 'CustomContainerBlock': {
      const surf = buildSurfaceStyle(block.style, { defaultTransparent: true });
      const layout = str(block.props.layout, 'flex-col');
      const cols = Math.min(6, Math.max(1, num(block.props.columns, 2)));
      const mobileCols = Math.min(2, Math.max(1, num(block.props.mobileColumns, 1)));
      const gap = Math.min(64, Math.max(0, num(block.props.gap, 16)));
      const justifyMap: Record<string, string> = {
        start: 'justify-start',
        center: 'justify-center',
        end: 'justify-end',
        between: 'justify-between',
        around: 'justify-around',
      };
      const itemsMap: Record<string, string> = {
        stretch: 'items-stretch',
        start: 'items-start',
        center: 'items-center',
        end: 'items-end',
      };
      const justifyCls = justifyMap[str(block.props.justify, 'start')] || 'justify-start';
      const itemsCls = itemsMap[str(block.props.alignItems, 'stretch')] || 'items-stretch';
      const wrapCls = block.props.wrap !== false ? 'flex-wrap' : 'flex-nowrap';
      const innerLayoutCls =
        layout === 'grid'
          ? `grid ${getGridColsClass(cols, mobileCols, viewportOverride)} ${itemsCls}`
          : layout === 'flex-row'
          ? `flex flex-row ${wrapCls} ${justifyCls} ${itemsCls}`
          : `flex flex-col ${justifyCls} ${itemsCls}`;

      const children = [...(block.children || [])]
        .filter((c) => isPreview || c.visible)
        .sort((a, b) => a.order - b.order);

      return (
        <section
          className={`relative ${isPreview ? 'overflow-visible' : 'overflow-hidden'} ${maxW} ${visibilityClass} ${surf.className}`}
          style={surf.inline}
        >
          <div className="absolute inset-0 overflow-hidden rounded-[inherit] pointer-events-none">
            <BgImageLayer url={surf.bgImageUrl} overlayOpacity={surf.overlayOpacity} />
          </div>
          <div className={`relative z-10 h-full ${innerLayoutCls}`} style={{ gap: `${gap}px` }}>
            {children.length === 0 && isPreview && renderContainerEmpty
              ? renderContainerEmpty(block)
              : children.map((child, idx) =>
                  renderContainerChild ? (
                    renderContainerChild(child, idx, block)
                  ) : (
                    <div key={child.id} className={`min-w-0 ${getColSpanClass(child.style?.colSpan, viewportOverride)}`}>
                      <StudioBlockRenderer
                        block={child}
                        onAction={onAction}
                        onOpenProvider={onOpenProvider}
                        isPreview={isPreview}
                        viewportOverride={viewportOverride}
                        dynamicContext={dynamicContext}
                        viewer={viewer}
                        pageKey={pageKey}
                        studioTemplates={studioTemplates}
                      />
                    </div>
                  )
                )}
            {isPreview && children.length > 0 && renderContainerAppend && renderContainerAppend(block)}
          </div>
        </section>
      );
    }

    /* ==================== HEADING ==================== */
    case 'CustomHeadingBlock': {
      const surf = buildSurfaceStyle(block.style, { defaultTransparent: true });
      const text = str(block.props.text, 'عنوان جدید');
      const tag = str(block.props.tag, 'h2');
      const linkAction = str(block.props.linkAction, 'none');
      const textStyle: CSSProperties = {
        fontSize: `${block.style?.fontSize || (tag === 'h1' ? 30 : tag === 'h2' ? 24 : tag === 'h3' ? 18 : 15)}px`,
        fontWeight: block.style?.fontWeight || '800',
        lineHeight: 1.35,
      };
      const content =
        editingKey === 'text' && isSelected ? (
          <input
            autoFocus
            type="text"
            value={text}
            onChange={(e) => onInlineChange?.(block.id, 'text', e.target.value)}
            onBlur={() => setEditingKey(null)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') setEditingKey(null);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-transparent outline-none ring-2 ring-[var(--primary)] rounded px-1"
            style={textStyle}
          />
        ) : (
          <span onDoubleClick={() => startInline('text')}>{text}</span>
        );

      const HeadingEl = tag === 'h1' ? 'h1' : tag === 'h3' ? 'h3' : tag === 'h4' ? 'h4' : 'h2';
      const extUrl = getSafeExternalUrl(linkAction);
      const headingNode = (
        <HeadingEl
          className={`text-balance ${linkAction !== 'none' && !isPreview ? 'cursor-pointer hover:opacity-85' : ''}`}
          style={textStyle}
          onClick={() => {
            if (!isPreview && !extUrl && linkAction !== 'none') onAction?.(linkAction);
          }}
        >
          {content}
        </HeadingEl>
      );
      return (
        <div className={`${maxW} ${visibilityClass} ${surf.className} ${alignText}`} style={surf.inline}>
          {extUrl && !isPreview ? (
            <a href={extUrl} target="_blank" rel="noopener noreferrer" className="inline-block">
              {headingNode}
            </a>
          ) : (
            headingNode
          )}
        </div>
      );
    }

    /* ==================== TEXT ==================== */
    case 'CustomTextBlock': {
      const surf = buildSurfaceStyle(block.style, { defaultTransparent: true });
      const text = str(block.props.text, '');
      const asList = Boolean(block.props.asList);
      const textStyle: CSSProperties = {
        fontSize: `${block.style?.fontSize || 14}px`,
        fontWeight: block.style?.fontWeight || '400',
        lineHeight: 1.75,
      };
      return (
        <div className={`${maxW} ${visibilityClass} ${surf.className} ${alignText}`} style={surf.inline}>
          {editingKey === 'text' && isSelected ? (
            <textarea
              autoFocus
              rows={3}
              value={text}
              onChange={(e) => onInlineChange?.(block.id, 'text', e.target.value)}
              onBlur={() => setEditingKey(null)}
              onClick={(e) => e.stopPropagation()}
              className="w-full bg-transparent outline-none ring-2 ring-[var(--primary)] rounded p-1 resize-y"
              style={textStyle}
            />
          ) : asList ? (
            <ul className="space-y-1.5 list-disc list-inside" style={textStyle} onDoubleClick={() => startInline('text')}>
              {text
                .split('\n')
                .filter((l) => l.trim())
                .map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
            </ul>
          ) : (
            <p className="whitespace-pre-line" style={textStyle} onDoubleClick={() => startInline('text')}>
              {text || 'متن خود را اینجا بنویسید...'}
            </p>
          )}
        </div>
      );
    }

    /* ==================== IMAGE ==================== */
    case 'CustomImageBlock': {
      const surf = buildSurfaceStyle(block.style, { defaultTransparent: true, skipPadding: true });
      const imageUrl = str(block.props.imageUrl);
      const alt = str(block.props.alt, block.title);
      const caption = str(block.props.caption);
      const heightPx = Math.min(680, Math.max(80, num(block.props.heightPx, 220)));
      const objectFit = str(block.props.objectFit, 'cover') === 'contain' ? 'object-contain' : 'object-cover';
      const linkAction = str(block.props.linkAction, 'none');
      const radiusPx = typeof block.style?.radiusPx === 'number' ? block.style.radiusPx : 16;

      const extImgUrl = getSafeExternalUrl(linkAction);
      const imgBox = (
        <div
          onClick={() => {
            if (!isPreview && !extImgUrl && linkAction !== 'none') onAction?.(linkAction);
          }}
          className={`overflow-hidden ${getShadowClass(block.style?.shadow)} ${
            block.style?.hoverLift ? 'transition-transform duration-200 hover:-translate-y-0.5' : ''
          } ${linkAction !== 'none' && !isPreview ? 'cursor-pointer' : ''}`}
          style={{
            height: `${heightPx}px`,
            borderRadius: `${radiusPx}px`,
            borderWidth: surf.inline.borderWidth,
            borderStyle: surf.inline.borderStyle,
            borderColor: surf.inline.borderColor,
          }}
        >
          <SafeImageBox url={imageUrl} alt={alt} className={`h-full w-full ${objectFit}`} />
        </div>
      );

      return (
        <figure
          className={`${maxW} ${visibilityClass} ${alignText}`}
          style={{
            marginTop: surf.inline.marginTop,
            marginBottom: surf.inline.marginBottom,
            opacity: surf.inline.opacity,
          }}
        >
          {extImgUrl && !isPreview ? (
            <a href={extImgUrl} target="_blank" rel="noopener noreferrer" className="block">
              {imgBox}
            </a>
          ) : (
            imgBox
          )}
          {caption && <figcaption className="mt-1.5 text-xs text-[var(--mut)]">{caption}</figcaption>}
        </figure>
      );
    }

    /* ==================== BUTTON ==================== */
    case 'CustomButtonBlock': {
      const label = str(block.props.label, 'دکمه');
      const ctaAction = str(block.props.ctaAction, 'search');
      const variant = str(block.props.variant, 'solid');
      const size = str(block.props.size, 'md');
      const fullWidth = Boolean(block.props.fullWidth);
      const icon = str(block.props.icon);
      const justifyCls = align === 'center' ? 'justify-center' : align === 'end' ? 'justify-end' : 'justify-start';
      const sizeCls =
        size === 'sm' ? 'min-h-[34px] px-3.5 py-1.5 text-xs' : size === 'lg' ? 'min-h-[46px] px-6 py-2.5 text-sm' : 'min-h-[40px] px-5 py-2 text-xs';
      const customBg = block.style?.bgColor ? normalizeHex(block.style.bgColor, '#22A958') : undefined;
      const customText = block.style?.textColor ? normalizeHex(block.style.textColor, '#FFFFFF') : undefined;
      const btnStyle: CSSProperties = {
        borderRadius: `${typeof block.style?.radiusPx === 'number' ? block.style.radiusPx : 12}px`,
        ...(variant === 'solid' && customBg ? { backgroundColor: customBg } : {}),
        ...(variant === 'outline' && customBg ? { borderColor: customBg, color: customText || customBg } : {}),
        ...(customText ? { color: customText } : {}),
      };
      const variantCls =
        variant === 'outline'
          ? 'border border-[var(--primary)] text-[var(--primary)] hover:bg-[var(--primary)]/10'
          : variant === 'soft'
          ? 'bg-[var(--primary)]/12 text-[var(--primary)] hover:bg-[var(--primary)]/20'
          : variant === 'ghost'
          ? 'text-[var(--primary)] hover:bg-[var(--surface)]'
          : 'bg-[var(--primary)] text-white hover:opacity-92';

      return (
        <div
          className={`flex ${justifyCls} ${maxW} ${visibilityClass}`}
          style={{
            marginTop: block.style?.marginPx?.top ? `${block.style.marginPx.top}px` : undefined,
            marginBottom: block.style?.marginPx?.bottom ? `${block.style.marginPx.bottom}px` : undefined,
          }}
        >
          {editingKey === 'label' && isSelected ? (
            <input
              autoFocus
              type="text"
              value={label}
              onChange={(e) => onInlineChange?.(block.id, 'label', e.target.value)}
              onBlur={() => setEditingKey(null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') setEditingKey(null);
              }}
              onClick={(e) => e.stopPropagation()}
              className={`rounded-xl border border-[var(--primary)] bg-[var(--card)] px-3 py-1.5 text-xs font-bold text-[var(--ink)] outline-none`}
            />
          ) : (
            <ActionButton
              action={ctaAction}
              label={label}
              icon={icon}
              isPreview={isPreview}
              onAction={onAction}
              onDoubleClick={() => startInline('label')}
              style={btnStyle}
              className={`inline-flex items-center justify-center gap-1.5 font-bold transition-all whitespace-nowrap ${sizeCls} ${variantCls} ${
                fullWidth ? 'w-full' : 'shrink-0'
              } ${getShadowClass(block.style?.shadow)}`}
            />
          )}
        </div>
      );
    }

    /* ==================== ICON BOX ==================== */
    case 'CustomIconBoxBlock': {
      const surf = buildSurfaceStyle(block.style);
      const icon = str(block.props.icon, 'Sparkles');
      const pos = str(block.props.iconPosition, 'top');
      const iconStyle = str(block.props.iconStyle, 'soft');
      const title = str(block.props.title, 'عنوان ویژگی');
      const body = str(block.props.body);
      const linkAction = str(block.props.linkAction, 'none');
      const accent = block.style?.accentColor ? normalizeHex(block.style.accentColor, '#22A958') : undefined;
      const iconBoxCls =
        iconStyle === 'filled'
          ? 'bg-[var(--primary)] text-white'
          : iconStyle === 'framed'
          ? 'border border-[var(--primary)]/40 text-[var(--primary)] bg-transparent'
          : surf.isDarkSurface
          ? 'bg-white/15 text-white'
          : 'bg-[var(--primary)]/12 text-[var(--primary)]';
      const iconBoxInline: CSSProperties | undefined = accent
        ? iconStyle === 'filled'
          ? { backgroundColor: accent, color: '#FFFFFF' }
          : { color: accent, borderColor: accent }
        : undefined;

      const extIconUrl = getSafeExternalUrl(linkAction);
      const iconBoxNode = (
        <div
          onClick={() => {
            if (!isPreview && !extIconUrl && linkAction !== 'none') onAction?.(linkAction);
          }}
          className={`relative overflow-hidden h-full ${maxW} ${visibilityClass} ${surf.className} flex ${
            pos === 'start' ? 'flex-row items-start gap-3.5 text-start' : `flex-col ${alignItems} ${alignText} gap-2.5`
          } ${linkAction !== 'none' && !isPreview ? 'cursor-pointer' : ''}`}
          style={surf.inline}
        >
          <BgImageLayer url={surf.bgImageUrl} overlayOpacity={surf.overlayOpacity} />
          <div className={`relative z-10 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconBoxCls}`} style={iconBoxInline}>
            <StudioDynamicIcon name={icon} className="h-5 w-5" />
          </div>
          <div className="relative z-10 min-w-0 space-y-1">
            <h3 className="text-sm font-extrabold">{title}</h3>
            {body && <p className={`text-xs leading-relaxed ${surf.mutedClass}`}>{body}</p>}
          </div>
        </div>
      );

      return extIconUrl && !isPreview ? (
        <a href={extIconUrl} target="_blank" rel="noopener noreferrer" className="block h-full">
          {iconBoxNode}
        </a>
      ) : (
        iconBoxNode
      );
    }

    /* ==================== CUSTOM CARD (ELEMENTOR CARD BUILDER) ==================== */
    case 'CustomCardBlock': {
      const variant = str(block.props.variant, 'vertical'); // vertical | horizontal | overlay
      const imageUrl = str(block.props.imageUrl);
      const imageHeightPx = Math.min(440, Math.max(96, num(block.props.imageHeightPx, 168)));
      const icon = str(block.props.icon);
      const kicker = str(block.props.kicker);
      const headline = str(block.props.headline, block.title);
      const body = str(block.props.body);
      const priceText = str(block.props.priceText);
      const metaText = str(block.props.metaText);
      const rating = Math.min(5, Math.max(0, Math.round(num(block.props.rating, 0))));
      const ctaLabel = str(block.props.ctaLabel);
      const ctaAction = str(block.props.ctaAction, 'search');
      const ctaVariant = str(block.props.ctaVariant, 'solid');
      const accent = block.style?.accentColor ? normalizeHex(block.style.accentColor, '#22A958') : undefined;

      if (variant === 'overlay') {
        const surf = buildSurfaceStyle(block.style, { skipPadding: true });
        const extCardUrl = !ctaLabel ? getSafeExternalUrl(ctaAction) : null;
        const overlayCard = (
          <article
            onClick={() => {
              if (!isPreview && !ctaLabel && !extCardUrl && ctaAction !== 'none') onAction?.(ctaAction);
            }}
            className={`group relative overflow-hidden h-full ${maxW} ${visibilityClass} ${surf.className} text-white flex flex-col justify-end ${
              !isPreview && !ctaLabel && ctaAction !== 'none' ? 'cursor-pointer' : ''
            }`}
            style={{
              ...surf.inline,
              minHeight: `${Math.max(imageHeightPx, block.style?.minHeight || 0)}px`,
            }}
          >
            <SafeImageBox
              url={imageUrl}
              alt={headline}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              fallbackClass="absolute inset-0 bg-gradient-to-br from-[#0F3A2B] to-[#1E9451]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/10 pointer-events-none" />
            <div className={`relative z-10 p-5 flex flex-col gap-1.5 ${alignItems} ${alignText}`}>
              {kicker && <span className="text-[11px] font-semibold text-white/80">{kicker}</span>}
              <h3 className="text-base sm:text-lg font-extrabold leading-snug text-balance" onDoubleClick={() => startInline('headline')}>
                {headline}
              </h3>
              {body && <p className="text-xs text-white/85 leading-relaxed line-clamp-2">{body}</p>}
              {(priceText || metaText || rating > 0) && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-white/90 tabular-nums">
                  {priceText && <span className="font-extrabold">{priceText}</span>}
                  {metaText && <span className="text-[11px] text-white/75">{metaText}</span>}
                  {rating > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-amber-300">
                      {Array.from({ length: rating }).map((_, i) => (
                        <Star key={i} className="h-3 w-3 fill-current" />
                      ))}
                    </span>
                  )}
                </div>
              )}
              {ctaLabel && ctaAction !== 'none' && (
                <div className="pt-2">
                  <ActionButton
                    action={ctaAction}
                    label={ctaLabel}
                    showArrow
                    isPreview={isPreview}
                    onAction={onAction}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-white px-4 py-1.5 text-xs font-extrabold text-[#111827] hover:bg-white/90 whitespace-nowrap"
                  />
                </div>
              )}
            </div>
          </article>
        );
        return extCardUrl && !isPreview ? (
          <a href={extCardUrl} target="_blank" rel="noopener noreferrer" className="block h-full">
            {overlayCard}
          </a>
        ) : (
          overlayCard
        );
      }

      const surf = buildSurfaceStyle(block.style, { skipPadding: true });
      const innerPad = block.style?.paddingPx
        ? { padding: `${block.style.paddingPx.top}px ${block.style.paddingPx.right}px ${block.style.paddingPx.bottom}px ${block.style.paddingPx.left}px` }
        : undefined;
      const isHoriz = variant === 'horizontal' && viewportOverride !== 'mobile';
      const btnCls =
        ctaVariant === 'outline'
          ? surf.tone.btnSecondary
          : surf.tone.btn;
      const btnInline: CSSProperties | undefined =
        accent && ctaVariant === 'solid' && !surf.isDarkSurface ? { backgroundColor: accent, color: '#FFFFFF' } : undefined;

      return (
        <article
          className={`relative overflow-hidden h-full ${maxW} ${visibilityClass} ${surf.className} flex ${
            isHoriz ? 'flex-col sm:flex-row items-stretch' : 'flex-col'
          }`}
          style={surf.inline}
        >
          <BgImageLayer url={surf.bgImageUrl} overlayOpacity={surf.overlayOpacity} />
          {imageUrl && (
            <div
              className={`relative z-10 overflow-hidden bg-[var(--surface)] shrink-0 ${isHoriz ? 'sm:w-2/5 min-h-[140px]' : 'w-full'}`}
              style={!isHoriz ? { height: `${imageHeightPx}px` } : undefined}
            >
              <SafeImageBox url={imageUrl} alt={headline} />
            </div>
          )}
          <div
            className={`relative z-10 flex-1 flex flex-col justify-between gap-3 ${innerPad ? '' : 'p-4'} ${alignText}`}
            style={innerPad}
          >
            <div className={`space-y-1.5 flex flex-col ${alignItems}`}>
              {icon && (
                <span
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-xl mb-0.5 ${
                    surf.isDarkSurface ? 'bg-white/15 text-white' : 'bg-[var(--primary)]/12 text-[var(--primary)]'
                  }`}
                  style={accent ? { color: accent } : undefined}
                >
                  <StudioDynamicIcon name={icon} className="h-4 w-4" />
                </span>
              )}
              {(kicker || rating > 0) && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  {kicker && (
                    <span className={`font-semibold ${surf.mutedClass}`} style={accent ? { color: accent } : undefined}>
                      {kicker}
                    </span>
                  )}
                  {kicker && rating > 0 && <span className="opacity-40" aria-hidden="true">·</span>}
                  {rating > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-amber-500">
                      {Array.from({ length: rating }).map((_, i) => (
                        <Star key={i} className="h-3 w-3 fill-current" />
                      ))}
                    </span>
                  )}
                </div>
              )}
              {editingKey === 'headline' && isSelected ? (
                <input
                  autoFocus
                  type="text"
                  value={headline}
                  onChange={(e) => onInlineChange?.(block.id, 'headline', e.target.value)}
                  onBlur={() => setEditingKey(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'Escape') setEditingKey(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full rounded bg-transparent text-sm font-extrabold outline-none ring-2 ring-[var(--primary)] px-1"
                />
              ) : (
                <h3 className="text-sm sm:text-base font-extrabold leading-snug text-balance" onDoubleClick={() => startInline('headline')}>
                  {headline}
                </h3>
              )}
              {body && <p className={`text-xs leading-relaxed ${surf.mutedClass}`}>{body}</p>}
            </div>

            {(priceText || metaText || (ctaLabel && ctaAction !== 'none')) && (
              <div className="space-y-2.5 pt-1">
                {(priceText || metaText) && (
                  <div className={`flex flex-wrap items-baseline gap-2 tabular-nums ${centered ? 'justify-center' : 'justify-between'}`}>
                    {priceText && (
                      <span className="text-sm font-extrabold" style={accent ? { color: accent } : undefined}>
                        {priceText}
                      </span>
                    )}
                    {metaText && <span className={`text-[11px] ${surf.mutedClass}`}>{metaText}</span>}
                  </div>
                )}
                {ctaLabel && ctaAction !== 'none' && (
                  <ActionButton
                    action={ctaAction}
                    label={ctaLabel}
                    showArrow
                    isPreview={isPreview}
                    onAction={onAction}
                    style={btnInline}
                    className={`inline-flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl px-4 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${btnCls}`}
                  />
                )}
              </div>
            )}
          </div>
        </article>
      );
    }

    /* ==================== PRICING CARD ==================== */
    case 'CustomPricingCardBlock': {
      const highlighted = Boolean(block.props.highlighted);
      const effectiveStyle: CmsBlockStyle | undefined =
        highlighted && (!block.style?.bgType || block.style.bgType === 'tone') && (!block.style?.bgTone || block.style.bgTone === 'plain')
          ? { ...block.style, borderWidth: 2, borderColor: block.style?.accentColor || '#22A958', shadow: 'md' }
          : block.style;
      const surf = buildSurfaceStyle(effectiveStyle);
      const name = str(block.props.name, 'پکیج جدید');
      const subtitle = str(block.props.subtitle);
      const price = str(block.props.price, '۰ تومان');
      const period = str(block.props.period);
      const badge = str(block.props.badge);
      const ctaLabel = str(block.props.ctaLabel, 'انتخاب');
      const ctaAction = str(block.props.ctaAction, 'search');
      const items = block.items || [];

      return (
        <article className={`relative overflow-hidden h-full ${maxW} ${visibilityClass} ${surf.className} flex flex-col justify-between gap-4`} style={surf.inline}>
          <BgImageLayer url={surf.bgImageUrl} overlayOpacity={surf.overlayOpacity} />
          <div className={`relative z-10 space-y-3 ${alignText}`}>
            <div>
              {badge && (
                <div className={`text-[11px] font-bold mb-1 ${surf.isDarkSurface ? 'text-white/90' : 'text-[var(--primary)]'}`}>
                  {badge}
                </div>
              )}
              <h3 className="text-base font-extrabold">{name}</h3>
              {subtitle && <p className={`text-xs mt-0.5 ${surf.mutedClass}`}>{subtitle}</p>}
            </div>
            <div className="py-1 border-y border-current/10 tabular-nums">
              <span className="text-xl sm:text-2xl font-extrabold">{price}</span>
              {period && <span className={`ms-1.5 text-xs ${surf.mutedClass}`}>{period}</span>}
            </div>
            <ul className="space-y-2 text-xs text-start">
              {items.map((it) => (
                <li key={it.id} className="flex items-start gap-2">
                  <CheckCircle2 className={`h-4 w-4 shrink-0 mt-0.5 ${surf.isDarkSurface ? 'text-white' : 'text-[var(--primary)]'}`} />
                  <span>{it.title}</span>
                </li>
              ))}
            </ul>
          </div>
          {ctaLabel && ctaAction !== 'none' && (
            <ActionButton
              action={ctaAction}
              label={ctaLabel}
              isPreview={isPreview}
              onAction={onAction}
              className={`relative z-10 inline-flex min-h-[40px] w-full items-center justify-center rounded-xl px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                highlighted ? surf.tone.btn : surf.tone.btnSecondary
              }`}
            />
          )}
        </article>
      );
    }

    /* ==================== TESTIMONIAL ==================== */
    case 'CustomTestimonialBlock': {
      const surf = buildSurfaceStyle(block.style);
      const quote = str(block.props.quote);
      const author = str(block.props.author, 'کاربر سایت');
      const role = str(block.props.role);
      const avatarUrl = str(block.props.avatarUrl);
      const rating = Math.min(5, Math.max(0, Math.round(num(block.props.rating, 5))));

      return (
        <blockquote className={`relative overflow-hidden h-full ${maxW} ${visibilityClass} ${surf.className} flex flex-col justify-between gap-4`} style={surf.inline}>
          <BgImageLayer url={surf.bgImageUrl} overlayOpacity={surf.overlayOpacity} />
          <div className="relative z-10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <Quote className={`h-5 w-5 opacity-40`} />
              {rating > 0 && (
                <div className="inline-flex items-center gap-0.5 text-amber-500">
                  {Array.from({ length: rating }).map((_, i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-current" />
                  ))}
                </div>
              )}
            </div>
            <p className="text-xs sm:text-sm leading-relaxed">{quote}</p>
          </div>
          <footer className="relative z-10 flex items-center gap-2.5 pt-2 border-t border-current/10">
            <div className="h-9 w-9 rounded-full overflow-hidden bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center text-xs font-extrabold shrink-0">
              {avatarUrl && isSafeMediaUrl(avatarUrl) ? (
                <SafeImageBox url={avatarUrl} alt={author} />
              ) : (
                author.slice(0, 1)
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold truncate">{author}</div>
              {role && <div className={`text-[11px] truncate ${surf.mutedClass}`}>{role}</div>}
            </div>
          </footer>
        </blockquote>
      );
    }

    /* ==================== SPACER ==================== */
    case 'CustomSpacerBlock': {
      const h = Math.min(240, Math.max(8, num(block.props.heightPx, 32)));
      return (
        <div
          aria-hidden="true"
          className={`w-full ${visibilityClass} ${isPreview ? 'border border-dashed border-[var(--line)] rounded-lg flex items-center justify-center text-[10px] text-[var(--mut)]' : ''}`}
          style={{ height: `${h}px` }}
        >
          {isPreview ? `${h}px` : null}
        </div>
      );
    }

    /* ==================== EXISTING SECTION BLOCKS (UPGRADED) ==================== */
    case 'CustomNoticeBlock': {
      const surf = buildSurfaceStyle(block.style);
      const text = str(block.props.text);
      const ctaLabel = str(block.props.ctaLabel);
      const ctaAction = str(block.props.ctaAction, 'search');
      return (
        <section className={`relative overflow-hidden ${maxW} ${visibilityClass} ${surf.className} flex flex-wrap items-center ${centered ? 'justify-center text-center' : 'justify-between'} gap-3`} style={surf.inline}>
          <BgImageLayer url={surf.bgImageUrl} overlayOpacity={surf.overlayOpacity} />
          <p className="relative z-10 text-xs sm:text-sm font-bold leading-relaxed">{text || block.title}</p>
          {ctaLabel && ctaAction !== 'none' && (
            <ActionButton
              action={ctaAction}
              label={ctaLabel}
              showArrow
              isPreview={isPreview}
              onAction={onAction}
              className={`relative z-10 inline-flex min-h-[36px] items-center gap-1 rounded-xl px-4 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${surf.tone.btn}`}
            />
          )}
        </section>
      );
    }

    case 'CustomBannerBlock': {
      const surf = buildSurfaceStyle(block.style, { skipPadding: true });
      const kicker = str(block.props.kicker);
      const headline = str(block.props.headline, block.title);
      const body = str(block.props.body);
      const ctaLabel = str(block.props.ctaLabel);
      const ctaAction = str(block.props.ctaAction, 'search');
      const imageUrl = str(block.props.imageUrl);
      const innerPad = block.style?.paddingPx
        ? { padding: `${block.style.paddingPx.top}px ${block.style.paddingPx.right}px ${block.style.paddingPx.bottom}px ${block.style.paddingPx.left}px` }
        : undefined;
      return (
        <section className={`relative overflow-hidden ${maxW} ${visibilityClass} ${surf.className}`} style={surf.inline}>
          {imageUrl && isSafeMediaUrl(imageUrl) ? (
            <>
              <img src={imageUrl} alt={headline} referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover opacity-30 pointer-events-none" />
              <div className={`absolute inset-0 pointer-events-none ${surf.isDarkSurface ? 'bg-gradient-to-l from-black/75 via-black/45 to-black/25' : 'bg-gradient-to-l from-white/92 via-white/80 to-white/55 dark:from-[#14171C]/92 dark:via-[#14171C]/80 dark:to-[#14171C]/55'}`} />
            </>
          ) : (
            <BgImageLayer url={surf.bgImageUrl} overlayOpacity={surf.overlayOpacity} />
          )}
          <div className={`relative z-10 ${innerPad ? '' : getPaddingClass(block.style?.padding)} flex flex-col gap-3 ${centered ? 'items-center text-center mx-auto max-w-2xl' : 'items-start max-w-2xl'}`} style={innerPad}>
            {kicker && <span className={`text-xs font-semibold ${surf.mutedClass}`}>{kicker}</span>}
            <h2 className="text-xl sm:text-2xl font-extrabold leading-snug text-balance">{headline}</h2>
            {body && <p className={`text-xs sm:text-sm leading-relaxed ${surf.mutedClass}`}>{body}</p>}
            {ctaLabel && ctaAction !== 'none' && (
              <ActionButton
                action={ctaAction}
                label={ctaLabel}
                showArrow
                isPreview={isPreview}
                onAction={onAction}
                className={`mt-1 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${surf.tone.btn}`}
              />
            )}
          </div>
        </section>
      );
    }

    case 'CustomSplitBlock': {
      const surf = buildSurfaceStyle(block.style, { skipPadding: true });
      const kicker = str(block.props.kicker);
      const headline = str(block.props.headline, block.title);
      const body = str(block.props.body);
      const ctaLabel = str(block.props.ctaLabel);
      const ctaAction = str(block.props.ctaAction, 'search');
      const imageUrl = str(block.props.imageUrl, '/src/assets/images/provider_skincare_facial_1797239265278.jpg');
      const imageFirst = str(block.props.imageSide) === 'start';
      const innerPad = block.style?.paddingPx
        ? { padding: `${block.style.paddingPx.top}px ${block.style.paddingPx.right}px ${block.style.paddingPx.bottom}px ${block.style.paddingPx.left}px` }
        : undefined;
      return (
        <section className={`overflow-hidden ${maxW} ${visibilityClass} ${surf.className} grid ${viewportOverride === 'mobile' ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'} items-stretch`} style={surf.inline}>
          <div className={`${viewportOverride === 'mobile' ? '' : 'lg:col-span-6'} ${innerPad ? '' : getPaddingClass(block.style?.padding)} flex flex-col justify-center gap-3 ${imageFirst && viewportOverride !== 'mobile' ? 'lg:order-2' : 'lg:order-1'}`} style={innerPad}>
            {kicker && <span className={`text-xs font-semibold ${surf.mutedClass}`}>{kicker}</span>}
            <h2 className="text-lg sm:text-2xl font-extrabold leading-snug text-balance">{headline}</h2>
            {body && <p className={`text-xs sm:text-sm leading-relaxed ${surf.mutedClass}`}>{body}</p>}
            {ctaLabel && ctaAction !== 'none' && (
              <div className="pt-1">
                <ActionButton
                  action={ctaAction}
                  label={ctaLabel}
                  showArrow
                  isPreview={isPreview}
                  onAction={onAction}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${surf.tone.btn}`}
                />
              </div>
            )}
          </div>
          <div className={`${viewportOverride === 'mobile' ? 'h-[180px]' : 'lg:col-span-6 min-h-[200px] sm:min-h-[260px]'} bg-[var(--surface)] ${imageFirst && viewportOverride !== 'mobile' ? 'lg:order-1' : 'lg:order-2'}`}>
            <SafeImageBox url={imageUrl} alt={headline} />
          </div>
        </section>
      );
    }

    case 'CustomFeatureGridBlock': {
      const surf = buildSurfaceStyle(block.style);
      const heading = str(block.props.heading, block.title);
      const subtitle = str(block.props.subtitle);
      const items = block.items || [];
      return (
        <section className={`relative overflow-hidden ${maxW} ${visibilityClass} ${surf.className} space-y-5`} style={surf.inline}>
          <BgImageLayer url={surf.bgImageUrl} overlayOpacity={surf.overlayOpacity} />
          <div className={`relative z-10 ${centered ? 'text-center mx-auto max-w-xl' : ''}`}>
            <h2 className="text-base sm:text-xl font-extrabold">{heading}</h2>
            {subtitle && <p className={`mt-1 text-xs sm:text-sm ${surf.mutedClass}`}>{subtitle}</p>}
          </div>
          <div className={`relative z-10 grid gap-4 ${viewportOverride === 'mobile' ? 'grid-cols-1' : items.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : items.length >= 4 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'}`}>
            {items.map((it) => (
              <div key={it.id} className={`${surf.tone.subCard} rounded-xl p-4 space-y-2 ${centered ? 'text-center' : ''}`}>
                <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${surf.isDarkSurface ? 'bg-white/15 text-white' : 'bg-[var(--primary)]/12 text-[var(--primary)]'}`}>
                  <StudioDynamicIcon name={it.icon} className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold">{it.title}</h3>
                <p className={`text-xs leading-relaxed ${surf.mutedClass}`}>{it.body}</p>
              </div>
            ))}
          </div>
        </section>
      );
    }

    case 'CustomStatsBlock': {
      const surf = buildSurfaceStyle(block.style);
      const heading = str(block.props.heading);
      const items = block.items || [];
      return (
        <section className={`relative overflow-hidden ${maxW} ${visibilityClass} ${surf.className} space-y-4`} style={surf.inline}>
          <BgImageLayer url={surf.bgImageUrl} overlayOpacity={surf.overlayOpacity} />
          {heading && <h2 className={`relative z-10 text-base sm:text-lg font-extrabold ${centered ? 'text-center' : ''}`}>{heading}</h2>}
          <div className={`relative z-10 grid grid-cols-2 gap-4 ${viewportOverride === 'mobile' ? '' : items.length <= 2 ? 'sm:grid-cols-2' : items.length === 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
            {items.map((it) => (
              <div key={it.id} className={`py-2 ${centered ? 'text-center' : ''}`}>
                <div className="text-2xl sm:text-3xl font-extrabold tabular-nums">{it.title}</div>
                <div className={`mt-1 text-xs leading-snug ${surf.mutedClass}`}>{it.body}</div>
              </div>
            ))}
          </div>
        </section>
      );
    }

    case 'CustomCtaBlock': {
      const surf = buildSurfaceStyle(block.style);
      const headline = str(block.props.headline, block.title);
      const body = str(block.props.body);
      const ctaLabel = str(block.props.ctaLabel);
      const ctaAction = str(block.props.ctaAction, 'search');
      const secondaryLabel = str(block.props.secondaryLabel);
      const secondaryAction = str(block.props.secondaryAction, 'none');
      return (
        <section className={`relative overflow-hidden ${maxW} ${visibilityClass} ${surf.className} flex flex-col gap-3 ${centered || viewportOverride === 'mobile' ? 'items-center text-center' : 'items-start sm:flex-row sm:items-center sm:justify-between'}`} style={surf.inline}>
          <BgImageLayer url={surf.bgImageUrl} overlayOpacity={surf.overlayOpacity} />
          <div className="relative z-10 space-y-1.5 max-w-xl">
            <h2 className="text-lg sm:text-2xl font-extrabold text-balance">{headline}</h2>
            {body && <p className={`text-xs sm:text-sm leading-relaxed ${surf.mutedClass}`}>{body}</p>}
          </div>
          <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1 shrink-0">
            {ctaLabel && ctaAction !== 'none' && (
              <ActionButton
                action={ctaAction}
                label={ctaLabel}
                showArrow
                isPreview={isPreview}
                onAction={onAction}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${surf.tone.btn}`}
              />
            )}
            {secondaryLabel && secondaryAction !== 'none' && (
              <ActionButton
                action={secondaryAction}
                label={secondaryLabel}
                isPreview={isPreview}
                onAction={onAction}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${surf.tone.btnSecondary}`}
              />
            )}
          </div>
        </section>
      );
    }

    case 'CustomFaqBlock': {
      const surf = buildSurfaceStyle(block.style);
      const heading = str(block.props.heading, block.title);
      const items = block.items || [];
      return (
        <section className={`relative overflow-hidden ${maxW} ${visibilityClass} ${surf.className} space-y-4`} style={surf.inline}>
          <BgImageLayer url={surf.bgImageUrl} overlayOpacity={surf.overlayOpacity} />
          <h2 className={`relative z-10 text-base sm:text-xl font-extrabold ${centered ? 'text-center' : ''}`}>{heading}</h2>
          <div className={`relative z-10 divide-y ${surf.isDarkSurface ? 'divide-white/15' : 'divide-[var(--line)]'}`}>
            {items.map((it) => {
              const isOpen = openFaqId === it.id;
              return (
                <div key={it.id} className="py-3 first:pt-1 last:pb-1">
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? null : it.id)}
                    className="flex w-full items-center justify-between gap-3 text-start text-xs sm:text-sm font-bold"
                  >
                    <span>{it.title}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen && <p className={`mt-2 text-xs sm:text-sm leading-relaxed ${surf.mutedClass}`}>{it.body}</p>}
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    case 'CustomDividerBlock':
    default: {
      const showLine = block.props.showLine !== false;
      const label = str(block.props.label);
      const lineStyle = block.style?.borderStyle || 'solid';
      const lineColor = block.style?.borderColor ? normalizeHex(block.style.borderColor, '#E3E6EC') : 'var(--line)';
      const lineCss: CSSProperties = { borderTopWidth: '1px', borderTopStyle: lineStyle, borderTopColor: lineColor };
      return (
        <div
          className={`flex items-center gap-3 py-3 ${maxW} ${visibilityClass}`}
          style={{
            marginTop: block.style?.marginPx?.top ? `${block.style.marginPx.top}px` : undefined,
            marginBottom: block.style?.marginPx?.bottom ? `${block.style.marginPx.bottom}px` : undefined,
          }}
        >
          {showLine && <div className="flex-1" style={lineCss} />}
          {label && <span className="text-xs font-medium text-[var(--mut)] whitespace-nowrap">{label}</span>}
          {showLine && <div className="flex-1" style={lineCss} />}
        </div>
      );
    }
  }
}
