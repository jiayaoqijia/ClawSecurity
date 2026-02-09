import { WebSocketServer, WebSocket } from "ws";
import { Redis } from "ioredis";
import type { Server } from "node:http";

const redisUrl = process.env["REDIS_URL"] ?? "redis://localhost:6379";

// Track active subscriptions so we can clean up on disconnect
const subscriptions = new Map<WebSocket, Redis>();

/**
 * Attach a WebSocket server to the HTTP server.
 * Handles:
 *   - `/api/v1/stream/:scanId` -- live scan status updates
 *   - `/api/v1/stream/worker/:workerId` -- live worker log streaming
 */
export function attachWebSocketServer(server: Server): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);

    // Worker log stream: /api/v1/stream/worker/:workerId
    const workerMatch = url.pathname.match(
      /^\/api\/v1\/stream\/worker\/([a-zA-Z0-9_-]+)$/,
    );
    if (workerMatch) {
      const workerId = workerMatch[1]!;
      wss.handleUpgrade(request, socket, head, (ws) => {
        handleWorkerConnection(ws, workerId);
      });
      return;
    }

    // Scan status stream: /api/v1/stream/:scanId
    const scanMatch = url.pathname.match(/^\/api\/v1\/stream\/([a-zA-Z0-9-]+)$/);
    if (scanMatch) {
      const scanId = scanMatch[1]!;
      wss.handleUpgrade(request, socket, head, (ws) => {
        handleScanConnection(ws, scanId);
      });
      return;
    }

    socket.destroy();
  });
}

function handleScanConnection(ws: WebSocket, scanId: string): void {
  const subscriber = new Redis(redisUrl);
  subscriptions.set(ws, subscriber);

  const channel = `scan:${scanId}`;

  subscriber.subscribe(channel).catch((err: unknown) => {
    console.error(`Failed to subscribe to ${channel}:`, err);
  });

  subscriber.on("message", (_ch: string, message: string) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify({ type: "scan-update", scanId, data: JSON.parse(message) }));
    } catch {
      ws.send(JSON.stringify({ type: "scan-update", scanId, data: message }));
    }
  });

  ws.on("close", () => cleanup(ws));
}

function handleWorkerConnection(ws: WebSocket, workerId: string): void {
  const subscriber = new Redis(redisUrl);
  subscriptions.set(ws, subscriber);

  const channel = `worker:logs:${workerId}`;

  subscriber.subscribe(channel).catch((err: unknown) => {
    console.error(`Failed to subscribe to ${channel}:`, err);
  });

  subscriber.on("message", (_ch: string, message: string) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify({ type: "worker-log", workerId, data: JSON.parse(message) }));
    } catch {
      ws.send(JSON.stringify({ type: "worker-log", workerId, data: message }));
    }
  });

  ws.on("close", () => cleanup(ws));
}

function cleanup(ws: WebSocket): void {
  const sub = subscriptions.get(ws);
  if (sub) {
    sub.disconnect();
    subscriptions.delete(ws);
  }
}
