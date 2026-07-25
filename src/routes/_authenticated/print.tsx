import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Printer,
  RefreshCw,
  Settings2,
  Eye,
  Search,
  Package,
  Layers,
  X,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Trash2,
  RotateCcw,
} from "lucide-react";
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

import { PrintLabelRenderer } from "@/components/print/PrintLabelRenderer";
import { PdfPreviewDialog, type PdfPreviewInfo } from "@/components/print/PdfPreviewDialog";
import { generateLabelSheetPdf, validatePdfInputs } from "@/lib/pdf-engine";
import { loadCellOffsets } from "@/lib/print-alignment";
import { loadHardwareOffset } from "@/lib/printer-compensation";

import {
  PrinterManagerDialog,
  type PrinterRow,
} from "@/components/print/PrinterManagerDialog";
import { CalibrationWizard } from "@/components/print/CalibrationWizard";
import {
  PrintHistoryPanel,
  type PrintHistoryRow,
} from "@/components/print/PrintHistoryPanel";
import { BatchPrintingPanel } from "@/components/print/BatchPrintingPanel";
import { Checkbox } from "@/components/ui/checkbox";


import type { DesignObject } from "@/components/designer/types";
import { useProductBinding, type BoundProduct } from "@/components/designer/productBinding";


export const Route = createFileRoute("/_authenticated/print")({
  component: PrintWorkspace,
  head: () => ({
    meta: [
      { title: "Print — ROVE LABEL" },
      {
        name: "description",
        content:
          "Fast production printing: pick a product, verify the label, and send to the printer in seconds.",
      },
      { property: "og:title", content: "Print — ROVE LABEL" },
      {
        property: "og:description",
        content: "Print product labels in a couple of clicks from the shop floor.",
      },
    ],
  }),
});

// ---------------- Types ----------------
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

type PrintProfile = {
  id: string;
  product_id: string;
  template_id: string | null;
  label_sheet_id: string | null;
  default_printer: string | null;
};

