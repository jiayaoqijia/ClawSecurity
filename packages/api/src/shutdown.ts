import type { Server } from "node:http";
import { logger } from "./observability/logger.js";

let shuttingDown = false;

export function isShuttingDown(): boolean {
  return shuttingDown;
}

export function setupGracefulShutdown(server: Server, opts?: { timeout?: number }): void {
  const timeout = opts?.timeout ?? 10_000;

  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, "Graceful shutdown initiated");

    // Stop accepting new connections
    server.close(() => {
      logger.info("All connections drained, exiting");
      process.exit(0);
    });

    // Force exit after timeout
    const timer = setTimeout(() => {
      logger.warn("Shutdown timeout reached, forcing exit");
      process.exit(1);
    }, timeout);

    // Don't keep the process alive just for this timer
    if (timer.unref) {
      timer.unref();
    }
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

// Reset for testing
export function _resetShutdownState(): void {
  shuttingDown = false;
}
