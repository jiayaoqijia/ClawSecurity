import { NativeConnection, Worker } from "@temporalio/worker";

/**
 * Start the Temporal worker process.
 * Connects to the Temporal server and begins polling the clawsec-tasks queue.
 */
export async function startWorker(): Promise<void> {
  const connection = await NativeConnection.connect({
    address: process.env["TEMPORAL_ADDRESS"] ?? "localhost:7233",
  });

  const worker = await Worker.create({
    connection,
    namespace: process.env["TEMPORAL_NAMESPACE"] ?? "clawsec",
    taskQueue: "clawsec-tasks",
    workflowsPath: new URL("./workflows/index.js", import.meta.url).pathname,
    activities: await import("./activities/index.js"),
  });

  console.log("ClawSec worker started, polling clawsec-tasks queue...");
  await worker.run();
}
