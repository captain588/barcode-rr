// Printer Compensation Editor.
//
// Applies a printer-specific hardware origin shift (in mm) that is added to
// every label origin at PDF generation time — BEFORE alignment (sheet/row/
// column/label) offsets. Sheet geometry, template coordinates, barcodes,
// and the grid engine are never modified. The on-screen live preview
// re-generates the same test PDF via the same pipeline so preview and
// physical output are pixel-identical.

import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Copy,
  Download,
  FileUp,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { PdfJsViewer } from "@/components/print/PdfJsViewer";
import {
  generatePrinterCompensationTestPdf,
  type PdfSheet,
} from "@/lib/pdf-engine";
import {
  listCompensationProfiles,
  type CompensationProfile,
} from "@/lib/printer-compensation";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/printer-compensation")({
  head: () => ({
    meta: [
      { title: "Printer Compensation — LabelForge" },
      {
        name: "description",
        content:
          "Hardware origin compensation for physical printers. Adjusts every label's print position without modifying label design or sheet geometry.",
      },
      { property: "og:title", content: "Printer Compensation — LabelForge" },
      {
        property: "og:description",
        content:
          "Compensate for a printer's hardware origin drift with millimetre precision.",
      },
    ],
  }),
  component: PrinterCompensationPage,
});

const RANGE_MM = 20;
const MIN_MM = -RANGE_MM;
const MAX_MM = RANGE_MM;

const A4: PdfSheet = {
  sheet_name: "A4",
  paper_size: "A4",
  paper_width_mm: 210,
  paper_height_mm: 297,
  rows: 1,
  columns: 1,
  label_width_mm: 210,
  label_height_mm: 297,
  h_gap_mm: 0,
  v_gap_mm: 0,
  left_margin_mm: 0,
  top_margin_mm: 0,
};

function clamp(n: number) {
  if (!Number.isFinite(n)) return 0;
  return Math.min(MAX_MM, Math.max(MIN_MM, Math.round(n * 1000) / 1000));
}

