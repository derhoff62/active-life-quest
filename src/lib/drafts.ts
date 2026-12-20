// Typed drafts that survive closing the app (dummy-proof round 4).
//
// Round 1 kept typed work in sessionStorage, so it survived tab
// switches but vanished when the app fully closed: a half-typed
// message, check-in note, or set weight was gone on reopen. Drafts
// now live in localStorage with a saved-at stamp and a 7-day expiry,
// so reopening the app restores them, but a stale draft from last
// month never resurrects into a form. Sign-out clears every draft
// (see clearAllDrafts, called from App finishSignOut), so the next
// person on a shared device never sees the last person's typing.
// Passwords, reset codes, Coach notes, and beta codes are never
// stored here.
//
// Old sessionStorage drafts from before this change are migrated on
// first read, so an in-progress form is not lost by the upgrade.

const PREFIX = 'al-quest-draft-v2:';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// Every draft key in the app. clearAllDrafts walks this list plus
// any prefixed key, so a future draft added with a new key is still
// cleared on sign-out as long as it goes through writeDraft.
export const DRAFT_KEYS = [
  'today-checkin-draft',
  'today-msg-draft',
  'today-call-draft',
  'today-goal-draft',
  'workout-set-draft',
  'workout-finish-minutes',
  'al-quest-cardio-draft',
  'al-quest-sleep-hours',
  'al-quest-protein-grams',
  'al-quest-metrics-draft',
  'al-quest-journal-draft',
  'al-quest-photo-note-draft',
] as const;

interface Wrapped<T> {
  v: T;
  at: number;
}

function isWrapped<T>(raw: unknown): raw is Wrapped<T> {
  return (
    !!raw &&
    typeof raw === 'object' &&
    'v' in (raw as Record<string, unknown>) &&
    typeof (raw as Record<string, unknown>).at === 'number'
  );
}

/** Read a draft, or null when there is none, it expired, or storage
 * is unavailable. Never throws: a draft is a nicety, not a gate. */
export function readDraft<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (isWrapped<T>(parsed)) {
        if (Date.now() - parsed.at > MAX_AGE_MS) {
          window.localStorage.removeItem(PREFIX + key);
          return null;
        }
        return parsed.v;
      }
      // A plain value under the new prefix: take it as-is.
      return parsed as T;
    }
    // Migrate a pre-round-4 session draft so upgrading mid-form
    // does not lose typed work.
    const legacy = window.sessionStorage.getItem(key);
    if (legacy) {
      const value = JSON.parse(legacy) as T;
      writeDraft(key, value);
      window.sessionStorage.removeItem(key);
      return value;
    }
    return null;
  } catch {
    return null;
  }
}

/** Save a draft (null clears it). Never throws. */
export function writeDraft(key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) {
      window.localStorage.removeItem(PREFIX + key);
    } else {
      const wrapped: Wrapped<unknown> = { v: value, at: Date.now() };
      window.localStorage.setItem(PREFIX + key, JSON.stringify(wrapped));
    }
    // The legacy session copy must never shadow the real draft.
    window.sessionStorage.removeItem(key);
  } catch {
    /* Draft saving is a nicety. Never block the form. */
  }
}

/** Clear every draft on this device. Called on sign-out and account
 * delete so shared-device privacy holds now that drafts persist. */
export function clearAllDrafts(): void {
  try {
    for (const key of DRAFT_KEYS) {
      window.localStorage.removeItem(PREFIX + key);
      window.sessionStorage.removeItem(key);
    }
    // Sweep any prefixed key not in the list (a future draft).
    const doomed: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(PREFIX)) doomed.push(k);
    }
    for (const k of doomed) window.localStorage.removeItem(k);
  } catch {
    /* storage unavailable */
  }
}
