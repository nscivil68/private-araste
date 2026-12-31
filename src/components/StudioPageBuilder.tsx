import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  AlignRight,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BadgePercent,
  BarChart3,
  Bell,
  BookmarkPlus,
  Box,
  ChevronDown,
  ChevronLeft,
  ClipboardList,
  Columns2,
  Copy,
  CornerRightUp,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  FileJson,
  FilePlus2,
  GalleryHorizontalEnd,
  GitCommitHorizontal,
  Globe,
  Grid2x2,
  GripVertical,
  Heading,
  HelpCircle,
  History,
  Image as ImageIcon,
  Images,
  Inbox,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  ListOrdered,
  Megaphone,
  Minus,
  Monitor,
  Moon,
  MousePointerClick,
  MoveVertical,
  Palette,
  PanelTop,
  PlayCircle,
  Puzzle,
  Plus,
  Quote,
  RectangleHorizontal,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Tablet,
  Timer,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  BUILTIN_BLOCK_META,
  cloneBlockWithFreshIds,
  collectBlockTypes,
  CONTAINER_PRESETS,
  countBlocksInTree,
  createContainerFromPreset,
  createDefaultBuiltinBlock,
  createDefaultCustomBlock,
  CUSTOM_WIDGET_CATALOG,
  deleteBlockById,
  duplicateBlockById,
  extractBlockById,
  findBlockById,
  findParentBlockId,
  getBlockDepth,
  insertBlockAt,
  isContainerBlock,
  isCustomBlock,
  isDescendantBlock,
  MAX_BUILDER_DEPTH,
  MAX_BUILDER_NODES,
  moveSiblingBlock,
  normalizeHex,
  normalizeTreeOrders,
  shiftHexBrightness,
  STUDIO_SECTION_TEMPLATES,
  updateBlockById,
  type ContainerPresetId,
  type WidgetCategory,
} from '../lib/studioHelpers';
import {
  getSystemTemplateMeta,
  isSlotBlock,
  resolveGlobalWidgetBlock,
  SLOT_BLOCK_META,
  STUDIO_PREVIEW_DYNAMIC_CONTEXT,
  STUDIO_SYSTEM_TEMPLATES,
  type StudioDynamicContext,
} from '../lib/studioProCatalog';
import { activePluginWidgetTypes } from '../lib/studioPluginCatalog';
import { toPersianDigits } from '../shared/fa';
import type {
  CmsBlock,
  CmsBlockStyle,
  CmsBlockType,
  CmsCustomPage,
  CmsHomeConfig,
  StudioConfig,
  StudioMediaAsset,
  StudioPopup,
  StudioSavedTemplate,
  StudioSystemTemplate,
  StudioSystemTemplateKey,
  StudioThemeConfig,
} from '../shared/types';
import { getColSpanClass, StudioBlockRenderer } from './StudioBlockRenderer';
import { StudioBrandLogo } from './StudioBrandLogo';
import { StudioPluginManagerModal } from './StudioPluginManagerModal';
import { StudioElementInspector, StudioSiteSettingsPanel, type ActionOption } from './StudioInspectorPanel';
import { ProSlotCanvasPreview } from './StudioProInspector';
import {
  CanvasContextMenu,
  CommandFinderModal,
  FormSubmissionsModal,
  JsonExportImportModal,
  PopupSettingsModal,
  RevisionHistoryModal,
  ThemeBuilderHubModal,
  type CanvasContextMenuState,
} from './StudioProModals';

export interface StudioPageBuilderProps {
  cmsHome: CmsHomeConfig;
  customPages: CmsCustomPage[];
  studio: StudioConfig;
  initialTarget?: string; // 'home' or page.id
  isDark?: boolean;
  onToggleTheme?: () => void;
  onExitBuilder?: () => void;
  onPublished: (msg: string) => void;
  onNotice?: (msg: string) => void;
  onError: (msg: string) => void;
  onPreviewLive: (target: 'home' | string) => void;
  onPageCreated?: (page: CmsCustomPage) => void;
  onStudioChanged?: (refreshHome?: boolean) => void;
}

type DragPayload =
  | { kind: 'widget'; type: CmsBlockType; builtin?: boolean }
  | { kind: 'node'; id: string };

interface DropTarget {
  parentId: string | null;
  index: number;
}

const WIDGET_CATEGORY_LABELS: { id: WidgetCategory; label: string }[] = [
  { id: 'layout', label: 'ساختار و چیدمان' },
  { id: 'pro', label: 'المان‌های پرو (Pro)' },
  { id: 'basic', label: 'المان‌های پایه' },
  { id: 'cards', label: 'کارت‌ها' },
  { id: 'sections', label: 'بلوک‌های آماده' },
];

function WidgetCatalogIcon({ name, className = 'h-4 w-4' }: { name: string; className?: string }) {
  switch (name) {
    case 'LayoutGrid':
      return <LayoutGrid className={className} />;
    case 'MoveVertical':
      return <MoveVertical className={className} />;
    case 'Minus':
      return <Minus className={className} />;
    case 'Heading':
      return <Heading className={className} />;
    case 'AlignRight':
      return <AlignRight className={className} />;
    case 'Image':
      return <ImageIcon className={className} />;
    case 'MousePointerClick':
      return <MousePointerClick className={className} />;
    case 'Box':
      return <Box className={className} />;
    case 'CreditCard':
      return <CreditCard className={className} />;
    case 'BadgePercent':
      return <BadgePercent className={className} />;
    case 'Quote':
      return <Quote className={className} />;
    case 'RectangleHorizontal':
      return <RectangleHorizontal className={className} />;
    case 'Columns2':
      return <Columns2 className={className} />;
    case 'Grid2x2':
      return <Grid2x2 className={className} />;
    case 'BarChart3':
      return <BarChart3 className={className} />;
    case 'Megaphone':
      return <Megaphone className={className} />;
    case 'HelpCircle':
      return <HelpCircle className={className} />;
    case 'Bell':
      return <Bell className={className} />;
    case 'ClipboardList':
      return <ClipboardList className={className} />;
    case 'Timer':
      return <Timer className={className} />;
    case 'PanelTop':
      return <PanelTop className={className} />;
    case 'Images':
      return <Images className={className} />;
    case 'GalleryHorizontalEnd':
      return <GalleryHorizontalEnd className={className} />;
    case 'ListOrdered':
      return <ListOrdered className={className} />;
    case 'RefreshCw':
      return <RefreshCw className={className} />;
    case 'GitCommitHorizontal':
      return <GitCommitHorizontal className={className} />;
    case 'PlayCircle':
      return <PlayCircle className={className} />;
    case 'Share2':
      return <Share2 className={className} />;
    case 'SlidersHorizontal':
      return <SlidersHorizontal className={className} />;
    default:
      return <Box className={className} />;
  }
}

function getSubtreeHeight(block: CmsBlock): number {
  if (!block.children || block.children.length === 0) return 1;
  let maxChild = 0;
  for (const ch of block.children) {
    const h = getSubtreeHeight(ch);
    if (h > maxChild) maxChild = h;
  }
  return 1 + maxChild;
}

function getBlockLabel(block: CmsBlock): string {
  if (block.title?.trim()) return block.title.trim();
  const customMeta = CUSTOM_WIDGET_CATALOG.find((w) => w.type === block.type);
  if (customMeta) return customMeta.label;
  return SLOT_BLOCK_META[block.type]?.label || BUILTIN_BLOCK_META[block.type]?.label || block.type;
}

