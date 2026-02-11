import path from "node:path";
import { ToolkitConfig } from "./types.js";

const DEFAULT_LOVABLE_BASE_URL = "https://lovable.dev";
const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_USER_AGENT = "lovable-mcp-toolkit/0.2.0 (+https://github.com/farouk09/lovable-mcp-toolkit)";

function parseBool(value: string | undefined, defaultValue: boolean): boolean {
  if (value == null) return defaultValue;
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

function parseLogLevel(value: string | undefined): ToolkitConfig["logLevel"] {
  if (value === "debug" || value === "info" || value === "warn" || value === "error") {
    return value;
  }
  return "info";
}

function argValue(argv: string[], flag: string): string | undefined {
  const direct = argv.indexOf(flag);
  if (direct >= 0 && direct + 1 < argv.length) {
    return argv[direct + 1];
  }

  const pref = `${flag}=`;
  const inline = argv.find((a) => a.startsWith(pref));
  return inline ? inline.slice(pref.length) : undefined;
}

function parseTimeout(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1000) return fallback;
  return parsed;
}

export function resolveConfig(argv: string[]): ToolkitConfig {
  const projectPathArg = argValue(argv, "--project-path");
  const projectPath = path.resolve(projectPathArg ?? process.env.LOVABLE_PROJECT_PATH ?? process.cwd());

  const readOnlyFlag = argv.includes("--read-only") || parseBool(process.env.READ_ONLY, true);
  const enableMutationsFlag = argv.includes("--enable-mutations") || parseBool(process.env.ENABLE_MUTATIONS, false);

  const lovableBaseUrl = argValue(argv, "--lovable-base-url") ?? process.env.LOVABLE_BASE_URL ?? DEFAULT_LOVABLE_BASE_URL;
  const lovableCookie = argValue(argv, "--lovable-cookie") ?? process.env.LOVABLE_COOKIE;
  const lovableBearerToken = argValue(argv, "--lovable-token") ?? process.env.LOVABLE_BEARER_TOKEN;
  const lovableTimeoutMs = parseTimeout(argValue(argv, "--lovable-timeout-ms") ?? process.env.LOVABLE_TIMEOUT_MS, DEFAULT_TIMEOUT_MS);
  const lovableUserAgent = process.env.LOVABLE_USER_AGENT ?? DEFAULT_USER_AGENT;

  return {
    projectPath,
    readOnly: readOnlyFlag,
    enableMutations: enableMutationsFlag,
    logLevel: parseLogLevel(process.env.LOG_LEVEL),
    lovable: {
      baseUrl: lovableBaseUrl,
      cookie: lovableCookie,
      bearerToken: lovableBearerToken,
      timeoutMs: lovableTimeoutMs,
      userAgent: lovableUserAgent
    }
  };
}
