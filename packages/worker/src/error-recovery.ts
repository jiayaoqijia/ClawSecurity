/**
 * Error recovery utilities for Temporal worker activities.
 *
 * Provides exponential backoff, dead-letter pattern, and circuit breaker
 * for resilient external tool execution.
 */

export interface RetryOptions {
  /** Maximum number of retry attempts. Default: 3 */
  maxAttempts?: number;
  /** Initial delay in milliseconds before first retry. Default: 1000 */
  initialDelayMs?: number;
  /** Multiplier applied to the delay on each retry. Default: 2 */
  backoffMultiplier?: number;
  /** Maximum delay in milliseconds. Default: 30000 */
  maxDelayMs?: number;
}

export interface DeadLetterEntry {
  id: string;
  error: string;
  attempts: number;
  timestamp: string;
  input: unknown;
}

export interface CircuitBreakerOptions {
  /** Number of failures before the circuit opens. Default: 5 */
  failureThreshold?: number;
  /** Time in ms the circuit stays open before allowing a probe. Default: 60000 */
  resetTimeoutMs?: number;
}

type CircuitState = "closed" | "open" | "half-open";

/**
 * Execute a function with exponential backoff retries.
 * Throws the last error if all attempts are exhausted.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: RetryOptions = {},
): Promise<T> {
  const maxAttempts = opts.maxAttempts ?? 3;
  const initialDelayMs = opts.initialDelayMs ?? 1000;
  const backoffMultiplier = opts.backoffMultiplier ?? 2;
  const maxDelayMs = opts.maxDelayMs ?? 30_000;

  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt === maxAttempts) break;

      const delay = Math.min(
        initialDelayMs * Math.pow(backoffMultiplier, attempt - 1),
        maxDelayMs,
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  throw lastError!;
}

/**
 * In-memory dead-letter queue for failed jobs that exhausted retries.
 * In production, this would be backed by a persistent store.
 */
export class DeadLetterQueue {
  private entries: DeadLetterEntry[] = [];

  /** Add a failed job to the dead-letter queue. */
  add(id: string, error: Error, attempts: number, input: unknown): void {
    this.entries.push({
      id,
      error: error.message,
      attempts,
      timestamp: new Date().toISOString(),
      input,
    });
  }

  /** Get all entries in the dead-letter queue. */
  getAll(): DeadLetterEntry[] {
    return [...this.entries];
  }

  /** Get the count of entries. */
  size(): number {
    return this.entries.length;
  }

  /** Remove and return an entry by ID (for reprocessing). */
  remove(id: string): DeadLetterEntry | undefined {
    const index = this.entries.findIndex((e) => e.id === id);
    if (index === -1) return undefined;
    return this.entries.splice(index, 1)[0];
  }

  /** Clear all entries. */
  clear(): void {
    this.entries = [];
  }
}

/**
 * Circuit breaker to prevent repeated calls to a failing external service.
 * When failures exceed the threshold, the circuit opens and rejects calls
 * immediately until the reset timeout expires.
 */
export class CircuitBreaker {
  private state: CircuitState = "closed";
  private failureCount = 0;
  private lastFailureTime = 0;
  private failureThreshold: number;
  private resetTimeoutMs: number;

  constructor(opts: CircuitBreakerOptions = {}) {
    this.failureThreshold = opts.failureThreshold ?? 5;
    this.resetTimeoutMs = opts.resetTimeoutMs ?? 60_000;
  }

  /** Execute a function through the circuit breaker. */
  async exec<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === "open") {
      if (Date.now() - this.lastFailureTime >= this.resetTimeoutMs) {
        this.state = "half-open";
      } else {
        throw new Error("Circuit breaker is open");
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure();
      throw err;
    }
  }

  private onSuccess(): void {
    this.failureCount = 0;
    this.state = "closed";
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    if (this.failureCount >= this.failureThreshold) {
      this.state = "open";
    }
  }

  /** Get the current circuit state. */
  getState(): CircuitState {
    return this.state;
  }

  /** Get the current failure count. */
  getFailureCount(): number {
    return this.failureCount;
  }

  /** Reset the circuit breaker to closed state. */
  reset(): void {
    this.state = "closed";
    this.failureCount = 0;
    this.lastFailureTime = 0;
  }
}
