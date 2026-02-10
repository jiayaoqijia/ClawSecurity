// Sensitive data detection module

export type { PatternCategory, SensitivePattern } from "./patterns.js";
export { SENSITIVE_PATTERNS } from "./patterns.js";

export type { SensitiveDataMatch, DetectorOptions } from "./detector.js";
export { detectSensitiveData } from "./detector.js";

export { redactMatch, redactText } from "./redactor.js";
