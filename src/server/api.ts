/// <reference types="@cloudflare/workers-types" />
import { Hono } from "hono";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { neon } from "@neondatabase/serverless";
import {
  deleteSubscription,
  pushConfigured,
  saveSubscription,
  sendPushToUser,
  validSubscription,
  vapidPublicKey,
  type PushKind,
  type PushPayload,
} from "./push";

// Shared Hono API for Active Life Quest.
// Used by BOTH entry points, so auth / profile / beta / coach logic lives
// in exactly one place:
//   - Cloudflare Worker: src/worker.ts (serves dist/ + /api/*)
//   - Cloudflare Pages Function: functions/api/[[path]].ts
// Edge-safe: WebCrypto only, no Node APIs, no bcrypt.
// All responses are JSON. No stack traces are returned to clients.

export type Env = {
  DATABASE_URL?: string;
  SESSION_SECRET?: string;
  COACH_PIN_HASH?: string;
  // Bootstrap secret for setting the Coach PIN the FIRST time only
  // (when no PIN hash exists in settings and no COACH_PIN_HASH is
  // set). Without it, first-set is refused, so a stranger who finds
  // the URL first cannot claim Coach. Derek's PIN is already set, so
  // this is only a recovery path: set it in Cloudflare env, use it
  // once with the new PIN, then remove it.
  COACH_BOOTSTRAP_CODE?: string;
  // Beta code bootstrap / rotation. The code value lives ONLY here
  // (Cloudflare env) and in the beta_codes table, never in source.
  // Changing BETA_CODE (or BETA_USES / BETA_EXPIRES) in env and
  // redeploying rotates the code: on the next beta/settings request
  // the server retires every other code row and installs the env
  // code. A Coach-UI code change also retires the old code and is
  // NOT reverted by an unchanged env value (the server fingerprints
  // the env values it has already applied). See syncBetaFromEnv.
  BETA_CODE?: string;
  BETA_USES?: string;
  BETA_EXPIRES?: string;
  // Cloudflare R2 bucket for assessment videos, check-in videos and
  // progress photos. Bound in wrangler.toml as VIDEOS (bucket
  // active-life-quest-videos). VIDEOS is optional: the binding was
  // TEMPORARILY REMOVED from wrangler.toml on Nov 22, 2026 because
  // videos are deferred and the bucket does not exist yet (a deploy
  // with the binding fails when the bucket is missing). With no
  // binding, every video/photo endpoint returns a plain 503
  // "Video storage is not set up yet" and the assessment, check-in,
  // message and progress flows still finish fine without a file.
  // To re-enable videos, create the bucket first, then uncomment the
  // [[r2_buckets]] block in wrangler.toml and redeploy.
  VIDEOS?: R2Bucket;
  // Web Push (Dec 20, 2026), free only. Generate once with
  // scripts/generate-vapid.mjs (see NOTIFICATIONS.md), then set:
  //   VAPID_PUBLIC_KEY   plain variable (safe to show clients)
  //   VAPID_PRIVATE_KEY  secret, never in source or client code
  //   VAPID_SUBJECT      mailto: address for push services
  // Until all are set, notifications report "not set up yet" and
  // the app keeps working with in-app reminder cards only.
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
};

type Sql = ReturnType<typeof neon>;
type AppContext = Context<{ Bindings: Env }>;

type SessionUser = {
  id: string;
  email: string;
  displayName: string | null;
};

const SESSION_COOKIE = "alq_session";
const COACH_COOKIE = "alq_coach";
const SESSION_DAYS = 30;
const COACH_HOURS = 12;
const PROFILE_MAX_BYTES = 1_000_000;
const PBKDF2_ITERATIONS = 100_000;

export const app = new Hono<{ Bindings: Env }>();

// API responses carry health/profile data: never cache them, and do
// not let browsers sniff them into another content type. Applies to
// both entry points (Worker and Pages Function) because both mount
// this app.
app.use("/api/*", async (c, next) => {
  // CSRF defense in depth behind SameSite=Lax cookies: a browser
  // always sends Origin on a mutating fetch/form post, so a
  // cross-origin Origin (or Sec-Fetch-Site: cross-site) on a write
  // is never the app itself. Requests with no Origin (curl, health
  // checks) still pass; they carry no ambient cookie authority a
  // browser would attach.
  if (c.req.method !== "GET" && c.req.method !== "HEAD") {
    const origin = c.req.header("origin");
    let crossOrigin = c.req.header("sec-fetch-site") === "cross-site";
    if (origin) {
      try {
        crossOrigin = crossOrigin || new URL(origin).host !== new URL(c.req.url).host;
      } catch {
        crossOrigin = true;
      }
    }
    if (crossOrigin) {
      return apiError(c, 403, "CROSS_ORIGIN", "That request did not come from this app, so nothing was changed.");
    }
  }
  await next();
  c.header("Cache-Control", "no-store");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
});

// Every error body is { error, code }: `error` is plain words the
// client can show as-is, `code` is the stable machine-readable tag
// the client branches on (SESSION_EXPIRED vs INVALID_CREDENTIALS,
// PROFILE_STALE vs PROFILE_TOO_LARGE, and so on).
function apiError(
  c: AppContext,
  status: 400 | 401 | 403 | 404 | 409 | 413 | 429 | 500 | 503,
  code: string,
  error: string,
  extra?: Record<string, unknown>,
) {
  return c.json({ error, code, ...(extra ?? {}) }, status);
}

function sessionExpired(c: AppContext) {
  return apiError(c, 401, "SESSION_EXPIRED", "Your sign-in has expired. Sign in again to keep saving.");
}

function coachSessionExpired(c: AppContext) {
  return apiError(c, 401, "COACH_SESSION_EXPIRED", "Coach sign-in is required.");
}

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "Something went wrong. Please try again." }, 500);
});

app.notFound((c) => c.json({ error: "Not found." }, 404));

// ---------- crypto helpers (WebCrypto, PBKDF2-SHA256) ----------

function b64encode(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary);
}

function b64decode(input: string): Uint8Array {
  const binary = atob(input);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return hex(bytes);
}

async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    key,
    256,
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${b64encode(salt)}$${b64encode(new Uint8Array(bits))}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const parts = stored.split("$");
    if (parts.length !== 4 || parts[0] !== "pbkdf2") {
      return false;
    }
    const iterations = Number.parseInt(parts[1], 10);
    if (!Number.isFinite(iterations) || iterations <= 0) {
      return false;
    }
    const salt = b64decode(parts[2]);
    const expected = parts[3];
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
      key,
      256,
    );
    const actual = b64encode(new Uint8Array(bits));
    if (actual.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff === 0;
  } catch {
    return false;
  }
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return hex(new Uint8Array(digest));
}

// ---------- request helpers ----------

function getDb(c: AppContext): Sql | null {
  const url = c.env.DATABASE_URL;
  if (!url) {
    return null;
  }
  return neon(url);
}

function dbMissing(c: AppContext) {
  return apiError(c, 503, "DB_NOT_CONFIGURED", "The server is not set up yet. Try again later.");
}

function isSecure(c: AppContext): boolean {
  try {
    return new URL(c.req.url).protocol === "https:";
  } catch {
    return false;
  }
}

