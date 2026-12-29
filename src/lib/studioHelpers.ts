import { apiFetch } from './api';
import type {
  AdCampaign,
  AdPlacement,
  AppLogEntry,
  AuditLogEntry,
  DeveloperFixProposal,
  DeveloperIncident,
  DeveloperScanRun,
  Booking,
  CmsBlock,
  CmsBlockType,
  CmsCustomPage,
  CmsHomeConfig,
  PlatformTransaction,
  Product,
  ProviderProfile,
  Seller,
  ServiceType,
  StudioConfig,
  StudioMediaAsset,
  StudioSurfaceTone,
  Subscription,
  SubscriptionPlan,
  TelemetrySnapshot,
  User,
  UserRole,
  VerificationRequest,
} from '../shared/types';
import {
  createProWidgetBlock,
  STUDIO_PRO_SECTION_KITS,
  STUDIO_PRO_WIDGET_CATALOG,
} from './studioProCatalog';

import type {
  AftercareCard,
  DigitalGiftCard,
  LedgerEntry,
  SalonClient,
  SmsReminderLog,
  StudioFormSubmission,
  WaitlistEntry,
} from '../shared/types';

export interface AdminBookingStats {
  total: number;
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  rejected: number;
  noShow: number;
  expired: number;
  todayCount: number;
  completedGmv: number;
  confirmedGmv: number;
  cancelledGmv: number;
  noShowGmv: number;
  grossBookingGmv: number;
  estimatedCommission: number;
}

export interface AdminProviderStat {
  id: string;
  displayName: string;
  slug: string;
  neighborhood: string;
  phoneMasked?: string;
  verificationStatus: ProviderProfile['verificationStatus'];
  isPublic: boolean;
  maxRiskTier: ProviderProfile['maxRiskTier'];
  ratingAvg: number;
  ratingCount: number;
  staffCount: number;
  clientCount: number;
  activeWaitlistCount: number;
  giftCardIssuedTotal: number;
  ledgerIncome: number;
  ledgerExpense: number;
  ledgerNet: number;
  bookingCount: number;
  pendingCount: number;
  confirmedCount: number;
  completedCount: number;
  noShowCount: number;
  cancelledCount: number;
  bookingGmv: number;
}

export interface AdminStaffItem {
  id: string;
  providerId: string;
  providerName: string;
  name: string;
  title: string;
  staffRole?: string;
  employmentType?: string;
  compensationType?: string;
  baseSalary?: number;
  commissionPct: number;
  mobile?: string;
  linkedUserId?: string;
  avatarUrl?: string;
  ratingAvg?: number;
  ratingCount?: number;
  isActive: boolean;
}

export interface AdminOverviewPayload {
  serverNowIso?: string;
  kpis: {
    activeProviders: number;
    pendingVerifications: number;
    totalBookings: number;
    totalAdSpend: number;
    activeUsers: number;
    totalSellers: number;
    totalBookingGmv: number;
    platformIncome: number;
    platformOutflow: number;
    platformNet: number;
    activeSubscriptions: number;
    activePaidSubscriptions?: number;
    expiringSoonSubscriptions?: number;
    expiredSubscriptions?: number;
    subscriptionRevenueTotal?: number;
    errorLogsCount: number;
    warnLogsCount?: number;
    frontendErrorsCount?: number;
    salonsLedgerIncome?: number;
    salonsLedgerExpense?: number;
    salonsLedgerNet?: number;
    giftCardsCount?: number;
    giftCardsIssuedTotal?: number;
    giftCardsRemainingTotal?: number;
    totalStaffCount?: number;
    totalClientsCount?: number;
    totalAftercareCount?: number;
    activeWaitlistCount?: number;
    smsTotalCount?: number;
    smsFailedCount?: number;
    smsPendingCount?: number;
    pendingSubmissionsCount?: number;
  };
  bookingStats?: AdminBookingStats;
  providerStats?: AdminProviderStat[];
  users: User[];
  sellers: Seller[];
  bookings: Booking[];
  staff?: AdminStaffItem[];
  salonClients?: (SalonClient & { providerName?: string })[];
  aftercareCards?: AftercareCard[];
  giftCards?: DigitalGiftCard[];
  waitlistEntries?: WaitlistEntry[];
  smsReminders?: SmsReminderLog[];
  formSubmissions?: StudioFormSubmission[];
  ledger?: (LedgerEntry & { providerName?: string })[];
  plans: SubscriptionPlan[];
  subscriptions: Subscription[];
  platformTransactions: PlatformTransaction[];
  verifications: VerificationRequest[];
  providers: ProviderProfile[];
  products: Product[];
  serviceTypes: ServiceType[];
  placements: AdPlacement[];
  campaigns: AdCampaign[];
  cmsHome: CmsHomeConfig;
  customPages: CmsCustomPage[];
  studio: StudioConfig;
  settings: {
    promoEndDate: string;
    bookingPendingTtlHours: number;
    contactViewDailyLimit: number;
    platformCommissionPct: number;
    taxPct: number;
    bannedAdTerms: string[];
    bannedProductTerms: string[];
  };
  telemetry: TelemetrySnapshot;
  auditLogs: AuditLogEntry[];
  appLogs: AppLogEntry[];
  developerIncidents?: DeveloperIncident[];
  developerFixProposals?: DeveloperFixProposal[];
  developerScanRuns?: DeveloperScanRun[];
}

export const STUDIO_MEDIA_GALLERY: { url: string; label: string }[] = [
  { url: '/src/assets/images/hero_beauty_clinic_1797239264627.jpg', label: 'کلینیک زیبایی مدرن' },
  { url: '/src/assets/images/splash_salon_suite_1797323465706.jpg', label: 'فضای سالن تخصصی' },
  { url: '/src/assets/images/splash_smart_booking_1797323465355.jpg', label: 'رزرو و خدمات در محل' },
  { url: '/src/assets/images/splash_verified_club_1797323465716.jpg', label: 'باشگاه مشتریان و اعتبار' },
  { url: '/src/assets/images/provider_skincare_facial_1797239265278.jpg', label: 'مراقبت پوست و فیشال' },
  { url: '/src/assets/images/provider_salon_hair_1797239266619.jpg', label: 'استایلینگ و رنگ مو' },
  { url: '/src/assets/images/provider_barber_lounge_1797239266963.jpg', label: 'پیرایش و سالن آقایان' },
  { url: '/src/assets/images/product_serum_luxury_1797239265661.jpg', label: 'سرم مراقبت پوست' },
  { url: '/src/assets/images/product_skincare_set_1797239265529.jpg', label: 'پکیج محصولات روتین' },
  { url: '/src/assets/images/clinic_reception_luxury_1797497275234.jpg', label: 'پذیرش کلینیک لوکس' },
  { url: '/src/assets/images/clinic_laser_suite_1797497275594.jpg', label: 'اتاق لیزر و تجهیزات مدرن' },
  { url: '/src/assets/images/portfolio_hydrafacial_glow_1797497276666.jpg', label: 'نمونه‌کار هیدرافیشال پوست' },
  { url: '/src/assets/images/portfolio_russian_manicure_1797497277459.jpg', label: 'نمونه‌کار مانیکور روسی' },
  { url: '/src/assets/images/specialist_doctor_female_1797497278870.jpg', label: 'پرتره پزشک متخصص' },
  { url: '/src/assets/images/specialist_esthetician_female_1797497278226.jpg', label: 'پرتره متخصص فیشال و پوست' },
  { url: '/src/assets/images/icon_beauty_3d_1797409390538.jpg', label: 'آیکن زیبایی سه‌بعدی' },
  { url: '/src/assets/images/icon_booking_3d_1797409389775.jpg', label: 'آیکن رزرو سه‌بعدی' },
  { url: '/src/assets/images/icon_shop_3d_1797409392215.jpg', label: 'آیکن فروشگاه سه‌بعدی' },
  { url: '/src/assets/images/icon_club_3d_1797409390475.jpg', label: 'آیکن باشگاه سه‌بعدی' },
  { url: '/src/assets/images/icon_mobile_3d_1797409393698.jpg', label: 'آیکن اعزام سه‌بعدی' },
];

