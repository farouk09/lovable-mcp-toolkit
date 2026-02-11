import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema
} from "@modelcontextprotocol/sdk/types.js";
import { ToolkitConfig } from "../core/types.js";
import { ensureMutationAllowed } from "../core/guards.js";
import {
  analyzeApiCalls,
  analyzeDatabaseUsage,
  analyzeDependencies,
  analyzeProject,
  checkAccessibilityBasics,
  detectStateSmells,
  exportAnalysisReport,
  findDeadCodeCandidates,
  findLargeComponents,
  generateBuildUrl,
  generatePatchFromDiff,
  generatePrSummary,
  generateRefactorPlan,
  generateTestPlan,
  getComponents,
  getHooksUsage,
  getRoutingStructure,
  getTailwindUsage,
  parseShareUrl,
  resourcesSnapshot,
  validateBuildPrompt
} from "../analyzers/toolkit.js";
import {
  apiGetOnline,
  apiPostOnline,
  authStatus,
  fetchDashboardSnapshot,
  getProjectOnline,
  getWorkspaceOnline,
  listProjectsOnline,
  listWorkspacesOnline,
  searchProjectsOnline
} from "../lovable/account.js";

function asText(data: unknown) {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }]
  };
}

const TOOL_DEFS = [
  { name: "lovable_analyze_project", description: "Analyze project structure and metadata.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "lovable_get_components", description: "Analyze React components and patterns.", inputSchema: { type: "object", properties: { limit: { type: "number" } }, additionalProperties: false } },
  { name: "lovable_get_routing", description: "Inspect routing files and paths.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "lovable_analyze_dependencies", description: "Inspect package dependencies and framework signals.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "lovable_get_hooks_usage", description: "Analyze built-in and custom React hook usage.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "lovable_get_tailwind_usage", description: "Analyze Tailwind class usage patterns.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "lovable_analyze_api_calls", description: "Analyze API integration patterns.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "lovable_analyze_database_usage", description: "Analyze database access and Supabase patterns.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "lovable_find_dead_code_candidates", description: "Find possible dead code candidates.", inputSchema: { type: "object", properties: { limit: { type: "number" } }, additionalProperties: false } },
  { name: "lovable_find_large_components", description: "Find large React component files.", inputSchema: { type: "object", properties: { limit: { type: "number" } }, additionalProperties: false } },
  { name: "lovable_check_accessibility_basics", description: "Run simple accessibility pattern checks.", inputSchema: { type: "object", properties: { limit: { type: "number" } }, additionalProperties: false } },
  { name: "lovable_detect_state_smells", description: "Detect possible state management smells.", inputSchema: { type: "object", properties: { limit: { type: "number" } }, additionalProperties: false } },
  { name: "lovable_generate_refactor_plan", description: "Generate a refactor plan from code signals.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "lovable_generate_test_plan", description: "Generate a pragmatic test plan.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "lovable_generate_build_url", description: "Generate official Build with URL link from a prompt.", inputSchema: { type: "object", properties: { prompt: { type: "string" }, baseUrl: { type: "string" } }, required: ["prompt"], additionalProperties: false } },
  { name: "lovable_validate_build_prompt", description: "Validate quality and completeness of a build prompt.", inputSchema: { type: "object", properties: { prompt: { type: "string" } }, required: ["prompt"], additionalProperties: false } },
  { name: "lovable_parse_share_url", description: "Parse a lovable build/share URL.", inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"], additionalProperties: false } },
  { name: "lovable_generate_patch_from_diff", description: "Generate a structured patch artifact from a diff string.", inputSchema: { type: "object", properties: { diff: { type: "string" }, instructions: { type: "string" } }, required: ["diff"], additionalProperties: false } },
  { name: "lovable_generate_pr_summary", description: "Generate PR title/body from changes.", inputSchema: { type: "object", properties: { title: { type: "string" }, description: { type: "string" }, changes: { type: "array", items: { type: "string" } } }, additionalProperties: false } },
  { name: "lovable_export_analysis_report", description: "Export a consolidated analysis report.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },

  { name: "lovable_auth_status", description: "Check whether Lovable account authentication is active.", inputSchema: { type: "object", properties: { baseUrl: { type: "string" }, cookie: { type: "string" }, bearerToken: { type: "string" } }, additionalProperties: false } },
  { name: "lovable_fetch_dashboard_snapshot", description: "Fetch and parse Lovable dashboard/projects HTML snapshot.", inputSchema: { type: "object", properties: { path: { type: "string" }, baseUrl: { type: "string" }, cookie: { type: "string" }, bearerToken: { type: "string" } }, additionalProperties: false } },
  { name: "lovable_list_projects_online", description: "List projects from your online Lovable account/workspaces.", inputSchema: { type: "object", properties: { baseUrl: { type: "string" }, cookie: { type: "string" }, bearerToken: { type: "string" } }, additionalProperties: false } },
  { name: "lovable_list_workspaces_online", description: "List workspaces from your online Lovable account.", inputSchema: { type: "object", properties: { baseUrl: { type: "string" }, cookie: { type: "string" }, bearerToken: { type: "string" } }, additionalProperties: false } },
  { name: "lovable_search_projects_online", description: "Search online Lovable projects by id, slug, name, or url.", inputSchema: { type: "object", properties: { query: { type: "string" }, baseUrl: { type: "string" }, cookie: { type: "string" }, bearerToken: { type: "string" } }, required: ["query"], additionalProperties: false } },
  { name: "lovable_get_project_online", description: "Get one online project by id or slug.", inputSchema: { type: "object", properties: { idOrSlug: { type: "string" }, baseUrl: { type: "string" }, cookie: { type: "string" }, bearerToken: { type: "string" } }, required: ["idOrSlug"], additionalProperties: false } },
  { name: "lovable_get_workspace_online", description: "Get one online workspace by id or slug.", inputSchema: { type: "object", properties: { idOrSlug: { type: "string" }, baseUrl: { type: "string" }, cookie: { type: "string" }, bearerToken: { type: "string" } }, required: ["idOrSlug"], additionalProperties: false } },
  { name: "lovable_api_get_online", description: "Raw authenticated GET request to Lovable (same-origin only).", inputSchema: { type: "object", properties: { path: { type: "string" }, baseUrl: { type: "string" }, cookie: { type: "string" }, bearerToken: { type: "string" } }, required: ["path"], additionalProperties: false } },
  { name: "lovable_api_post_online", description: "Raw authenticated POST request to Lovable (same-origin only, mutation-gated).", inputSchema: { type: "object", properties: { path: { type: "string" }, body: {}, baseUrl: { type: "string" }, cookie: { type: "string" }, bearerToken: { type: "string" } }, required: ["path"], additionalProperties: false } }
] as const;

const RESOURCE_DEFS = [
  { uri: "project://structure", name: "Project structure", description: "File tree snapshot for the project." },
  { uri: "project://package", name: "Package.json", description: "Package metadata and dependencies." },
  { uri: "project://components", name: "Component inventory", description: "Detected component list." },
  { uri: "project://routes", name: "Routing inventory", description: "Detected route structure." },
  { uri: "project://analysis-summary", name: "Analysis summary", description: "High-level project analysis summary." }
] as const;

const PROMPTS = [
  { name: "lovable_code_review", description: "Review the project for quality, readability, and maintainability." },
  { name: "lovable_refactor_suggest", description: "Suggest a refactor roadmap with priorities." },
  { name: "lovable_performance_audit", description: "Audit performance hotspots and optimization opportunities." },
  { name: "lovable_release_readiness", description: "Check release readiness: tests, quality, and risks." }
] as const;

function mutationGuard(config: ToolkitConfig): void {
  ensureMutationAllowed(config.readOnly, config.enableMutations);
}

function onlineAuthArgs(args: Record<string, unknown>): { baseUrl?: string; cookie?: string; bearerToken?: string } {
  return {
    baseUrl: typeof args.baseUrl === "string" ? args.baseUrl : undefined,
    cookie: typeof args.cookie === "string" ? args.cookie : undefined,
    bearerToken: typeof args.bearerToken === "string" ? args.bearerToken : undefined
  };
}

export async function startServer(config: ToolkitConfig): Promise<void> {
  const server = new Server(
    { name: "lovable-mcp-toolkit", version: "0.2.0" },
    { capabilities: { tools: {}, resources: {}, prompts: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [...TOOL_DEFS] }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const name = request.params.name;
    const args = (request.params.arguments ?? {}) as Record<string, unknown>;
    const base = { projectPath: config.projectPath, limit: Number(args.limit ?? 0) || undefined };

    switch (name) {
      case "lovable_analyze_project":
        return asText(analyzeProject(base));
      case "lovable_get_components":
        return asText(getComponents(base));
      case "lovable_get_routing":
        return asText(getRoutingStructure(base));
      case "lovable_analyze_dependencies":
        return asText(analyzeDependencies(base));
      case "lovable_get_hooks_usage":
        return asText(getHooksUsage(base));
      case "lovable_get_tailwind_usage":
        return asText(getTailwindUsage(base));
      case "lovable_analyze_api_calls":
        return asText(analyzeApiCalls(base));
      case "lovable_analyze_database_usage":
        return asText(analyzeDatabaseUsage(base));
      case "lovable_find_dead_code_candidates":
        return asText(findDeadCodeCandidates(base));
      case "lovable_find_large_components":
        return asText(findLargeComponents(base));
      case "lovable_check_accessibility_basics":
        return asText(checkAccessibilityBasics(base));
      case "lovable_detect_state_smells":
        return asText(detectStateSmells(base));
      case "lovable_generate_refactor_plan":
        return asText(generateRefactorPlan(base));
      case "lovable_generate_test_plan":
        return asText(generateTestPlan(base));
      case "lovable_generate_build_url":
        return asText(generateBuildUrl({ prompt: String(args.prompt ?? ""), baseUrl: args.baseUrl ? String(args.baseUrl) : undefined }));
      case "lovable_validate_build_prompt":
        return asText(validateBuildPrompt({ prompt: String(args.prompt ?? "") }));
      case "lovable_parse_share_url":
        return asText(parseShareUrl({ url: String(args.url ?? "") }));
      case "lovable_generate_patch_from_diff":
        mutationGuard(config);
        return asText(generatePatchFromDiff({ diff: String(args.diff ?? ""), instructions: args.instructions ? String(args.instructions) : undefined }));
      case "lovable_generate_pr_summary":
        return asText(generatePrSummary({
          title: args.title ? String(args.title) : undefined,
          description: args.description ? String(args.description) : undefined,
          changes: Array.isArray(args.changes) ? args.changes.map((x) => String(x)) : undefined
        }));
      case "lovable_export_analysis_report":
        return asText(exportAnalysisReport(base));

      case "lovable_auth_status":
        return asText(await authStatus(config, onlineAuthArgs(args)));
      case "lovable_fetch_dashboard_snapshot":
        return asText(await fetchDashboardSnapshot(config, { ...onlineAuthArgs(args), path: args.path ? String(args.path) : undefined }));
      case "lovable_list_projects_online":
        return asText(await listProjectsOnline(config, onlineAuthArgs(args)));
      case "lovable_list_workspaces_online":
        return asText(await listWorkspacesOnline(config, onlineAuthArgs(args)));
      case "lovable_search_projects_online":
        return asText(await searchProjectsOnline(config, { ...onlineAuthArgs(args), query: String(args.query ?? "") }));
      case "lovable_get_project_online":
        return asText(await getProjectOnline(config, { ...onlineAuthArgs(args), idOrSlug: String(args.idOrSlug ?? "") }));
      case "lovable_get_workspace_online":
        return asText(await getWorkspaceOnline(config, { ...onlineAuthArgs(args), idOrSlug: String(args.idOrSlug ?? "") }));
      case "lovable_api_get_online":
        return asText(await apiGetOnline(config, { ...onlineAuthArgs(args), path: String(args.path ?? "") }));
      case "lovable_api_post_online":
        mutationGuard(config);
        return asText(await apiPostOnline(config, { ...onlineAuthArgs(args), path: String(args.path ?? ""), body: args.body }));

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  });

  server.setRequestHandler(ListResourcesRequestSchema, async () => ({ resources: [...RESOURCE_DEFS] }));

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const data = resourcesSnapshot(config.projectPath);
    switch (request.params.uri) {
      case "project://structure":
        return { contents: [{ uri: request.params.uri, mimeType: "application/json", text: JSON.stringify(data.structure, null, 2) }] };
      case "project://package":
        return { contents: [{ uri: request.params.uri, mimeType: "application/json", text: JSON.stringify(data.package, null, 2) }] };
      case "project://components":
        return { contents: [{ uri: request.params.uri, mimeType: "application/json", text: JSON.stringify(data.components, null, 2) }] };
      case "project://routes":
        return { contents: [{ uri: request.params.uri, mimeType: "application/json", text: JSON.stringify(data.routes, null, 2) }] };
      case "project://analysis-summary":
        return { contents: [{ uri: request.params.uri, mimeType: "application/json", text: JSON.stringify(data.analysisSummary, null, 2) }] };
      default:
        throw new Error(`Unknown resource: ${request.params.uri}`);
    }
  });

  server.setRequestHandler(ListPromptsRequestSchema, async () => ({ prompts: [...PROMPTS] }));

  server.setRequestHandler(GetPromptRequestSchema, async (request) => {
    const name = request.params.name;
    if (name === "lovable_code_review") {
      return {
        messages: [{ role: "user", content: { type: "text", text: "Review this Lovable project for architecture, readability, and maintainability. Prioritize high-impact fixes first." } }]
      };
    }
    if (name === "lovable_refactor_suggest") {
      return {
        messages: [{ role: "user", content: { type: "text", text: "Propose a phased refactor plan with explicit tradeoffs, effort estimate, and rollback strategy." } }]
      };
    }
    if (name === "lovable_performance_audit") {
      return {
        messages: [{ role: "user", content: { type: "text", text: "Audit likely performance bottlenecks across rendering, network, and state updates, then propose targeted optimizations." } }]
      };
    }
    if (name === "lovable_release_readiness") {
      return {
        messages: [{ role: "user", content: { type: "text", text: "Evaluate release readiness, including test coverage, risk areas, and must-fix issues before deploy." } }]
      };
    }
    throw new Error(`Unknown prompt: ${name}`);
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}
