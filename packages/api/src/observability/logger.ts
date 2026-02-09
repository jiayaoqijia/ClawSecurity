import pino from "pino";

const isProduction = process.env["NODE_ENV"] === "production";

export const logger = pino({
  level: process.env["LOG_LEVEL"] ?? (isProduction ? "info" : "debug"),
  ...(isProduction
    ? {}
    : { transport: { target: "pino-pretty", options: { colorize: true } } }),
  base: { service: "clawsec-api" },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export function createChildLogger(name: string): pino.Logger {
  return logger.child({ component: name });
}
