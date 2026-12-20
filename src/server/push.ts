/// <reference types="@cloudflare/workers-types" />
import { neon } from "@neondatabase/serverless";

// Web Push for Active Life Quest (Derek, Dec 20, 2026). Free only:
// the browser vendors' push services (Apple, Google FCM, Mozilla,
// Microsoft WNS) cost nothing, and this file speaks the standard
// protocols directly with WebCrypto, so no paid service and no new
// dependency:
//   - VAPID (RFC 8292): an ES256 JWT signed with Derek's key pair.
//   - Payload encryption (RFC 8291, aes128gcm content encoding).
//
// Setup Derek must do once (see NOTIFICATIONS.md): generate a VAPID
// key pair with scripts/generate-vapid.mjs, then set in Cloudflare
// env: VAPID_PUBLIC_KEY (plain variable), VAPID_PRIVATE_KEY
// (secret), VAPID_SUBJECT (mailto: address). Until those exist,
// every function here reports "not configured" plainly and the app
// keeps working with in-app reminder cards only. Nothing breaks.
//
// Honest limits:
//   - iPhone/iPad: Web Push only works after the client adds Quest
//     to the Home Screen (iOS 16.4+) and opens it from there. In a
//     Safari tab there is no push at all. The Settings copy says so.
//   - Scheduled reminders run from the Worker cron trigger (every
//     15 minutes, free plan). The Pages fallback has no cron, so
//     timed reminders need the Worker deploy Derek already uses.
//   - Quiet hours hold back timed reminders (workout, check-in,
//     streak). A direct reply from Derek or an assessment approval
//     still sends, because those are answers the client is waiting
//     for, and the copy in Settings says exactly that.

export type PushEnv = {
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
};

type Sql = ReturnType<typeof neon>;

export type PushKind =
  | "workout"
  | "checkin"
  | "streak"
  | "message"
  | "assessment"
  | "test";

export interface PushPayload {
  title: string;
  body: string;
  /** Hash route to open, e.g. "/#/today". */
  url?: string;
  tag?: string;
}

export interface PushSubscriptionRecord {
  endpoint: string;
  p256dh: string;
  auth: string;
}

// ---------- base64url helpers ----------

