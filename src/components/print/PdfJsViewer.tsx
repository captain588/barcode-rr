// PDF.js-based viewer. Renders each page of the PDF Blob to a <canvas>,
// avoiding iframe/blob-URL sandbox restrictions ("This page has been blocked
// by Chrome") that hit when the app runs inside a sandboxed parent frame.

import { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
// Vite-friendly worker import — bundled locally, no CDN/CORS.
import PdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?worker";

// One-time worker install.
(pdfjsLib as any).GlobalWorkerOptions.workerPort = new PdfWorker();

export function PdfJsViewer({
  blob,
  zoom,
  className,
}: {
  blob: Blob;
  /** "page-fit" | "page-width" | numeric-string percent, e.g. "100" */
  zoom: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  // Load the document once per blob.
  useEffect(() => {
    let cancelled = false;
    let loaded: any = null;
    setError(null);
    setPdf(null);
    (async () => {
      try {
        const buf = await blob.arrayBuffer();
        const task = (pdfjsLib as any).getDocument({ data: buf });
        loaded = await task.promise;
        if (!cancelled) setPdf(loaded);
      } catch (e: any) {
        if (!cancelled) setError(e?.message || "Failed to load PDF");
      }
    })();
    return () => {
      cancelled = true;
      if (loaded && loaded.destroy) loaded.destroy();
    };
  }, [blob]);

  // Render pages whenever pdf or zoom changes.
  useEffect(() => {
    if (!pdf || !containerRef.current) return;
    let cancelled = false;

    const container = containerRef.current;
    container.innerHTML = "";

    (async () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        if (cancelled) return;
        const page = await pdf.getPage(pageNum);
        const viewport1 = page.getViewport({ scale: 1 });

        let scale = 1;
        const containerWidth = container.clientWidth - 32; // padding
        const containerHeight = container.clientHeight - 32;
        if (zoom === "page-fit") {
          scale = Math.min(
            containerWidth / viewport1.width,
            containerHeight / viewport1.height,
          );
        } else if (zoom === "page-width") {
          scale = containerWidth / viewport1.width;
        } else {
          const pct = Number(zoom);
          scale = Number.isFinite(pct) && pct > 0 ? pct / 100 : 1;
        }
        scale = Math.max(0.1, scale);

        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        canvas.className = "bg-white shadow border border-slate-300 mb-4 mx-auto block";
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        ctx.scale(dpr, dpr);
        container.appendChild(canvas);

        try {
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        } catch (e) {
          // ignore cancellation
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdf, zoom]);

  if (error) {
    return (
      <div className={`w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center ${className ?? ""}`}>
        <div className="text-sm font-semibold text-red-700">Preview failed</div>
        <div className="text-xs text-red-600 max-w-lg break-words font-mono">{error}</div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`w-full h-full overflow-auto p-4 ${className ?? ""}`}
    />
  );
}
