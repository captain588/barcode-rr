// Print Alignment Editor — Professional Label Alignment System.
//
// Final positioning layer. Applies FOUR hierarchical offsets on top of the
// Sheet Master grid, in this exact order, before drawLabel():
//
//   finalX = x0 + sheetOffsetX + rowOffsetX + columnOffsetX + labelOffsetX
//   finalY = y0 + sheetOffsetY + rowOffsetY + columnOffsetY + labelOffsetY
//
// Sheet geometry, template coordinates, barcode/QR positions and the PDF
// engine grid formula are never modified here.

import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft, Copy, Clipboard, Download, Upload, RotateCcw, Save, Undo2, Redo2,
  Plus, Trash2, Star, Pencil, Files, Move,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  cellKey, emptyState, listProfiles, createProfile, renameProfile,
  deleteProfile, setDefaultProfile, loadProfileState, saveProfileState,
  duplicateProfile, type ProfileRow, type ProfileState, type XY,
} from "@/lib/print-alignment";

export const Route = createFileRoute("/_authenticated/print-alignment")({
  component: PrintAlignmentEditor,
  head: () => ({
    meta: [
      { title: "Print Alignment — ROVE LABEL" },
      { name: "description", content: "Four-level label alignment: sheet, row, column, and per-label offsets, applied as the final layer before PDF generation." },
    ],
  }),
});

// ---------------- Types ----------------

type PrinterRow = { id: string; name: string; status?: string | null };

type SheetRow = {
  id: string; sheet_name: string; paper_size: string;
  paper_width_mm: number; paper_height_mm: number;
  rows: number; columns: number;
  label_width_mm: number; label_height_mm: number;
  h_gap_mm: number; v_gap_mm: number;
  left_margin_mm: number; top_margin_mm: number;
};

type Selection =
  | { kind: "sheet" }
  | { kind: "row"; r: number }
  | { kind: "col"; c: number }
  | { kind: "label"; r: number; c: number }
  | null;

type Clipboard =
  | { kind: "sheet"; data: XY }
  | { kind: "row"; data: XY }
  | { kind: "col"; data: XY }
  | { kind: "label"; data: XY }
  | null;

const ZOOM_OPTIONS = [0.25, 0.5, 1, 2, 4] as const;
const SNAP_OPTIONS = [0, 0.1, 0.25, 0.5, 1] as const;
const HISTORY_LIMIT = 100;

const ZERO: XY = { x: 0, y: 0 };
const isZero = (o: XY) => Math.abs(o.x) < 0.0005 && Math.abs(o.y) < 0.0005;
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const snapVal = (n: number, s: number) => (s > 0 ? Math.round(n / s) * s : n);

function equalState(a: ProfileState, b: ProfileState): boolean {
  const eq = (x: XY, y: XY) => Math.abs(x.x - y.x) < 0.0005 && Math.abs(x.y - y.y) < 0.0005;
  if (!eq(a.sheet, b.sheet)) return false;
  const keys = new Set([
    ...Object.keys(a.rows), ...Object.keys(b.rows),
    ...Object.keys(a.cols), ...Object.keys(b.cols),
    ...Object.keys(a.labels), ...Object.keys(b.labels),
  ]);
  for (const k of keys) {
    if (!eq(a.rows[+k] ?? ZERO, b.rows[+k] ?? ZERO)) return false;
    if (!eq(a.cols[+k] ?? ZERO, b.cols[+k] ?? ZERO)) return false;
  }
  const labelKeys = new Set([...Object.keys(a.labels), ...Object.keys(b.labels)]);
  for (const k of labelKeys) {
    if (!eq(a.labels[k] ?? ZERO, b.labels[k] ?? ZERO)) return false;
  }
  return true;
}

// ---------------- Component ----------------

