import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Ribbon, type MenuActions } from "@/components/designer/Ribbon";
import { Toolbox, type ToolId } from "@/components/designer/Toolbox";
import { DesignerCanvas } from "@/components/designer/DesignerCanvas";
import { PropertyPanel } from "@/components/designer/PropertyPanel";
import { StatusBar } from "@/components/designer/StatusBar";
import { useDesigner } from "@/components/designer/store";
import type { DesignObject } from "@/components/designer/types";
import type { ObjectType } from "@/components/designer/types";
import { DYNAMIC_FIELDS } from "@/components/designer/sampleData";
import { TemplateFormDialog, type TemplateRow } from "@/components/templates/template-form-dialog";
import { ProductSelectDialog } from "@/components/designer/ProductSelectDialog";
import {
  loadBoundProduct,
  saveBoundProduct,
  useProductBinding,
  type BoundProduct,
} from "@/components/designer/productBinding";

export const Route = createFileRoute("/_authenticated/designer/$templateId")({
  component: DesignerPage,
  head: () => ({
    meta: [
      { title: "Label Designer — ROVE LABEL" },
      { name: "description", content: "Visual label designer workspace for the selected template." },
    ],
  }),
});

const ZOOM_LEVELS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 5];
const BASE_PX_PER_MM = 3.7795;
const AUTOSAVE_MS = 30_000;
const RECENT_KEY = "designer:recent";

function backupKey(id: string) {
  return `designer:backup:${id}`;
}

type RecentEntry = { id: string; name: string; ts: number };

function readRecent(): RecentEntry[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
  } catch {
    return [];
  }
}
function writeRecent(entry: RecentEntry) {
  const list = readRecent().filter((r) => r.id !== entry.id);
  list.unshift(entry);
  localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 10)));
}