function cookieOptions(c: AppContext, maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: isSecure(c),
    sameSite: "Lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

async function readJson(
  c: AppContext,
): Promise<Record<string, unknown> | null> {
  try {
    // Bound the body before parsing: the largest legit body is a
    // profile PUT (PROFILE_MAX_BYTES plus its envelope). Without a
    // cap, an unauthenticated multi-megabyte JSON body is parsed
    // (and a huge password PBKDF2-hashed) before any check runs.
    const declared = Number(c.req.header("content-length") || 0);
    if (declared > PROFILE_MAX_BYTES + 200_000) return null;
    const text = await c.req.text();
    if (text.length > PROFILE_MAX_BYTES + 200_000) return null;
    const body: unknown = JSON.parse(text);
    if (body && typeof body === "object" && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Session ids are stored HASHED (SHA-256), like reset tokens: a
// database leak must not hand out live client or Coach sessions.
// Rows written before this change hold the raw id; lookups accept
// either form so nobody is signed out by the deploy, and the raw
// row is upgraded to the hash on first use.
async function createSession(db: Sql, userId: string): Promise<string> {
  const id = randomHex(32);
  const expires = new Date(
    Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();
  await db`INSERT INTO sessions (id, user_id, expires_at) VALUES (${await hashToken(id)}, ${userId}, ${expires})`;
  return id;
}

async function createCoachSession(db: Sql): Promise<string> {
  const id = randomHex(32);
  const expires = new Date(
    Date.now() + COACH_HOURS * 60 * 60 * 1000,
  ).toISOString();
  await db`INSERT INTO coach_sessions (id, expires_at) VALUES (${await hashToken(id)}, ${expires})`;
  return id;
}

async function getSessionUser(
  c: AppContext,
  db: Sql,
): Promise<SessionUser | null> {
  const sessionId = getCookie(c, SESSION_COOKIE);
  if (!sessionId) {
    return null;
  }
  const hashed = await hashToken(sessionId);
  const rows = (await db`SELECT u.id, u.email, u.display_name AS "displayName", s.id AS "sessionRowId"
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE (s.id = ${hashed} OR s.id = ${sessionId}) AND s.expires_at > now()`) as unknown as Array<SessionUser & { sessionRowId: string }>;
  if (rows.length === 0) return null;
  if (rows[0].sessionRowId === sessionId) {
    // Legacy raw row: upgrade it to the hash in place.
    try {
      await db`UPDATE sessions SET id = ${hashed} WHERE id = ${sessionId}`;
    } catch (e) {
      console.error("session hash upgrade failed", e);
    }
  }
  return rows[0];
}

async function requireSession(
  c: AppContext,
  db: Sql,
): Promise<SessionUser | null> {
  return getSessionUser(c, db);
}

async function hasCoachSession(c: AppContext, db: Sql): Promise<boolean> {
  const sessionId = getCookie(c, COACH_COOKIE);
  if (!sessionId) {
    return false;
  }
  const hashed = await hashToken(sessionId);
  const rows = (await db`SELECT id FROM coach_sessions
    WHERE (id = ${hashed} OR id = ${sessionId}) AND expires_at > now()`) as unknown as Array<{
    id: string;
  }>;
  if (rows.length > 0 && rows[0].id === sessionId) {
    try {
      await db`UPDATE coach_sessions SET id = ${hashed} WHERE id = ${sessionId}`;
    } catch (e) {
      console.error("coach session hash upgrade failed", e);
    }
  }
  return rows.length > 0;
}

async function getProfileDoc(
  db: Sql,
  userId: string,
): Promise<Record<string, unknown> | null> {
  const rows = (await db`SELECT data FROM profiles WHERE user_id = ${userId}`) as unknown as Array<{
    data: Record<string, unknown> | null;
  }>;
  if (rows.length === 0) {
    return null;
  }
  const stored = rows[0].data ?? {};
  // Legacy rows were stored wrapped as { data: profile }. Unwrap them.
  if (
    stored &&
    typeof stored === 'object' &&
    'data' in stored &&
    typeof (stored as Record<string, unknown>).data === 'object' &&
    (stored as Record<string, unknown>).data !== null &&
    !('assessmentDone' in stored)
  ) {
    return (stored as Record<string, unknown>).data as Record<string, unknown>;
  }
  return stored;
}

// Optimistic-concurrency version for the profile doc, stored inside
// the doc as serverVersion (no schema migration needed). Every
// server-side write bumps it: client PUTs, Coach writes, uploads,
// beta redeem. A client PUT that carries a version must match the
// stored version or it gets 409 PROFILE_STALE with the current doc,
// so a stale tab/device can never silently overwrite a Coach reply,
// approval, or nudge that landed after it loaded.
function profileVersion(doc: Record<string, unknown> | null | undefined): number {
  const v = doc?.serverVersion;
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

async function saveProfileDoc(
  db: Sql,
  userId: string,
  doc: Record<string, unknown>,
): Promise<number> {
  const nextVersion = profileVersion(doc) + 1;
  doc.serverVersion = nextVersion;
  const text = JSON.stringify(doc);
  await db`INSERT INTO profiles (user_id, data) VALUES (${userId}, ${text}::jsonb)
    ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`;
  return nextVersion;
}

function parseMaxUses(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function todayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

// ---------- rate limiting (DB-backed, $0) ----------
// One small table, created lazily so no migration step is needed on
// deploy. Keys are SHA-256 hashes of scope + IP (+ email/user where
// relevant), so raw IPs are never stored. Read-modify-write in JS:
// under a parallel guessing attack the count can lag by a request or
// two, which is fine at beta scale. Fail-open on a rate-table error
// (logged): a limiter bug must never lock Derek out of Coach, and
// the PIN/password checks themselves still run.

let auxTablesReady = false;
async function ensureAuxTables(db: Sql): Promise<void> {
  if (auxTablesReady) return;
  await db`CREATE TABLE IF NOT EXISTS rate_limits (
    key text PRIMARY KEY,
    failures int NOT NULL DEFAULT 0,
    lockouts int NOT NULL DEFAULT 0,
    window_start timestamptz NOT NULL DEFAULT now(),
    locked_until timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`;
  await db`CREATE TABLE IF NOT EXISTS beta_redemptions (
    code text NOT NULL,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    redeemed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id)
  )`;
  auxTablesReady = true;
}

function clientIp(c: AppContext): string {
  const cf = c.req.header("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = c.req.header("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return "unknown";
}

async function rateKey(scope: string, subject: string): Promise<string> {
  return `${scope}:${await hashToken(`${scope}|${subject}`)}`;
}

// Seconds left on a lockout for this key, or 0 when not locked.
async function rateLockRemaining(db: Sql, key: string): Promise<number> {
  try {
    await ensureAuxTables(db);
    const rows = (await db`SELECT locked_until AS "lockedUntil" FROM rate_limits WHERE key = ${key}`) as unknown as Array<{
      lockedUntil: string | null;
    }>;
    const until = rows[0]?.lockedUntil ? new Date(rows[0].lockedUntil).getTime() : 0;
    return until > Date.now() ? Math.ceil((until - Date.now()) / 1000) : 0;
  } catch (e) {
    console.error("rate limit check failed", e);
    return 0;
  }
}

type RatePolicy = { limit: number; windowSeconds: number; lockSeconds: number; escalate?: boolean };

// Record one failure/attempt. Returns lock seconds remaining after
// recording (0 = not locked yet). With escalate, each repeat lockout
// doubles, capped at 16x the base lock.
async function recordRateFailure(db: Sql, key: string, policy: RatePolicy): Promise<number> {
  try {
    await ensureAuxTables(db);
    const rows = (await db`SELECT failures, lockouts, window_start AS "windowStart", locked_until AS "lockedUntil"
      FROM rate_limits WHERE key = ${key}`) as unknown as Array<{
      failures: number;
      lockouts: number;
      windowStart: string;
      lockedUntil: string | null;
    }>;
    const now = Date.now();
    const row = rows[0];
    const lockedUntilMs = row?.lockedUntil ? new Date(row.lockedUntil).getTime() : 0;
    if (lockedUntilMs > now) return Math.ceil((lockedUntilMs - now) / 1000);
    const windowStartMs = row ? new Date(row.windowStart).getTime() : now;
    const inWindow = row && now - windowStartMs < policy.windowSeconds * 1000;
    const failures = inWindow ? row.failures + 1 : 1;
    let lockouts = row?.lockouts ?? 0;
    let lockedUntil: string | null = null;
    let remaining = 0;
    if (failures >= policy.limit) {
      const mult = policy.escalate ? Math.min(2 ** lockouts, 16) : 1;
      remaining = policy.lockSeconds * mult;
      lockedUntil = new Date(now + remaining * 1000).toISOString();
      lockouts += 1;
    }
    const windowStart = new Date(inWindow ? windowStartMs : now).toISOString();
    const storedFailures = lockedUntil ? 0 : failures;
    await db`INSERT INTO rate_limits (key, failures, lockouts, window_start, locked_until, updated_at)
      VALUES (${key}, ${storedFailures}, ${lockouts}, ${windowStart}, ${lockedUntil}, now())
      ON CONFLICT (key) DO UPDATE SET failures = EXCLUDED.failures, lockouts = EXCLUDED.lockouts,
        window_start = EXCLUDED.window_start, locked_until = EXCLUDED.locked_until, updated_at = now()`;
    return remaining;
  } catch (e) {
    console.error("rate limit record failed", e);
    return 0;
  }
}

async function clearRateLimit(db: Sql, key: string): Promise<void> {
  try {
    await ensureAuxTables(db);
    await db`DELETE FROM rate_limits WHERE key = ${key}`;
  } catch (e) {
    console.error("rate limit clear failed", e);
  }
}

function rateLimited(c: AppContext, retryAfterSeconds: number, what: string) {
  const mins = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  c.header("Retry-After", String(retryAfterSeconds));
  return apiError(
    c,
    429,
    "RATE_LIMITED",
    `Too many tries. Wait ${mins} minute${mins === 1 ? "" : "s"} and try ${what} again.`,
    { retryAfterSeconds },
  );
}

// ---------- workout safety mirrors (Dec 19, 2026 audit) ----------
// The server cannot import lib/store, so the gates that protect a
// coaching decision are mirrored here from the STORED doc, never the
// incoming one. Keep these in step with severeImbalanceForDoc,
// correctiveBlockActive, and currentWeekForDoc in lib/store.ts.
const RETEST_WEEKS_SERVER = [4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52];
// Economy mirrors (audit slice 3, Dec 20, 2026). The server cannot
// import lib/data, so the ids and boss table the save merge
// validates against are mirrored here. Keep in step with BADGES,
// ARMOR, and BOSS_ROUNDS in lib/data.ts: an id not listed here can
// never be stored, so a tampered client cannot invent badges or
// gear (or pad the badge count gear reads) with made-up strings.
const BADGE_IDS_SERVER = new Set([
  "three-in-a-row", "week-1-finished", "three-day-checkin", "full-sequence-week", "balance-breakthrough", "150-club",
  "phase-1-finisher", "phase-2-finisher", "phase-3-finisher", "first-pr", "five-prs", "two-to-three-strength",
  "cycle-1-finisher", "cycle-2-finisher", "cycle-3-finisher", "cycle-4-finisher", "year-finisher", "ten-prs",
  "twenty-five-workouts", "fifty-workouts", "two-week-checkin", "cardio-1000", "sleep-30", "measurement-tracker",
]);
const ARMOR_IDS_SERVER = new Set([
  "travelers-boots", "apprentice-gloves", "sturdy-belt", "trail-cloak", "iron-bracers", "wanderers-helm",
  "sturdy-pauldrons", "trail-leggings", "guardians-tabard", "veterans-chestplate", "peakforged-helm", "peakforged-chestplate",
  "peakforged-greaves", "peakforged-gauntlets", "stormforged-helm", "stormforged-chestplate", "stormforged-greaves", "stormforged-gauntlets",
  "blade-long-game", "bow-steady-steps", "staff-deep-rest", "trailwarden-cloak", "ember-shortblade", "riverstep-boots",
  "sunforged-chestplate", "stormcaller-longbow", "gauntlets-many-wins", "voidforged-greatblade", "mantle-long-road", "circlet-full-journey",
  "emberforged-helm", "emberforged-chestplate", "emberforged-greaves", "tideforged-helm", "tideforged-chestplate", "tideforged-greaves",
  "summitforged-helm", "summitforged-chestplate", "summitforged-greaves", "crown-year", "cloak-year", "boots-year",
  "epic-excalibur", "epic-stormhammer", "epic-starforged-blade", "epic-windrunner-bow", "epic-starfall-staff", "epic-vanguard-shield",
  "epic-truthbound-lasso", "epic-shadowstep-dagger", "epic-feral-claws", "epic-helm-mountain-king", "epic-helm-horned-north", "epic-helm-dragonlord",
  "epic-helm-winged-swift", "epic-helm-first-light",
]);
const BOSS_ROUNDS_SERVER: Array<{ id: string; week: number; maxHp: number; unlockPhase: number }> = [
  { id: "boss-week-4", week: 4, maxHp: 300, unlockPhase: 1 },
  { id: "boss-week-8", week: 8, maxHp: 400, unlockPhase: 2 },
  { id: "boss-week-12", week: 12, maxHp: 500, unlockPhase: 3 },
  { id: "boss-week-16", week: 16, maxHp: 550, unlockPhase: 3 },
  { id: "boss-week-20", week: 20, maxHp: 600, unlockPhase: 4 },
  { id: "boss-week-24", week: 24, maxHp: 650, unlockPhase: 4 },
  { id: "boss-week-28", week: 28, maxHp: 700, unlockPhase: 4 },
  { id: "boss-week-32", week: 32, maxHp: 750, unlockPhase: 4 },
  { id: "boss-week-36", week: 36, maxHp: 800, unlockPhase: 4 },
  { id: "boss-week-40", week: 40, maxHp: 850, unlockPhase: 4 },
  { id: "boss-week-44", week: 44, maxHp: 900, unlockPhase: 4 },
  { id: "boss-week-48", week: 48, maxHp: 950, unlockPhase: 4 },
  { id: "boss-week-52", week: 52, maxHp: 1000, unlockPhase: 4 },
];
// One save can only gain so much XP. The honest ceiling is a long
// offline stretch syncing at once (a perfect day is roughly 200 XP,
// so this is about two offline weeks); a single tampered PUT asking
// for a million XP lands at the cap instead. Repeated capped PUTs
// can still creep, which is why the award ledger stays on the
// before-charging list; this stops the one-shot level-30 forgery.
const XP_GAIN_CAP_PER_SAVE = 3000;
const CES_IDS_SERVER = ["feet-turn-out", "heel-rise", "overpronation", "knee-dominance", "knee-valgus", "knee-varus", "asymmetric-weight-shift", "excessive-anterior-pelvic-tilt", "excessive-forward-trunk-lean", "excessive-posterior-pelvic-tilt", "arms-fall-forward", "scapular-winging", "shoulder-elevation-forward-head", "shoulder-elevation-no-forward-head", "elbow-flexion", "non-neutral-wrist", "forward-head-posture"];

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
function asList(v: unknown): Array<Record<string, unknown>> {
  return Array.isArray(v) ? (v as Array<Record<string, unknown>>) : [];
}
function assessmentApprovedStored(doc: Record<string, unknown> | null): boolean {
  return !!doc && doc.assessmentDone === true && doc.assessmentStatus !== "pending" && doc.assessmentStatus !== "not-yet";
}

// Severe threshold, same shape as the client. Blank balance is not
// measured: a side at 0 never counts as a zero hold, and with no
// measured side the balance reason cannot fire.
function severeForStored(doc: Record<string, unknown>): boolean {
  const a = asRecord(doc.assessment);
  const findings = Array.isArray(a.findings) ? a.findings.length : 0;
  const poorForms = [a.squatForm, a.hingeForm, a.benchForm].filter((f) => f === "poor").length;
  const left = Number(a.balanceLeftSec || 0);
  const right = Number(a.balanceRightSec || 0);
  const measured = [left, right].filter((n) => Number.isFinite(n) && n > 0);
  const balanceMin = measured.length > 0 ? Math.min(...measured) : null;
  const healthCount =
    (Array.isArray(doc.healthFlags) ? doc.healthFlags.length : 0) +
    (Array.isArray(doc.contraindications) ? doc.contraindications.length : 0);
  if (findings >= 5) return true;
  if (findings >= 3 && poorForms >= 2) return true;
  if (findings >= 3 && balanceMin !== null && balanceMin < 10) return true;
  if (findings >= 4 && healthCount > 0) return true;
  return false;
}

// Corrective-first block from the stored doc. Release needs Derek's
// override for the current assessment, a clean approved retest, or
// an approved retest whose re-screen shows fewer findings than
// before. A balance-only improvement does not release it.
function correctiveBlockForStored(doc: Record<string, unknown> | null): boolean {
  if (!doc || !assessmentApprovedStored(doc)) return false;
  if (!severeForStored(doc)) return false;
  // An override granted before the latest assessment submission was
  // for the old screen and does not carry over a retake.
  if (doc.correctiveOverrideApproved === true) {
    const overrideAt = String(doc.correctiveOverrideAt || doc.correctiveOverrideReviewedAt || "");
    const submittedAt = String(doc.assessmentSubmittedAt || "");
    if (!overrideAt || !submittedAt || overrideAt >= submittedAt) return false;
  }
  const since = String(doc.assessmentApprovedAt || doc.assessmentReviewedAt || "");
  const currentFindings = Array.isArray(asRecord(doc.assessment).findings)
    ? (asRecord(doc.assessment).findings as unknown[]).length
    : 0;
  const released = asList(doc.retests).some((r) => {
    if (!r || typeof r !== "object" || r.status !== "approved") return false;
    if (since && String(r.date || "") < since) return false;
    if (r.clean === true) return true;
    // A not-clean retest releases the block only when its re-screen
    // shows fewer findings than before. Better balance alone does
    // not release it. Same rule as correctiveRetestImproved.
    if (!Array.isArray(r.findings)) return false;
    if (typeof r.previousFindingsCount === "number") {
      return r.findings.length < r.previousFindingsCount;
    }
    return r.findings.length < currentFindings;
  });
  return !released;
}

// Current journey week from the stored doc, mirroring
// currentWeekForDoc: anchor week plus elapsed weeks, held at the
// next unresolved retest week.
function currentWeekForStored(doc: Record<string, unknown> | null): number {
  if (!doc || !assessmentApprovedStored(doc)) return 1;
  const a = asRecord(doc.assessment);
  const startingPhase = Number(a.startingPhase || 1);
  const baseWeek = startingPhase >= 4 ? 13 : startingPhase === 3 ? 9 : startingPhase === 2 ? 5 : 1;
  const retests = asList(doc.retests);
  const resolved = retests.filter((r) => r && typeof r === "object" && r.status !== "pending");
  const floor = Math.min(52, Math.max(1, baseWeek, ...resolved.map((r) => Number(r.week || 0) + 1)));
  const parseMs = (v: unknown): number | null => {
    if (typeof v !== "string" || !v) return null;
    const t = new Date(v).getTime();
    return Number.isFinite(t) ? t : null;
  };
  const storedWeek = Number(doc.weekAnchorWeek || 0);
  const storedAt = parseMs(doc.weekAnchorAt);
  let anchorWeek = floor;
  let anchorMs: number;
  if (storedWeek >= floor && storedAt !== null) {
    anchorWeek = Math.min(52, storedWeek);
    anchorMs = storedAt;
  } else {
    const reviewTimes = [
      parseMs(doc.assessmentReviewedAt),
      ...resolved.map((r) => parseMs(r.reviewedAt)),
    ].filter((t): t is number => t !== null);
    anchorMs = reviewTimes.length > 0
      ? Math.max(...reviewTimes)
      : parseMs(doc.assessmentApprovedAt) ?? parseMs(doc.assessmentReviewedAt) ?? parseMs(doc.joinedAt) ?? Date.now();
  }
  const elapsedWeeks = Math.max(0, Math.floor((Date.now() - anchorMs) / (7 * 24 * 60 * 60 * 1000)));
  const resolvedWeeks = new Set(resolved.map((r) => Number(r.week || 0)));
  const gating = RETEST_WEEKS_SERVER.find((w) => w >= floor && !resolvedWeeks.has(w)) ?? 52;
  return Math.max(anchorWeek, Math.min(52, gating, anchorWeek + elapsedWeeks));
}

// Credited cardio minutes, mirroring cardioCreditMinutes in
// lib/store.ts. New HIIT entries carry intervalMinutes: only the
// hard minutes count double, the rest counts once. With no interval
// minutes logged, about a third of the session is taken as hard.
function cardioCreditForEntry(e: Record<string, unknown>): number {
  const mins = Number(e.minutes || 0);
  if (!Number.isFinite(mins) || mins <= 0) return 0;
  const capped = Math.min(mins, 600);
  if (e.zone !== "HIIT") return capped;
  const rawInterval = Number(e.intervalMinutes);
  const interval = Number.isFinite(rawInterval) && rawInterval >= 0 ? rawInterval : capped / 3;
  return Math.min(600, capped + Math.min(interval, capped));
}

// ---------- coach-written field merge ----------
// Fields only Derek (Coach endpoints) or the server itself writes.
// A client PUT never gets the last word on these, even from a legacy
// client that sends no version: the stored value wins, arrays merge
// by id. This is defense in depth behind the version check.
function mergeCoachFields(
  incoming: Record<string, unknown>,
  stored: Record<string, unknown> | null,
): void {
  // A missing stored doc is a fresh account, not a free pass: run
  // the same pins and economy checks against an empty doc.
  stored = stored ?? {};
  const pin = (field: string) => {
    if (field in stored) incoming[field] = stored[field];
    else delete incoming[field];
  };
  pin("phase5Approved");
  pin("correctiveOverrideApproved");
  pin("correctiveOverrideReviewedAt");
  pin("correctiveOverrideAt");
  // HIIT clearance and the pain-flag clear stamp are Coach-only. A
  // client save can never grant itself HIIT or clear its own pain
  // flag. A retake submission clears the HIIT clearance in the PUT
  // handler, after this merge, on purpose.
  pin("hiitClearedByCoach");
  pin("hiitClearedReviewedAt");
  pin("painClearedAt");
  pin("calorieCalcEnabled");
  pin("cesSheet");
  pin("balanceBaseline");
  pin("assessmentReviewedAt");
  // Program clock: assessmentApprovedAt and the week anchor are
  // written by Coach review (or derived once from the review date).
  // Left unpinned, a tampered client could move the anchor months
  // into the past and unlock every boss round and retest week at
  // once. Once stored they never move on a client save; before
  // they are stored, an anchor earlier than Derek's review, or a
  // week past the placement/retest floor, is clamped back.
  if (stored.assessmentApprovedAt || stored.weekAnchorAt || stored.weekAnchorWeek) {
    pin("assessmentApprovedAt");
    pin("weekAnchorAt");
    pin("weekAnchorWeek");
  } else if (typeof stored.assessmentReviewedAt === "string" && stored.assessmentReviewedAt) {
    const reviewedAt = stored.assessmentReviewedAt;
    if (typeof incoming.assessmentApprovedAt === "string" && incoming.assessmentApprovedAt < reviewedAt) {
      incoming.assessmentApprovedAt = reviewedAt;
    }
    if (typeof incoming.weekAnchorAt === "string" && incoming.weekAnchorAt < reviewedAt) {
      incoming.weekAnchorAt = reviewedAt;
    }
    const startingPhase = Number(asRecord(stored.assessment).startingPhase || 1);
    const baseWeek = startingPhase >= 4 ? 13 : startingPhase === 3 ? 9 : startingPhase === 2 ? 5 : 1;
    const floor = Math.min(52, Math.max(baseWeek, ...asList(stored.retests)
      .filter((r) => r && r.status !== "pending")
      .map((r) => Number(r.week || 0) + 1)));
    if (typeof incoming.weekAnchorWeek === "number" && incoming.weekAnchorWeek > floor) {
      incoming.weekAnchorWeek = floor;
    }
  }
  // Assessment status: a client may submit/resubmit (pending) or
  // retake (back to pending), but may never approve itself.
  if (incoming.assessmentStatus === "approved" && stored.assessmentStatus !== "approved") {
    if (stored.assessmentStatus === "pending" || stored.assessmentStatus === "not-yet") {
      incoming.assessmentStatus = stored.assessmentStatus;
    } else if (incoming.assessmentDone === true) {
      incoming.assessmentStatus = "pending";
    } else {
      delete incoming.assessmentStatus;
    }
  } else if (
    stored.assessmentStatus === "approved" &&
    incoming.assessmentStatus !== "pending"
  ) {
    incoming.assessmentStatus = "approved";
  } else if (
    (stored.assessmentStatus === "pending" || stored.assessmentStatus === "not-yet") &&
    incoming.assessmentStatus !== "pending"
  ) {
    // Dropping the status must not turn a pending assessment into a
    // legacy no-status doc, which counts as approved.
    incoming.assessmentStatus = stored.assessmentStatus;
  }
  // Phase: Coach retest approval raises it; the client week-13
  // cycle-back only lowers it. Cap the client at the stored value.
  const storedPhase = typeof stored.phaseOverride === "number" ? stored.phaseOverride : null;
  const incomingPhase = typeof incoming.phaseOverride === "number" ? incoming.phaseOverride : null;
  if (incomingPhase !== null && incomingPhase > Math.max(storedPhase ?? 0, 1)) {
    incoming.phaseOverride = storedPhase;
  }
  // Corrective steps only move forward (Coach retest approval).
  const storedCes = (stored.cesStep && typeof stored.cesStep === "object" ? stored.cesStep : {}) as Record<string, unknown>;
  const incomingCes = (incoming.cesStep && typeof incoming.cesStep === "object" ? incoming.cesStep : {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(storedCes)) {
    if (typeof v === "number" && (typeof incomingCes[k] !== "number" || (incomingCes[k] as number) < v)) {
      incomingCes[k] = v;
    }
  }
  if (Object.keys(incomingCes).length > 0) incoming.cesStep = incomingCes;
  // XP, badges, and gear never go backwards (a Coach retest approval
  // adds XP and badges; a stale client save must not erase them),
  // with one verified exception (Dec 19, 2026 dummy-proof round 2):
  // deleting a mistapped finished workout. The client leaves a
  // tombstone in deletedWorkouts; the decrease is permitted only
  // when the tombstone exactly matches the receipt stamped on the
  // STORED workout and that workout is gone from the incoming doc.
  // A consumed tombstone is dropped, so it can never pay out twice:
  // on a replay the stored workout is already gone and nothing
  // verifies. An unverified tombstone is kept only while it still
  // matches a stored workout that is still present (the deletion
  // has not landed yet); anything else is dropped. Kept tombstones
  // cap at 50.
  const cleanNum = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  };
  const cleanStrs = (v: unknown): string[] =>
    Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && !!x))] : [];
  const sameStrSet = (a: string[], b: string[]): boolean =>
    a.length === b.length && a.every((x) => b.includes(x));
  const storedWorkoutsById = new Map<string, Record<string, unknown>>();
  for (const w of asList(stored.workouts)) {
    if (w && typeof w === "object" && w.id != null) storedWorkoutsById.set(String(w.id), w);
  }
  const incomingWorkoutIds = new Set(
    asList(incoming.workouts)
      .filter((w) => w && typeof w === "object" && w.id != null)
      .map((w) => String(w.id)),
  );
  type Tombstone = { id: string; xpEarned: number; badgesEarned: string[]; gearEarned: string[]; deletedAt: string };
  const cleanTombstone = (t: Record<string, unknown>): Tombstone | null => {
    if (!t || typeof t !== "object" || typeof t.id !== "string" || !t.id) return null;
    return {
      id: t.id,
      xpEarned: cleanNum(t.xpEarned),
      badgesEarned: cleanStrs(t.badgesEarned),
      gearEarned: cleanStrs(t.gearEarned),
      deletedAt: typeof t.deletedAt === "string" ? t.deletedAt : "",
    };
  };
  const tombstonesById = new Map<string, Tombstone>();
  for (const t of [...asList(stored.deletedWorkouts), ...asList(incoming.deletedWorkouts)]) {
    const clean = cleanTombstone(t);
    if (clean) tombstonesById.set(clean.id, clean);
  }
  let xpAllowance = 0;
  const badgeRemovals = new Set<string>();
  const gearRemovals = new Set<string>();
  const keptTombstones: Tombstone[] = [];
  for (const t of tombstonesById.values()) {
    const storedWorkout = storedWorkoutsById.get(t.id);
    const receipt =
      storedWorkout && storedWorkout.receipt && typeof storedWorkout.receipt === "object" && !Array.isArray(storedWorkout.receipt)
        ? (storedWorkout.receipt as Record<string, unknown>)
        : null;
    const matchesReceipt =
      !!receipt &&
      t.xpEarned === cleanNum(receipt.xpEarned) &&
      sameStrSet(t.badgesEarned, cleanStrs(receipt.badgesEarned)) &&
      sameStrSet(t.gearEarned, cleanStrs(receipt.gearEarned));
    if (matchesReceipt && !incomingWorkoutIds.has(t.id)) {
      // Verified deletion: permit exactly the receipt decrease and
      // consume the tombstone.
      xpAllowance += t.xpEarned;
      for (const b of t.badgesEarned) badgeRemovals.add(b);
      for (const g of t.gearEarned) gearRemovals.add(g);
    } else if (matchesReceipt) {
      // Deletion has not landed in this save yet; keep the
      // tombstone so the save that removes the workout consumes it.
      keptTombstones.push(t);
    }
    // Anything else (no stored workout, no receipt, or a mismatch)
    // verifies nothing and is dropped.
  }
  incoming.deletedWorkouts = keptTombstones.slice(-50);
  // Quest undo (same resurrection bug, smaller stakes): undoing
  // today's balance / food / rest / corrective quest takes its XP
  // back off on the client, and the never-backwards rule used to
  // resurrect it on save. A stored quest entry that is gone from
  // the incoming doc, dated within the last 48 hours (undo only
  // ever targets today's entry; the window covers timezones),
  // permits a decrease of exactly what that quest paid: the
  // xpEarned stamp when the entry carries one (rest and corrective
  // days stamp it), else the fixed amount for the kind. Once the
  // entry is gone from the stored doc it can never pay out again.
  {
    const QUEST_XP: Record<string, number> = {
      "balance-quest": 15,
      "food-quest": 5,
      "rest-day": 5,
      "corrective-day": 10,
    };
    const incomingQuestIds = new Set(
      asList(incoming.quests)
        .filter((q) => q && typeof q === "object" && q.id != null)
        .map((q) => String(q.id)),
    );
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    for (const q of asList(stored.quests)) {
      if (!q || typeof q !== "object" || q.id == null || incomingQuestIds.has(String(q.id))) continue;
      const kind = typeof q.kind === "string" ? q.kind : "";
      if (!(kind in QUEST_XP)) continue;
      const when = new Date(String(q.date || "")).getTime();
      if (!Number.isFinite(when) || when < cutoff) continue;
      const stamped = cleanNum(q.xpEarned);
      xpAllowance += stamped > 0 ? Math.min(stamped, 20) : QUEST_XP[kind];
    }
  }
  // Paid-entry undo (audit slice 3): cardio, sleep, steps, and
  // measurement logs stamp xpGain on the entry, and undoing one
  // takes that XP back off on the client. The floor below used to
  // resurrect it on save while the entry stayed deleted, so
  // log -> undo -> re-log earned the same XP forever. A stored
  // entry gone from the incoming doc now permits a decrease of
  // exactly its stamped gain, capped at what that log can pay.
  // Once gone from the stored doc it can never pay out again.
  {
    const PAID_ENTRY_CAPS: Record<string, number> = {
      cardio: 15,
      sleep: 10,
      steps: 5,
      measurements: 5,
      // Tilda protein bonus (Dec 20, 2026): first protein meal of
      // the day stamps xpGain 5, undo takes it back.
      proteinMeals: 5,
    };
    for (const [field, cap] of Object.entries(PAID_ENTRY_CAPS)) {
      const incomingIds = new Set(
        asList(incoming[field])
          .filter((e) => e && typeof e === "object" && e.id != null)
          .map((e) => String(e.id)),
      );
      for (const e of asList(stored[field])) {
        if (!e || typeof e !== "object" || e.id == null || incomingIds.has(String(e.id))) continue;
        xpAllowance += Math.min(cleanNum(e.xpGain), cap);
      }
    }
  }
  // XP is a whole number, never negative, and one save gains at
  // most XP_GAIN_CAP_PER_SAVE over the stored total (see the
  // constant). The floor below still protects Coach-awarded XP
  // from a stale save.
  {
    const storedXp = cleanNum(stored.xp);
    const incomingXp = typeof incoming.xp === "number" && Number.isFinite(incoming.xp)
      ? Math.max(0, Math.floor(incoming.xp))
      : storedXp;
    incoming.xp = Math.min(incomingXp, storedXp + XP_GAIN_CAP_PER_SAVE);
  }
  if (typeof stored.xp === "number" && (typeof incoming.xp !== "number" || incoming.xp < stored.xp)) {
    // Floor, not a forced value: a save that deleted a workout and
    // also earned XP keeps the earnings, and a decrease larger than
    // the verified allowance is raised back to the floor.
    const floor = Math.max(0, stored.xp - xpAllowance);
    incoming.xp = typeof incoming.xp === "number" ? Math.max(incoming.xp, floor) : stored.xp;
  }
  const unionStrings = (field: string, removals?: Set<string>, known?: Set<string>) => {
    // Deduped and, for badges/gear, restricted to real ids:
    // duplicates used to survive the union and pad the badge count
    // gear thresholds read, and invented ids were stored forever.
    const clean = (list: unknown): string[] =>
      Array.isArray(list)
        ? [...new Set(list.filter((x): x is string => typeof x === "string" && (!known || known.has(x))))]
            .filter((x) => !removals || !removals.has(x))
        : [];
    const a = clean(incoming[field]);
    const b = clean(stored[field]);
    const seen = new Set(a);
    incoming[field] = [...a, ...b.filter((x) => !seen.has(x))];
  };
  // Verified removals are stripped from the incoming lists too, not
  // just permitted to be absent: a stale-save merge on the client
  // unions earned sets, which would otherwise resurrect a badge or
  // gear piece the deletion just took back. A piece still earned by
  // the remaining history recomputes back on the client.
  unionStrings("badges", badgeRemovals, BADGE_IDS_SERVER);
  unionStrings("armorEarned", gearRemovals, ARMOR_IDS_SERVER);
  unionStrings("armorEarnedEver", gearRemovals, ARMOR_IDS_SERVER);
  unionStrings("rarityEarned", gearRemovals, ARMOR_IDS_SERVER);
  // Streak milestones are paid once (7/14/30): union with the
  // stored set so deleting a paid milestone cannot re-earn it,
  // and drop any other value.
  {
    const paid = new Set([7, 14, 30]);
    const keep = (list: unknown): number[] =>
      Array.isArray(list) ? list.filter((x): x is number => typeof x === "number" && paid.has(x)) : [];
    incoming.streakBonuses = [...new Set([...keep(incoming.streakBonuses), ...keep(stored.streakBonuses)])].sort((a, b) => a - b);
  }
  // PRs: the same record twice is one record. Exact duplicates
  // (same move, weight, reps, day) collapse so PR-count gear and
  // badges cannot be padded by copying an entry.
  if (Array.isArray(incoming.prs)) {
    const seenPr = new Set<string>();
    incoming.prs = asList(incoming.prs).filter((pr) => {
      if (!pr || typeof pr !== "object") return false;
      const key = `${String(pr.exercise ?? "")}|${String(pr.weight ?? "")}|${String(pr.reps ?? "")}|${String(pr.date ?? "").slice(0, 10)}`;
      if (seenPr.has(key)) return false;
      seenPr.add(key);
      return true;
    });
  }
  // Mana is a 0-10 pool, level is derived from XP, and the daily
  // cast counters are small: clamp all three so a tampered save
  // cannot store mana 9999, a level the XP does not support, or a
  // negative cast count that buys extra attacks.
  {
    const clampInt = (v: unknown, lo: number, hi: number, fallback: number): number => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.floor(n))) : fallback;
    };
    incoming.mana = clampInt(incoming.mana, 0, 10, clampInt(stored.mana, 0, 10, 10));
    incoming.bossCastsToday = clampInt(incoming.bossCastsToday, 0, 15, 0);
    incoming.powerChargeUsed = clampInt(incoming.powerChargeUsed, 0, 1, 0);
    // Combat experience counters: small clamps, day keys validated,
    // toggles boolean. Bonuses are recomputed and capped client-side
    // in recordCast, so these can never buy extra damage.
    incoming.combatComboCount = clampInt(incoming.combatComboCount, 0, 365, 0);
    incoming.combatComboBest = clampInt(incoming.combatComboBest, 0, 365, 0);
    for (const f of ["combatComboDay", "combatAssistDay"]) {
      if (typeof incoming[f] !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(incoming[f] as string)) incoming[f] = "";
    }
    incoming.combatSound = incoming.combatSound === true;
    incoming.combatHaptics = incoming.combatHaptics === true;
    let level = 1;
    let need = 100;
    let remaining = cleanNum(incoming.xp);
    while (remaining >= need && level < 30) {
      remaining -= need;
      level += 1;
      need = 100 + (level - 1) * 25;
    }
    incoming.level = level;
  }
  // Boss HP: known rounds only, whole numbers inside the round's
  // HP, never healing back up, and a round the STORED profile has
  // not unlocked (approval, phase, and week all read from stored,
  // never incoming) cannot lose HP at all. Before, one tampered
  // save set every boss to 0 and collected the boss gear.
  {
    const storedHp = asRecord(stored.bossHp);
    const incomingHp = asRecord(incoming.bossHp);
    const approved = assessmentApprovedStored(stored);
    const phase = correctiveBlockForStored(stored)
      ? 1
      : Number(stored.phaseOverride || asRecord(stored.assessment).startingPhase || 1);
    const week = currentWeekForStored(stored);
    const nextHp: Record<string, number> = {};
    // Total damage one save can deal across every round. A perfect
    // day of casts is a few hundred damage; this allows a short
    // offline stretch to sync at once while stopping a one-save
    // clear of a late boss. Excess damage is held back (HP stays
    // higher), never the whole save.
    let damageBudget = 600;
    for (const boss of BOSS_ROUNDS_SERVER) {
      const storedVal = typeof storedHp[boss.id] === "number" && Number.isFinite(storedHp[boss.id] as number)
        ? Math.max(0, Math.min(boss.maxHp, Math.floor(storedHp[boss.id] as number)))
        : null;
      const unlocked = approved && phase >= boss.unlockPhase && week >= boss.week;
      if (!unlocked) {
        if (storedVal !== null) nextHp[boss.id] = storedVal;
        continue;
      }
      const incomingVal = typeof incomingHp[boss.id] === "number" && Number.isFinite(incomingHp[boss.id] as number)
        ? Math.max(0, Math.min(boss.maxHp, Math.floor(incomingHp[boss.id] as number)))
        : null;
      const ceiling = storedVal ?? boss.maxHp;
      let value = incomingVal === null ? storedVal : Math.min(incomingVal, ceiling);
      if (value !== null && value < ceiling) {
        const dealt = ceiling - value;
        if (dealt > damageBudget) value = ceiling - damageBudget;
        damageBudget -= Math.min(dealt, damageBudget);
      }
      if (value !== null) nextHp[boss.id] = value;
    }
    incoming.bossHp = nextHp;
  }
  // Messages: Coach reply / call confirmation pinned by message id;
  // a stored message missing from the incoming doc is restored.
  const mergeById = (
    field: string,
    pinFields: string[],
    orFields: string[] = [],
  ) => {
    const storedList = Array.isArray(stored[field]) ? (stored[field] as Array<Record<string, unknown>>) : [];
    if (storedList.length === 0) return;
    const incomingList = Array.isArray(incoming[field]) ? (incoming[field] as Array<Record<string, unknown>>) : [];
    const byId = new Map<string, Record<string, unknown>>();
    for (const e of incomingList) {
      if (e && typeof e === "object" && e.id != null) byId.set(String(e.id), e);
    }
    for (const se of storedList) {
      if (!se || typeof se !== "object" || se.id == null) continue;
      const ie = byId.get(String(se.id));
      if (!ie) {
        incomingList.push(se);
        continue;
      }
      for (const f of pinFields) {
        if (f in se) ie[f] = se[f];
        else if (f === "coachReply" || f === "repliedAt" || f === "sender" || f === "readByCoachAt") {
          // No stored value: an incoming one is client-forged
          // (a reply, a Derek sender stamp, or a seen receipt).
          delete ie[f];
        }
      }
      for (const f of orFields) {
        if (se[f] === true) ie[f] = true;
      }
    }
    incoming[field] = incomingList;
  };
  // Thread fields (Dec 20, 2026): sender and readByCoachAt are
  // Coach-written and pinned from the stored record, so a client
  // save cannot forge a Derek bubble or a seen receipt.
  // readByClientAt is client-written; once read it stays read, so
  // a stale save cannot un-read a reply.
  mergeById("messages", ["coachReply", "repliedAt", "callStatus", "callTime", "sender", "readByCoachAt"]);
  {
    const storedById = new Map(
      (Array.isArray(stored.messages) ? (stored.messages as Array<Record<string, unknown>>) : [])
        .filter((m) => m && typeof m === "object" && m.id != null)
        .map((m) => [String(m.id), m]),
    );
    const list = Array.isArray(incoming.messages) ? (incoming.messages as Array<Record<string, unknown>>) : [];
    for (const m of list) {
      if (!m || typeof m !== "object") continue;
      const se = storedById.get(String(m.id));
      if (se?.readByClientAt && !m.readByClientAt) m.readByClientAt = se.readByClientAt;
    }
  }
  // Nutrition journal (Dec 20, 2026): client-written, Coach-read. A
  // stored day missing from a stale save is restored; edits to the
  // same day (same id) win.
  mergeById("nutritionJournal", []);
  // Plateau prompt choices: a stale save must not resurrect a prompt
  // the client snoozed or dismissed, or lose a journal/message stamp.
  {
    const storedSt = stored.nutritionPlateau && typeof stored.nutritionPlateau === "object" ? stored.nutritionPlateau as Record<string, unknown> : {};
    const incomingSt = incoming.nutritionPlateau && typeof incoming.nutritionPlateau === "object" ? incoming.nutritionPlateau as Record<string, unknown> : {};
    const mergedSt: Record<string, unknown> = { ...storedSt, ...incomingSt };
    const later = (a: unknown, b: unknown) => String(a || "") >= String(b || "") ? a : b;
    if (later(storedSt.snoozedUntil, incomingSt.snoozedUntil)) {
      mergedSt.snoozedUntil = later(storedSt.snoozedUntil, incomingSt.snoozedUntil);
    }
    // Dismissal and message stamps keep the key from the same save
    // as the later stamp, so a stale save cannot pair an old key
    // with a newer dismissal or message.
    for (const [dateField, keyField] of [["dismissedAt", "dismissedKey"], ["messageSentAt", "messageKey"]] as const) {
      const storedWins = String(storedSt[dateField] || "") >= String(incomingSt[dateField] || "");
      const winner = storedWins ? storedSt : incomingSt;
      const loser = storedWins ? incomingSt : storedSt;
      if (winner[dateField]) mergedSt[dateField] = winner[dateField];
      const key = winner[keyField] || loser[keyField];
      if (key) mergedSt[keyField] = key;
    }
    // Journal cycle: the later start wins, so a fresh journal started
    // for a new plateau is not undone by a stale save carrying the
    // old start, and a completion stamp from before that start (the
    // previous cycle) is dropped instead of resurrected onto the new
    // cycle. A completion at/after the start is kept, later wins.
    const journalStartedAt = later(storedSt.journalStartedAt, incomingSt.journalStartedAt);
    if (journalStartedAt) mergedSt.journalStartedAt = journalStartedAt;
    const journalCompletedAt = later(storedSt.journalCompletedAt, incomingSt.journalCompletedAt);
    if (journalCompletedAt && (!journalStartedAt || String(journalCompletedAt) >= String(journalStartedAt))) {
      mergedSt.journalCompletedAt = journalCompletedAt;
    } else {
      delete mergedSt.journalCompletedAt;
    }
    incoming.nutritionPlateau = mergedSt;
  }
  // A brand-new incoming message cannot arrive with a Coach reply or
  // a confirmed call already attached.
  {
    const storedIds = new Set(
      (Array.isArray(stored.messages) ? (stored.messages as Array<Record<string, unknown>>) : [])
        .map((m) => String(m?.id)),
    );
    const list = Array.isArray(incoming.messages) ? (incoming.messages as Array<Record<string, unknown>>) : [];
    for (const m of list) {
      if (!m || typeof m !== "object" || storedIds.has(String(m.id))) continue;
      delete m.coachReply;
      delete m.repliedAt;
      // A brand-new client message cannot arrive as a Derek bubble
      // or already seen by Derek.
      delete m.sender;
      delete m.readByCoachAt;
      delete m.readByClientAt;
      if (m.callStatus === "confirmed") {
        delete m.callStatus;
        delete m.callTime;
      }
    }
  }
  // Nudges are Coach-written; the client only marks them read. An
  // incoming nudge Derek never sent is dropped.
  mergeById("nudges", ["text", "date", "createdAt"], ["read"]);
  {
    const storedIds = new Set(
      (Array.isArray(stored.nudges) ? (stored.nudges as Array<Record<string, unknown>>) : [])
        .map((n) => String(n?.id)),
    );
    if (Array.isArray(incoming.nudges)) {
      incoming.nudges = (incoming.nudges as Array<Record<string, unknown>>).filter(
        (n) => n && typeof n === "object" && storedIds.has(String(n.id)),
      );
    }
  }
  // Pain reports: the client adds them, Derek reads and clears the
  // flag in Coach. A stored report missing from a stale save is
  // restored, and a stored report cannot be edited or deleted by a
  // client save. New incoming reports are kept.
  {
    const painKey = (r: Record<string, unknown>) =>
      r.id != null ? `id:${String(r.id)}` : `k:${String(r.date ?? "")}:${String(r.exerciseId ?? r.exerciseName ?? r.move ?? "")}:${String(r.note ?? r.text ?? "")}`;
    const storedPain = asList(stored.painReports).filter((r) => r && typeof r === "object");
    if (storedPain.length > 0) {
      const incomingPain = asList(incoming.painReports).filter((r) => r && typeof r === "object");
      const storedByKey = new Map(storedPain.map((r) => [painKey(r), r]));
      const merged = incomingPain.map((r) => storedByKey.get(painKey(r)) ?? r);
      const mergedKeys = new Set(merged.map(painKey));
      for (const r of storedPain) {
        if (!mergedKeys.has(painKey(r))) merged.push(r);
      }
      incoming.painReports = merged;
    }
  }
  // Upload metadata is server-written; never let a stale save drop
  // it, and never accept metadata for an upload that never happened.
  mergeById("assessmentVideos", ["key", "label", "date", "week", "sizeBytes", "contentType"]);
  mergeById("progressPhotos", ["key", "date", "note", "sizeBytes", "contentType"]);
  for (const field of ["assessmentVideos", "progressPhotos"] as const) {
    const storedIds = new Set(
      (Array.isArray(stored[field]) ? (stored[field] as Array<Record<string, unknown>>) : [])
        .map((v) => String(v?.id)),
    );
    if (Array.isArray(incoming[field])) {
      incoming[field] = (incoming[field] as Array<Record<string, unknown>>).filter(
        (v) => v && typeof v === "object" && storedIds.has(String(v.id)),
      );
    }
  }
  // Retests: review outcome pinned by id (fallback week+date); a
  // client-claimed approval with no stored review is downgraded.
  const storedRetests = Array.isArray(stored.retests) ? (stored.retests as Array<Record<string, unknown>>) : [];
  const incomingRetests = Array.isArray(incoming.retests) ? (incoming.retests as Array<Record<string, unknown>>) : [];
  const retestKey = (r: Record<string, unknown>) =>
    r.id != null ? `id:${String(r.id)}` : `w:${String(r.week)}:${String(r.date ?? "")}`;
  const storedByKey = new Map(storedRetests.filter((r) => r && typeof r === "object").map((r) => [retestKey(r), r]));
  for (const ir of incomingRetests) {
    if (!ir || typeof ir !== "object") continue;
    const sr = storedByKey.get(retestKey(ir));
    if (sr && (sr.status === "approved" || sr.status === "not-yet")) {
      ir.status = sr.status;
      if ("reviewedAt" in sr) ir.reviewedAt = sr.reviewedAt;
    } else if (ir.status === "approved" || ir.status === "not-yet") {
      ir.status = "pending";
      delete ir.reviewedAt;
    }
  }
  const incomingKeys = new Set(incomingRetests.filter((r) => r && typeof r === "object").map(retestKey));
  for (const sr of storedRetests) {
    if (sr && typeof sr === "object" && (sr.status === "approved" || sr.status === "not-yet") && !incomingKeys.has(retestKey(sr))) {
      incomingRetests.push(sr);
    }
  }
  if (incomingRetests.length > 0 || storedRetests.length > 0) incoming.retests = incomingRetests;
  // Trial start: once stored it never moves; a future-dated start
  // (clock tampering to stretch the trial) is clamped to now.
  if (typeof stored.trialStartedAt === "string" && stored.trialStartedAt) {
    incoming.trialStartedAt = stored.trialStartedAt;
  } else if (typeof incoming.trialStartedAt === "string" && incoming.trialStartedAt) {
    const t = new Date(incoming.trialStartedAt).getTime();
    if (!Number.isFinite(t) || t > Date.now() + 5 * 60 * 1000) {
      incoming.trialStartedAt = new Date().toISOString();
    }
  }
}

// Beta entitlement fields are server-written (redeem endpoint).
// Returns true when the incoming doc claims beta the stored doc does
// not have, so the caller can check the redemption record before
// honoring it. Expired beta is forced off here and on profile load,
// so access really ends on the expiry date, not just at redeem.
function pinBetaFields(
  incoming: Record<string, unknown>,
  stored: Record<string, unknown> | null,
): boolean {
  const storedRedeemed = stored?.betaRedeemed === true;
  const expires = typeof stored?.betaExpiresAt === "string" ? stored.betaExpiresAt.slice(0, 10) : "";
  if (storedRedeemed && expires && expires < todayDateString()) {
    incoming.betaRedeemed = false;
    incoming.betaExpired = true;
    incoming.betaExpiresAt = stored?.betaExpiresAt;
    if (stored && "betaRedeemedAt" in stored) incoming.betaRedeemedAt = stored.betaRedeemedAt;
    return false;
  }
  if (storedRedeemed) {
    incoming.betaRedeemed = true;
    if (stored && "betaExpiresAt" in stored) incoming.betaExpiresAt = stored.betaExpiresAt;
    if (stored && "betaRedeemedAt" in stored) incoming.betaRedeemedAt = stored.betaRedeemedAt;
    delete incoming.betaExpired;
    return false;
  }
  if (incoming.betaRedeemed === true) return true;
  incoming.betaRedeemed = false;
  delete incoming.betaExpiresAt;
  delete incoming.betaRedeemedAt;
  return false;
}

// ---------- beta code (env + table, never source) ----------

type BetaRow = { code: string; uses: number; maxUses: number; expiresAt: string };

function betaExpiryString(value: unknown): string {
  if (typeof value === "string") return value.slice(0, 10);
  const d = new Date(value as string);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

async function currentBetaRow(db: Sql): Promise<BetaRow | null> {
  const rows = (await db`SELECT code, uses, max_uses AS "maxUses", expires_at AS "expiresAt"
    FROM beta_codes ORDER BY updated_at DESC, created_at DESC LIMIT 1`) as unknown as BetaRow[];
  return rows[0] ?? null;
}

// Install/rotate the env beta code. The env fingerprint (hash of
// code+uses+expiry last applied) lives in settings: unchanged env
// never reverts a Coach-UI change; changed env retires every other
// code row so the old code stops working immediately.
async function syncBetaFromEnv(c: AppContext, db: Sql): Promise<void> {
  const envCode = (c.env.BETA_CODE ?? "").trim().toUpperCase();
  if (!envCode) return;
  const envUses = parseMaxUses(c.env.BETA_USES, 25);
  const envExpires = (c.env.BETA_EXPIRES ?? "").trim() || "2027-02-19";
  const fingerprint = await hashToken(`${envCode}|${envUses}|${envExpires}`);
  const rows = (await db`SELECT value FROM settings WHERE key = 'beta_env_fingerprint'`) as unknown as Array<{ value: string }>;
  if (rows[0]?.value === fingerprint) return;
  await db`DELETE FROM beta_codes WHERE code <> ${envCode}`;
  await db`INSERT INTO beta_codes (code, max_uses, uses, expires_at)
    VALUES (${envCode}, ${envUses}, 0, ${envExpires})
    ON CONFLICT (code) DO UPDATE SET max_uses = EXCLUDED.max_uses,
      expires_at = EXCLUDED.expires_at, updated_at = now()`;
  await db`INSERT INTO settings (key, value) VALUES ('beta_env_fingerprint', ${fingerprint})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}


// ---------- health ----------

app.get("/api/health", async (c) => {
  const db = getDb(c);
  let dbOk = false;
  if (db) {
    try {
      await db`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }
  }
  return c.json({ ok: true, db: dbOk, uploads: !!c.env.VIDEOS });
});

