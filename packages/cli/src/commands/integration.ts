import type { Command } from "commander";

interface GitHubRepo {
  id: string;
  repoUrl: string;
  webhookSecret?: string;
  createdAt: string;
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

function formatTable(repos: GitHubRepo[]): void {
  if (repos.length === 0) {
    console.log("No integrations found.");
    return;
  }

  const idWidth = 12;
  const repoWidth = 40;

  const header = [
    "ID".padEnd(idWidth),
    "REPO".padEnd(repoWidth),
    "CREATED",
  ].join("  ");

  const separator = "-".repeat(header.length);

  console.log(header);
  console.log(separator);

  for (const r of repos) {
    const id = r.id.length > idWidth ? r.id.slice(0, idWidth - 3) + "..." : r.id.padEnd(idWidth);
    const repo = r.repoUrl.length > repoWidth ? r.repoUrl.slice(0, repoWidth - 3) + "..." : r.repoUrl.padEnd(repoWidth);
    const line = [id, repo, r.createdAt].join("  ");
    console.log(line);
  }

  console.log(separator);
}

export function registerIntegrationCommand(program: Command): void {
  const integration = program
    .command("integration")
    .description("Manage GitHub integrations");

  integration
    .command("list")
    .description("List connected GitHub repositories")
    .option("--api-url <url>", "API base URL")
    .option("--api-key <key>", "API key for authentication")
    .option("--json", "Output raw JSON")
    .action(async (opts: { apiUrl?: string; apiKey?: string; json?: boolean }) => {
      const url = `${getApiUrl(opts)}/api/v1/github/repos`;
      const res = await fetch(url, { headers: getHeaders(opts) });

      if (!res.ok) {
        console.error(`Error: ${String(res.status)} ${res.statusText}`);
        process.exitCode = 1;
        return;
      }

      const repos: GitHubRepo[] = await res.json() as GitHubRepo[];

      if (opts.json) {
        console.log(JSON.stringify(repos, null, 2));
      } else {
        formatTable(repos);
      }
    });

  integration
    .command("add")
    .description("Add a GitHub repository integration")
    .requiredOption("--repo <url>", "Repository URL")
    .option("--api-url <url>", "API base URL")
    .option("--api-key <key>", "API key for authentication")
    .option("--json", "Output raw JSON")
    .action(async (opts: {
      repo: string;
      apiUrl?: string;
      apiKey?: string;
      json?: boolean;
    }) => {
      const url = `${getApiUrl(opts)}/api/v1/github/repos`;
      const res = await fetch(url, {
        method: "POST",
        headers: getHeaders(opts),
        body: JSON.stringify({ repoUrl: opts.repo }),
      });

      if (!res.ok) {
        console.error(`Error: ${String(res.status)} ${res.statusText}`);
        process.exitCode = 1;
        return;
      }

      const created = await res.json() as GitHubRepo;

      if (opts.json) {
        console.log(JSON.stringify(created, null, 2));
      } else {
        console.log(`Integration added: ${created.id}`);
        if (created.webhookSecret) {
          console.log(`Webhook secret: ${created.webhookSecret}`);
        }
      }
    });

  integration
    .command("remove")
    .description("Remove a GitHub repository integration")
    .argument("<id>", "Integration ID")
    .option("--api-url <url>", "API base URL")
    .option("--api-key <key>", "API key for authentication")
    .action(async (id: string, opts: { apiUrl?: string; apiKey?: string }) => {
      const url = `${getApiUrl(opts)}/api/v1/github/repos/${id}`;
      const res = await fetch(url, {
        method: "DELETE",
        headers: getHeaders(opts),
      });

      if (!res.ok) {
        console.error(`Error: ${String(res.status)} ${res.statusText}`);
        process.exitCode = 1;
        return;
      }

      console.log(`Integration ${id} removed.`);
    });
}
