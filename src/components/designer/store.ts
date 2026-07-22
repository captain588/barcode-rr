import { create } from "zustand";
import type { DesignObject, ObjectType } from "./types";
import { defaultForType } from "./types";

type State = {
  objects: DesignObject[];
  selectedIds: string[];
  clipboard: DesignObject[] | null;
  styleClipboard: Record<string, unknown> | null;
  canvasW: number;
  canvasH: number;
  past: DesignObject[][];
  future: DesignObject[][];
  dirty: boolean;
};

type Actions = {
  init: (objects: DesignObject[], w: number, h: number) => void;
  setCanvas: (w: number, h: number) => void;
  addObjectAt: (type: ObjectType, xMm: number, yMm: number) => string;
  updateObject: (id: string, patch: Partial<DesignObject>) => void;
  updateProps: (id: string, patch: Record<string, unknown>) => void;
  renameObject: (id: string, name: string) => void;
  select: (ids: string[]) => void;
  toggleSelect: (id: string) => void;
  selectAll: () => void;
  clearSelection: () => void;
  selectWithGroup: (id: string, additive: boolean) => void;
  expandSelectionToGroups: () => void;
  deleteSelected: () => void;
  moveSelected: (dxMm: number, dyMm: number) => void;
  copy: () => void;
  paste: () => void;
  duplicateSelected: () => void;
  bringForward: () => void;
  sendBackward: () => void;
  bringToFront: () => void;
  sendToBack: () => void;
  setLayerOrder: (orderedIds: string[]) => void;
  undo: () => void;
  redo: () => void;
  commit: () => void;
  markClean: () => void;
  // grouping
  group: () => void;
  ungroup: () => void;
  // align / distribute
  align: (edge: "left" | "right" | "hcenter" | "top" | "bottom" | "vcenter", mode?: "first" | "canvas" | "bbox") => void;
  distribute: (axis: "h" | "v") => void;
  // style
  copyStyle: () => void;
  pasteStyle: () => void;
  // lock / visibility
  toggleLock: (id: string) => void;
  toggleVisible: (id: string) => void;
  // Build 04D additions
  insertObject: (
    type: ObjectType,
    xMm?: number,
    yMm?: number,
    propsOverride?: Record<string, unknown>,
    name?: string,
  ) => string;
  cut: () => void;
  setRotationAll: (deg: number) => void;
  replaceDynamicField: (fromToken: string, toToken: string, toField?: string) => number;
  findAndSelect: (query: string) => number;
};

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const HISTORY_LIMIT = 100;

function outerGroup(gid: string | null | undefined): string | null {
  if (!gid) return null;
  return gid.split("/")[0] || null;
}

function remapGroupPath(gid: string | null | undefined, map: Map<string, string>): string | null {
  if (!gid) return null;
  const segs = gid.split("/").filter(Boolean);
  const next = segs.map((seg) => {
    if (!map.has(seg)) map.set(seg, crypto.randomUUID());
    return map.get(seg)!;
  });
  return next.join("/") || null;
}

function reorder(objs: DesignObject[]): DesignObject[] {
  return [...objs]
    .sort((a, b) => a.layer - b.layer)
    .map((o, i) => ({ ...o, layer: i }));
}

function clampToCanvas(o: DesignObject, w: number, h: number): DesignObject {
  const nx = Math.max(0, Math.min(w - Math.min(o.w, w), o.x));
  const ny = Math.max(0, Math.min(h - Math.min(o.h, h), o.y));
  const nw = Math.max(0.5, Math.min(w, o.w));
  const nh = Math.max(0.1, Math.min(h, o.h));
  return { ...o, x: nx, y: ny, w: nw, h: nh };
}

const STYLE_KEYS_COMMON = ["rotation", "opacity"] as const;
const STYLE_PROP_KEYS: Record<string, string[]> = {
  barcode: ["symbology", "humanReadable", "textPosition", "quietZone", "barWidth", "orientation"],
  qr: ["ecc"],
  text: ["fontFamily", "fontSize", "bold", "italic", "underline", "align", "color"],
  dynamic: ["fontFamily", "fontSize", "bold", "italic", "underline", "align", "color"],
  rect: ["strokeColor", "strokeWidth", "fillColor"],
  line: ["strokeColor", "strokeWidth"],
  circle: ["strokeColor", "strokeWidth", "fillColor"],
  image: ["fit"],
  logo: ["fit"],
};

