import type { Metric } from "web-vitals";

export type WebVitalName = "LCP" | "FID" | "CLS" | "TTFB" | "INP";

export interface AnalyticsConfig {
  /** Remote endpoint to POST metrics to in production. */
  endpoint?: string;
  /** Enable console logging (defaults to true in dev). */
  debug?: boolean;
}

const isDev = process.env.NODE_ENV !== "production";

let config: AnalyticsConfig = {};

export function configureAnalytics(opts: AnalyticsConfig): void {
  config = { ...opts };
}

function sendMetric(metric: Metric): void {
  const shouldDebug = config.debug ?? isDev;
  if (shouldDebug) {
    console.log(`[WebVital] ${metric.name}:`, metric.value);
  }

  if (config.endpoint) {
    const body = JSON.stringify({
      name: metric.name,
      value: metric.value,
      rating: metric.rating,
      id: metric.id,
      navigationType: metric.navigationType,
    });

    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      navigator.sendBeacon(config.endpoint, body);
    } else {
      fetch(config.endpoint, {
        method: "POST",
        body,
        headers: { "Content-Type": "application/json" },
        keepalive: true,
      }).catch(() => {
        // Silently drop analytics failures
      });
    }
  }
}

/**
 * Register Web Vitals observers for LCP, FID, CLS, TTFB, and INP.
 * Call this once in your app's entry point or layout.
 */
export async function reportWebVitals(overrideConfig?: AnalyticsConfig): Promise<void> {
  if (overrideConfig) {
    configureAnalytics(overrideConfig);
  }

  const { onLCP, onFID, onCLS, onTTFB, onINP } = await import("web-vitals");

  onLCP(sendMetric);
  onFID(sendMetric);
  onCLS(sendMetric);
  onTTFB(sendMetric);
  onINP(sendMetric);
}

export { sendMetric as _sendMetricForTesting };
