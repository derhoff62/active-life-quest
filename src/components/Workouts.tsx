import { useEffect, useMemo, useRef, useState } from 'react';
import type { Ctx } from '../App';
import * as dataLib from '../lib/data';
import * as storeLib from '../lib/store';
import { WORKOUTS, PPL_WORKOUTS, UPPER_LOWER_WORKOUTS, CORE_BALANCE_WORKOUT, CORE_BALANCE_LIGHT_WORKOUT, REFERENCE_TRACKS, PHASES, PHASE_WEEKLY_SETS, PHASE_VOLUME_RANGE, filterGroupForExercise, exerciseNeeds, TRAINING_STYLES, CES_TEMPLATES, CES_TEMPLATE_VIDEOS, EQUIPMENT_NOTES, effectiveEquipment, resolveExercise, resolveSwapName, findExerciseByName, CLASS_WORKOUT_FOCUS, planForPick, fitExercisesToMinutes, applyClassFocusToSession, applyWeekStepToSession, supersetLinesFor, repsForSwap, estimatedWorkoutMinutes, workoutTierMinutes, GOAL_FINISHERS, ALL_EXERCISES, CUSTOM_WORKOUT_ID, CUSTOM_WORKOUT_TITLE, customGroupsForLog, EXERCISE_BY_ID, EXERCISE_FALLBACKS, MAIN_LIFT_IDS, repRangeLabel, trackRepRangeLabel, progressionLineFor, weekStepFor, addReps, DELOAD_LINE, JARGON_GLOSSES, MOVEMENT_WARMUP_LINE, CES_STEP_GLOSSES, workoutSplitLine, resolveWorkoutId, resolveSessionExercises, EXERCISE_MUSCLE, LEG_SUBGROUP, CONTRAINDICATIONS, ARMOR, BADGES } from '../lib/data';
import type { TrainingStyle, FilterGroup } from '../lib/data';
import type { ExerciseFeedback } from '../lib/store';
import { phaseForDoc, hasFullAccess, metCompanionIds, lastTimeFor, awardBadges, currentWeekForDoc, hasCleanApprovedRetest, hasCleanApprovedRetestWeek, assessmentApproved, assessmentPending, volumeTierForDoc, volumeChoiceForDoc, prSuppressedForRecovery, makeVolumeChoiceEntry, applyRecoveryToExercises, latestWorkout, latestWorkoutDate, lastSplitIndex, latestWorkoutSplitGroups, clampWorkoutDate, workoutDateIso, workoutDateRange, todayDayKey, yesterdayDayKey, localDayKeyOf, evaluatePr, sanityCheck, isDeloadForDoc, weekLabelForDoc, correctivePlanForDoc, correctiveBlockActive, CORRECTIVE_BLOCK_LINE, earnedArmorIds, prKeyFor, workoutReceiptOf, deleteWorkoutFromDoc, friendlyDayLabel } from '../lib/store';
import { cardioThisWeek, retestDue } from '../lib/badges';
import AttentionBadge from './AttentionBadge';
import BackToTop from './BackToTop';
import { stretchForWeek, nextRetestWeek, nextRetestLabel } from '../lib/yearPlan';
import type { Workout } from '../lib/types';
import ExampleVideo from './ExampleVideo';
import { readDraft, writeDraft } from '../lib/drafts';

// Display-layer dedupe by workout id (Dec 17, 2026): data.ts pushes
// PPL_WORKOUTS and UPPER_LOWER_WORKOUTS into WORKOUTS, and the lists
// below spread those arrays again, so every Push / Pull / Legs and
// Upper / Lower session (the light Legs days included) was in the
// "Workouts for Phase" list twice. First occurrence wins, so list
// order and every by-id lookup (player, resume, split, volume) read
// exactly what they read before. Routing and volume are untouched.

// Must-fix slice (Dec 19, 2026 audit items 1, 3, 4, 8, 10): new
// data/store interfaces are read defensively through the module
// namespaces, so this file typechecks before those slices land and
// picks them up unchanged when they do. Shapes are parsed loosely:
// a function may return a number or an object holding one, a string
// or an object holding a reason or line.
const dataAny = dataLib as unknown as Record<string, unknown>;
const storeAny = storeLib as unknown as Record<string, unknown>;
type DocFlags = { healthFlags?: string[]; contraindications?: string[]; equipment?: string[] };
export const DOCTOR_LINE = 'Sharp, new, or worsening pain: stop and see a doctor or physical therapist, and tell Derek.';
function flagsOf(doc: DocFlags): string[] {
  return [...(doc.healthFlags || []), ...(doc.contraindications || [])];
}
function callAny(fn: unknown, ...args: unknown[]): unknown {
  if (typeof fn !== 'function') return undefined;
  try { return (fn as (...a: unknown[]) => unknown)(...args); } catch { return undefined; }
}
function rulesOf(doc: DocFlags): Record<string, unknown> | null {
  const r = callAny(dataAny.contraindicationRulesFor, flagsOf(doc));
  return r && typeof r === 'object' ? (r as Record<string, unknown>) : null;
}
function contraReason(name: string, doc: DocFlags): string | null {
  const flags = flagsOf(doc);
  if (!flags.length) return null;
  const r = callAny(dataAny.exerciseContraindicationReason, name, flags);
  if (typeof r === 'string' && r) return r;
  if (r && typeof r === 'object') {
    const o = r as Record<string, unknown>;
    const v = o.reason || o.line || o.action || o.message;
    if (typeof v === 'string' && v) return v;
    if (o.blocked || o.contraindicated) return 'it does not fit your health flags';
  }
  if (typeof dataAny.exerciseContraindicationReason === 'function') return null;
  // Fallback only until the data slice lands: the plainest cases from
  // the CONTRAINDICATIONS action copy, so a flagged client is never
  // handed the move in the meantime.
  const f = flags.join(' ').toLowerCase();
  if (/osteoporosis/.test(f) && /russian twist|crunch|leg raise/.test(name.toLowerCase())) {
    return 'twisting and loaded spine flexion do not fit your osteoporosis flag';
  }
  if (/pregnan/.test(f) && /glute bridge|dead bug|crunch|leg raise|russian twist|hip thrust/.test(name.toLowerCase())) {
    return 'lying on your back does not fit your pregnancy flag';
  }
  if (/(blood pressure|hypertension|heart|coronary)/.test(f) && /barbell back squat|barbell deadlift|barbell bench/.test(name.toLowerCase())) {
    return 'heavy barbell lifting does not fit your health flags';
  }
  return null;
}
function contraActionLines(doc: DocFlags): string[] {
  const rules = rulesOf(doc);
  const out: string[] = [];
  if (rules) {
    for (const key of ['actions', 'actionLines', 'lines', 'summary', 'notes']) {
      const v = rules[key];
      if (Array.isArray(v)) for (const x of v) { if (typeof x === 'string' && x) out.push(x); else if (x && typeof x === 'object' && typeof (x as Record<string, unknown>).action === 'string') out.push(String((x as Record<string, unknown>).action)); }
      else if (typeof v === 'string' && v) out.push(v);
    }
    if (rules.noFoamRoll) out.push('No foam rolling for your health flags. Use the no-roller version shown in your corrective work.');
    if (rules.noSupine) out.push('No lying on your back or stomach. Standing or seated versions are swapped in.');
    if (rules.noTwist || rules.noLoadedTwist) out.push('No twisting under load. A steadier core move is swapped in.');
    if (rules.noHeavy || rules.noHeavyLifting) out.push('No heavy lifting or holding your breath under load. Lighter, supported moves are swapped in.');
    if (rules.noProne) out.push('No lying face down. Standing or seated versions are swapped in.');
    if (rules.noHighImpact) out.push('No high impact moves like jumps or swings. Lower impact versions are swapped in.');
    if (rules.noFloorTransfer) out.push('No getting down to the floor and back up as part of a move. Seated or standing versions with chair support are shown instead.');
  }
  if (!out.length) {
    const flags = flagsOf(doc).map((x) => x.toLowerCase());
    for (const c of CONTRAINDICATIONS) {
      if (flags.some((x) => x.includes(c.flag.toLowerCase()) || c.flag.toLowerCase().includes(x))) out.push(c.action);
    }
  }
  return [...new Set(out)];
}
function noFoamRollFor(doc: DocFlags): boolean {
  const rules = rulesOf(doc);
  if (rules?.noFoamRoll) return true;
  const eff = effectiveEquipment(doc.equipment);
  return !eff.includes('Foam roller') && !eff.includes('Gym full access');
}
function inhibitText(text: string, doc: DocFlags): string {
  if (!/^\s*foam roll/i.test(text) || !noFoamRollFor(doc)) return text;
  const rules = rulesOf(doc);
  const area = (text.match(/foam roll (?:the )?([^.]+)\./i)?.[1] || 'the tight area').trim();
  const why = rules?.noFoamRoll
    ? 'Skip foam rolling for your health flags.'
    : 'No foam roller needed.';
  return `${why} Instead, press gently with your hands or a soft ball on ${area}, light pressure only, or skip the pressure and go to the stretch. Hold a tender spot for 30 to 60 seconds, and stop if it hurts.`;
}
function estMinutes(w: Workout, correctiveMinutes = 0, sessionMinutes?: number): number {
  const r = callAny(dataAny.estimatedWorkoutMinutes, w, { correctiveMinutes, sessionMinutes });
  if (typeof r === 'number' && r > 0) return Math.round(r);
  if (r && typeof r === 'object') {
    const o = r as Record<string, unknown>;
    const v = Number(o.minutes ?? o.total ?? o.totalMinutes ?? o.estimate ?? 0);
    if (v > 0) return Math.round(v);
  }
  return Math.round(w.minutes + correctiveMinutes);
}
function honestSplitLine(w: Workout, correctiveMinutes = 0): string {
  const est = estMinutes(w, correctiveMinutes);
  if (correctiveMinutes > 0) {
    return `About ${est} minutes total, including about ${correctiveMinutes} minutes of corrective warm-up. The warm-up and cool-down are inside that total, not added on top.`;
  }
  return workoutSplitLine(est);
}
function painFlagOf(doc: unknown, volTier?: string): { active: boolean; line: string } {
  const r = callAny(storeAny.painFlagForDoc, doc);
  if (r && typeof r === 'object') {
    const o = r as Record<string, unknown>;
    if (o.active) { const base = typeof o.line === 'string' && o.line ? o.line : `You noted pain. ${DOCTOR_LINE}`; return { active: true, line: /quest/i.test(base) ? base : `${base} No quest, cardio, or corrective work today either.` }; }
    if (o.active === false && volTier !== 'pain') return { active: false, line: '' };
  }
  if (volTier === 'pain') return { active: true, line: `You noted sharp, new, or worsening pain. ${DOCTOR_LINE} No workout, quest, cardio, or corrective work today.` };
  return { active: false, line: '' };
}
function zone2Line(doc: unknown): string {
  const r = callAny(storeAny.zone2TargetForDoc, doc);
  if (typeof r === 'string' && r) return r;
  if (r && typeof r === 'object') {
    const o = r as Record<string, unknown>;
    if (typeof o.line === 'string' && o.line) return o.line;
    const lo = Number(o.min ?? o.low ?? o.from ?? 0);
    const hi = Number(o.max ?? o.high ?? o.to ?? 0);
    if (lo > 0 && hi >= lo) return `${lo} to ${hi} minutes this week`;
    if (lo > 0) return `about ${lo} minutes this week`;
  }
  if (typeof r === 'number' && r > 0) return `about ${r} minutes this week`;
  return '150 to 300 minutes this week';
}
const LIGHT_DAY_IDS = ['core-balance-mobility', 'core-balance-mobility-light'];
function isLightDay(w: Workout): boolean {
  return LIGHT_DAY_IDS.includes(w.id) || /core.*balance|balance.*mobility/i.test(w.title || '');
}

function dedupeWorkoutsById(list: Workout[]): Workout[] {
  const seen = new Set<string>();
  return list.filter((w) => {
    if (seen.has(w.id)) return false;
    seen.add(w.id);
    return true;
  });
}

type ResolveDoc = { equipment: string[]; dislikedExercises?: string[]; hurtExercises?: string[]; healthFlags?: string[]; contraindications?: string[] };

function resolveForDoc(ex: Parameters<typeof resolveExercise>[0], doc: ResolveDoc) {
  const flagged = (doc.dislikedExercises || []).includes(ex.id) || (doc.hurtExercises || []).includes(ex.id);
  const contra = contraReason(ex.name, doc);
  if (!flagged && !contra) {
    const r = resolveExercise(ex, doc.equipment);
    // The gear swap itself must also fit the health flags.
    if (!contraReason(r.exercise.name, doc)) return r;
  }
  // A move the client marked, or one that does not fit their health
  // flags, is swapped out. Try the move's own swap first, then its
  // fallback list, in order. A swap that is itself flagged, does not
  // fit the flags, or needs gear the client does not have is skipped.
  const candidates: string[] = [];
  if (ex.swap) candidates.push(resolveSwapName(ex.swap) ?? ex.swap);
  candidates.push(...(EXERCISE_FALLBACKS[ex.id] ?? []));
  for (const name of candidates) {
    const c = findExerciseByName(name);
    if (!c) continue;
    if ((doc.dislikedExercises || []).includes(c.id) || (doc.hurtExercises || []).includes(c.id)) continue;
    if (contraReason(c.name, doc)) continue;
    if (resolveExercise(c, doc.equipment).unavailable) continue;
    return {
      exercise: { ...c, sets: ex.sets, reps: repsForSwap(ex, c), restSec: ex.restSec, tempo: ex.tempo ?? c.tempo, superset: ex.superset },
      swappedFrom: ex.name,
      missingEquipment: contra && !flagged ? `contraindication: ${contra}` : 'you marked it',
      unavailable: false,
    };
  }
  return {
    exercise: ex,
    swappedFrom: null,
    missingEquipment: contra && !flagged ? `contraindication: ${contra}` : 'you marked it',
    unavailable: true,
  };
}

function resolveSessionForDoc(exercises: Parameters<typeof resolveSessionExercises>[0], doc: ResolveDoc) {
  const base = resolveSessionExercises(exercises, doc.equipment, [...(doc.dislikedExercises || []), ...(doc.hurtExercises || [])]);
  // Contraindication pass (audit item 1): a resolved move that does
  // not fit the health flags is swapped again here, so the player,
  // the list, Best, tracks, and the volume table all show the move
  // the client will actually do, never the flagged one.
  const used = new Set(base.map((i) => i.resolved.exercise.name));
  return base.map((item) => {
    const reason = contraReason(item.resolved.exercise.name, doc);
    if (!reason) return item;
    const planned = item.planned;
    const candidates: string[] = [];
    if (planned.swap) candidates.push(resolveSwapName(planned.swap) ?? planned.swap);
    candidates.push(...(EXERCISE_FALLBACKS[planned.id] ?? []));
    if (item.resolved.exercise.swap) candidates.push(resolveSwapName(item.resolved.exercise.swap) ?? item.resolved.exercise.swap);
    candidates.push(...(EXERCISE_FALLBACKS[item.resolved.exercise.id] ?? []));
    for (const name of candidates) {
      const c = findExerciseByName(name);
      if (!c || used.has(c.name)) continue;
      if ((doc.dislikedExercises || []).includes(c.id) || (doc.hurtExercises || []).includes(c.id)) continue;
      if (contraReason(c.name, doc)) continue;
      if (resolveExercise(c, doc.equipment).unavailable) continue;
      used.delete(item.resolved.exercise.name);
      used.add(c.name);
      return {
        planned,
        resolved: {
          exercise: { ...c, sets: planned.sets, reps: repsForSwap(planned, c), restSec: planned.restSec, tempo: planned.tempo ?? c.tempo, superset: planned.superset },
          swappedFrom: planned.name,
          missingEquipment: `contraindication: ${reason}`,
          unavailable: false,
        },
      };
    }
    return {
      planned,
      resolved: {
        exercise: item.resolved.exercise,
        swappedFrom: item.resolved.swappedFrom,
        missingEquipment: `contraindication: ${reason}`,
        unavailable: true,
      },
    };
  });
}

/** Plain-words reason a move was swapped, for the player and the list.
 * The old wording read "you do not have a you marked it", which is
 * not a sentence. */
function swapBecause(r: { missingEquipment: string | null }): string {
  if (r.missingEquipment === 'you marked it') return 'because you marked it as one you do not like or that hurts';
  if (r.missingEquipment?.startsWith('contraindication:')) {
    return `because ${r.missingEquipment.slice('contraindication:'.length).trim()}`;
  }
  return `because you do not have a ${r.missingEquipment}`;
}

// Per-set logging (Dec 19, 2026): Derek could not find a log set
// button because there was none. One weight and reps pair sat under
// the demo and saved only on Leave. Now every set is logged with one
// big tap, the rest timer starts on its own, and each set saves to
// the session right away. The saved log keeps the old w/s/r shape
// (heaviest set, sets done, reps on that set) so PRs, Coach, and
// Last time read it exactly as before, plus the full sets list.
type SetEntry = { w: string; r: string };
type LogEntry = { w: string; s: string; r: string; rest?: string; sets?: SetEntry[] };
type RestState = { endsAt: number | null; left: number; running: boolean; label: string };

function setsOf(entry: LogEntry | undefined): SetEntry[] {
  if (!entry) return [];
  if (entry.sets && entry.sets.length) return entry.sets;
  // A session saved before per-set logging holds one w/r pair.
  if (entry.w || entry.r) return [{ w: entry.w || '', r: entry.r || '' }];
  return [];
}

function entryFromSets(sets: SetEntry[], restSec: number): LogEntry {
  const best = sets.reduce<SetEntry | null>((acc, cur) => {
    if (!acc) return cur;
    const cw = Number(cur.w) || 0;
    const aw = Number(acc.w) || 0;
    if (cw > aw || (cw === aw && (Number(cur.r) || 0) > (Number(acc.r) || 0))) return cur;
    return acc;
  }, null);
  return { w: best?.w || '', s: String(sets.length), r: best?.r || '', rest: String(restSec), sets };
}

// Set logging helper (Dec 19, 2026 dummy-proof round 2): the two
// numbers people most often log wrong. Two dumbbells get logged as
// the weight of one, not both added together, and an each-side move
// gets the reps done on one side, not both sides added together.
// Shown only when the move calls for it.
function setLoggingHelper(name: string, reps: string): string | null {
  const parts: string[] = [];
  if (/dumbbell/i.test(name)) {
    parts.push('Using two dumbbells? Log the weight of one dumbbell, not both added together.');
  }
  const each = /each (side|leg|arm)/i.exec(reps || '');
  if (each) {
    const side = each[1].toLowerCase();
    parts.push(`Reps are per ${side}: log the reps you did on one ${side}, not both ${side}s added together.`);
  }
  return parts.length ? parts.join(' ') : null;
}

// Quick date chips for the backdating window: Today, Yesterday, then
// weekday-named days back to 7 days ago, so the common picks are one
// tap and never a date-picker hunt. The date input stays below for
// anyone who prefers it.
function dateChipOptions(): { day: string; label: string }[] {
  const { min, max } = workoutDateRange();
  const [y, m, d] = max.split('-').map(Number);
  const out: { day: string; label: string }[] = [];
  for (let back = 0; back <= 7; back += 1) {
    const date = new Date(y, m - 1, d - back);
    const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    if (day < min) break;
    out.push({
      day,
      label: back === 0 ? 'Today' : back === 1 ? 'Yesterday' : friendlyDayLabel(day),
    });
  }
  return out;
}

// Set drafts persist across closing the app (lib/drafts.ts), so a
// workout interrupted by a dead phone keeps its typed weights.
const readSessionDraft = readDraft;
const writeSessionDraft = writeDraft;

// Goblet squat id merge (Dec 20, 2026): drafts typed before the
// merge key the move 'dumbbell-goblet-squat'. Remap on read so an
// interrupted Phase 3 workout keeps its typed weights, custom row,
// swap, and regression pick under the one id, 'goblet-squat'.
const remapGobletKey = <T,>(rec: Record<string, T> | undefined): Record<string, T> => {
  if (!rec || !('dumbbell-goblet-squat' in rec)) return rec || {};
  const out = { ...rec };
  if (!('goblet-squat' in out)) out['goblet-squat'] = out['dumbbell-goblet-squat'];
  delete out['dumbbell-goblet-squat'];
  return out;
};

