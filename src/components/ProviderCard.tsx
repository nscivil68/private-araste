import { useState } from 'react';
import { Heart, MapPin, ShieldCheck, Sparkles, Star } from 'lucide-react';
import { AUDIENCE_LABEL, formatDistanceLabel, formatToman, toPersianDigits } from '../shared/fa';
import type { PublicProviderCard } from '../shared/types';

interface ProviderCardProps {
  provider: PublicProviderCard;
  isFavorite?: boolean;
  onToggleFavorite?: (providerId: string) => void;
  onOpenProfile: (provider: PublicProviderCard) => void;
}

export function ProviderCard({
  provider,
  isFavorite = false,
  onToggleFavorite,
  onOpenProfile,
}: ProviderCardProps) {
  const [imgError, setImgError] = useState(false);
  const minPrice = provider.services.length > 0 ? Math.min(...provider.services.map((s) => s.priceMin)) : 0;

  return (
    <article
      onClick={() => onOpenProfile(provider)}
      className="group cursor-pointer overflow-hidden rounded-[22px] border border-[var(--line)] bg-[var(--card)] shadow-[var(--shadow-sm)] transition-transform duration-200 hover:-translate-y-0.5 hover:border-[var(--primary)]"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--surface)]">
        {!imgError ? (
          <img
            src={provider.coverUrl}
            alt={provider.displayName}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center plum-gradient p-4 text-center text-white">
            <Sparkles className="h-8 w-8 opacity-80 mb-2" />
            <span className="text-xs font-medium">{provider.displayName}</span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

        {onToggleFavorite && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(provider.id);
            }}
            aria-label={isFavorite ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}
            className="absolute top-3 end-3 flex h-10 w-10 items-center justify-center rounded-xl bg-black/40 text-white backdrop-blur-md hover:bg-black/60 transition-colors"
          >
            <Heart className={`h-4 w-4 ${isFavorite ? 'fill-[#00DD7F] text-[#00DD7F]' : ''}`} />
          </button>
        )}

        <div className="absolute bottom-3 inset-x-3 flex items-end justify-between gap-2 text-white">
          <div className="min-w-0">
            {provider.isSponsored && (
              <span className="block text-[11px] font-medium text-white/85 mb-0.5">پیشنهاد تبلیغاتی</span>
            )}
            <h3 className="text-base font-extrabold leading-snug truncate">{provider.displayName}</h3>
          </div>
          <div className="flex items-center gap-1 text-xs font-bold tabular-nums shrink-0">
            <Star className="h-3.5 w-3.5 fill-[#FFC21C] text-[#FFC21C]" />
            <span>{toPersianDigits(provider.ratingAvg.toFixed(1))}</span>
          </div>
        </div>
      </div>

      <div className="p-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--mut)]">
          <span className="inline-flex items-center gap-1 text-[var(--ink)] font-semibold">
            <MapPin className="h-3.5 w-3.5 text-[var(--primary)]" />
            {provider.neighborhood}
          </span>
          {provider.distanceM !== undefined && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{formatDistanceLabel(provider.distanceM)}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{toPersianDigits(provider.ratingCount)} نظر</span>
        </div>

        <p className="text-xs leading-relaxed text-[var(--mut)] line-clamp-2">{provider.bio}</p>

        <div className="flex items-center justify-between border-t border-[var(--line)] pt-2.5 text-xs">
          <div className="flex items-center gap-1.5 text-[var(--mut)]">
            {provider.maxRiskTier === 3 ? (
              <span className="inline-flex items-center gap-1 text-[var(--primary)] font-bold">
                <ShieldCheck className="h-3.5 w-3.5" />
                تحت نظارت پزشک
              </span>
            ) : provider.supportsAtCustomer ? (
              <span className="text-[var(--blue)] font-bold">اعزام به محل شما</span>
            ) : (
              <span>{AUDIENCE_LABEL[provider.services[0]?.audience || 'both']}</span>
            )}
          </div>
          <span className="font-extrabold text-[var(--ink)] tabular-nums">
            از {formatToman(minPrice)}
          </span>
        </div>
      </div>
    </article>
  );
}
