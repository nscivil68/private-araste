import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, Check, Copy, Gift, MessageSquareHeart, Sparkles, X } from 'lucide-react';
import { apiFetch, getAuthToken, refreshSession } from '../lib/api';
import { requestOsNotificationPermission, showOsNotification, triggerNotificationFeedback } from '../lib/feedback';
import { enableBackgroundPush } from '../lib/push';
import { NOTIFICATION_REACTIONS, toPersianDigits } from '../shared/fa';
import { STAMP_CARD_THEMES } from '../shared/loyalty';
import type {
  NotificationItem,
  NotificationReactionEmoji,
  NotificationStampCardMeta,
  User,
} from '../shared/types';

export const TEST_SMS_BANNER_EVENT = 'arasteh:test-sms-banner';

interface MiniStampCardPreviewProps {
  meta: NotificationStampCardMeta;
  providerName?: string;
  compact?: boolean;
  onCopyCode?: (code: string) => void;
}

export function MiniStampCardPreview({
  meta,
  providerName,
  compact = false,
  onCopyCode,
}: MiniStampCardPreviewProps) {
  const theme = STAMP_CARD_THEMES[meta.theme || 'teal'] || STAMP_CARD_THEMES.teal;
  const target = Math.max(1, Math.min(12, meta.targetStamps || 5));
  const current = Math.max(0, Math.min(target, meta.currentStamps || 0));
  const remaining = Math.max(0, target - current);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!meta.rewardCode) return;
    navigator.clipboard?.writeText(meta.rewardCode).catch(() => {});
    setCopied(true);
    onCopyCode?.(meta.rewardCode);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className={`rounded-2xl border ${theme.shellClass} ${compact ? 'p-3' : 'p-4'} space-y-2.5`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {providerName && (
            <div className={`text-[10px] font-semibold truncate ${theme.mutedClass}`}>
              {providerName}
            </div>
          )}
          <div className={`${compact ? 'text-xs' : 'text-sm'} font-extrabold truncate ${theme.textClass}`}>
            {meta.title || 'کارت مهر وفاداری'}
          </div>
        </div>
        <div className="text-left shrink-0 tabular-nums">
          <div className={`${compact ? 'text-sm' : 'text-base'} font-black leading-none ${theme.accentTextClass}`}>
            {toPersianDigits(current)}/{toPersianDigits(target)}
          </div>
          <div className={`text-[9px] mt-0.5 ${theme.mutedClass}`}>مهر</div>
        </div>
      </div>

      <div
        className={`grid gap-1.5 ${
          target <= 5
            ? 'grid-cols-5'
            : target === 6
              ? 'grid-cols-6'
              : target <= 8
                ? 'grid-cols-4 sm:grid-cols-8'
                : 'grid-cols-5 sm:grid-cols-6'
        }`}
      >
        {Array.from({ length: target }, (_, i) => {
          const filled = i < current;
          const isReward = i === target - 1;
          return (
            <div
              key={i}
              className={`flex items-center justify-center rounded-lg border tabular-nums ${
                compact ? 'h-6 text-[10px]' : 'h-8 text-[11px]'
              } ${filled ? `${theme.filledSlotClass} font-black` : `${theme.emptySlotClass} font-semibold`}`}
            >
              {filled ? (
                <Check className={compact ? 'h-3 w-3 stroke-[3]' : 'h-3.5 w-3.5 stroke-[3]'} />
              ) : isReward ? (
                <Gift className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
              ) : (
                toPersianDigits(i + 1)
              )}
            </div>
          );
        })}
      </div>

      <div className={`flex flex-wrap items-center justify-between gap-2 pt-2 border-t ${theme.dividerClass}`}>
        <div className={`flex items-center gap-1 text-[11px] font-bold min-w-0 ${theme.textClass}`}>
          <Award className={`h-3.5 w-3.5 shrink-0 ${theme.accentTextClass}`} />
          <span className="truncate">جایزه: {meta.rewardLabel}</span>
        </div>
        {!meta.rewardCode && (
          <span className={`text-[10px] tabular-nums shrink-0 ${theme.mutedClass}`}>
            {toPersianDigits(remaining)} مهر مانده
          </span>
        )}
      </div>

      {meta.rewardCode && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-black/25 border border-white/20 px-2.5 py-1.5 text-[11px] text-white">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className={`h-3 w-3 shrink-0 ${theme.accentTextClass}`} />
            <span className="truncate">کد جایزه:</span>
            <span dir="ltr" className="font-mono font-bold tracking-wider">
              {meta.rewardCode}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-md bg-white/15 hover:bg-white/25 px-2 py-0.5 text-[10px] font-bold shrink-0 cursor-pointer"
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? 'کپی شد' : 'کپی'}
          </button>
        </div>
      )}
    </div>
  );
}

