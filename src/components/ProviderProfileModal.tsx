import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Gift,
  Heart,
  Images,
  MapPin,
  Paintbrush,
  Phone,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { isSafeMediaUrl } from '../lib/studioHelpers';
import type { StudioDynamicContext, StudioViewerContext } from '../lib/studioProCatalog';
import {
  AUDIENCE_LABEL,
  formatToman,
  getJalaaliDateFull,
  RISK_TIER_LABEL,
  toPersianDigits,
  WEEKDAYS_FA,
} from '../shared/fa';
import { formatJalaliShortDay, getPersianWeekdayIndex, getTehranNowParts } from '../shared/jalali';
import type {
  DeliveryMode,
  PortfolioItem,
  ProviderService,
  PublicProviderCard,
  PublicStaffMember,
  Review,
  ServiceArea,
  SocialPost,
  StudioPublicConfig,
  TreatmentPackage,
  WorkingHour,
} from '../shared/types';
import { BeforeAfterSlider } from './BeforeAfterSlider';
import { StampCardVisual } from './LoyaltyVisualCards';
import {
  getSpecialistShortName,
  MediaLightbox,
  RatingBreakdownBars,
  ResilientPhoto,
  SpecialistAvatar,
  SpecialistProfileView,
  StarRow,
  toSafeExternalHref,
  type LightboxItem,
} from './SpecialistProfileView';
import { StudioGlobalPartRenderer, StudioTemplateLayout } from './StudioTemplateLayout';
import { TehranMap } from './TehranMap';

interface ProviderProfileModalProps {
  slugOrId: string;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onClose: () => void;
  onStartBooking: (
    provider: PublicProviderCard,
    preselectedService?: ProviderService,
    preselectedStaffId?: string
  ) => void;
  onRequireAuth: () => void;
  initialStaffId?: string | null;
  studio?: StudioPublicConfig;
  viewer?: StudioViewerContext;
  onStudioAction?: (action: string) => void;
  onEditInStudio?: (target: string) => void;
}

interface UpcomingPromo {
  date: string;
  title: string;
  discountPct: number;
  note?: string;
}

interface ProviderDetailResponse {
  provider: PublicProviderCard;
  staff?: PublicStaffMember[];
  workingHours: WorkingHour[];
  serviceArea?: ServiceArea;
  socialPosts: SocialPost[];
  contactVisibility: 'hidden' | 'verified' | 'all';
  portfolio: PortfolioItem[];
  stories?: PortfolioItem[];
  reviews: Review[];
  packages: TreatmentPackage[];
  ratingBreakdown?: Record<1 | 2 | 3 | 4 | 5, number>;
  upcomingPromos?: UpcomingPromo[];
  todayClosedOverride?: boolean;
  engagement?: PublicProviderCard['engagement'];
}

type ProfileTab = 'overview' | 'services' | 'staff' | 'portfolio' | 'reviews' | 'location';

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h)) return 0;
  return h * 60 + (Number.isNaN(m) ? 0 : m);
}

function getOpenStatusToday(
  workingHours: WorkingHour[],
  todayClosedOverride?: boolean
): { isOpen: boolean; label: string; sublabel: string; todayWeekday: number } {
  const { ymd, hour, minute } = getTehranNowParts();
  const todayWeekday = getPersianWeekdayIndex(ymd);

  if (!workingHours || workingHours.length === 0) {
    return { isOpen: false, label: 'ساعات کاری ثبت نشده', sublabel: '', todayWeekday };
  }

  const findNextOpen = (): WorkingHour | undefined => {
    for (let offset = 1; offset <= 7; offset += 1) {
      const wd = (todayWeekday + offset) % 7;
      const wh = workingHours.find((w) => w.weekday === wd);
      if (wh && !wh.isOff) return wh;
    }
    return undefined;
  };

  if (todayClosedOverride) {
    const next = findNextOpen();
    return {
      isOpen: false,
      label: 'امروز تعطیل است',
      sublabel: next
        ? `بازگشایی ${WEEKDAYS_FA[next.weekday]} ساعت ${toPersianDigits(next.startTime)}`
        : 'طبق تقویم روزانه مرکز',
      todayWeekday,
    };
  }

  const todayWh = workingHours.find((w) => w.weekday === todayWeekday);
  if (!todayWh || todayWh.isOff) {
    const next = findNextOpen();
    return {
      isOpen: false,
      label: 'امروز تعطیل است',
      sublabel: next ? `بازگشایی ${WEEKDAYS_FA[next.weekday]} ساعت ${toPersianDigits(next.startTime)}` : '',
      todayWeekday,
    };
  }

  const nowMin = hour * 60 + minute;
  const startMin = parseTimeToMinutes(todayWh.startTime);
  const endMin = parseTimeToMinutes(todayWh.endTime);

  if (nowMin >= startMin && nowMin < endMin) {
    return {
      isOpen: true,
      label: 'اکنون باز است',
      sublabel: `امروز تا ساعت ${toPersianDigits(todayWh.endTime)}`,
      todayWeekday,
    };
  }

  if (nowMin < startMin) {
    return {
      isOpen: false,
      label: 'فعلاً بسته است',
      sublabel: `بازگشایی امروز ساعت ${toPersianDigits(todayWh.startTime)}`,
      todayWeekday,
    };
  }

  const next = findNextOpen();
  return {
    isOpen: false,
    label: 'ساعت کاری امروز به پایان رسید',
    sublabel: next ? `بازگشایی ${WEEKDAYS_FA[next.weekday]} ساعت ${toPersianDigits(next.startTime)}` : '',
    todayWeekday,
  };
}

function getDeliveryLabel(mode: DeliveryMode): string {
  if (mode === 'at_customer') return 'در محل شما';
  if (mode === 'both') return 'در مرکز یا محل شما';
  return 'در محل مرکز';
}

function getProviderTypeKicker(provider: PublicProviderCard): string {
  const verified = provider.verificationStatus === 'approved';
  if (provider.type === 'clinic') return verified ? 'کلینیک تخصصی تأییدشده' : 'کلینیک تخصصی';
  if (provider.type === 'salon') return verified ? 'سالن زیبایی تأییدشده' : 'سالن زیبایی';
  return verified ? 'متخصص مستقل تأییدشده' : 'متخصص مستقل';
}

function getExternalLinkLabel(kind: 'whatsapp' | 'bale' | 'instagram' | 'website'): string {
  if (kind === 'whatsapp') return 'واتس‌اپ';
  if (kind === 'bale') return 'پیام‌رسان بله';
  if (kind === 'instagram') return 'اینستاگرام';
  return 'وب‌سایت';
}

