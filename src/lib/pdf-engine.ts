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

export type PdfCalibration = {
  hOffsetMm: number;
  vOffsetMm: number;
  scale: number; // 1 = 100%
};

export type PdfPrintSettings = {
  copies: number;         // whole-document copies (multiplies pages/labels)
  autoRotate: boolean;
  orientation?: "auto" | "portrait" | "landscape";
  fitPage?: boolean;      // true = fit content to paper; default false (actual size)
  collate?: boolean;      // metadata only; whole doc always emitted once
};

export type PdfCellOffset = {
  row: number;
  column: number;
  xMm: number;
  yMm: number;
};

/**
 * Printer Compensation — hardware-level shift in millimeters applied to
 * every label origin exactly once, BEFORE the alignment (sheet/row/column/
 * label) offsets. Compensates for a printer's own hardware origin drift
 * without touching sheet geometry, template coordinates, barcode positions,
 * or the grid engine.
 */
export type PdfHardwareOffset = {
  xMm: number;
  yMm: number;
};

export type PdfInputs = {
  template: PdfTemplate;
  sheet: PdfSheet;
  objects: DesignObject[];
  product: BoundProduct | null;
  productName: string;
  totalLabels: number;
  softwareVersion?: string;
  calibration?: PdfCalibration;
  hardwareOffset?: PdfHardwareOffset;
  /**
   * Final positioning layer — per-cell (row, column) offsets in mm applied
   * AFTER the Sheet Master grid formula and printer calibration. Sheet
   * geometry, template coordinates and barcode positions are never modified.
   */
  cellOffsets?: PdfCellOffset[];
  settings?: PdfPrintSettings;
};



export type PdfValidation = { ok: boolean; message: string };

type SheetPositioningGeometry = Readonly<{
  paperW: number;
  paperH: number;
  rows: number;
  columns: number;
  labelW: number;
  labelH: number;
  hGap: number;
  vGap: number;
  leftMargin: number;
  topMargin: number;
  pitchX: number;
  pitchY: number;
}>;

type LabelPosition = Readonly<{ x: number; y: number }>;

function buildSheetPositioningGeometry(sheet: PdfSheet): SheetPositioningGeometry {
  const geometry = {
    paperW: Number(sheet.paper_width_mm),
    paperH: Number(sheet.paper_height_mm),
    rows: Number(sheet.rows),
    columns: Number(sheet.columns),
    labelW: Number(sheet.label_width_mm),
    labelH: Number(sheet.label_height_mm),
    hGap: Number(sheet.h_gap_mm),
    vGap: Number(sheet.v_gap_mm),
    leftMargin: Number(sheet.left_margin_mm),
    topMargin: Number(sheet.top_margin_mm),
    pitchX: Number(sheet.label_width_mm) + Number(sheet.h_gap_mm),
    pitchY: Number(sheet.label_height_mm) + Number(sheet.v_gap_mm),
  } as const;

  for (const [name, value] of Object.entries(geometry)) {
    if (!Number.isFinite(value)) {
      throw new Error(`Label sheet geometry is invalid: ${name} must be a finite number.`);
    }
  }
  if (geometry.rows <= 0 || geometry.columns <= 0) {
    throw new Error("Label sheet geometry is invalid: rows and columns must be greater than zero.");
  }
  if (geometry.labelW <= 0 || geometry.labelH <= 0) {
    throw new Error("Label sheet geometry is invalid: label width and height must be greater than zero.");
  }

  return Object.freeze(geometry);
}

function getLabelPosition(geometry: SheetPositioningGeometry, row: number, col: number): LabelPosition {
  return Object.freeze({
    x: geometry.leftMargin + col * geometry.pitchX,
    y: geometry.topMargin + row * geometry.pitchY,
  });
}