export const useDesigner = create<State & Actions>((set, get) => ({
  objects: [],
  selectedIds: [],
  clipboard: null,
  styleClipboard: null,
  canvasW: 100,
  canvasH: 50,
  past: [],
  future: [],
  dirty: false,

  init: (objects, w, h) =>
    set({
      objects: reorder(objects),
      canvasW: w,
      canvasH: h,
      selectedIds: [],
      past: [],
      future: [],
      dirty: false,
    }),

  setCanvas: (w, h) => set({ canvasW: w, canvasH: h }),

  commit: () => {
    const s = get();
    const past = [...s.past, clone(s.objects)];
    if (past.length > HISTORY_LIMIT) past.shift();
    set({ past, future: [], dirty: true });
  },

  markClean: () => set({ dirty: false }),

  addObjectAt: (type, xMm, yMm) => {
    const s = get();
    get().commit();
    const def = defaultForType(type);
    const id = crypto.randomUUID();
    const layer = s.objects.length;
    const obj: DesignObject = {
      id,
      type,
      x: Math.max(0, Math.min(s.canvasW - def.w, xMm - def.w / 2)),
      y: Math.max(0, Math.min(s.canvasH - def.h, yMm - def.h / 2)),
      w: def.w,
      h: def.h,
      rotation: 0,
      layer,
      locked: false,
      visible: true,
      opacity: 1,
      props: def.props,
      name: `${type[0].toUpperCase()}${type.slice(1)} ${s.objects.length + 1}`,
      groupId: null,
    };
    set({ objects: [...s.objects, obj], selectedIds: [id] });
    return id;
  },

  updateObject: (id, patch) => {
    const s = get();
    set({
      objects: s.objects.map((o) =>
        o.id === id ? clampToCanvas({ ...o, ...patch }, s.canvasW, s.canvasH) : o,
      ),
      dirty: true,
    });
  },

  updateProps: (id, patch) => {
    const s = get();
    set({
      objects: s.objects.map((o) =>
        o.id === id ? { ...o, props: { ...o.props, ...patch } } : o,
      ),
      dirty: true,
    });
  },

  renameObject: (id, name) => {
    const s = get();
    set({
      objects: s.objects.map((o) => (o.id === id ? { ...o, name } : o)),
      dirty: true,
    });
  },

  select: (ids) => set({ selectedIds: ids }),
  toggleSelect: (id) => {
    const s = get();
    set({
      selectedIds: s.selectedIds.includes(id)
        ? s.selectedIds.filter((x) => x !== id)
        : [...s.selectedIds, id],
    });
  },
  selectAll: () =>
    set({
      selectedIds: get()
        .objects.filter((o) => o.visible && !o.locked)
        .map((o) => o.id),
    }),
  clearSelection: () => set({ selectedIds: [] }),

  selectWithGroup: (id, additive) => {
    const s = get();
    const obj = s.objects.find((o) => o.id === id);
    if (!obj) return;
    const outer = outerGroup(obj.groupId);
    const groupMembers = outer
      ? s.objects.filter((o) => outerGroup(o.groupId) === outer).map((o) => o.id)
      : [id];
    if (additive) {
      const cur = new Set(s.selectedIds);
      const allIncluded = groupMembers.every((g) => cur.has(g));
      if (allIncluded) groupMembers.forEach((g) => cur.delete(g));
      else groupMembers.forEach((g) => cur.add(g));
      set({ selectedIds: Array.from(cur) });
    } else {
      set({ selectedIds: groupMembers });
    }
  },

  expandSelectionToGroups: () => {
    const s = get();
    const ids = new Set(s.selectedIds);
    const groups = new Set<string>();
    s.objects.forEach((o) => {
      const outer = outerGroup(o.groupId);
      if (ids.has(o.id) && outer) groups.add(outer);
    });
    s.objects.forEach((o) => {
      const outer = outerGroup(o.groupId);
      if (outer && groups.has(outer)) ids.add(o.id);
    });
    set({ selectedIds: Array.from(ids) });
  },

  deleteSelected: () => {
    const s = get();
    if (!s.selectedIds.length) return;
    get().commit();
    set({
      objects: reorder(s.objects.filter((o) => !s.selectedIds.includes(o.id))),
      selectedIds: [],
    });
  },

  moveSelected: (dx, dy) => {
    const s = get();
    if (!s.selectedIds.length) return;
    set({
      objects: s.objects.map((o) =>
        s.selectedIds.includes(o.id)
          ? clampToCanvas({ ...o, x: o.x + dx, y: o.y + dy }, s.canvasW, s.canvasH)
          : o,
      ),
      dirty: true,
    });
  },

  copy: () => {
    const s = get();
    const items = s.objects.filter((o) => s.selectedIds.includes(o.id));
    set({ clipboard: clone(items) });
  },

  paste: () => {
    const s = get();
    if (!s.clipboard?.length) return;
    get().commit();
    const groupMap = new Map<string, string>();
    const newObjs = s.clipboard.map((o, i) => ({
      ...clone(o),
      id: crypto.randomUUID(),
      x: Math.min(s.canvasW - o.w, o.x + 2),
      y: Math.min(s.canvasH - o.h, o.y + 2),
      layer: s.objects.length + i,
      groupId: remapGroupPath(o.groupId, groupMap),
    }));
    set({
      objects: [...s.objects, ...newObjs],
      selectedIds: newObjs.map((o) => o.id),
    });
  },

  duplicateSelected: () => {
    const s = get();
    if (!s.selectedIds.length) return;
    get().commit();
    const items = s.objects.filter((o) => s.selectedIds.includes(o.id));
    const groupMap = new Map<string, string>();
    const dupes = items.map((o, i) => ({
      ...clone(o),
      id: crypto.randomUUID(),
      x: Math.min(s.canvasW - o.w, o.x + 2),
      y: Math.min(s.canvasH - o.h, o.y + 2),
      layer: s.objects.length + i,
      groupId: remapGroupPath(o.groupId, groupMap),
    }));
    set({
      objects: [...s.objects, ...dupes],
      selectedIds: dupes.map((o) => o.id),
    });
  },

  bringForward: () => {
    const s = get();
    if (!s.selectedIds.length) return;
    get().commit();
    const sorted = [...s.objects].sort((a, b) => a.layer - b.layer);
    for (let i = sorted.length - 2; i >= 0; i--) {
      if (
        s.selectedIds.includes(sorted[i].id) &&
        !s.selectedIds.includes(sorted[i + 1].id)
      ) {
        [sorted[i], sorted[i + 1]] = [sorted[i + 1], sorted[i]];
      }
    }
    set({ objects: reorder(sorted) });
  },

  sendBackward: () => {
    const s = get();
    if (!s.selectedIds.length) return;
    get().commit();
    const sorted = [...s.objects].sort((a, b) => a.layer - b.layer);
    for (let i = 1; i < sorted.length; i++) {
      if (
        s.selectedIds.includes(sorted[i].id) &&
        !s.selectedIds.includes(sorted[i - 1].id)
      ) {
        [sorted[i], sorted[i - 1]] = [sorted[i - 1], sorted[i]];
      }
    }
    set({ objects: reorder(sorted) });
  },

  bringToFront: () => {
    const s = get();
    if (!s.selectedIds.length) return;
    get().commit();
    const sel = s.objects.filter((o) => s.selectedIds.includes(o.id));
    const rest = s.objects.filter((o) => !s.selectedIds.includes(o.id));
    set({ objects: reorder([...rest, ...sel]) });
  },

  sendToBack: () => {
    const s = get();
    if (!s.selectedIds.length) return;
    get().commit();
    const sel = s.objects.filter((o) => s.selectedIds.includes(o.id));
    const rest = s.objects.filter((o) => !s.selectedIds.includes(o.id));
    set({ objects: reorder([...sel, ...rest]) });
  },

  setLayerOrder: (orderedIds) => {
    const s = get();
    get().commit();
    const byId = new Map(s.objects.map((o) => [o.id, o]));
    const next = orderedIds
      .map((id, i) => (byId.get(id) ? { ...byId.get(id)!, layer: i } : null))
      .filter(Boolean) as DesignObject[];
    // preserve any missing
    s.objects.forEach((o) => {
      if (!orderedIds.includes(o.id)) next.push({ ...o, layer: next.length });
    });
    set({ objects: reorder(next) });
  },

  undo: () => {
    const s = get();
    if (!s.past.length) return;
    const prev = s.past[s.past.length - 1];
    set({
      past: s.past.slice(0, -1),
      future: [clone(s.objects), ...s.future],
      objects: prev,
      dirty: true,
    });
  },

  redo: () => {
    const s = get();
    if (!s.future.length) return;
    const next = s.future[0];
    set({
      past: [...s.past, clone(s.objects)],
      future: s.future.slice(1),
      objects: next,
      dirty: true,
    });
  },

  group: () => {
    const s = get();
    const selectable = s.objects.filter(
      (o) => s.selectedIds.includes(o.id) && !o.locked && o.visible,
    );
    if (selectable.length < 2) return;
    get().commit();
    const outer = crypto.randomUUID();
    const ids = new Set(selectable.map((o) => o.id));
    set({
      objects: s.objects.map((o) =>
        ids.has(o.id)
          ? { ...o, groupId: o.groupId ? `${outer}/${o.groupId}` : outer }
          : o,
      ),
      dirty: true,
    });
  },

  ungroup: () => {
    const s = get();
    if (!s.selectedIds.length) return;
    // outer group ids present in selection
    const outers = new Set<string>();
    s.objects.forEach((o) => {
      if (!s.selectedIds.includes(o.id)) return;
      const outer = outerGroup(o.groupId);
      if (outer) outers.add(outer);
    });
    if (!outers.size) return;
    get().commit();
    set({
      objects: s.objects.map((o) => {
        const outer = outerGroup(o.groupId);
        if (!outer || !outers.has(outer)) return o;
        // pop the outermost segment
        const rest = (o.groupId ?? "").split("/").slice(1).join("/");
        return { ...o, groupId: rest || null };
      }),
      dirty: true,
    });
  },

  align: (edge, mode = "first") => {
    const s = get();
    const sel = s.objects.filter((o) => s.selectedIds.includes(o.id));
    if (!sel.length) return;
    get().commit();
    let ref: { x: number; y: number; w: number; h: number };
    let anchorId: string | null = null;
    if (mode === "canvas" || sel.length === 1) {
      ref = { x: 0, y: 0, w: s.canvasW, h: s.canvasH };
    } else if (mode === "first") {
      const first =
        s.objects.find((o) => o.id === s.selectedIds[0] && sel.includes(o)) ?? sel[0];
      ref = { x: first.x, y: first.y, w: first.w, h: first.h };
      anchorId = first.id;
    } else {
      const xs = sel.map((o) => o.x);
      const rights = sel.map((o) => o.x + o.w);
      const ys = sel.map((o) => o.y);
      const bottoms = sel.map((o) => o.y + o.h);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      ref = {
        x: minX,
        y: minY,
        w: Math.max(...rights) - minX,
        h: Math.max(...bottoms) - minY,
      };
    }
    const refRight = ref.x + ref.w;
    const refBottom = ref.y + ref.h;
    const refCx = ref.x + ref.w / 2;
    const refCy = ref.y + ref.h / 2;
    set({
      objects: s.objects.map((o) => {
        if (!s.selectedIds.includes(o.id)) return o;
        if (o.id === anchorId) return o;
        if (o.locked || !o.visible) return o;
        let { x, y } = o;
        if (edge === "left") x = ref.x;
        else if (edge === "right") x = refRight - o.w;
        else if (edge === "hcenter") x = refCx - o.w / 2;
        else if (edge === "top") y = ref.y;
        else if (edge === "bottom") y = refBottom - o.h;
        else if (edge === "vcenter") y = refCy - o.h / 2;
        return clampToCanvas({ ...o, x, y }, s.canvasW, s.canvasH);
      }),
      dirty: true,
    });
  },

  distribute: (axis) => {
    const s = get();
    const sel = s.objects.filter((o) => s.selectedIds.includes(o.id));
    if (sel.length < 3) return;
    get().commit();
    const sorted = [...sel].sort((a, b) =>
      axis === "h" ? a.x + a.w / 2 - (b.x + b.w / 2) : a.y + a.h / 2 - (b.y + b.h / 2),
    );
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const startC =
      axis === "h" ? first.x + first.w / 2 : first.y + first.h / 2;
    const endC =
      axis === "h" ? last.x + last.w / 2 : last.y + last.h / 2;
    const step = (endC - startC) / (sorted.length - 1);
    const map = new Map<string, DesignObject>();
    sorted.forEach((o, i) => {
      if (i === 0 || i === sorted.length - 1) return;
      const c = startC + step * i;
      if (axis === "h") map.set(o.id, { ...o, x: c - o.w / 2 });
      else map.set(o.id, { ...o, y: c - o.h / 2 });
    });
    set({
      objects: s.objects.map((o) =>
        map.has(o.id) ? clampToCanvas(map.get(o.id)!, s.canvasW, s.canvasH) : o,
      ),
      dirty: true,
    });
  },

  copyStyle: () => {
    const s = get();
    const first = s.objects.find((o) => s.selectedIds.includes(o.id));
    if (!first) return;
    const style: Record<string, unknown> = {
      __type: first.type,
      rotation: first.rotation,
      opacity: first.opacity,
      props: {} as Record<string, unknown>,
    };
    const keys = STYLE_PROP_KEYS[first.type] ?? [];
    for (const k of keys) {
      (style.props as Record<string, unknown>)[k] = (first.props as Record<string, unknown>)[k];
    }
    set({ styleClipboard: style });
  },

  pasteStyle: () => {
    const s = get();
    if (!s.styleClipboard || !s.selectedIds.length) return;
    get().commit();
    const src = s.styleClipboard;
    const srcProps = (src.props as Record<string, unknown>) || {};
    set({
      objects: s.objects.map((o) => {
        if (!s.selectedIds.includes(o.id)) return o;
        const keys = STYLE_PROP_KEYS[o.type] ?? [];
        const nextProps = { ...o.props };
        for (const k of keys) {
          if (k in srcProps) nextProps[k] = srcProps[k];
        }
        const patch: Partial<DesignObject> = { props: nextProps };
        for (const k of STYLE_KEYS_COMMON) {
          if (k in src) (patch as Record<string, unknown>)[k] = (src as Record<string, unknown>)[k];
        }
        return { ...o, ...patch };
      }),
      dirty: true,
    });
  },

  toggleLock: (id) => {
    const s = get();
    set({
      objects: s.objects.map((o) => (o.id === id ? { ...o, locked: !o.locked } : o)),
      dirty: true,
    });
  },
  toggleVisible: (id) => {
    const s = get();
    set({
      objects: s.objects.map((o) => (o.id === id ? { ...o, visible: !o.visible } : o)),
      selectedIds: s.selectedIds.filter((sid) => sid !== id || s.objects.find((o) => o.id === id)?.visible === false),
      dirty: true,
    });
  },

  insertObject: (type, xMm, yMm, propsOverride, name) => {
    const s = get();
    get().commit();
    const def = defaultForType(type);
    const cx = xMm ?? s.canvasW / 2;
    const cy = yMm ?? s.canvasH / 2;
    const id = crypto.randomUUID();
    const obj: DesignObject = {
      id,
      type,
      x: Math.max(0, Math.min(s.canvasW - def.w, cx - def.w / 2)),
      y: Math.max(0, Math.min(s.canvasH - def.h, cy - def.h / 2)),
      w: def.w,
      h: def.h,
      rotation: 0,
      layer: s.objects.length,
      locked: false,
      visible: true,
      opacity: 1,
      props: { ...def.props, ...(propsOverride ?? {}) },
      name: name ?? `${type[0].toUpperCase()}${type.slice(1)} ${s.objects.length + 1}`,
      groupId: null,
    };
    set({ objects: [...s.objects, obj], selectedIds: [id] });
    return id;
  },

  cut: () => {
    const s = get();
    if (!s.selectedIds.length) return;
    const items = s.objects.filter((o) => s.selectedIds.includes(o.id));
    set({ clipboard: clone(items) });
    get().deleteSelected();
  },

  setRotationAll: (deg) => {
    const s = get();
    if (!s.selectedIds.length) return;
    get().commit();
    const norm = ((deg % 360) + 360) % 360;
    set({
      objects: s.objects.map((o) =>
        s.selectedIds.includes(o.id) ? { ...o, rotation: norm } : o,
      ),
      dirty: true,
    });
  },

  replaceDynamicField: (fromToken, toToken, toField) => {
    const s = get();
    let changed = 0;
    const next = s.objects.map((o) => {
      if (o.type !== "dynamic") return o;
      const p = o.props as { text?: string; field?: string };
      const text = String(p.text ?? "");
      if (!text.includes(fromToken)) return o;
      changed++;
      const newText = text.split(fromToken).join(toToken);
      return {
        ...o,
        props: { ...o.props, text: newText, ...(toField ? { field: toField } : {}) },
      };
    });
    if (changed) {
      get().commit();
      set({ objects: next, dirty: true });
    }
    return changed;
  },

  findAndSelect: (query) => {
    const s = get();
    const q = query.trim().toLowerCase();
    if (!q) return 0;
    const ids = s.objects
      .filter((o) => {
        if ((o.name ?? "").toLowerCase().includes(q)) return true;
        const p = o.props as Record<string, unknown>;
        const text = String((p.text as string) ?? (p.value as string) ?? "");
        return text.toLowerCase().includes(q);
      })
      .map((o) => o.id);
    set({ selectedIds: ids });
    return ids.length;
  },
}));