export const STUDIO_ICON_OPTIONS: { value: string; label: string }[] = [
  { value: 'Sparkles', label: 'زیبایی و درخشش' },
  { value: 'Scissors', label: 'آرایش و پیرایش' },
  { value: 'Crown', label: 'ویژه و لوکس' },
  { value: 'Flower2', label: 'مراقبت و اسپا' },
  { value: 'Gem', label: 'الماس و برند' },
  { value: 'Award', label: 'افتخار و مدال' },
  { value: 'ShieldCheck', label: 'تأیید و امنیت' },
  { value: 'Star', label: 'ستاره و امتیاز' },
  { value: 'Gift', label: 'هدیه و جایزه' },
  { value: 'Calendar', label: 'تقویم و نوبت' },
  { value: 'Clock', label: 'زمان و سرعت' },
  { value: 'Heart', label: 'علاقه‌مندی' },
  { value: 'Zap', label: 'فوری و هوشمند' },
  { value: 'Percent', label: 'تخفیف و آفر' },
  { value: 'Tag', label: 'برچسب و قیمت' },
  { value: 'MapPin', label: 'موقعیت مکانی' },
  { value: 'ShoppingBag', label: 'فروشگاه' },
  { value: 'Users', label: 'تیم و متخصصان' },
  { value: 'CheckCircle2', label: 'تیک و تأیید' },
  { value: 'MessageCircle', label: 'گفتگو و نظر' },
  { value: 'BookOpen', label: 'راهنما و آموزش' },
  { value: 'PhoneCall', label: 'پشتیبانی تلفنی' },
  { value: 'Camera', label: 'نمونه‌کار و عکس' },
  { value: 'Layers', label: 'پکیج و مجموعه' },
];

export const BRAND_COLOR_PRESETS: { name: string; primary: string; accent: string }[] = [
  { name: 'سبز زمردی (پیش‌فرض)', primary: '#22A958', accent: '#0B63E5' },
  { name: 'فیروزه‌ای کلینیکی', primary: '#0F766E', accent: '#0284C7' },
  { name: 'آبی اقیانوسی', primary: '#1D4ED8', accent: '#0F766E' },
  { name: 'سرمه‌ای نیلی', primary: '#4338CA', accent: '#0D9488' },
  { name: 'زرشکی مجلسی', primary: '#BE123C', accent: '#B45309' },
  { name: 'کهربایی گرم', primary: '#B45309', accent: '#15803D' },
  { name: 'ذغالی لوکس', primary: '#1F2937', accent: '#0F766E' },
  { name: 'بنفش آراسته', primary: '#6D28D9', accent: '#0B63E5' },
];

export const SURFACE_TONE_OPTIONS: { value: StudioSurfaceTone; label: string; swatch: string }[] = [
  { value: 'plain', label: 'سفید ساده', swatch: '#FFFFFF' },
  { value: 'soft', label: 'خاکستری نرم', swatch: '#EEF1F6' },
  { value: 'brand', label: 'رنگ اصلی برند', swatch: 'var(--primary)' },
  { value: 'emerald', label: 'سبز زمردی', swatch: '#146341' },
  { value: 'teal', label: 'فیروزه‌ای نفتی', swatch: '#0F766E' },
  { value: 'blue', label: 'آبی حرفه‌ای', swatch: '#1C6ED6' },
  { value: 'indigo', label: 'نیلی مدرن', swatch: '#3730A3' },
  { value: 'amber', label: 'طلایی کهربایی', swatch: '#B45309' },
  { value: 'slate', label: 'سرمه‌ای تیره', swatch: '#1E293B' },
];

export const ROLE_LABELS_FA: Record<UserRole, string> = {
  guest: 'مهمان',
  customer: 'مشتری',
  provider_owner: 'صاحب مرکز / کلینیک',
  provider_staff: 'متخصص همکار',
  seller: 'فروشنده فروشگاه',
  admin: 'مدیر اصلی',
  support: 'پشتیبان',
  finance: 'مسئول مالی',
  content_editor: 'ویرایشگر محتوا',
};

