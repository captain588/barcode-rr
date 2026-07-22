import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, RefreshCw, LayoutGrid } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/label-sheets")({
  component: LabelSheetsPage,
  head: () => ({
    meta: [
      { title: "Label Sheets · LabelForge" },
      { name: "description", content: "Manage label sheet layouts used for printing." },
    ],
  }),
});

type SheetRow = {
  id: string;
  user_id: string;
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
  dpi: number;
  status: string;
};

const PAPER_PRESETS: Record<string, { w: number; h: number }> = {
  A4: { w: 210, h: 297 },
  A3: { w: 297, h: 420 },
  A5: { w: 148, h: 210 },
  Letter: { w: 215.9, h: 279.4 },
  Legal: { w: 215.9, h: 355.6 },
  Custom: { w: 210, h: 297 },
};

function LabelSheetsPage() {
  const qc = useQueryClient();
  const [userId, setUserId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<SheetRow | null>(null);
  const [open, setOpen] = useState(false);
  const [toDelete, setToDelete] = useState<SheetRow | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? ""));
  }, []);

  const sheetsQ = useQuery({
    queryKey: ["label_sheets"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("label_sheets")
        .select("*")
        .order("sheet_name");
      if (error) throw error;
      return (data ?? []) as SheetRow[];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sheetsQ.data ?? [];
    return (sheetsQ.data ?? []).filter(
      (s) =>
        s.sheet_name.toLowerCase().includes(q) ||
        s.paper_size.toLowerCase().includes(q),
    );
  }, [sheetsQ.data, search]);

  async function doDelete() {
    if (!toDelete) return;
    const { error } = await supabase.from("label_sheets").delete().eq("id", toDelete.id);
    if (error) toast.error(error.message);
    else {
      toast.success("Sheet deleted");
      qc.invalidateQueries({ queryKey: ["label_sheets"] });
    }
    setToDelete(null);
  }

  return (
    <div className="p-6 h-full flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-md bg-primary/10 flex items-center justify-center">
          <LayoutGrid className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h1 className="text-lg font-semibold leading-tight">Label Sheet Library</h1>
          <p className="text-xs text-muted-foreground">
            Manage the physical sheet layouts used when printing labels.
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Input
            placeholder="Search sheets…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => qc.invalidateQueries({ queryKey: ["label_sheets"] })}
          >
            <RefreshCw className="h-4 w-4 mr-1" /> Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus className="h-4 w-4 mr-1" /> New sheet
          </Button>
        </div>
      </div>

      <div className="flex-1 min-h-0 rounded-md border bg-white overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Sheet name</TableHead>
              <TableHead>Paper</TableHead>
              <TableHead className="text-right">Rows × Cols</TableHead>
              <TableHead className="text-right">Label size (mm)</TableHead>
              <TableHead className="text-right">Gap (mm)</TableHead>
              <TableHead className="text-right">Margins (mm)</TableHead>
              <TableHead>DPI</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[110px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {sheetsQ.isLoading && (
              <TableRow>
                <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                  Loading…
                </TableCell>
              </TableRow>
            )}
            {!sheetsQ.isLoading && filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                  No sheets yet. Click <b>New sheet</b> to add one.
                </TableCell>
              </TableRow>
            )}
            {filtered.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-medium">{s.sheet_name}</TableCell>
                <TableCell>
                  {s.paper_size} · {Number(s.paper_width_mm)}×{Number(s.paper_height_mm)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {s.rows} × {s.columns} ({s.rows * s.columns})
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {Number(s.label_width_mm)} × {Number(s.label_height_mm)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {Number(s.h_gap_mm)} / {Number(s.v_gap_mm)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {Number(s.left_margin_mm)} / {Number(s.top_margin_mm)}
                </TableCell>
                <TableCell>{s.dpi}</TableCell>
                <TableCell>
                  <Badge
                    variant="outline"
                    className={
                      s.status === "active"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-slate-50 text-slate-600"
                    }
                  >
                    {s.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => {
                      setEditing(s);
                      setOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-destructive"
                    onClick={() => setToDelete(s)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {open && (
        <SheetEditor
          userId={userId}
          initial={editing}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            qc.invalidateQueries({ queryKey: ["label_sheets"] });
          }}
        />
      )}

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete sheet?</AlertDialogTitle>
            <AlertDialogDescription>
              This will unlink it from any templates that use it. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={doDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* -------------------- Editor with live A4 preview -------------------- */

function SheetEditor({
  userId,
  initial,
  onClose,
  onSaved,
}: {
  userId: string;
  initial: SheetRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState({
    sheet_name: initial?.sheet_name ?? "",
    paper_size: initial?.paper_size ?? "A4",
    paper_width_mm: Number(initial?.paper_width_mm ?? 210),
    paper_height_mm: Number(initial?.paper_height_mm ?? 297),
    rows: initial?.rows ?? 13,
    columns: initial?.columns ?? 5,
    label_width_mm: Number(initial?.label_width_mm ?? 38.1),
    label_height_mm: Number(initial?.label_height_mm ?? 21.2),
    h_gap_mm: Number(initial?.h_gap_mm ?? 2.5),
    v_gap_mm: Number(initial?.v_gap_mm ?? 0),
    left_margin_mm: Number(initial?.left_margin_mm ?? 4.75),
    top_margin_mm: Number(initial?.top_margin_mm ?? 10.7),
    dpi: initial?.dpi ?? 300,
    status: initial?.status ?? "active",
  });

  function upd<K extends keyof typeof f>(k: K, v: (typeof f)[K]) {
    setF((s) => ({ ...s, [k]: v }));
  }

  function pickPaper(p: string) {
    const preset = PAPER_PRESETS[p];
    setF((s) => ({
      ...s,
      paper_size: p,
      paper_width_mm: preset?.w ?? s.paper_width_mm,
      paper_height_mm: preset?.h ?? s.paper_height_mm,
    }));
  }

  const usedW =
    f.left_margin_mm * 2 + f.columns * f.label_width_mm + Math.max(0, f.columns - 1) * f.h_gap_mm;
  const usedH =
    f.top_margin_mm * 2 + f.rows * f.label_height_mm + Math.max(0, f.rows - 1) * f.v_gap_mm;
  const fitsW = usedW <= f.paper_width_mm + 0.01;
  const fitsH = usedH <= f.paper_height_mm + 0.01;

  async function save() {
    if (!f.sheet_name.trim()) return toast.error("Sheet name is required");
    if (f.rows < 1 || f.columns < 1) return toast.error("Rows and columns must be at least 1");
    if (!fitsW || !fitsH)
      return toast.error("Layout does not fit paper size. Reduce rows/columns/gaps or margins.");
    setSaving(true);
    const payload = { ...f, user_id: userId };
    const q = initial
      ? supabase.from("label_sheets").update(payload).eq("id", initial.id)
      : supabase.from("label_sheets").insert(payload);
    const { error } = await q;
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(initial ? "Sheet updated" : "Sheet created");
    onSaved();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{initial ? "Edit label sheet" : "New label sheet"}</DialogTitle>
          <DialogDescription>
            Define how labels are laid out on a physical sheet. The preview updates live.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-[1fr_360px] gap-6">
          {/* form */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5 col-span-2">
                <Label>Sheet name *</Label>
                <Input
                  value={f.sheet_name}
                  onChange={(e) => upd("sheet_name", e.target.value)}
                  placeholder="e.g. True Ally ST65 (A4 65 Labels)"
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label>Paper size</Label>
                <Select value={f.paper_size} onValueChange={pickPaper}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.keys(PAPER_PRESETS).map((k) => (
                      <SelectItem key={k} value={k}>{k}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={f.status} onValueChange={(v) => upd("status", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <NumField label="Paper W (mm)" v={f.paper_width_mm} on={(v) => upd("paper_width_mm", v)} />
              <NumField label="Paper H (mm)" v={f.paper_height_mm} on={(v) => upd("paper_height_mm", v)} />
              <NumField label="Rows" v={f.rows} on={(v) => upd("rows", Math.max(1, Math.round(v)))} step="1" />
              <NumField label="Columns" v={f.columns} on={(v) => upd("columns", Math.max(1, Math.round(v)))} step="1" />
              <NumField label="Label W (mm)" v={f.label_width_mm} on={(v) => upd("label_width_mm", v)} />
              <NumField label="Label H (mm)" v={f.label_height_mm} on={(v) => upd("label_height_mm", v)} />
              <NumField label="H gap (mm)" v={f.h_gap_mm} on={(v) => upd("h_gap_mm", v)} />
              <NumField label="V gap (mm)" v={f.v_gap_mm} on={(v) => upd("v_gap_mm", v)} />
              <NumField label="Left margin (mm)" v={f.left_margin_mm} on={(v) => upd("left_margin_mm", v)} />
              <NumField label="Top margin (mm)" v={f.top_margin_mm} on={(v) => upd("top_margin_mm", v)} />
              <NumField label="DPI" v={f.dpi} on={(v) => upd("dpi", Math.max(72, Math.round(v)))} step="1" />
            </div>

            <div className="rounded-md border bg-slate-50 p-3 text-xs">
              <div className="flex justify-between">
                <span>Total labels per sheet</span>
                <b className="tabular-nums">{f.rows * f.columns}</b>
              </div>
              <div className="flex justify-between">
                <span>Used width</span>
                <span className={fitsW ? "text-emerald-700" : "text-red-600"}>
                  {usedW.toFixed(1)} / {f.paper_width_mm} mm
                </span>
              </div>
              <div className="flex justify-between">
                <span>Used height</span>
                <span className={fitsH ? "text-emerald-700" : "text-red-600"}>
                  {usedH.toFixed(1)} / {f.paper_height_mm} mm
                </span>
              </div>
            </div>
          </div>

          {/* preview */}
          <SheetPreview {...f} />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NumField({
  label, v, on, step = "0.1",
}: { label: string; v: number; on: (v: number) => void; step?: string }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input type="number" step={step} value={v} onChange={(e) => on(Number(e.target.value))} />
    </div>
  );
}

function SheetPreview(props: {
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
}) {
  const MAX_H = 460;
  const scale = MAX_H / props.paper_height_mm;
  const w = props.paper_width_mm * scale;
  const h = props.paper_height_mm * scale;
  const labels: Array<{ x: number; y: number; w: number; h: number }> = [];
  for (let r = 0; r < props.rows; r++) {
    for (let c = 0; c < props.columns; c++) {
      const x = props.left_margin_mm + c * (props.label_width_mm + props.h_gap_mm);
      const y = props.top_margin_mm + r * (props.label_height_mm + props.v_gap_mm);
      labels.push({
        x: x * scale,
        y: y * scale,
        w: props.label_width_mm * scale,
        h: props.label_height_mm * scale,
      });
    }
  }
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="text-xs text-muted-foreground">Live sheet preview</div>
      <div
        className="relative bg-white border shadow-sm"
        style={{ width: w, height: h }}
      >
        {labels.map((l, i) => (
          <div
            key={i}
            className="absolute bg-primary/10 border border-primary/40"
            style={{ left: l.x, top: l.y, width: l.w, height: l.h }}
          />
        ))}
      </div>
      <div className="text-[10px] text-muted-foreground tabular-nums">
        {props.paper_width_mm}×{props.paper_height_mm} mm · {labels.length} labels
      </div>
    </div>
  );
}
