import { useEffect, useRef, useState, useCallback } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Ribbon } from "@/components/designer/Ribbon";
import { Toolbox, type ToolId } from "@/components/designer/Toolbox";
import { DesignerCanvas } from "@/components/designer/DesignerCanvas";
import { PropertyPanel } from "@/components/designer/PropertyPanel";
import { StatusBar } from "@/components/designer/StatusBar";
import { useDesigner } from "@/components/designer/store";
import type { DesignObject } from "@/components/designer/types";

export const Route = createFileRoute("/_authenticated/designer/$templateId")({
  component: DesignerPage,
  head: () => ({
    meta: [
      { title: "Label Designer — LabelForge" },
      { name: "description", content: "Visual label designer workspace for the selected template." },
    ],
  }),
});

const ZOOM_LEVELS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 5];
const BASE_PX_PER_MM = 3.7795;
const AUTOSAVE_MS = 30_000;

function backupKey(id: string) {
  return `designer:backup:${id}`;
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

  const store = useDesigner;
  const dirty = useDesigner((s) => s.dirty);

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

  // Initialize store when data loads (with optional crash-backup restore prompt)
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

    // Crash recovery
    try {
      const raw = localStorage.getItem(backupKey(templateId));
      if (raw) {
        const backup = JSON.parse(raw) as { ts: number; objects: DesignObject[]; remoteUpdatedAt?: string };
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
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateQ.data?.id, objectsQ.data]);

  // Local backup snapshot (throttled)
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
        } catch {
          /* quota */
        }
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
        const userId = u.user?.id;
        if (!userId) throw new Error("Not signed in");
        const objs = store.getState().objects;
        const { error: delErr } = await supabase
          .from("template_objects").delete().eq("template_id", templateId);
        if (delErr) throw delErr;
        if (objs.length) {
          const rows = objs.map((o) => ({
            id: o.id,
            template_id: templateId,
            user_id: userId,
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

  // Autosave every 30s when dirty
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

  // Keyboard shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const inField = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable;
      const meta = e.ctrlKey || e.metaKey;

      if (meta && e.key.toLowerCase() === "s") {
        e.preventDefault();
        doSave();
        return;
      }
      if (meta && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        store.getState().undo();
        return;
      }
      if (meta && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))) {
        e.preventDefault();
        store.getState().redo();
        return;
      }
      if (inField) return;
      if (meta && e.shiftKey && e.key.toLowerCase() === "g") {
        e.preventDefault();
        store.getState().ungroup();
        return;
      }
      if (meta && e.key.toLowerCase() === "g") {
        e.preventDefault();
        store.getState().group();
        return;
      }
      if (meta && e.key.toLowerCase() === "a") { e.preventDefault(); store.getState().selectAll(); return; }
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
  }, [doSave, store]);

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

  return (
    <div className="h-[calc(100vh-104px)] flex flex-col bg-slate-100">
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
        onAlign={(e) => store.getState().align(e)}
        onDistribute={(a) => store.getState().distribute(a)}
        onGroup={() => store.getState().group()}
        onUngroup={() => store.getState().ungroup()}
        onCopyStyle={() => store.getState().copyStyle()}
        onPasteStyle={() => store.getState().pasteStyle()}
        saving={saving}
        dirty={dirty}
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
        />
        <PropertyPanel />
      </div>
      <StatusBar
        templateName={t.template_name}
        widthMm={widthMm}
        heightMm={heightMm}
        zoom={zoom}
        mouse={mouse}
        snap={snap}
        grid={grid}
      />
    </div>
  );
}
