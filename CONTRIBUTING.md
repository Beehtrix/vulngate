# Contributing to VulnGate

Thank you for helping protect open-source maintainers from unverified AI-slop vulnerability reports without harming legitimate security researchers!

## Easy Ways to Contribute

1. **Add a Language AST Adapter** (`src/languages/<lang>.ts`):
   - Implement `LanguageAdapter` from `src/types.ts`.
   - Register it in `src/languages/registry.ts`.
   - Add unit tests in `tests/languages.test.ts`.
   - Great starter languages: Rust (`.rs`), Java (`.java`), C/C++ (`.c`, `.h`, `.cpp`), PHP (`.php`), Ruby (`.rb`).
2. **Add a Lockfile Adapter** (`src/lockfiles/<eco>.ts`):
   - Implement `LockfileAdapter` from `src/types.ts`.
   - Register it in `src/lockfiles/registry.ts`.
   - Great starters: `Cargo.lock` / `Cargo.toml`, `go.mod`, `pom.xml`, `composer.lock`.
3. **Expand the Benchmark Suite** (`benchmark/`):
   - Add realistic valid vulnerability reports (must produce **0 false contradictions**!) and realistic hallucinated slop reports to keep our false-reject rate strictly at 0%.

## Development Workflow

```bash
npm install
npm run typecheck
npm run build
npm test
```

Please keep PRs focused, well-tested, and strictly objective in tone.
