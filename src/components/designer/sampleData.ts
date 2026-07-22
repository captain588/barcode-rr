// Sample values used in the Designer to preview Dynamic Fields.
// At print time these are replaced by real values from the selected Product.

export const DYNAMIC_FIELDS: { key: string; label: string; token: string }[] = [
  { key: "product_code", label: "Product Code", token: "#PRODUCT_CODE#" },
  { key: "model_code", label: "Model Code", token: "#MODEL_CODE#" },
  { key: "model_name", label: "Model Name", token: "#MODEL_NAME#" },
  { key: "category", label: "Category", token: "#CATEGORY#" },
  { key: "brand", label: "Brand", token: "#BRAND#" },
  { key: "color", label: "Color", token: "#COLOR#" },
  { key: "size", label: "Size", token: "#SIZE#" },
  { key: "mrp", label: "MRP", token: "#MRP#" },
  { key: "selling_price", label: "Selling Price", token: "#SELLING_PRICE#" },
  { key: "cost_price", label: "Cost Price", token: "#COST_PRICE#" },
  { key: "hsn_code", label: "HSN Code", token: "#HSN_CODE#" },
  { key: "country_of_origin", label: "Country Of Origin", token: "#COUNTRY_OF_ORIGIN#" },
  { key: "description", label: "Description", token: "#DESCRIPTION#" },
  { key: "date", label: "Current Date", token: "#DATE#" },
  { key: "time", label: "Current Time", token: "#TIME#" },
  { key: "serial", label: "Serial Number", token: "#SERIAL#" },
  { key: "batch", label: "Batch Number", token: "#BATCH#" },
];

export function sampleValue(key: string): string {
  const now = new Date();
  const map: Record<string, string> = {
    product_code: "PRD-000123",
    model_code: "RR0007",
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
    date: now.toLocaleDateString(),
    time: now.toLocaleTimeString(),
    serial: "000001",
    batch: "BATCH-001",
  };
  return map[key.toLowerCase()] ?? `#${key}#`;
}

// Replace #TOKEN# placeholders with their sample values.
export function renderSampleText(text: string): string {
  if (!text) return "";
  return text.replace(/#([A-Z0-9_]+)#/g, (_m, k: string) => sampleValue(k));
}