function PrintAlignmentEditor() {
  const [printerId, setPrinterId] = useState<string | null>(null);
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);

  const [state, setState] = useState<ProfileState>(emptyState);
  const [savedState, setSavedState] = useState<ProfileState>(emptyState);
  const [history, setHistory] = useState<ProfileState[]>([]);
  const [future, setFuture] = useState<ProfileState[]>([]);

  const [mode, setMode] = useState<"sheet" | "row" | "col" | "label">("label");
  const [selection, setSelection] = useState<Selection>(null);
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const [clipboard, setClipboard] = useState<Clipboard>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [snap, setSnap] = useState<number>(0.1);
  const [saving, setSaving] = useState(false);

  const [profileDlg, setProfileDlg] = useState<
    | { kind: "create" }
    | { kind: "rename"; id: string; name: string }
    | { kind: "duplicate" }
    | null
  >(null);

  // ---- Queries ----
  const printersQ = useQuery({
    queryKey: ["align-printers"],
    queryFn: async () => {
      const { data, error } = await supabase.from("printers").select("id, name, status").order("name");
      if (error) throw error;
      return (data ?? []) as PrinterRow[];
    },
  });

  const sheetsQ = useQuery({
    queryKey: ["align-sheets"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("label_sheets")
        .select("id, sheet_name, paper_size, paper_width_mm, paper_height_mm, rows, columns, label_width_mm, label_height_mm, h_gap_mm, v_gap_mm, left_margin_mm, top_margin_mm")
        .order("sheet_name");
      if (error) throw error;
      return (data ?? []) as SheetRow[];
    },
  });

  const profilesQ = useQuery({
    queryKey: ["align-profiles", printerId, sheetId],
    queryFn: () => (printerId && sheetId ? listProfiles(printerId, sheetId) : Promise.resolve([])),
    enabled: !!printerId && !!sheetId,
  });

  useEffect(() => {
    if (!printerId && printersQ.data?.length) setPrinterId(printersQ.data[0].id);
  }, [printersQ.data, printerId]);
  useEffect(() => {
    if (!sheetId && sheetsQ.data?.length) setSheetId(sheetsQ.data[0].id);
  }, [sheetsQ.data, sheetId]);

  // Auto-select default profile (or first) on printer/sheet change
  useEffect(() => {
    const rows = profilesQ.data;
    if (!rows) return;
    if (!rows.length) {
      setProfileId(null);
      setState(emptyState());
      setSavedState(emptyState());
      setHistory([]);
      setFuture([]);
      return;
    }
    const preferred = rows.find((p) => p.is_default) ?? rows[0];
    setProfileId(preferred.id);
  }, [profilesQ.data]);

  // Load profile state when profileId changes
  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    (async () => {
      try {
        const { state } = await loadProfileState(profileId);
        if (cancelled) return;
        setState(state);
        setSavedState(state);
        setHistory([]);
        setFuture([]);
        setSelection(null);
      } catch (e: any) {
        toast.error(e?.message ?? "Failed to load profile");
      }
    })();
    return () => { cancelled = true; };
  }, [profileId]);

  const sheet = useMemo(
    () => sheetsQ.data?.find((s) => s.id === sheetId) ?? null,
    [sheetsQ.data, sheetId],
  );
  const activeProfile = useMemo(
    () => profilesQ.data?.find((p) => p.id === profileId) ?? null,
    [profilesQ.data, profileId],
  );
  const dirty = useMemo(() => !equalState(state, savedState), [state, savedState]);

  // ---- History-tracked state mutation ----
  const commit = useCallback((updater: (prev: ProfileState) => ProfileState) => {
    setState((prev) => {
      const next = updater(prev);
      if (equalState(prev, next)) return prev;
      setHistory((h) => {
        const trimmed = h.length >= HISTORY_LIMIT ? h.slice(h.length - HISTORY_LIMIT + 1) : h;
        return [...trimmed, prev];
      });
      setFuture([]);
      return next;
    });
  }, []);

  const undo = useCallback(() => {
    setHistory((h) => {
      if (!h.length) return h;
      const prev = h[h.length - 1];
      setFuture((f) => [state, ...f].slice(0, HISTORY_LIMIT));
      setState(prev);
      return h.slice(0, -1);
    });
  }, [state]);

  const redo = useCallback(() => {
    setFuture((f) => {
      if (!f.length) return f;
      const next = f[0];
      setHistory((h) => [...h, state].slice(-HISTORY_LIMIT));
      setState(next);
      return f.slice(1);
    });
  }, [state]);

  // ---- Offset setters ----
  const setSheetOffset = (o: XY) =>
    commit((p) => ({ ...p, sheet: { x: round3(o.x), y: round3(o.y) } }));

  const setRowOffset = (r: number, o: XY) =>
    commit((p) => {
      const rows = { ...p.rows };
      if (isZero(o)) delete rows[r];
      else rows[r] = { x: round3(o.x), y: round3(o.y) };
      return { ...p, rows };
    });

  const setColOffset = (c: number, o: XY) =>
    commit((p) => {
      const cols = { ...p.cols };
      if (isZero(o)) delete cols[c];
      else cols[c] = { x: round3(o.x), y: round3(o.y) };
      return { ...p, cols };
    });

  const setLabelOffset = (r: number, c: number, o: XY) =>
    commit((p) => {
      const labels = { ...p.labels };
      const k = cellKey(r, c);
      if (isZero(o)) delete labels[k];
      else labels[k] = { x: round3(o.x), y: round3(o.y) };
      return { ...p, labels };
    });

  // Current selected offset value
  const selectedOffset = useMemo<XY>(() => {
    if (!selection) return ZERO;
    if (selection.kind === "sheet") return state.sheet;
    if (selection.kind === "row") return state.rows[selection.r] ?? ZERO;
    if (selection.kind === "col") return state.cols[selection.c] ?? ZERO;
    return state.labels[cellKey(selection.r, selection.c)] ?? ZERO;
  }, [selection, state]);

  const setSelectedOffset = (o: XY) => {
    if (!selection) return;
    if (selection.kind === "sheet") setSheetOffset(o);
    else if (selection.kind === "row") setRowOffset(selection.r, o);
    else if (selection.kind === "col") setColOffset(selection.c, o);
    else setLabelOffset(selection.r, selection.c, o);
  };

  const nudgeSelected = (dx: number, dy: number) => {
    const cur = selectedOffset;
    setSelectedOffset({ x: cur.x + dx, y: cur.y + dy });
  };

  // ---- Copy / Paste ----
  const copySelected = () => {
    if (!selection) return;
    setClipboard({ kind: selection.kind as any, data: selectedOffset });
    toast.success(`Copied ${selection.kind} offset`);
  };
  const pasteSelected = () => {
    if (!clipboard || !selection) return;
    if (clipboard.kind !== selection.kind) {
      toast.error("Clipboard type doesn't match selection");
      return;
    }
    setSelectedOffset(clipboard.data);
    toast.success("Pasted");
  };

  // ---- Reset ----
  const resetSelection = () => setSelectedOffset(ZERO);
  const resetSheet = () => commit(() => emptyState());

  // ---- Keyboard shortcuts ----
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); return; }
      if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); redo(); return; }
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); void save(); return; }
      if (e.key === "Delete") { e.preventDefault(); resetSelection(); return; }
      const step = e.shiftKey ? 1 : (snap > 0 ? snap : 0.1);
      let dx = 0, dy = 0;
      if (e.key === "ArrowLeft") dx = -step;
      else if (e.key === "ArrowRight") dx = step;
      else if (e.key === "ArrowUp") dy = -step;
      else if (e.key === "ArrowDown") dy = step;
      else return;
      if (!selection) return;
      e.preventDefault();
      nudgeSelected(dx, dy);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection, selectedOffset, snap, undo, redo]);

  // ---- Save / Discard ----
  async function save() {
    if (!profileId) { toast.error("No profile selected"); return; }
    setSaving(true);
    try {
      await saveProfileState(profileId, state);
      setSavedState(state);
      toast.success("Alignment profile saved");
    } catch (e: any) {
      toast.error(e?.message ?? "Save failed");
    } finally {
      setSaving(false);
    }
  }
  function discard() { setState(savedState); setHistory([]); setFuture([]); toast.info("Reverted"); }

  // ---- Profile ops ----
  async function refreshProfiles() { await profilesQ.refetch(); }

  async function handleCreate(name: string, makeDefault: boolean) {
    if (!printerId || !sheetId) return;
    try {
      const p = await createProfile({ printerId, sheetId, name, makeDefault });
      await refreshProfiles();
      setProfileId(p.id);
      toast.success("Profile created");
    } catch (e: any) { toast.error(e?.message ?? "Create failed"); }
  }
  async function handleRename(id: string, name: string) {
    try { await renameProfile(id, name); await refreshProfiles(); toast.success("Renamed"); }
    catch (e: any) { toast.error(e?.message ?? "Rename failed"); }
  }
  async function handleDelete(id: string) {
    if (!confirm("Delete this profile? This cannot be undone.")) return;
    try {
      await deleteProfile(id);
      await refreshProfiles();
      if (profileId === id) setProfileId(null);
      toast.success("Deleted");
    } catch (e: any) { toast.error(e?.message ?? "Delete failed"); }
  }
  async function handleSetDefault(id: string) {
    if (!printerId || !sheetId) return;
    try { await setDefaultProfile(id, printerId, sheetId); await refreshProfiles(); toast.success("Set as default"); }
    catch (e: any) { toast.error(e?.message ?? "Failed"); }
  }
  async function handleDuplicate(targetPrinterId: string, targetSheetId: string, newName: string) {
    if (!profileId) return;
    try {
      const p = await duplicateProfile({ sourceId: profileId, targetPrinterId, targetSheetId, newName });
      toast.success(`Duplicated as "${p.name}"`);
      if (targetPrinterId === printerId && targetSheetId === sheetId) {
        await refreshProfiles(); setProfileId(p.id);
      }
    } catch (e: any) { toast.error(e?.message ?? "Duplicate failed"); }
  }

  // ---- Export / Import ----
  function exportJson() {
    if (!activeProfile || !sheet) return;
    const printer = printersQ.data?.find((p) => p.id === printerId);
    const payload = {
      version: 2,
      printer: printer?.name ?? printerId,
      sheet: sheet.sheet_name,
      rows: sheet.rows, columns: sheet.columns,
      name: activeProfile.name,
      state,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `alignment-${payload.printer}-${payload.sheet}-${activeProfile.name}.json`.replace(/\s+/g, "_");
    a.click();
    URL.revokeObjectURL(a.href);
  }
  function importJson(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        let imported: ProfileState = emptyState();
        if (parsed.state && typeof parsed.state === "object") {
          const s = parsed.state;
          imported = {
            sheet: { x: Number(s.sheet?.x) || 0, y: Number(s.sheet?.y) || 0 },
            rows: {}, cols: {}, labels: {},
          };
          for (const [k, v] of Object.entries(s.rows ?? {})) imported.rows[+k] = { x: Number((v as any).x) || 0, y: Number((v as any).y) || 0 };
          for (const [k, v] of Object.entries(s.cols ?? {})) imported.cols[+k] = { x: Number((v as any).x) || 0, y: Number((v as any).y) || 0 };
          for (const [k, v] of Object.entries(s.labels ?? {})) imported.labels[k] = { x: Number((v as any).x) || 0, y: Number((v as any).y) || 0 };
        } else if (Array.isArray(parsed.offsets)) {
          // v1 legacy per-cell format
          for (const o of parsed.offsets) {
            imported.labels[cellKey(Number(o.row), Number(o.column))] = {
              x: Number(o.x_offset_mm) || 0, y: Number(o.y_offset_mm) || 0,
            };
          }
        } else throw new Error("Invalid file");
        commit(() => imported);
        toast.success("Imported — press Save to apply");
      } catch (e: any) { toast.error(e?.message ?? "Import failed"); }
    };
    reader.readAsText(file);
  }

  // ---------------- Render ----------------

  return (
    <div className="h-full flex flex-col bg-slate-50">
      {/* Top bar */}
      <div className="h-12 shrink-0 border-b bg-white flex items-center px-4 gap-3">
        <Link to="/dashboard" className="text-slate-500 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="font-semibold text-sm">Print Alignment Editor</div>
        <span className="text-xs text-muted-foreground hidden md:inline">
          · Final positioning layer — Sheet → Row → Column → Label
        </span>
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={undo} disabled={!history.length} title="Undo (Ctrl+Z)">
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="outline" onClick={redo} disabled={!future.length} title="Redo (Ctrl+Y)">
            <Redo2 className="h-3.5 w-3.5" />
          </Button>
          {dirty && <span className="text-[11px] text-amber-600 font-medium">Unsaved changes</span>}
          <Button size="sm" variant="outline" onClick={discard} disabled={!dirty}>Discard</Button>
          <Button size="sm" onClick={save} disabled={!dirty || saving || !profileId} title="Save (Ctrl+S)">
            <Save className="h-3.5 w-3.5 mr-1" /> {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex">
        {/* Left panel */}
        <aside className="w-80 shrink-0 border-r bg-white overflow-y-auto p-4 space-y-4">
          {/* Printer + Sheet */}
          <div className="space-y-2">
            <div>
              <Label className="text-xs">Printer</Label>
              <Select value={printerId ?? ""} onValueChange={setPrinterId}>
                <SelectTrigger className="h-9"><SelectValue placeholder="Select printer" /></SelectTrigger>
                <SelectContent>
                  {printersQ.data?.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Label Sheet</Label>
              <Select value={sheetId ?? ""} onValueChange={setSheetId}>
                <SelectTrigger className="h-9"><SelectValue placeholder="Select sheet" /></SelectTrigger>
                <SelectContent>
                  {sheetsQ.data?.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.sheet_name} — {s.rows}×{s.columns}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Separator />

          {/* Profile manager */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold">Alignment Profile</div>
              <div className="flex gap-1">
                <Button size="sm" variant="outline" className="h-7 px-2"
                  onClick={() => setProfileDlg({ kind: "create" })}
                  disabled={!printerId || !sheetId}><Plus className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
            <Select value={profileId ?? ""} onValueChange={setProfileId}>
              <SelectTrigger className="h-9">
                <SelectValue placeholder={profilesQ.data?.length ? "Select profile" : "No profiles yet"} />
              </SelectTrigger>
              <SelectContent>
                {profilesQ.data?.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.is_default ? "★ " : ""}{p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {activeProfile && (
              <div className="grid grid-cols-4 gap-1">
                <Button size="sm" variant="outline" className="h-7 px-2" title="Rename"
                  onClick={() => setProfileDlg({ kind: "rename", id: activeProfile.id, name: activeProfile.name })}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="outline" className="h-7 px-2" title="Set as default"
                  onClick={() => handleSetDefault(activeProfile.id)}
                  disabled={activeProfile.is_default}>
                  <Star className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="outline" className="h-7 px-2" title="Duplicate"
                  onClick={() => setProfileDlg({ kind: "duplicate" })}>
                  <Files className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="outline" className="h-7 px-2 text-destructive" title="Delete"
                  onClick={() => handleDelete(activeProfile.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="outline" onClick={exportJson} disabled={!activeProfile}>
                <Download className="h-3.5 w-3.5 mr-1" /> Export
              </Button>
              <label className="inline-flex">
                <Button size="sm" variant="outline" asChild>
                  <span>
                    <Upload className="h-3.5 w-3.5 mr-1" /> Import
                    <input type="file" accept="application/json" className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) importJson(f); e.target.value = ""; }} />
                  </span>
                </Button>
              </label>
            </div>
          </div>

          <Separator />

          {/* View controls */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs">Zoom</Label>
              <Select value={String(zoom)} onValueChange={(v) => setZoom(Number(v))}>
                <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ZOOM_OPTIONS.map((z) => <SelectItem key={z} value={String(z)}>{Math.round(z * 100)}%</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Snap</Label>
              <Select value={String(snap)} onValueChange={(v) => setSnap(Number(v))}>
                <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SNAP_OPTIONS.map((s) => (
                    <SelectItem key={s} value={String(s)}>{s === 0 ? "OFF" : `${s} mm`}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Separator />

          {/* Selection mode */}
          <div className="space-y-1">
            <Label className="text-xs">Selection Mode</Label>
            <div className="grid grid-cols-4 gap-1 rounded-md border p-0.5 bg-slate-50">
              {([
                ["sheet", "Sheet", "text-blue-700"],
                ["row", "Row", "text-green-700"],
                ["col", "Column", "text-orange-700"],
                ["label", "Label", "text-red-700"],
              ] as const).map(([m, lbl, tone]) => (
                <button
                  key={m}
                  onClick={() => {
                    setMode(m);
                    setSelection(m === "sheet" ? { kind: "sheet" } : null);
                  }}
                  className={cn(
                    "text-[11px] font-semibold rounded px-1 py-1 transition",
                    mode === m ? `bg-white shadow-sm ${tone}` : "text-slate-500 hover:text-slate-800",
                  )}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="text-[10px] text-muted-foreground">
              {mode === "sheet" && "Click anywhere → whole sheet."}
              {mode === "row" && "Hover a row → highlight. Click → select row."}
              {mode === "col" && "Hover a column → highlight. Click → select column."}
              {mode === "label" && "Click a single label."}
            </div>
          </div>

          <Separator />

          {/* Selection block */}
          <SelectionEditor
            selection={selection}
            offset={selectedOffset}
            onChange={setSelectedOffset}
            snap={snap}
            onNudge={nudgeSelected}
            onSelectSheet={() => { setMode("sheet"); setSelection({ kind: "sheet" }); }}
          />

          <Separator />


          {/* Copy / Paste + Reset */}
          <div className="space-y-2">
            <div className="text-xs font-semibold">Copy / Paste</div>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="outline" onClick={copySelected} disabled={!selection}>
                <Copy className="h-3.5 w-3.5 mr-1" /> Copy
              </Button>
              <Button size="sm" variant="outline" onClick={pasteSelected}
                disabled={!clipboard || !selection || clipboard.kind !== selection.kind}>
                <Clipboard className="h-3.5 w-3.5 mr-1" /> Paste
              </Button>
            </div>
            {clipboard && (
              <div className="text-[10px] text-muted-foreground">
                Clipboard: {clipboard.kind} ({clipboard.data.x.toFixed(2)}, {clipboard.data.y.toFixed(2)})
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold">Reset</div>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="outline" onClick={resetSelection} disabled={!selection}>
                <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reset Selected
              </Button>
              <Button size="sm" variant="outline" onClick={resetSheet}>
                <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reset Everything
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
              state={state}
              selection={selection}
              mode={mode}
              hover={hover}
              snap={snap}
              onHover={setHover}
              onSelectCell={(r, c) => {
                if (mode === "sheet") setSelection({ kind: "sheet" });
                else if (mode === "row") setSelection({ kind: "row", r });
                else if (mode === "col") setSelection({ kind: "col", c });
                else setSelection({ kind: "label", r, c });
              }}
              onSelectRow={(r) => { setMode("row"); setSelection({ kind: "row", r }); }}
              onSelectCol={(c) => { setMode("col"); setSelection({ kind: "col", c }); }}
              onDragCell={(r, c, dx, dy) => {
                // Route drag to whichever level the current selection represents.
                // Default to the current mode when nothing is selected yet.
                const kind = selection?.kind ?? mode;
                const applySnap = (n: number) => (snap > 0 ? snapVal(n, snap) : n);
                if (kind === "sheet") {
                  const cur = state.sheet;
                  setSheetOffset({ x: applySnap(cur.x + dx), y: applySnap(cur.y + dy) });
                } else if (kind === "row") {
                  const rr = selection?.kind === "row" ? selection.r : r;
                  const cur = state.rows[rr] ?? ZERO;
                  setRowOffset(rr, { x: applySnap(cur.x + dx), y: applySnap(cur.y + dy) });
                } else if (kind === "col") {
                  const cc = selection?.kind === "col" ? selection.c : c;
                  const cur = state.cols[cc] ?? ZERO;
                  setColOffset(cc, { x: applySnap(cur.x + dx), y: applySnap(cur.y + dy) });
                } else {
                  const cur = state.labels[cellKey(r, c)] ?? ZERO;
                  setLabelOffset(r, c, { x: applySnap(cur.x + dx), y: applySnap(cur.y + dy) });
                }
              }}
            />
          ) : (
            <div className="text-sm text-muted-foreground">Select a label sheet to begin.</div>
          )}
        </div>

      </div>

      <ProfileDialog
        state={profileDlg}
        onClose={() => setProfileDlg(null)}
        onCreate={handleCreate}
        onRename={handleRename}
        onDuplicate={handleDuplicate}
        printers={printersQ.data ?? []}
        sheets={sheetsQ.data ?? []}
        currentPrinterId={printerId}
        currentSheetId={sheetId}
        currentProfileName={activeProfile?.name ?? ""}
      />
    </div>
  );
}

// ---------------- Selection editor ----------------

function SelectionEditor({
  selection, offset, onChange, snap, onNudge, onSelectSheet,
}: {
  selection: Selection;
  offset: XY;
  onChange: (o: XY) => void;
  snap: number;
  onNudge: (dx: number, dy: number) => void;
  onSelectSheet: () => void;
}) {
  const step = snap > 0 ? snap : 0.1;
  const label =
    !selection ? "Nothing selected"
    : selection.kind === "sheet" ? "Entire Sheet (blue)"
    : selection.kind === "row" ? `Row ${selection.r + 1} (green — all columns)`
    : selection.kind === "col" ? `Column ${selection.c + 1} (orange — all rows)`
    : `Label R${selection.r + 1} · C${selection.c + 1} (red)`;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="text-xs font-semibold">Selection</div>
        <Button size="sm" variant="outline" className="h-6 text-[11px] px-2" onClick={onSelectSheet}>
          <Move className="h-3 w-3 mr-1" /> Select Sheet
        </Button>
      </div>
      <div className="text-xs text-slate-700">{label}</div>
      {!selection ? (
        <div className="text-[11px] text-muted-foreground">
          Click any label, row header, column header, or "Select Sheet".
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-[11px]">X Offset (mm)</Label>
              <Input type="number" step={step} value={offset.x}
                onChange={(e) => onChange({ x: Number(e.target.value) || 0, y: offset.y })}
                className="h-8" />
            </div>
            <div>
              <Label className="text-[11px]">Y Offset (mm)</Label>
              <Input type="number" step={step} value={offset.y}
                onChange={(e) => onChange({ x: offset.x, y: Number(e.target.value) || 0 })}
                className="h-8" />
            </div>
          </div>
          <div>
            <Label className="text-[11px]">Nudge · arrows ({step}mm) · Shift+arrows (1mm)</Label>
            <div className="mt-1 grid grid-cols-3 gap-1 w-32">
              <div />
              <Button size="sm" variant="outline" className="h-7 p-0" onClick={() => onNudge(0, -step)}>↑</Button>
              <div />
              <Button size="sm" variant="outline" className="h-7 p-0" onClick={() => onNudge(-step, 0)}>←</Button>
              <div />
              <Button size="sm" variant="outline" className="h-7 p-0" onClick={() => onNudge(step, 0)}>→</Button>
              <div />
              <Button size="sm" variant="outline" className="h-7 p-0" onClick={() => onNudge(0, step)}>↓</Button>
              <div />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ---------------- Sheet canvas with rulers ----------------

function SheetCanvas({
  sheet, zoom, state, selection, mode, hover, snap,
  onHover, onSelectCell, onSelectRow, onSelectCol, onDragCell,
}: {
  sheet: SheetRow;
  zoom: number;
  state: ProfileState;
  selection: Selection;
  mode: "sheet" | "row" | "col" | "label";
  hover: { r: number; c: number } | null;
  snap: number;
  onHover: (h: { r: number; c: number } | null) => void;
  onSelectCell: (r: number, c: number) => void;
  onSelectRow: (r: number) => void;
  onSelectCol: (c: number) => void;
  onDragCell: (r: number, c: number, dx: number, dy: number) => void;
}) {
  const basePxPerMm = 2.5;
  const pxPerMm = basePxPerMm * zoom;
  const RULER = 24;

  const paperW = Number(sheet.paper_width_mm);
  const paperH = Number(sheet.paper_height_mm);
  const lw = Number(sheet.label_width_mm);
  const lh = Number(sheet.label_height_mm);
  const hg = Number(sheet.h_gap_mm);
  const vg = Number(sheet.v_gap_mm);
  const lm = Number(sheet.left_margin_mm);
  const tm = Number(sheet.top_margin_mm);

  const paperWpx = paperW * pxPerMm;
  const paperHpx = paperH * pxPerMm;

  const sheetSelected = selection?.kind === "sheet";

  return (
    <div className="inline-block">
      {/* Top-left corner + top ruler */}
      <div style={{ display: "flex" }}>
        <div style={{ width: RULER, height: RULER }} />
        <Ruler orientation="h" lengthMm={paperW} pxPerMm={pxPerMm} thickness={RULER} />
      </div>

      <div style={{ display: "flex" }}>
        {/* Left ruler */}
        <Ruler orientation="v" lengthMm={paperH} pxPerMm={pxPerMm} thickness={RULER} />

        {/* Column headers over the paper, then paper */}
        <div style={{ position: "relative" }}>
          {/* Column headers (rendered as overlay above paper) */}
          <div
            style={{
              position: "absolute", left: 0, top: -20,
              width: paperWpx, height: 18, pointerEvents: "none",
            }}
          >
            {Array.from({ length: sheet.columns }, (_, c) => {
              const x = (lm + c * (lw + hg)) * pxPerMm;
              const w = lw * pxPerMm;
              const active =
                selection?.kind === "col" && selection.c === c
                  ? "text-orange-600 bg-orange-100"
                  : "text-slate-600 hover:bg-slate-100";
              return (
                <button
                  key={c}
                  onClick={() => onSelectCol(c)}
                  className={cn("absolute text-[10px] font-semibold rounded-sm border border-transparent", active)}
                  style={{ left: x, width: w, top: 0, height: 18, pointerEvents: "auto" }}
                >
                  C{c + 1}
                </button>
              );
            })}
          </div>

          {/* Row headers */}
          <div style={{ position: "absolute", left: -22, top: 0, width: 20, height: paperHpx, pointerEvents: "none" }}>
            {Array.from({ length: sheet.rows }, (_, r) => {
              const y = (tm + r * (lh + vg)) * pxPerMm;
              const h = lh * pxPerMm;
              const active =
                selection?.kind === "row" && selection.r === r
                  ? "text-green-700 bg-green-100"
                  : "text-slate-600 hover:bg-slate-100";
              return (
                <button
                  key={r}
                  onClick={() => onSelectRow(r)}
                  className={cn("absolute text-[10px] font-semibold rounded-sm text-right pr-1", active)}
                  style={{ top: y, height: h, right: 0, width: 20, lineHeight: `${h}px`, pointerEvents: "auto" }}
                >
                  R{r + 1}
                </button>
              );
            })}
          </div>

          {/* Paper */}
          <div
            className={cn(
              "relative bg-white shadow-lg border-2 transition-colors",
              sheetSelected ? "border-blue-500" : "border-transparent",
            )}
            style={{
              width: paperWpx,
              height: paperHpx,
              backgroundImage:
                "linear-gradient(to right, rgba(0,0,0,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.04) 1px, transparent 1px)",
              backgroundSize: `${5 * pxPerMm}px ${5 * pxPerMm}px`,
            }}
            onClick={(e) => {
              if (e.target !== e.currentTarget) return;
              if (mode === "sheet") onSelectCell(0, 0);
            }}
            onMouseLeave={() => onHover(null)}
          >
            {Array.from({ length: sheet.rows }).map((_, r) =>
              Array.from({ length: sheet.columns }).map((_, c) => {
                const baseX = lm + c * (lw + hg);
                const baseY = tm + r * (lh + vg);
                const sheetO = state.sheet;
                const rowO = state.rows[r] ?? ZERO;
                const colO = state.cols[c] ?? ZERO;
                const lblO = state.labels[cellKey(r, c)] ?? ZERO;
                const totX = sheetO.x + rowO.x + colO.x + lblO.x;
                const totY = sheetO.y + rowO.y + colO.y + lblO.y;
                const rowSel = selection?.kind === "row" && selection.r === r;
                const colSel = selection?.kind === "col" && selection.c === c;
                const lblSel = selection?.kind === "label" && selection.r === r && selection.c === c;
                const rowHover = mode === "row" && hover?.r === r && !rowSel;
                const colHover = mode === "col" && hover?.c === c && !colSel;
                const sheetHover = mode === "sheet" && !sheetSelected && !!hover;
                const hasLabelOff = !isZero(lblO);

                let ring = "border-slate-400/70 bg-white hover:bg-slate-50";
                if (lblSel) ring = "border-red-500 bg-red-100/60 ring-2 ring-red-400";
                else if (rowSel) ring = "border-green-500 bg-green-50 ring-1 ring-green-400";
                else if (colSel) ring = "border-orange-500 bg-orange-50 ring-1 ring-orange-400";
                else if (sheetSelected) ring = "border-blue-400 bg-blue-50/60 ring-1 ring-blue-300";
                else if (rowHover) ring = "border-green-400 bg-green-50/60";
                else if (colHover) ring = "border-orange-400 bg-orange-50/60";
                else if (sheetHover) ring = "border-blue-300 bg-blue-50/40";
                else if (hasLabelOff) ring = "border-amber-500 bg-amber-50/70";

                return (
                  <DraggableLabel
                    key={`${r}:${c}`}
                    r={r} c={c}
                    x={(baseX + totX) * pxPerMm}
                    y={(baseY + totY) * pxPerMm}
                    w={lw * pxPerMm}
                    h={lh * pxPerMm}
                    pxPerMm={pxPerMm}
                    ringClass={ring}
                    labelOffset={lblO}
                    totOffset={{ x: totX, y: totY }}
                    onHover={(inside) => onHover(inside ? { r, c } : null)}
                    onSelect={() => onSelectCell(r, c)}
                    onDrag={(dx, dy) => onDragCell(r, c, dx, dy)}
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

// ---------------- Ruler ----------------

function Ruler({
  orientation, lengthMm, pxPerMm, thickness,
}: { orientation: "h" | "v"; lengthMm: number; pxPerMm: number; thickness: number }) {
  const lengthPx = lengthMm * pxPerMm;
  const ticks: React.ReactNode[] = [];
  for (let mm = 0; mm <= lengthMm; mm += 1) {
    const pos = mm * pxPerMm;
    const major = mm % 10 === 0;
    const mid = mm % 5 === 0 && !major;
    const size = major ? thickness * 0.55 : mid ? thickness * 0.35 : thickness * 0.2;
    if (orientation === "h") {
      ticks.push(<div key={mm} className="absolute bg-slate-400" style={{ left: pos, bottom: 0, width: 1, height: size }} />);
      if (major)
        ticks.push(
          <div key={`t${mm}`} className="absolute text-[9px] text-slate-500" style={{ left: pos + 2, top: 2 }}>{mm}</div>,
        );
    } else {
      ticks.push(<div key={mm} className="absolute bg-slate-400" style={{ top: pos, right: 0, height: 1, width: size }} />);
      if (major)
        ticks.push(
          <div key={`t${mm}`} className="absolute text-[9px] text-slate-500"
            style={{ top: pos + 2, left: 2, writingMode: "vertical-rl" }}>{mm}</div>,
        );
    }
  }
  return (
    <div
      className="relative bg-slate-50 border-slate-300"
      style={{
        width: orientation === "h" ? lengthPx : thickness,
        height: orientation === "h" ? thickness : lengthPx,
        borderRightWidth: orientation === "v" ? 1 : 0,
        borderBottomWidth: orientation === "h" ? 1 : 0,
        borderStyle: "solid",
      }}
    >
      {ticks}
    </div>
  );
}

// ---------------- Draggable label ----------------

function DraggableLabel({
  r, c, x, y, w, h, pxPerMm, ringClass, labelOffset, totOffset, onSelect, onDrag, onHover, snap,
}: {
  r: number; c: number; x: number; y: number; w: number; h: number; pxPerMm: number;
  ringClass: string;
  labelOffset: XY;
  totOffset: XY;
  onSelect: () => void;
  onDrag: (dxMm: number, dyMm: number) => void;
  onHover?: (inside: boolean) => void;
  snap: number;
}) {
  const dragRef = useRef<{ x: number; y: number; accX: number; accY: number } | null>(null);
  const [live, setLive] = useState<{ dx: number; dy: number } | null>(null);

  function onPointerDown(e: React.PointerEvent) {
    e.stopPropagation();
    onSelect();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, accX: 0, accY: 0 };
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!dragRef.current) return;
    const dxMm = (e.clientX - dragRef.current.x) / pxPerMm;
    const dyMm = (e.clientY - dragRef.current.y) / pxPerMm;
    setLive({ dx: dxMm, dy: dyMm });
    if (snap <= 0) {
      const stepX = dxMm - dragRef.current.accX;
      const stepY = dyMm - dragRef.current.accY;
      if (Math.abs(stepX) > 0.001 || Math.abs(stepY) > 0.001) {
        onDrag(stepX, stepY);
        dragRef.current.accX += stepX;
        dragRef.current.accY += stepY;
      }
    } else {
      const stepX = Math.trunc((dxMm - dragRef.current.accX) / snap) * snap;
      const stepY = Math.trunc((dyMm - dragRef.current.accY) / snap) * snap;
      if (stepX !== 0 || stepY !== 0) {
        onDrag(stepX, stepY);
        dragRef.current.accX += stepX;
        dragRef.current.accY += stepY;
      }
    }
  }
  function onPointerUp(e: React.PointerEvent) {
    dragRef.current = null;
    setLive(null);
    try { (e.target as HTMLElement).releasePointerCapture(e.pointerId); } catch {}
  }

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onMouseEnter={() => onHover?.(true)}
      onMouseLeave={() => onHover?.(false)}
      className={cn(
        "absolute select-none cursor-move flex items-center justify-center border transition-colors",
        ringClass,
      )}
      style={{ left: x, top: y, width: w, height: h, boxSizing: "border-box" }}
      title={`R${r + 1} C${c + 1} · total X ${totOffset.x.toFixed(2)} Y ${totOffset.y.toFixed(2)} mm`}
    >
      <div className="absolute border border-dashed border-slate-300/70 pointer-events-none" style={{ inset: Math.min(w, h) * 0.06 }} />
      <div className="absolute rounded-full bg-slate-500 pointer-events-none"
        style={{ width: 3, height: 3, left: "50%", top: "50%", transform: "translate(-50%, -50%)" }} />
      <div className="text-[9px] text-slate-500 pointer-events-none leading-tight text-center">
        R{r + 1}·C{c + 1}
        {(!isZero(labelOffset) || live) && (
          <div className="text-amber-700 font-mono">
            {(live ? live.dx : labelOffset.x).toFixed(2)},{(live ? live.dy : labelOffset.y).toFixed(2)}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------- Profile dialogs ----------------

function ProfileDialog({
  state, onClose, onCreate, onRename, onDuplicate, printers, sheets,
  currentPrinterId, currentSheetId, currentProfileName,
}: {
  state:
    | { kind: "create" }
    | { kind: "rename"; id: string; name: string }
    | { kind: "duplicate" }
    | null;
  onClose: () => void;
  onCreate: (name: string, makeDefault: boolean) => void;
  onRename: (id: string, name: string) => void;
  onDuplicate: (targetPrinterId: string, targetSheetId: string, newName: string) => void;
  printers: PrinterRow[];
  sheets: SheetRow[];
  currentPrinterId: string | null;
  currentSheetId: string | null;
  currentProfileName: string;
}) {
  const [name, setName] = useState("");
  const [makeDefault, setMakeDefault] = useState(true);
  const [targetPrinter, setTargetPrinter] = useState<string | null>(null);
  const [targetSheet, setTargetSheet] = useState<string | null>(null);

  useEffect(() => {
    if (!state) return;
    if (state.kind === "create") { setName("New profile"); setMakeDefault(true); }
    else if (state.kind === "rename") setName(state.name);
    else if (state.kind === "duplicate") {
      setName(`${currentProfileName} copy`);
      setTargetPrinter(currentPrinterId);
      setTargetSheet(currentSheetId);
    }
  }, [state, currentProfileName, currentPrinterId, currentSheetId]);

  if (!state) return null;

  return (
    <Dialog open={!!state} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {state.kind === "create" && "Create alignment profile"}
            {state.kind === "rename" && "Rename profile"}
            {state.kind === "duplicate" && "Duplicate profile"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Profile name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          {state.kind === "create" && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} />
              Set as default for this printer + sheet
            </label>
          )}
          {state.kind === "duplicate" && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Target printer</Label>
                <Select value={targetPrinter ?? ""} onValueChange={setTargetPrinter}>
                  <SelectTrigger className="h-9"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    {printers.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Target sheet</Label>
                <Select value={targetSheet ?? ""} onValueChange={setTargetSheet}>
                  <SelectTrigger className="h-9"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    {sheets.map((s) => <SelectItem key={s.id} value={s.id}>{s.sheet_name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => {
              const nm = name.trim();
              if (!nm) { toast.error("Name required"); return; }
              if (state.kind === "create") onCreate(nm, makeDefault);
              else if (state.kind === "rename") onRename(state.id, nm);
              else if (state.kind === "duplicate") {
                if (!targetPrinter || !targetSheet) { toast.error("Choose printer + sheet"); return; }
                onDuplicate(targetPrinter, targetSheet, nm);
              }
              onClose();
            }}
          >
            {state.kind === "rename" ? "Rename" : state.kind === "duplicate" ? "Duplicate" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
