// Coach check-in and volume stats (Derek, Nov 25, 2026): the numbers
// Derek goes over with a client on a call. Read-only, worked out from
// data already on the profile doc. Nothing here invents a new log.
//
// Check-ins: date, recovery, sleep, energy, soreness, from what the
// client logged. Recovery uses the same formula as the app
// (recoveryScore in store.ts: sleep 40, aches 25, energy 25, rest 10).
//
// Volume: sets per muscle per week, counted from the workouts the
// client actually finished, after the sleep, energy, and recovery
// adjustment that day (Dec 19, 2026). New workouts record the
// adjustment and the client's choice on the entry itself; older
// ones are worked out from the check-in logged that day (or the day
// before), with the same thresholds as volumeTierForDoc in store.ts:
// sleep under 5 hours, energy 3 or less, or recovery under 50 is
// very low; sleep under 6.5, energy 5 or less, or recovery under 70
// is low. Compounds never drop; accessory and core drop 1 set when
// low and go to 1 set when very low. A check-in note that
// mentions sharp, new, or worsening pain is a pain flag, not a tier:
// no workout is prescribed around pain. If a client logged no
// check-in near a workout, that workout counts as planned, and the
// section says so instead of guessing.
import { CORE_BALANCE_WORKOUT, CORE_BALANCE_LIGHT_WORKOUT, CUSTOM_WORKOUT_ID, EXERCISE_BY_ID, EXERCISE_MUSCLE, PHASE_VOLUME_RANGE, TRAINING_STYLES, VOLUME_MUSCLES, WORKOUTS, exerciseKind, type MuscleGroup } from './data';
import type { Workout } from './types';
import { assessmentStatus, bestBalanceSec, cardioCreditedSum, checkinStreakDays, currentWeekForDoc, missedCheckinDays, phaseForDoc, recoveryScore, retestStatus, volumeSetsFor, volumeTierFromInputs, painNoteMatches, type ProfileDoc, type RetestStatus, type VolumeTier } from './store';

const DAY = 24 * 60 * 60 * 1000;

function dayKey(date: string | undefined): string {
  return String(date || '').slice(0, 10);
}

function dayMs(day: string): number {
  const t = new Date(`${day}T12:00:00`).getTime();
  return Number.isNaN(t) ? 0 : t;
}

function shortDate(date: string | undefined): string {
  const t = new Date(String(date || ''));
  if (Number.isNaN(t.getTime())) return 'no date';
  return t.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export interface CheckinRow {
  date: string;
  day: string;
  energy: number | null;
  sleepHours: number | null;
  soreness: number | null;
  recovery: number | null;
  note: string;
}

/** Recovery score for one check-in entry, same formula as the app. */
export function recoveryForCheckin(c: { energy?: unknown; sleepHours?: unknown; soreness?: unknown }): number {
  const energy = typeof c.energy === 'number' ? c.energy : 7;
  const sleepHours = typeof c.sleepHours === 'number' ? c.sleepHours : 7;
  const soreness = typeof c.soreness === 'number' ? c.soreness : 3;
  return recoveryScore(sleepHours, soreness, energy, true);
}

function checkinRow(c: { date?: unknown; energy?: unknown; sleepHours?: unknown; soreness?: unknown; note?: unknown }): CheckinRow {
  return {
    date: String(c.date || ''),
    day: dayKey(String(c.date || '')),
    energy: typeof c.energy === 'number' ? c.energy : null,
    sleepHours: typeof c.sleepHours === 'number' ? c.sleepHours : null,
    soreness: typeof c.soreness === 'number' ? c.soreness : null,
    recovery: recoveryForCheckin(c),
    note: String(c.note || ''),
  };
}

/** Check-in rows, newest first, for the last `days` days. */
export function checkinHistory(doc: ProfileDoc, days = 30): CheckinRow[] {
  const from = Date.now() - days * DAY;
  return (doc.checkins || [])
    .map((c) => checkinRow(c as { date?: unknown; energy?: unknown; sleepHours?: unknown; soreness?: unknown; note?: unknown }))
    .filter((r) => new Date(r.date).getTime() >= from)
    .sort((a, b) => b.date.localeCompare(a.date));
}

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return Math.round(nums.reduce((t, n) => t + n, 0) / nums.length);
}

