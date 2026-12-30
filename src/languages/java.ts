import type { LanguageAdapter, SymbolInfo } from "../types.js";

const JAVA_TYPE_RE =
  /^\s*(?:(?:public|protected|private|abstract|final|static|sealed|non-sealed)\s+)*(class|interface|enum|record)\s+([A-Za-z_][A-Za-z0-9_]*)\b/;
const JAVA_METHOD_RE =
  /^\s*(?:(?:public|protected|private|static|final|synchronized|abstract|native|default)\s+)+(?:<[^>]+>\s+)?[A-Za-z_][A-Za-z0-9_<>,[\]\s?]*\s+([A-Za-z_][A-Za-z0-9_]*)\s*\([^;]*$/;

const CONTROL_WORDS = new Set(["if", "for", "while", "switch", "catch", "return", "throw", "new", "synchronized"]);

export class JavaAdapter implements LanguageAdapter {
  readonly name = "java";
  readonly extensions = [".java"] as const;

  extractSymbols(content: string, relativePath: string): SymbolInfo[] {
    const lines = content.split(/\r?\n/);
    const symbols: SymbolInfo[] = [];
    let inBlockComment = false;
    let currentClass: string | null = null;

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i] ?? "";
      const trimmed = raw.trim();
      const lineNo = i + 1;

      if (inBlockComment) {
        if (trimmed.includes("*/")) inBlockComment = false;
        continue;
      }
      if (trimmed.startsWith("/*")) {
        if (!trimmed.includes("*/")) inBlockComment = true;
        continue;
      }
      if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("@")) continue;

      const typeMatch = raw.match(JAVA_TYPE_RE);
      if (typeMatch) {
        const kw = typeMatch[1]!;
        const name = typeMatch[2]!;
        currentClass = name;
        symbols.push({
          name,
          qualifiedName: name,
          kind: kw === "interface" ? "interface" : "class",
          filePath: relativePath,
          startLine: lineNo,
          endLine: lineNo,
        });
        continue;
      }

      const methodMatch = raw.match(JAVA_METHOD_RE);
      if (methodMatch) {
        const name = methodMatch[1]!;
        if (CONTROL_WORDS.has(name)) continue;
        symbols.push({
          name,
          qualifiedName: currentClass ? `${currentClass}.${name}` : name,
          kind: "method",
          filePath: relativePath,
          startLine: lineNo,
          endLine: lineNo,
        });
      }
    }

    return symbols;
  }
}
