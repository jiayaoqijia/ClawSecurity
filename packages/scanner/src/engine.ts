import type { EngineConfig, Finding } from "@clawsec/shared";

/**
 * Interface that all scan engines must implement.
 */
export interface ScanEngineDriver {
  readonly name: string;
  scan(target: string, config?: EngineConfig): Promise<Finding[]>;
}
