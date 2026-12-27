import type {
  CmsBlock,
  CmsBlockDisplayCondition,
  CmsBlockType,
  StudioAudienceCondition,
  StudioPopupTargetPage,
  StudioSavedTemplate,
  StudioSystemTemplateKey,
  UserRole,
} from '../shared/types';

export interface StudioDynamicContext {
  brandName?: string;
  brandTagline?: string;
  provider?: {
    id?: string;
    name?: string;
    neighborhood?: string;
    city?: string;
    rating?: string;
    reviewCount?: string;
    experience?: string;
    bookings?: string;
    category?: string;
    address?: string;
    staffCount?: string;
    serviceCount?: string;
  };
  staff?: {
    id?: string;
    name?: string;
    title?: string;
    rating?: string;
    reviewCount?: string;
    experience?: string;
    bookings?: string;
  };
  salon?: {
    name?: string;
    neighborhood?: string;
  };
  user?: {
    name?: string;
    mobile?: string;
    roleLabel?: string;
  };
  stats?: {
    productCount?: string;
    providerCount?: string;
  };
}

export interface StudioViewerContext {
  isLoggedIn: boolean;
  roles: UserRole[];
}

export interface StudioSystemTemplateMeta {
  key: StudioSystemTemplateKey;
  title: string;
  shortTitle: string;
  description: string;
  group: 'parts' | 'customer' | 'dynamic' | 'partner';
  groupLabel: string;
  icon: string;
  previewRoute: string;
  allowedSlots: CmsBlockType[];
  defaultBlocks: () => CmsBlock[];
}

export function isSlotBlock(type: CmsBlockType): boolean {
  return type.startsWith('Slot');
}

export const SLOT_BLOCK_META: Record<
  string,
  {
    label: string;
    desc: string;
    pageHint: string;
    configurable?: ('heroVariant' | 'showHighlights' | 'showStickyRail' | 'defaultTab' | 'compactKpis')[];
  }
> = {
  SlotProviderHero: {
    label: 'گالری و تصویر شاخص مرکز',
    desc: 'موزاییک ۵ تصویر کلینیک/سالن به همراه باز شدن تمام‌صفحه گالری',
    pageHint: 'پروفایل مرکز',
    configurable: ['heroVariant'],
  },
  SlotProviderHeader: {
    label: 'هدر هویتی مرکز و دکمه رزرو',
    desc: 'نام، آواتار، امتیاز، نشانی، نشان تأیید و دکمه اصلی رزرو',
    pageHint: 'پروفایل مرکز',
  },
  SlotProviderKpis: {
    label: 'نوار شاخص‌های اعتماد (KPI)',
    desc: 'امتیاز، تعداد نظر، سابقه، رزروهای موفق و تعداد متخصصان',
    pageHint: 'پروفایل مرکز',
    configurable: ['compactKpis'],
  },
  SlotProviderTabs: {
    label: 'تب‌های خدمات، متخصصان و نظرات',
    desc: 'بخش اصلی پروفایل کلینیک شامل لیست خدمات، تیم، نمونه‌کار، نظرات و ستون رزرو',
    pageHint: 'پروفایل مرکز',
    configurable: ['defaultTab', 'showHighlights', 'showStickyRail'],
  },
  SlotSpecialistHero: {
    label: 'بخش معرفی و پرتره متخصص',
    desc: 'تصویر پرتره/مونوگرام، سمت تخصصی، نقل‌قول و دکمه رزرو با این متخصص',
    pageHint: 'پروفایل متخصص',
    configurable: ['heroVariant'],
  },
  SlotSpecialistKpis: {
    label: 'شاخص‌های عملکرد متخصص',
    desc: 'امتیاز، تعداد مراجعین راضی، سابقه فعالیت و تعداد خدمات قابل ارائه',
    pageHint: 'پروفایل متخصص',
    configurable: ['compactKpis'],
  },
  SlotSpecialistTabs: {
    label: 'تب‌های خدمات، نمونه‌کار و نظرات متخصص',
    desc: 'خدمات قابل رزرو، گالری قبل و بعد، نظرات با نمودار امتیاز و مدارک',
    pageHint: 'پروفایل متخصص',
    configurable: ['defaultTab'],
  },
  SlotSearchExplorer: {
    label: 'جستجو و نقشه مراکز',
    desc: 'نوار فیلترها، نقشه تعاملی و فهرست زنده کلینیک‌ها و سالن‌ها',
    pageHint: 'نقشه و رزرو',
  },
  SlotShopCatalog: {
    label: 'ویترین فروشگاه محصولات',
    desc: 'جستجو، دسته‌بندی و شبکه کارت‌های محصولات مراقبتی و استعلام خرید',
    pageHint: 'فروشگاه',
  },
  SlotCustomerAccount: {
    label: 'نوبت‌ها، کیف‌پول و حساب مشتری',
    desc: 'مدیریت نوبت‌ها، باشگاه امتیازها، علاقه‌مندی‌ها، پیام‌ها و پروفایل کاربر',
    pageHint: 'حساب مشتری',
  },
  SlotProviderWorkspace: {
    label: 'میزکار کامل سرویس‌دهنده (آراسته‌پرو)',
    desc: 'داشبورد مدیریت سالن، تقویم، پذیرش، انبارداری، حسابداری و CRM',
    pageHint: 'پنل سرویس‌دهنده',
  },
  SlotStaffWorkspace: {
    label: 'پورتال اختصاصی متخصص همکار',
    desc: 'عملکرد شخصی، درآمد، نوبت‌های من، نظرات و برداشت از انبار',
    pageHint: 'پورتال متخصص',
  },
};

