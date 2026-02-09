import type { Command } from "commander";

interface NotificationSettings {
  emailScanComplete: boolean;
  emailHighSeverity: boolean;
  slackWebhook: string | null;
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

function formatSettings(settings: NotificationSettings): void {
  console.log("Notification Settings:");
  console.log(`  Email on scan complete: ${settings.emailScanComplete ? "Yes" : "No"}`);
  console.log(`  Email on high severity: ${settings.emailHighSeverity ? "Yes" : "No"}`);
  console.log(`  Slack webhook:          ${settings.slackWebhook ?? "Not configured"}`);
}

export function registerSettingsCommand(program: Command): void {
  const settings = program
    .command("settings")
    .description("Manage notification settings");

  settings
    .command("show")
    .description("Show current notification settings")
    .option("--api-url <url>", "API base URL")
    .option("--api-key <key>", "API key for authentication")
    .option("--json", "Output raw JSON")
    .action(async (opts: { apiUrl?: string; apiKey?: string; json?: boolean }) => {
      const url = `${getApiUrl(opts)}/api/v1/notifications/settings`;
      const res = await fetch(url, { headers: getHeaders(opts) });

      if (!res.ok) {
        console.error(`Error: ${String(res.status)} ${res.statusText}`);
        process.exitCode = 1;
        return;
      }

      const data = await res.json() as NotificationSettings;

      if (opts.json) {
        console.log(JSON.stringify(data, null, 2));
      } else {
        formatSettings(data);
      }
    });

  settings
    .command("update")
    .description("Update notification settings")
    .option("--email-scan-complete <bool>", "Email on scan complete (true/false)")
    .option("--email-high-severity <bool>", "Email on high severity findings (true/false)")
    .option("--slack-webhook <url>", "Slack webhook URL")
    .option("--api-url <url>", "API base URL")
    .option("--api-key <key>", "API key for authentication")
    .option("--json", "Output raw JSON")
    .action(async (opts: {
      emailScanComplete?: string;
      emailHighSeverity?: string;
      slackWebhook?: string;
      apiUrl?: string;
      apiKey?: string;
      json?: boolean;
    }) => {
      const body: Record<string, unknown> = {};
      if (opts.emailScanComplete !== undefined) {
        body.emailScanComplete = opts.emailScanComplete === "true";
      }
      if (opts.emailHighSeverity !== undefined) {
        body.emailHighSeverity = opts.emailHighSeverity === "true";
      }
      if (opts.slackWebhook !== undefined) {
        body.slackWebhook = opts.slackWebhook;
      }

      const url = `${getApiUrl(opts)}/api/v1/notifications/settings`;
      const res = await fetch(url, {
        method: "PUT",
        headers: getHeaders(opts),
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        console.error(`Error: ${String(res.status)} ${res.statusText}`);
        process.exitCode = 1;
        return;
      }

      const data = await res.json() as NotificationSettings;

      if (opts.json) {
        console.log(JSON.stringify(data, null, 2));
      } else {
        console.log("Settings updated.");
        formatSettings(data);
      }
    });
}
