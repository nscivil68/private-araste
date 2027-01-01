import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Briefcase,
  Cake,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  CreditCard,
  FileText,
  Gift,
  Image as ImageIcon,
  Layers,
  MapPin,
  Megaphone,
  Package,
  Plus,
  ShieldAlert,
  Star,
  Store,
  Trash2,
  Upload,
  Video,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { triggerNotificationFeedback, triggerTapHaptic } from '../lib/feedback';
import {
  AUDIENCE_LABEL,
  BOOKING_STATUS_LABEL,
  COPY,
  formatToman,
  getJalaaliDateFull,
  getJalaaliDayLabel,
  getJalaaliDayLongLabel,
  RISK_TIER_LABEL,
  toPersianDigits,
  VERIFICATION_STATUS_LABEL,
} from '../shared/fa';
import { getTehranTodayJalali } from '../shared/jalali';
import { suggestRepeatIntervalDays } from '../shared/loyalty';
import type {
  AccountingReportResponse,
  AdCampaign,
  AdReportData,
  Audience,
  Booking,
  ClientPackage,
  CustomerDossier,
  DeliveryMode,
  GeoPoint,
  InventoryItem,
  InventoryMovement,
  LedgerEntry,
  PortfolioItem,
  ProviderCustomerOffer,
  ProviderEntitlements,
  ProviderLoyaltySummary,
  ProviderProfile,
  ProviderService,
  ProviderStaff,
  SalonClient,
  ServiceType,
  SmsReminderLog,
  StaffPayrollAdjustment,
  StudioPublicConfig,
  Subscription,
  SubscriptionPlan,
  UpcomingBirthdayItem,
  User,
} from '../shared/types';
import type { StudioDynamicContext, StudioViewerContext } from '../lib/studioProCatalog';
import { AdReportView } from './AdReportView';
import { Interactive3DTile, ProBadge3D, Tactile3DSprite } from './ArastehIcons3D';
import { BookingDetailsModal } from './BookingDetailsModal';
import { ProviderCalendarAndMarketing } from './ProviderCalendarAndMarketing';
import { WorkspaceAnalyticsPanel } from './WorkspaceAnalyticsPanel';
import type { ProviderSection, ProviderShellSummary } from './ProviderWorkspaceShell';
import {
  SalonAccountingAndCrm,
  type AccountingSummary,
  type RecallAlert,
  type SalonAnalytics,
} from './SalonAccountingAndCrm';
import { SalonInventoryView } from './SalonInventoryView';
import { SalonLoyaltyHub } from './SalonLoyaltyHub';
import { SalonOperationsHub } from './SalonOperationsHub';
import { SalonReceptionDesk } from './SalonReceptionDesk';
import { SellerPortalWorkspace, type SellerMineResponse } from './SellerPortalWorkspace';
import { ShimmerBlock } from './SnappPrimitives';
import { StaffProfilePortal, type StaffSection } from './StaffProfilePortal';
import { StudioTemplateLayout } from './StudioTemplateLayout';
import { TehranMap } from './TehranMap';

export type { ProviderSection, ProviderShellSummary };

interface ProviderPortalViewProps {
  user: User | null;
  categories: ServiceType[];
  section?: ProviderSection;
  shellMode?: boolean;
  onSectionChange?: (next: ProviderSection) => void;
  onSummaryChange?: (summary: ProviderShellSummary) => void;
  onRequireAuth: () => void;
  onOpenProviderAuth?: () => void;
  onSwitchToCustomer?: () => void;
  studio?: StudioPublicConfig;
  dynamicContext?: StudioDynamicContext;
  viewer?: StudioViewerContext;
  onStudioAction?: (action: string) => void;
}

interface ProviderMineResponse {
  provider: ProviderProfile | null;
  services: ProviderService[];
  portfolio: PortfolioItem[];
  stories?: PortfolioItem[];
  bookings: Booking[];
  subscription?: Subscription;
  contactViewCount: number;
  campaigns: AdCampaign[];
  staff?: ProviderStaff[];
  allStaff?: ProviderStaff[];
  smsReminders?: SmsReminderLog[];
  smsGatewayConfigured?: boolean;
  ledger?: LedgerEntry[];
  salonClients?: SalonClient[];
  clientPackages?: ClientPackage[];
  inventory?: InventoryItem[];
  inventoryMovements?: InventoryMovement[];
  payrollAdjustments?: StaffPayrollAdjustment[];
  accountingReport?: AccountingReportResponse;
  recallAlerts?: RecallAlert[];
  analytics?: SalonAnalytics;
  accountingSummary?: AccountingSummary;
  vipOffers?: ProviderCustomerOffer[];
  loyaltySummary?: ProviderLoyaltySummary;
  upcomingBirthdays?: UpcomingBirthdayItem[];
  entitlements?: ProviderEntitlements;
  linkedSellerId?: string | null;
  plans: SubscriptionPlan[];
  promoEndDate: string;
  serverNowIso?: string;
}

