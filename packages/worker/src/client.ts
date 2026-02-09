import { Client, Connection } from "@temporalio/client";
import type {
  ScanWorkflowInput,
  ScanWorkflowResult,
  FixWorkflowInput,
  FixWorkflowResult,
} from "./types.js";

let _client: Client | undefined;

async function getClient(): Promise<Client> {
  if (_client) return _client;

  const connection = await Connection.connect({
    address: process.env["TEMPORAL_ADDRESS"] ?? "localhost:7233",
  });

  _client = new Client({
    connection,
    namespace: process.env["TEMPORAL_NAMESPACE"] ?? "clawsec",
  });

  return _client;
}

/** Start a scan workflow and return the workflow handle ID. */
export async function startScanWorkflow(
  input: ScanWorkflowInput,
): Promise<string> {
  const client = await getClient();

  const handle = await client.workflow.start("scanWorkflow", {
    args: [input],
    taskQueue: "clawsec-tasks",
    workflowId: `scan-${input.scanId}`,
    workflowExecutionTimeout: "30 minutes",
  });

  return handle.workflowId;
}

/** Start a fix workflow and return the workflow handle ID. */
export async function startFixWorkflow(
  input: FixWorkflowInput,
): Promise<string> {
  const client = await getClient();

  const handle = await client.workflow.start("fixWorkflow", {
    args: [input],
    taskQueue: "clawsec-tasks",
    workflowId: `fix-${input.fixId}`,
    workflowExecutionTimeout: "15 minutes",
  });

  return handle.workflowId;
}

/** Query the progress of a scan workflow. */
export async function getScanWorkflowStatus(
  workflowId: string,
): Promise<{ status: string; result?: ScanWorkflowResult }> {
  const client = await getClient();
  const handle = client.workflow.getHandle(workflowId);

  const description = await handle.describe();
  const status = description.status.name;

  if (status === "COMPLETED") {
    const result = await handle.result() as ScanWorkflowResult;
    return { status, result };
  }

  return { status };
}

/** Query the progress of a fix workflow. */
export async function getFixWorkflowStatus(
  workflowId: string,
): Promise<{ status: string; result?: FixWorkflowResult }> {
  const client = await getClient();
  const handle = client.workflow.getHandle(workflowId);

  const description = await handle.describe();
  const status = description.status.name;

  if (status === "COMPLETED") {
    const result = await handle.result() as FixWorkflowResult;
    return { status, result };
  }

  return { status };
}
