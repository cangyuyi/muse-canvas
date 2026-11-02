"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";

export type MenuItem = {
  icon?: LucideIcon;
  label: string;
  hint?: string;
  onClick?: () => void;
  danger?: boolean;
  divider?: boolean;
};

export default function ContextMenu({
  x,
  y,
  items,
  title,
  onClose,
}: {
  x: number;
  y: number;
  items: MenuItem[];
  title?: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({
      x: Math.min(x, window.innerWidth - r.width - 12),
      y: Math.min(y, window.innerHeight - r.height - 12),
    });
  }, [x, y]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      className="ctx-menu"
      style={{ left: pos.x, top: pos.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {title ? <div className="ctx-title">{title}</div> : null}
      {items.map((it, i) =>
        it.divider ? (
          <div key={i} className="ctx-sep" />
        ) : (
          <button
            key={i}
            className={`ctx-item${it.danger ? " is-danger" : ""}`}
            onClick={() => {
              it.onClick?.();
              onClose();
            }}
          >
            {it.icon ? <it.icon size={13} /> : <span style={{ width: 13 }} />}
            <span>{it.label}</span>
            {it.hint ? <span className="kbd">{it.hint}</span> : null}
          </button>
        ),
      )}
    </div>
  );
}