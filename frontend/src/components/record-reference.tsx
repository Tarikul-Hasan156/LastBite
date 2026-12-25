"use client";
import { useEffect, useState } from "react";
import { Copy, Check } from "lucide-react";

export function RecordReference({
  value,
  label = "Reference",
  compact = false,
}: {
  value?: string;
  label?: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false),
    [fallback, setFallback] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  if (!value) return null;
  return (
    <span className="record-reference">
      <span>
        <span className={compact ? "sr-only" : undefined}>{label}: </span>
        <code>{value}</code>
      </span>
      <button
        type="button"
        aria-label={`Copy ${label}: ${value}`}
        onClick={async () => {
          try {
            if (!navigator.clipboard?.writeText)
              throw Error("Clipboard unavailable");
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setFallback(false);
          } catch {
            setFallback(true);
            setCopied(false);
          }
        }}
      >
        {copied ? <Check size={13} /> : <Copy size={13} />}
        <span className={compact ? "sr-only" : undefined}>
          {copied ? "Copied" : "Copy"}
        </span>
      </button>
      <span className="sr-only" role="status">
        {copied ? `${label} copied.` : ""}
      </span>
      {fallback && (
        <span className="reference-fallback" role="status">
          Clipboard unavailable. Select and copy:
          <input
            readOnly
            aria-label={`Select ${label}`}
            value={value}
            onFocus={(e) => e.currentTarget.select()}
          />
        </span>
      )}
    </span>
  );
}
