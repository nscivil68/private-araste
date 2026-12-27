import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Briefcase,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Paintbrush,
  Palette,
  Puzzle,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { downloadProjectZip } from '../lib/exportProjectZip';
import { type AdminOverviewPayload } from '../lib/studioHelpers';
import { toPersianDigits } from '../shared/fa';
import type { User } from '../shared/types';
import { BookingInspectModal, DeveloperOverviewHub } from './DeveloperCommandCenter';
import {
  StudioAudiencePanel,
  StudioObservabilityPanel,
  StudioOperationsPanel,
  StudioSettingsPanel,
} from './StudioAudienceAndLogsPanels';
import {
  StudioAppearancePanel,
  StudioFeaturesPanel,
  StudioFinancePanel,
  StudioPagesPanel,
  StudioPlansPanel,
} from './StudioBusinessPanels';
import { StudioBrandLogo } from './StudioBrandLogo';
import { StudioPageBuilder } from './StudioPageBuilder';

export type StudioSection =
  | 'overview'
  | 'builder'
  | 'pages'
  | 'appearance'
  | 'features'
  | 'plans'
  | 'finance'
  | 'audience'
  | 'operations'
  | 'ads'
  | 'logs'
  | 'settings';

interface AdminDashboardViewProps {
  user: User | null;
  isDark?: boolean;
  initialSection?: StudioSection;
  initialBuilderTarget?: string;
  onToggleTheme?: () => void;
  onSwitchToCustomer?: () => void;
  onSwitchToProvider?: () => void;
  onOpenCustomPage?: (slug: string) => void;
  onPreviewTarget?: (target: string) => void;
  onLogout?: () => void;
  onRequireAuth: () => void;
  onCmsPublished: () => void;
}

const SECTION_TITLES: Record<StudioSection, string> = {
  overview: 'پیشخوان و سلامت سیستم',
  builder: 'صفحه‌ساز بصری',
  pages: 'صفحات و منوها',
  appearance: 'ظاهر و رنگ‌بندی',
  features: 'افزونه‌ها و امکانات',
  plans: 'پلن‌ها و قیمت اشتراک',
  finance: 'مدیریت مالی و کمیسیون',
  audience: 'مخاطبان و کاربران',
  operations: 'مراکز، فروشگاه و رزروها',
  ads: 'تبلیغات و تعرفه‌ها',
  logs: 'لاگ‌ها، خطاها و عملکرد',
  settings: 'تنظیمات و خروجی',
};