export const AUDIT_ACTION_LABELS_FA: Record<string, string> = {
  'verification.approved': 'تأیید پرونده احراز هویت',
  'verification.rejected': 'رد پرونده احراز هویت',
  'verification.suspended': 'تعلیق پرونده احراز هویت',
  'cms.home.published': 'انتشار طراحی صفحه اول',
  'cms.page.created': 'ساخت صفحه اختصاصی جدید',
  'cms.page.updated': 'ویرایش صفحه اختصاصی',
  'cms.page.deleted': 'حذف صفحه اختصاصی',
  'studio.theme.updated': 'تغییر ظاهر، لوگو و رنگ‌بندی سایت',
  'studio.features.updated': 'تغییر امکانات و افزونه‌ها',
  'studio.media.uploaded': 'آپلود تصویر در کتابخانه رسانه',
  'studio.media.deleted': 'حذف تصویر از کتابخانه رسانه',
  'studio.template.created': 'ذخیره قالب اختصاصی صفحه‌ساز',
  'studio.template.updated': 'ویرایش قالب یا ویجت سراسری',
  'studio.template.deleted': 'حذف قالب اختصاصی صفحه‌ساز',
  'studio.system_template.updated': 'انتشار قالب سیستمی / پویا',
  'studio.system_template.reset': 'بازنشانی قالب صفحه به پیش‌فرض',
  'studio.popup.created': 'ساخت پاپ‌آپ جدید',
  'studio.popup.updated': 'بروزرسانی تنظیمات یا طراحی پاپ‌آپ',
  'studio.popup.deleted': 'حذف پاپ‌آپ',
  'studio.design_system.updated': 'بروزرسانی سیستم طراحی و منوی هدر',
  'studio.role_manager.updated': 'تغییر سطح دسترسی نقش‌ها در استودیو',
  'studio.revision.restored': 'بازیابی نسخه قبلی طراحی صفحه',
  'studio.import.target': 'درون‌ریزی فایل JSON صفحه',
  'studio.import.kit': 'درون‌ریزی بسته کامل طراحی (Kit)',
  'plan.created': 'ساخت پلن اشتراک جدید',
  'plan.updated': 'بروزرسانی قیمت یا مشخصات پلن',
  'plan.free_limits.updated': 'تغییر سهمیه ماهانه پلن رایگان',
  'plan.seller_free_limits.updated': 'تغییر سهمیه ماهانه پلن رایگان فروشگاه',
  'seller.bundle.activated': 'فعال‌سازی فروشگاه رایگان با اشتراک ۱۲ ماهه',
  'plan.deleted': 'حذف پلن اشتراک',
  'subscription.updated': 'تغییر وضعیت یا تمدید اشتراک',
  'subscription.activated': 'پرداخت و فعال‌سازی آنی اشتراک',
  'subscription.expiry.checked': 'بررسی و ارسال یادآورهای انقضا',
  'subscription.reminder.sent': 'ارسال یادآور انقضای اشتراک',
  'ad.placement.updated': 'تغییر تعرفه جایگاه تبلیغاتی',
  'ad.campaign.created': 'ساخت کمپین تبلیغاتی',
  'ad.campaign.active': 'فعال‌سازی کمپین تبلیغاتی',
  'ad.campaign.paused': 'توقف کمپین تبلیغاتی',
  'ad.campaign.rejected': 'رد کمپین تبلیغاتی',
  'finance.tx.created': 'ثبت تراکنش مالی جدید',
  'finance.tx.deleted': 'حذف تراکنش مالی',
  'user.updated': 'بروزرسانی حساب یا نقش کاربر',
  'broadcast.sent': 'ارسال اعلان همگانی به مخاطبان',
  'provider.visibility.updated': 'تغییر وضعیت انتشار مرکز',
  'booking.status.override': 'تغییر وضعیت نوبت توسط مدیر',
  'booking.note.updated': 'ثبت یادداشت پشتیبانی روی نوبت',
  'catalog.created': 'افزودن دسته‌بندی خدمت جدید',
  'catalog.toggled': 'فعال/غیرفعال کردن دسته‌بندی',
  'product.published': 'تأیید و انتشار محصول',
  'product.rejected': 'رد محصول فروشگاه',
  'settings.updated': 'تغییر تنظیمات و قوانین پلتفرم',
  'logs.cleared': 'پاک‌سازی لاگ‌های اجرایی سیستم',
  'project.zip.exported': 'دانلود فایل ZIP سورس پروژه',
};

export type WidgetCategory = 'layout' | 'basic' | 'cards' | 'sections' | 'pro';

export interface WidgetCatalogItem {
  type: CmsBlockType;
  label: string;
  hint: string;
  group: 'custom' | 'builtin';
  category: WidgetCategory;
  icon: string;
  isPro?: boolean;
}

export const CUSTOM_WIDGET_CATALOG: WidgetCatalogItem[] = [
  // Layout
  { type: 'CustomContainerBlock', label: 'کانتینر', hint: 'ظرف فلکس یا گرید برای چیدن کارت‌ها و ستون‌ها', group: 'custom', category: 'layout', icon: 'LayoutGrid' },
  { type: 'CustomSpacerBlock', label: 'فاصله‌گذار', hint: 'فضای خالی عمودی قابل تنظیم', group: 'custom', category: 'layout', icon: 'MoveVertical' },
  { type: 'CustomDividerBlock', label: 'خط جداکننده', hint: 'خط ساده یا خط‌چین با متن اختیاری', group: 'custom', category: 'layout', icon: 'Minus' },
  // Basic
  { type: 'CustomHeadingBlock', label: 'سرتیتر', hint: 'عنوان قابل ویرایش مستقیم در صفحه', group: 'custom', category: 'basic', icon: 'Heading' },
  { type: 'CustomTextBlock', label: 'ویرایشگر متن', hint: 'پاراگراف و توضیحات با کنترل فونت', group: 'custom', category: 'basic', icon: 'AlignRight' },
  { type: 'CustomImageBlock', label: 'تصویر', hint: 'آپلود عکس، انتخاب از گالری یا لینک', group: 'custom', category: 'basic', icon: 'Image' },
  { type: 'CustomButtonBlock', label: 'دکمه', hint: 'دکمه اقدام با لینک داخلی یا خارجی', group: 'custom', category: 'basic', icon: 'MousePointerClick' },
  { type: 'CustomIconBoxBlock', label: 'جعبه آیکن', hint: 'آیکن، عنوان و توضیح کوتاه', group: 'custom', category: 'basic', icon: 'Box' },
  // Cards
  { type: 'CustomCardBlock', label: 'کارت دلخواه', hint: 'طراحی کارت با عکس، عنوان، قیمت، امتیاز و دکمه', group: 'custom', category: 'cards', icon: 'CreditCard' },
  { type: 'CustomPricingCardBlock', label: 'کارت تعرفه', hint: 'معرفی پکیج یا اشتراک با لیست امکانات', group: 'custom', category: 'cards', icon: 'BadgePercent' },
  { type: 'CustomTestimonialBlock', label: 'کارت نظر', hint: 'دیدگاه مشتری با عکس پروفایل و امتیاز', group: 'custom', category: 'cards', icon: 'Quote' },
  // Sections
  { type: 'CustomBannerBlock', label: 'بنر تبلیغاتی', hint: 'کادر چشم‌گیر با پس‌زمینه عکس و دکمه', group: 'custom', category: 'sections', icon: 'RectangleHorizontal' },
  { type: 'CustomSplitBlock', label: 'متن و تصویر', hint: 'دو ستون ترکیبی متن در کنار تصویر', group: 'custom', category: 'sections', icon: 'Columns2' },
  { type: 'CustomFeatureGridBlock', label: 'شبکه مزایا', hint: 'چند کارت مزایا کنار هم با آیکن', group: 'custom', category: 'sections', icon: 'Grid2x2' },
  { type: 'CustomStatsBlock', label: 'شمارنده آمار', hint: 'نمایش اعداد و افتخارات برند', group: 'custom', category: 'sections', icon: 'BarChart3' },
  { type: 'CustomCtaBlock', label: 'دعوت به اقدام', hint: 'نوار تمرکز روی رزرو یا ثبت‌نام', group: 'custom', category: 'sections', icon: 'Megaphone' },
  { type: 'CustomFaqBlock', label: 'سوالات متداول', hint: 'پرسش و پاسخ بازشونده (آکاردئون)', group: 'custom', category: 'sections', icon: 'HelpCircle' },
  { type: 'CustomNoticeBlock', label: 'نوار اطلاعیه', hint: 'پیام کوتاه تخفیف یا خبر فوری', group: 'custom', category: 'sections', icon: 'Bell' },
  // Elementor Pro Widgets
  ...STUDIO_PRO_WIDGET_CATALOG,
];

