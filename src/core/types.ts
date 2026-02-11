export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export interface LovableAccountConfig {
  baseUrl: string;
  cookie?: string;
  bearerToken?: string;
  timeoutMs: number;
  userAgent: string;
}

export interface ToolkitConfig {
  projectPath: string;
  readOnly: boolean;
  enableMutations: boolean;
  logLevel: "debug" | "info" | "warn" | "error";
  lovable: LovableAccountConfig;
}

export interface ToolResult {
  ok: boolean;
  data?: Json;
  error?: string;
}
