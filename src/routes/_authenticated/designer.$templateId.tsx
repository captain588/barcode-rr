import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, PenTool, FileStack, AlertTriangle } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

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

function DesignerPage() {
  const { templateId } = Route.useParams();
  const navigate = useNavigate();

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

  return (
    <div className="h-full flex flex-col">
      <div className="border-b border-slate-200 bg-white px-4 py-2 flex items-center gap-3">
        <Button asChild size="sm" variant="ghost">
          <Link to="/templates">
            <ArrowLeft className="h-4 w-4 mr-1.5" /> Templates
          </Link>
        </Button>
        <div className="h-6 w-px bg-slate-200" />
        <PenTool className="h-4 w-4 text-primary" />
        <div className="leading-tight">
          <div className="text-sm font-semibold">{t.template_name}</div>
          <div className="text-[10px] font-mono text-muted-foreground">
            {t.template_code} · {Number(t.label_width_mm)} ×{" "}
            {Number(t.label_height_mm)} mm · {t.orientation}
          </div>
        </div>
        <Badge variant="outline" className="ml-auto">
          Designer coming in Build 04
        </Badge>
      </div>

      <div className="flex-1 flex items-center justify-center bg-slate-100 p-6">
        <Card className="max-w-md">
          <CardContent className="p-6 text-center space-y-3">
            <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
              <FileStack className="h-7 w-7 text-primary" />
            </div>
            <div className="text-lg font-semibold">Template ready to design</div>
            <p className="text-sm text-muted-foreground">
              The visual drag-and-drop workspace (canvas, text, barcodes, QR,
              images, printing) is the next build. Template metadata and size
              are already saved and will be loaded here.
            </p>
            <div className="text-xs text-muted-foreground pt-2">
              Template ID: <span className="font-mono">{t.id}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
