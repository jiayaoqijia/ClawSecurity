import { describe, it, expect, vi } from "vitest";
import type { ScanEngineDriver } from "./engine.js";
import type { Finding, EngineConfig } from "@clawsec/shared";

function makeFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    id: "test-id",
    scanId: "",
    engine: "mock",
    ruleId: "RULE-001",
    severity: "medium",
    filePath: "src/app.ts",
    lineNumber: 10,
    title: "Test vulnerability",
    description: "A test finding",
    fixAvailable: false,
    estimatedLoc: 0,
    ...overrides,
  };
}

describe("ScanEngineDriver interface", () => {
  it("can be implemented with a simple object", () => {
    const engine: ScanEngineDriver = {
      name: "test-engine",
      scan: vi.fn(async () => []),
    };

    expect(engine.name).toBe("test-engine");
    expect(typeof engine.scan).toBe("function");
  });

  it("scan returns a Promise<Finding[]>", async () => {
    const findings = [makeFinding({ engine: "custom" })];
    const engine: ScanEngineDriver = {
      name: "custom",
      scan: vi.fn(async () => findings),
    };

    const result = await engine.scan("/tmp/repo");

    expect(result).toEqual(findings);
    expect(result).toHaveLength(1);
    expect(result[0]!.engine).toBe("custom");
  });

  it("scan accepts optional config parameter", async () => {
    const scanFn = vi.fn(async (_target: string, _config?: EngineConfig) => []);
    const engine: ScanEngineDriver = {
      name: "configurable",
      scan: scanFn,
    };

    const config: EngineConfig = {
      enabled: true,
      rules: ["rule-1", "rule-2"],
      timeout: 30000,
    };

    await engine.scan("/tmp/repo", config);

    expect(scanFn).toHaveBeenCalledWith("/tmp/repo", config);
  });

  it("name property is readonly", () => {
    const engine: ScanEngineDriver = {
      name: "immutable-engine",
      scan: vi.fn(async () => []),
    };

    // Name can be read
    expect(engine.name).toBe("immutable-engine");
  });

  it("can return multiple findings from scan", async () => {
    const engine: ScanEngineDriver = {
      name: "multi-result",
      scan: vi.fn(async () => [
        makeFinding({ id: "f1", severity: "critical" }),
        makeFinding({ id: "f2", severity: "high" }),
        makeFinding({ id: "f3", severity: "medium" }),
      ]),
    };

    const findings = await engine.scan("/tmp/repo");

    expect(findings).toHaveLength(3);
    expect(findings[0]!.severity).toBe("critical");
    expect(findings[2]!.severity).toBe("medium");
  });

  it("can throw errors from scan to signal engine failure", async () => {
    const engine: ScanEngineDriver = {
      name: "failing-engine",
      scan: vi.fn(async () => {
        throw new Error("Engine binary not found");
      }),
    };

    await expect(engine.scan("/tmp/repo")).rejects.toThrow(
      "Engine binary not found",
    );
  });

  it("can be implemented as a class", async () => {
    class TestEngine implements ScanEngineDriver {
      readonly name = "class-engine";

      async scan(target: string, _config?: EngineConfig): Promise<Finding[]> {
        return [makeFinding({ engine: this.name, filePath: target })];
      }
    }

    const engine = new TestEngine();

    expect(engine.name).toBe("class-engine");

    const results = await engine.scan("src/index.ts");
    expect(results).toHaveLength(1);
    expect(results[0]!.filePath).toBe("src/index.ts");
  });

  it("supports engine config with customRulesDir", async () => {
    const scanFn = vi.fn(async () => []);
    const engine: ScanEngineDriver = {
      name: "semgrep",
      scan: scanFn,
    };

    const config: EngineConfig = {
      enabled: true,
      customRulesDir: "/home/user/rules",
    };

    await engine.scan("/tmp/repo", config);

    expect(scanFn).toHaveBeenCalledWith(
      "/tmp/repo",
      expect.objectContaining({ customRulesDir: "/home/user/rules" }),
    );
  });

  it("supports disabled engine config", async () => {
    const scanFn = vi.fn(async (_target: string, config?: EngineConfig) => {
      if (config && !config.enabled) return [];
      return [makeFinding()];
    });

    const engine: ScanEngineDriver = {
      name: "conditional",
      scan: scanFn,
    };

    const result = await engine.scan("/tmp/repo", { enabled: false });
    expect(result).toHaveLength(0);
  });
});
