import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Briefcase, CheckCircle2, RefreshCw, ShieldCheck, Smartphone, User as UserIcon, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiFetch, setAuthToken } from '../lib/api';
import { toEnglishDigits, toPersianDigits } from '../shared/fa';
import type { Gender, User } from '../shared/types';
import { ArastehLogoMark } from './ArastehLogoMark';

export type AuthPortalMode = 'customer' | 'provider';

interface AuthModalProps {
  isOpen: boolean;
  initialPortal?: AuthPortalMode;
  onClose: () => void;
  onSuccess: (user: User, intendedPortal: AuthPortalMode) => void;
}

const CUSTOMER_SANDBOX_ACCOUNTS: { label: string; roleHint: string; mobile: string }[] = [
  { label: 'سارا احمدی', roleHint: 'مشتری بانوان · دسترسی کامل', mobile: '09121111111' },
  { label: 'امیرحسین رضایی', roleHint: 'مشتری آقایان · فیلتر مخاطب', mobile: '09122222222' },
];

const PROVIDER_SANDBOX_ACCOUNTS: { label: string; roleHint: string; mobile: string }[] = [
  { label: 'کلینیک آوا (دکتر کیانی)', roleHint: 'سرویس‌دهنده · کلینیک سطح ۳', mobile: '09123333333' },
  { label: 'یاسمن فرهادی (کلینیک آوا)', roleHint: 'متخصص لیزر · ثابت + پورسانت', mobile: '09125555551' },
  { label: 'فروشگاه روژا', roleHint: 'فروشنده محصولات مراقبتی', mobile: '09124444444' },
];

const ADMIN_SANDBOX_MOBILE = '09120000001';

const OTP_LENGTH = 6;
// Demo prefill exists only in development builds; production shows an empty field.
const DEV_CUSTOMER_MOBILE = import.meta.env.PROD ? '' : '09121111111';
const DEV_PROVIDER_MOBILE = import.meta.env.PROD ? '' : '09123333333';

function normalizeIranMobile(raw: string): string {
  const digits = toEnglishDigits(raw).replace(/\D/g, '');
  if (digits.startsWith('98') && digits.length === 12) return `0${digits.slice(2)}`;
  if (digits.startsWith('9') && digits.length === 10) return `0${digits}`;
  return digits.slice(0, 11);
}

