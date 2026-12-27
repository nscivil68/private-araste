import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Briefcase,
  Calendar,
  CalendarPlus,
  CreditCard,
  Gift,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  Moon,
  Package,
  PackagePlus,
  ShieldCheck,
  Store,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { triggerTapHaptic } from '../lib/feedback';
import { getDefaultAvatarUrl } from '../shared/avatars';
import { toPersianDigits, VERIFICATION_STATUS_LABEL } from '../shared/fa';
import type { User, VerificationStatus } from '../shared/types';
import { ProBadge3D } from './ArastehIcons3D';

export type ProviderSection =
  | 'overview'
  | 'calendar'
  | 'marketing'
  | 'reception'
  | 'inventory'
  | 'accounting'
  | 'crm'
  | 'loyalty'
  | 'operations'
  | 'services'
  | 'area'
  | 'portfolio'
  | 'ads'
  | 'billing'
  | 'seller'
  | 'staff_overview'
  | 'staff_earnings'
  | 'staff_bookings'
  | 'staff_inventory';

export interface ProviderShellSummary {
  businessName: string;
  avatarUrl?: string;
  roleLabel: string;
  pendingCount: number;
  todayCount: number;
  recallCount: number;
  lowStockCount: number;
  inquiriesCount: number;
  loyaltyAlertCount?: number;
  verificationStatus?: VerificationStatus;
}

interface NavItemDef {
  id: ProviderSection;
  label: string;
  icon: typeof LayoutDashboard;
  badgeKey?: 'pending' | 'today' | 'recall' | 'lowStock' | 'inquiries' | 'loyalty';
  accent?: 'ai';
}

const PROVIDER_NAV_GROUPS: { title: string; items: NavItemDef[] }[] = [
  {
    title: 'عملیات روزانه',
    items: [
      { id: 'overview', label: 'میز کار و نوبت‌ها', icon: LayoutDashboard, badgeKey: 'pending' },
      { id: 'reception', label: 'پذیرش و نوبت حضوری', icon: CalendarPlus },
      { id: 'calendar', label: 'تقویم، ساعات و تخفیف', icon: Calendar },
      { id: 'inventory', label: 'انبارداری و مصرف مواد', icon: Package, badgeKey: 'lowStock' },
      { id: 'accounting', label: 'حسابداری و حقوق', icon: Wallet },
    ],
  },
  {
    title: 'مشتریان و رشد',
    items: [
      { id: 'crm', label: 'باشگاه مشتریان و یادآور', icon: Users, badgeKey: 'recall' },
      { id: 'loyalty', label: 'وفاداری، تولد و صف', icon: Gift, badgeKey: 'loyalty' },
      { id: 'marketing', label: 'مارکتینگ هوشمند', icon: Megaphone, accent: 'ai' },
      { id: 'ads', label: 'گزارش تبلیغات', icon: BarChart3 },
    ],
  },
  {
    title: 'تنظیمات مرکز',
    items: [
      { id: 'services', label: 'خدمات و تعرفه‌ها', icon: Briefcase },
      { id: 'operations', label: 'پرسنل، پکیج و شیفت', icon: Layers },
      { id: 'area', label: 'محدوده اعزام سیار', icon: MapPin },
      { id: 'portfolio', label: 'گالری نمونه‌کار', icon: ImageIcon },
      { id: 'billing', label: 'اشتراک آراسته‌پرو', icon: CreditCard },
    ],
  },
];

const STAFF_NAV_ITEMS: NavItemDef[] = [
  { id: 'staff_overview', label: 'عملکرد و درآمد من', icon: LayoutDashboard },
  { id: 'staff_earnings', label: 'فیش حقوقی و پرداخت‌ها', icon: Wallet },
  { id: 'staff_bookings', label: 'نوبت‌های من', icon: Calendar, badgeKey: 'today' },
  { id: 'staff_inventory', label: 'برداشت از انبار', icon: Package },
];

const STAFF_MOBILE_TABS: { id: ProviderSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'staff_overview', label: 'عملکرد', icon: LayoutDashboard },
  { id: 'staff_earnings', label: 'درآمد و فیش', icon: Wallet },
  { id: 'staff_bookings', label: 'نوبت‌ها', icon: Calendar },
  { id: 'staff_inventory', label: 'انبار', icon: Package },
];

