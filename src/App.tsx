import { Suspense, lazy, useEffect, useRef, useState, Component, type ReactNode } from 'react';
import type { ProfileDoc } from './lib/store';
import { defaultProfile, loadLocal, saveLocal, clearLocal, loadLocalAuth, saveLocalAuth, hasFullAccess, trialEndsAt, levelForXp, normalizeCheckinFrequency, normalizeProfile, refillMana, earnedArmorIds, assessmentApproved, assessmentPending } from './lib/store';
import { clearAllDrafts } from './lib/drafts';
import { tabBadges } from './lib/badges';
import { tabNotice, type NoticeAction } from './lib/tabNotices';
import * as api from './lib/api';
import Auth from './components/Auth';
import Today from './components/Today';
import type { HealthSection } from './components/Health';
import ToastHost from './components/Toast';
import TabNoticeCard from './components/TabNotice';
import { showToast, showReward } from './lib/toast';
import { diffRewards } from './lib/rewards';
// Every tab but Today loads on first tap (Dec 20, 2026 perf audit):
// the single bundle was 1.9MB of JS (881KB gzipped) parsed on every
// phone open, including Coach (Derek-only), the generated companion
// and badge art, and the whole workout library. The service worker
// precaches the chunks in the background, so offline tab taps still
// work after the first connected load.
const Onboarding = lazy(() => import('./components/Onboarding'));
const Train = lazy(() => import('./components/Train'));
const Health = lazy(() => import('./components/Health'));
const Journey = lazy(() => import('./components/Journey'));
const Gear = lazy(() => import('./components/Gear'));
const Progress = lazy(() => import('./components/Progress'));
const Coach = lazy(() => import('./components/Coach'));
const Settings = lazy(() => import('./components/Settings'));
const tabFallback = (
  <div className="card" role="status">
    <p style={{ margin: 0 }}>Loading this tab...</p>
  </div>
);
import { RUNNER_MARK } from './lib/logo';

/* Six tabs, one row (Nov 25, 2026): 12 tabs in two rows was too much to
   scan, and clients could not find companions or badges. What was
   folded in, nothing deleted:
   - Train = Workouts + Assessment and retests (below the workouts,
     open when something is due).
   - Health = Cardio + Sleep + Food (Nutrition), one section at a time.
   - Journey = the map, companions, and Combat, as before.
   - Gear = Armor + Badges (badges below the gear, full list behind
     Show all badges).
   - Questions and settings used to sit at the bottom of Today,
     behind one tap. Dummy-proof round 2 gave them a dedicated
     Settings screen (Settings.tsx): text size, reduced motion,
     reminders, privacy, account, and About/pricing/FAQ below.
   - Coach is not a bottom tab any more: it is Derek-only and PIN-gated,
     so it lives on a Coach sign-in button in the footer, on every tab.
   'coach' and 'settings' stay in the Tab type as hidden tabs so the
   footer Help / Coach / Settings buttons work. The nav keeps its
   six tabs. Every tab also has a hash route (#/train and so on) so
   the phone back button and refresh land on the right tab. */
export type Tab = 'today' | 'train' | 'health' | 'journey' | 'gear' | 'progress' | 'coach' | 'settings';

const DEREK_EMAIL = 'activelifepersonal@gmail.com';

/** A mailto link to Derek that always works, even when the app
 * itself cannot save or load. Help must never be a dead end. */
