import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import type { BoundProduct } from "./productBinding";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  userId: string;
  onSelect: (p: BoundProduct) => void;
};

export function ProductSelectDialog({ open, onOpenChange, userId, onSelect }: Props) {
  const [q, setQ] = useState("");

  const productsQ = useQuery({
    queryKey: ["designer-products", userId],
    enabled: !!userId && open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select(
          "id, product_code, model_number, model_name, brand, category, color, size, mrp, selling_price, cost_price, hsn_code, country_of_origin, description, weight, barcode",
        )
        .eq("user_id", userId)
        .eq("is_active", true)
        .order("model_name", { ascending: true })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as BoundProduct[];
    },
  });

  const filtered = useMemo(() => {
    const list = productsQ.data ?? [];
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter((p) => {
      return [
        p.barcode,
        p.product_code,
        p.model_name,
        p.model_number,
        p.category,
        p.color,
        p.brand,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(s));
    });
  }, [productsQ.data, q]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0">
        <DialogHeader className="px-6 pt-6">
          <DialogTitle>Select Product</DialogTitle>
          <DialogDescription>
            Choose a product to use as the live data source for this template.
          </DialogDescription>
        </DialogHeader>
        <div className="px-6 pt-3">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by barcode, code, model, category, color, brand"
              className="pl-8"
            />
          </div>
        </div>
        <ScrollArea className="max-h-[420px] px-2 pb-4">
          <div className="divide-y divide-slate-100">
            {productsQ.isLoading && (
              <div className="p-6 text-sm text-muted-foreground text-center">Loading products…</div>
            )}
            {!productsQ.isLoading && filtered.length === 0 && (
              <div className="p-6 text-sm text-muted-foreground text-center">
                No matching products
              </div>
            )}
            {filtered.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  onSelect(p);
                  onOpenChange(false);
                }}
                className="w-full text-left px-4 py-2.5 hover:bg-slate-50 flex items-center gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{p.model_name}</div>
                  <div className="text-[11px] text-muted-foreground truncate flex flex-wrap gap-x-2">
                    <span className="font-mono">{p.product_code}</span>
                    {p.model_number && <span>· {p.model_number}</span>}
                    <span>· {p.category}</span>
                    {p.brand && <span>· {p.brand}</span>}
                    {p.color && <span>· {p.color}</span>}
                    {p.size && <span>· {p.size}</span>}
                  </div>
                  <div className="text-[11px] text-muted-foreground font-mono truncate">
                    {p.barcode}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <Badge variant="secondary" className="text-[11px]">
                    ₹{Number(p.mrp).toLocaleString("en-IN")}
                  </Badge>
                  {p.selling_price != null && (
                    <div className="text-[10px] text-muted-foreground mt-0.5">
                      Sell ₹{Number(p.selling_price).toLocaleString("en-IN")}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
