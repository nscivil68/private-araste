export type UserRole =
  | 'guest'
  | 'customer'
  | 'provider_owner'
  | 'provider_staff'
  | 'seller'
  | 'admin'
  | 'support'
  | 'finance'
  | 'content_editor';

export type Gender = 'female' | 'male';
export type Audience = 'women' | 'men' | 'both';
export type DeliveryMode = 'in_place' | 'at_customer' | 'both';
export type RiskTier = 1 | 2 | 3;
export type VerificationStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'suspended';
export type ContactVisibility = 'hidden' | 'verified' | 'all';
export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'expired'
  | 'completed'
  | 'no_show';

export type CampaignStatus = 'draft' | 'pending' | 'approved' | 'active' | 'paused' | 'rejected' | 'finished';
export type ProductStatus = 'draft' | 'pending_review' | 'published' | 'rejected' | 'hidden';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface City {
  id: number;
  name: string;
  province: string;
  center: GeoPoint;
}

export interface ServiceType {
  id: number;
  parentId?: number | null;
  kind: 'service' | 'product';
  name: string;
  slug: string;
  icon: string;
  color: string;
  riskTier: RiskTier;
  audience: Audience;
  requiredDocuments: string[];
  adRules: {
    forbidBeforeAfter?: boolean;
    forbidPromoTerms?: boolean;
    forbidSuperlatives?: boolean;
  };
  supportsPackages: boolean;
  requiresIntakeForm: boolean;
  isRestricted: boolean;
  isActive: boolean;
}

export interface User {
  id: string;
  mobile: string;
  firstName: string;
  lastName: string;
  gender: Gender;
  cityId: number;
  roles: UserRole[];
  profileVerified: boolean;
  status: 'active' | 'blocked';
  avatarUrl?: string;
  pointsBalance?: number;
  birthMonth?: number; // Jalali 1..12
  birthDay?: number; // Jalali 1..31
  birthYear?: number; // Optional Jalali year
  createdAt: string;
}

export interface ProviderLink {
  kind: 'whatsapp' | 'bale' | 'instagram' | 'website';
  value: string;
  isActive: boolean;
}

export interface SocialPost {
  id: string;
  kind: 'post' | 'reel';
  url: string;
  thumbUrl: string;
  caption: string;
}

export interface ProviderService {
  id: string;
  providerId: string;
  serviceTypeId: number;
  title: string;
  description: string;
  audience: Audience;
  deliveryMode: DeliveryMode;
  priceMin: number;
  priceMax: number;
  durationMin: number;
  repeatIntervalDays?: number; // 0 = no repeat reminder, otherwise days until refill/rebook
  isActive: boolean;
}

export interface ServiceArea {
  providerId: string;
  mode: 'radius' | 'polygon';
  center: GeoPoint;
  radiusM: number;
  polygon: GeoPoint[];
  travelFeeRule: {
    freeKm: number;
    perKm: number;
  };
  minOrder: number;
  isActive: boolean;
}

export interface PortfolioItem {
  id: string;
  providerId: string;
  serviceId?: string;
  staffId?: string;
  staffName?: string;
  title: string;
  caption?: string;
  categoryLabel?: string;
  imageUrl: string;
  beforeImageUrl?: string;
  afterImageUrl?: string;
  clientConsent: boolean;
  isHiddenByPolicy: boolean;
  mediaKind: 'image' | 'video';
  durationSec?: number;
  placement?: 'portfolio' | 'story';
  expiresAt?: string;
  createdAt?: string;
}

export interface WorkingHour {
  weekday: number; // 0 = Saturday .. 6 = Friday
  startTime: string;
  endTime: string;
  isOff?: boolean;
}

export interface DayPromo {
  title: string;
  discountPct: number;
  isActive: boolean;
  note?: string;
}

export interface ProviderDayOverride {
  date: string; // YYYY-MM-DD
  isClosed: boolean;
  blockedTimes?: string[];
  customOpenTimes?: string[];
  promo?: DayPromo;
}

export type LoyaltyTier = 'bronze' | 'silver' | 'gold' | 'diamond';

export interface PointTransaction {
  id: string;
  userId: string;
  points: number;
  kind: 'earn' | 'redeem';
  reason: string;
  bookingId?: string;
  createdAt: string;
}

export interface RewardVoucher {
  id: string;
  userId: string;
  code: string;
  title: string;
  discountAmount: number;
  pointsCost: number;
  status: 'active' | 'used';
  createdAt: string;
  usedBookingId?: string;
}

export interface ProviderProfile {
  id: string;
  ownerUserId: string;
  type: 'individual' | 'salon' | 'clinic';
  displayName: string;
  slug: string;
  bio: string;
  avatarUrl: string;
  coverUrl: string;
  phone: string; // Stripped on public endpoints; revealed only via /contact
  yearsExperience: number;
  licenseNo?: string;
  medicalCouncilNo?: string;
  cityId: number;
  neighborhood: string;
  address: string;
  location: GeoPoint;
  locationPublicFuzzM: number;
  contactVisibility: ContactVisibility;
  verificationStatus: VerificationStatus;
  rejectReason?: string;
  isPublic: boolean;
  maxRiskTier: RiskTier;
  cancelPolicyHours: number;
  autoConfirm: boolean;
  cashbackPct?: number;
  ratingAvg: number;
  ratingCount: number;
  links: ProviderLink[];
  socialPosts: SocialPost[];
  workingHours: WorkingHour[];
  dayOverrides?: Record<string, ProviderDayOverride>;
  serviceArea?: ServiceArea;
  smsReminderEnabled?: boolean;
  smsReminderTemplate?: string;
  galleryUrls?: string[];
  highlights?: string[];
  establishedYear?: string;
  completedBookings?: number;
  repeatClientPct?: number;
  responseTimeMin?: number;
  stampCard?: StampCardConfig;
  birthdaySettings?: ProviderBirthdaySettings;
}

