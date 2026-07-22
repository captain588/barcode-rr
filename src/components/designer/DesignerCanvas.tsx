import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Ruler } from "./Ruler";
import { GridOverlay } from "./GridOverlay";

type Props = {
  widthMm: number;
  heightMm: number;
  orientation: string;
  zoom: number;
  grid: boolean;
  templateName: string;
  onMouseMoveMm?: (pos: { x: number; y: number } | null) => void;
};

// Base: 1mm ≈ 3.78 CSS px (96dpi). Scaled by zoom.
const BASE_PX_PER_MM = 3.7795;

export function DesignerCanvas({
  widthMm,
  heightMm,
  orientation,
  zoom,
  grid,
  templateName,
  onMouseMoveMm,
}: Props) {
  // Swap dimensions for portrait orientation while keeping saved values intact.
  const [w, h] =
    orientation === "portrait" && widthMm > heightMm
      ? [heightMm, widthMm]
      : [widthMm, heightMm];

  const pxPerMm = BASE_PX_PER_MM * zoom;
  const labelW = w * pxPerMm;
  const labelH = h * pxPerMm;

  const scrollRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [origin, setOrigin] = useState({ x: 0, y: 0 });

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Recompute label origin (relative to scroll viewport) for rulers.
  useEffect(() => {
    const update = () => {
      const s = scrollRef.current;
      const l = labelRef.current;
      if (!s || !l) return;
      const sr = s.getBoundingClientRect();
      const lr = l.getBoundingClientRect();
      setOrigin({ x: lr.left - sr.left, y: lr.top - sr.top });
    };
    update();
    const s = scrollRef.current;
    s?.addEventListener("scroll", update);
    return () => s?.removeEventListener("scroll", update);
  }, [labelW, labelH, size.w, size.h]);

  // Pad so the label can always be centered even when small.
  const padX = Math.max(80, (size.w - labelW) / 2);
  const padY = Math.max(80, (size.h - labelH) / 2);

  function handleMove(e: React.MouseEvent) {
    if (!onMouseMoveMm || !labelRef.current) return;
    const r = labelRef.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / pxPerMm;
    const y = (e.clientY - r.top) / pxPerMm;
    if (x < 0 || y < 0 || x > w || y > h) onMouseMoveMm(null);
    else onMouseMoveMm({ x, y });
  }

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-slate-200">
      {/* Corner + top ruler row */}
      <div className="flex">
        <div
          style={{ width: Ruler.THICKNESS, height: Ruler.THICKNESS }}
          className="bg-slate-100 border-b border-r border-slate-200 shrink-0"
        />
        <div style={{ width: size.w, overflow: "hidden" }}>
          <Ruler
            orientation="horizontal"
            length={size.w}
            pxPerMm={pxPerMm}
            originPx={origin.x}
          />
        </div>
      </div>
      <div className="flex flex-1 min-h-0">
        <div style={{ height: size.h, overflow: "hidden" }}>
          <Ruler
            orientation="vertical"
            length={size.h}
            pxPerMm={pxPerMm}
            originPx={origin.y}
          />
        </div>
        <div
          ref={scrollRef}
          onMouseMove={handleMove}
          onMouseLeave={() => onMouseMoveMm?.(null)}
          className="flex-1 overflow-auto"
          style={{
            backgroundImage:
              "radial-gradient(rgb(148 163 184 / 0.35) 1px, transparent 1px)",
            backgroundSize: "16px 16px",
          }}
        >
          <div
            style={{
              padding: `${padY}px ${padX}px`,
              width: labelW + padX * 2,
              height: labelH + padY * 2,
            }}
          >
            <div
              ref={labelRef}
              className="relative bg-white shadow-[0_10px_40px_-10px_rgba(15,23,42,0.35)] ring-1 ring-slate-300"
              style={{ width: labelW, height: labelH }}
            >
              {grid && (
                <GridOverlay widthPx={labelW} heightPx={labelH} pxPerMm={pxPerMm} />
              )}
              {/* Label edge label */}
              <div className="absolute -top-6 left-0 text-[10px] font-mono text-slate-500 whitespace-nowrap">
                {templateName} · {w} × {h} mm
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
