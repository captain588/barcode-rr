import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  { label: "Custom", w: 0, h: 0 },
];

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

  useEffect(() => {
    if (!open) return;
    (async () => {
      if (mode === "edit" && initial) {
        setCode(initial.template_code);
        setName(initial.template_name);
        setDesc(initial.description ?? "");
        setCategory(initial.linked_product_category ?? "");
        setWidth(Number(initial.label_width_mm));
        setHeight(Number(initial.label_height_mm));
        setOrientation(initial.orientation);
        setStatus(initial.status);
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
        } else {
          setName("");
          setDesc("");
          setCategory("");
          setWidth(50);
          setHeight(25);
          setOrientation("landscape");
          setStatus("draft");
        }
      }
    })();
  }, [open, mode, initial, userId]);

  async function save(closeAfter: boolean) {
    if (!name.trim()) {
      toast.error("Template name is required.");
      return;
    }
    if (!(width > 0) || !(height > 0)) {
      toast.error("Width and height must be greater than zero.");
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
    };
    let error;
    if (mode === "edit" && initial) {
      ({ error } = await supabase
        .from("label_templates")
        .update(payload)
        .eq("id", initial.id));
    } else {
      ({ error } = await supabase.from("label_templates").insert(payload));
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === "edit"
              ? "Edit template"
              : mode === "duplicate"
                ? "Duplicate template"
                : "New template"}
          </DialogTitle>
          <DialogDescription>
            Templates define label size and metadata. The visual designer will be built next.
          </DialogDescription>
        </DialogHeader>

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
            <Input
              type="number"
              min={1}
              step="0.1"
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Height (mm) *</Label>
            <Input
              type="number"
              min={1}
              step="0.1"
              value={height}
              onChange={(e) => setHeight(Number(e.target.value))}
            />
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
            <Label>Linked product category</Label>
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

          <div className="space-y-1.5 col-span-2">
            <Label>Description</Label>
            <Textarea
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              rows={3}
              placeholder="Optional notes about this template"
            />
          </div>
        </div>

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
