import { useEffect, useRef } from "react";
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
} from "./types";
import { renderSampleText } from "./sampleData";
import { useProductBinding } from "./productBinding";

export function ObjectRenderer({ obj }: { obj: DesignObject }) {
  switch (obj.type) {
    case "barcode":
      return <BarcodeRender props={obj.props as unknown as BarcodeProps} w={obj.w} h={obj.h} />;
    case "qr":
      return <QrRender props={obj.props as unknown as QrProps} />;
    case "text":
      return <TextRender props={obj.props as unknown as TextProps} />;
    case "dynamic":
      return <TextRender props={obj.props as unknown as DynamicProps} dynamic />;
    case "rect":
      return <RectRender props={obj.props as unknown as ShapeProps} />;
    case "line":
      return <LineRender props={obj.props as unknown as ShapeProps} />;
    case "circle":
      return <CircleRender props={obj.props as unknown as ShapeProps} />;
    case "image":
    case "logo":
      return <ImageRender props={obj.props as unknown as ImageProps} />;
  }
}

function BarcodeRender({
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
        '<text x="4" y="14" font-size="10" fill="#dc2626">Invalid barcode</text>';
    }
  }, [value, props.symbology, props.humanReadable, props.textPosition, props.barWidth, w, h]);

  const innerStyle: React.CSSProperties = vertical
    ? {
        width: "100%",
        height: "100%",
        transform: `rotate(${orientation}deg)`,
        transformOrigin: "center center",
      }
    : {
        width: "100%",
        height: "100%",
        transform: orientation === 180 ? "rotate(180deg)" : undefined,
        transformOrigin: "center center",
      };

  return (
    <div style={{ width: "100%", height: "100%", position: "relative", overflow: "hidden" }}>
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

function QrRender({ props }: { props: QrProps }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    QRCode.toString(
      props.value || " ",
      { type: "svg", errorCorrectionLevel: props.ecc || "M", margin: 0 },
      (_e, svg) => {
        if (ref.current) ref.current.innerHTML = svg || "";
        const s = ref.current?.querySelector("svg");
        if (s) {
          s.setAttribute("width", "100%");
          s.setAttribute("height", "100%");
          s.style.display = "block";
        }
      },
    );
  }, [props.value, props.ecc]);
  return <div ref={ref} style={{ width: "100%", height: "100%" }} />;
}

function TextRender({
  props,
  dynamic,
}: {
  props: TextProps | DynamicProps;
  dynamic?: boolean;
}) {
  const product = useProductBinding((s) => s.product);
  const raw = props.text || "";
  const shown = dynamic ? renderSampleText(raw, product) : raw;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        fontFamily: props.fontFamily,
        fontSize: `${props.fontSize}pt`,
        fontWeight: props.bold ? 700 : 400,
        fontStyle: props.italic ? "italic" : "normal",
        textDecoration: props.underline ? "underline" : "none",
        textAlign: props.align,
        color: props.color,
        display: "flex",
        alignItems: "center",
        justifyContent:
          props.align === "center" ? "center" : props.align === "right" ? "flex-end" : "flex-start",
        overflow: "hidden",
        whiteSpace: "nowrap",
        lineHeight: 1,
        outline: dynamic ? "1px dashed rgba(59,130,246,0.35)" : undefined,
        outlineOffset: -1,
      }}
    >
      {shown}
    </div>
  );
}

function RectRender({ props }: { props: ShapeProps }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        border: `${Math.max(0.5, props.strokeWidth * 3.78)}px solid ${props.strokeColor}`,
        backgroundColor:
          props.fillColor && props.fillColor !== "transparent" ? props.fillColor : "transparent",
        boxSizing: "border-box",
      }}
    />
  );
}

function LineRender({ props }: { props: ShapeProps }) {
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

function CircleRender({ props }: { props: ShapeProps }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        borderRadius: "50%",
        border: `${Math.max(0.5, props.strokeWidth * 3.78)}px solid ${props.strokeColor}`,
        backgroundColor:
          props.fillColor && props.fillColor !== "transparent" ? props.fillColor : "transparent",
        boxSizing: "border-box",
      }}
    />
  );
}

function ImageRender({ props }: { props: ImageProps }) {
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
