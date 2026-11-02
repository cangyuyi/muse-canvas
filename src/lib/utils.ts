export function cx(...args: (string | false | null | undefined)[]) {
  return args.filter(Boolean).join(" ");
}

export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  return `${s}s`;
}

export function clock(ts: number) {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function downloadUrl(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function shortUrl(url: string, max = 46) {
  if (url.length <= max) return url;
  return `${url.slice(0, max / 2)}…${url.slice(-max / 2 + 4)}`;
}