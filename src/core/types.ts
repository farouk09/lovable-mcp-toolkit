export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export interface ToolkitConfig {
  projectPath: string;
  readOnly: boolean;
  enableMutations: boolean;
  logLevel: "debug" | "info" | "warn" | "error";
}

export interface ToolResult {
  ok: boolean;
  data?: Json;
  error?: string;
}
