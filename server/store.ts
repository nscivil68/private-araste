import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './core/config.ts';
import type {
  AdCampaign,
  AdDailyStat,
  AdPlacement,
  AftercareCard,
  AppLogEntry,
  DeveloperFixProposal,
  DeveloperIncident,
  DeveloperScanRun,
  AuditLogEntry,
  BirthdayAlertLog,
  Booking,
  City,
  ClientPackage,
  CmsCustomPage,
  CmsHomeConfig,
  DigitalGiftCard,
  InventoryItem,
  InventoryMovement,
  LedgerEntry,
  MonthlyQuotaCounters,
  NotificationItem,
  PlatformTransaction,
  PushSubscriptionRecord,
  PointTransaction,
  PortfolioItem,
  Product,
  ProductInquiry,
  ProviderCustomerOffer,
  ProviderEngagementStats,
  ProviderProfile,
  ProviderService,
  ProviderStaff,
  Review,
  RewardVoucher,
  SalonClient,
  Seller,
  SellerCustomer,
  SellerInventoryItem,
  SellerLedgerEntry,
  SellerMonthlyQuotaCounters,
  ServiceType,
  SmsReminderLog,
  StaffPayrollAdjustment,
  StudioConfig,
  Subscription,
  SubscriptionPlan,
  SystemClockState,
  TreatmentPackage,
  User,
  VerificationRequest,
  WaitlistEntry,
} from '../src/shared/types.ts';
import { getDefaultAvatarUrl } from '../src/shared/avatars.ts';
import { addDaysYmd, getTehranTodayJalali, getTehranTodayYmd, ymdToJalali } from '../src/shared/jalali.ts';
import { BUILTIN_STUDIO_PLUGINS } from '../src/lib/studioPluginCatalog.ts';

function ymdToJmonth(ymd: string): string {
  const { jy, jm } = ymdToJalali(ymd);
  return `${jy}-${String(jm).padStart(2, '0')}`;
}

export interface DatabaseState {
  cities: City[];
  serviceTypes: ServiceType[];
  users: User[];
  providers: ProviderProfile[];
  services: ProviderService[];
  packages: TreatmentPackage[];
  portfolio: PortfolioItem[];
  bookings: Booking[];
  reviews: Review[];
  sellers: Seller[];
  products: Product[];
  inquiries: ProductInquiry[];
  favorites: { userId: string; targetType: 'provider' | 'product'; targetId: string }[];
  contactViews: { id: string; providerId: string; viewerUserId: string; createdAt: string }[];
  providerEngagement: { id: string; providerId: string; shareCount: number; reachCount: number; viewCount: number; watchTimeSeconds: number; updatedAt: string }[];
  plans: SubscriptionPlan[];
  subscriptions: Subscription[];
  placements: AdPlacement[];
  campaigns: AdCampaign[];
  adDailyStats: AdDailyStat[];
  verifications: VerificationRequest[];
  notifications: NotificationItem[];
  pushSubscriptions: PushSubscriptionRecord[];
  cmsHome: CmsHomeConfig;
  customPages: CmsCustomPage[];
  studio: StudioConfig;
  platformTransactions: PlatformTransaction[];
  settings: {
    promoEndDate: string;
    bookingPendingTtlHours: number;
    contactViewDailyLimit: number;
    platformCommissionPct: number;
    taxPct: number;
    bannedAdTerms: string[];
    bannedProductTerms: string[];
  };
  auditLogs: AuditLogEntry[];
  appLogs: AppLogEntry[];
  developerIncidents: DeveloperIncident[];
  developerFixProposals: DeveloperFixProposal[];
  developerScanRuns: DeveloperScanRun[];
  idempotencyKeys: Record<string, string>;
  staff: ProviderStaff[];
  ledger: LedgerEntry[];
  salonClients: SalonClient[];
  clientPackages: ClientPackage[];
  inventory: InventoryItem[];
  inventoryMovements: InventoryMovement[];
  payrollAdjustments: StaffPayrollAdjustment[];
  pointTransactions: PointTransaction[];
  rewardVouchers: RewardVoucher[];
  providerCustomerOffers: ProviderCustomerOffer[];
  smsReminders: SmsReminderLog[];
  giftCards: DigitalGiftCard[];
  aftercareCards: AftercareCard[];
  waitlistEntries: WaitlistEntry[];
  birthdayAlertLogs: BirthdayAlertLog[];
  systemClock: SystemClockState;
  providerMonthlyQuotas: Record<string, Record<string, MonthlyQuotaCounters>>;
  sellerLedger: SellerLedgerEntry[];
  sellerInventory: SellerInventoryItem[];
  sellerCustomers: SellerCustomer[];
  sellerMonthlyQuotas: Record<string, Record<string, SellerMonthlyQuotaCounters>>;
  /** Server-only secrets per user (never serialised to clients). */
  userSecurity: Record<string, UserSecurity>;
  payments: PaymentRecord[];
}

export interface UserSecurity {
  totpSecretEnc?: string;
  totpEnabledAt?: string;
  totpLastStep?: number;
}

export interface PaymentRecord {
  id: string;
  purpose: 'subscription' | 'gift_card';
  userId: string;
  amount: number;
  gateway: string;
  authority?: string;
  gatewayRef?: string;
  status: 'init' | 'paid' | 'failed';
  payload: Record<string, unknown>;
  createdAt: string;
  paidAt?: string;
}

const DATA_DIR = config.dataDir ? path.resolve(config.dataDir) : path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'arasteh-db.json');

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

function dateYmd(offsetDays: number): string {
  return addDaysYmd(getTehranTodayYmd(), offsetDays);
}