export const BUILTIN_BLOCK_META: Record<string, { label: string; desc: string }> = {
  HeroBlock: { label: 'بخش اصلی و اسلایدر بالا', desc: 'کاشی‌های سریع ۳بعدی و اسلایدر اصلی صفحه اول' },
  StoriesBlock: { label: 'نوار استوری‌های ویژه', desc: 'نمایش استوری‌های مراکز و کمپین‌ها' },
  CategoryGridBlock: { label: 'دسته‌بندی خدمات', desc: 'آیکن‌های دایره‌ای مراقبت پوست، مو و کلینیک' },
  FeaturedProvidersBlock: { label: 'برترین مراکز نزدیک', desc: 'کارت سالن‌ها و کلینیک‌های پیشنهادی' },
  OfferCarouselBlock: { label: 'کارت‌های دوتایی معرفی', desc: 'اعزام متخصص به محل و ویترین فروشگاه' },
  ProductsRailBlock: { label: 'محصولات فروشگاه', desc: 'ردیف محصولات منتخب مراقبت پوست و مو' },
  ClubRewardsBlock: { label: 'تخفیف‌های آراسته‌کلاب', desc: 'کارت‌های کد تخفیف و امتیاز باشگاه مشتریان' },
  MapNearbyBlock: { label: 'نقشه مراکز اطراف', desc: 'پیش‌نمایش نقشه تعاملی نزدیک‌ترین مراکز' },
  ProviderCtaBlock: { label: 'دعوت از متخصصان', desc: 'بنر ثبت‌نام سالن‌ها و کلینیک‌ها در آراسته‌پرو' },
};

export type ContainerPresetId =
  | '1-col'
  | '2-equal'
  | '3-equal'
  | '4-equal'
  | '2-wide-start'
  | '2-wide-end'
  | '3-center-wide'
  | 'flex-row';

export const CONTAINER_PRESETS: { id: ContainerPresetId; label: string; bars: number[] }[] = [
  { id: '1-col', label: '۱ ستونه کامل', bars: [12] },
  { id: '2-equal', label: '۲ ستون برابر', bars: [6, 6] },
  { id: '3-equal', label: '۳ ستون برابر', bars: [4, 4, 4] },
  { id: '4-equal', label: '۴ ستون برابر', bars: [3, 3, 3, 3] },
  { id: '2-wide-start', label: 'دو‌سوم / یک‌سوم', bars: [8, 4] },
  { id: '2-wide-end', label: 'یک‌سوم / دو‌سوم', bars: [4, 8] },
  { id: '3-center-wide', label: 'مرکز عریض', bars: [3, 6, 3] },
  { id: 'flex-row', label: 'ردیف منعطف', bars: [4, 4, 4] },
];

export const MAX_BUILDER_DEPTH = 4;
export const MAX_BUILDER_NODES = 160;

