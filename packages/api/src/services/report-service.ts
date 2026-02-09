import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { scans, findings } from "../db/schema.js";

interface ReportFinding {
  id: string;
  engine: string | null;
  ruleId: string | null;
  severity: string | null;
  filePath: string | null;
  lineNumber: number | null;
  title: string | null;
  description: string | null;
  owaspCategory: string | null;
  cweId: string | null;
  fixAvailable: boolean | null;
  estimatedLoc: number | null;
}

interface ReportData {
  scanId: string;
  repoUrl: string;
  status: string;
  createdAt: string;
  findings: ReportFinding[];
  summary: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    total: number;
  };
}

async function loadReportData(scanId: string): Promise<ReportData | null> {
  const [scan] = await db.select().from(scans).where(eq(scans.id, scanId));
  if (!scan) return null;

  const rows = await db
    .select()
    .from(findings)
    .where(eq(findings.scanId, scanId));

  const summary = { critical: 0, high: 0, medium: 0, low: 0, total: rows.length };
  for (const f of rows) {
    const sev = f.severity as keyof typeof summary;
    if (sev in summary && sev !== "total") {
      summary[sev]++;
    }
  }

  return {
    scanId: scan.id,
    repoUrl: scan.repoUrl,
    status: scan.status,
    createdAt: scan.createdAt?.toISOString() ?? "",
    findings: rows,
    summary,
  };
}

function groupBy<T>(items: T[], keyFn: (item: T) => string): Record<string, T[]> {
  const result: Record<string, T[]> = {};
  for (const item of items) {
    const key = keyFn(item);
    if (!result[key]) result[key] = [];
    result[key].push(item);
  }
  return result;
}

export async function generateJsonReport(scanId: string): Promise<object | null> {
  const data = await loadReportData(scanId);
  if (!data) return null;
  return data;
}

export async function generateMarkdownReport(scanId: string): Promise<string | null> {
  const data = await loadReportData(scanId);
  if (!data) return null;

  const lines: string[] = [];

  lines.push("# ClawSecurity Report");
  lines.push("");
  lines.push(`**Repository:** ${data.repoUrl}`);
  lines.push(`**Scan ID:** ${data.scanId}`);
  lines.push(`**Date:** ${data.createdAt}`);
  lines.push(`**Status:** ${data.status}`);
  lines.push("");

  lines.push("## Summary");
  lines.push("");
  lines.push("| Severity | Count |");
  lines.push("| -------- | ----- |");
  lines.push(`| Critical | ${String(data.summary.critical)} |`);
  lines.push(`| High     | ${String(data.summary.high)} |`);
  lines.push(`| Medium   | ${String(data.summary.medium)} |`);
  lines.push(`| Low      | ${String(data.summary.low)} |`);
  lines.push(`| **Total**| **${String(data.summary.total)}** |`);
  lines.push("");

  const severities = ["critical", "high", "medium", "low"] as const;
  for (const sev of severities) {
    const sevFindings = data.findings.filter((f) => f.severity === sev);
    if (sevFindings.length === 0) continue;

    lines.push(`## ${sev.charAt(0).toUpperCase() + sev.slice(1)} Findings`);
    lines.push("");

    for (const f of sevFindings) {
      lines.push(`### ${f.title ?? "Untitled"}`);
      lines.push("");
      if (f.ruleId) lines.push(`- **Rule:** ${f.ruleId}`);
      if (f.engine) lines.push(`- **Engine:** ${f.engine}`);
      if (f.filePath) lines.push(`- **File:** \`${f.filePath}:${String(f.lineNumber ?? 0)}\``);
      lines.push(`- **Fix Available:** ${f.fixAvailable ? "Yes" : "No"}`);
      if (f.cweId) lines.push(`- **CWE:** ${f.cweId}`);
      if (f.owaspCategory) lines.push(`- **OWASP:** ${f.owaspCategory}`);
      lines.push("");
      if (f.description) lines.push(f.description);
      lines.push("");
    }
  }

  const owaspFindings = data.findings.filter((f) => f.owaspCategory);
  if (owaspFindings.length > 0) {
    lines.push("## OWASP Mapping");
    lines.push("");

    const grouped = groupBy(owaspFindings, (f) => f.owaspCategory ?? "Unknown");
    for (const [category, catFindings] of Object.entries(grouped)) {
      lines.push(`### ${category}`);
      lines.push("");
      for (const f of catFindings) {
        lines.push(`- ${f.title ?? "Untitled"} (\`${f.filePath ?? "unknown"}:${String(f.lineNumber ?? 0)}\`) — ${f.severity ?? "unknown"}`);
      }
      lines.push("");
    }
  }

  return lines.join("\n");
}