export interface PublicProviderCard {
  id: string;
  slug: string;
  type: 'individual' | 'salon' | 'clinic';
  displayName: string;
  bio: string;
  avatarUrl: string;
  coverUrl: string;
  yearsExperience: number;
  licenseNo?: string;
  medicalCouncilNo?: string;
  establishedYear?: string;
  cityId: number;
  neighborhood: string;
  address?: string;
  location: GeoPoint;
  isFuzzyLocation: boolean;
  verificationStatus: VerificationStatus;
  maxRiskTier: RiskTier;
  cancelPolicyHours: number;
  cashbackPct?: number;
  ratingAvg: number;
  ratingCount: number;
  completedBookings?: number;
  repeatClientPct?: number;
  responseTimeMin?: number;
  galleryUrls?: string[];
  highlights?: string[];
  distanceM?: number;
  supportsAtCustomer: boolean;
  travelFeeEstimate?: number;
  isSponsored?: boolean;
  campaignId?: string;
  services: ProviderService[];
  links: ProviderLink[];
  staffCount?: number;
  staff?: PublicStaffMember[];
  stampCard?: StampCardConfig;
  engagement?: ProviderEngagementStats;
}

export interface ProviderEngagementStats {
  shareCount: number;
  reachCount: number;
  viewCount: number;
  watchTimeSeconds: number;
}

export interface TreatmentPackage {
  id: string;
  providerId: string;
  serviceId: string;
  title: string;
  sessionsCount: number;
  intervalDays: number;
  totalPrice: number;
  isActive: boolean;
}

export interface BookingInvoiceItem {
  id: string;
  title: string;
  qty: number;
  unitPrice: number;
}

export interface Booking {
  id: string;
  customerId: string;
  customerName: string;
  providerId: string;
  providerName: string;
  serviceId: string;
  serviceTitle: string;
  packageId?: string;
  locationType: 'provider' | 'customer';
  customerAddress?: string;
  customerLocation?: GeoPoint;
  travelFee: number;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  priceSnapshot: number;
  note?: string;
  internalNote?: string;
  invoiceNo?: string;
  invoiceItems?: BookingInvoiceItem[];
  invoiceDiscount?: number;
  invoiceIssuedAt?: string;
  dayPromoTitle?: string;
  dayPromoDiscount?: number;
  voucherCode?: string;
  voucherDiscount?: number;
  vipOfferCode?: string;
  vipOfferDiscount?: number;
  giftCardCode?: string;
  giftCardDiscount?: number;
  giftCardRefunded?: boolean;
  stampAwarded?: boolean;
  pointsEarned?: number;
  cancelReason?: string;
  intakeCompleted?: boolean;
  source?: 'online' | 'walk_in' | 'phone';
  customerMobile?: string;
  customerAvatarUrl?: string;
  staffId?: string;
  staffName?: string;
  staffAssignmentMode?: 'manual' | 'auto';
  smsReminderEnabled?: boolean;
  smsReminderScheduledAt?: string;
  smsReminderStatus?: SmsReminderStatus;
  smsReminderSentAt?: string;
  depositAmount?: number;
  loyaltyUsed?: number;
  paymentStatus?: 'unpaid' | 'paid' | 'credit';
  paymentMethod?: 'pos' | 'cash' | 'card_transfer' | 'credit';
  createdAt: string;
}

export type PaymentMethod = 'pos' | 'cash' | 'card_transfer' | 'credit';

export type StaffRoleType = 'service' | 'support';
export type StaffEmploymentType = 'in_house' | 'freelance';
export type StaffCompensationType = 'commission' | 'fixed' | 'fixed_plus_commission';

export interface ProviderStaff {
  id: string;
  providerId: string;
  name: string;
  title: string;
  staffRole?: StaffRoleType;
  employmentType?: StaffEmploymentType;
  compensationType?: StaffCompensationType;
  baseSalary?: number;
  commissionPct: number;
  mobile?: string;
  linkedUserId?: string;
  serviceIds?: string[];
  avatarUrl?: string;
  bio?: string;
  yearsExperience?: number;
  ratingAvg?: number;
  ratingCount?: number;
  specialties?: string[];
  certifications?: string[];
  languages?: string[];
  completedBookings?: number;
  repeatClientPct?: number;
  responseTimeMin?: number;
  featuredQuote?: string;
  offDates?: string[];
  isActive: boolean;
}

export interface PublicStaffMember {
  id: string;
  providerId: string;
  name: string;
  title: string;
  avatarUrl?: string;
  bio?: string;
  yearsExperience?: number;
  serviceIds?: string[];
  ratingAvg: number;
  ratingCount: number;
  specialties?: string[];
  certifications?: string[];
  languages?: string[];
  completedBookings?: number;
  repeatClientPct?: number;
  responseTimeMin?: number;
  featuredQuote?: string;
  portfolioCount?: number;
  publishedReviewCount?: number;
  offDates?: string[];
}

export type PayrollLedgerKind = 'salary' | 'commission' | 'advance' | 'bonus' | 'settlement';

export interface LedgerEntry {
  id: string;
  providerId: string;
  kind: 'income' | 'expense';
  category: string;
  title: string;
  amount: number;
  method: PaymentMethod;
  date: string; // YYYY-MM-DD
  jmonth?: string; // Jalali YYYY-MM
  recordedCycleKey?: string; // Authoritative DB Jalali cycle key at creation time
  payrollKind?: PayrollLedgerKind;
  note?: string;
  bookingId?: string;
  staffId?: string;
  staffName?: string;
  clientName?: string;
  inventoryMovementId?: string;
  createdAt: string;
}

export interface SalonClient {
  id: string;
  providerId: string;
  name: string;
  mobile: string;
  avatarUrl?: string;
  notes: string;
  visitsCount: number;
  totalSpent: number;
  debtAmount: number;
  loyaltyBalance?: number;
  noShowCount?: number;
  nextRecallDate?: string;
  recallServiceTitle?: string;
  birthMonth?: number; // Jalali 1..12
  birthDay?: number; // Jalali 1..31
  birthYear?: number; // Optional Jalali year
  lastVisitDate: string;
}

export interface ProviderCustomerOffer {
  id: string;
  providerId: string;
  providerName: string;
  providerAvatarUrl?: string;
  targetScope: 'single' | 'club_all';
  customerUserId?: string;
  clientMobile: string;
  clientName: string;
  serviceId?: string;
  serviceTitle: string;
  discountPct: number;
  discountAmountFixed?: number;
  kind?: 'vip' | 'birthday' | 'stamp_reward';
  code: string;
  message: string;
  expiresAt: string;
  status: 'active' | 'used';
  usedBookingId?: string;
  createdAt: string;
}

export interface CustomerDossierHistoryItem {
  bookingId: string;
  date: string;
  startTime: string;
  serviceTitle: string;
  status: BookingStatus;
  priceSnapshot: number;
  staffName?: string;
  internalNote?: string;
}