export function ProviderPortalView({
  user,
  categories,
  section: controlledSection,
  shellMode = false,
  onSectionChange,
  onSummaryChange,
  onRequireAuth,
  onOpenProviderAuth,
  onSwitchToCustomer,
  studio,
  dynamicContext,
  viewer,
  onStudioAction,
}: ProviderPortalViewProps) {
  const [internalSection, setInternalSection] = useState<ProviderSection>('overview');
  const section = controlledSection ?? internalSection;
  const setSection = useCallback(
    (next: ProviderSection) => {
      setInternalSection(next);
      onSectionChange?.(next);
    },
    [onSectionChange]
  );

  const [queueFilter, setQueueFilter] = useState<'pending' | 'confirmed' | 'all'>('all');
  const [operationsTabRequest, setOperationsTabRequest] = useState<{ tab: 'packages' | 'shifts'; seq: number }>({
    tab: 'packages',
    seq: 0,
  });
  const [autoConfirmSaving, setAutoConfirmSaving] = useState(false);
  const [loadingPortal, setLoadingPortal] = useState(false);
  const [data, setData] = useState<ProviderMineResponse | null>(null);
  const [adReport, setAdReport] = useState<AdReportData | null>(null);
  const [sellerData, setSellerData] = useState<SellerMineResponse | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [prefillClient, setPrefillClient] = useState<SalonClient | null>(null);
  const [detailBooking, setDetailBooking] = useState<Booking | null>(null);
  const [detailMeta, setDetailMeta] = useState<{ justConfirmed: boolean; dossier: CustomerDossier | null }>({
    justConfirmed: false,
    dossier: null,
  });

  // Service creation form
  const [srvTitle, setSrvTitle] = useState('');
  const [srvTypeId, setSrvTypeId] = useState<number>(1);
  const [srvAudience, setSrvAudience] = useState<Audience>('women');
  const [srvDelivery, setSrvDelivery] = useState<DeliveryMode>('in_place');
  const [srvPrice, setSrvPrice] = useState(950000);
  const [srvDuration, setSrvDuration] = useState(45);
  const [srvRepeatDays, setSrvRepeatDays] = useState<string>('');

  // Service Area Editor state
  const [areaMode, setAreaMode] = useState<'radius' | 'polygon'>('radius');
  const [areaRadiusKm, setAreaRadiusKm] = useState(10);
  const [polygonPts, setPolygonPts] = useState<GeoPoint[]>([]);
  const [freeKm, setFreeKm] = useState(3);
  const [perKm, setPerKm] = useState(30000);

  // Portfolio add form
  const [pfTitle, setPfTitle] = useState('');
  const [pfCaption, setPfCaption] = useState('');
  const [pfServiceId, setPfServiceId] = useState('');
  const [pfStaffId, setPfStaffId] = useState('');
  const [pfIsBeforeAfter, setPfIsBeforeAfter] = useState(false);
  const [pfConsent, setPfConsent] = useState(true);
  const [pfPlacement, setPfPlacement] = useState<'portfolio' | 'story'>('portfolio');
  const [pfMediaFile, setPfMediaFile] = useState<File | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Free-shop bundle activation shortcut state
  const [activatingBundle, setActivatingBundle] = useState(false);

  // Subscription checkout modal & instant activation receipt
  const [checkoutPlan, setCheckoutPlan] = useState<SubscriptionPlan | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [lastActivationReceipt, setLastActivationReceipt] = useState<{
    planName: string;
    invoiceNo: string;
    endsAt: string;
    amount: number;
  } | null>(null);

  const [allCategories, setAllCategories] = useState<ServiceType[]>(categories);

  const todayYmd = useMemo(() => getTehranTodayJalali().ymd, []);
  const todayLongLabel = useMemo(() => getJalaaliDayLongLabel(todayYmd), [todayYmd]);

  const loadData = useCallback(() => {
    apiFetch<{ items: ServiceType[] }>('/categories?kind=service')
      .then((res) => setAllCategories(res.items))
      .catch(() => {});
    if (!user) return;
    const isOwner = user.roles.includes('provider_owner') || user.roles.includes('admin');
    const isSel = user.roles.includes('seller') || user.roles.includes('admin');
    const tasks: Promise<unknown>[] = [];
    if (isOwner || isSel) setLoadingPortal(true);
    if (isOwner) {
      tasks.push(
        apiFetch<ProviderMineResponse>('/provider/mine')
          .then((res) => {
            setData(res);
            if (res.provider?.serviceArea) {
              setAreaMode(res.provider.serviceArea.mode);
              setAreaRadiusKm(Math.round(res.provider.serviceArea.radiusM / 1000));
              setPolygonPts(res.provider.serviceArea.polygon || []);
              setFreeKm(res.provider.serviceArea.travelFeeRule.freeKm);
              setPerKm(res.provider.serviceArea.travelFeeRule.perKm);
            }
          })
          .catch(() => {})
      );
      tasks.push(
        apiFetch<AdReportData>('/provider/mine/ad-reports')
          .then(setAdReport)
          .catch(() => setAdReport(null))
      );
    } else {
      setData(null);
      setAdReport(null);
    }
    if (isSel) {
      tasks.push(
        apiFetch<SellerMineResponse>('/seller/mine')
          .then(setSellerData)
          .catch(() => {})
      );
    } else {
      setSellerData(null);
    }
    Promise.allSettled(tasks).finally(() => setLoadingPortal(false));
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!user) return;
    const ownerOrAdmin = user.roles.includes('provider_owner') || user.roles.includes('admin');
    const staffOnly =
      user.roles.includes('provider_staff') && !ownerOrAdmin && !user.roles.includes('seller');
    if (staffOnly) {
      if (!section.startsWith('staff_')) setSection('staff_overview');
      return;
    }
    if (user.roles.includes('seller') && !ownerOrAdmin && section !== 'seller') {
      setSection('seller');
    }
  }, [user, section, setSection]);

  useEffect(() => {
    if (!onSummaryChange || !user) return;
    const ownerOrAdmin = user.roles.includes('provider_owner') || user.roles.includes('admin');
    const staffOnly =
      user.roles.includes('provider_staff') && !ownerOrAdmin && !user.roles.includes('seller');
    if (staffOnly) return;
    const bookings = data?.bookings || [];
    const pendingCount = bookings.filter((b) => b.status === 'pending').length;
    const todayCount = bookings.filter(
      (b) => b.date === todayYmd && b.status !== 'cancelled' && b.status !== 'rejected'
    ).length;
    onSummaryChange({
      businessName:
        data?.provider?.displayName ||
        sellerData?.seller.shopName ||
        (ownerOrAdmin ? 'مرکز خدمات آراسته' : 'فروشگاه من در آراسته'),
      avatarUrl: data?.provider?.avatarUrl || user.avatarUrl,
      roleLabel: data?.provider
        ? RISK_TIER_LABEL[data.provider.maxRiskTier]
        : sellerData?.seller
        ? 'فروشنده تأییدشده'
        : ownerOrAdmin
        ? 'پنل سرویس‌دهنده'
        : 'پنل فروشنده',
      pendingCount,
      todayCount,
      recallCount: (data?.recallAlerts || []).length,
      lowStockCount: data?.analytics?.lowStockCount || 0,
      inquiriesCount: (sellerData?.inquiries || []).length,
      loyaltyAlertCount:
        (data?.loyaltySummary?.upcomingBirthdayCount || 0) + (data?.loyaltySummary?.waitlistCount || 0),
      verificationStatus: data?.provider?.verificationStatus || sellerData?.seller.verificationStatus,
    });
  }, [data, sellerData, todayYmd, user, onSummaryChange]);

  const handleOpenAuth = onOpenProviderAuth || onRequireAuth;

  const isOwnerOrAdmin = Boolean(
    user && (user.roles.includes('provider_owner') || user.roles.includes('admin'))
  );
  const isStaffOnly = Boolean(
    user &&
      user.roles.includes('provider_staff') &&
      !isOwnerOrAdmin &&
      !user.roles.includes('seller')
  );
  const isProviderOrAdmin = isOwnerOrAdmin || isStaffOnly;
  const isSellerOrAdmin = Boolean(user && (user.roles.includes('seller') || user.roles.includes('admin')));

  if (!user || (!isProviderOrAdmin && !isSellerOrAdmin)) {
    const isCustomerLoggedIn = Boolean(user);
    return (
      <div className="pro-workspace mx-auto max-w-6xl px-4 lg:px-8 py-6 sm:py-10">
        <div className="overflow-hidden rounded-[26px] border border-[var(--line)] bg-[var(--card)] shadow-[var(--shadow-card)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="order-2 lg:order-1 lg:col-span-7 p-6 sm:p-9 flex flex-col justify-between space-y-7">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <ProBadge3D className="h-11 w-11 text-xs rounded-2xl" />
                  <div className="text-xs font-bold text-[var(--mut)]">
                    <span className="text-[var(--pro-ink)] font-extrabold">آراسته‌پرو</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>اپلیکیشن اختصاصی سالن‌ها، کلینیک‌ها و فروشگاه‌ها</span>
                  </div>
                </div>

                <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight text-[var(--ink)] [text-wrap:balance]">
                  {isCustomerLoggedIn
                    ? 'فضای سرویس‌دهندگان از حساب مشتری جداست'
                    : 'میز کار کامل مدیریت سالن، کلینیک و فروش محصولات'}
                </h1>

                <p className="text-sm leading-relaxed text-[var(--mut)] max-w-xl">
                  {isCustomerLoggedIn
                    ? `شما اکنون با حساب مشتری «${user?.firstName}» وارد شده‌اید. برای ورود به پنل اختصاصی آراسته‌پرو (تقویم کاری، پذیرش حضوری، صندوق و انبار)، با حساب سرویس‌دهنده یا فروشنده وارد شوید.`
                    : 'با ورود به حساب سرویس‌دهنده، مستقیماً وارد فضای کاری اختصاصی با تقویم شمسی، پذیرش آنلاین و حضوری، پرونده مراجعین، حسابداری و گزارش تبلیغات می‌شوید.'}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  {[
                    {
                      title: 'پذیرش و تقویم ظرفیت',
                      detail: 'تأیید نوبت آنلاین، ثبت مراجعه حضوری و مدیریت ساعات باز و تخفیف روزانه',
                      icon: CalendarPlus,
                    },
                    {
                      title: 'صندوق، فاکتور و پورسانت',
                      detail: 'ثبت درآمد و هزینه روزانه، تسویه آنی و محاسبه خودکار سهم پرسنل',
                      icon: Wallet,
                    },
                    {
                      title: 'پرونده مشتری و یادآور',
                      detail: 'تاریخچه مراجعات، یادآوری بازگشت مشتری و ارسال کد تخفیف VIP',
                      icon: Users,
                    },
                    {
                      title: 'مدیریت خدمات و فروشگاه',
                      detail: 'تعریف تعرفه‌ها، محدوده اعزام سیار، انبار و فروش محصولات مراقبتی',
                      icon: Store,
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.title}
                        className="flex items-start gap-3 rounded-2xl border border-[var(--line)] bg-[var(--bg-soft)] p-3.5"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--status-ok-bg)] text-[var(--pro-ink)]">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[var(--ink)]">{item.title}</div>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--mut)]">{item.detail}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 border-t border-[var(--line)] pt-5">
                <p className="text-xs font-bold text-[var(--pro-ink)]">{COPY.promoNotice}</p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      triggerTapHaptic(10);
                      handleOpenAuth();
                    }}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-6 text-sm font-extrabold text-white shadow-sm hover:bg-[var(--acc-deep)] transition-colors whitespace-nowrap"
                  >
                    <Briefcase className="h-4 w-4" />
                    <span>{isCustomerLoggedIn ? 'تغییر حساب به سرویس‌دهنده' : 'ورود سرویس‌دهنده / فروشنده'}</span>
                  </button>
                  {onSwitchToCustomer && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerTapHaptic(6);
                        onSwitchToCustomer();
                      }}
                      className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-5 text-xs font-bold text-[var(--ink)] hover:border-[var(--pro)] transition-colors whitespace-nowrap"
                    >
                      <ArrowRight className="h-4 w-4" />
                      <span>بازگشت به صفحه مشتری</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="order-1 lg:order-2 lg:col-span-5 relative min-h-[240px] lg:min-h-full pro-hero-gradient overflow-hidden">
              <img
                src="/src/assets/images/splash_salon_suite_1797323465706.jpg"
                alt="میز مدیریت هوشمند سالن و کلینیک در آراسته‌پرو"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover opacity-85"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#061F20]/95 via-[#072E2F]/35 to-transparent" />
              <div className="absolute inset-x-5 bottom-5 space-y-1.5 text-white">
                <div className="text-[11px] font-bold text-[#5EEAD4]">
                  کلینیک آوا (۰۹۱۲۳۳۳۳۳۳۳) · متخصص یاسمن (۰۹۱۲۵۵۵۵۵۵۱) · فروشگاه روژا (۰۹۱۲۴۴۴۴۴۴۴)
                </div>
                <div className="text-base font-extrabold leading-snug">
                  محیط کاری جداگانه و سریع برای مدیریت روزانه کسب‌وکار زیبایی
                </div>
                <p className="text-xs text-white/80 leading-relaxed">
                  پس از ورود با حساب سرویس‌دهنده، نوار ناوبری و تمام ابزارها متناسب با نقش شما نمایش داده می‌شود.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isStaffOnly && user) {
    const staffSection: StaffSection = section.startsWith('staff_')
      ? (section as StaffSection)
      : 'staff_overview';
    return (
      <div className={shellMode ? 'space-y-6' : 'mx-auto max-w-7xl px-4 lg:px-8 py-6 space-y-6'}>
        <StaffProfilePortal
          user={user}
          section={staffSection}
          onSectionChange={setSection}
          onSummaryChange={onSummaryChange}
          onSwitchToCustomer={onSwitchToCustomer}
          studio={studio}
          dynamicContext={dynamicContext}
          viewer={viewer}
          onStudioAction={onStudioAction}
        />
      </div>
    );
  }

  const handleBookingStatus = async (bookingId: string, status: 'confirmed' | 'rejected' | 'completed') => {
    setNotice(null);
    try {
      const res = await apiFetch<{ booking: Booking; customerDossier?: CustomerDossier }>(
        `/bookings/${bookingId}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        }
      );
      triggerNotificationFeedback(status === 'rejected' ? 'no' : 'ok');
      setNotice({ type: 'ok', text: `وضعیت نوبت به «${BOOKING_STATUS_LABEL[status]}» تغییر یافت.` });
      if (status === 'confirmed' && res.booking) {
        setDetailMeta({ justConfirmed: true, dossier: res.customerDossier || null });
        setDetailBooking(res.booking);
      }
      loadData();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در تغییر وضعیت' });
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/provider/mine/services', {
        method: 'POST',
        body: JSON.stringify({
          title: srvTitle,
          serviceTypeId: srvTypeId,
          audience: srvAudience,
          deliveryMode: srvDelivery,
          priceMin: srvPrice,
          priceMax: srvPrice + 200000,
          durationMin: srvDuration,
          repeatIntervalDays: srvRepeatDays !== '' ? Number(srvRepeatDays) : undefined,
        }),
      });
      setSrvTitle('');
      setSrvRepeatDays('');
      setNotice({ type: 'ok', text: 'خدمت جدید با موفقیت ثبت شد.' });
      loadData();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ثبت خدمت' });
    }
  };

  const handleUpdateServiceRepeat = async (serviceId: string, val: string) => {
    try {
      await apiFetch(`/provider/mine/services/${serviceId}`, {
        method: 'PATCH',
        body: JSON.stringify({ repeatIntervalDays: val === '' ? null : Number(val) }),
      });
      setNotice({ type: 'ok', text: 'دوره یادآوری ترمیم خدمت به‌روزرسانی شد.' });
      loadData();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ذخیره دوره یادآوری' });
    }
  };

  const handleDeleteService = async (serviceId: string) => {
    try {
      await apiFetch(`/provider/mine/services/${serviceId}`, { method: 'DELETE' });
      loadData();
    } catch {
      // ignore
    }
  };

  const handleSaveArea = async () => {
    if (!data?.provider) return;
    setNotice(null);
    try {
      await apiFetch('/provider/mine/service-area', {
        method: 'PUT',
        body: JSON.stringify({
          mode: areaMode,
          center: data.provider.location,
          radiusM: areaRadiusKm * 1000,
          polygon: polygonPts,
          travelFeeRule: { freeKm, perKm },
          isActive: true,
        }),
      });
      setNotice({ type: 'ok', text: 'محدوده پوشش اعزام به محل مشتری ذخیره شد.' });
      loadData();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ذخیره محدوده' });
    }
  };

  const handleAddPortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!pfMediaFile) {
      setNotice({ type: 'err', text: 'اول یک عکس یا ویدیو برای انتشار انتخاب کنید.' });
      return;
    }
    if (pfMediaFile.size > 50 * 1024 * 1024) {
      setNotice({ type: 'err', text: 'حجم فایل نباید بیشتر از ۵۰ مگابایت باشد.' });
      return;
    }
    setUploadingMedia(true);
    try {
      const uploaded = await apiFetch<{ media: { url: string; mediaKind: 'image' | 'video' } }>('/provider/mine/media', {
        method: 'POST',
        body: pfMediaFile,
        headers: {
          'Content-Type': pfMediaFile.type || 'application/octet-stream',
          'X-File-Name': encodeURIComponent(pfMediaFile.name),
        },
      });
      const res = await apiFetch<{ hiddenByMedicalPolicy: boolean }>('/provider/mine/portfolio', {
        method: 'POST',
        body: JSON.stringify({
          title: pfTitle || (pfPlacement === 'story' ? 'استوری جدید' : 'نمونه‌کار جدید'),
          caption: pfCaption.trim() || undefined,
          isBeforeAfter: pfIsBeforeAfter,
          clientConsent: pfConsent,
          serviceId: pfServiceId || data?.services[0]?.id,
          staffId: pfStaffId || undefined,
          mediaUrl: uploaded.media.url,
          mediaKind: uploaded.media.mediaKind,
          placement: pfPlacement,
        }),
      });
      setPfTitle('');
      setPfCaption('');
      setPfServiceId('');
      setPfStaffId('');
      setPfMediaFile(null);
      setPfPlacement('portfolio');
      setNotice({
        type: 'ok',
        text: res.hiddenByMedicalPolicy
          ? 'نمونه‌کار ثبت شد اما به دلیل قوانین سطح ۳ نظام پزشکی (ممنوعیت تصاویر قبل/بعد) در پروفایل عمومی مخفی ماند.'
          : 'نمونه‌کار با موفقیت منتشر شد.',
      });
      loadData();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ثبت نمونه‌کار' });
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleCheckoutPlan = async (plan: SubscriptionPlan) => {
    setCheckingOut(true);
    setNotice(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        message: string;
        invoiceNo?: string;
        subscription?: Subscription;
        transaction?: { amount: number };
      }>('/subscriptions/checkout', {
        method: 'POST',
        body: JSON.stringify({ planId: plan.id }),
      });
      if ((res as { paymentUrl?: string }).paymentUrl) {
        window.location.assign((res as unknown as { paymentUrl: string }).paymentUrl);
        return;
      }
      setCheckoutPlan(null);
      setLastActivationReceipt({
        planName: res.subscription?.planName || plan.name,
        invoiceNo: res.invoiceNo || res.subscription?.lastPaymentRef || '—',
        endsAt: res.subscription?.endsAt || new Date().toISOString(),
        amount: res.transaction?.amount ?? plan.priceTotal ?? plan.priceMonthly,
      });
      setNotice({ type: 'ok', text: res.message });
      triggerNotificationFeedback('ok');
      loadData();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در پرداخت و فعال‌سازی پلن' });
    } finally {
      setCheckingOut(false);
    }
  };

  const handleOpenFreeBundleShop = async () => {
    setActivatingBundle(true);
    setNotice(null);
    try {
      await apiFetch('/seller/mine/activate-from-bundle', { method: 'POST' });
      const shop = await apiFetch<SellerMineResponse>('/seller/mine');
      setSellerData(shop);
      setSection('seller');
      setNotice({
        type: 'ok',
        text: 'پنل فروشگاه شما با اشتراک ۱۲ ماهه سالن به‌صورت رایگان فعال و باز شد!',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'خطا در فعال‌سازی فروشگاه رایگان',
      });
    } finally {
      setActivatingBundle(false);
    }
  };

  const handleToggleAutoConfirm = async () => {
    if (!data?.provider || autoConfirmSaving) return;
    setAutoConfirmSaving(true);
    setNotice(null);
    const nextValue = !data.provider.autoConfirm;
    try {
      const res = await apiFetch<{ provider: ProviderProfile }>('/provider/mine', {
        method: 'PATCH',
        body: JSON.stringify({ autoConfirm: nextValue }),
      });
      triggerTapHaptic(10);
      setData((prev) => (prev ? { ...prev, provider: res.provider } : prev));
      setNotice({
        type: 'ok',
        text: nextValue
          ? 'تأیید خودکار نوبت‌های آنلاین فعال شد.'
          : 'حالت بررسی دستی درخواست‌های نوبت فعال شد.',
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات' });
    } finally {
      setAutoConfirmSaving(false);
    }
  };

  const serviceCats = (allCategories.length > 0 ? allCategories : categories).filter((c) => c.kind === 'service');
  const pendingBookings = (data?.bookings || []).filter((b) => b.status === 'pending');
  const confirmedBookings = (data?.bookings || []).filter((b) => b.status === 'confirmed');
  const todayBookings = (data?.bookings || []).filter(
    (b) => b.date === todayYmd && b.status !== 'cancelled' && b.status !== 'rejected'
  );
  const filteredBookings =
    queueFilter === 'pending'
      ? pendingBookings
      : queueFilter === 'confirmed'
      ? confirmedBookings
      : data?.bookings || [];

  const isWaitingForInitialData =
    loadingPortal && ((section !== 'seller' && isProviderOrAdmin && !data) || (section === 'seller' && !sellerData));

  const portalTpl = studio?.systemTemplates?.provider_portal;
  const portalCtx: StudioDynamicContext = {
    ...dynamicContext,
    salon: {
      name: data?.provider?.displayName || sellerData?.seller.shopName || '',
      neighborhood: data?.provider?.neighborhood || '',
    },
  };

  return (
    <div className={shellMode ? 'space-y-6' : 'mx-auto max-w-7xl px-4 lg:px-8 py-6 space-y-6'}>
      <StudioTemplateLayout
        blocks={portalTpl?.enabled ? portalTpl.blocks : undefined}
        defaultOrder={['SlotProviderWorkspace']}
        studio={studio}
        dynamicContext={portalCtx}
        viewer={viewer}
        pageKey="tpl:provider_portal"
        onAction={onStudioAction}
        customBlockWrapperClass="my-4"
        slots={{
          SlotProviderWorkspace: () => (
            <div className="space-y-6">
      {/* Standalone Workspace Header (hidden when ProviderWorkspaceShell renders sidebar/top bar) */}
      {!shellMode && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[var(--pro)]">
              <span>آراسته‌پرو</span>
              <span>·</span>
              <span>پنل مدیریت مرکز</span>
            </div>
            <h1 className="text-xl font-extrabold text-[var(--ink)]">
              {data?.provider?.displayName || sellerData?.seller.shopName || 'پنل کسب‌وکار آراسته'}
            </h1>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {isProviderOrAdmin &&
              [
                { id: 'overview', label: 'میز کار' },
                { id: 'reception', label: 'پذیرش' },
                { id: 'calendar', label: 'تقویم' },
                { id: 'inventory', label: 'انبارداری' },
                { id: 'accounting', label: 'حسابداری و حقوق' },
                { id: 'crm', label: 'مشتریان' },
                { id: 'services', label: 'خدمات' },
                { id: 'operations', label: 'پرسنل و پکیج' },
                { id: 'area', label: 'اعزام سیار' },
                { id: 'portfolio', label: 'نمونه‌کار' },
                { id: 'marketing', label: 'مارکتینگ' },
                { id: 'ads', label: 'تبلیغات' },
                { id: 'billing', label: 'اشتراک' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSection(tab.id as ProviderSection)}
                  className={`rounded-xl px-3 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    section === tab.id
                      ? 'bg-[var(--primary)] text-white'
                      : 'border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--ink)] hover:border-[var(--pro)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            {isSellerOrAdmin && (
              <button
                type="button"
                onClick={() => setSection('seller')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  section === 'seller'
                    ? 'bg-[var(--primary)] text-white'
                    : 'border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--ink)] hover:border-[var(--pro)]'
                }`}
              >
                <Store className="h-3.5 w-3.5" />
                <span>فروشگاه من</span>
              </button>
            )}
          </div>
        </div>
      )}

      {notice && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs font-bold ${
            notice.type === 'ok'
              ? 'bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]'
              : 'bg-[var(--status-err-bg)] text-[var(--status-err-ink)]'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="بستن پیام">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {isWaitingForInitialData && (
        <div className="space-y-5">
          <ShimmerBlock className="h-36 w-full rounded-[24px]" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <ShimmerBlock className="h-24 rounded-[20px]" />
            <ShimmerBlock className="h-24 rounded-[20px]" />
            <ShimmerBlock className="h-24 rounded-[20px]" />
            <ShimmerBlock className="h-24 rounded-[20px]" />
          </div>
          <ShimmerBlock className="h-64 w-full rounded-[22px]" />
        </div>
      )}

      {/* ==================== PARTNER OVERVIEW (میز کار سرویس‌دهنده) ==================== */}
      {section === 'overview' && data?.provider && (
        <div className="space-y-6">
          {/* Deep Petrol-Teal Command Hero Banner */}
          <section className="pro-hero-gradient rounded-[24px] p-5 sm:p-6 text-white">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex items-start sm:items-center gap-4 min-w-0">
                <img
                  src={data.provider.avatarUrl || '/src/assets/images/provider_skincare_facial_1797239265278.jpg'}
                  alt={data.provider.displayName}
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl border-2 border-white/25 object-cover shrink-0 bg-white/10"
                />
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-semibold text-[#99F6E4]">{todayLongLabel}</div>
                  <h1 className="text-xl sm:text-2xl font-extrabold leading-tight truncate">
                    {data.provider.displayName}
                  </h1>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-white/80 tabular-nums">
                    <span>{VERIFICATION_STATUS_LABEL[data.provider.verificationStatus]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{RISK_TIER_LABEL[data.provider.maxRiskTier]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Star className="h-3.5 w-3.5 fill-[#FBBF24] text-[#FBBF24]" />
                      <span>
                        {toPersianDigits(data.provider.ratingAvg.toFixed(1))} ({toPersianDigits(data.provider.ratingCount)} نظر)
                      </span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{toPersianDigits(data.contactViewCount)} نمایش شماره</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={data.provider.autoConfirm}
                  disabled={autoConfirmSaving}
                  onClick={handleToggleAutoConfirm}
                  className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl bg-white/12 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/18 transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <span>تأیید خودکار نوبت</span>
                  <span
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                      data.provider.autoConfirm ? 'bg-[#2DD4BF]' : 'bg-white/30'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                        data.provider.autoConfirm ? '-translate-x-4' : '-translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerTapHaptic(10);
                    setSection('reception');
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-extrabold text-[#0B3B39] shadow-sm hover:bg-[#F0FDFA] transition-colors whitespace-nowrap"
                >
                  <CalendarPlus className="h-4 w-4" />
                  <span>ثبت نوبت حضوری</span>
                </button>
              </div>
            </div>
          </section>

          {/* Urgent 7-Day Birthday Alert Strip */}
          {(data.loyaltySummary?.upcomingBirthdayCount || 0) > 0 && (() => {
            const urgent = (data.upcomingBirthdays || []).filter((b) => b.isWithinAlertWindow && !b.giftSentAt);
            const names = urgent.slice(0, 3).map((b) => `${b.clientName} (${b.daysUntil === 0 ? 'امروز' : `${toPersianDigits(b.daysUntil)} روز دیگر`})`).join('، ');
            return (
              <section className="rounded-2xl border border-[var(--line)] bg-[var(--status-warn-bg)]/60 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <Cake className="h-5 w-5 text-[var(--status-warn-ink)] shrink-0 mt-0.5 sm:mt-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[var(--status-warn-ink)] tabular-nums">
                      یادآوری تولد: {toPersianDigits(data.loyaltySummary!.upcomingBirthdayCount)} مشتری طی هفته آینده تولدشان است
                    </div>
                    {names && (
                      <div className="text-[11px] text-[var(--status-warn-ink)]/85 mt-0.5 truncate">
                        {names}
                        {urgent.length > 3 ? ` و ${toPersianDigits(urgent.length - 3)} نفر دیگر` : ''}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSection('loyalty')}
                  className="h-9 inline-flex items-center justify-center rounded-xl bg-[var(--pro)] text-white px-4 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ارسال تخفیف تولد
                </button>
              </section>
            );
          })()}

          <WorkspaceAnalyticsPanel
            title="تحلیل رشد و درآمد مرکز"
            subtitle="تفکیک درآمد، روند رزرو و سهم ورودی تبلیغات در کنار مشتریان بازگشتی"
            trendTitle="روند درآمد ثبت‌شده"
            points={(() => {
              const byDate = new Map<string, number>();
              (data.ledger || [])
                .filter((entry) => entry.kind === 'income')
                .forEach((entry) => byDate.set(entry.date, (byDate.get(entry.date) || 0) + entry.amount));
              return Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b)).slice(-8).map(([label, value]) => ({ label: label.slice(5), value }));
            })()}
            kpis={[
              { label: 'درآمد این ماه', value: formatToman(data.accountingSummary?.monthIncome || 0), detail: `هزینه: ${formatToman(data.accountingSummary?.monthExpense || 0)}`, tone: 'green' },
              { label: 'سود عملیاتی ماه', value: formatToman(data.accountingSummary?.monthNet || 0), detail: `حاشیه سود ${toPersianDigits(data.analytics?.profitMarginPct || 0)}٪`, tone: 'blue' },
              { label: 'مشتریان بازگشتی', value: `${toPersianDigits(data.analytics?.repeatClientRatePct || 0)}٪`, detail: `${toPersianDigits((data.salonClients || []).filter((client) => client.visitsCount >= 2).length)} پرونده`, tone: 'pink' },
              { label: 'رزرو منتسب به تبلیغ', value: toPersianDigits(adReport?.summary.bookings || 0), detail: adReport ? `هزینه تبلیغ: ${formatToman(adReport.campaign.spent)}` : 'گزارش تبلیغ در دسترس نیست', tone: 'amber' },
            ]}
            segments={[
              { label: 'رزرو منتسب به تبلیغ', value: adReport?.summary.bookings || 0, tone: 'pink' },
              { label: 'مشتریان بازگشتی', value: (data.salonClients || []).filter((client) => client.visitsCount >= 2).length, tone: 'green' },
              { label: 'رزروهای مستقیم/سایر', value: Math.max(0, data.bookings.filter((booking) => booking.status === 'completed').length - (adReport?.summary.bookings || 0)), tone: 'blue' },
            ]}
            insight={adReport ? `کمپین «${adReport.campaign.title}» تا اینجا ${toPersianDigits(adReport.summary.bookings)} رزرو منتسب ایجاد کرده است.` : 'برای تفکیک ورودی تبلیغات، ابتدا یک کمپین فعال و گزارش‌پذیر ثبت کنید.'}
          />

          {/* 4-Column Full-Width KPI Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
              <div className="text-xs font-medium text-[var(--mut)]">درآمد امروز صندوق</div>
              <div className="mt-1.5 text-lg sm:text-xl font-extrabold text-[var(--pro-ink)] tabular-nums">
                {formatToman(data.accountingSummary?.todayIncome || 0)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
                تراز ماه: {formatToman(data.accountingSummary?.monthNet || 0)}
              </div>
            </div>
            <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
              <div className="text-xs font-medium text-[var(--mut)]">در انتظار تأیید</div>
              <div
                className={`mt-1.5 text-2xl font-extrabold tabular-nums ${
                  pendingBookings.length > 0 ? 'text-[#B45309] dark:text-[#FCD364]' : 'text-[var(--ink)]'
                }`}
              >
                {toPersianDigits(pendingBookings.length)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
                از کل {toPersianDigits(data.bookings.length)} نوبت ثبت‌شده
              </div>
            </div>
            <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
              <div className="text-xs font-medium text-[var(--mut)]">نوبت‌های امروز</div>
              <div className="mt-1.5 text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                {toPersianDigits(todayBookings.length)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
                {toPersianDigits(confirmedBookings.length)} نوبت تأییدشده فعال
              </div>
            </div>
            <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
              <div className="text-xs font-medium text-[var(--mut)]">پرونده مشتریان</div>
              <div className="mt-1.5 text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                {toPersianDigits((data.salonClients || []).length)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
                {toPersianDigits((data.recallAlerts || []).length)} پیگیری بازگشت · {toPersianDigits((data.staff || []).length)} متخصص
              </div>
            </div>
          </section>

          {/* Tactile 3D Business Quick-Action Tiles (3x2 mobile, 6-col desktop) */}
          <section aria-label="ابزارهای پرکاربرد مدیریت" className="grid grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
            {(
              [
                { id: 'calendar', label: 'تقویم و ساعات', sprite: 'booking' as const },
                { id: 'reception', label: 'پذیرش و تسویه', sprite: 'orders' as const },
                { id: 'accounting', label: 'حسابداری و سود', sprite: 'club' as const },
                { id: 'services', label: 'خدمات و تعرفه', sprite: 'beauty' as const },
                { id: 'area', label: 'محدوده سیار', sprite: 'mobile' as const },
                { id: 'inventory', label: 'انبارداری', sprite: 'shop' as const },
              ] as const
            ).map((tile) => (
              <Interactive3DTile
                key={tile.id}
                onClick={() => setSection(tile.id)}
                className="flex flex-col items-center gap-2"
              >
                <div className="snapp-tile-sheen snapp-tile-shadow flex h-[78px] sm:h-[88px] w-full items-center justify-center rounded-[18px] bg-[var(--card)]">
                  <Tactile3DSprite
                    name={tile.sprite}
                    className="h-[52px] w-[52px] sm:h-[58px] sm:w-[58px]"
                    shadowClass="w-8 h-1.5"
                  />
                </div>
                <span className="text-[11px] sm:text-xs font-extrabold text-[var(--ink)] whitespace-nowrap transition-colors group-hover:text-[var(--pro-ink)]">
                  {tile.label}
                </span>
              </Interactive3DTile>
            ))}
          </section>

          {/* 2-Column Operational Body */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Main Column: Live Bookings & Requests Queue */}
            <section className="lg:col-span-8 rounded-[22px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-4 sm:px-5 py-4">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[var(--ink)]">صف درخواست‌ها و نوبت‌های مرکز</h2>
                  <p className="mt-0.5 text-[11px] text-[var(--mut)]">
                    تأیید، مشاهده پرونده مشتری، صدور فاکتور و ارسال به صندوق
                  </p>
                </div>

                {/* Segmented Status Filter */}
                <div className="flex items-center gap-1 rounded-xl bg-[var(--surface)] p-1">
                  {(
                    [
                      { id: 'all', label: `همه (${toPersianDigits(data.bookings.length)})` },
                      { id: 'pending', label: `در انتظار (${toPersianDigits(pendingBookings.length)})` },
                      { id: 'confirmed', label: `تأییدشده (${toPersianDigits(confirmedBookings.length)})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        triggerTapHaptic(6);
                        setQueueFilter(tab.id);
                      }}
                      className={`min-h-[34px] rounded-lg px-3 text-[11px] font-bold whitespace-nowrap transition-colors tabular-nums ${
                        queueFilter === tab.id
                          ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                          : 'text-[var(--mut)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredBookings.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-2">
                  <div className="text-sm font-bold text-[var(--ink)]">
                    {queueFilter === 'pending'
                      ? 'درخواستی در انتظار تأیید نیست'
                      : queueFilter === 'confirmed'
                      ? 'نوبت تأییدشده فعالی وجود ندارد'
                      : 'هنوز نوبتی برای مرکز ثبت نشده است'}
                  </div>
                  <p className="text-xs text-[var(--mut)]">
                    می‌توانید از بخش پذیرش، نوبت حضوری یا تلفنی جدید ثبت کنید.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--line)]">
                  {filteredBookings.map((bk) => {
                    const sourceText =
                      bk.source === 'walk_in' ? 'حضوری' : bk.source === 'phone' ? 'تلفنی' : 'آنلاین';
                    const statusColor =
                      bk.status === 'pending'
                        ? 'text-[#B45309] dark:text-[#FCD364]'
                        : bk.status === 'confirmed' || bk.status === 'completed'
                        ? 'text-[var(--pro-ink)]'
                        : 'text-[var(--status-err-ink)]';
                    return (
                      <div
                        key={bk.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-4 sm:px-5 py-4 hover:bg-[var(--bg-soft)]/50 transition-colors"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <img
                            src={bk.customerAvatarUrl || '/avatars/avatar-f-1.svg'}
                            alt={bk.customerName}
                            referrerPolicy="no-referrer"
                            className="h-11 w-11 rounded-full border border-[var(--line)] object-cover shrink-0 bg-[var(--surface)]"
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-[var(--ink)]">
                              <span>{bk.customerName}</span>
                              <span aria-hidden="true" className="text-[var(--mut)] font-normal">·</span>
                              <span className="truncate">{bk.serviceTitle}</span>
                              {bk.vipOfferCode && (
                                <span className="text-[11px] font-bold text-[var(--pro-ink)]">
                                  (کد VIP: {bk.vipOfferCode})
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--mut)] tabular-nums">
                              <span className={`font-bold ${statusColor}`}>{BOOKING_STATUS_LABEL[bk.status]}</span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {getJalaaliDayLabel(bk.date)}، ساعت {toPersianDigits(bk.startTime)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{sourceText}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[var(--ink)]">{formatToman(bk.priceSnapshot)}</span>
                              {bk.staffName && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>متخصص: {bk.staffName}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setDetailMeta({ justConfirmed: false, dossier: null });
                              setDetailBooking(bk);
                            }}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 text-xs font-bold text-[var(--ink)] hover:border-[var(--pro)] transition-colors whitespace-nowrap"
                          >
                            <FileText className="h-3.5 w-3.5 text-[var(--pro-ink)]" />
                            <span>پرونده و فاکتور</span>
                          </button>
                          {bk.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleBookingStatus(bk.id, 'confirmed')}
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[var(--primary)] px-3.5 text-xs font-bold text-white hover:bg-[var(--acc-deep)] transition-colors whitespace-nowrap"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>تأیید</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleBookingStatus(bk.id, 'rejected')}
                                className="min-h-[38px] rounded-xl border border-[var(--status-err-ink)]/25 px-3 text-xs font-bold text-[var(--status-err-ink)] hover:bg-[var(--status-err-bg)] transition-colors whitespace-nowrap"
                              >
                                رد
                              </button>
                            </>
                          )}
                          {bk.status === 'confirmed' && (
                            <button
                              type="button"
                              onClick={() => setSection('reception')}
                              className="min-h-[38px] rounded-xl border border-[var(--pro)] px-3.5 text-xs font-bold text-[var(--pro-ink)] hover:bg-[var(--status-ok-bg)] transition-colors whitespace-nowrap"
                            >
                              تسویه در صندوق
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Secondary Column: Recall Alerts, Inventory & Growth */}
            <aside className="lg:col-span-4 space-y-4">
              {/* Recall Follow-ups */}
              <div className="rounded-[22px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3.5">
                  <h3 className="text-sm font-extrabold text-[var(--ink)]">یادآور بازگشت مشتریان</h3>
                  <button
                    type="button"
                    onClick={() => setSection('crm')}
                    className="inline-flex items-center gap-0.5 text-xs font-bold text-[var(--pro-ink)] hover:underline whitespace-nowrap"
                  >
                    <span>مشاهده همه</span>
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                </div>
                {(data.recallAlerts || []).length === 0 ? (
                  <p className="px-4 py-5 text-xs text-[var(--mut)]">
                    امروز یادآور معوقی برای پیگیری مشتریان وجود ندارد.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--line)]">
                    {(data.recallAlerts || []).slice(0, 3).map((alert) => (
                      <button
                        key={alert.clientId}
                        type="button"
                        onClick={() => setSection('crm')}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start hover:bg-[var(--bg-soft)] transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[var(--ink)]">{alert.clientName}</div>
                          <div className="mt-0.5 truncate text-[11px] text-[var(--mut)]">{alert.serviceTitle}</div>
                        </div>
                        <ChevronLeft className="h-4 w-4 shrink-0 text-[var(--mut)]" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Operational & Subscription Checklist */}
              <div className="rounded-[22px] border border-[var(--line)] bg-[var(--card)] divide-y divide-[var(--line)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setSection('inventory')}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start hover:bg-[var(--bg-soft)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[var(--ink)]">وضعیت انبار و کمبودها</div>
                    <div className="mt-0.5 text-[11px] text-[var(--mut)] tabular-nums">
                      {toPersianDigits((data.inventory || []).length)} قلم کالا ·{' '}
                      <span
                        className={
                          (data.analytics?.lowStockCount || 0) > 0
                            ? 'font-bold text-[#B45309] dark:text-[#FCD364]'
                            : ''
                        }
                      >
                        {toPersianDigits(data.analytics?.lowStockCount || 0)} کمبود موجودی
                      </span>
                    </div>
                  </div>
                  <Package className="h-4 w-4 shrink-0 text-[var(--pro-ink)]" />
                </button>

                <button
                  type="button"
                  onClick={() => setSection('operations')}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start hover:bg-[var(--bg-soft)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[var(--ink)]">پرسنل، پکیج‌ها و شیفت</div>
                    <div className="mt-0.5 text-[11px] text-[var(--mut)] tabular-nums">
                      {toPersianDigits((data.allStaff || data.staff || []).length)} همکار ·{' '}
                      {toPersianDigits((data.clientPackages || []).length)} پکیج فعال
                    </div>
                  </div>
                  <Layers className="h-4 w-4 shrink-0 text-[var(--mut)]" />
                </button>

                <button
                  type="button"
                  onClick={() => setSection('marketing')}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start hover:bg-[var(--bg-soft)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[var(--ink)]">متخصص مارکتینگ و برندینگ</div>
                    <div className="mt-0.5 text-[11px] text-[var(--ai)]">
                      طراحی کمپین برای روزهای خلوت و اینستاگرام
                    </div>
                  </div>
                  <Megaphone className="h-4 w-4 shrink-0 text-[var(--ai)]" />
                </button>

                <button
                  type="button"
                  onClick={() => setSection('ads')}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start hover:bg-[var(--bg-soft)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[var(--ink)]">گزارش عملکرد تبلیغات</div>
                    <div className="mt-0.5 text-[11px] text-[var(--mut)] tabular-nums">
                      نرخ بازگشت مشتری: {toPersianDigits(data.analytics?.repeatClientRatePct || 0)}٪
                    </div>
                  </div>
                  <BarChart3 className="h-4 w-4 shrink-0 text-[var(--pro-ink)]" />
                </button>

                {(() => {
                  const sub = data.subscription;
                  const refNowMs = new Date(data.serverNowIso || data.entitlements?.serverNowIso || '').getTime();
                  const effectiveNowMs = Number.isFinite(refNowMs) ? refNowMs : 0;
                  const daysLeft = sub?.endsAt && effectiveNowMs > 0
                    ? Math.ceil((new Date(sub.endsAt).getTime() - effectiveNowMs) / 86_400_000)
                    : 0;
                  const isExpired = sub?.status === 'expired' || (Boolean(sub?.endsAt) && effectiveNowMs > 0 && daysLeft <= 0);
                  const isExpiring = !isExpired && Boolean(sub) && daysLeft > 0 && daysLeft <= 7;
                  return (
                    <button
                      type="button"
                      onClick={() => setSection('billing')}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start transition-colors cursor-pointer ${
                        isExpired
                          ? 'bg-red-50 hover:bg-red-100/80 dark:bg-red-950/35'
                          : isExpiring
                            ? 'bg-amber-50 hover:bg-amber-100/80 dark:bg-amber-950/35'
                            : 'bg-[var(--status-ok-bg)]/55 hover:bg-[var(--status-ok-bg)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-extrabold ${
                            isExpired
                              ? 'text-red-700 dark:text-red-300'
                              : isExpiring
                                ? 'text-amber-800 dark:text-amber-300'
                                : 'text-[var(--status-ok-ink)]'
                          }`}
                        >
                          {sub ? sub.planName : 'انتخاب پلن اشتراک (۱، ۶ یا ۱۲ ماهه)'}
                        </div>
                        <div
                          className={`mt-0.5 text-[11px] tabular-nums ${
                            isExpired
                              ? 'text-red-600'
                              : isExpiring
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-[var(--status-ok-ink)]/80'
                          }`}
                        >
                          {isExpired
                            ? 'اشتراک منقضی شده — برای تمدید آنی کلیک کنید'
                            : isExpiring
                              ? `هشدار: تنها ${toPersianDigits(daysLeft)} روز تا پایان اشتراک باقی مانده`
                              : sub
                                ? `${toPersianDigits(daysLeft)} روز اعتبار · ${toPersianDigits(data.services.length)} خدمت فعال`
                                : 'فعال‌سازی آنی بلافاصله پس از پرداخت'}
                        </div>
                      </div>
                      {isExpired || isExpiring ? (
                        <AlertTriangle className={`h-4 w-4 shrink-0 ${isExpired ? 'text-red-600' : 'text-amber-600'}`} />
                      ) : (
                        <CreditCard className="h-4 w-4 shrink-0 text-[var(--status-ok-ink)]" />
                      )}
                    </button>
                  );
                })()}
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* Interactive Calendar, Working Hours & Daily Promotions */}
      {section === 'calendar' && data?.provider && (
        <ProviderCalendarAndMarketing
          mode="calendar"
          provider={data.provider}
          onRefresh={loadData}
          onNotice={(type, text) => setNotice({ type, text })}
        />
      )}

      {/* AI Marketing & Branding Specialist */}
      {section === 'marketing' && data?.provider && (
        <ProviderCalendarAndMarketing
          mode="marketing"
          provider={data.provider}
          onRefresh={loadData}
          onNotice={(type, text) => setNotice({ type, text })}
        />
      )}

      {/* Salon Reception & Walk-in Booking Desk */}
      {section === 'reception' && data?.provider && (
        <SalonReceptionDesk
          providerId={data.provider.id}
          providerName={data.provider.displayName}
          services={data.services}
          staff={data.staff || []}
          bookings={data.bookings}
          clients={data.salonClients || []}
          cashbackPct={data.provider.cashbackPct ?? 5}
          smsReminderEnabled={data.provider.smsReminderEnabled !== false}
          smsReminderTemplate={data.provider.smsReminderTemplate}
          smsReminders={data.smsReminders || []}
          smsGatewayConfigured={Boolean(data.smsGatewayConfigured)}
          prefillClient={prefillClient}
          onClearPrefill={() => setPrefillClient(null)}
          onOpenDetails={(bk, justConf, dossier) => {
            setDetailMeta({ justConfirmed: Boolean(justConf), dossier: dossier || null });
            setDetailBooking(bk);
          }}
          onRefresh={loadData}
          onNotice={(type, text) => setNotice({ type, text })}
        />
      )}

      {/* Dedicated Salon Inventory & Kardex */}
      {section === 'inventory' && data?.provider && (
        <SalonInventoryView
          items={data.inventory || []}
          movements={data.inventoryMovements || []}
          staff={data.allStaff || data.staff || []}
          bookings={data.bookings}
          report={data.accountingReport}
          onRefresh={loadData}
          onNotice={(type, text) => setNotice({ type, text })}
        />
      )}

      {/* Professional Salon Accounting, Performance & Payroll */}
      {section === 'accounting' && data?.provider && (
        <SalonAccountingAndCrm
          mode="accounting"
          providerName={data.provider.displayName}
          cashbackPct={data.provider.cashbackPct ?? 5}
          ledger={data.ledger || []}
          summary={
            data.accountingSummary || {
              todayIncome: 0,
              todayExpense: 0,
              todayNet: 0,
              monthIncome: 0,
              monthExpense: 0,
              monthNet: 0,
              totalCustomerDebt: 0,
            }
          }
          analytics={data.analytics}
          initialReport={data.accountingReport}
          recallAlerts={data.recallAlerts}
          staff={data.staff || []}
          allStaff={data.allStaff || data.staff || []}
          clients={data.salonClients || []}
          services={data.services}
          vipOffers={data.vipOffers || []}
          onRefresh={loadData}
          onNotice={(type, text) => setNotice({ type, text })}
          onBookClient={(client) => {
            setPrefillClient(client);
            setSection('reception');
          }}
          onOpenOperations={() => {
            setOperationsTabRequest((prev) => ({ tab: 'shifts', seq: prev.seq + 1 }));
            setSection('operations');
          }}
        />
      )}

      {/* Salon Client CRM, Recall Alerts & Loyalty Wallet */}
      {section === 'crm' && data?.provider && (
        <SalonAccountingAndCrm
          mode="crm"
          providerName={data.provider.displayName}
          cashbackPct={data.provider.cashbackPct ?? 5}
          ledger={data.ledger || []}
          summary={
            data.accountingSummary || {
              todayIncome: 0,
              todayExpense: 0,
              todayNet: 0,
              monthIncome: 0,
              monthExpense: 0,
              monthNet: 0,
              totalCustomerDebt: 0,
            }
          }
          analytics={data.analytics}
          recallAlerts={data.recallAlerts}
          staff={data.staff || []}
          clients={data.salonClients || []}
          services={data.services}
          vipOffers={data.vipOffers || []}
          onRefresh={loadData}
          onNotice={(type, text) => setNotice({ type, text })}
          onBookClient={(client) => {
            setPrefillClient(client);
            setSection('reception');
          }}
        />
      )}

      {/* Salon Loyalty Hub: 7-Day Birthdays, Stamp Cards, Gift Cards, Smart Waitlist, Rebook & Aftercare */}
      {section === 'loyalty' && data?.provider && (
        <SalonLoyaltyHub
          providerName={data.provider.displayName}
          services={data.services}
          onNotice={(type, text) => setNotice({ type, text })}
          onSummaryChanged={loadData}
          onBookFromWaitlist={(entry) => {
            const matched = (data.salonClients || []).find(
              (c) => c.mobile === entry.customerMobile || c.name === entry.customerName
            );
            setPrefillClient(
              matched || {
                id: `tmp-${entry.id}`,
                providerId: data.provider!.id,
                name: entry.customerName,
                mobile: entry.customerMobile,
                notes: entry.note || '',
                visitsCount: entry.completedVisitsAtProvider,
                totalSpent: 0,
                debtAmount: 0,
                loyaltyBalance: 0,
                noShowCount: 0,
                lastVisitDate: todayYmd,
              }
            );
            setSection('reception');
          }}
        />
      )}

      {/* Client Packages & Staff Shift Calendar */}
      {section === 'operations' && data?.provider && (
        <SalonOperationsHub
          packages={data.clientPackages || []}
          inventory={data.inventory || []}
          staff={data.allStaff || data.staff || []}
          services={data.services}
          clients={data.salonClients || []}
          initialTab={operationsTabRequest.tab}
          tabRequestSeq={operationsTabRequest.seq}
          onOpenInventory={() => setSection('inventory')}
          onRefresh={loadData}
          onNotice={(type, text) => setNotice({ type, text })}
        />
      )}

      {/* Services Management */}
      {section === 'services' && data?.provider && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleCreateService} className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
            <h2 className="text-sm font-bold text-[var(--ink)]">افزودن خدمت جدید</h2>
            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1">دسته‌بندی تخصصی</label>
              <select
                value={srvTypeId}
                onChange={(e) => setSrvTypeId(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
              >
                {serviceCats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({RISK_TIER_LABEL[c.riskTier]})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1">عنوان خدمت</label>
              <input
                type="text"
                required
                value={srvTitle}
                onChange={(e) => setSrvTitle(e.target.value)}
                placeholder="مثلاً: فیشال آبرسان پوست حساس"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">مخاطب</label>
                <select
                  value={srvAudience}
                  onChange={(e) => setSrvAudience(e.target.value as Audience)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                >
                  <option value="women">بانوان</option>
                  <option value="men">آقایان</option>
                  <option value="both">هر دو</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">شیوه ارائه</label>
                <select
                  value={srvDelivery}
                  onChange={(e) => setSrvDelivery(e.target.value as DeliveryMode)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                >
                  <option value="in_place">در مرکز</option>
                  <option value="at_customer">در محل مشتری</option>
                  <option value="both">هر دو</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">تعرفه (تومان)</label>
                <input
                  type="number"
                  value={srvPrice}
                  onChange={(e) => setSrvPrice(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">مدت (دقیقه)</label>
                <input
                  type="number"
                  value={srvDuration}
                  onChange={(e) => setSrvDuration(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                دوره یادآوری هوشمند ترمیم (روز — اختیاری)
              </label>
              <input
                type="number"
                min={0}
                max={365}
                dir="ltr"
                value={srvRepeatDays}
                onChange={(e) => setSrvRepeatDays(e.target.value)}
                placeholder="خالی = خودکار · 0 = غیرفعال"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] text-right tabular-nums"
              />
            </div>
            <button type="submit" className="flex w-full items-center justify-center gap-1.5 rounded-xl brand-gradient py-2.5 text-xs font-semibold text-white">
              <Plus className="h-4 w-4" />
              <span>ثبت خدمت</span>
            </button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            {data.services.map((srv) => {
              const autoDays = suggestRepeatIntervalDays(srv.title, srv.serviceTypeId);
              const selectVal = srv.repeatIntervalDays === undefined ? '' : String(srv.repeatIntervalDays);
              return (
              <div key={srv.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[var(--ink)]">{srv.title}</div>
                  <div className="mt-1 text-xs text-[var(--mut)] tabular-nums">
                    {AUDIENCE_LABEL[srv.audience]} · {toPersianDigits(srv.durationMin)} دقیقه · {formatToman(srv.priceMin)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label="دوره یادآوری ترمیم"
                    value={selectVal}
                    onChange={(e) => handleUpdateServiceRepeat(srv.id, e.target.value)}
                    className="h-9 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2.5 text-[11px] font-medium text-[var(--ink)] tabular-nums"
                  >
                    <option value="">یادآور خودکار ({toPersianDigits(autoDays)} روز)</option>
                    <option value="0">بدون یادآور ترمیم</option>
                    <option value="14">هر ۱۴ روز</option>
                    <option value="21">هر ۲۱ روز</option>
                    <option value="28">هر ۲۸ روز</option>
                    <option value="30">هر ۳۰ روز</option>
                    <option value="35">هر ۳۵ روز</option>
                    <option value="45">هر ۴۵ روز</option>
                    <option value="60">هر ۶۰ روز</option>
                    <option value="90">هر ۹۰ روز</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleDeleteService(srv.id)}
                    aria-label="حذف خدمت"
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-[#D64545] hover:bg-[#D64545]/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Service Area Polygon / Radius Editor */}
      {section === 'area' && data?.provider && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
              <MapPin className="h-4 w-4 text-[#E8457F]" />
              <span>تنظیم محدوده خدمات در محل</span>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--surface)] p-1">
              <button
                type="button"
                onClick={() => setAreaMode('radius')}
                className={`rounded-lg py-2 text-xs font-medium ${areaMode === 'radius' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'}`}
              >
                شعاع دایره‌ای
              </button>
              <button
                type="button"
                onClick={() => setAreaMode('polygon')}
                className={`rounded-lg py-2 text-xs font-medium ${areaMode === 'polygon' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'}`}
              >
                چندضلعی روی نقشه
              </button>
            </div>

            {areaMode === 'radius' ? (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[var(--mut)]">شعاع پوشش</span>
                  <span className="font-semibold text-[var(--ink)] tabular-nums">{toPersianDigits(areaRadiusKm)} کیلومتر</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={35}
                  value={areaRadiusKm}
                  onChange={(e) => setAreaRadiusKm(Number(e.target.value))}
                  className="w-full accent-[#E8457F]"
                />
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                <p className="text-[var(--mut)]">
                  نقاط ثبت‌شده: <strong className="text-[var(--ink)] tabular-nums">{toPersianDigits(polygonPts.length)}</strong> (حداقل ۳ نقطه روی نقشه کلیک کنید)
                </p>
                <button
                  type="button"
                  onClick={() => setPolygonPts([])}
                  className="rounded-xl border border-[var(--line)] px-3 py-1.5 text-xs text-[#D64545]"
                >
                  پاک کردن نقاط چندضلعی
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 border-t border-[var(--line)] pt-3">
              <div>
                <label className="block text-[11px] text-[var(--mut)] mb-1">مسافت رایگان (km)</label>
                <input
                  type="number"
                  value={freeKm}
                  onChange={(e) => setFreeKm(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--mut)] mb-1">هر کیلومتر مازاد</label>
                <input
                  type="number"
                  value={perKm}
                  onChange={(e) => setPerKm(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs tabular-nums"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveArea}
              className="w-full rounded-xl brand-gradient py-2.5 text-xs font-semibold text-white"
            >
              ذخیره محدوده پوشش
            </button>
          </div>

          <div className="lg:col-span-2">
            <TehranMap
              center={data.provider.location}
              radiusKm={areaRadiusKm}
              providers={[]}
              polygonDrawMode={areaMode === 'polygon'}
              onAddPolygonPoint={(pt) => setPolygonPts((prev) => [...prev.slice(0, 19), pt])}
              serviceAreaOverlay={{
                providerId: data.provider.id,
                mode: areaMode,
                center: data.provider.location,
                radiusM: areaRadiusKm * 1000,
                polygon: polygonPts,
                travelFeeRule: { freeKm, perKm },
                minOrder: 500000,
                isActive: true,
              }}
              heightClass="h-[400px]"
            />
          </div>
        </div>
      )}

      {/* Portfolio with Tier 3 compliance enforcement */}
      {section === 'portfolio' && data?.provider && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddPortfolio} className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[var(--ink)]">انتشار محتوا</h2>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--mut)]">عکس یا ویدیو را مثل اینستاگرام انتخاب کنید و در گالری یا استوری منتشر کنید.</p>
              </div>
              <Upload className="h-5 w-5 shrink-0 text-[var(--pro-ink)]" />
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-soft)] p-1">
              {([
                { value: 'portfolio' as const, label: 'نمونه‌کار', icon: ImageIcon },
                { value: 'story' as const, label: 'استوری ۲۴ ساعته', icon: Video },
              ]).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setPfPlacement(tab.value)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] font-extrabold transition-colors ${
                      pfPlacement === tab.value ? 'bg-[var(--primary)] text-white shadow-sm' : 'text-[var(--mut)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <label className="flex min-h-[116px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--pro)] bg-[var(--bg-soft)] px-4 text-center hover:bg-[var(--surface)] transition-colors">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime"
                className="sr-only"
                onChange={(e) => setPfMediaFile(e.target.files?.[0] || null)}
              />
              {pfMediaFile ? (
                <>
                  {pfMediaFile.type.startsWith('video/') ? <Video className="h-7 w-7 text-[var(--pro-ink)]" /> : <ImageIcon className="h-7 w-7 text-[var(--pro-ink)]" />}
                  <span className="max-w-full truncate text-xs font-extrabold text-[var(--ink)]">{pfMediaFile.name}</span>
                  <span className="text-[10px] text-[var(--mut)]">برای تغییر، دوباره انتخاب کنید · حداکثر ۵۰ مگابایت</span>
                </>
              ) : (
                <>
                  <Upload className="h-7 w-7 text-[var(--pro-ink)]" />
                  <span className="text-xs font-extrabold text-[var(--ink)]">عکس یا ویدیو را انتخاب کنید</span>
                  <span className="text-[10px] text-[var(--mut)]">PNG، JPG، WebP، MP4، MOV یا WebM · حداکثر ۵۰ مگابایت</span>
                </>
              )}
            </label>
            <input
              type="text"
              value={pfTitle}
              onChange={(e) => setPfTitle(e.target.value)}
              placeholder={pfPlacement === 'story' ? 'عنوان استوری (اختیاری)...' : 'عنوان نمونه‌کار (اختیاری)...'}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--ink)]"
            />
            <textarea
              rows={2}
              value={pfCaption}
              onChange={(e) => setPfCaption(e.target.value)}
              placeholder="توضیح کوتاه درباره روند یا نتیجه کار (اختیاری)..."
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] resize-none"
            />
            {data.services.length > 0 && (
              <select
                value={pfServiceId}
                onChange={(e) => setPfServiceId(e.target.value)}
                aria-label="خدمت مرتبط"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--ink)]"
              >
                <option value="">خدمت مرتبط (اختیاری)</option>
                {data.services.map((srv) => (
                  <option key={srv.id} value={srv.id}>
                    {srv.title}
                  </option>
                ))}
              </select>
            )}
            {(data.staff || []).some((s) => s.isActive && s.staffRole !== 'support') && (
              <select
                value={pfStaffId}
                onChange={(e) => setPfStaffId(e.target.value)}
                aria-label="متخصص اجراکننده"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--ink)]"
              >
                <option value="">متخصص اجراکننده (اختیاری)</option>
                {(data.staff || [])
                  .filter((s) => s.isActive && s.staffRole !== 'support')
                  .map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} — {st.title}
                    </option>
                  ))}
              </select>
            )}
            <label className="flex items-center gap-2 text-xs text-[var(--ink)]">
              <input
                type="checkbox"
                checked={pfIsBeforeAfter}
                onChange={(e) => setPfIsBeforeAfter(e.target.checked)}
                className="accent-[var(--primary)]"
              />
              <span>تصویر مقایسه قبل و بعد</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-[var(--ink)]">
              <input
                type="checkbox"
                checked={pfConsent}
                onChange={(e) => setPfConsent(e.target.checked)}
                className="accent-[var(--primary)]"
              />
              <span>رضایت کتبی مراجعه‌کننده اخذ شده است</span>
            </label>
            <button type="submit" disabled={uploadingMedia} className="inline-flex w-full items-center justify-center gap-2 rounded-xl brand-gradient py-2.5 text-xs font-semibold text-white disabled:cursor-wait disabled:opacity-60">
              <Upload className="h-3.5 w-3.5" />
              {uploadingMedia ? 'در حال آپلود و انتشار...' : pfPlacement === 'story' ? 'انتشار استوری' : 'انتشار نمونه‌کار'}
            </button>
          </form>

          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {data.portfolio.map((pf) => (
              <div key={pf.id} className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-3 space-y-2">
                {pf.mediaKind === 'video' ? (
                  <video src={pf.imageUrl} controls preload="metadata" className="aspect-[4/3] w-full rounded-xl bg-black object-cover" />
                ) : (
                  <img src={pf.imageUrl} alt={pf.title} referrerPolicy="no-referrer" className="aspect-[4/3] w-full rounded-xl object-cover" />
                )}
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-[var(--ink)]">{pf.title}</div>
                  {pf.staffName && (
                    <div className="text-[11px] text-[var(--mut)]">متخصص: {pf.staffName}</div>
                  )}
                  {pf.caption && (
                    <p className="text-[11px] text-[var(--mut)] line-clamp-2">{pf.caption}</p>
                  )}
                </div>
                {pf.isHiddenByPolicy && (
                  <div className="flex items-center gap-1.5 text-[11px] text-[#E8A317]">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    <span>مخفی در پروفایل عمومی طبق ضوابط قبل/بعد سطح ۳</span>
                  </div>
                )}
              </div>
            ))}
          </div>
          {(data.stories || []).length > 0 && (
            <div className="lg:col-span-3 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--ink)]">استوری‌های فعال</h3>
                  <p className="mt-1 text-[11px] text-[var(--mut)]">این محتوا پس از ۲۴ ساعت به‌صورت خودکار از نمای عمومی خارج می‌شود.</p>
                </div>
                <span className="rounded-full bg-[var(--status-ok-bg)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--status-ok-ink)]">فعال</span>
              </div>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {(data.stories || []).map((story) => (
                  <div key={story.id} className="w-28 shrink-0 space-y-1.5">
                    {story.mediaKind === 'video' ? (
                      <video src={story.imageUrl} muted playsInline preload="metadata" className="h-36 w-28 rounded-2xl bg-black object-cover" />
                    ) : (
                      <img src={story.imageUrl} alt={story.title} className="h-36 w-28 rounded-2xl object-cover" />
                    )}
                    <div className="truncate text-[10px] font-bold text-[var(--ink)]">{story.title}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Ad Performance Report */}
      {section === 'ads' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
            <BarChart3 className="h-4 w-4 text-[#E8457F]" />
            <span>گزارش شفاف عملکرد کمپین‌های تبلیغاتی</span>
          </div>
          <AdReportView campaignId={data?.campaigns[0]?.id} />
        </div>
      )}

      {/* Billing & 1/6/12-Month Subscription Plans */}
      {section === 'billing' && data && (() => {
        const sub = data.subscription;
        const ent = data.entitlements;
        const parsedServerNow = new Date(data.serverNowIso || ent?.serverNowIso || '').getTime();
        const nowMs = Number.isFinite(parsedServerNow) ? parsedServerNow : 0;
        const daysLeft = sub?.endsAt && nowMs > 0 ? Math.ceil((new Date(sub.endsAt).getTime() - nowMs) / 86_400_000) : 0;
        const isExpired = sub?.status === 'expired' || (Boolean(sub?.endsAt) && nowMs > 0 && daysLeft <= 0);
        const isExpiringSoon = !isExpired && Boolean(sub) && daysLeft > 0 && daysLeft <= 7;
        const getDuration = (p: SubscriptionPlan) => (p.durationMonths === 12 ? 12 : p.durationMonths === 6 ? 6 : 1);
        const getTotal = (p: SubscriptionPlan) =>
          typeof p.priceTotal === 'number' && Number.isFinite(p.priceTotal)
            ? p.priceTotal
            : p.priceMonthly * getDuration(p);
        const paidPlans = [...data.plans]
          .filter((p) => getTotal(p) > 0)
          .sort((a, b) => getDuration(a) - getDuration(b));
        const freePlan = data.plans.find((p) => getTotal(p) === 0);
        const durationLabel: Record<number, string> = { 1: '۱ ماهه', 6: '۶ ماهه', 12: '۱۲ ماهه' };
        const totalDurationDays = sub?.durationMonths === 12 ? 365 : sub?.durationMonths === 6 ? 180 : 30;
        const remainingPct = sub && !isExpired ? Math.min(100, Math.max(4, Math.round((daysLeft / totalDurationDays) * 100))) : 0;
        const quotaRows = ent
          ? [
              { label: 'تراکنش مالی این ماه', used: ent.usage.monthlyLedgerTx, max: ent.limits.maxMonthlyLedgerTx },
              { label: 'پرسنل / کاربر فعال', used: ent.usage.staff, max: ent.limits.maxStaff },
              { label: 'خدمات تعریف‌شده', used: ent.usage.services, max: ent.limits.maxServices },
              { label: 'استوری و نمونه‌کار جدید این ماه', used: ent.usage.monthlyStories, max: ent.limits.maxMonthlyStories },
              { label: 'گالری کل نمونه‌کارها', used: ent.usage.portfolio, max: ent.limits.maxPortfolio },
              { label: 'پیامک یادآوری این ماه', used: ent.usage.monthlySms, max: ent.limits.maxMonthlySms },
              { label: 'آفر ویژه باشگاه مشتریان این ماه', used: ent.usage.monthlyVipOffers, max: ent.limits.maxMonthlyVipOffers },
            ]
          : [];

        return (
          <div className="space-y-6">
            {/* Instant Activation Receipt */}
            {lastActivationReceipt && (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40 p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-extrabold text-emerald-800 dark:text-emerald-300">
                      اشتراک «{lastActivationReceipt.planName}» همین لحظه فعال شد
                    </h3>
                    <p className="text-xs text-emerald-800/90 dark:text-emerald-200 tabular-nums">
                      مبلغ: {formatToman(lastActivationReceipt.amount)} · کد پیگیری:{' '}
                      <span className="font-mono-tabular font-bold" dir="ltr">{lastActivationReceipt.invoiceNo}</span> · اعتبار تا:{' '}
                      <strong>{getJalaaliDateFull(lastActivationReceipt.endsAt)}</strong>
                    </p>
                    <p className="text-[11px] text-emerald-700/90 dark:text-emerald-300/80">
                      یک هفته قبل از پایان دوره، یادآور تمدید به‌صورت خودکار برای شما ارسال می‌شود.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLastActivationReceipt(null)}
                  className="text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:underline cursor-pointer"
                >
                  بستن رسید
                </button>
              </div>
            )}

            {/* 7-Day Expiry Alert Banner */}
            {isExpiringSoon && sub && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40 p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Bell className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-extrabold text-amber-800 dark:text-amber-300">
                      یادآور تمدید: تنها {toPersianDigits(daysLeft)} روز تا پایان اشتراک باقی مانده است
                    </h3>
                    <p className="mt-1 text-xs text-amber-800/90 dark:text-amber-200">
                      اعتبار «{sub.planName}» در تاریخ {getJalaaliDateFull(sub.endsAt)} به پایان می‌رسد. در صورت تمدید همین الان، روزهای جدید به انتهای اعتبار فعلی اضافه می‌شوند.
                    </p>
                  </div>
                </div>
                <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
              </div>
            )}

            {/* Expired Banner */}
            {isExpired && sub && (
              <div className="rounded-2xl border border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/40 p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-extrabold text-red-800 dark:text-red-300">
                      اعتبار اشتراک «{sub.planName}» به پایان رسیده است
                    </h3>
                    <p className="mt-1 text-xs text-red-700 dark:text-red-300">
                      یکی از پلن‌های ۱ ماهه، ۶ ماهه یا ۱۲ ماهه زیر را انتخاب کنید تا بلافاصله پس از پرداخت، پنل شما فعال شود.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Current Subscription Status Card */}
            {sub && !isExpired && (
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-bold text-[var(--mut)]">اشتراک فعلی شما</div>
                    <h3 className="text-base font-extrabold text-[var(--ink)] mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{sub.planName}</span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          isExpiringSoon
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                        }`}
                      >
                        {isExpiringSoon ? 'نزدیک به پایان' : sub.status === 'trial' ? 'دوره آزمایشی' : 'فعال'}
                      </span>
                    </h3>
                    <p className="mt-1 text-xs text-[var(--mut)] tabular-nums">
                      اعتبار تا {getJalaaliDateFull(sub.endsAt)} ({toPersianDigits(Math.max(0, daysLeft))} روز باقیمانده)
                      {sub.lastPaymentRef ? ` · کد پیگیری: ${sub.lastPaymentRef}` : ''}
                    </p>
                  </div>
                  <div className="text-end text-[11px] text-[var(--mut)]">
                    <div className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                      <Bell className="h-3.5 w-3.5 text-[var(--primary)]" />
                      یادآور خودکار ۷ روز قبل فعال است
                    </div>
                  </div>
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--surface)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${isExpiringSoon ? 'bg-amber-500' : 'bg-emerald-500'}`}
                    style={{ width: `${remainingPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Monthly Quota & Free-Tier Usage Card */}
            {ent && (
              <div
                className={`rounded-2xl border p-5 space-y-4 ${
                  ent.isPaid
                    ? 'border-emerald-200 bg-emerald-50/45 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                    : 'border-amber-300 bg-amber-50/45 dark:border-amber-900/60 dark:bg-amber-950/20'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--ink)]">
                      {ent.isPaid
                        ? 'دسترسی کامل و نامحدود پلن پولی فعال است'
                        : 'وضعیت سهمیه ماهانه پلن رایگان (محدود)'}
                    </h3>
                    <p className="text-[11px] text-[var(--mut)] mt-0.5 leading-relaxed">
                      {ent.isPaid
                        ? 'تمام امکانات سالن بدون محدودیت باز است و در نتایج جستجوی مشتریان با اولویت بالاتر نمایش داده می‌شوید.'
                        : `دوره فعلی (${toPersianDigits(ent.cycleMonthKey)}): سهمیه‌های ماهانه اول هر ماه از صفر شارژ می‌شوند. تمام اطلاعات مشتریان و باشگاه مشتریان محفوظ است، افزودن مشتری و رزرو نوبت توسط مشتریان همیشه فعال است، فقط مرکز شما کمی دیرتر در نتایج نمایش داده می‌شود.`}
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                      ent.isPaid
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
                    }`}
                  >
                    {ent.isPaid ? 'اولویت نمایش بالا' : 'سهمیه محدود ماهانه'}
                  </span>
                </div>
                {!ent.isPaid && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                    {quotaRows.map((row) => {
                      const pct = row.max > 0 ? Math.min(100, Math.round((row.used / row.max) * 100)) : 100;
                      const isFull = row.used >= row.max;
                      return (
                        <div key={row.label} className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-3 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-[var(--mut)] truncate">{row.label}</span>
                            <span className={`font-extrabold ${isFull ? 'text-red-600' : 'text-[var(--ink)]'}`}>
                              {toPersianDigits(row.used)} / {toPersianDigits(row.max)}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[var(--surface)] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${isFull ? 'bg-red-500' : pct >= 75 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 12-Month Bundle Free Shop Shortcut */}
            {ent?.includesFreeShop && (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50/75 dark:border-emerald-800 dark:bg-emerald-950/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-800 dark:text-emerald-200">
                    <Gift className="h-4 w-4 shrink-0" />
                    <span>هدیه اشتراک ۱۲ ماهه: استفاده رایگان از تمام امکانات فروشگاه!</span>
                  </div>
                  <p className="text-xs text-[var(--mut)]">
                    می‌توانید همین حالا محصولات، حسابداری، انبار و مشتریان فروشگاه خود را بدون هیچ هزینه اضافی مدیریت کنید.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={activatingBundle}
                  onClick={handleOpenFreeBundleShop}
                  className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  <Store className="h-4 w-4" />
                  {activatingBundle
                    ? 'در حال باز کردن...'
                    : data.linkedSellerId
                      ? 'ورود رایگان به پنل فروشگاه'
                      : 'فعال‌سازی رایگان فروشگاه'}
                </button>
              </div>
            )}

            {/* Header */}
            <div>
              <h2 className="text-base font-extrabold text-[var(--ink)]">پلن‌های اشتراک (رایگان، ۱ ماهه، ۶ ماهه و ۱۲ ماهه)</h2>
              <p className="text-xs text-[var(--mut)] mt-1">
                می‌توانید با پلن رایگان شروع کنید یا با انتخاب یکی از پلن‌های ۱، ۶ و ۱۲ ماهه، بلافاصله تمام محدودیت‌ها را بردارید و در اولویت نمایش به مشتریان قرار بگیرید. یک هفته قبل از پایان دوره نیز یادآور ارسال می‌شود.
              </p>
            </div>

            {/* 4-Column Plans Grid: Free + 1m + 6m + 12m */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
              {freePlan && (() => {
                const isCurrentFree = Boolean(!ent?.isPaid && sub?.planId === freePlan.id && sub?.status === 'trial');
                return (
                  <div
                    key={freePlan.id}
                    className={`rounded-2xl border p-5 flex flex-col justify-between space-y-5 bg-[var(--card)] ${
                      isCurrentFree ? 'border-amber-500/70 ring-2 ring-amber-500/15' : 'border-[var(--line)]'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--mut)]">شروع رایگان</span>
                        <span className="rounded-md bg-[var(--surface)] border border-[var(--line)] px-2 py-0.5 text-[10px] font-bold text-[var(--mut)]">
                          {isCurrentFree ? 'پلن فعلی' : 'بازنشانی ماهانه'}
                        </span>
                      </div>
                      <div className="text-lg font-extrabold text-[var(--ink)]">{freePlan.name}</div>
                      {freePlan.description && (
                        <p className="text-xs text-[var(--mut)] leading-relaxed">{freePlan.description}</p>
                      )}
                      <div className="pt-2 pb-3 border-b border-[var(--line)] tabular-nums">
                        <div className="text-2xl font-extrabold text-[var(--ink)]">رایگان</div>
                        <div className="mt-1 text-xs text-[var(--mut)]">سهمیه اول هر ماه از صفر شارژ می‌شود</div>
                      </div>
                      <ul className="space-y-2 text-xs text-[var(--ink)] pt-1 tabular-nums">
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span>افزودن مشتری و رزرو آنلاین نامحدود</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span>حداکثر {toPersianDigits(freePlan.limits.maxStaff ?? 3)} پرسنل فعال</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span>{toPersianDigits(freePlan.limits.maxServices)} خدمت فعال</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span>{toPersianDigits(freePlan.limits.maxMonthlyLedgerTx ?? 40)} تراکنش مالی/ماه</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span>{toPersianDigits(freePlan.limits.maxMonthlyStories ?? 6)} استوری و {toPersianDigits(freePlan.limits.maxMonthlySms ?? 30)} پیامک/ماه</span>
                        </li>
                      </ul>
                    </div>
                    <button
                      type="button"
                      disabled={isCurrentFree}
                      onClick={() => setCheckoutPlan(freePlan)}
                      className={`w-full rounded-xl py-3 text-xs font-extrabold transition-colors ${
                        isCurrentFree
                          ? 'border border-amber-300 bg-amber-50/70 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300 cursor-default'
                          : 'border border-[var(--line)] bg-[var(--surface)]/60 text-[var(--ink)] hover:border-[var(--primary)] hover:text-[var(--primary)] cursor-pointer'
                      }`}
                    >
                      {isCurrentFree
                        ? 'پلن فعلی شما (رایگان)'
                        : ent?.isPaid
                          ? 'تغییر به پلن رایگان'
                          : 'انتخاب و فعال‌سازی رایگان'}
                    </button>
                  </div>
                );
              })()}
              {paidPlans.map((pl) => {
                const dm = getDuration(pl);
                const total = getTotal(pl);
                const monthlyEq = Math.round(total / dm);
                const isRecommended = dm === 6;
                const isBestValue = dm === 12;
                const isCurrent = sub?.planId === pl.id && !isExpired;
                return (
                  <div
                    key={pl.id}
                    className={`rounded-2xl border p-5 flex flex-col justify-between space-y-5 bg-[var(--card)] ${
                      isRecommended
                        ? 'border-[#E8457F] ring-2 ring-[#E8457F]/15'
                        : isBestValue
                          ? 'border-emerald-500/60'
                          : 'border-[var(--line)]'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--mut)]">دوره {durationLabel[dm]}</span>
                        {(pl.badge || isRecommended || isBestValue) && (
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              isRecommended
                                ? 'bg-[#E8457F]/12 text-[#E8457F]'
                                : isBestValue
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                  : 'bg-[var(--surface)] text-[var(--ink)]'
                            }`}
                          >
                            {pl.badge || (isRecommended ? 'پرفروش‌ترین' : 'به‌صرفه‌ترین')}
                          </span>
                        )}
                      </div>
                      <div className="text-lg font-extrabold text-[var(--ink)]">{pl.name}</div>
                      {pl.description && (
                        <p className="text-xs text-[var(--mut)] leading-relaxed">{pl.description}</p>
                      )}
                      <div className="pt-2 pb-3 border-b border-[var(--line)] tabular-nums">
                        <div className="text-2xl font-extrabold text-[var(--ink)]">
                          {total === 0 ? 'رایگان' : formatToman(total)}
                        </div>
                        {total > 0 && (
                          <div className="mt-1 text-xs text-[var(--mut)]">
                            {dm === 1
                              ? 'پرداخت ماهانه (۳۰ روز اعتبار)'
                              : `معادل ${formatToman(monthlyEq)} در ماه (${dm === 6 ? '۱۸۰' : '۳۶۵'} روز اعتبار)`}
                          </div>
                        )}
                        {(pl.yearlyDiscountPct ?? 0) > 0 && (
                          <div className="mt-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            {toPersianDigits(pl.yearlyDiscountPct!)}٪ تخفیف نسبت به خرید ماهانه
                          </div>
                        )}
                        {(pl.limits?.includesFreeShop || pl.code === 'provider_12m') && (
                          <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-100/90 dark:bg-emerald-950/60 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800 dark:text-emerald-300">
                            <Gift className="h-3.5 w-3.5 shrink-0" />
                            شامل استفاده رایگان از تمام امکانات فروشگاه
                          </div>
                        )}
                      </div>
                      <ul className="space-y-2 text-xs text-[var(--ink)] pt-1">
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span className="tabular-nums">سقف ثبت خدمت: {toPersianDigits(pl.limits.maxServices)} مورد</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span className="tabular-nums">سقف نمونه‌کار: {toPersianDigits(pl.limits.maxPortfolio)} تصویر/ویدیو</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span className="tabular-nums">{toPersianDigits(pl.limits.adDiscountPct)}٪ تخفیف کمپین‌های تبلیغاتی</span>
                        </li>
                        {(pl.features || []).slice(0, 4).map((ft) => (
                          <li key={ft} className="flex items-center gap-2">
                            <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            <span>{ft}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCheckoutPlan(pl)}
                      className={`w-full rounded-xl py-3 text-xs font-extrabold transition-colors cursor-pointer ${
                        isRecommended
                          ? 'bg-[#E8457F] text-white hover:bg-[#d6366e]'
                          : isBestValue
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'border border-[var(--line)] text-[var(--ink)] hover:border-[#E8457F]'
                      }`}
                    >
                      {isCurrent ? `تمدید ${durationLabel[dm]} (فعال‌سازی آنی)` : `انتخاب و فعال‌سازی ${durationLabel[dm]}`}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Checkout Confirmation Modal */}
            {checkoutPlan && (() => {
              const dm = getDuration(checkoutPlan);
              const daysToAdd = dm === 12 ? 365 : dm === 6 ? 180 : 30;
              const payable = getTotal(checkoutPlan);
              const isFreeCheckout = payable === 0;
              const willStack = Boolean(!isFreeCheckout && sub && sub.status === 'active' && !sub.isPromo && nowMs > 0 && new Date(sub.endsAt).getTime() > nowMs);
              const baseMs = willStack && sub ? new Date(sub.endsAt).getTime() : nowMs;
              const projectedEnd = baseMs > 0 ? new Date(baseMs + daysToAdd * 86_400_000).toISOString() : '';
              return (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
                  onClick={() => !checkingOut && setCheckoutPlan(null)}
                >
                  <div
                    className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--card)] p-6 space-y-5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
                      <div>
                        <h3 className="text-base font-extrabold text-[var(--ink)]">
                          {isFreeCheckout ? 'تأیید فعال‌سازی پلن رایگان' : 'تأیید خرید و فعال‌سازی آنی'}
                        </h3>
                        <p className="text-xs text-[var(--mut)] mt-0.5">{checkoutPlan.name}</p>
                      </div>
                      <button
                        type="button"
                        disabled={checkingOut}
                        onClick={() => setCheckoutPlan(null)}
                        className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-[var(--surface)] text-[var(--ink)] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-2.5 text-xs tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-[var(--mut)]">{isFreeCheckout ? 'دوره سهمیه' : 'مدت دوره'}</span>
                        <strong className="text-[var(--ink)]">
                          {isFreeCheckout ? 'ماهانه (بازنشانی اول هر ماه)' : `${durationLabel[dm]} (${toPersianDigits(daysToAdd)} روز)`}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--mut)]">زمان فعال‌سازی</span>
                        <strong className="text-emerald-700 dark:text-emerald-400">
                          {isFreeCheckout ? 'بلافاصله و رایگان' : 'بلافاصله پس از پرداخت'}
                        </strong>
                      </div>
                      {!isFreeCheckout && (
                        <div className="flex justify-between">
                          <span className="text-[var(--mut)]">تاریخ پایان اعتبار جدید</span>
                          <strong className="text-[var(--ink)]">{getJalaaliDateFull(projectedEnd)}</strong>
                        </div>
                      )}
                      {willStack && (
                        <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-[11px] text-emerald-800 dark:text-emerald-300">
                          روزهای باقیمانده از اشتراک فعلی شما محفوظ می‌ماند و این دوره به انتهای آن اضافه می‌شود.
                        </div>
                      )}
                      <div className="flex justify-between pt-3 border-t border-[var(--line)] text-sm">
                        <span className="font-bold text-[var(--ink)]">مبلغ قابل پرداخت</span>
                        <strong className="font-extrabold text-[#E8457F]">
                          {isFreeCheckout ? 'رایگان (۰ تومان)' : formatToman(payable)}
                        </strong>
                      </div>
                    </div>

                    <div className="rounded-xl border border-amber-200 bg-amber-50/75 dark:border-amber-800/60 dark:bg-amber-950/30 p-3 text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed">
                      {isFreeCheckout
                        ? 'با فعال‌سازی پلن رایگان، هیچ اطلاعاتی از مشتریان و تاریخچه سالن شما حذف نمی‌شود. افزودن مشتری و رزرو نوبت همیشه باز است و سهمیه‌های ماهانه اول هر ماه از صفر شارژ می‌شوند.'
                        : <>توجه: پرداخت در این نسخه به‌صورت <strong>آزمایشی / شبیه‌سازی‌شده</strong> ثبت می‌شود (هیچ وجه واقعی از حساب بانکی شما کسر نمی‌شود) و اشتراک بلافاصله فعال و در پنل مدیر ثبت می‌گردد. یک هفته قبل از پایان دوره نیز یادآور تمدید ارسال می‌شود.</>}
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={checkingOut}
                        onClick={() => setCheckoutPlan(null)}
                        className="flex-1 rounded-xl border border-[var(--line)] py-3 text-xs font-bold text-[var(--ink)] cursor-pointer"
                      >
                        انصراف
                      </button>
                      <button
                        type="button"
                        disabled={checkingOut}
                        onClick={() => handleCheckoutPlan(checkoutPlan)}
                        className={`flex-[1.6] rounded-xl py-3 text-xs font-extrabold text-white disabled:opacity-60 cursor-pointer ${
                          isFreeCheckout ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-[#E8457F] hover:bg-[#d6366e]'
                        }`}
                      >
                        {checkingOut
                          ? 'در حال فعال‌سازی...'
                          : isFreeCheckout
                            ? 'تأیید و فعال‌سازی رایگان'
                            : 'پرداخت و فعال‌سازی آنی'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        );
      })()}

      {/* Seller Portal */}
      {section === 'seller' && sellerData && (
        <SellerPortalWorkspace
          data={sellerData}
          todayLongLabel={todayLongLabel}
          onRefresh={loadData}
          onNotice={setNotice}
        />
      )}

      {/* Appointment Details, Customer Dossier, Internal Note & Invoice Modal */}
      <BookingDetailsModal
        booking={detailBooking}
        providerName={data?.provider?.displayName || 'مرکز خدمات آراسته'}
        services={data?.services || []}
        justConfirmed={detailMeta.justConfirmed}
        initialDossier={detailMeta.dossier}
        onClose={() => {
          setDetailBooking(null);
          setDetailMeta({ justConfirmed: false, dossier: null });
        }}
        onSaved={(updated) => {
          setDetailBooking(updated);
          loadData();
        }}
        onNotice={(type, text) => setNotice({ type, text })}
      />
            </div>
          ),
        }}
      />
    </div>
  );
}
