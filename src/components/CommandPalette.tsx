"use client";

import { useReactFlow } from "@xyflow/react";
import {
  Clapperboard,
  FolderOpen,
  Moon,
  Sun,
  Download,
  ImagePlus,
  Maximize2,
  Play,
  Plug,
  Redo2,
  Settings,
  Trash2,
  Type,
  Undo2,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { runAllReady } from "@/lib/generate";
import { useCanvasStore } from "@/lib/store";
import { useThemeStore } from "@/lib/theme";

type Cmd = {
  id: string;
  label: string;
  hint?: string;
  icon: any;
  run: () => void;
};

export default function CommandPalette({
  onExport,
  onImport,
}: {
  onExport: () => void;
  onImport: () => void;
}) {
  const open = useCanvasStore((s) => s.commandOpen);
  const setUI = useCanvasStore((s) => s.setUI);
  const { fitView } = useReactFlow();
  const themeResolved = useThemeStore((s) => s.resolved);
  const toggleTheme = useThemeStore((s) => s.toggle);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQ("");
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const cmds = useMemo<Cmd[]>(() => {
    const s = useCanvasStore.getState();
    const add = (kind: "text" | "image" | "video") =>
      (window as any).__muse?.addAtCenter?.(kind);
    return [
      { id: "t", label: "添加文本节点", hint: "T", icon: Type, run: () => add("text") },
      { id: "i", label: "添加参考图节点", hint: "I", icon: ImagePlus, run: () => add("image") },
      { id: "g", label: "添加视频节点", hint: "G", icon: Clapperboard, run: () => add("video") },
      { id: "run", label: "运行全部视频节点", hint: "⌘↵", icon: Play, run: runAllReady },
      {
        id: "fit",
        label: "适应画布",
        hint: "⇧1",
        icon: Maximize2,
        run: () => fitView({ padding: 0.22, duration: 320, maxZoom: 1 }),
      },
      { id: "undo", label: "撤销", hint: "⌘Z", icon: Undo2, run: s.undo },
      { id: "redo", label: "重做", hint: "⇧⌘Z", icon: Redo2, run: s.redo },
      {
        id: "theme",
        label: themeResolved === "dark" ? "切换到浅色外观" : "切换到深色外观",
        icon: themeResolved === "dark" ? Sun : Moon,
        run: toggleTheme,
      },
      {
        id: "assets",
        label: "打开素材库",
        icon: FolderOpen,
        run: () => useCanvasStore.getState().setUI({ assetsOpen: true }),
      },
      {
        id: "muse",
        label: "连接 Muse 网页会话",
        icon: Plug,
        run: () => useCanvasStore.getState().setUI({ bridgeOpen: true }),
      },
      {
        id: "settings",
        label: "生成服务设置",
        icon: Settings,
        run: () => useCanvasStore.getState().setUI({ settingsOpen: true }),
      },
      { id: "export", label: "导出项目 JSON", icon: Download, run: onExport },
      { id: "import", label: "导入项目 JSON", icon: Upload, run: onImport },
      {
        id: "clear",
        label: "清空画布",
        icon: Trash2,
        run: () => {
          if (confirm("清空画布上的所有节点？可以撤销。")) useCanvasStore.getState().clear();
        },
      },
    ];
  }, [fitView, onExport, onImport, themeResolved, toggleTheme]);

  const filtered = cmds.filter((c) =>
    (c.label + " " + c.id).toLowerCase().includes(q.trim().toLowerCase()),
  );

  if (!open) return null;

  const close = () => setUI({ commandOpen: false });

  return (
    <div className="overlay" style={{ alignItems: "flex-start" }} onMouseDown={close}>
      <div className="cmdk" onMouseDown={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          className="cmdk__input"
          placeholder="输入命令…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, filtered.length - 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            }
            if (e.key === "Enter") {
              e.preventDefault();
              filtered[active]?.run();
              close();
            }
            if (e.key === "Escape") close();
          }}
        />
        <div className="cmdk__list">
          {filtered.length === 0 ? (
            <div className="cmdk__empty">没有匹配的命令</div>
          ) : (
            filtered.map((c, i) => (
              <button
                key={c.id}
                className={`cmdk__item${i === active ? " is-active" : ""}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => {
                  c.run();
                  close();
                }}
              >
                <c.icon size={13} />
                <span>{c.label}</span>
                {c.hint ? <span className="kbd">{c.hint}</span> : null}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}