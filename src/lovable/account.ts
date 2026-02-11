import { ToolkitConfig } from "../core/types.js";

export interface AuthOverrideInput {
  baseUrl?: string;
  cookie?: string;
  bearerToken?: string;
}

interface ResolvedAuth {
  baseUrl: string;
  cookie?: string;
  bearerToken?: string;
  timeoutMs: number;
  userAgent: string;
}

export interface OnlineProject {
  id?: string;
  name?: string;
  slug?: string;
  url?: string;
  workspaceId?: string;
  workspaceSlug?: string;
  source: string;
}

export interface OnlineWorkspace {
  id?: string;
  name?: string;
  slug?: string;
  url?: string;
  source: string;
}

interface FetchResponse {
  ok: boolean;
  status: number;
  url: string;
  contentType: string;
  text: string;
  json?: unknown;
}

function normalizeBaseUrl(value: string): string {
  const url = new URL(value);
  return url.origin;
}

function resolveAuth(config: ToolkitConfig, override?: AuthOverrideInput): ResolvedAuth {
  const baseUrl = normalizeBaseUrl(override?.baseUrl ?? config.lovable.baseUrl);
  const cookie = (override?.cookie ?? config.lovable.cookie)?.trim() || undefined;
  const bearerToken = (override?.bearerToken ?? config.lovable.bearerToken)?.trim() || undefined;

  return {
    baseUrl,
    cookie,
    bearerToken,
    timeoutMs: config.lovable.timeoutMs,
    userAgent: config.lovable.userAgent
  };
}

function authMode(auth: ResolvedAuth): string {
  if (auth.cookie && auth.bearerToken) return "cookie+bearer";
  if (auth.cookie) return "cookie";
  if (auth.bearerToken) return "bearer";
  return "none";
}

function normalizeEndpoint(auth: ResolvedAuth, pathOrUrl: string): URL {
  if (!pathOrUrl) {
    throw new Error("Path cannot be empty.");
  }

  let url: URL;
  if (pathOrUrl.startsWith("http://") || pathOrUrl.startsWith("https://")) {
    url = new URL(pathOrUrl);
  } else {
    const normalizedPath = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
    url = new URL(normalizedPath, auth.baseUrl);
  }

  if (url.origin !== auth.baseUrl) {
    throw new Error(`Cross-origin request blocked. Expected origin ${auth.baseUrl}`);
  }

  return url;
}

function headers(auth: ResolvedAuth, contentType?: string): Record<string, string> {
  const out: Record<string, string> = {
    Accept: "application/json, text/html;q=0.9, */*;q=0.8",
    "User-Agent": auth.userAgent
  };

  if (contentType) {
    out["Content-Type"] = contentType;
  }
  if (auth.cookie) {
    out.Cookie = auth.cookie;
  }
  if (auth.bearerToken) {
    out.Authorization = `Bearer ${auth.bearerToken}`;
  }
  return out;
}

async function httpRequest(
  auth: ResolvedAuth,
  pathOrUrl: string,
  method: "GET" | "POST",
  body?: unknown
): Promise<FetchResponse> {
  const endpoint = normalizeEndpoint(auth, pathOrUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), auth.timeoutMs);

  try {
    const payload = body == null ? undefined : JSON.stringify(body);
    const response = await fetch(endpoint, {
      method,
      headers: headers(auth, payload ? "application/json" : undefined),
      body: payload,
      signal: controller.signal,
      redirect: "follow"
    });

    const contentType = response.headers.get("content-type") ?? "";
    const text = await response.text();

    let json: unknown;
    if (contentType.includes("application/json")) {
      try {
        json = JSON.parse(text);
      } catch {
        json = undefined;
      }
    }

    return {
      ok: response.ok,
      status: response.status,
      url: response.url,
      contentType,
      text,
      json
    };
  } finally {
    clearTimeout(timeout);
  }
}

