// Print Alignment Editor.
//
// Final positioning layer. Renders every label on a sheet using the Sheet
// Master geometry, then lets the user drag / nudge / type per-label X and Y
// offsets in millimeters. Offsets are saved to `print_alignment_profiles`
// and applied in `generateLabelSheetPdf` AFTER the grid formula and printer
// calibration. Sheet geometry, templates, barcodes and QR codes are never
// modified by this editor.

import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Copy,
  Clipboard,
  Download,
  Upload,
  RotateCcw,
  Save,
  Undo2,
  ZoomIn,
  Files,
  Move,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/settings/print-alignment")({
  component: PrintAlignmentEditor,
  head: () => ({
    meta: [
      { title: "Print Alignment — LabelForge" },
      {
        name: "description",
        content:
          "Manually align every label on a sheet for each printer. Applied as the final layer before PDF generation.",
      },
    ],
  }),
});

// ---------- Types ----------

type PrinterRow = {
  id: string;
  printer_name: string;
  status?: string | null;
};

type SheetRow = {
  id: string;
  sheet_name: string;
  paper_size: string;
  paper_width_mm: number;
  paper_height_mm: number;
  rows: number;
  columns: number;
  label_width_mm: number;
  label_height_mm: number;
  h_gap_mm: number;
  v_gap_mm: number;
  left_margin_mm: number;
  top_margin_mm: number;
};

type Offset = { x: number; y: number };
type OffsetMap = Record<string, Offset>; // key `${r}:${c}`

const cellKey = (r: number, c: number) => `${r}:${c}`;

const SNAP_OPTIONS = [0.1, 0.25, 0.5, 1] as const;
const ZOOM_OPTIONS = [0.5, 1, 2, 4] as const;

// ---------- Component ----------