function BuiltinBlockPreview({
  block,
  heroHeadline,
  heroSubheadline,
  viewport,
}: {
  block: CmsBlock;
  heroHeadline: string;
  heroSubheadline: string;
  viewport: 'desktop' | 'tablet' | 'mobile';
}) {
  const subtitle = typeof block.props.subtitle === 'string' ? block.props.subtitle : '';
  const maxItems = typeof block.props.maxItems === 'number' ? block.props.maxItems : 6;
  const isMobile = viewport === 'mobile';

  switch (block.type) {
    case 'HeroBlock':
      return (
        <div className={`grid gap-4 items-stretch ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
          <div className={`${isMobile ? '' : 'col-span-6'} space-y-2.5`}>
            <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[var(--tray)] p-2.5">
              {['رزرو نوبت', 'پوست و زیبایی', 'آراسته‌کلاب'].map((t) => (
                <div
                  key={t}
                  className="rounded-xl bg-[var(--card)] py-5 text-center text-[11px] font-bold text-[var(--ink)] border border-[var(--line)]"
                >
                  {t}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {['فروشگاه', 'اعزام سیار', 'نوبت‌ها', 'بیشتر'].map((t) => (
                <div key={t} className="rounded-xl bg-[var(--tray)] py-3 text-center text-[10px] font-semibold text-[var(--mut)]">
                  {t}
                </div>
              ))}
            </div>
          </div>
          <div
            className={`${
              isMobile ? '' : 'col-span-6'
            } relative overflow-hidden rounded-2xl bg-[var(--primary)] text-white p-5 flex flex-col justify-end min-h-[168px]`}
          >
            <img
              src="/src/assets/images/hero_beauty_clinic_1797239264627.jpg"
              alt={heroHeadline}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover opacity-30"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent" />
            <div className="relative z-10 space-y-1">
              <div className="text-sm sm:text-base font-extrabold leading-snug">{heroHeadline}</div>
              <div className="text-[11px] text-white/85 line-clamp-2">{heroSubheadline}</div>
            </div>
          </div>
        </div>
      );

    case 'StoriesBlock':
      return (
        <div className="space-y-2">
          <div className="text-xs font-bold text-[var(--mut)]">{block.title}</div>
          <div className="flex gap-3 overflow-hidden">
            {['کلینیک آوا', 'سالن ماه‌رخ', 'گالری روژا', 'پیشنهاد ویژه', 'لیزر تخصصی'].map((s) => (
              <div key={s} className="flex flex-col items-center gap-1 shrink-0">
                <div className="h-12 w-12 rounded-full border-2 border-[var(--primary)] bg-[var(--tray)]" />
                <span className="text-[10px] text-[var(--mut)]">{s}</span>
              </div>
            ))}
          </div>
        </div>
      );

    case 'CategoryGridBlock':
      return (
        <div className="space-y-2.5">
          <div className="text-sm font-extrabold text-[var(--ink)]">{block.title}</div>
          <div className={`grid gap-2.5 ${isMobile ? 'grid-cols-3' : 'grid-cols-6'}`}>
            {['پوست و فیشال', 'لیزر مو', 'مو و رنگ', 'ماساژ', 'ناخن', 'پیرایش'].map((c) => (
              <div key={c} className="flex flex-col items-center gap-1">
                <div className="h-11 w-11 rounded-full bg-[var(--tray)]" />
                <span className="text-[10px] font-semibold text-[var(--mut)] truncate max-w-full">{c}</span>
              </div>
            ))}
          </div>
        </div>
      );

    case 'FeaturedProvidersBlock':
      return (
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="text-sm font-extrabold text-[var(--ink)]">{block.title}</div>
              {subtitle && <div className="text-[11px] text-[var(--mut)]">{subtitle}</div>}
            </div>
            <span className="text-[10px] text-[var(--mut)] tabular-nums">حداکثر {toPersianDigits(maxItems)} مرکز</span>
          </div>
          <div className={`grid gap-3 ${isMobile ? 'grid-cols-1' : 'grid-cols-3'}`}>
            {['کلینیک پوست آوا', 'سالن زیبایی ماه‌رخ', 'آکادمی مراقبت سارا'].map((p) => (
              <div key={p} className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-3 space-y-2">
                <div className="h-16 rounded-lg bg-[var(--tray)]" />
                <div className="text-xs font-bold text-[var(--ink)]">{p}</div>
                <div className="text-[10px] text-[var(--mut)]">تأییدشده · امتیاز ۴.۹</div>
              </div>
            ))}
          </div>
        </div>
      );

    case 'OfferCarouselBlock':
      return (
        <div className={`grid gap-3 ${isMobile ? 'grid-cols-1' : 'grid-cols-2'}`}>
          <div className="rounded-2xl snapp-banner-green text-white p-4">
            <div className="text-xs font-extrabold">اعزام متخصص به محل شما</div>
            <div className="text-[10px] text-white/85 mt-1">زیبایی و مراقبت، بدون خروج از منزل</div>
          </div>
          <div className="rounded-2xl snapp-banner-blue text-white p-4">
            <div className="text-xs font-extrabold">فروشگاه مراقبت پوست و مو</div>
            <div className="text-[10px] text-white/85 mt-1">خرید مطمئن محصولات تخصصی از فروشندگان معتبر</div>
          </div>
        </div>
      );

    case 'ProductsRailBlock':
      return (
        <div className="space-y-2.5">
          <div>
            <div className="text-sm font-extrabold text-[var(--ink)]">{block.title}</div>
            {subtitle && <div className="text-[11px] text-[var(--mut)]">{subtitle}</div>}
          </div>
          <div className={`grid gap-2.5 ${isMobile ? 'grid-cols-2' : 'grid-cols-3'}`}>
            {['سرم ویتامین C', 'ضدآفتاب بی‌رنگ', 'پکیج روتین شب'].slice(0, isMobile ? 2 : 3).map((pr) => (
              <div key={pr} className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-2.5">
                <div className="h-12 rounded-lg bg-[var(--tray)] mb-1.5" />
                <div className="text-[11px] font-bold text-[var(--ink)] truncate">{pr}</div>
              </div>
            ))}
          </div>
        </div>
      );

    case 'ClubRewardsBlock':
      return (
        <div className="space-y-2.5">
          <div className="text-sm font-extrabold text-[var(--ink)]">{block.title}</div>
          <div className={`grid gap-2.5 ${isMobile ? 'grid-cols-1' : 'grid-cols-3'}`}>
            {['۱۵۰ هزار تومان', '۳۰۰ هزار تومان', '۵۰۰ هزار تومان'].map((v) => (
              <div key={v} className="rounded-xl border border-[var(--line)] bg-[#FEF3D1]/60 dark:bg-[#3A2D12]/40 p-3 text-center">
                <div className="text-xs font-extrabold text-[var(--ink)]">{v}</div>
                <div className="text-[10px] text-[var(--mut)] mt-0.5">کد تخفیف باشگاه</div>
              </div>
            ))}
          </div>
        </div>
      );

    case 'MapNearbyBlock':
      return (
        <div className="space-y-2">
          <div className="text-sm font-extrabold text-[var(--ink)]">{block.title}</div>
          <div className="h-28 rounded-2xl bg-[var(--tray)] border border-[var(--line)] flex items-center justify-center text-xs text-[var(--mut)]">
            پیش‌نمایش نقشه تعاملی مراکز اطراف کاربر
          </div>
        </div>
      );

    case 'ProviderCtaBlock':
    default:
      return (
        <div className="rounded-2xl pro-hero-gradient text-white p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-extrabold">
              {typeof block.props.headline === 'string' && block.props.headline
                ? block.props.headline
                : 'با آراسته‌پرو، مدیریت سالن را حرفه‌ای کن!'}
            </div>
            <div className="text-[11px] text-white/85 mt-0.5">
              {typeof block.props.subline === 'string' && block.props.subline
                ? block.props.subline
                : 'تقویم آنلاین شمسی، پرونده مشتریان و ۶ ماه اشتراک رایگان'}
            </div>
          </div>
          <span className="rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-[#072A2B]">
            {typeof block.props.ctaLabel === 'string' && block.props.ctaLabel ? block.props.ctaLabel : 'ثبت‌نام کنید'}
          </span>
        </div>
      );
  }
}

export function StudioPageBuilder({
  cmsHome,
  customPages,
  studio,
  initialTarget = 'home',
  isDark = false,
  onToggleTheme,
  onExitBuilder,
  onPublished,
  onNotice,
  onError,
  onPreviewLive,
  onPageCreated,
  onStudioChanged,
}: StudioPageBuilderProps) {
  const [target, setTarget] = useState<string>(initialTarget);
  const [createdPages, setCreatedPages] = useState<CmsCustomPage[]>([]);
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [panelTab, setPanelTab] = useState<'widgets' | 'edit' | 'site' | 'layers'>('widgets');
  const [editSubTab, setEditSubTab] = useState<'content' | 'style' | 'advanced'>('content');
  const [mobilePane, setMobilePane] = useState<'panel' | 'canvas'>('canvas');
  const [cleanPreview, setCleanPreview] = useState(false);
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [widgetQuery, setWidgetQuery] = useState('');
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [collapsedNavIds, setCollapsedNavIds] = useState<Record<string, boolean>>({});
  const [presetPickerOpen, setPresetPickerOpen] = useState(false);

  // Media library, templates, system templates & popups synced cleanly without resetting unsaved page edits
  const [mediaLibrary, setMediaLibrary] = useState<StudioMediaAsset[]>(() => studio.media || []);
  const [savedTemplates, setSavedTemplates] = useState<StudioSavedTemplate[]>(() => studio.templates || []);
  const [localPopups, setLocalPopups] = useState<StudioPopup[]>(() => studio.popups || []);
  const [localSysTemplates, setLocalSysTemplates] = useState<Partial<Record<StudioSystemTemplateKey, StudioSystemTemplate>>>(
    () => studio.systemTemplates || {}
  );

  // Elementor Pro tools & clipboard
  const [hubOpen, setHubOpen] = useState(false);
  const [pluginsOpen, setPluginsOpen] = useState(false);
  const [finderOpen, setFinderOpen] = useState(false);
  const [revisionsOpen, setRevisionsOpen] = useState(false);
  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [submissionsOpen, setSubmissionsOpen] = useState(false);
  const [popupModalState, setPopupModalState] = useState<{ open: boolean; popup: StudioPopup | null }>({
    open: false,
    popup: null,
  });
  const [contextMenu, setContextMenu] = useState<CanvasContextMenuState | null>(null);
  const [clipboardBlock, setClipboardBlock] = useState<CmsBlock | null>(null);
  const [clipboardStyle, setClipboardStyle] = useState<CmsBlockStyle | null>(null);

  // Theme / site identity draft
  const [themeDraft, setThemeDraft] = useState<StudioThemeConfig>(studio.theme);
  const [enablePromoBanner, setEnablePromoBanner] = useState<boolean>(studio.features.enablePromoBanner);
  const [themeDirty, setThemeDirty] = useState(false);
  const [themeSaving, setThemeSaving] = useState(false);

  // Page blocks & home copy draft
  const [heroHeadline, setHeroHeadline] = useState(cmsHome.heroHeadline);
  const [heroSubheadline, setHeroSubheadline] = useState(cmsHome.heroSubheadline);
  const [promoBannerText, setPromoBannerText] = useState(cmsHome.promoBannerText);
  const [blocks, setBlocks] = useState<CmsBlock[]>(() => normalizeTreeOrders([...cmsHome.blocks].sort((a, b) => a.order - b.order)));
  const [history, setHistory] = useState<CmsBlock[][]>([]);
  const [future, setFuture] = useState<CmsBlock[][]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Selection, hover & insertion target
  const [selectedId, setSelectedId] = useState<string | null>(() => cmsHome.blocks[0]?.id ?? null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [explicitInsertParentId, setExplicitInsertParentId] = useState<string | null>(null);
  const [dragPayload, setDragPayload] = useState<DragPayload | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);

  // Modals
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templatesTab, setTemplatesTab] = useState<'ready' | 'mine'>('ready');
  const [confirmDeleteTplId, setConfirmDeleteTplId] = useState<string | null>(null);
  const [saveTemplateBlock, setSaveTemplateBlock] = useState<CmsBlock | null>(null);
  const [saveTemplateName, setSaveTemplateName] = useState('');
  const [saveTemplateCat, setSaveTemplateCat] = useState('قالب‌های من');
  const [savingTemplate, setSavingTemplate] = useState(false);

  const [newPageOpen, setNewPageOpen] = useState(false);
  const [newPageTitle, setNewPageTitle] = useState('');
  const [newPageSlug, setNewPageSlug] = useState('');
  const [newPageDesc, setNewPageDesc] = useState('');
  const [newPageInNav, setNewPageInNav] = useState(false);
  const [newPageInFooter, setNewPageInFooter] = useState(true);
  const [newPagePublished, setNewPagePublished] = useState(true);
  const [creatingPage, setCreatingPage] = useState(false);

  const lastEditSnapshotRef = useRef<number>(0);

  const allPages = useMemo(() => {
    const map = new Map<string, CmsCustomPage>();
    for (const p of customPages) map.set(p.id, p);
    for (const p of createdPages) {
      if (!map.has(p.id)) map.set(p.id, p);
    }
    return Array.from(map.values());
  }, [customPages, createdPages]);

  const activeSysKey = target.startsWith('tpl:') ? (target.slice(4) as StudioSystemTemplateKey) : null;
  const activeSysMeta = useMemo(() => (activeSysKey ? getSystemTemplateMeta(activeSysKey) || null : null), [activeSysKey]);
  const activeSysSaved = activeSysKey ? localSysTemplates[activeSysKey] || null : null;
  const activePopup = useMemo(
    () => (target.startsWith('popup:') ? localPopups.find((p) => p.id === target.slice(6)) || null : null),
    [target, localPopups]
  );
  const activeGlobalTpl = useMemo(
    () => (target.startsWith('global:') ? savedTemplates.find((t) => t.id === target.slice(7)) || null : null),
    [target, savedTemplates]
  );
  const activePage = useMemo(
    () =>
      target === 'home' || target.startsWith('tpl:') || target.startsWith('popup:') || target.startsWith('global:')
        ? null
        : allPages.find((p) => p.id === target) || null,
    [target, allPages]
  );

  const liveStudioSnapshot = useMemo<StudioConfig>(
    () => ({
      ...studio,
      theme: themeDraft,
      media: mediaLibrary,
      templates: savedTemplates,
      popups: localPopups,
      systemTemplates: localSysTemplates,
    }),
    [studio, themeDraft, mediaLibrary, savedTemplates, localPopups, localSysTemplates]
  );

  const previewDynamicCtx = useMemo<StudioDynamicContext>(
    () => ({
      ...STUDIO_PREVIEW_DYNAMIC_CONTEXT,
      brandName: themeDraft.brandName || STUDIO_PREVIEW_DYNAMIC_CONTEXT.brandName,
    }),
    [themeDraft.brandName]
  );

  const globalWidgets = useMemo(() => savedTemplates.filter((t) => t.isGlobal), [savedTemplates]);
  const unreadSubmissions = useMemo(
    () => (studio.formSubmissions || []).filter((s) => s.status === 'new').length,
    [studio.formSubmissions]
  );

  const activeTargetTitle =
    target === 'home'
      ? 'صفحه اول سایت'
      : activeSysMeta
      ? activeSysMeta.title
      : activePopup
      ? `پاپ‌آپ: ${activePopup.name}`
      : activeGlobalTpl
      ? `ویجت سراسری: ${activeGlobalTpl.name}`
      : activePage?.title || 'صفحه';

  // Sync media library, saved templates, popups & system templates independently
  useEffect(() => {
    setMediaLibrary(studio.media || []);
  }, [studio.media]);

  useEffect(() => {
    setSavedTemplates(studio.templates || []);
  }, [studio.templates]);

  useEffect(() => {
    setLocalPopups(studio.popups || []);
  }, [studio.popups]);

  useEffect(() => {
    setLocalSysTemplates(studio.systemTemplates || {});
  }, [studio.systemTemplates]);

  // Sync theme draft only when user has no unsaved theme edits
  useEffect(() => {
    if (!themeDirty) {
      setThemeDraft(studio.theme);
      setEnablePromoBanner(studio.features.enablePromoBanner);
    }
  }, [studio.theme, studio.features.enablePromoBanner, themeDirty]);

  useEffect(() => {
    setTarget(initialTarget);
  }, [initialTarget]);

  // Sync page tree when target or server revision changes
  useEffect(() => {
    if (target === 'home') {
      const sorted = normalizeTreeOrders([...cmsHome.blocks].sort((a, b) => a.order - b.order));
      setBlocks(sorted);
      setHeroHeadline(cmsHome.heroHeadline);
      setHeroSubheadline(cmsHome.heroSubheadline);
      setPromoBannerText(cmsHome.promoBannerText);
      setSelectedId(sorted[0]?.id ?? null);
    } else if (activeSysMeta) {
      const src = activeSysSaved?.blocks ? [...activeSysSaved.blocks] : activeSysMeta.defaultBlocks();
      const sorted = normalizeTreeOrders(src.sort((a, b) => a.order - b.order));
      setBlocks(sorted);
      setSelectedId(sorted[0]?.id ?? null);
    } else if (activePopup) {
      const sorted = normalizeTreeOrders([...(activePopup.blocks || [])].sort((a, b) => a.order - b.order));
      setBlocks(sorted);
      setSelectedId(sorted[0]?.id ?? null);
    } else if (activeGlobalTpl) {
      const sorted = normalizeTreeOrders([cloneBlockWithFreshIds(activeGlobalTpl.block, false)]);
      setBlocks(sorted);
      setSelectedId(sorted[0]?.id ?? null);
    } else if (activePage) {
      const sorted = normalizeTreeOrders([...activePage.blocks].sort((a, b) => a.order - b.order));
      setBlocks(sorted);
      setSelectedId(sorted[0]?.id ?? null);
    } else {
      setTarget('home');
    }
    setExplicitInsertParentId(null);
    setHistory([]);
    setFuture([]);
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, cmsHome.updatedAt, activePage?.updatedAt, activeSysSaved?.updatedAt, activePopup?.updatedAt, activeGlobalTpl?.updatedAt]);

  const selectedBlock = useMemo(() => findBlockById(blocks, selectedId), [blocks, selectedId]);
  const selectedParentId = useMemo(
    () => (selectedId ? findParentBlockId(blocks, selectedId) : null),
    [blocks, selectedId]
  );

  // Active container target when clicking a widget in the sidebar
  const activeInsertParent = useMemo(() => {
    if (explicitInsertParentId) {
      const found = findBlockById(blocks, explicitInsertParentId);
      if (found && isContainerBlock(found.type)) return found;
    }
    if (selectedBlock && isContainerBlock(selectedBlock.type)) return selectedBlock;
    return null;
  }, [blocks, explicitInsertParentId, selectedBlock]);

  const totalNodeCount = useMemo(() => countBlocksInTree(blocks), [blocks]);
  const presentBlockTypes = useMemo(() => collectBlockTypes(blocks), [blocks]);

  const commitBlocks = useCallback((next: CmsBlock[], recordHistory = true) => {
    setBlocks((prev) => {
      if (recordHistory) {
        setHistory((h) => [...h.slice(-29), prev]);
        setFuture([]);
        lastEditSnapshotRef.current = 0;
      }
      return normalizeTreeOrders(next);
    });
    setDirty(true);
  }, []);

  const updateBlockWithDebounceHistory = useCallback((id: string, updater: (b: CmsBlock) => CmsBlock) => {
    const now = Date.now();
    const shouldPush = now - lastEditSnapshotRef.current > 900;
    lastEditSnapshotRef.current = now;
    setBlocks((prev) => {
      if (shouldPush) {
        setHistory((h) => [...h.slice(-29), prev]);
        setFuture([]);
      }
      return updateBlockById(prev, id, updater);
    });
    setDirty(true);
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setBlocks((curr) => {
        setFuture((f) => [curr, ...f.slice(0, 29)]);
        return previous;
      });
      setDirty(true);
      return h.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setBlocks((curr) => {
        setHistory((h) => [...h.slice(-29), curr]);
        return next;
      });
      setDirty(true);
      return f.slice(1);
    });
  }, []);

  const handleDeleteNode = useCallback(
    (id: string) => {
      const parentId = findParentBlockId(blocks, id);
      const next = deleteBlockById(blocks, id);
      commitBlocks(next);
      if (selectedId === id) {
        setSelectedId(parentId ?? next[0]?.id ?? null);
      }
      if (explicitInsertParentId === id) {
        setExplicitInsertParentId(null);
      }
    },
    [blocks, commitBlocks, explicitInsertParentId, selectedId]
  );

  // Keyboard shortcuts: Ctrl/Cmd+K, Ctrl/Cmd+Z, Ctrl/Cmd+C/V/D, Delete/Backspace, Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && key === 'k') {
        e.preventDefault();
        setFinderOpen((o) => !o);
        return;
      }

      if (e.key === 'Escape') {
        if (contextMenu) setContextMenu(null);
        else if (finderOpen) setFinderOpen(false);
        else if (hubOpen) setHubOpen(false);
        else if (revisionsOpen) setRevisionsOpen(false);
        else if (jsonModalOpen) setJsonModalOpen(false);
        else if (submissionsOpen) setSubmissionsOpen(false);
        else if (popupModalState.open) setPopupModalState({ open: false, popup: null });
        else if (cleanPreview) setCleanPreview(false);
        else if (templatesOpen) setTemplatesOpen(false);
        else if (saveTemplateBlock) setSaveTemplateBlock(null);
        else if (newPageOpen) setNewPageOpen(false);
        return;
      }

      const el = e.target as HTMLElement | null;
      const isEditing =
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.isContentEditable);
      if (isEditing) return;

      if ((e.metaKey || e.ctrlKey) && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && key === 'c' && selectedBlock && isCustomBlock(selectedBlock.type)) {
        const selText = window.getSelection?.()?.toString();
        if (!selText) {
          e.preventDefault();
          setClipboardBlock(cloneBlockWithFreshIds(selectedBlock, false));
          onNotice?.('المان در حافظه کپی شد.');
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && key === 'v' && e.shiftKey && selectedBlock && clipboardStyle) {
        e.preventDefault();
        updateBlockWithDebounceHistory(selectedBlock.id, (b) => ({
          ...b,
          style: { ...(b.style || {}), ...clipboardStyle },
        }));
        onNotice?.('استایل روی المان اعمال شد.');
        return;
      }

      if ((e.metaKey || e.ctrlKey) && key === 'v' && clipboardBlock && !cleanPreview) {
        e.preventDefault();
        const clone = cloneBlockWithFreshIds(clipboardBlock, false);
        const parentId = selectedBlock ? findParentBlockId(blocks, selectedBlock.id) : null;
        const siblings = parentId === null ? blocks : findBlockById(blocks, parentId)?.children || [];
        const idx = selectedBlock ? siblings.findIndex((s) => s.id === selectedBlock.id) + 1 : siblings.length;
        commitBlocks(insertBlockAt(blocks, parentId, Math.max(0, idx), clone));
        setSelectedId(clone.id);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && key === 'd' && selectedBlock && isCustomBlock(selectedBlock.type)) {
        e.preventDefault();
        const { tree, copyId } = duplicateBlockById(blocks, selectedBlock.id);
        commitBlocks(tree);
        if (copyId) setSelectedId(copyId);
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId && !cleanPreview) {
        e.preventDefault();
        handleDeleteNode(selectedId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    blocks,
    cleanPreview,
    clipboardBlock,
    clipboardStyle,
    commitBlocks,
    contextMenu,
    finderOpen,
    handleDeleteNode,
    handleRedo,
    handleUndo,
    hubOpen,
    jsonModalOpen,
    newPageOpen,
    onNotice,
    popupModalState.open,
    revisionsOpen,
    saveTemplateBlock,
    selectedBlock,
    selectedId,
    submissionsOpen,
    templatesOpen,
    updateBlockWithDebounceHistory,
  ]);

  const validatePlacement = (
    blockToPlace: { type: CmsBlockType; height: number; nodeCount: number },
    parentId: string | null,
    isExistingMove: boolean
  ): string | null => {
    if (!isExistingMove && totalNodeCount + blockToPlace.nodeCount > MAX_BUILDER_NODES) {
      return `حداکثر ${toPersianDigits(MAX_BUILDER_NODES)} المان در هر صفحه مجاز است.`;
    }
    if (parentId !== null) {
      if (!isCustomBlock(blockToPlace.type)) {
        return 'بخش‌های زنده سایت را فقط می‌توان در سطح اصلی صفحه قرار داد، نه داخل کانتینر.';
      }
      const parentDepth = getBlockDepth(blocks, parentId);
      if (parentDepth === 0) return 'کانتینر مقصد پیدا نشد.';
      if (parentDepth + blockToPlace.height > MAX_BUILDER_DEPTH) {
        return `حداکثر عمق تودرتو بودن کانتینرها ${toPersianDigits(MAX_BUILDER_DEPTH)} سطح است.`;
      }
    }
    return null;
  };

  const insertNewBlock = (block: CmsBlock, parentId: string | null, index?: number, openInspector = true) => {
    const err = validatePlacement(
      { type: block.type, height: getSubtreeHeight(block), nodeCount: countBlocksInTree([block]) },
      parentId,
      false
    );
    if (err) {
      onError(err);
      return false;
    }
    const siblings = parentId === null ? blocks : findBlockById(blocks, parentId)?.children || [];
    const targetIdx = typeof index === 'number' ? index : siblings.length;
    const next = insertBlockAt(blocks, parentId, targetIdx, block);
    commitBlocks(next);
    setSelectedId(block.id);
    if (openInspector) {
      setPanelTab(isContainerBlock(block.type) ? 'widgets' : 'edit');
      setEditSubTab('content');
    }
    if (isContainerBlock(block.type)) {
      setExplicitInsertParentId(block.id);
    }
    setMobilePane('canvas');
    return true;
  };

  const handleAddCustomWidget = (type: CmsBlockType, parentId?: string | null, index?: number) => {
    const destParent = parentId !== undefined ? parentId : activeInsertParent?.id ?? null;
    const blk = createDefaultCustomBlock(type, 999);
    insertNewBlock(blk, destParent, index, true);
  };

  const handleAddContainerPreset = (preset: ContainerPresetId, parentId: string | null = null) => {
    const container = createContainerFromPreset(preset, 999);
    if (insertNewBlock(container, parentId, undefined, false)) {
      setPresetPickerOpen(false);
      // Select first empty column slot when multi-column preset is inserted
      const firstChild = container.children?.[0];
      if (firstChild && isContainerBlock(firstChild.type)) {
        setSelectedId(firstChild.id);
        setExplicitInsertParentId(firstChild.id);
      } else {
        setSelectedId(container.id);
        setExplicitInsertParentId(container.id);
      }
      setPanelTab('widgets');
    }
  };

  const handleAddColumnToContainer = (containerId: string) => {
    const parent = findBlockById(blocks, containerId);
    if (!parent || !isContainerBlock(parent.type)) return;
    const colCount = (parent.children?.length || 0) + 1;
    const col = createDefaultCustomBlock('CustomContainerBlock', colCount);
    col.title = `ستون ${toPersianDigits(colCount)}`;
    col.style = { bgType: 'transparent', padding: 'compact', radius: 'rounded' };
    col.props = {
      layout: 'flex-col',
      columns: 1,
      mobileColumns: 1,
      gap: 12,
      alignItems: 'stretch',
      justify: 'start',
      isColumnSlot: true,
    };
    const err = validatePlacement({ type: col.type, height: 1, nodeCount: 1 }, containerId, false);
    if (err) {
      onError(err);
      return;
    }
    const nextCols = Math.min(6, colCount);
    const nextTree = updateBlockById(blocks, containerId, (b) => ({
      ...b,
      props: {
        ...b.props,
        layout: b.props.layout === 'flex-row' ? 'flex-row' : 'grid',
        columns: Math.max(Number(b.props.columns) || 1, nextCols),
      },
      children: [...(b.children || []), col],
    }));
    commitBlocks(nextTree);
    setSelectedId(col.id);
    setExplicitInsertParentId(col.id);
    setPanelTab('widgets');
  };

  const handleAddOrSelectBuiltin = (type: CmsBlockType, index?: number) => {
    if (presentBlockTypes.has(type)) {
      const existing = blocks.find((b) => b.type === type);
      if (existing) {
        setSelectedId(existing.id);
        setPanelTab('edit');
        setEditSubTab('content');
        setMobilePane('canvas');
      }
      return;
    }
    if (isSlotBlock(type)) {
      const def = activeSysMeta?.defaultBlocks().find((b) => b.type === type);
      const slotMeta = SLOT_BLOCK_META[type];
      const blk: CmsBlock = def
        ? cloneBlockWithFreshIds(def, false)
        : {
            id: `slot-${type.toLowerCase()}-${Date.now()}`,
            type,
            title: slotMeta?.label || type,
            visible: true,
            order: blocks.length + 1,
            props: {},
          };
      insertNewBlock(blk, null, index, true);
      return;
    }
    const blk = createDefaultBuiltinBlock(type, blocks.length + 1);
    insertNewBlock(blk, null, index, true);
  };

  const handleDuplicateNode = (id: string) => {
    const src = findBlockById(blocks, id);
    if (!src || !isCustomBlock(src.type)) return;
    const needed = countBlocksInTree([src]);
    if (totalNodeCount + needed > MAX_BUILDER_NODES) {
      onError(`حداکثر ${toPersianDigits(MAX_BUILDER_NODES)} المان در هر صفحه مجاز است.`);
      return;
    }
    const { tree, copyId } = duplicateBlockById(blocks, id);
    commitBlocks(tree);
    if (copyId) setSelectedId(copyId);
  };

  const handleToggleVisible = (id: string) => {
    commitBlocks(updateBlockById(blocks, id, (b) => ({ ...b, visible: !b.visible })));
  };

  const handleMoveSibling = (id: string, dir: -1 | 1) => {
    commitBlocks(moveSiblingBlock(blocks, id, dir));
  };

  const handleInlineChange = (blockId: string, propKey: string, value: string) => {
    updateBlockWithDebounceHistory(blockId, (b) => ({
      ...b,
      props: { ...b.props, [propKey]: value },
    }));
  };

  const handleDropAt = (destParentId: string | null, destIndex: number) => {
    const payload = dragPayload;
    setDragPayload(null);
    setDropTarget(null);
    if (!payload) return;

    if (payload.kind === 'widget') {
      if (payload.builtin) {
        if (destParentId !== null) {
          onError('بخش‌های زنده سایت را فقط می‌توان در سطح اصلی صفحه قرار داد.');
          return;
        }
        handleAddOrSelectBuiltin(payload.type, destIndex);
      } else {
        handleAddCustomWidget(payload.type, destParentId, destIndex);
      }
      return;
    }

    // Moving an existing node
    const movingId = payload.id;
    if (destParentId === movingId) return;
    if (destParentId !== null && isDescendantBlock(blocks, movingId, destParentId)) {
      onError('نمی‌توانید یک کانتینر را داخل زیرمجموعه خودش رها کنید.');
      return;
    }
    const movingNode = findBlockById(blocks, movingId);
    if (!movingNode) return;

    const err = validatePlacement(
      { type: movingNode.type, height: getSubtreeHeight(movingNode), nodeCount: 0 },
      destParentId,
      true
    );
    if (err) {
      onError(err);
      return;
    }

    const oldParentId = findParentBlockId(blocks, movingId);
    const oldSiblings = oldParentId === null ? blocks : findBlockById(blocks, oldParentId)?.children || [];
    const oldIndex = oldSiblings.findIndex((s) => s.id === movingId);
    let adjustedIndex = destIndex;
    if (oldParentId === destParentId && oldIndex >= 0) {
      if (oldIndex === destIndex || oldIndex + 1 === destIndex) return;
      if (oldIndex < destIndex) adjustedIndex = destIndex - 1;
    }

    const { removed, tree } = extractBlockById(blocks, movingId);
    if (!removed) return;
    const nextTree = insertBlockAt(tree, destParentId, adjustedIndex, removed);
    commitBlocks(nextTree);
    setSelectedId(removed.id);
  };

  const handleInsertTemplate = (block: CmsBlock, globalTemplateId?: string) => {
    const clone = cloneBlockWithFreshIds(block, false);
    if (globalTemplateId) clone.globalTemplateId = globalTemplateId;
    const destParent = activeInsertParent?.id ?? null;
    // Try active container first; if too deep for a nested container template, fall back to root
    if (destParent !== null) {
      const check = validatePlacement(
        { type: clone.type, height: getSubtreeHeight(clone), nodeCount: countBlocksInTree([clone]) },
        destParent,
        false
      );
      if (!check) {
        insertNewBlock(clone, destParent, undefined, false);
        setTemplatesOpen(false);
        return;
      }
    }
    if (insertNewBlock(clone, null, undefined, false)) {
      setTemplatesOpen(false);
    }
  };

  const handleSaveAsGlobal = async (block: CmsBlock) => {
    try {
      const clean = { ...cloneBlockWithFreshIds(block, false) };
      delete clean.globalTemplateId;
      const res = await apiFetch<{ template: StudioSavedTemplate }>('/admin/studio/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: getBlockLabel(block),
          category: 'ویجت‌های سراسری',
          block: clean,
          isGlobal: true,
        }),
      });
      setSavedTemplates((prev) => [res.template, ...prev]);
      updateBlockWithDebounceHistory(block.id, (b) => ({ ...b, globalTemplateId: res.template.id }));
      onNotice?.(`ویجت سراسری «${res.template.name}» ساخته و متصل شد.`);
      onStudioChanged?.(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ساخت ویجت سراسری');
    }
  };

  const handleUnlinkGlobal = (blockId: string) => {
    updateBlockWithDebounceHistory(blockId, (b) => {
      const resolved = resolveGlobalWidgetBlock(b, savedTemplates);
      const next = { ...resolved };
      delete next.globalTemplateId;
      return next;
    });
    onNotice?.('اتصال ویجت سراسری قطع شد و اکنون مستقل است.');
  };

  const handleResetSystemTemplate = async (key: StudioSystemTemplateKey) => {
    try {
      await apiFetch(`/admin/studio/system-templates/${key}`, { method: 'DELETE' });
      setLocalSysTemplates((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      const meta = getSystemTemplateMeta(key);
      if (target === `tpl:${key}` && meta) {
        const defs = normalizeTreeOrders(meta.defaultBlocks());
        setBlocks(defs);
        setSelectedId(defs[0]?.id ?? null);
        setDirty(false);
      }
      onPublished('قالب به چیدمان پیش‌فرض بازنشانی شد.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در بازنشانی قالب');
    }
  };

  const handleDeletePopup = async (id: string) => {
    try {
      await apiFetch(`/admin/studio/popups/${id}`, { method: 'DELETE' });
      setLocalPopups((prev) => prev.filter((p) => p.id !== id));
      if (target === `popup:${id}`) setTarget('home');
      onPublished('پاپ‌آپ با موفقیت حذف شد.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در حذف پاپ‌آپ');
    }
  };

  const handlePasteAfter = (refBlock: CmsBlock) => {
    if (!clipboardBlock) return;
    const clone = cloneBlockWithFreshIds(clipboardBlock, false);
    const parentId = findParentBlockId(blocks, refBlock.id);
    const siblings = parentId === null ? blocks : findBlockById(blocks, parentId)?.children || [];
    const idx = siblings.findIndex((s) => s.id === refBlock.id);
    commitBlocks(insertBlockAt(blocks, parentId, idx >= 0 ? idx + 1 : siblings.length, clone));
    setSelectedId(clone.id);
  };

  const handleSaveTemplate = async (e: FormEvent) => {
    e.preventDefault();
    if (!saveTemplateBlock || !saveTemplateName.trim()) return;
    setSavingTemplate(true);
    try {
      const res = await apiFetch<{ template: StudioSavedTemplate }>('/admin/studio/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: saveTemplateName.trim(),
          category: saveTemplateCat,
          block: saveTemplateBlock,
        }),
      });
      setSavedTemplates((prev) => [res.template, ...prev]);
      setSaveTemplateBlock(null);
      setSaveTemplateName('');
      onNotice?.(`قالب «${res.template.name}» در کتابخانه قالب‌های شما ذخیره شد.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ذخیره قالب');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleDeleteSavedTemplate = async (id: string) => {
    try {
      await apiFetch(`/admin/studio/templates/${id}`, { method: 'DELETE' });
      setSavedTemplates((prev) => prev.filter((t) => t.id !== id));
      setConfirmDeleteTplId(null);
      onNotice?.('قالب از کتابخانه شما حذف شد.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در حذف قالب');
    }
  };

  const handleCreatePage = async (e: FormEvent) => {
    e.preventDefault();
    if (!newPageTitle.trim()) return;
    setCreatingPage(true);
    try {
      const res = await apiFetch<{ page: CmsCustomPage }>('/admin/studio/pages', {
        method: 'POST',
        body: JSON.stringify({
          title: newPageTitle.trim(),
          slug: newPageSlug.trim() || undefined,
          description: newPageDesc.trim(),
          showInNav: newPageInNav,
          showInFooter: newPageInFooter,
          published: newPagePublished,
        }),
      });
      setCreatedPages((prev) => [...prev, res.page]);
      setTarget(res.page.id);
      setNewPageOpen(false);
      setNewPageTitle('');
      setNewPageSlug('');
      setNewPageDesc('');
      setPanelTab('widgets');
      onPageCreated?.(res.page);
      onNotice?.(`صفحه «${res.page.title}» ساخته شد و آماده طراحی است.`);
      onStudioChanged?.(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ساخت صفحه جدید');
    } finally {
      setCreatingPage(false);
    }
  };

  const handleSaveThemeOnly = async () => {
    setThemeSaving(true);
    try {
      await apiFetch('/admin/studio/theme', {
        method: 'PUT',
        body: JSON.stringify({
          ...themeDraft,
          promoBannerText,
          enablePromoBanner,
        }),
      });
      setThemeDirty(false);
      onPublished('لوگو، نام برند و تنظیمات سایت با موفقیت ذخیره و اعمال شد.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات سایت');
    } finally {
      setThemeSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!dirty && !themeDirty) {
      onNotice?.('تغییر ذخیره‌نشده‌ای وجود ندارد.');
      return;
    }
    setSaving(true);
    try {
      const savedTheme = themeDirty;
      const savedPage = dirty;
      if (savedTheme) {
        await apiFetch('/admin/studio/theme', {
          method: 'PUT',
          body: JSON.stringify({
            ...themeDraft,
            promoBannerText,
            enablePromoBanner,
          }),
        });
        setThemeDirty(false);
      }
      if (savedPage) {
        if (target === 'home') {
          await apiFetch('/admin/cms/home', {
            method: 'PUT',
            body: JSON.stringify({
              heroHeadline,
              heroSubheadline,
              promoBannerText,
              blocks,
            }),
          });
        } else if (activeSysKey) {
          const res = await apiFetch<{ template: StudioSystemTemplate }>(`/admin/studio/system-templates/${activeSysKey}`, {
            method: 'PUT',
            body: JSON.stringify({
              enabled: true,
              blocks,
              revisionLabel: activeSysMeta?.title || activeSysKey,
            }),
          });
          setLocalSysTemplates((prev) => ({ ...prev, [activeSysKey]: res.template }));
        } else if (activePopup) {
          const res = await apiFetch<{ popup: StudioPopup }>(`/admin/studio/popups/${activePopup.id}`, {
            method: 'PUT',
            body: JSON.stringify({ blocks }),
          });
          setLocalPopups((prev) => prev.map((p) => (p.id === res.popup.id ? res.popup : p)));
        } else if (activeGlobalTpl) {
          const rootBlock = blocks[0];
          if (!rootBlock) {
            onError('ویجت سراسری باید حداقل یک المان داشته باشد.');
            setSaving(false);
            return;
          }
          const clean = { ...rootBlock };
          delete clean.globalTemplateId;
          const res = await apiFetch<{ template: StudioSavedTemplate }>(`/admin/studio/templates/${activeGlobalTpl.id}`, {
            method: 'PUT',
            body: JSON.stringify({ block: clean, isGlobal: true }),
          });
          setSavedTemplates((prev) => prev.map((t) => (t.id === res.template.id ? res.template : t)));
        } else if (activePage) {
          await apiFetch(`/admin/studio/pages/${activePage.id}`, {
            method: 'PUT',
            body: JSON.stringify({
              blocks,
              published: true,
            }),
          });
        }
        setDirty(false);
      }
      const msg =
        savedTheme && savedPage
          ? 'لوگو، تنظیمات سایت و طراحی صفحه با موفقیت منتشر شد.'
          : savedTheme
          ? 'لوگو و تنظیمات ظاهری سایت با موفقیت ذخیره شد.'
          : `«${activeTargetTitle}» با موفقیت ذخیره و منتشر شد.`;
      onPublished(msg);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در انتشار تغییرات');
    } finally {
      setSaving(false);
    }
  };

  const handleMediaUploaded = (asset: StudioMediaAsset) => {
    setMediaLibrary((prev) => [asset, ...prev.filter((m) => m.id !== asset.id)]);
  };

  const handleMediaDeleted = (id: string) => {
    const removed = mediaLibrary.find((m) => m.id === id);
    setMediaLibrary((prev) => prev.filter((m) => m.id !== id));
    if (removed) {
      setThemeDraft((prev) => ({
        ...prev,
        logoUrl: prev.logoUrl === removed.url ? '' : prev.logoUrl,
        logoDarkUrl: prev.logoDarkUrl === removed.url ? '' : prev.logoDarkUrl,
      }));
    }
  };

  const actionOptions = useMemo<ActionOption[]>(() => {
    const base: ActionOption[] = [
      { value: 'search', label: 'نقشه و جستجوی مراکز' },
      { value: 'shop', label: 'فروشگاه محصولات' },
      { value: 'mobile', label: 'اعزام متخصص به محل' },
      { value: 'club', label: 'باشگاه مشتریان (آراسته‌کلاب)' },
      { value: 'bookings', label: 'نوبت‌های من' },
      { value: 'book', label: 'شروع رزرو نوبت' },
      { value: 'auth', label: 'ورود / ثبت‌نام کاربر' },
      { value: 'provider', label: 'پنل سرویس‌دهنده' },
      { value: 'staff_portal', label: 'پروفایل متخصص' },
      { value: 'home', label: 'صفحه اول سایت' },
      { value: 'none', label: 'بدون دکمه / لینک' },
    ];
    for (const pg of allPages) {
      base.push({ value: `page:${pg.slug}`, label: `صفحه اختصاصی: ${pg.title}` });
    }
    for (const pop of localPopups) {
      base.push({ value: `popup:${pop.id}`, label: `باز کردن پاپ‌آپ: ${pop.name}` });
    }
    return base;
  }, [allPages, localPopups]);

  const primaryHex = normalizeHex(themeDraft.primaryHex, '#22A958');
  const accentHex = normalizeHex(themeDraft.accentHex, '#0B63E5');
  const previewThemeStyle = {
    '--primary': isDark ? shiftHexBrightness(primaryHex, 26) : primaryHex,
    '--acc': isDark ? shiftHexBrightness(primaryHex, 26) : primaryHex,
    '--acc-deep': shiftHexBrightness(primaryHex, -18),
    '--blue': isDark ? shiftHexBrightness(accentHex, 26) : accentHex,
  } as CSSProperties;

  const filteredWidgets = useMemo(() => {
    const q = widgetQuery.trim().toLowerCase();
    const enabled = activePluginWidgetTypes(studio.plugins);
    const available = CUSTOM_WIDGET_CATALOG.filter((w) => enabled.has(w.type));
    if (!q) return available;
    return available.filter(
      (w) => w.label.toLowerCase().includes(q) || w.hint.toLowerCase().includes(q)
    );
  }, [studio.plugins, widgetQuery]);

  const filteredBuiltins = useMemo(() => {
    const entries = Object.entries(BUILTIN_BLOCK_META);
    const q = widgetQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(([, m]) => m.label.toLowerCase().includes(q) || m.desc.toLowerCase().includes(q));
  }, [widgetQuery]);

  const isDropActive = (parentId: string | null, index: number) =>
    dropTarget !== null && dropTarget.parentId === parentId && dropTarget.index === index;

  const renderDropZone = (parentId: string | null, index: number, compact = false) => {
    if (cleanPreview) return null;
    const active = isDropActive(parentId, index);
    const dragging = dragPayload !== null;
    return (
      <div
        key={`dz-${parentId ?? 'root'}-${index}`}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!active) setDropTarget({ parentId, index });
        }}
        onDragLeave={(e) => {
          e.stopPropagation();
          if (active) setDropTarget(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          handleDropAt(parentId, index);
        }}
        className={`relative transition-all rounded-full ${
          active
            ? 'h-3 my-1 bg-[#4338CA]/18 ring-2 ring-[#4338CA]'
            : dragging
            ? compact
              ? 'h-2.5 my-0.5 bg-[#4338CA]/6 hover:bg-[#4338CA]/14'
              : 'h-3 my-0.5 bg-[#4338CA]/6 hover:bg-[#4338CA]/14'
            : compact
            ? 'h-1'
            : 'h-1.5'
        }`}
      >
        {active && (
          <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 mx-auto w-fit rounded-md bg-[#4338CA] px-2 py-0.5 text-[9px] font-bold text-white shadow-sm whitespace-nowrap">
            اینجا رها کنید
          </span>
        )}
      </div>
    );
  };

  const renderCanvasNode = (
    block: CmsBlock,
    index: number,
    siblingsCount: number,
    parentId: string | null,
    isGridChild = false
  ): ReactNode => {
    const selected = selectedId === block.id && !cleanPreview;
    const hovered = hoveredId === block.id && !cleanPreview && !selected;
    const custom = isCustomBlock(block.type);
    const container = isContainerBlock(block.type);
    const label = getBlockLabel(block);

    const handleDragStart = (e: DragEvent<HTMLDivElement>) => {
      const targetEl = e.target as HTMLElement | null;
      if (targetEl && (targetEl.tagName === 'INPUT' || targetEl.tagName === 'TEXTAREA' || targetEl.isContentEditable)) {
        e.preventDefault();
        return;
      }
      e.stopPropagation();
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', `node:${block.id}`);
      setDragPayload({ kind: 'node', id: block.id });
    };

    const innerContent = custom ? (
      <StudioBlockRenderer
        block={block}
        isPreview
        isSelected={selected}
        viewportOverride={viewport}
        dynamicContext={previewDynamicCtx}
        studioTemplates={savedTemplates}
        onInlineChange={cleanPreview ? undefined : handleInlineChange}
        renderContainerChild={
          container
            ? (child, childIdx, parent) => {
                const parentIsGrid = (parent.props.layout || 'flex-col') === 'grid';
                const totalChildren = (parent.children || []).length;
                if (parentIsGrid || parent.props.layout === 'flex-row') {
                  return (
                    <div
                      key={child.id}
                      onDragOver={(e) => {
                        if (cleanPreview || !dragPayload) return;
                        e.preventDefault();
                        e.stopPropagation();
                        setDropTarget({ parentId: parent.id, index: childIdx });
                      }}
                      onDrop={(e) => {
                        if (cleanPreview || !dragPayload) return;
                        e.preventDefault();
                        e.stopPropagation();
                        handleDropAt(parent.id, childIdx);
                      }}
                      className={`min-w-0 h-full relative ${getColSpanClass(child.style?.colSpan, viewport)} ${
                        isDropActive(parent.id, childIdx) ? 'ring-2 ring-[#4338CA] ring-offset-2 rounded-xl' : ''
                      }`}
                    >
                      {renderCanvasNode(child, childIdx, totalChildren, parent.id, true)}
                    </div>
                  );
                }
                return (
                  <div key={child.id} className="min-w-0">
                    {childIdx === 0 && renderDropZone(parent.id, 0, true)}
                    {renderCanvasNode(child, childIdx, totalChildren, parent.id, false)}
                    {renderDropZone(parent.id, childIdx + 1, true)}
                  </div>
                );
              }
            : undefined
        }
        renderContainerEmpty={
          container && !cleanPreview
            ? (cnt) => (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedId(cnt.id);
                    setExplicitInsertParentId(cnt.id);
                    setPanelTab('widgets');
                    setMobilePane('panel');
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setDropTarget({ parentId: cnt.id, index: 0 });
                  }}
                  onDragLeave={(e) => {
                    e.stopPropagation();
                    if (isDropActive(cnt.id, 0)) setDropTarget(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDropAt(cnt.id, 0);
                  }}
                  className={`col-span-full w-full min-h-[78px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                    isDropActive(cnt.id, 0)
                      ? 'border-[#4338CA] bg-[#4338CA]/12 text-[#4338CA]'
                      : 'border-[var(--line)] text-[var(--mut)] hover:border-[#4338CA] hover:text-[#4338CA] hover:bg-[#4338CA]/5'
                  }`}
                >
                  <Plus className="h-4 w-4" />
                  <span>المان را اینجا بکشید یا کلیک کنید</span>
                </button>
              )
            : undefined
        }
        renderContainerAppend={
          container && !cleanPreview && (selected || dragPayload !== null)
            ? (cnt) => {
                const nextIdx = (cnt.children || []).length;
                const active = isDropActive(cnt.id, nextIdx);
                return (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedId(cnt.id);
                      setExplicitInsertParentId(cnt.id);
                      setPanelTab('widgets');
                      setMobilePane('panel');
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setDropTarget({ parentId: cnt.id, index: nextIdx });
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleDropAt(cnt.id, nextIdx);
                    }}
                    className={`col-span-full inline-flex items-center justify-center gap-1 rounded-lg border border-dashed py-1.5 text-[10px] font-bold transition-colors ${
                      active
                        ? 'border-[#4338CA] bg-[#4338CA]/14 text-[#4338CA]'
                        : 'border-[#4338CA]/35 text-[#4338CA]/80 hover:bg-[#4338CA]/8'
                    }`}
                  >
                    <Plus className="h-3 w-3" />
                    <span>افزودن به داخل {getBlockLabel(cnt)}</span>
                  </button>
                );
              }
            : undefined
        }
      />
    ) : isSlotBlock(block.type) ? (
      <div className="rounded-xl p-1">
        <ProSlotCanvasPreview block={block} ctx={previewDynamicCtx} />
      </div>
    ) : (
      <div className="rounded-xl p-1">
        <BuiltinBlockPreview
          block={block}
          heroHeadline={heroHeadline}
          heroSubheadline={heroSubheadline}
          viewport={viewport}
        />
      </div>
    );

    if (cleanPreview) {
      if (!block.visible) return null;
      return (
        <div key={block.id} className="min-w-0 h-full">
          {innerContent}
        </div>
      );
    }

    const isGlobalLinked = Boolean(block.globalTemplateId);
    const outlineClass = selected
      ? isGlobalLinked
        ? 'ring-2 ring-amber-500 ring-offset-1 ring-offset-[var(--bg)]'
        : 'ring-2 ring-[#4338CA] ring-offset-1 ring-offset-[var(--bg)]'
      : hovered
      ? isGlobalLinked
        ? 'ring-1 ring-amber-500/75 ring-dashed'
        : 'ring-1 ring-[#4338CA]/65 ring-dashed'
      : isGlobalLinked
      ? 'ring-1 ring-amber-400/50'
      : container
      ? 'ring-1 ring-[var(--line)]/60 ring-dashed'
      : '';

    return (
      <div
        key={block.id}
        draggable
        onDragStart={handleDragStart}
        onDragEnd={() => {
          setDragPayload(null);
          setDropTarget(null);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setSelectedId(block.id);
          setContextMenu({ x: e.clientX, y: e.clientY, block });
        }}
        onMouseOver={(e) => {
          e.stopPropagation();
          if (hoveredId !== block.id) setHoveredId(block.id);
        }}
        onMouseOut={(e) => {
          e.stopPropagation();
          if (hoveredId === block.id) setHoveredId(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedId(block.id);
          if (container) setExplicitInsertParentId(block.id);
          setPanelTab('edit');
        }}
        className={`relative rounded-xl transition-shadow ${isGridChild ? 'h-full' : ''} ${outlineClass} ${
          !block.visible ? 'opacity-45' : ''
        } ${dragPayload?.kind === 'node' && dragPayload.id === block.id ? 'opacity-40' : ''}`}
      >
        {/* Floating Elementor Action Bar */}
        {(selected || hovered) && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute -top-6 start-1 z-30 flex h-6 items-center gap-0.5 rounded-t-md px-1 text-[10px] font-bold text-white shadow-md whitespace-nowrap ${
              isGlobalLinked ? 'bg-amber-600' : selected ? 'bg-[#4338CA]' : 'bg-[#475569]'
            }`}
          >
            <GripVertical className="h-3 w-3 opacity-80 cursor-grab shrink-0" />
            <span className="max-w-[110px] truncate px-1">{label}</span>
            {!custom && <span className="opacity-75 text-[9px] pe-1">· زنده</span>}
            {!block.visible && <span className="opacity-80 text-[9px] pe-1">(مخفی)</span>}

            {parentId && (
              <button
                type="button"
                title="انتخاب کانتینر والد"
                onClick={() => {
                  setSelectedId(parentId);
                  setPanelTab('edit');
                }}
                className="p-0.5 rounded hover:bg-white/20"
              >
                <CornerRightUp className="h-3 w-3" />
              </button>
            )}
            {container && (
              <button
                type="button"
                title="افزودن المان داخل این کانتینر"
                onClick={() => {
                  setSelectedId(block.id);
                  setExplicitInsertParentId(block.id);
                  setPanelTab('widgets');
                  setMobilePane('panel');
                }}
                className="p-0.5 rounded hover:bg-white/20"
              >
                <Plus className="h-3 w-3" />
              </button>
            )}
            {index > 0 && (
              <button
                type="button"
                title="انتقال به قبل"
                onClick={() => handleMoveSibling(block.id, -1)}
                className="p-0.5 rounded hover:bg-white/20"
              >
                <ArrowUp className="h-3 w-3" />
              </button>
            )}
            {index < siblingsCount - 1 && (
              <button
                type="button"
                title="انتقال به بعد"
                onClick={() => handleMoveSibling(block.id, 1)}
                className="p-0.5 rounded hover:bg-white/20"
              >
                <ArrowDown className="h-3 w-3" />
              </button>
            )}
            {custom && (
              <button
                type="button"
                title="تکثیر"
                onClick={() => handleDuplicateNode(block.id)}
                className="p-0.5 rounded hover:bg-white/20"
              >
                <Copy className="h-3 w-3" />
              </button>
            )}
            {custom && (
              <button
                type="button"
                title="ذخیره به عنوان قالب"
                onClick={() => {
                  setSaveTemplateBlock(block);
                  setSaveTemplateName(label);
                }}
                className="p-0.5 rounded hover:bg-white/20"
              >
                <BookmarkPlus className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              title={block.visible ? 'مخفی کردن' : 'نمایش دادن'}
              onClick={() => handleToggleVisible(block.id)}
              className="p-0.5 rounded hover:bg-white/20"
            >
              {block.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            </button>
            <button
              type="button"
              title="حذف"
              onClick={() => handleDeleteNode(block.id)}
              className="p-0.5 rounded hover:bg-red-500/80"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        )}

        {innerContent}
      </div>
    );
  };

  const renderNavigatorNodes = (nodes: CmsBlock[], depth = 0): ReactNode => {
    return nodes.map((node, idx) => {
      const container = isContainerBlock(node.type);
      const hasChildren = Boolean(node.children && node.children.length > 0);
      const collapsed = Boolean(collapsedNavIds[node.id]);
      const selected = selectedId === node.id;
      const catalogItem = CUSTOM_WIDGET_CATALOG.find((w) => w.type === node.type);

      return (
        <div key={node.id}>
          <div
            onClick={() => {
              setSelectedId(node.id);
              if (container) setExplicitInsertParentId(node.id);
              setPanelTab('edit');
            }}
            style={{ paddingInlineStart: `${depth * 14 + 6}px` }}
            className={`group flex items-center justify-between gap-1 rounded-lg pe-1.5 py-1.5 text-[11px] cursor-pointer transition-colors ${
              selected
                ? 'bg-[var(--studio-soft)] text-[var(--studio-ink)] font-bold'
                : 'text-[var(--ink)] hover:bg-[var(--surface)]'
            } ${!node.visible ? 'opacity-55' : ''}`}
          >
            <div className="flex items-center gap-1 min-w-0">
              {container ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCollapsedNavIds((prev) => ({ ...prev, [node.id]: !prev[node.id] }));
                  }}
                  className="p-0.5 text-[var(--mut)] hover:text-[var(--ink)] shrink-0"
                  aria-label="باز و بسته کردن زیرمجموعه"
                >
                  {collapsed ? <ChevronLeft className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>
              ) : (
                <span className="w-4 shrink-0" />
              )}
              <WidgetCatalogIcon name={catalogItem?.icon || 'Layers'} className="h-3.5 w-3.5 shrink-0 opacity-75" />
              <span className="truncate">{getBlockLabel(node)}</span>
            </div>

            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
              {idx > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMoveSibling(node.id, -1);
                  }}
                  className="p-0.5 text-[var(--mut)] hover:text-[var(--ink)]"
                  title="بالا"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
              )}
              {idx < nodes.length - 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMoveSibling(node.id, 1);
                  }}
                  className="p-0.5 text-[var(--mut)] hover:text-[var(--ink)]"
                  title="پایین"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleVisible(node.id);
                }}
                className="p-0.5 text-[var(--mut)] hover:text-[var(--ink)]"
                title={node.visible ? 'مخفی کردن' : 'نمایش'}
              >
                {node.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteNode(node.id);
                }}
                className="p-0.5 text-[var(--mut)] hover:text-red-600"
                title="حذف"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>

          {container && hasChildren && !collapsed && (
            <div className="border-s border-[var(--line)]/70 ms-3">
              {renderNavigatorNodes(node.children || [], depth + 1)}
            </div>
          )}
        </div>
      );
    });
  };

  const hasUnsaved = dirty || themeDirty;
  const headerBgStyle: CSSProperties | undefined =
    themeDraft.headerBgHex && !isDark
      ? { backgroundColor: normalizeHex(themeDraft.headerBgHex, '#FFFFFF') }
      : undefined;

  return (
    <div className="h-full w-full flex flex-col min-h-0 bg-[var(--bg)] text-[var(--ink)] select-none sm:select-auto">
      {/* ==================== COMPACT 52px ELEMENTOR TOP BAR ==================== */}
      <header className="h-[52px] shrink-0 border-b border-[var(--line)] bg-[var(--card)] px-2 sm:px-3.5 flex items-center justify-between gap-2 z-20">
        {/* Start: Exit + Page Selector + New Page */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {onExitBuilder && (
            <button
              type="button"
              onClick={onExitBuilder}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--line)] px-2 sm:px-2.5 text-[11px] font-bold text-[var(--ink)] hover:bg-[var(--surface)] whitespace-nowrap shrink-0"
              title="بازگشت به پیشخوان استودیو"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">خروج</span>
            </button>
          )}
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => setHubOpen(true)}
              title="مدیریت تمام صفحات، قالب‌ها و پاپ‌آپ‌ها (Theme Builder)"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--primary)] hover:text-[var(--studio-ink)] whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">همه صفحات</span>
            </button>
            <button
              type="button"
              onClick={() => setPluginsOpen(true)}
              title="مدیریت افزونه‌های صفحه‌ساز"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--primary)] hover:text-[var(--studio-ink)] whitespace-nowrap shrink-0"
            >
              <Puzzle className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">افزونه‌ها</span>
            </button>
            <select
              aria-label="انتخاب صفحه یا قالب برای ویرایش"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="h-8 max-w-[140px] sm:max-w-[205px] rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-xs font-bold text-[var(--ink)] truncate outline-none focus:border-[var(--primary)]"
            >
              <optgroup label="صفحه نخست">
                <option value="home">صفحه اول سایت</option>
              </optgroup>
              <optgroup label="قالب‌های پویا (کلینیک و متخصص)">
                {STUDIO_SYSTEM_TEMPLATES.filter((t) => t.group === 'dynamic').map((t) => (
                  <option key={t.key} value={`tpl:${t.key}`}>
                    {t.title}
                  </option>
                ))}
              </optgroup>
              <optgroup label="صفحات مشتری و فروشگاه">
                {STUDIO_SYSTEM_TEMPLATES.filter((t) => t.group === 'customer').map((t) => (
                  <option key={t.key} value={`tpl:${t.key}`}>
                    {t.title}
                  </option>
                ))}
              </optgroup>
              <optgroup label="پنل سرویس‌دهنده و متخصص">
                {STUDIO_SYSTEM_TEMPLATES.filter((t) => t.group === 'partner').map((t) => (
                  <option key={t.key} value={`tpl:${t.key}`}>
                    {t.title}
                  </option>
                ))}
              </optgroup>
              <optgroup label="بخش‌های سراسری (هدر و فوتر)">
                {STUDIO_SYSTEM_TEMPLATES.filter((t) => t.group === 'parts').map((t) => (
                  <option key={t.key} value={`tpl:${t.key}`}>
                    {t.title}
                  </option>
                ))}
              </optgroup>
              {allPages.length > 0 && (
                <optgroup label="صفحات اختصاصی">
                  {allPages.map((pg) => (
                    <option key={pg.id} value={pg.id}>
                      {pg.title}
                    </option>
                  ))}
                </optgroup>
              )}
              {localPopups.length > 0 && (
                <optgroup label="پاپ‌آپ‌ها">
                  {localPopups.map((pop) => (
                    <option key={pop.id} value={`popup:${pop.id}`}>
                      پاپ‌آپ: {pop.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {globalWidgets.length > 0 && (
                <optgroup label="ویجت‌های سراسری">
                  {globalWidgets.map((gw) => (
                    <option key={gw.id} value={`global:${gw.id}`}>
                      سراسری: {gw.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {activePopup && (
              <button
                type="button"
                onClick={() => setPopupModalState({ open: true, popup: activePopup })}
                title="تنظیمات نمایش و زمان‌بندی پاپ‌آپ"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] hover:border-[var(--primary)] shrink-0"
              >
                <Settings className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setNewPageOpen(true)}
              title="ساخت صفحه جدید"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] hover:border-[var(--primary)] hover:text-[var(--studio-ink)] shrink-0"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Center: Viewport Switcher + Undo/Redo + Preview + Navigator */}
        <div className="hidden md:flex items-center gap-1.5">
          <div className="flex items-center rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5">
            {(
              [
                { id: 'desktop', icon: Monitor, label: 'دسکتاپ' },
                { id: 'tablet', icon: Tablet, label: 'تبلت' },
                { id: 'mobile', icon: Smartphone, label: 'موبایل' },
              ] as const
            ).map((v) => {
              const Icon = v.icon;
              const active = viewport === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewport(v.id)}
                  title={v.label}
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                    active ? 'bg-[var(--card)] text-[var(--studio-ink)] shadow-sm' : 'text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>

          <div className="flex items-center rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5">
            <button
              type="button"
              disabled={history.length === 0}
              onClick={handleUndo}
              title="بازگشت (Ctrl+Z)"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink)] hover:bg-[var(--card)] disabled:opacity-35"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={future.length === 0}
              onClick={handleRedo}
              title="انجام مجدد (Ctrl+Shift+Z)"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink)] hover:bg-[var(--card)] disabled:opacity-35"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (window.innerWidth >= 1280) {
                setNavigatorOpen((o) => !o);
              } else {
                setCleanPreview(false);
                setPanelTab('layers');
                setMobilePane('panel');
              }
            }}
            title="ساختار لایه‌ها (Navigator)"
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              navigatorOpen
                ? 'border-[#4338CA] bg-[var(--studio-soft)] text-[var(--studio-ink)]'
                : 'border-[var(--line)] text-[var(--ink)] hover:bg-[var(--surface)]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">ساختار</span>
          </button>

          <button
            type="button"
            onClick={() => setCleanPreview((p) => !p)}
            title="پیش‌نمایش تمیز بدون خطوط راهنما"
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              cleanPreview
                ? 'border-[#4338CA] bg-[var(--studio-soft)] text-[var(--studio-ink)]'
                : 'border-[var(--line)] text-[var(--ink)] hover:bg-[var(--surface)]'
            }`}
          >
            {cleanPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span className="hidden lg:inline">{cleanPreview ? 'ویرایش' : 'پیش‌نمایش'}</span>
          </button>
        </div>

        {/* End: Pro Tools + Templates + Logo/Site + Theme + Live + Publish */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setFinderOpen(true)}
            title="جستجوی سریع صفحات و المان‌ها (Ctrl+K)"
            className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--surface)]"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setRevisionsOpen(true)}
            title="تاریخچه نسخه‌ها و بازیابی"
            className="hidden xl:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--surface)]"
          >
            <History className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSubmissionsOpen(true)}
            title="پیام‌های دریافتی فرم‌ها"
            className="hidden xl:inline-flex relative h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--surface)]"
          >
            <Inbox className="h-3.5 w-3.5" />
            {unreadSubmissions > 0 && (
              <span className="absolute -top-1 -end-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white tabular-nums">
                {toPersianDigits(unreadSubmissions)}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setJsonModalOpen(true)}
            title="خروجی و درون‌ریزی JSON"
            className="hidden 2xl:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--surface)]"
          >
            <FileJson className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTemplatesOpen(true)}
            title="کتابخانه قالب‌های آماده"
            className="hidden sm:inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--line)] px-2 text-[11px] font-semibold text-[var(--ink)] hover:bg-[var(--surface)] whitespace-nowrap"
          >
            <LayoutTemplate className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">قالب‌ها</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCleanPreview(false);
              setPanelTab('site');
              setMobilePane('panel');
            }}
            title="تنظیمات لوگو و سایت"
            className={`hidden sm:inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              panelTab === 'site' && !cleanPreview
                ? 'border-[#4338CA] bg-[var(--studio-soft)] text-[var(--studio-ink)]'
                : 'border-[var(--line)] text-[var(--ink)] hover:bg-[var(--surface)]'
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">سایت</span>
          </button>
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              title={isDark ? 'تم روشن' : 'تم تیره'}
              className="hidden md:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--surface)]"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onPreviewLive(
                target === 'home' || target.startsWith('tpl:')
                  ? target
                  : activePage?.slug || 'home'
              )
            }
            title="مشاهده زنده در سایت"
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--surface)] whitespace-nowrap"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={saving || themeSaving}
            onClick={handlePublish}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[11px] font-extrabold text-white transition-opacity disabled:opacity-50 whitespace-nowrap ${
              hasUnsaved ? 'bg-[var(--primary)] hover:opacity-92 shadow-sm' : 'bg-[#475569] hover:bg-[#334155]'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'در حال انتشار...' : hasUnsaved ? 'انتشار در سایت' : 'ذخیره‌شده'}</span>
          </button>
        </div>
      </header>

      {/* ==================== MOBILE / TABLET MODE SWITCHER ==================== */}
      <div className="lg:hidden shrink-0 border-b border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 flex items-center justify-between gap-2">
        <div className="grid grid-cols-2 rounded-lg bg-[var(--surface)] p-0.5 text-[11px] font-bold flex-1 max-w-[220px]">
          <button
            type="button"
            onClick={() => {
              setCleanPreview(false);
              setMobilePane('panel');
            }}
            className={`rounded-md py-1 ${mobilePane === 'panel' && !cleanPreview ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'}`}
          >
            پنل ابزار
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('canvas')}
            className={`rounded-md py-1 ${mobilePane === 'canvas' || cleanPreview ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'}`}
          >
            بوم طراحی
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={history.length === 0}
            onClick={handleUndo}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--line)] text-[var(--ink)] disabled:opacity-35"
            aria-label="بازگشت"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={future.length === 0}
            onClick={handleRedo}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--line)] text-[var(--ink)] disabled:opacity-35"
            aria-label="انجام مجدد"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTemplatesOpen(true)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--line)] text-[var(--ink)]"
            aria-label="قالب‌ها"
          >
            <LayoutTemplate className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCleanPreview((p) => !p)}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border ${
              cleanPreview ? 'border-[#4338CA] text-[var(--studio-ink)] bg-[var(--studio-soft)]' : 'border-[var(--line)] text-[var(--ink)]'
            }`}
            aria-label="پیش‌نمایش"
          >
            {cleanPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* ==================== MAIN SPLIT WORKSPACE ==================== */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* START SIDEBAR (WIDGETS / INSPECTOR / SITE & LOGO / LAYERS) */}
        {!cleanPreview && (
          <aside
            className={`${
              mobilePane === 'panel' ? 'flex' : 'hidden lg:flex'
            } w-full lg:w-[320px] shrink-0 border-e border-[var(--line)] bg-[var(--card)] flex-col min-h-0`}
          >
            <div className="grid grid-cols-4 border-b border-[var(--line)] shrink-0 text-[10px] font-bold">
              {(
                [
                  { id: 'widgets', label: 'المان‌ها', icon: Plus },
                  { id: 'edit', label: 'ویرایش', icon: SlidersHorizontal },
                  { id: 'site', label: 'لوگو و سایت', icon: Palette },
                  { id: 'layers', label: 'لایه‌ها', icon: Layers },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = panelTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPanelTab(t.id)}
                    className={`flex flex-col items-center justify-center gap-1 py-2.5 border-b-2 transition-colors ${
                      active
                        ? 'border-[#4338CA] text-[var(--studio-ink)] bg-[var(--studio-soft)]/40'
                        : 'border-transparent text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--surface)]/60'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="truncate max-w-full px-1">{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
              {/* ---------- TAB 1: WIDGET LIBRARY ---------- */}
              {panelTab === 'widgets' && (
                <>
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-[var(--mut)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      type="text"
                      value={widgetQuery}
                      onChange={(e) => setWidgetQuery(e.target.value)}
                      placeholder="جستجوی المان، کارت، کانتینر..."
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] ps-8 pe-7 py-2 text-xs text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                    />
                    {widgetQuery && (
                      <button
                        type="button"
                        onClick={() => setWidgetQuery('')}
                        className="absolute top-1/2 -translate-y-1/2 end-2 text-[var(--mut)] hover:text-[var(--ink)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {activeInsertParent && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-[#4338CA]/30 bg-[var(--studio-soft)] px-2.5 py-2 text-[11px]">
                      <span className="text-[var(--studio-ink)] font-semibold truncate">
                        افزودن به داخل: <strong>{getBlockLabel(activeInsertParent)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setExplicitInsertParentId(null);
                          if (selectedBlock && isContainerBlock(selectedBlock.type)) {
                            setSelectedId(null);
                          }
                        }}
                        className="text-[10px] font-bold text-[var(--studio-ink)] underline whitespace-nowrap shrink-0"
                      >
                        ریشه صفحه
                      </button>
                    </div>
                  )}

                  {WIDGET_CATEGORY_LABELS.map((cat) => {
                    const items = filteredWidgets.filter((w) => w.category === cat.id);
                    if (items.length === 0) return null;
                    const collapsed = Boolean(collapsedCats[cat.id]) && !widgetQuery.trim();
                    return (
                      <div key={cat.id} className="space-y-2">
                        <button
                          type="button"
                          onClick={() => setCollapsedCats((prev) => ({ ...prev, [cat.id]: !prev[cat.id] }))}
                          className="flex w-full items-center justify-between text-[11px] font-extrabold text-[var(--mut)] hover:text-[var(--ink)]"
                        >
                          <span>{cat.label}</span>
                          {collapsed ? <ChevronLeft className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        </button>
                        {!collapsed && (
                          <div className="grid grid-cols-2 gap-2">
                            {items.map((w) => (
                              <button
                                key={w.type}
                                type="button"
                                draggable
                                onDragStart={(e) => {
                                  e.dataTransfer.effectAllowed = 'copy';
                                  e.dataTransfer.setData('text/plain', `widget:${w.type}`);
                                  setDragPayload({ kind: 'widget', type: w.type });
                                }}
                                onDragEnd={() => {
                                  setDragPayload(null);
                                  setDropTarget(null);
                                }}
                                onClick={() => handleAddCustomWidget(w.type)}
                                title={w.hint}
                                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2 py-3 text-center hover:border-[#4338CA] hover:bg-[var(--studio-soft)]/50 transition-colors cursor-grab active:cursor-grabbing"
                              >
                                <WidgetCatalogIcon name={w.icon} className="h-4.5 w-4.5 text-[var(--studio-ink)]" />
                                <span className="text-[11px] font-bold text-[var(--ink)] leading-tight">{w.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Re-addable Live Home Sections */}
                  {target === 'home' && filteredBuiltins.length > 0 && (
                    <div className="space-y-2 border-t border-[var(--line)] pt-3">
                      <button
                        type="button"
                        onClick={() => setCollapsedCats((prev) => ({ ...prev, builtin: !prev.builtin }))}
                        className="flex w-full items-center justify-between text-[11px] font-extrabold text-[var(--mut)] hover:text-[var(--ink)]"
                      >
                        <span>بخش‌های زنده سایت</span>
                        {collapsedCats.builtin && !widgetQuery.trim() ? (
                          <ChevronLeft className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      {(!collapsedCats.builtin || widgetQuery.trim()) && (
                        <div className="space-y-1.5">
                          {filteredBuiltins.map(([type, meta]) => {
                            const exists = presentBlockTypes.has(type as CmsBlockType);
                            return (
                              <button
                                key={type}
                                type="button"
                                draggable={!exists}
                                onDragStart={(e) => {
                                  if (exists) return;
                                  e.dataTransfer.effectAllowed = 'copy';
                                  e.dataTransfer.setData('text/plain', `builtin:${type}`);
                                  setDragPayload({ kind: 'widget', type: type as CmsBlockType, builtin: true });
                                }}
                                onDragEnd={() => {
                                  setDragPayload(null);
                                  setDropTarget(null);
                                }}
                                onClick={() => handleAddOrSelectBuiltin(type as CmsBlockType)}
                                className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-start hover:border-[#4338CA] transition-colors"
                              >
                                <div className="min-w-0">
                                  <div className="text-[11px] font-bold text-[var(--ink)] truncate">{meta.label}</div>
                                  <div className="text-[10px] text-[var(--mut)] truncate">{meta.desc}</div>
                                </div>
                                <span
                                  className={`text-[10px] font-bold shrink-0 ${
                                    exists ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--studio-ink)]'
                                  }`}
                                >
                                  {exists ? 'انتخاب' : '+ افزودن'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Re-addable Live Template Slots */}
                  {activeSysMeta && activeSysMeta.allowedSlots.length > 0 && (
                    <div className="space-y-2 border-t border-[var(--line)] pt-3">
                      <div className="text-[11px] font-extrabold text-[var(--mut)]">بخش‌های زنده این قالب</div>
                      <div className="space-y-1.5">
                        {activeSysMeta.allowedSlots.map((slotType) => {
                          const meta = SLOT_BLOCK_META[slotType];
                          if (!meta) return null;
                          const exists = presentBlockTypes.has(slotType);
                          return (
                            <button
                              key={slotType}
                              type="button"
                              onClick={() => handleAddOrSelectBuiltin(slotType)}
                              className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-start hover:border-[#4338CA] transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-bold text-[var(--ink)] truncate">{meta.label}</div>
                                <div className="text-[10px] text-[var(--mut)] truncate">{meta.desc}</div>
                              </div>
                              <span
                                className={`text-[10px] font-bold shrink-0 ${
                                  exists ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--studio-ink)]'
                                }`}
                              >
                                {exists ? 'انتخاب' : '+ افزودن'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {filteredWidgets.length === 0 && (target !== 'home' || filteredBuiltins.length === 0) && (
                    <div className="py-8 text-center text-xs text-[var(--mut)]">المانی با این عبارت پیدا نشد.</div>
                  )}
                </>
              )}

              {/* ---------- TAB 2: ELEMENTOR 3-TAB INSPECTOR ---------- */}
              {panelTab === 'edit' &&
                (selectedBlock ? (
                  <StudioElementInspector
                    block={selectedBlock}
                    parentId={selectedParentId}
                    target={target}
                    subTab={editSubTab}
                    onSubTabChange={setEditSubTab}
                    heroHeadline={heroHeadline}
                    heroSubheadline={heroSubheadline}
                    promoBannerText={promoBannerText}
                    onChangeHero={(field, val) => {
                      if (field === 'headline') setHeroHeadline(val);
                      else if (field === 'subheadline') setHeroSubheadline(val);
                      else setPromoBannerText(val);
                      setDirty(true);
                    }}
                    actionOptions={actionOptions}
                    mediaLibrary={mediaLibrary}
                    onMediaUploaded={handleMediaUploaded}
                    onMediaDeleted={handleMediaDeleted}
                    onUpdate={(updater) => updateBlockWithDebounceHistory(selectedBlock.id, updater)}
                    onSelectParent={() => {
                      if (selectedParentId) setSelectedId(selectedParentId);
                    }}
                    onAddColumnToContainer={handleAddColumnToContainer}
                    onOpenWidgetsForContainer={(id) => {
                      setExplicitInsertParentId(id);
                      setPanelTab('widgets');
                    }}
                    onDuplicate={handleDuplicateNode}
                    onToggleVisible={handleToggleVisible}
                    onDelete={handleDeleteNode}
                    onSaveAsTemplate={(blk) => {
                      setSaveTemplateBlock(blk);
                      setSaveTemplateName(getBlockLabel(blk));
                    }}
                    studio={liveStudioSnapshot}
                    customPages={allPages}
                    onMediaChanged={() => onStudioChanged?.(false)}
                    onSaveAsGlobal={handleSaveAsGlobal}
                    onEditGlobalTemplate={(tplId) => setTarget(`global:${tplId}`)}
                    onUnlinkGlobal={handleUnlinkGlobal}
                  />
                ) : (
                  <div className="py-10 text-center space-y-3">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--studio-soft)] text-[var(--studio-ink)]">
                      <SlidersHorizontal className="h-5 w-5" />
                    </div>
                    <div className="text-xs font-extrabold text-[var(--ink)]">هیچ المانی انتخاب نشده است</div>
                    <p className="text-[11px] text-[var(--mut)] leading-relaxed">
                      روی هر بخش، کارت یا کانتینر در صفحه کلیک کنید تا محتوا، رنگ، فاصله و لینک آن را ویرایش کنید.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setPanelTab('widgets')}
                        className="rounded-lg bg-[var(--primary)] px-3 py-1.5 text-[11px] font-bold text-white"
                      >
                        افزودن المان
                      </button>
                      <button
                        type="button"
                        onClick={() => setPanelTab('site')}
                        className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-[11px] font-bold text-[var(--ink)]"
                      >
                        تنظیمات لوگو
                      </button>
                    </div>
                  </div>
                ))}

              {/* ---------- TAB 3: SITE SETTINGS & LOGO ---------- */}
              {panelTab === 'site' && (
                <StudioSiteSettingsPanel
                  theme={themeDraft}
                  promoBannerText={promoBannerText}
                  enablePromoBanner={enablePromoBanner}
                  mediaLibrary={mediaLibrary}
                  saving={themeSaving}
                  dirty={themeDirty}
                  onChangeTheme={(next) => {
                    setThemeDraft(next);
                    setThemeDirty(true);
                  }}
                  onChangePromo={(text, enabled) => {
                    setPromoBannerText(text);
                    setEnablePromoBanner(enabled);
                    setThemeDirty(true);
                    setDirty(true);
                  }}
                  onMediaUploaded={handleMediaUploaded}
                  onMediaDeleted={handleMediaDeleted}
                  onSaveNow={handleSaveThemeOnly}
                  studio={liveStudioSnapshot}
                  customPages={allPages}
                  onProSaved={(msg) => onPublished(msg)}
                  onProError={onError}
                  onOpenHeaderPart={() => setTarget('tpl:header')}
                  onOpenFooterPart={() => setTarget('tpl:footer')}
                />
              )}

              {/* ---------- TAB 4: NAVIGATOR TREE ---------- */}
              {panelTab === 'layers' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-[var(--line)] pb-2 text-[11px]">
                    <span className="font-extrabold text-[var(--ink)]">ساختار درختی صفحه</span>
                    <span className="text-[var(--mut)] tabular-nums">
                      {toPersianDigits(totalNodeCount)} از {toPersianDigits(MAX_BUILDER_NODES)}
                    </span>
                  </div>
                  {blocks.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[var(--mut)]">صفحه هنوز خالی است.</div>
                  ) : (
                    <div className="space-y-0.5">{renderNavigatorNodes(blocks)}</div>
                  )}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* ==================== INTERACTIVE RESPONSIVE CANVAS ==================== */}
        <main
          onClick={() => {
            if (!cleanPreview) setDropTarget(null);
          }}
          className={`${
            mobilePane === 'canvas' || cleanPreview ? 'block' : 'hidden lg:block'
          } flex-1 min-w-0 overflow-y-auto studio-canvas-grid p-3 sm:p-6 relative`}
        >
          {cleanPreview && (
            <div className="sticky top-2 z-40 flex justify-end mb-2 pointer-events-none">
              <button
                type="button"
                onClick={() => setCleanPreview(false)}
                className="pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E1B4B] px-3.5 text-xs font-bold text-white shadow-lg hover:bg-[#312E81]"
              >
                <EyeOff className="h-3.5 w-3.5" />
                <span>بازگشت به حالت ویرایش</span>
              </button>
            </div>
          )}

          <div
            style={previewThemeStyle}
            className={`mx-auto w-full rounded-2xl border border-[var(--line)] bg-[var(--bg)] shadow-lg transition-[max-width] duration-200 overflow-x-clip ${
              viewport === 'mobile' ? 'max-w-[390px]' : viewport === 'tablet' ? 'max-w-[768px]' : 'max-w-[1180px]'
            }`}
          >
            {/* Optional Promo Banner */}
            {enablePromoBanner && promoBannerText.trim() && (
              <div
                onClick={() => {
                  if (cleanPreview) return;
                  setPanelTab('site');
                  setMobilePane('panel');
                }}
                className={`bg-[var(--primary)] px-4 py-1.5 text-center text-[11px] font-bold text-white ${
                  !cleanPreview ? 'cursor-pointer hover:opacity-92' : ''
                }`}
                title={!cleanPreview ? 'برای ویرایش نوار اعلان کلیک کنید' : undefined}
              >
                {promoBannerText}
              </div>
            )}

            {/* Clickable Live Site Header with StudioBrandLogo */}
            <div
              style={headerBgStyle}
              className="flex h-14 items-center justify-between gap-4 border-b border-[var(--line)] bg-[var(--card)] px-4 sm:px-6"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (cleanPreview) return;
                  setPanelTab('site');
                  setMobilePane('panel');
                }}
                title={!cleanPreview ? 'برای تغییر لوگو، آیکن یا نام برند کلیک کنید' : undefined}
                className={`inline-flex items-center gap-2 rounded-lg px-1.5 py-1 whitespace-nowrap shrink-0 transition-all ${
                  !cleanPreview ? 'hover:ring-2 hover:ring-[#4338CA]/50' : ''
                }`}
              >
                <StudioBrandLogo theme={themeDraft} isDark={isDark} compact />
                {!cleanPreview && (
                  <span className="hidden sm:inline text-[9px] font-bold text-[var(--studio-ink)] bg-[var(--studio-soft)] px-1.5 py-0.5 rounded">
                    ویرایش لوگو
                  </span>
                )}
              </button>

              {viewport !== 'mobile' && (
                <div className="flex items-center gap-5 text-xs font-medium text-[var(--mut)]">
                  <span>خانه</span>
                  <span>مراکز</span>
                  <span>فروشگاه</span>
                  <span>باشگاه</span>
                </div>
              )}

              <span className="rounded-xl bg-[var(--primary)] px-3 py-1.5 text-[11px] font-bold text-white whitespace-nowrap shrink-0">
                {themeDraft.headerCtaLabel?.trim() || 'ورود / ثبت‌نام'}
              </span>
            </div>

            {/* Context Strip for Custom Page / System Template / Popup / Global Widget */}
            {(activePage || activeSysMeta || activePopup || activeGlobalTpl) && (
              <div className="border-b border-[var(--line)] bg-[var(--surface)]/50 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-extrabold text-[var(--ink)]">{activeTargetTitle}</span>
                  {activePage?.description && <span className="text-[var(--mut)] ms-2">{activePage.description}</span>}
                  {activeSysMeta?.description && <span className="text-[var(--mut)] ms-2">{activeSysMeta.description}</span>}
                  {activeGlobalTpl && (
                    <span className="text-amber-700 dark:text-amber-300 ms-2 font-semibold">
                      تغییرات در تمام صفحات متصل اعمال می‌شود
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {activePage && (
                    <span className="text-[11px] text-[var(--mut)] font-mono-tabular" dir="ltr">
                      ?page={activePage.slug}
                    </span>
                  )}
                  {activeSysKey && activeSysSaved && (
                    <button
                      type="button"
                      onClick={() => handleResetSystemTemplate(activeSysKey)}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 text-[10px] font-bold text-[var(--ink)] hover:border-rose-400 hover:text-rose-600 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3 w-3" />
                      بازنشانی پیش‌فرض
                    </button>
                  )}
                  {activePopup && (
                    <button
                      type="button"
                      onClick={() => setPopupModalState({ open: true, popup: activePopup })}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 text-[10px] font-bold text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap"
                    >
                      <Settings className="h-3 w-3" />
                      قوانین نمایش
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Page Body */}
            <div className="p-4 sm:p-6 pt-8 space-y-2 min-h-[420px]">
              {blocks.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--surface)]/30 py-14 px-6 text-center space-y-3">
                  <div className="text-sm font-extrabold text-[var(--ink)]">این صفحه هنوز خالی است</div>
                  <p className="text-xs text-[var(--mut)] max-w-md mx-auto leading-relaxed">
                    یک کانتینر ستون‌بندی بسازید، از پنل المان‌ها کارت و تیتر بکشید یا یکی از قالب‌های آماده را وارد کنید.
                  </p>
                </div>
              ) : (
                <>
                  {renderDropZone(null, 0)}
                  {blocks.map((block, idx) => (
                    <div key={block.id} className={cleanPreview ? 'mb-5 last:mb-0' : 'pt-4'}>
                      {renderCanvasNode(block, idx, blocks.length, null, false)}
                      {renderDropZone(null, idx + 1)}
                    </div>
                  ))}
                </>
              )}

              {/* Bottom Elementor Add-Section Box */}
              {!cleanPreview && (
                <div className="mt-6 rounded-2xl border border-dashed border-[var(--line)] bg-[var(--surface)]/35 p-4 sm:p-5 text-center space-y-4">
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPresetPickerOpen((o) => !o)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#4338CA] px-4 text-xs font-extrabold text-white hover:bg-[#3730A3] shadow-sm"
                    >
                      <Plus className="h-4 w-4" />
                      <span>افزودن کانتینر جدید</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddCustomWidget('CustomCardBlock', null)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-4 text-xs font-bold text-[var(--ink)] hover:border-[#4338CA]"
                    >
                      <CreditCard className="h-4 w-4 text-[var(--studio-ink)]" />
                      <span>افزودن کارت جدید</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTemplatesOpen(true)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-4 text-xs font-bold text-[var(--ink)] hover:border-[#4338CA]"
                    >
                      <LayoutTemplate className="h-4 w-4 text-[var(--studio-ink)]" />
                      <span>قالب‌های آماده</span>
                    </button>
                  </div>

                  {presetPickerOpen && (
                    <div className="space-y-2.5 pt-2 border-t border-[var(--line)]">
                      <div className="text-[11px] font-bold text-[var(--mut)]">ساختار ستون‌های کانتینر را انتخاب کنید</div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-w-2xl mx-auto">
                        {CONTAINER_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleAddContainerPreset(preset.id, null)}
                            className="group rounded-xl border border-[var(--line)] bg-[var(--card)] p-3 hover:border-[#4338CA] hover:bg-[var(--studio-soft)]/40 transition-colors space-y-2"
                          >
                            <div className="flex items-stretch gap-1 h-8">
                              {preset.bars.map((w, i) => (
                                <span
                                  key={i}
                                  style={{ flexGrow: w }}
                                  className="rounded-sm bg-[var(--mut)]/25 group-hover:bg-[#4338CA]/55 transition-colors"
                                />
                              ))}
                            </div>
                            <div className="text-[10px] font-bold text-[var(--ink)]">{preset.label}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Clickable Live Site Footer */}
            <footer
              onClick={() => {
                if (cleanPreview) return;
                setPanelTab('site');
                setMobilePane('panel');
              }}
              className={`border-t border-[var(--line)] bg-[var(--card)]/70 px-5 py-4 text-center space-y-1.5 ${
                !cleanPreview ? 'cursor-pointer hover:bg-[var(--surface)]/70' : ''
              }`}
              title={!cleanPreview ? 'برای ویرایش متن فوتر کلیک کنید' : undefined}
            >
              <div className="flex justify-center">
                <StudioBrandLogo theme={{ ...themeDraft, logoHeightPx: 26 }} isDark={isDark} compact />
              </div>
              <p className="text-[11px] font-medium text-[var(--mut)]">
                {themeDraft.footerText || '© ۱۴۰۵ آراسته'}
              </p>
            </footer>
          </div>
        </main>

        {/* DOCKED END-SIDE NAVIGATOR (XL+) */}
        {navigatorOpen && !cleanPreview && (
          <aside className="hidden xl:flex w-[240px] shrink-0 border-s border-[var(--line)] bg-[var(--card)] flex-col min-h-0">
            <div className="flex items-center justify-between border-b border-[var(--line)] px-3 py-2.5 shrink-0">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--ink)]">
                <Layers className="h-3.5 w-3.5 text-[var(--studio-ink)]" />
                <span>ساختار صفحه</span>
              </div>
              <button
                type="button"
                onClick={() => setNavigatorOpen(false)}
                className="p-1 rounded text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--surface)]"
                aria-label="بستن ساختار"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {blocks.length === 0 ? (
                <div className="py-8 text-center text-[11px] text-[var(--mut)]">صفحه خالی است.</div>
              ) : (
                renderNavigatorNodes(blocks)
              )}
            </div>
            <div className="border-t border-[var(--line)] px-3 py-2 text-[10px] text-[var(--mut)] flex items-center justify-between tabular-nums">
              <span>کل المان‌ها</span>
              <span>
                {toPersianDigits(totalNodeCount)} / {toPersianDigits(MAX_BUILDER_NODES)}
              </span>
            </div>
          </aside>
        )}
      </div>

      {/* ==================== MODAL 1: TEMPLATES LIBRARY ==================== */}
      {templatesOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setTemplatesOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[82vh] rounded-2xl border border-[var(--line)] bg-[var(--card)] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-3.5">
              <div>
                <h2 className="text-sm font-extrabold text-[var(--ink)]">کتابخانه قالب‌های آماده و ذخیره‌شده</h2>
                <p className="text-[11px] text-[var(--mut)] mt-0.5">هر قالب را با یک کلیک به صفحه اضافه کنید و کاملاً شخصی‌سازی کنید.</p>
              </div>
              <button
                type="button"
                onClick={() => setTemplatesOpen(false)}
                className="p-1.5 rounded-lg text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--surface)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 border-b border-[var(--line)] px-5 py-2.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setTemplatesTab('ready')}
                className={`rounded-lg px-3 py-1.5 ${
                  templatesTab === 'ready' ? 'bg-[var(--studio-soft)] text-[var(--studio-ink)]' : 'text-[var(--mut)] hover:bg-[var(--surface)]'
                }`}
              >
                قالب‌های آماده ({toPersianDigits(STUDIO_SECTION_TEMPLATES.length)})
              </button>
              <button
                type="button"
                onClick={() => setTemplatesTab('mine')}
                className={`rounded-lg px-3 py-1.5 ${
                  templatesTab === 'mine' ? 'bg-[var(--studio-soft)] text-[var(--studio-ink)]' : 'text-[var(--mut)] hover:bg-[var(--surface)]'
                }`}
              >
                قالب‌های من ({toPersianDigits(savedTemplates.length)})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {templatesTab === 'ready' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {STUDIO_SECTION_TEMPLATES.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold text-[var(--studio-ink)]">{tpl.category}</div>
                        <div className="text-xs font-extrabold text-[var(--ink)]">{tpl.name}</div>
                        <p className="text-[11px] text-[var(--mut)] leading-relaxed">{tpl.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleInsertTemplate(tpl.build())}
                        className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg bg-[var(--primary)] text-[11px] font-bold text-white hover:opacity-92"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>درج در صفحه</span>
                      </button>
                    </div>
                  ))}
                </div>
              ) : savedTemplates.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <div className="text-xs font-bold text-[var(--ink)]">هنوز قالبی ذخیره نکرده‌اید</div>
                  <p className="text-[11px] text-[var(--mut)]">
                    روی هر کارت یا کانتینر در بوم کلیک کنید و آیکن «ذخیره به عنوان قالب» را بزنید تا اینجا نگهداری شود.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {savedTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 text-[10px] font-semibold text-[var(--mut)]">
                          <span>{tpl.category}</span>
                          {tpl.isGlobal && (
                            <span className="inline-flex items-center gap-0.5 text-amber-700 dark:text-amber-300 font-bold">
                              <Globe className="h-3 w-3" />
                              سراسری
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-extrabold text-[var(--ink)] mt-0.5">{tpl.name}</div>
                        <div className="text-[10px] text-[var(--mut)] mt-1 tabular-nums">
                          {toPersianDigits(countBlocksInTree([tpl.block]))} المان
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleInsertTemplate(tpl.block, tpl.isGlobal ? tpl.id : undefined)}
                          className="flex-1 inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-[var(--primary)] text-[11px] font-bold text-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>درج</span>
                        </button>
                        {confirmDeleteTplId === tpl.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteSavedTemplate(tpl.id)}
                            className="h-8 rounded-lg bg-red-600 px-2.5 text-[11px] font-bold text-white"
                          >
                            تأیید حذف
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTplId(tpl.id)}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--line)] text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                            title="حذف قالب"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL 2: SAVE AS TEMPLATE ==================== */}
      {saveTemplateBlock && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setSaveTemplateBlock(null)}
        >
          <form
            onSubmit={handleSaveTemplate}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[var(--ink)]">ذخیره به عنوان قالب قابل استفاده مجدد</h2>
              <button type="button" onClick={() => setSaveTemplateBlock(null)} className="text-[var(--mut)] hover:text-[var(--ink)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">نام قالب</label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={saveTemplateName}
                  onChange={(e) => setSaveTemplateName(e.target.value)}
                  placeholder="مثلاً: کارت پیشنهاد ویژه فیشال"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">دسته‌بندی</label>
                <select
                  value={saveTemplateCat}
                  onChange={(e) => setSaveTemplateCat(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                >
                  <option value="قالب‌های من">قالب‌های من</option>
                  <option value="کارت‌ها">کارت‌ها</option>
                  <option value="هیرو و بنر">هیرو و بنر</option>
                  <option value="تعرفه و پکیج">تعرفه و پکیج</option>
                  <option value="بخش‌های ترکیبی">بخش‌های ترکیبی</option>
                </select>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSaveTemplateBlock(null)}
                className="h-9 rounded-lg border border-[var(--line)] px-3.5 text-xs font-semibold text-[var(--ink)]"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingTemplate || !saveTemplateName.trim()}
                className="h-9 rounded-lg bg-[var(--primary)] px-4 text-xs font-bold text-white disabled:opacity-50"
              >
                {savingTemplate ? 'در حال ذخیره...' : 'ذخیره قالب'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL 3: QUICK NEW PAGE ==================== */}
      {newPageOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setNewPageOpen(false)}
        >
          <form
            onSubmit={handleCreatePage}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[var(--ink)]">ساخت صفحه اختصاصی جدید</h2>
              <button type="button" onClick={() => setNewPageOpen(false)} className="text-[var(--mut)] hover:text-[var(--ink)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">عنوان صفحه</label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={newPageTitle}
                  onChange={(e) => setNewPageTitle(e.target.value)}
                  placeholder="مثلاً: درباره ما یا تعرفه خدمات"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">نشانی کوتاه انگلیسی (اختیاری)</label>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={40}
                  value={newPageSlug}
                  onChange={(e) => setNewPageSlug(e.target.value)}
                  placeholder="about-us"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">توضیح کوتاه</label>
                <input
                  type="text"
                  maxLength={140}
                  value={newPageDesc}
                  onChange={(e) => setNewPageDesc(e.target.value)}
                  placeholder="معرفی کوتاه صفحه..."
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                />
              </div>
              <div className="space-y-1.5 text-xs pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={newPageInNav} onChange={(e) => setNewPageInNav(e.target.checked)} className="accent-[var(--primary)]" />
                  <span>نمایش در منوی بالای سایت</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={newPageInFooter} onChange={(e) => setNewPageInFooter(e.target.checked)} className="accent-[var(--primary)]" />
                  <span>نمایش در لینک‌های فوتر</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={newPagePublished} onChange={(e) => setNewPagePublished(e.target.checked)} className="accent-[var(--primary)]" />
                  <span>انتشار فوری</span>
                </label>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setNewPageOpen(false)}
                className="h-9 rounded-lg border border-[var(--line)] px-3.5 text-xs font-semibold text-[var(--ink)]"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={creatingPage || !newPageTitle.trim()}
                className="h-9 rounded-lg bg-[var(--primary)] px-4 text-xs font-bold text-white disabled:opacity-50"
              >
                {creatingPage ? 'در حال ساخت...' : 'ساخت و ورود به طراحی'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* ==================== ELEMENTOR PRO MODALS & CONTEXT MENU ==================== */}
      <ThemeBuilderHubModal
        open={hubOpen}
        onClose={() => setHubOpen(false)}
        studio={liveStudioSnapshot}
        customPages={allPages}
        homeBlockCount={target === 'home' ? blocks.length : cmsHome.blocks.length}
        activeTarget={target}
        onSelectTarget={(nextTarget) => {
          setTarget(nextTarget);
          setHubOpen(false);
        }}
        onResetSystemTemplate={handleResetSystemTemplate}
        onCreatePage={() => {
          setHubOpen(false);
          setNewPageOpen(true);
        }}
        onCreatePopup={() => {
          setHubOpen(false);
          setPopupModalState({ open: true, popup: null });
        }}
        onDeletePopup={handleDeletePopup}
      />

      <StudioPluginManagerModal
        open={pluginsOpen}
        onClose={() => setPluginsOpen(false)}
        initialPlugins={studio.plugins}
        onChanged={() => onStudioChanged?.(false)}
      />

      <PopupSettingsModal
        open={popupModalState.open}
        popup={popupModalState.popup}
        onClose={() => setPopupModalState({ open: false, popup: null })}
        onSaved={(saved, isNew) => {
          setLocalPopups((prev) => (isNew ? [saved, ...prev] : prev.map((p) => (p.id === saved.id ? saved : p))));
          setPopupModalState({ open: false, popup: null });
          if (isNew) setTarget(`popup:${saved.id}`);
          onPublished(isNew ? `پاپ‌آپ «${saved.name}» ساخته شد.` : `تنظیمات پاپ‌آپ «${saved.name}» ذخیره شد.`);
        }}
        onError={onError}
      />

      <CommandFinderModal
        open={finderOpen}
        onClose={() => setFinderOpen(false)}
        studio={liveStudioSnapshot}
        customPages={allPages}
        onSelectTarget={(nextTarget) => {
          setTarget(nextTarget);
          setFinderOpen(false);
        }}
        onAddWidget={(type) => {
          handleAddCustomWidget(type);
          setFinderOpen(false);
        }}
        onOpenTool={(tool) => {
          setFinderOpen(false);
          if (tool === 'hub') setHubOpen(true);
          else if (tool === 'revisions') setRevisionsOpen(true);
          else if (tool === 'submissions') setSubmissionsOpen(true);
          else if (tool === 'json') setJsonModalOpen(true);
          else if (tool === 'site') {
            setCleanPreview(false);
            setPanelTab('site');
          } else if (tool === 'new_popup') setPopupModalState({ open: true, popup: null });
          else if (tool === 'new_page') setNewPageOpen(true);
        }}
      />

      <RevisionHistoryModal
        open={revisionsOpen}
        targetKey={target}
        onClose={() => setRevisionsOpen(false)}
        onRestored={(restored) => {
          const sorted = normalizeTreeOrders(restored);
          setBlocks(sorted);
          setSelectedId(sorted[0]?.id ?? null);
          setDirty(false);
          setRevisionsOpen(false);
          onPublished('نسخه انتخاب‌شده با موفقیت بازیابی شد.');
        }}
        onError={onError}
      />

      <JsonExportImportModal
        open={jsonModalOpen}
        targetKey={target}
        targetTitle={activeTargetTitle}
        blocks={blocks}
        homeBlocks={target === 'home' ? blocks : cmsHome.blocks}
        studio={liveStudioSnapshot}
        onClose={() => setJsonModalOpen(false)}
        onImported={(msg, nextBlocks) => {
          if (nextBlocks) {
            const sorted = normalizeTreeOrders(nextBlocks);
            setBlocks(sorted);
            setSelectedId(sorted[0]?.id ?? null);
            setDirty(false);
          }
          setJsonModalOpen(false);
          onPublished(msg);
        }}
        onError={onError}
      />

      <FormSubmissionsModal open={submissionsOpen} onClose={() => setSubmissionsOpen(false)} />

      <CanvasContextMenu
        menu={contextMenu}
        hasClipboardBlock={Boolean(clipboardBlock)}
        hasClipboardStyle={Boolean(clipboardStyle)}
        isCustom={Boolean(contextMenu && isCustomBlock(contextMenu.block.type))}
        onClose={() => setContextMenu(null)}
        onCopyBlock={() => {
          if (contextMenu) {
            setClipboardBlock(cloneBlockWithFreshIds(contextMenu.block, false));
            onNotice?.('المان کپی شد.');
          }
          setContextMenu(null);
        }}
        onPasteBlock={() => {
          if (contextMenu) handlePasteAfter(contextMenu.block);
          setContextMenu(null);
        }}
        onCopyStyle={() => {
          if (contextMenu?.block.style) {
            setClipboardStyle({ ...contextMenu.block.style });
            onNotice?.('استایل المان کپی شد.');
          }
          setContextMenu(null);
        }}
        onPasteStyle={() => {
          if (contextMenu && clipboardStyle) {
            updateBlockWithDebounceHistory(contextMenu.block.id, (b) => ({
              ...b,
              style: { ...(b.style || {}), ...clipboardStyle },
            }));
            onNotice?.('استایل اعمال شد.');
          }
          setContextMenu(null);
        }}
        onDuplicate={() => {
          if (contextMenu) handleDuplicateNode(contextMenu.block.id);
          setContextMenu(null);
        }}
        onToggleVisible={() => {
          if (contextMenu) handleToggleVisible(contextMenu.block.id);
          setContextMenu(null);
        }}
        onSaveTemplate={() => {
          if (contextMenu) {
            setSaveTemplateBlock(contextMenu.block);
            setSaveTemplateName(getBlockLabel(contextMenu.block));
          }
          setContextMenu(null);
        }}
        onSaveGlobal={() => {
          if (contextMenu) void handleSaveAsGlobal(contextMenu.block);
          setContextMenu(null);
        }}
        onDelete={() => {
          if (contextMenu) handleDeleteNode(contextMenu.block.id);
          setContextMenu(null);
        }}
      />
    </div>
  );
}
