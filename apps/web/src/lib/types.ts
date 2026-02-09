export type Severity = "critical" | "high" | "medium" | "low";

export interface Finding {
  id: string;
  title: string;
  severity: Severity;
  file: string;
  line: number;
  engine: string;
  owasp: string;
  description: string;
}

export interface Scan {
  id: string;
  repoUrl: string;
  status: "pending" | "running" | "completed" | "failed";
  findingsCount: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  createdAt: string;
}

export interface Fix {
  id: string;
  findingId: string;
  title: string;
  locCount: number;
  price: number;
  status: "preview" | "paid" | "applied";
  oldCode: string;
  newCode: string;
}

export interface GithubIntegration {
  id: string;
  repoUrl: string;
  webhookSecret?: string;
  enabled: boolean;
  createdAt: string;
}

export interface Schedule {
  id: string;
  repoUrl: string;
  cronExpression: string;
  engines: string[];
  enabled: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  createdAt: string;
}

export interface NotificationSettings {
  emailOnScanComplete: boolean;
  emailOnHighSeverity: boolean;
  slackWebhookUrl: string | null;
}
