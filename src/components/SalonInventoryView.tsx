import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Edit3,
  History,
  Minus,
  Package,
  PackagePlus,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { triggerTapHaptic } from '../lib/feedback';
import {
  formatToman,
  getJalaaliDateFull,
  getJalaaliNumericDate,
  toEnglishDigits,
  toPersianDigits,
} from '../shared/fa';
import { formatJalaliSlash, getTehranTodayJalali, getTehranTodayYmd, ymdToJalali } from '../shared/jalali';
import type {
  AccountingReportResponse,
  Booking,
  InventoryItem,
  InventoryMovement,
  InventoryMovementType,
  PaymentMethod,
  ProviderStaff,
} from '../shared/types';
import { JalaliDatePicker } from './JalaliDatePicker';

interface SalonInventoryViewProps {
  items: InventoryItem[];
  movements: InventoryMovement[];
  staff: ProviderStaff[];
  bookings?: Booking[];
  report?: AccountingReportResponse | null;
  onRefresh: () => void;
  onNotice: (type: 'ok' | 'err', text: string) => void;
}

type InventoryTab = 'stock' | 'kardex' | 'consumption';
type StockStatusFilter = 'all' | 'ok' | 'low' | 'out';

const MOVEMENT_LABEL: Record<InventoryMovementType, string> = {
  consume: 'برداشت مصرفی',
  restock: 'خرید / ورود به انبار',
  return: 'مرجوعی به انبار',
  waste: 'ضایعات / خرابی',
  adjustment: 'اصلاح انبارگردانی',
};

const MOVEMENT_TONE: Record<InventoryMovementType, string> = {
  consume: 'text-amber-700 dark:text-amber-400',
  restock: 'text-emerald-700 dark:text-emerald-400',
  return: 'text-[var(--pro-ink)]',
  waste: 'text-rose-700 dark:text-rose-400',
  adjustment: 'text-slate-700 dark:text-slate-300',
};

const CATEGORY_SUGGESTIONS = [
  'مواد مصرفی لیزر',
  'مراقبت پوست و فیشال',
  'مواد ناخن و مانیکور',
  'رنگ مو و کراتین',
  'مژه و ابرو',
  'بهداشتی و یک‌بارمصرف',
  'سایر تجهیزات',
];

const UNIT_SUGGESTIONS = ['عدد', 'بطری', 'بسته', 'تیوب', 'کارتریج', 'سرنگ', 'جفت', 'گرم', 'میلی‌لیتر'];

