import { useEffect, useState } from 'react';
import { isSafeMediaUrl } from '../lib/studioHelpers';
import type { StudioThemeConfig } from '../shared/types';
import { ArastehLogoMark } from './ArastehLogoMark';
import { StudioDynamicIcon } from './StudioBlockRenderer';

interface StudioBrandLogoProps {
  theme?: Partial<StudioThemeConfig>;
  isDark?: boolean;
  compact?: boolean;
  className?: string;
  textClassName?: string;
  accentColor?: string;
}

export function StudioBrandLogo({
  theme,
  isDark = false,
  compact = false,
  className = '',
  textClassName = 'text-xl font-extrabold tracking-tight text-[var(--primary)]',
  accentColor,
}: StudioBrandLogoProps) {
  const brandName = theme?.brandName?.trim() || 'آراسته';
  const mode = theme?.logoMode || 'logo_and_text';
  const rawUrl = isDark && theme?.logoDarkUrl ? theme.logoDarkUrl : theme?.logoUrl;
  const safeUrl = rawUrl && isSafeMediaUrl(rawUrl) ? rawUrl : '';
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [safeUrl]);

  const heightPx = Math.min(compact ? 36 : 56, Math.max(20, Number(theme?.logoHeightPx) || (compact ? 28 : 34)));
  const radiusPx = Math.min(28, Math.max(0, Number(theme?.logoRadiusPx ?? 28)));
  const hasImage = Boolean(safeUrl && !imgFailed && mode !== 'text_only');
  const hasIcon = Boolean(!hasImage && theme?.logoIcon && mode !== 'text_only');
  const hasDefaultMark = !hasImage && !hasIcon && mode !== 'text_only';
  const showText = mode !== 'logo_only' || (!hasImage && !hasIcon && !hasDefaultMark);

  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${className}`}>
      {hasImage && (
        <img
          src={safeUrl}
          alt={brandName}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-auto max-w-[160px] object-contain shrink-0"
          style={{ height: `${heightPx}px`, borderRadius: `${radiusPx}px` }}
        />
      )}
      {hasIcon && (
        <span
          className="inline-flex items-center justify-center text-white shrink-0"
          style={{
            width: `${heightPx}px`,
            height: `${heightPx}px`,
            borderRadius: `${radiusPx}px`,
            backgroundColor: accentColor || 'var(--primary)',
          }}
        >
          <StudioDynamicIcon name={theme?.logoIcon} className="h-[55%] w-[55%]" />
        </span>
      )}
      {hasDefaultMark && (
        <ArastehLogoMark
          size={heightPx}
          accentColor={accentColor}
          title={brandName}
        />
      )}
      {showText && (
        <span className={textClassName} style={accentColor ? { color: accentColor } : undefined}>
          {brandName}
        </span>
      )}
    </span>
  );
}