function DesignerPage() {
  const { templateId } = Route.useParams();
  const navigate = useNavigate();

  const [tool, setTool] = useState<ToolId>("pointer");
  const [zoom, setZoom] = useState(2);
  const [grid, setGrid] = useState(true);
  const [snap, setSnap] = useState(true);
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });

  // View toggles (Build 04D)
  const [showRulers, setShowRulers] = useState(true);
  const [showGuides, setShowGuides] = useState(true);
  const [showProperties, setShowProperties] = useState(true);
  const [showLayers, setShowLayers] = useState(true);
  const [showStatusBar, setShowStatusBar] = useState(true);

  // Template properties dialog
  const [propsOpen, setPropsOpen] = useState(false);
  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const [userId, setUserId] = useState<string>("");

  const activeProduct = useProductBinding((s) => s.product);
  const setActiveProduct = useProductBinding((s) => s.setProduct);
  const clearActiveProduct = useProductBinding((s) => s.clear);

  const importRef = useRef<HTMLInputElement>(null);
  const [recent, setRecent] = useState<RecentEntry[]>(() => readRecent());

  const store = useDesigner;
  const dirty = useDesigner((s) => s.dirty);
  const selectionCount = useDesigner((s) => s.selectedIds.length);
  const hasStyleClipboard = useDesigner((s) => s.styleClipboard !== null);
  const [alignToCanvas, setAlignToCanvas] = useState<boolean>(() => {
    try { return localStorage.getItem("designer:alignToCanvas") === "1"; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem("designer:alignToCanvas", alignToCanvas ? "1" : "0"); } catch { /* noop */ }
  }, [alignToCanvas]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? ""));
  }, []);

  // Restore bound product for this template on mount, clear on unmount.
  useEffect(() => {
    const saved = loadBoundProduct(templateId);
    setActiveProduct(saved);
    return () => clearActiveProduct();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId]);

  const applyProduct = useCallback(
    (p: BoundProduct | null) => {
      setActiveProduct(p);
      saveBoundProduct(templateId, p);
    },
    [setActiveProduct, templateId],
  );

  const refreshProduct = useCallback(async () => {
    if (!activeProduct) return;
    const { data, error } = await supabase
      .from("products")
      .select(
        "id, product_code, model_number, model_name, brand, category, color, size, mrp, selling_price, cost_price, hsn_code, country_of_origin, description, weight, barcode",
      )
      .eq("id", activeProduct.id)
      .maybeSingle();
    if (error) { toast.error(error.message); return; }
    if (!data) { toast.error("Product no longer exists"); applyProduct(null); return; }
    applyProduct(data as BoundProduct);
    toast.success("Product data refreshed");
  }, [activeProduct, applyProduct]);

  const templateQ = useQuery({
    queryKey: ["label_template", templateId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("label_templates").select("*").eq("id", templateId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const objectsQ = useQuery({
    queryKey: ["template_objects", templateId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("template_objects").select("*")
        .eq("template_id", templateId).order("layer_order", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  // Track recent
  useEffect(() => {
    if (!templateQ.data) return;
    writeRecent({
      id: templateQ.data.id,
      name: templateQ.data.template_name,
      ts: Date.now(),
    });
    setRecent(readRecent());
  }, [templateQ.data?.id, templateQ.data?.template_name]);

  // Initialize store when data loads
  useEffect(() => {
    if (!templateQ.data || !objectsQ.data) return;
    const t = templateQ.data;
    const [w, h] =
      t.orientation === "portrait" && Number(t.label_width_mm) > Number(t.label_height_mm)
        ? [Number(t.label_height_mm), Number(t.label_width_mm)]
        : [Number(t.label_width_mm), Number(t.label_height_mm)];
    const remote: DesignObject[] = objectsQ.data.map((r: any) => {
      const props = (r.properties as Record<string, unknown>) || {};
      const { __name, __groupId, ...rest } = props as {
        __name?: string;
        __groupId?: string | null;
        [k: string]: unknown;
      };
      return {
        id: r.id,
        type: r.object_type,
        x: Number(r.x_mm),
        y: Number(r.y_mm),
        w: Number(r.width_mm),
        h: Number(r.height_mm),
        rotation: r.rotation,
        layer: r.layer_order,
        locked: r.locked,
        visible: r.visible,
        opacity: Number(r.opacity),
        props: rest,
        name: __name,
        groupId: __groupId ?? null,
      };
    });
    store.getState().init(remote, w, h);

    try {
      const raw = localStorage.getItem(backupKey(templateId));
      if (raw) {
        const backup = JSON.parse(raw) as { ts: number; objects: DesignObject[] };
        const remoteTs = t.updated_at ? Date.parse(t.updated_at as string) : 0;
        if (backup.ts && backup.ts > remoteTs + 500) {
          toast("Unsaved changes detected", {
            description: "A local backup is newer than the saved version.",
            action: {
              label: "Restore",
              onClick: () => {
                store.getState().init(backup.objects, w, h);
                store.getState().commit();
                toast.success("Backup restored — remember to Save");
              },
            },
            duration: 10_000,
          });
        }
      }
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateQ.data?.id, objectsQ.data]);

  // Local backup snapshot
  useEffect(() => {
    let timer: number | null = null;
    const unsub = useDesigner.subscribe((s, prev) => {
      if (s.objects === prev.objects) return;
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = null;
        try {
          localStorage.setItem(
            backupKey(templateId),
            JSON.stringify({ ts: Date.now(), objects: s.objects }),
          );
        } catch { /* quota */ }
      }, 500);
    });
    return () => {
      unsub();
      if (timer) window.clearTimeout(timer);
    };
  }, [templateId]);

  const doSave = useCallback(
    async (silent = false) => {
      const t = templateQ.data;
      if (!t) return;
      setSaving(true);
      try {
        const { data: u } = await supabase.auth.getUser();
        const uid = u.user?.id;
        if (!uid) throw new Error("Not signed in");
        const objs = store.getState().objects;
        const { error: delErr } = await supabase
          .from("template_objects").delete().eq("template_id", templateId);
        if (delErr) throw delErr;
        if (objs.length) {
          const rows = objs.map((o) => ({
            id: o.id,
            template_id: templateId,
            user_id: uid,
            object_type: o.type,
            x_mm: o.x,
            y_mm: o.y,
            width_mm: o.w,
            height_mm: o.h,
            rotation: Math.round(o.rotation),
            layer_order: o.layer,
            locked: o.locked,
            visible: o.visible,
            opacity: o.opacity,
            properties: { ...o.props, __name: o.name, __groupId: o.groupId ?? null },
          }));
          const { error: insErr } = await supabase.from("template_objects").insert(rows as any);
          if (insErr) throw insErr;
        }
        store.getState().markClean();
        try { localStorage.removeItem(backupKey(templateId)); } catch { /* noop */ }
        if (!silent) toast.success("Design saved");
      } catch (e: any) {
        if (!silent) toast.error(e.message || "Failed to save");
        else console.warn("Autosave failed", e);
      } finally {
        setSaving(false);
      }
    },
    [templateQ.data, templateId, store],
  );

  // Autosave every 30s
  useEffect(() => {
    const iv = window.setInterval(() => {
      if (useDesigner.getState().dirty && !saving) doSave(true);
    }, AUTOSAVE_MS);
    return () => window.clearInterval(iv);
  }, [doSave, saving]);

  const zoomStep = useCallback((dir: 1 | -1) => {
    setZoom((z) => {
      const idx = ZOOM_LEVELS.findIndex((v) => Math.abs(v - z) < 0.001);
      const cur = idx === -1 ? ZOOM_LEVELS.findIndex((v) => v >= z) : idx;
      const next = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, cur + dir));
      return ZOOM_LEVELS[next];
    });
  }, []);

  const zoomToFit = useCallback(() => {
    const t = templateQ.data;
    if (!t || !viewport.w || !viewport.h) return;
    const [w, h] =
      t.orientation === "portrait" && Number(t.label_width_mm) > Number(t.label_height_mm)
        ? [Number(t.label_height_mm), Number(t.label_width_mm)]
        : [Number(t.label_width_mm), Number(t.label_height_mm)];
    const padPx = 80;
    const fitZ = Math.min(
      (viewport.w - padPx * 2) / (w * BASE_PX_PER_MM),
      (viewport.h - padPx * 2) / (h * BASE_PX_PER_MM),
    );
    setZoom(Math.max(0.25, Math.min(5, Number(fitZ.toFixed(2)))));
  }, [templateQ.data, viewport]);

  const zoomToSelection = useCallback(() => {
    const s = useDesigner.getState();
    const sel = s.objects.filter((o) => s.selectedIds.includes(o.id));
    if (!sel.length || !viewport.w || !viewport.h) return;
    const minX = Math.min(...sel.map((o) => o.x));
    const minY = Math.min(...sel.map((o) => o.y));
    const maxX = Math.max(...sel.map((o) => o.x + o.w));
    const maxY = Math.max(...sel.map((o) => o.y + o.h));
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    const padPx = 60;
    const fitZ = Math.min(
      (viewport.w - padPx * 2) / (bw * BASE_PX_PER_MM),
      (viewport.h - padPx * 2) / (bh * BASE_PX_PER_MM),
    );
    setZoom(Math.max(0.25, Math.min(5, Number(fitZ.toFixed(2)))));
  }, [viewport]);

  // ---------- Menu actions ----------
  const renameTemplate = useCallback(async () => {
    const t = templateQ.data;
    if (!t) return;
    const name = window.prompt("Rename template", t.template_name);
    if (!name || name.trim() === t.template_name) return;
    const { error } = await supabase
      .from("label_templates")
      .update({ template_name: name.trim() })
      .eq("id", t.id);
    if (error) toast.error(error.message);
    else {
      toast.success("Template renamed");
      templateQ.refetch();
    }
  }, [templateQ]);

  const duplicateTemplate = useCallback(async () => {
    const t = templateQ.data;
    if (!t || !userId) return;
    const { data: codeRes } = await supabase.rpc("next_template_code", { _user_id: userId });
    const payload = {
      user_id: userId,
      template_code: typeof codeRes === "string" ? codeRes : `${t.template_code}-COPY`,
      template_name: `${t.template_name} (Copy)`,
      description: t.description,
      linked_product_category: t.linked_product_category,
      label_width_mm: t.label_width_mm,
      label_height_mm: t.label_height_mm,
      orientation: t.orientation,
      status: "draft" as const,
    };
    const { data: inserted, error } = await supabase
      .from("label_templates").insert(payload).select("id").single();
    if (error) { toast.error(error.message); return; }
    // copy objects
    const objs = store.getState().objects;
    if (objs.length && inserted?.id) {
      const rows = objs.map((o) => ({
        template_id: inserted.id,
        user_id: userId,
        object_type: o.type,
        x_mm: o.x, y_mm: o.y, width_mm: o.w, height_mm: o.h,
        rotation: Math.round(o.rotation),
        layer_order: o.layer,
        locked: o.locked, visible: o.visible, opacity: o.opacity,
        properties: { ...o.props, __name: o.name, __groupId: o.groupId ?? null },
      }));
      await supabase.from("template_objects").insert(rows as any);
    }
    toast.success("Template duplicated");
    if (inserted?.id) navigate({ to: "/designer/$templateId", params: { templateId: inserted.id } });
  }, [templateQ.data, userId, store, navigate]);

  const saveAs = useCallback(async () => {
    // Save current first, then duplicate.
    await doSave(true);
    await duplicateTemplate();
  }, [doSave, duplicateTemplate]);

  const exportTemplate = useCallback(() => {
    const t = templateQ.data;
    if (!t) return;
    const objs = store.getState().objects;
    const payload = {
      version: 1,
      template: {
        template_name: t.template_name,
        template_code: t.template_code,
        description: t.description,
        label_width_mm: t.label_width_mm,
        label_height_mm: t.label_height_mm,
        orientation: t.orientation,
        status: t.status,
      },
      objects: objs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${t.template_name.replace(/[^\w\-]+/g, "_")}.labelforge.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Template exported");
  }, [templateQ.data, store]);

  const importTemplate = useCallback(() => importRef.current?.click(), []);

  const handleImportFile = useCallback(
    async (file: File) => {
      try {
        const txt = await file.text();
        const parsed = JSON.parse(txt);
        const objs = Array.isArray(parsed?.objects) ? (parsed.objects as DesignObject[]) : null;
        if (!objs) throw new Error("Invalid template file");
        const st = store.getState();
        st.commit();
        const remap = objs.map((o) => ({ ...o, id: crypto.randomUUID() }));
        st.init(remap, st.canvasW, st.canvasH);
        st.commit();
        toast.success(`Imported ${remap.length} objects — remember to Save`);
      } catch (e: any) {
        toast.error(e.message || "Failed to import");
      }
    },
    [store],
  );

  const insertAtCenter = useCallback(
    (type: ObjectType, opts?: { propsOverride?: Record<string, unknown>; name?: string }) => {
      store.getState().insertObject(type, undefined, undefined, opts?.propsOverride, opts?.name);
    },
    [store],
  );

  const insertDynamic = useCallback(
    (fieldKey: string) => {
      const f = DYNAMIC_FIELDS.find((x) => x.key === fieldKey);
      const token = f?.token ?? `#${fieldKey.toUpperCase()}#`;
      store.getState().insertObject(
        "dynamic",
        undefined,
        undefined,
        { text: token, field: fieldKey },
        f?.label ?? fieldKey,
      );
    },
    [store],
  );

  const findObject = useCallback(() => {
    const q = window.prompt("Find object by name or text");
    if (!q) return;
    const n = store.getState().findAndSelect(q);
    if (n) toast.success(`Selected ${n} object${n > 1 ? "s" : ""}`);
    else toast("No objects matched");
  }, [store]);

  const replaceDynamic = useCallback(() => {
    const from = window.prompt("Replace dynamic field FROM (e.g. #MODEL_NAME#)");
    if (!from) return;
    const to = window.prompt("Replace WITH (e.g. #PRODUCT_CODE#)");
    if (!to) return;
    const m = to.match(/^#([A-Z0-9_]+)#$/i);
    const field = m ? m[1].toLowerCase() : undefined;
    const changed = store.getState().replaceDynamicField(from, to, field);
    toast.success(`Replaced in ${changed} object${changed === 1 ? "" : "s"}`);
  }, [store]);

  const lockToggle = useCallback(() => {
    const s = store.getState();
    s.selectedIds.forEach((id) => s.toggleLock(id));
  }, [store]);

  const hideToggle = useCallback(() => {
    const s = store.getState();
    s.selectedIds.forEach((id) => s.toggleVisible(id));
  }, [store]);

  const menu: MenuActions = useMemo(
    () => ({
      onNew: () => navigate({ to: "/templates" }),
      onOpen: () => navigate({ to: "/templates" }),
      onSaveAs: saveAs,
      onRename: renameTemplate,
      onDuplicateTemplate: duplicateTemplate,
      onExportTemplate: exportTemplate,
      onImportTemplate: importTemplate,
      onTemplateProperties: () => setPropsOpen(true),
      recent: recent.filter((r) => r.id !== templateId),
      onOpenRecent: (id) => navigate({ to: "/designer/$templateId", params: { templateId: id } }),
      onClose: () => navigate({ to: "/templates" }),
      onExit: () => navigate({ to: "/templates" }),
      onCut: () => store.getState().cut(),
      onSelectAll: () => store.getState().selectAll(),
      onFind: findObject,
      onReplaceDynamicField: replaceDynamic,
      onPreferences: () => navigate({ to: "/settings" }),
      onZoom100: () => setZoom(1),
      onFitLabel: zoomToFit,
      showRulers, onToggleRulers: setShowRulers,
      showGuides, onToggleGuides: setShowGuides,
      showProperties, onToggleProperties: setShowProperties,
      showLayers, onToggleLayers: setShowLayers,
      showStatusBar, onToggleStatusBar: setShowStatusBar,
      onInsert: insertAtCenter,
      onInsertDynamic: insertDynamic,
      onSelectProduct: () => setProductDialogOpen(true),
      onRefreshProduct: refreshProduct,
      onClearProduct: () => { applyProduct(null); toast("Product cleared"); },
      onManageFields: () => navigate({ to: "/products" }),
      activeProductLabel: activeProduct
        ? `${activeProduct.product_code} · ${activeProduct.model_name}`
        : null,
      onBringForward: () => store.getState().bringForward(),
      onSendBackward: () => store.getState().sendBackward(),
      onBringToFront: () => store.getState().bringToFront(),
      onSendToBack: () => store.getState().sendToBack(),
      onLockToggle: lockToggle,
      onHideToggle: hideToggle,
      onRotate: (deg) => store.getState().setRotationAll(deg),
    }),
    [
      navigate, saveAs, renameTemplate, duplicateTemplate, exportTemplate, importTemplate,
      recent, templateId, findObject, replaceDynamic, zoomToFit, insertAtCenter, insertDynamic,
      lockToggle, hideToggle, store,
      showRulers, showGuides, showProperties, showLayers, showStatusBar,
      activeProduct, refreshProduct, applyProduct,
    ],
  );

  // Keyboard shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const inField = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable;
      const meta = e.ctrlKey || e.metaKey;

      if (meta && e.key.toLowerCase() === "s" && e.shiftKey) { e.preventDefault(); saveAs(); return; }
      if (meta && e.key.toLowerCase() === "s") { e.preventDefault(); doSave(); return; }
      if (meta && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); store.getState().undo(); return; }
      if (meta && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))) {
        e.preventDefault(); store.getState().redo(); return;
      }
      if (meta && e.key.toLowerCase() === "n") { e.preventDefault(); navigate({ to: "/templates" }); return; }
      if (meta && e.key.toLowerCase() === "o") { e.preventDefault(); navigate({ to: "/templates" }); return; }
      if (meta && e.key.toLowerCase() === "f") { e.preventDefault(); findObject(); return; }
      if (inField) return;
      if (meta && e.shiftKey && e.key.toLowerCase() === "g") { e.preventDefault(); store.getState().ungroup(); return; }
      if (meta && e.key.toLowerCase() === "g") { e.preventDefault(); store.getState().group(); return; }
      if (meta && e.key.toLowerCase() === "a") { e.preventDefault(); store.getState().selectAll(); return; }
      if (meta && e.key.toLowerCase() === "x") { e.preventDefault(); store.getState().cut(); return; }
      if (meta && e.key.toLowerCase() === "c") { e.preventDefault(); store.getState().copy(); return; }
      if (meta && e.key.toLowerCase() === "v") { e.preventDefault(); store.getState().paste(); return; }
      if (meta && e.key.toLowerCase() === "d") { e.preventDefault(); store.getState().duplicateSelected(); return; }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (store.getState().selectedIds.length) {
          e.preventDefault();
          store.getState().deleteSelected();
        }
        return;
      }
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
        if (!store.getState().selectedIds.length) return;
        e.preventDefault();
        if (e.altKey) {
          const mode = alignToCanvas ? "canvas" : "first";
          if (e.key === "ArrowLeft") store.getState().align("left", mode);
          else if (e.key === "ArrowRight") store.getState().align("right", mode);
          else if (e.key === "ArrowUp") store.getState().align("top", mode);
          else store.getState().align("bottom", mode);
          return;
        }
        const step = e.shiftKey ? 10 : 1;
        const mmStep = step / BASE_PX_PER_MM;
        const dx = e.key === "ArrowLeft" ? -mmStep : e.key === "ArrowRight" ? mmStep : 0;
        const dy = e.key === "ArrowUp" ? -mmStep : e.key === "ArrowDown" ? mmStep : 0;
        store.getState().commit();
        store.getState().moveSelected(dx, dy);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doSave, saveAs, findObject, store, navigate, alignToCanvas]);

  // Warn on unload if dirty
  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (dirty) { e.preventDefault(); e.returnValue = ""; }
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  if (templateQ.isLoading || objectsQ.isLoading) {
    return <div className="p-8 text-sm text-muted-foreground">Loading template…</div>;
  }

  if (templateQ.isError || !templateQ.data) {
    return (
      <div className="p-8 max-w-lg mx-auto">
        <Card>
          <CardContent className="p-6 text-center space-y-3">
            <AlertTriangle className="h-10 w-10 text-amber-500 mx-auto" />
            <div className="text-lg font-semibold">Template not found</div>
            <p className="text-sm text-muted-foreground">
              The template you're trying to open doesn't exist or was deleted.
            </p>
            <Button onClick={() => navigate({ to: "/templates" })}>
              <ArrowLeft className="h-4 w-4 mr-2" /> Back to Templates
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const t = templateQ.data;
  const widthMm = Number(t.label_width_mm);
  const heightMm = Number(t.label_height_mm);
  const propertyPanelVisible = showProperties || showLayers;

  return (
    <div className="h-[calc(100vh-104px)] flex flex-col bg-slate-100">
      <input
        ref={importRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportFile(f);
          e.target.value = "";
        }}
      />
      <Ribbon
        zoom={zoom}
        onZoomIn={() => zoomStep(1)}
        onZoomOut={() => zoomStep(-1)}
        onZoomReset={() => setZoom(1)}
        onZoomFit={zoomToFit}
        onZoomSelection={zoomToSelection}
        grid={grid}
        snap={snap}
        onToggleGrid={setGrid}
        onToggleSnap={setSnap}
        onBack={() => navigate({ to: "/templates" })}
        onSave={() => doSave()}
        onUndo={() => store.getState().undo()}
        onRedo={() => store.getState().redo()}
        onCopy={() => store.getState().copy()}
        onPaste={() => store.getState().paste()}
        onDelete={() => store.getState().deleteSelected()}
        onAlign={(e) => store.getState().align(e, alignToCanvas ? "canvas" : "first")}
        onDistribute={(a) => store.getState().distribute(a)}
        onGroup={() => store.getState().group()}
        onUngroup={() => store.getState().ungroup()}
        onCopyStyle={() => store.getState().copyStyle()}
        onPasteStyle={() => store.getState().pasteStyle()}
        onDuplicate={() => store.getState().duplicateSelected()}
        saving={saving}
        dirty={dirty}
        menu={menu}
        selectionCount={selectionCount}
        hasStyleClipboard={hasStyleClipboard}
        alignToCanvas={alignToCanvas}
        onToggleAlignToCanvas={setAlignToCanvas}
      />
      <ProductHeaderBar
        product={activeProduct}
        onSelect={() => setProductDialogOpen(true)}
        onClear={() => { applyProduct(null); }}
      />
      <div className="flex-1 min-h-0 flex">
        <Toolbox active={tool} onSelect={setTool} />
        <DesignerCanvas
          widthMm={widthMm}
          heightMm={heightMm}
          orientation={t.orientation}
          zoom={zoom}
          grid={grid}
          snap={snap}
          templateName={t.template_name}
          tool={tool}
          onToolReset={() => setTool("pointer")}
          onMouseMoveMm={setMouse}
          onZoomStep={zoomStep}
          onViewportChange={setViewport}
          showRulers={showRulers}
          showGuides={showGuides}
        />
        {propertyPanelVisible && (
          <PropertyPanel />
        )}
      </div>
      {showStatusBar && (
        <StatusBar
          templateName={t.template_name}
          widthMm={widthMm}
          heightMm={heightMm}
          zoom={zoom}
          mouse={mouse}
          snap={snap}
          grid={grid}
        />
      )}

      {userId && (
        <ProductSelectDialog
          open={productDialogOpen}
          onOpenChange={setProductDialogOpen}
          userId={userId}
          onSelect={(p) => applyProduct(p)}
        />
      )}

      {userId && (
        <TemplateFormDialog
          open={propsOpen}
          onOpenChange={setPropsOpen}
          mode="edit"
          userId={userId}
          initial={t as TemplateRow}
          onSaved={() => { setPropsOpen(false); templateQ.refetch(); }}
        />
      )}
    </div>
  );
}

function ProductHeaderBar({
  product,
  onSelect,
  onClear,
}: {
  product: BoundProduct | null;
  onSelect: () => void;
  onClear: () => void;
}) {
  if (!product) {
    return (
      <div className="border-b border-slate-200 bg-amber-50 px-3 py-1.5 flex items-center justify-between text-xs">
        <span className="text-amber-900">
          No product selected — dynamic fields show sample data.
        </span>
        <button
          onClick={onSelect}
          className="px-2 py-1 text-[11px] rounded bg-white border border-amber-300 hover:bg-amber-100 font-medium"
        >
          Select Product
        </button>
      </div>
    );
  }
  return (
    <div className="border-b border-slate-200 bg-slate-50 px-3 py-1.5 flex items-center gap-3 text-xs">
      <span className="text-[10px] uppercase tracking-wide text-slate-500">Product</span>
      <span className="font-mono font-semibold text-slate-900">{product.product_code}</span>
      <span className="text-slate-700">{product.model_name}</span>
      {product.color && <span className="text-slate-500">· {product.color}</span>}
      {product.size && <span className="text-slate-500">· {product.size}</span>}
      <span className="ml-2 text-slate-900 font-semibold">
        ₹{Number(product.mrp).toLocaleString("en-IN")}
      </span>
      <span className="font-mono text-[10px] text-slate-500 truncate">{product.barcode}</span>
      <div className="ml-auto flex items-center gap-1">
        <button
          onClick={onSelect}
          className="px-2 py-1 text-[11px] rounded hover:bg-slate-200"
        >
          Change
        </button>
        <button
          onClick={onClear}
          className="px-2 py-1 text-[11px] rounded hover:bg-slate-200 text-slate-600"
        >
          Clear
        </button>
      </div>
    </div>
  );
}
