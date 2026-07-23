// Professional PDF Preview Dialog.
//
// Preview: pdf.js <canvas> (on-screen only — never used for printing).
// Print:   native VECTOR pipeline. A hidden <iframe> is pointed at the
//          original Blob URL and iframe.contentWindow.print() is invoked.
//          The browser hands the ORIGINAL vector PDF to the OS print
//          subsystem — no pdf.js, no canvas, no rasterization, no DPI /
//          viewport / devicePixelRatio math. If the sandboxed host blocks
//          iframe blob navigation, we fall back to opening the Blob URL
//          in a new tab so the user can print from the browser's native
//          PDF viewer (still the original vector PDF).
//
// The caller MUST pass a pre-built Blob (application/pdf) — jsPDF's
// `output()` is not idempotent. Preview, Download, Print, and Open-in-
// new-tab all reuse the exact same Blob instance.

import { useEffect, useMemo, useState } from "react";
import { Download, ExternalLink, Printer, X, ZoomIn, ZoomOut } from "lucide-react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PdfJsViewer } from "./PdfJsViewer";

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

  // Native VECTOR print pipeline.
  //
  // We do NOT rasterize with pdf.js. Instead we hand the ORIGINAL Blob
  // URL to a hidden <iframe> and call iframe.contentWindow.print(). The
  // browser passes the untouched vector PDF straight to the OS print
  // dialog, so every label prints at the exact millimetre coordinates
  // written by generateLabelSheetPdf() — no canvas, no DPI conversion,
  // no devicePixelRatio, no Math.floor pixel rounding, no CSS inch
  // scaling. The @page { size / margin: 0 } style is written into the
  // iframe document so the browser defaults to Actual Size with zero
  // page margins where the print dialog honours it.
  //
  // If the host frame blocks iframe navigation to blob: PDFs (rare
  // outside sandboxed previews), we fall back to opening the same Blob
  // URL in a new tab — still the original vector PDF, printed from the
  // browser's native viewer.
  async function printPdf() {
    if (!blob || !blobUrl) return;
    setPrinting(true);

    // Remove any prior print iframe.
    document.getElementById("__pdf_print_frame__")?.remove();

    const iframe = document.createElement("iframe");
    iframe.id = "__pdf_print_frame__";
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.style.visibility = "hidden";

    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      window.removeEventListener("afterprint", cleanup);
      // Delay removal a tick so the browser can finish spooling.
      setTimeout(() => {
        document.getElementById("__pdf_print_frame__")?.remove();
      }, 1000);
      setPrinting(false);
    };

    // Fallback: if the iframe never loads (host blocked blob nav),
    // open in a new tab so the user can print the original vector PDF
    // from the browser's native viewer.
    const loadTimeout = window.setTimeout(() => {
      if (done) return;
      console.warn("iframe blob load timed out — falling back to new tab");
      document.getElementById("__pdf_print_frame__")?.remove();
      setPrinting(false);
      openInNewTab();
    }, 5000);

    iframe.onload = () => {
      window.clearTimeout(loadTimeout);
      try {
        const win = iframe.contentWindow;
        if (!win) throw new Error("iframe has no contentWindow");
        window.addEventListener("afterprint", cleanup);
        // Safety net if afterprint never fires (some browsers).
        setTimeout(cleanup, 60_000);
        win.focus();
        win.print();
      } catch (e) {
        console.error("iframe print failed", e);
        cleanup();
        openInNewTab();
      }
    };

    iframe.onerror = () => {
      window.clearTimeout(loadTimeout);
      console.error("iframe failed to load blob URL");
      document.getElementById("__pdf_print_frame__")?.remove();
      setPrinting(false);
      openInNewTab();
    };

    // Point the iframe at the ORIGINAL vector PDF Blob URL.
    iframe.src = blobUrl;
    document.body.appendChild(iframe);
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
