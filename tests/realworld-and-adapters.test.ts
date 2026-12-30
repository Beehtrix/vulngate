import { describe, expect, it } from "vitest";
import { extractClaimsFromMarkdown } from "../src/extractor/markdown-extractor.js";
import { JavaAdapter } from "../src/languages/java.js";
import { RustAdapter } from "../src/languages/rust.js";
import { CargoGoModLockfileAdapter } from "../src/lockfiles/cargo-gomod.js";

describe("Real-world advisory extraction regressions (Hono/Axios-inspired)", () => {
  it("does not misclassify plain English words after 'handler' or 'function' as symbols", () => {
    const md =
      "A HEAD request leaves handlers that keep running after the handler returns. `validator('json')` and `stream.onAbort()` are affected.";
    const claims = extractClaimsFromMarkdown(md);
    expect(claims.symbols).toContain("validator");
    expect(claims.symbols).toContain("stream.onAbort");
    expect(claims.symbols).not.toContain("that");
    expect(claims.symbols).not.toContain("returns");
    expect(claims.symbols).not.toContain("running");
  });

  it("ignores URL/IP slash fragments and Web API globals like XMLHttpRequest.open", () => {
    const md =
      "When baseURL is `/` and payload is `\\t/evil.example` or `8000/127.0.0.1`, `XMLHttpRequest.open()` sends to another host while `lib/helpers/combineURLs.js` joins `axios@1.8.0.`.";
    const claims = extractClaimsFromMarkdown(md);
    expect(claims.filePaths).toEqual(["lib/helpers/combineURLs.js"]);
    expect(claims.symbols).not.toContain("XMLHttpRequest.open");
    expect(claims.dependencies.map((d) => d.raw)).toContain("axios@1.8.0");
  });

  it("extracts GitHub blob permalinks, stack traces, and diff blocks accurately", () => {
    const md = `
See https://github.com/org/repo/blob/main/src/auth/jwt.ts#L12-L24 and stack trace:
    at verifyToken (src/auth/jwt.ts:18:9)
  File "app/routes.py", line 44, in handle_login

\`\`\`diff
--- a/src/auth/jwt.ts
+++ b/src/auth/jwt.ts
@@ -12,3 +12,4 @@
-export function verifyToken(t: string) { return decode(t); }
+export function verifyToken(t: string) { return verify(t, SECRET); }
\`\`\`
`;
    const claims = extractClaimsFromMarkdown(md);
    expect(claims.filePaths).toContain("src/auth/jwt.ts");
    expect(claims.filePaths).toContain("app/routes.py");
    expect(claims.symbols).toContain("verifyToken");
    expect(claims.symbols).toContain("handle_login");
    expect(claims.lineRefs.some((r) => r.path === "src/auth/jwt.ts" && r.startLine === 12 && r.endLine === 24)).toBe(true);
    expect(claims.snippets).toHaveLength(1);
    expect(claims.snippets[0]?.code).toContain("decode(t)");
    expect(claims.snippets[0]?.code).not.toContain("verify(t, SECRET)");
  });
});

describe("Rust, Java, Cargo, and go.mod adapters", () => {
  it("extracts Rust structs, traits, free functions, and impl methods", () => {
    const src = `
pub struct VaultClient { key: String }
pub trait Signer { fn sign(&self); }
impl VaultClient {
    pub async fn verify_hmac(&self, body: &[u8]) -> bool { true }
}
pub fn parse_header(raw: &str) -> &str { raw }
`;
    const syms = new RustAdapter().extractSymbols(src, "src/vault.rs").map((s) => s.qualifiedName);
    expect(syms).toContain("VaultClient");
    expect(syms).toContain("Signer");
    expect(syms).toContain("VaultClient.verify_hmac");
    expect(syms).toContain("parse_header");
  });

  it("extracts Java classes, interfaces, and methods", () => {
    const src = `
public class ZipExtractor {
    public void extractSafe(String path) {
        if (path == null) return;
    }
}
`;
    const syms = new JavaAdapter().extractSymbols(src, "src/ZipExtractor.java").map((s) => s.qualifiedName);
    expect(syms).toContain("ZipExtractor");
    expect(syms).toContain("ZipExtractor.extractSafe");
  });

  it("parses Cargo.lock, Cargo.toml, and go.mod dependencies", () => {
    const adapter = new CargoGoModLockfileAdapter();
    const cargoLock = `[[package]]\nname = "serde_json"\nversion = "1.0.140"\n`;
    const goMod = `module example.com/app\n\nrequire (\n\tgithub.com/gin-gonic/gin v1.10.0\n)\n`;
    expect(adapter.parse(cargoLock, "Cargo.lock")[0]).toMatchObject({ name: "serde_json", version: "1.0.140" });
    expect(adapter.parse(goMod, "go.mod")[0]).toMatchObject({ name: "github.com/gin-gonic/gin", version: "1.10.0" });
  });
});
