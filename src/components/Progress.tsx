import { useEffect, useState } from 'react';
import type { Ctx } from '../App';
import * as api from '../lib/api';
import Metrics, { metricSeries, TrendChart } from './Metrics';
import Community from './Community';
import { GOAL_TYPES, BADGES } from '../lib/data';
import { stretchForWeek, nextRetestWeek, nextBossWeek, nextRetestLabel, nextBossLabel } from '../lib/yearPlan';
import { assessmentApproved, levelForXp, titleForLevel, daysInMonthSet, streakDaysForDoc, currentWeekForDoc, cardioCreditedSum, latestWorkout, assessmentPending, lastSleepLabel, weekLabelForDoc, truePrs, zone2TargetForDoc } from '../lib/store';
import { retestDue, weighInDue, mainGoalType } from '../lib/badges';
import { autoMood } from '../lib/mood';
import AttentionBadge from './AttentionBadge';
import GuardianAvatar from './GuardianAvatar';
import AvatarBars from './AvatarBars';
import BackToTop from './BackToTop';
import { readDraft, writeDraft } from '../lib/drafts';

// The full badge list lives in ./Badges.tsx now, shown on the Gear tab,
// so this tab only shows the count and a link there. Unlock logic in
// store.ts is untouched.
export default function Progress({ ctx }: { ctx: Ctx }) {
  const { doc, update, toast, go } = ctx;
  // Old accounts saved before a field existed have it as undefined.
  // App normalizes on load, but never crash this tab on a missing list.
  const workouts = doc.workouts || [];
  const cardioArr = doc.cardio || [];
  const checkins = doc.checkins || [];
  const sleepArr = doc.sleep || [];
  const prs = truePrs(doc);
  const measurements = doc.measurements || [];
  const badges = doc.badges || [];
  const goals = doc.goals || [];
  const progressPhotos = doc.progressPhotos || [];
  const retests = doc.retests || [];
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoNote, setPhotoNote] = useState(() => readDraft<string>('al-quest-photo-note-draft') || '');
  const [viewPhotoKey, setViewPhotoKey] = useState('');
  const [confirmDeletePhotoKey, setConfirmDeletePhotoKey] = useState('');
  const [deletingPhotoKey, setDeletingPhotoKey] = useState('');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoMsg, setPhotoMsg] = useState('');
  const [photoError, setPhotoError] = useState('');
  // History (Derek, Nov 25, 2026): latest PR and latest photo stay
  // visible, the full history hides behind Show more.
  const [showAllPrs, setShowAllPrs] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    api.fetchUploadsAvailable().then((v) => { if (live) setStorageAvailable(v); }).catch(() => { if (live) setStorageAvailable(false); });
    return () => { live = false; };
  }, []);
  const [showAllPhotos, setShowAllPhotos] = useState(false);
  useEffect(() => {
    writeDraft('al-quest-photo-note-draft', photoNote || null);
  }, [photoNote]);

  const level = levelForXp(doc.xp);
  // Streak is worked out from the dates of workouts and check-ins, so it
  // can never sit at 0 forever the way the stored field did.
  const streak = streakDaysForDoc(doc);
  const cardioTotal = cardioCreditedSum(cardioArr);
  // Where you are: the absolute week first, then the stretch context.
  const yearWeek = currentWeekForDoc(doc);
  const { stretch: yearStretch } = stretchForWeek(yearWeek);
  const yearDoneRetests = new Set(retests.map((r) => (r as { week?: number }).week || 0));
  const yearNextRetest = nextRetestWeek(yearWeek, yearDoneRetests);
  const yearBeatenBossWeeks = new Set(
    Object.entries(doc.bossHp || {}).filter(([, hp]) => hp <= 0).map(([id]) => Number(id.replace('boss-week-', ''))),
  );
  const yearNextBoss = nextBossWeek(yearWeek, yearBeatenBossWeeks);
  const yearWaists = measurements.map((m) => Number((m as { waist?: string }).waist || 0)).filter((w) => w > 0);
  const yearWaistChange = yearWaists.length >= 2 ? yearWaists[yearWaists.length - 1] - yearWaists[0] : null;
  const workoutsThisWeek = workouts.filter((w) => {
    const age = Date.now() - new Date(String(w.date)).getTime();
    return age >= 0 && age < 7 * 24 * 60 * 60 * 1000;
  }).length;
  // Latest workout by DATE, not insertion order: a backdated workout
  // logged later must not hide a newer one.
  const last = latestWorkout(doc) as { title?: string; date?: string } | undefined;
  // What changed since last week: this week vs the week before.
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const nowMs = Date.now();
  const inRange = (arr: { date?: string }[], from: number, to: number) => arr.filter((x) => { const t = new Date(String(x.date)).getTime(); return t >= from && t < to; });
  const workoutsThisWk = inRange(workouts, nowMs - weekMs, nowMs).length;
  const workoutsLastWk = inRange(workouts, nowMs - 2 * weekMs, nowMs - weekMs).length;
  const cardioThisWk = cardioCreditedSum(cardioArr, nowMs - weekMs);
  const cardioLastWk = cardioCreditedSum(inRange(cardioArr, nowMs - 2 * weekMs, nowMs - weekMs) as never);
  const weighIns = measurements.filter((m) => (m as { kind?: string }).kind === 'weigh-in');
  const lastWeigh = weighIns.length ? Number((weighIns[weighIns.length - 1] as { weight?: number }).weight || 0) : null;
  const prevWeigh = weighIns.length >= 2 ? Number((weighIns[weighIns.length - 2] as { weight?: number }).weight || 0) : null;
  const waistVals = measurements.map((m) => Number((m as { waist?: string }).waist || 0)).filter((w) => w > 0);
  const lastWaist = waistVals.length ? waistVals[waistVals.length - 1] : null;
  const prevWaist = waistVals.length >= 2 ? waistVals[waistVals.length - 2] : null;
  const fmtDelta = (d: number, unit: string) => `${d > 0 ? '+' : ''}${d} ${unit}`;
  const changedParts: string[] = [
    `Workouts: ${workoutsThisWk} in the last 7 days, ${workoutsLastWk} in the 7 days before`,
    `Cardio: ${cardioThisWk} min in the last 7 days, ${cardioLastWk} in the 7 days before`,
  ];
  if (lastWeigh !== null && prevWeigh !== null && lastWeigh > 0 && prevWeigh > 0) changedParts.push(`Weight: ${fmtDelta(Math.round((lastWeigh - prevWeigh) * 10) / 10, 'lb')} since your last weigh-in`);
  if (lastWaist !== null && prevWaist !== null) changedParts.push(`Waist: ${fmtDelta(Math.round((lastWaist - prevWaist) * 10) / 10, 'inches')} since your last measurement`);
  changedParts.push(`Streak: ${streak} ${streak === 1 ? 'day' : 'days'}`);
  const lastSleep = sleepArr[sleepArr.length - 1] as { date?: string; hours?: number } | undefined;
  // Latest PR by DATE, not insertion order: a backdated PR logged
  // later must not hide a newer one. Ties keep the last inserted.
  const latestPr = prs.length ? prs.reduce((best, p) => (String(p.date || '').slice(0, 10) >= String(best.date || '').slice(0, 10) ? p : best), prs[0]) : undefined;
  const latestMeasure = [...measurements].reverse()[0] as { waist?: string; weight?: number } | undefined;

  // Simple month calendar: trained days this month. Only entries from
  // this month light up: a workout on the 15th last month must not light
  // up the 15th now.
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const trained = daysInMonthSet(workouts, now.getFullYear(), now.getMonth());
  const restDays = daysInMonthSet(
    doc.quests.filter((q) => (q as { kind?: string }).kind === 'rest-day'),
    now.getFullYear(),
    now.getMonth(),
  );
  const activeDays = new Set([
    ...workouts.map((w) => new Date(String(w.date)).toDateString()),
    ...checkins.map((w) => new Date(String(w.date)).toDateString()),
    ...(doc.quests || [])
      .filter((q) => (q as { kind?: string }).kind === 'rest-day')
      .map((w) => new Date(String(w.date)).toDateString()),
  ]);

  // Your charts (Dec 17, 2026): weight and strength up front instead
  // of buried one metric at a time inside Metrics. Same series and
  // chart Metrics uses, so the numbers can never disagree. Strength
  // charts the lift with the most personal records, and only when
  // that lift has at least 2: a line through one point, or through
  // mixed lifts, would lie. Until then the second chart is workouts
  // per week for the last 8 weeks, which the log always supports.
  const weightPoints = metricSeries(doc, 'weight');
  const prCountByLift = new Map<string, number>();
  for (const p of prs) prCountByLift.set(p.exercise, (prCountByLift.get(p.exercise) || 0) + 1);
  const chartLift = [...prCountByLift.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1])[0]?.[0];
  const strengthPoints = chartLift ? metricSeries(doc, 'strength', chartLift) : [];
  const workoutsPerWeek = Array.from({ length: 8 }, (_, i) => {
    const end = nowMs - (7 - i) * weekMs;
    const start = end - weekMs;
    return {
      label: new Date(start).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }),
      count: workouts.filter((w) => {
        const t = new Date(String(w.date)).getTime();
        return t >= start && t < end;
      }).length,
    };
  });
  const maxPerWeek = Math.max(1, ...workoutsPerWeek.map((w) => w.count));

  return (
    <div>
      {/* Avatar visible (Derek, Dec 1, 2026): the guardian stays
          visible at the top of Progress even when every section is
          collapsed, same small card as on Today. */}
      <div className="card gold-frame">
        <GuardianAvatar guardian={doc.guardian} backItemAllowed={assessmentApproved(doc)} level={level} size="large" face={autoMood(doc)?.face} label={`${doc.guardian ? `${doc.guardian.name} the ${doc.guardian.classId}` : 'Your guardian'} · Level ${level} ${titleForLevel(level)} · ${doc.xp} XP`} />
        <AvatarBars doc={doc} />
      </div>
      {/* Collapse (Derek, Nov 28, 2026): the hero summary starts
          closed, with a badge when the assessment is waiting for
          Derek or a retest is due. */}
      <details className="card">
        <summary>Your progress so far {(assessmentPending(doc) || retestDue(doc)) && <AttentionBadge />}</summary>
        <p>Streak {streak} {streak === 1 ? 'day' : 'days'}</p>
        <p className="small muted">A streak day is a day with a workout, a check-in, or a logged rest day. On a planned rest day, log the rest day in Train (a check-in works too) and the streak keeps going. Rest is part of the plan, not a missed day. Check-in streak bonuses still need actual check-ins.</p>
        <p>{weekLabelForDoc(doc)} · {yearStretch.stretchLabel}: {yearStretch.name} · {yearStretch.goal}</p>
        <p className="small">{nextRetestLabel(yearNextRetest)} {nextBossLabel(yearNextBoss)}</p>
        <p>Workouts in the last 7 days: {workoutsThisWeek} · Cardio logged in total: {cardioTotal} min · Check-ins: {checkins.length}</p>
        <p className="small"><strong>What changed:</strong> {changedParts.join(' · ')}.</p>
        <p className="small muted">Results so far: {prs.length} personal record{prs.length === 1 ? '' : 's'} · {cardioTotal.toLocaleString()} cardio minutes total{yearWaistChange !== null ? ` · Waist ${yearWaistChange > 0 ? '+' : ''}${yearWaistChange} inches since your first measurement` : ''} · {badges.length} {badges.length === 1 ? 'badge' : 'badges'} · {workouts.length} {workouts.length === 1 ? 'workout' : 'workouts'} total</p>
        {last && <p className="muted small">Last workout: {last.title} on {new Date(String(last.date)).toLocaleDateString()}.</p>}
      </details>

      <details className="card">
        <summary>This month: {now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</summary>
        <div className="row" style={{ gap: 4 }} role="group" aria-label={`${now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })} calendar. Navy days are days you trained, green days are active rest days.`}>
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const monthName = now.toLocaleDateString(undefined, { month: 'long' });
            const state = trained.has(day) && restDays.has(day)
              ? 'trained and active rest'
              : trained.has(day)
                ? 'trained'
                : restDays.has(day)
                  ? 'active rest day'
                  : day > now.getDate()
                    ? 'still to come'
                    : 'no workout logged';
            return (
            <span
              key={day}
              role="img"
              aria-label={`${monthName} ${day}: ${state}${day === now.getDate() ? ' (today)' : ''}`}
              aria-current={day === now.getDate() ? 'date' : undefined}
              style={{
                width: 28, height: 28, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                borderRadius: 8,
                background: trained.has(day) && restDays.has(day) ? 'linear-gradient(135deg, #124571 50%, #1e7a46 50%)' : trained.has(day) ? '#124571' : restDays.has(day) ? '#1e7a46' : '#eef5fb',
                color: trained.has(day) || restDays.has(day) ? '#fff' : '#124571',
                fontSize: '0.75rem',
                outline: day === now.getDate() ? '2px solid #c9a227' : undefined,
                outlineOffset: day === now.getDate() ? 1 : undefined,
              }}
            >
              <span aria-hidden="true">{day}</span>
            </span>
            );
          })}
        </div>
        <p className="small muted">Navy days are days you trained, green days are active rest days, and a half-navy, half-green day is both. The gold ring is today. {activeDays.size} active {activeDays.size === 1 ? 'day' : 'days'} logged all time, workouts, check-ins, and rest days together.</p>
      </details>

      <details className="card">
        <summary>Progress by goal</summary>
        {goals.length === 0 && (
          <div>
            <p className="muted">No goals yet. Pick one in the assessment or on Today, and your progress toward it shows here.</p>
            <button className="primary" onClick={() => go('today')}>Go to Today</button>
          </div>
        )}
        {goals.map((g, i) => {
          const info = GOAL_TYPES.find((x) => x.id === g.type);
          return (
            <details key={i}>
              <summary>{g.label}</summary>
              <p>Started: {new Date(g.started).toLocaleDateString()}. Why: {g.why || 'not written yet'}.</p>
              <p><strong>What counts:</strong> {info?.measures || 'Workouts, cardio, check-ins, and sleep.'}</p>
              <p><strong>Next small milestone:</strong> {info?.nextMilestone || 'One more workout this week.'}</p>
              {/* Live numbers for this goal. Progress is driven by the goal,
                  never by the class, so any class can make progress on any goal. */}
              {g.type === 'stronger' && (
                <p>Your numbers: {prs.length} personal {prs.length === 1 ? 'record' : 'records'}. {latestPr ? `Latest: ${latestPr.exercise}, ${latestPr.weight} lb x ${latestPr.reps}.` : 'Your first log on a move is your starting point, not a record. Beat your best weight, or the same weight for more reps, and it shows here.'}</p>
              )}
              {g.type === 'move-better' && (
                <p>Your numbers: {retests.length} {retests.length === 1 ? 'retest' : 'retests'} done. Balance baseline: {doc.balanceBaseline ? `${doc.balanceBaseline.left}s left, ${doc.balanceBaseline.right}s right.` : 'not set yet.'} Workouts finished: {workouts.length}.</p>
              )}
              {g.type === 'balance' && (
                <p>Your numbers: balance baseline {doc.balanceBaseline ? `${doc.balanceBaseline.left}s left, ${doc.balanceBaseline.right}s right.` : 'not set yet. Do the assessment to set it.'} Next milestone: hold 30 seconds on each leg.</p>
              )}
              {g.type === 'cardio' && (
                <p>Your numbers: {cardioTotal} minutes of cardio logged in total. Your current target is {zone2TargetForDoc(doc).minutes} minutes in 7 days, building toward 150 to 300, at an easy pace where you can still talk (Zone 2).</p>
              )}
              {g.type === 'consistency' && (
                <p>Your numbers: {workoutsThisWeek} {workoutsThisWeek === 1 ? 'workout' : 'workouts'} in the last 7 days, {checkins.length} {checkins.length === 1 ? 'check-in' : 'check-ins'}, streak {streak} {streak === 1 ? 'day' : 'days'}.</p>
              )}
              {g.type === 'sleep' && (
                <p>Your numbers: {lastSleepLabel(lastSleep)}. Sleep logs: {sleepArr.length}. Recovery is part of training for every class.</p>
              )}
              {g.type === 'weight-loss' && (
                <p>Your numbers: {measurements.length} {measurements.length === 1 ? 'measurement' : 'measurements'} logged. {latestMeasure ? `Latest: ${latestMeasure.waist ? `waist ${latestMeasure.waist} inches` : ''}${latestMeasure.waist && latestMeasure.weight ? ', ' : ''}${latestMeasure.weight ? `weight ${latestMeasure.weight} lb` : ''}.` : 'Log a measurement or weigh-in in Metrics to start the trend.'}</p>
              )}
              {g.type === 'own-words' && (
                <p>Your numbers: {workouts.length} {workouts.length === 1 ? 'workout' : 'workouts'} finished, {checkins.length} {checkins.length === 1 ? 'check-in' : 'check-ins'}.</p>
              )}
              {g.type === 'endurance' && <p>Cardio in the last 7 days: {cardioThisWk} min of your current {zone2TargetForDoc(doc).minutes} minute target, building toward 150 to 300, at an easy pace where you can still talk. Long-term milestones at 150, then 200, then 300. Total logged so far: {cardioTotal} min.</p>}
              {g.type === 'eat-better' && <p>Your numbers: Nutrition is {doc.nutritionEnabled ? 'on' : 'off'}. {checkins.length} {checkins.length === 1 ? 'check-in' : 'check-ins'} logged. Protein at most meals, whole foods most of the time, and eat until satisfied, about 80 percent full.</p>}
              {g.type === 'weight-loss' && <p>Weight loss, the steady way: measurements, photos, strength, and how clothes fit first. The scale is last, once a week, same day and time, and only the trend over weeks matters.</p>}
            </details>
          );
        })}
      </details>

      {/* Metrics tracker: one metric at a time, with a trend line.
          Measurements (waist, chest, hips, arms, thighs) and the once-a-week
          weigh-in are logged here. The old waist-only form lived here.
          Collapse (Derek, Nov 28, 2026): starts closed, with a badge
          when a weigh-in is due (none in the last 6 days). */}
      {/* Your charts: weight first, then strength (or workouts per
          week until a lift has 2 personal records). Same data as
          Metrics below, just up front where clients look. */}
      <details className="card">
        <summary>Your charts</summary>
        <h3 style={{ marginTop: 8 }}>Body weight</h3>
        {weightPoints.length >= 2 ? (
          <TrendChart points={weightPoints} unit="lb" />
        ) : (
          <div>
            <p className="muted">Log a few weigh-ins and your chart will show here. Once a week, same day and time, is enough. Tap below to open Measurements and weigh-ins.</p>
            <button onClick={() => { const el = document.getElementById('progress-metrics') as HTMLDetailsElement | null; if (el) { el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }}>Open measurements and weigh-ins</button>
          </div>
        )}
        {chartLift && strengthPoints.length >= 2 ? (
          <>
            <h3 style={{ marginTop: 16 }}>Strength: {chartLift}</h3>
            <TrendChart points={strengthPoints} unit="lb" />
            <p className="small muted">Your personal record weight on this lift over time. Other lifts are in Metrics below.</p>
          </>
        ) : (
          <>
            <h3 style={{ marginTop: 16 }}>Workouts per week</h3>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 110, marginTop: 8 }} role="img" aria-label={`Workouts per week for the last 8 weeks: ${workoutsPerWeek.map((w) => w.count).join(', ')}`}>
              {workoutsPerWeek.map((w, i) => (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                  <span className="small" style={{ fontWeight: 700, color: '#124571' }}>{w.count}</span>
                  <div style={{ width: '100%', maxWidth: 34, height: `${Math.max(4, (w.count / maxPerWeek) * 72)}px`, background: i === workoutsPerWeek.length - 1 ? '#c9a227' : '#0b5592', borderRadius: '6px 6px 0 0' }} />
                  <span className="small muted" style={{ fontSize: '0.8rem', marginTop: 4 }}>{w.label}</span>
                </div>
              ))}
            </div>
            <p className="small muted">Last 8 weeks. The gold bar is this week so far. When one lift has 2 personal records, its strength chart shows here instead.</p>
          </>
        )}
      </details>

      <details className="card" id="progress-metrics">
        <summary>Measurements and weigh-ins (Metrics) {weighInDue(doc) && <AttentionBadge />}</summary>
        <p className="small muted">Log your weight, waist, and other measurements here. Once a week is enough.</p>
        <Metrics doc={doc} update={update} toast={toast} />
      </details>

      <details className="card">
        <summary>Progress photos (optional)</summary>
        <p className="small muted">Derek viewing: a photo you upload here is for Derek to see in Coach, so he can check your progress with you. Social posting is separate: uploading a photo never gives permission to post it. Derek only posts a photo if you turned social permission on in the assessment and say okay first. Same day and time each week works best.</p>
        {storageAvailable === null && <p className="small muted">Checking if photo uploads are open...</p>}
        {storageAvailable === false && <p className="small muted"><strong>Photo uploads are not open in the app yet, so there is no upload button to tap.</strong> Nothing you pick here would be saved. If Derek asks for a progress photo, message him on Today and he will tell you another way to send it. Filming and photos are always optional.</p>}
        {mainGoalType(doc) === 'weight-loss' && <p className="small">For your goal, a weekly photo can show change the scale misses.</p>}
        {storageAvailable === true && (
        <label>
          <input
            type="file"
            accept="image/*"
            aria-label="Pick a progress photo"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              setPhotoMsg('');
              setPhotoError('');
              setPhotoNote('');
              if (!f) return;
              if (!f.type.startsWith('image/')) { setPhotoError('That file is not a photo. Pick an image file.'); return; }
              if (f.size > 10 * 1024 * 1024) { setPhotoError('That photo is over 10 MB. Pick a smaller one.'); return; }
              if (photoPreview) URL.revokeObjectURL(photoPreview);
              setPhotoFile(f);
              setPhotoPreview(URL.createObjectURL(f));
            }}
          />
          <span className="button-like">Pick a photo</span>
        </label>
        )}
        {storageAvailable === true && photoPreview && photoFile && (
          <div style={{ marginTop: 10 }}>
            <img src={photoPreview} alt="Progress photo preview" style={{ width: '100%', maxHeight: 280, objectFit: 'contain' }} />
            <p className="small muted">{photoFile.name} · {(photoFile.size / 1024 / 1024).toFixed(1)} MB</p>
            <label htmlFor="photo-note">Note (optional)</label>
            <input id="photo-note" value={photoNote} onChange={(e) => setPhotoNote(e.target.value)} placeholder="e.g. Week 4, same shirt" />
            <div className="row" style={{ marginTop: 8 }}>
              <button
                className="primary"
                disabled={photoUploading}
                onClick={async () => {
                  if (!photoFile || photoUploading) return;
                  setPhotoUploading(true);
                  setPhotoMsg('');
                  setPhotoError('');
                  try {
                    const r = await api.uploadProgressPhoto(photoFile, photoNote);
                    update((d) => {
                      d.progressPhotos = [r.photo, ...(d.progressPhotos || [])];
                    });
                    setPhotoMsg('Photo uploaded. Derek can see it in Coach.');
                    toast('Photo uploaded. Derek can see it in Coach.');
                    if (photoPreview) URL.revokeObjectURL(photoPreview);
                    setPhotoPreview('');
                    setPhotoFile(null);
                    setPhotoNote('');
                  } catch (e) {
                    setPhotoError(e instanceof Error ? e.message : 'The photo could not be uploaded. Try again.');
                  } finally {
                    setPhotoUploading(false);
                  }
                }}
              >
                {photoUploading ? 'Uploading...' : 'Upload this photo'}
              </button>
              <button disabled={photoUploading} onClick={() => { if (photoPreview) URL.revokeObjectURL(photoPreview); setPhotoPreview(''); setPhotoFile(null); setPhotoNote(''); setPhotoError(''); setPhotoMsg('Photo removed. Nothing was uploaded.'); }}>Remove this photo</button>
            </div>
          </div>
        )}
        {progressPhotos.length > 0 && (
          <p className="small muted">Your uploaded photos are listed by date below. The picture stays hidden until you tap View, so this screen stays private if someone looks over your shoulder. Tap Delete to remove one for good; it asks you to confirm first.{storageAvailable === false ? ' Photo storage is not turned on right now, so photos cannot be viewed or deleted in the app yet. Nothing has been deleted. Message Derek on Today if one must go now.' : ''}</p>
        )}
        {photoMsg && <p className="ok" role="status">{photoMsg}</p>}
        {photoError && <p className="error" role="alert">{photoError}</p>}
        {progressPhotos.length > 0 && (
          <div style={{ marginTop: 10 }}>
            {(showAllPhotos ? progressPhotos : progressPhotos.slice(0, 1)).map((ph) => {
              const dateLabel = new Date(ph.date).toLocaleDateString();
              const viewing = viewPhotoKey === ph.key;
              const confirming = confirmDeletePhotoKey === ph.key;
              const deleting = deletingPhotoKey === ph.key;
              return (
                <div key={ph.id} style={{ marginBottom: 14 }}>
                  <p className="small" style={{ margin: '0 0 6px' }}>{dateLabel}{ph.note ? ` · ${ph.note}` : ''} · {(ph.sizeBytes / 1024 / 1024).toFixed(1)} MB</p>
                  {viewing && storageAvailable === true && (
                    <img
                      src={api.progressPhotoUrl(ph.key)}
                      alt={`Your progress photo from ${dateLabel}`}
                      style={{ width: '100%', maxHeight: 360, objectFit: 'contain', display: 'block', marginBottom: 8 }}
                      onError={() => { setViewPhotoKey(''); setPhotoError('That photo could not be loaded. It has not been deleted. Check your connection and tap View again.'); }}
                    />
                  )}
                  {!confirming ? (
                    <div className="row">
                      <button
                        disabled={storageAvailable !== true || deleting}
                        onClick={() => { setPhotoError(''); setViewPhotoKey(viewing ? '' : ph.key); }}
                      >
                        {viewing ? 'Hide photo' : `View photo (${dateLabel})`}
                      </button>
                      <button
                        disabled={storageAvailable !== true || deleting}
                        onClick={() => { setPhotoError(''); setConfirmDeletePhotoKey(ph.key); }}
                      >
                        Delete photo ({dateLabel})
                      </button>
                    </div>
                  ) : (
                    <div>
                      <p style={{ margin: '0 0 8px' }}>
                        Delete your progress photo from {dateLabel} for good? Derek will no longer see it, and it cannot be undone.
                      </p>
                      <div className="row">
                        <button className="primary" disabled={deleting} onClick={() => setConfirmDeletePhotoKey('')}>
                          Keep this photo
                        </button>
                        <button
                          disabled={deleting}
                          onClick={async () => {
                            if (deletingPhotoKey) return;
                            setDeletingPhotoKey(ph.key);
                            setPhotoError('');
                            setPhotoMsg('');
                            try {
                              await api.deleteProgressPhoto(ph.key);
                              update((d) => {
                                d.progressPhotos = (d.progressPhotos || []).filter((x) => x.key !== ph.key);
                              });
                              if (viewPhotoKey === ph.key) setViewPhotoKey('');
                              setConfirmDeletePhotoKey('');
                              setPhotoMsg(`Photo from ${dateLabel} deleted.`);
                              toast('Progress photo deleted.');
                            } catch (e) {
                              setPhotoError(e instanceof Error ? e.message : 'That photo could not be deleted. It has not been deleted.');
                            } finally {
                              setDeletingPhotoKey('');
                            }
                          }}
                        >
                          {deleting ? 'Deleting...' : 'Yes, delete it for good'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {progressPhotos.length > 1 && (
              <button onClick={() => setShowAllPhotos((v) => !v)}>{showAllPhotos ? 'Hide older photos' : 'Show all photos'}</button>
            )}
          </div>
        )}
      </details>

      <details className="card">
        <summary>Badges</summary>
        <p><strong>{BADGES.filter((b) => badges.includes(b.id)).length} of {BADGES.length} earned.</strong> The full list, and what to do to earn the rest, is on the Gear tab.</p>
        <div className="progress-bar" role="progressbar" aria-label="Badges earned" aria-valuemin={0} aria-valuemax={BADGES.length} aria-valuenow={Math.min(badges.length, BADGES.length)} aria-valuetext={`${badges.length} of ${BADGES.length} badges earned`} style={{ margin: '8px 0' }}>
          <div style={{ width: `${BADGES.length ? Math.min(100, (badges.length / BADGES.length) * 100) : 0}%` }} />
        </div>
        <div className="row">
          <button className="primary" onClick={() => go('gear', undefined, 'badges')}>See badges</button>
          <button onClick={() => go('journey', undefined, 'companions')}>See companions</button>
        </div>
      </details>

      <details className="card">
        <summary>Personal records</summary>
        {prs.length === 0 && <p className="muted">No personal records yet. PR means personal record. Your first log on a move is your starting point, not a record. Beat your best weight, or the same weight for more reps, and it counts here.</p>}
        {prs.length > 0 && (() => {
          const sorted = [...prs].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
          const shown = showAllPrs ? sorted : sorted.slice(0, 1);
          return shown.map((p, i) => (
            <p key={`${p.exercise}-${p.date}-${i}`}>{i === 0 ? 'Latest: ' : ''}{p.exercise}: {p.weight} lb x {p.reps} on {new Date(p.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</p>
          ));
        })()}
        {prs.length > 1 && (
          <button onClick={() => setShowAllPrs((v) => !v)}>{showAllPrs ? 'Hide personal records' : 'Show all personal records'}</button>
        )}
      </details>
      {/* Community board last: opt-in only, anonymous, ranked on
          showing up. Personal results come first on this tab. */}
      <details className="card">
        <summary>Community board</summary>
        <Community ctx={ctx} />
      </details>
      <BackToTop />
    </div>
  );
}
