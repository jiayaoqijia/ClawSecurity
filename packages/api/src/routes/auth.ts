import { Hono } from "hono";
import {
  createUser,
  findByEmail,
  findByGitHubId,
  createGitHubUser,
  linkGitHubAccount,
  findByGoogleId,
  createGoogleUser,
  linkGoogleAccount,
  validatePassword,
  createApiKey,
  deleteApiKey,
  listApiKeys,
  toPublicUser,
} from "../services/user-service.js";
import { signToken, requireAuth } from "../middleware/auth.js";
import {
  generateState,
  getAuthorizationUrl,
  exchangeCodeForToken,
  getGitHubUser,
} from "../services/github-oauth.js";
import {
  generateGoogleState,
  getGoogleAuthorizationUrl,
  exchangeGoogleCodeForToken,
  getGoogleUser,
} from "../services/google-oauth.js";

const auth = new Hono();

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /register - Create a new user
auth.post("/register", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const { email, password, name } = body as {
    email?: unknown;
    password?: unknown;
    name?: unknown;
  };

  if (!email || typeof email !== "string" || !emailPattern.test(email)) {
    return c.json({ error: "A valid email is required", status: 400 }, 400);
  }
  if (!password || typeof password !== "string" || password.length < 8) {
    return c.json(
      { error: "Password must be at least 8 characters", status: 400 },
      400,
    );
  }
  if (name !== undefined && typeof name !== "string") {
    return c.json({ error: "name must be a string", status: 400 }, 400);
  }

  const existing = await findByEmail(email);
  if (existing) {
    return c.json({ error: "Email already registered", status: 409 }, 409);
  }

  const user = await createUser({
    email,
    password,
    name: typeof name === "string" ? name : undefined,
  });
  const token = await signToken(user.id);

  return c.json({ user, token }, 201);
});

// POST /login - Authenticate and get JWT
auth.post("/login", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const { email, password } = body as {
    email?: unknown;
    password?: unknown;
  };

  if (!email || typeof email !== "string") {
    return c.json({ error: "email is required", status: 400 }, 400);
  }
  if (!password || typeof password !== "string") {
    return c.json({ error: "password is required", status: 400 }, 400);
  }

  const user = await findByEmail(email);
  if (!user) {
    return c.json({ error: "Invalid email or password", status: 401 }, 401);
  }

  const valid = await validatePassword(user, password);
  if (!valid) {
    return c.json({ error: "Invalid email or password", status: 401 }, 401);
  }

  const token = await signToken(user.id);
  return c.json({ user: toPublicUser(user), token });
});

// GET /me - Get current user (requires auth)
auth.get("/me", requireAuth, async (c) => {
  const user = c.get("user");
  return c.json(user);
});

// POST /api-keys - Create a new API key (requires auth)
auth.post("/api-keys", requireAuth, async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const body = await c.req.json().catch(() => ({}));
  const { name, expiresAt } = body as {
    name?: unknown;
    expiresAt?: unknown;
  };

  if (!name || typeof name !== "string") {
    return c.json({ error: "name is required and must be a string", status: 400 }, 400);
  }

  let expiry: Date | undefined;
  if (expiresAt !== undefined) {
    const parsed = new Date(expiresAt as string);
    if (isNaN(parsed.getTime())) {
      return c.json({ error: "expiresAt must be a valid date", status: 400 }, 400);
    }
    expiry = parsed;
  }

  const result = await createApiKey(user.id, name, expiry);
  return c.json(result, 201);
});

// GET /api-keys - List API keys for current user (requires auth)
auth.get("/api-keys", requireAuth, async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const keys = await listApiKeys(user.id);
  return c.json(keys);
});

// DELETE /api-keys/:id - Delete an API key (requires auth)
auth.delete("/api-keys/:id", requireAuth, async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const keyId = c.req.param("id");
  const deleted = await deleteApiKey(keyId, user.id);
  if (!deleted) {
    return c.json({ error: "API key not found", status: 404 }, 404);
  }

  return c.json({ ok: true });
});

// In-memory state store for CSRF protection (short-lived)
const oauthStates = new Map<string, number>();

function cleanExpiredStates(): void {
  const now = Date.now();
  for (const [key, ts] of oauthStates) {
    if (now - ts > 10 * 60 * 1000) oauthStates.delete(key);
  }
}

// GET /github - Redirect to GitHub OAuth authorization
auth.get("/github", (c) => {
  cleanExpiredStates();
  const state = generateState();
  oauthStates.set(state, Date.now());

  const url = getAuthorizationUrl(state);
  return c.redirect(url);
});

// GET /github/authorize - Return authorization URL as JSON (API-friendly)
auth.get("/github/authorize", (c) => {
  cleanExpiredStates();
  const state = generateState();
  oauthStates.set(state, Date.now());

  const url = getAuthorizationUrl(state);
  return c.json({ url, state });
});

