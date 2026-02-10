"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { submitDemoScan } from "@/lib/api";

type DemoState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "success"; scanId: string }
  | { kind: "error"; message: string };

export function DemoScanForm() {
  const [repoUrl, setRepoUrl] = useState("");
  const [state, setState] = useState<DemoState>({ kind: "idle" });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = repoUrl.trim();
    if (!trimmed) return;

    setState({ kind: "loading" });
    try {
      const result = await submitDemoScan(trimmed);
      setState({ kind: "success", scanId: result.scanId });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Something went wrong";
      setState({ kind: "error", message });
    }
  }

  return (
    <div data-testid="demo-scan-form">
      {state.kind === "success" ? (
        <div className="flex flex-col items-center gap-3">
          <CheckCircle2 className="h-8 w-8 text-green-500" />
          <p className="text-sm font-medium">Scan queued successfully!</p>
          <Button asChild size="sm">
            <Link href={`/scan/${state.scanId}`}>View Results</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            placeholder="https://github.com/owner/repo"
            className="flex-1 rounded-md border border-border bg-background px-4 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            disabled={state.kind === "loading"}
            aria-label="Repository URL"
          />
          <Button type="submit" disabled={state.kind === "loading" || !repoUrl.trim()}>
            {state.kind === "loading" ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Scanning...
              </>
            ) : (
              "Try It Free"
            )}
          </Button>
        </form>
      )}
      {state.kind === "error" && (
        <div className="mt-3 flex items-center gap-2 text-sm text-destructive" data-testid="demo-error">
          <AlertCircle className="h-4 w-4" />
          <span>{state.message}</span>
        </div>
      )}
    </div>
  );
}