function createSeedState(): DatabaseState {
  const promoEnd = addDaysIso(180);

  const cities: City[] = [
    { id: 1, name: 'تهران', province: 'تهران', center: { lat: 35.7575, lng: 51.41 } },
    { id: 2, name: 'شیراز', province: 'فارس', center: { lat: 29.62, lng: 52.531 } },
    { id: 3, name: 'اصفهان', province: 'اصفهان', center: { lat: 32.6539, lng: 51.666 } },
  ];

  const serviceTypes: ServiceType[] = [
    {
      id: 1,
      kind: 'service',
      name: 'مراقبت پوست و فیشال',
      slug: 'skincare',
      icon: 'Sparkles',
      color: '#E8457F',
      riskTier: 1,
      audience: 'both',
      requiredDocuments: ['national_card', 'selfie', 'license'],
      adRules: {},
      supportsPackages: true,
      requiresIntakeForm: false,
      isRestricted: false,
      isActive: true,
    },
    {
      id: 2,
      kind: 'service',
      name: 'مو و استایلینگ',
      slug: 'hair',
      icon: 'Scissors',
      color: '#9C42B8',
      riskTier: 1,
      audience: 'both',
      requiredDocuments: ['national_card', 'selfie', 'license'],
      adRules: {},
      supportsPackages: false,
      requiresIntakeForm: false,
      isRestricted: false,
      isActive: true,
    },
    {
      id: 3,
      kind: 'service',
      name: 'پیرایش و استایل آقایان',
      slug: 'barber',
      icon: 'UserCheck',
      color: '#2F5BDC',
      riskTier: 1,
      audience: 'men',
      requiredDocuments: ['national_card', 'selfie', 'license'],
      adRules: {},
      supportsPackages: false,
      requiresIntakeForm: false,
      isRestricted: false,
      isActive: true,
    },
    {
      id: 4,
      kind: 'service',
      name: 'ناخن و مانیکور',
      slug: 'nails',
      icon: 'Gem',
      color: '#D6246E',
      riskTier: 1,
      audience: 'women',
      requiredDocuments: ['national_card', 'selfie', 'license'],
      adRules: {},
      supportsPackages: false,
      requiresIntakeForm: false,
      isRestricted: false,
      isActive: true,
    },
    {
      id: 5,
      kind: 'service',
      name: 'لیزر و زیبایی پزشکی',
      slug: 'laser-medical',
      icon: 'ShieldCheck',
      color: '#1F9D6B',
      riskTier: 3,
      audience: 'both',
      requiredDocuments: ['national_card', 'selfie', 'medical_council_card', 'business_permit'],
      adRules: { forbidBeforeAfter: true, forbidPromoTerms: true, forbidSuperlatives: true },
      supportsPackages: true,
      requiresIntakeForm: true,
      isRestricted: true,
      isActive: true,
    },
    {
      id: 6,
      kind: 'service',
      name: 'تزریقات و جوان‌سازی',
      slug: 'injectables',
      icon: 'Stethoscope',
      color: '#3B6FF0',
      riskTier: 3,
      audience: 'both',
      requiredDocuments: ['national_card', 'selfie', 'medical_council_card', 'business_permit'],
      adRules: { forbidBeforeAfter: true, forbidPromoTerms: true, forbidSuperlatives: true },
      supportsPackages: false,
      requiresIntakeForm: true,
      isRestricted: true,
      isActive: true,
    },
    {
      id: 7,
      kind: 'service',
      name: 'فیزیوتراپی و ماساژ درمانی',
      slug: 'physio-massage',
      icon: 'HeartHandshake',
      color: '#E8A317',
      riskTier: 2,
      audience: 'both',
      requiredDocuments: ['national_card', 'selfie', 'degree'],
      adRules: { forbidPromoTerms: true },
      supportsPackages: true,
      requiresIntakeForm: true,
      isRestricted: false,
      isActive: true,
    },
    {
      id: 8,
      kind: 'service',
      name: 'تناسب اندام و تغذیه',
      slug: 'fitness',
      icon: 'Activity',
      color: '#1F9D6B',
      riskTier: 2,
      audience: 'both',
      requiredDocuments: ['national_card', 'selfie', 'degree'],
      adRules: {},
      supportsPackages: true,
      requiresIntakeForm: true,
      isRestricted: false,
      isActive: true,
    },
    {
      id: 101,
      kind: 'product',
      name: 'سرم و مراقبت تخصصی پوست',
      slug: 'skincare-products',
      icon: 'Droplets',
      color: '#E8457F',
      riskTier: 1,
      audience: 'both',
      requiredDocuments: ['national_card', 'license'],
      adRules: {},
      supportsPackages: false,
      requiresIntakeForm: false,
      isRestricted: false,
      isActive: true,
    },
    {
      id: 102,
      kind: 'product',
      name: 'محصولات درمانی و مکمل مجاز',
      slug: 'medical-cosmetics',
      icon: 'FlaskConical',
      color: '#3B6FF0',
      riskTier: 2,
      audience: 'both',
      requiredDocuments: ['national_card', 'license', 'business_permit'],
      adRules: {},
      supportsPackages: false,
      requiresIntakeForm: false,
      isRestricted: true,
      isActive: true,
    },
  ];

  const users: User[] = [
    {
      id: 'u-customer-f',
      mobile: '09121111111',
      firstName: 'سارا',
      lastName: 'احمدی',
      gender: 'female',
      cityId: 1,
      roles: ['customer'],
      profileVerified: true,
      status: 'active',
      avatarUrl: '/avatars/avatar-f-1.svg',
      pointsBalance: 350,
      createdAt: addDaysIso(-60),
    },
    {
      id: 'u-customer-m',
      mobile: '09122222222',
      firstName: 'امیرحسین',
      lastName: 'رضایی',
      gender: 'male',
      cityId: 1,
      roles: ['customer'],
      profileVerified: true,
      status: 'active',
      avatarUrl: '/avatars/avatar-m-1.svg',
      pointsBalance: 220,
      createdAt: addDaysIso(-45),
    },
    {
      id: 'u-provider-1',
      mobile: '09123333333',
      firstName: 'دکتر مریم',
      lastName: 'کیانی',
      gender: 'female',
      cityId: 1,
      roles: ['provider_owner', 'customer'],
      profileVerified: true,
      status: 'active',
      avatarUrl: '/avatars/avatar-f-2.svg',
      pointsBalance: 180,
      createdAt: addDaysIso(-90),
    },
    {
      id: 'u-seller-1',
      mobile: '09124444444',
      firstName: 'نیما',
      lastName: 'شریفی',
      gender: 'male',
      cityId: 1,
      roles: ['seller', 'customer'],
      profileVerified: true,
      status: 'active',
      avatarUrl: '/avatars/avatar-m-2.svg',
      createdAt: addDaysIso(-50),
    },
    {
      id: 'u-admin-1',
      mobile: '09120000001',
      firstName: 'مدیر',
      lastName: 'پلتفرم',
      gender: 'female',
      cityId: 1,
      roles: ['admin', 'support', 'finance', 'content_editor'],
      profileVerified: true,
      status: 'active',
      avatarUrl: '/avatars/avatar-f-2.svg',
      createdAt: addDaysIso(-120),
    },
    {
      id: 'u-staff-10',
      mobile: '09125555551',
      firstName: 'یاسمن',
      lastName: 'فرهادی',
      gender: 'female',
      cityId: 1,
      roles: ['provider_staff', 'customer'],
      profileVerified: true,
      status: 'active',
      avatarUrl: '/avatars/avatar-f-1.svg',
      pointsBalance: 120,
      createdAt: addDaysIso(-80),
    },
    {
      id: 'u-staff-2',
      mobile: '09125555552',
      firstName: 'نیلوفر',
      lastName: 'صادقی',
      gender: 'female',
      cityId: 1,
      roles: ['provider_staff', 'customer'],
      profileVerified: true,
      status: 'active',
      avatarUrl: '/avatars/avatar-f-2.svg',
      pointsBalance: 120,
      createdAt: addDaysIso(-75),
    },
    {
      id: 'u-staff-3',
      mobile: '09125555553',
      firstName: 'مهسا',
      lastName: 'تهرانی',
      gender: 'female',
      cityId: 1,
      roles: ['provider_staff', 'customer'],
      profileVerified: true,
      status: 'active',
      avatarUrl: '/avatars/avatar-f-2.svg',
      pointsBalance: 120,
      createdAt: addDaysIso(-70),
    },
  ];

  const providers: ProviderProfile[] = [
    {
      id: 'prov-1',
      ownerUserId: 'u-provider-1',
      type: 'clinic',
      displayName: 'کلینیک تخصصی پوست و لیزر آوا',
      slug: 'ava-skin-clinic',
      bio: 'ارائه خدمات تخصصی پوست، لیزر و فیشال کلینیکی تحت نظارت مستقیم پزشک مسئول فنی. تمامی جلسات با سری اختصاصی، دستگاه‌های دارای تأییدیه وزارت بهداشت و در محیطی آرام، استریل و بدون انتظار برگزار می‌شود.',
      avatarUrl: '/src/assets/images/clinic_reception_luxury_1797497275234.jpg',
      coverUrl: '/src/assets/images/clinic_reception_luxury_1797497275234.jpg',
      galleryUrls: [
        '/src/assets/images/clinic_reception_luxury_1797497275234.jpg',
        '/src/assets/images/clinic_laser_suite_1797497275594.jpg',
        '/src/assets/images/portfolio_hydrafacial_glow_1797497276666.jpg',
        '/src/assets/images/hero_beauty_clinic_1797239264627.jpg',
        '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
      ],
      highlights: [
        'اتاق‌های مجزا با استریلیزاسیون اتوکلاو کلاس B و پک یک‌بارمصرف شخصی',
        'نظارت مستقیم پزشک مسئول فنی بر تنظیم دستگاه و پروتکل مراقبتی',
        'تجهیزات لیزر و فیشال دارای مجوز رسمی اداره کل تجهیزات پزشکی',
        'فضای انتظار آرام، پذیرش رأس ساعت و دسترسی آسان در بلوار ناهید شرقی',
      ],
      establishedYear: '۱۳۹۶',
      completedBookings: 1840,
      repeatClientPct: 86,
      responseTimeMin: 12,
      phone: '02188776655',
      yearsExperience: 9,
      medicalCouncilNo: '۱۴۸۹۲۳',
      licenseNo: 'کلینیک مجاز ۶۶۳۱',
      cityId: 1,
      neighborhood: 'جردن · خیابان ناهید شرقی',
      address: 'تهران، بلوار ناهید شرقی، پلاک ۲۴، طبقه ۳',
      location: { lat: 35.774, lng: 51.418 },
      locationPublicFuzzM: 0,
      contactVisibility: 'verified',
      verificationStatus: 'approved',
      isPublic: true,
      maxRiskTier: 3,
      cancelPolicyHours: 6,
      autoConfirm: false,
      cashbackPct: 5,
      ratingAvg: 4.9,
      ratingCount: 142,
      links: [
        { kind: 'whatsapp', value: 'https://wa.me/989123333333', isActive: true },
        { kind: 'bale', value: 'https://ble.ir/ava_clinic', isActive: true },
        { kind: 'instagram', value: 'https://instagram.com/ava.skin.clinic', isActive: true },
        { kind: 'website', value: 'https://avaclinic.example.ir', isActive: true },
      ],
      socialPosts: [
        {
          id: 'sp-1',
          kind: 'post',
          url: 'https://instagram.com/p/ava-hydro',
          thumbUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
          caption: 'پروتکل آبرسانی عمقی پوست حساس در فصل سرد',
        },
        {
          id: 'sp-2',
          kind: 'reel',
          url: 'https://instagram.com/reel/ava-clinic',
          thumbUrl: '/src/assets/images/hero_beauty_clinic_1797239264627.jpg',
          caption: 'معرفی اتاق استریل و دستگاه‌های مجوزدار کلینیک آوا',
        },
      ],
      workingHours: [0, 1, 2, 3, 4, 5].map((w) => ({ weekday: w, startTime: '09:30', endTime: '20:00' })),
      dayOverrides: {
        [dateYmd(2)]: {
          date: dateYmd(2),
          isClosed: false,
          blockedTimes: ['12:30', '14:00'],
          promo: {
            title: 'پیشنهاد فصلی مراقبت پوست',
            discountPct: 15,
            isActive: true,
            note: 'ظرفیت ویژه میان‌هفته کلینیک آوا',
          },
        },
        [dateYmd(4)]: {
          date: dateYmd(4),
          isClosed: false,
          promo: {
            title: 'بسته مراقبتی روشن‌سازی پوست',
            discountPct: 10,
            isActive: true,
          },
        },
        [dateYmd(5)]: {
          date: dateYmd(5),
          isClosed: true,
        },
      },
    },
    {
      id: 'prov-2',
      ownerUserId: 'u-provider-2',
      type: 'salon',
      displayName: 'استودیو زیبایی و استایل نگار',
      slug: 'negar-beauty-studio',
      bio: 'تخصص در کالرینگ، استایلینگ مو، مانیکور روسی و میکاپ مینیمال بانوان در فضایی آرام و نورگیر با تیم مجرب ناخن و مو. امکان اعزام تیم به محل شما در شمال و مرکز تهران.',
      avatarUrl: '/src/assets/images/provider_salon_hair_1797239266619.jpg',
      coverUrl: '/src/assets/images/provider_salon_hair_1797239266619.jpg',
      galleryUrls: [
        '/src/assets/images/provider_salon_hair_1797239266619.jpg',
        '/src/assets/images/portfolio_russian_manicure_1797497277459.jpg',
        '/src/assets/images/splash_salon_suite_1797323465706.jpg',
        '/src/assets/images/clinic_reception_luxury_1797497275234.jpg',
        '/src/assets/images/splash_smart_booking_1797323465355.jpg',
      ],
      highlights: [
        'ضدعفونی کامل ابزارهای ناخن و مو در پک استریل بین هر دو مراجع',
        'استفاده از برندهای اصل و ضدحساسیت ژل‌پولیش و احیای مو',
        '۵ متخصص ناخن فعال برای انتخاب آزادانه یا رزرو سریع هم‌زمان',
        'امکان اعزام تیم حرفه‌ای به منزل در محدوده شمال و مرکز تهران',
      ],
      establishedYear: '۱۳۹۸',
      completedBookings: 1290,
      repeatClientPct: 84,
      responseTimeMin: 9,
      phone: '09125551234',
      yearsExperience: 7,
      licenseNo: 'صنف آرایشگران ۴۴۲۱۰',
      cityId: 1,
      neighborhood: 'سعادت‌آباد · سرو غربی',
      address: 'تهران، سعادت‌آباد، میدان کاج، سرو غربی، پلاک ۱۸',
      location: { lat: 35.781, lng: 51.375 },
      locationPublicFuzzM: 0,
      contactVisibility: 'all',
      verificationStatus: 'approved',
      isPublic: true,
      maxRiskTier: 1,
      cancelPolicyHours: 4,
      autoConfirm: true,
      ratingAvg: 4.8,
      ratingCount: 98,
      links: [
        { kind: 'whatsapp', value: 'https://wa.me/989125551234', isActive: true },
        { kind: 'instagram', value: 'https://instagram.com/negar.hairstudio', isActive: true },
      ],
      socialPosts: [
        {
          id: 'sp-3',
          kind: 'post',
          url: 'https://instagram.com/p/negar-balayage',
          thumbUrl: '/src/assets/images/provider_salon_hair_1797239266619.jpg',
          caption: 'بالیاژ نچرال بدون آسیب با اولاپلکس',
        },
      ],
      workingHours: [0, 1, 2, 3, 4, 5].map((w) => ({ weekday: w, startTime: '10:00', endTime: '19:30' })),
      dayOverrides: {
        [dateYmd(1)]: {
          date: dateYmd(1),
          isClosed: false,
          promo: {
            title: 'تخفیف ویژه روز خلوت سالن نگار',
            discountPct: 20,
            isActive: true,
          },
        },
      },
      serviceArea: {
        providerId: 'prov-2',
        mode: 'radius',
        center: { lat: 35.775, lng: 51.39 },
        radiusM: 12000,
        polygon: [],
        travelFeeRule: { freeKm: 3, perKm: 35000 },
        minOrder: 800000,
        isActive: true,
      },
    },
    {
      id: 'prov-3',
      ownerUserId: 'u-provider-3',
      type: 'salon',
      displayName: 'لانژ پیرایش و گرومینگ آرتین',
      slug: 'artin-grooming-lounge',
      bio: 'اصلاح کلاسیک، فید تخصصی، پاکسازی پوست آقایان و استایل ریش با متریال درجه یک و رزرو بدون انتظار در فضایی مدرن و مرتب.',
      avatarUrl: '/src/assets/images/provider_barber_lounge_1797239266963.jpg',
      coverUrl: '/src/assets/images/provider_barber_lounge_1797239266963.jpg',
      galleryUrls: [
        '/src/assets/images/provider_barber_lounge_1797239266963.jpg',
        '/src/assets/images/splash_salon_suite_1797323465706.jpg',
        '/src/assets/images/product_skincare_set_1797239265529.jpg',
        '/src/assets/images/clinic_reception_luxury_1797497275234.jpg',
      ],
      highlights: [
        'تیغ و پیش‌بند یک‌بارمصرف اختصاصی و استریل حرارتی قیچی‌ها',
        'پذیرش دقیق رأس ساعت بدون شلوغی و معطلی',
        'مشاوره فرم چهره و انتخاب استایل متناسب با جنس مو',
        'پذیرایی نوشیدنی گرم و محیط آرام اختصاصی آقایان',
      ],
      establishedYear: '۱۳۹۹',
      completedBookings: 940,
      repeatClientPct: 88,
      responseTimeMin: 8,
      phone: '09127778899',
      yearsExperience: 6,
      licenseNo: 'اتحادیه پیرایشگران ۱۹۳۲',
      cityId: 1,
      neighborhood: 'شهرک غرب · دادمان',
      address: 'تهران، شهرک غرب، بلوار دادمان، پلاک ۷۱',
      location: { lat: 35.764, lng: 51.366 },
      locationPublicFuzzM: 0,
      contactVisibility: 'all',
      verificationStatus: 'approved',
      isPublic: true,
      maxRiskTier: 1,
      cancelPolicyHours: 3,
      autoConfirm: true,
      ratingAvg: 4.9,
      ratingCount: 76,
      links: [
        { kind: 'bale', value: 'https://ble.ir/artin_barber', isActive: true },
        { kind: 'instagram', value: 'https://instagram.com/artin.lounge', isActive: true },
      ],
      socialPosts: [],
      workingHours: [0, 1, 2, 3, 4, 5].map((w) => ({ weekday: w, startTime: '10:00', endTime: '22:00' })),
      serviceArea: {
        providerId: 'prov-3',
        mode: 'radius',
        center: { lat: 35.764, lng: 51.366 },
        radiusM: 9000,
        polygon: [],
        travelFeeRule: { freeKm: 2, perKm: 40000 },
        minOrder: 600000,
        isActive: true,
      },
    },
    {
      id: 'prov-4',
      ownerUserId: 'u-provider-4',
      type: 'individual',
      displayName: 'پویا رادمهر · فیزیوتراپی و ریکاوری سیار',
      slug: 'pouya-radmehr-physio',
      bio: 'کارشناس ارشد فیزیوتراپی و ماساژ درمانی ورزشی. ارائه خدمات تخصصی در منزل و محل کار برای بانوان و آقایان در محدوده مرکز و شمال تهران با تجهیزات کامل پرتابل.',
      avatarUrl: '/src/assets/images/splash_smart_booking_1797323465355.jpg',
      coverUrl: '/src/assets/images/clinic_laser_suite_1797497275594.jpg',
      galleryUrls: [
        '/src/assets/images/clinic_laser_suite_1797497275594.jpg',
        '/src/assets/images/splash_smart_booking_1797323465355.jpg',
        '/src/assets/images/clinic_reception_luxury_1797497275234.jpg',
      ],
      highlights: [
        'ارزیابی کامل اسکلتی‌عضلانی و تدوین برنامه تمرینی اختصاصی',
        'همراه داشتن دستگاه‌های الکتروتراپی و اولتراسوند استاندارد',
        'کاور یک‌بارمصرف تخت و رعایت کامل پروتکل بهداشتی در منزل',
        'پیگیری وضعیت بهبودی بین جلسات از طریق پشتیبانی مستقیم',
      ],
      establishedYear: '۱۳۹۷',
      completedBookings: 610,
      repeatClientPct: 91,
      responseTimeMin: 15,
      phone: '09128884411',
      yearsExperience: 8,
      licenseNo: 'نظام پزشکی فیزیو ۴۵۲۱۱',
      cityId: 1,
      neighborhood: 'ونک · محدوده سیار شمال و مرکز',
      address: 'محدوده فعالیت سیار (آدرس دقیق پس از تأیید رزرو هماهنگ می‌شود)',
      location: { lat: 35.756, lng: 51.409 },
      locationPublicFuzzM: 450,
      contactVisibility: 'verified',
      verificationStatus: 'approved',
      isPublic: true,
      maxRiskTier: 2,
      cancelPolicyHours: 6,
      autoConfirm: false,
      ratingAvg: 4.95,
      ratingCount: 64,
      links: [{ kind: 'whatsapp', value: 'https://wa.me/989128884411', isActive: true }],
      socialPosts: [],
      workingHours: [0, 1, 2, 3, 4, 5].map((w) => ({ weekday: w, startTime: '08:30', endTime: '21:00' })),
      serviceArea: {
        providerId: 'prov-4',
        mode: 'polygon',
        center: { lat: 35.758, lng: 51.41 },
        radiusM: 14000,
        polygon: [
          { lat: 35.815, lng: 51.35 },
          { lat: 35.815, lng: 51.48 },
          { lat: 35.71, lng: 51.48 },
          { lat: 35.71, lng: 51.35 },
        ],
        travelFeeRule: { freeKm: 4, perKm: 30000 },
        minOrder: 900000,
        isActive: true,
      },
    },
    {
      id: 'prov-5',
      ownerUserId: 'u-provider-5',
      type: 'clinic',
      displayName: 'مرکز تناسب اندام و پوست تندیس',
      slug: 'tandis-wellness-center',
      bio: 'مشاوره تغذیه علمی، پایش ترکیب بدنی با دستگاه اینبادی و خدمات فیشال ملایم با برنامه چندجلسه‌ای شخصی‌سازی‌شده.',
      avatarUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
      coverUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
      galleryUrls: [
        '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
        '/src/assets/images/clinic_reception_luxury_1797497275234.jpg',
        '/src/assets/images/product_skincare_set_1797239265529.jpg',
      ],
      highlights: [
        'آنالیز دقیق ترکیب بدنی و تنظیم رژیم بدون حذف گروه غذایی',
        'پرونده الکترونیکی پایش پیشرفت در هر جلسه مراجع',
        'محیط آرام و مشاوره خصوصی در بلوار قصرالدشت شیراز',
        'استفاده از محصولات مراقبتی ملایم و تأییدشده',
      ],
      establishedYear: '۱۴۰۰',
      completedBookings: 420,
      repeatClientPct: 82,
      responseTimeMin: 18,
      phone: '09173332211',
      yearsExperience: 5,
      licenseNo: 'مجوز تندرستی ۲۲۹۱',
      cityId: 2,
      neighborhood: 'قصرالدشت · شیراز',
      address: 'شیراز، بلوار قصرالدشت، کوچه ۵۴، ساختمان تندیس',
      location: { lat: 29.635, lng: 52.502 },
      locationPublicFuzzM: 0,
      contactVisibility: 'verified',
      verificationStatus: 'approved',
      isPublic: true,
      maxRiskTier: 2,
      cancelPolicyHours: 4,
      autoConfirm: false,
      ratingAvg: 4.7,
      ratingCount: 38,
      links: [{ kind: 'instagram', value: 'https://instagram.com/tandis.shiraz', isActive: true }],
      socialPosts: [],
      workingHours: [0, 1, 2, 3, 4, 5].map((w) => ({ weekday: w, startTime: '09:00', endTime: '19:00' })),
    },
  ];

  const services: ProviderService[] = [
    {
      id: 'srv-1',
      providerId: 'prov-1',
      serviceTypeId: 5,
      title: 'لیزر الکساندرایت فول‌بادی (بانوان)',
      description: 'دارای سری اختصاصی شخصی، کولینگ قوی و نظارت پزشک متخصص.',
      audience: 'women',
      deliveryMode: 'in_place',
      priceMin: 1450000,
      priceMax: 1650000,
      durationMin: 60,
      isActive: true,
    },
    {
      id: 'srv-2',
      providerId: 'prov-1',
      serviceTypeId: 5,
      title: 'لیزر اصلاح خط ریش و گردن (آقایان)',
      description: 'دقت بالا بدون التهاب پوستی با سری مجزا.',
      audience: 'men',
      deliveryMode: 'in_place',
      priceMin: 580000,
      priceMax: 650000,
      durationMin: 30,
      isActive: true,
    },
    {
      id: 'srv-3',
      providerId: 'prov-1',
      serviceTypeId: 1,
      title: 'پاکسازی و هیدروفیشال عمقی پوست',
      description: 'مناسب پوست‌های دهیدراته و مختلط، بدون التهاب.',
      audience: 'both',
      deliveryMode: 'in_place',
      priceMin: 1200000,
      priceMax: 1500000,
      durationMin: 60,
      isActive: true,
    },
    {
      id: 'srv-4',
      providerId: 'prov-1',
      serviceTypeId: 6,
      title: 'مزوتراپی تقویت رویش مو (پزشکی)',
      description: 'تزریق کوکتل‌های دارای مجوز وزارت بهداشت توسط پزشک.',
      audience: 'both',
      deliveryMode: 'in_place',
      priceMin: 1950000,
      priceMax: 2400000,
      durationMin: 45,
      isActive: true,
    },
    {
      id: 'srv-5',
      providerId: 'prov-2',
      serviceTypeId: 2,
      title: 'براشینگ و استایلینگ مجلسی در محل یا سالن',
      description: 'امکان اعزام استایلیست به منزل در محدوده شمال و غرب تهران.',
      audience: 'women',
      deliveryMode: 'both',
      priceMin: 950000,
      priceMax: 1350000,
      durationMin: 60,
      isActive: true,
    },
    {
      id: 'srv-6',
      providerId: 'prov-2',
      serviceTypeId: 4,
      title: 'مانیکور روسی و ژل‌پولیش دست',
      description: 'استریل اتوکلاو ابزار برای هر مراجعه‌کننده.',
      audience: 'women',
      deliveryMode: 'both',
      priceMin: 620000,
      priceMax: 780000,
      durationMin: 60,
      isActive: true,
    },
    {
      id: 'srv-7',
      providerId: 'prov-3',
      serviceTypeId: 3,
      title: 'کوتاهی تخصصی، فید و استایل ریش',
      description: 'مشاوره فرم چهره، شستشو و ماسک زغال صورت.',
      audience: 'men',
      deliveryMode: 'both',
      priceMin: 680000,
      priceMax: 850000,
      durationMin: 45,
      isActive: true,
    },
    {
      id: 'srv-8',
      providerId: 'prov-3',
      serviceTypeId: 1,
      title: 'فیشال کلاسیک آقایان و کنترل چربی پوست',
      description: 'تنظیم منافذ و آبرسانی سبک ویژه آقایان.',
      audience: 'men',
      deliveryMode: 'in_place',
      priceMin: 980000,
      priceMax: 1150000,
      durationMin: 60,
      isActive: true,
    },
    {
      id: 'srv-9',
      providerId: 'prov-4',
      serviceTypeId: 7,
      title: 'فیزیوتراپی تخصصی و ریکاوری عضلانی در محل شما',
      description: 'ارزیابی وضعیت اسکلتی‌عضلانی و درمان دستی در منزل.',
      audience: 'both',
      deliveryMode: 'at_customer',
      priceMin: 1300000,
      priceMax: 1600000,
      durationMin: 60,
      isActive: true,
    },
    {
      id: 'srv-10',
      providerId: 'prov-5',
      serviceTypeId: 8,
      title: 'مشاوره تغذیه و آنالیز ترکیب بدن',
      description: 'طراحی برنامه متعادل همراه با پایش دوره‌ای.',
      audience: 'both',
      deliveryMode: 'in_place',
      priceMin: 750000,
      priceMax: 900000,
      durationMin: 45,
      isActive: true,
    },
  ];

  const packages: TreatmentPackage[] = [
    {
      id: 'pkg-1',
      providerId: 'prov-1',
      serviceId: 'srv-1',
      title: 'پکیج ۶ جلسه لیزر الکساندرایت',
      sessionsCount: 6,
      intervalDays: 30,
      totalPrice: 7800000,
      isActive: true,
    },
    {
      id: 'pkg-2',
      providerId: 'prov-4',
      serviceId: 'srv-9',
      title: 'دوره ۵ جلسه بازتوانی کمر و گردن در منزل',
      sessionsCount: 5,
      intervalDays: 7,
      totalPrice: 5900000,
      isActive: true,
    },
  ];

  const portfolio: PortfolioItem[] = [
    {
      id: 'pf-1',
      providerId: 'prov-1',
      serviceId: 'srv-3',
      staffId: 'stf-2',
      staffName: 'نیلوفر صادقی',
      title: 'پروتکل آبرسانی عمقی و هیدروفیشال پوست حساس',
      caption: 'پاکسازی چندمرحله‌ای منافذ همراه با سرم هیالورونیک و نوردرمانی آرام‌بخش بدون قرمزی و التهاب.',
      categoryLabel: 'فیشال و پوست',
      imageUrl: '/src/assets/images/portfolio_hydrafacial_glow_1797497276666.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'image',
      createdAt: addDaysIso(-3),
    },
    {
      id: 'pf-2',
      providerId: 'prov-1',
      serviceId: 'srv-1',
      staffId: 'stf-10',
      staffName: 'یاسمن فرهادی',
      title: 'تصویر قبل/بعد لیزر (مخفی شده طبق ضوابط نظام پزشکی سطح ۳)',
      categoryLabel: 'لیزر',
      imageUrl: '/src/assets/images/clinic_laser_suite_1797497275594.jpg',
      beforeImageUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
      afterImageUrl: '/src/assets/images/hero_beauty_clinic_1797239264627.jpg',
      clientConsent: true,
      isHiddenByPolicy: true,
      mediaKind: 'image',
      createdAt: addDaysIso(-12),
    },
    {
      id: 'pf-5',
      providerId: 'prov-1',
      serviceId: 'srv-4',
      staffId: 'stf-1',
      staffName: 'دکتر مریم کیانی',
      title: 'اتاق مشاوره تخصصی و انتخاب کوکتل مزوتراپی',
      caption: 'بررسی دقیق تیپ پوست و الگوی ریزش مو پیش از شروع هر جلسه و انتخاب کوکتل دارای برچسب اصالت.',
      categoryLabel: 'مشاوره و مزوتراپی',
      imageUrl: '/src/assets/images/product_serum_luxury_1797239265661.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'image',
      createdAt: addDaysIso(-6),
    },
    {
      id: 'pf-6',
      providerId: 'prov-1',
      serviceId: 'srv-4',
      staffId: 'stf-1',
      staffName: 'دکتر مریم کیانی',
      title: 'سوییت استریل درمان‌های کلینیکی پوست',
      caption: 'آماده‌سازی کامل اتاق با پک استریل اختصاصی و کنترل دما و رطوبت پیش از پذیرش هر مراجع.',
      categoryLabel: 'فضای کلینیک',
      imageUrl: '/src/assets/images/hero_beauty_clinic_1797239264627.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'image',
      createdAt: addDaysIso(-14),
    },
    {
      id: 'pf-7',
      providerId: 'prov-1',
      serviceId: 'srv-1',
      staffId: 'stf-10',
      staffName: 'یاسمن فرهادی',
      title: 'اتاق لیزر الکساندرایت با سری شخصی و کولینگ فعال',
      caption: 'تنظیم دقیق طول موج و انرژی متناسب با رنگ پوست و ضخامت مو زیر نظر پزشک مسئول فنی.',
      categoryLabel: 'لیزر',
      imageUrl: '/src/assets/images/clinic_laser_suite_1797497275594.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'image',
      createdAt: addDaysIso(-4),
    },
    {
      id: 'pf-8',
      providerId: 'prov-1',
      serviceId: 'srv-3',
      staffId: 'stf-2',
      staffName: 'نیلوفر صادقی',
      title: 'ماسک ترمیم‌کننده و روتین پس از پاکسازی',
      caption: 'تکمیل جلسه هیدروفیشال با محصولات فاقد پارابن برای حفظ درخشش و لطافت پوست تا چند هفته.',
      categoryLabel: 'فیشال و پوست',
      imageUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'image',
      createdAt: addDaysIso(-11),
    },
    {
      id: 'pf-9',
      providerId: 'prov-1',
      serviceId: 'srv-1',
      staffId: 'stf-3',
      staffName: 'مهسا تهرانی',
      title: 'آماده‌سازی بهداشتی جلسه لیزر نواحی حساس',
      caption: 'رعایت کامل فواصل شات، کولینگ مداوم و ارائه توصیه‌نامه مراقبت پس از لیزر به هر مراجع.',
      categoryLabel: 'لیزر',
      imageUrl: '/src/assets/images/clinic_reception_luxury_1797497275234.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'image',
      createdAt: addDaysIso(-9),
    },
    {
      id: 'pf-10',
      providerId: 'prov-1',
      serviceId: 'srv-3',
      staffId: 'stf-11',
      staffName: 'شیوا بهرامی',
      title: 'روتین پاکسازی ملایم و آبرسانی فصلی',
      caption: 'مناسب پوست‌های کم‌آب و خسته با استفاده از سرم‌های گیاهی و ماساژ ریلکسی صورت.',
      categoryLabel: 'فیشال و پوست',
      imageUrl: '/src/assets/images/product_skincare_set_1797239265529.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'image',
      createdAt: addDaysIso(-16),
    },
    {
      id: 'pf-3',
      providerId: 'prov-2',
      serviceId: 'srv-5',
      staffId: 'stf-4',
      staffName: 'نگار کریمی',
      title: 'براشینگ حجیم و استایلینگ موج‌دار طبیعی',
      caption: 'اجرای استایل ماندگار بدون آسیب حرارتی با محافظت‌کننده‌های تخصصی مو و درخشش طبیعی.',
      categoryLabel: 'مو و استایل',
      imageUrl: '/src/assets/images/provider_salon_hair_1797239266619.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'image',
      createdAt: addDaysIso(-2),
    },
    {
      id: 'pf-11',
      providerId: 'prov-2',
      serviceId: 'srv-6',
      staffId: 'stf-5',
      staffName: 'سارا موسوی',
      title: 'مانیکور روسی خشک و ژل‌پولیش شیری مینیمال',
      caption: 'زیرسازی تمیز کوتیکول و لمینت نازک و طبیعی با ماندگاری بالای ۳ هفته.',
      categoryLabel: 'ناخن و مانیکور',
      imageUrl: '/src/assets/images/portfolio_russian_manicure_1797497277459.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'image',
      createdAt: addDaysIso(-1),
    },
    {
      id: 'pf-12',
      providerId: 'prov-2',
      serviceId: 'srv-6',
      staffId: 'stf-6',
      staffName: 'الناز رضایی',
      title: 'ژل‌پولیش تقویتی و فرم‌دهی بادامی ظریف',
      caption: 'رنگ‌بندی نود گرم و براقیت شیشه‌ای مناسب استفاده روزمره و مجالس.',
      categoryLabel: 'ناخن و مانیکور',
      imageUrl: '/src/assets/images/portfolio_russian_manicure_1797497277459.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'image',
      createdAt: addDaysIso(-7),
    },
    {
      id: 'pf-13',
      providerId: 'prov-2',
      serviceId: 'srv-6',
      staffId: 'stf-7',
      staffName: 'پریا شریفی',
      title: 'کاور نچرال و مانیکور کمبی در سالن نگار',
      caption: 'طراحی مینیمال با تمرکز بر سلامت صدف ناخن و استفاده از ابزار استریل‌شده.',
      categoryLabel: 'ناخن و مانیکور',
      imageUrl: '/src/assets/images/splash_salon_suite_1797323465706.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'image',
      createdAt: addDaysIso(-10),
    },
    {
      id: 'pf-4',
      providerId: 'prov-3',
      serviceId: 'srv-7',
      staffId: 'stf-12',
      staffName: 'آرتین مرادی',
      title: 'فید کلاسیک و فرم‌دهی دقیق ریش در لانژ آرتین',
      caption: 'هیرکات متناسب با فرم صورت همراه با شستشو و استایلینگ نهایی.',
      categoryLabel: 'پیرایش و فید',
      imageUrl: '/src/assets/images/provider_barber_lounge_1797239266963.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'video',
      durationSec: 28,
      createdAt: addDaysIso(-5),
    },
    {
      id: 'pf-14',
      providerId: 'prov-3',
      serviceId: 'srv-7',
      staffId: 'stf-13',
      staffName: 'کیانوش کریمی',
      title: 'کوتاهی مدرن و استایل کلاسیک روزمره',
      caption: 'ترکیب قیچی و کلیپر برای رشد یکنواخت و حالت‌پذیری راحت مو.',
      categoryLabel: 'پیرایش و فید',
      imageUrl: '/src/assets/images/splash_salon_suite_1797323465706.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'image',
      createdAt: addDaysIso(-13),
    },
    {
      id: 'pf-15',
      providerId: 'prov-4',
      serviceId: 'srv-9',
      title: 'تجهیزات استاندارد فیزیوتراپی و ریکاوری در منزل',
      caption: 'انجام جلسه با دستگاه‌های الکتروتراپی پرتابل و تمرین‌درمانی اصلاحی اختصاصی.',
      categoryLabel: 'فیزیوتراپی',
      imageUrl: '/src/assets/images/clinic_laser_suite_1797497275594.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'image',
      createdAt: addDaysIso(-8),
    },
    {
      id: 'pf-16',
      providerId: 'prov-5',
      serviceId: 'srv-10',
      title: 'فضای مشاوره تغذیه و آنالیز پوست تندیس',
      caption: 'بررسی دقیق شاخص‌های بدنی و طراحی برنامه مراقبتی چندجلسه‌ای.',
      categoryLabel: 'تغذیه و پوست',
      imageUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
      clientConsent: true,
      isHiddenByPolicy: false,
      mediaKind: 'image',
      createdAt: addDaysIso(-6),
    },
  ];

  const today = dateYmd(0);
  const tomorrow = dateYmd(1);
  const yesterday = dateYmd(-2);

  const bookings: Booking[] = [
    {
      id: 'bk-1',
      customerId: 'u-customer-f',
      customerName: 'سارا احمدی',
      customerMobile: '09121111111',
      customerAvatarUrl: '/avatars/avatar-f-1.svg',
      providerId: 'prov-1',
      providerName: 'کلینیک تخصصی پوست و لیزر آوا',
      serviceId: 'srv-3',
      serviceTitle: 'پاکسازی و هیدروفیشال عمقی پوست',
      locationType: 'provider',
      travelFee: 0,
      date: yesterday,
      startTime: '11:00',
      endTime: '12:00',
      startsAt: `${yesterday}T11:00:00+03:30`,
      endsAt: `${yesterday}T12:00:00+03:30`,
      status: 'completed',
      priceSnapshot: 1200000,
      internalNote: 'پوست حساس و مختلط؛ آبرسانی با سرم هیالورونیک انجام شد و رضایت کامل داشت.',
      createdAt: addDaysIso(-5),
    },
    {
      id: 'bk-2',
      customerId: 'u-customer-f',
      customerName: 'سارا احمدی',
      customerMobile: '09121111111',
      customerAvatarUrl: '/avatars/avatar-f-1.svg',
      providerId: 'prov-1',
      providerName: 'کلینیک تخصصی پوست و لیزر آوا',
      serviceId: 'srv-1',
      serviceTitle: 'لیزر الکساندرایت فول‌بادی (بانوان)',
      locationType: 'provider',
      travelFee: 0,
      date: tomorrow,
      startTime: '14:00',
      endTime: '15:00',
      startsAt: `${tomorrow}T14:00:00+03:30`,
      endsAt: `${tomorrow}T15:00:00+03:30`,
      status: 'confirmed',
      priceSnapshot: 1450000,
      intakeCompleted: true,
      createdAt: addDaysIso(-1),
    },
    {
      id: 'bk-pending-demo',
      customerId: 'u-customer-f',
      customerName: 'سارا احمدی',
      customerMobile: '09121111111',
      customerAvatarUrl: '/avatars/avatar-f-1.svg',
      providerId: 'prov-1',
      providerName: 'کلینیک تخصصی پوست و لیزر آوا',
      serviceId: 'srv-3',
      serviceTitle: 'پاکسازی و هیدروفیشال عمقی پوست',
      locationType: 'provider',
      travelFee: 0,
      date: dateYmd(2),
      startTime: '16:00',
      endTime: '17:00',
      startsAt: `${dateYmd(2)}T16:00:00+03:30`,
      endsAt: `${dateYmd(2)}T17:00:00+03:30`,
      status: 'pending',
      priceSnapshot: 1200000,
      note: 'در صورت امکان با خانم نیلوفر صادقی هماهنگ شود.',
      createdAt: addDaysIso(0),
    },
    {
      id: 'bk-3',
      customerId: 'u-customer-m',
      customerName: 'امیرحسین رضایی',
      customerMobile: '09122222222',
      customerAvatarUrl: '/avatars/avatar-m-1.svg',
      providerId: 'prov-3',
      providerName: 'لانژ پیرایش و گرومینگ آرتین',
      serviceId: 'srv-7',
      serviceTitle: 'کوتاهی تخصصی، فید و استایل ریش',
      locationType: 'provider',
      travelFee: 0,
      date: today,
      startTime: '17:00',
      endTime: '17:45',
      startsAt: `${today}T17:00:00+03:30`,
      endsAt: `${today}T17:45:00+03:30`,
      status: 'pending',
      priceSnapshot: 680000,
      createdAt: addDaysIso(0),
    },
  ];

  const reviews: Review[] = [
    {
      id: 'rev-1',
      bookingId: 'bk-1',
      customerId: 'u-customer-f',
      customerName: 'سارا احمدی',
      providerId: 'prov-1',
      staffId: 'stf-2',
      staffName: 'نیلوفر صادقی',
      rating: 5,
      staffRating: 5,
      comment: 'برخورد بسیار حرفه‌ای، محیط کاملاً تمیز و آرامش‌بخش. خانم صادقی قبل از هیدروفیشال تمام مراحل را توضیح دادند و با اینکه پوست حساسی دارم هیچ قرمزی ایجاد نشد.',
      reply: 'سپاسگزاریم سرکار خانم احمدی، خوشحالیم که رضایت کامل داشتید.',
      replyAt: addDaysIso(-1),
      status: 'published',
      createdAt: addDaysIso(-1),
    },
    {
      id: 'rev-2',
      bookingId: 'bk-seed-2',
      customerId: 'u-customer-f',
      customerName: 'مهشید نوری',
      providerId: 'prov-1',
      staffId: 'stf-1',
      staffName: 'دکتر مریم کیانی',
      rating: 5,
      staffRating: 5,
      comment: 'برای مشاوره ریزش مو و مزوتراپی مراجعه کردم. دکتر کیانی با حوصله آزمایش‌ها را بررسی کردند و بدون تجویزهای اضافه، یک برنامه سه‌جلسه‌ای دقیق دادند. حس اعتماد بالایی منتقل می‌کنند.',
      reply: 'ممنون از اعتماد شما خانم نوری. منتظر دیدن نتایج عالی در جلسه بعدی هستیم.',
      replyAt: addDaysIso(-3),
      status: 'published',
      createdAt: addDaysIso(-4),
    },
    {
      id: 'rev-3',
      bookingId: 'bk-seed-3',
      customerId: 'u-customer-f',
      customerName: 'بهاره کاظمی',
      providerId: 'prov-1',
      staffId: 'stf-1',
      staffName: 'دکتر مریم کیانی',
      rating: 5,
      staffRating: 5,
      comment: 'دقیقاً سر ساعت پذیرش شدم، کوکتل مزوتراپی جلوی خودم باز شد و برچسب اصالتش را نشان دادند. واقعاً کلینیک آوا استاندارد بالایی دارد.',
      status: 'published',
      createdAt: addDaysIso(-11),
    },
    {
      id: 'rev-4',
      bookingId: 'bk-seed-4',
      customerId: 'u-customer-f',
      customerName: 'نگین رحیمی',
      providerId: 'prov-1',
      staffId: 'stf-10',
      staffName: 'یاسمن فرهادی',
      rating: 5,
      staffRating: 5,
      comment: 'جلسه چهارم لیزر فول‌بادی با خانم فرهادی بود. دقتشان در کاور کامل نواحی بی‌نظیر است و به لطف کولینگ دستگاه تقریباً دردی حس نکردم.',
      reply: 'سپاس از ثبت تجربه خوبتان خانم رحیمی.',
      replyAt: addDaysIso(-5),
      status: 'published',
      createdAt: addDaysIso(-6),
    },
    {
      id: 'rev-5',
      bookingId: 'bk-seed-5',
      customerId: 'u-customer-f',
      customerName: 'رها شفیعی',
      providerId: 'prov-1',
      staffId: 'stf-10',
      staffName: 'یاسمن فرهادی',
      rating: 4,
      staffRating: 5,
      comment: 'کار خانم فرهادی فوق‌العاده دقیق و باحوصله بود؛ فقط پیدا کردن جای پارک در خیابان ناهید کمی زمان برد که بهتر است ۱۰ دقیقه زودتر برسید.',
      status: 'published',
      createdAt: addDaysIso(-15),
    },
    {
      id: 'rev-6',
      bookingId: 'bk-seed-6',
      customerId: 'u-customer-f',
      customerName: 'پگاه حسینی',
      providerId: 'prov-1',
      staffId: 'stf-2',
      staffName: 'نیلوفر صادقی',
      rating: 5,
      staffRating: 5,
      comment: 'پاکسازی و آبرسانی با خانم صادقی واقعاً حس اسپا داشت. بعد از یک هفته هنوز شفافیت پوستم کاملاً مشخص است و روتین خانگی ساده و کاربردی هم پیشنهاد دادند.',
      status: 'published',
      createdAt: addDaysIso(-9),
    },
    {
      id: 'rev-7',
      bookingId: 'bk-seed-7',
      customerId: 'u-customer-f',
      customerName: 'الهام کریمی',
      providerId: 'prov-1',
      staffId: 'stf-3',
      staffName: 'مهسا تهرانی',
      rating: 5,
      staffRating: 5,
      comment: 'خانم تهرانی بسیار خوش‌برخورد و آرام هستند. استرس جلسه اول لیزرم را کاملاً برطرف کردند و بهداشت اتاق بی‌نقص بود.',
      status: 'published',
      createdAt: addDaysIso(-13),
    },
    {
      id: 'rev-8',
      bookingId: 'bk-seed-8',
      customerId: 'u-customer-f',
      customerName: 'درسا محمدی',
      providerId: 'prov-1',
      staffId: 'stf-11',
      staffName: 'شیوا بهرامی',
      rating: 4,
      staffRating: 4,
      comment: 'پاکسازی ملایم و خوبی انجام شد و محیط خیلی تمیز بود. برخورد پذیرش و ارسال پیامک یادآور روز قبل هم بسیار منظم بود.',
      status: 'published',
      createdAt: addDaysIso(-19),
    },
    {
      id: 'rev-9',
      bookingId: 'bk-seed-9',
      customerId: 'u-customer-f',
      customerName: 'آیلار فرجی',
      providerId: 'prov-2',
      staffId: 'stf-5',
      staffName: 'سارا موسوی',
      rating: 5,
      staffRating: 5,
      comment: 'تمیزترین مانیکور روسی که تا حالا داشتم! الان هفته سوم است و هیچ لب‌پریدگی ندارد. ابزارها داخل پک استریل جلوی چشمم باز شد.',
      reply: 'ممنون از انرژی مثبت شما خانم فرجی، به امید دیدار مجدد در سالن نگار.',
      replyAt: addDaysIso(-2),
      status: 'published',
      createdAt: addDaysIso(-2),
    },
    {
      id: 'rev-10',
      bookingId: 'bk-seed-10',
      customerId: 'u-customer-f',
      customerName: 'محدثه جلالی',
      providerId: 'prov-2',
      staffId: 'stf-4',
      staffName: 'نگار کریمی',
      rating: 5,
      staffRating: 5,
      comment: 'براشینگ و استایلینگ مجلسی را در منزل انجام دادند. دقیقاً سر ساعت رسیدند و تا پایان مراسم موهایم بدون وز و کاملاً خوش‌حالت ماند.',
      status: 'published',
      createdAt: addDaysIso(-5),
    },
    {
      id: 'rev-11',
      bookingId: 'bk-seed-11',
      customerId: 'u-customer-f',
      customerName: 'هستی اکبری',
      providerId: 'prov-2',
      staffId: 'stf-6',
      staffName: 'الناز رضایی',
      rating: 5,
      staffRating: 5,
      comment: 'فرم‌دهی بادامی و رنگ شیری که خانم رضایی اجرا کردند دقیقاً مثل عکسی بود که نشان داده بودم. محیط سالن خیلی دلباز است.',
      status: 'published',
      createdAt: addDaysIso(-8),
    },
    {
      id: 'rev-12',
      bookingId: 'bk-seed-12',
      customerId: 'u-customer-f',
      customerName: 'یاسمین قاسمی',
      providerId: 'prov-2',
      staffId: 'stf-7',
      staffName: 'پریا شریفی',
      rating: 4,
      staffRating: 5,
      comment: 'کاور نچرال خیلی ظریف و طبیعی شد و هیچ سوزشی هنگام کار نداشتم.',
      status: 'published',
      createdAt: addDaysIso(-12),
    },
    {
      id: 'rev-13',
      bookingId: 'bk-seed-13',
      customerId: 'u-customer-m',
      customerName: 'امیرحسین رضایی',
      providerId: 'prov-3',
      staffId: 'stf-12',
      staffName: 'آرتین مرادی',
      rating: 5,
      staffRating: 5,
      comment: 'فید فوق‌العاده تمیز و مشاوره عالی برای فرم ریش. یک دقیقه هم معطل نشدم و بهداشت سالن کاملاً در سطح بالا بود.',
      status: 'published',
      createdAt: addDaysIso(-4),
    },
    {
      id: 'rev-14',
      bookingId: 'bk-seed-14',
      customerId: 'u-customer-m',
      customerName: 'سینا محمدپور',
      providerId: 'prov-3',
      staffId: 'stf-13',
      staffName: 'کیانوش کریمی',
      rating: 5,
      staffRating: 5,
      comment: 'کوتاهی دقیق و باحوصله. تیغ و حوله کاملاً شخصی و تمیز بود.',
      status: 'published',
      createdAt: addDaysIso(-10),
    },
    {
      id: 'rev-15',
      bookingId: 'bk-seed-15',
      customerId: 'u-customer-m',
      customerName: 'فرهاد رستمی',
      providerId: 'prov-4',
      rating: 5,
      comment: 'بعد از آسیب ورزشی کمر ۳ جلسه فیزیوتراپی در منزل داشتم. تجهیزات کامل، پیگیری منظم و آموزش حرکات اصلاحی خیلی به بهبودی کمک کرد.',
      status: 'published',
      createdAt: addDaysIso(-7),
    },
    {
      id: 'rev-16',
      bookingId: 'bk-seed-16',
      customerId: 'u-customer-f',
      customerName: 'شیما توسلی',
      providerId: 'prov-5',
      rating: 5,
      comment: 'مشاوره تغذیه کاملاً علمی و بدون فشار بود و در هر جلسه آنالیز دقیق انجام می‌دهند.',
      status: 'published',
      createdAt: addDaysIso(-6),
    },
  ];

  const sellers: Seller[] = [
    {
      id: 'sel-1',
      ownerUserId: 'u-seller-1',
      shopName: 'گالری مراقبتی روژا بوتانیک',
      slug: 'rozha-botanic',
      bio: 'عرضه سرم‌های گیاهی، مرطوب‌کننده‌های تخصصی و ست‌های روتین پوست دارای مجوز بهداشت.',
      phone: '09124444444',
      contactVisibility: 'all',
      cityId: 1,
      neighborhood: 'تهران · الهیه',
      verificationStatus: 'approved',
      isPublic: true,
    },
  ];

  const products: Product[] = [
    {
      id: 'prd-1',
      sellerId: 'sel-1',
      sellerName: 'گالری مراقبتی روژا بوتانیک',
      serviceTypeId: 101,
      categoryName: 'سرم و مراقبت تخصصی پوست',
      title: 'سرم روشن‌کننده ویتامین C و نیاسینامید ۳۰ میل',
      description: 'فرمولاسیون ملایم برای شفافیت و رطوبت‌رسانی روزانه پوست‌های حساس و مختلط.',
      brand: 'Aura Botanica',
      price: 1850000,
      isAvailable: true,
      status: 'published',
      imageUrl: '/src/assets/images/product_serum_luxury_1797239265661.jpg',
      attributes: { حجم: '۳۰ میلی‌لیتر', 'نوع پوست': 'انواع پوست', 'پروانه بهداشت': 'IRC-88421' },
    },
    {
      id: 'prd-2',
      sellerId: 'sel-1',
      sellerName: 'گالری مراقبتی روژا بوتانیک',
      serviceTypeId: 101,
      categoryName: 'سرم و مراقبت تخصصی پوست',
      title: 'ست دوتایی کلینزر گیاهی و کرم آبرسان عمقی',
      description: 'شوینده بدون سولفات همراه با کرم مرطوب‌کننده سرامیدی برای ترمیم سد دفاعی پوست.',
      brand: 'Aura Botanica',
      price: 2450000,
      isAvailable: true,
      status: 'published',
      imageUrl: '/src/assets/images/product_skincare_set_1797239265529.jpg',
      attributes: { حجم: '۲۰۰ + ۶۰ میل', ساخت: 'استاندارد GMP', 'فاقد پارابن': 'بله' },
    },
    {
      id: 'prd-3',
      sellerId: 'sel-1',
      sellerName: 'گالری مراقبتی روژا بوتانیک',
      serviceTypeId: 102,
      categoryName: 'محصولات درمانی و مکمل مجاز',
      title: 'لوسیون ترمیم‌کننده پس از لیزر پانتنول ۵٪',
      description: 'التیام‌بخش تخصصی پوست پس از جلسات لیزر و لایه‌برداری تحت بررسی اصالت.',
      brand: 'DermaCare',
      price: 920000,
      isAvailable: true,
      status: 'pending_review',
      imageUrl: '/src/assets/images/product_skincare_set_1797239265529.jpg',
      attributes: { حجم: '۱۵۰ میل', وضعیت: 'نیازمند بررسی مدارک مجاز' },
    },
  ];

  const plans: SubscriptionPlan[] = [
    {
      id: 1,
      code: 'provider_1m',
      audience: 'provider',
      name: 'اشتراک ۱ ماهه',
      description: 'مناسب شروع سریع یا تست کامل تمام امکانات آراسته‌پرو برای سالن و کلینیک.',
      badge: 'شروع سریع',
      durationMonths: 1,
      priceTotal: 890000,
      priceMonthly: 890000,
      yearlyDiscountPct: 0,
      isActive: true,
      features: [
        'تقویم آنلاین شمسی و رزرو ۲۴ ساعته',
        'صفحه اختصاصی سالن، متخصصان و نمونه‌کارها',
        'صندوق، حسابداری، انبار و باشگاه وفاداری مشتریان',
        'پیامک خودکار یادآوری نوبت و گزارش‌ها',
      ],
      limits: {
        maxServices: 100,
        maxPortfolio: 200,
        maxStaff: 50,
        maxMonthlyLedgerTx: 9999,
        maxMonthlyStories: 100,
        maxMonthlySms: 5000,
        maxMonthlyVipOffers: 500,
        unlimitedAccess: true,
        featuredPriority: true,
        adDiscountPct: 5,
      },
    },
    {
      id: 2,
      code: 'provider_6m',
      audience: 'provider',
      name: 'اشتراک ۶ ماهه',
      description: 'انتخاب محبوب سالن‌ها و کلینیک‌های فعال با دسترسی کامل، تخفیف نیم‌ساله و اولویت نمایش.',
      badge: 'پرفروش‌ترین',
      durationMonths: 6,
      priceTotal: 4500000,
      priceMonthly: 750000,
      yearlyDiscountPct: 16,
      isActive: true,
      features: [
        'دسترسی کامل و نامحدود به تمام امکانات نرم‌افزار',
        'اولویت نمایش در نتایج جستجوی مشتریان',
        '۱۵٪ تخفیف روی کمپین‌های تبلیغاتی صفحه اول',
        'یادآور خودکار انقضا یک هفته قبل از پایان دوره',
      ],
      limits: {
        maxServices: 200,
        maxPortfolio: 500,
        maxStaff: 100,
        maxMonthlyLedgerTx: 9999,
        maxMonthlyStories: 200,
        maxMonthlySms: 9999,
        maxMonthlyVipOffers: 999,
        unlimitedAccess: true,
        featuredPriority: true,
        adDiscountPct: 15,
      },
    },
    {
      id: 3,
      code: 'seller_1m',
      audience: 'seller',
      name: 'اشتراک ۱ ماهه فروشگاه',
      description: 'دسترسی کامل به ثبت نامحدود محصول، حسابداری، انبارداری و مدیریت مشتریان فروشگاه.',
      badge: 'شروع سریع',
      durationMonths: 1,
      priceTotal: 650000,
      priceMonthly: 650000,
      yearlyDiscountPct: 0,
      isActive: true,
      features: [
        'ثبت نامحدود محصول با استعلام مستقیم مشتریان',
        'حسابداری، دخل‌ و خرج و خروجی اکسل فروشگاه',
        'انبارداری و هشدار کمبود موجودی کالا',
        'باشگاه مشتریان و یادآور خودکار یک هفته قبل از انقضا',
      ],
      limits: {
        maxServices: 200,
        maxPortfolio: 200,
        maxStaff: 20,
        maxProducts: 500,
        maxMonthlyLedgerTx: 9999,
        maxMonthlyInquiryReplies: 9999,
        maxInventoryItems: 1000,
        maxMonthlyStories: 100,
        maxMonthlySms: 9999,
        maxMonthlyVipOffers: 999,
        unlimitedAccess: true,
        featuredPriority: true,
        adDiscountPct: 5,
      },
    },
    {
      id: 4,
      code: 'provider_12m',
      audience: 'provider',
      name: 'اشتراک ۱۲ ماهه (سالانه)',
      description: 'به‌صرفه‌ترین انتخاب برای کلینیک‌ها و برندهای زیبایی همراه با دسترسی کامل و فروشگاه رایگان.',
      badge: 'به‌صرفه‌ترین + فروشگاه رایگان',
      durationMonths: 12,
      priceTotal: 7900000,
      priceMonthly: 658333,
      yearlyDiscountPct: 26,
      isActive: true,
      features: [
        'دسترسی کامل و نامحدود به تمام امکانات نرم‌افزار سالن',
        'استفاده رایگان از تمام امکانات فروشگاه (محصولات، حسابداری و انبار)',
        'بالاترین اولویت نمایش در نتایج و ۲۵٪ تخفیف کمپین‌های تبلیغاتی',
        'پشتیبانی اولویت‌دار و گزارش اختصاصی عملکرد',
      ],
      limits: {
        maxServices: 500,
        maxPortfolio: 1000,
        maxStaff: 200,
        maxMonthlyLedgerTx: 9999,
        maxMonthlyStories: 500,
        maxMonthlySms: 9999,
        maxMonthlyVipOffers: 999,
        includesFreeShop: true,
        unlimitedAccess: true,
        featuredPriority: true,
        adDiscountPct: 25,
      },
    },
    {
      id: 6,
      code: 'seller_6m',
      audience: 'seller',
      name: 'اشتراک ۶ ماهه فروشگاه',
      description: 'محبوب فروشگاه‌های فعال با تخفیف نیم‌ساله، حسابداری و انبار کامل و اولویت نمایش.',
      badge: 'پرفروش‌ترین',
      durationMonths: 6,
      priceTotal: 3300000,
      priceMonthly: 550000,
      yearlyDiscountPct: 15,
      isActive: true,
      features: [
        'دسترسی نامحدود به محصولات، حسابداری و انبارداری',
        'اولویت نمایش محصولات در ویترین فروشگاه',
        '۱۵٪ تخفیف کمپین‌های تبلیغاتی و بنری',
        'یادآور خودکار یک هفته قبل از پایان اشتراک',
      ],
      limits: {
        maxServices: 500,
        maxPortfolio: 500,
        maxStaff: 50,
        maxProducts: 2000,
        maxMonthlyLedgerTx: 9999,
        maxMonthlyInquiryReplies: 9999,
        maxInventoryItems: 5000,
        maxMonthlyStories: 200,
        maxMonthlySms: 9999,
        maxMonthlyVipOffers: 999,
        unlimitedAccess: true,
        featuredPriority: true,
        adDiscountPct: 15,
      },
    },
    {
      id: 7,
      code: 'seller_12m',
      audience: 'seller',
      name: 'اشتراک ۱۲ ماهه فروشگاه (سالانه)',
      description: 'بیشترین صرفه‌جویی برای برندها و فروشگاه‌های تخصصی زیبایی با دسترسی کاملاً نامحدود.',
      badge: 'به‌صرفه‌ترین',
      durationMonths: 12,
      priceTotal: 5900000,
      priceMonthly: 491667,
      yearlyDiscountPct: 24,
      isActive: true,
      features: [
        'دسترسی نامحدود به محصولات، حسابداری، انبار و مشتریان',
        'بالاترین اولویت نمایش در صفحه فروشگاه',
        '۲۵٪ تخفیف دائمی کمپین‌های تبلیغاتی',
        'پشتیبانی اولویت‌دار و گزارش اختصاصی فروش',
      ],
      limits: {
        maxServices: 1000,
        maxPortfolio: 1000,
        maxStaff: 100,
        maxProducts: 5000,
        maxMonthlyLedgerTx: 9999,
        maxMonthlyInquiryReplies: 9999,
        maxInventoryItems: 10000,
        maxMonthlyStories: 500,
        maxMonthlySms: 9999,
        maxMonthlyVipOffers: 999,
        unlimitedAccess: true,
        featuredPriority: true,
        adDiscountPct: 25,
      },
    },
    {
      id: 8,
      code: 'seller_free',
      audience: 'seller',
      name: 'پلن رایگان فروشگاه (سهمیه ماهانه محدود)',
      description: 'تمام محصولات، مشتریان و تاریخچه حسابداری محفوظ می‌ماند؛ سهمیه ماهانه اول هر ماه از صفر شارژ می‌شود.',
      badge: 'محدود · ماهانه',
      durationMonths: 1,
      priceTotal: 0,
      priceMonthly: 0,
      yearlyDiscountPct: 0,
      isActive: true,
      features: [
        'حفظ کامل محصولات، سوابق مالی و فهرست مشتریان',
        'امکان افزودن مشتری و دریافت استعلام خرید همیشگی',
        'تعداد محدود محصول، سند حسابداری و پاسخ استعلام در ماه',
        'ارتقا با پلن‌های ۱، ۶ یا ۱۲ ماهه (یا رایگان با پلن ۱۲ ماهه سالن)',
      ],
      limits: {
        maxServices: 10,
        maxPortfolio: 10,
        maxStaff: 1,
        maxProducts: 10,
        maxMonthlyLedgerTx: 30,
        maxMonthlyInquiryReplies: 20,
        maxInventoryItems: 25,
        maxMonthlyStories: 2,
        maxMonthlySms: 10,
        maxMonthlyVipOffers: 2,
        unlimitedAccess: false,
        featuredPriority: false,
        adDiscountPct: 0,
      },
    },
    {
      id: 5,
      code: 'provider_free',
      audience: 'provider',
      name: 'پلن رایگان (سهمیه ماهانه محدود)',
      description: 'تمام اطلاعات و باشگاه مشتریان محفوظ می‌ماند و مشتریان همیشه می‌توانند نوبت رزرو کنند؛ سهمیه ابزارهای سالن اول هر ماه از صفر شارژ می‌شود.',
      badge: 'محدود · ماهانه',
      durationMonths: 1,
      priceTotal: 0,
      priceMonthly: 0,
      yearlyDiscountPct: 0,
      isActive: true,
      features: [
        'حفظ کامل اطلاعات، باشگاه مشتریان و تاریخچه نوبت‌ها',
        'امکان افزودن مشتری و رزرو آنلاین توسط مشتریان',
        'سهمیه محدود ماهانه برای تراکنش مالی، استوری و پیامک',
        'نمایش با اولویت پایین‌تر نسبت به سالن‌های اشتراک پولی',
      ],
      limits: {
        maxServices: 10,
        maxPortfolio: 12,
        maxStaff: 3,
        maxMonthlyLedgerTx: 40,
        maxMonthlyStories: 6,
        maxMonthlySms: 30,
        maxMonthlyVipOffers: 5,
        unlimitedAccess: false,
        featuredPriority: false,
        adDiscountPct: 0,
      },
    },
  ];

  const subscriptions: Subscription[] = [
    {
      id: 'sub-1',
      subjectType: 'provider',
      subjectId: 'prov-1',
      planId: 2,
      planName: 'اشتراک ۶ ماهه',
      durationMonths: 6,
      status: 'active',
      startsAt: addDaysIso(-14),
      endsAt: addDaysIso(166),
      isPromo: false,
      amountPaid: 4500000,
      activatedAt: addDaysIso(-14),
      lastPaymentRef: 'ARS-SUB-SEED1',
    },
    {
      id: 'sub-2',
      subjectType: 'seller',
      subjectId: 'sel-1',
      planId: 3,
      planName: 'طرح فروشگاه معتبر',
      durationMonths: 1,
      status: 'trial',
      startsAt: addDaysIso(-10),
      endsAt: promoEnd,
      isPromo: true,
    },
  ];

  const placements: AdPlacement[] = [
    { id: 1, code: 'home_hero', name: 'اسلایدر ویژه صفحه اول', pricingModel: 'flat_week', unitPrice: 3500000, slots: 3, isActive: true },
    { id: 2, code: 'home_featured', name: 'کارت‌های برگزیده صفحه اول', pricingModel: 'flat_week', unitPrice: 2200000, slots: 8, isActive: true },
    { id: 3, code: 'story', name: 'استوری‌های بالای صفحه', pricingModel: 'flat_day', unitPrice: 650000, slots: 5, isActive: true },
    { id: 4, code: 'search_sponsored', name: 'نتایج اسپانسری جستجو', pricingModel: 'cpc', unitPrice: 8500, slots: 4, isActive: true },
  ];

  const campaigns: AdCampaign[] = [
    {
      id: 'camp-1',
      advertiserProviderId: 'prov-2',
      advertiserName: 'استودیو زیبایی و استایل نگار',
      placementId: 1,
      placementCode: 'home_hero',
      title: 'استایلینگ مو و مانیکور در سالن یا منزل شما',
      subtitle: 'رزرو آنلاین بدون معطلی در سعادت‌آباد و شمال تهران',
      badge: 'اسپانسر',
      accentHex: '#E8457F',
      imageUrl: '/src/assets/images/provider_salon_hair_1797239266619.jpg',
      ctaUrl: '/p/negar-beauty-studio',
      startsAt: addDaysIso(-7),
      endsAt: addDaysIso(14),
      targeting: { cityIds: [1], audience: 'women' },
      budget: 7000000,
      spent: 3850000,
      status: 'active',
      complianceFlags: [],
      createdAt: addDaysIso(-8),
    },
    {
      id: 'camp-2',
      advertiserProviderId: 'prov-3',
      advertiserName: 'لانژ پیرایش و گرومینگ آرتین',
      placementId: 4,
      placementCode: 'search_sponsored',
      title: 'گرومینگ و فید تخصصی آقایان در شهرک غرب',
      subtitle: 'نوبت‌دهی دقیق بدون انتظار با متریال استاندارد',
      badge: 'اسپانسر',
      accentHex: '#2F5BDC',
      imageUrl: '/src/assets/images/provider_barber_lounge_1797239266963.jpg',
      ctaUrl: '/p/artin-grooming-lounge',
      startsAt: addDaysIso(-5),
      endsAt: addDaysIso(20),
      targeting: { cityIds: [1], audience: 'men' },
      budget: 4000000,
      spent: 1920000,
      status: 'active',
      complianceFlags: [],
      createdAt: addDaysIso(-6),
    },
    {
      id: 'camp-3',
      advertiserProviderId: 'prov-1',
      advertiserName: 'کلینیک تخصصی پوست و لیزر آوا',
      placementId: 2,
      placementCode: 'home_featured',
      title: 'مشاوره و خدمات لیزر تحت نظر پزشک مسئول فنی',
      subtitle: 'کلینیک دارای مجوز رسمی نظام پزشکی در جردن',
      badge: 'تبلیغ کلینیک',
      accentHex: '#1F9D6B',
      imageUrl: '/src/assets/images/hero_beauty_clinic_1797239264627.jpg',
      ctaUrl: '/p/ava-skin-clinic',
      startsAt: addDaysIso(-6),
      endsAt: addDaysIso(15),
      targeting: { cityIds: [1], audience: 'both' },
      budget: 4400000,
      spent: 2200000,
      status: 'active',
      complianceFlags: [],
      createdAt: addDaysIso(-7),
    },
  ];

  const adDailyStats: AdDailyStat[] = [];
  for (let i = -6; i <= 0; i++) {
    const day = dateYmd(i);
    adDailyStats.push(
      {
        campaignId: 'camp-1',
        day,
        impressions: 1200 + (i + 7) * 140,
        clicks: 68 + (i + 7) * 11,
        profileViews: 52 + (i + 7) * 8,
        bookingStarts: 18 + (i + 7) * 3,
        bookings: 7 + (i + 7),
      },
      {
        campaignId: 'camp-3',
        day,
        impressions: 980 + (i + 7) * 110,
        clicks: 49 + (i + 7) * 7,
        profileViews: 39 + (i + 7) * 5,
        bookingStarts: 14 + (i + 7) * 2,
        bookings: 5 + Math.max(0, i + 5),
      }
    );
  }

  const verifications: VerificationRequest[] = [
    {
      id: 'ver-1',
      userId: 'u-provider-1',
      subjectType: 'provider',
      subjectId: 'prov-1',
      subjectName: 'کلینیک تخصصی پوست و لیزر آوا',
      legalType: 'legal',
      riskTierRequested: 3,
      nationalCodeMasked: '۰۰۷***۹۴۲۱',
      medicalCouncilNo: '۱۴۸۹۲۳',
      licenseNoMasked: '۶۶۳۱-تهران',
      documents: [
        {
          id: 'doc-1',
          docType: 'medical_council_card',
          label: 'کارت نظام پزشکی پزشک مسئول فنی',
          avStatus: 'clean',
          signedPreviewNote: 'دسترسی امضاشده ۵ دقیقه‌ای — اسکن ویروس سلامت',
        },
        {
          id: 'doc-2',
          docType: 'business_permit',
          label: 'پروانه بهره‌برداری مرکز',
          avStatus: 'clean',
          signedPreviewNote: 'معتبر تا ۱۴۰۶/۱۲',
        },
      ],
      status: 'approved',
      submittedAt: addDaysIso(-12),
    },
    {
      id: 'ver-2',
      userId: 'u-pending-1',
      subjectType: 'provider',
      subjectId: 'prov-pending-demo',
      subjectName: 'کلینیک پوست و لیزر مهرسا',
      legalType: 'legal',
      riskTierRequested: 3,
      nationalCodeMasked: '۰۰۸***۳۱۱۴',
      medicalCouncilNo: '۱۸۲۲۴۰',
      licenseNoMasked: 'در انتظار انطباق',
      documents: [
        {
          id: 'doc-3',
          docType: 'national_card',
          label: 'تصویر کارت ملی مدیر مسئول',
          avStatus: 'clean',
          signedPreviewNote: 'اسکن خودکار تایید شده',
        },
        {
          id: 'doc-4',
          docType: 'medical_council_card',
          label: 'کارت نظام پزشکی',
          avStatus: 'clean',
          signedPreviewNote: 'نیاز به بررسی شماره نظام با استعلام ادمین',
        },
      ],
      status: 'submitted',
      submittedAt: addDaysIso(-1),
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'ntf-1',
      userId: 'u-customer-f',
      type: 'booking.confirmed',
      channelIdentity: 'ok',
      title: 'نوبت شما تأیید شد',
      body: 'کلینیک تخصصی پوست و لیزر آوا نوبت فردا ساعت ۱۴:۰۰ را تأیید کرد.',
      createdAt: addDaysIso(-1),
    },
    {
      id: 'ntf-2',
      userId: 'u-provider-1',
      type: 'verification.updated',
      channelIdentity: 'ok',
      title: 'احراز هویت سطح ۳ تأیید شد',
      body: 'مدارک نظام پزشکی و پروانه مرکز شما تأیید شد و دوره رایگان ۶ ماهه فعال است.',
      createdAt: addDaysIso(-10),
    },
  ];

  const cmsHome: CmsHomeConfig = {
    version: 3,
    updatedAt: addDaysIso(-2),
    heroHeadline: 'آراستگی دقیق، متناسب با سلیقه و موقعیت شما',
    heroSubheadline: 'کشف و رزرو آنلاین کلینیک‌های معتبر، سالن‌های تخصصی و خدمات در محل با فیلتر هوشمند مخاطب',
    promoBannerText: 'عضویت ارائه‌دهندگان و فروشگاه‌ها در ۶ ماه اول راه‌اندازی بدون هزینه اشتراک',
    promoEndDate: promoEnd,
    blocks: [
      { id: 'b-hero', type: 'HeroBlock', title: 'هدر و انتخاب مخاطب', visible: true, order: 1, props: {} },
      { id: 'b-stories', type: 'StoriesBlock', title: 'استوری‌های منتخب', visible: true, order: 2, props: {} },
      { id: 'b-cats', type: 'CategoryGridBlock', title: 'دسته‌بندی خدمات', visible: true, order: 3, props: {} },
      { id: 'b-featured', type: 'FeaturedProvidersBlock', title: 'برترین مراکز نزدیک شما', visible: true, order: 5, props: { maxItems: 6 } },
      { id: 'b-offers', type: 'OfferCarouselBlock', title: 'خدمات ویژه و معرفی', visible: true, order: 4, props: {} },
      { id: 'b-products', type: 'ProductsRailBlock', title: 'فروشگاه محصولات مراقبتی', visible: true, order: 6, props: {} },
      { id: 'b-club', type: 'ClubRewardsBlock', title: 'تخفیف‌های آراسته‌کلاب', visible: true, order: 7, props: {} },
      { id: 'b-map', type: 'MapNearbyBlock', title: 'جستجو روی نقشه و محدوده', visible: true, order: 8, props: {} },
      { id: 'b-cta', type: 'ProviderCtaBlock', title: 'دعوت از متخصصان و فروشگاه‌ها', visible: true, order: 9, props: {} },
    ],
  };

  const studio: StudioConfig = {
    theme: {
      brandName: 'آراسته',
      tagline: 'رزرو آنلاین کلینیک‌های معتبر و سالن‌های زیبایی',
      logoUrl: '',
      logoDarkUrl: '',
      logoIcon: '',
      logoMode: 'logo_and_text',
      logoHeightPx: 32,
      logoRadiusPx: 8,
      headerBgHex: '',
      headerCtaLabel: '',
      primaryHex: '#22A958',
      accentHex: '#0B63E5',
      radiusPreset: 'rounded',
      defaultDark: false,
      footerText: '© ۱۴۰۵ آراسته — پلتفرم هوشمند رزرو خدمات زیبایی، مراقبت پوست و فروشگاه تخصصی',
    },
    features: {
      enableShop: true,
      enableMobileVisit: true,
      enableClub: true,
      enableStories: true,
      enableMapPreview: true,
      enableProviderRegistration: true,
      enablePromoBanner: false,
      maintenanceMode: false,
      maintenanceMessage: 'در حال انجام به‌روزرسانی برای ارائه خدمات بهتر هستیم. چند دقیقه دیگر کنار شماییم.',
    },
    customTiles: [],
    media: [],
    templates: [],
    plugins: BUILTIN_STUDIO_PLUGINS,
    systemTemplates: {},
    popups: [],
    designSystem: {},
    headerNav: [],
    headerOptions: { useCustomNav: false, sticky: true, showBorder: true, showThemeToggle: false },
    roleManager: { contentEditorAccess: 'full_design' },
    revisions: [],
    formSubmissions: [],
  };

  const customPages: CmsCustomPage[] = [
    {
      id: 'pg-about',
      slug: 'about',
      title: 'درباره آراسته',
      description: 'آشنایی با استانداردهای احراز هویت و مأموریت پلتفرم آراسته',
      published: true,
      showInNav: false,
      showInFooter: true,
      updatedAt: addDaysIso(-1),
      blocks: [
        {
          id: 'ab-banner',
          type: 'CustomBannerBlock',
          title: 'بنر معرفی آراسته',
          visible: true,
          order: 1,
          style: { bgTone: 'emerald', align: 'center', padding: 'spacious', radius: 'soft' },
          props: {
            kicker: 'درباره ما',
            headline: 'تجربه مطمئن زیبایی و مراقبت، فقط در کنار متخصصان احرازشده',
            body: 'آراسته پلی هوشمند میان مراجعه‌کنندگان و کلینیک‌ها، سالن‌ها و متخصصان سیار معتبر در سراسر شهر است.',
            ctaLabel: 'جستجوی مراکز نزدیک',
            ctaAction: 'search',
          },
        },
        {
          id: 'ab-stats',
          type: 'CustomStatsBlock',
          title: 'آمار و استانداردها',
          visible: true,
          order: 2,
          style: { bgTone: 'soft', padding: 'normal', radius: 'rounded' },
          props: { heading: 'چرا مراجعه‌کنندگان به آراسته اعتماد می‌کنند؟' },
          items: [
            { id: 'st-1', title: '۱۰۰٪', body: 'احراز هویت مدارک مراکز و نظام پزشکی' },
            { id: 'st-2', title: '۶ ماه', body: 'اشتراک رایگان راه‌اندازی برای متخصصان' },
            { id: 'st-3', title: '۲۴/۷', body: 'رزرو آنلاین بدون نیاز به تماس تلفنی' },
          ],
        },
        {
          id: 'ab-faq',
          type: 'CustomFaqBlock',
          title: 'سوالات متداول',
          visible: true,
          order: 3,
          style: { bgTone: 'plain', padding: 'normal', radius: 'rounded' },
          props: { heading: 'پرسش‌های پرتکرار کاربران' },
          items: [
            { id: 'fq-1', title: 'چگونه از اعتبار کلینیک‌ها مطمئن شوم؟', body: 'تمام مراکز پیش از انتشار در آراسته مدارک هویتی، پروانه کسب یا شماره نظام پزشکی خود را بارگذاری و توسط تیم ما تأیید می‌کنند.' },
            { id: 'fq-2', title: 'هزینه رزرو نوبت برای مشتری چقدر است؟', body: 'ثبت نوبت آنلاین در آراسته برای مراجعه‌کنندگان کاملاً رایگان است و با هر مراجعه امتیاز آراسته‌کلاب دریافت می‌کنید.' },
          ],
        },
      ],
    },
    {
      id: 'pg-terms',
      slug: 'terms',
      title: 'قوانین و حریم خصوصی',
      description: 'ضوابط استفاده از خدمات، کنسلی نوبت و حفاظت از اطلاعات کاربران',
      published: true,
      showInNav: false,
      showInFooter: true,
      updatedAt: addDaysIso(-2),
      blocks: [
        {
          id: 'tr-faq',
          type: 'CustomFaqBlock',
          title: 'بندهای قوانین',
          visible: true,
          order: 1,
          style: { bgTone: 'plain', padding: 'normal', radius: 'rounded' },
          props: { heading: 'قوانین و ضوابط شفاف آراسته' },
          items: [
            { id: 'tr-1', title: 'حفظ حریم خصوصی و شماره تماس', body: 'شماره تماس و موقعیت مکانی دقیق شما تنها پس از ثبت نوبت یا درخواست خدمات سیار در اختیار متخصص مربوطه قرار می‌گیرد.' },
            { id: 'tr-2', title: 'ضوابط لغو و جابه‌جایی نوبت', body: 'هر مرکز بازه مجاز کنسلی خود را پیش از تأیید نهایی رزرو به صورت شفاف نمایش می‌دهد.' },
            { id: 'tr-3', title: 'قوانین تبلیغات کلینیک‌های سطح ۳', body: 'برای رعایت ضوابط نظام پزشکی، نمایش تصاویر قبل/بعد اغراق‌آمیز و واژه‌های تبلیغاتی ممنوعه برای خدمات پزشکی مسدود است.' },
          ],
        },
      ],
    },
  ];

  const platformTransactions: PlatformTransaction[] = [
    {
      id: 'ptx-fin-1',
      kind: 'income',
      category: 'تبلیغات و جایگاه ویژه',
      title: 'شارژ کمپین اسلایدر ویژه — سالن زیبایی ماه‌رخ',
      amount: 3500000,
      method: 'gateway',
      date: dateYmd(-5),
      note: 'تسویه خودکار درگاه بانکی',
      createdAt: addDaysIso(-5),
    },
    {
      id: 'ptx-fin-2',
      kind: 'income',
      category: 'اشتراک سرویس‌دهنده',
      title: 'فعالسازی طرح حرفه‌ای کلینیک (یک‌ماهه)',
      amount: 890000,
      method: 'gateway',
      date: dateYmd(-3),
      createdAt: addDaysIso(-3),
    },
    {
      id: 'ptx-fin-3',
      kind: 'income',
      category: 'کمیسیون رزرو',
      title: 'کارمزد رزروهای تکمیل‌شده هفته گذشته',
      amount: 640000,
      method: 'gateway',
      date: dateYmd(-1),
      createdAt: addDaysIso(-1),
    },
    {
      id: 'ptx-fin-4',
      kind: 'expense',
      category: 'زیرساخت و پیامک',
      title: 'خرید بسته پیامک کد تأیید (OTP) و سرور ابری',
      amount: 920000,
      method: 'card_transfer',
      date: dateYmd(-2),
      note: 'فاکتور ماهانه سرویس پیامک و میزبانی',
      createdAt: addDaysIso(-2),
    },
  ];

  return {
    cities,
    serviceTypes,
    users,
    providers,
    services,
    packages,
    portfolio,
    bookings,
    reviews,
    sellers,
    products,
    inquiries: [],
    favorites: [{ userId: 'u-customer-f', targetType: 'provider', targetId: 'prov-1' }],
    contactViews: [], providerEngagement: [],
    plans,
    subscriptions,
    placements,
    campaigns,
    adDailyStats,
    verifications,
    notifications,
    pushSubscriptions: [],
    cmsHome,
    customPages,
    studio,
    platformTransactions,
    settings: {
      promoEndDate: promoEnd,
      bookingPendingTtlHours: 12,
      contactViewDailyLimit: 30,
      platformCommissionPct: 5,
      taxPct: 10,
      bannedAdTerms: ['تخفیف', 'رایگان', 'هدیه', 'قرعه‌کشی', 'اقساط', 'تضمینی', 'بهترین', 'برترین', 'اولین'],
      bannedProductTerms: ['داروی لاغری', 'قرص لاغری', 'آمپول چربی‌سوز', 'مکمل غیرمجاز', 'بوتاکس خانگی'],
    },
    auditLogs: [
      {
        id: 'aud-1',
        actorId: 'u-admin-1',
        actorRole: 'admin',
        action: 'verification.approved',
        targetType: 'provider',
        targetId: 'prov-1',
        meta: { riskTier: 3, medicalCouncilNo: '۱۴۸۹۲۳' },
        requestId: 'req-seed-001',
        createdAt: addDaysIso(-12),
      },
    ],
    appLogs: [
      {
        id: 'log-1',
        level: 'info',
        requestId: 'req-boot-001',
        module: 'platform',
        message: 'هسته سرویس آراسته و شاخص‌های مکانی با موفقیت راه‌اندازی شد.',
        latencyMs: 14,
        createdAt: new Date().toISOString(),
      },
    ],
    developerIncidents: [],
    developerFixProposals: [],
    developerScanRuns: [],
    idempotencyKeys: {},
    staff: [
      {
        id: 'stf-1',
        providerId: 'prov-1',
        name: 'دکتر مریم کیانی',
        title: 'پزشک مسئول فنی',
        staffRole: 'service',
        employmentType: 'in_house',
        compensationType: 'fixed_plus_commission',
        baseSalary: 18000000,
        commissionPct: 45,
        serviceIds: ['srv-4'],
        avatarUrl: '/src/assets/images/specialist_doctor_female_1797497278870.jpg',
        bio: 'پزشک مسئول فنی کلینیک آوا با بیش از ۱۱ سال تجربه در ارزیابی علمی پوست، درمان ریزش مو و اجرای پروتکل‌های مزوتراپی. رویکرد من انتخاب کم‌تهاجمی‌ترین و ایمن‌ترین برنامه متناسب با آزمایش‌ها و شرایط واقعی هر مراجع است.',
        yearsExperience: 11,
        ratingAvg: 4.9,
        ratingCount: 114,
        specialties: ['مزوتراپی مو و ابرو', 'مشاوره تخصصی پوست', 'ارزیابی ریزش مو', 'جوانسازی ایمن'],
        certifications: [
          'دکترای پزشکی عمومی · دانشگاه علوم پزشکی تهران',
          'دارای پروانه مسئول فنی کلینیک پوست و لیزر (نظام پزشکی ۱۴۸۹۲۳)',
          'گواهی تکمیلی مزوتراپی و درمان‌های ترمیمی پوست و مو',
        ],
        languages: ['فارسی', 'انگلیسی'],
        completedBookings: 620,
        repeatClientPct: 90,
        responseTimeMin: 15,
        featuredQuote: 'اولویت اول، سلامت بلندمدت پوست و شفافیت کامل در شرح روند و انتظارات واقعی هر درمان است.',
        offDates: [],
        isActive: true,
      },
      {
        id: 'stf-10',
        providerId: 'prov-1',
        name: 'یاسمن فرهادی',
        title: 'سرپرست اپراتورهای لیزر',
        staffRole: 'service',
        employmentType: 'in_house',
        compensationType: 'fixed_plus_commission',
        baseSalary: 12000000,
        commissionPct: 20,
        mobile: '09125555551',
        linkedUserId: 'u-staff-10',
        serviceIds: ['srv-1', 'srv-2'],
        avatarUrl: '/avatars/avatar-f-1.svg',
        bio: 'سرپرست تیم لیزر کلینیک آوا با تمرکز بر تنظیم دقیق انرژی الکساندرایت، پوشش کامل نواحی بدون جاافتادگی و رعایت دقیق پروتکل‌های بهداشتی و خنک‌کنندگی برای حداقل درد.',
        yearsExperience: 6,
        ratingAvg: 4.9,
        ratingCount: 95,
        specialties: ['لیزر الکساندرایت فول‌بادی', 'لیزر پوست‌های سبزه و حساس', 'تنظیم پروتکل جلسات'],
        certifications: [
          'گواهی معتبر اپراتوری لیزرهای پزشکی زیر نظر جهاد دانشگاهی',
          'دوره پیشرفته ایمنی لیزر و مدیریت تیپ‌های پوستی فیتزپاتریک',
        ],
        languages: ['فارسی'],
        completedBookings: 540,
        repeatClientPct: 88,
        responseTimeMin: 10,
        featuredQuote: 'دقت در تنظیم دستگاه و صرف زمان کافی برای هر جلسه، کلید بهترین نتیجه در کمترین تعداد جلسه است.',
        offDates: [],
        isActive: true,
      },
      {
        id: 'stf-2',
        providerId: 'prov-1',
        name: 'نیلوفر صادقی',
        title: 'متخصص فیشال و مراقبت پوست',
        staffRole: 'service',
        employmentType: 'in_house',
        compensationType: 'commission',
        baseSalary: 0,
        commissionPct: 35,
        mobile: '09125555552',
        linkedUserId: 'u-staff-2',
        serviceIds: ['srv-3'],
        avatarUrl: '/src/assets/images/specialist_esthetician_female_1797497278226.jpg',
        bio: 'متخصص مراقبت و بازسازی سد دفاعی پوست با تخصص ویژه در هیدروفیشال عمقی، تخلیه ایمن منافذ و آبرسانی پوست‌های حساس و مستعد قرمزی. در پایان هر جلسه روتین خانگی ساده و قابل اجرا ارائه می‌شود.',
        yearsExperience: 6,
        ratingAvg: 4.9,
        ratingCount: 73,
        specialties: ['هیدروفیشال عمقی', 'مراقبت پوست حساس', 'آبرسانی و روشن‌سازی', 'مشاوره روتین خانگی'],
        certifications: [
          'گواهی بین‌المللی اسکین‌کر و فیشال کلینیکی',
          'دوره تخصصی شناخت ترکیبات فعال و ترمیم سد دفاعی پوست',
        ],
        languages: ['فارسی', 'انگلیسی'],
        completedBookings: 430,
        repeatClientPct: 87,
        responseTimeMin: 11,
        featuredQuote: 'پوست سالم با مراقبت ملایم، مداوم و شناخت دقیق نیاز هر فصل ساخته می‌شود.',
        offDates: [],
        isActive: true,
      },
      {
        id: 'stf-3',
        providerId: 'prov-1',
        name: 'مهسا تهرانی',
        title: 'اپراتور لیزر',
        staffRole: 'service',
        employmentType: 'in_house',
        compensationType: 'fixed',
        baseSalary: 15000000,
        commissionPct: 0,
        mobile: '09125555553',
        linkedUserId: 'u-staff-3',
        serviceIds: ['srv-1', 'srv-2'],
        avatarUrl: '/avatars/avatar-f-2.svg',
        bio: 'اپراتور لیزر الکساندرایت با رویکرد آرام، صبورانه و مناسب مراجعانی که برای اولین بار تجربه لیزر را دارند. تمرکز بر کولینگ مداوم و آرامش کامل در طول جلسه.',
        yearsExperience: 4,
        ratingAvg: 4.7,
        ratingCount: 58,
        specialties: ['لیزر فول‌بادی', 'نواحی حساس', 'همراهی مراجعان بار اول'],
        certifications: ['گواهی رسمی کار با دستگاه‌های لیزر موهای زائد و استاندارد بهداشتی'],
        languages: ['فارسی'],
        completedBookings: 310,
        repeatClientPct: 83,
        responseTimeMin: 12,
        offDates: [dateYmd(3)],
        isActive: true,
      },
      {
        id: 'stf-11',
        providerId: 'prov-1',
        name: 'شیوا بهرامی',
        title: 'اپراتور لیزر و فیشال',
        staffRole: 'service',
        employmentType: 'freelance',
        compensationType: 'commission',
        baseSalary: 0,
        commissionPct: 30,
        serviceIds: ['srv-1', 'srv-3'],
        avatarUrl: '/avatars/avatar-f-1.svg',
        bio: 'انجام لیزر الکساندرایت و پاکسازی آرامش‌بخش پوست با تمرکز بر ریلکسیشن و استفاده از محصولات ملایم مناسب پوست‌های خسته.',
        yearsExperience: 3,
        ratingAvg: 4.6,
        ratingCount: 41,
        specialties: ['پاکسازی ملایم', 'آبرسانی فصلی', 'لیزر الکساندرایت'],
        certifications: ['دوره جامع مراقبت پوست و پاکسازی غیرتهاجمی'],
        languages: ['فارسی'],
        completedBookings: 215,
        repeatClientPct: 80,
        responseTimeMin: 14,
        offDates: [],
        isActive: true,
      },
      {
        id: 'stf-rec-1',
        providerId: 'prov-1',
        name: 'نسترن مرادی',
        title: 'منشی و مسئول پذیرش',
        staffRole: 'support',
        employmentType: 'in_house',
        compensationType: 'fixed',
        baseSalary: 11000000,
        commissionPct: 0,
        serviceIds: [],
        avatarUrl: '/avatars/avatar-f-2.svg',
        bio: 'پاسخ‌گویی تلفنی، هماهنگی نوبت‌ها و پذیرش مراجعین',
        yearsExperience: 3,
        offDates: [],
        isActive: true,
      },
      {
        id: 'stf-4',
        providerId: 'prov-2',
        name: 'نگار کریمی',
        title: 'استایلیست و رنگ مو',
        commissionPct: 50,
        serviceIds: ['srv-5'],
        avatarUrl: '/avatars/avatar-f-1.svg',
        bio: 'بنیان‌گذار استودیو نگار و متخصص براشینگ حرفه‌ای، شینیون مدرن و استایلینگ مجلسی با بیش از ۹ سال سابقه و تمرکز بر حفظ سلامت تار مو.',
        yearsExperience: 9,
        ratingAvg: 4.9,
        ratingCount: 92,
        specialties: ['براشینگ و استایلینگ مجلسی', 'بالیاژ نچرال', 'احیا و محافظت مو'],
        certifications: [
          'مدرک فنی‌وحرفه‌ای درجه یک آرایش و پیرایش و رنگ مو',
          'دوره تخصصی استایلینگ مدرن و بافت‌های مجلسی',
        ],
        languages: ['فارسی', 'انگلیسی'],
        completedBookings: 510,
        repeatClientPct: 89,
        responseTimeMin: 9,
        featuredQuote: 'زیبایی ماندگار یعنی استایلی که هم طبیعی به نظر برسد و هم به سلامت مو آسیب نزند.',
        offDates: [],
        isActive: true,
      },
      {
        id: 'stf-5',
        providerId: 'prov-2',
        name: 'سارا موسوی',
        title: 'ارشد ناخن و مانیکور روسی',
        commissionPct: 40,
        serviceIds: ['srv-6'],
        avatarUrl: '/avatars/avatar-f-2.svg',
        bio: 'متخصص ارشد مانیکور روسی خشک، لمینت و طراحی مینیمال با ۷ سال سابقه و وسواس بالا روی استریل ابزار و سلامت صدف ناخن.',
        yearsExperience: 7,
        ratingAvg: 4.9,
        ratingCount: 86,
        specialties: ['مانیکور روسی خشک', 'لمینت نچرال', 'طراحی مینیمال'],
        certifications: [
          'گواهی مستری مانیکور روسی و زیرسازی بدون آسیب',
          'دوره بهداشت و استریلیزاسیون تخصصی ابزار ناخن',
        ],
        languages: ['فارسی'],
        completedBookings: 470,
        repeatClientPct: 91,
        responseTimeMin: 8,
        featuredQuote: 'ظرافت واقعی در تمیزی زیرسازی و سلامت ناخن پس از ریموو مشخص می‌شود.',
        offDates: [],
        isActive: true,
      },
      {
        id: 'stf-6',
        providerId: 'prov-2',
        name: 'الناز رضایی',
        title: 'متخصص ناخن و ژل‌پولیش',
        commissionPct: 35,
        serviceIds: ['srv-6'],
        avatarUrl: '/avatars/avatar-f-1.svg',
        bio: 'تخصص در ژل‌پولیش تقویتی، فرنچ کلاسیک و فرم‌دهی بادامی با ماندگاری بالا و رنگ‌های نود و طبیعی.',
        yearsExperience: 5,
        ratingAvg: 4.8,
        ratingCount: 64,
        specialties: ['ژل‌پولیش تقویتی', 'فرنچ کلاسیک', 'فرم‌دهی بادامی'],
        certifications: ['مدرک تخصصی کاشت و ژل‌پولیش استاندارد'],
        completedBookings: 340,
        repeatClientPct: 84,
        responseTimeMin: 10,
        offDates: [],
        isActive: true,
      },
      {
        id: 'stf-7',
        providerId: 'prov-2',
        name: 'پریا شریفی',
        title: 'ناخن‌کار و طراح نچرال',
        commissionPct: 32,
        serviceIds: ['srv-6'],
        avatarUrl: '/avatars/avatar-f-2.svg',
        bio: 'اجرای دقیق مانیکور کمبی، کاور نچرال و بیبی‌بومر مناسب علاقه‌مندان به ظاهر ظریف و روزمره.',
        yearsExperience: 4,
        ratingAvg: 4.7,
        ratingCount: 51,
        specialties: ['مانیکور کمبی', 'کاور نچرال', 'بیبی‌بومر'],
        certifications: ['دوره طراحی مینیمال و مراقبت ناخن‌های حساس'],
        completedBookings: 260,
        repeatClientPct: 82,
        responseTimeMin: 12,
        offDates: [],
        isActive: true,
      },
      {
        id: 'stf-8',
        providerId: 'prov-2',
        name: 'غزل احمدی',
        title: 'متخصص ژل‌پولیش و ترمیم',
        commissionPct: 30,
        serviceIds: ['srv-6'],
        avatarUrl: '/avatars/avatar-f-1.svg',
        bio: 'ترمیم ظریف ژل، استحکام‌سازی ناخن شکننده و مراقبت کوتیکول با متریال ضدحساسیت.',
        yearsExperience: 3,
        ratingAvg: 4.6,
        ratingCount: 39,
        specialties: ['ترمیم ژل', 'استحکام‌سازی', 'مراقبت کوتیکول'],
        completedBookings: 190,
        repeatClientPct: 79,
        responseTimeMin: 12,
        offDates: [],
        isActive: true,
      },
      {
        id: 'stf-9',
        providerId: 'prov-2',
        name: 'ترانه نوری',
        title: 'ناخن‌کار حرفه‌ای',
        commissionPct: 28,
        serviceIds: ['srv-6'],
        avatarUrl: '/avatars/avatar-f-2.svg',
        bio: 'مانیکور روسی تمیز و ژل‌پولیش با طیف رنگ‌های فصلی و سرعت و دقت متوازن.',
        yearsExperience: 3,
        ratingAvg: 4.5,
        ratingCount: 28,
        specialties: ['مانیکور روسی', 'ژل‌پولیش فصلی'],
        completedBookings: 145,
        repeatClientPct: 77,
        responseTimeMin: 15,
        offDates: [],
        isActive: true,
      },
      {
        id: 'stf-12',
        providerId: 'prov-3',
        name: 'آرتین مرادی',
        title: 'مستر باربر و طراح استایل',
        commissionPct: 45,
        serviceIds: ['srv-7', 'srv-8'],
        avatarUrl: '/avatars/avatar-m-1.svg',
        bio: 'بنیان‌گذار لانژ آرتین با ۸ سال تجربه در فید تخصصی، هیرکات ژورنالی و فرم‌دهی دقیق ریش متناسب با ساختار چهره.',
        yearsExperience: 8,
        ratingAvg: 4.9,
        ratingCount: 82,
        specialties: ['فید تخصصی', 'هیرکات ژورنالی', 'طراحی ریش', 'فیشال آقایان'],
        certifications: [
          'مدرک درجه یک پیرایش و طراحی استایل مردانه',
          'دوره پیشرفته اسکین‌کر و گرومینگ آقایان',
        ],
        languages: ['فارسی', 'انگلیسی'],
        completedBookings: 520,
        repeatClientPct: 90,
        responseTimeMin: 8,
        featuredQuote: 'یک اصلاح خوب باید دو هفته بعد هم به همان اندازه تمیز و خوش‌فرم بنشیند.',
        offDates: [],
        isActive: true,
      },
      {
        id: 'stf-13',
        providerId: 'prov-3',
        name: 'کیانوش کریمی',
        title: 'باربر ارشد',
        commissionPct: 38,
        serviceIds: ['srv-7'],
        avatarUrl: '/avatars/avatar-m-2.svg',
        bio: 'کوتاهی کلاسیک و مدرن با مشاوره فرم صورت و دقت بالا در خطوط آنکادر.',
        yearsExperience: 6,
        ratingAvg: 4.8,
        ratingCount: 54,
        specialties: ['کوتاهی کلاسیک', 'استایل مدرن', 'آنکادر دقیق'],
        completedBookings: 330,
        repeatClientPct: 86,
        responseTimeMin: 10,
        offDates: [],
        isActive: true,
      },
      {
        id: 'stf-14',
        providerId: 'prov-3',
        name: 'پارسا کاظمی',
        title: 'متخصص فید و گرومینگ',
        commissionPct: 34,
        serviceIds: ['srv-7'],
        avatarUrl: '/avatars/avatar-m-1.svg',
        bio: 'اسکین‌فید، آنکادر تمیز و استایل روزمره با تمرکز بر ظرافت و وقت‌شناسی.',
        yearsExperience: 4,
        ratingAvg: 4.7,
        ratingCount: 37,
        specialties: ['اسکین‌فید', 'آنکادر', 'استایل روزمره'],
        completedBookings: 210,
        repeatClientPct: 81,
        responseTimeMin: 12,
        offDates: [],
        isActive: true,
      },
    ],
    ledger: [
      {
        id: 'ldg-1',
        providerId: 'prov-1',
        kind: 'income',
        category: 'خدمات تخصصی',
        title: 'پاکسازی و هیدروفیشال عمقی (سارا احمدی)',
        amount: 1200000,
        method: 'pos',
        date: dateYmd(0),
        bookingId: 'bk-1',
        staffId: 'stf-2',
        staffName: 'نیلوفر صادقی',
        clientName: 'سارا احمدی',
        createdAt: addDaysIso(0),
      },
      {
        id: 'ldg-2',
        providerId: 'prov-1',
        kind: 'income',
        category: 'خدمات حضوری',
        title: 'لیزر فول‌بادی (مراجعه حضوری - مریم نوری)',
        amount: 1550000,
        method: 'card_transfer',
        date: dateYmd(0),
        staffId: 'stf-3',
        staffName: 'مهسا تهرانی',
        clientName: 'مریم نوری',
        createdAt: addDaysIso(0),
      },
      {
        id: 'ldg-3',
        providerId: 'prov-1',
        kind: 'expense',
        category: 'مواد مصرفی و کلینیک',
        title: 'خرید سرم هیدروفیشال و سری یک‌بارمصرف لیزر',
        amount: 840000,
        method: 'pos',
        date: dateYmd(0),
        createdAt: addDaysIso(0),
      },
      {
        id: 'ldg-seed-4',
        providerId: 'prov-1',
        kind: 'income',
        category: 'رزرو آنلاین آراسته',
        title: 'لیزر الکساندرایت فول‌بادی (سارا احمدی)',
        amount: 1450000,
        method: 'pos',
        date: dateYmd(-1),
        staffId: 'stf-10',
        staffName: 'یاسمن فرهادی',
        clientName: 'سارا احمدی',
        createdAt: addDaysIso(-1),
      },
      {
        id: 'ldg-seed-5',
        providerId: 'prov-1',
        kind: 'income',
        category: 'خدمات حضوری',
        title: 'لیزر الکساندرایت فول‌بادی (مراجعه حضوری - بهار کریمی)',
        amount: 1450000,
        method: 'card_transfer',
        date: dateYmd(-2),
        staffId: 'stf-10',
        staffName: 'یاسمن فرهادی',
        clientName: 'بهار کریمی',
        createdAt: addDaysIso(-2),
      },
      {
        id: 'ldg-seed-6',
        providerId: 'prov-1',
        kind: 'income',
        category: 'خدمات تخصصی',
        title: 'پاکسازی و هیدروفیشال عمقی (الهام حسینی)',
        amount: 1200000,
        method: 'pos',
        date: dateYmd(-2),
        staffId: 'stf-2',
        staffName: 'نیلوفر صادقی',
        clientName: 'الهام حسینی',
        createdAt: addDaysIso(-2),
      },
      {
        id: 'ldg-seed-7',
        providerId: 'prov-1',
        kind: 'expense',
        category: 'مساعده پرسنل',
        title: 'پرداخت مساعده به یاسمن فرهادی',
        amount: 3000000,
        method: 'card_transfer',
        date: dateYmd(-1),
        jmonth: getTehranTodayJalali().jmonth,
        payrollKind: 'advance',
        staffId: 'stf-10',
        staffName: 'یاسمن فرهادی',
        createdAt: addDaysIso(-1),
      },
      {
        id: 'ldg-seed-8',
        providerId: 'prov-1',
        kind: 'expense',
        category: 'اجاره و شارژ ساختمان',
        title: 'اجاره ماهانه واحد کلینیک آوا',
        amount: 18000000,
        method: 'card_transfer',
        date: dateYmd(-3),
        createdAt: addDaysIso(-3),
      },
    ],
    salonClients: [
      {
        id: 'cli-1',
        providerId: 'prov-1',
        name: 'سارا احمدی',
        mobile: '09121111111',
        avatarUrl: '/avatars/avatar-f-1.svg',
        notes: 'پوست مختلط و حساس؛ نتیجه عالی با ژل آبرسان فاقد الکل. نوبت بعدی لیزر ۲۱ روز دیگر.',
        visitsCount: 4,
        totalSpent: 5250000,
        debtAmount: 0,
        loyaltyBalance: 260000,
        noShowCount: 0,
        nextRecallDate: dateYmd(0),
        recallServiceTitle: 'تمدید جلسه هیدروفیشال و آبرسانی',
        lastVisitDate: dateYmd(-28),
      },
      {
        id: 'cli-2',
        providerId: 'prov-1',
        name: 'مریم نوری',
        mobile: '09125544332',
        avatarUrl: '/avatars/avatar-f-2.svg',
        notes: 'تیپ پوستی ۳؛ انرژی الکساندرایت ۱۲ ژول ثبت شد. مانده تسویه نسیه ۵۰۰ هزار تومان.',
        visitsCount: 2,
        totalSpent: 2650000,
        debtAmount: 500000,
        loyaltyBalance: 110000,
        noShowCount: 1,
        nextRecallDate: dateYmd(-2),
        recallServiceTitle: 'شارژ لیزر الکساندرایت',
        lastVisitDate: dateYmd(-32),
      },
    ],
    clientPackages: [
      {
        id: 'cpkg-1',
        providerId: 'prov-1',
        clientId: 'cli-1',
        clientName: 'سارا احمدی',
        clientMobile: '09121111111',
        title: 'پکیج ۶ جلسه‌ای لیزر الکساندرایت فول‌بادی',
        totalSessions: 6,
        usedSessions: 4,
        totalPrice: 7800000,
        paidAmount: 7800000,
        nextDueDate: dateYmd(2),
        lastSessionDate: dateYmd(-28),
        status: 'active',
      },
      {
        id: 'cpkg-2',
        providerId: 'prov-1',
        clientId: 'cli-2',
        clientName: 'مریم نوری',
        clientMobile: '09125544332',
        title: 'دوره ۴ جلسه‌ای فیشال و جوانسازی پوست',
        totalSessions: 4,
        usedSessions: 1,
        totalPrice: 4400000,
        paidAmount: 2200000,
        nextDueDate: dateYmd(-1),
        lastSessionDate: dateYmd(-32),
        status: 'active',
      },
    ],
    inventory: [
      {
        id: 'inv-1',
        providerId: 'prov-1',
        sku: 'SKN-101',
        category: 'پوست و فیشال',
        supplier: 'پخش درماطب',
        name: 'سرم هیالورونیک اسید هیدروفیشال',
        unit: 'ویال',
        stock: 3,
        minThreshold: 4,
        unitCost: 420000,
        expiryDate: dateYmd(140),
        updatedAt: addDaysIso(-1),
      },
      {
        id: 'inv-2',
        providerId: 'prov-1',
        sku: 'LSR-204',
        category: 'لیزر و کلینیک',
        supplier: 'تجهیزات مهرپرتو',
        name: 'سری یک‌بارمصرف هندپیس الکساندرایت',
        unit: 'عدد',
        stock: 28,
        minThreshold: 10,
        unitCost: 85000,
        updatedAt: addDaysIso(-2),
      },
      {
        id: 'inv-3',
        providerId: 'prov-1',
        sku: 'LSR-210',
        category: 'لیزر و کلینیک',
        supplier: 'تجهیزات مهرپرتو',
        name: 'ژل کولینگ و سونوگرافی لیزر (۵ لیتری)',
        unit: 'گالن',
        stock: 2,
        minThreshold: 2,
        unitCost: 390000,
        expiryDate: dateYmd(220),
        updatedAt: addDaysIso(-3),
      },
      {
        id: 'inv-4',
        providerId: 'prov-1',
        sku: 'HYG-008',
        category: 'یک‌بارمصرف و بهداشتی',
        supplier: 'بهداشت‌گستر آریان',
        name: 'پک روتختی و ملحفه استریل بیمار',
        unit: 'بسته',
        stock: 15,
        minThreshold: 8,
        unitCost: 65000,
        updatedAt: addDaysIso(-1),
      },
      {
        id: 'inv-5',
        providerId: 'prov-1',
        sku: 'HYG-014',
        category: 'یک‌بارمصرف و بهداشتی',
        supplier: 'بهداشت‌گستر آریان',
        name: 'دستکش نیتریل بدون پودر (بسته ۱۰۰ عددی)',
        unit: 'جعبه',
        stock: 12,
        minThreshold: 5,
        unitCost: 240000,
        updatedAt: addDaysIso(-1),
      },
      {
        id: 'inv-6',
        providerId: 'prov-1',
        sku: 'SKN-119',
        category: 'پوست و فیشال',
        supplier: 'پخش درماطب',
        name: 'کرم ترمیم‌کننده و ضدالتهاب پس از لیزر',
        unit: 'تیوب',
        stock: 9,
        minThreshold: 4,
        unitCost: 310000,
        expiryDate: dateYmd(190),
        updatedAt: addDaysIso(-2),
      },
    ],
    inventoryMovements: [
      {
        id: 'imv-1',
        providerId: 'prov-1',
        itemId: 'inv-2',
        itemName: 'سری یک‌بارمصرف هندپیس الکساندرایت',
        unit: 'عدد',
        type: 'consume',
        delta: -2,
        stockBefore: 30,
        stockAfter: 28,
        unitCost: 85000,
        totalCost: 170000,
        staffId: 'stf-10',
        staffName: 'یاسمن فرهادی',
        recordedByUserId: 'u-staff-10',
        recordedByName: 'یاسمن فرهادی',
        recordedByRole: 'staff',
        note: 'مصرف شیفت صبح اتاق لیزر ۱',
        date: dateYmd(0),
        createdAt: addDaysIso(0),
      },
      {
        id: 'imv-2',
        providerId: 'prov-1',
        itemId: 'inv-1',
        itemName: 'سرم هیالورونیک اسید هیدروفیشال',
        unit: 'ویال',
        type: 'consume',
        delta: -1,
        stockBefore: 4,
        stockAfter: 3,
        unitCost: 420000,
        totalCost: 420000,
        staffId: 'stf-2',
        staffName: 'نیلوفر صادقی',
        bookingId: 'bk-1',
        recordedByUserId: 'u-staff-2',
        recordedByName: 'نیلوفر صادقی',
        recordedByRole: 'staff',
        note: 'هیدروفیشال عمقی خانم احمدی',
        date: dateYmd(0),
        createdAt: addDaysIso(0),
      },
      {
        id: 'imv-3',
        providerId: 'prov-1',
        itemId: 'inv-4',
        itemName: 'پک روتختی و ملحفه استریل بیمار',
        unit: 'بسته',
        type: 'consume',
        delta: -3,
        stockBefore: 18,
        stockAfter: 15,
        unitCost: 65000,
        totalCost: 195000,
        staffId: 'stf-3',
        staffName: 'مهسا تهرانی',
        recordedByUserId: 'u-provider-1',
        recordedByName: 'دکتر مریم کیانی',
        recordedByRole: 'owner',
        note: 'تحویل به اتاق لیزر ۲',
        date: dateYmd(-1),
        createdAt: addDaysIso(-1),
      },
      {
        id: 'imv-4',
        providerId: 'prov-1',
        itemId: 'inv-1',
        itemName: 'سرم هیالورونیک اسید هیدروفیشال',
        unit: 'ویال',
        type: 'restock',
        delta: 2,
        stockBefore: 2,
        stockAfter: 4,
        unitCost: 420000,
        totalCost: 840000,
        ledgerEntryId: 'ldg-3',
        recordedByUserId: 'u-provider-1',
        recordedByName: 'دکتر مریم کیانی',
        recordedByRole: 'owner',
        note: 'فاکتور خرید از پخش درماطب',
        date: dateYmd(-1),
        createdAt: addDaysIso(-1),
      },
    ],
    payrollAdjustments: [
      {
        id: 'padj-1',
        providerId: 'prov-1',
        staffId: 'stf-10',
        staffName: 'یاسمن فرهادی',
        jmonth: getTehranTodayJalali().jmonth,
        kind: 'bonus',
        title: 'پاداش رضایت بالای مشتریان در هفته گذشته',
        amount: 1500000,
        createdByUserId: 'u-provider-1',
        createdAt: addDaysIso(-1),
      },
    ],
    pointTransactions: [
      {
        id: 'ptx-1',
        userId: 'u-customer-f',
        points: 100,
        kind: 'earn',
        reason: 'هدیه خوش‌آمدگویی آراسته‌کلاب',
        createdAt: addDaysIso(-10),
      },
      {
        id: 'ptx-2',
        userId: 'u-customer-f',
        points: 200,
        kind: 'earn',
        reason: 'تکمیل نوبت هیدروفیشال در کلینیک آوا',
        bookingId: 'bk-1',
        createdAt: addDaysIso(-2),
      },
      {
        id: 'ptx-3',
        userId: 'u-customer-f',
        points: 50,
        kind: 'earn',
        reason: 'ثبت نظر و امتیاز تاییدشده',
        bookingId: 'bk-1',
        createdAt: addDaysIso(-1),
      },
      {
        id: 'ptx-4',
        userId: 'u-customer-m',
        points: 220,
        kind: 'earn',
        reason: 'امتیاز خوش‌آمدگویی و فعالیت در آراسته',
        createdAt: addDaysIso(-7),
      },
    ],
    rewardVouchers: [
      {
        id: 'vch-welcome',
        userId: 'u-customer-f',
        code: 'ARA-CLB150',
        title: '۱۵۰,۰۰۰ تومان اعتبار رزرو آراسته‌کلاب',
        discountAmount: 150000,
        pointsCost: 200,
        status: 'active',
        createdAt: addDaysIso(-2),
      },
    ],
    providerCustomerOffers: [
      {
        id: 'vip-seed-1',
        providerId: 'prov-1',
        providerName: 'کلینیک تخصصی پوست و لیزر آوا',
        providerAvatarUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
        targetScope: 'single',
        customerUserId: 'u-customer-f',
        clientMobile: '09121111111',
        clientName: 'سارا احمدی',
        serviceId: 'srv-3',
        serviceTitle: 'پاکسازی و هیدروفیشال عمقی پوست',
        discountPct: 20,
        code: 'VIP-AVA20',
        message: 'سپاس از همراهی همیشگی شما؛ ۲۰٪ امتیاز وفاداری برای جلسه بعدی هیدروفیشال تقدیم شما.',
        expiresAt: addDaysIso(30),
        status: 'active',
        createdAt: addDaysIso(-1),
      },
    ],
    smsReminders: [],
    giftCards: [
      {
        id: 'gc-seed-1',
        code: 'GIFT-AVA5-K9M2',
        senderName: 'الهام کاظمی',
        providerId: 'prov-1',
        providerName: 'کلینیک تخصصی پوست و لیزر آوا',
        recipientName: 'سارا احمدی',
        recipientMobile: '09121111111',
        occasion: 'birthday',
        message: 'سارا جان پیشاپیش تولدت مبارک! امیدوارم یک جلسه آرامش و مراقبت پوست عالی داشته باشی.',
        theme: 'obsidian_gold',
        initialAmount: 500000,
        remainingAmount: 500000,
        status: 'active',
        expiresAt: addDaysIso(180),
        paymentMode: 'sandbox_demo',
        redemptions: [],
        createdAt: addDaysIso(-2),
      },
    ],
    aftercareCards: [
      {
        id: 'ac-seed-1',
        providerId: 'prov-1',
        providerName: 'کلینیک تخصصی پوست و لیزر آوا',
        providerAvatarUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
        bookingId: 'bk-d28ddf87',
        customerUserId: 'u-customer-f',
        customerName: 'سارا احمدی',
        customerMobile: '09121111111',
        serviceId: 'srv-3',
        serviceTitle: 'پاکسازی و هیدروفیشال عمقی پوست',
        staffId: 'stf-2',
        staffName: 'نیلوفر صادقی',
        title: 'مراقبت‌های بعد از هیدروفیشال عمقی پوست',
        durationLabel: 'تا ۷۲ ساعت آینده',
        dos: [
          'استفاده منظم از ضدآفتاب فاقد چربی با SPF 50 و تمدید هر ۳ ساعت',
          'نوشیدن آب کافی و استفاده از سرم هیالورونیک روی پوست مرطوب',
          'تعویض روبالشی با روبالشی نخی تمیز در شب اول',
        ],
        donts: [
          'عدم آرایش سنگین تا ۲۴ ساعت پس از فیشال',
          'پرهیز از لایه‌بردار، رتینول و اسکراب تا ۴ روز',
          'عدم رفتن به سونا، استخر و حمام خیلی داغ تا ۴۸ ساعت',
        ],
        checkedDoIndices: [0],
        beautyFormula: 'پوست مختلط دهیدراته · ماسک آلژینات تسکین‌دهنده + سرم هیالورونیک و نیاسینامید ۵٪',
        productsRecommended: 'آبرسان سبک فاقد عطر، شوینده فومی ملایم',
        nextVisitDays: 28,
        nextVisitDate: dateYmd(24),
        extraNote: 'پوست شما به آبرسانی خیلی خوب پاسخ داد؛ برای حفظ شفافیت، جلسه بعدی حدود ۴ هفته دیگر توصیه می‌شود.',
        createdAt: addDaysIso(-3),
        updatedAt: addDaysIso(-3),
      },
      {
        id: 'ac-seed-2',
        providerId: 'prov-1',
        providerName: 'کلینیک تخصصی پوست و لیزر آوا',
        providerAvatarUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
        customerUserId: 'u-customer-f',
        customerName: 'سارا احمدی',
        customerMobile: '09121111111',
        serviceId: 'srv-1',
        serviceTitle: 'لیزر الکساندرایت فول‌بادی (بانوان)',
        staffId: 'stf-10',
        staffName: 'یاسمن فرهادی',
        title: 'مراقبت‌های بعد از جلسه لیزر الکساندرایت',
        durationLabel: 'تا ۷ روز آینده',
        dos: [
          'استفاده از ژل آلوئه‌ورا یا ترمیم‌کننده زینک در ۲۴ ساعت اول',
          'پوشیدن لباس نخی و آزاد برای جلوگیری از اصطکاک',
          'شیو آرام ۲۴ ساعت قبل از جلسه آینده',
        ],
        donts: [
          'عدم دوش آب داغ و پرهیز از لیف کشیدن تا ۴۸ ساعت',
          'عدم استفاده از بند، موم یا اپیلیدی بین جلسات',
          'پرهیز از آفتاب مستقیم و سولاریوم تا ۲ هفته',
        ],
        checkedDoIndices: [0, 1, 2],
        beautyFormula: 'الکساندرایت · انرژی ۱۴ ژول · پالس ۳ میلی‌ثانیه · کولینگ متوسط (جلسه ۴)',
        nextVisitDays: 35,
        nextVisitDate: dateYmd(5),
        createdAt: addDaysIso(-30),
        updatedAt: addDaysIso(-30),
      },
    ],
    waitlistEntries: [
      {
        id: 'wl-seed-1',
        providerId: 'prov-1',
        providerName: 'کلینیک تخصصی پوست و لیزر آوا',
        providerSlug: 'ava-skin-clinic',
        providerAvatarUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
        serviceId: 'srv-3',
        serviceTitle: 'پاکسازی و هیدروفیشال عمقی پوست',
        staffId: 'stf-2',
        staffName: 'نیلوفر صادقی',
        customerUserId: 'u-customer-f',
        customerName: 'سارا احمدی',
        customerMobile: '09121111111',
        preferredDate: dateYmd(2),
        timeWindow: 'evening',
        note: 'اگر ساعت ۱۷ یا ۱۸ آزاد شد لطفاً اطلاع دهید.',
        loyaltyTier: 'silver',
        loyaltyTierLabel: 'نقره‌ای',
        loyaltyPoints: 530,
        completedVisitsAtProvider: 4,
        priorityScore: 310,
        status: 'waiting',
        createdAt: addDaysIso(-1),
      },
      {
        id: 'wl-seed-2',
        providerId: 'prov-1',
        providerName: 'کلینیک تخصصی پوست و لیزر آوا',
        providerSlug: 'ava-skin-clinic',
        providerAvatarUrl: '/src/assets/images/provider_skincare_facial_1797239265278.jpg',
        serviceId: 'srv-4',
        serviceTitle: 'مزوتراپی تقویت رویش مو (پزشکی)',
        staffId: 'stf-1',
        staffName: 'دکتر مریم کیانی',
        customerUserId: 'u-customer-m',
        customerName: 'امیرحسین رضایی',
        customerMobile: '09122222222',
        preferredDate: dateYmd(2),
        timeWindow: 'any',
        loyaltyTier: 'bronze',
        loyaltyTierLabel: 'برنزی',
        loyaltyPoints: 270,
        completedVisitsAtProvider: 1,
        priorityScore: 130,
        status: 'waiting',
        createdAt: addDaysIso(-2),
      },
    ],
    birthdayAlertLogs: [],
    systemClock: {
      lastTrustedUtcMs: Date.now(),
      currentCycleMonthKey: ymdToJmonth(getTehranTodayYmd()),
      cycleUpdatedAt: new Date().toISOString(),
    },
    providerMonthlyQuotas: {},
    sellerLedger: [
      {
        id: 'sldg-1',
        sellerId: 'sel-1',
        kind: 'income',
        category: 'فروش محصول',
        title: 'فروش ۲ عدد سرم ویتامین C و ضدآفتاب',
        amount: 2450000,
        method: 'card_transfer',
        date: dateYmd(-1),
        jmonth: ymdToJmonth(dateYmd(-1)),
        recordedCycleKey: ymdToJmonth(getTehranTodayYmd()),
        customerName: 'سارا احمدی',
        createdAt: addDaysIso(-1),
      },
      {
        id: 'sldg-2',
        sellerId: 'sel-1',
        kind: 'expense',
        category: 'تأمین کالا و بسته‌بندی',
        title: 'خرید جعبه ارسال و پک محافظ بطری',
        amount: 380000,
        method: 'pos',
        date: dateYmd(-2),
        jmonth: ymdToJmonth(dateYmd(-2)),
        recordedCycleKey: ymdToJmonth(getTehranTodayYmd()),
        createdAt: addDaysIso(-2),
      },
    ],
    sellerInventory: [
      {
        id: 'sinv-1',
        sellerId: 'sel-1',
        name: 'سرم هیالورونیک اسید ۳۰ میل',
        sku: 'DRS-HA-30',
        category: 'مراقبت پوست',
        supplier: 'پخش رسمی درماسل',
        unit: 'عدد',
        stock: 18,
        minThreshold: 6,
        unitCost: 620000,
        updatedAt: addDaysIso(-1),
      },
      {
        id: 'sinv-2',
        sellerId: 'sel-1',
        name: 'کرم ترمیم‌کننده پس از لیزر ۱۵۰ میل',
        sku: 'DRC-REP-150',
        category: 'ترمیم‌کننده',
        supplier: 'لابراتوار درماکر',
        unit: 'عدد',
        stock: 4,
        minThreshold: 5,
        unitCost: 590000,
        note: 'موجودی نزدیک به نقطه سفارش است',
        updatedAt: addDaysIso(-1),
      },
    ],
    sellerCustomers: [
      {
        id: 'scli-1',
        sellerId: 'sel-1',
        name: 'سارا احمدی',
        mobile: '09121111111',
        notes: 'مشتری ثابت محصولات آبرسان پوست حساس',
        totalSpent: 2450000,
        ordersCount: 2,
        lastOrderDate: dateYmd(-1),
        createdAt: addDaysIso(-20),
      },
      {
        id: 'scli-2',
        sellerId: 'sel-1',
        name: 'مهسا تهرانی',
        mobile: '09125555553',
        notes: 'خرید عمده برای مصرف کابین سالن',
        totalSpent: 4800000,
        ordersCount: 3,
        lastOrderDate: dateYmd(-5),
        createdAt: addDaysIso(-35),
      },
    ],
    sellerMonthlyQuotas: {},
    userSecurity: {},
    payments: [],
  };
}

