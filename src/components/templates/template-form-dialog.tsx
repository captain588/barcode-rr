import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";

export type TemplateRow = {
  id: string;
  user_id: string;
  template_code: string;
  template_name: string;
  description: string | null;
  linked_product_category: string | null;
  label_width_mm: number;
  label_height_mm: number;
  orientation: string;
  status: string;
  created_at: string;
  updated_at: string;
  label_sheet_id?: string | null;
  allow_product_binding?: boolean;
  default_product_id?: string | null;
  linked_brand?: string | null;
  supported_categories?: string[] | null;
};

type Mode = "create" | "edit" | "duplicate";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  mode: Mode;
  userId: string;
  initial?: TemplateRow | null;
  categories?: string[];
  onSaved: () => void;
};

const PRESETS = [
  { label: "50 × 25 mm (Standard)", w: 50, h: 25 },
  { label: "40 × 30 mm", w: 40, h: 30 },
  { label: "100 × 50 mm", w: 100, h: 50 },
  { label: "100 × 150 mm (Shipping)", w: 100, h: 150 },
  { label: "38.1 × 21.2 mm (A4 65)", w: 38.1, h: 21.2 },
  { label: "Custom", w: 0, h: 0 },
];

type SheetLite = {
  id: string;
  sheet_name: string;
  label_width_mm: number;
  label_height_mm: number;
};

type ProductLite = {
  id: string;
  product_code: string;
  model_name: string;
  brand: string | null;
  category: string;
};

