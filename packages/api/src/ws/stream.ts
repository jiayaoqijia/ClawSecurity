import { WebSocketServer, WebSocket } from "ws";
import { Redis } from "ioredis";
import type { Server } from "node:http";

const redisUrl = process.env["REDIS_URL"] ?? "redis://localhost:6379";

// Track active subscriptions so we can clean up on disconnect
const subscriptions = new Map<WebSocket, Redis>();

/**
 * Attach a WebSocket server to the HTTP server.
 * Handles `/api/v1/stream/:scanId` upgrade requests.
 */
export function attachWebSocketServer(server: Server): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
    const match = url.pathname.match(/^\/api\/v1\/stream\/([a-zA-Z0-9-]+)$/);

    if (!match) {
      socket.destroy();
      return;
    }

    const scanId = match[1]!;

    wss.handleUpgrade(request, socket, head, (ws) => {
      handleConnection(ws, scanId);
    });
  });
}

function handleConnection(ws: WebSocket, scanId: string): void {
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

  ws.on("close", () => {
    const sub = subscriptions.get(ws);
    if (sub) {
      sub.disconnect();
      subscriptions.delete(ws);
    }
  });
}