export interface CustomerDossier {
  customerId: string;
  name: string;
  avatarUrl: string;
  mobile: string;
  gender?: Gender;
  cityName?: string;
  profileVerified: boolean;
  clubPoints: number;
  clubTierLabel: string;
  vipRankLabel: string;
  visitsCount: number;
  totalSpent: number;
  loyaltyBalance: number;
  debtAmount: number;
  noShowCount: number;
  favoriteServices: string[];
  crmClientId?: string;
  crmNotes?: string;
  nextRecallDate?: string;
  history: CustomerDossierHistoryItem[];
  activePackages: ClientPackage[];
  activeVipOffers: ProviderCustomerOffer[];
}

export interface ClientPackage {
  id: string;
  providerId: string;
  clientId: string;
  clientName: string;
  clientMobile: string;
  title: string;
  totalSessions: number;
  usedSessions: number;
  totalPrice: number;
  paidAmount: number;
  nextDueDate?: string;
  lastSessionDate?: string;
  status: 'active' | 'completed';
}

export interface InventoryItem {
  id: string;
  providerId: string;
  name: string;
  sku?: string;
  category?: string;
  supplier?: string;
  unit: string;
  stock: number;
  minThreshold: number;
  unitCost: number;
  expiryDate?: string; // YYYY-MM-DD
  note?: string;
  updatedAt: string;
}

export type InventoryMovementType = 'consume' | 'restock' | 'return' | 'waste' | 'adjustment';

export interface InventoryMovement {
  id: string;
  providerId: string;
  itemId: string;
  itemName: string;
  unit: string;
  type: InventoryMovementType;
  delta: number;
  stockBefore: number;
  stockAfter: number;
  unitCost: number;
  totalCost: number;
  staffId?: string;
  staffName?: string;
  bookingId?: string;
  ledgerEntryId?: string;
  recordedByUserId: string;
  recordedByName: string;
  recordedByRole: 'owner' | 'staff' | 'admin';
  note?: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
}

export interface StaffInventoryItem {
  id: string;
  name: string;
  category?: string;
  unit: string;
  stock: number;
  minThreshold: number;
  isLow: boolean;
}

export interface StaffInventoryMovement {
  id: string;
  itemId: string;
  itemName: string;
  unit: string;
  type: InventoryMovementType;
  delta: number;
  stockAfter: number;
  bookingId?: string;
  note?: string;
  date: string;
  createdAt: string;
}

export interface StaffPayrollAdjustment {
  id: string;
  providerId: string;
  staffId: string;
  staffName: string;
  jmonth: string; // Jalali YYYY-MM
  kind: 'bonus' | 'deduction';
  title: string;
  amount: number;
  createdByUserId: string;
  createdAt: string;
}

export interface Review {
  id: string;
  bookingId: string;
  customerId: string;
  customerName: string;
  providerId: string;
  staffId?: string;
  staffName?: string;
  rating: number;
  staffRating?: number;
  comment: string;
  reply?: string;
  replyAt?: string;
  status: 'published' | 'hidden' | 'reported';
  createdAt: string;
}

export interface Seller {
  id: string;
  ownerUserId: string;
  shopName: string;
  slug: string;
  bio: string;
  phone: string;
  contactVisibility: ContactVisibility;
  cityId: number;
  neighborhood: string;
  verificationStatus: VerificationStatus;
  isPublic: boolean;
}

export interface Product {
  id: string;
  sellerId: string;
  sellerName: string;
  serviceTypeId: number;
  categoryName: string;
  title: string;
  description: string;
  brand: string;
  price: number;
  isAvailable: boolean;
  status: ProductStatus;
  rejectReason?: string;
  imageUrl: string;
  attributes: Record<string, string>;
}

export interface ProductInquiry {
  id: string;
  productId: string;
  productTitle: string;
  customerId: string;
  customerName: string;
  message: string;
  replyNote?: string;
  answeredAt?: string;
  status: 'new' | 'answered';
  createdAt: string;
}

export interface AdPlacement {
  id: number;
  code: 'home_hero' | 'home_featured' | 'category_top' | 'story' | 'search_sponsored';
  name: string;
  pricingModel: 'flat_week' | 'flat_day' | 'cpc' | 'cpm';
  unitPrice: number;
  slots: number;
  isActive: boolean;
}

export interface AdCampaign {
  id: string;
  advertiserProviderId?: string;
  advertiserName: string;
  placementId: number;
  placementCode: AdPlacement['code'];
  title: string;
  subtitle: string;
  badge: string;
  accentHex: string;
  imageUrl?: string;
  ctaUrl: string;
  startsAt: string;
  endsAt: string;
  targeting: {
    cityIds?: number[];
    serviceTypeIds?: number[];
    audience?: Audience;
  };
  budget: number;
  spent: number;
  status: CampaignStatus;
  complianceFlags: string[];
  rejectReason?: string;
  createdAt: string;
}

export interface AdDailyStat {
  campaignId: string;
  day: string;
  impressions: number;
  clicks: number;
  profileViews: number;
  bookingStarts: number;
  bookings: number;
}

export interface AdReportData {
  campaign: AdCampaign;
  summary: {
    impressions: number;
    clicks: number;
    ctr: number;
    profileViews: number;
    bookingStarts: number;
    bookings: number;
    costPerBooking: number;
    estimatedRoas: number;
    avgServicePrice: number;
  };
  daily: AdDailyStat[];
  heatmap: number[][]; // 7 days x 8 3-hour buckets
  audienceSplit: {
    womenPct: number;
    menPct: number;
    mobilePct: number;
    desktopPct: number;
    topNeighborhoods: { name: string; pct: number }[];
  };
  benchmarkCtr: number;
}

export type SubscriptionDurationMonths = 1 | 6 | 12;

export interface SubscriptionPlan {
  id: number;
  code: string;
  audience: 'provider' | 'seller';
  name: string;
  description?: string;
  badge?: string;
  durationMonths?: SubscriptionDurationMonths;
  priceMonthly: number;
  priceTotal?: number;
  yearlyDiscountPct?: number;
  isActive?: boolean;
  features?: string[];
  limits: {
    maxServices: number;
    maxPortfolio: number;
    maxStaff?: number;
    maxMonthlyLedgerTx?: number;
    maxMonthlyStories?: number;
    maxMonthlySms?: number;
    maxMonthlyVipOffers?: number;
    maxProducts?: number;
    maxMonthlyInquiryReplies?: number;
    maxInventoryItems?: number;
    includesFreeShop?: boolean;
    unlimitedAccess?: boolean;
    featuredPriority: boolean;
    adDiscountPct: number;
  };
}

