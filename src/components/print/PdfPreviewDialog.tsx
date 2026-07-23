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
  const [printing, setPrinting] = useState(false);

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

  // Print via pdf.js: render every page to a hidden <canvas> container in
  // the current document and call window.print(). A print-only stylesheet
  // hides the app and shows only those canvases at physical page size.
  // This avoids iframe/blob-URL navigation, which many Chromium hosts and
  // ad-blockers block with ERR_BLOCKED_BY_CLIENT / "blocked by Chrome".
  async function printPdf() {
    if (!blob) return;
    setPrinting(true);
    // Remove any prior print root.
    document.getElementById("__pdf_print_root__")?.remove();
    document.getElementById("__pdf_print_style__")?.remove();

    const root = document.createElement("div");
    root.id = "__pdf_print_root__";
    document.body.appendChild(root);

    const style = document.createElement("style");
    style.id = "__pdf_print_style__";
    style.textContent = `
      #__pdf_print_root__ { position: fixed; left: -10000px; top: 0; }
      @media print {
        body > *:not(#__pdf_print_root__) { display: none !important; }
        html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
        #__pdf_print_root__ { position: static !important; left: 0 !important; }
        #__pdf_print_root__ .pdf-print-page {
          display: block;
          page-break-after: always;
          break-after: page;
          margin: 0;
          padding: 0;
        }
        #__pdf_print_root__ .pdf-print-page:last-child {
          page-break-after: auto;
          break-after: auto;
        }
        @page { margin: 0; }
      }
    `;
    document.head.appendChild(style);

    let pdf: any = null;
    try {
      const buf = await blob.arrayBuffer();
      pdf = await (pdfjsLib as any).getDocument({ data: buf }).promise;

      // Render at 300 DPI equivalent. PDF.js uses 72 DPI at scale=1.
      const scale = 300 / 72;

      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n);
        const viewport = page.getViewport({ scale });
        const viewport1 = page.getViewport({ scale: 1 });
        // Physical page size in inches (1pt = 1/72in).
        const widthIn = viewport1.width / 72;
        const heightIn = viewport1.height / 72;

        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.className = "pdf-print-page";
        canvas.style.width = `${widthIn}in`;
        canvas.style.height = `${heightIn}in`;
        canvas.style.display = "block";
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        root.appendChild(canvas);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      }

      // Give layout a tick, then print.
      await new Promise((r) => setTimeout(r, 50));

      const cleanup = () => {
        window.removeEventListener("afterprint", cleanup);
        document.getElementById("__pdf_print_root__")?.remove();
        document.getElementById("__pdf_print_style__")?.remove();
        try { pdf?.destroy?.(); } catch {}
        setPrinting(false);
      };
      window.addEventListener("afterprint", cleanup);
      // Safety fallback in case afterprint doesn't fire.
      setTimeout(() => {
        if (document.getElementById("__pdf_print_root__")) cleanup();
      }, 60_000);

      window.focus();
      window.print();
    } catch (e) {
      console.error("print failed", e);
      document.getElementById("__pdf_print_root__")?.remove();
      document.getElementById("__pdf_print_style__")?.remove();
      try { pdf?.destroy?.(); } catch {}
      setPrinting(false);
      // Last-resort fallback: open in a new tab so the user can print from
      // the browser's native viewer.
      openInNewTab();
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
            <Button size="sm" variant="ghost" className="h-8 gap-1.5" onClick={openInNewTab} disabled={!blob}>
              <ExternalLink className="h-3.5 w-3.5" /> Open
            </Button>
            <Button size="sm" variant="outline" className="h-8 gap-1.5" onClick={download} disabled={!blob}>
              <Download className="h-3.5 w-3.5" /> Download PDF
            </Button>
            <Button size="sm" className="h-8 gap-1.5" onClick={printPdf} disabled={!blob || printing}>
              <Printer className="h-3.5 w-3.5" /> {printing ? "Preparing…" : "Print"}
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
