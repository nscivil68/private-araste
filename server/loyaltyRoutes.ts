import crypto from 'node:crypto';
import { config } from './core/config.ts';
import type { Request, RequestHandler, Response, Router } from 'express';
import {
  addDaysYmd,
  formatJalaliShortDay,
  formatJalaliSlash,
  getTehranTodayYmd,
  toFaDigits,
} from '../src/shared/jalali.ts';
import {
  DEFAULT_BIRTHDAY_SETTINGS,
  DEFAULT_STAMP_CARD_CONFIG,
  calculateWaitlistPriority,
  formatStampRewardText,
  getNextJalaliBirthdayInfo,
  isValidJalaliMonthDay,
  matchesWaitlistWindow,
  suggestRepeatIntervalDays,
  ymdDaysDiff,
} from '../src/shared/loyalty.ts';
import type {
  AftercareCard,
  BirthdayAlertLog,
  Booking,
  CustomerStampCardItem,
  DigitalGiftCard,
  GiftCardOccasion,
  GiftCardTheme,
  LedgerEntry,
  LoyaltyTier,
  PaymentMethod,
  ProviderBirthdaySettings,
  ProviderCustomerOffer,
  ProviderLoyaltySummary,
  ProviderProfile,
  ProviderRebookDueItem,
  RebookReminderItem,
  SalonClient,
  StampCardConfig,
  StampCardRewardType,
  StampCardTheme,
  UpcomingBirthdayItem,
  User,
  UserRole,
  WaitlistEntry,
  WaitlistStatus,
  WaitlistTimeWindow,
} from '../src/shared/types.ts';
import { sanitizeText } from './security.ts';
import { store } from './store.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface AuthedRequest extends Request<any, any, any, any> {
  requestId: string;
  user?: User;
  sid?: string;
}

export interface LoyaltyRouteDeps {
  requireAuth: (allowedRoles?: UserRole[]) => RequestHandler;
  sendError: (
    res: Response,
    status: number,
    code: string,
    message: string,
    requestId: string,
    details?: unknown
  ) => void;
  normalizeIranMobile: (raw: unknown) => string;
  isValidIranMobile: (mobile: string) => boolean;
  dispatchSmsMessage: (
    to: string,
    message: string
  ) => Promise<{
    ok: boolean;
    status: 'sent' | 'sandbox_sent' | 'failed';
    channel: 'sms_gateway' | 'sandbox_log';
    errorMessage?: string;
  }>;
  isSmsGatewayConfigured: () => boolean;
  getLoyaltyTierInfo: (points: number) => {
    tier: LoyaltyTier;
    tierLabel: string;
    nextTierLabel: string | null;
    nextTierMin: number | null;
    progressPct: number;
  };
  getProviderForOwner: (user: User) => ProviderProfile | undefined;
  addAudit: (
    actorId: string,
    actorRole: string,
    action: string,
    targetType: string,
    targetId: string,
    meta: Record<string, unknown>,
    requestId: string
  ) => void;
  addAppLog: (level: 'info' | 'warn' | 'error', requestId: string, moduleName: string, message: string) => void;
  manualSmsCooldown: Map<string, number>;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ALLOWED_GIFT_OCCASIONS: readonly GiftCardOccasion[] = [
  'birthday',
  'anniversary',
  'thanks',
  'celebration',
  'custom',
];
const ALLOWED_GIFT_THEMES: readonly GiftCardTheme[] = [
  'obsidian_gold',
  'emerald_silk',
  'teal_atelier',
  'rose_velvet',
  'pearl_sage',
];
const ALLOWED_STAMP_THEMES: readonly StampCardTheme[] = ['teal', 'emerald', 'obsidian', 'amber', 'rose'];
const ALLOWED_REWARD_TYPES: readonly StampCardRewardType[] = ['percent', 'fixed', 'free_service'];
const ALLOWED_WAITLIST_WINDOWS: readonly WaitlistTimeWindow[] = ['any', 'morning', 'afternoon', 'evening'];
const MIN_GIFT_AMOUNT = 100_000;
const MAX_GIFT_AMOUNT = 50_000_000;

function randomSegment(len: number): string {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

function generateUniqueCode(prefix: string, exists: (code: string) => boolean): string {
  for (let i = 0; i < 12; i += 1) {
    const candidate = `${prefix}-${randomSegment(4)}-${randomSegment(4)}`;
    if (!exists(candidate)) return candidate;
  }
  return `${prefix}-${randomSegment(4)}-${randomSegment(6)}`;
}

function ensureLoyaltyArrays() {
  if (!Array.isArray(store.data.giftCards)) store.data.giftCards = [];
  if (!Array.isArray(store.data.aftercareCards)) store.data.aftercareCards = [];
  if (!Array.isArray(store.data.waitlistEntries)) store.data.waitlistEntries = [];
  if (!Array.isArray(store.data.birthdayAlertLogs)) store.data.birthdayAlertLogs = [];
  if (!Array.isArray(store.data.providerCustomerOffers)) store.data.providerCustomerOffers = [];
}

function getStampConfig(provider: ProviderProfile): StampCardConfig {
  const raw = provider.stampCard;
  return {
    ...DEFAULT_STAMP_CARD_CONFIG,
    ...(raw || {}),
    targetStamps: Math.max(3, Math.min(12, Math.round(raw?.targetStamps ?? DEFAULT_STAMP_CARD_CONFIG.targetStamps))),
    rewardValidDays: Math.max(
      7,
      Math.min(365, Math.round(raw?.rewardValidDays ?? DEFAULT_STAMP_CARD_CONFIG.rewardValidDays))
    ),
  };
}

function getBirthdaySettings(provider: ProviderProfile): ProviderBirthdaySettings {
  const raw = provider.birthdaySettings;
  return {
    ...DEFAULT_BIRTHDAY_SETTINGS,
    ...(raw || {}),
    remindDaysBefore: Math.max(
      1,
      Math.min(30, Math.round(raw?.remindDaysBefore ?? DEFAULT_BIRTHDAY_SETTINGS.remindDaysBefore))
    ),
    defaultDiscountPct: Math.max(
      0,
      Math.min(80, Math.round(raw?.defaultDiscountPct ?? DEFAULT_BIRTHDAY_SETTINGS.defaultDiscountPct))
    ),
    defaultGiftCashback: Math.max(
      0,
      Math.min(10_000_000, Math.round(raw?.defaultGiftCashback ?? DEFAULT_BIRTHDAY_SETTINGS.defaultGiftCashback))
    ),
    validDays: Math.max(3, Math.min(90, Math.round(raw?.validDays ?? DEFAULT_BIRTHDAY_SETTINGS.validDays))),
  };
}

function sanitizeChecklist(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = sanitizeText(item, 200);
    if (cleaned) out.push(cleaned);
    if (out.length >= 15) break;
  }
  return out;
}

function formatTomanServer(amount: number): string {
  return `${toFaDigits(Math.round(amount).toLocaleString('en-US'))} تومان`;
}

export function registerLoyaltyRoutes(router: Router, deps: LoyaltyRouteDeps) {
  const {
    requireAuth,
    sendError,
    normalizeIranMobile,
    isValidIranMobile,
    dispatchSmsMessage,
    isSmsGatewayConfigured,
    getLoyaltyTierInfo,
    getProviderForOwner,
    addAudit,
    addAppLog,
    manualSmsCooldown,
  } = deps;

  const giftCardValidateRate = new Map<string, number[]>();

  function checkGiftValidateRate(userId: string): boolean {
    const now = Date.now();
    const prev = (giftCardValidateRate.get(userId) || []).filter((ts) => now - ts < 60_000);
    if (prev.length >= 20) {
      giftCardValidateRate.set(userId, prev);
      return false;
    }
    prev.push(now);
    giftCardValidateRate.set(userId, prev);
    return true;
  }

  function findRegisteredUser(customerUserId?: string, mobile?: string): User | undefined {
    const norm = mobile ? normalizeIranMobile(mobile) : '';
    return store.data.users.find(
      (u) =>
        (customerUserId && u.id === customerUserId) ||
        (isValidIranMobile(norm) && normalizeIranMobile(u.mobile) === norm)
    );
  }

  function bookingBelongsToUser(booking: Booking, user: User): boolean {
    if (booking.customerId === user.id) return true;
    const userNorm = normalizeIranMobile(user.mobile);
    if (!isValidIranMobile(userNorm)) return false;
    return normalizeIranMobile(booking.customerMobile) === userNorm;
  }

  function getServiceRepeatInterval(providerId: string, serviceId?: string, serviceTitle?: string): number {
    const service = serviceId
      ? store.data.services.find((s) => s.id === serviceId && s.providerId === providerId)
      : undefined;
    if (service && typeof service.repeatIntervalDays === 'number' && Number.isFinite(service.repeatIntervalDays)) {
      return Math.max(0, Math.min(365, Math.round(service.repeatIntervalDays)));
    }
    return suggestRepeatIntervalDays(service?.title || serviceTitle || '', service?.serviceTypeId);
  }

  function syncUserBirthdayToSalonClients(user: User) {
    const userNorm = normalizeIranMobile(user.mobile);
    if (!isValidIranMobile(userNorm)) return;
    for (const client of store.data.salonClients) {
      if (normalizeIranMobile(client.mobile) === userNorm) {
        if (user.birthMonth && user.birthDay) {
          client.birthMonth = user.birthMonth;
          client.birthDay = user.birthDay;
          client.birthYear = user.birthYear;
        }
      }
    }
  }

  function parseOptionalBirthday(body: Record<string, unknown>):
    | { ok: true; provided: false }
    | { ok: true; provided: true; cleared: true }
    | { ok: true; provided: true; cleared: false; birthMonth: number; birthDay: number; birthYear?: number }
    | { ok: false; message: string } {
    const hasMonth = Object.prototype.hasOwnProperty.call(body, 'birthMonth');
    const hasDay = Object.prototype.hasOwnProperty.call(body, 'birthDay');
    const hasYear = Object.prototype.hasOwnProperty.call(body, 'birthYear');
    if (!hasMonth && !hasDay && !hasYear) return { ok: true, provided: false };

    if (
      (body.birthMonth === null || body.birthMonth === '' || body.birthMonth === undefined) &&
      (body.birthDay === null || body.birthDay === '' || body.birthDay === undefined)
    ) {
      return { ok: true, provided: true, cleared: true };
    }

    const birthMonth = Number(body.birthMonth);
    const birthDay = Number(body.birthDay);
    let birthYear: number | undefined;
    if (body.birthYear !== null && body.birthYear !== '' && body.birthYear !== undefined) {
      birthYear = Number(body.birthYear);
    }

    if (!isValidJalaliMonthDay(birthMonth, birthDay, birthYear)) {
      return { ok: false, message: 'تاریخ تولد شمسی واردشده معتبر نیست.' };
    }
    return { ok: true, provided: true, cleared: false, birthMonth, birthDay, birthYear };
  }

  interface BirthdayCandidate {
    clientKey: string;
    clientId?: string;
    customerUserId?: string;
    clientName: string;
    clientMobile: string;
    avatarUrl?: string;
    birthMonth: number;
    birthDay: number;
    birthYear?: number;
    visitsCount: number;
    totalSpent: number;
    loyaltyBalance: number;
  }

  function collectProviderBirthdayCandidates(provider: ProviderProfile): BirthdayCandidate[] {
    const map = new Map<string, BirthdayCandidate>();

    for (const client of store.data.salonClients.filter((c) => c.providerId === provider.id)) {
      const norm = normalizeIranMobile(client.mobile);
      const validMobile = isValidIranMobile(norm) ? norm : '';
      const linkedUser = validMobile ? findRegisteredUser(undefined, validMobile) : undefined;
      const bm = client.birthMonth ?? linkedUser?.birthMonth;
      const bd = client.birthDay ?? linkedUser?.birthDay;
      const by = client.birthYear ?? linkedUser?.birthYear;
      if (!bm || !bd || !isValidJalaliMonthDay(bm, bd)) continue;

      const key = validMobile || `cli:${client.id}`;
      map.set(key, {
        clientKey: key,
        clientId: client.id,
        customerUserId: linkedUser?.id,
        clientName: client.name,
        clientMobile: validMobile || client.mobile || '',
        avatarUrl: client.avatarUrl || linkedUser?.avatarUrl,
        birthMonth: bm,
        birthDay: bd,
        birthYear: by,
        visitsCount: client.visitsCount || 0,
        totalSpent: client.totalSpent || 0,
        loyaltyBalance: client.loyaltyBalance || 0,
      });
    }

    for (const bk of store.data.bookings.filter((b) => b.providerId === provider.id && b.status === 'completed')) {
      const user = findRegisteredUser(bk.customerId, bk.customerMobile);
      if (!user || !user.birthMonth || !user.birthDay) continue;
      const norm = normalizeIranMobile(user.mobile);
      const key = isValidIranMobile(norm) ? norm : `usr:${user.id}`;
      if (map.has(key)) {
        const existing = map.get(key)!;
        if (!existing.customerUserId) existing.customerUserId = user.id;
        continue;
      }
      const visits = store.data.bookings.filter(
        (b) => b.providerId === provider.id && b.status === 'completed' && bookingBelongsToUser(b, user)
      );
      map.set(key, {
        clientKey: key,
        customerUserId: user.id,
        clientName: `${user.firstName} ${user.lastName}`.trim() || bk.customerName,
        clientMobile: isValidIranMobile(norm) ? norm : '',
        avatarUrl: user.avatarUrl,
        birthMonth: user.birthMonth,
        birthDay: user.birthDay,
        birthYear: user.birthYear,
        visitsCount: visits.length,
        totalSpent: visits.reduce((s, v) => s + (v.priceSnapshot || 0), 0),
        loyaltyBalance: 0,
      });
    }

    return Array.from(map.values());
  }

  function createBirthdayOffer(
    provider: ProviderProfile,
    candidate: BirthdayCandidate,
    opts: {
      discountPct: number;
      giftCashback: number;
      validDays: number;
      serviceId?: string;
      message?: string;
      autoSent: boolean;
      targetJalaliYear: number;
      existingLog?: BirthdayAlertLog;
    }
  ): { offer?: ProviderCustomerOffer; log: BirthdayAlertLog; messageText: string } {
    ensureLoyaltyArrays();
    const nowIso = new Date().toISOString();
    const settings = getBirthdaySettings(provider);
    const service = opts.serviceId
      ? store.data.services.find((s) => s.id === opts.serviceId && s.providerId === provider.id)
      : undefined;

    const rawTemplate =
      (opts.message && opts.message.trim()) ||
      settings.messageTemplate ||
      DEFAULT_BIRTHDAY_SETTINGS.messageTemplate ||
      'تولدت مبارک {name} عزیز! هدیه تولد شما از طرف {salon} فعال شد.';
    const messageText = sanitizeText(
      rawTemplate.replaceAll('{name}', candidate.clientName).replaceAll('{salon}', provider.displayName),
      320
    );

    let offer: ProviderCustomerOffer | undefined;
    if (opts.discountPct > 0) {
      const code = generateUniqueCode('BDAY', (c) =>
        store.data.providerCustomerOffers.some((o) => o.code === c)
      );
      const expiresAt = new Date(Date.now() + opts.validDays * 86_400_000).toISOString();
      offer = {
        id: `off-${crypto.randomUUID().slice(0, 8)}`,
        providerId: provider.id,
        providerName: provider.displayName,
        providerAvatarUrl: provider.avatarUrl,
        targetScope: 'single',
        customerUserId: candidate.customerUserId,
        clientMobile: candidate.clientMobile,
        clientName: candidate.clientName,
        serviceId: service?.id,
        serviceTitle: service?.title || 'تمامی خدمات مرکز',
        discountPct: opts.discountPct,
        kind: 'birthday',
        code,
        message: messageText,
        expiresAt,
        status: 'active',
        createdAt: nowIso,
      };
      store.data.providerCustomerOffers.unshift(offer);
    }

    if (opts.giftCashback > 0) {
      let client: SalonClient | undefined = candidate.clientId
        ? store.data.salonClients.find((c) => c.id === candidate.clientId && c.providerId === provider.id)
        : undefined;
      if (!client && candidate.clientMobile) {
        const norm = normalizeIranMobile(candidate.clientMobile);
        client = store.data.salonClients.find(
          (c) => c.providerId === provider.id && normalizeIranMobile(c.mobile) === norm
        );
      }
      if (!client) {
        client = {
          id: `cli-${crypto.randomUUID().slice(0, 8)}`,
          providerId: provider.id,
          name: candidate.clientName,
          mobile: candidate.clientMobile || 'ثبت‌نشده',
          avatarUrl: candidate.avatarUrl,
          notes: '',
          visitsCount: candidate.visitsCount,
          totalSpent: candidate.totalSpent,
          debtAmount: 0,
          loyaltyBalance: 0,
          noShowCount: 0,
          birthMonth: candidate.birthMonth,
          birthDay: candidate.birthDay,
          birthYear: candidate.birthYear,
          lastVisitDate: getTehranTodayYmd(),
        };
        store.data.salonClients.unshift(client);
      }
      client.loyaltyBalance = (client.loyaltyBalance || 0) + opts.giftCashback;
    }

    let log = opts.existingLog;
    if (!log) {
      log = {
        id: `bday-${crypto.randomUUID().slice(0, 8)}`,
        providerId: provider.id,
        clientKey: candidate.clientKey,
        clientName: candidate.clientName,
        jalaliYear: opts.targetJalaliYear,
        notifiedSalonAt: nowIso,
      };
      store.data.birthdayAlertLogs.unshift(log);
    }
    log.giftSentAt = nowIso;
    log.giftOfferCode = offer?.code;
    log.giftDiscountPct = opts.discountPct > 0 ? opts.discountPct : undefined;
    log.giftCashback = opts.giftCashback > 0 ? opts.giftCashback : undefined;
    log.autoSent = opts.autoSent;

    const regUser = findRegisteredUser(candidate.customerUserId, candidate.clientMobile);
    if (regUser) {
      const parts: string[] = [];
      if (offer) parts.push(`${toFaDigits(offer.discountPct)}٪ تخفیف (کد ${offer.code})`);
      if (opts.giftCashback > 0) parts.push(`${formatTomanServer(opts.giftCashback)} اعتبار هدیه`);
      store.data.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: regUser.id,
        type: 'salon.message',
        channelIdentity: 'ok',
        title: `تولدت مبارک! هدیه ویژه از ${provider.displayName}`,
        body: `${messageText}${parts.length ? ` · ${parts.join(' و ')}` : ''}`,
        senderProviderId: provider.id,
        senderProviderName: provider.displayName,
        senderAvatarUrl: provider.avatarUrl,
        cardKind: 'birthday',
        offerCode: offer?.code,
        createdAt: nowIso,
      });
    }