interface LiveNotificationCenterProps {
  user: User | null;
  onOpenNotifications: () => void;
  onUnreadCountChange?: (count: number) => void;
}

export function LiveNotificationCenter({
  user,
  onOpenNotifications,
  onUnreadCountChange,
}: LiveNotificationCenterProps) {
  const [banner, setBanner] = useState<NotificationItem | null>(null);
  const [isTestBanner, setIsTestBanner] = useState(false);
  const [reacting, setReacting] = useState(false);
  const [reactedEmoji, setReactedEmoji] = useState<NotificationReactionEmoji | null>(null);
  const [paused, setPaused] = useState(false);
  const [pushState, setPushState] = useState<'unknown' | 'enabled' | 'unavailable'>('unknown');

  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedForRef = useRef<string | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const onOpenRef = useRef(onOpenNotifications);
  const onUnreadRef = useRef(onUnreadCountChange);

  useEffect(() => {
    onOpenRef.current = onOpenNotifications;
  }, [onOpenNotifications]);

  useEffect(() => {
    onUnreadRef.current = onUnreadCountChange;
  }, [onUnreadCountChange]);

  const showBanner = useCallback((item: NotificationItem, isTest = false) => {
    setBanner(item);
    setIsTestBanner(isTest);
    setReactedEmoji(item.reaction || null);
  }, []);

  // Auto-dismiss banner after 9s unless hovered
  useEffect(() => {
    if (!banner || paused) return;
    dismissTimerRef.current = window.setTimeout(() => {
      setBanner(null);
    }, 9000);
    return () => {
      if (dismissTimerRef.current) window.clearTimeout(dismissTimerRef.current);
    };
  }, [banner, paused]);

  // Listen for test SMS banner trigger from Customer Inbox
  useEffect(() => {
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<NotificationItem | undefined>;
      const demo: NotificationItem = custom.detail || {
        id: `test-${Date.now()}`,
        userId: user?.id || 'demo',
        type: 'loyalty.stamp_card',
        channelIdentity: 'ok',
        title: 'آزمایش اعلان پیامکی و کارت مهر وفاداری',
        body: 'اعلان‌های سالن با زنگ پیامک، ویبره موبایل و امکان ارسال واکنش سریع روی گوشی شما نمایش داده می‌شوند.',
        senderProviderName: 'آراسته · پیش‌نمایش پیام',
        cardKind: 'stamp_card',
        stampCardMeta: {
          title: 'کارت مهر وفاداری ویژه',
          currentStamps: 3,
          targetStamps: 5,
          rewardLabel: '۳۰٪ تخفیف مراجعه بعدی',
          theme: 'teal',
        },
        createdAt: new Date().toISOString(),
      };
      showBanner(demo, true);
    };
    window.addEventListener(TEST_SMS_BANNER_EVENT, handler);
    return () => window.removeEventListener(TEST_SMS_BANNER_EVENT, handler);
  }, [showBanner, user?.id]);

  // Request browser-level notification permission and keep every active device on an SSE stream.
  useEffect(() => {
    if (!user?.id) {
      seenIdsRef.current = new Set();
      initializedForRef.current = null;
      setBanner(null);
      onUnreadRef.current?.(0);
      return;
    }

    let active = true;
    let streamActive = false;
    let reconnectTimer: number | null = null;
    let fallbackTimer: number | null = null;
    let streamAbort: AbortController | null = null;

    requestOsNotificationPermission().catch(() => {});

    const processSnapshot = (items: NotificationItem[]) => {
      if (!active) return;
      const unread = items.filter((n) => !n.readAt).length;
      onUnreadRef.current?.(unread);

      if (initializedForRef.current !== user.id) {
        seenIdsRef.current = new Set(items.map((n) => n.id));
        initializedForRef.current = user.id;
        return;
      }

      const fresh = items.filter((n) => !seenIdsRef.current.has(n.id) && !n.readAt);
      for (const n of items) seenIdsRef.current.add(n.id);
      if (fresh.length > 0) {
        const newest = fresh[0];
        const channel =
          newest.type === 'salon.message' || newest.type === 'loyalty.stamp_card'
            ? 'sms'
            : newest.channelIdentity;
        triggerNotificationFeedback(channel);
        showOsNotification(newest.title, newest.body, newest.id, () => onOpenRef.current());
        showBanner(newest, false);
        window.dispatchEvent(new CustomEvent('arasteh:notifications-updated', { detail: items }));
      }
    };

    const pollFallback = async () => {
      if (!active) return;
      try {
        const res = await apiFetch<{ items: NotificationItem[] }>('/notifications');
        processSnapshot(res.items || []);
      } catch {
        // SSE reconnect is the primary path; keep this fallback for older proxies/browsers.
      }
    };

    const scheduleReconnect = () => {
      if (!active || reconnectTimer !== null) return;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        void connect();
      }, 1500);
    };

    const connect = async () => {
      if (!active || streamActive) return;
      const token = getAuthToken();
      if (!token) {
        await refreshSession();
      }
      const accessToken = getAuthToken();
      if (!accessToken) {
        scheduleReconnect();
        return;
      }
      streamAbort = new AbortController();
      try {
        const response = await fetch('/api/v1/notifications/stream', {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'X-Arasteh-Client': 'web',
          },
          credentials: 'same-origin',
          signal: streamAbort.signal,
        });
        if (!response.ok || !response.body) throw new Error('notification stream unavailable');
        streamActive = true;
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (active) {
          const chunk = await reader.read();
          if (chunk.done) break;
          buffer += decoder.decode(chunk.value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';
          for (const frame of frames) {
            const data = frame
              .split('\n')
              .filter((line) => line.startsWith('data:'))
              .map((line) => line.slice(5).trim())
              .join('');
            if (!data) continue;
            try {
              const payload = JSON.parse(data) as { items?: NotificationItem[] };
              processSnapshot(payload.items || []);
            } catch {
              // Ignore malformed transient frames and keep the stream alive.
            }
          }
        }
      } catch {
        // Reconnect below; the fallback timer continues to cover a temporarily unavailable stream.
      } finally {
        streamActive = false;
        if (active) scheduleReconnect();
      }
    };

    void pollFallback();
    void connect();
    fallbackTimer = window.setInterval(() => {
      if (!streamActive) void pollFallback();
    }, 20_000);
    const onVisibility = () => {
      if (!document.hidden) {
        if (!streamActive) void connect();
        void pollFallback();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      streamAbort?.abort();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (fallbackTimer !== null) window.clearInterval(fallbackTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user?.id, showBanner]);

  if (!banner) {
    if (!user?.id || pushState === 'enabled') return null;
    return (
      <button
        type="button"
        onClick={async () => {
          const result = await enableBackgroundPush().catch(() => ({ enabled: false, reason: 'فعال‌سازی اعلان ناموفق بود.' }));
          setPushState(result.enabled ? 'enabled' : 'unavailable');
        }}
        className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:end-4 z-[90] rounded-2xl border border-[var(--line)] bg-[var(--card)] px-4 py-3 text-xs font-bold text-[var(--ink)] shadow-xl hover:border-[var(--primary)]"
      >
        فعال‌سازی اعلان‌های پس‌زمینه روی این دستگاه
      </button>
    );
  }

  const handleQuickReact = async (emojiKey: NotificationReactionEmoji) => {
    setReactedEmoji(emojiKey);
    if (isTestBanner) {
      triggerNotificationFeedback('info', true);
      setTimeout(() => setBanner(null), 900);
      return;
    }
    setReacting(true);
    try {
      await apiFetch(`/notifications/${banner.id}/react`, {
        method: 'PATCH',
        body: JSON.stringify({ reaction: emojiKey }),
      });
      window.dispatchEvent(new CustomEvent('arasteh:notifications-updated'));
      setTimeout(() => setBanner(null), 800);
    } catch {
      // keep banner open so user can retry
    } finally {
      setReacting(false);
    }
  };

  const handleOpenInbox = () => {
    if (!isTestBanner) {
      apiFetch(`/notifications/${banner.id}/read`, { method: 'PATCH' }).catch(() => {});
    }
    setBanner(null);
    onOpenNotifications();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="fixed top-3 inset-x-3 sm:inset-x-auto sm:end-4 sm:w-[400px] z-[95] rounded-2xl border border-[var(--line)] bg-[var(--card)]/95 backdrop-blur-md shadow-2xl overflow-hidden"
    >
      {/* Top phone-style accent strip */}
      <div className="h-1 w-full bg-[var(--primary)]" />

      <div className="p-3.5 space-y-2.5">
        <div className="flex items-start gap-3">
          {banner.senderAvatarUrl ? (
            <img
              src={banner.senderAvatarUrl}
              alt={banner.senderProviderName || 'سالن'}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-xl object-cover shrink-0 border border-[var(--line)]"
            />
          ) : (
            <div className="h-10 w-10 rounded-xl bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center shrink-0">
              {banner.stampCardMeta ? (
                <Award className="h-5 w-5" />
              ) : (
                <MessageSquareHeart className="h-5 w-5" />
              )}
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-[var(--primary)] truncate">
                {banner.senderProviderName || 'اعلان جدید آراسته'}
              </span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                aria-label="بستن اعلان"
                className="h-6 w-6 rounded-lg flex items-center justify-center text-[var(--mut)] hover:bg-[var(--surface)] cursor-pointer shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="text-xs font-extrabold text-[var(--ink)] leading-snug">
              {banner.title}
            </div>
            <p className="text-[11px] text-[var(--mut)] leading-relaxed line-clamp-3">
              {banner.body}
            </p>
          </div>
        </div>

        {banner.stampCardMeta && (
          <MiniStampCardPreview
            meta={banner.stampCardMeta}
            providerName={banner.senderProviderName}
            compact
          />
        )}

        {/* Quick 1-tap reaction bar + open full button */}
        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--line)]">
          <div className="flex items-center gap-1">
            {NOTIFICATION_REACTIONS.map((r) => {
              const selected = reactedEmoji === r.key;
              return (
                <button
                  key={r.key}
                  type="button"
                  disabled={reacting}
                  onClick={() => handleQuickReact(r.key)}
                  title={r.label}
                  className={`h-8 w-8 rounded-lg text-sm flex items-center justify-center transition-transform cursor-pointer ${
                    selected
                      ? 'bg-[var(--primary)]/20 ring-1 ring-[var(--primary)] scale-110'
                      : 'bg-[var(--surface)] hover:scale-110'
                  }`}
                >
                  {r.emoji}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={handleOpenInbox}
            className="h-8 rounded-lg bg-[var(--primary)] px-3 text-[11px] font-bold text-white hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
          >
            مشاهده کامل
          </button>
        </div>
      </div>
    </div>
  );
}
