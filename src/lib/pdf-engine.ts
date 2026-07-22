// Independent Vector PDF Engine.
//
// Re-renders every label from saved object properties into a vector PDF
// (jsPDF, unit=mm). Barcodes and QR codes are drawn as filled vector
// rectangles from JsBarcode/QRCode module data — NOT rasterized. Text uses
// PDF core fonts. Shapes use native PDF drawing primitives. Only user-
// supplied bitmap images (image/logo objects) are embedded as raster.

import { jsPDF } from "jspdf";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";

import type {
  BarcodeProps,
  DesignObject,
  DynamicProps,
  ImageProps,
  QrProps,
  ShapeProps,
  TextProps,
} from "@/components/designer/types";
import { renderSampleText } from "@/components/designer/sampleData";
import type { BoundProduct } from "@/components/designer/productBinding";

const MM_PER_PT = 25.4 / 72;

export type PdfTemplate = {
  id: string;
  template_name: string;
  label_width_mm: number;
  label_height_mm: number;
  orientation: string;
};

export type PdfSheet = {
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
};

export type PdfInputs = {
  template: PdfTemplate;
  sheet: PdfSheet;
  objects: DesignObject[];
  product: BoundProduct | null;
  productName: string;
  totalLabels: number;
  softwareVersion?: string;
};

export type PdfValidation = { ok: boolean; message: string };

export function validatePdfInputs(input: PdfInputs): PdfValidation {
  const { template, sheet, objects, totalLabels } = input;
  if (!template) return { ok: false, message: "Template missing." };
  if (!sheet) return { ok: false, message: "Label sheet missing." };
  if (!objects || objects.length === 0)
    return { ok: false, message: "Template has no objects." };
  if (totalLabels <= 0) return { ok: false, message: "Quantity must be > 0." };

  const [tplW, tplH] = orientedTemplate(template);
  if (
    tplW > Number(sheet.label_width_mm) + 0.02 ||
    tplH > Number(sheet.label_height_mm) + 0.02
  ) {
    return { ok: false, message: "Template exceeds label cell size." };
  }
  for (const o of objects) {
    if (!o.visible) continue;
    if (o.x < -0.02 || o.y < -0.02 || o.x + o.w > tplW + 0.02 || o.y + o.h > tplH + 0.02) {
      return { ok: false, message: `Object "${o.name ?? o.type}" is outside label bounds.` };
    }
  }
  return { ok: true, message: "Valid" };
}

function orientedTemplate(t: PdfTemplate): [number, number] {
  const w = Number(t.label_width_mm);
  const h = Number(t.label_height_mm);
  return t.orientation === "portrait" && w > h ? [h, w] : [w, h];
}

export function generateLabelSheetPdf(input: PdfInputs): jsPDF {
  const { template, sheet, objects, product, productName, totalLabels } = input;

  const paperW = Number(sheet.paper_width_mm);
  const paperH = Number(sheet.paper_height_mm);
  const orientation: "portrait" | "landscape" = paperW > paperH ? "landscape" : "portrait";

  const doc = new jsPDF({
    unit: "mm",
    format: [paperW, paperH],
    orientation,
    compress: true,
  });

  doc.setProperties({
    title: `${template.template_name} — ${productName}`,
    subject: template.template_name,
    creator: "LabelForge",
    author: "LabelForge",
    keywords: `label,${template.template_name},${productName}`,
  });

  const [tplW, tplH] = orientedTemplate(template);
  const pitchX = Number(sheet.label_width_mm) + Number(sheet.h_gap_mm);
  const pitchY = Number(sheet.label_height_mm) + Number(sheet.v_gap_mm);
  const offX = Math.max(0, (Number(sheet.label_width_mm) - tplW) / 2);
  const offY = Math.max(0, (Number(sheet.label_height_mm) - tplH) / 2);

  const perPage = sheet.rows * sheet.columns;
  const total = Math.max(1, totalLabels);
  const pages = Math.ceil(total / perPage);

  let drawn = 0;
  for (let p = 0; p < pages; p++) {
    if (p > 0) doc.addPage([paperW, paperH], orientation);
    for (let r = 0; r < sheet.rows && drawn < total; r++) {
      for (let c = 0; c < sheet.columns && drawn < total; c++) {
        const x0 = Number(sheet.left_margin_mm) + c * pitchX + offX;
        const y0 = Number(sheet.top_margin_mm) + r * pitchY + offY;
        drawLabel(doc, x0, y0, tplW, tplH, objects, product);
        drawn++;
      }
    }
  }

  if (drawn !== total) {
    throw new Error(
      `Grid engine mismatch: expected ${total} labels, rendered ${drawn}.`,
    );
  }

  return doc;
}

