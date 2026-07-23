// Professional PDF Preview Dialog.
// Renders the PDF via pdf.js (canvas) instead of an <iframe src="blob:…">.
// The Lovable preview / many production hosts embed the app inside a
// sandboxed parent frame; Chrome then blocks child iframes that navigate to
// blob: PDFs with "This page has been blocked by Chrome". Rendering to
// <canvas> sidesteps that entirely and works identically in Chrome, Edge,
// and Firefox.
//
// The caller MUST pass a pre-built Blob (application/pdf) — jsPDF's
// `output()` is not idempotent, so producing the Blob multiple times
// corrupts the stream. Preview, Download, Print, and Open-in-new-tab all
// reuse the exact same Blob instance.

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ExternalLink, Printer, X, ZoomIn, ZoomOut } from "lucide-react";
import * as pdfjsLib from "pdfjs-dist";
import PdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?worker";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PdfJsViewer } from "./PdfJsViewer";

// Ensure worker is registered (idempotent; PdfJsViewer also sets it).
(pdfjsLib as any).GlobalWorkerOptions.workerPort =
  (pdfjsLib as any).GlobalWorkerOptions.workerPort || new PdfWorker();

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
  mimeType: string;
  generatedAt: string;
  outputCalls: number;
  reused: boolean;
};

export function PdfPreviewDialog({
  open,
  onOpenChange,
  blob,
  info,
  fileName,
  error,
  debug,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  blob: Blob | null;
  info: PdfPreviewInfo | null;
  fileName: string;
  error?: string | null;
  debug?: PdfDebugInfo | null;
}) {
  const [zoom, setZoom] = useState<string>("page-fit");
  const printFrameRef = useRef<HTMLIFrameElement | null>(null);

  const blobUrl = useMemo(() => {
    if (!blob) return "";
    const pdfBlob =
      blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
    return URL.createObjectURL(pdfBlob);
  }, [blob]);

  // Revoke only when the blob changes or the dialog unmounts (on close).
  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  function download() {
    if (!blobUrl) return;
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function openInNewTab() {
    if (!blobUrl) return;
    window.open(blobUrl, "_blank", "noopener,noreferrer");
  }

  // Print via a hidden off-screen iframe pointed at the blob URL. Some
  // sandboxed hosts still block this — in that case the user can Download
  // or Open-in-new-tab and print from the browser's native viewer.
  function printPdf() {
    if (!blobUrl) return;
    try {
      let frame = printFrameRef.current;
      if (!frame) {
        frame = document.createElement("iframe");
        frame.style.position = "fixed";
        frame.style.right = "0";
        frame.style.bottom = "0";
        frame.style.width = "0";
        frame.style.height = "0";
        frame.style.border = "0";
        document.body.appendChild(frame);
        printFrameRef.current = frame;
      }
      frame.onload = () => {
        try {
          frame!.contentWindow?.focus();
          frame!.contentWindow?.print();
        } catch (e) {
          console.error("print failed", e);
          openInNewTab();
        }
      };
      frame.src = blobUrl;
    } catch (e) {
      console.error(e);
      openInNewTab();
    }
  }

  // Clean up print iframe on unmount.
  useEffect(() => {
    return () => {
      if (printFrameRef.current) {
        printFrameRef.current.remove();
        printFrameRef.current = null;
      }
    };
  }, []);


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
            <Button size="sm" variant="ghost" className="h-8 gap-1.5" onClick={openInNewTab} disabled={!blob}>
              <ExternalLink className="h-3.5 w-3.5" /> Open
            </Button>
            <Button size="sm" variant="outline" className="h-8 gap-1.5" onClick={download} disabled={!blob}>
              <Download className="h-3.5 w-3.5" /> Download PDF
            </Button>
            <Button size="sm" className="h-8 gap-1.5" onClick={printPdf} disabled={!blob}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={() => onOpenChange(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Viewer — pdf.js canvas, works inside sandboxed parent frames */}
        <div className="flex-1 min-h-0 bg-slate-200 relative">
          {error ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center">
              <div className="text-sm font-semibold text-red-700">PDF Generation Failed</div>
              <div className="text-xs text-red-600 max-w-lg break-words font-mono">{error}</div>
            </div>
          ) : blob ? (
            <PdfJsViewer blob={blob} zoom={zoom} />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-sm text-muted-foreground">
              Generating vector PDF…
            </div>
          )}

          {import.meta.env.DEV && debug && !error && (
            <div className="absolute bottom-2 right-2 rounded border bg-white/95 shadow-sm px-2.5 py-1.5 text-[10px] font-mono text-slate-700 leading-tight max-w-xs">
              <div className="font-semibold text-slate-900 mb-0.5">DEBUG · Vector PDF</div>
              <div>mime: {debug.mimeType}</div>
              <div>size: {(debug.byteSize / 1024).toFixed(1)} KB ({debug.byteSize} B)</div>
              <div>blob URL: {blobUrl ? "created ✓" : "—"}</div>
              <div>generated: {debug.generatedAt}</div>
              <div>render: {debug.renderMs.toFixed(1)} ms</div>
              <div>objects: {debug.objectCount} · barcodes: {debug.barcodeCount}</div>
              <div>pages: {debug.pageCount}</div>
              <div>
                output() calls: <span className={debug.outputCalls === 1 ? "text-emerald-700" : "text-red-700"}>{debug.outputCalls}</span> (expected 1)
              </div>
              <div>reused: {debug.reused ? "✓ same Blob for preview/download/print" : "✗"}</div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
