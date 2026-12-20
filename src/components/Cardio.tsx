// Cardio, its own tab: education, the one log form, and the trend.
// Logging used to live in Workouts, in Progress, and as an education
// card in Nutrition. Now it lives here only. Workouts and Progress
// link here instead, so there is no double-log confusion.
//
// HIIT credit: the client logs ACTUAL total minutes plus, for HIIT,
// the hard interval minutes inside that total. Only the hard interval
// minutes count double. Warm-up, easy recovery, and cool-down count
// once, so a 20 minute session with 4 hard minutes credits 24, not 40.
// HIIT stays locked until hiitGateForDoc (lib/store) unlocks it.
import { useEffect, useState } from 'react';
import type { Ctx } from '../App';
import { HIIT } from '../lib/data';
import { metCompanionIds, dayKeyOf, cardioCreditMinutes, lastLoggedLabel, loggedToday, awardBadges, todayDayKey, clampWorkoutDate, workoutDateIso, workoutDateRange, validateMinutes, hiitGateForDoc, zone2TargetForDoc } from '../lib/store';
import { cardioThisWeek, cardioIsCoreForGoal } from '../lib/badges';
import AttentionBadge from './AttentionBadge';
import { metricSeries, TrendChart } from './Metrics';

export default function Cardio({ ctx }: { ctx: Ctx }) {
  const { doc, update, toast, go } = ctx;
  // Drafts survive switching Health sections (the form unmounts), so
  // typed work is not lost. Session only, cleared after a log.
  const draft = (() => {
    try { return JSON.parse(window.sessionStorage.getItem('al-quest-cardio-draft') || '{}') as { min?: string; interval?: string; zone?: 'Zone 2' | 'HIIT'; date?: string }; } catch { return {}; }
  })();
  const [cardioMin, setCardioMin] = useState(draft.min || '');
  const [intervalMin, setIntervalMin] = useState(draft.interval || '');
  const [cardioZone, setCardioZone] = useState<'Zone 2' | 'HIIT'>(draft.zone === 'HIIT' ? 'HIIT' : 'Zone 2');
  // HIIT gate and Zone 2 ramp come from lib/store: HIIT stays
  // locked until the gate unlocks it, and the weekly target ramps
  // up instead of presenting 150 to 300 on day one.
  const hiitGate = hiitGateForDoc(doc);
  const zone2Target = zone2TargetForDoc(doc);
  // A locked HIIT pick (for example from before a retake) logs as Zone 2.
  const effectiveZone: 'Zone 2' | 'HIIT' = cardioZone === 'HIIT' && hiitGate.unlocked ? 'HIIT' : 'Zone 2';
  const [cardioDate, setCardioDate] = useState(() => draft.date || todayDayKey());
  const [cardioMsg, setCardioMsg] = useState('');
  const [cardioBusy, setCardioBusy] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  // Over 3 hours in one log takes a second tap: 300 typed for 30
  // would otherwise fill the weekly target and earn badges.
  const [longArm, setLongArm] = useState(false);
  useEffect(() => {
    try { window.sessionStorage.setItem('al-quest-cardio-draft', JSON.stringify({ min: cardioMin, interval: intervalMin, zone: cardioZone, date: cardioDate })); } catch { /* draft only */ }
  }, [cardioMin, intervalMin, cardioZone, cardioDate]);
  // Backdate preview, clamped to the same 7-day window as workouts.
  // Local today by default, never a future or older date.
  const dateRange = workoutDateRange();
  const pickedDay = clampWorkoutDate(cardioDate);
  const isPastDay = pickedDay !== todayDayKey();

  const weekTotal = cardioThisWeek(doc);
  const cardioMilestone =
    weekTotal >= 300 ? '300 minute milestone done'
    : weekTotal >= 200 ? '200 done, next is 300'
    : weekTotal >= 150 ? '150 done, next is 200'
    : 'Next milestone is 150';
  const points = metricSeries(doc, 'cardio');
  const recent = [...(doc.cardio || [])].reverse().slice(0, 5);
  const lastLogged = lastLoggedLabel(doc.cardio);

  function logCardio() {
    if (cardioBusy) return;
    if (!cardioDate) {
      setCardioMsg('Pick the date you did this cardio. Today is fine for today.');
      return;
    }
    const check = validateMinutes(cardioMin, 'cardioMinutes');
    const mins = check.value;
    if (!cardioMin.trim() || !check.ok || mins <= 0 || !Number.isInteger(mins)) {
      setCardioMsg(!check.ok ? check.reason : 'Enter whole cardio minutes, from 1 to 600. For example, 20 for a 20 minute walk.');
      return;
    }
    // HIIT: hard interval minutes are required and cannot pass the
    // total. Only those minutes count double.
    let interval = 0;
    if (effectiveZone === 'HIIT') {
      const icheck = validateMinutes(intervalMin, 'cardioMinutes');
      interval = icheck.value;
      if (!intervalMin.trim() || !icheck.ok || interval <= 0 || !Number.isInteger(interval)) {
        setCardioMsg('Enter whole hard interval minutes, 1 or more, inside your total. Only the hard minutes count double.');
        return;
      }
      if (interval > mins) {
        setCardioMsg('Hard interval minutes cannot be more than your total minutes. Check both numbers.');
        return;
      }
    }
    if (mins > 180 && !longArm) {
      setLongArm(true);
      setCardioMsg(`That is ${mins} minutes, over 3 hours in one log. Check the number. If it is right, tap Log cardio again.`);
      return;
    }
    setLongArm(false);
    setCardioBusy(true);
    window.setTimeout(() => setCardioBusy(false), 700);
    // Minutes always count toward that week's total. XP and mana are
    // for today only, once a day: a backdated entry earns neither, so
    // logging a past day cannot farm XP, mana, or boss attacks. The
    // day key is compared, not just "today", so the first-log check
    // follows the picked day. Entries are stamped at midday UTC on
    // the picked day (same as workouts), so the weekly total, recent
    // list, and trend land on the right day.
    const chosenDay = clampWorkoutDate(cardioDate);
    const isToday = chosenDay === todayDayKey();
    const firstThatDay = !(doc.cardio || []).some((e) => dayKeyOf(e.date) === chosenDay);
    const earn = isToday && firstThatDay;
    const manaGain = earn && doc.mana < 10;
    const credited = effectiveZone === 'HIIT' ? mins + interval : mins;
    update((d) => {
      d.cardio.push({ id: `k${Date.now()}`, date: workoutDateIso(chosenDay), minutes: mins, zone: effectiveZone, xpGain: earn ? (metCompanionIds(doc).has('sylva') ? 15 : 10) : 0, manaGain, ...(effectiveZone === 'HIIT' ? { intervalMinutes: interval } : {}) });
      if (earn) d.xp += metCompanionIds(doc).has('sylva') ? 15 : 10;
      // First cardio log of the day also adds +1 mana, one attack in
      // Combat. Logging again today adds minutes, not mana, and a
      // past day adds minutes only.
      if (manaGain) d.mana = Math.min(10, d.mana + 1);
      // Badges fire when the cardio happens, not on the next workout:
      // the 150-minute week badge is earned here.
      awardBadges(d);
    });
    if (!isToday) {
      setCardioMsg(`Cardio logged for ${chosenDay}: ${mins} actual ${mins === 1 ? 'minute' : 'minutes'} (${effectiveZone}${effectiveZone === 'HIIT' ? `, ${interval} hard` : ''}) = ${credited} ${credited === 1 ? 'minute' : 'minutes'} toward that week. No XP or mana for a past day.`);
      toast(`Cardio logged for ${chosenDay}: ${mins} ${mins === 1 ? 'minute' : 'minutes'}${effectiveZone === 'HIIT' ? ` HIIT, ${interval} hard minutes count double` : ''}. No XP for a past day.`);
    } else {
      setCardioMsg(`Cardio logged: ${mins} actual ${mins === 1 ? 'minute' : 'minutes'} (${effectiveZone}${effectiveZone === 'HIIT' ? `, ${interval} hard` : ''}) = ${credited} ${credited === 1 ? 'minute' : 'minutes'} toward this week${earn ? ` (+10 XP${metCompanionIds(doc).has('sylva') ? ', +5 from Sylva' : ''}${manaGain ? ', +1 mana' : ', mana already full'})` : ' (already earned cardio XP today)'}.`);
      toast(`Cardio logged: ${mins} ${mins === 1 ? 'minute' : 'minutes'}${effectiveZone === 'HIIT' ? ` HIIT, ${interval} hard minutes count double` : ''}.`);
    }
    setCardioMin('');
    setIntervalMin('');
  }

  return (
    <div>
      <div className="card">
        <p style={{ margin: 0 }}><strong>Did some cardio?</strong> Log the minutes. Brisk walking counts. The reading cards below are optional, and Zone 2 just means easy enough to talk in full sentences.</p>
        <button className="primary" style={{ marginTop: 10 }} onClick={() => go('health', 'cardio', 'log-cardio')}>Log cardio</button>
      </div>
      <details className="card">
        <summary>Cardio and Endurance</summary>
        <p>The best type of cardio is the one you stick to.</p>
        <p>Endurance is your engine: how long you can keep going without fading. Cardio builds it, and it shows up everywhere, on stairs, on hills, and keeping up with family.</p>
        <p>Why it matters: a stronger engine means daily life costs less effort. General information: regular easy cardio supports heart health, steadier energy through the day, better sleep, and easier recovery between strength days. You do not need to run. Brisk walking counts.</p>
        <p>{zone2Target.line} The long-term range is 150 to 300 minutes a week of Zone 2, easy enough to talk in full sentences. You build toward it a little at a time, you do not start there.</p>
        <p>HIIT is locked until your base is built and Derek clears it. When it unlocks, only the hard interval minutes count double. Warm-up, easy recovery, and cool-down count once.</p>
        <p>{hiitGate.line}</p>
      </details>

      <details className="card">
        <summary>What is Zone 2, and what is HIIT?</summary>
        <details>
          <summary>Zone 2: steady, easy effort</summary>
          <p>Zone 2 is steady cardio at an easy effort. You can talk in full sentences the whole time, and breathing through your nose still works.</p>
          <p>Brisk walking, easy cycling, and easy swimming all count.</p>
          <p>How to find it: use the talk test first. If you can talk in full sentences, you are in Zone 2.</p>
          <p>If you can only get out a few words, you are going too hard for Zone 2, slow down.</p>
          <p>Effort is about 4 or 5 out of 10. Heart rate is only a rough guide.</p>
          <p>Heart rate: about 60 to 70 percent of your max heart rate (220 minus your age). Example, age 40: about 108 to 126 beats per minute.</p>
          <p>Max heart rate is a rough estimate, not exact. It is different for everyone, and a watch or monitor reading can be off.</p>
          <p>If the number and the talk test disagree, trust the talk test. If you do not have a watch, use the talk test instead.</p>
          <p>{zone2Target.line} Short walks add up, ten minutes here and there still counts.</p>
          <p>If you take a heart rate medicine like a beta blocker, your heart rate will read lower than the chart. Trust the talk test and effort, not the number.</p>
        </details>
        <details>
          <summary>HIIT: short hard efforts, with rest between</summary>
          <p>HIIT is short hard efforts with easy rest between them. For example, 30 seconds hard, 90 seconds easy, repeat 4 to 6 times.</p>
          <p>During the hard part you should only manage a few words. During the easy part you should be able to talk in full sentences.</p>
          <p>Use the talk test, not a heart rate number, to judge the hard part: only a few words at a time. If you take a heart rate medicine like a beta blocker, heart rate targets do not fit you, so the talk test is the guide. Easy recovery should let you talk in full sentences again.</p>
          <p>{hiitGate.line}</p>
          <p>When to use it: only on non-strength days, or after a strength workout, 1 to 2 times a week at most, never every day.</p>
          <p>Always warm up for 5 minutes and cool down for 5 minutes.</p>
          <p>Only the hard interval minutes count double toward your weekly total. A 20 minute session with 4 hard minutes credits 24 minutes, because the warm-up, easy recovery, and cool-down count once. Log your total minutes and your hard interval minutes, the app does the math.</p>
          <p>Stop if you feel sharp, new, or worsening pain, chest pain, or dizziness. See a doctor or physical therapist about it.</p>
          <p>If a move hurts your joints, swap to a joint-friendly option or back to Zone 2 cardio.</p>
          <h4>Examples</h4>
          <ul className="nut-examples">
            {HIIT.examples.map((e, i) => <li key={i}>{e.replace(/repeat \d+ to \d+ times/g, 'repeat 4 to 6 times')}</li>)}
          </ul>
          <h4>Be careful with HIIT</h4>
          <ul className="nut-examples">
            {HIIT.precautions.map((e, i) => <li key={i}>{e}</li>)}
            <li>Beta blockers and some other heart rate medicines lower your heart rate. Use the talk test, not a heart rate target.</li>
            <li>Start at 4 repeats. Work toward 6 only when the easy parts feel easy again.</li>
          </ul>
        </details>
      </details>

      {/* Endurance (Derek, Dec 18, 2026): name the endurance half
          explicitly, aerobic base plus daily life. Existing Zone 2
          and HIIT guidance above stays as the how. */}
      <details className="card">
        <summary>Building your endurance base</summary>
        <p>Endurance builds from the bottom up. Zone 2 minutes are the base, and the base is what everything else stands on.</p>
        <ul>
          <li>Start where you are. {zone2Target.line} Ten extra minutes a week is real progress.</li>
          <li>Use the talk test to stay in Zone 2: full sentences, easy breathing, effort about 4 or 5 out of 10.</li>
          <li>Short walks count. Three 10 minute walks build the same base as one 30 minute walk.</li>
          <li>HIIT comes later, on top of the base, 1 to 2 times a week at most, and only once it unlocks for you. You never need it to build endurance.</li>
        </ul>
        <p>The sign it is working: the same walk feels easier, hills flatten out, and you recover faster after effort.</p>
      </details>

      <details className="card">
        <summary>Endurance for daily life</summary>
        <p>Aerobic endurance is not just exercise. It is the energy to live your day without running out.</p>
        <ul>
          <li>Stairs and hills: a bigger base means less huffing at the top.</li>
          <li>Carrying: groceries, laundry, and yard work take less out of you when your engine is bigger.</li>
          <li>Keeping up with family: walks, outings, and playing with grandkids should not need a rest stop every few minutes.</li>
          <li>Long days: endurance is what is left in the tank at 6pm, not just what you can do at 9am.</li>
        </ul>
        <p>Muscular endurance is the strength half, in Strength and Power in Health. The two together are what keeping up actually takes.</p>
        <button onClick={() => go('health', 'strength')}>See Strength and Power</button>
      </details>

      {/* Common issues (Derek, Dec 5, 2026): plain pointers for the
          usual reasons the weekly cardio total gets missed. Starts
          closed, like every other section. No badge here. */}
      <details className="card">
        <summary>Common issues, and what helps</summary>
        <ul>
          <li><strong>No time.</strong> Split the minutes across the day. Three 10 minute walks count the same as one 30 minute walk. Put one walk after a meal and the total adds up fast.</li>
          <li><strong>Boredom.</strong> Change the activity, not the plan. Walk somewhere different, cycle instead of walking, or walk with someone. Music or a podcast helps, the minutes still count.</li>
          <li><strong>Knees or joints hurt.</strong> Pick low impact options like walking, easy cycling, or swimming. Go easy enough to talk. Stop if you feel sharp, new, or worsening pain, and tell Derek in a check-in.</li>
          <li><strong>Not seeing progress.</strong> Cardio fitness builds slowly, over weeks, not days. Keep the weekly total steady and strength first. If the total keeps slipping, tell Derek in a check-in and he can adjust the plan.</li>
          <li><strong>HIIT feels too hard.</strong> You do not need HIIT. Zone 2 walking counts toward the same total. If you want HIIT later, start with one short session, 1 to 2 times a week at most, and build up slowly.</li>
          <li><strong>Bad weather, or no equipment.</strong> Walk indoors, use stairs, or march in place at home. Ten minutes still counts, and a short walk beats skipping the day.</li>
        </ul>
      </details>

      {/* Collapse (Derek, Nov 28, 2026): the log form starts closed,
          with a badge when no cardio is logged today. */}
      {/* Goal-aware (Derek, Nov 28, 2026): the cardio badge only
          fires for Improve cardio / Build endurance, or when no goal
          is set. */}
      <details className="card" id="log-cardio">
        <summary>Log cardio {cardioIsCoreForGoal(doc) && !loggedToday(doc.cardio) && <AttentionBadge />}</summary>
        <p><strong>{weekTotal} of {zone2Target.minutes} minutes in the last 7 days.</strong> {weekTotal >= zone2Target.minutes ? 'Current target done. Keep it steady, the target steps up a little at a time toward 150 to 300.' : zone2Target.line}</p>
        <div className="progress-bar" role="progressbar" aria-label="Cardio minutes in the last 7 days" aria-valuemin={0} aria-valuemax={zone2Target.minutes} aria-valuenow={Math.min(weekTotal, zone2Target.minutes)} aria-valuetext={`${weekTotal} of ${zone2Target.minutes} minutes in the last 7 days`}><div style={{ width: `${Math.min(100, (weekTotal / Math.max(1, zone2Target.minutes)) * 100)}%` }} /></div>
        <p className="small muted">Long-term milestones at 150, then 200, then 300 minutes. {cardioMilestone}. Your current target is {zone2Target.minutes} minutes. Zone 2 means easy enough to talk in full sentences.</p>
        <p className="small muted">{hiitGate.line}</p>
        {lastLogged && <p className="small muted">{lastLogged}.</p>}
        <label htmlFor="cardio-minutes">Total minutes you did</label>
        <div className="row">
          <input id="cardio-minutes" inputMode="numeric" min={1} max={600} maxLength={3} value={cardioMin} onChange={(e) => { setCardioMin(e.target.value); setCardioMsg(''); setLongArm(false); }} placeholder="e.g. 20" style={{ maxWidth: 140 }} aria-label="Cardio minutes" />
          <div className="row" role="group" aria-label="Cardio intensity">
            {(['Zone 2', 'HIIT'] as const).map((z) => {
              const locked = z === 'HIIT' && !hiitGate.unlocked;
              return (
                <button
                  key={z}
                  type="button"
                  disabled={locked}
                  aria-disabled={locked}
                  aria-pressed={effectiveZone === z}
                  title={locked ? hiitGate.line : undefined}
                  onClick={() => { if (!locked) setCardioZone(z); }}
                  style={{ flex: '1 1 8rem', minWidth: 0, ...(effectiveZone === z ? { background: '#124571', color: '#fff' } : locked ? { opacity: 0.55 } : {}) }}
                >
                  {z === 'HIIT' ? (locked ? 'HIIT (locked)' : 'HIIT') : 'Zone 2 (easy)'}
                </button>
              );
            })}
          </div>
        </div>
        {effectiveZone === 'HIIT' && (
          <div>
            <label htmlFor="cardio-interval">Hard interval minutes, inside that total</label>
            <input id="cardio-interval" inputMode="numeric" min={1} max={600} maxLength={3} value={intervalMin} onChange={(e) => { setIntervalMin(e.target.value); setCardioMsg(''); }} placeholder="e.g. 4" style={{ maxWidth: 190 }} aria-label="Hard interval minutes" />
          </div>
        )}
        <p className="small muted">Log your actual total minutes. {effectiveZone === 'HIIT' ? 'Also log the hard interval minutes inside that total. Only the hard minutes count double, so a 20 minute session with 4 hard minutes credits 24. Warm-up, easy recovery, and cool-down count once.' : 'Zone 2 counts as logged.'}</p>
        {!hiitGate.unlocked && <p className="small muted">HIIT is locked for now, so Zone 2 is the pick. {hiitGate.line}</p>}
        <label htmlFor="cardio-date" style={{ margin: 0 }}>When did you do this cardio?</label>
        <input
          id="cardio-date"
          type="date"
          value={cardioDate}
          min={dateRange.min}
          max={dateRange.max}
          onChange={(e) => { setCardioDate(e.target.value ? clampWorkoutDate(e.target.value) : ''); setCardioMsg(''); }}
          style={{ maxWidth: 170 }}
        />
        <p className="small muted" style={{ margin: 0 }}>Pick today, or up to 7 days ago if you forgot to log it. Minutes from a past day count toward that week, but XP and mana are for today only. XP means experience points, earned for showing up. Mana is the fuel for your spells in a boss round, and HP is the boss health bar those spells bring down.</p>
        <p className="small muted" style={{ margin: 0 }}>{hiitGate.unlocked ? 'HIIT is unlocked for you. Keep it to 1 to 2 times a week at most, 4 to 6 repeats, and log the hard minutes honestly.' : 'New to training? Log Zone 2. HIIT unlocks later, once your easy base is built and Derek clears it.'}</p>
        <button className="primary" disabled={cardioBusy} onClick={logCardio}>
          {cardioBusy ? 'Saving…' : longArm ? 'Tap again to log this long cardio' : isPastDay ? 'Log cardio (no XP, past day)' : `Log cardio (+10 XP${metCompanionIds(doc).has('sylva') ? ', +5 from Sylva' : ''})`}
        </button>
        {cardioMsg && <p className={cardioMsg.startsWith('Cardio logged') ? 'ok' : 'error'} role={cardioMsg.startsWith('Cardio logged') ? 'status' : 'alert'}>{cardioMsg}</p>}
        {recent.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <p className="small muted">Wrong entry? Delete it here, then log it again with the right minutes. Only your 5 most recent entries show here. For an older wrong entry, tell Derek in a check-in.</p>
            {recent.map((c) => {
              const interval = Number((c as { intervalMinutes?: unknown }).intervalMinutes || 0);
              const credited = (c as { zone?: string }).zone === 'HIIT' && interval > 0
                ? Number(c.minutes || 0) + Math.min(interval, Number(c.minutes || 0))
                : cardioCreditMinutes(c as { minutes?: unknown; zone?: unknown });
              const confirming = deleteId === c.id;
              return (
                <div key={c.id} className="row" style={{ margin: '4px 0' }}>
                  <span className="small" style={{ flex: '1 1 12rem' }}>
                    {new Date(String(c.date)).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}: {Number(c.minutes || 0)} min{(c as { zone?: string }).zone === 'HIIT' ? ` HIIT${interval > 0 ? ` (${interval} hard)` : ''} = ${credited} credited` : ''}
                  </span>
                  <button
                    type="button"
                    aria-label={confirming ? 'Tap again to delete this cardio entry' : 'Delete this cardio entry'}
                    onClick={() => {
                      if (!confirming) { setDeleteId(c.id); return; }
                      setDeleteId(null);
                      update((d) => {
                        const i = (d.cardio || []).findIndex((x) => x.id === c.id);
                        if (i < 0) return;
                        const removed = d.cardio[i] as { xpGain?: number; manaGain?: boolean };
                        d.cardio.splice(i, 1);
                        if (removed.xpGain) d.xp = Math.max(0, d.xp - removed.xpGain);
                        if (removed.manaGain) d.mana = Math.max(0, d.mana - 1);
                      });
                      setCardioMsg('Cardio entry deleted. Log it again above if the minutes were wrong.');
                      toast('Cardio entry deleted.');
                    }}
                  >
                    {confirming ? 'Tap again to delete' : 'Delete'}
                  </button>
                  {confirming && <button type="button" onClick={() => setDeleteId(null)}>Keep it</button>}
                </div>
              );
            })}
          </div>
        )}
      </details>

      <div className="card">
        <details>
          <summary>Your cardio trend</summary>
          {points.length === 0 ? (
            <>
              <p className="muted">No cardio logged yet. Log your first minutes and the trend shows up here after 2 entries.</p>
              <button className="primary" onClick={() => go('health', 'cardio', 'log-cardio')}>Log my first cardio</button>
            </>
          ) : (
            <>
              <p className="small">Last 7 days: {weekTotal} {weekTotal === 1 ? 'minute' : 'minutes'} of your current {zone2Target.minutes} minute target. {zone2Target.line}</p>
              <TrendChart points={points} unit="min" />
            </>
          )}
          <p className="small muted">The full trend, with every metric, is in Progress, under Metrics.</p>
        </details>
        <button onClick={() => go('progress', undefined, 'progress-metrics')}>See Metrics in Progress</button>
      </div>

    </div>
  );
}
