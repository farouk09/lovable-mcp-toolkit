import fs from "node:fs";
import path from "node:path";
import { shouldSkipDir, assertInProject } from "./guards.js";

export interface SourceFile {
  path: string;
  relPath: string;
  ext: string;
  content: string;
  lines: number;
}

const TEXT_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".json", ".md", ".sql", ".css", ".scss"]);

export function walkFiles(projectPath: string, maxFiles = 5000): string[] {
  const out: string[] = [];

  function visit(dir: string): void {
    if (out.length >= maxFiles) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (out.length >= maxFiles) break;
      const abs = path.join(dir, entry.name);
      assertInProject(projectPath, abs);
      if (entry.isDirectory()) {
        if (!shouldSkipDir(entry.name)) visit(abs);
      } else {
        out.push(abs);
      }
    }
  }

  visit(projectPath);
  return out;
}

export function loadSourceFiles(projectPath: string, maxFiles = 3000): SourceFile[] {
  const files = walkFiles(projectPath, maxFiles);
  const src: SourceFile[] = [];
  for (const p of files) {
    const ext = path.extname(p).toLowerCase();
    if (!TEXT_EXT.has(ext)) continue;
    try {
      const raw = fs.readFileSync(p, "utf8");
      const rel = path.relative(projectPath, p);
      src.push({
        path: p,
        relPath: rel,
        ext,
        content: raw,
        lines: raw.split(/\r?\n/).length
      });
    } catch {
      // ignore unreadable file
    }
  }
  return src;
}

export function readPackageJson(projectPath: string): Record<string, unknown> | null {
  const pkgPath = path.join(projectPath, "package.json");
  if (!fs.existsSync(pkgPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(pkgPath, "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}