const SECTION_TITLE: Record<ProviderSection, string> = {
  overview: 'میز کار و نوبت‌ها',
  reception: 'پذیرش و نوبت حضوری',
  calendar: 'تقویم، ساعات و تخفیف',
  inventory: 'انبارداری و مصرف مواد',
  accounting: 'حسابداری، حقوق و صندوق',
  crm: 'باشگاه مشتریان و یادآور',
  loyalty: 'وفاداری، تولد و صف انتظار',
  marketing: 'مارکتینگ و برندینگ',
  ads: 'گزارش تبلیغات',
  services: 'خدمات و تعرفه‌ها',
  operations: 'پرسنل، پکیج و شیفت',
  area: 'محدوده اعزام سیار',
  portfolio: 'گالری نمونه‌کار',
  billing: 'اشتراک و پروموشن',
  seller: 'پنل فروشگاه من',
  staff_overview: 'پروفایل و عملکرد من',
  staff_earnings: 'فیش حقوقی و پرداخت‌ها',
  staff_bookings: 'نوبت‌های من',
  staff_inventory: 'برداشت از انبار',
};

interface ProviderWorkspaceShellProps {
  user: User;
  isDark: boolean;
  section: ProviderSection;
  summary: ProviderShellSummary;
  onSectionChange: (next: ProviderSection) => void;
  onToggleTheme: () => void;
  onSwitchToCustomer: () => void;
  onSwitchToAdmin?: () => void;
  onLogout: () => void;
  children: ReactNode;
}