export interface ProviderEntitlements {
  isPaid: boolean;
  isFreeTier: boolean;
  reason: 'paid' | 'free_plan' | 'expired' | 'cancelled' | 'trial' | 'none';
  planId?: number;
  planName: string;
  planCode?: string;
  includesFreeShop?: boolean;
  cycleMonthKey: string;
  serverNowIso?: string;
  limits: {
    maxServices: number;
    maxPortfolio: number;
    maxStaff: number;
    maxMonthlyLedgerTx: number;
    maxMonthlyStories: number;
    maxMonthlySms: number;
    maxMonthlyVipOffers: number;
    unlimitedAccess: boolean;
    featuredPriority: boolean;
    adDiscountPct: number;
  };
  usage: {
    services: number;
    portfolio: number;
    staff: number;
    monthlyLedgerTx: number;
    monthlyStories: number;
    monthlySms: number;
    monthlyVipOffers: number;
  };
}

export interface SellerLedgerEntry {
  id: string;
  sellerId: string;
  kind: 'income' | 'expense';
  category: string;
  title: string;
  amount: number;
  method: PaymentMethod;
  date: string; // YYYY-MM-DD
  jmonth: string; // Jalali YYYY-MM
  recordedCycleKey: string;
  note?: string;
  customerName?: string;
  createdAt: string;
}

export interface SellerInventoryItem {
  id: string;
  sellerId: string;
  name: string;
  sku?: string;
  category?: string;
  supplier?: string;
  unit: string;
  stock: number;
  minThreshold: number;
  unitCost: number;
  note?: string;
  updatedAt: string;
}

export interface SellerCustomer {
  id: string;
  sellerId: string;
  name: string;
  mobile: string;
  notes: string;
  totalSpent: number;
  ordersCount: number;
  lastOrderDate: string;
  createdAt: string;
}

export interface SellerMonthlyQuotaCounters {
  products: number;
  ledgerTx: number;
  inquiryReplies: number;
  updatedAt: string;
}

export interface SellerEntitlements {
  isPaid: boolean;
  isFreeTier: boolean;
  reason: 'paid' | 'provider_12m_bundle' | 'free_plan' | 'expired' | 'cancelled' | 'trial' | 'none';
  planId?: number;
  planName: string;
  planCode?: string;
  bundleProviderId?: string;
  bundleProviderName?: string;
  bundleProviderPlanName?: string;
  bundleEndsAt?: string;
  cycleMonthKey: string;
  serverNowIso: string;
  limits: {
    maxProducts: number;
    maxMonthlyLedgerTx: number;
    maxMonthlyInquiryReplies: number;
    maxInventoryItems: number;
    unlimitedAccess: boolean;
    featuredPriority: boolean;
    adDiscountPct: number;
  };
  usage: {
    products: number;
    activeProducts: number;
    monthlyLedgerTx: number;
    monthlyInquiryReplies: number;
    inventoryItems: number;
  };
}

export interface SystemClockState {
  lastTrustedUtcMs: number;
  currentCycleMonthKey: string;
  cycleUpdatedAt: string;
}

export interface MonthlyQuotaCounters {
  ledgerTx: number;
  stories: number;
  sms: number;
  vipOffers: number;
  updatedAt: string;
}

export interface Subscription {
  id: string;
  subjectType: 'provider' | 'seller';
  subjectId: string;
  planId: number;
  planName: string;
  durationMonths?: SubscriptionDurationMonths;
  status: 'trial' | 'active' | 'expired' | 'cancelled';
  startsAt: string;
  endsAt: string;
  isPromo: boolean;
  amountPaid?: number;
  activatedAt?: string;
  lastPaymentRef?: string;
  expiryReminderSentForEndsAt?: string;
  expiryReminderSentAt?: string;
}

export interface VerificationRequest {
  id: string;
  userId: string;
  subjectType: 'provider' | 'seller';
  subjectId: string;
  subjectName: string;
  legalType: 'natural' | 'legal';
  riskTierRequested: RiskTier;
  nationalCodeMasked: string;
  medicalCouncilNo?: string;
  licenseNoMasked?: string;
  documents: {
    id: string;
    docType: string;
    label: string;
    avStatus: 'clean' | 'pending';
    signedPreviewNote: string;
  }[];
  status: VerificationStatus;
  rejectReason?: string;
  submittedAt: string;
}

export type NotificationReactionEmoji = 'heart' | 'thumbs_up' | 'sparkles' | 'fire' | 'smile';

export interface NotificationStampCardMeta {
  title: string;
  currentStamps: number;
  targetStamps: number;
  rewardLabel: string;
  theme?: StampCardTheme;
  rewardCode?: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type:
    | 'booking.created'
    | 'booking.confirmed'
    | 'booking.rejected'
    | 'verification.updated'
    | 'subscription.activated'
    | 'subscription.expiring'
    | 'subscription.expired'
    | 'loyalty.stamp_card'
    | 'salon.message'
    | 'system';
  channelIdentity: 'new' | 'ok' | 'no' | 'info';
  title: string;
  body: string;
  senderProviderId?: string;
  senderProviderName?: string;
  senderAvatarUrl?: string;
  cardKind?: 'stamp_card' | 'vip_offer' | 'birthday' | 'aftercare' | 'gift_card' | 'message';
  stampCardMeta?: NotificationStampCardMeta;
  offerCode?: string;
  reaction?: NotificationReactionEmoji;
  reactionNote?: string;
  reactedAt?: string;
  readAt?: string;
  createdAt: string;
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
  createdAt: string;
  updatedAt: string;
}

