import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/app/coming-soon";
import { Settings } from "lucide-react";

export const Route = createFileRoute("/_authenticated/settings")({
  component: () => (
    <ComingSoon
      icon={Settings}
      title="Settings"
      build="a later build"
      description="Configure company name, logo, theme, timezone and date format. Foundation is in place — the UI arrives in a later build."
    />
  ),
  head: () => ({ meta: [{ title: "Settings — LabelForge" }] }),
});
