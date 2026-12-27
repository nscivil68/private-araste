import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarOff,
  Edit3,
  Layers,
  Package,
  Plus,
  Star,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { CUSTOMER_AVATAR_PRESETS } from '../shared/avatars';
import { formatToman, getJalaaliDayLabel, toEnglishDigits, toPersianDigits } from '../shared/fa';
import type {
  ClientPackage,
  InventoryItem,
  ProviderService,
  ProviderStaff,
  SalonClient,
  StaffCompensationType,
  StaffEmploymentType,
  StaffRoleType,
} from '../shared/types';
import { JalaliDatePicker } from './JalaliDatePicker';

const COMP_LABEL: Record<StaffCompensationType, string> = {
  commission: 'فقط پورسانت',
  fixed: 'فقط حقوق ثابت',
  fixed_plus_commission: 'حقوق ثابت + پورسانت',
};

function formatCompensationSummary(member: ProviderStaff): string {
  const role: StaffRoleType = member.staffRole === 'support' ? 'support' : 'service';
  const comp: StaffCompensationType =
    role === 'support' ? 'fixed' : member.compensationType || 'commission';
  const base = member.baseSalary ?? 0;
  const pct = member.commissionPct ?? 0;
  if (comp === 'fixed') return `حقوق ثابت: ${formatToman(base)}`;
  if (comp === 'fixed_plus_commission') {
    return `ثابت ${formatToman(base)} + ${toPersianDigits(pct)}٪ پورسانت`;
  }
  return `پورسانت: ${toPersianDigits(pct)}٪`;
}

function cleanMobileInput(raw: string): string {
  const digits = toEnglishDigits(raw).replace(/\D/g, '');
  if (digits.startsWith('98') && digits.length === 12) return `0${digits.slice(2)}`;
  if (digits.startsWith('9') && digits.length === 10) return `0${digits}`;
  return digits.slice(0, 11);
}

interface SalonOperationsHubProps {
  packages: ClientPackage[];
  inventory: InventoryItem[];
  staff: ProviderStaff[];
  services?: ProviderService[];
  clients: SalonClient[];
  initialTab?: 'packages' | 'shifts';
  tabRequestSeq?: number;
  onOpenInventory?: () => void;
  onRefresh: () => void;
  onNotice: (type: 'ok' | 'err', text: string) => void;
}

