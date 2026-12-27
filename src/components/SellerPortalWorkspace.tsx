import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Boxes,
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Gift,
  LayoutDashboard,
  MessageSquare,
  Minus,
  Package,
  Plus,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { exportRowsToCsv } from '../lib/studioHelpers';
import {
  formatToman,
  getJalaaliDateFull,
  getJalaaliNumericDate,
  toPersianDigits,
  VERIFICATION_STATUS_LABEL,
} from '../shared/fa';
import { getTehranTodayJalali } from '../shared/jalali';
import type {
  PaymentMethod,
  Product,
  ProductInquiry,
  Seller,
  SellerCustomer,
  SellerEntitlements,
  SellerInventoryItem,
  SellerLedgerEntry,
  ServiceType,
  Subscription,
  SubscriptionDurationMonths,
  SubscriptionPlan,
} from '../shared/types';
import { Tactile3DSprite } from './ArastehIcons3D';

export interface SellerAccountingSummary {
  todayIncome: number;
  todayExpense: number;
  todayNet: number;
  monthIncome: number;
  monthExpense: number;
  monthNet: number;
  lowStockCount: number;
  inventoryValue: number;
}

export interface SellerBundleEligibleProvider {
  providerId: string;
  providerName: string;
  planName: string;
  endsAt: string;
}

export interface SellerMineResponse {
  seller: Seller;
  products: Product[];
  inquiries: ProductInquiry[];
  categories: ServiceType[];
  subscription?: Subscription;
  entitlements?: SellerEntitlements;
  plans?: SubscriptionPlan[];
  ledger?: SellerLedgerEntry[];
  inventory?: SellerInventoryItem[];
  customers?: SellerCustomer[];
  accountingSummary?: SellerAccountingSummary;
  serverNowIso?: string;
  bundleEligibleProvider?: SellerBundleEligibleProvider | null;
}

type SellerTab = 'overview' | 'products' | 'accounting' | 'inventory' | 'customers' | 'inquiries' | 'billing';

const PAYMENT_METHOD_FA: Record<PaymentMethod, string> = {
  pos: 'کارت‌خوان',
  cash: 'نقدی',
  card_transfer: 'کارت به کارت',
  credit: 'نسیه / اعتباری',
};

const DURATION_LABEL_FA: Record<SubscriptionDurationMonths, string> = {
  1: '۱ ماهه',
  6: '۶ ماهه',
  12: '۱۲ ماهه',
};

function getPlanDuration(pl: Pick<SubscriptionPlan, 'durationMonths'>): SubscriptionDurationMonths {
  if (pl.durationMonths === 12) return 12;
  if (pl.durationMonths === 6) return 6;
  return 1;
}

function getPlanTotal(
  pl: Pick<SubscriptionPlan, 'durationMonths' | 'priceMonthly' | 'priceTotal' | 'yearlyDiscountPct'>
): number {
  if (typeof pl.priceTotal === 'number' && Number.isFinite(pl.priceTotal) && pl.priceTotal >= 0) {
    return Math.round(pl.priceTotal);
  }
  const dm = getPlanDuration(pl);
  const base = Math.max(0, Math.round(pl.priceMonthly * dm));
  const discount = Math.max(0, Math.min(80, pl.yearlyDiscountPct || 0));
  return dm === 12 && discount > 0 ? Math.round(base * (1 - discount / 100)) : base;
}

interface SellerPortalWorkspaceProps {
  data: SellerMineResponse;
  todayLongLabel: string;
  onRefresh: () => void;
  onNotice: (notice: { type: 'ok' | 'err'; text: string }) => void;
}

