# VulnGate Roadmap & `good first issue` Backlog

VulnGate is structured around clean plugin interfaces (`LanguageAdapter`, `LockfileAdapter`, and benchmark fixtures) so community contributors can expand language and ecosystem coverage independently.

## Upcoming Milestones

- **v0.1 (Current)** — 6-dimension deterministic fact-checking engine, JS/TS (TypeScript Compiler API) + Python + Go + Rust + Java AST adapters, npm/pnpm/Python/Cargo/go.mod lockfile verifiers, GitHub blob permalink & stack-trace & diff extraction, `SECURITY.md` out-of-scope parser, Markdown/CLI/JSON/SARIF reporters, native Node 20 GitHub Action (`action.yml`), reproducible multi-language benchmark (`npm run bench`).
- **v0.2 (Target: Jan 2027)** — C/C++ / PHP / Ruby / C# language adapters, Maven / Gradle / Composer / NuGet lockfile adapters, expanded anonymized real-CVE vs AI-slop public benchmark.
- **v0.3 (Target: Feb 2027)** — Optional sandboxed PoC reproducer runner, Gitee / GitCode webhook adapters, npm publish & GitHub Marketplace listing.

## Starter `good first issue` Tasks for Contributors

1. `[Language] Add C/C++ symbol adapter (.c, .h, .cpp, .hpp)` (`src/languages/c-cpp.ts`)
2. `[Language] Add PHP symbol adapter (.php: class, interface, function, method)` (`src/languages/php.ts`)
3. `[Language] Add Ruby symbol adapter (.rb: class, module, def)` (`src/languages/ruby.ts`)
4. `[Language] Add C# symbol adapter (.cs: class, record, interface, method)` (`src/languages/csharp.ts`)
5. `[Lockfile] Add Maven pom.xml / Gradle build.gradle dependency adapter` (`src/lockfiles/maven.ts`)
6. `[Lockfile] Add PHP composer.json / composer.lock dependency adapter` (`src/lockfiles/composer.ts`)
7. `[Extractor] Add GitHub Advisory / HackerOne / Huntr structured field extractor` (`src/extractor/`)
8. `[Benchmark] Add anonymized public real-CVE & AI-slop test fixtures to keep 0% false-reject rate` (`benchmark/`)