export function ProviderWorkspaceShell({
  user,
  isDark,
  section,
  summary,
  onSectionChange,
  onToggleTheme,
  onSwitchToCustomer,
  onSwitchToAdmin,
  onLogout,
  children,
}: ProviderWorkspaceShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isProviderOwnerOrAdmin =
    user.roles.includes('provider_owner') || user.roles.includes('admin');
  const isSellerOrAdmin = user.roles.includes('seller') || user.roles.includes('admin');
  const isStaffOnly =
    user.roles.includes('provider_staff') &&
    !isProviderOwnerOrAdmin &&
    !user.roles.includes('seller');
  const isSellerOnly = isSellerOrAdmin && !isProviderOwnerOrAdmin && !isStaffOnly;
  const canSwitchAdmin = Boolean(onSwitchToAdmin && user.roles.includes('admin'));

  const defaultSection: ProviderSection = isStaffOnly
    ? 'staff_overview'
    : isSellerOnly
    ? 'seller'
    : 'overview';
  const avatar = summary.avatarUrl || user.avatarUrl || getDefaultAvatarUrl(user.gender);
  const businessTitle =
    summary.businessName ||
    (isStaffOnly
      ? 'پروفایل متخصص'
      : isSellerOnly
      ? 'فروشگاه من در آراسته'
      : 'مرکز خدمات آراسته');
  const roleFallback = isStaffOnly
    ? 'متخصص سرویس‌دهنده'
    : isSellerOnly
    ? 'پنل فروشنده'
    : 'پنل سرویس‌دهنده';

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const getBadgeCount = (key?: NavItemDef['badgeKey']): number => {
    if (key === 'pending') return summary.pendingCount;
    if (key === 'today') return summary.todayCount;
    if (key === 'recall') return summary.recallCount;
    if (key === 'lowStock') return summary.lowStockCount;
    if (key === 'inquiries') return summary.inquiriesCount;
    if (key === 'loyalty') return summary.loyaltyAlertCount || 0;
    return 0;
  };

  const selectSection = (next: ProviderSection) => {
    triggerTapHaptic(8);
    setDrawerOpen(false);
    onSectionChange(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToSellerBlock = (elementId: string) => {
    triggerTapHaptic(8);
    setDrawerOpen(false);
    onSectionChange('seller');
    window.setTimeout(() => {
      const el = document.getElementById(elementId);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const renderNavGroups = () => (
    <div className="space-y-5">
      {isStaffOnly && (
        <div className="space-y-1">
          <div className="px-3 pb-1 text-[11px] font-bold text-[var(--mut)]">پروفایل اختصاصی من</div>
          {STAFF_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            const count = getBadgeCount(item.badgeKey);
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => selectSection(item.id)}
                className={`flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--primary)] text-white shadow-sm'
                    : 'text-[var(--ink)] hover:bg-[var(--surface)]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    className={`h-[17px] w-[17px] shrink-0 ${
                      active ? 'text-white' : 'text-[var(--mut)]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {count > 0 && (
                  <span
                    className={`inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-md px-1.5 text-[10px] font-extrabold tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[var(--surface)] text-[var(--ink)]'
                    }`}
                  >
                    {toPersianDigits(count)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {isProviderOwnerOrAdmin &&
        PROVIDER_NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1">
            <div className="px-3 pb-1 text-[11px] font-bold text-[var(--mut)]">{group.title}</div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              const count = getBadgeCount(item.badgeKey);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => selectSection(item.id)}
                  className={`flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                    active
                      ? item.accent === 'ai'
                        ? 'bg-[var(--ai)] text-white shadow-sm'
                        : 'bg-[var(--primary)] text-white shadow-sm'
                      : 'text-[var(--ink)] hover:bg-[var(--surface)]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-[17px] w-[17px] shrink-0 ${
                        active
                          ? 'text-white'
                          : item.accent === 'ai'
                          ? 'text-[var(--ai)]'
                          : 'text-[var(--mut)]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {count > 0 && (
                    <span
                      className={`inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-md px-1.5 text-[10px] font-extrabold tabular-nums ${
                        active
                          ? 'bg-white/20 text-white'
                          : item.badgeKey === 'pending'
                          ? 'bg-[var(--status-warn-bg)] text-[var(--status-warn-ink)]'
                          : 'bg-[var(--surface)] text-[var(--ink)]'
                      }`}
                    >
                      {toPersianDigits(count)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}

      {!isStaffOnly && isSellerOrAdmin && (
        <div className="space-y-1">
          <div className="px-3 pb-1 text-[11px] font-bold text-[var(--mut)]">فروشگاه و کالا</div>
          <button
            type="button"
            aria-current={section === 'seller' ? 'page' : undefined}
            onClick={() => selectSection('seller')}
            className={`flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
              section === 'seller'
                ? 'bg-[var(--primary)] text-white shadow-sm'
                : 'text-[var(--ink)] hover:bg-[var(--surface)]'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Store
                className={`h-[17px] w-[17px] shrink-0 ${
                  section === 'seller' ? 'text-white' : 'text-[var(--mut)]'
                }`}
              />
              <span className="truncate">مدیریت محصولات و فروش</span>
            </span>
            {summary.inquiriesCount > 0 && (
              <span
                className={`inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-md px-1.5 text-[10px] font-extrabold tabular-nums ${
                  section === 'seller'
                    ? 'bg-white/20 text-white'
                    : 'bg-[var(--status-warn-bg)] text-[var(--status-warn-ink)]'
                }`}
              >
                {toPersianDigits(summary.inquiriesCount)}
              </span>
            )}
          </button>
          {isSellerOnly && (
            <>
              <button
                type="button"
                onClick={() => scrollToSellerBlock('seller-add-form')}
                className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[var(--ink)] hover:bg-[var(--surface)] transition-colors whitespace-nowrap"
              >
                <PackagePlus className="h-[17px] w-[17px] shrink-0 text-[var(--mut)]" />
                <span>افزودن محصول جدید</span>
              </button>
              <button
                type="button"
                onClick={() => scrollToSellerBlock('seller-inquiries')}
                className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[var(--ink)] hover:bg-[var(--surface)] transition-colors whitespace-nowrap"
              >
                <Users className="h-[17px] w-[17px] shrink-0 text-[var(--mut)]" />
                <span>درخواست‌های خرید</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  const renderUtilityFooter = () => (
    <div className="space-y-1.5 border-t border-[var(--line)] p-3">
      {canSwitchAdmin && (
        <button
          type="button"
          onClick={() => {
            triggerTapHaptic(8);
            setDrawerOpen(false);
            onSwitchToAdmin?.();
          }}
          className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-xs font-bold text-[var(--ai)] hover:bg-[var(--status-ai-bg)] transition-colors whitespace-nowrap"
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>ورود به پنل مدیریت</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          triggerTapHaptic(8);
          setDrawerOpen(false);
          onSwitchToCustomer();
        }}
        className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 text-xs font-bold text-[var(--ink)] hover:border-[var(--pro)] transition-colors whitespace-nowrap"
      >
        <ArrowLeftRight className="h-4 w-4 shrink-0 text-[var(--pro-ink)]" />
        <span>تغییر به نمای مشتری</span>
      </button>
      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={() => {
            triggerTapHaptic(6);
            onToggleTheme();
          }}
          className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[var(--surface)] px-2.5 text-[11px] font-bold text-[var(--ink)] hover:opacity-90 transition-opacity whitespace-nowrap"
        >
          {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          <span>{isDark ? 'حالت روشن' : 'حالت تاریک'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            triggerTapHaptic(8);
            setDrawerOpen(false);
            onLogout();
          }}
          className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[var(--status-err-bg)] px-2.5 text-[11px] font-bold text-[var(--status-err-ink)] hover:opacity-90 transition-opacity whitespace-nowrap"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>خروج</span>
        </button>
      </div>
    </div>
  );

  const moreActive =
    drawerOpen ||
    (isProviderOwnerOrAdmin &&
      section !== 'overview' &&
      section !== 'calendar' &&
      section !== 'reception' &&
      section !== 'accounting');

  return (
    <div className="pro-workspace min-h-screen bg-[var(--bg)] text-[var(--ink)] lg:flex">
      {/* Desktop Persistent RTL Sidebar */}
      <aside
        aria-label={isStaffOnly ? 'منوی پروفایل متخصص' : 'منوی پنل سرویس‌دهنده'}
        className="print:hidden hidden lg:flex lg:w-[268px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen border-e border-[var(--line)] bg-[var(--card)]"
      >
        {/* Brand Row */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--line)] px-4">
          <button
            type="button"
            onClick={() => selectSection(defaultSection)}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <ProBadge3D className="h-9 w-9 text-[11px]" />
            <span className="text-lg font-extrabold tracking-tight text-[var(--ink)]">آراسته‌پرو</span>
          </button>
        </div>

        {/* Business Identity Strip */}
        <div className="flex items-center gap-3 border-b border-[var(--line)] bg-[var(--bg-soft)]/60 px-4 py-3.5">
          <img
            src={avatar}
            alt={businessTitle}
            referrerPolicy="no-referrer"
            className="h-11 w-11 rounded-xl border border-[var(--line)] object-cover shrink-0 bg-[var(--card)]"
          />
          <div className="min-w-0">
            <div className="truncate text-xs font-extrabold text-[var(--ink)]">{businessTitle}</div>
            <div className="mt-0.5 truncate text-[11px] text-[var(--pro-ink)] font-semibold">
              {summary.roleLabel || roleFallback}
            </div>
          </div>
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 no-scrollbar">{renderNavGroups()}</nav>

        {/* Workspace Utility Footer */}
        {renderUtilityFooter()}
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col pb-24 lg:pb-10 print:pb-0">
        {/* Top Bar (Non-sticky on mobile to respect <= 15% sticky cap; sticky contextual bar on desktop) */}
        <header className="print:hidden relative lg:sticky lg:top-0 z-30 border-b border-[var(--line)] bg-[var(--card)]/95 backdrop-blur-md">
          <div className="mx-auto flex h-14 lg:h-16 max-w-7xl items-center justify-between gap-6 px-4 lg:px-8">
            {/* Mobile/Tablet: Brand wordmark | Desktop: Contextual section breadcrumb */}
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => selectSection(defaultSection)}
                className="flex items-center gap-2 lg:hidden whitespace-nowrap shrink-0"
              >
                <ProBadge3D className="h-8 w-8 text-[10px]" />
                <span className="text-base font-extrabold tracking-tight text-[var(--ink)]">آراسته‌پرو</span>
              </button>
              <div className="hidden lg:flex min-w-0 items-center gap-2 text-sm">
                <span className="text-[var(--mut)] whitespace-nowrap">{businessTitle}</span>
                <span aria-hidden="true" className="text-[var(--line)]">/</span>
                <span className="font-extrabold text-[var(--ink)] truncate">{SECTION_TITLE[section]}</span>
              </div>
            </div>

            {/* Single Primary Action */}
            <div className="flex items-center gap-2 shrink-0">
              {isStaffOnly ? (
                <button
                  type="button"
                  onClick={() => selectSection('staff_inventory')}
                  className="hidden lg:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-white hover:bg-[var(--acc-deep)] transition-colors whitespace-nowrap shrink-0"
                >
                  <Package className="h-4 w-4" />
                  <span>ثبت برداشت انبار</span>
                </button>
              ) : isSellerOnly ? (
                <button
                  type="button"
                  onClick={() => scrollToSellerBlock('seller-add-form')}
                  className="hidden lg:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-white hover:bg-[var(--acc-deep)] transition-colors whitespace-nowrap shrink-0"
                >
                  <PackagePlus className="h-4 w-4" />
                  <span>ثبت محصول جدید</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => selectSection('reception')}
                  className="hidden lg:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-white hover:bg-[var(--acc-deep)] transition-colors whitespace-nowrap shrink-0"
                >
                  <CalendarPlus className="h-4 w-4" />
                  <span>ثبت نوبت حضوری</span>
                </button>
              )}

              <button
                type="button"
                aria-label="باز کردن منوی پنل سرویس‌دهنده"
                aria-expanded={drawerOpen}
                onClick={() => {
                  triggerTapHaptic(8);
                  setDrawerOpen(true);
                }}
                className="inline-flex lg:hidden min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 text-xs font-bold text-[var(--ink)] whitespace-nowrap shrink-0"
              >
                <Menu className="h-4 w-4 text-[var(--pro-ink)]" />
                <span>منو</span>
              </button>
            </div>
          </div>
        </header>

        {/* Active Workspace Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 lg:px-8 py-5 lg:py-6">{children}</main>
      </div>

      {/* Dedicated Partner Mobile/Tablet Bottom Navigation (Petrol-Teal, Distinct from Customer App) */}
      <div className="print:hidden fixed bottom-0 inset-x-0 z-30 lg:hidden bg-[var(--card)]/96 backdrop-blur-md border-t border-[var(--line)] snapp-bottom-shadow pb-safe overflow-visible">
        {isStaffOnly ? (
          <nav
            aria-label="ناوبری موبایل پروفایل متخصص"
            className="mx-auto grid max-w-lg grid-cols-4 items-center h-[62px] px-1"
          >
            {STAFF_MOBILE_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = !drawerOpen && section === tab.id;
              return (
                <motion.button
                  key={tab.id}
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => selectSection(tab.id)}
                  className="flex h-full min-w-[44px] flex-col items-center justify-center gap-1"
                >
                  <span className="relative flex h-8 w-14 items-center justify-center">
                    {active && (
                      <motion.span
                        layoutId="proNavActivePill"
                        transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[var(--pill-active)]"
                      />
                    )}
                    <Icon
                      className={`relative z-10 h-[19px] w-[19px] ${
                        active ? 'text-[var(--pro-ink)]' : 'text-[var(--mut)]'
                      }`}
                      strokeWidth={active ? 2.3 : 1.8}
                    />
                  </span>
                  <span
                    className={`text-[10px] leading-none whitespace-nowrap ${
                      active ? 'font-extrabold text-[var(--pro-ink)]' : 'font-medium text-[var(--mut)]'
                    }`}
                  >
                    {tab.label}
                  </span>
                </motion.button>
              );
            })}
          </nav>
        ) : isSellerOnly ? (
          <nav
            aria-label="ناوبری موبایل فروشنده"
            className="mx-auto grid max-w-lg grid-cols-3 items-center h-[62px] px-2"
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => selectSection('seller')}
              className="flex h-full min-w-[44px] flex-col items-center justify-center gap-1"
            >
              <span className="relative flex h-8 w-14 items-center justify-center">
                {!drawerOpen && (
                  <motion.span
                    layoutId="proNavActivePill"
                    transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[var(--pill-active)]"
                  />
                )}
                <Store className="relative z-10 h-5 w-5 text-[var(--pro-ink)]" strokeWidth={2.2} />
              </span>
              <span className="text-[10px] font-extrabold text-[var(--ink)] leading-none whitespace-nowrap">
                فروشگاه من
              </span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => scrollToSellerBlock('seller-add-form')}
              className="flex h-full min-w-[44px] flex-col items-center justify-center gap-1"
            >
              <span className="pro-fab-gradient flex h-9 w-14 items-center justify-center rounded-full text-white shadow-sm">
                <PackagePlus className="h-5 w-5" strokeWidth={2.2} />
              </span>
              <span className="text-[10px] font-bold text-[var(--pro-ink)] leading-none whitespace-nowrap">
                کالای جدید
              </span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => {
                triggerTapHaptic(8);
                setDrawerOpen(true);
              }}
              className="flex h-full min-w-[44px] flex-col items-center justify-center gap-1"
            >
              <span className="relative flex h-8 w-14 items-center justify-center">
                {drawerOpen && (
                  <motion.span
                    layoutId="proNavActivePill"
                    transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[var(--pill-active)]"
                  />
                )}
                <Menu
                  className={`relative z-10 h-5 w-5 ${drawerOpen ? 'text-[var(--pro-ink)]' : 'text-[var(--mut)]'}`}
                  strokeWidth={2}
                />
              </span>
              <span className="text-[10px] font-medium text-[var(--mut)] leading-none whitespace-nowrap">
                بیشتر
              </span>
            </motion.button>
          </nav>
        ) : (
          <nav
            aria-label="ناوبری موبایل سرویس‌دهنده"
            className="mx-auto grid max-w-lg grid-cols-5 items-end h-[62px] px-1 overflow-visible"
          >
            {/* 1. میز کار */}
            {(() => {
              const active = !drawerOpen && section === 'overview';
              return (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => selectSection('overview')}
                  className="flex h-full min-w-[44px] flex-col items-center justify-end gap-1 pb-2"
                >
                  <span className="relative flex h-8 w-14 items-center justify-center">
                    {active && (
                      <motion.span
                        layoutId="proNavActivePill"
                        transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[var(--pill-active)]"
                      />
                    )}
                    <LayoutDashboard
                      className={`relative z-10 h-[19px] w-[19px] ${
                        active ? 'text-[var(--pro-ink)]' : 'text-[var(--mut)]'
                      }`}
                      strokeWidth={active ? 2.3 : 1.8}
                    />
                    {summary.pendingCount > 0 && (
                      <span className="absolute -top-0.5 end-2 z-20 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-gradient-to-br from-[#F59E0B] to-[#B45309] px-1 text-[9px] font-extrabold text-white ring-[1.5px] ring-[var(--card)] tabular-nums">
                        {toPersianDigits(summary.pendingCount)}
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[10px] leading-none whitespace-nowrap ${
                      active ? 'font-extrabold text-[var(--pro-ink)]' : 'font-medium text-[var(--mut)]'
                    }`}
                  >
                    میز کار
                  </span>
                </motion.button>
              );
            })()}

            {/* 2. تقویم */}
            {(() => {
              const active = !drawerOpen && section === 'calendar';
              return (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => selectSection('calendar')}
                  className="flex h-full min-w-[44px] flex-col items-center justify-end gap-1 pb-2"
                >
                  <span className="relative flex h-8 w-14 items-center justify-center">
                    {active && (
                      <motion.span
                        layoutId="proNavActivePill"
                        transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[var(--pill-active)]"
                      />
                    )}
                    <Calendar
                      className={`relative z-10 h-[19px] w-[19px] ${
                        active ? 'text-[var(--pro-ink)]' : 'text-[var(--mut)]'
                      }`}
                      strokeWidth={active ? 2.3 : 1.8}
                    />
                  </span>
                  <span
                    className={`text-[10px] leading-none whitespace-nowrap ${
                      active ? 'font-extrabold text-[var(--pro-ink)]' : 'font-medium text-[var(--mut)]'
                    }`}
                  >
                    تقویم
                  </span>
                </motion.button>
              );
            })()}

            {/* 3. پذیرش (Center Protruding Glossy Teal FAB) */}
            <button
              type="button"
              aria-current={!drawerOpen && section === 'reception' ? 'page' : undefined}
              aria-label="پذیرش و ثبت نوبت حضوری"
              onClick={() => selectSection('reception')}
              className="group relative flex h-full min-w-[44px] flex-col items-center justify-end pb-2 overflow-visible"
            >
              <motion.span
                whileTap={{ scale: 0.88 }}
                transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                className="pro-fab-gradient pro-fab-shadow absolute -top-6 flex h-[54px] w-[54px] items-center justify-center rounded-full text-white ring-[3px] ring-[var(--card)]"
              >
                <CalendarPlus className="h-6 w-6" strokeWidth={2.2} />
              </motion.span>
              <span
                className={`text-[10px] leading-none whitespace-nowrap ${
                  !drawerOpen && section === 'reception'
                    ? 'font-extrabold text-[var(--pro-ink)]'
                    : 'font-semibold text-[var(--mut)]'
                }`}
              >
                پذیرش
              </span>
            </button>

            {/* 4. صندوق */}
            {(() => {
              const active = !drawerOpen && section === 'accounting';
              return (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => selectSection('accounting')}
                  className="flex h-full min-w-[44px] flex-col items-center justify-end gap-1 pb-2"
                >
                  <span className="relative flex h-8 w-14 items-center justify-center">
                    {active && (
                      <motion.span
                        layoutId="proNavActivePill"
                        transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[var(--pill-active)]"
                      />
                    )}
                    <Wallet
                      className={`relative z-10 h-[19px] w-[19px] ${
                        active ? 'text-[var(--pro-ink)]' : 'text-[var(--mut)]'
                      }`}
                      strokeWidth={active ? 2.3 : 1.8}
                    />
                  </span>
                  <span
                    className={`text-[10px] leading-none whitespace-nowrap ${
                      active ? 'font-extrabold text-[var(--pro-ink)]' : 'font-medium text-[var(--mut)]'
                    }`}
                  >
                    صندوق
                  </span>
                </motion.button>
              );
            })()}

            {/* 5. بیشتر (All Partner Tools Drawer) */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              aria-expanded={drawerOpen}
              onClick={() => {
                triggerTapHaptic(8);
                setDrawerOpen(true);
              }}
              className="flex h-full min-w-[44px] flex-col items-center justify-end gap-1 pb-2"
            >
              <span className="relative flex h-8 w-14 items-center justify-center">
                {moreActive && (
                  <motion.span
                    layoutId="proNavActivePill"
                    transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[var(--pill-active)]"
                  />
                )}
                <Menu
                  className={`relative z-10 h-[19px] w-[19px] ${
                    moreActive ? 'text-[var(--pro-ink)]' : 'text-[var(--mut)]'
                  }`}
                  strokeWidth={moreActive ? 2.3 : 1.8}
                />
                {summary.recallCount + summary.lowStockCount > 0 && (
                  <span className="absolute -top-0.5 end-2 z-20 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[9px] font-extrabold text-white ring-[1.5px] ring-[var(--card)] tabular-nums">
                    {toPersianDigits(summary.recallCount + summary.lowStockCount)}
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] leading-none whitespace-nowrap ${
                  moreActive ? 'font-extrabold text-[var(--pro-ink)]' : 'font-medium text-[var(--mut)]'
                }`}
              >
                ابزارها
              </span>
            </motion.button>
          </nav>
        )}
      </div>

      {/* Dedicated Partner Drawer (Mobile & Tablet) */}
      <AnimatePresence>
        {drawerOpen && (
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 z-50 flex justify-start bg-black/55 backdrop-blur-[2px] lg:hidden"
          >
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="منوی کامل پنل آراسته‌پرو"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-full max-w-[330px] flex-col bg-[var(--card)] text-[var(--ink)] shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src={avatar}
                    alt={businessTitle}
                    referrerPolicy="no-referrer"
                    className="h-11 w-11 rounded-xl border border-[var(--line)] object-cover shrink-0 bg-[var(--bg-soft)]"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold text-[var(--ink)]">{businessTitle}</div>
                    <div className="mt-0.5 truncate text-[11px] font-semibold text-[var(--pro-ink)]">
                      {summary.verificationStatus
                        ? VERIFICATION_STATUS_LABEL[summary.verificationStatus]
                        : summary.roleLabel || roleFallback}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="بستن منو"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--mut)] hover:bg-[var(--surface)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav className="flex-1 overflow-y-auto px-3 py-4 no-scrollbar">{renderNavGroups()}</nav>

              {renderUtilityFooter()}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
