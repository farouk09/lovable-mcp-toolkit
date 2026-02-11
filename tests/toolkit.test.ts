import { describe, it, expect } from "vitest";
import { generateBuildUrl, validateBuildPrompt, parseShareUrl } from "../src/analyzers/toolkit.js";

describe("lovable helpers", () => {
  it("generates a build url", () => {
    const out = generateBuildUrl({ prompt: "Build a SaaS dashboard with auth and PostgreSQL." });
    expect(typeof out.url).toBe("string");
    expect(out.url).toContain("autosubmit=true");
  });

  it("validates prompts", () => {
    const out = validateBuildPrompt({ prompt: "short" });
    expect(out.valid).toBe(false);
    expect(Array.isArray(out.warnings)).toBe(true);
  });

  it("parses share URL", () => {
    const out = parseShareUrl({ url: "https://lovable.dev/?autosubmit=true#dGVzdA" });
    expect(out.host).toContain("lovable.dev");
    expect(out.hasAutosubmit).toBe(true);
  });
});