// ----------- label & object drawing -----------

function drawLabel(
  doc: jsPDF,
  ox: number,
  oy: number,
  _w: number,
  _h: number,
  objects: DesignObject[],
  product: BoundProduct | null,
) {
  const sorted = [...objects]
    .filter((o) => o.visible)
    .sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0));

  for (const obj of sorted) {
    const x = ox + obj.x;
    const y = oy + obj.y;
    const w = obj.w;
    const h = obj.h;

    const rot = obj.rotation ?? 0;
    const wrap = rot % 360 !== 0;

    if (wrap) {
      doc.saveGraphicsState();
      // rotate around label object's center
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rad = (rot * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      // jsPDF Matrix: a b c d e f  (in mm because unit=mm)
      // rotate around (cx,cy): translate(cx,cy) rotate translate(-cx,-cy)
      // Combined matrix:
      const a = cos, b = sin, c = -sin, d = cos;
      const e = cx - cx * cos + cy * sin;
      const f = cy - cx * sin - cy * cos;
      const M = new (doc as any).Matrix(a, b, c, d, e, f);
      (doc as any).setCurrentTransformationMatrix(M);
    }

    try {
      drawObject(doc, obj, x, y, w, h, product);
    } catch (err) {
      console.error("PDF draw failed for object", obj.id, err);
    }

    if (wrap) doc.restoreGraphicsState();
  }
}

function drawObject(
  doc: jsPDF,
  obj: DesignObject,
  x: number,
  y: number,
  w: number,
  h: number,
  product: BoundProduct | null,
) {
  switch (obj.type) {
    case "text":
      drawText(doc, obj.props as unknown as TextProps, x, y, w, h, false, product);
      return;
    case "dynamic":
      drawText(doc, obj.props as unknown as DynamicProps, x, y, w, h, true, product);
      return;
    case "rect":
      drawRect(doc, obj.props as unknown as ShapeProps, x, y, w, h);
      return;
    case "line":
      drawLine(doc, obj.props as unknown as ShapeProps, x, y, w, h);
      return;
    case "circle":
      drawCircle(doc, obj.props as unknown as ShapeProps, x, y, w, h);
      return;
    case "barcode":
      drawBarcode(doc, obj.props as unknown as BarcodeProps, x, y, w, h, product);
      return;
    case "qr":
      drawQr(doc, obj.props as unknown as QrProps, x, y, w, h);
      return;
    case "image":
    case "logo":
      drawImage(doc, obj.props as unknown as ImageProps, x, y, w, h);
      return;
  }
}

function drawText(
  doc: jsPDF,
  props: TextProps | DynamicProps,
  x: number,
  y: number,
  w: number,
  h: number,
  dynamic: boolean,
  product: BoundProduct | null,
) {
  const raw = props.text || "";
  const shown = dynamic ? renderSampleText(raw, product) : raw;
  if (!shown) return;

  const family = "helvetica";
  const style =
    props.bold && props.italic
      ? "bolditalic"
      : props.bold
        ? "bold"
        : props.italic
          ? "italic"
          : "normal";
  doc.setFont(family, style);
  doc.setFontSize(props.fontSize);
  const [rC, gC, bC] = hexToRgb(props.color || "#111827");
  doc.setTextColor(rC, gC, bC);

  const textHeightMm = props.fontSize * MM_PER_PT;
  const baselineY = y + h / 2 + textHeightMm * 0.35;

  let anchorX = x;
  let align: "left" | "center" | "right" = "left";
  if (props.align === "center") {
    anchorX = x + w / 2;
    align = "center";
  } else if (props.align === "right") {
    anchorX = x + w;
    align = "right";
  }

  doc.text(shown, anchorX, baselineY, { align, baseline: "alphabetic" });

  if (props.underline) {
    const textW = doc.getTextWidth(shown);
    let ux = x;
    if (props.align === "center") ux = anchorX - textW / 2;
    else if (props.align === "right") ux = anchorX - textW;
    doc.setDrawColor(rC, gC, bC);
    doc.setLineWidth(Math.max(0.1, textHeightMm * 0.06));
    doc.line(ux, baselineY + textHeightMm * 0.12, ux + textW, baselineY + textHeightMm * 0.12);
  }
}

