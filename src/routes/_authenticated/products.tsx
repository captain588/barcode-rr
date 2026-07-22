import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/app/coming-soon";
import { Package } from "lucide-react";

export const Route = createFileRoute("/_authenticated/products")({
  component: () => (
    <ComingSoon
      icon={Package}
      title="Products"
      build="Build 02"
      description="Manage the master product catalog that powers label templates and print jobs."
    />
  ),
  head: () => ({ meta: [{ title: "Products — LabelForge" }] }),
});