// Upload availability, so the client can hide upload invites instead
// of offering a picker that will fail. Boolean only, no secrets.
app.get("/api/uploads/status", (c) => c.json({ available: !!c.env.VIDEOS }));

// ---------- phone notifications (Web Push, free) ----------
// Logic lives in src/server/push.ts. These routes only handle
// sign-in, validation, and plain answers. When Derek has not set
// the VAPID keys yet, config says so and subscribe/test refuse
// plainly instead of pretending a notification will arrive.

/** Fire-and-forget push after a Coach action. A push failure must
 * never fail the reply or approval itself, so this never throws. */
function notifyClient(
  c: AppContext,
  db: Sql,
  userId: string,
  kind: PushKind,
  payload: PushPayload,
): void {
  const job = sendPushToUser(db, c.env, userId, kind, payload).catch((e) =>
    console.error("notifyClient failed", e),
  );
  try {
    c.executionCtx.waitUntil(job);
  } catch {
    void job;
  }
}

app.get("/api/push/config", (c) =>
  c.json({
    configured: pushConfigured(c.env),
    publicKey: vapidPublicKey(c.env),
  }),
);

app.post("/api/push/subscribe", async (c) => {
  const db = getDb(c);
  if (!db) return dbMissing(c);
  const user = await requireSession(c, db);
  if (!user) return sessionExpired(c);
  if (!pushConfigured(c.env)) {
    return apiError(c, 503, "PUSH_NOT_CONFIGURED", "Phone notifications are not set up yet, so nothing was turned on. Reminder cards on Today still work.");
  }
  const body = await readJson(c);
  const sub = validSubscription(body?.subscription);
  if (!sub) {
    return apiError(c, 400, "PUSH_BAD_SUBSCRIPTION", "That notification sign-up did not look right, so nothing was turned on. Try again from Settings.");
  }
  await saveSubscription(db, user.id, sub);
  return c.json({ ok: true });
});