function uniqBy<T>(arr: T[], keyFn: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of arr) {
    const k = keyFn(item);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

function asString(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

function detectProjectFromLink(href: string, source: string): OnlineProject | null {
  const projectMatch = href.match(/\/(?:projects?|app)\/([a-zA-Z0-9_-]{3,})/);
  if (!projectMatch) return null;
  const slug = projectMatch[1];
  return { slug, url: href, source };
}

function detectWorkspaceFromLink(href: string, source: string): OnlineWorkspace | null {
  const workspaceMatch = href.match(/\/(?:workspace|workspaces|w)\/([a-zA-Z0-9_-]{2,})/);
  if (!workspaceMatch) return null;
  const slug = workspaceMatch[1];
  return { slug, url: href, source };
}

function looksLikeProject(obj: Record<string, unknown>): boolean {
  const id = asString(obj.id) ?? asString(obj.projectId);
  const name = asString(obj.name) ?? asString(obj.title) ?? asString(obj.projectName);
  const slug = asString(obj.slug) ?? asString(obj.projectSlug);
  const url = asString(obj.url) ?? asString(obj.href) ?? asString(obj.path);
  return Boolean((id && (name || slug)) || (name && (slug || url)) || (slug && url));
}

function looksLikeWorkspace(obj: Record<string, unknown>): boolean {
  const id = asString(obj.id) ?? asString(obj.workspaceId);
  const name = asString(obj.name) ?? asString(obj.workspaceName) ?? asString(obj.title);
  const slug = asString(obj.slug) ?? asString(obj.workspaceSlug);
  const hasWorkspaceKey = Object.keys(obj).some((k) => /workspace/i.test(k));
  return Boolean((id && (name || slug)) || (name && slug) || (hasWorkspaceKey && (id || name)));
}

function normalizeProject(obj: Record<string, unknown>, source: string): OnlineProject {
  const url = asString(obj.url) ?? asString(obj.href) ?? asString(obj.path);
  const project = {
    id: asString(obj.id) ?? asString(obj.projectId),
    name: asString(obj.name) ?? asString(obj.title) ?? asString(obj.projectName),
    slug: asString(obj.slug) ?? asString(obj.projectSlug),
    url,
    workspaceId: asString(obj.workspaceId),
    workspaceSlug: asString(obj.workspaceSlug),
    source
  } satisfies OnlineProject;

  if (!project.slug && url) {
    const fromUrl = detectProjectFromLink(url, source);
    if (fromUrl?.slug) project.slug = fromUrl.slug;
  }

  return project;
}

function normalizeWorkspace(obj: Record<string, unknown>, source: string): OnlineWorkspace {
  const url = asString(obj.url) ?? asString(obj.href) ?? asString(obj.path);
  const workspace = {
    id: asString(obj.id) ?? asString(obj.workspaceId),
    name: asString(obj.name) ?? asString(obj.workspaceName) ?? asString(obj.title),
    slug: asString(obj.slug) ?? asString(obj.workspaceSlug),
    url,
    source
  } satisfies OnlineWorkspace;

  if (!workspace.slug && url) {
    const fromUrl = detectWorkspaceFromLink(url, source);
    if (fromUrl?.slug) workspace.slug = fromUrl.slug;
  }

  return workspace;
}

function keyProject(p: OnlineProject): string {
  return [p.id ?? "", p.slug ?? "", p.name ?? "", p.url ?? ""].join("|");
}

function keyWorkspace(w: OnlineWorkspace): string {
  return [w.id ?? "", w.slug ?? "", w.name ?? "", w.url ?? ""].join("|");
}

export function extractEntitiesFromJson(input: unknown, source = "json"): {
  projects: OnlineProject[];
  workspaces: OnlineWorkspace[];
} {
  const projects: OnlineProject[] = [];
  const workspaces: OnlineWorkspace[] = [];

  const stack: unknown[] = [input];
  let visited = 0;

  while (stack.length && visited < 20_000) {
    const node = stack.pop();
    visited += 1;

    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const child of node) stack.push(child);
      continue;
    }

    const obj = node as Record<string, unknown>;

    if (looksLikeProject(obj)) {
      projects.push(normalizeProject(obj, source));
    }
    if (looksLikeWorkspace(obj)) {
      workspaces.push(normalizeWorkspace(obj, source));
    }

    for (const value of Object.values(obj)) {
      if (value && typeof value === "object") {
        stack.push(value);
      }
    }
  }

  return {
    projects: uniqBy(projects.filter((p) => p.id || p.slug || p.name || p.url), keyProject),
    workspaces: uniqBy(workspaces.filter((w) => w.id || w.slug || w.name || w.url), keyWorkspace)
  };
}

function extractLinks(html: string): string[] {
  const links = [...html.matchAll(/href=["']([^"']+)["']/gi)].map((m) => m[1]);
  return uniqBy(links, (v) => v);
}

function extractNextDataJson(html: string): unknown[] {
  const out: unknown[] = [];

  const scriptMatches = [
    ...html.matchAll(/<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/gi),
    ...html.matchAll(/window\.__NEXT_DATA__\s*=\s*(\{[\s\S]*?\});/gi)
  ];

  for (const match of scriptMatches) {
    const raw = match[1]?.trim();
    if (!raw) continue;
    try {
      out.push(JSON.parse(raw));
    } catch {
      // best effort parsing only
    }
  }

  return out;
}