function drawRect(doc: jsPDF, props: ShapeProps, x: number, y: number, w: number, h: number) {
  const [sr, sg, sb] = hexToRgb(props.strokeColor || "#111827");
  doc.setDrawColor(sr, sg, sb);
  doc.setLineWidth(Math.max(0.05, Number(props.strokeWidth) || 0.3));
  const filled = props.fillColor && props.fillColor !== "transparent";
  if (filled) {
    const [fr, fg, fb] = hexToRgb(props.fillColor);
    doc.setFillColor(fr, fg, fb);
    doc.rect(x, y, w, h, "FD");
  } else {
    doc.rect(x, y, w, h, "S");
  }
}

function drawLine(doc: jsPDF, props: ShapeProps, x: number, y: number, w: number, h: number) {
  const [sr, sg, sb] = hexToRgb(props.strokeColor || "#111827");
  doc.setDrawColor(sr, sg, sb);
  doc.setLineWidth(Math.max(0.05, Number(props.strokeWidth) || 0.3));
  // horizontal line spanning w
  const yMid = y + h / 2;
  doc.line(x, yMid, x + w, yMid);
}

function drawCircle(doc: jsPDF, props: ShapeProps, x: number, y: number, w: number, h: number) {
  const [sr, sg, sb] = hexToRgb(props.strokeColor || "#111827");
  doc.setDrawColor(sr, sg, sb);
  doc.setLineWidth(Math.max(0.05, Number(props.strokeWidth) || 0.3));
  const rx = w / 2;
  const ry = h / 2;
  const cx = x + rx;
  const cy = y + ry;
  const filled = props.fillColor && props.fillColor !== "transparent";
  if (filled) {
    const [fr, fg, fb] = hexToRgb(props.fillColor);
    doc.setFillColor(fr, fg, fb);
    doc.ellipse(cx, cy, rx, ry, "FD");
  } else {
    doc.ellipse(cx, cy, rx, ry, "S");
  }
}