export const STUDIO_SYSTEM_TEMPLATES: StudioSystemTemplateMeta[] = [
  {
    key: 'provider_profile',
    title: 'قالب صفحه کلینیک و سالن',
    shortTitle: 'پروفایل کلینیک / سالن',
    description: 'طراحی چیدمان صفحه تک‌مرکز، ترتیب گالری و تب‌ها و افزودن بنر یا فرم اختصاصی با تگ‌های پویا',
    group: 'dynamic',
    groupLabel: 'قالب‌های پویا (محتوای زنده)',
    icon: 'Building2',
    previewRoute: 'tpl:provider_profile',
    allowedSlots: ['SlotProviderHero', 'SlotProviderHeader', 'SlotProviderKpis', 'SlotProviderTabs'],
    defaultBlocks: (): CmsBlock[] => [
      { id: 'slot-prov-hero', type: 'SlotProviderHero', title: 'گالری و تصویر شاخص مرکز', visible: true, order: 1, props: { heroVariant: 'mosaic' } as CmsBlock['props'] },
      { id: 'slot-prov-header', type: 'SlotProviderHeader', title: 'هدر هویتی مرکز', visible: true, order: 2, props: {} as CmsBlock['props'] },
      { id: 'slot-prov-kpis', type: 'SlotProviderKpis', title: 'شاخص‌های اعتماد (KPI)', visible: true, order: 3, props: { compactKpis: false } as CmsBlock['props'] },
      { id: 'slot-prov-tabs', type: 'SlotProviderTabs', title: 'تب‌های خدمات، متخصصان و نظرات', visible: true, order: 4, props: { defaultTab: 'overview', showHighlights: true, showStickyRail: true } as CmsBlock['props'] },
    ],
  },
  {
    key: 'specialist_profile',
    title: 'قالب صفحه پروفایل متخصص',
    shortTitle: 'پروفایل متخصص',
    description: 'شخصی‌سازی کامل صفحه اختصاصی هر متخصص (پرتره، آمار، نمونه‌کار، نظرات و بلوک‌های اضافه)',
    group: 'dynamic',
    groupLabel: 'قالب‌های پویا (محتوای زنده)',
    icon: 'UserCheck',
    previewRoute: 'tpl:specialist_profile',
    allowedSlots: ['SlotSpecialistHero', 'SlotSpecialistKpis', 'SlotSpecialistTabs'],
    defaultBlocks: (): CmsBlock[] => [
      { id: 'slot-staff-hero', type: 'SlotSpecialistHero', title: 'معرفی و پرتره متخصص', visible: true, order: 1, props: { heroVariant: 'split' } as CmsBlock['props'] },
      { id: 'slot-staff-kpis', type: 'SlotSpecialistKpis', title: 'شاخص‌های عملکرد متخصص', visible: true, order: 2, props: { compactKpis: false } as CmsBlock['props'] },
      { id: 'slot-staff-tabs', type: 'SlotSpecialistTabs', title: 'تب‌های خدمات، نمونه‌کار و نظرات', visible: true, order: 3, props: { defaultTab: 'overview' } as CmsBlock['props'] },
    ],
  },
  {
    key: 'search',
    title: 'صفحه نقشه، جستجو و رزرو',
    shortTitle: 'جستجو و نقشه',
    description: 'افزودن بنر کمپین، راهنمای رزرو یا بلوک‌های تبلیغاتی بالا و پایین صفحه جستجو',
    group: 'customer',
    groupLabel: 'صفحات مشتری',
    icon: 'MapPin',
    previewRoute: 'tpl:search',
    allowedSlots: ['SlotSearchExplorer'],
    defaultBlocks: () => [
      { id: 'slot-search-main', type: 'SlotSearchExplorer', title: 'جستجو و نقشه مراکز', visible: true, order: 1, props: {} },
    ],
  },
  {
    key: 'shop',
    title: 'صفحه فروشگاه محصولات',
    shortTitle: 'فروشگاه',
    description: 'طراحی هیرو فروشگاه، شمارش معکوس جشنواره، مزایا و راهنمای خرید در کنار محصولات',
    group: 'customer',
    groupLabel: 'صفحات مشتری',
    icon: 'ShoppingBag',
    previewRoute: 'tpl:shop',
    allowedSlots: ['SlotShopCatalog'],
    defaultBlocks: () => [
      { id: 'slot-shop-main', type: 'SlotShopCatalog', title: 'ویترین فروشگاه محصولات', visible: true, order: 1, props: {} },
    ],
  },
  {
    key: 'customer_account',
    title: 'صفحه حساب کاربری و نوبت‌های مشتری',
    shortTitle: 'حساب و نوبت مشتری',
    description: 'افزودن پیام خوش‌آمد، بنر باشگاه مشتریان یا فرم پشتیبانی در صفحه حساب مشتری',
    group: 'customer',
    groupLabel: 'صفحات مشتری',
    icon: 'User',
    previewRoute: 'tpl:customer_account',
    allowedSlots: ['SlotCustomerAccount'],
    defaultBlocks: () => [
      { id: 'slot-acct-main', type: 'SlotCustomerAccount', title: 'نوبت‌ها و حساب مشتری', visible: true, order: 1, props: {} },
    ],
  },
  {
    key: 'provider_portal',
    title: 'صفحه پنل سرویس‌دهنده (سالن‌ها)',
    shortTitle: 'پنل سرویس‌دهنده',
    description: 'اطلاعیه‌های مدیریتی، بنرهای آموزشی، دعوت به ارتقای پلن و کارت‌های ویژه بالای میزکار سالن',
    group: 'partner',
    groupLabel: 'پنل سرویس‌دهنده و همکار',
    icon: 'Briefcase',
    previewRoute: 'tpl:provider_portal',
    allowedSlots: ['SlotProviderWorkspace'],
    defaultBlocks: () => [
      { id: 'slot-prov-ws', type: 'SlotProviderWorkspace', title: 'میزکار کامل سرویس‌دهنده', visible: true, order: 1, props: {} },
    ],
  },
  {
    key: 'staff_portal',
    title: 'صفحه پورتال اختصاصی متخصص',
    shortTitle: 'پورتال متخصص همکار',
    description: 'پیام انگیزشی، راهنمای ثبت برداشت انبار و اطلاعیه‌ها در پنل اختصاصی پرسنل سالن',
    group: 'partner',
    groupLabel: 'پنل سرویس‌دهنده و همکار',
    icon: 'Award',
    previewRoute: 'tpl:staff_portal',
    allowedSlots: ['SlotStaffWorkspace'],
    defaultBlocks: () => [
      { id: 'slot-staff-ws', type: 'SlotStaffWorkspace', title: 'پورتال اختصاصی متخصص', visible: true, order: 1, props: {} },
    ],
  },
  {
    key: 'header',
    title: 'نوار بالای هدر (Announcement / Header Part)',
    shortTitle: 'نوار بالای هدر',
    description: 'طراحی نوار اعلان بالای سایت (شمارش معکوس، دکمه اقدام یا پیام کمپین) در همه صفحات',
    group: 'parts',
    groupLabel: 'بخش‌های سراسری سایت',
    icon: 'PanelTop',
    previewRoute: 'home',
    allowedSlots: [],
    defaultBlocks: () => [],
  },
  {
    key: 'footer',
    title: 'قالب فوتر سراسری سایت',
    shortTitle: 'فوتر سراسری',
    description: 'طراحی فوتر چندستونه اختصاصی با لینک‌ها، شبکه‌های اجتماعی، فرم خبرنامه و درباره برند',
    group: 'parts',
    groupLabel: 'بخش‌های سراسری سایت',
    icon: 'PanelBottom',
    previewRoute: 'home',
    allowedSlots: [],
    defaultBlocks: () => [],
  },
];