app.post("/api/push/unsubscribe", async (c) => {
  const db = getDb(c);
  if (!db) return dbMissing(c);
  const user = await requireSession(c, db);
  if (!user) return sessionExpired(c);
  const body = await readJson(c);
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint.trim() : "";
  if (!endpoint) {
    return apiError(c, 400, "PUSH_NO_ENDPOINT", "No device was named, so nothing changed.");
  }
  await deleteSubscription(db, user.id, endpoint);
  return c.json({ ok: true });
});

app.post("/api/push/test", async (c) => {
  const db = getDb(c);
  if (!db) return dbMissing(c);
  const user = await requireSession(c, db);
  if (!user) return sessionExpired(c);
  if (!pushConfigured(c.env)) {
    return apiError(c, 503, "PUSH_NOT_CONFIGURED", "Phone notifications are not set up yet, so no test was sent.");
  }
  // Test sends are capped so the button cannot become a buzzer.
  const key = await rateKey("push-test", user.id);
  const locked = await rateLockRemaining(db, key);
  if (locked > 0) return rateLimited(c, locked, "the test notification");
  await recordRateFailure(db, key, { limit: 3, windowSeconds: 3600, lockSeconds: 3600 });
  const result = await sendPushToUser(db, c.env, user.id, "test", {
    title: "Active Life Quest",
    body: "Test notification. Phone notifications are working on this device.",
    url: "/#/today",
    tag: "alq-test",
  });
  if (result.sent === 0) {
    return apiError(c, 503, "PUSH_NO_DEVICE", "No device is signed up for notifications on this account yet, so no test was sent. Turn notifications on first, then test again.");
  }
  return c.json({ ok: true, sent: result.sent });
});

// ---------- auth ----------

app.post("/api/auth/signup", async (c) => {
  const body = await readJson(c);
  if (!body) {
    return c.json({ error: "Email and password are required." }, 400);
  }
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const displayName =
    typeof body.displayName === "string"
      ? body.displayName.trim().slice(0, 100)
      : "";
  if (email.length > 254 || !isValidEmail(email)) {
    return c.json({ error: "Enter a valid email address." }, 400);
  }
  if (password.length < 8 || password.length > 200) {
    return c.json({ error: "Password must be at least 8 characters." }, 400);
  }
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const signupKey = await rateKey("signup-ip", clientIp(c));
  const signupLock = await rateLockRemaining(db, signupKey);
  if (signupLock > 0) return rateLimited(c, signupLock, "signing up");
  await recordRateFailure(db, signupKey, { limit: 10, windowSeconds: 3600, lockSeconds: 3600 });
  const existing = (await db`SELECT id FROM users WHERE email = ${email}`) as unknown as Array<{
    id: string;
  }>;
  if (existing.length > 0) {
    return c.json(
      { error: "An account with that email already exists." },
      400,
    );
  }
  const passwordHash = await hashPassword(password);
  const inserted = (await db`INSERT INTO users (email, password_hash, display_name)
    VALUES (${email}, ${passwordHash}, ${displayName || null})
    RETURNING id, email, display_name AS "displayName"`) as unknown as Array<SessionUser>;
  const user = inserted[0];
  await db`INSERT INTO profiles (user_id, data) VALUES (${user.id}, '{}'::jsonb)
    ON CONFLICT (user_id) DO NOTHING`;
  const sessionId = await createSession(db, user.id);
  setCookie(
    c,
    SESSION_COOKIE,
    sessionId,
    cookieOptions(c, SESSION_DAYS * 24 * 60 * 60),
  );
  return c.json(
    {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
      },
    },
    201,
  );
});

app.post("/api/auth/login", async (c) => {
  const body = await readJson(c);
  if (!body) {
    return c.json({ error: "Email and password are required." }, 400);
  }
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) {
    return c.json({ error: "Email and password are required." }, 400);
  }
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const ip = clientIp(c);
  const loginKey = await rateKey("login", `${ip}|${email}`);
  const loginIpKey = await rateKey("login-ip", ip);
  const loginLock = Math.max(await rateLockRemaining(db, loginKey), await rateLockRemaining(db, loginIpKey));
  if (loginLock > 0) return rateLimited(c, loginLock, "signing in");
  const rows = (await db`SELECT id, email, password_hash AS "passwordHash", display_name AS "displayName"
    FROM users WHERE email = ${email}`) as unknown as Array<{
    id: string;
    email: string;
    passwordHash: string;
    displayName: string | null;
  }>;
  const user = rows[0];
  // Unknown email still pays one PBKDF2, so response timing does
  // not reveal whether the account exists.
  const passwordOk = user
    ? password.length <= 200 && (await verifyPassword(password, user.passwordHash))
    : (await hashPassword(password.slice(0, 200)), false);
  if (!user || !passwordOk) {
    await recordRateFailure(db, loginKey, { limit: 10, windowSeconds: 900, lockSeconds: 900, escalate: true });
    await recordRateFailure(db, loginIpKey, { limit: 50, windowSeconds: 900, lockSeconds: 900, escalate: true });
    return apiError(c, 401, "INVALID_CREDENTIALS", "Email or password is not correct.");
  }
  await clearRateLimit(db, loginKey);
  const sessionId = await createSession(db, user.id);
  setCookie(
    c,
    SESSION_COOKIE,
    sessionId,
    cookieOptions(c, SESSION_DAYS * 24 * 60 * 60),
  );
  return c.json({
    user: { id: user.id, email: user.email, displayName: user.displayName },
  });
});

app.post("/api/auth/logout", async (c) => {
  const db = getDb(c);
  const sessionId = getCookie(c, SESSION_COOKIE);
  const coachSessionId = getCookie(c, COACH_COOKIE);
  let confirmed = false;
  if (db) {
    try {
      if (sessionId) await db`DELETE FROM sessions WHERE id = ${sessionId} OR id = ${await hashToken(sessionId)}`;
      // Signing out on a shared device must not leave a live Coach
      // session behind for the next person.
      if (coachSessionId) await db`DELETE FROM coach_sessions WHERE id = ${coachSessionId} OR id = ${await hashToken(coachSessionId)}`;
      confirmed = true;
    } catch (e) {
      console.error("logout session delete failed", e);
    }
  }
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  deleteCookie(c, COACH_COOKIE, { path: "/" });
  if (!confirmed) {
    // Cookies are cleared either way, but do not claim the server
    // session is gone when it could not be deleted.
    return apiError(c, 503, "LOGOUT_NOT_CONFIRMED", "Signed out on this device, but the server could not confirm it. If this is a shared device, close the browser tab.");
  }
  return c.json({ ok: true });
});

app.get("/api/auth/me", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const user = await requireSession(c, db);
  if (!user) {
    return sessionExpired(c);
  }
  return c.json({
    user: { id: user.id, email: user.email, displayName: user.displayName },
  });
});

app.post("/api/auth/forgot", async (c) => {
  const body = await readJson(c);
  const email =
    body && typeof body.email === "string"
      ? body.email.trim().toLowerCase()
      : "";
  const db = getDb(c);
  // Always return the same generic message, so a request never reveals
  // whether an email address has an account. Rate-limited requests
  // get the same generic answer and simply create no token.
  if (db && isValidEmail(email)) {
    const forgotKey = await rateKey("forgot", `${clientIp(c)}|${email}`);
    if ((await rateLockRemaining(db, forgotKey)) > 0) return c.json({ ok: true });
    await recordRateFailure(db, forgotKey, { limit: 5, windowSeconds: 3600, lockSeconds: 3600 });
    const rows = (await db`SELECT id FROM users WHERE email = ${email}`) as unknown as Array<{
      id: string;
    }>;
    const user = rows[0];
    if (user) {
      // Token is stored hashed only. Email sending is not wired in v1, so
      // the deployer must deliver the token (for example with Resend).
      // Nothing sensitive is returned here.
      const token = randomHex(32);
      const tokenHash = await hashToken(token);
      const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      // One live reset code per account: a new request kills the old.
      await db`DELETE FROM password_resets WHERE user_id = ${user.id} AND used_at IS NULL`;
      await db`INSERT INTO password_resets (user_id, token_hash, expires_at)
        VALUES (${user.id}, ${tokenHash}, ${expires})`;
    }
  }
  return c.json({ ok: true });
});

app.post("/api/auth/reset", async (c) => {
  const body = await readJson(c);
  if (!body) {
    return c.json({ error: "Reset link and new password are required." }, 400);
  }
  const token = typeof body.token === "string" ? body.token.trim() : "";
  const newPassword =
    typeof body.newPassword === "string" ? body.newPassword : "";
  if (!token || token.length > 200 || newPassword.length < 8 || newPassword.length > 200) {
    return c.json(
      { error: "Password must be at least 8 characters." },
      400,
    );
  }
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const resetKey = await rateKey("reset-ip", clientIp(c));
  const resetLock = await rateLockRemaining(db, resetKey);
  if (resetLock > 0) return rateLimited(c, resetLock, "resetting your password");
  const tokenHash = await hashToken(token);
  const rows = (await db`SELECT id, user_id AS "userId" FROM password_resets
    WHERE token_hash = ${tokenHash} AND used_at IS NULL AND expires_at > now()
    ORDER BY created_at DESC LIMIT 1`) as unknown as Array<{
    id: string;
    userId: string;
  }>;
  const reset = rows[0];
  if (!reset) {
    await recordRateFailure(db, resetKey, { limit: 10, windowSeconds: 3600, lockSeconds: 3600, escalate: true });
    return apiError(c, 400, "RESET_INVALID", "This reset link is not valid or has expired.");
  }
  // Claim the token atomically: two parallel resets with the same
  // code must not both set a password. The loser gets the same
  // invalid-link answer as an expired code.
  const claimed = (await db`UPDATE password_resets SET used_at = now()
    WHERE id = ${reset.id} AND used_at IS NULL RETURNING id`) as unknown as Array<{ id: string }>;
  if (claimed.length === 0) {
    return apiError(c, 400, "RESET_INVALID", "This reset link is not valid or has expired.");
  }
  await clearRateLimit(db, resetKey);
  const passwordHash = await hashPassword(newPassword);
  await db`UPDATE users SET password_hash = ${passwordHash}, updated_at = now() WHERE id = ${reset.userId}`;
  await db`DELETE FROM password_resets WHERE user_id = ${reset.userId} AND used_at IS NULL`;
  await db`DELETE FROM sessions WHERE user_id = ${reset.userId}`;
  return c.json({ ok: true });
});

// Self-serve password change (dummy-proof round 4): signed in, the
// current password must check out, guesses are rate-limited per
// account and IP, and every other session is signed out. The
// current session stays, so the client is not bounced to sign-in
// for doing the safe thing. Email change stays with Derek: there
// is no verification email yet, and an unverified change could
// lock the client out of their own account.
app.post("/api/auth/change-password", async (c) => {
  const body = await readJson(c);
  const currentPassword =
    body && typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword =
    body && typeof body.newPassword === "string" ? body.newPassword : "";
  if (!currentPassword || currentPassword.length > 200 || newPassword.length < 8 || newPassword.length > 200) {
    return apiError(c, 400, "PASSWORD_TOO_SHORT", "Your new password needs at least 8 characters.");
  }
  if (newPassword !== newPassword.trim()) {
    return apiError(c, 400, "PASSWORD_SPACES", "Your new password starts or ends with a space. Remove the space at the start or end, then try again.");
  }
  if (newPassword === currentPassword) {
    return apiError(c, 400, "PASSWORD_SAME", "That is the same as your current password. Pick a different new password.");
  }
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const user = await requireSession(c, db);
  if (!user) {
    return sessionExpired(c);
  }
  const changeKey = await rateKey("change-password", `${clientIp(c)}|${user.id}`);
  const changeLock = await rateLockRemaining(db, changeKey);
  if (changeLock > 0) return rateLimited(c, changeLock, "changing your password");
  const rows = (await db`SELECT password_hash AS "passwordHash" FROM users WHERE id = ${user.id}`) as unknown as Array<{
    passwordHash: string;
  }>;
  const row = rows[0];
  if (!row || !(await verifyPassword(currentPassword, row.passwordHash))) {
    await recordRateFailure(db, changeKey, { limit: 5, windowSeconds: 900, lockSeconds: 900, escalate: true });
    return apiError(c, 401, "CURRENT_PASSWORD_WRONG", "That current password is not correct. Your password has not changed. Check it and try again, or email Derek for a reset code.");
  }
  await clearRateLimit(db, changeKey);
  const passwordHash = await hashPassword(newPassword);
  await db`UPDATE users SET password_hash = ${passwordHash}, updated_at = now() WHERE id = ${user.id}`;
  const sessionId = getCookie(c, SESSION_COOKIE);
  if (sessionId) {
    await db`DELETE FROM sessions WHERE user_id = ${user.id} AND id <> ${sessionId} AND id <> ${await hashToken(sessionId)}`;
  } else {
    await db`DELETE FROM sessions WHERE user_id = ${user.id}`;
  }
  return c.json({ ok: true });
});

app.delete("/api/auth/account", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const user = await requireSession(c, db);
  if (!user) {
    return sessionExpired(c);
  }
  // Delete the uploaded bytes too, not just the account rows:
  // assessment/check-in videos and progress photos in R2 would
  // otherwise outlive the account with no listing pointing at them.
  // Best effort per object; the account delete still proceeds.
  const bucket = c.env.VIDEOS;
  if (bucket) {
    const doc = await getProfileDoc(db, user.id);
    const keys = new Set<string>();
    const collect = (list: unknown) => {
      for (const e of asList(list)) {
        if (typeof e?.key === "string") keys.add(e.key);
        const v = e?.video as Record<string, unknown> | undefined;
        if (v && typeof v.key === "string") keys.add(v.key);
      }
    };
    collect(doc?.assessmentVideos);
    collect(doc?.progressPhotos);
    collect(doc?.checkins);
    collect(doc?.messages);
    for (const key of keys) {
      if (!key.includes(`/${user.id}/`)) continue;
      try {
        await bucket.delete(key);
      } catch (e) {
        console.error("account delete upload cleanup failed", e);
      }
    }
  }
  await db`DELETE FROM users WHERE id = ${user.id}`;
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  deleteCookie(c, COACH_COOKIE, { path: "/" });
  return c.json({ ok: true });
});

// ---------- profile ----------

app.get("/api/profile", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const user = await requireSession(c, db);
  if (!user) {
    return sessionExpired(c);
  }
  const doc = await getProfileDoc(db, user.id);
  if (!doc) return c.json({ data: {}, version: 0 });
  // Beta expiry is enforced on load, not only at redeem: once the
  // expiry date passes, beta access turns off server-side and stays
  // off (pinBetaFields blocks a client save from resurrecting it).
  if (doc.betaRedeemed === true) {
    let expires = typeof doc.betaExpiresAt === "string" ? doc.betaExpiresAt.slice(0, 10) : "";
    const expiryWasMissing = !expires;
    if (!expires) {
      // Legacy redeem from before expiry was stored on the profile:
      // backfill from the redemption record's code, else the current
      // code. If neither exists, leave access as-is rather than
      // locking a tester out on a guess.
      try {
        await ensureAuxTables(db);
        const rows = (await db`SELECT b.expires_at AS "expiresAt" FROM beta_redemptions r
          JOIN beta_codes b ON b.code = r.code WHERE r.user_id = ${user.id}`) as unknown as Array<{ expiresAt: string }>;
        expires = betaExpiryString(rows[0]?.expiresAt);
        if (!expires) {
          const current = await currentBetaRow(db);
          expires = current ? betaExpiryString(current.expiresAt) : "";
        }
      } catch (e) {
        console.error("beta expiry backfill failed", e);
      }
      if (expires) doc.betaExpiresAt = expires;
    }
    if (expires && expires < todayDateString()) {
      doc.betaRedeemed = false;
      doc.betaExpired = true;
      const version = await saveProfileDoc(db, user.id, doc);
      return c.json({ data: doc, version });
    }
    if (expires && expiryWasMissing) {
      // Persist the backfilled expiry once so later loads skip lookup.
      const version = await saveProfileDoc(db, user.id, doc);
      return c.json({ data: doc, version });
    }
  }
  return c.json({ data: doc, version: profileVersion(doc) });
});

