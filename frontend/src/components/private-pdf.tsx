"use client";
import { useEffect, useRef, useState } from "react";

// Canvas-only rendering: no embedded HTML, forms, links, JavaScript or PDF plugins.
export function PrivatePDF({ blob }: { blob: Blob }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ page: 0, total: 0, error: "" });
  useEffect(() => {
    let disposed = false;
    let task: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;
    let render: import("pdfjs-dist").RenderTask | undefined;
    void (async () => {
      try {
        const pdf = await import("pdfjs-dist");
        pdf.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();
        const data = await blob.arrayBuffer();
        if (disposed) return;
        task = pdf.getDocument({
          data,
          enableXfa: false,
          disableFontFace: true,
          useSystemFonts: true,
          maxImageSize: 16000000,
          stopAtErrors: true,
        });
        const document = await task.promise;
        if (disposed) return;
        const current = await document.getPage(page);
        if (disposed || !canvas.current) return;
        const natural = current.getViewport({ scale: 1 });
        const scale = Math.min(
          1.8,
          1400 / natural.width,
          2200 / natural.height,
        );
        const viewport = current.getViewport({ scale });
        canvas.current.width = Math.ceil(viewport.width);
        canvas.current.height = Math.ceil(viewport.height);
        render = current.render({
          canvas: canvas.current,
          viewport,
          annotationMode: pdf.AnnotationMode.DISABLE,
        });
        await render.promise;
        if (!disposed) setResult({ page, total: document.numPages, error: "" });
      } catch {
        if (!disposed)
          setResult({
            page,
            total: 0,
            error:
              "This PDF could not be displayed. It may be invalid, encrypted or unsupported. Use Download for offline review.",
          });
      }
    })();
    return () => {
      disposed = true;
      render?.cancel();
      void task?.destroy();
    };
  }, [blob, page]);
  return (
    <div className="kyc-pdf">
      {result.page !== page && <p role="status">Rendering private PDF…</p>}
      {result.error ? (
        <p role="alert" className="form-error">
          {result.error}
        </p>
      ) : (
        <canvas
          ref={canvas}
          role="img"
          aria-label={`Private PDF document preview, page ${page}`}
          style={{ display: result.page === page ? "block" : "none" }}
        />
      )}
      {result.total > 0 && (
        <div className="button-row">
          <button
            className="button outline small"
            disabled={page <= 1 || result.page !== page}
            onClick={() => setPage(page - 1)}
          >
            Previous PDF page
          </button>
          <span role="status">
            Page {page} of {result.total}
          </span>
          <button
            className="button outline small"
            disabled={page >= result.total || result.page !== page}
            onClick={() => setPage(page + 1)}
          >
            Next PDF page
          </button>
        </div>
      )}
    </div>
  );
}
