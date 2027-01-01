import type { LanguageAdapter, SymbolInfo } from "../types.js";

const SWIFT_TYPE_RE =
  /^\s*(?:@[A-Za-z_][A-Za-z0-9_]*(?:\([^)]*\))?\s+)*(?:(?:public|private|fileprivate|internal|open|package|final|indirect|nonisolated|distributed|isolated)\s+)*(class|struct|actor|enum|protocol|extension)\s+(?!(?:func|var|let|subscript|init|deinit|static|final|override|private|public|internal|open|fileprivate)\b)([A-Za-z_][A-Za-z0-9_]*)/;
const SWIFT_FUNC_RE =
  /^\s*(?:@[A-Za-z_][A-Za-z0-9_]*(?:\([^)]*\))?\s+)*(?:(?:public|private|fileprivate|internal|open|package|static|class|final|override|mutating|nonmutating|convenience|required|nonisolated|distributed|isolated|dynamic)\s+)*func\s+(?:`([^`]+)`|([A-Za-z_][A-Za-z0-9_]*))/;

interface ScanState {
  blockDepth: number;
  inMultilineString: boolean;
}

/** Removes comments and string literals from one line, keeping code and brace characters. */
function cleanLine(raw: string, state: ScanState): string {
  let out = "";
  let i = 0;
  while (i < raw.length) {
    if (state.inMultilineString) {
      if (raw.startsWith('"""', i)) {
        state.inMultilineString = false;
        i += 3;
      } else {
        i++;
      }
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
    const next = raw[i + 1];
    if (ch === "/" && next === "/") break;
    if (ch === "/" && next === "*") {
      state.blockDepth++;
      i += 2;
      continue;
    }
    if (ch === '"') {
      if (raw.startsWith('"""', i)) {
        state.inMultilineString = true;
        i += 3;
        continue;
      }
      i++;
      while (i < raw.length) {
        if (raw[i] === "\\") {
          i += 2;
          continue;
        }
        if (raw[i] === '"') {
          i++;
          break;
        }
        i++;
      }
      out += " ";
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function countBraceDelta(line: string): number {
  let delta = 0;
  for (const ch of line) {
    if (ch === "{") delta++;
    else if (ch === "}") delta--;
  }
  return delta;
}

/**
 * Lightweight zero-native-dependency Swift symbol adapter (`.swift`).
 * Extracts classes, structs, actors, enums, protocols, and functions/methods
 * (including `extension` members), skipping nested block comments and string literals.
 */
export class SwiftAdapter implements LanguageAdapter {
  readonly name = "swift";
  readonly extensions = [".swift"] as const;

  extractSymbols(content: string, relativePath: string): SymbolInfo[] {
    const lines = content.split(/\r?\n/);
    const symbols: SymbolInfo[] = [];
    const typeStack: Array<{ name: string; depth: number; opened: boolean }> = [];
    const state: ScanState = { blockDepth: 0, inMultilineString: false };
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

      braceDepth += countBraceDelta(cleaned);
      for (const entry of typeStack) {
        if (!entry.opened && braceDepth >= entry.depth) entry.opened = true;
      }
      while (typeStack.length > 0) {
        const top = typeStack[typeStack.length - 1]!;
        if (top.opened && braceDepth < top.depth) typeStack.pop();
        else break;
      }
    }

    return symbols;
  }
}
