import type { LanguageAdapter, SymbolInfo } from "../types.js";

const SWIFT_TYPE_RE =
  /^\s*(?:@[A-Za-z_][A-Za-z0-9_]*(?:\([^)]*\))?\s+)*(?:(?:public|private|fileprivate|internal|open|package|final|indirect|nonisolated|distributed|isolated)\s+)*(class|struct|actor|enum|protocol|extension)\s+(?!(?:func|var|let|subscript|init|deinit|static|final|override|private|public|internal|open|fileprivate)\b)([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)/;
const SWIFT_FUNC_RE =
  /^\s*(?:@[A-Za-z_][A-Za-z0-9_]*(?:\([^)]*\))?\s+)*(?:(?:public|private|fileprivate|internal|open|package|static|class|final|override|mutating|nonmutating|convenience|required|nonisolated|distributed|isolated|dynamic)\s+)*func\s+(?:`([^`]+)`|([A-Za-z_][A-Za-z0-9_]*))/;

interface ScanState {
  blockDepth: number;
  /** Hash count of the open multiline string literal, or null when outside one. */
  multilineHashes: number | null;
  /** Hash count of the open extended regex literal, or null when outside one. */
  regexHashes: number | null;
}

/** Steps past one escape sequence (including interpolation) starting at `i`. */
function skipEscape(raw: string, i: number, esc: string): number {
  const next = raw[i + esc.length];
  if (next === "(") return skipInterpolation(raw, i + esc.length + 1);
  return i + esc.length + (next === undefined ? 0 : 1);
}

/**
 * Scans a multiline string literal from `start` (just after its opening quotes) to the
 * closing delimiter on the same line. Returns the index after the closing delimiter,
 * or null when the literal continues on the next line.
 */
function scanMultilineFrom(raw: string, start: number, hashes: number): number | null {
  const close = '"""' + "#".repeat(hashes);
  const esc = "\\" + "#".repeat(hashes);
  let i = start;
  while (i < raw.length) {
    if (raw.startsWith(esc, i)) {
      i = skipEscape(raw, i, esc);
      continue;
    }
    if (raw.startsWith(close, i)) return i + close.length;
    i++;
  }
  return null;
}

/**
 * Scans an extended regex literal (`#/ ... /#`) from `start` (just after its opening
 * delimiter) to the closing delimiter on the same line. Returns the index after the
 * closing delimiter, or null when the literal continues on the next line.
 */
function scanRegexFrom(raw: string, start: number, hashes: number): number | null {
  const close = "/" + "#".repeat(hashes);
  let i = start;
  let inClass = false;
  while (i < raw.length) {
    const ch = raw[i]!;
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (inClass) {
      if (ch === "]") inClass = false;
      i++;
      continue;
    }
    if (ch === "[") {
      inClass = true;
      i++;
      continue;
    }
    if (raw.startsWith(close, i)) return i + close.length;
    i++;
  }
  return null;
}

/** Skips a single-line string literal starting at its first quote. */
function skipSingleLineString(raw: string, quote: number, hashes: number): number {
  const close = '"' + "#".repeat(hashes);
  const escape = "\\" + "#".repeat(hashes);
  let i = quote + 1;
  while (i < raw.length) {
    if (raw.startsWith(escape, i)) {
      const next = raw[i + escape.length];
      if (next === "(") {
        i = skipInterpolation(raw, i + escape.length + 1);
        continue;
      }
      i += escape.length + (next === undefined ? 0 : 1);
      continue;
    }
    if (raw.startsWith(close, i)) return i + close.length;
    i++;
  }
  return i;
}

/** Skips the code inside `\( ... )` in a string literal, including nested strings and comments. */
function skipInterpolation(raw: string, start: number): number {
  let depth = 1;
  let i = start;
  while (i < raw.length) {
    const ch = raw[i]!;
    if (ch === "/" && raw[i + 1] === "/") return raw.length;
    if (ch === "/" && raw[i + 1] === "*") {
      const end = raw.indexOf("*/", i + 2);
      if (end === -1) return raw.length;
      i = end + 2;
      continue;
    }
    if (ch === "#") {
      let j = i;
      while (raw[j] === "#") j++;
      const hashes = j - i;
      if (raw[j] === '"') {
        if (raw.startsWith('"""', j)) {
          const end = scanMultilineFrom(raw, j + 3, hashes);
          i = end === null ? raw.length : end;
        } else {
          i = skipSingleLineString(raw, j, hashes);
        }
        continue;
      }
    }
    if (ch === '"') {
      if (raw.startsWith('"""', i)) {
        const end = scanMultilineFrom(raw, i + 3, 0);
        i = end === null ? raw.length : end;
      } else {
        i = skipSingleLineString(raw, i, 0);
      }
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      i++;
      if (depth === 0) return i;
      continue;
    }
    i++;
  }
  return i;
}

