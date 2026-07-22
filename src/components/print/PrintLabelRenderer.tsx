// Independent Print Renderer.
// Do NOT import from the Designer canvas. This module re-renders labels
// entirely from the saved object properties, sized in physical millimeters,
// so a label composed here is pixel-identical to the Designer at the same
// physical scale (pxPerMm).

import { useEffect, useMemo, useRef } from "react";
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
import { useProductBinding } from "@/components/designer/productBinding";

// 1pt = 1/72 inch, 1 inch = 25.4 mm  →  1pt = 25.4/72 mm ≈ 0.3528 mm.
const MM_PER_PT = 25.4 / 72;

export type PrintLabelRendererProps = {
  /** Label width in mm (already orientation-corrected). */
  widthMm: number;
  /** Label height in mm (already orientation-corrected). */
  heightMm: number;
  /** Physical scale: pixels per millimeter. */
  pxPerMm: number;
  /** Full object list as saved in the database. */
  objects: DesignObject[];
};

export function PrintLabelRenderer({
  widthMm,
  heightMm,
  pxPerMm,
  objects,
}: PrintLabelRendererProps) {
  const widthPx = widthMm * pxPerMm;
  const heightPx = heightMm * pxPerMm;

  const visible = useMemo(
    () =>
      [...objects]
        .filter((o) => o.visible)
        .sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0)),
    [objects],
  );

  return (
    <div
      className="relative bg-white overflow-hidden"
      style={{ width: widthPx, height: heightPx }}
    >
      {visible.map((o) => (
        <div
          key={o.id}
          style={{
            position: "absolute",
            left: o.x * pxPerMm,
            top: o.y * pxPerMm,
            width: o.w * pxPerMm,
            height: o.h * pxPerMm,
            opacity: o.opacity,
            transform: o.rotation ? `rotate(${o.rotation}deg)` : undefined,
            transformOrigin: "center center",
          }}
        >
          <PrintObject obj={o} pxPerMm={pxPerMm} />
        </div>
      ))}
    </div>
  );
}

function PrintObject({ obj, pxPerMm }: { obj: DesignObject; pxPerMm: number }) {
  switch (obj.type) {
    case "barcode":
      return (
        <PrintBarcode
          props={obj.props as unknown as BarcodeProps}
          w={obj.w}
          h={obj.h}
        />
      );
    case "qr":
      return <PrintQr props={obj.props as unknown as QrProps} />;
    case "text":
      return (
        <PrintText
          props={obj.props as unknown as TextProps}
          pxPerMm={pxPerMm}
        />
      );
    case "dynamic":
      return (
        <PrintText
          props={obj.props as unknown as DynamicProps}
          pxPerMm={pxPerMm}
          dynamic
        />
      );
    case "rect":
      return <PrintRect props={obj.props as unknown as ShapeProps} />;
    case "line":
      return <PrintLine props={obj.props as unknown as ShapeProps} />;
    case "circle":
      return <PrintCircle props={obj.props as unknown as ShapeProps} />;
    case "image":
    case "logo":
      return <PrintImage props={obj.props as unknown as ImageProps} />;
    default:
      return null;
  }
}

function PrintBarcode({
  props,
  w,
  h,
}: {
  props: BarcodeProps;
  w: number;
  h: number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const orientation = (props.orientation ?? 0) as 0 | 90 | 180 | 270;
  const vertical = orientation === 90 || orientation === 270;
  const product = useProductBinding((s) => s.product);
  const value =
    props.boundToProduct && product?.barcode
      ? product.barcode
      : props.value || " ";

  useEffect(() => {
    if (!ref.current) return;
    try {
      JsBarcode(ref.current, value, {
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
      const svg = ref.current;
      svg.innerHTML =
        '<text x="4" y="14" font-size="10" fill="#dc2626">Invalid</text>';
    }
  }, [
    value,
    props.symbology,
    props.humanReadable,
    props.textPosition,
    props.barWidth,
    w,
    h,
  ]);

  const innerStyle: React.CSSProperties = {
    width: "100%",
    height: "100%",
    transform: vertical
      ? `rotate(${orientation}deg)`
      : orientation === 180
        ? "rotate(180deg)"
        : undefined,
    transformOrigin: "center center",
  };

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div style={innerStyle}>
        <svg
          ref={ref}
          style={{ width: "100%", height: "100%", display: "block" }}
          preserveAspectRatio="none"
        />
      </div>
    </div>
  );
}

function PrintQr({ props }: { props: QrProps }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    QRCode.toString(
      props.value || " ",
      { type: "svg", errorCorrectionLevel: props.ecc || "M", margin: 0 },
      (_e, svg) => {
        if (!ref.current) return;
        ref.current.innerHTML = svg || "";
        const s = ref.current.querySelector("svg");
        if (s) {
          s.setAttribute("width", "100%");
          s.setAttribute("height", "100%");
          (s as SVGElement).style.display = "block";
        }
      },
    );
  }, [props.value, props.ecc]);
  return <div ref={ref} style={{ width: "100%", height: "100%" }} />;
}

function PrintText({
  props,
  pxPerMm,
  dynamic,
}: {
  props: TextProps | DynamicProps;
  pxPerMm: number;
  dynamic?: boolean;
}) {
  const product = useProductBinding((s) => s.product);
  const raw = props.text || "";
  const shown = dynamic ? renderSampleText(raw, product) : raw;

  // Convert pt → physical px (via mm) so text scales with the label.
  const fontSizePx = props.fontSize * MM_PER_PT * pxPerMm;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        fontFamily: props.fontFamily,
        fontSize: `${fontSizePx}px`,
        fontWeight: props.bold ? 700 : 400,
        fontStyle: props.italic ? "italic" : "normal",
        textDecoration: props.underline ? "underline" : "none",
        textAlign: props.align,
        color: props.color,
        display: "flex",
        alignItems: "center",
        justifyContent:
          props.align === "center"
            ? "center"
            : props.align === "right"
              ? "flex-end"
              : "flex-start",
        overflow: "hidden",
        whiteSpace: "nowrap",
        lineHeight: 1,
      }}
    >
      {shown}
    </div>
  );
}

function PrintRect({ props }: { props: ShapeProps }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        border: `${Math.max(0.5, props.strokeWidth * 3.78)}px solid ${props.strokeColor}`,
        backgroundColor:
          props.fillColor && props.fillColor !== "transparent"
            ? props.fillColor
            : "transparent",
        boxSizing: "border-box",
      }}
    />
  );
}

function PrintLine({ props }: { props: ShapeProps }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: props.strokeColor,
      }}
    />
  );
}

function PrintCircle({ props }: { props: ShapeProps }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        borderRadius: "50%",
        border: `${Math.max(0.5, props.strokeWidth * 3.78)}px solid ${props.strokeColor}`,
        backgroundColor:
          props.fillColor && props.fillColor !== "transparent"
            ? props.fillColor
            : "transparent",
        boxSizing: "border-box",
      }}
    />
  );
}

function PrintImage({ props }: { props: ImageProps }) {
  if (!props.src) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-100 text-[9px] text-slate-500 border border-dashed border-slate-300">
        No image
      </div>
    );
  }
  return (
    <img
      src={props.src}
      alt=""
      draggable={false}
      style={{
        width: "100%",
        height: "100%",
        objectFit: props.fit === "stretch" ? "fill" : props.fit,
      }}
    />
  );
}
