import type { Context, Next } from "hono";
import { jwtVerify, SignJWT } from "jose";
import { findById, findByApiKey, toPublicUser } from "../services/user-service.js";
import type { UserRecord } from "../services/user-service.js";

const JWT_SECRET_KEY = () => {
  const secret = process.env["JWT_SECRET"] ?? "clawsec-dev-secret-change-me";
  return new TextEncoder().encode(secret);
};

const JWT_EXPIRY = "24h";

export async function signToken(userId: string): Promise<string> {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(JWT_EXPIRY)
    .sign(JWT_SECRET_KEY());
}

export async function verifyToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET_KEY());
    return (payload.sub as string) ?? null;
  } catch {
    return null;
  }
}

// Augment Hono context with user
declare module "hono" {
  interface ContextVariableMap {
    user: UserRecord | null;
  }
}

export async function optionalAuth(c: Context, next: Next) {
  const authHeader = c.req.header("Authorization");
  if (!authHeader) {
    c.set("user", null);
    return next();
  }

  const user = await resolveUser(authHeader);
  c.set("user", user);
  return next();
}

export async function requireAuth(c: Context, next: Next) {
  const authHeader = c.req.header("Authorization");
  if (!authHeader) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const user = await resolveUser(authHeader);
  if (!user) {
    return c.json({ error: "Invalid or expired credentials", status: 401 }, 401);
  }

  c.set("user", user);
  return next();
}

async function resolveUser(authHeader: string): Promise<UserRecord | null> {
  // Bearer JWT token
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    const userId = await verifyToken(token);
    if (!userId) return null;
    const user = await findById(userId);
    return user ? toPublicUser(user) : null;
  }

  // API key
  if (authHeader.startsWith("ApiKey ")) {
    const key = authHeader.slice(7);
    if (!key) return null;
    const user = await findByApiKey(key);
    return user ? toPublicUser(user) : null;
  }

  return null;
}
