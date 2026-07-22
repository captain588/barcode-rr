// Printer Calibration Wizard.
//
// 3-step wizard: (1) Print test sheet, (2) enter measured offsets, (3) save.
// Uses the current label sheet's paper size for the test page so the operator
// verifies the actual paper feed geometry.

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Printer, Ruler, CheckCircle2, ArrowLeft, ArrowRight } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { generateCalibrationPdf, type PdfSheet } from "@/lib/pdf-engine";
import type { PrinterRow } from "./PrinterManagerDialog";

export function CalibrationWizard({
  open,
  onOpenChange,
  printer,
  sheet,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  printer: PrinterRow | null;
  sheet: PdfSheet | null;
}) {
  const qc = useQueryClient();
  const [step, setStep] = useState(1);
  const [measuredX, setMeasuredX] = useState("10");
  const [measuredY, setMeasuredY] = useState("10");
  const [scale, setScale] = useState(String(printer?.scale ?? 1));
  const [saving, setSaving] = useState(false);

  const hOff = useMemo(() => Number(measuredX) - 10, [measuredX]);
  const vOff = useMemo(() => Number(measuredY) - 10, [measuredY]);

  function reset() {
    setStep(1);
    setMeasuredX("10");
    setMeasuredY("10");
    setScale(String(printer?.scale ?? 1));
  }

  function printTestSheet() {
    const paper: PdfSheet = sheet ?? {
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
    try {
      const doc = generateCalibrationPdf(paper);
      const blob = doc.output("blob") as Blob;
      const url = URL.createObjectURL(
        blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" }),
      );
      const w = window.open(url, "_blank", "noopener,noreferrer");
      if (!w) {
        // Fallback: download
        const a = document.createElement("a");
        a.href = url;
        a.download = "calibration-sheet.pdf";
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      toast.success("Calibration sheet generated — print at 100% actual size.");
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to generate test sheet.");
    }
  }

  async function save() {
    if (!printer) return;
    setSaving(true);
    const { error } = await supabase
      .from("printers")
      .update({
        h_offset_mm: hOff,
        v_offset_mm: vOff,
        scale: Number(scale) || 1,
        calibrated: true,
        calibrated_at: new Date().toISOString(),
      })
      .eq("id", printer.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(`Calibration saved for ${printer.name}.`);
    qc.invalidateQueries({ queryKey: ["printers"] });
    onOpenChange(false);
    reset();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            Calibration Wizard {printer && <span className="text-xs text-muted-foreground font-normal">· {printer.name}</span>}
          </DialogTitle>
        </DialogHeader>

        {/* Stepper */}
        <div className="flex items-center gap-1.5 text-[11px]">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`flex-1 h-1.5 rounded-full ${n <= step ? "bg-primary" : "bg-slate-200"}`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-3">
            <div className="text-sm font-semibold">Step 1 · Print Test Sheet</div>
            <p className="text-xs text-muted-foreground">
              A calibration sheet will open in a new tab. Print it on your
              target printer at <b>100% actual size</b> (no fit-to-page). It
              draws crosshairs 10 mm from each corner.
            </p>
            <Button onClick={printTestSheet} className="gap-1.5">
              <Printer className="h-4 w-4" /> Generate Test Sheet
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <div className="text-sm font-semibold">Step 2 · Measure Offsets</div>
            <p className="text-xs text-muted-foreground">
              Measure the distance from the paper edge to the printed
              crosshair on the top-left corner in millimetres.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Measured X (from left edge)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={measuredX}
                  onChange={(e) => setMeasuredX(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-xs">Measured Y (from top edge)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={measuredY}
                  onChange={(e) => setMeasuredY(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-xs">Scale (optional)</Label>
                <Input
                  type="number"
                  step="0.001"
                  value={scale}
                  onChange={(e) => setScale(e.target.value)}
                />
              </div>
            </div>
            <div className="rounded-md border bg-slate-50 p-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Horizontal offset</span>
                <span className="font-mono">{hOff.toFixed(2)} mm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Vertical offset</span>
                <span className="font-mono">{vOff.toFixed(2)} mm</span>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <div className="text-sm font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Step 3 · Review & Save
            </div>
            <div className="rounded-md border p-3 text-xs space-y-1.5">
              <div className="flex justify-between"><span className="text-muted-foreground">Printer</span><span className="font-medium">{printer?.name}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Horizontal offset</span><span className="font-mono">{hOff.toFixed(2)} mm</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Vertical offset</span><span className="font-mono">{vOff.toFixed(2)} mm</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Scale</span><span className="font-mono">×{Number(scale).toFixed(3)}</span></div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              These values will be applied automatically to every future print
              on this printer.
            </p>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => (step === 1 ? onOpenChange(false) : setStep(step - 1))}
            className="gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" /> {step === 1 ? "Cancel" : "Back"}
          </Button>
          {step < 3 ? (
            <Button size="sm" onClick={() => setStep(step + 1)} className="gap-1.5">
              Next <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button size="sm" onClick={save} disabled={saving || !printer} className="gap-1.5">
              <Ruler className="h-4 w-4" /> {saving ? "Saving…" : "Save Calibration"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
