import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  BellRing,
  Cake,
  Check,
  Copy,
  CreditCard,
  Gift,
  HeartHandshake,
  MessageSquareHeart,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  NOTIFICATION_REACTIONS,
  NOTIFICATION_REACTION_META,
  formatToman,
  getJalaaliDateFull,
  getJalaaliDayLabel,
  getJalaaliNumericDate,
  toPersianDigits,
} from '../shared/fa';
import {
  DEFAULT_BIRTHDAY_SETTINGS,
  DEFAULT_STAMP_CARD_CONFIG,
  GIFT_CARD_THEMES,
  GIFT_OCCASION_LABELS,
  STAMP_CARD_THEMES,
  WAITLIST_WINDOW_LABELS,
  formatStampRewardText,
} from '../shared/loyalty';
import type {
  AftercareCard,
  DigitalGiftCard,
  GiftCardOccasion,
  GiftCardTheme,
  NotificationItem,
  PaymentMethod,
  ProviderBirthdaySettings,
  ProviderLoyaltySummary,
  ProviderRebookDueItem,
  ProviderService,
  StampCardConfig,
  StampCardRewardType,
  StampCardTheme,
  UpcomingBirthdayItem,
  WaitlistEntry,
} from '../shared/types';
import { AftercareEditorPanel } from './AftercareEditorPanel';
import { StampCardVisual } from './LoyaltyVisualCards';

type HubTab = 'birthdays' | 'stamps' | 'gift_cards' | 'waitlist' | 'rebook_aftercare' | 'messages';

interface SentMessageEntry extends NotificationItem {
  recipientName: string;
  recipientMobile: string;
}

interface SentMessagesPayload {
  items: SentMessageEntry[];
  recipients: { userId: string; clientId?: string; name: string; mobile: string }[];
  stats: {
    totalSent: number;
    reactedCount: number;
    unreadCount: number;
    reactionBreakdown: Record<string, number>;
  };
}

interface StampProgressClient {
  key: string;
  clientName: string;
  clientMobile: string;
  completedVisits: number;
  currentStamps: number;
  targetStamps: number;
  remainingStamps: number;
  completedCardsCount: number;
  lastVisitDate: string;
  activeRewardCode?: string;
}

interface ProviderLoyaltyPayload {
  summary: ProviderLoyaltySummary;
  stampCard: StampCardConfig;
  stampProgressClients: StampProgressClient[];
  birthdaySettings: ProviderBirthdaySettings;
  upcomingBirthdays: UpcomingBirthdayItem[];
  giftCards: DigitalGiftCard[];
  waitlist: WaitlistEntry[];
  rebookDue: ProviderRebookDueItem[];
  aftercareCards: AftercareCard[];
  smsGatewayConfigured: boolean;
}

interface SalonLoyaltyHubProps {
  providerName: string;
  services: ProviderService[];
  initialTab?: HubTab;
  onNotice: (type: 'ok' | 'err', text: string) => void;
  onSummaryChanged?: () => void;
  onBookFromWaitlist?: (entry: WaitlistEntry) => void;
}

