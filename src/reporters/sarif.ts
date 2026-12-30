import type { VerificationReport } from "../types.js";

export function renderSarifReport(report: VerificationReport): Record<string, unknown> {
  const results = report.results
    .filter((r) => r.status === "contradicted" || r.status === "warning")
    .map((r) => ({
      ruleId: `VG-${r.dimension.toUpperCase()}`,
      level: r.status === "contradicted" ? "error" : "warning",
      message: { text: `${r.claim}: ${r.message}` },
      locations: [
        {
          physicalLocation: {
            artifactLocation: { uri: report.reportSource },
            region: { startLine: 1 },
          },
        },
      ],
      properties: {
        dimension: r.dimension,
        status: r.status,
        evidence: r.evidence ?? {},
      },
    }));

  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "VulnGate",
            version: report.toolVersion,
            informationUri: "https://github.com/liuhaolin07/vulngate",
          },
        },
        results,
      },
    ],
  };
}
