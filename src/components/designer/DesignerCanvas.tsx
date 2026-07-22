import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Ruler } from "./Ruler";
import { GridOverlay } from "./GridOverlay";
import { useDesigner } from "./store";
import type { ToolId } from "./Toolbox";
import type { DesignObject } from "./types";
import { ObjectRenderer } from "./ObjectRenderer";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";

type Props = {
  widthMm: number;
  heightMm: number;
  orientation: string;
  zoom: number;
  grid: boolean;
  snap: boolean;
  templateName: string;
  tool: ToolId;
  onToolReset: () => void;
  onMouseMoveMm?: (pos: { x: number; y: number } | null) => void;
  onZoomStep?: (dir: 1 | -1) => void;
  onViewportChange?: (v: { w: number; h: number }) => void;
  showRulers?: boolean;
  showGuides?: boolean;
};

const BASE_PX_PER_MM = 3.7795;
const SNAP_MM = 1;

function snapVal(v: number, on: boolean, step = SNAP_MM) {
  return on ? Math.round(v / step) * step : v;
}

export function DesignerCanvas({
  widthMm,
  heightMm,
  orientation,
  zoom,
  grid,
  snap,
  templateName,
  tool,
  onToolReset,
  onMouseMoveMm,
  onZoomStep,
  onViewportChange,
  showRulers = true,
  showGuides = true,
}: Props) {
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
  const [spaceDown, setSpaceDown] = useState(false);
  const [panning, setPanning] = useState(false);

  const objects = useDesigner((s) => s.objects);
  const selectedIds = useDesigner((s) => s.selectedIds);
  const store = useDesigner;

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => {
      const dims = { w: el.clientWidth, h: el.clientHeight };
      setSize(dims);
      onViewportChange?.(dims);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const padX = Math.max(80, (size.w - labelW) / 2);
  const padY = Math.max(80, (size.h - labelH) / 2);

  const [marquee, setMarquee] = useState<null | {
    x: number;
    y: number;
    w: number;
    h: number;
  }>(null);
  const marqueeStart = useRef<{ x: number; y: number } | null>(null);
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });

  function labelPointFromEvent(e: { clientX: number; clientY: number }) {
    const r = labelRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / pxPerMm, y: (e.clientY - r.top) / pxPerMm };
  }

  function handleMove(e: React.MouseEvent) {
    if (!onMouseMoveMm || !labelRef.current) return;
    const p = labelPointFromEvent(e);
    if (p.x < 0 || p.y < 0 || p.x > w || p.y > h) onMouseMoveMm(null);
    else onMouseMoveMm(p);
  }

  // Space key -> hand cursor / pan mode
  useEffect(() => {
    function down(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      const inField = t?.tagName === "INPUT" || t?.tagName === "TEXTAREA" || t?.isContentEditable;
      if (e.code === "Space" && !inField) {
        e.preventDefault();
        setSpaceDown(true);
      }
    }
    function up(e: KeyboardEvent) {
      if (e.code === "Space") setSpaceDown(false);
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // Pan (middle-mouse OR space+left) & Ctrl+wheel zoom
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let panStart: { x: number; y: number; sx: number; sy: number } | null = null;

    function onWheel(e: WheelEvent) {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        onZoomStep?.(e.deltaY < 0 ? 1 : -1);
      }
    }
    function onDown(e: MouseEvent) {
      const isMiddle = e.button === 1;
      const isSpacePan = e.button === 0 && spaceDown;
      if (!isMiddle && !isSpacePan) return;
      e.preventDefault();
      panStart = {
        x: e.clientX,
        y: e.clientY,
        sx: el!.scrollLeft,
        sy: el!.scrollTop,
      };
      setPanning(true);
    }
    function onMove(e: MouseEvent) {
      if (!panStart || !el) return;
      el.scrollLeft = panStart.sx - (e.clientX - panStart.x);
      el.scrollTop = panStart.sy - (e.clientY - panStart.y);
    }
    function onUp() {
      panStart = null;
      setPanning(false);
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("mousedown", onDown);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("mousedown", onDown);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [spaceDown, onZoomStep]);

  function onLabelMouseDown(e: React.MouseEvent) {
    if (e.button !== 0) return;
    if (spaceDown) return;
    const target = e.target as HTMLElement;
    if (target.closest("[data-object]") || target.closest("[data-handle]")) return;
    const p = labelPointFromEvent(e);
    if (tool !== "pointer") {
      const id = store.getState().addObjectAt(tool, p.x, p.y);
      onToolReset();
      store.getState().select([id]);
      return;
    }
    if (!e.ctrlKey && !e.metaKey) store.getState().clearSelection();
    marqueeStart.current = p;
    setMarquee({ x: p.x, y: p.y, w: 0, h: 0 });
  }

  useEffect(() => {
    function move(e: MouseEvent) {
      if (!marqueeStart.current || !labelRef.current) return;
      const p = labelPointFromEvent(e);
      const x = Math.min(marqueeStart.current.x, p.x);
      const y = Math.min(marqueeStart.current.y, p.y);
      const mw = Math.abs(p.x - marqueeStart.current.x);
      const mh = Math.abs(p.y - marqueeStart.current.y);
      setMarquee({ x, y, w: mw, h: mh });
    }
    function up() {
      if (!marqueeStart.current || !marquee) {
        marqueeStart.current = null;
        setMarquee(null);
        return;
      }
      const m = marquee;
      const hit = store.getState().objects.filter(
        (o) =>
          o.visible &&
          !o.locked &&
          o.x < m.x + m.w &&
          o.x + o.w > m.x &&
          o.y < m.y + m.h &&
          o.y + o.h > m.y,
      );
      if (hit.length) {
        const existing = store.getState().selectedIds;
        const ids = Array.from(new Set([...existing, ...hit.map((o) => o.id)]));
        store.getState().select(ids);
        store.getState().expandSelectionToGroups();
      }
      marqueeStart.current = null;
      setMarquee(null);
    }
    if (marqueeStart.current) {
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
      return () => {
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
      };
    }
  }, [marquee, pxPerMm]);

  const drag = useRef<null | {
    mode: "move" | "resize" | "rotate";
    handle?: string;
    startPt: { x: number; y: number };
    startObjs: DesignObject[];
    shift?: boolean;
    committed: boolean;
  }>(null);

  function startInteraction(
    e: React.MouseEvent,
    mode: "move" | "resize" | "rotate",
    handle?: string,
  ) {
    e.stopPropagation();
    e.preventDefault();
    const p = labelPointFromEvent(e);
    const state = store.getState();
    const startObjs = state.objects
      .filter((o) => state.selectedIds.includes(o.id))
      .map((o) => ({ ...o }));
    drag.current = {
      mode,
      handle,
      startPt: p,
      startObjs,
      shift: e.shiftKey,
      committed: false,
    };
  }

  useEffect(() => {
    function move(e: MouseEvent) {
      if (!drag.current) return;
      if (!drag.current.committed) {
        store.getState().commit();
        drag.current.committed = true;
      }
      const p = labelPointFromEvent(e);
      const dx = p.x - drag.current.startPt.x;
      const dy = p.y - drag.current.startPt.y;
      const shift = e.shiftKey;
      const st = store.getState();

      if (drag.current.mode === "move") {
        const vGuides: number[] = [];
        const hGuides: number[] = [];
        drag.current.startObjs.forEach((so) => {
          let nx = snapVal(so.x + dx, snap);
          let ny = snapVal(so.y + dy, snap);

          const edges = [0, st.canvasW / 2 - so.w / 2, st.canvasW - so.w];
          const edgesY = [0, st.canvasH / 2 - so.h / 2, st.canvasH - so.h];
          for (const e0 of edges) if (Math.abs(nx - e0) < 1) { nx = e0; vGuides.push(e0 + so.w / 2); }
          for (const e0 of edgesY) if (Math.abs(ny - e0) < 1) { ny = e0; hGuides.push(e0 + so.h / 2); }

          for (const other of st.objects) {
            if (drag.current!.startObjs.some((o) => o.id === other.id)) continue;
            const ax = [other.x, other.x + other.w / 2 - so.w / 2, other.x + other.w - so.w];
            const ay = [other.y, other.y + other.h / 2 - so.h / 2, other.y + other.h - so.h];
            for (const a of ax) if (Math.abs(nx - a) < 1) { nx = a; vGuides.push(a + so.w / 2); }
            for (const a of ay) if (Math.abs(ny - a) < 1) { ny = a; hGuides.push(a + so.h / 2); }
          }

          st.updateObject(so.id, { x: nx, y: ny });
        });
        setGuides({ v: vGuides, h: hGuides });
      } else if (drag.current.mode === "resize") {
        const h0 = drag.current.handle!;
        const so = drag.current.startObjs[0];
        if (!so) return;
        let nx = so.x, ny = so.y, nw = so.w, nh = so.h;
        if (h0.includes("e")) nw = Math.max(0.5, so.w + dx);
        if (h0.includes("s")) nh = Math.max(0.1, so.h + dy);
        if (h0.includes("w")) { nw = Math.max(0.5, so.w - dx); nx = so.x + (so.w - nw); }
        if (h0.includes("n")) { nh = Math.max(0.1, so.h - dy); ny = so.y + (so.h - nh); }
        if (shift && so.w > 0 && so.h > 0) {
          const ratio = so.w / so.h;
          if (h0 === "e" || h0 === "w") nh = nw / ratio;
          else if (h0 === "n" || h0 === "s") nw = nh * ratio;
          else nh = nw / ratio;
        }
        nx = snapVal(nx, snap);
        ny = snapVal(ny, snap);
        nw = snapVal(nw, snap, 0.5);
        nh = snapVal(nh, snap, 0.5);
        st.updateObject(so.id, { x: nx, y: ny, w: nw, h: nh });
      } else if (drag.current.mode === "rotate") {
        const so = drag.current.startObjs[0];
        if (!so) return;
        const cx = so.x + so.w / 2;
        const cy = so.y + so.h / 2;
        const ang = (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI + 90;
        let deg = Math.round(ang);
        if (shift) deg = Math.round(deg / 15) * 15;
        st.updateObject(so.id, { rotation: ((deg % 360) + 360) % 360 });
      }
    }
    function up() {
      drag.current = null;
      setGuides({ v: [], h: [] });
    }
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
  }, [snap, pxPerMm]);

  const cursor = useMemo(() => {
    if (panning) return "grabbing";
    if (spaceDown) return "grab";
    if (tool === "pointer") return "default";
    return "crosshair";
  }, [tool, spaceDown, panning]);

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-slate-200">
      {showRulers && (
        <div className="flex">
          <div
            style={{ width: Ruler.THICKNESS, height: Ruler.THICKNESS }}
            className="bg-slate-100 border-b border-r border-slate-200 shrink-0"
          />
          <div style={{ width: size.w, overflow: "hidden" }}>
            <Ruler orientation="horizontal" length={size.w} pxPerMm={pxPerMm} originPx={origin.x} />
          </div>
        </div>
      )}
      <div className="flex flex-1 min-h-0">
        {showRulers && (
          <div style={{ height: size.h, overflow: "hidden" }}>
            <Ruler orientation="vertical" length={size.h} pxPerMm={pxPerMm} originPx={origin.y} />
          </div>
        )}
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <div
              ref={scrollRef}
              onMouseMove={handleMove}
              onMouseLeave={() => onMouseMoveMm?.(null)}
              className="flex-1 overflow-auto"
              style={{
                backgroundImage:
                  "radial-gradient(rgb(148 163 184 / 0.35) 1px, transparent 1px)",
                backgroundSize: "16px 16px",
                cursor,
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
                  onMouseDown={onLabelMouseDown}
                  className="relative bg-white shadow-[0_10px_40px_-10px_rgba(15,23,42,0.35)] ring-1 ring-slate-300"
                  style={{ width: labelW, height: labelH }}
                >
                  {grid && <GridOverlay widthPx={labelW} heightPx={labelH} pxPerMm={pxPerMm} />}
                  <div className="absolute -top-6 left-0 text-[10px] font-mono text-slate-500 whitespace-nowrap">
                    {templateName} · {w} × {h} mm
                  </div>

                  {objects
                    .filter((o) => o.visible)
                    .map((o) => (
                      <ObjectView
                        key={o.id}
                        obj={o}
                        pxPerMm={pxPerMm}
                        selected={selectedIds.includes(o.id)}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          if (spaceDown) return;
                          if (o.locked) return;
                          const st = store.getState();
                          const additive = e.ctrlKey || e.metaKey;
                          if (additive) {
                            st.selectWithGroup(o.id, true);
                          } else if (!st.selectedIds.includes(o.id)) {
                            st.selectWithGroup(o.id, false);
                          } else {
                            st.expandSelectionToGroups();
                          }
                          if (tool === "pointer") startInteraction(e, "move");
                        }}
                        onHandleDown={(e, handle) => startInteraction(e, "resize", handle)}
                        onRotateDown={(e) => startInteraction(e, "rotate")}
                      />
                    ))}

                  {marquee && (
                    <div
                      className="absolute border border-primary bg-primary/10 pointer-events-none"
                      style={{
                        left: marquee.x * pxPerMm,
                        top: marquee.y * pxPerMm,
                        width: marquee.w * pxPerMm,
                        height: marquee.h * pxPerMm,
                      }}
                    />
                  )}

                  {showGuides && guides.v.map((g, i) => (
                    <div key={`v${i}`} className="absolute top-0 bottom-0 w-px bg-fuchsia-500 pointer-events-none" style={{ left: g * pxPerMm }} />
                  ))}
                  {showGuides && guides.h.map((g, i) => (
                    <div key={`h${i}`} className="absolute left-0 right-0 h-px bg-fuchsia-500 pointer-events-none" style={{ top: g * pxPerMm }} />
                  ))}
                </div>
              </div>
            </div>
          </ContextMenuTrigger>
          <CanvasContextMenu />
        </ContextMenu>
      </div>
    </div>
  );
}

function CanvasContextMenu() {
  const store = useDesigner;
  const hasSel = useDesigner((s) => s.selectedIds.length > 0);
  const canGroup = useDesigner((s) => s.selectedIds.length >= 2);
  const canPaste = useDesigner((s) => !!s.clipboard?.length);
  return (
    <ContextMenuContent className="w-56">
      <ContextMenuItem onClick={() => store.getState().copy()} disabled={!hasSel}>
        Copy <span className="ml-auto text-xs text-muted-foreground">Ctrl+C</span>
      </ContextMenuItem>
      <ContextMenuItem onClick={() => store.getState().paste()} disabled={!canPaste}>
        Paste <span className="ml-auto text-xs text-muted-foreground">Ctrl+V</span>
      </ContextMenuItem>
      <ContextMenuItem onClick={() => store.getState().duplicateSelected()} disabled={!hasSel}>
        Duplicate <span className="ml-auto text-xs text-muted-foreground">Ctrl+D</span>
      </ContextMenuItem>
      <ContextMenuItem onClick={() => store.getState().deleteSelected()} disabled={!hasSel}>
        Delete <span className="ml-auto text-xs text-muted-foreground">Del</span>
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem onClick={() => store.getState().bringForward()} disabled={!hasSel}>
        Bring Forward
      </ContextMenuItem>
      <ContextMenuItem onClick={() => store.getState().sendBackward()} disabled={!hasSel}>
        Send Backward
      </ContextMenuItem>
      <ContextMenuItem onClick={() => store.getState().bringToFront()} disabled={!hasSel}>
        Bring to Front
      </ContextMenuItem>
      <ContextMenuItem onClick={() => store.getState().sendToBack()} disabled={!hasSel}>
        Send to Back
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem onClick={() => store.getState().group()} disabled={!canGroup}>
        Group <span className="ml-auto text-xs text-muted-foreground">Ctrl+G</span>
      </ContextMenuItem>
      <ContextMenuItem onClick={() => store.getState().ungroup()} disabled={!hasSel}>
        Ungroup <span className="ml-auto text-xs text-muted-foreground">Ctrl+Shift+G</span>
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem onClick={() => store.getState().copyStyle()} disabled={!hasSel}>
        Copy Style
      </ContextMenuItem>
      <ContextMenuItem onClick={() => store.getState().pasteStyle()} disabled={!hasSel}>
        Paste Style
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem
        onClick={() => {
          const s = store.getState();
          s.selectedIds.forEach((id) => s.toggleLock(id));
        }}
        disabled={!hasSel}
      >
        Lock / Unlock
      </ContextMenuItem>
      <ContextMenuItem
        onClick={() => {
          const s = store.getState();
          s.selectedIds.forEach((id) => s.toggleVisible(id));
        }}
        disabled={!hasSel}
      >
        Hide / Show
      </ContextMenuItem>
    </ContextMenuContent>
  );
}

const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;

function ObjectView({
  obj,
  pxPerMm,
  selected,
  onMouseDown,
  onHandleDown,
  onRotateDown,
}: {
  obj: DesignObject;
  pxPerMm: number;
  selected: boolean;
  onMouseDown: (e: React.MouseEvent) => void;
  onHandleDown: (e: React.MouseEvent, handle: string) => void;
  onRotateDown: (e: React.MouseEvent) => void;
}) {
  return (
    <div
      data-object={obj.id}
      onMouseDown={onMouseDown}
      style={{
        position: "absolute",
        left: obj.x * pxPerMm,
        top: obj.y * pxPerMm,
        width: obj.w * pxPerMm,
        height: obj.h * pxPerMm,
        transform: `rotate(${obj.rotation}deg)`,
        transformOrigin: "center center",
        opacity: obj.opacity,
        outline: selected ? "1.5px solid rgb(59 130 246)" : "1px dashed transparent",
        outlineOffset: 0,
        cursor: obj.locked ? "not-allowed" : "move",
      }}
    >
      <div style={{ width: "100%", height: "100%", pointerEvents: "none" }}>
        <ObjectRenderer obj={obj} />
      </div>
      {selected && !obj.locked && (
        <>
          {HANDLES.map((h) => (
            <div
              key={h}
              data-handle
              onMouseDown={(e) => onHandleDown(e, h)}
              style={{
                position: "absolute",
                width: 8,
                height: 8,
                background: "#fff",
                border: "1.5px solid rgb(59 130 246)",
                borderRadius: 2,
                ...handlePos(h),
                cursor: `${h}-resize`,
              }}
            />
          ))}
          <div
            data-handle
            onMouseDown={onRotateDown}
            title="Rotate"
            style={{
              position: "absolute",
              left: "50%",
              top: -22,
              width: 12,
              height: 12,
              marginLeft: -6,
              background: "#fff",
              border: "1.5px solid rgb(59 130 246)",
              borderRadius: "50%",
              cursor: "grab",
            }}
          />
        </>
      )}
    </div>
  );
}

function handlePos(h: string): React.CSSProperties {
  const s: React.CSSProperties = {};
  if (h.includes("n")) s.top = -4;
  if (h.includes("s")) s.bottom = -4;
  if (h.includes("w")) s.left = -4;
  if (h.includes("e")) s.right = -4;
  if (h === "n" || h === "s") { s.left = "50%"; s.marginLeft = -4; }
  if (h === "e" || h === "w") { s.top = "50%"; s.marginTop = -4; }
  return s;
}
