"use client";

import { KeyRound, Plug, Server, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSettingsStore } from "@/lib/settings";
import { useCanvasStore } from "@/lib/store";
import { useThemeStore, type ThemeMode } from "@/lib/theme";

type Provider = "mock" | "muse" | "openai" | "fal";

const PROVIDERS: { id: Provider; name: string; desc: string }[] = [
  {
    id: "muse",
    name: "Muse 网页会话",
    desc: "登录一次，用浏览器自动完成提示词、传图和生成，无需官方 API",
  },
  {
    id: "mock",
    name: "演示渲染",
    desc: "本地合成一段预览片，零配置验证画布链路",
  },
  {
    id: "openai",
    name: "OpenAI 兼容",
    desc: "Sora 或任意 /v1/videos 兼容中转（302.AI、云雾等）",
  },
  { id: "fal", name: "fal.ai", desc: "海外视频模型队列 API" },
];

export default function SettingsModal() {
  const open = useCanvasStore((s) => s.settingsOpen);
  const setUI = useCanvasStore((s) => s.setUI);
  const { data, save } = useSettingsStore();
  const themeMode = useThemeStore((s) => s.mode);
  const setThemeMode = useThemeStore((s) => s.setMode);

  const [provider, setProvider] = useState<Provider>("mock");
  const [baseUrl, setBaseUrl] = useState("https://api.openai.com/v1");
  const [openaiKey, setOpenaiKey] = useState("");
  const [openaiModel, setOpenaiModel] = useState("sora-2");
  const [falKey, setFalKey] = useState("");
  const [falModel, setFalModel] = useState("fal-ai/kling-video/v2.5-turbo/pro/text-to-video");
  const [siteUrl, setSiteUrl] = useState("");
  const [proxy, setProxy] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !data) return;
    setProvider(data.provider);
    setBaseUrl(data.openai.baseUrl || "https://api.openai.com/v1");
    setOpenaiModel(data.openai.model || "sora-2");
    setSiteUrl(data.muse.siteUrl || "");
    setProxy(data.muse.proxy || "");
    setOpenaiKey("");
    setFalKey("");
  }, [open, data]);

  if (!open) return null;

  const submit = async () => {
    setSaving(true);
    try {
      await save({
        provider,
        openai: {
          baseUrl,
          model: openaiModel,
          ...(openaiKey.trim() ? { apiKey: openaiKey.trim() } : {}),
        },
        fal: {
          model: falModel,
          ...(falKey.trim() ? { apiKey: falKey.trim() } : {}),
        },
        muse: { siteUrl, proxy },
      });
      useCanvasStore.getState().toast("success", "设置已保存");
      setUI({ settingsOpen: false });
    } catch (e: any) {
      useCanvasStore.getState().toast("error", e.message || "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="overlay" onMouseDown={() => setUI({ settingsOpen: false })}>
      <div className="modal modal--wide" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal__head">
          <div>
            <div className="modal__title">生成服务</div>
            <div className="modal__sub">
              默认全部保存在本机 .data 目录，不会上传到任何第三方
            </div>
          </div>
          <button className="icon-btn modal__x" onClick={() => setUI({ settingsOpen: false })}>
            <X size={14} />
          </button>
        </div>

        <div className="modal__body">
          <div className="section">
            <div className="section__title">外观</div>
            <div className="seg">
              {(
                [
                  ["system", "跟随系统"],
                  ["light", "浅色"],
                  ["dark", "深色"],
                ] as [ThemeMode, string][]
              ).map(([m, label]) => (
                <button
                  key={m}
                  className={`seg__item${themeMode === m ? " is-active" : ""}`}
                  onClick={() => setThemeMode(m)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="provider-grid">
            {PROVIDERS.map((p) => (
              <button
                key={p.id}
                className={`provider-card${provider === p.id ? " is-active" : ""}`}
                onClick={() => setProvider(p.id)}
              >
                <div className="provider-card__name">
                  {p.id === "muse" ? <Plug size={12} /> : <Server size={12} />}
                  {p.name}
                </div>
                <div className="provider-card__desc">{p.desc}</div>
                {provider === p.id ? (
                  <span className="provider-card__check">●</span>
                ) : null}
              </button>
            ))}
          </div>

          {provider === "muse" ? (
            <div className="section">
              <div className="section__title">Muse 站点</div>
              <input
                className="input"
                placeholder="https://你的 Muse 站点地址"
                value={siteUrl}
                onChange={(e) => setSiteUrl(e.target.value)}
              />
              <div className="field">
                <div className="field__label">
                  代理
                  <span className="field__value">留空自动读取系统代理</span>
                </div>
                <input
                  className="input"
                  placeholder="http://127.0.0.1:7892"
                  value={proxy}
                  onChange={(e) => setProxy(e.target.value)}
                />
              </div>
              <div className="muted" style={{ fontSize: 10.5, lineHeight: 1.7 }}>
                保存后打开画布左侧「连接 Muse」：会拉起一个独立的 Chrome
                窗口，登录态保存在本机。之后每次生成都在这个窗口里自动完成，
                不需要官方 API。
              </div>
              <button
                className="btn"
                style={{ alignSelf: "flex-start" }}
                onClick={() => {
                  setUI({ settingsOpen: false, bridgeOpen: true });
                }}
              >
                <Plug size={12} /> 打开连接向导
              </button>
            </div>
          ) : null}

          {provider === "openai" ? (
            <div className="section">
              <div className="section__title">OpenAI 兼容接口</div>
              <div className="field">
                <div className="field__label">Base URL</div>
                <input
                  className="input"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.openai.com/v1"
                />
              </div>
              <div className="field">
                <div className="field__label">
                  API Key
                  {data?.openai.apiKeySet ? <span className="chip">已保存</span> : null}
                </div>
                <input
                  className="input"
                  type="password"
                  value={openaiKey}
                  onChange={(e) => setOpenaiKey(e.target.value)}
                  placeholder={data?.openai.apiKeySet ? "留空则保持不变" : "sk-..."}
                />
              </div>
              <div className="field">
                <div className="field__label">默认模型</div>
                <input
                  className="input"
                  value={openaiModel}
                  onChange={(e) => setOpenaiModel(e.target.value)}
                  placeholder="sora-2"
                />
              </div>
              <div className="muted" style={{ fontSize: 10.5, lineHeight: 1.7 }}>
                走 POST /videos 建任务、GET /videos/:id 轮询、GET
                /videos/:id/content 取片。中转服务只要兼容这套路径即可。
              </div>
            </div>
          ) : null}

          {provider === "fal" ? (
            <div className="section">
              <div className="section__title">fal.ai</div>
              <div className="field">
                <div className="field__label">
                  API Key
                  {data?.fal.apiKeySet ? <span className="chip">已保存</span> : null}
                </div>
                <input
                  className="input"
                  type="password"
                  value={falKey}
                  onChange={(e) => setFalKey(e.target.value)}
                  placeholder={data?.fal.apiKeySet ? "留空则保持不变" : "key_id:key_secret"}
                />
              </div>
              <div className="field">
                <div className="field__label">模型路径</div>
                <input
                  className="input"
                  value={falModel}
                  onChange={(e) => setFalModel(e.target.value)}
                />
              </div>
            </div>
          ) : null}
        </div>

        <div className="modal__foot">
          <span className="muted" style={{ fontSize: 10.5, marginRight: "auto", display: "flex", gap: 5, alignItems: "center" }}>
            <KeyRound size={11} /> 密钥仅保存在本机
          </span>
          <button className="btn" onClick={() => setUI({ settingsOpen: false })}>
            取消
          </button>
          <button className="btn btn--primary" onClick={submit} disabled={saving}>
            {saving ? "保存中…" : "保存设置"}
          </button>
        </div>
      </div>
    </div>
  );
}