export function getSystemTemplateMeta(key: string): StudioSystemTemplateMeta | undefined {
  return STUDIO_SYSTEM_TEMPLATES.find((t) => t.key === key);
}

/* ==================== DYNAMIC TAGS ==================== */

export interface DynamicTagDef {
  token: string;
  label: string;
  group: string;
  sample: string;
}

export const DYNAMIC_TAG_CATALOG: DynamicTagDef[] = [
  { token: '{{brand.name}}', label: 'نام برند', group: 'سایت', sample: 'آراسته' },
  { token: '{{brand.tagline}}', label: 'شعار برند', group: 'سایت', sample: 'رزرو آنلاین کلینیک‌های معتبر' },
  { token: '{{provider.name}}', label: 'نام کلینیک / سالن', group: 'مرکز', sample: 'کلینیک تخصصی پوست آوا' },
  { token: '{{provider.neighborhood}}', label: 'محله مرکز', group: 'مرکز', sample: 'زعفرانیه' },
  { token: '{{provider.rating}}', label: 'امتیاز مرکز', group: 'مرکز', sample: '۴.۹' },
  { token: '{{provider.reviewCount}}', label: 'تعداد نظرات مرکز', group: 'مرکز', sample: '۱۴۲' },
  { token: '{{provider.experience}}', label: 'سابقه مرکز', group: 'مرکز', sample: '۱۱ سال' },
  { token: '{{provider.bookings}}', label: 'تعداد رزرو مرکز', group: 'مرکز', sample: '۱٬۲۸۰' },
  { token: '{{provider.staffCount}}', label: 'تعداد متخصصان', group: 'مرکز', sample: '۶' },
  { token: '{{staff.name}}', label: 'نام متخصص', group: 'متخصص', sample: 'دکتر مریم کیانی' },
  { token: '{{staff.title}}', label: 'سمت / تخصص', group: 'متخصص', sample: 'متخصص پوست، مو و لیزر' },
  { token: '{{staff.rating}}', label: 'امتیاز متخصص', group: 'متخصص', sample: '۴.۹' },
  { token: '{{staff.experience}}', label: 'سابقه متخصص', group: 'متخصص', sample: '۹ سال' },
  { token: '{{salon.name}}', label: 'نام سالن همکار', group: 'پنل همکار', sample: 'کلینیک تخصصی پوست آوا' },
  { token: '{{user.name}}', label: 'نام کاربر واردشده', group: 'کاربر', sample: 'سارا محمدی' },
  { token: '{{user.role}}', label: 'نقش کاربر', group: 'کاربر', sample: 'مشتری' },
];

export const STUDIO_PREVIEW_DYNAMIC_CONTEXT: StudioDynamicContext = {
  brandName: 'آراسته',
  brandTagline: 'رزرو آنلاین کلینیک‌های معتبر و سالن‌های زیبایی',
  provider: {
    id: 'prov-ava',
    name: 'کلینیک تخصصی پوست آوا',
    neighborhood: 'زعفرانیه',
    city: 'تهران',
    rating: '۴.۹',
    reviewCount: '۱۴۲',
    experience: '۱۱ سال',
    bookings: '۱٬۲۸۰',
    category: 'پوست و لیزر',
    address: 'تهران، زعفرانیه، خیابان مقدس اردبیلی',
    staffCount: '۶',
    serviceCount: '۱۸',
  },
  staff: {
    id: 'st-kiani',
    name: 'دکتر مریم کیانی',
    title: 'متخصص پوست، مو و لیزر',
    rating: '۴.۹',
    reviewCount: '۸۶',
    experience: '۹ سال',
    bookings: '۶۴۰',
  },
  salon: {
    name: 'کلینیک تخصصی پوست آوا',
    neighborhood: 'زعفرانیه',
  },
  user: {
    name: 'سارا محمدی',
    mobile: '۰۹۱۲۳۴۵۶۷۸۹',
    roleLabel: 'مشتری ویژه',
  },
  stats: {
    productCount: '۲۴',
    providerCount: '۱۶',
  },
};

