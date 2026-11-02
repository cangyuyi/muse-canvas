"use client";

import { Copy, Download, FolderOpen, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useCanvasStore } from "@/lib/store";
import { copyText } from "@/lib/utils";

type Item = { name: string; url: string; size: number; mtime: number; kind: string };

function humanSize(n: number) {
  if (n > 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.round(n / 1024)} KB`;
}

export default function AssetLibrary() {
  const open = useCanvasStore((s) => s.assetsOpen);
  const setUI = useCanvasStore((s) => s.setUI);
  const toast = useCanvasStore((s) => s.toast);
  const [items, setItems] = useState<Item[]>([]);
  const [dir, setDir] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetch("/api/assets/list")
      .then((r) => r.json())
      .then((d) => {
        setItems(d.items ?? []);
        setDir(d.dir ?? "");
      })
      .catch(() => toast("error", "素材目录读取失败"))
      .finally(() => setLoading(false));
  }, [open, toast]);

  if (!open) return null;

  return (
    <div className="overlay" onMouseDown={() => setUI({ assetsOpen: false })}>
      <div className="modal modal--wide" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal__head">
          <div className="inspector__icon" style={{ width: 28, height: 28 }}>
            <FolderOpen size={13} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="modal__title">素材库</div>
            <div className="modal__sub mono" style={{ fontSize: 10 }}>
              {dir || ".data/assets"}
            </div>
          </div>
          <button className="icon-btn modal__x" onClick={() => setUI({ assetsOpen: false })}>
            <X size={14} />
          </button>
        </div>

        <div className="modal__body">
          {loading ? (
            <div className="muted" style={{ fontSize: 11.5 }}>正在读取…</div>
          ) : items.length === 0 ? (
            <div className="muted" style={{ fontSize: 11.5 }}>还没有生成素材</div>
          ) : (
            <div className="asset-grid">
              {items.map((it) => (
                <div className="asset-card" key={it.name}>
                  <div className="asset-card__media">
                    {it.kind === "video" ? (
                      <video
                        src={it.url}
                        muted
                        loop
                        playsInline
                        preload="metadata"
                        onLoadedMetadata={(e) => {
                          const v = e.currentTarget;
                          try {
                            v.currentTime = Math.min(0.4, (v.duration || 1) / 3);
                          } catch {
                            /* ignore */
                          }
                        }}
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={it.url} alt={it.name} />
                    )}
                  </div>
                  <div className="asset-card__meta">
                    <span className="asset-card__name" title={it.name}>{it.name}</span>
                    <span className="asset-card__sub">
                      {humanSize(it.size)} · {new Date(it.mtime).toLocaleString("zh-CN", { hour12: false })}
                    </span>
                  </div>
                  <div className="asset-card__ops">
                    <a className="btn btn--sm" href={it.url} download={it.name}>
                      <Download size={11} /> 下载
                    </a>
                    <button
                      className="btn btn--sm"
                      title="复制文件路径"
                      onClick={async () => {
                        const ok = await copyText(`${dir}/${it.name}`);
                        toast(ok ? "success" : "error", ok ? "路径已复制" : "复制失败");
                      }}
                    >
                      <Copy size={11} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="modal__foot">
          <span className="muted" style={{ fontSize: 10.5, marginRight: "auto" }}>
            桥接抓回的视频、上传的参考图都保存在这里；在 Muse 窗口里点下载也会落到这个目录。
          </span>
          <button className="btn" onClick={() => setUI({ assetsOpen: false })}>关闭</button>
        </div>
      </div>
    </div>
  );
}
