import { eq } from "drizzle-orm";
import { hash, compare } from "bcryptjs";
import { randomBytes } from "node:crypto";
import { db } from "../db/index.js";
import { users, apiKeys } from "../db/schema.js";
import { createFreeSubscription } from "./subscription-service.js";

const BCRYPT_ROUNDS = 10;

export interface CreateUserInput {
  email: string;
  password: string;
  name?: string;
}

export interface UserRecord {
  id: string;
  email: string;
  name: string | null;
  role: string;
  createdAt: string;
}

export interface ApiKeyRecord {
  id: string;
  userId: string;
  name: string;
  expiresAt: string | null;
  createdAt: string;
}

function toUserRecord(row: typeof users.$inferSelect): UserRecord {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    createdAt: row.createdAt?.toISOString() ?? "",
  };
}

export async function createUser(input: CreateUserInput): Promise<UserRecord> {
  const passwordHash = await hash(input.password, BCRYPT_ROUNDS);

  const [user] = await db
    .insert(users)
    .values({
      email: input.email.toLowerCase().trim(),
      passwordHash,
      name: input.name ?? null,
    })
    .returning();

  if (!user) throw new Error("Failed to create user");

  // Create a free subscription for every new user
  await createFreeSubscription(user.id).catch(() => {
    // Non-fatal: subscription creation failure should not block registration
  });

  return toUserRecord(user);
}

export async function findByEmail(email: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email.toLowerCase().trim()));
  return user ?? null;
}

export async function findById(id: string) {
  const [user] = await db.select().from(users).where(eq(users.id, id));
  return user ?? null;
}

export async function findByApiKey(rawKey: string) {
  // We can't query by hash directly (bcrypt hashes differ each time),
  // so we fetch all non-expired keys and compare
  const rows = await db.select().from(apiKeys);

  for (const row of rows) {
    const matches = await compare(rawKey, row.keyHash);
    if (matches) {
      // Check expiry
      if (row.expiresAt && row.expiresAt < new Date()) {
        return null;
      }
      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.id, row.userId));
      return user ?? null;
    }
  }
  return null;
}

export async function validatePassword(
  user: typeof users.$inferSelect,
  password: string,
): Promise<boolean> {
  return compare(password, user.passwordHash);
}

export async function createApiKey(
  userId: string,
  name: string,
  expiresAt?: Date,
): Promise<{ key: string; record: ApiKeyRecord }> {
  const rawKey = randomBytes(32).toString("hex");
  const keyHash = await hash(rawKey, BCRYPT_ROUNDS);

  const [record] = await db
    .insert(apiKeys)
    .values({
      userId,
      keyHash,
      name,
      expiresAt: expiresAt ?? null,
    })
    .returning();

  if (!record) throw new Error("Failed to create API key");

  return {
    key: rawKey,
    record: {
      id: record.id,
      userId: record.userId,
      name: record.name,
      expiresAt: record.expiresAt?.toISOString() ?? null,
      createdAt: record.createdAt?.toISOString() ?? "",
    },
  };
}

export async function deleteApiKey(
  keyId: string,
  userId: string,
): Promise<boolean> {
  const [row] = await db
    .select()
    .from(apiKeys)
    .where(eq(apiKeys.id, keyId));

  if (!row || row.userId !== userId) return false;

  await db.delete(apiKeys).where(eq(apiKeys.id, keyId));
  return true;
}

export async function listApiKeys(userId: string): Promise<ApiKeyRecord[]> {
  const rows = await db
    .select()
    .from(apiKeys)
    .where(eq(apiKeys.userId, userId));

  return rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    name: r.name,
    expiresAt: r.expiresAt?.toISOString() ?? null,
    createdAt: r.createdAt?.toISOString() ?? "",
  }));
}

export async function findByGitHubId(githubId: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.githubId, githubId));
  return user ?? null;
}

export interface CreateGitHubUserInput {
  email: string;
  name: string | null;
  githubId: string;
  avatarUrl: string | null;
}

export async function createGitHubUser(input: CreateGitHubUserInput): Promise<UserRecord> {
  // GitHub users get a random password hash since they authenticate via OAuth
  const passwordHash = await hash(randomBytes(32).toString("hex"), BCRYPT_ROUNDS);

  const [user] = await db
    .insert(users)
    .values({
      email: input.email.toLowerCase().trim(),
      passwordHash,
      name: input.name,
      githubId: input.githubId,
      avatarUrl: input.avatarUrl,
    })
    .returning();

  if (!user) throw new Error("Failed to create GitHub user");

  // Create a free subscription for every new user
  await createFreeSubscription(user.id).catch(() => {
    // Non-fatal: subscription creation failure should not block registration
  });

  return toUserRecord(user);
}

export async function linkGitHubAccount(
  userId: string,
  githubId: string,
  avatarUrl: string | null,
): Promise<void> {
  await db
    .update(users)
    .set({ githubId, avatarUrl })
    .where(eq(users.id, userId));
}

export async function findByGoogleId(googleId: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.googleId, googleId));
  return user ?? null;
}

export interface CreateGoogleUserInput {
  email: string;
  name: string | null;
  googleId: string;
  avatarUrl: string | null;
}

export async function createGoogleUser(input: CreateGoogleUserInput): Promise<UserRecord> {
  // Google users get a random password hash since they authenticate via OAuth
  const passwordHash = await hash(randomBytes(32).toString("hex"), BCRYPT_ROUNDS);

  const [user] = await db
    .insert(users)
    .values({
      email: input.email.toLowerCase().trim(),
      passwordHash,
      name: input.name,
      googleId: input.googleId,
      avatarUrl: input.avatarUrl,
    })
    .returning();

  if (!user) throw new Error("Failed to create Google user");

  await createFreeSubscription(user.id).catch(() => {
    // Non-fatal: subscription creation failure should not block registration
  });

  return toUserRecord(user);
}

export async function linkGoogleAccount(
  userId: string,
  googleId: string,
  avatarUrl: string | null,
): Promise<void> {
  await db
    .update(users)
    .set({ googleId, avatarUrl })
    .where(eq(users.id, userId));
}

export function toPublicUser(user: typeof users.$inferSelect): UserRecord {
  return toUserRecord(user);
}
