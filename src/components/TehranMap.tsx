import { useMemo, useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import type { GeoPoint, PublicProviderCard, ServiceArea } from '../shared/types';
import { formatDistanceLabel, toPersianDigits } from '../shared/fa';

interface TehranMapProps {
  center: GeoPoint;
  radiusKm: number;
  providers: PublicProviderCard[];
  selectedProviderId?: string | null;
  onSelectProvider?: (p: PublicProviderCard) => void;
  onChangeCenter?: (pt: GeoPoint) => void;
  serviceAreaOverlay?: ServiceArea;
  polygonDrawMode?: boolean;
  onAddPolygonPoint?: (pt: GeoPoint) => void;
  heightClass?: string;
}

// Viewport bounds covering Greater Tehran by default, shifting dynamically if centered elsewhere (e.g. Shiraz)
export function TehranMap({
  center,
  radiusKm,
  providers,
  selectedProviderId,
  onSelectProvider,
  onChangeCenter,
  serviceAreaOverlay,
  polygonDrawMode = false,
  onAddPolygonPoint,
  heightClass = 'h-[380px]',
}: TehranMapProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const bounds = useMemo(() => {
    const latSpan = 0.14;
    const lngSpan = 0.20;
    return {
      minLat: center.lat - latSpan / 2,
      maxLat: center.lat + latSpan / 2,
      minLng: center.lng - lngSpan / 2,
      maxLng: center.lng + lngSpan / 2,
    };
  }, [center]);

  const toXY = (pt: GeoPoint) => {
    const x = ((pt.lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * 1000;
    const y = (1 - (pt.lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * 600;
    return { x, y };
  };

  const toGeo = (xPct: number, yPct: number): GeoPoint => {
    const lng = bounds.minLng + xPct * (bounds.maxLng - bounds.minLng);
    const lat = bounds.maxLat - yPct * (bounds.maxLat - bounds.minLat);
    return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
  };

  const userXY = toXY(center);
  // Approximate pixel radius for 1..50 km at Tehran latitude (~111km per deg lat)
  const radiusPx = Math.min(340, Math.max(18, (radiusKm / 15.5) * 600));

  const areaCenterXY = serviceAreaOverlay ? toXY(serviceAreaOverlay.center) : null;
  const areaRadiusPx = serviceAreaOverlay
    ? Math.min(360, Math.max(18, ((serviceAreaOverlay.radiusM / 1000) / 15.5) * 600))
    : 0;

  const polygonPointsStr = useMemo(() => {
    if (!serviceAreaOverlay || serviceAreaOverlay.mode !== 'polygon' || serviceAreaOverlay.polygon.length === 0) {
      return '';
    }
    return serviceAreaOverlay.polygon
      .map((pt) => {
        const { x, y } = toXY(pt);
        return `${x},${y}`;
      })
      .join(' ');
  }, [serviceAreaOverlay, bounds]);

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width;
    const yPct = (e.clientY - rect.top) / rect.height;
    const pt = toGeo(xPct, yPct);
    if (polygonDrawMode && onAddPolygonPoint) {
      onAddPolygonPoint(pt);
    } else if (onChangeCenter) {
      onChangeCenter(pt);
    }
  };

  const landmarks = [
    { label: 'سعادت‌آباد', lat: 35.781, lng: 51.375 },
    { label: 'جردن', lat: 35.774, lng: 51.418 },
    { label: 'ونک', lat: 35.756, lng: 51.409 },
    { label: 'شهرک غرب', lat: 35.764, lng: 51.366 },
    { label: 'الهیه', lat: 35.792, lng: 51.425 },
  ];

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl border border-[var(--line)] bg-[#EEF2F5] dark:bg-[#131922] ${heightClass}`}>
      <svg
        viewBox="0 0 1000 600"
        preserveAspectRatio="xMidYMid slice"
        onClick={handleSvgClick}
        className={`h-full w-full select-none ${polygonDrawMode || onChangeCenter ? 'cursor-crosshair' : 'cursor-default'}`}
        aria-label="نقشه تعاملی جستجوی مکانی آراسته"
      >
        <defs>
          <pattern id="arasteh-grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M 50 0 L 0 0 0 50" fill="none" stroke="currentColor" strokeOpacity="0.06" strokeWidth="1" />
          </pattern>
          <radialGradient id="search-radius-grad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#00D170" stopOpacity="0.06" />
            <stop offset="85%" stopColor="#00D170" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#00D170" stopOpacity="0.28" />
          </radialGradient>
        </defs>

        <rect width="1000" height="600" fill="url(#arasteh-grid)" className="text-[#1B1220] dark:text-[#F7EEF4]" />

        {/* Stylized urban arteries */}
        <path
          d="M 40 160 Q 480 140 960 210 M 180 40 L 290 560 M 540 30 Q 520 300 610 570 M 80 420 Q 480 390 920 450"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.11"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          d="M 320 90 Q 620 110 880 70 M 110 290 L 900 280"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.07"
          strokeWidth="3"
        />

        {/* Neighborhood labels */}
        {landmarks.map((lm) => {
          const { x, y } = toXY(lm);
          if (x < 30 || x > 970 || y < 30 || y > 570) return null;
          return (
            <text
              key={lm.label}
              x={x}
              y={y}
              textAnchor="middle"
              className="fill-[#7A7082] dark:fill-[#A89CB2] text-[13px] font-medium pointer-events-none"
              opacity="0.7"
            >
              {lm.label}
            </text>
          );
        })}

        {/* Search Radius Circle */}
        {!serviceAreaOverlay && (
          <g className="pointer-events-none">
            <circle
              cx={userXY.x}
              cy={userXY.y}
              r={radiusPx}
              fill="url(#search-radius-grad)"
              stroke="#00A859"
              strokeWidth="1.5"
              strokeDasharray="6 6"
            />
          </g>
        )}

        {/* Provider Service Area Overlay (Radius or Polygon) */}
        {serviceAreaOverlay && serviceAreaOverlay.mode === 'radius' && areaCenterXY && (
          <circle
            cx={areaCenterXY.x}
            cy={areaCenterXY.y}
            r={areaRadiusPx}
            fill="#1F9D6B"
            fillOpacity="0.14"
            stroke="#1F9D6B"
            strokeWidth="2"
            strokeDasharray="6 4"
            className="pointer-events-none"
          />
        )}
        {serviceAreaOverlay && serviceAreaOverlay.mode === 'polygon' && polygonPointsStr && (
          <g className="pointer-events-none">
            <polygon
              points={polygonPointsStr}
              fill="#1F9D6B"
              fillOpacity="0.18"
              stroke="#1F9D6B"
              strokeWidth="2.5"
            />
            {serviceAreaOverlay.polygon.map((pt, idx) => {
              const { x, y } = toXY(pt);
              return <circle key={idx} cx={x} cy={y} r="5" fill="#1F9D6B" stroke="#FFFFFF" strokeWidth="2" />;
            })}
          </g>
        )}

        {/* User Pin */}
        <g transform={`translate(${userXY.x}, ${userXY.y})`} className="pointer-events-none">
          <circle r="18" fill="#3B6FF0" fillOpacity="0.16" />
          <circle r="7" fill="#3B6FF0" stroke="#FFFFFF" strokeWidth="2.5" />
        </g>

        {/* Provider Markers */}
        {providers.map((p) => {
          const { x, y } = toXY(p.location);
          const isSelected = selectedProviderId === p.id || hoveredId === p.id;
          return (
            <g
              key={p.id}
              transform={`translate(${x}, ${y})`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectProvider?.(p);
              }}
              onMouseEnter={() => setHoveredId(p.id)}
              onMouseLeave={() => setHoveredId(null)}
              className="cursor-pointer transition-transform duration-150"
            >
              {p.isFuzzyLocation && (
                <circle r="22" fill="#00D170" fillOpacity="0.12" stroke="#00A859" strokeOpacity="0.4" strokeDasharray="3 3" />
              )}
              <circle
                r={isSelected ? 17 : 13}
                fill={p.isSponsored ? '#0E7B44' : '#00D170'}
                stroke="#FFFFFF"
                strokeWidth="2.5"
              />
              <text
                y="4"
                textAnchor="middle"
                className="fill-white text-[11px] font-bold pointer-events-none tabular-nums"
              >
                {toPersianDigits(p.ratingAvg.toFixed(1))}
              </text>
              {isSelected && (
                <g transform="translate(0, -28)">
                  <rect x="-85" y="-22" width="170" height="24" rx="8" fill="#1B1220" fillOpacity="0.92" />
                  <text y="-6" textAnchor="middle" className="fill-white text-[11px] font-medium">
                    {p.displayName.slice(0, 26)}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>

      {/* Bottom Floating Coordinate Bar */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 text-xs">
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--card)]/92 px-3 py-1.5 backdrop-blur-md">
          <Navigation className="h-3.5 w-3.5 text-[#3B6FF0]" />
          <span className="text-[var(--ink)]">
            {polygonDrawMode
              ? 'برای افزودن نقطه جدید روی نقشه کلیک کنید'
              : `شعاع جستجو: ${toPersianDigits(radiusKm)} کیلومتر`}
          </span>
          {providers.length > 0 && !polygonDrawMode && (
            <>
              <span aria-hidden="true" className="text-[var(--mut)]">·</span>
              <span className="text-[var(--mut)] tabular-nums">{toPersianDigits(providers.length)} مرکز</span>
            </>
          )}
        </div>
        {onChangeCenter && !polygonDrawMode && (
          <button
            type="button"
            onClick={() => onChangeCenter({ lat: 35.7575, lng: 51.41 })}
            className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)]/95 px-3 py-1.5 text-[var(--ink)] backdrop-blur-md hover:border-[#00D170] transition-colors whitespace-nowrap shrink-0"
          >
            <MapPin className="h-3.5 w-3.5 text-[#00A859]" />
            <span>بازگشت به مرکز شهر</span>
          </button>
        )}
      </div>

      {/* Selected Provider Quick Card */}
      {selectedProviderId && (
        (() => {
          const sel = providers.find((p) => p.id === selectedProviderId);
          if (!sel) return null;
          return (
            <div className="absolute start-3 top-3 max-w-xs rounded-xl border border-[var(--line)] bg-[var(--card)]/95 p-3 shadow-lg backdrop-blur-md">
              <div className="text-sm font-semibold text-[var(--ink)] truncate">{sel.displayName}</div>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--mut)]">
                <span>{sel.neighborhood}</span>
                {sel.distanceM !== undefined && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatDistanceLabel(sel.distanceM)}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="tabular-nums text-[var(--ink)]">★ {toPersianDigits(sel.ratingAvg.toFixed(1))}</span>
              </div>
              {sel.isFuzzyLocation && (
                <p className="mt-1 text-[11px] text-[var(--mut)]">موقعیت حدودی سرویس‌دهنده سیار</p>
              )}
            </div>
          );
        })()
      )}
    </div>
  );
}