    return { offer, log, messageText };
  }

  function processUpcomingBirthdayReminders(providerIdFilter?: string): {
    createdAlerts: number;
    autoGiftsSent: number;
  } {
    ensureLoyaltyArrays();
    const providers = providerIdFilter
      ? store.data.providers.filter((p) => p.id === providerIdFilter)
      : store.data.providers;
    const nowIso = new Date().toISOString();
    let createdAlerts = 0;
    let autoGiftsSent = 0;

    for (const provider of providers) {
      const settings = getBirthdaySettings(provider);
      const candidates = collectProviderBirthdayCandidates(provider);

      for (const candidate of candidates) {
        const info = getNextJalaliBirthdayInfo(candidate.birthMonth, candidate.birthDay);
        if (info.daysUntil > settings.remindDaysBefore) continue;

        let log = store.data.birthdayAlertLogs.find(
          (l) =>
            l.providerId === provider.id &&
            l.clientKey === candidate.clientKey &&
            l.jalaliYear === info.targetJalaliYear
        );

        if (!log) {
          log = {
            id: `bday-${crypto.randomUUID().slice(0, 8)}`,
            providerId: provider.id,
            clientKey: candidate.clientKey,
            clientName: candidate.clientName,
            jalaliYear: info.targetJalaliYear,
            notifiedSalonAt: nowIso,
          };
          store.data.birthdayAlertLogs.unshift(log);

          const whenText =
            info.daysUntil === 0
              ? 'امروز است'
              : info.daysUntil === 1
                ? 'فرداست'
                : `${toFaDigits(info.daysUntil)} روز دیگر است`;

          store.data.notifications.unshift({
            id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
            userId: provider.ownerUserId,
            type: 'system',
            channelIdentity: 'new',
            title:
              info.daysUntil === 0
                ? `امروز تولد ${candidate.clientName} است`
                : `یادآوری تولد: ${candidate.clientName} (${toFaDigits(info.daysUntil)} روز مانده)`,
            body: `تولد ${candidate.clientName} (${info.label}) ${whenText}. اگر مایل هستید برای ایشان تخفیف یا هدیه تولد بفرستید، وارد بخش «وفاداری، تولد و صف» شوید.`,
            createdAt: nowIso,
          });
          createdAlerts += 1;

          if (settings.autoSendGift && (settings.defaultDiscountPct > 0 || settings.defaultGiftCashback > 0)) {
            createBirthdayOffer(provider, candidate, {
              discountPct: settings.defaultDiscountPct,
              giftCashback: settings.defaultGiftCashback,
              validDays: settings.validDays,
              autoSent: true,
              targetJalaliYear: info.targetJalaliYear,
              existingLog: log,
            });
            autoGiftsSent += 1;
          }
        }
      }
    }

    if (createdAlerts > 0 || autoGiftsSent > 0) {
      store.save();
    }
    return { createdAlerts, autoGiftsSent };
  }

  function buildProviderBirthdayAlerts(provider: ProviderProfile, horizonDays = 30): UpcomingBirthdayItem[] {
    ensureLoyaltyArrays();
    const settings = getBirthdaySettings(provider);
    const candidates = collectProviderBirthdayCandidates(provider);
    const items: UpcomingBirthdayItem[] = [];

    for (const candidate of candidates) {
      const info = getNextJalaliBirthdayInfo(candidate.birthMonth, candidate.birthDay);
      if (info.daysUntil > horizonDays) continue;
      const log = store.data.birthdayAlertLogs.find(
        (l) =>
          l.providerId === provider.id &&
          l.clientKey === candidate.clientKey &&
          l.jalaliYear === info.targetJalaliYear
      );
      items.push({
        clientKey: candidate.clientKey,
        clientId: candidate.clientId,
        customerUserId: candidate.customerUserId,
        clientName: candidate.clientName,
        clientMobile: candidate.clientMobile,
        avatarUrl: candidate.avatarUrl,
        birthMonth: candidate.birthMonth,
        birthDay: candidate.birthDay,
        birthYear: candidate.birthYear,
        birthdayLabel: info.label,
        nextBirthdayYmd: info.nextBirthdayYmd,
        targetJalaliYear: info.targetJalaliYear,
        daysUntil: info.daysUntil,
        isWithinAlertWindow: info.daysUntil <= settings.remindDaysBefore,
        salonNotifiedAt: log?.notifiedSalonAt,
        giftSentAt: log?.giftSentAt,
        giftOfferCode: log?.giftOfferCode,
        giftDiscountPct: log?.giftDiscountPct,
        giftCashback: log?.giftCashback,
        autoSent: log?.autoSent,
        visitsCount: candidate.visitsCount,
        totalSpent: candidate.totalSpent,
        loyaltyBalance: candidate.loyaltyBalance,
      });
    }

    return items.sort((a, b) => {
      if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
      return b.visitsCount - a.visitsCount;
    });
  }

  function awardStampCardProgressIfEligible(
    booking: Booking,
    provider: ProviderProfile
  ): ProviderCustomerOffer | null {
    ensureLoyaltyArrays();
    if (booking.stampAwarded) return null;
    booking.stampAwarded = true;

    const cfg = getStampConfig(provider);
    if (!cfg.enabled) return null;

    const mobileNorm = normalizeIranMobile(booking.customerMobile);
    const hasValidMobile = isValidIranMobile(mobileNorm);
    const completedCount = store.data.bookings.filter(
      (b) =>
        b.providerId === provider.id &&
        b.status === 'completed' &&
        (b.customerId === booking.customerId ||
          (hasValidMobile && normalizeIranMobile(b.customerMobile) === mobileNorm))
    ).length;

    const regUser = findRegisteredUser(booking.customerId, booking.customerMobile);
    const rewardText = formatStampRewardText(cfg);
    const nowIso = new Date().toISOString();
    const currentProgress = completedCount % cfg.targetStamps;
    const isCompleted = completedCount > 0 && currentProgress === 0;

    // Notify customer with full visual stamp card on EVERY earned stamp
    if (!isCompleted) {
      if (regUser) {
        const remaining = cfg.targetStamps - currentProgress;
        store.data.notifications.unshift({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: regUser.id,
          type: 'loyalty.stamp_card',
          channelIdentity: 'ok',
          title: `+۱ مهر روی کارت وفاداری شما در ${provider.displayName}`,
          body: `ممنون از مراجعه شما! اکنون ${toFaDigits(currentProgress)} از ${toFaDigits(cfg.targetStamps)} مهر را دریافت کرده‌اید. فقط ${toFaDigits(remaining)} مراجعه دیگر تا جایزه «${rewardText}»!`,
          senderProviderId: provider.id,
          senderProviderName: provider.displayName,
          senderAvatarUrl: provider.avatarUrl,
          cardKind: 'stamp_card',
          stampCardMeta: {
            title: cfg.title,
            currentStamps: currentProgress,
            targetStamps: cfg.targetStamps,
            rewardLabel: rewardText,
            theme: cfg.theme,
          },
          createdAt: nowIso,
        });
      }
      return null;
    }

    const rewardService = cfg.rewardServiceId
      ? store.data.services.find((s) => s.id === cfg.rewardServiceId && s.providerId === provider.id)
      : undefined;

    let discountPct = 0;
    let discountAmountFixed: number | undefined;
    if (cfg.rewardType === 'free_service') {
      discountPct = 100;
    } else if (cfg.rewardType === 'fixed') {
      discountAmountFixed = Math.max(10_000, Math.round(cfg.rewardValue));
    } else {
      discountPct = Math.max(1, Math.min(100, Math.round(cfg.rewardValue)));
    }

    const code = generateUniqueCode('STMP', (c) =>
      store.data.providerCustomerOffers.some((o) => o.code === c)
    );

    const offer: ProviderCustomerOffer = {
      id: `off-${crypto.randomUUID().slice(0, 8)}`,
      providerId: provider.id,
      providerName: provider.displayName,
      providerAvatarUrl: provider.avatarUrl,
      targetScope: 'single',
      customerUserId: regUser?.id || (booking.customerId.startsWith('u-') ? booking.customerId : undefined),
      clientMobile: hasValidMobile ? mobileNorm : regUser?.mobile || '',
      clientName: booking.customerName,
      serviceId: rewardService?.id,
      serviceTitle: rewardService?.title || 'تمامی خدمات مرکز',
      discountPct,
      discountAmountFixed,
      kind: 'stamp_reward',
      code,
      message: `جایزه تکمیل ${toFaDigits(cfg.targetStamps)} مهر در «${cfg.title}»: ${rewardText}`,
      expiresAt: new Date(Date.now() + cfg.rewardValidDays * 86_400_000).toISOString(),
      status: 'active',
      createdAt: nowIso,
    };

    store.data.providerCustomerOffers.unshift(offer);

    if (regUser) {
      store.data.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: regUser.id,
        type: 'loyalty.stamp_card',
        channelIdentity: 'ok',
        title: `🎉 کارت مهر شما در ${provider.displayName} تکمیل شد!`,
        body: `با ثبت ${toFaDigits(completedCount)}مین مراجعه، جایزه «${rewardText}» (کد ${code}) در حساب شما فعال شد. برای استفاده در رزرو بعدی همین کد را وارد کنید.`,
        senderProviderId: provider.id,
        senderProviderName: provider.displayName,
        senderAvatarUrl: provider.avatarUrl,
        cardKind: 'stamp_card',
        offerCode: code,
        stampCardMeta: {
          title: cfg.title,
          currentStamps: cfg.targetStamps,
          targetStamps: cfg.targetStamps,
          rewardLabel: rewardText,
          theme: cfg.theme,
          rewardCode: code,
        },
        createdAt: nowIso,
      });
    }

    store.data.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: provider.ownerUserId,
      type: 'system',
      channelIdentity: 'info',
      title: `تکمیل کارت مهر وفاداری ${booking.customerName}`,
      body: `${booking.customerName} کارت ${toFaDigits(cfg.targetStamps)} مهری را کامل کرد و کد جایزه ${code} برای ایشان صادر شد.`,
      createdAt: nowIso,
    });

    return offer;
  }

  function notifyWaitlistOnCancellation(booking: Booking, provider?: ProviderProfile): number {
    ensureLoyaltyArrays();
    if (!provider) return 0;
    const today = getTehranTodayYmd();
    if (booking.date < today) return 0;

    const candidates = store.data.waitlistEntries
      .filter(
        (w) =>
          w.status === 'waiting' &&
          w.providerId === booking.providerId &&
          w.preferredDate === booking.date &&
          (!w.staffId || w.staffId === booking.staffId) &&
          w.customerUserId !== booking.customerId &&
          matchesWaitlistWindow(w.timeWindow, booking.startTime)
      )
      .sort((a, b) => {
        if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
        return a.createdAt.localeCompare(b.createdAt);
      })
      .slice(0, 2);

    if (candidates.length === 0) return 0;
    const nowIso = new Date().toISOString();

    for (const entry of candidates) {
      entry.status = 'notified';
      entry.notifiedAt = nowIso;
      entry.notifiedSlot = booking.startTime;
      store.data.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: entry.customerUserId,
        type: 'salon.message',
        channelIdentity: 'ok',
        title: `یک نوبت در ${provider.displayName} خالی شد!`,
        body: `با اولویت سطح ${entry.loyaltyTierLabel}، زمان ساعت ${toFaDigits(booking.startTime)} در تاریخ ${formatJalaliShortDay(booking.date)} آزاد شده است. پیش از پر شدن مجدد رزرو کنید.`,
        senderProviderId: provider.id,
        senderProviderName: provider.displayName,
        senderAvatarUrl: provider.avatarUrl,
        cardKind: 'message',
        createdAt: nowIso,
      });
    }

    store.data.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: provider.ownerUserId,
      type: 'system',
      channelIdentity: 'info',
      title: `اطلاع‌رسانی خودکار به لیست انتظار (${toFaDigits(candidates.length)} نفر)`,
      body: `پس از خالی شدن نوبت ${formatJalaliShortDay(booking.date)} ساعت ${toFaDigits(booking.startTime)}، به ${candidates.map((c) => c.customerName).join(' و ')} (بالاترین اولویت وفاداری) اطلاع داده شد.`,
      createdAt: nowIso,
    });

    return candidates.length;
  }

  function validateGiftCardForAmount(
    rawCode: string,
    providerId: string,
    maxAmount: number
  ):
    | { ok: true; card: DigitalGiftCard; applicableAmount: number }
    | { ok: false; code: string; message: string } {
    ensureLoyaltyArrays();
    const code = sanitizeText(rawCode, 32).toUpperCase();
    if (!code) {
      return { ok: false, code: 'GIFT_CODE_REQUIRED', message: 'کد کارت هدیه را وارد کنید.' };
    }
    const card = store.data.giftCards.find((g) => g.code.toUpperCase() === code);
    if (!card || card.status === 'cancelled' || card.status === 'redeemed' || card.remainingAmount <= 0) {
      return { ok: false, code: 'INVALID_GIFT_CARD', message: 'کد کارت هدیه نامعتبر است یا موجودی آن به پایان رسیده.' };
    }
    if (new Date(card.expiresAt).getTime() <= Date.now()) {
      return { ok: false, code: 'EXPIRED_GIFT_CARD', message: 'مهلت اعتبار این کارت هدیه به پایان رسیده است.' };
    }
    if (card.providerId && providerId && card.providerId !== providerId) {
      return {
        ok: false,
        code: 'GIFT_CARD_WRONG_PROVIDER',
        message: `این کارت هدیه فقط در «${card.providerName}» قابل استفاده است.`,
      };
    }
    const applicableAmount = Math.min(Math.max(0, Math.round(maxAmount)), card.remainingAmount);
    return { ok: true, card, applicableAmount };
  }

  function refundGiftCardForBooking(booking: Booking): boolean {
    ensureLoyaltyArrays();
    if (!booking.giftCardCode || !booking.giftCardDiscount || booking.giftCardDiscount <= 0 || booking.giftCardRefunded) {
      return false;
    }
    booking.giftCardRefunded = true;
    const card = store.data.giftCards.find((g) => g.code.toUpperCase() === booking.giftCardCode!.toUpperCase());
    if (!card || card.status === 'cancelled') return true;
    const refundAmt = Math.min(booking.giftCardDiscount, Math.max(0, card.initialAmount - card.remainingAmount));
    if (refundAmt > 0) {
      card.remainingAmount += refundAmt;
      card.status = card.remainingAmount >= card.initialAmount ? 'active' : 'partially_used';
      card.redemptions.unshift({
        id: `gcr-${crypto.randomUUID().slice(0, 8)}`,
        amount: -refundAmt,
        bookingId: booking.id,
        providerId: booking.providerId,
        providerName: booking.providerName,
        redeemedAt: new Date().toISOString(),
        note: 'بازگشت اعتبار کارت هدیه به دلیل لغو نوبت',
      });
    }
    return true;
  }

  function buildCustomerRebookReminders(user: User): RebookReminderItem[] {
    const today = getTehranTodayYmd();
    const myBookings = store.data.bookings.filter((b) => bookingBelongsToUser(b, user));

    const upcomingKeys = new Set<string>();
    for (const bk of myBookings) {
      if ((bk.status === 'pending' || bk.status === 'confirmed') && bk.date >= today) {
        upcomingKeys.add(`${bk.providerId}::${bk.serviceId}`);
      }
    }

    const latestByKey = new Map<string, Booking>();
    for (const bk of myBookings) {
      if (bk.status !== 'completed') continue;
      const key = `${bk.providerId}::${bk.serviceId}`;
      const prev = latestByKey.get(key);
      if (!prev || bk.date > prev.date || (bk.date === prev.date && bk.createdAt > prev.createdAt)) {
        latestByKey.set(key, bk);
      }
    }

    const items: RebookReminderItem[] = [];
    for (const [key, bk] of latestByKey.entries()) {
      if (upcomingKeys.has(key)) continue;
      const provider = store.data.providers.find((p) => p.id === bk.providerId);
      if (!provider) continue;
      const intervalDays = getServiceRepeatInterval(bk.providerId, bk.serviceId, bk.serviceTitle);
      if (intervalDays <= 0) continue;
      const dueDate = addDaysYmd(bk.date, intervalDays);
      const daysUntilDue = ymdDaysDiff(today, dueDate);
      if (daysUntilDue > 14) continue;
      const status: RebookReminderItem['status'] =
        daysUntilDue <= 0 ? 'overdue' : daysUntilDue <= 7 ? 'due_soon' : 'upcoming';
      items.push({
        lastBookingId: bk.id,
        providerId: bk.providerId,
        providerName: provider.displayName,
        providerSlug: provider.slug,
        providerAvatarUrl: provider.avatarUrl,
        serviceId: bk.serviceId,
        serviceTitle: bk.serviceTitle,
        staffId: bk.staffId,
        staffName: bk.staffName,
        lastVisitDate: bk.date,
        intervalDays,
        dueDate,
        daysUntilDue,
        status,
        priceSnapshot: bk.priceSnapshot,
      });
    }

    return items.sort((a, b) => a.daysUntilDue - b.daysUntilDue).slice(0, 8);
  }

  function buildCustomerStampCards(user: User): CustomerStampCardItem[] {
    ensureLoyaltyArrays();
    const userNorm = normalizeIranMobile(user.mobile);
    const visitsByProvider = new Map<string, number>();
    for (const bk of store.data.bookings) {
      if (bk.status === 'completed' && bookingBelongsToUser(bk, user)) {
        visitsByProvider.set(bk.providerId, (visitsByProvider.get(bk.providerId) || 0) + 1);
      }
    }

    const nowMs = Date.now();
    const activeStampOffers = store.data.providerCustomerOffers.filter(
      (o) =>
        o.kind === 'stamp_reward' &&
        o.status === 'active' &&
        new Date(o.expiresAt).getTime() > nowMs &&
        (o.customerUserId === user.id ||
          (isValidIranMobile(userNorm) && normalizeIranMobile(o.clientMobile) === userNorm))
    );

    const providerIds = new Set<string>([
      ...visitsByProvider.keys(),
      ...activeStampOffers.map((o) => o.providerId),
    ]);

    const items: CustomerStampCardItem[] = [];
    for (const providerId of providerIds) {
      const provider = store.data.providers.find((p) => p.id === providerId);
      if (!provider) continue;
      const cfg = getStampConfig(provider);
      const rewardOffer = activeStampOffers.find((o) => o.providerId === providerId);
      if (!cfg.enabled && !rewardOffer) continue;
      const completedVisits = visitsByProvider.get(providerId) || 0;
      const currentStamps = completedVisits % cfg.targetStamps;
      const completedCardsCount = Math.floor(completedVisits / cfg.targetStamps);
      const remainingStamps = cfg.targetStamps - currentStamps;
      items.push({
        providerId: provider.id,
        providerName: provider.displayName,
        providerSlug: provider.slug,
        providerAvatarUrl: provider.avatarUrl,
        completedVisits,
        currentStamps,
        targetStamps: cfg.targetStamps,
        remainingStamps,
        completedCardsCount,
        config: cfg,
        activeRewardCode: rewardOffer?.code,
        activeRewardLabel: rewardOffer ? formatStampRewardText(cfg) : undefined,
      });
    }

    return items.sort((a, b) => {
      const aHas = a.activeRewardCode ? 1 : 0;
      const bHas = b.activeRewardCode ? 1 : 0;
      if (aHas !== bHas) return bHas - aHas;
      if (a.remainingStamps !== b.remainingStamps) return a.remainingStamps - b.remainingStamps;
      return b.completedVisits - a.completedVisits;
    });
  }

  function buildProviderRebookDue(provider: ProviderProfile): ProviderRebookDueItem[] {
    const today = getTehranTodayYmd();
    const providerBookings = store.data.bookings.filter((b) => b.providerId === provider.id);

    const customerKeyForBooking = (b: Booking) => {
      const norm = normalizeIranMobile(b.customerMobile);
      if (isValidIranMobile(norm)) return norm;
      const reg = findRegisteredUser(b.customerId);
      if (reg && isValidIranMobile(normalizeIranMobile(reg.mobile))) return normalizeIranMobile(reg.mobile);
      return b.customerId || `name:${b.customerName}`;
    };

    const upcomingKeys = new Set<string>();
    for (const bk of providerBookings) {
      if ((bk.status === 'pending' || bk.status === 'confirmed') && bk.date >= today) {
        upcomingKeys.add(`${customerKeyForBooking(bk)}::${bk.serviceId}`);
      }
    }

    const latestByKey = new Map<string, Booking>();
    for (const bk of providerBookings) {
      if (bk.status !== 'completed') continue;
      const key = `${customerKeyForBooking(bk)}::${bk.serviceId}`;
      const prev = latestByKey.get(key);
      if (!prev || bk.date > prev.date) latestByKey.set(key, bk);
    }

    const items = new Map<string, ProviderRebookDueItem>();
    for (const [key, bk] of latestByKey.entries()) {
      if (upcomingKeys.has(key)) continue;
      const intervalDays = getServiceRepeatInterval(provider.id, bk.serviceId, bk.serviceTitle);
      if (intervalDays <= 0) continue;
      const dueDate = addDaysYmd(bk.date, intervalDays);
      const daysUntilDue = ymdDaysDiff(today, dueDate);
      if (daysUntilDue > 7) continue;
      const reg = findRegisteredUser(bk.customerId, bk.customerMobile);
      const mobile = isValidIranMobile(normalizeIranMobile(bk.customerMobile))
        ? normalizeIranMobile(bk.customerMobile)
        : reg?.mobile || '';
      const client = mobile
        ? store.data.salonClients.find(
            (c) => c.providerId === provider.id && normalizeIranMobile(c.mobile) === mobile
          )
        : undefined;
      items.set(key, {
        key,
        clientId: client?.id,
        customerUserId: reg?.id,
        clientName: bk.customerName,
        clientMobile: mobile,
        serviceId: bk.serviceId,
        serviceTitle: bk.serviceTitle,
        staffName: bk.staffName,
        lastVisitDate: bk.date,
        dueDate,
        intervalDays,
        daysUntilDue,
        status: daysUntilDue <= 0 ? 'overdue' : 'due_soon',
        loyaltyBalance: client?.loyaltyBalance || 0,
      });
    }

    for (const client of store.data.salonClients.filter((c) => c.providerId === provider.id)) {
      if (!client.nextRecallDate) continue;
      const daysUntilDue = ymdDaysDiff(today, client.nextRecallDate);
      if (daysUntilDue > 7) continue;
      const norm = normalizeIranMobile(client.mobile);
      const hasBookingMatch = Array.from(items.values()).some(
        (it) =>
          (isValidIranMobile(norm) && it.clientMobile === norm) ||
          (it.clientId && it.clientId === client.id)
      );
      if (hasBookingMatch) continue;
      const key = `cli:${client.id}`;
      const reg = isValidIranMobile(norm) ? findRegisteredUser(undefined, norm) : undefined;
      items.set(key, {
        key,
        clientId: client.id,
        customerUserId: reg?.id,
        clientName: client.name,
        clientMobile: isValidIranMobile(norm) ? norm : '',
        serviceTitle: client.recallServiceTitle || 'ترمیم و یادآور دوره‌ای',
        lastVisitDate: client.lastVisitDate,
        dueDate: client.nextRecallDate,
        intervalDays: Math.max(1, ymdDaysDiff(client.lastVisitDate || today, client.nextRecallDate)),
        daysUntilDue,
        status: daysUntilDue <= 0 ? 'overdue' : 'due_soon',
        loyaltyBalance: client.loyaltyBalance || 0,
      });
    }

    return Array.from(items.values()).sort((a, b) => a.daysUntilDue - b.daysUntilDue).slice(0, 40);
  }

  function buildProviderLoyaltySummary(provider: ProviderProfile): ProviderLoyaltySummary {
    ensureLoyaltyArrays();
    const today = getTehranTodayYmd();
    const nowMs = Date.now();
    const birthdays = buildProviderBirthdayAlerts(provider, 30);
    const upcomingBirthdayCount = birthdays.filter((b) => b.isWithinAlertWindow && !b.giftSentAt).length;
    const waitlistCount = store.data.waitlistEntries.filter(
      (w) =>
        w.providerId === provider.id &&
        (w.status === 'waiting' || w.status === 'notified') &&
        w.preferredDate >= today
    ).length;
    const dueRebookCount = buildProviderRebookDue(provider).length;
    const activeGiftCardsCount = store.data.giftCards.filter(
      (g) =>
        (g.providerId === provider.id || g.issuedByProviderId === provider.id) &&
        (g.status === 'active' || g.status === 'partially_used') &&
        g.remainingAmount > 0 &&
        new Date(g.expiresAt).getTime() > nowMs
    ).length;
    const aftercareCount = store.data.aftercareCards.filter((a) => a.providerId === provider.id).length;

    return {
      upcomingBirthdayCount,
      waitlistCount,
      dueRebookCount,
      stampCardEnabled: Boolean(provider.stampCard?.enabled),
      activeGiftCardsCount,
      aftercareCount,
    };
  }

  // ==================== CUSTOMER GIFT CARDS ====================
  router.get('/gift-cards/mine', requireAuth(), (req, res) => {
    ensureLoyaltyArrays();
    const areq = req as AuthedRequest;
    const user = areq.user!;
    const userNorm = normalizeIranMobile(user.mobile);

    const received = store.data.giftCards
      .filter((g) => isValidIranMobile(userNorm) && normalizeIranMobile(g.recipientMobile) === userNorm)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const sent = store.data.giftCards
      .filter((g) => g.senderUserId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ received, sent });
  });

  router.post('/gift-cards', requireAuth(), (req, res) => {
    ensureLoyaltyArrays();
    const areq = req as AuthedRequest;
    const user = areq.user!;
    // Self-service gift cards are money: they must be PAID. Until a gateway flow is wired, refuse in production.
    if (config.isProd && config.payment.provider !== 'sandbox') {
      return sendError(res, 503, 'PAYMENT_REQUIRED', 'خرید آنلاین کارت هدیه پس از اتصال درگاه پرداخت فعال می‌شود.', areq.requestId);
    }

    const recipientName = sanitizeText(req.body?.recipientName || '', 80);
    const recipientMobile = normalizeIranMobile(req.body?.recipientMobile || '');
    const amount = Math.round(Number(req.body?.amount) || 0);
    const occasion: GiftCardOccasion = ALLOWED_GIFT_OCCASIONS.includes(req.body?.occasion)
      ? req.body.occasion
      : 'birthday';
    const theme: GiftCardTheme = ALLOWED_GIFT_THEMES.includes(req.body?.theme)
      ? req.body.theme
      : 'obsidian_gold';
    const message = sanitizeText(req.body?.message || '', 260);
    const requestedProviderId =
      typeof req.body?.providerId === 'string' && req.body.providerId.trim() ? req.body.providerId.trim() : undefined;

    if (!recipientName || recipientName.length < 2) {
      return sendError(res, 400, 'RECIPIENT_REQUIRED', 'نام گیرنده کارت هدیه را وارد کنید.', areq.requestId);
    }
    if (!isValidIranMobile(recipientMobile)) {
      return sendError(res, 400, 'INVALID_MOBILE', 'شماره موبایل گیرنده معتبر نیست (با ۰۹ شروع شود).', areq.requestId);
    }
    if (!Number.isFinite(amount) || amount < MIN_GIFT_AMOUNT || amount > MAX_GIFT_AMOUNT) {
      return sendError(
        res,
        400,
        'INVALID_AMOUNT',
        `مبلغ کارت هدیه باید بین ${formatTomanServer(MIN_GIFT_AMOUNT)} تا ${formatTomanServer(MAX_GIFT_AMOUNT)} باشد.`,
        areq.requestId
      );
    }

    let provider: ProviderProfile | undefined;
    if (requestedProviderId) {
      provider = store.data.providers.find((p) => p.id === requestedProviderId);
      if (!provider) {
        return sendError(res, 404, 'PROVIDER_NOT_FOUND', 'مرکز انتخاب‌شده یافت نشد.', areq.requestId);
      }
    }

    const code = generateUniqueCode('GIFT', (c) => store.data.giftCards.some((g) => g.code === c));
    const nowIso = new Date().toISOString();
    const senderName = `${user.firstName} ${user.lastName}`.trim() || 'کاربر آراسته';

    const card: DigitalGiftCard = {
      id: `gc-${crypto.randomUUID().slice(0, 8)}`,
      code,
      senderUserId: user.id,
      senderName,
      providerId: provider?.id,
      providerName: provider ? provider.displayName : 'تمامی مراکز آراسته',
      recipientName,
      recipientMobile,
      occasion,
      message: message || 'تقدیم با عشق و آرزوی لحظات زیبا.',
      theme,
      initialAmount: amount,
      remainingAmount: amount,
      status: 'active',
      expiresAt: new Date(Date.now() + 180 * 86_400_000).toISOString(),
      paymentMode: 'sandbox_demo',
      redemptions: [],
      createdAt: nowIso,
    };

    store.data.giftCards.unshift(card);

    const recipientUser = findRegisteredUser(undefined, recipientMobile);
    if (recipientUser && recipientUser.id !== user.id) {
      store.data.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: recipientUser.id,
        type: 'system',
        channelIdentity: 'ok',
        title: `یک کارت هدیه ${formatTomanServer(amount)} دریافت کردید!`,
        body: `از طرف ${senderName} (قابل استفاده در ${card.providerName}). کد کارت هدیه: ${code}`,
        createdAt: nowIso,
      });
    }

    addAppLog('info', areq.requestId, 'loyalty', `صدور کارت هدیه ${card.id} (${amount} تومان)`);
    store.save();
    res.status(201).json({ giftCard: card });
  });

  router.post('/gift-cards/validate', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const user = areq.user!;
    if (!checkGiftValidateRate(user.id)) {
      return sendError(
        res,
        429,
        'RATE_LIMITED',
        'تعداد بررسی کد کارت هدیه بیش از حد مجاز است. لطفاً یک دقیقه دیگر تلاش کنید.',
        areq.requestId
      );
    }

    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const providerId = typeof req.body?.providerId === 'string' ? req.body.providerId.trim() : '';
    const amount = Math.max(0, Number(req.body?.amount) || 0);

    const result = validateGiftCardForAmount(code, providerId, amount > 0 ? amount : MAX_GIFT_AMOUNT);
    if (!result.ok) {
      return sendError(res, 400, result.code, result.message, areq.requestId);
    }

    // Minimal response — never expose sender/recipient PII or private message on code lookup
    res.json({
      valid: true,
      code: result.card.code,
      remainingAmount: result.card.remainingAmount,
      initialAmount: result.card.initialAmount,
      applicableAmount: amount > 0 ? result.applicableAmount : result.card.remainingAmount,
      providerId: result.card.providerId,
      providerName: result.card.providerName,
      expiresAt: result.card.expiresAt,
      theme: result.card.theme,
      occasion: result.card.occasion,
    });
  });

  // ==================== CUSTOMER AFTERCARE ====================
  router.get('/loyalty/aftercare', requireAuth(), (req, res) => {
    ensureLoyaltyArrays();
    const areq = req as AuthedRequest;
    const user = areq.user!;
    const userNorm = normalizeIranMobile(user.mobile);

    const items = store.data.aftercareCards
      .filter(
        (c) =>
          c.customerUserId === user.id ||
          (isValidIranMobile(userNorm) && normalizeIranMobile(c.customerMobile) === userNorm)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ items });
  });

  router.patch('/loyalty/aftercare/:id/check', requireAuth(), (req, res) => {
    ensureLoyaltyArrays();
    const areq = req as AuthedRequest;
    const user = areq.user!;
    const userNorm = normalizeIranMobile(user.mobile);

    const card = store.data.aftercareCards.find((c) => c.id === req.params.id);
    if (!card) {
      return sendError(res, 404, 'NOT_FOUND', 'کارت مراقبت یافت نشد.', areq.requestId);
    }
    const owns =
      card.customerUserId === user.id ||
      (isValidIranMobile(userNorm) && normalizeIranMobile(card.customerMobile) === userNorm);
    if (!owns) {
      return sendError(res, 403, 'FORBIDDEN', 'شما به این کارت مراقبت دسترسی ندارید.', areq.requestId);
    }

    if (!Array.isArray(req.body?.checkedDoIndices)) {
      return sendError(res, 400, 'INVALID_PAYLOAD', 'لیست موارد انجام‌شده معتبر نیست.', areq.requestId);
    }

    const cleaned = Array.from(
      new Set(
        req.body.checkedDoIndices
          .map((n: unknown) => Number(n))
          .filter((n: number) => Number.isInteger(n) && n >= 0 && n < card.dos.length)
      )
    ).sort((a, b) => (a as number) - (b as number)) as number[];

    card.checkedDoIndices = cleaned;
    card.updatedAt = new Date().toISOString();
    store.save();
    res.json({ card });
  });

  // ==================== CUSTOMER SMART WAITLIST ====================
  function computeQueuePosition(entry: WaitlistEntry): number | undefined {
    if (entry.status !== 'waiting' && entry.status !== 'notified') return undefined;
    const peers = store.data.waitlistEntries
      .filter(
        (w) =>
          (w.status === 'waiting' || w.status === 'notified') &&
          w.providerId === entry.providerId &&
          w.preferredDate === entry.preferredDate &&
          (!entry.staffId || !w.staffId || w.staffId === entry.staffId)
      )
      .sort((a, b) => {
        if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
        return a.createdAt.localeCompare(b.createdAt);
      });
    const idx = peers.findIndex((p) => p.id === entry.id);
    return idx >= 0 ? idx + 1 : undefined;
  }

  router.get('/waitlist/mine', requireAuth(), (req, res) => {
    ensureLoyaltyArrays();
    const areq = req as AuthedRequest;
    const user = areq.user!;
    const today = getTehranTodayYmd();

    const items = store.data.waitlistEntries
      .filter((w) => w.customerUserId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((w) => ({
        ...w,
        status: (w.status === 'waiting' && w.preferredDate < today ? 'expired' : w.status) as WaitlistStatus,
        queuePosition: computeQueuePosition(w),
      }));

    res.json({ items });
  });

  router.post('/waitlist', requireAuth(), (req, res) => {
    ensureLoyaltyArrays();
    const areq = req as AuthedRequest;
    const user = areq.user!;

    const providerId = typeof req.body?.providerId === 'string' ? req.body.providerId.trim() : '';
    const serviceId = typeof req.body?.serviceId === 'string' ? req.body.serviceId.trim() : '';
    const requestedStaffId =
      typeof req.body?.staffId === 'string' && req.body.staffId.trim() && req.body.staffId !== 'auto'
        ? req.body.staffId.trim()
        : undefined;
    const preferredDate = typeof req.body?.preferredDate === 'string' ? req.body.preferredDate.trim() : '';
    const timeWindow: WaitlistTimeWindow = ALLOWED_WAITLIST_WINDOWS.includes(req.body?.timeWindow)
      ? req.body.timeWindow
      : 'any';
    const note = sanitizeText(req.body?.note || '', 200);

    const provider = store.data.providers.find((p) => p.id === providerId);
    if (!provider) return sendError(res, 404, 'PROVIDER_NOT_FOUND', 'مرکز انتخاب‌شده یافت نشد.', areq.requestId);
    const service = store.data.services.find((s) => s.id === serviceId && s.providerId === provider.id);
    if (!service) return sendError(res, 404, 'SERVICE_NOT_FOUND', 'خدمت انتخاب‌شده معتبر نیست.', areq.requestId);

    const staff = requestedStaffId
      ? store.data.staff.find((st) => st.id === requestedStaffId && st.providerId === provider.id)
      : undefined;
    if (requestedStaffId && !staff) {
      return sendError(res, 404, 'STAFF_NOT_FOUND', 'متخصص انتخاب‌شده یافت نشد.', areq.requestId);
    }

    const today = getTehranTodayYmd();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate) || preferredDate < today) {
      return sendError(res, 400, 'INVALID_DATE', 'تاریخ انتخابی برای لیست انتظار معتبر نیست.', areq.requestId);
    }
    if (ymdDaysDiff(today, preferredDate) > 60) {
      return sendError(res, 400, 'DATE_TOO_FAR', 'لیست انتظار فقط تا ۶۰ روز آینده قابل ثبت است.', areq.requestId);
    }

    const duplicate = store.data.waitlistEntries.find(
      (w) =>
        w.customerUserId === user.id &&
        w.providerId === provider.id &&
        w.serviceId === service.id &&
        w.preferredDate === preferredDate &&
        (w.staffId || '') === (staff?.id || '') &&
        (w.status === 'waiting' || w.status === 'notified')
    );
    if (duplicate) {
      return res.json({
        entry: duplicate,
        queuePosition: computeQueuePosition(duplicate),
        alreadyJoined: true,
      });
    }

    // Strictly server-computed priority (never trust client-supplied tier/score)
    const points = user.pointsBalance ?? 0;
    const tierInfo = getLoyaltyTierInfo(points);
    const completedVisitsAtProvider = store.data.bookings.filter(
      (b) => b.providerId === provider.id && b.status === 'completed' && bookingBelongsToUser(b, user)
    ).length;
    const priorityScore = calculateWaitlistPriority(tierInfo.tier, points, completedVisitsAtProvider);

    const entry: WaitlistEntry = {
      id: `wl-${crypto.randomUUID().slice(0, 8)}`,
      providerId: provider.id,
      providerName: provider.displayName,
      providerSlug: provider.slug,
      providerAvatarUrl: provider.avatarUrl,
      serviceId: service.id,
      serviceTitle: service.title,
      staffId: staff?.id,
      staffName: staff?.name,
      customerUserId: user.id,
      customerName: `${user.firstName} ${user.lastName}`.trim() || 'کاربر آراسته',
      customerMobile: user.mobile,
      preferredDate,
      timeWindow,
      note: note || undefined,
      loyaltyTier: tierInfo.tier,
      loyaltyTierLabel: tierInfo.tierLabel,
      loyaltyPoints: points,
      completedVisitsAtProvider,
      priorityScore,
      status: 'waiting',
      createdAt: new Date().toISOString(),
    };

    store.data.waitlistEntries.unshift(entry);
    store.data.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: provider.ownerUserId,
      type: 'system',
      channelIdentity: 'info',
      title: 'عضو جدید در لیست انتظار هوشمند',
      body: `${entry.customerName} (سطح ${tierInfo.tierLabel} · امتیاز صف ${toFaDigits(priorityScore)}) برای «${service.title}» در ${formatJalaliShortDay(preferredDate)} منتظر نوبت خالی است.`,
      createdAt: entry.createdAt,
    });

    store.save();
    res.status(201).json({ entry, queuePosition: computeQueuePosition(entry), alreadyJoined: false });
  });

  router.delete('/waitlist/:id', requireAuth(), (req, res) => {
    ensureLoyaltyArrays();
    const areq = req as AuthedRequest;
    const user = areq.user!;
    const entry = store.data.waitlistEntries.find((w) => w.id === req.params.id);
    if (!entry) return sendError(res, 404, 'NOT_FOUND', 'درخواست لیست انتظار یافت نشد.', areq.requestId);
    if (entry.customerUserId !== user.id) {
      return sendError(res, 403, 'FORBIDDEN', 'شما مجاز به لغو این درخواست نیستید.', areq.requestId);
    }
    entry.status = 'cancelled';
    store.save();
    res.json({ ok: true, entry });
  });

  // ==================== PROVIDER LOYALTY HUB ====================
  router.get('/provider/mine/loyalty', requireAuth(['provider_owner', 'admin']), (req, res) => {
    ensureLoyaltyArrays();
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);

    processUpcomingBirthdayReminders(provider.id);

    const today = getTehranTodayYmd();
    const stampCard = getStampConfig(provider);
    const birthdaySettings = getBirthdaySettings(provider);
    const upcomingBirthdays = buildProviderBirthdayAlerts(provider, 30);
    const rebookDue = buildProviderRebookDue(provider);
    const summary = buildProviderLoyaltySummary(provider);

    // Stamp progress across visited clients at this salon
    const visitMap = new Map<
      string,
      { key: string; clientName: string; clientMobile: string; completedVisits: number; lastVisitDate: string }
    >();
    for (const bk of store.data.bookings) {
      if (bk.providerId !== provider.id || bk.status !== 'completed') continue;
      const norm = normalizeIranMobile(bk.customerMobile);
      const reg = findRegisteredUser(bk.customerId, bk.customerMobile);
      const mobile = isValidIranMobile(norm) ? norm : reg?.mobile || '';
      const key = mobile || bk.customerId;
      const cur = visitMap.get(key);
      if (!cur) {
        visitMap.set(key, {
          key,
          clientName: bk.customerName,
          clientMobile: mobile,
          completedVisits: 1,
          lastVisitDate: bk.date,
        });
      } else {
        cur.completedVisits += 1;
        if (bk.date > cur.lastVisitDate) cur.lastVisitDate = bk.date;
      }
    }
    const nowMs = Date.now();
    const stampProgressClients = Array.from(visitMap.values())
      .map((row) => {
        const currentStamps = row.completedVisits % stampCard.targetStamps;
        const completedCardsCount = Math.floor(row.completedVisits / stampCard.targetStamps);
        const remainingStamps = stampCard.targetStamps - currentStamps;
        const activeReward = store.data.providerCustomerOffers.find(
          (o) =>
            o.providerId === provider.id &&
            o.kind === 'stamp_reward' &&
            o.status === 'active' &&
            new Date(o.expiresAt).getTime() > nowMs &&
            ((row.clientMobile && normalizeIranMobile(o.clientMobile) === row.clientMobile) ||
              o.customerUserId === row.key)
        );
        return {
          ...row,
          currentStamps,
          targetStamps: stampCard.targetStamps,
          remainingStamps,
          completedCardsCount,
          activeRewardCode: activeReward?.code,
        };
      })
      .sort((a, b) => {
        if ((b.activeRewardCode ? 1 : 0) !== (a.activeRewardCode ? 1 : 0)) {
          return (b.activeRewardCode ? 1 : 0) - (a.activeRewardCode ? 1 : 0);
        }
        if (a.remainingStamps !== b.remainingStamps) return a.remainingStamps - b.remainingStamps;
        return b.completedVisits - a.completedVisits;
      })
      .slice(0, 30);

    const giftCards = store.data.giftCards
      .filter((g) => g.providerId === provider.id || g.issuedByProviderId === provider.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 60);

    const waitlist = store.data.waitlistEntries
      .filter((w) => w.providerId === provider.id && w.status !== 'cancelled')
      .map((w) => ({
        ...w,
        status: (w.status === 'waiting' && w.preferredDate < today ? 'expired' : w.status) as WaitlistStatus,
      }))
      .sort((a, b) => {
        const rank = (s: WaitlistStatus) => (s === 'waiting' ? 0 : s === 'notified' ? 1 : s === 'booked' ? 2 : 3);
        const rDiff = rank(a.status) - rank(b.status);
        if (rDiff !== 0) return rDiff;
        if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
        return a.createdAt.localeCompare(b.createdAt);
      })
      .slice(0, 80);

    const aftercareCards = store.data.aftercareCards
      .filter((a) => a.providerId === provider.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 80);

    res.json({
      summary,
      stampCard,
      stampProgressClients,
      birthdaySettings,
      upcomingBirthdays,
      giftCards,
      waitlist,
      rebookDue,
      aftercareCards,
      smsGatewayConfigured: isSmsGatewayConfigured(),
    });
  });

  router.put('/provider/mine/loyalty/stamp-card', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);

    const enabled = Boolean(req.body?.enabled);
    const title = sanitizeText(req.body?.title || DEFAULT_STAMP_CARD_CONFIG.title, 60) || DEFAULT_STAMP_CARD_CONFIG.title;
    const targetStamps = Math.max(3, Math.min(12, Math.round(Number(req.body?.targetStamps) || 5)));
    const rewardType: StampCardRewardType = ALLOWED_REWARD_TYPES.includes(req.body?.rewardType)
      ? req.body.rewardType
      : 'percent';
    const rawValue = Math.round(Number(req.body?.rewardValue) || 0);
    let rewardValue = rawValue;
    if (rewardType === 'percent') rewardValue = Math.max(5, Math.min(100, rawValue || 25));
    else if (rewardType === 'fixed') rewardValue = Math.max(50_000, Math.min(20_000_000, rawValue || 300_000));
    else rewardValue = 100;

    const rewardValidDays = Math.max(7, Math.min(365, Math.round(Number(req.body?.rewardValidDays) || 45)));
    const theme: StampCardTheme = ALLOWED_STAMP_THEMES.includes(req.body?.theme) ? req.body.theme : 'teal';
    const rawServiceId = typeof req.body?.rewardServiceId === 'string' ? req.body.rewardServiceId.trim() : '';
    const validService = rawServiceId
      ? store.data.services.find((s) => s.id === rawServiceId && s.providerId === provider.id)
      : undefined;

    const customLabel = sanitizeText(req.body?.rewardLabel || '', 80);
    const defaultLabel = formatStampRewardText({ rewardType, rewardValue, rewardLabel: '' });

    provider.stampCard = {
      enabled,
      title,
      targetStamps,
      rewardType,
      rewardValue,
      rewardLabel: customLabel || defaultLabel,
      rewardServiceId: validService?.id,
      rewardValidDays,
      theme,
    };

    const shouldNotify = enabled && req.body?.notifyCustomers !== false;
    let notifiedCount = 0;
    if (shouldNotify) {
      notifiedCount = sendStampCardToProviderCustomers(provider, { scope: 'club_all' });
    }

    addAudit(areq.user!.id, areq.user!.roles[0], 'loyalty.stamp_card.updated', 'provider', provider.id, { enabled, targetStamps, notifiedCount }, areq.requestId);
    store.save();
    res.json({ stampCard: provider.stampCard, notifiedCount });
  });

  function sendStampCardToProviderCustomers(
    provider: ProviderProfile,
    opts: { scope: 'single' | 'club_all'; clientId?: string; customerUserId?: string; customMessage?: string }
  ): number {
    ensureLoyaltyArrays();
    const cfg = getStampConfig(provider);
    if (!cfg.enabled) return 0;
    const rewardText = formatStampRewardText(cfg);
    const nowIso = new Date().toISOString();

    const targetUsers = new Map<string, User>();
    if (opts.scope === 'single') {
      let usr: User | undefined;
      if (opts.customerUserId) {
        usr = store.data.users.find((u) => u.id === opts.customerUserId);
      }
      if (!usr && opts.clientId) {
        const cli = store.data.salonClients.find((c) => c.id === opts.clientId && c.providerId === provider.id);
        if (cli) usr = findRegisteredUser(undefined, cli.mobile);
      }
      if (usr) targetUsers.set(usr.id, usr);
    } else {
      for (const cli of store.data.salonClients.filter((c) => c.providerId === provider.id)) {
        const usr = findRegisteredUser(undefined, cli.mobile);
        if (usr) targetUsers.set(usr.id, usr);
      }
      for (const bk of store.data.bookings.filter((b) => b.providerId === provider.id)) {
        const usr = findRegisteredUser(bk.customerId, bk.customerMobile);
        if (usr) targetUsers.set(usr.id, usr);
      }
    }

    const customNote = opts.customMessage ? sanitizeText(opts.customMessage, 240) : '';
    let sent = 0;
    for (const usr of targetUsers.values()) {
      const completedVisits = store.data.bookings.filter(
        (b) => b.providerId === provider.id && b.status === 'completed' && bookingBelongsToUser(b, usr)
      ).length;
      const currentStamps = completedVisits % cfg.targetStamps;
      const remaining = cfg.targetStamps - currentStamps;
      const userNorm = normalizeIranMobile(usr.mobile);
      const rewardOffer = store.data.providerCustomerOffers.find(
        (o) =>
          o.providerId === provider.id &&
          o.kind === 'stamp_reward' &&
          o.status === 'active' &&
          (o.customerUserId === usr.id || (isValidIranMobile(userNorm) && normalizeIranMobile(o.clientMobile) === userNorm))
      );

      store.data.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: usr.id,
        type: 'loyalty.stamp_card',
        channelIdentity: 'ok',
        title: `کارت مهر وفاداری شما در ${provider.displayName} فعال شد`,
        body:
          customNote ||
          `کارت «${cfg.title}» برای شما فعال است! وضعیت فعلی: ${toFaDigits(currentStamps)} از ${toFaDigits(cfg.targetStamps)} مهر. با ${toFaDigits(remaining)} مراجعه دیگر، جایزه «${rewardText}» را دریافت می‌کنید.`,
        senderProviderId: provider.id,
        senderProviderName: provider.displayName,
        senderAvatarUrl: provider.avatarUrl,
        cardKind: 'stamp_card',
        offerCode: rewardOffer?.code,
        stampCardMeta: {
          title: cfg.title,
          currentStamps,
          targetStamps: cfg.targetStamps,
          rewardLabel: rewardText,
          theme: cfg.theme,
          rewardCode: rewardOffer?.code,
        },
        createdAt: nowIso,
      });
      sent += 1;
    }

    if (store.data.notifications.length > 400) {
      store.data.notifications = store.data.notifications.slice(0, 400);
    }
    return sent;
  }

  router.post('/provider/mine/loyalty/stamp-card/send', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);
    const cfg = getStampConfig(provider);
    if (!cfg.enabled) {
      return sendError(res, 400, 'STAMP_CARD_DISABLED', 'ابتدا کارت مهر وفاداری را فعال و ذخیره کنید.', areq.requestId);
    }
    const scope: 'single' | 'club_all' = req.body?.scope === 'single' ? 'single' : 'club_all';
    const clientId = typeof req.body?.clientId === 'string' ? req.body.clientId.trim() : undefined;
    const customerUserId = typeof req.body?.customerUserId === 'string' ? req.body.customerUserId.trim() : undefined;
    const customMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : undefined;
    const sentCount = sendStampCardToProviderCustomers(provider, { scope, clientId, customerUserId, customMessage });
    if (sentCount === 0) {
      return sendError(res, 400, 'NO_RECIPIENTS', 'مشتری ثبت‌نام‌شده‌ای برای دریافت کارت مهر یافت نشد.', areq.requestId);
    }
    store.save();
    res.json({ ok: true, sentCount });
  });

  router.put('/provider/mine/loyalty/birthday-settings', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);

    const remindDaysBefore = Math.max(1, Math.min(30, Math.round(Number(req.body?.remindDaysBefore) || 7)));
    const autoSendGift = Boolean(req.body?.autoSendGift);
    const defaultDiscountPct = Math.max(0, Math.min(80, Math.round(Number(req.body?.defaultDiscountPct) || 0)));
    const defaultGiftCashback = Math.max(
      0,
      Math.min(10_000_000, Math.round(Number(req.body?.defaultGiftCashback) || 0))
    );
    const validDays = Math.max(3, Math.min(90, Math.round(Number(req.body?.validDays) || 14)));
    const messageTemplate =
      sanitizeText(req.body?.messageTemplate || '', 300) || DEFAULT_BIRTHDAY_SETTINGS.messageTemplate;

    provider.birthdaySettings = {
      remindDaysBefore,
      autoSendGift,
      defaultDiscountPct,
      defaultGiftCashback,
      validDays,
      messageTemplate,
    };

    processUpcomingBirthdayReminders(provider.id);
    store.save();
    res.json({ birthdaySettings: provider.birthdaySettings });
  });

  router.post('/provider/mine/loyalty/birthdays/run-alerts', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);
    const result = processUpcomingBirthdayReminders(provider.id);
    res.json({ ...result, upcomingBirthdays: buildProviderBirthdayAlerts(provider, 30) });
  });

  router.post('/provider/mine/loyalty/birthdays/send-gift', requireAuth(['provider_owner', 'admin']), async (req, res) => {
    ensureLoyaltyArrays();
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);

    const clientKey = typeof req.body?.clientKey === 'string' ? req.body.clientKey.trim() : '';
    const candidates = collectProviderBirthdayCandidates(provider);
    const candidate = candidates.find((c) => c.clientKey === clientKey);
    if (!candidate) {
      return sendError(res, 404, 'CLIENT_NOT_FOUND', 'مشتری مورد نظر در فهرست تولدها یافت نشد.', areq.requestId);
    }

    const settings = getBirthdaySettings(provider);
    const discountPct = Math.max(
      0,
      Math.min(80, Math.round(Number(req.body?.discountPct ?? settings.defaultDiscountPct)))
    );
    const giftCashback = Math.max(
      0,
      Math.min(10_000_000, Math.round(Number(req.body?.giftCashback ?? settings.defaultGiftCashback)))
    );
    const validDays = Math.max(3, Math.min(90, Math.round(Number(req.body?.validDays ?? settings.validDays))));
    const serviceId = typeof req.body?.serviceId === 'string' && req.body.serviceId.trim() ? req.body.serviceId.trim() : undefined;
    const message = typeof req.body?.message === 'string' ? req.body.message : undefined;
    const sendSms = Boolean(req.body?.sendSms);

    if (discountPct <= 0 && giftCashback <= 0) {
      return sendError(res, 400, 'EMPTY_GIFT', 'حداقل درصد تخفیف یا مبلغ اعتبار هدیه را مشخص کنید.', areq.requestId);
    }

    const info = getNextJalaliBirthdayInfo(candidate.birthMonth, candidate.birthDay);
    const existingLog = store.data.birthdayAlertLogs.find(
      (l) =>
        l.providerId === provider.id &&
        l.clientKey === candidate.clientKey &&
        l.jalaliYear === info.targetJalaliYear
    );
    if (existingLog?.giftSentAt) {
      return sendError(
        res,
        409,
        'BIRTHDAY_GIFT_ALREADY_SENT',
        'هدیه تولد امسال برای این مشتری قبلاً ارسال شده است.',
        areq.requestId
      );
    }

    const { offer, log, messageText } = createBirthdayOffer(provider, candidate, {
      discountPct,
      giftCashback,
      validDays,
      serviceId,
      message,
      autoSent: false,
      targetJalaliYear: info.targetJalaliYear,
      existingLog,
    });

    let smsResult: { status: string; channel: string } | undefined;
    if (sendSms && isValidIranMobile(candidate.clientMobile)) {
      const cdKey = `bday:${provider.id}:${candidate.clientMobile}`;
      const last = manualSmsCooldown.get(cdKey) || 0;
      if (Date.now() - last >= 60_000) {
        manualSmsCooldown.set(cdKey, Date.now());
        const suffix = offer ? ` کد تخفیف ${toFaDigits(offer.discountPct)}٪: ${offer.code}` : '';
        const sent = await dispatchSmsMessage(candidate.clientMobile, `${messageText}${suffix}`.slice(0, 420));
        smsResult = { status: sent.status, channel: sent.channel };
      }
    }

    addAudit(areq.user!.id, areq.user!.roles[0], 'loyalty.birthday_gift.sent', 'provider', provider.id, { clientKey, discountPct, giftCashback }, areq.requestId);
    store.save();
    res.status(201).json({ offer, log, smsResult });
  });

  // Desk Gift Card Issuance, Lookup & Redemption
  router.get('/provider/mine/gift-cards/lookup', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);
    if (!checkGiftValidateRate(areq.user!.id)) {
      return sendError(res, 429, 'RATE_LIMITED', 'تعداد استعلام بیش از حد مجاز است. یک دقیقه صبر کنید.', areq.requestId);
    }

    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const check = validateGiftCardForAmount(code, provider.id, MAX_GIFT_AMOUNT);
    if (!check.ok) {
      return sendError(res, 400, check.code, check.message, areq.requestId);
    }
    res.json({
      giftCard: {
        code: check.card.code,
        recipientName: check.card.recipientName,
        providerId: check.card.providerId,
        providerName: check.card.providerName,
        initialAmount: check.card.initialAmount,
        remainingAmount: check.card.remainingAmount,
        status: check.card.status,
        expiresAt: check.card.expiresAt,
        theme: check.card.theme,
      },
    });
  });

  router.post('/provider/mine/gift-cards', requireAuth(['provider_owner', 'admin']), (req, res) => {
    ensureLoyaltyArrays();
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);

    const recipientName = sanitizeText(req.body?.recipientName || '', 80);
    const recipientMobile = normalizeIranMobile(req.body?.recipientMobile || '');
    const senderName = sanitizeText(req.body?.senderName || provider.displayName, 80) || provider.displayName;
    const amount = Math.round(Number(req.body?.amount) || 0);
    const occasion: GiftCardOccasion = ALLOWED_GIFT_OCCASIONS.includes(req.body?.occasion)
      ? req.body.occasion
      : 'birthday';
    const theme: GiftCardTheme = ALLOWED_GIFT_THEMES.includes(req.body?.theme) ? req.body.theme : 'teal_atelier';
    const message = sanitizeText(req.body?.message || '', 260);
    const method: PaymentMethod = ['pos', 'cash', 'card_transfer'].includes(req.body?.method)
      ? req.body.method
      : 'pos';

    if (!recipientName) return sendError(res, 400, 'RECIPIENT_REQUIRED', 'نام گیرنده را وارد کنید.', areq.requestId);
    if (!isValidIranMobile(recipientMobile)) {
      return sendError(res, 400, 'INVALID_MOBILE', 'شماره موبایل گیرنده معتبر نیست.', areq.requestId);
    }
    if (!Number.isFinite(amount) || amount < MIN_GIFT_AMOUNT || amount > MAX_GIFT_AMOUNT) {
      return sendError(res, 400, 'INVALID_AMOUNT', 'مبلغ کارت هدیه خارج از بازه مجاز است.', areq.requestId);
    }

    const code = generateUniqueCode('GIFT', (c) => store.data.giftCards.some((g) => g.code === c));
    const nowIso = new Date().toISOString();

    const card: DigitalGiftCard = {
      id: `gc-${crypto.randomUUID().slice(0, 8)}`,
      code,
      senderName,
      issuedByProviderId: provider.id,
      providerId: provider.id,
      providerName: provider.displayName,
      recipientName,
      recipientMobile,
      occasion,
      message: message || `هدیه اختصاصی از طرف ${senderName} در ${provider.displayName}`,
      theme,
      initialAmount: amount,
      remainingAmount: amount,
      status: 'active',
      expiresAt: new Date(Date.now() + 180 * 86_400_000).toISOString(),
      paymentMode: 'salon_desk',
      redemptions: [],
      createdAt: nowIso,
    };

    const ledgerEntry: LedgerEntry = {
      id: `ldg-${crypto.randomUUID().slice(0, 8)}`,
      providerId: provider.id,
      kind: 'income',
      category: 'فروش کارت هدیه',
      title: `صدور کارت هدیه ${code} (${recipientName})`,
      amount,
      method,
      date: getTehranTodayYmd(),
      clientName: senderName,
      note: `گیرنده: ${recipientName}`,
      createdAt: nowIso,
    };

    store.data.giftCards.unshift(card);
    store.data.ledger.unshift(ledgerEntry);

    const regUser = findRegisteredUser(undefined, recipientMobile);
    if (regUser) {
      store.data.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: regUser.id,
        type: 'salon.message',
        channelIdentity: 'ok',
        title: `کارت هدیه ${provider.displayName} برای شما صادر شد`,
        body: `مبلغ ${formatTomanServer(amount)} از طرف ${senderName}. کد کارت: ${code}`,
        senderProviderId: provider.id,
        senderProviderName: provider.displayName,
        senderAvatarUrl: provider.avatarUrl,
        cardKind: 'gift_card',
        offerCode: code,
        createdAt: nowIso,
      });
    }

    store.save();
    res.status(201).json({ giftCard: card, ledgerEntry });
  });

  router.post('/provider/mine/gift-cards/redeem', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);
    if (!checkGiftValidateRate(areq.user!.id)) {
      return sendError(res, 429, 'RATE_LIMITED', 'تعداد درخواست‌ها بیش از حد مجاز است. یک دقیقه صبر کنید.', areq.requestId);
    }

    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const amount = Math.round(Number(req.body?.amount) || 0);
    const note = sanitizeText(req.body?.note || 'کسر حضوری در پذیرش', 160);

    if (!Number.isFinite(amount) || amount <= 0) {
      return sendError(res, 400, 'INVALID_AMOUNT', 'مبلغ برداشت از کارت هدیه باید مثبت باشد.', areq.requestId);
    }

    const check = validateGiftCardForAmount(code, provider.id, amount);
    if (!check.ok) return sendError(res, 400, check.code, check.message, areq.requestId);
    if (amount > check.card.remainingAmount) {
      return sendError(
        res,
        400,
        'INSUFFICIENT_BALANCE',
        `موجودی باقیمانده این کارت ${formatTomanServer(check.card.remainingAmount)} است.`,
        areq.requestId
      );
    }

    check.card.remainingAmount -= amount;
    check.card.status = check.card.remainingAmount === 0 ? 'redeemed' : 'partially_used';
    check.card.redemptions.unshift({
      id: `gcr-${crypto.randomUUID().slice(0, 8)}`,
      amount,
      providerId: provider.id,
      providerName: provider.displayName,
      redeemedAt: new Date().toISOString(),
      note,
    });

    addAudit(areq.user!.id, areq.user!.roles[0], 'loyalty.gift_card.redeemed', 'gift_card', check.card.id, { amount, providerId: provider.id }, areq.requestId);
    store.save();
    const isIssuer = check.card.issuedByProviderId === provider.id;
    res.json({
      giftCard: isIssuer
        ? check.card
        : {
            code: check.card.code,
            recipientName: check.card.recipientName,
            providerId: check.card.providerId,
            providerName: check.card.providerName,
            initialAmount: check.card.initialAmount,
            remainingAmount: check.card.remainingAmount,
            status: check.card.status,
            expiresAt: check.card.expiresAt,
            theme: check.card.theme,
          },
      redeemedAmount: amount,
    });
  });

  // Provider Waitlist Management
  router.post('/provider/mine/loyalty/waitlist/:id/notify', requireAuth(['provider_owner', 'admin']), async (req, res) => {
    ensureLoyaltyArrays();
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);

    const entry = store.data.waitlistEntries.find((w) => w.id === req.params.id && w.providerId === provider.id);
    if (!entry) return sendError(res, 404, 'NOT_FOUND', 'مورد لیست انتظار یافت نشد.', areq.requestId);

    const rawSlot = typeof req.body?.slotTime === 'string' ? req.body.slotTime.trim() : '';
    const slotTime = /^\d{2}:\d{2}$/.test(rawSlot) ? rawSlot : entry.notifiedSlot;
    const customMsg = sanitizeText(req.body?.message || '', 260);
    const sendSms = Boolean(req.body?.sendSms);

    entry.status = 'notified';
    entry.notifiedAt = new Date().toISOString();
    if (slotTime) entry.notifiedSlot = slotTime;

    const bodyText =
      customMsg ||
      `خبر خوب! یک نوبت خالی در ${provider.displayName} برای «${entry.serviceTitle}» در ${formatJalaliShortDay(entry.preferredDate)}${slotTime ? ` ساعت ${toFaDigits(slotTime)}` : ''} برای شما آماده شده است.`;

    store.data.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: entry.customerUserId,
      type: 'salon.message',
      channelIdentity: 'ok',
      title: `نوبت درخواستی شما در ${provider.displayName} باز شد`,
      body: bodyText,
      senderProviderId: provider.id,
      senderProviderName: provider.displayName,
      senderAvatarUrl: provider.avatarUrl,
      cardKind: 'message',
      createdAt: entry.notifiedAt,
    });

    let smsResult: { status: string; channel: string } | undefined;
    if (sendSms && isValidIranMobile(entry.customerMobile)) {
      const cdKey = `wl:${provider.id}:${entry.id}`;
      const last = manualSmsCooldown.get(cdKey) || 0;
      if (Date.now() - last >= 60_000) {
        manualSmsCooldown.set(cdKey, Date.now());
        const sent = await dispatchSmsMessage(entry.customerMobile, bodyText);
        smsResult = { status: sent.status, channel: sent.channel };
      }
    }

    store.save();
    res.json({ entry, smsResult });
  });

  router.patch('/provider/mine/loyalty/waitlist/:id', requireAuth(['provider_owner', 'admin']), (req, res) => {
    ensureLoyaltyArrays();
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);

    const entry = store.data.waitlistEntries.find((w) => w.id === req.params.id && w.providerId === provider.id);
    if (!entry) return sendError(res, 404, 'NOT_FOUND', 'مورد لیست انتظار یافت نشد.', areq.requestId);

    const status = req.body?.status as WaitlistStatus;
    if (!['waiting', 'notified', 'booked', 'cancelled', 'expired'].includes(status)) {
      return sendError(res, 400, 'INVALID_STATUS', 'وضعیت انتخاب‌شده معتبر نیست.', areq.requestId);
    }
    entry.status = status;
    store.save();
    res.json({ entry });
  });

  // Provider Smart Rebook Reminder
  router.post('/provider/mine/loyalty/rebook-remind', requireAuth(['provider_owner', 'admin']), async (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);

    const clientMobile = normalizeIranMobile(req.body?.clientMobile || '');
    const customerUserId = typeof req.body?.customerUserId === 'string' ? req.body.customerUserId.trim() : undefined;
    const clientName = sanitizeText(req.body?.clientName || 'مشتری عزیز', 80);
    const serviceTitle = sanitizeText(req.body?.serviceTitle || 'ترمیم دوره‌ای', 100);
    const sendSms = req.body?.sendSms !== false;
    const customMsg = sanitizeText(req.body?.message || '', 300);

    const cdKey = `rebook:${provider.id}:${clientMobile || customerUserId || clientName}`;
    const last = manualSmsCooldown.get(cdKey) || 0;
    if (Date.now() - last < 60_000) {
      return sendError(res, 429, 'COOLDOWN', 'یادآور همین لحظه ارسال شده است. یک دقیقه دیگر مجدداً تلاش کنید.', areq.requestId);
    }
    manualSmsCooldown.set(cdKey, Date.now());

    const bodyText =
      customMsg ||
      `${clientName} عزیز، زمان ترمیم و تمدید «${serviceTitle}» در ${provider.displayName} فرا رسیده است. برای حفظ نتیجه بهتر همین حالا با یک لمس نوبت بعدی خود را رزرو کنید.`;

    const regUser = findRegisteredUser(customerUserId, clientMobile);
    if (regUser) {
      store.data.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: regUser.id,
        type: 'salon.message',
        channelIdentity: 'info',
        title: `یادآوری زمان ترمیم «${serviceTitle}»`,
        body: bodyText,
        senderProviderId: provider.id,
        senderProviderName: provider.displayName,
        senderAvatarUrl: provider.avatarUrl,
        cardKind: 'message',
        createdAt: new Date().toISOString(),
      });
    }

    let smsResult: { status: string; channel: string } | undefined;
    if (sendSms && isValidIranMobile(clientMobile)) {
      const sent = await dispatchSmsMessage(clientMobile, bodyText);
      smsResult = { status: sent.status, channel: sent.channel };
    }

    store.save();
    res.json({ ok: true, notifiedInApp: Boolean(regUser), smsResult });
  });

  // Provider Aftercare Cards (strictly separate from private booking.internalNote)
  function upsertAftercareHandler(
    req: Request,
    res: Response,
    bookingFromParam?: Booking
  ) {
    ensureLoyaltyArrays();
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);

    const bookingId = bookingFromParam?.id || (typeof req.body?.bookingId === 'string' ? req.body.bookingId.trim() : '');
    const booking =
      bookingFromParam ||
      (bookingId ? store.data.bookings.find((b) => b.id === bookingId && b.providerId === provider.id) : undefined);
    if (bookingId && !booking) {
      return sendError(res, 404, 'BOOKING_NOT_FOUND', 'نوبت یافت نشد.', areq.requestId);
    }

    const title = sanitizeText(req.body?.title || '', 120);
    const durationLabel = sanitizeText(req.body?.durationLabel || 'تا ۷۲ ساعت آینده', 60);
    const dos = sanitizeChecklist(req.body?.dos);
    const donts = sanitizeChecklist(req.body?.donts);
    const beautyFormula = sanitizeText(req.body?.beautyFormula || '', 300);
    const productsRecommended = sanitizeText(req.body?.productsRecommended || '', 260);
    const extraNote = sanitizeText(req.body?.extraNote || '', 300);
    const rawNextDays = Number(req.body?.nextVisitDays);
    const nextVisitDays =
      Number.isFinite(rawNextDays) && rawNextDays >= 1 && rawNextDays <= 365 ? Math.round(rawNextDays) : undefined;

    if (!title) return sendError(res, 400, 'TITLE_REQUIRED', 'عنوان کارت مراقبت را وارد کنید.', areq.requestId);
    if (dos.length === 0 && donts.length === 0 && !beautyFormula) {
      return sendError(res, 400, 'CONTENT_REQUIRED', 'حداقل یک توصیه یا فرمول زیبایی وارد کنید.', areq.requestId);
    }

    const customerName = booking?.customerName || sanitizeText(req.body?.customerName || '', 80);
    const customerMobile = booking
      ? normalizeIranMobile(booking.customerMobile || '')
      : normalizeIranMobile(req.body?.customerMobile || '');
    if (!customerName) {
      return sendError(res, 400, 'CLIENT_REQUIRED', 'نام مشتری را مشخص کنید.', areq.requestId);
    }

    const regUser = booking
      ? findRegisteredUser(booking.customerId, customerMobile)
      : isValidIranMobile(customerMobile)
        ? findRegisteredUser(undefined, customerMobile)
        : undefined;
    const serviceId = booking?.serviceId || (typeof req.body?.serviceId === 'string' ? req.body.serviceId : undefined);
    const serviceObj = serviceId
      ? store.data.services.find((s) => s.id === serviceId && s.providerId === provider.id)
      : undefined;
    const serviceTitle =
      booking?.serviceTitle || serviceObj?.title || sanitizeText(req.body?.serviceTitle || 'خدمات زیبایی', 100);
    const staffId = booking?.staffId || (typeof req.body?.staffId === 'string' ? req.body.staffId : undefined);
    const staffObj = staffId ? store.data.staff.find((s) => s.id === staffId && s.providerId === provider.id) : undefined;
    const staffName = booking?.staffName || staffObj?.name || undefined;

    const baseYmd = booking?.date || getTehranTodayYmd();
    const nextVisitDate = nextVisitDays ? addDaysYmd(baseYmd, nextVisitDays) : undefined;
    const nowIso = new Date().toISOString();

    const existingId = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
    let card = store.data.aftercareCards.find(
      (a) =>
        a.providerId === provider.id &&
        ((existingId && a.id === existingId) || (booking && a.bookingId === booking.id))
    );
    const isNew = !card;

    if (card) {
      card.title = title;
      card.durationLabel = durationLabel;
      card.dos = dos;
      card.donts = donts;
      card.checkedDoIndices = card.checkedDoIndices.filter((i) => i < dos.length);
      card.beautyFormula = beautyFormula || undefined;
      card.productsRecommended = productsRecommended || undefined;
      card.nextVisitDays = nextVisitDays;
      card.nextVisitDate = nextVisitDate;
      card.extraNote = extraNote || undefined;
      card.updatedAt = nowIso;
    } else {
      card = {
        id: `ac-${crypto.randomUUID().slice(0, 8)}`,
        providerId: provider.id,
        providerName: provider.displayName,
        providerAvatarUrl: provider.avatarUrl,
        bookingId: booking?.id,
        customerUserId: regUser?.id,
        customerName,
        customerMobile: isValidIranMobile(customerMobile) ? customerMobile : booking ? regUser?.mobile || '' : '',
        serviceId: serviceObj?.id || booking?.serviceId,
        serviceTitle,
        staffId: staffObj?.id || booking?.staffId,
        staffName,
        title,
        durationLabel,
        dos,
        donts,
        checkedDoIndices: [],
        beautyFormula: beautyFormula || undefined,
        productsRecommended: productsRecommended || undefined,
        nextVisitDays,
        nextVisitDate,
        extraNote: extraNote || undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.data.aftercareCards.unshift(card);
    }

    if (nextVisitDate && isValidIranMobile(card.customerMobile)) {
      const client = store.data.salonClients.find(
        (c) => c.providerId === provider.id && normalizeIranMobile(c.mobile) === card!.customerMobile
      );
      if (client) {
        client.nextRecallDate = nextVisitDate;
        client.recallServiceTitle = `تمدید ${serviceTitle}`;
      }
    }

    if (regUser) {
      store.data.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: regUser.id,
        type: 'salon.message',
        channelIdentity: 'info',
        title: isNew ? `کارت مراقبت «${serviceTitle}» ارسال شد` : `کارت مراقبت «${serviceTitle}» به‌روزرسانی شد`,
        body: `${provider.displayName} دستورالعمل مراقبت بعد از خدمت و فرمول زیبایی شما را در بخش «مراقبت و پرونده» ثبت کرد.`,
        senderProviderId: provider.id,
        senderProviderName: provider.displayName,
        senderAvatarUrl: provider.avatarUrl,
        cardKind: 'aftercare',
        createdAt: nowIso,
      });
    }

    store.save();
    return res.status(isNew ? 201 : 200).json({ card });
  }

  router.post('/provider/mine/loyalty/aftercare', requireAuth(['provider_owner', 'admin']), (req, res) => {
    upsertAftercareHandler(req, res);
  });

  router.post('/provider/mine/bookings/:id/aftercare', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);
    const booking = store.data.bookings.find((b) => b.id === req.params.id && b.providerId === provider.id);
    if (!booking) return sendError(res, 404, 'BOOKING_NOT_FOUND', 'نوبت یافت نشد.', areq.requestId);
    upsertAftercareHandler(req, res, booking);
  });

  router.delete('/provider/mine/loyalty/aftercare/:id', requireAuth(['provider_owner', 'admin']), (req, res) => {
    ensureLoyaltyArrays();
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سالن یافت نشد.', areq.requestId);
    const idx = store.data.aftercareCards.findIndex((a) => a.id === req.params.id && a.providerId === provider.id);
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', 'کارت مراقبت یافت نشد.', areq.requestId);
    store.data.aftercareCards.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  return {
    processUpcomingBirthdayReminders,
    awardStampCardProgressIfEligible,
    notifyWaitlistOnCancellation,
    getServiceRepeatInterval,
    buildCustomerRebookReminders,
    buildCustomerStampCards,
    buildProviderBirthdayAlerts,
    buildProviderRebookDue,
    buildProviderLoyaltySummary,
    validateGiftCardForAmount,
    refundGiftCardForBooking,
    parseOptionalBirthday,
    syncUserBirthdayToSalonClients,
    formatJalaliSlash,
  };
}