function PrinterCompensationPage() {
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [xMm, setXMm] = useState(0);
  const [yMm, setYMm] = useState(0);
  const [isDefault, setIsDefault] = useState(false);
  const [dirty, setDirty] = useState(false);

  const profilesQ = useQuery({
    queryKey: ["printer-compensation-profiles"],
    queryFn: listCompensationProfiles,
  });

  const profiles = profilesQ.data ?? [];
  const selected = useMemo(
    () => profiles.find((p) => p.id === selectedId) ?? null,
    [profiles, selectedId],
  );

  // Auto-select the default profile the first time the list loads.
  useEffect(() => {
    if (selectedId || profiles.length === 0) return;
    const def = profiles.find((p) => p.is_default) ?? profiles[0];
    if (def) selectProfile(def);
     
  }, [profiles, selectedId]);

  function selectProfile(p: CompensationProfile) {
    setSelectedId(p.id);
    setName(p.name);
    setNotes(p.notes ?? "");
    setXMm(Number(p.h_offset_mm) || 0);
    setYMm(Number(p.v_offset_mm) || 0);
    setIsDefault(!!p.is_default);
    setDirty(false);
  }

  function resetForm() {
    if (selected) selectProfile(selected);
    else {
      setName("");
      setNotes("");
      setXMm(0);
      setYMm(0);
      setIsDefault(false);
      setDirty(false);
    }
  }

  // ----- Mutations -----

  const createMut = useMutation({
    mutationFn: async (payload: {
      name: string;
      xMm: number;
      yMm: number;
      isDefault: boolean;
      notes: string;
    }) => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) throw new Error("Not signed in");
      if (payload.isDefault) {
        await supabase
          .from("printer_compensation_profiles")
          .update({ is_default: false } as any)
          .eq("is_default", true);
      }
      const { data, error } = await supabase
        .from("printer_compensation_profiles")
        .insert({
          user_id: uid,
          name: payload.name,
          h_offset_mm: clamp(payload.xMm),
          v_offset_mm: clamp(payload.yMm),
          is_default: payload.isDefault,
          notes: payload.notes || null,
        } as any)
        .select("*")
        .single();
      if (error) throw error;
      return data as unknown as CompensationProfile;
    },
    onSuccess: (row) => {
      toast.success(`Created "${row.name}"`);
      qc.invalidateQueries({ queryKey: ["printer-compensation-profiles"] });
      selectProfile(row);
    },
    onError: (e: any) => toast.error(e?.message ?? "Create failed"),
  });

  const saveMut = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error("No profile selected");
      if (isDefault && !selected.is_default) {
        await supabase
          .from("printer_compensation_profiles")
          .update({ is_default: false } as any)
          .eq("is_default", true);
      }
      const { error } = await supabase
        .from("printer_compensation_profiles")
        .update({
          name: name.trim() || selected.name,
          h_offset_mm: clamp(xMm),
          v_offset_mm: clamp(yMm),
          is_default: isDefault,
          notes: notes || null,
        } as any)
        .eq("id", selected.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Saved");
      setDirty(false);
      qc.invalidateQueries({ queryKey: ["printer-compensation-profiles"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Save failed"),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("printer_compensation_profiles")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Deleted");
      setSelectedId(null);
      qc.invalidateQueries({ queryKey: ["printer-compensation-profiles"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Delete failed"),
  });

  const setDefaultMut = useMutation({
    mutationFn: async (id: string) => {
      await supabase
        .from("printer_compensation_profiles")
        .update({ is_default: false } as any)
        .eq("is_default", true);
      const { error } = await supabase
        .from("printer_compensation_profiles")
        .update({ is_default: true } as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Set as default");
      qc.invalidateQueries({ queryKey: ["printer-compensation-profiles"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to set default"),
  });

  // ----- Live preview PDF (regenerates on every offset change) -----

  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  useEffect(() => {
    // Same pipeline that will actually print — the test page uses
    // generatePrinterCompensationTestPdf which mirrors the exact hardware
    // shift added by generateLabelSheetPdf during real printing.
    const doc = generatePrinterCompensationTestPdf(A4, {
      xMm: clamp(xMm),
      yMm: clamp(yMm),
    });
    const raw = doc.output("blob") as Blob;
    const blob =
      raw.type === "application/pdf"
        ? raw
        : new Blob([raw], { type: "application/pdf" });
    setPreviewBlob(blob);
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, [xMm, yMm]);

  function nudge(dx: number, dy: number) {
    setXMm((v) => clamp(v + dx));
    setYMm((v) => clamp(v + dy));
    setDirty(true);
  }

  // ----- Test print (opens a new tab with the same PDF) -----
  function testPrint() {
    if (!previewBlob) return;
    const url = URL.createObjectURL(previewBlob);
    const w = window.open(url, "_blank", "noopener,noreferrer");
    if (!w) {
      const a = document.createElement("a");
      a.href = url;
      a.download = `printer-compensation-test.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    toast.success("Test sheet ready — print at 100% actual size.");
  }

  function download() {
    if (!previewBlob) return;
    const url = URL.createObjectURL(previewBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `printer-compensation-test.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // ----- Import / Export -----

  function exportSelected() {
    if (!selected) return;
    const payload = {
      version: 1,
      kind: "printer-compensation-profile",
      name: selected.name,
      h_offset_mm: Number(selected.h_offset_mm),
      v_offset_mm: Number(selected.v_offset_mm),
      notes: selected.notes,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${selected.name.replace(/[^a-z0-9-_]+/gi, "_")}.compensation.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const fileRef = useRef<HTMLInputElement>(null);
  async function importFromFile(file: File) {
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      if (payload?.kind !== "printer-compensation-profile") {
        throw new Error("Not a compensation profile file");
      }
      await createMut.mutateAsync({
        name: String(payload.name || file.name),
        xMm: Number(payload.h_offset_mm) || 0,
        yMm: Number(payload.v_offset_mm) || 0,
        isDefault: false,
        notes: payload.notes || "",
      });
    } catch (e: any) {
      toast.error(e?.message ?? "Import failed");
    }
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="h-14 shrink-0 border-b border-slate-200 bg-white flex items-center px-4 gap-3">
        <div>
          <div className="text-sm font-semibold">Printer Compensation</div>
          <div className="text-[11px] text-muted-foreground">
            Hardware origin shift · applied to every label · never modifies sheet geometry
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              createMut.mutate({
                name: `Printer ${profiles.length + 1}`,
                xMm: 0,
                yMm: 0,
                isDefault: profiles.length === 0,
                notes: "",
              })
            }
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" /> New Profile
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importFromFile(f);
              e.target.value = "";
            }}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => fileRef.current?.click()}
            className="gap-1.5"
          >
            <FileUp className="h-4 w-4" /> Import
          </Button>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[280px_1fr_360px]">
        {/* Left — profiles list */}
        <aside className="border-r border-slate-200 bg-white overflow-y-auto">
          <div className="p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
              Profiles
            </div>
            {profilesQ.isLoading && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
              </div>
            )}
            {!profilesQ.isLoading && profiles.length === 0 && (
              <div className="text-xs text-muted-foreground">
                No profiles yet. Click <b>New Profile</b> to create one for each printer.
              </div>
            )}
            <div className="space-y-1">
              {profiles.map((p) => (
                <button
                  key={p.id}
                  onClick={() => selectProfile(p)}
                  className={cn(
                    "w-full text-left px-2.5 py-2 rounded-md border transition-colors",
                    p.id === selectedId
                      ? "border-primary bg-primary/5"
                      : "border-transparent hover:bg-slate-50",
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium truncate">{p.name}</span>
                    {p.is_default && (
                      <Badge variant="outline" className="h-4 px-1 text-[9px] gap-0.5">
                        <Star className="h-2.5 w-2.5 fill-current" /> Default
                      </Badge>
                    )}
                  </div>
                  <div className="text-[11px] text-muted-foreground font-mono">
                    X {Number(p.h_offset_mm).toFixed(2)} mm · Y{" "}
                    {Number(p.v_offset_mm).toFixed(2)} mm
                  </div>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Center — live preview */}
        <section className="min-w-0 flex flex-col bg-slate-100">
          <div className="h-10 shrink-0 border-b border-slate-200 bg-white flex items-center px-3 gap-2 text-xs">
            <span className="font-medium">Live Preview</span>
            <span className="text-muted-foreground">
              A4 · same pipeline as generated PDF
            </span>
            <div className="ml-auto flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={download}
                className="h-7 gap-1.5"
              >
                <Download className="h-3.5 w-3.5" /> Download PDF
              </Button>
              <Button
                size="sm"
                onClick={testPrint}
                className="h-7 gap-1.5"
                disabled={!previewBlob}
              >
                <Printer className="h-3.5 w-3.5" /> Test Print
              </Button>
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-auto p-4 flex items-start justify-center">
            {previewBlob ? (
              <div className="bg-white shadow-md">
                <PdfJsViewer blob={previewBlob} zoom="page-fit" />
              </div>
            ) : (
              <div className="text-xs text-muted-foreground">Preparing preview…</div>
            )}
          </div>
        </section>

        {/* Right — controls */}
        <aside className="border-l border-slate-200 bg-white overflow-y-auto">
          <div className="p-4 space-y-4">
            <div>
              <Label className="text-xs">Profile Name</Label>
              <Input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                }}
                placeholder="Canon LBP2900"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Hardware X Offset (mm)</Label>
                <Input
                  type="number"
                  step="0.1"
                  min={MIN_MM}
                  max={MAX_MM}
                  value={xMm}
                  onChange={(e) => {
                    setXMm(clamp(Number(e.target.value)));
                    setDirty(true);
                  }}
                />
              </div>
              <div>
                <Label className="text-xs">Hardware Y Offset (mm)</Label>
                <Input
                  type="number"
                  step="0.1"
                  min={MIN_MM}
                  max={MAX_MM}
                  value={yMm}
                  onChange={(e) => {
                    setYMm(clamp(Number(e.target.value)));
                    setDirty(true);
                  }}
                />
              </div>
            </div>
            <div className="text-[10px] text-muted-foreground -mt-2">
              Range: {MIN_MM} to +{MAX_MM} mm · decimal supported
            </div>

            {/* Directional nudge pad */}
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                Movement · Small 0.1 mm · Large 1 mm
              </div>
              <div className="grid grid-cols-3 gap-1.5 max-w-[220px]">
                <div />
                <NudgeBtn onClick={() => nudge(0, -0.1)} onBig={() => nudge(0, -1)} icon={<ArrowUp className="h-4 w-4" />} />
                <div />
                <NudgeBtn onClick={() => nudge(-0.1, 0)} onBig={() => nudge(-1, 0)} icon={<ArrowLeft className="h-4 w-4" />} />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8"
                  onClick={() => {
                    setXMm(0);
                    setYMm(0);
                    setDirty(true);
                  }}
                >
                  0
                </Button>
                <NudgeBtn onClick={() => nudge(0.1, 0)} onBig={() => nudge(1, 0)} icon={<ArrowRight className="h-4 w-4" />} />
                <div />
                <NudgeBtn onClick={() => nudge(0, 0.1)} onBig={() => nudge(0, 1)} icon={<ArrowDown className="h-4 w-4" />} />
                <div />
              </div>
              <div className="text-[10px] text-muted-foreground mt-1.5">
                Click for 0.1 mm · Shift-click for 1 mm
              </div>
            </div>

            <div>
              <Label className="text-xs">Notes</Label>
              <Textarea
                rows={2}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  setDirty(true);
                }}
                placeholder="e.g. Canon LBP2900 · A4 tray · 100% actual size"
              />
            </div>

            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => {
                  setIsDefault(e.target.checked);
                  setDirty(true);
                }}
              />
              Use as default for all printing
            </label>

            {/* Actions */}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Button
                onClick={() => saveMut.mutate()}
                disabled={!selected || !dirty || saveMut.isPending}
                className="gap-1.5"
                size="sm"
              >
                <Save className="h-4 w-4" /> Save
              </Button>
              <Button
                variant="outline"
                onClick={resetForm}
                disabled={!dirty}
                className="gap-1.5"
                size="sm"
              >
                <RotateCcw className="h-4 w-4" /> Reset
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  if (!selected) return;
                  createMut.mutate({
                    name: `${selected.name} (Copy)`,
                    xMm: Number(selected.h_offset_mm),
                    yMm: Number(selected.v_offset_mm),
                    isDefault: false,
                    notes: selected.notes ?? "",
                  });
                }}
                disabled={!selected}
                className="gap-1.5"
                size="sm"
              >
                <Copy className="h-4 w-4" /> Duplicate
              </Button>
              <Button
                variant="outline"
                onClick={() => selected && setDefaultMut.mutate(selected.id)}
                disabled={!selected || isDefault}
                className="gap-1.5"
                size="sm"
              >
                <Star className="h-4 w-4" /> Set Default
              </Button>
              <Button
                variant="outline"
                onClick={exportSelected}
                disabled={!selected}
                className="gap-1.5"
                size="sm"
              >
                <Download className="h-4 w-4" /> Export
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  if (!selected) return;
                  if (!confirm(`Delete "${selected.name}"?`)) return;
                  deleteMut.mutate(selected.id);
                }}
                disabled={!selected}
                className="gap-1.5 text-red-600 hover:text-red-700"
                size="sm"
              >
                <Trash2 className="h-4 w-4" /> Delete
              </Button>
            </div>

            <div className="rounded-md border bg-slate-50 p-2.5 text-[11px] text-muted-foreground leading-relaxed">
              <b>Pipeline:</b> baseX/Y from Sheet Master → <b>+ Hardware
              Offset</b> → sheet/row/column/label alignment → drawLabel(). The
              preview above uses this same pipeline, so what you see is
              exactly what prints.
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function NudgeBtn({
  onClick,
  onBig,
  icon,
}: {
  onClick: () => void;
  onBig: () => void;
  icon: React.ReactNode;
}) {
  return (
    <Button
      size="sm"
      variant="outline"
      className="h-8"
      onClick={(e) => (e.shiftKey ? onBig() : onClick())}
    >
      {icon}
    </Button>
  );
}
