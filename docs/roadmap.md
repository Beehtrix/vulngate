# VulnGate Roadmap & `good first issue` Backlog

VulnGate is structured around clean plugin interfaces (`LanguageAdapter`, `LockfileAdapter`, and benchmark fixtures) so community contributors can expand language and ecosystem coverage independently.

## Upcoming Milestones

- **v0.1 (Current)** — 6-dimension deterministic fact-checking engine, JS/TS (TypeScript Compiler API) + Python + Go AST adapters, npm/pnpm/Python lockfile verifiers, `SECURITY.md` out-of-scope parser, Markdown/CLI/JSON/SARIF reporters, native Node 20 GitHub Action (`action.yml`).
- **v0.2 (Target: Jan 2027)** — Rust / Java / C / C++ / PHP language adapters, Cargo / Go / Maven / Composer lockfile adapters, expanded anonymized real-CVE vs AI-slop public benchmark.
- **v0.3 (Target: Feb 2027)** — Optional sandboxed PoC reproducer runner, Gitee / GitCode webhook adapters, npm publish & GitHub Marketplace listing.

## Starter `good first issue` Tasks for Contributors

1. `[Language] Add Rust AST symbol adapter (.rs: fn, struct, enum, trait, impl methods)` (`src/languages/rust.ts`)
2. `[Language] Add Java AST symbol adapter (.java: class, interface, method declarations)` (`src/languages/java.ts`)
3. `[Language] Add C/C++ symbol adapter (.c, .h, .cpp, .hpp)` (`src/languages/c-cpp.ts`)
4. `[Language] Add PHP symbol adapter (.php: class, function, method)` (`src/languages/php.ts`)
5. `[Lockfile] Add Cargo.toml & Cargo.lock dependency adapter` (`src/lockfiles/cargo.ts`)
6. `[Lockfile] Add go.mod & go.sum dependency adapter` (`src/lockfiles/gomod.ts`)
7. `[Lockfile] Add Maven pom.xml / Gradle build.gradle dependency adapter` (`src/lockfiles/maven.ts`)
8. `[Benchmark] Add anonymized public real-CVE & AI-slop test fixtures to verify 0% false-reject rate` (`benchmark/`)