export default function Workouts({ ctx }: { ctx: Ctx }) {
  const { doc, update, toast, go } = ctx;
  const [activeId, setActiveId] = useState<string | null>(doc.sessions?.workoutId || null);
  const [step, setStep] = useState(doc.sessions?.step || 0);
  const [log, setLog] = useState<Record<string, LogEntry>>(
    (doc.sessions?.log as Record<string, LogEntry>) || {},
  );
  // Draft weight and reps for the next set, per exercise. Prefilled
  // in the player from the last set logged, last time, or the plan.
  const [draft, setDraft] = useState<Record<string, SetEntry>>(
    () => remapGobletKey(readSessionDraft<Record<string, SetEntry>>('workout-set-draft') || {}),
  );
  // Editing a logged set: which exercise and which set number.
  const [editingSet, setEditingSet] = useState<{ key: string; index: number } | null>(null);
  // Rest timer, restored from the saved session so leaving and
  // coming back keeps the countdown honest. endsAt is wall clock,
  // so a locked phone or a tab switch does not stretch the rest.
  const savedRest = doc.sessions?.rest || null;
  const [restLeft, setRestLeft] = useState(() => {
    if (!savedRest) return 0;
    if (savedRest.running && savedRest.endsAt) return Math.max(0, Math.ceil((savedRest.endsAt - Date.now()) / 1000));
    return savedRest.left || 0;
  });
  const [restRunning, setRestRunning] = useState(() => !!(savedRest?.running && savedRest.endsAt && savedRest.endsAt > Date.now()));
  const [restEndsAt, setRestEndsAt] = useState<number | null>(() => (savedRest?.running && savedRest.endsAt && savedRest.endsAt > Date.now() ? savedRest.endsAt : null));
  const [restDone, setRestDone] = useState(() => !!(savedRest && !savedRest.running && savedRest.left === 0 && savedRest.label));
  const [restLabel, setRestLabel] = useState(savedRest?.label || '');
  const [showHow, setShowHow] = useState<string | null>(null);
  const [finishMinutes, setFinishMinutes] = useState(() => readSessionDraft<string>('workout-finish-minutes') || '');
  // Backdating (Derek, Nov 25, 2026): the day the workout was done,
  // default today. Up to 7 days back if they forgot to log it.
  // Local date, not UTC: at 9:56 PM PST the UTC date is already
  // tomorrow, and a late-night workout would log as tomorrow.
  const [workoutDate, setWorkoutDate] = useState(() => todayDayKey());
  // Custom workout (Derek, Nov 25, 2026): a workout the client did on
  // their own, not from the plan. One row per move they did: the move,
  // weight, sets, reps, and rest between sets. Date uses the same
  // backdating window as a planned workout.
  const [showCustom, setShowCustom] = useState(false);
  const [customRows, setCustomRows] = useState<{ key: number; exerciseId: string; w: string; s: string; r: string; rest: string }[]>(
    () => (readSessionDraft<{ key: number; exerciseId: string; w: string; s: string; r: string; rest: string }[]>('workout-custom-rows') || [])
      .map((r) => (r.exerciseId === 'dumbbell-goblet-squat' ? { ...r, exerciseId: 'goblet-squat' } : r)),
  );
  // Search text per custom row, by row key. Filters the move picker so a
  // long list does not have to be scrolled. The picked move always stays
  // in the list, even when it does not match the search text.
  const [customSearch, setCustomSearch] = useState<Record<number, string>>({});
  const [customMinutes, setCustomMinutes] = useState(() => readSessionDraft<string>('workout-custom-minutes') || '');
  const [customDate, setCustomDate] = useState(() => todayDayKey());
  // Shortened Best workout (Dec 5, 2026): when the Best workout is the
  // client's own-phase workout but longer than the time they picked,
  // the player drops 1 set on each move instead of swapping in an
  // earlier-phase workout. Set when the Best workout starts, cleared
  // when the workout finishes or is left.
  const [activeShortened, setActiveShortened] = useState(false);
  const customKey = useRef(0);
  const [notice, setNotice] = useState('');
  const [timeMin, setTimeMin] = useState<15 | 30 | 45 | 60>(doc.sessionMinutes || 30);
  const [editId, setEditId] = useState<string | null>(null);
  const [editMinutes, setEditMinutes] = useState('');
  const [regressionPick, setRegressionPick] = useState<Record<string, string>>(() => {
    const t = readSessionDraft<{ id: string; regressions: Record<string, string> }>('workout-ticks');
    return t && doc.sessions?.workoutId && t.id === doc.sessions.workoutId ? remapGobletKey(t.regressions || {}) : {};
  });
  const savedTicks = readSessionDraft<{ id: string; finisher: boolean; warmup: boolean; cooldown: boolean; swaps: Record<string, string>; regressions: Record<string, string> }>('workout-ticks');
  const ticksForSaved = savedTicks && doc.sessions?.workoutId && savedTicks.id === doc.sessions.workoutId ? savedTicks : null;
  const [finisherDone, setFinisherDone] = useState(!!ticksForSaved?.finisher);
  const [warmupDone, setWarmupDone] = useState(!!ticksForSaved?.warmup);
  const [cooldownDone, setCooldownDone] = useState(!!ticksForSaved?.cooldown);
  // "This hurts" shows the resolved replacement right away (see the
  // player below). "Just for today" swaps a move for this session only,
  // without flagging it, and the move is back next time.
  const [hurtsReplacement, setHurtsReplacement] = useState<{ name: string; replacement: string } | null>(null);
  const [todayOnlySwap, setTodayOnlySwap] = useState<Record<string, string>>(remapGobletKey(ticksForSaved?.swaps || {}));
  const [correctivePain, setCorrectivePain] = useState<Record<string, string>>({});
  const [feedbackFor, setFeedbackFor] = useState<{ kind: 'dislike' | 'hurts'; exerciseId: string; exerciseName: string } | null>(null);
  const [pendingFeedbackReason, setPendingFeedbackReason] = useState<{ reason: string; label: string } | null>(null);
  const [confirmUndoSet, setConfirmUndoSet] = useState(false);
  const [confirmSkipStep, setConfirmSkipStep] = useState<number | null>(null);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [pendingStart, setPendingStart] = useState<{ workout: Workout; shorten: boolean } | null>(null);
  const [confirmCustomCancel, setConfirmCustomCancel] = useState(false);
  const [confirmRemoveRow, setConfirmRemoveRow] = useState<number | null>(null);
  const [confirmDiscardResume, setConfirmDiscardResume] = useState(false);
  const [confirmCorrectivePain, setConfirmCorrectivePain] = useState<string | null>(null);
  const [confirmUnflagId, setConfirmUnflagId] = useState<string | null>(null);
  const [confirmUndoDay, setConfirmUndoDay] = useState<string | null>(null);
  const [historyMsg, setHistoryMsg] = useState('');
  const [historyLimit, setHistoryLimit] = useState(10);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const saveBusyRef = useRef(false);
  const logSetBusyRef = useRef(0);
  const [muscleFilter, setMuscleFilter] = useState<'all' | FilterGroup>('all');
  const [equipFilter, setEquipFilter] = useState<string>('all');
  // "Workouts for Phase {phase}" (Derek, Nov 28, 2026): style tabs, no
  // cards until one is tapped. Dec 5, 2026: the client's saved style
  // is pre-selected on arrival, so its workouts show at once. The
  // saved style is used only when it has workouts in this phase;
  // tapping the open tab again still closes it to none.
  const [listStyle, setListStyle] = useState<TrainingStyle | null>(() => {
    const p = phaseForDoc(doc);
    const styleOf = (id: string): TrainingStyle => {
      if (/^p\d+(push|pull|legs)$/.test(id)) return 'ppl';
      if (/^p\d+(upper|lower)-[ab]$/.test(id)) return 'upper-lower';
      if (id.startsWith('track-block-')) return 'short';
      return 'full-body';
    };
    const saved = doc.trainingStyle as TrainingStyle | undefined;
    if (!saved) return null;
    // Crash fix (Dec 5, 2026): ALL_WORKOUTS is declared below this
    // initializer, so referencing it here threw "Cannot access
    // 'ALL_WORKOUTS' before initialization" and crashed Train on
    // every load. Build the same list inline from the imported
    // arrays instead; the useMemo below still owns the shared copy.
    const all = dedupeWorkoutsById([...WORKOUTS, ...PPL_WORKOUTS, ...UPPER_LOWER_WORKOUTS, CORE_BALANCE_WORKOUT, CORE_BALANCE_LIGHT_WORKOUT]);
    return all.some((w) => w.phase === p && styleOf(w.id) === saved) ? saved : null;
  });
  // Best-for-today time starts from the saved session pick and
  // follows it when My week changes it, so the two pickers never
  // quote different session lengths.
  useEffect(() => { setTimeMin(doc.sessionMinutes || 30); }, [doc.sessionMinutes]);
  useEffect(() => { writeSessionDraft('workout-set-draft', Object.keys(draft).length ? draft : null); }, [draft]);
  useEffect(() => { writeSessionDraft('workout-finish-minutes', finishMinutes || null); }, [finishMinutes]);
  useEffect(() => { writeSessionDraft('workout-custom-rows', customRows.length ? customRows : null); }, [customRows]);
  useEffect(() => { writeSessionDraft('workout-custom-minutes', customMinutes || null); }, [customMinutes]);
  useEffect(() => {
    if (activeId) {
      writeSessionDraft('workout-ticks', {
        id: activeId, finisher: finisherDone, warmup: warmupDone, cooldown: cooldownDone,
        swaps: todayOnlySwap, regressions: regressionPick,
      });
    }
  }, [activeId, finisherDone, warmupDone, cooldownDone, todayOnlySwap, regressionPick]);
  const timerRef = useRef<number | null>(null);
  // Rest done chime (Dec 19, 2026): the only signal was
  // navigator.vibrate, which Safari on iPhone has never shipped, so
  // Derek got no buzz at all and nothing if the screen locked during
  // rest. A short two note chime now plays through WebAudio when the
  // countdown reaches zero. iOS only lets audio start from a tap, so
  // the context is created and resumed inside the taps that start or
  // change a rest (Start, Log set, Resume, Add 30 seconds); by the
  // time the timer hits zero it is already unlocked. Vibrate stays
  // for Android. The chime only sounds while the app is open in
  // front; a locked phone gets no alert from a web page.
  const restAudioRef = useRef<AudioContext | null>(null);
  // Which rest (by its endsAt time) already chimed, so the 250ms
  // tick can never fire the chime or the buzz twice for one rest.
  const restChimedForRef = useRef<number | null>(null);
  function unlockRestAudio() {
    try {
      const AC = window.AudioContext
        ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!restAudioRef.current || restAudioRef.current.state === 'closed') {
        restAudioRef.current = new AC();
        // One silent frame inside the tap, the old iOS unlock trick,
        // so older Safari counts the context as user started.
        const ctx = restAudioRef.current;
        const source = ctx.createBufferSource();
        source.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        source.connect(ctx.destination);
        source.start(0);
      }
      if (restAudioRef.current.state !== 'running') {
        void restAudioRef.current.resume().catch(() => undefined);
      }
    } catch {
      // No audio on this browser. The green Rest done card and the
      // sticky header still show it. Never block a set over sound.
    }
  }
  function playRestChime() {
    const ctx = restAudioRef.current;
    // Never unlocked by a tap (for example a rest restored after a
    // reload that ends before any tap): stay silent rather than
    // create a suspended context whose notes could sound late, on
    // some later tap, long after the rest ended.
    if (!ctx || ctx.state === 'closed') return;
    const firedAt = Date.now();
    const schedule = () => {
      // If resuming took more than a few seconds, the moment has
      // passed. A late chime on the next tap would only confuse.
      if (ctx.state !== 'running' || Date.now() - firedAt > 3000) return;
      try {
        const t0 = ctx.currentTime;
        // Two soft rising notes, E5 then A5, about a second total.
        // Modest volume: easy to hear across a bench, not an alarm.
        [659.25, 880].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = t0 + i * 0.18;
          osc.type = 'sine';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0, start);
          gain.gain.linearRampToValueAtTime(0.2, start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.6);
        });
      } catch {
        // Sound failed. The Rest done card still shows.
      }
    };
    if (ctx.state === 'running') schedule();
    else void ctx.resume().then(schedule).catch(() => undefined);
  }

  const phase = phaseForDoc(doc);
  // Check-in adaptive volume: today's workout follows the last
  // check-in (today, or yesterday). Good trains as planned, ok is
  // shortened, bad is shortened a lot, pain blocks the workout. See
  // volumeTierForDoc in store.ts.
  const vol = volumeTierForDoc(doc);
  // Sleep, energy, and recovery choice (Dec 19, 2026): adjusted by
  // default, full plan on override, light day offered when very
  // low. Recorded on the profile so Derek sees it in Coach.
  const volChoice = volumeChoiceForDoc(doc, vol);
  const recordVolumeChoice = (choice: 'adjusted' | 'full-plan' | 'light-day') => {
    if (vol.tier !== 'ok' && vol.tier !== 'bad') return;
    if (choice === volChoice) {
      toast(choice === 'full-plan' ? 'Full plan is already picked for today.' : choice === 'light-day' ? 'Light day is already picked for today.' : 'Adjusted workout is already picked for today.');
      return;
    }
    update((d) => {
      d.volumeChoices = [...(d.volumeChoices || []), makeVolumeChoiceEntry(vol, choice)].slice(-60);
    });
    toast(choice === 'full-plan'
      ? 'Full plan today. Derek sees the choice.'
      : choice === 'light-day'
        ? 'Light day today. Corrective work, a walk, and balance practice.'
        : 'Adjusted workout today. Derek sees the choice.');
  };
  const volumeChoiceButtons = (vol.tier === 'ok' || vol.tier === 'bad') && !painFlagOf(doc, vol.tier).active ? (
    <div>
      <p className="small"><strong>{vol.line}</strong></p>
      <p className="small muted">Today: {volChoice === 'full-plan' ? 'full plan, your override.' : volChoice === 'light-day' ? 'light day, corrective work, a walk, and balance practice. Strength is still there below if you change your mind.' : 'adjusted workout, main lifts kept, smaller moves and core trimmed.'} Weekly sets may land under target after an adjusted day. That is honest, not a missed target to make up. Do not add the trimmed sets back later in the week.</p>
      <div className="row">
        <button aria-pressed={volChoice === 'adjusted'} style={{ maxWidth: '100%', overflowWrap: 'anywhere' }} className={volChoice === 'adjusted' ? 'primary' : ''} onClick={() => recordVolumeChoice('adjusted')}>Use adjusted workout{volChoice === 'adjusted' ? ' (picked)' : ''}</button>
        <button aria-pressed={volChoice === 'full-plan'} style={{ maxWidth: '100%', overflowWrap: 'anywhere' }} className={volChoice === 'full-plan' ? 'primary' : ''} onClick={() => recordVolumeChoice('full-plan')}>Do full plan instead{volChoice === 'full-plan' ? ' (picked)' : ''}</button>
        {vol.tier === 'bad' && (
          <button aria-pressed={volChoice === 'light-day'} style={{ maxWidth: '100%', overflowWrap: 'anywhere' }} className={volChoice === 'light-day' ? 'primary' : ''} onClick={() => recordVolumeChoice('light-day')}>Fix-up work, walk, balance instead{volChoice === 'light-day' ? ' (picked)' : ''}</button>
        )}
      </div>
    </div>
  ) : null;
  const painFlag = painFlagOf(doc, vol.tier);
  // Declared here, before lockReason/customLogBlockedReason and the
  // Best useMemo below read them. They used to sit after that
  // useMemo, so Train threw "Cannot access 'correctiveBlock' before
  // initialization" on every load (Dec 19, 2026 crash).
  const correctiveBlock = correctiveBlockActive(doc);
  const correctivePlan = correctivePlanForDoc(doc, doc.sessionMinutes || 30);
  const contraLines = contraActionLines(doc);
  // Record a pain report on the doc (audit item 10). Written with
  // extra plain fields so Coach and painFlagForDoc can read it
  // whichever shape they settle on. The move is flagged in the
  // report even for a just-for-today swap.
  const recordPain = (entry: Record<string, unknown>) => {
    update((d) => {
      const dd = d as unknown as Record<string, unknown>;
      const prev = Array.isArray(dd.painReports) ? (dd.painReports as unknown[]) : [];
      dd.painReports = [...prev, {
        id: `pain${Date.now()}`,
        date: new Date().toISOString(),
        kind: 'hurts',
        flagged: true,
        doctorLineShown: true,
        move: String(entry.exerciseName || entry.move || ''),
        context: String(entry.context || entry.scope || 'workout'),
        note: String(entry.note || 'This hurts'),
        ...entry,
      }];
    });
  };
  const contraSummary = contraLines.length > 0 ? (
    <div className="card gold-frame">
      <h3>Worked around your health flags</h3>
      {contraLines.map((line) => <p key={line} className="small">{line}</p>)}
      <p className="small muted">Moves that do not fit are swapped out below, and the swap says why. Derek cannot fix, treat, or diagnose pain or a health condition. Check with your doctor before starting, and tell Derek if anything feels wrong.</p>
    </div>
  ) : null;
  // One corrective step, with the plan's replacement text when the
  // flags or gear changed it, a hurts button that records a pain
  // report and shows an easier alternative, and a floor-transfer
  // alternative when the step is done on the floor.
  const correctiveStepBlock = (
    plan: (typeof correctivePlan.templates)[number],
    steps: string[],
  ) => {
    const t = plan.template;
    const planAny = plan as unknown as {
      stepText?: Record<string, string>;
      skippedSteps?: { step: string; reason: string }[];
      notes?: string[];
    };
    const altFor = (step: string): string => step === 'inhibit'
      ? 'When Derek clears the pain flag, skip the pressure and do the gentle stretch for that area instead.'
      : step === 'lengthen'
        ? 'When Derek clears the pain flag, make the stretch smaller and shorter, seated or holding a chair, and stop before it hurts.'
        : step === 'activation'
          ? 'When Derek clears the pain flag, do a smaller, slower version seated or standing with chair support.'
          : 'When Derek clears the pain flag, practice the pattern standing with chair support, smaller and slower.';
    return (
      <div>
        {steps.map((step) => {
          const rawText = planAny.stepText?.[step] || String((t as unknown as Record<string, string>)[step] || '');
          const text = step === 'inhibit' ? inhibitText(rawText, doc) : rawText;
          const key = `${t.id}:${step}`;
          const floorStep = /floor|lying|lie on|hands and knees|on your back|on your stomach/i.test(text);
          return (
            <div key={step} style={{ margin: '6px 0' }}>
              <p style={{ margin: '2px 0' }}><strong>{{ inhibit: 'Release tight spots', lengthen: 'Stretch', activation: 'Wake up the weak muscle', integration: 'Practice the pattern' }[step] || step} ({step}):</strong> {text}</p>
              {floorStep && (
                <p className="small muted" style={{ margin: '2px 0' }}>
                  Hard to get down to the floor or back up? Do this step seated in a sturdy chair or standing holding a counter, same muscles, smaller range. Never force a floor transfer.
                </p>
              )}
              {correctivePain[key] ? (
                <p className="notice" style={{ margin: '4px 0' }}>
                  Stop that step, and stop for today. Pain is flagged, so workouts and fix-up work stay blocked until Derek clears it. {correctivePain[key]} {DOCTOR_LINE}
                </p>
              ) : confirmCorrectivePain === key ? (
                <span className="row" style={{ marginTop: 4 }}>
                  <span>Record that this step hurts? Derek sees it, and pain can block workouts until he clears it.</span>
                  <button className="primary" onClick={() => setConfirmCorrectivePain(null)}>It does not hurt, keep going</button>
                  <button
                  onClick={() => {
                    setConfirmCorrectivePain(null);
                    recordPain({
                      exerciseName: `${t.plainName} ${step}`,
                      move: `${t.plainName} ${step}`,
                      context: 'corrective',
                      scope: 'corrective',
                      note: `Corrective step hurts: ${t.plainName}, ${step}.`,
                    });
                    setCorrectivePain((prev) => ({ ...prev, [key]: altFor(step) }));
                    setNotice(`Pain recorded for ${t.plainName} (${step}). ${DOCTOR_LINE}`);
                    toast('Pain recorded. Tell Derek what happened.');
                  }}
                >
                  Yes, this step hurts
                </button>
                </span>
              ) : (
                <button onClick={() => setConfirmCorrectivePain(key)}>
                  This step hurts
                </button>
              )}
            </div>
          );
        })}
        {(planAny.skippedSteps || []).filter((x) => steps.includes(x.step)).map((x) => (
          <p key={`skip-${x.step}`} className="small muted">Skipped {x.step}: {x.reason}</p>
        ))}
        {(planAny.notes || []).map((note) => (
          <p key={note} className="small muted">{note}</p>
        ))}
      </div>
    );
  };

  // Deload weeks (12, 24, 36, 48, 52) cap the best workout at 30
  // minutes and drop one set per move in the player, below.
  const deloadWeek = isDeloadForDoc(doc);
  // Class workout focus: Guardian, Ranger, and Spellweaver change volume,
  // not just spells and looks. The focus line is shown in Best for you
  // today, in the workout list, and in the player. Focus never overrides
  // a swap: equipment, dislike, and hurt swaps are resolved first, and
  // focus only adjusts the sets of the move that is actually done.
  const classId = doc.guardian?.classId;
  const classFocus = classId ? CLASS_WORKOUT_FOCUS[classId] : null;
  const pickMinutes = (doc.sessionMinutes || 30) as 30 | 45 | 60;
  // The dose the client actually does (Dec 19, 2026 time fit):
  // resolved swaps first, then class focus and the Week 3 step as
  // set-neutral moves that only stand when the session still fits
  // the pick, then accessory and core sets trimmed if a swap made
  // the session run long. Every estimate, list, and player read
  // this dose, so the minutes shown are the minutes done.
  const doseFor = (w: Workout, cap: number = pickMinutes, opts?: { recovery?: boolean }) => {
    const items = resolveSessionForDoc(w.exercises, doc);
    const corr = (() => { try { return correctivePlanForDoc(doc, cap).inWorkoutMinutes || 0; } catch { return 0; } })();
    let exercises = items.filter((i) => !i.resolved.unavailable).map((i) => i.resolved.exercise);
    exercises = applyClassFocusToSession(exercises, classId, w.phase, cap, corr);
    const { weekInStretch } = stretchForWeek(currentWeekForDoc(doc));
    exercises = applyWeekStepToSession(exercises, w.phase, weekStepFor(weekInStretch).setsDelta, cap, corr);
    exercises = fitExercisesToMinutes(exercises, w.phase, cap, corr);
    // Deload drop lives in the dose, so the list, the minutes, and
    // the player all show the same sets. It used to drop only in
    // the player, so every estimate overstated a deload session.
    if (deloadWeek) exercises = exercises.map((e) => ({ ...e, sets: Math.max(1, e.sets - 1) }));
    const estFull = estimatedWorkoutMinutes({ ...w, exercises }, { correctiveMinutes: corr, sessionMinutes: cap });
    // Recovery trim last, so minutes recompute on the dose actually
    // done. Weekly projection passes recovery: false, because one
    // low day does not trim every day of the week.
    const trim = opts?.recovery === false
      ? { exercises, setsTrimmed: 0, plannedSets: exercises.reduce((t, e) => t + e.sets, 0), adjustedSets: exercises.reduce((t, e) => t + e.sets, 0) }
      : applyRecoveryToExercises(exercises, vol.tier, volChoice);
    exercises = trim.exercises;
    const est = estimatedWorkoutMinutes({ ...w, exercises }, { correctiveMinutes: corr, sessionMinutes: cap });
    return { items, exercises, est, estFull, corr, setsTrimmed: trim.setsTrimmed };
  };
  const estFor = (w: Workout) => doseFor(w).est;
  const splitLineFor = (w: Workout) => {
    const dose = doseFor(w);
    return honestSplitLine({ ...w, exercises: dose.exercises }, dose.corr);
  };
  const focusFor = (w: Workout) => {
    if (!classId) return false;
    const dose = doseFor(w);
    const planned = new Map(dose.items.map((i) => [i.resolved.exercise.name, i.resolved.exercise.sets]));
    return dose.exercises.some((e) => planned.get(e.name) !== e.sets);
  };
  const full = hasFullAccess(doc);
  // Best workout for you today: picked from your main goal, your gear, and
  // the time you have. Every class gets a real strength workout, Spellweaver
  // included. Only a rest day overrides it, and only if you trained yesterday.
  // Local dates, not UTC: lastWorkoutDate is a local-picked day key,
  // so "yesterday" and "today" must be local too, or a workout done
  // late at night reads as tomorrow.
  const yesterday = yesterdayDayKey();
  const trainedYesterday = doc.lastWorkoutDate === yesterday;
  const todayStr = todayDayKey();
  const trainedToday = doc.lastWorkoutDate === todayStr;
  const restLoggedToday = doc.quests.some((q) => (q as { kind?: string }).kind === 'rest-day' && String(q.date || '').slice(0, 10) === todayStr);
  const weeklySets = PHASE_WEEKLY_SETS[phase] || '6 to 10';
  // How the client trains at 5 to 6 days a week. At 2 to 4 days it is
  // always Full-body. At 5 to 6 days the saved pick wins, defaulting to
  // Push / Pull / Legs for old profiles.
  const daysPerWeek = doc.trainingDays || 3;
  // At 4 days and up the saved split pick wins (Upper / Lower, Push /
  // Pull / Legs, or Short). Below 4 days it is always Full-body.
  // Short has no blocks at Phase 4 and 5 (the 3 to 5 minute rests on
  // main lifts turn a short block into a full session), so a saved
  // Short pick reads as Push / Pull / Legs there, here and everywhere
  // below that reads `style`.
  const savedStyle: TrainingStyle = doc.trainingStyle || 'full-body';
  // Minutes never get pushed past the pick (Derek, Dec 19, 2026).
  // A saved days, style, and minutes pick that cannot fit the
  // minutes and hit the weekly sets redistributes to the nearest
  // plan that does, at the same minutes, and plan.line says why.
  const plan = planForPick(daysPerWeek, phase, savedStyle, (doc.sessionMinutes || 30) as 30 | 45 | 60);
  const style: TrainingStyle = plan.style;
  const split = plan.split;
  const choosePlan = (days: number, stylePick: TrainingStyle, minutes: 30 | 45 | 60) => {
    const next = planForPick(days, phase, stylePick, minutes);
    update((doc2) => {
      doc2.trainingDays = next.days;
      doc2.trainingStyle = next.style;
      doc2.sessionMinutes = next.minutes;
    });
    toast(next.feasible ? `${next.split.label}.` : next.line);
  };
  // Latest workout by DATE, not insertion order: a backdated workout
  // logged later must not rewind the split rotation. A custom workout
  // counts too: its biggest group picks up the rotation where it left
  // off, so a custom legs day is followed by push, not legs again.
  const lastSplitIdx = lastSplitIndex(doc, split.days, style);
  const planned = split.days[(lastSplitIdx + 1) % split.days.length];
  // Every group the latest workout hit, mapped for this style: a
  // custom workout can hit more than one group, and any of them
  // resting tomorrow means a rest day when that group is planned.
  const lastGroups = latestWorkoutSplitGroups(doc, split.days, style);
  // Rest is per muscle group, not per day: on a Push / Pull / Legs week,
  // training a different muscle group the day after is fine, because
  // that muscle rested. Only the same group twice in a row needs a rest
  // day. Short sessions are a light dose, but Block 1 and Block 2 both
  // work the legs, so a block day after a block day is a rest day too:
  // the latest workout was a short block and the next planned day is
  // also a short block.
  const isRestDay = style === 'ppl' || style === 'upper-lower'
    ? trainedYesterday && lastGroups.includes(planned.group || '')
    : style === 'short'
      ? trainedYesterday
        && String(latestWorkout(doc)?.workoutId || '').startsWith('track-block-')
        && planned.workoutId.startsWith('track-block-')
      : trainedYesterday;

  // Rest gate (audit item 8): the store gate wins when it lands.
  // Corrective days, walking, balance, and the core, balance and
  // mobility day stay open. Until then, the local rule is the same
  // one Best already used, now applied to every start: no strength
  // workout for muscles trained yesterday, and no second strength
  // workout today.
  const restGateFor = (w: Workout): { blocked: boolean; line: string } => {
    if (isLightDay(w)) return { blocked: false, line: '' };
    if (doc.sessions?.workoutId === w.id) return { blocked: false, line: '' };
    const r = callAny(storeAny.restGateForDoc, doc, w);
    if (r && typeof r === 'object') {
      const o = r as Record<string, unknown>;
      if (typeof o.blocked === 'boolean') {
        return { blocked: o.blocked, line: typeof o.line === 'string' && o.line ? o.line : 'Those muscles need a rest day today. Walk, stretch, do your balance hold, or do your corrective day instead.' };
      }
    }
    if (trainedToday && !LIGHT_DAY_IDS.includes(String(latestWorkout(doc)?.workoutId || ''))) {
      return { blocked: true, line: 'You already did a strength workout today. A second one today is not more progress. Walk, stretch, do your balance hold, or do your corrective day instead.' };
    }
    if (!trainedYesterday) return { blocked: false, line: '' };
    const groupOf = (id: string): string => {
      if (/push/.test(id)) return 'push';
      if (/pull/.test(id)) return 'pull';
      if (/legs|lower/.test(id)) return /lower/.test(id) ? 'lower' : 'legs';
      if (/upper/.test(id)) return 'upper';
      if (id.startsWith('track-block-')) return 'short';
      return 'full';
    };
    const g = groupOf(w.id);
    const overlap = g === 'full' || lastGroups.includes(g)
      || (g === 'upper' && (lastGroups.includes('push') || lastGroups.includes('pull') || lastGroups.includes('upper')))
      || ((g === 'push' || g === 'pull') && lastGroups.includes('upper'))
      || (g === 'lower' && lastGroups.includes('legs'))
      || (g === 'legs' && lastGroups.includes('lower'))
      || (g === 'short' && String(latestWorkout(doc)?.workoutId || '').startsWith('track-block-'));
    if (!overlap) return { blocked: false, line: '' };
    return { blocked: true, line: 'Those muscles trained yesterday, so they rest today. Walk, stretch, do your balance hold, or do your corrective day instead. A different muscle group, or this workout tomorrow, is fine.' };
  };

  // Attention badges (Derek, Nov 28, 2026): Best for you today and
  // the current-phase list share one condition, a workout is due
  // today. Gated on an approved assessment, skipped on a rest day
  // (the section itself says no strength workout that day), and
  // cleared by logging a workout or a rest day. The stretch card
  // signals when the assessment or a retest is waiting, or this is
  // a deload week. All from fields already computed above.
  const workoutAttention = assessmentApproved(doc) && !trainedToday && !restLoggedToday && !isRestDay;
  const stretchAttention = assessmentPending(doc) || retestDue(doc) || deloadWeek;

  function logRestDay() {
    // One rest day logged a day. Tapping again does not earn again.
    if (restLoggedToday) {
      setNotice('Rest day already logged today.');
      return;
    }
    const m = metCompanionIds(doc);
    let xp = 5;
    const names: string[] = [];
    // Miso keeps the rest-day bonus. Tilda moved to protein meals
    // Dec 20, 2026, so the two no longer pay for the same log.
    if (m.has('miso')) { xp += 5; names.push('Miso'); }
    update((d) => {
      if ((d.quests || []).some((q) => (q as { kind?: string }).kind === 'rest-day' && String(q.date || '').slice(0, 10) === todayDayKey())) return;
      // Stamped at midday UTC on the local day, like a workout date,
      // so "rest logged today" reads the local day, not the UTC date.
      // xpEarned stamps what this log paid (companion bonuses
      // included) so undoing it can take exactly that back off,
      // on the client and in the server merge.
      d.quests.push({ id: `q${Date.now()}`, date: workoutDateIso(todayDayKey()), kind: 'rest-day', xpEarned: xp });
      d.xp += xp;
      // Rest day adds +1 mana, like cardio, balance, and quest,
      // capped at 10. Its attack is counted in dailyAttacks.
      d.mana = Math.min(10, d.mana + 1);
    });
    const manaAwarded = doc.mana < 10 ? 1 : 0;
    setNotice(`Rest day logged. +${xp} XP.${manaAwarded ? ' Mana +1.' : ''}${names.length ? ` Includes +5 XP from ${names.join(' and ')}.` : ''}`);
    toast('Rest day logged.');
  }

  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const cardioWeek = cardioThisWeek(doc);
  const mainGoal = doc.goals[0];
  const goalLabel = mainGoal?.label || doc.mainGoal || 'your goal';
  const goalNote =
    mainGoal?.type === 'stronger' ? 'Main lifts first, then the smaller moves.'
    : mainGoal?.type === 'weight-loss' ? 'Strength first, then log cardio after.'
    : mainGoal?.type === 'move-better' || mainGoal?.type === 'balance' ? 'Starts with your movement warm-up.'
    : mainGoal?.type === 'cardio' || mainGoal?.type === 'endurance' ? 'Then log your cardio minutes after.'
    : mainGoal?.type === 'sleep' || mainGoal?.type === 'consistency' ? 'Short and steady, easy to finish.'
    : '';
  const unlocked = (w: Workout) =>
    w.phase <= phase &&
    !(w.phase === 4 && !hasCleanApprovedRetestWeek(doc, 12)) &&
    !(w.phase === 5 && !(hasCleanApprovedRetest(doc) && doc.phase5Approved)) &&
    (full || w.id === 'day1-first') &&
    resolveSessionForDoc(w.exercises, doc).every((i) => !i.resolved.unavailable);

  // Why a Start button is disabled, in plain words. Same rules as
  // unlocked(), plus the assessment, pain, and trial gates that
  // startWorkout enforces, so a button never looks clickable and then
  // refuses. Phase 4 needs a clean approved Week 12 retest, the same
  // as Phase 5 needs a clean approved retest.
  const lockReason = (w: Workout): string | null => {
    if (!doc.assessmentDone) return 'Do the assessment first. It sets your starting phase.';
    if (!assessmentApproved(doc)) return 'Locked until Derek reviews your assessment';
    if (correctiveBlock && !isLightDay(w)) return 'Locked for now. Fix the imbalance first with your corrective day. A retest that improves, or Derek approving it in Coach, opens strength training.';
    if (painFlag.active) return painFlag.line;
    const rest = restGateFor(w);
    if (rest.blocked) return rest.line;
    if (w.phase > phase) return `Phase ${w.phase}. You are on Phase ${phase} right now.`;
    if (w.phase === 4 && !hasCleanApprovedRetestWeek(doc, 12)) return 'Locked until your Week 12 retest is approved with clean form.';
    if (w.phase === 5 && !(hasCleanApprovedRetest(doc) && doc.phase5Approved)) return 'Locked until your retest is clean and Derek approves it in Coach.';
    if (!full && w.id !== 'day1-first') return 'Week 2 and later workouts need the trial or beta access. Start the trial or enter your beta code on Today.';
    const unresolved = resolveSessionForDoc(w.exercises, doc).find((i) => i.resolved.unavailable);
    if (unresolved) {
      return unresolved.resolved.missingEquipment?.startsWith('contraindication:')
        ? `A move in this workout does not fit your health flags and no safe swap fits your gear: ${unresolved.planned.name}. Tell Derek, and check with your doctor.`
        : 'Some moves need gear you do not have. Change your equipment in the assessment.';
    }
    return null;
  };

  // Remove a flag the client (or Derek) no longer wants: the move comes
  // back, and the feedback note goes with it. Used in the workout list
  // card; Coach has the same control on its side.
  function unflagExercise(exerciseId: string) {
    update((d) => {
      d.hurtExercises = (d.hurtExercises || []).filter((id) => id !== exerciseId);
      d.dislikedExercises = (d.dislikedExercises || []).filter((id) => id !== exerciseId);
      d.exerciseFeedback = (d.exerciseFeedback || []).filter((x) => x.exerciseId !== exerciseId);
    });
    toast('Flag removed. That move is back in your workouts.');
  }

  // The custom log must not open the form and then refuse the save.
  // Same gates as saveCustomWorkout, checked before the form opens.
  function customLogBlockedReason(): string | null {
    if (!doc.assessmentDone) return 'Do the assessment first. It sets your starting phase.';
    if (!assessmentApproved(doc)) return 'Assessment waiting for Derek to review. Your workouts unlock once he approves it.';
    if (correctiveBlock) return 'Strength workouts are locked for now. Fix the imbalance first with your corrective day.';
    if (painFlag.active) return painFlag.line;
    if (!full) return 'Week 2 and later workouts need the trial or beta access. Start the trial or enter your beta code on Today.';
    return null;
  }
  // Time cap for the Best workout: the client's time pick, capped
  // at 30 in a deload week. Low sleep, energy, or recovery no longer
  // swaps in a shorter session: the planned session stays, accessory
  // and core sets trim, and minutes recompute (Dec 19, 2026).
  const bestCap = deloadWeek ? Math.min(timeMin, 30) : timeMin;
  const best: Workout | null = useMemo(() => {
    if (!assessmentApproved(doc) || correctiveBlock) return null;
    // Pain: no workout is prescribed.
    if (painFlag.active) return null;
    const candidates = WORKOUTS.filter(unlocked);
    if (!candidates.length) return null;
    if (doc.workouts.length === 0) {
      return candidates.find((w) => w.id === 'day1-first') || candidates[0];
    }
    // Best is always the client's OWN phase, never an earlier one.
    // A P2 client picking 30 minutes used to get p1b, a P4 client in
    // a deload week used to get p1b, and a bad-recovery day used to
    // get track-block-1 (Phase 1 loads, any phase). Now the pick
    // stays in the client's phase and is shortened instead: the
    // player drops 1 set on each move when the pick runs longer than
    // the cap (see activeShortened), on top of the deload and
    // recovery drops the player already applies.
    const ownPhase = candidates.filter((w) => w.phase === phase);
    const pool = ownPhase.length ? ownPhase : candidates;
    // At 4 to 6 days the best workout is the next day in the client's
    // own split (Push, Pull, Legs, Upper / Lower, or the next short
    // session), not just the longest workout of the phase. It is
    // returned even when it runs longer than the cap: it is shortened
    // in the player, not swapped for an earlier-phase workout.
    {
      const plannedW = WORKOUTS.find((w) => w.id === planned.workoutId)
        || (planned.workoutId === 'core-balance-mobility' ? CORE_BALANCE_WORKOUT : undefined)
        || (planned.workoutId === 'core-balance-mobility-light' ? CORE_BALANCE_LIGHT_WORKOUT : undefined);
      // The core, balance and mobility day is phase 1 by design: a
      // light day in any phase's split, not a strength workout.
      if (plannedW && unlocked(plannedW) && (plannedW.phase === phase || plannedW.id === 'core-balance-mobility' || plannedW.id === 'core-balance-mobility-light')) return plannedW;
    }
    // Under 4 days, Best is the next workout in the same rotation
    // Today previews (Day 1, then A, then B; long 45 and 60 minute
    // sessions alternate A and B too). The old longest-that-fits
    // pick re-picked Day 1 at 12 minutes while Today previewed the
    // 35 minute A session, so the two tabs quoted different sessions.
    // A rotation pick longer than the time cap is shortened in the
    // player, not swapped, same as the split pick above.
    if (daysPerWeek < 4) {
      const rotation = WORKOUTS.filter((w) => w.phase === phase && (w.id === 'day1-first' || w.id === `p${phase}a` || w.id === `p${phase}b`));
      const lastId = latestWorkout(doc) ? String(latestWorkout(doc)!.workoutId || '') : '';
      const lastIdx = rotation.findIndex((w) => w.id === lastId);
      const nextW = (doc.sessionMinutes === 45 || doc.sessionMinutes === 60)
        ? WORKOUTS.find((w) => w.id === planned.workoutId) || rotation[(lastIdx + 1) % Math.max(1, rotation.length)]
        : rotation[(lastIdx + 1) % Math.max(1, rotation.length)];
      if (nextW && unlocked(nextW)) return nextW;
    }
    const fits = pool.filter((w) => estFor(w) <= bestCap);
    if (fits.length) return [...fits].sort((a, b) => estFor(b) - estFor(a))[0];
    // Nothing in the client's phase fits the cap: take the shortest
    // own-phase workout and shorten it in the player.
    return [...pool].sort((a, b) => estFor(a) - estFor(b))[0];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.assessmentDone, doc.assessmentStatus, isRestDay, timeMin, phase, full, doc.workouts.length, doc.equipment, daysPerWeek, planned, vol.tier, deloadWeek, bestCap, painFlag.active]);
  // True when the Best pick runs longer than the time cap, so the
  // player shortens it by 1 set on each move.
  const bestShortened = !!best && workoutTierMinutes(best) > bestCap;
  const myTemplates = CES_TEMPLATES.filter((t) => (doc.assessment?.findings || []).includes(t.id));
  const correctiveLoggedToday = doc.quests.some((q) => (q as { kind?: string }).kind === 'corrective-day' && String(q.date || '').slice(0, 10) === todayStr);
  function logCorrectiveDay() {
    if (painFlag.active) { setNotice(painFlag.line); return; }
    if (correctiveLoggedToday) { setNotice('Fix-up day already logged today.'); return; }
    update((d) => {
      if ((d.quests || []).some((q) => (q as { kind?: string }).kind === 'corrective-day' && String(q.date || '').slice(0, 10) === todayDayKey())) return;
      d.quests.push({ id: `q${Date.now()}`, date: workoutDateIso(todayDayKey()), kind: 'corrective-day', minutes: correctivePlan.separateDayMinutes || correctivePlan.fullMinutes, xpEarned: 10 });
      d.xp += 10;
      d.mana = Math.min(10, d.mana + 1);
    });
    setNotice('Fix-up day logged. +10 XP. It does not count as a strength workout, so your rest days still count.');
    toast('Fix-up day logged.');
  }
  // Mistap remedy for rest day and fix-up day logs.
  function undoDayLog(kind: 'rest-day' | 'corrective-day', xp: number, label: string) {
    update((d) => {
      const idx = [...(d.quests || [])].map((q, i) => ({ q, i }))
        .filter(({ q }) => (q as { kind?: string }).kind === kind && String(q.date || '').slice(0, 10) === todayDayKey())
        .pop()?.i;
      if (idx === undefined) return;
      // Take back what the entry itself stamped it paid; the xp
      // argument is the fallback for entries logged before stamps.
      const stamped = Number((d.quests[idx] as { xpEarned?: unknown }).xpEarned);
      d.quests.splice(idx, 1);
      d.xp = Math.max(0, d.xp - (Number.isFinite(stamped) && stamped > 0 ? stamped : xp));
      d.mana = Math.max(0, d.mana - 1);
    });
    setConfirmUndoDay(null);
    setNotice(`${label} undone. You can log it again today.`);
    toast(`${label} undone.`);
  }
  const undoDayBlock = (kind: 'rest-day' | 'corrective-day', xp: number, label: string) => (
    confirmUndoDay === kind ? (
      <span className="row" style={{ marginTop: 8 }}>
        <span>Undo {label}? The XP comes back off.</span>
        <button className="primary" onClick={() => setConfirmUndoDay(null)}>Keep it logged</button>
        <button onClick={() => undoDayLog(kind, xp, label)}>Yes, undo it</button>
      </span>
    ) : (
      <div style={{ marginTop: 8 }}>
        <button onClick={() => setConfirmUndoDay(kind)}>Tapped by mistake? Undo {label}</button>
      </div>
    )
  );
  // Delete a mistapped finished workout from history. The confirm
  // names the workout and its day and spells out exactly what comes
  // back off, from the receipt stamped at finish. A legacy entry
  // with no receipt deletes entry-only, and the copy says so.
  const deleteConsequences = (w: (typeof doc.workouts)[number]): string => {
    const receipt = workoutReceiptOf(w);
    if (!receipt) {
      return 'Only this history entry is deleted. Its XP, mana, personal records, badges, and gear stay, because this older entry has no reward receipt, so the app cannot tell exactly what it paid.';
    }
    const prLabel = (key: string) => {
      const [exercise, weight, reps] = key.split('|');
      return exercise && weight ? `${exercise} ${weight} lb x ${reps}` : key;
    };
    const badgeName = (id: string) => BADGES.find((b) => b.id === id)?.name || id;
    const gearName = (id: string) => ARMOR.find((a) => a.id === id)?.name || id;
    const sameDay = String(w.date || '').slice(0, 10) === todayDayKey();
    const parts = [
      receipt.xpEarned > 0
        ? `${receipt.xpEarned} XP comes off`
        : 'No XP comes off, because this workout earned 0 XP',
      receipt.manaAwarded > 0 && sameDay
        ? `${receipt.manaAwarded} mana comes off`
        : receipt.manaAwarded > 0
          ? 'mana does not change, because mana refills each day and this workout was not today'
          : 'no mana changes',
      receipt.prKeys.length
        ? `personal record${receipt.prKeys.length === 1 ? '' : 's'} removed: ${receipt.prKeys.map(prLabel).join(', ')}`
        : 'no personal records are removed',
      receipt.badgesEarned.length
        ? `badge${receipt.badgesEarned.length === 1 ? '' : 's'} removed: ${receipt.badgesEarned.map(badgeName).join(', ')}`
        : 'no badges are removed',
      receipt.gearEarned.length
        ? `gear removed: ${receipt.gearEarned.map(gearName).join(', ')}`
        : 'no gear is removed',
    ];
    return `${parts.join('; ')}.`;
  };
  function deleteHistoryWorkout(w: (typeof doc.workouts)[number]) {
    const title = String(w.title || w.workoutId || 'Workout');
    const receipt = workoutReceiptOf(w);
    update((d) => { deleteWorkoutFromDoc(d, String(w.id)); });
    setConfirmDeleteId(null);
    if (editId === w.id) setEditId(null);
    setHistoryMsg(receipt
      ? `${title} on ${friendlyDayLabel(String(w.date || ''))} deleted. The XP and rewards it paid came back off.`
      : `${title} on ${friendlyDayLabel(String(w.date || ''))} deleted from history. Its XP, badges, and gear stayed, because that older entry had no reward receipt.`);
    toast('Workout deleted.');
  }
  // Quick date chips (Today / Yesterday / weekday names) above each
  // backdating date input; the picked chip reads as picked.
  const dateChips = (value: string, pick: (day: string) => void) => (
    <div className="row" style={{ margin: '4px 0' }}>
      {dateChipOptions().map((chip) => (
        <button
          key={chip.day}
          type="button"
          aria-pressed={value === chip.day}
          onClick={() => pick(chip.day)}
          style={value === chip.day ? { background: '#124571', color: '#fff' } : {}}
        >
          {chip.label}{value === chip.day ? ' (picked)' : ''}
        </button>
      ))}
    </div>
  );
  const startedAt = useRef(Date.now());

  useEffect(() => {
    if (!restRunning || !restEndsAt) return undefined;
    const tick = () => {
      const left = Math.max(0, Math.ceil((restEndsAt - Date.now()) / 1000));
      setRestLeft(left);
      if (left === 0) {
        setRestRunning(false);
        setRestEndsAt(null);
        setRestDone(true);
        // Chime and buzz once per rest. This tick is the only path
        // that signals: Skip rest, Pause, Undo, and editing a set
        // never reach it, so none of them makes a sound.
        if (restChimedForRef.current !== restEndsAt) {
          restChimedForRef.current = restEndsAt;
          playRestChime();
          if (navigator.vibrate) navigator.vibrate(250);
        }
        update((d) => { if (d.sessions?.rest) { d.sessions.rest = { endsAt: null, left: 0, running: false, label: d.sessions.rest.label }; } });
      }
    };
    tick();
    timerRef.current = window.setInterval(tick, 250);
    // Coming back to the tab ticks right away instead of waiting on
    // a throttled interval, so a rest that ended while the phone was
    // locked or the tab was hidden shows done and chimes at once.
    const onVisible = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restRunning, restEndsAt]);

  // Save the session (step, logged sets, rest) in one write, so
  // leaving, locking the phone, or switching tabs loses nothing.
  function persistSession(nextLog: Record<string, LogEntry>, nextStep: number, rest: RestState | null) {
    update((d) => {
      if (!d.sessions) return;
      d.sessions.step = nextStep;
      d.sessions.log = nextLog as never;
      d.sessions.rest = rest;
    });
  }

  function startRest(seconds: number, label: string, nextLog: Record<string, LogEntry>, atStep: number) {
    const endsAt = Date.now() + seconds * 1000;
    setRestLeft(seconds);
    setRestEndsAt(endsAt);
    setRestRunning(true);
    setRestDone(false);
    setRestLabel(label);
    persistSession(nextLog, atStep, { endsAt, left: seconds, running: true, label });
  }

  // Move to any exercise (Previous, Next, or the exercise list).
  // Logged sets and a running rest timer are kept exactly as they
  // are; only the step changes, and it saves right away.
  function goToStep(ns: number) {
    setStep(ns);
    setEditingSet(null);
    persistSession(log, ns, restRunning && restEndsAt
      ? { endsAt: restEndsAt, left: restLeft, running: true, label: restLabel }
      : restLeft > 0 || restDone
        ? { endsAt: null, left: restLeft, running: false, label: restLabel }
        : null);
  }

  function clearRest(nextLog: Record<string, LogEntry>, atStep: number) {
    setRestLeft(0);
    setRestEndsAt(null);
    setRestRunning(false);
    setRestDone(false);
    setRestLabel('');
    persistSession(nextLog, atStep, null);
  }

  // Every planned workout, all styles: the player, resume, the split
  // display, and the "Workouts for Phase {phase}" list all look a
  // workout up here by id. Push / Pull / Legs and Upper / Lower are
  // spread in from their own arrays, and data.ts also pushes them
  // into WORKOUTS, so the concatenation holds each of those sessions
  // twice. Deduped by id (first occurrence wins) so each session
  // shows once in the list; by-id lookups are unchanged.
  const ALL_WORKOUTS: Workout[] = useMemo(() => dedupeWorkoutsById([...WORKOUTS, ...PPL_WORKOUTS, ...UPPER_LOWER_WORKOUTS, CORE_BALANCE_WORKOUT, CORE_BALANCE_LIGHT_WORKOUT]), []);
  const active: Workout | undefined = useMemo(() => {
    const found = ALL_WORKOUTS.find((w) => w.id === resolveWorkoutId(activeId || ''));
    if (found) return found;
    const track = REFERENCE_TRACKS.find((t) => t.id === activeId);
    return track ? { id: track.id, title: track.name, phase: track.phase ?? phase, day: 'Reference track', minutes: track.minutes, exercises: track.exercises, note: track.blurb } : undefined;
  }, [activeId, ALL_WORKOUTS, phase]);

  // Keep the screen awake for the whole workout session (Dec 19,
  // 2026), not just while rest runs: the phone sits propped up at
  // the gym, and a screen that locks during a set or while reading
  // the demo is the same annoyance as one that locks during rest,
  // with the chime lost behind the lock screen. Session wide is
  // also one request instead of one per rest. Released on Leave,
  // on Finish, and when this tab unmounts; asked for again when
  // the client comes back to the tab mid workout, because the
  // browser drops the lock whenever the page hides. Browsers
  // without the Wake Lock API (older iOS, and home screen apps
  // before iOS 18.4) just keep the old behavior, silently. No copy
  // promises the screen stays on, because it may not.
  const sessionActive = !!active;
  useEffect(() => {
    if (!sessionActive) return undefined;
    type WakeLockSentinelLike = {
      released: boolean;
      release: () => Promise<void>;
      addEventListener: (type: 'release', listener: () => void) => void;
    };
    const wakeLock = (navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    }).wakeLock;
    if (!wakeLock) return undefined;
    let sentinel: WakeLockSentinelLike | null = null;
    let requesting = false;
    let cancelled = false;
    const request = async () => {
      if (cancelled || requesting || document.visibilityState !== 'visible') return;
      if (sentinel && !sentinel.released) return;
      sentinel = null;
      requesting = true;
      try {
        const next = await wakeLock.request('screen');
        if (cancelled) {
          void next.release().catch(() => undefined);
          return;
        }
        sentinel = next;
        next.addEventListener('release', () => { if (sentinel === next) sentinel = null; });
      } catch {
        // Denied or unsupported right now (hidden page, low battery
        // rules, older browser). Fail silently; the workout and the
        // rest timer work exactly as before.
      } finally {
        requesting = false;
      }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void request(); };
    void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      const held = sentinel;
      sentinel = null;
      if (held && !held.released) void held.release().catch(() => undefined);
    };
  }, [sessionActive]);

  function startWorkout(w: Workout, opts?: { shorten?: boolean; force?: boolean }) {
    if (!doc.assessmentDone) {
      setNotice('Do the assessment first. It sets your starting phase.');
      return;
    }
    if (!assessmentApproved(doc)) {
      setNotice('Assessment waiting for Derek to review. Your workouts unlock once he approves it.');
      return;
    }
    if (correctiveBlock && !isLightDay(w)) {
      setNotice(CORRECTIVE_BLOCK_LINE);
      return;
    }
    if (painFlag.active) {
      setNotice(painFlag.line);
      return;
    }
    const restGate = restGateFor(w);
    if (restGate.blocked) {
      setNotice(restGate.line);
      return;
    }
    if (w.phase === 4 && !hasCleanApprovedRetestWeek(doc, 12)) {
      setNotice('Phase 4 unlocks after Phase 3 and your Week 12 retest is approved by Derek with clean form.');
      return;
    }
    if (w.phase === 5) {
      const clean = hasCleanApprovedRetest(doc);
      if (!clean || !doc.phase5Approved) {
        setNotice('Phase 5 is locked until a clean-form retest and Derek approves it in Coach.');
        return;
      }
    }
    // Phase leak guard: a workout from a later phase than the client's
    // current phase can never start, even if a button for it is
    // reachable from the list, the split, or a resume. Phase 4 and 5
    // have their own messages above.
    if (w.phase > phase) {
      setNotice(`That workout is from Phase ${w.phase}. You are on Phase ${phase} right now.`);
      return;
    }
    if (!full && w.id !== 'day1-first') {
      setNotice('Week 2 and later workouts need the trial or beta access. Start the trial or enter your beta code on Today.');
      return;
    }
    // Starting a different workout must not silently throw away a
    // partway workout and its logged sets. Ask first, in the list.
    const savedOther = doc.sessions && doc.sessions.workoutId !== w.id ? doc.sessions : null;
    const savedOtherHasWork = !!savedOther && ((savedOther.step || 0) > 0 || Object.keys(savedOther.log || {}).length > 0);
    if (savedOtherHasWork && !opts?.force) {
      setPendingStart({ workout: w, shorten: !!opts?.shorten });
      setNotice('You have a workout partway. Starting a different one throws away your spot and logged sets in it. Pick below.');
      return;
    }
    setPendingStart(null);
    saveBusyRef.current = false;
    // Start and Resume are taps, so unlock the rest chime here too.
    // That covers a restored rest that ends before the first set.
    unlockRestAudio();
    setNotice('');
    setConfirmFinish(false);
    setConfirmUndoSet(false);
    setConfirmSkipStep(null);
    setHurtsReplacement(null);
    // Shortened Best pick: the player drops 1 set on each move.
    // Every other start runs the workout as written.
    setActiveShortened(!!opts?.shorten);
    // Resume where the client left off: keep the saved step and the
    // weights and reps already logged, instead of starting over.
    const saved = doc.sessions?.workoutId === w.id ? doc.sessions : null;
    if (!saved) {
      // A fresh start clears the last workout's ticks, swaps, and
      // typed-but-not-logged numbers. A resume keeps all of them.
      setWarmupDone(false);
      setCooldownDone(false);
      setFinisherDone(false);
      setTodayOnlySwap({});
      setRegressionPick({});
      setDraft({});
      setFinishMinutes('');
      writeSessionDraft('workout-ticks', null);
    }
    setActiveId(w.id);
    setWorkoutDate(todayDayKey());
    setStep(saved ? saved.step : 0);
    setLog((saved?.log as Record<string, LogEntry>) || {});
    const sr = saved?.rest || null;
    if (sr?.running && sr.endsAt && sr.endsAt > Date.now()) {
      setRestEndsAt(sr.endsAt);
      setRestLeft(Math.ceil((sr.endsAt - Date.now()) / 1000));
      setRestRunning(true);
      setRestDone(false);
      setRestLabel(sr.label);
    } else {
      setRestEndsAt(null);
      setRestLeft(sr && !sr.running ? sr.left || 0 : 0);
      setRestRunning(false);
      setRestDone(!!(sr && !sr.running && sr.left === 0 && sr.label));
      setRestLabel(sr?.label || '');
    }
    startedAt.current = Date.now();
    update((d) => {
      d.sessions = { workoutId: w.id, step: saved ? saved.step : 0, log: saved ? saved.log : {}, startedAt: new Date().toISOString(), rest: sr };
    });
  }

  function completeWorkout(minutesOverride?: number) {
    if (!active || saveBusyRef.current) return;
    const loggedSetCount = Object.values(log).reduce((n, entry) => n + setsOf(entry).length, 0);
    if (loggedSetCount === 0) {
      setNotice('No sets are logged yet, so there is nothing to finish or save. Log at least one set, or tap Leave, spot saved and discard it later if you did not train. An empty workout earns no XP.');
      setConfirmFinish(false);
      return;
    }
    const dateRange = workoutDateRange();
    if (!workoutDate || workoutDate < dateRange.min || workoutDate > dateRange.max) {
      setNotice('Pick the day you did this workout: today, or up to 7 days ago. Then tap Finish workout again. Your logged sets are still saved.');
      return;
    }
    // Backdating: the workout counts on the day it was done, not the
    // day it was logged. Clamped to today back to 7 days ago, no future
    // dates, no older dates. Stamped at midday UTC so the day never
    // shifts with timezone.
    const chosenDay = clampWorkoutDate(workoutDate);
    const chosenIso = workoutDateIso(chosenDay);
    const backdated = chosenDay !== todayDayKey();
    // First completion of the day earns full XP. A repeat workout the
    // same day, and a backdated workout, earn no XP and no mana (the
    // cardio rule, Dec 5, 2026): the workout still saves, and PRs are
    // still recorded, but the level reward comes once a day.
    const alreadyTrainedToday = (doc.workouts || []).some((w) => localDayKeyOf(String(w.date)) === todayDayKey());
    const earnsXp = !backdated && !alreadyTrainedToday;
    const elapsedMinutes = Math.round((Date.now() - startedAt.current) / 60000);
    // Blank minutes: use the clock when it makes sense. A workout
    // resumed the next day would read as many hours, so fall back to
    // the plan estimate and say so in the saved message.
    const minutesEstimated = minutesOverride === undefined && (elapsedMinutes < 1 || elapsedMinutes > 180);
    const minutes = minutesOverride ?? (minutesEstimated ? estFor(active) : elapsedMinutes);
    if (!Number.isInteger(minutes)) {
      setNotice('Enter how long the workout took in whole minutes, like 30. Then tap Finish workout again.');
      return;
    }
    // Sanity caps (audit item 9): a typo like 999 lb or 999 minutes is
    // stopped here with a plain reason, before anything saves, so the
    // client can fix the number instead of losing the log.
    const minutesCheck = sanityCheck('sessionMinutes', minutes);
    if (!minutesCheck.ok || minutes <= 0) {
      setNotice(minutes <= 0 ? 'Enter how long the workout took, in minutes above 0.' : minutesCheck.reason);
      return;
    }
    for (const ex of active.exercises) {
      const entry = log[ex.id];
      if (!entry) continue;
      if (entry.w) {
        const wCheck = sanityCheck('weightLb', entry.w);
        if (!wCheck.ok) { setNotice(`${ex.name}: ${wCheck.reason}`); return; }
      }
      if (entry.r) {
        const rCheck = sanityCheck('reps', entry.r);
        if (!rCheck.ok) { setNotice(`${ex.name}: ${rCheck.reason}`); return; }
      }
      if (entry.s) {
        const sCheck = sanityCheck('reps', entry.s);
        if (!sCheck.ok) { setNotice(`${ex.name} sets: ${sCheck.reason}`); return; }
      }
    }
    // Companion bonuses, only if that companion is met. Small, +5 XP each.
    const met = metCompanionIds(doc);
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const workoutsThisWeek = doc.workouts.filter((w) => new Date(String(w.date)).getTime() >= weekAgo).length;
    const bonusNames: string[] = [];
    let bonus = 0;
    if (met.has('bram') && workoutsThisWeek === 0) { bonus += 5; bonusNames.push('Bram'); }
    if (met.has('ash') && workoutsThisWeek >= 1) { bonus += 5; bonusNames.push('Ash'); }
    if (met.has('rowan') && minutes >= estFor(active) * 0.8) { bonus += 5; bonusNames.push('Rowan'); }
    // Personal records (audit item 9): a PR beats the all-time best on
    // that move, judged by evaluatePr before this log saves. The first
    // log on a move is a baseline, never a PR, so workout 1 cannot dump
    // PR badges and gear, and a deload-then-return to an old weight is
    // not a new PR. Each true PR is +10 XP and shows on Progress.
    // On an adjusted low day, or strength done on a picked light day,
    // the copy said no PR attempt, so a heavier log saves as history
    // only: no PR entry, no PR XP, no Ansel bonus, and awardBadges
    // sees no new PR for badges or gear. A full-plan override, a good
    // day, and a backdated log count PRs as before.
    const suppressPr = prSuppressedForRecovery(vol.tier, volChoice, backdated);
    const prEntries: { exercise: string; weight: number; reps: number; date: string }[] = [];
    const prNames: string[] = [];
    const baselineNames: string[] = [];
    for (const ex of active.exercises) {
      const entry = log[ex.id];
      if (!entry || !entry.w) continue;
      const verdict = evaluatePr(doc, { exerciseId: ex.id, exerciseName: ex.name, weight: entry.w, reps: entry.r });
      if (verdict.isPr && !suppressPr) {
        prNames.push(ex.name);
        prEntries.push({ exercise: ex.name, weight: Number(entry.w), reps: Number(entry.r) || 0, date: chosenIso });
      } else if (verdict.isBaseline) {
        baselineNames.push(ex.name);
      }
    }
    const prCount = prNames.length;
    // Ansel cheers a PR: +5 XP once per workout with a new personal record.
    if (met.has('ansel') && prCount > 0) { bonus += 5; bonusNames.push('Ansel'); }
    // Goal finisher: +5 XP, paid at finish and only when the workout
    // itself earns XP, so a second workout the same day or a backdated
    // workout earns nothing from the finisher either (Dec 7, 2026).
    const finisherXp = finisherDone && earnsXp ? 5 : 0;
    // Sleep, energy, and recovery record on the workout itself, so
    // Coach sees the adjustment even when the client never tapped a
    // choice button and just did the adjusted workout. XP is the
    // same adjusted or full: no penalty for a low day.
    const finishDose = doseFor(active, activeShortened ? bestCap : pickMinutes);
    const recoveryAdjustment = (vol.tier === 'ok' || vol.tier === 'bad') && !backdated ? {
      tier: vol.tier,
      choice: volChoice,
      sleepHours: vol.sleepHours,
      energy: vol.energy,
      recovery: vol.recovery,
      setsTrimmed: finishDose.setsTrimmed,
      minutesFull: finishDose.estFull,
      minutesAdjusted: finishDose.est,
    } : undefined;
    saveBusyRef.current = true;
    const xpEarned = earnsXp ? 50 + bonus + prCount * 10 + finisherXp : 0;
    const entry: Record<string, unknown> & { id: string; date: string } = {
      id: `w${Date.now()}`,
      date: chosenIso,
      workoutId: active.id,
      title: active.title,
      minutes,
      duration_minutes: minutes,
      log,
      ...(recoveryAdjustment ? { recoveryAdjustment } : {}),
    };
    update((d) => {
      // Reward receipt: diff badges and gear across this finish, so
      // deleting a mistapped workout from history can take back
      // exactly what it paid. Gear diffs through earnedArmorIds,
      // the same set the save unions into the ever-earned record.
      const badgesBefore = new Set(d.badges || []);
      const gearBefore = new Set(earnedArmorIds(d));
      const manaBefore = d.mana || 0;
      d.workouts.push(entry);
      d.sessions = null;
      // lastWorkoutDate is the LATEST workout date, not blindly today:
      // a backdated workout must not mark today as trained, and must
      // not move the latest date backwards when a newer workout exists.
      d.lastWorkoutDate = latestWorkoutDate(d);
      if (earnsXp) d.mana = Math.min(10, d.mana + 2);
      // Only true PRs are stored. A baseline lives in the workout log
      // itself, which is the number to beat next time.
      for (const pr of prEntries) d.prs.push(pr);
      if (earnsXp) d.xp += xpEarned;
      awardBadges(d);
      entry.receipt = {
        xpEarned,
        manaAwarded: earnsXp ? Math.max(0, Math.min(10, manaBefore + 2) - manaBefore) : 0,
        prKeys: prEntries.map(prKeyFor),
        badgesEarned: (d.badges || []).filter((b) => !badgesBefore.has(b)),
        gearEarned: earnedArmorIds(d).filter((g) => !gearBefore.has(g)),
      };
    });
    setActiveId(null);
    setActiveShortened(false);
    setConfirmFinish(false);
    setLog({});
    setDraft({});
    setFinishMinutes('');
    writeSessionDraft('workout-ticks', null);
    setRestLeft(0);
    setRestRunning(false);
    setRestEndsAt(null);
    setRestDone(false);
    setRestLabel('');
    setWorkoutDate(todayDayKey());
    const minuteWord = minutes === 1 ? 'minute' : 'minutes';
    const xpParts: string[] = [];
    if (bonusNames.length) xpParts.push(`+5 XP from ${bonusNames.join(' and ')}`);
    if (finisherXp) xpParts.push('+5 XP from the goal finisher');
    const noXpWhy = backdated
      ? ' Workouts logged for a past day earn no XP or mana.'
      : ' Your first workout today already earned the XP, so a second one earns none.';
    const manaAwarded = earnsXp ? Math.min(2, Math.max(0, 10 - doc.mana)) : 0;
    const baselineText = baselineNames.length
      ? suppressPr
        ? ` First log on ${baselineNames.join(', ')}: that is your starting point, recorded today.`
        : ` First log on ${baselineNames.join(', ')}: that is your starting point, not a record yet. Beat it next time for a personal record.`
      : '';
    const adjustedText = recoveryAdjustment && recoveryAdjustment.choice === 'adjusted'
      ? ` Adjusted for sleep, energy, and recovery${earnsXp ? ', full XP, no penalty' : ''}. No PR counted today. Weekly sets may land under target, and that is fine.`
      : recoveryAdjustment && recoveryAdjustment.choice === 'light-day'
        ? ` Light day picked, strength done anyway${earnsXp ? ', full XP, no penalty' : ''}. No PR counted today. Derek sees the choice.`
        : recoveryAdjustment && recoveryAdjustment.choice === 'full-plan'
          ? ' Full plan done on a low sleep, energy, or recovery day. Derek sees the choice.'
          : '';
    const savedText = `Workout saved${backdated ? ` for ${friendlyDayLabel(chosenDay)}` : ''}. ${minutes} ${minuteWord}${minutesEstimated ? ' (estimated from the plan, edit it in Workout history below if it was different)' : ''}, +${xpEarned} XP.${adjustedText}${earnsXp ? `${xpParts.length ? ` Includes ${xpParts.join(' and ')}.` : ''}${prCount ? ` New PR${prCount === 1 ? '' : 's'}: ${prNames.join(', ')} (+10 XP each).` : ''}${manaAwarded ? ` Mana +${manaAwarded}.` : ''}` : `${noXpWhy}${prCount ? ` New PR${prCount === 1 ? '' : 's'} recorded: ${prNames.join(', ')}.` : ''}`}${baselineText} Saved by mistake? Delete it in Workout history below and its rewards come back off.`;
    setNotice(savedText);
    toast(`Workout saved. ${minutes} ${minuteWord}.`);
  }

  // Custom workout: moves the client can do with their gear, resolved
  // the same way as a planned workout (a move they cannot do is swapped
  // for one they can, and a move they flagged as disliked or hurting is
  // left out). One entry per move, sorted by name so it is easy to find.
  const customOptions = useMemo(() => {
    const flagged = new Set([...(doc.dislikedExercises || []), ...(doc.hurtExercises || [])]);
    const seen = new Set<string>();
    const out: { id: string; name: string; reps: string; restSec: number; swappedFrom: string | null }[] = [];
    for (const ex of ALL_EXERCISES) {
      const resolved = resolveExercise(ex, doc.equipment);
      if (resolved.unavailable) continue;
      const done = resolved.exercise;
      if (flagged.has(done.id)) continue;
      if (contraReason(done.name, doc)) continue;
      if (seen.has(done.id)) continue;
      seen.add(done.id);
      out.push({ id: done.id, name: done.name, reps: done.reps, restSec: done.restSec, swappedFrom: resolved.swappedFrom });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }, [doc.equipment, doc.dislikedExercises, doc.hurtExercises, doc.healthFlags, doc.contraindications]);

  function addCustomRow() {
    const used = new Set(customRows.map((r) => r.exerciseId));
    const next = customOptions.find((o) => !used.has(o.id));
    if (!next) return;
    customKey.current += 1;
    setCustomRows((rows) => [...rows, { key: customKey.current, exerciseId: next.id, w: '', s: '', r: '', rest: String(next.restSec) }]);
  }

  // The client's most recent move: the last move logged in their
  // latest workout by date. Custom workouts count too: their log holds
  // the moves in the order they were logged.
  function mostRecentMoveId(): string | null {
    const workouts = [...(doc.workouts || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    for (const w of workouts) {
      const log = (w as { log?: Record<string, unknown> }).log;
      if (log) {
        const keys = Object.keys(log);
        if (keys.length > 0) return keys[keys.length - 1];
      }
    }
    return null;
  }

  // Open the form with 3 rows (Derek, Nov 25, 2026), so it is obvious
  // more than one move can be logged. The first row is pre-filled with
  // the client's most recent move, so logging the same move again
  // costs no search. Built in one setState call so the picks do not
  // collide on the same first move.
  function openCustom() {
    // The form must not open and then refuse the save: the same gates
    // as saveCustomWorkout are checked here, before any row is shown.
    const blocked = customLogBlockedReason();
    if (blocked) {
      setNotice(blocked);
      return;
    }
    setShowCustom(true);
    setCustomDate(todayDayKey());
    saveBusyRef.current = false;
    if (customRows.length > 0) {
      if (customRows.some((r) => r.w || r.s || r.r)) setNotice('Your half-typed workout is still here. Finish it below, or tap Cancel to throw it away.');
      return;
    }
    const used = new Set<string>();
    const rows: { key: number; exerciseId: string; w: string; s: string; r: string; rest: string }[] = [];
    const firstOpt = (() => {
      const id = mostRecentMoveId();
      return id ? customOptions.find((o) => o.id === id) : undefined;
    })();
    if (firstOpt) {
      used.add(firstOpt.id);
      customKey.current += 1;
      rows.push({ key: customKey.current, exerciseId: firstOpt.id, w: '', s: '', r: '', rest: String(firstOpt.restSec) });
    }
    for (let i = rows.length; i < 3; i++) {
      const next = customOptions.find((o) => !used.has(o.id));
      if (!next) break;
      used.add(next.id);
      customKey.current += 1;
      rows.push({ key: customKey.current, exerciseId: next.id, w: '', s: '', r: '', rest: String(next.restSec) });
    }
    setCustomRows(rows);
  }

  function saveCustomWorkout() {
    if (!doc.assessmentDone) {
      setNotice('Do the assessment first. It sets your starting phase.');
      return;
    }
    if (!assessmentApproved(doc)) {
      setNotice('Assessment waiting for Derek to review. Your workouts unlock once he approves it.');
      return;
    }
    if (correctiveBlock) {
      setNotice(CORRECTIVE_BLOCK_LINE);
      return;
    }
    if (painFlag.active) {
      setNotice(painFlag.line);
      return;
    }
    if (!full) {
      setNotice('Week 2 and later workouts need the trial or beta access. Start the trial or enter your beta code on Today.');
      return;
    }
    // Only rows with a move picked and at least 1 set count. Weight may
    // be blank for bodyweight moves; rest defaults to the move's rest.
    if (saveBusyRef.current) return;
    const customRange = workoutDateRange();
    if (!customDate || customDate < customRange.min || customDate > customRange.max) {
      setNotice('Pick the day you did this workout: today, or up to 7 days ago. Then tap Save my workout again. Nothing you typed is lost.');
      return;
    }
    const rows = customRows.filter((r) => r.exerciseId && (Number(r.s) || 0) > 0);
    if (rows.length === 0) {
      setNotice('Add at least one move with sets done to save your workout. Type the sets on a row below, then tap Save my workout.');
      return;
    }
    const seenMoves = new Set<string>();
    for (const r of rows) {
      const name = customOptions.find((o) => o.id === r.exerciseId)?.name || r.exerciseId;
      if (seenMoves.has(r.exerciseId)) {
        setNotice(`${name} is on two rows. Put all its sets on one row, and remove the other row.`);
        return;
      }
      seenMoves.add(r.exerciseId);
      if (!r.r.trim()) {
        setNotice(`Add reps done for ${name}, or remove that row. Then tap Save my workout again.`);
        return;
      }
      for (const [value, label] of [[r.s, 'sets'], [r.r, 'reps']] as const) {
        if (!/^\d+$/.test(value.trim())) {
          setNotice(`${name} ${label}: enter a whole number, like 3. Then tap Save my workout again.`);
          return;
        }
      }
      if (r.rest.trim() && (!/^\d+$/.test(r.rest.trim()) || Number(r.rest) > 600)) {
        setNotice(`${name} rest: enter seconds between sets as a whole number up to 600, like 60. Or leave it blank.`);
        return;
      }
      if (r.w.trim() && Number(r.w) === 0) {
        setNotice(`${name} weight: 0 does not count. Leave weight blank for a bodyweight move, or enter the weight in pounds.`);
        return;
      }
    }
    // Sanity caps, same as a planned workout: stop a typo with a plain
    // reason before anything saves.
    if (customMinutes && !/^\d+$/.test(customMinutes.trim())) {
      setNotice('Enter how long the workout took in whole minutes, like 30. Or leave it blank and it counts as 30 minutes.');
      return;
    }
    if (customMinutes) {
      const mCheck = sanityCheck('sessionMinutes', customMinutes);
      if (!mCheck.ok || Number(customMinutes) <= 0) {
        setNotice(Number(customMinutes) <= 0 ? 'Enter how long the workout took, in minutes above 0.' : mCheck.reason);
        return;
      }
    }
    for (const r of rows) {
      const name = customOptions.find((o) => o.id === r.exerciseId)?.name || r.exerciseId;
      if (r.w) {
        const wCheck = sanityCheck('weightLb', r.w);
        if (!wCheck.ok) { setNotice(`${name}: ${wCheck.reason}`); return; }
      }
      for (const [value, label] of [[r.s, 'sets'], [r.r, 'reps']] as const) {
        if (!value) continue;
        const check = sanityCheck('reps', value);
        if (!check.ok) { setNotice(`${name} ${label}: ${check.reason}`); return; }
      }
    }
    const minutes = customMinutes ? Number(customMinutes) : 30;
    // Same backdating window as a planned workout: the workout counts
    // on the day it was done, not the day it was logged.
    const chosenDay = clampWorkoutDate(customDate);
    const chosenIso = workoutDateIso(chosenDay);
    const backdated = chosenDay !== todayDayKey();
    // Same once-a-day XP rule as a planned workout: first completion
    // of the day earns full XP; a repeat the same day, or a backdated
    // one, earns no XP and no mana. The workout still saves.
    const alreadyTrainedToday = (doc.workouts || []).some((w) => localDayKeyOf(String(w.date)) === todayDayKey());
    const earnsXp = !backdated && !alreadyTrainedToday;
    const log: Record<string, { w: string; s: string; r: string; rest: string }> = {};
    for (const r of rows) {
      const opt = customOptions.find((o) => o.id === r.exerciseId);
      log[r.exerciseId] = { w: r.w, s: r.s, r: r.r, rest: r.rest || String(opt?.restSec ?? 60) };
    }
    // Companion bonuses, same as a planned workout. Rowan is left out:
    // it compares minutes to the planned workout length, and a custom
    // workout has no planned length to compare against.
    const met = metCompanionIds(doc);
    const workoutsThisWeek = doc.workouts.filter((w) => new Date(String(w.date)).getTime() >= weekAgo).length;
    const bonusNames: string[] = [];
    let bonus = 0;
    if (met.has('bram') && workoutsThisWeek === 0) { bonus += 5; bonusNames.push('Bram'); }
    if (met.has('ash') && workoutsThisWeek >= 1) { bonus += 5; bonusNames.push('Ash'); }
    // Personal records, judged against the all-time best by
    // evaluatePr, same as a planned workout. First log is a baseline.
    // A custom workout can be logged on an adjusted low day or a
    // picked light day (only pain and the other gates block it), so
    // the same no PR attempt rule applies here: history saves, no PR
    // entry, PR XP, Ansel bonus, or PR badge or gear.
    const suppressPr = prSuppressedForRecovery(vol.tier, volChoice, backdated);
    const prEntries: { exercise: string; weight: number; reps: number; date: string }[] = [];
    const prNames: string[] = [];
    const baselineNames: string[] = [];
    for (const r of rows) {
      if (!r.w) continue;
      const name = customOptions.find((o) => o.id === r.exerciseId)?.name || r.exerciseId;
      const verdict = evaluatePr(doc, { exerciseId: r.exerciseId, exerciseName: name, weight: r.w, reps: r.r });
      if (verdict.isPr && !suppressPr) {
        prNames.push(name);
        prEntries.push({ exercise: name, weight: Number(r.w), reps: Number(r.r) || 0, date: chosenIso });
      } else if (verdict.isBaseline) {
        baselineNames.push(name);
      }
    }
    const prCount = prNames.length;
    if (met.has('ansel') && prCount > 0) { bonus += 5; bonusNames.push('Ansel'); }
    saveBusyRef.current = true;
    const hadUnfinished = !!doc.sessions;
    const xpEarned = earnsXp ? 50 + bonus + prCount * 10 : 0;
    const entry: Record<string, unknown> & { id: string; date: string } = {
      id: `w${Date.now()}`,
      date: chosenIso,
      workoutId: CUSTOM_WORKOUT_ID,
      title: CUSTOM_WORKOUT_TITLE,
      minutes,
      duration_minutes: minutes,
      log,
      custom: true,
      // Groups hit, most sets first: drives the split rotation and
      // tells Derek at a glance what the workout was.
      customGroups: customGroupsForLog(log),
    };
    update((d) => {
      // Reward receipt, same diff as a planned workout finish, so a
      // mistapped custom workout deletes cleanly from history.
      const badgesBefore = new Set(d.badges || []);
      const gearBefore = new Set(earnedArmorIds(d));
      const manaBefore = d.mana || 0;
      d.workouts.push(entry);
      // An unfinished planned workout keeps its spot. Logging a
      // custom workout must not throw it away.
      d.lastWorkoutDate = latestWorkoutDate(d);
      if (earnsXp) d.mana = Math.min(10, d.mana + 2);
      for (const pr of prEntries) d.prs.push(pr);
      if (earnsXp) d.xp += xpEarned;
      awardBadges(d);
      entry.receipt = {
        xpEarned,
        manaAwarded: earnsXp ? Math.max(0, Math.min(10, manaBefore + 2) - manaBefore) : 0,
        prKeys: prEntries.map(prKeyFor),
        badgesEarned: (d.badges || []).filter((b) => !badgesBefore.has(b)),
        gearEarned: earnedArmorIds(d).filter((g) => !gearBefore.has(g)),
      };
    });
    setCustomRows([]);
    setCustomSearch({});
    setCustomMinutes('');
    setCustomDate(todayDayKey());
    setShowCustom(false);
    const minuteWord = minutes === 1 ? 'minute' : 'minutes';
    const noXpWhy = backdated
      ? ' Workouts logged for a past day earn no XP or mana.'
      : ' Your first workout today already earned the XP, so a second one earns none.';
    const manaAwarded = earnsXp ? Math.min(2, Math.max(0, 10 - doc.mana)) : 0;
    const baselineText = baselineNames.length
      ? suppressPr
        ? ` First log on ${baselineNames.join(', ')}: that is your starting point, recorded today.`
        : ` First log on ${baselineNames.join(', ')}: that is your starting point, not a record yet. Beat it next time for a personal record.`
      : '';
    const adjustedText = suppressPr
      ? volChoice === 'light-day'
        ? ` Light day picked, strength done anyway${earnsXp ? ', full XP, no penalty' : ''}. No PR counted today. Derek sees the choice.`
        : ` Adjusted for sleep, energy, and recovery${earnsXp ? ', full XP, no penalty' : ''}. No PR counted today.`
      : '';
    const savedText = `My workout saved${backdated ? ` for ${friendlyDayLabel(chosenDay)}` : ''}. ${minutes} ${minuteWord}${customMinutes ? '' : ' (blank counted as 30 minutes, edit it in Workout history below if it was different)'}, +${xpEarned} XP.${hadUnfinished ? ' Your unfinished planned workout is still saved where you left it.' : ''}${adjustedText}${earnsXp ? `${bonusNames.length ? ` Includes +5 XP from ${bonusNames.join(' and ')}.` : ''}${prCount ? ` New PR${prCount === 1 ? '' : 's'}: ${prNames.join(', ')} (+10 XP each).` : ''}${manaAwarded ? ` Mana +${manaAwarded}.` : ''}` : `${noXpWhy}${prCount ? ` New PR${prCount === 1 ? '' : 's'} recorded: ${prNames.join(', ')}.` : ''}`}${baselineText} Saved by mistake? Delete it in Workout history below and its rewards come back off.`;
    setNotice(savedText);
    toast(`My workout saved. ${minutes} ${minuteWord}.`);
  }

  if (active) {
    // Session order after equipment and flagged swaps: power first,
    // compounds heaviest first, accessories, core last. A home
    // fallback keeps its own order class instead of sitting in the
    // planned move's slot.
    const playerCap = activeShortened ? bestCap : pickMinutes;
    const playerDose = doseFor(active, playerCap);
    const fittedByName = new Map(playerDose.exercises.map((e) => [e.name, e]));
    const sessionExercises = playerDose.items
      .filter((item) => item.resolved.unavailable || fittedByName.has(item.resolved.exercise.name))
      .map((item) => fittedByName.has(item.resolved.exercise.name)
        ? { ...item, resolved: { ...item.resolved, exercise: fittedByName.get(item.resolved.exercise.name)! } }
        : item);
    const rawEx0 = sessionExercises[Math.min(step, sessionExercises.length - 1)].planned;
    // "Just for today" wins for this move: a swap for this session
    // only, without flagging the move. Then the regression pick wins,
    // if the client tapped "Use the easier version".
    const todaySwapName = todayOnlySwap[rawEx0.id];
    const regressionName = regressionPick[rawEx0.id];
    const rawEx = todaySwapName
      ? (findExerciseByName(todaySwapName) || rawEx0)
      : regressionName ? (findExerciseByName(regressionName) || rawEx0) : rawEx0;
    const doseItem = sessionExercises[Math.min(step, sessionExercises.length - 1)];
    const resolved = todaySwapName || regressionName
      ? { ...resolveForDoc(rawEx, doc), exercise: { ...resolveForDoc(rawEx, doc).exercise, sets: doseItem.resolved.exercise.sets } }
      : doseItem.resolved;
    const focused = { exercise: resolved.exercise };
    // Week stepping, inside each 4-week block: Week 2 adds a rep on
    // main lifts, Week 3 adds a set on main lifts, Week 4 is the
    // retest week as written. Adaptive volume drops sets when recovery
    // is low, and a deload week drops one more set on every move.
    const { stretch: playerStretch, weekInStretch: playerWeekInStretch } = stretchForWeek(currentWeekForDoc(doc));
    const playerStep = weekStepFor(playerWeekInStretch);
    const playerDeload = isDeloadForDoc(doc);
    const isMainLift = MAIN_LIFT_IDS.includes(focused.exercise.id);
    // Week 3 set step is already in the dose (set-neutral, fits the
    // pick). Week 2 adds a rep on main lifts here.
    const steppedReps = isMainLift ? addReps(focused.exercise.reps, playerStep.repsDelta) : focused.exercise.reps;
    // Recovery trim is already in the dose (doseFor), compounds kept.
    // A deload week drops one more set on every move.
    const ex = { ...focused.exercise, reps: steppedReps };
    // Logging stays under the original exercise, even when the client
    // is doing the easier version or a just-for-today swap, so Last
    // time and PRs always read against the planned move.
    const logKey = rawEx0.id;
    const last = lastTimeFor(doc, logKey);
    const rawProgLine = progressionLineFor(rawEx0, active.phase, last);
    // The progression line normally pushes added weight or one more
    // rep. On an adjusted low day, or strength on a picked light day,
    // that fights the lighter load and no PR attempt copy, so it
    // holds the load today instead. A full-plan override and a good
    // day keep the normal line. Last time still shows above it.
    const progLine = rawProgLine && prSuppressedForRecovery(vol.tier, volChoice, false)
      ? last
        ? 'Hold the load today: lighter than usual, with good reps still in you. No added weight and no extra rep to chase today.'
        : 'First time on this move. Start light today and stop each set with good reps still in you. No PR attempt today.'
      : rawProgLine;
    // Reference tracks show their stored reps when those sit outside
    // the client's phase range (see trackRepRangeLabel). Planned
    // workouts always use the phase range.
    const activeIsTrack = REFERENCE_TRACKS.some((t) => t.id === activeId);
    // The warm-up uses one light set of the first main lift, or the
    // first move when the workout has no main lift.
    const warmupFirst = sessionExercises.find((item) => MAIN_LIFT_IDS.includes(item.resolved.exercise.id)) || sessionExercises[0];
    const warmupFirstName = warmupFirst.resolved.exercise.name;
    const activeCorrectivePlan = correctivePlanForDoc(doc, playerCap);
    const isLast = step >= sessionExercises.length - 1;
    // Sticky session header (Derek, Dec 19, 2026): the exercise title
    // moved out of the exercise card into a bar that stays at the top
    // while scrolling and logging, with the set count and the rest
    // countdown beside it, so none of the three is ever off screen
    // mid-workout. The card below keeps sets and reps first, then the
    // demo, as before.
    const headerDoneSets = setsOf(log[logKey]).length;
    const headerAllDone = headerDoneSets >= ex.sets;
    const headerSetLine = editingSet && editingSet.key === logKey
      ? `Editing set ${editingSet.index + 1} of ${ex.sets}`
      : headerAllDone
        ? `All ${ex.sets} sets logged`
        : `Set ${headerDoneSets + 1} of ${ex.sets}${headerDoneSets > 0 ? ` · ${headerDoneSets} logged` : ''}`;
    const headerRestLine = restDone
      ? 'Rest done'
      : restRunning || restLeft > 0
        ? `Rest ${Math.floor(restLeft / 60)}:${String(restLeft % 60).padStart(2, '0')}${restRunning ? '' : ' paused'}`
        : null;
    const leaveWorkout = () => {
      persistSession(log, step, restRunning && restEndsAt
        ? { endsAt: restEndsAt, left: restLeft, running: true, label: restLabel }
        : restLeft > 0 || restDone
          ? { endsAt: null, left: restLeft, running: false, label: restLabel }
          : null);
      setActiveId(null);
      setActiveShortened(false);
      setConfirmFinish(false);
      toast('Spot saved. Resume this workout in Train or on Today when you are ready.');
    };
    // Permanent swap, only after the confirm tap below. Picking a
    // reason alone changes nothing, so answering "why" can never
    // silently remove a move from every future workout.
    const applyExerciseFeedback = (reason: ExerciseFeedback['reason']) => {
      if (!feedbackFor) return;
      const fb: ExerciseFeedback = { exerciseId: feedbackFor.exerciseId, exerciseName: feedbackFor.exerciseName, kind: feedbackFor.kind, reason, date: new Date().toISOString() };
      update((d) => {
        if (feedbackFor.kind === 'dislike') {
          if (!d.dislikedExercises.includes(feedbackFor.exerciseId)) d.dislikedExercises.push(feedbackFor.exerciseId);
        } else {
          if (!d.hurtExercises.includes(feedbackFor.exerciseId)) d.hurtExercises.push(feedbackFor.exerciseId);
        }
        d.exerciseFeedback = [...(d.exerciseFeedback || []).filter((x) => x.exerciseId !== feedbackFor.exerciseId), fb];
      });
      if (feedbackFor.kind === 'hurts' || reason === 'hurts') {
        recordPain({
          exerciseId: feedbackFor.exerciseId,
          exerciseName: feedbackFor.exerciseName,
          move: feedbackFor.exerciseName,
          context: 'workout',
          scope: 'flagged',
          reason,
          note: `${feedbackFor.exerciseName} hurts. Flagged and swapped out.`,
        });
      }
      if (feedbackFor.kind === 'hurts') {
        const nextDoc = { ...doc, hurtExercises: [...(doc.hurtExercises || []), feedbackFor.exerciseId] };
        const repl = resolveForDoc(rawEx, nextDoc);
        setHurtsReplacement({
          name: feedbackFor.exerciseName,
          replacement: repl.exercise.name === feedbackFor.exerciseName ? '' : repl.exercise.name,
        });
        setNotice(`${feedbackFor.exerciseName} flagged as hurting and recorded for Derek. Stop for today: pain stays flagged and training stays blocked until Derek clears it. ${DOCTOR_LINE}`);
        toast(`${feedbackFor.exerciseName} flagged. Stop for today and message Derek.`);
      } else {
        setNotice(`Got it. ${feedbackFor.exerciseName} will be swapped out from now on.${reason === 'hurts' ? ` Pain is recorded for Derek, and training stays blocked until he clears it. ${DOCTOR_LINE}` : ''}`);
        toast(`${feedbackFor.exerciseName} swapped out from now on.`);
      }
      setPendingFeedbackReason(null);
      setFeedbackFor(null);
    };
    const totalPlannedSets = sessionExercises.reduce((t, item) => t + item.resolved.exercise.sets, 0);
    const totalLoggedSets = sessionExercises.reduce((t, item) => t + setsOf(log[item.planned.id]).length, 0);
    return (
      <div>
        <div className="session-sticky-header">
          <p className="session-sticky-eyebrow">Exercise {Math.min(step + 1, sessionExercises.length)} of {sessionExercises.length}</p>
          <h2 className="session-sticky-title">{ex.name}</h2>
          <div className="session-sticky-meta">
            <span className="session-sticky-set">{headerSetLine}</span>
            <button type="button" onClick={leaveWorkout} style={{ minHeight: 48, maxWidth: '100%', overflowWrap: 'anywhere' }}>
              Leave, spot saved
            </button>
            {headerRestLine && (
              <span className={`session-sticky-rest${restDone ? ' done' : ''}`} aria-hidden="true">{headerRestLine}</span>
            )}
          </div>
        </div>
        {notice && (
          <div className="notice" role="alert" style={{ marginTop: 10 }}>
            {notice}
          </div>
        )}
        <div className="card">
          <h2>{active.title}</h2>
          <p className="small muted">One exercise at a time. Log each set below, rest when the timer shows, then tap Next exercise. Superset pairs move you to the partner move on their own, with rest after the round. Leaving saves your spot and logged sets.</p>
          <p className="muted small">
            Exercise {step + 1} of {sessionExercises.length} · About {playerDose.est} minutes · {active.note || ''}
          </p>
          <p className="small">{splitLineFor(active)}</p>
          {supersetLinesFor(playerDose.exercises).map((line) => (
            <p key={line} className="small"><strong>{line}</strong></p>
          ))}
          {painFlag.active && (
            <div className="notice">
              <p style={{ margin: '0 0 8px' }}>{painFlag.line} Your logged sets and spot stay saved.</p>
              <button type="button" className="primary" style={{ minHeight: 48 }} onClick={() => { leaveWorkout(); go('today', undefined, 'today-messages'); }}>Leave and message Derek</button>
            </div>
          )}
          <p className="small"><strong>How to progress this stretch:</strong> {playerStretch.progression}</p>
          {classFocus && (
            <p className="small"><strong>{classFocus.line}</strong></p>
          )}
          {playerStep.microWeek !== 1 && (
            <p className="small">{playerStep.line}</p>
          )}
          {playerDeload && (
            <p className="notice" style={{ marginTop: 10 }}>{DELOAD_LINE}</p>
          )}
          {(vol.tier === 'ok' || vol.tier === 'bad') && (
            <div className="notice" style={{ marginTop: 10 }}>
              {volumeChoiceButtons}
              <p className="small" style={{ margin: '6px 0 0' }}>{volChoice === 'full-plan' ? 'Full plan by your choice. Normal load, stop each set with 2 to 3 good reps still in you. Derek sees the choice.' : vol.loadLine} About {playerDose.est} minutes{playerDose.setsTrimmed > 0 ? `, trimmed from about ${playerDose.estFull} minutes, ${playerDose.setsTrimmed} accessory and core ${playerDose.setsTrimmed === 1 ? 'set' : 'sets'} dropped, compounds kept` : ''}.</p>
            </div>
          )}
          {activeShortened && (
            <p className="notice" style={{ marginTop: 10 }}>
              Shortened to fit your time today: 1 fewer set on each move. Same Phase {active.phase} moves.
            </p>
          )}
          {todaySwapName && (
            <p className="notice" style={{ marginTop: 10 }}>
              Swapped just for today: {todaySwapName}, instead of {rawEx0.name}. It will be back next time.
              {' '}
              <button onClick={() => setTodayOnlySwap((s) => { const n = { ...s }; delete n[rawEx0.id]; return n; })}>
                Back to the planned move
              </button>
            </p>
          )}
          {regressionName && (
            <p className="notice" style={{ marginTop: 10 }}>
              Showing the easier version: {regressionName}, instead of {rawEx0.name}.
              {' '}
              <button onClick={() => setRegressionPick((p) => { const n = { ...p }; delete n[rawEx0.id]; return n; })}>
                Back to the full move
              </button>
            </p>
          )}
          <div className="progress-bar" role="progressbar" aria-valuenow={Math.min(step + 1, sessionExercises.length)} aria-valuemin={0} aria-valuemax={sessionExercises.length} aria-label={`Exercise ${Math.min(step + 1, sessionExercises.length)} of ${sessionExercises.length}`}><div style={{ width: `${sessionExercises.length ? ((Math.min(step + 1, sessionExercises.length)) / sessionExercises.length) * 100 : 0}%` }} /></div>
          <details style={{ marginTop: 8 }}>
            <summary>All exercises in this workout</summary>
            <p className="small muted">Tap any exercise to jump to it. Logged sets stay saved.</p>
            <div className="row">
              {sessionExercises.map((item, i) => {
                const n = setsOf(log[item.planned.id]).length;
                return (
                  <button
                    key={item.planned.id}
                    className={i === step ? 'primary' : ''}
                    aria-current={i === step ? 'step' : undefined}
                    style={{ maxWidth: '100%', overflowWrap: 'anywhere', textAlign: 'left' }}
                    onClick={() => { setConfirmSkipStep(null); goToStep(i); }}
                  >
                    {i + 1}. {item.resolved.exercise.name}{n > 0 ? ` (${n} set${n === 1 ? '' : 's'} logged)` : ''}
                  </button>
                );
              })}
            </div>
          </details>
          {resolved.swappedFrom && (
            <p className="notice" style={{ marginTop: 10 }}>
              Swapped in: {ex.name} instead of {resolved.swappedFrom}, {swapBecause(resolved)}. Same sets and reps.
            </p>
          )}
          {resolved.unavailable && (
            <p className="notice" style={{ marginTop: 10 }}>
              {resolved.missingEquipment === 'you marked it'
                ? `You marked ${rawEx.name} as one you do not like or that hurts, and no swap fits your gear. Do the easier version below instead, or change your equipment in the assessment.`
                : resolved.missingEquipment?.startsWith('contraindication:')
                  ? `${rawEx.name} does not fit your health flags, and no safe swap fits your gear. Skip this move today, tell Derek, and check with your doctor.`
                  : `You do not have a ${resolved.missingEquipment} for ${rawEx.name}, and no swap fits your gear. Do the easier version below instead, or change your equipment in the assessment.`}
            </p>
          )}
        </div>
        {step === 0 && contraSummary}
        {myTemplates.length > 0 && step === 0 && (
          <div className="card gold-frame">
            <h3>Movement warm-up first</h3>
            <p>{MOVEMENT_WARMUP_LINE}</p>
            <p className="small"><strong>{activeCorrectivePlan.line}</strong></p>
            {activeCorrectivePlan.needsSeparateDay && <p className="small">{activeCorrectivePlan.separateDayLine}</p>}
            {((activeCorrectivePlan as unknown as { contraindicationNotes?: string[] }).contraindicationNotes || []).map((note) => <p key={note} className="small">{note}</p>)}
            <p className="small muted">Do these corrective moves before the workout. They stay the same until a retest clears them. {CES_STEP_GLOSSES.map((g) => `${g.step}: ${g.gloss}`).join(' ')}</p>
            {activeCorrectivePlan.templates.map((plan) => {
              const t = plan.template;
              const stepN = Math.min((doc.cesStep?.[t.id] || 0) + 1, t.progression.length);
              return (
                <details key={t.id}>
                  <summary>{t.plainName} · about {plan.inWorkoutMinutes} min in this workout{plan.separateDayMinutes > 0 ? `, ${plan.separateDayMinutes} min on your corrective day` : ''}</summary>
                  {correctiveStepBlock(plan, plan.inWorkoutSteps.filter((x) => x !== 'integration'))}
                  {plan.inWorkoutSteps.length === 0 && <p className="small">This one moves to your separate corrective day, so this workout still fits.</p>}
                  {/* Derek's clip (Dec 5, 2026): the activation move
                      filmed by Derek shows right under the activation
                      line, for the three templates whose activation
                      move is named in a clip. */}
                  {plan.inWorkoutSteps.includes('activation') && CES_TEMPLATE_VIDEOS[t.id] && (
                    <div>
                      <p style={{ marginBottom: 4 }}><strong>Watch Derek do it</strong></p>
                      <ExampleVideo src={CES_TEMPLATE_VIDEOS[t.id]} label="Derek's clip" />
                    </div>
                  )}
                  {plan.inWorkoutSteps.includes('integration') && correctiveStepBlock(plan, ['integration'])}
                  {plan.separateDaySteps.length > 0 && <p className="small muted">On your corrective day: {plan.separateDaySteps.join(', ')}.</p>}
                  <p className="small muted">Next step {stepN} of {t.progression.length}: {t.progression[stepN - 1]}</p>
                </details>
              );
            })}
          </div>
        )}
        {step === 0 && (
          <div className="card gold-frame">
            <h3>Warm up first</h3>
            <p>Warm up first. {estFor(active) < 30 ? 2 : 5} minutes easy movement{myTemplates.length > 0 ? ', and your corrective work above counts as part of this warm-up, not extra time on top' : ''}, then 1 light set of your first move. Then start your working sets.</p>
            <p className="small">First move: {warmupFirstName}. Use a light weight you could lift for 3 more reps.</p>
            {warmupDone ? (
              <p className="small ok" style={{ margin: 0 }}>Warm-up done. <button onClick={() => setWarmupDone(false)}>Undo</button></p>
            ) : (
              <button className="primary" onClick={() => setWarmupDone(true)}>I did the warm-up</button>
            )}
          </div>
        )}
        <div className="card exercise-card">
          <p className="exercise-prescription">{activeIsTrack ? trackRepRangeLabel(ex, active.phase) : repRangeLabel(ex, active.phase)}{ex.tempo ? ` · Tempo ${ex.tempo}` : ''} · Rest {ex.restSec}s</p>
          {ex.tempo && step === active.exercises.findIndex((e) => e.tempo) && (
            <p className="small muted">{JARGON_GLOSSES.tempo}</p>
          )}
          {/* Demo first (Derek, Dec 5, 2026): the demo is the first
              thing on every exercise step, above the written steps.
              Since Dec 17, 2026 every demo plays in the app as a
              YouTube embed: Derek's own unlisted clips where he filmed
              the move, a verified form demo where he has not yet. */}
          {ex.videoUrl && (
            <div>
              <p style={{ marginBottom: 4 }}><strong>Watch how it looks</strong></p>
              <ExampleVideo src={ex.videoUrl} label={ex.videoLabel} />
            </div>
          )}
          {!ex.videoUrl && ex.demoUrl && (
            <div>
              <p style={{ marginBottom: 4 }}><strong>Watch how it looks</strong></p>
              <ExampleVideo src={ex.demoUrl} />
            </div>
          )}
          {!ex.videoUrl && !ex.demoUrl && (
            <p className="small muted">No video for this move yet. The steps below say how to do it.</p>
          )}
          {ex.howTo.length > 0 && (
            <p className="small"><strong>What it looks like:</strong> {ex.howTo[0]}</p>
          )}
          <details open={showHow === ex.id} onToggle={(e) => setShowHow((e.target as HTMLDetailsElement).open ? ex.id : null)}>
            <summary>How to do it</summary>
            <ol>{ex.howTo.map((h, i) => <li key={i}>{h}</li>)}</ol>
            <p><strong>Easier version:</strong> {ex.regression}</p>
            {/floor|lying|lie on|hands and knees|on your back|on your stomach/i.test(`${ex.name} ${ex.howTo.join(' ')}`) && (
              <p className="small muted">Hard to get down to the floor or back up? Do the seated or standing version with a sturdy chair or counter for support, same muscles, smaller range. Never force a floor transfer. Tell Derek and he will swap it for good.</p>
            )}
            {(() => {
              // The button switches to the easier move by id. The old
              // check looked the regression text up by name, so it only
              // worked when the text happened to be a move name.
              const regressionEx = ex.regressionId
                ? EXERCISE_BY_ID.get(ex.regressionId)
                : findExerciseByName(ex.regression);
              if (!regressionEx || regressionEx.id === ex.id) return null;
              if (regressionName) {
                return <p className="small muted">You are doing the easier version now. Tap "Back to the full move" above to go back.</p>;
              }
              return (
                <button onClick={() => setRegressionPick((p) => ({ ...p, [rawEx0.id]: regressionEx.name }))}>
                  Use the easier version: {regressionEx.name}
                </button>
              );
            })()}
            {ex.swap && (() => {
              // Only print a swap that names a real move. Phrases like
              // "Trap bar deadlift" used to print as text while
              // auto-swap silently fell through; they now resolve to a
              // real move (see SWAP_ALIASES), and anything that still
              // does not resolve prints nothing.
              const swapName = resolveSwapName(ex.swap) ?? findExerciseByName(ex.swap)?.name;
              return swapName ? <p><strong>Swap:</strong> {swapName}</p> : null;
            })()}
          </details>
          {last && <p className="small">Last time: {last.w ? `${last.w} lb` : ''}{last.w && last.r ? ' x ' : ''}{last.r ? `${last.r} rep${Number(last.r) === 1 ? '' : 's'}` : ''}</p>}
          {progLine && <p className="small">{progLine}</p>}
          {hurtsReplacement && hurtsReplacement.name === rawEx.name && (
            <p className="notice" style={{ marginTop: 10 }}>
              Stop this move, and stop the workout for today. Pain is flagged, so training stays blocked until Derek clears it. {hurtsReplacement.replacement ? `${hurtsReplacement.replacement} is the swap for when Derek clears it. ` : ''}{DOCTOR_LINE}
            </p>
          )}
          <div className="row" style={{ marginTop: 6 }}>
            <button onClick={() => { setPendingFeedbackReason(null); setFeedbackFor({ kind: 'dislike', exerciseId: rawEx.id, exerciseName: rawEx.name }); }}>
              I don&apos;t like this move
            </button>
            <button onClick={() => { setPendingFeedbackReason(null); setFeedbackFor({ kind: 'hurts', exerciseId: rawEx.id, exerciseName: rawEx.name }); }}>
              This hurts
            </button>
          </div>
          {feedbackFor && feedbackFor.exerciseId === rawEx.id && (
            <div className="card gold-frame" style={{ marginTop: 10 }}>
              <h4 style={{ margin: '0 0 4px' }}>Why {feedbackFor.kind === 'hurts' ? 'does it hurt' : "don't you like it"}?</h4>
              <p className="small muted">Pick a reason first. Nothing changes yet. You will confirm on the next tap before this move is swapped out from now on. Derek sees your reason, so he can fix the plan. If you only want it gone today, tap Just for today instead. Tap Cancel to keep the move.</p>
              <div className="row">
                {([
                  ['too-hard', 'Too hard'],
                  ['hurts', 'It hurts'],
                  ['dont-like', "I don't like it"],
                  ['no-equipment', 'No equipment for it'],
                ] as const).map(([reason, label]) => (
                  <button
                    key={reason}
                    type="button"
                    className={pendingFeedbackReason?.reason === reason ? 'primary' : ''}
                    aria-pressed={pendingFeedbackReason?.reason === reason}
                    onClick={() => setPendingFeedbackReason({ reason, label })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {pendingFeedbackReason && (
                <div className="card gold-frame" style={{ marginTop: 8 }}>
                  <p className="small" style={{ margin: '0 0 8px' }}>
                    <strong>Swap {feedbackFor.exerciseName} out from now on?</strong> Reason: {pendingFeedbackReason.label}. Derek sees it.
                    {(feedbackFor.kind === 'hurts' || pendingFeedbackReason.reason === 'hurts')
                      ? ' Pain will be flagged, and workouts stay blocked until Derek clears it. Stop for today and message Derek.'
                      : ' You can bring the move back later from the workout list.'}
                  </p>
                  <div className="row">
                    <button type="button" className="primary" style={{ minHeight: 48 }} onClick={() => setPendingFeedbackReason(null)}>Not yet, pick again</button>
                    <button type="button" style={{ minHeight: 48 }} onClick={() => applyExerciseFeedback(pendingFeedbackReason.reason as ExerciseFeedback['reason'])}>Yes, swap it out</button>
                  </div>
                </div>
              )}
              <button style={{ marginTop: 8 }} onClick={() => { setPendingFeedbackReason(null); setFeedbackFor(null); }}>Cancel, keep this move</button>
              <button
                style={{ marginTop: 8 }}
                onClick={() => {
                  // Just for today: swap the move for this session only.
                  // It is back next time, but a hurts swap is still
                  // recorded for Derek (audit item 10): pain does not
                  // disappear because the swap was only for today.
                  if (feedbackFor.kind === 'hurts') {
                    recordPain({
                      exerciseId: feedbackFor.exerciseId,
                      exerciseName: feedbackFor.exerciseName,
                      move: feedbackFor.exerciseName,
                      context: 'workout',
                      scope: 'just-for-today',
                      note: `${feedbackFor.exerciseName} hurts today. Swapped just for today, move flagged in this report.`,
                    });
                  }
                  const nextDoc = feedbackFor.kind === 'hurts'
                    ? { ...doc, hurtExercises: [...(doc.hurtExercises || []), feedbackFor.exerciseId] }
                    : { ...doc, dislikedExercises: [...(doc.dislikedExercises || []), feedbackFor.exerciseId] };
                  const repl = resolveForDoc(rawEx, nextDoc);
                  if (repl.exercise.name === rawEx.name) {
                    setNotice(feedbackFor.kind === 'hurts' ? `No swap fits your gear for ${rawEx.name}. Pain recorded for Derek. Stop for today: training stays blocked until he clears it. ${DOCTOR_LINE}` : `No swap fits your gear for ${rawEx.name} today. Tell Derek what happened.`);
                  } else {
                    setTodayOnlySwap((s) => ({ ...s, [feedbackFor.exerciseId]: repl.exercise.name }));
                    setNotice(feedbackFor.kind === 'hurts' ? `Pain recorded for Derek, and the move is flagged in that report. Stop for today: training stays blocked until Derek clears it, so do not do ${repl.exercise.name} today either. The planned move will be back next time unless Derek changes it. ${DOCTOR_LINE}` : `Swapped just for today: ${repl.exercise.name} instead of ${rawEx.name}. It will be back next time.`);
                    toast(`Swapped just for today: ${repl.exercise.name}.`);
                  }
                  setPendingFeedbackReason(null);
                  setFeedbackFor(null);
                }}
              >
                Just for today
              </button>
            </div>
          )}
          {(() => {
            const doneSets = setsOf(log[logKey]);
            const nextSet = doneSets.length + 1;
            const allDone = doneSets.length >= ex.sets;
            const lastSet = doneSets[doneSets.length - 1];
            // Prefill: the set just logged, then last time, then the
            // low end of the planned reps. Weight stays blank for
            // bodyweight moves with no history.
            const plannedReps = (String(ex.reps).match(/\d+/) || [''])[0];
            const prefill: SetEntry = lastSet
              ? { w: lastSet.w, r: lastSet.r }
              : { w: last?.w || '', r: last?.r || plannedReps };
            const cur = draft[logKey] || prefill;
            const setCur = (patch: Partial<SetEntry>) => setDraft((d) => ({ ...d, [logKey]: { ...cur, ...patch } }));
            const logSet = () => {
              // A fast double-tap must not log the same set twice.
              const nowTap = Date.now();
              if (nowTap - logSetBusyRef.current < 700) return;
              // This tap starts the rest, so it is the tap that
              // unlocks the chime for when the rest ends.
              unlockRestAudio();
              const wText = cur.w.trim();
              const rText = cur.r.trim();
              if (wText && Number(wText) === 0) {
                setNotice(`${ex.name}: weight 0 does not count. Leave weight blank for a bodyweight move, or enter the weight in pounds. Then tap Log set again.`);
                return;
              }
              if (wText) {
                const wCheck = sanityCheck('weightLb', wText);
                if (!wCheck.ok) { setNotice(`${ex.name}: ${wCheck.reason} Fix the weight, then tap Log set again.`); return; }
              }
              if (!rText) {
                setNotice(`${ex.name}: add reps done first, how many you just did. For a timed move, enter the seconds. Then tap Log set.`);
                return;
              }
              if (!/^\d+$/.test(rText) || Number(rText) < 1) {
                setNotice(`${ex.name}: reps must be a whole number of 1 or more, like 8. Fix the reps, then tap Log set again.`);
                return;
              }
              const rCheck = sanityCheck('reps', rText);
              if (!rCheck.ok) { setNotice(`${ex.name}: ${rCheck.reason} Fix the reps, then tap Log set again.`); return; }
              logSetBusyRef.current = nowTap;
              if (editingSet && editingSet.key === logKey) {
                const sets = doneSets.map((st, i) => (i === editingSet.index ? { w: wText, r: rText } : st));
                const nextLog = { ...log, [logKey]: entryFromSets(sets, ex.restSec) };
                setLog(nextLog);
                setEditingSet(null);
                setNotice('');
                persistSession(nextLog, step, restRunning && restEndsAt
                  ? { endsAt: restEndsAt, left: restLeft, running: true, label: restLabel }
                  : restLeft > 0 || restDone
                    ? { endsAt: null, left: restLeft, running: false, label: restLabel }
                    : null);
                toast(`Set ${editingSet.index + 1} updated.`);
                return;
              }
              const sets = [...doneSets, { w: wText, r: rText }];
              const nextLog = { ...log, [logKey]: entryFromSets(sets, ex.restSec) };
              setLog(nextLog);
              setNotice('');
              // Supersets alternate in the player, the way the time
              // model and the superset line already assume: log a
              // set, move straight to the partner with no rest,
              // rest once after the round at the longest rest in
              // the group. Walking all sets of one partner first
              // made every session run longer than its estimate.
              const group = ex.superset
                ? sessionExercises.map((item, i) => ({ item, i })).filter(({ item }) => item.resolved.exercise.superset === ex.superset && !item.resolved.unavailable)
                : [];
              if (group.length > 1 && sets.length <= ex.sets) {
                const loggedOf = (item: (typeof group)[number]['item']) => setsOf(nextLog[item.planned.id]).length;
                const nextPartner = group.find(({ item, i }) => i !== step && loggedOf(item) < sets.length && loggedOf(item) < item.resolved.exercise.sets);
                if (nextPartner) {
                  clearRest(nextLog, nextPartner.i);
                  setStep(nextPartner.i);
                  toast(`Set ${sets.length} logged. Superset: now ${nextPartner.item.resolved.exercise.name}, no rest between partners.`);
                  return;
                }
                const remaining = group.find(({ item }) => loggedOf(item) < item.resolved.exercise.sets);
                if (remaining) {
                  const groupRest = Math.max(...group.map(({ item }) => item.resolved.exercise.restSec || 0));
                  startRest(groupRest, `Round ${sets.length} done. Rest, then ${remaining.item.resolved.exercise.name}.`, nextLog, remaining.i);
                  setStep(remaining.i);
                  toast(`Round ${sets.length} logged. Rest ${groupRest} seconds.`);
                  return;
                }
                clearRest(nextLog, step);
                toast(`All ${ex.sets} sets logged.`);
                return;
              }
              if (sets.length < ex.sets) {
                // Rest starts on its own, right after the set.
                startRest(ex.restSec, `${ex.name}: set ${sets.length} of ${ex.sets} logged. Rest, then set ${sets.length + 1}.`, nextLog, step);
                toast(`Set ${sets.length} logged. Rest ${ex.restSec} seconds.`);
              } else {
                clearRest(nextLog, step);
                toast(allDone ? 'Extra set logged.' : `All ${ex.sets} sets logged.`);
              }
            };
            const undoSet = () => {
              const sets = doneSets.slice(0, -1);
              const nextLog = { ...log };
              if (sets.length) nextLog[logKey] = entryFromSets(sets, ex.restSec);
              else delete nextLog[logKey];
              setLog(nextLog);
              clearRest(nextLog, step);
              toast('Last set removed.');
            };
            const restVisible = restRunning || restLeft > 0 || restDone;
            return (
              <div style={{ marginTop: 10 }}>
                <p style={{ margin: '0 0 4px' }}>
                  <strong>Set {Math.min(nextSet, ex.sets)} of {ex.sets}</strong>
                  {doneSets.length > 0 && !allDone ? ` · ${doneSets.length} logged` : ''}
                  {allDone ? ' · All sets logged' : ''}
                </p>
                {doneSets.length > 0 && (
                  <ol className="set-list">
                    {doneSets.map((st, i) => (
                      <li key={i}>
                        Set {i + 1}: {st.w ? `${st.w} lb` : 'Bodyweight'}{st.r ? ` x ${st.r} rep${Number(st.r) === 1 ? '' : 's'}` : ''}{' '}
                        <button
                          onClick={() => {
                            setDraft((d) => ({ ...d, [logKey]: { w: st.w, r: st.r } }));
                            setEditingSet({ key: logKey, index: i });
                          }}
                        >
                          Edit set {i + 1}
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
                <div className="grid2" style={{ marginTop: 10 }}>
                  <div>
                    <label htmlFor={`w-${logKey}`}>Weight (lb)</label>
                    <input id={`w-${logKey}`} inputMode="decimal" enterKeyHint="done" autoComplete="off" maxLength={7} value={cur.w} onChange={(e) => setCur({ w: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!painFlag.active) logSet(); } }} placeholder={last?.w ? `Last: ${last.w} lb` : 'lb, blank if bodyweight'} />
                  </div>
                  <div>
                    <label htmlFor={`r-${logKey}`}>Reps done</label>
                    <input id={`r-${logKey}`} inputMode="numeric" enterKeyHint="done" autoComplete="off" maxLength={4} value={cur.r} onChange={(e) => setCur({ r: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!painFlag.active) logSet(); } }} placeholder={ex.reps} />
                  </div>
                </div>
                <p className="small muted" style={{ margin: '8px 0 0' }}>Weight in pounds, blank for bodyweight. Reps done is how many you just did. Typed numbers are kept if you leave and come back.</p>
                {setLoggingHelper(ex.name, ex.reps) && (
                  <p className="small" style={{ margin: '4px 0 0' }}>{setLoggingHelper(ex.name, ex.reps)}</p>
                )}
                <button className="primary log-set-btn" disabled={painFlag.active} onClick={logSet}>
                  {painFlag.active
                    ? 'Logging blocked by pain, leave and message Derek'
                    : editingSet && editingSet.key === logKey
                      ? `Save set ${editingSet.index + 1}`
                      : allDone ? 'Log extra set' : `Log set ${nextSet}`}
                </button>
                {editingSet && editingSet.key === logKey && (
                  <button style={{ marginTop: 8 }} onClick={() => {
                    setEditingSet(null);
                    setDraft((d) => { const n = { ...d }; delete n[logKey]; return n; });
                    toast('Editing canceled. The logged set is unchanged.');
                  }}>Cancel editing, keep the logged set</button>
                )}
                {doneSets.length > 0 && !confirmUndoSet && (
                  <button style={{ marginTop: 8 }} onClick={() => setConfirmUndoSet(true)}>Undo last set</button>
                )}
                {doneSets.length > 0 && confirmUndoSet && (
                  <span className="row" style={{ marginTop: 8 }}>
                    <span>Remove set {doneSets.length} from this exercise?</span>
                    <button className="primary" onClick={() => setConfirmUndoSet(false)}>Keep the set</button>
                    <button onClick={() => { setConfirmUndoSet(false); undoSet(); }}>Yes, remove it</button>
                  </span>
                )}
                {restVisible && (
                  <div className={`card rest-card${restDone ? ' done' : ''}`} style={{ marginTop: 12 }}>
                    <h3 style={{ textAlign: 'center' }}>Rest timer</h3>
                    {restLabel && <p className="small" style={{ textAlign: 'center', margin: 0 }}>{restLabel}</p>}
                    {restDone ? (
                      <p className="rest-done-line" role="status">Rest over. Next set when you are ready.</p>
                    ) : (
                      <div className="timer" role="timer" aria-label={`Rest, ${Math.floor(restLeft / 60)} minutes ${restLeft % 60} seconds left`}>{Math.floor(restLeft / 60)}:{String(restLeft % 60).padStart(2, '0')}</div>
                    )}
                    <div className="row" style={{ justifyContent: 'center', marginTop: 8 }}>
                      {!restDone && (
                        <button onClick={() => {
                          unlockRestAudio();
                          if (restRunning) {
                            setRestRunning(false);
                            setRestEndsAt(null);
                            persistSession(log, step, { endsAt: null, left: restLeft, running: false, label: restLabel });
                          } else if (restLeft > 0) {
                            startRest(restLeft, restLabel, log, step);
                          }
                        }}>{restRunning ? 'Pause' : 'Resume'}</button>
                      )}
                      <button onClick={() => {
                        unlockRestAudio();
                        if (restRunning && restEndsAt) {
                          const endsAt = restEndsAt + 30000;
                          setRestEndsAt(endsAt);
                          setRestLeft((v) => v + 30);
                          persistSession(log, step, { endsAt, left: restLeft + 30, running: true, label: restLabel });
                        } else if (!restDone && restLeft > 0) {
                          // Paused: add the time and stay paused.
                          // Adding time must not restart a rest the
                          // client deliberately paused.
                          setRestLeft(restLeft + 30);
                          persistSession(log, step, { endsAt: null, left: restLeft + 30, running: false, label: restLabel });
                        } else {
                          setRestDone(false);
                          startRest(restLeft + 30, restLabel || 'Rest a little longer.', log, step);
                        }
                      }}>Add 30 seconds</button>
                      {!restDone && (
                        <button onClick={() => {
                          setRestLeft(0);
                          setRestRunning(false);
                          setRestEndsAt(null);
                          setRestDone(true);
                          persistSession(log, step, { endsAt: null, left: 0, running: false, label: restLabel });
                        }}>Skip rest</button>
                      )}
                    </div>
                    <p className="small muted" style={{ textAlign: 'center' }}>The timer never blocks the next set or exercise.</p>
                  </div>
                )}
                {!restVisible && !allDone && (
                  <p className="small muted" style={{ marginTop: 8 }}>Tap Log set after each set. Your {ex.restSec} second rest timer starts on its own.</p>
                )}
              </div>
            );
          })()}
          <div className="row" style={{ marginTop: 12 }}>
            {step > 0 ? (
              <button onClick={() => { setConfirmSkipStep(null); goToStep(step - 1); }}>
                Previous exercise
              </button>
            ) : (
              <span className="small muted">First exercise, nothing before this.</span>
            )}
            {!isLast && confirmSkipStep !== step && (
              <button
                className="primary"
                style={{ minHeight: 56, maxWidth: '100%', overflowWrap: 'anywhere' }}
                onClick={() => {
                  if (setsOf(log[logKey]).length === 0) setConfirmSkipStep(step);
                  else goToStep(step + 1);
                }}
              >
                Next exercise
              </button>
            )}
            {!isLast && confirmSkipStep === step && (
              <span className="row">
                <span>No sets logged for {ex.name} yet. Skip it for now? You can come back with Previous exercise.</span>
                <button className="primary" onClick={() => setConfirmSkipStep(null)}>Stay and log a set</button>
                <button onClick={() => { setConfirmSkipStep(null); goToStep(step + 1); }}>Yes, skip for now</button>
              </span>
            )}
            {isLast && (
              <>
                <div className="card gold-frame" style={{ marginTop: 12 }}>
                  <h3>Cool-down</h3>
                  <p>{estFor(active) < 30 ? 2 : 5} minutes easy walk and stretching the tightest area. It is inside the total of about {estFor(active)} minutes, not added on top.</p>
                  {cooldownDone ? (
                    <p className="small ok" style={{ margin: 0 }}>Cool-down done. <button onClick={() => setCooldownDone(false)}>Undo</button></p>
                  ) : (
                    <button className="primary" onClick={() => setCooldownDone(true)}>I did the cool-down</button>
                  )}
                </div>
                {(() => {
                  const finisher = GOAL_FINISHERS[doc.goals[0]?.type || ''];
                  if (!finisher) return null;
                  return (
                    <>
                      <p className="small" style={{ margin: 0 }}>Goal finisher: {finisher.name} (+5 XP). {finisher.text}</p>
                      {finisherDone ? (
                        <p className="small ok" style={{ margin: 0 }}>Finisher done. It counts when the workout saves. <button onClick={() => setFinisherDone(false)}>Undo</button></p>
                      ) : (
                        <button
                          className="primary"
                          onClick={() => {
                            setFinisherDone(true);
                          }}
                        >
                          I did the finisher (+5 XP)
                        </button>
                      )}
                    </>
                  );
                })()}
                <label htmlFor="fin-min" style={{ margin: 0 }}>How long did this workout take? (whole minutes)</label>
                <input id="fin-min" inputMode="numeric" enterKeyHint="done" autoComplete="off" maxLength={4} value={finishMinutes} onChange={(e) => { setFinishMinutes(e.target.value); setConfirmFinish(false); }} placeholder={String(estFor(active))} style={{ maxWidth: 160 }} />
                <p className="small muted" style={{ margin: 0 }}>Leave it blank and the app uses the time since you started, or about {estFor(active)} minutes if that does not make sense. You can fix the time later in Workout history.</p>
                <label htmlFor="fin-date" style={{ margin: 0 }}>When did you do this workout?</label>
                {dateChips(workoutDate, (day) => { setWorkoutDate(day); setConfirmFinish(false); })}
                <input
                  id="fin-date"
                  type="date"
                  value={workoutDate}
                  min={workoutDateRange().min}
                  max={workoutDateRange().max}
                  onChange={(e) => { setWorkoutDate(e.target.value); setConfirmFinish(false); }}
                  style={{ maxWidth: 200 }}
                />
                <p className="small muted" style={{ margin: 0 }}>Pick today, or up to 7 days ago if you forgot to log it. A past day earns no XP.</p>
                {!confirmFinish ? (
                  <button className="primary" style={{ minHeight: 56, maxWidth: '100%', overflowWrap: 'anywhere' }} onClick={() => setConfirmFinish(true)}>
                    Finish workout
                  </button>
                ) : (
                  <div className="card gold-frame" style={{ marginTop: 8 }}>
                    <p style={{ margin: '0 0 8px' }}>
                      <strong>{totalLoggedSets < totalPlannedSets ? 'Finish early?' : 'Finish this workout?'}</strong>{' '}
                      You logged {totalLoggedSets} of {totalPlannedSets} planned sets
                      {finishMinutes ? `, ${finishMinutes} minutes` : ''}, for {workoutDate === todayDayKey() ? 'today' : workoutDate ? friendlyDayLabel(workoutDate) : 'a day you still need to pick above'}.
                      {totalLoggedSets === 0 ? ' No sets are logged, so this cannot be finished or saved yet. Log at least one set first, or leave and discard it later if you did not train.' : ''}
                      {' '}Tapped Finish by mistake? You can delete this workout later in Workout history, and its XP and rewards come back off. The time can be fixed there too.
                    </p>
                    <div className="row">
                      <button className="primary" style={{ minHeight: 56 }} onClick={() => setConfirmFinish(false)}>
                        Keep going
                      </button>
                      {totalLoggedSets === 0 ? (
                        <button style={{ minHeight: 56 }} onClick={() => { setConfirmFinish(false); document.querySelector('.log-set-btn')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}>
                          Log a set first
                        </button>
                      ) : (
                        <button style={{ minHeight: 56 }} onClick={() => completeWorkout(finishMinutes.trim() ? Number(finishMinutes) : undefined)}>
                          Yes, finish and save
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
            <button onClick={leaveWorkout}>
              Leave, spot and sets saved
            </button>
          </div>
        </div>
      </div>
    );
  }

  // "Workouts for Phase {phase}", style tabs (Derek, Nov 28, 2026):
  // only the client's current phase, and only one style at a time.
  // Every workout sits under exactly one style tab: Push / Pull /
  // Legs days, Upper / Lower days, and the 15-minute track blocks
  // each have their own tab; everything else is Full-body, including
  // Your First Workout, the 60-minute workout, and the Core, Balance
  // and Mobility day. The muscle and equipment filters from "Find a
  // workout" still apply inside a tab. Other phases are not listed
  // here at all: the old "Show more workouts" block is gone, so no
  // later-phase workout is reachable from this section.
  function styleOfWorkout(w: Workout): TrainingStyle {
    if (/^p\d+(push|pull|legs)$/.test(w.id)) return 'ppl';
    if (/^p\d+(upper|lower)-[ab]$/.test(w.id)) return 'upper-lower';
    if (w.id.startsWith('track-block-')) return 'short';
    return 'full-body';
  }
  const STYLE_TAB_ORDER: TrainingStyle[] = ['full-body', 'ppl', 'upper-lower', 'short'];
  const phaseListWorkouts = ALL_WORKOUTS.filter((w) => {
    if (w.phase !== phase) return false;
    const byMuscle = muscleFilter === 'all' || w.exercises.some((e) => filterGroupForExercise(e.name) === muscleFilter);
    const byEquip = equipFilter === 'all'
      ? true
      : equipFilter === 'none'
        ? w.exercises.every((e) => !exerciseNeeds(e))
        : w.exercises.some((e) => (exerciseNeeds(e) || '').includes(equipFilter));
    return byMuscle && byEquip;
  });
  const listStyles = TRAINING_STYLES
    .filter((s) => phaseListWorkouts.some((w) => styleOfWorkout(w) === s.id))
    .sort((a, b) => STYLE_TAB_ORDER.indexOf(a.id) - STYLE_TAB_ORDER.indexOf(b.id));
  const effectiveListStyle = listStyle && listStyles.some((s) => s.id === listStyle) ? listStyle : null;
  const shownListWorkouts = effectiveListStyle
    ? phaseListWorkouts.filter((w) => styleOfWorkout(w) === effectiveListStyle)
    : [];
  // One card for both lists, so the current-phase list and the
  // Show more list always show the same card.
  const workoutCard = (w: Workout) => {
    const reason = lockReason(w);
    const resolved = resolveSessionForDoc(w.exercises, doc).map((item) => item.resolved);
    const swapped = resolved.filter((r) => r.swappedFrom);
    const flagged = w.exercises.filter((e) => (doc.dislikedExercises || []).includes(e.id) || (doc.hurtExercises || []).includes(e.id));
    return (
      <div className="card" key={w.id}>
        <div className="row space">
          <h3 style={{ margin: 0 }}>{w.title}</h3>
          <span className="pill">Phase {w.phase} · about {estFor(w)} min</span>
        </div>
        <p className="muted small">{w.day}{w.note ? ` · ${w.note}` : ''}</p>
        <p className="small muted">{splitLineFor(w)}</p>
        <p className="small">Fits your {doc.sessionMinutes || 30} minute pick at about {estFor(w)} minutes, warm-up, corrective work, and cool-down counted. {supersetLinesFor(doseFor(w).exercises).join(' ')}</p>
        <p>{resolved.map((r) => r.exercise.name).join(' · ')}</p>
        {swapped.length > 0 && (
          <p className="small muted">
            Swapped: {swapped.map((r) => `${r.exercise.name} in for ${r.swappedFrom} (${swapBecause(r)})`).join('; ')}.
          </p>
        )}
        {flagged.length > 0 && flagged.map((e) => (
          <div key={e.id} className="small" style={{ margin: '4px 0' }}>
            <p style={{ margin: '2px 0' }}>
              You flagged {e.name} ({(doc.hurtExercises || []).includes(e.id) ? 'hurts' : 'do not like'}). It is swapped out.
            </p>
            {confirmUnflagId === e.id ? (
              <span className="row">
                <span>Bring {e.name} back into your workouts?</span>
                <button className="primary" onClick={() => setConfirmUnflagId(null)}>Keep it swapped out</button>
                <button onClick={() => { setConfirmUnflagId(null); unflagExercise(e.id); }}>Yes, bring it back</button>
              </span>
            ) : (
              <button onClick={() => setConfirmUnflagId(e.id)}>Bring this move back</button>
            )}
          </div>
        ))}
        {classFocus && focusFor(w) && (
          <p className="small"><strong>{classFocus.line}</strong></p>
        )}
        <details>
          <summary>Easier versions of each move</summary>
          {w.exercises.map((e) => (
            <p key={e.id} className="small" style={{ margin: '4px 0' }}>
              <strong>{e.name}:</strong> {e.regression}
            </p>
          ))}
          <p className="small muted">In the workout, tap "Use the easier version" on any move to switch to it. Tap "I don&apos;t like this move" or "This hurts" and it is swapped out from now on.</p>
        </details>
        <button type="button" className="primary" disabled={!!reason} aria-label={reason ? `${w.title} is locked. ${reason}` : `Start ${w.title}`} style={{ minHeight: 56, maxWidth: '100%', overflowWrap: 'anywhere' }} onClick={() => startWorkout(w)}>
          {reason ? 'Locked, see why below' : `Start ${w.title}`}
        </button>
        {reason && <p className="small muted">{reason}</p>}
      </div>
    );
  };

  return (
    <div>
      <div className="card">
        <h2>Workouts{assessmentPending(doc) ? ' (preview)' : ''}</h2>
        {assessmentPending(doc) ? (
          <p>This is a preview of Phase {phase}: {PHASES.find((p) => p.phase === phase)?.name}. These workouts unlock once Derek approves your assessment. Your first workout after he approves is {WORKOUTS.find((w) => w.id === 'day1-first')?.title || 'Your First Workout'}, about {(() => { const d1 = WORKOUTS.find((w) => w.id === 'day1-first'); return d1 ? estFor(d1) : 12; })()} minutes. The longer sessions below come after that first one.</p>
        ) : (
          <p>Phase {phase}: {PHASES.find((p) => p.phase === phase)?.name}. {style === 'full-body' ? 'Take 1 to 2 rest days between strength days.' : 'Each muscle group rests before it trains hard again. Some overlap is normal, so keep a back-to-back day lighter if you are sore.'}</p>
        )}
        <p className="small muted">{JARGON_GLOSSES.xp} {JARGON_GLOSSES.pr}</p>
        {doc.assessmentDone && (() => {
          const wWeek = currentWeekForDoc(doc);
          const { stretch: wStretch } = stretchForWeek(wWeek);
          const wNextRetest = nextRetestWeek(wWeek, new Set(doc.retests.map((r) => (r as { week?: number }).week || 0)));
          const pending = assessmentPending(doc);
          return (
            <details className="card" style={{ marginTop: 10, ...(pending ? { opacity: 0.55 } : {}) }}>
              <summary>
                <strong>{weekLabelForDoc(doc)} · {wStretch.stretchLabel}: {wStretch.name}</strong>
                {stretchAttention && <AttentionBadge />}
              </summary>
              {pending && <p className="small">Your plan is provisional until Derek reviews your assessment.</p>}
              <p className="small">{wStretch.track}: {wStretch.trackDetail}</p>
              <p className="small"><strong>How to progress this stretch:</strong> {wStretch.progression}</p>
              {isDeloadForDoc(doc) && <p className="small"><strong>{DELOAD_LINE}</strong></p>}
              <p className="small muted">{nextRetestLabel(wNextRetest)} Short daily sessions stay available when time is tight.</p>
            </details>
          );
        })()}
        {!doc.assessmentDone && <div className="notice">Do the assessment first. It sets your starting phase.</div>}
        {assessmentPending(doc) && <div className="notice">Assessment waiting for Derek to review. Your workouts unlock once he approves it.</div>}
        {pendingStart && (
          <div className="card gold-frame" role="alert">
            <h3 style={{ margin: '0 0 4px' }}>You have a workout partway</h3>
            <p className="small" style={{ margin: '0 0 8px' }}>
              Starting {pendingStart.workout.title} throws away your spot and logged sets in the partway workout. That cannot be undone.
            </p>
            <div className="row">
              <button className="primary" style={{ minHeight: 56, maxWidth: '100%', overflowWrap: 'anywhere' }} onClick={() => {
                const sid = doc.sessions?.workoutId || '';
                const resumeW = ALL_WORKOUTS.find((x) => x.id === resolveWorkoutId(sid));
                setPendingStart(null);
                if (resumeW) startWorkout(resumeW);
                else setNotice('That partway workout is no longer available. Discard it on Today, then start this one.');
              }}>
                Resume my partway workout
              </button>
              <button style={{ minHeight: 56, maxWidth: '100%', overflowWrap: 'anywhere' }} onClick={() => {
                const next = pendingStart;
                setPendingStart(null);
                startWorkout(next.workout, { shorten: next.shorten, force: true });
              }}>
                Yes, throw it away and start {pendingStart.workout.title}
              </button>
              <button onClick={() => { setPendingStart(null); setNotice(''); }}>Cancel</button>
            </div>
          </div>
        )}
        {notice && (
          <div className="notice" role="alert">
            {notice}
            {!doc.assessmentDone && (
              <div style={{ marginTop: 8 }}>
                <button className="primary" onClick={() => ctx.go('train', undefined, 'assessment-retests')}>Go to assessment</button>
              </div>
            )}
          </div>
        )}
        {myTemplates.length > 0 && (
          <details>
            <summary>Your movement warm-up ({myTemplates.length} {myTemplates.length === 1 ? 'move' : 'moves'})</summary>
            <p className="small"><strong>{correctivePlan.line}</strong></p>
            {correctivePlan.needsSeparateDay && <p className="small">{correctivePlan.separateDayLine}</p>}
            {correctivePlan.templates.map((plan) => { const t = plan.template; return (
              <div key={t.id}>
                <p><strong>{t.plainName}</strong></p>
                {correctiveStepBlock(plan, plan.inWorkoutSteps.length ? plan.inWorkoutSteps : plan.separateDaySteps)}
                {CES_TEMPLATE_VIDEOS[t.id] && (
                  <div>
                    <p style={{ marginBottom: 4 }}><strong>Watch Derek do it</strong></p>
                    <ExampleVideo src={CES_TEMPLATE_VIDEOS[t.id]} label="Derek's clip" />
                  </div>
                )}
              </div>
            ); })}
          </details>
        )}
      </div>

      {contraSummary}
      {painFlag.active && (
        <div className="notice">
          <p style={{ margin: '0 0 8px' }}>{painFlag.line}</p>
          <button type="button" className="primary" style={{ minHeight: 48 }} onClick={() => go('today', undefined, 'today-messages')}>Message Derek about the pain</button>
        </div>
      )}
      {correctiveBlock && (
        <div className="card gold-frame">
          <h3>Fix the imbalance first</h3>
          <p>{CORRECTIVE_BLOCK_LINE}</p>
        </div>
      )}

      {myTemplates.length > 0 && assessmentApproved(doc) && (correctivePlan.needsSeparateDay || correctiveBlock) && (
        <div className="card">
          <h3>Separate fix-up day (corrective work)</h3>
          <p>{correctiveBlock ? `About ${correctivePlan.fullMinutes} minutes for the full corrective work. ` : ''}{correctivePlan.separateDayLine}</p>
          {((correctivePlan as unknown as { contraindicationNotes?: string[] }).contraindicationNotes || []).map((note) => <p key={note} className="small">{note}</p>)}
          {correctivePlan.templates.map((plan) => (
            <details key={plan.template.id}>
              <summary>{plan.template.plainName}</summary>
              {correctiveStepBlock(plan, correctiveBlock ? ['inhibit', 'lengthen', 'activation', 'integration'] : plan.separateDaySteps)}
            </details>
          ))}
          <p className="small muted">Corrective work is not a strength workout. It does not replace your rest days, and it does not move your phase forward on its own. A retest that improves, or Derek approving it in Coach, does that.</p>
          <button className="primary" disabled={correctiveLoggedToday || painFlag.active} style={{ minHeight: 56, maxWidth: '100%', overflowWrap: 'anywhere' }} onClick={logCorrectiveDay}>
            {painFlag.active ? 'Fix-up day blocked by pain' : correctiveLoggedToday ? 'Fix-up day logged today' : 'I did my fix-up day (+10 XP)'}
          </button>
          <p className="small muted">Tap only after you did the moves above.</p>
          {correctiveLoggedToday && undoDayBlock('corrective-day', 10, 'the fix-up day')}
          {painFlag.active && <p className="small muted">{painFlag.line}</p>}
          {painFlag.active && <button type="button" className="primary" style={{ minHeight: 48 }} onClick={() => go('today', undefined, 'today-messages')}>Message Derek about the pain</button>}
        </div>
      )}

      <details className="card">
        <summary>
          <strong>Your equipment</strong>
        </summary>
        {effectiveEquipment(doc.equipment).length === 0 && (
          <p>No equipment saved yet. Bodyweight moves are shown until you add gear in the assessment.</p>
        )}
        <div className="equip-list">
          {effectiveEquipment(doc.equipment).map((e) => (
            <div key={e} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '9px 10px', border: '1px solid #d7e3ee', borderRadius: 12, background: '#fff' }}>
              <span>
                <span className="equip-name">{e}</span>{' '}
                <span className="equip-note">{EQUIPMENT_NOTES[e] || ''}</span>
              </span>
            </div>
          ))}
        </div>
        <p className="small muted">This list is read-only here. It does not change when you tap it. Moves you cannot do with this gear are swapped for one you can, and the swap is shown in the workout.</p>
        <button onClick={() => ctx.go('train', undefined, 'assessment-retests')}>Change my equipment in the assessment</button>
      </details>

      <details className="card" id="best-workout" open>
        <summary>
          <strong>Best for you today</strong>
          {workoutAttention && <AttentionBadge />}
        </summary>
        <p className="small">How much time do you have today? This pick is for today only. It does not change your saved session length in My week below.</p>
        <div className="row">
          {([15, 30, 45, 60] as const).map((t) => (
            <button
              key={t}
              aria-pressed={timeMin === t}
              onClick={() => setTimeMin(t)}
              style={timeMin === t ? { background: '#124571', color: '#fff' } : {}}
            >
              {`${t} min`}{timeMin === t ? ' (picked)' : ''}
            </button>
          ))}
        </div>
        <p className="small muted">
          {timeMin === 15 && '15 min pick for today: a shortened session, smaller-move and core sets trimmed first so it fits.'}
          {timeMin === 30 && '30 min pick: sessions fit 30 minutes, warm-up, corrective work, and cool-down counted. Shorter sessions mean more days a week to hit the same weekly sets.'}
          {timeMin === 45 && '45 min pick: sessions fit 45 minutes, warm-up, corrective work, and cool-down counted.'}
          {timeMin === 60 && '60 min pick: sessions fit 60 minutes, warm-up, corrective work, and cool-down counted. Longer sessions mean fewer days a week.'}
        </p>
        {!doc.assessmentDone && <p>Do the assessment first. It sets your starting phase, and then your best workout shows here.</p>}
        {assessmentPending(doc) && <p>Assessment waiting for Derek to review. Your workouts unlock once he approves it.</p>}
        {doc.assessmentDone && (vol.tier === 'ok' || vol.tier === 'bad') && volumeChoiceButtons}
        {doc.assessmentDone && vol.tier === 'good' && <p className="small"><strong>{vol.line}</strong></p>}
        {doc.assessmentDone && deloadWeek && <p className="small"><strong>{DELOAD_LINE}</strong> Best workout is capped at 30 minutes this week.</p>}
        {doc.assessmentDone && vol.tier === 'bad' && <p className="small">Light day: corrective work below, a Zone 2 walk logged in Health under Cardio, and your 2-minute balance hold on Today. Strength stays available above with the warning, unless a pain flag is in force.</p>}
        {doc.assessmentDone && isRestDay && (
          <div>
            <p><strong>Today is an active rest day.</strong> {style === 'ppl' || style === 'upper-lower' ? 'You trained those same muscles yesterday, so they rest today. A different muscle group is next.' : 'You trained yesterday. Take 1 to 2 rest days between strength days.'}</p>
            <p className="small muted">{painFlag.active ? 'Rest today. No balance hold, stretch quest, cardio, or corrective work while the pain flag is in force.' : 'Rest well today: a gentle walk, your 2-minute balance hold, and your stretches. No strength workout today. Training is the signal; rest is when your body builds on it.'}</p>
            {restLoggedToday ? (
              <div>
                <p>Today is an active rest day, and you logged it. Walk, stretch, balance, and rest well.</p>
                {undoDayBlock('rest-day', 5 + (metCompanionIds(doc).has('miso') ? 5 : 0), 'the rest day')}
              </div>
            ) : (
              <div>
                <button className="primary" style={{ minHeight: 56, maxWidth: '100%', overflowWrap: 'anywhere' }} onClick={logRestDay}>
                  Log my rest day (+5 XP)
                </button>
                <p className="small muted">This says today is a rest day. It does not block a walk or balance practice.</p>
              </div>
            )}
            {notice && <p className="notice" role="status" style={{ marginTop: 8 }}>{notice}</p>}
          </div>
        )}
        {!isRestDay && trainedToday && style === 'full-body' && (
          <p><strong>Tomorrow is an active rest day.</strong> You trained today. Tomorrow, walk, stretch, and do your 2-minute balance hold. No strength workout tomorrow.</p>
        )}
        {!isRestDay && trainedToday && style !== 'full-body' && (
          <p><strong>Tomorrow is {planned.name} in your split.</strong> {style === 'ppl' ? 'A different muscle group, so yesterday\'s muscles keep resting.' : 'A short session. If you are sore or tired, take the day off instead.'}</p>
        )}
        {!isRestDay && !trainedToday && trainedYesterday && style !== 'full-body' && (
          <p><strong>Today is {planned.name}.</strong> A different muscle group from yesterday, so yesterday's muscles keep resting. {style === 'short' ? 'A short session. If you are sore or tired, take the day off instead.' : ''}</p>
        )}
        {!trainedYesterday && !trainedToday && (
          <p>Rest days are active days. On a rest day, walk, stretch, and do your 2-minute balance hold. Take 1 to 2 rest days between strength days.</p>
        )}
        {doc.assessmentDone && correctiveBlock && (
          <p><strong>{CORRECTIVE_BLOCK_LINE}</strong></p>
        )}
        {doc.assessmentDone && best && (
          <div>
            <p><strong>{best.title}</strong> · Phase {best.phase} · about {estFor(best)} minutes{assessmentPending(doc) ? ' (preview, unlocks after Derek approves)' : ''}</p>
            {bestShortened && <p className="small"><strong>Shortened to fit {bestCap} minutes today:</strong> smaller-move and core sets are trimmed first, main lifts stay. The dose below runs about {doseFor(best, bestCap).est} minutes with warm-up, corrective work, and cool-down counted.</p>}
            <p className="small muted">{splitLineFor(best)}</p>
            {myTemplates.length > 0 && <p className="small">{correctivePlanForDoc(doc, best.minutes).line}</p>}
            <p className="small">Picked for your goal ({goalLabel}), your gear ({effectiveEquipment(doc.equipment).join(', ')}), and {timeMin} minutes. {goalNote}</p>
            {classFocus && (
              <p className="small"><strong>{classFocus.line}</strong></p>
            )}
            {classFocus && (
              <details>
                <summary>About your class focus</summary>
                <p className="small">{classFocus.detail}</p>
              </details>
            )}
            <p className="small muted">{resolveSessionForDoc(best.exercises, doc).map((item) => item.resolved.exercise.name).join(' · ')}</p>
            {resolveSessionForDoc(best.exercises, doc).filter((i) => i.resolved.swappedFrom).map((i) => (
              <p key={i.planned.id} className="small muted">Swapped: {i.resolved.exercise.name} in for {i.resolved.swappedFrom} ({swapBecause(i.resolved)}).</p>
            ))}
            {(() => { const reason = lockReason(best); return (
              <>
                <button className="primary" disabled={!!reason} onClick={() => startWorkout(best, { shorten: bestShortened })}>{reason ? 'Locked today' : 'Start this workout'}</button>
                {reason && <p className="small muted">{reason}</p>}
              </>
            ); })()}
          </div>
        )}
        {doc.assessmentDone && !best && painFlag.active && (
          <p><strong>{painFlag.line}</strong></p>
        )}
        {doc.assessmentDone && !isRestDay && !best && !painFlag.active && (
          <div>
            <p>No workout fits right now. Pick one from the workout list, or log a walk in Health.</p>
            <div className="row">
              <button className="primary" onClick={() => {
                const el = document.getElementById('phase-workouts');
                if (el) { (el as HTMLDetailsElement).open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
              }}>Open the workout list</button>
              <button onClick={() => go('health', 'cardio')}>Log a walk in Health</button>
            </div>
          </div>
        )}
      </details>

      <details className="card">
        <summary>
          <strong>Log a workout I did</strong>
        </summary>
        <p className="small">Did a workout that was not on the plan? Pick the moves you did, and log the weight, sets, reps, and rest for each one. It counts toward your week, your streak, and your sets per muscle, just like a planned workout. It does not replace your planned workout or move your phase forward.</p>
        {!showCustom && (
          <>
            <button className="primary" disabled={!!customLogBlockedReason()} onClick={openCustom}>
              Log a workout I did
            </button>
            {customLogBlockedReason() && <p className="small muted">{customLogBlockedReason()}</p>}
          </>
        )}
        {showCustom && customOptions.length === 0 && (
          <div style={{ marginTop: 10 }}>
            <p>No moves fit your gear and health flags right now, so there is nothing to log here. Tell Derek, and check your equipment in the assessment.</p>
            <button className="primary" onClick={() => ctx.go('train', undefined, 'assessment-retests')}>Check my equipment</button>
          </div>
        )}
        {showCustom && customOptions.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <p className="small muted">Fill one row per move. Sets and reps are needed. Weight can stay blank for bodyweight. Rows with no sets typed are ignored when you save, so the extra rows below do not need to be deleted. What you type is kept if you leave this tab and come back.</p>
            {customRows.map((row) => {
              const opt = customOptions.find((o) => o.id === row.exerciseId);
              const used = new Set(customRows.map((r) => r.exerciseId));
              const last = lastTimeFor(doc, row.exerciseId);
              // Search is filter-only: typing filters the list, it never
              // changes the picked move. The move already picked on this
              // row always stays in the list, even when it does not match
              // the search text. Nothing is selected until the user taps
              // a move in the picker.
              const q = (customSearch[row.key] || '').trim().toLowerCase();
              const visibleOptions = customOptions.filter((o) => o.id === row.exerciseId || (!used.has(o.id) && (!q || o.name.toLowerCase().includes(q))));
              return (
                <div key={row.key} style={{ borderTop: '1px solid #d7e3ee', padding: '8px 0' }}>
                  <div>
                    <label htmlFor={`cu-search-${row.key}`}>Search moves</label>
                    <input
                      id={`cu-search-${row.key}`}
                      type="search"
                      value={customSearch[row.key] || ''}
                      onChange={(e) => setCustomSearch((s) => ({ ...s, [row.key]: e.target.value }))}
                      placeholder="Type a move, like squat or row"
                    />
                    <p className="small muted" style={{ margin: '2px 0 0' }}>{visibleOptions.length} of {customOptions.length} moves</p>
                    {q && visibleOptions.length <= 1 && (
                      <p className="small muted" style={{ margin: '2px 0 0' }}>No other move matches that search. Clear the search to see every move. The picked move stays picked.</p>
                    )}
                  </div>
                  <div className="row">
                    <div style={{ flex: 1 }}>
                      <label htmlFor={`cu-ex-${row.key}`}>Move</label>
                      <select
                        id={`cu-ex-${row.key}`}
                        value={row.exerciseId}
                        onChange={(e) => {
                          const next = customOptions.find((o) => o.id === e.target.value);
                          // Typed numbers belong to the old move.
                          // Clear them so they cannot land on the
                          // new move by accident.
                          if (row.w || row.s || row.r) setNotice(`Move changed to ${next?.name || 'the new move'}. The weight, sets, and reps typed for the old move were cleared, so they do not land on the wrong move.`);
                          setCustomRows((rows) => rows.map((r) => (r.key === row.key ? { ...r, exerciseId: e.target.value, w: '', s: '', r: '', rest: String(next?.restSec ?? 60) } : r)));
                        }}
                      >
                        <option value="" disabled>Pick a move</option>
                        {visibleOptions.map((o) => (
                          <option key={o.id} value={o.id}>{o.name}</option>
                        ))}
                      </select>
                    </div>
                    {(row.w || row.s || row.r) && confirmRemoveRow === row.key ? (
                      <span className="row">
                        <span>Remove this row and what you typed?</span>
                        <button className="primary" onClick={() => setConfirmRemoveRow(null)}>Keep the row</button>
                        <button onClick={() => { setConfirmRemoveRow(null); setCustomRows((rows) => rows.filter((r) => r.key !== row.key)); }}>Yes, remove it</button>
                      </span>
                    ) : (
                      <button
                        onClick={() => {
                          if (row.w || row.s || row.r) setConfirmRemoveRow(row.key);
                          else setCustomRows((rows) => rows.filter((r) => r.key !== row.key));
                        }}
                        disabled={customRows.length <= 1}
                      >
                        {customRows.length <= 1 ? 'Remove (keep at least one row)' : 'Remove this row'}
                      </button>
                    )}
                  </div>
                  {opt?.swappedFrom && (
                    <p className="small muted" style={{ margin: '4px 0' }}>Swapped in: {opt.name} instead of {opt.swappedFrom}, because you do not have the gear for it.</p>
                  )}
                  {last && <p className="small" style={{ margin: '4px 0' }}>Last time: {last.w ? `${last.w} lb` : ''}{last.w && last.r ? ' x ' : ''}{last.r ? `${last.r} rep${Number(last.r) === 1 ? '' : 's'}` : ''}</p>}
                  <div className="grid2" style={{ marginTop: 6 }}>
                    <div>
                      <label htmlFor={`cu-w-${row.key}`}>Weight (lb)</label>
                      <input id={`cu-w-${row.key}`} autoComplete="off" maxLength={7} inputMode="decimal" enterKeyHint="done" value={row.w} onChange={(e) => setCustomRows((rows) => rows.map((r) => (r.key === row.key ? { ...r, w: e.target.value } : r)))} placeholder={last?.w ? `Last: ${last.w} lb` : 'lb'} />
                    </div>
                    <div>
                      <label htmlFor={`cu-s-${row.key}`}>Sets done</label>
                      <input id={`cu-s-${row.key}`} autoComplete="off" maxLength={3} inputMode="numeric" enterKeyHint="done" value={row.s} onChange={(e) => setCustomRows((rows) => rows.map((r) => (r.key === row.key ? { ...r, s: e.target.value } : r)))} placeholder="Sets" />
                    </div>
                    <div>
                      <label htmlFor={`cu-r-${row.key}`}>Reps done</label>
                      <input id={`cu-r-${row.key}`} autoComplete="off" maxLength={4} inputMode="numeric" enterKeyHint="done" value={row.r} onChange={(e) => setCustomRows((rows) => rows.map((r) => (r.key === row.key ? { ...r, r: e.target.value } : r)))} placeholder="Reps" />
                    </div>
                    <div>
                      <label htmlFor={`cu-rest-${row.key}`}>Rest between sets (seconds)</label>
                      <input id={`cu-rest-${row.key}`} autoComplete="off" maxLength={4} inputMode="numeric" enterKeyHint="done" value={row.rest} onChange={(e) => setCustomRows((rows) => rows.map((r) => (r.key === row.key ? { ...r, rest: e.target.value } : r)))} placeholder="Seconds" />
                    </div>
                  </div>
                  {opt && setLoggingHelper(opt.name, opt.reps) && (
                    <p className="small" style={{ margin: '4px 0 0' }}>{setLoggingHelper(opt.name, opt.reps)}</p>
                  )}
                </div>
              );
            })}
            <div className="row" style={{ marginTop: 8 }}>
              <button onClick={addCustomRow} disabled={customRows.length >= customOptions.length}>Add a move</button>
              {customRows.length >= customOptions.length && (
                <span className="small muted">Every move that fits your gear is already on a row.</span>
              )}
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <div>
                <label htmlFor="cu-min" style={{ margin: 0 }}>How long did it take? (whole minutes)</label>
                <input id="cu-min" inputMode="numeric" enterKeyHint="done" autoComplete="off" maxLength={4} value={customMinutes} onChange={(e) => setCustomMinutes(e.target.value)} placeholder="30" style={{ maxWidth: 160 }} />
                <p className="small muted" style={{ margin: 0 }}>Blank counts as 30 minutes.</p>
              </div>
              <div>
                <label htmlFor="cu-date" style={{ margin: 0 }}>When did you do this workout?</label>
                {dateChips(customDate, (day) => setCustomDate(day))}
                <input
                  id="cu-date"
                  type="date"
                  value={customDate}
                  min={workoutDateRange().min}
                  max={workoutDateRange().max}
                  onChange={(e) => setCustomDate(e.target.value)}
                  style={{ maxWidth: 170 }}
                />
                <p className="small muted" style={{ margin: 0 }}>Pick today, or up to 7 days ago if you forgot to log it. A past day earns no XP.</p>
              </div>
            </div>
            {notice && <div className="notice" role="alert" style={{ marginTop: 10 }}>{notice}</div>}
            <p className="small muted" style={{ margin: '8px 0 0' }}>Saved by mistake? You can delete this workout later in Workout history below, and its XP and rewards come back off.</p>
            {!confirmCustomCancel ? (
              <div className="row" style={{ marginTop: 8 }}>
                <button className="primary" style={{ minHeight: 56, maxWidth: '100%', overflowWrap: 'anywhere' }} onClick={saveCustomWorkout}>Save my workout</button>
                <button onClick={() => {
                  if (customRows.some((r) => r.w || r.s || r.r) || customMinutes) setConfirmCustomCancel(true);
                  else { setShowCustom(false); setCustomRows([]); setCustomSearch({}); }
                }}>Cancel</button>
              </div>
            ) : (
              <div style={{ marginTop: 8 }}>
                <p className="small" style={{ margin: '0 0 8px' }}>Throw away this half-typed workout? It has not been saved.</p>
                <div className="row">
                  <button className="primary" onClick={() => setConfirmCustomCancel(false)}>Keep typing</button>
                  <button onClick={() => { setConfirmCustomCancel(false); setShowCustom(false); setCustomRows([]); setCustomSearch({}); setCustomMinutes(''); }}>Yes, throw it away</button>
                </div>
              </div>
            )}
          </div>
        )}
      </details>

      {doc.sessions && (() => {
        const sid = doc.sessions?.workoutId || '';
        const resumeW = ALL_WORKOUTS.find((x) => x.id === resolveWorkoutId(sid))
          || (() => {
            const track = REFERENCE_TRACKS.find((t) => t.id === sid);
            return track ? { id: track.id, title: track.name, phase: track.phase ?? phase, day: 'Reference track', minutes: track.minutes, exercises: track.exercises, note: track.blurb } as Workout : undefined;
          })();
        const resumeReason = resumeW ? lockReason(resumeW) : 'That workout is no longer available.';
        return (
          <div className="card">
            <h3>Resume your workout</h3>
            <p>You left {resumeW ? resumeW.title : 'a workout'} partway.{resumeW ? ` The full session runs about ${estFor(resumeW)} minutes.` : ''}</p>
            <div className="row">
              <button
                className="primary"
                style={{ minHeight: 56, maxWidth: '100%', overflowWrap: 'anywhere' }}
                disabled={!!resumeReason || !resumeW}
                onClick={() => { if (resumeW) startWorkout(resumeW); }}
              >
                {resumeReason ? 'Locked, see why below' : 'Resume this workout'}
              </button>
              {!confirmDiscardResume && (
                <button onClick={() => setConfirmDiscardResume(true)}>Discard it</button>
              )}
            </div>
            {confirmDiscardResume && (
              <div style={{ marginTop: 8 }}>
                <p className="small" style={{ margin: '0 0 8px' }}>Discard this partway workout and lose your spot and logged sets? This cannot be undone.</p>
                <div className="row">
                  <button className="primary" onClick={() => setConfirmDiscardResume(false)}>Keep it</button>
                  <button onClick={() => {
                    update((d) => { d.sessions = null; });
                    setConfirmDiscardResume(false);
                    setActiveId(null);
                    writeSessionDraft('workout-ticks', null);
                    toast('Unfinished workout discarded.');
                  }}>Yes, discard it</button>
                </div>
              </div>
            )}
            {resumeReason && <p className="small muted">{resumeReason} Your spot stays saved until you can resume, or discard it above.</p>}
          </div>
        );
      })()}

      <p className="small muted">Workouts this week: {doc.workouts.filter((w) => new Date(String(w.date)).getTime() >= weekAgo).length}.</p>

      {/* Cardio is logged in the Cardio tab now, not here. This card
          only shows the weekly total, with a link to the one log form. */}
      <details className="card">
        <summary>
          <strong>Cardio this week</strong>
        </summary>
        <p>{cardioWeek} cardio minutes logged this week. {zone2Line(doc)}</p>
        <button className="primary" disabled={painFlag.active} onClick={() => go('health', 'cardio')}>{painFlag.active ? 'Cardio blocked by pain' : 'Log cardio in Health'}</button>
        {painFlag.active && <p className="small muted">{painFlag.line}</p>}
      </details>

      <details>
        <summary>About your weekly sets and time</summary>
      <div className="card">
        <h3>Fit the workout to your time</h3>
        <p>{plan.line}</p>
        <p className="small muted">Sessions fit the pick: warm-up, corrective work (up to {pickMinutes >= 60 ? 10 : pickMinutes >= 45 ? 9 : 6} minutes inside the session), sets, rest, and cool-down are counted at the top of the rep range. Shorter sessions mean more days a week, not longer sessions. 30 minutes runs 6 split days. 45 minutes runs {phase <= 2 ? 'full-body 3 days, Upper / Lower 4 days, or split 6 days' : phase === 4 ? 'split 6 days' : 'Upper / Lower 4 days or split 6 days'}. 60 minutes runs full-body {phase <= 2 ? '2' : '3'} days, Upper / Lower 4 days, or split 6 days. Weekly target: {weeklySets} sets per muscle.</p>
      </div>

      <div className="card">
        <h3>Sets per muscle this week</h3>
        <p className="small muted">From your current split, counting the resolved moves you will actually do with your gear and health flags, not the planned names and not what you logged. Phase {phase} target: {PHASE_VOLUME_RANGE[phase] ? `${PHASE_VOLUME_RANGE[phase][0]} to ${PHASE_VOLUME_RANGE[phase][1]}` : '6 to 10'} sets per muscle per week.</p>
        {classFocus && <p className="small">With your {classId} focus, these are the sets you actually do.</p>}
        {(() => {
          const vol = { chest: 0, back: 0, shoulders: 0, legs: 0, core: 0, squat: 0, hinge: 0, singleLeg: 0 };
          for (const day of split.days) {
            const w = ALL_WORKOUTS.find((x) => x.id === day.workoutId)
              || (day.workoutId === 'core-balance-mobility' ? CORE_BALANCE_WORKOUT : undefined)
              || (day.workoutId === 'core-balance-mobility-light' ? CORE_BALANCE_LIGHT_WORKOUT : undefined);
            if (!w) continue;
            for (const done of doseFor(w, pickMinutes, { recovery: false }).exercises) {
              const muscle = EXERCISE_MUSCLE[done.name];
              if (muscle === 'chest') vol.chest += done.sets;
              else if (muscle === 'back') vol.back += done.sets;
              else if (muscle === 'shoulders') vol.shoulders += done.sets;
              else if (muscle === 'legs') vol.legs += done.sets;
              else if (muscle === 'core') vol.core += done.sets;
              const sub = LEG_SUBGROUP[done.name];
              if (sub === 'squat') vol.squat += done.sets;
              else if (sub === 'hinge') vol.hinge += done.sets;
              else if (sub === 'single-leg') vol.singleLeg += done.sets;
            }
          }
          const [lo, hi] = PHASE_VOLUME_RANGE[phase] || [6, 10];
          const rows: { label: string; v: number }[] = [
            { label: 'Chest', v: vol.chest },
            { label: 'Back', v: vol.back },
            { label: 'Shoulders', v: vol.shoulders },
            { label: 'Legs', v: vol.legs },
            { label: 'Core', v: vol.core },
          ];
          return (
            <>
              {rows.map((m) => {
                const v = m.v;
                const verdict = v < lo ? 'under target' : v > hi ? 'over target' : 'on target';
                return (
                  <div key={m.label} style={{ margin: '6px 0' }}>
                    <p className="small" style={{ margin: '2px 0' }}>{m.label}: {v} sets a week · {verdict}</p>
                    <div className="progress-bar"><div style={{ width: `${Math.min(100, (v / hi) * 100)}%` }} /></div>
                  </div>
                );
              })}
              <p className="small muted">Leg patterns this week: squat {vol.squat} sets, hinge {vol.hinge} sets, single-leg {vol.singleLeg} sets. The patterns rotate across the week and add up to the legs total.</p>
              {vol.back === 0 && (
                <p className="notice">Back is 0 sets a week with your current gear and health flags. That is a real gap in this plan for you, not a target met. Tell Derek, so he can add a row you can do, like a band row, suspension row, or pull-up version if you have the gear for one.</p>
              )}
            </>
          );
        })()}
        {(vol.tier === 'ok' || vol.tier === 'bad') && volChoice === 'adjusted' && <p className="small muted">Today is adjusted for sleep, energy, and recovery, so this week may land under target. That is the honest count. Do not add the trimmed sets back later in the week.</p>}
        <p className="small muted">Legs count as one muscle group against the Phase {phase} target. Squat, hinge, and single-leg patterns rotate across the week, so no pattern goes missing.</p>
      </div>
      </details>

      <details className="card">
        <summary>
          <strong>My week: training days and workout rotation</strong>
        </summary>
        <p className="small">Every pick in this section saves right away when you tap it, and your week rebuilds to fit. There is no separate Save button.</p>
        <p className="small">How long is each session?</p>
        <div className="row">
          {([30, 45, 60] as const).map((m) => (
            <button
              key={m}
              aria-pressed={pickMinutes === m}
              onClick={() => choosePlan(daysPerWeek, savedStyle, m)}
              style={pickMinutes === m ? { background: '#124571', color: '#fff' } : {}}
            >
              {m} minutes{pickMinutes === m ? ' (picked)' : ''}
            </button>
          ))}
        </div>
        <p className="small muted">Sessions fit the pick, warm-up, corrective work, and cool-down counted. A shorter pick means more days a week, never a longer session.</p>
        <p className="small">How many days a week do you train?</p>
        <div className="row">
          {[2, 3, 4, 5, 6].map((d) => (
            <button
              key={d}
              aria-pressed={plan.days === d}
              onClick={() => choosePlan(d, savedStyle, pickMinutes)}
              style={plan.days === d ? { background: '#124571', color: '#fff' } : {}}
            >
              {d} days{plan.days === d ? ' (picked)' : ''}
            </button>
          ))}
        </div>
        <p className="small">How do you want to train?</p>
        <div className="row">
          {TRAINING_STYLES.map((s) => (
            <button
              key={s.id}
              aria-pressed={style === s.id}
              onClick={() => choosePlan(daysPerWeek, s.id, pickMinutes)}
              style={style === s.id ? { background: '#124571', color: '#fff', maxWidth: '100%', overflowWrap: 'anywhere' } : { maxWidth: '100%', overflowWrap: 'anywhere' }}
            >
              {s.name}{style === s.id ? ' (picked)' : ''}
            </button>
          ))}
        </div>
        <p className="small muted">{TRAINING_STYLES.find((s) => s.id === style)?.blurb}</p>
        <p className="small">{plan.line}</p>
        <p><strong>{split.label}</strong></p>
        {split.days.map((day) => {
          const w = ALL_WORKOUTS.find((x) => x.id === day.workoutId)
            || (day.workoutId === 'core-balance-mobility' ? CORE_BALANCE_WORKOUT : undefined)
            || (day.workoutId === 'core-balance-mobility-light' ? CORE_BALANCE_LIGHT_WORKOUT : undefined);
          return (
            <p key={day.name} className="small" style={{ margin: '4px 0' }}>
              {day.name}: {w ? `${w.title} · about ${estFor(w)} minutes` : day.workoutId}
            </p>
          );
        })}
        <p className="small muted">{style === 'ppl' ? 'Each muscle group rests before it trains hard again, with some overlap like back and legs on back to back days. Day 7 is a full rest day.' : style === 'short' ? 'Short daily sessions, 6 days a week. Day 7 is a full rest day. If you are sore or tired, take the day off instead.' : style === 'upper-lower' ? 'Upper and lower days alternate, so each group rests before it trains hard again. Lower days run shorter than upper days, and the estimate says so.' : 'Take 1 to 2 rest days between strength days. The other days are active rest days.'}</p>
      </details>

      <details className="card">
        <summary>
          <strong>Reference tracks</strong>
        </summary>
        <p className="small muted">Extra tracks to try, built from the same moves. Optional extras, trimmed to fit your session pick when you start one, accessory and core sets first.</p>
        {classFocus && (
          <p className="small"><strong>{classFocus.line}</strong></p>
        )}
        {REFERENCE_TRACKS.map((t) => {
            const trackWorkout: Workout = { id: t.id, title: t.name, phase: t.phase ?? phase, day: 'Reference track', minutes: t.minutes, exercises: t.exercises, note: t.blurb };
            const trackReason = lockReason(trackWorkout);
            return (
              <div key={t.id} style={{ borderTop: '1px solid #d7e3ee', padding: '8px 0' }}>
                <p><strong>{t.name}</strong> · about {estFor(trackWorkout)} min inside your {doc.sessionMinutes || 30} minute pick</p>
                <p className="small muted">{t.blurb}</p>
                <p className="small muted">{splitLineFor(trackWorkout)}</p>
                {t.advancedOnly && <p className="small muted">Advanced clients only. Stop if form slips.</p>}
                <p className="small">{resolveSessionForDoc(t.exercises, doc).map((i) => i.resolved.exercise.name).join(' · ')}</p>
                {resolveSessionForDoc(t.exercises, doc).filter((i) => i.resolved.swappedFrom).map((i) => (
                  <p key={i.planned.id} className="small muted">Swapped: {i.resolved.exercise.name} in for {i.resolved.swappedFrom} ({swapBecause(i.resolved)}).</p>
                ))}
                <button type="button" className="primary" disabled={!!trackReason} aria-label={trackReason ? `${t.name} is locked. ${trackReason}` : `Start ${t.name}`} style={{ minHeight: 56, maxWidth: '100%', overflowWrap: 'anywhere' }} onClick={() => startWorkout(trackWorkout)}>
                  {trackReason ? 'Locked, see why below' : `Start ${t.name}`}
                </button>
                {trackReason && <p className="small muted">{trackReason}</p>}
                {!trackReason && t.locked && <p className="small muted">{t.locked}</p>}
              </div>
            );
          })}
      </details>

      <details className="card">
        <summary>
          <strong>Find a workout</strong>
        </summary>
        <div className="row">
          <div>
            <label htmlFor="wk-muscle">Muscle group</label>
            <select id="wk-muscle" value={muscleFilter} onChange={(e) => setMuscleFilter(e.target.value as 'all' | FilterGroup)}>
              <option value="all">All muscles</option>
              <option value="push">Push (chest and shoulders)</option>
              <option value="pull">Pull (back)</option>
              <option value="legs">Legs</option>
              <option value="core">Core</option>
            </select>
          </div>
          <div>
            <label htmlFor="wk-equip">Equipment</label>
            <select id="wk-equip" value={equipFilter} onChange={(e) => setEquipFilter(e.target.value)}>
              <option value="all">Any equipment</option>
              <option value="none">Bodyweight only</option>
              <option value="Dumbbells">Dumbbells</option>
              <option value="Barbell">Barbell</option>
              <option value="Cable machine">Cable machine</option>
              <option value="Step platform">Step platform</option>
              <option value="Resistance bands">Resistance bands</option>
            </select>
          </div>
        </div>
        {(muscleFilter !== 'all' || equipFilter !== 'all') && (
          <p className="small muted">
            Showing {phaseListWorkouts.length} Phase {phase} workout{phaseListWorkouts.length === 1 ? '' : 's'} with these filters, in the Workouts for Phase {phase} list below. Pick a style there to see them.
            {' '}<button onClick={() => { setMuscleFilter('all'); setEquipFilter('all'); }}>Clear filters</button>
          </p>
        )}
      </details>

      <details id="phase-workouts">
        <summary>
          <strong>Workouts for Phase {phase}{assessmentPending(doc) ? ' (preview)' : ''}</strong>
          {workoutAttention && <AttentionBadge />}
        </summary>
        <p className="small">Pick a style to see its workouts. Only Phase {phase} workouts are shown here.{assessmentPending(doc) ? ' This is a preview while Derek reviews your assessment. Your first workout after he approves is the short Day 1 session on Today.' : ''}</p>
        <div className="row">
          {listStyles.map((s) => (
            <button
              key={s.id}
              aria-pressed={effectiveListStyle === s.id}
              onClick={() => setListStyle(effectiveListStyle === s.id ? null : s.id)}
              style={effectiveListStyle === s.id
                ? { background: '#124571', color: '#fff' }
                : s.id === style
                  ? { border: '2px solid #124571' }
                  : {}}
            >
              {s.name}{effectiveListStyle === s.id ? ' (showing)' : ''}
            </button>
          ))}
        </div>
        {phaseListWorkouts.length === 0 && (
          <div>
            <p>No Phase {phase} workout matches the Find a workout filters above.</p>
            <button className="primary" onClick={() => { setMuscleFilter('all'); setEquipFilter('all'); }}>Clear filters and show workouts</button>
          </div>
        )}
        {effectiveListStyle && (
          <p className="small muted">{TRAINING_STYLES.find((s) => s.id === effectiveListStyle)?.blurb}</p>
        )}
        {!effectiveListStyle && phaseListWorkouts.length > 0 && (
          <p className="small muted">Tap a style above to see its workouts. Your saved style is outlined.</p>
        )}
        {effectiveListStyle && shownListWorkouts.length === 0 && (
          <p>No workout in this style matches the filters. Clear the filters in Find a workout above.</p>
        )}
        {shownListWorkouts.map(workoutCard)}
      </details>

      <details className="card">
        <summary>
          <strong>Workout history</strong>
        </summary>
        {doc.workouts.length === 0 && (
          <div>
            <p className="muted">No workouts logged yet. Your first finished workout will show here.</p>
            <button className="primary" onClick={() => {
              const el = document.getElementById('best-workout');
              if (el) { (el as HTMLDetailsElement).open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
            }}>Go to Best for you today</button>
          </div>
        )}
        {historyMsg && <p className="notice" role="alert">{historyMsg}</p>}
        {doc.workouts.length > 0 && (
          <p className="small muted">Finished a workout by mistake? Delete it here and the XP and rewards it paid come back off.</p>
        )}
        {[...doc.workouts].reverse().slice(0, historyLimit).map((w) => (
          <div key={w.id as string} style={{ borderTop: '1px solid #d7e3ee', padding: '8px 0' }}>
            <div className="row space">
              <span><strong>{String(w.title || w.workoutId)}</strong> · {friendlyDayLabel(String(w.date || ''))} · {Number(w.minutes || w.duration_minutes || 0)} min</span>
              <span className="row">
                <button type="button" aria-label={`Edit time for ${String(w.title || w.workoutId)} on ${friendlyDayLabel(String(w.date || ''))}`} onClick={() => { setHistoryMsg(''); setConfirmDeleteId(null); setEditId(w.id as string); setEditMinutes(String(w.minutes || w.duration_minutes || '')); }}>Edit time</button>
                <button type="button" aria-label={`Delete ${String(w.title || w.workoutId)} on ${friendlyDayLabel(String(w.date || ''))}`} onClick={() => { setHistoryMsg(''); setEditId(null); setConfirmDeleteId(String(w.id)); }}>Delete</button>
              </span>
            </div>
            {confirmDeleteId === String(w.id) && (
              <div className="card gold-frame" style={{ marginTop: 6 }}>
                <p style={{ margin: '0 0 8px' }}>
                  Delete <strong>{String(w.title || w.workoutId)}</strong> from {friendlyDayLabel(String(w.date || ''))}?{' '}
                  {deleteConsequences(w)} This cannot be undone.
                </p>
                <div className="row">
                  <button className="primary" style={{ minHeight: 56 }} onClick={() => setConfirmDeleteId(null)}>Keep it</button>
                  <button style={{ minHeight: 56 }} onClick={() => deleteHistoryWorkout(w)}>Yes, delete it</button>
                </div>
              </div>
            )}
            {editId === w.id && (
              <div className="row" style={{ marginTop: 6 }}>
                <label htmlFor={`edit-min-${String(w.id)}`} style={{ margin: 0 }}>Minutes</label>
                <input id={`edit-min-${String(w.id)}`} inputMode="numeric" enterKeyHint="done" autoComplete="off" maxLength={4} value={editMinutes} onChange={(e) => setEditMinutes(e.target.value)} style={{ maxWidth: 160 }} />
                <button
                  className="primary"
                  onClick={() => {
                    if (!/^\d+$/.test(editMinutes.trim()) || Number(editMinutes) <= 0) {
                      setHistoryMsg('Enter the workout time in whole minutes above 0, like 30. Then tap Save time again.');
                      return;
                    }
                    const check = sanityCheck('sessionMinutes', editMinutes);
                    if (!check.ok) {
                      setHistoryMsg(`${check.reason} Then tap Save time again.`);
                      return;
                    }
                    update((d) => {
                      const x = d.workouts.find((y) => y.id === w.id);
                      if (x) { x.minutes = Number(editMinutes); x.duration_minutes = Number(editMinutes); }
                    });
                    setEditId(null);
                    setHistoryMsg('');
                    toast('Workout time saved.');
                  }}
                >
                  Save time
                </button>
                <button onClick={() => { setEditId(null); setHistoryMsg(''); }}>Cancel, keep the old time</button>
              </div>
            )}
          </div>
        ))}
        {doc.workouts.length > historyLimit && (
          <button style={{ marginTop: 8 }} onClick={() => setHistoryLimit((n) => n + 10)}>
            Show more workouts ({doc.workouts.length - historyLimit} more)
          </button>
        )}
        {historyLimit > 10 && doc.workouts.length > 10 && (
          <button style={{ marginTop: 8, marginLeft: 8 }} onClick={() => setHistoryLimit(10)}>
            Show fewer
          </button>
        )}
      </details>
      <BackToTop />
    </div>
  );
}
