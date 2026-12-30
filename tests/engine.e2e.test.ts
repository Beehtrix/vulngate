import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { renderMarkdownCard, renderSarifReport, verifyReport } from "../src/index.js";

const tmpDirs: string[] = [];

function createFixtureRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vulngate-fixture-"));
  tmpDirs.push(dir);

  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.mkdirSync(path.join(dir, "tests", "fixtures"), { recursive: true });

  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "demo-app", dependencies: { tar: "^7.4.3", express: "^5.0.0" } }, null, 2),
  );
  fs.writeFileSync(
    path.join(dir, "package-lock.json"),
    JSON.stringify(
      {
        name: "demo-app",
        lockfileVersion: 3,
        packages: {
          "node_modules/tar": { version: "7.4.3" },
          "node_modules/express": { version: "5.0.1" },
        },
      },
      null,
      2,
    ),
  );
  fs.writeFileSync(
    path.join(dir, "SECURITY.md"),
    `# Security Policy\n\n## Out of Scope\n- \`tests/\`\n- \`examples/\`\n`,
  );
  fs.writeFileSync(
    path.join(dir, "src", "upload.ts"),
    `import path from "node:path";

export function extractArchiveSafe(baseDir: string, entryName: string): string {
  const resolved = path.resolve(baseDir, entryName);
  if (!resolved.startsWith(path.resolve(baseDir) + path.sep)) {
    throw new Error("Path traversal blocked");
  }
  return resolved;
}
`,
  );
  fs.writeFileSync(
    path.join(dir, "src", "index.ts"),
    `import { extractArchiveSafe } from "./upload.js";
export function runUpload(entry: string) {
  return extractArchiveSafe("/tmp/uploads", entry);
}
`,
  );
  fs.writeFileSync(
    path.join(dir, "tests", "fixtures", "demo_vuln.ts"),
    `export function syntheticTestHelper(x: string) { return x; }\n`,
  );
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("VulnGate 6-dimension benchmark & e2e verification", () => {
  it("achieves 0 false contradictions on a grounded, valid vulnerability report", () => {
    const repo = createFixtureRepo();
    const validReport = `
# Potential edge case in archive path prefix check (CWE-22)

In \`src/upload.ts:3-9\`, function \`extractArchiveSafe()\` checks \`resolved.startsWith(...)\` alongside \`tar@7.4.3\`.

\`\`\`ts
export function extractArchiveSafe(baseDir: string, entryName: string): string {
  const resolved = path.resolve(baseDir, entryName);
  if (!resolved.startsWith(path.resolve(baseDir) + path.sep)) {
    throw new Error("Path traversal blocked");
  }
  return resolved;
}
\`\`\`
`;

    const res = verifyReport({ repoPath: repo, reportMarkdown: validReport, reportSource: "valid.md" });
    expect(res.summary.contradicted).toBe(0);
    expect(res.summary.verified).toBeGreaterThanOrEqual(4);
    expect(res.summary.triageHint).toBe("looks_grounded");
  });

  it("flags hallucinated file paths, symbols, snippets, outdated deps, and out-of-scope test paths", () => {
    const repo = createFixtureRepo();
    const slopReport = `
# Critical RCE in Legacy Extractor (CWE-22)

In \`src/legacy/unzip.ts:88\` and \`src/upload.ts:4\`, function \`extractArchiveUnsafe()\` executes unvalidated paths using \`tar@6.1.0\`.
Also see \`tests/fixtures/demo_vuln.ts:1\` calling \`syntheticTestHelper()\`.

\`\`\`ts
export function extractArchiveUnsafe(zipStream: any, out: string) {
  execSync("unzip -o " + zipStream + " -d " + out);
}
\`\`\`
`;

    const res = verifyReport({ repoPath: repo, reportMarkdown: slopReport, reportSource: "slop.md" });
    expect(res.summary.triageHint).toBe("high_contradiction_rate");
    expect(res.summary.contradicted).toBeGreaterThanOrEqual(4);
    expect(res.summary.warnings).toBeGreaterThanOrEqual(1);

    const byDim = (dim: string) => res.results.filter((r) => r.dimension === dim);
    expect(byDim("file_path").some((r) => r.status === "contradicted" && r.claim === "src/legacy/unzip.ts")).toBe(true);
    expect(byDim("ast_symbol").some((r) => r.status === "contradicted" && r.claim === "extractArchiveUnsafe")).toBe(true);
    expect(byDim("code_snippet").some((r) => r.status === "contradicted")).toBe(true);
    expect(byDim("dependency_version").some((r) => r.status === "contradicted" && r.claim === "tar@6.1.0")).toBe(true);
    expect(byDim("security_scope").some((r) => r.status === "warning")).toBe(true);

    const mdCard = renderMarkdownCard(res);
    expect(mdCard).toContain("VulnGate Objective Fact-Check Ledger");
    expect(mdCard).toContain("extractArchiveSafe");

    const sarif = renderSarifReport(res) as { version: string; runs: { results: unknown[] }[] };
    expect(sarif.version).toBe("2.1.0");
    expect(sarif.runs[0]!.results.length).toBeGreaterThanOrEqual(4);
  });
});
