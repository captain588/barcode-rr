import { createFileRoute, Link } from "@tanstack/react-router";
import { Crosshair, Settings as SettingsIcon } from "lucide-react";

export const Route = createFileRoute("/_authenticated/settings")({
  component: SettingsIndex,
  head: () => ({
    meta: [
      { title: "Settings — LabelForge" },
      { name: "description", content: "Configure printers, alignment, and workspace preferences." },
    ],
  }),
});

function SettingsIndex() {
  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <SettingsIcon className="h-6 w-6" />
        <h1 className="text-2xl font-semibold">Settings</h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          to="/settings/print-alignment"
          className="block rounded-lg border bg-white p-5 hover:border-primary hover:shadow-sm transition"
        >
          <div className="flex items-center gap-3 mb-2">
            <div className="h-9 w-9 rounded-md bg-primary/10 flex items-center justify-center">
              <Crosshair className="h-5 w-5 text-primary" />
            </div>
            <div className="font-medium">Print Alignment</div>
          </div>
          <p className="text-sm text-muted-foreground">
            Manually align every label on a sheet for each printer. Applied as the final layer
            before PDF generation — the Label Sheet Master and templates are never changed.
          </p>
        </Link>
      </div>
    </div>
  );
}
