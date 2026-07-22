import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type ProductRow = {
  id: string;
  user_id: string;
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
  weight: number | null;
  country_of_origin: string | null;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type Mode = "create" | "edit" | "duplicate";

interface Props {
  open: boolean;
  mode: Mode;
  source?: ProductRow | null;
  userId: string;
  onOpenChange: (o: boolean) => void;
  onSaved: (row: ProductRow, opts?: { keepOpen?: boolean }) => void;
}

type FormState = {
  product_code: string;
  barcode: string;
  model_name: string;
  model_number: string;
  brand: string;
  category: string;
  color: string;
  size: string;
  mrp: string;
  selling_price: string;
  cost_price: string;
  hsn_code: string;
  weight: string;
  country_of_origin: string;
  description: string;
  is_active: boolean;
};

const empty: FormState = {
  product_code: "",
  barcode: "",
  model_name: "",
  model_number: "",
  brand: "",
  category: "",
  color: "",
  size: "",
  mrp: "",
  selling_price: "",
  cost_price: "",
  hsn_code: "",
  weight: "",
  country_of_origin: "India",
  description: "",
  is_active: true,
};

const fromRow = (r: ProductRow): FormState => ({
  product_code: r.product_code,
  barcode: r.barcode,
  model_name: r.model_name,
  model_number: r.model_number ?? "",
  brand: r.brand ?? "",
  category: r.category,
  color: r.color ?? "",
  size: r.size ?? "",
  mrp: String(r.mrp ?? ""),
  selling_price: r.selling_price != null ? String(r.selling_price) : "",
  cost_price: r.cost_price != null ? String(r.cost_price) : "",
  hsn_code: r.hsn_code ?? "",
  weight: r.weight != null ? String(r.weight) : "",
  country_of_origin: r.country_of_origin ?? "India",
  description: r.description ?? "",
  is_active: r.is_active,
});

async function generateCode(userId: string): Promise<string> {
  const { data, error } = await supabase.rpc("next_product_code", { _user_id: userId });
  if (error) throw error;
  return (data as string) ?? "PRD-000001";
}

export function ProductFormDialog({ open, mode, source, userId, onOpenChange, onSaved }: Props) {
  const [form, setForm] = useState<FormState>(empty);
  const [saving, setSaving] = useState(false);
  const [genLoading, setGenLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      if (mode === "edit" && source) {
        setForm(fromRow(source));
      } else if (mode === "duplicate" && source) {
        const base = fromRow(source);
        try {
          const code = await generateCode(userId);
          setForm({ ...base, product_code: code, barcode: "" });
        } catch {
          setForm({ ...base, product_code: "", barcode: "" });
        }
      } else {
        try {
          const code = await generateCode(userId);
          setForm({ ...empty, product_code: code });
        } catch {
          setForm(empty);
        }
      }
    })();
  }, [open, mode, source, userId]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const regenerate = async () => {
    setGenLoading(true);
    try {
      set("product_code", await generateCode(userId));
    } catch (e) {
      toast.error("Failed to generate product code");
    } finally {
      setGenLoading(false);
    }
  };

  const validate = (): string | null => {
    if (!form.product_code.trim()) return "Product Code is required";
    if (!form.barcode.trim()) return "Barcode is required";
    if (form.barcode.trim().length < 4) return "Barcode must be at least 4 characters";
    if (!form.model_name.trim()) return "Model Name is required";
    if (!form.category.trim()) return "Category is required";
    if (!form.mrp || isNaN(Number(form.mrp)) || Number(form.mrp) < 0) return "Valid MRP is required";
    return null;
  };

  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  const save = async (keepOpen: boolean) => {
    const err = validate();
    if (err) {
      toast.error(err);
      return;
    }
    setSaving(true);
    try {
      const payload = {
        user_id: userId,
        product_code: form.product_code.trim(),
        barcode: form.barcode.trim(),
        model_name: form.model_name.trim(),
        model_number: form.model_number.trim() || null,
        brand: form.brand.trim() || null,
        category: form.category.trim(),
        color: form.color.trim() || null,
        size: form.size.trim() || null,
        mrp: Number(form.mrp),
        selling_price: num(form.selling_price),
        cost_price: num(form.cost_price),
        hsn_code: form.hsn_code.trim() || null,
        weight: num(form.weight),
        country_of_origin: form.country_of_origin.trim() || null,
        description: form.description.trim() || null,
        is_active: form.is_active,
      };

      let result;
      if (mode === "edit" && source) {
        result = await supabase
          .from("products")
          .update(payload)
          .eq("id", source.id)
          .select()
          .single();
      } else {
        result = await supabase.from("products").insert(payload).select().single();
      }

      if (result.error) {
        const msg = result.error.message || "";
        if (msg.includes("products_barcode_unique_per_user")) {
          toast.error("A product with this barcode already exists");
        } else if (msg.includes("products_code_unique_per_user")) {
          toast.error("A product with this code already exists");
        } else {
          toast.error(msg || "Failed to save product");
        }
        return;
      }

      toast.success(mode === "edit" ? "Product updated" : "Product created");
      onSaved(result.data as ProductRow, { keepOpen });

      if (keepOpen) {
        try {
          const code = await generateCode(userId);
          setForm({ ...empty, product_code: code });
        } catch {
          setForm(empty);
        }
      } else {
        onOpenChange(false);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save product");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "edit" ? "Edit Product" : mode === "duplicate" ? "Duplicate Product" : "New Product"}
          </DialogTitle>
          <DialogDescription>
            {mode === "edit"
              ? "Update product details. Changes are saved to the database."
              : "Add a new product to the master catalog."}
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="basic" className="mt-2">
          <TabsList>
            <TabsTrigger value="basic">Basic</TabsTrigger>
            <TabsTrigger value="pricing">Pricing</TabsTrigger>
            <TabsTrigger value="details">Details</TabsTrigger>
          </TabsList>

          <TabsContent value="basic" className="space-y-4 pt-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Product Code *</Label>
                <div className="flex gap-2">
                  <Input value={form.product_code} onChange={(e) => set("product_code", e.target.value)} />
                  <Button type="button" variant="outline" size="icon" onClick={regenerate} disabled={genLoading} title="Auto-generate">
                    {genLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Barcode *</Label>
                <Input value={form.barcode} onChange={(e) => set("barcode", e.target.value)} placeholder="e.g. 8901234567890" />
              </div>
              <div className="space-y-1.5">
                <Label>Model Name *</Label>
                <Input value={form.model_name} onChange={(e) => set("model_name", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Model Number</Label>
                <Input value={form.model_number} onChange={(e) => set("model_number", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Category *</Label>
                <Input value={form.category} onChange={(e) => set("category", e.target.value)} placeholder="e.g. Backpack" />
              </div>
              <div className="space-y-1.5">
                <Label>Brand</Label>
                <Input value={form.brand} onChange={(e) => set("brand", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Color</Label>
                <Input value={form.color} onChange={(e) => set("color", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Size</Label>
                <Input value={form.size} onChange={(e) => set("size", e.target.value)} />
              </div>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <Switch checked={form.is_active} onCheckedChange={(v) => set("is_active", v)} id="is_active" />
              <Label htmlFor="is_active" className="cursor-pointer">Active</Label>
            </div>
          </TabsContent>

          <TabsContent value="pricing" className="space-y-4 pt-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label>MRP *</Label>
                <Input type="number" step="0.01" min="0" value={form.mrp} onChange={(e) => set("mrp", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Selling Price</Label>
                <Input type="number" step="0.01" min="0" value={form.selling_price} onChange={(e) => set("selling_price", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Cost Price</Label>
                <Input type="number" step="0.01" min="0" value={form.cost_price} onChange={(e) => set("cost_price", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>HSN Code</Label>
                <Input value={form.hsn_code} onChange={(e) => set("hsn_code", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Weight (kg)</Label>
                <Input type="number" step="0.001" min="0" value={form.weight} onChange={(e) => set("weight", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Country of Origin</Label>
                <Input value={form.country_of_origin} onChange={(e) => set("country_of_origin", e.target.value)} />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="details" className="space-y-4 pt-4">
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea rows={6} value={form.description} onChange={(e) => set("description", e.target.value)} />
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          {mode !== "edit" && (
            <Button variant="secondary" onClick={() => save(true)} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save & New"}
            </Button>
          )}
          <Button onClick={() => save(false)} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
