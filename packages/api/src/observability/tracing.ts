import { NodeSDK } from "@opentelemetry/sdk-node";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";

let sdk: NodeSDK | null = null;

export interface TracingConfig {
  serviceName?: string;
  serviceVersion?: string;
  endpoint?: string;
  enabled?: boolean;
}

/**
 * Initialize OpenTelemetry distributed tracing with OTLP exporter.
 * Reads OTEL_EXPORTER_OTLP_ENDPOINT from env if no endpoint is provided.
 */
export function initTracing(config?: TracingConfig): NodeSDK {
  const enabled = config?.enabled ?? process.env["OTEL_TRACING_ENABLED"] !== "false";
  if (!enabled) {
    sdk = new NodeSDK({});
    return sdk;
  }

  const endpoint =
    config?.endpoint ?? process.env["OTEL_EXPORTER_OTLP_ENDPOINT"] ?? "http://localhost:4318";

  const traceExporter = new OTLPTraceExporter({
    url: `${endpoint}/v1/traces`,
  });

  sdk = new NodeSDK({
    serviceName: config?.serviceName ?? "clawsec-api",
    traceExporter,
    instrumentations: [
      getNodeAutoInstrumentations({
        "@opentelemetry/instrumentation-fs": { enabled: false },
      }),
    ],
  });

  sdk.start();
  return sdk;
}

/**
 * Gracefully shut down the OTEL SDK, flushing any pending spans.
 */
export async function shutdownTracing(): Promise<void> {
  if (sdk) {
    await sdk.shutdown();
    sdk = null;
  }
}
