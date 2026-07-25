import { createFileRoute } from "@tanstack/react-router";
import { Settings as SettingsIcon } from "lucide-react";

export const Route = createFileRoute("/_authenticated/settings")({
  component: SettingsIndex,
  head: () => ({
    meta: [
      { title: "Settings — ROVE LABEL" },
      { name: "description", content: "Workspace preferences." },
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
      <p className="text-sm text-muted-foreground">
        Workspace preferences will appear here.
      </p>
    </div>
  );
}
