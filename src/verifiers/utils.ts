import { execFileSync } from "node:child_process";

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j]!;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n]!;
}

export function closestMatches(target: string, candidates: Iterable<string>, limit = 3): string[] {
  const lower = target.toLowerCase();
  const scored: { value: string; dist: number }[] = [];
  const seen = new Set<string>();

  for (const cand of candidates) {
    if (seen.has(cand)) continue;
    seen.add(cand);
    const clower = cand.toLowerCase();
    // Fast skip for wildly different lengths
    if (Math.abs(clower.length - lower.length) > Math.max(8, Math.floor(lower.length * 0.8))) {
      continue;
    }
    const dist = levenshtein(lower, clower);
    const maxAllowed = Math.max(3, Math.ceil(Math.max(lower.length, clower.length) * 0.55));
    if (dist <= maxAllowed) {
      scored.push({ value: cand, dist });
    }
  }

  scored.sort((x, y) => x.dist - y.dist || x.value.localeCompare(y.value));
  return scored.slice(0, limit).map((s) => s.value);
}

const BOILERPLATE_KEYWORDS = new Set([
  "export",
  "import",
  "from",
  "default",
  "function",
  "async",
  "await",
  "return",
  "const",
  "let",
  "var",
  "class",
  "interface",
  "type",
  "public",
  "private",
  "protected",
  "static",
  "void",
  "string",
  "number",
  "boolean",
  "any",
  "unknown",
  "null",
  "undefined",
  "true",
  "false",
  "if",
  "else",
  "for",
  "while",
  "try",
  "catch",
  "throw",
  "new",
  "def",
  "self",
  "none",
  "func",
  "fn",
  "pub",
  "struct",
  "impl",
]);

export function tokenizeCode(code: string): string[] {
  const withoutComments = code
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/[^\r\n]*/g, " ")
    .replace(/#[^\r\n]*/g, " ");
  const tokens = withoutComments.match(/[A-Za-z_][A-Za-z0-9_]*|\d+|[=<>!+-/*%&|{}()[\];:,.]/g);
  return tokens ?? [];
}

export function extractSemanticTokens(code: string): string[] {
  const withoutComments = code
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/[^\r\n]*/g, " ")
    .replace(/#[^\r\n]*/g, " ");
  const ids = withoutComments.match(/[A-Za-z_][A-Za-z0-9_]{1,}/g) ?? [];
  return ids.filter((tok) => !BOILERPLATE_KEYWORDS.has(tok.toLowerCase()));
}

/**
 * Compute token-multiset containment similarity (how much of the snippet's tokens appear in target).
 */
export function tokenContainmentSimilarity(snippetTokens: string[], targetTokens: string[]): number {
  if (snippetTokens.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const t of targetTokens) {
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  let matched = 0;
  for (const t of snippetTokens) {
    const c = counts.get(t) ?? 0;
    if (c > 0) {
      matched++;
      counts.set(t, c - 1);
    }
  }
  return Number((matched / snippetTokens.length).toFixed(3));
}

export function checkGitHistoricalPath(repoPath: string, relPath: string): string | null {
  try {
    const out = execFileSync(
      "git",
      ["-C", repoPath, "log", "-n", "1", "--format=%h %cs %s", "--", relPath],
      { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"], timeout: 3000 },
    ).trim();
    return out || null;
  } catch {
    return null;
  }
}

export function isLikelyTestOrFixturePath(relPath: string): boolean {
  const p = relPath.toLowerCase();
  return (
    /(^|\/)(test|tests|__tests__|spec|specs|fixture|fixtures|mock|mocks|example|examples|demo|demos|sample|samples|bench|benchmark|docs)\//.test(
      p,
    ) || /\.(test|spec)\.[a-z0-9]+$/.test(p)
  );
}
