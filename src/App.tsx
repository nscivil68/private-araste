import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  Home,
  LayoutGrid,
  LocateFixed,
  MapPin,
  Moon,
  Paintbrush,
  Search,
  Sun,
  Tag,
  User as UserIcon,
  Wrench,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import type { StudioSection } from './components/AdminDashboardView';import { StudioLoadingFallback } from './components/StudioLoadingFallback.shared';
import {
  CategoryIcon3D,
  FooterCelebration3D,
  Interactive3DTile,
  ProBadge3D,
  ProNavTagIcon,
  Tactile3DSprite,
  getCategoryPastelDiscClass,
} from './components/ArastehIcons3D';
import { AuthModal, type AuthPortalMode } from './components/AuthModal';
import { BookingSheet } from './components/BookingSheet';
import { CustomerBookingsView, type AccountSubTab } from './components/CustomerBookingsView';
import { LiveNotificationCenter } from './components/LiveNotificationCenter';
import { MarketplaceView } from './components/MarketplaceView';
import { ProviderCard } from './components/ProviderCard';
import { ProviderProfileModal } from './components/ProviderProfileModal';
import {
  ProviderWorkspaceShell,
  type ProviderSection,
  type ProviderShellSummary,
} from './components/ProviderWorkspaceShell';
import {
  ARASTEH_CLUB_TIERS,
  AllServicesSheet,
  SnappBannerCarousel,
  SnappClubRewardCard,
  SnappCountdown,
  SnappProductDealCard,
  SnappProviderDealCard,
  SnappSectionHeader,
  SnappSplitPromoCard,
  type CarouselSlide,
} from './components/SnappHomeKit';
import {
  BookingStateCard,
  HomeShimmer,
  ProviderCardShimmer,
  SideDrawer,
  TEHRAN_NEIGHBORHOODS,
  type TehranNeighborhoodPreset,
} from './components/SnappPrimitives';
import { SplashOnboarding } from './components/SplashOnboarding';
import { StudioBlockRenderer, StudioDynamicIcon } from './components/StudioBlockRenderer';
import { StudioBrandLogo } from './components/StudioBrandLogo';
import {
  StudioGlobalPartRenderer,
  StudioPopupHost,
  StudioTemplateLayout,
} from './components/StudioTemplateLayout';
import { TehranMap } from './components/TehranMap';
import { apiFetch, getAudienceViewPref, refreshSession, setAudienceViewPref, setAuthToken } from './lib/api';
import { downloadProjectZip } from './lib/exportProjectZip';
import { triggerTapHaptic } from './lib/feedback';
import { isCustomBlock, normalizeHex, reportClientError, shiftHexBrightness } from './lib/studioHelpers';
import {
  evaluateDisplayCondition,
  type StudioDynamicContext,
  type StudioViewerContext,
} from './lib/studioProCatalog';
import { toPersianDigits } from './shared/fa';
import type {
  AdCampaign,
  Booking,
  CmsBlock,
  CmsCustomPage,
  CmsHomeConfig,
  CustomQuickTile,
  Gender,
  GeoPoint,
  Product,
  ProviderService,
  PublicProviderCard,
  ServiceType,
  StudioFeatureFlags,
  StudioPopupTargetPage,
  StudioPublicConfig,
  User,
} from './shared/types';

