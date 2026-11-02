"use client";

import { CheckCircle2, Info, XCircle } from "lucide-react";
import { useCanvasStore } from "@/lib/store";

export default function Toasts() {
  const toasts = useCanvasStore((s) => s.toasts);
  const dismiss = useCanvasStore((s) => s.dismissToast);

  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast--${t.kind}`} onClick={() => dismiss(t.id)}>
          {t.kind === "error" ? (
            <XCircle size={14} style={{ color: "var(--err)", flex: "none", marginTop: 1 }} />
          ) : t.kind === "success" ? (
            <CheckCircle2 size={14} style={{ color: "var(--ok)", flex: "none", marginTop: 1 }} />
          ) : (
            <Info size={14} style={{ color: "var(--acc)", flex: "none", marginTop: 1 }} />
          )}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}