export function extractEntitiesFromHtml(html: string, source = "html"): {
  projects: OnlineProject[];
  workspaces: OnlineWorkspace[];
  links: string[];
} {
  const links = extractLinks(html);
  const projects: OnlineProject[] = [];
  const workspaces: OnlineWorkspace[] = [];

  for (const link of links) {
    const p = detectProjectFromLink(link, source);
    if (p) projects.push(p);

    const w = detectWorkspaceFromLink(link, source);
    if (w) workspaces.push(w);
  }

  for (const json of extractNextDataJson(html)) {
    const fromJson = extractEntitiesFromJson(json, `${source}:next-data`);
    projects.push(...fromJson.projects);
    workspaces.push(...fromJson.workspaces);
  }

  return {
    projects: uniqBy(projects.filter((p) => p.id || p.slug || p.name || p.url), keyProject),
    workspaces: uniqBy(workspaces.filter((w) => w.id || w.slug || w.name || w.url), keyWorkspace),
    links
  };
}

async function collectOnlineSnapshot(config: ToolkitConfig, override?: AuthOverrideInput): Promise<{
  projects: OnlineProject[];
  workspaces: OnlineWorkspace[];
  diagnostics: Array<Record<string, unknown>>;
}> {
  const auth = resolveAuth(config, override);
  const diagnostics: Array<Record<string, unknown>> = [];
  const projects: OnlineProject[] = [];
  const workspaces: OnlineWorkspace[] = [];

  const jsonCandidates = [
    "/api/projects",
    "/api/workspaces",
    "/api/v1/projects",
    "/api/v1/workspaces",
    "/api/user",
    "/api/me"
  ];

  for (const endpoint of jsonCandidates) {
    try {
      const response = await httpRequest(auth, endpoint, "GET");
      diagnostics.push({ endpoint, status: response.status, contentType: response.contentType, source: "json-candidate" });
      if (response.json != null) {
        const extracted = extractEntitiesFromJson(response.json, `json:${endpoint}`);
        projects.push(...extracted.projects);
        workspaces.push(...extracted.workspaces);
      }
    } catch (error) {
      diagnostics.push({ endpoint, error: error instanceof Error ? error.message : String(error), source: "json-candidate" });
    }
  }

  const htmlCandidates = ["/projects", "/dashboard", "/"];
  for (const endpoint of htmlCandidates) {
    try {
      const response = await httpRequest(auth, endpoint, "GET");
      diagnostics.push({ endpoint, status: response.status, contentType: response.contentType, source: "html-candidate" });
      const extracted = extractEntitiesFromHtml(response.text, `html:${endpoint}`);
      projects.push(...extracted.projects);
      workspaces.push(...extracted.workspaces);
    } catch (error) {
      diagnostics.push({ endpoint, error: error instanceof Error ? error.message : String(error), source: "html-candidate" });
    }
  }

  return {
    projects: uniqBy(projects, keyProject),
    workspaces: uniqBy(workspaces, keyWorkspace),
    diagnostics
  };
}

function authHints(mode: string): string[] {
  if (mode === "none") {
    return [
      "Set LOVABLE_COOKIE or LOVABLE_BEARER_TOKEN in your MCP server environment.",
      "You can also pass cookie/bearerToken in tool arguments for one-off calls."
    ];
  }
  return [];
}

function looksLikeLoginPage(html: string): boolean {
  return /log in|sign in|continue with|auth0|verify your email/i.test(html);
}

export async function authStatus(config: ToolkitConfig, override?: AuthOverrideInput): Promise<Record<string, unknown>> {
  const auth = resolveAuth(config, override);
  const response = await httpRequest(auth, "/projects", "GET");
  const extracted = extractEntitiesFromHtml(response.text, "html:/projects");

  const authenticated = response.status === 200 && !looksLikeLoginPage(response.text);

  return {
    baseUrl: auth.baseUrl,
    authMode: authMode(auth),
    hasCookie: Boolean(auth.cookie),
    hasBearerToken: Boolean(auth.bearerToken),
    authenticated,
    http: {
      status: response.status,
      finalUrl: response.url,
      contentType: response.contentType
    },
    discovered: {
      projects: extracted.projects.length,
      workspaces: extracted.workspaces.length,
      links: extracted.links.length
    },
    hints: [...authHints(authMode(auth)), ...(authenticated ? [] : ["Session may be expired. Refresh cookie/token and retry."])]
  };
}

