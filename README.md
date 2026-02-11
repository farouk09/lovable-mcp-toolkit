# lovable-mcp-toolkit

Community-driven MCP server for Lovable projects, with both local code intelligence and account-connected online tools.

`lovable-mcp-toolkit` gives MCP clients (Codex, Claude Code, OpenCode, etc.) a practical toolbox to:

- analyze Lovable-generated codebases
- use official Build with URL helpers
- connect to your Lovable account session and discover online projects/workspaces

## Status

- Version: `0.2.0` (community alpha)
- Scope: local analysis + online account-connected discovery tools
- Safety: read-only by default

## Features

### Local analysis tools

1. `lovable_analyze_project`
2. `lovable_get_components`
3. `lovable_get_routing`
4. `lovable_analyze_dependencies`
5. `lovable_get_hooks_usage`
6. `lovable_get_tailwind_usage`
7. `lovable_analyze_api_calls`
8. `lovable_analyze_database_usage`
9. `lovable_find_dead_code_candidates`
10. `lovable_find_large_components`
11. `lovable_check_accessibility_basics`
12. `lovable_detect_state_smells`
13. `lovable_generate_refactor_plan`
14. `lovable_generate_test_plan`
15. `lovable_generate_build_url`
16. `lovable_validate_build_prompt`
17. `lovable_parse_share_url`
18. `lovable_generate_patch_from_diff` (mutation-gated)
19. `lovable_generate_pr_summary`
20. `lovable_export_analysis_report`

### Account-connected online tools

21. `lovable_auth_status`
22. `lovable_fetch_dashboard_snapshot`
23. `lovable_list_projects_online`
24. `lovable_list_workspaces_online`
25. `lovable_search_projects_online`
26. `lovable_get_project_online`
27. `lovable_get_workspace_online`
28. `lovable_api_get_online`
29. `lovable_api_post_online` (mutation-gated)

### MCP resources

- `project://structure`
- `project://package`
- `project://components`
- `project://routes`
- `project://analysis-summary`

### MCP prompts

- `lovable_code_review`
- `lovable_refactor_suggest`
- `lovable_performance_audit`
- `lovable_release_readiness`

## Authentication model (important)

### Does this require a Lovable API key?

Not necessarily.

For account-connected tools, this server currently supports:

- `LOVABLE_COOKIE` (recommended): a valid browser session cookie string for `lovable.dev`
- `LOVABLE_BEARER_TOKEN` (optional): bearer token if available in your environment

If both are set, both are sent.

### Why cookie/token instead of OAuth?

As of now, Lovable does not publicly document a full MCP-ready OAuth flow for listing user projects/workspaces from third-party MCP servers. This toolkit therefore uses authenticated web session credentials in a best-effort, community-maintained approach.

## Safety defaults

- `READ_ONLY=true` by default
- `ENABLE_MUTATIONS=false` by default
- all local paths are constrained to `--project-path`
- mutation-like tool calls fail unless explicitly enabled
- `lovable_api_post_online` requires mutation flags

## Requirements

- Node.js 20+
- A local Lovable-generated project path
- For online tools: valid Lovable session credentials (`LOVABLE_COOKIE` and/or `LOVABLE_BEARER_TOKEN`)

## Installation

### Option A: local repo (recommended while alpha)

```bash
git clone https://github.com/farouk09/lovable-mcp-toolkit.git
cd lovable-mcp-toolkit
npm install
npm run build
```

Run directly:

```bash
node dist/index.js --project-path /absolute/path/to/lovable/project
```

### Option B: global install from GitHub

```bash
npm install -g github:farouk09/lovable-mcp-toolkit
```

Then:

```bash
lovable-mcp-toolkit --project-path /absolute/path/to/lovable/project
```

## Environment variables

### Core

- `LOVABLE_PROJECT_PATH`
- `READ_ONLY` (default: `true`)
- `ENABLE_MUTATIONS` (default: `false`)
- `LOG_LEVEL` (`debug|info|warn|error`, default: `info`)

### Online account connection

- `LOVABLE_BASE_URL` (default: `https://lovable.dev`)
- `LOVABLE_COOKIE` (browser session cookie header value)
- `LOVABLE_BEARER_TOKEN` (optional bearer token)
- `LOVABLE_TIMEOUT_MS` (default: `15000`)
- `LOVABLE_USER_AGENT` (optional override)

## How to provide credentials safely

1. Sign in to Lovable in your browser.
2. Open Developer Tools on a logged-in Lovable request.
3. Copy the `Cookie` request header value.
4. Set it in your MCP runtime environment as `LOVABLE_COOKIE`.

Do not commit cookies/tokens to git.

## Client configuration examples

### Codex (`~/.codex/config.toml`)

```toml
[mcp_servers.lovable-mcp-toolkit]
command = "node"
args = ["/home/ubuntu/opensource/lovable-mcp-toolkit/dist/index.js", "--project-path", "/absolute/path/to/lovable/project"]
startup_timeout_sec = 30

[mcp_servers.lovable-mcp-toolkit.env]
LOVABLE_COOKIE = "${LOVABLE_COOKIE}"
LOVABLE_BASE_URL = "https://lovable.dev"
```

### Claude Code (user scope)

```bash
claude mcp add -t stdio -s user lovable-mcp-toolkit -- \
  node /home/ubuntu/opensource/lovable-mcp-toolkit/dist/index.js \
  --project-path /absolute/path/to/lovable/project
```

### OpenCode (`~/.config/opencode/opencode.json`)

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "lovable-mcp-toolkit": {
      "type": "local",
      "command": [
        "node",
        "/home/ubuntu/opensource/lovable-mcp-toolkit/dist/index.js",
        "--project-path",
        "/absolute/path/to/lovable/project"
      ],
      "enabled": true,
      "timeout": 30000,
      "environment": {
        "LOVABLE_COOKIE": "{env:LOVABLE_COOKIE}",
        "LOVABLE_BASE_URL": "https://lovable.dev"
      }
    }
  }
}
```

## CI

This repository includes GitHub Actions CI for:

- install
- typecheck
- test
- build

## Development

```bash
npm install
npm run typecheck
npm run test
npm run build
```

## Roadmap

- stronger project/workspace extraction adapters
- optional official API adapters if Lovable publishes stable endpoints
- release automation and npm publish pipeline

## License

MIT

## Disclaimer

This is an unofficial community project and is not affiliated with Lovable.
