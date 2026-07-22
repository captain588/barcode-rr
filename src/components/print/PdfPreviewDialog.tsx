// Professional PDF Preview Dialog.
// Displays a vector PDF via a blob URL inside an iframe. The iframe uses the
// browser's native PDF viewer (which provides pixel-perfect vector rendering
// and its own zoom/scroll). We add our own toolbar for Download, Print, and
// quick zoom presets (via #zoom= URL fragment supported by Chromium/Edge PDF
// viewers).

import { useEffect, useMemo, useRef, useState } from "react";
import type { jsPDF } from "jspdf";
import { Download, Printer, X, ZoomIn, ZoomOut } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export type PdfPreviewInfo = {
  paperSize: string;
  paperWidthMm: number;
  paperHeightMm: number;
  rows: number;
  columns: number;
  totalLabels: number;
  templateName: string;
  productName: string;
};

export type PdfDebugInfo = {
  renderMs: number;
  objectCount: number;
  barcodeCount: number;
  pageCount: number;
  byteSize: number;
};

export function PdfPreviewDialog({
  open,
  onOpenChange,
  doc,
  info,
  fileName,
  error,
  debug,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  doc: jsPDF | null;
  info: PdfPreviewInfo | null;
  fileName: string;
  error?: string | null;
  debug?: PdfDebugInfo | null;
}) {
  const [zoom, setZoom] = useState<string>("page-fit");
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const blobUrl = useMemo(() => {
    if (!doc) return "";
    const blob = doc.output("blob");
    return URL.createObjectURL(blob);
  }, [doc]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  const src = blobUrl ? `${blobUrl}#zoom=${zoom}&toolbar=0&navpanes=0` : "";

  function download() {
    if (!doc) return;
    doc.save(fileName);
  }

  function printPdf() {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.focus();
      win.print();
    } catch (e) {
      console.error(e);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[1100px] w-[95vw] h-[90vh] p-0 flex flex-col gap-0">
        <DialogHeader className="px-4 py-3 border-b shrink-0">
          <DialogTitle className="flex items-center gap-2 text-sm">
            Print Preview
            {info && (
              <span className="text-xs text-muted-foreground font-normal">
                · {info.templateName} · {info.productName}
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        {/* Toolbar */}
        <div className="h-11 shrink-0 border-b bg-slate-50 flex items-center gap-1 px-3 text-xs">
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" className="h-8 gap-1.5" onClick={() => setZoom("page-fit")}>
              Fit Page
            </Button>
            <Button size="sm" variant="ghost" className="h-8 gap-1.5" onClick={() => setZoom("page-width")}>
              Fit Width
            </Button>
            <Button size="sm" variant="ghost" className="h-8 gap-1.5" onClick={() => setZoom("100")}>
              <ZoomOut className="h-3.5 w-3.5" /> 100%
            </Button>
            <Button size="sm" variant="ghost" className="h-8 gap-1.5" onClick={() => setZoom("200")}>
              200%
            </Button>
            <Button size="sm" variant="ghost" className="h-8 gap-1.5" onClick={() => setZoom("400")}>
              <ZoomIn className="h-3.5 w-3.5" /> 400%
            </Button>
          </div>

          {info && (
            <div className="ml-3 flex items-center gap-2">
              <Badge variant="outline" className="text-[10px] font-normal">
                {info.paperSize} · {info.paperWidthMm}×{info.paperHeightMm} mm
              </Badge>
              <Badge variant="outline" className="text-[10px] font-normal">
                {info.rows}×{info.columns} · {info.totalLabels} labels
              </Badge>
              <Badge variant="outline" className="text-[10px] font-normal text-emerald-700 border-emerald-200 bg-emerald-50">
                Vector PDF · 100% actual size
              </Badge>
            </div>
          )}

          <div className="ml-auto flex items-center gap-1">
            <Button size="sm" variant="outline" className="h-8 gap-1.5" onClick={download} disabled={!doc}>
              <Download className="h-3.5 w-3.5" /> Download PDF
            </Button>
            <Button size="sm" className="h-8 gap-1.5" onClick={printPdf} disabled={!doc}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={() => onOpenChange(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Viewer */}
        <div className="flex-1 min-h-0 bg-slate-200">
          {src ? (
            <iframe
              ref={iframeRef}
              key={src}
              src={src}
              title="PDF preview"
              className="w-full h-full border-0 bg-white"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-sm text-muted-foreground">
              Generating PDF…
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
