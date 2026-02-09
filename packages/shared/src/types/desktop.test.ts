import { describe, it, expect } from "vitest";
import type {
  FindingSource,
  AgentAction,
  AgentActivityEntry,
  RuleVersion,
  SyncPayload,
  SyncFinding,
  SyncResponse,
  SyncStatus,
  DesktopSettings,
  SecurityScore,
  SecurityScoreBreakdown,
} from "./desktop.js";

describe("desktop types", () => {
  it("FindingSource accepts all valid source values", () => {
    const sources: FindingSource[] = [
      "cloud",
      "desktop-watcher",
      "desktop-process",
      "desktop-network",
      "desktop-skill",
    ];
    expect(sources).toHaveLength(5);
  });

  it("AgentAction accepts all valid action values", () => {
    const actions: AgentAction[] = ["spawn", "file_write", "network", "exec"];
    expect(actions).toHaveLength(4);
  });

  it("AgentActivityEntry has required fields", () => {
    const entry: AgentActivityEntry = {
      id: "act-001",
      timestamp: "2026-02-09T12:00:00.000Z",
      agentName: "claude-agent",
      pid: 1234,
      action: "file_write",
      target: "/home/user/file.ts",
      riskScore: 75,
      blocked: false,
    };
    expect(entry.id).toBe("act-001");
    expect(entry.action).toBe("file_write");
    expect(entry.blocked).toBe(false);
  });

  it("RuleVersion has required fields", () => {
    const rule: RuleVersion = {
      ruleId: "xss-001",
      version: 2,
      content: "rules:\n  - id: xss-001",
      updatedAt: "2026-02-09T12:00:00.000Z",
    };
    expect(rule.version).toBe(2);
    expect(rule.ruleId).toBe("xss-001");
  });

  it("SyncPayload contains findings and activities", () => {
    const payload: SyncPayload = {
      findings: [],
      activities: [],
      lastSyncAt: "2026-02-09T12:00:00.000Z",
    };
    expect(payload.findings).toEqual([]);
    expect(payload.activities).toEqual([]);
  });

  it("SyncFinding includes source and fingerprint", () => {
    const finding: SyncFinding = {
      engine: "semgrep",
      ruleId: "xss-001",
      severity: "high",
      filePath: "src/app.ts",
      lineNumber: 42,
      title: "XSS vulnerability",
      description: "Unsanitized input",
      source: "desktop-watcher",
      fingerprint: "abc123",
    };
    expect(finding.source).toBe("desktop-watcher");
    expect(finding.fingerprint).toBe("abc123");
  });

  it("SyncResponse has accepted/rejected/errors", () => {
    const response: SyncResponse = {
      accepted: 5,
      rejected: 2,
      errors: ["duplicate fingerprint"],
    };
    expect(response.accepted).toBe(5);
    expect(response.errors).toHaveLength(1);
  });

  it("SyncStatus has nullable lastSyncAt", () => {
    const status: SyncStatus = {
      lastSyncAt: null,
      pendingFindings: 0,
      pendingActivities: 0,
    };
    expect(status.lastSyncAt).toBeNull();
  });

  it("DesktopSettings has all configuration fields", () => {
    const settings: DesktopSettings = {
      watchPaths: ["/home/user/projects"],
      ignorePatterns: ["node_modules", ".git"],
      scanInterval: 300,
      cpuThreshold: 80,
      memoryThreshold: 90,
      cloudSync: true,
      apiKey: "clawsec_test_key_fake",
    };
    expect(settings.watchPaths).toHaveLength(1);
    expect(settings.cloudSync).toBe(true);
  });

  it("SecurityScore has score and breakdown", () => {
    const breakdown: SecurityScoreBreakdown = {
      fileWatch: 90,
      processMonitor: 85,
      networkInspector: 70,
      skillScanner: 95,
    };
    const score: SecurityScore = {
      score: 85,
      breakdown,
    };
    expect(score.score).toBe(85);
    expect(score.breakdown.fileWatch).toBe(90);
  });
});
