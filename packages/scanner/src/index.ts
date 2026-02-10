// @clawsec/scanner - Security scanner orchestrator

// Engine interface
export type { ScanEngineDriver } from "./engine.js";

// Engine implementations
export { SemgrepEngine } from "./engines/semgrep.js";
export { TrivyEngine } from "./engines/trivy.js";
export { OsvScannerEngine } from "./engines/osv-scanner.js";

// Orchestrator
export { scanTarget } from "./orchestrator.js";
export type { OrchestratorOptions } from "./orchestrator.js";

// Rule registry
export { RuleRegistry } from "./rules/registry.js";
export type { RuleDefinition, RuleSeverity } from "./rules/registry.js";

// Sensitive data detection
export * from "./sensitive/index.js";

// Worker
export { startScanWorker } from "./worker.js";

// Re-export shared types used by consumers
export type {
  Finding,
  ScanResult,
  EngineConfig,
  SeverityLevel,
} from "@clawsec/shared";