app.put("/api/profile", async (c) => {
  const body = await readJson(c);
  if (!body) {
    return apiError(c, 400, "PROFILE_INVALID", "Profile must be an object.");
  }
  // Client sends { data: profile, version }. Store the profile
  // itself, not the wrapper. `version` is the serverVersion the
  // client loaded (envelope only; a serverVersion inside the doc is
  // server-owned and ignored for the check, so older clients that
  // echo the doc back unchanged still save). No version = legacy
  // client: accepted, but Coach-written fields are merged from the
  // stored doc so it still cannot clobber a reply or approval.
  const profile =
    body.data && typeof body.data === 'object' && !Array.isArray(body.data)
      ? (body.data as Record<string, unknown>)
      : body;
  const expectedVersion =
    typeof body.version === "number" && Number.isFinite(body.version) && body.version >= 0
      ? Math.floor(body.version)
      : null;
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const user = await requireSession(c, db);
  if (!user) {
    return sessionExpired(c);
  }
  const byteLength = (text: string) => new TextEncoder().encode(text).length;
  if (byteLength(JSON.stringify(profile)) > PROFILE_MAX_BYTES) {
    return apiError(c, 413, "PROFILE_TOO_LARGE", "Your profile is too large to save online, so this change was not saved. Tell Derek so he can trim old entries with you.");
  }
  // Safety net: never let a fresh default profile overwrite a profile
  // that already has progress. This happened live three times: a failed
  // load made the client think the account was new, and the next save
  // PUT an empty doc (0 XP, no guardian, no assessment) over the real
  // one. If the stored profile has progress and the incoming one has
  // none, keep the stored one and tell the client.
  const hasProgress = (d: Record<string, unknown> | null): boolean => {
    if (!d) return false;
    if (typeof d.xp === "number" && d.xp > 0) return true;
    if (d.guardianPicked === true) return true;
    if (d.assessmentDone === true) return true;
    if (d.betaRedeemed === true) return true;
    if (typeof d.trialStartedAt === "string" && d.trialStartedAt) return true;
    for (const f of ["workouts", "checkins", "messages", "cardio", "sleep", "measurements", "prs", "retests"] as const) {
      if (Array.isArray(d[f]) && (d[f] as unknown[]).length > 0) return true;
    }
    return false;
  };
  const existing = await getProfileDoc(db, user.id);
  const storedVersion = profileVersion(existing);
  if (expectedVersion !== null && expectedVersion !== storedVersion) {
    // Stale tab/device, or Derek wrote to this profile (reply,
    // approval, nudge) after the client loaded. Nothing is written.
    // The current doc + version ride along so the client can merge
    // its pending change onto fresh data and retry once.
    return apiError(c, 409, "PROFILE_STALE", "Your profile changed since this screen loaded, so this save was held to protect the newer copy. Reload and try again.", {
      version: storedVersion,
      data: existing ?? {},
    });
  }
  if (hasProgress(existing) && !hasProgress(profile)) {
    return apiError(c, 409, "EMPTY_PROFILE_GUARD", "Your saved progress was kept. The empty profile was not written over it. Reload the page and try again.", {
      version: storedVersion,
      data: existing ?? {},
    });
  }
  // Coach/server-written fields always come from the stored doc.
  mergeCoachFields(profile, existing);
  // Retake submission: stored assessment was approved and the client
  // sends a fresh one back to pending. Clearances granted against
  // the old screen do not carry over, so the corrective override
  // and the HIIT clearance clear here, after the pins above. Derek
  // grants them again in Coach after reviewing the retake. The pain
  // clear stamp stays pinned: a retake does not erase pain history.
  const isRetakeSubmission =
    existing?.assessmentStatus === "approved" &&
    profile.assessmentStatus === "pending" &&
    profile.assessmentDone === true;
  if (isRetakeSubmission) {
    profile.correctiveOverrideApproved = false;
    delete profile.correctiveOverrideReviewedAt;
    delete profile.correctiveOverrideAt;
    profile.hiitClearedByCoach = false;
    delete profile.hiitClearedReviewedAt;
  }
  const claimsBeta = pinBetaFields(profile, existing);
  if (claimsBeta) {
    // Client claims beta the stored doc does not have: honor it only
    // with a real redemption record (redeem endpoint writes both).
    let honored = false;
    try {
      await ensureAuxTables(db);
      const rows = (await db`SELECT r.redeemed_at AS "redeemedAt", b.expires_at AS "expiresAt"
        FROM beta_redemptions r LEFT JOIN beta_codes b ON b.code = r.code
        WHERE r.user_id = ${user.id}`) as unknown as Array<{ redeemedAt: string; expiresAt: string | null }>;
      if (rows[0]) {
        const expires = betaExpiryString(rows[0].expiresAt);
        if (!expires || expires >= todayDateString()) {
          profile.betaRedeemed = true;
          if (expires) profile.betaExpiresAt = expires;
          profile.betaRedeemedAt = new Date(rows[0].redeemedAt).toISOString();
          delete profile.betaExpired;
          honored = true;
        }
      }
    } catch (e) {
      console.error("beta claim check failed", e);
    }
    if (!honored) {
      profile.betaRedeemed = false;
      delete profile.betaExpiresAt;
      delete profile.betaRedeemedAt;
    }
  }
  // Server-side assessment gate (Dec 17, 2026). The client already
  // locks workouts until Derek approves the first assessment, but
  // this endpoint stored the whole doc unchecked, so a tampered
  // client could self-approve or log workouts while pending. The
  // stored profile is the truth here, never the incoming one:
  // - Approved means the STORED doc has assessmentDone and a status
  //   that is not pending / not-yet. A legacy doc with no status
  //   counts as approved, same as the client migration, so existing
  //   clients (and Derek's own account) are never locked out.
  // - While not approved, the client cannot approve itself: an
  //   incoming "approved" status is put back to the stored status
  //   (or pending once an assessment is submitted). Only the Coach
  //   endpoint moves a pending assessment to approved.
  // - While not approved, new workout entries and a new in-progress
  //   session are stripped. Entries already stored stay, so nothing
  //   legitimate is deleted, and everything else (assessment
  //   submission, check-ins, cardio, sleep, balance, weigh-ins,
  //   messages, retests) saves exactly as before.
  // - phase5Approved is Coach-only the same way: the client never
  //   sets it in server mode, so it is pinned to the stored value.
  // Residual gap, accepted: XP, badges, mana, and PRs are still
  // client-reported. This gate protects the assessment lock, which
  // is the coaching decision; it is not an anti-cheat system.
  const storedApproved =
    !!existing &&
    existing.assessmentDone === true &&
    existing.assessmentStatus !== "pending" &&
    existing.assessmentStatus !== "not-yet";
  if (!storedApproved) {
    if (profile.assessmentStatus === "approved") {
      const storedStatus = existing?.assessmentStatus;
      if (storedStatus === "pending" || storedStatus === "not-yet") {
        profile.assessmentStatus = storedStatus;
      } else if (profile.assessmentDone === true) {
        profile.assessmentStatus = "pending";
      } else {
        delete profile.assessmentStatus;
      }
    }
    const storedWorkoutIds = new Set(
      (Array.isArray(existing?.workouts) ? (existing.workouts as unknown[]) : [])
        .map((w) =>
          w && typeof w === "object" ? String((w as Record<string, unknown>).id || "") : "",
        )
        .filter(Boolean),
    );
    if (Array.isArray(profile.workouts)) {
      profile.workouts = (profile.workouts as unknown[]).filter(
        (w) =>
          !!w &&
          typeof w === "object" &&
          storedWorkoutIds.has(String((w as Record<string, unknown>).id || "")),
      );
    }
    const storedSession = existing?.sessions as { workoutId?: unknown } | null | undefined;
    const incomingSession = profile.sessions as { workoutId?: unknown } | null | undefined;
    if (
      incomingSession &&
      (!storedSession || storedSession.workoutId !== incomingSession.workoutId)
    ) {
      profile.sessions = storedSession ?? null;
    }
  }
  // Retest timing and the severe corrective block, from the STORED
  // doc. New retest entries for a week the client has not reached
  // are stripped, not the whole save, unless the entry carries a
  // coach override note Derek can read at review. The phase still
  // never moves without his approval. New strength workout entries
  // are stripped the same way while the corrective block is active
  // or a retake is waiting for review. Corrective days log as
  // quests, not workouts, so they save fine. XP and badges stay
  // client-reported, the accepted residual gap.
  {
    const storedRetestKeys = new Set(
      asList(existing?.retests).map((r) =>
        r.id != null ? `id:${String(r.id)}` : `w:${String(r.week)}:${String(r.date ?? "")}`,
      ),
    );
    if (Array.isArray(profile.retests)) {
      const curWeek = currentWeekForStored(existing);
      profile.retests = asList(profile.retests).filter((r) => {
        if (!r || typeof r !== "object") return false;
        const key = r.id != null ? `id:${String(r.id)}` : `w:${String(r.week)}:${String(r.date ?? "")}`;
        if (storedRetestKeys.has(key)) return true;
        const week = Number(r.week || 0);
        if (!RETEST_WEEKS_SERVER.includes(week)) return false;
        if (!storedApproved) return false;
        if (week <= curWeek) return true;
        const note = typeof r.coachOverrideNote === "string" ? r.coachOverrideNote.trim() : "";
        if (note) {
          r.coachOverrideNote = note.slice(0, 300);
          return true;
        }
        return false;
      });
    }
    if (storedApproved && (isRetakeSubmission || correctiveBlockForStored(existing))) {
      const storedIds = new Set(
        asList(existing?.workouts).map((w) => String(w.id || "")).filter(Boolean),
      );
      if (Array.isArray(profile.workouts)) {
        profile.workouts = asList(profile.workouts).filter(
          (w) => !!w && typeof w === "object" && storedIds.has(String(w.id || "")),
        );
      }
      const storedSession = existing?.sessions as { workoutId?: unknown } | null | undefined;
      const incomingSession = profile.sessions as { workoutId?: unknown } | null | undefined;
      if (incomingSession && (!storedSession || storedSession.workoutId !== incomingSession.workoutId)) {
        profile.sessions = storedSession ?? null;
      }
    }
  }
  if (existing?.phase5Approved !== true && profile.phase5Approved === true) {
    profile.phase5Approved = existing?.phase5Approved === true;
  }
  // Corrective-first override is Coach-only the same way: a client
  // in the severe-imbalance block cannot approve itself out of it.
  if (existing?.correctiveOverrideApproved !== true && profile.correctiveOverrideApproved === true) {
    profile.correctiveOverrideApproved = existing?.correctiveOverrideApproved === true;
  }
  if (!isRetakeSubmission && existing?.correctiveOverrideReviewedAt) {
    profile.correctiveOverrideReviewedAt = existing.correctiveOverrideReviewedAt;
  } else if (!isRetakeSubmission) {
    delete profile.correctiveOverrideReviewedAt;
  }
  // Earned back-item gate (Dec 18, 2026; aligned Dec 20, 2026):
  // mirrors earnedBackItemSlots in lib/store.ts exactly. Every slot
  // is approval-gated like gear, streak is the longest ever (not
  // just the current run), phase3 needs an APPROVED clean Week 12
  // retest, and balance reads the STORED profile, never the
  // incoming one, so a tampered client cannot self-approve or
  // self-report its way to a slot. Level and boss count still read
  // client-reported stats, the same accepted residual gap as XP
  // and badges. An unearned or unknown pick is pinned back to the
  // stored choice.
  {
    // A guardian that is not a plain object, or an equippedArmorByKind
    // that is not a plain object (corrupt or hand-edited save), is
    // dropped here so it can never be stored and crash the client's
    // profile load (Dec 20, 2026 audit). Mirrors normalizeProfile.
    if (profile.guardian != null && (typeof profile.guardian !== "object" || Array.isArray(profile.guardian))) {
      profile.guardian = null;
    }
    const guardian0 = profile.guardian as Record<string, unknown> | null;
    if (guardian0 && guardian0.equippedArmorByKind != null
      && (typeof guardian0.equippedArmorByKind !== "object" || Array.isArray(guardian0.equippedArmorByKind))) {
      delete guardian0.equippedArmorByKind;
    }
    const guardian = profile.guardian as Record<string, unknown> | null;
    const legacyWingToSlot: Record<string, string> = { feathered: "level8", fairy: "balance", shadow: "boss", dragon: "phase3", phoenix: "streak", crystal: "level12" };
    const rawPick = guardian?.backItem ?? (typeof guardian?.wing === "string" ? (guardian.wing === "none" ? "none" : legacyWingToSlot[guardian.wing]) : undefined);
    const pick = rawPick;
    if (guardian && typeof pick === "string" && pick !== "none") {
      const xp = typeof profile.xp === "number" ? profile.xp : 0;
      let level = 1;
      let need = 100;
      let remaining = xp;
      while (remaining >= need && level < 30) {
        remaining -= need;
        level += 1;
        need = 100 + (level - 1) * 25;
      }
      const storedRetests = Array.isArray(existing?.retests) ? (existing.retests as Array<Record<string, unknown>>) : [];
      const cleanWeek12 = storedRetests.some(
        (r) => Number(r?.week || 0) === 12 && r?.clean === true && r?.status === "approved",
      );
      const storedBalance = existing?.balanceBaseline as { left?: number; right?: number } | null | undefined;
      const balanceTests = Array.isArray(existing?.balanceTests) ? (existing.balanceTests as Array<Record<string, unknown>>) : [];
      const balanceBest = storedApproved
        ? Math.max(
            Number(storedBalance?.left || 0),
            Number(storedBalance?.right || 0),
            ...balanceTests.map((t) => Math.max(Number(t?.leftSec || 0), Number(t?.rightSec || 0))),
          )
        : 0;
      const checkinDays = new Set(
        (Array.isArray(profile.checkins) ? (profile.checkins as Array<Record<string, unknown>>) : [])
          .map((c) => String(c?.date || "").slice(0, 10))
          .filter(Boolean),
      );
      let streak = 0;
      {
        const days = [...checkinDays].filter(Boolean).sort();
        let run = 0;
        let prev = "";
        for (const dayKey of days) {
          if (prev) {
            const gap = Math.round((new Date(`${dayKey}T12:00:00Z`).getTime() - new Date(`${prev}T12:00:00Z`).getTime()) / 86400000);
            run = gap === 1 ? run + 1 : 1;
          } else run = 1;
          streak = Math.max(streak, run);
          prev = dayKey;
        }
        // Live streak with one grace day, same floor the client uses.
        let live = 0;
        let graceUsed = false;
        const day = new Date();
        const keyOf = (d: Date) => d.toISOString().slice(0, 10);
        if (!checkinDays.has(keyOf(day))) day.setUTCDate(day.getUTCDate() - 1);
        if (checkinDays.has(keyOf(day))) {
          while (true) {
            if (checkinDays.has(keyOf(day))) {
              live += 1;
              day.setUTCDate(day.getUTCDate() - 1);
            } else if (!graceUsed) {
              graceUsed = true;
              day.setUTCDate(day.getUTCDate() - 1);
            } else break;
          }
        }
        streak = Math.max(streak, live);
      }
      const bossesBeaten = Object.values(
        (profile.bossHp && typeof profile.bossHp === "object" ? profile.bossHp : {}) as Record<string, unknown>,
      ).filter((hp) => typeof hp === "number" && hp <= 0).length;
      const earned: Record<string, boolean> = {
        level8: storedApproved && level >= 8,
        balance: balanceBest >= 45,
        boss: storedApproved && bossesBeaten >= 3,
        phase3: storedApproved && (cleanWeek12 || Number(existing?.phaseOverride || 0) >= 4),
        streak: storedApproved && streak >= 30,
        level12: storedApproved && level >= 12,
      };
      if (!earned[pick]) {
        const storedGuardian = existing?.guardian as Record<string, unknown> | null;
        const storedRaw = storedGuardian?.backItem ?? (typeof storedGuardian?.wing === "string" ? (storedGuardian.wing === "none" ? "none" : legacyWingToSlot[storedGuardian.wing]) : undefined);
        if (typeof storedRaw === "string" && (storedRaw === "none" || earned[storedRaw])) {
          guardian.backItem = storedRaw;
        } else {
          delete guardian.backItem;
        }
        delete guardian.wing;
      } else {
        guardian.backItem = pick;
        delete guardian.wing;
      }
    } else if (guardian && pick !== undefined && pick !== "none") {
      delete guardian.backItem;
      delete guardian.wing;
    } else if (guardian && pick === "none") {
      guardian.backItem = "none";
      delete guardian.wing;
    }
  }
  // Badge cosmetics gate (Dec 20, 2026): a cosmetic pick is the
  // badge id that unlocked it, one per slot. Keep only picks whose
  // badge is in the merged badge list (unioned above, restricted
  // to real badge ids) and whose slot matches that badge, so a
  // tampered client cannot wear a look it did not earn. Mirrors
  // sanitizeBadgeCosmetics in lib/badgeCosmetics.ts; keep the slot
  // map in step with BADGE_COSMETICS there.
  {
    const guardian = profile.guardian as Record<string, unknown> | null;
    if (guardian && guardian.badgeCosmetics !== undefined) {
      const slotBadges: Record<string, string[]> = {
        frame: ["week-1-finished", "phase-2-finisher", "cycle-4-finisher"],
        title: ["three-in-a-row", "twenty-five-workouts", "year-finisher"],
        aura: ["balance-breakthrough", "150-club", "sleep-30"],
        hair: ["first-pr", "five-prs", "ten-prs"],
        cape: ["phase-1-finisher", "cycle-1-finisher", "cycle-2-finisher"],
        gem: ["three-day-checkin", "two-week-checkin", "measurement-tracker"],
        emote: ["full-sequence-week", "two-to-three-strength", "fifty-workouts"],
        pin: ["phase-3-finisher", "cycle-3-finisher", "cardio-1000"],
      };
      const earnedBadges = new Set(
        (Array.isArray(profile.badges) ? profile.badges : []).filter(
          (x): x is string => typeof x === "string" && BADGE_IDS_SERVER.has(x),
        ),
      );
      const raw = guardian.badgeCosmetics;
      const clean: Record<string, string> = {};
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        for (const [slot, ids] of Object.entries(slotBadges)) {
          const pick = (raw as Record<string, unknown>)[slot];
          if (typeof pick === "string" && ids.includes(pick) && earnedBadges.has(pick)) {
            clean[slot] = pick;
          }
        }
      }
      if (Object.keys(clean).length) guardian.badgeCosmetics = clean;
      else delete guardian.badgeCosmetics;
    }
  }
  // Spell loadout + cooldown gate (Dec 20, 2026): equipped spells
  // must be real, unlocked for the guardian's class (level, badge,
  // boss wins, phase read from the merged profile, the same accepted
  // residual gap as XP and badges), deduped, and slot-capped.
  // Cooldown stamps only move forward: a tampered save cannot clear
  // a resting spell by deleting its last-cast day. Mirrors
  // sanitizeLoadout in lib/combat.ts; keep the unlock table in step
  // with SPELLS in lib/data.ts.
  {
    const guardian = profile.guardian as Record<string, unknown> | null;
    if (guardian) {
      const classId = typeof guardian.classId === "string" ? guardian.classId : "Guardian";
      const xp = typeof profile.xp === "number" && Number.isFinite(profile.xp) ? Math.max(0, profile.xp) : 0;
      let level = 1;
      let need = 100;
      let remaining = xp;
      while (remaining >= need && level < 30) {
        remaining -= need;
        level += 1;
        need = 100 + (level - 1) * 25;
      }
      const earnedBadges = new Set(
        (Array.isArray(profile.badges) ? profile.badges : []).filter(
          (x): x is string => typeof x === "string" && BADGE_IDS_SERVER.has(x),
        ),
      );
      const bossesBeaten = Object.values(
        (profile.bossHp && typeof profile.bossHp === "object" ? profile.bossHp : {}) as Record<string, unknown>,
      ).filter((hp) => typeof hp === "number" && hp <= 0).length;
      const phase = correctiveBlockForStored(existing)
        ? 1
        : Number(profile.phaseOverride || asRecord(profile.assessment).startingPhase || 1);
      // id -> [classId, unlockKind, unlockValue]
      const SPELL_UNLOCKS: Record<string, [string, string, string | number]> = {
        "shield-wall": ["Guardian", "starter", 0], "stone-grip": ["Guardian", "starter", 0],
        "guardians-oath": ["Guardian", "level", 3], "mountain-slam": ["Guardian", "badge", "first-pr"],
        "aegis-nova": ["Guardian", "boss", 1], "summit-judgment": ["Guardian", "phase", 4],
        "dawnbrand-verdict": ["Guardian", "badge", "year-finisher"],
        "steady-aim": ["Ranger", "starter", 0], "forest-step": ["Ranger", "starter", 0],
        "quick-shot": ["Ranger", "level", 3], "thorn-volley": ["Ranger", "badge", "150-club"],
        "gale-piercer": ["Ranger", "boss", 1], "starfall-arrow": ["Ranger", "phase", 4],
        "moonshot": ["Ranger", "badge", "ten-prs"],
        "deep-rest": ["Spellweaver", "starter", 0], "clear-mind": ["Spellweaver", "starter", 0],
        "ember-spark": ["Spellweaver", "level", 3], "dream-current": ["Spellweaver", "badge", "sleep-30"],
        "astral-bloom": ["Spellweaver", "boss", 1], "eclipse-weave": ["Spellweaver", "phase", 4],
        "worldroot-awakening": ["Spellweaver", "badge", "year-finisher"],
        "trail-spark": ["any", "level", 5], "second-wind": ["any", "level", 9],
        "ember-surge": ["any", "badge", "twenty-five-workouts"], "phoenix-rally": ["any", "boss", 3],
      };
      const unlocked = (id: string): boolean => {
        const u = SPELL_UNLOCKS[id];
        if (!u) return false;
        if (u[0] !== "any" && u[0] !== classId) return false;
        if (u[1] === "starter") return true;
        if (u[1] === "level") return level >= Number(u[2]);
        if (u[1] === "badge") return earnedBadges.has(String(u[2]));
        if (u[1] === "boss") return bossesBeaten >= Number(u[2]);
        return phase >= Number(u[2]);
      };
      const slots = level >= 9 ? 4 : level >= 5 ? 3 : 2;
      const rawLoadout = Array.isArray(guardian.equippedSpellIds) ? guardian.equippedSpellIds : [];
      const cleanLoadout: string[] = [];
      for (const id of rawLoadout) {
        if (typeof id === "string" && unlocked(id) && !cleanLoadout.includes(id)) cleanLoadout.push(id);
      }
      const capped = cleanLoadout.slice(0, slots);
      if (capped.length === 0) {
        const starters = Object.keys(SPELL_UNLOCKS).filter(
          (id) => SPELL_UNLOCKS[id][0] === classId && SPELL_UNLOCKS[id][1] === "starter",
        );
        guardian.equippedSpellIds = starters.slice(0, slots);
      } else {
        guardian.equippedSpellIds = capped;
      }
    }
    // Cooldowns: real spell ids, real day keys, newest stamp wins
    // between stored and incoming so rest cannot be tampered away.
    {
      const storedCd = asRecord(existing?.spellLastCastDay);
      const incomingCd = asRecord(profile.spellLastCastDay);
      const cleanCd: Record<string, string> = {};
      for (const id of new Set([...Object.keys(storedCd), ...Object.keys(incomingCd)])) {
        const days = [storedCd[id], incomingCd[id]].filter(
          (d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d),
        );
        if (days.length) cleanCd[id] = days.sort()[days.length - 1];
      }
      profile.spellLastCastDay = cleanCd;
    }
  }
  const nextVersion = storedVersion + 1;
  profile.serverVersion = nextVersion;
  const finalText = JSON.stringify(profile);
  if (byteLength(finalText) > PROFILE_MAX_BYTES) {
    return apiError(c, 413, "PROFILE_TOO_LARGE", "Your profile is too large to save online, so this change was not saved. Tell Derek so he can trim old entries with you.");
  }
  // Conditional update: if a Coach write landed between our read and
  // this write, the stored version moved and this save must not win.
  const rows = (expectedVersion !== null
    ? await db`INSERT INTO profiles (user_id, data) VALUES (${user.id}, ${finalText}::jsonb)
        ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
        WHERE COALESCE((profiles.data->>'serverVersion')::bigint, 0) = ${expectedVersion}
        RETURNING updated_at AS "updatedAt"`
    : await db`INSERT INTO profiles (user_id, data) VALUES (${user.id}, ${finalText}::jsonb)
        ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
        RETURNING updated_at AS "updatedAt"`) as unknown as Array<{
    updatedAt: string;
  }>;
  if (rows.length === 0) {
    const fresh = await getProfileDoc(db, user.id);
    return apiError(c, 409, "PROFILE_STALE", "Your profile changed since this screen loaded, so this save was held to protect the newer copy. Reload and try again.", {
      version: profileVersion(fresh),
      data: fresh ?? {},
    });
  }
  return c.json({ ok: true, version: nextVersion, updatedAt: rows[0]?.updatedAt ?? null });
});

