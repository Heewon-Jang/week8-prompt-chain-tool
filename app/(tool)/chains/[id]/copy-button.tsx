"use client";

import { useState } from "react";

// Copies a step's prompt or output so a tester can paste it into a fix or a bug report.
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
      className="rounded px-1.5 py-0.5 text-xs font-medium text-blue-600 transition hover:bg-blue-50 active:scale-95 dark:text-blue-400 dark:hover:bg-blue-950"
    >
      {copied ? "✓ Copied" : "Copy"}
    </button>
  );
}
