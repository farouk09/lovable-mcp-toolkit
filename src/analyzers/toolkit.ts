import path from "node:path";
import { createHash } from "node:crypto";
import { loadSourceFiles, readPackageJson, walkFiles, type SourceFile } from "../core/fs.js";

interface GenericAnalysisInput {
  projectPath: string;
  limit?: number;
}

function unique<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

function countMatches(text: string, regex: RegExp): number {
  const m = text.match(regex);
  return m ? m.length : 0;
}

function summarizeFrameworks(pkg: Record<string, unknown> | null): string[] {
  if (!pkg) return [];
  const deps = {
    ...(pkg.dependencies as Record<string, string> | undefined),
    ...(pkg.devDependencies as Record<string, string> | undefined)
  };
  const keys = Object.keys(deps ?? {});
  const frameworks: string[] = [];
  if (keys.includes("react")) frameworks.push("react");
  if (keys.includes("next")) frameworks.push("nextjs");
  if (keys.includes("vite")) frameworks.push("vite");
  if (keys.includes("@supabase/supabase-js")) frameworks.push("supabase");
  if (keys.includes("tailwindcss")) frameworks.push("tailwindcss");
  if (keys.includes("typescript")) frameworks.push("typescript");
  return frameworks;
}

function detectComponents(files: SourceFile[], limit = 300): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  for (const f of files) {
    if (!(f.ext === ".tsx" || f.ext === ".jsx")) continue;
    if (!/[A-Z][A-Za-z0-9_]*\s*[:=].*=>|function\s+[A-Z][A-Za-z0-9_]*\s*\(/s.test(f.content)) continue;

    const names = unique([
      ...Array.from(f.content.matchAll(/function\s+([A-Z][A-Za-z0-9_]*)\s*\(/g)).map((x) => x[1]),
      ...Array.from(f.content.matchAll(/const\s+([A-Z][A-Za-z0-9_]*)\s*[:=]/g)).map((x) => x[1])
    ]);

    const hasProps = /props\b|:\s*\{[^}]*\}/.test(f.content);
    const stateHooks = countMatches(f.content, /useState\s*\(/g);
    const effects = countMatches(f.content, /useEffect\s*\(/g);

    for (const name of names.slice(0, 3)) {
      out.push({
        name,
        path: f.relPath,
        hasProps,
        stateHooks,
        effects,
        lines: f.lines
      });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

function detectRoutes(files: SourceFile[]): Array<Record<string, unknown>> {
  const routes: Array<Record<string, unknown>> = [];
  for (const f of files) {
    if (!/route\.(tsx|ts|jsx|js)$/.test(f.relPath) && !/router|routes|app\//i.test(f.relPath)) continue;
    const routeMatches = Array.from(f.content.matchAll(/path\s*[:=]\s*["'`](.*?)["'`]/g)).map((x) => x[1]);
    const nextLike = Array.from(f.content.matchAll(/href\s*=\s*["'`](\/[^"'`]*)["'`]/g)).map((x) => x[1]);
    const guessed = unique([...routeMatches, ...nextLike]).slice(0, 20);
    if (!guessed.length) continue;
    routes.push({
      file: f.relPath,
      routes: guessed,
      hasProtectedPattern: /protected|auth|private/i.test(f.content)
    });
  }
  return routes;
}

export function analyzeProject(input: GenericAnalysisInput): Record<string, unknown> {
  const files = loadSourceFiles(input.projectPath);
  const pkg = readPackageJson(input.projectPath);
  const allFiles = walkFiles(input.projectPath, 10000);

  const byExt: Record<string, number> = {};
  for (const f of files) byExt[f.ext] = (byExt[f.ext] ?? 0) + 1;

  return {
    projectPath: input.projectPath,
    totalFiles: allFiles.length,
    textFiles: files.length,
    packageName: (pkg?.name as string | undefined) ?? null,
    frameworks: summarizeFrameworks(pkg),
    hasSupabase: files.some((f) => /supabase/i.test(f.content)),
    hasTailwind: files.some((f) => /className=|@tailwind|tailwind/i.test(f.content)),
    fileTypes: byExt,
    sampleFiles: files.slice(0, 20).map((f) => f.relPath)
  };
}

export function getComponents(input: GenericAnalysisInput): Record<string, unknown> {
  const files = loadSourceFiles(input.projectPath);
  const components = detectComponents(files, input.limit ?? 300);
  return {
    totalComponents: components.length,
    components
  };
}

export function getRoutingStructure(input: GenericAnalysisInput): Record<string, unknown> {
  const files = loadSourceFiles(input.projectPath);
  const routes = detectRoutes(files);
  return {
    routeFiles: routes.length,
    routes
  };
}

export function analyzeDependencies(input: GenericAnalysisInput): Record<string, unknown> {
  const pkg = readPackageJson(input.projectPath);
  const deps = (pkg?.dependencies as Record<string, string> | undefined) ?? {};
  const dev = (pkg?.devDependencies as Record<string, string> | undefined) ?? {};

  const frameworks = summarizeFrameworks(pkg);
  return {
    packageName: (pkg?.name as string | undefined) ?? null,
    dependenciesCount: Object.keys(deps).length,
    devDependenciesCount: Object.keys(dev).length,
    frameworks,
    dependencies: deps,
    devDependencies: dev
  };
}

export function getHooksUsage(input: GenericAnalysisInput): Record<string, unknown> {
  const files = loadSourceFiles(input.projectPath);
  const builtIn: Record<string, number> = {
    useState: 0,
    useEffect: 0,
    useMemo: 0,
    useCallback: 0,
    useRef: 0,
    useContext: 0
  };
  const customHooks = new Map<string, number>();

  for (const f of files) {
    for (const key of Object.keys(builtIn)) {
      builtIn[key] += countMatches(f.content, new RegExp(`${key}\\s*\\(`, "g"));
    }
    for (const m of f.content.matchAll(/\b(use[A-Z][A-Za-z0-9_]*)\s*\(/g)) {
      const name = m[1];
      if (name in builtIn) continue;
      customHooks.set(name, (customHooks.get(name) ?? 0) + 1);
    }
  }

  return {
    builtIn,
    customHooks: Object.fromEntries([...customHooks.entries()].sort((a, b) => b[1] - a[1]).slice(0, 50))
  };
}

export function getTailwindUsage(input: GenericAnalysisInput): Record<string, unknown> {
  const files = loadSourceFiles(input.projectPath);
  let classNameAttributes = 0;
  let arbitraryValues = 0;
  let utilityTokens = 0;

  for (const f of files) {
    classNameAttributes += countMatches(f.content, /className\s*=\s*["'`{]/g);
    arbitraryValues += countMatches(f.content, /\[[^\]]+\]/g);

    const cnMatches = [...f.content.matchAll(/className\s*=\s*["'`]([^"'`]*)["'`]/g)];
    for (const match of cnMatches) {
      const tokens = match[1].trim().split(/\s+/).filter(Boolean);
      utilityTokens += tokens.length;
    }
  }

  return {
    classNameAttributes,
    arbitraryValues,
    utilityTokens,
    estimatedTailwindUsageScore: classNameAttributes * 2 + utilityTokens
  };
}

export function analyzeApiCalls(input: GenericAnalysisInput): Record<string, unknown> {
  const files = loadSourceFiles(input.projectPath);
  const stats = {
    fetchCalls: 0,
    axiosCalls: 0,
    supabaseCalls: 0,
    graphqlCalls: 0
  };
  const examples: Array<Record<string, unknown>> = [];

  for (const f of files) {
    const fetchCalls = countMatches(f.content, /\bfetch\s*\(/g);
    const axiosCalls = countMatches(f.content, /\baxios\.(get|post|put|patch|delete)\s*\(/g);
    const supabaseCalls = countMatches(f.content, /\bsupabase\.[a-zA-Z0-9_]+\s*\(/g);
    const graphCalls = countMatches(f.content, /graphql|gql\s*`/g);

    stats.fetchCalls += fetchCalls;
    stats.axiosCalls += axiosCalls;
    stats.supabaseCalls += supabaseCalls;
    stats.graphqlCalls += graphCalls;

    if (fetchCalls + axiosCalls + supabaseCalls + graphCalls > 0 && examples.length < 40) {
      examples.push({
        file: f.relPath,
        fetchCalls,
        axiosCalls,
        supabaseCalls,
        graphqlCalls: graphCalls
      });
    }
  }

  return { stats, examples };
}

export function analyzeDatabaseUsage(input: GenericAnalysisInput): Record<string, unknown> {
  const files = loadSourceFiles(input.projectPath);
  const tableNames = new Map<string, number>();
  const policies: Array<Record<string, string>> = [];

  for (const f of files) {
    for (const m of f.content.matchAll(/from\s*\(\s*["'`]([a-zA-Z0-9_]+)["'`]\s*\)/g)) {
      tableNames.set(m[1], (tableNames.get(m[1]) ?? 0) + 1);
    }
    for (const m of f.content.matchAll(/create\s+policy\s+([a-zA-Z0-9_\s"']+)\s+on\s+([a-zA-Z0-9_]+)/gi)) {
      policies.push({ policy: m[1].trim(), table: m[2], file: f.relPath });
    }
  }

  return {
    tables: Object.fromEntries([...tableNames.entries()].sort((a, b) => b[1] - a[1]).slice(0, 100)),
    rlsPolicies: policies.slice(0, 100),
    hasSupabasePattern: files.some((f) => /supabase/i.test(f.content))
  };
}

export function findDeadCodeCandidates(input: GenericAnalysisInput): Record<string, unknown> {
  const files = loadSourceFiles(input.projectPath);
  const candidates: Array<Record<string, unknown>> = [];
  const allImports = new Map<string, number>();

  for (const f of files) {
    for (const m of f.content.matchAll(/from\s+["'`](.+?)["'`]/g)) {
      allImports.set(m[1], (allImports.get(m[1]) ?? 0) + 1);
    }
  }

  for (const f of files) {
    if (/\.test\.|\.spec\./.test(f.relPath)) continue;
    const exported = countMatches(f.content, /export\s+(const|function|class|default)/g);
    const importedElsewhere = [...allImports.entries()].some(([k]) => f.relPath.includes(k.replace(/^\.\//, "")));
    if (exported > 0 && !importedElsewhere) {
      candidates.push({ file: f.relPath, reason: "Exports found but likely never imported", exports: exported });
    }
  }

  return { candidates: candidates.slice(0, input.limit ?? 100) };
}

export function findLargeComponents(input: GenericAnalysisInput): Record<string, unknown> {
  const files = loadSourceFiles(input.projectPath);
  const threshold = 250;
  const items = files
    .filter((f) => (f.ext === ".tsx" || f.ext === ".jsx") && f.lines >= threshold)
    .sort((a, b) => b.lines - a.lines)
    .map((f) => ({ file: f.relPath, lines: f.lines }))
    .slice(0, input.limit ?? 100);

  return { threshold, components: items };
}

export function checkAccessibilityBasics(input: GenericAnalysisInput): Record<string, unknown> {
  const files = loadSourceFiles(input.projectPath);
  const issues: Array<Record<string, unknown>> = [];

  for (const f of files) {
    if (!(f.ext === ".tsx" || f.ext === ".jsx")) continue;
    const imgWithoutAlt = countMatches(f.content, /<img(?![^>]*\balt=)[^>]*>/g);
    const buttonWithoutType = countMatches(f.content, /<button(?![^>]*\btype=)[^>]*>/g);
    const clickNoKeyboard = countMatches(f.content, /onClick=\{[^}]+\}(?![\s\S]{0,120}onKeyDown=)/g);

    if (imgWithoutAlt + buttonWithoutType + clickNoKeyboard > 0) {
      issues.push({
        file: f.relPath,
        imgWithoutAlt,
        buttonWithoutType,
        clickNoKeyboard
      });
    }
  }

  return { issues: issues.slice(0, input.limit ?? 200) };
}

export function detectStateSmells(input: GenericAnalysisInput): Record<string, unknown> {
  const files = loadSourceFiles(input.projectPath);
  const smells: Array<Record<string, unknown>> = [];

  for (const f of files) {
    const useStateCount = countMatches(f.content, /useState\s*\(/g);
    const useEffectCount = countMatches(f.content, /useEffect\s*\(/g);
    const contextProviders = countMatches(f.content, /Provider>/g);

    if (useStateCount >= 8 || useEffectCount >= 5 || contextProviders >= 3) {
      smells.push({
        file: f.relPath,
        useStateCount,
        useEffectCount,
        contextProviders,
        hint: "Consider extracting hooks, reducer, or state machine for readability."
      });
    }
  }

  return { smells: smells.slice(0, input.limit ?? 100) };
}

export function generateRefactorPlan(input: GenericAnalysisInput): Record<string, unknown> {
  const large = findLargeComponents(input).components as Array<{ file: string; lines: number }>;
  const state = detectStateSmells(input).smells as Array<Record<string, unknown>>;
  const dead = findDeadCodeCandidates(input).candidates as Array<Record<string, unknown>>;

  const steps: string[] = [];
  if (large.length) {
    steps.push(`Split top ${Math.min(large.length, 5)} large components into presentational + container units.`);
  }
  if (state.length) {
    steps.push("Extract complex state into custom hooks and reduce effect coupling.");
  }
  if (dead.length) {
    steps.push("Validate and remove dead exports/files after import graph confirmation.");
  }
  if (!steps.length) {
    steps.push("No critical refactor pressure detected; prefer incremental cleanup.");
  }

  return { steps, signals: { largeComponents: large.length, stateSmells: state.length, deadCodeCandidates: dead.length } };
}

export function generateTestPlan(input: GenericAnalysisInput): Record<string, unknown> {
  const routes = getRoutingStructure(input).routes as Array<Record<string, unknown>>;
  const apis = analyzeApiCalls(input).stats as Record<string, number>;

  const plan: string[] = [
    "Add smoke tests for app boot and route rendering.",
    "Add component unit tests for critical UI states (loading, empty, error).",
    "Add integration tests for auth and protected route flow if applicable."
  ];

  if ((apis.fetchCalls ?? 0) + (apis.axiosCalls ?? 0) + (apis.supabaseCalls ?? 0) > 0) {
    plan.push("Add API contract tests with mocked network boundaries.");
  }
  if (routes.length > 0) {
    plan.push("Cover all discovered routes with navigation assertions.");
  }

  return { plan, routeFiles: routes.length, apiSignals: apis };
}

function base64Url(value: string): string {
  return Buffer.from(value, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function generateBuildUrl(input: { prompt: string; baseUrl?: string }): Record<string, unknown> {
  const baseUrl = input.baseUrl ?? "https://lovable.dev";
  const encoded = base64Url(input.prompt);
  const url = `${baseUrl}/?autosubmit=true#${encoded}`;
  return { url, promptLength: input.prompt.length };
}

export function validateBuildPrompt(input: { prompt: string }): Record<string, unknown> {
  const p = input.prompt ?? "";
  const warnings: string[] = [];
  if (p.length < 40) warnings.push("Prompt may be too short for reliable generation.");
  if (p.length > 8000) warnings.push("Prompt may be too long; consider splitting tasks.");
  if (!/auth|database|api|ui|component|route|state/i.test(p)) warnings.push("Prompt may lack concrete technical constraints.");
  return {
    valid: warnings.length === 0,
    warnings,
    suggestedChecklist: [
      "Define stack and framework constraints.",
      "Describe UX and data flows.",
      "Specify acceptance criteria and edge cases."
    ]
  };
}

export function parseShareUrl(input: { url: string }): Record<string, unknown> {
  const parsed = new URL(input.url);
  const frag = parsed.hash.startsWith("#") ? parsed.hash.slice(1) : parsed.hash;
  let decodedPrompt: string | null = null;
  try {
    const b64 = frag.replace(/-/g, "+").replace(/_/g, "/");
    decodedPrompt = Buffer.from(b64, "base64").toString("utf8");
  } catch {
    decodedPrompt = null;
  }
  return {
    host: parsed.host,
    path: parsed.pathname,
    hasAutosubmit: parsed.searchParams.get("autosubmit") === "true",
    fragmentLength: frag.length,
    decodedPromptPreview: decodedPrompt ? decodedPrompt.slice(0, 400) : null
  };
}

export function generatePatchFromDiff(input: { diff: string; instructions?: string }): Record<string, unknown> {
  const diff = input.diff ?? "";
  const h = createHash("sha256").update(diff).digest("hex").slice(0, 16);
  const summary = {
    filesTouchedEstimate: countMatches(diff, /^diff --git /gm),
    additions: countMatches(diff, /^\+/gm),
    deletions: countMatches(diff, /^-/gm)
  };
  return {
    patchId: `patch_${h}`,
    summary,
    instructions: input.instructions ?? "Review and apply manually.",
    patch: diff
  };
}

export function generatePrSummary(input: { title?: string; description?: string; changes?: string[] }): Record<string, unknown> {
  const title = input.title ?? "chore: update lovable project";
  const changes = input.changes ?? [];
  const lines = [
    "## Summary",
    input.description ?? "This PR introduces targeted improvements to the Lovable-generated project.",
    "",
    "## Changes",
    ...changes.map((c) => `- ${c}`),
    "",
    "## Validation",
    "- [ ] Build passes",
    "- [ ] Tests pass",
    "- [ ] Manual UX checks completed"
  ];

  return {
    title,
    body: lines.join("\n")
  };
}

export function exportAnalysisReport(input: GenericAnalysisInput): Record<string, unknown> {
  const report = {
    project: analyzeProject(input),
    dependencies: analyzeDependencies(input),
    routing: getRoutingStructure(input),
    components: getComponents({ ...input, limit: 150 }),
    apiCalls: analyzeApiCalls(input),
    generatedAt: new Date().toISOString(),
    version: "0.1.0"
  };
  return report;
}

export function resourcesSnapshot(projectPath: string): Record<string, unknown> {
  const files = walkFiles(projectPath, 5000);
  const pkg = readPackageJson(projectPath);
  const src = loadSourceFiles(projectPath, 2500);
  return {
    structure: files.map((f) => path.relative(projectPath, f)).slice(0, 2000),
    package: pkg,
    components: detectComponents(src, 500),
    routes: detectRoutes(src),
    analysisSummary: analyzeProject({ projectPath })
  };
}