// ---------- community board (opt-in, anonymous) ----------
// The board ranks consistency only, this month only: workouts done,
// check-ins logged, cardio minutes, and streak days. It resets on the
// 1st of every month, so a new client never starts hundreds of points
// behind. The server aggregates here and returns ONLY the top 5 plus
// the caller's own row and the row directly above them. It never
// returns a full list, a user id, an email, a real name, a weight, or
// measurements. A client who has not opted in is never included, and
// turning the opt-in off removes them on the next load, because the
// endpoint only reads the stored opt-in flag.
app.get("/api/community/leaderboard", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const user = await requireSession(c, db);
  if (!user) {
    return sessionExpired(c);
  }
  const now = new Date();
  const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const monthLabel = `${monthNames[now.getUTCMonth()]} ${now.getUTCFullYear()}`;
  const todayKey = now.toISOString().slice(0, 10);

  const rows = (await db`SELECT user_id AS "userId", data FROM profiles`) as unknown as Array<{
    userId: string;
    data: Record<string, unknown> | null;
  }>;

  type RawEntry = {
    userId: string;
    name: string;
    classId: string;
    workouts: number;
    checkins: number;
    cardioMinutes: number;
    streak: number;
    score: number;
  };
  const raw: RawEntry[] = [];
  for (const row of rows) {
    const d = row.data;
    if (!d || d.communityOptIn !== true) continue;
    const guardian = d.guardian as { name?: string; classId?: string } | null;
    const name = typeof guardian?.name === "string" ? guardian.name.trim() : "";
    if (!name) continue;
    const inMonth = (list: unknown): Array<Record<string, unknown>> =>
      Array.isArray(list)
        ? (list as Array<Record<string, unknown>>).filter(
            (e) => typeof e?.date === "string" && e.date.slice(0, 7) === monthKey,
          )
        : [];
    // Count distinct days, not entries, and never future days:
    // copying one workout entry fifty times (or dating entries
    // ahead) must not buy the board. One workout and one check-in
    // a day is what the game pays for anyway. Tomorrow is allowed
    // for timezone slack (a Pacific evening is already tomorrow
    // in UTC).
    const tomorrowKey = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const distinctDays = (list: unknown): number =>
      new Set(
        inMonth(list)
          .map((e) => String(e.date).slice(0, 10))
          .filter((day) => day <= tomorrowKey),
      ).size;
    const workouts = distinctDays(d.workouts);
    const checkins = distinctDays(d.checkins);
    // Credited minutes: only hard HIIT interval minutes count double.
    const cardioMinutes = inMonth(d.cardio)
      .filter((e) => String(e.date).slice(0, 10) <= tomorrowKey)
      .reduce((s, e) => s + cardioCreditForEntry(e), 0);
    // Streak: consecutive days ending today or yesterday with a workout
    // or a check-in, worked out from the dates.
    const days = new Set<string>();
    for (const list of [d.workouts, d.checkins]) {
      if (Array.isArray(list)) {
        for (const e of list as Array<Record<string, unknown>>) {
          if (typeof e?.date === "string") days.add(e.date.slice(0, 10));
        }
      }
    }
    let streak = 0;
    const day = new Date(`${todayKey}T12:00:00Z`);
    if (!days.has(day.toISOString().slice(0, 10))) day.setUTCDate(day.getUTCDate() - 1);
    while (days.has(day.toISOString().slice(0, 10))) {
      streak += 1;
      day.setUTCDate(day.getUTCDate() - 1);
    }
    // Showing up score: 10 per workout, 5 per check-in, 2 per streak
    // day, 1 per 10 cardio minutes up to 300 minutes.
    const score =
      workouts * 10 + checkins * 5 + streak * 2 + Math.min(cardioMinutes, 300) / 10;
    raw.push({
      userId: row.userId,
      name,
      classId: typeof guardian?.classId === "string" ? guardian.classId : "Guardian",
      workouts,
      checkins,
      cardioMinutes,
      streak,
      score,
    });
  }
  raw.sort(
    (a, b) =>
      b.score - a.score || b.workouts - a.workouts || a.name.localeCompare(b.name),
  );
  // Anonymous names only. If two guardians picked the same name, tell
  // them apart with a number, never with a real name. Names are numbered
  // once, up front, so an entry shown twice (top 5 and your own row)
  // keeps the same name.
  const seenNames = new Map<string, number>();
  const named = raw.map((e) => {
    const base = `${e.name} the ${e.classId}`;
    const n = (seenNames.get(base) || 0) + 1;
    seenNames.set(base, n);
    return { ...e, display: n === 1 ? base : `${base} ${n}` };
  });
  const toEntry = (e: (typeof named)[number], rank: number) => ({
    rank,
    name: e.display,
    classId: e.classId,
    workouts: e.workouts,
    checkins: e.checkins,
    cardioMinutes: e.cardioMinutes,
    streak: e.streak,
    score: e.score,
    isMe: e.userId === user.id,
  });
  const top = named.slice(0, 5).map((e, i) => toEntry(e, i + 1));
  const myIndex = named.findIndex((e) => e.userId === user.id);
  const me = myIndex >= 0 ? toEntry(named[myIndex], myIndex + 1) : null;
  // The row directly above the viewer, so the client can say how far
  // behind the next spot they are without ever seeing the full list.
  const ahead = myIndex > 0 ? named[myIndex - 1] : null;
  return c.json({
    month: monthKey,
    monthLabel,
    top,
    me,
    aheadOfMe: ahead
      ? {
          rank: myIndex,
          workouts: ahead.workouts,
          checkins: ahead.checkins,
          cardioMinutes: ahead.cardioMinutes,
          streak: ahead.streak,
          score: ahead.score,
        }
      : null,
    totalOptedIn: raw.length,
  });
});

// ---------- assessment videos (Cloudflare R2) ----------
// Video bytes live in R2 only, never in the Neon profile JSON
// (PROFILE_MAX_BYTES is 1,000,000, a video would blow it up). Only the
// small metadata record (key, label, date, week, size, type) is stored
// in the profile doc, in assessmentVideos.

const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB

function videoKeyFor(userId: string, fileName: string): string {
  const safe = fileName.replace(/[^A-Za-z0-9._-]+/g, "-").slice(-60) || "video";
  const ext = safe.includes(".") ? safe.slice(safe.lastIndexOf(".")) : "";
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  return `assessment/${userId}/${stamp}-${randomHex(8)}${ext}`;
}

function isOwnVideoKey(userId: string, key: string): boolean {
  return (
    key.startsWith(`assessment/${userId}/`) &&
    !key.includes("..") &&
    !key.slice(`assessment/${userId}/`.length).includes("/")
  );
}

app.post("/api/assessment/video", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const user = await requireSession(c, db);
  if (!user) {
    return sessionExpired(c);
  }
  const bucket = c.env.VIDEOS;
  if (!bucket) {
    return c.json(
      { error: "Video uploads are not available yet, so nothing was uploaded. You can still finish the assessment without a video.", code: "UPLOAD_UNAVAILABLE" },
      503,
    );
  }
  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ error: "No video was attached." }, 400);
  }
  const file = form.get("video");
  if (!(file instanceof File)) {
    return c.json({ error: "No video was attached." }, 400);
  }
  if (!["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"].includes(file.type)) {
    return c.json({ error: "That file is not a video. Pick a video file." }, 400);
  }
  if (file.size === 0) {
    return c.json({ error: "That video is empty. Pick a different video." }, 400);
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return c.json(
      { error: "That video is over 100 MB. Pick a shorter clip." },
      400,
    );
  }
  const label =
    typeof form.get("label") === "string" && (form.get("label") as string).trim()
      ? (form.get("label") as string).trim().slice(0, 100)
      : "Assessment video";
  const weekRaw = Number(form.get("week"));
  const week = Number.isFinite(weekRaw) && weekRaw >= 1 && weekRaw <= 13 ? Math.floor(weekRaw) : 1;
  const key = videoKeyFor(user.id, file.name || "video.mp4");
  try {
    await bucket.put(key, file, {
      httpMetadata: { contentType: file.type || "video/mp4" },
    });
  } catch {
    return c.json(
      { error: "That video could not be saved, so nothing was uploaded. You can still finish the assessment without a video.", code: "UPLOAD_UNAVAILABLE" },
      503,
    );
  }
  const doc = await getProfileDoc(db, user.id);
  if (!doc) {
    await bucket.delete(key);
    return c.json({ error: "Client not found." }, 404);
  }
  const video = {
    id: randomHex(16),
    key,
    label,
    date: new Date().toISOString(),
    week,
    sizeBytes: file.size,
    contentType: file.type || "video/mp4",
  };
  const videos = Array.isArray(doc.assessmentVideos) ? doc.assessmentVideos : [];
  videos.unshift(video);
  doc.assessmentVideos = videos;
  await saveProfileDoc(db, user.id, doc);
  return c.json({ ok: true, video }, 201);
});

// Coach-only: stream one client's assessment video from R2.
app.get("/api/coach/videos/:userId/:key", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const userId = c.req.param("userId");
  const fileName = c.req.param("key");
  const key = `assessment/${userId}/${fileName}`;
  if (!isOwnVideoKey(userId, key)) {
    return c.json({ error: "Video not found." }, 404);
  }
  const bucket = c.env.VIDEOS;
  if (!bucket) {
    return apiError(c, 503, "UPLOAD_UNAVAILABLE", "Video uploads are not available yet.");
  }
  const obj = await bucket.get(key);
  if (!obj) {
    return c.json({ error: "Video not found." }, 404);
  }
  return new Response(obj.body, {
    headers: {
      "Content-Type": obj.httpMetadata?.contentType || "video/mp4",
      "Content-Length": String(obj.size),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
    },
  });
});

// Coach-only: delete one client's assessment video (R2 + profile record).
app.delete("/api/coach/videos/:userId/:key", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const userId = c.req.param("userId");
  const fileName = c.req.param("key");
  const key = `assessment/${userId}/${fileName}`;
  if (!isOwnVideoKey(userId, key)) {
    return c.json({ error: "Video not found." }, 404);
  }
  const bucket = c.env.VIDEOS;
  if (bucket) {
    await bucket.delete(key);
  }
  const doc = await getProfileDoc(db, userId);
  if (doc) {
    const videos = Array.isArray(doc.assessmentVideos) ? doc.assessmentVideos : [];
    doc.assessmentVideos = videos.filter(
      (v) =>
        v === null ||
        typeof v !== "object" ||
        (v as Record<string, unknown>).key !== key,
    );
    await saveProfileDoc(db, userId, doc);
  }
  return c.json({ ok: true, storageAvailable: !!bucket });
});

// ---------- check-in / message videos ----------
// Same R2 path as assessment videos, but for Daily check-ins and Message
// Derek. The file goes to R2 only, never into Neon. The client attaches
// the returned record to the check-in or message in the profile doc.

function checkinVideoKeyFor(userId: string, fileName: string): string {
  const safe = fileName.replace(/[^A-Za-z0-9._-]+/g, "-").slice(-60) || "video";
  const ext = safe.includes(".") ? safe.slice(safe.lastIndexOf(".")) : "";
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  return `checkin/${userId}/${stamp}-${randomHex(8)}${ext}`;
}

function isOwnCheckinVideoKey(userId: string, key: string): boolean {
  return (
    key.startsWith(`checkin/${userId}/`) &&
    !key.includes("..") &&
    !key.slice(`checkin/${userId}/`.length).includes("/")
  );
}

app.post("/api/checkin/video", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const user = await requireSession(c, db);
  if (!user) {
    return sessionExpired(c);
  }
  const bucket = c.env.VIDEOS;
  if (!bucket) {
    return c.json(
      { error: "Video uploads are not available yet, so nothing was uploaded. You can still send the check-in or message without a video.", code: "UPLOAD_UNAVAILABLE" },
      503,
    );
  }
  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ error: "No video was attached." }, 400);
  }
  const file = form.get("video");
  if (!(file instanceof File)) {
    return c.json({ error: "No video was attached." }, 400);
  }
  if (!["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"].includes(file.type)) {
    return c.json({ error: "That file is not a video. Pick a video file." }, 400);
  }
  if (file.size === 0) {
    return c.json({ error: "That video is empty. Pick a different video." }, 400);
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return c.json(
      { error: "That video is over 100 MB. Pick a shorter clip." },
      400,
    );
  }
  const label =
    typeof form.get("label") === "string" && (form.get("label") as string).trim()
      ? (form.get("label") as string).trim().slice(0, 100)
      : "Check-in video";
  const weekRaw = Number(form.get("week"));
  const week = Number.isFinite(weekRaw) && weekRaw >= 1 && weekRaw <= 13 ? Math.floor(weekRaw) : 1;
  const key = checkinVideoKeyFor(user.id, file.name || "video.mp4");
  try {
    await bucket.put(key, file, {
      httpMetadata: { contentType: file.type || "video/mp4" },
    });
  } catch {
    return c.json(
      { error: "That video could not be saved, so nothing was uploaded. You can still send the check-in or message without a video.", code: "UPLOAD_UNAVAILABLE" },
      503,
    );
  }
  const video = {
    id: randomHex(16),
    key,
    label,
    date: new Date().toISOString(),
    week,
    sizeBytes: file.size,
    contentType: file.type || "video/mp4",
  };
  return c.json({ ok: true, video }, 201);
});

// Coach-only: stream one client's check-in or message video from R2.
app.get("/api/coach/checkin-videos/:userId/:key", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const userId = c.req.param("userId");
  const fileName = c.req.param("key");
  const key = `checkin/${userId}/${fileName}`;
  if (!isOwnCheckinVideoKey(userId, key)) {
    return c.json({ error: "Video not found." }, 404);
  }
  const bucket = c.env.VIDEOS;
  if (!bucket) {
    return apiError(c, 503, "UPLOAD_UNAVAILABLE", "Video uploads are not available yet.");
  }
  const obj = await bucket.get(key);
  if (!obj) {
    return c.json({ error: "Video not found." }, 404);
  }
  return new Response(obj.body, {
    headers: {
      "Content-Type": obj.httpMetadata?.contentType || "video/mp4",
      "Content-Length": String(obj.size),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
    },
  });
});

// Coach-only: delete one client's check-in or message video (R2 + any
// check-in or message record that points at it).
app.delete("/api/coach/checkin-videos/:userId/:key", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const userId = c.req.param("userId");
  const fileName = c.req.param("key");
  const key = `checkin/${userId}/${fileName}`;
  if (!isOwnCheckinVideoKey(userId, key)) {
    return c.json({ error: "Video not found." }, 404);
  }
  const bucket = c.env.VIDEOS;
  if (bucket) {
    await bucket.delete(key);
  }
  const doc = await getProfileDoc(db, userId);
  if (doc) {
    const strip = (arr: Array<Record<string, unknown>> | undefined) =>
      (arr || []).map((e) =>
        e && typeof e === "object" && (e as Record<string, unknown>).video &&
        ((e as Record<string, unknown>).video as Record<string, unknown>).key === key
          ? { ...e, video: undefined }
          : e,
      );
    doc.checkins = strip(doc.checkins as Array<Record<string, unknown>> | undefined) as typeof doc.checkins;
    doc.messages = strip(doc.messages as Array<Record<string, unknown>> | undefined) as typeof doc.messages;
    await saveProfileDoc(db, userId, doc);
  }
  return c.json({ ok: true, storageAvailable: !!bucket });
});

// ---------- progress photos ----------
// Optional progress photos, same R2 bucket as videos, prefix progress/.
// Photo bytes go to R2 only, never into Neon. Metadata lives in the
// profile doc (progressPhotos) and is Coach-visible.

const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB

function photoKeyFor(userId: string, fileName: string): string {
  const safe = fileName.replace(/[^A-Za-z0-9._-]+/g, "-").slice(-60) || "photo";
  const ext = safe.includes(".") ? safe.slice(safe.lastIndexOf(".")) : "";
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  return `progress/${userId}/${stamp}-${randomHex(8)}${ext}`;
}

function isOwnPhotoKey(userId: string, key: string): boolean {
  return (
    key.startsWith(`progress/${userId}/`) &&
    !key.includes("..") &&
    !key.slice(`progress/${userId}/`.length).includes("/")
  );
}

app.post("/api/progress/photo", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const user = await requireSession(c, db);
  if (!user) {
    return sessionExpired(c);
  }
  const bucket = c.env.VIDEOS;
  if (!bucket) {
    return c.json(
      { error: "Photo uploads are not available yet, so nothing was uploaded. You can still track progress without a photo.", code: "UPLOAD_UNAVAILABLE" },
      503,
    );
  }
  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ error: "No photo was attached." }, 400);
  }
  const file = form.get("photo");
  if (!(file instanceof File)) {
    return c.json({ error: "No photo was attached." }, 400);
  }
  if (!["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"].includes(file.type)) {
    return c.json({ error: "That file is not a photo. Pick an image file." }, 400);
  }
  if (file.size === 0) {
    return c.json({ error: "That photo is empty. Pick a different photo." }, 400);
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return c.json({ error: "That photo is over 10 MB. Pick a smaller one." }, 400);
  }
  const note =
    typeof form.get("note") === "string" ? (form.get("note") as string).trim().slice(0, 200) : "";
  const key = photoKeyFor(user.id, file.name || "photo.jpg");
  try {
    await bucket.put(key, file, {
      httpMetadata: { contentType: file.type || "image/jpeg" },
    });
  } catch {
    return apiError(c, 503, "UPLOAD_UNAVAILABLE", "That photo could not be saved, so nothing was uploaded.");
  }
  const doc = await getProfileDoc(db, user.id);
  if (!doc) {
    await bucket.delete(key);
    return c.json({ error: "Client not found." }, 404);
  }
  const photo = {
    id: randomHex(16),
    key,
    date: new Date().toISOString(),
    note,
    sizeBytes: file.size,
    contentType: file.type || "image/jpeg",
  };
  const photos = Array.isArray(doc.progressPhotos) ? doc.progressPhotos : [];
  photos.unshift(photo);
  doc.progressPhotos = photos;
  await saveProfileDoc(db, user.id, doc);
  return c.json({ ok: true, photo }, 201);
});

// The client's own progress photos (dummy-proof round 4): view and
// delete in the app, not only through Derek. The key must sit under
// the signed-in client's own prefix AND be listed in their profile,
// so one client can never reach another client's photo by guessing
// a file name. Delete removes the stored bytes first, then the
// listing; if storage is off it refuses plainly instead of dropping
// the listing and orphaning the bytes.
app.get("/api/progress/photo/:key", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const user = await requireSession(c, db);
  if (!user) {
    return sessionExpired(c);
  }
  const key = `progress/${user.id}/${c.req.param("key")}`;
  if (!isOwnPhotoKey(user.id, key)) {
    return c.json({ error: "Photo not found." }, 404);
  }
  const doc = await getProfileDoc(db, user.id);
  const listed = (Array.isArray(doc?.progressPhotos) ? doc.progressPhotos : []).some(
    (v) => v && typeof v === "object" && (v as Record<string, unknown>).key === key,
  );
  if (!listed) {
    return c.json({ error: "Photo not found." }, 404);
  }
  const bucket = c.env.VIDEOS;
  if (!bucket) {
    return apiError(c, 503, "UPLOAD_UNAVAILABLE", "Photo storage is not turned on, so this photo cannot be viewed in the app yet. It has not been deleted.");
  }
  const obj = await bucket.get(key);
  if (!obj) {
    return c.json({ error: "Photo not found." }, 404);
  }
  return new Response(obj.body, {
    headers: {
      "Content-Type": obj.httpMetadata?.contentType || "image/jpeg",
      "Content-Length": String(obj.size),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
    },
  });
});

app.delete("/api/progress/photo/:key", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const user = await requireSession(c, db);
  if (!user) {
    return sessionExpired(c);
  }
  const key = `progress/${user.id}/${c.req.param("key")}`;
  if (!isOwnPhotoKey(user.id, key)) {
    return c.json({ error: "Photo not found." }, 404);
  }
  const doc = await getProfileDoc(db, user.id);
  if (!doc) {
    return c.json({ error: "Photo not found." }, 404);
  }
  const photos = Array.isArray(doc.progressPhotos) ? doc.progressPhotos : [];
  const listed = photos.some(
    (v) => v && typeof v === "object" && (v as Record<string, unknown>).key === key,
  );
  if (!listed) {
    return c.json({ error: "Photo not found." }, 404);
  }
  const bucket = c.env.VIDEOS;
  if (!bucket) {
    return apiError(c, 503, "UPLOAD_UNAVAILABLE", "Photo storage is not turned on, so this photo cannot be deleted in the app yet. It has not been deleted. Message Derek and he will delete it.");
  }
  await bucket.delete(key);
  doc.progressPhotos = photos.filter(
    (v) => v === null || typeof v !== "object" || (v as Record<string, unknown>).key !== key,
  );
  await saveProfileDoc(db, user.id, doc);
  return c.json({ ok: true });
});