export function b64urlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64urlDecode(input: string): Uint8Array | null {
  try {
    const clean = input.trim().replace(/-/g, "+").replace(/_/g, "/");
    const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

// ---------- configuration ----------

/** True only when both VAPID keys exist and decode to the right
 * shapes: public is a 65-byte uncompressed P-256 point, private is
 * the 32-byte scalar. A half-finished setup reads as not set up,
 * never as a broken send. */
export function pushConfigured(env: PushEnv): boolean {
  const pub = env.VAPID_PUBLIC_KEY ? b64urlDecode(env.VAPID_PUBLIC_KEY) : null;
  const priv = env.VAPID_PRIVATE_KEY ? b64urlDecode(env.VAPID_PRIVATE_KEY) : null;
  return !!pub && pub.length === 65 && pub[0] === 0x04 && !!priv && priv.length === 32;
}

export function vapidPublicKey(env: PushEnv): string {
  return pushConfigured(env) ? String(env.VAPID_PUBLIC_KEY).trim() : "";
}

// Only real browser push services may receive a send. The endpoint
// comes from the client's browser, and the server POSTs to it, so
// an allowlist stops a tampered client from turning the Worker
// into a request cannon aimed at arbitrary hosts.
const PUSH_HOST_SUFFIXES = [
  "fcm.googleapis.com",
  "android.googleapis.com",
  "push.apple.com",
  "push.services.mozilla.com",
  "notify.windows.com",
];

export function isAllowedPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return PUSH_HOST_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`));
  } catch {
    return false;
  }
}

export function validSubscription(input: unknown): PushSubscriptionRecord | null {
  if (!input || typeof input !== "object") return null;
  const rec = input as Record<string, unknown>;
  const endpoint = typeof rec.endpoint === "string" ? rec.endpoint.trim() : "";
  const keys = (rec.keys && typeof rec.keys === "object" ? rec.keys : {}) as Record<string, unknown>;
  const p256dh = typeof keys.p256dh === "string" ? keys.p256dh.trim() : "";
  const auth = typeof keys.auth === "string" ? keys.auth.trim() : "";
  if (!endpoint || endpoint.length > 2048 || !isAllowedPushEndpoint(endpoint)) return null;
  const pub = b64urlDecode(p256dh);
  const secret = b64urlDecode(auth);
  if (!pub || pub.length !== 65 || pub[0] !== 0x04) return null;
  if (!secret || secret.length < 16) return null;
  return { endpoint, p256dh, auth };
}

// ---------- tables (lazy, like rate_limits: no migration step) ----------

let pushTablesReady = false;
export async function ensurePushTables(db: Sql): Promise<void> {
  if (pushTablesReady) return;
  await db`CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint text PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    p256dh text NOT NULL,
    auth text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`;
  await db`CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx
    ON push_subscriptions (user_id)`;
  // One timed reminder per client per kind per local day, even if
  // the cron overlaps itself or the client has three devices.
  await db`CREATE TABLE IF NOT EXISTS push_sent (
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind text NOT NULL,
    day text NOT NULL,
    sent_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, kind, day)
  )`;
  pushTablesReady = true;
}

export async function saveSubscription(
  db: Sql,
  userId: string,
  sub: PushSubscriptionRecord,
): Promise<void> {
  await ensurePushTables(db);
  await db`INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth)
    VALUES (${sub.endpoint}, ${userId}, ${sub.p256dh}, ${sub.auth})
    ON CONFLICT (endpoint) DO UPDATE
      SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh,
          auth = EXCLUDED.auth, updated_at = now()`;
  // Cap devices per account so a stuck client cannot pile up rows.
  // Eight is generous for phone + tablet + computer + reinstalls.
  await db`DELETE FROM push_subscriptions
    WHERE user_id = ${userId} AND endpoint NOT IN (
      SELECT endpoint FROM push_subscriptions
      WHERE user_id = ${userId}
      ORDER BY updated_at DESC LIMIT 8
    )`;
}

export async function deleteSubscription(
  db: Sql,
  userId: string,
  endpoint: string,
): Promise<void> {
  await ensurePushTables(db);
  await db`DELETE FROM push_subscriptions
    WHERE user_id = ${userId} AND endpoint = ${endpoint}`;
}

// ---------- VAPID JWT (RFC 8292) ----------

async function vapidAuthorization(env: PushEnv, endpoint: string): Promise<string> {
  const pub = b64urlDecode(String(env.VAPID_PUBLIC_KEY)) as Uint8Array;
  const priv = b64urlDecode(String(env.VAPID_PRIVATE_KEY)) as Uint8Array;
  const x = b64urlEncode(pub.slice(1, 33));
  const y = b64urlEncode(pub.slice(33, 65));
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x, y, d: b64urlEncode(priv), ext: true },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const header = b64urlEncode(new TextEncoder().encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64urlEncode(
    new TextEncoder().encode(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: (env.VAPID_SUBJECT || "mailto:activelifepersonal@gmail.com").trim(),
      }),
    ),
  );
  const signingInput = `${header}.${claims}`;
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      new TextEncoder().encode(signingInput),
    ),
  );
  // WebCrypto ECDSA signatures are already raw r||s, which is the
  // JWS form. No DER unwrapping needed.
  return `vapid t=${signingInput}.${b64urlEncode(signature)}, k=${String(env.VAPID_PUBLIC_KEY).trim()}`;
}

// ---------- payload encryption (RFC 8291, aes128gcm) ----------

async function hkdf(
  salt: Uint8Array,
  ikm: Uint8Array,
  info: Uint8Array,
  length: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm as BufferSource, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

export async function encryptPushPayload(
  sub: PushSubscriptionRecord,
  payload: string,
): Promise<Uint8Array> {
  const uaPublic = b64urlDecode(sub.p256dh) as Uint8Array;
  const authSecret = b64urlDecode(sub.auth) as Uint8Array;

  const ephemeral = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", ephemeral.publicKey));
  const uaKey = await crypto.subtle.importKey(
    "raw",
    uaPublic as BufferSource,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: uaKey },
      ephemeral.privateKey,
      256,
    ),
  );

  // IKM binds the shared secret to both public keys and the auth
  // secret the browser issued with the subscription.
  const keyInfo = concatBytes([
    new TextEncoder().encode("WebPush: info"),
    new Uint8Array([0]),
    uaPublic,
    asPublic,
  ]);
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32);

  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const cek = await hkdf(
    salt,
    ikm,
    concatBytes([new TextEncoder().encode("Content-Encoding: aes128gcm"), new Uint8Array([0])]),
    16,
  );
  const nonce = await hkdf(
    salt,
    ikm,
    concatBytes([new TextEncoder().encode("Content-Encoding: nonce"), new Uint8Array([0])]),
    12,
  );

  const aesKey = await crypto.subtle.importKey("raw", cek as BufferSource, "AES-GCM", false, ["encrypt"]);
  // Plaintext is the payload plus the 0x02 last-record delimiter.
  const plaintext = concatBytes([new TextEncoder().encode(payload), new Uint8Array([2])]);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce as BufferSource },
      aesKey,
      plaintext as BufferSource,
    ),
  );

  // aes128gcm header: salt, record size, key id length, key id
  // (the ephemeral public key), then the ciphertext record.
  const header = new Uint8Array(16 + 4 + 1);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096, false);
  header[20] = asPublic.length;
  return concatBytes([header, asPublic, ciphertext]);
}

// ---------- sending ----------

export interface SendResult {
  configured: boolean;
  sent: number;
  failed: number;
  removed: number;
  skippedForPrefs: boolean;
}

const EMPTY_RESULT: SendResult = {
  configured: false, sent: 0, failed: 0, removed: 0, skippedForPrefs: false,
};

async function sendOne(
  env: PushEnv,
  sub: PushSubscriptionRecord,
  kind: PushKind,
  payload: PushPayload,
): Promise<"sent" | "gone" | "failed"> {
  try {
    const body = await encryptPushPayload(sub, JSON.stringify(payload));
    const res = await fetch(sub.endpoint, {
      method: "POST",
      headers: {
        Authorization: await vapidAuthorization(env, sub.endpoint),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        // Hold for a day if the phone is off; a reminder older than
        // that is noise. Topic collapses repeats of the same kind.
        TTL: "86400",
        Urgency: kind === "message" || kind === "assessment" ? "high" : "normal",
        Topic: `alq-${kind}`,
      },
      body: body as BufferSource,
    });
    if (res.status === 404 || res.status === 410) return "gone";
    return res.ok ? "sent" : "failed";
  } catch (e) {
    console.error("push send failed", e);
    return "failed";
  }
}

/** Send to every device a client subscribed. Preferences live in
 * the profile doc (notificationPrefs), so turning a type off in
 * Settings stops it on all devices at once. Test sends skip the
 * preference check: the client just tapped the test button. */
export async function sendPushToUser(
  db: Sql,
  env: PushEnv,
  userId: string,
  kind: PushKind,
  payload: PushPayload,
): Promise<SendResult> {
  if (!pushConfigured(env)) return { ...EMPTY_RESULT };
  try {
    await ensurePushTables(db);
    if (kind !== "test") {
      const rows = (await db`SELECT data FROM profiles WHERE user_id = ${userId}`) as unknown as Array<{
        data: Record<string, unknown> | null;
      }>;
      const doc = rows[0]?.data ?? {};
      const prefs = (doc.notificationPrefs && typeof doc.notificationPrefs === "object"
        ? doc.notificationPrefs
        : {}) as Record<string, unknown>;
      // No-spam default: a type is on only while subscribed, and
      // an explicit off in Settings always wins.
      if (prefs[kind] === false) {
        return { configured: true, sent: 0, failed: 0, removed: 0, skippedForPrefs: true };
      }
    }
    const subs = (await db`SELECT endpoint, p256dh, auth FROM push_subscriptions
      WHERE user_id = ${userId}`) as unknown as PushSubscriptionRecord[];
    const result: SendResult = {
      configured: true, sent: 0, failed: 0, removed: 0, skippedForPrefs: false,
    };
    for (const sub of subs) {
      const outcome = await sendOne(env, sub, kind, payload);
      if (outcome === "sent") result.sent += 1;
      else if (outcome === "gone") {
        result.removed += 1;
        await db`DELETE FROM push_subscriptions WHERE endpoint = ${sub.endpoint}`;
      } else result.failed += 1;
    }
    return result;
  } catch (e) {
    console.error("push send to user failed", e);
    return { configured: true, sent: 0, failed: 1, removed: 0, skippedForPrefs: false };
  }
}

// ---------- scheduled reminders (Worker cron) ----------

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function asList(v: unknown): Array<Record<string, unknown>> {
  return Array.isArray(v) ? (v as Array<Record<string, unknown>>) : [];
}

function timeToMinutes(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export interface LocalClock {
  day: string; // YYYY-MM-DD in the client's timezone
  minutes: number; // minutes since local midnight
}

export function localClock(now: Date, timeZone: string): LocalClock {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
    return {
      day: `${get("year")}-${get("month")}-${get("day")}`,
      minutes: Number(get("hour")) * 60 + Number(get("minute")),
    };
  } catch {
    // Unknown timezone string: fall back to Derek's timezone rather
    // than UTC, which would buzz clients in the middle of the night.
    return localClock(now, "America/Los_Angeles");
  }
}

function previousDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Quiet hours wrap midnight (21:00 to 07:00). Equal start and end
 * means no quiet window, so a client can clear it by matching. */
export function inQuietHours(minutes: number, start: number | null, end: number | null): boolean {
  if (start === null || end === null || start === end) return false;
  if (start < end) return minutes >= start && minutes < end;
  return minutes >= start || minutes < end;
}

function loggedOnDay(entries: Array<Record<string, unknown>>, day: string): boolean {
  return entries.some((e) => String(e?.date || "").slice(0, 10) === day);
}

function painActive(doc: Record<string, unknown>): boolean {
  const clearedAt = typeof doc.painClearedAt === "string" ? doc.painClearedAt : "";
  return asList(doc.painReports).some(
    (r) => typeof r?.date === "string" && (!clearedAt || String(r.date) > clearedAt),
  );
}

export interface ReminderDecision {
  kind: "workout" | "checkin" | "streak";
  payload: PushPayload;
}

/** Which timed reminders are due for one profile right now. Pure
 * function of the doc and the client's local clock, mirroring the
 * Today reminder cards: a workout reminder never argues with the
 * plan (no reminder before assessment approval, on a pain block,
 * after today's workout, or the day after a full-body workout).
 * The due window is the picked time plus 3 hours, so a reminder
 * picked inside quiet hours simply expires instead of buzzing
 * late at night, and a missed cron tick still lands. */
export function dueReminders(
  doc: Record<string, unknown>,
  clock: LocalClock,
): ReminderDecision[] {
  const out: ReminderDecision[] = [];
  if (doc.guardianPicked !== true) return out;
  const prefs = asRecord(doc.notificationPrefs);
  const times = asRecord(doc.reminderTimes);
  const quiet = asRecord(doc.quietHours);
  const quietStart = timeToMinutes(quiet.start ?? "21:00");
  const quietEnd = timeToMinutes(quiet.end ?? "07:00");
  if (inQuietHours(clock.minutes, quietStart, quietEnd)) return out;

  const due = (kind: string): boolean => {
    if (prefs[kind] === false) return false;
    const t = timeToMinutes(times[kind]);
    return t !== null && clock.minutes >= t && clock.minutes < t + 180;
  };

  const workouts = asList(doc.workouts);
  const trainedToday =
    doc.lastWorkoutDate === clock.day || loggedOnDay(workouts, clock.day);
  const checkedToday = loggedOnDay(asList(doc.checkins), clock.day);
  const assessmentApproved =
    doc.assessmentDone === true &&
    doc.assessmentStatus !== "pending" &&
    doc.assessmentStatus !== "not-yet";
  // Full-body plans rest the day after training (same rule as
  // Guided Today). Split plans rotate muscle groups, so yesterday
  // does not block today there.
  const style = typeof doc.trainingStyle === "string" ? doc.trainingStyle : "full-body";
  const restDay =
    style !== "ppl" && style !== "upper-lower" && style !== "short" &&
    doc.lastWorkoutDate === previousDay(clock.day);

  if (due("workout") && assessmentApproved && !trainedToday && !restDay && !painActive(doc)) {
    out.push({
      kind: "workout",
      payload: {
        title: "Active Life Quest",
        body: "Time for your workout today. One step at a time.",
        url: "/#/train",
        tag: "alq-workout",
      },
    });
  }
  if (due("checkin") && !checkedToday) {
    out.push({
      kind: "checkin",
      payload: {
        title: "Active Life Quest",
        body: "Your daily check-in is waiting. It takes about a minute.",
        url: "/#/today",
        tag: "alq-checkin",
      },
    });
  }
  // Streak only when the workout reminder is not already covering
  // today, so nobody gets two buzzes for the same step.
  const workoutTime = timeToMinutes(times.workout);
  const streakTime = timeToMinutes(times.streak);
  const workoutCovers =
    prefs.workout !== false && workoutTime !== null && streakTime !== null &&
    workoutTime <= streakTime;
  const activeToday =
    trainedToday || checkedToday || loggedOnDay(asList(doc.steps), clock.day);
  if (
    due("streak") && !workoutCovers && !activeToday &&
    workouts.length > 0 && Number(doc.streakDays || 0) > 0
  ) {
    out.push({
      kind: "streak",
      payload: {
        title: "Active Life Quest",
        body: "Keep your streak going with one small step today.",
        url: "/#/today",
        tag: "alq-streak",
      },
    });
  }
  return out;
}

/** Cron entry: send due timed reminders to subscribed clients.
 * Batch-capped so one run stays well inside free-plan limits;
 * clients past the cap are picked up by the next tick inside
 * their 3-hour due window. */
export async function runPushReminders(
  db: Sql,
  env: PushEnv,
  now: Date = new Date(),
): Promise<{ checked: number; sent: number }> {
  if (!pushConfigured(env)) return { checked: 0, sent: 0 };
  await ensurePushTables(db);
  await db`DELETE FROM push_sent WHERE sent_at < now() - interval '30 days'`;
  const rows = (await db`SELECT u.id, p.data AS profile
    FROM users u
    JOIN profiles p ON p.user_id = u.id
    WHERE EXISTS (
      SELECT 1 FROM push_subscriptions s WHERE s.user_id = u.id
    )
    ORDER BY u.created_at ASC
    LIMIT 200`) as unknown as Array<{
    id: string;
    profile: Record<string, unknown> | null;
  }>;
  let sent = 0;
  for (const row of rows) {
    const doc = row.profile ?? {};
    const tz = typeof doc.timeZone === "string" && doc.timeZone
      ? doc.timeZone
      : "America/Los_Angeles";
    const clock = localClock(now, tz);
    for (const decision of dueReminders(doc, clock)) {
      // Claim the day first: overlapping cron runs and multiple
      // devices can never double-buzz the same reminder.
      const claimed = (await db`INSERT INTO push_sent (user_id, kind, day)
        VALUES (${row.id}, ${decision.kind}, ${clock.day})
        ON CONFLICT (user_id, kind, day) DO NOTHING
        RETURNING user_id`) as unknown as unknown[];
      if (claimed.length === 0) continue;
      const result = await sendPushToUser(db, env, row.id, decision.kind, decision.payload);
      sent += result.sent;
    }
  }
  return { checked: rows.length, sent };
}
