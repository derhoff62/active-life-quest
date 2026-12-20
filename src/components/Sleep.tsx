// Sleep and recovery, its own tab: the recovery score, the one sleep
// log form, and the sleep trend. The sleep log used to live on Today.
// Now it lives here only. Today links here instead, so there is no
// double-log confusion. The daily check-in itself stays on Today: the
// recovery score is worked out from the last check-in you actually
// logged, not from the slider positions.
import { useEffect, useState } from 'react';
import type { Ctx } from '../App';
import { metCompanionIds, loggedToday, recoveryScore, recoveryPartsLine, lastSleepLabel, awardBadges, sanityCheck } from '../lib/store';
import { sleepIsCoreForGoal } from '../lib/badges';
import AttentionBadge from './AttentionBadge';
import { metricSeries, TrendChart } from './Metrics';

export default function Sleep({ ctx }: { ctx: Ctx }) {
  const { doc, update, toast, go } = ctx;
  // The slider position survives switching Health sections (the form
  // unmounts), so a set value is not lost. Session only.
  const [sleepH, setSleepH] = useState(() => {
    try {
      const v = Number(window.sessionStorage.getItem('al-quest-sleep-hours'));
      return Number.isFinite(v) && v >= 0 && v <= 12 ? v : 7;
    } catch { return 7; }
  });
  useEffect(() => {
    try { window.sessionStorage.setItem('al-quest-sleep-hours', String(sleepH)); } catch { /* draft only */ }
  }, [sleepH]);
  const [sleepMsg, setSleepMsg] = useState('');
  const [sleepBusy, setSleepBusy] = useState(false);
  const [undoArm, setUndoArm] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  // Extreme hours take a second tap, so a slider left at 0 or 12
  // cannot log by one accidental tap and earn XP for it.
  const [extremeArm, setExtremeArm] = useState(false);

  const lastSleep = (doc.sleep || [])[(doc.sleep || []).length - 1] as { date?: string; hours?: number } | undefined;
  const lastCheckin = (doc.checkins || [])[(doc.checkins || []).length - 1] as { energy?: number; sleepHours?: number; soreness?: number } | undefined;
  // Recovery score comes from the last check-in you actually logged, not
  // from the slider positions. Until the first check-in, it uses last
  // night's sleep and a neutral middle for energy and soreness.
  const rec = recoveryScore(
    lastCheckin?.sleepHours ?? lastSleep?.hours ?? 7,
    lastCheckin?.soreness ?? 3,
    lastCheckin?.energy ?? 7,
    !!lastCheckin,
  );
  const points = metricSeries(doc, 'sleep');
  const recent = [...(doc.sleep || [])].reverse().slice(0, 5);
  const met = metCompanionIds(doc);

  // Feedback for the sleep just logged, worked out from the entry
  // itself, so it is still there if the client comes back to this tab
  // later today (the form hides once sleep is logged today).
  // Hours are whole or half hours from the slider.
  const fmtH = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const fmtHours = (n: number) => `${fmtH(n)} ${n === 1 ? 'hour' : 'hours'}`;
  const sleepEntries = doc.sleep || [];
  const todaySleep = loggedToday(sleepEntries)
    ? (sleepEntries[sleepEntries.length - 1] as { hours?: number })
    : null;
  const priorSleep = todaySleep ? sleepEntries.slice(0, -1) : [];
  const prevSleep = priorSleep.length
    ? (priorSleep[priorSleep.length - 1] as { hours?: number }).hours
    : undefined;
  const avgSleep =
    priorSleep.length >= 2
      ? priorSleep.slice(-7).reduce((sum, s) => sum + Number((s as { hours?: number }).hours ?? 0), 0) /
        Math.min(7, priorSleep.length)
      : null;
  // Feedback by hours logged, tied to the sleep, energy, and
  // recovery volume rules (Dec 19, 2026): sleep under 6.5 hours
  // adjusts the workout, under 5 offers the light day first. Energy
  // from the check-in counts too, so the line names it. No medical
  // claims.
  function sleepFeedback(hours: number): { short: string; line: string } {
    if (hours >= 7 && hours <= 9) {
      return {
        short: `${fmtHours(hours)}, in range.`,
        line: `Good night. ${fmtHours(hours)} is in the 7 to 9 hour range. Train as planned today.`,
      };
    }
    if (hours >= 6 && hours < 7) {
      return {
        short: `${fmtHours(hours)}, a bit short.`,
        line: `A bit short. ${fmtHours(hours)} is under the 7 to 9 hour range. With your check-in energy, today may be adjusted: the main lifts stay, the extra smaller moves trim back, and loads go lighter. The workout screen shows the adjusted plan. You do not need to work it out.`,
      };
    }
    if (hours < 6) {
      return {
        short: `${fmtHours(hours)}, a short night.`,
        line: `Short night. ${fmtHours(hours)} is well under the 7 to 9 hour range. With your check-in energy, today is adjusted, or a light day of movement practice, a walk, and balance. No personal record attempt today. A personal record means beating your all-time best. Keep a steady bedtime.`,
      };
    }
    return {
      short: `${fmtHours(hours)}, a long night.`,
      line: `Long night. ${fmtHours(hours)} is over the 7 to 9 hour range. That is fine on its own. If you feel groggy, or you sleep this long most nights, tell Derek in a check-in.`,
    };
  }
  const feedback = todaySleep ? sleepFeedback(Number(todaySleep.hours ?? 0)) : null;
  const feedbackCompare: string[] = [];
  if (todaySleep && prevSleep !== undefined) {
    const diff = Number(todaySleep.hours ?? 0) - Number(prevSleep);
    if (diff > 0) feedbackCompare.push(`That is ${fmtH(diff)} hour${diff === 1 ? '' : 's'} more than your last sleep log.`);
    else if (diff < 0) feedbackCompare.push(`That is ${fmtH(-diff)} hour${-diff === 1 ? '' : 's'} less than your last sleep log.`);
    else feedbackCompare.push('That is the same as your last sleep log.');
  }
  if (todaySleep && avgSleep !== null) {
    const diff = Number(todaySleep.hours ?? 0) - avgSleep;
    if (diff < -0.25) feedbackCompare.push(`That is below your recent average of ${avgSleep.toFixed(1)} hours.`);
    else if (diff > 0.25) feedbackCompare.push(`That is above your recent average of ${avgSleep.toFixed(1)} hours.`);
    else feedbackCompare.push(`That is about your recent average of ${avgSleep.toFixed(1)} hours.`);
  }

  function logSleep() {
    if (sleepBusy) return;
    if ((sleepH < 4 || sleepH > 11) && !extremeArm) {
      setExtremeArm(true);
      setSleepMsg(`That is ${fmtHours(sleepH)}. Check the slider. If it is right, tap the button again to log it.`);
      return;
    }
    setExtremeArm(false);
    const check = sanityCheck('sleepHours', sleepH);
    if (!check.ok) {
      setSleepMsg(check.reason);
      return;
    }
    setSleepBusy(true);
    window.setTimeout(() => setSleepBusy(false), 700);
    const fb = sleepFeedback(sleepH);
    const manaGain = doc.mana < 10;
    update((d) => {
      d.sleep.push({ id: `s${Date.now()}`, date: new Date().toISOString(), hours: sleepH, xpGain: met.has('mara') ? 10 : 5, manaGain });
      d.xp += met.has('mara') ? 10 : 5;
      if (manaGain) d.mana = Math.min(10, d.mana + 1);
      // Badges fire when the sleep is logged, not on the next workout.
      awardBadges(d);
    });
    setSleepMsg(manaGain ? 'Sleep logged for the night ending today.' : 'Sleep logged for the night ending today. Your mana is already full, so no mana added.');
    // Reset the slider so tomorrow does not start preset to tonight's
    // hours, ready to be logged by one accidental tap.
    setSleepH(7);
    toast(`Sleep logged for the night ending today. ${fb.short}`);
  }

  return (
    <div>
      <div className="card">
        <p style={{ margin: 0 }}><strong>Just woke up?</strong> Log last night below, the night ending this morning. It takes one slider and one tap. The reading cards are optional.</p>
        <button className="primary" style={{ marginTop: 10 }} onClick={() => go('health', 'sleep', 'log-sleep')}>Log last night</button>
      </div>
      {/* Collapse (Derek, Nov 28, 2026): the intro starts closed,
          like every other section in this tab. */}
      <details className="card">
        <summary>Sleep and recovery</summary>
        <p>Recovery is part of training. The gym gives the stimulus, recovery builds on it.</p>
        <p>
          Recovery score from your last check-in: {lastCheckin ? `${rec} of 100. ${recoveryPartsLine(lastCheckin.sleepHours ?? lastSleep?.hours ?? 7, lastCheckin.soreness ?? 3, lastCheckin.energy ?? 7, true)}` : 'not set yet, log your first check-in on Today. It is scored out of 100: sleep up to 40, aches up to 25, energy up to 25, rest rhythm up to 10.'}
        </p>
        <p className="small muted">{lastSleepLabel(lastSleep)}. Most adults do best on 7 to 9 hours.</p>
        {!loggedToday(doc.checkins) && (
          <>
            <p className="small muted">{lastCheckin ? 'That score is from your last check-in, not today. Log today\'s check-in to update it.' : 'No check-in yet, so there is no score.'}</p>
            <button onClick={() => go('today')}>Log today&apos;s check-in on Today</button>
          </>
        )}
      </details>

      {/* Collapse (Derek, Nov 28, 2026): the log form starts closed,
          with a badge when sleep is not logged today. */}
      <details className="card" id="log-sleep">
        {/* Goal-aware (Derek, Nov 28, 2026): the sleep badge only
            fires for Sleep and recover better, or when no goal is set. */}
        <summary>Log sleep {sleepIsCoreForGoal(doc) && !loggedToday(doc.sleep) && <AttentionBadge />}</summary>
        {loggedToday(doc.sleep) ? (
          <div>
            <p className="small ok">Sleep logged for the night ending today. Log again tomorrow morning, for the night ending tomorrow.</p>
            <p className="small muted">Wrong hours? Undo it, set the slider again, and log the right number. The XP and mana move with the log, so undoing and re-logging does not earn them twice.</p>
            <div className="row">
              <button
                type="button"
                disabled={sleepBusy}
                onClick={() => {
                  if (sleepBusy) return;
                  if (!undoArm) { setUndoArm(true); return; }
                  setUndoArm(false);
                  setSleepBusy(true);
                  window.setTimeout(() => setSleepBusy(false), 700);
                  const last = (doc.sleep || [])[(doc.sleep || []).length - 1];
                  if (!last) return;
                  update((d) => {
                    const i = (d.sleep || []).findIndex((x) => x.id === last.id);
                    if (i < 0) return;
                    const removed = d.sleep[i] as { xpGain?: number; manaGain?: boolean };
                    d.sleep.splice(i, 1);
                    if (removed.xpGain) d.xp = Math.max(0, d.xp - removed.xpGain);
                    if (removed.manaGain) d.mana = Math.max(0, d.mana - 1);
                  });
                  setSleepMsg('Sleep log removed. Set the slider to the right hours and log again.');
                  toast('Sleep log removed.');
                }}
              >
                {undoArm ? 'Tap again to undo today\'s sleep' : 'Undo today\'s sleep'}
              </button>
              {undoArm && <button type="button" onClick={() => setUndoArm(false)}>Keep it</button>}
            </div>
            {sleepMsg && <p className="ok">{sleepMsg}</p>}
            {feedback && (
              <div>
                <p>{feedback.line}</p>
                {feedbackCompare.map((c) => (
                  <p key={c} className="small muted" style={{ margin: '2px 0' }}>{c}</p>
                ))}
                {lastCheckin && (
                  <p className="small muted">Your recovery score still shows your last check-in. Log tomorrow&apos;s check-in and this sleep will count in it.</p>
                )}
              </div>
            )}
          </div>
        ) : (
          <div>
            <label htmlFor="sleep-hours">Hours you slept last night, the night ending this morning: {fmtHours(sleepH)}</label>
            <p className="small muted" style={{ margin: '2px 0' }}>Move the slider, or use the minus and plus buttons. Half hours count. XP means experience points, earned for showing up. Mana is the fuel for your spells in a boss round.</p>
            <div className="row" style={{ alignItems: 'center' }}>
              <button type="button" aria-label="Half an hour less" disabled={sleepH <= 0} onClick={() => { setExtremeArm(false); setSleepMsg(''); setSleepH((v) => Math.max(0, v - 0.5)); }}>Minus half hour</button>
              <button type="button" aria-label="Half an hour more" disabled={sleepH >= 12} onClick={() => { setExtremeArm(false); setSleepMsg(''); setSleepH((v) => Math.min(12, v + 0.5)); }}>Plus half hour</button>
            </div>
            <input id="sleep-hours" type="range" min={0} max={12} step={0.5} value={sleepH} onChange={(e) => { setExtremeArm(false); setSleepH(Number(e.target.value)); }} aria-valuetext={fmtHours(sleepH)} />
            <div className="row" style={{ justifyContent: 'space-between' }} aria-hidden>
              <span className="small muted">0 hours</span>
              <span className="small muted">6 hours</span>
              <span className="small muted">12 hours</span>
            </div>
            {(sleepH < 4 || sleepH > 11) && (
              <p className="error" role="alert">That is {fmtHours(sleepH)}. Check the slider before you log. If it is right, you will tap twice to log it. A wrong log can be undone after.</p>
            )}
            <button
              className="primary"
              style={{ marginTop: 10 }}
              disabled={sleepBusy}
              onClick={logSleep}
            >
              {sleepBusy ? 'Saving…' : extremeArm ? `Tap again to log ${fmtHours(sleepH)} of sleep` : `Log ${fmtHours(sleepH)} of sleep (+5 XP${met.has('mara') ? ', +5 from Mara' : ''})`}
            </button>
            {sleepMsg && <p className={sleepMsg.startsWith('Sleep log removed') || sleepMsg.startsWith('That is') ? 'error' : 'ok'} role={sleepMsg.startsWith('That is') ? 'alert' : 'status'}>{sleepMsg}</p>}
          </div>
        )}
        {recent.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <p className="small muted">Wrong night below? Delete it. Today's sleep is undone with the Undo button above instead. Only your 5 most recent nights show here.</p>
            {recent.map((s) => {
              const confirming = deleteId === s.id;
              const isToday = loggedToday([s]);
              return (
                <div key={s.id} className="row" style={{ margin: '4px 0' }}>
                  <span className="small" style={{ flex: '1 1 12rem' }}>
                    Night ending {new Date(String(s.date)).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}: {Number((s as { hours?: number }).hours ?? 0)} {Number((s as { hours?: number }).hours ?? 0) === 1 ? 'hour' : 'hours'}{isToday ? ' (today)' : ''}
                  </span>
                  {!isToday && (
                    <>
                      <button
                        type="button"
                        aria-label={confirming ? 'Tap again to delete this sleep entry' : 'Delete this sleep entry'}
                        onClick={() => {
                          if (!confirming) { setDeleteId(s.id); return; }
                          setDeleteId(null);
                          update((d) => {
                            const i = (d.sleep || []).findIndex((x) => x.id === s.id);
                            if (i < 0) return;
                            const removed = d.sleep[i] as { xpGain?: number; manaGain?: boolean };
                            d.sleep.splice(i, 1);
                            if (removed.xpGain) d.xp = Math.max(0, d.xp - removed.xpGain);
                            if (removed.manaGain) d.mana = Math.max(0, d.mana - 1);
                          });
                          setSleepMsg('Sleep entry deleted.');
                          toast('Sleep entry deleted.');
                        }}
                      >
                        {confirming ? 'Tap again to delete' : 'Delete'}
                      </button>
                      {confirming && <button type="button" onClick={() => setDeleteId(null)}>Keep it</button>}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </details>

      <div className="card">
        <details>
          <summary>Your sleep trend</summary>
          {points.length === 0 ? (
            <>
              <p className="muted">No sleep logged yet. Log last night and the trend shows up here after 2 entries.</p>
              <button className="primary" onClick={() => go('health', 'sleep', 'log-sleep')}>Log last night</button>
            </>
          ) : (
            <TrendChart points={points} unit="hours" />
          )}
          <p className="small muted">The full trend, with every metric, is in Progress, under Metrics.</p>
        </details>
        <button onClick={() => go('progress', undefined, 'progress-metrics')}>See Metrics in Progress</button>
      </div>

      <details className="card">
        <summary>Rest well</summary>
        <p>Keep a steady bedtime and wake time, even on rest days. A dark, cool room helps.</p>
        <p>A short walk and some stretching on a rest day beat doing nothing, and a hard workout the day after a bad night is better done easy, or skipped.</p>
        <p className="small muted">If sleep is a struggle most nights, or you snore heavily and wake up tired, tell Derek in a check-in. He can point you to the right next step.</p>
      </details>

      {/* Common issues (Derek, Dec 5, 2026): plain pointers for the
          usual reasons sleep gets missed. Starts closed, like every
          other section. No badge here. No diagnosing, no medical
          claims. */}
      <details className="card">
        <summary>Common issues, and what helps</summary>
        <ul>
          <li><strong>Cannot fall asleep.</strong> Keep the same bedtime and wake time every day, even on rest days. Wind down before bed, dim the lights, and keep the room dark and cool.</li>
          <li><strong>Waking in the night.</strong> Do not watch the clock. It only makes it worse. Keep the lights low, lie back down, and give sleep another try. If it keeps happening most nights, tell Derek in a check-in.</li>
          <li><strong>Early mornings or shift work.</strong> Keep the same sleep window when you can, even if it is not at night. A short nap early in the day can help, but a long late nap makes the next night harder.</li>
          <li><strong>Caffeine late in the day.</strong> Keep caffeine to the morning and early afternoon. An afternoon coffee can still be keeping you up at bedtime, even if you feel fine after it.</li>
          <li><strong>Screens late at night.</strong> Put the phone down 30 minutes before bed and charge it outside the bedroom if you can. A book or stretching winds you down better than scrolling.</li>
          <li><strong>Snoring or waking up tired.</strong> If you snore heavily and wake up tired most mornings, tell Derek in a check-in. He can point you to the right next step.</li>
        </ul>
      </details>
    </div>
  );
}
