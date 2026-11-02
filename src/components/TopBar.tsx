"use client";

import {
  Download,
  Moon,
  Play,
  Redo2,
  Search,
  Sun,
  Undo2,
} from "lucide-react";
import { PROVIDER_LABEL } from "@/lib/defaults";
import { runAllReady } from "@/lib/generate";
import { useSettingsStore } from "@/lib/settings";
import { useCanvasStore } from "@/lib/store";
import { useThemeStore } from "@/lib/theme";

export default function TopBar({
  saveState,
  onExport,
}: {
  saveState: string;
  onExport: () => void;
  onImport: () => void;
}) {
  const name = useCanvasStore((s) => s.name);
  const setName = useCanvasStore((s) => s.setName);
  const setUI = useCanvasStore((s) => s.setUI);
  const undo = useCanvasStore((s) => s.undo);
  const redo = useCanvasStore((s) => s.redo);
  const past = useCanvasStore((s) => s.past.length);
  const future = useCanvasStore((s) => s.future.length);
  const runningCount = useCanvasStore((s) => s.runningCount);
  const settings = useSettingsStore((s) => s.data);
  const provider = settings?.provider ?? "mock";
  const themeResolved = useThemeStore((s) => s.resolved);
  const toggleTheme = useThemeStore((s) => s.toggle);

  const ready =
    provider === "mock"
      ? true
      : provider === "muse"
        ? Boolean(settings?.muse.profileSaved)
        : provider === "openai"
          ? Boolean(settings?.openai.apiKeySet)
          : Boolean(settings?.fal.apiKeySet);

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand__mark">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path
              d="M2.2 11V4.35c0-.62.72-.96 1.16-.54L7 7l3.64-3.19c.44-.42 1.16-.08 1.16.54V11"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <div>
          <div className="brand__name">MUSE CANVAS</div>
          <div className="brand__sub">INFINITE STUDIO</div>
        </div>
      </div>

      <div className="topbar__divider" />

      <div className="project">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="未命名画布"
          spellCheck={false}
        />
        <span className="save-state">
          <span className={`dot ${saveState === "已保存" ? "dot--ok" : ""}`} />
          {saveState}
        </span>
      </div>

      <div className="topbar__center">
        <button className="cmd-trigger" onClick={() => setUI({ commandOpen: true })}>
          <Search size={12} />
          搜索命令、节点与操作
          <span className="kbd">⌘K</span>
        </button>
      </div>

      <div className="topbar__right">
        {runningCount > 0 ? (
          <div className="provider-chip" title="正在生成">
            <span className="spinner" style={{ width: 10, height: 10 }} />
            {runningCount} 个任务
          </div>
        ) : null}

        <button
          className="icon-btn"
          title={themeResolved === "dark" ? "切换到浅色外观" : "切换到深色外观"}
          onClick={toggleTheme}
        >
          {themeResolved === "dark" ? <Sun size={14} /> : <Moon size={14} />}
        </button>

        <button
          className="provider-chip"
          onClick={() => setUI({ settingsOpen: true })}
          title="生成服务设置"
        >
          <span className={`dot ${ready ? "dot--ok" : "dot--warn"}`} />
          {PROVIDER_LABEL[provider]}
        </button>

        <div className="topbar__divider" />

        <button className="icon-btn" title="撤销 ⌘Z" disabled={!past} onClick={undo}>
          <Undo2 size={14} />
        </button>
        <button className="icon-btn" title="重做 ⇧⌘Z" disabled={!future} onClick={redo}>
          <Redo2 size={14} />
        </button>

        <button className="btn btn--sm" onClick={runAllReady} title="运行画布上所有待生成的视频节点">
          <Play size={11} />
          运行全部
        </button>

        <button className="icon-btn" title="导出项目 JSON" onClick={onExport}>
          <Download size={14} />
        </button>

        <div className="avatar" title="本地工作区">M</div>
      </div>
    </header>
  );
}