export function AdminDashboardView({
  user,
  isDark = false,
  initialSection,
  initialBuilderTarget,
  onToggleTheme,
  onSwitchToCustomer,
  onSwitchToProvider,
  onOpenCustomPage,
  onPreviewTarget,
  onLogout,
  onRequireAuth,
  onCmsPublished,
}: AdminDashboardViewProps) {
  const [section, setSection] = useState<StudioSection>(initialSection || 'overview');
  const [builderTarget, setBuilderTarget] = useState<string>(initialBuilderTarget || 'home');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [exportingZip, setExportingZip] = useState(false);
  const [inspectedBookingId, setInspectedBookingId] = useState<string | null>(null);

  const handleSuccess = useCallback((text: string) => setNotice({ type: 'ok', text }), []);
  const handleError = useCallback((text: string) => setNotice({ type: 'err', text }), []);

  const loadAdmin = useCallback(
    (refreshHome = false) => {
      if (!user) return;
      apiFetch<AdminOverviewPayload>('/admin/overview')
        .then((res) => {
          setData(res);
          setLoadError(null);
          if (refreshHome) onCmsPublished();
        })
        .catch((err) => {
          setLoadError(err instanceof Error ? err.message : 'خطا در دریافت اطلاعات استودیو');
        });
    },
    [user, onCmsPublished]
  );

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  useEffect(() => {
    if (initialSection) setSection(initialSection);
    if (initialBuilderTarget) setBuilderTarget(initialBuilderTarget);
  }, [initialSection, initialBuilderTarget]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const hasAdminRole = user?.roles.some((r) => ['admin', 'support', 'finance', 'content_editor'].includes(r));

  if (!user || !hasAdminRole) {
    return (
      <div className="studio-workspace min-h-[70vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--studio-soft)] text-[var(--studio-ink)]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-extrabold text-[var(--ink)]">استودیو مدیریت آراسته</h1>
          <p className="text-xs sm:text-sm text-[var(--mut)] leading-relaxed">
            برای دسترسی به صفحه‌ساز بصری، قیمت‌گذاری اشتراک‌ها، مدیریت مالی، مخاطبان و لاگ‌های خطا با حساب مدیر وارد شوید.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[var(--primary)] px-6 text-xs sm:text-sm font-bold text-white"
          >
            ورود به حساب مدیریت
          </button>
        </div>
      </div>
    );
  }

  const navigateTo = (next: StudioSection) => {
    setSection(next);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openInBuilder = (targetId: string) => {
    setBuilderTarget(targetId);
    navigateTo('builder');
  };

  const handlePreviewLive = (target: 'home' | string) => {
    if (onPreviewTarget) {
      onPreviewTarget(target);
    } else if (target === 'home') {
      onSwitchToCustomer?.();
    } else if (onOpenCustomPage) {
      onOpenCustomPage(target);
    } else {
      onSwitchToCustomer?.();
    }
  };

  const handleDownloadZip = async () => {
    setExportingZip(true);
    try {
      await downloadProjectZip();
      setNotice({
        type: 'ok',
        text: 'درخواست دانلود فایل زیپ پروژه (arasteh-project.zip) ارسال شد. اگر پیش‌نمایش دانلود خودکار را مسدود کرد، صفحه را در تب جدید مرورگر باز کنید.',
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در دانلود پروژه' });
    } finally {
      setExportingZip(false);
    }
  };

  const pendingProductsCount = data ? data.products.filter((p) => p.status === 'pending_review').length : 0;
  const totalErrors = data ? data.kpis.errorLogsCount + (data.kpis.smsFailedCount || 0) : 0;
  const opsBadgeCount = data
    ? (data.kpis.pendingVerifications || 0) +
      pendingProductsCount +
      (data.bookingStats?.pending || 0) +
      (data.kpis.pendingSubmissionsCount || 0)
    : 0;

  const navGroups: {
    heading: string;
    items: { id: StudioSection; label: string; icon: typeof LayoutDashboard; count?: number; alert?: boolean }[];
  }[] = [
    {
      heading: 'نمای کلی',
      items: [{ id: 'overview', label: 'پیشخوان و سلامت', icon: LayoutDashboard }],
    },
    {
      heading: 'طراحی و ساخت',
      items: [
        { id: 'builder', label: 'صفحه‌ساز بصری', icon: Paintbrush },
        { id: 'pages', label: 'صفحات و منوها', icon: FileText, count: data?.customPages.length },
        { id: 'appearance', label: 'ظاهر و رنگ‌بندی', icon: Palette },
        { id: 'features', label: 'افزونه‌ها و امکانات', icon: Puzzle },
      ],
    },
    {
      heading: 'مالی و درآمد',
      items: [
        {
          id: 'plans',
          label: 'پلن‌ها و اشتراک‌ها',
          icon: CreditCard,
          count: data?.kpis.expiringSoonSubscriptions || undefined,
          alert: (data?.kpis.expiringSoonSubscriptions || 0) > 0,
        },
        { id: 'finance', label: 'مدیریت مالی و کمیسیون', icon: Wallet },
      ],
    },
    {
      heading: 'مخاطبان و عملیات',
      items: [
        { id: 'audience', label: 'مخاطبان و کاربران', icon: Users, count: data?.kpis.activeUsers },
        {
          id: 'operations',
          label: 'پرونده، رزرو و متخصصان',
          icon: Briefcase,
          count: opsBadgeCount || undefined,
        },
        { id: 'ads', label: 'تبلیغات و تعرفه‌ها', icon: Megaphone },
      ],
    },
    {
      heading: 'فنی و عملکرد',
      items: [
        { id: 'logs', label: 'لاگ‌ها و خطاها', icon: Activity, count: totalErrors || undefined, alert: totalErrors > 0 },
        { id: 'settings', label: 'تنظیمات و خروجی', icon: Settings },
      ],
    },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-4 border-b border-[var(--line)] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <StudioBrandLogo
            theme={{ ...(data?.studio.theme || {}), logoMode: 'logo_only', logoHeightPx: 34 }}
            isDark={isDark}
            compact
          />
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-[var(--ink)] truncate">
              استودیو {data?.studio.theme.brandName?.trim() || 'آراسته'}
            </div>
            <div className="text-[10px] text-[var(--mut)] truncate">مرکز طراحی و مدیریت</div>
          </div>
        </div>
        <button type="button" onClick={() => setDrawerOpen(false)} className="lg:hidden p-1.5 text-[var(--mut)]">
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.heading} className="space-y-1">
            <div className="px-2.5 pb-1 text-[11px] font-semibold text-[var(--mut)]">{group.heading}</div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--studio-soft)] text-[var(--studio-ink)] font-bold'
                      : 'text-[var(--ink)]/80 hover:bg-[var(--surface)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== undefined && item.count > 0 && (
                    <span className={`text-[11px] tabular-nums shrink-0 ${item.alert ? 'text-red-600 font-extrabold' : 'text-[var(--mut)]'}`}>
                      {toPersianDigits(item.count)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-[var(--line)] p-3 space-y-1 text-xs shrink-0">
        {onSwitchToCustomer && (
          <button type="button" onClick={onSwitchToCustomer} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 font-medium text-[var(--ink)] hover:bg-[var(--surface)]">
            <ExternalLink className="h-4 w-4 text-[var(--mut)]" />
            <span>مشاهده سایت مشتری</span>
          </button>
        )}
        {onSwitchToProvider && (
          <button type="button" onClick={onSwitchToProvider} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 font-medium text-[var(--ink)] hover:bg-[var(--surface)]">
            <Briefcase className="h-4 w-4 text-[var(--mut)]" />
            <span>پنل سرویس‌دهنده</span>
          </button>
        )}
        <div className="flex items-center gap-1 pt-1">
          {onToggleTheme && (
            <button type="button" onClick={onToggleTheme} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] py-2 text-[11px] font-semibold text-[var(--ink)] hover:bg-[var(--surface)]">
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{isDark ? 'تم روشن' : 'تم تیره'}</span>
            </button>
          )}
          {onLogout && (
            <button type="button" onClick={onLogout} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] py-2 text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30">
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  const callbacks = {
    onSuccess: handleSuccess,
    onError: handleError,
    onRefresh: loadAdmin,
  };

  // Full-viewport distraction-free Elementor workspace
  if (section === 'builder' && data) {
    return (
      <div className="fixed inset-0 z-40 studio-workspace bg-[var(--bg)] text-[var(--ink)] flex flex-col overflow-hidden">
        <StudioPageBuilder
          cmsHome={data.cmsHome}
          customPages={data.customPages}
          studio={data.studio}
          initialTarget={builderTarget}
          isDark={isDark}
          onToggleTheme={onToggleTheme}
          onExitBuilder={() => navigateTo('overview')}
          onPublished={(msg) => {
            setNotice({ type: 'ok', text: msg });
            loadAdmin(true);
          }}
          onNotice={(msg) => setNotice({ type: 'ok', text: msg })}
          onError={(msg) => setNotice({ type: 'err', text: msg })}
          onPreviewLive={handlePreviewLive}
          onPageCreated={(pg) => setBuilderTarget(pg.id)}
          onStudioChanged={(refreshHome) => loadAdmin(Boolean(refreshHome))}
        />
        {notice && (
          <div className="fixed bottom-4 inset-x-4 z-50 flex justify-center pointer-events-none">
            <div
              className={`pointer-events-auto max-w-lg rounded-xl border px-4 py-2.5 text-xs font-bold shadow-xl flex items-center gap-3 ${
                notice.type === 'ok'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200'
                  : 'border-red-300 bg-red-50 text-red-900 dark:border-red-700 dark:bg-red-950 dark:text-red-200'
              }`}
            >
              <span>{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)} className="shrink-0">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="studio-workspace min-h-screen bg-[var(--bg)] text-[var(--ink)] flex pb-20 lg:pb-0">
      {/* Persistent RTL Desktop Sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 border-e border-[var(--line)] bg-[var(--card)] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-black/50" onClick={() => setDrawerOpen(false)}>
          <aside className="w-[272px] max-w-[85vw] h-full bg-[var(--card)] shadow-xl" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Top Bar (non-sticky on mobile to keep <= 15% sticky cap) */}
        <header className="relative lg:sticky lg:top-0 z-30 flex h-14 lg:h-16 items-center justify-between gap-4 border-b border-[var(--line)] bg-[var(--card)]/95 backdrop-blur-md px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="باز کردن منوی استودیو"
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ink)]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 text-xs sm:text-sm font-extrabold text-[var(--ink)] truncate">
              <span className="hidden sm:inline text-[var(--mut)] font-medium">استودیو آراسته / </span>
              <span>{SECTION_TITLES[section]}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {section !== 'builder' && (
              <button
                type="button"
                onClick={() => openInBuilder('home')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 text-xs font-bold text-white hover:bg-[var(--acc-deep)] whitespace-nowrap"
              >
                <Paintbrush className="h-3.5 w-3.5" />
                <span>باز کردن صفحه‌ساز</span>
              </button>
            )}
          </div>
        </header>

        <main className={`flex-1 w-full mx-auto px-4 lg:px-6 py-5 space-y-5 ${section === 'builder' ? 'max-w-[1600px]' : 'max-w-7xl'}`}>
          {notice && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
                notice.type === 'ok'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300'
              }`}
            >
              <span>{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)}><X className="h-3.5 w-3.5" /></button>
            </div>
          )}

          {loadError && !data ? (
            <div className="rounded-xl border border-red-300 bg-[var(--card)] p-8 text-center space-y-3">
              <p className="text-sm font-bold text-red-600">{loadError}</p>
              <button type="button" onClick={() => loadAdmin()} className="rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white">تلاش مجدد</button>
            </div>
          ) : !data ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-24 rounded-xl snapp-shimmer" />
              ))}
            </div>
          ) : (
            <>
              {/* OVERVIEW DASHBOARD */}
              {section === 'overview' && (
                <DeveloperOverviewHub
                  data={data}
                  user={user}
                  exportingZip={exportingZip}
                  onDownloadZip={handleDownloadZip}
                  onNavigate={navigateTo}
                  onOpenBuilder={openInBuilder}
                  onSuccess={handleSuccess}
                  onError={handleError}
                  onRefresh={loadAdmin}
                  onInspectBooking={(id) => setInspectedBookingId(id)}
                />
              )}

              {section === 'pages' && (
                <StudioPagesPanel
                  data={data}
                  onOpenInBuilder={openInBuilder}
                  onPreviewPage={(slug) => handlePreviewLive(slug)}
                  {...callbacks}
                />
              )}

              {section === 'appearance' && <StudioAppearancePanel data={data} {...callbacks} />}
              {section === 'features' && <StudioFeaturesPanel data={data} {...callbacks} />}
              {section === 'plans' && <StudioPlansPanel data={data} {...callbacks} />}
              {section === 'finance' && <StudioFinancePanel data={data} {...callbacks} />}
              {section === 'audience' && <StudioAudiencePanel data={data} currentUser={user} {...callbacks} />}
              {section === 'operations' && (
                <StudioOperationsPanel
                  data={data}
                  mode="operations"
                  onInspectBooking={(id) => setInspectedBookingId(id)}
                  {...callbacks}
                />
              )}
              {section === 'ads' && <StudioOperationsPanel data={data} mode="ads" {...callbacks} />}
              {section === 'logs' && <StudioObservabilityPanel data={data} {...callbacks} />}
              {section === 'settings' && <StudioSettingsPanel data={data} {...callbacks} />}
            </>
          )}
        </main>
      </div>

      <BookingInspectModal
        bookingId={inspectedBookingId}
        onClose={() => setInspectedBookingId(null)}
        onStatusUpdated={() => loadAdmin()}
        onSuccess={handleSuccess}
        onError={handleError}
      />

      {/* Compact Mobile Bottom Nav */}
      <nav className="fixed bottom-0 inset-x-0 z-30 lg:hidden grid grid-cols-4 h-[58px] border-t border-[var(--line)] bg-[var(--card)]/96 backdrop-blur-md pb-safe text-[11px] font-bold">
        {[
          { id: 'overview', label: 'پیشخوان', icon: LayoutDashboard },
          { id: 'builder', label: 'صفحه‌ساز', icon: Paintbrush },
          { id: 'finance', label: 'مالی', icon: Wallet },
          { id: 'logs', label: 'لاگ‌ها', icon: Activity },
        ].map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id as StudioSection)}
              className={`flex flex-col items-center justify-center gap-0.5 ${active ? 'text-[var(--studio-ink)]' : 'text-[var(--mut)]'}`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