function validateLabelPositioningGeometry(geometry: SheetPositioningGeometry): void {
  const assertClose = (actual: number, expected: number, label: string): void => {
    if (Math.abs(actual - expected) > 1e-9) {
      throw new Error(
        `Grid geometry validation failed at ${label}: expected ${expected}, got ${actual}.`,
      );
    }
  };

  const sampleIndexes = Array.from(
    new Set([
      0,
      Math.floor((geometry.rows * geometry.columns - 1) / 2),
      geometry.rows * geometry.columns - 1,
    ]),
  );

  for (const index of sampleIndexes) {
    const row = Math.floor(index / geometry.columns);
    const col = index % geometry.columns;
    const position = getLabelPosition(geometry, row, col);
    assertClose(position.x, geometry.leftMargin + col * geometry.pitchX, `label ${index + 1} X`);
    assertClose(position.y, geometry.topMargin + row * geometry.pitchY, `label ${index + 1} Y`);
  }
}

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
  const settings: PdfPrintSettings = {
    copies: 1,
    autoRotate: true,
    orientation: "auto",
    fitPage: false,
    collate: true,
    ...(input.settings || {}),
  };
  const geometry = buildSheetPositioningGeometry(sheet);
  const { paperW, paperH } = geometry;
  const paperOrientation: "portrait" | "landscape" =
    paperW > paperH ? "landscape" : "portrait";
  const chosenOrientation: "portrait" | "landscape" =
    settings.orientation && settings.orientation !== "auto"
      ? settings.orientation
      : paperOrientation;

  const doc = new jsPDF({
    unit: "mm",
    format: [paperW, paperH],
    orientation: chosenOrientation,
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

  validateLabelPositioningGeometry(geometry);

  const perPage = geometry.rows * geometry.columns;
  const copies = Math.max(1, Math.floor(settings.copies || 1));
  const total = Math.max(1, totalLabels) * copies;
  const pages = Math.ceil(total / perPage);

  // Printer calibration is applied exactly once, here, to the final label
  // origin — after the Label Sheet Master grid formula has produced the
  // absolute (x0, y0) for each cell. Base sheet geometry, template object
  // coordinates, and barcode positions are never modified.
  const rawScale = Number(input.calibration?.scale);
  const cal: PdfCalibration = {
    hOffsetMm: Number(input.calibration?.hOffsetMm) || 0,
    vOffsetMm: Number(input.calibration?.vOffsetMm) || 0,
    scale: Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1,
  };

  // Build a fast lookup of per-cell alignment offsets. Applied as the FINAL
  // positioning layer, after the Sheet Master grid formula and printer
  // calibration. Never mutates sheet geometry or template coordinates.
  const cellOffsetMap = new Map<string, { x: number; y: number }>();
  for (const o of input.cellOffsets ?? []) {
    const x = Number(o.xMm);
    const y = Number(o.yMm);
    if (!Number.isFinite(x) && !Number.isFinite(y)) continue;
    cellOffsetMap.set(`${o.row}:${o.column}`, {
      x: Number.isFinite(x) ? x : 0,
      y: Number.isFinite(y) ? y : 0,
    });
  }

  // Printer Compensation — hardware origin drift, applied once per label
  // BEFORE per-cell alignment offsets. Never mutates sheet geometry.
  const hwX = Number(input.hardwareOffset?.xMm) || 0;
  const hwY = Number(input.hardwareOffset?.yMm) || 0;

  let drawn = 0;
  for (let p = 0; p < pages; p++) {
    if (p > 0) doc.addPage([paperW, paperH], chosenOrientation);
    for (let r = 0; r < geometry.rows && drawn < total; r++) {
      for (let c = 0; c < geometry.columns && drawn < total; c++) {
        const { x: x0, y: y0 } = getLabelPosition(geometry, r, c);
        // Calibration: applied once to the grid-derived origin.
        const xCal = x0 * cal.scale + cal.hOffsetMm;
        const yCal = y0 * cal.scale + cal.vOffsetMm;
        // Hardware compensation (printer origin drift).
        const xHw = xCal + hwX;
        const yHw = yCal + hwY;
        // Final per-cell alignment offset (Print Alignment Editor).
        const off = cellOffsetMap.get(`${r}:${c}`);
        const finalX = off ? xHw + off.x : xHw;
        const finalY = off ? yHw + off.y : yHw;
        drawLabel(doc, finalX, finalY, tplW, tplH, objects, product);
        drawn++;
      }
    }
  }


  if (drawn !== total) {
    throw new Error(
      `Grid engine mismatch: expected ${total} labels, rendered ${drawn}.`,
    );
  }


  // Autorotate / fitPage hints are metadata only; page orientation already chosen above.
  void settings.autoRotate;
  void settings.fitPage;

  return doc;
}

// ----------- Printer Calibration Test Sheet -----------
//
// Emits a single-page PDF with crosshairs at each corner (10mm from the paper
// edge), a centered ruler, and instructions. Operator prints at 100% actual
// size, measures the offset from the paper edge to the printed crosshair,
// subtracts 10mm — the difference is the printer's Horizontal / Vertical
// offset in mm.
export function generateCalibrationPdf(sheet: PdfSheet): jsPDF {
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
    title: "LabelForge — Printer Calibration Sheet",
    creator: "LabelForge",
    author: "LabelForge",
  });

  const M = 10; // crosshair inset from edge (mm)
  const L = 15; // crosshair arm length (mm)
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.2);

  const corners: [number, number, string][] = [
    [M, M, "TL"],
    [paperW - M, M, "TR"],
    [M, paperH - M, "BL"],
    [paperW - M, paperH - M, "BR"],
  ];
  for (const [cx, cy, label] of corners) {
    doc.line(cx - L / 2, cy, cx + L / 2, cy);
    doc.line(cx, cy - L / 2, cx, cy + L / 2);
    doc.circle(cx, cy, 1.5, "S");
    doc.setFontSize(7);
    doc.setTextColor(80, 80, 80);
    doc.text(`${label} (${M}mm, ${M}mm)`, cx + 3, cy - 3);
  }

  // Centered instruction block
  doc.setFontSize(14);
  doc.setTextColor(0, 0, 0);
  doc.text("Printer Calibration Sheet", paperW / 2, paperH / 2 - 10, { align: "center" });
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);
  const lines = [
    "1. Print this page at 100% actual size (no scaling).",
    "2. Measure the distance from the paper edge to the printed crosshair.",
    "3. Horizontal offset = (measured X) − 10 mm.",
    "4. Vertical offset = (measured Y) − 10 mm.",
    "5. Enter values in the Calibration Wizard, then Save.",
  ];
  lines.forEach((t, i) => {
    doc.text(t, paperW / 2, paperH / 2 + i * 5, { align: "center" });
  });

  // Ruler along the top edge (0..100mm)
  const ry = 25;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.15);
  const rulerLen = Math.min(100, paperW - 2 * M);
  const rx0 = (paperW - rulerLen) / 2;
  doc.line(rx0, ry, rx0 + rulerLen, ry);
  for (let mm = 0; mm <= rulerLen; mm++) {
    const h = mm % 10 === 0 ? 3 : mm % 5 === 0 ? 2 : 1;
    doc.line(rx0 + mm, ry, rx0 + mm, ry + h);
    if (mm % 10 === 0) {
      doc.setFontSize(6);
      doc.text(`${mm}`, rx0 + mm, ry + 6, { align: "center" });
    }
  }

  return doc;
}

