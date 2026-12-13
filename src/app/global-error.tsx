"use client";

/**
 * Global Error Boundary
 *
 * Last-resort error boundary: catches errors thrown by the root layout
 * itself, where the (dashboard)/error.tsx boundary cannot help. Must render
 * its own <html>/<body> because the root layout has crashed.
 */

import { useEffect, useState } from "react";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Root layout is down — console is the only safe channel here
    console.error("[GlobalError]", error.message, error.digest ?? "");
  }, [error]);

  const handleCopy = () => {
    const report = [
      `Error: ${error.name}: ${error.message}`,
      ...(error.digest ? [`Digest: ${error.digest}`] : []),
      `Time: ${new Date().toISOString()}`,
    ].join("\n");
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(report).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }
  };

  return (
    <html lang="en">
      <body
        style={{
          display: "flex",
          minHeight: "100vh",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div style={{ textAlign: "center", maxWidth: 420, padding: 24 }}>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>
            Something went wrong
          </h1>
          <p style={{ color: "#666", fontSize: 14, marginBottom: 12 }}>
            An unexpected error occurred. Try again, and share the details below
            with the Technology team if the problem persists.
          </p>
          <div
            style={{
              background: "#f4f4f5",
              borderRadius: 6,
              padding: 12,
              marginBottom: 16,
              textAlign: "left",
              fontFamily: "monospace",
              fontSize: 12,
              wordBreak: "break-all",
              color: "#b91c1c",
            }}
          >
            <div>
              {error.name ? `${error.name}: ` : ""}
              {error.message || "Unknown error"}
            </div>
            {error.digest ? (
              <div style={{ color: "#52525b", marginTop: 6 }}>
                Ref: {error.digest}
              </div>
            ) : null}
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
            <button
              onClick={reset}
              style={{
                padding: "8px 16px",
                borderRadius: 6,
                border: "1px solid #ccc",
                background: "#fff",
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            <button
              onClick={handleCopy}
              style={{
                padding: "8px 16px",
                borderRadius: 6,
                border: "1px solid #ccc",
                background: "#f9fafb",
                cursor: "pointer",
              }}
            >
              {copied ? "Copied" : "Copy details"}
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
