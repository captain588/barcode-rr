export type ObjectType =
  | "barcode"
  | "qr"
  | "text"
  | "dynamic"
  | "rect"
  | "line"
  | "circle"
  | "image"
  | "logo";

export type BarcodeOrientation = 0 | 90 | 180 | 270;

export type BarcodeProps = {
  value: string;
  symbology: string; // CODE128, EAN13, EAN8, UPC, CODE39, ITF, etc.
  humanReadable: boolean;
  textPosition: "bottom" | "top" | "none";
  quietZone: number; // mm
  barWidth: number; // pixels per bar (used by jsbarcode)
  orientation: BarcodeOrientation; // 0=horizontal, 90/180/270
  boundToProduct?: boolean; // when true, use the currently selected product's barcode
};

export type QrProps = {
  value: string;
  ecc: "L" | "M" | "Q" | "H";
};

export type TextProps = {
  text: string;
  fontFamily: string;
  fontSize: number; // pt
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: "left" | "center" | "right";
  color: string;
};

export type DynamicProps = TextProps & {
  field: string; // {{product_code}} etc.
};

export type ShapeProps = {
  strokeColor: string;
  strokeWidth: number;
  fillColor: string;
};

export type ImageProps = {
  src: string;
  fit: "contain" | "cover" | "stretch";
};

export type DesignObject = {
  id: string;
  type: ObjectType;
  x: number; // mm
  y: number; // mm
  w: number; // mm
  h: number; // mm
  rotation: number; // degrees
  layer: number;
  locked: boolean;
  visible: boolean;
  opacity: number; // 0..1
  props: Record<string, unknown>;
  name?: string;
  groupId?: string | null;
};


export function defaultForType(type: ObjectType): {
  w: number;
  h: number;
  props: Record<string, unknown>;
} {
  switch (type) {
    case "barcode":
      return {
        w: 80,
        h: 18,
        props: {
          value: "1234567890128",
          symbology: "CODE128",
          humanReadable: true,
          textPosition: "bottom",
          quietZone: 2,
          barWidth: 2,
          orientation: 0,
        } satisfies BarcodeProps,
      };
    case "qr":
      return {
        w: 25,
        h: 25,
        props: { value: "https://example.com", ecc: "M" } satisfies QrProps,
      };
    case "text":
      return {
        w: 40,
        h: 8,
        props: {
          text: "Text",
          fontFamily: "Inter, sans-serif",
          fontSize: 10,
          bold: false,
          italic: false,
          underline: false,
          align: "left",
          color: "#111827",
        } satisfies TextProps,
      };
    case "dynamic":
      return {
        w: 40,
        h: 8,
        props: {
          text: "#PRODUCT_CODE#",
          field: "product_code",
          fontFamily: "Inter, sans-serif",
          fontSize: 10,
          bold: true,
          italic: false,
          underline: false,
          align: "left",
          color: "#111827",
        } satisfies DynamicProps,
      };

    case "rect":
      return {
        w: 20,
        h: 10,
        props: {
          strokeColor: "#111827",
          strokeWidth: 0.3,
          fillColor: "transparent",
        } satisfies ShapeProps,
      };
    case "line":
      return {
        w: 30,
        h: 0.5,
        props: {
          strokeColor: "#111827",
          strokeWidth: 0.5,
          fillColor: "transparent",
        } satisfies ShapeProps,
      };
    case "circle":
      return {
        w: 15,
        h: 15,
        props: {
          strokeColor: "#111827",
          strokeWidth: 0.3,
          fillColor: "transparent",
        } satisfies ShapeProps,
      };
    case "image":
    case "logo":
      return {
        w: 40,
        h: 40,
        props: { src: "", fit: "contain" } satisfies ImageProps,
      };
  }
}