export type CmsBlockType =
  | 'HeroBlock'
  | 'StoriesBlock'
  | 'CategoryGridBlock'
  | 'OfferCarouselBlock'
  | 'FeaturedProvidersBlock'
  | 'ClubRewardsBlock'
  | 'MapNearbyBlock'
  | 'ProductsRailBlock'
  | 'ProviderCtaBlock'
  // Live system-page & dynamic-template slot blocks
  | 'SlotProviderHero'
  | 'SlotProviderHeader'
  | 'SlotProviderKpis'
  | 'SlotProviderTabs'
  | 'SlotSpecialistHero'
  | 'SlotSpecialistKpis'
  | 'SlotSpecialistTabs'
  | 'SlotSearchExplorer'
  | 'SlotShopCatalog'
  | 'SlotCustomerAccount'
  | 'SlotProviderWorkspace'
  | 'SlotStaffWorkspace'
  // Core custom Elementor widgets
  | 'CustomContainerBlock'
  | 'CustomHeadingBlock'
  | 'CustomTextBlock'
  | 'CustomImageBlock'
  | 'CustomButtonBlock'
  | 'CustomIconBoxBlock'
  | 'CustomCardBlock'
  | 'CustomPricingCardBlock'
  | 'CustomTestimonialBlock'
  | 'CustomSpacerBlock'
  | 'CustomNoticeBlock'
  | 'CustomBannerBlock'
  | 'CustomFeatureGridBlock'
  | 'CustomCtaBlock'
  | 'CustomFaqBlock'
  | 'CustomStatsBlock'
  | 'CustomSplitBlock'
  | 'CustomDividerBlock'
  // Elementor Pro widgets
  | 'CustomFormBlock'
  | 'CustomCountdownBlock'
  | 'CustomTabsBlock'
  | 'CustomProgressBlock'
  | 'CustomGalleryBlock'
  | 'CustomBeforeAfterBlock'
  | 'CustomSliderBlock'
  | 'CustomPriceListBlock'
  | 'CustomSocialIconsBlock'
  | 'CustomStepsBlock'
  | 'CustomVideoBlock'
  | 'CustomLoopGridBlock';

export type StudioSurfaceTone =
  | 'plain'
  | 'soft'
  | 'brand'
  | 'emerald'
  | 'teal'
  | 'blue'
  | 'indigo'
  | 'amber'
  | 'slate';

export type StudioMotionPreset = 'none' | 'fade-up' | 'fade-in' | 'zoom-in' | 'slide-start';

export type StudioAudienceCondition = 'all' | 'guest' | 'logged_in' | 'customer' | 'provider' | 'staff';

export interface CmsBlockDisplayCondition {
  audience?: StudioAudienceCondition;
}

export interface CmsBlockStyle {
  bgTone?: StudioSurfaceTone;
  align?: 'start' | 'center' | 'end';
  padding?: 'compact' | 'normal' | 'spacious';
  radius?: 'sharp' | 'rounded' | 'soft';
  // Fine-grained Elementor-style controls
  bgType?: 'tone' | 'color' | 'gradient' | 'image' | 'transparent';
  bgColor?: string;
  bgGradientFrom?: string;
  bgGradientTo?: string;
  bgGradientAngle?: number;
  bgImageUrl?: string;
  bgOverlayOpacity?: number;
  textColor?: string;
  accentColor?: string;
  paddingPx?: { top: number; right: number; bottom: number; left: number };
  marginPx?: { top: number; bottom: number };
  radiusPx?: number;
  borderWidth?: number;
  borderStyle?: 'solid' | 'dashed' | 'dotted';
  borderColor?: string;
  shadow?: 'none' | 'sm' | 'md' | 'lg';
  fontSize?: number;
  fontWeight?: '400' | '500' | '600' | '700' | '800';
  lineHeight?: number;
  letterSpacing?: number;
  minHeight?: number;
  maxWidth?: 'full' | 'xl' | 'lg' | 'md' | 'sm';
  opacity?: number;
  colSpan?: 1 | 2 | 3 | 4 | 5 | 6;
  tabletCols?: 1 | 2 | 3 | 4;
  hideDesktop?: boolean;
  hideTablet?: boolean;
  hideMobile?: boolean;
  hoverLift?: boolean;
  hoverScale?: boolean;
  backdropBlur?: number;
  sticky?: boolean;
  stickyOffset?: number;
  zIndex?: number;
  anchorId?: string;
  motion?: StudioMotionPreset;
  motionDelay?: number;
}

export type StudioFormFieldType = 'text' | 'tel' | 'email' | 'textarea' | 'select' | 'checkbox';

export interface CmsBlockItem {
  id: string;
  title: string;
  body: string;
  meta?: string;
  icon?: string;
  imageUrl?: string;
  price?: string;
  linkAction?: string;
  badge?: string;
  required?: boolean;
  fieldType?: StudioFormFieldType;
  options?: string;
  valueNum?: number;
}

export interface CmsBlock {
  id: string;
  type: CmsBlockType;
  title: string;
  visible: boolean;
  order: number;
  style?: CmsBlockStyle;
  props: Record<string, string | number | boolean>;
  items?: CmsBlockItem[];
  children?: CmsBlock[];
  globalTemplateId?: string;
  displayCondition?: CmsBlockDisplayCondition;
  locked?: boolean;
}

export interface CmsHomeConfig {
  version: number;
  updatedAt: string;
  heroHeadline: string;
  heroSubheadline: string;
  promoBannerText: string;
  promoEndDate: string;
  blocks: CmsBlock[];
}

export interface CmsCustomPage {
  id: string;
  slug: string;
  title: string;
  description: string;
  published: boolean;
  showInNav: boolean;
  showInFooter: boolean;
  blocks: CmsBlock[];
  updatedAt: string;
}

export type StudioSystemTemplateKey =
  | 'provider_profile'
  | 'specialist_profile'
  | 'search'
  | 'shop'
  | 'club'
  | 'customer_account'
  | 'provider_portal'
  | 'staff_portal'
  | 'header'
  | 'footer';

export interface StudioSystemTemplate {
  key: StudioSystemTemplateKey;
  enabled: boolean;
  blocks: CmsBlock[];
  updatedAt: string;
}

export type StudioPopupTargetPage =
  | 'all'
  | 'home'
  | 'search'
  | 'shop'
  | 'club'
  | 'provider_profile'
  | 'specialist_profile'
  | 'customer_account'
  | 'provider_portal'
  | 'staff_portal';

export type StudioPopupTrigger = 'delay' | 'scroll' | 'click';
export type StudioPopupFrequency = 'once_session' | 'once_day' | 'always';
export type StudioPopupPosition = 'center' | 'bottom-sheet' | 'slide-end';
export type StudioPopupSize = 'sm' | 'md' | 'lg';

