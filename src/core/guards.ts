import fs from "node:fs";
import path from "node:path";

const BLOCKED_DIRS = new Set(["node_modules", ".git", ".next", "dist", "build", "coverage", ".turbo"]);

export function ensureProjectPath(projectPath: string): void {
  if (!path.isAbsolute(projectPath)) {
    throw new Error("projectPath must be absolute");
  }
  if (!fs.existsSync(projectPath) || !fs.statSync(projectPath).isDirectory()) {
    throw new Error(`projectPath does not exist or is not a directory: ${projectPath}`);
  }
}

export function assertInProject(projectPath: string, filePath: string): string {
  const resolved = path.resolve(filePath);
  const normalizedRoot = path.resolve(projectPath) + path.sep;
  if (!resolved.startsWith(normalizedRoot) && resolved !== path.resolve(projectPath)) {
    throw new Error(`path outside project boundary: ${filePath}`);
  }
  return resolved;
}

export function shouldSkipDir(name: string): boolean {
  return BLOCKED_DIRS.has(name);
}

export function ensureMutationAllowed(readOnly: boolean, enableMutations: boolean): void {
  if (readOnly || !enableMutations) {
    throw new Error("Mutation-like tool disabled. Set READ_ONLY=false and ENABLE_MUTATIONS=true to opt in.");
  }
}