export function resolveDynamicTags(input: string, ctx?: StudioDynamicContext): string {
  if (!input || !input.includes('{{')) return input;
  const c = ctx || {};
  const map: Record<string, string> = {
    'brand.name': c.brandName || 'آراسته',
    'brand.tagline': c.brandTagline || '',
    'provider.name': c.provider?.name || 'کلینیک منتخب',
    'provider.neighborhood': c.provider?.neighborhood || 'تهران',
    'provider.city': c.provider?.city || 'تهران',
    'provider.rating': c.provider?.rating || '۴.۹',
    'provider.reviewCount': c.provider?.reviewCount || '۰',
    'provider.experience': c.provider?.experience || '',
    'provider.bookings': c.provider?.bookings || '۰',
    'provider.category': c.provider?.category || '',
    'provider.address': c.provider?.address || '',
    'provider.staffCount': c.provider?.staffCount || '۰',
    'provider.serviceCount': c.provider?.serviceCount || '۰',
    'staff.name': c.staff?.name || 'متخصص منتخب',
    'staff.title': c.staff?.title || '',
    'staff.rating': c.staff?.rating || '۴.۹',
    'staff.reviewCount': c.staff?.reviewCount || '۰',
    'staff.experience': c.staff?.experience || '',
    'staff.bookings': c.staff?.bookings || '۰',
    'salon.name': c.salon?.name || c.provider?.name || 'سالن شما',
    'salon.neighborhood': c.salon?.neighborhood || c.provider?.neighborhood || '',
    'user.name': c.user?.name || 'کاربر گرامی',
    'user.role': c.user?.roleLabel || 'مهمان',
    'stats.productCount': c.stats?.productCount || '۰',
    'stats.providerCount': c.stats?.providerCount || '۰',
  };
  return input.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (match, key: string) => {
    return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : match;
  });
}

/* ==================== DISPLAY CONDITIONS ==================== */

export const AUDIENCE_CONDITION_LABELS: { value: StudioAudienceCondition; label: string }[] = [
  { value: 'all', label: 'همه بازدیدکنندگان' },
  { value: 'guest', label: 'فقط کاربران مهمان (واردنشده)' },
  { value: 'logged_in', label: 'فقط کاربران واردشده' },
  { value: 'customer', label: 'فقط مشتریان' },
  { value: 'provider', label: 'فقط صاحبان سالن / کلینیک' },
  { value: 'staff', label: 'فقط متخصصان همکار' },
];

export const POPUP_PAGE_OPTIONS: { value: StudioPopupTargetPage; label: string }[] = [
  { value: 'all', label: 'همه صفحات سایت' },
  { value: 'home', label: 'صفحه اصلی' },
  { value: 'search', label: 'نقشه و جستجو' },
  { value: 'shop', label: 'فروشگاه' },
  { value: 'provider_profile', label: 'پروفایل کلینیک / سالن' },
  { value: 'specialist_profile', label: 'پروفایل متخصص' },
  { value: 'customer_account', label: 'حساب و نوبت مشتری' },
  { value: 'provider_portal', label: 'پنل سرویس‌دهنده' },
  { value: 'staff_portal', label: 'پورتال متخصص' },
];

export function evaluateDisplayCondition(
  cond: CmsBlockDisplayCondition | undefined,
  viewer?: StudioViewerContext
): boolean {
  const audience = cond?.audience || 'all';
  if (audience === 'all' || !viewer) return true;
  if (audience === 'guest') return !viewer.isLoggedIn;
  if (audience === 'logged_in') return viewer.isLoggedIn;
  if (audience === 'customer') return viewer.isLoggedIn && viewer.roles.includes('customer') && !viewer.roles.includes('provider_owner');
  if (audience === 'provider') return viewer.isLoggedIn && (viewer.roles.includes('provider_owner') || viewer.roles.includes('seller'));
  if (audience === 'staff') return viewer.isLoggedIn && viewer.roles.includes('provider_staff');
  return true;
}

/* ==================== GLOBAL WIDGET RESOLUTION ==================== */

export function resolveGlobalWidgetBlock(
  block: CmsBlock,
  templates?: StudioSavedTemplate[]
): CmsBlock {
  let current = block;
  if (block.globalTemplateId && templates && templates.length > 0) {
    const found = templates.find((t) => t.id === block.globalTemplateId);
    if (found?.block) {
      current = {
        ...found.block,
        id: block.id,
        visible: block.visible,
        order: block.order,
        globalTemplateId: block.globalTemplateId,
        displayCondition: block.displayCondition,
      };
    }
  }
  if (current.children && current.children.length > 0) {
    return {
      ...current,
      children: current.children.map((ch) => resolveGlobalWidgetBlock(ch, templates)),
    };
  }
  return current;
}

/* ==================== PRO WIDGET CATALOG ==================== */

export interface ProWidgetCatalogItem {
  type: CmsBlockType;
  label: string;
  hint: string;
  group: 'custom';
  category: 'pro';
  icon: string;
  isPro: true;
}

