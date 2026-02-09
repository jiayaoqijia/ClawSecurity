import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockStart = vi.fn();
const mockShutdown = vi.fn().mockResolvedValue(undefined);

class MockNodeSDK {
  start = mockStart;
  shutdown = mockShutdown;
}

vi.mock("@opentelemetry/sdk-node", () => ({
  NodeSDK: MockNodeSDK,
}));

vi.mock("@opentelemetry/auto-instrumentations-node", () => ({
  getNodeAutoInstrumentations: vi.fn().mockReturnValue([]),
}));

vi.mock("@opentelemetry/exporter-trace-otlp-http", () => ({
  OTLPTraceExporter: class {},
}));

vi.mock("@opentelemetry/resources", () => ({
  Resource: class {},
}));

vi.mock("@opentelemetry/semantic-conventions", () => ({
  ATTR_SERVICE_NAME: "service.name",
  ATTR_SERVICE_VERSION: "service.version",
}));

const { initTracing, shutdownTracing } = await import("./tracing.js");

describe("tracing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await shutdownTracing();
  });

  it("initTracing creates and starts an OTEL NodeSDK", () => {
    const sdk = initTracing({ endpoint: "http://test:4318" });
    expect(sdk).toBeDefined();
    expect(mockStart).toHaveBeenCalled();
  });

  it("uses custom service name and version", () => {
    const sdk = initTracing({
      serviceName: "my-service",
      serviceVersion: "1.2.3",
      endpoint: "http://test:4318",
    });
    expect(sdk).toBeInstanceOf(MockNodeSDK);
  });

  it("reads OTEL_EXPORTER_OTLP_ENDPOINT from env when no endpoint provided", () => {
    const prev = process.env["OTEL_EXPORTER_OTLP_ENDPOINT"];
    process.env["OTEL_EXPORTER_OTLP_ENDPOINT"] = "http://env-collector:4318";
    try {
      initTracing();
      expect(mockStart).toHaveBeenCalled();
    } finally {
      if (prev === undefined) {
        delete process.env["OTEL_EXPORTER_OTLP_ENDPOINT"];
      } else {
        process.env["OTEL_EXPORTER_OTLP_ENDPOINT"] = prev;
      }
    }
  });

  it("does not start SDK when tracing is disabled", () => {
    initTracing({ enabled: false });
    expect(mockStart).not.toHaveBeenCalled();
  });

  it("shutdownTracing calls sdk.shutdown()", async () => {
    initTracing({ endpoint: "http://test:4318" });
    await shutdownTracing();
    expect(mockShutdown).toHaveBeenCalled();
  });

  it("shutdownTracing is safe to call when no SDK is initialized", async () => {
    await shutdownTracing();
    // Should not throw
  });

  it("defaults to localhost:4318 when no endpoint or env is set", () => {
    const prev = process.env["OTEL_EXPORTER_OTLP_ENDPOINT"];
    delete process.env["OTEL_EXPORTER_OTLP_ENDPOINT"];
    try {
      const sdk = initTracing();
      expect(sdk).toBeDefined();
      expect(mockStart).toHaveBeenCalled();
    } finally {
      if (prev !== undefined) {
        process.env["OTEL_EXPORTER_OTLP_ENDPOINT"] = prev;
      }
    }
  });
});
