// Build 07D — Batch Printing panel.
// Self-contained: reuses the existing PDF engine, calibration, and print history.
// Rendered inside PrintWorkspace (right sidebar, below Print Queue).

import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Layers3,
  ChevronDown,
  ChevronRight,
  Plus,
  Upload,
  Trash2,
  Copy,
  Play,
  X,
  CheckCircle2,
  AlertTriangle,
  Clock,
  FileDown,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { PDFDocument } from "pdf-lib";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

import { generateLabelSheetPdf, validatePdfInputs } from "@/lib/pdf-engine";
import { loadCellOffsets } from "@/lib/print-alignment";
import { loadHardwareOffset } from "@/lib/printer-compensation";

import type { PrinterRow } from "@/components/print/PrinterManagerDialog";
import type { DesignObject } from "@/components/designer/types";
import type { BoundProduct } from "@/components/designer/productBinding";

type ProductRow = {
  id: string;
  product_code: string;
  barcode: string;
  model_name: string;
  model_number: string | null;
  brand: string | null;
  category: string;
  color: string | null;
  size: string | null;
  mrp: number;
  selling_price: number | null;
  cost_price: number | null;
  hsn_code: string | null;
  country_of_origin: string | null;
  description: string | null;
  weight: number | null;
};

type TemplateRow = {
  id: string;
  template_code: string;
  template_name: string;
  label_width_mm: number;
  label_height_mm: number;
  orientation: string;
  status: string;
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
  dpi: number;
  status: string;
};

type BatchRow = {
  id: string;
  productId: string | null;
  productCodeRaw: string;
  quantity: number;
  copies: number;
  templateId: string | null;
  sheetId: string | null;
  status: "idle" | "invalid" | "queued" | "running" | "completed" | "failed";
  message?: string;
  errors: string[];
};

type BatchMode = "sequential" | "merge" | "one-per-product";