export const STUDIO_PRO_WIDGET_CATALOG: ProWidgetCatalogItem[] = [
  { type: 'CustomFormBlock', label: 'فرم‌ساز پیشرفته', hint: 'ساخت فرم مشاوره، تماس و لید با ذخیره واقعی در استودیو', group: 'custom', category: 'pro', icon: 'ClipboardList', isPro: true },
  { type: 'CustomCountdownBlock', label: 'شمارش معکوس', hint: 'تایمر زنده روز، ساعت، دقیقه و ثانیه برای جشنواره‌ها', group: 'custom', category: 'pro', icon: 'Timer', isPro: true },
  { type: 'CustomTabsBlock', label: 'تب‌های تعاملی', hint: 'چند تب محتوایی با تصویر و متن بدون شلوغی صفحه', group: 'custom', category: 'pro', icon: 'PanelTop', isPro: true },
  { type: 'CustomGalleryBlock', label: 'گالری تصاویر', hint: 'شبکه یا اسلایدر عکس با بزرگ‌نمایی تمام‌صفحه', group: 'custom', category: 'pro', icon: 'Images', isPro: true },
  { type: 'CustomSliderBlock', label: 'اسلایدر بنر', hint: 'اسلایدشو چندبرگی با دکمه اقدام و پخش خودکار', group: 'custom', category: 'pro', icon: 'GalleryHorizontalEnd', isPro: true },
  { type: 'CustomBeforeAfterBlock', label: 'مقایسه قبل و بعد', hint: 'اسلایدر تعاملی نمایش نتیجه خدمات زیبایی', group: 'custom', category: 'pro', icon: 'Columns2', isPro: true },
  { type: 'CustomPriceListBlock', label: 'لیست تعرفه خدمات', hint: 'منوی حرفه‌ای خدمات با قیمت، توضیح و خط‌چین راهنما', group: 'custom', category: 'pro', icon: 'ListOrdered', isPro: true },
  { type: 'CustomLoopGridBlock', label: 'لیست زنده (Loop)', hint: 'نمایش خودکار کلینیک‌ها یا محصولات زنده در هر صفحه', group: 'custom', category: 'pro', icon: 'RefreshCw', isPro: true },
  { type: 'CustomProgressBlock', label: 'نوار پیشرفت و آمار', hint: 'نمایش درصد رضایت، مهارت‌ها یا ظرفیت با نوار رنگی', group: 'custom', category: 'pro', icon: 'SlidersHorizontal', isPro: true },
  { type: 'CustomStepsBlock', label: 'مراحل انجام کار', hint: 'تایم‌لاین شماره‌دار مانند ۱-انتخاب، ۲-متخصص، ۳-رزرو', group: 'custom', category: 'pro', icon: 'GitCommitHorizontal', isPro: true },
  { type: 'CustomVideoBlock', label: 'ویدیو امن', hint: 'نمایش ویدیوی آپارات، یوتیوب یا ویمئو با پوستر اختصاصی', group: 'custom', category: 'pro', icon: 'PlayCircle', isPro: true },
  { type: 'CustomSocialIconsBlock', label: 'شبکه‌های اجتماعی', hint: 'آیکن‌های اینستاگرام، واتساپ، تلگرام، بله و تماس', group: 'custom', category: 'pro', icon: 'Share2', isPro: true },
];

export function isProWidgetType(type: CmsBlockType): boolean {
  return STUDIO_PRO_WIDGET_CATALOG.some((w) => w.type === type);
}

