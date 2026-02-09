// @clawsec/fixer - Remediation engine

// Patch generation
export { generatePatch, createPatch } from "./patch/generator.js";
export type { PatchResult } from "./patch/generator.js";

// Patch verification
export { verifyPatch } from "./verify/verifier.js";
export type { VerifyResult } from "./verify/verifier.js";

// LOC pricing
export {
  calculatePrice,
  quoteFromDiff,
  countMeaningfulLoc,
} from "./pricing/loc-counter.js";
export type { PriceQuote } from "./pricing/loc-counter.js";

// Redacted preview
export { redactPatch } from "./preview/redactor.js";

// Fix service (orchestrator)
export { createFix } from "./service.js";
export type { FixResult } from "./service.js";

// BullMQ worker
export { startFixWorker } from "./worker.js";
export type { FixJobData } from "./worker.js";
