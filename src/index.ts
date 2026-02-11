import { resolveConfig } from "./core/config.js";
import { ensureProjectPath } from "./core/guards.js";
import { createLogger } from "./core/logger.js";
import { startServer } from "./mcp/server.js";

async function main(): Promise<void> {
  const config = resolveConfig(process.argv.slice(2));
  const logger = createLogger(config.logLevel);

  ensureProjectPath(config.projectPath);
  logger.info("Starting lovable-mcp-toolkit", {
    projectPath: config.projectPath,
    readOnly: config.readOnly,
    enableMutations: config.enableMutations,
    lovableBaseUrl: config.lovable.baseUrl,
    authMode: config.lovable.cookie ? (config.lovable.bearerToken ? "cookie+bearer" : "cookie") : (config.lovable.bearerToken ? "bearer" : "none")
  });

  await startServer(config);
}

main().catch((err) => {
  console.error("[fatal]", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
