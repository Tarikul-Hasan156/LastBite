"use client";
import { useEffect, useState } from "react";
import { PrivatePDF } from "./private-pdf";
import type { Application } from "@/lib/market";
type Document = Application["documents"][number];
export function KYCPreview({ document: doc }: { document: Document }) {
  const [resource, setResource] = useState<{
    id: string;
    url: string;
    type: string;
    blob: Blob;
  } | null>(null);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const path =
    /^\/api\/v1\/admin\/sellers\/[1-9]\d*\/documents\/[1-9]\d*$/.test(
      doc.download_url,
    )
      ? doc.download_url
      : "";
  useEffect(() => {
    const abort = new AbortController();
    let objectURL = "";

    void (async () => {
      try {
        if (!path) throw Error("This document is unavailable.");
        const response = await fetch(path + "?preview=1", {
          credentials: "same-origin",
          cache: "no-store",
          signal: abort.signal,
        });
        if (!response.ok)
          throw Error(
            "Unable to load this private document. Please sign in again or retry.",
          );
        const type = response.headers.get("content-type")?.split(";")[0] || "";
        if (!["application/pdf", "image/jpeg", "image/png"].includes(type))
          throw Error(
            "Unsupported document format. Only PDF, JPEG and PNG are supported.",
          );
        const blob = await response.blob();
        if (blob.size > 5 * 1024 * 1024 || !blob.size)
          throw Error("This document is invalid or unavailable.");
        if (abort.signal.aborted) return;
        objectURL = URL.createObjectURL(blob);
        setResource({ id: doc.id, url: objectURL, type, blob });
      } catch (e) {
        if (!abort.signal.aborted)
          setError(
            e instanceof Error ? e.message : "Unable to load this document.",
          );
      }
    })();
    return () => {
      abort.abort();
      if (objectURL) URL.revokeObjectURL(objectURL);
    };
  }, [doc.id, path]);
  const current = resource?.id === doc.id ? resource : null;
  return (
    <div className={"kyc-preview" + (expanded ? " expanded" : "")}>
      <div className="button-row">
        <button
          className="button outline small"
          disabled={!current}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Exit full size" : "View full size"}
        </button>
        {current && (
          <a
            className="button outline small"
            href={current.url}
            download={
              "verification-document-" +
              doc.id +
              "." +
              (
                {
                  "application/pdf": "pdf",
                  "image/jpeg": "jpg",
                  "image/png": "png",
                } as Record<string, string>
              )[current.type]
            }
          >
            Download
          </a>
        )}
      </div>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : !current ? (
        <p role="status">Loading private document…</p>
      ) : current.type === "application/pdf" ? (
        <PrivatePDF blob={current.blob} />
      ) : (
        // Private object URL must never enter the public image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={current.url}
          alt="Private Seller verification document"
          onError={() =>
            setError(
              "This image could not be displayed. Please retry or contact the operator.",
            )
          }
        />
      )}
    </div>
  );
}
