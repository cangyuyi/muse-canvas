import { execFile } from "node:child_process";

let cached: string | null = null;

/** macOS 下读取系统代理；其它平台返回空，交给用户在设置里填 */
export async function systemProxy(): Promise<string> {
  if (cached !== null) return cached;
  if (process.platform !== "darwin") {
    cached = "";
    return cached;
  }
  try {
    const out = await new Promise<string>((resolve, reject) => {
      execFile("scutil", ["--proxy"], { timeout: 4000 }, (err, stdout) =>
        err ? reject(err) : resolve(stdout),
      );
    });
    const enabled = /HTTPEnable\s*:\s*1/.test(out);
    const host = /HTTPProxy\s*:\s*(\S+)/.exec(out)?.[1];
    const port = /HTTPPort\s*:\s*(\d+)/.exec(out)?.[1];
    cached = enabled && host && port ? `http://${host}:${port}` : "";
  } catch {
    cached = "";
  }
  return cached;
}
