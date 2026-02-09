import { Sandbox } from "e2b";
import type { ExecResult, SandboxProvider } from "./index.js";

export interface E2BSandboxOpts {
  /** E2B sandbox template name or ID. Defaults to "base". */
  template?: string;
  /** Sandbox timeout in milliseconds. Defaults to 5 minutes. */
  timeoutMs?: number;
  /** E2B API key. Defaults to E2B_API_KEY env var. */
  apiKey?: string;
}

const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;

export async function createE2BSandbox(
  opts?: E2BSandboxOpts,
): Promise<SandboxProvider> {
  const apiKey = opts?.apiKey ?? process.env["E2B_API_KEY"];
  if (!apiKey) {
    throw new Error("E2B_API_KEY is required for E2B sandbox provider");
  }

  const timeoutMs = opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const template = opts?.template ?? "base";

  const sandbox = await Sandbox.create(template, {
    apiKey,
    timeoutMs,
  });

  return {
    async exec(command: string, args?: string[]): Promise<ExecResult> {
      const fullCommand = args ? `${command} ${args.join(" ")}` : command;
      const result = await sandbox.commands.run(fullCommand, {
        timeoutMs,
      });
      return {
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
      };
    },

    async upload(remotePath: string, content: string | Uint8Array): Promise<void> {
      const data = typeof content === "string" ? content : content.buffer as ArrayBuffer;
      await sandbox.files.write(remotePath, data);
    },

    async download(remotePath: string): Promise<string> {
      return sandbox.files.read(remotePath, { format: "text" });
    },

    async destroy(): Promise<void> {
      await sandbox.kill();
    },
  };
}