export function getSafeVideoEmbedUrl(rawUrl: string): string | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtube.com' || host === 'youtu.be') {
      const id =
        host === 'youtu.be'
          ? u.pathname.replace(/^\/+/, '').split('/')[0]
          : u.searchParams.get('v') || (u.pathname.startsWith('/embed/') ? u.pathname.split('/')[2] : '') || (u.pathname.startsWith('/shorts/') ? u.pathname.split('/')[2] : '');
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
    }
    if (host === 'aparat.com') {
      const parts = u.pathname.split('/').filter(Boolean);
      const id = parts[0] === 'v' ? parts[1] : parts[parts.length - 1];
      if (id && /^[a-zA-Z0-9]{4,16}$/.test(id)) return `https://www.aparat.com/video/video/embed/videohash/${id}/vt/frame`;
    }
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const parts = u.pathname.split('/').filter(Boolean);
      const id = parts[parts.length - 1];
      if (id && /^\d{5,14}$/.test(id)) return `https://player.vimeo.com/video/${id}`;
    }
  } catch {
    return null;
  }
  return null;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).slice(-4)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createProWidgetBlock(type: CmsBlockType, order: number): CmsBlock | null {
  const id = uid('pro');
  switch (type) {
    case 'CustomFormBlock':
      return {
        id,
        type,
        title: 'فرم مشاوره رایگان',
        visible: true,
        order,
        style: { bgTone: 'plain', padding: 'normal', radius: 'rounded' },
        props: {
          heading: 'درخواست مشاوره رایگان',
          subtitle: 'شماره تماس خود را وارد کنید تا کارشناسان ما در کمتر از یک ساعت با شما تماس بگیرند.',
          submitLabel: 'ثبت درخواست مشاوره',
          successMessage: 'درخواست شما با موفقیت ثبت شد. به‌زودی با شما تماس می‌گیریم.',
          formId: uid('frm'),
          columns: 2,
        },
        items: [
          { id: uid('f'), title: 'نام و نام خانوادگی', body: 'مثلاً سارا محمدی', fieldType: 'text', required: true },
          { id: uid('f'), title: 'شماره موبایل', body: '۰۹۱۲۳۴۵۶۷۸۹', fieldType: 'tel', required: true },
          { id: uid('f'), title: 'خدمت مورد نظر', body: 'انتخاب کنید', fieldType: 'select', required: false, options: 'فیشال و پاکسازی, لیزر موهای زائد, رنگ و لایت مو, ناخن و مانیکور, مشاوره عمومی' },
          { id: uid('f'), title: 'توضیحات تکمیلی', body: 'ساعت مناسب تماس یا سوال شما...', fieldType: 'textarea', required: false },
        ],
      };
    case 'CustomCountdownBlock': {
      const target = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16);
      return {
        id,
        type,
        title: 'شمارش معکوس جشنواره',
        visible: true,
        order,
        style: { bgTone: 'emerald', align: 'center', padding: 'normal', radius: 'soft' },
        props: {
          heading: 'فرصت ویژه تخفیف فصل',
          subtitle: 'تا پایان مهلت با کد ARASTEH20 رزرو کنید',
          targetDate: target,
          expiredText: 'مهلت این پیشنهاد به پایان رسیده است.',
          ctaLabel: 'رزرو با تخفیف',
          ctaAction: 'search',
          variant: 'boxed',
        },
      };
    }
    case 'CustomTabsBlock':
      return {
        id,
        type,
        title: 'تب‌های معرفی خدمات',
        visible: true,
        order,
        style: { bgTone: 'plain', padding: 'normal', radius: 'rounded' },
        props: { heading: 'چرا مراجعین ما را انتخاب می‌کنند؟', variant: 'underline' },
        items: [
          {
            id: uid('t'),
            title: 'مراقبت پوست و فیشال',
            body: 'پاکسازی عمیق با دستگاه هیدرافیشال، برندهای معتبر درماتولوژیک و آنالیز دقیق پیش از شروع درمان.',
            icon: 'Sparkles',
            imageUrl: '/src/assets/images/portfolio_hydrafacial_glow_1797497276666.jpg',
          },
          {
            id: uid('t'),
            title: 'لیزر و کلینیک مدرن',
            body: 'استفاده از جدیدترین دستگاه‌های دارای سیستم خنک‌کننده قوی زیر نظر پزشک متخصص.',
            icon: 'ShieldCheck',
            imageUrl: '/src/assets/images/clinic_laser_suite_1797497275594.jpg',
          },
          {
            id: uid('t'),
            title: 'انتخاب آزاد متخصص',
            body: 'امتیاز، سابقه و نمونه‌کار هر متخصص را ببینید و شخص دلخواه خود را برای نوبت انتخاب کنید.',
            icon: 'Users',
            imageUrl: '/src/assets/images/specialist_doctor_female_1797497278870.jpg',
          },
        ],
      };
    case 'CustomGalleryBlock':
      return {
        id,
        type,
        title: 'گالری نمونه‌کار و فضا',
        visible: true,
        order,
        style: { bgType: 'transparent' },
        props: { heading: 'گالری تصاویر', layout: 'grid', columns: 3, aspect: '4/3' },
        items: [
          { id: uid('g'), title: 'فضای پذیرش کلینیک', body: 'محیط آرام و استاندارد', imageUrl: '/src/assets/images/clinic_reception_luxury_1797497275234.jpg' },
          { id: uid('g'), title: 'درخشش پوست پس از فیشال', body: 'نتیجه جلسه اول هیدرافیشال', imageUrl: '/src/assets/images/portfolio_hydrafacial_glow_1797497276666.jpg' },
          { id: uid('g'), title: 'مانیکور روسی تخصصی', body: 'طراحی مینیمال و تمیز', imageUrl: '/src/assets/images/portfolio_russian_manicure_1797497277459.jpg' },
        ],
      };
    case 'CustomSliderBlock':
      return {
        id,
        type,
        title: 'اسلایدر ویژه',
        visible: true,
        order,
        style: { bgType: 'transparent', radiusPx: 20 },
        props: { heightPx: 320, autoplay: true, intervalSec: 6 },
        items: [
          {
            id: uid('s'),
            title: 'تجربه کلینیک‌های تراز اول',
            body: 'رزرو آنلاین بدون معطلی با یادآور پیامکی خودکار یک روز قبل از نوبت',
            badge: 'پیشنهاد ویژه',
            meta: 'مشاهده مراکز',
            linkAction: 'search',
            imageUrl: '/src/assets/images/clinic_reception_luxury_1797497275234.jpg',
          },
          {
            id: uid('s'),
            title: 'جشنواره محصولات مراقبت پوست',
            body: 'خرید مستقیم سرم‌ها و روتین‌های تخصصی از فروشندگان احرازشده',
            badge: 'فروشگاه',
            meta: 'ورود به فروشگاه',
            linkAction: 'shop',
            imageUrl: '/src/assets/images/product_skincare_set_1797239265529.jpg',
          },
        ],
      };
    case 'CustomBeforeAfterBlock':
      return {
        id,
        type,
        title: 'مقایسه قبل و بعد',
        visible: true,
        order,
        style: { bgTone: 'plain', padding: 'normal', radius: 'rounded' },
        props: {
          heading: 'نتیجه واقعی خدمات',
          subtitle: 'دستگیره میانی را به چپ و راست بکشید',
          caption: 'پاکسازی و آبرسانی عمیق پوست — پس از دو جلسه',
          beforeUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
          afterUrl: '/src/assets/images/portfolio_hydrafacial_glow_1797497276666.jpg',
        },
      };
    case 'CustomPriceListBlock':
      return {
        id,
        type,
        title: 'لیست تعرفه خدمات',
        visible: true,
        order,
        style: { bgTone: 'plain', padding: 'normal', radius: 'rounded' },
        props: { heading: 'تعرفه خدمات پرطرفدار', subtitle: 'قیمت‌های شفاف بدون هزینه پنهان', ctaLabel: 'رزرو نوبت آنلاین', ctaAction: 'search' },
        items: [
          { id: uid('p'), title: 'فیشال کلاسیک و پاکسازی', body: '۶۰ دقیقه · مناسب انواع پوست', price: '۸۵۰٬۰۰۰ تومان', imageUrl: '/src/assets/images/portfolio_hydrafacial_glow_1797497276666.jpg' },
          { id: uid('p'), title: 'مانیکور روسی و ژلیش', body: '۷۵ دقیقه · لاک‌ژل برند اصل', price: '۶۲۰٬۰۰۰ تومان', imageUrl: '/src/assets/images/portfolio_russian_manicure_1797497277459.jpg' },
          { id: uid('p'), title: 'براشینگ و استایلینگ مو', body: '۴۵ دقیقه · محافظ حرارتی رایگان', price: '۴۸۰٬۰۰۰ تومان', imageUrl: '/src/assets/images/provider_salon_hair_1797239266619.jpg' },
        ],
      };
    case 'CustomLoopGridBlock':
      return {
        id,
        type,
        title: 'لیست زنده مراکز',
        visible: true,
        order,
        style: { bgType: 'transparent' },
        props: {
          heading: 'مراکز پیشنهادی برتر',
          subtitle: 'به‌روزرسانی خودکار از فهرست واقعی پلتفرم',
          source: 'providers',
          maxItems: 4,
          columns: 4,
          sortBy: 'rating',
          ctaLabel: 'مشاهده همه',
          ctaAction: 'search',
        },
      };
    case 'CustomProgressBlock':
      return {
        id,
        type,
        title: 'نوار شاخص‌های رضایت',
        visible: true,
        order,
        style: { bgTone: 'plain', padding: 'normal', radius: 'rounded' },
        props: { heading: 'آمار رضایت مراجعین {{provider.name}}' },
        items: [
          { id: uid('pr'), title: 'رضایت از کیفیت خدمات', body: '', valueNum: 97 },
          { id: uid('pr'), title: 'رعایت استاندارد بهداشت', body: '', valueNum: 99 },
          { id: uid('pr'), title: 'دقت در زمان‌بندی نوبت', body: '', valueNum: 94 },
        ],
      };
    case 'CustomStepsBlock':
      return {
        id,
        type,
        title: 'مراحل رزرو آنلاین',
        visible: true,
        order,
        style: { bgTone: 'soft', padding: 'normal', radius: 'rounded' },
        props: { heading: 'در ۳ مرحله ساده نوبت بگیرید', layout: 'horizontal' },
        items: [
          { id: uid('st'), title: 'انتخاب سالن و خدمت', body: 'نزدیک‌ترین مرکز معتبر را با امتیاز واقعی بررسی و انتخاب کنید.', icon: 'MapPin' },
          { id: uid('st'), title: 'انتخاب متخصص دلخواه', body: 'متخصص مورد نظرتان را برگزینید یا اولین متخصص آزاد را انتخاب کنید.', icon: 'Users' },
          { id: uid('st'), title: 'ثبت نوبت و پیامک یادآور', body: 'نوبت آنلاین ثبت می‌شود و یک روز قبل پیامک یادآوری دریافت می‌کنید.', icon: 'Calendar' },
        ],
      };
    case 'CustomVideoBlock':
      return {
        id,
        type,
        title: 'ویدیو معرفی',
        visible: true,
        order,
        style: { bgType: 'transparent', radiusPx: 20 },
        props: {
          heading: 'تور کوتاه فضای کلینیک',
          videoUrl: '',
          posterUrl: '/src/assets/images/clinic_reception_luxury_1797497275234.jpg',
          caption: 'لینک ویدیوی آپارات، یوتیوب یا ویمئو را در پنل ویرایش وارد کنید.',
          aspect: '16/9',
        },
      };
    case 'CustomSocialIconsBlock':
      return {
        id,
        type,
        title: 'لینک شبکه‌های اجتماعی',
        visible: true,
        order,
        style: { bgType: 'transparent', align: 'center' },
        props: { heading: 'ما را دنبال کنید', size: 'md', showLabels: true },
        items: [
          { id: uid('so'), title: 'اینستاگرام', body: 'instagram', linkAction: 'url:https://instagram.com' },
          { id: uid('so'), title: 'واتساپ', body: 'whatsapp', linkAction: 'url:https://wa.me' },
          { id: uid('so'), title: 'تلگرام', body: 'telegram', linkAction: 'url:https://t.me' },
          { id: uid('so'), title: 'تماس تلفنی', body: 'phone', linkAction: 'tel:02188001234' },
        ],
      };
    default:
      return null;
  }
}