export function TemplateFormDialog({
  open,
  onOpenChange,
  mode,
  userId,
  initial,
  categories = [],
  onSaved,
}: Props) {
  const [saving, setSaving] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [category, setCategory] = useState<string>("");
  const [width, setWidth] = useState<number>(50);
  const [height, setHeight] = useState<number>(25);
  const [orientation, setOrientation] = useState("landscape");
  const [status, setStatus] = useState("draft");

  // Build 05B additions
  const [labelSheetId, setLabelSheetId] = useState<string>("");
  const [allowBinding, setAllowBinding] = useState<boolean>(true);
  const [defaultProductId, setDefaultProductId] = useState<string>("");
  const [linkedBrand, setLinkedBrand] = useState<string>("");
  const [supportedCats, setSupportedCats] = useState<string[]>([]);

  // Print profile defaults (persisted onto a per-template default product's profile, or template-wide fallback)
  const [defaultCopies, setDefaultCopies] = useState<number>(1);
  const [defaultPrintMode, setDefaultPrintMode] = useState<string>("sheet");
  const [defaultPrinter, setDefaultPrinter] = useState<string>("");

  const [sheets, setSheets] = useState<SheetLite[]>([]);
  const [products, setProducts] = useState<ProductLite[]>([]);

  useEffect(() => {
    if (!open) return;
    (async () => {
      const [{ data: sheetData }, { data: productData }] = await Promise.all([
        supabase
          .from("label_sheets")
          .select("id, sheet_name, label_width_mm, label_height_mm")
          .order("sheet_name"),
        supabase
          .from("products")
          .select("id, product_code, model_name, brand, category")
          .order("model_name")
          .limit(500),
      ]);
      setSheets((sheetData ?? []) as SheetLite[]);
      setProducts((productData ?? []) as ProductLite[]);

      if (mode === "edit" && initial) {
        setCode(initial.template_code);
        setName(initial.template_name);
        setDesc(initial.description ?? "");
        setCategory(initial.linked_product_category ?? "");
        setWidth(Number(initial.label_width_mm));
        setHeight(Number(initial.label_height_mm));
        setOrientation(initial.orientation);
        setStatus(initial.status);
        setLabelSheetId(initial.label_sheet_id ?? "");
        setAllowBinding(initial.allow_product_binding ?? true);
        setDefaultProductId(initial.default_product_id ?? "");
        setLinkedBrand(initial.linked_brand ?? "");
        setSupportedCats(initial.supported_categories ?? []);
      } else {
        const { data } = await supabase.rpc("next_template_code", { _user_id: userId });
        setCode(typeof data === "string" ? data : "TPL-000001");
        if (mode === "duplicate" && initial) {
          setName(`${initial.template_name} (Copy)`);
          setDesc(initial.description ?? "");
          setCategory(initial.linked_product_category ?? "");
          setWidth(Number(initial.label_width_mm));
          setHeight(Number(initial.label_height_mm));
          setOrientation(initial.orientation);
          setStatus("draft");
          setLabelSheetId(initial.label_sheet_id ?? "");
          setAllowBinding(initial.allow_product_binding ?? true);
          setDefaultProductId(initial.default_product_id ?? "");
          setLinkedBrand(initial.linked_brand ?? "");
          setSupportedCats(initial.supported_categories ?? []);
        } else {
          setName("");
          setDesc("");
          setCategory("");
          setWidth(50);
          setHeight(25);
          setOrientation("landscape");
          setStatus("draft");
          setLabelSheetId("");
          setAllowBinding(true);
          setDefaultProductId("");
          setLinkedBrand("");
          setSupportedCats([]);
        }
      }
      setDefaultCopies(1);
      setDefaultPrintMode("sheet");
      setDefaultPrinter("");
    })();
  }, [open, mode, initial, userId]);

  const selectedSheet = useMemo(
    () => sheets.find((s) => s.id === labelSheetId) ?? null,
    [sheets, labelSheetId],
  );

  function validate(): string | null {
    if (!name.trim()) return "Template name is required.";
    if (!(width > 0) || !(height > 0)) return "Width and height must be greater than zero.";
    if (selectedSheet) {
      const sw = Number(selectedSheet.label_width_mm);
      const sh = Number(selectedSheet.label_height_mm);
      if (width > sw + 0.01 || height > sh + 0.01) {
        return `Label size (${width}×${height} mm) exceeds sheet cell size (${sw}×${sh} mm).`;
      }
    }
    if (allowBinding && defaultProductId && !products.find((p) => p.id === defaultProductId)) {
      return "Selected default product no longer exists.";
    }
    return null;
  }

  async function save(closeAfter: boolean) {
    const err = validate();
    if (err) {
      toast.error(err);
      return;
    }
    setSaving(true);
    const payload = {
      user_id: userId,
      template_code: code,
      template_name: name.trim(),
      description: desc.trim() || null,
      linked_product_category: category || null,
      label_width_mm: width,
      label_height_mm: height,
      orientation,
      status,
      label_sheet_id: labelSheetId || null,
      allow_product_binding: allowBinding,
      default_product_id: allowBinding && defaultProductId ? defaultProductId : null,
      linked_brand: linkedBrand.trim() || null,
      supported_categories: supportedCats,
    };
    let error;
    let savedId: string | null = null;
    if (mode === "edit" && initial) {
      ({ error } = await supabase
        .from("label_templates")
        .update(payload)
        .eq("id", initial.id));
      savedId = initial.id;
    } else {
      const { data, error: e } = await supabase
        .from("label_templates")
        .insert(payload)
        .select("id")
        .single();
      error = e;
      savedId = data?.id ?? null;
    }

    // Persist template-level print defaults onto default product's print profile
    if (!error && savedId && allowBinding && defaultProductId) {
      await supabase
        .from("print_profiles")
        .upsert(
          {
            user_id: userId,
            product_id: defaultProductId,
            template_id: savedId,
            label_sheet_id: labelSheetId || null,
            default_printer: defaultPrinter.trim() || null,
            default_copies: Math.max(1, defaultCopies),
            default_print_mode: defaultPrintMode,
          },
          { onConflict: "user_id,product_id" },
        );
    }

    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(mode === "edit" ? "Template updated" : "Template created");
    onSaved();
    if (closeAfter) {
      onOpenChange(false);
    } else {
      const { data } = await supabase.rpc("next_template_code", { _user_id: userId });
      setCode(typeof data === "string" ? data : code);
      setName("");
      setDesc("");
    }
  }

  const presetValue =
    PRESETS.find((p) => p.w === width && p.h === height)?.label ?? "Custom";

  function toggleCat(c: string) {
    setSupportedCats((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "edit"
              ? "Edit template"
              : mode === "duplicate"
                ? "Duplicate template"
                : "New template"}
          </DialogTitle>
          <DialogDescription>
            Templates connect a label design with its physical sheet, product binding, and print defaults.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="info" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="info">Info</TabsTrigger>
            <TabsTrigger value="size">Size &amp; Sheet</TabsTrigger>
            <TabsTrigger value="binding">Product Binding</TabsTrigger>
            <TabsTrigger value="print">Print Profile</TabsTrigger>
          </TabsList>

          {/* ---- Info ---- */}
          <TabsContent value="info" className="space-y-3 pt-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Template code</Label>
                <Input value={code} readOnly className="bg-slate-50" />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Template name *</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Backpack Hangtag 50x25"
                  autoFocus
                />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Description</Label>
                <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} />
              </div>
            </div>
          </TabsContent>

          {/* ---- Size & sheet ---- */}
          <TabsContent value="size" className="space-y-3 pt-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5 col-span-2">
                <Label>Preset size</Label>
                <Select
                  value={presetValue}
                  onValueChange={(v) => {
                    const p = PRESETS.find((x) => x.label === v);
                    if (p && p.w > 0) {
                      setWidth(p.w);
                      setHeight(p.h);
                    }
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PRESETS.map((p) => (
                      <SelectItem key={p.label} value={p.label}>{p.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Width (mm) *</Label>
                <Input type="number" min={1} step="0.1" value={width} onChange={(e) => setWidth(Number(e.target.value))} />
              </div>
              <div className="space-y-1.5">
                <Label>Height (mm) *</Label>
                <Input type="number" min={1} step="0.1" value={height} onChange={(e) => setHeight(Number(e.target.value))} />
              </div>
              <div className="space-y-1.5">
                <Label>Orientation</Label>
                <Select value={orientation} onValueChange={setOrientation}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="landscape">Landscape</SelectItem>
                    <SelectItem value="portrait">Portrait</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Default label sheet</Label>
                <Select
                  value={labelSheetId || "__none__"}
                  onValueChange={(v) => setLabelSheetId(v === "__none__" ? "" : v)}
                >
                  <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {sheets.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.sheet_name} ({Number(s.label_width_mm)}×{Number(s.label_height_mm)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {selectedSheet && (
                <div className="col-span-2 rounded border bg-slate-50 p-2 text-xs">
                  Sheet cell: {Number(selectedSheet.label_width_mm)} × {Number(selectedSheet.label_height_mm)} mm.
                  {(width > Number(selectedSheet.label_width_mm) ||
                    height > Number(selectedSheet.label_height_mm)) && (
                    <span className="text-red-600 ml-2">
                      Template size exceeds sheet cell.
                    </span>
                  )}
                </div>
              )}
            </div>
          </TabsContent>

          {/* ---- Product Binding ---- */}
          <TabsContent value="binding" className="space-y-3 pt-4">
            <div className="flex items-center justify-between rounded border p-3">
              <div>
                <div className="text-sm font-medium">Allow product binding</div>
                <div className="text-xs text-muted-foreground">
                  When enabled, the designer can pull live product data into fields.
                </div>
              </div>
              <Switch checked={allowBinding} onCheckedChange={setAllowBinding} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Default product category</Label>
                <Select
                  value={category || "__none__"}
                  onValueChange={(v) => setCategory(v === "__none__" ? "" : v)}
                >
                  <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Linked brand</Label>
                <Input
                  value={linkedBrand}
                  onChange={(e) => setLinkedBrand(e.target.value)}
                  placeholder="e.g. RR"
                />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Default product (optional)</Label>
                <Select
                  value={defaultProductId || "__none__"}
                  onValueChange={(v) => setDefaultProductId(v === "__none__" ? "" : v)}
                  disabled={!allowBinding}
                >
                  <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.product_code} — {p.model_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>Supported categories</Label>
                <div className="flex flex-wrap gap-1.5">
                  {categories.length === 0 && (
                    <span className="text-xs text-muted-foreground">No product categories yet.</span>
                  )}
                  {categories.map((c) => {
                    const active = supportedCats.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleCat(c)}
                        className={`text-xs rounded-full border px-2 py-1 ${
                          active ? "bg-primary text-primary-foreground border-primary" : "bg-white hover:bg-slate-50"
                        }`}
                      >
                        {c}
                        {active && <X className="inline h-3 w-3 ml-1" />}
                      </button>
                    );
                  })}
                </div>
                {supportedCats.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {supportedCats.map((c) => (
                      <Badge key={c} variant="secondary">{c}</Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          {/* ---- Print Profile ---- */}
          <TabsContent value="print" className="space-y-3 pt-4">
            <p className="text-xs text-muted-foreground">
              These defaults apply when this template is used with its default product. Per-product overrides live in the Print workspace.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Default printer</Label>
                <Input
                  value={defaultPrinter}
                  onChange={(e) => setDefaultPrinter(e.target.value)}
                  placeholder="e.g. Zebra ZD230"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Default label sheet</Label>
                <Select
                  value={labelSheetId || "__none__"}
                  onValueChange={(v) => setLabelSheetId(v === "__none__" ? "" : v)}
                >
                  <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {sheets.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.sheet_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Default copies</Label>
                <Input
                  type="number"
                  min={1}
                  value={defaultCopies}
                  onChange={(e) => setDefaultCopies(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Default print mode</Label>
                <Select value={defaultPrintMode} onValueChange={setDefaultPrintMode}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sheet">Sheet (A4 layout)</SelectItem>
                    <SelectItem value="roll">Roll (thermal)</SelectItem>
                    <SelectItem value="single">Single label</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          {mode !== "edit" && (
            <Button variant="secondary" onClick={() => save(false)} disabled={saving}>
              Save &amp; New
            </Button>
          )}
          <Button onClick={() => save(true)} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
