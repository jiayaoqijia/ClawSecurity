import { NativeConnection, Worker } from "@temporalio/worker";

const HEARTBEAT_INTERVAL_MS = 30_000;
const MAX_CONCURRENT_JOBS = parseInt(
  process.env["CLAWSEC_MAX_CONCURRENT"] ?? "5",
  10,
);
const API_URL = process.env["CLAWSEC_API_URL"] ?? "http://localhost:3001";

let heartbeatTimer: ReturnType<typeof setInterval> | undefined;
let registeredWorkerId: string | undefined;
let currentLoad = 0;

async function registerWithApi(name: string): Promise<string | undefined> {
  try {
    const res = await fetch(`${API_URL}/api/v1/workers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, capacity: { taskQueue: "clawsec-tasks" } }),
    });
    if (res.ok) {
      const data = (await res.json()) as { id: string };
      console.log(`Registered with API as worker ${data.id}`);
      return data.id;
    }
    console.warn(`Worker registration failed: ${res.status}`);
  } catch (err) {
    console.warn("Worker registration unavailable:", (err as Error).message);
  }
  return undefined;
}

async function sendHeartbeat(workerId: string): Promise<void> {
  try {
    await fetch(`${API_URL}/api/v1/workers/${workerId}/heartbeat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        metrics: {
          maxConcurrentJobs: MAX_CONCURRENT_JOBS,
          currentJobs: currentLoad,
        },
      }),
    });
  } catch {
    // Heartbeat failure is non-fatal; API may be temporarily unavailable
  }
}

/** Increment current load counter (called when a job starts). */
export function incrementLoad(): void {
  currentLoad++;
}

/** Decrement current load counter (called when a job finishes). */
export function decrementLoad(): void {
  if (currentLoad > 0) currentLoad--;
}

function startHeartbeat(workerId: string): void {
  heartbeatTimer = setInterval(() => {
    void sendHeartbeat(workerId);
  }, HEARTBEAT_INTERVAL_MS);
}

function stopHeartbeat(): void {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = undefined;
  }
}

/**
 * Start the Temporal worker process.
 * Connects to the Temporal server and begins polling the clawsec-tasks queue.
 */
export async function startWorker(): Promise<void> {
  const connection = await NativeConnection.connect({
    address: process.env["TEMPORAL_ADDRESS"] ?? "localhost:7233",
  });

  const workerName =
    process.env["CLAWSEC_WORKER_NAME"] ?? `worker-${process.pid}`;

  const worker = await Worker.create({
    connection,
    namespace: process.env["TEMPORAL_NAMESPACE"] ?? "clawsec",
    taskQueue: "clawsec-tasks",
    workflowsPath: new URL("./workflows/index.js", import.meta.url).pathname,
    activities: await import("./activities/index.js"),
  });

  // Register with API (best-effort; worker functions without API)
  registeredWorkerId = await registerWithApi(workerName);
  if (registeredWorkerId) {
    startHeartbeat(registeredWorkerId);
  }

  // Graceful shutdown
  const shutdown = () => {
    stopHeartbeat();
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  console.log("ClawSec worker started, polling clawsec-tasks queue...");
  await worker.run();

  // Clean up after worker stops
  stopHeartbeat();
}
