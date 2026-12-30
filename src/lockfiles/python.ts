import type { LockfileAdapter, LockfileDependency } from "../types.js";

const REQ_LINE_RE = /^\s*([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]+\])?\s*(?:==|>=|<=|~=|!=)\s*([0-9][A-Za-z0-9._-]*)/;
const PYPROJECT_DEP_RE = /["']([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]+\])?\s*(?:==|>=|<=|~=|!=)\s*([0-9][A-Za-z0-9._-]*)[^"']*["']/g;
const UV_PKG_BLOCK_RE = /\[\[package\]\]\s*\r?\nname\s*=\s*"([^"]+)"\s*\r?\nversion\s*=\s*"([^"]+)"/g;

export class PythonLockfileAdapter implements LockfileAdapter {
  readonly name = "python";
  readonly filenames = ["requirements.txt", "pyproject.toml", "uv.lock", "poetry.lock"] as const;

  parse(content: string, relativePath: string): LockfileDependency[] {
    const out: LockfileDependency[] = [];
    const base = relativePath.split("/").pop()?.toLowerCase() ?? "";

    if (base === "requirements.txt") {
      for (const line of content.split(/\r?\n/)) {
        const stripped = line.split("#")[0]?.trim() ?? "";
        if (!stripped || stripped.startsWith("-")) continue;
        const m = stripped.match(REQ_LINE_RE);
        if (m) {
          out.push({
            name: m[1]!,
            version: m[2]!,
            sourceFile: relativePath,
            ecosystem: "python",
          });
        }
      }
      return out;
    }

    if (base === "pyproject.toml") {
      for (const m of content.matchAll(PYPROJECT_DEP_RE)) {
        out.push({
          name: m[1]!,
          version: m[2]!,
          sourceFile: relativePath,
          ecosystem: "python",
        });
      }
      return out;
    }

    if (base === "uv.lock" || base === "poetry.lock") {
      for (const m of content.matchAll(UV_PKG_BLOCK_RE)) {
        out.push({
          name: m[1]!,
          version: m[2]!,
          sourceFile: relativePath,
          ecosystem: "python",
        });
      }
    }

    return out;
  }
}