// GET /github/callback - Handle GitHub OAuth callback
auth.get("/github/callback", async (c) => {
  const code = c.req.query("code");
  const state = c.req.query("state");

  if (!code || typeof code !== "string") {
    return c.json({ error: "Missing code parameter", status: 400 }, 400);
  }
  if (!state || !oauthStates.has(state)) {
    return c.json({ error: "Invalid or expired state parameter", status: 400 }, 400);
  }

  oauthStates.delete(state);

  let accessToken: string;
  try {
    accessToken = await exchangeCodeForToken(code);
  } catch {
    return c.json({ error: "Failed to exchange code for token", status: 502 }, 502);
  }

  let ghUser: Awaited<ReturnType<typeof getGitHubUser>>;
  try {
    ghUser = await getGitHubUser(accessToken);
  } catch {
    return c.json({ error: "Failed to fetch GitHub user profile", status: 502 }, 502);
  }

  if (!ghUser.email) {
    return c.json({ error: "GitHub account has no verified email", status: 400 }, 400);
  }

  const githubIdStr = String(ghUser.id);

  // Check if user already exists by GitHub ID
  let existingUser = await findByGitHubId(githubIdStr);
  if (existingUser) {
    const token = await signToken(existingUser.id);
    return c.json({ user: toPublicUser(existingUser), token });
  }

  // Check if user exists by email - link GitHub account
  existingUser = await findByEmail(ghUser.email);
  if (existingUser) {
    await linkGitHubAccount(existingUser.id, githubIdStr, ghUser.avatar_url);
    const token = await signToken(existingUser.id);
    return c.json({ user: toPublicUser(existingUser), token });
  }

  // Create new user with GitHub profile
  const newUser = await createGitHubUser({
    email: ghUser.email,
    name: ghUser.name ?? ghUser.login,
    githubId: githubIdStr,
    avatarUrl: ghUser.avatar_url,
  });

  const token = await signToken(newUser.id);
  return c.json({ user: newUser, token }, 201);
});

// GET /google - Redirect to Google OAuth authorization
auth.get("/google", (c) => {
  cleanExpiredStates();
  const state = generateGoogleState();
  oauthStates.set(state, Date.now());

  const url = getGoogleAuthorizationUrl(state);
  return c.redirect(url);
});

// GET /google/authorize - Return authorization URL as JSON (API-friendly)
auth.get("/google/authorize", (c) => {
  cleanExpiredStates();
  const state = generateGoogleState();
  oauthStates.set(state, Date.now());

  const url = getGoogleAuthorizationUrl(state);
  return c.json({ url, state });
});

// GET /google/callback - Handle Google OAuth callback
auth.get("/google/callback", async (c) => {
  const code = c.req.query("code");
  const state = c.req.query("state");
  const frontendUrl = process.env["FRONTEND_URL"] ?? "";

  function errorResponse(msg: string, status: 400 | 502) {
    if (frontendUrl) {
      return c.redirect(`${frontendUrl}/login?error=${encodeURIComponent(msg)}`);
    }
    return c.json({ error: msg, status }, status);
  }

  function successResponse(user: ReturnType<typeof toPublicUser>, token: string, created: boolean) {
    if (frontendUrl) {
      return c.redirect(`${frontendUrl}/auth/callback?token=${encodeURIComponent(token)}`);
    }
    return c.json({ user, token }, created ? 201 : 200);
  }

  if (!code || typeof code !== "string") {
    return errorResponse("Missing code parameter", 400);
  }
  if (!state || !oauthStates.has(state)) {
    return errorResponse("Invalid or expired state parameter", 400);
  }

  oauthStates.delete(state);

  let accessToken: string;
  try {
    accessToken = await exchangeGoogleCodeForToken(code);
  } catch {
    return errorResponse("Failed to exchange code for token", 502);
  }

  let googleUser: Awaited<ReturnType<typeof getGoogleUser>>;
  try {
    googleUser = await getGoogleUser(accessToken);
  } catch {
    return errorResponse("Failed to fetch Google user profile", 502);
  }

  if (!googleUser.email || !googleUser.email_verified) {
    return errorResponse("Google account has no verified email", 400);
  }

  const googleId = googleUser.sub;

  // Check if user already exists by Google ID
  let existingUser = await findByGoogleId(googleId);
  if (existingUser) {
    const token = await signToken(existingUser.id);
    return successResponse(toPublicUser(existingUser), token, false);
  }

  // Check if user exists by email - link Google account
  existingUser = await findByEmail(googleUser.email);
  if (existingUser) {
    await linkGoogleAccount(existingUser.id, googleId, googleUser.picture ?? null);
    const token = await signToken(existingUser.id);
    return successResponse(toPublicUser(existingUser), token, false);
  }

  // Create new user with Google profile
  const newUser = await createGoogleUser({
    email: googleUser.email,
    name: googleUser.name ?? null,
    googleId,
    avatarUrl: googleUser.picture ?? null,
  });

  const token = await signToken(newUser.id);
  return successResponse(newUser, token, true);
});

export { auth };
