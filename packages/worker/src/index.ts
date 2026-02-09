// @clawsec/worker - Temporal workflow orchestration for scan and fix jobs

// Workflow types
export type {
  ScanWorkflowInput,
  ScanWorkflowResult,
  FixWorkflowInput,
  FixWorkflowResult,
} from "./types.js";

// Client functions (for use by the API server)
export {
  startScanWorkflow,
  startFixWorkflow,
  getScanWorkflowStatus,
  getFixWorkflowStatus,
} from "./client.js";

// Worker entry point (for CLI/process startup)
export { startWorker } from "./worker.js";