// Role-gated heavy panels are code-split so the public storefront ships a much smaller initial bundle.
const LazyAdminDashboardView = lazy(() => import('./components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView })));
const LazyProviderPortalView = lazy(() => import('./components/ProviderPortalView').then((m) => ({ default: m.ProviderPortalView })));
const AdminDashboardView = (props: ComponentProps<typeof LazyAdminDashboardView>) => (
  <Suspense fallback={<StudioLoadingFallback />}>
    <LazyAdminDashboardView {...props} />
  </Suspense>
);
const ProviderPortalView = (props: ComponentProps<typeof LazyProviderPortalView>) => (
  <Suspense fallback={<StudioLoadingFallback />}>
    <LazyProviderPortalView {...props} />
  </Suspense>
);


type AppView = 'home' | 'search' | 'shop' | 'account' | 'provider' | 'admin' | 'page';
type WorkspaceMode = 'customer' | 'provider' | 'admin';

const STUDIO_STAFF_ROLES = ['admin', 'support', 'finance', 'content_editor'] as const;

const DEFAULT_STUDIO_FEATURES: StudioFeatureFlags = {
  enableShop: true,
  enableMobileVisit: true,
  enableClub: true,
  enableStories: true,
  enableMapPreview: true,
  enableProviderRegistration: true,
  enablePromoBanner: true,
  maintenanceMode: false,
  maintenanceMessage: 'سامانه در حال به‌روزرسانی کوتاه‌مدت است و به‌زودی با امکانات جدید در دسترس شما خواهد بود.',
};

const CUSTOM_TILE_TONE_CLASSES: Record<CustomQuickTile['tone'], string> = {
  emerald: 'bg-[#E3F6EA] text-[#146341] dark:bg-[#163625] dark:text-[#6EE7A0]',
  blue: 'bg-[#E8F0FE] text-[#0B4FC0] dark:bg-[#192847] dark:text-[#93C5FD]',
  teal: 'bg-[#E0F4F1] text-[#0F766E] dark:bg-[#133532] dark:text-[#5EEAD4]',
  amber: 'bg-[#FEF3D1] text-[#854D0E] dark:bg-[#3A2D12] dark:text-[#FCD364]',
  indigo: 'bg-[#EEF2FF] text-[#4338CA] dark:bg-[#1E224B] dark:text-[#A5B4FC]',
  rose: 'bg-[#FFE4E6] text-[#BE123C] dark:bg-[#3F1722] dark:text-[#FDA4AF]',
};

function readInitialPageSlug(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('page');
  return raw && /^[a-z0-9-]{1,48}$/i.test(raw.trim()) ? raw.trim().toLowerCase() : null;
}

function isMapFirstLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return window.location.pathname === '/map' || params.get('view') === 'map' || params.get('map') === '1';
}

function readInitialView(): AppView {
  if (readInitialPageSlug()) return 'page';
  return isMapFirstLocation() ? 'search' : 'home';
}

const EMPTY_PROVIDER_SUMMARY: ProviderShellSummary = {
  businessName: '',
  roleLabel: '',
  pendingCount: 0,
  todayCount: 0,
  recallCount: 0,
  lowStockCount: 0,
  inquiriesCount: 0,
};

interface HomeApiResponse {
  cms: CmsHomeConfig;
  viewerGender: Gender;
  categories: ServiceType[];
  campaigns: AdCampaign[];
  featuredProviders: PublicProviderCard[];
  products: Product[];
  studio?: StudioPublicConfig;
}

export default function App() {
  const [activeCustomPageSlug, setActiveCustomPageSlug] = useState<string | null>(() => readInitialPageSlug());
  const [activeCustomPage, setActiveCustomPage] = useState<CmsCustomPage | null>(null);
  const [loadingCustomPage, setLoadingCustomPage] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspaceMode>('customer');
  const [view, setView] = useState<AppView>(() => readInitialView());
  const [providerSection, setProviderSection] = useState<ProviderSection>('overview');
  const [providerSummary, setProviderSummary] = useState<ProviderShellSummary>(EMPTY_PROVIDER_SUMMARY);
  const [isDark, setIsDark] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [audienceView, setAudienceView] = useState<Gender>(() => getAudienceViewPref());
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Restore the signed-in session after a reload using the HttpOnly rotating refresh cookie.
  useEffect(() => {
    let cancelled = false;
    refreshSession().then((r) => {
      if (!cancelled && r) setUser(r.user as User);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const [authInitialPortal, setAuthInitialPortal] = useState<AuthPortalMode>('customer');

  const [homeData, setHomeData] = useState<HomeApiResponse | null>(null);
  const [homeLoading, setHomeLoading] = useState(true);
  const [homeError, setHomeError] = useState<string | null>(null);

  // Search & Spatial state
  const [selectedNeighborhood, setSelectedNeighborhood] = useState<TehranNeighborhoodPreset>(
    TEHRAN_NEIGHBORHOODS[0]
  );
  const [userLoc, setUserLoc] = useState<GeoPoint>(TEHRAN_NEIGHBORHOODS[0].point);
  const [locationStatus, setLocationStatus] = useState<'idle' | 'requesting' | 'granted' | 'denied' | 'unsupported'>('idle');
  const [locationSource, setLocationSource] = useState<'device' | 'manual'>('manual');
  const [locationSearchQuery, setLocationSearchQuery] = useState('');
  const [radiusKm, setRadiusKm] = useState(25);
  const [searchMode, setSearchMode] = useState<'nearby' | 'at_customer'>('nearby');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | undefined>(undefined);
  const [sortBy, setSortBy] = useState<'relevance' | 'distance' | 'rating' | 'price'>('relevance');
  const [searchResults, setSearchResults] = useState<PublicProviderCard[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [selectedMapProviderId, setSelectedMapProviderId] = useState<string | null>(null);

  // Modals, Drawer & Active Booking State
  const [accountTab, setAccountTab] = useState<AccountSubTab>('bookings');
  const [servicesSheetOpen, setServicesSheetOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeBooking, setActiveBooking] = useState<Booking | null>(null);
  const [activeBookingsCount, setActiveBookingsCount] = useState(0);
  const [profileSlug, setProfileSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('provider');
  });
  const [profileInitialStaffId, setProfileInitialStaffId] = useState<string | null>(null);
  const [adminInitialSection, setAdminInitialSection] = useState<StudioSection | undefined>(undefined);
  const [adminInitialTarget, setAdminInitialTarget] = useState<string | undefined>(undefined);
  const [forcedPopupId, setForcedPopupId] = useState<string | null>(null);
  const [bookingCtx, setBookingCtx] = useState<{
    provider: PublicProviderCard;
    service?: ProviderService;
    staffId?: string;
  } | null>(null);
  const [activeStory, setActiveStory] = useState<AdCampaign | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [pendingZipDownload, setPendingZipDownload] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('download') === 'zip';
  });
  const [zipDownloadError, setZipDownloadError] = useState<string | null>(null);
  const defaultDarkAppliedRef = useRef(false);
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('download') === 'zip' || params.get('page') || isMapFirstLocation()) return false;
    if (params.get('splash') === '1') return true;
    try {
      return window.localStorage.getItem('arasteh_splash_seen') !== '1';
    } catch {
      return true;
    }
  });

  const requestUserLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationStatus('unsupported');
      return;
    }
    setLocationStatus('requesting');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next: GeoPoint = { lat: position.coords.latitude, lng: position.coords.longitude };
        if (!Number.isFinite(next.lat) || !Number.isFinite(next.lng)) {
          setLocationStatus('denied');
          return;
        }
        setUserLoc(next);
        setLocationSource('device');
        setLocationStatus('granted');
      },
      () => setLocationStatus('denied'),
      { enableHighAccuracy: true, maximumAge: 300_000, timeout: 12_000 }
    );
  }, []);

  useEffect(() => {
    requestUserLocation();
  }, [requestUserLocation]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  // Apply studio default dark-mode setting once on initial load without overriding manual toggles
  useEffect(() => {
    if (defaultDarkAppliedRef.current || !homeData?.studio?.theme) return;
    defaultDarkAppliedRef.current = true;
    if (homeData.studio.theme.defaultDark) {
      setIsDark(true);
    }
  }, [homeData?.studio?.theme]);

  // Capture unhandled client-side runtime errors and report them to the Studio observability log
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      const msg = event.message || 'خطای غیرمنتظره در مرورگر';
      if (/ResizeObserver|WebSocket/i.test(msg)) return;
      reportClientError({
        message: msg,
        source: event.filename ? `${event.filename.split('/').pop()}:${event.lineno}` : 'window.error',
        stack: event.error instanceof Error ? event.error.stack : undefined,
      });
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const msg = reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : '';
      if (!msg || /AbortError|WebSocket/i.test(msg)) return;
      reportClientError({
        message: msg,
        source: 'unhandledrejection',
        stack: reason instanceof Error ? reason.stack : undefined,
      });
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  // Load active custom CMS page when viewing /?page=<slug>
  useEffect(() => {
    if (view !== 'page' || !activeCustomPageSlug) return;
    let cancelled = false;
    setLoadingCustomPage(true);
    apiFetch<{ page: CmsCustomPage }>(`/pages/${encodeURIComponent(activeCustomPageSlug)}`)
      .then((res) => {
        if (!cancelled) setActiveCustomPage(res.page);
      })
      .catch(() => {
        if (!cancelled) setActiveCustomPage(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingCustomPage(false);
      });
    return () => {
      cancelled = true;
    };
  }, [view, activeCustomPageSlug, user]);

  useEffect(() => {
    if (!pendingZipDownload) return;
    if (!user || !user.roles.includes('admin')) {
      setAuthInitialPortal('customer');
      setAuthModalOpen(true);
      return;
    }
    setWorkspace('admin');
    setView('admin');
    setPendingZipDownload(false);
    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
    setZipDownloadError(null);
    downloadProjectZip().catch((err) => {
      setZipDownloadError(err instanceof Error ? err.message : 'خطا در دانلود فایل زیپ پروژه');
    });
  }, [pendingZipDownload, user]);

  const loadHome = useCallback(async () => {
    setHomeLoading(true);
    setHomeError(null);
    try {
      const res = await apiFetch<HomeApiResponse>(`/home?lat=${userLoc.lat}&lng=${userLoc.lng}`);
      setHomeData(res);
    } catch (err) {
      setHomeError(err instanceof Error ? err.message : 'خطا در بارگذاری اطلاعات صفحه اول');
    } finally {
      setHomeLoading(false);
    }
  }, [userLoc.lat, userLoc.lng]);

  const loadSearch = useCallback(async () => {
    setSearchLoading(true);
    try {
      const params = new URLSearchParams({
        lat: String(userLoc.lat),
        lng: String(userLoc.lng),
        radiusKm: String(radiusKm),
        mode: searchMode,
        sort: sortBy,
      });
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (selectedCategoryId) params.set('serviceTypeId', String(selectedCategoryId));
      const res = await apiFetch<{ items: PublicProviderCard[] }>(`/search?${params.toString()}`);
      setSearchResults(res.items);
    } catch {
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  }, [userLoc, radiusKm, searchMode, sortBy, searchQuery, selectedCategoryId]);

  useEffect(() => {
    loadHome();
  }, [loadHome, audienceView, user]);

  useEffect(() => {
    loadSearch();
  }, [loadSearch, audienceView, user]);

  useEffect(() => {
    if (!user || workspace !== 'customer') {
      if (!user) {
        setFavorites([]);
        setActiveBooking(null);
        setActiveBookingsCount(0);
      }
      return;
    }
    apiFetch<{ items: { targetType: string; targetId: string }[] }>('/favorites')
      .then((res) => setFavorites(res.items.filter((f) => f.targetType === 'provider').map((f) => f.targetId)))
      .catch(() => {});
    apiFetch<{ items: Booking[] }>('/bookings?role=customer')
      .then((res) => {
        const upcoming = res.items.filter((b) => b.status === 'pending' || b.status === 'confirmed');
        setActiveBookingsCount(upcoming.length);
        setActiveBooking(upcoming[0] || null);
      })
      .catch(() => {});
  }, [user, workspace]);

  const handleSelectNeighborhood = (preset: TehranNeighborhoodPreset) => {
    setSelectedNeighborhood(preset);
    setUserLoc(preset.point);
    setLocationSource('manual');
    setLocationStatus('granted');
  };

  const manualLocationMatches = useMemo(() => {
    const query = locationSearchQuery.trim().toLocaleLowerCase('fa');
    if (!query) return TEHRAN_NEIGHBORHOODS;
    return TEHRAN_NEIGHBORHOODS.filter((item) =>
      `${item.label} ${item.subtitle}`.toLocaleLowerCase('fa').includes(query)
    );
  }, [locationSearchQuery]);

  const handleSwitchAudience = (next: Gender) => {
    if (user && user.gender === 'male' && next === 'female') return;
    setAudienceViewPref(next);
    setAudienceView(next);
    setSelectedCategoryId(undefined);
  };

  const handleToggleFavorite = async (providerId: string) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    try {
      const res = await apiFetch<{ active: boolean }>('/favorites/toggle', {
        method: 'POST',
        body: JSON.stringify({ targetType: 'provider', targetId: providerId }),
      });
      setFavorites((prev) =>
        res.active ? [...new Set([...prev, providerId])] : prev.filter((id) => id !== providerId)
      );
    } catch {
      // ignore
    }
  };

  const handleOpenCampaign = (camp: AdCampaign) => {
    apiFetch('/ads/events', {
      method: 'POST',
      body: JSON.stringify({ campaignId: camp.id, kind: 'click' }),
    }).catch(() => {});
    if (camp.advertiserProviderId) {
      setProfileSlug(camp.advertiserProviderId);
    }
  };

  const isAdminUser = Boolean(user?.roles.includes('admin'));
  const isStudioStaff = Boolean(
    user?.roles.some((r) => (STUDIO_STAFF_ROLES as readonly string[]).includes(r))
  );
  const isProviderOwnerOrAdmin = Boolean(
    user && (user.roles.includes('provider_owner') || user.roles.includes('admin'))
  );
  const isProviderRole = Boolean(
    user && (user.roles.includes('provider_owner') || user.roles.includes('provider_staff'))
  );
  const isSellerRole = Boolean(user?.roles.includes('seller'));
  const isStaffOnly = Boolean(
    user?.roles.includes('provider_staff') && !isProviderOwnerOrAdmin && !isSellerRole
  );
  const isPartnerUser = isProviderRole || isSellerRole;

  const studio = homeData?.studio;
  const studioFeatures = studio?.features ?? DEFAULT_STUDIO_FEATURES;
  const brandName = studio?.theme.brandName?.trim() || 'آراسته';
  const radiusPreset = studio?.theme.radiusPreset ?? 'rounded';
  const tileRadius =
    radiusPreset === 'sharp' ? 'rounded-lg' : radiusPreset === 'soft' ? 'rounded-[24px]' : 'rounded-[18px]';
  const trayRadius =
    radiusPreset === 'sharp' ? 'rounded-xl' : radiusPreset === 'soft' ? 'rounded-[30px]' : 'rounded-[24px]';
  const controlRadius =
    radiusPreset === 'sharp' ? 'rounded-lg' : radiusPreset === 'soft' ? 'rounded-[20px]' : 'rounded-[14px]';
  const customQuickTiles = useMemo(
    () => (studio?.customTiles ?? []).filter((t) => t.enabled),
    [studio?.customTiles]
  );
  const footerCustomPages = useMemo(
    () => (studio?.pages ?? []).filter((p) => p.showInFooter),
    [studio?.pages]
  );

  const canEditStudio = Boolean(user?.roles.some((r) => r === 'admin' || r === 'content_editor'));
  const studioViewer = useMemo<StudioViewerContext>(
    () => ({ isLoggedIn: Boolean(user), roles: user?.roles || [] }),
    [user]
  );
  const baseDynamicCtx = useMemo<StudioDynamicContext>(
    () => ({
      brandName,
      brandTagline: studio?.theme.tagline || '',
      user: user
        ? {
            name: `${user.firstName} ${user.lastName}`.trim(),
            mobile: user.mobile,
            roleLabel: isAdminUser ? 'مدیر' : isStaffOnly ? 'متخصص' : isPartnerUser ? 'سرویس‌دهنده' : 'مشتری',
          }
        : undefined,
      stats: {
        providerCount: String(homeData?.featuredProviders.length ?? 0),
        productCount: String(homeData?.products.length ?? 0),
      },
    }),
    [brandName, homeData?.featuredProviders.length, homeData?.products.length, isAdminUser, isPartnerUser, isStaffOnly, studio?.theme.tagline, user]
  );

  const storefrontThemeStyle = useMemo<CSSProperties | undefined>(() => {
    const theme = studio?.theme;
    const ds = studio?.designSystem;
    if (!theme && !ds) return undefined;
    const primary = normalizeHex(theme?.primaryHex, '#22A958');
    const accent = normalizeHex(theme?.accentHex, '#0B63E5');
    const vars: Record<string, string> = {};
    if (primary.toLowerCase() !== '#22a958') {
      vars['--primary'] = isDark ? shiftHexBrightness(primary, 26) : primary;
      vars['--acc'] = vars['--primary'];
      vars['--acc-deep'] = shiftHexBrightness(primary, -22);
      vars['--primary-variant'] = shiftHexBrightness(primary, 34);
      vars['--acc2'] = vars['--primary-variant'];
    }
    if (accent.toLowerCase() !== '#0b63e5') {
      vars['--blue'] = isDark ? shiftHexBrightness(accent, 26) : accent;
      vars['--info'] = vars['--blue'];
      vars['--secondary'] = vars['--blue'];
    }
    if (ds?.secondaryHex) {
      const sec = normalizeHex(ds.secondaryHex, accent);
      vars['--secondary'] = isDark ? shiftHexBrightness(sec, 24) : sec;
    }
    if (ds?.contentMaxWidthPx && ds.contentMaxWidthPx >= 960 && ds.contentMaxWidthPx <= 1600) {
      vars['--studio-max-w'] = `${ds.contentMaxWidthPx}px`;
    }
    if (ds?.headingWeight) {
      vars['--studio-heading-weight'] = String(ds.headingWeight);
    }
    if (ds?.baseFontScale && ds.baseFontScale !== 1) {
      const clamped = Math.max(0.9, Math.min(1.15, ds.baseFontScale));
      vars['fontSize'] = `${Math.round(clamped * 100)}%`;
    }
    return Object.keys(vars).length ? (vars as CSSProperties) : undefined;
  }, [studio?.designSystem, studio?.theme, isDark]);

  const clearPageQueryParam = useCallback(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.has('page')) {
      url.searchParams.delete('page');
      const next = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, '', next);
    }
  }, []);

  const openAuthModal = useCallback((portal: AuthPortalMode = 'customer') => {
    setAuthInitialPortal(portal);
    setAuthModalOpen(true);
  }, []);

  const enterProviderWorkspace = useCallback(() => {
    setDrawerOpen(false);
    setServicesSheetOpen(false);
    clearPageQueryParam();
    if (user && (isPartnerUser || isAdminUser)) {
      setProviderSection(isStaffOnly ? 'staff_overview' : isProviderRole || isAdminUser ? 'overview' : 'seller');
      setWorkspace('provider');
      setView('provider');
    } else {
      setWorkspace('customer');
      setView('provider');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [user, isPartnerUser, isAdminUser, isProviderRole, isStaffOnly, clearPageQueryParam]);

  const enterCustomerWorkspace = useCallback(
    (nextView: AppView = 'home') => {
      setDrawerOpen(false);
      setServicesSheetOpen(false);
      if (nextView !== 'page') clearPageQueryParam();
      setWorkspace('customer');
      setView(nextView);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [clearPageQueryParam]
  );

  const enterAdminWorkspace = useCallback(() => {
    if (!isStudioStaff) return;
    setDrawerOpen(false);
    setServicesSheetOpen(false);
    setAdminInitialSection('overview');
    setAdminInitialTarget(undefined);
    clearPageQueryParam();
    setWorkspace('admin');
    setView('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [isStudioStaff, clearPageQueryParam]);

  const openStudioForTarget = useCallback(
    (target: string) => {
      if (!canEditStudio) return;
      setProfileSlug(null);
      setProfileInitialStaffId(null);
      setDrawerOpen(false);
      setServicesSheetOpen(false);
      clearPageQueryParam();
      setAdminInitialSection('builder');
      setAdminInitialTarget(target);
      setWorkspace('admin');
      setView('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [canEditStudio, clearPageQueryParam]
  );

  const openCustomPage = useCallback((slug: string) => {
    const clean = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!clean) return;
    setDrawerOpen(false);
    setServicesSheetOpen(false);
    setActiveCustomPageSlug(clean);
    setWorkspace('customer');
    setView('page');
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', `/?page=${encodeURIComponent(clean)}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleLogout = async () => {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setUser(null);
    clearPageQueryParam();
    setWorkspace('customer');
    setView('home');
    setProviderSection('overview');
    setProviderSummary(EMPTY_PROVIDER_SUMMARY);
  };

  const openAccount = useCallback(
    (tab: AccountSubTab = 'bookings') => {
      setAccountTab(tab);
      clearPageQueryParam();
      setWorkspace('customer');
      setView('account');
    },
    [clearPageQueryParam]
  );

  const handleStudioAction = useCallback(
    (action: string) => {
      if (!action || action === 'none' || action.startsWith('url:')) return;
      if (action.startsWith('popup:')) {
        setForcedPopupId(action.slice(6));
        return;
      }
      if (action.startsWith('anchor:')) {
        const elId = action.slice(7).replace(/[^a-zA-Z0-9_-]/g, '');
        if (elId) document.getElementById(elId)?.scrollIntoView({ behavior: 'smooth' });
        return;
      }
      if (action.startsWith('tel:')) {
        if (/^tel:[0-9+]{5,20}$/.test(action)) window.location.href = action;
        return;
      }
      if (action.startsWith('page:')) {
        openCustomPage(action.slice(5));
        return;
      }
      switch (action) {
        case 'home':
          enterCustomerWorkspace('home');
          break;
        case 'shop':
          enterCustomerWorkspace(studioFeatures.enableShop ? 'shop' : 'home');
          break;
        case 'club':
          openAccount('points');
          break;
        case 'bookings':
          openAccount('bookings');
          break;
        case 'provider':
        case 'staff_portal':
          enterProviderWorkspace();
          break;
        case 'auth':
          openAuthModal('customer');
          break;
        case 'mobile':
          setSearchMode('at_customer');
          enterCustomerWorkspace('search');
          break;
        case 'book':
        case 'search':
        default:
          setSearchMode('nearby');
          enterCustomerWorkspace('search');
          break;
      }
    },
    [enterCustomerWorkspace, enterProviderWorkspace, openAccount, openAuthModal, openCustomPage, studioFeatures.enableShop]
  );

  const handlePreviewFromStudio = useCallback(
    (target: string) => {
      const firstSlug = homeData?.featuredProviders[0]?.slug || 'prov-ava';
      if (target === 'home' || target === 'tpl:header' || target === 'tpl:footer') {
        setProfileSlug(null);
        enterCustomerWorkspace('home');
      } else if (target === 'tpl:provider_profile') {
        enterCustomerWorkspace('home');
        setProfileInitialStaffId(null);
        setProfileSlug(firstSlug);
      } else if (target === 'tpl:specialist_profile') {
        enterCustomerWorkspace('home');
        setProfileInitialStaffId('__first__');
        setProfileSlug(firstSlug);
      } else if (target === 'tpl:search') {
        setProfileSlug(null);
        enterCustomerWorkspace('search');
      } else if (target === 'tpl:shop') {
        setProfileSlug(null);
        enterCustomerWorkspace('shop');
      } else if (target === 'tpl:customer_account') {
        setProfileSlug(null);
        openAccount('bookings');
      } else if (target === 'tpl:provider_portal' || target === 'tpl:staff_portal') {
        setProfileSlug(null);
        enterProviderWorkspace();
      } else {
        setProfileSlug(null);
        openCustomPage(target);
      }
    },
    [enterCustomerWorkspace, enterProviderWorkspace, homeData?.featuredProviders, openAccount, openCustomPage]
  );

  const visibleBlocks = useMemo(() => {
    if (!homeData?.cms.blocks) return [];
    return [...homeData.cms.blocks].filter((b) => b.visible).sort((a, b) => a.order - b.order);
  }, [homeData]);

  const carouselSlides = useMemo<CarouselSlide[]>(() => {
    if (!homeData) return [];
    const slides: CarouselSlide[] = homeData.campaigns.map((camp) => ({
      id: camp.id,
      kicker: camp.advertiserName,
      title: camp.title,
      subtitle: camp.subtitle,
      imageUrl: camp.imageUrl || '/src/assets/images/hero_beauty_clinic_1797239264627.jpg',
      ctaLabel: 'بیشتر بدانید',
      onAction: () => handleOpenCampaign(camp),
    }));
    slides.push({
      id: 'arasteh-hero-default',
      kicker: 'آراسته · احراز اصالت مراکز',
      title: homeData.cms.heroHeadline,
      subtitle: homeData.cms.heroSubheadline,
      imageUrl: '/src/assets/images/hero_beauty_clinic_1797239264627.jpg',
      ctaLabel: 'مشاهده روی نقشه',
      onAction: () => setView('search'),
    });
    if (slides.length < 2) {
      slides.push({
        id: 'arasteh-pro-slide',
        kicker: 'آراسته‌پرو',
        title: 'مدیریت هوشمند سالن و کلینیک با تقویم شمسی',
        subtitle: 'پرونده مشتریان، پیش‌فاکتور کشویی و ۶ ماه اشتراک رایگان',
        imageUrl: '/src/assets/images/splash_salon_suite_1797323465706.jpg',
        ctaLabel: 'آشنایی با پنل',
        onAction: () => enterProviderWorkspace(),
      });
    }
    return slides;
  }, [homeData, enterProviderWorkspace]);

  const shopCategoryCircles = useMemo(() => {
    if (!homeData?.products.length) return [];
    const seen = new Map<string, string>();
    for (const pr of homeData.products) {
      if (pr.categoryName && !seen.has(pr.categoryName)) {
        seen.set(pr.categoryName, pr.imageUrl);
      }
    }
    return Array.from(seen.entries()).map(([name, imageUrl]) => ({ name, imageUrl }));
  }, [homeData]);

  const activeCampaignEndsAt = useMemo(() => {
    if (!homeData?.campaigns.length) return undefined;
    const now = Date.now();
    const upcoming = homeData.campaigns
      .map((c) => c.endsAt)
      .filter((iso) => Number.isFinite(new Date(iso).getTime()) && new Date(iso).getTime() > now)
      .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
    return upcoming[0];
  }, [homeData]);

  const redeemableTiersCount = user
    ? ARASTEH_CLUB_TIERS.filter((t) => (user.pointsBalance ?? 0) >= t.pointsCost).length
    : 0;
  const offersBadgeCount = (homeData?.campaigns.length ?? 0) + redeemableTiersCount;
  const moreServicesCount = (homeData?.categories.length ?? 7) + 3;
  const firstBeautyCategoryId =
    homeData?.categories.find((c) => c.icon === 'Sparkles' || c.slug.includes('skin'))?.id ??
    homeData?.categories[0]?.id;

  const effectiveGender = user ? user.gender : audienceView;
  const showProviderShell = Boolean(user && (isPartnerUser || isAdminUser) && workspace === 'provider');
  const showAdminShell = Boolean(user && isStudioStaff && workspace === 'admin');
  const isPartnerBrowsingCustomer = Boolean(user && (isPartnerUser || isStudioStaff) && workspace === 'customer');

  const desktopNavItems = useMemo(() => {
    const goHome = () => enterCustomerWorkspace('home');
    const goSearch = () => enterCustomerWorkspace('search');
    const goShop = () => enterCustomerWorkspace('shop');
    const customNav = (studio?.headerNav || []).filter(
      (n) => n.enabled && evaluateDisplayCondition({ audience: n.audience }, studioViewer)
    );
    if (studio?.headerOptions?.useCustomNav && customNav.length > 0) {
      return customNav.slice(0, 6).map((n) => ({
        id: n.id,
        label: n.label,
        active:
          (n.action === 'home' && view === 'home') ||
          (n.action === 'search' && view === 'search') ||
          (n.action === 'shop' && view === 'shop') ||
          (n.action === 'bookings' && view === 'account' && accountTab === 'bookings') ||
          (n.action === 'club' && view === 'account' && accountTab === 'points') ||
          (n.action.startsWith('page:') && view === 'page' && activeCustomPageSlug === n.action.slice(5)),
        onClick: () => handleStudioAction(n.action),
      }));
    }
    const items: { id: string; label: string; active: boolean; onClick: () => void }[] = isStudioStaff
      ? [
          { id: 'home', label: 'خانه', active: view === 'home', onClick: goHome },
          { id: 'search', label: 'نقشه و رزرو', active: view === 'search', onClick: goSearch },
          ...(studioFeatures.enableShop
            ? [{ id: 'shop', label: 'فروشگاه', active: view === 'shop', onClick: goShop }]
            : []),
          ...(isAdminUser || isPartnerUser
            ? [{ id: 'provider', label: 'پنل سرویس‌دهنده', active: view === 'provider', onClick: enterProviderWorkspace }]
            : []),
          { id: 'admin', label: 'استودیو مدیر', active: view === 'admin', onClick: enterAdminWorkspace },
        ]
      : isPartnerUser
      ? [
          { id: 'home', label: 'خانه', active: view === 'home', onClick: goHome },
          { id: 'search', label: 'نقشه و رزرو', active: view === 'search', onClick: goSearch },
          ...(studioFeatures.enableShop
            ? [{ id: 'shop', label: 'فروشگاه', active: view === 'shop', onClick: goShop }]
            : []),
          {
            id: 'provider',
            label: isStaffOnly ? 'پروفایل متخصص' : 'پنل سرویس‌دهنده',
            active: false,
            onClick: enterProviderWorkspace,
          },
        ]
      : user
      ? [
          { id: 'home', label: 'خانه', active: view === 'home', onClick: goHome },
          { id: 'search', label: 'نقشه و رزرو', active: view === 'search', onClick: goSearch },
          ...(studioFeatures.enableShop
            ? [{ id: 'shop', label: 'فروشگاه', active: view === 'shop', onClick: goShop }]
            : []),
          {
            id: 'bookings',
            label: 'نوبت‌های من',
            active: view === 'account' && accountTab === 'bookings',
            onClick: () => openAccount('bookings'),
          },
          ...(studioFeatures.enableClub
            ? [
                {
                  id: 'club',
                  label: 'آراسته‌کلاب',
                  active: view === 'account' && accountTab === 'points',
                  onClick: () => openAccount('points'),
                },
              ]
            : []),
        ]
      : [
          { id: 'home', label: 'خانه', active: view === 'home', onClick: goHome },
          { id: 'search', label: 'نقشه و رزرو', active: view === 'search', onClick: goSearch },
          ...(studioFeatures.enableShop
            ? [{ id: 'shop', label: 'فروشگاه', active: view === 'shop', onClick: goShop }]
            : []),
          ...(studioFeatures.enableProviderRegistration
            ? [{ id: 'provider', label: 'پنل سرویس‌دهنده', active: view === 'provider', onClick: enterProviderWorkspace }]
            : []),
        ];

    const navPages = (studio?.pages ?? []).filter((p) => p.showInNav);
    const remaining = Math.max(0, 6 - items.length);
    for (const pg of navPages.slice(0, remaining)) {
      items.push({
        id: `page-${pg.id}`,
        label: pg.title,
        active: view === 'page' && activeCustomPageSlug === pg.slug,
        onClick: () => openCustomPage(pg.slug),
      });
    }
    return items;
  }, [
    accountTab,
    activeCustomPageSlug,
    enterAdminWorkspace,
    enterCustomerWorkspace,
    enterProviderWorkspace,
    isAdminUser,
    isPartnerUser,
    isStaffOnly,
    isStudioStaff,
    openAccount,
    openCustomPage,
    handleStudioAction,
    studio?.headerNav,
    studio?.headerOptions?.useCustomNav,
    studio?.pages,
    studioViewer,
    studioFeatures.enableClub,
    studioFeatures.enableProviderRegistration,
    studioFeatures.enableShop,
    user,
    view,
  ]);

  return (
    <MotionConfig reducedMotion="user">
    {showProviderShell && user ? (
      <ProviderWorkspaceShell
        user={user}
        isDark={isDark}
        section={providerSection}
        summary={providerSummary}
        onSectionChange={setProviderSection}
        onToggleTheme={() => setIsDark((d) => !d)}
        onSwitchToCustomer={() => enterCustomerWorkspace('home')}
        onSwitchToAdmin={isStudioStaff ? enterAdminWorkspace : undefined}
        onLogout={handleLogout}
      >
        <ProviderPortalView
          user={user}
          categories={homeData?.categories || []}
          section={providerSection}
          shellMode
          onSectionChange={setProviderSection}
          onSummaryChange={setProviderSummary}
          onRequireAuth={() => openAuthModal('provider')}
          onOpenProviderAuth={() => openAuthModal('provider')}
          onSwitchToCustomer={() => enterCustomerWorkspace('home')}
          studio={studio}
          dynamicContext={baseDynamicCtx}
          viewer={studioViewer}
          onStudioAction={handleStudioAction}
        />
      </ProviderWorkspaceShell>
    ) : showAdminShell && user ? (
      <AdminDashboardView
        user={user}
        isDark={isDark}
        initialSection={adminInitialSection}
        initialBuilderTarget={adminInitialTarget}
        onToggleTheme={() => setIsDark((d) => !d)}
        onSwitchToCustomer={() => enterCustomerWorkspace('home')}
        onSwitchToProvider={enterProviderWorkspace}
        onOpenCustomPage={openCustomPage}
        onPreviewTarget={handlePreviewFromStudio}
        onLogout={handleLogout}
        onRequireAuth={() => openAuthModal('customer')}
        onCmsPublished={loadHome}
      />
    ) : studioFeatures.maintenanceMode && !isStudioStaff ? (
      <div
        style={storefrontThemeStyle}
        className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink)] p-6"
      >
        <div className="max-w-md w-full rounded-3xl border border-[var(--line)] bg-[var(--card)] p-8 text-center space-y-4 snapp-card-shadow">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--tray)] text-[var(--primary)]">
            <Wrench className="h-7 w-7" />
          </div>
          <div className="flex justify-center">
            <StudioBrandLogo theme={studio?.theme} isDark={isDark} textClassName="text-lg font-extrabold text-[var(--primary)]" />
          </div>
          <h1 className="text-base font-extrabold text-[var(--ink)]">سایت موقتاً در حال به‌روزرسانی است</h1>
          <p className="text-xs sm:text-sm text-[var(--mut)] leading-relaxed">
            {studioFeatures.maintenanceMessage || DEFAULT_STUDIO_FEATURES.maintenanceMessage}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => openAuthModal('customer')}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-5 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] transition-colors"
            >
              ورود مدیر سیستم
            </button>
          </div>
        </div>
      </div>
    ) : (
    <div style={storefrontThemeStyle} className="min-h-screen bg-[var(--bg)] text-[var(--ink)] pb-24 md:pb-12">
      {/* Global Header Announcement Part (Elementor Pro Theme Builder) */}
      {studio?.systemTemplates?.header?.enabled && (
        <StudioGlobalPartRenderer
          blocks={studio.systemTemplates.header.blocks}
          studio={studio}
          dynamicContext={baseDynamicCtx}
          viewer={studioViewer}
          pageKey="tpl:header"
          onAction={handleStudioAction}
          onOpenProvider={(id) => {
            setProfileInitialStaffId(null);
            setProfileSlug(id);
          }}
        />
      )}

      {/* Strict 3-Zone Top Bar Contract (Non-sticky on mobile to satisfy <= 15% sticky cap) */}
      <header
        style={
          studio?.theme.headerBgHex && !isDark
            ? { backgroundColor: normalizeHex(studio.theme.headerBgHex, '#FFFFFF') }
            : undefined
        }
        className={`relative ${studio?.headerOptions?.sticky === false ? '' : 'md:sticky md:top-0'} z-30 ${
          studio?.headerOptions?.showBorder === false ? '' : 'border-b border-[var(--line)]/70'
        } bg-[var(--card)]/95 backdrop-blur-md`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 lg:px-8 h-12 md:h-16">
          {/* Zone 1: Single-element brand logo / wordmark */}
          <button
            type="button"
            onClick={() => enterCustomerWorkspace('home')}
            className="inline-flex items-center whitespace-nowrap shrink-0"
          >
            <StudioBrandLogo theme={studio?.theme} isDark={isDark} compact />
          </button>

          {/* Zone 2: Role-tailored concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--mut)]">
            {desktopNavItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-[var(--ink)] ${
                  item.active
                    ? 'text-[var(--ink)] font-bold underline decoration-[var(--primary)] decoration-2 underline-offset-8'
                    : ''
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action (+ optional theme toggle when enabled in headerOptions) */}
          <div className="flex items-center gap-2 shrink-0">
            {studio?.headerOptions?.showThemeToggle && (
              <button
                type="button"
                onClick={() => setIsDark((d) => !d)}
                aria-label={isDark ? 'حالت روشن' : 'حالت تیره'}
                className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--surface)] transition-colors shrink-0"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => (user ? openAccount('bookings') : openAuthModal('customer'))}
              className={`min-h-[38px] md:min-h-[40px] rounded-xl px-3.5 md:px-4 py-1.5 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                user
                  ? 'border border-[var(--line)] bg-[var(--tray)] text-[var(--ink)] hover:border-[var(--primary)]'
                  : 'bg-[var(--primary)] text-white shadow-sm hover:bg-[var(--acc-deep)]'
              }`}
            >
              {user ? `حساب ${user.firstName}` : studio?.theme.headerCtaLabel?.trim() || 'ورود / ثبت‌نام'}
            </button>
          </div>
        </div>
      </header>

      {/* Non-sticky Return Strip when Studio Staff or a Partner temporarily previews Customer Mode */}
      {isPartnerBrowsingCustomer && (
        <div
          className={
            isStudioStaff
              ? 'border-b border-[#4338CA]/20 bg-[#EEF2FF] dark:bg-[#1E224B] text-[#312E81] dark:text-[#C7D2FE]'
              : 'border-b border-[#0D9488]/20 bg-[#E0F4F1] dark:bg-[#133532] text-[#0F4C46] dark:text-[#5EEAD4]'
          }
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 lg:px-8 py-2 text-xs">
            <span className="font-semibold">
              {isStudioStaff
                ? `در حال پیش‌نمایش زنده سایت با حساب مدیریت هستید.${studioFeatures.maintenanceMode ? ' (حالت تعمیرات فعال است)' : ''}`
                : isStaffOnly
                ? 'شما با حساب متخصص در حال مشاهده نمای مشتری هستید.'
                : 'شما با حساب سرویس‌دهنده در حال مشاهده نمای مشتری هستید.'}
            </span>
            <div className="flex items-center gap-2">
              {canEditStudio && (
                <button
                  type="button"
                  onClick={() => {
                    const currentTarget =
                      view === 'home'
                        ? 'home'
                        : view === 'search'
                        ? 'tpl:search'
                        : view === 'shop'
                        ? 'tpl:shop'
                        : view === 'account'
                        ? 'tpl:customer_account'
                        : view === 'provider'
                        ? 'tpl:provider_portal'
                        : view === 'page' && activeCustomPage
                        ? activeCustomPage.id
                        : 'home';
                    openStudioForTarget(currentTarget);
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#4338CA]/30 bg-white/80 dark:bg-white/10 px-3 text-[11px] font-extrabold text-[#312E81] dark:text-[#E0E7FF] hover:bg-white dark:hover:bg-white/15 transition-colors whitespace-nowrap"
                >
                  <Paintbrush className="h-3.5 w-3.5" />
                  <span>ویرایش صفحه</span>
                </button>
              )}
              {isStudioStaff && (
                <button
                  type="button"
                  onClick={enterAdminWorkspace}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[#4338CA] px-3 text-[11px] font-extrabold text-white hover:bg-[#3730A3] transition-colors whitespace-nowrap"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>بازگشت به استودیو مدیر</span>
                </button>
              )}
              {(isPartnerUser || isAdminUser) && (
                <button
                  type="button"
                  onClick={enterProviderWorkspace}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-3 text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                    isStudioStaff
                      ? 'border border-[#4338CA]/30 bg-white/70 dark:bg-white/10 text-[#312E81] dark:text-[#E0E7FF] hover:bg-white dark:hover:bg-white/15'
                      : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                  }`}
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>
                    {isStudioStaff
                      ? 'آراسته‌پرو'
                      : isStaffOnly
                      ? 'بازگشت به پروفایل متخصص'
                      : 'بازگشت به پنل آراسته‌پرو'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== HOME VIEW (Clean White SuperApp Feed) ==================== */}
      {view === 'home' && (
        <main className="mx-auto max-w-7xl px-4 lg:px-8 pt-3.5 pb-6 sm:pt-5 space-y-7 sm:space-y-9">
          <h1 className="sr-only">
            {brandName} — {studio?.theme.tagline || 'سوپراپ رزرو خدمات زیبایی، کلینیک‌های سلامت و فروشگاه مراقبتی'}
          </h1>

          {homeLoading && !homeData && <HomeShimmer />}

          {homeError && (
            <div className="rounded-[20px] bg-[var(--status-err-bg)] p-6 text-center space-y-3 text-[var(--status-err-ink)]">
              <p className="text-sm font-semibold">{homeError}</p>
              <button
                type="button"
                onClick={loadHome}
                className="min-h-[44px] rounded-xl bg-[var(--card)] px-5 text-xs font-bold text-[var(--ink)] snapp-tile-shadow"
              >
                تلاش دوباره
              </button>
            </div>
          )}

          {homeData && (() => {
            const propStr = (b: CmsBlock, key: string, fallback = '') =>
              typeof b.props[key] === 'string' && b.props[key].trim() ? String(b.props[key]) : fallback;
            const propNum = (b: CmsBlock, key: string, fallback: number, min = 1, max = 12) =>
              typeof b.props[key] === 'number' && Number.isFinite(b.props[key])
                ? Math.max(min, Math.min(max, Math.round(b.props[key])))
                : fallback;

            const renderMapInner = (block: CmsBlock, paired: boolean) => (
              <div className={`flex flex-col space-y-3.5 ${paired ? 'lg:col-span-7' : ''}`}>
                <SnappSectionHeader
                  marker="blue"
                  title={block.title || 'نقشه مراکز اطراف شما'}
                  subtitle={propStr(block, 'subtitle', `شعاع جستجو: ${toPersianDigits(radiusKm)} کیلومتر`)}
                  trailing={
                    <button
                      type="button"
                      onClick={() => setView('search')}
                      className="inline-flex min-h-[36px] items-center gap-0.5 text-xs font-bold text-[var(--primary)] hover:underline whitespace-nowrap"
                    >
                      <span>نقشه کامل</span>
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                  }
                />
                <div className={`relative z-0 isolate flex-1 overflow-hidden ${tileRadius} snapp-card-shadow`}>
                  <TehranMap
                    center={userLoc}
                    radiusKm={radiusKm}
                    providers={searchResults}
                    selectedProviderId={selectedMapProviderId}
                    onSelectProvider={(p) => {
                      setSelectedMapProviderId(p.id);
                      setProfileSlug(p.slug);
                    }}
                    onChangeCenter={setUserLoc}
                    heightClass={`h-[250px] sm:h-[290px] ${paired ? 'lg:h-full lg:min-h-[270px]' : 'lg:h-[340px]'} ${tileRadius}`}
                  />
                </div>
              </div>
            );

            const renderProviderCtaInner = (block: CmsBlock, paired: boolean) => (
              <div className={`flex flex-col space-y-3.5 ${paired ? 'lg:col-span-5' : ''}`}>
                <SnappSectionHeader marker="teal" title={block.title || 'مدیریت هوشمند سالن و کلینیک با آراسته'} />
                <div className="flex-1">
                  <SnappSplitPromoCard
                    bannerClass="snapp-banner-teal"
                    headline={propStr(block, 'headline', 'با آراسته‌پرو، مدیریت سالن را حرفه‌ای کن!')}
                    subline={propStr(block, 'subline', 'تقویم آنلاین شمسی، پرونده مشتریان و پیش‌فاکتور کشویی یکپارچه')}
                    imageUrl="/src/assets/images/splash_salon_suite_1797323465706.jpg"
                    imageAlt="پنل مدیریت هوشمند سالن و کلینیک آراسته‌پرو"
                    icon={<ProBadge3D className="h-11 w-11 text-xs rounded-xl" />}
                    iconBgClass="bg-transparent"
                    footerText="۶ ماه اشتراک رایگان برای عضویت متخصصان و کلینیک‌ها"
                    ctaLabel={propStr(block, 'ctaLabel', 'ثبت‌نام کنید')}
                    onAction={enterProviderWorkspace}
                  />
                </div>
              </div>
            );

            const isBlockEnabled = (b: CmsBlock) => {
              if (b.type === 'StoriesBlock') return studioFeatures.enableStories && homeData.campaigns.length > 0;
              if (b.type === 'ProductsRailBlock') return studioFeatures.enableShop && homeData.products.length > 0;
              if (b.type === 'OfferCarouselBlock') return studioFeatures.enableMobileVisit || studioFeatures.enableShop;
              if (b.type === 'ClubRewardsBlock') return studioFeatures.enableClub;
              if (b.type === 'MapNearbyBlock') return studioFeatures.enableMapPreview;
              if (b.type === 'ProviderCtaBlock') return studioFeatures.enableProviderRegistration;
              return true;
            };

            const ordered = visibleBlocks.filter(isBlockEnabled);
            const hasHero = ordered.some((b) => b.type === 'HeroBlock');
            const renderedNodes: ReactNode[] = [];

            if (!hasHero && user && activeBooking) {
              renderedNodes.push(
                <BookingStateCard
                  key="active-booking-top"
                  user={user}
                  activeBooking={activeBooking}
                  selectedNeighborhood={selectedNeighborhood}
                  onSelectNeighborhood={handleSelectNeighborhood}
                  onOpenBookings={() => openAccount('bookings')}
                  onQuickExplore={(mode) => {
                    setSearchMode(mode);
                    setView('search');
                  }}
                />
              );
            }

            for (let i = 0; i < ordered.length; i += 1) {
              const block = ordered[i];
              const next = ordered[i + 1];

              if (
                next &&
                ((block.type === 'MapNearbyBlock' && next.type === 'ProviderCtaBlock') ||
                  (block.type === 'ProviderCtaBlock' && next.type === 'MapNearbyBlock'))
              ) {
                const mapBlock = block.type === 'MapNearbyBlock' ? block : next;
                const ctaBlock = block.type === 'ProviderCtaBlock' ? block : next;
                renderedNodes.push(
                  <section key={`${block.id}-${next.id}`} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                    {renderMapInner(mapBlock, true)}
                    {renderProviderCtaInner(ctaBlock, true)}
                  </section>
                );
                i += 1;
                continue;
              }

              if (isCustomBlock(block.type)) {
                renderedNodes.push(
                  <StudioBlockRenderer
                    key={block.id}
                    block={block}
                    onAction={handleStudioAction}
                    onOpenProvider={(id) => {
                      setProfileInitialStaffId(null);
                      setProfileSlug(id);
                    }}
                    dynamicContext={baseDynamicCtx}
                    viewer={studioViewer}
                    pageKey="home"
                    studioTemplates={studio?.templates}
                  />
                );
                continue;
              }

              switch (block.type) {
                case 'HeroBlock': {
                  const secondaryCount =
                    (studioFeatures.enableShop ? 1 : 0) + (studioFeatures.enableMobileVisit ? 1 : 0) + 2;
                  const secondaryGridCols =
                    secondaryCount === 2 ? 'grid-cols-2' : secondaryCount === 3 ? 'grid-cols-3' : 'grid-cols-4';
                  renderedNodes.push(
                    <div key={block.id} className="space-y-7 sm:space-y-9">
                      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
                        <div className="lg:col-span-6 flex flex-col justify-between space-y-3.5">
                          {/* Quiet Neighborhood Selector + Audience Switch */}
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setView('search')}
                              className="inline-flex min-h-[36px] min-w-0 items-center gap-1.5 text-xs font-bold text-[var(--ink)] hover:text-[var(--primary)] transition-colors"
                            >
                              <MapPin className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                              <span className="truncate">{selectedNeighborhood.label}</span>
                              <ChevronLeft className="h-3.5 w-3.5 shrink-0 text-[var(--mut)]" />
                            </button>

                            <div className="flex items-center gap-0.5 rounded-xl bg-[var(--tray)] p-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={user?.gender === 'male'}
                                onClick={() => handleSwitchAudience('female')}
                                className={`rounded-[10px] px-3 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                                  effectiveGender === 'female'
                                    ? 'bg-[var(--card)] text-[var(--primary)] snapp-tile-shadow'
                                    : 'text-[var(--mut)] disabled:opacity-40'
                                }`}
                              >
                                بانوان
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSwitchAudience('male')}
                                className={`rounded-[10px] px-3 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                                  effectiveGender === 'male'
                                    ? 'bg-[var(--card)] text-[var(--blue)] snapp-tile-shadow'
                                    : 'text-[var(--mut)]'
                                }`}
                              >
                                آقایان
                              </button>
                            </div>
                          </div>

                          {/* Clean Rounded Search Bar with Bi-Color Placeholder */}
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              setView('search');
                            }}
                            className="relative"
                          >
                            <input
                              type="search"
                              value={searchQuery}
                              onFocus={() => setSearchFocused(true)}
                              onBlur={() => setSearchFocused(false)}
                              onChange={(e) => setSearchQuery(e.target.value)}
                              aria-label={`جستجو در سرویس‌های ${brandName}`}
                              placeholder={searchFocused ? 'نام خدمت، کلینیک یا محله را بنویسید...' : ''}
                              className={`h-12 w-full ${controlRadius} bg-[var(--tray)] ps-4 pe-12 text-sm text-[var(--ink)] placeholder:text-[var(--mut)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/35`}
                            />
                            {!searchQuery && !searchFocused && (
                              <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-y-0 start-4 flex items-center gap-1 text-sm text-[var(--mut)]"
                              >
                                <span>جستجو در</span>
                                <span className="font-bold text-[var(--primary)]">سرویس‌های {brandName}</span>
                              </div>
                            )}
                            <button
                              type="submit"
                              aria-label="اجرای جستجو"
                              className="absolute end-1.5 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-xl text-[var(--mut)] hover:text-[var(--primary)] transition-colors"
                            >
                              <Search className="h-[19px] w-[19px]" />
                            </button>
                          </form>

                          {/* Slim Top Promo Strip (Toggleable via Studio Features) */}
                          {studioFeatures.enablePromoBanner && homeData.cms.promoBannerText && (
                            <button
                              type="button"
                              onClick={enterProviderWorkspace}
                              className={`snapp-strip-emerald flex min-h-[56px] w-full items-center justify-between gap-3 ${controlRadius} px-4 py-2.5 text-start text-white transition-transform duration-150 active:scale-[0.99]`}
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold text-[#A7F3D0]">آراسته‌پرو برای مراکز زیبایی</div>
                                <div className="truncate text-xs sm:text-[13px] font-extrabold">
                                  {homeData.cms.promoBannerText}
                                </div>
                              </div>
                              <span className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[11px] font-extrabold text-[#123A28] whitespace-nowrap">
                                بیشتر بدانید
                              </span>
                            </button>
                          )}

                          {/* Soft Tray: 3 Elevated Primary 3D Service Tiles */}
                          <div className={`${trayRadius} bg-[var(--tray)] p-3 pb-3.5`}>
                            <div className={`grid gap-3 ${studioFeatures.enableClub ? 'grid-cols-3' : 'grid-cols-2'}`}>
                              <Interactive3DTile
                                onClick={() => {
                                  setSearchMode('nearby');
                                  setSelectedCategoryId(undefined);
                                  setView('search');
                                }}
                                className="flex flex-col items-center gap-2"
                              >
                                <div className={`snapp-tile-sheen snapp-tile-shadow flex h-[88px] sm:h-[98px] w-full items-center justify-center ${tileRadius} bg-[var(--card)]`}>
                                  <Tactile3DSprite
                                    name="booking"
                                    className="h-[62px] w-[62px] sm:h-[70px] sm:w-[70px]"
                                    shadowClass="w-10 h-2"
                                  />
                                </div>
                                <span className="text-xs font-extrabold text-[var(--ink)] whitespace-nowrap transition-colors group-hover:text-[var(--primary)]">
                                  رزرو نوبت
                                </span>
                              </Interactive3DTile>

                              <Interactive3DTile
                                onClick={() => {
                                  setSearchMode('nearby');
                                  setSelectedCategoryId(firstBeautyCategoryId);
                                  setView('search');
                                }}
                                className="flex flex-col items-center gap-2"
                              >
                                <div className={`snapp-tile-sheen snapp-tile-shadow flex h-[88px] sm:h-[98px] w-full items-center justify-center ${tileRadius} bg-[var(--card)]`}>
                                  <Tactile3DSprite
                                    name="beauty"
                                    className="h-[62px] w-[62px] sm:h-[70px] sm:w-[70px]"
                                    shadowClass="w-11 h-2"
                                  />
                                </div>
                                <span className="text-xs font-extrabold text-[var(--ink)] whitespace-nowrap transition-colors group-hover:text-[var(--primary)]">
                                  پوست و زیبایی
                                </span>
                              </Interactive3DTile>

                              {studioFeatures.enableClub && (
                                <Interactive3DTile
                                  onClick={() => openAccount('points')}
                                  className="flex flex-col items-center gap-2"
                                >
                                  <div className={`snapp-tile-sheen snapp-tile-shadow flex h-[88px] sm:h-[98px] w-full items-center justify-center ${tileRadius} bg-[var(--card)]`}>
                                    <Tactile3DSprite
                                      name="club"
                                      className="h-[62px] w-[62px] sm:h-[70px] sm:w-[70px]"
                                      shadowClass="w-10 h-2"
                                    />
                                  </div>
                                  <span className="text-xs font-extrabold text-[var(--ink)] whitespace-nowrap transition-colors group-hover:text-[var(--primary)]">
                                    آراسته‌کلاب
                                  </span>
                                </Interactive3DTile>
                              )}
                            </div>
                          </div>

                          {/* Flat Secondary 3D Service Tiles */}
                          <div className={`grid ${secondaryGridCols} gap-2.5 sm:gap-3`}>
                            {studioFeatures.enableShop && (
                              <Interactive3DTile
                                onClick={() => setView('shop')}
                                className="flex flex-col items-center gap-1.5"
                              >
                                <div className={`snapp-tile-sheen flex h-[72px] sm:h-[78px] w-full items-center justify-center ${tileRadius} bg-[var(--tray)] transition-colors group-hover:bg-[var(--surface)]`}>
                                  <Tactile3DSprite
                                    name="shop"
                                    className="h-[50px] w-[50px] sm:h-[56px] sm:w-[56px]"
                                    shadowClass="w-8 h-1.5"
                                  />
                                </div>
                                <span className="text-[11px] sm:text-xs font-bold text-[var(--ink)] whitespace-nowrap">
                                  فروشگاه
                                </span>
                              </Interactive3DTile>
                            )}

                            {studioFeatures.enableMobileVisit && (
                              <Interactive3DTile
                                onClick={() => {
                                  setSearchMode('at_customer');
                                  setView('search');
                                }}
                                className="flex flex-col items-center gap-1.5"
                              >
                                <div className={`snapp-tile-sheen flex h-[72px] sm:h-[78px] w-full items-center justify-center ${tileRadius} bg-[var(--tray)] transition-colors group-hover:bg-[var(--surface)]`}>
                                  <Tactile3DSprite
                                    name="mobile"
                                    className="h-[50px] w-[50px] sm:h-[56px] sm:w-[56px]"
                                    shadowClass="w-9 h-1.5"
                                  />
                                </div>
                                <span className="text-[11px] sm:text-xs font-bold text-[var(--ink)] whitespace-nowrap">
                                  اعزام سیار
                                </span>
                              </Interactive3DTile>
                            )}

                            <Interactive3DTile
                              onClick={() => openAccount('bookings')}
                              className="flex flex-col items-center gap-1.5"
                            >
                              <div className={`snapp-tile-sheen relative flex h-[72px] sm:h-[78px] w-full items-center justify-center ${tileRadius} bg-[var(--tray)] transition-colors group-hover:bg-[var(--surface)]`}>
                                <Tactile3DSprite
                                  name="orders"
                                  className="h-[50px] w-[50px] sm:h-[56px] sm:w-[56px]"
                                  shadowClass="w-8 h-1.5"
                                />
                                {activeBookingsCount > 0 && (
                                  <span className="absolute top-1.5 end-1.5 z-20 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[10px] font-extrabold text-white shadow-sm tabular-nums">
                                    {toPersianDigits(activeBookingsCount)}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] sm:text-xs font-bold text-[var(--ink)] whitespace-nowrap">
                                نوبت‌های من
                              </span>
                            </Interactive3DTile>

                            <Interactive3DTile
                              onClick={() => setServicesSheetOpen(true)}
                              className="flex flex-col items-center gap-1.5"
                            >
                              <div className={`snapp-tile-sheen flex h-[72px] sm:h-[78px] w-full items-center justify-center ${tileRadius} bg-[var(--tray)] transition-colors group-hover:bg-[var(--surface)]`}>
                                <span
                                  dir="ltr"
                                  className="text-sm sm:text-base font-extrabold text-[var(--ink)] tabular-nums transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-115 group-hover:text-[var(--primary)]"
                                >
                                  + {toPersianDigits(moreServicesCount)}
                                </span>
                              </div>
                              <span className="text-[11px] sm:text-xs font-bold text-[var(--ink)] whitespace-nowrap">
                                بیشتر
                              </span>
                            </Interactive3DTile>
                          </div>

                          {/* No-Code Custom Quick Tiles Created in Studio */}
                          {customQuickTiles.length > 0 && (
                            <div className="flex gap-2.5 overflow-x-auto no-scrollbar pt-0.5">
                              {customQuickTiles.map((tile) => (
                                <button
                                  key={tile.id}
                                  type="button"
                                  onClick={() => {
                                    triggerTapHaptic(6);
                                    handleStudioAction(tile.action);
                                  }}
                                  className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 ${controlRadius} border border-[var(--line)]/80 bg-[var(--card)] px-3 py-1.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] transition-colors whitespace-nowrap`}
                                >
                                  <span
                                    className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                                      CUSTOM_TILE_TONE_CLASSES[tile.tone] ?? CUSTOM_TILE_TONE_CLASSES.emerald
                                    }`}
                                  >
                                    <StudioDynamicIcon name={tile.icon} className="h-4 w-4" />
                                  </span>
                                  <span>{tile.title}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Main Interactive Banner Carousel */}
                        <div className="lg:col-span-6">
                          <SnappBannerCarousel slides={carouselSlides} />
                        </div>
                      </section>

                      {/* Active Booking Card (Rendered only when user actually has an upcoming booking) */}
                      {user && activeBooking && (
                        <BookingStateCard
                          user={user}
                          activeBooking={activeBooking}
                          selectedNeighborhood={selectedNeighborhood}
                          onSelectNeighborhood={handleSelectNeighborhood}
                          onOpenBookings={() => openAccount('bookings')}
                          onQuickExplore={(mode) => {
                            setSearchMode(mode);
                            setView('search');
                          }}
                        />
                      )}
                    </div>
                  );
                  break;
                }

                case 'StoriesBlock': {
                  renderedNodes.push(
                    <section key={block.id} className="space-y-3">
                      <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                        {homeData.campaigns.map((camp) => (
                          <button
                            key={camp.id}
                            type="button"
                            onClick={() => {
                              triggerTapHaptic(6);
                              setActiveStory(camp);
                            }}
                            className="group flex w-[76px] shrink-0 flex-col items-center gap-1.5 text-center"
                          >
                            <div className="h-[64px] w-[64px] rounded-full p-[2.5px] ring-2 ring-[var(--primary)] bg-[var(--card)] transition-transform group-hover:scale-105">
                              <img
                                src={camp.imageUrl || '/src/assets/images/hero_beauty_clinic_1797239264627.jpg'}
                                alt={camp.title}
                                referrerPolicy="no-referrer"
                                className="h-full w-full rounded-full object-cover"
                              />
                            </div>
                            <span className="w-full truncate text-[11px] font-semibold text-[var(--ink)]">
                              {camp.advertiserName}
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  );
                  break;
                }

                case 'CategoryGridBlock': {
                  renderedNodes.push(
                    <section key={block.id} className="space-y-4">
                      <SnappSectionHeader
                        marker="magenta"
                        title={block.title || `طراوت و زیبایی با سرویس‌های ${brandName}`}
                        subtitle={propStr(block, 'subtitle') || undefined}
                        trailing={
                          <button
                            type="button"
                            onClick={() => setServicesSheetOpen(true)}
                            className="inline-flex min-h-[36px] items-center gap-0.5 text-xs font-bold text-[var(--primary)] hover:underline whitespace-nowrap"
                          >
                            <span>مشاهده همه</span>
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                        }
                      />
                      <div className="flex gap-4 overflow-x-auto no-scrollbar py-1 -mx-4 px-4 sm:mx-0 sm:px-0 lg:grid lg:grid-flow-col lg:auto-cols-fr lg:gap-4">
                        {homeData.categories.map((cat, idx) => (
                          <Interactive3DTile
                            key={cat.id}
                            onClick={() => {
                              setSelectedCategoryId(cat.id);
                              setSearchMode('nearby');
                              setView('search');
                            }}
                            className="flex w-[78px] shrink-0 lg:w-auto flex-col items-center gap-2 text-center"
                          >
                            <div
                              className={`flex h-[70px] w-[70px] sm:h-[76px] sm:w-[76px] items-center justify-center rounded-full transition-shadow duration-200 group-hover:shadow-md ${getCategoryPastelDiscClass(idx)}`}
                            >
                              <CategoryIcon3D
                                icon={cat.icon}
                                slug={cat.slug}
                                className="h-11 w-11 sm:h-12 sm:w-12"
                              />
                            </div>
                            <span className="text-[11px] sm:text-xs font-semibold text-[var(--ink)] leading-snug line-clamp-2 transition-colors group-hover:text-[var(--primary)]">
                              {cat.name}
                            </span>
                          </Interactive3DTile>
                        ))}
                      </div>
                    </section>
                  );
                  break;
                }

                case 'FeaturedProvidersBlock': {
                  const limit = propNum(block, 'maxItems', 6);
                  const shown = homeData.featuredProviders.slice(0, limit);
                  renderedNodes.push(
                    <section key={block.id} className="space-y-4">
                      <SnappSectionHeader
                        marker="green"
                        title={block.title || 'برترین مراکز نزدیک شما'}
                        subtitle={propStr(
                          block,
                          'subtitle',
                          `پیشنهادشده در محدوده ${selectedNeighborhood.label} بر اساس امتیاز مراجعه‌کنندگان`
                        )}
                        trailing={
                          <div className="flex items-center gap-2.5">
                            <SnappCountdown endsAt={activeCampaignEndsAt} />
                            <button
                              type="button"
                              onClick={() => setView('search')}
                              className="inline-flex min-h-[36px] items-center gap-0.5 text-xs font-bold text-[var(--primary)] hover:underline whitespace-nowrap"
                            >
                              <span>همه مراکز</span>
                              <ChevronLeft className="h-4 w-4" />
                            </button>
                          </div>
                        }
                      />
                      <div
                        className={`flex gap-3.5 overflow-x-auto no-scrollbar py-1 -mx-4 px-4 sm:mx-0 sm:px-0 lg:grid lg:gap-5 ${
                          shown.length === 4 || shown.length <= 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3'
                        }`}
                      >
                        {shown.map((prov) => (
                          <SnappProviderDealCard
                            key={prov.id}
                            provider={prov}
                            onOpen={(p) => setProfileSlug(p.slug)}
                            className="w-[84%] sm:w-[330px] shrink-0 lg:w-auto lg:shrink"
                          />
                        ))}
                      </div>
                    </section>
                  );
                  break;
                }

                case 'OfferCarouselBlock': {
                  const bothEnabled = studioFeatures.enableMobileVisit && studioFeatures.enableShop;
                  renderedNodes.push(
                    <section
                      key={block.id}
                      className={`grid grid-cols-1 ${bothEnabled ? 'lg:grid-cols-2' : ''} gap-6 items-stretch`}
                    >
                      {studioFeatures.enableMobileVisit && (
                        <div className="flex flex-col space-y-3.5">
                          <SnappSectionHeader marker="green" title="اعزام متخصص به محل شما" />
                          <div className="flex-1">
                            <SnappSplitPromoCard
                              bannerClass="snapp-banner-green"
                              headline="زیبایی و مراقبت، بدون خروج از منزل"
                              subline="متخصصان احراز هویت‌شده با رعایت کامل بهداشت در نشانی دلخواه شما"
                              imageUrl="/src/assets/images/splash_smart_booking_1797323465355.jpg"
                              imageAlt="خدمات سیار زیبایی و مراقبت در منزل"
                              icon={<Tactile3DSprite name="mobile" className="h-9 w-9" shadowClass="w-6 h-1" />}
                              iconBgClass="bg-[#FFF2E8] dark:bg-[#3A2418]"
                              footerText="رزرو سریع متخصص سیار با محاسبه شفاف هزینه ایاب‌وذهاب"
                              ctaLabel="درخواست دهید"
                              onAction={() => {
                                setSearchMode('at_customer');
                                setView('search');
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {studioFeatures.enableShop && (
                        <div className="flex flex-col space-y-3.5">
                          <SnappSectionHeader marker="blue" title="فروشگاه مراقبت پوست و مو" />
                          <div className="flex-1">
                            <SnappSplitPromoCard
                              bannerClass="snapp-banner-blue"
                              headline="خرید مطمئن محصولات تخصصی"
                              subline="سرم‌ها، پکیج‌های روتین پوستی و ابزارهای کلینیکی از فروشندگان معتبر"
                              imageUrl="/src/assets/images/product_skincare_set_1797239265529.jpg"
                              imageAlt={`مجموعه محصولات مراقبت پوست ${brandName}`}
                              icon={<Tactile3DSprite name="shop" className="h-9 w-9" shadowClass="w-6 h-1" />}
                              iconBgClass="bg-[#F3EEFE] dark:bg-[#2A2044]"
                              footerText="استعلام مستقیم قیمت و موجودی از فروشگاه‌های تاییدشده"
                              ctaLabel="خرید کنید"
                              onAction={() => setView('shop')}
                            />
                          </div>
                        </div>
                      )}
                    </section>
                  );
                  break;
                }

                case 'ProductsRailBlock': {
                  const limit = propNum(block, 'maxItems', 6);
                  const shown = homeData.products.slice(0, limit);
                  renderedNodes.push(
                    <section key={block.id} className="space-y-5">
                      <SnappSectionHeader
                        marker="magenta"
                        title={block.title || 'تنوع انتخاب و خرید با سرویس فروشگاه'}
                        subtitle={propStr(block, 'subtitle', 'محصولات منتخب مراقبت پوست و زیبایی')}
                        trailing={
                          <button
                            type="button"
                            onClick={() => setView('shop')}
                            className="inline-flex min-h-[36px] items-center gap-0.5 text-xs font-bold text-[var(--primary)] hover:underline whitespace-nowrap"
                          >
                            <span>ورود به فروشگاه</span>
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                        }
                      />
                      <div
                        className={`flex gap-3.5 overflow-x-auto no-scrollbar py-1 -mx-4 px-4 sm:mx-0 sm:px-0 lg:grid lg:gap-5 ${
                          shown.length <= 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3'
                        }`}
                      >
                        {shown.map((pr) => (
                          <SnappProductDealCard
                            key={pr.id}
                            product={pr}
                            onOpen={() => setView('shop')}
                            className="w-[84%] sm:w-[330px] shrink-0 lg:w-auto lg:shrink"
                          />
                        ))}
                      </div>

                      {shopCategoryCircles.length >= 2 && (
                        <div className="flex gap-4 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                          {shopCategoryCircles.map((item, idx) => (
                            <Interactive3DTile
                              key={item.name}
                              onClick={() => setView('shop')}
                              className="flex w-[80px] shrink-0 flex-col items-center gap-2 text-center"
                            >
                              <div
                                className={`h-[70px] w-[70px] overflow-hidden rounded-full p-2 transition-shadow duration-200 group-hover:shadow-md ${getCategoryPastelDiscClass(idx + 1)}`}
                              >
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full rounded-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                              </div>
                              <span className="text-[11px] font-semibold text-[var(--ink)] leading-snug line-clamp-2">
                                {item.name}
                              </span>
                            </Interactive3DTile>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                  break;
                }

                case 'ClubRewardsBlock': {
                  renderedNodes.push(
                    <section key={block.id} className="space-y-4">
                      <SnappSectionHeader
                        marker="amber"
                        title={block.title || 'به دلخواه خود تخفیف بگیرید'}
                        subtitle={propStr(block, 'subtitle', 'انتخاب از بین کدهای تخفیف نقدی آراسته‌کلاب')}
                        trailing={
                          <button
                            type="button"
                            onClick={() => openAccount('points')}
                            className="inline-flex min-h-[36px] items-center gap-0.5 text-xs font-bold text-[var(--primary)] hover:underline whitespace-nowrap"
                          >
                            <span>آراسته‌کلاب</span>
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                        }
                      />
                      <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-1 -mx-4 px-4 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-3 lg:gap-5">
                        {ARASTEH_CLUB_TIERS.map((tier) => (
                          <SnappClubRewardCard
                            key={tier.id}
                            tier={tier}
                            userLoggedIn={Boolean(user)}
                            userPoints={user?.pointsBalance ?? 0}
                            onOpen={() => openAccount('points')}
                            className="w-[82%] sm:w-[320px] shrink-0 lg:w-auto lg:shrink"
                          />
                        ))}
                      </div>
                    </section>
                  );
                  break;
                }

                case 'MapNearbyBlock': {
                  renderedNodes.push(<section key={block.id}>{renderMapInner(block, false)}</section>);
                  break;
                }

                case 'ProviderCtaBlock': {
                  renderedNodes.push(<section key={block.id}>{renderProviderCtaInner(block, false)}</section>);
                  break;
                }
              }
            }

            return (
              <>
                {renderedNodes}

                {/* Custom Global Footer or Default Scroll-to-Top Footer */}
                {studio?.systemTemplates?.footer?.enabled &&
                (studio.systemTemplates.footer.blocks || []).length > 0 ? (
                  <footer className="pt-4">
                    <StudioGlobalPartRenderer
                      blocks={studio.systemTemplates.footer.blocks}
                      studio={studio}
                      dynamicContext={baseDynamicCtx}
                      viewer={studioViewer}
                      pageKey="tpl:footer"
                      onAction={handleStudioAction}
                      onOpenProvider={(id) => {
                        setProfileInitialStaffId(null);
                        setProfileSlug(id);
                      }}
                    />
                  </footer>
                ) : (
                <footer className="flex flex-col items-center justify-center gap-2.5 pt-4 pb-2 text-center">
                  <motion.button
                    type="button"
                    whileHover={{ y: -2, scale: 1.03 }}
                    whileTap={{ scale: 0.94 }}
                    transition={{ type: 'spring', stiffness: 440, damping: 22 }}
                    onClick={() => {
                      triggerTapHaptic(8);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="snapp-fab-gradient inline-flex min-h-[44px] items-center gap-2 rounded-full px-7 py-2.5 text-xs font-extrabold text-white snapp-fab-shadow"
                  >
                    <ArrowUp className="h-4 w-4" />
                    <span>به بالا بروید</span>
                  </motion.button>
                  <div className="pt-1">
                    <StudioBrandLogo theme={{ ...(studio?.theme || {}), logoHeightPx: 28 }} isDark={isDark} compact />
                  </div>
                  <p className="pt-1 text-sm font-semibold text-[var(--mut)]">
                    {studio?.theme.footerText || 'اپلیکیشنی برای تمام نیازهای زیبایی و سلامت شما'}
                  </p>
                  {footerCustomPages.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 pt-1 text-xs font-semibold text-[var(--mut)]">
                      {footerCustomPages.map((pg) => (
                        <button
                          key={pg.id}
                          type="button"
                          onClick={() => openCustomPage(pg.slug)}
                          className="hover:text-[var(--primary)] transition-colors whitespace-nowrap"
                        >
                          {pg.title}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      triggerTapHaptic(6);
                      setShowSplash(true);
                    }}
                    className="text-xs font-bold text-[var(--primary)] hover:underline"
                  >
                    مشاهده مجدد معرفی ۳ صفحه‌ای {brandName}
                  </button>
                  <FooterCelebration3D />
                </footer>
                )}
              </>
            );
          })()}
        </main>
      )}

      {/* ==================== SEARCH & SPATIAL DISCOVERY (Snapp Map-First + Sheet UX) ==================== */}
      {view === 'search' && (
        <main className="mx-auto max-w-7xl px-0 sm:px-4 lg:px-8 sm:py-6">
          <StudioTemplateLayout
            blocks={studio?.systemTemplates?.search?.enabled ? studio.systemTemplates.search.blocks : undefined}
            defaultOrder={['SlotSearchExplorer']}
            studio={studio}
            dynamicContext={baseDynamicCtx}
            viewer={studioViewer}
            pageKey="tpl:search"
            onAction={handleStudioAction}
            onOpenProvider={(id) => {
              setProfileInitialStaffId(null);
              setProfileSlug(id);
            }}
            customBlockWrapperClass="my-4 px-4 sm:px-0"
            slots={{
              SlotSearchExplorer: () => (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 lg:gap-6 items-start">
            {/* Live Interactive Map First on Mobile, Split Right on Desktop */}
            <div className="order-1 lg:order-2 lg:col-span-6 lg:sticky lg:top-20 space-y-3">
              <div className="relative">
                <TehranMap
                  center={userLoc}
                  radiusKm={radiusKm}
                  providers={searchResults}
                  selectedProviderId={selectedMapProviderId}
                  onSelectProvider={(p) => {
                    setSelectedMapProviderId(p.id);
                    setProfileSlug(p.slug);
                  }}
                  onChangeCenter={setUserLoc}
                  heightClass="h-[340px] sm:h-[420px] lg:h-[600px] rounded-none sm:rounded-3xl"
                />
                <div className="absolute top-3 end-3 flex items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--card)]/95 px-3 py-2 text-xs shadow-md backdrop-blur-md">
                  <span className="font-semibold text-[var(--ink)] tabular-nums">
                    شعاع {toPersianDigits(radiusKm)} کیلومتر
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={50}
                    value={radiusKm}
                    onChange={(e) => setRadiusKm(Number(e.target.value))}
                    className="w-24 accent-[#00D170]"
                  />
                </div>
              </div>
            </div>

            {/* Snapp-style Bottom Sheet (Mobile) / Floating Panel (Desktop) */}
            <div className="order-2 lg:order-1 lg:col-span-6 relative z-10 -mt-5 sm:mt-0 rounded-t-[32px] sm:rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5 shadow-[var(--shadow-card)] lg:shadow-[var(--shadow-sm)] space-y-4">
              <div className="mx-auto h-1.5 w-10 rounded-full bg-[var(--line)] lg:hidden" />

              {/* Location-first discovery with an explicit device permission and manual fallback. */}
              <div className="space-y-3 rounded-2xl bg-[var(--bg-soft)] p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/12 text-[var(--primary)]">
                      <LocateFixed className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[var(--ink)]">مکان شما برای نمایش دقیق‌تر</div>
                      <div className="mt-0.5 text-[10px] leading-relaxed text-[var(--mut)]">
                        {locationSource === 'device'
                          ? 'مکان فعلی دستگاه شما روی نقشه فعال است.'
                          : 'اجازهٔ مکان بدهید یا محل را دستی انتخاب کنید؛ هیچ آدرس دقیقی عمومی نمی‌شود.'}
                      </div>
                    </div>
                  </div>
                  {locationStatus !== 'granted' || locationSource !== 'device' ? (
                    <button
                      type="button"
                      onClick={requestUserLocation}
                      disabled={locationStatus === 'requesting'}
                      className="shrink-0 rounded-xl bg-[var(--primary)] px-3 py-2 text-[10px] font-extrabold text-white disabled:opacity-60"
                    >
                      {locationStatus === 'requesting' ? 'در حال دریافت...' : 'روشن کردن مکان'}
                    </button>
                  ) : (
                    <span className="shrink-0 rounded-xl bg-[var(--status-ok-bg)] px-2.5 py-2 text-[10px] font-bold text-[var(--status-ok-ink)]">مکان فعال</span>
                  )}
                </div>

                <div className="relative">
                  <MapPin className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--mut)]" />
                  <input
                    type="search"
                    value={locationSearchQuery}
                    onChange={(e) => setLocationSearchQuery(e.target.value)}
                    placeholder="جست‌وجوی دستی محله یا محل..."
                    aria-label="جست‌وجوی دستی محل"
                    className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--card)] pe-3 ps-10 text-xs text-[var(--ink)] focus:border-[var(--primary)] focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {manualLocationMatches.map((nb) => {
                    const active = locationSource === 'manual' && nb.id === selectedNeighborhood.id;
                    return (
                      <button
                        key={nb.id}
                        type="button"
                        onClick={() => handleSelectNeighborhood(nb)}
                        className={`rounded-xl px-3 py-1.5 text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'bg-[var(--primary)] text-white'
                            : 'border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:border-[var(--primary)]'
                        }`}
                      >
                        {nb.label}
                      </button>
                    );
                  })}
                  {manualLocationMatches.length === 0 && <span className="text-[10px] text-[var(--mut)]">محل داخلی پیدا نشد؛ عبارت دیگری را امتحان کنید.</span>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="relative sm:col-span-7">
                  <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--mut)]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="جستجوی خدمت، مرکز یا محله..."
                    className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] pe-4 ps-10 text-xs text-[var(--ink)] focus:border-[var(--primary)] focus:outline-none"
                  />
                </div>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="h-11 sm:col-span-5 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 text-xs text-[var(--ink)] focus:border-[var(--primary)] focus:outline-none"
                >
                  <option value="relevance">مرتب‌سازی: پیشنهاد هوشمند</option>
                  <option value="distance">نزدیک‌ترین فاصله</option>
                  <option value="rating">بالاترین امتیاز</option>
                  <option value="price">کمترین تعرفه</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface)] p-1">
                <button
                  type="button"
                  onClick={() => setSearchMode('nearby')}
                  className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors ${
                    searchMode === 'nearby'
                      ? 'bg-[var(--card)] text-[var(--primary)] shadow-sm'
                      : 'text-[var(--mut)]'
                  }`}
                >
                  مراکز نزدیک من
                </button>
                <button
                  type="button"
                  onClick={() => setSearchMode('at_customer')}
                  className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors ${
                    searchMode === 'at_customer'
                      ? 'bg-[var(--card)] text-[var(--primary)] shadow-sm'
                      : 'text-[var(--mut)]'
                  }`}
                >
                  اعزام به محل شما
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId(undefined)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      !selectedCategoryId
                        ? 'bg-[var(--primary)] text-white'
                        : 'border border-[var(--line)] text-[var(--ink)] hover:border-[var(--primary)]'
                    }`}
                  >
                    همه دسته‌ها
                  </button>
                  {homeData?.categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        selectedCategoryId === cat.id
                          ? 'bg-[var(--primary)] text-white'
                          : 'border border-[var(--line)] text-[var(--ink)] hover:border-[var(--primary)]'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    disabled={user?.gender === 'male'}
                    onClick={() => handleSwitchAudience('female')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      effectiveGender === 'female'
                        ? 'bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]'
                        : 'text-[var(--mut)] disabled:opacity-40'
                    }`}
                  >
                    بانوان
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchAudience('male')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      effectiveGender === 'male'
                        ? 'bg-[var(--men-bg)] text-[var(--men-ink)]'
                        : 'text-[var(--mut)]'
                    }`}
                  >
                    آقایان
                  </button>
                </div>
              </div>

              {searchLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <ProviderCardShimmer />
                  <ProviderCardShimmer />
                </div>
              ) : searchResults.length === 0 ? (
                <div className="rounded-[22px] border border-[var(--line)] bg-[var(--bg-soft)] p-8 text-center space-y-2">
                  <div className="text-sm font-bold text-[var(--ink)]">موردی با فیلترهای انتخابی یافت نشد</div>
                  <p className="text-xs text-[var(--mut)]">
                    شعاع جستجو را افزایش دهید یا فیلتر دسته‌بندی را به «همه دسته‌ها» تغییر دهید.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {searchResults.map((p) => (
                    <ProviderCard
                      key={p.id}
                      provider={p}
                      isFavorite={favorites.includes(p.id)}
                      onToggleFavorite={handleToggleFavorite}
                      onOpenProfile={(item) => setProfileSlug(item.slug)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
              ),
            }}
          />
        </main>
      )}

      {/* ==================== MARKETPLACE ==================== */}
      {view === 'shop' &&
        (studioFeatures.enableShop ? (
          <MarketplaceView
            products={homeData?.products || []}
            studio={studio}
            dynamicContext={baseDynamicCtx}
            viewer={studioViewer}
            onStudioAction={handleStudioAction}
            onOpenProvider={(id) => {
              setProfileInitialStaffId(null);
              setProfileSlug(id);
            }}
            onRequireAuth={() => setAuthModalOpen(true)}
          />
        ) : (
          <main className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
            <h2 className="text-lg font-extrabold text-[var(--ink)]">بخش فروشگاه موقتاً غیرفعال است</h2>
            <p className="text-xs sm:text-sm text-[var(--mut)]">
              این قابلیت از طریق استودیو مدیریت غیرفعال شده و به‌زودی دوباره در دسترس قرار می‌گیرد.
            </p>
            <button
              type="button"
              onClick={() => enterCustomerWorkspace('home')}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[var(--primary)] px-6 text-xs font-bold text-white"
            >
              بازگشت به صفحه اصلی
            </button>
          </main>
        ))}

      {/* ==================== ACCOUNT / BOOKINGS ==================== */}
      {view === 'account' && (
        <CustomerBookingsView
          user={user}
          favorites={favorites}
          allProviders={homeData?.featuredProviders || []}
          isDark={isDark}
          initialTab={accountTab}
          onTabChange={setAccountTab}
          onToggleTheme={() => setIsDark((d) => !d)}
          onOpenProvider={(p) => setProfileSlug(p.slug)}
          onOpenProviderById={(providerId) => setProfileSlug(providerId)}
          onQuickRebook={async (providerId, serviceId, staffId) => {
            try {
              const cached =
                homeData?.featuredProviders.find((p) => p.id === providerId) ||
                searchResults.find((p) => p.id === providerId);
              const provider =
                cached ||
                (await apiFetch<{ provider: PublicProviderCard }>(`/providers/${encodeURIComponent(providerId)}`)).provider;
              if (!provider || !provider.services?.length) {
                setProfileSlug(providerId);
                return;
              }
              const service = (serviceId && provider.services.find((s) => s.id === serviceId)) || provider.services[0];
              setBookingCtx({ provider, service, staffId });
            } catch {
              setProfileSlug(providerId);
            }
          }}
          onRequireAuth={() => setAuthModalOpen(true)}
          onLogout={handleLogout}
          onUserUpdated={setUser}
          studio={studio}
          dynamicContext={baseDynamicCtx}
          viewer={studioViewer}
          onStudioAction={handleStudioAction}
        />
      )}

      {/* ==================== CUSTOM CMS PAGE (/?page=<slug>) ==================== */}
      {view === 'page' && (
        <main className="mx-auto max-w-5xl px-4 lg:px-8 py-6 sm:py-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => enterCustomerWorkspace('home')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] transition-colors"
            >
              <ArrowRight className="h-4 w-4" />
              <span>بازگشت به صفحه اصلی</span>
            </button>
            {canEditStudio && (
              <button
                type="button"
                onClick={() => openStudioForTarget(activeCustomPage?.id || 'home')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#4338CA] px-3.5 text-xs font-bold text-white hover:bg-[#3730A3] transition-colors"
              >
                <span>ویرایش در استودیو</span>
              </button>
            )}
          </div>

          {loadingCustomPage ? (
            <div className="space-y-4">
              <div className="h-40 rounded-2xl bg-[var(--tray)] animate-pulse" />
              <div className="h-28 rounded-2xl bg-[var(--tray)] animate-pulse" />
            </div>
          ) : !activeCustomPage ? (
            <div className="rounded-3xl border border-[var(--line)] bg-[var(--card)] p-10 text-center space-y-3">
              <h1 className="text-lg font-extrabold text-[var(--ink)]">صفحه مورد نظر یافت نشد</h1>
              <p className="text-xs sm:text-sm text-[var(--mut)]">
                ممکن است این صفحه هنوز منتشر نشده باشد یا نشانی آن تغییر کرده باشد.
              </p>
              <button
                type="button"
                onClick={() => enterCustomerWorkspace('home')}
                className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[var(--primary)] px-6 text-xs font-bold text-white"
              >
                رفتن به خانه
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {!activeCustomPage.published && (
                <div className="rounded-xl border border-[#F5B400]/40 bg-[#FEF3D1] dark:bg-[#3A2D12] px-4 py-2.5 text-xs font-bold text-[#78350F] dark:text-[#FDE68A]">
                  این صفحه در حالت پیش‌نویس است و فعلاً فقط برای مدیران نمایش داده می‌شود.
                </div>
              )}
              <header className="space-y-1.5 border-b border-[var(--line)] pb-4">
                <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--ink)]">{activeCustomPage.title}</h1>
                {activeCustomPage.description && (
                  <p className="text-xs sm:text-sm text-[var(--mut)] leading-relaxed">
                    {activeCustomPage.description}
                  </p>
                )}
              </header>
              {activeCustomPage.blocks.filter((b) => b.visible).length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--bg-soft)] p-8 text-center text-xs text-[var(--mut)]">
                  هنوز بلوکی برای این صفحه اضافه نشده است. از بخش «صفحه‌ساز بصری» در استودیو مدیر محتوای آن را بسازید.
                </div>
              ) : (
                <div className="space-y-6">
                  {[...activeCustomPage.blocks]
                    .filter((b) => b.visible)
                    .sort((a, b) => a.order - b.order)
                    .map((block) => (
                      <StudioBlockRenderer
                        key={block.id}
                        block={block}
                        onAction={handleStudioAction}
                        onOpenProvider={(id) => {
                          setProfileInitialStaffId(null);
                          setProfileSlug(id);
                        }}
                        dynamicContext={baseDynamicCtx}
                        viewer={studioViewer}
                        pageKey={activeCustomPage.id}
                        studioTemplates={studio?.templates}
                      />
                    ))}
                </div>
              )}
            </div>
          )}
        </main>
      )}

      {/* ==================== PROVIDER & SELLER GATEWAY (Guest / Customer) ==================== */}
      {view === 'provider' && (
        <ProviderPortalView
          user={user}
          categories={homeData?.categories || []}
          onRequireAuth={() => openAuthModal('provider')}
          onOpenProviderAuth={() => openAuthModal('provider')}
          onSwitchToCustomer={() => enterCustomerWorkspace('home')}
          studio={studio}
          dynamicContext={baseDynamicCtx}
          viewer={studioViewer}
          onStudioAction={handleStudioAction}
        />
      )}

      {/* ==================== ADMIN DASHBOARD (Fallback) ==================== */}
      {view === 'admin' && (
        <AdminDashboardView
          user={user}
          isDark={isDark}
          initialSection={adminInitialSection}
          initialBuilderTarget={adminInitialTarget}
          onToggleTheme={() => setIsDark((d) => !d)}
          onSwitchToCustomer={() => enterCustomerWorkspace('home')}
          onSwitchToProvider={enterProviderWorkspace}
          onOpenCustomPage={openCustomPage}
          onPreviewTarget={handlePreviewFromStudio}
          onLogout={handleLogout}
          onRequireAuth={() => openAuthModal('customer')}
          onCmsPublished={loadHome}
        />
      )}

      {/* ==================== EDGE-TO-EDGE MOBILE BOTTOM NAV (Gliding Pill + Glossy Center FAB) ==================== */}
      <div className="fixed bottom-0 inset-x-0 z-30 md:hidden bg-[var(--card)]/96 backdrop-blur-md border-t border-[var(--line)]/70 snapp-bottom-shadow pb-safe overflow-visible">
        <nav
          aria-label="ناوبری موبایل"
          className="mx-auto grid max-w-lg grid-cols-5 items-end h-[62px] px-1 overflow-visible"
        >
          {/* 1. خانه */}
          {(() => {
            const active = !drawerOpen && !servicesSheetOpen && view === 'home';
            return (
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  triggerTapHaptic(8);
                  setDrawerOpen(false);
                  setServicesSheetOpen(false);
                  setView('home');
                }}
                className="flex h-full min-w-[44px] flex-col items-center justify-end gap-1 pb-2"
              >
                <span className="relative flex h-8 w-14 items-center justify-center">
                  {active && (
                    <motion.span
                      layoutId="mobileNavActivePill"
                      transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[var(--pill-active)]"
                    />
                  )}
                  <Home
                    className={`relative z-10 h-[20px] w-[20px] transition-colors ${
                      active ? 'text-[var(--ink)]' : 'text-[var(--mut)]'
                    }`}
                    strokeWidth={active ? 2.2 : 1.8}
                    fill={active ? 'currentColor' : 'none'}
                  />
                </span>
                <span
                  className={`text-[10px] leading-none whitespace-nowrap ${
                    active ? 'font-extrabold text-[var(--ink)]' : 'font-medium text-[var(--mut)]'
                  }`}
                >
                  خانه
                </span>
              </motion.button>
            );
          })()}

          {/* 2. تخفیف‌ها */}
          {(() => {
            const active = !drawerOpen && !servicesSheetOpen && view === 'account' && accountTab === 'points';
            return (
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  triggerTapHaptic(8);
                  setDrawerOpen(false);
                  setServicesSheetOpen(false);
                  openAccount('points');
                }}
                className="flex h-full min-w-[44px] flex-col items-center justify-end gap-1 pb-2"
              >
                <span className="relative flex h-8 w-14 items-center justify-center">
                  {active && (
                    <motion.span
                      layoutId="mobileNavActivePill"
                      transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[var(--pill-active)]"
                    />
                  )}
                  <Tag
                    className={`relative z-10 h-[19px] w-[19px] -rotate-90 transition-colors ${
                      active ? 'text-[var(--ink)]' : 'text-[var(--mut)]'
                    }`}
                    strokeWidth={active ? 2.2 : 1.8}
                  />
                  {offersBadgeCount > 0 && (
                    <motion.span
                      initial={{ scale: 0.6 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                      className="absolute -top-0.5 end-2 z-20 flex h-[17px] min-w-[17px] items-center justify-center rounded-full rounded-es-[3px] bg-gradient-to-br from-[#E52B2B] to-[#A91414] px-1 text-[9px] font-extrabold text-white ring-[1.5px] ring-[var(--card)] shadow-sm tabular-nums"
                    >
                      {toPersianDigits(offersBadgeCount)}
                    </motion.span>
                  )}
                </span>
                <span
                  className={`text-[10px] leading-none whitespace-nowrap ${
                    active ? 'font-extrabold text-[var(--ink)]' : 'font-medium text-[var(--mut)]'
                  }`}
                >
                  تخفیف‌ها
                </span>
              </motion.button>
            );
          })()}

          {/* 3. سرویس‌ها (Center Protruding Glossy Green Circle) */}
          <button
            type="button"
            aria-expanded={servicesSheetOpen}
            aria-label="باز کردن فهرست همه سرویس‌ها"
            onClick={() => {
              triggerTapHaptic(10);
              setDrawerOpen(false);
              setServicesSheetOpen((prev) => !prev);
            }}
            className="group relative flex h-full min-w-[44px] flex-col items-center justify-end pb-2 overflow-visible"
          >
            <motion.span
              whileTap={{ scale: 0.88 }}
              animate={{ rotate: servicesSheetOpen ? 90 : 0 }}
              transition={{ type: 'spring', stiffness: 460, damping: 24 }}
              className="snapp-fab-gradient snapp-fab-shadow absolute -top-6 flex h-[54px] w-[54px] items-center justify-center rounded-full text-white ring-[3px] ring-[var(--card)]"
            >
              {servicesSheetOpen ? (
                <X className="h-6 w-6" strokeWidth={2.4} />
              ) : (
                <LayoutGrid className="h-6 w-6" strokeWidth={2.2} />
              )}
            </motion.span>
            <span
              className={`text-[10px] leading-none whitespace-nowrap transition-colors ${
                servicesSheetOpen ? 'font-extrabold text-[var(--primary)]' : 'font-semibold text-[var(--mut)]'
              }`}
            >
              سرویس‌ها
            </span>
          </button>

          {/* 4. آراسته‌پرو */}
          {(() => {
            const active = !drawerOpen && !servicesSheetOpen && view === 'provider';
            return (
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  triggerTapHaptic(8);
                  enterProviderWorkspace();
                }}
                className="flex h-full min-w-[44px] flex-col items-center justify-end gap-1 pb-2"
              >
                <span className="relative flex h-8 w-14 items-center justify-center">
                  {active && (
                    <motion.span
                      layoutId="mobileNavActivePill"
                      transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[var(--pill-active)]"
                    />
                  )}
                  <span
                    className={`relative z-10 inline-flex items-center justify-center transition-colors ${
                      active ? 'text-[var(--ink)]' : 'text-[var(--mut)]'
                    }`}
                  >
                    <ProNavTagIcon active={active} />
                  </span>
                </span>
                <span
                  className={`text-[10px] leading-none whitespace-nowrap ${
                    active ? 'font-extrabold text-[var(--ink)]' : 'font-medium text-[var(--mut)]'
                  }`}
                >
                  آراسته‌پرو
                </span>
              </motion.button>
            );
          })()}

          {/* 5. آراسته من */}
          {(() => {
            const active =
              drawerOpen ||
              (!servicesSheetOpen && ((view === 'account' && accountTab !== 'points') || view === 'admin'));
            return (
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                aria-expanded={drawerOpen}
                onClick={() => {
                  triggerTapHaptic(8);
                  setServicesSheetOpen(false);
                  setDrawerOpen(true);
                }}
                className="flex h-full min-w-[44px] flex-col items-center justify-end gap-1 pb-2"
              >
                <span className="relative flex h-8 w-14 items-center justify-center">
                  {active && (
                    <motion.span
                      layoutId="mobileNavActivePill"
                      transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[var(--pill-active)]"
                    />
                  )}
                  <UserIcon
                    className={`relative z-10 h-[20px] w-[20px] transition-colors ${
                      active ? 'text-[var(--ink)]' : 'text-[var(--mut)]'
                    }`}
                    strokeWidth={active ? 2.2 : 1.8}
                  />
                </span>
                <span
                  className={`text-[10px] leading-none whitespace-nowrap ${
                    active ? 'font-extrabold text-[var(--ink)]' : 'font-medium text-[var(--mut)]'
                  }`}
                >
                  آراسته من
                </span>
              </motion.button>
            );
          })()}
        </nav>
      </div>

      {/* ==================== ALL SERVICES BOTTOM SHEET ==================== */}
      <AllServicesSheet
        isOpen={servicesSheetOpen}
        categories={homeData?.categories || []}
        isAdmin={isStudioStaff}
        onClose={() => setServicesSheetOpen(false)}
        onSelectCategory={(catId) => {
          setSelectedCategoryId(catId);
          setSearchMode('nearby');
          setView('search');
        }}
        onNavigateSearch={(mode) => {
          setSearchMode(mode);
          setView('search');
        }}
        onNavigateShop={() => setView('shop')}
        onNavigateAccount={(tab) => openAccount(tab)}
        onNavigateProvider={enterProviderWorkspace}
        onNavigateAdmin={enterAdminWorkspace}
      />

      {/* ==================== SIDE DRAWER ==================== */}
      <SideDrawer
        isOpen={drawerOpen}
        user={user}
        isDark={isDark}
        isPartner={isPartnerUser || isStudioStaff}
        activeBookingsCount={activeBookingsCount}
        favoritesCount={favorites.length}
        onClose={() => setDrawerOpen(false)}
        onRequireAuth={() => openAuthModal('customer')}
        onToggleTheme={() => setIsDark((d) => !d)}
        onNavigateAccountTab={(tab) => openAccount(tab || 'bookings')}
        onNavigateSearch={() => setView('search')}
        onNavigateShop={() => setView('shop')}
        onNavigateProvider={enterProviderWorkspace}
        onNavigateAdmin={enterAdminWorkspace}
        onReplaySplash={() => setShowSplash(true)}
      />

      {/* ==================== STORY VIEWER MODAL ==================== */}
      {activeStory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="relative w-full max-w-sm overflow-hidden rounded-3xl bg-[#1B1220] text-white shadow-2xl">
            <div className="absolute top-3 inset-x-4 z-10 flex items-center justify-between">
              <span className="text-xs font-semibold">{activeStory.advertiserName}</span>
              <button
                type="button"
                onClick={() => setActiveStory(null)}
                aria-label="بستن استوری"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={activeStory.imageUrl || '/src/assets/images/hero_beauty_clinic_1797239264627.jpg'}
              alt={activeStory.title}
              referrerPolicy="no-referrer"
              className="h-[460px] w-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-6 space-y-3">
              <div className="text-[11px] text-white/75">{activeStory.badge || 'تبلیغ'}</div>
              <h3 className="text-lg font-bold">{activeStory.title}</h3>
              <p className="text-xs text-white/85">{activeStory.subtitle}</p>
              <button
                type="button"
                onClick={() => {
                  const target = activeStory;
                  setActiveStory(null);
                  handleOpenCampaign(target);
                }}
                className="w-full rounded-xl brand-gradient py-3 text-xs font-semibold text-white"
              >
                مشاهده پروفایل و رزرو
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Footer Part on Non-Home Storefront Views */}
      {view !== 'home' &&
        view !== 'admin' &&
        studio?.systemTemplates?.footer?.enabled &&
        (studio.systemTemplates.footer.blocks || []).length > 0 && (
          <footer className="mx-auto max-w-7xl px-4 lg:px-8 pt-6 pb-4">
            <StudioGlobalPartRenderer
              blocks={studio.systemTemplates.footer.blocks}
              studio={studio}
              dynamicContext={baseDynamicCtx}
              viewer={studioViewer}
              pageKey="tpl:footer"
              onAction={handleStudioAction}
              onOpenProvider={(id) => {
                setProfileInitialStaffId(null);
                setProfileSlug(id);
              }}
            />
          </footer>
        )}

      {/* Elementor Pro Popup Host */}
      {view !== 'admin' && (
        <StudioPopupHost
          studio={studio}
          currentPage={
            (profileSlug
              ? profileInitialStaffId
                ? 'specialist_profile'
                : 'provider_profile'
              : view === 'account'
              ? 'customer_account'
              : view === 'provider'
              ? 'provider_portal'
              : view === 'page'
              ? 'custom_page'
              : view) as StudioPopupTargetPage | 'other'
          }
          viewer={studioViewer}
          dynamicContext={baseDynamicCtx}
          forcedPopupId={forcedPopupId}
          onClearForced={() => setForcedPopupId(null)}
          onAction={handleStudioAction}
          onOpenProvider={(id) => {
            setProfileInitialStaffId(null);
            setProfileSlug(id);
          }}
        />
      )}

      {/* ==================== PROVIDER PROFILE MODAL ==================== */}
      {profileSlug && (
        <ProviderProfileModal
          slugOrId={profileSlug}
          initialStaffId={profileInitialStaffId}
          studio={studio}
          viewer={studioViewer}
          onStudioAction={handleStudioAction}
          onEditInStudio={canEditStudio ? openStudioForTarget : undefined}
          isFavorite={favorites.some((id) => id === profileSlug || homeData?.featuredProviders.find((p) => p.slug === profileSlug)?.id === id)}
          onToggleFavorite={handleToggleFavorite}
          onClose={() => {
            setProfileSlug(null);
            setProfileInitialStaffId(null);
          }}
          onStartBooking={(provider, service, staffId) => {
            setBookingCtx({ provider, service, staffId });
          }}
          onRequireAuth={() => setAuthModalOpen(true)}
        />
      )}

      {/* ==================== BOOKING SHEET ==================== */}
      {bookingCtx && (
        <BookingSheet
          provider={bookingCtx.provider}
          initialService={bookingCtx.service}
          initialStaffId={bookingCtx.staffId}
          categories={homeData?.categories || []}
          userLocation={userLoc}
          user={user}
          onClose={() => setBookingCtx(null)}
          onSuccess={() => {
            loadHome();
            loadSearch();
            if (user) {
              apiFetch<{ items: Booking[] }>('/bookings?role=customer')
                .then((res) => {
                  const upcoming = res.items.filter((b) => b.status === 'pending' || b.status === 'confirmed');
                  setActiveBookingsCount(upcoming.length);
                  setActiveBooking(upcoming[0] || null);
                })
                .catch(() => {});
            }
          }}
          onRequireAuth={() => setAuthModalOpen(true)}
        />
      )}

    </div>
    )}

      {/* ==================== OTP AUTH MODAL (Shared Across Workspaces) ==================== */}
      <AuthModal
        isOpen={authModalOpen}
        initialPortal={authInitialPortal}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(loggedInUser, intendedPortal) => {
          setUser(loggedInUser);
          setAudienceViewPref(loggedInUser.gender);
          setAudienceView(loggedInUser.gender);
          setDrawerOpen(false);
          setServicesSheetOpen(false);
          if (loggedInUser.roles.some((r) => (STUDIO_STAFF_ROLES as readonly string[]).includes(r))) {
            setWorkspace('admin');
            setView('admin');
          } else if (
            loggedInUser.roles.includes('provider_owner') ||
            loggedInUser.roles.includes('provider_staff')
          ) {
            const staffOnlyLogin =
              loggedInUser.roles.includes('provider_staff') &&
              !loggedInUser.roles.includes('provider_owner') &&
              !loggedInUser.roles.includes('seller');
            setProviderSection(staffOnlyLogin ? 'staff_overview' : 'overview');
            setWorkspace('provider');
            setView('provider');
          } else if (loggedInUser.roles.includes('seller')) {
            setProviderSection('seller');
            setWorkspace('provider');
            setView('provider');
          } else {
            setWorkspace('customer');
            setView(intendedPortal === 'provider' ? 'provider' : 'home');
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* ==================== 3-PAGE SPLASH ONBOARDING ==================== */}
      <AnimatePresence>
        {showSplash && (
          <SplashOnboarding
            isDark={isDark}
            onToggleTheme={() => setIsDark((d) => !d)}
            onComplete={(targetView) => {
              try {
                window.localStorage.setItem('arasteh_splash_seen', '1');
              } catch {
                // ignore storage restriction
              }
              setShowSplash(false);
              if (targetView === 'provider') {
                enterProviderWorkspace();
              }
            }}
          />
        )}
      </AnimatePresence>

      <LiveNotificationCenter
        user={user}
        onOpenNotifications={() => openAccount('notifications')}
      />

      {zipDownloadError && (
        <div
          role="alert"
          className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:start-4 sm:max-w-md z-[90] flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-800 shadow-lg dark:border-red-900/60 dark:bg-red-950/90 dark:text-red-200"
        >
          <span>{zipDownloadError}</span>
          <button
            type="button"
            onClick={() => setZipDownloadError(null)}
            className="shrink-0 rounded-md px-2 py-1 text-[11px] hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer"
          >
            بستن
          </button>
        </div>
      )}
    </MotionConfig>
  );
}