/* ==================== READY-MADE PRO SECTION & PART KITS ==================== */

export interface ProTemplateKit {
  id: string;
  name: string;
  category: string;
  description: string;
  build: () => CmsBlock;
}

export const STUDIO_PRO_SECTION_KITS: ProTemplateKit[] = [
  {
    id: 'kit-footer-3col',
    name: 'فوتر حرفه‌ای ۳ ستونه',
    category: 'فوتر و سراسری',
    description: 'معرفی برند، لینک‌های دسترسی سریع و شبکه‌های اجتماعی در یک ردیف منظم',
    build: () => ({
      id: uid('cnt'),
      type: 'CustomContainerBlock',
      title: 'فوتر ۳ ستونه',
      visible: true,
      order: 1,
      style: {
        bgTone: 'slate',
        paddingPx: { top: 40, right: 28, bottom: 36, left: 28 },
        radiusPx: 20,
      },
      props: { layout: 'grid', columns: 3, mobileColumns: 1, gap: 28 },
      children: [
        {
          id: uid('cnt'),
          type: 'CustomContainerBlock',
          title: 'ستون برند',
          visible: true,
          order: 1,
          style: { bgType: 'transparent' },
          props: { layout: 'flex-col', gap: 10, isColumnSlot: true } as CmsBlock['props'],
          children: [
            { id: uid('h'), type: 'CustomHeadingBlock', title: 'نام برند', visible: true, order: 1, style: { bgType: 'transparent', fontSize: 20, fontWeight: '800', textColor: '#FFFFFF' }, props: { text: '{{brand.name}}', tag: 'h3', linkAction: 'home' } as CmsBlock['props'] },
            { id: uid('t'), type: 'CustomTextBlock', title: 'توضیح برند', visible: true, order: 2, style: { bgType: 'transparent', fontSize: 13, textColor: '#CBD5E1' }, props: { text: '{{brand.tagline}} — رزرو آنلاین مطمئن، انتخاب مستقیم متخصص و پشتیبانی واقعی.', asList: false } as CmsBlock['props'] },
          ],
        },
        {
          id: uid('cnt'),
          type: 'CustomContainerBlock',
          title: 'ستون دسترسی سریع',
          visible: true,
          order: 2,
          style: { bgType: 'transparent' },
          props: { layout: 'flex-col', gap: 8, isColumnSlot: true } as CmsBlock['props'],
          children: [
            { id: uid('h'), type: 'CustomHeadingBlock', title: 'عنوان لینک‌ها', visible: true, order: 1, style: { bgType: 'transparent', fontSize: 14, fontWeight: '700', textColor: '#FFFFFF' }, props: { text: 'دسترسی سریع', tag: 'h4', linkAction: 'none' } as CmsBlock['props'] },
            { id: uid('b'), type: 'CustomButtonBlock', title: 'لینک نقشه', visible: true, order: 2, style: { bgType: 'transparent', textColor: '#E2E8F0' }, props: { label: 'جستجو و رزرو آنلاین', ctaAction: 'search', variant: 'ghost', size: 'sm' } as CmsBlock['props'] },
            { id: uid('b'), type: 'CustomButtonBlock', title: 'لینک فروشگاه', visible: true, order: 3, style: { bgType: 'transparent', textColor: '#E2E8F0' }, props: { label: 'فروشگاه محصولات مراقبتی', ctaAction: 'shop', variant: 'ghost', size: 'sm' } as CmsBlock['props'] },
            { id: uid('b'), type: 'CustomButtonBlock', title: 'لینک همکاری', visible: true, order: 4, style: { bgType: 'transparent', textColor: '#E2E8F0' }, props: { label: 'ثبت‌نام کلینیک و سالن', ctaAction: 'provider', variant: 'ghost', size: 'sm' } as CmsBlock['props'] },
          ],
        },
        {
          id: uid('so'),
          type: 'CustomSocialIconsBlock',
          title: 'ارتباط با ما',
          visible: true,
          order: 3,
          style: { bgType: 'transparent', textColor: '#FFFFFF', align: 'start' },
          props: { heading: 'ارتباط با ما', size: 'md', showLabels: true } as CmsBlock['props'],
          items: [
            { id: uid('i'), title: 'اینستاگرام', body: 'instagram', linkAction: 'url:https://instagram.com' },
            { id: uid('i'), title: 'واتساپ پشتیبانی', body: 'whatsapp', linkAction: 'url:https://wa.me' },
            { id: uid('i'), title: '۰۲۱-۸۸۰۰۱۲۳۴', body: 'phone', linkAction: 'tel:02188001234' },
          ],
        },
      ],
    }),
  },
  {
    id: 'kit-clinic-trust-bar',
    name: 'نوار ضمانت پویا (صفحه کلینیک)',
    category: 'قالب‌های پویا',
    description: 'بنر هوشمند با نام خودکار کلینیک و مراحل رزرو برای قراردادن در صفحه تک‌مرکز',
    build: () => ({
      id: uid('bn'),
      type: 'CustomNoticeBlock',
      title: 'نوار ضمانت کلینیک',
      visible: true,
      order: 1,
      style: { bgTone: 'soft', padding: 'compact', radius: 'rounded' },
      props: {
        text: 'تمامی نوبت‌های {{provider.name}} با پیامک یادآور ۲۴ ساعت قبل و قیمت شفاف ثبت می‌شوند.',
        ctaLabel: 'درخواست مشاوره',
        ctaAction: 'book',
      },
    }),
  },
  {
    id: 'kit-specialist-consult',
    name: 'فرم مشاوره متخصص (پویا)',
    category: 'قالب‌های پویا',
    description: 'فرم ثبت شماره برای دریافت مشاوره از متخصص با درج خودکار نام متخصص',
    build: () => {
      const base = createProWidgetBlock('CustomFormBlock', 1)!;
      base.title = 'مشاوره با متخصص';
      base.props = {
        ...base.props,
        heading: 'سوالی از {{staff.name}} دارید؟',
        subtitle: 'مشخصات خود را ثبت کنید تا پیش از رزرو در {{provider.name}} راهنمایی شوید.',
        submitLabel: 'ارسال سوال',
      };
      return base;
    },
  },
  {
    id: 'kit-partner-announcement',
    name: 'بنر اطلاعیه پنل سالن‌ها',
    category: 'پنل همکار',
    description: 'خوش‌آمدگویی پویا برای بالای داشبورد سرویس‌دهندگان یا پورتال متخصصان',
    build: () => ({
      id: uid('bn'),
      type: 'CustomBannerBlock',
      title: 'پیام خوش‌آمد همکار',
      visible: true,
      order: 1,
      style: { bgTone: 'teal', padding: 'compact', radius: 'rounded' },
      props: {
        kicker: 'آراسته‌پرو · ویژه {{salon.name}}',
        headline: 'سلام {{user.name}} عزیز، روز کاری پرانرژی داشته باشید',
        body: 'یادآوری: موجودی انبار و ثبت برداشت پرسنل به‌صورت خودکار در حسابداری ماهانه لحاظ می‌شود.',
        ctaLabel: '',
        ctaAction: 'none',
      },
    }),
  },
];
