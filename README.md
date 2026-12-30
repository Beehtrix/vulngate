# VulnGate

**Deterministic fact-checking gate for incoming vulnerability reports and security advisories — stop AI slop before it wastes maintainer time, zero LLM required.**

[![CI](https://github.com/liuhaolin07/vulngate/actions/workflows/ci.yml/badge.svg)](https://github.com/liuhaolin07/vulngate/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node 20+](https://img.shields.io/badge/node-20%2B-339933.svg)](package.json)

English | [中文简介](#中文简介)

---

## Why VulnGate?

Open-source maintainers are flooded with plausible-looking, LLM-generated ("AI slop") vulnerability reports citing hallucinated functions, mismatched line numbers, outdated dependencies, or test-only fixtures. Maintainers cannot blindly reject reports for fear of missing a real 0-day — yet manual triage takes hours.

**VulnGate** runs **100% locally with zero LLM calls and zero API keys**. Given a repository and an incoming Markdown vulnerability report (GitHub Issue, Security Advisory, or `.md` file), it produces an objective **6-Dimension Fact-Check Ledger** in seconds:

1. **File Paths & Git History** — Verifies every referenced path (including GitHub/GitLab/Gitee `blob` permalinks and JS/Python stack traces) at `HEAD`, checks suffix matches, flags deleted historical paths via `git log`, and suggests closest existing files.
2. **Multi-Language AST Symbols** — Indexes real functions, classes, and methods across **5 languages** (official TypeScript Compiler API for JS/TS/JSX/TSX + Python + Go + Rust + Java) to catch hallucinated APIs while ignoring language builtins and stdlib methods.
3. **Code Snippet Similarity** — Sliding-window identifier-weighted token overlap between quoted report snippets (including `diff` blocks) and actual repository code at `HEAD`.
4. **Lockfile & Dependency Versions** — Verifies `pkg@version` claims against `package.json`, `package-lock.json`, `pnpm-lock.yaml`, `pyproject.toml`, `requirements.txt`, `uv.lock`, `poetry.lock`, `Cargo.toml`, `Cargo.lock`, and `go.mod`.
5. **SECURITY.md & Test Scope** — Parses out-of-scope rules from `SECURITY.md` and flags test/fixture/example/doc paths.
6. **Non-Test Call-Site Reachability Hint** — Flags symbols defined only in test fixtures or with zero non-test references.

VulnGate **never accuses reporters** — it surfaces strictly verifiable facts so maintainers decide in 5 seconds.

---

## Example Output (GitHub Issue / Advisory Card)

```markdown
### 🛡️ VulnGate Objective Fact-Check Ledger

> **Summary:** 1 verified · 4 contradicted · 1 warnings · 0 unverified
> Multiple factual claims contradict the repository at HEAD. Please verify file paths, symbol names, and versions before deep triage.

| Status | Dimension | Claim | Objective Verification |
| :---: | --- | --- | --- |
| ✅ `verified` | `file_path` | `src/upload.ts` | File exists at HEAD: `src/upload.ts`. |
| ❌ `contradicted` | `file_path` | `src/legacy/unzip.ts` | File `src/legacy/unzip.ts` does not exist in the repository. Closest files: `src/upload.ts`. |
| ❌ `contradicted` | `ast_symbol` | `extractArchiveUnsafe` | Symbol `extractArchiveUnsafe` was not found in the repository AST index. Closest symbols: `extractArchiveSafe`. |
| ❌ `contradicted` | `code_snippet` | `snippet#1 (src/upload.ts:12)` | Quoted code does not match `src/upload.ts` at HEAD (max token overlap: 14%). |
| ❌ `contradicted` | `dependency_version` | `tar@6.1.0` | Version mismatch for `tar`: report claims `6.1.0`, repository has `7.4.3 (package-lock.json)`. |
| ⚠️ `warning` | `security_scope` | `tests/fixtures/vuln.ts` | Path `tests/fixtures/vuln.ts` appears to be a test, fixture, example, or documentation file. |
```

---

## Quick Start

### CLI

```bash
git clone https://github.com/liuhaolin07/vulngate.git
cd vulngate
npm install && npm run build

# Verify a Markdown vulnerability report against a repository
node dist/cli.js verify --repo /path/to/repo --report incoming_report.md

# Output a GitHub Markdown comment card, JSON, or SARIF 2.1.0
node dist/cli.js verify --repo . --report report.md --format markdown
node dist/cli.js verify --repo . --report report.md --format sarif --output vulngate.sarif --fail-on-contradictions
```

### GitHub Action (`action.yml`)

```yaml
name: VulnGate Security Report Fact-Check
on:
  issues:
    types: [opened, labeled]

jobs:
  fact-check:
    if: contains(github.event.issue.labels.*.name, 'security')
    runs-on: ubuntu-latest
    permissions:
      contents: read
      issues: write
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: liuhaolin07/vulngate@v0.1.0
        with:
          comment-on-issue: "true"
```

---

## Empirical Evaluation (Local Verification)

Run `npm run bench` to reproduce the multi-language benchmark:

| Suite | Scope | Valid False-Reject Rate | Slop Contradiction Recall | Notes |
| --- | --- | ---: | ---: | --- |
| Multi-language benchmark (`npm run bench`) | TS, Python, Go, Rust + npm/PyPI/Cargo/go.mod (8 cases) | **0/4 (0.0%)** | **4/4 (100.0%)** | Catches fabricated paths, hallucinated symbols, invented snippets, OOB line numbers, and version mismatches |
| Real published `honojs/hono` Security Advisories (`GHSA-fp85-3h2p-83r3`, `GHSA-mw99-gmf7-9h45`, `GHSA-4g8q-x826-x59j`) | Live `honojs/hono` checkout | **0 false contradictions** | N/A | Accurately verifies `validator`, `streamSSE`, `stream`, `stream.onAbort` with 0 English-prose symbol noise |
| Real large repository indexing (`antgroup/YASA-Engine`) | 1,225 files · 6,071 AST symbols · 1,064 deps | 0 false rejects | Verified | Full cold AST + lockfile index completes in ~7.1s locally |

## Contributing (Plug-and-Play Architecture)

VulnGate is structured into clean plugin slots (`src/languages/`, `src/lockfiles/`, `benchmark/`) so contributors can add a new language adapter (`c-cpp.ts`, `php.ts`, `ruby.ts`, `csharp.ts`), lockfile adapter (`maven.ts`, `composer.ts`), or anonymized benchmark report in under 30 minutes. See [CONTRIBUTING.md](CONTRIBUTING.md).

---

## 中文简介

**VulnGate** 是一款面向开源项目维护者与安全响应团队的**零大模型、纯确定性漏洞报告事实核验门禁（CLI + 原生 GitHub Action）**，用于快速识别 AI 幻觉编造的虚假漏洞报告（AI Slop），同时坚持「只摆客观事实、不误杀真白帽」原则。

核心 6 维事实核验：
1. **文件路径与 Git 历史核验**（含最近似路径与历史已删文件提示）
2. **多语言 AST 符号核验**（v0.1 内置官方 TypeScript Compiler API 覆盖 JS/TS/JSX/TSX + Python + Go）
3. **代码片段滑窗 Token 相似度核验**
4. **锁文件依赖版本核验**（npm / pnpm / Python `requirements.txt` / `pyproject.toml` / `uv.lock` / `poetry.lock`）
5. **`SECURITY.md` 排除范围与测试夹具路径核验**
6. **非测试源码引用可达性提示**

欢迎通过 PR 扩展新语言适配器（Rust/Java/C/C++/PHP）、锁文件解析器（Cargo/Go/Maven）及评测集，详见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## License

MIT — see [LICENSE](LICENSE).
