import type { DependencyClaim, ExtractedClaims, LineClaim, SnippetClaim } from "../types.js";

const FENCED_BLOCK_RE = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
const FILE_LINE_RE =
  /(?<![A-Za-z0-9_/@.-])([A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.\-[\]]+)+\.[A-Za-z0-9]{1,8})(?:(?::|#L)(\d+)(?:(?:-|-#L)(\d+))?)?/g;
const ROOT_FILE_RE =
  /`([A-Za-z0-9_.-]+\.(?:ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|c|cpp|h|hpp|php|rb|json|ya?ml|toml|md))(?::(\d+)(?:-(\d+))?)?`/g;
const BACKTICK_SYMBOL_RE = /`([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)?)\(\)`/g;
const PROSE_FUNC_RE =
  /\b(?:function|method|handler|class|endpoint|symbol)\s+`?([A-Za-z_][A-Za-z0-9_]{2,}(?:\.[A-Za-z_][A-Za-z0-9_]{2,})?)(?:\(\))?`?/gi;
const PKG_AT_VER_RE =
  /(?:`|(?<![A-Za-z0-9_./-]))((?:@[a-z0-9][a-z0-9._-]*\/)?[a-z][a-z0-9._-]{1,60})@v?(\d+\.\d+(?:\.\d+)?(?:-[A-Za-z0-9.-]+)?)(?:`|(?![A-Za-z0-9_.-]))/g;
const PKG_WORD_VER_RE =
  /\b(?:package|dependency|library|module)\s+`?((?:@[a-z0-9][a-z0-9._-]*\/)?[a-z][a-z0-9._-]{1,50})`?\s+(?:version|v)\s*`?v?(\d+\.\d+(?:\.\d+)?(?:-[A-Za-z0-9.-]+)?)`?/gi;
const CVE_RE = /\bCVE-\d{4}-\d{4,7}\b/gi;
const CWE_RE = /\bCWE-\d{1,4}\b/gi;

const IGNORED_PATH_PREFIXES = ["http://", "https://", "mailto:"];
const IGNORED_SYMBOL_WORDS = new Set([
  "main",
  "init",
  "test",
  "true",
  "false",
  "null",
  "none",
  "return",
  "import",
  "export",
  "async",
  "await",
  "const",
  "print",
  "console",
  "require",
  "curl",
  "bash",
  "sh",
  "node",
  "python",
  "npm",
  "pip",
  "git",
  // Common language builtins & stdlib sinks frequently cited in valid security reports
  "eval",
  "exec",
  "execsync",
  "execfile",
  "spawn",
  "spawnsync",
  "system",
  "popen",
  "open",
  "read",
  "write",
  "fetch",
  "loads",
  "dumps",
  "parse",
  "stringify",
  "join",
  "resolve",
  "decode",
  "encode",
  "format",
  "sprintf",
  "printf",
  "strcpy",
  "memcpy",
  "malloc",
  "free",
  "query",
  "send",
  "redirect",
]);

function normalizePath(raw: string): string {
  return raw.replace(/\\/g, "/").replace(/^\.\//, "");
}

function looksLikeUrl(fullText: string, index: number): boolean {
  const prefix = fullText.slice(Math.max(0, index - 10), index).toLowerCase();
  return IGNORED_PATH_PREFIXES.some((p) => prefix.includes(p)) || prefix.endsWith("://");
}

function looksLikeCodeLine(code: string): boolean {
  const trimmed = code.trim();
  if (trimmed.length < 16) return false;
  return /[{};()=>[\]=:]/.test(trimmed) || /\b(def|class|function|const|let|var|func|return|import|if|for)\b/.test(trimmed);
}

export function extractClaimsFromMarkdown(markdown: string): ExtractedClaims {
  const filePaths = new Set<string>();
  const lineRefs: LineClaim[] = [];
  const lineRefKeys = new Set<string>();
  const symbols = new Set<string>();
  const snippets: SnippetClaim[] = [];
  const dependencies: DependencyClaim[] = [];
  const depKeys = new Set<string>();
  const cveIds = new Set<string>();
  const cweIds = new Set<string>();

  // 1. Extract fenced code blocks first so regexes don't misparse code snippets as prose paths.
  const proseSegments: { text: string; offset: number }[] = [];
  let cursor = 0;
  let lastPathMention: string | undefined;
  let lastLineMention: number | undefined;

  for (const match of markdown.matchAll(FENCED_BLOCK_RE)) {
    const startIdx = match.index ?? 0;
    const before = markdown.slice(cursor, startIdx);
    proseSegments.push({ text: before, offset: cursor });

    // Look for nearest path:line mention in the 240 chars right before this fenced block.
    const nearBefore = before.slice(-240);
    let nearPath: string | undefined;
    let nearLine: number | undefined;
    for (const pm of nearBefore.matchAll(FILE_LINE_RE)) {
      if (!looksLikeUrl(nearBefore, pm.index ?? 0)) {
        nearPath = normalizePath(pm[1]!);
        nearLine = pm[2] ? Number.parseInt(pm[2], 10) : undefined;
      }
    }
    if (nearPath) {
      lastPathMention = nearPath;
      lastLineMention = nearLine;
    }

    const lang = (match[1] ?? "").trim().toLowerCase() || undefined;
    const code = (match[2] ?? "").trim();
    const isShellBlock = lang === "bash" || lang === "sh" || lang === "shell" || lang === "console" || lang === "powershell";
    if (!isShellBlock && looksLikeCodeLine(code)) {
      snippets.push({
        language: lang,
        code,
        associatedPath: nearPath ?? lastPathMention,
        associatedStartLine: nearLine ?? lastLineMention,
      });
    }

    cursor = startIdx + match[0].length;
  }
  proseSegments.push({ text: markdown.slice(cursor), offset: cursor });
  const prose = proseSegments.map((s) => s.text).join("\n");

  // 2. File paths & line numbers in prose
  for (const m of prose.matchAll(FILE_LINE_RE)) {
    const idx = m.index ?? 0;
    if (looksLikeUrl(prose, idx)) continue;
    const p = normalizePath(m[1]!);
    // Filter out obvious domain-like strings such as example.com/foo.html?
    if (/^(?:www\.|github\.com|gitlab\.com|npmjs\.com|pypi\.org|localhost)/i.test(p)) continue;
    filePaths.add(p);
    if (m[2]) {
      const startLine = Number.parseInt(m[2], 10);
      const endLine = m[3] ? Number.parseInt(m[3], 10) : undefined;
      const key = `${p}:${startLine}-${endLine ?? ""}`;
      if (!lineRefKeys.has(key)) {
        lineRefKeys.add(key);
        lineRefs.push({ path: p, startLine, endLine });
      }
    }
  }

  for (const m of prose.matchAll(ROOT_FILE_RE)) {
    const p = normalizePath(m[1]!);
    filePaths.add(p);
    if (m[2]) {
      const startLine = Number.parseInt(m[2], 10);
      const endLine = m[3] ? Number.parseInt(m[3], 10) : undefined;
      const key = `${p}:${startLine}-${endLine ?? ""}`;
      if (!lineRefKeys.has(key)) {
        lineRefKeys.add(key);
        lineRefs.push({ path: p, startLine, endLine });
      }
    }
  }

  // 3. Symbol claims (backtick `foo()` or "function `bar`")
  for (const m of prose.matchAll(BACKTICK_SYMBOL_RE)) {
    const sym = m[1]!;
    if (!IGNORED_SYMBOL_WORDS.has(sym.toLowerCase()) && sym.length >= 3) {
      symbols.add(sym);
    }
  }
  for (const m of prose.matchAll(PROSE_FUNC_RE)) {
    const sym = m[1]!;
    if (!IGNORED_SYMBOL_WORDS.has(sym.toLowerCase()) && sym.length >= 3) {
      symbols.add(sym);
    }
  }

  // 4. Dependency version claims (pkg@1.2.3 or "package foo version 1.2.3")
  for (const m of prose.matchAll(PKG_AT_VER_RE)) {
    const name = m[1]!;
    const ver = m[2]!;
    // Avoid emails like user@1.2.3
    const key = `${name.toLowerCase()}@${ver}`;
    if (!depKeys.has(key)) {
      depKeys.add(key);
      dependencies.push({ name, claimedVersion: ver, raw: `${name}@${ver}` });
    }
  }
  for (const m of prose.matchAll(PKG_WORD_VER_RE)) {
    const name = m[1]!;
    const ver = m[2]!;
    const key = `${name.toLowerCase()}@${ver}`;
    if (!depKeys.has(key)) {
      depKeys.add(key);
      dependencies.push({ name, claimedVersion: ver, raw: `${name}@${ver}` });
    }
  }

  // 5. CVE & CWE mentions
  for (const m of markdown.matchAll(CVE_RE)) cveIds.add(m[0].toUpperCase());
  for (const m of markdown.matchAll(CWE_RE)) cweIds.add(m[0].toUpperCase());

  return {
    filePaths: [...filePaths],
    lineRefs,
    symbols: [...symbols],
    snippets,
    dependencies,
    cveIds: [...cveIds],
    cweIds: [...cweIds],
  };
}
