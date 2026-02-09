/** Paginated response wrapper for list endpoints. */
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** Standard error response shape. */
export interface ErrorResponse {
  error: string;
  status: number;
}

/** Schedule record inferred from the schedules table. */
export interface Schedule {
  id: string;
  userId: string;
  repoUrl: string;
  cronExpression: string;
  engines: string[];
  enabled: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Input for creating a new scan schedule. */
export interface CreateScheduleInput {
  repoUrl: string;
  cronExpression: string;
  engines: string[];
  enabled?: boolean;
}

/** Input for updating an existing scan schedule. */
export interface UpdateScheduleInput {
  cronExpression?: string;
  engines?: string[];
  enabled?: boolean;
}

/** GitHub integration record inferred from the github_integrations table. */
export interface GithubIntegration {
  id: string;
  userId: string;
  repoUrl: string;
  webhookSecret: string;
  installationId: string | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Notification preferences record inferred from the notification_preferences table. */
export interface NotificationPreferences {
  id: string;
  userId: string;
  emailOnScanComplete: boolean;
  emailOnHighSeverity: boolean;
  slackWebhookUrl: string | null;
  createdAt: string;
  updatedAt: string;
}
