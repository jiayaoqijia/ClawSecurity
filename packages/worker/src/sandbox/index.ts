// Sandbox abstraction layer for isolated code execution.
// Uses E2B cloud sandboxes when E2B_API_KEY is set, otherwise falls back to local execa.

export interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface SandboxProvider {
  /** Execute a command inside the sandbox environment. */
  exec(command: string, args?: string[]): Promise<ExecResult>;
  /** Upload file content to the sandbox at the given remote path. */
  upload(remotePath: string, content: string | Uint8Array): Promise<void>;
  /** Download file content from the sandbox at the given remote path. */
  download(remotePath: string): Promise<string>;
  /** Destroy the sandbox and release resources. */
  destroy(): Promise<void>;
}

export { createSandboxProvider } from "./factory.js";
export type { E2BSandboxOpts } from "./e2b-sandbox.js";