export async function generateHtmlReport(scanId: string): Promise<string | null> {
  const data = await loadReportData(scanId);
  if (!data) return null;

  const escapeHtml = (s: string): string =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const severityColor = (sev: string): string => {
    switch (sev) {
      case "critical": return "#dc2626";
      case "high": return "#ea580c";
      case "medium": return "#ca8a04";
      case "low": return "#2563eb";
      default: return "#6b7280";
    }
  };

  const findingsRows = data.findings.map((f) => `
    <tr>
      <td><span style="color:${severityColor(f.severity ?? "")}; font-weight:bold;">${escapeHtml(f.severity?.toUpperCase() ?? "N/A")}</span></td>
      <td>${escapeHtml(f.title ?? "Untitled")}</td>
      <td><code>${escapeHtml(f.filePath ?? "N/A")}:${String(f.lineNumber ?? 0)}</code></td>
      <td>${escapeHtml(f.engine ?? "N/A")}</td>
      <td>${escapeHtml(f.ruleId ?? "N/A")}</td>
      <td>${f.cweId ? escapeHtml(f.cweId) : "—"}</td>
      <td>${f.owaspCategory ? escapeHtml(f.owaspCategory) : "—"}</td>
      <td>${f.fixAvailable ? "Yes" : "No"}</td>
    </tr>`).join("");

  const owaspFindings = data.findings.filter((f) => f.owaspCategory);
  let owaspSection = "";
  if (owaspFindings.length > 0) {
    const grouped = groupBy(owaspFindings, (f) => f.owaspCategory ?? "Unknown");
    const owaspRows = Object.entries(grouped).map(([cat, fs]) =>
      `<tr><td>${escapeHtml(cat)}</td><td>${String(fs.length)}</td><td>${fs.map((f) => escapeHtml(f.title ?? "Untitled")).join(", ")}</td></tr>`
    ).join("");
    owaspSection = `
    <h2>OWASP Mapping</h2>
    <table><thead><tr><th>Category</th><th>Count</th><th>Findings</th></tr></thead><tbody>${owaspRows}</tbody></table>`;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ClawSecurity Report — ${escapeHtml(data.scanId)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; max-width: 1100px; margin: 0 auto; padding: 2rem; background: #0f172a; color: #e2e8f0; }
  h1 { color: #38bdf8; border-bottom: 2px solid #1e3a5f; padding-bottom: 0.5rem; }
  h2 { color: #7dd3fc; margin-top: 2rem; }
  table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
  th, td { border: 1px solid #334155; padding: 0.5rem 0.75rem; text-align: left; }
  th { background: #1e293b; color: #94a3b8; font-weight: 600; }
  tr:nth-child(even) { background: #1e293b; }
  code { background: #1e293b; padding: 0.15rem 0.4rem; border-radius: 3px; font-size: 0.9em; }
  .summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 1rem; margin: 1rem 0; }
  .summary-card { background: #1e293b; border-radius: 8px; padding: 1rem; text-align: center; }
  .summary-card .count { font-size: 2rem; font-weight: bold; }
  .summary-card .label { color: #94a3b8; font-size: 0.85rem; text-transform: uppercase; }
  .meta { color: #94a3b8; margin-bottom: 0.25rem; }
</style>
</head>
<body>
<h1>ClawSecurity Report</h1>
<p class="meta"><strong>Repository:</strong> ${escapeHtml(data.repoUrl)}</p>
<p class="meta"><strong>Scan ID:</strong> ${escapeHtml(data.scanId)}</p>
<p class="meta"><strong>Date:</strong> ${escapeHtml(data.createdAt)}</p>
<p class="meta"><strong>Status:</strong> ${escapeHtml(data.status)}</p>

<h2>Summary</h2>
<div class="summary-grid">
  <div class="summary-card"><div class="count" style="color:#dc2626">${String(data.summary.critical)}</div><div class="label">Critical</div></div>
  <div class="summary-card"><div class="count" style="color:#ea580c">${String(data.summary.high)}</div><div class="label">High</div></div>
  <div class="summary-card"><div class="count" style="color:#ca8a04">${String(data.summary.medium)}</div><div class="label">Medium</div></div>
  <div class="summary-card"><div class="count" style="color:#2563eb">${String(data.summary.low)}</div><div class="label">Low</div></div>
  <div class="summary-card"><div class="count">${String(data.summary.total)}</div><div class="label">Total</div></div>
</div>

<h2>Findings</h2>
<table>
<thead>
<tr><th>Severity</th><th>Title</th><th>Location</th><th>Engine</th><th>Rule</th><th>CWE</th><th>OWASP</th><th>Fix</th></tr>
</thead>
<tbody>${findingsRows}</tbody>
</table>
${owaspSection}

<footer style="margin-top:3rem; padding-top:1rem; border-top:1px solid #334155; color:#64748b; font-size:0.8rem;">
Generated by ClawSecurity
</footer>
</body>
</html>`;
}