export function BatchPrintingPanel({
  activePrinter,
}: {
  activePrinter: PrinterRow | null;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [mode, setMode] = useState<BatchMode>("sequential");
  const [skipInvalid, setSkipInvalid] = useState(true);
  const [stopOnError, setStopOnError] = useState(false);
  const [running, setRunning] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [progress, setProgress] = useState<{
    total: number;
    done: number;
    failed: number;
    current: string;
    startedAt: number;
  } | null>(null);
  const [summary, setSummary] = useState<null | {
    products: number;
    labels: number;
    ok: number;
    failed: number;
    ms: number;
  }>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const productsQ = useQuery({
    queryKey: ["print_products"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select(
          "id, product_code, barcode, model_name, model_number, brand, category, color, size, mrp, selling_price, cost_price, hsn_code, country_of_origin, description, weight",
        )
        .eq("is_active", true)
        .order("model_name");
      if (error) throw error;
      return (data ?? []) as ProductRow[];
    },
  });

  const templatesQ = useQuery({
    queryKey: ["print_templates"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("label_templates")
        .select(
          "id, template_code, template_name, label_width_mm, label_height_mm, orientation, status",
        )
        .order("template_name");
      if (error) throw error;
      return (data ?? []) as TemplateRow[];
    },
  });

  const sheetsQ = useQuery({
    queryKey: ["print_sheets"],
    queryFn: async () => {
      const { data, error } = await supabase.from("label_sheets").select("*").order("sheet_name");
      if (error) throw error;
      return (data ?? []) as SheetRow[];
    },
  });

  const productByCode = useMemo(() => {
    const m = new Map<string, ProductRow>();
    for (const p of productsQ.data ?? []) m.set(p.product_code.toLowerCase(), p);
    return m;
  }, [productsQ.data]);

  const templateByAny = useMemo(() => {
    const m = new Map<string, TemplateRow>();
    for (const t of templatesQ.data ?? []) {
      m.set(t.id, t);
      m.set(t.template_code.toLowerCase(), t);
      m.set(t.template_name.toLowerCase(), t);
    }
    return m;
  }, [templatesQ.data]);

  const sheetByAny = useMemo(() => {
    const m = new Map<string, SheetRow>();
    for (const s of sheetsQ.data ?? []) {
      m.set(s.id, s);
      m.set(s.sheet_name.toLowerCase(), s);
    }
    return m;
  }, [sheetsQ.data]);

  function validateRow(r: BatchRow): BatchRow {
    const errors: string[] = [];
    if (!r.productId) errors.push("Unknown product code");
    if (!Number.isFinite(r.quantity) || r.quantity <= 0) errors.push("Invalid quantity");
    if (!Number.isFinite(r.copies) || r.copies <= 0) errors.push("Invalid copies");
    if (r.templateId && !templateByAny.get(r.templateId) && !templatesQ.data?.some(t => t.id === r.templateId))
      errors.push("Template not found");
    if (r.sheetId && !sheetByAny.get(r.sheetId) && !sheetsQ.data?.some(s => s.id === r.sheetId))
      errors.push("Label sheet not found");
    return { ...r, errors, status: errors.length ? "invalid" : r.status === "invalid" ? "idle" : r.status };
  }

  function addManual(productId: string, quantity: number, copies: number, templateId?: string | null, sheetId?: string | null) {
    const p = (productsQ.data ?? []).find(x => x.id === productId);
    if (!p) return;
    const row: BatchRow = {
      id: crypto.randomUUID(),
      productId: p.id,
      productCodeRaw: p.product_code,
      quantity,
      copies,
      templateId: templateId ?? null,
      sheetId: sheetId ?? null,
      status: "idle",
      errors: [],
    };
    setRows(rs => [...rs, validateRow(row)]);
  }

  async function handleFile(file: File) {
    const ext = file.name.split(".").pop()?.toLowerCase();
    try {
      let records: any[] = [];
      if (ext === "csv") {
        const text = await file.text();
        const parsed = Papa.parse(text, { header: true, skipEmptyLines: true, transformHeader: h => h.trim() });
        records = parsed.data as any[];
      } else if (ext === "xlsx" || ext === "xls") {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: "array" });
        const first = wb.Sheets[wb.SheetNames[0]];
        records = XLSX.utils.sheet_to_json(first);
      } else {
        toast.error("Unsupported file. Use .csv, .xlsx, or .xls");
        return;
      }

      if (records.length === 0) {
        toast.error("File contains no rows.");
        return;
      }

      const newRows: BatchRow[] = records.map((rec) => {
        const norm: Record<string, any> = {};
        for (const k of Object.keys(rec)) norm[k.trim().toLowerCase().replace(/\s+/g, "_")] = rec[k];
        const code = String(norm.product_code ?? norm.code ?? norm.sku ?? "").trim();
        const qty = Number(norm.quantity ?? norm.qty ?? 1);
        const copies = Number(norm.copies ?? 1);
        const tplRaw = String(norm.template ?? "").trim();
        const shtRaw = String(norm.label_sheet ?? norm.sheet ?? "").trim();
        const product = code ? productByCode.get(code.toLowerCase()) : undefined;
        const template = tplRaw ? templateByAny.get(tplRaw.toLowerCase()) : undefined;
        const sheet = shtRaw ? sheetByAny.get(shtRaw.toLowerCase()) : undefined;
        const row: BatchRow = {
          id: crypto.randomUUID(),
          productId: product?.id ?? null,
          productCodeRaw: code || "(missing)",
          quantity: qty,
          copies: copies || 1,
          templateId: template?.id ?? null,
          sheetId: sheet?.id ?? null,
          status: "idle",
          errors: [],
        };
        const validated = validateRow(row);
        if (tplRaw && !template) validated.errors.push(`Template "${tplRaw}" not found`);
        if (shtRaw && !sheet) validated.errors.push(`Sheet "${shtRaw}" not found`);
        if (validated.errors.length) validated.status = "invalid";
        return validated;
      });

      const valid = newRows.filter(r => r.status !== "invalid").length;
      const invalid = newRows.length - valid;
      setRows(rs => [...rs, ...newRows]);
      toast.success(`Imported ${newRows.length} rows (${valid} valid, ${invalid} invalid).`);
    } catch (e: any) {
      toast.error(`Import failed: ${e?.message ?? "unknown"}`);
    }
  }

  function updateRow(id: string, patch: Partial<BatchRow>) {
    setRows(rs => rs.map(r => (r.id === id ? validateRow({ ...r, ...patch }) : r)));
  }

  function removeRow(id: string) {
    setRows(rs => rs.filter(r => r.id !== id));
  }

  function duplicateRow(id: string) {
    setRows(rs => {
      const idx = rs.findIndex(r => r.id === id);
      if (idx < 0) return rs;
      const copy = { ...rs[idx], id: crypto.randomUUID(), status: "idle" as const, message: undefined };
      return [...rs.slice(0, idx + 1), copy, ...rs.slice(idx + 1)];
    });
  }

  function loadProductObjects(templateId: string) {
    return supabase
      .from("template_objects")
      .select("*")
      .eq("template_id", templateId)
      .order("layer_order", { ascending: true });
  }

  async function fetchProfileFor(productId: string) {
    const { data } = await supabase
      .from("print_profiles")
      .select("template_id, label_sheet_id")
      .eq("product_id", productId)
      .maybeSingle();
    return data as { template_id: string | null; label_sheet_id: string | null } | null;
  }

  async function runBatch() {
    if (!activePrinter) {
      toast.error("No printer selected. Configure a printer first.");
      return;
    }
    if (!activePrinter.calibrated) {
      toast.error(`Printer "${activePrinter.name}" is not calibrated.`);
      return;
    }
    const eligible = rows.filter(r => (skipInvalid ? r.status !== "invalid" : true));
    if (eligible.length === 0) {
      toast.error("Nothing to print.");
      return;
    }

    setRunning(true);
    setSummary(null);
    const startedAt = performance.now();
    setProgress({ total: eligible.length, done: 0, failed: 0, current: "", startedAt });

    const producedBlobs: { blob: Blob; fileName: string; productName: string }[] = [];
    let okCount = 0;
    let failCount = 0;
    let totalLabels = 0;

    const { data: u } = await supabase.auth.getUser();
    const userId = u.user?.id ?? null;
    const userEmail = u.user?.email ?? null;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (row.status === "invalid" && skipInvalid) continue;
      if (row.status === "invalid" && !skipInvalid) {
        setRows(rs => rs.map(r => r.id === row.id ? { ...r, status: "failed", message: row.errors.join("; ") } : r));
        failCount++;
        if (stopOnError) break;
        continue;
      }
      const product = (productsQ.data ?? []).find(p => p.id === row.productId);
      if (!product) {
        setRows(rs => rs.map(r => r.id === row.id ? { ...r, status: "failed", message: "Product missing" } : r));
        failCount++;
        setProgress(p => p ? { ...p, failed: p.failed + 1 } : p);
        if (stopOnError) break;
        continue;
      }

      setRows(rs => rs.map(r => r.id === row.id ? { ...r, status: "running", message: "Preparing…" } : r));
      setProgress(p => p ? { ...p, current: product.model_name } : p);

      try {
        // Resolve template + sheet: explicit row override → product's print profile
        let templateId = row.templateId;
        let sheetId = row.sheetId;
        if (!templateId || !sheetId) {
          const prof = await fetchProfileFor(product.id);
          if (!templateId) templateId = prof?.template_id ?? null;
          if (!sheetId) sheetId = prof?.label_sheet_id ?? null;
        }
        if (!templateId) throw new Error("No template (row or profile).");
        if (!sheetId) throw new Error("No label sheet (row or profile).");

        const template = (templatesQ.data ?? []).find(t => t.id === templateId);
        const sheet = (sheetsQ.data ?? []).find(s => s.id === sheetId);
        if (!template) throw new Error("Template not found.");
        if (!sheet) throw new Error("Label sheet not found.");

        const objRes = await loadProductObjects(template.id);
        if (objRes.error) throw objRes.error;
        const objects: DesignObject[] = (objRes.data ?? []).map((r: any) => {
          const props = (r.properties as Record<string, unknown>) || {};
          const { __name, __groupId, ...rest } = props as any;
          return {
            id: r.id,
            type: r.object_type,
            x: Number(r.x_mm),
            y: Number(r.y_mm),
            w: Number(r.width_mm),
            h: Number(r.height_mm),
            rotation: r.rotation,
            layer: r.layer_order,
            locked: r.locked,
            visible: r.visible,
            opacity: Number(r.opacity),
            props: rest,
            name: __name,
            groupId: __groupId ?? null,
          };
        });

        const bound: BoundProduct = {
          id: product.id,
          product_code: product.product_code,
          model_number: product.model_number,
          model_name: product.model_name,
          brand: product.brand,
          category: product.category,
          color: product.color,
          size: product.size,
          mrp: Number(product.mrp),
          selling_price: product.selling_price != null ? Number(product.selling_price) : null,
          cost_price: product.cost_price != null ? Number(product.cost_price) : null,
          hsn_code: product.hsn_code,
          country_of_origin: product.country_of_origin,
          description: product.description,
          weight: product.weight != null ? Number(product.weight) : null,
          barcode: product.barcode,
        };

        const labelsToPrint = Math.max(1, row.quantity) * Math.max(1, row.copies);

        const pre = validatePdfInputs({
          template, sheet, objects, product: bound,
          productName: product.model_name, totalLabels: labelsToPrint,
        });
        if (!pre.ok) throw new Error(pre.message);

        const cellOffsets = await loadCellOffsets(activePrinter.id, sheet.id);
        const hardwareOffset = await loadHardwareOffset();
        const doc = generateLabelSheetPdf({
          template,
          sheet,
          objects,
          product: bound,
          productName: product.model_name,
          totalLabels: labelsToPrint,
          calibration: {
            hOffsetMm: Number(activePrinter.h_offset_mm) || 0,
            vOffsetMm: Number(activePrinter.v_offset_mm) || 0,
            scale: Number(activePrinter.scale) || 1,
          },
          cellOffsets,
          hardwareOffset,
          settings: { copies: 1, autoRotate: true, orientation: "auto", fitPage: false, collate: true },
        });

        const raw = doc.output("blob") as Blob;
        const blob = raw.type === "application/pdf" ? raw : new Blob([raw], { type: "application/pdf" });
        if (!blob || blob.size < 100) throw new Error("PDF empty");
        const fileName = `${template.template_name}-${product.product_code}-${new Date().toISOString().replace(/[:.]/g, "-")}.pdf`;

        producedBlobs.push({ blob, fileName, productName: product.model_name });
        totalLabels += labelsToPrint;
        okCount++;

        // History insert per product
        if (userId) {
          const jobId = crypto.randomUUID();
          await supabase.from("print_history").insert({
            user_id: userId,
            print_job_id: jobId,
            product_id: product.id,
            template_id: template.id,
            label_sheet_id: sheet.id,
            printer_id: activePrinter.id,
            printer_profile_id: null,
            printer_name: activePrinter.name,
            product_code: product.product_code,
            product_name: product.model_name,
            template_name: template.template_name,
            sheet_name: sheet.sheet_name,
            copies: row.copies,
            labels_per_product: row.quantity,
            labels_printed: labelsToPrint,
            pdf_reference: fileName,
            pdf_byte_size: blob.size,
            calibration_reference: {
              hOffsetMm: Number(activePrinter.h_offset_mm) || 0,
              vOffsetMm: Number(activePrinter.v_offset_mm) || 0,
              scale: Number(activePrinter.scale) || 1,
            },
            print_settings: {
              copies: 1, autoRotate: true, orientation: "auto", fitPage: false, collate: true,
              batch: true, batchMode: mode,
            },
            status: "completed",
            message: `Batch print (${mode})`,
            printed_by: userEmail,
          });
        }

        setRows(rs => rs.map(r => r.id === row.id ? { ...r, status: "completed", message: `${labelsToPrint} labels` } : r));
        setProgress(p => p ? { ...p, done: p.done + 1 } : p);
      } catch (e: any) {
        const msg = e?.message ?? "Failed";
        setRows(rs => rs.map(r => r.id === row.id ? { ...r, status: "failed", message: msg } : r));
        setProgress(p => p ? { ...p, failed: p.failed + 1 } : p);
        failCount++;
        if (stopOnError) break;
      }
    }

    qc.invalidateQueries({ queryKey: ["print_history"] });

    // Deliver output based on mode
    try {
      if (producedBlobs.length > 0) {
        if (mode === "merge") {
          const merged = await PDFDocument.create();
          for (const item of producedBlobs) {
            const src = await PDFDocument.load(await item.blob.arrayBuffer());
            const pages = await merged.copyPages(src, src.getPageIndices());
            pages.forEach(p => merged.addPage(p));
          }
          const bytes = await merged.save();
          triggerDownload(new Blob([bytes as BlobPart], { type: "application/pdf" }), `batch-${Date.now()}.pdf`);
        } else if (mode === "one-per-product") {
          for (const item of producedBlobs) triggerDownload(item.blob, item.fileName);
        } else {
          // sequential — open first for immediate print, download the rest
          triggerDownload(producedBlobs[0].blob, producedBlobs[0].fileName);
          for (let i = 1; i < producedBlobs.length; i++) triggerDownload(producedBlobs[i].blob, producedBlobs[i].fileName);
        }
      }
    } catch (e: any) {
      toast.error(`Output failed: ${e?.message ?? "unknown"}`);
    }

    setRunning(false);
    setSummary({
      products: okCount,
      labels: totalLabels,
      ok: okCount,
      failed: failCount,
      ms: performance.now() - startedAt,
    });
    setProgress(null);
    toast.success(`Batch complete · ${okCount} ok · ${failCount} failed`);
  }

  const validCount = rows.filter(r => r.status !== "invalid").length;
  const invalidCount = rows.length - validCount;
  const totalLabelsPlanned = rows
    .filter(r => r.status !== "invalid")
    .reduce((s, r) => s + Math.max(0, r.quantity) * Math.max(0, r.copies), 0);

  const eta = progress
    ? formatEta(((performance.now() - progress.startedAt) / Math.max(1, progress.done)) * (progress.total - progress.done))
    : "—";

  return (
    <div className="border-t bg-white">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full px-3 py-2 flex items-center justify-between hover:bg-slate-50 border-b"
      >
        <div className="flex items-center gap-2">
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          <Layers3 className="h-3.5 w-3.5 text-slate-500" />
          <span className="text-[11px] font-semibold uppercase text-slate-600">Batch Printing</span>
        </div>
        {rows.length > 0 && (
          <Badge variant="outline" className="text-[10px]">
            {rows.length} · {totalLabelsPlanned} labels
          </Badge>
        )}
      </button>

      {open && (
        <div className="p-3 space-y-3">
          {/* Actions */}
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1" onClick={() => setAddOpen(true)}>
              <Plus className="h-3 w-3" /> Add Product
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1" onClick={() => fileRef.current?.click()}>
              <Upload className="h-3 w-3" /> Import
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = "";
              }}
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-[11px] gap-1 text-red-600 ml-auto"
              onClick={() => { setRows([]); setSummary(null); }}
              disabled={rows.length === 0 || running}
            >
              <Trash2 className="h-3 w-3" /> Clear All
            </Button>
          </div>

          {rows.length > 0 && (
            <div className="text-[10px] text-muted-foreground">
              {validCount} valid · {invalidCount} invalid · {totalLabelsPlanned} labels
            </div>
          )}

          {/* Batch list */}
          {rows.length === 0 ? (
            <div className="p-3 border border-dashed rounded-md text-center text-[11px] text-muted-foreground">
              Add products or import a CSV/Excel file to start.
              <div className="text-[10px] mt-1 text-slate-400">
                Columns: Product Code, Quantity, Copies, Template, Label Sheet
              </div>
            </div>
          ) : (
            <div className="border rounded-md divide-y max-h-72 overflow-auto">
              {rows.map((r) => (
                <BatchRowItem
                  key={r.id}
                  row={r}
                  templates={templatesQ.data ?? []}
                  sheets={sheetsQ.data ?? []}
                  productLabel={
                    r.productId
                      ? (productsQ.data ?? []).find(p => p.id === r.productId)?.model_name ?? r.productCodeRaw
                      : r.productCodeRaw
                  }
                  onUpdate={(patch) => updateRow(r.id, patch)}
                  onRemove={() => removeRow(r.id)}
                  onDuplicate={() => duplicateRow(r.id)}
                  disabled={running}
                />
              ))}
            </div>
          )}

          {/* Options */}
          <div className="space-y-2 pt-1 border-t">
            <Label className="text-[10px] uppercase text-slate-500">Print Options</Label>
            <Select value={mode} onValueChange={(v) => setMode(v as BatchMode)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="sequential">Print Sequentially</SelectItem>
                <SelectItem value="merge">Merge into Single PDF</SelectItem>
                <SelectItem value="one-per-product">One PDF per Product</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex flex-col gap-1">
              <label className="flex items-center gap-1.5 text-[11px]">
                <Checkbox checked={skipInvalid} onCheckedChange={(v) => setSkipInvalid(!!v)} />
                Skip invalid rows
              </label>
              <label className="flex items-center gap-1.5 text-[11px]">
                <Checkbox checked={stopOnError} onCheckedChange={(v) => setStopOnError(!!v)} />
                Stop on first error
              </label>
            </div>
          </div>

          {/* Progress */}
          {progress && (
            <div className="p-2 border rounded-md bg-slate-50 space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="font-medium truncate">{progress.current || "Starting…"}</span>
                <span className="text-slate-500">
                  {progress.done}/{progress.total}
                </span>
              </div>
              <div className="h-1.5 bg-slate-200 rounded overflow-hidden">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>{Math.round((progress.done / Math.max(1, progress.total)) * 100)}%</span>
                <span>ETA {eta}</span>
                {progress.failed > 0 && <span className="text-red-600">{progress.failed} failed</span>}
              </div>
            </div>
          )}

          {/* Summary */}
          {summary && !progress && (
            <div className="p-2 border border-emerald-200 bg-emerald-50 rounded-md text-[11px] space-y-0.5">
              <div className="font-semibold text-emerald-800">Batch complete</div>
              <div className="text-emerald-700">
                {summary.ok} products · {summary.labels} labels · {summary.failed} failed
              </div>
              <div className="text-emerald-600 text-[10px]">
                Total time: {(summary.ms / 1000).toFixed(1)}s
              </div>
            </div>
          )}

          {/* Run */}
          <Button
            size="sm"
            className="w-full h-8 gap-1.5"
            onClick={() => void runBatch()}
            disabled={running || rows.length === 0 || (skipInvalid ? validCount === 0 : false)}
          >
            {running ? (
              <>
                <Clock className="h-3.5 w-3.5 animate-spin" /> Printing batch…
              </>
            ) : mode === "merge" ? (
              <>
                <FileDown className="h-3.5 w-3.5" /> Generate Merged PDF ({validCount})
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" /> Run Batch ({validCount})
              </>
            )}
          </Button>
          {!activePrinter && (
            <div className="text-[10px] text-amber-700 flex items-center gap-1">
              <AlertTriangle className="h-3 w-3" /> No active printer selected.
            </div>
          )}
        </div>
      )}

      <AddProductDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        products={productsQ.data ?? []}
        templates={templatesQ.data ?? []}
        sheets={sheetsQ.data ?? []}
        onAdd={addManual}
      />
    </div>
  );
}