export function SellerPortalWorkspace({
  data,
  todayLongLabel,
  onRefresh,
  onNotice,
}: SellerPortalWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<SellerTab>('overview');
  const todayYmd = useMemo(() => getTehranTodayJalali().ymd, []);

  // Product form & edit modal
  const [prdCatId, setPrdCatId] = useState<number>(data.categories[0]?.id || 101);
  const [prdTitle, setPrdTitle] = useState('');
  const [prdBrand, setPrdBrand] = useState('');
  const [prdPrice, setPrdPrice] = useState(1250000);
  const [prdDesc, setPrdDesc] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editPrdTitle, setEditPrdTitle] = useState('');
  const [editPrdBrand, setEditPrdBrand] = useState('');
  const [editPrdPrice, setEditPrdPrice] = useState(0);
  const [editPrdDesc, setEditPrdDesc] = useState('');

  // Accounting ledger state
  const [ledKind, setLedKind] = useState<'income' | 'expense'>('income');
  const [ledTitle, setLedTitle] = useState('');
  const [ledCategory, setLedCategory] = useState('فروش کالا');
  const [ledAmount, setLedAmount] = useState('');
  const [ledMethod, setLedMethod] = useState<PaymentMethod>('pos');
  const [ledCustomer, setLedCustomer] = useState('');
  const [ledNote, setLedNote] = useState('');
  const [ledFilterKind, setLedFilterKind] = useState<'all' | 'income' | 'expense'>('all');
  const [ledFilterMethod, setLedFilterMethod] = useState<string>('all');
  const [savingLedger, setSavingLedger] = useState(false);

  // Inventory state
  const [invName, setInvName] = useState('');
  const [invSku, setInvSku] = useState('');
  const [invSupplier, setInvSupplier] = useState('');
  const [invUnit, setInvUnit] = useState('عدد');
  const [invStock, setInvStock] = useState('10');
  const [invMin, setInvMin] = useState('5');
  const [invCost, setInvCost] = useState('250000');
  const [savingInv, setSavingInv] = useState(false);

  // Customers state
  const [cusName, setCusName] = useState('');
  const [cusMobile, setCusMobile] = useState('');
  const [cusNotes, setCusNotes] = useState('');
  const [cusSpent, setCusSpent] = useState('');
  const [savingCus, setSavingCus] = useState(false);

  // Inquiries state
  const [inqFilter, setInqFilter] = useState<'all' | 'new' | 'answered'>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingId, setReplyingId] = useState<string | null>(null);

  // Billing checkout modal
  const [checkoutPlan, setCheckoutPlan] = useState<SubscriptionPlan | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<{
    planName: string;
    invoiceNo: string;
    endsAt: string;
    amount: number;
  } | null>(null);

  const ent = data.entitlements;
  const sub = data.subscription;
  const plans = data.plans || [];
  const ledger = data.ledger || [];
  const inventory = data.inventory || [];
  const customers = data.customers || [];
  const summary: SellerAccountingSummary = data.accountingSummary || {
    todayIncome: 0,
    todayExpense: 0,
    todayNet: 0,
    monthIncome: 0,
    monthExpense: 0,
    monthNet: 0,
    lowStockCount: 0,
    inventoryValue: 0,
  };

  const nowMs = useMemo(() => {
    const t = new Date(data.serverNowIso || ent?.serverNowIso || '').getTime();
    return Number.isFinite(t) ? t : 0;
  }, [data.serverNowIso, ent?.serverNowIso]);

  const paidPlans = useMemo(
    () => plans.filter((p) => getPlanTotal(p) > 0).sort((a, b) => getPlanDuration(a) - getPlanDuration(b)),
    [plans]
  );
  const freePlan = useMemo(() => plans.find((p) => getPlanTotal(p) === 0), [plans]);

  const isBundleActive = ent?.reason === 'provider_12m_bundle';
  const daysLeft = useMemo(() => {
    const targetIso = isBundleActive ? ent?.bundleEndsAt : sub?.endsAt;
    if (!targetIso || !nowMs) return 0;
    return Math.ceil((new Date(targetIso).getTime() - nowMs) / 86_400_000);
  }, [isBundleActive, ent?.bundleEndsAt, sub?.endsAt, nowMs]);

  const isExpiringSoon = Boolean((isBundleActive || (sub && sub.status === 'active')) && daysLeft > 0 && daysLeft <= 7);

  const quotaRows = useMemo(() => {
    if (!ent) return [];
    return [
      { label: 'محصولات فعال', used: ent.usage.activeProducts, max: ent.limits.maxProducts },
      { label: 'تراکنش مالی / ماه', used: ent.usage.monthlyLedgerTx, max: ent.limits.maxMonthlyLedgerTx },
      { label: 'پاسخ استعلام / ماه', used: ent.usage.monthlyInquiryReplies, max: ent.limits.maxMonthlyInquiryReplies },
      { label: 'اقلام انبار', used: ent.usage.inventoryItems, max: ent.limits.maxInventoryItems },
    ];
  }, [ent]);

  const filteredLedger = useMemo(
    () =>
      ledger.filter((entry) => {
        if (ledFilterKind !== 'all' && entry.kind !== ledFilterKind) return false;
        if (ledFilterMethod !== 'all' && entry.method !== ledFilterMethod) return false;
        return true;
      }),
    [ledger, ledFilterKind, ledFilterMethod]
  );

  const filteredInquiries = useMemo(
    () =>
      data.inquiries.filter((inq) => {
        if (inqFilter !== 'all' && inq.status !== inqFilter) return false;
        return true;
      }),
    [data.inquiries, inqFilter]
  );

  const newInquiriesCount = useMemo(
    () => data.inquiries.filter((i) => i.status === 'new').length,
    [data.inquiries]
  );

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prdTitle.trim()) return;
    setSavingProduct(true);
    try {
      await apiFetch('/seller/mine/products', {
        method: 'POST',
        body: JSON.stringify({
          title: prdTitle.trim(),
          brand: prdBrand.trim() || undefined,
          price: Number(prdPrice) || 500000,
          serviceTypeId: prdCatId,
          description: prdDesc.trim(),
        }),
      });
      setPrdTitle('');
      setPrdBrand('');
      setPrdDesc('');
      onNotice({ type: 'ok', text: 'محصول جدید با موفقیت در فروشگاه ثبت شد.' });
      onRefresh();
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ثبت محصول' });
    } finally {
      setSavingProduct(false);
    }
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setEditPrdTitle(p.title);
    setEditPrdBrand(p.brand);
    setEditPrdPrice(p.price);
    setEditPrdDesc(p.description);
  };

  const handleSaveEditProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    try {
      await apiFetch(`/seller/mine/products/${editingProduct.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editPrdTitle.trim(),
          brand: editPrdBrand.trim(),
          price: Number(editPrdPrice) || editingProduct.price,
          description: editPrdDesc.trim(),
        }),
      });
      setEditingProduct(null);
      onNotice({ type: 'ok', text: 'مشخصات محصول بروزرسانی شد.' });
      onRefresh();
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ویرایش محصول' });
    }
  };

  const handleToggleProductAvailability = async (p: Product) => {
    try {
      await apiFetch(`/seller/mine/products/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable: !p.isAvailable }),
      });
      onNotice({ type: 'ok', text: !p.isAvailable ? 'محصول فعال و موجود شد.' : 'محصول به‌صورت موقت ناموجود شد.' });
      onRefresh();
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در تغییر وضعیت محصول' });
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await apiFetch(`/seller/mine/products/${id}`, { method: 'DELETE' });
      onNotice({ type: 'ok', text: 'محصول حذف شد.' });
      onRefresh();
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در حذف محصول' });
    }
  };

  const handleAddLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(ledAmount);
    if (!ledTitle.trim() || !Number.isFinite(amount) || amount <= 0) return;
    setSavingLedger(true);
    try {
      await apiFetch('/seller/mine/ledger', {
        method: 'POST',
        body: JSON.stringify({
          kind: ledKind,
          title: ledTitle.trim(),
          category: ledCategory.trim() || (ledKind === 'income' ? 'فروش کالا' : 'خرید و هزینه'),
          amount: Math.round(amount),
          method: ledMethod,
          date: todayYmd,
          customerName: ledCustomer.trim() || undefined,
          note: ledNote.trim() || undefined,
        }),
      });
      setLedTitle('');
      setLedAmount('');
      setLedCustomer('');
      setLedNote('');
      onNotice({ type: 'ok', text: 'تراکنش مالی با موفقیت در دفتر حسابداری ثبت شد.' });
      onRefresh();
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ثبت تراکنش مالی' });
    } finally {
      setSavingLedger(false);
    }
  };

  const handleDeleteLedger = async (id: string) => {
    try {
      await apiFetch(`/seller/mine/ledger/${id}`, { method: 'DELETE' });
      onNotice({ type: 'ok', text: 'تراکنش از لیست حذف شد.' });
      onRefresh();
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در حذف تراکنش' });
    }
  };

  const handleExportLedgerCsv = () => {
    const headers = ['تاریخ', 'نوع', 'عنوان', 'دسته', 'روش پرداخت', 'مشتری', 'مبلغ (تومان)', 'توضیح'];
    const rows = filteredLedger.map((l) => [
      getJalaaliNumericDate(l.date),
      l.kind === 'income' ? 'درآمد' : 'هزینه',
      l.title,
      l.category,
      PAYMENT_METHOD_FA[l.method] || l.method,
      l.customerName || '',
      l.kind === 'income' ? l.amount : -l.amount,
      l.note || '',
    ]);
    exportRowsToCsv(`arasteh-shop-ledger-${todayYmd}.csv`, headers, rows);
    onNotice({ type: 'ok', text: 'فایل گزارش حسابداری فروشگاه دانلود شد.' });
  };

  const handleAddInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invName.trim()) return;
    setSavingInv(true);
    try {
      await apiFetch('/seller/mine/inventory', {
        method: 'POST',
        body: JSON.stringify({
          name: invName.trim(),
          sku: invSku.trim() || undefined,
          supplier: invSupplier.trim() || undefined,
          unit: invUnit.trim() || 'عدد',
          stock: Number(invStock) || 0,
          minThreshold: Number(invMin) || 5,
          unitCost: Number(invCost) || 0,
        }),
      });
      setInvName('');
      setInvSku('');
      setInvSupplier('');
      onNotice({ type: 'ok', text: 'کالا با موفقیت به انبار فروشگاه اضافه شد.' });
      onRefresh();
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در افزودن کالای انبار' });
    } finally {
      setSavingInv(false);
    }
  };

  const handleAdjustStock = async (itemId: string, delta: number) => {
    try {
      await apiFetch(`/seller/mine/inventory/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ stockDelta: delta }),
      });
      onRefresh();
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در تغییر موجودی' });
    }
  };

  const handleDeleteInventory = async (itemId: string) => {
    try {
      await apiFetch(`/seller/mine/inventory/${itemId}`, { method: 'DELETE' });
      onNotice({ type: 'ok', text: 'قلم انبار حذف شد.' });
      onRefresh();
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در حذف قلم انبار' });
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cusName.trim()) return;
    setSavingCus(true);
    try {
      await apiFetch('/seller/mine/customers', {
        method: 'POST',
        body: JSON.stringify({
          name: cusName.trim(),
          mobile: cusMobile.trim(),
          notes: cusNotes.trim(),
          totalSpent: Number(cusSpent) || 0,
        }),
      });
      setCusName('');
      setCusMobile('');
      setCusNotes('');
      setCusSpent('');
      onNotice({ type: 'ok', text: 'مشتری با موفقیت در دفترچه فروشگاه ثبت شد.' });
      onRefresh();
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ثبت مشتری' });
    } finally {
      setSavingCus(false);
    }
  };

  const handleDeleteCustomer = async (id: string) => {
    try {
      await apiFetch(`/seller/mine/customers/${id}`, { method: 'DELETE' });
      onNotice({ type: 'ok', text: 'مشتری حذف شد.' });
      onRefresh();
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در حذف مشتری' });
    }
  };

  const handleReplyInquiry = async (inq: ProductInquiry) => {
    const replyNote = (replyDrafts[inq.id] || '').trim() || 'پاسخ داده شد — برای هماهنگی ارسال در خدمتیم.';
    setReplyingId(inq.id);
    try {
      await apiFetch(`/seller/mine/inquiries/${inq.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ replyNote }),
      });
      setReplyDrafts((prev) => ({ ...prev, [inq.id]: '' }));
      onNotice({ type: 'ok', text: 'پاسخ استعلام با موفقیت ثبت شد.' });
      onRefresh();
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ثبت پاسخ استعلام' });
    } finally {
      setReplyingId(null);
    }
  };

  const handleCheckoutPlan = async (plan: SubscriptionPlan) => {
    setCheckingOut(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        subscription: Subscription;
        invoiceNo: string;
        message: string;
      }>('/subscriptions/checkout', {
        method: 'POST',
        body: JSON.stringify({ planId: plan.id, providerId: data.seller.id }),
      });
      if ((res as { paymentUrl?: string }).paymentUrl) {
        window.location.assign((res as unknown as { paymentUrl: string }).paymentUrl);
        return;
      }
      setLastReceipt({
        planName: plan.name,
        invoiceNo: res.invoiceNo,
        endsAt: res.subscription.endsAt,
        amount: getPlanTotal(plan),
      });
      setCheckoutPlan(null);
      onNotice({ type: 'ok', text: res.message });
      onRefresh();
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'خطا در فعال‌سازی اشتراک فروشگاه' });
    } finally {
      setCheckingOut(false);
    }
  };

  const tabs: { id: SellerTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'overview', label: 'نمای کلی', icon: LayoutDashboard },
    { id: 'products', label: 'محصولات', icon: Package, badge: data.products.length },
    { id: 'accounting', label: 'حسابداری', icon: Wallet },
    { id: 'inventory', label: 'انبار و موجودی', icon: Boxes, badge: summary.lowStockCount || undefined },
    { id: 'customers', label: 'مشتریان', icon: Users, badge: customers.length || undefined },
    { id: 'inquiries', label: 'استعلام‌ها', icon: MessageSquare, badge: newInquiriesCount || undefined },
    { id: 'billing', label: 'اشتراک و سهمیه', icon: CreditCard },
  ];

  return (
    <div className="space-y-5">
      {/* Seller Hero Header */}
      <section className="pro-hero-gradient rounded-[24px] p-5 sm:p-6 text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15">
              <Tactile3DSprite name="shop" className="h-11 w-11" shadowClass="w-7 h-1.5" interactive={false} />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#99F6E4]">
                <span>پنل فروشگاه آراسته · {todayLongLabel}</span>
                {isBundleActive && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-400/25 px-2 py-0.5 text-[10px] font-bold text-white">
                    <Gift className="h-3 w-3" />
                    رایگان با اشتراک ۱۲ ماهه سالن
                  </span>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold truncate">{data.seller.shopName}</h1>
              <div className="text-xs text-white/80">
                {data.seller.neighborhood} · {VERIFICATION_STATUS_LABEL[data.seller.verificationStatus]}
                {ent ? ` · ${ent.planName}` : ''}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5 shrink-0 text-center tabular-nums">
            <div className="rounded-xl bg-white/12 px-3 py-2">
              <div className="text-lg font-extrabold">{toPersianDigits(data.products.length)}</div>
              <div className="text-[10px] text-white/80">محصولات</div>
            </div>
            <div className="rounded-xl bg-white/12 px-3 py-2">
              <div className="text-lg font-extrabold">{toPersianDigits(customers.length)}</div>
              <div className="text-[10px] text-white/80">مشتریان</div>
            </div>
            <div className="rounded-xl bg-white/12 px-3 py-2">
              <div className="text-lg font-extrabold">{toPersianDigits(newInquiriesCount)}</div>
              <div className="text-[10px] text-white/80">استعلام جدید</div>
            </div>
          </div>
        </div>
      </section>

      {/* Tab Navigation */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar border-b border-[var(--line)]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-t-xl px-3.5 py-2.5 text-xs font-bold transition-colors border-b-2 cursor-pointer ${
                active
                  ? 'border-[var(--primary)] text-[var(--primary)] bg-[var(--primary)]/5'
                  : 'border-transparent text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge > 0 && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                    tab.id === 'inventory' && summary.lowStockCount > 0
                      ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                      : 'bg-[var(--surface)] text-[var(--ink)]'
                  }`}
                >
                  {toPersianDigits(tab.badge)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: OVERVIEW ==================== */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Entitlement / Bundle Banner */}
          {ent && (
            <div
              className={`rounded-2xl border p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                ent.isPaid
                  ? 'border-emerald-200 bg-emerald-50/55 dark:border-emerald-900/60 dark:bg-emerald-950/25'
                  : 'border-amber-300 bg-amber-50/55 dark:border-amber-900/60 dark:bg-amber-950/25'
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-[var(--ink)]">
                  {isBundleActive ? (
                    <Gift className="h-4 w-4 text-emerald-600" />
                  ) : ent.isPaid ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                  )}
                  <span>
                    {isBundleActive
                      ? `تمام امکانات فروشگاه شما با اشتراک ۱۲ ماهه «${ent.bundleProviderName}» رایگان است!`
                      : ent.isPaid
                        ? `دسترسی کامل و نامحدود فروشگاه فعال است (${ent.planName})`
                        : 'حساب شما روی پلن رایگان فروشگاه با سهمیه محدود ماهانه است'}
                  </span>
                </div>
                <p className="text-xs text-[var(--mut)] leading-relaxed">
                  {isBundleActive
                    ? `تا پایان اعتبار اشتراک ۱۲ ماهه سالن (${ent.bundleEndsAt ? getJalaaliDateFull(ent.bundleEndsAt) : ''}) هیچ محدودیتی در ثبت محصول، حسابداری، انبارداری و پاسخ استعلام نخواهید داشت.`
                    : ent.isPaid
                      ? 'ثبت محصول، حسابداری، انبار و پاسخ‌دهی به استعلام‌ها بدون محدودیت در دسترس است.'
                      : `دوره فعلی (${toPersianDigits(ent.cycleMonthKey)}): افزودن مشتری و حفظ تاریخچه فروشگاه همیشه باز است؛ سهمیه‌های ماهانه ابتدای هر ماه از صفر شارژ می‌شوند.`}
                </p>
              </div>
              {!ent.isPaid && (
                <button
                  type="button"
                  onClick={() => setActiveTab('billing')}
                  className="shrink-0 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[var(--acc-deep)] cursor-pointer"
                >
                  ارتقا به پلن ۱، ۶ یا ۱۲ ماهه
                </button>
              )}
            </div>
          )}

          {/* Financial & Operational KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
              <div className="text-[11px] text-[var(--mut)]">درآمد امروز فروشگاه</div>
              <div className="mt-1.5 text-lg font-extrabold text-emerald-700 dark:text-emerald-400">
                {formatToman(summary.todayIncome)}
              </div>
              <div className="mt-0.5 text-[10px] text-[var(--mut)]">
                سود خالص امروز: {formatToman(summary.todayNet)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
              <div className="text-[11px] text-[var(--mut)]">سود خالص این ماه</div>
              <div className="mt-1.5 text-lg font-extrabold text-[var(--ink)]">
                {formatToman(summary.monthNet)}
              </div>
              <div className="mt-0.5 text-[10px] text-[var(--mut)]">
                درآمد {formatToman(summary.monthIncome)} · هزینه {formatToman(summary.monthExpense)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
              <div className="text-[11px] text-[var(--mut)]">ارزش موجودی انبار</div>
              <div className="mt-1.5 text-lg font-extrabold text-[var(--ink)]">
                {formatToman(summary.inventoryValue)}
              </div>
              <div className="mt-0.5 text-[10px] text-[var(--mut)]">
                {summary.lowStockCount > 0
                  ? `${toPersianDigits(summary.lowStockCount)} کالا رو به اتمام`
                  : 'موجودی همه اقلام مناسب است'}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
              <div className="text-[11px] text-[var(--mut)]">محصولات و استعلام‌ها</div>
              <div className="mt-1.5 text-lg font-extrabold text-[var(--ink)]">
                {toPersianDigits(data.products.length)} کالا
              </div>
              <div className="mt-0.5 text-[10px] text-[var(--mut)]">
                {toPersianDigits(newInquiriesCount)} استعلام بی‌پاسخ
              </div>
            </div>
          </div>

          {/* Quota Progress Bars for Free Tier */}
          {ent && !ent.isPaid && (
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[var(--ink)]">مصرف سهمیه ماهانه پلن رایگان</h3>
                <span className="text-[11px] text-[var(--mut)] tabular-nums">
                  بازنشانی در ابتدای ماه بعد ({toPersianDigits(ent.cycleMonthKey)})
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                {quotaRows.map((row) => {
                  const pct = row.max > 0 ? Math.min(100, Math.round((row.used / row.max) * 100)) : 100;
                  const full = row.used >= row.max;
                  return (
                    <div key={row.label} className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[var(--mut)]">{row.label}</span>
                        <span className={`font-extrabold ${full ? 'text-red-600' : 'text-[var(--ink)]'}`}>
                          {toPersianDigits(row.used)} / {toPersianDigits(row.max)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--surface)] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${full ? 'bg-red-500' : pct >= 75 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Shortcuts */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { tab: 'products' as SellerTab, label: 'ثبت محصول جدید', desc: 'افزودن یا ویرایش کالا', icon: Package },
              { tab: 'accounting' as SellerTab, label: 'ثبت فروش / هزینه', desc: 'دفتر حسابداری روزانه', icon: Wallet },
              { tab: 'inventory' as SellerTab, label: 'بررسی انبار', desc: 'هشدار کسری موجودی', icon: Boxes },
              { tab: 'customers' as SellerTab, label: 'افزودن مشتری', desc: 'همیشه باز و رایگان', icon: Users },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => setActiveTab(item.tab)}
                  className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 text-right hover:border-[var(--primary)] transition-colors cursor-pointer space-y-1.5"
                >
                  <Icon className="h-5 w-5 text-[var(--primary)]" />
                  <div className="text-xs font-extrabold text-[var(--ink)]">{item.label}</div>
                  <div className="text-[11px] text-[var(--mut)]">{item.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: PRODUCTS ==================== */}
      {activeTab === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form
            onSubmit={handleAddProduct}
            className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3.5 h-fit"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--ink)]">
                <Package className="h-4 w-4 text-[var(--primary)]" />
                <span>ثبت محصول جدید</span>
              </div>
              {ent && !ent.isPaid && (
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/50 dark:text-amber-200 tabular-nums">
                  {toPersianDigits(ent.usage.activeProducts)} / {toPersianDigits(ent.limits.maxProducts)}
                </span>
              )}
            </div>
            <select
              value={prdCatId}
              onChange={(e) => setPrdCatId(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--ink)]"
            >
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.isRestricted ? '(نیازمند تأیید کارشناس)' : ''}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={prdTitle}
              onChange={(e) => setPrdTitle(e.target.value)}
              placeholder="عنوان محصول..."
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--ink)]"
            />
            <input
              type="text"
              value={prdBrand}
              onChange={(e) => setPrdBrand(e.target.value)}
              placeholder="نام برند..."
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--ink)]"
            />
            <input
              type="number"
              min={10000}
              step={10000}
              value={prdPrice}
              onChange={(e) => setPrdPrice(Number(e.target.value))}
              placeholder="قیمت (تومان)"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--ink)] tabular-nums"
            />
            <textarea
              rows={2}
              value={prdDesc}
              onChange={(e) => setPrdDesc(e.target.value)}
              placeholder="توضیحات کوتاه محصول..."
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--ink)]"
            />
            <button
              type="submit"
              disabled={savingProduct}
              className="min-h-[42px] w-full rounded-xl bg-[var(--primary)] py-2.5 text-xs font-extrabold text-white hover:bg-[var(--acc-deep)] disabled:opacity-60 cursor-pointer"
            >
              {savingProduct ? 'در حال ثبت...' : 'افزودن محصول به فروشگاه'}
            </button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--ink)] tabular-nums">
              محصولات ثبت‌شده ({toPersianDigits(data.products.length)})
            </h3>
            {data.products.length === 0 ? (
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center text-xs text-[var(--mut)]">
                هنوز محصولی ثبت نشده است.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {data.products.map((p) => (
                  <div
                    key={p.id}
                    className={`rounded-2xl border border-[var(--line)] bg-[var(--card)] p-3.5 space-y-3 ${
                      p.isAvailable ? '' : 'opacity-65'
                    }`}
                  >
                    <div className="flex gap-3">
                      <img
                        src={p.imageUrl}
                        alt={p.title}
                        referrerPolicy="no-referrer"
                        className="h-16 w-16 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-[var(--ink)] truncate">{p.title}</div>
                        <div className="text-[11px] text-[var(--mut)] mt-0.5">{p.brand} · {p.categoryName}</div>
                        <div className="text-xs font-bold text-[var(--primary)] mt-1 tabular-nums">
                          {formatToman(p.price)}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2.5 text-[11px]">
                      <span
                        className={`rounded-md px-2 py-0.5 font-bold ${
                          p.status === 'published'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {p.status === 'published' ? 'منتشرشده' : p.status === 'pending_review' ? 'در صف تأیید' : p.status}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleProductAvailability(p)}
                          className="rounded-lg border border-[var(--line)] px-2 py-1 text-[10px] font-bold text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                        >
                          {p.isAvailable ? 'ناموجود کردن' : 'موجود کردن'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditProduct(p)}
                          className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                          title="ویرایش"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p.id)}
                          className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--mut)] hover:text-red-600 cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Edit Product Modal */}
          {editingProduct && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
              onClick={() => setEditingProduct(null)}
            >
              <form
                onSubmit={handleSaveEditProduct}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3.5"
              >
                <div className="flex items-center justify-between border-b border-[var(--line)] pb-2.5">
                  <h3 className="text-sm font-extrabold text-[var(--ink)]">ویرایش محصول</h3>
                  <button type="button" onClick={() => setEditingProduct(null)} className="text-[var(--mut)] cursor-pointer">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={editPrdTitle}
                  onChange={(e) => setEditPrdTitle(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={editPrdBrand}
                  onChange={(e) => setEditPrdBrand(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  min={10000}
                  value={editPrdPrice}
                  onChange={(e) => setEditPrdPrice(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs tabular-nums"
                />
                <textarea
                  rows={2}
                  value={editPrdDesc}
                  onChange={(e) => setEditPrdDesc(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="flex-1 rounded-xl border border-[var(--line)] py-2.5 text-xs font-bold cursor-pointer"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    className="flex-1 rounded-xl bg-[var(--primary)] py-2.5 text-xs font-extrabold text-white cursor-pointer"
                  >
                    ذخیره تغییرات
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: ACCOUNTING ==================== */}
      {activeTab === 'accounting' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
              <div className="text-[11px] text-[var(--mut)]">درآمد ماه جاری</div>
              <div className="mt-1 text-base font-extrabold text-emerald-700 dark:text-emerald-400">
                {formatToman(summary.monthIncome)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
              <div className="text-[11px] text-[var(--mut)]">هزینه ماه جاری</div>
              <div className="mt-1 text-base font-extrabold text-red-600 dark:text-red-400">
                {formatToman(summary.monthExpense)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
              <div className="text-[11px] text-[var(--mut)]">سود خالص ماه</div>
              <div className="mt-1 text-base font-extrabold text-[var(--ink)]">
                {formatToman(summary.monthNet)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
              <div className="text-[11px] text-[var(--mut)]">سهمیه تراکنش ماهانه</div>
              <div className="mt-1 text-base font-extrabold text-[var(--ink)]">
                {ent?.isPaid
                  ? 'نامحدود'
                  : `${toPersianDigits(ent?.usage.monthlyLedgerTx || 0)} / ${toPersianDigits(ent?.limits.maxMonthlyLedgerTx || 30)}`}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <form
              onSubmit={handleAddLedger}
              className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3 h-fit"
            >
              <h3 className="text-sm font-extrabold text-[var(--ink)]">ثبت سند درآمد یا هزینه</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLedKind('income');
                    setLedCategory('فروش کالا');
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold border cursor-pointer ${
                    ledKind === 'income'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-[var(--line)] text-[var(--mut)]'
                  }`}
                >
                  <ArrowDownLeft className="h-3.5 w-3.5" />
                  درآمد
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLedKind('expense');
                    setLedCategory('خرید عمده');
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold border cursor-pointer ${
                    ledKind === 'expense'
                      ? 'border-red-500 bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                      : 'border-[var(--line)] text-[var(--mut)]'
                  }`}
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  هزینه
                </button>
              </div>
              <input
                type="text"
                required
                value={ledTitle}
                onChange={(e) => setLedTitle(e.target.value)}
                placeholder="عنوان (مثلاً: فروش سرم نیاسینامید)"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              />
              <input
                type="number"
                required
                min={1}
                value={ledAmount}
                onChange={(e) => setLedAmount(e.target.value)}
                placeholder="مبلغ (تومان)"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs tabular-nums"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={ledCategory}
                  onChange={(e) => setLedCategory(e.target.value)}
                  placeholder="دسته‌بندی"
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
                />
                <select
                  value={ledMethod}
                  onChange={(e) => setLedMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs"
                >
                  {(Object.keys(PAYMENT_METHOD_FA) as PaymentMethod[]).map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_FA[m]}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={ledCustomer}
                onChange={(e) => setLedCustomer(e.target.value)}
                placeholder="نام مشتری یا تأمین‌کننده (اختیاری)"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={ledNote}
                onChange={(e) => setLedNote(e.target.value)}
                placeholder="توضیح (اختیاری)"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={savingLedger}
                className="min-h-[42px] w-full rounded-xl bg-[var(--primary)] text-xs font-extrabold text-white hover:bg-[var(--acc-deep)] disabled:opacity-60 cursor-pointer"
              >
                {savingLedger ? 'در حال ثبت...' : 'ثبت در دفتر حسابداری'}
              </button>
            </form>

            <div className="lg:col-span-2 rounded-2xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 p-4 border-b border-[var(--line)]">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={ledFilterKind}
                    onChange={(e) => setLedFilterKind(e.target.value as 'all' | 'income' | 'expense')}
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                  >
                    <option value="all">همه اسناد</option>
                    <option value="income">فقط درآمدها</option>
                    <option value="expense">فقط هزینه‌ها</option>
                  </select>
                  <select
                    value={ledFilterMethod}
                    onChange={(e) => setLedFilterMethod(e.target.value)}
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                  >
                    <option value="all">همه روش‌ها</option>
                    {(Object.keys(PAYMENT_METHOD_FA) as PaymentMethod[]).map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_METHOD_FA[m]}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleExportLedgerCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  خروجی اکسل (CSV)
                </button>
              </div>
              {filteredLedger.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--mut)]">تراکنشی با این فیلتر ثبت نشده است.</div>
              ) : (
                <div className="divide-y divide-[var(--line)] max-h-[460px] overflow-y-auto">
                  {filteredLedger.map((entry) => (
                    <div key={entry.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--ink)] truncate">{entry.title}</div>
                        <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                          {getJalaaliNumericDate(entry.date)} · {entry.category} · {PAYMENT_METHOD_FA[entry.method] || entry.method}
                          {entry.customerName ? ` · ${entry.customerName}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                        <span
                          className={`font-extrabold ${
                            entry.kind === 'income'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {entry.kind === 'income' ? '+' : '−'} {formatToman(entry.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteLedger(entry.id)}
                          className="text-[var(--mut)] hover:text-red-600 cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: INVENTORY ==================== */}
      {activeTab === 'inventory' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form
            onSubmit={handleAddInventory}
            className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3 h-fit"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[var(--ink)]">افزودن کالا به انبار</h3>
              {ent && !ent.isPaid && (
                <span className="text-[10px] font-bold text-[var(--mut)] tabular-nums">
                  {toPersianDigits(ent.usage.inventoryItems)} / {toPersianDigits(ent.limits.maxInventoryItems)}
                </span>
              )}
            </div>
            <input
              type="text"
              required
              value={invName}
              onChange={(e) => setInvName(e.target.value)}
              placeholder="نام کالا..."
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={invSku}
                onChange={(e) => setInvSku(e.target.value)}
                placeholder="کد کالا (SKU)"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={invUnit}
                onChange={(e) => setInvUnit(e.target.value)}
                placeholder="واحد (عدد/بسته)"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              />
            </div>
            <input
              type="text"
              value={invSupplier}
              onChange={(e) => setInvSupplier(e.target.value)}
              placeholder="تأمین‌کننده (اختیاری)"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-3 gap-2 tabular-nums">
              <div className="space-y-1">
                <label className="text-[10px] text-[var(--mut)]">موجودی</label>
                <input
                  type="number"
                  min={0}
                  value={invStock}
                  onChange={(e) => setInvStock(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] text-[var(--mut)]">حداقل هشدار</label>
                <input
                  type="number"
                  min={0}
                  value={invMin}
                  onChange={(e) => setInvMin(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] text-[var(--mut)]">قیمت خرید</label>
                <input
                  type="number"
                  min={0}
                  value={invCost}
                  onChange={(e) => setInvCost(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingInv}
              className="min-h-[42px] w-full rounded-xl bg-[var(--primary)] text-xs font-extrabold text-white hover:bg-[var(--acc-deep)] disabled:opacity-60 cursor-pointer"
            >
              {savingInv ? 'در حال ثبت...' : 'افزودن به انبار'}
            </button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[var(--ink)] tabular-nums">
                موجودی انبار ({toPersianDigits(inventory.length)} قلم)
              </h3>
              <span className="text-xs font-bold text-[var(--mut)] tabular-nums">
                ارزش کل: {formatToman(summary.inventoryValue)}
              </span>
            </div>
            {inventory.length === 0 ? (
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center text-xs text-[var(--mut)]">
                هنوز کالایی در انبار ثبت نشده است.
              </div>
            ) : (
              <div className="space-y-2.5">
                {inventory.map((item) => {
                  const isLow = item.stock <= item.minThreshold;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 bg-[var(--card)] ${
                        isLow ? 'border-red-300 dark:border-red-900/70' : 'border-[var(--line)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-[var(--ink)]">
                          <span>{item.name}</span>
                          {isLow && (
                            <span className="rounded-md bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                              موجودی کم
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                          {item.sku ? `کد: ${item.sku} · ` : ''}
                          {item.supplier ? `${item.supplier} · ` : ''}
                          قیمت واحد: {formatToman(item.unitCost)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <button
                          type="button"
                          onClick={() => handleAdjustStock(item.id, -1)}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--line)] hover:border-red-400 cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[56px] text-center text-xs font-extrabold text-[var(--ink)]">
                          {toPersianDigits(item.stock)} {item.unit}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAdjustStock(item.id, 1)}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--line)] hover:border-emerald-500 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteInventory(item.id)}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[var(--mut)] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 5: CUSTOMERS (ALWAYS OPEN) ==================== */}
      {activeTab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form
            onSubmit={handleAddCustomer}
            className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3 h-fit"
          >
            <div>
              <h3 className="text-sm font-extrabold text-[var(--ink)]">افزودن مشتری جدید</h3>
              <p className="text-[11px] text-[var(--mut)] mt-0.5">
                ثبت و نگهداری اطلاعات مشتریان فروشگاه حتی در پلن رایگان همیشه باز است.
              </p>
            </div>
            <input
              type="text"
              required
              value={cusName}
              onChange={(e) => setCusName(e.target.value)}
              placeholder="نام و نام خانوادگی مشتری"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={cusMobile}
              onChange={(e) => setCusMobile(e.target.value)}
              placeholder="شماره موبایل"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs tabular-nums"
            />
            <input
              type="number"
              min={0}
              value={cusSpent}
              onChange={(e) => setCusSpent(e.target.value)}
              placeholder="جمع خرید قبلی (تومان - اختیاری)"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs tabular-nums"
            />
            <textarea
              rows={2}
              value={cusNotes}
              onChange={(e) => setCusNotes(e.target.value)}
              placeholder="یادداشت (مثلاً نوع پوست یا برند مورد علاقه)"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={savingCus}
              className="min-h-[42px] w-full rounded-xl bg-[var(--primary)] text-xs font-extrabold text-white hover:bg-[var(--acc-deep)] disabled:opacity-60 cursor-pointer"
            >
              {savingCus ? 'در حال ثبت...' : 'ذخیره مشتری'}
            </button>
          </form>

          <div className="lg:col-span-2 space-y-2.5">
            <h3 className="text-sm font-extrabold text-[var(--ink)] tabular-nums">
              دفترچه مشتریان فروشگاه ({toPersianDigits(customers.length)})
            </h3>
            {customers.length === 0 ? (
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center text-xs text-[var(--mut)]">
                هنوز مشتری ثبت نشده است.
              </div>
            ) : (
              customers.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[var(--ink)]">{c.name}</div>
                    <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                      {c.mobile || 'بدون شماره'} · {toPersianDigits(c.ordersCount)} سفارش · جمع خرید: {formatToman(c.totalSpent)}
                    </div>
                    {c.notes && <div className="text-[11px] text-[var(--ink)]/80 mt-1">{c.notes}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomer(c.id)}
                    className="rounded-lg border border-[var(--line)] p-2 text-[var(--mut)] hover:text-red-600 cursor-pointer"
                    title="حذف مشتری"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 6: INQUIRIES ==================== */}
      {activeTab === 'inquiries' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {(['all', 'new', 'answered'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setInqFilter(f)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold border cursor-pointer ${
                    inqFilter === f
                      ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                      : 'border-[var(--line)] text-[var(--mut)]'
                  }`}
                >
                  {f === 'all' ? 'همه' : f === 'new' ? 'بی‌پاسخ' : 'پاسخ‌داده‌شده'}
                </button>
              ))}
            </div>
            {ent && !ent.isPaid && (
              <span className="text-[11px] font-semibold text-[var(--mut)] tabular-nums">
                سهمیه پاسخ ماهانه: {toPersianDigits(ent.usage.monthlyInquiryReplies)} / {toPersianDigits(ent.limits.maxMonthlyInquiryReplies)}
              </span>
            )}
          </div>

          {filteredInquiries.length === 0 ? (
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center text-xs text-[var(--mut)]">
              استعلامی با این فیلتر وجود ندارد.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredInquiries.map((inq) => (
                <div key={inq.id} className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-extrabold text-[var(--ink)]">
                      {inq.customerName} · <span className="text-[var(--primary)]">{inq.productTitle}</span>
                    </div>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        inq.status === 'answered'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {inq.status === 'answered' ? 'پاسخ‌داده‌شده' : 'در انتظار پاسخ'}
                    </span>
                  </div>
                  <p className="text-[var(--mut)]">{inq.message}</p>
                  {inq.replyNote && (
                    <div className="rounded-xl bg-emerald-50/75 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 p-3 text-[11px] text-emerald-900 dark:text-emerald-200">
                      <strong>پاسخ فروشگاه:</strong> {inq.replyNote}
                    </div>
                  )}
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={replyDrafts[inq.id] || ''}
                      onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [inq.id]: e.target.value }))}
                      placeholder={inq.status === 'answered' ? 'به‌روزرسانی پاسخ...' : 'پاسخ خود به مشتری را بنویسید...'}
                      className="flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={replyingId === inq.id}
                      onClick={() => handleReplyInquiry(inq)}
                      className="rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-extrabold text-white hover:bg-[var(--acc-deep)] disabled:opacity-60 cursor-pointer"
                    >
                      {replyingId === inq.id ? 'در حال ارسال...' : inq.status === 'answered' ? 'ثبت ویرایش' : 'ارسال پاسخ'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 7: BILLING & PLANS ==================== */}
      {activeTab === 'billing' && (
        <div className="space-y-5">
          {lastReceipt && (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50/85 dark:border-emerald-800 dark:bg-emerald-950/40 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs">
                <div className="font-extrabold text-emerald-800 dark:text-emerald-300">
                  اشتراک «{lastReceipt.planName}» با موفقیت فعال شد!
                </div>
                <div className="text-[var(--mut)] tabular-nums">
                  کد پیگیری: {lastReceipt.invoiceNo} · اعتبار تا {getJalaaliDateFull(lastReceipt.endsAt)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLastReceipt(null)}
                className="text-xs font-bold text-emerald-800 dark:text-emerald-300 cursor-pointer"
              >
                بستن
              </button>
            </div>
          )}

          {/* Active Plan / Bundle Card */}
          <div
            className={`rounded-2xl border p-5 space-y-3 ${
              isBundleActive
                ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/25'
                : isExpiringSoon
                  ? 'border-amber-300 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/25'
                  : 'border-[var(--line)] bg-[var(--card)]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold text-[var(--mut)]">وضعیت فعلی اشتراک فروشگاه</div>
                <h3 className="text-base font-extrabold text-[var(--ink)] mt-0.5 flex flex-wrap items-center gap-2">
                  <span>{ent?.planName || sub?.planName || 'پلن رایگان فروشگاه'}</span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      ent?.isPaid
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
                    }`}
                  >
                    {isBundleActive ? 'رایگان (بسته ۱۲ ماهه سالن)' : ent?.isPaid ? 'فعال و نامحدود' : 'سهمیه محدود ماهانه'}
                  </span>
                </h3>
                {(isBundleActive ? ent?.bundleEndsAt : sub?.endsAt) && (
                  <p className="text-xs text-[var(--mut)] mt-1 tabular-nums">
                    اعتبار تا {getJalaaliDateFull((isBundleActive ? ent?.bundleEndsAt : sub?.endsAt)!)} ({toPersianDigits(Math.max(0, daysLeft))} روز باقیمانده)
                  </p>
                )}
              </div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink)]">
                <Bell className="h-3.5 w-3.5 text-[var(--primary)]" />
                یادآور خودکار ۷ روز قبل فعال است
              </div>
            </div>
            {data.serverNowIso && (
              <div className="text-[11px] text-[var(--mut)] tabular-nums">
                تاریخ مرجع دیتابیس: {getJalaaliNumericDate(data.serverNowIso)}
              </div>
            )}
          </div>

          {/* Plans Heading */}
          <div>
            <h2 className="text-base font-extrabold text-[var(--ink)]">
              پلن‌های اشتراک فروشگاه (رایگان، ۱ ماهه، ۶ ماهه و ۱۲ ماهه)
            </h2>
            <p className="text-xs text-[var(--mut)] mt-1">
              می‌توانید با پلن رایگان شروع کنید یا با انتخاب یکی از پلن‌های پولی، محصولات، حسابداری، انبارداری و پاسخ استعلام‌ها را بدون محدودیت فعال کنید.
            </p>
          </div>

          {/* 4-Column Seller Plans Grid: Free + 1m + 6m + 12m */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
            {freePlan && (() => {
              const isCurrentFree = Boolean(!ent?.isPaid && sub?.planId === freePlan.id && sub?.status === 'trial');
              const isDisabledFree = isCurrentFree || isBundleActive;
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
                        <span>ثبت و نگهداری مشتریان نامحدود</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>حداکثر {toPersianDigits(freePlan.limits.maxProducts ?? 10)} محصول فعال</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>{toPersianDigits(freePlan.limits.maxMonthlyLedgerTx ?? 30)} تراکنش حسابداری/ماه</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>{toPersianDigits(freePlan.limits.maxMonthlyInquiryReplies ?? 20)} پاسخ استعلام/ماه</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>حداکثر {toPersianDigits(freePlan.limits.maxInventoryItems ?? 25)} قلم انبار</span>
                      </li>
                    </ul>
                  </div>
                  <button
                    type="button"
                    disabled={isDisabledFree}
                    onClick={() => setCheckoutPlan(freePlan)}
                    className={`w-full rounded-xl py-3 text-xs font-extrabold transition-colors ${
                      isCurrentFree
                        ? 'border border-amber-300 bg-amber-50/70 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300 cursor-default'
                        : isBundleActive
                          ? 'border border-[var(--line)] bg-[var(--surface)]/50 text-[var(--mut)] cursor-default'
                          : 'border border-[var(--line)] bg-[var(--surface)]/60 text-[var(--ink)] hover:border-[var(--primary)] hover:text-[var(--primary)] cursor-pointer'
                    }`}
                  >
                    {isCurrentFree
                      ? 'پلن فعلی شما (رایگان)'
                      : isBundleActive
                        ? 'هدیه ۱۲ ماهه سالن فعال است'
                        : ent?.isPaid
                          ? 'تغییر به پلن رایگان'
                          : 'انتخاب و فعال‌سازی رایگان'}
                  </button>
                </div>
              );
            })()}
            {paidPlans.map((pl) => {
              const dm = getPlanDuration(pl);
              const total = getPlanTotal(pl);
              const monthlyEq = Math.round(total / dm);
              const isRecommended = dm === 6;
              const isBestValue = dm === 12;
              const isCurrent = !isBundleActive && sub?.planId === pl.id && ent?.isPaid;
              return (
                <div
                  key={pl.id}
                  className={`rounded-2xl border p-5 flex flex-col justify-between space-y-5 bg-[var(--card)] ${
                    isRecommended
                      ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/15'
                      : isBestValue
                        ? 'border-emerald-500/60'
                        : 'border-[var(--line)]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--mut)]">دوره {DURATION_LABEL_FA[dm]}</span>
                      {(pl.badge || isRecommended || isBestValue) && (
                        <span className="rounded-md bg-[var(--primary)]/12 px-2 py-0.5 text-[10px] font-bold text-[var(--primary)]">
                          {pl.badge || (isRecommended ? 'پرفروش‌ترین' : 'به‌صرفه‌ترین')}
                        </span>
                      )}
                    </div>
                    <div className="text-lg font-extrabold text-[var(--ink)]">{pl.name}</div>
                    {pl.description && <p className="text-xs text-[var(--mut)] leading-relaxed">{pl.description}</p>}
                    <div className="pt-2 pb-3 border-b border-[var(--line)] tabular-nums">
                      <div className="text-2xl font-extrabold text-[var(--ink)]">{formatToman(total)}</div>
                      <div className="mt-1 text-xs text-[var(--mut)]">
                        {dm === 1
                          ? 'پرداخت ماهانه (۳۰ روز اعتبار)'
                          : `معادل ${formatToman(monthlyEq)} در ماه (${dm === 6 ? '۱۸۰' : '۳۶۵'} روز اعتبار)`}
                      </div>
                      {(pl.yearlyDiscountPct ?? 0) > 0 && (
                        <div className="mt-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          {toPersianDigits(pl.yearlyDiscountPct!)}٪ تخفیف نسبت به خرید ماهانه
                        </div>
                      )}
                    </div>
                    <ul className="space-y-2 text-xs text-[var(--ink)] pt-1">
                      {(pl.features || []).map((ft) => (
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
                    className={`w-full rounded-xl py-3 text-xs font-extrabold cursor-pointer ${
                      isRecommended || isBestValue
                        ? 'bg-[var(--primary)] text-white hover:bg-[var(--acc-deep)]'
                        : 'border border-[var(--line)] text-[var(--ink)] hover:border-[var(--primary)]'
                    }`}
                  >
                    {isCurrent ? `تمدید ${DURATION_LABEL_FA[dm]}` : `انتخاب و فعال‌سازی ${DURATION_LABEL_FA[dm]}`}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Checkout Confirmation Modal */}
          {checkoutPlan && (() => {
            const dm = getPlanDuration(checkoutPlan);
            const daysToAdd = dm === 12 ? 365 : dm === 6 ? 180 : 30;
            const payable = getPlanTotal(checkoutPlan);
            const isFreeCheckout = payable === 0;
            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
                onClick={() => !checkingOut && setCheckoutPlan(null)}
              >
                <div
                  className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--card)] p-6 space-y-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
                    <div>
                      <h3 className="text-base font-extrabold text-[var(--ink)]">
                        {isFreeCheckout ? 'تأیید فعال‌سازی پلن رایگان فروشگاه' : 'تأیید خرید اشتراک فروشگاه'}
                      </h3>
                      <p className="text-xs text-[var(--mut)] mt-0.5">{checkoutPlan.name}</p>
                    </div>
                    <button
                      type="button"
                      disabled={checkingOut}
                      onClick={() => setCheckoutPlan(null)}
                      className="text-[var(--mut)] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="space-y-2 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-[var(--mut)]">{isFreeCheckout ? 'دوره سهمیه' : 'مدت دوره'}</span>
                      <strong>
                        {isFreeCheckout ? 'ماهانه (بازنشانی اول هر ماه)' : `${DURATION_LABEL_FA[dm]} (${toPersianDigits(daysToAdd)} روز)`}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--mut)]">مبلغ قابل پرداخت</span>
                      <strong className="text-[var(--primary)]">{isFreeCheckout ? 'رایگان (۰ تومان)' : formatToman(payable)}</strong>
                    </div>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/75 dark:border-amber-800/60 dark:bg-amber-950/30 p-3 text-[11px] text-amber-800 dark:text-amber-200">
                    {isFreeCheckout
                      ? 'با انتخاب پلن رایگان، تمام اطلاعات و مشتریان فروشگاه شما محفوظ می‌ماند و سهمیه ماهانه اول هر ماه از صفر شارژ می‌شود.'
                      : 'پرداخت به‌صورت آزمایشی/شبیه‌سازی‌شده ثبت می‌شود و اشتراک فروشگاه بلافاصله فعال خواهد شد.'}
                  </div>
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      disabled={checkingOut}
                      onClick={() => setCheckoutPlan(null)}
                      className="flex-1 rounded-xl border border-[var(--line)] py-2.5 text-xs font-bold cursor-pointer"
                    >
                      انصراف
                    </button>
                    <button
                      type="button"
                      disabled={checkingOut}
                      onClick={() => handleCheckoutPlan(checkoutPlan)}
                      className="flex-[1.5] rounded-xl bg-[var(--primary)] py-2.5 text-xs font-extrabold text-white hover:bg-[var(--acc-deep)] disabled:opacity-60 cursor-pointer"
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
      )}
    </div>
  );
}