function PrintAlignmentEditor() {
  const [printerId, setPrinterId] = useState<string | null>(null);
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [offsets, setOffsets] = useState<OffsetMap>({});
  const [savedOffsets, setSavedOffsets] = useState<OffsetMap>({});
  const [selection, setSelection] = useState<
    | { kind: "label"; r: number; c: number }
    | { kind: "row"; r: number }
    | { kind: "col"; c: number }
    | null
  >(null);
  const [clipboard, setClipboard] = useState<
    | { kind: "label"; data: Offset }
    | { kind: "row"; data: Record<number, Offset> } // by col
    | { kind: "col"; data: Record<number, Offset> } // by row
    | null
  >(null);
  const [zoom, setZoom] = useState<number>(1);
  const [snap, setSnap] = useState<number>(0.1);
  const [saving, setSaving] = useState(false);
  const [duplicateOpen, setDuplicateOpen] = useState(false);

  // ------- Queries -------
  const printersQ = useQuery({
    queryKey: ["alignment-printers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("printers")
        .select("id, printer_name, status")
        .order("printer_name");
      if (error) throw error;
      return (data ?? []) as PrinterRow[];
    },
  });

  const sheetsQ = useQuery({
    queryKey: ["alignment-sheets"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("label_sheets")
        .select(
          "id, sheet_name, paper_size, paper_width_mm, paper_height_mm, rows, columns, label_width_mm, label_height_mm, h_gap_mm, v_gap_mm, left_margin_mm, top_margin_mm",
        )
        .order("sheet_name");
      if (error) throw error;
      return (data ?? []) as SheetRow[];
    },
  });

  // Auto-select first printer / sheet
  useEffect(() => {
    if (!printerId && printersQ.data?.length) setPrinterId(printersQ.data[0].id);
  }, [printersQ.data, printerId]);
  useEffect(() => {
    if (!sheetId && sheetsQ.data?.length) setSheetId(sheetsQ.data[0].id);
  }, [sheetsQ.data, sheetId]);

  // Load offsets when printer/sheet changes
  useEffect(() => {
    if (!printerId || !sheetId) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("print_alignment_profiles")
        .select("row, column, x_offset_mm, y_offset_mm")
        .eq("printer_id", printerId)
        .eq("sheet_id", sheetId);
      if (cancelled) return;
      if (error) {
        toast.error(`Failed to load alignment: ${error.message}`);
        return;
      }
      const map: OffsetMap = {};
      for (const row of data ?? []) {
        map[cellKey(Number((row as any).row), Number((row as any).column))] = {
          x: Number((row as any).x_offset_mm) || 0,
          y: Number((row as any).y_offset_mm) || 0,
        };
      }
      setOffsets(map);
      setSavedOffsets(map);
      setSelection(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [printerId, sheetId]);

  const sheet = useMemo(
    () => sheetsQ.data?.find((s) => s.id === sheetId) ?? null,
    [sheetsQ.data, sheetId],
  );

  const dirty = useMemo(() => {
    // Compare offsets vs savedOffsets, ignoring zero entries on either side.
    const keys = new Set([...Object.keys(offsets), ...Object.keys(savedOffsets)]);
    for (const k of keys) {
      const a = offsets[k] ?? { x: 0, y: 0 };
      const b = savedOffsets[k] ?? { x: 0, y: 0 };
      if (Math.abs(a.x - b.x) > 0.0005 || Math.abs(a.y - b.y) > 0.0005) return true;
    }
    return false;
  }, [offsets, savedOffsets]);

  // ------- Mutations to offset map -------
  const setLabelOffset = useCallback((r: number, c: number, o: Offset) => {
    setOffsets((prev) => {
      const next = { ...prev };
      if (Math.abs(o.x) < 0.0005 && Math.abs(o.y) < 0.0005) delete next[cellKey(r, c)];
      else next[cellKey(r, c)] = { x: round3(o.x), y: round3(o.y) };
      return next;
    });
  }, []);

  const nudge = useCallback(
    (dx: number, dy: number) => {
      if (!selection || !sheet) return;
      const apply = (r: number, c: number) => {
        const cur = offsets[cellKey(r, c)] ?? { x: 0, y: 0 };
        setLabelOffset(r, c, { x: cur.x + dx, y: cur.y + dy });
      };
      if (selection.kind === "label") apply(selection.r, selection.c);
      else if (selection.kind === "row")
        for (let c = 0; c < sheet.columns; c++) apply(selection.r, c);
      else if (selection.kind === "col")
        for (let r = 0; r < sheet.rows; r++) apply(r, selection.c);
    },
    [selection, sheet, offsets, setLabelOffset],
  );

  const moveEntireSheet = useCallback(
    (dx: number, dy: number) => {
      if (!sheet) return;
      for (let r = 0; r < sheet.rows; r++) {
        for (let c = 0; c < sheet.columns; c++) {
          const cur = offsets[cellKey(r, c)] ?? { x: 0, y: 0 };
          setLabelOffset(r, c, { x: cur.x + dx, y: cur.y + dy });
        }
      }
    },
    [sheet, offsets, setLabelOffset],
  );

  // ------- Reset -------
  const resetSelection = useCallback(() => {
    if (!selection || !sheet) return;
    const zero = { x: 0, y: 0 };
    if (selection.kind === "label") setLabelOffset(selection.r, selection.c, zero);
    else if (selection.kind === "row")
      for (let c = 0; c < sheet.columns; c++) setLabelOffset(selection.r, c, zero);
    else if (selection.kind === "col")
      for (let r = 0; r < sheet.rows; r++) setLabelOffset(r, selection.c, zero);
  }, [selection, sheet, setLabelOffset]);

  const resetAll = useCallback(() => {
    setOffsets({});
  }, []);

  // ------- Copy / Paste -------
  const copyCurrent = useCallback(() => {
    if (!selection || !sheet) return;
    if (selection.kind === "label") {
      setClipboard({
        kind: "label",
        data: offsets[cellKey(selection.r, selection.c)] ?? { x: 0, y: 0 },
      });
      toast.success("Copied label offset");
    } else if (selection.kind === "row") {
      const data: Record<number, Offset> = {};
      for (let c = 0; c < sheet.columns; c++)
        data[c] = offsets[cellKey(selection.r, c)] ?? { x: 0, y: 0 };
      setClipboard({ kind: "row", data });
      toast.success(`Copied row ${selection.r + 1}`);
    } else {
      const data: Record<number, Offset> = {};
      for (let r = 0; r < sheet.rows; r++)
        data[r] = offsets[cellKey(r, selection.c)] ?? { x: 0, y: 0 };
      setClipboard({ kind: "col", data });
      toast.success(`Copied column ${selection.c + 1}`);
    }
  }, [selection, sheet, offsets]);

  const pasteToSelection = useCallback(() => {
    if (!clipboard || !selection || !sheet) return;
    if (clipboard.kind === "label" && selection.kind === "label") {
      setLabelOffset(selection.r, selection.c, clipboard.data);
    } else if (clipboard.kind === "row" && selection.kind === "row") {
      for (let c = 0; c < sheet.columns; c++)
        setLabelOffset(selection.r, c, clipboard.data[c] ?? { x: 0, y: 0 });
    } else if (clipboard.kind === "col" && selection.kind === "col") {
      for (let r = 0; r < sheet.rows; r++)
        setLabelOffset(r, selection.c, clipboard.data[r] ?? { x: 0, y: 0 });
    } else {
      toast.error("Clipboard type doesn't match selection");
      return;
    }
    toast.success("Pasted");
  }, [clipboard, selection, sheet, setLabelOffset]);

  // ------- Keyboard nudge -------
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
        return;
      const step = e.shiftKey ? 1 : 0.1;
      let dx = 0, dy = 0;
      if (e.key === "ArrowLeft") dx = -step;
      else if (e.key === "ArrowRight") dx = step;
      else if (e.key === "ArrowUp") dy = -step;
      else if (e.key === "ArrowDown") dy = step;
      else return;
      if (!selection) return;
      e.preventDefault();
      nudge(dx, dy);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selection, nudge]);

  // ------- Save -------
  async function save() {
    if (!printerId || !sheetId) return;
    setSaving(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Not signed in");

      // Delete all existing for this pair, then insert non-zero rows.
      const del = await supabase
        .from("print_alignment_profiles")
        .delete()
        .eq("printer_id", printerId)
        .eq("sheet_id", sheetId);
      if (del.error) throw del.error;

      const rows = Object.entries(offsets)
        .map(([k, o]) => {
          const [r, c] = k.split(":").map(Number);
          return {
            user_id: userId,
            printer_id: printerId,
            sheet_id: sheetId,
            row: r,
            column: c,
            x_offset_mm: round3(o.x),
            y_offset_mm: round3(o.y),
          };
        })
        .filter((r) => Math.abs(r.x_offset_mm) > 0.0005 || Math.abs(r.y_offset_mm) > 0.0005);

      if (rows.length) {
        const ins = await supabase.from("print_alignment_profiles").insert(rows);
        if (ins.error) throw ins.error;
      }

      setSavedOffsets(offsets);
      toast.success(`Saved · ${rows.length} label offset${rows.length === 1 ? "" : "s"}`);
    } catch (e: any) {
      toast.error(e?.message ?? "Save failed");
    } finally {
      setSaving(false);
    }
  }

  function discard() {
    setOffsets(savedOffsets);
    toast.info("Reverted to last saved");
  }

  // ------- Export / Import -------
  function exportJson() {
    if (!printerId || !sheetId || !sheet) return;
    const printer = printersQ.data?.find((p) => p.id === printerId);
    const payload = {
      version: 1,
      printer: printer?.printer_name ?? printerId,
      sheet: sheet.sheet_name,
      rows: sheet.rows,
      columns: sheet.columns,
      offsets: Object.entries(offsets).map(([k, o]) => {
        const [r, c] = k.split(":").map(Number);
        return { row: r, column: c, x_offset_mm: o.x, y_offset_mm: o.y };
      }),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `alignment-${payload.printer}-${payload.sheet}.json`.replace(/\s+/g, "_");
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function importJson(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed.offsets)) throw new Error("Invalid file");
        const map: OffsetMap = {};
        for (const o of parsed.offsets) {
          map[cellKey(Number(o.row), Number(o.column))] = {
            x: Number(o.x_offset_mm) || 0,
            y: Number(o.y_offset_mm) || 0,
          };
        }
        setOffsets(map);
        toast.success(`Imported ${Object.keys(map).length} offsets — press Save to apply`);
      } catch (e: any) {
        toast.error(e?.message ?? "Import failed");
      }
    };
    reader.readAsText(file);
  }

  // ------- Selected offset values -------
  const selectedOffset: Offset | null = useMemo(() => {
    if (!selection) return null;
    if (selection.kind === "label") return offsets[cellKey(selection.r, selection.c)] ?? { x: 0, y: 0 };
    return null;
  }, [selection, offsets]);

  return (
    <div className="h-full flex flex-col bg-slate-50">
      {/* Header */}
      <div className="h-12 shrink-0 border-b bg-white flex items-center px-4 gap-3">
        <Link to="/settings" className="text-slate-500 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="font-semibold text-sm">Print Alignment Editor</div>
        <span className="text-xs text-muted-foreground">
          · Final positioning layer — applied after Sheet Master & printer calibration
        </span>
        <div className="ml-auto flex items-center gap-2">
          {dirty && (
            <span className="text-[11px] text-amber-600 font-medium">Unsaved changes</span>
          )}
          <Button size="sm" variant="outline" onClick={discard} disabled={!dirty}>
            <Undo2 className="h-3.5 w-3.5 mr-1" /> Discard
          </Button>
          <Button size="sm" onClick={save} disabled={!dirty || saving}>
            <Save className="h-3.5 w-3.5 mr-1" /> {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 flex">
        {/* Left panel */}
        <aside className="w-72 shrink-0 border-r bg-white overflow-y-auto p-4 space-y-4">
          <div>
            <Label className="text-xs">Printer</Label>
            <Select value={printerId ?? ""} onValueChange={setPrinterId}>
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Select printer" />
              </SelectTrigger>
              <SelectContent>
                {printersQ.data?.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.printer_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs">Label Sheet</Label>
            <Select value={sheetId ?? ""} onValueChange={setSheetId}>
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Select sheet" />
              </SelectTrigger>
              <SelectContent>
                {sheetsQ.data?.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.sheet_name} — {s.rows}×{s.columns}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Separator />

          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs flex items-center gap-1">
                <ZoomIn className="h-3 w-3" /> Zoom
              </Label>
              <Select value={String(zoom)} onValueChange={(v) => setZoom(Number(v))}>
                <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ZOOM_OPTIONS.map((z) => (
                    <SelectItem key={z} value={String(z)}>{Math.round(z * 100)}%</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Snap (mm)</Label>
              <Select value={String(snap)} onValueChange={(v) => setSnap(Number(v))}>
                <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SNAP_OPTIONS.map((s) => (
                    <SelectItem key={s} value={String(s)}>{s} mm</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Separator />

          {/* Selection & offsets */}
          <div>
            <div className="text-xs font-semibold mb-2">Selection</div>
            {!selection && (
              <div className="text-xs text-muted-foreground">
                Click a label, row header, or column header.
              </div>
            )}
            {selection?.kind === "label" && (
              <div className="text-xs text-slate-700">
                Label · Row {selection.r + 1}, Column {selection.c + 1}
              </div>
            )}
            {selection?.kind === "row" && (
              <div className="text-xs text-slate-700">Row {selection.r + 1} (all columns)</div>
            )}
            {selection?.kind === "col" && (
              <div className="text-xs text-slate-700">Column {selection.c + 1} (all rows)</div>
            )}
          </div>

          {selection?.kind === "label" && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">X Offset (mm)</Label>
                <Input
                  type="number"
                  step={snap}
                  value={selectedOffset?.x ?? 0}
                  onChange={(e) =>
                    setLabelOffset(selection.r, selection.c, {
                      x: Number(e.target.value) || 0,
                      y: selectedOffset?.y ?? 0,
                    })
                  }
                  className="h-8"
                />
              </div>
              <div>
                <Label className="text-xs">Y Offset (mm)</Label>
                <Input
                  type="number"
                  step={snap}
                  value={selectedOffset?.y ?? 0}
                  onChange={(e) =>
                    setLabelOffset(selection.r, selection.c, {
                      x: selectedOffset?.x ?? 0,
                      y: Number(e.target.value) || 0,
                    })
                  }
                  className="h-8"
                />
              </div>
            </div>
          )}

          {/* Nudge arrows */}
          {selection && (
            <div>
              <Label className="text-xs">Nudge · arrows (0.1mm) · Shift+arrows (1mm)</Label>
              <div className="mt-1 grid grid-cols-3 gap-1 w-32">
                <div />
                <Button size="sm" variant="outline" className="h-7 p-0" onClick={() => nudge(0, -snap)}>↑</Button>
                <div />
                <Button size="sm" variant="outline" className="h-7 p-0" onClick={() => nudge(-snap, 0)}>←</Button>
                <div />
                <Button size="sm" variant="outline" className="h-7 p-0" onClick={() => nudge(snap, 0)}>→</Button>
                <div />
                <Button size="sm" variant="outline" className="h-7 p-0" onClick={() => nudge(0, snap)}>↓</Button>
                <div />
              </div>
            </div>
          )}

          <Separator />

          {/* Copy / paste */}
          <div className="space-y-2">
            <div className="text-xs font-semibold">Copy / Paste</div>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="outline" onClick={copyCurrent} disabled={!selection}>
                <Copy className="h-3.5 w-3.5 mr-1" /> Copy
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={pasteToSelection}
                disabled={!clipboard || !selection}
              >
                <Clipboard className="h-3.5 w-3.5 mr-1" /> Paste
              </Button>
            </div>
            {clipboard && (
              <div className="text-[10px] text-muted-foreground">
                Clipboard: {clipboard.kind}
              </div>
            )}
          </div>

          <Separator />

          {/* Move entire sheet */}
          <div className="space-y-2">
            <div className="text-xs font-semibold flex items-center gap-1">
              <Move className="h-3 w-3" /> Move Entire Sheet
            </div>
            <div className="grid grid-cols-3 gap-1 w-32">
              <div />
              <Button size="sm" variant="outline" className="h-7 p-0" onClick={() => moveEntireSheet(0, -snap)}>↑</Button>
              <div />
              <Button size="sm" variant="outline" className="h-7 p-0" onClick={() => moveEntireSheet(-snap, 0)}>←</Button>
              <div />
              <Button size="sm" variant="outline" className="h-7 p-0" onClick={() => moveEntireSheet(snap, 0)}>→</Button>
              <div />
              <Button size="sm" variant="outline" className="h-7 p-0" onClick={() => moveEntireSheet(0, snap)}>↓</Button>
              <div />
            </div>
          </div>

          <Separator />

          {/* Reset */}
          <div className="space-y-2">
            <div className="text-xs font-semibold">Reset</div>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="outline" onClick={resetSelection} disabled={!selection}>
                <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reset Selection
              </Button>
              <Button size="sm" variant="outline" onClick={resetAll}>
                <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reset Sheet
              </Button>
            </div>
          </div>

          <Separator />

          {/* Profile actions */}
          <div className="space-y-2">
            <div className="text-xs font-semibold">Profile</div>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="outline" onClick={exportJson} disabled={!sheet}>
                <Download className="h-3.5 w-3.5 mr-1" /> Export
              </Button>
              <label className="inline-flex">
                <Button size="sm" variant="outline" asChild>
                  <span>
                    <Upload className="h-3.5 w-3.5 mr-1" /> Import
                    <input
                      type="file"
                      accept="application/json"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) importJson(f);
                        e.target.value = "";
                      }}
                    />
                  </span>
                </Button>
              </label>
              <Button
                size="sm"
                variant="outline"
                className="col-span-2"
                onClick={() => setDuplicateOpen(true)}
                disabled={!printerId || !sheetId}
              >
                <Files className="h-3.5 w-3.5 mr-1" /> Duplicate to another printer
              </Button>
            </div>
          </div>
        </aside>

        {/* Canvas */}
        <div className="flex-1 min-w-0 overflow-auto bg-slate-200 p-8">
          {sheet ? (
            <SheetCanvas
              sheet={sheet}
              zoom={zoom}
              offsets={offsets}
              selection={selection}
              snap={snap}
              onSelect={setSelection}
              onDragLabel={(r, c, dxMm, dyMm) => {
                const cur = offsets[cellKey(r, c)] ?? { x: 0, y: 0 };
                setLabelOffset(r, c, {
                  x: snapVal(cur.x + dxMm, snap),
                  y: snapVal(cur.y + dyMm, snap),
                });
              }}
            />
          ) : (
            <div className="text-sm text-muted-foreground">Select a label sheet to begin.</div>
          )}
        </div>
      </div>

      <DuplicateDialog
        open={duplicateOpen}
        onOpenChange={setDuplicateOpen}
        printers={printersQ.data ?? []}
        sourcePrinterId={printerId}
        sheetId={sheetId}
        offsets={offsets}
        onDone={() => toast.success("Duplicated. Switch printer to view.")}
      />
    </div>
  );
}

// ---------- Sheet Canvas ----------

function SheetCanvas({
  sheet,
  zoom,
  offsets,
  selection,
  snap,
  onSelect,
  onDragLabel,
}: {
  sheet: SheetRow;
  zoom: number;
  offsets: OffsetMap;
  selection:
    | { kind: "label"; r: number; c: number }
    | { kind: "row"; r: number }
    | { kind: "col"; c: number }
    | null;
  snap: number;
  onSelect: (
    s:
      | { kind: "label"; r: number; c: number }
      | { kind: "row"; r: number }
      | { kind: "col"; c: number }
      | null,
  ) => void;
  onDragLabel: (r: number, c: number, dxMm: number, dyMm: number) => void;
}) {
  // Base pxPerMm chosen so a full A4 fits at 100% roughly, then multiplied by zoom.
  const basePxPerMm = 2.5;
  const pxPerMm = basePxPerMm * zoom;

  const paperW = Number(sheet.paper_width_mm);
  const paperH = Number(sheet.paper_height_mm);
  const lw = Number(sheet.label_width_mm);
  const lh = Number(sheet.label_height_mm);
  const hg = Number(sheet.h_gap_mm);
  const vg = Number(sheet.v_gap_mm);
  const lm = Number(sheet.left_margin_mm);
  const tm = Number(sheet.top_margin_mm);

  // Column/Row headers width in css px
  const headerSize = 24;

  return (
    <div className="inline-block">
      <div style={{ paddingLeft: headerSize, paddingTop: headerSize }}>
        {/* Column headers */}
        <div
          style={{
            marginLeft: 0,
            display: "flex",
            marginBottom: 2,
          }}
        >
          {Array.from({ length: sheet.columns }, (_, c) => {
            const active =
              selection?.kind === "col" && selection.c === c
                ? true
                : selection?.kind === "label" && selection.c === c;
            const x = (lm + c * (lw + hg)) * pxPerMm;
            return (
              <button
                key={c}
                onClick={() => onSelect({ kind: "col", c })}
                className={cn(
                  "absolute text-[10px] font-medium",
                  active ? "text-primary" : "text-slate-500",
                )}
                style={{
                  transform: `translate(${x + headerSize}px, 4px)`,
                  width: lw * pxPerMm,
                  textAlign: "center",
                }}
              >
                C{c + 1}
              </button>
            );
          })}
        </div>

        {/* Paper + row headers wrapper (relative positioning host) */}
        <div style={{ position: "relative" }}>
          {/* Row headers */}
          {Array.from({ length: sheet.rows }, (_, r) => {
            const active =
              selection?.kind === "row" && selection.r === r
                ? true
                : selection?.kind === "label" && selection.r === r;
            const y = (tm + r * (lh + vg)) * pxPerMm;
            return (
              <button
                key={r}
                onClick={() => onSelect({ kind: "row", r })}
                className={cn(
                  "absolute text-[10px] font-medium",
                  active ? "text-primary" : "text-slate-500",
                )}
                style={{
                  transform: `translate(-${headerSize - 2}px, ${y}px)`,
                  height: lh * pxPerMm,
                  width: headerSize - 4,
                  textAlign: "right",
                  lineHeight: `${lh * pxPerMm}px`,
                }}
              >
                R{r + 1}
              </button>
            );
          })}

          {/* Paper */}
          <div
            className="relative bg-white shadow-lg"
            style={{
              width: paperW * pxPerMm,
              height: paperH * pxPerMm,
              backgroundImage:
                "linear-gradient(to right, rgba(0,0,0,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.04) 1px, transparent 1px)",
              backgroundSize: `${5 * pxPerMm}px ${5 * pxPerMm}px`,
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) onSelect(null);
            }}
          >
            {Array.from({ length: sheet.rows }).map((_, r) =>
              Array.from({ length: sheet.columns }).map((_, c) => {
                const baseX = lm + c * (lw + hg);
                const baseY = tm + r * (lh + vg);
                const off = offsets[cellKey(r, c)] ?? { x: 0, y: 0 };
                const isSelected =
                  (selection?.kind === "label" && selection.r === r && selection.c === c) ||
                  (selection?.kind === "row" && selection.r === r) ||
                  (selection?.kind === "col" && selection.c === c);
                const hasOffset = Math.abs(off.x) > 0.0005 || Math.abs(off.y) > 0.0005;
                return (
                  <DraggableLabel
                    key={`${r}:${c}`}
                    r={r}
                    c={c}
                    x={(baseX + off.x) * pxPerMm}
                    y={(baseY + off.y) * pxPerMm}
                    w={lw * pxPerMm}
                    h={lh * pxPerMm}
                    pxPerMm={pxPerMm}
                    selected={!!isSelected}
                    hasOffset={hasOffset}
                    offset={off}
                    onSelect={() => onSelect({ kind: "label", r, c })}
                    onDrag={(dx, dy) => onDragLabel(r, c, dx, dy)}
                    snap={snap}
                  />
                );
              }),
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function DraggableLabel({
  r,
  c,
  x,
  y,
  w,
  h,
  pxPerMm,
  selected,
  hasOffset,
  offset,
  onSelect,
  onDrag,
  snap,
}: {
  r: number;
  c: number;
  x: number;
  y: number;
  w: number;
  h: number;
  pxPerMm: number;
  selected: boolean;
  hasOffset: boolean;
  offset: Offset;
  onSelect: () => void;
  onDrag: (dxMm: number, dyMm: number) => void;
  snap: number;
}) {
  const dragRef = useRef<{ x: number; y: number; accX: number; accY: number } | null>(null);

  function onPointerDown(e: React.PointerEvent) {
    e.stopPropagation();
    onSelect();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, accX: 0, accY: 0 };
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!dragRef.current) return;
    const dxPx = e.clientX - dragRef.current.x;
    const dyPx = e.clientY - dragRef.current.y;
    const dxMm = dxPx / pxPerMm;
    const dyMm = dyPx / pxPerMm;
    // Only apply full snap-step increments
    const stepX = Math.trunc((dxMm - dragRef.current.accX) / snap) * snap;
    const stepY = Math.trunc((dyMm - dragRef.current.accY) / snap) * snap;
    if (stepX !== 0 || stepY !== 0) {
      onDrag(stepX, stepY);
      dragRef.current.accX += stepX;
      dragRef.current.accY += stepY;
    }
  }
  function onPointerUp(e: React.PointerEvent) {
    dragRef.current = null;
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
  }

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className={cn(
        "absolute select-none cursor-move flex items-center justify-center",
        "border transition-colors",
        selected
          ? "border-primary bg-primary/10"
          : hasOffset
            ? "border-amber-500 bg-amber-50/70"
            : "border-slate-400/70 bg-white hover:bg-slate-50",
      )}
      style={{
        left: x,
        top: y,
        width: w,
        height: h,
        boxSizing: "border-box",
      }}
      title={`R${r + 1} C${c + 1} · X ${offset.x.toFixed(2)} · Y ${offset.y.toFixed(2)} mm`}
    >
      {/* Safe area */}
      <div
        className="absolute border border-dashed border-slate-300/70 pointer-events-none"
        style={{ inset: Math.min(w, h) * 0.06 }}
      />
      {/* Center point */}
      <div
        className="absolute rounded-full bg-slate-400 pointer-events-none"
        style={{
          width: 3,
          height: 3,
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
        }}
      />
      <div className="text-[9px] text-slate-500 pointer-events-none leading-tight text-center">
        R{r + 1}·C{c + 1}
        {hasOffset && (
          <div className="text-amber-700 font-mono">
            {offset.x.toFixed(2)},{offset.y.toFixed(2)}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- Duplicate dialog ----------

function DuplicateDialog({
  open,
  onOpenChange,
  printers,
  sourcePrinterId,
  sheetId,
  offsets,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  printers: PrinterRow[];
  sourcePrinterId: string | null;
  sheetId: string | null;
  offsets: OffsetMap;
  onDone: () => void;
}) {
  const [target, setTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run() {
    if (!target || !sheetId) return;
    setBusy(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Not signed in");

      const del = await supabase
        .from("print_alignment_profiles")
        .delete()
        .eq("printer_id", target)
        .eq("sheet_id", sheetId);
      if (del.error) throw del.error;

      const rows = Object.entries(offsets)
        .map(([k, o]) => {
          const [r, c] = k.split(":").map(Number);
          return {
            user_id: userId,
            printer_id: target,
            sheet_id: sheetId,
            row: r,
            column: c,
            x_offset_mm: round3(o.x),
            y_offset_mm: round3(o.y),
          };
        })
        .filter((r) => Math.abs(r.x_offset_mm) > 0.0005 || Math.abs(r.y_offset_mm) > 0.0005);
      if (rows.length) {
        const ins = await supabase.from("print_alignment_profiles").insert(rows);
        if (ins.error) throw ins.error;
      }

      onOpenChange(false);
      onDone();
    } catch (e: any) {
      toast.error(e?.message ?? "Duplicate failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Duplicate alignment profile</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="text-sm text-muted-foreground">
            Copies the currently-loaded label offsets to another printer for this same sheet.
            Overwrites any existing offsets on the target.
          </div>
          <div>
            <Label className="text-xs">Target printer</Label>
            <Select value={target ?? ""} onValueChange={setTarget}>
              <SelectTrigger className="h-9"><SelectValue placeholder="Select printer" /></SelectTrigger>
              <SelectContent>
                {printers
                  .filter((p) => p.id !== sourcePrinterId)
                  .map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.printer_name}</SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={run} disabled={!target || busy}>{busy ? "Copying…" : "Duplicate"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- helpers ----------

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
function snapVal(n: number, step: number): number {
  if (step <= 0) return round3(n);
  return round3(Math.round(n / step) * step);
}
