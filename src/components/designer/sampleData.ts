// Sample values used in the Designer to preview Dynamic Fields.
// When a Product is bound to the template, real values from that product are used instead.

import { resolveProductField, type BoundProduct } from "./productBinding";

export const DYNAMIC_FIELDS: { key: string; label: string; token: string }[] = [
  { key: "product_code", label: "Product Code", token: "#PRODUCT_CODE#" },
  { key: "model_code", label: "Model Code", token: "#MODEL_CODE#" },
  { key: "model_name", label: "Model Name", token: "#MODEL_NAME#" },
  { key: "brand", label: "Brand", token: "#BRAND#" },
  { key: "category", label: "Category", token: "#CATEGORY#" },
  { key: "color", label: "Color", token: "#COLOR#" },
  { key: "size", label: "Size", token: "#SIZE#" },
  { key: "mrp", label: "MRP", token: "#MRP#" },
  { key: "selling_price", label: "Selling Price", token: "#SELLING_PRICE#" },
  { key: "cost_price", label: "Cost Price", token: "#COST_PRICE#" },
  { key: "hsn_code", label: "HSN Code", token: "#HSN_CODE#" },
  { key: "country_of_origin", label: "Country Of Origin", token: "#COUNTRY_OF_ORIGIN#" },
  { key: "description", label: "Description", token: "#DESCRIPTION#" },
  { key: "weight", label: "Weight", token: "#WEIGHT#" },
  { key: "barcode", label: "Barcode", token: "#BARCODE#" },
  { key: "batch", label: "Batch Number", token: "#BATCH#" },
  { key: "serial", label: "Serial Number", token: "#SERIAL#" },
  { key: "manufacturing_date", label: "Manufacturing Date", token: "#MANUFACTURING_DATE#" },
  { key: "expiry_date", label: "Expiry Date", token: "#EXPIRY_DATE#" },
  { key: "date", label: "Current Date", token: "#DATE#" },
  { key: "time", label: "Current Time", token: "#TIME#" },
];

export function sampleValue(key: string): string {
  const now = new Date();
  const map: Record<string, string> = {
    product_code: "PRD-000123",
    model_code: "RR0007",
    model_number: "RR0007",
    model_name: "RR Backpack",
    category: "Bags",
    brand: "RR",
    color: "Black",
    size: "Large",
    mrp: "\u20B9999",
    selling_price: "\u20B9899",
    cost_price: "\u20B9500",
    hsn_code: "4202",
    country_of_origin: "India",
    description: "Premium quality",
    weight: "0.5",
    barcode: "1234567890128",
    date: now.toLocaleDateString(),
    time: now.toLocaleTimeString(),
    serial: "000001",
    batch: "BATCH-001",
    manufacturing_date: now.toLocaleDateString(),
    expiry_date: now.toLocaleDateString(),
  };
  return map[key.toLowerCase()] ?? `#${key}#`;
}

// Replace #TOKEN# placeholders. If a product is provided, use its real values;
// otherwise fall back to sample values so the designer preview always has content.
export function renderSampleText(text: string, product?: BoundProduct | null): string {
  if (!text) return "";
  return text.replace(/#([A-Z0-9_]+)#/g, (_m, k: string) => {
    if (product) return resolveProductField(k, product);
    return sampleValue(k);
  });
}
