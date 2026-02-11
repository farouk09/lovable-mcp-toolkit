import path from "node:path";
import { ToolkitConfig } from "./types.js";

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

export function resolveConfig(argv: string[]): ToolkitConfig {
  const idx = argv.findIndex((a) => a === "--project-path");
  const projectPathArg = idx >= 0 ? argv[idx + 1] : undefined;
  const projectPath = path.resolve(projectPathArg ?? process.env.LOVABLE_PROJECT_PATH ?? process.cwd());

  const readOnlyFlag = argv.includes("--read-only") || parseBool(process.env.READ_ONLY, true);
  const enableMutationsFlag = argv.includes("--enable-mutations") || parseBool(process.env.ENABLE_MUTATIONS, false);

  return {
    projectPath,
    readOnly: readOnlyFlag,
    enableMutations: enableMutationsFlag,
    logLevel: parseLogLevel(process.env.LOG_LEVEL)
  };
}
