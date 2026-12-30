import type { ClaimStatus, VerificationReport } from "../types.js";

const LABEL: Record<ClaimStatus, string> = {
  verified: "[PASS]",
  contradicted: "[FAIL]",
  warning: "[WARN]",
  unverified: "[INFO]",
};

export function renderTerminalReport(report: VerificationReport): string {
  const { summary } = report;
  const lines: string[] = [
    `VulnGate v${report.toolVersion} — Deterministic Vulnerability Report Fact-Checker`,
    `  Repository : ${report.repoPath}`,
    `  Report     : ${report.reportSource}`,
    `  Indexed    : ${report.indexedFiles} files | ${report.indexedSymbols} AST symbols | ${report.indexedDependencies} dependencies`,
    `  Verdict    : ${summary.verified} verified, ${summary.contradicted} contradicted, ${summary.warnings} warnings, ${summary.unverified} unverified (${summary.triageHint})`,
    "",
  ];

  if (report.results.length === 0) {
    lines.push("  No checkable factual claims (paths, symbols, code blocks, or versions) extracted.");
  } else {
    for (const r of report.results) {
      lines.push(`  ${LABEL[r.status]} (${r.dimension}) ${r.claim}`);
      lines.push(`         ${r.message}`);
    }
  }

  return lines.join("\n");
}
