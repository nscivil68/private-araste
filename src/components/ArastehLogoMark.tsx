interface ArastehLogoMarkProps {
  size?: number;
  variant?: 'badge' | 'mark';
  accentColor?: string;
  radiusPx?: number;
  className?: string;
  title?: string;
}

export function ArastehLogoMark({
  size = 34,
  variant = 'badge',
  accentColor,
  radiusPx,
  className = '',
  title = 'آراسته',
}: ArastehLogoMarkProps) {
  const isBadge = variant === 'badge';
  const fillColor = accentColor || 'var(--primary, #22A958)';
  const strokeColor = isBadge ? '#FFFFFF' : fillColor;
  const dotColor = isBadge ? '#FFFFFF' : fillColor;
  const scale = isBadge ? 0.84 : 0.94;
  const useRoundedRect = isBadge && typeof radiusPx === 'number' && radiusPx < 24;
  const rectRx = useRoundedRect ? Math.min(58, Math.max(0, (radiusPx / size) * 116)) : 58;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      width={size}
      height={size}
      role="img"
      aria-label={title}
      className={`shrink-0 ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      {isBadge &&
        (useRoundedRect ? (
          <rect x="2" y="2" width="116" height="116" rx={rectRx} fill={fillColor} />
        ) : (
          <circle cx="60" cy="60" r="58" fill={fillColor} />
        ))}
      <g
        transform={`translate(60 60) scale(${scale}) translate(-60 -60)`}
        fill="none"
        stroke={strokeColor}
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M 61 104.2 L 61 15.8 C 33 28 28 41 34 64 C 43 86 70 86 116.2 75.4 L 103.5 59.5" />
        <path d="M 61 104.2 C 85 97 92 76 83 58 C 75 38 34 36 3.5 64.5 L 17.5 79.5" />
        <circle cx="83.9" cy="37.9" r="5" fill={dotColor} stroke="none" />
        <circle cx="38.6" cy="98.1" r="5" fill={dotColor} stroke="none" />
      </g>
    </svg>
  );
}
