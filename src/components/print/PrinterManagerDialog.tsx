// Printer Manager Dialog.
// Browsers cannot enumerate the OS printer list — that requires a native
// helper. Instead we let the operator register the printers they actually
// use (name, paper size, status) and store per-printer calibration and
// print profile settings. "Refresh Printers" re-queries the database.
//
// Each user's default printer is enforced by a partial unique index.

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Star, Ruler, RefreshCw, Pencil, Save, X } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type PrinterRow = {
  id: string;
  name: string;
  is_default: boolean;
  paper_size: string | null;
  status: string;
  h_offset_mm: number;
  v_offset_mm: number;
  scale: number;
  paper_source: string | null;
  quality: string;
  copies: number;
  calibrated: boolean;
  calibrated_at: string | null;
};

export function PrinterManagerDialog({
  open,
  onOpenChange,
  onCalibrate,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCalibrate: (printer: PrinterRow) => void;
}) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<PrinterRow | null>(null);
  const [creating, setCreating] = useState(false);

  const printersQ = useQuery({
    queryKey: ["printers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("printers")
        .select("*")
        .order("is_default", { ascending: false })
        .order("name");
      if (error) throw error;
      return (data ?? []) as PrinterRow[];
    },
  });

  async function setDefault(p: PrinterRow) {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    // clear existing default (partial unique index enforces one)
    const { error: e1 } = await supabase
      .from("printers")
      .update({ is_default: false })
      .eq("user_id", u.user.id)
      .eq("is_default", true);
    if (e1) return toast.error(e1.message);
    const { error: e2 } = await supabase
      .from("printers")
      .update({ is_default: true })
      .eq("id", p.id);
    if (e2) return toast.error(e2.message);
    toast.success(`${p.name} is now the default printer.`);
    qc.invalidateQueries({ queryKey: ["printers"] });
  }

  async function remove(p: PrinterRow) {
    if (!confirm(`Remove printer "${p.name}"?`)) return;
    const { error } = await supabase.from("printers").delete().eq("id", p.id);
    if (error) return toast.error(error.message);
    toast.success("Printer removed.");
    qc.invalidateQueries({ queryKey: ["printers"] });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Printer Manager</DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => { setEditing(null); setCreating(true); }} className="gap-1.5">
            <Plus className="h-4 w-4" /> Add Printer
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => qc.invalidateQueries({ queryKey: ["printers"] })}
            className="gap-1.5"
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
          <div className="ml-auto text-[11px] text-muted-foreground">
            {printersQ.data?.length ?? 0} printer(s)
          </div>
        </div>

        {creating || editing ? (
          <PrinterForm
            initial={editing ?? undefined}
            onCancel={() => { setCreating(false); setEditing(null); }}
            onSaved={() => {
              setCreating(false);
              setEditing(null);
              qc.invalidateQueries({ queryKey: ["printers"] });
            }}
          />
        ) : (
          <div className="border rounded-md overflow-hidden">
            {printersQ.isLoading ? (
              <div className="p-4 text-xs text-muted-foreground">Loading…</div>
            ) : (printersQ.data?.length ?? 0) === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                No printers yet. Click <b>Add Printer</b> to register your first one.
              </div>
            ) : (
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b">
                  <tr className="text-left">
                    <th className="px-2.5 py-2 font-medium">Name</th>
                    <th className="px-2.5 py-2 font-medium">Paper</th>
                    <th className="px-2.5 py-2 font-medium">Status</th>
                    <th className="px-2.5 py-2 font-medium">Calibration</th>
                    <th className="px-2.5 py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {printersQ.data!.map((p) => (
                    <tr key={p.id} className="border-b last:border-b-0 hover:bg-slate-50">
                      <td className="px-2.5 py-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium">{p.name}</span>
                          {p.is_default && (
                            <Badge variant="outline" className="text-[9px] border-amber-300 bg-amber-50 text-amber-700">
                              Default
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-2.5 py-2 text-muted-foreground">{p.paper_size ?? "—"}</td>
                      <td className="px-2.5 py-2">
                        <span
                          className={cn(
                            "text-[10px] px-1.5 py-0.5 rounded",
                            p.status === "online"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600",
                          )}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 text-[11px]">
                        {p.calibrated ? (
                          <span className="text-emerald-700">
                            H {Number(p.h_offset_mm).toFixed(2)} · V {Number(p.v_offset_mm).toFixed(2)} · ×{Number(p.scale).toFixed(3)}
                          </span>
                        ) : (
                          <span className="text-amber-700">Not calibrated</span>
                        )}
                      </td>
                      <td className="px-2.5 py-2">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0" title="Set default" onClick={() => setDefault(p)}>
                            <Star className={cn("h-3.5 w-3.5", p.is_default && "fill-amber-400 text-amber-500")} />
                          </Button>
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0" title="Calibrate" onClick={() => onCalibrate(p)}>
                            <Ruler className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0" title="Edit" onClick={() => setEditing(p)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-600" title="Remove" onClick={() => remove(p)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PrinterForm({
  initial,
  onCancel,
  onSaved,
}: {
  initial?: PrinterRow;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [paperSize, setPaperSize] = useState(initial?.paper_size ?? "A4");
  const [status, setStatus] = useState(initial?.status ?? "online");
  const [hOff, setHOff] = useState(String(initial?.h_offset_mm ?? 0));
  const [vOff, setVOff] = useState(String(initial?.v_offset_mm ?? 0));
  const [scale, setScale] = useState(String(initial?.scale ?? 1));
  const [paperSource, setPaperSource] = useState(initial?.paper_source ?? "");
  const [quality, setQuality] = useState(initial?.quality ?? "normal");
  const [copies, setCopies] = useState(String(initial?.copies ?? 1));
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!name.trim()) return toast.error("Name is required.");
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    setSaving(true);
    const payload = {
      user_id: u.user.id,
      name: name.trim(),
      paper_size: paperSize || null,
      status,
      h_offset_mm: Number(hOff) || 0,
      v_offset_mm: Number(vOff) || 0,
      scale: Number(scale) || 1,
      paper_source: paperSource || null,
      quality,
      copies: Math.max(1, parseInt(copies) || 1),
    };
    const { error } = initial
      ? await supabase.from("printers").update(payload).eq("id", initial.id)
      : await supabase.from("printers").insert(payload);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(initial ? "Printer updated." : "Printer added.");
    onSaved();
  }

  return (
    <div className="border rounded-md p-3 space-y-3 bg-slate-50/40">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label className="text-xs">Printer Name *</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Zebra ZD230" />
        </div>
        <div>
          <Label className="text-xs">Paper Size</Label>
          <Select value={paperSize ?? ""} onValueChange={setPaperSize}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="A4">A4</SelectItem>
              <SelectItem value="A5">A5</SelectItem>
              <SelectItem value="Letter">Letter</SelectItem>
              <SelectItem value="Legal">Legal</SelectItem>
              <SelectItem value="Custom">Custom</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Status</Label>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="online">Online</SelectItem>
              <SelectItem value="offline">Offline</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Paper Source</Label>
          <Input value={paperSource ?? ""} onChange={(e) => setPaperSource(e.target.value)} placeholder="Tray 1" />
        </div>
        <div>
          <Label className="text-xs">Quality</Label>
          <Select value={quality} onValueChange={setQuality}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="normal">Normal</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="photo">Photo</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Default Copies</Label>
          <Input type="number" min={1} value={copies} onChange={(e) => setCopies(e.target.value)} />
        </div>
      </div>

      <div>
        <div className="text-[11px] font-semibold uppercase text-slate-500 mb-1">
          Calibration Offsets (mm)
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label className="text-xs">Horizontal Offset</Label>
            <Input type="number" step="0.1" value={hOff} onChange={(e) => setHOff(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">Vertical Offset</Label>
            <Input type="number" step="0.1" value={vOff} onChange={(e) => setVOff(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">Scale</Label>
            <Input type="number" step="0.001" value={scale} onChange={(e) => setScale(e.target.value)} />
          </div>
        </div>
        <p className="text-[10px] text-muted-foreground mt-1.5">
          Use the Calibration Wizard for guided measurement.
        </p>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <Button size="sm" variant="ghost" onClick={onCancel} className="gap-1.5">
          <X className="h-4 w-4" /> Cancel
        </Button>
        <Button size="sm" onClick={save} disabled={saving} className="gap-1.5">
          <Save className="h-4 w-4" /> {saving ? "Saving…" : "Save Printer"}
        </Button>
      </div>
    </div>
  );
}

// Convenience: fetch the current user's default printer.
export async function fetchDefaultPrinter(): Promise<PrinterRow | null> {
  const { data, error } = await supabase
    .from("printers")
    .select("*")
    .eq("is_default", true)
    .maybeSingle();
  if (error) return null;
  return (data as PrinterRow | null) ?? null;
}