app.get("/api/coach/photos/:userId/:key", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const userId = c.req.param("userId");
  const fileName = c.req.param("key");
  const key = `progress/${userId}/${fileName}`;
  if (!isOwnPhotoKey(userId, key)) {
    return c.json({ error: "Photo not found." }, 404);
  }
  const bucket = c.env.VIDEOS;
  if (!bucket) {
    return apiError(c, 503, "UPLOAD_UNAVAILABLE", "Photo uploads are not available yet.");
  }
  const obj = await bucket.get(key);
  if (!obj) {
    return c.json({ error: "Photo not found." }, 404);
  }
  return new Response(obj.body, {
    headers: {
      "Content-Type": obj.httpMetadata?.contentType || "image/jpeg",
      "Content-Length": String(obj.size),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
    },
  });
});

app.delete("/api/coach/photos/:userId/:key", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const userId = c.req.param("userId");
  const fileName = c.req.param("key");
  const key = `progress/${userId}/${fileName}`;
  if (!isOwnPhotoKey(userId, key)) {
    return c.json({ error: "Photo not found." }, 404);
  }
  const bucket = c.env.VIDEOS;
  if (bucket) {
    await bucket.delete(key);
  }
  const doc = await getProfileDoc(db, userId);
  if (doc) {
    const photos = Array.isArray(doc.progressPhotos) ? doc.progressPhotos : [];
    doc.progressPhotos = photos.filter(
      (v) => v === null || typeof v !== "object" || (v as Record<string, unknown>).key !== key,
    );
    await saveProfileDoc(db, userId, doc);
  }
  return c.json({ ok: true, storageAvailable: !!bucket });
});

// ---------- beta ----------
// The code value exists only in Cloudflare env (BETA_CODE) and the
// beta_codes table. Redeem records WHO redeemed (beta_redemptions,
// one row per user), so the same account can never burn a second
// use, and writes the entitlement onto the profile server-side
// (betaRedeemed / betaRedeemedAt / betaExpiresAt) where client saves
// cannot forge or resurrect it. Expiry is enforced here and again
// on every profile load.

app.post("/api/beta/redeem", async (c) => {
  const body = await readJson(c);
  const code =
    body && typeof body.code === "string"
      ? body.code.trim().toUpperCase()
      : "";
  if (!code || code.length > 100) {
    return apiError(c, 400, "BETA_CODE_REQUIRED", "Enter a beta code.");
  }
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  const user = await requireSession(c, db);
  if (!user) {
    return sessionExpired(c);
  }
  await ensureAuxTables(db);
  const betaKey = await rateKey("beta", `${clientIp(c)}|${user.id}`);
  const betaLock = await rateLockRemaining(db, betaKey);
  if (betaLock > 0) return rateLimited(c, betaLock, "entering a code");
  const fail = async (codeTag: string, message: string) => {
    await recordRateFailure(db, betaKey, { limit: 10, windowSeconds: 3600, lockSeconds: 900, escalate: true });
    return apiError(c, 400, codeTag, message);
  };
  // Env rotation / first seed: installs the env code and retires
  // every other code row when the env values changed.
  await syncBetaFromEnv(c, db);
  const doc = (await getProfileDoc(db, user.id)) ?? {};
  const existingRedemption = (await db`SELECT code, redeemed_at AS "redeemedAt"
    FROM beta_redemptions WHERE user_id = ${user.id}`) as unknown as Array<{ code: string; redeemedAt: string }>;
  const current = await currentBetaRow(db);
  // The entitlement's own expiry only. Never borrow the CURRENT
  // code's expiry: after Derek rotates the code, an old entitlement
  // must not silently extend to the new code's later date.
  const knownExpires = typeof doc.betaExpiresAt === "string" && doc.betaExpiresAt
    ? doc.betaExpiresAt.slice(0, 10)
    : "";
  const entitlementExpired = !!knownExpires && knownExpires < todayDateString();
  // The already-redeemed shortcut runs only for the code this
  // account actually redeemed, or the current code. Before, ANY
  // string (even a wrong guess) took the shortcut and backfilled a
  // redemption record against the current code without burning a
  // use, so rotating the code could never revoke an old tester who
  // typed anything at all.
  const codeMatchesEntitlement =
    (existingRedemption[0] && existingRedemption[0].code.toUpperCase() === code) ||
    (!!current && current.code.toUpperCase() === code);
  if ((existingRedemption[0] || doc.betaRedeemed === true) && !entitlementExpired && codeMatchesEntitlement) {
    // Already redeemed: never burn another use. Backfill the record
    // / profile fields for accounts that redeemed before this
    // tracking existed, keeping the entitlement's own expiry. An
    // expired entitlement falls through instead, so a fresh code
    // from Derek can renew access.
    const expires = knownExpires;
    if (!existingRedemption[0] && current && current.code.toUpperCase() === code) {
      await db`INSERT INTO beta_redemptions (code, user_id) VALUES (${current.code}, ${user.id})
        ON CONFLICT (user_id) DO NOTHING`;
    }
    doc.betaRedeemed = true;
    if (expires) doc.betaExpiresAt = expires;
    if (!doc.betaRedeemedAt) {
      doc.betaRedeemedAt = existingRedemption[0]
        ? new Date(existingRedemption[0].redeemedAt).toISOString()
        : new Date().toISOString();
    }
    delete doc.betaExpired;
    const version = await saveProfileDoc(db, user.id, doc);
    await clearRateLimit(db, betaKey);
    return c.json({ ok: true, alreadyRedeemed: true, expiresAt: expires || null, version });
  }
  const rows = (await db`SELECT code, uses, max_uses AS "maxUses", expires_at AS "expiresAt"
    FROM beta_codes WHERE upper(code) = ${code}`) as unknown as BetaRow[];
  const beta = rows[0];
  if (!beta) {
    return fail("BETA_INVALID", "That beta code is not valid.");
  }
  const expiresStr = betaExpiryString(beta.expiresAt);
  if (expiresStr && expiresStr < todayDateString()) {
    return fail("BETA_EXPIRED", "This beta code has expired.");
  }
  if (beta.uses >= beta.maxUses) {
    return fail("BETA_USED_UP", "This beta code has already been used the maximum number of times.");
  }
  const updated = (await db`UPDATE beta_codes SET uses = uses + 1, updated_at = now()
    WHERE code = ${beta.code} AND uses < max_uses AND expires_at >= CURRENT_DATE
    RETURNING uses, max_uses AS "maxUses"`) as unknown as Array<{
    uses: number;
    maxUses: number;
  }>;
  if (updated.length === 0) {
    return fail("BETA_USED_UP", "This beta code has already been used the maximum number of times.");
  }
  const recorded = (existingRedemption[0]
    ? await db`UPDATE beta_redemptions SET code = ${beta.code}, redeemed_at = now()
        WHERE user_id = ${user.id} RETURNING user_id AS "userId"`
    : await db`INSERT INTO beta_redemptions (code, user_id)
        VALUES (${beta.code}, ${user.id})
        ON CONFLICT (user_id) DO NOTHING
        RETURNING user_id AS "userId"`) as unknown as Array<{ userId: string }>;
  if (recorded.length === 0) {
    // Lost a race with a parallel redeem from the same account:
    // give the use back, the other request already recorded it.
    await db`UPDATE beta_codes SET uses = GREATEST(uses - 1, 0), updated_at = now() WHERE code = ${beta.code}`;
    return c.json({ ok: true, alreadyRedeemed: true, expiresAt: expiresStr || null });
  }
  doc.betaRedeemed = true;
  doc.betaRedeemedAt = new Date().toISOString();
  if (expiresStr) doc.betaExpiresAt = expiresStr;
  delete doc.betaExpired;
  const version = await saveProfileDoc(db, user.id, doc);
  await clearRateLimit(db, betaKey);
  return c.json({
    ok: true,
    usesLeft: updated[0].maxUses - updated[0].uses,
    expiresAt: expiresStr || null,
    version,
  });
});

// ---------- coach ----------

app.post("/api/coach/pin", async (c) => {
  const body = await readJson(c);
  const pin = body && typeof body.pin === "string" ? body.pin.trim() : "";
  if (!/^\d{4,8}$/.test(pin)) {
    return apiError(c, 400, "PIN_FORMAT", "PIN must be 4 to 8 digits.");
  }
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  await ensureAuxTables(db);
  const ip = clientIp(c);
  const pinIpKey = await rateKey("coach-pin-ip", ip);
  const pinGlobalKey = await rateKey("coach-pin-global", "coach");
  // A valid Coach session already proves Derek is on this device, so
  // an attacker-triggered lockout cannot lock him out of re-unlocking
  // there. Failures still count.
  const alreadyCoach = await hasCoachSession(c, db);
  if (!alreadyCoach) {
    const lock = Math.max(
      await rateLockRemaining(db, pinIpKey),
      await rateLockRemaining(db, pinGlobalKey),
    );
    if (lock > 0) return rateLimited(c, lock, "entering the PIN");
  }
  const recordPinFailure = async () => {
    // Per-IP: 5 wrong PINs locks 15 minutes, doubling each repeat
    // lockout (cap 4 hours). Global: 25 wrong PINs from anywhere
    // locks 30 minutes, also doubling. A 4-digit PIN goes from
    // 10,000 instant guesses to a trickle either way.
    await recordRateFailure(db, pinIpKey, { limit: 5, windowSeconds: 900, lockSeconds: 900, escalate: true });
    await recordRateFailure(db, pinGlobalKey, { limit: 25, windowSeconds: 900, lockSeconds: 1800, escalate: true });
  };
  const settingRows = (await db`SELECT value FROM settings WHERE key = 'coach_pin_hash'`) as unknown as Array<{
    value: string;
  }>;
  const stored = settingRows[0]?.value || c.env.COACH_PIN_HASH || "";
  if (!stored) {
    // First-set: never let the first stranger to find the URL claim
    // Coach. Allowed only with an existing Coach session, or with
    // the COACH_BOOTSTRAP_CODE env secret Derek sets for setup.
    // Derek's PIN is already set, so this path is recovery-only and
    // cannot reset or replace his existing PIN.
    const bootstrap = typeof body?.bootstrapCode === "string" ? body.bootstrapCode : "";
    const envBootstrap = c.env.COACH_BOOTSTRAP_CODE ?? "";
    let bootstrapOk = false;
    if (bootstrap && envBootstrap) {
      const [a, b] = await Promise.all([hashToken(bootstrap), hashToken(envBootstrap)]);
      let diff = a.length ^ b.length;
      for (let i = 0; i < Math.min(a.length, b.length); i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
      bootstrapOk = diff === 0;
    }
    if (!alreadyCoach && !bootstrapOk) {
      await recordPinFailure();
      return apiError(c, 403, "COACH_PIN_NOT_SET_UP", "Coach PIN is not set up yet. Derek needs to set it up first.");
    }
    if (!/^\d{6,8}$/.test(pin)) {
      return apiError(c, 400, "PIN_FORMAT", "Choose a PIN of 6 to 8 digits.");
    }
    const hash = await hashPassword(pin);
    // Atomic first-set: if a parallel request set the PIN first,
    // this insert does nothing and we verify against the winner
    // instead of overwriting it.
    const inserted = (await db`INSERT INTO settings (key, value) VALUES ('coach_pin_hash', ${hash})
      ON CONFLICT (key) DO NOTHING RETURNING key`) as unknown as Array<{ key: string }>;
    if (inserted.length === 0) {
      const winner = (await db`SELECT value FROM settings WHERE key = 'coach_pin_hash'`) as unknown as Array<{ value: string }>;
      if (!winner[0]?.value || !(await verifyPassword(pin, winner[0].value))) {
        await recordPinFailure();
        return apiError(c, 401, "PIN_INVALID", "PIN is not correct.");
      }
    }
    await clearRateLimit(db, pinIpKey);
    await clearRateLimit(db, pinGlobalKey);
    const sessionId = await createCoachSession(db);
    setCookie(c, COACH_COOKIE, sessionId, cookieOptions(c, COACH_HOURS * 60 * 60));
    return c.json({ ok: true, firstSet: true });
  }
  if (!(await verifyPassword(pin, stored))) {
    await recordPinFailure();
    return apiError(c, 401, "PIN_INVALID", "PIN is not correct.");
  }
  await clearRateLimit(db, pinIpKey);
  await clearRateLimit(db, pinGlobalKey);
  const sessionId = await createCoachSession(db);
  setCookie(c, COACH_COOKIE, sessionId, cookieOptions(c, COACH_HOURS * 60 * 60));
  return c.json({ ok: true });
});

// Coach-only: change a client's check-in mode and frequency. Live video
// calls are 30 minutes each, at most once a week, 1 to 4 times a month.
app.post("/api/coach/checkin-preference", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const body = await readJson(c);
  const userId = body && typeof body.userId === "string" ? body.userId : "";
  const rawMode = body && typeof body.mode === "string" ? body.mode : "";
  const mode = rawMode === "live-call" ? "live-call" : "text";
  const frequency = body && typeof body.frequency === "string" ? body.frequency : "";
  if (!userId) {
    return c.json({ error: "Pick a check-in type." }, 400);
  }
  const allowed = mode === "live-call" ? ["1x-month", "2x-month", "3x-month", "4x-month"] : ["daily"];
  const freq = allowed.includes(frequency) ? frequency : mode === "live-call" ? "1x-month" : "daily";
  const doc = await getProfileDoc(db, userId);
  if (!doc) {
    return c.json({ error: "Client not found." }, 404);
  }
  doc.checkinMode = mode;
  doc.checkinFrequency = freq;
  await saveProfileDoc(db, userId, doc);
  return c.json({ ok: true, mode, frequency: freq });
});

// Coach-only: approve or revoke Phase 5 for a client. Phase 5 also needs
// a clean form retest, checked in the app.
app.post("/api/coach/calorie-calc", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const body = await readJson(c);
  const userId = body && typeof body.userId === "string" ? body.userId : "";
  const enabled = body && body.enabled === true;
  if (!userId) {
    return c.json({ error: "Client not found." }, 404);
  }
  const doc = await getProfileDoc(db, userId);
  if (!doc) {
    return c.json({ error: "Client not found." }, 404);
  }
  doc.calorieCalcEnabled = enabled;
  await saveProfileDoc(db, userId, doc);
  return c.json({ ok: true, enabled });
});

app.post("/api/coach/corrective-override", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const body = await readJson(c);
  const userId = body && typeof body.userId === "string" ? body.userId : "";
  const approved = body && body.approved === true;
  if (!userId) {
    return c.json({ error: "Client not found." }, 404);
  }
  const doc = await getProfileDoc(db, userId);
  if (!doc) {
    return c.json({ error: "Client not found." }, 404);
  }
  doc.correctiveOverrideApproved = approved;
  doc.correctiveOverrideReviewedAt = new Date().toISOString();
  doc.correctiveOverrideAt = doc.correctiveOverrideReviewedAt;
  await saveProfileDoc(db, userId, doc);
  return c.json({ ok: true, approved });
});

// Coach-only: clear or remove HIIT clearance. The client gate also
// reads base and phase in the app; this flag is Derek's word, and a
// client save can never set it (pinned in mergeCoachFields).
app.post("/api/coach/hiit-clear", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const body = await readJson(c);
  const userId = body && typeof body.userId === "string" ? body.userId : "";
  const cleared = body && body.cleared === true;
  if (!userId) {
    return c.json({ error: "Client not found." }, 404);
  }
  const doc = await getProfileDoc(db, userId);
  if (!doc) {
    return c.json({ error: "Client not found." }, 404);
  }
  doc.hiitClearedByCoach = cleared;
  doc.hiitClearedReviewedAt = new Date().toISOString();
  await saveProfileDoc(db, userId, doc);
  return c.json({ ok: true, cleared });
});

// Coach-only: clear the pain flag. Stamps painClearedAt; the pain
// reports themselves stay on file. A client save can never set the
// stamp (pinned in mergeCoachFields).
app.post("/api/coach/pain-clear", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const body = await readJson(c);
  const userId = body && typeof body.userId === "string" ? body.userId : "";
  if (!userId) {
    return c.json({ error: "Client not found." }, 404);
  }
  const doc = await getProfileDoc(db, userId);
  if (!doc) {
    return c.json({ error: "Client not found." }, 404);
  }
  doc.painClearedAt = new Date().toISOString();
  await saveProfileDoc(db, userId, doc);
  return c.json({ ok: true, painClearedAt: doc.painClearedAt });
});

app.post("/api/coach/phase5", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const body = await readJson(c);
  const userId = body && typeof body.userId === "string" ? body.userId : "";
  const approved = body && body.approved === true;
  if (!userId) {
    return c.json({ error: "Client not found." }, 404);
  }
  const doc = await getProfileDoc(db, userId);
  if (!doc) {
    return c.json({ error: "Client not found." }, 404);
  }
  doc.phase5Approved = approved;
  await saveProfileDoc(db, userId, doc);
  return c.json({ ok: true, approved });
});

// Coach-only: remove a move flag. The client flagged a move as hurting
// or as one they do not like, and Derek decides it is back in the plan.
// Removes the flag from both lists and the feedback note, so the move
// is swapped back in on the client's next workout.
app.post("/api/coach/unflag-exercise", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const body = await readJson(c);
  const userId = body && typeof body.userId === "string" ? body.userId : "";
  const exerciseId = body && typeof body.exerciseId === "string" ? body.exerciseId : "";
  if (!userId || !exerciseId) {
    return c.json({ error: "Pick a client and a move." }, 400);
  }
  const doc = await getProfileDoc(db, userId);
  if (!doc) {
    return c.json({ error: "Client not found." }, 404);
  }
  const drop = (arr: unknown) => (Array.isArray(arr) ? (arr as unknown[]).filter((x) => x !== exerciseId) : []);
  doc.hurtExercises = drop(doc.hurtExercises) as string[];
  doc.dislikedExercises = drop(doc.dislikedExercises) as string[];
  doc.exerciseFeedback = (Array.isArray(doc.exerciseFeedback) ? (doc.exerciseFeedback as Record<string, unknown>[]) : []).filter(
    (fb) => fb.exerciseId !== exerciseId,
  );
  await saveProfileDoc(db, userId, doc);
  return c.json({ ok: true, exerciseId });
});


