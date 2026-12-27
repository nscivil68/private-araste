import { useId, useState, type MouseEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import beautyIconUrl from '../assets/icons/beauty.png';
import bookingIconUrl from '../assets/icons/booking.png';
import clubIconUrl from '../assets/icons/club.png';
import mobileIconUrl from '../assets/icons/mobile.png';
import ordersIconUrl from '../assets/icons/orders.png';
import shopIconUrl from '../assets/icons/shop.png';
import { triggerTapHaptic } from '../lib/feedback';

export const ICON_3D_URLS = {
  booking: bookingIconUrl,
  beauty: beautyIconUrl,
  club: clubIconUrl,
  shop: shopIconUrl,
  mobile: mobileIconUrl,
  orders: ordersIconUrl,
} as const;

export type SpriteIconKey = keyof typeof ICON_3D_URLS;

/* ==================== TACTILE 3D SPRITE WITH SPRING & PARALLAX ==================== */

export function Tactile3DSprite({
  name,
  alt = '',
  className = 'h-14 w-14',
  shadowClass = 'w-9 h-2',
  interactive = true,
}: {
  name: SpriteIconKey;
  alt?: string;
  className?: string;
  shadowClass?: string;
  interactive?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const src = ICON_3D_URLS[name];

  if (failed) {
    return (
      <span className={`inline-flex items-center justify-center rounded-2xl bg-[var(--status-ok-bg)] text-[var(--primary)] ${className}`}>
        <Sparkles className="h-6 w-6" />
      </span>
    );
  }

  return (
    <span className={`relative inline-flex items-center justify-center select-none ${className}`}>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -bottom-1 rounded-full bg-black/15 dark:bg-black/50 blur-[4px] transition-transform duration-200 ease-out ${
          interactive ? 'group-hover:scale-x-75 group-hover:opacity-45 group-active:scale-x-105 group-active:opacity-75' : ''
        } ${shadowClass}`}
      />
      <img
        src={src}
        alt={alt}
        draggable={false}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`relative z-10 h-full w-full object-contain drop-shadow-[0_4px_8px_rgba(15,23,42,0.10)] dark:drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
          interactive ? 'group-hover:-translate-y-1.5 group-hover:scale-110 group-hover:-rotate-3 group-active:translate-y-0 group-active:scale-95 group-active:rotate-0' : ''
        }`}
      />
    </span>
  );
}

/* ==================== INTERACTIVE 3D TILT TILE BUTTON ==================== */

export function Interactive3DTile({
  children,
  onClick,
  ariaLabel,
  className = '',
}: {
  children: React.ReactNode;
  onClick: () => void;
  ariaLabel?: string;
  className?: string;
}) {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-8, 8]), { stiffness: 360, damping: 24 });
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [8, -8]), { stiffness: 360, damping: 24 });

  const handleMove = (e: MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    mx.set((e.clientX - rect.left) / rect.width - 0.5);
    my.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleLeave = () => {
    mx.set(0);
    my.set(0);
  };

  return (
    <motion.button
      type="button"
      aria-label={ariaLabel}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      onClick={() => {
        triggerTapHaptic(8);
        onClick();
      }}
      whileTap={{ scale: 0.93 }}
      transition={{ type: 'spring', stiffness: 460, damping: 24 }}
      style={{ rotateX, rotateY, transformPerspective: 560 }}
      className={`group will-change-transform ${className}`}
    >
      {children}
    </motion.button>
  );
}

/* ==================== PASTEL GRADIENT CATEGORY DISCS ==================== */

const PASTEL_DISC_CLASSES = [
  'bg-gradient-to-b from-[#FFF5F9] to-[#FAD8E8] dark:from-[#3D2231] dark:to-[#291620] ring-1 ring-inset ring-[#E8457F]/10 dark:ring-white/10',
  'bg-gradient-to-b from-[#F8F3FF] to-[#E6D7FB] dark:from-[#31234A] dark:to-[#211734] ring-1 ring-inset ring-[#7C3AED]/10 dark:ring-white/10',
  'bg-gradient-to-b from-[#F2F7FF] to-[#D6E6FD] dark:from-[#1E2F4C] dark:to-[#142034] ring-1 ring-inset ring-[#1967D2]/10 dark:ring-white/10',
  'bg-gradient-to-b from-[#FFF5F7] to-[#FDD5DF] dark:from-[#401F2B] dark:to-[#2A131C] ring-1 ring-inset ring-[#D6246E]/10 dark:ring-white/10',
  'bg-gradient-to-b from-[#EFFCF4] to-[#CEEFDB] dark:from-[#193A28] dark:to-[#10271A] ring-1 ring-inset ring-[#1F9D6B]/10 dark:ring-white/10',
  'bg-gradient-to-b from-[#EFF6FF] to-[#CFE2FE] dark:from-[#1C2E4E] dark:to-[#121F36] ring-1 ring-inset ring-[#3B6FF0]/10 dark:ring-white/10',
  'bg-gradient-to-b from-[#FFF8EC] to-[#FDE4BC] dark:from-[#3F2E16] dark:to-[#2A1E0D] ring-1 ring-inset ring-[#E8A317]/12 dark:ring-white/10',
  'bg-gradient-to-b from-[#EEFCF7] to-[#C8F1E1] dark:from-[#163A30] dark:to-[#0E2720] ring-1 ring-inset ring-[#10B981]/10 dark:ring-white/10',
];

export function getCategoryPastelDiscClass(index: number): string {
  return PASTEL_DISC_CLASSES[index % PASTEL_DISC_CLASSES.length];
}

/* ==================== 8 SCULPTED 3D MINIATURE CATEGORY ICONS ==================== */

export function CategoryIcon3D({
  icon,
  slug,
  className = 'h-11 w-11',
}: {
  icon?: string;
  slug?: string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const key = (slug || icon || '').toLowerCase();

  // 1. Skincare & Facial — 3D Rose-Quartz Facial Roller + Dewy Serum Drop
  if (key.includes('skin') || key === 'sparkles') {
    return (
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`overflow-visible ${className}`}>
        <defs>
          <radialGradient id={`${uid}-jar`} cx="35%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#FFE0EC" />
            <stop offset="55%" stopColor="#F979A8" />
            <stop offset="100%" stopColor="#C92466" />
          </radialGradient>
          <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="50%" stopColor="#D99B26" />
            <stop offset="100%" stopColor="#925E0A" />
          </linearGradient>
          <radialGradient id={`${uid}-drop`} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="45%" stopColor="#FF9EBC" />
            <stop offset="100%" stopColor="#E11D62" />
          </radialGradient>
        </defs>
        <ellipse cx="32" cy="55" rx="18" ry="4" fill="#9D174D" opacity="0.16" className="origin-center transition-transform duration-300 group-hover:scale-x-75 group-hover:opacity-10" />
        {/* Handle */}
        <g className="origin-[32px_40px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-1 group-hover:-rotate-6">
          <rect x="27" y="30" width="10" height="22" rx="5" fill={`url(#${uid}-jar)`} />
          <rect x="29.2" y="33" width="2.4" height="14" rx="1.2" fill="#FFFFFF" opacity="0.55" />
          {/* Gold Y-fork */}
          <path d="M32 31V24M19 20V23C19 25.5 21 27 23.5 27H40.5C43 27 45 25.5 45 23V20" stroke={`url(#${uid}-gold)`} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          {/* Roller Stone */}
          <rect x="16" y="13" width="32" height="14" rx="7" fill={`url(#${uid}-jar)`} />
          <rect x="20" y="16" width="20" height="3.2" rx="1.6" fill="#FFFFFF" opacity="0.65" />
        </g>
        {/* Gleaming Dew Drop (pops on hover) */}
        <path
          d="M50 8C50 8 55 13.4 55 16.6C55 19.4 52.8 21.5 50 21.5C47.2 21.5 45 19.4 45 16.6C45 13.4 50 8 50 8Z"
          fill={`url(#${uid}-drop)`}
          className="origin-[50px_16px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-1.5 group-hover:scale-125"
        />
      </svg>
    );
  }

  // 2. Hair & Styling — 3D Orchid-Purple & Silver Salon Hairdryer
  if (key.includes('hair') || key === 'scissors') {
    return (
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`overflow-visible ${className}`}>
        <defs>
          <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor="#DDD6FE" />
            <stop offset="38%" stopColor="#9333EA" />
            <stop offset="100%" stopColor="#581C87" />
          </linearGradient>
          <linearGradient id={`${uid}-metal`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="50%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#64748B" />
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="55" rx="18" ry="4" fill="#4C1D95" opacity="0.16" className="origin-center transition-transform duration-300 group-hover:scale-x-75" />
        <g className="origin-[34px_34px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-1 group-hover:rotate-6">
          {/* Handle */}
          <path d="M35 31L41 51C41.7 53 39.9 55 37.8 55H34C32.3 55 30.8 53.8 30.4 52.1L26 33" fill={`url(#${uid}-body)`} />
          <circle cx="33.5" cy="40" r="2" fill="#FDE68A" />
          {/* Barrel */}
          <path d="M16 17C16 14.8 17.8 13 20 13L38 11C45.2 11 51 16.8 51 24C51 31.2 45.2 37 38 37L20 33C17.8 33 16 31.2 16 29V17Z" fill={`url(#${uid}-body)`} />
          {/* Nozzle */}
          <rect x="11" y="15.5" width="7" height="15" rx="2.5" fill={`url(#${uid}-metal)`} />
          {/* Glossy highlight */}
          <path d="M23 17C28 16.2 35 16 40 16.6" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" opacity="0.65" />
          {/* Rear vent cap */}
          <circle cx="43.5" cy="24" r="5" fill={`url(#${uid}-metal)`} />
          <circle cx="43.5" cy="24" r="2.2" fill="#4C1D95" />
        </g>
        {/* Air sparkles drifting left on hover */}
        <g className="transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-x-2 group-hover:scale-110">
          <path d="M8 18H4" stroke="#A855F7" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M7 24H2.5" stroke="#C084FC" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M8 30H4.5" stroke="#A855F7" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      </svg>
    );
  }

  // 3. Barber & Men's Grooming — 3D Cobalt & Chrome Scissors + Comb (snips on hover!)
  if (key.includes('barber') || key === 'usercheck') {
    return (
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`overflow-visible ${className}`}>
        <defs>
          <linearGradient id={`${uid}-blade`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <linearGradient id={`${uid}-blue`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#93C5FD" />
            <stop offset="45%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="55" rx="18" ry="4" fill="#1E3A8A" opacity="0.16" className="origin-center transition-transform duration-300 group-hover:scale-x-75" />
        {/* Blade 1 */}
        <g className="origin-[31px_31px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-rotate-12">
          <path d="M47 13L29 33L24 29L43 11C44.8 9.8 47.6 11.1 47 13Z" fill={`url(#${uid}-blade)`} />
          <circle cx="20" cy="43" r="8.5" stroke={`url(#${uid}-blue)`} strokeWidth="5" fill="#EFF6FF" />
        </g>
        {/* Blade 2 */}
        <g className="origin-[31px_31px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:rotate-12">
          <path d="M17 13L35 33L40 29L21 11C19.2 9.8 16.4 11.1 17 13Z" fill={`url(#${uid}-blade)`} />
          <circle cx="44" cy="43" r="8.5" stroke={`url(#${uid}-blue)`} strokeWidth="5" fill="#EFF6FF" />
        </g>
        {/* Pivot screw */}
        <circle cx="32" cy="30" r="3.4" fill={`url(#${uid}-blue)`} stroke="#FFFFFF" strokeWidth="1.2" />
      </svg>
    );
  }

  // 4. Nails & Manicure — 3D Glossy Ruby-Magenta Nail Polish Bottle (cap lifts on hover!)
  if (key.includes('nail') || key === 'gem') {
    return (
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`overflow-visible ${className}`}>
        <defs>
          <radialGradient id={`${uid}-polish`} cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#FF9EC2" />
            <stop offset="48%" stopColor="#E11D62" />
            <stop offset="100%" stopColor="#881337" />
          </radialGradient>
          <linearGradient id={`${uid}-cap`} x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0%" stopColor="#4C1D4B" />
            <stop offset="50%" stopColor="#1F122B" />
            <stop offset="100%" stopColor="#0F0916" />
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="56" rx="16" ry="3.8" fill="#881337" opacity="0.18" className="origin-center transition-transform duration-300 group-hover:scale-x-75" />
        <g className="origin-[32px_40px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-1">
          {/* Bottle glass shell */}
          <rect x="16" y="29" width="32" height="24" rx="9" fill="#FFFFFF" opacity="0.92" />
          {/* Inner glossy polish */}
          <rect x="19" y="31.5" width="26" height="19" rx="7" fill={`url(#${uid}-polish)`} />
          {/* Specular reflection */}
          <rect x="22.5" y="34" width="4.5" height="12" rx="2.2" fill="#FFFFFF" opacity="0.58" />
          {/* Tall sleek cap (lifts on hover) */}
          <g className="origin-[32px_20px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-2.5 group-hover:rotate-6">
            <path d="M26 10C26 8.3 27.3 7 29 7H35C36.7 7 38 8.3 38 10L39.5 29H24.5L26 10Z" fill={`url(#${uid}-cap)`} />
            <rect x="28" y="10" width="2.2" height="15" rx="1.1" fill="#FFFFFF" opacity="0.35" />
          </g>
        </g>
        <path d="M51 20L52.8 23.6L56.5 25.4L52.8 27.2L51 30.8L49.2 27.2L45.5 25.4L49.2 23.6L51 20Z" fill="#FB7185" className="origin-[51px_25px] transition-transform duration-300 group-hover:scale-125 group-hover:rotate-45" />
      </svg>
    );
  }

  // 5. Laser & Medical Aesthetics — 3D Emerald & Pearl Laser Wand + Starburst
  if (key.includes('laser') || key === 'shieldcheck') {
    return (
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`overflow-visible ${className}`}>
        <defs>
          <linearGradient id={`${uid}-emerald`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6EE7B7" />
            <stop offset="50%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#047857" />
          </linearGradient>
          <linearGradient id={`${uid}-pearl`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="65%" stopColor="#E2E8F0" />
            <stop offset="100%" stopColor="#94A3B8" />
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="55" rx="17" ry="4" fill="#065F46" opacity="0.16" className="origin-center transition-transform duration-300 group-hover:scale-x-75" />
        {/* Wand */}
        <g className="origin-[34px_34px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-1 group-hover:-rotate-6">
          <rect x="27" y="18" width="14" height="33" rx="7" transform="rotate(-38 34 34)" fill={`url(#${uid}-pearl)`} />
          <rect x="24" y="13" width="16" height="13" rx="5" transform="rotate(-38 32 19)" fill={`url(#${uid}-emerald)`} />
          <circle cx="38" cy="39" r="3" fill="#10B981" />
        </g>
        {/* Glowing optical pulse */}
        <g className="origin-[17px_16px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-125 group-hover:-translate-y-1">
          <circle cx="17" cy="16" r="6" fill="#34D399" opacity="0.28" />
          <path d="M17 7L19.4 13.6L26 16L19.4 18.4L17 25L14.6 18.4L8 16L14.6 13.6L17 7Z" fill="#059669" />
          <circle cx="17" cy="16" r="2.2" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  // 6. Injectables & Rejuvenation — 3D Crystal Blue Rejuvenation Vial + Medical Shield
  if (key.includes('inject') || key === 'stethoscope') {
    return (
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`overflow-visible ${className}`}>
        <defs>
          <radialGradient id={`${uid}-vial`} cx="32%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#DBEAFE" />
            <stop offset="50%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </radialGradient>
          <linearGradient id={`${uid}-shield`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6EE7B7" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="56" rx="17" ry="3.8" fill="#1E3A8A" opacity="0.16" className="origin-center transition-transform duration-300 group-hover:scale-x-75" />
        <g className="origin-[28px_34px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-1 group-hover:-rotate-3">
          {/* Silver cap */}
          <rect x="20" y="9" width="16" height="8" rx="3" fill="#CBD5E1" />
          <rect x="22" y="10.5" width="5" height="5" rx="1.5" fill="#FFFFFF" opacity="0.7" />
          {/* Neck */}
          <rect x="23" y="16" width="10" height="5" rx="2" fill="#93C5FD" />
          {/* Glass vial */}
          <rect x="15" y="20" width="26" height="33" rx="9" fill={`url(#${uid}-vial)`} />
          <rect x="19" y="25" width="4.5" height="21" rx="2.2" fill="#FFFFFF" opacity="0.55" />
          <rect x="26" y="31" width="10" height="10" rx="3" fill="#FFFFFF" opacity="0.88" />
        </g>
        {/* Emerald medical shield badge (pops on hover) */}
        <g className="origin-[45px_42px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-1.5 group-hover:scale-115">
          <path d="M45 30L55 34V42C55 48 50.6 52.8 45 54.5C39.4 52.8 35 48 35 42V34L45 30Z" fill={`url(#${uid}-shield)`} stroke="#FFFFFF" strokeWidth="2.2" />
          <path d="M45 37.5V46.5M40.5 42H49.5" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
        </g>
      </svg>
    );
  }

  // 7. Physio & Massage — 3D Stacked Warm Spa Stones + Fresh Lotus Leaf
  if (key.includes('physio') || key.includes('massage') || key === 'hearthandshake') {
    return (
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`overflow-visible ${className}`}>
        <defs>
          <radialGradient id={`${uid}-s1`} cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="55%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#78350F" />
          </radialGradient>
          <radialGradient id={`${uid}-s2`} cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#FED7AA" />
            <stop offset="55%" stopColor="#EA580C" />
            <stop offset="100%" stopColor="#9A3412" />
          </radialGradient>
          <linearGradient id={`${uid}-leaf`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6EE7B7" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="55" rx="20" ry="4" fill="#78350F" opacity="0.18" className="origin-center transition-transform duration-300 group-hover:scale-x-75" />
        {/* Bottom stone */}
        <ellipse cx="32" cy="46" rx="20" ry="8.5" fill={`url(#${uid}-s1)`} />
        <ellipse cx="26" cy="43" rx="9" ry="2.2" fill="#FFFFFF" opacity="0.4" />
        {/* Middle stone */}
        <ellipse cx="32" cy="34.5" rx="14.5" ry="6.8" fill={`url(#${uid}-s2)`} className="transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-1" />
        <ellipse cx="28" cy="32.2" rx="6.2" ry="1.8" fill="#FFFFFF" opacity="0.45" className="transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-1" />
        {/* Top stone + fresh leaf */}
        <g className="origin-[32px_23px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-2.5 group-hover:rotate-3">
          <ellipse cx="32" cy="24.5" rx="9.5" ry="5" fill={`url(#${uid}-s1)`} />
          <path d="M32 20C32 13 38.5 9.5 45 10.5C44.5 17 39.5 21 32 20Z" fill={`url(#${uid}-leaf)`} />
          <path d="M32 20C32 14.5 27 11.5 22 12.5C22.5 17.5 26.5 20.8 32 20Z" fill="#34D399" />
        </g>
      </svg>
    );
  }

  // 8. Fitness & Nutrition — 3D Emerald Hex Dumbbell + Fresh Leaf (default fallback)
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`overflow-visible ${className}`}>
      <defs>
        <linearGradient id={`${uid}-wt`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="50%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
        <linearGradient id={`${uid}-bar`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="100%" stopColor="#64748B" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="54" rx="19" ry="4" fill="#065F46" opacity="0.16" className="origin-center transition-transform duration-300 group-hover:scale-x-75" />
      <g className="origin-[32px_33px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-2 group-hover:-rotate-12">
        <rect x="20" y="29" width="24" height="8" rx="4" transform="rotate(-24 32 33)" fill={`url(#${uid}-bar)`} />
        <rect x="11" y="24" width="12" height="24" rx="5.5" transform="rotate(-24 17 36)" fill={`url(#${uid}-wt)`} />
        <rect x="17" y="25" width="7" height="20" rx="3.5" transform="rotate(-24 20.5 35)" fill="#059669" />
        <rect x="41" y="18" width="12" height="24" rx="5.5" transform="rotate(-24 47 30)" fill={`url(#${uid}-wt)`} />
        <rect x="40" y="21" width="7" height="20" rx="3.5" transform="rotate(-24 43.5 31)" fill="#059669" />
        <rect x="12.5" y="29" width="3" height="11" rx="1.5" transform="rotate(-24 14 34.5)" fill="#FFFFFF" opacity="0.55" />
        <rect x="42.5" y="23" width="3" height="11" rx="1.5" transform="rotate(-24 44 28.5)" fill="#FFFFFF" opacity="0.55" />
      </g>
    </svg>
  );
}

/* ==================== SIGNATURE 3D MICRO-BADGES ==================== */

export function ClubDiamond3D({ className = 'h-4 w-4' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={`${uid}-d`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="50%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>
      <path d="M12 2L20.5 9.2L12 22L3.5 9.2L12 2Z" fill={`url(#${uid}-d)`} />
      <path d="M12 2L16.2 9.2H7.8L12 2Z" fill="#A7F3D0" opacity="0.85" />
      <path d="M7.8 9.2H16.2L12 22L7.8 9.2Z" fill="#059669" opacity="0.45" />
      <path d="M3.5 9.2H7.8L12 22L3.5 9.2Z" fill="#047857" opacity="0.28" />
    </svg>
  );
}

export function ProNavTagIcon({ active = false }: { active?: boolean }) {
  return (
    <svg viewBox="0 0 36 22" fill="none" aria-hidden="true" className="h-[21px] w-[34px]">
      <path
        d="M5 2.5H25.2C26.4 2.5 27.5 3.1 28.2 4L32.8 10C33.3 10.6 33.3 11.4 32.8 12L28.2 18C27.5 18.9 26.4 19.5 25.2 19.5H5C3.1 19.5 1.5 17.9 1.5 16V6C1.5 4.1 3.1 2.5 5 2.5Z"
        stroke="currentColor"
        strokeWidth={active ? '2.2' : '1.8'}
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.12 : 0}
      />
      <text
        x="15.5"
        y="14.5"
        textAnchor="middle"
        fill="currentColor"
        fontSize="10"
        fontWeight="900"
        fontFamily="system-ui, sans-serif"
      >
        Pro
      </text>
    </svg>
  );
}

export function ProBadge3D({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <span
      dir="ltr"
      className={`inline-flex items-center justify-center rounded-xl bg-gradient-to-br from-[#2DD4BF] via-[#00A399] to-[#0B6B65] text-white font-black text-xs tracking-tight shadow-[inset_0_1px_1px_rgba(255,255,255,0.55),0_4px_10px_rgba(0,163,153,0.32)] transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3 ${className}`}
    >
      Pro
    </span>
  );
}

export function StopwatchBadge3D({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center rounded-full bg-gradient-to-br from-[#FF5C5C] to-[#D61F26] text-white shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.55),0_3px_8px_rgba(214,31,38,0.35)] ${className}`}
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
        <path d="M9.5 3H14.5M12 3V6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="12" cy="14" r="6.8" stroke="currentColor" strokeWidth="2.1" />
        <path d="M12 10.5V14L14.5 15.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

/* ==================== PLAYFUL SCULPTED 3D FOOTER ARTWORK ==================== */

export function FooterCelebration3D() {
  const uid = useId().replace(/:/g, '');
  return (
    <motion.div
      aria-hidden="true"
      whileHover={{ scale: 1.03 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className="mx-auto mt-1 w-full max-w-[300px] select-none"
    >
      <svg viewBox="0 0 320 96" fill="none" className="w-full h-auto overflow-visible">
        <defs>
          <radialGradient id={`${uid}-gold`} cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </radialGradient>
          <linearGradient id={`${uid}-mint`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6EE7B7" />
            <stop offset="100%" stopColor="#15803D" />
          </linearGradient>
          <linearGradient id={`${uid}-rose`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FDA4AF" />
            <stop offset="100%" stopColor="#E11D62" />
          </linearGradient>
          <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#93C5FD" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
          <linearGradient id={`${uid}-violet`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#DDD6FE" />
            <stop offset="100%" stopColor="#6D28D9" />
          </linearGradient>
          <linearGradient id={`${uid}-coral`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FDBA74" />
            <stop offset="100%" stopColor="#EA580C" />
          </linearGradient>
        </defs>

        {/* Soft bottom baseline glow */}
        <ellipse cx="160" cy="92" rx="132" ry="6" fill="currentColor" opacity="0.06" />

        {/* Pillar 1 — Sky blue with golden star */}
        <motion.g animate={{ y: [0, -4, 0] }} transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}>
          <rect x="44" y="48" width="22" height="44" rx="11" fill={`url(#${uid}-sky)`} />
          <path d="M55 21L58.4 28.4L66.5 29.4L60.5 35L62.1 43L55 39L47.9 43L49.5 35L43.5 29.4L51.6 28.4L55 21Z" fill={`url(#${uid}-gold)`} />
        </motion.g>

        {/* Pillar 2 — Coral with mini emerald diamond */}
        <motion.g animate={{ y: [0, -6, 0] }} transition={{ duration: 3.1, delay: 0.35, repeat: Infinity, ease: 'easeInOut' }}>
          <rect x="92" y="38" width="24" height="54" rx="12" fill={`url(#${uid}-coral)`} />
          <path d="M104 12L115 22L104 35L93 22L104 12Z" fill={`url(#${uid}-mint)`} />
          <path d="M104 12L109.5 22H98.5L104 12Z" fill="#A7F3D0" opacity="0.85" />
        </motion.g>

        {/* Center Pillar 3 — Signature Emerald with grand golden star */}
        <motion.g animate={{ y: [0, -7, 0] }} transition={{ duration: 2.9, delay: 0.15, repeat: Infinity, ease: 'easeInOut' }}>
          <rect x="145" y="42" width="30" height="50" rx="15" fill={`url(#${uid}-mint)`} />
          <rect x="152" y="49" width="5" height="22" rx="2.5" fill="#FFFFFF" opacity="0.38" />
          <path d="M160 4L165.1 14.9L177 16.4L168.3 24.7L170.5 36.5L160 30.8L149.5 36.5L151.7 24.7L143 16.4L154.9 14.9L160 4Z" fill={`url(#${uid}-gold)`} />
        </motion.g>

        {/* Pillar 4 — Rose-pink with warm golden star */}
        <motion.g animate={{ y: [0, -5, 0] }} transition={{ duration: 3.3, delay: 0.5, repeat: Infinity, ease: 'easeInOut' }}>
          <rect x="204" y="40" width="24" height="52" rx="12" fill={`url(#${uid}-rose)`} />
          <path d="M216 14L219.4 21.4L227.5 22.4L221.5 28L223.1 36L216 32L208.9 36L210.5 28L204.5 22.4L212.6 21.4L216 14Z" fill={`url(#${uid}-gold)`} />
        </motion.g>

        {/* Pillar 5 — Violet with glowing sparkle */}
        <motion.g animate={{ y: [0, -4, 0] }} transition={{ duration: 3.6, delay: 0.25, repeat: Infinity, ease: 'easeInOut' }}>
          <rect x="254" y="50" width="22" height="42" rx="11" fill={`url(#${uid}-violet)`} />
          <path d="M265 24L268 31.5L275.5 34.5L268 37.5L265 45L262 37.5L254.5 34.5L262 31.5L265 24Z" fill={`url(#${uid}-gold)`} />
        </motion.g>

        {/* Floating tiny sparkle accents */}
        <circle cx="79" cy="24" r="3" fill="#FBBF24" />
        <circle cx="131" cy="18" r="2.6" fill="#34D399" />
        <circle cx="189" cy="16" r="2.8" fill="#FB7185" />
        <circle cx="241" cy="28" r="2.6" fill="#A78BFA" />
      </svg>
    </motion.div>
  );
}