export async function fetchDashboardSnapshot(
  config: ToolkitConfig,
  args: { path?: string } & AuthOverrideInput
): Promise<Record<string, unknown>> {
  const auth = resolveAuth(config, args);
  const path = args.path ?? "/projects";
  const response = await httpRequest(auth, path, "GET");
  const extracted = extractEntitiesFromHtml(response.text, `html:${path}`);

  return {
    baseUrl: auth.baseUrl,
    authMode: authMode(auth),
    request: {
      path,
      status: response.status,
      finalUrl: response.url,
      contentType: response.contentType
    },
    projects: extracted.projects,
    workspaces: extracted.workspaces,
    links: extracted.links.slice(0, 200),
    htmlPreview: response.text.slice(0, 1000)
  };
}

export async function listProjectsOnline(
  config: ToolkitConfig,
  override?: AuthOverrideInput
): Promise<Record<string, unknown>> {
  const auth = resolveAuth(config, override);
  const snapshot = await collectOnlineSnapshot(config, override);

  return {
    baseUrl: auth.baseUrl,
    authMode: authMode(auth),
    projectsCount: snapshot.projects.length,
    projects: snapshot.projects,
    diagnostics: snapshot.diagnostics
  };
}

export async function listWorkspacesOnline(
  config: ToolkitConfig,
  override?: AuthOverrideInput
): Promise<Record<string, unknown>> {
  const auth = resolveAuth(config, override);
  const snapshot = await collectOnlineSnapshot(config, override);

  return {
    baseUrl: auth.baseUrl,
    authMode: authMode(auth),
    workspacesCount: snapshot.workspaces.length,
    workspaces: snapshot.workspaces,
    diagnostics: snapshot.diagnostics
  };
}

export async function searchProjectsOnline(
  config: ToolkitConfig,
  args: { query: string } & AuthOverrideInput
): Promise<Record<string, unknown>> {
  const query = args.query.trim().toLowerCase();
  const result = await listProjectsOnline(config, args);
  const projects = (result.projects as OnlineProject[]).filter((p) => {
    const haystack = `${p.id ?? ""} ${p.slug ?? ""} ${p.name ?? ""} ${p.url ?? ""}`.toLowerCase();
    return haystack.includes(query);
  });

  return {
    query: args.query,
    totalMatches: projects.length,
    projects
  };
}

export async function getProjectOnline(
  config: ToolkitConfig,
  args: { idOrSlug: string } & AuthOverrideInput
): Promise<Record<string, unknown>> {
  const needle = args.idOrSlug.trim().toLowerCase();
  const result = await listProjectsOnline(config, args);
  const projects = result.projects as OnlineProject[];
  const match = projects.find((p) => {
    const values = [p.id, p.slug, p.name, p.url].filter(Boolean).map((v) => String(v).toLowerCase());
    return values.some((v) => v === needle || v.includes(needle));
  });

  return {
    idOrSlug: args.idOrSlug,
    found: Boolean(match),
    project: match ?? null
  };
}

export async function getWorkspaceOnline(
  config: ToolkitConfig,
  args: { idOrSlug: string } & AuthOverrideInput
): Promise<Record<string, unknown>> {
  const needle = args.idOrSlug.trim().toLowerCase();
  const result = await listWorkspacesOnline(config, args);
  const workspaces = result.workspaces as OnlineWorkspace[];
  const match = workspaces.find((w) => {
    const values = [w.id, w.slug, w.name, w.url].filter(Boolean).map((v) => String(v).toLowerCase());
    return values.some((v) => v === needle || v.includes(needle));
  });

  return {
    idOrSlug: args.idOrSlug,
    found: Boolean(match),
    workspace: match ?? null
  };
}

function bestEffortBody(response: FetchResponse): unknown {
  if (response.json != null) return response.json;

  const trimmed = response.text.trim();
  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed);
  } catch {
    return trimmed.slice(0, 20_000);
  }
}

export async function apiGetOnline(
  config: ToolkitConfig,
  args: { path: string } & AuthOverrideInput
): Promise<Record<string, unknown>> {
  const auth = resolveAuth(config, args);
  const response = await httpRequest(auth, args.path, "GET");

  return {
    baseUrl: auth.baseUrl,
    authMode: authMode(auth),
    request: {
      method: "GET",
      path: args.path,
      status: response.status,
      finalUrl: response.url,
      contentType: response.contentType
    },
    body: bestEffortBody(response)
  };
}

export async function apiPostOnline(
  config: ToolkitConfig,
  args: { path: string; body?: unknown } & AuthOverrideInput
): Promise<Record<string, unknown>> {
  const auth = resolveAuth(config, args);
  const response = await httpRequest(auth, args.path, "POST", args.body ?? {});

  return {
    baseUrl: auth.baseUrl,
    authMode: authMode(auth),
    request: {
      method: "POST",
      path: args.path,
      status: response.status,
      finalUrl: response.url,
      contentType: response.contentType
    },
    body: bestEffortBody(response)
  };
}
