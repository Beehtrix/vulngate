import fs from "node:fs";
import path from "node:path";
import { verifyReport } from "./engine.js";
import { renderMarkdownCard } from "./reporters/markdown.js";

function getInput(name: string, fallback = ""): string {
  const envKey = `INPUT_${name.toUpperCase().replace(/ /g, "_")}`;
  return (process.env[envKey] ?? fallback).trim();
}

function setOutput(name: string, value: string): void {
  const outFile = process.env.GITHUB_OUTPUT;
  if (!outFile) return;
  fs.appendFileSync(outFile, `${name}<<EOF\n${value}\nEOF\n`, "utf-8");
}

interface IssueEventPayload {
  issue?: {
    number: number;
    body?: string;
    title?: string;
  };
  repository?: {
    full_name: string;
  };
}

async function postIssueComment(repoFullName: string, issueNumber: number, body: string, token: string): Promise<void> {
  const url = `https://api.github.com/repos/${repoFullName}/issues/${issueNumber}/comments`;
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": "vulngate-action",
    },
    body: JSON.stringify({ body }),
  });
  if (!resp.ok) {
    throw new Error(`Failed to post GitHub comment (${resp.status}): ${await resp.text()}`);
  }
}

async function run(): Promise<void> {
  const repoPath = getInput("repo-path", ".");
  const reportPath = getInput("report-path");
  const securityMd = getInput("security-md", "SECURITY.md");
  const shouldComment = getInput("comment-on-issue", "false").toLowerCase() === "true";
  const failOnContradictions = getInput("fail-on-contradictions", "false").toLowerCase() === "true";
  const token = getInput("github-token", process.env.GITHUB_TOKEN ?? "");

  let markdown = "";
  let sourceLabel = "github-issue";
  let eventPayload: IssueEventPayload | null = null;

  if (reportPath) {
    const abs = path.resolve(reportPath);
    markdown = fs.readFileSync(abs, "utf-8");
    sourceLabel = reportPath;
  } else if (process.env.GITHUB_EVENT_PATH && fs.existsSync(process.env.GITHUB_EVENT_PATH)) {
    eventPayload = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, "utf-8")) as IssueEventPayload;
    markdown = `${eventPayload.issue?.title ?? ""}\n\n${eventPayload.issue?.body ?? ""}`;
    sourceLabel = `issue#${eventPayload.issue?.number ?? "unknown"}`;
  } else {
    throw new Error("VulnGate Action requires either `report-path` input or a GitHub issue event payload.");
  }

  const report = verifyReport({
    repoPath,
    reportMarkdown: markdown,
    reportSource: sourceLabel,
    securityMdPath: securityMd,
  });

  const card = renderMarkdownCard(report);
  console.log(card);

  setOutput("verified-count", String(report.summary.verified));
  setOutput("contradicted-count", String(report.summary.contradicted));
  setOutput("warning-count", String(report.summary.warnings));
  setOutput(
    "summary",
    `${report.summary.verified} verified, ${report.summary.contradicted} contradicted, ${report.summary.warnings} warnings`,
  );

  if (shouldComment && token && eventPayload?.issue?.number && eventPayload.repository?.full_name) {
    await postIssueComment(eventPayload.repository.full_name, eventPayload.issue.number, card, token);
  }

  if (failOnContradictions && report.summary.contradicted > 0) {
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error("VulnGate Action error:", err);
  process.exitCode = 1;
});