export interface CheckinWindow {
  /** Distinct days checked in, in the window. */
  daysDone: number;
  /** Days in the window. */
  daysTotal: number;
  avgRecovery: number | null;
  avgSleep: number | null;
  avgEnergy: number | null;
  avgSoreness: number | null;
}

function windowStats(rows: CheckinRow[], fromMs: number, toMs: number): CheckinWindow {
  const inWindow = rows.filter((r) => {
    const t = new Date(r.date).getTime();
    return t >= fromMs && t < toMs;
  });
  const daysDone = new Set(inWindow.map((r) => r.day)).size;
  const daysTotal = Math.max(1, Math.round((toMs - fromMs) / DAY));
  return {
    daysDone,
    daysTotal,
    avgRecovery: avg(inWindow.map((r) => r.recovery).filter((n): n is number => n !== null)),
    avgSleep: avg(inWindow.map((r) => r.sleepHours).filter((n): n is number => n !== null)),
    avgEnergy: avg(inWindow.map((r) => r.energy).filter((n): n is number => n !== null)),
    avgSoreness: avg(inWindow.map((r) => r.soreness).filter((n): n is number => n !== null)),
  };
}

/** Recovery trend: this week vs the week before. Null when either
 * week has no check-in to compare. A move of 3 points or more counts. */
export function recoveryTrend(doc: ProfileDoc): { direction: 'up' | 'down' | 'same'; thisAvg: number; prevAvg: number } | null {
  const rows = checkinHistory(doc, 14);
  const now = Date.now();
  const thisWeek = windowStats(rows, now - 7 * DAY, now);
  const prevWeek = windowStats(rows, now - 14 * DAY, now - 7 * DAY);
  if (thisWeek.avgRecovery === null || prevWeek.avgRecovery === null) return null;
  const diff = thisWeek.avgRecovery - prevWeek.avgRecovery;
  return {
    direction: diff >= 3 ? 'up' : diff <= -3 ? 'down' : 'same',
    thisAvg: thisWeek.avgRecovery,
    prevAvg: prevWeek.avgRecovery,
  };
}

// Same pain words as volumeTierForDoc in store.ts. A note matching
// these is a pain flag, not a volume tier.
const PAIN_NOTE = /\b(sharp|stabbing|chest pain|dizzy|dizziness|worsening|getting worse|new pain)\b/i;

export interface VolumeTierForDay {
  tier: VolumeTier;
  setsDrop: number;
  recovery: number | null;
  sleepHours: number | null;
  energy: number | null;
  pain: boolean;
}

/** The volume tier that applied on one day, from the check-in logged
 * that day or the day before. Older check-ins are stale, so the day
 * counts as planned. */
export function tierForDay(doc: ProfileDoc, day: string): VolumeTierForDay {
  const rows = (doc.checkins || [])
    .map((c) => checkinRow(c as { date?: unknown; energy?: unknown; sleepHours?: unknown; soreness?: unknown; note?: unknown }))
    .filter((r) => r.day <= day)
    .sort((a, b) => b.day.localeCompare(a.day));
  const planned: VolumeTierForDay = { tier: 'none', setsDrop: 0, recovery: null, sleepHours: null, energy: null, pain: false };
  const latest = rows[0];
  if (!latest) return planned;
  const gapDays = Math.round((dayMs(day) - dayMs(latest.day)) / DAY);
  if (gapDays < 0 || gapDays > 1) return planned;
  if (painNoteMatches(latest.note)) return { tier: 'pain', setsDrop: 0, recovery: latest.recovery, sleepHours: latest.sleepHours, energy: latest.energy, pain: true };
  const rec = latest.recovery;
  if (rec === null) return planned;
  const sleepHours = latest.sleepHours ?? 7;
  const energy = latest.energy ?? 7;
  const tier = volumeTierFromInputs(sleepHours, energy, rec);
  return { tier, setsDrop: tier === 'ok' ? 1 : 0, recovery: rec, sleepHours, energy, pain: false };
}