export function SalonLoyaltyHub({
  providerName,
  services,
  initialTab = 'birthdays',
  onNotice,
  onSummaryChanged,
  onBookFromWaitlist,
}: SalonLoyaltyHubProps) {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [data, setData] = useState<ProviderLoyaltyPayload | null>(null);
  const [loading, setLoading] = useState(true);

  // Birthday settings & send-gift modal
  const [showBdaySettings, setShowBdaySettings] = useState(false);
  const [bdayForm, setBdayForm] = useState<ProviderBirthdaySettings>(DEFAULT_BIRTHDAY_SETTINGS);
  const [savingBdaySettings, setSavingBdaySettings] = useState(false);
  const [runningAlerts, setRunningAlerts] = useState(false);
  const [giftTarget, setGiftTarget] = useState<UpcomingBirthdayItem | null>(null);
  const [giftDiscountPct, setGiftDiscountPct] = useState(20);
  const [giftCashback, setGiftCashback] = useState(0);
  const [giftValidDays, setGiftValidDays] = useState(14);
  const [giftServiceId, setGiftServiceId] = useState('');
  const [giftMessage, setGiftMessage] = useState('');
  const [giftSendSms, setGiftSendSms] = useState(true);
  const [sendingGift, setSendingGift] = useState(false);

  // Stamp card config & broadcast
  const [stampForm, setStampForm] = useState<StampCardConfig>(DEFAULT_STAMP_CARD_CONFIG);
  const [savingStamp, setSavingStamp] = useState(false);
  const [notifyCustomersOnSave, setNotifyCustomersOnSave] = useState(true);
  const [stampSendNote, setStampSendNote] = useState('');
  const [sendingStampCard, setSendingStampCard] = useState(false);

  // Direct salon messages & customer reactions
  const [sentMessagesData, setSentMessagesData] = useState<SentMessagesPayload | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [msgScope, setMsgScope] = useState<'club_all' | 'single'>('club_all');
  const [msgRecipientUserId, setMsgRecipientUserId] = useState('');
  const [msgTitle, setMsgTitle] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [msgOfferCode, setMsgOfferCode] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  // Gift card lookup/redeem & desk issue
  const [lookupCode, setLookupCode] = useState('');
  const [lookedUp, setLookedUp] = useState<{
    code: string;
    recipientName: string;
    providerName: string;
    initialAmount: number;
    remainingAmount: number;
    expiresAt: string;
  } | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [redeemAmount, setRedeemAmount] = useState('');
  const [redeemNote, setRedeemNote] = useState('کسر حضوری در پذیرش');
  const [redeeming, setRedeeming] = useState(false);

  const [issueRecipientName, setIssueRecipientName] = useState('');
  const [issueRecipientMobile, setIssueRecipientMobile] = useState('');
  const [issueSenderName, setIssueSenderName] = useState('');
  const [issueAmount, setIssueAmount] = useState('1000000');
  const [issueOccasion, setIssueOccasion] = useState<GiftCardOccasion>('birthday');
  const [issueTheme, setIssueTheme] = useState<GiftCardTheme>('teal_atelier');
  const [issueMethod, setIssueMethod] = useState<PaymentMethod>('pos');
  const [issueMessage, setIssueMessage] = useState('');
  const [issuingCard, setIssuingCard] = useState(false);

  // Waitlist slot inputs & busy id
  const [slotById, setSlotById] = useState<Record<string, string>>({});
  const [busyWaitlistId, setBusyWaitlistId] = useState<string | null>(null);

  // Rebook & Aftercare
  const [remindingKey, setRemindingKey] = useState<string | null>(null);
  const [showNewAftercare, setShowNewAftercare] = useState(false);
  const [editingAftercare, setEditingAftercare] = useState<AftercareCard | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const onNoticeRef = useRef(onNotice);
  useEffect(() => {
    onNoticeRef.current = onNotice;
  }, [onNotice]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<ProviderLoyaltyPayload>('/provider/mine/loyalty');
      setData(res);
      setBdayForm(res.birthdaySettings || DEFAULT_BIRTHDAY_SETTINGS);
      setStampForm(res.stampCard || DEFAULT_STAMP_CARD_CONFIG);
    } catch (err) {
      onNoticeRef.current('err', err instanceof Error ? err.message : 'خطا در بارگذاری بخش وفاداری و تولدها.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSentMessages = useCallback(async () => {
    setLoadingMessages(true);
    try {
      const res = await apiFetch<SentMessagesPayload>('/provider/mine/sent-messages');
      setSentMessagesData(res);
      setMsgRecipientUserId((prev) => prev || res.recipients[0]?.userId || '');
    } catch (err) {
      onNoticeRef.current('err', err instanceof Error ? err.message : 'خطا در بارگذاری پیام‌ها و واکنش‌ها.');
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (tab === 'messages') {
      loadSentMessages();
    }
  }, [tab, loadSentMessages]);

  const copyText = (text: string, label = 'کپی شد') => {
    navigator.clipboard?.writeText(text).then(
      () => onNotice('ok', `${label}: ${text}`),
      () => onNotice('err', 'امکان کپی خودکار نبود.')
    );
  };

  const openGiftModal = (item: UpcomingBirthdayItem) => {
    const s = data?.birthdaySettings || DEFAULT_BIRTHDAY_SETTINGS;
    setGiftTarget(item);
    setGiftDiscountPct(s.defaultDiscountPct || 20);
    setGiftCashback(s.defaultGiftCashback || 0);
    setGiftValidDays(s.validDays || 14);
    setGiftServiceId('');
    setGiftMessage(
      (s.messageTemplate || DEFAULT_BIRTHDAY_SETTINGS.messageTemplate || '')
        .replaceAll('{name}', item.clientName)
        .replaceAll('{salon}', providerName)
    );
    setGiftSendSms(true);
  };

  const handleSaveBirthdaySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBdaySettings(true);
    try {
      const res = await apiFetch<{ birthdaySettings: ProviderBirthdaySettings }>(
        '/provider/mine/loyalty/birthday-settings',
        { method: 'PUT', body: JSON.stringify(bdayForm) }
      );
      setBdayForm(res.birthdaySettings);
      setShowBdaySettings(false);
      onNotice('ok', 'تنظیمات یادآوری و هدیه تولد ذخیره شد.');
      await load();
      onSummaryChanged?.();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'ذخیره تنظیمات ناموفق بود.');
    } finally {
      setSavingBdaySettings(false);
    }
  };

  const handleRunBirthdayAlerts = async () => {
    setRunningAlerts(true);
    try {
      const res = await apiFetch<{ createdAlerts: number; autoGiftsSent: number }>(
        '/provider/mine/loyalty/birthdays/run-alerts',
        { method: 'POST' }
      );
      if (res.createdAlerts === 0) {
        onNotice('ok', 'همه یادآورهای تولد در بازه انتخاب‌شده قبلاً ثبت شده‌اند.');
      } else {
        onNotice(
          'ok',
          `${toPersianDigits(res.createdAlerts)} یادآور تولد جدید ثبت شد${
            res.autoGiftsSent > 0 ? ` و ${toPersianDigits(res.autoGiftsSent)} هدیه خودکار ارسال شد` : ''
          }.`
        );
      }
      await load();
      onSummaryChanged?.();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'اجرای بررسی یادآورها ناموفق بود.');
    } finally {
      setRunningAlerts(false);
    }
  };

  const handleSendBirthdayGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!giftTarget) return;
    setSendingGift(true);
    try {
      const res = await apiFetch<{ offer?: { code: string } }>('/provider/mine/loyalty/birthdays/send-gift', {
        method: 'POST',
        body: JSON.stringify({
          clientKey: giftTarget.clientKey,
          discountPct: giftDiscountPct,
          giftCashback,
          validDays: giftValidDays,
          serviceId: giftServiceId || undefined,
          message: giftMessage,
          sendSms: giftSendSms,
        }),
      });
      onNotice(
        'ok',
        `هدیه تولد برای ${giftTarget.clientName} ارسال شد${res.offer ? ` (کد ${res.offer.code})` : ''}.`
      );
      setGiftTarget(null);
      await load();
      onSummaryChanged?.();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'ارسال هدیه تولد ناموفق بود.');
    } finally {
      setSendingGift(false);
    }
  };

  const handleSaveStampCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStamp(true);
    try {
      const res = await apiFetch<{ stampCard: StampCardConfig; notifiedCount?: number }>(
        '/provider/mine/loyalty/stamp-card',
        {
          method: 'PUT',
          body: JSON.stringify({ ...stampForm, notifyCustomers: notifyCustomersOnSave }),
        }
      );
      if (res.notifiedCount && res.notifiedCount > 0) {
        onNotice(
          'ok',
          `کارت مهر وفاداری ذخیره و به صورت کامل برای ${toPersianDigits(res.notifiedCount)} مشتری باشگاه ارسال شد.`
        );
      } else {
        onNotice('ok', 'تنظیمات کارت مهر وفاداری ذخیره شد.');
      }
      await load();
      onSummaryChanged?.();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'ذخیره کارت مهر ناموفق بود.');
    } finally {
      setSavingStamp(false);
    }
  };

  const handleBroadcastStampCard = async () => {
    setSendingStampCard(true);
    try {
      const res = await apiFetch<{ sentCount: number }>('/provider/mine/loyalty/stamp-card/send', {
        method: 'POST',
        body: JSON.stringify({
          scope: 'club_all',
          message: stampSendNote.trim() || undefined,
        }),
      });
      setStampSendNote('');
      onNotice(
        'ok',
        `کارت مهر وفاداری کامل برای ${toPersianDigits(res.sentCount)} مشتری باشگاه ارسال شد.`
      );
      if (tab === 'messages') await loadSentMessages();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'ارسال کارت مهر ناموفق بود.');
    } finally {
      setSendingStampCard(false);
    }
  };

  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgBody.trim()) return;
    setSendingMsg(true);
    try {
      const res = await apiFetch<{ sentCount: number }>('/provider/mine/messages', {
        method: 'POST',
        body: JSON.stringify({
          targetScope: msgScope,
          customerUserId: msgScope === 'single' ? msgRecipientUserId : undefined,
          title: msgTitle.trim() || undefined,
          message: msgBody.trim(),
          offerCode: msgOfferCode.trim() || undefined,
        }),
      });
      setMsgTitle('');
      setMsgBody('');
      setMsgOfferCode('');
      onNotice(
        'ok',
        `پیام با اعلان زنگ پیامک و ویبره برای ${toPersianDigits(res.sentCount)} مشتری ارسال شد.`
      );
      await loadSentMessages();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'ارسال پیام ناموفق بود.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleLookupGiftCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupCode.trim()) return;
    setLookingUp(true);
    setLookedUp(null);
    try {
      const res = await apiFetch<{
        giftCard: {
          code: string;
          recipientName: string;
          providerName: string;
          initialAmount: number;
          remainingAmount: number;
          expiresAt: string;
        };
      }>(`/provider/mine/gift-cards/lookup?code=${encodeURIComponent(lookupCode.trim())}`);
      setLookedUp(res.giftCard);
      setRedeemAmount(String(res.giftCard.remainingAmount));
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'کد کارت هدیه معتبر نیست.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleRedeemGiftCard = async () => {
    if (!lookedUp) return;
    setRedeeming(true);
    try {
      const amt = Math.round(Number(redeemAmount) || 0);
      await apiFetch('/provider/mine/gift-cards/redeem', {
        method: 'POST',
        body: JSON.stringify({ code: lookedUp.code, amount: amt, note: redeemNote }),
      });
      onNotice('ok', `مبلغ ${formatToman(amt)} از کارت هدیه ${lookedUp.code} کسر شد.`);
      setLookedUp(null);
      setLookupCode('');
      setRedeemAmount('');
      await load();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'کسر از کارت هدیه ناموفق بود.');
    } finally {
      setRedeeming(false);
    }
  };

  const handleIssueDeskGiftCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setIssuingCard(true);
    try {
      const res = await apiFetch<{ giftCard: DigitalGiftCard }>('/provider/mine/gift-cards', {
        method: 'POST',
        body: JSON.stringify({
          recipientName: issueRecipientName.trim(),
          recipientMobile: issueRecipientMobile.trim(),
          senderName: issueSenderName.trim() || providerName,
          amount: Math.round(Number(issueAmount) || 0),
          occasion: issueOccasion,
          theme: issueTheme,
          method: issueMethod,
          message: issueMessage.trim(),
        }),
      });
      onNotice('ok', `کارت هدیه ${res.giftCard.code} صادر و در دفتر درآمد ثبت شد.`);
      setIssueRecipientName('');
      setIssueRecipientMobile('');
      setIssueSenderName('');
      setIssueMessage('');
      await load();
      onSummaryChanged?.();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'صدور کارت هدیه ناموفق بود.');
    } finally {
      setIssuingCard(false);
    }
  };

  const handleNotifyWaitlist = async (entry: WaitlistEntry, sendSms: boolean) => {
    setBusyWaitlistId(entry.id);
    try {
      await apiFetch(`/provider/mine/loyalty/waitlist/${entry.id}/notify`, {
        method: 'POST',
        body: JSON.stringify({
          slotTime: slotById[entry.id] || '',
          sendSms,
        }),
      });
      onNotice('ok', `اعلان خالی شدن نوبت برای ${entry.customerName} ارسال شد.`);
      await load();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'ارسال اعلان ناموفق بود.');
    } finally {
      setBusyWaitlistId(null);
    }
  };

  const handleWaitlistStatus = async (entry: WaitlistEntry, status: 'booked' | 'cancelled') => {
    setBusyWaitlistId(entry.id);
    try {
      await apiFetch(`/provider/mine/loyalty/waitlist/${entry.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (status === 'booked' && onBookFromWaitlist) {
        onBookFromWaitlist(entry);
      }
      onNotice('ok', status === 'booked' ? 'وضعیت به «رزروشده» تغییر یافت.' : 'درخواست از صف انتظار حذف شد.');
      await load();
      onSummaryChanged?.();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'تغییر وضعیت ناموفق بود.');
    } finally {
      setBusyWaitlistId(null);
    }
  };

  const handleSendRebookReminder = async (item: ProviderRebookDueItem) => {
    setRemindingKey(item.key);
    try {
      await apiFetch('/provider/mine/loyalty/rebook-remind', {
        method: 'POST',
        body: JSON.stringify({
          clientMobile: item.clientMobile,
          customerUserId: item.customerUserId,
          clientName: item.clientName,
          serviceTitle: item.serviceTitle,
          sendSms: true,
        }),
      });
      onNotice('ok', `یادآور ترمیم برای ${item.clientName} ارسال شد.`);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'ارسال یادآور ترمیم ناموفق بود.');
    } finally {
      setRemindingKey(null);
    }
  };

  const handleDeleteAftercare = async (id: string) => {
    try {
      await apiFetch(`/provider/mine/loyalty/aftercare/${id}`, { method: 'DELETE' });
      onNotice('ok', 'کارت مراقبت حذف شد.');
      await load();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'حذف کارت مراقبت ناموفق بود.');
    }
  };

  const inputCls =
    'w-full h-10 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs text-[var(--ink)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--pro)]';

  const summary = data?.summary;
  const urgentBirthdays = (data?.upcomingBirthdays || []).filter((b) => b.isWithinAlertWindow);
  const laterBirthdays = (data?.upcomingBirthdays || []).filter((b) => !b.isWithinAlertWindow);
  const remindDays = data?.birthdaySettings?.remindDaysBefore ?? 7;

  const tabs: { id: HubTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'birthdays', label: 'تولدهای پیش‌رو', icon: <Cake className="h-4 w-4" />, count: summary?.upcomingBirthdayCount },
    { id: 'stamps', label: 'کارت مهر وفاداری', icon: <Award className="h-4 w-4" /> },
    { id: 'gift_cards', label: 'کارت هدیه', icon: <Gift className="h-4 w-4" />, count: summary?.activeGiftCardsCount },
    { id: 'waitlist', label: 'لیست انتظار هوشمند', icon: <BellRing className="h-4 w-4" />, count: summary?.waitlistCount },
    { id: 'rebook_aftercare', label: 'ترمیم و کارت مراقبت', icon: <HeartHandshake className="h-4 w-4" />, count: summary?.dueRebookCount },
    { id: 'messages', label: 'پیام‌ها و واکنش‌ها', icon: <MessageSquareHeart className="h-4 w-4" />, count: sentMessagesData?.stats.reactedCount },
  ];

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
          <div className="text-[11px] font-semibold text-[var(--mut)]">
            تولد در {toPersianDigits(remindDays)} روز آینده
          </div>
          <div className="text-2xl font-black text-[var(--ink)] mt-1 tabular-nums">
            {loading ? '—' : toPersianDigits(summary?.upcomingBirthdayCount ?? 0)}
          </div>
          <div className="text-[11px] text-[var(--mut)] mt-0.5">در انتظار ارسال هدیه</div>
        </div>
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
          <div className="text-[11px] font-semibold text-[var(--mut)]">صف انتظار فعال</div>
          <div className="text-2xl font-black text-[var(--ink)] mt-1 tabular-nums">
            {loading ? '—' : toPersianDigits(summary?.waitlistCount ?? 0)}
          </div>
          <div className="text-[11px] text-[var(--mut)] mt-0.5">مرتب‌شده بر اساس وفاداری</div>
        </div>
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
          <div className="text-[11px] font-semibold text-[var(--mut)]">موعد ترمیم نزدیک</div>
          <div className="text-2xl font-black text-[var(--ink)] mt-1 tabular-nums">
            {loading ? '—' : toPersianDigits(summary?.dueRebookCount ?? 0)}
          </div>
          <div className="text-[11px] text-[var(--mut)] mt-0.5">مشتری آماده یادآوری</div>
        </div>
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
          <div className="text-[11px] font-semibold text-[var(--mut)]">کارت هدیه فعال</div>
          <div className="text-2xl font-black text-[var(--ink)] mt-1 tabular-nums">
            {loading ? '—' : toPersianDigits(summary?.activeGiftCardsCount ?? 0)}
          </div>
          <div className="text-[11px] text-[var(--mut)] mt-0.5">
            کارت مهر: {summary?.stampCardEnabled ? 'فعال' : 'غیرفعال'}
          </div>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-10 inline-flex items-center gap-2 rounded-xl border px-3.5 text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--pro)] bg-[var(--pro)] text-white'
                  : 'border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--surface)]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {typeof t.count === 'number' && t.count > 0 && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-[var(--surface)] text-[var(--ink)]'
                  }`}
                >
                  {toPersianDigits(t.count)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {loading || !data ? (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-10 text-center text-xs text-[var(--mut)]">
          در حال بارگذاری اطلاعات وفاداری سالن...
        </div>
      ) : (
        <>
          {/* ==================== TAB 1: BIRTHDAYS ==================== */}
          {tab === 'birthdays' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--ink)]">
                    یادآور خودکار تولد مشتریان (از {toPersianDigits(remindDays)} روز قبل)
                  </h3>
                  <p className="text-[11px] text-[var(--mut)] mt-0.5">
                    سیستم {toPersianDigits(remindDays)} روز پیش از تولد هر مشتری به شما اعلان می‌دهد تا در صورت تمایل کد تخفیف یا هدیه تولد بفرستید.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={runningAlerts}
                    onClick={handleRunBirthdayAlerts}
                    className="h-9 inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] hover:bg-[var(--surface)] px-3 text-xs font-bold text-[var(--ink)] whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${runningAlerts ? 'animate-spin' : ''}`} />
                    بررسی مجدد یادآورها
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBdaySettings((v) => !v)}
                    className="h-9 inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] hover:bg-[var(--surface)] px-3 text-xs font-bold text-[var(--ink)] whitespace-nowrap cursor-pointer"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    تنظیمات
                  </button>
                </div>
              </div>

              {showBdaySettings && (
                <form
                  onSubmit={handleSaveBirthdaySettings}
                  className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5 space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">
                        یادآوری به سالن (روز قبل)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        dir="ltr"
                        value={bdayForm.remindDaysBefore}
                        onChange={(e) => setBdayForm({ ...bdayForm, remindDaysBefore: Number(e.target.value) || 7 })}
                        className={`${inputCls} text-center tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">
                        درصد تخفیف پیش‌فرض (٪)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={80}
                        dir="ltr"
                        value={bdayForm.defaultDiscountPct}
                        onChange={(e) => setBdayForm({ ...bdayForm, defaultDiscountPct: Number(e.target.value) || 0 })}
                        className={`${inputCls} text-center tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">
                        اعتبار هدیه پیش‌فرض (تومان)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        dir="ltr"
                        value={bdayForm.defaultGiftCashback}
                        onChange={(e) => setBdayForm({ ...bdayForm, defaultGiftCashback: Number(e.target.value) || 0 })}
                        className={`${inputCls} text-center tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">
                        مهلت استفاده (روز)
                      </label>
                      <input
                        type="number"
                        min={3}
                        max={90}
                        dir="ltr"
                        value={bdayForm.validDays}
                        onChange={(e) => setBdayForm({ ...bdayForm, validDays: Number(e.target.value) || 14 })}
                        className={`${inputCls} text-center tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">
                      متن پیش‌فرض پیام تبریک (قابل استفاده: {'{name}'} و {'{salon}'})
                    </label>
                    <textarea
                      rows={2}
                      value={bdayForm.messageTemplate || ''}
                      onChange={(e) => setBdayForm({ ...bdayForm, messageTemplate: e.target.value })}
                      className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-xs text-[var(--ink)] focus:outline-none focus:border-[var(--pro)]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bdayForm.autoSendGift}
                        onChange={(e) => setBdayForm({ ...bdayForm, autoSendGift: e.target.checked })}
                        className="h-4 w-4 accent-[var(--pro)]"
                      />
                      <span>ارسال خودکار هدیه پیش‌فرض به مشتری هم‌زمان با یادآور سالن</span>
                    </label>
                    <button
                      type="submit"
                      disabled={savingBdaySettings}
                      className="h-9 inline-flex items-center gap-1.5 rounded-xl bg-[var(--pro)] text-white px-4 text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingBdaySettings ? 'در حال ذخیره...' : 'ذخیره تنظیمات'}
                    </button>
                  </div>
                </form>
              )}

              {/* Urgent 7-day list */}
              <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
                <div className="px-4 py-3 bg-[var(--status-warn-bg)]/55 border-b border-[var(--line)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--status-warn-ink)]">
                    <Cake className="h-4 w-4" />
                    <span>بازه یادآوری فوری ({toPersianDigits(remindDays)} روز آینده)</span>
                  </div>
                  <span className="text-[11px] font-bold text-[var(--status-warn-ink)] tabular-nums">
                    {toPersianDigits(urgentBirthdays.length)} مشتری
                  </span>
                </div>
                {urgentBirthdays.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[var(--mut)]">
                    در {toPersianDigits(remindDays)} روز آینده تولدی ثبت نشده است.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--line)]">
                    {urgentBirthdays.map((item) => (
                      <BirthdayRow key={item.clientKey} item={item} onSendGift={openGiftModal} />
                    ))}
                  </div>
                )}
              </section>

              {/* Next 30 days */}
              {laterBirthdays.length > 0 && (
                <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
                  <div className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between gap-2 text-xs font-extrabold text-[var(--ink)]">
                    <span>سایر تولدهای ۳۰ روز آینده</span>
                    <span className="text-[11px] text-[var(--mut)] tabular-nums">
                      {toPersianDigits(laterBirthdays.length)} مشتری
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--line)]">
                    {laterBirthdays.map((item) => (
                      <BirthdayRow key={item.clientKey} item={item} onSendGift={openGiftModal} />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* ==================== TAB 2: STAMP CARD ==================== */}
          {tab === 'stamps' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <form
                  onSubmit={handleSaveStampCard}
                  className="lg:col-span-7 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
                    <div>
                      <h3 className="text-sm font-extrabold text-[var(--ink)]">تنظیمات کارت مهر سالن</h3>
                      <p className="text-[11px] text-[var(--mut)] mt-0.5">
                        با هر نوبت تکمیل‌شده، یک مهر خودکار برای مشتری ثبت و هنگام تکمیل کارت کد جایزه صادر می‌شود.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--ink)] shrink-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={stampForm.enabled}
                        onChange={(e) => setStampForm({ ...stampForm, enabled: e.target.checked })}
                        className="h-4 w-4 accent-[var(--pro)]"
                      />
                      <span>{stampForm.enabled ? 'فعال' : 'غیرفعال'}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">عنوان کارت</label>
                      <input
                        type="text"
                        value={stampForm.title}
                        onChange={(e) => setStampForm({ ...stampForm, title: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">
                        تعداد مهر تا دریافت جایزه (۳ تا ۱۲)
                      </label>
                      <input
                        type="number"
                        min={3}
                        max={12}
                        dir="ltr"
                        value={stampForm.targetStamps}
                        onChange={(e) =>
                          setStampForm({ ...stampForm, targetStamps: Math.max(3, Math.min(12, Number(e.target.value) || 5)) })
                        }
                        className={`${inputCls} text-center tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">نوع جایزه</label>
                      <select
                        value={stampForm.rewardType}
                        onChange={(e) => {
                          const rt = e.target.value as StampCardRewardType;
                          setStampForm({
                            ...stampForm,
                            rewardType: rt,
                            rewardValue: rt === 'percent' ? 30 : rt === 'fixed' ? 400_000 : 100,
                            rewardLabel: '',
                          });
                        }}
                        className={inputCls}
                      >
                        <option value="percent">درصد تخفیف</option>
                        <option value="fixed">مبلغ ثابت تخفیف (تومان)</option>
                        <option value="free_service">یک نوبت رایگان</option>
                      </select>
                    </div>
                    {stampForm.rewardType !== 'free_service' && (
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">
                          {stampForm.rewardType === 'percent' ? 'درصد تخفیف (٪)' : 'مبلغ تخفیف (تومان)'}
                        </label>
                        <input
                          type="number"
                          dir="ltr"
                          min={stampForm.rewardType === 'percent' ? 5 : 50000}
                          max={stampForm.rewardType === 'percent' ? 100 : 20000000}
                          value={stampForm.rewardValue}
                          onChange={(e) => setStampForm({ ...stampForm, rewardValue: Number(e.target.value) || 0 })}
                          className={`${inputCls} text-center tabular-nums`}
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">اعتبار کد جایزه (روز)</label>
                      <input
                        type="number"
                        min={7}
                        max={365}
                        dir="ltr"
                        value={stampForm.rewardValidDays}
                        onChange={(e) => setStampForm({ ...stampForm, rewardValidDays: Number(e.target.value) || 45 })}
                        className={`${inputCls} text-center tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">خدمت مشمول جایزه</label>
                      <select
                        value={stampForm.rewardServiceId || ''}
                        onChange={(e) => setStampForm({ ...stampForm, rewardServiceId: e.target.value || undefined })}
                        className={inputCls}
                      >
                        <option value="">همه خدمات سالن</option>
                        {services.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">متن نمایشی جایزه</label>
                      <input
                        type="text"
                        value={stampForm.rewardLabel}
                        onChange={(e) => setStampForm({ ...stampForm, rewardLabel: e.target.value })}
                        placeholder={formatStampRewardText({ ...stampForm, rewardLabel: '' })}
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1.5">رنگ کارت</label>
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(STAMP_CARD_THEMES) as StampCardTheme[]).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setStampForm({ ...stampForm, theme: t })}
                          className={`h-8 rounded-xl border px-3 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                            (stampForm.theme || 'teal') === t
                              ? 'border-[var(--pro)] bg-[var(--pro)] text-white'
                              : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                          }`}
                        >
                          {STAMP_CARD_THEMES[t].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--line)]">
                    <label className="inline-flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notifyCustomersOnSave}
                        onChange={(e) => setNotifyCustomersOnSave(e.target.checked)}
                        className="h-4 w-4 accent-[var(--pro)]"
                      />
                      <span>ارسال کامل کارت مهر به مشتریان باشگاه هنگام ذخیره</span>
                    </label>
                    <button
                      type="submit"
                      disabled={savingStamp}
                      className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-[var(--pro)] text-white px-5 text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      <Save className="h-4 w-4" />
                      {savingStamp ? 'در حال ذخیره...' : 'ذخیره تنظیمات کارت مهر'}
                    </button>
                  </div>
                </form>

                <div className="lg:col-span-5 flex flex-col justify-center gap-3">
                  <div>
                    <div className="text-[11px] font-semibold text-[var(--mut)] mb-2">پیش‌نمایش در پنل مشتری</div>
                    <StampCardVisual
                      providerName={providerName}
                      config={stampForm}
                      currentStamps={Math.min(stampForm.targetStamps - 1, 2)}
                    />
                  </div>
                  <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 space-y-2.5">
                    <div className="text-xs font-extrabold text-[var(--ink)]">ارسال دستی کارت مهر با اعلان پیامکی</div>
                    <input
                      type="text"
                      value={stampSendNote}
                      onChange={(e) => setStampSendNote(e.target.value)}
                      placeholder="یادداشت همراه کارت (اختیاری)"
                      className={inputCls}
                    />
                    <button
                      type="button"
                      disabled={sendingStampCard || !stampForm.enabled}
                      onClick={handleBroadcastStampCard}
                      className="w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--pro)] bg-[var(--pro)]/10 text-[var(--pro)] hover:bg-[var(--pro)] hover:text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {sendingStampCard ? 'در حال ارسال...' : 'ارسال کامل کارت مهر به همه مشتریان باشگاه'}
                    </button>
                    {!stampForm.enabled && (
                      <p className="text-[10px] text-[var(--mut)]">
                        برای ارسال گروهی، ابتدا کارت مهر را فعال و ذخیره کنید.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between text-xs font-extrabold text-[var(--ink)]">
                  <span>پیشرفت مشتریان نزدیک به جایزه</span>
                  <span className="text-[11px] text-[var(--mut)] tabular-nums">
                    {toPersianDigits(data.stampProgressClients.length)} مشتری
                  </span>
                </div>
                {data.stampProgressClients.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[var(--mut)]">
                    هنوز مراجعه تکمیل‌شده‌ای برای محاسبه مهرها ثبت نشده است.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--line)]">
                    {data.stampProgressClients.map((c) => (
                      <div key={c.key} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-[var(--ink)]">{c.clientName}</div>
                          <div className="text-[11px] text-[var(--mut)] tabular-nums">
                            {c.clientMobile ? `${toPersianDigits(c.clientMobile)} · ` : ''}
                            کل مراجعات: {toPersianDigits(c.completedVisits)}
                            {c.completedCardsCount > 0 ? ` · ${toPersianDigits(c.completedCardsCount)} کارت تکمیل‌شده` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums">
                          {c.activeRewardCode && (
                            <span className="rounded-lg bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)] px-2 py-0.5 text-[11px] font-bold">
                              جایزه فعال: <span dir="ltr" className="font-mono">{c.activeRewardCode}</span>
                            </span>
                          )}
                          <span className="font-extrabold text-[var(--ink)]">
                            {toPersianDigits(c.currentStamps)}/{toPersianDigits(c.targetStamps)} مهر
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ==================== TAB 3: GIFT CARDS ==================== */}
          {tab === 'gift_cards' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Lookup & Redeem */}
                <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--ink)]">
                    <CreditCard className="h-4 w-4 text-[var(--pro)]" />
                    <span>استعلام و کسر کارت هدیه در پذیرش</span>
                  </div>
                  <form onSubmit={handleLookupGiftCard} className="flex gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={lookupCode}
                      onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
                      placeholder="GIFT-XXXX-XXXX"
                      className={`${inputCls} font-mono text-center uppercase`}
                    />
                    <button
                      type="submit"
                      disabled={lookingUp}
                      className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-[var(--pro)] text-white px-4 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Search className="h-4 w-4" />
                      {lookingUp ? '...' : 'بررسی'}
                    </button>
                  </form>

                  {lookedUp && (
                    <div className="rounded-xl bg-[var(--surface)] p-3.5 space-y-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-extrabold text-[var(--ink)]">{lookedUp.recipientName}</div>
                          <div className="text-[11px] text-[var(--mut)]">{lookedUp.providerName}</div>
                        </div>
                        <div className="text-left tabular-nums">
                          <div className="text-sm font-black text-[var(--status-ok-ink)]">
                            {formatToman(lookedUp.remainingAmount)}
                          </div>
                          <div className="text-[10px] text-[var(--mut)]">موجودی قابل کسر</div>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="number"
                          dir="ltr"
                          min={1000}
                          max={lookedUp.remainingAmount}
                          value={redeemAmount}
                          onChange={(e) => setRedeemAmount(e.target.value)}
                          placeholder="مبلغ کسر (تومان)"
                          className={`${inputCls} text-right tabular-nums`}
                        />
                        <input
                          type="text"
                          value={redeemNote}
                          onChange={(e) => setRedeemNote(e.target.value)}
                          placeholder="توضیح پذیرش"
                          className={inputCls}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={redeeming}
                        onClick={handleRedeemGiftCard}
                        className="w-full h-9 rounded-xl bg-[var(--primary)] text-white font-bold text-xs cursor-pointer"
                      >
                        {redeeming ? 'در حال ثبت...' : 'تأیید و کسر از موجودی کارت'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Desk Issue */}
                <form
                  onSubmit={handleIssueDeskGiftCard}
                  className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--ink)]">
                    <Gift className="h-4 w-4 text-[var(--pro)]" />
                    <span>صدور حضوری کارت هدیه (ثبت در صندوق)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={issueRecipientName}
                      onChange={(e) => setIssueRecipientName(e.target.value)}
                      placeholder="نام گیرنده *"
                      className={inputCls}
                      required
                    />
                    <input
                      type="tel"
                      dir="ltr"
                      value={issueRecipientMobile}
                      onChange={(e) => setIssueRecipientMobile(e.target.value)}
                      placeholder="موبایل گیرنده *"
                      className={`${inputCls} text-right tabular-nums`}
                      required
                    />
                    <input
                      type="text"
                      value={issueSenderName}
                      onChange={(e) => setIssueSenderName(e.target.value)}
                      placeholder="نام خریدار / هدیه‌دهنده"
                      className={inputCls}
                    />
                    <input
                      type="number"
                      dir="ltr"
                      min={100000}
                      max={50000000}
                      value={issueAmount}
                      onChange={(e) => setIssueAmount(e.target.value)}
                      placeholder="مبلغ (تومان) *"
                      className={`${inputCls} text-right tabular-nums`}
                      required
                    />
                    <select
                      value={issueMethod}
                      onChange={(e) => setIssueMethod(e.target.value as PaymentMethod)}
                      className={inputCls}
                    >
                      <option value="pos">کارت‌خوان (POS)</option>
                      <option value="card_transfer">کارت به کارت</option>
                      <option value="cash">نقدی</option>
                    </select>
                    <select
                      value={issueOccasion}
                      onChange={(e) => setIssueOccasion(e.target.value as GiftCardOccasion)}
                      className={inputCls}
                    >
                      {(Object.keys(GIFT_OCCASION_LABELS) as GiftCardOccasion[]).map((k) => (
                        <option key={k} value={k}>
                          {GIFT_OCCASION_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(GIFT_CARD_THEMES) as GiftCardTheme[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setIssueTheme(t)}
                        className={`h-7 rounded-lg border px-2.5 text-[10px] font-semibold cursor-pointer ${
                          issueTheme === t
                            ? 'border-[var(--pro)] bg-[var(--pro)] text-white'
                            : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                        }`}
                      >
                        {GIFT_CARD_THEMES[t].label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={issueMessage}
                    onChange={(e) => setIssueMessage(e.target.value)}
                    placeholder="پیام کوتاه روی کارت (اختیاری)"
                    className={inputCls}
                  />
                  <button
                    type="submit"
                    disabled={issuingCard}
                    className="w-full h-10 rounded-xl bg-[var(--pro)] text-white font-bold text-xs cursor-pointer"
                  >
                    {issuingCard ? 'در حال صدور...' : 'صدور کارت هدیه و ثبت درآمد در دفتر روزنامه'}
                  </button>
                </form>
              </div>

              <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between text-xs font-extrabold text-[var(--ink)]">
                  <span>کارت‌های هدیه مرتبط با این سالن</span>
                  <span className="text-[11px] text-[var(--mut)] tabular-nums">
                    {toPersianDigits(data.giftCards.length)} کارت
                  </span>
                </div>
                {data.giftCards.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[var(--mut)]">هنوز کارت هدیه‌ای صادر نشده است.</div>
                ) : (
                  <div className="divide-y divide-[var(--line)]">
                    {data.giftCards.map((gc) => (
                      <div key={gc.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span dir="ltr" className="font-mono font-bold text-[var(--ink)]">
                              {gc.code}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyText(gc.code, 'کد کارت هدیه کپی شد')}
                              className="text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                              aria-label="کپی کد"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <span className="text-[11px] text-[var(--mut)]">· {gc.recipientName}</span>
                          </div>
                          <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                            از طرف {gc.senderName} · اعتبار تا {getJalaaliNumericDate(gc.expiresAt.slice(0, 10))}
                            {gc.paymentMode === 'salon_desk' ? ' · صدور حضوری' : ' · آنلاین (نمایشی)'}
                          </div>
                        </div>
                        <div className="text-left tabular-nums">
                          <div className="font-extrabold text-[var(--ink)]">{formatToman(gc.remainingAmount)}</div>
                          <div className="text-[10px] text-[var(--mut)]">از {formatToman(gc.initialAmount)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ==================== TAB 4: SMART WAITLIST ==================== */}
          {tab === 'waitlist' && (
            <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-extrabold text-[var(--ink)]">صف انتظار مرتب‌شده بر اساس اولویت وفاداری</h3>
                  <p className="text-[11px] text-[var(--mut)] mt-0.5">
                    هر زمان نوبتی لغو شود، ۲ نفر اول این صف به‌طور خودکار اعلان دریافت می‌کنند.
                  </p>
                </div>
                <span className="text-[11px] text-[var(--mut)] tabular-nums">
                  {toPersianDigits(data.waitlist.length)} درخواست
                </span>
              </div>
              {data.waitlist.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--mut)]">
                  در حال حاضر کسی در لیست انتظار سالن نیست.
                </div>
              ) : (
                <div className="divide-y divide-[var(--line)]">
                  {data.waitlist.map((w, idx) => {
                    const isBusy = busyWaitlistId === w.id;
                    return (
                      <div key={w.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-black text-[var(--pro)] tabular-nums">
                              #{toPersianDigits(idx + 1)}
                            </span>
                            <span className="text-xs font-extrabold text-[var(--ink)]">{w.customerName}</span>
                            <span className="text-[11px] font-bold text-[var(--mut)] tabular-nums">
                              سطح {w.loyaltyTierLabel} · امتیاز صف {toPersianDigits(w.priorityScore)} ·{' '}
                              {toPersianDigits(w.completedVisitsAtProvider)} مراجعه
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                w.status === 'notified'
                                  ? 'bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]'
                                  : w.status === 'booked'
                                    ? 'bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)]'
                                    : 'bg-[var(--surface)] text-[var(--mut)]'
                              }`}
                            >
                              {w.status === 'waiting'
                                ? 'در انتظار'
                                : w.status === 'notified'
                                  ? `اطلاع‌رسانی‌شده${w.notifiedSlot ? ` (${toPersianDigits(w.notifiedSlot)})` : ''}`
                                  : w.status === 'booked'
                                    ? 'رزروشده'
                                    : 'منقضی'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--mut)]">
                            {w.serviceTitle}
                            {w.staffName ? ` · ${w.staffName}` : ' · هر متخصص آزاد'} ·{' '}
                            {getJalaaliDayLabel(w.preferredDate)} · {WAITLIST_WINDOW_LABELS[w.timeWindow]}
                          </div>
                          {w.note && <div className="text-[11px] text-[var(--ink)]">یادداشت: {w.note}</div>}
                        </div>

                        {(w.status === 'waiting' || w.status === 'notified') && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <input
                              type="text"
                              dir="ltr"
                              placeholder="ساعت (مثلاً 16:00)"
                              value={slotById[w.id] ?? w.notifiedSlot ?? ''}
                              onChange={(e) => setSlotById((prev) => ({ ...prev, [w.id]: e.target.value }))}
                              className="h-9 w-32 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2.5 text-xs text-center tabular-nums"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleNotifyWaitlist(w, true)}
                              className="h-9 inline-flex items-center gap-1 rounded-xl bg-[var(--pro)] text-white px-3 text-xs font-bold whitespace-nowrap cursor-pointer"
                            >
                              <Send className="h-3.5 w-3.5" />
                              اطلاع‌رسانی
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleWaitlistStatus(w, 'booked')}
                              className="h-9 inline-flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--surface)] px-3 text-xs font-bold text-[var(--ink)] whitespace-nowrap cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5 text-[var(--primary)]" />
                              رزرو شد
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleWaitlistStatus(w, 'cancelled')}
                              className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--danger)] cursor-pointer"
                              aria-label="حذف از صف"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ==================== TAB 5: REBOOK & AFTERCARE ==================== */}
          {tab === 'rebook_aftercare' && (
            <div className="space-y-5">
              {/* Due Rebooks */}
              <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold text-[var(--ink)]">مشتریان در موعد ترمیم و تمدید</h3>
                    <p className="text-[11px] text-[var(--mut)] mt-0.5">
                      بر اساس دوره یادآوری تعریف‌شده برای هر خدمت در بخش خدمات سالن محاسبه می‌شود.
                    </p>
                  </div>
                  <span className="text-[11px] text-[var(--mut)] tabular-nums">
                    {toPersianDigits(data.rebookDue.length)} مشتری
                  </span>
                </div>
                {data.rebookDue.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[var(--mut)]">
                    در حال حاضر مشتریِ دارای موعد ترمیم عقب‌افتاده یا نزدیک ندارید.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--line)]">
                    {data.rebookDue.map((item) => (
                      <div key={item.key} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-extrabold text-[var(--ink)]">{item.clientName}</span>
                            <span className="text-[var(--mut)]">· {item.serviceTitle}</span>
                            <span
                              className={`text-[11px] font-bold tabular-nums ${
                                item.daysUntilDue <= 0 ? 'text-[var(--status-warn-ink)]' : 'text-[var(--pro)]'
                              }`}
                            >
                              {item.daysUntilDue < 0
                                ? `${toPersianDigits(Math.abs(item.daysUntilDue))} روز گذشته`
                                : item.daysUntilDue === 0
                                  ? 'امروز'
                                  : `${toPersianDigits(item.daysUntilDue)} روز مانده`}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                            {item.clientMobile ? `${toPersianDigits(item.clientMobile)} · ` : ''}
                            آخرین مراجعه: {getJalaaliNumericDate(item.lastVisitDate)} · دوره:{' '}
                            {toPersianDigits(item.intervalDays)} روزه
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={remindingKey === item.key}
                          onClick={() => handleSendRebookReminder(item)}
                          className="h-9 inline-flex items-center gap-1.5 rounded-xl bg-[var(--pro)] text-white px-3.5 text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {remindingKey === item.key ? 'در حال ارسال...' : 'ارسال یادآور ترمیم'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Aftercare Manager */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--ink)]">کارت‌های مراقبت بعد از خدمت</h3>
                    <p className="text-[11px] text-[var(--mut)] mt-0.5">
                      از داخل جزئیات هر نوبت نیز می‌توانید کارت مراقبت و فرمول زیبایی مشتری را ارسال کنید.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAftercare(null);
                      setShowNewAftercare((v) => !v);
                    }}
                    className="h-9 inline-flex items-center gap-1.5 rounded-xl bg-[var(--pro)] text-white px-3.5 text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    {showNewAftercare ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    {showNewAftercare ? 'بستن فرم' : 'کارت مراقبت جدید'}
                  </button>
                </div>

                {(showNewAftercare || editingAftercare) && (
                  <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5">
                    <AftercareEditorPanel
                      initialCard={editingAftercare}
                      allowClientInput={!editingAftercare}
                      onSaved={async () => {
                        onNotice('ok', 'کارت مراقبت ثبت و برای مشتری ارسال شد.');
                        setShowNewAftercare(false);
                        setEditingAftercare(null);
                        await load();
                        onSummaryChanged?.();
                      }}
                      onCancel={() => {
                        setShowNewAftercare(false);
                        setEditingAftercare(null);
                      }}
                      onError={(msg) => onNotice('err', msg)}
                    />
                  </div>
                )}

                <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] divide-y divide-[var(--line)]">
                  {data.aftercareCards.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[var(--mut)]">
                      هنوز کارت مراقبتی ثبت نشده است.
                    </div>
                  ) : (
                    data.aftercareCards.map((card) => (
                      <div key={card.id} className="p-4 flex flex-wrap items-start justify-between gap-3 text-xs">
                        <div className="min-w-0 space-y-1">
                          <div className="font-extrabold text-[var(--ink)]">{card.title}</div>
                          <div className="text-[11px] text-[var(--mut)] tabular-nums">
                            {card.customerName} · {card.serviceTitle} ·{' '}
                            {toPersianDigits(card.checkedDoIndices.length)}/{toPersianDigits(card.dos.length)} توصیه تیک خورده
                            {card.nextVisitDate ? ` · جلسه بعد: ${getJalaaliNumericDate(card.nextVisitDate)}` : ''}
                          </div>
                          {card.beautyFormula && (
                            <div className="text-[11px] text-[var(--ink)]">فرمول: {card.beautyFormula}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setShowNewAftercare(false);
                              setEditingAftercare(card);
                            }}
                            className="h-8 rounded-lg border border-[var(--line)] px-3 text-[11px] font-bold text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
                          >
                            ویرایش
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAftercare(card.id)}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--line)] text-[var(--mut)] hover:text-[var(--danger)] cursor-pointer"
                            aria-label="حذف کارت مراقبت"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ==================== TAB 6: DIRECT MESSAGES & REACTIONS ==================== */}
          {tab === 'messages' && (
            <div className="space-y-5">
              {/* Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
                  <div className="text-[11px] font-semibold text-[var(--mut)]">کل پیام‌ها و کارت‌های ارسالی</div>
                  <div className="text-2xl font-black text-[var(--ink)] mt-1 tabular-nums">
                    {toPersianDigits(sentMessagesData?.stats.totalSent ?? 0)}
                  </div>
                </div>
                <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
                  <div className="text-[11px] font-semibold text-[var(--mut)]">پیام‌های دارای واکنش مشتری</div>
                  <div className="text-2xl font-black text-[var(--pro)] mt-1 tabular-nums">
                    {toPersianDigits(sentMessagesData?.stats.reactedCount ?? 0)}
                  </div>
                </div>
                <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4">
                  <div className="text-[11px] font-semibold text-[var(--mut)]">خوانده‌نشده نزد مشتریان</div>
                  <div className="text-2xl font-black text-[var(--ink)] mt-1 tabular-nums">
                    {toPersianDigits(sentMessagesData?.stats.unreadCount ?? 0)}
                  </div>
                </div>
              </div>

              {sentMessagesData && Object.keys(sentMessagesData.stats.reactionBreakdown).length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {NOTIFICATION_REACTIONS.map((r) => {
                    const count = sentMessagesData.stats.reactionBreakdown[r.key] || 0;
                    if (!count) return null;
                    return (
                      <span
                        key={r.key}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-1.5 text-xs font-bold text-[var(--ink)] tabular-nums"
                      >
                        <span className="text-sm">{r.emoji}</span>
                        <span>{r.label}:</span>
                        <span className="text-[var(--pro)]">{toPersianDigits(count)}</span>
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Composer */}
              <form
                onSubmit={handleSendDirectMessage}
                className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--line)]">
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--ink)]">ارسال پیام جدید به مشتریان</h3>
                    <p className="text-[11px] text-[var(--mut)] mt-0.5">
                      پیام با نوتیفیکیشن گوشی، زنگ پیامک و ویبره ارسال می‌شود و مشتری می‌تواند با ایموجی یا پاسخ کوتاه واکنش نشان دهد.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMsgScope('club_all')}
                      className={`h-8 rounded-xl border px-3 text-[11px] font-bold cursor-pointer ${
                        msgScope === 'club_all'
                          ? 'border-[var(--pro)] bg-[var(--pro)] text-white'
                          : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                      }`}
                    >
                      همه مشتریان باشگاه
                    </button>
                    <button
                      type="button"
                      onClick={() => setMsgScope('single')}
                      className={`h-8 rounded-xl border px-3 text-[11px] font-bold cursor-pointer ${
                        msgScope === 'single'
                          ? 'border-[var(--pro)] bg-[var(--pro)] text-white'
                          : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                      }`}
                    >
                      یک مشتری خاص
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {msgScope === 'single' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">گیرنده</label>
                      <select
                        value={msgRecipientUserId}
                        onChange={(e) => setMsgRecipientUserId(e.target.value)}
                        className={inputCls}
                      >
                        {(sentMessagesData?.recipients || []).length === 0 ? (
                          <option value="">مشتری ثبت‌نام‌شده‌ای یافت نشد</option>
                        ) : (
                          (sentMessagesData?.recipients || []).map((r) => (
                            <option key={r.userId} value={r.userId}>
                              {r.name} ({toPersianDigits(r.mobile)})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  )}
                  <div className={msgScope === 'single' ? '' : 'sm:col-span-2'}>
                    <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">عنوان پیام (اختیاری)</label>
                    <input
                      type="text"
                      maxLength={100}
                      value={msgTitle}
                      onChange={(e) => setMsgTitle(e.target.value)}
                      placeholder={`مثلاً: اطلاع‌رسانی ویژه از ${providerName}`}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">کد هدیه / تخفیف (اختیاری)</label>
                    <input
                      type="text"
                      dir="ltr"
                      maxLength={32}
                      value={msgOfferCode}
                      onChange={(e) => setMsgOfferCode(e.target.value.toUpperCase())}
                      placeholder="OFFER20"
                      className={`${inputCls} font-mono text-center uppercase`}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">متن پیام *</label>
                  <textarea
                    rows={3}
                    required
                    maxLength={500}
                    value={msgBody}
                    onChange={(e) => setMsgBody(e.target.value)}
                    placeholder="متن کامل پیام خود را برای مشتریان بنویسید..."
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-xs text-[var(--ink)] focus:outline-none focus:border-[var(--pro)]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={sendingMsg || !msgBody.trim() || (msgScope === 'single' && !msgRecipientUserId)}
                    className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-[var(--pro)] text-white px-5 text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    {sendingMsg ? 'در حال ارسال...' : msgScope === 'club_all' ? 'ارسال پیام به همه مشتریان' : 'ارسال پیام'}
                  </button>
                </div>
              </form>

              {/* Sent feed & reactions */}
              <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-[var(--ink)]">
                    تاریخچه پیام‌ها، کارت‌های مهر و واکنش‌های مشتریان
                  </div>
                  <button
                    type="button"
                    disabled={loadingMessages}
                    onClick={loadSentMessages}
                    className="h-8 inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-2.5 text-[11px] font-bold text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingMessages ? 'animate-spin' : ''}`} />
                    به‌روزرسانی
                  </button>
                </div>

                {loadingMessages && !sentMessagesData ? (
                  <div className="p-8 text-center text-xs text-[var(--mut)]">در حال دریافت تاریخچه پیام‌ها...</div>
                ) : !sentMessagesData || sentMessagesData.items.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[var(--mut)]">
                    هنوز پیام یا کارت مهری از طریق این سالن ارسال نشده است.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--line)]">
                    {sentMessagesData.items.map((item) => {
                      const reactionMeta = item.reaction ? NOTIFICATION_REACTION_META[item.reaction] : undefined;
                      const kindLabel =
                        item.cardKind === 'stamp_card'
                          ? 'کارت مهر'
                          : item.cardKind === 'vip_offer'
                            ? 'تخفیف اختصاصی'
                            : item.cardKind === 'birthday'
                              ? 'هدیه تولد'
                              : item.cardKind === 'aftercare'
                                ? 'کارت مراقبت'
                                : item.cardKind === 'gift_card'
                                  ? 'کارت هدیه'
                                  : 'پیام سالن';

                      return (
                        <div key={item.id} className="p-4 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="font-extrabold text-[var(--ink)]">{item.recipientName}</span>
                              <span className="rounded-md bg-[var(--surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--mut)]">
                                {kindLabel}
                              </span>
                              <span
                                className={`text-[10px] font-bold ${
                                  item.readAt ? 'text-[var(--status-ok-ink)]' : 'text-[var(--mut)]'
                                }`}
                              >
                                {item.readAt ? 'دیده‌شده' : 'در انتظار مشاهده'}
                              </span>
                            </div>
                            <span className="text-[11px] text-[var(--mut)] tabular-nums">
                              {getJalaaliDateFull(item.createdAt)}
                            </span>
                          </div>
                          <div className="font-bold text-[var(--ink)]">{item.title}</div>
                          <p className="text-[11px] text-[var(--mut)] leading-relaxed whitespace-pre-line">{item.body}</p>

                          {(reactionMeta || item.reactionNote) && (
                            <div className="rounded-xl bg-[var(--status-ok-bg)]/55 border border-[var(--line)] px-3 py-2 flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="font-bold text-[var(--mut)]">واکنش مشتری:</span>
                              {reactionMeta && (
                                <span className="font-extrabold text-[var(--ink)]">
                                  {reactionMeta.emoji} {reactionMeta.label}
                                </span>
                              )}
                              {item.reactionNote && (
                                <span className="text-[var(--ink)]">«{item.reactionNote}»</span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}

      {/* Send Birthday Discount Modal */}
      {giftTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setGiftTarget(null)}
        >
          <form
            onSubmit={handleSendBirthdayGift}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-[var(--line)] bg-[var(--bg)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--ink)]">
                  ارسال هدیه تولد به {giftTarget.clientName}
                </h3>
                <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
                  تولد: {giftTarget.birthdayLabel} ({giftTarget.daysUntil === 0 ? 'امروز' : `${toPersianDigits(giftTarget.daysUntil)} روز دیگر`})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGiftTarget(null)}
                className="h-9 w-9 inline-flex items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--ink)] cursor-pointer"
                aria-label="بستن"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">درصد تخفیف (٪)</label>
                <input
                  type="number"
                  min={0}
                  max={80}
                  dir="ltr"
                  value={giftDiscountPct}
                  onChange={(e) => setGiftDiscountPct(Number(e.target.value) || 0)}
                  className={`${inputCls} text-center tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">اعتبار هدیه (تومان)</label>
                <input
                  type="number"
                  min={0}
                  step={50000}
                  dir="ltr"
                  value={giftCashback}
                  onChange={(e) => setGiftCashback(Number(e.target.value) || 0)}
                  className={`${inputCls} text-center tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">اعتبار (روز)</label>
                <input
                  type="number"
                  min={3}
                  max={90}
                  dir="ltr"
                  value={giftValidDays}
                  onChange={(e) => setGiftValidDays(Number(e.target.value) || 14)}
                  className={`${inputCls} text-center tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">خدمت مشمول</label>
              <select value={giftServiceId} onChange={(e) => setGiftServiceId(e.target.value)} className={inputCls}>
                <option value="">همه خدمات سالن</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--mut)] mb-1">متن پیام تبریک</label>
              <textarea
                rows={3}
                value={giftMessage}
                onChange={(e) => setGiftMessage(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-xs text-[var(--ink)] focus:outline-none focus:border-[var(--pro)]"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={giftSendSms}
                onChange={(e) => setGiftSendSms(e.target.checked)}
                className="h-4 w-4 accent-[var(--pro)]"
              />
              <span>
                ارسال هم‌زمان پیامک{data && !data.smsGatewayConfigured ? ' (درگاه پیامک در حالت آزمایشی)' : ''}
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setGiftTarget(null)}
                className="h-10 rounded-xl border border-[var(--line)] px-4 text-xs font-bold text-[var(--ink)] cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={sendingGift}
                className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-[var(--pro)] text-white px-5 text-xs font-bold cursor-pointer"
              >
                <Send className="h-4 w-4" />
                {sendingGift ? 'در حال ارسال...' : 'ارسال هدیه تولد'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function BirthdayRow({
  item,
  onSendGift,
}: {
  item: UpcomingBirthdayItem;
  onSendGift: (item: UpcomingBirthdayItem) => void;
}) {
  const when =
    item.daysUntil === 0
      ? 'امروز'
      : item.daysUntil === 1
        ? 'فردا'
        : `${toPersianDigits(item.daysUntil)} روز دیگر`;

  return (
    <div className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold text-[var(--ink)]">{item.clientName}</span>
          <span className="text-[11px] font-bold text-[var(--pro)] tabular-nums">
            {item.birthdayLabel} · {when}
          </span>
          {item.salonNotifiedAt && (
            <span className="text-[10px] text-[var(--mut)]">· یادآور سالن ارسال شده</span>
          )}
        </div>
        <div className="text-[11px] text-[var(--mut)] mt-0.5 tabular-nums">
          {item.clientMobile ? `${toPersianDigits(item.clientMobile)} · ` : ''}
          {toPersianDigits(item.visitsCount)} مراجعه · مجموع پرداخت: {formatToman(item.totalSpent)}
        </div>
      </div>

      <div className="shrink-0">
        {item.giftSentAt ? (
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--status-ok-bg)] text-[var(--status-ok-ink)] px-3 py-1.5 text-[11px] font-bold tabular-nums">
            <Check className="h-3.5 w-3.5" />
            <span>
              هدیه ارسال شد
              {item.giftDiscountPct ? ` (${toPersianDigits(item.giftDiscountPct)}٪)` : ''}
              {item.giftOfferCode ? ` · ${item.giftOfferCode}` : ''}
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onSendGift(item)}
            className="h-9 inline-flex items-center gap-1.5 rounded-xl bg-[var(--pro)] text-white hover:opacity-95 px-3.5 text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            <Gift className="h-3.5 w-3.5" />
            ارسال تخفیف تولد
          </button>
        )}
      </div>
    </div>
  );
}
