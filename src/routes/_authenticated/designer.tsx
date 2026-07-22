import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/app/coming-soon";
import { PenTool } from "lucide-react";

export const Route = createFileRoute("/_authenticated/designer")({
  component: () => (
    <ComingSoon
      icon={PenTool}
      title="Label Designer"
      build="Build 03"
      description="Drag-and-drop designer for creating label templates with barcodes, text and images."
    />
  ),
  head: () => ({ meta: [{ title: "Label Designer — LabelForge" }] }),
});
