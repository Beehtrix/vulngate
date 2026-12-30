import type { LockfileAdapter, LockfileDependency } from "../types.js";

const CARGO_LOCK_PKG_RE = /\[\[package\]\]\s*\r?\nname\s*=\s*"([^"]+)"\s*\r?\nversion\s*=\s*"([^"]+)"/g;
const CARGO_TOML_SIMPLE_RE = /^([A-Za-z0-9_-]+)\s*=\s*(?:"[~^>=<]*(\d+\.\d+[^"]*)"|\{[^}]*version\s*=\s*"[~^>=<]*(\d+\.\d+[^"]*)"[^}]*\})/gm;
const GO_MOD_REQ_RE = /^\s*(?:require\s+)?([a-z0-9.-]+\/[A-Za-z0-9._/-]+)\s+v(\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?)/gm;

export class CargoGoModLockfileAdapter implements LockfileAdapter {
  readonly name = "cargo-gomod";
  readonly filenames = ["Cargo.toml", "Cargo.lock", "go.mod"] as const;

  parse(content: string, relativePath: string): LockfileDependency[] {
    const out: LockfileDependency[] = [];
    const base = relativePath.split("/").pop()?.toLowerCase() ?? "";

    if (base === "cargo.lock") {
      for (const m of content.matchAll(CARGO_LOCK_PKG_RE)) {
        out.push({ name: m[1]!, version: m[2]!, sourceFile: relativePath, ecosystem: "cargo" });
      }
      return out;
    }

    if (base === "cargo.toml") {
      const depsSection = content.split(/\[(?:dev-|build-)?dependencies\]/i).slice(1).join("\n");
      for (const m of depsSection.matchAll(CARGO_TOML_SIMPLE_RE)) {
        const ver = m[2] ?? m[3];
        if (ver) {
          out.push({ name: m[1]!, version: ver, sourceFile: relativePath, ecosystem: "cargo" });
        }
      }
      return out;
    }

    if (base === "go.mod") {
      for (const m of content.matchAll(GO_MOD_REQ_RE)) {
        out.push({ name: m[1]!, version: m[2]!, sourceFile: relativePath, ecosystem: "go" });
      }
    }

    return out;
  }
}
