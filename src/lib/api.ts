// API client for Active Life Quest.
// Talks to /api/* (Cloudflare Pages Functions + Neon) when available.
// Falls back to local-only mode (profile in localStorage) when the API
// is not configured, so the app still works offline / before deploy.
import type { ProfileDoc } from './store';

export type ApiMode = 'server' | 'local';

let mode: ApiMode | null = null;
let modeCheckedAt = 0;
let modeConfirmed = false;
const MODE_CACHE_MS = 60_000;

// Every API failure is an ApiError: `message` is plain words safe to
// show as-is, `code` is the stable tag to branch on. Codes that
// matter to the UI: SESSION_EXPIRED (sign in again; do NOT fall back
// to local mode), COACH_SESSION_EXPIRED, INVALID_CREDENTIALS,
// RATE_LIMITED (retryAfterSeconds set), PROFILE_STALE /
// EMPTY_PROFILE_GUARD (serverData + serverVersion set),
// PROFILE_TOO_LARGE, UPLOAD_UNAVAILABLE, BETA_INVALID /
// BETA_EXPIRED / BETA_USED_UP, LOGOUT_NOT_CONFIRMED, NETWORK.
export class ApiError extends Error {
  status: number;
  code: string;
  retryAfterSeconds?: number;
  serverVersion?: number;
  serverData?: ProfileDoc;
  constructor(message: string, status: number, code: string, extra?: { retryAfterSeconds?: number; serverVersion?: number; serverData?: ProfileDoc }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = extra?.retryAfterSeconds;
    this.serverVersion = extra?.serverVersion;
    this.serverData = extra?.serverData;
  }
}

function toApiError(status: number, body: unknown): ApiError {
  const b = (body && typeof body === 'object' ? body : {}) as {
    error?: string; code?: string; retryAfterSeconds?: number; version?: number; data?: ProfileDoc;
  };
  return new ApiError(
    b.error || `Request failed (${status})`,
    status,
    b.code || (status === 401 ? 'SESSION_EXPIRED' : 'SERVER_ERROR'),
    { retryAfterSeconds: b.retryAfterSeconds, serverVersion: b.version, serverData: b.data },
  );
}

// A request that never answers used to hang the app forever: a
// loading screen with no way out, or a save that never said saved
// or not saved. Every JSON request and the health check now give
// up after 15 seconds and fail as NETWORK, which the save queue
// already treats as retryable and the load screen already shows
// with a Try again button. Uploads (postForm below) are not timed
// out here: a video on a slow connection can honestly take longer.
const FETCH_TIMEOUT_MS = 15_000;

async function fetchWithTimeout(path: string, init?: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  const outer = init?.signal;
  const onOuterAbort = () => ctrl.abort();
  if (outer) {
    if (outer.aborted) ctrl.abort();
    else outer.addEventListener('abort', onOuterAbort, { once: true });
  }
  try {
    return await fetch(path, { ...init, signal: ctrl.signal });
  } finally {
    window.clearTimeout(timer);
    if (outer) outer.removeEventListener('abort', onOuterAbort);
  }
}

function isTimeoutAbort(e: unknown): boolean {
  return e instanceof DOMException && e.name === 'AbortError';
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetchWithTimeout(path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
      credentials: 'same-origin',
    });
  } catch (e) {
    if (isTimeoutAbort(e)) {
      throw new ApiError('The server took too long to answer, so nothing was saved yet. Check your connection and try again.', 0, 'NETWORK');
    }
    throw new ApiError('Could not reach the server. Check your connection and try again.', 0, 'NETWORK');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw toApiError(res.status, body);
  return body as T;
}