export function makeBlockId(prefix = 'blk'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function isCustomBlock(type: CmsBlockType): boolean {
  return type.startsWith('Custom');
}

export function isContainerBlock(type: CmsBlockType): boolean {
  return type === 'CustomContainerBlock';
}

export function createDefaultBuiltinBlock(type: CmsBlockType, order: number): CmsBlock {
  const meta = BUILTIN_BLOCK_META[type];
  return {
    id: makeBlockId('sys'),
    type,
    title: meta?.label || type,
    visible: true,
    order,
    props: type === 'FeaturedProvidersBlock' ? { maxItems: 6 } : {},
  };
}

export function createContainerFromPreset(preset: ContainerPresetId, order: number): CmsBlock {
  const makeSlot = (idx: number, colSpan?: 1 | 2 | 3 | 4 | 5 | 6): CmsBlock => ({
    id: makeBlockId('col'),
    type: 'CustomContainerBlock',
    title: `ستون ${idx + 1}`,
    visible: true,
    order: idx + 1,
    style: {
      bgType: 'transparent',
      padding: 'compact',
      radius: 'rounded',
      colSpan,
    },
    props: {
      layout: 'flex-col',
      columns: 1,
      mobileColumns: 1,
      gap: 12,
      alignItems: 'stretch',
      justify: 'start',
      isColumnSlot: true,
    },
    children: [],
  });

  const base: CmsBlock = {
    id: makeBlockId('cnt'),
    type: 'CustomContainerBlock',
    title: `کانتینر (${CONTAINER_PRESETS.find((p) => p.id === preset)?.label || 'سفارشی'})`,
    visible: true,
    order,
    style: {
      bgType: 'transparent',
      padding: 'compact',
      radius: 'rounded',
    },
    props: {
      layout: 'grid',
      columns: 1,
      mobileColumns: 1,
      gap: 16,
      alignItems: 'stretch',
      justify: 'start',
    },
    children: [],
  };

  switch (preset) {
    case '1-col':
      base.props.layout = 'flex-col';
      base.props.columns = 1;
      base.children = [];
      break;
    case '2-equal':
      base.props.columns = 2;
      base.children = [makeSlot(0), makeSlot(1)];
      break;
    case '3-equal':
      base.props.columns = 3;
      base.children = [makeSlot(0), makeSlot(1), makeSlot(2)];
      break;
    case '4-equal':
      base.props.columns = 4;
      base.props.mobileColumns = 2;
      base.children = [makeSlot(0), makeSlot(1), makeSlot(2), makeSlot(3)];
      break;
    case '2-wide-start':
      base.props.columns = 3;
      base.children = [makeSlot(0, 2), makeSlot(1, 1)];
      break;
    case '2-wide-end':
      base.props.columns = 3;
      base.children = [makeSlot(0, 1), makeSlot(1, 2)];
      break;
    case '3-center-wide':
      base.props.columns = 4;
      base.children = [makeSlot(0, 1), makeSlot(1, 2), makeSlot(2, 1)];
      break;
    case 'flex-row':
      base.props.layout = 'flex-row';
      base.props.wrap = true;
      base.props.alignItems = 'center';
      base.props.justify = 'between';
      base.children = [];
      break;
  }
  return base;
}

export function createDefaultCustomBlock(type: CmsBlockType, order: number): CmsBlock {
  const proBlock = createProWidgetBlock(type, order);
  if (proBlock) return proBlock;
  const id = makeBlockId('blk');
  switch (type) {
    case 'CustomContainerBlock':
      return {
        id,
        type,
        title: 'کانتینر جدید',
        visible: true,
        order,
        style: { bgType: 'tone', bgTone: 'plain', padding: 'normal', radius: 'rounded' },
        props: { layout: 'flex-col', columns: 2, mobileColumns: 1, gap: 16, alignItems: 'stretch', justify: 'start', wrap: true },
        children: [],
      };
    case 'CustomHeadingBlock':
      return {
        id,
        type,
        title: 'سرتیتر جدید',
        visible: true,
        order,
        style: { bgType: 'transparent', align: 'start', fontSize: 24, fontWeight: '800' },
        props: { text: 'تیتر جذاب خود را اینجا بنویسید', tag: 'h2', linkAction: 'none' },
      };
    case 'CustomTextBlock':
      return {
        id,
        type,
        title: 'متن توضیحی',
        visible: true,
        order,
        style: { bgType: 'transparent', align: 'start', fontSize: 14, fontWeight: '400' },
        props: {
          text: 'این یک بلوک متن قابل ویرایش است. با دوبار کلیک روی متن یا از پنل سمت راست، محتوا، اندازه و رنگ آن را به دلخواه تغییر دهید.',
          asList: false,
        },
      };
    case 'CustomImageBlock':
      return {
        id,
        type,
        title: 'تصویر جدید',
        visible: true,
        order,
        style: { bgType: 'transparent', radiusPx: 16, shadow: 'none', align: 'center' },
        props: {
          imageUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
          alt: 'تصویر انتخابی',
          caption: '',
          heightPx: 220,
          objectFit: 'cover',
          linkAction: 'none',
        },
      };
    case 'CustomButtonBlock':
      return {
        id,
        type,
        title: 'دکمه اقدام',
        visible: true,
        order,
        style: { bgType: 'transparent', align: 'start', radiusPx: 12 },
        props: {
          label: 'رزرو آنلاین نوبت',
          ctaAction: 'search',
          variant: 'solid',
          size: 'md',
          fullWidth: false,
          icon: '',
        },
      };
    case 'CustomIconBoxBlock':
      return {
        id,
        type,
        title: 'جعبه آیکن',
        visible: true,
        order,
        style: { bgType: 'tone', bgTone: 'plain', align: 'start', padding: 'normal', radius: 'rounded' },
        props: {
          icon: 'ShieldCheck',
          iconPosition: 'top',
          iconStyle: 'soft',
          title: 'ضمانت کیفیت خدمات',
          body: 'تمام مراکز پیش از نمایش در پلتفرم از نظر مجوز و کیفیت بررسی می‌شوند.',
          linkAction: 'none',
        },
      };
    case 'CustomCardBlock':
      return {
        id,
        type,
        title: 'کارت جدید',
        visible: true,
        order,
        style: { bgType: 'tone', bgTone: 'plain', align: 'start', padding: 'compact', radiusPx: 18, shadow: 'sm', hoverLift: true },
        props: {
          variant: 'vertical', // vertical | horizontal | overlay
          imageUrl: '/src/assets/images/splash_salon_suite_1797323465706.jpg',
          imageHeightPx: 168,
          icon: '',
          kicker: 'پیشنهاد ویژه',
          headline: 'فیشال تخصصی و پاکسازی عمیق پوست',
          body: 'انجام توسط متخصصان مجرب با برندهای معتبر مراقبتی در محیطی کاملاً بهداشتی.',
          priceText: 'از ۶۵۰٬۰۰۰ تومان',
          metaText: '۶۰ دقیقه · تخفیف ویژه',
          rating: 5,
          ctaLabel: 'مشاهده و رزرو',
          ctaAction: 'search',
          ctaVariant: 'solid',
        },
      };
    case 'CustomPricingCardBlock':
      return {
        id,
        type,
        title: 'کارت تعرفه',
        visible: true,
        order,
        style: { bgType: 'tone', bgTone: 'plain', align: 'start', padding: 'normal', radiusPx: 20, shadow: 'sm' },
        props: {
          name: 'پکیج حرفه‌ای',
          subtitle: 'مناسب مراقبت ماهانه و کامل',
          price: '۱٬۲۰۰٬۰۰۰ تومان',
          period: 'در هر جلسه',
          badge: 'محبوب‌ترین',
          highlighted: false,
          ctaLabel: 'انتخاب و رزرو',
          ctaAction: 'search',
        },
        items: [
          { id: 'p1', title: 'مشاوره و آنالیز پوست رایگان', body: '' },
          { id: 'p2', title: 'پاکسازی و آبرسانی عمیق', body: '' },
          { id: 'p3', title: 'ماسک ترمیم‌کننده و سرم ویتامین', body: '' },
        ],
      };
    case 'CustomTestimonialBlock':
      return {
        id,
        type,
        title: 'نظر مشتری',
        visible: true,
        order,
        style: { bgType: 'tone', bgTone: 'soft', align: 'start', padding: 'normal', radiusPx: 18 },
        props: {
          quote: 'تجربه رزرو آنلاین فوق‌العاده راحت بود؛ دقیقاً سر ساعت پذیرش شدم و از کیفیت کار و برخورد تیم سالن کاملاً راضی بودم.',
          author: 'سارا محمدی',
          role: 'تهران · مشتری فیشال پوست',
          avatarUrl: '',
          rating: 5,
        },
      };
    case 'CustomSpacerBlock':
      return {
        id,
        type,
        title: 'فاصله‌گذار',
        visible: true,
        order,
        style: { bgType: 'transparent' },
        props: { heightPx: 32 },
      };
    case 'CustomNoticeBlock':
      return {
        id,
        type,
        title: 'نوار اطلاع‌رسانی ویژه',
        visible: true,
        order,
        style: { bgTone: 'amber', align: 'center', padding: 'compact', radius: 'rounded' },
        props: {
          text: 'جشنواره فصل آراسته شروع شد — با هر رزرو آنلاین ۲ برابر امتیاز باشگاه بگیرید.',
          ctaLabel: 'مشاهده جزئیات',
          ctaAction: 'club',
        },
      };
    case 'CustomBannerBlock':
      return {
        id,
        type,
        title: 'بنر تبلیغاتی جدید',
        visible: true,
        order,
        style: { bgTone: 'brand', align: 'start', padding: 'spacious', radius: 'soft' },
        props: {
          kicker: 'پیشنهاد ویژه',
          headline: 'درخشندگی پوست با بهترین متخصصان شهر',
          body: 'نوبت خود را بدون تماس تلفنی و با شفافیت کامل قیمت، در کمتر از یک دقیقه ثبت کنید.',
          ctaLabel: 'رزرو آنلاین',
          ctaAction: 'search',
          imageUrl: '/src/assets/images/hero_beauty_clinic_1797239264627.jpg',
        },
      };
    case 'CustomSplitBlock':
      return {
        id,
        type,
        title: 'بخش متن و تصویر',
        visible: true,
        order,
        style: { bgTone: 'plain', align: 'start', padding: 'normal', radius: 'rounded' },
        props: {
          kicker: 'معرفی سرویس',
          headline: 'مشاوره و مراقبت تخصصی متناسب با نیاز شما',
          body: 'از فیشال و لیزر تا خدمات زیبایی در منزل، تمامی مراکز پس از بررسی مدارک و امتیاز مشتریان نمایش داده می‌شوند.',
          ctaLabel: 'کاوش روی نقشه',
          ctaAction: 'search',
          imageUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
          imageSide: 'end',
        },
      };
    case 'CustomFeatureGridBlock':
      return {
        id,
        type,
        title: 'چرا آراسته؟',
        visible: true,
        order,
        style: { bgTone: 'soft', align: 'start', padding: 'normal', radius: 'rounded' },
        props: {
          heading: 'مزایای رزرو با آراسته',
          subtitle: 'تجربه‌ای ساده، مطمئن و بدون دغدغه برای مراقبت از خود',
        },
        items: [
          { id: 'f1', title: 'مراکز احرازشده', body: 'بررسی دقیق مجوز کسب و شماره نظام پزشکی پیش از انتشار.', icon: 'ShieldCheck' },
          { id: 'f2', title: 'شفافیت کامل قیمت', body: 'مشاهده تعرفه واقعی و نظرات مراجعه‌کنندگان پیش از رزرو.', icon: 'Star' },
          { id: 'f3', title: 'پاداش وفاداری', body: 'دریافت امتیاز و کد تخفیف نقدی در آراسته‌کلاب با هر نوبت.', icon: 'Gift' },
        ],
      };
    case 'CustomStatsBlock':
      return {
        id,
        type,
        title: 'آمار و افتخارات',
        visible: true,
        order,
        style: { bgTone: 'slate', align: 'center', padding: 'normal', radius: 'soft' },
        props: { heading: 'در یک نگاه' },
        items: [
          { id: 's1', title: '+۱۲۰', body: 'مرکز و متخصص تأییدشده' },
          { id: 's2', title: '۴.۹ از ۵', body: 'میانگین رضایت مراجعه‌کنندگان' },
          { id: 's3', title: '۱۰۰٪', body: 'رزرو آنلاین رایگان و فوری' },
        ],
      };
    case 'CustomCtaBlock':
      return {
        id,
        type,
        title: 'دعوت به اقدام',
        visible: true,
        order,
        style: { bgTone: 'indigo', align: 'center', padding: 'spacious', radius: 'soft' },
        props: {
          headline: 'آماده‌اید اولین نوبت خود را تجربه کنید؟',
          body: 'نزدیک‌ترین کلینیک یا سالن معتبر را روی نقشه ببینید و زمان دلخواهتان را رزرو کنید.',
          ctaLabel: 'شروع جستجو',
          ctaAction: 'search',
          secondaryLabel: 'ورود سرویس‌دهنده',
          secondaryAction: 'provider',
        },
      };
    case 'CustomFaqBlock':
      return {
        id,
        type,
        title: 'سوالات متداول',
        visible: true,
        order,
        style: { bgTone: 'plain', align: 'start', padding: 'normal', radius: 'rounded' },
        props: { heading: 'پرسش‌های پرتکرار' },
        items: [
          { id: 'q1', title: 'آیا برای رزرو نوبت باید هزینه اضافه پرداخت کنم؟', body: 'خیر، ثبت نوبت آنلاین کاملاً رایگان است و قیمت‌ها دقیقاً مطابق تعرفه مرکز نمایش داده می‌شود.' },
          { id: 'q2', title: 'چطور می‌توانم نوبتم را جابه‌جا یا لغو کنم؟', body: 'از بخش «نوبت‌های من» در پایین صفحه می‌توانید وضعیت نوبت را ببینید یا طبق بازه مجاز مرکز آن را تغییر دهید.' },
        ],
      };
    case 'CustomDividerBlock':
    default:
      return {
        id,
        type: 'CustomDividerBlock',
        title: 'خط جداکننده',
        visible: true,
        order,
        style: { bgType: 'transparent', padding: 'compact', borderStyle: 'solid' },
        props: { showLine: true, label: '' },
      };
  }
}

export interface StudioSectionTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  build: () => CmsBlock;
}

