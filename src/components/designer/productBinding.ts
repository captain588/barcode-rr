import { create } from "zustand";

export type BoundProduct = {
  id: string;
  product_code: string;
  model_number: string | null;
  model_name: string;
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
  barcode: string;
};

type State = {
  product: BoundProduct | null;
  setProduct: (p: BoundProduct | null) => void;
  clear: () => void;
};

const KEY_PREFIX = "designer:product:";

export const useProductBinding = create<State>((set) => ({
  product: null,
  setProduct: (p) => set({ product: p }),
  clear: () => set({ product: null }),
}));

export function loadBoundProduct(templateId: string): BoundProduct | null {
  try {
    const raw = localStorage.getItem(KEY_PREFIX + templateId);
    return raw ? (JSON.parse(raw) as BoundProduct) : null;
  } catch {
    return null;
  }
}

export function saveBoundProduct(templateId: string, p: BoundProduct | null) {
  try {
    if (p) localStorage.setItem(KEY_PREFIX + templateId, JSON.stringify(p));
    else localStorage.removeItem(KEY_PREFIX + templateId);
  } catch {
    /* quota */
  }
}

export function formatCurrency(n: number | null | undefined): string {
  if (n == null || Number.isNaN(Number(n))) return "";
  return `\u20B9${Number(n).toLocaleString("en-IN")}`;
}

/** Resolve a field key (lower_snake) to the product-driven value. */
export function resolveProductField(key: string, p: BoundProduct): string {
  const k = key.toLowerCase();
  const now = new Date();
  switch (k) {
    case "product_code": return p.product_code ?? "";
    case "model_code":
    case "model_number": return p.model_number ?? "";
    case "model_name": return p.model_name ?? "";
    case "brand": return p.brand ?? "";
    case "category": return p.category ?? "";
    case "color": return p.color ?? "";
    case "size": return p.size ?? "";
    case "mrp": return formatCurrency(p.mrp);
    case "selling_price": return formatCurrency(p.selling_price);
    case "cost_price": return formatCurrency(p.cost_price);
    case "hsn_code": return p.hsn_code ?? "";
    case "country_of_origin": return p.country_of_origin ?? "";
    case "description": return p.description ?? "";
    case "weight": return p.weight != null ? `${p.weight}` : "";
    case "barcode": return p.barcode ?? "";
    case "date": return now.toLocaleDateString();
    case "time": return now.toLocaleTimeString();
    // Fields not yet in schema — leave blank so template shows nothing rather than lying.
    case "serial":
    case "serial_number":
    case "batch":
    case "batch_number":
    case "manufacturing_date":
    case "mfg_date":
    case "expiry_date":
    case "exp_date":
      return "";
    default:
      return "";
  }
}
