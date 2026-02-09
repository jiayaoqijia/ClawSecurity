import type { Command } from "commander";

interface Schedule {
  id: string;
  repoUrl: string;
  cron: string;
  enabled: boolean;
  nextRun: string;
  engines?: string[];
}

function getApiUrl(opts: { apiUrl?: string }): string {
  return opts.apiUrl || process.env.CLAWSEC_API_URL || "http://localhost:3001";
}

function getHeaders(opts: { apiKey?: string }): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const key = opts.apiKey || process.env.CLAWSEC_API_KEY;
  if (key) {
    headers["Authorization"] = `Bearer ${key}`;
  }
  return headers;
}

function formatTable(schedules: Schedule[]): void {
  if (schedules.length === 0) {
    console.log("No schedules found.");
    return;
  }

  const idWidth = 12;
  const repoWidth = 30;
  const cronWidth = 20;
  const enabledWidth = 10;

  const header = [
    "ID".padEnd(idWidth),
    "REPO".padEnd(repoWidth),
    "CRON".padEnd(cronWidth),
    "ENABLED".padEnd(enabledWidth),
    "NEXT RUN",
  ].join("  ");

  const separator = "-".repeat(header.length);

  console.log(header);
  console.log(separator);

  for (const s of schedules) {
    const id = s.id.length > idWidth ? s.id.slice(0, idWidth - 3) + "..." : s.id.padEnd(idWidth);
    const repo = s.repoUrl.length > repoWidth ? s.repoUrl.slice(0, repoWidth - 3) + "..." : s.repoUrl.padEnd(repoWidth);
    const line = [
      id,
      repo,
      s.cron.padEnd(cronWidth),
      (s.enabled ? "Yes" : "No").padEnd(enabledWidth),
      s.nextRun,
    ].join("  ");
    console.log(line);
  }

  console.log(separator);
}

export function registerScheduleCommand(program: Command): void {
  const schedule = program
    .command("schedule")
    .description("Manage scheduled scans");

  schedule
    .command("list")
    .description("List all scheduled scans")
    .option("--api-url <url>", "API base URL")
    .option("--api-key <key>", "API key for authentication")
    .option("--json", "Output raw JSON")
    .action(async (opts: { apiUrl?: string; apiKey?: string; json?: boolean }) => {
      const url = `${getApiUrl(opts)}/api/v1/schedules`;
      const res = await fetch(url, { headers: getHeaders(opts) });

      if (!res.ok) {
        console.error(`Error: ${String(res.status)} ${res.statusText}`);
        process.exitCode = 1;
        return;
      }

      const schedules: Schedule[] = await res.json() as Schedule[];

      if (opts.json) {
        console.log(JSON.stringify(schedules, null, 2));
      } else {
        formatTable(schedules);
      }
    });

  schedule
    .command("create")
    .description("Create a new scheduled scan")
    .requiredOption("--repo <url>", "Repository URL")
    .requiredOption("--cron <expr>", "Cron expression")
    .option("--engines <list>", "Comma-separated list of engines")
    .option("--api-url <url>", "API base URL")
    .option("--api-key <key>", "API key for authentication")
    .option("--json", "Output raw JSON")
    .action(async (opts: {
      repo: string;
      cron: string;
      engines?: string;
      apiUrl?: string;
      apiKey?: string;
      json?: boolean;
    }) => {
      const url = `${getApiUrl(opts)}/api/v1/schedules`;
      const body: Record<string, unknown> = {
        repoUrl: opts.repo,
        cron: opts.cron,
      };
      if (opts.engines) {
        body.engines = opts.engines.split(",").map((e) => e.trim());
      }

      const res = await fetch(url, {
        method: "POST",
        headers: getHeaders(opts),
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        console.error(`Error: ${String(res.status)} ${res.statusText}`);
        process.exitCode = 1;
        return;
      }

      const created = await res.json() as Schedule;

      if (opts.json) {
        console.log(JSON.stringify(created, null, 2));
      } else {
        console.log(`Schedule created: ${created.id}`);
      }
    });

  schedule
    .command("delete")
    .description("Delete a scheduled scan")
    .argument("<id>", "Schedule ID")
    .option("--api-url <url>", "API base URL")
    .option("--api-key <key>", "API key for authentication")
    .action(async (id: string, opts: { apiUrl?: string; apiKey?: string }) => {
      const url = `${getApiUrl(opts)}/api/v1/schedules/${id}`;
      const res = await fetch(url, {
        method: "DELETE",
        headers: getHeaders(opts),
      });

      if (!res.ok) {
        console.error(`Error: ${String(res.status)} ${res.statusText}`);
        process.exitCode = 1;
        return;
      }

      console.log(`Schedule ${id} deleted.`);
    });

  schedule
    .command("toggle")
    .description("Toggle a scheduled scan on/off")
    .argument("<id>", "Schedule ID")
    .option("--api-url <url>", "API base URL")
    .option("--api-key <key>", "API key for authentication")
    .option("--json", "Output raw JSON")
    .action(async (id: string, opts: { apiUrl?: string; apiKey?: string; json?: boolean }) => {
      const baseUrl = getApiUrl(opts);
      const headers = getHeaders(opts);

      // First, get current state
      const getRes = await fetch(`${baseUrl}/api/v1/schedules/${id}`, { headers });
      if (!getRes.ok) {
        console.error(`Error: ${String(getRes.status)} ${getRes.statusText}`);
        process.exitCode = 1;
        return;
      }

      const current = await getRes.json() as Schedule;

      // Toggle enabled
      const putRes = await fetch(`${baseUrl}/api/v1/schedules/${id}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ enabled: !current.enabled }),
      });

      if (!putRes.ok) {
        console.error(`Error: ${String(putRes.status)} ${putRes.statusText}`);
        process.exitCode = 1;
        return;
      }

      const updated = await putRes.json() as Schedule;

      if (opts.json) {
        console.log(JSON.stringify(updated, null, 2));
      } else {
        console.log(`Schedule ${id} ${updated.enabled ? "enabled" : "disabled"}.`);
      }
    });
}
