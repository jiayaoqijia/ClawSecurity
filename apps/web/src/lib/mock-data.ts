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

export const mockFindings: Finding[] = [
  {
    id: "f1",
    title: "SQL Injection in user query",
    severity: "critical",
    file: "src/db/users.ts",
    line: 42,
    engine: "Semgrep",
    owasp: "A03:2021",
    description:
      "User input is directly concatenated into SQL query without parameterization.",
  },
  {
    id: "f2",
    title: "Hardcoded API key in config",
    severity: "critical",
    file: "src/config/api.ts",
    line: 15,
    engine: "Semgrep",
    owasp: "A07:2021",
    description:
      "API key is hardcoded in source code. Use environment variables instead.",
  },
  {
    id: "f3",
    title: "Prototype pollution via merge",
    severity: "high",
    file: "src/utils/merge.ts",
    line: 23,
    engine: "Semgrep",
    owasp: "A08:2021",
    description:
      "Deep merge function does not check for __proto__ or constructor keys.",
  },
  {
    id: "f4",
    title: "Missing rate limiting on auth",
    severity: "high",
    file: "src/routes/auth.ts",
    line: 8,
    engine: "Trivy",
    owasp: "A07:2021",
    description:
      "Authentication endpoint has no rate limiting, enabling brute force attacks.",
  },
  {
    id: "f5",
    title: "Insecure deserialization",
    severity: "high",
    file: "src/handlers/webhook.ts",
    line: 31,
    engine: "Bandit",
    owasp: "A08:2021",
    description: "JSON.parse on untrusted input without validation schema.",
  },
  {
    id: "f6",
    title: "Open redirect vulnerability",
    severity: "medium",
    file: "src/routes/redirect.ts",
    line: 12,
    engine: "Semgrep",
    owasp: "A01:2021",
    description:
      "Redirect URL is taken from user input without validation against allowed hosts.",
  },
  {
    id: "f7",
    title: "Missing CSRF protection",
    severity: "medium",
    file: "src/middleware/csrf.ts",
    line: 1,
    engine: "Trivy",
    owasp: "A01:2021",
    description:
      "State-changing POST endpoints lack CSRF token verification.",
  },
  {
    id: "f8",
    title: "Verbose error messages",
    severity: "low",
    file: "src/middleware/error.ts",
    line: 18,
    engine: "Semgrep",
    owasp: "A09:2021",
    description:
      "Stack traces are returned in error responses in production mode.",
  },
  {
    id: "f9",
    title: "Outdated dependency: lodash@4.17.20",
    severity: "medium",
    file: "package.json",
    line: 22,
    engine: "osv-scanner",
    owasp: "A06:2021",
    description:
      "Known prototype pollution vulnerability in lodash < 4.17.21.",
  },
  {
    id: "f10",
    title: "Missing Content-Security-Policy",
    severity: "low",
    file: "src/middleware/headers.ts",
    line: 5,
    engine: "Trivy",
    owasp: "A05:2021",
    description: "No Content-Security-Policy header is set on responses.",
  },
];

export const mockScans: Scan[] = [
  {
    id: "s1",
    repoUrl: "https://github.com/example/web-app",
    status: "completed",
    findingsCount: 10,
    criticalCount: 2,
    highCount: 3,
    mediumCount: 3,
    lowCount: 2,
    createdAt: "2026-02-09T08:30:00Z",
  },
  {
    id: "s2",
    repoUrl: "https://github.com/example/api-server",
    status: "running",
    findingsCount: 0,
    criticalCount: 0,
    highCount: 0,
    mediumCount: 0,
    lowCount: 0,
    createdAt: "2026-02-09T09:15:00Z",
  },
  {
    id: "s3",
    repoUrl: "https://github.com/example/cli-tool",
    status: "completed",
    findingsCount: 4,
    criticalCount: 0,
    highCount: 1,
    mediumCount: 2,
    lowCount: 1,
    createdAt: "2026-02-08T14:00:00Z",
  },
];

export const mockFix: Fix = {
  id: "fix1",
  findingId: "f1",
  title: "Parameterize SQL query to prevent injection",
  locCount: 8,
  price: 0.08,
  status: "preview",
  oldCode: `// src/db/users.ts
export async function getUser(db: Database, userId: string) {
  // VULNERABLE: Direct string concatenation in SQL
  const query = "SELECT * FROM users WHERE id = '" + userId + "'";
  const result = await db.query(query);
  return result.rows[0];
}`,
  newCode: `// src/db/users.ts
export async function getUser(db: Database, userId: string) {
  // FIXED: Parameterized query prevents SQL injection
  const query = "SELECT * FROM users WHERE id = $1";
  const result = await db.query(query, [userId]);
  return result.rows[0];
}`,
};

export const dashboardStats = {
  totalScans: 127,
  criticalFindings: 14,
  fixesApplied: 89,
  costSavings: 12400,
  healthScore: 78,
};