/**
 * Production bootstrap: catalog, plans, ad placements, CMS, studio and settings ONLY.
 * No demo users/providers/bookings/money/admin accounts are ever created.
 */
function createProductionSeed(): DatabaseState {
  const demo = createSeedState();
  const empty: Partial<DatabaseState> = {
    users: [], providers: [], services: [], packages: [], portfolio: [], bookings: [], reviews: [],
    sellers: [], products: [], inquiries: [], favorites: [], contactViews: [], providerEngagement: [], subscriptions: [],
    campaigns: [], adDailyStats: [], verifications: [], notifications: [], pushSubscriptions: [], platformTransactions: [],
    auditLogs: [], appLogs: [], developerIncidents: [], developerFixProposals: [], developerScanRuns: [], idempotencyKeys: {}, staff: [], ledger: [], salonClients: [],
    clientPackages: [], inventory: [], inventoryMovements: [], payrollAdjustments: [],
    pointTransactions: [], rewardVouchers: [], providerCustomerOffers: [], smsReminders: [],
    giftCards: [], aftercareCards: [], waitlistEntries: [], birthdayAlertLogs: [],
    providerMonthlyQuotas: {}, sellerLedger: [], sellerInventory: [], sellerCustomers: [],
    sellerMonthlyQuotas: {}, userSecurity: {}, payments: [],
  };
  const base = { ...demo, ...empty } as DatabaseState;
  if (config.bootstrapAdminMobile) {
    base.users = [
      {
        id: `u-${crypto.randomUUID().slice(0, 8)}`,
        mobile: config.bootstrapAdminMobile,
        firstName: 'مدیر',
        lastName: 'سامانه',
        gender: 'female',
        cityId: 1,
        roles: ['admin', 'customer'],
        profileVerified: true,
        status: 'active',
        avatarUrl: getDefaultAvatarUrl('female'),
        pointsBalance: 0,
        createdAt: new Date().toISOString(),
      },
    ];
  }
  return base;
}