export interface StudioPopup {
  id: string;
  name: string;
  enabled: boolean;
  trigger: StudioPopupTrigger;
  delaySec: number;
  scrollPct: number;
  pages: StudioPopupTargetPage[];
  audience: StudioAudienceCondition;
  frequency: StudioPopupFrequency;
  position: StudioPopupPosition;
  size: StudioPopupSize;
  overlayOpacity: number;
  blocks: CmsBlock[];
  updatedAt: string;
}

export interface StudioDesignSystem {
  surfaceHex?: string;
  borderHex?: string;
  textHex?: string;
  mutedHex?: string;
  secondaryHex?: string;
  baseFontScale?: number;
  headingWeight?: '700' | '800' | '900';
  buttonRadiusPx?: number;
  cardRadiusPx?: number;
  contentMaxWidthPx?: number;
}

export interface StudioNavItem {
  id: string;
  label: string;
  action: string;
  audience?: StudioAudienceCondition;
  enabled: boolean;
}

export interface StudioHeaderOptions {
  useCustomNav?: boolean;
  sticky?: boolean;
  showBorder?: boolean;
  heightPx?: number;
  ctaAction?: string;
  showThemeToggle?: boolean;
}

export type StudioEditorAccessLevel = 'full_design' | 'content_only' | 'no_access';

export interface StudioRoleManagerConfig {
  contentEditorAccess: StudioEditorAccessLevel;
}

export interface StudioRevision {
  id: string;
  targetKey: string;
  label: string;
  actorId: string;
  blocks: CmsBlock[];
  createdAt: string;
}

export interface StudioFormSubmissionField {
  label: string;
  value: string;
}

export interface StudioFormSubmission {
  id: string;
  formId: string;
  formTitle: string;
  pageKey: string;
  fields: StudioFormSubmissionField[];
  status: 'new' | 'read' | 'archived';
  createdAt: string;
}

export type StudioLogoMode = 'logo_and_text' | 'logo_only' | 'text_only';

export interface StudioThemeConfig {
  brandName: string;
  tagline: string;
  logoUrl?: string;
  logoDarkUrl?: string;
  logoIcon?: string;
  logoMode?: StudioLogoMode;
  logoHeightPx?: number;
  logoRadiusPx?: number;
  headerBgHex?: string;
  headerCtaLabel?: string;
  primaryHex: string;
  accentHex: string;
  radiusPreset: 'sharp' | 'rounded' | 'soft';
  defaultDark: boolean;
  footerText: string;
}

export interface StudioMediaAsset {
  id: string;
  filename: string;
  label: string;
  url: string;
  mime: string;
  size: number;
  createdAt: string;
}

