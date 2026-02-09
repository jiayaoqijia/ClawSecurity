import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { execa } from "execa";
import type { ExecResult, SandboxProvider } from "./index.js";

/** Local sandbox provider using execa. Used when E2B_API_KEY is not set. */
export function createLocalSandbox(): SandboxProvider {
  return {
    async exec(command: string, args?: string[]): Promise<ExecResult> {
      const result = await execa(command, args ?? []);
      return {
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode ?? 0,
      };
    },

    async upload(remotePath: string, content: string | Uint8Array): Promise<void> {
      await mkdir(dirname(remotePath), { recursive: true });
      await writeFile(remotePath, content);
    },

    async download(remotePath: string): Promise<string> {
      return readFile(remotePath, "utf-8");
    },

    async destroy(): Promise<void> {
      // No-op for local sandbox; cleanup is handled by the activity (rm workDir)
    },
  };
}
