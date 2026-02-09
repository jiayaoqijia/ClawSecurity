import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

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

// Allow running directly as a script: node --loader tsx migrate.ts
const isMain =
  process.argv[1] &&
  (process.argv[1].endsWith("migrate.ts") ||
    process.argv[1].endsWith("migrate.js"));

if (isMain) {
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
