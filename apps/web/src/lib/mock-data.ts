// Re-export types from the canonical location for backwards compatibility.
// New code should import from "@/lib/types" directly.
export type { Severity, Finding, Scan, Fix } from "@/lib/types";

import type { Finding, Fix } from "@/lib/types";

// Temporary mock data for fix pages until the fix listing API is implemented.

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