function drawBarcode(
  doc: jsPDF,
  props: BarcodeProps,
  x: number,
  y: number,
  w: number,
  h: number,
  product: BoundProduct | null,
) {
  const value =
    props.boundToProduct && product?.barcode
      ? product.barcode
      : (props.value || "").trim();
  if (!value) return;

  const orientation = (props.orientation ?? 0) as 0 | 90 | 180 | 270;
  const vertical = orientation === 90 || orientation === 270;

  // JsBarcode into a detached SVG to extract vector rects.
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  try {
    JsBarcode(svg as unknown as SVGElement, value, {
      format: props.symbology || "CODE128",
      displayValue: props.humanReadable && props.textPosition !== "none",
      textPosition: props.textPosition === "top" ? "top" : "bottom",
      margin: 0,
      width: Math.max(1, props.barWidth || 2),
      height: 60,
      fontSize: 14,
      background: "transparent",
    });
  } catch {
    // draw an error placeholder rect
    doc.setDrawColor(220, 38, 38);
    doc.setLineWidth(0.2);
    doc.rect(x, y, w, h, "S");
    doc.setFontSize(6);
    doc.setTextColor(220, 38, 38);
    doc.text("Invalid barcode", x + 0.5, y + 3);
    return;
  }

  const vb = svg.getAttribute("viewBox");
  let vbW = 0;
  let vbH = 0;
  if (vb) {
    const parts = vb.split(/\s+/).map(Number);
    vbW = parts[2] || 0;
    vbH = parts[3] || 0;
  }
  const rects = Array.from(svg.querySelectorAll("rect"));
  const texts = Array.from(svg.querySelectorAll("text"));
  if (vbW === 0 || vbH === 0) {
    for (const r of rects) {
      const rx = Number(r.getAttribute("x") || 0);
      const rw = Number(r.getAttribute("width") || 0);
      const ry = Number(r.getAttribute("y") || 0);
      const rh = Number(r.getAttribute("height") || 0);
      vbW = Math.max(vbW, rx + rw);
      vbH = Math.max(vbH, ry + rh);
    }
  }
  if (vbW === 0 || vbH === 0) return;

  // Orientation swaps drawing box dimensions inside the object rect.
  const boxW = vertical ? h : w;
  const boxH = vertical ? w : h;
  const sx = boxW / vbW;
  const sy = boxH / vbH;

  // If vertical, we rotate around the object center via CTM before drawing.
  const wrap = orientation !== 0;
  if (wrap) {
    doc.saveGraphicsState();
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rad = (orientation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const a = cos, b = sin, c = -sin, d = cos;
    const e = cx - cx * cos + cy * sin;
    const f = cy - cx * sin - cy * cos;
    const M = new (doc as any).Matrix(a, b, c, d, e, f);
    (doc as any).setCurrentTransformationMatrix(M);
  }

  // origin (top-left of unrotated barcode box) in mm
  const drawX = vertical ? x + (w - boxW) / 2 : x;
  const drawY = vertical ? y + (h - boxH) / 2 : y;

  doc.setFillColor(0, 0, 0);
  for (const r of rects) {
    // JsBarcode emits a full-size background <rect> with style="fill:transparent;"
    // as the first child. Filling that rect black would paint over the entire
    // barcode area — skip any rect whose fill is transparent, "none", or
    // explicitly non-black.
    const style = (r.getAttribute("style") || "").toLowerCase();
    const fillAttr = (r.getAttribute("fill") || "").toLowerCase();
    const isTransparent =
      style.includes("fill:transparent") ||
      style.includes("fill:none") ||
      fillAttr === "transparent" ||
      fillAttr === "none";
    const isNonBlack =
      (fillAttr && fillAttr !== "black" && fillAttr !== "#000" && fillAttr !== "#000000") ||
      (style.includes("fill:") &&
        !style.includes("fill:black") &&
        !style.includes("fill:#000") &&
        !style.includes("fill:rgb(0,0,0)") &&
        !style.includes("fill:transparent") &&
        !style.includes("fill:none"));
    if (isTransparent || isNonBlack) continue;

    const rx = Number(r.getAttribute("x") || 0);
    const ry = Number(r.getAttribute("y") || 0);
    const rw = Number(r.getAttribute("width") || 0);
    const rh = Number(r.getAttribute("height") || 0);
    if (!rw || !rh) continue;
    doc.rect(drawX + rx * sx, drawY + ry * sy, rw * sx, rh * sy, "F");
  }

  // Human-readable text (drawn from svg <text> nodes to keep position).
  if (texts.length > 0) {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(0, 0, 0);
    for (const t of texts) {
      const tx = Number(t.getAttribute("x") || 0);
      const ty = Number(t.getAttribute("y") || 0);
      const fs = Number(t.getAttribute("font-size") || 14);
      const anchor = (t.getAttribute("text-anchor") || "start") as "start" | "middle" | "end";
      const align = anchor === "middle" ? "center" : anchor === "end" ? "right" : "left";
      const fsMm = fs * sy;
      const fsPt = fsMm / MM_PER_PT;
      doc.setFontSize(Math.max(4, fsPt));
      doc.text(t.textContent || "", drawX + tx * sx, drawY + ty * sy, {
        align,
        baseline: "alphabetic",
      });
    }
  }

  if (wrap) doc.restoreGraphicsState();
}

function drawQr(doc: jsPDF, props: QrProps, x: number, y: number, w: number, h: number) {
  const value = props.value || " ";
  const qr = QRCode.create(value, { errorCorrectionLevel: props.ecc || "M" });
  const size = qr.modules.size;
  const data = qr.modules.data as unknown as ArrayLike<number>;
  const side = Math.min(w, h);
  const cell = side / size;
  const offX = x + (w - side) / 2;
  const offY = y + (h - side) / 2;
  doc.setFillColor(0, 0, 0);
  for (let yy = 0; yy < size; yy++) {
    let run = 0;
    for (let xx = 0; xx < size; xx++) {
      const on = data[yy * size + xx] === 1;
      if (on) {
        run++;
      } else if (run > 0) {
        doc.rect(offX + (xx - run) * cell, offY + yy * cell, run * cell, cell, "F");
        run = 0;
      }
    }
    if (run > 0) {
      doc.rect(offX + (size - run) * cell, offY + yy * cell, run * cell, cell, "F");
    }
  }
}

function drawImage(doc: jsPDF, props: ImageProps, x: number, y: number, w: number, h: number) {
  if (!props.src) return;
  const fmt = props.src.startsWith("data:image/png")
    ? "PNG"
    : props.src.startsWith("data:image/jpeg") || props.src.startsWith("data:image/jpg")
      ? "JPEG"
      : "PNG";
  try {
    doc.addImage(props.src, fmt, x, y, w, h, undefined, "SLOW");
  } catch (e) {
    console.warn("addImage failed", e);
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [17, 24, 39];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}