export const STUDIO_SECTION_TEMPLATES: StudioSectionTemplate[] = [
  {
    id: 'tpl-3-service-cards',
    name: 'ردیف ۳ کارت خدمات',
    category: 'کارت‌ها',
    description: 'کانتینر ۳ ستونه با سه کارت تصویری شامل قیمت، امتیاز و دکمه رزرو',
    build: () => {
      const wrap = createDefaultCustomBlock('CustomContainerBlock', 1);
      wrap.title = 'بخش خدمات منتخب';
      wrap.style = { bgType: 'transparent', padding: 'compact' };
      wrap.props = { layout: 'flex-col', gap: 16 };
      const head = createDefaultCustomBlock('CustomHeadingBlock', 1);
      head.props = { text: 'خدمات پرطرفدار این هفته', tag: 'h2', linkAction: 'none' };
      const grid = createDefaultCustomBlock('CustomContainerBlock', 2);
      grid.title = 'ردیف ۳ کارت';
      grid.style = { bgType: 'transparent' };
      grid.props = { layout: 'grid', columns: 3, mobileColumns: 1, gap: 16, alignItems: 'stretch' };
      const specs = [
        { img: '/src/assets/images/provider_skincare_facial_1797239265278.jpg', k: 'مراقبت پوست', t: 'فیشال کلاسیک و آبرسانی', b: 'پاکسازی عمیق منافذ با سرم‌های تخصصی کلینیکی.', p: 'از ۶۵۰٬۰۰۰ تومان' },
        { img: '/src/assets/images/provider_salon_hair_1797239266619.jpg', k: 'مو و رنگ', t: 'رنگ، لایت و احیای مو', b: 'اجرای تخصصی با مواد بدون آسیب و مشاوره رنگ.', p: 'از ۱٬۴۰۰٬۰۰۰ تومان' },
        { img: '/src/assets/images/product_serum_luxury_1797239265661.jpg', k: 'فروشگاه', t: 'روتین درخشش روزانه', b: 'مجموعه سرم ویتامین C و ضدآفتاب با ضمانت اصالت.', p: 'از ۸۹۰٬۰۰۰ تومان' },
      ];
      grid.children = specs.map((s, i) => {
        const c = createDefaultCustomBlock('CustomCardBlock', i + 1);
        c.title = s.t;
        c.props = { ...c.props, imageUrl: s.img, kicker: s.k, headline: s.t, body: s.b, priceText: s.p, ctaLabel: 'مشاهده جزئیات', ctaAction: i === 2 ? 'shop' : 'search' };
        return c;
      });
      wrap.children = [head, grid];
      return wrap;
    },
  },
  {
    id: 'tpl-2-overlay-cards',
    name: 'دو کارت بنر تصویری',
    category: 'کارت‌ها',
    description: 'دو کارت تمام‌تصویر با متن خوانا و دکمه کنار هم',
    build: () => {
      const grid = createDefaultCustomBlock('CustomContainerBlock', 1);
      grid.title = 'کارت‌های تبلیغاتی دوتایی';
      grid.style = { bgType: 'transparent' };
      grid.props = { layout: 'grid', columns: 2, mobileColumns: 1, gap: 16 };
      const c1 = createDefaultCustomBlock('CustomCardBlock', 1);
      c1.title = 'بنر سالن‌ها';
      c1.props = { ...c1.props, variant: 'overlay', imageUrl: '/src/assets/images/splash_salon_suite_1797323465706.jpg', imageHeightPx: 230, kicker: 'رزرو آنلاین', headline: 'بهترین سالن‌های زیبایی نزدیک شما', body: 'انتخاب متخصص دلخواه و یادآور خودکار پیامکی', priceText: '', rating: 0, ctaLabel: 'مشاهده مراکز', ctaAction: 'search' };
      const c2 = createDefaultCustomBlock('CustomCardBlock', 2);
      c2.title = 'بنر فروشگاه';
      c2.props = { ...c2.props, variant: 'overlay', imageUrl: '/src/assets/images/product_skincare_set_1797239265529.jpg', imageHeightPx: 230, kicker: 'تخفیف فصلی', headline: 'محصولات اصل مراقبت پوست و مو', body: 'ارسال مستقیم از فروشندگان تأییدشده', priceText: '', rating: 0, ctaLabel: 'ورود به فروشگاه', ctaAction: 'shop' };
      grid.children = [c1, c2];
      return grid;
    },
  },
  {
    id: 'tpl-pricing-3',
    name: 'جدول تعرفه ۳ پکیج',
    category: 'فروش و تعرفه',
    description: 'سه کارت تعرفه قابل ویرایش برای پکیج‌های خدمات یا اشتراک',
    build: () => {
      const grid = createDefaultCustomBlock('CustomContainerBlock', 1);
      grid.title = 'پکیج‌های تعرفه';
      grid.style = { bgType: 'transparent' };
      grid.props = { layout: 'grid', columns: 3, mobileColumns: 1, gap: 16 };
      const plans = [
        { name: 'پکیج پایه', price: '۵۵۰٬۰۰۰ تومان', sub: 'مناسب شروع مراقبت', hi: false, badge: '' },
        { name: 'پکیج ویژه', price: '۱٬۲۰۰٬۰۰۰ تومان', sub: 'پیشنهاد متخصصان', hi: true, badge: 'پرفروش‌ترین' },
        { name: 'پکیج VIP', price: '۲٬۴۰۰٬۰۰۰ تومان', sub: 'مراقبت کامل ماهانه', hi: false, badge: '' },
      ];
      grid.children = plans.map((pl, i) => {
        const p = createDefaultCustomBlock('CustomPricingCardBlock', i + 1);
        p.title = pl.name;
        p.props = { ...p.props, name: pl.name, price: pl.price, subtitle: pl.sub, highlighted: pl.hi, badge: pl.badge };
        return p;
      });
      return grid;
    },
  },
  {
    id: 'tpl-testimonials-3',
    name: 'نظرات مشتریان (۳ ستون)',
    category: 'اعتمادسازی',
    description: 'کانتینر شامل سه کارت نظر مشتریان با امتیاز ستاره‌ای',
    build: () => {
      const grid = createDefaultCustomBlock('CustomContainerBlock', 1);
      grid.title = 'دیدگاه مشتریان';
      grid.style = { bgType: 'transparent' };
      grid.props = { layout: 'grid', columns: 3, mobileColumns: 1, gap: 16 };
      const list = [
        { q: 'رزرو آنلاین بدون تماس و انتخاب مستقیم متخصص واقعاً کارم را راحت کرده است.', a: 'نگار کریمی', r: 'تهران · فیشال پوست' },
        { q: 'پیامک یادآور یک روز قبل از نوبت و شفافیت قیمت‌ها عالی است.', a: 'مریم رضایی', r: 'تهران · مراقبت مو' },
        { q: 'کیفیت محصولات فروشگاه و ارسال سریعشان فوق‌العاده بود.', a: 'آرش نادری', r: 'تهران · خریدار فروشگاه' },
      ];
      grid.children = list.map((it, i) => {
        const t = createDefaultCustomBlock('CustomTestimonialBlock', i + 1);
        t.title = it.a;
        t.props = { ...t.props, quote: it.q, author: it.a, role: it.r };
        return t;
      });
      return grid;
    },
  },
  {
    id: 'tpl-hero-custom',
    name: 'هیرو مدرن دو ستونه',
    category: 'معرفی و هیرو',
    description: 'کانتینر رنگ‌دار با تیتر، متن، دکمه در یک ستون و تصویر در ستون دیگر',
    build: () => {
      const box = createDefaultCustomBlock('CustomContainerBlock', 1);
      box.title = 'بخش هیرو اختصاصی';
      box.style = { bgType: 'gradient', bgGradientFrom: '#0F3A2B', bgGradientTo: '#1E9451', bgGradientAngle: 120, textColor: '#FFFFFF', paddingPx: { top: 32, right: 28, bottom: 32, left: 28 }, radiusPx: 24 };
      box.props = { layout: 'grid', columns: 2, mobileColumns: 1, gap: 24, alignItems: 'center' };
      const colText = createDefaultCustomBlock('CustomContainerBlock', 1);
      colText.title = 'ستون متن هیرو';
      colText.style = { bgType: 'transparent' };
      colText.props = { layout: 'flex-col', gap: 14, alignItems: 'start', isColumnSlot: true };
      const h = createDefaultCustomBlock('CustomHeadingBlock', 1);
      h.style = { bgType: 'transparent', fontSize: 28, fontWeight: '800', textColor: '#FFFFFF' };
      h.props = { text: 'زیبایی و مراقبت، تنها با یک کلیک', tag: 'h2', linkAction: 'none' };
      const tx = createDefaultCustomBlock('CustomTextBlock', 2);
      tx.style = { bgType: 'transparent', fontSize: 14, textColor: '#E5F7EC' };
      tx.props = { text: 'از میان صدها کلینیک و سالن احرازشده انتخاب کنید، امتیاز مشتریان را بخوانید و نوبت آنلاین بگیرید.', asList: false };
      const btn = createDefaultCustomBlock('CustomButtonBlock', 3);
      btn.style = { bgType: 'transparent', radiusPx: 12, bgColor: '#FFFFFF', textColor: '#0F3A2B' };
      btn.props = { label: 'شروع رزرو نوبت', ctaAction: 'search', variant: 'solid', size: 'lg', fullWidth: false };
      colText.children = [h, tx, btn];
      const img = createDefaultCustomBlock('CustomImageBlock', 2);
      img.style = { bgType: 'transparent', radiusPx: 18 };
      img.props = { imageUrl: '/src/assets/images/hero_beauty_clinic_1797239264627.jpg', alt: 'کلینیک زیبایی', heightPx: 250, objectFit: 'cover', caption: '', linkAction: 'none' };
      box.children = [colText, img];
      return box;
    },
  },
  ...STUDIO_PRO_SECTION_KITS,
];

