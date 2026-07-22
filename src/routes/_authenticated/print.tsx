import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/app/coming-soon";
import { Printer } from "lucide-react";

export const Route = createFileRoute("/_authenticated/print")({
  component: () => (
    <ComingSoon
      icon={Printer}
      title="Print"
      build="Build 04"
      description="Fast print workflow — pick a product, pick a template, and send labels in a couple of clicks."
    />
  ),
  head: () => ({ meta: [{ title: "Print — LabelForge" }] }),
});
