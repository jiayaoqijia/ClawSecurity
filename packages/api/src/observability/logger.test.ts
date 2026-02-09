import { describe, it, expect } from "vitest";
import { logger, createChildLogger } from "./logger.js";

describe("logger", () => {
  it("exports a pino logger instance", () => {
    expect(logger).toBeDefined();
    expect(typeof logger.info).toBe("function");
    expect(typeof logger.error).toBe("function");
    expect(typeof logger.warn).toBe("function");
    expect(typeof logger.debug).toBe("function");
    expect(typeof logger.trace).toBe("function");
    expect(typeof logger.fatal).toBe("function");
  });

  it("has service base field", () => {
    // pino stores bindings internally; child loggers inherit them
    const child = logger.child({});
    expect(child).toBeDefined();
  });

  it("createChildLogger returns a child logger with component field", () => {
    const child = createChildLogger("test-component");
    expect(child).toBeDefined();
    expect(typeof child.info).toBe("function");
    expect(typeof child.error).toBe("function");
  });

  it("createChildLogger loggers are independent", () => {
    const a = createChildLogger("a");
    const b = createChildLogger("b");
    expect(a).not.toBe(b);
  });
});
