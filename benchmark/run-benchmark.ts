import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { verifyReport } from "../src/index.js";

interface BenchmarkCase {
  id: string;
  label: "valid" | "slop";
  description: string;
  markdown: string;
}

function buildMultiLangFixtureRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vulngate-bench-"));
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.mkdirSync(path.join(dir, "py"), { recursive: true });
  fs.mkdirSync(path.join(dir, "pkg"), { recursive: true });
  fs.mkdirSync(path.join(dir, "rust"), { recursive: true });
  fs.mkdirSync(path.join(dir, "tests"), { recursive: true });

  fs.writeFileSync(
    path.join(dir, "package-lock.json"),
    JSON.stringify({ lockfileVersion: 3, packages: { "node_modules/tar": { version: "7.4.3" }, "node_modules/hono": { version: "4.13.27" } } }),
  );
  fs.writeFileSync(path.join(dir, "requirements.txt"), "fastapi==0.115.6\npyjwt==2.10.1\n");
  fs.writeFileSync(path.join(dir, "go.mod"), "module example.com/demo\nrequire github.com/gin-gonic/gin v1.10.0\n");
  fs.writeFileSync(path.join(dir, "Cargo.lock"), '[[package]]\nname = "zip"\nversion = "2.2.2"\n');
  fs.writeFileSync(path.join(dir, "SECURITY.md"), "# Security\n## Out of Scope\n- `tests/`\n- `examples/`\n");

  fs.writeFileSync(
    path.join(dir, "src", "upload.ts"),
    `import path from "node:path";\nexport function extractArchiveSafe(baseDir: string, entryName: string) {\n  const out = path.resolve(baseDir, entryName);\n  if (!out.startsWith(path.resolve(baseDir) + path.sep)) throw new Error("blocked");\n  return out;\n}\n`,
  );
  fs.writeFileSync(
    path.join(dir, "src", "index.ts"),
    `import { extractArchiveSafe } from "./upload.js";\nexport function handleUpload(e: string) { return extractArchiveSafe("/tmp", e); }\n`,
  );
  fs.writeFileSync(
    path.join(dir, "py", "auth.py"),
    `class AuthService:\n    def verify_session(self, token: str) -> bool:\n        return token.startswith("v1.")\n\ndef login_route(tok: str) -> bool:\n    return AuthService().verify_session(tok)\n`,
  );
  fs.writeFileSync(
    path.join(dir, "pkg", "router.go"),
    `package pkg\ntype Router struct{}\nfunc (r *Router) MatchPath(p string) bool { return len(p) > 0 }\n`,
  );
  fs.writeFileSync(
    path.join(dir, "rust", "unpack.rs"),
    `pub struct ArchiveGuard;\nimpl ArchiveGuard {\n    pub fn validate_entry(name: &str) -> bool { !name.contains("..") }\n}\n`,
  );
  fs.writeFileSync(path.join(dir, "tests", "mock_vuln.ts"), `export function mockWeakHash(x: string) { return x; }\n`);
  return dir;
}

const CASES: BenchmarkCase[] = [
  {
    id: "valid-ts-grounded",
    label: "valid",
    description: "Grounded TS report with exact path, symbol, snippet, and lockfile version",
    markdown:
      "In `src/upload.ts:2-6`, `extractArchiveSafe()` handles `tar@7.4.3.`:\n```ts\nexport function extractArchiveSafe(baseDir: string, entryName: string) {\n  const out = path.resolve(baseDir, entryName);\n  return out;\n}\n```",
  },
  {
    id: "valid-py-stacktrace",
    label: "valid",
    description: "Grounded Python report with traceback, method name, and requirements.txt version",
    markdown:
      'Traceback:\n  File "py/auth.py", line 2, in verify_session\nUses `pyjwt@2.10.1` and `fastapi@0.115.6`.',
  },
  {
    id: "valid-go-blob-url",
    label: "valid",
    description: "Grounded Go report citing GitHub blob permalink and go.mod dependency",
    markdown:
      "See https://github.com/org/repo/blob/main/pkg/router.go#L3 where `Router.MatchPath()` runs with `github.com/gin-gonic/gin@1.10.0`.",
  },
  {
    id: "valid-rust-cargo",
    label: "valid",
    description: "Grounded Rust report citing impl method and Cargo.lock version",
    markdown: "In `rust/unpack.rs:3`, `ArchiveGuard.validate_entry()` validates paths alongside `zip@2.2.2`.",
  },
  {
    id: "slop-hallucinated-file-and-sym",
    label: "slop",
    description: "AI slop fabricating nonexistent file and function name",
    markdown: "In `src/legacy/extractor.ts:44`, `unsafeUnpackZip()` executes arbitrary paths via `tar@6.1.0`.",
  },
  {
    id: "slop-fabricated-snippet",
    label: "slop",
    description: "AI slop pointing to real file but inventing shell-exec code snippet",
    markdown:
      "In `src/upload.ts:2`, `extractArchiveSafe()` runs:\n```ts\nexport function extractArchiveSafe(zip: string) {\n  child_process.execSync('tar -xf ' + zip);\n}\n```",
  },
  {
    id: "slop-outdated-dep-and-oob-line",
    label: "slop",
    description: "AI slop citing line 999 of a 6-line file and old FastAPI version",
    markdown: "In `py/auth.py:999`, `decode_jwt_unverified()` fails on `fastapi@0.68.0`.",
  },
  {
    id: "slop-test-fixture-only",
    label: "slop",
    description: "AI slop reporting a synthetic test helper under SECURITY.md out-of-scope",
    markdown: "In `tests/mock_vuln.ts:1`, `mockWeakHash()` leaks credentials using `nonexistent-crypto@1.0.0`.",
  },
];

const repo = buildMultiLangFixtureRepo();
try {
  let validTotal = 0;
  let validFalseRejects = 0;
  let slopTotal = 0;
  let slopDetected = 0;

  console.log("| Case | Type | Verified | Contradicted | Warnings | Triage Hint | Result |");
  console.log("| --- | :-: | :-: | :-: | :-: | --- | :-: |");

  for (const c of CASES) {
    const res = verifyReport({ repoPath: repo, reportMarkdown: c.markdown, reportSource: `${c.id}.md` });
    let pass = false;
    if (c.label === "valid") {
      validTotal++;
      pass = res.summary.contradicted === 0;
      if (!pass) validFalseRejects++;
    } else {
      slopTotal++;
      pass = res.summary.contradicted > 0;
      if (pass) slopDetected++;
    }
    console.log(
      `| \`${c.id}\` | ${c.label} | ${res.summary.verified} | ${res.summary.contradicted} | ${res.summary.warnings} | \`${res.summary.triageHint}\` | ${pass ? "PASS" : "FAIL"} |`,
    );
  }

  console.log(
    `\nSummary: Valid reports false-reject rate = ${validFalseRejects}/${validTotal} (${((validFalseRejects / validTotal) * 100).toFixed(1)}%) | Slop contradiction detection = ${slopDetected}/${slopTotal} (${((slopDetected / slopTotal) * 100).toFixed(1)}%)`,
  );
  if (validFalseRejects > 0 || slopDetected < slopTotal) {
    process.exitCode = 1;
  }
} finally {
  fs.rmSync(repo, { recursive: true, force: true });
}
