import { describe, expect, it } from "vitest";
import { extractEntitiesFromHtml, extractEntitiesFromJson } from "../src/lovable/account.js";

describe("online entity extraction", () => {
  it("extracts projects/workspaces from JSON", () => {
    const data = {
      user: { id: "u1" },
      workspaces: [{ id: "w_123", name: "Main Workspace", slug: "main-workspace" }],
      projects: [{ id: "p_123", name: "My App", slug: "my-app", workspaceId: "w_123" }]
    };

    const out = extractEntitiesFromJson(data, "test-json");
    expect(out.workspaces.length).toBeGreaterThan(0);
    expect(out.projects.length).toBeGreaterThan(0);
    expect(out.projects[0].slug).toBe("my-app");
  });

  it("extracts entities from links and next data", () => {
    const html = `
      <html>
        <body>
          <a href="/projects/rocket-app">Project</a>
          <a href="/workspace/team-alpha">Workspace</a>
          <script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"projects":[{"id":"p2","name":"Rocket","slug":"rocket-app"}],"workspaces":[{"id":"w2","name":"Team Alpha","slug":"team-alpha"}]}}}</script>
        </body>
      </html>
    `;

    const out = extractEntitiesFromHtml(html, "test-html");
    expect(out.projects.some((p) => p.slug === "rocket-app")).toBe(true);
    expect(out.workspaces.some((w) => w.slug === "team-alpha")).toBe(true);
  });
});