type PrintJob = {
  id: string;
  ts: number;
  product_code: string;
  product_name: string;
  quantity: number;
  status: "pending" | "completed" | "failed";
  message?: string;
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

const TOL = 0.02; // mm

// ---------------- Component ----------------
function PrintWorkspace() {
  const qc = useQueryClient();
  const setBoundProduct = useProductBinding((s) => s.setProduct);
  const clearBoundProduct = useProductBinding((s) => s.clear);

  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copies, setCopies] = useState(1);
  const [labelsPerProduct, setLabelsPerProduct] = useState(1);
  const [startSerial, setStartSerial] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [sheetPreviewOpen, setSheetPreviewOpen] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [queue, setQueue] = useState<PrintJob[]>([]);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfInfo, setPdfInfo] = useState<PdfPreviewInfo | null>(null);
  const [pdfFileName, setPdfFileName] = useState("label.pdf");
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfDebug, setPdfDebug] = useState<{
    renderMs: number;
    objectCount: number;
    barcodeCount: number;
    pageCount: number;
    byteSize: number;
    mimeType: string;
    generatedAt: string;
    outputCalls: number;
    reused: boolean;
  } | null>(null);

  // Printer + print-settings state
  const [printerMgrOpen, setPrinterMgrOpen] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const [calPrinter, setCalPrinter] = useState<PrinterRow | null>(null);
  const [selectedPrinterId, setSelectedPrinterId] = useState<string | null>(null);
  const [printMode, setPrintMode] = useState<"actual" | "fit">("actual");
  const [autoRotate, setAutoRotate] = useState(true);
  const [orientationPref, setOrientationPref] = useState<"auto" | "portrait" | "landscape">("auto");
  const [collate, setCollate] = useState(true);
  const [settingsCopies, setSettingsCopies] = useState(1);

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

  const activePrinter = useMemo<PrinterRow | null>(() => {
    const list = printersQ.data ?? [];
    if (list.length === 0) return null;
    if (selectedPrinterId) {
      return list.find((p) => p.id === selectedPrinterId) ?? null;
    }
    return list.find((p) => p.is_default) ?? list[0] ?? null;
  }, [printersQ.data, selectedPrinterId]);


  // Product list
  const productsQ = useQuery({
    queryKey: ["print_products"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select(
          "id, product_code, barcode, model_name, model_number, brand, category, color, size, mrp, selling_price, cost_price, hsn_code, country_of_origin, description, weight",
        )
        .eq("is_active", true)
        .order("model_name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as ProductRow[];
    },
  });

  const templatesQ = useQuery({
    queryKey: ["print_templates"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("label_templates")
        .select("id, template_code, template_name, label_width_mm, label_height_mm, orientation, status")
        .order("template_name");
      if (error) throw error;
      return (data ?? []) as TemplateRow[];
    },
  });

  const sheetsQ = useQuery({
    queryKey: ["print_sheets"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("label_sheets")
        .select("*")
        .order("sheet_name");
      if (error) throw error;
      return (data ?? []) as SheetRow[];
    },
  });

  const profileQ = useQuery({
    queryKey: ["print_profile", selectedId],
    enabled: !!selectedId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("print_profiles")
        .select("id, product_id, template_id, label_sheet_id, default_printer")
        .eq("product_id", selectedId!)
        .maybeSingle();
      if (error) throw error;
      return (data as PrintProfile | null) ?? null;
    },
  });

  const selected = useMemo(
    () => productsQ.data?.find((p) => p.id === selectedId) ?? null,
    [productsQ.data, selectedId],
  );

  const activeTemplate = useMemo(() => {
    if (!profileQ.data?.template_id) return null;
    return templatesQ.data?.find((t) => t.id === profileQ.data!.template_id) ?? null;
  }, [profileQ.data, templatesQ.data]);

  const activeSheet = useMemo(() => {
    if (!profileQ.data?.label_sheet_id) return null;
    return sheetsQ.data?.find((s) => s.id === profileQ.data!.label_sheet_id) ?? null;
  }, [profileQ.data, sheetsQ.data]);

  const objectsQ = useQuery({
    queryKey: ["print_template_objects", activeTemplate?.id],
    enabled: !!activeTemplate?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("template_objects")
        .select("*")
        .eq("template_id", activeTemplate!.id)
        .order("layer_order", { ascending: true });
      if (error) throw error;
      return (data ?? []).map((r: any): DesignObject => {
        const props = (r.properties as Record<string, unknown>) || {};
        const { __name, __groupId, ...rest } = props as {
          __name?: string;
          __groupId?: string | null;
          [k: string]: unknown;
        };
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
    },
  });

  // Bind selected product to the shared preview store
  useEffect(() => {
    if (selected) {
      const bp: BoundProduct = {
        id: selected.id,
        product_code: selected.product_code,
        model_number: selected.model_number,
        model_name: selected.model_name,
        brand: selected.brand,
        category: selected.category,
        color: selected.color,
        size: selected.size,
        mrp: Number(selected.mrp),
        selling_price: selected.selling_price != null ? Number(selected.selling_price) : null,
        cost_price: selected.cost_price != null ? Number(selected.cost_price) : null,
        hsn_code: selected.hsn_code,
        country_of_origin: selected.country_of_origin,
        description: selected.description,
        weight: selected.weight != null ? Number(selected.weight) : null,
        barcode: selected.barcode,
      };
      setBoundProduct(bp);
    }
    return () => {
      // do not clear here — designer manages its own binding on route change
    };
  }, [selected, setBoundProduct]);

  // Filter products by search
  const filtered = useMemo(() => {
    const list = productsQ.data ?? [];
    const s = search.trim().toLowerCase();
    if (!s) return list;
    return list.filter(
      (p) =>
        p.product_code.toLowerCase().includes(s) ||
        p.barcode.toLowerCase().includes(s) ||
        p.model_name.toLowerCase().includes(s) ||
        (p.model_number ?? "").toLowerCase().includes(s) ||
        (p.brand ?? "").toLowerCase().includes(s) ||
        p.category.toLowerCase().includes(s),
    );
  }, [productsQ.data, search]);

  const totalLabels = Math.max(0, copies) * Math.max(0, labelsPerProduct);
  const endSerial = useMemo(() => {
    const start = parseInt(startSerial, 10);
    if (!startSerial || Number.isNaN(start) || totalLabels <= 0) return "";
    return String(start + totalLabels - 1);
  }, [startSerial, totalLabels]);

  const validation = useMemo(() => {
    if (!selected) return { ok: false, message: "Select a product to continue." };
    if (!profileQ.data) return { ok: false, message: "No print profile configured for this product." };
    if (!profileQ.data.template_id || !activeTemplate)
      return { ok: false, message: "Print profile is missing a template." };
    if (!profileQ.data.label_sheet_id || !activeSheet)
      return { ok: false, message: "Print profile is missing a label sheet." };
    if (!selected.barcode) return { ok: false, message: "Product has no barcode." };
    if (totalLabels <= 0) return { ok: false, message: "Print quantity must be greater than zero." };
    // Grid Engine fit check (internal)
    const [tw, th] =
      activeTemplate.orientation === "portrait" &&
      Number(activeTemplate.label_width_mm) > Number(activeTemplate.label_height_mm)
        ? [Number(activeTemplate.label_height_mm), Number(activeTemplate.label_width_mm)]
        : [Number(activeTemplate.label_width_mm), Number(activeTemplate.label_height_mm)];
    if (
      tw > Number(activeSheet.label_width_mm) + TOL ||
      th > Number(activeSheet.label_height_mm) + TOL
    )
      return { ok: false, message: "Template does not fit the label sheet." };
    if (!activePrinter) return { ok: false, message: "No printer selected. Open Printer Manager." };
    if (activePrinter.status !== "online")
      return { ok: false, message: `Printer "${activePrinter.name}" is offline.` };
    if (!activePrinter.calibrated)
      return { ok: false, message: `Printer "${activePrinter.name}" is not calibrated. Run the Calibration Wizard.` };
    return { ok: true as const, message: "Ready to print." };
  }, [selected, profileQ.data, activeTemplate, activeSheet, totalLabels, activePrinter]);


  async function handlePrint() {
    if (!validation.ok || !selected || !activeTemplate || !activeSheet) {
      toast.error(validation.message);
      return;
    }
    const objects = objectsQ.data ?? [];
    const bound: BoundProduct = {
      id: selected.id,
      product_code: selected.product_code,
      model_number: selected.model_number,
      model_name: selected.model_name,
      brand: selected.brand,
      category: selected.category,
      color: selected.color,
      size: selected.size,
      mrp: Number(selected.mrp),
      selling_price: selected.selling_price != null ? Number(selected.selling_price) : null,
      cost_price: selected.cost_price != null ? Number(selected.cost_price) : null,
      hsn_code: selected.hsn_code,
      country_of_origin: selected.country_of_origin,
      description: selected.description,
      weight: selected.weight != null ? Number(selected.weight) : null,
      barcode: selected.barcode,
    };

    // Pre-flight validation (product/template/sheet/barcode/objects/fit)
    const pre = validatePdfInputs({
      template: activeTemplate,
      sheet: activeSheet,
      objects,
      product: bound,
      productName: selected.model_name,
      totalLabels,
    });
    if (!pre.ok) {
      toast.error(pre.message);
      return;
    }

    setPrinting(true);
    const jobId = crypto.randomUUID();
    const job: PrintJob = {
      id: jobId,
      ts: Date.now(),
      product_code: selected.product_code,
      product_name: selected.model_name,
      quantity: totalLabels,
      status: "pending",
      message: "Generating vector PDF…",
    };
    setQueue((q) => [job, ...q].slice(0, 50));

    setPdfError(null);
    setPdfDebug(null);
    setPdfBlob(null);
    setPdfInfo({
      paperSize: activeSheet.paper_size,
      paperWidthMm: Number(activeSheet.paper_width_mm),
      paperHeightMm: Number(activeSheet.paper_height_mm),
      rows: activeSheet.rows,
      columns: activeSheet.columns,
      totalLabels,
      templateName: activeTemplate.template_name,
      productName: selected.model_name,
    });
    setPdfOpen(true);

    try {
      // Yield to UI, then run generation (sync CPU work).
      await new Promise((r) => setTimeout(r, 0));
      const cellOffsets = await loadCellOffsets(
        activePrinter?.id ?? null,
        activeSheet.id,
      );
      const hardwareOffset = await loadHardwareOffset();
      const t0 = performance.now();

      const doc = generateLabelSheetPdf({
        template: activeTemplate,
        sheet: activeSheet,
        objects,
        product: bound,
        productName: selected.model_name,
        totalLabels,
        calibration: activePrinter
          ? {
              hOffsetMm: Number(activePrinter.h_offset_mm) || 0,
              vOffsetMm: Number(activePrinter.v_offset_mm) || 0,
              scale: Number(activePrinter.scale) || 1,
            }
          : undefined,
        cellOffsets,
        hardwareOffset,

        settings: {
          copies: settingsCopies,
          autoRotate,
          orientation: orientationPref,
          fitPage: printMode === "fit",
          collate,
        },
      });

      // IMPORTANT: jsPDF's `output()` is NOT idempotent — each call mutates
      // internal xref/offset state, corrupting subsequent invocations. Produce
      // the Blob exactly ONCE and reuse it for preview, download, and print.
      // Instrument output() to guarantee & prove single-call semantics.
      let outputCalls = 0;
      const originalOutput = doc.output.bind(doc);
      (doc as any).output = (...args: any[]) => {
        outputCalls++;
        if (outputCalls > 1) {
          console.warn(`[pdf] doc.output() called ${outputCalls} times — this corrupts the stream.`);
        }
        return (originalOutput as any)(...args);
      };
      const rawBlob = doc.output("blob") as Blob;
      const blob =
        rawBlob.type === "application/pdf"
          ? rawBlob
          : new Blob([rawBlob], { type: "application/pdf" });
      const renderMs = performance.now() - t0;

      if (!blob || blob.size < 100) {
        throw new Error(`PDF stream is empty or truncated (size=${blob?.size ?? 0} bytes).`);
      }

      const fileName = `${activeTemplate.template_name}-${selected.product_code}-${new Date()
        .toISOString()
        .replace(/[:.]/g, "-")}.pdf`;

      const totalWithCopies = totalLabels * Math.max(1, settingsCopies);
      const barcodeCount =
        objects.filter((o) => o.type === "barcode" || o.type === "qr").length * totalWithCopies;
      const perPage = activeSheet.rows * activeSheet.columns;
      const pageCount = Math.max(1, Math.ceil(totalWithCopies / perPage));


      setPdfBlob(blob);
      setPdfFileName(fileName);
      setPdfDebug({
        renderMs,
        objectCount: objects.length * totalWithCopies,
        barcodeCount,
        pageCount,
        byteSize: blob.size,
        mimeType: blob.type,
        generatedAt: new Date().toISOString(),
        outputCalls,
        reused: true,
      });
      setQueue((q) =>
        q.map((j) =>
          j.id === jobId
            ? { ...j, status: "completed", message: "Vector PDF ready — preview open." }
            : j,
        ),
      );

      // Persist successful print in Print History (Build 07C)
      try {
        const { data: u } = await supabase.auth.getUser();
        if (u.user) {
          await supabase.from("print_history").insert({
            user_id: u.user.id,
            print_job_id: jobId,
            product_id: selected.id,
            template_id: activeTemplate.id,
            label_sheet_id: activeSheet.id,
            printer_id: activePrinter?.id ?? null,
            printer_profile_id: profileQ.data?.id ?? null,
            printer_name: activePrinter?.name ?? null,
            product_code: selected.product_code,
            product_name: selected.model_name,
            template_name: activeTemplate.template_name,
            sheet_name: activeSheet.sheet_name,
            copies,
            labels_per_product: labelsPerProduct,
            labels_printed: totalWithCopies,
            pdf_reference: fileName,
            pdf_byte_size: blob.size,
            calibration_reference: activePrinter
              ? {
                  hOffsetMm: Number(activePrinter.h_offset_mm) || 0,
                  vOffsetMm: Number(activePrinter.v_offset_mm) || 0,
                  scale: Number(activePrinter.scale) || 1,
                }
              : null,
            print_settings: {
              copies: settingsCopies,
              autoRotate,
              orientation: orientationPref,
              fitPage: printMode === "fit",
              collate,
            },
            status: "completed",
            message: "Vector PDF generated",
            printed_by: u.user.email ?? null,
          });
          qc.invalidateQueries({ queryKey: ["print_history"] });
        }
      } catch (histErr) {
        console.warn("[print_history] insert failed", histErr);
      }
    } catch (e: any) {
      const msg = e?.message ?? "PDF generation failed";
      setPdfError(msg);
      setQueue((q) =>
        q.map((j) => (j.id === jobId ? { ...j, status: "failed", message: msg } : j)),
      );
      toast.error(msg);
    } finally {
      setPrinting(false);
    }
  }

  // ----- Reprint from stored history (Build 07C) -----
  async function reprintFromHistory(row: PrintHistoryRow) {
    if (!row.product_id || !row.template_id || !row.label_sheet_id) {
      toast.error("Stored print job is missing product, template, or label sheet.");
      return;
    }
    setPrinting(true);
    try {
      const [prodRes, tplRes, sheetRes] = await Promise.all([
        supabase.from("products").select("*").eq("id", row.product_id).maybeSingle(),
        supabase.from("label_templates").select("*").eq("id", row.template_id).maybeSingle(),
        supabase.from("label_sheets").select("*").eq("id", row.label_sheet_id).maybeSingle(),
      ]);
      if (prodRes.error || !prodRes.data) throw new Error("Product no longer exists.");
      if (tplRes.error || !tplRes.data) throw new Error("Template no longer exists.");
      if (sheetRes.error || !sheetRes.data) throw new Error("Label sheet no longer exists.");

      const product = prodRes.data as ProductRow;
      const template = tplRes.data as TemplateRow;
      const sheet = sheetRes.data as SheetRow;

      const objRes = await supabase
        .from("template_objects")
        .select("*")
        .eq("template_id", template.id)
        .order("layer_order", { ascending: true });
      if (objRes.error) throw objRes.error;
      const objects: DesignObject[] = (objRes.data ?? []).map((r: any) => {
        const props = (r.properties as Record<string, unknown>) || {};
        const { __name, __groupId, ...rest } = props as {
          __name?: string;
          __groupId?: string | null;
          [k: string]: unknown;
        };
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

      const totalLabelsHist = Math.max(1, row.labels_printed || row.copies || 1);

      const pre = validatePdfInputs({
        template,
        sheet,
        objects,
        product: bound,
        productName: product.model_name,
        totalLabels: totalLabelsHist,
      });
      if (!pre.ok) throw new Error(pre.message);

      setPdfError(null);
      setPdfDebug(null);
      setPdfBlob(null);
      setPdfInfo({
        paperSize: sheet.paper_size,
        paperWidthMm: Number(sheet.paper_width_mm),
        paperHeightMm: Number(sheet.paper_height_mm),
        rows: sheet.rows,
        columns: sheet.columns,
        totalLabels: totalLabelsHist,
        templateName: template.template_name,
        productName: product.model_name,
      });
      setPdfOpen(true);
      await new Promise((r) => setTimeout(r, 0));

      const cellOffsets = await loadCellOffsets(row.printer_id, sheet.id);
      const hardwareOffset = await loadHardwareOffset();
      const doc = generateLabelSheetPdf({
        template,
        sheet,
        objects,
        product: bound,
        productName: product.model_name,
        totalLabels: totalLabelsHist,
        calibration: row.calibration_reference ?? undefined,
        cellOffsets,
        hardwareOffset,

        settings: row.print_settings
          ? {
              copies: row.print_settings.copies ?? 1,
              autoRotate: row.print_settings.autoRotate ?? true,
              orientation: row.print_settings.orientation ?? "auto",
              fitPage: row.print_settings.fitPage ?? false,
              collate: row.print_settings.collate ?? true,
            }
          : undefined,
      });
      const rawBlob = doc.output("blob") as Blob;
      const blob =
        rawBlob.type === "application/pdf"
          ? rawBlob
          : new Blob([rawBlob], { type: "application/pdf" });
      if (!blob || blob.size < 100) throw new Error("Reprint PDF stream is empty.");
      const fileName =
        row.pdf_reference ??
        `${template.template_name}-${product.product_code}-reprint.pdf`;

      setPdfBlob(blob);
      setPdfFileName(fileName);
      toast.success(`Reprint ready · ${product.model_name}`);
    } catch (e: any) {
      const msg = e?.message ?? "Reprint failed";
      setPdfError(msg);
      toast.error(msg);
    } finally {
      setPrinting(false);
    }
  }

  // Download PDF from a history record — regenerate from stored config, save file.
  async function downloadFromHistory(row: PrintHistoryRow) {
    if (!row.product_id || !row.template_id || !row.label_sheet_id) {
      toast.error("Stored print job is missing product, template, or label sheet.");
      return;
    }
    try {
      const [prodRes, tplRes, sheetRes] = await Promise.all([
        supabase.from("products").select("*").eq("id", row.product_id).maybeSingle(),
        supabase.from("label_templates").select("*").eq("id", row.template_id).maybeSingle(),
        supabase.from("label_sheets").select("*").eq("id", row.label_sheet_id).maybeSingle(),
      ]);
      if (!prodRes.data) throw new Error("Product no longer exists.");
      if (!tplRes.data) throw new Error("Template no longer exists.");
      if (!sheetRes.data) throw new Error("Label sheet no longer exists.");
      const product = prodRes.data as ProductRow;
      const template = tplRes.data as TemplateRow;
      const sheet = sheetRes.data as SheetRow;
      const objRes = await supabase
        .from("template_objects")
        .select("*")
        .eq("template_id", template.id)
        .order("layer_order", { ascending: true });
      if (objRes.error) throw objRes.error;
      const objects: DesignObject[] = (objRes.data ?? []).map((r: any) => {
        const props = (r.properties as Record<string, unknown>) || {};
        const { __name, __groupId, ...rest } = props as {
          __name?: string;
          __groupId?: string | null;
          [k: string]: unknown;
        };
        return {
          id: r.id, type: r.object_type, x: Number(r.x_mm), y: Number(r.y_mm),
          w: Number(r.width_mm), h: Number(r.height_mm), rotation: r.rotation,
          layer: r.layer_order, locked: r.locked, visible: r.visible,
          opacity: Number(r.opacity), props: rest, name: __name,
          groupId: __groupId ?? null,
        };
      });
      const bound: BoundProduct = {
        id: product.id, product_code: product.product_code,
        model_number: product.model_number, model_name: product.model_name,
        brand: product.brand, category: product.category, color: product.color,
        size: product.size, mrp: Number(product.mrp),
        selling_price: product.selling_price != null ? Number(product.selling_price) : null,
        cost_price: product.cost_price != null ? Number(product.cost_price) : null,
        hsn_code: product.hsn_code, country_of_origin: product.country_of_origin,
        description: product.description,
        weight: product.weight != null ? Number(product.weight) : null,
        barcode: product.barcode,
      };
      const total = Math.max(1, row.labels_printed || row.copies || 1);
      const cellOffsets = await loadCellOffsets(row.printer_id, sheet.id);
      const hardwareOffset = await loadHardwareOffset();
      const doc = generateLabelSheetPdf({
        template, sheet, objects, product: bound,
        productName: product.model_name, totalLabels: total,
        calibration: row.calibration_reference ?? undefined,
        cellOffsets,
        hardwareOffset,

        settings: row.print_settings
          ? {
              copies: row.print_settings.copies ?? 1,
              autoRotate: row.print_settings.autoRotate ?? true,
              orientation: row.print_settings.orientation ?? "auto",
              fitPage: row.print_settings.fitPage ?? false,
              collate: row.print_settings.collate ?? true,
            }
          : undefined,
      });
      const rawBlob = doc.output("blob") as Blob;
      const blob = rawBlob.type === "application/pdf"
        ? rawBlob
        : new Blob([rawBlob], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = row.pdf_reference ?? `${template.template_name}-${product.product_code}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success("PDF downloaded.");
    } catch (e: any) {
      toast.error(e?.message ?? "Download failed");
    }
  }


  function refreshAll() {
    qc.invalidateQueries({ queryKey: ["print_products"] });
    qc.invalidateQueries({ queryKey: ["print_templates"] });
    qc.invalidateQueries({ queryKey: ["print_sheets"] });
    qc.invalidateQueries({ queryKey: ["print_profile"] });
    qc.invalidateQueries({ queryKey: ["print_template_objects"] });
    toast.success("Refreshed");
  }

  return (
    <div className="h-full flex flex-col">
      {/* Top Toolbar */}
      <div className="h-12 shrink-0 border-b bg-white flex items-center px-3 gap-2">
        <Button size="sm" onClick={handlePrint} disabled={!validation.ok || printing} className="gap-1.5">
          <Printer className="h-4 w-4" /> {printing ? "Printing…" : "Print"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            if (!validation.ok) {
              toast.info(validation.message);
              return;
            }
            setSheetPreviewOpen(true);
          }}
          disabled={!validation.ok}
          className="gap-1.5"
        >
          <Eye className="h-4 w-4" /> Preview Full Sheet
        </Button>
        <Button size="sm" variant="ghost" onClick={refreshAll} className="gap-1.5">
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            if (!selected) {
              toast.info("Select a product first.");
              return;
            }
            setProfileOpen(true);
          }}
          className="gap-1.5"
        >
          <Settings2 className="h-4 w-4" /> Settings
        </Button>

        <div
          className={cn(
            "ml-auto text-xs px-2.5 py-1 rounded-md flex items-center gap-1.5",
            validation.ok
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
              : "bg-amber-50 text-amber-700 border border-amber-200",
          )}
        >
          {validation.ok ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5" />
          )}
          {validation.message}
        </div>
      </div>

      {/* Main Layout */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(320px,30%)_1fr_minmax(260px,22%)]">
        {/* LEFT PANEL */}
        <aside className="border-r bg-white flex flex-col lg:min-h-0 lg:overflow-y-auto">
          {/* Product search & list */}
          <div className="p-3 border-b space-y-2">
            <div className="text-[11px] font-semibold uppercase text-slate-500">
              Product
            </div>
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                autoFocus
                placeholder="Search code, barcode, model, category…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-9"
              />
            </div>
            <div className="max-h-52 overflow-auto border rounded-md bg-slate-50/50">
              {productsQ.isLoading ? (
                <div className="p-3 text-xs text-muted-foreground">Loading…</div>
              ) : filtered.length === 0 ? (
                <div className="p-3 text-xs text-muted-foreground">
                  {productsQ.data?.length === 0
                    ? "No products yet. Add products first."
                    : "No matches."}
                </div>
              ) : (
                filtered.slice(0, 100).map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className={cn(
                      "w-full text-left px-2.5 py-1.5 text-xs border-b last:border-b-0 hover:bg-primary/5 transition-colors",
                      selectedId === p.id && "bg-primary/10",
                    )}
                  >
                    <div className="font-medium truncate">{p.model_name}</div>
                    <div className="text-[10px] text-muted-foreground truncate">
                      {p.product_code} · {p.barcode}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Product info */}
          <div className="p-3 border-b space-y-1.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">
              Product Information
            </div>
            {selected ? (
              <div className="text-xs space-y-1">
                <InfoRow label="Code" value={selected.product_code} />
                <InfoRow label="Model" value={selected.model_name} />
                <InfoRow label="Category" value={selected.category} />
                <InfoRow label="Color" value={selected.color ?? "—"} />
                <InfoRow label="Size" value={selected.size ?? "—"} />
                <InfoRow
                  label="MRP"
                  value={`₹${Number(selected.mrp).toLocaleString("en-IN")}`}
                />
                <InfoRow label="Barcode" value={selected.barcode} mono />
                <InfoRow
                  label="Template"
                  value={activeTemplate?.template_name ?? "— not configured —"}
                />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No product selected.</p>
            )}
          </div>

          {/* Print quantity */}
          <div className="p-3 space-y-2">
            <div className="text-[11px] font-semibold uppercase text-slate-500">
              Print Quantity
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-[10px] text-muted-foreground">Copies</Label>
                <Input
                  type="number"
                  min={1}
                  value={copies}
                  onChange={(e) => setCopies(Math.max(1, parseInt(e.target.value) || 1))}
                  className="h-8"
                />
              </div>
              <div>
                <Label className="text-[10px] text-muted-foreground">Labels / Product</Label>
                <Input
                  type="number"
                  min={1}
                  value={labelsPerProduct}
                  onChange={(e) =>
                    setLabelsPerProduct(Math.max(1, parseInt(e.target.value) || 1))
                  }
                  className="h-8"
                />
              </div>
              <div>
                <Label className="text-[10px] text-muted-foreground">Start Serial</Label>
                <Input
                  value={startSerial}
                  onChange={(e) => setStartSerial(e.target.value)}
                  placeholder="Optional"
                  className="h-8"
                />
              </div>
              <div>
                <Label className="text-[10px] text-muted-foreground">End Serial</Label>
                <Input value={endSerial} readOnly placeholder="—" className="h-8 bg-slate-50" />
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <div>
                Total labels: <span className="font-semibold text-slate-700">{totalLabels}</span>
                {activeSheet && (
                  <span className="ml-2 text-slate-400">
                    · sheet holds {activeSheet.rows * activeSheet.columns}/page
                  </span>
                )}
              </div>
              {activeSheet && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 text-[10px]"
                  onClick={() => {
                    setCopies(activeSheet.rows * activeSheet.columns);
                    setLabelsPerProduct(1);
                  }}
                >
                  Fill sheet ({activeSheet.rows * activeSheet.columns})
                </Button>
              )}
            </div>
          </div>

          {/* Printer */}
          <div className="p-3 border-t space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase text-slate-500">Printer</div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 text-[10px]"
                onClick={() => setPrinterMgrOpen(true)}
              >
                Manage
              </Button>
            </div>
            {(printersQ.data?.length ?? 0) === 0 ? (
              <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
                No printers registered.{" "}
                <button className="underline" onClick={() => setPrinterMgrOpen(true)}>
                  Add one
                </button>{" "}
                to enable printing.
              </div>
            ) : (
              <>
                <Select
                  value={activePrinter?.id ?? ""}
                  onValueChange={(v) => setSelectedPrinterId(v)}
                >
                  <SelectTrigger className="h-8"><SelectValue placeholder="Select printer" /></SelectTrigger>
                  <SelectContent>
                    {printersQ.data!.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                        {p.is_default ? " · Default" : ""}
                        {" · "}
                        {p.status}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {activePrinter && (
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>
                      {activePrinter.calibrated
                        ? `Calibrated · H ${Number(activePrinter.h_offset_mm).toFixed(2)} V ${Number(activePrinter.v_offset_mm).toFixed(2)} ×${Number(activePrinter.scale).toFixed(3)}`
                        : "Not calibrated"}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 text-[10px]"
                      onClick={() => {
                        setCalPrinter(activePrinter);
                        setCalOpen(true);
                      }}
                    >
                      Calibrate
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Print Settings */}
          <div className="p-3 border-t space-y-2">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Print Settings</div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-[10px] text-muted-foreground">Mode</Label>
                <Select value={printMode} onValueChange={(v) => setPrintMode(v as "actual" | "fit")}>
                  <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="actual">Actual Size (100%)</SelectItem>
                    <SelectItem value="fit">Fit to Page</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[10px] text-muted-foreground">Orientation</Label>
                <Select value={orientationPref} onValueChange={(v) => setOrientationPref(v as "auto" | "portrait" | "landscape")}>
                  <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Auto</SelectItem>
                    <SelectItem value="portrait">Portrait</SelectItem>
                    <SelectItem value="landscape">Landscape</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[10px] text-muted-foreground">Copies (whole doc)</Label>
                <Input
                  type="number"
                  min={1}
                  value={settingsCopies}
                  onChange={(e) => setSettingsCopies(Math.max(1, parseInt(e.target.value) || 1))}
                  className="h-8"
                />
              </div>
              <div className="flex items-end gap-3 pb-1">
                <label className="flex items-center gap-1.5 text-[11px]">
                  <Checkbox checked={autoRotate} onCheckedChange={(v) => setAutoRotate(!!v)} />
                  Auto rotate
                </label>
                <label className="flex items-center gap-1.5 text-[11px]">
                  <Checkbox checked={collate} onCheckedChange={(v) => setCollate(!!v)} />
                  Collate
                </label>
              </div>
            </div>
          </div>


          {selected && !profileQ.isLoading && !profileQ.data && (
            <div className="mx-3 mb-3 p-2.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
              <div className="font-medium flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" /> No Print Profile
              </div>
              <div className="mt-0.5">
                Please configure a Print Profile for this product.
              </div>
              <Button
                size="sm"
                variant="outline"
                className="mt-2 h-7 text-[11px]"
                onClick={() => setProfileOpen(true)}
              >
                Configure
              </Button>
            </div>
          )}
        </aside>

        {/* CENTER PANEL — Preview */}
        <section className="bg-slate-100 lg:min-h-0 lg:overflow-auto flex items-center justify-center p-6 min-h-[400px]">
          {!selected ? (
            <EmptyState
              icon={Package}
              title="Select a product"
              description="Pick a product from the left panel to preview its label."
            />
          ) : !activeTemplate ? (
            <EmptyState
              icon={Layers}
              title="No template linked"
              description="Configure a Print Profile to load a label template."
              action={
                <Button size="sm" onClick={() => setProfileOpen(true)}>
                  Configure Profile
                </Button>
              }
            />
          ) : (
            <LabelPreview
              template={activeTemplate}
              objects={objectsQ.data ?? []}
              loading={objectsQ.isLoading}
            />
          )}
        </section>

        {/* RIGHT PANEL — Print Queue */}
        <aside className="border-l bg-white flex flex-col lg:min-h-0 lg:overflow-y-auto">
          <div className="p-3 border-b flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold uppercase text-slate-500">Print Queue</div>
              <div className="text-[10px] text-muted-foreground">
                {queue.length} job{queue.length === 1 ? "" : "s"}
              </div>
            </div>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-[11px]"
              onClick={() => setQueue([])}
              disabled={queue.length === 0}
            >
              Clear
            </Button>
          </div>
          <div className="max-h-[40vh] overflow-auto">
            {queue.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground">
                <Printer className="h-6 w-6 mx-auto mb-2 text-slate-300" />
                No jobs yet.
              </div>
            ) : (
              queue.map((j) => <QueueRow key={j.id} job={j} onRemove={() => setQueue((q) => q.filter((x) => x.id !== j.id))} />)
            )}
          </div>

          {/* Print History (Build 07C) — collapsible, below Print Queue */}
          <PrintHistoryPanel
            onReprint={(row) => void reprintFromHistory(row)}
            onView={(row) => void reprintFromHistory(row)}
            onDownload={(row) => void downloadFromHistory(row)}
          />

          {/* Batch Printing (Build 07D) — collapsible, below Print Queue */}
          <BatchPrintingPanel activePrinter={activePrinter} />
        </aside>
      </div>


      {/* Profile dialog */}
      {selected && (
        <ProfileDialog
          open={profileOpen}
          onOpenChange={setProfileOpen}
          product={selected}
          templates={templatesQ.data ?? []}
          sheets={sheetsQ.data ?? []}
          profile={profileQ.data ?? null}
          onSaved={() => {
            qc.invalidateQueries({ queryKey: ["print_profile", selected.id] });
          }}
        />
      )}

      {/* Full-sheet preview dialog (internal Grid Engine output) */}
      {activeTemplate && activeSheet && (
        <SheetPreviewDialog
          open={sheetPreviewOpen}
          onOpenChange={setSheetPreviewOpen}
          template={activeTemplate}
          sheet={activeSheet}
          objects={objectsQ.data ?? []}
        />
      )}

      {/* Vector PDF preview (Build 05C) */}
      <PdfPreviewDialog
        open={pdfOpen}
        onOpenChange={setPdfOpen}
        blob={pdfBlob}
        info={pdfInfo}
        fileName={pdfFileName}
        error={pdfError}
        debug={pdfDebug}
      />

      {/* Printer Manager (Build 06A) */}
      <PrinterManagerDialog
        open={printerMgrOpen}
        onOpenChange={setPrinterMgrOpen}
        onCalibrate={(p) => {
          setCalPrinter(p);
          setPrinterMgrOpen(false);
          setCalOpen(true);
        }}
      />

      {/* Calibration Wizard (Build 06A) */}
      <CalibrationWizard
        open={calOpen}
        onOpenChange={setCalOpen}
        printer={calPrinter}
        sheet={activeSheet ?? null}
      />
    </div>
  );

  // Unused (kept for future clear on unmount if we add per-page binding)
  void clearBoundProduct;
}

// ---------------- Sub-components ----------------
function InfoRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] uppercase text-muted-foreground w-16 shrink-0">{label}</span>
      <span className={cn("truncate", mono && "font-mono text-[11px]")}>{value}</span>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="text-center max-w-xs">
      <div className="h-14 w-14 rounded-full bg-white border mx-auto flex items-center justify-center mb-3">
        <Icon className="h-6 w-6 text-slate-400" />
      </div>
      <div className="text-sm font-medium">{title}</div>
      <div className="text-xs text-muted-foreground mt-1">{description}</div>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

function QueueRow({ job, onRemove }: { job: PrintJob; onRemove: () => void }) {
  const icon =
    job.status === "completed" ? (
      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
    ) : job.status === "failed" ? (
      <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
    ) : (
      <Clock className="h-3.5 w-3.5 text-amber-600" />
    );
  return (
    <div className="p-2.5 border-b group hover:bg-slate-50">
      <div className="flex items-start gap-2">
        <div className="mt-0.5">{icon}</div>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-medium truncate">{job.product_name}</div>
          <div className="text-[10px] text-muted-foreground truncate">
            {job.product_code} · Qty {job.quantity}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {new Date(job.ts).toLocaleTimeString()}
          </div>
          {job.message && (
            <div className="text-[10px] text-slate-500 mt-0.5 italic">{job.message}</div>
          )}
        </div>
        <div className="flex flex-col gap-0.5 opacity-0 group-hover:opacity-100">
          <button
            className="text-slate-400 hover:text-slate-700"
            title="Remove"
            onClick={onRemove}
          >
            <X className="h-3.5 w-3.5" />
          </button>
          <button
            className="text-slate-300 cursor-not-allowed"
            title="Reprint (Build 06)"
            disabled
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
  void Trash2; // keep import stable
}

function LabelPreview({
  template,
  objects,
  loading,
}: {
  template: TemplateRow;
  objects: DesignObject[];
  loading: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(4);

  // Handle orientation flip like the designer
  const [w, h] =
    template.orientation === "portrait" &&
    Number(template.label_width_mm) > Number(template.label_height_mm)
      ? [Number(template.label_height_mm), Number(template.label_width_mm)]
      : [Number(template.label_width_mm), Number(template.label_height_mm)];

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const compute = () => {
      const rect = el.getBoundingClientRect();
      const maxPxW = rect.width - 32;
      const maxPxH = rect.height - 32;
      const s = Math.min(maxPxW / w, maxPxH / h);
      if (Number.isFinite(s) && s > 0) setScale(Math.max(1, Math.min(20, s)));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w, h]);

  return (
    <div ref={containerRef} className="w-full h-full flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="text-[11px] text-slate-500">
          {template.template_name}{" "}
          <span className="text-slate-400">
            · {w} × {h} mm · {template.orientation}
          </span>
        </div>
        <div className="shadow-lg">
          {loading ? (
            <div
              className="bg-white flex items-center justify-center text-xs text-muted-foreground"
              style={{ width: w * scale, height: h * scale }}
            >
              Loading…
            </div>
          ) : objects.length === 0 ? (
            <div
              className="bg-white flex items-center justify-center text-xs text-muted-foreground border border-dashed"
              style={{ width: w * scale, height: h * scale }}
            >
              Empty template
            </div>
          ) : (
            <PrintLabelRenderer
              widthMm={w}
              heightMm={h}
              pxPerMm={scale}
              objects={objects}
            />
          )}
        </div>
        <Badge variant="outline" className="text-[10px]">
          Live preview · {scale.toFixed(1)} px/mm
        </Badge>
      </div>
    </div>
  );
}

function ProfileDialog({
  open,
  onOpenChange,
  product,
  templates,
  sheets,
  profile,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  product: ProductRow;
  templates: TemplateRow[];
  sheets: SheetRow[];
  profile: PrintProfile | null;
  onSaved: () => void;
}) {
  const [templateId, setTemplateId] = useState<string>("");
  const [labelSheetId, setLabelSheetId] = useState<string>("");
  const [defaultPrinter, setDefaultPrinter] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setTemplateId(profile?.template_id ?? "");
      setLabelSheetId(profile?.label_sheet_id ?? "");
      setDefaultPrinter(profile?.default_printer ?? "");
    }
  }, [open, profile]);

  async function save() {
    if (!templateId) {
      toast.error("Select a template.");
      return;
    }
    if (!labelSheetId) {
      toast.error("Select a label sheet.");
      return;
    }
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) {
      setSaving(false);
      return;
    }
    const payload = {
      user_id: u.user.id,
      product_id: product.id,
      template_id: templateId,
      label_sheet_id: labelSheetId,
      default_printer: defaultPrinter || null,
    };
    const { error } = await supabase
      .from("print_profiles")
      .upsert(payload, { onConflict: "user_id,product_id" });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Print profile saved");
    onSaved();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Print Profile · {product.model_name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Default Template</Label>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger><SelectValue placeholder="Select template" /></SelectTrigger>
              <SelectContent>
                {templates.length === 0 ? (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">
                    No templates. Create one in Label Designer.
                  </div>
                ) : (
                  templates.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.template_name} ({t.label_width_mm}×{t.label_height_mm} mm)
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Default Label Sheet</Label>
            <Select value={labelSheetId} onValueChange={setLabelSheetId}>
              <SelectTrigger><SelectValue placeholder="Select sheet" /></SelectTrigger>
              <SelectContent>
                {sheets.length === 0 ? (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">
                    No sheets. Create one in Label Sheets.
                  </div>
                ) : (
                  sheets.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.sheet_name} · {s.rows}×{s.columns} · {s.label_width_mm}×{s.label_height_mm} mm
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Default Printer</Label>
            <Input
              placeholder="e.g. Zebra ZD230 (optional)"
              value={defaultPrinter}
              onChange={(e) => setDefaultPrinter(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save Profile"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Internal Grid Engine (full-sheet preview) ----------------
function SheetPreviewDialog({
  open,
  onOpenChange,
  template,
  sheet,
  objects,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  template: TemplateRow;
  sheet: SheetRow;
  objects: DesignObject[];
}) {
  const [tplW, tplH] =
    template.orientation === "portrait" &&
    Number(template.label_width_mm) > Number(template.label_height_mm)
      ? [Number(template.label_height_mm), Number(template.label_width_mm)]
      : [Number(template.label_width_mm), Number(template.label_height_mm)];

  const cells = useMemo(() => {
    const pitchX = Number(sheet.label_width_mm) + Number(sheet.h_gap_mm);
    const pitchY = Number(sheet.label_height_mm) + Number(sheet.v_gap_mm);
    const list: Array<{ n: number; x: number; y: number }> = [];
    let n = 1;
    for (let r = 0; r < sheet.rows; r++) {
      for (let c = 0; c < sheet.columns; c++) {
        list.push({
          n: n++,
          x: Number(sheet.left_margin_mm) + c * pitchX,
          y: Number(sheet.top_margin_mm) + r * pitchY,
        });
      }
    }
    return list;
  }, [sheet]);

  // Fit-to-dialog scale
  const scale = useMemo(() => {
    const maxW = 900;
    const maxH = 620;
    return Math.min(maxW / Number(sheet.paper_width_mm), maxH / Number(sheet.paper_height_mm));
  }, [sheet]);

  const paperW = Number(sheet.paper_width_mm) * scale;
  const paperH = Number(sheet.paper_height_mm) * scale;
  const cellW = Number(sheet.label_width_mm) * scale;
  const cellH = Number(sheet.label_height_mm) * scale;
  const offsetX = (Number(sheet.label_width_mm) - tplW) / 2;
  const offsetY = (Number(sheet.label_height_mm) - tplH) / 2;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[960px]">
        <DialogHeader>
          <DialogTitle>
            Full Sheet Preview · {sheet.sheet_name}{" "}
            <span className="text-xs text-muted-foreground font-normal">
              ({sheet.rows}×{sheet.columns} · {cells.length} labels)
            </span>
          </DialogTitle>
        </DialogHeader>
        <div className="bg-slate-100 p-4 flex items-center justify-center overflow-auto">
          <div
            className="bg-white shadow-2xl relative"
            style={{ width: paperW, height: paperH }}
          >
            <div className="absolute inset-0 border border-slate-300 pointer-events-none" />
            {cells.map((c) => (
              <div
                key={c.n}
                className="absolute overflow-hidden border border-dashed border-slate-300"
                style={{ left: c.x * scale, top: c.y * scale, width: cellW, height: cellH }}
              >
                <div
                  className="absolute"
                  style={{
                    left: Math.max(0, offsetX) * scale,
                    top: Math.max(0, offsetY) * scale,
                  }}
                >
                  <PrintLabelRenderer
                    widthMm={tplW}
                    heightMm={tplH}
                    pxPerMm={scale}
                    objects={objects}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