class ArastehStore {
  private state: DatabaseState;

  constructor() {
    this.state = this.loadOrSeed();
  }

  private loadOrSeed(): DatabaseState {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && Array.isArray(parsed.providers) && Array.isArray(parsed.serviceTypes)) {
          if (!config.seedDemoData) {
            // Real data: only fill structurally-missing collections. NEVER re-inject demo users/admins.
            const base = createProductionSeed();
            const target = parsed as unknown as Record<string, unknown>;
            for (const [k, v] of Object.entries(base as unknown as Record<string, unknown>)) {
              if (target[k] === undefined) target[k] = v;
            }
            parsed.settings = { ...base.settings, ...(parsed.settings || {}) };
            parsed.studio = { ...base.studio, ...(parsed.studio || {}) } as DatabaseState['studio'];
            if (config.bootstrapAdminMobile && !parsed.users.some((u) => u.mobile === config.bootstrapAdminMobile)) {
              parsed.users.push(...base.users);
            }
            return parsed;
          }
          const fallbackSeed = createSeedState();
          if (!parsed.userSecurity || typeof parsed.userSecurity !== 'object') parsed.userSecurity = {};
          if (!Array.isArray(parsed.payments)) parsed.payments = [];
          if (!Array.isArray(parsed.providerEngagement)) parsed.providerEngagement = fallbackSeed.providerEngagement;
          if (!Array.isArray(parsed.pushSubscriptions)) parsed.pushSubscriptions = [];
          if (!Array.isArray(parsed.developerIncidents)) parsed.developerIncidents = [];
          if (!Array.isArray(parsed.developerFixProposals)) parsed.developerFixProposals = [];
          if (!Array.isArray(parsed.developerScanRuns)) parsed.developerScanRuns = [];
          if (!Array.isArray(parsed.staff)) parsed.staff = fallbackSeed.staff;
          if (!Array.isArray(parsed.ledger)) parsed.ledger = fallbackSeed.ledger;
          if (!Array.isArray(parsed.salonClients)) parsed.salonClients = fallbackSeed.salonClients;
          if (!Array.isArray(parsed.clientPackages)) parsed.clientPackages = fallbackSeed.clientPackages;
          if (!Array.isArray(parsed.inventory)) parsed.inventory = fallbackSeed.inventory;
          const hadInventoryMovements = Array.isArray(parsed.inventoryMovements);
          if (!hadInventoryMovements) {
            parsed.inventoryMovements = fallbackSeed.inventoryMovements;
          }
          if (!Array.isArray(parsed.payrollAdjustments)) {
            parsed.payrollAdjustments = fallbackSeed.payrollAdjustments;
          }
          parsed.inventory = parsed.inventory.map((item) => {
            const seededInv = fallbackSeed.inventory.find((si) => si.id === item.id);
            return {
              sku: seededInv?.sku,
              category: seededInv?.category || 'سایر',
              supplier: seededInv?.supplier,
              expiryDate: seededInv?.expiryDate,
              ...item,
            };
          });
          if (!hadInventoryMovements) {
            for (const seededInv of fallbackSeed.inventory) {
              if (!parsed.inventory.some((i) => i.id === seededInv.id)) {
                parsed.inventory.push({ ...seededInv });
              }
            }
            for (const seededLdg of fallbackSeed.ledger) {
              if (seededLdg.id.startsWith('ldg-seed-') && !parsed.ledger.some((l) => l.id === seededLdg.id)) {
                parsed.ledger.unshift({ ...seededLdg });
              }
            }
          }
          if (!Array.isArray(parsed.pointTransactions)) parsed.pointTransactions = fallbackSeed.pointTransactions;
          if (!Array.isArray(parsed.rewardVouchers)) parsed.rewardVouchers = fallbackSeed.rewardVouchers;
          if (!Array.isArray(parsed.providerCustomerOffers)) {
            parsed.providerCustomerOffers = fallbackSeed.providerCustomerOffers;
          }
          if (!Array.isArray(parsed.smsReminders)) {
            parsed.smsReminders = [];
          }
          if (!Array.isArray(parsed.giftCards)) {
            parsed.giftCards = fallbackSeed.giftCards;
          }
          if (!Array.isArray(parsed.aftercareCards)) {
            parsed.aftercareCards = fallbackSeed.aftercareCards;
          }
          if (!Array.isArray(parsed.waitlistEntries)) {
            parsed.waitlistEntries = fallbackSeed.waitlistEntries;
          }
          if (!Array.isArray(parsed.birthdayAlertLogs)) {
            parsed.birthdayAlertLogs = [];
          }
          if (!Array.isArray(parsed.customPages)) {
            parsed.customPages = fallbackSeed.customPages;
          }
          if (!Array.isArray(parsed.platformTransactions)) {
            parsed.platformTransactions = fallbackSeed.platformTransactions;
          }
          // One-time migration: upgrade legacy 2-plan provider seed into the 3-tier duration plans (1, 6, 12 months)
          if (Array.isArray(parsed.plans)) {
            const hasNewProviderTiers = parsed.plans.some(
              (p) => p.code === 'provider_1m' || p.code === 'provider_6m' || p.code === 'provider_12m'
            );
            const hasLegacySeed = parsed.plans.some((p) => p.code === 'starter_promo' || p.code === 'pro_clinic');
            if (!hasNewProviderTiers && hasLegacySeed) {
              const sellerPlans = parsed.plans.filter((p) => p.audience === 'seller');
              const seededProviderPlans = fallbackSeed.plans.filter((p) => p.audience === 'provider');
              parsed.plans = [...seededProviderPlans, ...sellerPlans].sort((a, b) => a.id - b.id);
              if (Array.isArray(parsed.subscriptions)) {
                for (const sub of parsed.subscriptions) {
                  if (sub.subjectType === 'provider' && (sub.planId === 1 || sub.planId === 2)) {
                    const targetPlan = parsed.plans.find((p) => p.code === (sub.planId === 1 ? 'provider_1m' : 'provider_6m'));
                    if (targetPlan) {
                      sub.planId = targetPlan.id;
                      sub.planName = targetPlan.name;
                      sub.durationMonths = targetPlan.durationMonths || 1;
                    }
                  }
                }
              }
            }
            // Ensure Free Tier monthly-quota plan exists and paid provider plans unlock full access
            const hasFreePlan = parsed.plans.some((p) => p.code === 'provider_free');
            const seedFreePlan = fallbackSeed.plans.find((p) => p.code === 'provider_free');
            if (!hasFreePlan && seedFreePlan) {
              parsed.plans.push({ ...seedFreePlan, limits: { ...seedFreePlan.limits } });
            } else if (seedFreePlan) {
              const existingFree = parsed.plans.find((p) => p.code === 'provider_free');
              if (
                existingFree &&
                existingFree.limits.maxServices === 6 &&
                existingFree.limits.maxPortfolio === 6 &&
                existingFree.limits.maxStaff === 2 &&
                existingFree.limits.maxMonthlyLedgerTx === 15 &&
                existingFree.limits.maxMonthlyStories === 2 &&
                existingFree.limits.maxMonthlySms === 10 &&
                existingFree.limits.maxMonthlyVipOffers === 2
              ) {
                existingFree.limits = { ...seedFreePlan.limits };
              }
            }
            for (const p of parsed.plans) {
              if (p.audience === 'provider' && (p.code === 'provider_1m' || p.code === 'provider_6m' || p.code === 'provider_12m')) {
                p.limits = {
                  ...p.limits,
                  maxStaff: p.limits.maxStaff ?? 100,
                  maxMonthlyLedgerTx: p.limits.maxMonthlyLedgerTx ?? 9999,
                  maxMonthlyStories: p.limits.maxMonthlyStories ?? 200,
                  maxMonthlySms: p.limits.maxMonthlySms ?? 9999,
                  maxMonthlyVipOffers: p.limits.maxMonthlyVipOffers ?? 999,
                  includesFreeShop: p.code === 'provider_12m' ? true : Boolean(p.limits.includesFreeShop),
                  unlimitedAccess: true,
                  featuredPriority: true,
                };
              }
            }
            // Migrate legacy seller_pro to 1m/6m/12m + free seller plans
            const hasSellerSuite =
              parsed.plans.some((p) => p.code === 'seller_1m') &&
              parsed.plans.some((p) => p.code === 'seller_6m') &&
              parsed.plans.some((p) => p.code === 'seller_12m') &&
              parsed.plans.some((p) => p.code === 'seller_free');
            if (!hasSellerSuite) {
              const seedSellerPlans = fallbackSeed.plans.filter((p) => p.audience === 'seller');
              const existingByCode = new Map(parsed.plans.filter((p) => p.audience === 'seller').map((p) => [p.code, p]));
              const mergedSellerPlans = seedSellerPlans.map((sp) => {
                const existing = existingByCode.get(sp.code);
                return existing ? { ...sp, ...existing, limits: { ...sp.limits, ...existing.limits } } : { ...sp, limits: { ...sp.limits } };
              });
              const nonSellerPlans = parsed.plans.filter((p) => p.audience !== 'seller');
              parsed.plans = [...nonSellerPlans, ...mergedSellerPlans].sort((a, b) => a.id - b.id);
              if (Array.isArray(parsed.subscriptions)) {
                for (const sub of parsed.subscriptions) {
                  if (sub.subjectType === 'seller' && sub.planId === 3) {
                    sub.planName = 'اشتراک ۱ ماهه فروشگاه';
                    sub.durationMonths = 1;
                  }
                }
              }
            }
            // Ensure provider_12m advertises free shop bundle in features list
            const p12 = parsed.plans.find((p) => p.code === 'provider_12m');
            if (p12) {
              p12.limits.includesFreeShop = true;
              if (Array.isArray(p12.features) && !p12.features.some((f) => f.includes('فروشگاه'))) {
                p12.features.splice(1, 0, 'استفاده رایگان از تمام امکانات فروشگاه (محصولات، حسابداری و انبار)');
              }
            }
          }
          parsed.studio = {
            theme: { ...fallbackSeed.studio.theme, ...(parsed.studio?.theme || {}) },
            features: { ...fallbackSeed.studio.features, ...(parsed.studio?.features || {}) },
            customTiles: Array.isArray(parsed.studio?.customTiles) ? parsed.studio.customTiles : [],
            media: Array.isArray(parsed.studio?.media) ? parsed.studio.media : [],
            templates: Array.isArray(parsed.studio?.templates) ? parsed.studio.templates : [],
            systemTemplates:
              parsed.studio?.systemTemplates && typeof parsed.studio.systemTemplates === 'object'
                ? parsed.studio.systemTemplates
                : {},
            popups: Array.isArray(parsed.studio?.popups) ? parsed.studio.popups : [],
            designSystem:
              parsed.studio?.designSystem && typeof parsed.studio.designSystem === 'object'
                ? parsed.studio.designSystem
                : {},
            headerNav: Array.isArray(parsed.studio?.headerNav) ? parsed.studio.headerNav : [],
            headerOptions: {
              ...(fallbackSeed.studio.headerOptions || {}),
              ...(parsed.studio?.headerOptions && typeof parsed.studio.headerOptions === 'object'
                ? parsed.studio.headerOptions
                : {}),
            },
            roleManager: {
              contentEditorAccess:
                parsed.studio?.roleManager?.contentEditorAccess === 'content_only' ||
                parsed.studio?.roleManager?.contentEditorAccess === 'no_access'
                  ? parsed.studio.roleManager.contentEditorAccess
                  : 'full_design',
            },
            revisions: Array.isArray(parsed.studio?.revisions) ? parsed.studio.revisions : [],
            formSubmissions: Array.isArray(parsed.studio?.formSubmissions) ? parsed.studio.formSubmissions : [],
          };
          parsed.settings = {
            ...fallbackSeed.settings,
            ...(parsed.settings || {}),
          };
          parsed.plans = (parsed.plans || fallbackSeed.plans).map((pl) => {
            const seededPl = fallbackSeed.plans.find((sp) => sp.id === pl.id || sp.code === pl.code);
            return {
              description: seededPl?.description || '',
              badge: seededPl?.badge || '',
              yearlyDiscountPct: seededPl?.yearlyDiscountPct ?? 0,
              isActive: true,
              features: seededPl?.features || [],
              ...pl,
            };
          });
          if (parsed.cmsHome && Array.isArray(parsed.cmsHome.blocks)) {
            if (!parsed.cmsHome.blocks.some((b) => b.type === 'ClubRewardsBlock')) {
              const mapIdx = parsed.cmsHome.blocks.findIndex((b) => b.type === 'MapNearbyBlock');
              const clubBlock = fallbackSeed.cmsHome.blocks.find((b) => b.type === 'ClubRewardsBlock');
              if (clubBlock) {
                const insertAt = mapIdx >= 0 ? mapIdx : parsed.cmsHome.blocks.length;
                parsed.cmsHome.blocks.splice(insertAt, 0, { ...clubBlock });
                parsed.cmsHome.blocks.forEach((b, i) => {
                  b.order = i + 1;
                });
              }
            }
          }
          parsed.users = parsed.users.map((u) => {
            const seededUser = fallbackSeed.users.find((su) => su.id === u.id);
            return {
              pointsBalance: seededUser?.pointsBalance ?? 100,
              ...u,
              avatarUrl: u.avatarUrl || seededUser?.avatarUrl || getDefaultAvatarUrl(u.gender),
            };
          });
          for (const seededUser of fallbackSeed.users) {
            if (!parsed.users.some((u) => u.id === seededUser.id || u.mobile === seededUser.mobile)) {
              parsed.users.push({ ...seededUser });
            }
          }
          parsed.providers = parsed.providers.map((p) => {
            const seededProv = fallbackSeed.providers.find((sp) => sp.id === p.id);
            const useUpdatedCover =
              p.id === 'prov-1' &&
              p.coverUrl === '/src/assets/images/hero_beauty_clinic_1797239264627.jpg' &&
              seededProv?.coverUrl;
            const useUpdatedAvatar =
              p.id === 'prov-1' &&
              p.avatarUrl === '/src/assets/images/provider_skincare_facial_1797239265278.jpg' &&
              seededProv?.avatarUrl;
            return {
              cashbackPct: 5,
              smsReminderEnabled: true,
              dayOverrides: seededProv?.dayOverrides || {},
              galleryUrls: seededProv?.galleryUrls,
              highlights: seededProv?.highlights,
              establishedYear: seededProv?.establishedYear,
              completedBookings: seededProv?.completedBookings,
              repeatClientPct: seededProv?.repeatClientPct,
              responseTimeMin: seededProv?.responseTimeMin,
              ...p,
              coverUrl: useUpdatedCover ? seededProv!.coverUrl : p.coverUrl,
              avatarUrl: useUpdatedAvatar ? seededProv!.avatarUrl : p.avatarUrl,
            };
          });
          parsed.staff = parsed.staff.map((st) => {
            const seededSt = fallbackSeed.staff.find((ss) => ss.id === st.id);
            const hasLegacyAvatar = !st.avatarUrl || st.avatarUrl.startsWith('/avatars/avatar-');
            const shouldUpgradePortrait =
              hasLegacyAvatar && seededSt?.avatarUrl && !seededSt.avatarUrl.startsWith('/avatars/avatar-');
            return {
              offDates: [],
              staffRole: seededSt?.staffRole || 'service',
              employmentType: seededSt?.employmentType || 'in_house',
              compensationType: seededSt?.compensationType || 'commission',
              baseSalary: seededSt?.baseSalary ?? 0,
              mobile: seededSt?.mobile,
              linkedUserId: seededSt?.linkedUserId,
              serviceIds: seededSt?.serviceIds,
              yearsExperience: seededSt?.yearsExperience,
              ratingAvg: seededSt?.ratingAvg ?? 4.8,
              ratingCount: seededSt?.ratingCount ?? 0,
              specialties: seededSt?.specialties,
              certifications: seededSt?.certifications,
              languages: seededSt?.languages,
              completedBookings: seededSt?.completedBookings,
              repeatClientPct: seededSt?.repeatClientPct,
              responseTimeMin: seededSt?.responseTimeMin,
              featuredQuote: seededSt?.featuredQuote,
              ...st,
              avatarUrl: shouldUpgradePortrait ? seededSt!.avatarUrl : st.avatarUrl || seededSt?.avatarUrl || '/avatars/avatar-f-1.svg',
              bio: seededSt?.bio && (!st.bio || st.bio.length < 75) ? seededSt.bio : st.bio,
              commissionPct:
                st.compensationType !== undefined
                  ? st.commissionPct
                  : seededSt?.compensationType === 'fixed'
                  ? 0
                  : seededSt?.commissionPct ?? st.commissionPct,
            };
          });
          for (const seededSt of fallbackSeed.staff) {
            if (!parsed.staff.some((s) => s.id === seededSt.id)) {
              parsed.staff.push({ ...seededSt });
            }
          }
          parsed.portfolio = parsed.portfolio.map((pf) => {
            const seededPf = fallbackSeed.portfolio.find((sp) => sp.id === pf.id);
            if (!seededPf || pf.staffId) return pf;
            return {
              ...pf,
              staffId: seededPf.staffId,
              staffName: seededPf.staffName,
              caption: pf.caption || seededPf.caption,
              categoryLabel: pf.categoryLabel || seededPf.categoryLabel,
              createdAt: pf.createdAt || seededPf.createdAt,
              // Upgrade legacy mismatched before/after placeholders on seeded pf-1 & pf-3
              ...(pf.id === 'pf-1' || pf.id === 'pf-3'
                ? { imageUrl: seededPf.imageUrl, beforeImageUrl: undefined, afterImageUrl: undefined, title: seededPf.title }
                : {}),
            };
          });
          for (const seededPf of fallbackSeed.portfolio) {
            if (!parsed.portfolio.some((p) => p.id === seededPf.id)) {
              parsed.portfolio.push({ ...seededPf });
            }
          }
          parsed.reviews = parsed.reviews.map((rev) => {
            const seededRev = fallbackSeed.reviews.find((sr) => sr.id === rev.id);
            if (!seededRev || rev.staffId) return rev;
            return {
              ...rev,
              staffId: seededRev.staffId,
              staffName: seededRev.staffName,
              staffRating: rev.staffRating ?? seededRev.staffRating,
              comment: seededRev.comment.length > rev.comment.length ? seededRev.comment : rev.comment,
            };
          });
          for (const seededRev of fallbackSeed.reviews) {
            if (!parsed.reviews.some((r) => r.id === seededRev.id)) {
              parsed.reviews.push({ ...seededRev });
            }
          }
          parsed.salonClients = parsed.salonClients.map((cli) => {
            const seededMatch = fallbackSeed.salonClients.find((sc) => sc.id === cli.id);
            const linkedUser = parsed.users.find((u) => u.mobile === cli.mobile);
            return {
              loyaltyBalance: seededMatch?.loyaltyBalance ?? 0,
              noShowCount: seededMatch?.noShowCount ?? 0,
              nextRecallDate: seededMatch?.nextRecallDate,
              recallServiceTitle: seededMatch?.recallServiceTitle,
              ...cli,
              avatarUrl: cli.avatarUrl || linkedUser?.avatarUrl || seededMatch?.avatarUrl || getDefaultAvatarUrl('female'),
            };
          });
          parsed.bookings = parsed.bookings.map((bk) => {
            const linkedUser = parsed.users.find((u) => u.id === bk.customerId || (bk.customerMobile && u.mobile === bk.customerMobile));
            return {
              ...bk,
              customerMobile: bk.customerMobile || linkedUser?.mobile,
              customerAvatarUrl: bk.customerAvatarUrl || linkedUser?.avatarUrl || getDefaultAvatarUrl(linkedUser?.gender),
            };
          });
          if (!parsed.bookings.some((b) => b.id === 'bk-pending-demo')) {
            const demoBk = fallbackSeed.bookings.find((b) => b.id === 'bk-pending-demo');
            if (demoBk) parsed.bookings.unshift(demoBk);
          }
          // One-time defaults for loyalty features (stamp cards, birthday settings, sample upcoming Jalali birthdays)
          const bdayIn3 = ymdToJalali(addDaysYmd(getTehranTodayYmd(), 3));
          const bdayIn6 = ymdToJalali(addDaysYmd(getTehranTodayYmd(), 6));
          parsed.providers = parsed.providers.map((p) => {
            const next = { ...p };
            if (!next.birthdaySettings) {
              next.birthdaySettings = {
                remindDaysBefore: 7,
                autoSendGift: false,
                defaultDiscountPct: 20,
                defaultGiftCashback: 0,
                validDays: 14,
                messageTemplate:
                  'تولدت مبارک {name} عزیز! به مناسبت روز تولد شما، این هدیه اختصاصی از طرف {salon} برایتان فعال شد.',
              };
            }
            if (!next.stampCard && (p.id === 'prov-1' || p.id === 'prov-2')) {
              next.stampCard =
                p.id === 'prov-1'
                  ? {
                      enabled: true,
                      title: 'کارت وفاداری کلینیک آوا',
                      targetStamps: 5,
                      rewardType: 'percent',
                      rewardValue: 30,
                      rewardLabel: '۳۰٪ تخفیف روی نوبت ششم',
                      rewardValidDays: 45,
                      theme: 'teal',
                    }
                  : {
                      enabled: true,
                      title: 'کارت مهر استودیو نگار',
                      targetStamps: 6,
                      rewardType: 'fixed',
                      rewardValue: 400000,
                      rewardLabel: '۴۰۰,۰۰۰ تومان تخفیف روی هر خدمت',
                      rewardValidDays: 45,
                      theme: 'obsidian',
                    };
            }
            return next;
          });
          parsed.users = parsed.users.map((u) => {
            if (u.id === 'u-customer-f' && !u.birthMonth) {
              return { ...u, birthMonth: bdayIn3.jm, birthDay: bdayIn3.jd, birthYear: 1373 };
            }
            if (u.id === 'u-customer-m' && !u.birthMonth) {
              return { ...u, birthMonth: bdayIn6.jm, birthDay: bdayIn6.jd, birthYear: 1370 };
            }
            return u;
          });
          parsed.salonClients = parsed.salonClients.map((cli) => {
            if (cli.birthMonth && cli.birthDay) return cli;
            const linked = parsed.users.find((u) => u.mobile && u.mobile === cli.mobile && u.birthMonth && u.birthDay);
            if (linked) {
              return {
                ...cli,
                birthMonth: linked.birthMonth,
                birthDay: linked.birthDay,
                birthYear: linked.birthYear,
              };
            }
            return cli;
          });
          const nowMs = Date.now();
          const currentJmonth = ymdToJmonth(getTehranTodayYmd());
          const prevClock = parsed.systemClock;
          const trustedMs =
            prevClock && typeof prevClock.lastTrustedUtcMs === 'number' && Number.isFinite(prevClock.lastTrustedUtcMs)
              ? Math.max(nowMs, prevClock.lastTrustedUtcMs)
              : nowMs;
          const prevCycle =
            prevClock && typeof prevClock.currentCycleMonthKey === 'string' && /^\d{4}-\d{2}$/.test(prevClock.currentCycleMonthKey)
              ? prevClock.currentCycleMonthKey
              : currentJmonth;
          const nextCycle = currentJmonth > prevCycle ? currentJmonth : prevCycle;
          parsed.systemClock = {
            lastTrustedUtcMs: trustedMs,
            currentCycleMonthKey: nextCycle,
            cycleUpdatedAt: new Date(trustedMs).toISOString(),
          };
          parsed.providerMonthlyQuotas =
            parsed.providerMonthlyQuotas && typeof parsed.providerMonthlyQuotas === 'object' && !Array.isArray(parsed.providerMonthlyQuotas)
              ? parsed.providerMonthlyQuotas
              : {};
          parsed.sellerLedger = Array.isArray(parsed.sellerLedger) ? parsed.sellerLedger : fallbackSeed.sellerLedger;
          parsed.sellerInventory = Array.isArray(parsed.sellerInventory) ? parsed.sellerInventory : fallbackSeed.sellerInventory;
          parsed.sellerCustomers = Array.isArray(parsed.sellerCustomers) ? parsed.sellerCustomers : fallbackSeed.sellerCustomers;
          parsed.sellerMonthlyQuotas =
            parsed.sellerMonthlyQuotas && typeof parsed.sellerMonthlyQuotas === 'object' && !Array.isArray(parsed.sellerMonthlyQuotas)
              ? parsed.sellerMonthlyQuotas
              : {};
          return parsed;
        }
      }
    } catch {
      // Fallback to fresh seed if persisted file is corrupted
    }
    const seed = config.seedDemoData ? createSeedState() : createProductionSeed();
    this.persistSync(seed);
    return seed;
  }

  public get data(): DatabaseState {
    return this.state;
  }

  private dirty = false;
  private writing = false;
  private timer: NodeJS.Timeout | null = null;
  private lastBackupAt = 0;

  /**
   * Marks the state dirty and schedules ONE coalesced, asynchronous, atomic write
   * (the old code rewrote the whole pretty-printed DB synchronously on every request).
   */
  private external: { schedule(): void } | null = null;

  /** Once managed MySQL owns users/bookings/payments/audit, they are no longer written to the JSON snapshot. */
  public attachExternal(ext: { schedule(): void }): void {
    this.external = ext;
    this.save();
  }

  private snapshot(): DatabaseState {
    if (!this.external) return this.state;
    return { ...this.state, users: [], bookings: [], payments: [], auditLogs: [], userSecurity: {} };
  }

  public save(): void {
    this.external?.schedule();
    this.dirty = true;
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.writeNow();
    }, 400);
    this.timer.unref?.();
  }

  private async writeNow(): Promise<void> {
    if (this.external) {
      this.dirty = false;
      return;
    }
    if (this.writing || !this.dirty) return;
    this.writing = true;
    this.dirty = false;
    try {
      await fs.promises.mkdir(DATA_DIR, { recursive: true });
      const payload = JSON.stringify(this.snapshot());
      const tmp = `${DB_FILE}.${process.pid}.tmp`;
      const fh = await fs.promises.open(tmp, 'w', 0o600);
      try {
        await fh.writeFile(payload, 'utf-8');
        await fh.sync();
      } finally {
        await fh.close();
      }
      await fs.promises.rename(tmp, DB_FILE);
      const now = Date.now();
      if (now - this.lastBackupAt > 15 * 60_000) {
        this.lastBackupAt = now;
        const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
        const backupDir = path.join(DATA_DIR, 'backups');
        await fs.promises.mkdir(backupDir, { recursive: true });
        await fs.promises.copyFile(DB_FILE, path.join(backupDir, `db-${stamp}.json`));
        const files = (await fs.promises.readdir(backupDir)).filter((f) => f.startsWith('db-')).sort();
        for (const old of files.slice(0, Math.max(0, files.length - 48))) {
          await fs.promises.unlink(path.join(backupDir, old)).catch(() => {});
        }
      }
    } catch (err) {
      this.dirty = true;
      console.error('[store] persist failed:', (err as Error).message);
    } finally {
      this.writing = false;
      if (this.dirty && !this.timer) this.save();
    }
  }

  /** Synchronous flush on SIGTERM/SIGINT so no acknowledged write is lost. */
  public flush(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.external && (this.dirty || this.writing)) this.persistSync(this.state);
    this.dirty = false;
  }

  private persistSync(data: DatabaseState): void {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmpPath = `${DB_FILE}.${process.pid}.sync.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(data === this.state ? this.snapshot() : data), { encoding: 'utf-8', mode: 0o600 });
      fs.renameSync(tmpPath, DB_FILE);
    } catch (err) {
      console.error('[store] sync persist failed:', (err as Error).message);
    }
  }
}

export const store = new ArastehStore();