// Mode is cached for a minute, not forever: a transient API outage
// must not pin the app in local mode for the whole session (offline
// edits would later be clobbered by the server copy). A failed
// health check is never cached. Pass force=true after sign-in or a
// save failure to re-check immediately.
export async function detectMode(force = false): Promise<ApiMode> {
  if (!force && mode && Date.now() - modeCheckedAt < MODE_CACHE_MS) return mode;
  try {
    const r = await fetchWithTimeout('/api/health', { credentials: 'same-origin' });
    if (!r.ok) return mode ?? 'local';
    const b = await r.json().catch(() => ({}));
    mode = (b as { db?: boolean }).db === false ? 'local' : 'server';
    modeCheckedAt = Date.now();
    modeConfirmed = true;
    return mode;
  } catch {
    return mode ?? 'local';
  }
}

// Whether photo/video uploads can actually work right now, so the UI
// can hide upload invites instead of offering a picker that fails.
export async function fetchUploadsAvailable(): Promise<boolean> {
  try {
    const r = await req<{ available: boolean }>('/api/uploads/status');
    return r.available === true;
  } catch {
    return false;
  }
}

export function getMode(): ApiMode {
  return mode ?? 'local';
}

// --- Auth ---
export async function signup(email: string, password: string, displayName: string) {
  const r = await req<{ user: { id: string; email: string; displayName: string } }>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password, displayName }),
  });
  profileVersion = null;
  lastKnownDoc = null;
  return r;
}
export async function login(email: string, password: string) {
  const r = await req<{ user: { id: string; email: string; displayName: string } }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  profileVersion = null;
  lastKnownDoc = null;
  return r;
}
// Sign-out must be awaited by the caller. Resolves { ok: true } only
// when the server confirmed the session is deleted (or in local
// mode, where there is no server session). On failure it resolves
// { ok: false, error } and never throws: the caller should still
// clear local state, but tell the user on a shared device to close
// the tab, because the server session may still be alive.
export async function logout(): Promise<{ ok: boolean; error?: string }> {
  profileVersion = null;
  lastKnownDoc = null;
  // Only skip the server call when local mode was actually confirmed
  // by a health answer; a failed health check must not leave a live
  // session cookie behind on a shared device.
  if ((await detectMode()) === 'local' && modeConfirmed) return { ok: true };
  try {
    await req('/api/auth/logout', { method: 'POST' });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Sign-out could not be confirmed.' };
  }
}
export async function me() {
  return req<{ user: { id: string; email: string; displayName: string } | null }>('/api/auth/me');
}
export async function forgotPassword(email: string) {
  return req<{ ok: boolean }>('/api/auth/forgot', { method: 'POST', body: JSON.stringify({ email }) });
}
export async function resetPassword(token: string, newPassword: string) {
  return req<{ ok: boolean }>('/api/auth/reset', { method: 'POST', body: JSON.stringify({ token, newPassword }) });
}
export async function changePassword(currentPassword: string, newPassword: string) {
  return req<{ ok: boolean }>('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}
export async function deleteAccount() {
  return req<{ ok: boolean }>('/api/auth/account', { method: 'DELETE' });
}

// --- Profile doc ---
// Version contract (wave 2 save queue builds on this):
// - The server owns a version number per profile. loadProfile /
//   loadProfileWithVersion remember it here; every successful
//   saveProfile updates it. The doc's own serverVersion field is
//   server-written and may lag in app state: never read it for
//   concurrency, use getProfileVersion() / the save result.
// - saveProfile(doc) sends the remembered version. saveProfile(doc,
//   version) sends an explicit one (the merge-retry path).
// - saveProfile NEVER throws and NEVER returns a bare boolean. It
//   resolves a SaveProfileResult the UI must check: only ok:true
//   means saved. Show `error` as-is on failure; keep the change
//   queued locally when retryable is true.
// - PROFILE_STALE: someone (another tab/device, or Derek in Coach)
//   saved after this client loaded. Nothing was written, so no
//   Coach reply/approval/nudge was clobbered. result.serverData /
//   result.serverVersion carry the current server copy: merge the
//   pending local change onto serverData, then
//   saveProfile(merged, result.serverVersion) once. Do not retry
//   the stale doc with the new version unmerged.
// - Retry safety: resending the same save after a NETWORK /
//   SERVER_ERROR failure is safe. If the first attempt actually
//   landed, the retry returns PROFILE_STALE whose serverData
//   already contains the change; treat that as saved after
//   checking, or merge and retry as above.
// - One automatic retry is built in: when the only server-side
//   changes since load are Coach/server-written fields (a reply,
//   approval, nudge, upload record, beta change), saveProfile
//   resends once with the fresh version and the server merge keeps
//   those fields, so a Coach write never deadlocks client saves.
//   PROFILE_STALE is returned only when real client data diverged
//   (another tab/device), which needs the merge above.
// - SESSION_EXPIRED: sign-in expired. Send the user to sign in;
//   do not drop to local mode or keep queueing saves as if offline.
// - PROFILE_TOO_LARGE: over the 1MB server cap; not retryable,
//   show the error. EMPTY_PROFILE_GUARD: server kept the real
//   profile over an empty doc; reload from serverData.
let profileVersion: number | null = null;
let lastKnownDoc: ProfileDoc | null = null;

const COACH_WRITTEN_KEYS = new Set([
  'serverVersion', 'assessmentStatus', 'assessmentReviewedAt',
  'phase5Approved', 'correctiveOverrideApproved', 'correctiveOverrideReviewedAt', 'calorieCalcEnabled', 'cesSheet', 'balanceBaseline',
  'betaRedeemed', 'betaExpiresAt', 'betaRedeemedAt', 'betaExpired',
  'phaseOverride', 'cesStep', 'xp', 'badges', 'armorEarned',
  'rarityEarned', 'messages', 'nudges', 'retests', 'assessmentVideos',
  'progressPhotos', 'trialStartedAt', 'checkinMode', 'checkinFrequency',
  'hurtExercises', 'dislikedExercises', 'exerciseFeedback',
]);

function onlyCoachFieldsChanged(serverData: ProfileDoc): boolean {
  if (!lastKnownDoc) return false;
  const keys = new Set([...Object.keys(serverData), ...Object.keys(lastKnownDoc)]);
  for (const k of keys) {
    const a = JSON.stringify((serverData as unknown as Record<string, unknown>)[k]);
    const b = JSON.stringify((lastKnownDoc as unknown as Record<string, unknown>)[k]);
    if (a !== b && !COACH_WRITTEN_KEYS.has(k)) return false;
  }
  return true;
}

export function getProfileVersion(): number | null {
  return profileVersion;
}
export function setProfileVersion(version: number | null): void {
  profileVersion = version;
}

export type SaveProfileResult =
  | { ok: true; version: number; updatedAt: string | null }
  | {
      ok: false;
      code: 'SESSION_EXPIRED' | 'PROFILE_STALE' | 'EMPTY_PROFILE_GUARD' | 'PROFILE_TOO_LARGE' | 'RATE_LIMITED' | 'NETWORK' | 'LOCAL_MODE' | 'SERVER_ERROR';
      error: string;
      status?: number;
      retryable: boolean;
      retryAfterSeconds?: number;
      serverVersion?: number;
      serverData?: ProfileDoc;
    };

const PROFILE_MAX_BYTES = 1_000_000;

// loadProfile throws when the server cannot be reached, after retries.
// That is deliberate: callers must tell "the server did not answer" apart
// from "this account has no profile yet" (null). The old version returned
// null for both, so a single failed fetch looked like a brand-new account
// and the app then saved a fresh default over the real profile in Neon.
// A 401 is not retried: it throws ApiError code SESSION_EXPIRED so the
// caller routes to sign-in instead of local mode.
export async function loadProfileWithVersion(): Promise<{ data: ProfileDoc; version: number } | null> {
  const m = await detectMode();
  if (m === 'local') return null;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await req<{ data: ProfileDoc; version?: number }>('/api/profile');
      profileVersion = typeof r.version === 'number' ? r.version : null;
      if (!r.data || !Object.keys(r.data).length) {
        lastKnownDoc = null;
        return null;
      }
      lastKnownDoc = JSON.parse(JSON.stringify(r.data)) as ProfileDoc;
      return { data: r.data, version: profileVersion ?? 0 };
    } catch (e) {
      lastErr = e;
      if (e instanceof ApiError && (e.code === 'SESSION_EXPIRED' || e.status === 401)) throw e;
      await new Promise((r) => window.setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Could not load your profile.');
}

export async function loadProfile(): Promise<ProfileDoc | null> {
  const r = await loadProfileWithVersion();
  return r ? r.data : null;
}

export async function saveProfile(doc: ProfileDoc, version?: number): Promise<SaveProfileResult> {
  const first = await saveProfileOnce(doc, version);
  if (
    !first.ok &&
    first.code === 'PROFILE_STALE' &&
    first.serverData &&
    typeof first.serverVersion === 'number' &&
    onlyCoachFieldsChanged(first.serverData)
  ) {
    const retry = await saveProfileOnce(doc, first.serverVersion);
    if (retry.ok) return retry;
  }
  return first;
}

async function saveProfileOnce(doc: ProfileDoc, version?: number): Promise<SaveProfileResult> {
  const m = await detectMode();
  if (m === 'local') {
    return { ok: false, code: 'LOCAL_MODE', error: 'Saved on this device only.', retryable: false };
  }
  const sendVersion = version ?? profileVersion;
  const payload = sendVersion === null ? { data: doc } : { data: doc, version: sendVersion };
  if (new TextEncoder().encode(JSON.stringify(doc)).length > PROFILE_MAX_BYTES) {
    return {
      ok: false,
      code: 'PROFILE_TOO_LARGE',
      error: 'Your profile is too large to save online, so this change was not saved. Tell Derek so he can trim old entries with you.',
      retryable: false,
    };
  }
  try {
    const r = await req<{ ok: boolean; version: number; updatedAt: string | null }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    profileVersion = r.version;
    lastKnownDoc = JSON.parse(JSON.stringify(doc)) as ProfileDoc;
    return { ok: true, version: r.version, updatedAt: r.updatedAt ?? null };
  } catch (e) {
    if (e instanceof ApiError) {
      const known = ['SESSION_EXPIRED', 'PROFILE_STALE', 'EMPTY_PROFILE_GUARD', 'PROFILE_TOO_LARGE', 'RATE_LIMITED', 'NETWORK'] as const;
      const code = (known as readonly string[]).includes(e.code)
        ? (e.code as (typeof known)[number])
        : 'SERVER_ERROR';
      return {
        ok: false,
        code,
        error: e.message,
        status: e.status,
        retryable: code === 'NETWORK' || code === 'SERVER_ERROR' || code === 'RATE_LIMITED',
        retryAfterSeconds: e.retryAfterSeconds,
        serverVersion: e.serverVersion,
        serverData: e.serverData,
      };
    }
    return { ok: false, code: 'NETWORK', error: 'Could not reach the server. Check your connection and try again.', retryable: true };
  }
}

// --- Beta ---
// The beta code is server-only: it is never in the client bundle, so
// local mode cannot verify one and must not grant access. On success
// the server has already written betaRedeemed / betaExpiresAt onto
// the profile and bumped its version (remembered here), so the
// caller should reload the profile or set those fields from this
// result; a later save will not clobber them either way.
export async function redeemBeta(code: string): Promise<{
  ok: boolean;
  usesLeft?: number;
  alreadyRedeemed?: boolean;
  expiresAt?: string | null;
  error?: string;
  code?: string;
}> {
  const m = await detectMode();
  if (m === 'local') {
    return { ok: false, code: 'LOCAL_MODE', error: 'Beta codes need a connection. Sign in online, then enter your code.' };
  }
  try {
    const r = await req<{ ok: boolean; usesLeft?: number; alreadyRedeemed?: boolean; expiresAt?: string | null; version?: number }>('/api/beta/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    if (typeof r.version === 'number') profileVersion = r.version;
    return { ok: true, usesLeft: r.usesLeft, alreadyRedeemed: r.alreadyRedeemed, expiresAt: r.expiresAt ?? null };
  } catch (e) {
    return {
      ok: false,
      code: e instanceof ApiError ? e.code : 'SERVER_ERROR',
      error: e instanceof Error ? e.message : 'That code did not work.',
    };
  }
}


// Upload POSTs throw ApiError like everything else: UPLOAD_UNAVAILABLE
// (503, storage not set up; nothing was uploaded, show the message and
// let the flow finish without the file), SESSION_EXPIRED, NETWORK.
async function postForm(path: string, form: FormData): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(path, { method: 'POST', body: form, credentials: 'same-origin' });
  } catch {
    throw new ApiError('Could not reach the server, so nothing was uploaded. Check your connection and try again.', 0, 'NETWORK');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw toApiError(res.status, body);
  return body as Record<string, unknown>;
}

// --- Assessment videos ---
export async function uploadAssessmentVideo(file: File, label: string, week: number) {
  const form = new FormData();
  form.append("video", file);
  form.append("label", label);
  form.append("week", String(week));
  const body = await postForm("/api/assessment/video", form);
  return body as {
    ok: boolean;
    video: { id: string; key: string; label: string; date: string; week: number; sizeBytes: number; contentType: string };
  };
}
export function coachVideoUrl(userId: string, key: string) {
  const fileName = key.split("/").pop() || "";
  return `/api/coach/videos/${encodeURIComponent(userId)}/${encodeURIComponent(fileName)}`;
}
export async function coachDeleteVideo(userId: string, key: string) {
  const fileName = key.split("/").pop() || "";
  return req<{ ok: boolean }>(`/api/coach/videos/${encodeURIComponent(userId)}/${encodeURIComponent(fileName)}`, {
    method: "DELETE",
  });
}

// --- Check-in / message videos (same R2 bucket, checkin/ prefix) ---
export async function uploadCheckinVideo(file: File, label: string, week: number) {
  const form = new FormData();
  form.append("video", file);
  form.append("label", label);
  form.append("week", String(week));
  const body = await postForm("/api/checkin/video", form);
  return body as {
    ok: boolean;
    video: { id: string; key: string; label: string; date: string; week: number; sizeBytes: number; contentType: string };
  };
}
export function coachCheckinVideoUrl(userId: string, key: string) {
  const fileName = key.split("/").pop() || "";
  return `/api/coach/checkin-videos/${encodeURIComponent(userId)}/${encodeURIComponent(fileName)}`;
}
export async function coachDeleteCheckinVideo(userId: string, key: string) {
  const fileName = key.split("/").pop() || "";
  return req<{ ok: boolean }>(`/api/coach/checkin-videos/${encodeURIComponent(userId)}/${encodeURIComponent(fileName)}`, {
    method: "DELETE",
  });
}

export async function uploadProgressPhoto(file: File, note: string) {
  const form = new FormData();
  form.append("photo", file);
  form.append("note", note);
  const body = await postForm("/api/progress/photo", form);
  return body as {
    ok: boolean;
    photo: { id: string; key: string; date: string; note: string; sizeBytes: number; contentType: string };
  };
}
export function progressPhotoUrl(key: string) {
  const fileName = key.split("/").pop() || "";
  return `/api/progress/photo/${encodeURIComponent(fileName)}`;
}
export async function deleteProgressPhoto(key: string) {
  const fileName = key.split("/").pop() || "";
  return req<{ ok: boolean }>(`/api/progress/photo/${encodeURIComponent(fileName)}`, {
    method: "DELETE",
  });
}
export function coachPhotoUrl(userId: string, key: string) {
  const fileName = key.split("/").pop() || "";
  return `/api/coach/photos/${encodeURIComponent(userId)}/${encodeURIComponent(fileName)}`;
}
export async function coachDeletePhoto(userId: string, key: string) {
  const fileName = key.split("/").pop() || "";
  return req<{ ok: boolean }>(`/api/coach/photos/${encodeURIComponent(userId)}/${encodeURIComponent(fileName)}`, {
    method: "DELETE",
  });
}

export async function coachSetCalorieCalc(userId: string, enabled: boolean) {
  return req<{ ok: boolean; enabled: boolean }>('/api/coach/calorie-calc', {
    method: 'POST',
    body: JSON.stringify({ userId, enabled }),
  });
}

export async function coachSetCorrectiveOverride(userId: string, approved: boolean) {
  return req<{ ok: boolean; approved: boolean }>('/api/coach/corrective-override', {
    method: 'POST',
    body: JSON.stringify({ userId, approved }),
  });
}

export async function coachSetPhase5(userId: string, approved: boolean) {
  return req<{ ok: boolean; approved: boolean }>('/api/coach/phase5', {
    method: 'POST',
    body: JSON.stringify({ userId, approved }),
  });
}

// Coach-only: remove a move flag, so the move comes back in the plan.
export async function coachUnflagExercise(userId: string, exerciseId: string) {
  return req<{ ok: boolean; exerciseId: string }>('/api/coach/unflag-exercise', {
    method: 'POST',
    body: JSON.stringify({ userId, exerciseId }),
  });
}

// Coach-only: review one pending retest. Approved and clean moves the
// client's phase, corrective steps and XP on the server, the same as
// the local applyRetestReview helper. Not approved leaves the phase put.
export async function coachReviewRetest(userId: string, week: number, approved: boolean) {
  return req<{ ok: boolean; week: number; approved: boolean }>('/api/coach/retest', {
    method: 'POST',
    body: JSON.stringify({ userId, week, approved }),
  });
}

// Coach-only: review a pending first assessment. Approve confirms the
// provisional phase and unlocks Week 1. Not yet leaves the phase
// provisional and the client can re-submit. No XP here.
export async function coachReviewAssessment(userId: string, approved: boolean) {
  return req<{ ok: boolean; approved: boolean }>('/api/coach/assessment', {
    method: 'POST',
    body: JSON.stringify({ userId, approved }),
  });
}
export async function coachSaveCesSheet(userId: string, marks: string[], notes: string, sides?: Record<string, 'right' | 'left' | 'both'>, davies?: { right: number | null; left: number | null }) {
  return req<{ ok: boolean }>('/api/coach/ces-sheet', {
    method: 'POST',
    body: JSON.stringify({ userId, marks, notes, sides, davies }),
  });
}

export async function coachSetCheckinPreference(userId: string, mode: string, frequency: string) {
  return req<{ ok: boolean; mode: string; frequency: string }>('/api/coach/checkin-preference', {
    method: 'POST',
    body: JSON.stringify({ userId, mode, frequency }),
  });
}

// --- Community board (opt-in, anonymous) ---
// The server returns only the top 5 plus your own row and the row
// directly above you. No user ids, no emails, no real names, no weight,
// no measurements ever come back from this endpoint.
export interface LeaderboardEntry {
  rank: number;
  name: string;
  classId: string;
  workouts: number;
  checkins: number;
  cardioMinutes: number;
  streak: number;
  score: number;
  isMe: boolean;
}
export interface LeaderboardResponse {
  month: string;
  monthLabel: string;
  top: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  aheadOfMe: { rank: number; workouts: number; checkins: number; cardioMinutes: number; streak: number; score: number } | null;
  totalOptedIn: number;
}
export async function fetchLeaderboard(): Promise<LeaderboardResponse> {
  return req<LeaderboardResponse>('/api/community/leaderboard');
}

// --- Coach ---
// Throws ApiError on failure: PIN_INVALID, RATE_LIMITED (with
// retryAfterSeconds; show the wait, do not keep retrying),
// COACH_PIN_NOT_SET_UP. bootstrapCode is only for first-ever PIN
// setup when Derek has set COACH_BOOTSTRAP_CODE in env.
export async function coachUnlock(pin: string, bootstrapCode?: string) {
  return req<{ ok: boolean; firstSet?: boolean }>('/api/coach/pin', {
    method: 'POST',
    body: JSON.stringify(bootstrapCode ? { pin, bootstrapCode } : { pin }),
  });
}
// Await this. Resolves { ok: false, error } when the server could
// not confirm the Coach session is deleted; never throws.
export async function coachLogout(): Promise<{ ok: boolean; error?: string }> {
  if ((await detectMode()) === 'local' && modeConfirmed) return { ok: true };
  try {
    await req('/api/coach/logout', { method: 'POST' });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Coach sign-out could not be confirmed.' };
  }
}
export async function coachClients() {
  // The server returns the profile under `profile`; older rows may
  // carry it under `data`. Coach accepts either, see Coach.tsx.
  return req<{ clients: { id: string; email: string; displayName: string; data?: ProfileDoc; profile?: ProfileDoc; version?: number; updatedAt: string }[] }>(
    '/api/coach/clients',
  );
}
export async function coachReply(userId: string, messageId: string, reply: string) {
  return req<{ ok: boolean }>('/api/coach/reply', {
    method: 'POST',
    body: JSON.stringify({ userId, messageId, reply }),
  });
}
export async function coachNudge(userId: string, text: string) {
  return req<{ ok: boolean }>('/api/coach/nudge', {
    method: 'POST',
    body: JSON.stringify({ userId, text }),
  });
}
// Chat thread: Derek sends a bubble in the client's thread.
export async function coachMessage(userId: string, text: string) {
  return req<{ ok: boolean }>('/api/coach/message', {
    method: 'POST',
    body: JSON.stringify({ userId, text }),
  });
}
// Opening a client in Coach marks their bubbles seen by Derek.
export async function coachMarkMessagesRead(userId: string) {
  return req<{ ok: boolean }>('/api/coach/messages-read', {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
}
export async function coachSettings() {
  return req<{
    code: string;
    uses: number;
    maxUses: number;
    expires: string;
    configured: boolean;
    redeemedBy: { email: string; redeemedAt: string }[];
  }>('/api/coach/settings');
}
// Saving a new code retires the old code server-side immediately.
export async function coachSetBeta(code: string, maxUses: number, expires: string) {
  return req<{ ok: boolean; code: string; maxUses: number; expires: string }>('/api/coach/beta', {
    method: 'POST',
    body: JSON.stringify({ code, maxUses, expires }),
  });
}
export async function coachResetToken(userId: string) {
  return req<{ ok: boolean; token: string }>('/api/coach/reset-token', {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
}

// Phone notifications (Web Push, Dec 20, 2026). Config is safe to
// read signed out: it only says whether Derek finished setup and
// carries the public key browsers need to subscribe.
export async function fetchPushConfig() {
  return req<{ configured: boolean; publicKey: string }>('/api/push/config');
}
export async function pushSubscribe(subscription: PushSubscriptionJSON) {
  return req<{ ok: boolean }>('/api/push/subscribe', {
    method: 'POST',
    body: JSON.stringify({ subscription }),
  });
}
export async function pushUnsubscribe(endpoint: string) {
  return req<{ ok: boolean }>('/api/push/unsubscribe', {
    method: 'POST',
    body: JSON.stringify({ endpoint }),
  });
}
export async function pushTest() {
  return req<{ ok: boolean; sent: number }>('/api/push/test', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