function safeCsvCell(val: string | number): string {
  const s = String(val ?? '').replace(/"/g, '""');
  const guarded = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${guarded}"`;
}

function getYmdJmonth(ymd: string): string {
  const { jy, jm } = ymdToJalali(ymd);
  return `${jy}-${String(jm).padStart(2, '0')}`;
}

export function SalonInventoryView({
  items,
  movements,
  staff,
  bookings = [],
  report,
  onRefresh,
  onNotice,
}: SalonInventoryViewProps) {
  const [tab, setTab] = useState<InventoryTab>('stock');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StockStatusFilter>('all');

  // Kardex filters
  const [kardexSearch, setKardexSearch] = useState('');
  const [kardexType, setKardexType] = useState<'all' | InventoryMovementType>('all');
  const [kardexStaffId, setKardexStaffId] = useState('all');

  // Quick inline action busy & delete confirmation
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add / Edit Item Modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [fName, setFName] = useState('');
  const [fSku, setFSku] = useState('');
  const [fCategory, setFCategory] = useState('');
  const [fSupplier, setFSupplier] = useState('');
  const [fUnit, setFUnit] = useState('عدد');
  const [fStock, setFStock] = useState('10');
  const [fMin, setFMin] = useState('4');
  const [fUnitCost, setFUnitCost] = useState('250000');
  const [fExpiry, setFExpiry] = useState('');
  const [fNote, setFNote] = useState('');
  const [fRecordInitialExpense, setFRecordInitialExpense] = useState(false);
  const [fInitialMethod, setFInitialMethod] = useState<PaymentMethod>('pos');
  const [savingItem, setSavingItem] = useState(false);

  // Stock Movement Modal
  const [moveItem, setMoveItem] = useState<InventoryItem | null>(null);
  const [moveType, setMoveType] = useState<InventoryMovementType>('consume');
  const [moveQty, setMoveQty] = useState('1');
  const [moveNewStock, setMoveNewStock] = useState('0');
  const [moveUnitCost, setMoveUnitCost] = useState('');
  const [moveStaffId, setMoveStaffId] = useState('');
  const [moveBookingId, setMoveBookingId] = useState('');
  const [moveRecordExpense, setMoveRecordExpense] = useState(true);
  const [moveMethod, setMoveMethod] = useState<PaymentMethod>('pos');
  const [moveNote, setMoveNote] = useState('');
  const [moveError, setMoveError] = useState<string | null>(null);
  const [savingMove, setSavingMove] = useState(false);

  useEffect(() => {
    if (!itemModalOpen && !moveItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setItemModalOpen(false);
        setMoveItem(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [itemModalOpen, moveItem]);

  const todayYmd = useMemo(() => getTehranTodayYmd(), []);
  const currentJmonth = useMemo(() => getTehranTodayJalali().jmonth, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    items.forEach((i) => {
      if (i.category?.trim()) set.add(i.category.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fa'));
  }, [items]);

  const stats = useMemo(() => {
    const totalUnits = items.reduce((s, i) => s + Math.max(0, i.stock), 0);
    const totalValue = items.reduce((s, i) => s + Math.max(0, i.stock) * Math.max(0, i.unitCost), 0);
    const outItems = items.filter((i) => i.stock <= 0);
    const lowItems = items.filter((i) => i.stock > 0 && i.stock <= i.minThreshold);
    const monthConsumedCost =
      report?.scope === 'month' && report.jmonth === currentJmonth
        ? report.totals.consumablesUsedCost
        : movements
            .filter(
              (m) =>
                getYmdJmonth(m.date) === currentJmonth && (m.type === 'consume' || m.type === 'waste')
            )
            .reduce((s, m) => s + Math.abs(m.totalCost || 0), 0);
    return {
      totalSkus: items.length,
      totalUnits,
      totalValue,
      lowItems,
      outItems,
      monthConsumedCost,
    };
  }, [items, movements, report, currentJmonth]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'all' && (item.category || '') !== categoryFilter) return false;
      if (statusFilter === 'out' && item.stock > 0) return false;
      if (statusFilter === 'low' && !(item.stock > 0 && item.stock <= item.minThreshold)) return false;
      if (statusFilter === 'ok' && item.stock <= item.minThreshold) return false;
      if (q) {
        const hay = `${item.name} ${item.sku || ''} ${item.category || ''} ${item.supplier || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, search, categoryFilter, statusFilter]);

  const filteredMovements = useMemo(() => {
    const q = kardexSearch.trim().toLowerCase();
    return movements.filter((m) => {
      if (kardexType !== 'all' && m.type !== kardexType) return false;
      if (kardexStaffId === 'none' && m.staffId) return false;
      if (kardexStaffId !== 'all' && kardexStaffId !== 'none' && m.staffId !== kardexStaffId) return false;
      if (q) {
        const hay = `${m.itemName} ${m.staffName || ''} ${m.recordedByName} ${m.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [movements, kardexSearch, kardexType, kardexStaffId]);

  const consumptionByStaff = useMemo(() => {
    const map = new Map<
      string,
      { staffId: string; staffName: string; count: number; totalUnits: number; totalCost: number }
    >();
    for (const m of movements) {
      if (m.type !== 'consume' && m.type !== 'waste') continue;
      const key = m.staffId || 'general';
      const cur = map.get(key) || {
        staffId: key,
        staffName: m.staffName || 'مصرف عمومی سالن',
        count: 0,
        totalUnits: 0,
        totalCost: 0,
      };
      cur.count += 1;
      cur.totalUnits += Math.abs(m.delta);
      cur.totalCost += Math.abs(m.totalCost || 0);
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.totalCost - a.totalCost || b.totalUnits - a.totalUnits);
  }, [movements]);

  const consumptionByItem = useMemo(() => {
    const map = new Map<
      string,
      { itemId: string; itemName: string; unit: string; totalQty: number; totalCost: number }
    >();
    for (const m of movements) {
      if (m.type !== 'consume' && m.type !== 'waste') continue;
      const cur = map.get(m.itemId) || {
        itemId: m.itemId,
        itemName: m.itemName,
        unit: m.unit,
        totalQty: 0,
        totalCost: 0,
      };
      cur.totalQty += Math.abs(m.delta);
      cur.totalCost += Math.abs(m.totalCost || 0);
      map.set(m.itemId, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.totalCost - a.totalCost || b.totalQty - a.totalQty);
  }, [movements]);

  const recentBookings = useMemo(
    () =>
      bookings
        .filter((b) => b.status !== 'cancelled' && b.status !== 'rejected')
        .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`))
        .slice(0, 25),
    [bookings]
  );

  const openCreateModal = () => {
    setEditingItem(null);
    setFName('');
    setFSku('');
    setFCategory('');
    setFSupplier('');
    setFUnit('عدد');
    setFStock('10');
    setFMin('4');
    setFUnitCost('250000');
    setFExpiry('');
    setFNote('');
    setFRecordInitialExpense(false);
    setFInitialMethod('pos');
    setItemModalOpen(true);
  };

  const openEditModal = (item: InventoryItem) => {
    setEditingItem(item);
    setFName(item.name);
    setFSku(item.sku || '');
    setFCategory(item.category || '');
    setFSupplier(item.supplier || '');
    setFUnit(item.unit);
    setFStock(String(item.stock));
    setFMin(String(item.minThreshold));
    setFUnitCost(String(item.unitCost));
    setFExpiry(item.expiryDate || '');
    setFNote(item.note || '');
    setFRecordInitialExpense(false);
    setItemModalOpen(true);
  };

  const openMoveModal = (item: InventoryItem, initialType: InventoryMovementType) => {
    setMoveItem(item);
    setMoveType(initialType);
    setMoveQty(initialType === 'restock' ? '5' : '1');
    setMoveNewStock(String(item.stock));
    setMoveUnitCost(String(item.unitCost));
    setMoveStaffId('');
    setMoveBookingId('');
    setMoveRecordExpense(true);
    setMoveMethod('pos');
    setMoveNote('');
    setMoveError(null);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fName.trim()) return;
    setSavingItem(true);
    try {
      const payload = {
        name: fName.trim(),
        sku: fSku.trim(),
        category: fCategory.trim(),
        supplier: fSupplier.trim(),
        unit: fUnit.trim() || 'عدد',
        minThreshold: Math.max(0, Math.round(Number(toEnglishDigits(fMin)) || 0)),
        unitCost: Math.max(0, Math.round(Number(toEnglishDigits(fUnitCost)) || 0)),
        expiryDate: fExpiry || '',
        note: fNote.trim(),
      };
      if (editingItem) {
        await apiFetch(`/provider/mine/inventory/${editingItem.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onNotice('ok', `مشخصات «${payload.name}» به‌روزرسانی شد.`);
      } else {
        const initStock = Math.max(0, Math.round(Number(toEnglishDigits(fStock)) || 0));
        await apiFetch('/provider/mine/inventory', {
          method: 'POST',
          body: JSON.stringify({
            ...payload,
            stock: initStock,
            recordInitialExpense: fRecordInitialExpense && initStock > 0,
            method: fInitialMethod,
          }),
        });
        onNotice(
          'ok',
          fRecordInitialExpense && initStock > 0
            ? `«${payload.name}» به انبار اضافه شد و هزینه خرید اولیه در صندوق ثبت گردید.`
            : `«${payload.name}» به انبار سالن اضافه شد.`
        );
      }
      setItemModalOpen(false);
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ذخیره اطلاعات کالا');
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteItem = async (item: InventoryItem) => {
    setBusyItemId(item.id);
    try {
      await apiFetch(`/provider/mine/inventory/${item.id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      onNotice('ok', `کالای «${item.name}» از فهرست انبار حذف شد.`);
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در حذف کالا');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleQuickConsume = async (item: InventoryItem, qty: number) => {
    triggerTapHaptic(8);
    setBusyItemId(item.id);
    try {
      const res = await apiFetch<{ item: InventoryItem; lowStockTriggered?: boolean }>(
        `/provider/mine/inventory/${item.id}/adjust`,
        {
          method: 'POST',
          body: JSON.stringify({ action: 'consume', qty }),
        }
      );
      onNotice(
        'ok',
        res.lowStockTriggered
          ? `${toPersianDigits(qty)} ${item.unit} از «${item.name}» کسر شد. هشدار: موجودی به ${toPersianDigits(res.item.stock)} ${item.unit} رسید.`
          : `${toPersianDigits(qty)} ${item.unit} از «${item.name}» کسر شد (موجودی: ${toPersianDigits(res.item.stock)}).`
      );
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ثبت مصرف کالا');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleSubmitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveItem) return;
    setMoveError(null);
    setSavingMove(true);
    try {
      const body: Record<string, unknown> = {
        action: moveType,
        note: moveNote.trim() || undefined,
      };
      if (moveType === 'adjustment') {
        body.newStock = Number(toEnglishDigits(moveNewStock));
      } else {
        body.qty = Number(toEnglishDigits(moveQty));
      }
      if (moveStaffId) body.staffId = moveStaffId;
      if (moveBookingId) body.bookingId = moveBookingId;
      if (moveType === 'restock') {
        body.recordExpense = moveRecordExpense;
        body.method = moveMethod;
        if (moveUnitCost.trim() !== '') {
          body.unitCost = Number(toEnglishDigits(moveUnitCost));
        }
      }
      const res = await apiFetch<{ item: InventoryItem; lowStockTriggered?: boolean; ledgerEntry?: unknown }>(
        `/provider/mine/inventory/${moveItem.id}/adjust`,
        {
          method: 'POST',
          body: JSON.stringify(body),
        }
      );
      let msg = `تراکنش «${MOVEMENT_LABEL[moveType]}» برای ${moveItem.name} ثبت شد (موجودی جدید: ${toPersianDigits(res.item.stock)} ${moveItem.unit}).`;
      if (res.ledgerEntry) msg += ' فاکتور خرید نیز خودکار در صندوق ثبت شد.';
      else if (res.lowStockTriggered) msg += ' این کالا به نقطه هشدار کمبود رسیده است.';
      onNotice('ok', msg);
      setMoveItem(null);
      onRefresh();
    } catch (err) {
      setMoveError(err instanceof Error ? err.message : 'خطا در ثبت تراکنش انبار');
    } finally {
      setSavingMove(false);
    }
  };

  const handleExportKardexCsv = () => {
    const header = [
      'تاریخ و ساعت',
      'نام کالا',
      'نوع عملیات',
      'تغییر',
      'واحد',
      'موجودی قبل',
      'موجودی بعد',
      'بهای کل (تومان)',
      'پرسنل مرتبط',
      'ثبت‌کننده',
      'یادداشت',
    ];
    const rows = filteredMovements.map((m) => [
      safeCsvCell(getJalaaliDateFull(m.createdAt)),
      safeCsvCell(m.itemName),
      safeCsvCell(MOVEMENT_LABEL[m.type]),
      safeCsvCell(m.delta),
      safeCsvCell(m.unit),
      safeCsvCell(m.stockBefore),
      safeCsvCell(m.stockAfter),
      safeCsvCell(m.totalCost),
      safeCsvCell(m.staffName || '-'),
      safeCsvCell(m.recordedByName),
      safeCsvCell(m.note || '-'),
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const jToday = formatJalaliSlash(todayYmd, false).replace(/\//g, '-');
    a.download = `arasteh-inventory-kardex-${jToday}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isExpiringSoon = (expiryDate?: string) => {
    if (!expiryDate) return false;
    const diffMs = Date.parse(expiryDate) - Date.parse(todayYmd);
    return Number.isFinite(diffMs) && diffMs <= 30 * 86400000;
  };

  const isExpired = (expiryDate?: string) => Boolean(expiryDate && expiryDate < todayYmd);

  const previewStock = useMemo(() => {
    if (!moveItem) return 0;
    if (moveType === 'adjustment') {
      const n = Number(toEnglishDigits(moveNewStock));
      return Number.isFinite(n) ? Math.max(0, Math.round(n)) : moveItem.stock;
    }
    const q = Math.max(0, Math.round(Number(toEnglishDigits(moveQty)) || 0));
    return moveType === 'consume' || moveType === 'waste' ? moveItem.stock - q : moveItem.stock + q;
  }, [moveItem, moveType, moveQty, moveNewStock]);

  const previewCost = useMemo(() => {
    if (!moveItem) return 0;
    const unitC =
      moveType === 'restock' && moveUnitCost.trim() !== ''
        ? Math.max(0, Math.round(Number(toEnglishDigits(moveUnitCost)) || 0))
        : moveItem.unitCost;
    const deltaAbs =
      moveType === 'adjustment'
        ? Math.abs(previewStock - moveItem.stock)
        : Math.max(0, Math.round(Number(toEnglishDigits(moveQty)) || 0));
    return deltaAbs * unitC;
  }, [moveItem, moveType, moveQty, moveUnitCost, previewStock]);

  const maxStaffCost = Math.max(1, ...consumptionByStaff.map((s) => s.totalCost || s.totalUnits));
  const maxItemCost = Math.max(1, ...consumptionByItem.map((i) => i.totalCost || i.totalQty));
  const lowOrOutCount = stats.lowItems.length + stats.outItems.length;

  return (
    <div className="space-y-5">
      {/* 4 KPI Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
          <div className="text-xs font-medium text-[var(--mut)]">اقلام فعال انبار</div>
          <div className="mt-1.5 text-xl sm:text-2xl font-extrabold text-[var(--ink)] tabular-nums">
            {toPersianDigits(stats.totalSkus)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
            مجموع {toPersianDigits(stats.totalUnits)} واحد در قفسه
          </div>
        </div>
        <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
          <div className="text-xs font-medium text-[var(--mut)]">ارزش کل موجودی انبار</div>
          <div className="mt-1.5 text-lg sm:text-xl font-extrabold text-[var(--pro-ink)] tabular-nums">
            {formatToman(stats.totalValue)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--mut)]">بر اساس آخرین بهای خرید واحد</div>
        </div>
        <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
          <div className="text-xs font-medium text-[var(--mut)]">نیاز به شارژ / ناموجود</div>
          <div
            className={`mt-1.5 text-xl sm:text-2xl font-extrabold tabular-nums ${
              lowOrOutCount > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {toPersianDigits(lowOrOutCount)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">
            {toPersianDigits(stats.lowItems.length)} کمبود · {toPersianDigits(stats.outItems.length)} ناموجود
          </div>
        </div>
        <div className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
          <div className="text-xs font-medium text-[var(--mut)]">بهای مصرف‌شده این ماه</div>
          <div className="mt-1.5 text-lg sm:text-xl font-extrabold text-[var(--ink)] tabular-nums">
            {formatToman(stats.monthConsumedCost)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--mut)]">شامل برداشت پرسنل و ضایعات</div>
        </div>
      </section>

      {/* Low-Stock Alert Strip */}
      {lowOrOutCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[var(--line)] bg-[var(--status-warn-bg)]/70 px-4 py-3 text-xs text-[var(--status-warn-ink)]">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="font-bold truncate">
              اقلام زیر حداقل موجودی:{' '}
              {[...stats.outItems, ...stats.lowItems]
                .slice(0, 4)
                .map((i) => `${i.name} (${toPersianDigits(i.stock)} ${i.unit})`)
                .join(' · ')}
              {lowOrOutCount > 4 ? ` و ${toPersianDigits(lowOrOutCount - 4)} مورد دیگر` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setTab('stock');
              setStatusFilter(stats.outItems.length > 0 && stats.lowItems.length === 0 ? 'out' : 'low');
            }}
            className="text-xs font-extrabold underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            نمایش اقلام نیازمند شارژ
          </button>
        </div>
      )}

      {/* Navigation Bar & Primary Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl bg-[var(--surface)] p-1 overflow-x-auto no-scrollbar max-w-full">
          {(
            [
              { id: 'stock', label: `موجودی انبار (${toPersianDigits(items.length)})`, icon: Package },
              { id: 'kardex', label: `کاردکس و گردش (${toPersianDigits(movements.length)})`, icon: History },
              { id: 'consumption', label: 'گزارش مصرف پرسنل و کالا', icon: ArrowUpRight },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold whitespace-nowrap shrink-0 transition-colors tabular-nums ${
                  active
                    ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-extrabold text-white hover:bg-[var(--acc-deep)] transition-colors whitespace-nowrap shrink-0"
        >
          <PackagePlus className="h-4 w-4" />
          <span>افزودن کالای جدید</span>
        </button>
      </div>

      {/* TAB 1: Current Stock */}
      {tab === 'stock' && (
        <section className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
          <div className="flex flex-wrap items-center gap-2.5 border-b border-[var(--line)] p-4">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--mut)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجوی نام کالا، کد انبار یا تأمین‌کننده..."
                className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] ps-9 pe-3 text-xs text-[var(--ink)] focus:border-[var(--primary)] focus:outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="فیلتر دسته‌بندی کالا"
              className="h-10 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
            >
              <option value="all">همه دسته‌ها</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 rounded-xl bg-[var(--surface)] p-1">
              {(
                [
                  { id: 'all', label: 'همه' },
                  { id: 'ok', label: 'موجود' },
                  { id: 'low', label: 'کمبود' },
                  { id: 'out', label: 'ناموجود' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                    statusFilter === st.id
                      ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="px-6 py-14 text-center space-y-2">
              <div className="text-sm font-bold text-[var(--ink)]">
                {items.length === 0 ? 'هنوز کالایی در انبار ثبت نشده است' : 'کالایی با این فیلتر یافت نشد'}
              </div>
              <p className="text-xs text-[var(--mut)]">
                {items.length === 0
                  ? 'با دکمه «افزودن کالای جدید» اقلام مصرفی سالن را ثبت کنید تا هر برداشت پرسنل خودکار کسر شود.'
                  : 'فیلترها را پاک کنید تا همه اقلام انبار نمایش داده شوند.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {filteredItems.map((item) => {
                const isOut = item.stock <= 0;
                const isLow = item.stock > 0 && item.stock <= item.minThreshold;
                const barPct = Math.min(100, Math.round((item.stock / Math.max(1, item.minThreshold * 3)) * 100));
                const expired = isExpired(item.expiryDate);
                const expSoon = !expired && isExpiringSoon(item.expiryDate);
                const busy = busyItemId === item.id;

                return (
                  <div
                    key={item.id}
                    className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-4 sm:px-5 py-4 hover:bg-[var(--bg-soft)]/50 transition-colors"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-extrabold text-[var(--ink)]">{item.name}</span>
                        {item.sku && (
                          <>
                            <span aria-hidden="true" className="text-[var(--mut)]">·</span>
                            <span className="text-[11px] font-mono-tabular text-[var(--mut)]">{item.sku}</span>
                          </>
                        )}
                        <span aria-hidden="true" className="text-[var(--mut)]">·</span>
                        <span
                          className={`text-xs font-bold ${
                            isOut
                              ? 'text-rose-700 dark:text-rose-400'
                              : isLow
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {isOut ? 'ناموجود' : isLow ? 'نیاز به شارژ' : 'موجود'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--mut)] tabular-nums">
                        {item.category && (
                          <>
                            <span>{item.category}</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        {item.supplier && (
                          <>
                            <span>تأمین‌کننده: {item.supplier}</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>بهای واحد: {formatToman(item.unitCost)}</span>
                        <span aria-hidden="true">·</span>
                        <span>ارزش کل: {formatToman(item.stock * item.unitCost)}</span>
                        {item.expiryDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                expired
                                  ? 'font-bold text-rose-700 dark:text-rose-400'
                                  : expSoon
                                  ? 'font-bold text-amber-700 dark:text-amber-400'
                                  : ''
                              }
                            >
                              {expired ? 'منقضی شده: ' : 'انقضا: '}
                              {getJalaaliNumericDate(item.expiryDate)}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-3 max-w-sm pt-0.5">
                        <div className="h-1.5 flex-1 rounded-full bg-[var(--surface)] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isOut
                                ? 'bg-rose-500'
                                : isLow
                                ? 'bg-amber-500'
                                : 'bg-[var(--primary)]'
                            }`}
                            style={{ width: `${Math.max(isOut ? 0 : 4, barPct)}%` }}
                          />
                        </div>
                        <span className="text-xs tabular-nums text-[var(--mut)] whitespace-nowrap">
                          <strong className="font-extrabold text-[var(--ink)]">{toPersianDigits(item.stock)}</strong>{' '}
                          {item.unit} از حداقل {toPersianDigits(item.minThreshold)}
                        </span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy || item.stock < 1}
                        onClick={() => handleQuickConsume(item, 1)}
                        className="min-h-[36px] rounded-xl border border-[var(--line)] bg-[var(--card)] px-2.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] disabled:opacity-40 whitespace-nowrap tabular-nums"
                      >
                        −۱
                      </button>
                      <button
                        type="button"
                        disabled={busy || item.stock < 2}
                        onClick={() => handleQuickConsume(item, 2)}
                        className="min-h-[36px] rounded-xl border border-[var(--line)] bg-[var(--card)] px-2.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] disabled:opacity-40 whitespace-nowrap tabular-nums"
                      >
                        −۲
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openMoveModal(item, 'consume')}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>برداشت / تعدیل</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openMoveModal(item, 'restock')}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[var(--primary)] px-3 text-xs font-bold text-white hover:bg-[var(--acc-deep)] whitespace-nowrap"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                        <span>شارژ انبار</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        aria-label={`ویرایش ${item.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--mut)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      {confirmDeleteId === item.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteItem(item)}
                            className="min-h-[32px] rounded-lg bg-rose-600 px-2.5 text-[11px] font-bold text-white whitespace-nowrap"
                          >
                            تأیید حذف
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[32px] rounded-lg px-2 text-[11px] font-bold text-[var(--mut)] hover:text-[var(--ink)]"
                          >
                            لغو
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`حذف ${item.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--mut)] hover:bg-[var(--status-err-bg)] hover:text-[var(--status-err-ink)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: Kardex & Movement History */}
      {tab === 'kardex' && (
        <section className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--line)] p-4">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--mut)]" />
                <input
                  type="search"
                  value={kardexSearch}
                  onChange={(e) => setKardexSearch(e.target.value)}
                  placeholder="جستجو در کاردکس..."
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] ps-9 pe-3 text-xs text-[var(--ink)] focus:border-[var(--primary)] focus:outline-none"
                />
              </div>
              <select
                value={kardexType}
                onChange={(e) => setKardexType(e.target.value as 'all' | InventoryMovementType)}
                aria-label="فیلتر نوع گردش"
                className="h-10 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
              >
                <option value="all">همه عملیات‌ها</option>
                {(Object.keys(MOVEMENT_LABEL) as InventoryMovementType[]).map((k) => (
                  <option key={k} value={k}>
                    {MOVEMENT_LABEL[k]}
                  </option>
                ))}
              </select>
              <select
                value={kardexStaffId}
                onChange={(e) => setKardexStaffId(e.target.value)}
                aria-label="فیلتر پرسنل"
                className="h-10 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
              >
                <option value="all">همه پرسنل</option>
                <option value="none">ثبت عمومی (بدون پرسنل)</option>
                {staff.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={filteredMovements.length === 0}
              onClick={handleExportKardexCsv}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-[var(--pro-ink)]" />
              <span>خروجی اکسل (CSV)</span>
            </button>
          </div>

          {filteredMovements.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-[var(--mut)]">
              هیچ تراکنش انباری مطابق با فیلتر انتخابی ثبت نشده است.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="bg-[var(--surface)] text-[var(--mut)]">
                  <tr>
                    <th className="px-4 py-3 text-start font-bold whitespace-nowrap">کالا و عملیات</th>
                    <th className="px-4 py-3 text-start font-bold whitespace-nowrap">تغییر موجودی</th>
                    <th className="px-4 py-3 text-start font-bold whitespace-nowrap">مانده (قبل ← بعد)</th>
                    <th className="px-4 py-3 text-start font-bold whitespace-nowrap">ارزش کل</th>
                    <th className="px-4 py-3 text-start font-bold whitespace-nowrap">پرسنل / ثبت‌کننده</th>
                    <th className="px-4 py-3 text-start font-bold whitespace-nowrap">تاریخ و ساعت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {filteredMovements.map((m) => {
                    const isPositive = m.delta > 0;
                    return (
                      <tr key={m.id} className="hover:bg-[var(--bg-soft)]/50">
                        <td className="px-4 py-3">
                          <div className="font-bold text-[var(--ink)]">{m.itemName}</div>
                          <div className={`text-[11px] font-semibold mt-0.5 ${MOVEMENT_TONE[m.type]}`}>
                            {MOVEMENT_LABEL[m.type]}
                            {m.note ? <span className="text-[var(--mut)] font-normal"> · {m.note}</span> : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 font-extrabold ${
                              isPositive
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : m.delta < 0
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-[var(--mut)]'
                            }`}
                          >
                            {isPositive ? (
                              <ArrowDownLeft className="h-3.5 w-3.5" />
                            ) : m.delta < 0 ? (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            ) : null}
                            {isPositive ? `+${toPersianDigits(m.delta)}` : toPersianDigits(m.delta)} {m.unit}
                          </span>
                        </td>
                        <td className="px-4 py-3 tabular-nums whitespace-nowrap text-[var(--mut)]">
                          {toPersianDigits(m.stockBefore)} ←{' '}
                          <strong className="text-[var(--ink)]">{toPersianDigits(m.stockAfter)}</strong> {m.unit}
                        </td>
                        <td className="px-4 py-3 tabular-nums whitespace-nowrap text-[var(--ink)]">
                          {m.totalCost > 0 ? formatToman(m.totalCost) : '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-semibold text-[var(--ink)]">{m.staffName || 'عمومی سالن'}</div>
                          <div className="text-[11px] text-[var(--mut)]">
                            ثبت: {m.recordedByName}{' '}
                            {m.recordedByRole === 'staff' ? '(پروفایل متخصص)' : '(مدیر)'}
                          </div>
                        </td>
                        <td className="px-4 py-3 tabular-nums whitespace-nowrap text-[var(--mut)]">
                          {getJalaaliDateFull(m.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Consumption Breakdown */}
      {tab === 'consumption' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-[var(--ink)]">مصرف مواد به تفکیک پرسنل</h3>
            {consumptionByStaff.length === 0 ? (
              <p className="text-xs text-[var(--mut)] py-6 text-center">هنوز برداشت مصرفی ثبت نشده است.</p>
            ) : (
              <div className="space-y-3.5">
                {consumptionByStaff.map((row) => {
                  const pct = Math.round(((row.totalCost || row.totalUnits) / maxStaffCost) * 100);
                  return (
                    <div key={row.staffId} className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[var(--ink)] truncate">{row.staffName}</span>
                        <span className="text-[var(--mut)] tabular-nums shrink-0">
                          {toPersianDigits(row.count)} بار · {toPersianDigits(row.totalUnits)} واحد ·{' '}
                          <strong className="text-[var(--ink)]">{formatToman(row.totalCost)}</strong>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--surface)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--primary)]"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-[20px] border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-[var(--ink)]">پرمصرف‌ترین اقلام انبار</h3>
            {consumptionByItem.length === 0 ? (
              <p className="text-xs text-[var(--mut)] py-6 text-center">هنوز مصرف کالایی ثبت نشده است.</p>
            ) : (
              <div className="space-y-3.5">
                {consumptionByItem.map((row) => {
                  const pct = Math.round(((row.totalCost || row.totalQty) / maxItemCost) * 100);
                  return (
                    <div key={row.itemId} className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[var(--ink)] truncate">{row.itemName}</span>
                        <span className="text-[var(--mut)] tabular-nums shrink-0">
                          {toPersianDigits(row.totalQty)} {row.unit} ·{' '}
                          <strong className="text-[var(--ink)]">{formatToman(row.totalCost)}</strong>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--surface)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-500"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {itemModalOpen && (
        <div
          onClick={() => setItemModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 overflow-y-auto"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveItem}
            className="w-full max-w-lg rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 space-y-4 shadow-2xl my-6"
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h3 className="text-sm font-extrabold text-[var(--ink)]">
                {editingItem ? `ویرایش مشخصات «${editingItem.name}»` : 'تعریف کالای جدید در انبار'}
              </h3>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                aria-label="بستن پنجره"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--mut)] hover:bg-[var(--surface)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">نام کالا یا ماده مصرفی</label>
                <input
                  type="text"
                  required
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  placeholder="مثلاً: لاک ژل نود، ژل سونوگرافی، دستکش نیتریل"
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">دسته‌بندی (اختیاری)</label>
                <input
                  type="text"
                  list="inv-categories-list"
                  value={fCategory}
                  onChange={(e) => setFCategory(e.target.value)}
                  placeholder="مثلاً: مواد ناخن"
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
                />
                <datalist id="inv-categories-list">
                  {CATEGORY_SUGGESTIONS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">کد انبار / SKU (اختیاری)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={fSku}
                  onChange={(e) => setFSku(e.target.value)}
                  placeholder="SKU-104"
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs font-mono-tabular text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">واحد شمارش</label>
                <input
                  type="text"
                  list="inv-units-list"
                  required
                  value={fUnit}
                  onChange={(e) => setFUnit(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
                />
                <datalist id="inv-units-list">
                  {UNIT_SUGGESTIONS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">تأمین‌کننده (اختیاری)</label>
                <input
                  type="text"
                  value={fSupplier}
                  onChange={(e) => setFSupplier(e.target.value)}
                  placeholder="نام شرکت یا فروشگاه"
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
                />
              </div>
            </div>

            <div className={`grid gap-3 ${editingItem ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {!editingItem && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-1">موجودی اولیه</label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={fStock}
                    onChange={(e) => setFStock(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs tabular-nums text-[var(--ink)]"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">حداقل هشدار</label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={fMin}
                  onChange={(e) => setFMin(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs tabular-nums text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">بهای هر واحد (تومان)</label>
                <input
                  type="number"
                  min={0}
                  value={fUnitCost}
                  onChange={(e) => setFUnitCost(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs tabular-nums text-[var(--ink)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">تاریخ انقضا (اختیاری)</label>
                <JalaliDatePicker
                  value={fExpiry}
                  onChange={setFExpiry}
                  allowClear
                  placeholder="انتخاب تاریخ شمسی"
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">توضیح کوتاه (اختیاری)</label>
                <input
                  type="text"
                  value={fNote}
                  onChange={(e) => setFNote(e.target.value)}
                  placeholder="محل نگهداری یا برند..."
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
                />
              </div>
            </div>

            {!editingItem && Number(fStock) > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--ink)] font-semibold">
                  <input
                    type="checkbox"
                    checked={fRecordInitialExpense}
                    onChange={(e) => setFRecordInitialExpense(e.target.checked)}
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  <span>ثبت هزینه خرید اولیه در صندوق</span>
                </label>
                {fRecordInitialExpense && (
                  <select
                    value={fInitialMethod}
                    onChange={(e) => setFInitialMethod(e.target.value as PaymentMethod)}
                    className="h-9 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                  >
                    <option value="pos">کارتخوان</option>
                    <option value="card_transfer">کارت‌به‌کارت</option>
                    <option value="cash">نقدی</option>
                  </select>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] pt-3">
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="min-h-[40px] rounded-xl border border-[var(--line)] px-4 text-xs font-bold text-[var(--ink)]"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingItem}
                className="min-h-[40px] rounded-xl bg-[var(--primary)] px-5 text-xs font-extrabold text-white hover:bg-[var(--acc-deep)] disabled:opacity-50"
              >
                {savingItem ? 'در حال ذخیره...' : editingItem ? 'ذخیره تغییرات' : 'افزودن به انبار'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock Movement Modal */}
      {moveItem && (
        <div
          onClick={() => setMoveItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 overflow-y-auto"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitMovement}
            className="w-full max-w-lg rounded-[22px] border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 space-y-4 shadow-2xl my-6"
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--ink)]">ثبت گردش انبار · {moveItem.name}</h3>
                <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                  موجودی فعلی: {toPersianDigits(moveItem.stock)} {moveItem.unit} · حداقل هشدار:{' '}
                  {toPersianDigits(moveItem.minThreshold)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMoveItem(null)}
                aria-label="بستن پنجره"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--mut)] hover:bg-[var(--surface)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {moveError && (
              <div className="rounded-xl bg-[var(--status-err-bg)] px-3.5 py-2.5 text-xs font-bold text-[var(--status-err-ink)]">
                {moveError}
              </div>
            )}

            {/* Action Selector */}
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1 rounded-xl bg-[var(--surface)] p-1">
              {(
                [
                  { id: 'consume', label: 'برداشت' },
                  { id: 'restock', label: 'خرید / ورود' },
                  { id: 'return', label: 'مرجوعی' },
                  { id: 'waste', label: 'ضایعات' },
                  { id: 'adjustment', label: 'انبارگردانی' },
                ] as const
              ).map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => {
                    setMoveType(act.id);
                    setMoveError(null);
                  }}
                  className={`rounded-lg py-2 text-[11px] font-bold whitespace-nowrap transition-colors ${
                    moveType === act.id
                      ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  {act.label}
                </button>
              ))}
            </div>

            {moveType === 'adjustment' ? (
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                  موجودی واقعی شمارش‌شده ({moveItem.unit})
                </label>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  required
                  value={moveNewStock}
                  onChange={(e) => setMoveNewStock(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-sm font-bold tabular-nums text-[var(--ink)]"
                />
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[var(--ink)]">
                  تعداد ({moveItem.unit})
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="کاهش تعداد"
                    onClick={() => setMoveQty(String(Math.max(1, (Number(moveQty) || 1) - 1)))}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    required
                    value={moveQty}
                    onChange={(e) => setMoveQty(e.target.value)}
                    className="h-10 flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-center text-sm font-extrabold tabular-nums text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    aria-label="افزایش تعداد"
                    onClick={() => setMoveQty(String(Math.min(10000, (Number(moveQty) || 0) + 1)))}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[1, 2, 3, 5, 10, 20].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setMoveQty(String(n))}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[var(--ink)] hover:border-[var(--primary)]"
                    >
                      {toPersianDigits(n)} {moveItem.unit}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                  پرسنل تحویل‌گیرنده / مرتبط (اختیاری)
                </label>
                <select
                  value={moveStaffId}
                  onChange={(e) => setMoveStaffId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
                >
                  <option value="">مصرف عمومی سالن</option>
                  {staff.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.title})
                    </option>
                  ))}
                </select>
              </div>
              {moveType === 'consume' || moveType === 'return' ? (
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-1">اتصال به نوبت (اختیاری)</label>
                  <select
                    value={moveBookingId}
                    onChange={(e) => setMoveBookingId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
                  >
                    <option value="">بدون اتصال به نوبت</option>
                    {recentBookings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.customerName} · {b.serviceTitle} ({getJalaaliNumericDate(b.date)})
                      </option>
                    ))}
                  </select>
                </div>
              ) : moveType === 'restock' ? (
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-1">بهای خرید جدید هر واحد</label>
                  <input
                    type="number"
                    min={0}
                    value={moveUnitCost}
                    onChange={(e) => setMoveUnitCost(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs tabular-nums text-[var(--ink)]"
                  />
                </div>
              ) : null}
            </div>

            {moveType === 'restock' && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={moveRecordExpense}
                    onChange={(e) => setMoveRecordExpense(e.target.checked)}
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  <span>ثبت خودکار فاکتور خرید در هزینه‌های صندوق</span>
                </label>
                {moveRecordExpense && (
                  <select
                    value={moveMethod}
                    onChange={(e) => setMoveMethod(e.target.value as PaymentMethod)}
                    className="h-9 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-[var(--ink)]"
                  >
                    <option value="pos">کارتخوان</option>
                    <option value="card_transfer">کارت‌به‌کارت</option>
                    <option value="cash">نقدی</option>
                  </select>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[var(--ink)] mb-1">یادداشت (اختیاری)</label>
              <input
                type="text"
                value={moveNote}
                onChange={(e) => setMoveNote(e.target.value)}
                placeholder="مثلاً: مصرف اتاق لیزر ۱ یا شماره فاکتور خرید"
                className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface)] px-3.5 py-2.5 text-xs tabular-nums">
              <span className="text-[var(--mut)]">
                موجودی پس از ثبت:{' '}
                <strong
                  className={
                    previewStock < 0
                      ? 'text-rose-700 dark:text-rose-400'
                      : previewStock <= moveItem.minThreshold
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-[var(--ink)]'
                  }
                >
                  {toPersianDigits(previewStock)} {moveItem.unit}
                </strong>
              </span>
              {previewCost > 0 && (
                <span className="text-[var(--mut)]">
                  ارزش تراکنش: <strong className="text-[var(--ink)]">{formatToman(previewCost)}</strong>
                </span>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] pt-3">
              <button
                type="button"
                onClick={() => setMoveItem(null)}
                className="min-h-[40px] rounded-xl border border-[var(--line)] px-4 text-xs font-bold text-[var(--ink)]"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingMove}
                className="min-h-[40px] rounded-xl bg-[var(--primary)] px-5 text-xs font-extrabold text-white hover:bg-[var(--acc-deep)] disabled:opacity-50"
              >
                {savingMove ? 'در حال ثبت...' : `ثبت ${MOVEMENT_LABEL[moveType]}`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
