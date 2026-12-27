import { useState } from 'react';
import { MoveHorizontal } from 'lucide-react';

interface BeforeAfterSliderProps {
  beforeUrl: string;
  afterUrl: string;
  title: string;
}

export function BeforeAfterSlider({ beforeUrl, afterUrl, title }: BeforeAfterSliderProps) {
  const [pos, setPos] = useState(50);

  return (
    <div className="space-y-2">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] select-none">
        <img
          src={afterUrl}
          alt={`${title} - نتیجه`}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        >
          <img
            src={beforeUrl}
            alt={`${title} - پیش از انجام`}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>

        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow"
          style={{ right: `${100 - pos}%` }}
        >
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#1B1220] shadow-md">
            <MoveHorizontal className="h-4 w-4" />
          </div>
        </div>

        <input
          type="range"
          min={5}
          max={95}
          value={pos}
          onChange={(e) => setPos(Number(e.target.value))}
          aria-label={`مقایسه قبل و بعد ${title}`}
          className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
        />

        <div className="pointer-events-none absolute bottom-2.5 start-3 rounded-md bg-black/60 px-2 py-0.5 text-[11px] text-white">
          بعد
        </div>
        <div className="pointer-events-none absolute bottom-2.5 end-3 rounded-md bg-black/60 px-2 py-0.5 text-[11px] text-white">
          قبل
        </div>
      </div>
      <p className="text-xs font-medium text-[var(--ink)]">{title}</p>
    </div>
  );
}
