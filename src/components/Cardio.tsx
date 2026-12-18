// Cardio, its own tab: education, the one log form, and the trend.
// Logging used to live in Workouts, in Progress, and as an education
// card in Nutrition. Now it lives here only. Workouts and Progress
// link here instead, so there is no double-log confusion.
//
// HIIT credit: the client logs ACTUAL minutes plus the intensity
// (Zone 2 or HIIT). High-intensity minutes count double in the weekly
// total automatically, so 20 hard minutes count as 40. Nobody has to
// do the doubling in their head any more.
import { useState } from 'react';
import type { Ctx } from '../App';
import { HIIT } from '../lib/data';
import { metCompanionIds, dayKeyOf, cardioCreditMinutes, lastLoggedLabel, loggedToday, awardBadges, todayDayKey, clampWorkoutDate, workoutDateIso, workoutDateRange, validateMinutes } from '../lib/store';
import { cardioThisWeek, cardioIsCoreForGoal } from '../lib/badges';
import AttentionBadge from './AttentionBadge';
import { metricSeries, TrendChart } from './Metrics';

export default function Cardio({ ctx }: { ctx: Ctx }) {
  const { doc, update, toast, go } = ctx;
  const [cardioMin, setCardioMin] = useState('');
  const [cardioZone, setCardioZone] = useState<'Zone 2' | 'HIIT'>('Zone 2');
  const [cardioDate, setCardioDate] = useState(() => todayDayKey());
  const [cardioMsg, setCardioMsg] = useState('');
  const [cardioBusy, setCardioBusy] = useState(false);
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
    const check = validateMinutes(cardioMin, 'cardioMinutes');
    const mins = check.value;
    if (!cardioMin || !check.ok || mins <= 0) {
      setCardioMsg(mins <= 0 && check.ok ? 'Enter your cardio minutes, 1 or more.' : check.reason);
      return;
    }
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
    const credited = cardioZone === 'HIIT' ? mins * 2 : mins;
    update((d) => {
      d.cardio.push({ id: `k${Date.now()}`, date: workoutDateIso(chosenDay), minutes: mins, zone: cardioZone });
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
      setCardioMsg(`Cardio logged for ${chosenDay}: ${mins} actual ${mins === 1 ? 'minute' : 'minutes'} (${cardioZone}) = ${credited} ${credited === 1 ? 'minute' : 'minutes'} toward that week. No XP or mana for a past day.`);
      toast(`Cardio logged for ${chosenDay}: ${mins} ${mins === 1 ? 'minute' : 'minutes'}${cardioZone === 'HIIT' ? ' HIIT, counts double' : ''}. No XP for a past day.`);
    } else {
      setCardioMsg(`Cardio logged: ${mins} actual ${mins === 1 ? 'minute' : 'minutes'} (${cardioZone}) = ${credited} ${credited === 1 ? 'minute' : 'minutes'} toward this week${earn ? ` (+10 XP${metCompanionIds(doc).has('sylva') ? ', +5 from Sylva' : ''}${manaGain ? ', +1 mana' : ', mana already full'})` : ' (already earned cardio XP today)'}.`);
      toast(`Cardio logged: ${mins} ${mins === 1 ? 'minute' : 'minutes'}${cardioZone === 'HIIT' ? ' HIIT, counts double' : ''}${earn ? `, +10 XP${manaGain ? ', +1 mana' : ''}` : ''}.`);
    }
    setCardioMin('');
  }

  return (
    <div>
      <details className="card">
        <summary>Cardio and Endurance</summary>
        <p>The best type of cardio is the one you stick to.</p>
        <p>Endurance is your engine: how long you can keep going without fading. Cardio builds it, and it shows up everywhere, on stairs, on hills, and keeping up with family.</p>
        <p>Why it matters: a stronger engine means daily life costs less effort. General information: regular easy cardio supports heart health, steadier energy through the day, better sleep, and easier recovery between strength days. You do not need to run. Brisk walking counts.</p>
        <p>Aim for 150 to 300 minutes a week of Zone 2, easy enough to talk.</p>
        <p>High intensity counts double: 20 minutes hard counts as 40. Log your actual minutes and pick the intensity, the app does the doubling.</p>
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
          <p>Target: 150 to 300 minutes a week in total. Short walks add up, ten minutes here and there still counts.</p>
        </details>
        <details>
          <summary>HIIT: short hard efforts, with rest between</summary>
          <p>HIIT is short hard efforts with easy rest between them. For example, 30 seconds hard, 90 seconds easy, repeat 4 to 6 times.</p>
          <p>During the hard part you should only manage a few words. During the easy part you should be able to talk in full sentences.</p>
          <p>Heart rate: hard efforts about 80 to 90 percent or more of your max heart rate, easy recovery back down toward Zone 2. Example, age 40: hard about 144 to 162 or more.</p>
          <p>When to use it: only on non-strength days, or after a strength workout, 1 to 2 times a week at most, never every day.</p>
          <p>Always warm up for 5 minutes and cool down for 5 minutes.</p>
          <p>One HIIT minute counts double toward your weekly cardio total, so 10 hard minutes count as 20. Log your actual minutes and pick HIIT, the app does the doubling.</p>
          <p>Stop if you feel sharp, new, or worsening pain, chest pain, or dizziness. See a doctor or physical therapist about it.</p>
          <p>If a move hurts your joints, swap to a joint-friendly option or back to Zone 2 cardio.</p>
          <h4>Examples</h4>
          <ul className="nut-examples">
            {HIIT.examples.map((e, i) => <li key={i}>{e}</li>)}
          </ul>
          <h4>Be careful with HIIT</h4>
          <ul className="nut-examples">
            {HIIT.precautions.map((e, i) => <li key={i}>{e}</li>)}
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
          <li>Start where you are. If 150 minutes a week is too much right now, build toward it a little at a time. Ten extra minutes a week is real progress.</li>
          <li>Use the talk test to stay in Zone 2: full sentences, easy breathing, effort about 4 or 5 out of 10.</li>
          <li>Short walks count. Three 10 minute walks build the same base as one 30 minute walk.</li>
          <li>HIIT comes later, on top of the base, 1 to 2 times a week at most. You never need it to build endurance.</li>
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
        <p><strong>{weekTotal} of 150 to 300 minutes this week.</strong> {cardioMilestone}.</p>
        <div className="progress-bar"><div style={{ width: `${Math.min(100, (weekTotal / 300) * 100)}%` }} /></div>
        <p className="small muted">Milestones at 150, then 200, then 300 minutes. Zone 2, easy enough to talk. High intensity counts double automatically: log your actual minutes and pick HIIT.</p>
        {lastLogged && <p className="small muted">{lastLogged}.</p>}
        <div className="row">
          <input inputMode="numeric" value={cardioMin} onChange={(e) => { setCardioMin(e.target.value); setCardioMsg(''); }} placeholder="Minutes" style={{ maxWidth: 140 }} aria-label="Cardio minutes" />
          <div className="row" role="group" aria-label="Cardio intensity">
            {(['Zone 2', 'HIIT'] as const).map((z) => (
              <button key={z} type="button" onClick={() => setCardioZone(z)} style={cardioZone === z ? { background: '#124571', color: '#fff' } : {}}>
                {z === 'HIIT' ? 'HIIT (counts double)' : 'Zone 2'}
              </button>
            ))}
          </div>
        </div>
        <p className="small muted">Log your actual minutes. {cardioZone === 'HIIT' ? 'HIIT counts double, so what you enter counts as twice as much toward the week.' : 'Zone 2 counts as logged.'}</p>
        <label htmlFor="cardio-date" style={{ margin: 0 }}>When did you do this cardio?</label>
        <input
          id="cardio-date"
          type="date"
          value={cardioDate}
          min={dateRange.min}
          max={dateRange.max}
          onChange={(e) => { setCardioDate(e.target.value); setCardioMsg(''); }}
          style={{ maxWidth: 170 }}
        />
        <p className="small muted" style={{ margin: 0 }}>Pick today, or up to 7 days ago if you forgot to log it. Minutes from a past day count toward that week, but XP and mana are for today only. XP means experience points, earned for showing up. Mana is the fuel for your spells in a boss round, and HP is the boss health bar those spells bring down.</p>
        <p className="small muted" style={{ margin: 0 }}>New to training? Log Zone 2. HIIT counts double and is meant for later, once your easy base is built and Derek says you are ready.</p>
        <button className="primary" disabled={cardioBusy} onClick={logCardio}>
          {cardioBusy ? 'Saving…' : isPastDay ? 'Log cardio (no XP, past day)' : `Log cardio (+10 XP${metCompanionIds(doc).has('sylva') ? ', +5 from Sylva' : ''})`}
        </button>
        {cardioMsg && <p className={cardioMsg.startsWith('Cardio logged') ? 'ok' : 'error'}>{cardioMsg}</p>}
        {recent.length > 0 && (
          <div style={{ marginTop: 10 }}>
            {recent.map((c) => {
              const credited = cardioCreditMinutes(c as { minutes?: unknown; zone?: unknown });
              return (
                <p key={c.id} className="small" style={{ margin: '2px 0' }}>
                  {new Date(String(c.date)).toLocaleDateString()}: {Number(c.minutes || 0)} min{(c as { zone?: string }).zone === 'HIIT' ? ` HIIT = ${credited} credited` : ''}
                </p>
              );
            })}
          </div>
        )}
      </details>

      <div className="card">
        <details>
          <summary>Your cardio trend</summary>
          {points.length === 0 ? (
            <p className="muted">No cardio logged yet. Log it above and the trend shows up here.</p>
          ) : (
            <>
              <p className="small">Last 7 days: {weekTotal} {weekTotal === 1 ? 'minute' : 'minutes'} of the 150 to 300 target.</p>
              <TrendChart points={points} unit="min" />
            </>
          )}
          <p className="small muted">The full trend, with every metric, is in Progress, under Metrics.</p>
        </details>
        <button onClick={() => go('progress')}>See Metrics in Progress</button>
      </div>

    </div>
  );
}
