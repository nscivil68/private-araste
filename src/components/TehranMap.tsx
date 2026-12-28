import { useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import { Check, LocateFixed, MapPin, Navigation, Plus, Minus, RotateCcw, Share2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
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

type MapPoint = { x: number; y: number };

const MAP_WIDTH = 1000;
const MAP_HEIGHT = 600;
const TEHRAN_CENTER = { lat: 35.7575, lng: 51.41 };

// Local vector cartography. This deliberately contains no tile, geocoder, or map-provider request.
const LOCAL_ROADS = [
  'M 24 132 C 180 108 330 128 488 154 S 790 184 978 154',
  'M 12 226 C 160 210 280 228 430 256 S 760 294 990 270',
  'M 8 340 C 150 314 294 332 430 360 S 760 406 992 382',
  'M 35 466 C 210 442 346 458 520 490 S 820 526 970 500',
  'M 168 26 C 178 130 190 250 212 365 S 232 510 258 590',
  'M 326 12 C 344 142 350 262 368 390 S 392 526 410 596',
  'M 512 14 C 492 132 500 242 538 344 S 580 492 565 594',
  'M 690 12 C 650 130 664 246 706 350 S 758 494 750 594',
  'M 854 22 C 800 150 812 252 850 354 S 904 500 900 590',
];

const LOCAL_MINOR_ROADS = [
  'M 68 78 Q 270 190 448 88 T 934 112',
  'M 82 520 Q 260 390 460 500 T 930 430',
  'M 96 286 Q 220 170 352 280 T 610 250 T 900 300',
  'M 264 42 Q 450 180 630 90 T 954 196',
  'M 104 408 Q 270 300 420 420 T 720 390 T 940 470',
];

const LOCAL_STREET_LABELS = [
  { label: 'آزادراه تهران–کرج', x: 145, y: 126, rotate: -4 },
  { label: 'همت', x: 350, y: 226, rotate: 3 },
  { label: 'حکیم', x: 660, y: 278, rotate: 4 },
  { label: 'نیایش', x: 260, y: 346, rotate: 4 },
  { label: 'چمران', x: 510, y: 190, rotate: 84 },
  { label: 'ولیعصر', x: 700, y: 230, rotate: 82 },
  { label: 'شریعتی', x: 838, y: 260, rotate: 80 },
  { label: 'جلال آل‌احمد', x: 410, y: 472, rotate: 6 },
  { label: 'انقلاب', x: 572, y: 355, rotate: 2 },
  { label: 'مطهری', x: 790, y: 410, rotate: 5 },
  { label: 'سعادت‌آباد', x: 150, y: 220, rotate: -2 },
  { label: 'فرحزادی', x: 250, y: 300, rotate: 76 },
  { label: 'پاسداران', x: 880, y: 370, rotate: 78 },
  { label: 'یوسف‌آباد', x: 505, y: 300, rotate: 82 },
];

const PARKS = [
  { d: 'M 52 46 Q 118 16 188 52 L 206 116 Q 126 142 62 112 Z', label: 'پارک چیتگر', x: 128, y: 84 },
  { d: 'M 708 70 Q 770 42 844 76 L 872 142 Q 790 164 726 132 Z', label: 'پارک ملت', x: 790, y: 108 },
  { d: 'M 420 410 Q 492 378 556 416 L 574 476 Q 494 498 430 468 Z', label: 'بوستان مرکزی', x: 496, y: 442 },
];

const LANDMARKS = [
  { label: 'سعادت‌آباد', lat: 35.781, lng: 51.375 },
  { label: 'جردن', lat: 35.774, lng: 51.418 },
  { label: 'ونک', lat: 35.756, lng: 51.409 },
  { label: 'شهرک غرب', lat: 35.764, lng: 51.366 },
  { label: 'الهیه', lat: 35.792, lng: 51.425 },
  { label: 'مرکز شهر', lat: 35.707, lng: 51.405 },
];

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
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<MapPoint>({ x: 0, y: 0 });
  const [sharedProviderId, setSharedProviderId] = useState<string | null>(null);
  const dragRef = useRef<{ pointerId: number; x: number; y: number; moved: boolean } | null>(null);

  const bounds = useMemo(() => {
    const latSpan = 0.14 / zoom;
    const lngSpan = 0.20 / zoom;
    return {
      minLat: center.lat - latSpan / 2,
      maxLat: center.lat + latSpan / 2,
      minLng: center.lng - lngSpan / 2,
      maxLng: center.lng + lngSpan / 2,
    };
  }, [center, zoom]);

  const toXY = (pt: GeoPoint): MapPoint => ({
    x: ((pt.lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * MAP_WIDTH,
    y: (1 - (pt.lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * MAP_HEIGHT,
  });

  const toGeo = (xPct: number, yPct: number): GeoPoint => ({
    lng: Number((bounds.minLng + xPct * (bounds.maxLng - bounds.minLng)).toFixed(5)),
    lat: Number((bounds.maxLat - yPct * (bounds.maxLat - bounds.minLat)).toFixed(5)),
  });

  const userXY = toXY(center);
  const areaCenterXY = serviceAreaOverlay ? toXY(serviceAreaOverlay.center) : null;
  const radiusPx = Math.min(360, Math.max(18, (radiusKm / 15.5) * 600));
  const areaRadiusPx = serviceAreaOverlay
    ? Math.min(360, Math.max(18, ((serviceAreaOverlay.radiusM / 1000) / 15.5) * 600))
    : 0;
  const polygonPoints = serviceAreaOverlay?.mode === 'polygon'
    ? serviceAreaOverlay.polygon.map((pt) => toXY(pt)).map((pt) => `${pt.x},${pt.y}`).join(' ')
    : '';

  const updateZoom = (next: number) => {
    setZoom(Math.max(1, Math.min(4, Number(next.toFixed(2)))));
    setPan({ x: 0, y: 0 });
  };

  const handleWheel = (event: WheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    updateZoom(zoom + (event.deltaY < 0 ? 0.25 : -0.25));
  };

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved && zoom > 1) {
      setPan((prev) => ({ x: Math.max(-220, Math.min(220, prev.x + dx)), y: Math.max(-150, Math.min(150, prev.y + dy)) }));
      drag.x = event.clientX;
      drag.y = event.clientY;
    }
  };

  const handlePointerUp = (event: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.pointerId !== event.pointerId || drag.moved) return;
    if ((event.target as Element).closest('[data-map-marker]')) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const xPct = (event.clientX - rect.left) / rect.width;
    const yPct = (event.clientY - rect.top) / rect.height;
    const pt = toGeo(xPct, yPct);
    if (polygonDrawMode && onAddPolygonPoint) onAddPolygonPoint(pt);
    else onChangeCenter?.(pt);
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const shareProvider = async (provider: PublicProviderCard) => {
    const url = new URL(window.location.href);
    url.searchParams.set('provider', provider.slug);
    try {
      if (navigator.share) await navigator.share({ title: provider.displayName, text: `مشاهدهٔ ${provider.displayName} در آراسته`, url: url.toString() });
      else await navigator.clipboard?.writeText(url.toString());
      void apiFetch(`/providers/${encodeURIComponent(provider.id)}/engagement`, { method: 'POST', body: JSON.stringify({ event: 'share' }) });
      setSharedProviderId(provider.id);
      window.setTimeout(() => setSharedProviderId(null), 2200);
    } catch {
      // User cancellation is intentionally silent.
    }
  };

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl border border-[var(--line)] bg-[#E9F0F2] dark:bg-[#111923] ${heightClass}`}>
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        preserveAspectRatio="xMidYMid slice"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => { dragRef.current = null; }}
        className={`h-full w-full select-none touch-none ${polygonDrawMode || onChangeCenter ? 'cursor-crosshair' : zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}`}
        aria-label="نقشه مستقل و تعاملی آراسته"
      >
        <defs>
          <pattern id="arasteh-map-grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M 50 0 L 0 0 0 50" fill="none" stroke="currentColor" strokeOpacity="0.06" strokeWidth="1" />
          </pattern>
          <radialGradient id="arasteh-search-radius" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#00D170" stopOpacity="0.04" />
            <stop offset="85%" stopColor="#00D170" stopOpacity="0.13" />
            <stop offset="100%" stopColor="#00A859" stopOpacity="0.28" />
          </radialGradient>
          <filter id="arasteh-map-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#15222b" floodOpacity="0.18" />
          </filter>
        </defs>

        <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="#E9F0F2" className="dark:fill-[#15202a]" />
        <g transform={`translate(${pan.x} ${pan.y}) translate(${MAP_WIDTH / 2} ${MAP_HEIGHT / 2}) scale(${zoom}) translate(${-MAP_WIDTH / 2} ${-MAP_HEIGHT / 2})`}>
          <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#arasteh-map-grid)" className="text-[#21313a] dark:text-[#E6F0F2]" />
          {PARKS.map((park) => (
            <g key={park.label}>
              <path d={park.d} fill="#BFE4C7" fillOpacity="0.75" stroke="#9DCEA9" strokeWidth="2" />
              <text x={park.x} y={park.y} textAnchor="middle" className="pointer-events-none fill-[#4C8A63] text-[12px] font-medium">
                {park.label}
              </text>
            </g>
          ))}
          {LOCAL_ROADS.map((d, idx) => <path key={`road-${idx}`} d={d} fill="none" stroke="#FFFFFF" strokeWidth={idx % 3 === 0 ? 15 : 10} strokeLinecap="round" opacity="0.9" />)}
          {LOCAL_ROADS.map((d, idx) => <path key={`road-line-${idx}`} d={d} fill="none" stroke={idx % 3 === 0 ? '#C8D3D8' : '#D8E0E3'} strokeWidth={idx % 3 === 0 ? 8 : 5} strokeLinecap="round" />)}
          {LOCAL_MINOR_ROADS.map((d, idx) => <path key={`minor-${idx}`} d={d} fill="none" stroke="#FFFFFF" strokeWidth="7" strokeLinecap="round" opacity="0.85" />)}
          {LOCAL_MINOR_ROADS.map((d, idx) => <path key={`minor-line-${idx}`} d={d} fill="none" stroke="#D2DDE1" strokeWidth="3" strokeLinecap="round" />)}
          {LOCAL_STREET_LABELS.map((street) => {
            const pt = toGeo(street.x / MAP_WIDTH, street.y / MAP_HEIGHT);
            const { x, y } = toXY(pt);
            return <text key={street.label} x={x} y={y} transform={`rotate(${street.rotate} ${x} ${y})`} textAnchor="middle" className="pointer-events-none fill-[#53666E] dark:fill-[#B8C8CE] text-[11px] font-semibold" opacity="0.86">{street.label}</text>;
          })}

          {LANDMARKS.map((lm) => {
            const { x, y } = toXY(lm);
            if (x < -50 || x > MAP_WIDTH + 50 || y < -30 || y > MAP_HEIGHT + 30) return null;
            return <text key={lm.label} x={x} y={y} textAnchor="middle" className="pointer-events-none fill-[#63757D] dark:fill-[#B8C8CE] text-[13px] font-semibold" opacity="0.78">{lm.label}</text>;
          })}

          {!serviceAreaOverlay && <circle cx={userXY.x} cy={userXY.y} r={radiusPx} fill="url(#arasteh-search-radius)" stroke="#00A859" strokeWidth="1.5" strokeDasharray="6 6" className="pointer-events-none" />}
          {serviceAreaOverlay?.mode === 'radius' && areaCenterXY && <circle cx={areaCenterXY.x} cy={areaCenterXY.y} r={areaRadiusPx} fill="#1F9D6B" fillOpacity="0.14" stroke="#1F9D6B" strokeWidth="2" strokeDasharray="6 4" className="pointer-events-none" />}
          {serviceAreaOverlay?.mode === 'polygon' && polygonPoints && (
            <g className="pointer-events-none"><polygon points={polygonPoints} fill="#1F9D6B" fillOpacity="0.18" stroke="#1F9D6B" strokeWidth="2.5" />{serviceAreaOverlay.polygon.map((pt, idx) => { const xy = toXY(pt); return <circle key={idx} cx={xy.x} cy={xy.y} r="5" fill="#1F9D6B" stroke="#FFFFFF" strokeWidth="2" />; })}</g>
          )}

          <g transform={`translate(${userXY.x} ${userXY.y})`} className="pointer-events-none" filter="url(#arasteh-map-shadow)">
            <circle r="22" fill="#3B6FF0" fillOpacity="0.15" /><circle r="8" fill="#3B6FF0" stroke="#FFFFFF" strokeWidth="2.5" />
          </g>

          {providers.map((p) => {
            const { x, y } = toXY(p.location);
            const isSelected = selectedProviderId === p.id || hoveredId === p.id;
            return (
              <g key={p.id} data-map-marker="true" transform={`translate(${x} ${y})`} onClick={(e) => { e.stopPropagation(); onSelectProvider?.(p); }} onPointerEnter={() => setHoveredId(p.id)} onPointerLeave={() => setHoveredId(null)} className="cursor-pointer" filter="url(#arasteh-map-shadow)">
                {p.isFuzzyLocation && <circle r="24" fill="#00D170" fillOpacity="0.13" stroke="#00A859" strokeOpacity="0.45" strokeDasharray="3 3" />}
                <path d="M 0 18 C -4 12 -15 5 -15 -5 A 15 15 0 1 1 15 -5 C 15 5 4 12 0 18 Z" fill={p.isSponsored ? '#0E7B44' : '#00A859'} stroke="#FFFFFF" strokeWidth="2.5" />
                <circle cy="-5" r="8" fill="#FFFFFF" fillOpacity="0.96" />
                <text y="-2" textAnchor="middle" className="fill-[#147744] text-[8px] font-extrabold pointer-events-none tabular-nums">{toPersianDigits(p.ratingAvg.toFixed(1))}</text>
                {isSelected && <g transform="translate(0 -31)"><rect x="-92" y="-23" width="184" height="26" rx="9" fill="#18252B" fillOpacity="0.94" /><text y="-6" textAnchor="middle" className="fill-white text-[11px] font-semibold">{p.displayName.slice(0, 28)}</text></g>}
              </g>
            );
          })}
        </g>
      </svg>

      <div className="absolute start-3 top-3 flex flex-col gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)]/94 p-1.5 shadow-md backdrop-blur-md" dir="ltr">
        <button type="button" onClick={() => updateZoom(zoom + 0.5)} aria-label="بزرگ‌نمایی" className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink)] hover:bg-[var(--surface)]"><Plus className="h-4 w-4" /></button>
        <span className="mx-1 border-t border-[var(--line)]" />
        <button type="button" onClick={() => updateZoom(zoom - 0.5)} aria-label="کوچک‌نمایی" className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink)] hover:bg-[var(--surface)]"><Minus className="h-4 w-4" /></button>
      </div>
      <div className="absolute end-3 top-3 flex gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)]/94 p-1.5 shadow-md backdrop-blur-md" dir="ltr">
        <button type="button" onClick={resetView} aria-label="بازنشانی نمای نقشه" title="بازنشانی نمای نقشه" className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink)] hover:bg-[var(--surface)]"><RotateCcw className="h-4 w-4" /></button>
        <button type="button" onClick={() => onChangeCenter?.(TEHRAN_CENTER)} aria-label="موقعیت پیش‌فرض" title="موقعیت پیش‌فرض" className="flex h-8 w-8 items-center justify-center rounded-lg text-[#2869D7] hover:bg-[var(--surface)]"><LocateFixed className="h-4 w-4" /></button>
      </div>

      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 text-xs">
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--card)]/92 px-3 py-1.5 backdrop-blur-md">
          <Navigation className="h-3.5 w-3.5 text-[#3B6FF0]" />
          <span className="text-[var(--ink)]">{polygonDrawMode ? 'برای افزودن نقطه روی نقشه کلیک کنید' : `شعاع جستجو: ${toPersianDigits(radiusKm)} کیلومتر`}</span>
          {providers.length > 0 && !polygonDrawMode && <><span aria-hidden="true" className="text-[var(--mut)]">·</span><span className="text-[var(--mut)] tabular-nums">{toPersianDigits(providers.length)} مرکز</span></>}
        </div>
        {onChangeCenter && !polygonDrawMode && <button type="button" onClick={() => onChangeCenter(TEHRAN_CENTER)} className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)]/95 px-3 py-1.5 text-[var(--ink)] backdrop-blur-md hover:border-[#00D170] transition-colors whitespace-nowrap shrink-0"><MapPin className="h-3.5 w-3.5 text-[#00A859]" /><span>مرکز شهر</span></button>}
      </div>

      {selectedProviderId && (() => {
        const sel = providers.find((p) => p.id === selectedProviderId);
        if (!sel) return null;
        return <div className="absolute start-3 top-20 max-w-xs rounded-xl border border-[var(--line)] bg-[var(--card)]/95 p-3 shadow-lg backdrop-blur-md"><div className="truncate text-sm font-semibold text-[var(--ink)]">{sel.displayName}</div><div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--mut)]"><span>{sel.neighborhood}</span>{sel.distanceM !== undefined && <><span aria-hidden="true">·</span><span className="tabular-nums">{formatDistanceLabel(sel.distanceM)}</span></>}<span aria-hidden="true">·</span><span className="tabular-nums text-[var(--ink)]">★ {toPersianDigits(sel.ratingAvg.toFixed(1))}</span></div>{sel.engagement && <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[11px] text-[var(--mut)]"><span>اشتراک {toPersianDigits(sel.engagement.shareCount)}</span><span>ریچ {toPersianDigits(sel.engagement.reachCount)}</span></div>}<button type="button" onClick={() => void shareProvider(sel)} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface)]">{sharedProviderId === sel.id ? <Check className="h-3.5 w-3.5 text-[#14723B]" /> : <Share2 className="h-3.5 w-3.5" />}<span>{sharedProviderId === sel.id ? 'لینک آمادهٔ اشتراک' : 'اشتراک سالن'}</span></button>{sel.isFuzzyLocation && <p className="mt-1 text-[11px] text-[var(--mut)]">موقعیت حدودی سرویس‌دهنده سیار</p>}</div>;
      })()}
    </div>
  );
}
