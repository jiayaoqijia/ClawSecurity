import { Redis } from "ioredis";

const redisUrl = process.env["REDIS_URL"] ?? "redis://localhost:6379";

let publisher: Redis | null = null;

/** Lazily create a shared Redis publisher connection. */
function getPublisher(): Redis {
  if (!publisher) {
    publisher = new Redis(redisUrl, { maxRetriesPerRequest: null });
  }
  return publisher;
}

export interface LogEntry {
  timestamp: string;
  source: string;
  level: "info" | "warn" | "error" | "debug";
  message: string;
}

/** Publish a structured log line to the worker log channel. */
export function publishLog(
  jobId: string,
  source: string,
  level: LogEntry["level"],
  message: string,
): void {
  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    source,
    level,
    message,
  };
  getPublisher()
    .publish(`worker:logs:${jobId}`, JSON.stringify(entry))
    .catch(() => {
      // Best-effort logging; don't crash activities on publish failures
    });
}

/** Disconnect the shared publisher (for graceful shutdown). */
export function disconnectPublisher(): void {
  if (publisher) {
    publisher.disconnect();
    publisher = null;
  }
}