// Coach-only: review one pending retest. A client cannot always see
// their own imbalance, so no retest moves a phase until Derek reviews
// it. This mirrors applyRetestReview in lib/store.ts: approve and the
// re-screened findings replace the findings on file, so correctives
// for resolved patterns clear, and corrective steps move one step
// forward only for patterns still flagged (all CES progressions are
// 3 steps, so the cap is index 2). Approve a clean retest and the
// phase moves (Week 4 to Phase 2, Week 8 to Phase 3, Week 12 to
// Phase 4, or to Phase 5 when Derek has approved it in Coach; later
// retests keep the phase unless they open Phase 5), never demoting a
// higher placement, and +20 XP is earned. Approve a retest the
// client did not call clean, or mark it not yet, and the phase
// stays put.
// Retests saved before coach review existed have no status and count
// as already approved, so only a pending entry can be reviewed here.
app.post("/api/coach/retest", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const body = await readJson(c);
  const userId = body && typeof body.userId === "string" ? body.userId : "";
  const week = body && typeof body.week === "number" ? body.week : 0;
  const approved = body && body.approved === true;
  if (!userId || !week) {
    return c.json({ error: "Pick a client and a retest week." }, 400);
  }
  const doc = await getProfileDoc(db, userId);
  if (!doc) {
    return c.json({ error: "Client not found." }, 404);
  }
  const retests = Array.isArray(doc.retests) ? (doc.retests as Record<string, unknown>[]) : [];
  const entry = retests.find((r) => Number(r.week || 0) === week && r.status === "pending");
  if (!entry) {
    return c.json({ error: "That retest is not waiting for review." }, 400);
  }
  const reviewedAt = new Date().toISOString();
  entry.status = approved ? "approved" : "not-yet";
  entry.reviewedAt = reviewedAt;
  // Either verdict resolves the block: re-anchor the clock at the
  // next week, mirroring applyRetestReview in lib/store.ts, so time
  // spent waiting for review never bursts the client forward.
  if (week + 1 > Number(doc.weekAnchorWeek || 0)) {
    doc.weekAnchorWeek = Math.min(52, week + 1);
    doc.weekAnchorAt = reviewedAt;
  }
  if (approved) {
    // Re-screened findings replace the findings on file, so
    // corrective work for a resolved pattern clears. Legacy retests
    // with no findings list leave the findings as they are.
    const assessment = asRecord(doc.assessment);
    let stillFlagged: string[] = Array.isArray(assessment.findings)
      ? (assessment.findings as unknown[]).map(String).filter((f) => CES_IDS_SERVER.includes(f))
      : [];
    if (Array.isArray(entry.findings)) {
      stillFlagged = [...new Set((entry.findings as unknown[]).map(String).filter((f) => CES_IDS_SERVER.includes(f)))];
      entry.previousFindingsCount = Array.isArray(assessment.findings) ? assessment.findings.length : 0;
      entry.findings = stillFlagged;
      if (doc.assessment && typeof doc.assessment === "object") {
        (doc.assessment as Record<string, unknown>).findings = stillFlagged;
      }
    }
    // Corrective steps move one step forward only for patterns
    // still flagged, capped at the last step, and only on a clean
    // approval or an approved re-screen. Same rule as the client.
    if (entry.clean === true || Array.isArray(entry.findings)) {
      const cesStep = ((doc.cesStep as Record<string, number> | undefined) || {}) as Record<string, number>;
      for (const id of stillFlagged) cesStep[id] = Math.min((cesStep[id] || 0) + 1, 2);
      doc.cesStep = cesStep;
    }
  }
  if (approved && entry.clean === true) {
    // Mirror of retestNextPhase in lib/store.ts: Week 12 moves to Phase
    // 4, or to Phase 5 when Derek has approved Phase 5 in Coach; a later
    // clean retest also opens Phase 5 for a Phase 4 client with approval.
    // A retest never demotes: a Phase 3 starter whose first retest
    // lands on Week 4 keeps Phase 3.
    const currentPhase = Number(doc.phaseOverride || (doc.assessment as Record<string, unknown> | undefined)?.startingPhase || 1);
    const mapped = week >= 12 && doc.phase5Approved === true && currentPhase === 4 ? 5 : week === 4 ? 2 : week === 8 ? 3 : week === 12 ? 4 : currentPhase;
    doc.phaseOverride = Math.max(currentPhase, mapped);
    doc.xp = Number(doc.xp || 0) + 20;
  }
  if (approved) {
    // The balance baseline moves only on approve, never on a pending
    // save (see applyRetestReview in lib/store.ts): unreviewed
    // numbers must never earn gear.
    const balL = Number(entry.balanceLeftSec || 0);
    const balR = Number(entry.balanceRightSec || 0);
    if (balL > 0 || balR > 0) {
      // Blank means not measured, not zero: keep the old side value
      // for a side the client left blank.
      const prev = asRecord(doc.balanceBaseline);
      doc.balanceBaseline = {
        left: balL > 0 ? balL : Number(prev.left || 0),
        right: balR > 0 ? balR : Number(prev.right || 0),
      };
    }
    // Full badge set, mirroring awardBadges in lib/store.ts. The
    // server state wins on reload, so it must award every badge the
    // client would, not just the phase ones: badges earned by
    // workouts, cardio, sleep, measurements, and check-in streaks
    // are all re-checked here. The client also awards them when the
    // triggering action happens and saves them with the profile.
    const badges = Array.isArray(doc.badges) ? (doc.badges as string[]) : [];
    const addBadge = (id: string) => { if (!badges.includes(id)) badges.push(id); };
    const hasClean = (w: number) => retests.some((r) => Number(r.week || 0) === w && r.status === "approved" && r.clean === true);
    const workouts = Array.isArray(doc.workouts) ? (doc.workouts as Record<string, unknown>[]) : [];
    const cardio = Array.isArray(doc.cardio) ? (doc.cardio as Record<string, unknown>[]) : [];
    const prs = Array.isArray(doc.prs) ? (doc.prs as unknown[]) : [];
    const sleep = Array.isArray(doc.sleep) ? (doc.sleep as unknown[]) : [];
    const measurements = Array.isArray(doc.measurements) ? (doc.measurements as unknown[]) : [];
    const checkins = Array.isArray(doc.checkins) ? (doc.checkins as Record<string, unknown>[]) : [];
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const workoutsWeek = workouts.filter((w) => new Date(String(w.date || "")).getTime() >= weekAgo).length;
    const cardioCredit = cardioCreditForEntry;
    const cardioWeek = cardio.filter((e) => new Date(String(e.date || "")).getTime() >= weekAgo).reduce((s, e) => s + cardioCredit(e), 0);
    const cardioTotal = cardio.reduce((s, e) => s + cardioCredit(e), 0);
    // Consecutive check-in days ending today or yesterday. The server
    // has no client timezone, so UTC day keys here; the client awards
    // the same badges on local days when the check-in happens.
    const checkinDays = new Set(checkins.map((c) => String(c.date || "").slice(0, 10)));
    const dayKey = (d: Date) => d.toISOString().slice(0, 10);
    let streak = 0;
    const day = new Date();
    if (!checkinDays.has(dayKey(day))) day.setUTCDate(day.getUTCDate() - 1);
    while (checkinDays.has(dayKey(day))) { streak += 1; day.setUTCDate(day.getUTCDate() - 1); }
    const joinedMs = new Date(String(doc.joinedAt || Date.now())).getTime();
    if (workouts.length >= 1 && Date.now() - joinedMs >= 7 * 24 * 60 * 60 * 1000) addBadge("week-1-finished");
    if (workoutsWeek >= 3) addBadge("three-in-a-row");
    if (workoutsWeek >= 2 && workoutsWeek >= Number(doc.trainingDays || 3)) addBadge("full-sequence-week");
    if (workoutsWeek >= 2 && workoutsWeek <= 3) addBadge("two-to-three-strength");
    if (cardioWeek >= 150) addBadge("150-club");
    if (prs.length >= 1) addBadge("first-pr");
    if (prs.length >= 5) addBadge("five-prs");
    if (prs.length >= 10) addBadge("ten-prs");
    // Phase finisher means finished (clean approved Week 4 / Week 8
    // retest, which sets phaseOverride past it), mirroring
    // awardBadges in lib/store.ts. Assessment placement into a
    // higher phase never counts as finishing the one before it.
    const overrideNow = Number(doc.phaseOverride || 0);
    if (hasClean(4) || overrideNow >= 2) addBadge("phase-1-finisher");
    if (hasClean(8) || overrideNow >= 3) addBadge("phase-2-finisher");
    if (hasClean(12)) { addBadge("phase-3-finisher"); addBadge("cycle-1-finisher"); }
    if (hasClean(24)) addBadge("cycle-2-finisher");
    if (hasClean(36)) addBadge("cycle-3-finisher");
    if (hasClean(48)) addBadge("cycle-4-finisher");
    if (hasClean(52)) addBadge("year-finisher");
    if (workouts.length >= 25) addBadge("twenty-five-workouts");
    if (workouts.length >= 50) addBadge("fifty-workouts");
    if (streak >= 14) addBadge("two-week-checkin");
    if (streak >= 3) addBadge("three-day-checkin");
    if (cardioTotal >= 1000) addBadge("cardio-1000");
    if (sleep.length >= 30) addBadge("sleep-30");
    if (measurements.length >= 6) addBadge("measurement-tracker");
    const assessment = (doc.assessment || {}) as Record<string, unknown>;
    const baseBest = Math.max(Number(assessment.balanceLeftSec || 0), Number(assessment.balanceRightSec || 0));
    const retestBest = Math.max(0, ...retests.filter((r) => r.status === "approved").map((r) => Math.max(Number(r.balanceLeftSec || 0), Number(r.balanceRightSec || 0))));
    if (retestBest > baseBest) addBadge("balance-breakthrough");
    doc.badges = badges;
  }
  await saveProfileDoc(db, userId, doc);
  return c.json({ ok: true, week, approved });
});

// Coach-only: review a pending first assessment. Approve confirms the
// provisional starting phase and unlocks Week 1. Not yet leaves the
// phase provisional and the client can re-submit. No XP here: the +60
// XP for the first assessment is earned on save. A profile with no
// assessmentStatus was saved before review existed and counts as
// approved, so it is never reviewable here.
app.post("/api/coach/assessment", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const body = await readJson(c);
  const userId = body && typeof body.userId === "string" ? body.userId : "";
  const approved = body && body.approved === true;
  if (!userId) {
    return c.json({ error: "Pick a client." }, 400);
  }
  const doc = await getProfileDoc(db, userId);
  if (!doc) {
    return c.json({ error: "Client not found." }, 404);
  }
  if (doc.assessmentDone !== true || doc.assessmentStatus !== "pending") {
    return c.json({ error: "That assessment is not waiting for review." }, 400);
  }
  const reviewedAt = new Date().toISOString();
  doc.assessmentStatus = approved ? "approved" : "not-yet";
  doc.assessmentReviewedAt = reviewedAt;
  if (approved) {
    // Mirror applyAssessmentReview in lib/store.ts: the clock starts
    // at approval, anchored at the placement block's first week.
    const startingPhase = Number(asRecord(doc.assessment).startingPhase || 1);
    doc.assessmentApprovedAt = reviewedAt;
    doc.weekAnchorAt = reviewedAt;
    doc.weekAnchorWeek = startingPhase >= 4 ? 13 : startingPhase === 3 ? 9 : startingPhase === 2 ? 5 : 1;
  }
  await saveProfileDoc(db, userId, doc);
  notifyClient(c, db, userId, "assessment", approved
    ? {
        title: "Active Life Quest",
        body: "Derek approved your assessment. Your plan is ready on Train.",
        url: "/#/train",
        tag: "alq-assessment",
      }
    : {
        title: "Active Life Quest",
        body: "Derek reviewed your assessment. Open the app to see the next step.",
        url: "/#/train",
        tag: "alq-assessment",
      });
  return c.json({ ok: true, approved });
});

// Coach-only: save the CES assessment check sheet to the client file.
app.post("/api/coach/ces-sheet", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const body = await readJson(c);
  const userId = body && typeof body.userId === "string" ? body.userId : "";
  const marks = Array.isArray(body?.marks) ? body.marks.filter((m: unknown) => typeof m === "string") : [];
  const notes = body && typeof body.notes === "string" ? body.notes.trim().slice(0, 1000) : "";
  const sides: Record<string, "right" | "left" | "both"> = {};
  if (body?.sides && typeof body.sides === "object") {
    for (const [k, v] of Object.entries(body.sides as Record<string, unknown>)) {
      if (v === "right" || v === "left" || v === "both") sides[k] = v;
    }
  }
  const dv = (body?.davies || {}) as { right?: unknown; left?: unknown };
  const davies = {
    right: typeof dv.right === "number" ? dv.right : null,
    left: typeof dv.left === "number" ? dv.left : null,
  };
  if (!userId) {
    return c.json({ error: "Client not found." }, 404);
  }
  const doc = await getProfileDoc(db, userId);
  if (!doc) {
    return c.json({ error: "Client not found." }, 404);
  }
  doc.cesSheet = { marks, sides, davies, notes, date: new Date().toISOString() };
  await saveProfileDoc(db, userId, doc);
  return c.json({ ok: true });
});

app.post("/api/coach/logout", async (c) => {
  const db = getDb(c);
  const sessionId = getCookie(c, COACH_COOKIE);
  let confirmed = false;
  if (db) {
    try {
      if (sessionId) await db`DELETE FROM coach_sessions WHERE id = ${sessionId} OR id = ${await hashToken(sessionId)}`;
      confirmed = true;
    } catch (e) {
      console.error("coach logout session delete failed", e);
    }
  }
  deleteCookie(c, COACH_COOKIE, { path: "/" });
  if (!confirmed) {
    return apiError(c, 503, "LOGOUT_NOT_CONFIRMED", "Signed out on this device, but the server could not confirm it. If this is a shared device, close the browser tab.");
  }
  return c.json({ ok: true });
});

app.get("/api/coach/clients", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const rows = (await db`SELECT u.id, u.email, u.display_name AS "displayName",
      p.data AS profile, p.updated_at AS "updatedAt"
    FROM users u
    LEFT JOIN profiles p ON p.user_id = u.id
    ORDER BY u.created_at ASC`) as unknown as Array<{
    id: string;
    email: string;
    displayName: string | null;
    profile: Record<string, unknown> | null;
    updatedAt: string | null;
  }>;
  return c.json({
    clients: rows.map((row) => ({
      id: row.id,
      email: row.email,
      displayName: row.displayName,
      profile: row.profile ?? {},
      version: profileVersion(row.profile),
      updatedAt: row.updatedAt,
    })),
  });
});

app.post("/api/coach/reply", async (c) => {
  const body = await readJson(c);
  if (!body) {
    return c.json({ error: "User, message, and reply are required." }, 400);
  }
  const userId = typeof body.userId === "string" ? body.userId : "";
  const messageId = typeof body.messageId === "string" ? body.messageId : "";
  const reply = typeof body.reply === "string" ? body.reply.trim() : "";
  if (!userId || !messageId || !reply || reply.length > 2000) {
    return c.json({ error: "User, message, and reply are required." }, 400);
  }
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const doc = await getProfileDoc(db, userId);
  if (!doc) {
    return c.json({ error: "Client not found." }, 404);
  }
  const messages = Array.isArray(doc.messages) ? doc.messages : [];
  const index = messages.findIndex(
    (m) =>
      m !== null &&
      typeof m === "object" &&
      (m as Record<string, unknown>).id === messageId,
  );
  if (index === -1) {
    return c.json({ error: "Message not found." }, 404);
  }
  const message = messages[index] as Record<string, unknown>;
  message.coachReply = reply;
  message.repliedAt = new Date().toISOString();
  message.readByCoachAt = message.repliedAt;
  messages[index] = message;
  doc.messages = messages;
  await saveProfileDoc(db, userId, doc);
  notifyClient(c, db, userId, "message", {
    title: "Active Life Quest",
    body: "Derek replied to your message.",
    url: "/#/today",
    tag: "alq-message",
  });
  return c.json({ ok: true });
});

app.post("/api/coach/nudge", async (c) => {
  const body = await readJson(c);
  if (!body) {
    return c.json({ error: "User and message are required." }, 400);
  }
  const userId = typeof body.userId === "string" ? body.userId : "";
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!userId || !text || text.length > 2000) {
    return c.json({ error: "User and message are required." }, 400);
  }
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const doc = await getProfileDoc(db, userId);
  if (!doc) {
    return c.json({ error: "Client not found." }, 404);
  }
  const nudges = Array.isArray(doc.nudges) ? doc.nudges : [];
  nudges.push({
    id: randomHex(16),
    text,
    createdAt: new Date().toISOString(),
  });
  doc.nudges = nudges;
  await saveProfileDoc(db, userId, doc);
  notifyClient(c, db, userId, "message", {
    title: "Active Life Quest",
    body: "Derek sent you a message.",
    url: "/#/today",
    tag: "alq-message",
  });
  return c.json({ ok: true });
});

// Chat thread (Dec 20, 2026): Derek sends a bubble in the client's
// thread. Stored as a message with sender "coach"; the client save
// merge pins sender, so only this Coach route can create one.
// Sending also marks the client's earlier bubbles seen by Derek.
app.post("/api/coach/message", async (c) => {
  const body = await readJson(c);
  if (!body) {
    return c.json({ error: "User and message are required." }, 400);
  }
  const userId = typeof body.userId === "string" ? body.userId : "";
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!userId || !text || text.length > 2000) {
    return c.json({ error: "User and message are required." }, 400);
  }
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const doc = await getProfileDoc(db, userId);
  if (!doc) {
    return c.json({ error: "Client not found." }, 404);
  }
  const now = new Date().toISOString();
  const messages = Array.isArray(doc.messages) ? doc.messages : [];
  for (const m of messages) {
    if (m && typeof m === "object") {
      const rec = m as Record<string, unknown>;
      if (rec.sender !== "coach" && !rec.readByCoachAt) rec.readByCoachAt = now;
    }
  }
  messages.unshift({
    id: `c${randomHex(16)}`,
    kind: "message",
    sender: "coach",
    body: text,
    date: now,
  });
  doc.messages = messages;
  await saveProfileDoc(db, userId, doc);
  notifyClient(c, db, userId, "message", {
    title: "Active Life Quest",
    body: "Derek sent you a message.",
    url: "/#/today",
    tag: "alq-message",
  });
  return c.json({ ok: true });
});

// Opening a client in Coach marks their thread bubbles seen.
app.post("/api/coach/messages-read", async (c) => {
  const body = await readJson(c);
  if (!body) {
    return c.json({ error: "User is required." }, 400);
  }
  const userId = typeof body.userId === "string" ? body.userId : "";
  if (!userId) {
    return c.json({ error: "User is required." }, 400);
  }
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const doc = await getProfileDoc(db, userId);
  if (!doc) {
    return c.json({ error: "Client not found." }, 404);
  }
  const now = new Date().toISOString();
  let changed = false;
  const messages = Array.isArray(doc.messages) ? doc.messages : [];
  for (const m of messages) {
    if (m && typeof m === "object") {
      const rec = m as Record<string, unknown>;
      if (rec.sender !== "coach" && !rec.readByCoachAt) {
        rec.readByCoachAt = now;
        changed = true;
      }
    }
  }
  if (changed) {
    doc.messages = messages;
    await saveProfileDoc(db, userId, doc);
  }
  return c.json({ ok: true });
});

app.get("/api/coach/settings", async (c) => {
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  await ensureAuxTables(db);
  await syncBetaFromEnv(c, db);
  const beta = await currentBetaRow(db);
  const redeemedBy = (await db`SELECT u.email, r.redeemed_at AS "redeemedAt"
    FROM beta_redemptions r JOIN users u ON u.id = r.user_id
    ORDER BY r.redeemed_at ASC`) as unknown as Array<{ email: string; redeemedAt: string }>;
  if (!beta) {
    // No code configured anywhere: say so plainly instead of
    // inventing one. Derek sets BETA_CODE in Cloudflare env or
    // saves a code here in Coach.
    return c.json({ code: "", uses: 0, maxUses: 0, expires: "", configured: false, redeemedBy });
  }
  return c.json({
    code: beta.code,
    uses: beta.uses,
    maxUses: beta.maxUses,
    expires: betaExpiryString(beta.expiresAt),
    configured: true,
    redeemedBy,
  });
});

app.post("/api/coach/beta", async (c) => {
  const body = await readJson(c);
  if (!body) {
    return c.json({ error: "Code, max uses, and expiry are required." }, 400);
  }
  const code =
    typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const maxUses =
    typeof body.maxUses === "number" ? body.maxUses : Number.NaN;
  const expires = typeof body.expires === "string" ? body.expires.trim() : "";
  if (
    !code ||
    code.length > 50 ||
    !Number.isInteger(maxUses) ||
    maxUses < 1 ||
    maxUses > 1000 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(expires) ||
    Number.isNaN(new Date(expires).getTime())
  ) {
    return c.json({ error: "Code, max uses, and expiry are required." }, 400);
  }
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  // Changing the code retires the old one: every other row is
  // deleted, so only the code shown in Coach settings can redeem.
  // Re-saving the same code keeps its use count; a new code starts
  // at zero uses. An unchanged BETA_CODE env value will not revert
  // this (see syncBetaFromEnv fingerprint).
  await db`DELETE FROM beta_codes WHERE code <> ${code}`;
  await db`INSERT INTO beta_codes (code, max_uses, uses, expires_at)
    VALUES (${code}, ${maxUses}, 0, ${expires})
    ON CONFLICT (code) DO UPDATE
      SET max_uses = EXCLUDED.max_uses, expires_at = EXCLUDED.expires_at, updated_at = now()`;
  return c.json({ ok: true, code, maxUses, expires });
});

// Coach issues a one-time password reset code for a client. No email is
// sent in beta, so Derek copies this code to the client in a message, and
// the client enters it on the sign-in screen under "Set a new password".
// The code works for 1 hour, once.
app.post("/api/coach/reset-token", async (c) => {
  const body = await readJson(c);
  const userId = body && typeof body.userId === "string" ? body.userId : "";
  if (!userId) {
    return c.json({ error: "A client is required." }, 400);
  }
  const db = getDb(c);
  if (!db) {
    return dbMissing(c);
  }
  if (!(await hasCoachSession(c, db))) {
    return coachSessionExpired(c);
  }
  const rows = (await db`SELECT id FROM users WHERE id = ${userId}`) as unknown as Array<{ id: string }>;
  if (!rows[0]) {
    return c.json({ error: "That client was not found." }, 404);
  }
  const token = randomHex(32);
  const tokenHash = await hashToken(token);
  const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  // One live reset code per account: issuing a new one kills the old.
  await db`DELETE FROM password_resets WHERE user_id = ${userId} AND used_at IS NULL`;
  await db`INSERT INTO password_resets (user_id, token_hash, expires_at)
    VALUES (${userId}, ${tokenHash}, ${expires})`;
  return c.json({ ok: true, token });
});

// Shared API module. Entry points live in src/worker.ts (Worker) and
// functions/api/[[path]].ts (Pages). Hono handles routing from there.
