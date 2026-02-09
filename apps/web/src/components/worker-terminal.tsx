"use client";

import { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import type { Terminal as XTermTerminal } from "@xterm/xterm";
import type { FitAddon as XTermFitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";

interface WorkerTerminalProps {
  lines?: string[];
  websocketUrl?: string;
  className?: string;
}

const levelColors: Record<string, string> = {
  info: "\x1b[36m",
  warn: "\x1b[33m",
  error: "\x1b[31m",
  debug: "\x1b[90m",
};

/** Format a structured log entry into a terminal-friendly ANSI string. */
function formatLogEntry(raw: string): string {
  try {
    const msg = JSON.parse(raw) as {
      type?: string;
      data?: { timestamp?: string; source?: string; level?: string; message?: string };
    };
    const entry = msg.data ?? msg;
    const d = entry as Record<string, unknown>;
    const ts = typeof d["timestamp"] === "string" ? d["timestamp"] : "";
    const source = typeof d["source"] === "string" ? d["source"] : "";
    const level = typeof d["level"] === "string" ? d["level"] : "info";
    const message = typeof d["message"] === "string" ? d["message"] : raw;

    const color = levelColors[level] ?? "\x1b[36m";
    const short = ts.slice(11, 19); // HH:MM:SS from ISO string
    return `\x1b[90m${short}\x1b[0m ${color}[${level.toUpperCase()}]\x1b[0m \x1b[34m${source}\x1b[0m ${message}`;
  } catch {
    return raw;
  }
}

function TerminalInner({ lines, websocketUrl, className }: WorkerTerminalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<XTermTerminal | null>(null);
  const fitAddonRef = useRef<XTermFitAddon | null>(null);

  useEffect(() => {
    let terminal: XTermTerminal | undefined;
    let fitAddon: XTermFitAddon | undefined;
    let ws: WebSocket | undefined;
    let disposed = false;

    async function init() {
      const xtermModule = await import("@xterm/xterm");
      const fitModule = await import("@xterm/addon-fit");

      if (disposed || !containerRef.current) return;

      terminal = new xtermModule.Terminal({
        theme: {
          background: "#0a0a0a",
          foreground: "#4ade80",
          cursor: "#4ade80",
          cursorAccent: "#0a0a0a",
          selectionBackground: "#4ade8040",
          black: "#0a0a0a",
          red: "#f87171",
          green: "#4ade80",
          yellow: "#facc15",
          blue: "#60a5fa",
          magenta: "#c084fc",
          cyan: "#22d3ee",
          white: "#e4e4e7",
          brightBlack: "#52525b",
          brightRed: "#fca5a5",
          brightGreen: "#86efac",
          brightYellow: "#fde047",
          brightBlue: "#93c5fd",
          brightMagenta: "#d8b4fe",
          brightCyan: "#67e8f9",
          brightWhite: "#fafafa",
        },
        fontFamily: "var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace",
        fontSize: 12,
        lineHeight: 1.4,
        cursorBlink: true,
        disableStdin: true,
        convertEol: true,
      });

      fitAddon = new fitModule.FitAddon();
      terminal.loadAddon(fitAddon);
      terminal.open(containerRef.current);
      fitAddon.fit();

      terminalRef.current = terminal;
      fitAddonRef.current = fitAddon;

      // Write static lines
      if (lines) {
        for (const line of lines) {
          terminal.writeln(line);
        }
      }

      // Connect WebSocket for live streaming
      if (websocketUrl) {
        ws = new WebSocket(websocketUrl);
        ws.onmessage = (event) => {
          const formatted = formatLogEntry(String(event.data));
          terminal?.writeln(formatted);
        };
        ws.onerror = () => {
          terminal?.writeln("\r\n\x1b[31m[Connection error]\x1b[0m");
        };
        ws.onclose = () => {
          terminal?.writeln("\r\n\x1b[33m[Connection closed]\x1b[0m");
        };
      }
    }

    init();

    const handleResize = () => {
      fitAddonRef.current?.fit();
    };
    window.addEventListener("resize", handleResize);

    return () => {
      disposed = true;
      window.removeEventListener("resize", handleResize);
      ws?.close();
      terminal?.dispose();
    };
  }, [lines, websocketUrl]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ minHeight: 160, background: "#0a0a0a", borderRadius: 8, padding: 4 }}
    />
  );
}

const DynamicTerminal = dynamic(
  () => Promise.resolve(TerminalInner),
  { ssr: false }
);

export function WorkerTerminal(props: WorkerTerminalProps) {
  return <DynamicTerminal {...props} />;
}
