import { create } from "zustand";
import type { DesignObject, ObjectType } from "./types";
import { defaultForType } from "./types";

type State = {
  objects: DesignObject[];
  selectedIds: string[];
  clipboard: DesignObject[] | null;
  canvasW: number;
  canvasH: number;
  // History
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
  select: (ids: string[]) => void;
  toggleSelect: (id: string) => void;
  selectAll: () => void;
  clearSelection: () => void;
  deleteSelected: () => void;
  moveSelected: (dxMm: number, dyMm: number) => void;
  copy: () => void;
  paste: () => void;
  duplicateSelected: () => void;
  bringForward: () => void;
  sendBackward: () => void;
  bringToFront: () => void;
  sendToBack: () => void;
  undo: () => void;
  redo: () => void;
  commit: () => void; // push snapshot to history
  markClean: () => void;
};

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const HISTORY_LIMIT = 100;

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

export const useDesigner = create<State & Actions>((set, get) => ({
  objects: [],
  selectedIds: [],
  clipboard: null,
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

  select: (ids) => set({ selectedIds: ids }),
  toggleSelect: (id) => {
    const s = get();
    set({
      selectedIds: s.selectedIds.includes(id)
        ? s.selectedIds.filter((x) => x !== id)
        : [...s.selectedIds, id],
    });
  },
  selectAll: () => set({ selectedIds: get().objects.map((o) => o.id) }),
  clearSelection: () => set({ selectedIds: [] }),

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
    const newObjs = s.clipboard.map((o, i) => ({
      ...clone(o),
      id: crypto.randomUUID(),
      x: Math.min(s.canvasW - o.w, o.x + 2),
      y: Math.min(s.canvasH - o.h, o.y + 2),
      layer: s.objects.length + i,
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
    const dupes = items.map((o, i) => ({
      ...clone(o),
      id: crypto.randomUUID(),
      x: Math.min(s.canvasW - o.w, o.x + 2),
      y: Math.min(s.canvasH - o.h, o.y + 2),
      layer: s.objects.length + i,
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
}));