function derekMailto(subject: string, body?: string): string {
  const q = body
    ? `?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    : `?subject=${encodeURIComponent(subject)}`;
  return `mailto:${DEREK_EMAIL}${q}`;
}

const TAB_TITLES: Record<Tab, string> = {
  today: 'Today',
  train: 'Train',
  health: 'Health',
  journey: 'Journey',
  gear: 'Gear',
  progress: 'Progress',
  coach: 'Coach',
  settings: 'Settings',
};

const HASH_TABS: Tab[] = ['today', 'train', 'health', 'journey', 'gear', 'progress', 'coach', 'settings'];

/** The tab named in the URL hash (#/train), or null when the hash
 * names no tab. Refresh and the back button read this. */
function tabFromHash(): Tab | null {
  try {
    const raw = window.location.hash.replace(/^#\/?/, '').split('/')[0].toLowerCase();
    return (HASH_TABS as string[]).includes(raw) ? (raw as Tab) : null;
  } catch {
    return null;
  }
}

/* Dirty flag: changes that exist on this device but have not been
   confirmed saved to the account. It is stored beside the local
   profile doc, with the account email, so closing the app offline
   and reopening it later still knows the local copy is ahead of
   the server and must merge back in instead of being overwritten
   by the server copy. Cleared only when a server save says ok,
   on sign-out, or when the local copy turns out to belong to a
   different account. */
const DIRTY_KEY = 'active-life-quest-dirty-v1';

function readDirty(): { email: string; at: string } | null {
  try {
    const raw = localStorage.getItem(DIRTY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { email?: unknown; at?: unknown };
    if (!parsed || typeof parsed.email !== 'string' || !parsed.email) return null;
    return { email: parsed.email, at: typeof parsed.at === 'string' ? parsed.at : '' };
  } catch {
    return null;
  }
}

function writeDirty(email: string | null) {
  try {
    if (email) localStorage.setItem(DIRTY_KEY, JSON.stringify({ email, at: new Date().toISOString() }));
    else localStorage.removeItem(DIRTY_KEY);
  } catch {
    /* storage unavailable */
  }
}

/** If one tab throws while rendering, show a small card for that tab
 * instead of blanking the whole app. The header and nav stay up, so the
 * client can tap another tab or reload. */
class TabErrorBoundary extends Component<{ tab: Tab; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(prevProps: { tab: Tab }) {
    if (prevProps.tab !== this.props.tab && this.state.failed) this.setState({ failed: false });
  }
  render() {
    if (this.state.failed) {
      return (
        <div className="card">
          <h3>This tab had a problem</h3>
          <p>It did not load. Your progress is saved. Try another tab, or reload the page.</p>
          <div className="row">
            <button className="primary" onClick={() => window.location.reload()}>Reload the page</button>
            <button onClick={() => { window.location.href = derekMailto('Active Life Quest tab problem', `Hi Derek, the ${TAB_TITLES[this.props.tab]} tab in Active Life Quest did not load. Reloading did not fix it.`); }}>
              Message Derek
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/* Short display labels for the nav: the full words do not fit on one line
   in a 6-column grid on a phone, and the old `overflow-wrap: anywhere`
   split them mid-word ("Assessm/ent", "Workout/s" on Derek's phone, Nov 22).
   The six tab labels are all short words now (Today, Train, Health,
   Journey, Gear, Progress); the full name is still the page heading
   inside the tab, and the aria-label below uses it too.
   `white-space: nowrap` means a label can never split mid-word again —
   the ellipsis is only a backstop if a phone ever renders a label wider
   than its tab.
   a label wider than its tab. "Companions" (Nov 25, 2026) is the longest
   label now, so the nav font is 0.65rem to fit it on a 360px phone. */
const TABS: { id: Tab; label: string; full: string; icon: string }[] = [
  { id: 'today', label: 'Today', full: 'Today', icon: '☀' },
  { id: 'train', label: 'Train', full: 'Train', icon: '◆' },
  { id: 'health', label: 'Health', full: 'Health', icon: '♥' },
  { id: 'journey', label: 'Journey', full: 'Journey', icon: '✦' },
  { id: 'gear', label: 'Gear', full: 'Gear', icon: '⬢' },
  { id: 'progress', label: 'Progress', full: 'Progress', icon: '▲' },
];


/** Plain date for client copy, e.g. "January 2, 2027". Date-only
 * strings are read at midday so the day never shifts by timezone. */
function formatDate(value: string | null | undefined): string {
  if (!value) return '';
  const d = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

/** Beta entitlement fields are written by the server onto the profile
 * doc. They are not part of the client ProfileDoc type, so read them
 * through this one cast instead of scattering casts around. */
function betaFields(doc: ProfileDoc): { betaExpiresAt?: string; betaExpired?: boolean } {
  return doc as ProfileDoc & { betaExpiresAt?: string; betaExpired?: boolean };
}

/** The assessment draft lives in localStorage keyed to the signed-in
 * email (see Assessment.tsx). Sign-out must clear it, or the next
 * person on a shared device could restore the last person's answers. */
function clearAssessmentDraft(email: string) {
  try {
    localStorage.removeItem(`active-life-quest-assessment-draft-v1:${encodeURIComponent((email || 'local').toLowerCase())}`);
    localStorage.removeItem(`active-life-quest-onboarding-draft-v1:${encodeURIComponent((email || 'local').toLowerCase())}`);
    // Unsaved Customize guardian changes persist the same way
    // (Armor.tsx); sign-out and account delete must clear them too,
    // or the next person on a shared device inherits the picks.
    localStorage.removeItem(`active-life-quest-customize-draft-v1:${encodeURIComponent((email || 'local').toLowerCase())}`);
  } catch {
    /* storage unavailable */
  }
  // Typed drafts now persist across closing the app (lib/drafts.ts),
  // so sign-out must clear them all, not just the assessment.
  clearAllDrafts();
}

const UNION_KEYS = ['badges', 'armorEarned', 'armorEarnedEver', 'rarityEarned'];

/** Merge a pending local doc onto the current server doc after a
 * PROFILE_STALE result. Only fields the client actually changed since
 * the last known server copy (base) are carried over, so a Coach
 * reply, approval, or nudge that landed in the meantime is kept.
 * Earned sets union so neither side loses gear or badges. */
function mergePendingOntoServer(serverData: ProfileDoc, pending: ProfileDoc, base: ProfileDoc | null): ProfileDoc {
  const merged = normalizeProfile(serverData) as unknown as Record<string, unknown>;
  const next = pending as unknown as Record<string, unknown>;
  const before = (base || {}) as unknown as Record<string, unknown>;
  for (const key of Object.keys(next)) {
    if (UNION_KEYS.includes(key)) {
      const a = Array.isArray(merged[key]) ? (merged[key] as string[]) : [];
      const b = Array.isArray(next[key]) ? (next[key] as string[]) : [];
      merged[key] = [...new Set([...a, ...b])];
    } else if (JSON.stringify(next[key]) !== JSON.stringify(before[key])) {
      merged[key] = next[key];
    }
  }
  return normalizeProfile(merged);
}

/* Fields Derek or the server writes (Coach review, beta, nudges).
   When a dirty local doc merges back onto the server copy after an
   offline stretch or a closed app, the local change wins for the
   client's own fields, but these stay with the server so an old
   local copy cannot un-approve an assessment or drop a beta grant. */
const SERVER_KEPT_KEYS = [
  'serverVersion', 'assessmentStatus', 'assessmentReviewedAt',
  'phase5Approved', 'correctiveOverrideApproved', 'correctiveOverrideReviewedAt',
  'calorieCalcEnabled', 'cesSheet', 'balanceBaseline',
  'betaRedeemed', 'betaExpiresAt', 'betaRedeemedAt', 'betaExpired',
  'phaseOverride', 'cesStep',
];

function unionById(serverList: unknown, localList: unknown): unknown[] {
  const byId = new Map<string, Record<string, unknown>>();
  const keyOf = (item: Record<string, unknown>, i: number) =>
    String(item.id || item.key || `${item.date || ''}-${i}`);
  (Array.isArray(localList) ? localList : []).forEach((item, i) => {
    if (item && typeof item === 'object') byId.set(keyOf(item as Record<string, unknown>, i), item as Record<string, unknown>);
  });
  // Server copy wins for the same id: it carries Derek's replies.
  (Array.isArray(serverList) ? serverList : []).forEach((item, i) => {
    if (item && typeof item === 'object') byId.set(keyOf(item as Record<string, unknown>, i), item as Record<string, unknown>);
  });
  return [...byId.values()];
}

/** Merge a dirty local doc (unsaved changes found on this device at
 * load) onto the current server doc. Unlike the stale-save merge
 * there is no base copy after a fresh load, so the local doc wins
 * for client fields, earned sets union, messages and nudges union
 * by id, XP never goes down, and server-written fields stay. */
function mergeDirtyLocalOntoServer(serverData: ProfileDoc, localData: ProfileDoc): ProfileDoc {
  const server = normalizeProfile(serverData) as unknown as Record<string, unknown>;
  const local = normalizeProfile(localData) as unknown as Record<string, unknown>;
  const merged: Record<string, unknown> = { ...server };
  for (const key of Object.keys(local)) {
    if (UNION_KEYS.includes(key)) {
      const a = Array.isArray(server[key]) ? (server[key] as string[]) : [];
      const b = Array.isArray(local[key]) ? (local[key] as string[]) : [];
      merged[key] = [...new Set([...a, ...b])];
    } else if (key === 'messages' || key === 'nudges' || key === 'assessmentVideos' || key === 'progressPhotos') {
      merged[key] = unionById(server[key], local[key]);
    } else if (!SERVER_KEPT_KEYS.includes(key)) {
      merged[key] = local[key];
    }
  }
  // A nudge read on this device stays read even though the server
  // copy of the nudge wins above.
  const localNudges = Array.isArray(local.nudges) ? (local.nudges as { id?: string; read?: boolean }[]) : [];
  if (Array.isArray(merged.nudges)) {
    merged.nudges = (merged.nudges as { id?: string; read?: boolean }[]).map((n) => {
      const seen = localNudges.find((x) => x.id && x.id === n.id);
      return seen?.read ? { ...n, read: true } : n;
    });
  }
  // Same for thread read receipts: a Derek bubble read on this
  // device stays read even though the server copy wins above.
  const localMessages = Array.isArray(local.messages) ? (local.messages as { id?: string; readByClientAt?: string }[]) : [];
  if (Array.isArray(merged.messages)) {
    merged.messages = (merged.messages as { id?: string; readByClientAt?: string }[]).map((m) => {
      const seen = localMessages.find((x) => x.id && x.id === m.id);
      return seen?.readByClientAt && !m.readByClientAt ? { ...m, readByClientAt: seen.readByClientAt } : m;
    });
  }
  merged.xp = Math.max(Number(server.xp) || 0, Number(local.xp) || 0);
  if (server.trialStartedAt) merged.trialStartedAt = server.trialStartedAt;
  merged.email = server.email || local.email;
  merged.displayName = server.displayName || local.displayName;
  return normalizeProfile(merged);
}

/** Whether a local doc holds real progress worth merging. Guards
 * the dirty merge against a near-empty local copy (for example a
 * text-size pick on the sign-in screen) wiping a real account. */
function localHasProgress(doc: ProfileDoc | null): boolean {
  return !!doc && (doc.guardianPicked || doc.xp > 0 || doc.assessmentDone || doc.workouts.length > 0);
}

export interface Ctx {
  doc: ProfileDoc;
  save: (next: ProfileDoc) => void;
  update: (fn: (d: ProfileDoc) => void) => void;
  // go() can also open a section on the destination tab: pass an
  // element id and go() opens any closed <details> around it, then
  // scrolls to it (Dec 5, 2026: cross-tab buttons used to scroll to
  // a target inside a closed section, where nothing was visible).
  go: (t: Tab, section?: string, anchor?: string) => void;
  auth: { email: string; displayName: string } | null;
  serverMode: boolean;
  /** Show a short toast at the top of the screen ("Saved", "+10 XP"). */
  toast: (msg: string) => void;
}

export default function App() {
  const [doc, setDoc] = useState<ProfileDoc | null>(null);
  const [auth, setAuth] = useState<{ email: string; displayName: string } | null>(null);
  // Refresh restores the tab from the hash route (#/train and so on).
  const [tab, setTab] = useState<Tab>(() => tabFromHash() ?? 'today');
  const [pressedTab, setPressedTab] = useState<string | null>(null);
  const [serverMode, setServerMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  // True only once the server profile for the CURRENT signed-in account
  // has actually answered (with a profile, or with "no profile yet").
  // save() must never PUT to the server before this is true: before the
  // fix, a failed load fell through to a fresh default doc and the next
  // save overwrote the real profile in Neon with 0 XP, no guardian.
  const [remoteReady, setRemoteReady] = useState(false);
  const [showBeta, setShowBeta] = useState(false);
  const [betaCode, setBetaCode] = useState('');
  const [betaMsg, setBetaMsg] = useState('');
  const [betaBusy, setBetaBusy] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmTrial, setConfirmTrial] = useState(false);
  const [deleteMsg, setDeleteMsg] = useState('');
  // Honest save state. "Saved" is only shown after the server says
  // ok. A failure keeps a visible not-saved banner with a retry
  // button instead of a toast that claims success.
  const [saveState, setSaveState] = useState<'idle' | 'pending' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState('');
  const [saveRetryable, setSaveRetryable] = useState(false);
  // Shown above the sign-in form: session expiry and unconfirmed
  // sign-out both land here so the warning survives the route change.
  const [authNotice, setAuthNotice] = useState('');
  // Session expiry routes to the sign-in form in login mode with
  // this email already filled in.
  const [authPrefillEmail, setAuthPrefillEmail] = useState('');
  const [uploadsAvailable, setUploadsAvailable] = useState<boolean | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [authLoadedFor, setAuthLoadedFor] = useState('');

  // Serialized save queue. Rapid changes coalesce into one pending
  // doc (the latest full doc already includes the earlier changes),
  // one save is in flight at a time, and a change made during a save
  // is sent right after it instead of racing it out of order.
  const pendingRef = useRef<ProfileDoc | null>(null);
  const inFlightRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  // Last doc the server confirmed (loaded or saved). The stale merge
  // diffs the pending doc against this to find what the client changed.
  const baseRef = useRef<ProfileDoc | null>(null);
  // Local edits held across a session expiry so signing back in can
  // merge and save them instead of clobbering them with the server copy.
  const preservedRef = useRef<{ email: string; doc: ProfileDoc } | null>(null);
  const docRef = useRef<ProfileDoc | null>(null);
  const tabRef = useRef<Tab>(tab);
  tabRef.current = tab;
  // The tab content region. Navigation moves focus here and the
  // document title names the tab, so keyboard and screen reader
  // users land on the new screen instead of wherever they were.
  const mainRef = useRef<HTMLDivElement | null>(null);
  const authRef = useRef<{ email: string; displayName: string } | null>(null);
  const serverModeRef = useRef(false);
  const remoteReadyRef = useRef(false);
  // Bumped on sign-out so a save still in flight cannot resurrect
  // the signed-out profile when it lands.
  const authGenRef = useRef(0);
  docRef.current = doc;
  authRef.current = auth;
  serverModeRef.current = serverMode;
  remoteReadyRef.current = remoteReady;

  function scheduleFlush(delayMs = 500) {
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void flushSave();
    }, delayMs);
  }

  async function flushSave() {
    if (inFlightRef.current || !pendingRef.current) return;
    if (!serverModeRef.current || !authRef.current || !remoteReadyRef.current) return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    inFlightRef.current = true;
    setSaveState('saving');
    const gen = authGenRef.current;
    let sent = pendingRef.current;
    let failed = false;
    try {
      let result = await api.saveProfile(sent);
      if (gen !== authGenRef.current) return;
      if (!result.ok && result.code === 'PROFILE_STALE' && result.serverData && typeof result.serverVersion === 'number') {
        // Someone saved after this client loaded (another tab or
        // device, or Derek in Coach). Merge the pending change onto
        // the server copy, then save once with the fresh version.
        const merged = mergePendingOntoServer(result.serverData, sent, baseRef.current);
        if (docRef.current === sent) {
          docRef.current = merged;
          setDoc(merged);
        }
        saveLocal(merged);
        if (pendingRef.current === sent) pendingRef.current = merged;
        sent = merged;
        result = await api.saveProfile(merged, result.serverVersion);
        if (gen !== authGenRef.current) return;
      }
      if (result.ok) {
        baseRef.current = sent;
        if (pendingRef.current === sent) pendingRef.current = null;
        // The server confirmed the save, so the local copy is no
        // longer ahead of the account. A newer change still queued
        // keeps the dirty flag until its own save lands.
        if (!pendingRef.current) writeDirty(null);
        setSaveError('');
        setSaveRetryable(false);
        setSaveState(pendingRef.current ? 'pending' : 'saved');
      } else if (result.code === 'SESSION_EXPIRED') {
        // Never fall back to local mode on an expired session: keep
        // the edits on this device, warn, and route to sign-in. The
        // preserved doc merges back in after sign-in.
        failed = true;
        preservedRef.current = { email: authRef.current?.email || sent.email || '', doc: pendingRef.current || sent };
        saveLocal(preservedRef.current.doc);
        writeDirty(preservedRef.current.email);
        setAuthPrefillEmail(preservedRef.current.email);
        pendingRef.current = null;
        setSaveError(result.error);
        setSaveRetryable(false);
        setSaveState('error');
        setAuthNotice('Your sign-in expired, so your latest changes are not saved to your account yet. They are kept on this device. Sign in again and the app will save them.');
        showToast('Not saved. Your sign-in expired. Sign in again to save your changes.');
        setAuth(null);
        setRemoteReady(false);
        setAuthLoadedFor('');
      } else if (result.code === 'EMPTY_PROFILE_GUARD' && result.serverData) {
        failed = true;
        const serverDoc = normalizeProfile(result.serverData);
        baseRef.current = serverDoc;
        if (docRef.current === sent) {
          docRef.current = serverDoc;
          setDoc(serverDoc);
          saveLocal(serverDoc);
        }
        if (pendingRef.current === sent) pendingRef.current = null;
        if (!pendingRef.current) writeDirty(null);
        setSaveError(result.error);
        setSaveRetryable(false);
        setSaveState('error');
        showToast(`Not saved. ${result.error}`);
      } else {
        // Includes PROFILE_TOO_LARGE (the 1MB cap): the server error
        // text is shown as-is in the banner and the toast, the change
        // stays queued on this device, and nothing claims it saved.
        failed = true;
        setSaveError(result.error);
        setSaveRetryable(result.retryable);
        setSaveState('error');
        showToast(result.error.toLowerCase().includes('not saved') ? result.error : `Not saved. ${result.error}`);
        if (result.code === 'RATE_LIMITED' && result.retryable) {
          scheduleFlush(Math.min(60, Math.max(5, result.retryAfterSeconds || 15)) * 1000);
        }
      }
    } finally {
      inFlightRef.current = false;
      // A newer change landed while this save was in flight: send it
      // next, in order. After a failure with no newer change, wait
      // for the retry button instead of looping.
      if (pendingRef.current && pendingRef.current !== sent) scheduleFlush(300);
      else if (pendingRef.current && !failed) scheduleFlush(300);
    }
  }

  // Whether photo and video uploads can actually work right now, so
  // the footer never invites an upload that would fail.
  useEffect(() => {
    let live = true;
    void api.fetchUploadsAvailable().then((available) => {
      if (live) setUploadsAvailable(available);
    });
    return () => { live = false; };
  }, []);

  // Changes queued before the server profile finished loading go out
  // as soon as it is ready.
  useEffect(() => {
    if (remoteReady && pendingRef.current) scheduleFlush(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteReady]);

  // Back online: flush whatever is still queued instead of waiting
  // for the client to notice the not-saved card and tap retry.
  useEffect(() => {
    const onOnline = () => {
      if (pendingRef.current && remoteReadyRef.current) {
        showToast('Back online. Saving your changes now.');
        scheduleFlush(0);
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Midnight and visibility tick: an app left open overnight (or
  // brought back to the front the next morning) re-renders so
  // Today, streaks, and reminder cards show the new day instead of
  // yesterday. Today is also keyed by day below, so its daily
  // forms start fresh.
  const [, setDayTick] = useState(0);
  useEffect(() => {
    let timer: number | null = null;
    const scheduleMidnight = () => {
      const now = new Date();
      const next = new Date(now);
      next.setHours(24, 0, 0, 250);
      timer = window.setTimeout(() => {
        setDayTick((t) => t + 1);
        scheduleMidnight();
      }, Math.max(1000, next.getTime() - now.getTime()));
    };
    scheduleMidnight();
    const onVisible = () => {
      if (document.visibilityState === 'visible') setDayTick((t) => t + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Hash routing: each tab is #/today, #/train, and so on. The
  // phone back button walks back through tabs, refresh restores
  // the tab, and back from the first screen (Today at the root)
  // leaves the app naturally instead of being trapped.
  useEffect(() => {
    if (!tabFromHash()) {
      try {
        window.history.replaceState({ tab: tabRef.current }, '', `#/${tabRef.current}`);
      } catch {
        /* history unavailable */
      }
    }
    const onPop = () => {
      const next = tabFromHash() ?? 'today';
      if (next !== tabRef.current) {
        setTab(next);
        window.scrollTo({ top: 0 });
        window.setTimeout(() => mainRef.current?.focus({ preventScroll: true }), 0);
      }
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', onPop);
    };
  }, []);

  // The browser or phone title names the current screen.
  useEffect(() => {
    document.title = auth ? `${TAB_TITLES[tab]} · Active Life Quest` : 'Sign in · Active Life Quest';
  }, [tab, auth]);

  // Load the server profile for one signed-in user, behind the loading
  // screen. Runs on first mount AND after every sign-in / sign-up: the
  // old code only ran on mount, so signing in (or signing back in after
  // sign-out) never reloaded the server profile and the app showed a
  // fresh 0 XP default as if the account were new, with no loading
  // screen at all. A failed load stays on the loading screen with a
  // Retry button instead of falling through to a fresh default that a
  // later save could write over the real profile.
  const loadRemoteProfile = async (user: { email: string; displayName: string }) => {
    setLoading(true);
    setLoadError('');
    try {
      const remote = await api.loadProfile();
      // A text size picked on the sign-in screen carries into the
      // account instead of snapping back to Standard on load.
      const localPref = loadLocal();
      const preserved = preservedRef.current && preservedRef.current.email.toLowerCase() === user.email.toLowerCase()
        ? preservedRef.current.doc
        : null;
      // Dirty local copy: changes made on this device that never
      // reached the account (offline, or the app was closed first).
      // They merge back in below instead of the server copy
      // overwriting them. A dirty mark for a different account is
      // dropped: that local copy is about to be replaced anyway,
      // and merging one person's changes into another account on a
      // shared device must never happen.
      const dirty = readDirty();
      const dirtyLocal = !preserved && dirty && dirty.email.toLowerCase() === user.email.toLowerCase()
        ? loadLocal()
        : null;
      if (dirty && dirty.email.toLowerCase() !== user.email.toLowerCase()) writeDirty(null);
      if (remote) {
        const next = normalizeProfile(remote);
        if (localPref) next.largeText = !!localPref.largeText;
        const priorBase = baseRef.current;
        baseRef.current = next;
        if (preserved) {
          // Edits kept across a session expiry merge onto the server
          // copy and go back into the save queue, so signing in again
          // saves them instead of clobbering them.
          const merged = mergePendingOntoServer(next, preserved, priorBase);
          preservedRef.current = null;
          setDoc(merged);
          saveLocal(merged);
          pendingRef.current = merged;
        } else if (dirtyLocal && localHasProgress(dirtyLocal) && !(next.guardianPicked && !dirtyLocal.guardianPicked)) {
          // Unsaved changes found on this device: merge them onto
          // the server copy, show the merged doc, and queue a save.
          // The dirty flag stays until that save says ok.
          const merged = mergeDirtyLocalOntoServer(next, dirtyLocal);
          if (localPref) merged.largeText = !!localPref.largeText;
          setDoc(merged);
          saveLocal(merged);
          pendingRef.current = merged;
          showToast('We found changes on this device that had not saved to your account. They are back in the app and saving now.');
        } else {
          if (dirtyLocal) writeDirty(null);
          setDoc(next);
          saveLocal(next);
        }
      } else {
        // No server profile yet (a brand-new account): only use the
        // local copy if it actually holds progress. Otherwise start
        // from a fresh default, which is the correct first-run state.
        const local = normalizeProfile(preserved || loadLocal());
        const hasLocal = local.guardianPicked || local.xp > 0 || local.assessmentDone || local.workouts.length > 0;
        local.email = local.email || user.email;
        local.displayName = local.displayName || user.displayName;
        if (localPref) local.largeText = !!localPref.largeText;
        baseRef.current = null;
        setDoc(hasLocal ? local : { ...local, email: user.email, displayName: user.displayName });
        if (preserved) {
          preservedRef.current = null;
          pendingRef.current = local;
        } else if (dirtyLocal && hasLocal) {
          // No server profile yet, but this device holds unsaved
          // progress for this account. Queue it so it reaches the
          // account instead of living only here.
          pendingRef.current = local;
          showToast('We found changes on this device that had not saved to your account. They are back in the app and saving now.');
        }
      }
      setAuthNotice('');
      setRemoteReady(true);
      remoteReadyRef.current = true;
      if (pendingRef.current) scheduleFlush(0);
    } catch (e) {
      if (e instanceof api.ApiError && e.code === 'SESSION_EXPIRED') {
        // Route to sign-in, never to a local fallback. Local edits
        // stay on this device and merge back in after sign-in.
        if (docRef.current) {
          preservedRef.current = { email: user.email, doc: docRef.current };
          saveLocal(docRef.current);
          writeDirty(user.email);
        }
        setAuthPrefillEmail(user.email);
        setAuthNotice('Your sign-in expired, so your latest changes are not saved to your account yet. They are kept on this device. Sign in again and the app will save them.');
        setAuth(null);
        setRemoteReady(false);
        setAuthLoadedFor('');
      } else {
        setLoadError(e instanceof Error ? e.message : 'Your profile could not be loaded. Check your connection and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Text size setting: Large puts .large-text on <html> so the root
  // font size scales app-wide (see styles.css). The class used to sit
  // on a wrapper div where the body.large-text rule never matched, so
  // the toggle did nothing. Default Standard, saved in the profile.
  useEffect(() => {
    document.documentElement.classList.toggle('large-text', !!doc?.largeText);
  }, [doc?.largeText]);

  useEffect(() => {
    (async () => {
      const mode = await api.detectMode();
      setServerMode(mode === 'server');
      if (mode === 'server') {
        // Server mode is confirmed, so there is no local fallback: a
        // signed-out or expired session goes to sign-in. Only the
        // text size picked on this device carries over.
        const signedOutDoc = defaultProfile();
        signedOutDoc.largeText = !!loadLocal()?.largeText;
        try {
          const meRes = await api.me();
          if (meRes.user) {
            setAuth(meRes.user);
            // Mark this account as loaded here so the auth effect below
            // does not load the same profile a second time.
            setAuthLoadedFor(meRes.user.email);
            await loadRemoteProfile(meRes.user);
            return;
          }
        } catch (e) {
          if (!(e instanceof api.ApiError && e.code === 'SESSION_EXPIRED')) {
            setAuthNotice('The app could not check your sign-in. Sign in again to keep going.');
          }
        }
        // A session that expired while the app was closed lands on
        // login mode with the last signed-in email filled in.
        const lastAuth = loadLocalAuth();
        if (lastAuth?.email) setAuthPrefillEmail(lastAuth.email);
        setDoc(signedOutDoc);
        setLoading(false);
        return;
      }
      const localAuth = loadLocalAuth();
      if (localAuth) setAuth(localAuth);
      const localDoc = normalizeProfile(loadLocal());
      localDoc.email = localDoc.email || localAuth?.email || '';
      localDoc.displayName = localDoc.displayName || localAuth?.displayName || '';
      setDoc(localDoc);
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After sign-in / sign-up, reload the server profile for that account.
  // Auth's onAuth calls this through handleAuth below; it is an effect
  // here so the reload also happens whenever auth changes.
  useEffect(() => {
    if (auth && serverMode && auth.email && authLoadedFor !== auth.email) {
      setAuthLoadedFor(auth.email);
      void loadRemoteProfile(auth);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth, serverMode]);

  const save = (next: ProfileDoc) => {
    const fixed = normalizeProfile(next);
    // Migrate old check-in picks: recorded video was never a check-in type,
    // and live video calls are 30 minutes, at most once a week, 1 to 4 times
    // a month, never more often than weekly.
    if ((fixed.checkinMode as string) === 'recorded-video') fixed.checkinMode = 'text';
    fixed.checkinFrequency = normalizeCheckinFrequency(fixed.checkinMode, fixed.checkinFrequency);
    fixed.lastActive = new Date().toISOString();
    fixed.level = levelForXp(fixed.xp);
    // Mana refills to full once a day, and armor is always worked out from
    // what the client has actually done, so earned gear shows as earned.
    // Both used to never run, so mana never refilled and the vault always
    // showed 1 of 30 earned.
    refillMana(fixed);
    const earned = earnedArmorIds(fixed);
    fixed.armorEarned = earned;
    // Once earned, never lost: the permanent set unions beside the
    // display cache on every save.
    fixed.armorEarnedEver = [...new Set([...(fixed.armorEarnedEver || []), ...earned])];
    fixed.rarityEarned = earned;
    docRef.current = fixed;
    setDoc(fixed);
    if (!auth) {
      // Signed out, the only pick that can change is text size.
      // Keep any real local profile on this device (unsaved changes
      // waiting for sign-in) instead of overwriting it with the
      // signed-out default doc.
      const existing = loadLocal();
      if (existing && localHasProgress(existing)) {
        existing.largeText = fixed.largeText;
        saveLocal(existing);
      } else {
        saveLocal(fixed);
      }
    } else {
      saveLocal(fixed);
      // Mark the local copy dirty until a server save confirms it.
      // This also covers local mode: if this device later reaches
      // the server account with the same email, the changes merge
      // in instead of being overwritten.
      writeDirty(auth.email);
    }
    // Never write to the server until the server profile for this account
    // has actually loaded (remoteReady). Before this guard, a fresh
    // default doc could be PUT over the real profile after a failed load.
    // Changes queue and coalesce; only an ok result means saved.
    if (serverMode && auth) {
      pendingRef.current = fixed;
      setSaveState(inFlightRef.current ? 'saving' : 'pending');
      if (remoteReady) scheduleFlush(500);
    } else {
      // Local mode, or a setting picked before sign-in: the local
      // copy above is the save, and no server save is claimed.
      setSaveState('idle');
    }
  };

  const update = (fn: (d: ProfileDoc) => void) => {
    if (!doc) return;
    const next: ProfileDoc = JSON.parse(JSON.stringify(doc));
    fn(next);
    save(next);
    // Reward popup (Dec 17 + 19, 2026): diff the doc here, in the one
    // place every change flows through, and show exactly what was
    // earned with a picture: XP, mana, level, badge, gear, streak
    // bonus, boss damage, companion, PR. Display only, award logic
    // untouched, so nothing awards twice. Action toasts confirm the
    // action and no longer repeat the amounts.
    showReward(diffRewards(doc, docRef.current || next));
  };

  // Which Health section is showing (Cardio, Sleep, or Food). go() can
  // pick it: go('health', 'sleep') opens Health on Sleep.
  const [healthSection, setHealthSection] = useState<HealthSection>('cardio');

  // Open any closed <details> around an element, then scroll to it.
  // Scrolling alone does nothing visible when the target sits inside
  // a closed section, so every cross-tab button goes through here.
  const openAnchor = (anchor: string) => {
    const el = document.getElementById(anchor);
    if (!el) return;
    let node: HTMLElement | null = el;
    while (node) {
      if (node.tagName === 'DETAILS') (node as HTMLDetailsElement).open = true;
      node = node.parentElement;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const go = (t: Tab, section?: string, anchor?: string) => {
    if (t === 'health' && section) setHealthSection(section as HealthSection);
    const changed = t !== tabRef.current;
    setTab(t);
    if (changed) {
      // One history entry per tab change, so the back button walks
      // back through tabs. Same-tab anchor jumps do not add entries.
      try {
        window.history.pushState({ tab: t }, '', `#/${t}`);
      } catch {
        /* history unavailable */
      }
      window.setTimeout(() => mainRef.current?.focus({ preventScroll: true }), 0);
    }
    window.scrollTo({ top: 0 });
    if (anchor) {
      const a = anchor;
      window.setTimeout(() => openAnchor(a), 150);
    }
  };

  // A button on the top-of-tab notice: open another tab, scroll to the
  // thing to do on this tab, or both (go first, then open and scroll
  // once the new tab has rendered). Visiting Armor or Journey no longer marks things
  // seen on arrival: the badge and the notice stay while you are on the
  // tab, and the tab itself marks them seen when you leave it.
  const handleNoticeAction = (a: NoticeAction) => {
    if (a.go) {
      go(a.go, a.section, a.anchor);
      return;
    }
    if (a.anchor) {
      openAnchor(a.anchor);
    }
  };

  // Sign-in / sign-up: in server mode the auth effect above reloads the
  // server profile for this account (behind the loading screen). Do NOT
  // update() the current doc here: while signed out it is a fresh
  // default, and writing it would clobber the real server profile.
  // In local mode there is no server profile, so keep the old behaviour.
  const handleAuth = (a: { email: string; displayName: string }) => {
    setAuthPrefillEmail('');
    setAuthNotice('');
    setAuth(a);
    saveLocalAuth(a);
    if (!serverMode) {
      update((d) => {
        d.email = a.email;
        d.displayName = a.displayName;
      });
    }
  };

  // Sign-out is awaited. Local state clears either way, but if the
  // server could not confirm the session is gone, the sign-in screen
  // warns about shared devices instead of pretending it worked.
  const finishSignOut = (logoutOk: boolean) => {
    authGenRef.current += 1;
    clearAssessmentDraft(auth?.email || doc?.email || '');
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    pendingRef.current = null;
    preservedRef.current = null;
    baseRef.current = null;
    writeDirty(null);
    clearLocal();
    setAuth(null);
    setRemoteReady(false);
    remoteReadyRef.current = false;
    setAuthLoadedFor('');
    setLoadError('');
    setSaveState('idle');
    setSaveError('');
    setConfirmSignOut(false);
    setConfirmDelete(false);
    const signedOutDoc = defaultProfile();
    signedOutDoc.largeText = !!doc?.largeText;
    setDoc(signedOutDoc);
    saveLocal(signedOutDoc);
    setAuthNotice('');
    if (!logoutOk) {
      setAuthNotice('Sign-out could not be confirmed. If this is a shared device, close this tab now so no one else can open your account.');
    }
  };

  const doSignOut = async () => {
    setSigningOut(true);
    try {
      const result = await api.logout();
      finishSignOut(result.ok);
    } finally {
      setSigningOut(false);
    }
  };

  // Delete account lives in Settings now; App keeps the handler and
  // passes it down, so the confirm state and the sign-out cleanup
  // stay in one place.
  const doDeleteAccount = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await api.deleteAccount();
      const result = await api.logout();
      finishSignOut(result.ok);
    } catch (e) {
      setDeleteMsg(e instanceof Error ? `${e.message} Try again, or email Derek at ${DEREK_EMAIL}.` : `Your account could not be deleted. Try again, or email Derek at ${DEREK_EMAIL}.`);
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loadError && auth) {
    return (
      <div className={`app${doc?.largeText ? ' large-text' : ''}`}>
        <div className="banner banner-with-mark">
          <img className="banner-mark" src={RUNNER_MARK} alt="" aria-hidden="true" />
          <div>
          <h1>Active Life Quest</h1>
          <p>Your profile could not be loaded.</p>
          </div>
        </div>
        <div className="card">
          <p>{loadError}</p>
          <p>Your progress is still saved on your account. It did not load, so the app is waiting instead of showing a fresh start.</p>
          <div className="row">
            <button
              className="primary"
              onClick={() => {
                setAuthLoadedFor('');
                void loadRemoteProfile(auth);
              }}
            >
              Try again
            </button>
            <button
              onClick={() => {
                window.location.href = derekMailto(
                  'Active Life Quest will not load',
                  `Hi Derek, Active Life Quest will not load my profile. My account email is ${auth.email}. The app said: ${loadError}`,
                );
              }}
            >
              Email Derek
            </button>
            <button disabled={signingOut} onClick={() => { void doSignOut(); }}>
              {signingOut ? 'Signing out...' : 'Sign out'}
            </button>
          </div>
          <p className="small muted">Signing out does not delete anything. Your progress stays on your account, and you can sign back in here.</p>
        </div>
      </div>
    );
  }

  if (loading || !doc) {
    return (
      <div className={`app${doc?.largeText ? ' large-text' : ''}`}>
        <div className="banner banner-with-mark">
          <img className="banner-mark" src={RUNNER_MARK} alt="" aria-hidden="true" />
          <div>
          <h1>Active Life Quest</h1>
          <p>Loading your quest...</p>
          </div>
        </div>
      </div>
    );
  }

  const ctx: Ctx = { doc, save, update, go, auth, serverMode, toast: showToast };

  if (!auth) {
    return (
      <div className={`${doc.largeText ? 'large-text' : ''}${doc.reducedMotion ? ' reduced-motion' : ''}`}>
        <div className="app">
          <ToastHost />
          {authNotice && (
            <div className="card" role="alert">
              <p>{authNotice}</p>
            </div>
          )}
          <Auth
            onAuth={handleAuth}
            largeText={!!doc.largeText}
            onTextSize={(large) => update((d) => { d.largeText = large; })}
            initialEmail={authPrefillEmail || undefined}
            initialMode={authPrefillEmail || authNotice ? 'login' : undefined}
          />
          <footer className="appfoot">
            <div className="row">
              <button
                className="primary"
                onClick={() => {
                  window.location.href = derekMailto(
                    'Active Life Quest help',
                    'Hi Derek, I need help signing in to Active Life Quest.',
                  );
                }}
              >
                Need help? Email Derek
              </button>
            </div>
            <p className="appfoot-line">
              Active Life Personal Training by Derek. Derek cannot fix, treat, diagnose, or cure pain. Move better with less discomfort. For sharp, new, worsening, or non-improving pain, see a doctor or physical therapist.
            </p>
          </footer>
        </div>
      </div>
    );
  }

  const full = hasFullAccess(doc);
  // Gold badges on the nav tabs: a number where there is a count, a plain
  // dot where it is just "needs attention". See src/lib/badges.ts.
  const badges = tabBadges(doc);
  const beta = betaFields(doc);
  const betaExpiry = formatDate(beta.betaExpiresAt);
  const trialEnd = formatDate(trialEndsAt(doc));
  const trialExpired = !!doc.trialStartedAt && !full && !doc.betaRedeemed;
  const planStatus = doc.betaRedeemed
    ? (betaExpiry ? `Beta access until ${betaExpiry}` : 'Beta access')
    : doc.trialStartedAt && full
      ? `Trial until ${trialEnd}`
      : beta.betaExpired
        ? (betaExpiry ? `Beta access ended ${betaExpiry}` : 'Beta access ended')
        : doc.trialStartedAt
          ? `Trial ended ${trialEnd}`
          : 'Free plan';

  // Trial and beta code card. It used to show only on Today after
  // the guardian was picked, so a tester with a code from Derek
  // could not find the code box during setup. Now it also sits at
  // the top of the first screen before the guardian is picked, and
  // inside Settings under Your account. One card, one place at a
  // time: the placements below never overlap.
  const betaCard = !full ? (

          <div className="card gold-frame">
            <h3>{trialExpired ? 'Your trial has ended' : beta.betaExpired ? 'Beta access has ended' : 'Free plan'}</h3>
            {!doc.guardianPicked && (
              <p><strong>Have a code from Derek?</strong> Enter it here now. You do not need to finish picking your guardian first.</p>
            )}
            {beta.betaExpired && (
              <p>Your beta access ended{betaExpiry ? ` on ${betaExpiry}` : ''}. Nothing was charged.</p>
            )}
            {trialExpired ? (
              <>
                <p>Your 14-day trial ended on {trialEnd}. No card was taken, so nothing auto-charges.</p>
                <p>Paid coaching is not set up in the app yet. This is a beta, and no one is charged in beta. Message Derek if you want to keep going.</p>
              </>
            ) : (
              <>
                <p>The assessment and Week 1 are free. After that, you can start a 14-day trial. No card is taken for the trial, and nothing auto-charges when it ends. Paid coaching is not set up in the app yet. This is a beta, and no one is charged in beta.</p>
                {!doc.trialStartedAt && !assessmentApproved(doc) && (
                  <p><strong>Wait to start the trial.</strong> {assessmentPending(doc)
                    ? 'Derek is still reviewing your assessment. The trial runs 14 days from the day you start it and cannot be paused, so starting it now wastes trial days while you wait. The best time to start is after Derek approves your assessment.'
                    : 'Your assessment is not approved yet. The trial runs 14 days from the day you start it and cannot be paused, so starting it now wastes trial days. The best time to start is after Derek approves your assessment. Week 1 is free either way.'}</p>
                )}
                {!doc.trialStartedAt && assessmentApproved(doc) && (
                  <p><strong>Good time to start:</strong> Derek has approved your assessment. The trial still runs 14 days from the day you start it and cannot be paused, so start it on a day you can train.</p>
                )}
              </>
            )}
            <div className="row">
              {doc.guardianPicked && !doc.trialStartedAt && !confirmTrial && (
                <button className="primary" onClick={() => setConfirmTrial(true)}>
                  Start my 14-day trial
                </button>
              )}
              {doc.guardianPicked && !doc.trialStartedAt && confirmTrial && (
                <span>
                  Start the trial today? It runs 14 days from today and cannot be paused.{!assessmentApproved(doc) ? ' Derek has not approved your assessment yet, so some of those 14 days would be spent waiting. Waiting costs nothing: Week 1 is free.' : ''}{' '}
                  <button
                    className="primary"
                    onClick={() => {
                      const startedAt = new Date().toISOString();
                      update((d) => {
                        d.trialStartedAt = startedAt;
                      });
                      const ends = formatDate(new Date(new Date(startedAt).getTime() + 14 * 24 * 60 * 60 * 1000).toISOString());
                      showToast(`Trial started. It ends ${ends}. No card was taken and nothing auto-charges.`);
                    }}
                  >
                    Yes, start today
                  </button>{' '}
                  <button onClick={() => setConfirmTrial(false)}>Not yet</button>
                </span>
              )}
              <button
                onClick={() => {
                  setShowBeta((v) => !v);
                  setBetaMsg('');
                }}
              >
                Have a code from Derek? Enter it here
              </button>
            </div>
            {showBeta && (
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const code = betaCode.trim();
                  if (!code) {
                    setBetaMsg('Enter your beta code first.');
                    return;
                  }
                  setBetaBusy(true);
                  setBetaMsg('');
                  api.redeemBeta(code).then((r) => {
                    setBetaBusy(false);
                    if (r.ok) {
                      const expiry = formatDate(r.expiresAt);
                      update((d) => {
                        d.betaRedeemed = true;
                        if (r.expiresAt) betaFields(d).betaExpiresAt = r.expiresAt;
                        delete betaFields(d).betaExpired;
                      });
                      const msg = r.alreadyRedeemed
                        ? `You already redeemed a beta code, so your beta access is already on.${expiry ? ` It runs until ${expiry}.` : ''}`
                        : `Beta access unlocked. Welcome to the quest.${expiry ? ` Your beta access runs until ${expiry}.` : ''}`;
                      setBetaMsg(msg);
                      showToast(msg);
                      setShowBeta(false);
                      setBetaCode('');
                    } else {
                      setBetaMsg(`${r.error || 'That code did not work.'} Check the code and try again, or message Derek below.`);
                    }
                  });
                }}
              >
                <label>
                  Beta code
                  <input value={betaCode} onChange={(e) => setBetaCode(e.target.value)} placeholder="Enter your code" autoCapitalize="characters" autoComplete="off" />
                </label>
                <button className="primary" type="submit" disabled={betaBusy}>
                  {betaBusy ? 'Checking...' : 'Unlock beta access'}
                </button>
              </form>
            )}
            {betaMsg && <p role={/did not work|could not/i.test(betaMsg) ? 'alert' : 'status'}>{betaMsg}</p>}
          </div>
  ) : null;

  return (
    <div className={`${doc.largeText ? 'large-text' : ''}${doc.reducedMotion ? ' reduced-motion' : ''}`}>
      <div className="app">
        <ToastHost />
        <div className="banner banner-with-mark">
          <img className="banner-mark" src={RUNNER_MARK} alt="" aria-hidden="true" />
          <div>
          <h1>Active Life Quest</h1>
          {/* Name, level, and XP live once, on the avatar card at the
              top of every tab. The banner keeps only plan status. */}
          <p>{planStatus}</p>
          {(saveState === 'pending' || saveState === 'saving') && <p className="small">Saving...</p>}
          {saveState === 'saved' && <p className="small">Saved</p>}
          {saveState === 'error' && <p className="small">Not saved yet. See the message below.</p>}
          </div>
        </div>

        {!serverMode && (
          <div className="notice" role="status">
            <strong>Saved on this device only.</strong> The app cannot reach its server, so your progress is saved on this device only, not to an online account. It will not carry to another phone or computer. If you already have an account, check your connection and reload before logging more progress.
          </div>
        )}

        {saveState === 'error' && saveError && (
          <div className="card" role="alert">
            <h3>Not saved</h3>
            <p>{saveError}</p>
            <p className="small muted">Your change is kept on this device. It is not saved to your account until this message clears.</p>
            <div className="row">
              {saveRetryable && (
                <button className="primary" onClick={() => scheduleFlush(0)}>Try saving again</button>
              )}
              <button
                onClick={() => {
                  window.location.href = derekMailto(
                    'Active Life Quest save problem',
                    `Hi Derek, Active Life Quest is not saving to my account. My account email is ${auth.email}. The app said: ${saveError}`,
                  );
                }}
              >
                Message Derek
              </button>
            </div>
          </div>
        )}

        <main ref={mainRef} tabIndex={-1} aria-label={TAB_TITLES[tab]} style={{ outline: 'none' }}>
        {!doc.guardianPicked && tab !== 'settings' && betaCard}
        {!doc.guardianPicked && tab !== 'train' && tab !== 'settings' && (
          <Suspense fallback={tabFallback}><Onboarding ctx={ctx} /></Suspense>
        )}
        {(() => {
          const notice = tabNotice(doc, tab);
          return notice ? <TabNoticeCard notice={notice} onAction={handleNoticeAction} /> : null;
        })()}
        <TabErrorBoundary tab={tab}>
          <Suspense fallback={tabFallback}>
          {doc.guardianPicked && tab === 'today' && <Today key={new Date().toDateString()} ctx={ctx} />}
          {tab === 'train' && <Train ctx={ctx} />}
          {doc.guardianPicked && tab === 'health' && <Health ctx={ctx} section={healthSection} onSection={setHealthSection} />}
          {doc.guardianPicked && tab === 'journey' && <Journey ctx={ctx} />}
          {doc.guardianPicked && tab === 'gear' && <Gear ctx={ctx} />}
          {doc.guardianPicked && tab === 'progress' && <Progress ctx={ctx} />}
          {tab === 'coach' && <Coach ctx={ctx} />}
          {tab === 'settings' && (
            <Settings
              ctx={ctx}
              email={auth.email}
              planStatus={planStatus}
              uploadsAvailable={uploadsAvailable}
              betaCard={betaCard}
              unsavedChanges={saveState === 'error' || saveState === 'pending' || saveState === 'saving'}
              confirmSignOut={confirmSignOut}
              setConfirmSignOut={setConfirmSignOut}
              signingOut={signingOut}
              onSignOut={() => { void doSignOut(); }}
              confirmDelete={confirmDelete}
              setConfirmDelete={setConfirmDelete}
              deleting={deleting}
              onDeleteAccount={() => { void doDeleteAccount(); }}
              deleteMsg={deleteMsg}
            />
          )}
          </Suspense>
        </TabErrorBoundary>
        </main>

        {doc.guardianPicked && tab === 'today' && betaCard}

        {/* Footer keeps only Help, Coach, and Settings, on every
            tab. Text size, sign out, and delete account moved to
            the Settings screen; the upload privacy note moved
            there too, under Privacy and sharing. Before the
            guardian is picked there is no in-app message box yet,
            so Help emails Derek instead of landing on a Today
            screen that does not exist yet. */}
        <footer className="appfoot">
          <div className="row">
            {doc.guardianPicked ? (
              <button
                className="primary"
                onClick={() => {
                  go('today', undefined, 'today-messages');
                }}
              >
                Need help? Message Derek
              </button>
            ) : (
              <button
                className="primary"
                onClick={() => {
                  window.location.href = derekMailto(
                    'Active Life Quest help',
                    `Hi Derek, I need help getting started in Active Life Quest. My account email is ${auth.email}.`,
                  );
                }}
              >
                Need help? Email Derek
              </button>
            )}
            {/* Coach used to be a bottom tab. It is Derek-only and PIN-gated,
                so it lives here in the footer instead, on every tab, with
                the unread count when Derek has messages to review. */}
            <button onClick={() => go('coach')}>
              Coach sign-in (Derek only){badges.coach?.count ? ` (${badges.coach.count})` : ''}
            </button>
            <button onClick={() => go('settings')} aria-current={tab === 'settings' ? 'page' : undefined}>
              Settings and questions
            </button>
          </div>
          <p className="appfoot-line">
            Active Life Personal Training by Derek · Derek cannot fix, treat, diagnose, or cure pain.
          </p>
        </footer>

        <nav className="nav" aria-label="Sections">
          {TABS.map((t) => {
            const badge = badges[t.id];
            return (
            <button
              key={t.id}
              className={`${tab === t.id ? 'active' : ''}${pressedTab === t.id ? ' pressed' : ''}`}
              onPointerDown={() => setPressedTab(t.id)}
              onPointerUp={() => setPressedTab(null)}
              onPointerLeave={() => setPressedTab(null)}
              onPointerCancel={() => setPressedTab(null)}
              onClick={() => { setPressedTab(null); go(t.id); }}
              aria-current={tab === t.id ? 'page' : undefined}
              aria-label={badge ? `${t.full}, ${badge.count ? `${badge.count} things to do` : 'needs attention'}` : t.full}
            >
              <span className="nav-icon" aria-hidden="true">{t.icon}</span>
              <span className="nav-label">{t.label}</span>
              {badge && (
                <span className={`badge${badge.count == null ? ' dot' : ''}`} aria-hidden="true">
                  {badge.count != null ? (badge.count > 9 ? '9+' : badge.count) : ''}
                </span>
              )}
            </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
