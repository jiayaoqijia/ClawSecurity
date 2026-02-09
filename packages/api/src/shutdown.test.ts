import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Hono } from "hono";

// Mock the logger
vi.mock("./observability/logger.js", () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

// Mock the db module
vi.mock("./db/index.js", () => ({
  db: {
    execute: vi.fn().mockResolvedValue([{ "?column?": 1 }]),
  },
}));

// Mock audit service
vi.mock("./services/audit-service.js", () => ({
  logAuditAction: vi.fn(),
}));

const { isShuttingDown, _resetShutdownState, setupGracefulShutdown } =
  await import("./shutdown.js");
const { healthz } = await import("./routes/health.js");

function buildHealthzApp() {
  const app = new Hono();
  app.route("/healthz", healthz);
  return app;
}

describe("shutdown module", () => {
  beforeEach(() => {
    _resetShutdownState();
  });

  it("isShuttingDown returns false initially", () => {
    expect(isShuttingDown()).toBe(false);
  });
});

describe("GET /healthz", () => {
  beforeEach(() => {
    _resetShutdownState();
  });

  it("returns 200 when server is healthy", async () => {
    const app = buildHealthzApp();
    const res = await app.request("/healthz");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
  });

  it("returns 503 during shutdown", async () => {
    // Simulate shutdown by calling setupGracefulShutdown and triggering SIGTERM
    // We'll use internal _resetShutdownState to test the shutdown path
    // We need to manually trigger the shutdown state
    const { setupGracefulShutdown: setup } = await import("./shutdown.js");

    // Create a mock server
    const mockServer = {
      close: vi.fn((_cb: () => void) => {
        // Don't call cb to simulate draining
      }),
    };

    // Save original process.exit and process.on
    const originalExit = process.exit;
    const listeners: Record<string, (() => void)[]> = {};
    const originalOn = process.on;

    process.exit = vi.fn() as unknown as typeof process.exit;
    process.on = vi.fn((event: string, handler: () => void) => {
      if (!listeners[event]) listeners[event] = [];
      listeners[event].push(handler);
      return process;
    }) as unknown as typeof process.on;

    setup(mockServer as unknown as import("node:http").Server);

    // Trigger SIGTERM
    const sigterm = listeners["SIGTERM"];
    expect(sigterm).toBeDefined();
    sigterm![0]!();

    // Now the server should report shutting down
    expect(isShuttingDown()).toBe(true);

    const app = buildHealthzApp();
    const res = await app.request("/healthz");
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.status).toBe("shutting_down");

    // Restore
    process.exit = originalExit;
    process.on = originalOn;
    _resetShutdownState();
  });
});

describe("setupGracefulShutdown", () => {
  let originalExit: typeof process.exit;
  let listeners: Record<string, (() => void)[]>;
  let originalOn: typeof process.on;

  beforeEach(() => {
    _resetShutdownState();
    originalExit = process.exit;
    originalOn = process.on;
    listeners = {};

    process.exit = vi.fn() as unknown as typeof process.exit;
    process.on = vi.fn((event: string, handler: () => void) => {
      if (!listeners[event]) listeners[event] = [];
      listeners[event].push(handler);
      return process;
    }) as unknown as typeof process.on;
  });

  afterEach(() => {
    process.exit = originalExit;
    process.on = originalOn;
    _resetShutdownState();
  });

  it("registers SIGTERM and SIGINT handlers", () => {
    const mockServer = { close: vi.fn() };
    setupGracefulShutdown(mockServer as unknown as import("node:http").Server);

    expect(listeners["SIGTERM"]).toHaveLength(1);
    expect(listeners["SIGINT"]).toHaveLength(1);
  });

  it("calls server.close on SIGTERM", () => {
    const mockServer = { close: vi.fn() };
    setupGracefulShutdown(mockServer as unknown as import("node:http").Server);

    listeners["SIGTERM"]![0]!();

    expect(mockServer.close).toHaveBeenCalled();
    expect(isShuttingDown()).toBe(true);
  });

  it("calls server.close on SIGINT", () => {
    const mockServer = { close: vi.fn() };
    setupGracefulShutdown(mockServer as unknown as import("node:http").Server);

    listeners["SIGINT"]![0]!();

    expect(mockServer.close).toHaveBeenCalled();
    expect(isShuttingDown()).toBe(true);
  });

  it("ignores second signal if already shutting down", () => {
    const mockServer = { close: vi.fn() };
    setupGracefulShutdown(mockServer as unknown as import("node:http").Server);

    listeners["SIGTERM"]![0]!();
    listeners["SIGTERM"]![0]!();

    // close should only be called once
    expect(mockServer.close).toHaveBeenCalledTimes(1);
  });

  it("calls process.exit(0) when server.close completes", () => {
    const mockServer = {
      close: vi.fn((cb: () => void) => cb()),
    };
    setupGracefulShutdown(mockServer as unknown as import("node:http").Server);

    listeners["SIGTERM"]![0]!();

    expect(process.exit).toHaveBeenCalledWith(0);
  });
});