function BatchRowItem({
  row, templates, sheets, productLabel, onUpdate, onRemove, onDuplicate, disabled,
}: {
  row: BatchRow;
  templates: TemplateRow[];
  sheets: SheetRow[];
  productLabel: string;
  onUpdate: (patch: Partial<BatchRow>) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  disabled: boolean;
}) {
  const statusIcon =
    row.status === "completed" ? <CheckCircle2 className="h-3 w-3 text-emerald-600" /> :
    row.status === "failed" ? <AlertTriangle className="h-3 w-3 text-red-600" /> :
    row.status === "running" ? <Clock className="h-3 w-3 text-amber-600 animate-spin" /> :
    row.status === "invalid" ? <AlertTriangle className="h-3 w-3 text-red-500" /> :
    <Printer className="h-3 w-3 text-slate-400" />;

  const labels = Math.max(0, row.quantity) * Math.max(0, row.copies);

  return (
    <div className={cn(
      "p-2 text-[11px] space-y-1",
      row.status === "invalid" && "bg-red-50",
      row.status === "completed" && "bg-emerald-50/40",
      row.status === "failed" && "bg-red-50/60",
    )}>
      <div className="flex items-center gap-1.5">
        {statusIcon}
        <span className="font-medium truncate flex-1">{productLabel}</span>
        <span className="text-slate-400 text-[10px]">{row.productCodeRaw}</span>
        <button className="text-slate-400 hover:text-primary" title="Duplicate" onClick={onDuplicate} disabled={disabled}>
          <Copy className="h-3 w-3" />
        </button>
        <button className="text-slate-400 hover:text-red-600" title="Remove" onClick={onRemove} disabled={disabled}>
          <X className="h-3 w-3" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1">
        <div>
          <div className="text-[9px] uppercase text-slate-400">Qty</div>
          <Input
            type="number" min={1} value={row.quantity} disabled={disabled}
            onChange={(e) => onUpdate({ quantity: parseInt(e.target.value) || 0 })}
            className="h-6 text-[11px] px-1.5"
          />
        </div>
        <div>
          <div className="text-[9px] uppercase text-slate-400">Copies</div>
          <Input
            type="number" min={1} value={row.copies} disabled={disabled}
            onChange={(e) => onUpdate({ copies: parseInt(e.target.value) || 0 })}
            className="h-6 text-[11px] px-1.5"
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1">
        <Select value={row.templateId ?? "_"} onValueChange={(v) => onUpdate({ templateId: v === "_" ? null : v })} disabled={disabled}>
          <SelectTrigger className="h-6 text-[10px] px-1.5"><SelectValue placeholder="Profile template" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="_">From product profile</SelectItem>
            {templates.map(t => <SelectItem key={t.id} value={t.id}>{t.template_name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={row.sheetId ?? "_"} onValueChange={(v) => onUpdate({ sheetId: v === "_" ? null : v })} disabled={disabled}>
          <SelectTrigger className="h-6 text-[10px] px-1.5"><SelectValue placeholder="Profile sheet" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="_">From product profile</SelectItem>
            {sheets.map(s => <SelectItem key={s.id} value={s.id}>{s.sheet_name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="flex justify-between text-[10px] text-slate-500">
        <span>{labels} labels to print</span>
        {row.message && <span className="italic truncate ml-2">{row.message}</span>}
      </div>
      {row.errors.length > 0 && (
        <div className="text-[10px] text-red-600">{row.errors.join(" · ")}</div>
      )}
    </div>
  );
}

function AddProductDialog({
  open, onOpenChange, products, templates, sheets, onAdd,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  products: ProductRow[];
  templates: TemplateRow[];
  sheets: SheetRow[];
  onAdd: (productId: string, qty: number, copies: number, templateId?: string | null, sheetId?: string | null) => void;
}) {
  const [q, setQ] = useState("");
  const [productId, setProductId] = useState<string>("");
  const [qty, setQty] = useState(1);
  const [copies, setCopies] = useState(1);
  const [templateId, setTemplateId] = useState<string>("_");
  const [sheetId, setSheetId] = useState<string>("_");

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return products.slice(0, 50);
    return products.filter(p =>
      p.product_code.toLowerCase().includes(s) ||
      p.model_name.toLowerCase().includes(s) ||
      (p.barcode ?? "").toLowerCase().includes(s)
    ).slice(0, 50);
  }, [products, q]);

  function submit() {
    if (!productId) { toast.error("Select a product."); return; }
    if (qty <= 0 || copies <= 0) { toast.error("Qty and Copies must be > 0"); return; }
    onAdd(productId, qty, copies, templateId === "_" ? null : templateId, sheetId === "_" ? null : sheetId);
    onOpenChange(false);
    setProductId(""); setQ(""); setQty(1); setCopies(1);
    setTemplateId("_"); setSheetId("_");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add Product to Batch</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Search Product</Label>
            <Input placeholder="Search code, name, barcode…" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="mt-1.5 max-h-40 overflow-auto border rounded-md">
              {filtered.length === 0 ? (
                <div className="p-2 text-xs text-muted-foreground">No matches</div>
              ) : filtered.map(p => (
                <button
                  key={p.id}
                  onClick={() => setProductId(p.id)}
                  className={cn("w-full text-left px-2 py-1.5 text-xs hover:bg-primary/5 border-b last:border-0",
                    productId === p.id && "bg-primary/10")}
                >
                  <div className="font-medium truncate">{p.model_name}</div>
                  <div className="text-[10px] text-muted-foreground">{p.product_code}</div>
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs">Quantity (labels/product)</Label>
              <Input type="number" min={1} value={qty} onChange={(e) => setQty(parseInt(e.target.value) || 1)} />
            </div>
            <div>
              <Label className="text-xs">Copies</Label>
              <Input type="number" min={1} value={copies} onChange={(e) => setCopies(parseInt(e.target.value) || 1)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs">Template (optional)</Label>
              <Select value={templateId} onValueChange={setTemplateId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="_">Use product profile</SelectItem>
                  {templates.map(t => <SelectItem key={t.id} value={t.id}>{t.template_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Label Sheet (optional)</Label>
              <Select value={sheetId} onValueChange={setSheetId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="_">Use product profile</SelectItem>
                  {sheets.map(s => <SelectItem key={s.id} value={s.id}>{s.sheet_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit}>Add to Batch</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function formatEta(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return `${m}m ${s % 60}s`;
}
