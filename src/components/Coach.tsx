import { useEffect, useRef, useState } from 'react';
import type { Ctx } from '../App';
import * as api from '../lib/api';
import { CES_TEMPLATES, CONTRAINDICATIONS, contraindicationRulesFor } from '../lib/data';
import Metrics, { latestMetric, TrendChart, metricSeries } from './Metrics';
import type { ProfileDoc } from '../lib/store';
import { checkinPreferenceText, checkinFrequenciesForMode, normalizeCheckinFrequency, normalizeProfile, phaseForDoc, recoveryScoreForDoc, cardioCreditedSum, pendingRetests, hasCleanApprovedRetest, retestNextPhase, applyAssessmentReview, assessmentPending, assessmentStatus, volumeTierForDoc, proteinToday, severeImbalanceForDoc, correctivePlanForDoc, correctiveBlockActive, painFlagForDoc, hiitGateForDoc } from '../lib/store';
import { weekLabel } from '../lib/yearPlan';
import { coachReminders, coachRemindersForClient, retestWeeksDue } from '../lib/coachReminders';
import { journalDaysLogged, nutritionPlateauFor, plateauDismissed, plateauMessagedRecently } from '../lib/nutritionPlateau';
import { checkinHistory, clientOverview, volumeAdjustments, volumeByWeek, workoutExerciseRows, shortDate } from '../lib/coachStats';
import { VOLUME_MUSCLES } from '../lib/data';
import GuardianEmote from './GuardianEmote';
import MessageThread from './MessageThread';
import { COACH_QUICK_REPLIES, THREAD_GUARDRAIL_COACH, coachUnreadCount, lastBubble, markThreadReadByCoach } from '../lib/thread';

interface ClientRow {
  id: string;
  email: string;
  displayName: string;
  data: ProfileDoc;
  updatedAt: string;
}

interface ContraRule { flag: string; appliesTo?: string; action: string }

// Contraindication actions for a client, from
// contraindicationRulesFor in lib/data, with the table as fallback.
function contraRulesFor(flags: string[]): ContraRule[] {
  const actions = contraindicationRulesFor(flags).actions;
  if (actions.length > 0) return actions;
  const alias: Record<string, string> = { 'Heart condition': 'Coronary or heart condition' };
  const wanted = flags.map((f) => alias[f] || f);
  return CONTRAINDICATIONS.filter((c) => wanted.includes(c.flag));
}

interface PainReportRow { id: string; date: string; move: string; note: string; context: string }