export function AuthModal({ isOpen, initialPortal = 'customer', onClose, onSuccess }: AuthModalProps) {
  const [portal, setPortal] = useState<AuthPortalMode>(initialPortal);
  const [step, setStep] = useState<'mobile' | 'otp'>('mobile');
  const [mobile, setMobile] = useState(initialPortal === 'provider' ? DEV_PROVIDER_MOBILE : DEV_CUSTOMER_MOBILE);
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [sandboxHint, setSandboxHint] = useState<string | null>(null);
  const [twoFa, setTwoFa] = useState<{ challenge: string; mode: 'verify' | 'setup'; secret?: string } | null>(null);
  const [gender, setGender] = useState<Gender>('female');
  const [firstName, setFirstName] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const webOtpAbortRef = useRef<AbortController | null>(null);

  const normalizedMobile = normalizeIranMobile(mobile);
  const isMobileValid = /^09\d{9}$/.test(normalizedMobile);
  const otpCode = otpDigits.join('');
  const isProviderPortal = portal === 'provider';

  useEffect(() => {
    if (!isOpen) return;
    setPortal(initialPortal);
    setStep('mobile');
    setTwoFa(null);
    setMobile(initialPortal === 'provider' ? DEV_PROVIDER_MOBILE : DEV_CUSTOMER_MOBILE);
    setError(null);
  }, [isOpen, initialPortal]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (step === 'mobile') {
      setTimeout(() => mobileInputRef.current?.focus(), 60);
    } else {
      setTimeout(() => otpRefs.current[0]?.focus(), 80);
    }
  }, [isOpen, step]);

  useEffect(() => {
    if (!isOpen || step !== 'otp' || countdown <= 0) return;
    const id = window.setInterval(() => {
      setCountdown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, step, countdown]);

  const handleRequestOtp = async (targetRaw = mobile) => {
    const clean = normalizeIranMobile(targetRaw);
    if (!/^09\d{9}$/.test(clean)) {
      setError('لطفاً شماره موبایل معتبر ۱۱ رقمی (شروع با ۰۹) وارد کنید.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; expiresInSec?: number; sandboxCode?: string }>('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ mobile: clean }),
      });
      setTwoFa(null);
      setMobile(clean);
      setSandboxHint(res.sandboxCode || null);
      if (res.sandboxCode && res.sandboxCode.length === OTP_LENGTH) {
        setOtpDigits(res.sandboxCode.split(''));
      } else {
        setOtpDigits(Array(OTP_LENGTH).fill(''));
      }
      setCountdown(res.expiresInSec || 120);
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارسال کد تأیید');
    } finally {
      setLoading(false);
    }
  };

  const submitOtpCode = useCallback(
    async (finalCode: string) => {
      if (finalCode.length !== OTP_LENGTH || loading) return;
      setError(null);
      setLoading(true);
      try {
        const res = twoFa
          ? await apiFetch<{ token: string; user: User }>('/auth/2fa/verify', {
              method: 'POST',
              body: JSON.stringify({ challenge: twoFa.challenge, code: finalCode }),
            })
          : await apiFetch<{
              token?: string;
              user?: User;
              requires2fa?: boolean;
              requires2faSetup?: boolean;
              challenge?: string;
              secret?: string;
            }>('/auth/otp/verify', {
              method: 'POST',
              body: JSON.stringify({
                mobile: normalizedMobile,
                code: finalCode,
                gender,
                firstName: firstName.trim() || undefined,
              }),
            });
        if ('requires2fa' in res || 'requires2faSetup' in res) {
          if (res.challenge) {
            setTwoFa({ challenge: res.challenge, mode: res.requires2faSetup ? 'setup' : 'verify', secret: res.secret });
            setOtpDigits(Array(OTP_LENGTH).fill(''));
            setSandboxHint(null);
            setTimeout(() => otpRefs.current[0]?.focus(), 80);
          }
          return;
        }
        if (!res.token || !res.user) throw new Error('پاسخ نامعتبر از سرور');
        setTwoFa(null);
        setAuthToken(res.token);
        onSuccess(res.user, portal);
        onClose();
        setStep('mobile');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'کد تأیید نامعتبر است');
      } finally {
        setLoading(false);
      }
    },
    [firstName, gender, loading, normalizedMobile, onClose, onSuccess, portal, twoFa]
  );

  useEffect(() => {
    webOtpAbortRef.current?.abort();
    webOtpAbortRef.current = null;
    if (!isOpen || step !== 'otp' || twoFa || !('OTPCredential' in window)) return;

    const controller = new AbortController();
    webOtpAbortRef.current = controller;
    const credentials = navigator.credentials as unknown as {
      get?: (options: { otp: { transport: string[] }; signal: AbortSignal }) => Promise<{ code?: string } | null>;
    };
    void credentials.get?.({ otp: { transport: ['sms'] }, signal: controller.signal }).then((credential) => {
      if (!credential?.code || controller.signal.aborted) return;
      const code = toEnglishDigits(credential.code).replace(/\D/g, '').slice(0, OTP_LENGTH);
      if (code.length !== OTP_LENGTH) return;
      setOtpDigits(code.split(''));
      void submitOtpCode(code);
    }).catch(() => {
      // WebOTP is optional; manual paste/autofill remains available.
    });
    return () => controller.abort();
  }, [isOpen, step, submitOtpCode, twoFa]);

  const handleOtpInputChange = (index: number, rawValue: string) => {
    const cleanDigits = toEnglishDigits(rawValue).replace(/\D/g, '');
    if (!cleanDigits) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    if (cleanDigits.length > 1) {
      const pasted = cleanDigits.slice(0, OTP_LENGTH).split('');
      const next = Array(OTP_LENGTH).fill('');
      pasted.forEach((d, idx) => {
        next[idx] = d;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(OTP_LENGTH - 1, pasted.length - 1);
      otpRefs.current[focusIdx]?.focus();
      if (pasted.length === OTP_LENGTH) {
        submitOtpCode(next.join(''));
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = cleanDigits[0];
    setOtpDigits(next);

    if (index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    } else if (next.every((d) => d.length === 1)) {
      submitOtpCode(next.join(''));
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = toEnglishDigits(e.clipboardData.getData('text')).replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pasted) return;
    const next = Array(OTP_LENGTH).fill('');
    pasted.split('').forEach((ch, idx) => {
      next[idx] = ch;
    });
    setOtpDigits(next);
    otpRefs.current[Math.min(OTP_LENGTH - 1, pasted.length - 1)]?.focus();
    if (pasted.length === OTP_LENGTH) {
      submitOtpCode(next.join(''));
    }
  };

  if (!isOpen) return null;

  const timerMin = String(Math.floor(countdown / 60)).padStart(2, '0');
  const timerSec = String(countdown % 60).padStart(2, '0');

  const activeSandboxAccounts = isProviderPortal ? PROVIDER_SANDBOX_ACCOUNTS : CUSTOMER_SANDBOX_ACCOUNTS;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#181D23]/60 backdrop-blur-sm p-0 sm:p-4">
      <div
        className={`w-full max-w-[440px] overflow-hidden rounded-t-[28px] sm:rounded-[22px] border border-[var(--line)] bg-[var(--card)] shadow-2xl ${
          isProviderPortal ? 'pro-workspace' : ''
        }`}
      >
        {/* Minimal Role-Aware Header Bar */}
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            {step === 'otp' ? (
              <button
                type="button"
                onClick={() => {
                  setStep('mobile');
                  setError(null);
                }}
                aria-label="بازگشت به شماره موبایل"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--ink)] hover:bg-[var(--surface)] transition-colors"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <ArastehLogoMark size={36} title={isProviderPortal ? 'آراسته‌پرو' : 'آراسته'} />
            )}
            <div>
              <div className="text-sm font-extrabold text-[var(--ink)]">
                {isProviderPortal ? 'آراسته‌پرو' : 'آراسته'}
              </div>
              <div className="text-[11px] text-[var(--mut)]">
                {step === 'mobile'
                  ? isProviderPortal
                    ? 'ورود مدیر سالن، متخصص و فروشنده'
                    : 'ورود یا عضویت مشتری'
                  : 'تأیید شماره موبایل'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--mut)] hover:bg-[var(--surface)] hover:text-[var(--ink)] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 rounded-xl bg-[var(--status-err-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--status-err-ink)]">
              {error}
            </div>
          )}

          <AnimatePresence mode="wait" initial={false}>
            {step === 'mobile' ? (
              <motion.form
                key="mobile-step"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  handleRequestOtp(mobile);
                }}
                className="space-y-5"
              >
                {/* Role Entry Selector: Customer vs Provider */}
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[var(--surface)] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPortal('customer');
                      setMobile('09121111111');
                      setError(null);
                    }}
                    className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-all whitespace-nowrap ${
                      !isProviderPortal
                        ? 'bg-[var(--card)] text-[#1A8B47] dark:text-[#3BD279] shadow-sm'
                        : 'text-[var(--mut)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <UserIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>سرویس‌گیرنده</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPortal('provider');
                      setMobile('09123333333');
                      setError(null);
                    }}
                    className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-all whitespace-nowrap ${
                      isProviderPortal
                        ? 'bg-[var(--card)] text-[#0F766E] dark:text-[#5EEAD4] shadow-sm'
                        : 'text-[var(--mut)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Briefcase className="h-3.5 w-3.5 shrink-0" />
                    <span>سرویس‌دهنده</span>
                  </button>
                </div>

                <div className="space-y-1">
                  <h2 className="text-lg font-extrabold text-[var(--ink)]">
                    {isProviderPortal ? 'ورود به پنل کسب‌وکار' : 'شماره موبایل خود را وارد کنید'}
                  </h2>
                  <p className="text-xs leading-relaxed text-[var(--mut)]">
                    {isProviderPortal
                      ? 'مدیران سالن، متخصصان (برای مشاهده کارکرد و درآمد) و فروشندگان از این بخش مستقیماً وارد فضای آراسته‌پرو می‌شوند.'
                      : 'برای رزرو آنلاین مراکز زیبایی، پیگیری نوبت‌ها و استفاده از آراسته‌کلاب وارد شوید.'}
                  </p>
                </div>

                {/* Unified +98 Mobile Input */}
                <div className="space-y-1.5">
                  <div className="flex items-center overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg)] focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary)]/20 transition-all">
                    <span
                      dir="ltr"
                      className="flex h-12 shrink-0 items-center border-e border-[var(--line)] bg-[var(--surface)] px-3.5 text-xs font-bold text-[var(--mut)] tabular-nums"
                    >
                      +۹۸
                    </span>
                    <input
                      ref={mobileInputRef}
                      type="tel"
                      dir="ltr"
                      inputMode="numeric"
                      value={toPersianDigits(mobile)}
                      onChange={(e) => setMobile(toEnglishDigits(e.target.value))}
                      placeholder={isProviderPortal ? '۰۹۱۲۳۳۳۳۳۳۳' : '۰۹۱۲۱۲۳۴۵۶۷'}
                      className="h-12 w-full bg-transparent px-3.5 text-sm font-bold tracking-wider text-[var(--ink)] tabular-nums focus:outline-none"
                    />
                    {isMobileValid && (
                      <CheckCircle2 className="me-3 h-4 w-4 shrink-0 text-[var(--primary)]" />
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--mut)]">
                    <span>مثال: {isProviderPortal ? '۰۹۱۲۳۳۳۳۳۳۳' : '۰۹۱۲۱۱۱۱۱۱۱'}</span>
                    {!isMobileValid && mobile.length > 0 && (
                      <span className="text-[#D64545]">۱۱ رقم با شروع ۰۹</span>
                    )}
                  </div>
                </div>

                {/* Minimal Gender Choice (Customer Registration Only) */}
                {!isProviderPortal && (
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium text-[var(--mut)]">
                      تنظیم حساب برای کاربران جدید:
                    </span>
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--surface)] p-1">
                      <button
                        type="button"
                        onClick={() => setGender('female')}
                        className={`rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          gender === 'female'
                            ? 'bg-[var(--card)] text-[#00A859] shadow-sm'
                            : 'text-[var(--mut)]'
                        }`}
                      >
                        بانوان
                      </button>
                      <button
                        type="button"
                        onClick={() => setGender('male')}
                        className={`rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          gender === 'male'
                            ? 'bg-[var(--card)] text-[#2F5BDC] shadow-sm'
                            : 'text-[var(--mut)]'
                        }`}
                      >
                        آقایان
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || !isMobileValid}
                  className="h-14 w-full rounded-xl bg-[var(--primary)] text-sm font-extrabold text-white shadow-sm hover:bg-[var(--acc-deep)] active:scale-[0.99] disabled:bg-[var(--line)] disabled:text-[var(--mut)] disabled:shadow-none transition-all"
                >
                  {loading ? 'در حال ارسال کد...' : isProviderPortal ? 'ادامه و ورود به آراسته‌پرو' : 'ادامه'}
                </button>

                {/* Role-Filtered Quick Testing List */}
                <div className="border-t border-[var(--line)] pt-4 space-y-2">
                  <p className="text-[11px] font-medium text-[var(--mut)]">
                    {isProviderPortal
                      ? 'ورود سریع مدیر سالن، متخصص یا فروشنده (آزمایشی):'
                      : 'ورود سریع با حساب مشتری (آزمایشی):'}
                  </p>
                  <div className="space-y-1.5">
                    {activeSandboxAccounts.map((acc) => (
                      <button
                        key={acc.mobile}
                        type="button"
                        onClick={() => handleRequestOtp(acc.mobile)}
                        className="flex w-full items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)]/60 px-3 py-2.5 text-start hover:border-[var(--primary)] hover:bg-[var(--status-ok-bg)]/40 transition-colors"
                      >
                        <div>
                          <div className="text-xs font-bold text-[var(--ink)]">{acc.label}</div>
                          <div className="text-[11px] text-[var(--mut)]">{acc.roleHint}</div>
                        </div>
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            isProviderPortal ? 'text-[var(--pro-ink)]' : 'text-[var(--primary)]'
                          }`}
                          dir="ltr"
                        >
                          {toPersianDigits(acc.mobile)}
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => handleRequestOtp(ADMIN_SANDBOX_MOBILE)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--mut)] hover:text-[var(--ink)] transition-colors"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>ورود سریع مدیر پلتفرم</span>
                    </button>
                  </div>
                </div>
              </motion.form>
            ) : (
              <motion.form
                key="otp-step"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  submitOtpCode(otpCode);
                }}
                className="space-y-5"
              >
                <div className="space-y-1.5">
                  <h2 className="text-lg font-extrabold text-[var(--ink)]">
                    {twoFa ? 'کد برنامه احراز دومرحله‌ای را وارد کنید' : 'کد تأیید را وارد کنید'}
                  </h2>
                  {twoFa?.mode === 'setup' && twoFa.secret && (
                    <p className="text-xs text-[var(--mut)]" dir="ltr">
                      Authenticator key: <strong className="select-all tabular-nums">{twoFa.secret}</strong>
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--mut)]">
                    <span>
                      کد ۶ رقمی به <strong className="text-[var(--ink)] tabular-nums" dir="ltr">{toPersianDigits(normalizedMobile)}</strong> ارسال شد.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setStep('mobile');
                        setError(null);
                      }}
                      className={`font-bold hover:underline ${
                        isProviderPortal ? 'text-[var(--pro-ink)]' : 'text-[var(--primary)]'
                      }`}
                    >
                      ویرایش شماره
                    </button>
                  </div>
                </div>

                {sandboxHint && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--primary)]/30 bg-[var(--status-ok-bg)] px-3.5 py-2.5 text-xs text-[var(--status-ok-ink)]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>کد آزمایشی: <strong className="tabular-nums">{toPersianDigits(sandboxHint)}</strong></span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpDigits(sandboxHint.slice(0, OTP_LENGTH).split(''));
                        submitOtpCode(sandboxHint.slice(0, OTP_LENGTH));
                      }}
                      className="font-bold underline"
                    >
                      تأیید سریع
                    </button>
                  </div>
                )}

                {/* Segmented 6-Box OTP Input */}
                <div dir="ltr" className="grid grid-cols-6 gap-2">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      dir="ltr"
                      autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                      maxLength={OTP_LENGTH}
                      value={toPersianDigits(digit)}
                      onChange={(e) => handleOtpInputChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      onPaste={handleOtpPaste}
                      aria-label={`رقم ${toPersianDigits(idx + 1)} کد تأیید`}
                      className={`h-12 w-full rounded-xl border text-center text-lg font-extrabold tabular-nums transition-all focus:outline-none ${
                        digit
                          ? 'border-[var(--primary)] bg-[var(--status-ok-bg)]/45 text-[var(--ink)]'
                          : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                      } focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/25`}
                    />
                  ))}
                </div>

                {/* Resend Countdown Timer */}
                <div className="flex items-center justify-between text-xs">
                  {countdown > 0 ? (
                    <span className="text-[var(--mut)] tabular-nums">
                      ارسال مجدد کد تا {toPersianDigits(timerMin)}:{toPersianDigits(timerSec)} دیگر
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleRequestOtp(normalizedMobile)}
                      className="inline-flex items-center gap-1.5 font-bold text-[#00A859] hover:underline"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>ارسال مجدد کد تأیید</span>
                    </button>
                  )}
                  <span className="text-[11px] text-[var(--mut)]">کیبورد فارسی یا انگلیسی</span>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[var(--mut)] mb-1">
                    نام و نام خانوادگی (اختیاری برای حساب جدید)
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="مثلاً مهسا"
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] focus:border-[#00D170] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || otpCode.length !== OTP_LENGTH}
                  className="h-14 w-full rounded-xl bg-[var(--primary)] text-sm font-extrabold text-white shadow-sm hover:bg-[var(--acc-deep)] active:scale-[0.99] disabled:bg-[var(--line)] disabled:text-[var(--mut)] disabled:shadow-none transition-all"
                >
                  {loading
                    ? 'در حال بررسی...'
                    : isProviderPortal
                    ? 'تأیید و ورود به آراسته‌پرو'
                    : 'تأیید و ورود به آراسته'}
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