/* ==================== SAFE URL & TREE HELPERS ==================== */

export function isSafeMediaUrl(url: string | undefined): boolean {
  if (!url) return false;
  const clean = url.trim();
  if (/^\/src\/assets\/images\/[a-zA-Z0-9._-]+$/.test(clean) && !clean.includes('..')) return true;
  if (/^\/api\/v1\/media\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(clean)) return true;
  if (/^https?:\/\/[^/\s"'<>]+/i.test(clean)) {
    try {
      const u = new URL(clean);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      return false;
    }
  }
  return false;
}

export function getSafeExternalUrl(action: string | undefined): string | null {
  if (!action || !action.startsWith('url:')) return null;
  const raw = action.slice(4).trim();
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function cloneBlockWithFreshIds(block: CmsBlock, renameCopy = false): CmsBlock {
  return {
    ...block,
    id: makeBlockId(isContainerBlock(block.type) ? 'cnt' : 'blk'),
    title: renameCopy ? `${block.title} (کپی)` : block.title,
    props: { ...block.props },
    style: block.style
      ? {
          ...block.style,
          paddingPx: block.style.paddingPx ? { ...block.style.paddingPx } : undefined,
          marginPx: block.style.marginPx ? { ...block.style.marginPx } : undefined,
        }
      : undefined,
    displayCondition: block.displayCondition ? { ...block.displayCondition } : undefined,
    globalTemplateId: block.globalTemplateId,
    locked: block.locked,
    items: block.items?.map((it, i) => ({ ...it, id: makeBlockId(`it${i}`) })),
    children: block.children?.map((ch) => cloneBlockWithFreshIds(ch, false)),
  };
}

export function normalizeTreeOrders(nodes: CmsBlock[]): CmsBlock[] {
  return nodes.map((b, i) => ({
    ...b,
    order: i + 1,
    children: b.children ? normalizeTreeOrders(b.children) : undefined,
  }));
}

export function findBlockById(nodes: CmsBlock[], id: string | null): CmsBlock | null {
  if (!id) return null;
  for (const n of nodes) {
    if (n.id === id) return n;
    if (n.children && n.children.length > 0) {
      const found = findBlockById(n.children, id);
      if (found) return found;
    }
  }
  return null;
}

export function findParentBlockId(nodes: CmsBlock[], id: string, parentId: string | null = null): string | null {
  for (const n of nodes) {
    if (n.id === id) return parentId;
    if (n.children && n.children.length > 0) {
      const found = findParentBlockId(n.children, id, n.id);
      if (found !== undefined && (found !== null || n.children.some((c) => c.id === id))) {
        return found;
      }
    }
  }
  return null;
}

export function getBlockDepth(nodes: CmsBlock[], id: string, depth = 1): number {
  for (const n of nodes) {
    if (n.id === id) return depth;
    if (n.children?.length) {
      const d = getBlockDepth(n.children, id, depth + 1);
      if (d > 0) return d;
    }
  }
  return 0;
}

export function isDescendantBlock(nodes: CmsBlock[], ancestorId: string, targetId: string): boolean {
  if (ancestorId === targetId) return true;
  const anc = findBlockById(nodes, ancestorId);
  if (!anc?.children) return false;
  return Boolean(findBlockById(anc.children, targetId));
}

export function countBlocksInTree(nodes: CmsBlock[]): number {
  let count = 0;
  for (const n of nodes) {
    count += 1;
    if (n.children?.length) count += countBlocksInTree(n.children);
  }
  return count;
}

export function collectBlockTypes(nodes: CmsBlock[], acc = new Set<CmsBlockType>()): Set<CmsBlockType> {
  for (const n of nodes) {
    acc.add(n.type);
    if (n.children?.length) collectBlockTypes(n.children, acc);
  }
  return acc;
}

export function updateBlockById(nodes: CmsBlock[], id: string, updater: (b: CmsBlock) => CmsBlock): CmsBlock[] {
  return nodes.map((n) => {
    if (n.id === id) return updater(n);
    if (n.children?.length) {
      const nextChildren = updateBlockById(n.children, id, updater);
      if (nextChildren !== n.children) return { ...n, children: nextChildren };
    }
    return n;
  });
}

export function deleteBlockById(nodes: CmsBlock[], id: string): CmsBlock[] {
  const filtered: CmsBlock[] = [];
  for (const n of nodes) {
    if (n.id === id) continue;
    filtered.push(n.children ? { ...n, children: deleteBlockById(n.children, id) } : n);
  }
  return filtered;
}

export function extractBlockById(nodes: CmsBlock[], id: string): { removed: CmsBlock | null; tree: CmsBlock[] } {
  let removed: CmsBlock | null = null;
  const walk = (list: CmsBlock[]): CmsBlock[] => {
    const out: CmsBlock[] = [];
    for (const n of list) {
      if (n.id === id) {
        removed = n;
        continue;
      }
      if (n.children?.length) {
        out.push({ ...n, children: walk(n.children) });
      } else {
        out.push(n);
      }
    }
    return out;
  };
  return { removed, tree: walk(nodes) };
}

export function insertBlockAt(
  nodes: CmsBlock[],
  parentId: string | null,
  index: number,
  block: CmsBlock
): CmsBlock[] {
  if (parentId === null) {
    const next = [...nodes];
    const safeIdx = Math.max(0, Math.min(next.length, index));
    next.splice(safeIdx, 0, block);
    return normalizeTreeOrders(next);
  }
  return normalizeTreeOrders(
    updateBlockById(nodes, parentId, (parent) => {
      const children = [...(parent.children || [])];
      const safeIdx = Math.max(0, Math.min(children.length, index));
      children.splice(safeIdx, 0, block);
      return { ...parent, children };
    })
  );
}

export function moveSiblingBlock(nodes: CmsBlock[], id: string, dir: -1 | 1): CmsBlock[] {
  const idx = nodes.findIndex((n) => n.id === id);
  if (idx >= 0) {
    const to = idx + dir;
    if (to < 0 || to >= nodes.length) return nodes;
    const next = [...nodes];
    const [moved] = next.splice(idx, 1);
    next.splice(to, 0, moved);
    return normalizeTreeOrders(next);
  }
  return nodes.map((n) => (n.children?.length ? { ...n, children: moveSiblingBlock(n.children, id, dir) } : n));
}

export function duplicateBlockById(nodes: CmsBlock[], id: string): { tree: CmsBlock[]; copyId: string | null } {
  let copyId: string | null = null;
  const walk = (list: CmsBlock[]): CmsBlock[] => {
    const out: CmsBlock[] = [];
    for (const n of list) {
      out.push(n.children?.length ? { ...n, children: walk(n.children) } : n);
      if (n.id === id && isCustomBlock(n.type)) {
        const copy = cloneBlockWithFreshIds(n, true);
        copyId = copy.id;
        out.push(copy);
      }
    }
    return out;
  };
  return { tree: normalizeTreeOrders(walk(nodes)), copyId };
}

export async function uploadStudioMediaFile(file: File): Promise<StudioMediaAsset> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('فقط فایل‌های تصویری PNG، JPG و WebP مجاز هستند.');
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('حداکثر حجم مجاز برای هر تصویر ۲ مگابایت است.');
  }
  const res = await apiFetch<{ asset: StudioMediaAsset }>('/admin/studio/media', {
    method: 'POST',
    headers: {
      'Content-Type': file.type,
      'X-File-Name': encodeURIComponent(file.name.slice(0, 120)),
    },
    body: file,
  });
  return res.asset;
}