export function SalonOperationsHub({
  packages,
  inventory,
  staff,
  services = [],
  clients,
  initialTab = 'packages',
  tabRequestSeq = 0,
  onOpenInventory,
  onRefresh,
  onNotice,
}: SalonOperationsHubProps) {
  const [subTab, setSubTab] = useState<'packages' | 'inventory' | 'shifts'>(initialTab);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab, tabRequestSeq]);

  // New Client Package form
  const [pkgClientId, setPkgClientId] = useState(clients[0]?.id || '');
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgSessions, setPkgSessions] = useState(6);
  const [pkgPrice, setPkgPrice] = useState(6000000);
  const [pkgPaid, setPkgPaid] = useState(6000000);

  // Staff Leave Date, Filter & Create/Edit form
  const [staffFilter, setStaffFilter] = useState<'all' | 'service' | 'support'>('all');
  const [leaveDatesInput, setLeaveDatesInput] = useState<Record<string, string>>({});
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffTitle, setNewStaffTitle] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<StaffRoleType>('service');
  const [newStaffEmployment, setNewStaffEmployment] = useState<StaffEmploymentType>('in_house');
  const [newStaffComp, setNewStaffComp] = useState<StaffCompensationType>('fixed_plus_commission');
  const [newStaffBaseSalary, setNewStaffBaseSalary] = useState<number>(12000000);
  const [newStaffCommission, setNewStaffCommission] = useState<number>(25);
  const [newStaffMobile, setNewStaffMobile] = useState('');
  const [newStaffBio, setNewStaffBio] = useState('');
  const [newStaffYears, setNewStaffYears] = useState(3);
  const [newStaffAvatar, setNewStaffAvatar] = useState(CUSTOMER_AVATAR_PRESETS[0].url);
  const [newStaffServiceIds, setNewStaffServiceIds] = useState<string[]>([]);
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [updatingStaffId, setUpdatingStaffId] = useState<string | null>(null);

  // Edit Staff Modal state
  const [editingStaff, setEditingStaff] = useState<ProviderStaff | null>(null);
  const [editName, setEditName] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editRole, setEditRole] = useState<StaffRoleType>('service');
  const [editEmployment, setEditEmployment] = useState<StaffEmploymentType>('in_house');
  const [editComp, setEditComp] = useState<StaffCompensationType>('commission');
  const [editBaseSalary, setEditBaseSalary] = useState<number>(0);
  const [editCommission, setEditCommission] = useState<number>(0);
  const [editMobile, setEditMobile] = useState('');
  const [editYears, setEditYears] = useState<number>(0);
  const [editBio, setEditBio] = useState('');
  const [editAvatar, setEditAvatar] = useState(CUSTOMER_AVATAR_PRESETS[0].url);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (!editingStaff) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingEdit) setEditingStaff(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingStaff, savingEdit]);

  const handleCreatePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/provider/mine/packages', {
        method: 'POST',
        body: JSON.stringify({
          clientId: pkgClientId || clients[0]?.id,
          title: pkgTitle,
          totalSessions: pkgSessions,
          totalPrice: pkgPrice,
          paidAmount: pkgPaid,
          method: 'pos',
        }),
      });
      setPkgTitle('');
      onNotice('ok', 'پکیج جدید ثبت شد و مبلغ پرداختی در صندوق لحاظ گردید.');
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ثبت پکیج');
    }
  };

  const handleConsumeSession = async (pkgId: string) => {
    try {
      await apiFetch(`/provider/mine/packages/${pkgId}/consume`, { method: 'POST' });
      onNotice('ok', '۱ جلسه از پکیج مشتری مصرف و تاریخ مراجعه بعدی تنظیم شد.');
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ثبت جلسه');
    }
  };


  const handleAddStaffLeave = async (member: ProviderStaff) => {
    const newDate = leaveDatesInput[member.id];
    if (!newDate) return;
    const current = member.offDates || [];
    if (current.includes(newDate)) return;
    try {
      await apiFetch(`/provider/mine/staff/${member.id}/leave`, {
        method: 'PUT',
        body: JSON.stringify({ offDates: [...current, newDate] }),
      });
      setLeaveDatesInput((prev) => ({ ...prev, [member.id]: '' }));
      onNotice('ok', `تاریخ مرخصی برای ${member.name} ثبت شد و پذیرش از تداخل جلوگیری می‌کند.`);
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در ثبت مرخصی');
    }
  };

  const handleRemoveStaffLeave = async (member: ProviderStaff, dateToRemove: string) => {
    const next = (member.offDates || []).filter((d) => d !== dateToRemove);
    try {
      await apiFetch(`/provider/mine/staff/${member.id}/leave`, {
        method: 'PUT',
        body: JSON.stringify({ offDates: next }),
      });
      onRefresh();
    } catch {
      // ignore
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffName.trim()) return;
    const normalizedMobile = newStaffMobile.trim() ? cleanMobileInput(newStaffMobile) : '';
    if (normalizedMobile && !/^09\d{9}$/.test(normalizedMobile)) {
      onNotice('err', 'شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.');
      return;
    }
    const effectiveComp: StaffCompensationType =
      newStaffRole === 'support' ? 'fixed' : newStaffComp;
    setCreatingStaff(true);
    try {
      await apiFetch('/provider/mine/staff', {
        method: 'POST',
        body: JSON.stringify({
          name: newStaffName.trim(),
          title:
            newStaffTitle.trim() ||
            (newStaffRole === 'support' ? 'منشی و پذیرش' : 'متخصص سالن'),
          staffRole: newStaffRole,
          employmentType: newStaffEmployment,
          compensationType: effectiveComp,
          baseSalary: effectiveComp === 'commission' ? 0 : Math.max(0, Math.round(newStaffBaseSalary || 0)),
          commissionPct:
            newStaffRole === 'support' || effectiveComp === 'fixed'
              ? 0
              : Math.max(0, Math.min(90, Number(newStaffCommission) || 0)),
          mobile: normalizedMobile || undefined,
          bio: newStaffRole === 'support' ? '' : newStaffBio.trim(),
          yearsExperience: newStaffRole === 'support' ? 0 : newStaffYears,
          avatarUrl: newStaffAvatar,
          serviceIds: newStaffRole === 'support' ? [] : newStaffServiceIds,
        }),
      });
      const addedRole = newStaffRole;
      setNewStaffName('');
      setNewStaffTitle('');
      setNewStaffMobile('');
      setNewStaffBio('');
      setNewStaffServiceIds([]);
      onNotice(
        'ok',
        addedRole === 'support'
          ? 'پرسنل اداری جدید اضافه شد و در بخش حقوق و دستمزد حسابداری قرار گرفت.'
          : normalizedMobile
          ? 'متخصص جدید اضافه شد و پروفایل اختصاصی مشاهده کارکرد و درآمد با شماره موبایل او فعال گردید.'
          : 'متخصص جدید اضافه شد و در فرم رزرو مشتریان نمایش داده می‌شود.'
      );
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در افزودن همکار');
    } finally {
      setCreatingStaff(false);
    }
  };

  const openEditStaffModal = (member: ProviderStaff) => {
    const role: StaffRoleType = member.staffRole === 'support' ? 'support' : 'service';
    setEditingStaff(member);
    setEditName(member.name);
    setEditTitle(member.title);
    setEditRole(role);
    setEditEmployment(member.employmentType === 'freelance' ? 'freelance' : 'in_house');
    setEditComp(role === 'support' ? 'fixed' : member.compensationType || 'commission');
    setEditBaseSalary(member.baseSalary ?? 0);
    setEditCommission(role === 'support' ? 0 : member.commissionPct ?? 0);
    setEditMobile(member.mobile || '');
    setEditYears(member.yearsExperience ?? 0);
    setEditBio(member.bio || '');
    setEditAvatar(member.avatarUrl || CUSTOMER_AVATAR_PRESETS[0].url);
    setEditError(null);
  };

  const handleSaveEditStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    if (!editName.trim()) {
      setEditError('نام و نام خانوادگی الزامی است.');
      return;
    }
    const normalizedMobile = editMobile.trim() ? cleanMobileInput(editMobile) : '';
    if (normalizedMobile && !/^09\d{9}$/.test(normalizedMobile)) {
      setEditError('شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.');
      return;
    }
    const effectiveComp: StaffCompensationType = editRole === 'support' ? 'fixed' : editComp;
    setSavingEdit(true);
    setEditError(null);
    try {
      await apiFetch(`/provider/mine/staff/${editingStaff.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          title: editTitle.trim() || (editRole === 'support' ? 'منشی و پذیرش' : 'متخصص سالن'),
          staffRole: editRole,
          employmentType: editEmployment,
          compensationType: effectiveComp,
          baseSalary: effectiveComp === 'commission' ? 0 : Math.max(0, Math.round(editBaseSalary || 0)),
          commissionPct:
            editRole === 'support' || effectiveComp === 'fixed'
              ? 0
              : Math.max(0, Math.min(90, Number(editCommission) || 0)),
          mobile: normalizedMobile,
          yearsExperience: editRole === 'support' ? 0 : editYears,
          bio: editRole === 'support' ? '' : editBio.trim(),
          avatarUrl: editAvatar,
        }),
      });
      setEditingStaff(null);
      onNotice('ok', 'مشخصات و قرارداد همکار با موفقیت به‌روزرسانی شد.');
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در ذخیره تغییرات همکار';
      setEditError(msg);
      onNotice('err', msg);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleStaffService = async (member: ProviderStaff, srvId: string) => {
    const current = member.serviceIds || [];
    const next = current.includes(srvId) ? current.filter((id) => id !== srvId) : [...current, srvId];
    setUpdatingStaffId(member.id);
    try {
      await apiFetch(`/provider/mine/staff/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ serviceIds: next }),
      });
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در به‌روزرسانی خدمات متخصص');
    } finally {
      setUpdatingStaffId(null);
    }
  };

  const handleToggleStaffActive = async (member: ProviderStaff) => {
    setUpdatingStaffId(member.id);
    try {
      await apiFetch(`/provider/mine/staff/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !member.isActive }),
      });
      onNotice('ok', member.isActive ? `${member.name} غیرفعال شد.` : `${member.name} مجدداً فعال شد.`);
      onRefresh();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'خطا در تغییر وضعیت متخصص');
    } finally {
      setUpdatingStaffId(null);
    }
  };

  const lowStockCount = inventory.filter((i) => i.stock <= i.minThreshold).length;
  const serviceStaffCount = staff.filter((s) => s.staffRole !== 'support').length;
  const supportStaffCount = staff.filter((s) => s.staffRole === 'support').length;
  const filteredStaff = staff.filter((s) => {
    if (staffFilter === 'service') return s.staffRole !== 'support';
    if (staffFilter === 'support') return s.staffRole === 'support';
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('packages')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap ${
              subTab === 'packages' ? 'bg-[var(--primary)] text-white' : 'bg-[var(--surface)] text-[var(--mut)]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>پکیج‌های جلسه‌ای مشتریان ({toPersianDigits(packages.length)})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('shifts')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap ${
              subTab === 'shifts' ? 'bg-[var(--primary)] text-white' : 'bg-[var(--surface)] text-[var(--mut)]'
            }`}
          >
            <CalendarOff className="h-3.5 w-3.5" />
            <span>پرسنل، قراردادها و شیفت ({toPersianDigits(staff.length)})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (onOpenInventory) {
                onOpenInventory();
              } else {
                setSubTab('inventory');
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap ${
              subTab === 'inventory'
                ? 'bg-[var(--primary)] text-white'
                : 'border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--ink)] hover:border-[var(--pro)]'
            }`}
          >
            <Package className="h-3.5 w-3.5 text-[var(--pro-ink)]" />
            <span>
              انبارداری و مصرف مواد
              {lowStockCount > 0 ? ` (${toPersianDigits(lowStockCount)} کمبود)` : ''}
            </span>
          </button>
        </div>
      </div>

      {/* 1. Client Session Packages Tracker */}
      {subTab === 'packages' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreatePackage}
            className="lg:col-span-4 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
              <Plus className="h-4 w-4 text-[#E8457F]" />
              <span>فروش پکیج دوره‌ای جدید</span>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1">مشتری</label>
              <select
                value={pkgClientId || clients[0]?.id || ''}
                onChange={(e) => setPkgClientId(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({toPersianDigits(c.mobile)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1">عنوان دوره / پکیج</label>
              <input
                type="text"
                required
                value={pkgTitle}
                onChange={(e) => setPkgTitle(e.target.value)}
                placeholder="مثلاً: پکیج ۶ جلسه‌ای لیزر یا ترمیم ناخن"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">تعداد جلسات</label>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={pkgSessions}
                  onChange={(e) => setPkgSessions(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">مبلغ کل (تومان)</label>
                <input
                  type="number"
                  value={pkgPrice}
                  onChange={(e) => setPkgPrice(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1">مبلغ دریافت‌شده الان (ثبت در صندوق)</label>
              <input
                type="number"
                value={pkgPaid}
                onChange={(e) => setPkgPaid(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
              />
            </div>
            <button type="submit" className="w-full rounded-xl brand-gradient py-2.5 text-xs font-semibold text-white">
              ثبت پکیج و واریز به صندوق
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {packages.map((pk) => {
              const pct = Math.min(100, Math.round((pk.usedSessions / Math.max(1, pk.totalSessions)) * 100));
              const remainingSessions = Math.max(0, pk.totalSessions - pk.usedSessions);
              return (
                <div key={pk.id} className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-[var(--ink)]">
                        {pk.clientName} · {pk.title}
                      </div>
                      <div className="text-xs text-[var(--mut)] mt-0.5 tabular-nums">
                        انجام‌شده: {toPersianDigits(pk.usedSessions)} از {toPersianDigits(pk.totalSessions)} جلسه · باقیمانده:{' '}
                        {toPersianDigits(remainingSessions)} جلسه · پرداختی: {formatToman(pk.paidAmount)} از{' '}
                        {formatToman(pk.totalPrice)}
                      </div>
                      {pk.nextDueDate && (
                        <div className="text-[11px] text-[#3B6FF0] mt-0.5">
                          موعد جلسه بعدی: {getJalaaliDayLabel(pk.nextDueDate)}
                        </div>
                      )}
                    </div>
                    {pk.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => handleConsumeSession(pk.id)}
                        className="rounded-xl bg-[#1F9D6B] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                      >
                        ثبت انجام ۱ جلسه
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-[#1F9D6B]">تکمیل‌شده</span>
                    )}
                  </div>
                  <div className="h-2 w-full rounded-full bg-[var(--surface)] overflow-hidden">
                    <div className="h-full rounded-full brand-gradient transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Inventory Shortcut (Dedicated Inventory Module) */}
      {subTab === 'inventory' && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-extrabold text-[var(--ink)]">بخش اختصاصی انبارداری و مصرف مواد</h3>
            <p className="text-xs text-[var(--mut)] leading-relaxed">
              مدیریت کامل کالاها، کاردکس گردش، کسر خودکار مصرف پرسنل، هشدار کمبود موجودی و خروجی اکسل در صفحه اختصاصی انبارداری قرار دارد.
            </p>
            <div className="text-xs text-[var(--ink)] tabular-nums pt-1">
              تعداد کل اقلام: <strong>{toPersianDigits(inventory.length)}</strong>
              {lowStockCount > 0 ? ` · ${toPersianDigits(lowStockCount)} قلم زیر نقطه هشدار` : ' · وضعیت موجودی مطلوب'}
            </div>
          </div>
          {onOpenInventory && (
            <button
              type="button"
              onClick={onOpenInventory}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-white hover:bg-[var(--acc-deep)] transition-colors whitespace-nowrap shrink-0"
            >
              <span>ورود به انبارداری سالن</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* 3. Staff, Compensation Models, Assigned Services & Leave Calendar */}
      {subTab === 'shifts' && (
        <div className="space-y-6">
          {/* Add New Staff Form */}
          <form
            onSubmit={handleCreateStaff}
            className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--ink)]">
                <UserPlus className="h-4 w-4 text-[var(--primary)]" />
                <span>افزودن همکار جدید به سالن</span>
              </div>
              <span className="text-[11px] text-[var(--mut)]">
                پروفایل اختصاصی فقط برای نیروهای سرویس‌دهنده فعال می‌شود
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">نام و نام خانوادگی</label>
                <input
                  type="text"
                  required
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  placeholder="مثلاً: کیمیا رستگار"
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">نقش در سالن</label>
                <select
                  value={newStaffRole}
                  onChange={(e) => {
                    const nextRole = e.target.value as StaffRoleType;
                    setNewStaffRole(nextRole);
                    if (nextRole === 'support') {
                      setNewStaffComp('fixed');
                      setNewStaffCommission(0);
                      setNewStaffServiceIds([]);
                    }
                  }}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                >
                  <option value="service">سرویس‌دهنده (متخصص)</option>
                  <option value="support">اداری و پشتیبانی (منشی)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">عنوان شغلی</label>
                <input
                  type="text"
                  value={newStaffTitle}
                  onChange={(e) => setNewStaffTitle(e.target.value)}
                  placeholder={newStaffRole === 'support' ? 'مثلاً: منشی و پذیرش' : 'مثلاً: متخصص ناخن و مانیکور'}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">نوع همکاری</label>
                <select
                  value={newStaffEmployment}
                  onChange={(e) => setNewStaffEmployment(e.target.value as StaffEmploymentType)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                >
                  <option value="in_house">داخل سالن (ثابت)</option>
                  <option value="freelance">همکار آزاد / غیرحضوری ثابت</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">مدل حقوق و دستمزد</label>
                <select
                  value={newStaffRole === 'support' ? 'fixed' : newStaffComp}
                  disabled={newStaffRole === 'support'}
                  onChange={(e) => {
                    const next = e.target.value as StaffCompensationType;
                    setNewStaffComp(next);
                    if (next === 'fixed') setNewStaffCommission(0);
                    if (next === 'commission') setNewStaffBaseSalary(0);
                    if (next === 'fixed_plus_commission' && newStaffCommission === 0) setNewStaffCommission(20);
                  }}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] disabled:opacity-65"
                >
                  <option value="fixed_plus_commission">حقوق ثابت + پورسانت</option>
                  <option value="commission">فقط پورسانت</option>
                  <option value="fixed">فقط حقوق ثابت</option>
                </select>
              </div>

              {(newStaffRole === 'support' || newStaffComp !== 'commission') && (
                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    حقوق ثابت ماهانه (تومان)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500000}
                    value={newStaffBaseSalary}
                    onChange={(e) => setNewStaffBaseSalary(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular text-[var(--ink)] tabular-nums"
                  />
                </div>
              )}

              {newStaffRole !== 'support' && newStaffComp !== 'fixed' && (
                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    پورسانت (٪ — محرمانه)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={newStaffCommission}
                    onChange={(e) => setNewStaffCommission(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular text-[var(--ink)] tabular-nums"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                  شماره موبایل ورود {newStaffRole === 'support' ? '(غیرفعال برای پروفایل)' : '(اختیاری)'}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  inputMode="numeric"
                  value={toPersianDigits(newStaffMobile)}
                  onChange={(e) => setNewStaffMobile(cleanMobileInput(e.target.value))}
                  placeholder="۰۹۱۲۰۰۰۰۰۰۰"
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] tabular-nums"
                />
                <p className="mt-1 text-[10px] leading-snug text-[var(--mut)]">
                  {newStaffRole === 'service'
                    ? 'با ثبت موبایل، پروفایل اختصاصی مشاهده کارکرد و درآمد خودکار فعال می‌شود.'
                    : 'پرسنل اداری و منشی پروفایل اختصاصی و نمایش در رزرو ندارند.'}
                </p>
              </div>
            </div>

            {newStaffRole === 'service' && (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-2">
                    <label className="block text-xs font-medium text-[var(--ink)] mb-1">سابقه (سال)</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={newStaffYears}
                      onChange={(e) => setNewStaffYears(Number(e.target.value))}
                      className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular text-[var(--ink)] tabular-nums"
                    />
                  </div>
                  <div className="lg:col-span-5">
                    <label className="block text-xs font-medium text-[var(--ink)] mb-1">معرفی کوتاه (اختیاری)</label>
                    <input
                      type="text"
                      value={newStaffBio}
                      onChange={(e) => setNewStaffBio(e.target.value)}
                      placeholder="مهارت‌ها و سبک کاری جهت نمایش به مشتریان..."
                      className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                    />
                  </div>
                  <div className="lg:col-span-5">
                    <label className="block text-xs font-medium text-[var(--ink)] mb-1">تصویر آواتار</label>
                    <div className="flex items-center gap-2">
                      {CUSTOMER_AVATAR_PRESETS.map((preset) => (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() => setNewStaffAvatar(preset.url)}
                          className={`rounded-full p-0.5 border-2 transition-colors ${
                            newStaffAvatar === preset.url ? 'border-[var(--primary)]' : 'border-transparent'
                          }`}
                          title={preset.label}
                        >
                          <img
                            src={preset.url}
                            alt={preset.label}
                            referrerPolicy="no-referrer"
                            className="h-9 w-9 rounded-full bg-[var(--surface)]"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {services.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[var(--ink)]">
                      خدمات قابل انجام توسط این متخصص{' '}
                      <span className="text-[11px] text-[var(--mut)]">(بدون تیک = همه خدمات سالن)</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {services.map((srv) => {
                        const checked = newStaffServiceIds.includes(srv.id);
                        return (
                          <label
                            key={srv.id}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs cursor-pointer transition-colors ${
                              checked
                                ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--ink)] font-semibold'
                                : 'border-[var(--line)] bg-[var(--bg)] text-[var(--mut)]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setNewStaffServiceIds((prev) =>
                                  prev.includes(srv.id) ? prev.filter((id) => id !== srv.id) : [...prev, srv.id]
                                )
                              }
                              className="h-3.5 w-3.5 accent-[var(--primary)]"
                            />
                            <span>{srv.title}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}

            <button
              type="submit"
              disabled={creatingStaff}
              className="rounded-xl bg-[var(--primary)] hover:bg-[var(--acc-deep)] px-5 py-2.5 text-xs font-bold text-white transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {creatingStaff
                ? 'در حال ثبت...'
                : newStaffRole === 'support'
                ? 'افزودن پرسنل اداری'
                : 'افزودن متخصص'}
            </button>
          </form>

          {/* Role Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold text-[var(--ink)]">فهرست پرسنل و قراردادها</h3>
            <div className="flex items-center gap-1 rounded-xl bg-[var(--surface)] p-1">
              {(
                [
                  { id: 'all', label: `همه (${toPersianDigits(staff.length)})` },
                  { id: 'service', label: `سرویس‌دهنده (${toPersianDigits(serviceStaffCount)})` },
                  { id: 'support', label: `اداری و پشتیبانی (${toPersianDigits(supportStaffCount)})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStaffFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors tabular-nums ${
                    staffFilter === tab.id
                      ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Existing Staff Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredStaff.map((member) => {
              const busy = updatingStaffId === member.id;
              const isSupport = member.staffRole === 'support';
              const comp: StaffCompensationType = isSupport
                ? 'fixed'
                : member.compensationType || 'commission';
              const employmentLabel =
                member.employmentType === 'freelance' ? 'همکار آزاد' : 'داخل سالن';
              return (
                <div
                  key={member.id}
                  className={`rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4 ${
                    member.isActive ? '' : 'opacity-65'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3 min-w-0">
                      <img
                        src={member.avatarUrl || '/avatars/avatar-f-1.svg'}
                        alt={member.name}
                        referrerPolicy="no-referrer"
                        className="h-11 w-11 rounded-full border border-[var(--line)] object-cover bg-[var(--surface)] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[var(--ink)] truncate">{member.name}</div>
                        <div className="text-xs text-[var(--mut)] truncate">{member.title}</div>
                        {!isSupport && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                            <span className="inline-flex items-center gap-0.5 text-[var(--ink)] font-semibold">
                              <Star className="h-3 w-3 fill-[#E8A317] text-[#E8A317]" />
                              {toPersianDigits((member.ratingAvg ?? 4.8).toFixed(1))}
                            </span>
                            <span>({toPersianDigits(member.ratingCount ?? 0)} نظر)</span>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openEditStaffModal(member)}
                        aria-label={`ویرایش ${member.name}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-2 py-1 text-[11px] font-semibold text-[var(--ink)] hover:border-[var(--pro)] whitespace-nowrap"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>ویرایش</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleStaffActive(member)}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-semibold whitespace-nowrap ${
                          member.isActive
                            ? 'border-[var(--line)] text-[var(--mut)] hover:text-[#D64545]'
                            : 'border-[#1F9D6B]/40 text-[#1F9D6B]'
                        }`}
                      >
                        {member.isActive ? 'غیرفعال' : 'فعال'}
                      </button>
                    </div>
                  </div>

                  {/* Role, Compensation & Profile Status (Plain Text, Zero Pills) */}
                  <div className="space-y-1 border-t border-[var(--line)] pt-3 text-[11px]">
                    <div className="text-[var(--mut)]">
                      <span className={isSupport ? 'font-bold text-[var(--ink)]' : 'font-semibold text-[var(--ink)]'}>
                        {isSupport ? 'اداری و پشتیبانی (منشی)' : employmentLabel}
                      </span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span>{COMP_LABEL[comp]}</span>
                    </div>
                    <div className="font-semibold text-[var(--ink)] tabular-nums">
                      {formatCompensationSummary(member)}
                    </div>
                    <div className="pt-0.5 tabular-nums">
                      {isSupport ? (
                        <span className="text-[var(--mut)]">بدون پروفایل (ثبت فقط در لیست حقوق)</span>
                      ) : member.mobile && member.isActive ? (
                        <span className="font-semibold text-[var(--pro-ink)]">
                          پروفایل فعال · <span dir="ltr">{toPersianDigits(member.mobile)}</span>
                        </span>
                      ) : member.mobile ? (
                        <span className="text-[var(--mut)]">
                          پروفایل غیرفعال · <span dir="ltr">{toPersianDigits(member.mobile)}</span>
                        </span>
                      ) : (
                        <span className="font-medium text-[#B45309] dark:text-[#FCD364]">
                          بدون موبایل ورود (برای فعال‌سازی پروفایل ویرایش کنید)
                        </span>
                      )}
                    </div>
                  </div>

                  {!isSupport && services.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-[var(--line)]">
                      <div className="text-xs font-medium text-[var(--ink)]">
                        خدمات اختصاصی{' '}
                        <span className="text-[10px] font-normal text-[var(--mut)]">(خالی = همه خدمات)</span>
                      </div>
                      <div className="space-y-1">
                        {services.map((srv) => {
                          const checked = Boolean(member.serviceIds?.includes(srv.id));
                          return (
                            <label
                              key={srv.id}
                              className="flex items-center gap-2 rounded-lg px-2 py-1 text-[11px] text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                disabled={busy}
                                checked={checked}
                                onChange={() => handleToggleStaffService(member, srv.id)}
                                className="h-3.5 w-3.5 accent-[var(--primary)]"
                              />
                              <span className="truncate">{srv.title}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 pt-2 border-t border-[var(--line)]">
                    <div className="text-xs font-medium text-[var(--ink)]">روزهای مرخصی و غیرفعال:</div>
                    {!member.offDates || member.offDates.length === 0 ? (
                      <p className="text-[11px] text-[var(--mut)]">تمامی روزهای کاری هفته فعال است.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {member.offDates.map((d) => (
                          <div
                            key={d}
                            className="flex items-center justify-between rounded-xl bg-[var(--surface)] px-3 py-1.5 text-xs tabular-nums"
                          >
                            <span className="text-[var(--ink)]">{getJalaaliDayLabel(d)}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveStaffLeave(member, d)}
                              className="text-[var(--mut)] hover:text-[#D64545]"
                              aria-label="حذف مرخصی"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 pt-2 border-t border-[var(--line)]">
                    <JalaliDatePicker
                      value={leaveDatesInput[member.id] || ''}
                      onChange={(val) => setLeaveDatesInput((prev) => ({ ...prev, [member.id]: val }))}
                      placeholder="انتخاب روز مرخصی (شمسی)"
                      className="flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddStaffLeave(member)}
                      className="rounded-xl bg-[var(--ink)] px-3 py-1.5 text-xs font-semibold text-[var(--card)] whitespace-nowrap"
                    >
                      ثبت مرخصی
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Edit Staff Modal */}
      {editingStaff && (
        <div
          onClick={() => !savingEdit && setEditingStaff(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="ویرایش همکار و قرارداد"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveEditStaff}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--ink)]">ویرایش مشخصات و قرارداد</h3>
                <p className="text-[11px] text-[var(--mut)] mt-0.5">{editingStaff.name}</p>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingStaff(null)}
                aria-label="بستن"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--mut)] hover:bg-[var(--surface)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {editError && (
              <div className="rounded-xl bg-[var(--status-err-bg)] px-3 py-2 text-xs font-semibold text-[var(--status-err-ink)]">
                {editError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">نام و نام خانوادگی</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">عنوان شغلی</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">نقش در سالن</label>
                <select
                  value={editRole}
                  onChange={(e) => {
                    const next = e.target.value as StaffRoleType;
                    setEditRole(next);
                    if (next === 'support') {
                      setEditComp('fixed');
                      setEditCommission(0);
                    }
                  }}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                >
                  <option value="service">سرویس‌دهنده (متخصص)</option>
                  <option value="support">اداری و پشتیبانی (منشی)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">نوع همکاری</label>
                <select
                  value={editEmployment}
                  onChange={(e) => setEditEmployment(e.target.value as StaffEmploymentType)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                >
                  <option value="in_house">داخل سالن (ثابت)</option>
                  <option value="freelance">همکار آزاد / غیرحضوری ثابت</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">مدل پرداخت و حقوق</label>
                <select
                  value={editRole === 'support' ? 'fixed' : editComp}
                  disabled={editRole === 'support'}
                  onChange={(e) => {
                    const next = e.target.value as StaffCompensationType;
                    setEditComp(next);
                    if (next === 'fixed') setEditCommission(0);
                    if (next === 'commission') setEditBaseSalary(0);
                  }}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] disabled:opacity-65"
                >
                  <option value="fixed_plus_commission">حقوق ثابت + پورسانت</option>
                  <option value="commission">فقط پورسانت</option>
                  <option value="fixed">فقط حقوق ثابت</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">شماره موبایل ورود</label>
                <input
                  type="tel"
                  dir="ltr"
                  inputMode="numeric"
                  value={toPersianDigits(editMobile)}
                  onChange={(e) => setEditMobile(cleanMobileInput(e.target.value))}
                  placeholder="۰۹۱۲۰۰۰۰۰۰۰"
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] tabular-nums"
                />
              </div>
              {(editRole === 'support' || editComp !== 'commission') && (
                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">حقوق ثابت ماهانه (تومان)</label>
                  <input
                    type="number"
                    min={0}
                    step={500000}
                    value={editBaseSalary}
                    onChange={(e) => setEditBaseSalary(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] tabular-nums"
                  />
                </div>
              )}
              {editRole !== 'support' && editComp !== 'fixed' && (
                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">درصد پورسانت (٪)</label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={editCommission}
                    onChange={(e) => setEditCommission(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] tabular-nums"
                  />
                </div>
              )}
            </div>

            {editingStaff.staffRole !== 'support' && editRole === 'support' && (
              <div className="rounded-xl bg-[var(--status-warn-bg)] px-3 py-2 text-[11px] font-semibold text-[var(--status-warn-ink)]">
                با تغییر نقش به اداری و پشتیبانی، دسترسی پروفایل اختصاصی و نمایش در لیست رزرو آنلاین غیرفعال می‌شود.
              </div>
            )}

            {editRole === 'service' && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">سابقه (سال)</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={editYears}
                    onChange={(e) => setEditYears(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] tabular-nums"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">معرفی کوتاه</label>
                  <input
                    type="text"
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1">تصویر آواتار</label>
              <div className="flex items-center gap-2">
                {CUSTOMER_AVATAR_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setEditAvatar(preset.url)}
                    className={`rounded-full p-0.5 border-2 transition-colors ${
                      editAvatar === preset.url ? 'border-[var(--primary)]' : 'border-transparent'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.label}
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 rounded-full bg-[var(--surface)]"
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] pt-3">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingStaff(null)}
                className="rounded-xl border border-[var(--line)] px-4 py-2 text-xs font-bold text-[var(--ink)] whitespace-nowrap"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="rounded-xl bg-[var(--primary)] hover:bg-[var(--acc-deep)] px-5 py-2 text-xs font-bold text-white disabled:opacity-50 whitespace-nowrap"
              >
                {savingEdit ? 'در حال ذخیره...' : 'ذخیره تغییرات'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
