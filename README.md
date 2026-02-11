# lovable-mcp-toolkit

Community-driven MCP server for Lovable projects.

`lovable-mcp-toolkit` gives MCP clients (Codex, Claude Code, OpenCode, etc.) a practical toolbox to analyze Lovable-generated codebases and assist with build-prompt workflows.

## Status

- Version: `0.1.0` (community alpha)
- Scope: local project analysis + official "Build with URL" helper tools
- Safety: read-only by default

## Why this project exists

Existing community options are useful but fragmented. This toolkit focuses on:

- predictable installation and docs
- strict project-boundary security
- practical analysis tools for React/Lovable stacks
- compatibility with major MCP clients

## Features

### 20 MCP tools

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

### 5 MCP resources

- `project://structure`
- `project://package`
- `project://components`
- `project://routes`
- `project://analysis-summary`

### 4 MCP prompts

- `lovable_code_review`
- `lovable_refactor_suggest`
- `lovable_performance_audit`
- `lovable_release_readiness`

## Authentication model

### Do you need a Lovable API key?

For v0.1.0, **no API key is required**.

This server currently uses:

- local code analysis
- official Lovable Build URL generation/parsing helpers

If Lovable introduces stable authenticated endpoints in future, we will add optional token-based tools under feature flags.

## Safety defaults

- `READ_ONLY=true` by default
- `ENABLE_MUTATIONS=false` by default
- all paths are constrained to `--project-path`
- mutation-like tool calls fail unless explicitly enabled

## Requirements

- Node.js 20+
- A local Lovable-generated project path

## Installation

### Option A: local repo (recommended while alpha)

```bash
git clone <YOUR_FORK_OR_REPO_URL> lovable-mcp-toolkit
cd lovable-mcp-toolkit
npm install
npm run build
```

Run directly:

```bash
node dist/index.js --project-path /absolute/path/to/lovable/project
```

### Option B: global install from your GitHub repo

```bash
npm install -g github:<owner>/lovable-mcp-toolkit
```

Then:

```bash
lovable-mcp-toolkit --project-path /absolute/path/to/lovable/project
```

## Client configuration examples

### Codex (`~/.codex/config.toml`)

```toml
[mcp_servers.lovable-mcp-toolkit]
command = "lovable-mcp-toolkit"
args = ["--project-path", "/absolute/path/to/lovable/project"]
startup_timeout_sec = 30
```

### Claude Code (user scope)

```bash
claude mcp add -t stdio -s user lovable-mcp-toolkit -- lovable-mcp-toolkit --project-path /absolute/path/to/lovable/project
```

### OpenCode (`~/.config/opencode/opencode.json`)

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "lovable-mcp-toolkit": {
      "type": "local",
      "command": ["lovable-mcp-toolkit", "--project-path", "/absolute/path/to/lovable/project"],
      "enabled": true,
      "timeout": 30000
    }
  }
}
```

## Development

```bash
npm install
npm run typecheck
npm run test
npm run build
```

## Environment variables

- `LOVABLE_PROJECT_PATH`
- `READ_ONLY` (default: `true`)
- `ENABLE_MUTATIONS` (default: `false`)
- `LOG_LEVEL` (`debug|info|warn|error`, default: `info`)

## Roadmap

- richer AST-based analysis
- optional cloud tools for officially documented Lovable APIs
- Docker distribution
- signed releases and stronger CI quality gates

## License

MIT
