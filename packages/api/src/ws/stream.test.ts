import { describe, it, expect, vi, beforeEach } from "vitest";
import { EventEmitter } from "node:events";

// --- Mock Redis ---
let redisInstances: MockRedis[] = [];

class MockRedis extends EventEmitter {
  subscribe = vi.fn().mockResolvedValue(undefined);
  disconnect = vi.fn();

  constructor() {
    super();
    redisInstances.push(this);
  }
}

vi.mock("ioredis", () => ({
  Redis: MockRedis,
}));

// --- Mock ws ---
class MockWebSocket extends EventEmitter {
  static OPEN = 1;
  static CLOSED = 3;

  readyState = 1; // OPEN
  send = vi.fn();
}

class MockWebSocketServer extends EventEmitter {}

vi.mock("ws", () => ({
  WebSocketServer: MockWebSocketServer,
  WebSocket: MockWebSocket,
}));

describe("ws/stream", () => {
  let serverEvents: Map<string, (...args: unknown[]) => void>;

  beforeEach(() => {
    vi.clearAllMocks();
    redisInstances = [];
    serverEvents = new Map();
  });

  function setupServer() {
    // Create a mock HTTP server
    const mockServer = {
      on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
        serverEvents.set(event, handler);
      }),
    };

    // Capture the WSS instance when it's created
    const originalEmit = MockWebSocketServer.prototype.emit;
    vi.spyOn(MockWebSocketServer.prototype, "emit").mockImplementation(
      function (this: MockWebSocketServer, ...args: unknown[]) {
        return originalEmit.apply(this, args as [string, ...unknown[]]);
      },
    );

    return mockServer;
  }

  describe("attachWebSocketServer", () => {
    it("registers an upgrade listener on the server", async () => {
      const mockServer = setupServer();

      const { attachWebSocketServer } = await import("./stream.js");
      attachWebSocketServer(mockServer as any);

      expect(mockServer.on).toHaveBeenCalledWith(
        "upgrade",
        expect.any(Function),
      );
    });

    it("destroys socket for unknown paths", async () => {
      const mockServer = setupServer();

      const { attachWebSocketServer } = await import("./stream.js");
      attachWebSocketServer(mockServer as any);

      const upgradeHandler = serverEvents.get("upgrade")!;
      const socket = { destroy: vi.fn() };

      upgradeHandler(
        { url: "/unknown/path", headers: { host: "localhost" } },
        socket,
        Buffer.alloc(0),
      );

      expect(socket.destroy).toHaveBeenCalled();
    });

    it("handles scan stream path matching", async () => {
      const mockServer = setupServer();

      const { attachWebSocketServer } = await import("./stream.js");
      attachWebSocketServer(mockServer as any);

      const upgradeHandler = serverEvents.get("upgrade")!;
      const socket = { destroy: vi.fn() };

      // The scan path should be recognized (not destroyed)
      // We can't fully test handleUpgrade without a real WSS, but we can
      // verify the socket is NOT destroyed for valid paths
      // Since handleUpgrade is on the WSS mock which doesn't have it,
      // this will throw, but socket.destroy should NOT be called
      try {
        upgradeHandler(
          {
            url: "/api/v1/stream/scan-abc-123",
            headers: { host: "localhost" },
          },
          socket,
          Buffer.alloc(0),
        );
      } catch {
        // Expected: WSS mock doesn't have handleUpgrade
      }

      expect(socket.destroy).not.toHaveBeenCalled();
    });

    it("handles worker stream path matching", async () => {
      const mockServer = setupServer();

      const { attachWebSocketServer } = await import("./stream.js");
      attachWebSocketServer(mockServer as any);

      const upgradeHandler = serverEvents.get("upgrade")!;
      const socket = { destroy: vi.fn() };

      try {
        upgradeHandler(
          {
            url: "/api/v1/stream/worker/worker_01",
            headers: { host: "localhost" },
          },
          socket,
          Buffer.alloc(0),
        );
      } catch {
        // Expected: WSS mock doesn't have handleUpgrade
      }

      expect(socket.destroy).not.toHaveBeenCalled();
    });

    it("destroys socket for partial path matches", async () => {
      const mockServer = setupServer();

      const { attachWebSocketServer } = await import("./stream.js");
      attachWebSocketServer(mockServer as any);

      const upgradeHandler = serverEvents.get("upgrade")!;
      const socket = { destroy: vi.fn() };

      upgradeHandler(
        { url: "/api/v1/stream/", headers: { host: "localhost" } },
        socket,
        Buffer.alloc(0),
      );

      expect(socket.destroy).toHaveBeenCalled();
    });

    it("handles missing url in request", async () => {
      const mockServer = setupServer();

      const { attachWebSocketServer } = await import("./stream.js");
      attachWebSocketServer(mockServer as any);

      const upgradeHandler = serverEvents.get("upgrade")!;
      const socket = { destroy: vi.fn() };

      upgradeHandler(
        { url: undefined, headers: { host: "localhost" } },
        socket,
        Buffer.alloc(0),
      );

      // Fallback path "/" doesn't match any route, so socket is destroyed
      expect(socket.destroy).toHaveBeenCalled();
    });

    it("handles missing host header", async () => {
      const mockServer = setupServer();

      const { attachWebSocketServer } = await import("./stream.js");
      attachWebSocketServer(mockServer as any);

      const upgradeHandler = serverEvents.get("upgrade")!;
      const socket = { destroy: vi.fn() };

      upgradeHandler(
        { url: "/unknown", headers: {} },
        socket,
        Buffer.alloc(0),
      );

      expect(socket.destroy).toHaveBeenCalled();
    });

    it("rejects paths with invalid characters", async () => {
      const mockServer = setupServer();

      const { attachWebSocketServer } = await import("./stream.js");
      attachWebSocketServer(mockServer as any);

      const upgradeHandler = serverEvents.get("upgrade")!;
      const socket = { destroy: vi.fn() };

      upgradeHandler(
        {
          url: "/api/v1/stream/worker/../etc/passwd",
          headers: { host: "localhost" },
        },
        socket,
        Buffer.alloc(0),
      );

      expect(socket.destroy).toHaveBeenCalled();
    });
  });
});
