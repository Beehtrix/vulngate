# VulnGate Benchmark Suite

VulnGate is evaluated against paired realistic **valid security reports** and **AI-hallucinated ("slop") reports** over synthetic multi-language repositories.

## Core Invariant

- **0% False Reject on Valid Reports**: A grounded vulnerability report pointing to real files, real AST symbols, matching code snippets, and matching lockfile versions must trigger **0 factual contradictions**.
- **High Contradiction Recall on AI Slop Reports**: Reports fabricating non-existent files, hallucinated function names, mismatched snippets, outdated package versions, or out-of-scope test paths are flagged cleanly with objective evidence.

Run the benchmark suite via:

```bash
npm test
```