function workoutById(id: string): Workout | undefined {
  if (id === CORE_BALANCE_WORKOUT.id) return CORE_BALANCE_WORKOUT;
  if (id === CORE_BALANCE_LIGHT_WORKOUT.id) return CORE_BALANCE_LIGHT_WORKOUT;
  return WORKOUTS.find((w) => w.id === id);
}

/** Sets per muscle from one finished workout, after the recovery
 * shortening that day. A planned workout counts its prescribed sets,
 * shortened by the tier that day. A custom workout counts the sets
 * the client actually logged, per exercise, under each move's primary
 * muscle, shortened by the same tier. Returns null when the workout
 * is not in the library and is not custom (reference tracks are not
 * counted here). */
export function setsForWorkout(
  doc: ProfileDoc,
  entry: { workoutId?: unknown; date?: unknown; log?: unknown; custom?: unknown; recoveryAdjustment?: unknown },
): Record<MuscleGroup, number> | null {
  const day = dayKey(String(entry.date || ''));
  const tier = tierForDay(doc, day);
  // Recorded choice wins: a full-plan override counts full sets, an
  // adjusted day counts the trim. No record falls back to the tier.
  const adj = entry.recoveryAdjustment && typeof entry.recoveryAdjustment === 'object'
    ? entry.recoveryAdjustment as { tier?: unknown; choice?: unknown }
    : null;
  const effectiveTier: VolumeTier = adj
    ? (adj.choice === 'adjusted' && (adj.tier === 'ok' || adj.tier === 'bad') ? adj.tier : 'good')
    : tier.tier;
  const out: Record<MuscleGroup, number> = { chest: 0, back: 0, shoulders: 0, legs: 0, core: 0 };
  const isCustom = String(entry.workoutId || '') === CUSTOM_WORKOUT_ID || (entry as { custom?: unknown }).custom === true;
  if (isCustom) {
    const log = (entry.log || {}) as Record<string, { s?: unknown }>;
    for (const [exId, logged] of Object.entries(log)) {
      const ex = EXERCISE_BY_ID.get(exId);
      if (!ex) continue;
      const m = EXERCISE_MUSCLE[ex.name];
      if (!m) continue;
      const sets = Number(logged?.s) || 0;
      if (sets <= 0) continue;
      out[m] += volumeSetsFor(sets, effectiveTier, exerciseKind(ex.name));
    }
    return out;
  }
  const w = workoutById(String(entry.workoutId || ''));
  if (!w) return null;
  for (const ex of w.exercises) {
    const m = EXERCISE_MUSCLE[ex.name];
    if (!m) continue;
    out[m] += volumeSetsFor(ex.sets, effectiveTier, exerciseKind(ex.name));
  }
  return out;
}

export interface WorkoutExerciseRow {
  name: string;
  weight: string;
  sets: string;
  reps: string;
  /** Rest in seconds between sets. For a planned workout this is the
   * rest from the plan; for a custom workout it is the rest the client
   * logged. Empty when no rest was recorded. */
  restSec: string;
}

/** One row per exercise in a finished workout, for Derek in Coach:
 * what they lifted, how many sets and reps, and the rest between
 * sets. A custom workout shows the rest the client logged; a planned
 * workout shows the rest from the plan. Moves with nothing logged
 * are left out. */
