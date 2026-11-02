export type ProviderInput = {
  prompt: string;
  model: string;
  duration: number;
  ratio: string;
  resolution: string;
  negative?: string;
  imagePath?: string;
  imageMime?: string;
};

export type PollResult = {
  status: "running" | "done";
  progress: number;
  stage: string;
  remoteUrl?: string;
  headers?: Record<string, string>;
};

export function sizeFor(ratio: string, resolution: string) {
  const hd = resolution === "1080p";
  switch (ratio) {
    case "9:16":
      return hd ? "1080x1920" : "720x1280";
    case "1:1":
      return hd ? "1080x1080" : "1024x1024";
    case "4:3":
      return hd ? "1440x1080" : "1024x768";
    default:
      return hd ? "1920x1080" : "1280x720";
  }
}