/** Removes comments and string literals from one line, keeping code and brace characters. */
function cleanLine(raw: string, state: ScanState): string {
  let out = "";
  let i = 0;
  while (i < raw.length) {
    if (state.multilineHashes !== null) {
      const end = scanMultilineFrom(raw, i, state.multilineHashes);
      if (end === null) return out;
      i = end;
      state.multilineHashes = null;
      out += " ";
      continue;
    }
    if (state.regexHashes !== null) {
      const end = scanRegexFrom(raw, i, state.regexHashes);
      if (end === null) return out;
      i = end;
      state.regexHashes = null;
      out += " ";
      continue;
    }
    if (state.blockDepth > 0) {
      if (raw.startsWith("/*", i)) {
        state.blockDepth++;
        i += 2;
      } else if (raw.startsWith("*/", i)) {
        state.blockDepth--;
        i += 2;
      } else {
        i++;
      }
      continue;
    }
    const ch = raw[i]!;
    if (ch === "/" && raw[i + 1] === "/") break;
    if (ch === "/" && raw[i + 1] === "*") {
      state.blockDepth++;
      i += 2;
      continue;
    }
    if (ch === "#") {
      let j = i;
      while (raw[j] === "#") j++;
      const hashes = j - i;
      if (raw.startsWith('"""', j)) {
        const end = scanMultilineFrom(raw, j + 3, hashes);
        if (end === null) {
          state.multilineHashes = hashes;
          i = raw.length;
        } else {
          i = end;
        }
        out += " ";
        continue;
      }
      if (raw[j] === "/") {
        const end = scanRegexFrom(raw, j + 1, hashes);
        if (end === null) {
          state.regexHashes = hashes;
          i = raw.length;
        } else {
          i = end;
        }
        out += " ";
        continue;
      }
      if (raw[j] === '"') {
        i = skipSingleLineString(raw, j, hashes);
        out += " ";
        continue;
      }
      out += ch;
      i++;
      continue;
    }
    if (ch === '"') {
      if (raw.startsWith('"""', i)) {
        const end = scanMultilineFrom(raw, i + 3, 0);
        if (end === null) {
          state.multilineHashes = 0;
          i = raw.length;
        } else {
          i = end;
        }
        out += " ";
        continue;
      }
      i = skipSingleLineString(raw, i, 0);
      out += " ";
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/**
 * Lightweight zero-native-dependency Swift symbol adapter (`.swift`).
 * Extracts classes, structs, actors, enums, protocols, and functions/methods
 * (including `extension` members), skipping nested block comments, single-line,
 * multiline, raw, and interpolated string literals, and extended regex literals.
 */
export class SwiftAdapter implements LanguageAdapter {
  readonly name = "swift";
  readonly extensions = [".swift"] as const;

  extractSymbols(content: string, relativePath: string): SymbolInfo[] {
    const lines = content.split(/\r?\n/);
    const symbols: SymbolInfo[] = [];
    const typeStack: Array<{ name: string; depth: number; opened: boolean }> = [];
    const state: ScanState = { blockDepth: 0, multilineHashes: null, regexHashes: null };
    let braceDepth = 0;

    for (let i = 0; i < lines.length; i++) {
      const lineNo = i + 1;
      const cleaned = cleanLine(lines[i] ?? "", state);
      const trimmed = cleaned.trim();

      if (trimmed && !trimmed.startsWith("#")) {
        const typeMatch = cleaned.match(SWIFT_TYPE_RE);
        if (typeMatch) {
          const kw = typeMatch[1]!;
          const name = typeMatch[2]!;
          if (kw !== "extension") {
            symbols.push({
              name,
              qualifiedName: name,
              kind: kw === "protocol" ? "interface" : "class",
              filePath: relativePath,
              startLine: lineNo,
              endLine: lineNo,
            });
          }
          typeStack.push({ name, depth: braceDepth + 1, opened: false });
        } else {
          const fnMatch = cleaned.match(SWIFT_FUNC_RE);
          if (fnMatch) {
            const name = fnMatch[1] ?? fnMatch[2]!;
            const owner = typeStack[typeStack.length - 1];
            symbols.push({
              name,
              qualifiedName: owner ? `${owner.name}.${name}` : name,
              kind: owner ? "method" : "function",
              filePath: relativePath,
              startLine: lineNo,
              endLine: lineNo,
            });
          }
        }
      }

      for (const ch of cleaned) {
        if (ch === "{") {
          braceDepth++;
          for (const entry of typeStack) {
            if (!entry.opened && braceDepth >= entry.depth) entry.opened = true;
          }
        } else if (ch === "}") {
          braceDepth--;
          while (typeStack.length > 0) {
            const top = typeStack[typeStack.length - 1]!;
            if (top.opened && braceDepth < top.depth) typeStack.pop();
            else break;
          }
        }
      }
    }

    return symbols;
  }
}