export function workoutExerciseRows(
  entry: { id?: unknown; date?: unknown; workoutId?: unknown; log?: unknown; custom?: unknown },
): WorkoutExerciseRow[] {
  const log = (entry.log || {}) as Record<string, { w?: unknown; s?: unknown; r?: unknown; rest?: unknown }>;
  const isCustom = String(entry.workoutId || '') === CUSTOM_WORKOUT_ID || (entry as { custom?: unknown }).custom === true;
  if (isCustom) {
    return Object.entries(log)
      .map(([exId, logged]) => {
        const ex = EXERCISE_BY_ID.get(exId);
        if (!ex) return null;
        if (!logged?.s && !logged?.r && !logged?.w) return null;
        return {
          name: ex.name,
          weight: String(logged.w || ''),
          sets: String(logged.s || ''),
          reps: String(logged.r || ''),
          restSec: String(logged.rest || ''),
        };
      })
      .filter((r): r is WorkoutExerciseRow => r !== null);
  }
  const w = workoutById(String(entry.workoutId || ''));
  if (!w) return [];
  return w.exercises
    .map((ex) => {
      const logged = log[ex.id];
      if (!logged?.s && !logged?.r && !logged?.w) return null;
      return {
        name: ex.name,
        weight: String(logged.w || ''),
        sets: String(logged.s || ''),
        reps: String(logged.r || ''),
        restSec: String(ex.restSec ?? ''),
      };
    })
    .filter((r): r is WorkoutExerciseRow => r !== null);
}

export interface VolumeWeek {
  label: string;
  workouts: number;
  totalSets: number;
  setsPerMuscle: Record<MuscleGroup, number>;
  /** Phase target range per muscle, e.g. [6, 10]. */
  target: [number, number];
}

/** Workouts and sets per week, last 4 weeks, newest week last so the
 * list reads oldest to newest. */
export function volumeByWeek(doc: ProfileDoc, phase: number): VolumeWeek[] {
  const now = Date.now();
  const target = PHASE_VOLUME_RANGE[phase] || PHASE_VOLUME_RANGE[1];
  const out: VolumeWeek[] = [];
  for (let w = 3; w >= 0; w -= 1) {
    const from = now - (w + 1) * 7 * DAY;
    const to = now - w * 7 * DAY;
    const setsPerMuscle: Record<MuscleGroup, number> = { chest: 0, back: 0, shoulders: 0, legs: 0, core: 0 };
    let workouts = 0;
    for (const entry of doc.workouts || []) {
      const t = new Date(String(entry.date || '')).getTime();
      if (Number.isNaN(t) || t < from || t >= to) continue;
      workouts += 1;
      const sets = setsForWorkout(doc, entry);
      if (!sets) continue;
      for (const m of VOLUME_MUSCLES) setsPerMuscle[m.id] += sets[m.id];
    }
    out.push({
      label: w === 0 ? 'This week' : w === 1 ? '1 week ago' : `${w} weeks ago`,
      workouts,
      totalSets: VOLUME_MUSCLES.reduce((t, m) => t + setsPerMuscle[m.id], 0),
      setsPerMuscle,
      target,
    });
  }
  return out;
}

export interface VolumeAdjustmentRow {
  date: string;
  title: string;
  tier: 'ok' | 'bad' | 'pain';
  setsDrop: number;
  recovery: number | null;
  /** Plain line Derek can read on the call. */
  line: string;
}

/** Workouts in the last `days` days that were shortened because
 * recovery was low, plus check-ins that flagged pain. Newest first.
 * A workout with no check-in near it is not listed: it counts as
 * planned, not shortened. */