export function normalizeHex(hex: string | undefined, fallback: string): string {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex.trim())) return fallback;
  return hex.trim();
}

export function shiftHexBrightness(hex: string, amount: number): string {
  const clean = normalizeHex(hex, '#22A958').slice(1);
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount));
  const b = Math.min(255, Math.max(0, (num & 255) + amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    let str = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
    if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  const csv = '\uFEFF' + [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function exportJsonFile(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function formatUptimeFa(seconds: number, toFa: (v: number | string) => string): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h >= 24) {
    const d = Math.floor(h / 24);
    return `${toFa(d)} روز و ${toFa(h % 24)} ساعت`;
  }
  if (h > 0) return `${toFa(h)} ساعت و ${toFa(m)} دقیقه`;
  if (m > 0) return `${toFa(m)} دقیقه`;
  return `${toFa(s)} ثانیه`;
}

let lastReportedKey = '';
let lastReportedAt = 0;

export function reportClientError(payload: { message: string; source?: string; route?: string; stack?: string }) {
  try {
    const key = `${payload.message}|${payload.source || ''}`.slice(0, 140);
    const now = Date.now();
    if (key === lastReportedKey && now - lastReportedAt < 4000) return;
    lastReportedKey = key;
    lastReportedAt = now;
    void fetch('/api/v1/telemetry/client-error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: String(payload.message || 'خطای غیرمنتظره').slice(0, 240),
        source: String(payload.source || '').slice(0, 160),
        route: String(payload.route || window.location.pathname + window.location.search).slice(0, 120),
        stack: String(payload.stack || '').slice(0, 500),
      }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Never throw inside error reporter
  }
}
