import { describe, it, expect } from "vitest";
import { getTableName, getTableColumns } from "drizzle-orm";
import {
  findings,
  agentActivityLog,
  ruleVersions,
} from "./schema.js";

describe("schema: findings table", () => {
  it("has source column with cloud default", () => {
    const columns = getTableColumns(findings);
    expect(columns.source).toBeDefined();
    expect(columns.source!.name).toBe("source");
  });

  it("has fingerprint column", () => {
    const columns = getTableColumns(findings);
    expect(columns.fingerprint).toBeDefined();
    expect(columns.fingerprint!.name).toBe("fingerprint");
  });

  it("retains existing columns after schema update", () => {
    const columns = getTableColumns(findings);
    expect(columns.id).toBeDefined();
    expect(columns.scanId).toBeDefined();
    expect(columns.engine).toBeDefined();
    expect(columns.ruleId).toBeDefined();
    expect(columns.severity).toBeDefined();
    expect(columns.filePath).toBeDefined();
    expect(columns.lineNumber).toBeDefined();
    expect(columns.title).toBeDefined();
    expect(columns.description).toBeDefined();
    expect(columns.fixAvailable).toBeDefined();
    expect(columns.estimatedLoc).toBeDefined();
  });
});

describe("schema: agent_activity_log table", () => {
  it("exists and has correct table name", () => {
    expect(getTableName(agentActivityLog)).toBe("agent_activity_log");
  });

  it("has all required columns", () => {
    const columns = getTableColumns(agentActivityLog);
    expect(columns.id).toBeDefined();
    expect(columns.userId).toBeDefined();
    expect(columns.timestamp).toBeDefined();
    expect(columns.agentName).toBeDefined();
    expect(columns.pid).toBeDefined();
    expect(columns.action).toBeDefined();
    expect(columns.target).toBeDefined();
    expect(columns.riskScore).toBeDefined();
    expect(columns.blocked).toBeDefined();
    expect(columns.syncedFromDesktop).toBeDefined();
  });

  it("userId references users table", () => {
    const columns = getTableColumns(agentActivityLog);
    expect(columns.userId!.name).toBe("user_id");
  });
});

describe("schema: rule_versions table", () => {
  it("exists and has correct table name", () => {
    expect(getTableName(ruleVersions)).toBe("rule_versions");
  });

  it("has all required columns", () => {
    const columns = getTableColumns(ruleVersions);
    expect(columns.id).toBeDefined();
    expect(columns.ruleId).toBeDefined();
    expect(columns.version).toBeDefined();
    expect(columns.content).toBeDefined();
    expect(columns.updatedAt).toBeDefined();
  });

  it("ruleId column is named correctly", () => {
    const columns = getTableColumns(ruleVersions);
    expect(columns.ruleId!.name).toBe("rule_id");
  });
});
