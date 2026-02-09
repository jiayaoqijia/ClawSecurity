import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { readdir, readFile } from "node:fs/promises";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export async function runMigrations() {
  const connectionString =
    process.env["DATABASE_URL"] ?? "postgres://localhost:5432/clawsec";

  const sql = postgres(connectionString, { max: 1 });
  const db = drizzle(sql);

  const migrationsFolder = resolve(__dirname, "migrations");

  await migrate(db, { migrationsFolder });
  await sql.end();
}

/**
 * Rollback the most recent migration by reading its SQL and applying reversal.
 * Looks for the latest migration folder, reads a `down.sql` if present,
 * and removes its entry from the drizzle migrations journal.
 *
 * Returns the name of the rolled-back migration, or null if no migration
 * could be rolled back.
 */
export async function rollbackMigration(): Promise<string | null> {
  const connectionString =
    process.env["DATABASE_URL"] ?? "postgres://localhost:5432/clawsec";

  const sql = postgres(connectionString, { max: 1 });
  const migrationsFolder = resolve(__dirname, "migrations");

  try {
    // List migration directories sorted descending to find the latest
    const entries = await readdir(migrationsFolder).catch(() => [] as string[]);
    const migrationDirs = entries
      .filter((e) => /^\d+/.test(e))
      .sort()
      .reverse();

    if (migrationDirs.length === 0) {
      return null;
    }

    const latest = migrationDirs[0]!;
    const downPath = resolve(migrationsFolder, latest, "down.sql");

    let downSql: string;
    try {
      downSql = await readFile(downPath, "utf-8");
    } catch {
      // No down.sql means rollback is not supported for this migration
      return null;
    }

    if (!downSql.trim()) {
      return null;
    }

    // Execute the down migration
    await sql.unsafe(downSql);

    // Remove the migration record from the drizzle journal table
    await sql.unsafe(
      `DELETE FROM drizzle_migrations WHERE name = $1`,
      [latest],
    );

    return latest;
  } finally {
    await sql.end();
  }
}

// Allow running directly as a script: node --loader tsx migrate.ts
const isMain =
  process.argv[1] &&
  (process.argv[1].endsWith("migrate.ts") ||
    process.argv[1].endsWith("migrate.js"));

if (isMain) {
  const command = process.argv[2];

  if (command === "rollback") {
    rollbackMigration()
      .then((name) => {
        if (name) {
          console.log(`Rolled back migration: ${name}`);
        } else {
          console.log("No migration to rollback");
        }
        process.exit(0);
      })
      .catch((err) => {
        console.error("Rollback failed:", err);
        process.exit(1);
      });
  } else {
    runMigrations()
      .then(() => {
        console.log("Migrations applied successfully");
        process.exit(0);
      })
      .catch((err) => {
        console.error("Migration failed:", err);
        process.exit(1);
      });
  }
}
