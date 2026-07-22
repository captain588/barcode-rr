import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Grid3x3,
  Printer,
  ZoomIn,
  ZoomOut,
  Bug,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import { ObjectRenderer } from "@/components/designer/ObjectRenderer";
import type { DesignObject } from "@/components/designer/types";
import { useProductBinding, type BoundProduct } from "@/components/designer/productBinding";

export const Route = createFileRoute("/_authenticated/grid-engine")({
  component: GridEnginePage,
  head: () => ({
    meta: [
      { title: "Grid Engine — LabelForge" },
      {
        name: "description",
        content:
          "Clone a single designed label into a perfectly aligned printable sheet using the Label Sheet Library.",
      },
      { property: "og:title", content: "Grid Engine — LabelForge" },
      {
        property: "og:description",
        content:
          "Automatic sheet generation with millimetre-accurate positioning for production printing.",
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

const ZOOM_LEVELS = [0.25, 0.5, 0.75, 1, 1.5, 2] as const;
const TOL = 0.02; // mm

function GridEnginePage() {
  const setBoundProduct = useProductBinding((s) => s.setProduct);

  const [productId, setProductId] = useState<string>("");
  const [templateId, setTemplateId] = useState<string>("");
  const [sheetId, setSheetId] = useState<string>("");
  const [zoom, setZoom] = useState<number>(0.5);
  const [debug, setDebug] = useState<boolean>(false);

  const productsQ = useQuery({
    queryKey: ["grid_products"],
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
    queryKey: ["grid_templates"],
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
    queryKey: ["grid_sheets"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("label_sheets")
        .select("*")
        .order("sheet_name");
      if (error) throw error;
      return (data ?? []) as SheetRow[];
    },
  });

  const product = useMemo(
    () => productsQ.data?.find((p) => p.id === productId) ?? null,
    [productsQ.data, productId],
  );
  const template = useMemo(
    () => templatesQ.data?.find((t) => t.id === templateId) ?? null,
    [templatesQ.data, templateId],
  );
  const sheet = useMemo(
    () => sheetsQ.data?.find((s) => s.id === sheetId) ?? null,
    [sheetsQ.data, sheetId],
  );

  const objectsQ = useQuery({
    queryKey: ["grid_template_objects", template?.id],
    enabled: !!template?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("template_objects")
        .select("*")
        .eq("template_id", template!.id)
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

  // Bind selected product so ObjectRenderer resolves dynamic values
  useEffect(() => {
    if (!product) return;
    const bp: BoundProduct = {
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
    setBoundProduct(bp);
  }, [product, setBoundProduct]);

  // Template rendered size (respects orientation flip like the designer)
  const [tplW, tplH] = useMemo(() => {
    if (!template) return [0, 0];
    const w = Number(template.label_width_mm);
    const h = Number(template.label_height_mm);
    if (template.orientation === "portrait" && w > h) return [h, w];
    return [w, h];
  }, [template]);

  // ---------------- Grid math ----------------
  const grid = useMemo(() => {
    if (!sheet) return null;
    const pitchX = Number(sheet.label_width_mm) + Number(sheet.h_gap_mm);
    const pitchY = Number(sheet.label_height_mm) + Number(sheet.v_gap_mm);
    const cells: Array<{ n: number; row: number; col: number; x: number; y: number }> = [];
    let n = 1;
    for (let r = 0; r < sheet.rows; r++) {
      for (let c = 0; c < sheet.columns; c++) {
        cells.push({
          n: n++,
          row: r + 1,
          col: c + 1,
          x: Number(sheet.left_margin_mm) + c * pitchX,
          y: Number(sheet.top_margin_mm) + r * pitchY,
        });
      }
    }
    const gridWidth =
      Number(sheet.left_margin_mm) +
      sheet.columns * Number(sheet.label_width_mm) +
      Math.max(0, sheet.columns - 1) * Number(sheet.h_gap_mm);
    const gridHeight =
      Number(sheet.top_margin_mm) +
      sheet.rows * Number(sheet.label_height_mm) +
      Math.max(0, sheet.rows - 1) * Number(sheet.v_gap_mm);
    return { pitchX, pitchY, cells, gridWidth, gridHeight };
  }, [sheet]);

  // ---------------- Validation ----------------
  const validation = useMemo(() => {
    if (!product) return { ok: false, message: "Select a product." };
    if (!template) return { ok: false, message: "Select a template." };
    if (!sheet) return { ok: false, message: "Select a label sheet." };
    if (!grid) return { ok: false, message: "Grid is not initialised." };

    if (sheet.rows < 1 || sheet.columns < 1)
      return { ok: false, message: "Sheet rows/columns must be at least 1." };

    if (grid.gridWidth > Number(sheet.paper_width_mm) + TOL)
      return {
        ok: false,
        message: "Grid width exceeds paper width. Adjust sheet margins/gaps.",
      };
    if (grid.gridHeight > Number(sheet.paper_height_mm) + TOL)
      return {
        ok: false,
        message: "Grid height exceeds paper height. Adjust sheet margins/gaps.",
      };

    if (
      tplW > Number(sheet.label_width_mm) + TOL ||
      tplH > Number(sheet.label_height_mm) + TOL
    )
      return {
        ok: false,
        message: "This template does not fit the selected label sheet.",
      };

    return { ok: true as const, message: "Sheet is valid and ready." };
  }, [product, template, sheet, grid, tplW, tplH]);

  function handlePrint() {
    if (!validation.ok) {
      toast.error(validation.message);
      return;
    }
    toast.success(
      `Grid ready — ${grid?.cells.length} labels. Vector PDF output arrives in Build 05C.`,
    );
  }

  function zoomIn() {
    const i = ZOOM_LEVELS.indexOf(zoom as any);
    if (i < ZOOM_LEVELS.length - 1) setZoom(ZOOM_LEVELS[i + 1]);
  }
  function zoomOut() {
    const i = ZOOM_LEVELS.indexOf(zoom as any);
    if (i > 0) setZoom(ZOOM_LEVELS[i - 1]);
  }

  const objects = objectsQ.data ?? [];

  return (
    <div className="h-full flex flex-col">
      {/* Toolbar */}
      <div className="h-12 shrink-0 border-b bg-white flex items-center px-3 gap-2">
        <div className="h-8 w-8 rounded-md bg-primary/10 flex items-center justify-center">
          <Grid3x3 className="h-4 w-4 text-primary" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-semibold">Grid Engine</div>
          <div className="text-[10px] text-muted-foreground">
            Clone one label into a complete printable sheet
          </div>
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={zoomOut} className="h-8 px-2">
            <ZoomOut className="h-4 w-4" />
          </Button>
          <Select value={String(zoom)} onValueChange={(v) => setZoom(Number(v))}>
            <SelectTrigger className="h-8 w-20 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ZOOM_LEVELS.map((z) => (
                <SelectItem key={z} value={String(z)}>
                  {Math.round(z * 100)}%
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" variant="ghost" onClick={zoomIn} className="h-8 px-2">
            <ZoomIn className="h-4 w-4" />
          </Button>

          <div className="w-px h-6 bg-slate-200 mx-1" />

          <label className="flex items-center gap-1.5 text-xs text-slate-600 px-2">
            <Bug className="h-3.5 w-3.5" />
            Debug
            <Switch checked={debug} onCheckedChange={setDebug} />
          </label>

          <Button
            size="sm"
            onClick={handlePrint}
            disabled={!validation.ok}
            className="gap-1.5 ml-1"
          >
            <Printer className="h-4 w-4" /> Print sheet
          </Button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 grid grid-cols-[minmax(280px,22%)_1fr_minmax(240px,20%)]">
        {/* LEFT — Selectors */}
        <aside className="border-r bg-white flex flex-col min-h-0 overflow-auto">
          <div className="p-3 space-y-3">
            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold uppercase text-slate-500">
                Product
              </Label>
              <Select value={productId} onValueChange={setProductId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select product" />
                </SelectTrigger>
                <SelectContent>
                  {(productsQ.data ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.model_name} · {p.product_code}
                    </SelectItem>
                  ))}
                  {productsQ.data?.length === 0 && (
                    <div className="px-2 py-2 text-xs text-muted-foreground">
                      No products yet.
                    </div>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold uppercase text-slate-500">
                Template
              </Label>
              <Select value={templateId} onValueChange={setTemplateId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select template" />
                </SelectTrigger>
                <SelectContent>
                  {(templatesQ.data ?? []).map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.template_name} ({Number(t.label_width_mm)}×
                      {Number(t.label_height_mm)} mm)
                    </SelectItem>
                  ))}
                  {templatesQ.data?.length === 0 && (
                    <div className="px-2 py-2 text-xs text-muted-foreground">
                      No templates yet.
                    </div>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold uppercase text-slate-500">
                Label Sheet
              </Label>
              <Select value={sheetId} onValueChange={setSheetId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select sheet" />
                </SelectTrigger>
                <SelectContent>
                  {(sheetsQ.data ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.sheet_name} · {s.rows}×{s.columns}
                    </SelectItem>
                  ))}
                  {sheetsQ.data?.length === 0 && (
                    <div className="px-2 py-2 text-xs text-muted-foreground">
                      No sheets. Create one in Label Sheets.
                    </div>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div
              className={cn(
                "rounded-md border p-2.5 text-[11px] flex items-start gap-2",
                validation.ok
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-amber-50 border-amber-200 text-amber-800",
              )}
            >
              {validation.ok ? (
                <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              )}
              <span>{validation.message}</span>
            </div>

            {product && (
              <div className="rounded-md border bg-slate-50 p-2.5 text-[11px] space-y-1">
                <div className="font-medium text-slate-700">{product.model_name}</div>
                <div className="text-muted-foreground">
                  {product.product_code} · {product.barcode}
                </div>
                <div className="text-muted-foreground">
                  ₹{Number(product.mrp).toLocaleString("en-IN")}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* CENTER — Sheet preview */}
        <section className="bg-slate-200 min-h-0 overflow-auto p-8 flex items-start justify-center">
          {!sheet ? (
            <div className="text-sm text-slate-500 mt-20">
              Select a label sheet to generate the grid.
            </div>
          ) : !template ? (
            <div className="text-sm text-slate-500 mt-20">
              Select a template to clone into every cell.
            </div>
          ) : (
            <SheetCanvas
              sheet={sheet}
              tplW={tplW}
              tplH={tplH}
              objects={objects}
              cells={grid?.cells ?? []}
              zoom={zoom}
              debug={debug}
              fits={validation.ok}
            />
          )}
        </section>

        {/* RIGHT — Debug panel */}
        <aside className="border-l bg-white flex flex-col min-h-0 overflow-auto">
          <div className="p-3 space-y-3 text-[11px]">
            <div>
              <div className="font-semibold uppercase text-slate-500 tracking-wide">
                Sheet Details
              </div>
              <div className="mt-1 space-y-0.5">
                <DebugRow k="Sheet" v={sheet?.sheet_name ?? "—"} />
                <DebugRow k="Paper" v={sheet ? `${sheet.paper_size}` : "—"} />
                <DebugRow
                  k="Paper size"
                  v={sheet ? `${sheet.paper_width_mm} × ${sheet.paper_height_mm} mm` : "—"}
                />
                <DebugRow k="Rows" v={String(sheet?.rows ?? "—")} />
                <DebugRow k="Columns" v={String(sheet?.columns ?? "—")} />
                <DebugRow
                  k="Label"
                  v={sheet ? `${sheet.label_width_mm} × ${sheet.label_height_mm} mm` : "—"}
                />
                <DebugRow
                  k="Margins L/T"
                  v={sheet ? `${sheet.left_margin_mm} / ${sheet.top_margin_mm} mm` : "—"}
                />
                <DebugRow
                  k="Gaps H/V"
                  v={sheet ? `${sheet.h_gap_mm} / ${sheet.v_gap_mm} mm` : "—"}
                />
                <DebugRow k="DPI" v={String(sheet?.dpi ?? "—")} />
              </div>
            </div>

            <div>
              <div className="font-semibold uppercase text-slate-500 tracking-wide">
                Grid Math
              </div>
              <div className="mt-1 space-y-0.5">
                <DebugRow k="Pitch X" v={grid ? `${grid.pitchX.toFixed(2)} mm` : "—"} />
                <DebugRow k="Pitch Y" v={grid ? `${grid.pitchY.toFixed(2)} mm` : "—"} />
                <DebugRow
                  k="Grid W"
                  v={grid ? `${grid.gridWidth.toFixed(2)} mm` : "—"}
                />
                <DebugRow
                  k="Grid H"
                  v={grid ? `${grid.gridHeight.toFixed(2)} mm` : "—"}
                />
                <DebugRow
                  k="Expected"
                  v={sheet ? String(sheet.rows * sheet.columns) : "—"}
                />
                <DebugRow k="Rendered" v={String(grid?.cells.length ?? "—")} />
                <DebugRow k="Tolerance" v={`±${TOL} mm`} />
              </div>
            </div>

            <div>
              <div className="font-semibold uppercase text-slate-500 tracking-wide">
                Template
              </div>
              <div className="mt-1 space-y-0.5">
                <DebugRow k="Name" v={template?.template_name ?? "—"} />
                <DebugRow
                  k="Size"
                  v={template ? `${tplW} × ${tplH} mm` : "—"}
                />
                <DebugRow k="Objects" v={String(objects.length)} />
              </div>
            </div>

            {sheet && (
              <Badge variant="outline" className="text-[10px]">
                {sheet.rows * sheet.columns} labels · {Math.round(zoom * 100)}%
              </Badge>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function DebugRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 shrink-0 text-muted-foreground">{k}</span>
      <span className="font-mono text-slate-700 truncate">{v}</span>
    </div>
  );
}

// ---------------- Sheet Canvas ----------------
function SheetCanvas({
  sheet,
  tplW,
  tplH,
  objects,
  cells,
  zoom,
  debug,
  fits,
}: {
  sheet: SheetRow;
  tplW: number;
  tplH: number;
  objects: DesignObject[];
  cells: Array<{ n: number; row: number; col: number; x: number; y: number }>;
  zoom: number;
  debug: boolean;
  fits: boolean;
}) {
  // px per mm at 96dpi CSS baseline is 3.7795; apply zoom on top
  const PX_PER_MM = 3.7795275591 * zoom;
  const paperW = Number(sheet.paper_width_mm) * PX_PER_MM;
  const paperH = Number(sheet.paper_height_mm) * PX_PER_MM;
  const cellW = Number(sheet.label_width_mm) * PX_PER_MM;
  const cellH = Number(sheet.label_height_mm) * PX_PER_MM;

  // Center the template inside the cell (template can be smaller than the cell)
  const offsetX = (Number(sheet.label_width_mm) - tplW) / 2;
  const offsetY = (Number(sheet.label_height_mm) - tplH) / 2;

  return (
    <div
      className="bg-white shadow-2xl relative"
      style={{ width: paperW, height: paperH }}
    >
      {/* Page border */}
      <div className="absolute inset-0 border border-slate-300 pointer-events-none" />

      {cells.map((c) => {
        const left = c.x * PX_PER_MM;
        const top = c.y * PX_PER_MM;
        return (
          <div
            key={c.n}
            className={cn(
              "absolute overflow-hidden",
              fits
                ? "border border-dashed border-slate-300"
                : "border border-red-400 border-dashed",
            )}
            style={{ left, top, width: cellW, height: cellH }}
          >
            {/* Cloned label — positioned inside the cell */}
            {fits && (
              <div
                className="absolute"
                style={{
                  left: Math.max(0, offsetX) * PX_PER_MM,
                  top: Math.max(0, offsetY) * PX_PER_MM,
                  width: tplW * PX_PER_MM,
                  height: tplH * PX_PER_MM,
                }}
              >
                {objects
                  .filter((o) => o.visible)
                  .map((o) => (
                    <div
                      key={`${c.n}-${o.id}`}
                      style={{
                        position: "absolute",
                        left: o.x * PX_PER_MM,
                        top: o.y * PX_PER_MM,
                        width: o.w * PX_PER_MM,
                        height: o.h * PX_PER_MM,
                        opacity: o.opacity,
                        transform: o.rotation
                          ? `rotate(${o.rotation}deg)`
                          : undefined,
                        transformOrigin: "center center",
                      }}
                    >
                      <ObjectRenderer obj={o} />
                    </div>
                  ))}
              </div>
            )}

            {debug && (
              <div className="absolute top-0 left-0 text-[9px] font-mono bg-primary/80 text-white px-1 leading-tight">
                #{c.n} · R{c.row}C{c.col}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