function painReportsFor(doc: ProfileDoc): PainReportRow[] {
  const raw = (doc as unknown as Record<string, unknown>).painReports;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
    .map((x, i) => ({
      id: String(x.id || `pain-${i}`),
      date: typeof x.date === 'string' ? x.date : '',
      move: String(x.exerciseName || x.exercise || x.move || x.name || x.exerciseId || 'Move not named'),
      note: String(x.note || x.text || x.detail || x.reason || ''),
      context: String(x.context || ''),
    }))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

function painFlagLine(doc: ProfileDoc): string {
  return painFlagForDoc(doc).line;
}

function painFlagActive(doc: ProfileDoc): boolean {
  return painFlagForDoc(doc).active;
}

function hiitGateLine(doc: ProfileDoc): string {
  return hiitGateForDoc(doc).line;
}

// Coach-only server writes that have no lib/api helper yet. Same
// shape as the other Coach endpoints: JSON body, same-origin cookie.
async function coachPost(path: string, body: Record<string, unknown>): Promise<void> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Coach save failed (${res.status})`);
}

export default function Coach({ ctx }: { ctx: Ctx }) {
  const { doc, update, toast } = ctx;
  const [pin, setPin] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [firstSet, setFirstSet] = useState(false);
  const [error, setError] = useState('');
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [selected, setSelected] = useState<ClientRow | null>(null);
  const [reply, setReply] = useState('');
  const [, setReplyFor] = useState('');
  // Chat thread composer (Dec 20, 2026): one box at the bottom of
  // the thread replaces the reply box on every message.
  const [threadMsg, setThreadMsg] = useState('');
  const [nudge, setNudge] = useState('');
  const [betaInfo, setBetaInfo] = useState<{ code: string; uses: number; maxUses: number; expires: string; configured: boolean; redeemedBy: { email: string; redeemedAt: string }[] } | null>(null);
  const [storageAvailable, setStorageAvailable] = useState<boolean | null>(null);
  const [pinWaitUntil, setPinWaitUntil] = useState(0);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [bootstrapCode, setBootstrapCode] = useState('');
  const [cesMarks, setCesMarks] = useState<string[]>([]);
  const [cesSides, setCesSides] = useState<Record<string, 'right' | 'left' | 'both'>>({});
  const [daviesR, setDaviesR] = useState('');
  const [daviesL, setDaviesL] = useState('');
  const [cesNotes, setCesNotes] = useState('');
  const [phase5Msg, setPhase5Msg] = useState('');
  const [correctiveMsg, setCorrectiveMsg] = useState('');
  const [safetyMsg, setSafetyMsg] = useState('');
  const [retestMsg, setRetestMsg] = useState('');
  const [assessmentMsg, setAssessmentMsg] = useState('');
  const [cesSaved, setCesSaved] = useState('');
  const [videoMsg, setVideoMsg] = useState('');
  const [nudgeMsg, setNudgeMsg] = useState('');
  const [unflagMsg, setUnflagMsg] = useState('');
  const [callTime, setCallTime] = useState('');
  const [prefMsg, setPrefMsg] = useState('');
  const [callFor, setCallFor] = useState('');
  const [deleteVideoKey, setDeleteVideoKey] = useState('');
  const [newBetaCode, setNewBetaCode] = useState('');
  const [newBetaUses, setNewBetaUses] = useState('25');
  const [newBetaExpires, setNewBetaExpires] = useState('2027-02-19');
  const [betaMsg, setBetaMsg] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [strengthEx, setStrengthEx] = useState('');
  const [resetMsg, setResetMsg] = useState('');
  // Busy key for server calls: the button shows "Saving…" / "Sending…"
  // and cannot be double-tapped while the request is in flight. Without
  // this a tap on a slow call looks dead, and a second tap double-saves.
  const [busy, setBusy] = useState('');
  const [clientsState, setClientsState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [calorieMsg, setCalorieMsg] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [confirmLock, setConfirmLock] = useState(false);
  const [confirmUnflagId, setConfirmUnflagId] = useState('');
  // Two-step review (dummy-proof round 2): the first tap on Approve /
  // Not yet only opens an inline panel naming the client, the verdict,
  // and what it does. Keep reviewing is the primary button; Yes is
  // plain. The panel is tied to one client, clears when the client
  // changes, and stays open after a failed save so Yes retries.
  const [reviewConfirm, setReviewConfirm] = useState<{ clientId: string; kind: 'assessment' | 'retest'; week: number; approved: boolean } | null>(null);
  // Dummy-proof round 3: two-step guards for the other one-tap traps.
  // Beta save kills the old code at once, a reset code replaces the
  // last one, and clearing a saved CES sheet wipes its findings, so
  // each first tap only opens a confirm naming what will happen.
  const [confirmBeta, setConfirmBeta] = useState<{ code: string; uses: number; expires: string } | null>(null);
  const [betaLoadFailed, setBetaLoadFailed] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmCesClear, setConfirmCesClear] = useState(false);
  // Safety gates (audit slice 2): clearing a pain flag, granting or
  // removing HIIT clearance, the corrective override, and Phase 5
  // approval were all one tap, next to each other, on a long card.
  // First tap only arms the button and renames it with the client;
  // second tap does it. Keyed to the client, cleared on switch.
  const [confirmSafety, setConfirmSafety] = useState('');
  useEffect(() => { setConfirmSafety(''); }, [selected?.id]);
  // Opening a client marks their thread bubbles seen (read receipt
  // on their side, unread count clears here). Local state patches
  // at once; the server stamp follows. Guarded by client id so a
  // late completion never patches a different open client.
  const readStampedFor = useRef('');
  useEffect(() => {
    if (!selected || readStampedFor.current === selected.id) return;
    if (coachUnreadCount(selected.data) === 0) { readStampedFor.current = selected.id; return; }
    readStampedFor.current = selected.id;
    const id = selected.id;
    const stamp = (data: ProfileDoc): ProfileDoc => {
      const copy = { ...data, messages: (data.messages || []).map((m) => ({ ...m })) };
      markThreadReadByCoach(copy);
      return copy;
    };
    setClients((prev) => prev.map((c) => (c.id === id ? { ...c, data: stamp(c.data) } : c)));
    setSelected((prev) => (prev && prev.id === id ? { ...prev, data: stamp(prev.data) } : prev));
    if (api.getMode() === 'server') {
      api.coachMarkMessagesRead(id).catch(() => { readStampedFor.current = ''; });
    } else {
      update((d) => { markThreadReadByCoach(d); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id]);
  const [confirmOpenId, setConfirmOpenId] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);
  // Which client is open right now, for async completions: a save
  // that finishes after Derek switched clients must never patch the
  // newly open client or show a reset code under their name.
  const selectedIdRef = useRef('');
  useEffect(() => { selectedIdRef.current = selected?.id || ''; }, [selected]);
  async function withBusy(key: string, fn: () => Promise<void>) {
    if (busy) {
      // A tap during another save used to do nothing at all, which
      // reads as a dead button. Say why, every time.
      toast('One save at a time. Wait for it to finish, then tap again.');
      return;
    }
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy('');
    }
  }

  // Re-enable the Unlock button when a rate-limit wait runs out.
  // This never retries the PIN on its own.
  useEffect(() => {
    if (!pinWaitUntil) return;
    const t = window.setTimeout(() => setPinWaitUntil(0), Math.max(0, pinWaitUntil - Date.now()));
    return () => window.clearTimeout(t);
  }, [pinWaitUntil]);

  async function loadClients() {
    setClientsState('loading');
    try {
      const r = await api.coachClients();
      setClients(r.clients.map((c) => ({ ...c, data: normalizeProfile(c.profile ?? c.data) })));
      setClientsState('ready');
    } catch {
      setClientsState('error');
    }
  }
  useEffect(() => {
    if (unlocked && api.getMode() === 'server') {
      // The server returns each profile under `profile`, not `data`.
      // Reading `data` here used to normalize an empty profile, so
      // every client showed as Phase 1 with no workouts in Coach.
      void loadClients();
      api.coachSettings().then((s) => { setBetaInfo(s); setBetaLoadFailed(false); }).catch(() => setBetaLoadFailed(true));
      api.fetchUploadsAvailable().then(setStorageAvailable).catch(() => setStorageAvailable(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked]);

  // After a server-side review, reload the client list from the
  // server so the server state wins at once: the in-memory patch used
  // to be the only copy of the review, and a reload threw it away
  // (the server only awarded some of the badges). Local mode keeps
  // the patch, since there is no server to reload from.
  async function reloadClients(selectedId: string) {
    if (api.getMode() !== 'server') return;
    try {
      const r = await api.coachClients();
      const rows = r.clients.map((c) => ({ ...c, data: normalizeProfile(c.profile ?? c.data) }));
      setClients(rows);
      const row = rows.find((cl) => cl.id === selectedId);
      if (row) setSelected(row);
    } catch { /* Keep the current view; the server already saved the review. */ }
  }

  async function unlock() {
    setError('');
    // The disabled button cannot stop the Enter key. A try during
    // the rate-limit wait must not reach the server at all.
    if (Date.now() < pinWaitUntil) {
      setError('Too many PIN tries. Wait for the timer to finish, then try again. Nothing retries on its own.');
      return;
    }
    if (!/^\d{4,8}$/.test(pin)) {
      setError('Enter a PIN of 4 to 8 digits, numbers only.');
      return;
    }
    try {
      const r = await api.coachUnlock(pin, needsBootstrap && bootstrapCode.trim() ? bootstrapCode.trim() : undefined);
      setFirstSet(!!r.firstSet);
      setPin('');
      setBootstrapCode('');
      setUnlocked(true);
    } catch (e) {
      // No auto-retry on any of these. A rate limit means wait the
      // stated time, then Derek taps Unlock again himself.
      if (e instanceof api.ApiError && e.code === 'RATE_LIMITED') {
        const wait = Math.max(1, Math.ceil(e.retryAfterSeconds || 60));
        setPin('');
        setPinWaitUntil(Date.now() + wait * 1000);
        const waitText = wait >= 120 ? `${Math.ceil(wait / 60)} minutes` : `${wait} seconds`;
        setError(`Too many PIN tries. Wait ${waitText}, then try again. Nothing retries on its own.`);
      } else if (e instanceof api.ApiError && e.code === 'COACH_PIN_NOT_SET_UP') {
        setNeedsBootstrap(true);
        setError('Coach PIN is not set up yet. To set it up the first time, enter the setup code Derek saved in the server settings, pick a PIN of 4 to 8 digits, and tap Unlock Coach. If you are not Derek, stop here.');
      } else if (e instanceof api.ApiError && e.code === 'PIN_INVALID') {
        setPin('');
        setError('That PIN did not work. The PIN box is cleared. Type it again and tap Unlock Coach.');
      } else {
        setError(e instanceof Error ? e.message : 'That PIN did not work.');
      }
    }
  }

  // Server-only reviews. Local mode never reaches these: the gate
  // below returns first, so nobody can create a PIN on this device
  // and approve their own assessment or retest.
  async function doAssessmentReview(approved: boolean) {
    if (!selected || busy) return;
    if (!reviewConfirm || reviewConfirm.clientId !== selected.id || reviewConfirm.kind !== 'assessment' || reviewConfirm.approved !== approved) return;
    const id = selected.id;
    const phase = selected.data.assessment?.startingPhase;
    await withBusy('assessment-review', async () => {
      try {
        await api.coachReviewAssessment(id, approved);
        const patch = (d: ProfileDoc) => { const next = JSON.parse(JSON.stringify(d)) as ProfileDoc; applyAssessmentReview(next, approved); return next; };
        setClients((prev) => prev.map((cl) => (cl.id === id ? { ...cl, data: patch(cl.data) } : cl)));
        setSelected((prev) => (prev && prev.id === id ? { ...prev, data: patch(prev.data) } : prev));
        setReviewConfirm(null);
        setAssessmentMsg(approved ? `First assessment approved. Phase ${phase} confirms and Week 1 unlocks.` : 'First assessment marked not yet. The client can re-submit it.');
        toast(approved ? 'Assessment approved.' : 'Assessment marked not yet.');
      } catch {
        // Panel stays open: Yes is the retry, Keep reviewing backs out.
        setAssessmentMsg('That could not be saved. Nothing changed. Tap Yes to try again, or Keep reviewing.');
      }
    });
  }

  async function doRetestReview(week: number, approved: boolean, clean: boolean) {
    if (!selected || busy) return;
    if (!reviewConfirm || reviewConfirm.clientId !== selected.id || reviewConfirm.kind !== 'retest' || reviewConfirm.week !== week || reviewConfirm.approved !== approved) return;
    const id = selected.id;
    const nextPhase = retestNextPhase(selected.data, week);
    await withBusy(`retest-${week}`, async () => {
      try {
        await api.coachReviewRetest(id, week, approved);
        await reloadClients(id);
        setReviewConfirm(null);
        setRetestMsg(!approved
          ? `${weekLabel(week)} retest marked not yet. Client stays in their phase until the next retest.`
          : clean
            ? `${weekLabel(week)} retest approved. Client moves to Phase ${nextPhase}. +20 XP.`
            : `${weekLabel(week)} retest approved. Client did not say clean, so the phase stays put.`);
        toast(approved ? 'Retest approved.' : 'Retest marked not yet.');
      } catch {
        setRetestMsg('That could not be saved. Nothing changed. Tap Yes to try again, or Keep reviewing.');
      }
    });
  }

  if (api.getMode() === 'local') {
    return (
      <div className="card">
        <h2>Coach needs a connection</h2>
        <p>Coach only works connected to the server, where Derek signs in with his Coach PIN and reviews clients. This device is in local mode, so there is no Coach sign-in here and no PIN to create.</p>
        <p className="muted">That also means nobody can approve their own assessment or retest from this screen. Your training, logs, and progress on this device are not affected.</p>
        <p className="muted">Check your connection, sign in to your account, then open Coach again. If you are a client waiting on a review, Derek does it from his connected Coach screen.</p>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <div className="card">
        <h2>Coach sign-in (Derek only)</h2>
        <p className="muted">Derek only. Enter your Coach PIN. It stays masked as you type.</p>
        {firstSet && <div className="ok" role="status">PIN created. Keep it somewhere safe.</div>}
        {error && <div className="error" role="alert">{error}</div>}
        <label htmlFor="coach-pin">Coach PIN (4 to 8 digits)</label>
        <input id="coach-pin" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') void withBusy('unlock', unlock); }} maxLength={8} placeholder="4 to 8 digits" />
        {needsBootstrap && (
          <>
            <label htmlFor="coach-bootstrap">First-time setup code</label>
            <input id="coach-bootstrap" type="password" autoComplete="off" value={bootstrapCode} onChange={(e) => setBootstrapCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void withBusy('unlock', unlock); }} />
          </>
        )}
        <button className="primary" style={{ marginTop: 12, width: '100%' }} onClick={() => withBusy('unlock', unlock)} disabled={busy === 'unlock' || Date.now() < pinWaitUntil}>
          {busy === 'unlock' ? 'Unlocking…' : Date.now() < pinWaitUntil ? 'Wait, then try again' : 'Unlock Coach'}
        </button>
        <p className="small muted">A new PIN can only be set up with the server setup code. Nobody becomes Coach just by typing a PIN first.</p>
      </div>
    );
  }

  // Open a client (shared by the client list and the message
  // inbox): unsaved reply/nudge/call/thread/CES work asks first.
  function openClient(c: ClientRow) {
    const scrollToClient = () => window.setTimeout(() => document.getElementById('coach-selected-client')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.querySelector('.reduced-motion') ? 'auto' : 'smooth', block: 'start' }), 50);
    if (selected?.id === c.id) { scrollToClient(); return; }
    const cesDirty = !!selected && (JSON.stringify(cesMarks) !== JSON.stringify(selected.data.cesSheet?.marks || []) || JSON.stringify(cesSides) !== JSON.stringify(selected.data.cesSheet?.sides || {}) || cesNotes !== (selected.data.cesSheet?.notes || ''));
    const dirty = !!selected && (reply.trim() || nudge.trim() || callTime.trim() || threadMsg.trim() || cesDirty);
    if (dirty && confirmOpenId !== c.id) { setConfirmOpenId(c.id); return; }
    setConfirmOpenId('');
    setConfirmClose(false);
    setSelected(c); setCesMarks(c.data.cesSheet?.marks || []); setCesSides(c.data.cesSheet?.sides || {}); setDaviesR(c.data.cesSheet?.davies?.right != null ? String(c.data.cesSheet.davies.right) : ''); setDaviesL(c.data.cesSheet?.davies?.left != null ? String(c.data.cesSheet.davies.left) : ''); setCesNotes(c.data.cesSheet?.notes || ''); setCesSaved(''); setPhase5Msg(''); setCalorieMsg(''); setCorrectiveMsg(''); setSafetyMsg(''); setRetestMsg(''); setAssessmentMsg(''); setVideoMsg(''); setNudgeMsg(''); setUnflagMsg(''); setPrefMsg(''); setActionMsg(''); setReply(''); setReplyFor(''); setThreadMsg(''); setNudge(''); setCallTime(''); setCallFor(''); setResetToken(''); setResetMsg(''); setDeleteVideoKey(''); setConfirmUnflagId(''); setStrengthEx(''); setReviewConfirm(null); setConfirmReset(false); setConfirmCesClear(false); scrollToClient();
  }

  const localClients: ClientRow[] = api.getMode() === 'local'
    ? [{ id: 'local', email: doc.email, displayName: doc.displayName || 'This device', data: doc, updatedAt: doc.lastActive }]
    : clients;

  // Reminders engine: who needs Derek today, across all clients.
  const mediaBlocked = api.getMode() === 'server' && storageAvailable === false;
  const reminders = coachReminders(localClients);
  const alerts = reminders.map((r) => r.text);

  return (
    <div>
      <div className="card gold-frame">
        <h2>Coach dashboard</h2>
        {firstSet && <p className="ok" role="status">Coach PIN created. Keep it somewhere safe. You will type it each time you open Coach.</p>}
        <p><strong>Reminders: who needs you today</strong></p>
        <p>Needs you: {alerts.length} {alerts.length === 1 ? 'item' : 'items'}</p>
        {alerts.length === 0 && <p>Nothing needs you right now.</p>}
        {reminders.map((r, i) => <p key={i}>· {r.text}</p>)}
        {betaInfo && (betaInfo.configured && betaInfo.code ? (
          <p className="small muted">Beta code {betaInfo.code}: {betaInfo.uses} of {betaInfo.maxUses} uses, expires {betaInfo.expires}.</p>
        ) : (
          <p className="small"><strong>No beta code is set up yet.</strong> Set one below before inviting testers. Until then, nobody can unlock beta access with a code.</p>
        ))}
        {betaInfo && (
          betaInfo.redeemedBy && betaInfo.redeemedBy.length > 0 ? (
            <div>
              <p className="small" style={{ margin: '4px 0' }}><strong>Redeemed by:</strong></p>
              {betaInfo.redeemedBy.map((r, i) => (
                <p key={`${r.email}-${i}`} className="small muted" style={{ margin: '2px 0' }}>{r.email} · {new Date(r.redeemedAt).toLocaleDateString()}</p>
              ))}
            </div>
          ) : (
            <p className="small muted">No one has redeemed a beta code yet.</p>
          )
        )}
        {api.getMode() === 'server' && storageAvailable === false && (
          <p className="small"><strong>Photo and video storage is not turned on.</strong> New uploads cannot come in through the app, and anything already listed below cannot be played, viewed, or deleted here until storage is turned on. Assessment videos still come by email.</p>
        )}
        {api.getMode() === 'server' && (
          <div className="card">
            <h4 style={{ margin: '0 0 4px' }}>Change the beta code</h4>
            <p className="small muted">Clients enter this code to unlock beta access. Saving a new code stops the old code right away: anyone who has not redeemed yet must use the new one. Clients who already unlocked beta access keep it.</p>
            {betaLoadFailed && <p className="error" role="alert">The current beta code could not be loaded, so do not save a new one yet. You would be replacing a code you cannot see. <button type="button" onClick={() => api.coachSettings().then((s) => { setBetaInfo(s); setBetaLoadFailed(false); }).catch(() => setBetaLoadFailed(true))}>Load the current code again</button></p>}
            <div className="grid2">
              <div>
                <label htmlFor="beta-code">New code</label>
                <input id="beta-code" value={newBetaCode} onChange={(e) => { setNewBetaCode(e.target.value); setConfirmBeta(null); }} placeholder="Type a new code" autoComplete="off" autoCapitalize="characters" />
              </div>
              <div>
                <label htmlFor="beta-uses">Max uses</label>
                <input id="beta-uses" inputMode="numeric" value={newBetaUses} onChange={(e) => { setNewBetaUses(e.target.value); setConfirmBeta(null); }} />
              </div>
              <div>
                <label htmlFor="beta-exp">Expires</label>
                <input id="beta-exp" type="date" value={newBetaExpires} onChange={(e) => { setNewBetaExpires(e.target.value); setConfirmBeta(null); }} />
              </div>
            </div>
            <button
              className="primary"
              style={{ marginTop: 10 }}
              onClick={() => {
                if (betaLoadFailed) {
                  setBetaMsg('Load the current code first, above. Nothing was saved.');
                  return;
                }
                const codeToSave = newBetaCode.trim().toUpperCase();
                if (!codeToSave) {
                  setBetaMsg('Type the new code first. The old code keeps working until you save a new one.');
                  return;
                }
                if (betaInfo?.configured && codeToSave === betaInfo.code.toUpperCase()) {
                  setBetaMsg('That is the current code. Type a different code to change it.');
                  return;
                }
                const uses = Number(newBetaUses);
                if (!Number.isInteger(uses) || uses < 1 || uses > 1000) {
                  setBetaMsg('Max uses must be a whole number from 1 to 1000. Nothing was saved, and the old code keeps working.');
                  return;
                }
                if (!newBetaExpires || new Date(`${newBetaExpires}T23:59:59`).getTime() <= Date.now()) {
                  setBetaMsg('Pick an expiry date in the future. Nothing was saved, and the old code keeps working.');
                  return;
                }
                setBetaMsg('');
                setConfirmBeta({ code: codeToSave, uses, expires: newBetaExpires });
              }}
              disabled={busy === 'beta'}
            >
              Save beta code
            </button>
            {confirmBeta && (
              <div className="notice" role="group" aria-label="Confirm beta code change" style={{ marginTop: 10 }}>
                <p style={{ margin: '0 0 8px' }}>
                  <strong>Replace {betaInfo?.configured && betaInfo.code ? `the current code ${betaInfo.code}` : 'the beta code'} with {confirmBeta.code}?</strong>{' '}
                  It allows {confirmBeta.uses} {confirmBeta.uses === 1 ? 'use' : 'uses'} and expires {confirmBeta.expires}. The old code stops working right away. Anyone who has not redeemed yet must use {confirmBeta.code}. Clients who already unlocked beta access keep it. Check the spelling before you tap Yes.
                </p>
                <div className="row">
                  <button type="button" className="primary" disabled={busy === 'beta'} onClick={() => setConfirmBeta(null)}>Keep the current code</button>
                  <button type="button" disabled={busy === 'beta'} onClick={() => withBusy('beta', async () => {
                    try {
                      await api.coachSetBeta(confirmBeta.code, confirmBeta.uses, confirmBeta.expires);
                      const s = await api.coachSettings();
                      setBetaInfo(s);
                      setBetaLoadFailed(false);
                      setNewBetaCode('');
                      setConfirmBeta(null);
                      setBetaMsg(`Beta code updated to ${confirmBeta.code}. The old code no longer works.`);
                      toast('Beta code updated. The old code no longer works.');
                    } catch {
                      setBetaMsg('That could not be saved. The old code keeps working. Tap Yes to try again, or Keep the current code.');
                    }
                  })}>
                    {busy === 'beta' ? 'Saving…' : `Yes, use ${confirmBeta.code}`}
                  </button>
                </div>
              </div>
            )}
            {betaMsg && <p className={betaMsg.includes('updated') ? 'ok' : 'error'} role={betaMsg.includes('updated') ? 'status' : 'alert'}>{betaMsg}</p>}
          </div>
        )}
        {api.getMode() === 'local' && (
          <p className="small muted">Local mode: only this device's client is visible here. Connect the Neon database to see all clients.</p>
        )}
        {!confirmLock ? (
          <button disabled={!!busy} onClick={() => { if (reply.trim() || nudge.trim() || callTime.trim() || cesNotes.trim() || newBetaCode.trim()) { setConfirmLock(true); } else { api.coachLogout(); setUnlocked(false); setPin(''); setSelected(null); setReviewConfirm(null); setClients([]); setResetToken(''); setBootstrapCode(''); setConfirmBeta(null); setConfirmReset(false); } }}>{busy ? 'Wait for the save, then lock' : 'Lock Coach'}</button>
        ) : (
          <span>
            Lock Coach? Unsaved reply, nudge, call time, check sheet notes, or a typed beta code will be thrown away.{' '}
            <button className="primary" onClick={() => setConfirmLock(false)}>Keep working</button>{' '}
            <button onClick={() => { api.coachLogout(); setUnlocked(false); setPin(''); setSelected(null); setReviewConfirm(null); setClients([]); setResetToken(''); setReply(''); setNudge(''); setCallTime(''); setCesNotes(''); setBootstrapCode(''); setNewBetaCode(''); setConfirmBeta(null); setConfirmReset(false); setConfirmLock(false); }}>Yes, lock Coach</button>
          </span>
        )}
      </div>

      <div className="card">
        <h3>Message inbox</h3>
        <p className="small muted">{THREAD_GUARDRAIL_COACH}</p>
        {(() => {
          const rows = localClients
            .map((c) => ({ c, unread: coachUnreadCount(c.data), last: lastBubble(c.data) }))
            .filter((r) => r.last)
            .sort((a, z) => z.unread - a.unread || String(z.last?.date || '').localeCompare(String(a.last?.date || '')));
          const totalUnread = rows.reduce((sum, r) => sum + r.unread, 0);
          if (rows.length === 0) return <p className="muted">No messages from any client yet.</p>;
          return (
            <div>
              <p className="small"><strong>{totalUnread === 0 ? 'All caught up. No unread messages.' : `${totalUnread} unread ${totalUnread === 1 ? 'message' : 'messages'} waiting.`}</strong></p>
              {rows.map(({ c, unread, last }) => (
                <div key={c.id} style={{ borderTop: '1px solid #d7e3ee', padding: '10px 0' }}>
                  <p style={{ margin: '0 0 2px', overflowWrap: 'anywhere' }}>
                    <strong>{c.displayName || c.email}</strong>
                    {unread > 0 && (
                      <span className="small" style={{ background: '#a11', color: '#fff', borderRadius: 999, padding: '1px 8px', marginLeft: 8, fontWeight: 700 }}>
                        {unread} unread
                      </span>
                    )}
                  </p>
                  <p className="small muted" style={{ margin: '0 0 6px', overflowWrap: 'anywhere' }}>
                    {last?.from === 'coach' ? 'You: ' : ''}{String(last?.body || '').slice(0, 120)}{String(last?.body || '').length > 120 ? '…' : ''}
                    {last?.date ? ` · ${new Date(last.date).toLocaleDateString()} ${new Date(last.date).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : ''}
                  </p>
                  <button type="button" disabled={!!busy} style={{ minHeight: 48 }} onClick={() => openClient(c)}>
                    {busy ? 'Wait for the save to finish' : selected?.id === c.id ? 'Thread open below. Tap to jump to it' : confirmOpenId === c.id ? `Throw away unsaved work for ${selected?.displayName || selected?.email} and open ${c.displayName || c.email}? Tap again` : `Open thread with ${c.displayName || c.email}`}
                  </button>
                </div>
              ))}
            </div>
          );
        })()}
      </div>

      <div className="card">
        <h3>Clients ({localClients.length})</h3>
        {api.getMode() === 'server' && clientsState === 'loading' && <p className="muted">Loading clients...</p>}
        {api.getMode() === 'server' && clientsState === 'error' && (
          <div>
            <p className="error" role="alert">Clients could not be loaded. Check your connection, then try again. Nothing was changed.</p>
            <button className="primary" onClick={() => void loadClients()}>Try loading clients again</button>
          </div>
        )}
        {api.getMode() === 'server' && clientsState === 'ready' && localClients.length === 0 && <p className="muted">No clients yet. When someone signs up, they show here. Invite testers with the beta code above.</p>}
        {localClients.map((c) => (
          <div key={c.id} style={{ borderTop: '1px solid #d7e3ee', padding: '10px 0' }}>
            <p style={{ overflowWrap: 'anywhere' }}>
              <strong>{c.displayName || c.email}</strong> · {c.email} · Phase {phaseForDoc(c.data)} · {c.data.xp} XP · last active {new Date(c.updatedAt).toLocaleDateString()}
            </p>
            <p className="small muted">Check-ins: {checkinPreferenceText(c.data).replace('Your check-ins: ', '')}</p>
            {(() => {
              const n = coachRemindersForClient(c.data, c.displayName || c.email).length;
              return n > 0 ? <p className="small"><strong>Needs you: {n} {n === 1 ? 'item' : 'items'}</strong></p> : null;
            })()}
            <div className="row">
              <button
                type="button"
                disabled={!!busy}
                onClick={() => openClient(c)}
              >
                {busy ? 'Wait for the save to finish' : selected?.id === c.id ? 'Client open below. Tap to jump to them' : confirmOpenId === c.id ? `Throw away unsaved work for ${selected?.displayName || selected?.email} and open ${c.displayName || c.email}? Tap again` : 'Open client'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {selected && (
        <div className="card gold-frame" id="coach-selected-client">
          {/* Sticky name bar: this card is very long, and the name used
              to scroll away, so an approve, grant, or delete far down
              the page had no client name next to it. The name now
              stays on screen for the whole card. */}
          <div style={{ position: 'sticky', top: 'calc(env(safe-area-inset-top))', zIndex: 14, background: '#fffdf4', border: '2px solid #c9a227', borderRadius: 12, padding: '8px 12px', marginBottom: 10 }}>
            <h3 style={{ overflowWrap: 'anywhere', margin: 0 }}>{selected.displayName || selected.email}</h3>
            <p className="small muted" style={{ margin: '2px 0 0', overflowWrap: 'anywhere' }}>{selected.email}. Everything below is for this client only.</p>
          </div>
          <p className="small muted">Check the name in the gold bar before you approve, reply, or delete anything. It stays on screen while you scroll this client.</p>
          {!confirmClose ? (
            <button type="button" disabled={!!busy} onClick={() => {
              const cesDirty = JSON.stringify(cesMarks) !== JSON.stringify(selected.data.cesSheet?.marks || []) || JSON.stringify(cesSides) !== JSON.stringify(selected.data.cesSheet?.sides || {}) || cesNotes !== (selected.data.cesSheet?.notes || '');
              if (reply.trim() || nudge.trim() || callTime.trim() || cesDirty) setConfirmClose(true);
              else { setSelected(null); setReviewConfirm(null); setResetToken(''); setConfirmReset(false); setConfirmOpenId(''); setReply(''); setNudge(''); setCallTime(''); }
            }}>{busy ? 'Wait for the save to finish' : 'Close this client'}</button>
          ) : (
            <span>
              Close {selected.displayName || selected.email}? Unsaved reply, nudge, call time, or check sheet changes will be thrown away.{' '}
              <button type="button" className="primary" onClick={() => setConfirmClose(false)}>Keep working</button>{' '}
              <button type="button" onClick={() => { setSelected(null); setReviewConfirm(null); setResetToken(''); setConfirmReset(false); setConfirmClose(false); setConfirmOpenId(''); setReply(''); setNudge(''); setCallTime(''); setCesNotes(selected.data.cesSheet?.notes || ''); }}>Yes, close and throw it away</button>
            </span>
          )}
          <p>Phase {phaseForDoc(selected.data)} · Findings: {selected.data.assessment?.findings.join(', ') || 'none'} · Workouts: {selected.data.workouts.length} · Check-ins: {selected.data.checkins.length} · Cardio: {cardioCreditedSum(selected.data.cardio)} min · Protein today: {proteinToday(selected.data).length} of 4 meals</p>
          {(() => {
            const parts = [(selected.data.reminderEmail || '').trim(), (selected.data.reminderPhone || '').trim()].filter(Boolean);
            const emailOk = selected.data.reminderEmailOk === true;
            const textOk = selected.data.reminderTextOk === true;
            if (parts.length === 0 && !emailOk && !textOk) return <p className="small">Reminders: none given yet.</p>;
            return <p className="small">Reminders: {parts.length ? parts.join(' · ') : 'no contact given'} (email reminders: {emailOk ? 'on' : 'off'}, text reminders: {textOk ? 'on' : 'off'})</p>;
          })()}
          <p className="small"><strong>Check-in preference: {checkinPreferenceText(selected.data).replace('Your check-ins: ', '')}</strong></p>

          {/* Client overview: one page to read before a call. Goal,
              phase and week, this-week adherence against the training
              days the client picked, cardio against the weekly target,
              sleep, latest weight and body numbers, PRs, assessment
              and retest status, balance, and this client's Needs you
              flags. Read-only, worked out from what the client logged
              in the app, see clientOverview in coachStats.ts. */}
          <div className="card">
            <h4 style={{ margin: '0 0 4px' }}>Client overview</h4>
            <p className="small muted">One page to read before a call. Everything here comes from what the client logged in the app. Planned workouts are the training days they picked.</p>
            {(() => {
              const o = clientOverview(selected.data);
              const flags = coachRemindersForClient(selected.data, selected.displayName || selected.email);
              const lastCheckin = o.daysSinceCheckin === null
                ? 'never checked in'
                : o.daysSinceCheckin === 0 ? 'checked in today' : o.daysSinceCheckin === 1 ? 'checked in yesterday' : `last check-in ${o.daysSinceCheckin} days ago`;
              const assessmentLine = o.assessment === 'none'
                ? 'No assessment yet.'
                : o.assessment === 'pending'
                  ? 'First assessment waiting for your review.'
                  : o.assessment === 'approved'
                    ? 'First assessment approved.'
                    : 'First assessment marked not yet. The client can re-submit.';
              const retestWord = (s: string) => (s === 'pending' ? 'waiting for your review' : s === 'approved' ? 'approved' : 'marked not yet');
              return (
                <div>
                  <h5 style={{ margin: '10px 0 2px' }}>Needs you</h5>
                  {flags.length === 0 ? (
                    <p className="small">Nothing needs you for this client right now.</p>
                  ) : (
                    flags.map((f, i) => <p key={i} className="small" style={{ margin: '2px 0' }}>· {f.text}</p>)
                  )}
                  <h5 style={{ margin: '10px 0 2px' }}>Goal and plan</h5>
                  <p className="small" style={{ margin: '2px 0' }}>
                    Goal: {o.goalLabels.length ? o.goalLabels.join(', ') : 'No goal picked yet'}
                    {o.mainGoal ? ` · In their own words: ${o.mainGoal}` : ''}
                    {o.goalWeightLb ? ` · Goal weight: ${o.goalWeightLb} lb` : ''}
                  </p>
                  <p className="small" style={{ margin: '2px 0' }}>Phase {o.phase} · Week {o.week} · {o.planDays} training days a week · {o.styleName}</p>
                  <h5 style={{ margin: '10px 0 2px' }}>This week</h5>
                  <p className="small" style={{ margin: '2px 0' }}>Workouts: {o.workoutsDone} done of {o.planDays} planned, on {o.workoutDaysDone} {o.workoutDaysDone === 1 ? 'day' : 'days'}. Check-ins: {o.checkinsDone} of 7 days. Streak: {o.checkinStreak} {o.checkinStreak === 1 ? 'day' : 'days'}. {lastCheckin}.</p>
                  <p className="small" style={{ margin: '2px 0' }}>Cardio: {o.cardioMin} min of the 150 to 300 min weekly target. Sleep: {o.avgSleep === null ? 'no sleep logged this week' : `${o.avgSleep} hours a night over ${o.sleepNights} ${o.sleepNights === 1 ? 'night' : 'nights'}`}.</p>
                  <h5 style={{ margin: '10px 0 2px' }}>Latest numbers</h5>
                  <p className="small" style={{ margin: '2px 0' }}>
                    {o.latestWeight
                      ? `Weight: ${o.latestWeight.value} lb on ${new Date(o.latestWeight.date).toLocaleDateString()}${o.latestWeight.change === null ? '' : o.latestWeight.change === 0 ? ' (same as last weigh-in)' : ` (${o.latestWeight.change > 0 ? '+' : ''}${o.latestWeight.change} lb since the last weigh-in)`}`
                      : 'Weight: no weigh-in yet.'}
                  </p>
                  <p className="small" style={{ margin: '2px 0' }}>
                    {o.latestBody.length === 0
                      ? 'Body measurements: none logged yet.'
                      : `Body measurements: ${o.latestBody.map((b) => `${b.label} ${b.value} inches`).join(', ')}.`}
                  </p>
                  <h5 style={{ margin: '10px 0 2px' }}>Personal records</h5>
                  {o.prs.length === 0 ? (
                    <p className="small muted">No personal records yet.</p>
                  ) : (
                    <>
                      {o.prs.slice(0, 8).map((p, i) => (
                        <p key={`${p.exercise}-${p.date}-${i}`} className="small" style={{ margin: '2px 0' }}>{p.exercise}: {p.weight} lb x {p.reps} on {new Date(p.date).toLocaleDateString()}</p>
                      ))}
                      {o.prs.length > 8 && <p className="small muted">And {o.prs.length - 8} more.</p>}
                    </>
                  )}
                  <h5 style={{ margin: '10px 0 2px' }}>Assessment and retests</h5>
                  <p className="small" style={{ margin: '2px 0' }}>{assessmentLine}</p>
                  <p className="small" style={{ margin: '2px 0' }}>
                    Balance at assessment: {o.balanceBaseline ? `${o.balanceBaseline.left}s left, ${o.balanceBaseline.right}s right` : 'not recorded'}
                    {o.latestBalance ? ` · Latest balance test: ${o.latestBalance.left}s left, ${o.latestBalance.right}s right on ${new Date(o.latestBalance.date).toLocaleDateString()}` : ' · No balance test logged yet'}
                    {` · Best hold so far: ${o.bestBalance}s.`}
                  </p>
                  {o.retests.length === 0 ? (
                    <p className="small muted">No retests yet.</p>
                  ) : (
                    o.retests.map((r) => (
                      <p key={`${r.week}-${r.date}`} className="small" style={{ margin: '2px 0' }}>
                        {r.week === 52 ? 'Review' : `Week ${r.week}`} retest, {new Date(r.date).toLocaleDateString()}: {retestWord(r.status)}. Balance {r.balanceLeft}s left, {r.balanceRight}s right. Client {r.clean ? 'said clean' : 'did not say clean'}.
                      </p>
                    ))
                  )}
                </div>
              );
            })()}
          </div>

          {/* Nutrition plateau (Dec 20, 2026): same trigger the client
              sees, plus what they chose and their journal words. */}
          <div className="card">
            <h4 style={{ margin: '0 0 4px' }}>Nutrition plateau check</h4>
            {(() => {
              const plateau = nutritionPlateauFor(selected.data);
              const st = selected.data.nutritionPlateau || {};
              const journal = selected.data.nutritionJournal || [];
              if (!plateau && journal.length === 0) {
                return <p className="small">No plateau showing. Either results are moving, training is not consistent enough to judge, or there is not enough logged data yet.</p>;
              }
              return (
                <div>
                  {plateau ? (
                    <>
                      <p className="small" style={{ margin: '2px 0' }}><strong>{plateau.title}</strong> ({plateau.kind})</p>
                      {plateau.evidence.map((line) => <p key={line} className="small" style={{ margin: '2px 0' }}>{line}</p>)}
                      {plateau.foodFacts.map((line) => <p key={line} className="small" style={{ margin: '2px 0' }}>{line}</p>)}
                      <p className="small" style={{ margin: '2px 0' }}>Protein target shown: {plateau.proteinTarget}. Nutrition: {selected.data.nutritionEnabled ? 'on' : 'off'}.</p>
                      {plateau.healthLine && <p className="small" style={{ margin: '2px 0' }}>{plateau.healthLine}</p>}
                    </>
                  ) : <p className="small">No plateau trigger right now. Journal below is from an earlier check.</p>}
                  <p className="small" style={{ margin: '2px 0' }}>
                    Client choice: {plateau && plateauDismissed(selected.data, plateau) ? `dismissed ${st.dismissedAt ? new Date(st.dismissedAt).toLocaleDateString() : ''}` : st.snoozedUntil && new Date(st.snoozedUntil).getTime() > Date.now() ? `snoozed until ${new Date(st.snoozedUntil).toLocaleDateString()}` : plateauMessagedRecently(selected.data) ? `messaged you ${st.messageSentAt ? new Date(st.messageSentAt).toLocaleDateString() : ''}` : 'no choice yet, prompt is showing'}.
                    {' '}Journal: {Math.min(3, journalDaysLogged(selected.data).length)} of 3 days{st.journalCompletedAt && (!st.journalStartedAt || st.journalCompletedAt >= st.journalStartedAt) ? `, completed ${new Date(st.journalCompletedAt).toLocaleDateString()}` : ''}.
                  </p>
                  {journal.slice(-3).map((e) => (
                    <p key={e.id} className="small" style={{ margin: '4px 0', overflowWrap: 'anywhere' }}>
                      <strong>{new Date(e.date).toLocaleDateString()}:</strong> {e.text}
                    </p>
                  ))}
                </div>
              );
            })()}
          </div>

          <div className="card">
            <h4 style={{ margin: '0 0 4px' }}>Safety flags, pain, and HIIT clearance</h4>
            {(() => {
              const d = selected.data as unknown as Record<string, unknown>;
              const rules = contraRulesFor(selected.data.contraindications || []);
              const covered = new Set(rules.map((r) => r.flag));
              const alias: Record<string, string> = { 'Heart condition': 'Coronary or heart condition' };
              const otherFlags = (selected.data.healthFlags || []).filter((f) => !covered.has(alias[f] || f));
              const reports = painReportsFor(selected.data);
              const painClearedAt = typeof d.painClearedAt === 'string' ? d.painClearedAt : '';
              const openReports = reports.filter((r) => !painClearedAt || String(r.date) > painClearedAt);
              const painActive = painFlagActive(selected.data);
              const hiitCleared = d.hiitClearedByCoach === true;
              const hiitClearedAt = typeof d.hiitClearedReviewedAt === 'string' ? d.hiitClearedReviewedAt : '';
              const age = selected.data.body?.age;
              const patchDoc = (patch: (doc: ProfileDoc) => ProfileDoc) => {
                setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: patch(cl.data) } : cl)));
                setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: patch(prev.data) } : prev));
              };
              return (
                <div>
                  <p className="small" style={{ margin: '2px 0' }}>
                    Age: {age ? `${age}` : 'not given'} · Doctor cleared: {selected.data.doctorCleared ? 'yes' : 'no'} · Health flags: {(selected.data.healthFlags || []).length > 0 ? selected.data.healthFlags.join(', ') : 'none'}
                  </p>
                  {rules.length === 0 && otherFlags.length === 0 && (
                    <p className="small" style={{ margin: '2px 0' }}>No contraindications on file.</p>
                  )}
                  {rules.map((r) => (
                    <p key={r.flag} className="small" style={{ margin: '4px 0' }}>
                      <strong>{r.flag}</strong>{r.appliesTo ? ` (${r.appliesTo})` : ''}: {r.action} The app swaps flagged moves for this.
                    </p>
                  ))}
                  {otherFlags.length > 0 && (
                    <p className="small" style={{ margin: '4px 0' }}>Other health flags to review: {otherFlags.join(', ')}.</p>
                  )}
                  <h5 style={{ margin: '10px 0 2px' }}>Pain reports</h5>
                  <p className="small" style={{ margin: '2px 0' }}>{painFlagLine(selected.data)}{painClearedAt ? ` Last cleared ${new Date(painClearedAt).toLocaleDateString()}.` : ''}</p>
                  {reports.length === 0 && <p className="small muted" style={{ margin: '2px 0' }}>No pain reports from this client.</p>}
                  {reports.slice(0, 10).map((r) => (
                    <p key={r.id} className="small" style={{ margin: '2px 0' }}>
                      {r.date ? new Date(r.date).toLocaleDateString() : 'No date'} · {r.move}{r.context ? ` (${r.context})` : ''}{r.note ? `: ${r.note}` : ''}{painClearedAt && String(r.date) <= painClearedAt ? ' (cleared)' : ' (open)'}
                    </p>
                  ))}
                  <p className="small muted" style={{ margin: '2px 0' }}>Clearing the pain flag stamps today as cleared. The reports stay on file. It does not clear a move back into the plan, use the move flag controls for that. Sharp, new, or worsening pain goes to a doctor or physical therapist.</p>
                  <div className="row">
                    <button
                      disabled={busy === 'pain-clear' || (openReports.length === 0 && !painActive)}
                      onClick={() => { if (confirmSafety !== `${selected.id}:pain-clear`) { setConfirmSafety(`${selected.id}:pain-clear`); return; } setConfirmSafety(''); void withBusy('pain-clear', async () => {
                        try {
                          const now = new Date().toISOString();
                          if (api.getMode() === 'server') await coachPost('/api/coach/pain-clear', { userId: selected.id });
                          if (api.getMode() === 'local') update((doc) => { (doc as unknown as Record<string, unknown>).painClearedAt = now; });
                          patchDoc((doc) => ({ ...doc, painClearedAt: now } as ProfileDoc));
                          setSafetyMsg(`Pain flag cleared for ${selected.displayName || selected.email}. The reports stay on file.`);
                          toast('Pain flag cleared.');
                        } catch { setSafetyMsg('That could not be saved. Try again.'); }
                      }); }}
                    >
                      {busy === 'pain-clear' ? 'Saving…' : openReports.length === 0 && !painActive ? 'No pain flag to clear' : confirmSafety === `${selected.id}:pain-clear` ? `Tap again to clear the pain flag for ${selected.displayName || selected.email}` : 'Clear pain flag'}
                    </button>
                    {confirmSafety === `${selected.id}:pain-clear` && <button type="button" className="primary" onClick={() => setConfirmSafety('')}>Cancel, keep the flag</button>}
                  </div>
                  <h5 style={{ margin: '10px 0 2px' }}>HIIT clearance</h5>
                  <p className="small" style={{ margin: '2px 0' }}>{hiitGateLine(selected.data)}</p>
                  <p className="small" style={{ margin: '2px 0' }}><strong>{hiitCleared ? 'You cleared this client for HIIT.' : 'Not cleared by you for HIIT.'}</strong>{hiitClearedAt ? ` Last changed ${new Date(hiitClearedAt).toLocaleDateString()}.` : ''} A retake clears this, so you grant it again after reviewing the new assessment.</p>
                  <div className="row">
                    <button
                      className="primary"
                      disabled={busy === 'hiit-clear' || hiitCleared}
                      onClick={() => { if (confirmSafety !== `${selected.id}:hiit-on`) { setConfirmSafety(`${selected.id}:hiit-on`); return; } setConfirmSafety(''); void withBusy('hiit-clear', async () => {
                        try {
                          const now = new Date().toISOString();
                          if (api.getMode() === 'server') await coachPost('/api/coach/hiit-clear', { userId: selected.id, cleared: true });
                          if (api.getMode() === 'local') update((doc) => { const dd = doc as unknown as Record<string, unknown>; dd.hiitClearedByCoach = true; dd.hiitClearedReviewedAt = now; });
                          patchDoc((doc) => ({ ...doc, hiitClearedByCoach: true, hiitClearedReviewedAt: now } as ProfileDoc));
                          setSafetyMsg(`HIIT cleared for ${selected.displayName || selected.email}.`);
                          toast('HIIT cleared.');
                        } catch { setSafetyMsg('That could not be saved. Try again.'); }
                      }); }}
                    >
                      {busy === 'hiit-clear' ? 'Saving…' : hiitCleared ? 'Cleared for HIIT (current)' : confirmSafety === `${selected.id}:hiit-on` ? `Tap again to clear ${selected.displayName || selected.email} for HIIT` : 'Clear for HIIT'}
                    </button>
                    <button
                      disabled={busy === 'hiit-clear' || !hiitCleared}
                      onClick={() => { if (confirmSafety !== `${selected.id}:hiit-off`) { setConfirmSafety(`${selected.id}:hiit-off`); return; } setConfirmSafety(''); void withBusy('hiit-clear', async () => {
                        try {
                          const now = new Date().toISOString();
                          if (api.getMode() === 'server') await coachPost('/api/coach/hiit-clear', { userId: selected.id, cleared: false });
                          if (api.getMode() === 'local') update((doc) => { const dd = doc as unknown as Record<string, unknown>; dd.hiitClearedByCoach = false; dd.hiitClearedReviewedAt = now; });
                          patchDoc((doc) => ({ ...doc, hiitClearedByCoach: false, hiitClearedReviewedAt: now } as ProfileDoc));
                          setSafetyMsg(`HIIT clearance removed for ${selected.displayName || selected.email}. HIIT locks again unless the gate opens it another way.`);
                          toast('HIIT clearance removed.');
                        } catch { setSafetyMsg('That could not be saved. Try again.'); }
                      }); }}
                    >
                      {busy === 'hiit-clear' ? 'Saving…' : confirmSafety === `${selected.id}:hiit-off` ? `Tap again to remove HIIT clearance for ${selected.displayName || selected.email}` : 'Remove HIIT clearance'}
                    </button>
                    {(confirmSafety === `${selected.id}:hiit-on` || confirmSafety === `${selected.id}:hiit-off`) && <button type="button" className="primary" onClick={() => setConfirmSafety('')}>Cancel</button>}
                  </div>
                  {safetyMsg && <p className={safetyMsg.includes('could not') ? 'error' : 'ok'} role={safetyMsg.includes('could not') ? 'alert' : 'status'}>{safetyMsg}</p>}
                </div>
              );
            })()}
          </div>

          <div className="card">
            <h4 style={{ margin: '0 0 4px' }}>Change this client's check-ins</h4>
            <p className="small muted">Daily check-in is in the app, where the client completes their tasks. Live video calls are 30 minutes each, at most once a week. Pick 1, 2, 3, or 4 a month.</p>
            <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Check-in type</p>
            <div className="row">
              {([['text', 'Text check-in in the app'], ['live-call', 'Live video call']] as const).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  disabled={busy === 'pref' || selected.data.checkinMode === v}
                  aria-pressed={selected.data.checkinMode === v}
                  onClick={() => withBusy('pref', async () => {
                    const freq = normalizeCheckinFrequency(v, selected.data.checkinFrequency);
                    try {
                      if (api.getMode() === 'server') await api.coachSetCheckinPreference(selected.id, v, freq);
                      if (api.getMode() === 'local') update((d) => { d.checkinMode = v; d.checkinFrequency = freq; });
                      const patch = (d: ProfileDoc) => ({ ...d, checkinMode: v, checkinFrequency: freq });
                      setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: patch(cl.data) } : cl)));
                      setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: patch(prev.data) } : prev));
                      setPrefMsg('Check-in preference saved.');
                      toast('Check-in preference saved.');
                    } catch { setPrefMsg('That could not be saved. Try again.'); }
                  })}
                  style={selected.data.checkinMode === v ? { background: '#124571', color: '#fff' } : {}}
                >
                  {label}{selected.data.checkinMode === v ? ' (current)' : ''}
                </button>
              ))}
            </div>
            {selected.data.checkinMode === 'live-call' && (
              <>
                <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>How many video calls a month?</p>
                <p className="small muted">Video check-ins are 30 minutes each, at most once a week. Pick 1, 2, 3, or 4 a month.</p>
                <div className="row">
                  {checkinFrequenciesForMode(selected.data.checkinMode).map(({ value: v, label }) => (
                    <button
                      key={v}
                      type="button"
                      disabled={busy === 'pref' || selected.data.checkinFrequency === v}
                      aria-pressed={selected.data.checkinFrequency === v}
                      onClick={() => withBusy('pref', async () => {
                        try {
                          if (api.getMode() === 'server') await api.coachSetCheckinPreference(selected.id, selected.data.checkinMode || 'text', v);
                          if (api.getMode() === 'local') update((d) => { d.checkinFrequency = v; });
                          const patch = (d: ProfileDoc) => ({ ...d, checkinFrequency: v });
                          setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: patch(cl.data) } : cl)));
                          setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: patch(prev.data) } : prev));
                          setPrefMsg('Check-in preference saved.');
                          toast('Check-in preference saved.');
                        } catch { setPrefMsg('That could not be saved. Try again.'); }
                      })}
                      style={selected.data.checkinFrequency === v ? { background: '#124571', color: '#fff' } : {}}
                    >
                      {label}{selected.data.checkinFrequency === v ? ' (current)' : ''}
                    </button>
                  ))}
                </div>
              </>
            )}
            {selected.data.checkinMode === 'text' && (
              <p className="small muted">Daily only. The daily check-in is in the app every day. There is no other text frequency to pick.</p>
            )}
            {prefMsg && <p className={prefMsg.includes('could not') ? 'error' : 'ok'} role={prefMsg.includes('could not') ? 'alert' : 'status'}>{prefMsg}</p>}
          </div>

          <div className="card">
            <h4 style={{ margin: '0 0 4px' }}>Stats and trends</h4>
            {(() => {
              const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
              const w = selected.data.workouts.filter((x) => new Date(String(x.date)).getTime() >= weekAgo).length;
              const cardio = selected.data.cardio.filter((x) => new Date(String(x.date)).getTime() >= weekAgo).reduce((t, x) => t + Number(x.minutes || 0), 0);
              const ci = selected.data.checkins.filter((x) => new Date(String(x.date)).getTime() >= weekAgo).length;
              const rows: [string, number, number][] = [
                ['Workouts', w, 3],
                ['Cardio minutes (low end of the 150 to 300 target)', cardio, 150],
                // Daily check-in means 7 in a week, not 3.
                ['Check-ins', ci, 7],
              ];
              return (
                <div>
                  <p className="small">XP: {selected.data.xp} · PRs: {selected.data.prs.length} · Badges: {selected.data.badges.length}</p>
                  {rows.map(([label, val, target]) => (
                    <div key={label} style={{ margin: '6px 0' }}>
                      <p className="small" style={{ margin: '2px 0' }}>{label}: {val} of {target}</p>
                      <div className="progress-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(val, target)} aria-valuetext={`${val} of ${target}`}><div style={{ width: `${Math.min(100, (val / target) * 100)}%` }} /></div>
                    </div>
                  ))}
                </div>
              );
            })()}
            {(() => {
              const DAY = 24 * 60 * 60 * 1000;
              const nowMs = Date.now();
              const weekCounts: number[] = [];
              const cardioWeeks: number[] = [];
              for (let w = 3; w >= 0; w -= 1) {
                const from = nowMs - (w + 1) * 7 * DAY;
                const to = nowMs - w * 7 * DAY;
                weekCounts.push(selected.data.workouts.filter((x) => { const t = new Date(String(x.date)).getTime(); return t >= from && t < to; }).length);
                cardioWeeks.push(cardioCreditedSum(selected.data.cardio, from) - cardioCreditedSum(selected.data.cardio, to));
              }
              const ciWeek = selected.data.checkins.filter((x) => new Date(String(x.date)).getTime() >= nowMs - 7 * DAY).length;
              const rec = recoveryScoreForDoc(selected.data);
              const maxW = Math.max(1, ...weekCounts);
              const maxC = Math.max(150, ...cardioWeeks);
              const bar = (vals: number[], max: number, target?: number) => (
                <svg viewBox="0 0 340 120" width="100%" role="img" aria-label={`Bar chart, last 4 weeks: ${vals.join(', ')}`}>
                  {vals.map((v, i) => {
                    const h = Math.max(4, (v / max) * 90);
                    const x = 20 + i * 80;
                    return (
                      <g key={i}>
                        <rect x={x} y={100 - h} width={48} height={h} rx={4} fill="#124571" />
                        <text x={x + 24} y={94 - h} fontSize="12" fill="#124571" textAnchor="middle">{v}</text>
                        <text x={x + 24} y={114} fontSize="11" fill="#124571" textAnchor="middle">{i === 3 ? 'This week' : `${3 - i} wk ago`}</text>
                      </g>
                    );
                  })}
                  {target !== undefined && (
                    <line x1={10} y1={100 - (target / max) * 90} x2={330} y2={100 - (target / max) * 90} stroke="#c9a227" strokeWidth={2} strokeDasharray="5 4" />
                  )}
                </svg>
              );
              const exList = [...new Set((selected.data.prs || []).map((x) => x.exercise))].sort();
              const pickedEx = strengthEx || exList[0] || '';
              const strPoints = pickedEx ? metricSeries(selected.data, 'strength', pickedEx) : [];
              return (
                <div>
                  <p className="small">Check-ins this week: {ciWeek} of 7 · Recovery score: {rec !== null ? `${rec}/100` : 'no check-in yet'} · Retests due: {(() => { const due = retestWeeksDue(selected.data); return due.length ? due.map((w) => (w === 52 ? 'review' : `Week ${w}`)).join(', ') : 'none'; })()}</p>
                  {(() => {
                    const vol = volumeTierForDoc(selected.data);
                    const lastCi = (selected.data.checkins || [])[(selected.data.checkins || []).length - 1] as { date?: string; energy?: number; sleepHours?: number; soreness?: number; note?: string } | undefined;
                    if (!lastCi) return <p className="small">Last check-in: none yet. Volume: as planned.</p>;
                    return (
                      <p className="small">Last check-in: {new Date(String(lastCi.date)).toLocaleDateString()} · Energy {lastCi.energy ?? '?'} of 10 · Sleep {lastCi.sleepHours ?? '?'} hours · Soreness {lastCi.soreness ?? '?'} of 10{lastCi.note ? ` · Note: ${lastCi.note}` : ''}. Volume today: {vol.tier === 'none' ? 'as planned' : vol.line}</p>
                    );
                  })()}
                  <h5 style={{ margin: '10px 0 2px' }}>Workouts, last 4 weeks</h5>
                  {bar(weekCounts, maxW)}
                  <h5 style={{ margin: '10px 0 2px' }}>Cardio minutes, last 4 weeks (gold line: 150, the low end of the 150 to 300 target)</h5>
                  {bar(cardioWeeks, maxC, 150)}
                  <h5 style={{ margin: '10px 0 2px' }}>Strength trend per lift</h5>
                  {exList.length === 0 ? (
                    <p className="small muted">No personal records yet. A PR means beating the all-time best on a move. The first log of a move is the baseline, not a PR.</p>
                  ) : (
                    <>
                      <label htmlFor="coach-strength-ex">Which lift?</label>
                      <select id="coach-strength-ex" value={pickedEx} onChange={(e) => setStrengthEx(e.target.value)}>
                        {exList.map((e) => <option key={e} value={e}>{e}</option>)}
                      </select>
                      <div style={{ marginTop: 8 }}>
                        <TrendChart points={strPoints} unit="lb" />
                      </div>
                    </>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Check-ins and volume, read-only: the numbers Derek goes
              over with a client on a call. Check-in history, sets per
              muscle vs the phase target, and every workout shortened
              for low recovery, with the date and the reason. Worked out
              from the check-ins and workouts already on the profile,
              see coachStats.ts. */}
          <div className="card">
            <h4 style={{ margin: '0 0 4px' }}>Check-ins and volume</h4>
            <p className="small muted">Read this with the client on a call. Recovery is worked out from sleep, soreness, and energy. Sets are counted from the workouts they finished, after any recovery shortening that day. A workout with no check-in near it counts as planned, not shortened.</p>
            {(() => {
              const phase = phaseForDoc(selected.data);
              const history = checkinHistory(selected.data, 30);
              const weeks = volumeByWeek(selected.data, phase);
              const adjustments = volumeAdjustments(selected.data, 30);
              const last7rows = history.slice(0, 7);
              return (
                <div>
                  {history.length === 0 ? (
                    <p className="small muted">No check-ins logged yet. Check-ins show here once the client logs one.</p>
                  ) : (
                    <>
                      <h5 style={{ margin: '10px 0 2px' }}>Check-ins, newest first</h5>
                      <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', minWidth: 340, fontSize: '0.8125rem' }}>
                        <thead>
                          <tr><th style={{ textAlign: 'left' }}>Date</th><th style={{ textAlign: 'left' }}>Recovery</th><th style={{ textAlign: 'left' }}>Sleep</th><th style={{ textAlign: 'left' }}>Energy</th><th style={{ textAlign: 'left' }}>Soreness</th></tr>
                        </thead>
                        <tbody>
                          {last7rows.map((r) => (
                            <tr key={r.date}>
                              <td>{shortDate(r.date)}</td>
                              <td>{r.recovery !== null ? `${r.recovery}/100` : 'not set'}</td>
                              <td>{r.sleepHours !== null ? `${r.sleepHours} h` : 'not set'}</td>
                              <td>{r.energy !== null ? `${r.energy}/10` : 'not set'}</td>
                              <td>{r.soreness !== null ? `${r.soreness}/10` : 'not set'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      </div>
                      {history.length > 7 && <p className="small muted">Showing the last 7 check-ins. {history.length} in the last 30 days.</p>}
                    </>
                  )}
                  <h5 style={{ margin: '10px 0 2px' }}>Volume, last 4 weeks</h5>
                  {weeks.every((w) => w.workouts === 0) ? (
                    <p className="small muted">No workouts logged yet.</p>
                  ) : (
                    weeks.map((w) => (
                      <p key={w.label} className="small" style={{ margin: '4px 0' }}>
                        {w.label}: {w.workouts} workout{w.workouts === 1 ? '' : 's'}, {w.totalSets} sets. {VOLUME_MUSCLES.map((m) => `${m.label} ${w.setsPerMuscle[m.id]} of ${w.target[0]} to ${w.target[1]}`).join(', ')}.
                      </p>
                    ))
                  )}
                  <p className="small muted">Phase {phase} target is {weeks[0]?.target[0] ?? 6} to {weeks[0]?.target[1] ?? 10} sets per muscle a week. Legs often run high, squats and hinges all count toward legs.</p>
                  <h5 style={{ margin: '10px 0 2px' }}>Recent workouts</h5>
                  {(() => {
                    const recent = [...(selected.data.workouts || [])]
                      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
                      .slice(0, 5);
                    if (recent.length === 0) return <p className="small muted">No workouts logged yet.</p>;
                    return (
                      <div>
                        {recent.map((w) => {
                          const rows = workoutExerciseRows(w);
                          const isCustom = String(w.workoutId || '') === 'custom-workout' || (w as { custom?: unknown }).custom === true;
                          return (
                            <div key={String(w.id)} style={{ borderTop: '1px solid #d7e3ee', padding: '6px 0' }}>
                              <p className="small" style={{ margin: '2px 0' }}>
                                <strong>{shortDate(String(w.date))}, {String(w.title || w.workoutId)}</strong>
                                {' · '}{Number(w.minutes || w.duration_minutes || 0)} min
                                {isCustom ? ' · Custom workout' : ''}
                              </p>
                              {rows.length === 0 ? (
                                <p className="small muted" style={{ margin: '2px 0 2px 8px' }}>No moves logged.</p>
                              ) : rows.map((r) => {
                                const parts = [
                                  r.weight ? `${r.weight} lb` : '',
                                  r.sets ? `${r.sets} set${Number(r.sets) === 1 ? '' : 's'}` : '',
                                  r.reps ? `${r.reps} rep${Number(r.reps) === 1 ? '' : 's'}` : '',
                                ].filter(Boolean).join(' x ');
                                return (
                                  <p key={r.name} className="small" style={{ margin: '2px 0 2px 8px' }}>
                                    {r.name}: {parts}{r.restSec ? ` · Rest ${r.restSec}s` : ''}
                                  </p>
                                );
                              })}
                            </div>
                          );
                        })}
                        <p className="small muted">Rest shown is the rest from the plan for a planned workout, and the rest the client logged for a custom workout.</p>
                      </div>
                    );
                  })()}
                  <h5 style={{ margin: '10px 0 2px' }}>Workouts shortened for low recovery</h5>
                  {adjustments.length === 0 ? (
                    <p className="small muted">No workouts shortened in the last 30 days, and no check-in flagged pain.</p>
                  ) : (
                    adjustments.map((a) => (
                      <p key={`${a.date}-${a.title}`} className="small" style={{ margin: '4px 0' }}>
                        {shortDate(a.date)}, {a.title}: {a.line}
                      </p>
                    ))
                  )}
                </div>
              );
            })()}
          </div>

          {/* Metrics tracker, read-only: the same numbers the client sees
              in Progress, with the same trend lines. Weight, waist, chest,
              hips, arms, thighs, strength per lift, sleep, steps, cardio. */}
          <div className="card">
            <h4 style={{ margin: '0 0 4px' }}>Metrics</h4>
            {(() => {
              const w = latestMetric(selected.data, 'weight');
              const waist = latestMetric(selected.data, 'waist');
              return (
                <p className="small">
                  Latest: {w ? `weight ${w.label}` : 'no weigh-in yet'}
                  {waist ? ` · waist ${waist.label}` : ''} · {selected.data.measurements.length} measurement entries · {selected.data.prs.length} PRs.
                </p>
              );
            })()}
            <Metrics doc={selected.data} />
          </div>

          <div className="card">
            <h4 style={{ margin: '0 0 4px' }}>First assessment to review</h4>
            <p className="small muted">A client cannot always see their own imbalance, so the first assessment stays provisional until you review it. Approve it and their starting phase confirms and Week 1 unlocks. Not yet leaves the phase provisional and the client can re-submit. No XP here. Video: the client emails it to activelifepersonal@gmail.com, subject like Your Name, Week 1 Assessment. Check there if you need to see the movement.</p>
            {!selected.data.assessmentDone && (
              <p className="small"><strong>No assessment yet.</strong></p>
            )}
            {selected.data.assessmentDone && !assessmentPending(selected.data) && (
              <p className="small"><strong>{assessmentStatus(selected.data) === 'approved' ? 'Assessment approved.' : 'Assessment marked not yet. The client can re-submit.'}</strong></p>
            )}
            {(() => {
              const answers = (selected.data.assessment as { answers?: Record<string, unknown> } | null)?.answers;
              const labels: [string, string][] = [
                ['mainGoal12Weeks', 'Main goal for the next 12 weeks'],
                ['healthAndTrainingHistory', 'Health and training history'],
                ['trainingBackground', 'Training background'],
                ['achesPainsInjuries', 'Aches, pains, and injuries'],
                ['healthNote', 'Health note'],
                ['otherEquipment', 'Other equipment'],
                ['trainingSpace', 'Training space'],
                ['weeklyTimeAndDays', 'Weekly time and days'],
              ];
              const filled = answers
                ? labels.filter(([key]) => typeof answers[key] === 'string' && (answers[key] as string).trim())
                : [];
              const parq = answers && typeof answers.parq === 'object' && answers.parq !== null
                ? (answers.parq as Record<string, string>)
                : {};
              const parqYes = Object.keys(parq).filter((q) => parq[q] === 'yes');
              const parqAnswered = Object.keys(parq).length;
              if (!selected.data.assessmentDone) return null;
              return (
                <div style={{ borderTop: '1px solid #d7e3ee', padding: '8px 0' }}>
                  <p className="small" style={{ margin: '2px 0' }}><strong>What the client wrote</strong></p>
                  {filled.length === 0 && parqAnswered === 0 && (
                    <p className="small muted" style={{ margin: '2px 0' }}>No written answers saved with this assessment. Older assessments did not collect them.</p>
                  )}
                  {filled.map(([key, label]) => (
                    <p key={key} className="small" style={{ margin: '4px 0' }}><strong>{label}:</strong> {String(answers?.[key])}</p>
                  ))}
                  {parqAnswered > 0 && (
                    parqYes.length > 0 ? (
                      <div>
                        <p className="small" style={{ margin: '4px 0' }}><strong>Health screen, answered yes:</strong></p>
                        {parqYes.map((q) => <p key={q} className="small" style={{ margin: '2px 0 2px 12px' }}>· {q}</p>)}
                      </div>
                    ) : (
                      <p className="small" style={{ margin: '4px 0' }}><strong>Health screen:</strong> answered no to every question.</p>
                    )
                  )}
                </div>
              );
            })()}
            {assessmentPending(selected.data) && selected.data.assessment && (
              <div style={{ borderTop: '1px solid #d7e3ee', padding: '8px 0' }}>
                <p className="small" style={{ margin: '2px 0' }}><strong>First assessment</strong> · Starting phase: Phase {selected.data.assessment.startingPhase}</p>
                <p className="small" style={{ margin: '2px 0' }}>Movement patterns: {selected.data.assessment.findings.length > 0 ? selected.data.assessment.findings.map((f) => CES_TEMPLATES.find((t) => t.id === f)?.plainName || f).join(', ') : 'none flagged, clean screen'}.</p>
                <p className="small" style={{ margin: '2px 0' }}>Balance: {selected.data.assessment.balanceLeftSec}s left, {selected.data.assessment.balanceRightSec}s right.</p>
                <p className="small" style={{ margin: '2px 0' }}>Form: squat {selected.data.assessment.squatForm}, hinge {selected.data.assessment.hingeForm}, bench {selected.data.assessment.benchForm}. Experience: {selected.data.assessment.experience}.</p>
                <p className="small" style={{ margin: '2px 0' }}>Health flags: {selected.data.healthFlags.length > 0 ? selected.data.healthFlags.join(', ') : 'none'}. Doctor cleared: {selected.data.doctorCleared ? 'yes' : 'no'}.</p>
                <div className="row">
                  <button
                    className="primary"
                    disabled={!!busy}
                    aria-expanded={reviewConfirm?.kind === 'assessment' && reviewConfirm.clientId === selected.id && reviewConfirm.approved}
                    onClick={() => { setAssessmentMsg(''); setReviewConfirm({ clientId: selected.id, kind: 'assessment', week: 0, approved: true }); }}
                  >
                    Approve
                  </button>
                  <button
                    disabled={!!busy}
                    aria-expanded={reviewConfirm?.kind === 'assessment' && reviewConfirm.clientId === selected.id && !reviewConfirm.approved}
                    onClick={() => { setAssessmentMsg(''); setReviewConfirm({ clientId: selected.id, kind: 'assessment', week: 0, approved: false }); }}
                  >
                    Not yet
                  </button>
                </div>
                {reviewConfirm?.kind === 'assessment' && reviewConfirm.clientId === selected.id && (
                  <div className="notice" role="group" aria-label="Confirm first assessment review">
                    <p style={{ margin: '0 0 8px' }}>
                      <strong>{reviewConfirm.approved ? 'Approve' : 'Mark not yet'} {selected.displayName || selected.email}&apos;s first assessment?</strong>{' '}
                      {reviewConfirm.approved
                        ? `Their starting phase (Phase ${selected.data.assessment.startingPhase}) confirms, their workouts unlock, and their training clock starts today.`
                        : 'Their phase stays provisional, their workouts stay locked, and they can re-submit the assessment.'}
                    </p>
                    <div className="row">
                      <button type="button" className="primary" disabled={!!busy} onClick={() => setReviewConfirm(null)}>Keep reviewing</button>
                      <button type="button" disabled={!!busy} onClick={() => void doAssessmentReview(reviewConfirm.approved)}>
                        {busy === 'assessment-review' ? 'Saving…' : reviewConfirm.approved ? 'Yes, approve' : 'Yes, mark not yet'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            {assessmentMsg && <p className={assessmentMsg.includes('could not') ? 'error' : 'ok'} role={assessmentMsg.includes('could not') ? 'alert' : 'status'}>{assessmentMsg}</p>}
          </div>

          <div className="card">
            <h4 style={{ margin: '0 0 4px' }}>Retests to review</h4>
            <p className="small muted">A client cannot always see their own imbalance, so no retest moves a phase until you review it. Approve a clean one and the phase, corrective steps and +20 XP apply. Not yet leaves the phase put. If you need to see the movement, ask for a form-check clip in Messages, or watch an assessment video below. Video: the client emails it to activelifepersonal@gmail.com. Check there if you need to see the movement.</p>
            {pendingRetests(selected.data).length === 0 && (
              <p className="small"><strong>No retests waiting for review.</strong></p>
            )}
            {pendingRetests(selected.data).map((r) => {
              const w = Number((r as { week?: number }).week || 0);
              const balL = Number((r as { balanceLeftSec?: number }).balanceLeftSec || 0);
              const balR = Number((r as { balanceRightSec?: number }).balanceRightSec || 0);
              const base = selected.data.assessment;
              return (
                <div key={`${w}-${String(r.date)}`} style={{ borderTop: '1px solid #d7e3ee', padding: '8px 0' }}>
                  <p className="small" style={{ margin: '2px 0' }}><strong>{weekLabel(w)} retest</strong> · {new Date(String(r.date)).toLocaleDateString()}</p>
                  <p className="small" style={{ margin: '2px 0' }}>Balance: {balL > 0 ? `${balL}s left` : 'left not measured'}, {balR > 0 ? `${balR}s right` : 'right not measured'}{base && ((Number(base.balanceLeftSec || 0) > 0) || (Number(base.balanceRightSec || 0) > 0)) ? ` (was ${base.balanceLeftSec}s left, ${base.balanceRightSec}s right)` : ''}. Blank means not measured, not zero.</p>
                  <p className="small" style={{ margin: '2px 0' }}>Client said: {(r as { clean?: boolean }).clean ? 'I think my movement looks clean.' : 'I did not say my movement looks clean.'}</p>
                  {(() => {
                    const rf = (r as { findings?: unknown }).findings;
                    if (!Array.isArray(rf)) return <p className="small muted" style={{ margin: '2px 0' }}>No re-screen findings saved with this retest. Approving it does not clear corrective work by pattern.</p>;
                    const labels = rf.map((f) => CES_TEMPLATES.find((t) => t.id === f)?.plainName || String(f));
                    return <p className="small" style={{ margin: '2px 0' }}>Re-screen still flags: {labels.length > 0 ? labels.join(', ') : 'none, clean re-screen'}. Approving updates the findings on file, so correctives for patterns no longer flagged clear, and still-flagged patterns move one step forward.</p>;
                  })()}
                  {typeof (r as { coachOverrideNote?: unknown }).coachOverrideNote === 'string' && (r as { coachOverrideNote?: string }).coachOverrideNote ? (
                    <p className="small" style={{ margin: '2px 0' }}><strong>Early retest note from the client:</strong> {(r as { coachOverrideNote?: string }).coachOverrideNote}</p>
                  ) : null}
                  <p className="small muted" style={{ margin: '2px 0' }}>Approving a clean one moves them to Phase {retestNextPhase(selected.data, w)}.</p>
                  <div className="row">
                    <button
                      className="primary"
                      disabled={!!busy}
                      aria-expanded={reviewConfirm?.kind === 'retest' && reviewConfirm.clientId === selected.id && reviewConfirm.week === w && reviewConfirm.approved}
                      onClick={() => { setRetestMsg(''); setReviewConfirm({ clientId: selected.id, kind: 'retest', week: w, approved: true }); }}
                    >
                      Approve
                    </button>
                    <button
                      disabled={!!busy}
                      aria-expanded={reviewConfirm?.kind === 'retest' && reviewConfirm.clientId === selected.id && reviewConfirm.week === w && !reviewConfirm.approved}
                      onClick={() => { setRetestMsg(''); setReviewConfirm({ clientId: selected.id, kind: 'retest', week: w, approved: false }); }}
                    >
                      Not yet
                    </button>
                  </div>
                  {reviewConfirm?.kind === 'retest' && reviewConfirm.clientId === selected.id && reviewConfirm.week === w && (
                    <div className="notice" role="group" aria-label={`Confirm ${weekLabel(w)} retest review`}>
                      <p style={{ margin: '0 0 8px' }}>
                        <strong>{reviewConfirm.approved ? 'Approve' : 'Mark not yet'} {selected.displayName || selected.email}&apos;s {weekLabel(w)} retest?</strong>{' '}
                        {!reviewConfirm.approved
                          ? 'Their phase stays put until the next retest, and no XP is added.'
                          : (r as { clean?: boolean }).clean
                            ? `They move to Phase ${retestNextPhase(selected.data, w)}, get +20 XP, and their corrective steps update.`
                            : 'They did not say their movement looks clean, so their phase stays put and no XP is added. The findings on file update.'}
                      </p>
                      <div className="row">
                        <button type="button" className="primary" disabled={!!busy} onClick={() => setReviewConfirm(null)}>Keep reviewing</button>
                        <button type="button" disabled={!!busy} onClick={() => void doRetestReview(w, reviewConfirm.approved, (r as { clean?: boolean }).clean === true)}>
                          {busy === `retest-${w}` ? 'Saving…' : reviewConfirm.approved ? 'Yes, approve' : 'Yes, mark not yet'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {retestMsg && <p className={retestMsg.includes('could not') ? 'error' : 'ok'} role={retestMsg.includes('could not') ? 'alert' : 'status'}>{retestMsg}</p>}
          </div>

          <div className="card">
            <h4 style={{ margin: '0 0 4px' }}>Corrective-first block</h4>
            {(() => {
              const severe = severeImbalanceForDoc(selected.data);
              const plan = correctivePlanForDoc(selected.data, selected.data.sessionMinutes || 30);
              const blocked = correctiveBlockActive(selected.data);
              return (
                <div>
                  <p className="small muted">Severe threshold: 5 or more movement patterns flagged, or 3 or more with 2 poor form ratings, or 3 or more with balance under 10 seconds on one side, or 4 or more with health flags. This is a coaching gate, not a diagnosis. Corrective work is time-boxed in the workout at 6 minutes for 30, 9 for 45, and 10 for 60. The rest goes on a separate corrective day.</p>
                  <p className="small"><strong>{blocked ? 'Strength workouts locked. Fix the imbalance first.' : severe.severe ? 'Severe threshold met, but the block is open by retest improvement or your override.' : 'Severe threshold not met.'}</strong></p>
                  {severe.reasons.length > 0 && <p className="small">Why: {severe.reasons.join('; ')}.</p>}
                  <p className="small">{plan.line} {plan.separateDayLine}</p>
                  <p className="small"><strong>{selected.data.correctiveOverrideApproved ? 'You approved moving forward.' : 'No override approved.'}</strong>{(selected.data as unknown as Record<string, unknown>).correctiveOverrideAt || selected.data.correctiveOverrideReviewedAt ? ` Last changed ${new Date(String((selected.data as unknown as Record<string, unknown>).correctiveOverrideAt || selected.data.correctiveOverrideReviewedAt)).toLocaleDateString()}.` : ''} A retake clears the override, so you grant it again after reviewing the new assessment.</p>
                  <div className="row">
                    <button
                      className="primary"
                      disabled={busy === 'corrective-override' || !!selected.data.correctiveOverrideApproved}
                      onClick={() => { if (confirmSafety !== `${selected.id}:override-on`) { setConfirmSafety(`${selected.id}:override-on`); return; } setConfirmSafety(''); void withBusy('corrective-override', async () => {
                        try {
                          if (api.getMode() === 'server') await api.coachSetCorrectiveOverride(selected.id, true);
                          if (api.getMode() === 'local') update((d) => { const now = new Date().toISOString(); d.correctiveOverrideApproved = true; d.correctiveOverrideReviewedAt = now; (d as unknown as Record<string, unknown>).correctiveOverrideAt = now; });
                          const patch = (d: ProfileDoc) => { const now = new Date().toISOString(); return { ...d, correctiveOverrideApproved: true, correctiveOverrideReviewedAt: now, correctiveOverrideAt: now } as ProfileDoc; };
                          setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: patch(cl.data) } : cl)));
                          setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: patch(prev.data) } : prev));
                          setCorrectiveMsg(`Approved to move forward for ${selected.displayName || selected.email}. Strength workouts open.`);
                          toast('Corrective override approved.');
                        } catch { setCorrectiveMsg('That could not be saved. Try again.'); }
                      }); }}
                    >
                      {busy === 'corrective-override' ? 'Saving…' : confirmSafety === `${selected.id}:override-on` ? `Tap again to approve moving forward for ${selected.displayName || selected.email}` : 'Approve moving forward'}
                    </button>
                    <button
                      disabled={busy === 'corrective-override' || !selected.data.correctiveOverrideApproved}
                      onClick={() => { if (confirmSafety !== `${selected.id}:override-off`) { setConfirmSafety(`${selected.id}:override-off`); return; } setConfirmSafety(''); void withBusy('corrective-override', async () => {
                        try {
                          if (api.getMode() === 'server') await api.coachSetCorrectiveOverride(selected.id, false);
                          if (api.getMode() === 'local') update((d) => { const now = new Date().toISOString(); d.correctiveOverrideApproved = false; d.correctiveOverrideReviewedAt = now; (d as unknown as Record<string, unknown>).correctiveOverrideAt = now; });
                          const patch = (d: ProfileDoc) => { const now = new Date().toISOString(); return { ...d, correctiveOverrideApproved: false, correctiveOverrideReviewedAt: now, correctiveOverrideAt: now } as ProfileDoc; };
                          setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: patch(cl.data) } : cl)));
                          setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: patch(prev.data) } : prev));
                          setCorrectiveMsg('Override removed. The corrective-first block applies again if the threshold is still met.');
                          toast('Corrective override removed.');
                        } catch { setCorrectiveMsg('That could not be saved. Try again.'); }
                      }); }}
                    >
                      {busy === 'corrective-override' ? 'Saving…' : confirmSafety === `${selected.id}:override-off` ? `Tap again to remove the override for ${selected.displayName || selected.email}` : 'Remove override'}
                    </button>
                    {(confirmSafety === `${selected.id}:override-on` || confirmSafety === `${selected.id}:override-off`) && <button type="button" className="primary" onClick={() => setConfirmSafety('')}>Cancel</button>}
                  </div>
                  {correctiveMsg && <p className={correctiveMsg.includes('could not') ? 'error' : 'ok'} role={correctiveMsg.includes('could not') ? 'alert' : 'status'}>{correctiveMsg}</p>}
                </div>
              );
            })()}
          </div>

          <div className="card">
            <h4 style={{ margin: '0 0 4px' }}>Phase 5 approval</h4>
            <p className="small muted">Phase 5 also needs a clean form retest. {hasCleanApprovedRetest(selected.data) ? 'This client has a clean approved retest.' : 'No clean approved retest yet.'}</p>
            <p className="small"><strong>{selected.data.phase5Approved ? 'Approved for Phase 5.' : 'Not approved for Phase 5.'}</strong></p>
            <div className="row">
              <button
                className="primary"
                disabled={busy === 'phase5' || !!selected.data.phase5Approved}
                onClick={() => { if (confirmSafety !== `${selected.id}:phase5-on`) { setConfirmSafety(`${selected.id}:phase5-on`); return; } setConfirmSafety(''); void withBusy('phase5', async () => {
                  try {
                    if (api.getMode() === 'server') await api.coachSetPhase5(selected.id, true);
                    if (api.getMode() === 'local') update((d) => { d.phase5Approved = true; });
                    const patch = (d: ProfileDoc) => ({ ...d, phase5Approved: true });
                    setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: patch(cl.data) } : cl)));
                    setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: patch(prev.data) } : prev));
                    setPhase5Msg(`Phase 5 approved for ${selected.displayName || selected.email}. The client also needs a clean retest to open it.`);
                    toast('Phase 5 approved.');
                  } catch { setPhase5Msg('That could not be saved. Try again.'); }
                }); }}
              >
                {busy === 'phase5' ? 'Saving…' : confirmSafety === `${selected.id}:phase5-on` ? `Tap again to approve Phase 5 for ${selected.displayName || selected.email}` : 'Approve Phase 5'}
              </button>
              <button
                disabled={busy === 'phase5' || !selected.data.phase5Approved}
                onClick={() => { if (confirmSafety !== `${selected.id}:phase5-off`) { setConfirmSafety(`${selected.id}:phase5-off`); return; } setConfirmSafety(''); void withBusy('phase5', async () => {
                  try {
                    if (api.getMode() === 'server') await api.coachSetPhase5(selected.id, false);
                    if (api.getMode() === 'local') update((d) => { d.phase5Approved = false; });
                    const patch = (d: ProfileDoc) => ({ ...d, phase5Approved: false });
                    setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: patch(cl.data) } : cl)));
                    setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: patch(prev.data) } : prev));
                    setPhase5Msg('Phase 5 approval removed.');
                    toast('Phase 5 approval removed.');
                  } catch { setPhase5Msg('That could not be saved. Try again.'); }
                }); }}
              >
                {busy === 'phase5' ? 'Saving…' : confirmSafety === `${selected.id}:phase5-off` ? `Tap again to remove Phase 5 approval for ${selected.displayName || selected.email}` : 'Remove approval'}
              </button>
              {(confirmSafety === `${selected.id}:phase5-on` || confirmSafety === `${selected.id}:phase5-off`) && <button type="button" className="primary" onClick={() => setConfirmSafety('')}>Cancel</button>}
            </div>
            {phase5Msg && <p className={phase5Msg.includes('could not') ? 'error' : 'ok'} role={phase5Msg.includes('could not') ? 'alert' : 'status'}>{phase5Msg}</p>}
          </div>

          <div className="card">
            <h4 style={{ margin: '0 0 4px' }}>Calorie calculator</h4>
            <p className="small muted">Off by default, no daily tracking. Turning it on shows this client a rough calorie estimate in Nutrition. It still needs their height, weight, and age from the assessment.</p>
            <p className="small"><strong>{selected.data.calorieCalcEnabled ? 'On for this client.' : 'Off for this client.'}</strong></p>
            <div className="row">
              <button
                className="primary"
                disabled={busy === 'calorie' || !!selected.data.calorieCalcEnabled}
                onClick={() => withBusy('calorie', async () => {
                  try {
                    if (api.getMode() === 'server') await api.coachSetCalorieCalc(selected.id, true);
                    if (api.getMode() === 'local') update((d) => { d.calorieCalcEnabled = true; });
                    const patch = (d: ProfileDoc) => ({ ...d, calorieCalcEnabled: true });
                    setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: patch(cl.data) } : cl)));
                    setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: patch(prev.data) } : prev));
                    setCalorieMsg(`Calorie calculator turned on for ${selected.displayName || selected.email}.`);
                    toast('Calorie calculator turned on.');
                  } catch { setCalorieMsg('That could not be saved. Try again.'); }
                })}
              >
                {busy === 'calorie' ? 'Saving…' : 'Turn calculator on'}
              </button>
              <button
                disabled={busy === 'calorie' || !selected.data.calorieCalcEnabled}
                onClick={() => withBusy('calorie', async () => {
                  try {
                    if (api.getMode() === 'server') await api.coachSetCalorieCalc(selected.id, false);
                    if (api.getMode() === 'local') update((d) => { d.calorieCalcEnabled = false; });
                    const patch = (d: ProfileDoc) => ({ ...d, calorieCalcEnabled: false });
                    setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: patch(cl.data) } : cl)));
                    setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: patch(prev.data) } : prev));
                    setCalorieMsg(`Calorie calculator turned off for ${selected.displayName || selected.email}.`);
                    toast('Calorie calculator turned off.');
                  } catch { setCalorieMsg('That could not be saved. Try again.'); }
                })}
              >
                {busy === 'calorie' ? 'Saving…' : 'Turn calculator off'}
              </button>
            </div>
            {calorieMsg && <p className={calorieMsg.includes('could not') ? 'error' : 'ok'} role={calorieMsg.includes('could not') ? 'alert' : 'status'}>{calorieMsg}</p>}
          </div>

          <div className="card">
            <h4 style={{ margin: '0 0 4px' }}>Reset this client's password</h4>
            <p className="small muted">No reset email is sent in beta. Make a one-time code here, send it to the client in a message, and they enter it on the sign-in screen under "I have a reset code". It works for 1 hour, once.</p>
            {api.getMode() === 'server' ? (
              <>
                {!confirmReset ? (
                  <button type="button" className="primary" disabled={busy === 'reset'} onClick={() => { setResetMsg(''); setConfirmReset(true); }}>
                    Make a reset code
                  </button>
                ) : (
                  <div className="notice" role="group" aria-label="Confirm reset code">
                    <p style={{ margin: '0 0 8px' }}>
                      <strong>Make a reset code for {selected.displayName || selected.email} ({selected.email})?</strong>{' '}
                      It works for 1 hour, once, and replaces any code you made for them before. The old code stops working. Send the new code to that client only.
                    </p>
                    <div className="row">
                      <button type="button" className="primary" disabled={busy === 'reset'} onClick={() => setConfirmReset(false)}>Not now</button>
                      <button
                        type="button"
                        disabled={busy === 'reset'}
                        onClick={() => withBusy('reset', async () => {
                          const forId = selected.id;
                          try {
                            const r = await api.coachResetToken(forId);
                            // Never show a code under another client's name.
                            if (selectedIdRef.current !== forId) return;
                            setResetToken(r.token);
                            setConfirmReset(false);
                            setResetMsg(`Code made for ${selected.displayName || selected.email}. Send it to that client only. It works for 1 hour, once.`);
                            toast('Reset code made.');
                          } catch {
                            setResetMsg('That could not be made. No code was changed. Tap Yes to try again, or Not now.');
                          }
                        })}
                      >
                        {busy === 'reset' ? 'Making a code…' : `Yes, make a code for ${selected.displayName || selected.email}`}
                      </button>
                    </div>
                  </div>
                )}
                {resetToken && (
                  <div className="notice" style={{ wordBreak: 'break-all' }}>
                    <p style={{ margin: '0 0 8px' }}>Reset code for {selected.displayName || selected.email}: <strong>{resetToken}</strong> Send it to that client only. It works for 1 hour, once. Making a new code replaces this one.</p>
                    <button type="button" onClick={() => setResetToken('')}>Hide this code</button>
                    <span className="small muted"> Hiding only takes it off this screen. The code still works for 1 hour.</span>
                  </div>
                )}
                {resetMsg && <p className={resetMsg.includes('could not') ? 'error' : 'ok'} role={resetMsg.includes('could not') ? 'alert' : 'status'}>{resetMsg}</p>}
              </>
            ) : (
              <p className="small muted">Reset codes need the live app with the database connected.</p>
            )}
          </div>

          <h3>Assessment videos</h3>
          {(selected.data.assessmentVideos || []).length === 0 && (
            <p className="muted">No assessment videos from this client yet. Filming is optional.{mediaBlocked ? ' In-app video storage is not turned on, so assessment videos come by email for now.' : ''}</p>
          )}
          {(selected.data.assessmentVideos || []).map((v) => (
            <div key={v.id} style={{ borderTop: '1px solid #d7e3ee', padding: '8px 0' }}>
              <p>
                <strong>{v.label}</strong> · Week {v.week} · {new Date(v.date).toLocaleDateString()} · {(v.sizeBytes / 1024 / 1024).toFixed(1)} MB
              </p>
              {api.getMode() === 'server' && !mediaBlocked ? (
                <video src={api.coachVideoUrl(selected.id, v.key)} controls style={{ width: '100%', maxHeight: 280 }} />
              ) : (
                <p className="small muted">{mediaBlocked ? 'Video storage is not turned on, so this video cannot be played or deleted here yet. It has not been deleted.' : 'Video playback needs the live app with video storage set up.'}</p>
              )}
              <div className="row" style={{ marginTop: 8 }}>
                {deleteVideoKey === v.key ? (
                  <span>
                    Delete {selected.displayName || selected.email}&apos;s {v.label} video (Week {v.week}, {new Date(v.date).toLocaleDateString()}) for good? This cannot be undone.{' '}
                    <button
                      type="button"
                      disabled={busy === 'delete'}
                      onClick={() => withBusy('delete', async () => {
                        try {
                          if (api.getMode() === 'server') await api.coachDeleteVideo(selected.id, v.key);
                          setClients((prev) => prev.map((c) => (c.id === selected.id ? { ...c, data: { ...c.data, assessmentVideos: (c.data.assessmentVideos || []).filter((x) => x.key !== v.key) } } : c)));
                          setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: { ...prev.data, assessmentVideos: (prev.data.assessmentVideos || []).filter((x) => x.key !== v.key) } } : prev));
                          setVideoMsg('Video deleted.');
                        } catch (e) {
                          setVideoMsg(e instanceof Error ? e.message : 'That video could not be deleted. It has not been deleted.');
                        }
                        setDeleteVideoKey('');
                      })}
                    >
                      {busy === 'delete' ? 'Deleting...' : 'Yes, delete'}
                    </button>{' '}
                    <button type="button" className="primary" disabled={busy === 'delete'} onClick={() => setDeleteVideoKey('')}>Cancel, keep it</button>
                  </span>
                ) : (
                  <button disabled={mediaBlocked} onClick={() => setDeleteVideoKey(v.key)}>Delete video</button>
                )}
              </div>
            </div>
          ))}
          {videoMsg && <p className={videoMsg.includes('deleted.') && !videoMsg.includes('could not') && !videoMsg.includes('has not been deleted') ? 'ok' : 'error'} role={videoMsg.includes('deleted.') && !videoMsg.includes('could not') && !videoMsg.includes('has not been deleted') ? 'status' : 'alert'}>{videoMsg}</p>}

          <h3>Check-in videos</h3>
          {selected.data.checkins.filter((c) => (c as { video?: { key: string } }).video).length === 0 && (
            <p className="muted">No check-in videos from this client yet.</p>
          )}
          {selected.data.checkins.filter((c) => (c as { video?: { key: string } }).video).map((c) => {
            const v = (c as unknown as { video: { id: string; key: string; label: string; date: string; sizeBytes: number } }).video;
            return (
              <div key={c.id} style={{ borderTop: '1px solid #d7e3ee', padding: '8px 0' }}>
                <p><strong>{v.label}</strong> · {new Date(c.date).toLocaleDateString()} · {(v.sizeBytes / 1024 / 1024).toFixed(1)} MB</p>
                {api.getMode() === 'server' && !mediaBlocked ? (
                  <video src={api.coachCheckinVideoUrl(selected.id, v.key)} controls style={{ width: '100%', maxHeight: 280 }} />
                ) : (
                  <p className="small muted">{mediaBlocked ? 'Video storage is not turned on, so this video cannot be played or deleted here yet. It has not been deleted.' : 'Video playback needs the live app with video storage set up.'}</p>
                )}
                <div className="row" style={{ marginTop: 8 }}>
                  {deleteVideoKey === v.key ? (
                    <span>
                      Delete {selected.displayName || selected.email}&apos;s {v.label} check-in video ({new Date(c.date).toLocaleDateString()}) for good? This cannot be undone.{' '}
                      <button type="button" disabled={busy === 'delete'} onClick={() => withBusy('delete', async () => {
                        try {
                          if (api.getMode() === 'server') await api.coachDeleteCheckinVideo(selected.id, v.key);
                          const strip = (arr: unknown[]) => (arr as { video?: { key: string } }[]).map((x) => (x.video && x.video.key === v.key ? { ...x, video: undefined } : x)) as never;
                          setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: { ...cl.data, checkins: strip(cl.data.checkins as never), messages: strip(cl.data.messages as never) } } : cl)));
                          setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: { ...prev.data, checkins: strip(prev.data.checkins as never), messages: strip(prev.data.messages as never) } } : prev));
                          setVideoMsg('Video deleted.');
                        } catch (e) { setVideoMsg(e instanceof Error ? e.message : 'That video could not be deleted. It has not been deleted.'); }
                        setDeleteVideoKey('');
                      })}>{busy === 'delete' ? 'Deleting...' : 'Yes, delete'}</button>{' '}
                      <button type="button" className="primary" disabled={busy === 'delete'} onClick={() => setDeleteVideoKey('')}>Cancel, keep it</button>
                    </span>
                  ) : (
                    <button disabled={mediaBlocked} onClick={() => setDeleteVideoKey(v.key)}>Delete video</button>
                  )}
                </div>
              </div>
            );
          })}

          <h3>Progress photos</h3>
          {(selected.data.progressPhotos || []).length === 0 && (
            <p className="muted">No progress photos from this client yet.{mediaBlocked ? ' In-app photo storage is not turned on, so do not ask the client to upload one in the app yet.' : ''}</p>
          )}
          {(selected.data.progressPhotos || []).map((ph) => (
            <div key={ph.id} style={{ borderTop: '1px solid #d7e3ee', padding: '8px 0' }}>
              <p><strong>{new Date(ph.date).toLocaleDateString()}</strong>{ph.note ? ` · ${ph.note}` : ''} · {(ph.sizeBytes / 1024 / 1024).toFixed(1)} MB</p>
              {api.getMode() === 'server' && !mediaBlocked ? (
                <img src={api.coachPhotoUrl(selected.id, ph.key)} alt={`Progress photo ${new Date(ph.date).toLocaleDateString()}`} style={{ width: '100%', maxHeight: 320, objectFit: 'contain' }} />
              ) : (
                <p className="small muted">{mediaBlocked ? 'Photo storage is not turned on, so this photo cannot be viewed or deleted here yet. It has not been deleted.' : 'Photo viewing needs the live app with photo storage set up.'}</p>
              )}
              <div className="row" style={{ marginTop: 8 }}>
                {deleteVideoKey === ph.key ? (
                  <span>
                    Delete {selected.displayName || selected.email}&apos;s progress photo ({new Date(ph.date).toLocaleDateString()}) for good? This cannot be undone.{' '}
                    <button type="button" disabled={busy === 'delete'} onClick={() => withBusy('delete', async () => {
                      try {
                        if (api.getMode() === 'server') await api.coachDeletePhoto(selected.id, ph.key);
                        setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: { ...cl.data, progressPhotos: (cl.data.progressPhotos || []).filter((x) => x.key !== ph.key) } } : cl)));
                        setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: { ...prev.data, progressPhotos: (prev.data.progressPhotos || []).filter((x) => x.key !== ph.key) } } : prev));
                        setVideoMsg('Photo deleted.');
                      } catch (e) { setVideoMsg(e instanceof Error ? e.message : 'That photo could not be deleted. It has not been deleted.'); }
                      setDeleteVideoKey('');
                    })}>{busy === 'delete' ? 'Deleting...' : 'Yes, delete'}</button>{' '}
                    <button type="button" className="primary" disabled={busy === 'delete'} onClick={() => setDeleteVideoKey('')}>Cancel, keep it</button>
                  </span>
                ) : (
                  <button disabled={mediaBlocked} onClick={() => setDeleteVideoKey(ph.key)}>Delete photo</button>
                )}
              </div>
            </div>
          ))}

          <h3>Messages with {selected.displayName || selected.email}</h3>
          <p className="small muted">{THREAD_GUARDRAIL_COACH}</p>
          <MessageThread
            doc={selected.data}
            perspective="coach"
            pinnedContext={assessmentPending(selected.data)
              ? { title: 'Assessment waiting for your review', detail: 'Approve or send back above. The client sees this thread while they wait.' }
              : nutritionPlateauFor(selected.data)
                ? { title: 'Nutrition plateau is showing for this client', detail: 'Their numbers and food journal are in the plateau card on this page.' }
                : null}
            emptyText="No messages yet. Send the first one below and it starts the thread."
          />
          <div className="row" style={{ gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
            {COACH_QUICK_REPLIES.map((q) => (
              <button key={q} type="button" style={{ minHeight: 48, borderRadius: 999 }} onClick={() => setThreadMsg(q)}>
                {q}
              </button>
            ))}
          </div>
          <p className="small muted">Tap a quick reply to put it in the box. Nothing sends until you tap Send.</p>
          <label htmlFor="coach-thread-msg">Message {selected.displayName || selected.email}</label>
          <textarea id="coach-thread-msg" rows={3} maxLength={2000} value={threadMsg} onChange={(e) => setThreadMsg(e.target.value)} placeholder="Type it here, like a text. They see it next time they open the app. No push alert goes out." />
          <button
            type="button"
            className="primary"
            style={{ marginTop: 8, minHeight: 56, maxWidth: '100%', overflowWrap: 'anywhere' }}
            disabled={busy === 'thread' || !threadMsg.trim()}
            onClick={() => withBusy('thread', async () => {
              const text = threadMsg.trim();
              if (!text) { setActionMsg('Type a message first. Nothing was sent.'); return; }
              const clientId = selected.id;
              try {
                if (api.getMode() === 'server') await api.coachMessage(clientId, text);
                const now = new Date().toISOString();
                const bubble = { id: `c${Date.now()}`, kind: 'message' as const, sender: 'coach' as const, body: text, date: now };
                if (api.getMode() === 'local') {
                  update((d) => { markThreadReadByCoach(d); d.messages.unshift({ ...bubble }); });
                }
                const patch = (data: ProfileDoc): ProfileDoc => {
                  const copy = { ...data, messages: [{ ...bubble }, ...(data.messages || []).map((m) => ({ ...m }))] };
                  markThreadReadByCoach(copy);
                  return copy;
                };
                setClients((prev) => prev.map((c) => (c.id === clientId ? { ...c, data: patch(c.data) } : c)));
                setSelected((prev) => (prev && prev.id === clientId ? { ...prev, data: patch(prev.data) } : prev));
                setThreadMsg('');
                setActionMsg('');
                toast('Message sent. They see it next time they open the app.');
              } catch { setActionMsg('That message could not be sent. Your typed message is still here. Try again.'); }
            })}
          >
            {busy === 'thread' ? 'Sending…' : `Send to ${selected.displayName || selected.email}`}
          </button>
          {!threadMsg.trim() && <p className="small muted">Type above and the Send button turns on.</p>}
          {/* Action items under the thread: video playback/delete and
              confirming a requested call time. Plain messages live
              in the thread above, not repeated here. */}
          {selected.data.messages.filter((m) => m.video || (m.kind === 'video-call-request' && m.callStatus !== 'confirmed')).map((m) => (
            <div key={m.id} style={{ borderTop: '1px solid #d7e3ee', padding: '8px 0' }}>
              {m.emote && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <GuardianEmote emote={m.emote as never} guardian={selected.data.guardian} size={44} />
                </div>
              )}
              <p><strong>{m.kind === 'video-call-request' ? 'Video call request' : m.kind}:</strong> {m.body}</p>
              {m.kind === 'video-call-request' && m.callStatus === 'confirmed' && m.callTime && <p className="ok">Confirmed: {m.callTime}</p>}
              {m.video && api.getMode() === 'server' && !mediaBlocked && (
                <video src={api.coachCheckinVideoUrl(selected.id, m.video.key)} controls style={{ width: '100%', maxHeight: 280 }} />
              )}
              {m.video && (api.getMode() !== 'server' || mediaBlocked) && <p className="small muted">Video attached ({(m.video.sizeBytes / 1024 / 1024).toFixed(1)} MB). {mediaBlocked ? 'Video storage is not turned on, so it cannot be played or deleted here yet. It has not been deleted.' : 'Playback needs the live app with video storage set up.'}</p>}
              {m.video && (
                <div className="row" style={{ marginTop: 4 }}>
                  {deleteVideoKey === `msg-${m.id}` ? (
                    <span>
                      Delete the video on {selected.displayName || selected.email}&apos;s message for good? This cannot be undone.{' '}
                      <button
                        type="button"
                        disabled={busy === 'delete'}
                        onClick={() => withBusy('delete', async () => {
                          try {
                            if (api.getMode() === 'server') await api.coachDeleteCheckinVideo(selected.id, m.video!.key);
                            setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: { ...cl.data, messages: cl.data.messages.map((x) => (x.id === m.id ? { ...x, video: undefined } : x)) } } : cl)));
                            setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: { ...prev.data, messages: prev.data.messages.map((x) => (x.id === m.id ? { ...x, video: undefined } : x)) } } : prev));
                            setVideoMsg('Video deleted.');
                          } catch (e) { setVideoMsg(e instanceof Error ? e.message : 'That video could not be deleted. It has not been deleted.'); }
                          setDeleteVideoKey('');
                        })}
                      >
                        {busy === 'delete' ? 'Deleting...' : 'Yes, delete'}
                      </button>{' '}
                      <button type="button" className="primary" disabled={busy === 'delete'} onClick={() => setDeleteVideoKey('')}>Cancel, keep it</button>
                    </span>
                  ) : (
                    <button disabled={mediaBlocked} onClick={() => setDeleteVideoKey(`msg-${m.id}`)}>Delete this video</button>
                  )}
                </div>
              )}
              {m.kind === 'video-call-request' && m.callStatus !== 'confirmed' && (
                <div className="row" style={{ marginTop: 8 }}>
                  <input aria-label="Video call day and time" value={callFor === m.id ? callTime : ''} onChange={(e) => { setCallFor(m.id); setCallTime(e.target.value); }} placeholder="Type day and time, e.g. Tue Nov 24 at 10:00 AM" />
                  <button
                    className="primary"
                    disabled={busy === 'call' || callFor !== m.id || !callTime.trim()}
                    onClick={() => withBusy('call', async () => {
                      if (!callTime.trim()) { setActionMsg('Type the call day and time first. Nothing was sent.'); return; }
                      try {
                      if (api.getMode() === 'server') await api.coachReply(selected.id, m.id, `Video call confirmed for ${callTime.trim()}. I will send the call link before then.`);
                      if (api.getMode() === 'local') {
                        update((d) => {
                          const x = d.messages.find((y) => y.id === m.id);
                          if (x) { x.callStatus = 'confirmed'; x.callTime = callTime.trim(); x.coachReply = `Video call confirmed for ${callTime.trim()}. I will send the call link before then.`; }
                        });
                      }
                      const patch = (arr: typeof selected.data.messages) => arr.map((x) => (x.id === m.id ? { ...x, callStatus: 'confirmed' as const, callTime: callTime.trim(), coachReply: `Video call confirmed for ${callTime.trim()}. I will send the call link before then.` } : x));
                      setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: { ...cl.data, messages: patch(cl.data.messages) } } : cl)));
                      setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: { ...prev.data, messages: patch(prev.data.messages) } } : prev));
                      setCallTime('');
                      setCallFor('');
                      setActionMsg('');
                      toast('Video call confirmed.');
                      } catch { setActionMsg('That call could not be confirmed. Your typed time is still here. Try again.'); }
                    })}
                  >
                    {busy === 'call' ? 'Confirming…' : 'Confirm this call'}
                  </button>
                </div>
              )}
            </div>
          ))}

          {actionMsg && <p className="error" role="alert">{actionMsg}</p>}
          <h3 style={{ marginTop: 16 }}>Send a nudge</h3>
          <p className="small muted">A nudge is a short note that shows on this client's Today screen. Type it, then tap Send nudge.</p>
          <div className="row">
            <input aria-label="Nudge for this client" value={nudge} onChange={(e) => setNudge(e.target.value)} placeholder="Type a nudge, e.g. Nice work this week" />
            <button
              disabled={busy === 'nudge' || !nudge.trim()}
              onClick={() => withBusy('nudge', async () => {
                if (!nudge.trim()) { setNudgeMsg('Type a nudge first. Nothing was sent.'); return; }
                try {
                if (api.getMode() === 'server') await api.coachNudge(selected.id, nudge.trim());
                if (api.getMode() === 'local') {
                  update((d) => {
                    d.nudges.push({ id: `n${Date.now()}`, text: nudge.trim(), date: new Date().toISOString(), read: false });
                  });
                }
                setNudge('');
                setNudgeMsg('Nudge sent. It shows on the client Today screen.');
                toast('Nudge sent.');
                } catch { setNudgeMsg('That nudge could not be sent. Your typed nudge is still here. Try again.'); }
              })}
            >
              {busy === 'nudge' ? 'Sending…' : 'Send nudge'}
            </button>
          </div>
          {nudgeMsg && <p className={nudgeMsg.includes('sent. It shows') ? 'ok' : 'error'} role={nudgeMsg.includes('sent. It shows') ? 'status' : 'alert'}>{nudgeMsg}</p>}

          {(selected.data.exerciseFeedback || []).length > 0 && (
            <div className="card">
              <h4 style={{ margin: '0 0 4px' }}>Moves the client flagged</h4>
              {selected.data.exerciseFeedback.map((fb, i) => (
                <div key={i} style={{ borderTop: '1px solid #d7e3ee', padding: '8px 0' }}>
                  <p className="small" style={{ margin: '4px 0' }}>
                    <strong>{fb.exerciseName}</strong> · {fb.kind === 'hurts' ? 'This hurts' : "Doesn't like it"} · {fb.reason === 'too-hard' ? 'too hard' : fb.reason === 'hurts' ? 'hurts' : fb.reason === 'no-equipment' ? 'no equipment' : "doesn't like it"} · {new Date(fb.date).toLocaleDateString()}
                    {fb.kind === 'hurts' && <span style={{ color: '#a11', fontWeight: 700 }}> · PAIN FLAG: check in before it is swapped again.</span>}
                  </p>
                  {confirmUnflagId === fb.exerciseId ? (
                    <span>
                      Put {fb.exerciseName} back in {selected.displayName || selected.email}&apos;s workouts? {fb.kind === 'hurts' ? 'The client said it hurts. ' : ''}You can flag it again later.{' '}
                      <button type="button" disabled={busy === `unflag-${fb.exerciseId}`} onClick={() => withBusy(`unflag-${fb.exerciseId}`, async () => {
                      try {
                        if (api.getMode() === 'server') await api.coachUnflagExercise(selected.id, fb.exerciseId);
                        if (api.getMode() === 'local') {
                          update((d) => {
                            d.hurtExercises = (d.hurtExercises || []).filter((id) => id !== fb.exerciseId);
                            d.dislikedExercises = (d.dislikedExercises || []).filter((id) => id !== fb.exerciseId);
                            d.exerciseFeedback = (d.exerciseFeedback || []).filter((x) => x.exerciseId !== fb.exerciseId);
                          });
                        }
                        const patch = (d: ProfileDoc) => {
                          const next = JSON.parse(JSON.stringify(d)) as ProfileDoc;
                          next.hurtExercises = (next.hurtExercises || []).filter((id) => id !== fb.exerciseId);
                          next.dislikedExercises = (next.dislikedExercises || []).filter((id) => id !== fb.exerciseId);
                          next.exerciseFeedback = (next.exerciseFeedback || []).filter((x) => x.exerciseId !== fb.exerciseId);
                          return next;
                        };
                        setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: patch(cl.data) } : cl)));
                        setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: patch(prev.data) } : prev));
                        setConfirmUnflagId('');
                      setUnflagMsg(`${fb.exerciseName} unflagged. It is back in the client's workouts.`);
                        toast(`${fb.exerciseName} unflagged.`);
                      } catch { setUnflagMsg('That could not be saved. The move stays flagged. Try again.'); }
                    })}
                  >
                        {busy === `unflag-${fb.exerciseId}` ? 'Saving…' : 'Yes, put it back'}
                      </button>{' '}
                      <button type="button" className="primary" onClick={() => setConfirmUnflagId('')}>Keep it flagged</button>
                    </span>
                  ) : (
                    <button onClick={() => setConfirmUnflagId(fb.exerciseId)}>Unflag {fb.exerciseName}</button>
                  )}
                </div>
              ))}
              {unflagMsg && <p className={unflagMsg.includes('could not') ? 'error' : 'ok'} role={unflagMsg.includes('could not') ? 'alert' : 'status'}>{unflagMsg}</p>}
            </div>
          )}

          <h3 style={{ marginTop: 16 }}>CES assessment check sheet</h3>
          <p className="small muted">Coach only. Mark what you see, add notes, save it to the client file. Never a required client self-assessment.</p>
          {CES_TEMPLATES.map((t) => (
            <div key={t.id} style={{ borderTop: '1px solid #d7e3ee', padding: '8px 0' }}>
              <div className="row space">
                <span><strong>{t.plainName}</strong></span>
                <button
                  type="button"
                  aria-pressed={cesMarks.includes(t.id)}
                  onClick={() => { const marked = cesMarks.includes(t.id); setConfirmCesClear(false); setCesMarks((prev) => (marked ? prev.filter((x) => x !== t.id) : [...prev, t.id])); if (marked) setCesSides((prev) => { const next = { ...prev }; delete next[t.id]; return next; }); }}
                  style={cesMarks.includes(t.id) ? { background: '#124571', color: '#fff' } : {}}
                >
                  {cesMarks.includes(t.id) ? 'Marked' : 'Mark it'}
                </button>
              </div>
              {cesMarks.includes(t.id) && (
                <div className="row" style={{ marginTop: 6 }}>
                  <span className="small">Which side?</span>
                  {(['right', 'left', 'both'] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      aria-pressed={cesSides[t.id] === side}
                      onClick={() => setCesSides((prev) => ({ ...prev, [t.id]: side }))}
                      style={cesSides[t.id] === side ? { background: '#124571', color: '#fff' } : {}}
                    >
                      {side === 'right' ? 'Right' : side === 'left' ? 'Left' : 'Both'}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          <div className="grid2" style={{ marginTop: 10 }}>
            <div>
              <label htmlFor="davies-r">Davies test: right hand (touches in 15 seconds)</label>
              <input id="davies-r" inputMode="numeric" value={daviesR} onChange={(e) => setDaviesR(e.target.value.replace(/[^0-9]/g, ''))} placeholder="e.g. 12, or leave blank" />
            </div>
            <div>
              <label htmlFor="davies-l">Davies test: left hand (touches in 15 seconds)</label>
              <input id="davies-l" inputMode="numeric" value={daviesL} onChange={(e) => setDaviesL(e.target.value.replace(/[^0-9]/g, ''))} placeholder="e.g. 12, or leave blank" />
            </div>
          </div>
          <label htmlFor="ces-notes">Notes (optional)</label>
          <input id="ces-notes" value={cesNotes} onChange={(e) => setCesNotes(e.target.value)} placeholder="What you saw, in your own words" />
          <button
            className="primary"
            style={{ marginTop: 10 }}
            disabled={busy === 'ces'}
            onClick={() => withBusy('ces', async () => {
              const daviesBad = [daviesR, daviesL].some((v) => v.trim() !== '' && (!Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > 200));
              if (daviesBad) {
                setCesSaved('Davies touches must be a number from 0 to 200, or blank if not tested. Nothing was saved.');
                return;
              }
              if (cesMarks.length === 0 && !selected.data.cesSheet && !cesNotes.trim()) {
                setCesSaved('Mark at least one finding, or write a note, first. Nothing was saved.');
                return;
              }
              const noSide = cesMarks.filter((id) => !cesSides[id]);
              if (noSide.length > 0) {
                const names = noSide.map((id) => CES_TEMPLATES.find((t) => t.id === id)?.plainName || id).join(', ');
                setCesSaved(`Pick Right, Left, or Both for: ${names}. Nothing was saved yet.`);
                return;
              }
              if (cesMarks.length === 0 && selected.data.cesSheet && selected.data.cesSheet.marks.length > 0 && !confirmCesClear) {
                setConfirmCesClear(true);
                setCesSaved(`No findings are marked. Saving now clears the ${selected.data.cesSheet.marks.length} findings on ${selected.displayName || selected.email}'s saved check sheet. Tap Save check sheet again only if that is what you mean. Nothing was saved yet.`);
                return;
              }
              try {
                const davies = { right: daviesR ? Number(daviesR) : null, left: daviesL ? Number(daviesL) : null };
                if (api.getMode() === 'server') await api.coachSaveCesSheet(selected.id, cesMarks, cesNotes, cesSides, davies);
                if (api.getMode() === 'local') update((d) => { d.cesSheet = { marks: cesMarks, sides: cesSides, davies, notes: cesNotes, date: new Date().toISOString() }; });
                const sheet = { marks: cesMarks, sides: cesSides, davies, notes: cesNotes, date: new Date().toISOString() };
                setClients((prev) => prev.map((cl) => (cl.id === selected.id ? { ...cl, data: { ...cl.data, cesSheet: sheet } } : cl)));
                setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, data: { ...prev.data, cesSheet: sheet } } : prev));
                setConfirmCesClear(false);
                setCesSaved(cesMarks.length === 0 ? `Check sheet cleared for ${selected.displayName || selected.email}. No findings are marked now.` : `Saved ${cesMarks.length} ${cesMarks.length === 1 ? 'finding' : 'findings'} to ${selected.displayName || selected.email}'s file.`);
                toast('Check sheet saved.');
              } catch {
                setCesSaved('That could not be saved. Try again.');
              }
            })}
          >
            {busy === 'ces' ? 'Saving…' : 'Save check sheet'}
          </button>
          {cesSaved && <p className={cesSaved.includes('Nothing was saved') || cesSaved.includes('could not') || cesSaved.includes('Pick Right') || cesSaved.includes('Nothing was saved yet') ? 'error' : 'ok'} role={cesSaved.includes('Nothing was saved') || cesSaved.includes('could not') || cesSaved.includes('Pick Right') || cesSaved.includes('Nothing was saved yet') ? 'alert' : 'status'}>{cesSaved}</p>}
          {selected.data.cesSheet && (
            <p className="small muted">
              Last saved check sheet: {new Date(selected.data.cesSheet.date).toLocaleDateString()} · {selected.data.cesSheet.marks.length} findings
              {selected.data.cesSheet.sides ? ` · ${Object.keys(selected.data.cesSheet.sides).length} with a side noted` : ''}
              {selected.data.cesSheet.davies && (selected.data.cesSheet.davies.right != null || selected.data.cesSheet.davies.left != null)
                ? ` · Davies: right ${selected.data.cesSheet.davies.right ?? 'not set'}, left ${selected.data.cesSheet.davies.left ?? 'not set'} touches`
                : ''}
              .
            </p>
          )}
        </div>
      )}
    </div>
  );
}