export function volumeAdjustments(doc: ProfileDoc, days = 30): VolumeAdjustmentRow[] {
  const from = Date.now() - days * DAY;
  const out: VolumeAdjustmentRow[] = [];
  for (const entry of doc.workouts || []) {
    const t = new Date(String(entry.date || '')).getTime();
    if (Number.isNaN(t) || t < from) continue;
    const day = dayKey(String(entry.date || ''));
    const tier = tierForDay(doc, day);
    if (tier.tier === 'ok' || tier.tier === 'bad') {
      const adj = (entry as { recoveryAdjustment?: { choice?: unknown; setsTrimmed?: unknown } }).recoveryAdjustment;
      const inputs = `Sleep ${tier.sleepHours ?? '?'} hours, energy ${tier.energy ?? '?'} of 10, recovery ${tier.recovery}/100`;
      out.push({
        date: String(entry.date || ''),
        title: String(entry.title || entry.workoutId || 'Workout'),
        tier: tier.tier,
        setsDrop: tier.setsDrop,
        recovery: tier.recovery,
        line: adj?.choice === 'full-plan'
          ? `${inputs}. Client overrode to the full plan.`
          : tier.tier === 'ok'
            ? `${inputs}. Adjusted: compounds kept, accessory and core dropped 1 set each${typeof adj?.setsTrimmed === 'number' ? `, ${adj.setsTrimmed} sets trimmed` : ''}. Full XP.`
            : `${inputs}. Very low: light day offered, accessory and core to 1 set if they trained${typeof adj?.setsTrimmed === 'number' ? `, ${adj.setsTrimmed} sets trimmed` : ''}. Full XP.`,
      });
    }
  }
  // Recorded choices with no workout that day, like a light day
  // pick: Derek still sees the sleep, energy, and recovery call.
  for (const c of doc.volumeChoices || []) {
    const t = new Date(String(c.date || '')).getTime();
    if (Number.isNaN(t) || t < from) continue;
    if (out.some((o) => o.date.slice(0, 10) === String(c.date).slice(0, 10) && (o.tier === 'ok' || o.tier === 'bad'))) continue;
    out.push({
      date: String(c.date || ''),
      title: 'Volume choice',
      tier: c.tier,
      setsDrop: c.tier === 'ok' ? 1 : 0,
      recovery: c.recovery,
      line: `Sleep ${c.sleepHours ?? '?'} hours, energy ${c.energy ?? '?'} of 10, recovery ${c.recovery ?? '?'}/100. Client chose ${c.choice === 'light-day' ? 'corrective, walk, and balance instead' : c.choice === 'full-plan' ? 'the full plan' : 'the adjusted workout'}.`,
    });
  }
  // Pain flags, even when no workout was logged that day: Derek
  // needs to see them when he goes over the check-ins.
  for (const row of checkinHistory(doc, days)) {
    if (!PAIN_NOTE.test(row.note)) continue;
    if (out.some((o) => o.date === row.date && o.tier === 'pain')) continue;
    out.push({
      date: row.date,
      title: 'Check-in',
      tier: 'pain',
      setsDrop: 0,
      recovery: row.recovery,
      line: 'Check-in note mentioned sharp, new, or worsening pain. See a doctor or physical therapist. No workout was prescribed around pain.',
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** One plain summary line Derek can read on a call. Null when the
 * client has no check-ins and no workouts to go over yet. */
export function coachCheckinSummary(doc: ProfileDoc, phase = 1): string | null {
  const rows = checkinHistory(doc, 30);
  const workouts = (doc.workouts || []).filter((w) => new Date(String(w.date || '')).getTime() >= Date.now() - 7 * DAY);
  if (rows.length === 0 && workouts.length === 0) return null;
  const now = Date.now();
  const last7 = windowStats(rows, now - 7 * DAY, now);
  const weeks = volumeByWeek(doc, phase);
  const thisWeek = weeks[weeks.length - 1];
  const adj7 = volumeAdjustments(doc, 7).filter((a) => a.tier === 'ok' || a.tier === 'bad').length;
  const pain7 = volumeAdjustments(doc, 7).filter((a) => a.tier === 'pain').length;
  const parts = [
    `Last 7 days: checked in ${last7.daysDone} of 7`,
    last7.avgRecovery !== null ? `recovery averaged ${last7.avgRecovery}` : 'no recovery score yet',
    `${thisWeek.workouts} workout${thisWeek.workouts === 1 ? '' : 's'}`,
    `${thisWeek.totalSets} sets`,
    adj7 === 0 ? 'no workout shortened for low recovery' : `${adj7} workout${adj7 === 1 ? '' : 's'} shortened for low recovery`,
  ];
  if (pain7 > 0) parts.push(`${pain7} check-in${pain7 === 1 ? '' : 's'} flagged pain`);
  return `${parts.join(', ')}.`;
}

export interface RetestRow {
  week: number;
  status: RetestStatus;
  date: string;
  balanceLeft: number;
  balanceRight: number;
  clean: boolean;
}

export interface ClientOverview {
  phase: number;
  week: number;
  goalLabels: string[];
  mainGoal: string;
  goalWeightLb: number | null;
  planDays: number;
  styleName: string;
  /** Workouts finished in the last 7 days. */
  workoutsDone: number;
  /** Distinct days with a workout in the last 7 days. */
  workoutDaysDone: number;
  /** Distinct days checked in, in the last 7 days. */
  checkinsDone: number;
  checkinStreak: number;
  /** Days since the last check-in, null when the client never checked in. */
  daysSinceCheckin: number | null;
  /** Credited cardio minutes in the last 7 days (HIIT counts double). */
  cardioMin: number;
  sleepNights: number;
  avgSleep: number | null;
  latestWeight: { value: number; date: string; change: number | null } | null;
  latestBody: { label: string; value: number; date: string }[];
  prs: { exercise: string; weight: number; reps: number; date: string }[];
  assessment: 'none' | 'pending' | 'approved' | 'not-yet';
  balanceBaseline: { left: number; right: number } | null;
  latestBalance: { left: number; right: number; date: string } | null;
  bestBalance: number;
  retests: RetestRow[];
}

/** One-page overview for the Coach client detail view: goal, phase
 * and week, this-week adherence against the training days the client
 * picked, cardio against the 150 to 300 minute weekly target, sleep,
 * latest weight and body numbers, PRs, assessment and retest status,
 * and balance. Everything comes from fields the app already records.
 * Planned workouts are the client's training days per week: the app
 * does not store a day-by-day planned schedule, so per-workout
 * completed-vs-planned cannot be shown, only the weekly count. */
export function clientOverview(doc: ProfileDoc): ClientOverview {
  const now = Date.now();
  const from = now - 7 * DAY;
  const inWeek = (date: string | undefined) => {
    const t = new Date(String(date || '')).getTime();
    return !Number.isNaN(t) && t >= from;
  };
  const weekWorkouts = (doc.workouts || []).filter((w) => inWeek(String(w.date || '')));
  const weekCheckins = (doc.checkins || []).filter((c) => inWeek(String(c.date || '')));
  // Sleep: the sleep log wins for a day, a check-in sleep number fills
  // a day with no sleep log entry, so a client who only logs sleep in
  // the check-in still counts.
  const sleepPoints: { t: number; day: string; hours: number }[] = [];
  for (const s of doc.sleep || []) {
    const h = Number((s as { hours?: unknown }).hours);
    const t = new Date(String(s.date || '')).getTime();
    if (Number.isFinite(h) && h > 0 && !Number.isNaN(t)) sleepPoints.push({ t, day: dayKey(String(s.date || '')), hours: h });
  }
  const sleepDays = new Set(sleepPoints.map((p) => p.day));
  for (const c of doc.checkins || []) {
    const h = Number((c as { sleepHours?: unknown }).sleepHours);
    const t = new Date(String(c.date || '')).getTime();
    const day = dayKey(String(c.date || ''));
    if (Number.isFinite(h) && h > 0 && !Number.isNaN(t) && !sleepDays.has(day)) sleepPoints.push({ t, day, hours: h });
  }
  const weekSleep = sleepPoints.filter((p) => p.t >= from);
  const avgSleep = weekSleep.length === 0
    ? null
    : Math.round((weekSleep.reduce((t, p) => t + p.hours, 0) / weekSleep.length) * 10) / 10;
  const weighIns = (doc.measurements || [])
    .filter((m) => (m as { kind?: string }).kind === 'weigh-in' && Number((m as { weight?: unknown }).weight) > 0)
    .map((m) => ({ value: Number((m as { weight?: unknown }).weight), date: String(m.date || '') }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const latestWeight = weighIns.length === 0 ? null : {
    value: weighIns[weighIns.length - 1].value,
    date: weighIns[weighIns.length - 1].date,
    change: weighIns.length < 2
      ? null
      : Math.round((weighIns[weighIns.length - 1].value - weighIns[weighIns.length - 2].value) * 10) / 10,
  };
  const BODY: { key: string; label: string }[] = [
    { key: 'waist', label: 'Waist' },
    { key: 'chest', label: 'Chest' },
    { key: 'hips', label: 'Hips' },
    { key: 'arms', label: 'Arms' },
    { key: 'thighs', label: 'Thighs' },
  ];
  const latestBody = BODY.map(({ key, label }) => {
    const rows = (doc.measurements || [])
      .map((m) => ({ value: Number((m as Record<string, unknown>)[key]), date: String(m.date || '') }))
      .filter((r) => Number.isFinite(r.value) && r.value > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    return rows.length === 0 ? null : { label, value: rows[rows.length - 1].value, date: rows[rows.length - 1].date };
  }).filter((r): r is { label: string; value: number; date: string } => r !== null);
  const balanceTests = [...(doc.balanceTests || [])].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const latestBalance = balanceTests.length === 0 ? null : {
    left: Number(balanceTests[balanceTests.length - 1].leftSec || 0),
    right: Number(balanceTests[balanceTests.length - 1].rightSec || 0),
    date: String(balanceTests[balanceTests.length - 1].date || ''),
  };
  const missed = missedCheckinDays(doc);
  return {
    phase: phaseForDoc(doc),
    week: currentWeekForDoc(doc),
    goalLabels: (doc.goals || []).map((g) => g.label).filter(Boolean),
    mainGoal: String(doc.mainGoal || '').trim(),
    goalWeightLb: typeof doc.body?.goalWeightLb === 'number' && doc.body.goalWeightLb > 0 ? doc.body.goalWeightLb : null,
    planDays: doc.trainingDays || 3,
    styleName: TRAINING_STYLES.find((s) => s.id === doc.trainingStyle)?.name || 'Full-body A/B',
    workoutsDone: weekWorkouts.length,
    workoutDaysDone: new Set(weekWorkouts.map((w) => dayKey(String(w.date || '')))).size,
    checkinsDone: new Set(weekCheckins.map((c) => dayKey(String(c.date || '')))).size,
    checkinStreak: checkinStreakDays(doc),
    daysSinceCheckin: missed === Number.POSITIVE_INFINITY ? null : missed,
    cardioMin: cardioCreditedSum(doc.cardio, from),
    sleepNights: weekSleep.length,
    avgSleep,
    latestWeight,
    latestBody,
    prs: [...(doc.prs || [])]
      .map((p) => ({ exercise: p.exercise, weight: p.weight, reps: p.reps, date: p.date }))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))),
    assessment: !doc.assessmentDone ? 'none' : assessmentStatus(doc),
    balanceBaseline: doc.balanceBaseline ? { left: doc.balanceBaseline.left, right: doc.balanceBaseline.right } : null,
    latestBalance,
    bestBalance: bestBalanceSec(doc),
    retests: [...(doc.retests || [])]
      .map((r) => ({
        week: Number((r as { week?: number }).week || 0),
        status: retestStatus(r as never),
        date: String(r.date || ''),
        balanceLeft: Number((r as { balanceLeftSec?: number }).balanceLeftSec || 0),
        balanceRight: Number((r as { balanceRightSec?: number }).balanceRightSec || 0),
        clean: (r as { clean?: boolean }).clean === true,
      }))
      .sort((a, b) => a.week - b.week),
  };
}

export { shortDate, windowStats };