export function ProviderProfileModal({
  slugOrId,
  isFavorite,
  onToggleFavorite,
  onClose,
  onStartBooking,
  onRequireAuth,
  initialStaffId,
  studio,
  viewer,
  onStudioAction,
  onEditInStudio,
}: ProviderProfileModalProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [data, setData] = useState<ProviderDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<ProfileTab>('overview');
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ items: LightboxItem[]; index: number } | null>(null);
  const [mobileHeroIndex, setMobileHeroIndex] = useState(0);
  const [storyViewerIndex, setStoryViewerIndex] = useState<number | null>(null);
  const [storyProgress, setStoryProgress] = useState(0);
  const [copied, setCopied] = useState(false);

  // Contact reveal
  const [revealedPhone, setRevealedPhone] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactLoading, setContactLoading] = useState(false);

  // Tab filters
  const [serviceQuery, setServiceQuery] = useState('');
  const [deliveryFilter, setDeliveryFilter] = useState<'all' | 'in_place' | 'at_customer'>('all');
  const [staffServiceFilter, setStaffServiceFilter] = useState<string>('all');
  const [staffSort, setStaffSort] = useState<'rating' | 'experience' | 'portfolio'>('rating');
  const [portfolioCategory, setPortfolioCategory] = useState<string>('all');
  const [portfolioStaffFilter, setPortfolioStaffFilter] = useState<string>('all');
  const [reviewStarFilter, setReviewStarFilter] = useState<number | null>(null);
  const [reviewStaffFilter, setReviewStaffFilter] = useState<string>('all');
  const [reviewSort, setReviewSort] = useState<'newest' | 'highest'>('newest');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setData(null);
    setTab('overview');
    setSelectedStaffId(null);
    setLightbox(null);
    setStoryViewerIndex(null);
    setStoryProgress(0);
    setRevealedPhone(null);
    setContactError(null);
    setMobileHeroIndex(0);
    setServiceQuery('');
    setDeliveryFilter('all');
    setStaffServiceFilter('all');
    setPortfolioCategory('all');
    setPortfolioStaffFilter('all');
    setReviewStarFilter(null);
    setReviewStaffFilter('all');
    scrollRef.current?.scrollTo({ top: 0 });

    apiFetch<ProviderDetailResponse>(`/providers/${encodeURIComponent(slugOrId)}`)
      .then((res) => {
        if (!active) return;
        setData(res);
        if (initialStaffId) {
          if (initialStaffId === '__first__' && res.staff?.[0]) {
            setSelectedStaffId(res.staff[0].id);
          } else if (res.staff?.some((s) => s.id === initialStaffId)) {
            setSelectedStaffId(initialStaffId);
          }
        }
        const tplBlocks = studio?.systemTemplates?.provider_profile?.enabled
          ? studio.systemTemplates.provider_profile.blocks
          : [];
        const tabsBlk = tplBlocks.find((b) => b.type === 'SlotProviderTabs');
        const defTab = typeof tabsBlk?.props.defaultTab === 'string' ? tabsBlk.props.defaultTab : '';
        if (['overview', 'services', 'staff', 'portfolio', 'reviews', 'info'].includes(defTab)) {
          setTab(defTab as ProfileTab);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'خطا در بارگذاری پروفایل مرکز');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slugOrId, initialStaffId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [selectedStaffId]);

  // Unified ESC: lightbox and story viewer handle their own ESC first; then exit specialist; then close modal
  useEffect(() => {
    if (lightbox || storyViewerIndex !== null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (selectedStaffId) {
        setSelectedStaffId(null);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox, storyViewerIndex, selectedStaffId, onClose]);

  useEffect(() => {
    if (storyViewerIndex === null || !data?.stories?.[storyViewerIndex]) return;
    setStoryProgress(0);
    const startedAt = Date.now();
    const tick = window.setInterval(() => {
      setStoryProgress(Math.min(100, ((Date.now() - startedAt) / 5000) * 100));
    }, 50);
    const advance = window.setTimeout(() => {
      void apiFetch(`/providers/${encodeURIComponent(data.provider.id)}/engagement`, { method: 'POST', body: JSON.stringify({ event: 'watch', watchSeconds: 5 }) });
      setStoryViewerIndex((current) => {
        if (current === null) return null;
        return current + 1 < (data.stories || []).length ? current + 1 : null;
      });
    }, 5000);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(advance);
    };
  }, [storyViewerIndex, data]);

  useEffect(() => {
    if (storyViewerIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        setStoryViewerIndex((current) => (current === null ? null : current + 1 < (data?.stories || []).length ? current + 1 : null));
      } else if (event.key === 'ArrowRight') {
        setStoryViewerIndex((current) => (current === null ? null : current > 0 ? current - 1 : null));
      } else if (event.key === 'Escape') {
        setStoryViewerIndex(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [storyViewerIndex, data]);

  const staffList: PublicStaffMember[] = useMemo(
    () => data?.staff || data?.provider.staff || [],
    [data]
  );

  const selectedStaff = useMemo(
    () => (selectedStaffId ? staffList.find((s) => s.id === selectedStaffId) || null : null),
    [selectedStaffId, staffList]
  );

  const openSpecialist = useCallback((staffId: string) => {
    setSelectedStaffId(staffId);
  }, []);

  const openStory = useCallback((index: number) => {
    setStoryViewerIndex(index);
    setStoryProgress(0);
  }, []);

  const openLightbox = useCallback((items: LightboxItem[], startIndex: number) => {
    if (items.length === 0) return;
    setLightbox({ items, index: startIndex });
  }, []);

  const handleBookByIds = useCallback(
    (serviceId?: string, staffId?: string) => {
      if (!data) return;
      const matched = serviceId
        ? data.provider.services.find((s) => s.id === serviceId)
        : staffId
        ? (() => {
            const st = staffList.find((m) => m.id === staffId);
            if (!st?.serviceIds?.length) return data.provider.services[0];
            return data.provider.services.find((s) => st.serviceIds!.includes(s.id)) || data.provider.services[0];
          })()
        : data.provider.services[0];
      onStartBooking(data.provider, matched || data.provider.services[0], staffId);
    },
    [data, staffList, onStartBooking]
  );

  const getFirstServiceForStaff = useCallback(
    (member: PublicStaffMember): ProviderService | undefined => {
      if (!data) return undefined;
      if (!member.serviceIds || member.serviceIds.length === 0) return data.provider.services[0];
      return data.provider.services.find((s) => member.serviceIds!.includes(s.id)) || data.provider.services[0];
    },
    [data]
  );

  const handleRevealContact = async () => {
    if (!data) return;
    setContactError(null);
    setContactLoading(true);
    try {
      const res = await apiFetch<{ phone: string; remainingQuota: number }>(
        `/providers/${data.provider.id}/contact`,
        { method: 'POST' }
      );
      setRevealedPhone(res.phone);
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      if (e.code === 'LOGIN_REQUIRED') {
        onRequireAuth();
      } else {
        setContactError(e.message || 'امکان نمایش شماره وجود ندارد');
      }
    } finally {
      setContactLoading(false);
    }
  };

  const handleShare = async () => {
    if (!data) return;
    const url = new URL(window.location.href);
    url.searchParams.set('provider', data.provider.slug);
    try {
      if (navigator.share) await navigator.share({ title: data.provider.displayName, text: `مشاهدهٔ ${data.provider.displayName} در آراسته`, url: url.toString() });
      else await navigator.clipboard?.writeText(url.toString());
      void apiFetch(`/providers/${encodeURIComponent(data.provider.id)}/engagement`, { method: 'POST', body: JSON.stringify({ event: 'share' }) });
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  // Hero gallery items (deduplicated)
  const heroGallery: LightboxItem[] = useMemo(() => {
    if (!data) return [];
    const seen = new Set<string>();
    const items: LightboxItem[] = [];
    const pfByUrl = new Map<string, PortfolioItem>();
    for (const pf of data.portfolio) {
      if (pf.imageUrl && !pfByUrl.has(pf.imageUrl)) pfByUrl.set(pf.imageUrl, pf);
    }

    const pushUrl = (url: string | undefined, fallbackTitle: string) => {
      if (!url || seen.has(url) || !isSafeMediaUrl(url)) return;
      seen.add(url);
      const pf = pfByUrl.get(url);
      if (pf) {
        items.push({
          id: `hero-${pf.id}`,
          imageUrl: pf.imageUrl,
          title: pf.title,
          caption: pf.caption,
          categoryLabel: pf.categoryLabel,
          staffId: pf.staffId,
          staffName: pf.staffName,
          serviceId: pf.serviceId,
        });
      } else {
        items.push({
          id: `hero-${items.length}`,
          imageUrl: url,
          title: fallbackTitle,
          categoryLabel: 'فضای مرکز',
        });
      }
    };

    pushUrl(data.provider.coverUrl, `فضای پذیرش ${data.provider.displayName}`);
    (data.provider.galleryUrls || []).forEach((u, i) =>
      pushUrl(u, i === 0 ? `نمای اصلی ${data.provider.displayName}` : `فضا و تجهیزات ${data.provider.displayName}`)
    );
    for (const pf of data.portfolio) {
      if (items.length >= 12) break;
      if (pf.beforeImageUrl && pf.afterImageUrl) continue;
      pushUrl(pf.imageUrl, pf.title);
    }
    return items;
  }, [data]);

  const portfolioToLightbox = useCallback(
    (list: PortfolioItem[]): LightboxItem[] =>
      list.map((pf) => ({
        id: pf.id,
        imageUrl: pf.imageUrl,
        beforeImageUrl: pf.beforeImageUrl,
        afterImageUrl: pf.afterImageUrl,
        title: pf.title,
        caption: pf.caption,
        categoryLabel: pf.categoryLabel,
        staffId: pf.staffId,
        staffName: pf.staffName,
        serviceId: pf.serviceId,
      })),
    []
  );

  // Portfolio index by staff
  const portfolioByStaff = useMemo(() => {
    const map = new Map<string, PortfolioItem[]>();
    if (!data) return map;
    for (const pf of data.portfolio) {
      if (!pf.staffId) continue;
      const arr = map.get(pf.staffId) || [];
      arr.push(pf);
      map.set(pf.staffId, arr);
    }
    return map;
  }, [data]);

  const reviewCountByStaff = useMemo(() => {
    const map = new Map<string, number>();
    if (!data) return map;
    for (const r of data.reviews) {
      if (!r.staffId) continue;
      map.set(r.staffId, (map.get(r.staffId) || 0) + 1);
    }
    return map;
  }, [data]);

  // Derived filters & metrics
  const openStatus = useMemo(
    () => (data ? getOpenStatusToday(data.workingHours, data.todayClosedOverride) : null),
    [data]
  );

  const minPrice = useMemo(() => {
    if (!data || data.provider.services.length === 0) return null;
    return Math.min(...data.provider.services.map((s) => s.priceMin));
  }, [data]);

  const hasMultipleDeliveryModes = useMemo(() => {
    if (!data) return false;
    const hasInPlace = data.provider.services.some((s) => s.deliveryMode === 'in_place' || s.deliveryMode === 'both');
    const hasAtCustomer = data.provider.services.some(
      (s) => s.deliveryMode === 'at_customer' || s.deliveryMode === 'both'
    );
    return hasInPlace && hasAtCustomer;
  }, [data]);

  const filteredServices = useMemo(() => {
    if (!data) return [];
    const q = serviceQuery.trim().toLowerCase();
    return data.provider.services.filter((srv) => {
      if (deliveryFilter === 'in_place' && srv.deliveryMode === 'at_customer') return false;
      if (deliveryFilter === 'at_customer' && srv.deliveryMode === 'in_place') return false;
      if (q && !srv.title.toLowerCase().includes(q) && !srv.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data, serviceQuery, deliveryFilter]);

  const staffFilterServices = useMemo(() => {
    if (!data || staffList.length <= 2) return [];
    return data.provider.services.filter((srv) =>
      staffList.some((st) => !st.serviceIds || st.serviceIds.length === 0 || st.serviceIds.includes(srv.id))
    );
  }, [data, staffList]);

  const sortedFilteredStaff = useMemo(() => {
    const filtered =
      staffServiceFilter === 'all'
        ? staffList
        : staffList.filter(
            (st) => !st.serviceIds || st.serviceIds.length === 0 || st.serviceIds.includes(staffServiceFilter)
          );
    return [...filtered].sort((a, b) => {
      if (staffSort === 'experience') return (b.yearsExperience || 0) - (a.yearsExperience || 0);
      if (staffSort === 'portfolio') {
        const pa = a.portfolioCount ?? portfolioByStaff.get(a.id)?.length ?? 0;
        const pb = b.portfolioCount ?? portfolioByStaff.get(b.id)?.length ?? 0;
        return pb - pa || b.ratingAvg - a.ratingAvg;
      }
      return b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount;
    });
  }, [staffList, staffServiceFilter, staffSort, portfolioByStaff]);

  const topRatedStaffId = useMemo(() => {
    if (staffList.length <= 1) return null;
    return [...staffList].sort((a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount)[0]?.id || null;
  }, [staffList]);

  const portfolioCategories = useMemo(() => {
    if (!data) return [];
    return Array.from(
      new Set(data.portfolio.map((p) => p.categoryLabel?.trim()).filter((v): v is string => Boolean(v)))
    );
  }, [data]);

  const portfolioStaffOptions = useMemo(() => {
    if (!data) return [];
    const ids = new Set(data.portfolio.map((p) => p.staffId).filter((v): v is string => Boolean(v)));
    return staffList.filter((s) => ids.has(s.id));
  }, [data, staffList]);

  const filteredPortfolio = useMemo(() => {
    if (!data) return [];
    return data.portfolio.filter((pf) => {
      if (portfolioCategory !== 'all' && pf.categoryLabel !== portfolioCategory) return false;
      if (portfolioStaffFilter !== 'all' && pf.staffId !== portfolioStaffFilter) return false;
      return true;
    });
  }, [data, portfolioCategory, portfolioStaffFilter]);

  const reviewStaffOptions = useMemo(() => {
    if (!data) return [];
    const ids = new Set(data.reviews.map((r) => r.staffId).filter((v): v is string => Boolean(v)));
    return staffList.filter((s) => ids.has(s.id));
  }, [data, staffList]);

  const filteredReviews = useMemo(() => {
    if (!data) return [];
    const list = data.reviews.filter((rev) => {
      if (reviewStarFilter !== null && Math.round(rev.rating) !== reviewStarFilter) return false;
      if (reviewStaffFilter !== 'all' && rev.staffId !== reviewStaffFilter) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (reviewSort === 'highest') return b.rating - a.rating || b.createdAt.localeCompare(a.createdAt);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [data, reviewStarFilter, reviewStaffFilter, reviewSort]);

  const safeLinks = useMemo(() => {
    if (!data) return [];
    return data.provider.links
      .filter((l) => l.isActive !== false)
      .map((l) => ({ ...l, safeHref: toSafeExternalHref(l.value) }))
      .filter((l): l is typeof l & { safeHref: string } => Boolean(l.safeHref));
  }, [data]);

  const safeSocialPosts = useMemo(() => {
    if (!data) return [];
    return data.socialPosts
      .map((sp) => ({ ...sp, safeHref: toSafeExternalHref(sp.url) }))
      .filter((sp): sp is typeof sp & { safeHref: string } => Boolean(sp.safeHref));
  }, [data]);

  const renderServiceRow = (srv: ProviderService) => {
    if (!data) return null;
    const eligible = staffList.filter(
      (st) => !st.serviceIds || st.serviceIds.length === 0 || st.serviceIds.includes(srv.id)
    );
    return (
      <div
        key={srv.id}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4 sm:py-5 px-4 sm:px-6"
      >
        <div className="space-y-1.5 min-w-0">
          <h3 className="text-sm sm:text-[15px] font-bold text-[var(--ink)]">{srv.title}</h3>
          {srv.description && (
            <p className="text-xs leading-6 text-[var(--mut)] line-clamp-2 max-w-2xl">{srv.description}</p>
          )}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--mut)] pt-0.5">
            <span>{AUDIENCE_LABEL[srv.audience]}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{toPersianDigits(srv.durationMin)} دقیقه</span>
            <span aria-hidden="true">·</span>
            <span>{getDeliveryLabel(srv.deliveryMode)}</span>
            {eligible.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-flex items-center">
                    {eligible.slice(0, 3).map((st, i) => (
                      <SpecialistAvatar
                        key={st.id}
                        name={st.name}
                        avatarUrl={st.avatarUrl}
                        className={`h-5 w-5 rounded-full ring-2 ring-[var(--card)] ${i > 0 ? '-ms-1.5' : ''}`}
                        textClassName="text-[8px]"
                      />
                    ))}
                  </span>
                  <span className="font-semibold text-[#14723B] dark:text-[#5BE08F] tabular-nums">
                    {toPersianDigits(eligible.length)} متخصص فعال
                  </span>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
          <div className="text-start sm:text-end">
            <div className="text-sm sm:text-base font-extrabold text-[var(--ink)] tabular-nums">
              {formatToman(srv.priceMin)}
            </div>
            {srv.priceMax > srv.priceMin && (
              <div className="text-[11px] text-[var(--mut)] tabular-nums">
                تا {formatToman(srv.priceMax)}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onStartBooking(data.provider, srv)}
            className="rounded-xl bg-[#167D42] hover:bg-[#126836] dark:bg-[#3BD279] dark:hover:bg-[#4FDE8A] px-4 py-2.5 text-xs font-bold text-white dark:text-[#081A10] transition-colors whitespace-nowrap shrink-0"
          >
            انتخاب و رزرو
          </button>
        </div>
      </div>
    );
  };

  const renderSpecialistCard = (st: PublicStaffMember) => {
    if (!data) return null;
    const pfItems = portfolioByStaff.get(st.id) || [];
    const pfCount = st.portfolioCount ?? pfItems.length;
    const revCount = st.publishedReviewCount ?? reviewCountByStaff.get(st.id) ?? 0;
    const firstService = getFirstServiceForStaff(st);
    const isTop = topRatedStaffId === st.id;

    return (
      <article
        key={st.id}
        className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5 transition-colors hover:border-[var(--gray04)]"
      >
        <div className="space-y-3.5">
          <button
            type="button"
            onClick={() => openSpecialist(st.id)}
            className="group flex w-full items-start gap-3.5 text-start"
          >
            <SpecialistAvatar
              name={st.name}
              avatarUrl={st.avatarUrl}
              className="h-16 w-16 rounded-2xl"
              textClassName="text-lg"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h3 className="text-sm sm:text-base font-bold text-[var(--ink)] group-hover:text-[#14723B] dark:group-hover:text-[#5BE08F] transition-colors">
                  {st.name}
                </h3>
                {isTop && (
                  <span className="text-[11px] font-semibold text-[#14723B] dark:text-[#5BE08F]">
                    بالاترین امتیاز
                  </span>
                )}
              </div>
              <div className="text-xs text-[var(--mut)]">{st.title}</div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums pt-0.5">
                <Star className="h-3.5 w-3.5 fill-[#E59D10] text-[#E59D10]" />
                <span className="font-bold text-[var(--ink)]">{toPersianDigits(st.ratingAvg.toFixed(1))}</span>
                <span className="text-[var(--mut)]">({toPersianDigits(st.ratingCount)} نظر)</span>
                {st.yearsExperience ? (
                  <>
                    <span aria-hidden="true" className="text-[var(--mut)]">
                      ·
                    </span>
                    <span className="text-[var(--mut)]">{toPersianDigits(st.yearsExperience)} سال سابقه</span>
                  </>
                ) : null}
              </div>
              <div className="text-[11px] text-[var(--mut)] tabular-nums">
                {toPersianDigits(pfCount)} نمونه‌کار · {toPersianDigits(revCount)} نظر متنی
              </div>
            </div>
          </button>

          {st.bio && <p className="text-xs leading-6 text-[var(--mut)] line-clamp-2">{st.bio}</p>}

          {pfItems.length > 0 && (
            <div className="grid grid-cols-3 gap-1.5">
              {pfItems.slice(0, 3).map((pf) => (
                <button
                  key={pf.id}
                  type="button"
                  onClick={() => openSpecialist(st.id)}
                  aria-label={`مشاهده نمونه‌کار ${pf.title}`}
                  className="aspect-[4/3] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]"
                >
                  <ResilientPhoto
                    src={pf.imageUrl}
                    alt={pf.title}
                    className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => openSpecialist(st.id)}
            className="flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] hover:bg-[var(--surface)] py-2.5 px-3 text-xs font-bold text-[var(--ink)] transition-colors whitespace-nowrap"
          >
            مشاهده پروفایل و نمونه‌کار
          </button>
          <button
            type="button"
            onClick={() => onStartBooking(data.provider, firstService, st.id)}
            className="rounded-xl bg-[#167D42] hover:bg-[#126836] dark:bg-[#3BD279] dark:hover:bg-[#4FDE8A] py-2.5 px-3.5 text-xs font-bold text-white dark:text-[#081A10] transition-colors whitespace-nowrap shrink-0"
          >
            رزرو
          </button>
        </div>
      </article>
    );
  };

  const renderPortfolioCard = (pf: PortfolioItem, indexInList: number, listForLightbox: PortfolioItem[]) => {
    if (pf.beforeImageUrl && pf.afterImageUrl) {
      return (
        <div key={pf.id} className="space-y-2">
          <BeforeAfterSlider beforeUrl={pf.beforeImageUrl} afterUrl={pf.afterImageUrl} title={pf.title} />
          <div className="space-y-1 px-0.5">
            {pf.caption && <p className="text-xs leading-relaxed text-[var(--mut)] line-clamp-2">{pf.caption}</p>}
            {pf.staffName && (
              <div className="text-xs text-[var(--mut)]">
                <span>اجرا توسط </span>
                {pf.staffId ? (
                  <button
                    type="button"
                    onClick={() => openSpecialist(pf.staffId!)}
                    className="font-semibold text-[#14723B] dark:text-[#5BE08F] hover:underline"
                  >
                    {pf.staffName}
                  </button>
                ) : (
                  <span className="font-semibold text-[var(--ink)]">{pf.staffName}</span>
                )}
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <figure key={pf.id} className="group space-y-2.5">
        <button
          type="button"
          onClick={() => openLightbox(portfolioToLightbox(listForLightbox), indexInList)}
          className="relative block aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)]"
        >
          {pf.mediaKind === 'video' ? (
            <video
              src={pf.imageUrl}
              muted
              playsInline
              preload="metadata"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <ResilientPhoto
              src={pf.imageUrl}
              alt={pf.title}
              fallbackLabel="نمونه‌کار"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          )}
          {pf.mediaKind === 'video' && (
            <span className="absolute bottom-2.5 start-2.5 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white tabular-nums">
              ویدیو · {toPersianDigits(pf.durationSec || 30)} ثانیه
            </span>
          )}
        </button>
        <figcaption className="space-y-1 px-0.5">
          <div className="text-sm font-bold text-[var(--ink)]">{pf.title}</div>
          {pf.caption && <p className="text-xs leading-6 text-[var(--mut)] line-clamp-2">{pf.caption}</p>}
          {(pf.staffName || pf.categoryLabel) && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--mut)]">
              {pf.categoryLabel && <span>{pf.categoryLabel}</span>}
              {pf.categoryLabel && pf.staffName && <span aria-hidden="true">·</span>}
              {pf.staffName && (
                <span>
                  {pf.staffId ? (
                    <button
                      type="button"
                      onClick={() => openSpecialist(pf.staffId!)}
                      className="font-semibold text-[#14723B] dark:text-[#5BE08F] hover:underline"
                    >
                      {pf.staffName}
                    </button>
                  ) : (
                    pf.staffName
                  )}
                </span>
              )}
            </div>
          )}
        </figcaption>
      </figure>
    );
  };

  const renderReviewRow = (rev: Review) => (
    <article key={rev.id} className="p-5 sm:p-6 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 text-sm">
            <span className="font-bold text-[var(--ink)]">{rev.customerName}</span>
            <span aria-hidden="true" className="text-[var(--mut)]">
              ·
            </span>
            <span className="text-xs font-medium text-[#14723B] dark:text-[#5BE08F]">رزرو تأییدشده</span>
            {rev.staffName && (
              <>
                <span aria-hidden="true" className="text-[var(--mut)]">
                  ·
                </span>
                <span className="text-xs text-[var(--mut)]">
                  متخصص:{' '}
                  {rev.staffId ? (
                    <button
                      type="button"
                      onClick={() => openSpecialist(rev.staffId!)}
                      className="font-semibold text-[var(--ink)] hover:text-[#14723B] dark:hover:text-[#5BE08F] hover:underline"
                    >
                      {rev.staffName}
                    </button>
                  ) : (
                    <span className="font-semibold text-[var(--ink)]">{rev.staffName}</span>
                  )}
                </span>
              </>
            )}
          </div>
          <div className="text-[11px] text-[var(--mut)] tabular-nums">{getJalaaliDateFull(rev.createdAt)}</div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <StarRow rating={rev.rating} sizeClass="h-3.5 w-3.5" />
          <span className="text-xs font-bold text-[var(--ink)] tabular-nums">
            {toPersianDigits(rev.rating.toFixed(1))}
          </span>
        </div>
      </div>

      <p className="text-sm leading-7 text-[var(--ink)]/95">{rev.comment}</p>

      {rev.reply && (
        <div className="rounded-xl bg-[var(--bg-soft)] px-4 py-3 text-xs leading-6 text-[var(--mut)]">
          <span className="font-bold text-[var(--ink)]">پاسخ مرکز: </span>
          {rev.reply}
        </div>
      )}
    </article>
  );

  const renderContactReveal = () => {
    if (!data) return null;
    if (revealedPhone) {
      return (
        <div className="rounded-xl bg-[var(--status-ok-bg)] px-4 py-3 text-center space-y-1">
          <div className="text-[11px] font-semibold text-[var(--status-ok-ink)]">شماره تماس مستقیم مرکز</div>
          <a
            href={`tel:${revealedPhone}`}
            dir="ltr"
            className="block text-lg font-extrabold font-mono-tabular text-[var(--ink)] hover:underline"
          >
            {revealedPhone}
          </a>
        </div>
      );
    }

    return (
      <div className="space-y-2">
        {contactError && <p className="text-xs text-[var(--danger)]">{contactError}</p>}
        <button
          type="button"
          disabled={contactLoading || data.contactVisibility === 'hidden'}
          onClick={handleRevealContact}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--card)] hover:bg-[var(--surface)] py-3 text-xs font-bold text-[var(--ink)] disabled:opacity-50 transition-colors"
        >
          <Phone className="h-4 w-4 text-[var(--mut)]" />
          <span>
            {contactLoading
              ? 'در حال بررسی...'
              : data.contactVisibility === 'hidden'
              ? 'پذیرش فقط از طریق رزرو آنلاین'
              : 'مشاهده شماره تماس'}
          </span>
        </button>
      </div>
    );
  };

  const renderHeroMosaic = () => {
    if (!data || heroGallery.length === 0) return null;
    const count = heroGallery.length;
    const visible = heroGallery.slice(0, 5);

    const tile = (item: LightboxItem, idx: number, extraClass = '') => (
      <button
        key={`${item.id}-${idx}`}
        type="button"
        onClick={() => openLightbox(heroGallery, idx)}
        aria-label={`بزرگ‌نمایی ${item.title}`}
        className={`group relative h-full w-full overflow-hidden bg-[var(--surface)] ${extraClass}`}
      >
        <ResilientPhoto
          src={item.imageUrl}
          alt={item.title}
          fallbackLabel={data.provider.displayName}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </button>
    );

    return (
      <section aria-label="گالری تصاویر مرکز" className="relative">
        {/* Mobile Horizontal Snap Strip */}
        <div className="relative md:hidden">
          <div
            onScroll={(e) => {
              const el = e.currentTarget;
              if (el.clientWidth <= 0) return;
              const next = Math.min(count - 1, Math.max(0, Math.round(Math.abs(el.scrollLeft) / el.clientWidth)));
              setMobileHeroIndex(next);
            }}
            className="flex snap-x snap-mandatory overflow-x-auto no-scrollbar"
          >
            {heroGallery.map((item, idx) => (
              <button
                key={`mob-${item.id}-${idx}`}
                type="button"
                onClick={() => openLightbox(heroGallery, idx)}
                className="relative aspect-[16/10] w-full shrink-0 snap-center overflow-hidden bg-[var(--surface)]"
              >
                <ResilientPhoto
                  src={item.imageUrl}
                  alt={item.title}
                  fallbackLabel={data.provider.displayName}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => openLightbox(heroGallery, mobileHeroIndex)}
            className="absolute bottom-3 end-3 inline-flex items-center gap-1.5 rounded-xl bg-black/65 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm tabular-nums"
          >
            <Images className="h-3.5 w-3.5" />
            <span>
              {toPersianDigits(mobileHeroIndex + 1)} / {toPersianDigits(count)}
            </span>
          </button>
        </div>

        {/* Desktop Editorial Bento Mosaic */}
        <div className="hidden md:block relative overflow-hidden rounded-3xl border border-[var(--line)]">
          {count === 1 && <div className="h-[360px] lg:h-[420px]">{tile(visible[0], 0)}</div>}

          {count === 2 && (
            <div className="grid h-[360px] lg:h-[420px] grid-cols-12 gap-2 bg-[var(--bg)]">
              <div className="col-span-7 h-full">{tile(visible[0], 0)}</div>
              <div className="col-span-5 h-full">{tile(visible[1], 1)}</div>
            </div>
          )}

          {count === 3 && (
            <div className="grid h-[380px] lg:h-[420px] grid-cols-12 gap-2 bg-[var(--bg)]">
              <div className="col-span-7 h-full">{tile(visible[0], 0)}</div>
              <div className="col-span-5 grid h-full grid-rows-2 gap-2">
                {tile(visible[1], 1)}
                {tile(visible[2], 2)}
              </div>
            </div>
          )}

          {count === 4 && (
            <div className="grid h-[380px] lg:h-[420px] grid-cols-12 gap-2 bg-[var(--bg)]">
              <div className="col-span-7 h-full">{tile(visible[0], 0)}</div>
              <div className="col-span-5 grid h-full grid-cols-2 grid-rows-2 gap-2">
                <div className="col-span-2 h-full">{tile(visible[1], 1)}</div>
                {tile(visible[2], 2)}
                {tile(visible[3], 3)}
              </div>
            </div>
          )}

          {count >= 5 && (
            <div className="grid h-[380px] lg:h-[430px] grid-cols-12 gap-2 bg-[var(--bg)]">
              <div className="col-span-7 h-full">{tile(visible[0], 0)}</div>
              <div className="col-span-5 grid h-full grid-cols-2 grid-rows-2 gap-2">
                {tile(visible[1], 1)}
                {tile(visible[2], 2)}
                {tile(visible[3], 3)}
                {tile(visible[4], 4)}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => openLightbox(heroGallery, 0)}
            className="absolute bottom-4 end-4 inline-flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--card)]/95 px-4 py-2 text-xs font-bold text-[var(--ink)] shadow-sm backdrop-blur-md hover:bg-[var(--card)] transition-colors whitespace-nowrap"
          >
            <Images className="h-4 w-4" />
            <span className="tabular-nums">مشاهده همه تصاویر ({toPersianDigits(count)})</span>
          </button>
        </div>
      </section>
    );
  };

  const completedBookings = data
    ? data.provider.completedBookings ?? Math.max(data.provider.ratingCount * 4, 120)
    : 0;
  const repeatClientPct = data ? data.provider.repeatClientPct ?? 83 : 0;
  const responseTimeMin = data ? data.provider.responseTimeMin ?? 15 : 0;
  const upcomingPromos = data?.upcomingPromos || [];

  const provTpl = studio?.systemTemplates?.provider_profile;
  const provCustomBlocks = provTpl?.enabled ? [...provTpl.blocks].sort((a, b) => a.order - b.order) : [];
  const hasCustomProvTpl = provCustomBlocks.length > 0;
  const colSlotTypes = new Set(['SlotProviderHeader', 'SlotProviderKpis', 'SlotProviderTabs']);
  const firstColIdx = provCustomBlocks.findIndex((b) => colSlotTypes.has(b.type));
  let lastColIdx = -1;
  provCustomBlocks.forEach((b, idx) => {
    if (colSlotTypes.has(b.type)) lastColIdx = idx;
  });
  const topBlocks = hasCustomProvTpl
    ? firstColIdx === -1
      ? provCustomBlocks
      : provCustomBlocks.slice(0, firstColIdx)
    : undefined;
  const colBlocks = hasCustomProvTpl
    ? firstColIdx === -1
      ? []
      : provCustomBlocks.slice(firstColIdx, lastColIdx + 1)
    : undefined;
  const bottomBlocks = hasCustomProvTpl && lastColIdx >= 0 ? provCustomBlocks.slice(lastColIdx + 1) : [];
  const tabsSlotBlock = provCustomBlocks.find((b) => b.type === 'SlotProviderTabs');
  const showStickyRail = tabsSlotBlock?.props.showStickyRail !== false;
  const showHighlights = tabsSlotBlock?.props.showHighlights !== false;

  const provCtx: StudioDynamicContext = {
    brandName: studio?.theme.brandName || 'آراسته',
    provider: data
      ? {
          id: data.provider.id,
          name: data.provider.displayName,
          neighborhood: data.provider.neighborhood,
          rating: String(data.provider.ratingAvg ?? 0),
          reviewCount: String(data.provider.ratingCount ?? 0),
          experience: String(data.provider.yearsExperience ?? 0),
          bookings: String(data.provider.completedBookings ?? 0),
          category: getProviderTypeKicker(data.provider),
          address: data.provider.address || '',
          staffCount: String(data.staff?.length ?? 0),
          serviceCount: String(data.provider.services.length),
        }
      : undefined,
  };

  const handleModalStudioAction = (act: string) => {
    if (act === 'book' && data) {
      onStartBooking(data.provider, data.provider.services[0]);
      return;
    }
    onStudioAction?.(act);
  };

  return (
    <div ref={scrollRef} className="fixed inset-0 z-40 overflow-y-auto bg-[var(--bg)]">
      {data && selectedStaff ? (
        <SpecialistProfileView
          provider={data.provider}
          staff={selectedStaff}
          services={data.provider.services}
          portfolio={data.portfolio}
          reviews={data.reviews}
          workingHours={data.workingHours}
          onBack={() => setSelectedStaffId(null)}
          onStartBooking={(srv, stId) => onStartBooking(data.provider, srv || data.provider.services[0], stId)}
          onOpenLightbox={openLightbox}
          onSelectOtherStaff={openSpecialist}
          studio={studio}
          viewer={viewer}
          onStudioAction={onStudioAction}
          onEditInStudio={onEditInStudio}
        />
      ) : (
        <div className="min-h-full bg-[var(--bg)] pb-24 lg:pb-16">
          {/* Top Bar (scrolls on mobile so only bottom booking bar stays sticky) */}
          <header className="relative lg:sticky lg:top-0 z-30 border-b border-[var(--line)] bg-[var(--card)]/95 backdrop-blur-md">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface)] transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowRight className="h-4 w-4" />
                <span>بازگشت</span>
              </button>

              <div className="min-w-0 text-center">
                <span className="block text-sm font-bold text-[var(--ink)] truncate">
                  {data?.provider.displayName || 'پروفایل مرکز'}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onEditInStudio && (
                  <button
                    type="button"
                    onClick={() => onEditInStudio('tpl:provider_profile')}
                    className="hidden md:inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#4338CA] px-3 text-xs font-bold text-white hover:bg-[#3730A3] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Paintbrush className="h-3.5 w-3.5" />
                    <span>ویرایش قالب</span>
                  </button>
                )}
                {data && (
                  <>
                    <button
                      type="button"
                      onClick={handleShare}
                      aria-label="کپی لینک صفحه مرکز"
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--line)] px-3 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface)] transition-colors whitespace-nowrap shrink-0"
                    >
                      {copied ? (
                        <Check className="h-4 w-4 text-[#14723B] dark:text-[#5BE08F]" />
                      ) : (
                        <Share2 className="h-4 w-4" />
                      )}
                      <span className="hidden sm:inline">{copied ? 'کپی شد' : 'اشتراک‌گذاری'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(data.provider.id)}
                      aria-label={isFavorite ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--line)] text-[var(--ink)] hover:border-[var(--danger)]/60 transition-colors shrink-0"
                    >
                      <Heart className={`h-4 w-4 ${isFavorite ? 'fill-[var(--danger)] text-[var(--danger)]' : ''}`} />
                    </button>
                  </>
                )}
              </div>
            </div>
          </header>

          {/* Loading Shimmer */}
          {loading && (
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
              <div className="h-64 sm:h-96 w-full rounded-3xl snapp-shimmer" />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-8 space-y-4">
                  <div className="h-4 w-40 rounded-md snapp-shimmer" />
                  <div className="h-9 w-2/3 rounded-xl snapp-shimmer" />
                  <div className="h-24 w-full rounded-2xl snapp-shimmer" />
                  <div className="h-56 w-full rounded-2xl snapp-shimmer" />
                </div>
                <div className="hidden lg:block lg:col-span-4">
                  <div className="h-80 w-full rounded-2xl snapp-shimmer" />
                </div>
              </div>
            </div>
          )}

          {/* Error State */}
          {error && !loading && (
            <div className="mx-auto max-w-xl px-6 py-16 text-center space-y-4">
              <div className="rounded-2xl border border-[var(--danger)]/30 bg-[var(--status-err-bg)] p-6 text-sm text-[var(--status-err-ink)]">
                {error}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-6 py-2.5 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface)]"
              >
                بازگشت به فهرست مراکز
              </button>
            </div>
          )}

          {/* Main Loaded View */}
          {data && !loading && (
            <main className="mx-auto max-w-7xl md:px-6 lg:px-8 md:pt-6 space-y-7">
              {(!hasCustomProvTpl || (topBlocks && topBlocks.length > 0)) && (
                <StudioTemplateLayout
                  blocks={hasCustomProvTpl ? topBlocks : undefined}
                  defaultOrder={['SlotProviderHero']}
                  studio={studio}
                  dynamicContext={provCtx}
                  viewer={viewer}
                  pageKey="tpl:provider_profile"
                  onAction={handleModalStudioAction}
                  customBlockWrapperClass="my-4 px-4 sm:px-6 md:px-0"
                  slots={{
                    SlotProviderHero: (blk) => {
                      const cover = data.provider.coverUrl || data.portfolio[0]?.imageUrl;
                      if (blk?.props.heroVariant === 'banner' && cover && isSafeMediaUrl(cover)) {
                        return (
                          <div className="overflow-hidden md:rounded-3xl border-b md:border border-[var(--line)] bg-[var(--surface)]">
                            <ResilientPhoto
                              src={cover}
                              alt={data.provider.displayName}
                              className="h-64 sm:h-80 lg:h-[380px] w-full object-cover"
                            />
                          </div>
                        );
                      }
                      return renderHeroMosaic();
                    },
                  }}
                />
              )}

              {(!hasCustomProvTpl || (colBlocks && colBlocks.length > 0)) && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start px-4 sm:px-6 md:px-0">
                {/* Primary Content Column */}
                <div className={`${showStickyRail ? 'lg:col-span-8' : 'lg:col-span-12'} min-w-0 space-y-8`}>
                  <StudioTemplateLayout
                    blocks={hasCustomProvTpl ? colBlocks : undefined}
                    defaultOrder={['SlotProviderHeader', 'SlotProviderKpis', 'SlotProviderTabs']}
                    studio={studio}
                    dynamicContext={provCtx}
                    viewer={viewer}
                    pageKey="tpl:provider_profile"
                    onAction={handleModalStudioAction}
                    customBlockWrapperClass="my-4"
                    slots={{
                      SlotProviderHeader: () => (
                  /* Identity Header */
                  <section className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#14723B] dark:text-[#5BE08F]">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>{getProviderTypeKicker(data.provider)}</span>
                      {data.provider.establishedYear && (
                        <>
                          <span aria-hidden="true" className="text-[var(--mut)]">
                            ·
                          </span>
                          <span className="text-[var(--mut)] font-medium tabular-nums">
                            فعالیت از {toPersianDigits(data.provider.establishedYear)}
                          </span>
                        </>
                      )}
                    </div>

                    <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[var(--ink)] text-balance">
                      {data.provider.displayName}
                    </h1>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-[var(--mut)]">
                      <span className="inline-flex items-center gap-1 font-bold text-[var(--ink)] tabular-nums">
                        <Star className="h-4 w-4 fill-[#E59D10] text-[#E59D10]" />
                        {toPersianDigits(data.provider.ratingAvg.toFixed(1))}
                      </span>
                      <span className="tabular-nums">({toPersianDigits(data.provider.ratingCount)} نظر)</span>
                      <span aria-hidden="true">·</span>
                      <span>{data.provider.neighborhood}</span>
                      <span aria-hidden="true">·</span>
                      <span>{RISK_TIER_LABEL[data.provider.maxRiskTier]}</span>
                      {data.provider.medicalCouncilNo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            نظام پزشکی: {toPersianDigits(data.provider.medicalCouncilNo)}
                          </span>
                        </>
                      )}
                      {!data.provider.medicalCouncilNo && data.provider.licenseNo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">پروانه: {toPersianDigits(data.provider.licenseNo)}</span>
                        </>
                      )}
                    </div>

                    <p className="text-sm sm:text-[15px] leading-7 text-[var(--ink)]/90 pt-1">
                      {data.provider.bio}
                    </p>
                  </section>

                      ),
                      SlotProviderKpis: () => (
                  /* 4-Column Trust & Performance KPI Strip */
                  <>
                  <section
                    aria-label="شاخص‌های اعتماد و عملکرد مرکز"
                    className="grid grid-cols-2 sm:grid-cols-4 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--card)]"
                  >
                    <div className="p-4 sm:p-5 space-y-1.5 border-e border-b sm:border-b-0 border-[var(--line)]">
                      <div className="text-xs text-[var(--mut)]">امتیاز مراجعان</div>
                      <div className="flex items-center gap-2">
                        <span className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                          {toPersianDigits(data.provider.ratingAvg.toFixed(1))}
                        </span>
                        <StarRow rating={data.provider.ratingAvg} sizeClass="h-3 w-3" />
                      </div>
                      <div className="text-[11px] text-[var(--mut)] tabular-nums">
                        از {toPersianDigits(data.provider.ratingCount)} نظر تأییدشده
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 space-y-1.5 border-b sm:border-b-0 sm:border-e border-[var(--line)]">
                      <div className="text-xs text-[var(--mut)]">سابقه فعالیت</div>
                      <div className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                        {toPersianDigits(data.provider.yearsExperience)} سال
                      </div>
                      <div className="text-[11px] text-[var(--mut)] tabular-nums">
                        {data.provider.establishedYear
                          ? `تأسیس ${toPersianDigits(data.provider.establishedYear)}`
                          : 'احراز هویت و مجوز رسمی'}
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 space-y-1.5 border-e border-[var(--line)]">
                      <div className="text-xs text-[var(--mut)]">نوبت‌های موفق</div>
                      <div className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                        {toPersianDigits(completedBookings.toLocaleString('en-US'))}+
                      </div>
                      <div className="text-[11px] text-[var(--mut)] tabular-nums">
                        {staffList.length > 0
                          ? `${toPersianDigits(staffList.length)} متخصص فعال`
                          : `${toPersianDigits(data.provider.services.length)} خدمت فعال`}
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 space-y-1.5">
                      <div className="text-xs text-[var(--mut)]">بازگشت مجدد</div>
                      <div className="flex items-baseline justify-between gap-1.5">
                        <span className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                          {toPersianDigits(repeatClientPct)}٪
                        </span>
                        <span className="text-[10px] text-[var(--mut)] tabular-nums whitespace-nowrap">
                          پاسخ ~{toPersianDigits(responseTimeMin)} دق
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                        <div
                          className="h-full rounded-full bg-[#167D42] dark:bg-[#3BD279]"
                          style={{ width: `${Math.min(100, Math.max(20, repeatClientPct))}%` }}
                        />
                      </div>
                    </div>
                  </section>
                  <section aria-label="آمار دیده‌شدن و اشتراک‌گذاری" className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)]/60 p-3 text-xs">
                    <div><div className="text-[var(--mut)]">اشتراک‌گذاری</div><div className="mt-1 text-lg font-extrabold tabular-nums text-[var(--ink)]">{toPersianDigits(data.engagement?.shareCount ?? data.provider.engagement?.shareCount ?? 0)}</div></div>
                    <div><div className="text-[var(--mut)]">ریچ مردمی</div><div className="mt-1 text-lg font-extrabold tabular-nums text-[var(--ink)]">{toPersianDigits(data.engagement?.reachCount ?? data.provider.engagement?.reachCount ?? 0)}</div></div>
                    <div><div className="text-[var(--mut)]">مشاهده پروفایل</div><div className="mt-1 text-lg font-extrabold tabular-nums text-[var(--ink)]">{toPersianDigits(data.engagement?.viewCount ?? data.provider.engagement?.viewCount ?? 0)}</div></div>
                    <div><div className="text-[var(--mut)]">واچ‌تایم استوری</div><div className="mt-1 text-lg font-extrabold tabular-nums text-[var(--ink)]">{toPersianDigits(Math.round((data.engagement?.watchTimeSeconds ?? data.provider.engagement?.watchTimeSeconds ?? 0) / 60))} دقیقه</div></div>
                  </section>
                  </>

                      ),
                      SlotProviderTabs: () => (
                        <div className="space-y-8">
                  {/* Underline Section Tabs */}
                  <nav
                    aria-label="بخش‌های پروفایل مرکز"
                    className="flex items-center gap-6 overflow-x-auto no-scrollbar border-b border-[var(--line)]"
                  >
                    {[
                      { id: 'overview', label: 'نمای کلی' },
                      { id: 'services', label: `خدمات (${toPersianDigits(data.provider.services.length)})` },
                      ...(staffList.length > 0
                        ? [{ id: 'staff', label: `متخصصان (${toPersianDigits(staffList.length)})` }]
                        : []),
                      { id: 'portfolio', label: `نمونه‌کارها (${toPersianDigits(data.portfolio.length)})` },
                      { id: 'reviews', label: `نظرات (${toPersianDigits(data.reviews.length)})` },
                      { id: 'location', label: 'ساعات و موقعیت' },
                    ].map((t) => {
                      const active = tab === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTab(t.id as ProfileTab)}
                          className={`-mb-px border-b-2 pb-3.5 text-sm transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'border-[var(--ink)] font-bold text-[var(--ink)]'
                              : 'border-transparent font-medium text-[var(--mut)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </nav>

                  {/* TAB: OVERVIEW */}
                  {tab === 'overview' && (
                    <div className="space-y-10">
                      {/* Trust Highlights */}
                      {showHighlights && data.provider.highlights && data.provider.highlights.length > 0 && (
                        <section className="rounded-2xl bg-[var(--bg-soft)] p-5 sm:p-6 space-y-4">
                          <h2 className="text-base font-bold text-[var(--ink)]">
                            چرا مراجعان به این مرکز اعتماد می‌کنند؟
                          </h2>
                          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs sm:text-sm text-[var(--ink)]/90">
                            {data.provider.highlights.map((hl, i) => (
                              <li key={`${hl}-${i}`} className="flex items-start gap-2.5 leading-6">
                                <CheckCircle2 className="h-4 w-4 text-[#14723B] dark:text-[#5BE08F] shrink-0 mt-1" />
                                <span>{hl}</span>
                              </li>
                            ))}
                          </ul>
                        </section>
                      )}

                      {/* Upcoming Promos */}
                      {upcomingPromos.length > 0 && (
                        <section className="space-y-3">
                          <h2 className="text-base font-bold text-[var(--ink)]">پیشنهادهای ویژه پیش‌رو</h2>
                          <div className="divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--card)]">
                            {upcomingPromos.map((promo) => (
                              <button
                                key={`${promo.date}-${promo.title}`}
                                type="button"
                                onClick={() => onStartBooking(data.provider, data.provider.services[0])}
                                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-start hover:bg-[var(--bg-soft)] transition-colors"
                              >
                                <div className="flex items-start gap-3 min-w-0">
                                  <Tag className="h-4 w-4 text-[#14723B] dark:text-[#5BE08F] shrink-0 mt-1" />
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="text-sm font-bold text-[var(--ink)] truncate">{promo.title}</div>
                                    <div className="text-xs text-[var(--mut)]">
                                      {formatJalaliShortDay(promo.date)}
                                      {promo.note ? ` · ${promo.note}` : ''}
                                    </div>
                                  </div>
                                </div>
                                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#14723B] dark:text-[#5BE08F] tabular-nums whitespace-nowrap shrink-0">
                                  {toPersianDigits(promo.discountPct)}٪ تخفیف
                                  <ChevronLeft className="h-4 w-4" />
                                </span>
                              </button>
                            ))}
                          </div>
                        </section>
                      )}

                      {/* Active Loyalty Stamp Card */}
                      {data.provider.stampCard?.enabled && (
                        <section className="space-y-3">
                          <h2 className="text-base font-bold text-[var(--ink)]">کارت مهر وفاداری این مرکز</h2>
                          <StampCardVisual
                            providerName={data.provider.displayName}
                            config={data.provider.stampCard}
                            currentStamps={0}
                            compact
                          />
                        </section>
                      )}

                      {/* Services Preview */}
                      <section className="space-y-4">
                        <div className="flex items-center justify-between gap-3">
                          <h2 className="text-lg font-extrabold text-[var(--ink)]">خدمات پرطرفدار</h2>
                          {data.provider.services.length > 4 && (
                            <button
                              type="button"
                              onClick={() => setTab('services')}
                              className="inline-flex items-center gap-1 text-xs font-bold text-[#14723B] dark:text-[#5BE08F] hover:underline whitespace-nowrap shrink-0"
                            >
                              <span>مشاهده همه ({toPersianDigits(data.provider.services.length)})</span>
                              <ChevronLeft className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--card)]">
                          {data.provider.services.slice(0, 4).map(renderServiceRow)}
                        </div>
                      </section>

                      {/* Specialists Preview */}
                      {staffList.length > 0 && (
                        <section className="space-y-4">
                          <div className="flex items-center justify-between gap-3">
                            <div className="space-y-0.5">
                              <h2 className="text-lg font-extrabold text-[var(--ink)]">تیم متخصصان</h2>
                              <p className="text-xs text-[var(--mut)]">
                                روی هر متخصص بزنید تا پروفایل کامل، نمونه‌کارها و نظرات مراجعان او را ببینید.
                              </p>
                            </div>
                            {staffList.length > 4 && (
                              <button
                                type="button"
                                onClick={() => setTab('staff')}
                                className="inline-flex items-center gap-1 text-xs font-bold text-[#14723B] dark:text-[#5BE08F] hover:underline whitespace-nowrap shrink-0"
                              >
                                <span>مشاهده همه ({toPersianDigits(staffList.length)})</span>
                                <ChevronLeft className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {[...staffList]
                              .sort((a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount)
                              .slice(0, 4)
                              .map(renderSpecialistCard)}
                          </div>
                        </section>
                      )}

                      {(data.stories || []).length > 0 && (
                        <section className="space-y-3">
                          <div className="flex items-center justify-between gap-3">
                            <h2 className="text-lg font-extrabold text-[var(--ink)]">استوری‌های این مرکز</h2>
                            <span className="text-[11px] text-[var(--mut)]">محتوای ۲۴ ساعت اخیر</span>
                          </div>
                          <div className="flex gap-3 overflow-x-auto pb-1">
                            {(data.stories || []).map((story, storyIndex) => (
                              <button key={story.id} type="button" onClick={() => openStory(storyIndex)} className="w-[88px] shrink-0 text-center">
                                <div className="rounded-full bg-gradient-to-br from-[#F59E0B] via-[#E8457F] to-[#7C3AED] p-[3px]">
                                  {story.mediaKind === 'video' ? (
                                    <video src={story.imageUrl} muted playsInline preload="metadata" className="h-[82px] w-[82px] rounded-full border-2 border-[var(--card)] bg-black object-cover" />
                                  ) : (
                                    <img src={story.imageUrl} alt={story.title} className="h-[82px] w-[82px] rounded-full border-2 border-[var(--card)] object-cover" />
                                  )}
                                </div>
                                <div className="mt-1 truncate text-[10px] font-bold text-[var(--ink)]">{story.title}</div>
                              </button>
                            ))}
                          </div>
                        </section>
                      )}

                      {/* Portfolio Preview */}
                      {data.portfolio.length > 0 && (
                        <section className="space-y-4">
                          <div className="flex items-center justify-between gap-3">
                            <h2 className="text-lg font-extrabold text-[var(--ink)]">گزیده نمونه‌کارها</h2>
                            {data.portfolio.length > 4 && (
                              <button
                                type="button"
                                onClick={() => setTab('portfolio')}
                                className="inline-flex items-center gap-1 text-xs font-bold text-[#14723B] dark:text-[#5BE08F] hover:underline whitespace-nowrap shrink-0"
                              >
                                <span>مشاهده گالری کامل ({toPersianDigits(data.portfolio.length)})</span>
                                <ChevronLeft className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                            {data.portfolio.slice(0, 4).map((pf, idx, arr) => renderPortfolioCard(pf, idx, arr))}
                          </div>
                        </section>
                      )}

                      {/* Reviews Preview */}
                      <section className="space-y-4">
                        <div className="flex items-center justify-between gap-3">
                          <h2 className="text-lg font-extrabold text-[var(--ink)]">دیدگاه مراجعان</h2>
                          {data.reviews.length > 2 && (
                            <button
                              type="button"
                              onClick={() => setTab('reviews')}
                              className="inline-flex items-center gap-1 text-xs font-bold text-[#14723B] dark:text-[#5BE08F] hover:underline whitespace-nowrap shrink-0"
                            >
                              <span>مشاهده همه نظرات ({toPersianDigits(data.reviews.length)})</span>
                              <ChevronLeft className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <RatingBreakdownBars
                          ratingAvg={data.provider.ratingAvg}
                          totalRatingCount={data.provider.ratingCount}
                          reviews={data.reviews}
                          activeStarFilter={null}
                          onSelectStar={(star) => {
                            setReviewStarFilter(star);
                            setTab('reviews');
                          }}
                          compact
                        />
                        {data.reviews.length > 0 && (
                          <div className="divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--card)]">
                            {data.reviews.slice(0, 2).map(renderReviewRow)}
                          </div>
                        )}
                      </section>

                      {/* Mobile Quick Contact, Schedule & Links */}
                      <section className="lg:hidden rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-base font-bold text-[var(--ink)]">تماس و موقعیت</h2>
                          <button
                            type="button"
                            onClick={() => setTab('location')}
                            className="text-xs font-bold text-[#14723B] dark:text-[#5BE08F] hover:underline whitespace-nowrap"
                          >
                            نقشه و ساعات کامل
                          </button>
                        </div>

                        {openStatus && (
                          <div className="flex items-center gap-2 text-xs">
                            <Clock
                              className={`h-4 w-4 shrink-0 ${
                                openStatus.isOpen ? 'text-[#14723B] dark:text-[#5BE08F]' : 'text-[var(--mut)]'
                              }`}
                            />
                            <span
                              className={`font-bold ${
                                openStatus.isOpen ? 'text-[#14723B] dark:text-[#5BE08F]' : 'text-[var(--ink)]'
                              }`}
                            >
                              {openStatus.label}
                            </span>
                            {openStatus.sublabel && (
                              <>
                                <span aria-hidden="true" className="text-[var(--mut)]">
                                  ·
                                </span>
                                <span className="text-[var(--mut)]">{openStatus.sublabel}</span>
                              </>
                            )}
                          </div>
                        )}

                        <div className="flex items-start gap-2 text-xs leading-6 text-[var(--mut)]">
                          <MapPin className="h-4 w-4 shrink-0 mt-1 text-[var(--mut)]" />
                          <span>
                            {data.provider.address || 'آدرس دقیق پس از تأیید رزرو برای مراجعه‌کننده ارسال می‌شود.'}
                          </span>
                        </div>

                        {renderContactReveal()}

                        {safeLinks.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {safeLinks.map((link) => (
                              <a
                                key={link.kind}
                                href={link.safeHref}
                                target="_blank"
                                rel="noopener noreferrer nofollow ugc"
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface)] whitespace-nowrap"
                              >
                                <ExternalLink className="h-3.5 w-3.5 text-[var(--mut)]" />
                                <span>{getExternalLinkLabel(link.kind)}</span>
                              </a>
                            ))}
                          </div>
                        )}
                      </section>
                    </div>
                  )}

                  {/* TAB: SERVICES */}
                  {tab === 'services' && (
                    <section className="space-y-6">
                      {(data.provider.services.length >= 4 || hasMultipleDeliveryModes) && (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          {data.provider.services.length >= 4 && (
                            <div className="relative flex-1 max-w-md">
                              <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--mut)]" />
                              <input
                                type="search"
                                value={serviceQuery}
                                onChange={(e) => setServiceQuery(e.target.value)}
                                placeholder="جستجو در خدمات و تعرفه‌ها..."
                                className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] py-2.5 ps-10 pe-3.5 text-xs text-[var(--ink)] placeholder:text-[var(--mut)] focus:border-[var(--ink)] focus:outline-none"
                              />
                            </div>
                          )}

                          {hasMultipleDeliveryModes && (
                            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                              {[
                                { id: 'all', label: 'همه' },
                                { id: 'in_place', label: 'در محل مرکز' },
                                { id: 'at_customer', label: 'در محل شما' },
                              ].map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setDeliveryFilter(opt.id as typeof deliveryFilter)}
                                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                    deliveryFilter === opt.id
                                      ? 'bg-[var(--ink)] text-[var(--card)]'
                                      : 'border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--surface)]'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {filteredServices.length === 0 ? (
                        <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg-soft)] p-8 text-center text-sm text-[var(--mut)]">
                          خدمتی مطابق فیلتر انتخاب‌شده یافت نشد.
                        </div>
                      ) : (
                        <div className="divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--card)]">
                          {filteredServices.map(renderServiceRow)}
                        </div>
                      )}

                      {data.packages.length > 0 && (
                        <div className="space-y-3 pt-2">
                          <h3 className="text-base font-bold text-[var(--ink)]">دوره‌های چندجلسه‌ای</h3>
                          <div className="divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--card)]">
                            {data.packages.map((pkg: TreatmentPackage) => {
                              const perSession = Math.round(pkg.totalPrice / Math.max(1, pkg.sessionsCount));
                              const linkedService =
                                data.provider.services.find((s) => s.id === pkg.serviceId) || data.provider.services[0];
                              return (
                                <div
                                  key={pkg.id}
                                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4"
                                >
                                  <div className="space-y-1">
                                    <div className="text-sm font-bold text-[var(--ink)]">{pkg.title}</div>
                                    <div className="text-xs text-[var(--mut)] tabular-nums">
                                      {toPersianDigits(pkg.sessionsCount)} جلسه · فاصله هر{' '}
                                      {toPersianDigits(pkg.intervalDays)} روز · هر جلسه {formatToman(perSession)}
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                                    <span className="text-sm font-extrabold text-[var(--ink)] tabular-nums">
                                      {formatToman(pkg.totalPrice)}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => onStartBooking(data.provider, linkedService)}
                                      className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] hover:bg-[var(--surface)] px-4 py-2 text-xs font-bold text-[var(--ink)] transition-colors whitespace-nowrap shrink-0"
                                    >
                                      رزرو دوره
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </section>
                  )}

                  {/* TAB: STAFF */}
                  {tab === 'staff' && (
                    <section className="space-y-5">
                      <p className="text-xs sm:text-sm leading-6 text-[var(--mut)]">
                        می‌توانید پروفایل، نمونه‌کارها و دیدگاه‌های هر متخصص را بررسی کرده و مستقیماً با او نوبت بگیرید؛
                        یا هنگام رزرو، انتخاب خودکار اولین متخصص آزاد را فعال کنید.
                      </p>

                      {(staffFilterServices.length > 0 || staffList.length > 1) && (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          {staffFilterServices.length > 0 ? (
                            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                              <button
                                type="button"
                                onClick={() => setStaffServiceFilter('all')}
                                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                  staffServiceFilter === 'all'
                                    ? 'bg-[var(--ink)] text-[var(--card)]'
                                    : 'border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--surface)]'
                                }`}
                              >
                                همه خدمات
                              </button>
                              {staffFilterServices.map((srv) => (
                                <button
                                  key={srv.id}
                                  type="button"
                                  onClick={() => setStaffServiceFilter(srv.id)}
                                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                    staffServiceFilter === srv.id
                                      ? 'bg-[var(--ink)] text-[var(--card)]'
                                      : 'border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--surface)]'
                                  }`}
                                >
                                  {srv.title}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div />
                          )}

                          {staffList.length > 1 && (
                            <select
                              value={staffSort}
                              onChange={(e) => setStaffSort(e.target.value as typeof staffSort)}
                              aria-label="مرتب‌سازی متخصصان"
                              className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] self-start sm:self-auto shrink-0"
                            >
                              <option value="rating">بالاترین امتیاز</option>
                              <option value="experience">بیشترین سابقه</option>
                              <option value="portfolio">بیشترین نمونه‌کار</option>
                            </select>
                          )}
                        </div>
                      )}

                      {sortedFilteredStaff.length === 0 ? (
                        <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg-soft)] p-8 text-center text-sm text-[var(--mut)]">
                          متخصصی برای این خدمت یافت نشد.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {sortedFilteredStaff.map(renderSpecialistCard)}
                        </div>
                      )}
                    </section>
                  )}

                  {/* TAB: PORTFOLIO */}
                  {tab === 'portfolio' && (
                    <section className="space-y-6">
                      {data.provider.maxRiskTier === 3 && (
                        <div className="flex items-start gap-2.5 rounded-2xl bg-[var(--status-ok-bg)] px-4 py-3.5 text-xs text-[var(--status-ok-ink)]">
                          <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
                          <span>
                            طبق دستورالعمل تبلیغات نظام پزشکی، نمایش تصاویر قبل و بعد برای خدمات پزشکی سطح ۳ در این صفحه
                            غیرفعال است.
                          </span>
                        </div>
                      )}

                      {(portfolioCategories.length > 1 || portfolioStaffOptions.length > 1) && (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          {portfolioCategories.length > 1 ? (
                            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                              <button
                                type="button"
                                onClick={() => setPortfolioCategory('all')}
                                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                  portfolioCategory === 'all'
                                    ? 'bg-[var(--ink)] text-[var(--card)]'
                                    : 'border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--surface)]'
                                }`}
                              >
                                همه ({toPersianDigits(data.portfolio.length)})
                              </button>
                              {portfolioCategories.map((cat) => (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => setPortfolioCategory(cat)}
                                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                    portfolioCategory === cat
                                      ? 'bg-[var(--ink)] text-[var(--card)]'
                                      : 'border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--surface)]'
                                  }`}
                                >
                                  {cat}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div />
                          )}

                          {portfolioStaffOptions.length > 1 && (
                            <select
                              value={portfolioStaffFilter}
                              onChange={(e) => setPortfolioStaffFilter(e.target.value)}
                              aria-label="فیلتر بر اساس متخصص"
                              className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] self-start sm:self-auto shrink-0"
                            >
                              <option value="all">همه متخصصان</option>
                              {portfolioStaffOptions.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {getSpecialistShortName(st.name)} ({st.title})
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}

                      {filteredPortfolio.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                          {filteredPortfolio.map((pf, idx, arr) => renderPortfolioCard(pf, idx, arr))}
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg-soft)] p-8 text-center text-sm text-[var(--mut)]">
                          نمونه‌کاری مطابق فیلتر انتخاب‌شده یافت نشد.
                        </div>
                      )}

                      {safeSocialPosts.length > 0 && (
                        <div className="space-y-3 pt-2">
                          <h3 className="text-base font-bold text-[var(--ink)]">پست‌های برگزیده</h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {safeSocialPosts.map((sp) => (
                              <a
                                key={sp.id}
                                href={sp.safeHref}
                                target="_blank"
                                rel="noopener noreferrer nofollow ugc"
                                className="flex items-center gap-3 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-3 hover:border-[#14723B] dark:hover:border-[#3BD279] transition-colors"
                              >
                                <ResilientPhoto
                                  src={sp.thumbUrl}
                                  alt={sp.caption}
                                  className="h-16 w-16 rounded-xl object-cover shrink-0"
                                />
                                <div className="min-w-0 flex-1 space-y-1">
                                  <p className="text-xs font-semibold text-[var(--ink)] line-clamp-2">{sp.caption}</p>
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#14723B] dark:text-[#5BE08F]">
                                    <Sparkles className="h-3 w-3" />
                                    مشاهده در اینستاگرام
                                  </span>
                                </div>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </section>
                  )}

                  {/* TAB: REVIEWS */}
                  {tab === 'reviews' && (
                    <section className="space-y-6">
                      <RatingBreakdownBars
                        ratingAvg={data.provider.ratingAvg}
                        totalRatingCount={data.provider.ratingCount}
                        reviews={data.reviews}
                        activeStarFilter={reviewStarFilter}
                        onSelectStar={setReviewStarFilter}
                      />

                      {data.reviews.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {reviewStaffOptions.length > 0 && (
                              <select
                                value={reviewStaffFilter}
                                onChange={(e) => setReviewStaffFilter(e.target.value)}
                                aria-label="فیلتر نظرات بر اساس متخصص"
                                className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)]"
                              >
                                <option value="all">همه متخصصان</option>
                                {reviewStaffOptions.map((st) => (
                                  <option key={st.id} value={st.id}>
                                    {st.name}
                                  </option>
                                ))}
                              </select>
                            )}

                            {(reviewStarFilter !== null || reviewStaffFilter !== 'all') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewStarFilter(null);
                                  setReviewStaffFilter('all');
                                }}
                                className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--mut)] hover:text-[var(--ink)] whitespace-nowrap"
                              >
                                پاک کردن فیلترها ×
                              </button>
                            )}
                          </div>

                          <select
                            value={reviewSort}
                            onChange={(e) => setReviewSort(e.target.value as 'newest' | 'highest')}
                            aria-label="مرتب‌سازی نظرات"
                            className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)]"
                          >
                            <option value="newest">جدیدترین نظرات</option>
                            <option value="highest">بالاترین امتیاز</option>
                          </select>
                        </div>
                      )}

                      {filteredReviews.length === 0 ? (
                        <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg-soft)] p-8 text-center text-sm text-[var(--mut)]">
                          {data.reviews.length === 0
                            ? 'هنوز نظری برای این مرکز ثبت نشده است. نظر تنها پس از تکمیل نوبت ثبت می‌شود.'
                            : 'نظری مطابق فیلترهای انتخاب‌شده یافت نشد.'}
                        </div>
                      ) : (
                        <div className="divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--card)]">
                          {filteredReviews.map(renderReviewRow)}
                        </div>
                      )}
                    </section>
                  )}

                  {/* TAB: LOCATION & HOURS */}
                  {tab === 'location' && (
                    <section className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                        <div className="md:col-span-6 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
                              <Clock className="h-4 w-4 text-[#14723B] dark:text-[#5BE08F]" />
                              <span>ساعات فعالیت هفتگی</span>
                            </h3>
                            {openStatus && (
                              <span
                                className={`text-xs font-bold ${
                                  openStatus.isOpen ? 'text-[#14723B] dark:text-[#5BE08F]' : 'text-[var(--mut)]'
                                }`}
                              >
                                {openStatus.label}
                              </span>
                            )}
                          </div>

                          <div className="divide-y divide-[var(--line)] text-xs">
                            {WEEKDAYS_FA.map((dayName, idx) => {
                              const wh = data.workingHours.find((w) => w.weekday === idx);
                              const isToday = openStatus?.todayWeekday === idx;
                              const isClosedToday = isToday && data.todayClosedOverride;
                              return (
                                <div
                                  key={dayName}
                                  className={`flex items-center justify-between py-2.5 ${
                                    isToday ? 'font-bold text-[var(--ink)]' : 'text-[var(--mut)]'
                                  }`}
                                >
                                  <span className="flex items-center gap-1.5">
                                    <span>{dayName}</span>
                                    {isToday && (
                                      <span className="text-[11px] text-[#14723B] dark:text-[#5BE08F]">(امروز)</span>
                                    )}
                                  </span>
                                  <span className="tabular-nums">
                                    {isClosedToday
                                      ? 'تعطیل (اعلام مرکز)'
                                      : !wh || wh.isOff
                                      ? 'تعطیل'
                                      : `${toPersianDigits(wh.startTime)} تا ${toPersianDigits(wh.endTime)}`}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="md:col-span-6 space-y-4">
                          <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
                            <div className="flex items-start gap-2.5 text-sm text-[var(--ink)]">
                              <MapPin className="h-4 w-4 text-[#14723B] dark:text-[#5BE08F] shrink-0 mt-1" />
                              <div className="space-y-1">
                                <div className="font-bold">{data.provider.neighborhood}</div>
                                <p className="text-xs leading-6 text-[var(--mut)]">
                                  {data.provider.address || 'آدرس دقیق پس از تأیید رزرو برای مراجعه‌کننده ارسال می‌شود.'}
                                </p>
                              </div>
                            </div>

                            <div className="divide-y divide-[var(--line)] border-t border-[var(--line)] pt-2 text-xs">
                              <div className="flex items-center justify-between py-2.5">
                                <span className="text-[var(--mut)]">سیاست لغو رایگان</span>
                                <span className="font-semibold text-[var(--ink)] tabular-nums">
                                  تا {toPersianDigits(data.provider.cancelPolicyHours)} ساعت قبل
                                </span>
                              </div>
                              {data.provider.supportsAtCustomer && (
                                <div className="flex items-center justify-between py-2.5">
                                  <span className="text-[var(--mut)]">اعزام به محل مشتری</span>
                                  <span className="font-semibold text-[#14723B] dark:text-[#5BE08F]">فعال</span>
                                </div>
                              )}
                            </div>

                            {renderContactReveal()}
                          </div>

                          {upcomingPromos.length > 0 && (
                            <div className="rounded-2xl bg-[var(--bg-soft)] p-4 space-y-2.5">
                              <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink)]">
                                <Calendar className="h-4 w-4 text-[#14723B] dark:text-[#5BE08F]" />
                                <span>روزهای دارای تخفیف</span>
                              </div>
                              <ul className="space-y-1.5 text-xs text-[var(--mut)]">
                                {upcomingPromos.map((p) => (
                                  <li key={`loc-${p.date}`} className="flex items-center justify-between gap-2">
                                    <span>
                                      {formatJalaliShortDay(p.date)} · {p.title}
                                    </span>
                                    <span className="font-bold text-[#14723B] dark:text-[#5BE08F] tabular-nums shrink-0">
                                      {toPersianDigits(p.discountPct)}٪
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>

                      <TehranMap
                        center={data.provider.location}
                        radiusKm={10}
                        providers={[data.provider]}
                        serviceAreaOverlay={data.serviceArea}
                        heightClass="h-[360px]"
                      />
                    </section>
                  )}
                        </div>
                      ),
                    }}
                  />
                </div>

                {/* Sticky Desktop Booking & Trust Rail */}
                {showStickyRail && (
                <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-20 space-y-4">
                  <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-6 space-y-5 shadow-[var(--shadow-sm)]">
                    <div className="space-y-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-xs text-[var(--mut)]">شروع تعرفه خدمات</span>
                        <span className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                          {minPrice !== null ? formatToman(minPrice) : 'توافقی'}
                        </span>
                      </div>

                      {openStatus && (
                        <div className="flex items-center gap-1.5 pt-1 text-xs">
                          <Clock
                            className={`h-3.5 w-3.5 shrink-0 ${
                              openStatus.isOpen ? 'text-[#14723B] dark:text-[#5BE08F]' : 'text-[var(--mut)]'
                            }`}
                          />
                          <span
                            className={`font-bold ${
                              openStatus.isOpen ? 'text-[#14723B] dark:text-[#5BE08F]' : 'text-[var(--ink)]'
                            }`}
                          >
                            {openStatus.label}
                          </span>
                          {openStatus.sublabel && (
                            <>
                              <span aria-hidden="true" className="text-[var(--mut)]">
                                ·
                              </span>
                              <span className="text-[var(--mut)] truncate">{openStatus.sublabel}</span>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartBooking(data.provider, data.provider.services[0])}
                      className="w-full rounded-xl bg-[#167D42] hover:bg-[#126836] dark:bg-[#3BD279] dark:hover:bg-[#4FDE8A] py-3.5 text-sm font-bold text-white dark:text-[#081A10] transition-colors shadow-sm"
                    >
                      رزرو نوبت آنلاین
                    </button>

                    <div className="divide-y divide-[var(--line)] border-y border-[var(--line)] text-xs">
                      <div className="flex items-center justify-between py-3">
                        <span className="text-[var(--mut)]">میانگین پاسخ‌گویی</span>
                        <span className="font-semibold text-[var(--ink)] tabular-nums">
                          حدود {toPersianDigits(responseTimeMin)} دقیقه
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-3">
                        <span className="text-[var(--mut)]">لغو رایگان</span>
                        <span className="font-semibold text-[var(--ink)] tabular-nums">
                          تا {toPersianDigits(data.provider.cancelPolicyHours)} ساعت قبل
                        </span>
                      </div>
                      {data.provider.cashbackPct && data.provider.cashbackPct > 0 ? (
                        <div className="flex items-center justify-between py-3">
                          <span className="inline-flex items-center gap-1.5 text-[var(--mut)]">
                            <Gift className="h-3.5 w-3.5 text-[#14723B] dark:text-[#5BE08F]" />
                            پاداش آراسته‌کلاب
                          </span>
                          <span className="font-bold text-[#14723B] dark:text-[#5BE08F] tabular-nums">
                            {toPersianDigits(data.provider.cashbackPct)}٪ امتیاز
                          </span>
                        </div>
                      ) : null}
                      {staffList.length > 0 && (
                        <div className="flex items-center justify-between py-3">
                          <span className="inline-flex items-center gap-1.5 text-[var(--mut)]">
                            <Users className="h-3.5 w-3.5" />
                            متخصصان فعال
                          </span>
                          <button
                            type="button"
                            onClick={() => setTab('staff')}
                            className="font-bold text-[#14723B] dark:text-[#5BE08F] hover:underline tabular-nums"
                          >
                            {toPersianDigits(staffList.length)} نفر
                          </button>
                        </div>
                      )}
                    </div>

                    {renderContactReveal()}

                    {safeLinks.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {safeLinks.map((link) => (
                          <a
                            key={link.kind}
                            href={link.safeHref}
                            target="_blank"
                            rel="noopener noreferrer nofollow ugc"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface)] transition-colors whitespace-nowrap"
                          >
                            <ExternalLink className="h-3.5 w-3.5 text-[var(--mut)]" />
                            <span>{getExternalLinkLabel(link.kind)}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-start gap-2.5 px-2 text-[11px] leading-5 text-[var(--mut)]">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#14723B] dark:text-[#5BE08F] mt-0.5" />
                    <span>
                      تمامی نظرات منتشرشده مربوط به مراجعان واقعی با نوبت تکمیل‌شده است و یادآوری پیامکی یک روز قبل از
                      نوبت ارسال می‌شود.
                    </span>
                  </div>
                </aside>
                )}
              </div>
              )}

              {bottomBlocks.length > 0 && (
                <div className="px-4 sm:px-6 md:px-0">
                  <StudioGlobalPartRenderer
                    blocks={bottomBlocks}
                    studio={studio}
                    dynamicContext={provCtx}
                    viewer={viewer}
                    pageKey="tpl:provider_profile"
                    onAction={handleModalStudioAction}
                  />
                </div>
              )}
            </main>
          )}

          {/* Mobile Sticky Bottom Booking Bar (only sticky bar on mobile) */}
          {data && !loading && (
            <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-[68px] border-t border-[var(--line)] bg-[var(--card)]/95 px-4 backdrop-blur-md">
              <div className="flex h-full items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] text-[var(--mut)]">شروع تعرفه خدمات</div>
                  <div className="text-sm font-extrabold text-[var(--ink)] tabular-nums">
                    {minPrice !== null ? formatToman(minPrice) : 'توافقی'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onStartBooking(data.provider, data.provider.services[0])}
                  className="rounded-xl bg-[#167D42] hover:bg-[#126836] dark:bg-[#3BD279] dark:text-[#081A10] px-6 py-3 text-sm font-bold text-white whitespace-nowrap shrink-0"
                >
                  رزرو نوبت آنلاین
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {storyViewerIndex !== null && data?.stories?.[storyViewerIndex] && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-0 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="نمایش استوری"
          onClick={() => setStoryViewerIndex(null)}
        >
          <div className="relative h-full w-full max-w-md overflow-hidden bg-[#111] sm:h-[min(760px,calc(100vh-40px))] sm:rounded-3xl" onClick={(event) => event.stopPropagation()}>
            <div className="absolute inset-x-3 top-3 z-20 flex gap-1.5">
              {(data.stories || []).map((story, index) => (
                <span key={story.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
                  <span
                    className="block h-full rounded-full bg-white transition-[width] duration-75"
                    style={{ width: index < storyViewerIndex ? '100%' : index === storyViewerIndex ? `${storyProgress}%` : '0%' }}
                  />
                </span>
              ))}
            </div>
            <div className="absolute inset-x-4 top-7 z-20 flex items-center justify-between gap-3 text-white">
              <button
                type="button"
                onClick={() => setStoryViewerIndex(null)}
                className="flex min-w-0 items-center gap-2 rounded-full bg-black/35 px-2 py-1.5 text-start backdrop-blur-sm"
                aria-label="رفتن به پروفایل سرویس‌دهنده"
              >
                <img src={data.provider.avatarUrl} alt="" className="h-8 w-8 rounded-full border border-white/60 object-cover" />
                <span className="max-w-[190px] truncate text-xs font-extrabold">{data.provider.displayName}</span>
              </button>
              <button type="button" onClick={() => setStoryViewerIndex(null)} aria-label="بستن استوری" className="flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            {data.stories[storyViewerIndex].mediaKind === 'video' ? (
              <video src={data.stories[storyViewerIndex].imageUrl} autoPlay muted playsInline className="h-full w-full object-cover" />
            ) : (
              <img src={data.stories[storyViewerIndex].imageUrl} alt={data.stories[storyViewerIndex].title} className="h-full w-full object-cover" />
            )}

            <button
              type="button"
              aria-label="استوری قبلی"
              onClick={() => setStoryViewerIndex((current) => (current === null ? null : current > 0 ? current - 1 : null))}
              className="absolute end-3 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
            <button
              type="button"
              aria-label="استوری بعدی"
              onClick={() => setStoryViewerIndex((current) => (current === null ? null : current + 1 < (data.stories || []).length ? current + 1 : null))}
              className="absolute start-3 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>

            <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-5 pt-20 text-white">
              <button type="button" onClick={() => setStoryViewerIndex(null)} className="text-start">
                <div className="text-base font-extrabold">{data.stories[storyViewerIndex].title}</div>
                {data.stories[storyViewerIndex].caption && <p className="mt-1 text-xs leading-6 text-white/80">{data.stories[storyViewerIndex].caption}</p>}
                <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-[#99F6E4]">مشاهده پروفایل {data.provider.displayName} <ArrowRight className="h-3.5 w-3.5" /></span>
              </button>
            </div>
          </div>
        </div>
      )}

      {lightbox && (
        <MediaLightbox
          items={lightbox.items}
          index={lightbox.index}
          onClose={() => setLightbox(null)}
          onChangeIndex={(next) => setLightbox((prev) => (prev ? { ...prev, index: next } : null))}
          onSelectStaff={openSpecialist}
          onBookService={handleBookByIds}
        />
      )}
    </div>
  );
}
