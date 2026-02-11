import { ToolkitConfig } from "./types.js";

const levelRank: Record<ToolkitConfig["logLevel"], number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
};

export function createLogger(level: ToolkitConfig["logLevel"]) {
  const allowed = (l: ToolkitConfig["logLevel"]) => levelRank[l] >= levelRank[level];

  return {
    debug: (...args: unknown[]) => allowed("debug") && console.error("[debug]", ...args),
    info: (...args: unknown[]) => allowed("info") && console.error("[info]", ...args),
    warn: (...args: unknown[]) => allowed("warn") && console.error("[warn]", ...args),
    error: (...args: unknown[]) => allowed("error") && console.error("[error]", ...args)
  };
}
