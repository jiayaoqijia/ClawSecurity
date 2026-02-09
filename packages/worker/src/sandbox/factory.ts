import type { SandboxProvider } from "./index.js";
import type { E2BSandboxOpts } from "./e2b-sandbox.js";

/**
 * Create a sandbox provider based on environment configuration.
 * Returns an E2B cloud sandbox when E2B_API_KEY is set, otherwise a local execa-based provider.
 */
export async function createSandboxProvider(
  opts?: E2BSandboxOpts,
): Promise<SandboxProvider> {
  const apiKey = opts?.apiKey ?? process.env["E2B_API_KEY"];

  if (apiKey) {
    const { createE2BSandbox } = await import("./e2b-sandbox.js");
    return createE2BSandbox({ ...opts, apiKey });
  }

  const { createLocalSandbox } = await import("./local-sandbox.js");
  return createLocalSandbox();
}
