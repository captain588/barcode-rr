import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, AlertTriangle } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Ribbon } from "@/components/designer/Ribbon";
import { Toolbox, type ToolId } from "@/components/designer/Toolbox";
import { DesignerCanvas } from "@/components/designer/DesignerCanvas";
import { PropertyPanel } from "@/components/designer/PropertyPanel";
import { StatusBar } from "@/components/designer/StatusBar";

export const Route = createFileRoute("/_authenticated/designer/$templateId")({
  component: DesignerPage,
  head: () => ({
    meta: [
      { title: "Label Designer — LabelForge" },
      {
        name: "description",
        content: "Visual label designer workspace for the selected template.",
      },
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

  const templateQ = useQuery({
    queryKey: ["label_template", templateId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("label_templates")
        .select("*")
        .eq("id", templateId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (templateQ.isLoading) {
    return (
      <div className="p-8 text-sm text-muted-foreground">Loading template…</div>
    );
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
      />
      <div className="flex-1 min-h-0 flex">
        <Toolbox active={tool} onSelect={setTool} />
        <DesignerCanvas
          widthMm={widthMm}
          heightMm={heightMm}
          orientation={t.orientation}
          zoom={zoom}
          grid={grid}
          templateName={t.template_name}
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
