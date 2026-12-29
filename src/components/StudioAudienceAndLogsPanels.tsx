import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  FileJson,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { downloadProjectZip } from '../lib/exportProjectZip';
import {
  AUDIT_ACTION_LABELS_FA,
  exportJsonFile,
  formatUptimeFa,
  ROLE_LABELS_FA,
  type AdminOverviewPayload,
} from '../lib/studioHelpers';
import {
  BOOKING_STATUS_LABEL,
  formatToman,
  getJalaaliDateFull,
  getJalaaliNumericDate,
  RISK_TIER_LABEL,
  toPersianDigits,
  VERIFICATION_STATUS_LABEL,
} from '../shared/fa';
import type { Audience, BookingStatus, RiskTier, User, UserRole } from '../shared/types';
import { DeveloperDossiersSubView, getBookingStatusClass } from './DeveloperCommandCenter';

interface PanelCallbacks {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
  onRefresh: (refreshHome?: boolean) => void;
}

/* ==================== 1. AUDIENCE & USERS 360° DIRECTORY ==================== */
export function StudioAudiencePanel({
  data,
  currentUser,
  onSuccess,
  onError,
  onRefresh,
}: { data: AdminOverviewPayload; currentUser: User } & PanelCallbacks) {
  const [roleFilter, setRoleFilter] = useState<'all' | 'customers' | 'providers' | 'sellers' | 'admins'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'blocked'>('all');
  const [query, setQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [editRoles, setEditRoles] = useState<UserRole[]>([]);
  const [pointsDelta, setPointsDelta] = useState('');
  const [pointsReason, setPointsReason] = useState('');
  const [directTitle, setDirectTitle] = useState('');
  const [directBody, setDirectBody] = useState('');

  // Broadcast
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [bcSegment, setBcSegment] = useState<'all' | 'customers' | 'providers' | 'sellers'>('all');
  const [bcTitle, setBcTitle] = useState('');
  const [bcBody, setBcBody] = useState('');
  const [sending, setSending] = useState(false);

  const openUserDetail = (u: User) => {
    setSelectedUser(u);
    setEditRoles([...u.roles]);
    setPointsDelta('');
    setPointsReason('');
    setDirectTitle('');
    setDirectBody('');
  };

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.users.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (roleFilter === 'customers' && (!u.roles.includes('customer') || u.roles.includes('admin'))) return false;
      if (roleFilter === 'providers' && !u.roles.includes('provider_owner') && !u.roles.includes('provider_staff')) return false;
      if (roleFilter === 'sellers' && !u.roles.includes('seller')) return false;
      if (roleFilter === 'admins' && !u.roles.some((r) => ['admin', 'support', 'finance', 'content_editor'].includes(r))) return false;
      if (!q) return true;
      return `${u.firstName} ${u.lastName} ${u.mobile}`.toLowerCase().includes(q);
    });
  }, [data.users, roleFilter, statusFilter, query]);

  const counts = useMemo(() => {
    return {
      total: data.users.length,
      customers: data.users.filter((u) => u.roles.includes('customer') && !u.roles.includes('admin')).length,
      providers: data.users.filter((u) => u.roles.includes('provider_owner') || u.roles.includes('provider_staff')).length,
      sellers: data.users.filter((u) => u.roles.includes('seller')).length,
      blocked: data.users.filter((u) => u.status === 'blocked').length,
    };
  }, [data.users]);

  const handleSaveUser = async (payload: Record<string, unknown>, msg: string) => {
    if (!selectedUser) return;
    try {
      const res = await apiFetch<{ user: User }>(`/admin/users/${selectedUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setSelectedUser(res.user);
      setEditRoles([...res.user.roles]);
      setPointsDelta('');
      setPointsReason('');
      onSuccess(msg);
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در بروزرسانی حساب کاربر');
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent, singleUserId?: string) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await apiFetch<{ sentCount: number }>('/admin/users/broadcast', {
        method: 'POST',
        body: JSON.stringify(
          singleUserId
            ? { segment: 'user', userId: singleUserId, title: directTitle, body: directBody }
            : { segment: bcSegment, title: bcTitle, body: bcBody }
        ),
      });
      if (singleUserId) {
        setDirectTitle('');
        setDirectBody('');
      } else {
        setBcTitle('');
        setBcBody('');
        setBroadcastOpen(false);
      }
      onSuccess(`اعلان با موفقیت برای ${toPersianDigits(res.sentCount)} مخاطب فعال ارسال شد.`);
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ارسال پیام');
    } finally {
      setSending(false);
    }
  };

  const userBookingCount = (userId: string) =>
    data.bookings.filter((b) => b.customerId === userId).length;

  const isSelfSelected = selectedUser?.id === currentUser.id;
  const allRoles: UserRole[] = ['customer', 'provider_owner', 'provider_staff', 'seller', 'admin', 'support', 'finance', 'content_editor'];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { l: 'کل کاربران', v: counts.total },
          { l: 'مشتریان', v: counts.customers },
          { l: 'سرویس‌دهندگان', v: counts.providers },
          { l: 'فروشندگان', v: counts.sellers },
          { l: 'مسدودشده', v: counts.blocked },
        ].map((k) => (
          <div key={k.l} className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-3.5">
            <div className="text-[11px] text-[var(--mut)]">{k.l}</div>
            <div className="mt-1 text-lg font-extrabold text-[var(--ink)] tabular-nums">{toPersianDigits(k.v)}</div>
          </div>
        ))}
      </div>

      {/* Filters & Broadcast CTA */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-[var(--surface)] p-1 text-xs font-semibold overflow-x-auto no-scrollbar">
            {[
              { id: 'all', l: 'همه' },
              { id: 'customers', l: 'مشتریان' },
              { id: 'providers', l: 'سرویس‌دهندگان' },
              { id: 'sellers', l: 'فروشندگان' },
              { id: 'admins', l: 'تیم مدیریت' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setRoleFilter(f.id as typeof roleFilter)}
                className={`rounded-md px-2.5 py-1 whitespace-nowrap ${roleFilter === f.id ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'}`}
              >
                {f.l}
              </button>
            ))}
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="min-h-[34px] rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs"
          >
            <option value="all">همه وضعیت‌ها</option>
            <option value="active">فعال</option>
            <option value="blocked">مسدود</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[var(--mut)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجوی نام یا موبایل..."
              className="min-h-[36px] w-56 rounded-lg border border-[var(--line)] bg-[var(--bg)] ps-8 pe-3 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => setBroadcastOpen((o) => !o)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 text-xs font-bold text-white whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            ارسال اعلان همگانی
          </button>
        </div>
      </div>

      {/* Broadcast Composer */}
      {broadcastOpen && (
        <form onSubmit={(e) => handleSendBroadcast(e)} className="rounded-xl border-2 border-[var(--primary)] bg-[var(--card)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[var(--ink)]">ارسال اعلان درون‌برنامه‌ای به مخاطبان</h3>
            <button type="button" onClick={() => setBroadcastOpen(false)} className="text-[var(--mut)]"><X className="h-4 w-4" /></button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={bcSegment} onChange={(e) => setBcSegment(e.target.value as typeof bcSegment)} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs">
              <option value="all">همه کاربران فعال</option>
              <option value="customers">فقط مشتریان</option>
              <option value="providers">فقط سرویس‌دهندگان</option>
              <option value="sellers">فقط فروشندگان</option>
            </select>
            <input
              type="text"
              required
              value={bcTitle}
              onChange={(e) => setBcTitle(e.target.value)}
              placeholder="عنوان اعلان..."
              className="sm:col-span-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
            />
          </div>
          <textarea
            rows={2}
            required
            value={bcBody}
            onChange={(e) => setBcBody(e.target.value)}
            placeholder="متن پیام شما به مخاطبان..."
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBroadcastOpen(false)} className="rounded-lg border border-[var(--line)] px-3.5 py-2 text-xs">انصراف</button>
            <button type="submit" disabled={sending} className="rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
              {sending ? 'در حال ارسال...' : 'ارسال پیام'}
            </button>
          </div>
        </form>
      )}

      {/* Directory Table */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-[var(--surface)] text-[var(--mut)]">
              <tr>
                <th className="px-4 py-3 text-start">کاربر</th>
                <th className="px-4 py-3 text-start">شماره تماس</th>
                <th className="px-4 py-3 text-start">نقش‌ها</th>
                <th className="px-4 py-3 text-start">امتیاز</th>
                <th className="px-4 py-3 text-start">نوبت‌ها</th>
                <th className="px-4 py-3 text-start">وضعیت</th>
                <th className="px-4 py-3 text-end">مدیریت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-[var(--surface)]/50">
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      {u.avatarUrl ? (
                        <img src={u.avatarUrl} alt={u.firstName} referrerPolicy="no-referrer" className="h-8 w-8 rounded-full object-cover bg-[var(--surface)]" />
                      ) : (
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface)] font-bold text-[var(--ink)]">{u.firstName.slice(0, 1)}</span>
                      )}
                      <div>
                        <div className="font-bold text-[var(--ink)]">{u.firstName} {u.lastName}</div>
                        <div className="text-[11px] text-[var(--mut)]">{u.gender === 'female' ? 'بانوان' : 'آقایان'} · عضویت {getJalaaliNumericDate(u.createdAt)}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 font-mono-tabular text-[var(--ink)] whitespace-nowrap" dir="ltr">{u.mobile}</td>
                  <td className="px-4 py-2.5 text-[var(--mut)]">{u.roles.map((r) => ROLE_LABELS_FA[r]).join(' · ')}</td>
                  <td className="px-4 py-2.5 font-bold tabular-nums text-[var(--ink)]">{toPersianDigits(u.pointsBalance ?? 0)}</td>
                  <td className="px-4 py-2.5 tabular-nums text-[var(--mut)]">{toPersianDigits(userBookingCount(u.id))}</td>
                  <td className={`px-4 py-2.5 font-semibold whitespace-nowrap ${u.status === 'active' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}`}>
                    {u.status === 'active' ? 'فعال' : 'مسدود'}
                  </td>
                  <td className="px-4 py-2.5 text-end whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openUserDetail(u)}
                      className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--primary)]"
                    >
                      جزئیات و کنترل
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Detail Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setSelectedUser(null)}>
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 space-y-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--line)]">
              <div>
                <h3 className="text-base font-extrabold text-[var(--ink)]">{selectedUser.firstName} {selectedUser.lastName}</h3>
                <div className="text-xs text-[var(--mut)] mt-0.5 tabular-nums">
                  <span dir="ltr" className="font-mono-tabular">{selectedUser.mobile}</span> · امتیاز فعلی: {toPersianDigits(selectedUser.pointsBalance ?? 0)} · {selectedUser.status === 'active' ? 'حساب فعال' : 'حساب مسدود'}
                </div>
              </div>
              <button type="button" onClick={() => setSelectedUser(null)} className="text-[var(--mut)] hover:text-[var(--ink)]"><X className="h-5 w-5" /></button>
            </div>

            {/* Roles */}
            <div className="space-y-2.5">
              <div className="text-xs font-extrabold text-[var(--ink)]">نقش‌ها و سطح دسترسی</div>
              <div className="grid grid-cols-2 gap-2">
                {allRoles.map((r) => {
                  const checked = editRoles.includes(r);
                  const locked = isSelfSelected && r === 'admin';
                  return (
                    <label key={r} className={`flex items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs ${locked ? 'opacity-60' : 'cursor-pointer'}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={locked}
                        onChange={() =>
                          setEditRoles((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]))
                        }
                        className="accent-[var(--primary)]"
                      />
                      <span>{ROLE_LABELS_FA[r]}</span>
                    </label>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => handleSaveUser({ roles: editRoles }, 'نقش‌های کاربر ذخیره شد.')}
                className="rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white"
              >
                ذخیره نقش‌ها
              </button>
            </div>

            {/* Points Adjustment */}
            <div className="space-y-2 border-t border-[var(--line)] pt-4">
              <div className="text-xs font-extrabold text-[var(--ink)]">اهدای امتیاز یا کسر امتیاز باشگاه</div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="number"
                  value={pointsDelta}
                  onChange={(e) => setPointsDelta(e.target.value)}
                  placeholder="مثلاً 200 یا -50"
                  className="w-32 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular"
                />
                <input
                  type="text"
                  value={pointsReason}
                  onChange={(e) => setPointsReason(e.target.value)}
                  placeholder="دلیل (مثلاً هدیه وفاداری)"
                  className="flex-1 min-w-[160px] rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={!Number(pointsDelta)}
                  onClick={() => handleSaveUser({ pointsDelta: Number(pointsDelta), pointsReason }, 'امتیاز کاربر بروزرسانی شد.')}
                  className="rounded-lg border border-[var(--line)] px-3.5 py-2 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)] disabled:opacity-40"
                >
                  اعمال
                </button>
              </div>
            </div>

            {/* Direct Notification */}
            <form onSubmit={(e) => handleSendBroadcast(e, selectedUser.id)} className="space-y-2 border-t border-[var(--line)] pt-4">
              <div className="text-xs font-extrabold text-[var(--ink)]">ارسال پیام مستقیم به این کاربر</div>
              <input
                type="text"
                required
                value={directTitle}
                onChange={(e) => setDirectTitle(e.target.value)}
                placeholder="عنوان پیام..."
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                required
                value={directBody}
                onChange={(e) => setDirectBody(e.target.value)}
                placeholder="متن پیام..."
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
              />
              <button type="submit" disabled={sending} className="rounded-lg bg-[var(--studio-soft)] px-4 py-2 text-xs font-bold text-[var(--studio-ink)]">
                ارسال اعلان شخصی
              </button>
            </form>

            {/* Block / Unblock */}
            {!isSelfSelected && (
              <div className="border-t border-[var(--line)] pt-4 flex items-center justify-between">
                <span className="text-xs text-[var(--mut)]">
                  {selectedUser.status === 'active' ? 'می‌توانید دسترسی ورود این کاربر را موقتاً مسدود کنید.' : 'این حساب در حال حاضر مسدود است.'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleSaveUser(
                      { status: selectedUser.status === 'active' ? 'blocked' : 'active' },
                      selectedUser.status === 'active' ? 'حساب کاربر مسدود شد.' : 'حساب کاربر دوباره فعال شد.'
                    )
                  }
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold ${
                    selectedUser.status === 'active'
                      ? 'border border-red-300 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30'
                      : 'bg-emerald-600 text-white'
                  }`}
                >
                  {selectedUser.status === 'active' ? 'مسدود کردن حساب' : 'رفع مسدودیت'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 2. OPERATIONS, CATALOG & ADS PRICING ==================== */
export function StudioOperationsPanel({
  data,
  mode = 'operations',
  onInspectBooking,
  onSuccess,
  onError,
  onRefresh,
}: { data: AdminOverviewPayload; mode?: 'operations' | 'ads'; onInspectBooking?: (bookingId: string) => void } & PanelCallbacks) {
  const [subTab, setSubTab] = useState<
    'bookings' | 'verifications' | 'providers' | 'specialists' | 'dossiers' | 'products' | 'support_forms' | 'catalog'
  >('bookings');
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [bookingFilter, setBookingFilter] = useState<'all' | BookingStatus>('all');
  const [bookingProviderFilter, setBookingProviderFilter] = useState<string>('all');
  const [bookingQuery, setBookingQuery] = useState('');

  // New category
  const [catName, setCatName] = useState('');
  const [catTier, setCatTier] = useState<RiskTier>(1);
  const [catAudience, setCatAudience] = useState<Audience>('both');

  // Ads
  const [campProvId, setCampProvId] = useState(data.providers[0]?.id || 'prov-1');
  const [campPlacementId, setCampPlacementId] = useState(data.placements[1]?.id || 2);
  const [campTitle, setCampTitle] = useState('');
  const [campSubtitle, setCampSubtitle] = useState('');
  const [placementEdits, setPlacementEdits] = useState<Record<number, { unitPrice: number; slots: number; isActive: boolean }>>({});

  const getPlDraft = (pl: AdminOverviewPayload['placements'][0]) =>
    placementEdits[pl.id] || { unitPrice: pl.unitPrice, slots: pl.slots, isActive: pl.isActive };

  const handleVerify = async (id: string, status: 'approved' | 'rejected') => {
    try {
      await apiFetch(`/admin/verifications/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, rejectReason: rejectReasons[id] || '' }),
      });
      onSuccess(`پرونده احراز هویت ${status === 'approved' ? 'تأیید' : 'رد'} شد.`);
      onRefresh(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ثبت وضعیت');
    }
  };

  const handleToggleProvider = async (id: string, isPublic: boolean) => {
    try {
      await apiFetch(`/admin/providers/${id}/visibility`, { method: 'PATCH', body: JSON.stringify({ isPublic }) });
      onSuccess(isPublic ? 'مرکز در سایت منتشر شد.' : 'مرکز موقتاً از دید عموم مخفی شد.');
      onRefresh(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا');
    }
  };

  const handleModerateProduct = async (productId: string, status: 'published' | 'rejected') => {
    try {
      await apiFetch(`/admin/products/${productId}/moderate`, { method: 'PATCH', body: JSON.stringify({ status }) });
      onSuccess(status === 'published' ? 'محصول تأیید و منتشر شد.' : 'محصول رد شد.');
      onRefresh(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا');
    }
  };

  const handleBookingStatus = async (bookingId: string, status: BookingStatus) => {
    try {
      await apiFetch(`/admin/bookings/${bookingId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      onSuccess('وضعیت رزرو بروزرسانی شد.');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/admin/service-types', {
        method: 'POST',
        body: JSON.stringify({ name: catName, riskTier: catTier, audience: catAudience }),
      });
      setCatName('');
      onSuccess('دسته‌بندی جدید با قوانین مدارک و تبلیغات اضافه شد.');
      onRefresh(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا');
    }
  };

  const handleToggleCategory = async (id: number, isActive: boolean) => {
    try {
      await apiFetch(`/admin/service-types/${id}/toggle`, { method: 'PATCH', body: JSON.stringify({ isActive }) });
      onRefresh(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا');
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/admin/ads/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          advertiserProviderId: campProvId,
          placementId: campPlacementId,
          title: campTitle,
          subtitle: campSubtitle,
        }),
      });
      setCampTitle('');
      setCampSubtitle('');
      onSuccess('کمپین تبلیغاتی پس از بررسی انطباق فعال شد.');
      onRefresh(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ثبت کمپین');
    }
  };

  const handleCampaignStatus = async (id: string, status: 'active' | 'paused' | 'rejected') => {
    try {
      await apiFetch(`/admin/ads/campaigns/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      onSuccess('وضعیت کمپین تغییر کرد.');
      onRefresh(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا');
    }
  };

  const handleSavePlacement = async (pl: AdminOverviewPayload['placements'][0]) => {
    const draft = getPlDraft(pl);
    try {
      await apiFetch(`/admin/ads/placements/${pl.id}`, { method: 'PATCH', body: JSON.stringify(draft) });
      onSuccess(`تعرفه جایگاه «${pl.name}» ذخیره شد.`);
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ذخیره تعرفه');
    }
  };

  if (mode === 'ads') {
    const pricingLabel: Record<string, string> = {
      flat_week: 'هفتگی',
      flat_day: 'روزانه',
      cpc: 'به ازای هر کلیک',
    };
    return (
      <div className="space-y-6">
        {/* Placement Pricing Editor */}
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--line)]">
            <h2 className="text-sm font-extrabold text-[var(--ink)]">تعرفه و ظرفیت جایگاه‌های تبلیغاتی</h2>
            <p className="text-xs text-[var(--mut)] mt-0.5">قیمت هر بنر، استوری یا نتیجه اسپانسری را مستقیم اینجا تغییر دهید.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-[var(--surface)] text-[var(--mut)]">
                <tr>
                  <th className="px-4 py-3 text-start">نام جایگاه</th>
                  <th className="px-4 py-3 text-start">مدل محاسبه</th>
                  <th className="px-4 py-3 text-start">قیمت واحد (تومان)</th>
                  <th className="px-4 py-3 text-start">ظرفیت هم‌زمان</th>
                  <th className="px-4 py-3 text-start">فعال</th>
                  <th className="px-4 py-3 text-end">ذخیره</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {data.placements.map((pl) => {
                  const d = getPlDraft(pl);
                  return (
                    <tr key={pl.id}>
                      <td className="px-4 py-3 font-bold text-[var(--ink)] whitespace-nowrap">{pl.name}</td>
                      <td className="px-4 py-3 text-[var(--mut)] whitespace-nowrap">{pricingLabel[pl.pricingModel] || pl.pricingModel}</td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min={0}
                          step={50000}
                          value={d.unitPrice}
                          onChange={(e) => setPlacementEdits((p) => ({ ...p, [pl.id]: { ...d, unitPrice: Number(e.target.value) } }))}
                          className="w-36 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-mono-tabular"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={d.slots}
                          onChange={(e) => setPlacementEdits((p) => ({ ...p, [pl.id]: { ...d, slots: Number(e.target.value) } }))}
                          className="w-20 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-mono-tabular"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={d.isActive}
                          onChange={(e) => setPlacementEdits((p) => ({ ...p, [pl.id]: { ...d, isActive: e.target.checked } }))}
                          className="accent-[var(--primary)]"
                        />
                      </td>
                      <td className="px-4 py-3 text-end">
                        <button
                          type="button"
                          onClick={() => handleSavePlacement(pl)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--studio-soft)] px-3 py-1.5 text-xs font-bold text-[var(--studio-ink)] hover:opacity-90"
                        >
                          <Save className="h-3.5 w-3.5" />
                          ذخیره
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Campaigns */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <form onSubmit={handleCreateCampaign} className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--ink)]">ساخت کمپین تبلیغاتی جدید</h3>
            <p className="text-[11px] text-[var(--mut)]">
              واژه‌های ممنوعه کلینیک‌های سطح ۳ به صورت خودکار بررسی و مسدود می‌شوند.
            </p>
            <select value={campProvId} onChange={(e) => setCampProvId(e.target.value)} className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs">
              {data.providers.map((p) => (
                <option key={p.id} value={p.id}>{p.displayName} (سطح {toPersianDigits(p.maxRiskTier)})</option>
              ))}
            </select>
            <select value={campPlacementId} onChange={(e) => setCampPlacementId(Number(e.target.value))} className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs">
              {data.placements.map((pl) => (
                <option key={pl.id} value={pl.id}>{pl.name} · {formatToman(pl.unitPrice)}</option>
              ))}
            </select>
            <input type="text" required value={campTitle} onChange={(e) => setCampTitle(e.target.value)} placeholder="تیتر کمپین..." className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs" />
            <input type="text" value={campSubtitle} onChange={(e) => setCampSubtitle(e.target.value)} placeholder="زیرتیتر توضیحی..." className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs" />
            <button type="submit" className="w-full min-h-[40px] rounded-lg bg-[var(--primary)] text-xs font-bold text-white">بررسی انطباق و فعال‌سازی</button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-[var(--line)] bg-[var(--card)] divide-y divide-[var(--line)]">
            <div className="px-5 py-3.5 text-sm font-extrabold text-[var(--ink)]">کمپین‌های ثبت‌شده ({toPersianDigits(data.campaigns.length)})</div>
            {data.campaigns.map((c) => (
              <div key={c.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-[var(--ink)]">{c.title}</div>
                  <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                    {c.advertiserName} · بودجه: {formatToman(c.budget)} · مصرف: {formatToman(c.spent)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-xs">
                  {c.status !== 'active' && (
                    <button type="button" onClick={() => handleCampaignStatus(c.id, 'active')} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white">فعال</button>
                  )}
                  {c.status === 'active' && (
                    <button type="button" onClick={() => handleCampaignStatus(c.id, 'paused')} className="rounded-lg border border-[var(--line)] px-2.5 py-1 text-[11px] font-semibold">توقف</button>
                  )}
                  <button type="button" onClick={() => handleCampaignStatus(c.id, 'rejected')} className="rounded-lg border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-600">رد</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const filteredBookings = data.bookings.filter((b) => {
    if (bookingFilter !== 'all' && b.status !== bookingFilter) return false;
    if (bookingProviderFilter !== 'all' && b.providerId !== bookingProviderFilter) return false;
    const q = bookingQuery.trim().toLowerCase();
    if (!q) return true;
    return `${b.id} ${b.customerName} ${b.customerMobile || ''} ${b.providerName} ${b.serviceTitle} ${b.staffName || ''}`
      .toLowerCase()
      .includes(q);
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--card)] p-1.5 text-xs font-bold overflow-x-auto no-scrollbar">
        {[
          { id: 'bookings', l: `نوبت‌ها (${toPersianDigits(data.bookingStats?.total ?? data.bookings.length)})` },
          { id: 'verifications', l: `احراز هویت (${toPersianDigits(data.kpis.pendingVerifications)})` },
          { id: 'dossiers', l: `پرونده‌ها و کارت هدیه (${toPersianDigits(data.kpis.totalClientsCount ?? 0)})` },
          { id: 'providers', l: `مراکز (${toPersianDigits(data.providers.length)})` },
          { id: 'specialists', l: `متخصصان (${toPersianDigits(data.kpis.totalStaffCount ?? data.staff?.length ?? 0)})` },
          { id: 'products', l: `فروشگاه (${toPersianDigits(data.products.length)})` },
          { id: 'support_forms', l: `فرم‌ها (${toPersianDigits(data.formSubmissions?.length ?? 0)})` },
          { id: 'catalog', l: `دسته‌بندی (${toPersianDigits(data.serviceTypes.length)})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`rounded-lg px-3 py-2 whitespace-nowrap transition-colors cursor-pointer ${
              subTab === t.id ? 'bg-[var(--primary)] text-white' : 'text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
            }`}
          >
            {t.l}
          </button>
        ))}
      </div>

      {subTab === 'specialists' && <DeveloperDossiersSubView data={data} kind="specialists" />}
      {subTab === 'dossiers' && <DeveloperDossiersSubView data={data} kind="dossiers" />}
      {subTab === 'support_forms' && <DeveloperDossiersSubView data={data} kind="support_forms" />}

      {subTab === 'verifications' && (
        <div className="space-y-4">
          {data.verifications.map((ver) => (
            <div key={ver.id} className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-extrabold text-[var(--ink)]">{ver.subjectName}</div>
                  <div className="text-xs text-[var(--mut)] mt-0.5 tabular-nums">
                    {RISK_TIER_LABEL[ver.riskTierRequested]} · کد ملی: {ver.nationalCodeMasked}
                    {ver.medicalCouncilNo ? ` · نظام پزشکی: ${ver.medicalCouncilNo}` : ''}
                  </div>
                </div>
                <span className="text-xs font-bold text-[var(--studio-ink)]">{VERIFICATION_STATUS_LABEL[ver.status]}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {ver.documents.map((doc) => (
                  <div key={doc.id} className="rounded-lg bg-[var(--surface)] px-3 py-2.5">
                    <div className="font-semibold text-[var(--ink)]">{doc.label}</div>
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">{doc.signedPreviewNote}</div>
                  </div>
                ))}
              </div>
              {ver.status === 'submitted' && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3">
                  <input
                    type="text"
                    placeholder="دلیل رد (در صورت رد الزامی است)..."
                    value={rejectReasons[ver.id] || ''}
                    onChange={(e) => setRejectReasons((prev) => ({ ...prev, [ver.id]: e.target.value }))}
                    className="flex-1 min-w-[200px] rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
                  />
                  <button type="button" onClick={() => handleVerify(ver.id, 'approved')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    تأیید و انتشار
                  </button>
                  <button type="button" onClick={() => handleVerify(ver.id, 'rejected')} className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-4 py-2 text-xs font-bold text-red-600">
                    <XCircle className="h-3.5 w-3.5" />
                    رد پرونده
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {subTab === 'providers' && (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] divide-y divide-[var(--line)]">
          {data.providers.map((p) => (
            <div key={p.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img src={p.avatarUrl} alt={p.displayName} referrerPolicy="no-referrer" className="h-10 w-10 rounded-xl object-cover bg-[var(--surface)]" />
                <div>
                  <div className="text-xs sm:text-sm font-bold text-[var(--ink)]">{p.displayName}</div>
                  <div className="text-[11px] text-[var(--mut)] tabular-nums">
                    {p.neighborhood} · {RISK_TIER_LABEL[p.maxRiskTier]} · امتیاز {toPersianDigits(p.ratingAvg.toFixed(1))} · {p.isPublic ? 'در حال نمایش' : 'مخفی'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleProvider(p.id, !p.isPublic)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                  p.isPublic ? 'border border-[var(--line)] text-[var(--ink)] hover:border-red-300' : 'bg-emerald-600 text-white'
                }`}
              >
                {p.isPublic ? 'مخفی کردن از سایت' : 'انتشار در سایت'}
              </button>
            </div>
          ))}
        </div>
      )}

      {subTab === 'products' && (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] divide-y divide-[var(--line)]">
          {data.products.map((pr) => (
            <div key={pr.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[var(--ink)]">{pr.title}</div>
                <div className="text-[11px] text-[var(--mut)] tabular-nums">
                  {pr.sellerName} · {pr.categoryName} · {formatToman(pr.price)} · {pr.status === 'published' ? 'منتشرشده' : pr.status === 'pending_review' ? 'منتظر بررسی' : 'ردشده'}
                </div>
              </div>
              <div className="flex gap-2">
                {pr.status !== 'published' && (
                  <button type="button" onClick={() => handleModerateProduct(pr.id, 'published')} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white">انتشار</button>
                )}
                {pr.status !== 'rejected' && (
                  <button type="button" onClick={() => handleModerateProduct(pr.id, 'rejected')} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600">رد / عدم نمایش</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'bookings' && (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar text-xs font-semibold">
              {(['all', 'pending', 'confirmed', 'completed', 'no_show', 'cancelled', 'rejected'] as const).map((st) => {
                const cnt =
                  st === 'all'
                    ? data.bookings.length
                    : data.bookings.filter((b) => b.status === st).length;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setBookingFilter(st)}
                    className={`rounded-md px-2.5 py-1 whitespace-nowrap tabular-nums cursor-pointer ${
                      bookingFilter === st ? 'bg-[var(--studio-soft)] text-[var(--studio-ink)] font-bold' : 'text-[var(--mut)]'
                    }`}
                  >
                    {st === 'all' ? 'همه' : BOOKING_STATUS_LABEL[st]} ({toPersianDigits(cnt)})
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={bookingQuery}
                onChange={(e) => setBookingQuery(e.target.value)}
                placeholder="جستجوی نام، موبایل، شناسه..."
                className="h-8 w-48 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs"
              />
              <select
                value={bookingProviderFilter}
                onChange={(e) => setBookingProviderFilter(e.target.value)}
                className="h-8 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 text-xs"
              >
                <option value="all">همه مراکز</option>
                {data.providers.map((p) => (
                  <option key={p.id} value={p.id}>{p.displayName}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => exportJsonFile('arasteh-bookings.json', filteredBookings)}
                className="h-8 inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-2.5 text-[11px] font-semibold cursor-pointer"
              >
                <FileJson className="h-3.5 w-3.5" />
                JSON
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-[var(--surface)] text-[var(--mut)]">
                <tr>
                  <th className="px-4 py-2.5 text-start">مشتری</th>
                  <th className="px-4 py-2.5 text-start">مرکز / خدمت / متخصص</th>
                  <th className="px-4 py-2.5 text-start">تاریخ و ساعت</th>
                  <th className="px-4 py-2.5 text-start">مبلغ</th>
                  <th className="px-4 py-2.5 text-start">وضعیت</th>
                  <th className="px-4 py-2.5 text-end">پرونده</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {filteredBookings.map((bk) => (
                  <tr key={bk.id} className="hover:bg-[var(--surface)]/40">
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="font-semibold text-[var(--ink)]">{bk.customerName}</div>
                      <div className="text-[11px] text-[var(--mut)] font-mono-tabular" dir="ltr">{bk.customerMobile || '—'}</div>
                    </td>
                    <td className="px-4 py-2.5 text-[var(--mut)]">
                      <div className="text-[var(--ink)] font-semibold">{bk.providerName}</div>
                      <div className="text-[11px]">{bk.serviceTitle}{bk.staffName ? ` · ${bk.staffName}` : ''}</div>
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-[var(--mut)] whitespace-nowrap">
                      {getJalaaliNumericDate(bk.date)} — {toPersianDigits(bk.startTime)}
                    </td>
                    <td className="px-4 py-2.5 tabular-nums font-bold text-[var(--ink)] whitespace-nowrap">
                      {formatToman((bk.priceSnapshot || 0) + (bk.travelFee || 0))}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <select
                        value={bk.status}
                        onChange={(e) => handleBookingStatus(bk.id, e.target.value as BookingStatus)}
                        className={`rounded-lg border border-[var(--line)] px-2 py-1 text-[11px] font-bold ${getBookingStatusClass(bk.status)}`}
                      >
                        <option value="pending">در انتظار تأیید</option>
                        <option value="confirmed">تأییدشده</option>
                        <option value="completed">انجام‌شده</option>
                        <option value="no_show">عدم حضور</option>
                        <option value="cancelled">لغوشده</option>
                        <option value="rejected">ردشده</option>
                        <option value="expired">منقضی‌شده</option>
                      </select>
                    </td>
                    <td className="px-4 py-2.5 text-end whitespace-nowrap">
                      {onInspectBooking && (
                        <button
                          type="button"
                          onClick={() => onInspectBooking(bk.id)}
                          className="rounded-lg border border-[var(--line)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                        >
                          بررسی ۳۶۰°
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'catalog' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <form onSubmit={handleCreateCategory} className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 space-y-3.5">
            <h3 className="text-sm font-extrabold text-[var(--ink)]">افزودن دسته‌بندی خدمت جدید</h3>
            <input type="text" required value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="مثلاً: طب سوزنی زیبایی" className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs" />
            <select value={catTier} onChange={(e) => setCatTier(Number(e.target.value) as RiskTier)} className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs">
              <option value={1}>سطح ۱ (غیرپزشکی)</option>
              <option value={2}>سطح ۲ (پیراپزشکی + فرم ارزیابی)</option>
              <option value={3}>سطح ۳ (پزشکی + قوانین تبلیغاتی)</option>
            </select>
            <select value={catAudience} onChange={(e) => setCatAudience(e.target.value as Audience)} className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs">
              <option value="both">بانوان و آقایان</option>
              <option value="women">فقط بانوان</option>
              <option value="men">فقط آقایان</option>
            </select>
            <button type="submit" className="inline-flex w-full min-h-[40px] items-center justify-center gap-1 rounded-lg bg-[var(--primary)] text-xs font-bold text-white">
              <Plus className="h-4 w-4" />
              ایجاد دسته‌بندی
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
            <table className="w-full text-start text-xs">
              <thead className="bg-[var(--surface)] text-[var(--mut)]">
                <tr>
                  <th className="px-4 py-2.5 text-start">نام دسته</th>
                  <th className="px-4 py-2.5 text-start">سطح ریسک</th>
                  <th className="px-4 py-2.5 text-end">وضعیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {data.serviceTypes.map((st) => (
                  <tr key={st.id}>
                    <td className="px-4 py-2.5 font-semibold text-[var(--ink)]">{st.name}</td>
                    <td className="px-4 py-2.5 text-[var(--mut)]">{RISK_TIER_LABEL[st.riskTier]}</td>
                    <td className="px-4 py-2.5 text-end">
                      <button
                        type="button"
                        onClick={() => handleToggleCategory(st.id, !st.isActive)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${st.isActive ? 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 dark:text-emerald-400' : 'text-[var(--mut)] bg-[var(--surface)]'}`}
                      >
                        {st.isActive ? 'فعال' : 'غیرفعال'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 3. PERFORMANCE, LOGS & ERRORS CONSOLE ==================== */
export function StudioObservabilityPanel({
  data,
  onSuccess,
  onError,
  onRefresh,
}: { data: AdminOverviewPayload } & PanelCallbacks) {
  const [tab, setTab] = useState<'logs' | 'audit' | 'sms'>('logs');
  const [levelFilter, setLevelFilter] = useState<'all' | 'error' | 'warn' | 'info'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'backend' | 'frontend'>('all');
  const [smsStatusFilter, setSmsStatusFilter] = useState<'all' | 'sent' | 'scheduled' | 'failed' | 'cancelled'>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [analysingId, setAnalysingId] = useState<string | null>(null);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => onRefresh(), 5000);
    return () => window.clearInterval(id);
  }, [autoRefresh, onRefresh]);

  const t = data.telemetry;
  const maxLatency = Math.max(20, ...t.recentRequests.map((r) => r.latencyMs));
  const errorRatePct = t.totalRequests > 0 ? ((t.errorRequests / t.totalRequests) * 100).toFixed(1) : '0';

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.appLogs.filter((l) => {
      if (levelFilter !== 'all' && l.level !== levelFilter) return false;
      if (sourceFilter !== 'all' && (l.source || 'backend') !== sourceFilter) return false;
      if (!q) return true;
      return `${l.requestId} ${l.message} ${l.module} ${l.path || ''}`.toLowerCase().includes(q);
    });
  }, [data.appLogs, levelFilter, sourceFilter, search]);

  const handleClearLogs = async () => {
    try {
      await apiFetch('/admin/logs', { method: 'DELETE' });
      onSuccess('لاگ‌های اجرایی پاک‌سازی شدند (گزارش ممیزی امنیتی دست‌نخورده باقی ماند).');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در پاک‌سازی لاگ‌ها');
    }
  };

  const handleAnalyseIncident = async (incidentId: string) => {
    setAnalysingId(incidentId);
    try {
      await apiFetch(`/admin/developer/incidents/${encodeURIComponent(incidentId)}/analyse`, { method: 'POST' });
      onSuccess('تحلیل دستیار برنامه‌نویس آماده شد؛ diff پیشنهادی را قبل از تأیید بررسی کنید.');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تحلیل رخداد ناموفق بود');
    } finally {
      setAnalysingId(null);
    }
  };

  const handleProposalAction = async (proposalId: string, action: 'approve' | 'reject') => {
    try {
      await apiFetch(`/admin/developer/proposals/${encodeURIComponent(proposalId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      onSuccess(action === 'approve' ? 'پیشنهاد تأیید شد؛ اعمال کد همچنان باید در شاخهٔ امن و پس از تست انجام شود.' : 'پیشنهاد رد شد و هیچ کدی تغییر نکرد.');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'ثبت تصمیم درباره پیشنهاد ناموفق بود');
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Performance Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'کل درخواست‌های ثبت‌شده', val: toPersianDigits(t.totalRequests), sub: `موفق: ${toPersianDigits(t.statusBuckets.ok)}` },
          {
            label: 'خطاهای سرور و صفحه کاربر',
            val: toPersianDigits(t.errorRequests + t.clientErrors),
            sub: `نرخ خطای سرور: ${toPersianDigits(errorRatePct)}٪ · خطای مرورگر: ${toPersianDigits(t.clientErrors)}`,
            danger: t.errorRequests + t.clientErrors > 0,
          },
          { label: 'میانگین سرعت پاسخ', val: `${toPersianDigits(t.avgLatencyMs)} میلی‌ثانیه`, sub: `۹۵٪ درخواست‌ها زیر ${toPersianDigits(t.p95LatencyMs)} ms` },
          { label: 'زمان فعالیت و حافظه سرور', val: formatUptimeFa(t.uptimeSec, toPersianDigits), sub: `حافظه مصرفی: ${toPersianDigits(t.memoryHeapMb)} از ${toPersianDigits(t.memoryRssMb)} مگابایت` },
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-4">
            <div className="text-xs text-[var(--mut)]">{m.label}</div>
            <div className={`mt-1.5 text-lg font-extrabold tabular-nums ${m.danger ? 'text-red-600 dark:text-red-400' : 'text-[var(--ink)]'}`}>{m.val}</div>
            <div className="mt-1 text-[11px] text-[var(--mut)] tabular-nums">{m.sub}</div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
        <div className="p-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-[var(--ink)]">دستیار برنامه‌نویس و دفترچه رفع مشکل</h3>
            <p className="text-[11px] text-[var(--mut)] mt-1">تحلیل با مدل داخلی انجام می‌شود؛ هیچ patch بدون تأیید شما روی کد اعمال نمی‌شود.</p>
          </div>
          <button type="button" onClick={async () => { await apiFetch('/admin/developer/scan', { method: 'POST' }); onSuccess('اسکن دستی آغاز و رخدادهای جدید استخراج شدند.'); onRefresh(); }} className="rounded-lg bg-[var(--studio-soft)] px-3 py-2 text-[11px] font-bold text-[var(--studio-ink)]">
            اجرای اسکن دستی
          </button>
        </div>
        <div className="divide-y divide-[var(--line)]">
          {(data.developerIncidents || []).slice(0, 8).map((incident) => {
            const proposal = (data.developerFixProposals || []).find((p) => p.incidentId === incident.id && p.status === 'awaiting_approval');
            return (
              <div key={incident.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--ink)]"><span className={incident.severity === 'critical' || incident.severity === 'high' ? 'text-red-600' : 'text-amber-600'}>{incident.severity === 'critical' || incident.severity === 'high' ? 'بحرانی' : 'نیازمند بررسی'}</span>{incident.title}</div>
                    <div className="text-[11px] text-[var(--mut)] mt-1">{incident.summary} · تکرار: {toPersianDigits(incident.occurrenceCount)} · fingerprint: <span dir="ltr" className="font-mono-tabular">{incident.fingerprint}</span></div>
                  </div>
                  <button type="button" disabled={analysingId === incident.id} onClick={() => handleAnalyseIncident(incident.id)} className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-[11px] font-bold text-[var(--ink)] disabled:opacity-50">{analysingId === incident.id ? 'در حال تحلیل...' : 'تحلیل مشکل'}</button>
                </div>
                {incident.diagnosis && <div className="rounded-lg bg-[var(--surface)] p-3 text-[11px] text-[var(--ink)]"><strong>تشخیص:</strong> {incident.diagnosis}<div className="mt-2"><strong>راهنمای رفع:</strong> {incident.runbook.join(' · ')}</div></div>}
                {proposal && <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-[11px] space-y-2 dark:bg-amber-950/20"><div className="font-bold text-amber-800 dark:text-amber-300">diff پیشنهادی — فقط پس از تأیید شما</div><div>{proposal.rationale}</div>{proposal.files.map((file) => <pre key={file.path} className="max-h-36 overflow-auto rounded-md bg-[var(--bg)] p-2 font-mono-tabular text-[10px]" dir="ltr">{file.path}{'\n'}{file.diff}</pre>)}<div className="flex gap-2"><button type="button" onClick={() => handleProposalAction(proposal.id, 'approve')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white"><CheckCircle2 className="h-3.5 w-3.5" />تأیید پیشنهاد</button><button type="button" onClick={() => handleProposalAction(proposal.id, 'reject')} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 font-bold text-red-600"><XCircle className="h-3.5 w-3.5" />رد</button></div></div>}
              </div>
            );
          })}
          {(data.developerIncidents || []).length === 0 && <div className="p-6 text-center text-xs text-[var(--mut)]">هنوز رخداد تجمیع‌شده‌ای وجود ندارد. اسکن دستی یا اسکن شبانه آن را ایجاد می‌کند.</div>}
        </div>
      </div>

      {/* Latency Chart + Top Endpoints */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[var(--ink)]">نمودار زمان پاسخ آخرین درخواست‌ها</h3>
              <p className="text-[11px] text-[var(--mut)]">سبز: سریع · کهربایی: متوسط (بالای ۱۰۰ms) · قرمز: خطا یا کند</p>
            </div>
            <span className="text-[11px] text-[var(--mut)] font-mono-tabular">سقف: {toPersianDigits(maxLatency)} ms</span>
          </div>
          {t.recentRequests.length === 0 ? (
            <div className="h-32 flex items-center justify-center text-xs text-[var(--mut)]">با کار کردن در سایت، نمودار زنده اینجا ثبت می‌شود.</div>
          ) : (
            <div className="flex items-end gap-1 h-32 pt-2">
              {t.recentRequests.map((r, i) => {
                const pct = Math.max(8, Math.round((r.latencyMs / maxLatency) * 100));
                const color = r.statusCode >= 400 || r.latencyMs > 300 ? 'bg-red-500' : r.latencyMs > 100 ? 'bg-amber-500' : 'bg-emerald-600';
                return (
                  <div
                    key={`${r.at}-${i}`}
                    title={`${r.method} ${r.path} — ${r.statusCode} (${r.latencyMs}ms)`}
                    className={`flex-1 min-w-[4px] rounded-t-sm transition-all ${color}`}
                    style={{ height: `${pct}%` }}
                  />
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--line)] text-xs font-extrabold text-[var(--ink)]">پرمصرف‌ترین مسیرهای سرور</div>
          <div className="max-h-48 overflow-y-auto divide-y divide-[var(--line)] text-xs">
            {t.topRoutes.length === 0 ? (
              <div className="p-6 text-center text-[var(--mut)]">داده‌ای ثبت نشده است.</div>
            ) : (
              t.topRoutes.map((rt) => (
                <div key={rt.route} className="px-4 py-2 flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-[11px] text-[var(--ink)] truncate" dir="ltr">{rt.route}</span>
                  <span className="text-[11px] text-[var(--mut)] tabular-nums shrink-0">
                    {toPersianDigits(rt.count)} بار · {toPersianDigits(rt.avgLatencyMs)}ms
                    {rt.errors > 0 ? <span className="text-red-600 font-bold ms-1">({toPersianDigits(rt.errors)} خطا)</span> : null}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Unified Logs & Audit Viewer */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
        <div className="p-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-[var(--surface)] p-1 text-xs font-bold overflow-x-auto no-scrollbar">
            <button type="button" onClick={() => setTab('logs')} className={`rounded-md px-3 py-1.5 whitespace-nowrap cursor-pointer ${tab === 'logs' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'}`}>
              لاگ‌ها و خطاها ({toPersianDigits(data.appLogs.length)})
            </button>
            <button type="button" onClick={() => setTab('audit')} className={`rounded-md px-3 py-1.5 whitespace-nowrap cursor-pointer ${tab === 'audit' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'}`}>
              تاریخچه تغییرات ({toPersianDigits(data.auditLogs.length)})
            </button>
            <button type="button" onClick={() => setTab('sms')} className={`rounded-md px-3 py-1.5 whitespace-nowrap cursor-pointer ${tab === 'sms' ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm' : 'text-[var(--mut)]'}`}>
              پیامک‌ها ({toPersianDigits(data.smsReminders?.length ?? 0)})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setAutoRefresh((a) => !a)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${autoRefresh ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400' : 'border-[var(--line)] text-[var(--mut)]'}`}
            >
              {autoRefresh ? 'بروزرسانی خودکار: روشن' : 'بروزرسانی خودکار'}
            </button>
            <button type="button" onClick={() => onRefresh()} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ink)]" title="بروزرسانی دستی">
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => exportJsonFile('arasteh-logs.json', tab === 'logs' ? data.appLogs : data.auditLogs)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-[11px] font-semibold"
            >
              <FileJson className="h-3.5 w-3.5" />
              دانلود JSON
            </button>
            {tab === 'logs' && (
              <button type="button" onClick={handleClearLogs} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-600">
                <Trash2 className="h-3.5 w-3.5" />
                پاک‌سازی
              </button>
            )}
          </div>
        </div>

        {tab === 'logs' ? (
          <>
            <div className="px-4 py-3 bg-[var(--surface)]/60 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1 rounded-lg bg-[var(--card)] border border-[var(--line)] p-0.5">
                  {[
                    { id: 'all', l: 'همه' },
                    { id: 'error', l: 'خطا' },
                    { id: 'warn', l: 'هشدار' },
                    { id: 'info', l: 'اطلاعات' },
                  ].map((lv) => (
                    <button
                      key={lv.id}
                      type="button"
                      onClick={() => setLevelFilter(lv.id as typeof levelFilter)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${levelFilter === lv.id ? 'bg-[var(--primary)] text-white' : 'text-[var(--mut)]'}`}
                    >
                      {lv.l}
                    </button>
                  ))}
                </div>
                <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)} className="rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-[11px]">
                  <option value="all">همه منابع</option>
                  <option value="backend">بک‌اند (سرور)</option>
                  <option value="frontend">فرانت‌اند (مرورگر)</option>
                </select>
              </div>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجوی متن، مسیر یا کد پیگیری..."
                className="w-64 rounded-lg border border-[var(--line)] bg-[var(--card)] px-3 py-1.5 text-xs"
              />
            </div>

            <div className="max-h-[420px] overflow-y-auto divide-y divide-[var(--line)]">
              {filteredLogs.length === 0 ? (
                <div className="p-10 text-center text-xs text-[var(--mut)]">موردی مطابق فیلتر انتخابی یافت نشد.</div>
              ) : (
                filteredLogs.map((l) => {
                  const open = expandedId === l.id;
                  const levelText = l.level === 'error' ? 'خطا' : l.level === 'warn' ? 'هشدار' : 'اطلاعات';
                  const levelCls =
                    l.level === 'error'
                      ? 'text-red-700 dark:text-red-400'
                      : l.level === 'warn'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400';
                  return (
                    <div key={l.id} className="px-4 py-2.5 text-xs hover:bg-[var(--surface)]/40">
                      <button
                        type="button"
                        onClick={() => setExpandedId(open ? null : l.id)}
                        className="flex w-full items-center justify-between gap-3 text-start"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`font-bold shrink-0 w-12 ${levelCls}`}>{levelText}</span>
                          <span className="text-[var(--ink)] truncate">{l.message}</span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-[var(--mut)] tabular-nums shrink-0">
                          <span>{l.source === 'frontend' ? 'مرورگر' : 'سرور'}</span>
                          {l.latencyMs > 0 && <span className="font-mono-tabular">{toPersianDigits(l.latencyMs)}ms</span>}
                          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
                        </div>
                      </button>
                      {open && (
                        <div className="mt-2 rounded-lg bg-[var(--surface)] p-3 text-[11px] space-y-1 text-[var(--mut)]">
                          <div>کد پیگیری: <span className="font-mono-tabular text-[var(--ink)]" dir="ltr">{l.requestId}</span> · بخش: {l.module} · زمان: {getJalaaliDateFull(l.createdAt)}</div>
                          {l.path && <div>مسیر: <span className="font-mono-tabular text-[var(--ink)]" dir="ltr">{l.method ? `${l.method} ` : ''}{l.path}</span> {l.statusCode ? `(کد ${toPersianDigits(l.statusCode)})` : ''}</div>}
                          {l.details && (
                            <pre className="mt-1.5 whitespace-pre-wrap break-all rounded-md bg-[var(--bg)] p-2 font-mono-tabular text-[10px] text-[var(--ink)]" dir="ltr">
                              {l.details}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : tab === 'audit' ? (
          <div className="max-h-[420px] overflow-y-auto divide-y divide-[var(--line)]">
            {data.auditLogs.map((aud) => (
              <div key={aud.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-[var(--ink)]">{AUDIT_ACTION_LABELS_FA[aud.action] || aud.action}</span>
                  <span className="text-[11px] text-[var(--mut)] ms-2">
                    ({ROLE_LABELS_FA[aud.actorRole as UserRole] || aud.actorRole} · شناسه: <span className="font-mono-tabular" dir="ltr">{aud.targetId}</span>)
                  </span>
                </div>
                <span className="text-[11px] text-[var(--mut)] tabular-nums">{getJalaaliDateFull(aud.createdAt)}</span>
              </div>
            ))}
          </div>
        ) : (
          <div>
            <div className="px-4 py-3 bg-[var(--surface)]/60 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1 rounded-lg bg-[var(--card)] border border-[var(--line)] p-0.5">
                {[
                  { id: 'all', l: 'همه' },
                  { id: 'sent', l: 'ارسال‌شده' },
                  { id: 'scheduled', l: 'در صف' },
                  { id: 'failed', l: 'ناموفق' },
                  { id: 'cancelled', l: 'لغوشده' },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSmsStatusFilter(s.id as typeof smsStatusFilter)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      smsStatusFilter === s.id ? 'bg-[var(--primary)] text-white' : 'text-[var(--mut)]'
                    }`}
                  >
                    {s.l}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-[var(--mut)] tabular-nums">
                کل: {toPersianDigits(data.kpis.smsTotalCount ?? 0)} · ناموفق: {toPersianDigits(data.kpis.smsFailedCount ?? 0)}
              </span>
            </div>
            <div className="max-h-[420px] overflow-y-auto divide-y divide-[var(--line)] text-xs">
              {(data.smsReminders || []).filter((s) => smsStatusFilter === 'all' || s.status === smsStatusFilter).length === 0 ? (
                <div className="p-10 text-center text-[var(--mut)]">پیامکی مطابق فیلتر انتخابی ثبت نشده است.</div>
              ) : (
                (data.smsReminders || [])
                  .filter((s) => smsStatusFilter === 'all' || s.status === smsStatusFilter)
                  .map((s) => (
                    <div key={s.id} className="px-4 py-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[var(--ink)]">
                          {s.customerName} — <span className="font-mono-tabular font-normal" dir="ltr">{s.recipientMobile}</span>
                        </span>
                        <span
                          className={`text-[11px] font-bold ${
                            s.status === 'failed'
                              ? 'text-red-600'
                              : s.status === 'sent'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-[var(--mut)]'
                          }`}
                        >
                          {s.status === 'sent'
                            ? 'ارسال‌شده'
                            : s.status === 'scheduled'
                            ? 'در صف ارسال'
                            : s.status === 'failed'
                            ? 'ناموفق'
                            : 'لغوشده'}{' '}
                          ({s.channel === 'sms_gateway' ? 'درگاه' : 'لاگ آزمایشی'})
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--mut)]">{s.message}</div>
                      {s.errorMessage && <div className="text-[11px] text-red-600 font-semibold">خطا: {s.errorMessage}</div>}
                    </div>
                  ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 4. PLATFORM SETTINGS & EXPORTS ==================== */
export function StudioSettingsPanel({
  data,
  onSuccess,
  onError,
  onRefresh,
}: { data: AdminOverviewPayload } & PanelCallbacks) {
  const [ttl, setTtl] = useState(data.settings.bookingPendingTtlHours);
  const [contactLimit, setContactLimit] = useState(data.settings.contactViewDailyLimit);
  const [promoDate, setPromoDate] = useState(data.settings.promoEndDate.slice(0, 10));
  const [bannedAds, setBannedAds] = useState(data.settings.bannedAdTerms.join('، '));
  const [bannedProducts, setBannedProducts] = useState(data.settings.bannedProductTerms.join('، '));
  const [saving, setSaving] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const splitTerms = (txt: string) => txt.split(/[،,]/).map((s) => s.trim()).filter(Boolean);
      await apiFetch('/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          bookingPendingTtlHours: ttl,
          contactViewDailyLimit: contactLimit,
          promoEndDate: promoDate,
          bannedAdTerms: splitTerms(bannedAds),
          bannedProductTerms: splitTerms(bannedProducts),
        }),
      });
      onSuccess('تنظیمات و قوانین پلتفرم ذخیره شد.');
      onRefresh(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات');
    } finally {
      setSaving(false);
    }
  };

  const handleZip = async () => {
    setExportingZip(true);
    try {
      await downloadProjectZip();
      onSuccess('فایل زیپ کامل پروژه (arasteh-project.zip) با موفقیت دانلود شد.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در دانلود پروژه');
    } finally {
      setExportingZip(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-base font-extrabold text-[var(--ink)]">قوانین و تنظیمات پایه پلتفرم</h2>
          <p className="text-xs text-[var(--mut)] mt-0.5">محدودیت‌ها، پایان دوره رایگان و فیلتر خودکار واژه‌های غیرمجاز را اینجا تنظیم کنید.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">مهلت تأیید نوبت (ساعت)</label>
            <input type="number" min={1} max={168} value={ttl} onChange={(e) => setTtl(Number(e.target.value))} className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">سقف مشاهده شماره تماس در روز</label>
            <input type="number" min={1} max={1000} value={contactLimit} onChange={(e) => setContactLimit(Number(e.target.value))} className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">تاریخ پایان دوره رایگان راه‌اندازی</label>
            <input type="date" value={promoDate} onChange={(e) => setPromoDate(e.target.value)} className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-mono-tabular" />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">واژه‌های ممنوعه تبلیغات پزشکی (با ویرگول جدا کنید)</label>
          <textarea rows={2} value={bannedAds} onChange={(e) => setBannedAds(e.target.value)} className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs" />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">واژه‌های ممنوعه ثبت محصول در فروشگاه (با ویرگول جدا کنید)</label>
          <textarea rows={2} value={bannedProducts} onChange={(e) => setBannedProducts(e.target.value)} className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs" />
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-5 text-xs font-bold text-white disabled:opacity-50">
            <Save className="h-3.5 w-3.5" />
            {saving ? 'در حال ذخیره...' : 'ذخیره تنظیمات'}
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-extrabold text-[var(--ink)]">دانلود سورس کامل پروژه (ZIP)</div>
            <p className="text-xs text-[var(--mut)] leading-relaxed">
              خروجی آماده نصب شامل تمام فایل‌های سایت و سرور بدون کلیدهای محرمانه محیطی.
            </p>
          </div>
          <button type="button" disabled={exportingZip} onClick={handleZip} className="inline-flex self-start min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 text-xs font-bold text-white disabled:opacity-50">
            <Download className="h-4 w-4" />
            {exportingZip ? 'در حال بسته‌بندی...' : 'دانلود فایل ZIP پروژه'}
          </button>
        </div>

        <div className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-extrabold text-[var(--ink)]">پشتیبان‌گیری از طراحی و تنظیمات</div>
            <p className="text-xs text-[var(--mut)] leading-relaxed">
              ذخیره فایل JSON شامل طراحی صفحه اول، صفحات اختصاصی، رنگ‌بندی، امکانات و پلن‌های اشتراک.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportJsonFile('arasteh-studio-backup.json', {
                exportedAt: new Date().toISOString(),
                cmsHome: data.cmsHome,
                customPages: data.customPages,
                studio: data.studio,
                plans: data.plans,
                placements: data.placements,
                settings: data.settings,
              })
            }
            className="inline-flex self-start min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--line)] px-4 text-xs font-bold text-[var(--ink)] hover:border-[var(--primary)]"
          >
            <ShieldAlert className="h-4 w-4 text-[var(--studio-ink)]" />
            دانلود فایل پشتیبان (JSON)
          </button>
        </div>
      </div>
    </div>
  );
}