export interface StudioSavedTemplate {
  id: string;
  name: string;
  category: string;
  block: CmsBlock;
  isGlobal?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export type StudioPluginStatus = 'active' | 'inactive' | 'error';

/** Server-validated plugin metadata; executable plugin code is never stored here. */
export interface StudioPlugin {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  status: StudioPluginStatus;
  permissions: Array<'content.read' | 'content.write' | 'media.read' | 'forms.submit'>;
  widgetTypes: CmsBlockType[];
  installedAt: string;
  updatedAt: string;
}

export interface StudioFeatureFlags {
  enableShop: boolean;
  enableMobileVisit: boolean;
  enableClub: boolean;
  enableStories: boolean;
  enableMapPreview: boolean;
  enableProviderRegistration: boolean;
  enablePromoBanner: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface CustomQuickTile {
  id: string;
  title: string;
  icon: string;
  action: string;
  tone: 'emerald' | 'blue' | 'teal' | 'amber' | 'indigo' | 'rose';
  enabled: boolean;
}

export interface StudioConfig {
  theme: StudioThemeConfig;
  features: StudioFeatureFlags;
  customTiles: CustomQuickTile[];
  media?: StudioMediaAsset[];
  templates?: StudioSavedTemplate[];
  plugins?: StudioPlugin[];
  systemTemplates?: Partial<Record<StudioSystemTemplateKey, StudioSystemTemplate>>;
  popups?: StudioPopup[];
  designSystem?: StudioDesignSystem;
  headerNav?: StudioNavItem[];
  headerOptions?: StudioHeaderOptions;
  roleManager?: StudioRoleManagerConfig;
  revisions?: StudioRevision[];
  formSubmissions?: StudioFormSubmission[];
}

export interface StudioPublicPageLink {
  id: string;
  slug: string;
  title: string;
  showInNav: boolean;
  showInFooter: boolean;
}

export interface StudioPublicConfig
  extends Omit<StudioConfig, 'revisions' | 'formSubmissions' | 'roleManager' | 'media' | 'plugins'> {
  pages: StudioPublicPageLink[];
  promoEndDate: string;
}

export type PlatformTxKind = 'income' | 'expense' | 'payout' | 'refund';

export interface PlatformTransaction {
  id: string;
  kind: PlatformTxKind;
  category: string;
  title: string;
  amount: number;
  method: PaymentMethod | 'gateway';
  date: string;
  note?: string;
  referenceId?: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  meta: Record<string, unknown>;
  requestId: string;
  createdAt: string;
}

export interface AppLogEntry {
  id: string;
  level: 'info' | 'warn' | 'error';
  requestId: string;
  module: string;
  message: string;
  latencyMs: number;
  statusCode?: number;
  method?: string;
  path?: string;
  source?: 'backend' | 'frontend';
  details?: string;
  createdAt: string;
}

export type DeveloperIncidentSeverity = 'critical' | 'high' | 'medium' | 'low';
export type DeveloperIncidentStatus = 'open' | 'analysing' | 'proposed' | 'resolved' | 'ignored';

export interface DeveloperIncident {
  id: string;
  fingerprint: string;
  severity: DeveloperIncidentSeverity;
  status: DeveloperIncidentStatus;
  category: string;
  title: string;
  summary: string;
  firstSeenAt: string;
  lastSeenAt: string;
  occurrenceCount: number;
  requestIds: string[];
  logIds: string[];
  route?: string;
  diagnosis?: string;
  confidence?: number;
  runbook: string[];
  createdAt: string;
  updatedAt: string;
}

export type DeveloperFixProposalStatus = 'draft' | 'tests_passed' | 'awaiting_approval' | 'approved' | 'rejected' | 'rolled_back';

export interface DeveloperFixProposal {
  id: string;
  incidentId: string;
  status: DeveloperFixProposalStatus;
  rationale: string;
  files: { path: string; diff: string }[];
  testPlan: string[];
  testResult?: { lint: string; test: string; build: string; checkedAt: string };
  approvedBy?: string;
  approvedAt?: string;
  appliedCommit?: string;
  rollbackRef?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeveloperScanRun {
  id: string;
  kind: 'nightly' | 'manual';
  status: 'running' | 'completed' | 'failed';
  startedAt: string;
  finishedAt?: string;
  inspectedLogs: number;
  createdIncidentIds: string[];
  summary?: string;
  error?: string;
}

export interface TelemetrySnapshot {
  uptimeSec: number;
  memoryRssMb: number;
  memoryHeapMb: number;
  totalRequests: number;
  errorRequests: number;
  clientErrors: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  statusBuckets: { ok: number; redirect: number; clientErr: number; serverErr: number };
  recentRequests: { latencyMs: number; statusCode: number; path: string; method: string; at: string }[];
  topRoutes: { route: string; count: number; avgLatencyMs: number; errors: number }[];
}

export type SmsReminderStatus =
  | 'scheduled'
  | 'sent'
  | 'sandbox_sent'
  | 'failed'
  | 'cancelled'
  | 'disabled'
  | 'skipped_past';

export interface SmsReminderLog {
  id: string;
  providerId: string;
  bookingId: string;
  customerName: string;
  recipientMobile: string;
  serviceTitle: string;
  staffName?: string;
  bookingDate: string;
  bookingTime: string;
  message: string;
  scheduledFor: string;
  sentAt?: string;
  status: SmsReminderStatus;
  trigger: 'auto_24h' | 'manual' | 'subscription_expiry';
  channel: 'sms_gateway' | 'sandbox_log';
  errorMessage?: string;
  createdAt: string;
}

export interface AvailableSlot {
  time: string;
  available: boolean;
  availableStaffCount?: number;
  availableStaffIds?: string[];
}

export const DEFAULT_SMS_REMINDER_TEMPLATE =
  'سلام {name} عزیز، یادآوری نوبت {service} با {staff} در {salon} برای {date} ساعت {time}. آراسته';

export interface StaffPayrollRow {
  staffId: string;
  name: string;
  title: string;
  avatarUrl?: string;
  isActive: boolean;
  staffRole: StaffRoleType;
  employmentType: StaffEmploymentType;
  compensationType: StaffCompensationType;
  hasSelfProfile: boolean;
  mobile?: string;
  baseSalary: number;
  commissionPct: number;
  completedBookingsCount: number;
  upcomingBookingsCount: number;
  workedMinutes: number;
  ratingAvg: number;
  ratingCount: number;
  serviceRevenue: number;
  earnedCommission: number;
  bonuses: number;
  deductions: number;
  advances: number;
  grossEntitlement: number;
  netPayable: number;
  paidSalary: number;
  paidCommission: number;
  paidTotal: number;
  pendingAmount: number;
  inventoryWithdrawalsCount: number;
  inventoryConsumableCost: number;
  salonNetContribution: number;
  adjustments: StaffPayrollAdjustment[];
  payments: LedgerEntry[];
}

export interface AccountingCategoryBreakdown {
  category: string;
  count: number;
  amount: number;
}

export interface AccountingReportResponse {
  jmonth: string;
  periodLabel: string;
  scope: 'month' | 'all';
  totals: {
    collectedIncome: number;
    creditIncome: number;
    grossIncome: number;
    recordedExpense: number;
    cashNet: number;
    totalPayrollNetPayable: number;
    totalPayrollPaid: number;
    totalPayrollPending: number;
    operatingNetAfterPayroll: number;
    profitMarginPct: number;
    consumablesUsedCost: number;
    inventoryStockValue: number;
    totalCustomerDebt: number;
  };
  incomeByCategory: AccountingCategoryBreakdown[];
  expenseByCategory: AccountingCategoryBreakdown[];
  paymentMethods: { method: PaymentMethod; count: number; amount: number }[];
  payrollRows: StaffPayrollRow[];
  serviceStaffPerformance: StaffPayrollRow[];
  supportStaffPayroll: StaffPayrollRow[];
  ledger: LedgerEntry[];
  inventoryConsumptionByStaff: {
    staffId: string;
    staffName: string;
    withdrawalsCount: number;
    totalUnits: number;
    totalCost: number;
  }[];
  inventoryConsumptionByItem: {
    itemId: string;
    itemName: string;
    unit: string;
    totalQty: number;
    totalCost: number;
  }[];
}

export interface StaffSelfPortalResponse {
  salon: {
    id: string;
    displayName: string;
    avatarUrl: string;
    neighborhood: string;
  };
  profile: {
    id: string;
    name: string;
    title: string;
    avatarUrl: string;
    bio?: string;
    yearsExperience?: number;
    employmentType: StaffEmploymentType;
    compensationType: StaffCompensationType;
    baseSalary: number;
    commissionPct: number;
    mobile?: string;
    ratingAvg: number;
    ratingCount: number;
    serviceTitles: string[];
    offDates: string[];
    isActive: boolean;
  };
  jmonth: string;
  periodLabel: string;
  performance: {
    completedBookingsCount: number;
    upcomingBookingsCount: number;
    workedMinutes: number;
    serviceRevenue: number;
    avgTicket: number;
    inventoryWithdrawalsCount: number;
    totalWithdrawalsUnits: number;
  };
  payroll: {
    baseSalary: number;
    commissionPct: number;
    commissionBaseRevenue: number;
    earnedCommission: number;
    bonuses: number;
    deductions: number;
    advances: number;
    grossEntitlement: number;
    netPayable: number;
    paidSalary: number;
    paidCommission: number;
    paidTotal: number;
    pendingAmount: number;
    adjustments: StaffPayrollAdjustment[];
    payments: LedgerEntry[];
  };
  bookings: {
    id: string;
    customerName: string;
    serviceTitle: string;
    date: string;
    startTime: string;
    endTime: string;
    status: BookingStatus;
    priceSnapshot: number;
    source?: 'online' | 'walk_in' | 'phone';
    paymentStatus?: 'unpaid' | 'paid' | 'credit';
  }[];
  recentEarnings: {
    id: string;
    title: string;
    category: string;
    amount: number;
    date: string;
    method: PaymentMethod;
    clientName?: string;
  }[];
  reviews: {
    id: string;
    customerName: string;
    rating: number;
    staffRating?: number;
    comment: string;
    createdAt: string;
  }[];
  inventory: StaffInventoryItem[];
  myMovements: StaffInventoryMovement[];
}

export type StampCardRewardType = 'percent' | 'fixed' | 'free_service';
export type StampCardTheme = 'teal' | 'emerald' | 'obsidian' | 'amber' | 'rose';

export interface StampCardConfig {
  enabled: boolean;
  title: string;
  targetStamps: number; // 3..12
  rewardType: StampCardRewardType;
  rewardValue: number; // % (5..100) or Toman for fixed
  rewardLabel: string;
  rewardServiceId?: string;
  rewardValidDays: number;
  theme?: StampCardTheme;
}

export interface ProviderBirthdaySettings {
  remindDaysBefore: number; // Default 7
  autoSendGift: boolean;
  defaultDiscountPct: number;
  defaultGiftCashback: number;
  validDays: number;
  messageTemplate?: string;
}

export interface BirthdayAlertLog {
  id: string;
  providerId: string;
  clientKey: string; // normalized mobile or clientId/userId
  clientName: string;
  jalaliYear: number;
  notifiedSalonAt: string;
  giftSentAt?: string;
  giftOfferCode?: string;
  giftDiscountPct?: number;
  giftCashback?: number;
  autoSent?: boolean;
}

export type GiftCardOccasion = 'birthday' | 'anniversary' | 'thanks' | 'celebration' | 'custom';
export type GiftCardTheme = 'obsidian_gold' | 'emerald_silk' | 'teal_atelier' | 'rose_velvet' | 'pearl_sage';

export interface GiftCardRedemption {
  id: string;
  amount: number;
  bookingId?: string;
  providerId?: string;
  providerName?: string;
  redeemedAt: string;
  note?: string;
}

export interface DigitalGiftCard {
  id: string;
  code: string;
  senderUserId?: string;
  senderName: string;
  issuedByProviderId?: string;
  providerId?: string; // undefined = valid at all Arasteh centers
  providerName: string;
  recipientName: string;
  recipientMobile: string;
  occasion: GiftCardOccasion;
  message: string;
  theme: GiftCardTheme;
  initialAmount: number;
  remainingAmount: number;
  status: 'active' | 'partially_used' | 'redeemed' | 'cancelled';
  expiresAt: string;
  paymentMode: 'sandbox_demo' | 'salon_desk';
  redemptions: GiftCardRedemption[];
  createdAt: string;
}

export interface AftercareCard {
  id: string;
  providerId: string;
  providerName: string;
  providerAvatarUrl?: string;
  bookingId?: string;
  customerUserId?: string;
  customerName: string;
  customerMobile: string;
  serviceId?: string;
  serviceTitle: string;
  staffId?: string;
  staffName?: string;
  title: string;
  durationLabel: string;
  dos: string[];
  donts: string[];
  checkedDoIndices: number[];
  beautyFormula?: string;
  productsRecommended?: string;
  nextVisitDays?: number;
  nextVisitDate?: string; // YYYY-MM-DD
  extraNote?: string;
  createdAt: string;
  updatedAt: string;
}

export type WaitlistTimeWindow = 'any' | 'morning' | 'afternoon' | 'evening';
export type WaitlistStatus = 'waiting' | 'notified' | 'booked' | 'cancelled' | 'expired';

export interface WaitlistEntry {
  id: string;
  providerId: string;
  providerName: string;
  providerSlug?: string;
  providerAvatarUrl?: string;
  serviceId: string;
  serviceTitle: string;
  staffId?: string;
  staffName?: string;
  customerUserId: string;
  customerName: string;
  customerMobile: string;
  preferredDate: string; // YYYY-MM-DD
  timeWindow: WaitlistTimeWindow;
  note?: string;
  loyaltyTier: LoyaltyTier;
  loyaltyTierLabel: string;
  loyaltyPoints: number;
  completedVisitsAtProvider: number;
  priorityScore: number;
  status: WaitlistStatus;
  notifiedAt?: string;
  notifiedSlot?: string;
  createdAt: string;
}

export interface RebookReminderItem {
  lastBookingId: string;
  providerId: string;
  providerName: string;
  providerSlug?: string;
  providerAvatarUrl?: string;
  serviceId: string;
  serviceTitle: string;
  staffId?: string;
  staffName?: string;
  lastVisitDate: string;
  intervalDays: number;
  dueDate: string;
  daysUntilDue: number; // <= 0 overdue/today, 1..7 due soon
  status: 'overdue' | 'due_soon' | 'upcoming';
  priceSnapshot: number;
}

export interface CustomerStampCardItem {
  providerId: string;
  providerName: string;
  providerSlug?: string;
  providerAvatarUrl?: string;
  completedVisits: number;
  currentStamps: number;
  targetStamps: number;
  remainingStamps: number;
  completedCardsCount: number;
  config: StampCardConfig;
  activeRewardCode?: string;
  activeRewardLabel?: string;
}

export interface UpcomingBirthdayItem {
  clientKey: string;
  clientId?: string;
  customerUserId?: string;
  clientName: string;
  clientMobile: string;
  avatarUrl?: string;
  birthMonth: number;
  birthDay: number;
  birthYear?: number;
  birthdayLabel: string;
  nextBirthdayYmd: string;
  targetJalaliYear: number;
  daysUntil: number;
  isWithinAlertWindow: boolean;
  salonNotifiedAt?: string;
  giftSentAt?: string;
  giftOfferCode?: string;
  giftDiscountPct?: number;
  giftCashback?: number;
  autoSent?: boolean;
  visitsCount: number;
  totalSpent: number;
  loyaltyBalance: number;
}

export interface ProviderRebookDueItem {
  key: string;
  clientId?: string;
  customerUserId?: string;
  clientName: string;
  clientMobile: string;
  serviceId?: string;
  serviceTitle: string;
  staffName?: string;
  lastVisitDate: string;
  dueDate: string;
  intervalDays: number;
  daysUntilDue: number;
  status: 'overdue' | 'due_soon';
  loyaltyBalance: number;
}

export interface ProviderLoyaltySummary {
  upcomingBirthdayCount: number;
  waitlistCount: number;
  dueRebookCount: number;
  stampCardEnabled: boolean;
  activeGiftCardsCount: number;
  aftercareCount: number;
}