// ----------- Printer Compensation Test Sheet -----------
//
// Full-page hardware calibration reference. Draws:
//   • Corner crosses (TL, TR, BL, BR) with coordinate labels
//   • Center cross
//   • Millimetre rulers along top and left edges
//   • Printable-area border (10 mm inset)
//   • 10 mm reference grid
// The hardware compensation offset is applied so the operator can visually
// confirm the shift on the physical page. This page is used ONLY for
// hardware calibration and never for label output.
export function generatePrinterCompensationTestPdf(
  sheet: PdfSheet,
  hardware: PdfHardwareOffset = { xMm: 0, yMm: 0 },
): jsPDF {
  const paperW = Number(sheet.paper_width_mm);
  const paperH = Number(sheet.paper_height_mm);
  const orientation: "portrait" | "landscape" =
    paperW > paperH ? "landscape" : "portrait";
  const doc = new jsPDF({ unit: "mm", format: [paperW, paperH], orientation, compress: true });
  doc.setProperties({
    title: "LabelForge — Printer Compensation Test Sheet",
    creator: "LabelForge",
    author: "LabelForge",
  });

  const dx = Number(hardware.xMm) || 0;
  const dy = Number(hardware.yMm) || 0;
  const inset = 10; // mm — printable area frame
  const armLen = 12; // mm — cross arm length

  const drawCross = (cx: number, cy: number, label: string) => {
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.line(cx - armLen / 2 + dx, cy + dy, cx + armLen / 2 + dx, cy + dy);
    doc.line(cx + dx, cy - armLen / 2 + dy, cx + dx, cy + armLen / 2 + dy);
    doc.circle(cx + dx, cy + dy, 1.6, "S");
    doc.setFontSize(7);
    doc.setTextColor(60, 60, 60);
    doc.text(
      `${label}  (${cx.toFixed(1)}, ${cy.toFixed(1)}) mm`,
      cx + dx + 3,
      cy + dy - 3,
    );
  };

  // Reference grid (every 10 mm) — light gray, shifted by hardware offset.
  doc.setDrawColor(220, 220, 220);
  doc.setLineWidth(0.1);
  for (let x = 0; x <= paperW; x += 10) {
    doc.line(x + dx, dy, x + dx, paperH + dy);
  }
  for (let y = 0; y <= paperH; y += 10) {
    doc.line(dx, y + dy, paperW + dx, y + dy);
  }

  // Printable-area border (10 mm inset) — shifted.
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.rect(inset + dx, inset + dy, paperW - 2 * inset, paperH - 2 * inset);

  // Corner + center crosses.
  drawCross(inset, inset, "TL");
  drawCross(paperW - inset, inset, "TR");
  drawCross(inset, paperH - inset, "BL");
  drawCross(paperW - inset, paperH - inset, "BR");
  drawCross(paperW / 2, paperH / 2, "C");

  // Millimetre rulers (top + left edges, in printable area).
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.15);
  const rulerLenX = paperW - 2 * inset;
  const rulerLenY = paperH - 2 * inset;
  const ry = inset + 6 + dy;
  const rx = inset + 6 + dx;
  // Top ruler
  doc.line(inset + dx, ry, inset + rulerLenX + dx, ry);
  for (let mm = 0; mm <= rulerLenX; mm++) {
    const h = mm % 10 === 0 ? 3 : mm % 5 === 0 ? 2 : 1;
    doc.line(inset + mm + dx, ry, inset + mm + dx, ry + h);
    if (mm % 10 === 0) {
      doc.setFontSize(5);
      doc.setTextColor(80, 80, 80);
      doc.text(`${mm}`, inset + mm + dx, ry + 6, { align: "center" });
    }
  }
  // Left ruler
  doc.line(rx, inset + dy, rx, inset + rulerLenY + dy);
  for (let mm = 0; mm <= rulerLenY; mm++) {
    const h = mm % 10 === 0 ? 3 : mm % 5 === 0 ? 2 : 1;
    doc.line(rx, inset + mm + dy, rx + h, inset + mm + dy);
    if (mm % 10 === 0) {
      doc.setFontSize(5);
      doc.setTextColor(80, 80, 80);
      doc.text(`${mm}`, rx - 2, inset + mm + dy + 1.5, { align: "right" });
    }
  }

  // Header block
  doc.setFontSize(12);
  doc.setTextColor(0, 0, 0);
  doc.text("Printer Compensation Test Sheet", paperW / 2 + dx, paperH / 2 - 14 + dy, {
    align: "center",
  });
  doc.setFontSize(9);
  doc.setTextColor(70, 70, 70);
  doc.text(
    `Paper: ${paperW.toFixed(1)} × ${paperH.toFixed(1)} mm    Hardware Offset: X ${dx.toFixed(2)} mm, Y ${dy.toFixed(2)} mm`,
    paperW / 2 + dx,
    paperH / 2 - 8 + dy,
    { align: "center" },
  );
  doc.setFontSize(8);
  doc.setTextColor(90, 90, 90);
  const notes = [
    "1. Print this page at 100% actual size (no fit-to-page / shrink).",
    "2. Measure the printed crosses against the paper edge with a ruler.",
    "3. Adjust Hardware X / Y offset until all crosses land at the marked mm coordinates.",
    "4. The label design and sheet geometry are never modified — only the printer origin is compensated.",
  ];
  notes.forEach((t, i) => {
    doc.text(t, paperW / 2 + dx, paperH / 2 + i * 5 + dy, { align: "center" });
  });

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
