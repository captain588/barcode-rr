import { useEffect, useState, useCallback } from "react";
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

const ZOOM_LEVELS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8];

function DesignerPage() {
  const { templateId } = Route.useParams();
  const navigate = useNavigate();

  const [tool, setTool] = useState<ToolId>("pointer");
  const [zoom, setZoom] = useState(2);
  const [grid, setGrid] = useState(true);
  const [snap, setSnap] = useState(true);
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null);
  const [saving, setSaving] = useState(false);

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

  // Initialize store when data loads
  useEffect(() => {
    if (!templateQ.data || !objectsQ.data) return;
    const t = templateQ.data;
    const [w, h] =
      t.orientation === "portrait" && Number(t.label_width_mm) > Number(t.label_height_mm)
        ? [Number(t.label_height_mm), Number(t.label_width_mm)]
        : [Number(t.label_width_mm), Number(t.label_height_mm)];
    const objs: DesignObject[] = objectsQ.data.map((r: any) => ({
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
      props: r.properties || {},
    }));
    store.getState().init(objs, w, h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateQ.data?.id, objectsQ.data]);

  const doSave = useCallback(async () => {
    const t = templateQ.data;
    if (!t) return;
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const userId = u.user?.id;
      if (!userId) throw new Error("Not signed in");
      const objs = store.getState().objects;
      // Wipe & re-insert for simplicity + integrity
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
          properties: o.props,
        }));
        const { error: insErr } = await supabase.from("template_objects").insert(rows as any);
        if (insErr) throw insErr;
      }
      store.getState().markClean();
      toast.success("Design saved");
    } catch (e: any) {
      toast.error(e.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  }, [templateQ.data, templateId, store]);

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
        const mmStep = step / 3.7795; // convert px step to mm approx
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

  const zoomStep = (dir: 1 | -1) => {
    const idx = ZOOM_LEVELS.findIndex((z) => Math.abs(z - zoom) < 0.001);
    const cur = idx === -1 ? ZOOM_LEVELS.findIndex((z) => z >= zoom) : idx;
    const next = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, cur + dir));
    setZoom(ZOOM_LEVELS[next]);
  };

  return (
    <div className="h-[calc(100vh-104px)] flex flex-col bg-slate-100">
      <Ribbon
        zoom={zoom}
        onZoomIn={() => zoomStep(1)}
        onZoomOut={() => zoomStep(-1)}
        onZoomReset={() => setZoom(1)}
        grid={grid}
        snap={snap}
        onToggleGrid={setGrid}
        onToggleSnap={setSnap}
        onBack={() => navigate({ to: "/templates" })}
        onSave={doSave}
        onUndo={() => store.getState().undo()}
        onRedo={() => store.getState().redo()}
        onCopy={() => store.getState().copy()}
        onPaste={() => store.getState().paste()}
        onDelete={() => store.getState().deleteSelected()}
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
