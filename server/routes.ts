import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import express, { type NextFunction, type Request, type Response } from 'express';
import JSZip from 'jszip';
import webpush from 'web-push';
import type {
  AccountingCategoryBreakdown,
  AccountingReportResponse,
  AdCampaign,
  AdReportData,
  AvailableSlot,
  Booking,
  BookingInvoiceItem,
  BookingStatus,
  ClientPackage,
  CmsBlock,
  CmsBlockItem,
  CmsBlockStyle,
  CmsBlockType,
  CmsCustomPage,
  CustomerDossier,
  CustomQuickTile,
  DayPromo,
  Gender,
  InventoryItem,
  InventoryMovement,
  InventoryMovementType,
  LedgerEntry,
  LoyaltyTier,
  PaymentMethod,
  PayrollLedgerKind,
  PlatformTransaction,
  PlatformTxKind,
  PortfolioItem,
  ProviderCustomerOffer,
  ProviderDayOverride,
  ProviderProfile,
  ProviderService,
  ProviderStaff,
  PublicProviderCard,
  PublicStaffMember,
  RewardVoucher,
  RiskTier,
  SalonClient,
  Seller,
  SellerCustomer,
  SellerEntitlements,
  SellerInventoryItem,
  SellerLedgerEntry,
  SmsReminderLog,
  StaffCompensationType,
  StaffEmploymentType,
  StaffInventoryItem,
  StaffInventoryMovement,
  StaffPayrollAdjustment,
  StaffPayrollRow,
  StaffRoleType,
  StaffSelfPortalResponse,
  StudioAudienceCondition,
  StudioDesignSystem,
  StudioFormFieldType,
  StudioFormSubmission,
  StudioHeaderOptions,
  StudioLogoMode,
  StudioMediaAsset,
  StudioMotionPreset,
  StudioNavItem,
  StudioPopup,
  StudioPopupFrequency,
  StudioPopupPosition,
  StudioPopupSize,
  StudioPopupTargetPage,
  StudioPopupTrigger,
  StudioPlugin,
  StudioPublicConfig,
  StudioRevision,
  StudioSavedTemplate,
  StudioSurfaceTone,
  ProviderEntitlements,
  StudioSystemTemplateKey,
  Subscription,
  SubscriptionDurationMonths,
  SubscriptionPlan,
  TelemetrySnapshot,
  DeveloperIncident,
  User,
  UserRole,
  NotificationItem,
  PushSubscriptionRecord,
} from '../src/shared/types.ts';
import { BUILTIN_STUDIO_PLUGINS, mergeStudioPlugins } from '../src/lib/studioPluginCatalog.ts';
import { DEFAULT_SMS_REMINDER_TEMPLATE } from '../src/shared/types.ts';
import { ALLOWED_AVATAR_URLS, getDefaultAvatarUrl } from '../src/shared/avatars.ts';
import {
  addDaysYmd,
  formatJalaliMonthTitle,
  formatJalaliShortDay,
  formatJalaliSlash,
  getTehranTodayJalali,
  getTehranTodayYmd,
  JALALI_MONTHS,
  jalaliMonthLength,
  jalaliToYmd,
  toFaDigits,
  ymdToJalali,
} from '../src/shared/jalali.ts';
import { getNextJalaliBirthdayInfo } from '../src/shared/loyalty.ts';
import { deterministicFuzzLocation, doesServiceAreaCover, haversineDistanceM } from './geo.ts';
import { registerLoyaltyRoutes } from './loyaltyRoutes.ts';
import {
  checkComplianceTerms,
  createSession,
  issueOtp,
  isServiceVisibleToGender,
  maskMobile,
  PRIVILEGED_ROLES,
  refreshSession,
  revokeAllSessionsForUser,
  revokeSession,
  sanitizeText,
  signLoginChallenge,
  validateExternalUrl,
  verifyLoginChallenge,
  verifyOtpCode,
  verifySessionToken,
} from './security.ts';
import { store, type PaymentRecord } from './store.ts';
import { analyseIncident, ingestIncidents, scheduleNightlyScan } from './developerAssistant.ts';
import { config } from './core/config.ts';
import { getPaymentPort, paymentsAreReal } from './core/payments.ts';
import { dbEnabled } from './db/pool.ts';
import { claimPaymentPaid, reserveBooking, upsertPaymentNow } from './db/sync.ts';
import { consume, clientIp } from './core/rateLimit.ts';
import { decryptSecret, encryptSecret } from './core/crypto.ts';
import { generateTotpSecret, otpauthUri, verifyTotp } from './core/totp.ts';
import {
  clearRefreshCookie,
  isTrustedBrowserRequest,
  parseCookies,
  REFRESH_COOKIE,
  setRefreshCookie,
} from './core/http.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface AuthedRequest extends Request<any, any, any, any> {
  requestId: string;
  user?: User;
  sid?: string;
}

function addAudit(
  actorId: string,
  actorRole: string,
  action: string,
  targetType: string,
  targetId: string,
  meta: Record<string, unknown>,
  requestId: string
) {
  const entry = {
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    actorId,
    actorRole,
    action,
    targetType,
    targetId,
    meta,
    requestId,
    createdAt: new Date().toISOString(),
  };
  store.data.auditLogs.unshift(entry);
  appendAuditLine(entry); // durable append-only mirror (JSON lines)
  if (store.data.auditLogs.length > 5000) store.data.auditLogs.length = 5000;
}

const AUDIT_FILE = path.join(config.dataDir ? path.resolve(config.dataDir) : path.resolve(process.cwd(), '.data'), 'audit.jsonl');
function appendAuditLine(entry: unknown) {
  fs.promises
    .mkdir(path.dirname(AUDIT_FILE), { recursive: true })
    .then(() => fs.promises.appendFile(AUDIT_FILE, `${JSON.stringify(entry)}\n`, { mode: 0o600 }))
    .catch(() => {});
}

const pushIsConfigured = Boolean(config.push.publicKey && config.push.privateKey && config.push.subject);
if (pushIsConfigured) {
  webpush.setVapidDetails(config.push.subject, config.push.publicKey, config.push.privateKey);
}

async function pushNotificationToUser(item: NotificationItem): Promise<void> {
  if (!pushIsConfigured) return;
  const subscriptions = store.data.pushSubscriptions.filter((subscription) => subscription.userId === item.userId);
  await Promise.all(subscriptions.map(async (subscription) => {
    try {
      await webpush.sendNotification(
        { endpoint: subscription.endpoint, expirationTime: subscription.expirationTime ?? null, keys: subscription.keys },
        JSON.stringify({ id: item.id, title: item.title, body: item.body, type: item.type, url: '/?notifications=1', createdAt: item.createdAt }),
        { TTL: 86_400 }
      );
    } catch (error) {
      const statusCode = (error as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) {
        store.data.pushSubscriptions = store.data.pushSubscriptions.filter((s) => s.id !== subscription.id);
        store.save();
      }
    }
  }));
}

function addNotification(item: NotificationItem): void {
  store.data.notifications.unshift(item);
  void pushNotificationToUser(item);
}

const userIndex = new Map<string, User>();
function getUserById(id: string): User | undefined {
  const cached = userIndex.get(id);
  if (cached) return cached;
  const found = store.data.users.find((u) => u.id === id);
  if (found) userIndex.set(id, found);
  return found;
}

function addAppLog(
  level: 'info' | 'warn' | 'error',
  requestId: string,
  moduleName: string,
  message: string,
  latencyMs = 12,
  extra?: { statusCode?: number; method?: string; path?: string; source?: 'backend' | 'frontend'; details?: string }
) {
  store.data.appLogs.unshift({
    id: `log-${crypto.randomUUID().slice(0, 8)}`,
    level,
    requestId: sanitizeText(requestId, 48),
    module: sanitizeText(moduleName, 40),
    message: sanitizeText(message, 280),
    latencyMs: Math.max(0, Math.round(Number(latencyMs) || 0)),
    statusCode: extra?.statusCode,
    method: extra?.method,
    path: extra?.path ? sanitizeText(extra.path, 160) : undefined,
    source: extra?.source || 'backend',
    details: extra?.details ? sanitizeText(extra.details, 600) : undefined,
    createdAt: new Date().toISOString(),
  });
  store.data.appLogs = store.data.appLogs.slice(0, 250);
}

const ALLOWED_BLOCK_TYPES = new Set<CmsBlockType>([
  'HeroBlock',
  'StoriesBlock',
  'CategoryGridBlock',
  'OfferCarouselBlock',
  'FeaturedProvidersBlock',
  'ClubRewardsBlock',
  'MapNearbyBlock',
  'ProductsRailBlock',
  'ProviderCtaBlock',
  'SlotProviderHero',
  'SlotProviderHeader',
  'SlotProviderKpis',
  'SlotProviderTabs',
  'SlotSpecialistHero',
  'SlotSpecialistKpis',
  'SlotSpecialistTabs',
  'SlotSearchExplorer',
  'SlotShopCatalog',
  'SlotCustomerAccount',
  'SlotProviderWorkspace',
  'SlotStaffWorkspace',
  'CustomContainerBlock',
  'CustomHeadingBlock',
  'CustomTextBlock',
  'CustomImageBlock',
  'CustomButtonBlock',
  'CustomIconBoxBlock',
  'CustomCardBlock',
  'CustomPricingCardBlock',
  'CustomTestimonialBlock',
  'CustomSpacerBlock',
  'CustomNoticeBlock',
  'CustomBannerBlock',
  'CustomFeatureGridBlock',
  'CustomCtaBlock',
  'CustomFaqBlock',
  'CustomStatsBlock',
  'CustomSplitBlock',
  'CustomDividerBlock',
  'CustomFormBlock',
  'CustomCountdownBlock',
  'CustomTabsBlock',
  'CustomProgressBlock',
  'CustomGalleryBlock',
  'CustomBeforeAfterBlock',
  'CustomSliderBlock',
  'CustomPriceListBlock',
  'CustomSocialIconsBlock',
  'CustomStepsBlock',
  'CustomVideoBlock',
  'CustomLoopGridBlock',
]);

const ALLOWED_SYSTEM_TEMPLATE_KEYS = new Set<StudioSystemTemplateKey>([
  'provider_profile',
  'specialist_profile',
  'search',
  'shop',
  'club',
  'customer_account',
  'provider_portal',
  'staff_portal',
  'header',
  'footer',
]);

const ALLOWED_AUDIENCE_CONDITIONS = new Set<StudioAudienceCondition>([
  'all',
  'guest',
  'logged_in',
  'customer',
  'provider',
  'staff',
]);

const ALLOWED_MOTION_PRESETS = new Set<StudioMotionPreset>([
  'none',
  'fade-up',
  'fade-in',
  'zoom-in',
  'slide-start',
]);

const ALLOWED_FORM_FIELD_TYPES = new Set<StudioFormFieldType>([
  'text',
  'tel',
  'email',
  'textarea',
  'select',
  'checkbox',
]);

const ALLOWED_POPUP_PAGES = new Set<StudioPopupTargetPage>([
  'all',
  'home',
  'search',
  'shop',
  'club',
  'provider_profile',
  'specialist_profile',
  'customer_account',
  'provider_portal',
  'staff_portal',
]);

const SAFE_ANCHOR_ID_RE = /^[a-zA-Z][a-zA-Z0-9_-]{0,40}$/;

const ALLOWED_TONES = new Set<StudioSurfaceTone>([
  'plain',
  'soft',
  'brand',
  'emerald',
  'teal',
  'blue',
  'indigo',
  'amber',
  'slate',
]);

const ALLOWED_ROLES = new Set<UserRole>([
  'customer',
  'provider_owner',
  'provider_staff',
  'seller',
  'admin',
  'support',
  'finance',
  'content_editor',
]);

const ALLOWED_TILE_TONES = new Set<CustomQuickTile['tone']>(['emerald', 'blue', 'teal', 'amber', 'indigo', 'rose']);
const ALLOWED_TILE_ICONS = new Set([
  'Sparkles',
  'Scissors',
  'Crown',
  'Flower2',
  'Gem',
  'Award',
  'ShieldCheck',
  'Star',
  'Gift',
  'Calendar',
  'Clock',
  'Heart',
  'Zap',
  'Percent',
  'Tag',
  'MapPin',
  'ShoppingBag',
  'Users',
  'CheckCircle2',
  'MessageCircle',
  'BookOpen',
  'PhoneCall',
  'Camera',
  'Layers',
]);

// Uploads live on the persistent DATA_DIR volume (the container root filesystem is read-only in production).
const STUDIO_UPLOADS_DIR = path.join(config.dataDir ? path.resolve(config.dataDir) : path.resolve(process.cwd(), '.data'), 'uploads');
const SAFE_MEDIA_FILENAME_RE = /^[a-f0-9-]{36}\.(png|jpg|webp|mp4|webm|mov)$/;
const MAX_STUDIO_UPLOAD_BYTES = 2 * 1024 * 1024;
const MAX_PROVIDER_MEDIA_UPLOAD_BYTES = 50 * 1024 * 1024;
const MAX_CMS_DEPTH = 4;
const MAX_CMS_NODES = 160;

function detectSafeImageType(buf: Buffer): { ext: 'png' | 'jpg' | 'webp'; mime: string } | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

function detectSafeProviderMediaType(
  buf: Buffer,
  declaredMime = ''
): { ext: 'png' | 'jpg' | 'webp' | 'mp4' | 'webm' | 'mov'; mime: string; mediaKind: 'image' | 'video' } | null {
  const image = detectSafeImageType(buf);
  if (image) return { ...image, mediaKind: 'image' };
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii');
    const isMov = brand === 'qt  ' || declaredMime === 'video/quicktime';
    return { ext: isMov ? 'mov' : 'mp4', mime: isMov ? 'video/quicktime' : 'video/mp4', mediaKind: 'video' };
  }
  if (buf.length >= 4 && buf.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) {
    return { ext: 'webm', mime: 'video/webm', mediaKind: 'video' };
  }
  return null;
}

function isValidHexColor(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

function clampNum(val: unknown, min: number, max: number): number | undefined {
  if (typeof val !== 'number' && typeof val !== 'string') return undefined;
  const n = Number(val);
  if (!Number.isFinite(n)) return undefined;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function sanitizeStudioImageUrl(val: unknown): string {
  const raw = String(val || '').trim();
  if (!raw) return '';
  if (/^\/src\/assets\/images\/[a-zA-Z0-9._-]+$/.test(raw) && !raw.includes('..')) {
    return raw;
  }
  if (/^\/api\/v1\/media\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(raw)) {
    return raw;
  }
  const external = validateExternalUrl(raw, 'website');
  return external || '';
}

function sanitizeStudioVideoUrl(val: unknown): string {
  const raw = String(val || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return '';
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtube.com' || host === 'youtu.be') {
      const id =
        host === 'youtu.be'
          ? u.pathname.replace(/^\/+/, '').split('/')[0]
          : u.searchParams.get('v') || (u.pathname.startsWith('/embed/') ? u.pathname.split('/')[2] : '') || (u.pathname.startsWith('/shorts/') ? u.pathname.split('/')[2] : '');
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) return `https://www.youtube.com/watch?v=${id}`;
    }
    if (host === 'aparat.com') {
      const parts = u.pathname.split('/').filter(Boolean);
      const id = parts[0] === 'v' ? parts[1] : parts[parts.length - 1];
      if (id && /^[a-zA-Z0-9]{4,16}$/.test(id)) return `https://www.aparat.com/v/${id}`;
    }
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const parts = u.pathname.split('/').filter(Boolean);
      const id = parts[parts.length - 1];
      if (id && /^\d{5,14}$/.test(id)) return `https://vimeo.com/${id}`;
    }
  } catch {
    return '';
  }
  return '';
}

function sanitizeStudioAction(val: unknown): string {
  const raw = String(val || '').trim();
  if (
    ['', 'none', 'home', 'search', 'shop', 'club', 'bookings', 'provider', 'mobile', 'staff_portal', 'auth', 'book'].includes(
      raw
    )
  ) {
    return raw || 'search';
  }
  if (/^page:[a-z0-9-]{1,48}$/.test(raw)) {
    return raw;
  }
  if (/^popup:[a-zA-Z0-9_-]{1,48}$/.test(raw)) {
    return raw;
  }
  if (/^anchor:[a-zA-Z][a-zA-Z0-9_-]{0,40}$/.test(raw)) {
    return raw;
  }
  if (raw.startsWith('tel:')) {
    const digits = raw.slice(4).replace(/[^0-9+]/g, '').slice(0, 18);
    if (digits.length >= 4) return `tel:${digits}`;
    return 'none';
  }
  if (raw.startsWith('url:')) {
    const ext = validateExternalUrl(raw.slice(4), 'website');
    if (ext) return `url:${ext}`;
    return 'none';
  }
  return 'search';
}

function sanitizeSlug(val: unknown): string {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-\s]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

function sanitizeCmsStyle(raw: unknown): CmsBlockStyle | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rs = raw as Record<string, unknown>;
  const style: CmsBlockStyle = {};
  if (ALLOWED_TONES.has(rs.bgTone as StudioSurfaceTone)) style.bgTone = rs.bgTone as StudioSurfaceTone;
  if (rs.align === 'start' || rs.align === 'center' || rs.align === 'end') style.align = rs.align;
  if (rs.padding === 'compact' || rs.padding === 'normal' || rs.padding === 'spacious') style.padding = rs.padding;
  if (rs.radius === 'sharp' || rs.radius === 'rounded' || rs.radius === 'soft') style.radius = rs.radius;
  if (rs.bgType === 'tone' || rs.bgType === 'color' || rs.bgType === 'gradient' || rs.bgType === 'image' || rs.bgType === 'transparent') {
    style.bgType = rs.bgType;
  }
  if (isValidHexColor(rs.bgColor)) style.bgColor = rs.bgColor.trim();
  if (isValidHexColor(rs.bgGradientFrom)) style.bgGradientFrom = rs.bgGradientFrom.trim();
  if (isValidHexColor(rs.bgGradientTo)) style.bgGradientTo = rs.bgGradientTo.trim();
  const angle = clampNum(rs.bgGradientAngle, 0, 360);
  if (angle !== undefined) style.bgGradientAngle = angle;
  if (typeof rs.bgImageUrl === 'string') {
    const img = sanitizeStudioImageUrl(rs.bgImageUrl);
    if (img) style.bgImageUrl = img;
  }
  const overlay = clampNum(rs.bgOverlayOpacity, 0, 90);
  if (overlay !== undefined) style.bgOverlayOpacity = overlay;
  if (isValidHexColor(rs.textColor)) style.textColor = rs.textColor.trim();
  if (isValidHexColor(rs.accentColor)) style.accentColor = rs.accentColor.trim();
  if (rs.paddingPx && typeof rs.paddingPx === 'object') {
    const p = rs.paddingPx as Record<string, unknown>;
    const top = clampNum(p.top, 0, 160);
    const right = clampNum(p.right, 0, 160);
    const bottom = clampNum(p.bottom, 0, 160);
    const left = clampNum(p.left, 0, 160);
    if (top !== undefined || right !== undefined || bottom !== undefined || left !== undefined) {
      style.paddingPx = { top: top ?? 0, right: right ?? 0, bottom: bottom ?? 0, left: left ?? 0 };
    }
  }
  if (rs.marginPx && typeof rs.marginPx === 'object') {
    const m = rs.marginPx as Record<string, unknown>;
    const top = clampNum(m.top, 0, 120);
    const bottom = clampNum(m.bottom, 0, 120);
    if (top !== undefined || bottom !== undefined) {
      style.marginPx = { top: top ?? 0, bottom: bottom ?? 0 };
    }
  }
  const rad = clampNum(rs.radiusPx, 0, 64);
  if (rad !== undefined) style.radiusPx = rad;
  const bw = clampNum(rs.borderWidth, 0, 8);
  if (bw !== undefined) style.borderWidth = bw;
  if (rs.borderStyle === 'solid' || rs.borderStyle === 'dashed' || rs.borderStyle === 'dotted') {
    style.borderStyle = rs.borderStyle;
  }
  if (isValidHexColor(rs.borderColor)) style.borderColor = rs.borderColor.trim();
  if (rs.shadow === 'none' || rs.shadow === 'sm' || rs.shadow === 'md' || rs.shadow === 'lg') style.shadow = rs.shadow;
  const fs = clampNum(rs.fontSize, 11, 72);
  if (fs !== undefined) style.fontSize = fs;
  if (rs.fontWeight === '400' || rs.fontWeight === '500' || rs.fontWeight === '600' || rs.fontWeight === '700' || rs.fontWeight === '800') {
    style.fontWeight = rs.fontWeight;
  }
  const mh = clampNum(rs.minHeight, 0, 900);
  if (mh !== undefined) style.minHeight = mh;
  if (rs.maxWidth === 'full' || rs.maxWidth === 'xl' || rs.maxWidth === 'lg' || rs.maxWidth === 'md' || rs.maxWidth === 'sm') {
    style.maxWidth = rs.maxWidth;
  }
  const op = clampNum(rs.opacity, 10, 100);
  if (op !== undefined) style.opacity = op;
  const cs = clampNum(rs.colSpan, 1, 6);
  if (cs !== undefined) style.colSpan = cs as 1 | 2 | 3 | 4 | 5 | 6;
  if (typeof rs.hideDesktop === 'boolean') style.hideDesktop = rs.hideDesktop;
  if (typeof rs.hideTablet === 'boolean') style.hideTablet = rs.hideTablet;
  if (typeof rs.hideMobile === 'boolean') style.hideMobile = rs.hideMobile;
  if (typeof rs.hoverLift === 'boolean') style.hoverLift = rs.hoverLift;
  if (typeof rs.hoverScale === 'boolean') style.hoverScale = rs.hoverScale;
  const tc = clampNum(rs.tabletCols, 1, 4);
  if (tc !== undefined) style.tabletCols = tc as 1 | 2 | 3 | 4;
  if (typeof rs.lineHeight === 'number' || typeof rs.lineHeight === 'string') {
    const lh = Number(rs.lineHeight);
    if (Number.isFinite(lh) && lh >= 1 && lh <= 2.6) style.lineHeight = Math.round(lh * 100) / 100;
  }
  if (typeof rs.letterSpacing === 'number' || typeof rs.letterSpacing === 'string') {
    const ls = Number(rs.letterSpacing);
    if (Number.isFinite(ls) && ls >= -2 && ls <= 8) style.letterSpacing = Math.round(ls * 10) / 10;
  }
  const blur = clampNum(rs.backdropBlur, 0, 24);
  if (blur !== undefined) style.backdropBlur = blur;
  if (typeof rs.sticky === 'boolean') style.sticky = rs.sticky;
  const so = clampNum(rs.stickyOffset, 0, 200);
  if (so !== undefined) style.stickyOffset = so;
  const zi = clampNum(rs.zIndex, 0, 40);
  if (zi !== undefined) style.zIndex = zi;
  if (typeof rs.anchorId === 'string' && SAFE_ANCHOR_ID_RE.test(rs.anchorId.trim())) {
    style.anchorId = rs.anchorId.trim();
  }
  if (ALLOWED_MOTION_PRESETS.has(rs.motion as StudioMotionPreset)) {
    style.motion = rs.motion as StudioMotionPreset;
  }
  const md = clampNum(rs.motionDelay, 0, 800);
  if (md !== undefined) style.motionDelay = md;
  return Object.keys(style).length > 0 ? style : undefined;
}

const IMAGE_PROP_KEYS = new Set(['imageUrl', 'avatarUrl', 'bgImageUrl', 'beforeUrl', 'afterUrl', 'posterUrl']);
const VIDEO_PROP_KEYS = new Set(['videoUrl']);
const ACTION_PROP_KEYS = new Set(['ctaAction', 'secondaryAction', 'linkAction', 'cardAction', 'action']);

function sanitizeCmsBlocks(
  rawBlocks: unknown,
  depth = 1,
  counter: { count: number } = { count: 0 }
): CmsBlock[] {
  if (!Array.isArray(rawBlocks) || depth > MAX_CMS_DEPTH) return [];
  const out: CmsBlock[] = [];
  const limit = depth === 1 ? 55 : 32;
  for (const raw of rawBlocks.slice(0, limit)) {
    if (counter.count >= MAX_CMS_NODES) break;
    if (!raw || typeof raw !== 'object') continue;
    const b = raw as Record<string, unknown>;
    const type = String(b.type || '') as CmsBlockType;
    if (!ALLOWED_BLOCK_TYPES.has(type)) continue;
    if (depth > 1 && !type.startsWith('Custom')) continue;

    counter.count += 1;
    const style = sanitizeCmsStyle(b.style);

    const rawProps = b.props && typeof b.props === 'object' ? (b.props as Record<string, unknown>) : {};
    const props: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(rawProps).slice(0, 36)) {
      if (!/^[a-zA-Z0-9_]{1,40}$/.test(k) || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (typeof v === 'boolean') {
        props[k] = v;
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        props[k] = Math.min(100000, Math.max(-1000, v));
      } else if (typeof v === 'string') {
        if (IMAGE_PROP_KEYS.has(k)) {
          props[k] = sanitizeStudioImageUrl(v);
        } else if (VIDEO_PROP_KEYS.has(k)) {
          props[k] = sanitizeStudioVideoUrl(v);
        } else if (ACTION_PROP_KEYS.has(k)) {
          props[k] = sanitizeStudioAction(v);
        } else if (k === 'icon') {
          props[k] = ALLOWED_TILE_ICONS.has(v) ? v : '';
        } else {
          props[k] = sanitizeText(v, k === 'text' || k === 'body' || k === 'quote' || k === 'successMessage' ? 1800 : 500);
        }
      }
    }

    let items: CmsBlockItem[] | undefined;
    if (Array.isArray(b.items)) {
      items = b.items
        .slice(0, 20)
        .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
        .map((it, i) => {
          const item: CmsBlockItem = {
            id: sanitizeText(String(it.id || `it-${i + 1}`), 48) || `it-${i + 1}`,
            title: sanitizeText(String(it.title || ''), 160),
            body: sanitizeText(String(it.body || ''), 800),
            meta: typeof it.meta === 'string' ? sanitizeText(it.meta, 120) : undefined,
            icon: typeof it.icon === 'string' && ALLOWED_TILE_ICONS.has(it.icon) ? it.icon : undefined,
          };
          if (typeof it.imageUrl === 'string' && it.imageUrl.trim()) {
            const safeImg = sanitizeStudioImageUrl(it.imageUrl);
            if (safeImg) item.imageUrl = safeImg;
          }
          if (typeof it.price === 'string' && it.price.trim()) {
            item.price = sanitizeText(it.price, 60);
          }
          if (typeof it.linkAction === 'string' && it.linkAction.trim()) {
            item.linkAction = sanitizeStudioAction(it.linkAction);
          }
          if (typeof it.badge === 'string' && it.badge.trim()) {
            item.badge = sanitizeText(it.badge, 40);
          }
          if (typeof it.required === 'boolean') item.required = it.required;
          if (typeof it.fieldType === 'string' && ALLOWED_FORM_FIELD_TYPES.has(it.fieldType as StudioFormFieldType)) {
            item.fieldType = it.fieldType as StudioFormFieldType;
          }
          if (typeof it.options === 'string' && it.options.trim()) {
            item.options = sanitizeText(it.options, 400);
          }
          const vn = clampNum(it.valueNum, 0, 100);
          if (vn !== undefined) item.valueNum = vn;
          return item;
        });
    }

    let children: CmsBlock[] | undefined;
    if (type === 'CustomContainerBlock') {
      children = depth < MAX_CMS_DEPTH && Array.isArray(b.children)
        ? sanitizeCmsBlocks(b.children, depth + 1, counter)
        : [];
    }

    const displayCondition =
      b.displayCondition &&
      typeof b.displayCondition === 'object' &&
      ALLOWED_AUDIENCE_CONDITIONS.has((b.displayCondition as Record<string, unknown>).audience as StudioAudienceCondition)
        ? { audience: (b.displayCondition as Record<string, unknown>).audience as StudioAudienceCondition }
        : undefined;

    const globalTemplateId =
      typeof b.globalTemplateId === 'string' && /^[a-zA-Z0-9_-]{3,48}$/.test(b.globalTemplateId)
        ? b.globalTemplateId
        : undefined;

    out.push({
      id: sanitizeText(String(b.id || `blk-${crypto.randomUUID().slice(0, 8)}`), 60),
      type,
      title: sanitizeText(String(b.title || 'بخش جدید'), 80) || 'بخش جدید',
      visible: Boolean(b.visible),
      order: out.length + 1,
      style,
      props,
      items,
      ...(children !== undefined ? { children } : {}),
      ...(displayCondition && displayCondition.audience !== 'all' ? { displayCondition } : {}),
      ...(globalTemplateId ? { globalTemplateId } : {}),
      ...(b.locked === true ? { locked: true } : {}),
    });
  }
  return out;
}

function getBlockStructureSignature(blocks: CmsBlock[]): string {
  return JSON.stringify(
    blocks.map((b) => ({
      id: b.id,
      type: b.type,
      visible: b.visible,
      globalTemplateId: b.globalTemplateId || null,
      children: b.children ? getBlockStructureSignature(b.children) : null,
    }))
  );
}

function enforceStudioRole(
  areq: AuthedRequest,
  res: Response,
  mode: 'design' | 'content'
): boolean {
  const roles = areq.user?.roles || [];
  if (roles.includes('admin')) return true;
  if (!roles.includes('content_editor')) {
    sendError(res, 403, 'FORBIDDEN', 'دسترسی مجاز به استودیو طراحی ندارید.', areq.requestId);
    return false;
  }
  const level = store.data.studio.roleManager?.contentEditorAccess || 'full_design';
  if (level === 'no_access') {
    sendError(res, 403, 'STUDIO_ROLE_RESTRICTED', 'دسترسی ویرایشگر محتوا به صفحه‌ساز توسط مدیر محدود شده است.', areq.requestId);
    return false;
  }
  if (level === 'content_only' && mode === 'design') {
    sendError(
      res,
      403,
      'STUDIO_CONTENT_ONLY',
      'نقش شما فقط مجاز به ویرایش متن‌ها است؛ تغییر ساختار، تم یا پاپ‌آپ نیاز به دسترسی طراح دارد.',
      areq.requestId
    );
    return false;
  }
  return true;
}

function pushStudioRevision(targetKey: string, label: string, blocks: CmsBlock[], actorId: string) {
  const revisions = (store.data.studio.revisions ||= []);
  const snapshot: StudioRevision = {
    id: `rev-${crypto.randomUUID().slice(0, 8)}`,
    targetKey: sanitizeText(targetKey, 64),
    label: sanitizeText(label, 80) || 'ذخیره نسخه',
    actorId,
    blocks: JSON.parse(JSON.stringify(blocks)) as CmsBlock[],
    createdAt: new Date().toISOString(),
  };
  revisions.unshift(snapshot);
  // Keep max 15 revisions per targetKey and 120 overall
  const perTarget = new Map<string, number>();
  store.data.studio.revisions = revisions.filter((r) => {
    const c = (perTarget.get(r.targetKey) || 0) + 1;
    perTarget.set(r.targetKey, c);
    return c <= 15;
  }).slice(0, 120);
}

const formSubmitRateMap = new Map<string, { count: number; resetAt: number }>();

function checkFormSubmitRate(ip: string): boolean {
  const now = Date.now();
  const entry = formSubmitRateMap.get(ip);
  if (!entry || entry.resetAt <= now) {
    formSubmitRateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 12) return false;
  entry.count += 1;
  return true;
}

function sanitizeDesignSystem(raw: unknown): StudioDesignSystem {
  if (!raw || typeof raw !== 'object') return {};
  const r = raw as Record<string, unknown>;
  const out: StudioDesignSystem = {};
  if (isValidHexColor(r.surfaceHex)) out.surfaceHex = r.surfaceHex.trim();
  if (isValidHexColor(r.borderHex)) out.borderHex = r.borderHex.trim();
  if (isValidHexColor(r.textHex)) out.textHex = r.textHex.trim();
  if (isValidHexColor(r.mutedHex)) out.mutedHex = r.mutedHex.trim();
  if (isValidHexColor(r.secondaryHex)) out.secondaryHex = r.secondaryHex.trim();
  const scale = clampNum(r.baseFontScale, 90, 115);
  if (scale !== undefined) out.baseFontScale = scale;
  if (r.headingWeight === '700' || r.headingWeight === '800' || r.headingWeight === '900') {
    out.headingWeight = r.headingWeight;
  }
  const br = clampNum(r.buttonRadiusPx, 0, 28);
  if (br !== undefined) out.buttonRadiusPx = br;
  const cr = clampNum(r.cardRadiusPx, 0, 32);
  if (cr !== undefined) out.cardRadiusPx = cr;
  const mw = clampNum(r.contentMaxWidthPx, 960, 1480);
  if (mw !== undefined) out.contentMaxWidthPx = mw;
  return out;
}

function sanitizeHeaderNav(raw: unknown): StudioNavItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 8)
    .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
    .map((it, i) => ({
      id: sanitizeText(String(it.id || `nav-${i + 1}`), 40) || `nav-${i + 1}`,
      label: sanitizeText(String(it.label || 'لینک'), 28) || 'لینک',
      action: sanitizeStudioAction(it.action),
      audience: ALLOWED_AUDIENCE_CONDITIONS.has(it.audience as StudioAudienceCondition)
        ? (it.audience as StudioAudienceCondition)
        : 'all',
      enabled: it.enabled !== false,
    }));
}

function sanitizeHeaderOptions(raw: unknown): StudioHeaderOptions {
  if (!raw || typeof raw !== 'object') return {};
  const r = raw as Record<string, unknown>;
  const out: StudioHeaderOptions = {};
  if (typeof r.useCustomNav === 'boolean') out.useCustomNav = r.useCustomNav;
  if (typeof r.sticky === 'boolean') out.sticky = r.sticky;
  if (typeof r.showBorder === 'boolean') out.showBorder = r.showBorder;
  if (typeof r.showThemeToggle === 'boolean') out.showThemeToggle = r.showThemeToggle;
  const h = clampNum(r.heightPx, 52, 84);
  if (h !== undefined) out.heightPx = h;
  if (typeof r.ctaAction === 'string') out.ctaAction = sanitizeStudioAction(r.ctaAction);
  return out;
}

function getPublicStudioConfig(): StudioPublicConfig {
  const s = store.data.studio;
  const enabledTemplates: StudioPublicConfig['systemTemplates'] = {};
  if (s.systemTemplates) {
    for (const [k, tpl] of Object.entries(s.systemTemplates)) {
      if (tpl && tpl.enabled) {
        enabledTemplates[k as StudioSystemTemplateKey] = tpl;
      }
    }
  }
  return {
    theme: s.theme,
    features: s.features,
    customTiles: s.customTiles.filter((t) => t.enabled),
    templates: (s.templates || []).filter((t) => t.isGlobal),
    systemTemplates: enabledTemplates,
    popups: (s.popups || []).filter((p) => p.enabled),
    designSystem: s.designSystem || {},
    headerNav: (s.headerNav || []).filter((n) => n.enabled),
    headerOptions: s.headerOptions || {},
    promoEndDate: store.data.settings.promoEndDate,
    pages: store.data.customPages
      .filter((p) => p.published)
      .map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        showInNav: p.showInNav,
        showInFooter: p.showInFooter,
      })),
  };
}

function normalizeRouteKey(rawPath: string): string {
  return rawPath
    .split('?')[0]
    .replace(/\/(req|bk|prd|prov|sel|usr|u|ver|camp|pg|ptx|sub)-[a-zA-Z0-9-]+/g, '/:id')
    .replace(/\/\d+(\/|$)/g, '/:id$1')
    .slice(0, 100);
}

function isoToTehranYmd(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' });
}

function isCampaignLive(c: AdCampaign, nowMs = Date.now()): boolean {
  if (c.status !== 'active') return false;
  const from = Date.parse(c.startsAt);
  const to = Date.parse(c.endsAt);
  if (Number.isFinite(from) && from > nowMs) return false;
  if (Number.isFinite(to) && to < nowMs) return false;
  if (c.budget > 0 && c.spent >= c.budget) return false;
  return true;
}

/** Public projection: advertiser financials and moderation data never leave the server. */
function toPublicCampaign(c: AdCampaign): AdCampaign {
  return { ...c, budget: 0, spent: 0, complianceFlags: [], rejectReason: undefined };
}

/** Vouchers and VIP offers are consumed at booking time; give them back when the booking dies. */
function refundBookingBenefits(booking: Booking): void {
  if (booking.voucherCode) {
    const v = store.data.rewardVouchers.find((x) => x.usedBookingId === booking.id && x.status === 'used');
    if (v) {
      v.status = 'active';
      v.usedBookingId = undefined;
    }
  }
  if (booking.vipOfferCode) {
    const o = store.data.providerCustomerOffers.find((x) => x.usedBookingId === booking.id && x.status === 'used');
    if (o && new Date(o.expiresAt).getTime() > Date.now()) {
      o.status = 'active';
      o.usedBookingId = undefined;
    }
  }
}

function sendError(res: Response, status: number, code: string, message: string, requestId: string, details?: unknown) {
  return res.status(status).json({ code, message, details, requestId });
}

const CANDIDATE_TIME_SLOTS = [
  '09:30',
  '10:30',
  '11:30',
  '12:30',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
];

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

// Persian week: 0 = Saturday .. 6 = Friday
function getPersianWeekday(ymd: string): number {
  const dt = new Date(`${ymd}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return 0;
  return (dt.getUTCDay() + 1) % 7;
}

function computeProviderDaySchedule(provider: ProviderProfile, date: string, durationMin = 45) {
  const weekday = getPersianWeekday(date);
  const wh = provider.workingHours.find((w) => w.weekday === weekday);
  const override: ProviderDayOverride | undefined = provider.dayOverrides?.[date];
  const isClosed = Boolean(override?.isClosed || !wh || wh.isOff);

  const dayBookings = store.data.bookings.filter(
    (b) => b.providerId === provider.id && b.date === date && (b.status === 'pending' || b.status === 'confirmed')
  );

  const blockedSet = new Set(override?.blockedTimes || []);
  const customOpenSet =
    override?.customOpenTimes && override.customOpenTimes.length > 0 ? new Set(override.customOpenTimes) : null;

  const startMinBound = wh ? toMinutes(wh.startTime) : 9 * 60 + 30;
  const endMinBound = wh ? toMinutes(wh.endTime) : 20 * 60;

  const slots = CANDIDATE_TIME_SLOTS.map((time) => {
    const startM = toMinutes(time);
    const endM = startM + durationMin;

    const withinWeekly = !isClosed && startM >= startMinBound && endM <= endMinBound + 30;
    const allowedByOverride = customOpenSet ? customOpenSet.has(time) : withinWeekly;
    const isBlockedByProvider = isClosed || !allowedByOverride || blockedSet.has(time);

    const matchedBooking = dayBookings.find((b) => {
      const bStart = toMinutes(b.startTime);
      const bEnd = toMinutes(b.endTime);
      return startM < bEnd && endM > bStart;
    });

    const isBooked = Boolean(matchedBooking);
    const available = !isClosed && !isBlockedByProvider && !isBooked;

    return {
      time,
      available,
      isBlockedByProvider,
      isBooked,
      booking: matchedBooking
        ? {
            id: matchedBooking.id,
            customerName: matchedBooking.customerName,
            serviceTitle: matchedBooking.serviceTitle,
            status: matchedBooking.status,
            startTime: matchedBooking.startTime,
            endTime: matchedBooking.endTime,
          }
        : undefined,
    };
  });

  const promo: DayPromo | null =
    override?.promo && override.promo.isActive && override.promo.discountPct > 0 ? override.promo : null;

  return {
    date,
    weekday,
    isClosed,
    override,
    promo,
    slots,
    bookedCount: dayBookings.length,
    availableCount: slots.filter((s) => s.available).length,
    openSlotsCount: slots.filter((s) => !s.isBlockedByProvider).length,
  };
}

function normalizeIranMobile(raw: unknown): string {
  const str = String(raw || '')
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\D/g, '');
  if (str.startsWith('00989') && str.length === 14) return `0${str.slice(4)}`;
  if (str.startsWith('989') && str.length === 12) return `0${str.slice(2)}`;
  if (str.startsWith('9') && str.length === 10) return `0${str}`;
  return str.slice(0, 15);
}

function isValidIranMobile(mobile: string): boolean {
  return /^09\d{9}$/.test(mobile);
}

function sanitizeStaffAvatar(raw: unknown): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  return ALLOWED_AVATAR_URLS.has(val) ? val : '/avatars/avatar-f-1.svg';
}

function sortStaffByRating(list: ProviderStaff[]): ProviderStaff[] {
  return [...list].sort((a, b) => {
    const rDiff = (b.ratingAvg ?? 4.8) - (a.ratingAvg ?? 4.8);
    if (rDiff !== 0) return rDiff;
    const cDiff = (b.ratingCount ?? 0) - (a.ratingCount ?? 0);
    if (cDiff !== 0) return cDiff;
    const yDiff = (b.yearsExperience ?? 0) - (a.yearsExperience ?? 0);
    if (yDiff !== 0) return yDiff;
    return a.name.localeCompare(b.name, 'fa');
  });
}

function toPublicStaffMember(st: ProviderStaff): PublicStaffMember {
  const portfolioCount = store.data.portfolio.filter(
    (pf) => pf.providerId === st.providerId && pf.staffId === st.id && !pf.isHiddenByPolicy
  ).length;
  const publishedReviewCount = store.data.reviews.filter(
    (r) => r.providerId === st.providerId && r.staffId === st.id && r.status === 'published'
  ).length;
  return {
    id: st.id,
    providerId: st.providerId,
    name: st.name,
    title: st.title,
    avatarUrl: st.avatarUrl || '/avatars/avatar-f-1.svg',
    bio: st.bio,
    yearsExperience: st.yearsExperience,
    serviceIds: st.serviceIds,
    ratingAvg: Number((st.ratingAvg ?? 4.8).toFixed(1)),
    ratingCount: st.ratingCount ?? 0,
    specialties: st.specialties,
    certifications: st.certifications,
    languages: st.languages,
    completedBookings: st.completedBookings,
    repeatClientPct: st.repeatClientPct,
    responseTimeMin: st.responseTimeMin,
    featuredQuote: st.featuredQuote,
    portfolioCount,
    publishedReviewCount,
    offDates: st.offDates || [],
  };
}

function getEligibleStaffForService(providerId: string, serviceId?: string): ProviderStaff[] {
  const active = store.data.staff.filter(
    (st) => st.providerId === providerId && st.isActive && st.staffRole !== 'support'
  );
  if (!serviceId) return sortStaffByRating(active);
  const matched = active.filter(
    (st) => !st.serviceIds || st.serviceIds.length === 0 || st.serviceIds.includes(serviceId)
  );
  return sortStaffByRating(matched);
}

function countStaffBookingsOnDate(providerId: string, staffId: string, date: string): number {
  return store.data.bookings.filter(
    (b) =>
      b.providerId === providerId &&
      b.staffId === staffId &&
      b.date === date &&
      (b.status === 'pending' || b.status === 'confirmed')
  ).length;
}

function computeStaffAwareAvailability(
  provider: ProviderProfile,
  date: string,
  durationMin = 45,
  serviceId?: string,
  requestedStaffId?: string
) {
  const base = computeProviderDaySchedule(provider, date, durationMin);
  const eligibleStaff = getEligibleStaffForService(provider.id, serviceId);
  const rawStaff = (requestedStaffId || '').trim();
  const isSpecific = Boolean(rawStaff && rawStaff !== 'auto');
  const targetStaff = isSpecific
    ? store.data.staff.find(
        (st) => st.id === rawStaff && st.providerId === provider.id && st.isActive && st.staffRole !== 'support'
      )
    : undefined;
  const isStaffOnLeave = Boolean(targetStaff?.offDates?.includes(date));

  const dayBookings = store.data.bookings.filter(
    (b) => b.providerId === provider.id && b.date === date && (b.status === 'pending' || b.status === 'confirmed')
  );

  const slots: AvailableSlot[] = base.slots.map((s) => {
    const startM = toMinutes(s.time);
    const endM = startM + durationMin;

    if (base.isClosed || s.isBlockedByProvider) {
      return { time: s.time, available: false, availableStaffCount: 0, availableStaffIds: [] };
    }

    const overlapping = dayBookings.filter((b) => startM < toMinutes(b.endTime) && endM > toMinutes(b.startTime));

    if (isSpecific) {
      if (!targetStaff || isStaffOnLeave) {
        return { time: s.time, available: false, availableStaffCount: 0, availableStaffIds: [] };
      }
      if (serviceId && targetStaff.serviceIds && targetStaff.serviceIds.length > 0 && !targetStaff.serviceIds.includes(serviceId)) {
        return { time: s.time, available: false, availableStaffCount: 0, availableStaffIds: [] };
      }
      const busy = overlapping.some((b) => b.staffId === targetStaff.id);
      return {
        time: s.time,
        available: !busy,
        availableStaffCount: busy ? 0 : 1,
        availableStaffIds: busy ? [] : [targetStaff.id],
      };
    }

    if (eligibleStaff.length > 0) {
      const busyIds = new Set(overlapping.filter((b) => b.staffId).map((b) => b.staffId!));
      const unassignedCount = overlapping.filter((b) => !b.staffId).length;
      const freeStaff = eligibleStaff.filter((st) => !st.offDates?.includes(date) && !busyIds.has(st.id));
      const effectiveFree = Math.max(0, freeStaff.length - unassignedCount);
      return {
        time: s.time,
        available: effectiveFree > 0,
        availableStaffCount: effectiveFree,
        availableStaffIds: effectiveFree > 0 ? freeStaff.map((st) => st.id) : [],
      };
    }

    return { time: s.time, available: s.available };
  });

  return {
    date: base.date,
    isClosed: base.isClosed,
    isStaffOnLeave,
    promo: base.promo,
    slots,
    eligibleStaffCount: eligibleStaff.length,
    resolvedMode: (isSpecific ? 'manual' : eligibleStaff.length > 0 ? 'auto' : 'solo') as 'manual' | 'auto' | 'solo',
  };
}

function resolveBookingStaffAssignment(
  provider: ProviderProfile,
  service: ProviderService,
  date: string,
  startMin: number,
  endMin: number,
  requestedStaffId?: string
):
  | { ok: true; staff?: ProviderStaff; mode?: 'manual' | 'auto' }
  | { ok: false; status: number; code: string; message: string } {
  const raw = (requestedStaffId || '').trim();
  const isSpecific = Boolean(raw && raw !== 'auto');

  const overlapping = store.data.bookings.filter(
    (b) =>
      b.providerId === provider.id &&
      b.date === date &&
      (b.status === 'pending' || b.status === 'confirmed') &&
      startMin < toMinutes(b.endTime) &&
      endMin > toMinutes(b.startTime)
  );

  if (isSpecific) {
    const member = store.data.staff.find(
      (st) => st.id === raw && st.providerId === provider.id && st.isActive && st.staffRole !== 'support'
    );
    if (!member) {
      return { ok: false, status: 404, code: 'STAFF_NOT_FOUND', message: 'متخصص انتخاب‌شده در این مرکز فعال نیست.' };
    }
    if (member.serviceIds && member.serviceIds.length > 0 && !member.serviceIds.includes(service.id)) {
      return {
        ok: false,
        status: 400,
        code: 'STAFF_SERVICE_MISMATCH',
        message: `${member.name} این خدمت را ارائه نمی‌دهد. لطفاً متخصص دیگری انتخاب کنید.`,
      };
    }
    if (member.offDates?.includes(date)) {
      return {
        ok: false,
        status: 409,
        code: 'STAFF_ON_LEAVE',
        message: `${member.name} در تاریخ انتخابی در مرخصی یا شیفت غیرفعال است.`,
      };
    }
    if (overlapping.some((b) => b.staffId === member.id)) {
      return {
        ok: false,
        status: 409,
        code: 'BOOKING_CONFLICT',
        message: `زمان انتخاب‌شده برای ${member.name} قبلاً رزرو شده است. لطفاً متخصص یا ساعت دیگری انتخاب کنید.`,
      };
    }
    return { ok: true, staff: member, mode: 'manual' };
  }

  const eligible = getEligibleStaffForService(provider.id, service.id);
  if (eligible.length > 0) {
    const busyIds = new Set(overlapping.filter((b) => b.staffId).map((b) => b.staffId!));
    const unassignedCount = overlapping.filter((b) => !b.staffId).length;
    const free = eligible.filter((st) => !st.offDates?.includes(date) && !busyIds.has(st.id));
    if (free.length - unassignedCount <= 0) {
      const allOnLeave = eligible.every((st) => st.offDates?.includes(date));
      return {
        ok: false,
        status: 409,
        code: allOnLeave ? 'STAFF_ON_LEAVE' : 'BOOKING_CONFLICT',
        message: allOnLeave
          ? 'تمامی متخصصان این خدمت در تاریخ انتخابی در مرخصی هستند.'
          : 'ظرفیت تمام متخصصان این خدمت در این ساعت تکمیل شده است. لطفاً ساعت دیگری انتخاب کنید.',
      };
    }
    const ranked = [...free].sort((a, b) => {
      const rDiff = (b.ratingAvg ?? 4.8) - (a.ratingAvg ?? 4.8);
      if (rDiff !== 0) return rDiff;
      const cDiff = (b.ratingCount ?? 0) - (a.ratingCount ?? 0);
      if (cDiff !== 0) return cDiff;
      const loadDiff =
        countStaffBookingsOnDate(provider.id, a.id, date) - countStaffBookingsOnDate(provider.id, b.id, date);
      if (loadDiff !== 0) return loadDiff;
      return a.name.localeCompare(b.name, 'fa');
    });
    return { ok: true, staff: ranked[0], mode: 'auto' };
  }

  if (overlapping.length > 0) {
    return {
      ok: false,
      status: 409,
      code: 'BOOKING_CONFLICT',
      message: 'این بازه زمانی هم‌اکنون رزرو شده است. لطفاً ساعت دیگری انتخاب کنید.',
    };
  }
  return { ok: true };
}

function isSafeOutboundSmsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    if (u.username || u.password) return false;
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host || host === 'localhost' || host === '0.0.0.0' || host === '::1') return false;
    if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) return false;
    if (/^(127\.|10\.|192\.168\.|169\.254\.)/.test(host)) return false;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

function isSmsGatewayConfigured(): boolean {
  const url = (process.env.SMS_PROVIDER_URL || '').trim();
  const key = (process.env.SMS_API_KEY || '').trim();
  return Boolean(url && key && isSafeOutboundSmsUrl(url));
}

function renderSmsReminderText(provider: ProviderProfile, booking: Booking): string {
  const template = (provider.smsReminderTemplate || '').trim() || DEFAULT_SMS_REMINDER_TEMPLATE;
  const dateLabel = `${formatJalaliShortDay(booking.date)} (${formatJalaliSlash(booking.date)})`;
  return template
    .replaceAll('{name}', booking.customerName)
    .replaceAll('{service}', booking.serviceTitle)
    .replaceAll('{staff}', booking.staffName || provider.displayName)
    .replaceAll('{salon}', provider.displayName)
    .replaceAll('{date}', dateLabel)
    .replaceAll('{time}', toFaDigits(booking.startTime))
    .slice(0, 480);
}

async function dispatchSmsMessage(
  to: string,
  message: string
): Promise<{
  ok: boolean;
  status: 'sent' | 'sandbox_sent' | 'failed';
  channel: 'sms_gateway' | 'sandbox_log';
  errorMessage?: string;
}> {
  if (!isSmsGatewayConfigured()) {
    return { ok: true, status: 'sandbox_sent', channel: 'sandbox_log' };
  }
  const url = (process.env.SMS_PROVIDER_URL || '').trim();
  const apiKey = (process.env.SMS_API_KEY || '').trim();
  const sender = (process.env.SMS_SENDER_NUMBER || '').trim();
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'x-api-key': apiKey,
      },
      body: JSON.stringify({ to, from: sender || undefined, message }),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      return {
        ok: false,
        status: 'failed',
        channel: 'sms_gateway',
        errorMessage: `پاسخ ناموفق درگاه پیامک (کد ${resp.status})`,
      };
    }
    return { ok: true, status: 'sent', channel: 'sms_gateway' };
  } catch {
    return {
      ok: false,
      status: 'failed',
      channel: 'sms_gateway',
      errorMessage: 'خطا در اتصال به سرویس پیامک',
    };
  }
}

function cancelSmsReminderForBooking(booking: Booking): void {
  for (const item of store.data.smsReminders) {
    if (item.bookingId === booking.id && item.status === 'scheduled') {
      item.status = 'cancelled';
    }
  }
  if (booking.smsReminderStatus === 'scheduled') {
    booking.smsReminderStatus = 'cancelled';
  }
}

function scheduleSmsReminderForBooking(provider: ProviderProfile, booking: Booking): SmsReminderLog | null {
  cancelSmsReminderForBooking(booking);
  const enabled = booking.smsReminderEnabled !== false && provider.smsReminderEnabled !== false;
  const mobile = normalizeIranMobile(booking.customerMobile || '');
  if (!enabled || !isValidIranMobile(mobile)) {
    booking.smsReminderStatus = 'disabled';
    booking.smsReminderScheduledAt = undefined;
    return null;
  }
  const startsMs = Date.parse(booking.startsAt);
  const scheduledMs = startsMs - 24 * 60 * 60 * 1000;
  if (!Number.isFinite(startsMs) || scheduledMs <= Date.now()) {
    booking.smsReminderStatus = 'skipped_past';
    booking.smsReminderScheduledAt = undefined;
    return null;
  }
  const log: SmsReminderLog = {
    id: `sms-${crypto.randomUUID().slice(0, 8)}`,
    providerId: provider.id,
    bookingId: booking.id,
    customerName: booking.customerName,
    recipientMobile: mobile,
    serviceTitle: booking.serviceTitle,
    staffName: booking.staffName,
    bookingDate: booking.date,
    bookingTime: booking.startTime,
    message: renderSmsReminderText(provider, booking),
    scheduledFor: new Date(scheduledMs).toISOString(),
    status: 'scheduled',
    trigger: 'auto_24h',
    channel: isSmsGatewayConfigured() ? 'sms_gateway' : 'sandbox_log',
    createdAt: new Date().toISOString(),
  };
  store.data.smsReminders.unshift(log);
  booking.smsReminderStatus = 'scheduled';
  booking.smsReminderScheduledAt = log.scheduledFor;
  return log;
}

async function sendSmsReminderNow(
  provider: ProviderProfile,
  booking: Booking,
  trigger: 'auto_24h' | 'manual',
  existingLog?: SmsReminderLog
) {
  const mobile = normalizeIranMobile(booking.customerMobile || '');
  if (!isValidIranMobile(mobile)) {
    return { ok: false as const, error: 'شماره موبایل معتبری برای این نوبت ثبت نشده است.' };
  }
  const message = renderSmsReminderText(provider, booking);
  const result = await dispatchSmsMessage(mobile, message);
  const nowIso = new Date().toISOString();

  let log = existingLog;
  if (log) {
    log.message = message;
    log.recipientMobile = mobile;
    log.staffName = booking.staffName;
    log.status = result.status;
    log.channel = result.channel;
    log.errorMessage = result.errorMessage;
    if (result.ok) log.sentAt = nowIso;
  } else {
    log = {
      id: `sms-${crypto.randomUUID().slice(0, 8)}`,
      providerId: provider.id,
      bookingId: booking.id,
      customerName: booking.customerName,
      recipientMobile: mobile,
      serviceTitle: booking.serviceTitle,
      staffName: booking.staffName,
      bookingDate: booking.date,
      bookingTime: booking.startTime,
      message,
      scheduledFor: nowIso,
      sentAt: result.ok ? nowIso : undefined,
      status: result.status,
      trigger,
      channel: result.channel,
      errorMessage: result.errorMessage,
      createdAt: nowIso,
    };
    store.data.smsReminders.unshift(log);
  }

  booking.smsReminderStatus = result.status;
  if (result.ok) {
    booking.smsReminderSentAt = nowIso;
    const matchedUser = store.data.users.find(
      (u) => u.id === booking.customerId || normalizeIranMobile(u.mobile) === mobile
    );
    if (matchedUser) {
      addNotification({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: matchedUser.id,
        type: 'system',
        channelIdentity: 'ok',
        title: trigger === 'auto_24h' ? 'یادآوری نوبت فردا' : 'یادآوری نوبت از سوی سالن',
        body: message,
        createdAt: nowIso,
      });
    }
  }

  return { ok: true as const, log, result };
}

/** Auto-expire stale pending bookings (docs/01 §4.5) and trim data PER USER (never cross-user truncation). */
let loyaltyRefundHook: ((b: Booking) => void) | undefined;
function runMaintenance() {
  const nowMs = Date.now();
  const ttlMs = (store.data.settings.bookingPendingTtlHours || 12) * 3600_000;
  let changed = false;
  for (const b of store.data.bookings) {
    if (b.status === 'pending' && nowMs - Date.parse(b.createdAt) > ttlMs) {
      b.status = 'expired';
      refundBookingBenefits(b);
      loyaltyRefundHook?.(b);
      addNotification({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: b.customerId,
        type: 'booking.rejected',
        channelIdentity: 'no',
        title: 'درخواست نوبت منقضی شد',
        body: `${b.providerName} در مهلت مقرر به درخواست نوبت شما پاسخ نداد.`,
        createdAt: new Date().toISOString(),
      });
      changed = true;
    }
  }
  const state = runMaintenance as unknown as { last?: number };
  if (nowMs - (state.last || 0) > 10 * 60_000) {
    state.last = nowMs;
    const perUser = new Map<string, number>();
    const cutoff = nowMs - 90 * 86400_000;
    const before = store.data.notifications.length;
    store.data.notifications = store.data.notifications.filter((n) => {
      const c = (perUser.get(n.userId) || 0) + 1;
      perUser.set(n.userId, c);
      return c <= 200 && !(n.readAt && Date.parse(n.createdAt) < cutoff);
    });
    const smsCut = nowMs - 30 * 86400_000;
    store.data.smsReminders = store.data.smsReminders.filter((r) => r.status === 'scheduled' || Date.parse(r.createdAt) > smsCut);
    if (store.data.notifications.length !== before) changed = true;
  }
  if (changed) store.save();
}

let processingDueSms = false;
let smsSchedulerStarted = false;

async function processDueSmsReminders(providerIdFilter?: string) {
  if (processingDueSms) return { processed: 0, sent: 0, failed: 0, cancelled: 0 };
  processingDueSms = true;
  let processed = 0;
  let sent = 0;
  let failed = 0;
  let cancelled = 0;
  try {
    const nowMs = Date.now();
    const due = store.data.smsReminders.filter(
      (r) =>
        r.status === 'scheduled' &&
        Date.parse(r.scheduledFor) <= nowMs &&
        (!providerIdFilter || r.providerId === providerIdFilter)
    );
    for (const item of due) {
      const booking = store.data.bookings.find((b) => b.id === item.bookingId);
      const provider = store.data.providers.find((p) => p.id === item.providerId);
      if (!booking || !provider || (booking.status !== 'pending' && booking.status !== 'confirmed')) {
        item.status = 'cancelled';
        cancelled += 1;
        continue;
      }
      if (booking.smsReminderEnabled === false || provider.smsReminderEnabled === false) {
        item.status = 'cancelled';
        booking.smsReminderStatus = 'disabled';
        cancelled += 1;
        continue;
      }
      processed += 1;
      const out = await sendSmsReminderNow(provider, booking, 'auto_24h', item);
      if (out.ok && out.result.ok) sent += 1;
      else failed += 1;
    }
    if (processed > 0 || cancelled > 0) {
      store.save();
    }
  } finally {
    processingDueSms = false;
  }
  return { processed, sent, failed, cancelled };
}

const LOYALTY_REWARD_CATALOG = [
  {
    id: 'rw-150',
    title: '۱۵۰,۰۰۰ تومان کد تخفیف رزرو',
    subtitle: 'قابل اعمال روی تمامی خدمات زیبایی و کلینیکی',
    discountAmount: 150000,
    pointsCost: 200,
  },
  {
    id: 'rw-300',
    title: '۳۰۰,۰۰۰ تومان اعتبار ویژه آراسته',
    subtitle: 'ویژه خدمات پوست، مو و فیزیوتراپی',
    discountAmount: 300000,
    pointsCost: 350,
  },
  {
    id: 'rw-500',
    title: '۵۰۰,۰۰۰ تومان کد طلایی آراسته‌کلاب',
    subtitle: 'بالاترین تخفیف باشگاهی برای نوبت‌های تخصصی',
    discountAmount: 500000,
    pointsCost: 550,
  },
];

function getLoyaltyTierInfo(points: number): {
  tier: LoyaltyTier;
  tierLabel: string;
  nextTierLabel: string | null;
  nextTierMin: number | null;
  progressPct: number;
} {
  if (points >= 3000) {
    return { tier: 'diamond', tierLabel: 'الماس', nextTierLabel: null, nextTierMin: null, progressPct: 100 };
  }
  if (points >= 1500) {
    return {
      tier: 'gold',
      tierLabel: 'طلایی',
      nextTierLabel: 'الماس',
      nextTierMin: 3000,
      progressPct: Math.min(100, Math.round(((points - 1500) / 1500) * 100)),
    };
  }
  if (points >= 500) {
    return {
      tier: 'silver',
      tierLabel: 'نقره‌ای',
      nextTierLabel: 'طلایی',
      nextTierMin: 1500,
      progressPct: Math.min(100, Math.round(((points - 500) / 1000) * 100)),
    };
  }
  return {
    tier: 'bronze',
    tierLabel: 'برنزی',
    nextTierLabel: 'نقره‌ای',
    nextTierMin: 500,
    progressPct: Math.min(100, Math.round((points / 500) * 100)),
  };
}

function awardCustomerPoints(userId: string, points: number, reason: string, bookingId?: string): number {
  if (points <= 0) return 0;
  const user = store.data.users.find((u) => u.id === userId);
  if (!user) return 0;
  user.pointsBalance = (user.pointsBalance ?? 0) + points;
  store.data.pointTransactions.unshift({
    id: `ptx-${crypto.randomUUID().slice(0, 8)}`,
    userId: user.id,
    points,
    kind: 'earn',
    reason,
    bookingId,
    createdAt: new Date().toISOString(),
  });
  return points;
}

function awardLoyaltyMilestoneIfReached(customerId: string, provider: ProviderProfile, bookingId: string) {
  const completedCount = store.data.bookings.filter(
    (b) => b.providerId === provider.id && b.customerId === customerId && b.status === 'completed'
  ).length;
  if (![3, 5, 10].includes(completedCount)) return 0;
  const bonus = completedCount >= 10 ? 300 : 150;
  const awarded = awardCustomerPoints(
    customerId,
    bonus,
    `پاداش وفاداری ${completedCount}مین مراجعه در ${provider.displayName}`,
    bookingId
  );
  if (awarded > 0) {
    addNotification({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: customerId,
      type: 'system',
      channelIdentity: 'ok',
      title: `جشنواره وفاداری: +${awarded} امتیاز ویژه`,
      body: `تبریک! بابت ${completedCount}مین مراجعه شما به ${provider.displayName}، ${awarded} امتیاز ویژه به آراسته‌کلاب شما اضافه شد.`,
      createdAt: new Date().toISOString(),
    });
  }
  return awarded;
}

function ensureSalonClientForBooking(providerId: string, booking: Booking): SalonClient {
  const user = store.data.users.find(
    (u) => u.id === booking.customerId || (booking.customerMobile && u.mobile === booking.customerMobile)
  );
  const mobile = booking.customerMobile || user?.mobile || 'ثبت‌نشده';
  let client = store.data.salonClients.find(
    (c) =>
      c.providerId === providerId &&
      ((mobile !== 'ثبت‌نشده' && c.mobile === mobile) || c.name === booking.customerName)
  );
  if (!client) {
    client = {
      id: `cli-${crypto.randomUUID().slice(0, 8)}`,
      providerId,
      name: booking.customerName,
      mobile,
      avatarUrl: booking.customerAvatarUrl || user?.avatarUrl || getDefaultAvatarUrl(user?.gender),
      notes: booking.note || '',
      visitsCount: 0,
      totalSpent: 0,
      debtAmount: 0,
      loyaltyBalance: 0,
      noShowCount: 0,
      birthMonth: user?.birthMonth,
      birthDay: user?.birthDay,
      birthYear: user?.birthYear,
      lastVisitDate: booking.date,
    };
    store.data.salonClients.unshift(client);
  } else {
    if ((!client.mobile || client.mobile === 'ثبت‌نشده') && mobile !== 'ثبت‌نشده') {
      client.mobile = mobile;
    }
    if (!client.avatarUrl) {
      client.avatarUrl = booking.customerAvatarUrl || user?.avatarUrl || getDefaultAvatarUrl(user?.gender);
    }
    if (!client.birthMonth && user?.birthMonth && user?.birthDay) {
      client.birthMonth = user.birthMonth;
      client.birthDay = user.birthDay;
      client.birthYear = user.birthYear;
    }
  }
  return client;
}

function buildCustomerDossierForProvider(
  providerId: string,
  target: {
    customerId?: string;
    customerName: string;
    customerMobile?: string;
    customerAvatarUrl?: string;
    currentBookingId?: string;
  }
): CustomerDossier {
  const registeredUser = store.data.users.find(
    (u) =>
      (target.customerId && u.id === target.customerId) ||
      (target.customerMobile && u.mobile === target.customerMobile)
  );
  const mobile = target.customerMobile || registeredUser?.mobile || '';
  const crmClient = store.data.salonClients.find(
    (c) =>
      c.providerId === providerId &&
      ((mobile && mobile !== 'ثبت‌نشده' && c.mobile === mobile) || c.name === target.customerName)
  );
  const resolvedMobile = mobile || crmClient?.mobile || 'ثبت‌نشده';
  const avatarUrl =
    target.customerAvatarUrl ||
    registeredUser?.avatarUrl ||
    crmClient?.avatarUrl ||
    getDefaultAvatarUrl(registeredUser?.gender);
  const cityName = registeredUser
    ? store.data.cities.find((c) => c.id === registeredUser.cityId)?.name
    : undefined;

  const matchingBookings = store.data.bookings
    .filter((b) => {
      if (b.providerId !== providerId) return false;
      if (target.currentBookingId && b.id === target.currentBookingId) return false;
      if (registeredUser && b.customerId === registeredUser.id) return true;
      if (target.customerId && b.customerId === target.customerId) return true;
      if (resolvedMobile !== 'ثبت‌نشده' && b.customerMobile === resolvedMobile) return true;
      return b.customerName === target.customerName;
    })
    .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`));

  const effectivePastVisits = matchingBookings.filter((b) => b.status === 'completed' || b.status === 'confirmed');
  const visitsCount = Math.max(crmClient?.visitsCount || 0, effectivePastVisits.length);
  const bookingsSpent = matchingBookings
    .filter((b) => b.status === 'completed')
    .reduce((acc, b) => acc + b.priceSnapshot, 0);
  const totalSpent = Math.max(crmClient?.totalSpent || 0, bookingsSpent);

  const serviceFreq = new Map<string, number>();
  for (const b of matchingBookings.filter((m) => m.status !== 'cancelled' && m.status !== 'rejected')) {
    serviceFreq.set(b.serviceTitle, (serviceFreq.get(b.serviceTitle) || 0) + 1);
  }
  const favoriteServices = Array.from(serviceFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([title]) => title);

  const clubPoints = registeredUser?.pointsBalance ?? 0;
  const tierInfo = getLoyaltyTierInfo(clubPoints);
  const vipRankLabel =
    visitsCount >= 4 || totalSpent >= 4000000
      ? 'مشتری VIP وفادار'
      : visitsCount >= 2
      ? 'مراجعه‌کننده منظم'
      : matchingBookings.length >= 1
      ? 'مشتری بازگشتی'
      : 'اولین مراجعه به مرکز';

  const activePackages = store.data.clientPackages.filter(
    (pk) =>
      pk.providerId === providerId &&
      pk.status === 'active' &&
      ((crmClient && pk.clientId === crmClient.id) ||
        (resolvedMobile !== 'ثبت‌نشده' && pk.clientMobile === resolvedMobile) ||
        pk.clientName === target.customerName)
  );

  const nowMs = Date.now();
  const activeVipOffers = store.data.providerCustomerOffers.filter(
    (o) =>
      o.providerId === providerId &&
      o.status === 'active' &&
      new Date(o.expiresAt).getTime() > nowMs &&
      ((registeredUser && o.customerUserId === registeredUser.id) ||
        (resolvedMobile !== 'ثبت‌نشده' && o.clientMobile === resolvedMobile) ||
        o.clientName === target.customerName)
  );

  return {
    customerId: registeredUser?.id || target.customerId || crmClient?.id || 'guest',
    name: target.customerName,
    avatarUrl,
    mobile: resolvedMobile,
    gender: registeredUser?.gender,
    cityName,
    profileVerified: Boolean(registeredUser?.profileVerified),
    clubPoints,
    clubTierLabel: tierInfo.tierLabel,
    vipRankLabel,
    visitsCount,
    totalSpent,
    loyaltyBalance: crmClient?.loyaltyBalance || 0,
    debtAmount: crmClient?.debtAmount || 0,
    noShowCount: crmClient?.noShowCount || 0,
    favoriteServices,
    crmClientId: crmClient?.id,
    crmNotes: crmClient?.notes,
    nextRecallDate: crmClient?.nextRecallDate,
    history: matchingBookings.map((b) => ({
      bookingId: b.id,
      date: b.date,
      startTime: b.startTime,
      serviceTitle: b.serviceTitle,
      status: b.status,
      priceSnapshot: b.priceSnapshot,
      staffName: b.staffName,
      internalNote: b.internalNote,
    })),
    activePackages,
    activeVipOffers,
  };
}

function getEffectiveViewerGender(req: AuthedRequest): Gender | null {
  if (req.user) {
    return req.user.gender;
  }
  const headerGender = req.header('x-audience-view');
  if (headerGender === 'female' || headerGender === 'male') {
    return headerGender;
  }
  return null;
}

function toPublicProviderCard(
  p: ProviderProfile,
  viewerGender: Gender,
  userLoc?: { lat: number; lng: number },
  sponsoredCampaign?: AdCampaign
): PublicProviderCard | null {
  const visibleServices = store.data.services.filter(
    (s) => s.providerId === p.id && s.isActive && isServiceVisibleToGender(s.audience, viewerGender)
  );
  if (visibleServices.length === 0) return null;

  const isMobileOnly = p.type === 'individual' && p.locationPublicFuzzM > 0;
  const publicLoc = isMobileOnly ? deterministicFuzzLocation(p.id, p.location, p.locationPublicFuzzM) : p.location;
  const distanceM = userLoc ? Math.round(haversineDistanceM(userLoc, p.location)) : undefined;
  const supportsAtCustomer =
    Boolean(p.serviceArea?.isActive) &&
    visibleServices.some((s) => s.deliveryMode === 'at_customer' || s.deliveryMode === 'both');

  let travelFeeEstimate: number | undefined;
  if (supportsAtCustomer && userLoc && p.serviceArea) {
    const cov = doesServiceAreaCover(p.serviceArea, userLoc);
    if (cov.covered) travelFeeEstimate = cov.travelFee;
  }

  const visibleServiceIds = new Set(visibleServices.map((s) => s.id));
  const publicStaff = sortStaffByRating(
    store.data.staff.filter(
      (st) =>
        st.providerId === p.id &&
        st.isActive &&
        st.staffRole !== 'support' &&
        (!st.serviceIds || st.serviceIds.length === 0 || st.serviceIds.some((sid) => visibleServiceIds.has(sid)))
    )
  ).map(toPublicStaffMember);

  const engagement = store.data.providerEngagement.find((item) => item.providerId === p.id);
  const activeLinks = Array.isArray(p.links) ? p.links.filter((l) => l.isActive) : [];

  return {
    id: p.id,
    slug: p.slug,
    type: p.type,
    displayName: p.displayName,
    bio: p.bio,
    avatarUrl: p.avatarUrl,
    coverUrl: p.coverUrl,
    yearsExperience: p.yearsExperience,
    licenseNo: p.licenseNo,
    medicalCouncilNo: p.maxRiskTier === 3 ? p.medicalCouncilNo : undefined,
    establishedYear: p.establishedYear,
    cityId: p.cityId,
    neighborhood: p.neighborhood,
    address: isMobileOnly ? undefined : p.address,
    location: publicLoc,
    isFuzzyLocation: isMobileOnly,
    verificationStatus: p.verificationStatus,
    maxRiskTier: p.maxRiskTier,
    cancelPolicyHours: p.cancelPolicyHours,
    cashbackPct: p.cashbackPct,
    ratingAvg: p.ratingAvg,
    ratingCount: p.ratingCount,
    completedBookings: p.completedBookings,
    repeatClientPct: p.repeatClientPct,
    responseTimeMin: p.responseTimeMin,
    galleryUrls: p.galleryUrls,
    highlights: p.highlights,
    distanceM,
    supportsAtCustomer,
    travelFeeEstimate,
    isSponsored: Boolean(sponsoredCampaign),
    campaignId: sponsoredCampaign?.id,
    services: visibleServices,
    links: activeLinks,
    staffCount: publicStaff.length,
    staff: publicStaff,
    stampCard: p.stampCard?.enabled ? p.stampCard : undefined,
    engagement: engagement
      ? {
          shareCount: engagement.shareCount,
          reachCount: engagement.reachCount,
          viewCount: engagement.viewCount,
          watchTimeSeconds: engagement.watchTimeSeconds,
        }
      : { shareCount: 0, reachCount: 0, viewCount: 0, watchTimeSeconds: 0 },
  };
}

function recordProviderEngagement(providerId: string, event: 'view' | 'share' | 'watch', watchSeconds = 0): void {
  const now = new Date().toISOString();
  const row = store.data.providerEngagement.find((item) => item.providerId === providerId);
  const target = row || {
    id: `pe-${crypto.randomUUID().slice(0, 8)}`,
    providerId,
    shareCount: 0,
    reachCount: 0,
    viewCount: 0,
    watchTimeSeconds: 0,
    updatedAt: now,
  };
  if (!row) store.data.providerEngagement.push(target);
  if (event === 'view') target.viewCount += 1;
  if (event === 'share') {
    target.shareCount += 1;
    target.reachCount += 1;
  }
  if (event === 'watch') target.watchTimeSeconds += Math.min(1800, Math.max(0, Math.round(watchSeconds)));
  target.updatedAt = now;
  store.save();
}

const PRIVILEGED_PLATFORM_ROLES: readonly UserRole[] = ['admin', 'support', 'finance', 'content_editor'];

const PAYROLL_KIND_META: Record<PayrollLedgerKind, { category: string; titlePrefix: string }> = {
  salary: { category: 'پرداخت حقوق ثابت پرسنل', titlePrefix: 'پرداخت حقوق ثابت' },
  commission: { category: 'پرداخت پورسانت پرسنل', titlePrefix: 'پرداخت پورسانت' },
  advance: { category: 'مساعده پرسنل', titlePrefix: 'پرداخت مساعده' },
  bonus: { category: 'پاداش پرسنل', titlePrefix: 'پرداخت پاداش' },
  settlement: { category: 'تسویه حقوق و پورسانت پرسنل', titlePrefix: 'تسویه کامل حقوق و پورسانت' },
};

const MAX_MONETARY_AMOUNT = 50_000_000_000;

function isSafeJmonth(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(val.trim());
}

function ymdToJmonth(ymd: string): string {
  const { jy, jm } = ymdToJalali(ymd);
  return `${jy}-${String(jm).padStart(2, '0')}`;
}

function getProviderForOwner(user: User): ProviderProfile | undefined {
  return (
    store.data.providers.find((p) => p.ownerUserId === user.id) ||
    (!config.isProd && user.roles.includes('admin') ? store.data.providers[0] : undefined)
  );
}

function getActiveServiceStaffForUser(user: User): { staff: ProviderStaff; provider: ProviderProfile } | undefined {
  const userMobile = normalizeIranMobile(user.mobile);
  const staff = store.data.staff.find(
    (st) =>
      st.isActive &&
      st.staffRole !== 'support' &&
      (st.linkedUserId === user.id || (Boolean(st.mobile) && normalizeIranMobile(st.mobile) === userMobile))
  );
  if (!staff) return undefined;
  const provider = store.data.providers.find((p) => p.id === staff.providerId);
  if (!provider) return undefined;
  return { staff, provider };
}

function revokeStaffRoleIfUnused(userId: string | undefined, excludeStaffId?: string) {
  if (!userId) return;
  const stillLinked = store.data.staff.some(
    (st) => st.id !== excludeStaffId && st.isActive && st.staffRole !== 'support' && st.linkedUserId === userId
  );
  if (stillLinked) return;
  const usr = store.data.users.find((u) => u.id === userId);
  if (!usr || !usr.roles.includes('provider_staff')) return;
  usr.roles = usr.roles.filter((r) => r !== 'provider_staff');
  if (usr.roles.length === 0) usr.roles = ['customer'];
}

function validateAndSyncStaffAccount(opts: {
  memberId: string;
  name: string;
  avatarUrl?: string;
  staffRole: StaffRoleType;
  isActive: boolean;
  provider: ProviderProfile;
  rawMobile: unknown;
  mobileProvided: boolean;
  currentMobile?: string;
  prevLinkedUserId?: string;
}):
  | { ok: true; mobile?: string; linkedUserId?: string; apply: () => void }
  | { ok: false; status: number; code: string; message: string } {
  const effectiveRaw = opts.mobileProvided ? opts.rawMobile : opts.currentMobile ?? '';
  const trimmed = String(effectiveRaw ?? '').trim();
  const normalized = trimmed ? normalizeIranMobile(trimmed) : '';

  if (trimmed && !isValidIranMobile(normalized)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_MOBILE',
      message: 'شماره موبایل پرسنل باید ۱۱ رقم و با پیش‌شماره ۰۹ باشد.',
    };
  }

  // Support staff, inactive staff, or cleared mobile never hold a linked specialist self-profile
  if (!normalized || opts.staffRole === 'support' || !opts.isActive) {
    if (normalized) {
      const dupActive = store.data.staff.find(
        (st) =>
          st.id !== opts.memberId &&
          st.isActive &&
          st.mobile &&
          normalizeIranMobile(st.mobile) === normalized &&
          opts.isActive
      );
      if (dupActive) {
        return {
          ok: false,
          status: 409,
          code: 'MOBILE_ALREADY_USED',
          message: 'این شماره موبایل قبلاً برای همکار فعال دیگری ثبت شده است.',
        };
      }
    }
    return {
      ok: true,
      mobile: normalized || undefined,
      linkedUserId: undefined,
      apply: () => {
        revokeStaffRoleIfUnused(opts.prevLinkedUserId, opts.memberId);
      },
    };
  }

  const dupStaff = store.data.staff.find(
    (st) => st.id !== opts.memberId && st.isActive && st.mobile && normalizeIranMobile(st.mobile) === normalized
  );
  if (dupStaff) {
    return {
      ok: false,
      status: 409,
      code: 'MOBILE_ALREADY_USED',
      message: 'این شماره موبایل قبلاً به همکار دیگری اختصاص داده شده است.',
    };
  }

  const existingUser = store.data.users.find((u) => normalizeIranMobile(u.mobile) === normalized);
  if (existingUser) {
    if (existingUser.roles.some((r) => PRIVILEGED_PLATFORM_ROLES.includes(r))) {
      return {
        ok: false,
        status: 409,
        code: 'MOBILE_RESERVED',
        message: 'این شماره موبایل متعلق به حساب مدیریتی است و قابل اتصال به پروفایل متخصص نیست.',
      };
    }
    if (existingUser.roles.includes('provider_owner') && opts.provider.ownerUserId !== existingUser.id) {
      return {
        ok: false,
        status: 409,
        code: 'MOBILE_RESERVED',
        message: 'این شماره موبایل متعلق به مدیر یک مرکز دیگر است.',
      };
    }
    return {
      ok: true,
      mobile: normalized,
      linkedUserId: existingUser.id,
      apply: () => {
        if (!existingUser.roles.includes('provider_staff')) {
          existingUser.roles = [...existingUser.roles, 'provider_staff'];
        }
        if (opts.prevLinkedUserId && opts.prevLinkedUserId !== existingUser.id) {
          revokeStaffRoleIfUnused(opts.prevLinkedUserId, opts.memberId);
        }
      },
    };
  }

  const parts = opts.name.trim().split(/\s+/);
  const firstName = parts[0] || 'متخصص';
  const lastName = parts.slice(1).join(' ');
  const newUserId = `u-${crypto.randomUUID().slice(0, 8)}`;
  return {
    ok: true,
    mobile: normalized,
    linkedUserId: newUserId,
    apply: () => {
      store.data.users.push({
        id: newUserId,
        mobile: normalized,
        firstName,
        lastName,
        gender: 'female',
        cityId: opts.provider.cityId || 1,
        roles: ['provider_staff', 'customer'],
        profileVerified: true,
        status: 'active',
        avatarUrl: opts.avatarUrl || '/avatars/avatar-f-1.svg',
        pointsBalance: 0,
        createdAt: new Date().toISOString(),
      });
      if (opts.prevLinkedUserId && opts.prevLinkedUserId !== newUserId) {
        revokeStaffRoleIfUnused(opts.prevLinkedUserId, opts.memberId);
      }
    },
  };
}

function toStaffInventoryItem(item: InventoryItem): StaffInventoryItem {
  return {
    id: item.id,
    name: item.name,
    category: item.category,
    unit: item.unit,
    stock: item.stock,
    minThreshold: item.minThreshold,
    isLow: item.stock <= item.minThreshold,
  };
}

function toStaffInventoryMovement(m: InventoryMovement): StaffInventoryMovement {
  return {
    id: m.id,
    itemId: m.itemId,
    itemName: m.itemName,
    unit: m.unit,
    type: m.type,
    delta: m.delta,
    stockAfter: m.stockAfter,
    bookingId: m.bookingId,
    note: m.note,
    date: m.date,
    createdAt: m.createdAt,
  };
}

function applyInventoryMovement(opts: {
  provider: ProviderProfile;
  item: InventoryItem;
  type: InventoryMovementType;
  qty?: number;
  newStock?: number;
  unitCost?: number;
  staff?: ProviderStaff;
  bookingId?: string;
  recordExpense?: boolean;
  method?: PaymentMethod;
  note?: string;
  actor: User;
  actorRole: 'owner' | 'staff' | 'admin';
}):
  | { ok: true; item: InventoryItem; movement: InventoryMovement; ledgerEntry?: LedgerEntry; lowStockTriggered: boolean }
  | { ok: false; status: number; code: string; message: string } {
  const { provider, item, type } = opts;
  const stockBefore = item.stock;
  let stockAfter = stockBefore;
  let delta = 0;

  if (type === 'adjustment') {
    const rawNew = Number(opts.newStock);
    if (!Number.isFinite(rawNew) || !Number.isInteger(rawNew) || rawNew < 0 || rawNew > 100_000) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_QUANTITY',
        message: 'مقدار موجودی انبارگردانی باید عدد صحیح بین ۰ تا ۱۰۰٬۰۰۰ باشد.',
      };
    }
    stockAfter = rawNew;
    delta = stockAfter - stockBefore;
  } else {
    const rawQty = Number(opts.qty);
    if (!Number.isFinite(rawQty) || !Number.isInteger(rawQty) || rawQty < 1 || rawQty > 10_000) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_QUANTITY',
        message: 'تعداد باید عدد صحیح مثبت بین ۱ تا ۱۰٬۰۰۰ باشد.',
      };
    }
    if (type === 'consume' || type === 'waste') {
      if (rawQty > stockBefore) {
        return {
          ok: false,
          status: 409,
          code: 'INSUFFICIENT_STOCK',
          message: `موجودی «${item.name}» کافی نیست (موجودی فعلی: ${toFaDigits(stockBefore)} ${item.unit}).`,
        };
      }
      delta = -rawQty;
      stockAfter = stockBefore - rawQty;
    } else {
      delta = rawQty;
      stockAfter = stockBefore + rawQty;
    }
  }

  if (type === 'restock' && opts.unitCost !== undefined && opts.unitCost !== null && String(opts.unitCost) !== '') {
    const parsedCost = Number(opts.unitCost);
    if (Number.isFinite(parsedCost) && parsedCost >= 0 && parsedCost <= MAX_MONETARY_AMOUNT) {
      item.unitCost = Math.round(parsedCost);
    }
  }

  const effectiveUnitCost = Math.max(0, Math.round(item.unitCost || 0));
  const totalCost = Math.abs(delta) * effectiveUnitCost;
  const nowIso = new Date().toISOString();
  const todayYmd = getTehranTodayYmd();
  const movId = `imv-${crypto.randomUUID().slice(0, 8)}`;
  const cleanNote = opts.note ? sanitizeText(opts.note, 220) : undefined;

  let ledgerEntry: LedgerEntry | undefined;
  if (type === 'restock' && opts.recordExpense && totalCost > 0) {
    const payMethod: PaymentMethod = ['pos', 'cash', 'card_transfer'].includes(opts.method || '')
      ? (opts.method as PaymentMethod)
      : 'pos';
    ledgerEntry = {
      id: `ldg-${crypto.randomUUID().slice(0, 8)}`,
      providerId: provider.id,
      kind: 'expense',
      category: 'مواد مصرفی و کلینیک',
      title: `خرید انبار: ${toFaDigits(Math.abs(delta))} ${item.unit} ${item.name}`,
      amount: totalCost,
      method: payMethod,
      date: todayYmd,
      jmonth: ymdToJmonth(todayYmd),
      note: cleanNote,
      inventoryMovementId: movId,
      createdAt: nowIso,
    };
    store.data.ledger.unshift(ledgerEntry);
  }

  const actorName = `${opts.actor.firstName} ${opts.actor.lastName}`.trim() || opts.actor.mobile;
  const movement: InventoryMovement = {
    id: movId,
    providerId: provider.id,
    itemId: item.id,
    itemName: item.name,
    unit: item.unit,
    type,
    delta,
    stockBefore,
    stockAfter,
    unitCost: effectiveUnitCost,
    totalCost,
    staffId: opts.staff?.id,
    staffName: opts.staff?.name,
    bookingId: opts.bookingId,
    ledgerEntryId: ledgerEntry?.id,
    recordedByUserId: opts.actor.id,
    recordedByName: actorName,
    recordedByRole: opts.actorRole,
    note: cleanNote,
    date: todayYmd,
    createdAt: nowIso,
  };

  item.stock = stockAfter;
  item.updatedAt = nowIso;
  if (!Array.isArray(store.data.inventoryMovements)) store.data.inventoryMovements = [];
  store.data.inventoryMovements.unshift(movement);

  let lowStockTriggered = false;
  if (delta < 0 && stockAfter <= item.minThreshold) {
    lowStockTriggered = true;
    const isOut = stockAfter === 0;
    const byText = opts.staff
      ? `برداشت ${toFaDigits(Math.abs(delta))} ${item.unit} توسط ${opts.staff.name}`
      : `ثبت خروج ${toFaDigits(Math.abs(delta))} ${item.unit}`;
    addNotification({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: provider.ownerUserId,
      type: 'system',
      channelIdentity: isOut ? 'no' : 'info',
      title: isOut ? 'اتمام موجودی انبار' : 'هشدار کمبود موجودی انبار',
      body: `موجودی «${item.name}» پس از ${byText} به ${toFaDigits(stockAfter)} ${item.unit} رسید (حداقل مجاز: ${toFaDigits(item.minThreshold)} ${item.unit}).`,
      createdAt: nowIso,
    });
  }

  return { ok: true, item, movement, ledgerEntry, lowStockTriggered };
}

function computeSalonAccountingReport(
  providerId: string,
  rawJmonth?: unknown,
  rawScope?: unknown
): AccountingReportResponse {
  const todayJ = getTehranTodayJalali();
  const jmonth = isSafeJmonth(rawJmonth) ? rawJmonth.trim() : todayJ.jmonth;
  const scope: 'month' | 'all' = rawScope === 'all' ? 'all' : 'month';
  const periodLabel = scope === 'all' ? 'کل دوره فعالیت' : formatJalaliMonthTitle(jmonth);

  const allProviderStaff = sortStaffByRating(store.data.staff.filter((st) => st.providerId === providerId));
  const allProviderLedger = store.data.ledger.filter((l) => l.providerId === providerId);
  const allProviderBookings = store.data.bookings.filter((b) => b.providerId === providerId);
  const allProviderMovements = (store.data.inventoryMovements || []).filter((m) => m.providerId === providerId);
  const allProviderAdjustments = (store.data.payrollAdjustments || []).filter((a) => a.providerId === providerId);
  const allProviderInventory = store.data.inventory.filter((i) => i.providerId === providerId);
  const allProviderClients = store.data.salonClients.filter((c) => c.providerId === providerId);

  const entryJmonth = (l: LedgerEntry) => (l.jmonth && isSafeJmonth(l.jmonth) ? l.jmonth : ymdToJmonth(l.date));
  const scopedLedger = scope === 'all' ? allProviderLedger : allProviderLedger.filter((l) => entryJmonth(l) === jmonth);
  const scopedMovements =
    scope === 'all' ? allProviderMovements : allProviderMovements.filter((m) => ymdToJmonth(m.date) === jmonth);

  const collectedIncome = scopedLedger
    .filter((l) => l.kind === 'income' && l.method !== 'credit')
    .reduce((s, l) => s + l.amount, 0);
  const creditIncome = scopedLedger
    .filter((l) => l.kind === 'income' && l.method === 'credit')
    .reduce((s, l) => s + l.amount, 0);
  const grossIncome = collectedIncome + creditIncome;
  const recordedExpense = scopedLedger.filter((l) => l.kind === 'expense').reduce((s, l) => s + l.amount, 0);
  const cashNet = collectedIncome - recordedExpense;

  const groupCategories = (entries: LedgerEntry[]): AccountingCategoryBreakdown[] => {
    const map = new Map<string, { count: number; amount: number }>();
    for (const l of entries) {
      const key = l.category || 'سایر';
      const cur = map.get(key) || { count: 0, amount: 0 };
      cur.count += 1;
      cur.amount += l.amount;
      map.set(key, cur);
    }
    return Array.from(map.entries())
      .map(([category, v]) => ({ category, count: v.count, amount: v.amount }))
      .sort((a, b) => b.amount - a.amount);
  };

  const incomeByCategory = groupCategories(scopedLedger.filter((l) => l.kind === 'income'));
  const expenseByCategory = groupCategories(scopedLedger.filter((l) => l.kind === 'expense'));

  const methodOrder: PaymentMethod[] = ['pos', 'card_transfer', 'cash', 'credit'];
  const paymentMethods = methodOrder.map((method) => {
    const matched = scopedLedger.filter((l) => l.kind === 'income' && l.method === method);
    return { method, count: matched.length, amount: matched.reduce((s, l) => s + l.amount, 0) };
  });

  // Payroll is always computed for the selected Jalali month so fixed salaries stay exact
  const monthLedger = allProviderLedger.filter((l) => entryJmonth(l) === jmonth);
  const monthBookings = allProviderBookings.filter((b) => ymdToJmonth(b.date) === jmonth);
  const monthMovements = allProviderMovements.filter((m) => ymdToJmonth(m.date) === jmonth);
  const monthAdjustments = allProviderAdjustments.filter((a) => a.jmonth === jmonth);

  const isPayrollExpense = (l: LedgerEntry) =>
    l.kind === 'expense' &&
    (Boolean(l.payrollKind) ||
      l.category === 'پرداخت پورسانت پرسنل' ||
      l.category === 'پرداخت حقوق ثابت پرسنل' ||
      l.category === 'مساعده پرسنل' ||
      l.category === 'پاداش پرسنل' ||
      l.category === 'تسویه حقوق و پورسانت پرسنل');

  const payrollRows: StaffPayrollRow[] = allProviderStaff.map((st) => {
    const staffRole: StaffRoleType = st.staffRole === 'support' ? 'support' : 'service';
    const employmentType: StaffEmploymentType = st.employmentType === 'freelance' ? 'freelance' : 'in_house';
    const compensationType: StaffCompensationType =
      st.compensationType === 'fixed' ||
      st.compensationType === 'fixed_plus_commission' ||
      st.compensationType === 'commission'
        ? st.compensationType
        : 'commission';
    const rawBaseSalary = compensationType === 'commission' ? 0 : Math.max(0, Math.round(st.baseSalary || 0));
    const commissionPct =
      compensationType === 'fixed' || staffRole === 'support' ? 0 : Math.min(90, Math.max(0, Number(st.commissionPct || 0)));

    const stMonthBookings = monthBookings.filter((b) => b.staffId === st.id);
    const completedBookings = stMonthBookings.filter((b) => b.status === 'completed' || b.paymentStatus === 'paid');
    const upcomingBookingsCount = allProviderBookings.filter(
      (b) => b.staffId === st.id && (b.status === 'pending' || b.status === 'confirmed') && b.date >= todayJ.ymd
    ).length;
    const workedMinutes = completedBookings.reduce(
      (sum, b) => sum + Math.max(15, toMinutes(b.endTime) - toMinutes(b.startTime)),
      0
    );

    const serviceRevenue = monthLedger
      .filter((l) => l.kind === 'income' && l.staffId === st.id && l.method !== 'credit')
      .reduce((sum, l) => sum + l.amount, 0);

    const adjustments = monthAdjustments.filter((a) => a.staffId === st.id);
    const bonuses = adjustments.filter((a) => a.kind === 'bonus').reduce((s, a) => s + a.amount, 0);
    const deductions = adjustments.filter((a) => a.kind === 'deduction').reduce((s, a) => s + a.amount, 0);

    const payments = monthLedger.filter((l) => l.staffId === st.id && isPayrollExpense(l));
    const paidSalary = payments
      .filter((l) => l.payrollKind === 'salary' || l.category === 'پرداخت حقوق ثابت پرسنل')
      .reduce((s, l) => s + l.amount, 0);
    const paidCommission = payments
      .filter(
        (l) =>
          l.payrollKind === 'commission' ||
          l.payrollKind === 'settlement' ||
          l.category === 'پرداخت پورسانت پرسنل' ||
          l.category === 'تسویه حقوق و پورسانت پرسنل'
      )
      .reduce((s, l) => s + l.amount, 0);
    const advances = payments
      .filter((l) => l.payrollKind === 'advance' || l.category === 'مساعده پرسنل')
      .reduce((s, l) => s + l.amount, 0);
    const paidTotal = payments.reduce((s, l) => s + l.amount, 0);

    const withdrawals = monthMovements.filter(
      (m) => m.staffId === st.id && (m.type === 'consume' || m.type === 'waste')
    );
    const inventoryWithdrawalsCount = withdrawals.length;
    const inventoryConsumableCost = withdrawals.reduce((s, m) => s + Math.abs(m.totalCost || 0), 0);

    const hadActivity =
      completedBookings.length > 0 ||
      serviceRevenue > 0 ||
      adjustments.length > 0 ||
      payments.length > 0 ||
      withdrawals.length > 0;
    const baseSalary = st.isActive || hadActivity ? rawBaseSalary : 0;
    const earnedCommission = Math.round((serviceRevenue * commissionPct) / 100);
    const grossEntitlement = baseSalary + earnedCommission + bonuses;
    const netPayable = Math.max(0, grossEntitlement - deductions);
    const pendingAmount = Math.max(0, netPayable - paidTotal);
    const hasSelfProfile = Boolean(st.isActive && staffRole === 'service' && st.linkedUserId);
    const salonNetContribution =
      staffRole === 'service' ? serviceRevenue - netPayable - inventoryConsumableCost : -netPayable;

    return {
      staffId: st.id,
      name: st.name,
      title: st.title,
      avatarUrl: st.avatarUrl,
      isActive: st.isActive,
      staffRole,
      employmentType,
      compensationType,
      hasSelfProfile,
      mobile: st.mobile,
      baseSalary,
      commissionPct,
      completedBookingsCount: completedBookings.length,
      upcomingBookingsCount,
      workedMinutes,
      ratingAvg: Number((st.ratingAvg ?? 4.8).toFixed(1)),
      ratingCount: st.ratingCount ?? 0,
      serviceRevenue,
      earnedCommission,
      bonuses,
      deductions,
      advances,
      grossEntitlement,
      netPayable,
      paidSalary,
      paidCommission,
      paidTotal,
      pendingAmount,
      inventoryWithdrawalsCount,
      inventoryConsumableCost,
      salonNetContribution,
      adjustments,
      payments,
    };
  });

  const serviceStaffPerformance = payrollRows
    .filter((r) => r.staffRole === 'service')
    .sort(
      (a, b) =>
        b.serviceRevenue - a.serviceRevenue ||
        b.completedBookingsCount - a.completedBookingsCount ||
        b.ratingAvg - a.ratingAvg
    );
  const supportStaffPayroll = payrollRows.filter((r) => r.staffRole === 'support');

  const totalPayrollNetPayable = payrollRows.reduce((s, r) => s + r.netPayable, 0);
  const totalPayrollPaid = payrollRows.reduce((s, r) => s + r.paidTotal, 0);
  const totalPayrollPending = payrollRows.reduce((s, r) => s + r.pendingAmount, 0);
  const operatingNetAfterPayroll = cashNet - totalPayrollPending;
  const profitMarginPct = collectedIncome > 0 ? Math.round((operatingNetAfterPayroll / collectedIncome) * 100) : 0;

  const outMovements = scopedMovements.filter((m) => m.type === 'consume' || m.type === 'waste');
  const consumablesUsedCost = outMovements.reduce((s, m) => s + Math.abs(m.totalCost || 0), 0);
  const inventoryStockValue = allProviderInventory.reduce(
    (s, i) => s + Math.max(0, i.stock) * Math.max(0, i.unitCost),
    0
  );
  const totalCustomerDebt = allProviderClients.reduce((s, c) => s + Math.max(0, c.debtAmount || 0), 0);

  const byStaffMap = new Map<
    string,
    { staffId: string; staffName: string; withdrawalsCount: number; totalUnits: number; totalCost: number }
  >();
  for (const m of outMovements) {
    const key = m.staffId || 'salon-general';
    const cur = byStaffMap.get(key) || {
      staffId: key,
      staffName: m.staffName || 'مصرف عمومی سالن',
      withdrawalsCount: 0,
      totalUnits: 0,
      totalCost: 0,
    };
    cur.withdrawalsCount += 1;
    cur.totalUnits += Math.abs(m.delta);
    cur.totalCost += Math.abs(m.totalCost || 0);
    byStaffMap.set(key, cur);
  }
  const inventoryConsumptionByStaff = Array.from(byStaffMap.values()).sort(
    (a, b) => b.totalCost - a.totalCost || b.totalUnits - a.totalUnits
  );

  const byItemMap = new Map<
    string,
    { itemId: string; itemName: string; unit: string; totalQty: number; totalCost: number }
  >();
  for (const m of outMovements) {
    const cur = byItemMap.get(m.itemId) || {
      itemId: m.itemId,
      itemName: m.itemName,
      unit: m.unit,
      totalQty: 0,
      totalCost: 0,
    };
    cur.totalQty += Math.abs(m.delta);
    cur.totalCost += Math.abs(m.totalCost || 0);
    byItemMap.set(m.itemId, cur);
  }
  const inventoryConsumptionByItem = Array.from(byItemMap.values()).sort(
    (a, b) => b.totalCost - a.totalCost || b.totalQty - a.totalQty
  );

  return {
    jmonth,
    periodLabel,
    scope,
    totals: {
      collectedIncome,
      creditIncome,
      grossIncome,
      recordedExpense,
      cashNet,
      totalPayrollNetPayable,
      totalPayrollPaid,
      totalPayrollPending,
      operatingNetAfterPayroll,
      profitMarginPct,
      consumablesUsedCost,
      inventoryStockValue,
      totalCustomerDebt,
    },
    incomeByCategory,
    expenseByCategory,
    paymentMethods,
    payrollRows,
    serviceStaffPerformance,
    supportStaffPayroll,
    ledger: scopedLedger,
    inventoryConsumptionByStaff,
    inventoryConsumptionByItem,
  };
}

function requireAuth(allowedRoles?: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const areq = req as AuthedRequest;
    if (!areq.user) {
      return sendError(res, 401, 'UNAUTHORIZED', 'برای انجام این عملیات باید وارد حساب کاربری خود شوید.', areq.requestId);
    }
    if (allowedRoles && allowedRoles.length > 0) {
      const hasRole = areq.user.roles.some((r) => allowedRoles.includes(r));
      if (!hasRole) {
        return sendError(res, 403, 'FORBIDDEN', 'شما دسترسی لازم برای این بخش را ندارید.', areq.requestId);
      }
    }
    next();
  };
}

export function createApiRouter() {
  const router = express.Router();

  // In-memory live request telemetry for Admin Studio observability
  const telemetry = {
    totalRequests: 0,
    errorRequests: 0,
    clientErrors: 0,
    statusBuckets: { ok: 0, redirect: 0, clientErr: 0, serverErr: 0 },
    recentRequests: [] as { latencyMs: number; statusCode: number; path: string; method: string; at: string }[],
    routes: new Map<string, { count: number; totalLatencyMs: number; errors: number }>(),
  };
  const clientErrRateWindow = new Map<string, number[]>();
  const searchCache = new Map<string, { exp: number; rev: number; body: unknown }>();
  const homeCache = new Map<string, { exp: number; rev: string; body: unknown }>();
  // Public catalog responses are immutable between admin mutations. Keep the
  // serialized bytes hot so a burst does not make every request stringify the
  // same small payload again on the event loop.
  const citiesJson = JSON.stringify({ items: store.data.cities });
  const categoryJson = new Map<string, { revision: number; body: string }>();
  let catalogRevision = 0;
  const manualSmsCooldown = new Map<string, number>();
  const checkoutCooldown = new Map<string, number>();
  const zipDownloadTickets = new Map<string, { userId: string; expiresAt: number }>();
  scheduleNightlyScan(() => {
    const run = ingestIncidents(store.data.appLogs, 'nightly');
    const admins = store.data.users.filter((u) => u.status === 'active' && u.roles.includes('admin'));
    for (const admin of admins) {
      addNotification({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: admin.id,
        type: 'system',
        channelIdentity: run.createdIncidentIds.length ? 'no' : 'ok',
        title: run.createdIncidentIds.length ? 'گزارش اسکن شبانه: نیازمند بررسی' : 'اسکن شبانه بدون خطای جدید',
        body: `${run.summary} شناسه اسکن: ${run.id}`,
        createdAt: new Date().toISOString(),
      });
    }
    store.save();
  });
  const loyaltySubRouter = express.Router();
  const loyalty = registerLoyaltyRoutes(loyaltySubRouter, {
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
  });

  const getPlanDurationMonths = (plan?: SubscriptionPlan | null): SubscriptionDurationMonths => {
    if (plan?.durationMonths === 6) return 6;
    if (plan?.durationMonths === 12) return 12;
    return 1;
  };

  const getDurationDays = (months: SubscriptionDurationMonths): number => {
    if (months === 12) return 365;
    if (months === 6) return 180;
    return 30;
  };

  const getPlanTotalPrice = (plan: SubscriptionPlan): number => {
    if (typeof plan.priceTotal === 'number' && Number.isFinite(plan.priceTotal) && plan.priceTotal >= 0) {
      return Math.round(plan.priceTotal);
    }
    const months = getPlanDurationMonths(plan);
    const base = Math.max(0, Math.round(plan.priceMonthly * months));
    const discount = Math.max(0, Math.min(80, plan.yearlyDiscountPct || 0));
    return months === 12 && discount > 0 ? Math.round(base * (1 - discount / 100)) : base;
  };

  const isSafeKey = (k: string): boolean =>
    Boolean(k) && k !== '__proto__' && k !== 'constructor' && k !== 'prototype';

  const formatUtcMsToTehranYmd = (utcMs: number): string => {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Tehran',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date(utcMs));
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      const d = parts.find((p) => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    } catch {
      // Fallback below
    }
    return new Date(utcMs).toISOString().slice(0, 10);
  };

  let lastPersistedClockMs = 0;

  const getTrustedNowMs = (): number => {
    const sysNow = Date.now();
    const clock = store.data.systemClock;
    const prevMs =
      clock && typeof clock.lastTrustedUtcMs === 'number' && Number.isFinite(clock.lastTrustedUtcMs)
        ? clock.lastTrustedUtcMs
        : sysNow;
    const trustedMs = Math.max(sysNow, prevMs);
    const derivedCycle = ymdToJmonth(formatUtcMsToTehranYmd(trustedMs));
    const prevCycle =
      clock && typeof clock.currentCycleMonthKey === 'string' && /^\d{4}-\d{2}$/.test(clock.currentCycleMonthKey)
        ? clock.currentCycleMonthKey
        : derivedCycle;
    const nextCycle = derivedCycle > prevCycle ? derivedCycle : prevCycle;
    const cycleChanged = !clock || nextCycle !== clock.currentCycleMonthKey;
    const significantAdvance = !lastPersistedClockMs || trustedMs - lastPersistedClockMs >= 300_000;

    store.data.systemClock = {
      lastTrustedUtcMs: trustedMs,
      currentCycleMonthKey: nextCycle,
      cycleUpdatedAt: new Date(trustedMs).toISOString(),
    };
    if (cycleChanged || significantAdvance) {
      lastPersistedClockMs = trustedMs;
      store.save();
    }
    return trustedMs;
  };

  const getTrustedNowIso = (): string => new Date(getTrustedNowMs()).toISOString();
  const getTrustedYmd = (): string => formatUtcMsToTehranYmd(getTrustedNowMs());
  const getCurrentJmonthKey = (): string => {
    getTrustedNowMs();
    return store.data.systemClock.currentCycleMonthKey;
  };

  const getSubscriptionDaysLeft = (endsAt: string, nowMs = getTrustedNowMs()): number => {
    const endMs = new Date(endsAt).getTime();
    if (!Number.isFinite(endMs)) return 0;
    return Math.ceil((endMs - nowMs) / 86_400_000);
  };

  const DEFAULT_FREE_LIMITS = {
    maxServices: 10,
    maxPortfolio: 12,
    maxStaff: 3,
    maxMonthlyLedgerTx: 40,
    maxMonthlyStories: 6,
    maxMonthlySms: 30,
    maxMonthlyVipOffers: 5,
    unlimitedAccess: false,
    featuredPriority: false,
    adDiscountPct: 0,
  };

  const computeLiveMonthlyUsage = (providerId: string, cycleMonthKey: string) => {
    const isSameJmonth = (isoOrYmd?: string) => {
      if (!isoOrYmd) return false;
      const ymd = isoOrYmd.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
      return ymdToJmonth(ymd) === cycleMonthKey;
    };
    return {
      monthlyLedgerTx: store.data.ledger.filter(
        (l) =>
          l.providerId === providerId &&
          (l.recordedCycleKey === cycleMonthKey ||
            (!l.recordedCycleKey && (l.jmonth === cycleMonthKey || isSameJmonth(l.date))))
      ).length,
      monthlyStories:
        store.data.portfolio.filter(
          (p) => p.providerId === providerId && isSameJmonth((p as { createdAt?: string }).createdAt)
        ).length +
        store.data.campaigns.filter(
          (c) =>
            c.advertiserProviderId === providerId &&
            c.placementCode === 'story' &&
            isSameJmonth((c as { createdAt?: string }).createdAt || c.startsAt)
        ).length,
      monthlySms: store.data.smsReminders.filter(
        (s) =>
          s.providerId === providerId &&
          s.trigger !== 'subscription_expiry' &&
          isSameJmonth(s.createdAt)
      ).length,
      monthlyVipOffers: store.data.providerCustomerOffers.filter(
        (o) => o.providerId === providerId && isSameJmonth(o.createdAt)
      ).length,
    };
  };

  const getOrInitQuotaBucket = (providerId: string, cycleMonthKey: string) => {
    if (!isSafeKey(providerId) || !isSafeKey(cycleMonthKey)) {
      return { ledgerTx: 0, stories: 0, sms: 0, vipOffers: 0, updatedAt: getTrustedNowIso() };
    }
    if (!store.data.providerMonthlyQuotas || typeof store.data.providerMonthlyQuotas !== 'object') {
      store.data.providerMonthlyQuotas = {};
    }
    if (!store.data.providerMonthlyQuotas[providerId]) {
      store.data.providerMonthlyQuotas[providerId] = {};
    }
    const existing = store.data.providerMonthlyQuotas[providerId][cycleMonthKey];
    if (existing) return existing;
    const live = computeLiveMonthlyUsage(providerId, cycleMonthKey);
    const bucket = {
      ledgerTx: live.monthlyLedgerTx,
      stories: live.monthlyStories,
      sms: live.monthlySms,
      vipOffers: live.monthlyVipOffers,
      updatedAt: getTrustedNowIso(),
    };
    store.data.providerMonthlyQuotas[providerId][cycleMonthKey] = bucket;
    return bucket;
  };

  const recordMonthlyQuotaUsage = (
    providerId: string,
    field: 'ledgerTx' | 'stories' | 'sms' | 'vipOffers',
    delta = 1
  ): void => {
    if (!isSafeKey(providerId)) return;
    const safeDelta = Math.max(1, Math.min(500, Math.round(delta)));
    const cycleMonthKey = getCurrentJmonthKey();
    const bucket = getOrInitQuotaBucket(providerId, cycleMonthKey);
    bucket[field] = Math.max(0, (bucket[field] || 0) + safeDelta);
    bucket.updatedAt = getTrustedNowIso();
  };

  const getProviderEntitlements = (providerId: string): ProviderEntitlements => {
    const nowMs = getTrustedNowMs();
    const nowIso = new Date(nowMs).toISOString();
    const cycleMonthKey = store.data.systemClock.currentCycleMonthKey;
    const sub = store.data.subscriptions.find(
      (s) => s.subjectType === 'provider' && s.subjectId === providerId
    );
    const linkedPlan = sub ? store.data.plans.find((p) => p.id === sub.planId) : undefined;
    const freePlan = store.data.plans.find((p) => p.audience === 'provider' && p.code === 'provider_free') ||
      store.data.plans.find((p) => p.audience === 'provider' && getPlanTotalPrice(p) === 0);

    const endMs = sub ? new Date(sub.endsAt).getTime() : 0;
    const isNotExpired = Number.isFinite(endMs) && endMs > nowMs;
    const isPaid = Boolean(
      sub &&
        sub.status === 'active' &&
        !sub.isPromo &&
        isNotExpired &&
        linkedPlan &&
        getPlanTotalPrice(linkedPlan) > 0
    );

    let reason: ProviderEntitlements['reason'] = 'none';
    if (isPaid) reason = 'paid';
    else if (!sub) reason = 'none';
    else if (sub.status === 'expired' || !isNotExpired) reason = 'expired';
    else if (sub.status === 'cancelled') reason = 'cancelled';
    else if (sub.status === 'trial' || sub.isPromo) reason = 'free_plan';
    else reason = 'free_plan';

    const effectivePlan = isPaid ? linkedPlan! : freePlan;
    const rawLim = effectivePlan?.limits;
    const unlimitedAccess = isPaid && (rawLim?.unlimitedAccess !== false);

    const limits: ProviderEntitlements['limits'] = {
      maxServices: rawLim?.maxServices ?? (isPaid ? 200 : DEFAULT_FREE_LIMITS.maxServices),
      maxPortfolio: rawLim?.maxPortfolio ?? (isPaid ? 500 : DEFAULT_FREE_LIMITS.maxPortfolio),
      maxStaff: rawLim?.maxStaff ?? (isPaid ? 100 : DEFAULT_FREE_LIMITS.maxStaff),
      maxMonthlyLedgerTx: rawLim?.maxMonthlyLedgerTx ?? (isPaid ? 9999 : DEFAULT_FREE_LIMITS.maxMonthlyLedgerTx),
      maxMonthlyStories: rawLim?.maxMonthlyStories ?? (isPaid ? 200 : DEFAULT_FREE_LIMITS.maxMonthlyStories),
      maxMonthlySms: rawLim?.maxMonthlySms ?? (isPaid ? 9999 : DEFAULT_FREE_LIMITS.maxMonthlySms),
      maxMonthlyVipOffers: rawLim?.maxMonthlyVipOffers ?? (isPaid ? 999 : DEFAULT_FREE_LIMITS.maxMonthlyVipOffers),
      unlimitedAccess,
      featuredPriority: isPaid && Boolean(rawLim?.featuredPriority ?? true),
      adDiscountPct: rawLim?.adDiscountPct ?? (isPaid ? 10 : 0),
    };

    const live = computeLiveMonthlyUsage(providerId, cycleMonthKey);
    const stored =
      isSafeKey(providerId) && isSafeKey(cycleMonthKey)
        ? store.data.providerMonthlyQuotas?.[providerId]?.[cycleMonthKey]
        : undefined;

    const usage: ProviderEntitlements['usage'] = {
      services: store.data.services.filter((s) => s.providerId === providerId && s.isActive).length,
      portfolio: store.data.portfolio.filter((p) => p.providerId === providerId).length,
      staff: store.data.staff.filter((st) => st.providerId === providerId && st.isActive).length,
      monthlyLedgerTx: Math.max(live.monthlyLedgerTx, stored?.ledgerTx || 0),
      monthlyStories: Math.max(live.monthlyStories, stored?.stories || 0),
      monthlySms: Math.max(live.monthlySms, stored?.sms || 0),
      monthlyVipOffers: Math.max(live.monthlyVipOffers, stored?.vipOffers || 0),
    };

    const includesFreeShop = Boolean(
      isPaid && (linkedPlan?.limits?.includesFreeShop === true || linkedPlan?.code === 'provider_12m')
    );

    return {
      isPaid,
      isFreeTier: !isPaid,
      reason,
      planId: effectivePlan?.id ?? sub?.planId,
      planName: isPaid ? linkedPlan!.name : freePlan?.name || 'پلن رایگان (سهمیه ماهانه محدود)',
      planCode: effectivePlan?.code,
      includesFreeShop,
      cycleMonthKey,
      serverNowIso: nowIso,
      limits,
      usage,
    };
  };

  const isProviderPaidActive = (providerId: string): boolean => {
    const sub = store.data.subscriptions.find(
      (s) => s.subjectType === 'provider' && s.subjectId === providerId
    );
    if (!sub || sub.status !== 'active' || sub.isPromo) return false;
    const endMs = new Date(sub.endsAt).getTime();
    if (!Number.isFinite(endMs) || endMs <= getTrustedNowMs()) return false;
    const linkedPlan = store.data.plans.find((p) => p.id === sub.planId);
    return Boolean(linkedPlan && getPlanTotalPrice(linkedPlan) > 0);
  };

  // ==================== SELLER ENTITLEMENTS & 12-MONTH SALON BUNDLE ====================
  const DEFAULT_SELLER_FREE_LIMITS = {
    maxProducts: 10,
    maxMonthlyLedgerTx: 30,
    maxMonthlyInquiryReplies: 20,
    maxInventoryItems: 25,
    unlimitedAccess: false,
    featuredPriority: false,
    adDiscountPct: 0,
  };

  const findActiveFreeShopBundleForUser = (
    userId: string
  ): { providerId: string; providerName: string; planName: string; endsAt: string } | null => {
    const nowMs = getTrustedNowMs();
    const ownedProviders = store.data.providers.filter((p) => p.ownerUserId === userId);
    for (const p of ownedProviders) {
      const sub = store.data.subscriptions.find(
        (s) => s.subjectType === 'provider' && s.subjectId === p.id
      );
      if (!sub || sub.status !== 'active' || sub.isPromo) continue;
      const endMs = new Date(sub.endsAt).getTime();
      if (!Number.isFinite(endMs) || endMs <= nowMs) continue;
      const linkedPlan = store.data.plans.find((pl) => pl.id === sub.planId);
      if (!linkedPlan || getPlanTotalPrice(linkedPlan) <= 0) continue;
      const unlocksShop = linkedPlan.limits?.includesFreeShop === true || linkedPlan.code === 'provider_12m';
      if (unlocksShop) {
        return {
          providerId: p.id,
          providerName: p.displayName,
          planName: linkedPlan.name,
          endsAt: sub.endsAt,
        };
      }
    }
    return null;
  };

  const computeLiveSellerMonthlyUsage = (sellerId: string, cycleMonthKey: string) => {
    const isSameJmonth = (isoOrYmd?: string) => {
      if (!isoOrYmd) return false;
      const ymd = isoOrYmd.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
      return ymdToJmonth(ymd) === cycleMonthKey;
    };
    const sellerProductIds = new Set(
      store.data.products.filter((p) => p.sellerId === sellerId).map((p) => p.id)
    );
    return {
      products: store.data.products.filter((p) => p.sellerId === sellerId).length,
      activeProducts: store.data.products.filter((p) => p.sellerId === sellerId && p.isAvailable).length,
      monthlyLedgerTx: store.data.sellerLedger.filter(
        (l) =>
          l.sellerId === sellerId &&
          (l.recordedCycleKey === cycleMonthKey ||
            (!l.recordedCycleKey && (l.jmonth === cycleMonthKey || isSameJmonth(l.date))))
      ).length,
      monthlyInquiryReplies: store.data.inquiries.filter(
        (inq) =>
          sellerProductIds.has(inq.productId) &&
          inq.status === 'answered' &&
          isSameJmonth(inq.answeredAt || inq.createdAt)
      ).length,
      inventoryItems: store.data.sellerInventory.filter((i) => i.sellerId === sellerId).length,
    };
  };

  const getOrInitSellerQuotaBucket = (sellerId: string, cycleMonthKey: string) => {
    if (!isSafeKey(sellerId) || !isSafeKey(cycleMonthKey)) {
      return { products: 0, ledgerTx: 0, inquiryReplies: 0, updatedAt: getTrustedNowIso() };
    }
    if (!store.data.sellerMonthlyQuotas || typeof store.data.sellerMonthlyQuotas !== 'object') {
      store.data.sellerMonthlyQuotas = {};
    }
    if (!store.data.sellerMonthlyQuotas[sellerId]) {
      store.data.sellerMonthlyQuotas[sellerId] = {};
    }
    const existing = store.data.sellerMonthlyQuotas[sellerId][cycleMonthKey];
    if (existing) return existing;
    const live = computeLiveSellerMonthlyUsage(sellerId, cycleMonthKey);
    const bucket = {
      products: live.products,
      ledgerTx: live.monthlyLedgerTx,
      inquiryReplies: live.monthlyInquiryReplies,
      updatedAt: getTrustedNowIso(),
    };
    store.data.sellerMonthlyQuotas[sellerId][cycleMonthKey] = bucket;
    return bucket;
  };

  const recordSellerMonthlyQuotaUsage = (
    sellerId: string,
    field: 'products' | 'ledgerTx' | 'inquiryReplies',
    delta = 1
  ): void => {
    if (!isSafeKey(sellerId)) return;
    const safeDelta = Math.max(1, Math.min(500, Math.round(delta)));
    const cycleMonthKey = getCurrentJmonthKey();
    const bucket = getOrInitSellerQuotaBucket(sellerId, cycleMonthKey);
    bucket[field] = Math.max(0, (bucket[field] || 0) + safeDelta);
    bucket.updatedAt = getTrustedNowIso();
  };

  const getSellerEntitlements = (sellerId: string): SellerEntitlements => {
    const nowMs = getTrustedNowMs();
    const nowIso = new Date(nowMs).toISOString();
    const cycleMonthKey = store.data.systemClock.currentCycleMonthKey;
    const seller = store.data.sellers.find((s) => s.id === sellerId);
    const bundle = seller ? findActiveFreeShopBundleForUser(seller.ownerUserId) : null;

    const live = computeLiveSellerMonthlyUsage(sellerId, cycleMonthKey);
    const stored =
      isSafeKey(sellerId) && isSafeKey(cycleMonthKey)
        ? store.data.sellerMonthlyQuotas?.[sellerId]?.[cycleMonthKey]
        : undefined;

    const usage: SellerEntitlements['usage'] = {
      products: live.products,
      activeProducts: live.activeProducts,
      monthlyLedgerTx: Math.max(live.monthlyLedgerTx, stored?.ledgerTx || 0),
      monthlyInquiryReplies: Math.max(live.monthlyInquiryReplies, stored?.inquiryReplies || 0),
      inventoryItems: live.inventoryItems,
    };

    // Active 12-month salon plan unlocks full shop features for free
    if (bundle) {
      return {
        isPaid: true,
        isFreeTier: false,
        reason: 'provider_12m_bundle',
        planName: `هدیه اشتراک ۱۲ ماهه سالن (${bundle.providerName})`,
        planCode: 'provider_12m_bundle',
        bundleProviderId: bundle.providerId,
        bundleProviderName: bundle.providerName,
        bundleProviderPlanName: bundle.planName,
        bundleEndsAt: bundle.endsAt,
        cycleMonthKey,
        serverNowIso: nowIso,
        limits: {
          maxProducts: 9999,
          maxMonthlyLedgerTx: 99999,
          maxMonthlyInquiryReplies: 99999,
          maxInventoryItems: 9999,
          unlimitedAccess: true,
          featuredPriority: true,
          adDiscountPct: 20,
        },
        usage,
      };
    }

    const sub = store.data.subscriptions.find(
      (s) => s.subjectType === 'seller' && s.subjectId === sellerId
    );
    const linkedPlan = sub ? store.data.plans.find((p) => p.id === sub.planId) : undefined;
    const freePlan =
      store.data.plans.find((p) => p.audience === 'seller' && p.code === 'seller_free') ||
      store.data.plans.find((p) => p.audience === 'seller' && getPlanTotalPrice(p) === 0);

    const endMs = sub ? new Date(sub.endsAt).getTime() : 0;
    const isNotExpired = Number.isFinite(endMs) && endMs > nowMs;
    const isPaid = Boolean(
      sub &&
        sub.status === 'active' &&
        !sub.isPromo &&
        isNotExpired &&
        linkedPlan &&
        getPlanTotalPrice(linkedPlan) > 0
    );

    let reason: SellerEntitlements['reason'] = 'none';
    if (isPaid) reason = 'paid';
    else if (!sub) reason = 'none';
    else if (sub.status === 'expired' || !isNotExpired) reason = 'expired';
    else if (sub.status === 'cancelled') reason = 'cancelled';
    else if (sub.status === 'trial' || sub.isPromo) reason = 'free_plan';
    else reason = 'free_plan';

    const effectivePlan = isPaid ? linkedPlan! : freePlan;
    const rawLim = effectivePlan?.limits;
    const unlimitedAccess = isPaid && rawLim?.unlimitedAccess !== false;

    const limits: SellerEntitlements['limits'] = {
      maxProducts: rawLim?.maxProducts ?? (isPaid ? 9999 : DEFAULT_SELLER_FREE_LIMITS.maxProducts),
      maxMonthlyLedgerTx:
        rawLim?.maxMonthlyLedgerTx ?? (isPaid ? 99999 : DEFAULT_SELLER_FREE_LIMITS.maxMonthlyLedgerTx),
      maxMonthlyInquiryReplies:
        rawLim?.maxMonthlyInquiryReplies ??
        (isPaid ? 99999 : DEFAULT_SELLER_FREE_LIMITS.maxMonthlyInquiryReplies),
      maxInventoryItems:
        rawLim?.maxInventoryItems ?? (isPaid ? 9999 : DEFAULT_SELLER_FREE_LIMITS.maxInventoryItems),
      unlimitedAccess,
      featuredPriority: isPaid && Boolean(rawLim?.featuredPriority ?? true),
      adDiscountPct: rawLim?.adDiscountPct ?? (isPaid ? 10 : 0),
    };

    return {
      isPaid,
      isFreeTier: !isPaid,
      reason,
      planId: effectivePlan?.id ?? sub?.planId,
      planName: isPaid ? linkedPlan!.name : freePlan?.name || 'پلن رایگان فروشگاه (سهمیه ماهانه محدود)',
      planCode: effectivePlan?.code,
      cycleMonthKey,
      serverNowIso: nowIso,
      limits,
      usage,
    };
  };

  const getSellerForOwner = (user: User): Seller | undefined => {
    const owned = store.data.sellers.find((s) => s.ownerUserId === user.id);
    if (owned) return owned;
    if (!config.isProd && user.roles.includes('admin')) return store.data.sellers[0];
    return undefined;
  };

  const resolveSubscriptionOwner = (sub: Subscription): { ownerUser?: User; displayName: string } => {
    if (sub.subjectType === 'provider') {
      const p = store.data.providers.find((x) => x.id === sub.subjectId);
      const ownerUser = p ? store.data.users.find((u) => u.id === p.ownerUserId) : undefined;
      return { ownerUser, displayName: p?.displayName || sub.subjectId };
    }
    const s = store.data.sellers.find((x) => x.id === sub.subjectId);
    const ownerUser = s ? store.data.users.find((u) => u.id === s.ownerUserId) : undefined;
    return { ownerUser, displayName: s?.shopName || sub.subjectId };
  };

  const notifyAdminsSubscription = (
    type: 'subscription.activated' | 'subscription.expiring' | 'subscription.expired',
    channelIdentity: 'ok' | 'info' | 'no',
    title: string,
    body: string
  ) => {
    const nowIso = new Date().toISOString();
    const admins = store.data.users.filter((u) => u.status === 'active' && u.roles.includes('admin'));
    for (const admin of admins) {
      addNotification({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: admin.id,
        type,
        channelIdentity,
        title,
        body,
        createdAt: nowIso,
      });
    }
  };

  const sendSubscriptionExpiryReminderFor = (
    sub: Subscription,
    options?: { force?: boolean; requestId?: string }
  ): { sent: boolean; daysLeft: number; reason?: string } => {
    const nowMs = getTrustedNowMs();
    const nowIso = new Date(nowMs).toISOString();
    const daysLeft = getSubscriptionDaysLeft(sub.endsAt, nowMs);
    if (!options?.force) {
      if (sub.status !== 'active' && sub.status !== 'trial') {
        return { sent: false, daysLeft, reason: 'inactive' };
      }
      if (daysLeft <= 0 || daysLeft > 7) {
        return { sent: false, daysLeft, reason: 'outside_window' };
      }
      if (sub.expiryReminderSentForEndsAt === sub.endsAt) {
        return { sent: false, daysLeft, reason: 'already_sent' };
      }
    }

    const { ownerUser, displayName } = resolveSubscriptionOwner(sub);
    const remainingText = daysLeft > 0 ? `${daysLeft} روز` : 'کمتر از ۲۴ ساعت';
    const title = `یادآور پایان اشتراک «${sub.planName}»`;
    const body = `${displayName} عزیز، تنها ${remainingText} تا پایان اعتبار اشتراک «${sub.planName}» باقی مانده است. برای جلوگیری از توقف خدمات و نمایش پروفایل، همین حالا از بخش اشتراک تمدید کنید.`;

    sub.expiryReminderSentForEndsAt = sub.endsAt;
    sub.expiryReminderSentAt = nowIso;

    if (ownerUser) {
      addNotification({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: ownerUser.id,
        type: 'subscription.expiring',
        channelIdentity: 'info',
        title,
        body,
        createdAt: nowIso,
      });

      const smsMsg = `آراسته‌پرو: تنها ${remainingText} تا پایان اشتراک ${sub.planName} برای ${displayName} باقی مانده است. جهت تمدید آنی وارد پنل خود شوید.`;
      store.data.smsReminders.unshift({
        id: `sms-sub-${crypto.randomUUID().slice(0, 8)}`,
        providerId: sub.subjectType === 'provider' ? sub.subjectId : 'platform',
        bookingId: sub.id,
        customerName: displayName,
        recipientMobile: ownerUser.mobile,
        serviceTitle: `یادآور انقضای اشتراک (${sub.planName})`,
        bookingDate: getTehranTodayYmd(),
        bookingTime: '09:00',
        message: smsMsg,
        scheduledFor: nowIso,
        sentAt: nowIso,
        status: isSmsGatewayConfigured() ? 'sent' : 'sandbox_sent',
        trigger: 'subscription_expiry',
        channel: isSmsGatewayConfigured() ? 'sms_gateway' : 'sandbox_log',
        createdAt: nowIso,
      });
      if (isSmsGatewayConfigured()) {
        dispatchSmsMessage(ownerUser.mobile, smsMsg).catch(() => {});
      }
    }

    notifyAdminsSubscription(
      'subscription.expiring',
      'info',
      `هشدار انقضای اشتراک: ${displayName}`,
      `${remainingText} تا پایان اشتراک «${sub.planName}» (${displayName}) باقی مانده است.`
    );
    addAppLog(
      'warn',
      options?.requestId || 'scheduler',
      'billing',
      `ارسال یادآور ۷ روزه انقضای اشتراک برای ${displayName} (${sub.planName}) — ${remainingText} باقی‌مانده`
    );
    return { sent: true, daysLeft };
  };

  const processSubscriptionExpiryReminders = (
    subjectIdFilter?: string,
    requestId?: string
  ): { remindersSent: number; expiredMarked: number; dirty: boolean } => {
    const nowMs = getTrustedNowMs();
    const nowIso = new Date(nowMs).toISOString();
    let remindersSent = 0;
    let expiredMarked = 0;
    let dirty = false;

    for (const sub of store.data.subscriptions) {
      if (subjectIdFilter && sub.subjectId !== subjectIdFilter) continue;
      if (sub.status !== 'active' && sub.status !== 'trial') continue;
      const daysLeft = getSubscriptionDaysLeft(sub.endsAt, nowMs);

      if (daysLeft <= 0) {
        sub.status = 'expired';
        expiredMarked += 1;
        dirty = true;
        const { ownerUser, displayName } = resolveSubscriptionOwner(sub);
        if (ownerUser) {
          addNotification({
            id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
            userId: ownerUser.id,
            type: 'subscription.expired',
            channelIdentity: 'no',
            title: `پایان اعتبار اشتراک «${sub.planName}»`,
            body: `اعتبار اشتراک «${sub.planName}» برای ${displayName} به پایان رسید. از بخش اشتراک می‌توانید با یک کلیک پلن خود را مجدداً فعال کنید.`,
            createdAt: nowIso,
          });
        }
        notifyAdminsSubscription(
          'subscription.expired',
          'no',
          `پایان اشتراک: ${displayName}`,
          `اشتراک «${sub.planName}» برای ${displayName} منقضی شد.`
        );
        addAppLog('warn', requestId || 'scheduler', 'billing', `اشتراک ${displayName} (${sub.planName}) منقضی شد.`);
        continue;
      }

      if (daysLeft <= 7 && sub.expiryReminderSentForEndsAt !== sub.endsAt) {
        const result = sendSubscriptionExpiryReminderFor(sub, { requestId });
        if (result.sent) {
          remindersSent += 1;
          dirty = true;
        }
      }
    }

    if (dirty) {
      store.save();
    }
    return { remindersSent, expiredMarked, dirty };
  };

  loyaltyRefundHook = (b) => loyalty.refundGiftCardForBooking(b);
  if (!smsSchedulerStarted) {
    smsSchedulerStarted = true;
    const bootTimer = setTimeout(() => {
      processDueSmsReminders().catch(() => {});
      try {
        loyalty.processUpcomingBirthdayReminders();
      } catch {
        // non-fatal
      }
      try {
        processSubscriptionExpiryReminders();
      } catch {
        // non-fatal
      }
    }, 2500);
    bootTimer.unref?.();
    const interval = setInterval(() => {
      try {
        runMaintenance();
      } catch {
        // non-fatal
      }
      processDueSmsReminders().catch(() => {});
      try {
        loyalty.processUpcomingBirthdayReminders();
      } catch {
        // non-fatal
      }
      try {
        processSubscriptionExpiryReminders();
      } catch {
        // non-fatal
      }
    }, 60_000);
    interval.unref?.();
  }

  function getTelemetrySnapshot(): TelemetrySnapshot {
    const latencies = telemetry.recentRequests.map((r) => r.latencyMs).sort((a, b) => a - b);
    const avgLatencyMs = latencies.length ? Math.round(latencies.reduce((s, n) => s + n, 0) / latencies.length) : 0;
    const p95Idx = Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95));
    const p95LatencyMs = latencies.length ? latencies[p95Idx] : 0;
    const mem = process.memoryUsage();
    const topRoutes = Array.from(telemetry.routes.entries())
      .map(([route, st]) => ({
        route,
        count: st.count,
        avgLatencyMs: st.count ? Math.round(st.totalLatencyMs / st.count) : 0,
        errors: st.errors,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      uptimeSec: Math.round(process.uptime()),
      memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
      memoryHeapMb: Math.round(mem.heapUsed / (1024 * 1024)),
      totalRequests: telemetry.totalRequests,
      errorRequests: telemetry.errorRequests,
      clientErrors: telemetry.clientErrors,
      avgLatencyMs,
      p95LatencyMs,
      statusBuckets: { ...telemetry.statusBuckets },
      recentRequests: telemetry.recentRequests.slice(-40),
      topRoutes,
    };
  }

  // Request context, latency telemetry & auth extraction
  router.use(async (req, res, next) => {
    const areq = req as AuthedRequest;
    const startMs = Date.now();
    // Never reflect arbitrary client input into headers/logs: accept only a strict token shape.
    const incomingRid = req.header('x-request-id');
    areq.requestId =
      incomingRid && /^[A-Za-z0-9._-]{8,64}$/.test(incomingRid) ? incomingRid : `req-${crypto.randomUUID().slice(0, 8)}`;
    res.setHeader('X-Request-Id', areq.requestId);
    res.setHeader('Cache-Control', 'no-store');

    res.on('finish', () => {
      const latencyMs = Math.max(1, Date.now() - startMs);
      const status = res.statusCode;
      const routeKey = `${req.method} ${normalizeRouteKey(req.path)}`;
      telemetry.totalRequests += 1;
      if (status >= 500) {
        telemetry.statusBuckets.serverErr += 1;
        telemetry.errorRequests += 1;
      } else if (status >= 400) {
        telemetry.statusBuckets.clientErr += 1;
        telemetry.errorRequests += 1;
      } else if (status >= 300) {
        telemetry.statusBuckets.redirect += 1;
      } else {
        telemetry.statusBuckets.ok += 1;
      }

      const prev = telemetry.routes.get(routeKey) || { count: 0, totalLatencyMs: 0, errors: 0 };
      prev.count += 1;
      prev.totalLatencyMs += latencyMs;
      if (status >= 400) prev.errors += 1;
      telemetry.routes.set(routeKey, prev);
      if (telemetry.routes.size > 120) {
        const oldestKey = telemetry.routes.keys().next().value;
        if (oldestKey) telemetry.routes.delete(oldestKey);
      }

      const isAdminPoll = req.method === 'GET' && req.path === '/admin/overview';
      const isHotPublicRead = req.method === 'GET' && (req.path === '/cities' || req.path === '/categories');
      // Keep exact totals and all errors, but do not make every successful
      // catalog hit allocate an ISO timestamp, shift an array, and update a
      // route map. This preserves useful operational telemetry while keeping
      // the hot read path bounded under high fan-in.
      const sampledHotRead = !isHotPublicRead || telemetry.totalRequests % 16 === 0;
      if (!isAdminPoll && sampledHotRead) {
        telemetry.recentRequests.push({
          latencyMs,
          statusCode: status,
          path: normalizeRouteKey(req.path),
          method: req.method,
          at: new Date().toISOString(),
        });
        if (telemetry.recentRequests.length > 60) {
          telemetry.recentRequests.shift();
        }
      }

      if (status >= 500 || (status >= 400 && status !== 404 && req.path !== '/telemetry/client-error')) {
        addAppLog(
          status >= 500 ? 'error' : 'warn',
          areq.requestId,
          req.path.split('/')[1] || 'api',
          `پاسخ ${status} برای درخواست ${req.method} ${normalizeRouteKey(req.path)}`,
          latencyMs,
          { statusCode: status, method: req.method, path: req.path, source: 'backend' }
        );
      } else if (req.method !== 'GET' && req.path !== '/telemetry/client-error' && status < 400 && req.path !== '/auth/otp/verify') {
        addAppLog(
          'info',
          areq.requestId,
          req.path.split('/')[1] || 'api',
          `عملیات موفق ${req.method} ${normalizeRouteKey(req.path)}`,
          latencyMs,
          { statusCode: status, method: req.method, path: req.path, source: 'backend' }
        );
      }
    });

    const authHeader = req.header('authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const verified = await verifySessionToken(authHeader.slice(7).trim());
        if (verified) {
          const user = getUserById(verified.userId);
          if (user && user.status === 'active') {
            areq.user = user;
            areq.sid = verified.sid;
          }
        }
      } catch {
        // Auth backend hiccup => anonymous (protected routes answer 401); never crash the request.
      }
    }
    next();
  });

  // Rate-limited frontend runtime error collector
  router.post('/telemetry/client-error', async (req, res) => {
    const areq = req as AuthedRequest;
    const errGate = await consume('client-error', clientIp(req), 60_000, 15);
    if (!errGate.allowed) return res.status(429).json({ ok: false });
    void clientErrRateWindow;

    const message = sanitizeText(req.body?.message || 'خطای ناشناخته در رابط کاربری', 240);
    const sourceFile = sanitizeText(req.body?.source || '', 160);
    const route = sanitizeText(req.body?.route || '', 120);
    const stack = sanitizeText(req.body?.stack || '', 500);
    const details = [sourceFile && `منبع: ${sourceFile}`, route && `مسیر: ${route}`, stack].filter(Boolean).join('\n');

    telemetry.clientErrors += 1;
    addAppLog('error', areq.requestId, 'frontend', message, 0, {
      source: 'frontend',
      path: route || '/',
      details,
    });
    res.status(202).json({ ok: true });
  });

  router.get('/admin/developer/incidents', requireAuth(['admin']), (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    res.json({ incidents: store.data.developerIncidents.slice(0, limit), proposals: store.data.developerFixProposals.slice(0, limit), scans: store.data.developerScanRuns.slice(0, 20) });
  });

  router.post('/admin/developer/scan', requireAuth(['admin']), (req, res) => {
    const run = ingestIncidents(store.data.appLogs, 'manual');
    addAudit((req as AuthedRequest).user!.id, 'admin', 'developer.scan.started', 'developer_scan', run.id, { incidentCount: run.createdIncidentIds.length }, (req as AuthedRequest).requestId);
    res.json({ run });
  });

  router.post('/admin/developer/incidents/:id/analyse', requireAuth(['admin']), async (req, res) => {
    const incident = store.data.developerIncidents.find((item) => item.id === req.params.id);
    if (!incident) return sendError(res, 404, 'NOT_FOUND', 'رخداد پیدا نشد.', (req as AuthedRequest).requestId);
    incident.status = 'analysing'; store.save();
    try {
      const result = await analyseIncident(incident, store.data.appLogs);
      addAudit((req as AuthedRequest).user!.id, 'admin', 'developer.incident.analysed', 'developer_incident', incident.id, { proposalId: result.proposal.id }, (req as AuthedRequest).requestId);
      res.json(result);
    } catch (error) {
      incident.status = 'open'; incident.updatedAt = new Date().toISOString(); store.save();
      addAppLog('error', (req as AuthedRequest).requestId, 'developer-assistant', 'تحلیل رخداد توسط مدل داخلی ناموفق بود', 0, { details: error instanceof Error ? error.message : String(error) });
      return sendError(res, 503, 'LLM_UNAVAILABLE', 'مدل داخلی فعلاً در دسترس نیست؛ دفترچه رفع مشکل همچنان قابل استفاده است.', (req as AuthedRequest).requestId);
    }
  });

  router.patch('/admin/developer/proposals/:id', requireAuth(['admin']), (req, res) => {
    const proposal = store.data.developerFixProposals.find((item) => item.id === req.params.id);
    if (!proposal) return sendError(res, 404, 'NOT_FOUND', 'پیشنهاد اصلاح پیدا نشد.', (req as AuthedRequest).requestId);
    const action = req.body?.action;
    if (action !== 'approve' && action !== 'reject') return sendError(res, 400, 'INVALID_ACTION', 'عملیات تأیید یا رد معتبر است.', (req as AuthedRequest).requestId);
    proposal.status = action === 'approve' ? 'approved' : 'rejected';
    proposal.approvedBy = action === 'approve' ? (req as AuthedRequest).user!.id : undefined;
    proposal.approvedAt = action === 'approve' ? new Date().toISOString() : undefined;
    proposal.updatedAt = new Date().toISOString();
    const incident = store.data.developerIncidents.find((item) => item.id === proposal.incidentId);
    if (incident) { incident.status = action === 'approve' ? 'resolved' : 'open'; incident.updatedAt = new Date().toISOString(); }
    addAudit((req as AuthedRequest).user!.id, 'admin', `developer.proposal.${action}d`, 'developer_fix_proposal', proposal.id, { incidentId: proposal.incidentId, humanApproval: action === 'approve' }, (req as AuthedRequest).requestId);
    store.save();
    res.json({ proposal, incident });
  });

  // Health
  router.get('/health', (req, res) => {
    const areq = req as AuthedRequest;
    // Public probe: no business counters or settings are disclosed.
    res.json({ status: 'healthy', requestId: areq.requestId, timestamp: getTrustedNowIso() });
  });

  // Authoritative monotonic DB clock endpoint (never trust client device clock)
  router.get('/time', (_req, res) => {
    res.json({
      serverNowIso: getTrustedNowIso(),
      cycleMonthKey: getCurrentJmonthKey(),
    });
  });

  // ==================== AUTH ====================
  router.post('/auth/otp/request', async (req, res) => {
    const areq = req as AuthedRequest;
    const mobile = normalizeIranMobile(req.body?.mobile);
    if (!isValidIranMobile(mobile)) {
      return sendError(res, 400, 'INVALID_MOBILE', 'شماره موبایل معتبر ۱۱ رقمی با پیش‌شماره ۰۹ وارد کنید.', areq.requestId);
    }
    const result = await issueOtp(mobile, clientIp(req));
    if (!result.ok) {
      if (result.retryAfterSec) res.setHeader('Retry-After', String(result.retryAfterSec));
      return sendError(res, 429, result.code, result.message, areq.requestId);
    }
    let webOtpSuffix = '';
    if (config.appUrl) {
      try {
        const originHost = new URL(config.appUrl).host;
        webOtpSuffix = `\n@${originHost} #${result.code}`;
      } catch {
        // Keep the provider-compatible fallback message when APP_URL is not a valid origin.
      }
    }
    const sms = await dispatchSmsMessage(mobile, `کد ورود آراسته: ${result.code}\nاین کد را به هیچ‌کس نگویید.${webOtpSuffix}`);
    if (!sms.ok) {
      addAppLog('error', areq.requestId, 'identity', `ارسال پیامک کد تأیید ناموفق برای ${maskMobile(mobile)}`);
      return sendError(res, 502, 'SMS_FAILED', 'ارسال پیامک با خطا مواجه شد. لطفاً دوباره تلاش کنید.', areq.requestId);
    }
    addAppLog('info', areq.requestId, 'identity', `درخواست کد تأیید برای ${maskMobile(mobile)}`);
    res.json({
      ok: true,
      expiresInSec: 120,
      // Development convenience ONLY. Hard-disabled in production by config (never echo OTPs to clients).
      sandboxCode: config.exposeOtpInResponse && !isSmsGatewayConfigured() ? result.code : undefined,
    });
  });

  function finishLogin(
    req: Request,
    res: Response,
    user: User,
    isNewUser: boolean,
    privileged: boolean
  ): Promise<void> {
    return createSession(user.id, { ua: req.header('user-agent') || '', ip: clientIp(req), privileged }).then((session) => {
      setRefreshCookie(res, session.refreshToken, session.refreshMaxAgeSec);
      res.json({ token: session.accessToken, user, isNewUser });
    });
  }

  router.post('/auth/otp/verify', async (req, res) => {
    const areq = req as AuthedRequest;
    const mobile = normalizeIranMobile(req.body?.mobile);
    const code = String(req.body?.code || '').trim();
    if (!isValidIranMobile(mobile) || !/^\d{6}$/.test(code)) {
      return sendError(res, 400, 'INVALID_INPUT', 'شماره موبایل و کد ۶ رقمی الزامی است.', areq.requestId);
    }

    const check = await verifyOtpCode(mobile, code, clientIp(req));
    if (!check.ok) {
      if (check.retryAfterSec) res.setHeader('Retry-After', String(check.retryAfterSec));
      return sendError(res, check.code === 'OTP_LOCKED' ? 429 : 400, check.code, check.message, areq.requestId);
    }

    let user = store.data.users.find((u) => u.mobile === mobile);
    if (user && user.status !== 'active') {
      return sendError(res, 403, 'ACCOUNT_BLOCKED', 'حساب کاربری شما مسدود شده است. با پشتیبانی تماس بگیرید.', areq.requestId);
    }
    let isNewUser = false;
    if (!user) {
      isNewUser = true;
      const requestedGender = req.body?.gender === 'male' ? 'male' : 'female';
      user = {
        id: `u-${crypto.randomUUID().slice(0, 8)}`,
        mobile,
        firstName: sanitizeText(req.body?.firstName || 'کاربر', 40) || 'کاربر',
        lastName: sanitizeText(req.body?.lastName || 'جدید', 40) || 'جدید',
        gender: requestedGender,
        cityId: 1,
        roles: ['customer'],
        profileVerified: true,
        status: 'active',
        avatarUrl: getDefaultAvatarUrl(requestedGender),
        pointsBalance: 100,
        createdAt: new Date().toISOString(),
      };
      store.data.users.push(user);
      userIndex.set(user.id, user);
      store.data.pointTransactions.unshift({
        id: `ptx-${crypto.randomUUID().slice(0, 8)}`,
        userId: user.id,
        points: 100,
        kind: 'earn',
        reason: 'هدیه خوش‌آمدگویی عضویت در باشگاه آراسته',
        createdAt: new Date().toISOString(),
      });
    }

    // Keep provider_staff role synced strictly with active service-giving salon staff records
    const matchedServiceStaff = store.data.staff.find(
      (st) => st.isActive && st.staffRole !== 'support' && st.mobile && normalizeIranMobile(st.mobile) === mobile
    );
    if (matchedServiceStaff && !user.roles.some((r) => PRIVILEGED_PLATFORM_ROLES.includes(r))) {
      const staffProvider = store.data.providers.find((p) => p.id === matchedServiceStaff.providerId);
      const isForeignOwner =
        user.roles.includes('provider_owner') && staffProvider && staffProvider.ownerUserId !== user.id;
      if (!isForeignOwner) {
        if (!matchedServiceStaff.linkedUserId) matchedServiceStaff.linkedUserId = user.id;
        if (!user.roles.includes('provider_staff')) user.roles = [...user.roles, 'provider_staff'];
      }
    } else if (user.roles.includes('provider_staff') && !getActiveServiceStaffForUser(user)) {
      user.roles = user.roles.filter((r) => r !== 'provider_staff');
      if (user.roles.length === 0) user.roles = ['customer'];
    }

    const privileged = user.roles.some((r) => PRIVILEGED_ROLES.includes(r));
    if (privileged && config.require2faForStaffRoles) {
      // Second factor (TOTP) is mandatory for admin/support/finance/content_editor.
      const sec = store.data.userSecurity[user.id];
      store.save();
      if (sec?.totpSecretEnc) {
        return void res.json({ requires2fa: true, challenge: signLoginChallenge({ sub: user.id, mode: 'verify' }) });
      }
      const secret = generateTotpSecret();
      return void res.json({
        requires2faSetup: true,
        challenge: signLoginChallenge({ sub: user.id, mode: 'setup', setup: encryptSecret(secret) }),
        secret,
        otpauthUri: otpauthUri(secret, user.mobile),
      });
    }

    addAppLog('info', areq.requestId, 'identity', `ورود موفق ${maskMobile(mobile)} (${user.roles.join(',')})`);
    store.save();
    await finishLogin(req, res, user, isNewUser, privileged);
  });

  router.post('/auth/2fa/verify', async (req, res) => {
    const areq = req as AuthedRequest;
    const ch = verifyLoginChallenge(String(req.body?.challenge || ''));
    const code = String(req.body?.code || '').trim();
    if (!ch || !/^\d{6}$/.test(code)) {
      return sendError(res, 400, 'INVALID_INPUT', 'درخواست نامعتبر یا منقضی شده است. دوباره وارد شوید.', areq.requestId);
    }
    const gate = await consume('2fa', ch.sub, 10 * 60_000, 8, true);
    if (!gate.allowed) {
      res.setHeader('Retry-After', String(gate.retryAfterSec));
      return sendError(res, 429, 'OTP_LOCKED', 'تلاش‌های ناموفق زیاد است. چند دقیقه بعد دوباره تلاش کنید.', areq.requestId);
    }
    const user = getUserById(ch.sub);
    if (!user || user.status !== 'active') {
      return sendError(res, 403, 'FORBIDDEN', 'دسترسی مجاز نیست.', areq.requestId);
    }
    const sec = (store.data.userSecurity[user.id] ||= {});
    const secret = ch.mode === 'setup' ? decryptSecret(ch.setup || '') : decryptSecret(sec.totpSecretEnc || '');
    const step = secret ? verifyTotp(secret, code) : null;
    if (step === null || (ch.mode === 'verify' && step <= (sec.totpLastStep ?? 0))) {
      return sendError(res, 400, 'TOTP_INVALID', 'کد دومرحله‌ای صحیح نیست.', areq.requestId);
    }
    if (ch.mode === 'setup') {
      sec.totpSecretEnc = encryptSecret(secret!);
      sec.totpEnabledAt = new Date().toISOString();
      addAudit(user.id, user.roles[0], '2fa.enabled', 'user', user.id, {}, areq.requestId);
    }
    sec.totpLastStep = step;
    store.save();
    addAppLog('info', areq.requestId, 'identity', `ورود دومرحله‌ای موفق ${maskMobile(user.mobile)} (${user.roles.join(',')})`);
    await finishLogin(req, res, user, false, true);
  });

  router.post('/auth/refresh', async (req, res) => {
    const areq = req as AuthedRequest;
    if (!isTrustedBrowserRequest(req)) {
      return sendError(res, 403, 'CSRF_BLOCKED', 'درخواست نامعتبر است.', areq.requestId);
    }
    const gate = await consume('refresh', clientIp(req), 60_000, 60);
    if (!gate.allowed) return sendError(res, 429, 'RATE_LIMITED', 'تعداد درخواست‌ها بیش از حد مجاز است.', areq.requestId);
    const cookie = parseCookies(req.header('cookie'))[REFRESH_COOKIE];
    const out = await refreshSession(cookie, { ua: req.header('user-agent') || '', ip: clientIp(req) });
    if (!out.ok) {
      clearRefreshCookie(res);
      if (out.reason === 'reuse') {
        addAppLog('warn', areq.requestId, 'identity', 'استفاده مجدد از refresh token (نشست ابطال شد)');
      }
      return sendError(res, 401, 'UNAUTHORIZED', 'نشست شما منقضی شده است. دوباره وارد شوید.', areq.requestId);
    }
    const user = getUserById(out.userId);
    if (!user || user.status !== 'active') {
      await revokeSession(out.session.sid);
      clearRefreshCookie(res);
      return sendError(res, 401, 'UNAUTHORIZED', 'نشست شما منقضی شده است. دوباره وارد شوید.', areq.requestId);
    }
    setRefreshCookie(res, out.session.refreshToken, out.session.refreshMaxAgeSec);
    res.json({ token: out.session.accessToken, user });
  });

  router.post('/auth/logout', async (req, res) => {
    const areq = req as AuthedRequest;
    if (areq.sid) await revokeSession(areq.sid);
    const cookie = parseCookies(req.header('cookie'))[REFRESH_COOKIE];
    const sid = cookie?.split('.')[0];
    if (sid && /^[0-9a-f-]{36}$/.test(sid) && isTrustedBrowserRequest(req)) await revokeSession(sid);
    clearRefreshCookie(res);
    res.json({ ok: true });
  });

  router.get('/me', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    res.json({ user: areq.user });
  });

  router.patch('/me', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const user = areq.user!;
    // Strict allowlist (BOPLA protection: gender, roles, profileVerified are NOT accepted here)
    if (typeof req.body?.firstName === 'string' && req.body.firstName.trim()) {
      user.firstName = sanitizeText(req.body.firstName, 40);
    }
    if (typeof req.body?.lastName === 'string' && req.body.lastName.trim()) {
      user.lastName = sanitizeText(req.body.lastName, 40);
    }
    if (typeof req.body?.cityId === 'number' && store.data.cities.some((c) => c.id === req.body.cityId)) {
      user.cityId = req.body.cityId;
    }
    if (typeof req.body?.avatarUrl === 'string' && ALLOWED_AVATAR_URLS.has(req.body.avatarUrl)) {
      user.avatarUrl = req.body.avatarUrl;
    }
    const parsedBirthday = loyalty.parseOptionalBirthday((req.body || {}) as Record<string, unknown>);
    if (!parsedBirthday.ok) {
      return sendError(res, 400, 'INVALID_BIRTHDAY', parsedBirthday.message, areq.requestId);
    }
    if (parsedBirthday.provided) {
      if (parsedBirthday.cleared) {
        user.birthMonth = undefined;
        user.birthDay = undefined;
        user.birthYear = undefined;
      } else {
        user.birthMonth = parsedBirthday.birthMonth;
        user.birthDay = parsedBirthday.birthDay;
        user.birthYear = parsedBirthday.birthYear;
        loyalty.syncUserBirthdayToSalonClients(user);
        loyalty.processUpcomingBirthdayReminders();
      }
    }
    store.save();
    res.json({ user });
  });

  // ==================== PUBLIC CATALOG & DISCOVERY ====================
  router.get('/cities', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
    res.type('application/json').send(citiesJson);
  });

  router.get('/categories', (req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
    res.setHeader('Vary', 'Accept-Encoding');
    const kind = req.query.kind as string | undefined;
    const items = store.data.serviceTypes.filter((st) => st.isActive && (!kind || st.kind === kind));
    const cacheKey = kind || '*';
    const cached = categoryJson.get(cacheKey);
    if (cached?.revision === catalogRevision) return res.type('application/json').send(cached.body);
    const body = JSON.stringify({ items });
    categoryJson.set(cacheKey, { revision: catalogRevision, body });
    res.type('application/json').send(body);
  });

  router.get('/home', (req, res) => {
    const areq = req as AuthedRequest;
    const viewerGender = getEffectiveViewerGender(areq);
    if (!viewerGender) {
      return sendError(
        res,
        400,
        'AUDIENCE_REQUIRED',
        'لطفاً برای نمایش خدمات متناسب، مخاطب مورد نظر (بانوان یا آقایان) را انتخاب کنید.',
        areq.requestId
      );
    }

    const lat = Number(req.query.lat) || 35.7575;
    const lng = Number(req.query.lng) || 51.41;
    const userLoc = { lat, lng };
    const homeKey = [viewerGender, lat.toFixed(3), lng.toFixed(3)].join('|');
    res.setHeader('Cache-Control', 'public, max-age=5, stale-while-revalidate=30');
    res.setHeader('Vary', 'Accept-Encoding, X-Audience-View');
    const homeRev = [store.data.providers.length, store.data.services.length, store.data.products.length, store.data.campaigns.length].join(':');
    const cachedHome = homeCache.get(homeKey);
    if (cachedHome && cachedHome.exp > Date.now() && cachedHome.rev === homeRev) return res.json(cachedHome.body);

    const nowMsHome = Date.now();
    const activeCampaigns = store.data.campaigns.filter((c) => {
      if (!isCampaignLive(c, nowMsHome)) return false;
      const aud = c.targeting.audience || 'both';
      if (!isServiceVisibleToGender(aud, viewerGender)) return false;
      if (c.advertiserProviderId) {
        const prov = store.data.providers.find((p) => p.id === c.advertiserProviderId && p.isPublic);
        if (!prov) return false;
        const hasVisibleService = store.data.services.some(
          (s) => s.providerId === prov.id && s.isActive && isServiceVisibleToGender(s.audience, viewerGender)
        );
        if (!hasVisibleService) return false;
      }
      return true;
    });

    const featuredProviders = store.data.providers
      .filter((p) => p.isPublic && p.verificationStatus === 'approved')
      .map((p) => toPublicProviderCard(p, viewerGender, userLoc))
      .filter((card): card is PublicProviderCard => Boolean(card))
      .sort((a, b) => {
        const aPaid = isProviderPaidActive(a.id);
        const bPaid = isProviderPaidActive(b.id);
        if (aPaid !== bPaid) return aPaid ? -1 : 1;
        return b.ratingAvg - a.ratingAvg;
      });

    const visibleCategories = store.data.serviceTypes.filter(
      (c) => c.kind === 'service' && c.isActive && isServiceVisibleToGender(c.audience, viewerGender)
    );

    const publishedProducts = store.data.products.filter((pr) => pr.status === 'published');

    const body = {
      cms: store.data.cmsHome,
      studio: getPublicStudioConfig(),
      viewerGender,
      categories: visibleCategories,
      campaigns: activeCampaigns.map(toPublicCampaign),
      featuredProviders,
      products: publishedProducts,
      cities: store.data.cities,
    };
    if (homeCache.size > 256) homeCache.clear();
    homeCache.set(homeKey, { exp: Date.now() + 5_000, rev: homeRev, body });
    res.json(body);
  });

  router.get('/media/:filename', (req, res) => {
    const name = String(req.params.filename || '');
    if (!SAFE_MEDIA_FILENAME_RE.test(name)) {
      return res.status(400).json({ error: 'INVALID_FILENAME' });
    }
    const resolved = path.resolve(STUDIO_UPLOADS_DIR, name);
    if (!resolved.startsWith(STUDIO_UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      return res.status(404).json({ error: 'NOT_FOUND' });
    }
    const ext = path.extname(name).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.jpg' ? 'image/jpeg' : ext === '.webm' ? 'video/webm' : ext === '.mov' ? 'video/quicktime' : 'video/mp4';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved);
  });

  router.get('/pages/:slug', (req, res) => {
    const areq = req as AuthedRequest;
    const slug = sanitizeSlug(req.params.slug);
    const isAdmin = Boolean(areq.user?.roles.some((r) => ['admin', 'content_editor'].includes(r)));
    const page = store.data.customPages.find((p) => p.slug === slug && (p.published || isAdmin));
    if (!page) return sendError(res, 404, 'PAGE_NOT_FOUND', 'صفحه مورد نظر یافت نشد.', areq.requestId);
    res.json({ page });
  });

  router.get('/search', (req, res) => {
    const areq = req as AuthedRequest;
    const viewerGender = getEffectiveViewerGender(areq);
    if (!viewerGender) {
      return sendError(res, 400, 'AUDIENCE_REQUIRED', 'ابتدا مخاطب خدمات (بانوان یا آقایان) را مشخص کنید.', areq.requestId);
    }

    const q = String(req.query.q || '').trim().toLowerCase().slice(0, 80);
    const num = (v: unknown, fallback: number, min: number, max: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
    };
    const lat = num(req.query.lat, 35.7575, -90, 90);
    const lng = num(req.query.lng, 51.41, -180, 180);
    const radiusKm = Math.min(50, Math.max(1, Number(req.query.radiusKm) || 25));
    const mode = req.query.mode === 'at_customer' ? 'at_customer' : 'nearby';
    const serviceTypeId = req.query.serviceTypeId && Number.isFinite(Number(req.query.serviceTypeId)) ? Number(req.query.serviceTypeId) : undefined;
    const cityId = req.query.cityId && Number.isFinite(Number(req.query.cityId)) ? Number(req.query.cityId) : undefined;
    const minRating = num(req.query.minRating, 0, 0, 5);
    const priceMax = req.query.priceMax && Number.isFinite(Number(req.query.priceMax)) ? Number(req.query.priceMax) : Infinity;
    const sort = ['relevance', 'distance', 'rating', 'price'].includes(String(req.query.sort)) ? String(req.query.sort) : 'relevance';
    const limit = Math.floor(num(req.query.limit, 60, 1, 100));
    const offset = Math.floor(num(req.query.offset, 0, 0, 10_000));

    // 60 s result cache (docs/02 §4): audience + ~100 m grid + filters. No per-user data inside.
    const cacheKey = [viewerGender, lat.toFixed(3), lng.toFixed(3), radiusKm, mode, serviceTypeId ?? '', cityId ?? '', minRating, priceMax, sort, q, limit, offset].join('|');
    const cachedSearch = searchCache.get(cacheKey);
    if (cachedSearch && cachedSearch.exp > Date.now() && cachedSearch.rev === store.data.providers.length) {
      return res.json(cachedSearch.body);
    }

    const userLoc = { lat, lng };
    const nowMsSearch = Date.now();
    const activeSearchAds = store.data.campaigns.filter(
      (c) => isCampaignLive(c, nowMsSearch) && c.placementCode === 'search_sponsored'
    );

    const results: PublicProviderCard[] = [];
    for (const prov of store.data.providers) {
      if (!prov.isPublic || prov.verificationStatus !== 'approved') continue;
      if (cityId && prov.cityId !== cityId) continue;
      if (prov.ratingAvg < minRating) continue;

      const sponsored = activeSearchAds.find((c) => c.advertiserProviderId === prov.id);
      const card = toPublicProviderCard(prov, viewerGender, userLoc, sponsored);
      if (!card) continue;

      // Filter services inside card by category & max price
      const matchingServices = card.services.filter((s) => {
        if (serviceTypeId && s.serviceTypeId !== serviceTypeId) return false;
        if (s.priceMin > priceMax) return false;
        if (mode === 'at_customer' && s.deliveryMode === 'in_place') return false;
        return true;
      });
      if (matchingServices.length === 0) continue;

      // Text query match
      if (q) {
        const hay = `${card.displayName} ${card.neighborhood} ${card.bio} ${matchingServices.map((s) => s.title).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      if (mode === 'at_customer') {
        const cov = doesServiceAreaCover(prov.serviceArea, userLoc);
        if (!cov.covered) continue;
        card.travelFeeEstimate = cov.travelFee;
        card.distanceM = Math.round(cov.distanceM);
      } else {
        if (!cityId && (card.distanceM ?? 0) > radiusKm * 1000) continue;
      }

      card.services = matchingServices;
      results.push(card);
    }

    // Sort organic results cleanly — paid active salons rank ahead of free/expired salons
    results.sort((a, b) => {
      const aPaid = isProviderPaidActive(a.id);
      const bPaid = isProviderPaidActive(b.id);
      if (sort === 'distance') {
        const diff = (a.distanceM ?? 0) - (b.distanceM ?? 0);
        if (diff !== 0) return diff;
        return aPaid === bPaid ? 0 : aPaid ? -1 : 1;
      }
      if (sort === 'rating') {
        const diff = b.ratingAvg - a.ratingAvg;
        if (diff !== 0) return diff;
        return aPaid === bPaid ? 0 : aPaid ? -1 : 1;
      }
      if (sort === 'price') {
        const minA = Math.min(...a.services.map((s) => s.priceMin));
        const minB = Math.min(...b.services.map((s) => s.priceMin));
        if (minA !== minB) return minA - minB;
        return aPaid === bPaid ? 0 : aPaid ? -1 : 1;
      }
      // Relevance: sponsored first, then paid active plans ahead of free/expired tiers, then rating
      if (a.isSponsored !== b.isSponsored) return a.isSponsored ? -1 : 1;
      if (aPaid !== bPaid) return aPaid ? -1 : 1;
      return b.ratingAvg - a.ratingAvg;
    });

    const body = { items: results.slice(offset, offset + limit), total: results.length, viewerGender, mode, radiusKm };
    if (searchCache.size > 2000) searchCache.clear();
    searchCache.set(cacheKey, { exp: Date.now() + 60_000, rev: store.data.providers.length, body });
    res.json(body);
  });

  router.post('/providers/:id/engagement', async (req, res) => {
    const provider = store.data.providers.find((p) => p.id === req.params.id && p.isPublic && p.verificationStatus === 'approved');
    if (!provider) return sendError(res, 404, 'PROVIDER_NOT_FOUND', 'ارائه‌دهنده مورد نظر یافت نشد.', (req as AuthedRequest).requestId);
    const event = req.body?.event;
    if (event !== 'view' && event !== 'share' && event !== 'watch') {
      return sendError(res, 400, 'INVALID_ENGAGEMENT_EVENT', 'رویداد تعامل معتبر نیست.', (req as AuthedRequest).requestId);
    }
    const gate = await consume(`provider-engagement:${event}`, clientIp(req), 60_000, event === 'watch' ? 60 : 30);
    if (!gate.allowed) return sendError(res, 429, 'RATE_LIMITED', 'تعداد رویدادهای تعامل بیش از حد مجاز است.', (req as AuthedRequest).requestId);
    recordProviderEngagement(provider.id, event, Number(req.body?.watchSeconds) || 0);
    const stats = store.data.providerEngagement.find((item) => item.providerId === provider.id)!;
    return res.json({
      engagement: {
        shareCount: stats.shareCount,
        reachCount: stats.reachCount,
        viewCount: stats.viewCount,
        watchTimeSeconds: stats.watchTimeSeconds,
      },
    });
  });

  router.get('/providers/:idOrSlug', (req, res) => {
    const areq = req as AuthedRequest;
    const viewerGender = getEffectiveViewerGender(areq);
    if (!viewerGender) {
      return sendError(res, 400, 'AUDIENCE_REQUIRED', 'لطفاً مخاطب خدمات را انتخاب کنید.', areq.requestId);
    }

    const key = req.params.idOrSlug;
    const provider = store.data.providers.find(
      (p) => (p.id === key || p.slug === key) && p.isPublic && p.verificationStatus === 'approved'
    );
    if (!provider) {
      return sendError(res, 404, 'PROVIDER_NOT_FOUND', 'ارائه‌دهنده مورد نظر یافت نشد.', areq.requestId);
    }

    recordProviderEngagement(provider.id, 'view');
    const card = toPublicProviderCard(provider, viewerGender);
    if (!card) {
      return sendError(
        res,
        404,
        'AUDIENCE_FORBIDDEN',
        'این مرکز خدمت متناسب با مخاطب انتخاب‌شده ارائه نمی‌دهد.',
        areq.requestId
      );
    }

    // Filter portfolio items: enforce isHiddenByPolicy (e.g. Tier 3 forbid_before_after)
    const portfolio = store.data.portfolio.filter(
      (pf) => pf.providerId === provider.id && pf.placement !== 'story' && !pf.isHiddenByPolicy
    );
    const stories = store.data.portfolio.filter(
      (pf) => pf.providerId === provider.id && pf.placement === 'story' && !pf.isHiddenByPolicy && (!pf.expiresAt || pf.expiresAt > getTrustedNowIso())
    );
    const reviews = store.data.reviews
      .filter((r) => r.providerId === provider.id && r.status === 'published')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const packages = store.data.packages.filter((pk) => pk.providerId === provider.id && pk.isActive);

    const ratingBreakdown: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of reviews) {
      const bucket = Math.min(5, Math.max(1, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5;
      ratingBreakdown[bucket] += 1;
    }

    const todayYmd = getTehranTodayYmd();
    const upcomingPromos = Object.values(provider.dayOverrides || {})
      .filter((ov) => !ov.isClosed && ov.date >= todayYmd && ov.promo?.isActive)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 4)
      .map((ov) => ({
        date: ov.date,
        title: ov.promo!.title,
        discountPct: ov.promo!.discountPct,
        note: ov.promo!.note,
      }));
    const todayClosedOverride = Boolean(provider.dayOverrides?.[todayYmd]?.isClosed);

    res.json({
      provider: card,
      engagement: card.engagement,
      staff: card.staff || [],
      workingHours: provider.workingHours,
      serviceArea: provider.serviceArea,
      socialPosts: provider.socialPosts,
      contactVisibility: provider.contactVisibility,
      portfolio,
      stories,
      reviews,
      packages,
      ratingBreakdown,
      upcomingPromos,
      todayClosedOverride,
    });
  });

  router.get('/providers/:id/availability', (req, res) => {
    const areq = req as AuthedRequest;
    const provider = store.data.providers.find(
      (p) =>
        p.id === req.params.id &&
        (p.isPublic || areq.user?.id === p.ownerUserId || areq.user?.roles.includes('admin'))
    );
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'ارائه‌دهنده یافت نشد.', areq.requestId);

    const date = String(req.query.date || getTehranTodayYmd());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return sendError(res, 400, 'INVALID_DATE', 'فرمت تاریخ معتبر نیست.', areq.requestId);
    }
    const serviceId = String(req.query.service_id || '');
    const staffId = req.query.staff_id ? String(req.query.staff_id) : 'auto';
    const service = store.data.services.find((s) => s.id === serviceId && s.providerId === provider.id);
    const duration = service?.durationMin || 45;

    const schedule = computeStaffAwareAvailability(provider, date, duration, service?.id, staffId);

    res.json({
      date,
      durationMin: duration,
      isClosedDay: schedule.isClosed,
      isStaffOnLeave: schedule.isStaffOnLeave,
      eligibleStaffCount: schedule.eligibleStaffCount,
      resolvedMode: schedule.resolvedMode,
      promo: schedule.promo,
      slots: schedule.slots,
    });
  });

  router.get('/providers/:id/covers', (req, res) => {
    const areq = req as AuthedRequest;
    const provider = store.data.providers.find((p) => p.id === req.params.id && p.isPublic);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'ارائه‌دهنده یافت نشد.', areq.requestId);

    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return sendError(res, 400, 'INVALID_COORDS', 'مختصات مکانی معتبر نیست.', areq.requestId);
    }

    const result = doesServiceAreaCover(provider.serviceArea, { lat, lng });
    res.json({
      covered: result.covered,
      distanceM: Number.isFinite(result.distanceM) ? Math.round(result.distanceM) : null,
      travelFee: result.travelFee,
    });
  });

  router.post('/providers/:id/contact', async (req, res) => {
    const areq = req as AuthedRequest;
    const provider = store.data.providers.find((p) => p.id === req.params.id && p.isPublic && p.verificationStatus === 'approved');
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'ارائه‌دهنده یافت نشد.', areq.requestId);

    if (provider.contactVisibility === 'hidden') {
      return sendError(res, 403, 'CONTACT_HIDDEN', 'شماره تماس توسط ارائه‌دهنده مخفی شده است. از رزرو آنلاین استفاده کنید.', areq.requestId);
    }
    if (!areq.user) {
      return sendError(res, 403, 'LOGIN_REQUIRED', 'برای مشاهده شماره تماس ابتدا وارد حساب کاربری شوید.', areq.requestId);
    }
    if (provider.contactVisibility === 'verified' && !areq.user.profileVerified) {
      return sendError(res, 403, 'PROFILE_NOT_VERIFIED', 'مشاهده شماره تنها برای کاربران احراز هویت‌شده مجاز است.', areq.requestId);
    }

    const scrapeGate = await consume('contact-ip', clientIp(req), 3600_000, 120);
    if (!scrapeGate.allowed) {
      return sendError(res, 429, 'RATE_LIMITED', 'تعداد درخواست‌های مشاهده شماره از این شبکه بیش از حد مجاز است.', areq.requestId);
    }
    const todayStr = getTehranTodayYmd();
    const todayViews = store.data.contactViews.filter(
      (v) => v.viewerUserId === areq.user!.id && isoToTehranYmd(v.createdAt) === todayStr
    ).length;

    const limit = store.data.settings.contactViewDailyLimit;
    if (todayViews >= limit) {
      return sendError(res, 429, 'DAILY_LIMIT', 'سقف روزانه مشاهده شماره تماس تکمیل شده است.', areq.requestId);
    }

    store.data.contactViews.push({
      id: `cv-${crypto.randomUUID().slice(0, 8)}`,
      providerId: provider.id,
      viewerUserId: areq.user.id,
      createdAt: new Date().toISOString(),
    });
    store.save();

    res.json({ phone: provider.phone, remainingQuota: limit - todayViews - 1 });
  });

  // ==================== BOOKINGS ====================
  router.post('/bookings', requireAuth(), async (req, res) => {
    const areq = req as AuthedRequest;
    const user = areq.user!;
    const idempotencyKey = req.header('idempotency-key') || undefined;
    if (idempotencyKey && !/^[A-Za-z0-9_-]{8,64}$/.test(idempotencyKey)) {
      return sendError(res, 400, 'INVALID_IDEMPOTENCY_KEY', 'کلید یکتایی درخواست نامعتبر است.', areq.requestId);
    }
    if (idempotencyKey && store.data.idempotencyKeys[`${user.id}:${idempotencyKey}`]) {
      const existingId = store.data.idempotencyKeys[`${user.id}:${idempotencyKey}`];
      const existingBooking = store.data.bookings.find((b) => b.id === existingId);
      if (existingBooking) return res.status(200).json({ booking: existingBooking });
    }

    const providerId = String(req.body?.providerId || '');
    const serviceId = String(req.body?.serviceId || '');
    const date = String(req.body?.date || '');
    const startTime = String(req.body?.startTime || '');
    const locationType: 'provider' | 'customer' = req.body?.locationType === 'customer' ? 'customer' : 'provider';

    const provider = store.data.providers.find((p) => p.id === providerId && p.isPublic && p.verificationStatus === 'approved');
    if (!provider) return sendError(res, 404, 'PROVIDER_NOT_FOUND', 'ارائه‌دهنده یافت نشد.', areq.requestId);

    const pendingOfUser = store.data.bookings.filter((b) => b.customerId === user.id && b.status === 'pending').length;
    if (pendingOfUser >= 5) {
      return sendError(res, 429, 'TOO_MANY_PENDING', 'شما ۵ درخواست در انتظار تأیید دارید. پس از تعیین وضعیت آن‌ها رزرو جدید ثبت کنید.', areq.requestId);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
      return sendError(res, 400, 'INVALID_TIME', 'تاریخ یا ساعت انتخاب‌شده معتبر نیست.', areq.requestId);
    }
    if (date < getTehranTodayYmd() || date > addDaysYmd(getTehranTodayYmd(), 120)) {
      return sendError(res, 400, 'INVALID_DATE', 'تاریخ رزرو باید بین امروز و ۱۲۰ روز آینده باشد.', areq.requestId);
    }
    if (Date.parse(`${date}T${startTime}:00+03:30`) <= Date.now()) {
      return sendError(res, 400, 'SLOT_IN_PAST', 'این ساعت گذشته است.', areq.requestId);
    }

    const service = store.data.services.find((s) => s.id === serviceId && s.providerId === provider.id && s.isActive);
    if (!service) return sendError(res, 404, 'SERVICE_NOT_FOUND', 'خدمت انتخاب‌شده معتبر نیست.', areq.requestId);

    if (!isServiceVisibleToGender(service.audience, user.gender)) {
      return sendError(res, 403, 'AUDIENCE_FORBIDDEN', 'این خدمت متناسب با جنسیت ثبت‌شده در پروفایل شما نیست.', areq.requestId);
    }

    if (locationType === 'customer' && service.deliveryMode === 'in_place') {
      return sendError(res, 400, 'DELIVERY_MODE_INVALID', 'این خدمت فقط در محل مرکز ارائه می‌شود.', areq.requestId);
    }

    let travelFee = 0;
    let customerLocation = undefined;
    let customerAddress = undefined;
    if (locationType === 'customer') {
      const loc = req.body?.customerLocation;
      if (
        !loc ||
        typeof loc.lat !== 'number' ||
        typeof loc.lng !== 'number' ||
        !Number.isFinite(loc.lat) ||
        !Number.isFinite(loc.lng) ||
        Math.abs(loc.lat) > 90 ||
        Math.abs(loc.lng) > 180
      ) {
        return sendError(res, 400, 'LOCATION_REQUIRED', 'برای خدمت در محل، انتخاب موقعیت روی نقشه الزامی است.', areq.requestId);
      }
      const cov = doesServiceAreaCover(provider.serviceArea, loc);
      if (!cov.covered) {
        return sendError(res, 400, 'OUT_OF_SERVICE_AREA', 'موقعیت انتخابی شما خارج از محدوده پوشش این متخصص است.', areq.requestId);
      }
      travelFee = cov.travelFee;
      customerLocation = { lat: loc.lat, lng: loc.lng };
      customerAddress = sanitizeText(req.body?.customerAddress || 'آدرس ثبت‌شده روی نقشه', 200);
    }

    const stInfo = store.data.serviceTypes.find((st) => st.id === service.serviceTypeId);
    if (stInfo?.requiresIntakeForm && !req.body?.intakeConsent) {
      return sendError(
        res,
        400,
        'INTAKE_FORM_REQUIRED',
        'برای خدمات پزشکی و پیراپزشکی تکمیل پرسشنامه سلامت و تأیید رضایت‌نامه الزامی است.',
        areq.requestId
      );
    }

    // Time conflict & day-schedule override check
    const [sh, sm] = startTime.split(':').map(Number);
    if (!Number.isFinite(sh) || !Number.isFinite(sm)) {
      return sendError(res, 400, 'INVALID_TIME', 'ساعت انتخاب‌شده معتبر نیست.', areq.requestId);
    }
    const daySchedule = computeProviderDaySchedule(provider, date, service.durationMin);
    if (daySchedule.isClosed) {
      return sendError(res, 409, 'DAY_CLOSED', 'این روز توسط مرکز به عنوان روز غیرفعال یا تعطیل مشخص شده است.', areq.requestId);
    }
    const matchingSlot = daySchedule.slots.find((s) => s.time === startTime);
    if (!matchingSlot) {
      return sendError(res, 400, 'INVALID_TIME', 'ساعت انتخاب‌شده جزو زمان‌های قابل رزرو نیست.', areq.requestId);
    }
    if (matchingSlot.isBlockedByProvider) {
      return sendError(res, 409, 'SLOT_BLOCKED', 'این ساعت توسط ارائه‌دهنده برای رزرو بسته شده است.', areq.requestId);
    }

    const startMin = sh * 60 + sm;
    const endMin = startMin + service.durationMin;
    const endTime = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;

    const requestedStaffId = typeof req.body?.staffId === 'string' ? req.body.staffId : 'auto';
    const assignment = resolveBookingStaffAssignment(provider, service, date, startMin, endMin, requestedStaffId);
    if (!assignment.ok) {
      return sendError(res, assignment.status, assignment.code, assignment.message, areq.requestId);
    }
    const assignedStaff = assignment.staff;
    const staffAssignmentMode = assignment.mode;
    const smsReminderEnabled = req.body?.smsReminderEnabled !== false;

    // Apply provider day promotion discount if active
    let dayPromoTitle: string | undefined;
    let dayPromoDiscount = 0;
    if (daySchedule.promo && daySchedule.promo.isActive && daySchedule.promo.discountPct > 0) {
      dayPromoTitle = daySchedule.promo.title;
      dayPromoDiscount = Math.round((service.priceMin * daySchedule.promo.discountPct) / 100);
    }

    // Validate & apply Provider-specific VIP customer offer if provided
    let usedVipOffer: ProviderCustomerOffer | undefined;
    let vipOfferDiscount = 0;
    const requestedVipCode =
      typeof req.body?.vipOfferCode === 'string' ? req.body.vipOfferCode.trim().toUpperCase() : '';
    if (requestedVipCode) {
      const nowMs = Date.now();
      usedVipOffer = store.data.providerCustomerOffers.find(
        (o) =>
          o.providerId === provider.id &&
          o.code === requestedVipCode &&
          o.status === 'active' &&
          new Date(o.expiresAt).getTime() > nowMs &&
          (o.customerUserId === user.id || o.clientMobile === user.mobile)
      );
      if (!usedVipOffer) {
        return sendError(
          res,
          400,
          'INVALID_VIP_OFFER',
          'کد تخفیف اختصاصی این مرکز نامعتبر، منقضی یا قبلاً استفاده شده است.',
          areq.requestId
        );
      }
      if (usedVipOffer.serviceId && usedVipOffer.serviceId !== service.id) {
        return sendError(
          res,
          400,
          'VIP_OFFER_SERVICE_MISMATCH',
          `این تخفیف اختصاصی فقط برای خدمت «${usedVipOffer.serviceTitle}» تعریف شده است.`,
          areq.requestId
        );
      }
      const baseAfterDayPromo = Math.max(0, service.priceMin - dayPromoDiscount);
      vipOfferDiscount =
        usedVipOffer.discountAmountFixed && usedVipOffer.discountAmountFixed > 0
          ? Math.min(baseAfterDayPromo, Math.round(usedVipOffer.discountAmountFixed))
          : Math.round((baseAfterDayPromo * usedVipOffer.discountPct) / 100);
    }

    // Validate & apply Snapp-Club reward voucher if provided
    let usedVoucher: RewardVoucher | undefined;
    let voucherDiscount = 0;
    const requestedVoucherCode = typeof req.body?.voucherCode === 'string' ? req.body.voucherCode.trim().toUpperCase() : '';
    if (requestedVoucherCode) {
      usedVoucher = store.data.rewardVouchers.find(
        (v) => v.userId === user.id && v.code === requestedVoucherCode && v.status === 'active'
      );
      if (!usedVoucher) {
        return sendError(res, 400, 'INVALID_VOUCHER', 'کد جایزه باشگاه مشتریان نامعتبر یا قبلاً مصرف شده است.', areq.requestId);
      }
      voucherDiscount = Math.min(
        Math.max(0, service.priceMin - dayPromoDiscount - vipOfferDiscount),
        usedVoucher.discountAmount
      );
    }

    const subtotalBeforeGift = Math.max(0, service.priceMin - dayPromoDiscount - vipOfferDiscount - voucherDiscount) + travelFee;

    // Validate & apply Digital Gift Card if provided
    let giftCardDiscount = 0;
    let appliedGiftCardCode: string | undefined;
    const requestedGiftCode =
      typeof req.body?.giftCardCode === 'string' ? req.body.giftCardCode.trim().toUpperCase() : '';
    let validatedGiftCard: ReturnType<typeof loyalty.validateGiftCardForAmount> | undefined;
    if (requestedGiftCode) {
      validatedGiftCard = loyalty.validateGiftCardForAmount(requestedGiftCode, provider.id, subtotalBeforeGift);
      if (!validatedGiftCard.ok) {
        return sendError(res, 400, validatedGiftCard.code, validatedGiftCard.message, areq.requestId);
      }
      giftCardDiscount = validatedGiftCard.applicableAmount;
      appliedGiftCardCode = validatedGiftCard.card.code;
    }

    const finalPrice = Math.max(0, subtotalBeforeGift - giftCardDiscount);

    const initialStatus: BookingStatus = provider.autoConfirm ? 'confirmed' : 'pending';
    const booking: Booking = {
      id: `bk-${crypto.randomUUID().slice(0, 8)}`,
      customerId: user.id,
      customerName: `${user.firstName} ${user.lastName}`,
      customerMobile: user.mobile,
      customerAvatarUrl: user.avatarUrl || getDefaultAvatarUrl(user.gender),
      providerId: provider.id,
      providerName: provider.displayName,
      serviceId: service.id,
      serviceTitle: service.title,
      packageId:
        typeof req.body?.packageId === 'string' &&
        store.data.packages.some((pk) => pk.id === req.body.packageId && pk.providerId === provider.id && pk.isActive)
          ? req.body.packageId
          : undefined,
      locationType,
      customerAddress,
      customerLocation,
      travelFee,
      date,
      startTime,
      endTime,
      startsAt: `${date}T${startTime}:00+03:30`,
      endsAt: `${date}T${endTime}:00+03:30`,
      status: initialStatus,
      priceSnapshot: finalPrice,
      dayPromoTitle,
      dayPromoDiscount: dayPromoDiscount > 0 ? dayPromoDiscount : undefined,
      voucherCode: usedVoucher?.code,
      voucherDiscount: voucherDiscount > 0 ? voucherDiscount : undefined,
      vipOfferCode: usedVipOffer?.code,
      vipOfferDiscount: vipOfferDiscount > 0 ? vipOfferDiscount : undefined,
      giftCardCode: appliedGiftCardCode,
      giftCardDiscount: giftCardDiscount > 0 ? giftCardDiscount : undefined,
      note: sanitizeText(req.body?.note || '', 300),
      intakeCompleted: Boolean(req.body?.intakeConsent),
      source: 'online',
      staffId: assignedStaff?.id,
      staffName: assignedStaff?.name,
      staffAssignmentMode,
      smsReminderEnabled,
      createdAt: new Date().toISOString(),
    };

    // The database exclusion constraint is the final authority on double-booking (multi-instance safe).
    if (dbEnabled()) {
      const reserved = await reserveBooking(booking, idempotencyKey || null);
      if (!reserved.ok) {
        return reserved.reason === 'conflict'
          ? sendError(res, 409, 'BOOKING_CONFLICT', 'این زمان همین الان رزرو شد. لطفاً ساعت دیگری انتخاب کنید.', areq.requestId)
          : sendError(res, 409, 'DUPLICATE_REQUEST', 'این درخواست قبلاً ثبت شده است.', areq.requestId);
      }
    }

    if (usedVoucher) {
      usedVoucher.status = 'used';
      usedVoucher.usedBookingId = booking.id;
    }
    if (usedVipOffer) {
      usedVipOffer.status = 'used';
      usedVipOffer.usedBookingId = booking.id;
    }
    if (validatedGiftCard && validatedGiftCard.ok && giftCardDiscount > 0) {
      validatedGiftCard.card.remainingAmount = Math.max(0, validatedGiftCard.card.remainingAmount - giftCardDiscount);
      validatedGiftCard.card.status = validatedGiftCard.card.remainingAmount === 0 ? 'redeemed' : 'partially_used';
      validatedGiftCard.card.redemptions.unshift({
        id: `gcr-${crypto.randomUUID().slice(0, 8)}`,
        amount: giftCardDiscount,
        bookingId: booking.id,
        providerId: provider.id,
        providerName: provider.displayName,
        redeemedAt: new Date().toISOString(),
        note: `استفاده در رزرو «${service.title}»`,
      });
    }

    store.data.bookings.unshift(booking);
    scheduleSmsReminderForBooking(provider, booking);
    if (initialStatus === 'confirmed') {
      ensureSalonClientForBooking(provider.id, booking);
    }
    if (idempotencyKey) {
      store.data.idempotencyKeys[`${user.id}:${idempotencyKey}`] = booking.id;
      const idemKeys = Object.keys(store.data.idempotencyKeys);
      if (idemKeys.length > 100_000) for (const k of idemKeys.slice(0, 20_000)) delete store.data.idempotencyKeys[k];
    }

    const staffNote = booking.staffName
      ? ` · متخصص: ${booking.staffName}${staffAssignmentMode === 'auto' ? ' (انتخاب خودکار)' : ''}`
      : '';

    // Create notification for provider
    addNotification({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: provider.ownerUserId,
      type: 'booking.created',
      channelIdentity: 'new',
      title: 'درخواست رزرو جدید دریافت شد',
      body: `${booking.customerName} برای «${booking.serviceTitle}»${staffNote} در تاریخ ${formatJalaliShortDay(date)} (${formatJalaliSlash(date)}) ساعت ${toFaDigits(startTime)} درخواست ثبت کرد.${usedVipOffer ? ` (با کد وفاداری ${usedVipOffer.code})` : ''}`,
      createdAt: new Date().toISOString(),
    });

    if (initialStatus === 'confirmed') {
      addNotification({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: user.id,
        type: 'booking.confirmed',
        channelIdentity: 'ok',
        title: 'نوبت شما خودکار تأیید شد',
        body: `${provider.displayName} نوبت ${toFaDigits(startTime)} شما${booking.staffName ? ` با ${booking.staffName}` : ''} را تأیید کرد.`,
        createdAt: new Date().toISOString(),
      });
    }

    addAppLog('info', areq.requestId, 'booking', `ثبت رزرو ${booking.id} (${initialStatus})`);
    store.save();
    res.status(201).json({ booking });
  });

  router.get('/bookings', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const role = req.query.role === 'provider' ? 'provider' : 'customer';
    const user = areq.user!;

    if (role === 'provider') {
      const myProviderIds = store.data.providers.filter((p) => p.ownerUserId === user.id).map((p) => p.id);
      const items = store.data.bookings
        .filter((b) => myProviderIds.includes(b.providerId))
        .slice(0, 1000)
        .map((b) => {
          const u = getUserById(b.customerId);
          return {
            ...b,
            customerMobile: b.customerMobile || u?.mobile,
            customerAvatarUrl: b.customerAvatarUrl || u?.avatarUrl || getDefaultAvatarUrl(u?.gender),
          };
        });
      return res.json({ items });
    }
    // Strip provider-only internal notes before returning customer bookings (also link phone bookings matching user mobile)
    const userMobileNorm = normalizeIranMobile(user.mobile);
    const items = store.data.bookings
      .filter(
        (b) =>
          b.customerId === user.id ||
          (userMobileNorm && b.customerMobile && normalizeIranMobile(b.customerMobile) === userMobileNorm)
      )
      .slice(0, 500)
      .map(({ internalNote: _internalOnly, ...rest }) => rest);
    res.json({ items });
  });

  router.patch('/bookings/:id/status', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const user = areq.user!;
    const booking = store.data.bookings.find((b) => b.id === req.params.id);
    if (!booking) return sendError(res, 404, 'NOT_FOUND', 'رزرو یافت نشد.', areq.requestId);

    const provider = store.data.providers.find((p) => p.id === booking.providerId);
    const isCustomer = booking.customerId === user.id;
    const isProviderOwner = provider?.ownerUserId === user.id || user.roles.includes('admin');
    if (!isCustomer && !isProviderOwner) {
      return sendError(res, 403, 'FORBIDDEN', 'شما مجاز به تغییر وضعیت این رزرو نیستید.', areq.requestId);
    }

    const nextStatus = req.body?.status as BookingStatus;
    const allowedFromPending: BookingStatus[] = isProviderOwner
      ? ['confirmed', 'rejected', 'cancelled']
      : ['cancelled'];
    const allowedFromConfirmed: BookingStatus[] = isProviderOwner
      ? ['completed', 'no_show', 'cancelled']
      : ['cancelled'];

    const valid =
      (booking.status === 'pending' && allowedFromPending.includes(nextStatus)) ||
      (booking.status === 'confirmed' && allowedFromConfirmed.includes(nextStatus));

    if (!valid) {
      return sendError(res, 400, 'INVALID_TRANSITION', 'تغییر وضعیت درخواستی مجاز نیست.', areq.requestId);
    }
    // Points/stamps farming guard: cannot complete / no-show an appointment before it starts.
    if ((nextStatus === 'completed' || nextStatus === 'no_show') && Date.parse(booking.startsAt) > Date.now()) {
      return sendError(res, 400, 'TOO_EARLY', 'این نوبت هنوز آغاز نشده است.', areq.requestId);
    }
    // Cancellation policy (docs/01 §4.5)
    if (nextStatus === 'cancelled' && !isProviderOwner && booking.status === 'confirmed') {
      const hrs = provider?.cancelPolicyHours ?? 4;
      if (Date.parse(booking.startsAt) - Date.now() < hrs * 3600_000) {
        return sendError(res, 400, 'CANCEL_WINDOW_PASSED', `لغو نوبت تأییدشده تا ${hrs} ساعت مانده به شروع ممکن است. برای لغو با مرکز تماس بگیرید.`, areq.requestId);
      }
    }

    booking.status = nextStatus;
    if (req.body?.reason) booking.cancelReason = sanitizeText(req.body.reason, 200);
    if (['cancelled', 'rejected', 'completed', 'no_show'].includes(nextStatus)) {
      cancelSmsReminderForBooking(booking);
    }

    // Track No-Show counter in Salon Client CRM so receptionists see risk warnings
    if (nextStatus === 'no_show') {
      const client = ensureSalonClientForBooking(booking.providerId, booking);
      client.noShowCount = (client.noShowCount || 0) + 1;
    }

    if (nextStatus === 'confirmed') {
      ensureSalonClientForBooking(booking.providerId, booking);
      addNotification({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: booking.customerId,
        type: 'booking.confirmed',
        channelIdentity: 'ok',
        title: 'نوبت شما تأیید شد',
        body: `${booking.providerName} نوبت ${formatJalaliShortDay(booking.date)} ساعت ${toFaDigits(booking.startTime)} را تأیید کرد.`,
        createdAt: new Date().toISOString(),
      });
    } else if (nextStatus === 'rejected' || (nextStatus === 'cancelled' && isProviderOwner)) {
      addNotification({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: booking.customerId,
        type: 'booking.rejected',
        channelIdentity: 'no',
        title: nextStatus === 'rejected' ? 'درخواست نوبت رد شد' : 'نوبت توسط مرکز لغو شد',
        body: `${booking.providerName} نوبت ${booking.startTime} را ${nextStatus === 'rejected' ? 'رد' : 'لغو'} کرد.`,
        createdAt: new Date().toISOString(),
      });
    } else if (nextStatus === 'completed' && !booking.pointsEarned) {
      const earned = 100 + Math.floor(booking.priceSnapshot / 100000) * 10;
      const awarded = awardCustomerPoints(
        booking.customerId,
        earned,
        `تکمیل نوبت «${booking.serviceTitle}» در ${booking.providerName}`,
        booking.id
      );
      if (awarded > 0) {
        booking.pointsEarned = awarded;
        addNotification({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: booking.customerId,
          type: 'system',
          channelIdentity: 'ok',
          title: `+${awarded} امتیاز آراسته‌کلاب دریافت کردید`,
          body: `بابت انجام نوبت «${booking.serviceTitle}»، ${awarded} امتیاز به باشگاه مشتریان شما اضافه شد.`,
          createdAt: new Date().toISOString(),
        });
      }
      if (provider) {
        awardLoyaltyMilestoneIfReached(booking.customerId, provider, booking.id);
      }
    }

    if (nextStatus === 'cancelled' || nextStatus === 'rejected') {
      refundBookingBenefits(booking);
      loyalty.refundGiftCardForBooking(booking);
      loyalty.notifyWaitlistOnCancellation(booking, provider);
    }

    if (nextStatus === 'completed' && provider) {
      loyalty.awardStampCardProgressIfEligible(booking, provider);
      const client = ensureSalonClientForBooking(booking.providerId, booking);
      client.lastVisitDate = booking.date;
      const intervalDays = loyalty.getServiceRepeatInterval(provider.id, booking.serviceId, booking.serviceTitle);
      if (intervalDays > 0) {
        client.nextRecallDate = addDaysYmd(booking.date, intervalDays);
        client.recallServiceTitle = `ترمیم ${booking.serviceTitle}`;
      }
    }

    const customerDossier = isProviderOwner
      ? buildCustomerDossierForProvider(booking.providerId, {
          customerId: booking.customerId,
          customerName: booking.customerName,
          customerMobile: booking.customerMobile,
          customerAvatarUrl: booking.customerAvatarUrl,
          currentBookingId: booking.id,
        })
      : undefined;

    store.save();
    res.json({ booking, customerDossier });
  });

  router.patch('/bookings/:id/reminder', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const user = areq.user!;
    const booking = store.data.bookings.find((b) => b.id === req.params.id);
    if (!booking) return sendError(res, 404, 'NOT_FOUND', 'رزرو یافت نشد.', areq.requestId);
    const provider = store.data.providers.find((p) => p.id === booking.providerId);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'ارائه‌دهنده یافت نشد.', areq.requestId);

    const userMobileNorm = normalizeIranMobile(user.mobile);
    const isCustomer =
      booking.customerId === user.id ||
      (userMobileNorm && booking.customerMobile && normalizeIranMobile(booking.customerMobile) === userMobileNorm);
    const isProviderOwner = provider.ownerUserId === user.id || user.roles.includes('admin');
    if (!isCustomer && !isProviderOwner) {
      return sendError(res, 403, 'FORBIDDEN', 'شما مجاز به تغییر یادآور این نوبت نیستید.', areq.requestId);
    }
    if (booking.status !== 'pending' && booking.status !== 'confirmed') {
      return sendError(res, 400, 'BOOKING_NOT_ACTIVE', 'تنظیم یادآور فقط برای نوبت‌های فعال ممکن است.', areq.requestId);
    }
    booking.smsReminderEnabled = Boolean(req.body?.enabled);
    if (!booking.customerMobile && isCustomer && user.mobile) {
      booking.customerMobile = user.mobile;
    }
    if (booking.smsReminderEnabled) {
      scheduleSmsReminderForBooking(provider, booking);
    } else {
      cancelSmsReminderForBooking(booking);
      booking.smsReminderStatus = 'disabled';
      booking.smsReminderScheduledAt = undefined;
    }
    store.save();
    res.json({ booking });
  });

  router.post('/bookings/:id/review', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const user = areq.user!;
    const booking = store.data.bookings.find((b) => b.id === req.params.id && b.customerId === user.id);
    if (!booking) return sendError(res, 404, 'NOT_FOUND', 'رزرو یافت نشد.', areq.requestId);
    if (booking.status !== 'completed') {
      return sendError(res, 400, 'REVIEW_NOT_ALLOWED', 'ثبت نظر تنها پس از انجام نوبت مجاز است.', areq.requestId);
    }
    if (store.data.reviews.some((r) => r.bookingId === booking.id)) {
      return sendError(res, 409, 'REVIEW_EXISTS', 'برای این نوبت قبلاً نظر ثبت کرده‌اید.', areq.requestId);
    }

    const rating = Math.min(5, Math.max(1, Number(req.body?.rating) || 5));
    const comment = sanitizeText(req.body?.comment || '', 500);
    if (comment.length < 4) {
      return sendError(res, 400, 'COMMENT_TOO_SHORT', 'لطفاً متن نظر خود را بنویسید.', areq.requestId);
    }

    const staffRating = Math.min(5, Math.max(1, Number(req.body?.staffRating) || rating));
    const review = {
      id: `rev-${crypto.randomUUID().slice(0, 8)}`,
      bookingId: booking.id,
      customerId: user.id,
      customerName: `${user.firstName} ${user.lastName}`,
      providerId: booking.providerId,
      staffId: booking.staffId,
      staffName: booking.staffName,
      rating,
      staffRating: booking.staffId ? staffRating : undefined,
      comment,
      status: 'published' as const,
      createdAt: new Date().toISOString(),
    };
    store.data.reviews.unshift(review);

    const provider = store.data.providers.find((p) => p.id === booking.providerId);
    if (provider) {
      const provReviews = store.data.reviews.filter((r) => r.providerId === provider.id && r.status === 'published');
      provider.ratingCount = provReviews.length;
      provider.ratingAvg = Number(
        (provReviews.reduce((acc, r) => acc + r.rating, 0) / Math.max(1, provReviews.length)).toFixed(2)
      );
    }

    if (booking.staffId) {
      const staffMember = store.data.staff.find((st) => st.id === booking.staffId && st.providerId === booking.providerId);
      if (staffMember) {
        const prevCount = staffMember.ratingCount ?? 0;
        const prevAvg = staffMember.ratingAvg ?? 4.8;
        const nextCount = prevCount + 1;
        staffMember.ratingAvg = Number(((prevAvg * prevCount + staffRating) / nextCount).toFixed(2));
        staffMember.ratingCount = nextCount;
      }
    }

    const reviewPoints = awardCustomerPoints(
      user.id,
      50,
      `ثبت نظر و امتیاز تاییدشده برای ${booking.providerName}`,
      booking.id
    );

    store.save();
    res.status(201).json({ review, pointsAwarded: reviewPoints });
  });

  // ==================== SNAPP-CLUB CUSTOMER LOYALTY ====================
  router.get('/loyalty/me', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const user = areq.user!;
    const pointsBalance = user.pointsBalance ?? 0;
    const tierInfo = getLoyaltyTierInfo(pointsBalance);
    const transactions = store.data.pointTransactions.filter((t) => t.userId === user.id);
    const vouchers = store.data.rewardVouchers.filter((v) => v.userId === user.id);
    const nowMs = Date.now();
    const providerOffers = store.data.providerCustomerOffers.filter(
      (o) =>
        o.status === 'active' &&
        new Date(o.expiresAt).getTime() > nowMs &&
        (o.customerUserId === user.id || o.clientMobile === user.mobile)
    );

    const providerVisitMap = new Map<string, { providerId: string; providerName: string; completedVisits: number }>();
    for (const bk of store.data.bookings.filter((b) => b.customerId === user.id && b.status === 'completed')) {
      const cur = providerVisitMap.get(bk.providerId) || {
        providerId: bk.providerId,
        providerName: bk.providerName,
        completedVisits: 0,
      };
      cur.completedVisits += 1;
      providerVisitMap.set(bk.providerId, cur);
    }

    const userMobileNorm = normalizeIranMobile(user.mobile);
    const rebookReminders = loyalty.buildCustomerRebookReminders(user);
    const stampCards = loyalty.buildCustomerStampCards(user);
    const aftercareCount = (store.data.aftercareCards || []).filter(
      (c) => c.customerUserId === user.id || (isValidIranMobile(userMobileNorm) && normalizeIranMobile(c.customerMobile) === userMobileNorm)
    ).length;
    const todayYmd = getTehranTodayYmd();
    const waitlistCount = (store.data.waitlistEntries || []).filter(
      (w) => w.customerUserId === user.id && (w.status === 'waiting' || w.status === 'notified') && w.preferredDate >= todayYmd
    ).length;
    const myActiveGiftCards = (store.data.giftCards || []).filter(
      (g) =>
        isValidIranMobile(userMobileNorm) &&
        normalizeIranMobile(g.recipientMobile) === userMobileNorm &&
        (g.status === 'active' || g.status === 'partially_used') &&
        g.remainingAmount > 0 &&
        new Date(g.expiresAt).getTime() > nowMs
    );
    const birthdayInfo =
      user.birthMonth && user.birthDay ? getNextJalaliBirthdayInfo(user.birthMonth, user.birthDay) : null;

    res.json({
      pointsBalance,
      ...tierInfo,
      transactions,
      vouchers,
      providerOffers,
      providerStreaks: Array.from(providerVisitMap.values()),
      catalog: LOYALTY_REWARD_CATALOG,
      rebookReminders,
      stampCards,
      aftercareCount,
      waitlistCount,
      activeGiftCardCount: myActiveGiftCards.length,
      activeGiftCardBalance: myActiveGiftCards.reduce((s, g) => s + g.remainingAmount, 0),
      birthdayInfo,
    });
  });

  router.post('/loyalty/redeem', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const user = areq.user!;
    const rewardId = String(req.body?.rewardId || '');
    const reward = LOYALTY_REWARD_CATALOG.find((r) => r.id === rewardId);
    if (!reward) {
      return sendError(res, 404, 'REWARD_NOT_FOUND', 'بسته جایزه انتخاب‌شده معتبر نیست.', areq.requestId);
    }

    const currentPoints = user.pointsBalance ?? 0;
    if (currentPoints < reward.pointsCost) {
      return sendError(
        res,
        400,
        'INSUFFICIENT_POINTS',
        `امتیاز کافی نیست. برای دریافت این کد به ${reward.pointsCost} امتیاز نیاز دارید.`,
        areq.requestId
      );
    }

    user.pointsBalance = currentPoints - reward.pointsCost;
    const code = `ARA-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const voucher: RewardVoucher = {
      id: `vch-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      code,
      title: reward.title,
      discountAmount: reward.discountAmount,
      pointsCost: reward.pointsCost,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    store.data.rewardVouchers.unshift(voucher);
    store.data.pointTransactions.unshift({
      id: `ptx-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      points: reward.pointsCost,
      kind: 'redeem',
      reason: `تبدیل امتیاز به ${reward.title} (${code})`,
      createdAt: new Date().toISOString(),
    });

    store.save();
    res.status(201).json({ voucher, pointsBalance: user.pointsBalance });
  });

  // ==================== FAVORITES & NOTIFICATIONS ====================
  router.get('/favorites', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const favs = store.data.favorites.filter((f) => f.userId === areq.user!.id);
    res.json({ items: favs });
  });

  router.post('/favorites/toggle', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const targetType = req.body?.targetType === 'product' ? 'product' : 'provider';
    const targetId = String(req.body?.targetId || '').slice(0, 64);
    const targetExists =
      targetType === 'product'
        ? store.data.products.some((p) => p.id === targetId && p.status === 'published')
        : store.data.providers.some((p) => p.id === targetId && p.isPublic);
    if (!targetExists) return sendError(res, 404, 'NOT_FOUND', 'مورد انتخابی یافت نشد.', areq.requestId);
    const idx = store.data.favorites.findIndex(
      (f) => f.userId === areq.user!.id && f.targetType === targetType && f.targetId === targetId
    );
    let active = false;
    if (idx >= 0) {
      store.data.favorites.splice(idx, 1);
    } else {
      if (store.data.favorites.filter((f) => f.userId === areq.user!.id).length >= 500) {
        return sendError(res, 400, 'FAVORITES_LIMIT', 'حداکثر ۵۰۰ مورد قابل ذخیره است.', areq.requestId);
      }
      store.data.favorites.push({ userId: areq.user!.id, targetType, targetId });
      active = true;
    }
    store.save();
    res.json({ active });
  });

  router.get('/notifications', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    // Incremental polling: clients pass ?since=<ISO> so a poll returns only what is new (cheap at scale).
    const sinceMs = Date.parse(String(req.query.since || ''));
    const items = store.data.notifications
      .filter((n) => n.userId === areq.user!.id && (!Number.isFinite(sinceMs) || Date.parse(n.createdAt) > sinceMs))
      .slice(0, 100);
    res.json({ items, serverNowIso: new Date().toISOString() });
  });

  // Authenticated server-sent events keep every active device in sync without page refreshes.
  // The stream is intentionally read-only; durable notification writes still go through the normal routes.
  router.get('/notifications/stream', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    res.status(200).set({
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'Content-Type': 'text/event-stream; charset=utf-8',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders?.();

    let closed = false;
    let lastSignature = '';
    let lastHeartbeat = Date.now();

    const writeSnapshot = () => {
      if (closed) return;
      const items = store.data.notifications
        .filter((n) => n.userId === areq.user!.id)
        .slice(0, 100);
      const signature = items
        .map((n) => `${n.id}:${n.readAt || ''}:${n.reaction || ''}`)
        .join('|');
      if (signature !== lastSignature) {
        lastSignature = signature;
        res.write(`event: notifications\ndata: ${JSON.stringify({ items, serverNowIso: new Date().toISOString() })}\n\n`);
        lastHeartbeat = Date.now();
      } else if (Date.now() - lastHeartbeat >= 10_000) {
        res.write(': keep-alive\n\n');
        lastHeartbeat = Date.now();
      }
    };

    writeSnapshot();
    const timer = setInterval(writeSnapshot, 1_500);
    req.on('close', () => {
      closed = true;
      clearInterval(timer);
    });
  });

  router.get('/notifications/push-public-key', requireAuth(), (_req, res) => {
    res.json({ enabled: pushIsConfigured, publicKey: pushIsConfigured ? config.push.publicKey : null });
  });

  router.post('/notifications/push-subscription', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const body = req.body as Partial<PushSubscriptionRecord> & { keys?: Partial<PushSubscriptionRecord['keys']> };
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
    const p256dh = typeof body.keys?.p256dh === 'string' ? body.keys.p256dh : '';
    const auth = typeof body.keys?.auth === 'string' ? body.keys.auth : '';
    if (!/^https:\/\//i.test(endpoint) || endpoint.length > 2048 || !p256dh || !auth) {
      return sendError(res, 400, 'INVALID_PUSH_SUBSCRIPTION', 'اشتراک اعلان معتبر نیست.', areq.requestId);
    }
    const now = new Date().toISOString();
    const existing = store.data.pushSubscriptions.find((item) => item.endpoint === endpoint);
    const record: PushSubscriptionRecord = existing || {
      id: `push-${crypto.randomUUID().slice(0, 12)}`,
      userId: areq.user!.id,
      endpoint,
      keys: { p256dh, auth },
      createdAt: now,
      updatedAt: now,
    };
    record.userId = areq.user!.id;
    record.keys = { p256dh, auth };
    record.expirationTime = typeof body.expirationTime === 'number' ? body.expirationTime : null;
    record.userAgent = sanitizeText(req.get('user-agent') || '', 300) || undefined;
    record.updatedAt = now;
    if (!existing) store.data.pushSubscriptions.push(record);
    // Keep a bounded number of devices per account while preserving the newest ones.
    const mine = store.data.pushSubscriptions.filter((item) => item.userId === areq.user!.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    if (mine.length > 20) {
      const remove = new Set(mine.slice(20).map((item) => item.id));
      store.data.pushSubscriptions = store.data.pushSubscriptions.filter((item) => !remove.has(item.id));
    }
    store.save();
    res.json({ ok: true });
  });

  router.delete('/notifications/push-subscription', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    if (endpoint) {
      store.data.pushSubscriptions = store.data.pushSubscriptions.filter((item) => !(item.userId === areq.user!.id && item.endpoint === endpoint));
      store.save();
    }
    res.json({ ok: true });
  });

  router.patch('/notifications/read-all', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const nowIso = new Date().toISOString();
    for (const ntf of store.data.notifications) {
      if (ntf.userId === areq.user!.id && !ntf.readAt) {
        ntf.readAt = nowIso;
      }
    }
    store.save();
    res.json({ ok: true });
  });

  router.patch('/notifications/:id/read', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const ntf = store.data.notifications.find((n) => n.id === req.params.id && n.userId === areq.user!.id);
    if (ntf) {
      ntf.readAt = new Date().toISOString();
      store.save();
    }
    res.json({ ok: true });
  });

  // Customer reacts (emoji + optional short reply) to any notification/message/loyalty card
  router.patch('/notifications/:id/react', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const ntf = store.data.notifications.find((n) => n.id === req.params.id && n.userId === areq.user!.id);
    if (!ntf) return sendError(res, 404, 'NOT_FOUND', 'اعلان یافت نشد.', areq.requestId);

    const allowedReactions = ['heart', 'thumbs_up', 'sparkles', 'fire', 'smile'] as const;
    const rawReaction = typeof req.body?.reaction === 'string' ? req.body.reaction.trim() : '';
    const reactionNote = typeof req.body?.reactionNote === 'string'
      ? sanitizeText(req.body.reactionNote, 240)
      : undefined;

    if (rawReaction && !(allowedReactions as readonly string[]).includes(rawReaction)) {
      return sendError(res, 400, 'INVALID_REACTION', 'واکنش انتخاب‌شده معتبر نیست.', areq.requestId);
    }

    const nowIso = new Date().toISOString();
    const isNewReaction = !ntf.reaction && Boolean(rawReaction);
    ntf.reaction = (rawReaction || ntf.reaction) as typeof allowedReactions[number] | undefined;
    if (reactionNote !== undefined) ntf.reactionNote = reactionNote || undefined;
    ntf.reactedAt = nowIso;
    if (!ntf.readAt) ntf.readAt = nowIso;

    // Notify sending salon when customer reacts
    if (ntf.senderProviderId && (isNewReaction || Boolean(reactionNote))) {
      const provider = store.data.providers.find((p) => p.id === ntf.senderProviderId);
      const customerName = `${areq.user!.firstName} ${areq.user!.lastName}`.trim() || 'مشتری';
      const emojiMap: Record<string, string> = {
        heart: '❤️',
        thumbs_up: '👍',
        sparkles: '😍',
        fire: '🔥',
        smile: '😊',
      };
      if (provider && provider.ownerUserId !== areq.user!.id) {
        addNotification({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: provider.ownerUserId,
          type: 'system',
          channelIdentity: 'info',
          title: `واکنش ${customerName} به پیام شما`,
          body: `${emojiMap[ntf.reaction || 'heart'] || '❤️'} روی «${ntf.title}»${ntf.reactionNote ? `: «${ntf.reactionNote}»` : ''}`,
          createdAt: nowIso,
        });
      }
    }

    store.save();
    res.json({ notification: ntf });
  });

  // ==================== MARKETPLACE ====================
  router.get('/products', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const items = store.data.products.filter((pr) => {
      if (pr.status !== 'published') return false;
      if (q && !`${pr.title} ${pr.brand} ${pr.categoryName}`.toLowerCase().includes(q)) return false;
      return true;
    });
    res.json({ items });
  });

  router.post('/products/:id/inquiries', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const user = areq.user!;
    const product = store.data.products.find((p) => p.id === req.params.id && p.status === 'published');
    if (!product) return sendError(res, 404, 'PRODUCT_NOT_FOUND', 'محصول یافت نشد.', areq.requestId);

    const message = sanitizeText(req.body?.message || 'درخواست استعلام موجودی و خرید محصول', 400);
    const inquiry = {
      id: `inq-${crypto.randomUUID().slice(0, 8)}`,
      productId: product.id,
      productTitle: product.title,
      customerId: user.id,
      customerName: `${user.firstName} ${user.lastName}`,
      message,
      status: 'new' as const,
      createdAt: new Date().toISOString(),
    };
    store.data.inquiries.unshift(inquiry);
    store.save();
    res.status(201).json({ inquiry });
  });

  // ==================== ADS EVENTS ====================
  const adDedupe = new Map<string, number>();
  router.post('/ads/events', async (req, res) => {
    const campaignId = String(req.body?.campaignId || '').slice(0, 64);
    const kind = req.body?.kind === 'click' ? 'click' : 'impression';
    const ip = clientIp(req);
    // Click-fraud / budget-drain protection: per-IP ceiling + per (visitor, campaign, kind, hour) de-duplication.
    const gate = await consume('ads-events', ip, 60_000, 120);
    const campaign = store.data.campaigns.find((c) => c.id === campaignId);
    if (gate.allowed && campaign && isCampaignLive(campaign)) {
      const ua = (req.header('user-agent') || '').slice(0, 120);
      const hour = Math.floor(Date.now() / 3600_000);
      const who = (req as AuthedRequest).user?.id || 'anon';
      const dk = `${campaignId}|${kind}|${hour}|${crypto.createHash('sha1').update(`${who}|${ip}|${ua}`).digest('hex').slice(0, 16)}`;
      if (!adDedupe.has(dk)) {
        adDedupe.set(dk, Date.now());
        if (adDedupe.size > 200_000) {
          const cutoff = Date.now() - 3600_000;
          for (const [k, t] of adDedupe) if (t < cutoff) adDedupe.delete(k);
          if (adDedupe.size > 200_000) adDedupe.clear();
        }
        const today = getTehranTodayYmd();
        let stat = store.data.adDailyStats.find((x) => x.campaignId === campaignId && x.day === today);
        if (!stat) {
          stat = { campaignId, day: today, impressions: 0, clicks: 0, profileViews: 0, bookingStarts: 0, bookings: 0 };
          store.data.adDailyStats.push(stat);
        }
        if (kind === 'click') {
          stat.clicks += 1;
          stat.profileViews += 1;
          campaign.spent += 8500;
          if (campaign.budget > 0 && campaign.spent >= campaign.budget) campaign.status = 'finished';
        } else {
          stat.impressions += 1;
        }
        store.save();
      }
    }
    res.json({ ok: true });
  });

  // ==================== PROVIDER PORTAL ====================
  router.get('/provider/mine', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) {
      return res.json({ provider: null, plans: store.data.plans, promoEndDate: store.data.settings.promoEndDate });
    }
    const services = store.data.services.filter((s) => s.providerId === provider.id);
    const portfolio = store.data.portfolio.filter((pf) => pf.providerId === provider.id && pf.placement !== 'story');
    const stories = store.data.portfolio.filter((pf) => pf.providerId === provider.id && pf.placement === 'story');
    const bookings = store.data.bookings.filter((b) => b.providerId === provider.id);
    const reviews = store.data.reviews.filter((r) => r.providerId === provider.id);
    const subscription = store.data.subscriptions.find((s) => s.subjectId === provider.id);
    const contactViewCount = store.data.contactViews.filter((cv) => cv.providerId === provider.id).length;
    const campaigns = store.data.campaigns.filter((c) => c.advertiserProviderId === provider.id);
    const allStaff = sortStaffByRating(store.data.staff.filter((st) => st.providerId === provider.id));
    const staff = allStaff.filter((st) => st.isActive && st.staffRole !== 'support');
    const smsReminders = store.data.smsReminders.filter((r) => r.providerId === provider.id).slice(0, 100);
    const ledger = store.data.ledger.filter((l) => l.providerId === provider.id);
    const salonClients = store.data.salonClients.filter((c) => c.providerId === provider.id);
    const clientPackages = store.data.clientPackages.filter((pk) => pk.providerId === provider.id);
    const inventory = store.data.inventory.filter((inv) => inv.providerId === provider.id);
    const inventoryMovements = (store.data.inventoryMovements || [])
      .filter((m) => m.providerId === provider.id)
      .slice(0, 300);
    const payrollAdjustments = (store.data.payrollAdjustments || []).filter((a) => a.providerId === provider.id);
    const accountingReport = computeSalonAccountingReport(provider.id);

    const todayStr = getTehranTodayYmd();
    const monthPrefix = todayStr.slice(0, 7);
    const todayIncome = ledger
      .filter((l) => l.date === todayStr && l.kind === 'income' && l.method !== 'credit')
      .reduce((s, l) => s + l.amount, 0);
    const todayExpense = ledger
      .filter((l) => l.date === todayStr && l.kind === 'expense')
      .reduce((s, l) => s + l.amount, 0);
    const monthIncome = ledger
      .filter((l) => l.date.startsWith(monthPrefix) && l.kind === 'income' && l.method !== 'credit')
      .reduce((s, l) => s + l.amount, 0);
    const monthExpense = ledger
      .filter((l) => l.date.startsWith(monthPrefix) && l.kind === 'expense')
      .reduce((s, l) => s + l.amount, 0);
    const totalCustomerDebt = salonClients.reduce((s, c) => s + c.debtAmount, 0);

    // Recall & retention alerts (overdue, due today, or inactive > 30 days)
    const todayMs = Date.now();
    const recallAlerts = salonClients
      .filter((c) => {
        if (c.nextRecallDate && c.nextRecallDate <= todayStr) return true;
        const lastMs = Date.parse(c.lastVisitDate || '');
        if (Number.isFinite(lastMs) && (todayMs - lastMs) / 86400000 >= 30) return true;
        return false;
      })
      .map((c) => ({
        clientId: c.id,
        clientName: c.name,
        clientMobile: c.mobile,
        lastVisitDate: c.lastVisitDate,
        nextRecallDate: c.nextRecallDate || todayStr,
        serviceTitle: c.recallServiceTitle || 'تمدید و مراقبت دوره‌ای',
        loyaltyBalance: c.loyaltyBalance || 0,
      }));

    // Analytics & Staff Payouts
    const profitMarginPct = monthIncome > 0 ? Math.round(((monthIncome - monthExpense) / monthIncome) * 100) : 0;
    const repeatClientsCount = salonClients.filter((c) => c.visitsCount >= 2).length;
    const repeatClientRatePct =
      salonClients.length > 0 ? Math.round((repeatClientsCount / salonClients.length) * 100) : 0;
    const noShowCount = bookings.filter((b) => b.status === 'no_show').length;

    const serviceStatsMap = new Map<string, { title: string; count: number; revenue: number }>();
    for (const bk of bookings.filter((b) => b.status !== 'cancelled' && b.status !== 'rejected' && b.status !== 'no_show')) {
      const cur = serviceStatsMap.get(bk.serviceTitle) || { title: bk.serviceTitle, count: 0, revenue: 0 };
      cur.count += 1;
      cur.revenue += bk.priceSnapshot;
      serviceStatsMap.set(bk.serviceTitle, cur);
    }
    const topServices = Array.from(serviceStatsMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    const hourBuckets: Record<string, number> = {
      '۰۹ تا ۱۲': 0,
      '۱۲ تا ۱۵': 0,
      '۱۵ تا ۱۸': 0,
      '۱۸ تا ۲۱': 0,
    };
    for (const bk of bookings.filter((b) => b.status !== 'cancelled' && b.status !== 'rejected')) {
      const h = Number(bk.startTime.split(':')[0] || 12);
      if (h < 12) hourBuckets['۰۹ تا ۱۲'] += 1;
      else if (h < 15) hourBuckets['۱۲ تا ۱۵'] += 1;
      else if (h < 18) hourBuckets['۱۵ تا ۱۸'] += 1;
      else hourBuckets['۱۸ تا ۲۱'] += 1;
    }
    const hourlyDistribution = Object.entries(hourBuckets).map(([slot, count]) => ({ slot, count }));

    const staffPayouts = accountingReport.serviceStaffPerformance.map((row) => ({
      staffId: row.staffId,
      name: row.name,
      title: row.title,
      commissionPct: row.commissionPct,
      revenue: row.serviceRevenue,
      earnedCommission: row.earnedCommission,
      paidCommission: row.paidTotal,
      pendingCommission: row.pendingAmount,
    }));

    res.json({
      provider,
      services,
      portfolio,
      stories,
      bookings,
      reviews,
      subscription,
      contactViewCount,
      campaigns,
      staff,
      allStaff,
      smsReminders,
      smsGatewayConfigured: isSmsGatewayConfigured(),
      ledger,
      salonClients,
      clientPackages,
      inventory,
      inventoryMovements,
      payrollAdjustments,
      accountingReport,
      recallAlerts,
      analytics: {
        profitMarginPct,
        repeatClientRatePct,
        noShowCount,
        lowStockCount: inventory.filter((i) => i.stock <= i.minThreshold).length,
        topServices,
        hourlyDistribution,
        staffPayouts,
      },
      accountingSummary: {
        todayIncome,
        todayExpense,
        todayNet: todayIncome - todayExpense,
        monthIncome,
        monthExpense,
        monthNet: monthIncome - monthExpense,
        totalCustomerDebt,
      },
      vipOffers: store.data.providerCustomerOffers.filter((o) => o.providerId === provider.id),
      loyaltySummary: (() => {
        loyalty.processUpcomingBirthdayReminders(provider.id);
        processSubscriptionExpiryReminders(provider.id);
        return loyalty.buildProviderLoyaltySummary(provider);
      })(),
      upcomingBirthdays: loyalty.buildProviderBirthdayAlerts(provider, 30),
      entitlements: getProviderEntitlements(provider.id),
      linkedSellerId: store.data.sellers.find((s) => s.ownerUserId === provider.ownerUserId)?.id || null,
      plans: store.data.plans
        .filter((p) => p.audience === 'provider' && p.isActive !== false)
        .sort((a, b) => {
          const aFree = getPlanTotalPrice(a) === 0;
          const bFree = getPlanTotalPrice(b) === 0;
          if (aFree !== bFree) return aFree ? 1 : -1;
          return getPlanDurationMonths(a) - getPlanDurationMonths(b);
        }),
      promoEndDate: store.data.settings.promoEndDate,
      serverNowIso: getTrustedNowIso(),
    });
  });

  // Walk-in / Phone Manual Booking at Salon Reception (supports Deposit & Staff Leave Enforcement)
  router.post('/provider/mine/manual-booking', requireAuth(['provider_owner', 'admin']), async (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل ارائه‌دهنده یافت نشد.', areq.requestId);

    const customerName = sanitizeText(req.body?.customerName || '', 80);
    const rawMobile = sanitizeText(req.body?.customerMobile || '', 24);
    const customerMobile = normalizeIranMobile(rawMobile);
    const serviceId = String(req.body?.serviceId || '');
    const requestedStaffId = req.body?.staffId ? String(req.body.staffId) : 'auto';
    const date = String(req.body?.date || getTehranTodayYmd());
    const startTime = String(req.body?.startTime || '');
    const source: 'walk_in' | 'phone' = req.body?.source === 'phone' ? 'phone' : 'walk_in';

    if (!customerName) {
      return sendError(res, 400, 'CLIENT_NAME_REQUIRED', 'نام مراجعه‌کننده را وارد کنید.', areq.requestId);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return sendError(res, 400, 'INVALID_DATE', 'فرمت تاریخ معتبر نیست.', areq.requestId);
    }

    const service = store.data.services.find((s) => s.id === serviceId && s.providerId === provider.id);
    if (!service) return sendError(res, 404, 'SERVICE_NOT_FOUND', 'خدمت انتخاب‌شده معتبر نیست.', areq.requestId);

    if (provider.dayOverrides?.[date]?.isClosed) {
      return sendError(
        res,
        409,
        'DAY_CLOSED',
        'این روز در تقویم سالن به عنوان روز تعطیل/بسته ثبت شده است. ابتدا از تقویم سالن روز را باز کنید.',
        areq.requestId
      );
    }

    const [sh, sm] = startTime.split(':').map(Number);
    if (!Number.isFinite(sh) || !Number.isFinite(sm)) {
      return sendError(res, 400, 'INVALID_TIME', 'ساعت انتخاب‌شده معتبر نیست.', areq.requestId);
    }

    const startMin = sh * 60 + sm;
    const endMin = startMin + service.durationMin;
    const endTime = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;

    const assignment = resolveBookingStaffAssignment(provider, service, date, startMin, endMin, requestedStaffId);
    if (!assignment.ok) {
      return sendError(res, assignment.status, assignment.code, assignment.message, areq.requestId);
    }
    const staffMember = assignment.staff;
    const staffAssignmentMode = assignment.mode;
    const smsReminderEnabled =
      req.body?.smsReminderEnabled === false ? false : isValidIranMobile(customerMobile);

    const customPrice = Number(req.body?.price);
    const priceSnapshot = Number.isFinite(customPrice) && customPrice > 0 ? customPrice : service.priceMin;
    const rawDeposit = Number(req.body?.depositAmount) || 0;
    const depositAmount = Math.max(0, Math.min(priceSnapshot, rawDeposit));
    const depositMethod: PaymentMethod = ['pos', 'cash', 'card_transfer'].includes(req.body?.depositMethod)
      ? req.body.depositMethod
      : 'card_transfer';

    const matchedRegisteredUser = customerMobile
      ? store.data.users.find((u) => normalizeIranMobile(u.mobile) === customerMobile)
      : undefined;

    const booking: Booking = {
      id: `bk-${crypto.randomUUID().slice(0, 8)}`,
      customerId: matchedRegisteredUser ? matchedRegisteredUser.id : `walkin-${customerMobile || crypto.randomUUID().slice(0, 6)}`,
      customerName,
      customerMobile,
      customerAvatarUrl: matchedRegisteredUser?.avatarUrl,
      providerId: provider.id,
      providerName: provider.displayName,
      serviceId: service.id,
      serviceTitle: service.title,
      locationType: 'provider',
      travelFee: 0,
      date,
      startTime,
      endTime,
      startsAt: `${date}T${startTime}:00+03:30`,
      endsAt: `${date}T${endTime}:00+03:30`,
      status: 'confirmed',
      priceSnapshot,
      depositAmount,
      note: sanitizeText(req.body?.note || '', 300),
      source,
      staffId: staffMember?.id,
      staffName: staffMember?.name,
      staffAssignmentMode,
      smsReminderEnabled,
      paymentStatus: 'unpaid',
      createdAt: new Date().toISOString(),
    };

    if (dbEnabled()) {
      const reserved = await reserveBooking(booking, null);
      if (!reserved.ok) {
        return sendError(res, 409, 'BOOKING_CONFLICT', 'این زمان برای متخصص انتخاب‌شده قبلاً رزرو شده است.', areq.requestId);
      }
    }
    store.data.bookings.unshift(booking);
    scheduleSmsReminderForBooking(provider, booking);

    if (matchedRegisteredUser) {
      addNotification({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: matchedRegisteredUser.id,
        type: 'booking.confirmed',
        channelIdentity: 'ok',
        title: source === 'phone' ? 'نوبت تلفنی شما ثبت شد' : 'نوبت حضوری شما ثبت شد',
        body: `پذیرش ${provider.displayName} نوبت «${service.title}»${staffMember ? ` با ${staffMember.name}` : ''} را برای ${formatJalaliShortDay(date)} ساعت ${toFaDigits(startTime)} ثبت کرد.`,
        createdAt: new Date().toISOString(),
      });
    }

    if (depositAmount > 0) {
      store.data.ledger.unshift({
        id: `ldg-${crypto.randomUUID().slice(0, 8)}`,
        providerId: provider.id,
        kind: 'income',
        category: 'پیش‌پرداخت و بیعانه',
        title: `بیعانه نوبت ${service.title} (${customerName})`,
        amount: depositAmount,
        method: depositMethod,
        date: getTehranTodayYmd(),
        bookingId: booking.id,
        staffId: staffMember?.id,
        staffName: staffMember?.name,
        clientName: customerName,
        createdAt: new Date().toISOString(),
      });
    }

    let client = customerMobile
      ? store.data.salonClients.find((c) => c.providerId === provider.id && c.mobile === customerMobile)
      : store.data.salonClients.find((c) => c.providerId === provider.id && c.name === customerName);

    if (!client) {
      client = {
        id: `cli-${crypto.randomUUID().slice(0, 8)}`,
        providerId: provider.id,
        name: customerName,
        mobile: customerMobile || 'ثبت‌نشده',
        notes: sanitizeText(req.body?.note || '', 250),
        visitsCount: 0,
        totalSpent: depositAmount,
        debtAmount: 0,
        loyaltyBalance: 0,
        noShowCount: 0,
        lastVisitDate: date,
      };
      store.data.salonClients.unshift(client);
    } else if (depositAmount > 0) {
      client.totalSpent += depositAmount;
    }

    addAppLog('info', areq.requestId, 'provider', `ثبت نوبت حضوری/تلفنی ${booking.id} برای ${customerName}`);
    store.save();
    res.status(201).json({ booking });
  });

  // Settle Booking & Record Income in Daily Ledger (supports Deposit deduction + Loyalty Wallet + Auto Cashback)
  router.post('/provider/mine/bookings/:id/settle', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const booking = store.data.bookings.find((b) => b.id === req.params.id && b.providerId === provider.id);
    if (!booking) return sendError(res, 404, 'BOOKING_NOT_FOUND', 'نوبت یافت نشد.', areq.requestId);

    if (booking.paymentStatus === 'paid') {
      return sendError(res, 409, 'ALREADY_SETTLED', 'این نوبت قبلاً در صندوق تسویه شده است.', areq.requestId);
    }

    const method: PaymentMethod = ['pos', 'cash', 'card_transfer', 'credit'].includes(req.body?.method)
      ? req.body.method
      : 'pos';
    const finalTotal = Math.max(0, Number(req.body?.amount) || booking.priceSnapshot);
    const depositAlreadyPaid = Math.max(0, booking.depositAmount || 0);

    let client = store.data.salonClients.find(
      (c) =>
        c.providerId === provider.id &&
        ((booking.customerMobile && c.mobile === booking.customerMobile) || c.name === booking.customerName)
    );
    if (!client) {
      client = {
        id: `cli-${crypto.randomUUID().slice(0, 8)}`,
        providerId: provider.id,
        name: booking.customerName,
        mobile: booking.customerMobile || 'کاربر آراسته',
        notes: '',
        visitsCount: 0,
        totalSpent: depositAlreadyPaid,
        debtAmount: 0,
        loyaltyBalance: 0,
        noShowCount: 0,
        lastVisitDate: booking.date,
      };
      store.data.salonClients.unshift(client);
    }

    const requestedLoyalty = Math.max(0, Number(req.body?.useLoyaltyAmount) || 0);
    const availableLoyalty = Math.max(0, client.loyaltyBalance || 0);
    const remainingBeforeLoyalty = Math.max(0, finalTotal - depositAlreadyPaid);
    const loyaltyUsed = Math.min(requestedLoyalty, availableLoyalty, remainingBeforeLoyalty);
    const netToCollect = Math.max(0, remainingBeforeLoyalty - loyaltyUsed);

    booking.status = 'completed';
    cancelSmsReminderForBooking(booking);
    booking.paymentMethod = method;
    booking.paymentStatus = method === 'credit' && netToCollect > 0 ? 'credit' : 'paid';
    booking.priceSnapshot = finalTotal;
    booking.loyaltyUsed = loyaltyUsed;

    let entry: LedgerEntry | undefined;
    if (netToCollect > 0) {
      entry = {
        id: `ldg-${crypto.randomUUID().slice(0, 8)}`,
        providerId: provider.id,
        kind: 'income',
        category: booking.source === 'walk_in' || booking.source === 'phone' ? 'خدمات حضوری' : 'رزرو آنلاین آراسته',
        title: `${booking.serviceTitle} (${booking.customerName})`,
        amount: netToCollect,
        method,
        date: getTehranTodayYmd(),
        bookingId: booking.id,
        staffId: booking.staffId,
        staffName: booking.staffName,
        clientName: booking.customerName,
        createdAt: new Date().toISOString(),
      };
      store.data.ledger.unshift(entry);
    }

    client.visitsCount += 1;
    client.lastVisitDate = booking.date;
    client.loyaltyBalance = Math.max(0, (client.loyaltyBalance || 0) - loyaltyUsed);

    // Schedule smart recall date based on service's repeat interval
    const repeatInterval = loyalty.getServiceRepeatInterval(provider.id, booking.serviceId, booking.serviceTitle);
    if (repeatInterval > 0) {
      client.nextRecallDate = addDaysYmd(getTehranTodayYmd(), repeatInterval);
      client.recallServiceTitle = `تمدید ${booking.serviceTitle}`;
    }

    let earnedCashback = 0;
    if (method === 'credit') {
      client.debtAmount += netToCollect;
    } else {
      client.totalSpent += netToCollect;
      const pct = provider.cashbackPct ?? 5;
      if (pct > 0 && netToCollect > 0) {
        earnedCashback = Math.round((netToCollect * pct) / 100);
        client.loyaltyBalance += earnedCashback;
      }
    }

    if (!booking.pointsEarned) {
      const clubPts = 100 + Math.floor(booking.priceSnapshot / 100000) * 10;
      const awarded = awardCustomerPoints(
        booking.customerId,
        clubPts,
        `تکمیل و تسویه نوبت «${booking.serviceTitle}» در ${provider.displayName}`,
        booking.id
      );
      if (awarded > 0) {
        booking.pointsEarned = awarded;
        addNotification({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: booking.customerId,
          type: 'system',
          channelIdentity: 'ok',
          title: `+${awarded} امتیاز آراسته‌کلاب دریافت کردید`,
          body: `بابت تسویه و انجام نوبت «${booking.serviceTitle}»، ${awarded} امتیاز به حساب شما افزوده شد.`,
          createdAt: new Date().toISOString(),
        });
      }
      awardLoyaltyMilestoneIfReached(booking.customerId, provider, booking.id);
    }

    const stampRewardOffer = loyalty.awardStampCardProgressIfEligible(booking, provider);

    store.save();
    res.json({ booking, ledgerEntry: entry, earnedCashback, loyaltyUsed, client, stampRewardOffer });
  });

  // Appointment Internal Note, Customer Dossier & Invoice Management (Provider-Only)
  router.get('/provider/mine/bookings/:id', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const booking = store.data.bookings.find((b) => b.id === req.params.id && b.providerId === provider.id);
    if (!booking) return sendError(res, 404, 'BOOKING_NOT_FOUND', 'نوبت یافت نشد.', areq.requestId);

    const relatedLedger = store.data.ledger.filter((l) => l.providerId === provider.id && l.bookingId === booking.id);
    const customerDossier = buildCustomerDossierForProvider(provider.id, {
      customerId: booking.customerId,
      customerName: booking.customerName,
      customerMobile: booking.customerMobile,
      customerAvatarUrl: booking.customerAvatarUrl,
      currentBookingId: booking.id,
    });
    const aftercareCard = (store.data.aftercareCards || []).find(
      (a) => a.providerId === provider.id && a.bookingId === booking.id
    ) || null;
    res.json({ booking, relatedLedger, customerDossier, aftercareCard });
  });

  router.patch('/provider/mine/bookings/:id/details', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const booking = store.data.bookings.find((b) => b.id === req.params.id && b.providerId === provider.id);
    if (!booking) return sendError(res, 404, 'BOOKING_NOT_FOUND', 'نوبت یافت نشد.', areq.requestId);

    if (typeof req.body?.internalNote === 'string') {
      booking.internalNote = sanitizeText(req.body.internalNote, 1000);
    }

    if (Array.isArray(req.body?.invoiceItems)) {
      const cleanedItems: BookingInvoiceItem[] = [];
      for (const raw of req.body.invoiceItems.slice(0, 30)) {
        const title = sanitizeText(String(raw?.title || ''), 120);
        if (!title) continue;
        const qty = Math.max(1, Math.min(100, Math.round(Number(raw?.qty) || 1)));
        const unitPrice = Math.max(0, Math.round(Number(raw?.unitPrice) || 0));
        cleanedItems.push({
          id: sanitizeText(String(raw?.id || `inv-${crypto.randomUUID().slice(0, 6)}`), 40),
          title,
          qty,
          unitPrice,
        });
      }
      booking.invoiceItems = cleanedItems;

      const subtotal = cleanedItems.reduce((sum, item) => sum + item.qty * item.unitPrice, 0);
      const rawDiscount = Math.max(0, Math.round(Number(req.body?.invoiceDiscount) || 0));
      const discount = Math.min(subtotal, rawDiscount);
      booking.invoiceDiscount = discount;

      if (cleanedItems.length > 0 && booking.paymentStatus !== 'paid') {
        booking.priceSnapshot = Math.max(0, subtotal - discount);
      }

      if (req.body?.issueInvoice && cleanedItems.length > 0) {
        if (!booking.invoiceNo) {
          booking.invoiceNo = `ARS-${booking.id.replace(/[^a-zA-Z0-9]/g, '').slice(-5).toUpperCase()}`;
        }
        booking.invoiceIssuedAt = new Date().toISOString();
      }
    }

    addAppLog('info', areq.requestId, 'provider', `بروزرسانی یادداشت داخلی/فاکتور نوبت ${booking.id}`);
    store.save();
    res.json({ booking });
  });

  // Accounting & Payroll Report (Jalali Month / All-Time)
  router.get('/provider/mine/accounting', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const report = computeSalonAccountingReport(provider.id, req.query.jmonth, req.query.scope);
    res.json(report);
  });

  // Daily Accounting Ledger CRUD
  router.post('/provider/mine/ledger', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const ent = getProviderEntitlements(provider.id);
    if (!ent.limits.unlimitedAccess && ent.usage.monthlyLedgerTx >= ent.limits.maxMonthlyLedgerTx) {
      return sendError(
        res,
        403,
        'PLAN_LIMIT_REACHED',
        `سهمیه ماهانه ثبت تراکنش مالی پلن رایگان (${ent.limits.maxMonthlyLedgerTx} تراکنش در ماه) تکمیل شده است. اول ماه آینده از صفر شارژ می‌شود یا برای دسترسی نامحدود، یکی از پلن‌های ۱، ۶ یا ۱۲ ماهه را فعال کنید.`,
        areq.requestId
      );
    }

    const kind = req.body?.kind === 'expense' ? 'expense' : 'income';
    const title = sanitizeText(req.body?.title || '', 140);
    const category = sanitizeText(req.body?.category || (kind === 'expense' ? 'هزینه جاری' : 'سایر درآمدها'), 60);
    const rawAmount = Number(req.body?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > MAX_MONETARY_AMOUNT) {
      return sendError(res, 400, 'INVALID_AMOUNT', 'مبلغ سند باید عددی معتبر و بزرگ‌تر از صفر باشد.', areq.requestId);
    }
    const amount = Math.round(rawAmount);
    const method: PaymentMethod = ['pos', 'cash', 'card_transfer', 'credit'].includes(req.body?.method)
      ? req.body.method
      : 'pos';
    const rawDate = String(req.body?.date || getTehranTodayYmd());
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTehranTodayYmd();
    const jmonth = isSafeJmonth(req.body?.jmonth) ? String(req.body.jmonth).trim() : ymdToJmonth(date);
    const rawPayrollKind = String(req.body?.payrollKind || '');
    const payrollKind: PayrollLedgerKind | undefined =
      kind === 'expense' && ['salary', 'commission', 'advance', 'bonus', 'settlement'].includes(rawPayrollKind)
        ? (rawPayrollKind as PayrollLedgerKind)
        : undefined;

    if (!title) {
      return sendError(res, 400, 'INVALID_LEDGER_ENTRY', 'عنوان و مبلغ معتبر الزامی است.', areq.requestId);
    }

    let linkedStaff: ProviderStaff | undefined;
    if (req.body?.staffId) {
      const sid = String(req.body.staffId).trim();
      linkedStaff = store.data.staff.find((st) => st.id === sid && st.providerId === provider.id);
      if (!linkedStaff) {
        return sendError(res, 404, 'STAFF_NOT_FOUND', 'پرسنل انتخاب‌شده متعلق به این مرکز نیست.', areq.requestId);
      }
    }

    const trustedNowIso = getTrustedNowIso();
    const recordedCycleKey = getCurrentJmonthKey();
    const entry: LedgerEntry = {
      id: `ldg-${crypto.randomUUID().slice(0, 8)}`,
      providerId: provider.id,
      kind,
      category,
      title,
      amount,
      method,
      date,
      jmonth,
      recordedCycleKey,
      payrollKind,
      note: req.body?.note ? sanitizeText(String(req.body.note), 240) : undefined,
      staffId: linkedStaff?.id,
      staffName: linkedStaff?.name,
      clientName: req.body?.clientName ? sanitizeText(String(req.body.clientName), 60) : undefined,
      createdAt: trustedNowIso,
    };

    recordMonthlyQuotaUsage(provider.id, 'ledgerTx', 1);
    store.data.ledger.unshift(entry);
    store.save();
    res.status(201).json({ entry });
  });

  router.delete('/provider/mine/ledger/:entryId', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const idx = store.data.ledger.findIndex((l) => l.id === req.params.entryId && l.providerId === provider.id);
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', 'سند حسابداری یافت نشد.', areq.requestId);
    store.data.ledger.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  // Staff, Leave Dates, Compensation Models & Self-Profile Account Sync
  router.post('/provider/mine/staff', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const ent = getProviderEntitlements(provider.id);
    if (!ent.limits.unlimitedAccess && ent.usage.staff >= ent.limits.maxStaff) {
      return sendError(
        res,
        403,
        'PLAN_LIMIT_REACHED',
        `سقف پرسنل/کاربر فعال در پلن رایگان (${ent.limits.maxStaff} نفر) تکمیل شده است. اطلاعات تیم فعلی شما محفوظ است؛ برای افزودن همکار جدید یکی از پلن‌های ۱، ۶ یا ۱۲ ماهه را فعال کنید.`,
        areq.requestId
      );
    }

    const name = sanitizeText(req.body?.name || '', 60);
    if (!name) return sendError(res, 400, 'NAME_REQUIRED', 'نام همکار را وارد کنید.', areq.requestId);

    const staffRole: StaffRoleType = req.body?.staffRole === 'support' ? 'support' : 'service';
    const employmentType: StaffEmploymentType = req.body?.employmentType === 'freelance' ? 'freelance' : 'in_house';
    const rawComp = String(req.body?.compensationType || (staffRole === 'support' ? 'fixed' : 'commission'));
    const compensationType: StaffCompensationType =
      rawComp === 'fixed' || rawComp === 'fixed_plus_commission' || rawComp === 'commission'
        ? staffRole === 'support'
          ? 'fixed'
          : rawComp
        : 'commission';

    const title = sanitizeText(req.body?.title || (staffRole === 'support' ? 'منشی و پذیرش' : 'متخصص سالن'), 60);
    const bio = sanitizeText(req.body?.bio || '', 200);
    const rawBase = Number(req.body?.baseSalary);
    const baseSalary =
      compensationType === 'commission'
        ? 0
        : Math.min(MAX_MONETARY_AMOUNT, Math.max(0, Number.isFinite(rawBase) ? Math.round(rawBase) : 0));
    const rawPct = Number(req.body?.commissionPct);
    const commissionPct =
      compensationType === 'fixed' || staffRole === 'support'
        ? 0
        : Math.min(90, Math.max(0, Number.isFinite(rawPct) ? rawPct : 35));
    const yearsExperience = Math.min(60, Math.max(0, Math.round(Number(req.body?.yearsExperience) || 2)));
    const avatarUrl = sanitizeStaffAvatar(req.body?.avatarUrl);

    const providerServiceIds = new Set(
      store.data.services.filter((s) => s.providerId === provider.id).map((s) => s.id)
    );
    const serviceIds =
      staffRole === 'support'
        ? []
        : Array.isArray(req.body?.serviceIds)
        ? (Array.from(
            new Set(req.body.serviceIds.map(String).filter((sid: string) => providerServiceIds.has(sid)))
          ) as string[])
        : undefined;

    const memberId = `stf-${crypto.randomUUID().slice(0, 8)}`;
    const sync = validateAndSyncStaffAccount({
      memberId,
      name,
      avatarUrl,
      staffRole,
      isActive: true,
      provider,
      rawMobile: req.body?.mobile,
      mobileProvided: req.body?.mobile !== undefined,
    });
    if (!sync.ok) {
      return sendError(res, sync.status, sync.code, sync.message, areq.requestId);
    }

    sync.apply();
    const member: ProviderStaff = {
      id: memberId,
      providerId: provider.id,
      name,
      title,
      staffRole,
      employmentType,
      compensationType,
      baseSalary,
      commissionPct,
      mobile: sync.mobile,
      linkedUserId: sync.linkedUserId,
      bio: bio || undefined,
      avatarUrl,
      yearsExperience,
      serviceIds: staffRole === 'support' ? [] : serviceIds && serviceIds.length > 0 ? serviceIds : undefined,
      ratingAvg: 4.8,
      ratingCount: 0,
      offDates: [],
      isActive: true,
    };
    store.data.staff.push(member);
    store.save();
    res.status(201).json({ member });
  });

  router.patch('/provider/mine/staff/:staffId', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const member = store.data.staff.find((st) => st.id === req.params.staffId && st.providerId === provider.id);
    if (!member) return sendError(res, 404, 'STAFF_NOT_FOUND', 'همکار یافت نشد.', areq.requestId);

    const nextName =
      typeof req.body?.name === 'string' && sanitizeText(req.body.name, 60)
        ? sanitizeText(req.body.name, 60)
        : member.name;
    const nextRole: StaffRoleType =
      req.body?.staffRole === 'support'
        ? 'support'
        : req.body?.staffRole === 'service'
        ? 'service'
        : member.staffRole === 'support'
        ? 'support'
        : 'service';
    const nextActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : member.isActive;
    if (!member.isActive && nextActive) {
      const ent = getProviderEntitlements(provider.id);
      if (!ent.limits.unlimitedAccess && ent.usage.staff >= ent.limits.maxStaff) {
        return sendError(
          res,
          403,
          'PLAN_LIMIT_REACHED',
          `سقف پرسنل و کاربر فعال در پلن رایگان (${ent.limits.maxStaff} نفر) تکمیل شده است. برای فعال‌سازی همکار جدید یکی از پلن‌های ۱، ۶ یا ۱۲ ماهه را انتخاب کنید.`,
          areq.requestId
        );
      }
    }
    const nextAvatar = req.body?.avatarUrl !== undefined ? sanitizeStaffAvatar(req.body.avatarUrl) : member.avatarUrl;

    const sync = validateAndSyncStaffAccount({
      memberId: member.id,
      name: nextName,
      avatarUrl: nextAvatar,
      staffRole: nextRole,
      isActive: nextActive,
      provider,
      rawMobile: req.body?.mobile,
      mobileProvided: req.body?.mobile !== undefined,
      currentMobile: member.mobile,
      prevLinkedUserId: member.linkedUserId,
    });
    if (!sync.ok) {
      return sendError(res, sync.status, sync.code, sync.message, areq.requestId);
    }

    sync.apply();
    member.name = nextName;
    if (typeof req.body?.title === 'string') {
      const cleaned = sanitizeText(req.body.title, 60);
      if (cleaned) member.title = cleaned;
    }
    if (typeof req.body?.bio === 'string') {
      member.bio = sanitizeText(req.body.bio, 200) || undefined;
    }
    member.avatarUrl = nextAvatar;
    member.staffRole = nextRole;
    if (req.body?.employmentType === 'freelance' || req.body?.employmentType === 'in_house') {
      member.employmentType = req.body.employmentType;
    }
    const rawComp = req.body?.compensationType;
    if (rawComp === 'fixed' || rawComp === 'commission' || rawComp === 'fixed_plus_commission') {
      member.compensationType = nextRole === 'support' ? 'fixed' : rawComp;
    } else if (nextRole === 'support') {
      member.compensationType = 'fixed';
    }
    const effectiveComp: StaffCompensationType = member.compensationType || 'commission';

    if (req.body?.baseSalary !== undefined) {
      const rawBase = Number(req.body.baseSalary);
      member.baseSalary = Math.min(MAX_MONETARY_AMOUNT, Math.max(0, Number.isFinite(rawBase) ? Math.round(rawBase) : 0));
    }
    if (req.body?.commissionPct !== undefined) {
      const rawPct = Number(req.body.commissionPct);
      member.commissionPct = Math.min(90, Math.max(0, Number.isFinite(rawPct) ? rawPct : 0));
    }
    if (effectiveComp === 'commission') member.baseSalary = 0;
    if (effectiveComp === 'fixed' || nextRole === 'support') member.commissionPct = 0;

    if (req.body?.yearsExperience !== undefined) {
      member.yearsExperience = Math.min(60, Math.max(0, Math.round(Number(req.body.yearsExperience) || 0)));
    }
    member.isActive = nextActive;
    member.mobile = sync.mobile;
    member.linkedUserId = sync.linkedUserId;

    if (nextRole === 'support') {
      member.serviceIds = [];
    } else if (Array.isArray(req.body?.serviceIds)) {
      const providerServiceIds = new Set(
        store.data.services.filter((s) => s.providerId === provider.id).map((s) => s.id)
      );
      const filtered = Array.from(
        new Set(req.body.serviceIds.map(String).filter((sid: string) => providerServiceIds.has(sid)))
      ) as string[];
      member.serviceIds = filtered.length > 0 ? filtered : [];
    }

    store.save();
    res.json({ member });
  });

  // SMS Reminders Queue, Template Settings & Manual Dispatch
  router.get('/provider/mine/sms-reminders', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    res.json({
      items: store.data.smsReminders.filter((r) => r.providerId === provider.id).slice(0, 120),
      enabled: provider.smsReminderEnabled !== false,
      template: provider.smsReminderTemplate || DEFAULT_SMS_REMINDER_TEMPLATE,
      smsGatewayConfigured: isSmsGatewayConfigured(),
    });
  });

  router.patch('/provider/mine/sms-settings', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    if (typeof req.body?.enabled === 'boolean') {
      provider.smsReminderEnabled = req.body.enabled;
    }
    if (typeof req.body?.template === 'string') {
      const cleaned = sanitizeText(req.body.template, 280).trim();
      provider.smsReminderTemplate = cleaned || DEFAULT_SMS_REMINDER_TEMPLATE;
    }
    store.save();
    res.json({
      enabled: provider.smsReminderEnabled !== false,
      template: provider.smsReminderTemplate || DEFAULT_SMS_REMINDER_TEMPLATE,
      smsGatewayConfigured: isSmsGatewayConfigured(),
    });
  });

  router.post('/provider/mine/bookings/:id/send-reminder', requireAuth(['provider_owner', 'admin']), async (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const ent = getProviderEntitlements(provider.id);
    if (!ent.limits.unlimitedAccess && ent.usage.monthlySms >= ent.limits.maxMonthlySms) {
      return sendError(
        res,
        403,
        'PLAN_LIMIT_REACHED',
        `سهمیه ماهانه پیامک یادآوری در پلن رایگان (${ent.limits.maxMonthlySms} پیامک در ماه) تکمیل شده است. اول ماه آینده از صفر شارژ می‌شود یا برای ارسال نامحدود پلن پولی را انتخاب کنید.`,
        areq.requestId
      );
    }

    const booking = store.data.bookings.find((b) => b.id === req.params.id && b.providerId === provider.id);
    if (!booking) return sendError(res, 404, 'BOOKING_NOT_FOUND', 'نوبت یافت نشد.', areq.requestId);

    const lastSent = manualSmsCooldown.get(booking.id) || 0;
    const trustedNowMs = getTrustedNowMs();
    const remainingSec = Math.ceil((60_000 - (trustedNowMs - lastSent)) / 1000);
    if (remainingSec > 0) {
      return sendError(
        res,
        429,
        'SMS_COOLDOWN',
        `لطفاً ${toFaDigits(remainingSec)} ثانیه دیگر برای ارسال مجدد پیامک صبر کنید.`,
        areq.requestId
      );
    }

    getOrInitQuotaBucket(provider.id, getCurrentJmonthKey());
    const out = await sendSmsReminderNow(provider, booking, 'manual');
    if (!out.ok) {
      return sendError(res, 400, 'INVALID_MOBILE', out.error, areq.requestId);
    }
    manualSmsCooldown.set(booking.id, getTrustedNowMs());
    recordMonthlyQuotaUsage(provider.id, 'sms', 1);
    addAppLog('info', areq.requestId, 'sms', `ارسال یادآور دستی برای نوبت ${booking.id} (${out.result.status})`);
    store.save();
    res.json({ reminder: out.log, booking, smsGatewayConfigured: isSmsGatewayConfigured() });
  });

  router.post('/provider/mine/sms-reminders/run-due', requireAuth(['provider_owner', 'admin']), async (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const summary = await processDueSmsReminders(provider.id);
    res.json({
      ...summary,
      items: store.data.smsReminders.filter((r) => r.providerId === provider.id).slice(0, 120),
      smsGatewayConfigured: isSmsGatewayConfigured(),
    });
  });

  router.post('/provider/mine/staff/:staffId/payout', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const member = store.data.staff.find((st) => st.id === req.params.staffId && st.providerId === provider.id);
    if (!member) return sendError(res, 404, 'STAFF_NOT_FOUND', 'همکار یافت نشد.', areq.requestId);

    const rawAmount = Number(req.body?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > MAX_MONETARY_AMOUNT) {
      return sendError(res, 400, 'INVALID_AMOUNT', 'مبلغ پرداخت باید عددی معتبر و بزرگ‌تر از صفر باشد.', areq.requestId);
    }
    const amount = Math.round(rawAmount);
    const rawKind = String(req.body?.payrollKind || 'settlement');
    const payrollKind: PayrollLedgerKind = ['salary', 'commission', 'advance', 'bonus', 'settlement'].includes(rawKind)
      ? (rawKind as PayrollLedgerKind)
      : 'settlement';
    const meta = PAYROLL_KIND_META[payrollKind];
    const method: PaymentMethod = ['pos', 'cash', 'card_transfer'].includes(req.body?.method)
      ? req.body.method
      : 'card_transfer';
    const rawDate = String(req.body?.date || getTehranTodayYmd());
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTehranTodayYmd();
    const jmonth = isSafeJmonth(req.body?.jmonth) ? String(req.body.jmonth).trim() : getTehranTodayJalali().jmonth;
    const note = req.body?.note ? sanitizeText(String(req.body.note), 240) : undefined;

    const entry: LedgerEntry = {
      id: `ldg-${crypto.randomUUID().slice(0, 8)}`,
      providerId: provider.id,
      kind: 'expense',
      category: meta.category,
      title: `${meta.titlePrefix} ${member.name} (${formatJalaliMonthTitle(jmonth)})`,
      amount,
      method,
      date,
      jmonth,
      payrollKind,
      note,
      staffId: member.id,
      staffName: member.name,
      createdAt: new Date().toISOString(),
    };
    store.data.ledger.unshift(entry);
    store.save();
    res.status(201).json({ entry });
  });

  // Payroll Adjustments (Bonus / Deduction)
  router.post('/provider/mine/staff/:staffId/adjustments', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const member = store.data.staff.find((st) => st.id === req.params.staffId && st.providerId === provider.id);
    if (!member) return sendError(res, 404, 'STAFF_NOT_FOUND', 'همکار یافت نشد.', areq.requestId);

    const kind = req.body?.kind === 'deduction' ? 'deduction' : 'bonus';
    const title = sanitizeText(req.body?.title || '', 120);
    const rawAmount = Number(req.body?.amount);
    if (!title) {
      return sendError(res, 400, 'TITLE_REQUIRED', 'عنوان پاداش یا کسور را وارد کنید.', areq.requestId);
    }
    if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > MAX_MONETARY_AMOUNT) {
      return sendError(res, 400, 'INVALID_AMOUNT', 'مبلغ معتبر و بزرگ‌تر از صفر وارد کنید.', areq.requestId);
    }
    const jmonth = isSafeJmonth(req.body?.jmonth) ? String(req.body.jmonth).trim() : getTehranTodayJalali().jmonth;

    const adjustment: StaffPayrollAdjustment = {
      id: `padj-${crypto.randomUUID().slice(0, 8)}`,
      providerId: provider.id,
      staffId: member.id,
      staffName: member.name,
      jmonth,
      kind,
      title,
      amount: Math.round(rawAmount),
      createdByUserId: areq.user!.id,
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(store.data.payrollAdjustments)) store.data.payrollAdjustments = [];
    store.data.payrollAdjustments.unshift(adjustment);
    store.save();
    res.status(201).json({ adjustment });
  });

  router.delete('/provider/mine/staff/adjustments/:adjId', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    if (!Array.isArray(store.data.payrollAdjustments)) {
      return sendError(res, 404, 'NOT_FOUND', 'ردیف تعدیل حقوق یافت نشد.', areq.requestId);
    }
    const idx = store.data.payrollAdjustments.findIndex(
      (a) => a.id === req.params.adjId && a.providerId === provider.id
    );
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', 'ردیف تعدیل حقوق یافت نشد.', areq.requestId);
    store.data.payrollAdjustments.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  router.put('/provider/mine/staff/:staffId/leave', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const member = store.data.staff.find((st) => st.id === req.params.staffId && st.providerId === provider.id);
    if (!member) return sendError(res, 404, 'STAFF_NOT_FOUND', 'متخصص یافت نشد.', areq.requestId);

    const rawDates = Array.isArray(req.body?.offDates) ? req.body.offDates : [];
    member.offDates = rawDates
      .map((d: unknown) => String(d).trim())
      .filter((d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .slice(0, 30);

    store.save();
    res.json({ member });
  });

  // Client Packages & Session Tracking
  router.post('/provider/mine/packages', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const clientId = String(req.body?.clientId || '');
    const client = store.data.salonClients.find((c) => c.id === clientId && c.providerId === provider.id);
    if (!client) return sendError(res, 404, 'CLIENT_NOT_FOUND', 'پرونده مشتری انتخاب‌شده یافت نشد.', areq.requestId);

    const title = sanitizeText(req.body?.title || '', 120);
    const totalSessions = Math.max(2, Math.min(30, Number(req.body?.totalSessions) || 6));
    const totalPrice = Math.max(100000, Number(req.body?.totalPrice) || 2000000);
    const paidAmount = Math.max(0, Math.min(totalPrice, Number(req.body?.paidAmount) || totalPrice));
    const nextDueDate =
      typeof req.body?.nextDueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.nextDueDate)
        ? req.body.nextDueDate
        : undefined;

    if (!title) return sendError(res, 400, 'TITLE_REQUIRED', 'عنوان پکیج را وارد کنید.', areq.requestId);

    const pkg: ClientPackage = {
      id: `cpkg-${crypto.randomUUID().slice(0, 8)}`,
      providerId: provider.id,
      clientId: client.id,
      clientName: client.name,
      clientMobile: client.mobile,
      title,
      totalSessions,
      usedSessions: 0,
      totalPrice,
      paidAmount,
      nextDueDate,
      status: 'active',
    };
    store.data.clientPackages.unshift(pkg);

    if (paidAmount > 0) {
      store.data.ledger.unshift({
        id: `ldg-${crypto.randomUUID().slice(0, 8)}`,
        providerId: provider.id,
        kind: 'income',
        category: 'فروش پکیج درمانی',
        title: `فروش ${title} (${client.name})`,
        amount: paidAmount,
        method: ['pos', 'cash', 'card_transfer'].includes(req.body?.method) ? req.body.method : 'pos',
        date: getTehranTodayYmd(),
        clientName: client.name,
        createdAt: new Date().toISOString(),
      });
      client.totalSpent += paidAmount;
    }

    store.save();
    res.status(201).json({ package: pkg });
  });

  router.post('/provider/mine/packages/:pkgId/consume', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const pkg = store.data.clientPackages.find((pk) => pk.id === req.params.pkgId && pk.providerId === provider.id);
    if (!pkg) return sendError(res, 404, 'PACKAGE_NOT_FOUND', 'پکیج یافت نشد.', areq.requestId);
    if (pkg.usedSessions >= pkg.totalSessions) {
      return sendError(res, 400, 'PACKAGE_COMPLETED', 'تمامی جلسات این پکیج مصرف شده است.', areq.requestId);
    }

    pkg.usedSessions += 1;
    pkg.lastSessionDate = getTehranTodayYmd();
    if (pkg.usedSessions >= pkg.totalSessions) {
      pkg.status = 'completed';
      pkg.nextDueDate = undefined;
    } else {
      pkg.nextDueDate = addDaysYmd(getTehranTodayYmd(), 28);
    }

    store.save();
    res.json({ package: pkg });
  });

  // Consumables Inventory & Kardex Connected to Accounting Ledger
  router.get('/provider/mine/inventory', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const items = store.data.inventory.filter((i) => i.providerId === provider.id);
    const movements = (store.data.inventoryMovements || [])
      .filter((m) => m.providerId === provider.id)
      .slice(0, 400);
    res.json({
      items,
      movements,
      summary: {
        totalSkus: items.length,
        totalUnits: items.reduce((s, i) => s + Math.max(0, i.stock), 0),
        lowStockCount: items.filter((i) => i.stock > 0 && i.stock <= i.minThreshold).length,
        outOfStockCount: items.filter((i) => i.stock <= 0).length,
        totalValue: items.reduce((s, i) => s + Math.max(0, i.stock) * Math.max(0, i.unitCost), 0),
      },
    });
  });

  router.post('/provider/mine/inventory', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const name = sanitizeText(req.body?.name || '', 100);
    if (!name) return sendError(res, 400, 'NAME_REQUIRED', 'نام قلم مصرفی الزامی است.', areq.requestId);

    const unit = sanitizeText(req.body?.unit || 'عدد', 24) || 'عدد';
    const sku = sanitizeText(req.body?.sku || '', 40) || undefined;
    const category = sanitizeText(req.body?.category || '', 50) || undefined;
    const supplier = sanitizeText(req.body?.supplier || '', 80) || undefined;
    const note = sanitizeText(req.body?.note || '', 240) || undefined;
    const rawExpiry = String(req.body?.expiryDate || '').trim();
    const expiryDate = /^\d{4}-\d{2}-\d{2}$/.test(rawExpiry) ? rawExpiry : undefined;

    const rawStock = Number(req.body?.stock);
    const stock = Number.isFinite(rawStock) ? Math.min(10_000, Math.max(0, Math.round(rawStock))) : 0;
    const rawMin = Number(req.body?.minThreshold);
    const minThreshold = Number.isFinite(rawMin) ? Math.min(10_000, Math.max(0, Math.round(rawMin))) : 3;
    const rawCost = Number(req.body?.unitCost);
    const unitCost = Number.isFinite(rawCost) ? Math.min(MAX_MONETARY_AMOUNT, Math.max(0, Math.round(rawCost))) : 0;

    const nowIso = new Date().toISOString();
    const item: InventoryItem = {
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      providerId: provider.id,
      name,
      sku,
      category,
      supplier,
      unit,
      stock: 0,
      minThreshold,
      unitCost,
      expiryDate,
      note,
      updatedAt: nowIso,
    };
    store.data.inventory.unshift(item);

    let movement: InventoryMovement | undefined;
    let ledgerEntry: LedgerEntry | undefined;
    if (stock > 0) {
      const actorRole = areq.user!.roles.includes('admin') && provider.ownerUserId !== areq.user!.id ? 'admin' : 'owner';
      const out = applyInventoryMovement({
        provider,
        item,
        type: 'restock',
        qty: stock,
        recordExpense: Boolean(req.body?.recordInitialExpense),
        method: req.body?.method,
        note: 'موجودی اولیه هنگام تعریف کالا',
        actor: areq.user!,
        actorRole,
      });
      if (out.ok) {
        movement = out.movement;
        ledgerEntry = out.ledgerEntry;
      }
    }

    store.save();
    res.status(201).json({ item, movement, ledgerEntry });
  });

  router.patch('/provider/mine/inventory/:itemId', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const item = store.data.inventory.find((i) => i.id === req.params.itemId && i.providerId === provider.id);
    if (!item) return sendError(res, 404, 'ITEM_NOT_FOUND', 'کالای انبار یافت نشد.', areq.requestId);

    if (typeof req.body?.name === 'string') {
      const cleaned = sanitizeText(req.body.name, 100);
      if (cleaned) item.name = cleaned;
    }
    if (typeof req.body?.unit === 'string') {
      const cleaned = sanitizeText(req.body.unit, 24);
      if (cleaned) item.unit = cleaned;
    }
    if (req.body?.sku !== undefined) item.sku = sanitizeText(String(req.body.sku || ''), 40) || undefined;
    if (req.body?.category !== undefined) item.category = sanitizeText(String(req.body.category || ''), 50) || undefined;
    if (req.body?.supplier !== undefined) item.supplier = sanitizeText(String(req.body.supplier || ''), 80) || undefined;
    if (req.body?.note !== undefined) item.note = sanitizeText(String(req.body.note || ''), 240) || undefined;
    if (req.body?.expiryDate !== undefined) {
      const rawExpiry = String(req.body.expiryDate || '').trim();
      item.expiryDate = /^\d{4}-\d{2}-\d{2}$/.test(rawExpiry) ? rawExpiry : undefined;
    }
    if (req.body?.minThreshold !== undefined) {
      const rawMin = Number(req.body.minThreshold);
      if (Number.isFinite(rawMin)) item.minThreshold = Math.min(10_000, Math.max(0, Math.round(rawMin)));
    }
    if (req.body?.unitCost !== undefined) {
      const rawCost = Number(req.body.unitCost);
      if (Number.isFinite(rawCost)) item.unitCost = Math.min(MAX_MONETARY_AMOUNT, Math.max(0, Math.round(rawCost)));
    }
    item.updatedAt = new Date().toISOString();
    store.save();
    res.json({ item });
  });

  router.delete('/provider/mine/inventory/:itemId', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const idx = store.data.inventory.findIndex((i) => i.id === req.params.itemId && i.providerId === provider.id);
    if (idx < 0) return sendError(res, 404, 'ITEM_NOT_FOUND', 'کالای انبار یافت نشد.', areq.requestId);
    store.data.inventory.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  router.post('/provider/mine/inventory/:itemId/adjust', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const item = store.data.inventory.find((i) => i.id === req.params.itemId && i.providerId === provider.id);
    if (!item) return sendError(res, 404, 'ITEM_NOT_FOUND', 'کالای انبار یافت نشد.', areq.requestId);

    const rawAction = String(req.body?.action || req.body?.type || 'consume');
    const allowed: InventoryMovementType[] = ['consume', 'restock', 'return', 'waste', 'adjustment'];
    if (!allowed.includes(rawAction as InventoryMovementType)) {
      return sendError(res, 400, 'INVALID_ACTION', 'نوع عملیات انبار معتبر نیست.', areq.requestId);
    }
    const type = rawAction as InventoryMovementType;

    let linkedStaff: ProviderStaff | undefined;
    if (req.body?.staffId) {
      const sid = String(req.body.staffId).trim();
      linkedStaff = store.data.staff.find((st) => st.id === sid && st.providerId === provider.id);
      if (!linkedStaff) {
        return sendError(res, 404, 'STAFF_NOT_FOUND', 'پرسنل انتخاب‌شده متعلق به این مرکز نیست.', areq.requestId);
      }
    }

    let linkedBookingId: string | undefined;
    if (req.body?.bookingId) {
      const bid = String(req.body.bookingId).trim();
      const bk = store.data.bookings.find((b) => b.id === bid && b.providerId === provider.id);
      if (!bk) {
        return sendError(res, 404, 'BOOKING_NOT_FOUND', 'نوبت انتخاب‌شده متعلق به این مرکز نیست.', areq.requestId);
      }
      linkedBookingId = bk.id;
    }

    const actorRole = areq.user!.roles.includes('admin') && provider.ownerUserId !== areq.user!.id ? 'admin' : 'owner';
    const out = applyInventoryMovement({
      provider,
      item,
      type,
      qty: req.body?.qty,
      newStock: req.body?.newStock,
      unitCost: req.body?.unitCost,
      staff: linkedStaff,
      bookingId: linkedBookingId,
      recordExpense: type === 'restock' ? req.body?.recordExpense !== false : false,
      method: req.body?.method,
      note: req.body?.note,
      actor: areq.user!,
      actorRole,
    });
    if (!out.ok) {
      return sendError(res, out.status, out.code, out.message, areq.requestId);
    }
    store.save();
    res.json({
      item: out.item,
      movement: out.movement,
      ledgerEntry: out.ledgerEntry,
      lowStockTriggered: out.lowStockTriggered,
    });
  });

  // ==================== SPECIALIST SELF-SERVICE PORTAL (Service Staff Only) ====================
  router.get('/staff/me', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const user = areq.user!;
    if (!user.roles.includes('provider_staff')) {
      return sendError(
        res,
        403,
        'STAFF_PROFILE_FORBIDDEN',
        'پروفایل عملکرد و درآمد فقط برای نیروهای سرویس‌دهنده فعال سالن در دسترس است.',
        areq.requestId
      );
    }
    const match = getActiveServiceStaffForUser(user);
    if (!match) {
      return sendError(
        res,
        403,
        'STAFF_PROFILE_FORBIDDEN',
        'حساب شما به عنوان متخصص سرویس‌دهنده فعال به هیچ سالنی متصل نیست.',
        areq.requestId
      );
    }

    const { staff, provider } = match;
    const todayJ = getTehranTodayJalali();
    const jmonth = isSafeJmonth(req.query.jmonth) ? String(req.query.jmonth).trim() : todayJ.jmonth;
    const report = computeSalonAccountingReport(provider.id, jmonth, 'month');
    const row = report.payrollRows.find((r) => r.staffId === staff.id);
    if (!row) {
      return sendError(res, 404, 'STAFF_NOT_FOUND', 'اطلاعات پروفایل متخصص یافت نشد.', areq.requestId);
    }

    const providerServices = store.data.services.filter((s) => s.providerId === provider.id && s.isActive);
    const serviceTitles =
      staff.serviceIds && staff.serviceIds.length > 0
        ? providerServices.filter((s) => staff.serviceIds!.includes(s.id)).map((s) => s.title)
        : providerServices.map((s) => s.title);

    const bookings = store.data.bookings
      .filter((b) => b.providerId === provider.id && b.staffId === staff.id)
      .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`))
      .slice(0, 120)
      .map((b) => ({
        id: b.id,
        customerName: b.customerName,
        serviceTitle: b.serviceTitle,
        date: b.date,
        startTime: b.startTime,
        endTime: b.endTime,
        status: b.status,
        priceSnapshot: b.priceSnapshot,
        source: b.source,
        paymentStatus: b.paymentStatus,
      }));

    const entryJmonth = (l: LedgerEntry) => (l.jmonth && isSafeJmonth(l.jmonth) ? l.jmonth : ymdToJmonth(l.date));
    const recentEarnings = store.data.ledger
      .filter(
        (l) =>
          l.providerId === provider.id &&
          l.staffId === staff.id &&
          l.kind === 'income' &&
          entryJmonth(l) === jmonth
      )
      .slice(0, 100)
      .map((l) => ({
        id: l.id,
        title: l.title,
        category: l.category,
        amount: l.amount,
        date: l.date,
        method: l.method,
        clientName: l.clientName,
      }));

    const reviews = store.data.reviews
      .filter((r) => r.providerId === provider.id && r.staffId === staff.id && r.status === 'published')
      .slice(0, 50)
      .map((r) => ({
        id: r.id,
        customerName: r.customerName,
        rating: r.rating,
        staffRating: r.staffRating,
        comment: r.comment,
        createdAt: r.createdAt,
      }));

    const allMyMovements = (store.data.inventoryMovements || []).filter(
      (m) => m.providerId === provider.id && m.staffId === staff.id
    );
    const monthWithdrawals = allMyMovements.filter(
      (m) => ymdToJmonth(m.date) === jmonth && (m.type === 'consume' || m.type === 'waste')
    );
    const totalWithdrawalsUnits = monthWithdrawals.reduce((s, m) => s + Math.abs(m.delta), 0);

    const inventory = store.data.inventory
      .filter((i) => i.providerId === provider.id)
      .map(toStaffInventoryItem);

    const payload: StaffSelfPortalResponse = {
      salon: {
        id: provider.id,
        displayName: provider.displayName,
        avatarUrl: provider.avatarUrl,
        neighborhood: provider.neighborhood,
      },
      profile: {
        id: staff.id,
        name: staff.name,
        title: staff.title,
        avatarUrl: staff.avatarUrl || '/avatars/avatar-f-1.svg',
        bio: staff.bio,
        yearsExperience: staff.yearsExperience,
        employmentType: row.employmentType,
        compensationType: row.compensationType,
        baseSalary: row.baseSalary,
        commissionPct: row.commissionPct,
        mobile: staff.mobile,
        ratingAvg: row.ratingAvg,
        ratingCount: row.ratingCount,
        serviceTitles,
        offDates: staff.offDates || [],
        isActive: staff.isActive,
      },
      jmonth,
      periodLabel: formatJalaliMonthTitle(jmonth),
      performance: {
        completedBookingsCount: row.completedBookingsCount,
        upcomingBookingsCount: row.upcomingBookingsCount,
        workedMinutes: row.workedMinutes,
        serviceRevenue: row.serviceRevenue,
        avgTicket:
          row.completedBookingsCount > 0 ? Math.round(row.serviceRevenue / row.completedBookingsCount) : 0,
        inventoryWithdrawalsCount: monthWithdrawals.length,
        totalWithdrawalsUnits,
      },
      payroll: {
        baseSalary: row.baseSalary,
        commissionPct: row.commissionPct,
        commissionBaseRevenue: row.serviceRevenue,
        earnedCommission: row.earnedCommission,
        bonuses: row.bonuses,
        deductions: row.deductions,
        advances: row.advances,
        grossEntitlement: row.grossEntitlement,
        netPayable: row.netPayable,
        paidSalary: row.paidSalary,
        paidCommission: row.paidCommission,
        paidTotal: row.paidTotal,
        pendingAmount: row.pendingAmount,
        adjustments: row.adjustments,
        payments: row.payments,
      },
      bookings,
      recentEarnings,
      reviews,
      inventory,
      myMovements: allMyMovements.slice(0, 120).map(toStaffInventoryMovement),
    };

    res.json(payload);
  });

  router.post('/staff/me/inventory/:itemId/withdraw', requireAuth(), (req, res) => {
    const areq = req as AuthedRequest;
    const user = areq.user!;
    if (!user.roles.includes('provider_staff')) {
      return sendError(
        res,
        403,
        'STAFF_PROFILE_FORBIDDEN',
        'فقط نیروهای سرویس‌دهنده فعال مجاز به ثبت برداشت از انبار هستند.',
        areq.requestId
      );
    }
    const match = getActiveServiceStaffForUser(user);
    if (!match) {
      return sendError(
        res,
        403,
        'STAFF_PROFILE_FORBIDDEN',
        'حساب شما به عنوان متخصص سرویس‌دهنده فعال به هیچ سالنی متصل نیست.',
        areq.requestId
      );
    }

    const { staff, provider } = match;
    const item = store.data.inventory.find((i) => i.id === req.params.itemId && i.providerId === provider.id);
    if (!item) return sendError(res, 404, 'ITEM_NOT_FOUND', 'کالای انبار یافت نشد.', areq.requestId);

    const rawType = String(req.body?.type || req.body?.action || 'consume');
    if (rawType !== 'consume' && rawType !== 'return') {
      return sendError(res, 400, 'INVALID_ACTION', 'فقط ثبت برداشت مصرفی یا مرجوعی به انبار مجاز است.', areq.requestId);
    }
    const rawQty = Number(req.body?.qty);
    if (!Number.isFinite(rawQty) || !Number.isInteger(rawQty) || rawQty < 1 || rawQty > 500) {
      return sendError(res, 400, 'INVALID_QUANTITY', 'تعداد باید عدد صحیح بین ۱ تا ۵۰۰ باشد.', areq.requestId);
    }

    let linkedBookingId: string | undefined;
    if (req.body?.bookingId) {
      const bid = String(req.body.bookingId).trim();
      const bk = store.data.bookings.find(
        (b) => b.id === bid && b.providerId === provider.id && b.staffId === staff.id
      );
      if (!bk) {
        return sendError(res, 403, 'BOOKING_FORBIDDEN', 'نوبت انتخاب‌شده متعلق به شما نیست.', areq.requestId);
      }
      linkedBookingId = bk.id;
    }

    const out = applyInventoryMovement({
      provider,
      item,
      type: rawType,
      qty: rawQty,
      staff,
      bookingId: linkedBookingId,
      recordExpense: false,
      note: req.body?.note,
      actor: user,
      actorRole: 'staff',
    });
    if (!out.ok) {
      return sendError(res, out.status, out.code, out.message, areq.requestId);
    }

    store.save();
    res.json({
      item: toStaffInventoryItem(out.item),
      movement: toStaffInventoryMovement(out.movement),
    });
  });

  // Salon Client CRM Notes, Recall Date & Debt Settlement
  router.post('/provider/mine/clients', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const name = sanitizeText(req.body?.name || '', 80);
    const mobile = sanitizeText(req.body?.mobile || '', 15);
    const notes = sanitizeText(req.body?.notes || '', 400);
    if (!name) return sendError(res, 400, 'NAME_REQUIRED', 'نام مراجعه‌کننده الزامی است.', areq.requestId);

    const parsedBirthday = loyalty.parseOptionalBirthday((req.body || {}) as Record<string, unknown>);
    if (!parsedBirthday.ok) {
      return sendError(res, 400, 'INVALID_BIRTHDAY', parsedBirthday.message, areq.requestId);
    }

    const client: SalonClient = {
      id: `cli-${crypto.randomUUID().slice(0, 8)}`,
      providerId: provider.id,
      name,
      mobile: mobile || 'ثبت‌نشده',
      notes,
      visitsCount: 0,
      totalSpent: 0,
      debtAmount: 0,
      loyaltyBalance: 0,
      noShowCount: 0,
      birthMonth: parsedBirthday.provided && !parsedBirthday.cleared ? parsedBirthday.birthMonth : undefined,
      birthDay: parsedBirthday.provided && !parsedBirthday.cleared ? parsedBirthday.birthDay : undefined,
      birthYear: parsedBirthday.provided && !parsedBirthday.cleared ? parsedBirthday.birthYear : undefined,
      lastVisitDate: getTehranTodayYmd(),
    };
    store.data.salonClients.unshift(client);
    if (client.birthMonth && client.birthDay) {
      loyalty.processUpcomingBirthdayReminders(provider.id);
    }
    store.save();
    res.status(201).json({ client });
  });

  router.patch('/provider/mine/clients/:clientId', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const client = store.data.salonClients.find((c) => c.id === req.params.clientId && c.providerId === provider.id);
    if (!client) return sendError(res, 404, 'CLIENT_NOT_FOUND', 'پرونده مشتری یافت نشد.', areq.requestId);

    if (typeof req.body?.notes === 'string') {
      client.notes = sanitizeText(req.body.notes, 400);
    }
    if (typeof req.body?.nextRecallDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.nextRecallDate)) {
      client.nextRecallDate = req.body.nextRecallDate;
    }
    if (typeof req.body?.recallServiceTitle === 'string') {
      client.recallServiceTitle = sanitizeText(req.body.recallServiceTitle, 100);
    }
    const parsedBirthday = loyalty.parseOptionalBirthday((req.body || {}) as Record<string, unknown>);
    if (!parsedBirthday.ok) {
      return sendError(res, 400, 'INVALID_BIRTHDAY', parsedBirthday.message, areq.requestId);
    }
    if (parsedBirthday.provided) {
      if (parsedBirthday.cleared) {
        client.birthMonth = undefined;
        client.birthDay = undefined;
        client.birthYear = undefined;
      } else {
        client.birthMonth = parsedBirthday.birthMonth;
        client.birthDay = parsedBirthday.birthDay;
        client.birthYear = parsedBirthday.birthYear;
        loyalty.processUpcomingBirthdayReminders(provider.id);
      }
    }

    if (typeof req.body?.settleDebtAmount === 'number' && req.body.settleDebtAmount > 0) {
      const paid = Math.min(client.debtAmount, req.body.settleDebtAmount);
      if (paid > 0) {
        client.debtAmount -= paid;
        client.totalSpent += paid;
        const method: PaymentMethod = ['pos', 'cash', 'card_transfer'].includes(req.body?.method)
          ? req.body.method
          : 'pos';
        store.data.ledger.unshift({
          id: `ldg-${crypto.randomUUID().slice(0, 8)}`,
          providerId: provider.id,
          kind: 'income',
          category: 'تسویه بدهی مشتری',
          title: `تسویه حساب دفتری (${client.name})`,
          amount: paid,
          method,
          date: getTehranTodayYmd(),
          clientName: client.name,
          createdAt: new Date().toISOString(),
        });
      }
    }

    store.save();
    res.json({ client });
  });

  // Client Full Dossier (Avatar, History at This Center, Packages, VIP Offers)
  router.get('/provider/mine/clients/:clientId/dossier', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const client = store.data.salonClients.find((c) => c.id === req.params.clientId && c.providerId === provider.id);
    if (!client) return sendError(res, 404, 'CLIENT_NOT_FOUND', 'پرونده مشتری یافت نشد.', areq.requestId);

    const dossier = buildCustomerDossierForProvider(provider.id, {
      customerName: client.name,
      customerMobile: client.mobile,
      customerAvatarUrl: client.avatarUrl,
    });
    res.json({ dossier });
  });

  // Direct Loyalty Wallet Gift (Cashback Bonus for Specific Client)
  router.post('/provider/mine/clients/:clientId/gift-cashback', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const client = store.data.salonClients.find((c) => c.id === req.params.clientId && c.providerId === provider.id);
    if (!client) return sendError(res, 404, 'CLIENT_NOT_FOUND', 'پرونده مشتری یافت نشد.', areq.requestId);

    const amount = Math.max(10000, Math.min(5000000, Math.round(Number(req.body?.amount) || 50000)));
    client.loyaltyBalance = (client.loyaltyBalance || 0) + amount;

    const registeredUser = store.data.users.find((u) => u.mobile === client.mobile);
    if (registeredUser) {
      addNotification({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: registeredUser.id,
        type: 'salon.message',
        channelIdentity: 'ok',
        title: `هدیه اعتبار کیف پول از ${provider.displayName}`,
        body: `مبلغ ${amount.toLocaleString('en-US')} تومان اعتبار هدیه وفاداری در کیف پول شما نزد ${provider.displayName} شارژ شد.`,
        senderProviderId: provider.id,
        senderProviderName: provider.displayName,
        senderAvatarUrl: provider.avatarUrl,
        cardKind: 'gift_card',
        createdAt: new Date().toISOString(),
      });
    }

    store.save();
    res.json({ client, giftedAmount: amount });
  });

  // Targeted VIP Service Discount / Loyalty Club Offer (Single Client or Full Salon Club)
  router.post('/provider/mine/vip-offers', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const ent = getProviderEntitlements(provider.id);
    if (!ent.limits.unlimitedAccess && ent.usage.monthlyVipOffers >= ent.limits.maxMonthlyVipOffers) {
      return sendError(
        res,
        403,
        'PLAN_LIMIT_REACHED',
        `سهمیه ماهانه ارسال پیشنهاد ویژه باشگاه مشتریان در پلن رایگان (${ent.limits.maxMonthlyVipOffers} مورد در ماه) تکمیل شده است. باشگاه مشتریان شما کاملاً محفوظ است و اول ماه آینده دوباره شارژ می‌شود.`,
        areq.requestId
      );
    }

    const targetScope: 'single' | 'club_all' = req.body?.targetScope === 'club_all' ? 'club_all' : 'single';
    const discountPct = Math.max(5, Math.min(60, Math.round(Number(req.body?.discountPct) || 15)));
    const validDays = Math.max(3, Math.min(90, Math.round(Number(req.body?.validDays) || 30)));
    const rawServiceId = typeof req.body?.serviceId === 'string' && req.body.serviceId !== 'any' ? req.body.serviceId : undefined;
    const service = rawServiceId
      ? store.data.services.find((s) => s.id === rawServiceId && s.providerId === provider.id)
      : undefined;
    const serviceTitle = service ? service.title : 'همه خدمات مرکز';
    const customMsg = sanitizeText(
      String(req.body?.message || `هدیه وفاداری ${discountPct}٪ برای «${serviceTitle}» در مراجعه بعدی شما.`),
      240
    );

    const trustedOfferNowMs = getTrustedNowMs();
    const expiresAt = new Date(trustedOfferNowMs + validDays * 86_400_000).toISOString();

    const targets: { customerUserId?: string; clientMobile: string; clientName: string }[] = [];

    if (targetScope === 'single') {
      const bookingId = typeof req.body?.bookingId === 'string' ? req.body.bookingId : '';
      const clientId = typeof req.body?.clientId === 'string' ? req.body.clientId : '';
      if (bookingId) {
        const bk = store.data.bookings.find((b) => b.id === bookingId && b.providerId === provider.id);
        if (!bk) return sendError(res, 404, 'BOOKING_NOT_FOUND', 'نوبت یافت نشد.', areq.requestId);
        const usr = store.data.users.find(
          (u) => u.id === bk.customerId || (bk.customerMobile && u.mobile === bk.customerMobile)
        );
        targets.push({
          customerUserId: usr?.id || (bk.customerId.startsWith('u-') ? bk.customerId : undefined),
          clientMobile: bk.customerMobile || usr?.mobile || 'ثبت‌نشده',
          clientName: bk.customerName,
        });
      } else if (clientId) {
        const cli = store.data.salonClients.find((c) => c.id === clientId && c.providerId === provider.id);
        if (!cli) return sendError(res, 404, 'CLIENT_NOT_FOUND', 'پرونده مشتری یافت نشد.', areq.requestId);
        const usr = store.data.users.find((u) => u.mobile === cli.mobile);
        targets.push({
          customerUserId: usr?.id,
          clientMobile: cli.mobile,
          clientName: cli.name,
        });
      } else {
        return sendError(res, 400, 'TARGET_REQUIRED', 'مشتری هدف یا نوبت باید مشخص شود.', areq.requestId);
      }
    } else {
      const seenKeys = new Set<string>();
      for (const cli of store.data.salonClients.filter((c) => c.providerId === provider.id)) {
        const usr = store.data.users.find((u) => u.mobile === cli.mobile);
        const key = usr?.id || `${cli.name}:${cli.mobile}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        targets.push({ customerUserId: usr?.id, clientMobile: cli.mobile, clientName: cli.name });
      }
      for (const bk of store.data.bookings.filter((b) => b.providerId === provider.id)) {
        const usr = store.data.users.find((u) => u.id === bk.customerId || (bk.customerMobile && u.mobile === bk.customerMobile));
        const key = usr?.id || `${bk.customerName}:${bk.customerMobile || ''}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        targets.push({
          customerUserId: usr?.id || (bk.customerId.startsWith('u-') ? bk.customerId : undefined),
          clientMobile: bk.customerMobile || usr?.mobile || 'ثبت‌نشده',
          clientName: bk.customerName,
        });
      }
      if (targets.length === 0) {
        return sendError(res, 400, 'NO_CLUB_CLIENTS', 'هنوز مشتری در پرونده باشگاه سالن ثبت نشده است.', areq.requestId);
      }
    }

    getOrInitQuotaBucket(provider.id, getCurrentJmonthKey());
    const createdOffers: ProviderCustomerOffer[] = [];
    for (const tgt of targets) {
      const code = `VIP-${crypto.randomUUID().slice(0, 5).toUpperCase()}`;
      const offer: ProviderCustomerOffer = {
        id: `vip-${crypto.randomUUID().slice(0, 8)}`,
        providerId: provider.id,
        providerName: provider.displayName,
        providerAvatarUrl: provider.avatarUrl,
        targetScope,
        customerUserId: tgt.customerUserId,
        clientMobile: tgt.clientMobile,
        clientName: tgt.clientName,
        serviceId: service?.id,
        serviceTitle,
        discountPct,
        code,
        message: customMsg,
        expiresAt,
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      store.data.providerCustomerOffers.unshift(offer);
      createdOffers.push(offer);

      if (tgt.customerUserId) {
        addNotification({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: tgt.customerUserId,
          type: 'salon.message',
          channelIdentity: 'ok',
          title: `تخفیف اختصاصی ${discountPct}٪ از ${provider.displayName}`,
          body: `${customMsg} (کد هدیه: ${code} · ویژه «${serviceTitle}»)`,
          senderProviderId: provider.id,
          senderProviderName: provider.displayName,
          senderAvatarUrl: provider.avatarUrl,
          cardKind: 'vip_offer',
          offerCode: code,
          createdAt: new Date().toISOString(),
        });
      }
    }

    recordMonthlyQuotaUsage(provider.id, 'vipOffers', Math.max(1, createdOffers.length));
    addAppLog(
      'info',
      areq.requestId,
      'provider-loyalty',
      `ارسال ${createdOffers.length} پیشنهاد تخفیف اختصاصی (${discountPct}٪ روی ${serviceTitle})`
    );
    store.save();
    res.status(201).json({ createdCount: createdOffers.length, offers: createdOffers });
  });

  // Direct Salon -> Customer Message (Single Client or Full Club)
  router.post('/provider/mine/messages', requireAuth(['provider_owner', 'admin']), async (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const msgGate = await consume('provider-msg', provider.id, 24 * 3600_000, 300, true);
    if (!msgGate.allowed) {
      return sendError(res, 429, 'MESSAGE_LIMIT', 'سقف ارسال پیام روزانه شما پر شده است.', areq.requestId);
    }
    const message = sanitizeText(String(req.body?.message || ''), 500);
    if (!message) {
      return sendError(res, 400, 'MESSAGE_REQUIRED', 'متن پیام نمی‌تواند خالی باشد.', areq.requestId);
    }

    const title =
      sanitizeText(String(req.body?.title || ''), 100) || `پیام جدید از ${provider.displayName}`;
    const offerCode = sanitizeText(String(req.body?.offerCode || ''), 32).toUpperCase() || undefined;
    const scope: 'single' | 'club_all' = req.body?.targetScope === 'club_all' ? 'club_all' : 'single';

    const recipients: { userId: string; name: string; mobile: string }[] = [];
    const seenUserIds = new Set<string>();

    const addUser = (usr: typeof store.data.users[number] | undefined, fallbackName?: string) => {
      if (!usr || seenUserIds.has(usr.id)) return;
      seenUserIds.add(usr.id);
      recipients.push({
        userId: usr.id,
        name: fallbackName || `${usr.firstName} ${usr.lastName}`.trim() || 'مشتری',
        mobile: usr.mobile,
      });
    };

    if (scope === 'single') {
      const clientId = typeof req.body?.clientId === 'string' ? req.body.clientId.trim() : '';
      const customerUserId = typeof req.body?.customerUserId === 'string' ? req.body.customerUserId.trim() : '';
      if (customerUserId) {
        // A salon may message ONLY people who are its own customers (client file or booking history).
        const target = getUserById(customerUserId);
        const isOwnCustomer =
          Boolean(target) &&
          (store.data.bookings.some((b) => b.providerId === provider.id && (b.customerId === customerUserId || (target && b.customerMobile === target.mobile))) ||
            store.data.salonClients.some((c) => c.providerId === provider.id && target && c.mobile === target.mobile));
        if (!isOwnCustomer) {
          return sendError(res, 403, 'NOT_YOUR_CUSTOMER', 'فقط به مشتریان خودتان می‌توانید پیام بفرستید.', areq.requestId);
        }
        addUser(target);
      } else if (clientId) {
        const cli = store.data.salonClients.find((c) => c.id === clientId && c.providerId === provider.id);
        if (!cli) return sendError(res, 404, 'CLIENT_NOT_FOUND', 'پرونده مشتری یافت نشد.', areq.requestId);
        addUser(store.data.users.find((u) => u.mobile === cli.mobile), cli.name);
      } else {
        return sendError(res, 400, 'TARGET_REQUIRED', 'مشتری گیرنده باید انتخاب شود.', areq.requestId);
      }
      if (recipients.length === 0) {
        return sendError(
          res,
          400,
          'RECIPIENT_NOT_REGISTERED',
          'این مشتری هنوز حساب کاربری ثبت‌شده در آراسته ندارد.',
          areq.requestId
        );
      }
    } else {
      for (const cli of store.data.salonClients.filter((c) => c.providerId === provider.id)) {
        addUser(store.data.users.find((u) => u.mobile === cli.mobile), cli.name);
      }
      for (const bk of store.data.bookings.filter((b) => b.providerId === provider.id)) {
        addUser(
          store.data.users.find((u) => u.id === bk.customerId || (bk.customerMobile && u.mobile === bk.customerMobile)),
          bk.customerName
        );
      }
      if (recipients.length > 2000) recipients.length = 2000;
      if (recipients.length === 0) {
        return sendError(
          res,
          400,
          'NO_CLUB_RECIPIENTS',
          'هنوز مشتری ثبت‌نام‌شده‌ای در باشگاه سالن شما وجود ندارد.',
          areq.requestId
        );
      }
    }

    const nowIso = new Date().toISOString();
    for (const r of recipients) {
      addNotification({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: r.userId,
        type: 'salon.message',
        channelIdentity: 'ok',
        title,
        body: message,
        senderProviderId: provider.id,
        senderProviderName: provider.displayName,
        senderAvatarUrl: provider.avatarUrl,
        cardKind: 'message',
        offerCode,
        createdAt: nowIso,
      });
    }


    addAppLog(
      'info',
      areq.requestId,
      'provider-messaging',
      `ارسال پیام سالن «${provider.displayName}» به ${recipients.length} مشتری`
    );
    store.save();
    res.status(201).json({ sentCount: recipients.length, recipients });
  });

  // Sent Messages, Stamp Cards & Customer Reactions Feed for Salon
  router.get('/provider/mine/sent-messages', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const items = store.data.notifications
      .filter((n) => n.senderProviderId === provider.id)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, 100)
      .map((n) => {
        const usr = store.data.users.find((u) => u.id === n.userId);
        return {
          ...n,
          recipientName: usr ? `${usr.firstName} ${usr.lastName}`.trim() || 'مشتری' : 'مشتری',
          recipientMobile: usr?.mobile || '',
        };
      });

    const reactionBreakdown: Record<string, number> = {};
    let reactedCount = 0;
    let unreadCount = 0;
    for (const item of items) {
      if (!item.readAt) unreadCount += 1;
      if (item.reaction || item.reactionNote) {
        reactedCount += 1;
        if (item.reaction) reactionBreakdown[item.reaction] = (reactionBreakdown[item.reaction] || 0) + 1;
      }
    }

    // Registered recipients list for composer dropdown
    const seen = new Set<string>();
    const recipients: { userId: string; clientId?: string; name: string; mobile: string }[] = [];
    for (const cli of store.data.salonClients.filter((c) => c.providerId === provider.id)) {
      const usr = store.data.users.find((u) => u.mobile === cli.mobile);
      if (!usr || seen.has(usr.id)) continue;
      seen.add(usr.id);
      recipients.push({ userId: usr.id, clientId: cli.id, name: cli.name, mobile: cli.mobile });
    }
    for (const bk of store.data.bookings.filter((b) => b.providerId === provider.id)) {
      const usr = store.data.users.find(
        (u) => u.id === bk.customerId || (bk.customerMobile && u.mobile === bk.customerMobile)
      );
      if (!usr || seen.has(usr.id)) continue;
      seen.add(usr.id);
      recipients.push({
        userId: usr.id,
        name: bk.customerName || `${usr.firstName} ${usr.lastName}`.trim() || 'مشتری',
        mobile: usr.mobile,
      });
    }

    res.json({
      items,
      recipients,
      stats: {
        totalSent: items.length,
        reactedCount,
        unreadCount,
        reactionBreakdown,
      },
    });
  });

  // ==================== PROVIDER CALENDAR, SCHEDULE & PROMOTIONS ====================
  router.get('/provider/mine/calendar', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const todayStr = getTehranTodayYmd();
    const todayJalali = getTehranTodayJalali();

    let jmonth = todayJalali.jmonth;
    const rawJMonth = typeof req.query.jmonth === 'string' ? req.query.jmonth.trim() : '';
    const rawLegacyMonth = typeof req.query.month === 'string' ? req.query.month.trim() : '';

    if (/^1[34]\d{2}-\d{2}$/.test(rawJMonth)) {
      const [, jmCheck] = rawJMonth.split('-').map(Number);
      if (jmCheck >= 1 && jmCheck <= 12) jmonth = rawJMonth;
    } else if (/^\d{4}-\d{2}$/.test(rawLegacyMonth)) {
      const [yCheck] = rawLegacyMonth.split('-').map(Number);
      if (yCheck >= 1300 && yCheck <= 1500) {
        jmonth = rawLegacyMonth;
      } else {
        const mapped = ymdToJalali(`${rawLegacyMonth}-15`);
        jmonth = `${mapped.jy}-${String(mapped.jm).padStart(2, '0')}`;
      }
    }

    const [jy, jm] = jmonth.split('-').map(Number);
    const daysInMonth = jalaliMonthLength(jy, jm);
    const jMonthName = JALALI_MONTHS[jm - 1] || '';

    const days = [];
    for (let jd = 1; jd <= daysInMonth; jd++) {
      const ymd = jalaliToYmd(jy, jm, jd);
      const sched = computeProviderDaySchedule(provider, ymd, 45);
      let status: 'closed' | 'full' | 'partial' | 'empty' = 'empty';
      if (sched.isClosed || sched.openSlotsCount === 0) status = 'closed';
      else if (sched.availableCount === 0) status = 'full';
      else if (sched.bookedCount > 0) status = 'partial';

      const occupancyPct =
        sched.openSlotsCount > 0
          ? Math.min(100, Math.round(((sched.openSlotsCount - sched.availableCount) / sched.openSlotsCount) * 100))
          : 0;

      const weekdayFaFull = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'][sched.weekday] || '';

      days.push({
        date: ymd,
        jalaliDay: toFaDigits(jd),
        jalaliYmd: formatJalaliSlash(ymd),
        jalaliMonth: jMonthName,
        weekdayFa: weekdayFaFull,
        weekdayIndex: sched.weekday,
        isToday: ymd === todayStr,
        status,
        isClosed: sched.isClosed,
        bookedCount: sched.bookedCount,
        availableCount: sched.availableCount,
        openSlotsCount: sched.openSlotsCount,
        occupancyPct,
        promo: sched.promo,
        blockedTimes: sched.override?.blockedTimes || [],
        customOpenTimes: sched.override?.customOpenTimes || [],
        slots: sched.slots,
      });
    }

    // 14-day forward gap summary for Marketing & Branding Specialist
    const upcomingEmptyDates: { date: string; jalaliLabel: string; availableCount: number }[] = [];
    for (let i = 0; i < 14; i++) {
      const ymd = addDaysYmd(todayStr, i);
      const sched = computeProviderDaySchedule(provider, ymd, 45);
      if (!sched.isClosed && sched.bookedCount === 0 && sched.availableCount >= 4) {
        upcomingEmptyDates.push({
          date: ymd,
          jalaliLabel: formatJalaliShortDay(ymd),
          availableCount: sched.availableCount,
        });
      }
    }

    res.json({
      month: jmonth,
      jmonth,
      jMonthTitle: formatJalaliMonthTitle(jmonth),
      today: todayStr,
      workingHours: provider.workingHours,
      days,
      upcomingEmptyDates,
      candidateSlots: CANDIDATE_TIME_SLOTS,
    });
  });

  router.put('/provider/mine/calendar/day', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const date = String(req.body?.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return sendError(res, 400, 'INVALID_DATE', 'فرمت تاریخ معتبر نیست.', areq.requestId);
    }

    const isClosed = Boolean(req.body?.isClosed);
    const blockedTimes = Array.isArray(req.body?.blockedTimes)
      ? req.body.blockedTimes.map(String).filter((t: string) => CANDIDATE_TIME_SLOTS.includes(t))
      : undefined;
    const customOpenTimes = Array.isArray(req.body?.customOpenTimes)
      ? req.body.customOpenTimes.map(String).filter((t: string) => CANDIDATE_TIME_SLOTS.includes(t))
      : undefined;

    let promo: DayPromo | undefined;
    if (req.body?.promo && typeof req.body.promo === 'object') {
      const title = sanitizeText(String(req.body.promo.title || ''), 100);
      const discountPct = Math.max(0, Math.min(70, Math.round(Number(req.body.promo.discountPct) || 0)));
      const isActive = Boolean(req.body.promo.isActive) && discountPct > 0;
      if (isActive && title) {
        const flags = checkComplianceTerms(title, store.data.settings.bannedAdTerms, provider.maxRiskTier);
        if (flags.length > 0) {
          return sendError(
            res,
            400,
            'PROMO_COMPLIANCE_BLOCKED',
            `طبق ضوابط نظام پزشکی (سطح ۳)، عنوان پیشنهاد روزانه نباید شامل واژه‌های «${flags.join('، ')}» باشد. می‌توانید از عباراتی مانند «پیشنهاد فصلی» یا «ظرفیت ویژه کلینیک» استفاده کنید.`,
            areq.requestId
          );
        }
        promo = {
          title,
          discountPct,
          isActive: true,
          note: req.body.promo.note ? sanitizeText(String(req.body.promo.note), 180) : undefined,
        };
      }
    }

    if (!provider.dayOverrides) provider.dayOverrides = {};
    provider.dayOverrides[date] = {
      date,
      isClosed,
      blockedTimes,
      customOpenTimes,
      promo,
    };

    store.save();
    res.json({ override: provider.dayOverrides[date] });
  });

  router.put('/provider/mine/working-hours', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    if (!Array.isArray(req.body?.workingHours)) {
      return sendError(res, 400, 'INVALID_SCHEDULE', 'برنامه ساعات کاری معتبر نیست.', areq.requestId);
    }

    const updated = [];
    for (const item of req.body.workingHours) {
      const weekday = Number(item?.weekday);
      if (weekday < 0 || weekday > 6) continue;
      const startTime = /^\d{2}:\d{2}$/.test(String(item?.startTime || '')) ? String(item.startTime) : '09:30';
      const endTime = /^\d{2}:\d{2}$/.test(String(item?.endTime || '')) ? String(item.endTime) : '20:00';
      updated.push({
        weekday,
        startTime,
        endTime,
        isOff: Boolean(item?.isOff),
      });
    }

    provider.workingHours = updated;
    store.save();
    res.json({ workingHours: provider.workingHours });
  });

  // ==================== AI MARKETING & BRANDING SPECIALIST ====================
  router.post('/provider/mine/marketing-assistant', requireAuth(['provider_owner', 'admin']), async (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    // Cost-abuse guard: the AI call is paid per request. Per salon: 8 per hour and 30 per day (fail closed).
    const aiHour = await consume('ai-marketing-h', provider.id, 3600_000, 8, true);
    const aiDay = await consume('ai-marketing-d', provider.id, 24 * 3600_000, 30, true);
    if (!aiHour.allowed || !aiDay.allowed) {
      res.setHeader('Retry-After', String(Math.max(aiHour.retryAfterSec, aiDay.allowed ? 0 : aiDay.retryAfterSec)));
      return sendError(res, 429, 'AI_LIMIT', 'سقف استفاده از دستیار هوش مصنوعی پر شده است. کمی بعد دوباره تلاش کنید.', areq.requestId);
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return sendError(
        res,
        503,
        'GEMINI_KEY_MISSING',
        'کلید هوش مصنوعی (GEMINI_API_KEY) در تنظیمات محیط سرور تعریف نشده است. لطفاً کلید را در بخش Secrets تنظیم کنید.',
        areq.requestId
      );
    }

    const services = store.data.services.filter((s) => s.providerId === provider.id && s.isActive);
    const bookings = store.data.bookings.filter((b) => b.providerId === provider.id);
    const clients = store.data.salonClients.filter((c) => c.providerId === provider.id);

    const todayTehran = getTehranTodayYmd();
    const upcomingEmpty: string[] = [];
    for (let i = 0; i < 14; i++) {
      const ymd = addDaysYmd(todayTehran, i);
      const sched = computeProviderDaySchedule(provider, ymd, 45);
      if (!sched.isClosed && sched.bookedCount === 0) upcomingEmpty.push(ymd);
    }

    const goal = sanitizeText(String(req.body?.goal || 'تکمیل ظرفیت روزهای خالی، تقویت برندینگ و جذب مشتری وفادار'), 220);

    const complianceRule =
      provider.maxRiskTier === 3
        ? `مهم (انطباق قانونی سطح ۳ نظام پزشکی): به هیچ وجه در متن بیوگرافی یا عنوان پیشنهادهای تبلیغاتی از واژه‌های ممنوعه («تخفیف»، «رایگان»، «هدیه»، «قرعه‌کشی»، «اقساط»، «تضمینی»، «بهترین»، «برترین»، «اولین») استفاده نکن! به جای آن از عبارات حرفه‌ای و مجاز مثل «پیشنهاد فصلی»، «ظرفیت ویژه»، «بسته مراقبتی»، «مشاوره تخصصی» استفاده کن.`
        : `کسب‌وکار در سطح غیرپزشکی/زیبایی است؛ می‌توانی پیشنهاد تخفیف درصدی جذاب برای روزهای خلوت ارائه دهی.`;

    const promptText = `
شما یک مدیر ارشد برندینگ و استراتژیست دیجیتال مارکتینگ برای سالن‌ها و کلینیک‌های زیبایی و سلامت در ایران هستید.
اطلاعات واقعی مرکز:
- نام مرکز: ${provider.displayName}
- نوع مرکز: ${provider.type === 'clinic' ? 'کلینیک تخصصی' : provider.type === 'salon' ? 'سالن زیبایی' : 'متخصص سیار'}
- محله: ${provider.neighborhood}
- معرفی فعلی: ${provider.bio}
- امتیاز مراجعان: ${provider.ratingAvg} از ۵ (${provider.ratingCount} نظر)
- تعداد پرونده مشتریان سالن: ${clients.length}
- تعداد کل نوبت‌های ثبت‌شده: ${bookings.length}
- خدمات فعال: ${services.map((s) => `${s.title} (${s.priceMin.toLocaleString('en-US')} تومان)`).join('، ')}
- تاریخ امروز به وقت تهران (شمسی): ${formatJalaliShortDay(todayTehran)} (${formatJalaliSlash(todayTehran)})
- روزهای پیش‌رو که کاملاً خالی هستند: ${upcomingEmpty.slice(0, 6).map((d) => `${formatJalaliShortDay(d)} ${formatJalaliSlash(d)} [کد: ${d}]`).join('، ') || 'ظرفیت رو به تکمیل است'}
- هدف درخواستی مدیر مرکز: ${goal}
- نکته مهم: در متن پیام‌ها و کپشن‌ها فقط از تاریخ شمسی ایرانی (مثل سه‌شنبه ۲۴ آذر) استفاده کن و در فیلد targetDate کد میلادی متناظر را قرار بده تا روی تقویم ثبت شود.

${complianceRule}

لطفاً به زبان فارسی حرفه‌ای، محترمانه، کاربردی و بومی‌سازی‌شده برای بازار زیبایی ایران خروجی JSON ساخت‌یافته تولید کن.
`;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptText,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              brandPositioning: {
                type: Type.OBJECT,
                properties: {
                  headline: { type: Type.STRING },
                  suggestedBio: { type: Type.STRING },
                  brandVoiceTip: { type: Type.STRING },
                },
                required: ['headline', 'suggestedBio', 'brandVoiceTip'],
              },
              emptySlotCampaign: {
                type: Type.OBJECT,
                properties: {
                  targetDate: { type: Type.STRING },
                  suggestedPromoTitle: { type: Type.STRING },
                  suggestedDiscountPct: { type: Type.NUMBER },
                  hookMessage: { type: Type.STRING },
                },
                required: ['targetDate', 'suggestedPromoTitle', 'suggestedDiscountPct', 'hookMessage'],
              },
              socialContent: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    format: { type: Type.STRING },
                    title: { type: Type.STRING },
                    caption: { type: Type.STRING },
                    cta: { type: Type.STRING },
                  },
                  required: ['format', 'title', 'caption', 'cta'],
                },
              },
              retentionPlaybook: {
                type: Type.OBJECT,
                properties: {
                  recallMessage: { type: Type.STRING },
                  loyaltyAdvice: { type: Type.STRING },
                },
                required: ['recallMessage', 'loyaltyAdvice'],
              },
            },
            required: ['brandPositioning', 'emptySlotCampaign', 'socialContent', 'retentionPlaybook'],
          },
        },
      });

      const rawText = response.text || '';
      const plan = JSON.parse(rawText);

      // Ensure targetDate falls back safely to one of upcomingEmpty if model omitted valid date format
      if (plan?.emptySlotCampaign && !/^\d{4}-\d{2}-\d{2}$/.test(String(plan.emptySlotCampaign.targetDate || ''))) {
        plan.emptySlotCampaign.targetDate = upcomingEmpty[0] || todayTehran;
      }

      addAppLog('info', areq.requestId, 'marketing-ai', `تولید برنامه مارکتینگ و برندینگ برای ${provider.displayName}`);
      store.save();
      res.json({ plan, analyzedEmptyDates: upcomingEmpty.length });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در ارتباط با سرویس هوش مصنوعی';
      return sendError(
        res,
        502,
        'AI_GENERATION_FAILED',
        `تولید برنامه مارکتینگ با خطا مواجه شد: ${msg}`,
        areq.requestId
      );
    }
  });

  router.patch('/provider/mine', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      (!config.isProd && areq.user!.roles.includes('admin') ? store.data.providers[0] : undefined);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل ارائه‌دهنده یافت نشد.', areq.requestId);

    if (typeof req.body?.bio === 'string') {
      const flags = checkComplianceTerms(req.body.bio, store.data.settings.bannedAdTerms, provider.maxRiskTier);
      if (flags.length > 0) {
        return sendError(
          res,
          400,
          'COMPLIANCE_VIOLATION',
          `در متن معرفی خدمات پزشکی استفاده از واژه‌های «${flags.join('، ')}» طبق ضوابط تبلیغاتی مجاز نیست.`,
          areq.requestId
        );
      }
      provider.bio = sanitizeText(req.body.bio, 500);
    }
    if (typeof req.body?.contactVisibility === 'string' && ['hidden', 'verified', 'all'].includes(req.body.contactVisibility)) {
      provider.contactVisibility = req.body.contactVisibility;
    }
    if (typeof req.body?.autoConfirm === 'boolean') {
      provider.autoConfirm = req.body.autoConfirm;
    }
    if (typeof req.body?.cashbackPct === 'number') {
      provider.cashbackPct = Math.max(0, Math.min(25, Math.round(req.body.cashbackPct)));
    }
    if (typeof req.body?.cancelPolicyHours === 'number') {
      provider.cancelPolicyHours = Math.max(1, Math.min(72, req.body.cancelPolicyHours));
    }
    if (Array.isArray(req.body?.links)) {
      const cleanedLinks = [];
      for (const l of req.body.links) {
        if (!['whatsapp', 'bale', 'instagram', 'website'].includes(l.kind)) continue;
        const safeUrl = validateExternalUrl(String(l.value || ''), l.kind);
        if (safeUrl) cleanedLinks.push({ kind: l.kind, value: safeUrl, isActive: Boolean(l.isActive) });
      }
      provider.links = cleanedLinks;
    }
    store.save();
    res.json({ provider });
  });

  router.post('/provider/mine/services', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = store.data.providers.find((p) => p.ownerUserId === areq.user!.id);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const ent = getProviderEntitlements(provider.id);
    if (!ent.limits.unlimitedAccess && ent.usage.services >= ent.limits.maxServices) {
      return sendError(
        res,
        403,
        'PLAN_LIMIT_REACHED',
        `سقف تعریف خدمت در پلن رایگان (${ent.limits.maxServices} خدمت) تکمیل شده است. خدمات فعلی شما فعال و قابل رزرو هستند؛ برای ثبت خدمات بیشتر یکی از پلن‌های ۱، ۶ یا ۱۲ ماهه را انتخاب کنید.`,
        areq.requestId
      );
    }

    const serviceTypeId = Number(req.body?.serviceTypeId);
    const st = store.data.serviceTypes.find((s) => s.id === serviceTypeId && s.kind === 'service');
    if (!st) return sendError(res, 400, 'INVALID_CATEGORY', 'دسته‌بندی خدمت معتبر نیست.', areq.requestId);

    if (st.riskTier > provider.maxRiskTier) {
      return sendError(
        res,
        403,
        'RISK_TIER_DENIED',
        `برای ثبت خدمات «${st.name}» (سطح ${st.riskTier}) ابتدا باید مدارک نظام پزشکی/تخصصی را در بخش احراز هویت تأیید کنید.`,
        areq.requestId
      );
    }

    const title = sanitizeText(req.body?.title || '', 120);
    const description = sanitizeText(req.body?.description || '', 300);
    const flags = checkComplianceTerms(`${title} ${description}`, store.data.settings.bannedAdTerms, st.riskTier);
    if (flags.length > 0) {
      return sendError(
        res,
        400,
        'AD_RULES_VIOLATION',
        `طبق قوانین نظام پزشکی برای خدمات سطح ۳، عبارات تشویقی/تضمین («${flags.join('، ')}») مجاز نیستند.`,
        areq.requestId
      );
    }

    const rawRepeat = Number(req.body?.repeatIntervalDays);
    const repeatIntervalDays =
      req.body?.repeatIntervalDays !== undefined && req.body?.repeatIntervalDays !== '' && Number.isFinite(rawRepeat)
        ? Math.max(0, Math.min(365, Math.round(rawRepeat)))
        : undefined;

    const newService: ProviderService = {
      id: `srv-${crypto.randomUUID().slice(0, 8)}`,
      providerId: provider.id,
      serviceTypeId,
      title,
      description,
      audience: ['women', 'men', 'both'].includes(req.body?.audience) ? req.body.audience : 'both',
      deliveryMode: ['in_place', 'at_customer', 'both'].includes(req.body?.deliveryMode) ? req.body.deliveryMode : 'in_place',
      priceMin: Math.max(100000, Number(req.body?.priceMin) || 500000),
      priceMax: Math.max(100000, Number(req.body?.priceMax) || Number(req.body?.priceMin) || 700000),
      durationMin: Math.max(15, Math.min(240, Number(req.body?.durationMin) || 45)),
      repeatIntervalDays,
      isActive: true,
    };

    store.data.services.push(newService);
    store.save();
    res.status(201).json({ service: newService });
  });

  router.patch('/provider/mine/services/:serviceId', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);
    const service = store.data.services.find((s) => s.id === req.params.serviceId && s.providerId === provider.id);
    if (!service) return sendError(res, 404, 'SERVICE_NOT_FOUND', 'خدمت یافت نشد.', areq.requestId);
    if (typeof req.body?.isActive === 'boolean') {
      if (!service.isActive && req.body.isActive) {
        const ent = getProviderEntitlements(provider.id);
        if (!ent.limits.unlimitedAccess && ent.usage.services >= ent.limits.maxServices) {
          return sendError(
            res,
            403,
            'PLAN_LIMIT_REACHED',
            `سقف تعریف خدمت در پلن رایگان (${ent.limits.maxServices} خدمت) تکمیل شده است. برای فعال‌سازی خدمت بیشتر پلن پولی را انتخاب کنید.`,
            areq.requestId
          );
        }
      }
      service.isActive = req.body.isActive;
    }
    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'repeatIntervalDays')) {
      if (req.body.repeatIntervalDays === null || req.body.repeatIntervalDays === '') {
        service.repeatIntervalDays = undefined;
      } else {
        const val = Number(req.body.repeatIntervalDays);
        if (!Number.isFinite(val) || val < 0 || val > 365) {
          return sendError(res, 400, 'INVALID_INTERVAL', 'دوره یادآوری ترمیم باید بین ۰ تا ۳۶۵ روز باشد.', areq.requestId);
        }
        service.repeatIntervalDays = Math.round(val);
      }
    }
    store.save();
    res.json({ service });
  });

  router.delete('/provider/mine/services/:serviceId', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = getProviderForOwner(areq.user!);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);
    const idx = store.data.services.findIndex((s) => s.id === req.params.serviceId && s.providerId === provider.id);
    if (idx < 0) return sendError(res, 404, 'SERVICE_NOT_FOUND', 'خدمت یافت نشد.', areq.requestId);
    store.data.services.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  router.put('/provider/mine/service-area', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = store.data.providers.find((p) => p.ownerUserId === areq.user!.id);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const mode = req.body?.mode === 'polygon' ? 'polygon' : 'radius';
    const center = req.body?.center || provider.location;
    const radiusM = Math.min(50000, Math.max(500, Number(req.body?.radiusM) || 8000));
    const polygon = Array.isArray(req.body?.polygon) ? req.body.polygon.slice(0, 20) : [];

    if (mode === 'polygon' && polygon.length < 3) {
      return sendError(res, 400, 'INVALID_POLYGON', 'برای ترسیم محدوده چندضلعی حداقل ۳ نقطه روی نقشه انتخاب کنید.', areq.requestId);
    }

    provider.serviceArea = {
      providerId: provider.id,
      mode,
      center,
      radiusM,
      polygon,
      travelFeeRule: {
        freeKm: Math.max(0, Number(req.body?.travelFeeRule?.freeKm) || 3),
        perKm: Math.max(0, Number(req.body?.travelFeeRule?.perKm) || 30000),
      },
      minOrder: Math.max(0, Number(req.body?.minOrder) || 500000),
      isActive: req.body?.isActive !== false,
    };

    store.save();
    res.json({ serviceArea: provider.serviceArea });
  });

  router.post(
    '/provider/mine/media',
    requireAuth(['provider_owner', 'admin']),
    express.raw({ type: ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'], limit: '50mb' }),
    (req, res) => {
      const areq = req as AuthedRequest;
      const provider = getProviderForOwner(areq.user!);
      if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل سرویس‌دهنده یافت نشد.', areq.requestId);
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length === 0) {
        return sendError(res, 400, 'EMPTY_FILE', 'فایل خالی است. یک عکس یا ویدیوی معتبر انتخاب کنید.', areq.requestId);
      }
      if (buf.length > MAX_PROVIDER_MEDIA_UPLOAD_BYTES) {
        return sendError(res, 413, 'FILE_TOO_LARGE', 'حداکثر حجم هر عکس یا ویدیو ۵۰ مگابایت است.', areq.requestId);
      }
      const detected = detectSafeProviderMediaType(buf, req.header('content-type') || '');
      if (!detected) {
        return sendError(res, 400, 'INVALID_MEDIA', 'فرمت فایل پشتیبانی نمی‌شود. PNG، JPG، WebP، MP4، MOV یا WebM انتخاب کنید.', areq.requestId);
      }
      fs.mkdirSync(STUDIO_UPLOADS_DIR, { recursive: true });
      const id = crypto.randomUUID();
      const filename = `${id}.${detected.ext}`;
      const targetPath = path.resolve(STUDIO_UPLOADS_DIR, filename);
      if (!targetPath.startsWith(STUDIO_UPLOADS_DIR + path.sep)) {
        return sendError(res, 400, 'INVALID_PATH', 'مسیر ذخیره نامعتبر است.', areq.requestId);
      }
      fs.writeFileSync(targetPath, buf);
      addAudit(areq.user!.id, 'provider', 'provider.media.uploaded', 'provider_media', id, { mime: detected.mime, size: buf.length, mediaKind: detected.mediaKind }, areq.requestId);
      res.status(201).json({
        media: {
          id,
          filename,
          url: `/api/v1/media/${filename}`,
          mime: detected.mime,
          mediaKind: detected.mediaKind,
          size: buf.length,
        },
      });
    }
  );

  router.post('/provider/mine/portfolio', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider = store.data.providers.find((p) => p.ownerUserId === areq.user!.id);
    if (!provider) return sendError(res, 404, 'NOT_FOUND', 'پروفایل یافت نشد.', areq.requestId);

    const ent = getProviderEntitlements(provider.id);
    if (!ent.limits.unlimitedAccess && ent.usage.portfolio >= ent.limits.maxPortfolio) {
      return sendError(
        res,
        403,
        'PLAN_LIMIT_REACHED',
        `سقف گالری نمونه‌کار در پلن رایگان (${ent.limits.maxPortfolio} مورد) تکمیل شده است. نمونه‌کارهای قبلی محفوظ هستند؛ برای آپلود بیشتر به پلن پولی ارتقا دهید.`,
        areq.requestId
      );
    }
    if (!ent.limits.unlimitedAccess && ent.usage.monthlyStories >= ent.limits.maxMonthlyStories) {
      return sendError(
        res,
        403,
        'PLAN_LIMIT_REACHED',
        `سهمیه ماهانه استوری و نمونه‌کار جدید متخصص در پلن رایگان (${ent.limits.maxMonthlyStories} مورد در ماه) تکمیل شده است. اول ماه آینده از صفر شارژ می‌شود یا پلن پولی را فعال کنید.`,
        areq.requestId
      );
    }

    const isBeforeAfter = Boolean(req.body?.isBeforeAfter);
    const placement: PortfolioItem['placement'] = req.body?.placement === 'story' ? 'story' : 'portfolio';
    const service = store.data.services.find((s) => s.id === req.body?.serviceId && s.providerId === provider.id);
    const staffMember = req.body?.staffId
      ? store.data.staff.find(
          (sm) => sm.id === String(req.body.staffId) && sm.providerId === provider.id && sm.staffRole !== 'support'
        )
      : undefined;
    const st = service ? store.data.serviceTypes.find((t) => t.id === service.serviceTypeId) : undefined;
    const forbidBeforeAfter = Boolean(st?.adRules?.forbidBeforeAfter || provider.maxRiskTier === 3);
    const submittedMediaUrl = String(req.body?.mediaUrl || req.body?.imageUrl || '').trim();
    const safeMediaUrl = /^\/api\/v1\/media\/[a-f0-9-]{36}\.(png|jpg|webp|mp4|webm|mov)$/.test(submittedMediaUrl)
      ? submittedMediaUrl
      : sanitizeStudioImageUrl(submittedMediaUrl) || '/src/assets/images/portfolio_hydrafacial_glow_1797497276666.jpg';
    const mediaKind = req.body?.mediaKind === 'video' || /\.(mp4|webm|mov)$/.test(safeMediaUrl) ? 'video' : 'image';

    const item = {
      id: `pf-${crypto.randomUUID().slice(0, 8)}`,
      providerId: provider.id,
      serviceId: service?.id,
      staffId: staffMember?.id,
      staffName: staffMember?.name,
      title: sanitizeText(req.body?.title || 'نمونه‌کار کلینیک', 120),
      caption: typeof req.body?.caption === 'string' ? sanitizeText(req.body.caption, 240) : undefined,
      categoryLabel: service ? sanitizeText(service.title, 40) : 'نمونه‌کار',
      imageUrl: safeMediaUrl,
      beforeImageUrl: isBeforeAfter ? '/src/assets/images/provider_skincare_facial_1797239265278.jpg' : undefined,
      afterImageUrl: isBeforeAfter ? safeMediaUrl : undefined,
      clientConsent: Boolean(req.body?.clientConsent),
      isHiddenByPolicy: isBeforeAfter && forbidBeforeAfter,
      mediaKind: mediaKind as 'image' | 'video',
      placement,
      expiresAt: placement === 'story' ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() : undefined,
      createdAt: getTrustedNowIso(),
    };

    recordMonthlyQuotaUsage(provider.id, 'stories', 1);
    store.data.portfolio.unshift(item);
    store.save();
    res.status(201).json({ item, hiddenByMedicalPolicy: item.isHiddenByPolicy });
  });

  router.get('/provider/mine/ad-reports', requireAuth(['provider_owner', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const provider =
      store.data.providers.find((p) => p.ownerUserId === areq.user!.id) ||
      store.data.providers[0];
    const campaign =
      store.data.campaigns.find((c) => c.id === req.query.campaignId) ||
      store.data.campaigns.find((c) => c.advertiserProviderId === provider.id) ||
      store.data.campaigns[0];

    const daily = store.data.adDailyStats.filter((d) => d.campaignId === campaign.id);
    const totals = daily.reduce(
      (acc, d) => ({
        impressions: acc.impressions + d.impressions,
        clicks: acc.clicks + d.clicks,
        profileViews: acc.profileViews + d.profileViews,
        bookingStarts: acc.bookingStarts + d.bookingStarts,
        bookings: acc.bookings + d.bookings,
      }),
      { impressions: 0, clicks: 0, profileViews: 0, bookingStarts: 0, bookings: 0 }
    );

    const ctr = totals.impressions ? Number(((totals.clicks / totals.impressions) * 100).toFixed(2)) : 0;
    const avgServicePrice = 1350000;
    const costPerBooking = totals.bookings ? Math.round(campaign.spent / totals.bookings) : 0;
    const estimatedRoas = campaign.spent ? Number(((totals.bookings * avgServicePrice) / campaign.spent).toFixed(1)) : 0;

    // 7 days x 8 three-hour blocks heatmap
    const heatmap = [
      [12, 18, 35, 62, 84, 92, 68, 25],
      [10, 22, 40, 70, 88, 95, 72, 30],
      [14, 24, 38, 66, 80, 88, 64, 28],
      [16, 28, 45, 72, 91, 98, 76, 34],
      [20, 34, 52, 78, 95, 100, 82, 40],
      [24, 42, 65, 86, 94, 88, 70, 32],
      [18, 30, 48, 60, 74, 78, 56, 22],
    ];

    const report: AdReportData = {
      campaign,
      summary: {
        ...totals,
        ctr,
        costPerBooking,
        estimatedRoas,
        avgServicePrice,
      },
      daily,
      heatmap,
      audienceSplit: {
        womenPct: campaign.targeting.audience === 'men' ? 0 : 78,
        menPct: campaign.targeting.audience === 'men' ? 100 : 22,
        mobilePct: 89,
        desktopPct: 11,
        topNeighborhoods: [
          { name: 'جردن و ونک', pct: 34 },
          { name: 'سعادت‌آباد', pct: 28 },
          { name: 'الهیه و فرشته', pct: 22 },
          { name: 'شهرک غرب', pct: 16 },
        ],
      },
      benchmarkCtr: 4.1,
    };
    res.json(report);
  });

  type SubscriptionPurchaseCtx = {
    plan: SubscriptionPlan;
    subjectType: 'provider' | 'seller';
    subjectId: string;
    subjectName: string;
    ownerUserId: string;
    actor: User;
    requestId: string;
  };

  /** Applies a (paid or free) subscription purchase. Called only after payment is VERIFIED (or for free plans). */
  const activateSubscriptionPurchase = (ctx: SubscriptionPurchaseCtx) => {
    const { plan, subjectType, subjectId, subjectName, ownerUserId } = ctx;
    const areq = { user: ctx.actor, requestId: ctx.requestId };
    // Server-authoritative duration, pricing & DB clock (never trust client-supplied amounts or timestamps)
    const durationMonths = getPlanDurationMonths(plan);
    const durationDays = getDurationDays(durationMonths);
    const totalPrice = getPlanTotalPrice(plan);
    const isFreeSelection = totalPrice === 0;
    const nowMs = getTrustedNowMs();
    const nowIso = new Date(nowMs).toISOString();
    const invoiceNo = isFreeSelection ? `ARS-FREE-${crypto.randomBytes(2).toString('hex').toUpperCase()}` : `ARS-SUB-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    let subscription = store.data.subscriptions.find(
      (s) => s.subjectType === subjectType && s.subjectId === subjectId
    );
    const existingEndMs = subscription ? new Date(subscription.endsAt).getTime() : 0;
    const isStacking = Boolean(
      !isFreeSelection && subscription && subscription.status === 'active' && !subscription.isPromo && Number.isFinite(existingEndMs) && existingEndMs > nowMs
    );
    const startBaseMs = isStacking ? existingEndMs : nowMs;
    const nextEndsAt = new Date(startBaseMs + durationDays * 86_400_000).toISOString();

    if (subscription) {
      subscription.planId = plan.id;
      subscription.planName = plan.name;
      subscription.durationMonths = durationMonths;
      subscription.status = isFreeSelection ? 'trial' : 'active';
      subscription.isPromo = isFreeSelection;
      subscription.startsAt = isStacking ? subscription.startsAt : nowIso;
      subscription.endsAt = nextEndsAt;
      subscription.amountPaid = totalPrice;
      subscription.activatedAt = nowIso;
      subscription.lastPaymentRef = invoiceNo;
      subscription.expiryReminderSentForEndsAt = undefined;
      subscription.expiryReminderSentAt = undefined;
    } else {
      subscription = {
        id: `sub-${crypto.randomUUID().slice(0, 8)}`,
        subjectType,
        subjectId,
        planId: plan.id,
        planName: plan.name,
        durationMonths,
        status: isFreeSelection ? 'trial' : 'active',
        startsAt: nowIso,
        endsAt: nextEndsAt,
        isPromo: isFreeSelection,
        amountPaid: totalPrice,
        activatedAt: nowIso,
        lastPaymentRef: invoiceNo,
      };
      store.data.subscriptions.unshift(subscription);
    }

    let tx: PlatformTransaction | undefined;
    if (!isFreeSelection) {
      tx = {
        id: `ptx-${crypto.randomUUID().slice(0, 8)}`,
        kind: 'income',
        category: subjectType === 'seller' ? 'اشتراک فروشنده' : 'اشتراک سالن و کلینیک',
        title: `فعال‌سازی آنی ${plan.name} — ${subjectName}`,
        amount: totalPrice,
        method: 'gateway',
        date: getTrustedYmd(),
        note: `پرداخت آزمایشی/شبیه‌سازی‌شده (${durationMonths} ماهه) · کد پیگیری ${invoiceNo}`,
        referenceId: subscription.id,
        createdAt: nowIso,
      };
      store.data.platformTransactions.unshift(tx);
    }

    addNotification({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: ownerUserId,
      type: 'subscription.activated',
      channelIdentity: isFreeSelection ? 'info' : 'ok',
      title: isFreeSelection ? `پلن رایگان فعال شد` : `اشتراک «${plan.name}» فعال شد`,
      body: isFreeSelection
        ? `پلن رایگان با سهمیه ماهانه برای ${subjectName} فعال شد. تمام اطلاعات شما محفوظ است و مشتریان همیشه می‌توانند شما را پیدا کنند و نوبت رزرو کنند.`
        : `پرداخت شما ثبت و اشتراک ${subjectName} (${durationMonths} ماهه) بلافاصله فعال شد. کد پیگیری: ${invoiceNo}. یک هفته قبل از پایان دوره به شما یادآوری می‌شود.`,
      createdAt: nowIso,
    });
    if (!isFreeSelection) {
      notifyAdminsSubscription(
        'subscription.activated',
        'ok',
        `خرید و فعال‌سازی آنی اشتراک: ${subjectName}`,
        `${subjectName} پلن «${plan.name}» (${durationMonths} ماهه) را با کد ${invoiceNo} پرداخت و بلافاصله فعال کرد.`
      );
    }
    addAudit(
      areq.user!.id,
      areq.user!.roles[0],
      'subscription.activated',
      'subscription',
      subscription.id,
      { subjectId, subjectName, planId: plan.id, planName: plan.name, durationMonths, amount: totalPrice, invoiceNo },
      areq.requestId
    );
    addAppLog(
      'info',
      areq.requestId,
      'billing',
      `فعال‌سازی آنی ${plan.name} برای ${subjectName} — مبلغ ${totalPrice} تومان — کد ${invoiceNo}`
    );
    store.save();

    return { subscription, tx, invoiceNo, nowIso, isFreeSelection, durationMonths };
  };

  router.post('/subscriptions/checkout', requireAuth(['provider_owner', 'seller', 'admin']), async (req, res) => {
    const areq = req as AuthedRequest;
    const planId = Number(req.body?.planId);
    const plan = store.data.plans.find((p) => p.id === planId && p.isActive !== false);
    if (!plan) return sendError(res, 404, 'PLAN_NOT_FOUND', 'پلن انتخاب‌شده یافت نشد یا غیرفعال است.', areq.requestId);

    const isAdmin = areq.user!.roles.includes('admin');
    const requestedProviderId = typeof req.body?.providerId === 'string' ? req.body.providerId.trim() : '';

    let subjectType: 'provider' | 'seller' = plan.audience === 'seller' ? 'seller' : 'provider';
    let subjectId = '';
    let subjectName = '';
    let ownerUserId = areq.user!.id;

    if (subjectType === 'provider') {
      const provider = isAdmin && requestedProviderId
        ? store.data.providers.find((p) => p.id === requestedProviderId)
        : store.data.providers.find((p) => p.ownerUserId === areq.user!.id);
      if (!provider) {
        return sendError(res, 404, 'PROVIDER_NOT_FOUND', 'پروفایل سالن یا کلینیک برای فعال‌سازی اشتراک یافت نشد.', areq.requestId);
      }
      subjectId = provider.id;
      subjectName = provider.displayName;
      ownerUserId = provider.ownerUserId;
    } else {
      const seller = isAdmin && requestedProviderId
        ? store.data.sellers.find((s) => s.id === requestedProviderId)
        : store.data.sellers.find((s) => s.ownerUserId === areq.user!.id);
      if (!seller) {
        return sendError(res, 404, 'SELLER_NOT_FOUND', 'پروفایل فروشگاه برای فعال‌سازی اشتراک یافت نشد.', areq.requestId);
      }
      subjectId = seller.id;
      subjectName = seller.shopName;
      ownerUserId = seller.ownerUserId;
    }

    const totalPriceCheck = getPlanTotalPrice(plan);
    const nowMs = getTrustedNowMs();
    const cooldownKey = `${subjectType}:${subjectId}:${plan.id}`;
    const lastCheckoutMs = checkoutCooldown.get(cooldownKey) || 0;
    if (nowMs - lastCheckoutMs < 5000) {
      return sendError(
        res,
        429,
        'CHECKOUT_IN_PROGRESS',
        'درخواست قبلی ثبت شده است؛ لطفاً چند ثانیه دیگر صبر کنید.',
        areq.requestId
      );
    }
    checkoutCooldown.set(cooldownKey, nowMs);

    const ctx: SubscriptionPurchaseCtx = {
      plan,
      subjectType,
      subjectId,
      subjectName,
      ownerUserId,
      actor: areq.user!,
      requestId: areq.requestId,
    };

    if (totalPriceCheck > 0) {
      // Money must be PAID before anything is activated or booked as revenue.
      const port = getPaymentPort();
      if (!port) return sendError(res, 503, 'PAYMENT_NOT_CONFIGURED', 'درگاه پرداخت پیکربندی نشده است.', areq.requestId);
      if (paymentsAreReal()) {
        const pay: PaymentRecord = {
          id: `pay-${crypto.randomUUID().slice(0, 12)}`,
          purpose: 'subscription',
          userId: areq.user!.id,
          amount: totalPriceCheck,
          gateway: port.name,
          status: 'init',
          payload: { planId: plan.id, subjectType, subjectId, subjectName, ownerUserId },
          createdAt: new Date().toISOString(),
        };
        try {
          const init = await port.create({
            amount: pay.amount,
            description: `اشتراک ${plan.name}`,
            callbackUrl: `${config.appUrl}/api/v1/payments/callback?pid=${pay.id}`,
            mobile: areq.user!.mobile,
          });
          pay.authority = init.authority;
          store.data.payments.push(pay);
          if (dbEnabled()) await upsertPaymentNow(pay);
          store.save();
          return void res.json({ ok: true, paymentUrl: init.redirectUrl, message: 'در حال انتقال به درگاه پرداخت…' });
        } catch {
          return sendError(res, 502, 'GATEWAY_ERROR', 'ارتباط با درگاه پرداخت برقرار نشد. دوباره تلاش کنید.', areq.requestId);
        }
      }
      // sandbox gateway (development only; refused in production by config) falls through and activates instantly.
    }

    const { subscription, tx, invoiceNo, nowIso, isFreeSelection } = activateSubscriptionPurchase(ctx);
    res.json({
      ok: true,
      subscription,
      transaction: tx,
      invoiceNo,
      serverNowIso: nowIso,
      message: isFreeSelection
        ? `پلن رایگان فعال شد؛ تمام اطلاعات شما محفوظ است و سهمیه رایگان اول هر ماه از صفر شارژ می‌شود.`
        : `پرداخت با موفقیت ثبت شد و اشتراک «${plan.name}» هم‌اکنون فعال است (کد پیگیری: ${invoiceNo}).`,
    });
  });


  // Gateway return URL. Idempotent: a payment is applied exactly once and re-verified server-to-server.
  router.get('/payments/callback', async (req, res) => {
    const pid = String(req.query.pid || '');
    const authority = String(req.query.Authority || '');
    const pay = store.data.payments.find((p) => p.id === pid && p.authority === authority);
    const back = (ok: boolean) => res.redirect(302, `${config.appUrl || ''}/?payment=${ok ? 'ok' : 'failed'}`);
    if (!pay) return back(false);
    if (pay.status === 'paid') return back(true);
    const port = getPaymentPort();
    if (!port || req.query.Status !== 'OK') {
      pay.status = 'failed';
      store.save();
      return back(false);
    }
    try {
      const v = await port.verify({ amount: pay.amount, authority });
      if (!v.ok || pay.status !== 'init') {
        if (pay.status === 'init') pay.status = 'failed';
        store.save();
        return back(false);
      }
      // Exactly-once across instances: only the caller that flips init -> paid in the database proceeds.
      if (dbEnabled() && !(await claimPaymentPaid(pay.id, v.refId))) return back(true);
      pay.status = 'paid';
      pay.gatewayRef = v.refId;
      pay.paidAt = new Date().toISOString();
      if (pay.purpose === 'subscription') {
        const plan = store.data.plans.find((x) => x.id === Number(pay.payload.planId));
        const payer = getUserById(pay.userId);
        if (plan && payer) {
          activateSubscriptionPurchase({
            plan,
            subjectType: pay.payload.subjectType as 'provider' | 'seller',
            subjectId: String(pay.payload.subjectId),
            subjectName: String(pay.payload.subjectName || ''),
            ownerUserId: String(pay.payload.ownerUserId || pay.userId),
            actor: payer,
            requestId: `pay-${pay.id}`,
          });
        }
      }
      store.save();
      return back(true);
    } catch {
      return back(false);
    }
  });

  // ==================== SELLER PORTAL ====================
  const buildSellerMinePayload = (seller: Seller) => {
    const products = store.data.products.filter((p) => p.sellerId === seller.id);
    const productIds = new Set(products.map((p) => p.id));
    const inquiries = store.data.inquiries.filter((i) => productIds.has(i.productId));
    const categories = store.data.serviceTypes.filter((st) => st.kind === 'product');
    const subscription = store.data.subscriptions.find(
      (s) => s.subjectType === 'seller' && s.subjectId === seller.id
    );
    const entitlements = getSellerEntitlements(seller.id);
    const plans = store.data.plans
      .filter((p) => p.audience === 'seller' && p.isActive !== false)
      .sort((a, b) => {
        const aFree = getPlanTotalPrice(a) === 0;
        const bFree = getPlanTotalPrice(b) === 0;
        if (aFree !== bFree) return aFree ? 1 : -1;
        return getPlanDurationMonths(a) - getPlanDurationMonths(b);
      });
    const ledger = store.data.sellerLedger.filter((l) => l.sellerId === seller.id);
    const inventory = store.data.sellerInventory.filter((i) => i.sellerId === seller.id);
    const customers = store.data.sellerCustomers.filter((c) => c.sellerId === seller.id);
    const todayYmd = getTrustedYmd();
    const currentCycle = getCurrentJmonthKey();
    let todayIncome = 0;
    let todayExpense = 0;
    let monthIncome = 0;
    let monthExpense = 0;
    for (const entry of ledger) {
      if (entry.date === todayYmd) {
        if (entry.kind === 'income') todayIncome += entry.amount;
        else todayExpense += entry.amount;
      }
      if (entry.jmonth === currentCycle || entry.recordedCycleKey === currentCycle) {
        if (entry.kind === 'income') monthIncome += entry.amount;
        else monthExpense += entry.amount;
      }
    }
    const lowStockCount = inventory.filter((i) => i.stock <= i.minThreshold).length;
    const inventoryValue = inventory.reduce((sum, i) => sum + i.stock * i.unitCost, 0);
    const bundleEligibleProvider = findActiveFreeShopBundleForUser(seller.ownerUserId);

    return {
      seller,
      products,
      inquiries,
      categories,
      subscription,
      entitlements,
      plans,
      ledger,
      inventory,
      customers,
      accountingSummary: {
        todayIncome,
        todayExpense,
        todayNet: todayIncome - todayExpense,
        monthIncome,
        monthExpense,
        monthNet: monthIncome - monthExpense,
        lowStockCount,
        inventoryValue,
      },
      serverNowIso: getTrustedNowIso(),
      bundleEligibleProvider,
    };
  };

  router.get('/seller/mine', requireAuth(['seller', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const seller = getSellerForOwner(areq.user!);
    if (!seller) {
      return sendError(res, 404, 'SELLER_NOT_FOUND', 'پروفایل فروشگاه برای این حساب یافت نشد.', areq.requestId);
    }
    res.json(buildSellerMinePayload(seller));
  });

  // 1-click free shop activation for salon owners with an active 12-month plan
  router.post(
    '/seller/mine/activate-from-bundle',
    requireAuth(['provider_owner', 'seller', 'admin']),
    (req, res) => {
      const areq = req as AuthedRequest;
      const user = store.data.users.find((u) => u.id === areq.user!.id);
      if (!user) return sendError(res, 404, 'USER_NOT_FOUND', 'حساب کاربری یافت نشد.', areq.requestId);
      const bundle = findActiveFreeShopBundleForUser(user.id);
      if (!bundle) {
        return sendError(
          res,
          403,
          'BUNDLE_REQUIRED',
          'فعال‌سازی رایگان تمام امکانات فروشگاه ویژه سالن‌هایی است که اشتراک ۱۲ ماهه فعال دارند.',
          areq.requestId
        );
      }

      let sellerRecord = store.data.sellers.find((s) => s.ownerUserId === user.id);
      if (!sellerRecord) {
        const provider = store.data.providers.find((p) => p.id === bundle.providerId);
        const ownerDisplay = `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'آراسته';
        const shopName = sanitizeText(`فروشگاه ${provider?.displayName || ownerDisplay}`, 80);
        const slugBase = `shop-${crypto.randomBytes(3).toString('hex')}`;
        sellerRecord = {
          id: `sel-${crypto.randomUUID().slice(0, 8)}`,
          ownerUserId: user.id,
          shopName,
          slug: slugBase,
          bio: `فروشگاه رسمی متصل به ${provider?.displayName || 'سالن'} — فعال‌شده با اشتراک ۱۲ ماهه.`,
          phone: user.mobile || '021-22000000',
          contactVisibility: 'all',
          cityId: provider?.cityId || 1,
          neighborhood: provider?.neighborhood || 'تهران',
          verificationStatus: provider?.verificationStatus === 'approved' ? 'approved' : 'submitted',
          isPublic: true,
        };
        store.data.sellers.push(sellerRecord);
      }

      if (!user.roles.includes('seller')) {
        user.roles.push('seller');
      }

      addAudit(
        user.id,
        user.roles[0],
        'seller.bundle.activated',
        'seller',
        sellerRecord.id,
        { bundleProviderId: bundle.providerId, bundleProviderName: bundle.providerName, bundleEndsAt: bundle.endsAt },
        areq.requestId
      );
      store.save();

      res.json({
        ok: true,
        seller: sellerRecord,
        user: {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          mobile: user.mobile,
          roles: user.roles,
          gender: user.gender,
          avatarUrl: user.avatarUrl,
          cityId: user.cityId,
          status: user.status,
          profileVerified: user.profileVerified,
          birthMonth: user.birthMonth,
          birthDay: user.birthDay,
        },
        entitlements: getSellerEntitlements(sellerRecord.id),
      });
    }
  );

  router.post('/seller/mine/products', requireAuth(['seller', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const seller = getSellerForOwner(areq.user!);
    if (!seller) return sendError(res, 404, 'SELLER_NOT_FOUND', 'پروفایل فروشگاه یافت نشد.', areq.requestId);

    const ent = getSellerEntitlements(seller.id);
    if (!ent.limits.unlimitedAccess && ent.usage.activeProducts >= ent.limits.maxProducts) {
      return sendError(
        res,
        403,
        'PLAN_LIMIT_REACHED',
        `سقف مجاز ثبت محصول در پلن رایگان فروشگاه (${ent.limits.maxProducts} محصول) پر شده است. برای ثبت نامحدود، یکی از پلن‌های ۱، ۶ یا ۱۲ ماهه را فعال کنید.`,
        areq.requestId
      );
    }

    const title = sanitizeText(req.body?.title || '', 120);
    if (!title) return sendError(res, 400, 'TITLE_REQUIRED', 'عنوان محصول الزامی است.', areq.requestId);
    const description = sanitizeText(req.body?.description || '', 400);
    const serviceTypeId = Number(req.body?.serviceTypeId) || 101;
    const st = store.data.serviceTypes.find((c) => c.id === serviceTypeId && c.kind === 'product');
    if (!st) return sendError(res, 400, 'INVALID_CATEGORY', 'دسته‌بندی محصول معتبر نیست.', areq.requestId);

    for (const term of store.data.settings.bannedProductTerms) {
      if (`${title} ${description}`.includes(term)) {
        return sendError(
          res,
          400,
          'BANNED_PRODUCT_TERM',
          `ثبت محصول حاوی عبارت ممنوعه «${term}» مجاز نیست.`,
          areq.requestId
        );
      }
    }

    const rawPrice = Number(req.body?.price);
    const price = Number.isFinite(rawPrice)
      ? Math.max(10_000, Math.min(MAX_MONETARY_AMOUNT, Math.round(rawPrice)))
      : 500_000;
    const status = st.isRestricted ? 'pending_review' : 'published';
    const product = {
      id: `prd-${crypto.randomUUID().slice(0, 8)}`,
      sellerId: seller.id,
      sellerName: seller.shopName,
      serviceTypeId,
      categoryName: st.name,
      title,
      description,
      brand: sanitizeText(req.body?.brand || 'برند منتخب', 60),
      price,
      isAvailable: true,
      status: status as 'pending_review' | 'published',
      imageUrl: '/src/assets/images/product_serum_luxury_1797239265661.jpg',
      attributes: { وضعیت: status === 'pending_review' ? 'در صف تایید کارشناس' : 'موجود و آماده ارسال' },
    };

    recordSellerMonthlyQuotaUsage(seller.id, 'products', 1);
    store.data.products.unshift(product);
    store.save();
    res.status(201).json({ product });
  });

  router.patch('/seller/mine/products/:productId', requireAuth(['seller', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const seller = getSellerForOwner(areq.user!);
    if (!seller) return sendError(res, 404, 'SELLER_NOT_FOUND', 'پروفایل فروشگاه یافت نشد.', areq.requestId);
    const product = store.data.products.find(
      (p) => p.id === req.params.productId && p.sellerId === seller.id
    );
    if (!product) return sendError(res, 404, 'NOT_FOUND', 'محصول یافت نشد.', areq.requestId);

    const nextTitle = typeof req.body?.title === 'string' && req.body.title.trim()
      ? sanitizeText(req.body.title, 120)
      : product.title;
    const nextDesc = typeof req.body?.description === 'string'
      ? sanitizeText(req.body.description, 400)
      : product.description;

    for (const term of store.data.settings.bannedProductTerms) {
      if (`${nextTitle} ${nextDesc}`.includes(term)) {
        return sendError(
          res,
          400,
          'BANNED_PRODUCT_TERM',
          `استفاده از عبارت ممنوعه «${term}» مجاز نیست.`,
          areq.requestId
        );
      }
    }

    if (req.body?.isAvailable === true && !product.isAvailable) {
      const ent = getSellerEntitlements(seller.id);
      if (!ent.limits.unlimitedAccess && ent.usage.activeProducts >= ent.limits.maxProducts) {
        return sendError(
          res,
          403,
          'PLAN_LIMIT_REACHED',
          `برای فعال‌کردن مجدد محصول، سقف ${ent.limits.maxProducts} محصول فعال در پلن رایگان پر شده است.`,
          areq.requestId
        );
      }
    }

    product.title = nextTitle;
    product.description = nextDesc;
    if (typeof req.body?.brand === 'string' && req.body.brand.trim()) {
      product.brand = sanitizeText(req.body.brand, 60);
    }
    if (req.body?.price !== undefined) {
      const rawPrice = Number(req.body.price);
      if (Number.isFinite(rawPrice)) {
        product.price = Math.max(10_000, Math.min(MAX_MONETARY_AMOUNT, Math.round(rawPrice)));
      }
    }
    if (typeof req.body?.isAvailable === 'boolean') {
      product.isAvailable = req.body.isAvailable;
    }
    store.save();
    res.json({ product });
  });

  router.delete('/seller/mine/products/:productId', requireAuth(['seller', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const seller = getSellerForOwner(areq.user!);
    if (!seller) return sendError(res, 404, 'SELLER_NOT_FOUND', 'پروفایل فروشگاه یافت نشد.', areq.requestId);
    const idx = store.data.products.findIndex(
      (p) => p.id === req.params.productId && p.sellerId === seller.id
    );
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', 'محصول یافت نشد.', areq.requestId);
    // Note: monotonic quota is NOT refunded on delete
    store.data.products.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  // Seller Accounting Ledger (DB-clocked cycle key, monotonic quota)
  router.post('/seller/mine/ledger', requireAuth(['seller', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const seller = getSellerForOwner(areq.user!);
    if (!seller) return sendError(res, 404, 'SELLER_NOT_FOUND', 'پروفایل فروشگاه یافت نشد.', areq.requestId);

    const ent = getSellerEntitlements(seller.id);
    if (!ent.limits.unlimitedAccess && ent.usage.monthlyLedgerTx >= ent.limits.maxMonthlyLedgerTx) {
      return sendError(
        res,
        403,
        'PLAN_LIMIT_REACHED',
        `سقف تراکنش مالی ماهانه در پلن رایگان فروشگاه (${ent.limits.maxMonthlyLedgerTx} تراکنش) پر شده است.`,
        areq.requestId
      );
    }

    const kind: 'income' | 'expense' = req.body?.kind === 'expense' ? 'expense' : 'income';
    const title = sanitizeText(req.body?.title || '', 120);
    if (!title) return sendError(res, 400, 'TITLE_REQUIRED', 'عنوان تراکنش الزامی است.', areq.requestId);
    const rawAmount = Number(req.body?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > MAX_MONETARY_AMOUNT) {
      return sendError(res, 400, 'INVALID_AMOUNT', 'مبلغ تراکنش نامعتبر است.', areq.requestId);
    }
    const allowedMethods: PaymentMethod[] = ['pos', 'cash', 'card_transfer', 'credit'];
    const method: PaymentMethod = allowedMethods.includes(req.body?.method) ? req.body.method : 'pos';
    const rawDate = typeof req.body?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)
      ? req.body.date
      : getTrustedYmd();
    const recordedCycleKey = getCurrentJmonthKey();
    const nowIso = getTrustedNowIso();

    const entry: SellerLedgerEntry = {
      id: `sled-${crypto.randomUUID().slice(0, 8)}`,
      sellerId: seller.id,
      kind,
      category: sanitizeText(req.body?.category || (kind === 'income' ? 'فروش کالا' : 'خرید و هزینه'), 60),
      title,
      amount: Math.round(rawAmount),
      method,
      date: rawDate,
      jmonth: ymdToJmonth(rawDate),
      recordedCycleKey,
      note: sanitizeText(req.body?.note || '', 240) || undefined,
      customerName: sanitizeText(req.body?.customerName || '', 80) || undefined,
      createdAt: nowIso,
    };

    recordSellerMonthlyQuotaUsage(seller.id, 'ledgerTx', 1);
    store.data.sellerLedger.unshift(entry);
    store.save();
    res.status(201).json({ entry });
  });

  router.delete('/seller/mine/ledger/:entryId', requireAuth(['seller', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const seller = getSellerForOwner(areq.user!);
    if (!seller) return sendError(res, 404, 'SELLER_NOT_FOUND', 'پروفایل فروشگاه یافت نشد.', areq.requestId);
    const idx = store.data.sellerLedger.findIndex(
      (l) => l.id === req.params.entryId && l.sellerId === seller.id
    );
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', 'تراکنش یافت نشد.', areq.requestId);
    // Monotonic monthly quota is NOT refunded on delete
    store.data.sellerLedger.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  // Seller Inventory CRUD
  router.post('/seller/mine/inventory', requireAuth(['seller', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const seller = getSellerForOwner(areq.user!);
    if (!seller) return sendError(res, 404, 'SELLER_NOT_FOUND', 'پروفایل فروشگاه یافت نشد.', areq.requestId);

    const ent = getSellerEntitlements(seller.id);
    if (!ent.limits.unlimitedAccess && ent.usage.inventoryItems >= ent.limits.maxInventoryItems) {
      return sendError(
        res,
        403,
        'PLAN_LIMIT_REACHED',
        `سقف قلم انبار در پلن رایگان فروشگاه (${ent.limits.maxInventoryItems} قلم) پر شده است.`,
        areq.requestId
      );
    }

    const name = sanitizeText(req.body?.name || '', 120);
    if (!name) return sendError(res, 400, 'NAME_REQUIRED', 'نام کالای انبار الزامی است.', areq.requestId);
    const rawStock = Number(req.body?.stock);
    const rawMin = Number(req.body?.minThreshold);
    const rawCost = Number(req.body?.unitCost);

    const item: SellerInventoryItem = {
      id: `sinv-${crypto.randomUUID().slice(0, 8)}`,
      sellerId: seller.id,
      name,
      sku: sanitizeText(req.body?.sku || '', 40) || undefined,
      category: sanitizeText(req.body?.category || '', 60) || undefined,
      supplier: sanitizeText(req.body?.supplier || '', 80) || undefined,
      unit: sanitizeText(req.body?.unit || 'عدد', 24) || 'عدد',
      stock: Number.isFinite(rawStock) ? Math.max(0, Math.min(1_000_000, Math.round(rawStock))) : 0,
      minThreshold: Number.isFinite(rawMin) ? Math.max(0, Math.min(100_000, Math.round(rawMin))) : 5,
      unitCost: Number.isFinite(rawCost) ? Math.max(0, Math.min(MAX_MONETARY_AMOUNT, Math.round(rawCost))) : 0,
      note: sanitizeText(req.body?.note || '', 240) || undefined,
      updatedAt: getTrustedNowIso(),
    };
    store.data.sellerInventory.unshift(item);
    store.save();
    res.status(201).json({ item });
  });

  router.patch('/seller/mine/inventory/:itemId', requireAuth(['seller', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const seller = getSellerForOwner(areq.user!);
    if (!seller) return sendError(res, 404, 'SELLER_NOT_FOUND', 'پروفایل فروشگاه یافت نشد.', areq.requestId);
    const item = store.data.sellerInventory.find(
      (i) => i.id === req.params.itemId && i.sellerId === seller.id
    );
    if (!item) return sendError(res, 404, 'NOT_FOUND', 'قلم انبار یافت نشد.', areq.requestId);

    if (req.body?.stockDelta !== undefined) {
      const delta = Number(req.body.stockDelta);
      if (Number.isFinite(delta)) {
        item.stock = Math.max(0, Math.min(1_000_000, Math.round(item.stock + delta)));
      }
    } else if (req.body?.stock !== undefined) {
      const stock = Number(req.body.stock);
      if (Number.isFinite(stock)) {
        item.stock = Math.max(0, Math.min(1_000_000, Math.round(stock)));
      }
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) item.name = sanitizeText(req.body.name, 120);
    if (typeof req.body?.sku === 'string') item.sku = sanitizeText(req.body.sku, 40) || undefined;
    if (typeof req.body?.supplier === 'string') item.supplier = sanitizeText(req.body.supplier, 80) || undefined;
    if (req.body?.minThreshold !== undefined) {
      const m = Number(req.body.minThreshold);
      if (Number.isFinite(m)) item.minThreshold = Math.max(0, Math.min(100_000, Math.round(m)));
    }
    if (req.body?.unitCost !== undefined) {
      const c = Number(req.body.unitCost);
      if (Number.isFinite(c)) item.unitCost = Math.max(0, Math.min(MAX_MONETARY_AMOUNT, Math.round(c)));
    }
    item.updatedAt = getTrustedNowIso();
    store.save();
    res.json({ item });
  });

  router.delete('/seller/mine/inventory/:itemId', requireAuth(['seller', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const seller = getSellerForOwner(areq.user!);
    if (!seller) return sendError(res, 404, 'SELLER_NOT_FOUND', 'پروفایل فروشگاه یافت نشد.', areq.requestId);
    const idx = store.data.sellerInventory.findIndex(
      (i) => i.id === req.params.itemId && i.sellerId === seller.id
    );
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', 'قلم انبار یافت نشد.', areq.requestId);
    store.data.sellerInventory.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  // Seller Customers (ALWAYS allowed even on Free Tier!)
  router.post('/seller/mine/customers', requireAuth(['seller', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const seller = getSellerForOwner(areq.user!);
    if (!seller) return sendError(res, 404, 'SELLER_NOT_FOUND', 'پروفایل فروشگاه یافت نشد.', areq.requestId);

    const name = sanitizeText(req.body?.name || '', 80);
    if (!name) return sendError(res, 400, 'NAME_REQUIRED', 'نام مشتری الزامی است.', areq.requestId);
    const mobile = sanitizeText(req.body?.mobile || '', 24);
    const rawSpent = Number(req.body?.totalSpent);
    const rawOrders = Number(req.body?.ordersCount);

    const customer: SellerCustomer = {
      id: `scus-${crypto.randomUUID().slice(0, 8)}`,
      sellerId: seller.id,
      name,
      mobile,
      notes: sanitizeText(req.body?.notes || '', 240),
      totalSpent: Number.isFinite(rawSpent) ? Math.max(0, Math.min(MAX_MONETARY_AMOUNT, Math.round(rawSpent))) : 0,
      ordersCount: Number.isFinite(rawOrders) ? Math.max(0, Math.min(100_000, Math.round(rawOrders))) : 1,
      lastOrderDate: getTrustedYmd(),
      createdAt: getTrustedNowIso(),
    };
    store.data.sellerCustomers.unshift(customer);
    store.save();
    res.status(201).json({ customer });
  });

  router.delete('/seller/mine/customers/:customerId', requireAuth(['seller', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const seller = getSellerForOwner(areq.user!);
    if (!seller) return sendError(res, 404, 'SELLER_NOT_FOUND', 'پروفایل فروشگاه یافت نشد.', areq.requestId);
    const idx = store.data.sellerCustomers.findIndex(
      (c) => c.id === req.params.customerId && c.sellerId === seller.id
    );
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', 'مشتری یافت نشد.', areq.requestId);
    store.data.sellerCustomers.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  // Seller Inquiry Replies (monthly quota enforced on Free Tier when transitioning new -> answered)
  router.patch('/seller/mine/inquiries/:inquiryId', requireAuth(['seller', 'admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const seller = getSellerForOwner(areq.user!);
    if (!seller) return sendError(res, 404, 'SELLER_NOT_FOUND', 'پروفایل فروشگاه یافت نشد.', areq.requestId);
    const sellerProductIds = new Set(
      store.data.products.filter((p) => p.sellerId === seller.id).map((p) => p.id)
    );
    const inquiry = store.data.inquiries.find(
      (i) => i.id === req.params.inquiryId && sellerProductIds.has(i.productId)
    );
    if (!inquiry) return sendError(res, 404, 'NOT_FOUND', 'استعلام یافت نشد.', areq.requestId);

    const wasNew = inquiry.status === 'new';
    const replyNote = sanitizeText(req.body?.replyNote || '', 400);
    if (wasNew) {
      const ent = getSellerEntitlements(seller.id);
      if (!ent.limits.unlimitedAccess && ent.usage.monthlyInquiryReplies >= ent.limits.maxMonthlyInquiryReplies) {
        return sendError(
          res,
          403,
          'PLAN_LIMIT_REACHED',
          `سقف پاسخ‌دهی ماهانه به استعلام‌ها در پلن رایگان (${ent.limits.maxMonthlyInquiryReplies} پاسخ) پر شده است.`,
          areq.requestId
        );
      }
      recordSellerMonthlyQuotaUsage(seller.id, 'inquiryReplies', 1);
    }
    inquiry.replyNote = replyNote || inquiry.replyNote || 'پاسخ داده شد';
    inquiry.status = 'answered';
    inquiry.answeredAt = getTrustedNowIso();
    store.save();
    res.json({ inquiry });
  });

  // ==================== ADMIN STUDIO & OPERATIONS ====================
  router.get('/admin/overview', requireAuth(['admin', 'support', 'finance', 'content_editor']), (_req, res) => {
    const todayYmd = getTehranTodayYmd();
    const activeProviders = store.data.providers.filter((p) => p.verificationStatus === 'approved').length;
    const pendingVerifications = store.data.verifications.filter((v) => v.status === 'submitted').length;
    const totalBookings = store.data.bookings.length;
    const totalAdSpend = store.data.campaigns.reduce((s, c) => s + c.spent, 0);

    let pendingCount = 0;
    let confirmedCount = 0;
    let completedCount = 0;
    let cancelledCount = 0;
    let rejectedCount = 0;
    let noShowCount = 0;
    let expiredCount = 0;
    let todayCount = 0;
    let completedGmv = 0;
    let confirmedGmv = 0;
    let cancelledGmv = 0;
    let noShowGmv = 0;

    const providerBookingAgg = new Map<
      string,
      {
        bookingCount: number;
        pendingCount: number;
        confirmedCount: number;
        completedCount: number;
        noShowCount: number;
        cancelledCount: number;
        bookingGmv: number;
      }
    >();

    for (const b of store.data.bookings) {
      const amount = (b.priceSnapshot || 0) + (b.travelFee || 0);
      if (b.date === todayYmd) todayCount += 1;

      const agg = providerBookingAgg.get(b.providerId) || {
        bookingCount: 0,
        pendingCount: 0,
        confirmedCount: 0,
        completedCount: 0,
        noShowCount: 0,
        cancelledCount: 0,
        bookingGmv: 0,
      };
      agg.bookingCount += 1;

      if (b.status === 'pending') {
        pendingCount += 1;
        agg.pendingCount += 1;
      } else if (b.status === 'confirmed') {
        confirmedCount += 1;
        confirmedGmv += amount;
        agg.confirmedCount += 1;
        agg.bookingGmv += amount;
      } else if (b.status === 'completed') {
        completedCount += 1;
        completedGmv += amount;
        agg.completedCount += 1;
        agg.bookingGmv += amount;
      } else if (b.status === 'cancelled') {
        cancelledCount += 1;
        cancelledGmv += amount;
        agg.cancelledCount += 1;
      } else if (b.status === 'rejected') {
        rejectedCount += 1;
        agg.cancelledCount += 1;
      } else if (b.status === 'no_show') {
        noShowCount += 1;
        noShowGmv += amount;
        agg.noShowCount += 1;
      } else if (b.status === 'expired') {
        expiredCount += 1;
      }

      providerBookingAgg.set(b.providerId, agg);
    }

    const totalBookingGmv = completedGmv + confirmedGmv;
    const estimatedCommission = Math.round(
      (completedGmv * (Number(store.data.settings.platformCommissionPct) || 0)) / 100
    );

    const providerLedgerAgg = new Map<string, { income: number; expense: number }>();
    let salonsLedgerIncome = 0;
    let salonsLedgerExpense = 0;
    for (const l of store.data.ledger) {
      const cur = providerLedgerAgg.get(l.providerId) || { income: 0, expense: 0 };
      if (l.kind === 'income') {
        cur.income += l.amount || 0;
        salonsLedgerIncome += l.amount || 0;
      } else {
        cur.expense += l.amount || 0;
        salonsLedgerExpense += l.amount || 0;
      }
      providerLedgerAgg.set(l.providerId, cur);
    }

    const giftCardsIssuedTotal = (store.data.giftCards || []).reduce((s, g) => s + (g.initialAmount || 0), 0);
    const giftCardsRemainingTotal = (store.data.giftCards || []).reduce((s, g) => s + (g.remainingAmount || 0), 0);

    const providerNameMap = new Map<string, string>();
    for (const p of store.data.providers) {
      providerNameMap.set(p.id, p.displayName);
    }

    const providerStats = store.data.providers.map((p) => {
      const ba = providerBookingAgg.get(p.id) || {
        bookingCount: 0,
        pendingCount: 0,
        confirmedCount: 0,
        completedCount: 0,
        noShowCount: 0,
        cancelledCount: 0,
        bookingGmv: 0,
      };
      const la = providerLedgerAgg.get(p.id) || { income: 0, expense: 0 };
      const staffCount = store.data.staff.filter((st) => st.providerId === p.id && st.isActive).length;
      const clientCount = store.data.salonClients.filter((c) => c.providerId === p.id).length;
      const activeWaitlistCount = (store.data.waitlistEntries || []).filter(
        (w) => w.providerId === p.id && (w.status === 'waiting' || w.status === 'notified')
      ).length;
      const giftCardIssuedTotal = (store.data.giftCards || [])
        .filter((g) => g.providerId === p.id || g.issuedByProviderId === p.id)
        .reduce((s, g) => s + (g.initialAmount || 0), 0);
      return {
        id: p.id,
        displayName: p.displayName,
        slug: p.slug,
        neighborhood: p.neighborhood,
        phoneMasked: maskMobile(p.phone || ''),
        verificationStatus: p.verificationStatus,
        isPublic: p.isPublic,
        maxRiskTier: p.maxRiskTier,
        ratingAvg: p.ratingAvg,
        ratingCount: p.ratingCount,
        staffCount,
        clientCount,
        activeWaitlistCount,
        giftCardIssuedTotal,
        ledgerIncome: la.income,
        ledgerExpense: la.expense,
        ledgerNet: la.income - la.expense,
        ...ba,
      };
    });

    const platformIncome = store.data.platformTransactions
      .filter((t) => t.kind === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const platformOutflow = store.data.platformTransactions
      .filter((t) => t.kind !== 'income')
      .reduce((s, t) => s + t.amount, 0);
    processSubscriptionExpiryReminders(undefined, (_req as AuthedRequest).requestId);
    const nowMs = getTrustedNowMs();
    const activeSubscriptions = store.data.subscriptions.filter((s) => s.status === 'active' || s.status === 'trial').length;
    const activePaidSubscriptions = store.data.subscriptions.filter((s) => s.status === 'active' && !s.isPromo).length;
    const expiringSoonSubscriptions = store.data.subscriptions.filter((s) => {
      if (s.status !== 'active' && s.status !== 'trial') return false;
      const d = getSubscriptionDaysLeft(s.endsAt, nowMs);
      return d > 0 && d <= 7;
    }).length;
    const expiredSubscriptions = store.data.subscriptions.filter((s) => s.status === 'expired').length;
    const subscriptionRevenueTotal = store.data.platformTransactions
      .filter((t) => t.kind === 'income' && t.category.includes('اشتراک'))
      .reduce((s, t) => s + t.amount, 0);
    const errorLogsCount = store.data.appLogs.filter((l) => l.level === 'error').length;
    const warnLogsCount = store.data.appLogs.filter((l) => l.level === 'warn').length;
    const frontendErrorsCount = store.data.appLogs.filter((l) => l.level === 'error' && l.source === 'frontend').length;
    const smsReminders = (store.data.smsReminders || []).slice(0, 150);
    const smsFailedCount = (store.data.smsReminders || []).filter((s) => s.status === 'failed').length;
    const smsPendingCount = (store.data.smsReminders || []).filter((s) => s.status === 'scheduled').length;
    const formSubmissions = (store.data.studio.formSubmissions || []).slice(0, 120);
    const pendingSubmissionsCount = (store.data.studio.formSubmissions || []).filter((s) => s.status === 'new').length;
    const activeWaitlistCount = (store.data.waitlistEntries || []).filter(
      (w) => w.status === 'waiting' || w.status === 'notified'
    ).length;

    const sortedBookings = [...store.data.bookings]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 500);

    res.json({
      serverNowIso: new Date(nowMs).toISOString(),
      kpis: {
        activeProviders,
        pendingVerifications,
        totalBookings,
        totalAdSpend,
        activeUsers: store.data.users.length,
        totalSellers: store.data.sellers.length,
        totalBookingGmv,
        platformIncome,
        platformOutflow,
        platformNet: platformIncome - platformOutflow,
        activeSubscriptions,
        activePaidSubscriptions,
        expiringSoonSubscriptions,
        expiredSubscriptions,
        subscriptionRevenueTotal,
        errorLogsCount,
        warnLogsCount,
        frontendErrorsCount,
        salonsLedgerIncome,
        salonsLedgerExpense,
        salonsLedgerNet: salonsLedgerIncome - salonsLedgerExpense,
        giftCardsCount: (store.data.giftCards || []).length,
        giftCardsIssuedTotal,
        giftCardsRemainingTotal,
        totalStaffCount: store.data.staff.length,
        totalClientsCount: store.data.salonClients.length,
        totalAftercareCount: (store.data.aftercareCards || []).length,
        activeWaitlistCount,
        smsTotalCount: (store.data.smsReminders || []).length,
        smsFailedCount,
        smsPendingCount,
        pendingSubmissionsCount,
      },
      bookingStats: {
        total: totalBookings,
        pending: pendingCount,
        confirmed: confirmedCount,
        completed: completedCount,
        cancelled: cancelledCount,
        rejected: rejectedCount,
        noShow: noShowCount,
        expired: expiredCount,
        todayCount,
        completedGmv,
        confirmedGmv,
        cancelledGmv,
        noShowGmv,
        grossBookingGmv: totalBookingGmv,
        estimatedCommission,
      },
      providerStats,
      users: store.data.users,
      sellers: store.data.sellers,
      bookings: sortedBookings,
      staff: store.data.staff.map((st) => ({
        id: st.id,
        providerId: st.providerId,
        providerName: providerNameMap.get(st.providerId) || st.providerId,
        name: st.name,
        title: st.title,
        staffRole: st.staffRole,
        employmentType: st.employmentType,
        compensationType: st.compensationType,
        baseSalary: st.baseSalary,
        commissionPct: st.commissionPct,
        mobile: st.mobile,
        linkedUserId: st.linkedUserId,
        avatarUrl: st.avatarUrl,
        ratingAvg: st.ratingAvg,
        ratingCount: st.ratingCount,
        isActive: st.isActive,
      })),
      salonClients: store.data.salonClients.slice(0, 200).map((c) => ({
        ...c,
        providerName: providerNameMap.get(c.providerId) || c.providerId,
      })),
      aftercareCards: (store.data.aftercareCards || []).slice(0, 120),
      giftCards: (store.data.giftCards || []).slice(0, 120),
      waitlistEntries: (store.data.waitlistEntries || []).slice(0, 120),
      smsReminders,
      formSubmissions,
      ledger: store.data.ledger.slice(0, 200).map((l) => ({
        ...l,
        providerName: providerNameMap.get(l.providerId) || l.providerId,
      })),
      plans: store.data.plans,
      subscriptions: store.data.subscriptions,
      platformTransactions: store.data.platformTransactions,
      verifications: store.data.verifications,
      providers: store.data.providers,
      products: store.data.products,
      serviceTypes: store.data.serviceTypes,
      placements: store.data.placements,
      campaigns: store.data.campaigns,
      cmsHome: store.data.cmsHome,
      customPages: store.data.customPages,
      studio: store.data.studio,
      settings: store.data.settings,
      telemetry: getTelemetrySnapshot(),
      auditLogs: store.data.auditLogs,
      appLogs: store.data.appLogs,
      developerIncidents: store.data.developerIncidents,
      developerFixProposals: store.data.developerFixProposals,
      developerScanRuns: store.data.developerScanRuns,
    });
  });

  router.patch('/admin/verifications/:id', requireAuth(['admin', 'support']), (req, res) => {
    const areq = req as AuthedRequest;
    const ver = store.data.verifications.find((v) => v.id === req.params.id);
    if (!ver) return sendError(res, 404, 'NOT_FOUND', 'پرونده احراز هویت یافت نشد.', areq.requestId);

    const status = req.body?.status;
    if (!['approved', 'rejected', 'suspended'].includes(status)) {
      return sendError(res, 400, 'INVALID_STATUS', 'وضعیت انتخاب‌شده معتبر نیست.', areq.requestId);
    }
    if (status === 'rejected' && !String(req.body?.rejectReason || '').trim()) {
      return sendError(res, 400, 'REASON_REQUIRED', 'درج دلیل رد پرونده الزامی است.', areq.requestId);
    }

    const allowedNext: Record<string, string[]> = {
      draft: [],
      submitted: ['approved', 'rejected'],
      approved: ['suspended'],
      rejected: [],
      suspended: ['approved'],
    };
    if (!(allowedNext[ver.status] || []).includes(status)) {
      return sendError(res, 409, 'INVALID_TRANSITION', `تغییر وضعیت پرونده از «${ver.status}» به «${status}» مجاز نیست.`, areq.requestId);
    }
    ver.status = status;
    ver.rejectReason = status === 'rejected' ? sanitizeText(req.body.rejectReason, 240) : undefined;

    const provider = store.data.providers.find((p) => p.id === ver.subjectId);
    if (provider) {
      provider.verificationStatus = status;
      provider.isPublic = status === 'approved';
      if (status === 'approved') provider.maxRiskTier = ver.riskTierRequested;
    }

    addAudit(
      areq.user!.id,
      areq.user!.roles[0],
      `verification.${status}`,
      'verification',
      ver.id,
      { subjectName: ver.subjectName, rejectReason: ver.rejectReason },
      areq.requestId
    );
    store.save();
    res.json({ verification: ver });
  });

  router.post('/admin/service-types', requireAuth(['admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const name = sanitizeText(req.body?.name || '', 80);
    if (!name) return sendError(res, 400, 'NAME_REQUIRED', 'نام دسته‌بندی الزامی است.', areq.requestId);

    const riskTier = ([1, 2, 3].includes(Number(req.body?.riskTier)) ? Number(req.body.riskTier) : 1) as RiskTier;
    const nextId = Math.max(...store.data.serviceTypes.map((s) => s.id)) + 1;
    const newType = {
      id: nextId,
      kind: 'service' as const,
      name,
      slug: `cat-${nextId}`,
      icon: 'Sparkles',
      color: '#E8457F',
      riskTier,
      audience: ['women', 'men', 'both'].includes(req.body?.audience) ? req.body.audience : 'both',
      requiredDocuments:
        riskTier === 3
          ? ['national_card', 'selfie', 'medical_council_card', 'business_permit']
          : riskTier === 2
          ? ['national_card', 'selfie', 'degree']
          : ['national_card', 'selfie', 'license'],
      adRules: riskTier === 3 ? { forbidBeforeAfter: true, forbidPromoTerms: true, forbidSuperlatives: true } : {},
      supportsPackages: riskTier >= 2,
      requiresIntakeForm: riskTier >= 2,
      isRestricted: riskTier === 3,
      isActive: true,
    };

    store.data.serviceTypes.push(newType);
    catalogRevision += 1;
    addAudit(areq.user!.id, 'admin', 'catalog.created', 'service_type', String(nextId), { name, riskTier }, areq.requestId);
    store.save();
    res.status(201).json({ serviceType: newType });
  });

  router.patch('/admin/products/:id/moderate', requireAuth(['admin', 'support']), (req, res) => {
    const areq = req as AuthedRequest;
    const product = store.data.products.find((p) => p.id === req.params.id);
    if (!product) return sendError(res, 404, 'NOT_FOUND', 'محصول یافت نشد.', areq.requestId);
    const status = req.body?.status === 'published' ? 'published' : 'rejected';
    product.status = status;
    product.rejectReason = status === 'rejected' ? sanitizeText(req.body?.reason || 'نیازمند تکمیل مجوز', 200) : undefined;
    addAudit(areq.user!.id, 'admin', `product.${status}`, 'product', product.id, { title: product.title }, areq.requestId);
    store.save();
    res.json({ product });
  });

  router.post('/admin/ads/campaigns', requireAuth(['admin', 'finance']), (req, res) => {
    const areq = req as AuthedRequest;
    const providerId = String(req.body?.advertiserProviderId || '');
    const provider = store.data.providers.find((p) => p.id === providerId);
    if (!provider) return sendError(res, 404, 'PROVIDER_NOT_FOUND', 'ارائه‌دهنده یافت نشد.', areq.requestId);

    const placementId = Number(req.body?.placementId) || 2;
    const placement = store.data.placements.find((pl) => pl.id === placementId);
    if (!placement) return sendError(res, 404, 'PLACEMENT_NOT_FOUND', 'جایگاه تبلیغاتی یافت نشد.', areq.requestId);

    // Check slot capacity
    const activeInSlot = store.data.campaigns.filter((c) => c.placementId === placementId && c.status === 'active').length;
    if (activeInSlot >= placement.slots) {
      return sendError(res, 409, 'PLACEMENT_FULL', 'ظرفیت اسلات‌های فعال این جایگاه تکمیل است.', areq.requestId);
    }

    const title = sanitizeText(req.body?.title || '', 120);
    const subtitle = sanitizeText(req.body?.subtitle || '', 200);
    const flags = checkComplianceTerms(`${title} ${subtitle}`, store.data.settings.bannedAdTerms, provider.maxRiskTier);
    if (flags.length > 0) {
      return sendError(
        res,
        400,
        'AD_COMPLIANCE_BLOCKED',
        `انطباق نظام پزشکی (سطح ۳): استفاده از واژه‌های «${flags.join('، ')}» در متن تبلیغ مجاز نیست.`,
        areq.requestId
      );
    }

    const campaign: AdCampaign = {
      id: `camp-${crypto.randomUUID().slice(0, 8)}`,
      advertiserProviderId: provider.id,
      advertiserName: provider.displayName,
      placementId: placement.id,
      placementCode: placement.code,
      title,
      subtitle,
      badge: 'تبلیغ',
      accentHex: '#E8457F',
      imageUrl: provider.coverUrl,
      ctaUrl: `/p/${provider.slug}`,
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
      targeting: {
        cityIds: [provider.cityId],
        audience: ['women', 'men', 'both'].includes(req.body?.audience) ? req.body.audience : 'both',
      },
      budget: placement.unitPrice,
      spent: 0,
      status: 'active',
      complianceFlags: [],
      createdAt: new Date().toISOString(),
    };

    store.data.campaigns.unshift(campaign);
    addAudit(areq.user!.id, 'admin', 'ad.campaign.created', 'campaign', campaign.id, { title }, areq.requestId);
    store.save();
    res.status(201).json({ campaign });
  });

  router.patch('/admin/ads/campaigns/:id/status', requireAuth(['admin', 'finance']), (req, res) => {
    const areq = req as AuthedRequest;
    const camp = store.data.campaigns.find((c) => c.id === req.params.id);
    if (!camp) return sendError(res, 404, 'NOT_FOUND', 'کمپین یافت نشد.', areq.requestId);
    if (['active', 'paused', 'rejected'].includes(req.body?.status)) {
      camp.status = req.body.status;
      addAudit(areq.user!.id, 'admin', `ad.campaign.${camp.status}`, 'campaign', camp.id, {}, areq.requestId);
      store.save();
    }
    res.json({ campaign: camp });
  });

  router.put('/admin/cms/home', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'content')) return;
    const cms = store.data.cmsHome;
    if (Array.isArray(req.body?.blocks)) {
      const nextBlocks = sanitizeCmsBlocks(req.body.blocks);
      const structural = getBlockStructureSignature(nextBlocks) !== getBlockStructureSignature(cms.blocks);
      if (structural && !enforceStudioRole(areq, res, 'design')) return;
      pushStudioRevision('home', `صفحه اصلی — نسخه ${cms.version}`, cms.blocks, areq.user!.id);
      cms.blocks = nextBlocks;
    }
    if (typeof req.body?.heroHeadline === 'string') cms.heroHeadline = sanitizeText(req.body.heroHeadline, 140);
    if (typeof req.body?.heroSubheadline === 'string') cms.heroSubheadline = sanitizeText(req.body.heroSubheadline, 260);
    if (typeof req.body?.promoBannerText === 'string') cms.promoBannerText = sanitizeText(req.body.promoBannerText, 200);
    cms.version += 1;
    cms.updatedAt = new Date().toISOString();
    addAudit(areq.user!.id, areq.user!.roles[0] || 'admin', 'cms.home.published', 'cms_page', 'home', { version: cms.version, blocks: cms.blocks.length }, areq.requestId);
    store.save();
    res.json({ cmsHome: cms });
  });

  // Studio Global Theme & Brand Identity (including Logo & Header)
  router.put('/admin/studio/theme', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'design')) return;
    const t = store.data.studio.theme;
    if (typeof req.body?.brandName === 'string' && req.body.brandName.trim()) {
      t.brandName = sanitizeText(req.body.brandName, 40);
    }
    if (typeof req.body?.tagline === 'string') t.tagline = sanitizeText(req.body.tagline, 140);
    if (typeof req.body?.logoUrl === 'string') t.logoUrl = sanitizeStudioImageUrl(req.body.logoUrl);
    if (typeof req.body?.logoDarkUrl === 'string') t.logoDarkUrl = sanitizeStudioImageUrl(req.body.logoDarkUrl);
    if (typeof req.body?.logoIcon === 'string') {
      t.logoIcon = ALLOWED_TILE_ICONS.has(req.body.logoIcon) ? req.body.logoIcon : '';
    }
    if (req.body?.logoMode === 'logo_and_text' || req.body?.logoMode === 'logo_only' || req.body?.logoMode === 'text_only') {
      t.logoMode = req.body.logoMode as StudioLogoMode;
    }
    const lh = clampNum(req.body?.logoHeightPx, 20, 56);
    if (lh !== undefined) t.logoHeightPx = lh;
    const lr = clampNum(req.body?.logoRadiusPx, 0, 28);
    if (lr !== undefined) t.logoRadiusPx = lr;
    if (typeof req.body?.headerBgHex === 'string') {
      t.headerBgHex = req.body.headerBgHex.trim() === '' ? '' : isValidHexColor(req.body.headerBgHex) ? req.body.headerBgHex.trim() : t.headerBgHex;
    }
    if (typeof req.body?.headerCtaLabel === 'string') t.headerCtaLabel = sanitizeText(req.body.headerCtaLabel, 28);
    if (isValidHexColor(req.body?.primaryHex)) t.primaryHex = req.body.primaryHex.trim();
    if (isValidHexColor(req.body?.accentHex)) t.accentHex = req.body.accentHex.trim();
    if (req.body?.radiusPreset === 'sharp' || req.body?.radiusPreset === 'rounded' || req.body?.radiusPreset === 'soft') {
      t.radiusPreset = req.body.radiusPreset;
    }
    if (typeof req.body?.defaultDark === 'boolean') t.defaultDark = req.body.defaultDark;
    if (typeof req.body?.footerText === 'string') t.footerText = sanitizeText(req.body.footerText, 220);
    if (typeof req.body?.promoBannerText === 'string') {
      store.data.cmsHome.promoBannerText = sanitizeText(req.body.promoBannerText, 200);
    }
    if (typeof req.body?.enablePromoBanner === 'boolean') {
      store.data.studio.features.enablePromoBanner = req.body.enablePromoBanner;
    }
    addAudit(areq.user!.id, 'admin', 'studio.theme.updated', 'studio', 'theme', { primaryHex: t.primaryHex, brandName: t.brandName, hasLogo: Boolean(t.logoUrl) }, areq.requestId);
    store.save();
    res.json({ studio: store.data.studio, cmsHome: store.data.cmsHome });
  });

  // Studio Media Library Upload (PNG/JPG/WebP binary, magic-byte verified, 2MB max)
  router.post(
    '/admin/studio/media',
    requireAuth(['admin', 'content_editor']),
    express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '2mb' }),
    (req, res) => {
      const areq = req as AuthedRequest;
      if (!enforceStudioRole(areq, res, 'design')) return;
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length === 0) {
        return sendError(res, 400, 'EMPTY_FILE', 'فایل تصویری معتبر دریافت نشد (PNG، JPG یا WebP).', areq.requestId);
      }
      if (buf.length > MAX_STUDIO_UPLOAD_BYTES) {
        return sendError(res, 413, 'FILE_TOO_LARGE', 'حداکثر حجم مجاز برای هر تصویر ۲ مگابایت است.', areq.requestId);
      }
      const detected = detectSafeImageType(buf);
      if (!detected) {
        return sendError(res, 400, 'INVALID_IMAGE', 'فرمت فایل پشتیبانی نمی‌شود. فقط PNG، JPG و WebP مجاز است.', areq.requestId);
      }
      const media = (store.data.studio.media ||= []);
      if (media.length >= 60) {
        return sendError(res, 400, 'MEDIA_LIMIT', 'حداکثر ۶۰ تصویر در کتابخانه رسانه قابل نگهداری است. ابتدا تصاویر قدیمی را حذف کنید.', areq.requestId);
      }

      fs.mkdirSync(STUDIO_UPLOADS_DIR, { recursive: true });
      const id = crypto.randomUUID();
      const filename = `${id}.${detected.ext}`;
      const targetPath = path.resolve(STUDIO_UPLOADS_DIR, filename);
      if (!targetPath.startsWith(STUDIO_UPLOADS_DIR + path.sep)) {
        return sendError(res, 400, 'INVALID_PATH', 'مسیر ذخیره نامعتبر است.', areq.requestId);
      }
      fs.writeFileSync(targetPath, buf);

      let rawLabel = '';
      try {
        rawLabel = decodeURIComponent(String(req.header('x-file-name') || ''));
      } catch {
        rawLabel = '';
      }
      const label = sanitizeText(rawLabel.replace(/\.[^.]+$/, ''), 60) || `تصویر ${media.length + 1}`;
      const asset: StudioMediaAsset = {
        id,
        filename,
        label,
        url: `/api/v1/media/${filename}`,
        mime: detected.mime,
        size: buf.length,
        createdAt: new Date().toISOString(),
      };
      media.unshift(asset);
      addAudit(areq.user!.id, 'admin', 'studio.media.uploaded', 'studio_media', id, { mime: detected.mime, size: buf.length }, areq.requestId);
      store.save();
      res.status(201).json({ asset });
    }
  );

  router.delete('/admin/studio/media/:id', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'design')) return;
    const media = (store.data.studio.media ||= []);
    const idx = media.findIndex((m) => m.id === req.params.id);
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', 'تصویر مورد نظر یافت نشد.', areq.requestId);
    const [removed] = media.splice(idx, 1);
    if (SAFE_MEDIA_FILENAME_RE.test(removed.filename)) {
      const targetPath = path.resolve(STUDIO_UPLOADS_DIR, removed.filename);
      if (targetPath.startsWith(STUDIO_UPLOADS_DIR + path.sep) && fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
    }
    if (store.data.studio.theme.logoUrl === removed.url) store.data.studio.theme.logoUrl = '';
    if (store.data.studio.theme.logoDarkUrl === removed.url) store.data.studio.theme.logoDarkUrl = '';
    addAudit(areq.user!.id, 'admin', 'studio.media.deleted', 'studio_media', removed.id, {}, areq.requestId);
    store.save();
    res.json({ ok: true });
  });

  // Studio Reusable & Global Elementor Templates CRUD
  router.post('/admin/studio/templates', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'design')) return;
    const name = sanitizeText(req.body?.name || '', 60);
    if (!name) return sendError(res, 400, 'NAME_REQUIRED', 'نام قالب الزامی است.', areq.requestId);
    const sanitized = sanitizeCmsBlocks([req.body?.block]);
    if (sanitized.length === 0 || !sanitized[0].type.startsWith('Custom')) {
      return sendError(res, 400, 'INVALID_BLOCK', 'فقط بخش‌ها، کارت‌ها و کانتینرهای سفارشی قابل ذخیره به‌عنوان قالب هستند.', areq.requestId);
    }
    const templates = (store.data.studio.templates ||= []);
    if (templates.length >= 60) {
      return sendError(res, 400, 'TEMPLATE_LIMIT', 'حداکثر ۶۰ قالب ذخیره شده مجاز است.', areq.requestId);
    }
    const isGlobal = Boolean(req.body?.isGlobal);
    const now = new Date().toISOString();
    const tpl: StudioSavedTemplate = {
      id: `${isGlobal ? 'glb' : 'tpl'}-${crypto.randomUUID().slice(0, 8)}`,
      name,
      category: sanitizeText(req.body?.category || (isGlobal ? 'ویجت‌های سراسری' : 'قالب‌های من'), 32) || 'قالب‌های من',
      block: { ...sanitized[0], globalTemplateId: undefined },
      isGlobal,
      createdAt: now,
      updatedAt: now,
    };
    templates.unshift(tpl);
    addAudit(areq.user!.id, areq.user!.roles[0] || 'admin', 'studio.template.created', 'studio_template', tpl.id, { name, isGlobal }, areq.requestId);
    store.save();
    res.status(201).json({ template: tpl });
  });

  router.put('/admin/studio/templates/:id', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'design')) return;
    const templates = (store.data.studio.templates ||= []);
    const tpl = templates.find((t) => t.id === req.params.id);
    if (!tpl) return sendError(res, 404, 'NOT_FOUND', 'قالب یا ویجت سراسری یافت نشد.', areq.requestId);
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      tpl.name = sanitizeText(req.body.name, 60);
    }
    if (typeof req.body?.isGlobal === 'boolean') {
      tpl.isGlobal = req.body.isGlobal;
    }
    if (req.body?.block) {
      const sanitized = sanitizeCmsBlocks([req.body.block]);
      if (sanitized.length === 0 || !sanitized[0].type.startsWith('Custom')) {
        return sendError(res, 400, 'INVALID_BLOCK', 'ساختار ویجت معتبر نیست.', areq.requestId);
      }
      tpl.block = { ...sanitized[0], globalTemplateId: undefined };
    }
    tpl.updatedAt = new Date().toISOString();
    addAudit(areq.user!.id, areq.user!.roles[0] || 'admin', 'studio.template.updated', 'studio_template', tpl.id, { name: tpl.name, isGlobal: tpl.isGlobal }, areq.requestId);
    store.save();
    res.json({ template: tpl });
  });

  router.delete('/admin/studio/templates/:id', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'design')) return;
    const templates = (store.data.studio.templates ||= []);
    const idx = templates.findIndex((t) => t.id === req.params.id);
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', 'قالب یافت نشد.', areq.requestId);
    templates.splice(idx, 1);
    addAudit(areq.user!.id, areq.user!.roles[0] || 'admin', 'studio.template.deleted', 'studio_template', req.params.id, {}, areq.requestId);
    store.save();
    res.json({ ok: true });
  });

  // Studio Plugin Registry: only signed-in admins can change plugin state.
  // Plugin code is not uploaded or executed here; this endpoint manages the
  // allowlisted, server-validated widget manifests shipped with the app.
  router.get('/admin/studio/plugins', requireAuth(['admin', 'content_editor']), (_req, res) => {
    const plugins = mergeStudioPlugins(store.data.studio.plugins);
    store.data.studio.plugins = plugins;
    res.json({ plugins });
  });

  router.patch('/admin/studio/plugins/:id', requireAuth(['admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const id = sanitizeText(String(req.params.id || ''), 80);
    if (!BUILTIN_STUDIO_PLUGINS.some((plugin) => plugin.id === id)) {
      return sendError(res, 404, 'PLUGIN_NOT_FOUND', 'افزونهٔ مورد نظر در رجیستری امن پیدا نشد.', areq.requestId);
    }
    if (typeof req.body?.enabled !== 'boolean') {
      return sendError(res, 422, 'PLUGIN_STATE_INVALID', 'وضعیت فعال یا غیرفعال افزونه معتبر نیست.', areq.requestId);
    }
    const plugins = mergeStudioPlugins(store.data.studio.plugins);
    const plugin = plugins.find((item) => item.id === id)!;
    plugin.status = req.body.enabled ? 'active' : 'inactive';
    plugin.updatedAt = new Date().toISOString();
    store.data.studio.plugins = plugins;
    addAudit(areq.user!.id, 'admin', req.body.enabled ? 'studio.plugin.enabled' : 'studio.plugin.disabled', 'studio_plugin', id, { version: plugin.version }, areq.requestId);
    store.save();
    res.json({ plugin });
  });

  // Studio Feature Flags & Custom Quick-Launch Tiles
  router.put('/admin/studio/features', requireAuth(['admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const f = store.data.studio.features;
    const rf = req.body?.features && typeof req.body.features === 'object' ? (req.body.features as Record<string, unknown>) : req.body || {};
    if (typeof rf.enableShop === 'boolean') f.enableShop = rf.enableShop;
    if (typeof rf.enableMobileVisit === 'boolean') f.enableMobileVisit = rf.enableMobileVisit;
    if (typeof rf.enableClub === 'boolean') f.enableClub = rf.enableClub;
    if (typeof rf.enableStories === 'boolean') f.enableStories = rf.enableStories;
    if (typeof rf.enableMapPreview === 'boolean') f.enableMapPreview = rf.enableMapPreview;
    if (typeof rf.enableProviderRegistration === 'boolean') f.enableProviderRegistration = rf.enableProviderRegistration;
    if (typeof rf.enablePromoBanner === 'boolean') f.enablePromoBanner = rf.enablePromoBanner;
    if (typeof rf.maintenanceMode === 'boolean') f.maintenanceMode = rf.maintenanceMode;
    if (typeof rf.maintenanceMessage === 'string') f.maintenanceMessage = sanitizeText(rf.maintenanceMessage, 240);

    if (Array.isArray(req.body?.customTiles)) {
      store.data.studio.customTiles = req.body.customTiles
        .slice(0, 8)
        .filter((it: unknown): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
        .map((it: Record<string, unknown>, i: number) => ({
          id: sanitizeText(String(it.id || `tile-${crypto.randomUUID().slice(0, 6)}-${i}`), 48),
          title: sanitizeText(String(it.title || 'میانبر جدید'), 32) || 'میانبر جدید',
          icon: typeof it.icon === 'string' && ALLOWED_TILE_ICONS.has(it.icon) ? it.icon : 'Sparkles',
          action: sanitizeStudioAction(it.action),
          tone: ALLOWED_TILE_TONES.has(it.tone as CustomQuickTile['tone']) ? (it.tone as CustomQuickTile['tone']) : 'indigo',
          enabled: it.enabled !== false,
        }));
    }

    addAudit(areq.user!.id, 'admin', 'studio.features.updated', 'studio', 'features', { maintenanceMode: f.maintenanceMode }, areq.requestId);
    store.save();
    res.json({ studio: store.data.studio });
  });

  // WordPress-style Custom Pages CRUD
  router.post('/admin/studio/pages', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'design')) return;
    const title = sanitizeText(req.body?.title || '', 80);
    if (!title) return sendError(res, 400, 'TITLE_REQUIRED', 'عنوان صفحه الزامی است.', areq.requestId);
    const slug = sanitizeSlug(req.body?.slug || `page-${crypto.randomUUID().slice(0, 5)}`);
    if (!slug) return sendError(res, 400, 'SLUG_INVALID', 'نشانی انگلیسی صفحه معتبر نیست (مثلاً: promo-summer).', areq.requestId);
    if (store.data.customPages.some((p) => p.slug === slug)) {
      return sendError(res, 409, 'SLUG_EXISTS', 'صفحه‌ای با این نشانی قبلاً ساخته شده است.', areq.requestId);
    }

    const page: CmsCustomPage = {
      id: `pg-${crypto.randomUUID().slice(0, 8)}`,
      slug,
      title,
      description: sanitizeText(req.body?.description || '', 200),
      published: Boolean(req.body?.published),
      showInNav: Boolean(req.body?.showInNav),
      showInFooter: req.body?.showInFooter !== false,
      updatedAt: new Date().toISOString(),
      blocks: Array.isArray(req.body?.blocks) && req.body.blocks.length > 0
        ? sanitizeCmsBlocks(req.body.blocks)
        : [
            {
              id: `blk-${crypto.randomUUID().slice(0, 6)}`,
              type: 'CustomBannerBlock',
              title: 'بنر خوش‌آمد صفحه',
              visible: true,
              order: 1,
              style: { bgTone: 'indigo', align: 'center', padding: 'spacious', radius: 'soft' },
              props: {
                kicker: store.data.studio.theme.brandName,
                headline: title,
                body: sanitizeText(req.body?.description || 'محتوای این صفحه را می‌توانید به‌سادگی در صفحه‌ساز بصری ویرایش کنید.', 240),
                ctaLabel: 'مشاهده خدمات',
                ctaAction: 'search',
              },
            },
          ],
    };

    store.data.customPages.unshift(page);
    addAudit(areq.user!.id, 'admin', 'cms.page.created', 'cms_page', page.slug, { title }, areq.requestId);
    store.save();
    res.status(201).json({ page });
  });

  router.put('/admin/studio/pages/:id', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'content')) return;
    const page = store.data.customPages.find((p) => p.id === req.params.id);
    if (!page) return sendError(res, 404, 'NOT_FOUND', 'صفحه یافت نشد.', areq.requestId);
    if (Array.isArray(req.body?.blocks)) {
      const nextBlocks = sanitizeCmsBlocks(req.body.blocks);
      const structural = getBlockStructureSignature(nextBlocks) !== getBlockStructureSignature(page.blocks);
      if (structural && !enforceStudioRole(areq, res, 'design')) return;
      pushStudioRevision(page.id, page.title, page.blocks, areq.user!.id);
      page.blocks = nextBlocks;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) page.title = sanitizeText(req.body.title, 80);
    if (typeof req.body?.description === 'string') page.description = sanitizeText(req.body.description, 200);
    if (typeof req.body?.published === 'boolean') page.published = req.body.published;
    if (typeof req.body?.showInNav === 'boolean') page.showInNav = req.body.showInNav;
    if (typeof req.body?.showInFooter === 'boolean') page.showInFooter = req.body.showInFooter;
    if (typeof req.body?.slug === 'string') {
      const nextSlug = sanitizeSlug(req.body.slug);
      if (nextSlug && !store.data.customPages.some((p) => p.slug === nextSlug && p.id !== page.id)) {
        page.slug = nextSlug;
      }
    }
    page.updatedAt = new Date().toISOString();
    addAudit(areq.user!.id, areq.user!.roles[0] || 'admin', 'cms.page.updated', 'cms_page', page.slug, { published: page.published, blocks: page.blocks.length }, areq.requestId);
    store.save();
    res.json({ page });
  });

  router.delete('/admin/studio/pages/:id', requireAuth(['admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const idx = store.data.customPages.findIndex((p) => p.id === req.params.id);
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', 'صفحه یافت نشد.', areq.requestId);
    const [removed] = store.data.customPages.splice(idx, 1);
    addAudit(areq.user!.id, 'admin', 'cms.page.deleted', 'cms_page', removed.slug, { title: removed.title }, areq.requestId);
    store.save();
    res.json({ ok: true });
  });

  // ==================== ELEMENTOR PRO THEME BUILDER ROUTES ====================

  // Save/publish a system template (provider_profile, specialist_profile, shop, header, footer, etc.)
  router.put('/admin/studio/system-templates/:key', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'content')) return;
    const key = String(req.params.key || '') as StudioSystemTemplateKey;
    if (!ALLOWED_SYSTEM_TEMPLATE_KEYS.has(key)) {
      return sendError(res, 400, 'INVALID_TEMPLATE_KEY', 'شناسه قالب سیستمی معتبر نیست.', areq.requestId);
    }
    const map = (store.data.studio.systemTemplates ||= {});
    const prev = map[key];
    const nextBlocks = Array.isArray(req.body?.blocks) ? sanitizeCmsBlocks(req.body.blocks) : prev?.blocks || [];
    const structural = !prev || getBlockStructureSignature(nextBlocks) !== getBlockStructureSignature(prev.blocks);
    if (structural && !enforceStudioRole(areq, res, 'design')) return;
    if (prev && prev.blocks.length > 0) {
      pushStudioRevision(`tpl:${key}`, sanitizeText(req.body?.revisionLabel || `قالب ${key}`, 80), prev.blocks, areq.user!.id);
    }
    const enabled = req.body?.enabled !== false;
    map[key] = {
      key,
      enabled,
      blocks: nextBlocks,
      updatedAt: new Date().toISOString(),
    };
    addAudit(areq.user!.id, areq.user!.roles[0] || 'admin', 'studio.system_template.updated', 'studio_template', key, { enabled, blocks: nextBlocks.length }, areq.requestId);
    store.save();
    res.json({ template: map[key], studio: store.data.studio });
  });

  router.delete('/admin/studio/system-templates/:key', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'design')) return;
    const key = String(req.params.key || '') as StudioSystemTemplateKey;
    if (!ALLOWED_SYSTEM_TEMPLATE_KEYS.has(key)) {
      return sendError(res, 400, 'INVALID_TEMPLATE_KEY', 'شناسه قالب سیستمی معتبر نیست.', areq.requestId);
    }
    const map = (store.data.studio.systemTemplates ||= {});
    if (map[key]) {
      pushStudioRevision(`tpl:${key}`, `پیش از بازنشانی ${key}`, map[key]!.blocks, areq.user!.id);
      delete map[key];
      addAudit(areq.user!.id, areq.user!.roles[0] || 'admin', 'studio.system_template.reset', 'studio_template', key, {}, areq.requestId);
      store.save();
    }
    res.json({ ok: true, studio: store.data.studio });
  });

  // Popup Builder CRUD
  router.post('/admin/studio/popups', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'design')) return;
    const popups = (store.data.studio.popups ||= []);
    if (popups.length >= 25) {
      return sendError(res, 400, 'POPUP_LIMIT', 'حداکثر ۲۵ پاپ‌آپ فعال یا پیش‌نویس مجاز است.', areq.requestId);
    }
    const name = sanitizeText(req.body?.name || 'پاپ‌آپ جدید', 60) || 'پاپ‌آپ جدید';
    const trigger: StudioPopupTrigger =
      req.body?.trigger === 'scroll' || req.body?.trigger === 'click' ? req.body.trigger : 'delay';
    const delaySec = Math.max(10, clampNum(req.body?.delaySec, 10, 120) ?? 12);
    const scrollPct = clampNum(req.body?.scrollPct, 10, 95) ?? 45;
    const rawPages = Array.isArray(req.body?.pages) ? req.body.pages : ['home'];
    const pages = rawPages.filter((p: unknown): p is StudioPopupTargetPage => ALLOWED_POPUP_PAGES.has(p as StudioPopupTargetPage));
    const audience: StudioAudienceCondition = ALLOWED_AUDIENCE_CONDITIONS.has(req.body?.audience)
      ? req.body.audience
      : 'all';
    const frequency: StudioPopupFrequency =
      req.body?.frequency === 'once_day' || req.body?.frequency === 'always' ? req.body.frequency : 'once_session';
    const position: StudioPopupPosition =
      req.body?.position === 'bottom-sheet' || req.body?.position === 'slide-end' ? req.body.position : 'center';
    const size: StudioPopupSize =
      req.body?.size === 'sm' || req.body?.size === 'lg' ? req.body.size : 'md';
    const overlayOpacity = clampNum(req.body?.overlayOpacity, 0, 85) ?? 55;
    const blocks = Array.isArray(req.body?.blocks) && req.body.blocks.length > 0
      ? sanitizeCmsBlocks(req.body.blocks)
      : [
          {
            id: `blk-${crypto.randomUUID().slice(0, 6)}`,
            type: 'CustomBannerBlock' as CmsBlockType,
            title: 'محتوای پاپ‌آپ',
            visible: true,
            order: 1,
            style: { bgTone: 'brand' as StudioSurfaceTone, align: 'center' as const, padding: 'spacious' as const, radius: 'soft' as const },
            props: {
              kicker: store.data.studio.theme.brandName,
              headline: name,
              body: 'پیشنهاد ویژه خود را اینجا بنویسید یا ویجت‌های دلخواه مثل شمارش معکوس و فرم اضافه کنید.',
              ctaLabel: 'مشاهده و رزرو',
              ctaAction: 'search',
            },
          },
        ];
    const popup: StudioPopup = {
      id: `pop-${crypto.randomUUID().slice(0, 8)}`,
      name,
      enabled: Boolean(req.body?.enabled),
      trigger,
      delaySec,
      scrollPct,
      pages: pages.length > 0 ? pages : ['home'],
      audience,
      frequency,
      position,
      size,
      overlayOpacity,
      blocks,
      updatedAt: new Date().toISOString(),
    };
    popups.unshift(popup);
    addAudit(areq.user!.id, areq.user!.roles[0] || 'admin', 'studio.popup.created', 'studio_popup', popup.id, { name }, areq.requestId);
    store.save();
    res.status(201).json({ popup });
  });

  router.put('/admin/studio/popups/:id', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'design')) return;
    const popups = (store.data.studio.popups ||= []);
    const popup = popups.find((p) => p.id === req.params.id);
    if (!popup) return sendError(res, 404, 'NOT_FOUND', 'پاپ‌آپ یافت نشد.', areq.requestId);
    if (typeof req.body?.name === 'string' && req.body.name.trim()) popup.name = sanitizeText(req.body.name, 60);
    if (typeof req.body?.enabled === 'boolean') popup.enabled = req.body.enabled;
    if (req.body?.trigger === 'delay' || req.body?.trigger === 'scroll' || req.body?.trigger === 'click') {
      popup.trigger = req.body.trigger;
    }
    if (req.body?.delaySec !== undefined) popup.delaySec = Math.max(10, clampNum(req.body.delaySec, 10, 120) ?? popup.delaySec);
    if (req.body?.scrollPct !== undefined) popup.scrollPct = clampNum(req.body.scrollPct, 10, 95) ?? popup.scrollPct;
    if (Array.isArray(req.body?.pages)) {
      const valid = req.body.pages.filter((p: unknown): p is StudioPopupTargetPage => ALLOWED_POPUP_PAGES.has(p as StudioPopupTargetPage));
      popup.pages = valid.length > 0 ? valid : ['home'];
    }
    if (ALLOWED_AUDIENCE_CONDITIONS.has(req.body?.audience)) popup.audience = req.body.audience;
    if (req.body?.frequency === 'once_session' || req.body?.frequency === 'once_day' || req.body?.frequency === 'always') {
      popup.frequency = req.body.frequency;
    }
    if (req.body?.position === 'center' || req.body?.position === 'bottom-sheet' || req.body?.position === 'slide-end') {
      popup.position = req.body.position;
    }
    if (req.body?.size === 'sm' || req.body?.size === 'md' || req.body?.size === 'lg') popup.size = req.body.size;
    if (req.body?.overlayOpacity !== undefined) {
      popup.overlayOpacity = clampNum(req.body.overlayOpacity, 0, 85) ?? popup.overlayOpacity;
    }
    if (Array.isArray(req.body?.blocks)) {
      pushStudioRevision(`popup:${popup.id}`, popup.name, popup.blocks, areq.user!.id);
      popup.blocks = sanitizeCmsBlocks(req.body.blocks);
    }
    popup.updatedAt = new Date().toISOString();
    addAudit(areq.user!.id, areq.user!.roles[0] || 'admin', 'studio.popup.updated', 'studio_popup', popup.id, { enabled: popup.enabled }, areq.requestId);
    store.save();
    res.json({ popup });
  });

  router.delete('/admin/studio/popups/:id', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'design')) return;
    const popups = (store.data.studio.popups ||= []);
    const idx = popups.findIndex((p) => p.id === req.params.id);
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', 'پاپ‌آپ یافت نشد.', areq.requestId);
    popups.splice(idx, 1);
    addAudit(areq.user!.id, areq.user!.roles[0] || 'admin', 'studio.popup.deleted', 'studio_popup', req.params.id, {}, areq.requestId);
    store.save();
    res.json({ ok: true });
  });

  // Global Design System (Colors, Typography, Layout) + Header Nav & Options
  router.put('/admin/studio/design-system', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'design')) return;
    if (req.body?.designSystem !== undefined) {
      store.data.studio.designSystem = sanitizeDesignSystem(req.body.designSystem);
    }
    if (req.body?.headerNav !== undefined) {
      store.data.studio.headerNav = sanitizeHeaderNav(req.body.headerNav);
    }
    if (req.body?.headerOptions !== undefined) {
      store.data.studio.headerOptions = {
        ...(store.data.studio.headerOptions || {}),
        ...sanitizeHeaderOptions(req.body.headerOptions),
      };
    }
    addAudit(areq.user!.id, areq.user!.roles[0] || 'admin', 'studio.design_system.updated', 'studio', 'design_system', {}, areq.requestId);
    store.save();
    res.json({ studio: store.data.studio });
  });

  // Role Manager (admin only)
  router.put('/admin/studio/role-manager', requireAuth(['admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const lvl = req.body?.contentEditorAccess;
    if (lvl !== 'full_design' && lvl !== 'content_only' && lvl !== 'no_access') {
      return sendError(res, 400, 'INVALID_ACCESS', 'سطح دسترسی معتبر نیست.', areq.requestId);
    }
    store.data.studio.roleManager = { contentEditorAccess: lvl };
    addAudit(areq.user!.id, 'admin', 'studio.role_manager.updated', 'studio', 'role_manager', { contentEditorAccess: lvl }, areq.requestId);
    store.save();
    res.json({ roleManager: store.data.studio.roleManager });
  });

  // Revision History & Restore
  router.get('/admin/studio/revisions', requireAuth(['admin', 'content_editor']), (req, res) => {
    const target = typeof req.query.target === 'string' ? req.query.target.trim() : '';
    const all = store.data.studio.revisions || [];
    const list = target ? all.filter((r) => r.targetKey === target) : all.slice(0, 40);
    res.json({
      revisions: list.map((r) => ({
        id: r.id,
        targetKey: r.targetKey,
        label: r.label,
        actorId: r.actorId,
        blockCount: r.blocks.length,
        createdAt: r.createdAt,
      })),
    });
  });

  router.post('/admin/studio/revisions/:id/restore', requireAuth(['admin', 'content_editor']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!enforceStudioRole(areq, res, 'design')) return;
    const rev = (store.data.studio.revisions || []).find((r) => r.id === req.params.id);
    if (!rev) return sendError(res, 404, 'NOT_FOUND', 'نسخه تاریخچه یافت نشد.', areq.requestId);
    const restored = sanitizeCmsBlocks(rev.blocks);
    if (rev.targetKey === 'home') {
      pushStudioRevision('home', 'پیش از بازیابی تاریخچه', store.data.cmsHome.blocks, areq.user!.id);
      store.data.cmsHome.blocks = restored;
      store.data.cmsHome.version += 1;
      store.data.cmsHome.updatedAt = new Date().toISOString();
    } else if (rev.targetKey.startsWith('tpl:')) {
      const k = rev.targetKey.slice(4) as StudioSystemTemplateKey;
      if (!ALLOWED_SYSTEM_TEMPLATE_KEYS.has(k)) {
        return sendError(res, 400, 'INVALID_TEMPLATE_KEY', 'قالب هدف نامعتبر است.', areq.requestId);
      }
      const map = (store.data.studio.systemTemplates ||= {});
      if (map[k]) pushStudioRevision(rev.targetKey, 'پیش از بازیابی تاریخچه', map[k]!.blocks, areq.user!.id);
      map[k] = { key: k, enabled: true, blocks: restored, updatedAt: new Date().toISOString() };
    } else if (rev.targetKey.startsWith('popup:')) {
      const pid = rev.targetKey.slice(6);
      const pop = (store.data.studio.popups || []).find((p) => p.id === pid);
      if (!pop) return sendError(res, 404, 'NOT_FOUND', 'پاپ‌آپ مرتبط یافت نشد.', areq.requestId);
      pushStudioRevision(rev.targetKey, 'پیش از بازیابی تاریخچه', pop.blocks, areq.user!.id);
      pop.blocks = restored;
      pop.updatedAt = new Date().toISOString();
    } else {
      const pg = store.data.customPages.find((p) => p.id === rev.targetKey);
      if (!pg) return sendError(res, 404, 'NOT_FOUND', 'صفحه مرتبط یافت نشد.', areq.requestId);
      pushStudioRevision(rev.targetKey, 'پیش از بازیابی تاریخچه', pg.blocks, areq.user!.id);
      pg.blocks = restored;
      pg.updatedAt = new Date().toISOString();
    }
    addAudit(areq.user!.id, areq.user!.roles[0] || 'admin', 'studio.revision.restored', 'studio_revision', rev.id, { targetKey: rev.targetKey }, areq.requestId);
    store.save();
    res.json({ ok: true, blocks: restored });
  });

  // Safe JSON Import (admin only) — supports single target blocks or full studio kit
  router.post('/admin/studio/import', requireAuth(['admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const mode = req.body?.mode === 'kit' ? 'kit' : 'target';
    if (mode === 'target') {
      const targetKey = String(req.body?.targetKey || '').trim();
      if (!Array.isArray(req.body?.blocks)) {
        return sendError(res, 400, 'INVALID_IMPORT', 'فایل واردشده باید شامل آرایه blocks معتبر باشد.', areq.requestId);
      }
      const nextBlocks = sanitizeCmsBlocks(req.body.blocks);
      if (targetKey === 'home') {
        pushStudioRevision('home', 'پیش از درون‌ریزی JSON', store.data.cmsHome.blocks, areq.user!.id);
        store.data.cmsHome.blocks = nextBlocks;
        store.data.cmsHome.version += 1;
        store.data.cmsHome.updatedAt = new Date().toISOString();
      } else if (targetKey.startsWith('tpl:')) {
        const k = targetKey.slice(4) as StudioSystemTemplateKey;
        if (!ALLOWED_SYSTEM_TEMPLATE_KEYS.has(k)) {
          return sendError(res, 400, 'INVALID_TEMPLATE_KEY', 'قالب هدف نامعتبر است.', areq.requestId);
        }
        const map = (store.data.studio.systemTemplates ||= {});
        if (map[k]) pushStudioRevision(targetKey, 'پیش از درون‌ریزی JSON', map[k]!.blocks, areq.user!.id);
        map[k] = { key: k, enabled: true, blocks: nextBlocks, updatedAt: new Date().toISOString() };
      } else if (targetKey.startsWith('popup:')) {
        const pop = (store.data.studio.popups || []).find((p) => p.id === targetKey.slice(6));
        if (!pop) return sendError(res, 404, 'NOT_FOUND', 'پاپ‌آپ یافت نشد.', areq.requestId);
        pop.blocks = nextBlocks;
        pop.updatedAt = new Date().toISOString();
      } else {
        const pg = store.data.customPages.find((p) => p.id === targetKey);
        if (!pg) return sendError(res, 404, 'NOT_FOUND', 'صفحه یافت نشد.', areq.requestId);
        pushStudioRevision(pg.id, 'پیش از درون‌ریزی JSON', pg.blocks, areq.user!.id);
        pg.blocks = nextBlocks;
        pg.updatedAt = new Date().toISOString();
      }
      addAudit(areq.user!.id, 'admin', 'studio.import.target', 'studio', targetKey, { blocks: nextBlocks.length }, areq.requestId);
      store.save();
      return res.json({ ok: true, blocks: nextBlocks });
    }

    // Full kit import (sanitizes every part)
    const kit = req.body?.kit;
    if (!kit || typeof kit !== 'object') {
      return sendError(res, 400, 'INVALID_KIT', 'ساختار بسته طراحی (Kit) معتبر نیست.', areq.requestId);
    }
    if (Array.isArray(kit.homeBlocks) && kit.homeBlocks.length > 0) {
      pushStudioRevision('home', 'پیش از درون‌ریزی کیت', store.data.cmsHome.blocks, areq.user!.id);
      store.data.cmsHome.blocks = sanitizeCmsBlocks(kit.homeBlocks);
      store.data.cmsHome.version += 1;
      store.data.cmsHome.updatedAt = new Date().toISOString();
    }
    if (kit.designSystem && typeof kit.designSystem === 'object') {
      store.data.studio.designSystem = sanitizeDesignSystem(kit.designSystem);
    }
    if (kit.systemTemplates && typeof kit.systemTemplates === 'object') {
      const map = (store.data.studio.systemTemplates ||= {});
      for (const [k, v] of Object.entries(kit.systemTemplates as Record<string, unknown>)) {
        if (!ALLOWED_SYSTEM_TEMPLATE_KEYS.has(k as StudioSystemTemplateKey) || !v || typeof v !== 'object') continue;
        const rec = v as Record<string, unknown>;
        if (!Array.isArray(rec.blocks)) continue;
        map[k as StudioSystemTemplateKey] = {
          key: k as StudioSystemTemplateKey,
          enabled: rec.enabled !== false,
          blocks: sanitizeCmsBlocks(rec.blocks),
          updatedAt: new Date().toISOString(),
        };
      }
    }
    addAudit(areq.user!.id, 'admin', 'studio.import.kit', 'studio', 'kit', {}, areq.requestId);
    store.save();
    return res.json({ ok: true, studio: store.data.studio });
  });

  // Public Form Builder submission (rate-limited, sanitized)
  router.post('/studio/forms/:formId/submit', (req, res) => {
    const requestId = (req as AuthedRequest).requestId || crypto.randomUUID().slice(0, 8);
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
    if (!checkFormSubmitRate(ip)) {
      return sendError(res, 429, 'RATE_LIMITED', 'تعداد ارسال‌های شما زیاد است. لطفاً یک دقیقه دیگر دوباره تلاش کنید.', requestId);
    }
    const formId = String(req.params.formId || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,60}$/.test(formId)) {
      return sendError(res, 400, 'INVALID_FORM', 'شناسه فرم معتبر نیست.', requestId);
    }
    const rawFields = req.body?.fields;
    if (!Array.isArray(rawFields) || rawFields.length === 0) {
      return sendError(res, 400, 'EMPTY_FORM', 'لطفاً حداقل یک فیلد را تکمیل کنید.', requestId);
    }
    const fields = rawFields
      .slice(0, 15)
      .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
      .map((f) => ({
        label: sanitizeText(String(f.label || 'فیلد'), 80) || 'فیلد',
        value: sanitizeText(String(f.value ?? ''), 1000),
      }))
      .filter((f) => f.value.length > 0);
    if (fields.length === 0) {
      return sendError(res, 400, 'EMPTY_FORM', 'لطفاً اطلاعات خواسته‌شده را وارد کنید.', requestId);
    }
    const submissions = (store.data.studio.formSubmissions ||= []);
    const entry: StudioFormSubmission = {
      id: `subf-${crypto.randomUUID().slice(0, 8)}`,
      formId,
      formTitle: sanitizeText(String(req.body?.formTitle || 'فرم وب‌سایت'), 80) || 'فرم وب‌سایت',
      pageKey: sanitizeText(String(req.body?.pageKey || 'site'), 48) || 'site',
      fields,
      status: 'new',
      createdAt: new Date().toISOString(),
    };
    submissions.unshift(entry);
    store.data.studio.formSubmissions = submissions.slice(0, 500);
    store.save();
    res.status(201).json({ ok: true, id: entry.id });
  });

  // Admin Form Submissions Inbox
  router.get('/admin/studio/submissions', requireAuth(['admin', 'content_editor', 'support']), (_req, res) => {
    res.json({ submissions: store.data.studio.formSubmissions || [] });
  });

  router.patch('/admin/studio/submissions/:id', requireAuth(['admin', 'content_editor', 'support']), (req, res) => {
    const areq = req as AuthedRequest;
    const list = (store.data.studio.formSubmissions ||= []);
    const item = list.find((s) => s.id === req.params.id);
    if (!item) return sendError(res, 404, 'NOT_FOUND', 'پیام فرم یافت نشد.', areq.requestId);
    if (req.body?.status === 'new' || req.body?.status === 'read' || req.body?.status === 'archived') {
      item.status = req.body.status;
      store.save();
    }
    res.json({ submission: item });
  });

  router.delete('/admin/studio/submissions/:id', requireAuth(['admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const list = (store.data.studio.formSubmissions ||= []);
    const idx = list.findIndex((s) => s.id === req.params.id);
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', 'پیام فرم یافت نشد.', areq.requestId);
    list.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  // Subscription Plans CRUD (Pricing Studio)
  router.post('/admin/plans', requireAuth(['admin', 'finance']), (req, res) => {
    const areq = req as AuthedRequest;
    const name = sanitizeText(req.body?.name || '', 80);
    if (!name) return sendError(res, 400, 'NAME_REQUIRED', 'نام پلن اشتراک الزامی است.', areq.requestId);
    const audience = req.body?.audience === 'seller' ? 'seller' : 'provider';
    const nextId = Math.max(0, ...store.data.plans.map((p) => p.id)) + 1;
    const rawLimits = req.body?.limits && typeof req.body.limits === 'object' ? (req.body.limits as Record<string, unknown>) : {};
    const features = Array.isArray(req.body?.features)
      ? req.body.features.map((s: unknown) => sanitizeText(String(s || ''), 100)).filter(Boolean).slice(0, 10)
      : [];

    const rawDuration = Number(req.body?.durationMonths);
    const durationMonths: SubscriptionDurationMonths = rawDuration === 12 ? 12 : rawDuration === 6 ? 6 : 1;
    const rawPriceMonthly = Math.max(0, Math.min(500_000_000, Math.round(Number(req.body?.priceMonthly) || 0)));
    const priceTotal =
      req.body?.priceTotal !== undefined
        ? Math.max(0, Math.min(5_000_000_000, Math.round(Number(req.body.priceTotal) || 0)))
        : rawPriceMonthly * durationMonths;

    const plan: SubscriptionPlan = {
      id: nextId,
      code: sanitizeSlug(req.body?.code || `plan-${nextId}`) || `plan-${nextId}`,
      audience,
      name,
      description: sanitizeText(req.body?.description || '', 200),
      badge: sanitizeText(req.body?.badge || '', 40),
      durationMonths,
      priceTotal,
      priceMonthly: Math.round(priceTotal / durationMonths),
      yearlyDiscountPct: Math.max(0, Math.min(80, Math.round(Number(req.body?.yearlyDiscountPct) || 0))),
      isActive: req.body?.isActive !== false,
      features,
      limits: {
        maxServices: Math.max(1, Math.min(5000, Math.round(Number(rawLimits.maxServices) || 10))),
        maxPortfolio: Math.max(1, Math.min(5000, Math.round(Number(rawLimits.maxPortfolio) || 20))),
        maxStaff: Math.max(1, Math.min(1000, Math.round(Number(rawLimits.maxStaff) || (priceTotal === 0 ? 2 : 100)))),
        maxMonthlyLedgerTx: Math.max(1, Math.min(50000, Math.round(Number(rawLimits.maxMonthlyLedgerTx) || (priceTotal === 0 ? 15 : 9999)))),
        maxMonthlyStories: Math.max(0, Math.min(5000, Math.round(Number(rawLimits.maxMonthlyStories) ?? (priceTotal === 0 ? 2 : 200)))),
        maxMonthlySms: Math.max(0, Math.min(50000, Math.round(Number(rawLimits.maxMonthlySms) ?? (priceTotal === 0 ? 10 : 9999)))),
        maxMonthlyVipOffers: Math.max(0, Math.min(5000, Math.round(Number(rawLimits.maxMonthlyVipOffers) ?? (priceTotal === 0 ? 2 : 999)))),
        maxProducts: rawLimits.maxProducts !== undefined
          ? Math.max(1, Math.min(5000, Math.round(Number(rawLimits.maxProducts) || 10)))
          : audience === 'seller' ? (priceTotal === 0 ? 10 : 9999) : undefined,
        maxMonthlyInquiryReplies: rawLimits.maxMonthlyInquiryReplies !== undefined
          ? Math.max(0, Math.min(50000, Math.round(Number(rawLimits.maxMonthlyInquiryReplies) || 0)))
          : audience === 'seller' ? (priceTotal === 0 ? 20 : 99999) : undefined,
        maxInventoryItems: rawLimits.maxInventoryItems !== undefined
          ? Math.max(1, Math.min(5000, Math.round(Number(rawLimits.maxInventoryItems) || 25)))
          : audience === 'seller' ? (priceTotal === 0 ? 25 : 9999) : undefined,
        includesFreeShop: audience === 'provider' && Boolean(rawLimits.includesFreeShop),
        unlimitedAccess: priceTotal === 0 ? false : (rawLimits.unlimitedAccess !== undefined ? Boolean(rawLimits.unlimitedAccess) : true),
        featuredPriority: priceTotal === 0 ? false : Boolean(rawLimits.featuredPriority),
        adDiscountPct: Math.max(0, Math.min(80, Math.round(Number(rawLimits.adDiscountPct) || 0))),
      },
    };

    store.data.plans.push(plan);
    addAudit(areq.user!.id, areq.user!.roles[0], 'plan.created', 'subscription_plan', String(plan.id), { name, durationMonths, priceTotal }, areq.requestId);
    store.save();
    res.status(201).json({ plan });
  });

  // Direct Free Plan monthly quota editor (MUST be registered before /admin/plans/:id)
  router.patch('/admin/plans/free-limits', requireAuth(['admin', 'finance']), (req, res) => {
    const areq = req as AuthedRequest;
    const freePlan =
      store.data.plans.find((p) => p.audience === 'provider' && p.code === 'provider_free') ||
      store.data.plans.find((p) => p.audience === 'provider' && getPlanTotalPrice(p) === 0);
    if (!freePlan) {
      return sendError(res, 404, 'FREE_PLAN_NOT_FOUND', 'پلن رایگان یافت نشد.', areq.requestId);
    }
    const clampInt = (val: unknown, fallback: number, min: number, max: number): number => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.max(min, Math.min(max, Math.round(n)));
    };
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const prev = freePlan.limits;
    freePlan.limits = {
      ...prev,
      maxServices: clampInt(body.maxServices, prev.maxServices ?? DEFAULT_FREE_LIMITS.maxServices, 1, 5000),
      maxPortfolio: clampInt(body.maxPortfolio, prev.maxPortfolio ?? DEFAULT_FREE_LIMITS.maxPortfolio, 1, 5000),
      maxStaff: clampInt(body.maxStaff, prev.maxStaff ?? DEFAULT_FREE_LIMITS.maxStaff, 1, 1000),
      maxMonthlyLedgerTx: clampInt(body.maxMonthlyLedgerTx, prev.maxMonthlyLedgerTx ?? DEFAULT_FREE_LIMITS.maxMonthlyLedgerTx, 1, 50000),
      maxMonthlyStories: clampInt(body.maxMonthlyStories, prev.maxMonthlyStories ?? DEFAULT_FREE_LIMITS.maxMonthlyStories, 0, 5000),
      maxMonthlySms: clampInt(body.maxMonthlySms, prev.maxMonthlySms ?? DEFAULT_FREE_LIMITS.maxMonthlySms, 0, 50000),
      maxMonthlyVipOffers: clampInt(body.maxMonthlyVipOffers, prev.maxMonthlyVipOffers ?? DEFAULT_FREE_LIMITS.maxMonthlyVipOffers, 0, 5000),
      unlimitedAccess: false,
      featuredPriority: false,
    };
    addAudit(
      areq.user!.id,
      areq.user!.roles[0],
      'plan.free_limits.updated',
      'subscription_plan',
      String(freePlan.id),
      { limits: freePlan.limits },
      areq.requestId
    );
    store.save();
    res.json({ plan: freePlan, serverNowIso: getTrustedNowIso() });
  });

  // Direct Seller Free Plan monthly quota editor (MUST be registered before /admin/plans/:id)
  router.patch('/admin/plans/seller-free-limits', requireAuth(['admin', 'finance']), (req, res) => {
    const areq = req as AuthedRequest;
    const freePlan =
      store.data.plans.find((p) => p.audience === 'seller' && p.code === 'seller_free') ||
      store.data.plans.find((p) => p.audience === 'seller' && getPlanTotalPrice(p) === 0);
    if (!freePlan) {
      return sendError(res, 404, 'FREE_PLAN_NOT_FOUND', 'پلن رایگان فروشگاه یافت نشد.', areq.requestId);
    }
    const clampInt = (val: unknown, fallback: number, min: number, max: number): number => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.max(min, Math.min(max, Math.round(n)));
    };
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const prev = freePlan.limits;
    freePlan.limits = {
      ...prev,
      maxProducts: clampInt(body.maxProducts, prev.maxProducts ?? DEFAULT_SELLER_FREE_LIMITS.maxProducts, 1, 5000),
      maxMonthlyLedgerTx: clampInt(body.maxMonthlyLedgerTx, prev.maxMonthlyLedgerTx ?? DEFAULT_SELLER_FREE_LIMITS.maxMonthlyLedgerTx, 1, 50000),
      maxMonthlyInquiryReplies: clampInt(body.maxMonthlyInquiryReplies, prev.maxMonthlyInquiryReplies ?? DEFAULT_SELLER_FREE_LIMITS.maxMonthlyInquiryReplies, 0, 50000),
      maxInventoryItems: clampInt(body.maxInventoryItems, prev.maxInventoryItems ?? DEFAULT_SELLER_FREE_LIMITS.maxInventoryItems, 1, 5000),
      unlimitedAccess: false,
      featuredPriority: false,
    };
    addAudit(
      areq.user!.id,
      areq.user!.roles[0],
      'plan.seller_free_limits.updated',
      'subscription_plan',
      String(freePlan.id),
      { limits: freePlan.limits },
      areq.requestId
    );
    store.save();
    res.json({ plan: freePlan, serverNowIso: getTrustedNowIso() });
  });

  router.patch('/admin/plans/:id', requireAuth(['admin', 'finance']), (req, res) => {
    const areq = req as AuthedRequest;
    const plan = store.data.plans.find((p) => p.id === Number(req.params.id));
    if (!plan) return sendError(res, 404, 'NOT_FOUND', 'پلن اشتراک یافت نشد.', areq.requestId);
    if (typeof req.body?.name === 'string' && req.body.name.trim()) plan.name = sanitizeText(req.body.name, 80);
    if (typeof req.body?.description === 'string') plan.description = sanitizeText(req.body.description, 200);
    if (typeof req.body?.badge === 'string') plan.badge = sanitizeText(req.body.badge, 40);
    if (req.body?.audience === 'provider' || req.body?.audience === 'seller') plan.audience = req.body.audience;
    if (req.body?.durationMonths !== undefined) {
      const dm = Number(req.body.durationMonths);
      plan.durationMonths = dm === 12 ? 12 : dm === 6 ? 6 : 1;
    }
    const months = getPlanDurationMonths(plan);
    if (req.body?.priceTotal !== undefined) {
      plan.priceTotal = Math.max(0, Math.min(5_000_000_000, Math.round(Number(req.body.priceTotal) || 0)));
      plan.priceMonthly = Math.round(plan.priceTotal / months);
    } else if (req.body?.priceMonthly !== undefined) {
      plan.priceMonthly = Math.max(0, Math.min(500_000_000, Math.round(Number(req.body.priceMonthly) || 0)));
      plan.priceTotal = plan.priceMonthly * months;
    }
    if (req.body?.yearlyDiscountPct !== undefined) {
      plan.yearlyDiscountPct = Math.max(0, Math.min(80, Math.round(Number(req.body.yearlyDiscountPct) || 0)));
    }
    if (typeof req.body?.isActive === 'boolean') plan.isActive = req.body.isActive;
    if (Array.isArray(req.body?.features)) {
      plan.features = req.body.features.map((s: unknown) => sanitizeText(String(s || ''), 100)).filter(Boolean).slice(0, 10);
    }
    const isLockedFreePlan = plan.code === 'provider_free' || plan.code === 'seller_free';
    if (req.body?.limits && typeof req.body.limits === 'object') {
      const rl = req.body.limits as Record<string, unknown>;
      if (rl.maxServices !== undefined) plan.limits.maxServices = Math.max(1, Math.min(5000, Math.round(Number(rl.maxServices) || 1)));
      if (rl.maxPortfolio !== undefined) plan.limits.maxPortfolio = Math.max(1, Math.min(5000, Math.round(Number(rl.maxPortfolio) || 1)));
      if (rl.maxStaff !== undefined) plan.limits.maxStaff = Math.max(1, Math.min(1000, Math.round(Number(rl.maxStaff) || 1)));
      if (rl.maxMonthlyLedgerTx !== undefined) plan.limits.maxMonthlyLedgerTx = Math.max(1, Math.min(50000, Math.round(Number(rl.maxMonthlyLedgerTx) || 1)));
      if (rl.maxMonthlyStories !== undefined) plan.limits.maxMonthlyStories = Math.max(0, Math.min(5000, Math.round(Number(rl.maxMonthlyStories) || 0)));
      if (rl.maxMonthlySms !== undefined) plan.limits.maxMonthlySms = Math.max(0, Math.min(50000, Math.round(Number(rl.maxMonthlySms) || 0)));
      if (rl.maxMonthlyVipOffers !== undefined) plan.limits.maxMonthlyVipOffers = Math.max(0, Math.min(5000, Math.round(Number(rl.maxMonthlyVipOffers) || 0)));
      if (rl.maxProducts !== undefined) plan.limits.maxProducts = Math.max(1, Math.min(5000, Math.round(Number(rl.maxProducts) || 1)));
      if (rl.maxMonthlyInquiryReplies !== undefined) plan.limits.maxMonthlyInquiryReplies = Math.max(0, Math.min(50000, Math.round(Number(rl.maxMonthlyInquiryReplies) || 0)));
      if (rl.maxInventoryItems !== undefined) plan.limits.maxInventoryItems = Math.max(1, Math.min(5000, Math.round(Number(rl.maxInventoryItems) || 1)));
      if (typeof rl.includesFreeShop === 'boolean') {
        plan.limits.includesFreeShop = isLockedFreePlan ? false : (plan.audience === 'provider' && rl.includesFreeShop);
      }
      if (typeof rl.unlimitedAccess === 'boolean') {
        plan.limits.unlimitedAccess = isLockedFreePlan ? false : rl.unlimitedAccess;
      }
      if (typeof rl.featuredPriority === 'boolean') {
        plan.limits.featuredPriority = isLockedFreePlan ? false : rl.featuredPriority;
      }
      if (rl.adDiscountPct !== undefined) plan.limits.adDiscountPct = Math.max(0, Math.min(80, Math.round(Number(rl.adDiscountPct) || 0)));
    }
    addAudit(areq.user!.id, areq.user!.roles[0], 'plan.updated', 'subscription_plan', String(plan.id), { name: plan.name, durationMonths: months, priceTotal: plan.priceTotal }, areq.requestId);
    store.save();
    res.json({ plan });
  });

  router.delete('/admin/plans/:id', requireAuth(['admin']), (req, res) => {
    const areq = req as AuthedRequest;
    if (store.data.plans.length <= 1) {
      return sendError(res, 400, 'LAST_PLAN', 'حداقل یک پلن اشتراک باید در سیستم باقی بماند.', areq.requestId);
    }
    const idx = store.data.plans.findIndex((p) => p.id === Number(req.params.id));
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', 'پلن اشتراک یافت نشد.', areq.requestId);
    const [removed] = store.data.plans.splice(idx, 1);
    addAudit(areq.user!.id, 'admin', 'plan.deleted', 'subscription_plan', String(removed.id), { name: removed.name }, areq.requestId);
    store.save();
    res.json({ ok: true });
  });

  router.patch('/admin/subscriptions/:id', requireAuth(['admin', 'finance']), (req, res) => {
    const areq = req as AuthedRequest;
    const sub = store.data.subscriptions.find((s) => s.id === req.params.id);
    if (!sub) return sendError(res, 404, 'NOT_FOUND', 'اشتراک یافت نشد.', areq.requestId);
    if (['trial', 'active', 'expired', 'cancelled'].includes(req.body?.status)) {
      sub.status = req.body.status;
      if (sub.status === 'active') {
        sub.isPromo = false;
        sub.activatedAt = new Date().toISOString();
      }
    }
    if (req.body?.planId !== undefined) {
      const plan = store.data.plans.find((p) => p.id === Number(req.body.planId));
      if (plan) {
        sub.planId = plan.id;
        sub.planName = plan.name;
        sub.durationMonths = getPlanDurationMonths(plan);
        sub.isPromo = getPlanTotalPrice(plan) === 0;
      }
    }
    if (typeof req.body?.extendDays === 'number' && Number.isFinite(req.body.extendDays)) {
      const days = Math.max(1, Math.min(730, Math.round(req.body.extendDays)));
      const base = Math.max(Date.now(), new Date(sub.endsAt).getTime() || Date.now());
      sub.endsAt = new Date(base + days * 86400_000).toISOString();
      sub.status = 'active';
      sub.isPromo = false;
      sub.activatedAt = new Date().toISOString();
      // Reset reminder flag so the new cycle triggers its own 7-day-before alert
      sub.expiryReminderSentForEndsAt = undefined;
      sub.expiryReminderSentAt = undefined;
    }
    addAudit(areq.user!.id, areq.user!.roles[0], 'subscription.updated', 'subscription', sub.id, { status: sub.status, planId: sub.planId, endsAt: sub.endsAt }, areq.requestId);
    store.save();
    res.json({ subscription: sub });
  });

  router.post('/admin/subscriptions/check-expiry-reminders', requireAuth(['admin', 'finance']), (req, res) => {
    const areq = req as AuthedRequest;
    const result = processSubscriptionExpiryReminders(undefined, areq.requestId);
    addAudit(
      areq.user!.id,
      areq.user!.roles[0],
      'subscription.expiry.checked',
      'subscription',
      'all',
      { remindersSent: result.remindersSent, expiredMarked: result.expiredMarked },
      areq.requestId
    );
    store.save();
    res.json({ ok: true, ...result });
  });

  router.post('/admin/subscriptions/:id/send-expiry-reminder', requireAuth(['admin', 'finance']), (req, res) => {
    const areq = req as AuthedRequest;
    const sub = store.data.subscriptions.find((s) => s.id === req.params.id);
    if (!sub) return sendError(res, 404, 'NOT_FOUND', 'اشتراک یافت نشد.', areq.requestId);
    const result = sendSubscriptionExpiryReminderFor(sub, { force: true, requestId: areq.requestId });
    addAudit(
      areq.user!.id,
      areq.user!.roles[0],
      'subscription.reminder.sent',
      'subscription',
      sub.id,
      { daysLeft: result.daysLeft },
      areq.requestId
    );
    store.save();
    res.json({ ok: true, subscription: sub, daysLeft: result.daysLeft });
  });

  // Ad Placement Pricing Editor
  router.patch('/admin/ads/placements/:id', requireAuth(['admin', 'finance']), (req, res) => {
    const areq = req as AuthedRequest;
    const pl = store.data.placements.find((p) => p.id === Number(req.params.id));
    if (!pl) return sendError(res, 404, 'NOT_FOUND', 'جایگاه تبلیغاتی یافت نشد.', areq.requestId);
    if (typeof req.body?.name === 'string' && req.body.name.trim()) pl.name = sanitizeText(req.body.name, 80);
    if (req.body?.unitPrice !== undefined) {
      pl.unitPrice = Math.max(0, Math.min(500_000_000, Math.round(Number(req.body.unitPrice) || 0)));
    }
    if (req.body?.slots !== undefined) {
      pl.slots = Math.max(1, Math.min(50, Math.round(Number(req.body.slots) || 1)));
    }
    if (typeof req.body?.isActive === 'boolean') pl.isActive = req.body.isActive;
    addAudit(areq.user!.id, areq.user!.roles[0], 'ad.placement.updated', 'ad_placement', String(pl.id), { unitPrice: pl.unitPrice, slots: pl.slots }, areq.requestId);
    store.save();
    res.json({ placement: pl });
  });

  // Platform Financial Transactions Ledger
  router.post('/admin/finance/transactions', requireAuth(['admin', 'finance']), (req, res) => {
    const areq = req as AuthedRequest;
    const title = sanitizeText(req.body?.title || '', 140);
    const amount = Math.round(Number(req.body?.amount) || 0);
    if (!title || amount <= 0 || amount > 5_000_000_000) {
      return sendError(res, 400, 'INVALID_TX', 'عنوان و مبلغ معتبر (بزرگ‌تر از صفر) الزامی است.', areq.requestId);
    }
    const kind: PlatformTxKind = ['income', 'expense', 'payout', 'refund'].includes(req.body?.kind)
      ? req.body.kind
      : 'income';
    const method: PlatformTransaction['method'] = ['gateway', 'pos', 'cash', 'card_transfer', 'credit'].includes(req.body?.method)
      ? req.body.method
      : 'gateway';
    const tx: PlatformTransaction = {
      id: `ptx-${crypto.randomUUID().slice(0, 8)}`,
      kind,
      category: sanitizeText(req.body?.category || (kind === 'income' ? 'سایر درآمدها' : 'هزینه عملیاتی'), 60),
      title,
      amount,
      method,
      date: typeof req.body?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date) ? req.body.date : getTehranTodayYmd(),
      note: typeof req.body?.note === 'string' ? sanitizeText(req.body.note, 240) : undefined,
      createdAt: new Date().toISOString(),
    };
    store.data.platformTransactions.unshift(tx);
    addAudit(areq.user!.id, areq.user!.roles[0], 'finance.tx.created', 'transaction', tx.id, { kind, amount }, areq.requestId);
    store.save();
    res.status(201).json({ transaction: tx });
  });

  router.delete('/admin/finance/transactions/:id', requireAuth(['admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const idx = store.data.platformTransactions.findIndex((t) => t.id === req.params.id);
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', 'تراکنش یافت نشد.', areq.requestId);
    const [removed] = store.data.platformTransactions.splice(idx, 1);
    addAudit(areq.user!.id, 'admin', 'finance.tx.deleted', 'transaction', removed.id, { amount: removed.amount }, areq.requestId);
    store.save();
    res.json({ ok: true });
  });

  // Audience & Users Management (with strict self-lockout protection)
  router.patch('/admin/users/:id', requireAuth(['admin', 'support']), (req, res) => {
    const areq = req as AuthedRequest;
    const target = store.data.users.find((u) => u.id === req.params.id);
    if (!target) return sendError(res, 404, 'NOT_FOUND', 'کاربر یافت نشد.', areq.requestId);
    const isSelf = target.id === areq.user!.id;
    const callerIsAdmin = areq.user!.roles.includes('admin');

    if (req.body?.status === 'active' || req.body?.status === 'blocked') {
      if (isSelf && req.body.status === 'blocked') {
        return sendError(res, 400, 'SELF_BLOCK_FORBIDDEN', 'امکان مسدود کردن حساب کاربری خودتان وجود ندارد.', areq.requestId);
      }
      if (target.roles.includes('admin') && !callerIsAdmin && req.body.status === 'blocked') {
        return sendError(res, 403, 'ADMIN_PROTECTED', 'فقط مدیر اصلی می‌تواند وضعیت حساب مدیران را تغییر دهد.', areq.requestId);
      }
      target.status = req.body.status;
      if (target.status === 'blocked') void revokeAllSessionsForUser(target.id);
    }

    if (Array.isArray(req.body?.roles)) {
      if (!callerIsAdmin) {
        return sendError(res, 403, 'ADMIN_ONLY', 'تغییر نقش کاربران فقط برای مدیر اصلی مجاز است.', areq.requestId);
      }
      const nextRoles: UserRole[] = Array.from(
        new Set<UserRole>(
          (req.body.roles as unknown[]).filter((r): r is UserRole => ALLOWED_ROLES.has(r as UserRole))
        )
      );
      if (nextRoles.length === 0) {
        return sendError(res, 400, 'ROLE_REQUIRED', 'هر کاربر باید حداقل یک نقش فعال داشته باشد.', areq.requestId);
      }
      if (isSelf && !nextRoles.includes('admin')) {
        return sendError(res, 400, 'SELF_DEMOTE_FORBIDDEN', 'امکان حذف دسترسی مدیر اصلی از حساب خودتان وجود ندارد.', areq.requestId);
      }
      target.roles = nextRoles;
      void revokeAllSessionsForUser(target.id);
    }

    if (!areq.user!.roles.includes('admin') && req.body?.pointsDelta !== undefined) {
      return sendError(res, 403, 'ADMIN_ONLY', 'تعدیل امتیاز فقط برای مدیر اصلی مجاز است.', areq.requestId);
    }
    if (typeof req.body?.pointsDelta === 'number' && Number.isFinite(req.body.pointsDelta) && req.body.pointsDelta !== 0) {
      const delta = Math.max(-50_000, Math.min(50_000, Math.round(req.body.pointsDelta)));
      target.pointsBalance = Math.max(0, (target.pointsBalance ?? 0) + delta);
      store.data.pointTransactions.unshift({
        id: `ptx-${crypto.randomUUID().slice(0, 8)}`,
        userId: target.id,
        points: Math.abs(delta),
        kind: delta > 0 ? 'earn' : 'redeem',
        reason: sanitizeText(req.body?.pointsReason || (delta > 0 ? 'هدیه مدیریت آراسته' : 'تعدیل امتیاز توسط مدیریت'), 120),
        createdAt: new Date().toISOString(),
      });
    }

    if (typeof req.body?.firstName === 'string' && req.body.firstName.trim()) {
      target.firstName = sanitizeText(req.body.firstName, 40);
    }
    if (typeof req.body?.lastName === 'string' && req.body.lastName.trim()) {
      target.lastName = sanitizeText(req.body.lastName, 40);
    }

    addAudit(areq.user!.id, areq.user!.roles[0], 'user.updated', 'user', target.id, { status: target.status, roles: target.roles }, areq.requestId);
    store.save();
    res.json({ user: target });
  });

  // Broadcast In-App Notification to Audience Segment or Single User
  router.post('/admin/users/broadcast', requireAuth(['admin', 'support']), (req, res) => {
    const areq = req as AuthedRequest;
    const title = sanitizeText(req.body?.title || '', 100);
    const body = sanitizeText(req.body?.body || '', 400);
    if (!title || !body) {
      return sendError(res, 400, 'MESSAGE_REQUIRED', 'عنوان و متن پیام الزامی است.', areq.requestId);
    }
    const segment = String(req.body?.segment || 'all');
    const targetUserId = typeof req.body?.userId === 'string' ? req.body.userId : '';
    const recipients = store.data.users.filter((u) => {
      if (u.status !== 'active') return false;
      if (segment === 'user') return u.id === targetUserId;
      if (segment === 'customers') return u.roles.includes('customer') && !u.roles.includes('admin');
      if (segment === 'providers') return u.roles.includes('provider_owner') || u.roles.includes('provider_staff');
      if (segment === 'sellers') return u.roles.includes('seller');
      return true;
    });

    const nowIso = new Date().toISOString();
    for (const u of recipients) {
      addNotification({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: u.id,
        type: 'system',
        channelIdentity: 'info',
        title,
        body,
        createdAt: nowIso,
      });
    }
    addAudit(areq.user!.id, areq.user!.roles[0], 'broadcast.sent', 'notification', segment, { count: recipients.length, title }, areq.requestId);
    store.save();
    res.status(201).json({ sentCount: recipients.length });
  });

  // Admin Oversight for Providers, Bookings & Service Categories
  router.patch('/admin/providers/:id/visibility', requireAuth(['admin', 'support']), (req, res) => {
    const areq = req as AuthedRequest;
    const prov = store.data.providers.find((p) => p.id === req.params.id);
    if (!prov) return sendError(res, 404, 'NOT_FOUND', 'مرکز یافت نشد.', areq.requestId);
    if (typeof req.body?.isPublic === 'boolean') prov.isPublic = req.body.isPublic;
    if (['approved', 'suspended', 'submitted'].includes(req.body?.verificationStatus)) {
      prov.verificationStatus = req.body.verificationStatus;
      if (req.body.verificationStatus === 'suspended') prov.isPublic = false;
    }
    addAudit(areq.user!.id, areq.user!.roles[0], 'provider.visibility.updated', 'provider', prov.id, { isPublic: prov.isPublic }, areq.requestId);
    store.save();
    res.json({ provider: prov });
  });

  // Full troubleshooting dossier for a single booking (Admin / Support / Finance)
  router.get('/admin/bookings/:id/inspect', requireAuth(['admin', 'support', 'finance']), (req, res) => {
    const areq = req as AuthedRequest;
    const booking = store.data.bookings.find((b) => b.id === req.params.id);
    if (!booking) return sendError(res, 404, 'NOT_FOUND', 'رزرو یافت نشد.', areq.requestId);

    const provider = store.data.providers.find((p) => p.id === booking.providerId);
    const specialist = booking.staffId
      ? store.data.staff.find((s) => s.id === booking.staffId)
      : undefined;
    const customer = store.data.users.find((u) => u.id === booking.customerId);
    const normMobile = normalizeIranMobile(booking.customerMobile || '');
    const salonClient = store.data.salonClients.find(
      (c) =>
        c.providerId === booking.providerId &&
        ((normMobile && normalizeIranMobile(c.mobile) === normMobile) ||
          (customer && normalizeIranMobile(c.mobile) === normalizeIranMobile(customer.mobile)))
    );
    const smsLogs = (store.data.smsReminders || []).filter((s) => s.bookingId === booking.id);
    const aftercareCard = (store.data.aftercareCards || []).find((a) => a.bookingId === booking.id) || null;
    const ledgerEntries = store.data.ledger.filter((l) => l.bookingId === booking.id);
    const auditLogs = store.data.auditLogs.filter((a) => a.targetId === booking.id);
    const relatedLogs = store.data.appLogs.filter(
      (l) => l.message.includes(booking.id) || (l.details || '').includes(booking.id)
    );

    res.json({
      booking,
      provider: provider
        ? {
            id: provider.id,
            displayName: provider.displayName,
            slug: provider.slug,
            neighborhood: provider.neighborhood,
            phoneMasked: maskMobile(provider.phone || ''),
            verificationStatus: provider.verificationStatus,
            isPublic: provider.isPublic,
            maxRiskTier: provider.maxRiskTier,
          }
        : null,
      specialist: specialist
        ? {
            id: specialist.id,
            name: specialist.name,
            title: specialist.title,
            mobile: specialist.mobile,
            compensationType: specialist.compensationType,
            commissionPct: specialist.commissionPct,
            isActive: specialist.isActive,
          }
        : null,
      customer: customer
        ? {
            id: customer.id,
            firstName: customer.firstName,
            lastName: customer.lastName,
            mobile: customer.mobile,
            status: customer.status,
            pointsBalance: customer.pointsBalance ?? 0,
            createdAt: customer.createdAt,
          }
        : null,
      salonClient: salonClient || null,
      smsLogs,
      aftercareCard,
      ledgerEntries,
      auditLogs,
      relatedLogs,
    });
  });

  router.patch('/admin/bookings/:id/note', requireAuth(['admin', 'support']), (req, res) => {
    const areq = req as AuthedRequest;
    const bk = store.data.bookings.find((b) => b.id === req.params.id);
    if (!bk) return sendError(res, 404, 'NOT_FOUND', 'رزرو یافت نشد.', areq.requestId);
    const note = sanitizeText(req.body?.internalNote || '', 600);
    bk.internalNote = note;
    addAudit(
      areq.user!.id,
      areq.user!.roles[0],
      'booking.note.updated',
      'booking',
      bk.id,
      { noteLength: note.length },
      areq.requestId
    );
    addAppLog('info', areq.requestId, 'support', `بروزرسانی یادداشت پشتیبانی نوبت ${bk.id}`);
    store.save();
    res.json({ booking: bk });
  });

  router.patch('/admin/bookings/:id/status', requireAuth(['admin', 'support']), (req, res) => {
    const areq = req as AuthedRequest;
    const bk = store.data.bookings.find((b) => b.id === req.params.id);
    if (!bk) return sendError(res, 404, 'NOT_FOUND', 'رزرو یافت نشد.', areq.requestId);
    const nextStatus = req.body?.status as BookingStatus;
    const ALLOWED_ADMIN_STATUSES: BookingStatus[] = [
      'pending',
      'confirmed',
      'completed',
      'cancelled',
      'rejected',
      'no_show',
      'expired',
    ];
    if (!ALLOWED_ADMIN_STATUSES.includes(nextStatus)) {
      return sendError(res, 400, 'INVALID_STATUS', 'وضعیت رزرو معتبر نیست.', areq.requestId);
    }

    const prevStatus = bk.status;
    const reason = typeof req.body?.reason === 'string' ? sanitizeText(req.body.reason, 240) : '';
    const notifyCustomer = req.body?.notifyCustomer !== false;
    const provider = store.data.providers.find((p) => p.id === bk.providerId);

    bk.status = nextStatus;
    if (reason) bk.cancelReason = reason;

    if (['cancelled', 'rejected', 'completed', 'no_show', 'expired'].includes(nextStatus)) {
      cancelSmsReminderForBooking(bk);
    }

    if (nextStatus === 'no_show' && prevStatus !== 'no_show') {
      const client = ensureSalonClientForBooking(bk.providerId, bk);
      client.noShowCount = (client.noShowCount || 0) + 1;
    }

    if (nextStatus === 'confirmed' && prevStatus !== 'confirmed') {
      ensureSalonClientForBooking(bk.providerId, bk);
      if (notifyCustomer && bk.customerId && store.data.users.some((u) => u.id === bk.customerId)) {
        addNotification({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: bk.customerId,
          type: 'booking.confirmed',
          channelIdentity: 'ok',
          title: 'نوبت شما تأیید شد',
          body: `نوبت شما در ${bk.providerName} (${formatJalaliShortDay(bk.date)} ساعت ${toFaDigits(bk.startTime)}) توسط پشتیبانی آراسته تأیید شد.`,
          createdAt: new Date().toISOString(),
        });
      }
    } else if ((nextStatus === 'cancelled' || nextStatus === 'rejected') && prevStatus !== nextStatus) {
      loyalty.refundGiftCardForBooking(bk);
      loyalty.notifyWaitlistOnCancellation(bk, provider);
      if (notifyCustomer && bk.customerId && store.data.users.some((u) => u.id === bk.customerId)) {
        addNotification({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: bk.customerId,
          type: 'booking.rejected',
          channelIdentity: 'no',
          title: nextStatus === 'rejected' ? 'نوبت شما رد شد' : 'نوبت شما لغو شد',
          body: `نوبت ${bk.serviceTitle} در ${bk.providerName} توسط پشتیبانی ${nextStatus === 'rejected' ? 'رد' : 'لغو'} شد.${reason ? ` دلیل: ${reason}` : ''}`,
          createdAt: new Date().toISOString(),
        });
      }
    } else if (nextStatus === 'no_show' && prevStatus !== 'no_show') {
      if (notifyCustomer && bk.customerId && store.data.users.some((u) => u.id === bk.customerId)) {
        addNotification({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: bk.customerId,
          type: 'system',
          channelIdentity: 'info',
          title: 'ثبت عدم حضور در نوبت',
          body: `برای نوبت «${bk.serviceTitle}» در ${bk.providerName} وضعیت عدم حضور ثبت شد.${reason ? ` توضیح: ${reason}` : ''}`,
          createdAt: new Date().toISOString(),
        });
      }
    } else if (nextStatus === 'completed' && prevStatus !== 'completed') {
      if (!bk.pointsEarned && bk.customerId && store.data.users.some((u) => u.id === bk.customerId)) {
        const earned = 100 + Math.floor((bk.priceSnapshot || 0) / 100000) * 10;
        const awarded = awardCustomerPoints(
          bk.customerId,
          earned,
          `تکمیل نوبت «${bk.serviceTitle}» در ${bk.providerName}`,
          bk.id
        );
        if (awarded > 0) {
          bk.pointsEarned = awarded;
          addNotification({
            id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
            userId: bk.customerId,
            type: 'system',
            channelIdentity: 'ok',
            title: `+${awarded} امتیاز آراسته‌کلاب دریافت کردید`,
            body: `بابت انجام نوبت «${bk.serviceTitle}»، ${awarded} امتیاز به باشگاه مشتریان شما اضافه شد.`,
            createdAt: new Date().toISOString(),
          });
        }
        if (provider) {
          awardLoyaltyMilestoneIfReached(bk.customerId, provider, bk.id);
        }
      }
      if (provider) {
        loyalty.awardStampCardProgressIfEligible(bk, provider);
        const client = ensureSalonClientForBooking(bk.providerId, bk);
        client.lastVisitDate = bk.date;
        const intervalDays = loyalty.getServiceRepeatInterval(provider.id, bk.serviceId, bk.serviceTitle);
        if (intervalDays > 0) {
          client.nextRecallDate = addDaysYmd(bk.date, intervalDays);
          client.recallServiceTitle = `ترمیم ${bk.serviceTitle}`;
        }
      }
    }

    addAudit(
      areq.user!.id,
      areq.user!.roles[0],
      'booking.status.override',
      'booking',
      bk.id,
      { prevStatus, status: nextStatus, reason: reason || undefined, providerId: bk.providerId, customerName: bk.customerName },
      areq.requestId
    );
    addAppLog(
      nextStatus === 'no_show' || nextStatus === 'cancelled' || nextStatus === 'rejected' ? 'warn' : 'info',
      areq.requestId,
      'support',
      `تغییر وضعیت نوبت ${bk.id} (${bk.customerName}) از ${prevStatus} به ${nextStatus}${reason ? ` — ${reason}` : ''}`
    );
    store.save();
    res.json({ booking: bk });
  });

  router.patch('/admin/service-types/:id/toggle', requireAuth(['admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const st = store.data.serviceTypes.find((c) => c.id === Number(req.params.id));
    if (!st) return sendError(res, 404, 'NOT_FOUND', 'دسته‌بندی یافت نشد.', areq.requestId);
    st.isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : !st.isActive;
    catalogRevision += 1;
    addAudit(areq.user!.id, 'admin', 'catalog.toggled', 'service_type', String(st.id), { isActive: st.isActive }, areq.requestId);
    store.save();
    res.json({ serviceType: st });
  });

  // Core Platform Settings & Rules
  router.patch('/admin/settings', requireAuth(['admin', 'finance']), (req, res) => {
    const areq = req as AuthedRequest;
    const s = store.data.settings;
    if (req.body?.platformCommissionPct !== undefined) {
      s.platformCommissionPct = Math.max(0, Math.min(50, Number(req.body.platformCommissionPct) || 0));
    }
    if (req.body?.taxPct !== undefined) {
      s.taxPct = Math.max(0, Math.min(30, Number(req.body.taxPct) || 0));
    }
    if (req.body?.bookingPendingTtlHours !== undefined) {
      s.bookingPendingTtlHours = Math.max(1, Math.min(168, Math.round(Number(req.body.bookingPendingTtlHours) || 12)));
    }
    if (req.body?.contactViewDailyLimit !== undefined) {
      s.contactViewDailyLimit = Math.max(1, Math.min(1000, Math.round(Number(req.body.contactViewDailyLimit) || 30)));
    }
    if (typeof req.body?.promoEndDate === 'string' && !Number.isNaN(new Date(req.body.promoEndDate).getTime())) {
      s.promoEndDate = new Date(req.body.promoEndDate).toISOString();
      store.data.cmsHome.promoEndDate = s.promoEndDate;
    }
    if ((req.body?.bannedAdTerms !== undefined || req.body?.bannedProductTerms !== undefined) && !areq.user!.roles.includes('admin')) {
      return sendError(res, 403, 'ADMIN_ONLY', 'ویرایش واژه‌های ممنوعه فقط برای مدیر اصلی مجاز است.', areq.requestId);
    }
    if (Array.isArray(req.body?.bannedAdTerms)) {
      s.bannedAdTerms = req.body.bannedAdTerms.map((t: unknown) => sanitizeText(String(t || ''), 40)).filter(Boolean).slice(0, 60);
    }
    if (Array.isArray(req.body?.bannedProductTerms)) {
      s.bannedProductTerms = req.body.bannedProductTerms.map((t: unknown) => sanitizeText(String(t || ''), 40)).filter(Boolean).slice(0, 60);
    }
    addAudit(areq.user!.id, areq.user!.roles[0], 'settings.updated', 'settings', 'platform', { commissionPct: s.platformCommissionPct, taxPct: s.taxPct }, areq.requestId);
    store.save();
    res.json({ settings: s });
  });

  // Clear runtime app logs only (audit logs remain strictly append-only)
  router.delete('/admin/logs', requireAuth(['admin']), (req, res) => {
    const areq = req as AuthedRequest;
    const count = store.data.appLogs.length;
    store.data.appLogs = [];
    addAudit(areq.user!.id, 'admin', 'logs.cleared', 'system', 'app_logs', { clearedCount: count }, areq.requestId);
    store.save();
    res.json({ ok: true, clearedCount: count });
  });

  const purgeExpiredZipTickets = (now = Date.now()) => {
    for (const [k, v] of zipDownloadTickets.entries()) {
      if (v.expiresAt <= now) zipDownloadTickets.delete(k);
    }
    while (zipDownloadTickets.size > 50) {
      const oldest = zipDownloadTickets.keys().next().value;
      if (!oldest) break;
      zipDownloadTickets.delete(oldest);
    }
  };

  // Issue a short-lived, single-use download ticket so browsers can download natively
  // without putting the session Bearer token in the URL.
  router.post('/admin/export-project-zip/ticket', requireAuth(['admin']), (req, res) => {
    const areq = req as AuthedRequest;
    if (!config.enableProjectExport) {
      return sendError(res, 404, 'EXPORT_DISABLED', 'خروجی گرفتن از کد پروژه در این محیط غیرفعال است.', areq.requestId);
    }
    const now = Date.now();
    purgeExpiredZipTickets(now);
    const ticket = crypto.randomBytes(24).toString('hex');
    const expiresInSec = 60;
    zipDownloadTickets.set(ticket, { userId: areq.user!.id, expiresAt: now + expiresInSec * 1000 });
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ticket,
      url: `/api/v1/admin/export-project-zip?ticket=${encodeURIComponent(ticket)}`,
      expiresInSec,
    });
  });

  // Admin-only Project Source Archive Export (excludes .env secrets, .data runtime DB, node_modules, dist)
  // Accepts either an Authorization Bearer token (admin) or a single-use ?ticket= issued above.
  router.get('/admin/export-project-zip', async (req, res) => {
    const areq = req as AuthedRequest;
    if (!config.enableProjectExport) {
      return sendError(res, 404, 'EXPORT_DISABLED', 'خروجی گرفتن از کد پروژه در این محیط غیرفعال است.', areq.requestId);
    }
    const rawTicket = typeof req.query.ticket === 'string' ? req.query.ticket.trim() : '';
    let actorUser = areq.user;
    let usedTicket = false;

    if (rawTicket) {
      purgeExpiredZipTickets(Date.now());
      if (!/^[a-f0-9]{48}$/i.test(rawTicket)) {
        return sendError(res, 401, 'TICKET_INVALID', 'لینک دانلود نامعتبر است.', areq.requestId);
      }
      const entry = zipDownloadTickets.get(rawTicket);
      zipDownloadTickets.delete(rawTicket);
      if (!entry || entry.expiresAt <= Date.now()) {
        return sendError(res, 401, 'TICKET_EXPIRED', 'لینک دانلود منقضی یا قبلاً استفاده شده است. دوباره تلاش کنید.', areq.requestId);
      }
      const ticketUser = store.data.users.find(
        (u) => u.id === entry.userId && u.status === 'active' && u.roles.includes('admin')
      );
      if (!ticketUser) {
        return sendError(res, 403, 'FORBIDDEN', 'شما دسترسی لازم برای این بخش را ندارید.', areq.requestId);
      }
      actorUser = ticketUser;
      usedTicket = true;
    } else {
      if (!actorUser) {
        return sendError(res, 401, 'UNAUTHORIZED', 'برای انجام این عملیات باید وارد حساب کاربری خود شوید.', areq.requestId);
      }
      if (!actorUser.roles.includes('admin')) {
        return sendError(res, 403, 'FORBIDDEN', 'شما دسترسی لازم برای این بخش را ندارید.', areq.requestId);
      }
    }

    try {
      const rootDir = path.resolve(process.cwd());
      const zip = new JSZip();

      const allowedRootFiles = [
        'package.json',
        'package-lock.json',
        'tsconfig.json',
        'vite.config.ts',
        'index.html',
        'metadata.json',
        '.env.example',
        '.gitignore',
        'server.ts',
      ];

      for (const relName of allowedRootFiles) {
        const absPath = path.resolve(rootDir, relName);
        if (absPath.startsWith(rootDir + path.sep) && fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
          zip.file(relName, fs.readFileSync(absPath));
        }
      }

      const allowedDirs = ['server', 'src', 'public'];
      const addDirectorySafe = (dirRel: string) => {
        const absDir = path.resolve(rootDir, dirRel);
        if (!absDir.startsWith(rootDir + path.sep) || !fs.existsSync(absDir)) return;
        const entries = fs.readdirSync(absDir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') {
            continue;
          }
          const childRel = path.posix.join(dirRel.replace(/\\/g, '/'), entry.name);
          const childAbs = path.resolve(rootDir, childRel);
          if (!childAbs.startsWith(rootDir + path.sep)) continue;
          if (entry.isDirectory()) {
            addDirectorySafe(childRel);
          } else if (entry.isFile()) {
            zip.file(childRel, fs.readFileSync(childAbs));
          }
        }
      };

      for (const d of allowedDirs) {
        addDirectorySafe(d);
      }

      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      addAudit(actorUser.id, 'admin', 'project.zip.exported', 'system', 'archive', { viaTicket: usedTicket }, areq.requestId);
      store.save();

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="arasteh-project.zip"');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch {
      return sendError(res, 500, 'EXPORT_FAILED', 'خطا در تولید فایل زیپ پروژه.', areq.requestId);
    }
  });

  router.use(loyaltySubRouter);

  return router;
}
