// Active Life Quest content and data layer.
// Plain language, beginner readable. No em-dashes anywhere in strings.
// Pain scope: Derek cannot fix, treat, diagnose, or cure pain. Wording is
// move better with less discomfort, and refer to a doctor or physical
// therapist for sharp, new, worsening, or non-improving pain.

import type {
  ArmorPiece,
  AssessmentResult,
  Badge,
  CesTemplate,
  Checkin,
  ClassInfo,
  Contraindication,
  Creature,
  Exercise,
  Faq,
  FormRating,
  GoalTypeInfo,
  Monster,
  NutritionSection,
  PhaseInfo,
  PriceOption,
  Spell,
  Workout,
} from './types';

export type { Checkin, AssessmentResult };

// ---------------------------------------------------------------- PHASES

export const PHASES: PhaseInfo[] = [
  {
    phase: 1,
    name: 'Stabilization and Endurance',
    weeks: 'Weeks 1-4',
    reps: '12-20 reps',
    sets: '1-3 sets',
    rest: '0-90 seconds between moves',
    description:
      'Slow, controlled moves that build balance, joint control, and good form. This is where every beginner starts, and where the guardian learns to move well before moving heavy.',
    why: 'Good form first. Strength built on shaky form does not last, and slow reps teach your muscles to control every inch of the move.',
  },
  {
    phase: 2,
    name: 'Strength and Endurance',
    weeks: 'Weeks 5-8',
    reps: '8-12 reps',
    sets: '2-4 sets',
    rest: '0-60 seconds between moves',
    description:
      'Heavier moves than Phase 1, still with steady control. You start to feel stronger in everyday life, like carrying groceries and climbing stairs.',
    why: 'This phase bridges control and strength. You keep the form from Phase 1 and add enough load to build real muscle.',
  },
  {
    phase: 3,
    name: 'Building Strength and Mobility',
    weeks: 'Weeks 9-12',
    reps: '6-12 reps',
    sets: '3-5 sets',
    rest: '90 seconds to 2 minutes on main lifts, 0-60 seconds on accessories',
    description:
      'The main lifts get heavier and the rest gets longer, so you can lift well on every set. Mobility work keeps your joints moving freely as you get stronger.',
    why: 'Heavier lifting with full rest builds the most strength. The longer rest on main lifts is what lets you keep good form under load.',
  },
  {
    phase: 4,
    name: 'Maximal Strength',
    weeks: 'After Phase 3 and a clean Week 12 retest',
    reps: '1-5 reps',
    sets: '4-6 sets',
    rest: '3-5 minutes between sets',
    description:
      'Heavy, low-rep lifting for your strongest lifts. You only unlock this phase after finishing Phase 3 and passing the Week 12 retest with clean form.',
    why: 'Low reps with long rest let you lift the heaviest safe loads. That is how top-end strength is built, and it only works when form is already solid.',
  },
  {
    phase: 5,
    name: 'Power',
    weeks: 'Locked until a clean form retest and Derek approves it in Coach',
    reps: '3-5 reps, fast and controlled',
    sets: '3-5 sets',
    rest: '3-5 minutes between sets',
    description:
      'Explosive moves that build speed and power on top of your strength. This phase stays locked until your retest shows clean form and Derek approves it in Coach.',
    why: 'Power moves are fast, so form has to be automatic first. The retest plus Derek\'s approval keeps this phase safe.',
  },
];

// Weekly sets per muscle, by phase. Shorter sessions hit each muscle
// with fewer sets, so they need more days a week to reach the same
// weekly total (Derek, Dec 19, 2026: do not push the minutes, fit
// the dose to the pick and keep weekly volume good). At the honest
// time model below, 30-minute sessions need 6 split days in every
// phase, 45 minutes needs 3 full-body days in Phases 1-2, 4 Upper /
// Lower days in Phases 3 and 5, and 6 split days in Phase 4, and
// 60 minutes needs 2 days in Phases 1-2 and 3 days in Phases 3-5.
// Legs count as one muscle group here: squat, hinge, and single-leg
// patterns rotate across the week and add up to the legs total.
export const PHASE_WEEKLY_SETS: Record<number, string> = {
  1: '6 to 10',
  2: '8 to 12',
  3: '10 to 15',
  4: '12 to 18',
  5: '10 to 15',
};

/** Fewest training days a week that can hit the phase weekly sets
 * at this session length, under the honest time model. */
export function daysForTime(timeMin: 15 | 30 | 45 | 60, phase: number): number {
  if (timeMin === 15) return 6;
  if (timeMin === 30) return 6;
  if (timeMin === 45) return phase <= 2 ? 3 : phase === 4 ? 6 : 4;
  return phase >= 3 ? 3 : 2;
}

/** Corrective cap inside the session pick, by pick. Mirrors
 * correctiveCapMinutes in store.ts: 6 minutes inside 30, 9 inside
 * 45, 10 inside 60. Dose design budgets the full cap, so a session
 * fits its pick even when the whole cap is used. */
export function correctiveCapForPick(pickMinutes: number): number {
  if (pickMinutes >= 60) return 10;
  if (pickMinutes >= 45) return 9;
  if (pickMinutes >= 30) return 6;
  return Math.max(4, Math.round(pickMinutes / 3));
}

// ------------------------------------------------- REP RANGES + PROGRESSION
// NASM rep ranges, by phase, as numbers. The phase table above states
// the same ranges in words. Every strength move stores one rep number;
// the target shown to the client is the whole phase range, and the
// add-weight prompt only fires at the top number of the range.
// Phase 1 is 12 to 20 reps, so no Phase 1 strength move stores fewer
// than 12 reps. Core and balance moves that count seconds, not reps,
// keep their time and are not part of a rep range.
export const PHASE_REP_RANGES: Record<number, [number, number]> = {
  1: [12, 20],
  2: [8, 12],
  3: [6, 12],
  4: [1, 5],
  5: [3, 5],
};

export function phaseRepRange(phase: number): [number, number] {
  return PHASE_REP_RANGES[phase] || [8, 12];
}

/** Split a reps string into its count and suffix. Timed moves
 * ("30 seconds") have no count. "12 reps each leg" has count 12 and
 * suffix "each leg"; "12 reps" has an empty suffix. */
export function parseReps(reps: string): { count: number | null; suffix: string; timed: boolean } {
  const timed = /second/i.test(reps);
  const m = reps.match(/(\d+)/);
  if (timed || !m) return { count: null, suffix: reps, timed: true };
  const count = Number(m[1]);
  const rest = reps.slice(reps.indexOf(m[1]) + m[1].length).trim();
  const suffix = rest.replace(/^reps?\s*/i, '').trim();
  return { count, suffix, timed: false };
}

/** "3 sets of 8 to 12 reps", "1 set of 12 to 20 reps", or
 * "3 sets of 12 to 20 reps each leg".
 * Timed moves keep their time: "3 sets of 30 seconds". */
export function repRangeLabel(ex: Exercise, phase: number): string {
  const [lo, hi] = phaseRepRange(phase);
  const parsed = parseReps(ex.reps);
  const setWord = ex.sets === 1 ? 'set' : 'sets';
  if (parsed.timed || parsed.count === null) return `${ex.sets} ${setWord} of ${ex.reps}`;
  // Accessory dosing can sit outside the main-lift phase range on
  // purpose (a Phase 4 chest fly is stored at 8 reps, never 1 to 5).
  // The label must show the stored dose, not relabel it as a main lift.
  if (parsed.count < lo || parsed.count > hi) return `${ex.sets} ${setWord} of ${ex.reps}`;
  const suffix = parsed.suffix ? ` ${parsed.suffix}` : '';
  return `${ex.sets} ${setWord} of ${lo} to ${hi} reps${suffix}`;
}

/** Rep label for a reference track move. Tracks with no phase use the
 * client's current phase, but their stored reps do not always sit
 * inside that phase range (a track can store 8-rep moves for a Phase 1
 * client, whose range is 12 to 20). When the stored count is inside
 * the phase range, the label is the phase range, as usual. When it
 * sits outside, the label shows the stored reps instead, so a Phase 1
 * client never sees "12 to 20 reps" over a move stored at 8 reps.
 * Planned workouts never use this: their stored reps always sit
 * inside their own phase range. */
export function trackRepRangeLabel(ex: Exercise, phase: number): string {
  const [lo, hi] = phaseRepRange(phase);
  const parsed = parseReps(ex.reps);
  const setWord = ex.sets === 1 ? 'set' : 'sets';
  if (parsed.timed || parsed.count === null) return `${ex.sets} ${setWord} of ${ex.reps}`;
  if (parsed.count >= lo && parsed.count <= hi) return repRangeLabel(ex, phase);
  return `${ex.sets} ${setWord} of ${ex.reps}`;
}

/** One computed progression line for the workout player, under Last
 * time. At the top of the range: add a little weight next time. Below
 * the top: same weight, one more rep. No last time yet: start at the
 * bottom of the range with good form. Timed moves get no weight line. */
export function progressionLineFor(
  ex: Exercise,
  phase: number,
  last: { w: string; r: string } | null,
): string | null {
  const [phaseLo, phaseHi] = phaseRepRange(phase);
  const parsed = parseReps(ex.reps);
  if (parsed.timed || parsed.count === null) return null;
  const accessoryDose = parsed.count < phaseLo || parsed.count > phaseHi;
  const lo = accessoryDose ? parsed.count : phaseLo;
  const hi = accessoryDose ? parsed.count : phaseHi;
  if (!last || !last.r) {
    // Reps in reserve, never a one-rep max: the Phase 4 range starts
    // at 1 rep, and telling a beginner to find a weight they can
    // lift once is a max test, not a starting weight.
    if (phase >= 4 && !accessoryDose) {
      return 'First time on this move. Start lighter than you think: pick a weight you could lift for 5 reps with good form, and stop each set with 2 to 3 good reps still in you. Never test a one-rep max to find your weight.';
    }
    return `First time on this move. Pick a weight you can lift for ${lo} reps with good form, with 2 to 3 good reps still in you at the end of the set.`;
  }
  const lastReps = Number(last.r) || 0;
  const lastW = last.w ? `${last.w} lb x ` : '';
  if (lastReps >= hi) {
    return `Last time: ${lastW}${lastReps} rep${lastReps === 1 ? '' : 's'}. You hit the top of the range. Add a little weight next time.`;
  }
  return `Last time: ${lastW}${lastReps} rep${lastReps === 1 ? '' : 's'}. Same weight next time, aim for 1 more rep.`;
}

// ------------------------------------------------- WEEK STEPPING + DELOAD
// Inside each 4-week block: Week 1 is the base week, Week 2 adds a rep
// on main lifts, Week 3 adds a set on main lifts, Week 4 is the retest
// week as written. The block repeats, so Week 5 is a base week again
// and Week 8 is a retest week. Deload weeks are Weeks 12, 24, 36, 48,
// and 52 (see yearPlan.ts DELOAD_WEEKS): one fewer set on every move,
// capped at a short session, with a lighter weight.
export function microWeekFor(weekInStretch: number): 1 | 2 | 3 | 4 {
  return ((((weekInStretch - 1) % 4) + 4) % 4 + 1) as 1 | 2 | 3 | 4;
}

export interface WeekStep {
  microWeek: 1 | 2 | 3 | 4;
  repsDelta: number;
  setsDelta: number;
  line: string;
}

export function weekStepFor(weekInStretch: number): WeekStep {
  const microWeek = microWeekFor(weekInStretch);
  if (microWeek === 2) {
    return { microWeek, repsDelta: 1, setsDelta: 0, line: 'Week 2 of this block: add 1 rep on your main lifts.' };
  }
  if (microWeek === 3) {
    return { microWeek, repsDelta: 0, setsDelta: 1, line: 'Week 3 of this block: your main lifts get 1 extra set and an accessory or core move gives one back, so the session still fits your time pick.' };
  }
  if (microWeek === 4) {
    return { microWeek, repsDelta: 0, setsDelta: 0, line: 'Retest week. Do the retest as written, then train as planned.' };
  }
  return { microWeek, repsDelta: 0, setsDelta: 0, line: 'Week 1 of this block: base week. Learn the moves and find your weights.' };
}

/** Add reps to a reps string, keeping its suffix. "12 reps each leg"
 * plus 1 becomes "13 reps each leg". Timed moves come back unchanged. */
export function addReps(reps: string, delta: number): string {
  if (delta === 0) return reps;
  const parsed = parseReps(reps);
  if (parsed.timed || parsed.count === null) return reps;
  const suffix = parsed.suffix ? ` ${parsed.suffix}` : '';
  return `${parsed.count + delta} reps${suffix}`;
}

export const DELOAD_LINE = 'Deload week: a planned easier week so your body can catch up. Use a weight you could lift for 3 more reps. Lighter this week, then your retest.';

// ------------------------------------------------------------ JARGON GLOSSES
// Plain words for the game and training terms, shown where each term is
// first met. One place, so every tab explains a term the same way.
export const JARGON_GLOSSES: Record<string, string> = {
  xp: 'XP means experience points. You earn them for showing up: workouts, check-ins, sleep, and daily quests. XP raises your level.',
  mana: 'Mana is the fuel for your spells: the points you spend to cast in a boss round. You earn mana from daily things, and it refills each day.',
  hp: 'HP means health. Your guardian Health (HP) bar, at the top of every tab, shows recovery from sleep, energy, and soreness. Low guardian HP points at rest or a lighter day, and nothing is taken away. The boss has its own HP bar in Combat, and that one drops when your spells land.',
  tempo: 'Tempo is the speed of a rep, written like 4/2/1: lower for 4 seconds, pause for 2, lift for 1. The lowering part is the slow part.',
  inhibit: 'Inhibit means to calm a tight muscle down first, usually with a foam roller.',
  lengthen: 'Lengthen means to stretch that same muscle after rolling it.',
  activation: 'Activation means to wake up the muscles that should be doing the work, with light, controlled reps.',
  integration: 'Integration means to put it together in a full move, like a squat, with the new pattern.',
  provisional: 'Provisional means not final yet. Your starting phase is provisional until Derek reviews your assessment and approves it.',
  deload: 'A deload week is a planned easier week: lighter weights and fewer sets, so your body can catch up before your retest.',
  pr: 'PR means personal record: the best weight you have lifted on a move. Your first log is your starting point, not a record.',
  phase: 'A phase is one step in your training plan. Each phase builds on the one before it.',
  stretch: 'A stretch is 12 weeks of the road. When one stretch ends with a retest, the next stretch begins. Nothing resets.',
  'reps-in-reserve': 'Reps in reserve means good reps still in you when you stop the set. Stopping with 2 to 3 reps in reserve means you could have done 2 to 3 more with good form.',
  'zone-2': 'Zone 2 is an easy cardio pace: you can talk in full sentences while you move.',
};

export const PROVISIONAL_LINE =
  'Your starting phase is provisional, which means not final yet. Derek reviews your assessment first, then your workouts unlock.';

export const MOVEMENT_WARMUP_LINE =
  'Your movement warm-up: short corrective work before your workout, picked from your assessment. It helps you move well. Derek cannot fix, treat, diagnose, or cure pain.';


// ------------------------------------------------- WORKOUT TIME SPLIT
// Every workout is a warm-up, the main work, and a cool-down, inside
// the stated minutes. Full sessions (30 minutes and up) get 5 minutes
// of warm-up and 5 minutes of cool-down. Short sessions (under 30
// minutes) get 2 minutes of each, so the main work still has real
// time: the short first workout is 2 minutes warm-up, about 10
// minutes main work, 2 minutes cool-down, not 2 minutes of main work.
// Corrective work sits inside the warm-up segment: when the capped
// corrective block runs longer than 5 minutes, it is the warm-up.
export function workoutSplitLine(minutes: number, correctiveMinutes = 0): string {
  const warm = Math.max(minutes >= 30 ? 5 : 2, Math.round(correctiveMinutes || 0));
  const cool = minutes >= 30 ? 5 : 2;
  const main = Math.max(1, minutes - warm - cool);
  const warmPart = correctiveMinutes > 0
    ? `warm-up and corrective work ${warm} minutes`
    : `warm-up ${warm} minutes`;
  return `About ${minutes} minutes total: ${warmPart}, main work ${main} minutes, cool-down ${cool} minutes.`;
}

// Honest session time (Dec 19, 2026 audit, item 3; time fit the same
// day). The dose is built to fit the pick, and the label is this
// estimate, rounded up, so the label is never more than 1 minute
// above the model and never promises less time than the dose takes.
// Model: each set takes the top of the phase rep range (a stored
// accessory or core dose outside the range keeps its own count, and
// each side, leg, or arm counts twice; timed moves count their
// seconds, each side twice) at the move tempo, or the phase tempo
// when the move stores none (Phase 1 4/2/1, Phase 2 3/2/1, Phases 3
// to 5 3/1/1). Rest counts between sets, never after the last set.
// Superset partners alternate one set each and rest once after the
// round, at the longest rest in the group, so the shared rest is
// counted once, not once per move. Setup and moving between moves
// counts 45 seconds per exercise. Warm-up and cool-down are 5
// minutes each, or 2 minutes each when the stated minutes are under
// 30. Corrective work is the warm-up, not time on top of it:
// correctiveMinutes only adds the part past the warm-up minutes, so
// it is never double counted, and dose design budgets the full cap
// for the pick (6, 9, or 10 minutes) inside the total. setsScale
// scales the sets on every move, rounded to whole sets and never
// below 1.
const PHASE_TEMPO_SEC: Record<number, number> = { 1: 7, 2: 6, 3: 5, 4: 5, 5: 5 };

function tempoSeconds(tempo: string | undefined, phase: number): number {
  if (tempo) {
    const parts = tempo.split('/').map((x) => Number(x));
    if (parts.length >= 2 && parts.every((x) => Number.isFinite(x) && x >= 0)) {
      return parts.reduce((a, b) => a + b, 0);
    }
  }
  return PHASE_TEMPO_SEC[phase] ?? 6;
}

export interface WorkoutTimeBreakdown {
  totalMinutes: number;
  warmupMinutes: number;
  mainMinutes: number;
  cooldownMinutes: number;
}

export function estimatedWorkoutBreakdown(
  w: Workout,
  opts?: { correctiveMinutes?: number; setsScale?: number; sessionMinutes?: number },
): WorkoutTimeBreakdown {
  const [lo, hi] = phaseRepRange(w.phase);
  const scale = opts?.setsScale && Number.isFinite(opts.setsScale) && opts.setsScale > 0 ? opts.setsScale : 1;
  const setSeconds = (ex: Exercise): number => {
    const parsed = parseReps(ex.reps);
    const eachSide = /each (side|leg|arm)/i.test(ex.reps) ? 2 : 1;
    if (parsed.timed || parsed.count === null) {
      const secs = Number(ex.reps.match(/(\d+)/)?.[1] ?? 30);
      return secs * eachSide;
    }
    const reps = parsed.count >= lo && parsed.count <= hi ? hi : parsed.count;
    return reps * eachSide * tempoSeconds(ex.tempo, w.phase);
  };
  const groups = new Map<string, Exercise[]>();
  for (const ex of w.exercises) {
    const key = ex.superset ? `superset:${ex.superset}` : `single:${groups.size}:${ex.id}`;
    const list = groups.get(key) || [];
    list.push(ex);
    groups.set(key, list);
  }
  let mainSec = 45 * w.exercises.length;
  for (const list of groups.values()) {
    const setsOf = (ex: Exercise) => Math.max(1, Math.round(ex.sets * scale));
    if (list.length === 1) {
      const ex = list[0];
      const sets = setsOf(ex);
      mainSec += sets * setSeconds(ex) + Math.max(0, sets - 1) * Math.max(0, ex.restSec || 0);
    } else {
      const rounds = Math.max(...list.map(setsOf));
      const groupRest = Math.max(...list.map((ex) => Math.max(0, ex.restSec || 0)));
      for (let round = 0; round < rounds; round++) {
        for (const ex of list) if (setsOf(ex) > round) mainSec += setSeconds(ex);
        if (round < rounds - 1) mainSec += groupRest;
      }
    }
  }
  const stated = opts?.sessionMinutes && opts.sessionMinutes > 0 ? opts.sessionMinutes : w.minutes;
  const warmMin = stated < 30 ? 2 : 5;
  const coolMin = stated < 30 ? 2 : 5;
  const correctiveMin = Math.max(0, opts?.correctiveMinutes || 0);
  const warmupMin = Math.max(warmMin, correctiveMin);
  const mainMin = mainSec / 60;
  return {
    totalMinutes: Math.ceil(mainMin + warmupMin + coolMin),
    warmupMinutes: warmupMin,
    mainMinutes: Math.round(mainMin * 10) / 10,
    cooldownMinutes: coolMin,
  };
}

export function estimatedWorkoutMinutes(
  w: Workout,
  opts?: { correctiveMinutes?: number; setsScale?: number; sessionMinutes?: number },
): number {
  return estimatedWorkoutBreakdown(w, opts).totalMinutes;
}

/** Trim a resolved session so it fits a minute cap under the honest
 * model, corrective cap included. Accessories and core give sets
 * back first, then compounds, and a move is dropped only when the
 * cap is so small that trimming sets cannot fit it (a 15-minute
 * Best pick). Patterns, planes, and compounds are kept as long as
 * the cap allows. Returns the fitted exercises; the estimate of the
 * result is at or under the cap, or as close as one set of the
 * first compound allows. */
export function fitExercisesToMinutes(
  exercises: Exercise[],
  phase: number,
  capMinutes: number,
  correctiveMinutes = 0,
): Exercise[] {
  let out = exercises.map((ex) => ({ ...ex }));
  const estimate = (list: Exercise[]) => estimatedWorkoutMinutes(
    { id: 'fit', title: 'Fit', phase, day: '', minutes: capMinutes, exercises: list },
    { correctiveMinutes, sessionMinutes: capMinutes },
  );
  let guard = 0;
  while (estimate(out) > capMinutes && guard++ < 200) {
    // Trim one set from the lowest-priority move that still has a
    // set to give: core first, then accessories, then compounds,
    // latest in the session first within each kind.
    const kindRank = (ex: Exercise) => {
      const kind = exerciseKind(ex.name);
      return kind === 'core' ? 0 : kind === 'accessory' ? 1 : kind === 'compound' ? 2 : 3;
    };
    const trimmable = out
      .map((ex, i) => ({ ex, i }))
      .filter(({ ex }) => ex.sets > 1)
      .sort((a, b) => kindRank(a.ex) - kindRank(b.ex) || b.i - a.i);
    if (trimmable.length) {
      const target = trimmable[0].i;
      out = out.map((ex, i) => (i === target ? { ...ex, sets: ex.sets - 1 } : ex));
      continue;
    }
    if (out.length <= 1) break;
    // Every move is down to one set and it still does not fit: drop
    // the lowest-priority move, core and accessories first.
    const droppable = out
      .map((ex, i) => ({ ex, i }))
      .sort((a, b) => kindRank(a.ex) - kindRank(b.ex) || b.i - a.i);
    const drop = droppable[0].i;
    out = out.filter((_, i) => i !== drop);
  }
  return out;
}

// --------------------------------------------------------------- WORKOUTS

const DEREK_CLIP = 'Derek shows the move.';

// Derek's own demo clips, uploaded unlisted to his YouTube channel
// Dec 17, 2026 and played in the app as embeds. The six stock studio
// clips that used to sit here (Your Move) were removed the same day:
// the files were never hosted, so clients only saw "Example video
// coming later", and stock footage is not Derek. Those six moves use
// verified demo links below instead.
const EXERCISE_VIDEOS: Record<string, string> = {
  'Single-Leg Romanian Deadlift': 'https://www.youtube.com/watch?v=NFs_BeIic1g',
  'Step-Up': 'https://www.youtube.com/watch?v=3BXHpvHdels',
  // Derek's Nov 25 take of a heel raise: the same movement as a
  // standing calf raise, so it is the clip for that move.
  'Standing Calf Raise': 'https://www.youtube.com/watch?v=TsfuXEmvrZk',
};

// Derek's corrective clips, by the corrective template whose
// activation move they show. Shown in the movement warm-up card next to
// the activation line. Only templates whose activation move is named
// in the clip are listed: the other Nov 25 takes (band-resisted toe
// raise, box squat to overhead press, seated hip stretch leg lift,
// seated leg lift with yoga block, single-leg balance reach, standing
// hamstring raise) have no named move in the app, so they stay
// unwired rather than being forced onto the wrong move. Uploaded
// unlisted to Derek's YouTube channel Dec 17, 2026; frames checked
// the same day, each clip shows Derek doing the named move.
export const CES_TEMPLATE_VIDEOS: Record<string, string> = {
  // Feet turn out and knee valgus share this clip on purpose: both
  // templates activate with side-lying hip abduction, which is the
  // move the clip shows (knee valgus adds clamshells in the text).
  'feet-turn-out': 'https://www.youtube.com/watch?v=-ZPe0ZB9Lxc',
  'knee-valgus': 'https://www.youtube.com/watch?v=-ZPe0ZB9Lxc',
  // No heel-rise clip. The old one was a standing calf raise, and a
  // calf raise is not the heel-rise activation: the calves are the
  // tight muscle there, and the activation is toe lifts plus glute
  // bridges. No video is better than a video of the wrong move, so
  // heel-rise shows the plain no-video line until Derek films toe
  // lifts. The calf raise clip stays on Standing Calf Raise above.
};

// Demo videos for moves with no Derek clip yet. Curated form demos (slow lowering,
// neutral spine, no hype) found via web search Nov 22, 2026. Opens in a new tab so
// the workout never loses its place. No brand names in the link label.
// Dec 5, 2026 (Derek's rule: verify every linked video is the right
// exercise in correct form): three links were checked against their
// video titles and removed, NOT surfaced. Glute Bridge pointed at a
// hip thrust video ("How to feel hip thrusts more in your glutes").
// Split Squat pointed at a Bulgarian split squat (rear foot elevated
// on a bench), not the app's both-feet-on-the-floor split squat.
// Dumbbell Overhead Press pointed at a tips video ("Dont Do This When
// You Overhead Press") that does not show a dumbbell overhead press
// demo. Those three moves show "No video for this move yet" until
// Derek picks a correct link or films one.
const EXERCISE_DEMO_LINKS: Record<string, string> = {
  'Dumbbell Bench Press': 'https://www.youtube.com/watch?v=q1f4utk67jQ',
  'Romanian Deadlift': 'https://www.youtube.com/watch?v=JCPd_L-xI5k',
  'Push-Up': 'https://www.youtube.com/watch?v=8V-ZUMvQKr0',
  'Pallof Press': 'https://www.youtube.com/watch?v=axgv7H_VQOo',
  'Dead Bug': 'https://www.youtube.com/watch?v=GbSC02oU3To',
  'Bird Dog': 'https://www.youtube.com/watch?v=xEDnlOxeJH4',
  'Side Plank': 'https://www.youtube.com/watch?v=NXr4Fw8q60o',
  'Plank': 'https://www.youtube.com/watch?v=ASdvN_XEl_c',
  // Added Dec 17, 2026, replacing the unhosted stock clips. Each one
  // checked frame by frame the same day for the right exercise in
  // correct form: back squat (Jeremy Ethier), deadlift (Jeff Nippard,
  // conventional), goblet squat (BODi), lat pulldown, seated cable
  // row and single-arm row (White Coat Trainer).
  'Barbell Back Squat': 'https://www.youtube.com/watch?v=gcNh17Ckjgg',
  'Barbell Deadlift': 'https://www.youtube.com/watch?v=VL5Ab0T07e4',
  'Dumbbell Goblet Squat': 'https://www.youtube.com/watch?v=j0uIAbrawo4',
  'Lat Pulldown': 'https://www.youtube.com/watch?v=FDtwvLNjSYs',
  'Seated Cable Row': 'https://www.youtube.com/watch?v=nAZ3aGX00Ug',
  'Single-Arm Dumbbell Row': 'https://www.youtube.com/watch?v=TaHaD1tx9BI',
  // Added Dec 17, 2026, the last three moves that had no demo. Each
  // checked frame by frame the same day: glute bridge on the floor,
  // not a hip thrust (Girls Gone Strong); split squat with both feet
  // on the floor, not Bulgarian (REP); seated dumbbell press
  // (Nuffield Health).
  'Glute Bridge': 'https://www.youtube.com/watch?v=J1MfTMH_Vm4',
  'Split Squat': 'https://www.youtube.com/watch?v=s0DGUHAfJgk',
  'Seated Dumbbell Overhead Press': 'https://www.youtube.com/watch?v=poD_-zaG9hk',
  // Added Dec 17, 2026, the three planned moves still showing no
  // demo. Each checked frame by frame the same day: standing
  // dumbbell overhead press (White Coat Trainer), leg press
  // (ShapeSense), kettlebell swing (Anytime Fitness).
  'Dumbbell Overhead Press': 'https://www.youtube.com/watch?v=yizMbcuwCj4',
  'Leg Press': 'https://www.youtube.com/watch?v=D9ek5ejc4-I',
  'Kettlebell Swing': 'https://www.youtube.com/watch?v=lFXqK9NVxdo',
  // Added Dec 20, 2026, Derek approved. Eight moves that had no
  // demo, each checked Dec 19, 2026 against the app how-to from
  // thumbnail and storyboard frames, embeddable confirmed:
  // lateral lunge (E3 Rehab Exercise Library, deep full version,
  // the how-to cues a shorter step), Russian twist feet on floor
  // (OriGym), lateral raise to shoulder height (REP University),
  // chest fly flat bench (ShapeSense), leg curl lying face down
  // (ShapeSense), pike push-up feet on floor (LivestrongWoman),
  // walking lunge bodyweight (ShapeSense), bodyweight squat
  // (Girls Gone Strong, talky tutorial and deeper than the app
  // parallel cue, the how-to says parallel is enough).
  // Dumbbell Biceps Curl and Standing Trunk Rotation stay unwired:
  // their candidates could not be verified from frames, so they
  // show the plain no-video line until Derek watches or films.
  'Lateral Lunge': 'https://www.youtube.com/watch?v=tmhESsZcpDY',
  'Russian Twist': 'https://www.youtube.com/watch?v=ph1mHi0Ntb8',
  'Dumbbell Lateral Raise': 'https://www.youtube.com/watch?v=6CidVinYCME',
  'Dumbbell Chest Fly': 'https://www.youtube.com/watch?v=dwNSyFxcjz0',
  'Leg Curl': 'https://www.youtube.com/watch?v=Pdbs-ABVlNo',
  'Pike Push-Up': 'https://www.youtube.com/watch?v=x7_I5SUAd00',
  'Walking Lunge': 'https://www.youtube.com/watch?v=ZtOMyTX2Y6I',
  'Bodyweight Squat': 'https://www.youtube.com/watch?v=k3joOwL4cvg',
};

function e(
  id: string,
  name: string,
  sets: number,
  reps: string,
  restSec: number,
  howTo: string[],
  regression: string,
  swap?: string,
  tempo?: string,
  videoLabel?: string,
  regressionId?: string,
): Exercise {
  return { id, name, sets, reps, restSec, tempo, howTo, regression, regressionId, swap, videoLabel, videoUrl: EXERCISE_VIDEOS[name], demoUrl: EXERCISE_DEMO_LINKS[name] };
}

// ------------------------------------------------- CUSTOM-ONLY MOVES
// Extra moves for the custom workout log (Derek, Nov 25, 2026). Most
// are NOT in any planned workout. Four joined the planned Push, Upper,
// and Legs days Dec 19, 2026, when Derek flagged repetitive exercises
// in one workout (overhead press then seated press): Dumbbell Chest
// Fly, Dumbbell Lateral Raise, Dumbbell Biceps Curl, and Leg Curl.
// Each one replaces a same-pattern variant at the same sets, so weekly
// volume per muscle is unchanged. Chest fly, lateral raise, and
// leg curl got verified demo links Dec 20, 2026. Biceps curl still
// has none, so the player shows the plain no-video line for it,
// never an invented link. Defined here, before WORKOUTS,
// so findExerciseByName can search them without hitting a TDZ error
// during module load (the planned workouts look names up as they load).
export const CUSTOM_ONLY_EXERCISES: Exercise[] = [
  // Chest
  e('barbell-bench-press', 'Barbell Bench Press', 3, '8 reps', 90,
    ['Lie on a bench, feet flat on the floor, bar over your chest.', 'Lower the bar slowly to your chest.', 'Press up until your arms are straight.'],
    'Use just the bar, or dumbbells on a bench.',
    'Dumbbell Bench Press', '4/2/1', undefined, 'dumbbell-bench-press'),
  e('incline-dumbbell-bench-press', 'Incline Dumbbell Bench Press', 3, '10 reps', 60,
    ['Set the bench to a slight incline and lie back, dumbbells over your chest.', 'Lower the weights slowly to chest level.', 'Press up until your arms are straight.'],
    'Flat dumbbell bench press.',
    'Dumbbell Bench Press', '4/2/1', undefined, 'dumbbell-bench-press'),
  e('dumbbell-chest-fly', 'Dumbbell Chest Fly', 3, '12 reps', 60,
    ['Lie on a bench, dumbbells over your chest, elbows slightly bent.', 'Open your arms wide until you feel a stretch in your chest.', 'Bring them back up slowly.'],
    'Lighter dumbbells, shorter range.',
    'Dumbbell Bench Press', '4/2/1', undefined, 'dumbbell-bench-press'),
  e('dumbbell-floor-press', 'Dumbbell Floor Press', 3, '10 reps', 60,
    ['Lie on the floor, knees bent, dumbbells over your chest.', 'Lower until your elbows touch the floor.', 'Press up until your arms are straight.'],
    'Push-up on a wall.',
    'Push-Up', '4/2/1'),
  // Back
  e('barbell-row', 'Barbell Row', 3, '10 reps', 60,
    ['Hold the bar with both hands, hinge forward with a flat back.', 'Pull the bar to your belly button.', 'Lower slowly for 3 to 4 seconds.'],
    'Lighter bar, or a dumbbell row.',
    'Single-Arm Dumbbell Row', '4/2/1', undefined, 'single-arm-dumbbell-row'),
  e('pull-up', 'Pull-Up', 3, '5 reps', 90,
    ['Hang from the bar, hands just wider than your shoulders.', 'Pull your chin over the bar.', 'Lower slowly for 3 to 4 seconds.'],
    'Hang from the bar for 10 seconds, or use a band for help.',
    'Lat Pulldown', '4/2/1', undefined, 'lat-pulldown'),
  e('suspension-row', 'Suspension Row', 3, '10 reps', 60,
    ['Hold the straps, lean back, body in a straight line.', 'Pull your chest to your hands.', 'Lower slowly for 3 to 4 seconds.'],
    'Stand more upright to make it lighter.',
    'Seated Cable Row', '4/2/1', undefined, 'seated-cable-row'),
  e('resistance-band-row', 'Resistance Band Row', 3, '12 reps', 45,
    ['Sit tall, band around your feet, one end in each hand.', 'Pull the band to your belly button.', 'Let it out slowly for 3 to 4 seconds.'],
    'Use a lighter band.',
    'Seated Cable Row', '4/2/1', undefined, 'seated-cable-row'),
  // Bodyweight and dumbbell row variants (Dec 19, 2026 audit, item
  // 4): a client with no cable machine still trains back. The
  // doorframe and towel rows need no gear, only something sturdy
  // to hold. No demo link yet, so the player shows the plain
  // no-video line, never an invented link.
  e('two-arm-dumbbell-row', 'Two-Arm Dumbbell Row', 3, '10 reps', 60,
    ['Hold a dumbbell in each hand and hinge forward with a flat back.', 'Pull both weights to your belly button, squeezing your shoulder blades together.', 'Lower slowly for 3 to 4 seconds.'],
    'Lighter dumbbells, or row one arm at a time with a hand on a chair.',
    'Single-Arm Dumbbell Row', '4/2/1', undefined, 'single-arm-dumbbell-row'),
  e('doorframe-row', 'Doorframe Row', 3, '12 reps', 45,
    ['Stand facing a sturdy door frame and hold it with both hands at chest height.', 'Walk your feet close to the frame and lean back with a straight body, arms straight.', 'Pull your chest toward the frame, squeezing your shoulder blades together. Lower slowly for 3 to 4 seconds.'],
    'Stand more upright with your feet closer to the frame.',
    'Towel Row', '4/2/1'),
  e('towel-row', 'Towel Row', 3, '12 reps', 45,
    ['Loop a towel around a sturdy post or a closed, latched door handle. Check it holds before you lean on it.', 'Hold one end in each hand and lean back with a straight body, arms straight.', 'Pull your chest toward your hands, squeezing your shoulder blades together. Lower slowly for 3 to 4 seconds.'],
    'Stand more upright with your feet closer to the post.',
    'Doorframe Row', '4/2/1'),
  e('dumbbell-pullover', 'Dumbbell Pullover', 3, '10 reps', 60,
    ['Lie on a bench, hold one dumbbell with both hands over your chest.', 'Lower it slowly behind your head.', 'Pull it back over your chest.'],
    'Lighter dumbbell.',
    'Seated Cable Row', '4/2/1', undefined, 'seated-cable-row'),
  // Shoulders
  e('barbell-overhead-press', 'Barbell Overhead Press', 3, '8 reps', 90,
    ['Hold the bar at shoulder height, hands just wider than your shoulders.', 'Press up until your arms are straight.', 'Lower slowly for 3 to 4 seconds.'],
    'Use just the bar, or a seated dumbbell press.',
    'Dumbbell Overhead Press', '4/2/1', undefined, 'overhead-press'),
  e('dumbbell-lateral-raise', 'Dumbbell Lateral Raise', 3, '12 reps', 45,
    ['Hold a dumbbell in each hand at your sides.', 'Raise your arms out to shoulder height.', 'Lower slowly for 3 to 4 seconds.'],
    'Lighter dumbbells, or raise only halfway.',
    'Dumbbell Shrug', '4/2/1'),
  e('dumbbell-shrug', 'Dumbbell Shrug', 3, '12 reps', 45,
    ['Hold a dumbbell in each hand at your sides.', 'Shrug your shoulders up toward your ears.', 'Lower slowly. Do not roll your shoulders.'],
    'Lighter dumbbells.',
    'Dumbbell Overhead Press', '4/2/1', undefined, 'overhead-press'),
  e('seated-dumbbell-overhead-press', 'Seated Dumbbell Overhead Press', 3, '10 reps', 60,
    ['Sit on a bench, dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly for 3 to 4 seconds.'],
    'Press one arm at a time while seated.',
    'Dumbbell Overhead Press', '4/2/1'),
  // Legs
  e('leg-press', 'Leg Press', 3, '10 reps', 90,
    ['Sit in the machine, feet flat on the platform, knees bent.', 'Push the platform away until your legs are almost straight.', 'Lower slowly for 3 to 4 seconds.'],
    'Lighter weight, shorter range.',
    'Dumbbell Goblet Squat', '4/2/1', undefined, 'goblet-squat'),
  e('leg-curl', 'Leg Curl', 3, '12 reps', 60,
    ['Lie face down on the machine, heels under the pad.', 'Bend your knees and pull your heels toward your glutes.', 'Lower slowly for 3 to 4 seconds.'],
    'Lighter weight.',
    'Hip Thrust', '4/2/1', undefined, 'hip-thrust'),
  e('leg-extension', 'Leg Extension', 3, '12 reps', 60,
    ['Sit in the machine, ankles behind the pad.', 'Straighten your knees slowly.', 'Lower slowly for 3 to 4 seconds.'],
    'Lighter weight.',
    'Dumbbell Goblet Squat', '4/2/1', undefined, 'goblet-squat'),
  e('walking-lunge', 'Walking Lunge', 3, '10 reps each leg', 60,
    ['Step forward into a long lunge.', 'Lower straight down until your back knee nearly touches the floor.', 'Push through your front foot and step forward with the other leg.'],
    'Hold a chair and step in place.',
    'Split Squat', '4/2/1', undefined, 'split-squat'),
  e('hip-thrust', 'Hip Thrust', 3, '10 reps', 60,
    ['Sit with your upper back against a bench, dumbbell on your lap.', 'Push through your heels and lift your hips.', 'Lower slowly for 3 to 4 seconds.'],
    'Glute bridge on the floor.',
    'Glute Bridge', '4/2/1', undefined, 'glute-bridge'),
  e('standing-calf-raise', 'Standing Calf Raise', 3, '15 reps', 45,
    ['Stand tall, feet flat on the floor.', 'Rise up onto your toes.', 'Lower slowly for 3 to 4 seconds.'],
    'Hold a wall and raise both heels a little.',
    'Glute Bridge', '4/2/1'),
  e('kettlebell-swing', 'Kettlebell Swing', 3, '10 reps', 60,
    ['Stand with feet wide, kettlebell on the floor in front of you.', 'Hinge at the hips and swing the weight up to chest height.', 'Let it fall back and hinge again. Keep your back flat.'],
    'Use a lighter kettlebell, or a dumbbell held with both hands.',
    'Romanian Deadlift', '4/2/1', undefined, 'romanian-deadlift'),
  e('bodyweight-squat', 'Bodyweight Squat', 3, '12 reps', 45,
    ['Stand with feet shoulder-width apart, arms in front of you.', 'Sit back and down until your thighs are about parallel to the floor. That is deep enough, even if the video goes lower.', 'Push through your whole foot to stand.'],
    'Squat to a chair, or sit back only partway.',
    'Dumbbell Goblet Squat', '4/2/1'),
  e('dumbbell-lunge', 'Dumbbell Lunge', 3, '10 reps each leg', 60,
    ['Hold a dumbbell in each hand at your sides.', 'Step forward into a long lunge.', 'Push through your front foot and step back. Switch legs.'],
    'Lunge without dumbbells, hold a wall.',
    'Split Squat', '4/2/1', undefined, 'split-squat'),
  e('dumbbell-sumo-squat', 'Dumbbell Sumo Squat', 3, '12 reps', 60,
    ['Hold one dumbbell with both hands, feet wide, toes out.', 'Sit back and down until your thighs are about parallel to the floor.', 'Push through your whole foot to stand.'],
    'Squat to a chair with feet wide.',
    'Dumbbell Goblet Squat', '4/2/1', undefined, 'goblet-squat'),
  e('lateral-lunge', 'Lateral Lunge', 3, '10 reps each leg', 60,
    ['Stand tall and step wide to one side, toes pointing forward.', 'Sit your hips back over that foot and bend that knee. Keep the other leg straight. A shorter step and a shallower sit-back are fine, even though the video goes deep.', 'Push through the bent leg to stand. Hold a chair or wall for balance if you need to.'],
    'Step shorter and sit back only a little, holding a chair.',
    'Split Squat', '4/2/1', undefined, 'split-squat'),
  e('pike-push-up', 'Pike Push-Up', 3, '8 reps', 60,
    ['Start in a push-up position and walk your feet in so your hips lift high.', 'Bend your elbows and lower the top of your head toward the floor.', 'Press back up. Keep the movement slow and controlled.'],
    'Hands on a wall or sturdy chair, hips back, press away from the wall.',
    'Push-Up', '4/2/1'),
  // Bodyweight press and shoulder variants, so a no-gear client
  // never lands on a core move or an unavailable slot when the
  // push-up and pike push-up are already in the session.
  e('incline-push-up', 'Incline Push-Up', 3, '12 reps', 45,
    ['Put your hands on a sturdy chair, counter, or wall, body in one straight line.', 'Lower your chest toward your hands with control.', 'Push back up until your arms are straight.'],
    'Use a wall, or stand closer to it.',
    'Push-Up', '4/2/1'),
  e('standing-side-arm-raise', 'Standing Side Arm Raise', 3, '12 reps', 45,
    ['Stand tall, arms at your sides.', 'Raise your arms out to shoulder height, thumbs up.', 'Lower slowly for 3 to 4 seconds.'],
    'Raise only halfway, or one arm at a time holding a chair.',
    'Pike Push-Up', '4/2/1'),
  e('towel-biceps-curl', 'Towel Biceps Curl', 3, '12 reps', 45,
    ['Stand on the middle of a towel and hold one end in each hand, palms forward.', 'Curl your hands up to your shoulders, pulling against the towel.', 'Lower slowly for 3 to 4 seconds.'],
    'Pull more gently, or curl one arm at a time.',
    'Doorframe Row', '4/2/1'),
  // Arms. The app tracks five muscle groups and has no arms group, so
  // curls count toward back volume and triceps work toward shoulders
  // volume, the push and pull groups they assist. See EXERCISE_MUSCLE.
  e('dumbbell-biceps-curl', 'Dumbbell Biceps Curl', 3, '12 reps', 45,
    ['Hold a dumbbell in each hand at your sides, palms forward.', 'Curl the weights up to your shoulders.', 'Lower slowly for 3 to 4 seconds.'],
    'Lighter dumbbells.',
    'Dumbbell Hammer Curl', '4/2/1'),
  e('dumbbell-hammer-curl', 'Dumbbell Hammer Curl', 3, '12 reps', 45,
    ['Hold a dumbbell in each hand at your sides, palms facing each other.', 'Curl the weights up to your shoulders.', 'Lower slowly for 3 to 4 seconds.'],
    'Lighter dumbbells.',
    'Single-Arm Dumbbell Row', '4/2/1'),
  e('dumbbell-triceps-extension', 'Dumbbell Triceps Extension', 3, '12 reps', 45,
    ['Hold one dumbbell with both hands over your head.', 'Lower it slowly behind your head.', 'Press it back up until your arms are straight.'],
    'Use a lighter dumbbell, or lower it only partway.',
    'Push-Up', '4/2/1'),
  e('cable-triceps-pushdown', 'Cable Triceps Pushdown', 3, '12 reps', 45,
    ['Stand at the cable machine, hands on the bar, elbows at your sides.', 'Press the bar down until your arms are straight.', 'Let it rise slowly for 3 to 4 seconds.'],
    'Lighter weight on the cable.',
    'Push-Up', '4/2/1'),
  e('standing-hamstring-curl', 'Standing Hamstring Curl', 3, '12 reps each leg', 45,
    ['Stand tall and hold a chair or wall for balance.', 'Bend one knee and bring your heel toward your glute.', 'Lower slowly for 3 to 4 seconds. Switch legs.'],
    'Bend the knee only halfway.',
    'Glute Bridge', '4/2/1', undefined, 'glute-bridge'),
  // Core
  e('standing-march', 'Standing March', 2, '12 reps each side', 30,
    ['Stand tall near a wall or chair you can touch for balance.', 'Lift one knee toward hip height and reach the opposite arm forward.', 'Lower slowly and switch sides. Keep your hips level and your belly braced.'],
    'Lift the knee only a little, holding the chair.',
    'Side Plank', '4/2/1'),
  e('standing-trunk-rotation', 'Standing Trunk Rotation', 3, '10 reps each side', 30,
    ['Stand tall with feet planted and hands together at your chest. Hold a light dumbbell only if it feels easy.', 'Turn your chest slowly to one side. Keep your hips facing forward.', 'Return to the middle, then turn to the other side. Small, smooth turns.'],
    'Turn only a little, with no weight.',
    'Bird Dog', '4/2/1', undefined, 'bird-dog'),
  // Seed definitions for moves the time-fit dose dropped from
  // planned sessions (Dec 19, 2026): reference tracks, swaps, and
  // the custom log still clone them by name.
  e('single-arm-dumbbell-row', 'Single-Arm Dumbbell Row', 3, '10 reps each arm', 45,
    ['One hand and knee on a bench, dumbbell in the free hand.', 'Pull the weight to your hip.', 'Lower slowly for 3 seconds.'],
    'Use a lighter dumbbell or a band.',
    'Seated Cable Row', '4/2/1', undefined, 'seated-cable-row'),
  e('step-up', 'Step-Up', 3, '10 reps each leg', 45,
    ['Stand facing a low step or box.', 'Step up with one foot and drive through that heel.', 'Step down slowly and switch legs.'],
    'Use a lower step, or hold a wall for balance.',
    'Walking Lunge', '4/2/1', undefined, 'walking-lunge'),
  e('single-leg-rdl', 'Single-Leg Romanian Deadlift', 2, '8 reps each leg', 45,
    ['Stand on one leg, soft knee, dumbbell in the opposite hand.', 'Hinge at the hips and reach the weight toward the floor.', 'Stand tall, squeezing your glute.'],
    'Touch a wall for balance, or keep the back toe on the floor.',
    'Romanian deadlift with two legs', '4/2/1', undefined, 'romanian-deadlift'),
  // Bird Dog lives here too: the first workout no longer carries
  // it, and the split builders clone it by name.
  e('bird-dog', 'Bird Dog', 2, '12 reps each side', 30,
    ['Start on hands and knees, back flat.', 'Reach one arm forward and the opposite leg back.', 'Hold for 2 seconds, then switch sides without rocking your hips.'],
    'Lift only the arm, or only the leg.',
    'Dead Bug', '4/2/1', undefined, 'dead-bug'),
  // Plank lives here now: it is no longer in the 45 and 60 minute
  // workouts, so this entry keeps it findable for the reference
  // tracks and the custom workout log.
  e('plank', 'Plank', 2, '30 seconds', 30,
    ['Support yourself on your forearms and toes, body in one straight line.', 'Squeeze your glutes and brace your belly.', 'Breathe steadily.'],
    'Plank on knees instead of toes.',
    'Dead Bug', '4/2/1', undefined, 'dead-bug'),
  e('crunch', 'Crunch', 3, '12 reps', 30,
    ['Lie on your back, knees bent, hands across your chest.', 'Lift your shoulders off the floor.', 'Lower slowly. Do not pull on your neck.'],
    'Lift only your shoulders a little.',
    'Plank', '4/2/1'),
  e('leg-raise', 'Leg Raise', 3, '10 reps', 30,
    ['Lie on your back, legs straight, hands at your sides.', 'Raise your legs until they point at the ceiling.', 'Lower slowly without letting your low back lift.'],
    'Bend your knees.',
    'Dead Bug', '4/2/1', undefined, 'dead-bug'),
  e('russian-twist', 'Russian Twist', 3, '10 reps each side', 30,
    ['Sit on the floor, knees bent, feet on the floor.', 'Lean back a little and twist to one side.', 'Twist to the other side. Keep your chest up.'],
    'Lean back less and twist only a little.',
    'Dead Bug', '4/2/1', undefined, 'dead-bug'),
  e('farmers-carry', "Farmer's Carry", 3, '30 seconds', 60,
    ['Hold a heavy dumbbell in each hand at your sides.', 'Stand tall and walk in a straight line.', 'Keep your shoulders down and your belly braced.'],
    'Lighter dumbbells, shorter walk.',
    'Plank', '4/2/1'),
];

// ------------------------------------------------- ORDER, PLANES, PATTERNS
// Derek, Dec 19, 2026: NASM and Mind Pump structure in every session.
// Corrective warm-up first (time-boxed in store.ts), power while fresh,
// compounds heaviest first, accessories next, core last. Planes are
// checked across the week: sagittal (forward and back), frontal (side
// to side), and transverse (turning, or resisting a turn). The primary
// plane below is what weekly verification counts. Single-arm rows and
// single-leg work also resist turning and side sway, but they are not
// counted as the named transverse or frontal slot, so a week cannot
// pass on secondary demand alone.
export type ExerciseKind = 'power' | 'compound' | 'accessory' | 'core';
export type PlaneOfMotion = 'sagittal' | 'frontal' | 'transverse';

const EXERCISE_ORDER: Record<string, { kind: ExerciseKind; rank: number; plane: PlaneOfMotion; pattern: string }> = {
  'Kettlebell Swing': { kind: 'power', rank: 0, plane: 'sagittal', pattern: 'power-hinge' },
  'Barbell Deadlift': { kind: 'compound', rank: 10, plane: 'sagittal', pattern: 'bilateral-hinge' },
  'Barbell Back Squat': { kind: 'compound', rank: 11, plane: 'sagittal', pattern: 'squat' },
  'Leg Press': { kind: 'compound', rank: 12, plane: 'sagittal', pattern: 'squat' },
  'Dumbbell Goblet Squat': { kind: 'compound', rank: 13, plane: 'sagittal', pattern: 'squat' },
  'Bodyweight Squat': { kind: 'compound', rank: 14, plane: 'sagittal', pattern: 'squat' },
  'Dumbbell Sumo Squat': { kind: 'compound', rank: 15, plane: 'frontal', pattern: 'squat' },
  'Romanian Deadlift': { kind: 'compound', rank: 16, plane: 'sagittal', pattern: 'bilateral-hinge' },
  'Barbell Bench Press': { kind: 'compound', rank: 17, plane: 'sagittal', pattern: 'horizontal-press' },
  'Dumbbell Bench Press': { kind: 'compound', rank: 18, plane: 'sagittal', pattern: 'horizontal-press' },
  'Incline Dumbbell Bench Press': { kind: 'compound', rank: 19, plane: 'sagittal', pattern: 'horizontal-press' },
  'Dumbbell Floor Press': { kind: 'compound', rank: 20, plane: 'sagittal', pattern: 'horizontal-press' },
  'Lat Pulldown': { kind: 'compound', rank: 21, plane: 'sagittal', pattern: 'vertical-pull' },
  'Pull-Up': { kind: 'compound', rank: 22, plane: 'sagittal', pattern: 'vertical-pull' },
  'Barbell Row': { kind: 'compound', rank: 23, plane: 'sagittal', pattern: 'horizontal-row' },
  'Seated Cable Row': { kind: 'compound', rank: 24, plane: 'sagittal', pattern: 'horizontal-row' },
  'Single-Arm Dumbbell Row': { kind: 'compound', rank: 25, plane: 'sagittal', pattern: 'horizontal-row' },
  'Resistance Band Row': { kind: 'compound', rank: 26, plane: 'sagittal', pattern: 'horizontal-row' },
  'Suspension Row': { kind: 'compound', rank: 27, plane: 'sagittal', pattern: 'horizontal-row' },
  'Two-Arm Dumbbell Row': { kind: 'compound', rank: 25.5, plane: 'sagittal', pattern: 'horizontal-row' },
  'Doorframe Row': { kind: 'compound', rank: 27.5, plane: 'sagittal', pattern: 'horizontal-row' },
  'Towel Row': { kind: 'compound', rank: 27.6, plane: 'sagittal', pattern: 'horizontal-row' },
  'Barbell Overhead Press': { kind: 'compound', rank: 28, plane: 'sagittal', pattern: 'vertical-press' },
  'Dumbbell Overhead Press': { kind: 'compound', rank: 29, plane: 'sagittal', pattern: 'vertical-press' },
  'Seated Dumbbell Overhead Press': { kind: 'compound', rank: 30, plane: 'sagittal', pattern: 'vertical-press' },
  'Pike Push-Up': { kind: 'compound', rank: 31, plane: 'sagittal', pattern: 'vertical-press' },
  'Push-Up': { kind: 'compound', rank: 32, plane: 'sagittal', pattern: 'horizontal-press' },
  'Incline Push-Up': { kind: 'compound', rank: 32.5, plane: 'sagittal', pattern: 'horizontal-press' },
  'Split Squat': { kind: 'compound', rank: 33, plane: 'sagittal', pattern: 'single-leg-knee' },
  'Step-Up': { kind: 'compound', rank: 34, plane: 'sagittal', pattern: 'single-leg-knee' },
  'Walking Lunge': { kind: 'compound', rank: 35, plane: 'sagittal', pattern: 'single-leg-knee' },
  'Dumbbell Lunge': { kind: 'compound', rank: 36, plane: 'sagittal', pattern: 'single-leg-knee' },
  'Single-Leg Romanian Deadlift': { kind: 'compound', rank: 37, plane: 'sagittal', pattern: 'single-leg-hinge' },
  'Lateral Lunge': { kind: 'compound', rank: 38, plane: 'frontal', pattern: 'frontal-lower' },
  'Hip Thrust': { kind: 'accessory', rank: 50, plane: 'sagittal', pattern: 'hip-extension' },
  'Glute Bridge': { kind: 'accessory', rank: 51, plane: 'sagittal', pattern: 'hip-extension' },
  'Leg Curl': { kind: 'accessory', rank: 52, plane: 'sagittal', pattern: 'knee-flexion' },
  'Standing Hamstring Curl': { kind: 'accessory', rank: 52.5, plane: 'sagittal', pattern: 'knee-flexion' },
  'Leg Extension': { kind: 'accessory', rank: 53, plane: 'sagittal', pattern: 'knee-extension' },
  'Dumbbell Chest Fly': { kind: 'accessory', rank: 54, plane: 'sagittal', pattern: 'chest-fly' },
  'Dumbbell Pullover': { kind: 'accessory', rank: 55, plane: 'sagittal', pattern: 'pullover' },
  'Dumbbell Lateral Raise': { kind: 'accessory', rank: 56, plane: 'frontal', pattern: 'lateral-raise' },
  'Standing Side Arm Raise': { kind: 'accessory', rank: 56.5, plane: 'frontal', pattern: 'lateral-raise' },
  'Dumbbell Biceps Curl': { kind: 'accessory', rank: 57, plane: 'sagittal', pattern: 'curl' },
  'Dumbbell Hammer Curl': { kind: 'accessory', rank: 58, plane: 'sagittal', pattern: 'curl' },
  'Towel Biceps Curl': { kind: 'accessory', rank: 58.5, plane: 'sagittal', pattern: 'curl' },
  'Dumbbell Triceps Extension': { kind: 'accessory', rank: 59, plane: 'sagittal', pattern: 'triceps' },
  'Cable Triceps Pushdown': { kind: 'accessory', rank: 60, plane: 'sagittal', pattern: 'triceps' },
  'Dumbbell Shrug': { kind: 'accessory', rank: 61, plane: 'frontal', pattern: 'shrug' },
  'Standing Calf Raise': { kind: 'accessory', rank: 62, plane: 'sagittal', pattern: 'calf-raise' },
  'Pallof Press': { kind: 'core', rank: 70, plane: 'transverse', pattern: 'core-anti-rotation' },
  'Russian Twist': { kind: 'core', rank: 71, plane: 'transverse', pattern: 'core-rotation' },
  'Standing Trunk Rotation': { kind: 'core', rank: 72, plane: 'transverse', pattern: 'core-rotation' },
  'Bird Dog': { kind: 'core', rank: 73, plane: 'transverse', pattern: 'core-anti-rotation' },
  'Standing March': { kind: 'core', rank: 73.5, plane: 'transverse', pattern: 'core-anti-rotation' },
  'Side Plank': { kind: 'core', rank: 74, plane: 'frontal', pattern: 'core-lateral' },
  'Dead Bug': { kind: 'core', rank: 75, plane: 'sagittal', pattern: 'core-anti-extension' },
  'Plank': { kind: 'core', rank: 76, plane: 'sagittal', pattern: 'core-anti-extension' },
  'Crunch': { kind: 'core', rank: 77, plane: 'sagittal', pattern: 'core-flexion' },
  'Leg Raise': { kind: 'core', rank: 78, plane: 'sagittal', pattern: 'core-flexion' },
  "Farmer's Carry": { kind: 'core', rank: 79, plane: 'frontal', pattern: 'carry' },
};

export function exerciseKind(name: string): ExerciseKind {
  return EXERCISE_ORDER[name]?.kind ?? 'accessory';
}
export function exercisePlane(name: string): PlaneOfMotion {
  return EXERCISE_ORDER[name]?.plane ?? 'sagittal';
}
export function exercisePattern(name: string): string {
  return EXERCISE_ORDER[name]?.pattern ?? name.toLowerCase();
}
export function exerciseOrderRank(name: string): number {
  return EXERCISE_ORDER[name]?.rank ?? 65;
}

/** Stable session order: power, compounds heaviest first, accessories,
 * core. Equal ranks keep the written order. */
export function sortExercisesByOrder<T extends { name: string; superset?: string }>(exercises: T[]): T[] {
  // Superset partners stay together at the place of the highest
  // priority partner, so the player walks the pair in order:
  // compound first, its superset partner next, then the next lift.
  const groupRank = new Map<string, number>();
  for (const ex of exercises) {
    if (!ex.superset) continue;
    const rank = exerciseOrderRank(ex.name);
    groupRank.set(ex.superset, Math.min(groupRank.get(ex.superset) ?? rank, rank));
  }
  const rankOf = (ex: T) => (ex.superset ? groupRank.get(ex.superset) ?? exerciseOrderRank(ex.name) : exerciseOrderRank(ex.name));
  return exercises
    .map((ex, i) => ({ ex, i }))
    .sort((a, b) => rankOf(a.ex) - rankOf(b.ex)
      || String(a.ex.superset || '').localeCompare(String(b.ex.superset || ''))
      || exerciseOrderRank(a.ex.name) - exerciseOrderRank(b.ex.name)
      || a.i - b.i)
    .map(({ ex }) => ex);
}

/** Plain superset lines for a session, one per group, in session
 * order. Empty when the session has no supersets. */
export function supersetLinesFor(exercises: Exercise[]): string[] {
  const groups = new Map<string, string[]>();
  for (const ex of exercises) {
    if (!ex.superset) continue;
    const list = groups.get(ex.superset) || [];
    if (!list.includes(ex.name)) list.push(ex.name);
    groups.set(ex.superset, list);
  }
  return [...groups.values()]
    .filter((names) => names.length > 1)
    .map((names) => `Superset: ${names.join(' and ')}. Do one set of each, rest, then repeat.`);
}

export interface SessionExercise {
  planned: Exercise;
  resolved: ResolvedExercise;
}

/** Resolve a whole session for one client: equipment and flagged-move
 * swaps, no repeated move when another fallback fits, then session
 * order. A fallback keeps its own order class, so a home swap can
 * never leave an accessory or core move sitting in a compound slot:
 * it moves to its proper place in the session instead. */

/** Reps for a swapped-in move. A one-side-at-a-time swap for a
 * two-side move keeps the count and gains the each-side label, so
 * the time model counts both sides. The reverse drops the label. */
export function repsForSwap(planned: Exercise, candidate: Exercise): string {
  const plannedEach = /each (side|leg|arm)/i.test(planned.reps);
  const candidateEach = candidate.reps.match(/each (side|leg|arm)/i);
  if (candidateEach && !plannedEach) {
    const parsed = parseReps(planned.reps);
    if (parsed.timed) return `${planned.reps} each ${candidateEach[1].toLowerCase()}`;
    if (parsed.count !== null) return `${parsed.count} reps each ${candidateEach[1].toLowerCase()}`;
  }
  if (!candidateEach && plannedEach) return planned.reps.replace(/\s*each (side|leg|arm)/i, '');
  return planned.reps;
}

export function resolveSessionExercises(
  exercises: Exercise[],
  equipment: string[] | undefined | null,
  flaggedIds: string[] = [],
  healthFlags: string[] = [],
): SessionExercise[] {
  const flagged = new Set(flaggedIds);
  // Reserve every planned move the client can do, so an earlier swap
  // cannot steal a later planned move and duplicate it. A move that
  // does not fit the client's health flags is never reserved and
  // never handed back as doable (audit item 1).
  const used = new Set<string>(
    exercises
      .filter((ex) => !flagged.has(ex.id) && exerciseNeedsMet(ex, equipment)
        && !exerciseContraindicationReason(ex.name, healthFlags))
      .map((ex) => ex.name),
  );
  const out: SessionExercise[] = [];
  for (const planned of exercises) {
    const rawCandidates: string[] = [];
    if (planned.swap) rawCandidates.push(resolveSwapName(planned.swap) ?? planned.swap);
    rawCandidates.push(...(EXERCISE_FALLBACKS[planned.id] ?? []));
    // Prefer a fallback that keeps the planned pattern, plane, and
    // order class. Pallof Press at home becomes Standing Trunk
    // Rotation (transverse), not Dead Bug (sagittal), even though
    // the old swap field names Dead Bug first.
    const candidates = rawCandidates
      .map((name, i) => {
        const c = findExerciseByName(name);
        const eachSideMismatch = c
          && /each (side|leg|arm)/i.test(c.reps) !== /each (side|leg|arm)/i.test(planned.reps);
        const score = c
          ? (exercisePattern(c.name) === exercisePattern(planned.name) ? 4 : 0)
            + (EXERCISE_MUSCLE[c.name] && EXERCISE_MUSCLE[c.name] === EXERCISE_MUSCLE[planned.name] ? 3 : 0)
            + (exercisePlane(c.name) === exercisePlane(planned.name) ? 2 : 0)
            + (exerciseKind(c.name) === exerciseKind(planned.name) ? 1 : 0)
            - (eachSideMismatch ? 2 : 0)
          : -1;
        return { name, i, score };
      })
      .sort((a, b) => b.score - a.score || a.i - b.i)
      .map(({ name }) => name);
    let resolved: ResolvedExercise | null = null;
    const contraReason = exerciseContraindicationReason(planned.name, healthFlags);
    const mustSwap = flagged.has(planned.id) || !!contraReason || !exerciseNeedsMet(planned, equipment);
    const swapReason = flagged.has(planned.id)
      ? 'you marked it'
      : contraReason ? `contraindication: ${contraReason}` : exerciseNeeds(planned);
    if (!mustSwap) {
      resolved = { exercise: planned, swappedFrom: null, missingEquipment: null, unavailable: false };
    } else {
      for (const name of candidates) {
        const candidate = findExerciseByName(name);
        if (!candidate || used.has(candidate.name) || flagged.has(candidate.id)) continue;
        if (!exerciseNeedsMet(candidate, equipment)) continue;
        if (exerciseContraindicationReason(candidate.name, healthFlags)) continue;
        resolved = {
          exercise: { ...candidate, sets: planned.sets, reps: repsForSwap(planned, candidate), restSec: planned.restSec, tempo: planned.tempo ?? candidate.tempo, superset: planned.superset },
          swappedFrom: planned.name,
          missingEquipment: swapReason,
          unavailable: false,
        };
        break;
      }
      if (!resolved && !mustSwap) {
        // Planned move repeats an earlier resolved move and no other
        // fallback fits. Keep it rather than inventing a move.
        resolved = { exercise: planned, swappedFrom: null, missingEquipment: null, unavailable: false };
      }
      if (!resolved) {
        resolved = {
          exercise: planned,
          swappedFrom: null,
          missingEquipment: swapReason,
          unavailable: true,
        };
      }
    }
    if (resolved.swappedFrom) used.add(resolved.exercise.name);
    out.push({ planned, resolved });
  }
  const order = sortExercisesByOrder(out.map((item) => item.resolved.exercise));
  return out
    .map((item, i) => ({ item, i }))
    .sort((a, b) => order.indexOf(a.item.resolved.exercise) - order.indexOf(b.item.resolved.exercise) || a.i - b.i)
    .map(({ item }) => item);
}

export const WORKOUTS: Workout[] = [  {
    id: 'day1-first',
    title: 'Your First Workout',
    phase: 1,
    day: 'Day 1',
    minutes: 14,
    note: 'Your very first session. Three moves, one set each. Short, gentle, and made to be finished. Rest as long as you need between moves.',
    exercises: [
      e('goblet-squat', 'Dumbbell Goblet Squat', 1, '12 reps', 60,
        ['Hold one dumbbell at your chest with both hands.', 'Sit back and down until your thighs are about parallel to the floor.', 'Push through your whole foot to stand. Keep your chest up.'],
        'Squat to a chair. Sit down, then stand up.',
        'Bodyweight squat to a chair', '4/2/1', DEREK_CLIP, 'bodyweight-squat'),
      e('seated-cable-row', 'Seated Cable Row', 1, '12 reps', 60,
        ['Sit tall, knees slightly bent, and hold the handle with both hands.', 'Pull the handle to your belly button, squeezing your shoulder blades together.', 'Lower slowly for 3 to 4 seconds.'],
        'Use a lighter weight or a resistance band.',
        'Single-Arm Dumbbell Row', '4/2/1', DEREK_CLIP, 'single-arm-dumbbell-row'),
      e('dead-bug', 'Dead Bug', 1, '12 reps', 30,
        ['Lie on your back, arms up, knees bent at 90 degrees.', 'Slowly lower one arm and the opposite leg toward the floor.', 'Return and switch sides. Keep your low back pressed gently to the floor.'],
        'Lower only the arms, or only the legs.',
        'Plank on knees', '4/2/1'),
    ],
  },
  {
    id: 'p1a',
    title: 'Phase 1 Workout A',
    phase: 1,
    day: 'Day A',
    minutes: 35,
    note: 'Slow tempo on every rep. Lower for 3 to 4 seconds. Take 1 to 2 rest days between strength days.',
    exercises: [
      e('goblet-squat', 'Dumbbell Goblet Squat', 3, '12 reps', 60,
        ['Hold one dumbbell at your chest with both hands.', 'Sit back and down until your thighs are about parallel to the floor.', 'Push through your whole foot to stand.'],
        'Squat to a chair. Sit down, then stand up.',
        'Bodyweight Squat', '4/2/1', DEREK_CLIP, 'bodyweight-squat'),
      e('romanian-deadlift', 'Romanian Deadlift', 2, '12 reps', 60,
        ['Hold dumbbells in front of your thighs, knees soft.', 'Push your hips back and lower the weights down your legs.', 'Stop when you feel a stretch in your hamstrings, then stand tall.'],
        'Use very light dumbbells or no weight, hands on thighs.',
        'Glute Bridge', '4/2/1', undefined, 'glute-bridge'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 3, '12 reps', 60,
        ['Lie on a bench, dumbbells over your chest.', 'Lower the weights slowly to chest level.', 'Press up until your arms are straight.'],
        'Floor press. Lie on the floor so your elbows stop at the floor.',
        'Push-up on a wall', '4/2/1', undefined, 'dumbbell-floor-press'),
      e('overhead-press', 'Dumbbell Overhead Press', 2, '12 reps', 60,
        ['Hold dumbbells at shoulder height, palms forward.', 'Press up until your arms are straight.', 'Lower slowly for 3 to 4 seconds.'],
        'Press one arm at a time while seated.',
        'Push-up on a wall', '4/2/1', undefined, 'seated-dumbbell-overhead-press'),
      e('lat-pulldown', 'Lat Pulldown', 2, '12 reps', 60,
        ['Sit at the machine, knees under the pad, hands wide on the bar.', 'Pull the bar down to your upper chest.', 'Let it rise slowly for 3 to 4 seconds.'],
        'Use a lighter weight or a resistance band pulldown.',
        'Seated Cable Row', '4/2/1', DEREK_CLIP, 'seated-cable-row'),
      e('step-up', 'Step-Up', 3, '12 reps each leg', 60,
        ['Stand facing a low step or box.', 'Step up with one foot and drive through that heel.', 'Step down slowly and switch legs.'],
        'Use a lower step, or hold a wall for balance.',
        'Walking Lunge', '4/2/1', undefined, 'walking-lunge'),
      e('pallof-press', 'Pallof Press', 2, '12 reps each side', 30,
        ['Stand sideways to a cable or band at chest height.', 'Press the handle straight out and hold.', 'Resist the pull. Return slowly.'],
        'Use a lighter band or shorten the hold.',
        'Dead Bug', '4/2/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p1b',
    title: 'Phase 1 Workout B',
    phase: 1,
    day: 'Day B',
    minutes: 35,
    note: 'Slow tempo on every rep. Lower for 3 to 4 seconds. Take 1 to 2 rest days between strength days.',
    exercises: [
      e('split-squat', 'Split Squat', 1, '12 reps each leg', 60,
        ['Take a long step forward and plant both feet.', 'Lower straight down until your back knee nearly touches the floor.', 'Push through your front foot to stand.'],
        'Hold a chair for balance and shorten the range.',
        'Glute Bridge', '4/2/1', undefined, 'glute-bridge'),
      e('single-leg-rdl', 'Single-Leg Romanian Deadlift', 1, '12 reps each leg', 60,
        ['Stand on one leg, soft knee, dumbbell in the opposite hand.', 'Hinge at the hips and reach the weight toward the floor.', 'Stand tall, squeezing your glute.'],
        'Touch a wall for balance, or keep the back toe on the floor.',
        'Romanian deadlift with two legs', '4/2/1', "Derek's video", 'romanian-deadlift'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 2, '12 reps', 60,
        ['Lie on a bench, dumbbells over your chest.', 'Lower the weights slowly to chest level.', 'Press up until your arms are straight.'],
        'Floor press. Lie on the floor so your elbows stop at the floor.',
        'Push-up on a wall', '4/2/1', undefined, 'dumbbell-floor-press'),
      e('overhead-press', 'Dumbbell Overhead Press', 3, '12 reps', 60,
        ['Hold dumbbells at shoulder height, palms forward.', 'Press up until your arms are straight.', 'Lower slowly for 3 to 4 seconds.'],
        'Press one arm at a time while seated.',
        'Push-up on a wall', '4/2/1', undefined, 'seated-dumbbell-overhead-press'),
      e('seated-cable-row', 'Seated Cable Row', 2, '12 reps', 60,
        ['Sit tall, knees slightly bent, and hold the handle with both hands.', 'Pull the handle to your belly button.', 'Lower slowly for 3 to 4 seconds.'],
        'Use a lighter weight or a resistance band.',
        'Single-Arm Dumbbell Row', '4/2/1', DEREK_CLIP, 'single-arm-dumbbell-row'),
      e('side-plank', 'Side Plank', 2, '15 seconds each side', 30,
        ['Lie on your side, elbow under your shoulder.', 'Lift your hips into a straight line.', 'Hold and breathe. Switch sides.'],
        'Side plank on knees instead of feet.',
        'Dead Bug', '4/2/1', undefined, 'dead-bug'),
      e('glute-bridge', 'Glute Bridge', 2, '15 reps', 30,
        ['Lie on your back, knees bent, feet flat.', 'Push through your heels and lift your hips.', 'Lower slowly for 3 to 4 seconds.'],
        'Shorten the lift. Raise your hips only halfway.',
        'Hip thrust with a dumbbell', '4/2/1'),
    ],
  },
  {
    id: 'p2a',
    title: 'Phase 2 Workout A',
    phase: 2,
    day: 'Day A',
    minutes: 40,
    note: 'Heavier than Phase 1, still controlled. Rest 0 to 60 seconds between moves.',
    exercises: [
      e('goblet-squat', 'Dumbbell Goblet Squat', 3, '10 reps', 45,
        ['Hold one dumbbell at your chest with both hands.', 'Sit back and down until your thighs are about parallel to the floor.', 'Push through your whole foot to stand.'],
        'Squat to a chair. Sit down, then stand up.',
        'Barbell Back Squat', '3/2/1', DEREK_CLIP, 'bodyweight-squat'),
      e('romanian-deadlift', 'Romanian Deadlift', 4, '10 reps', 45,
        ['Hold dumbbells in front of your thighs, knees soft.', 'Push your hips back and lower the weights down your legs.', 'Stand tall, squeezing your glutes.'],
        'Use lighter dumbbells or no weight.',
        'Glute Bridge', '3/2/1', undefined, 'glute-bridge'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 3, '10 reps', 45,
        ['Lie on a bench, dumbbells over your chest.', 'Lower the weights slowly to chest level.', 'Press up until your arms are straight.'],
        'Floor press instead.',
        'Push-up on a bench', '3/2/1', undefined, 'dumbbell-floor-press'),
      e('overhead-press', 'Dumbbell Overhead Press', 3, '10 reps', 45,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/2/1', undefined, 'seated-dumbbell-overhead-press'),
      e('single-arm-dumbbell-row', 'Single-Arm Dumbbell Row', 3, '10 reps each arm', 45,
        ['One hand and knee on a bench, dumbbell in the free hand.', 'Pull the weight to your hip.', 'Lower slowly for 3 seconds.'],
        'Use a lighter dumbbell or a band.',
        'Seated Cable Row', '3/2/1', DEREK_CLIP, 'seated-cable-row'),
      e('step-up', 'Step-Up', 3, '10 reps each leg', 45,
        ['Stand facing a low step or box.', 'Step up and drive through your heel.', 'Step down slowly and switch legs.'],
        'Use a lower step or hold a wall.',
        'Split Squat', '3/2/1', undefined, 'split-squat'),
      e('side-plank', 'Side Plank', 3, '30 seconds each side', 30,
        ['Lie on your side, elbow under your shoulder.', 'Lift your hips into a straight line.', 'Hold and breathe. Switch sides.'],
        'Side plank on knees instead of feet.',
        'Dead Bug', '3/2/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p2b',
    title: 'Phase 2 Workout B',
    phase: 2,
    day: 'Day B',
    minutes: 40,
    note: 'Heavier than Phase 1, still controlled. Rest 0 to 60 seconds between moves.',
    exercises: [
      e('barbell-back-squat', 'Barbell Back Squat', 3, '8 reps', 60,
        ['Set the bar across your upper back, feet shoulder-width.', 'Sit back and down, chest up, knees tracking over toes.', 'Push through your whole foot to stand.'],
        'Goblet squat with a dumbbell.',
        'Leg Press', '3/2/1', DEREK_CLIP, 'goblet-squat'),
      e('single-leg-rdl', 'Single-Leg Romanian Deadlift', 3, '8 reps each leg', 45,
        ['Stand on one leg, soft knee, dumbbell in the opposite hand.', 'Hinge at the hips and reach toward the floor.', 'Stand tall, squeezing your glute.'],
        'Touch a wall for balance.',
        'Romanian deadlift with two legs', '3/2/1', "Derek's video", 'romanian-deadlift'),
      e('overhead-press', 'Dumbbell Overhead Press', 3, '10 reps', 45,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/2/1', undefined, 'seated-dumbbell-overhead-press'),
      e('push-up', 'Push-Up', 3, '10 reps', 45,
        ['Hands under shoulders, body in one straight line.', 'Lower with control.', 'Push up strong.'],
        'Push-up on a bench.',
        'Dumbbell Bench Press', '3/2/1', undefined, 'dumbbell-floor-press'),
      e('lat-pulldown', 'Lat Pulldown', 3, '10 reps', 45,
        ['Sit at the machine, knees under the pad.', 'Pull the bar down to your upper chest.', 'Let it rise slowly.'],
        'Use a lighter weight or a band pulldown.',
        'Seated Cable Row', '3/2/1', DEREK_CLIP, 'seated-cable-row'),
      e('pallof-press', 'Pallof Press', 1, '10 reps each side', 30,
        ['Stand sideways to a cable or band at chest height.', 'Press the handle straight out and hold.', 'Resist the pull. Return slowly.'],
        'Use a lighter band or shorten the hold.',
        'Dead Bug', '3/2/1', undefined, 'dead-bug'),
      e('bird-dog', 'Bird Dog', 1, '8 reps each side', 30,
        ['Start on hands and knees, back flat.', 'Reach one arm forward and the opposite leg back.', 'Hold for 2 seconds, then switch.'],
        'Lift only the arm, or only the leg.',
        'Dead Bug', '3/2/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p3a',
    title: 'Phase 3 Workout A',
    phase: 3,
    day: 'Day A',
    minutes: 50,
    note: 'Main lifts get 90 seconds to 2 minutes of rest. Accessories get 0 to 60 seconds.',
    exercises: [
      e('barbell-back-squat', 'Barbell Back Squat', 4, '6 reps', 120,
        ['Set the bar across your upper back, feet shoulder-width.', 'Sit back and down, chest up, knees tracking over toes.', 'Drive through your whole foot to stand.'],
        'Goblet squat with a dumbbell.',
        'Leg Press', '3/1/1', DEREK_CLIP, 'goblet-squat'),
      e('romanian-deadlift', 'Romanian Deadlift', 3, '8 reps', 90,
        ['Hold dumbbells in front of your thighs, knees soft.', 'Push your hips back and lower the weights down your legs.', 'Stand tall, squeezing your glutes.'],
        'Use lighter dumbbells or no weight.',
        'Glute Bridge', '3/1/1', undefined, 'glute-bridge'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 4, '8 reps', 90,
        ['Lie on a bench, dumbbells over your chest.', 'Lower the weights to chest level.', 'Press up until your arms are straight.'],
        'Floor press instead.',
        'Push-Up', '3/1/1', undefined, 'dumbbell-floor-press'),
      e('overhead-press', 'Dumbbell Overhead Press', 3, '8 reps', 90,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/1/1', undefined, 'seated-dumbbell-overhead-press'),
      e('seated-cable-row', 'Seated Cable Row', 4, '10 reps', 90,
        ['Sit tall, knees slightly bent.', 'Pull the handle to your belly button.', 'Lower slowly.'],
        'Use a lighter weight or a band.',
        'Single-Arm Dumbbell Row', '3/1/1', DEREK_CLIP, 'single-arm-dumbbell-row'),
      e('step-up', 'Step-Up', 3, '10 reps each leg', 45,
        ['Stand facing a step or box.', 'Step up and drive through your heel.', 'Step down slowly.'],
        'Use a lower step.',
        'Split Squat', '3/1/1', undefined, 'split-squat'),
      e('pallof-press', 'Pallof Press', 4, '10 reps each side', 30,
        ['Stand sideways to a cable or band at chest height.', 'Press the handle straight out and hold.', 'Resist the pull. Return slowly.'],
        'Use a lighter band or shorten the hold.',
        'Dead Bug', '3/1/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p3b',
    title: 'Phase 3 Workout B',
    phase: 3,
    day: 'Day B',
    minutes: 50,
    note: 'Main lifts get 90 seconds to 2 minutes of rest. Accessories get 0 to 60 seconds.',
    exercises: [
      e('barbell-deadlift', 'Barbell Deadlift', 4, '6 reps', 120,
        ['Stand with the bar over your mid-foot.', 'Grip the bar, chest up, and push the floor away.', 'Stand tall, then lower with control.'],
        'Romanian deadlift with dumbbells.',
        'Trap bar deadlift', '3/1/1', DEREK_CLIP, 'romanian-deadlift'),
      e('dumbbell-goblet-squat', 'Dumbbell Goblet Squat', 3, '8 reps', 90,
        ['Hold one dumbbell at your chest with both hands.', 'Sit back and down until your thighs are about parallel to the floor.', 'Push through your whole foot to stand.'],
        'Squat to a chair. Sit down, then stand up.',
        'Bodyweight Squat', '3/1/1', DEREK_CLIP, 'bodyweight-squat'),
      e('overhead-press', 'Dumbbell Overhead Press', 4, '8 reps', 90,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/1/1', undefined, 'seated-dumbbell-overhead-press'),
      e('push-up', 'Push-Up', 3, '8 reps', 90,
        ['Hands under shoulders, body in one straight line.', 'Lower with control.', 'Push up strong.'],
        'Push-up on a bench.',
        'Dumbbell Bench Press', '3/1/1', undefined, 'dumbbell-floor-press'),
      e('single-arm-dumbbell-row', 'Single-Arm Dumbbell Row', 3, '8 reps each arm', 90,
        ['One hand and knee on a bench, dumbbell in the free hand.', 'Pull the weight to your hip.', 'Lower slowly.'],
        'Use a lighter dumbbell or a band.',
        'Seated Cable Row', '3/1/1', DEREK_CLIP, 'seated-cable-row'),
      e('single-leg-rdl', 'Single-Leg Romanian Deadlift', 4, '8 reps each leg', 45,
        ['Stand on one leg, soft knee.', 'Hinge at the hips and reach toward the floor.', 'Stand tall, squeezing your glute.'],
        'Touch a wall for balance.',
        'Romanian deadlift with two legs', '3/1/1', "Derek's video", 'romanian-deadlift'),
      e('side-plank', 'Side Plank', 2, '30 seconds each side', 30,
        ['Lie on your side, elbow under your shoulder.', 'Lift your hips into a straight line.', 'Hold and breathe.'],
        'Side plank on knees.',
        'Dead Bug', '3/1/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p4a',
    title: 'Phase 4 Workout A',
    phase: 4,
    day: 'Day A',
    minutes: 60,
    note: 'Maximal strength. Rest 3 to 5 minutes between sets on main lifts. Only after Phase 3 and a clean Week 12 retest.',
    exercises: [
      e('barbell-back-squat', 'Barbell Back Squat', 5, '3 reps', 240,
        ['Set the bar across your upper back, feet shoulder-width.', 'Sit back and down with control, chest up.', 'Drive through your whole foot to stand.'],
        'Drop to a goblet squat at a lighter load.',
        'Leg Press', '3/1/1', DEREK_CLIP, 'goblet-squat'),
      e('romanian-deadlift', 'Romanian Deadlift', 4, '5 reps', 180,
        ['Hold dumbbells in front of your thighs, knees soft.', 'Push your hips back and lower the weights down your legs.', 'Stand tall, squeezing your glutes.'],
        'Use lighter dumbbells or no weight.',
        'Glute Bridge', '3/1/1', undefined, 'glute-bridge'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 4, '5 reps', 180,
        ['Lie on a bench, dumbbells over your chest.', 'Lower the weights to chest level.', 'Press up with control.'],
        'Floor press instead.',
        'Push-Up', '3/1/1', undefined, 'dumbbell-floor-press'),
      e('overhead-press', 'Dumbbell Overhead Press', 4, '5 reps', 180,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/1/1', undefined, 'seated-dumbbell-overhead-press'),
      e('seated-cable-row', 'Seated Cable Row', 4, '5 reps', 180,
        ['Sit tall, knees slightly bent.', 'Pull the handle to your belly button.', 'Lower slowly.'],
        'Use a lighter weight.',
        'Single-Arm Dumbbell Row', '3/1/1', DEREK_CLIP, 'single-arm-dumbbell-row'),
      e('step-up', 'Step-Up', 4, '5 reps each leg', 120,
        ['Stand facing a step or box.', 'Step up and drive through your heel.', 'Step down slowly.'],
        'Use a lower step.',
        'Split Squat', '3/1/1', undefined, 'split-squat'),
      e('side-plank', 'Side Plank', 4, '45 seconds each side', 60,
        ['Lie on your side, elbow under your shoulder.', 'Lift your hips into a straight line.', 'Hold and breathe. Switch sides.'],
        'Side plank on knees instead of feet.',
        'Dead Bug', '3/1/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p4b',
    title: 'Phase 4 Workout B',
    phase: 4,
    day: 'Day B',
    minutes: 60,
    note: 'Maximal strength. Rest 3 to 5 minutes between sets on main lifts. Only after Phase 3 and a clean Week 12 retest.',
    exercises: [
      e('barbell-deadlift', 'Barbell Deadlift', 5, '3 reps', 240,
        ['Stand with the bar over your mid-foot.', 'Grip the bar, chest up, and push the floor away.', 'Stand tall, then lower with control.'],
        'Romanian deadlift with dumbbells.',
        'Trap bar deadlift', '3/1/1', DEREK_CLIP, 'romanian-deadlift'),
      e('dumbbell-goblet-squat', 'Dumbbell Goblet Squat', 4, '5 reps', 120,
        ['Hold one dumbbell at your chest with both hands.', 'Sit back and down until your thighs are about parallel to the floor.', 'Push through your whole foot to stand.'],
        'Squat to a chair. Sit down, then stand up.',
        'Bodyweight Squat', '3/1/1', DEREK_CLIP, 'bodyweight-squat'),
      e('overhead-press', 'Dumbbell Overhead Press', 4, '5 reps', 180,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/1/1', undefined, 'seated-dumbbell-overhead-press'),
      e('push-up', 'Push-Up', 4, '5 reps', 180,
        ['Hands under shoulders, body in one straight line.', 'Lower with control.', 'Push up strong.'],
        'Push-up on a bench.',
        'Dumbbell Bench Press', '3/1/1', undefined, 'dumbbell-floor-press'),
      e('lat-pulldown', 'Lat Pulldown', 4, '5 reps', 180,
        ['Sit at the machine, knees under the pad.', 'Pull the bar down to your upper chest.', 'Let it rise slowly.'],
        'Use a lighter weight.',
        'Seated Cable Row', '3/1/1', DEREK_CLIP, 'seated-cable-row'),
      e('split-squat', 'Split Squat', 4, '5 reps each leg', 120,
        ['Take a long step forward, both feet flat on the floor.', 'Lower straight down until your back knee nearly touches the floor.', 'Press through your front foot to stand tall.'],
        'Hold a chair for balance and shorten the range.',
        'Glute Bridge', '3/1/1', undefined, 'glute-bridge'),
      e('pallof-press', 'Pallof Press', 4, '5 reps each side', 60,
        ['Stand sideways to a cable or band at chest height.', 'Press the handle straight out and hold.', 'Resist the pull. Return slowly.'],
        'Use a lighter band.',
        'Dead Bug', '3/1/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p5a',
    title: 'Phase 5 Workout A',
    phase: 5,
    day: 'Day A',
    minutes: 60,
    note: 'Power. Fast, controlled, explosive reps. Locked until a clean form retest and Derek approves it in Coach.',
    exercises: [
      e('barbell-back-squat', 'Barbell Back Squat', 4, '3 reps', 240,
        ['Set the bar across your upper back.', 'Lower with control, then drive up fast.', 'Land the rep with steady feet and a braced core.'],
        'Goblet squat at a lighter load, driven up fast.',
        'Leg Press', '3/1/1', DEREK_CLIP, 'goblet-squat'),
      e('kettlebell-swing', 'Kettlebell Swing', 4, '5 reps', 180,
        ['Stand with feet wide, kettlebell on the floor in front of you.', 'Hinge at the hips and swing the weight up to chest height.', 'Let it fall back and hinge again. Keep your back flat.'],
        'Use a lighter kettlebell, or a dumbbell held with both hands.',
        'Glute Bridge', '1/0/1', undefined, 'glute-bridge'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 4, '5 reps', 180,
        ['Lie on a bench, dumbbells over your chest.', 'Lower the weights to chest level.', 'Press up with control.'],
        'Floor press instead.',
        'Push-Up', '3/1/1', undefined, 'dumbbell-floor-press'),
      e('overhead-press', 'Dumbbell Overhead Press', 4, '5 reps', 180,
        ['Hold dumbbells at shoulder height.', 'Press up fast and strong.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/1/1', undefined, 'seated-dumbbell-overhead-press'),
      e('single-arm-dumbbell-row', 'Single-Arm Dumbbell Row', 3, '5 reps each arm', 180,
        ['One hand and knee on a bench.', 'Pull the weight to your hip with speed and control.', 'Lower slowly.'],
        'Use a lighter dumbbell.',
        'Seated Cable Row', '3/1/1', DEREK_CLIP, 'seated-cable-row'),
      e('step-up', 'Step-Up', 4, '5 reps each leg', 120,
        ['Stand facing a step or box.', 'Step up and drive through your heel.', 'Step down slowly.'],
        'Use a lower step.',
        'Split Squat', '3/1/1', undefined, 'split-squat'),
      e('side-plank', 'Side Plank', 4, '30 seconds each side', 60,
        ['Lie on your side, elbow under your shoulder.', 'Lift your hips into a straight line.', 'Hold and breathe. Switch sides.'],
        'Side plank on knees instead of feet.',
        'Dead Bug', '3/1/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p5b',
    title: 'Phase 5 Workout B',
    phase: 5,
    day: 'Day B',
    minutes: 60,
    note: 'Power. Fast, controlled, explosive reps. Locked until a clean form retest and Derek approves it in Coach.',
    exercises: [
      e('kettlebell-swing', 'Kettlebell Swing', 3, '5 reps', 180,
        ['Stand with feet wide, kettlebell on the floor in front of you.', 'Hinge at the hips and swing the weight up to chest height.', 'Let it fall back and hinge again. Keep your back flat.'],
        'Use a lighter kettlebell, or a dumbbell held with both hands.',
        'Glute Bridge', '1/0/1', undefined, 'glute-bridge'),
      e('dumbbell-goblet-squat', 'Dumbbell Goblet Squat', 3, '5 reps', 120,
        ['Hold one dumbbell at your chest with both hands.', 'Sit back and down until your thighs are about parallel to the floor.', 'Push through your whole foot to stand.'],
        'Squat to a chair. Sit down, then stand up.',
        'Bodyweight Squat', '3/1/1', DEREK_CLIP, 'bodyweight-squat'),
      e('push-up', 'Push-Up', 3, '5 reps', 180,
        ['Hands under shoulders, body in one straight line.', 'Lower with control.', 'Push up fast and strong.'],
        'Push-up on a bench.',
        'Dumbbell Bench Press', '3/1/1', undefined, 'dumbbell-floor-press'),
      e('overhead-press', 'Dumbbell Overhead Press', 3, '5 reps', 180,
        ['Hold dumbbells at shoulder height.', 'Press up fast and strong.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/1/1', undefined, 'seated-dumbbell-overhead-press'),
      e('lat-pulldown', 'Lat Pulldown', 4, '5 reps', 180,
        ['Sit at the machine, knees under the pad.', 'Pull the bar down to your upper chest.', 'Let it rise slowly.'],
        'Use a lighter weight.',
        'Seated Cable Row', '3/1/1', DEREK_CLIP, 'seated-cable-row'),
      e('single-leg-rdl', 'Single-Leg Romanian Deadlift', 3, '5 reps each leg', 120,
        ['Stand on one leg, soft knee.', 'Hinge and reach toward the floor.', 'Drive up fast and stand tall.'],
        'Touch a wall for balance.',
        'Romanian deadlift with two legs', '3/1/1', "Derek's video", 'romanian-deadlift'),
      e('pallof-press', 'Pallof Press', 2, '5 reps each side', 60,
        ['Stand sideways to a cable or band at chest height.', 'Press the handle straight out and hold.', 'Resist the pull. Return slowly.'],
        'Use a lighter band or shorten the hold.',
        'Dead Bug', '3/1/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p1-60',
    title: 'Phase 1 Longest Full-Body Workout',
    phase: 1,
    day: 'Longest day',
    minutes: 60,
    note: 'Slow tempo on every rep. Lower for 3 to 4 seconds. Take 1 to 2 rest days between strength days.',
    exercises: [
      e('goblet-squat', 'Dumbbell Goblet Squat', 3, '12 reps', 60,
        ['Hold one dumbbell at your chest with both hands.', 'Sit back and down until your thighs are about parallel to the floor.', 'Push through your whole foot to stand.'],
        'Squat to a chair. Sit down, then stand up.',
        'Bodyweight Squat', '4/2/1', DEREK_CLIP, 'bodyweight-squat'),
      e('romanian-deadlift', 'Romanian Deadlift', 3, '12 reps', 60,
        ['Hold dumbbells in front of your thighs, knees soft.', 'Push your hips back and lower the weights down your legs.', 'Stop when you feel a stretch in your hamstrings, then stand tall.'],
        'Use very light dumbbells or no weight, hands on thighs.',
        'Glute Bridge', '4/2/1', undefined, 'glute-bridge'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 3, '12 reps', 60,
        ['Lie on a bench, dumbbells over your chest.', 'Lower the weights slowly to chest level.', 'Press up until your arms are straight.'],
        'Floor press. Lie on the floor so your elbows stop at the floor.',
        'Push-up on a wall', '4/2/1', undefined, 'dumbbell-floor-press'),
      e('seated-cable-row', 'Seated Cable Row', 3, '12 reps', 60,
        ['Sit tall, knees slightly bent, and hold the handle with both hands.', 'Pull the handle to your belly button, squeezing your shoulder blades together.', 'Lower slowly for 3 to 4 seconds.'],
        'Use a lighter weight or a resistance band.',
        'Single-Arm Dumbbell Row', '4/2/1', DEREK_CLIP, 'single-arm-dumbbell-row'),
      e('split-squat', 'Split Squat', 3, '12 reps each leg', 60,
        ['Take a long step forward and plant both feet.', 'Lower straight down until your back knee nearly touches the floor.', 'Push through your front foot to stand.'],
        'Hold a chair for balance and shorten the range.',
        'Glute Bridge', '4/2/1', undefined, 'glute-bridge'),
      e('overhead-press', 'Dumbbell Overhead Press', 3, '12 reps', 60,
        ['Hold dumbbells at shoulder height, palms forward.', 'Press up until your arms are straight.', 'Lower slowly for 3 to 4 seconds.'],
        'Press one arm at a time while seated.',
        'Push-up on a wall', '4/2/1', undefined, 'seated-dumbbell-overhead-press'),
      e('pallof-press', 'Pallof Press', 3, '12 reps each side', 30,
        ['Stand sideways to a cable or band at chest height.', 'Press the handle straight out and hold.', 'Resist the pull. Return slowly.'],
        'Use a lighter band or shorten the hold.',
        'Dead Bug', '4/2/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p2-60',
    title: 'Phase 2 Longest Full-Body Workout',
    phase: 2,
    day: 'Longest day',
    minutes: 60,
    note: 'Heavier than Phase 1, still controlled. Rest 0 to 60 seconds between moves. Take 1 to 2 rest days between strength days.',
    exercises: [
      e('barbell-back-squat', 'Barbell Back Squat', 4, '10 reps', 60,
        ['Set the bar across your upper back, feet shoulder-width.', 'Sit back and down, chest up, knees tracking over toes.', 'Push through your whole foot to stand.'],
        'Goblet squat with a dumbbell.',
        'Leg Press', '3/2/1', DEREK_CLIP, 'goblet-squat'),
      e('romanian-deadlift', 'Romanian Deadlift', 4, '10 reps', 45,
        ['Hold dumbbells in front of your thighs, knees soft.', 'Push your hips back and lower the weights down your legs.', 'Stand tall, squeezing your glutes.'],
        'Use lighter dumbbells or no weight.',
        'Glute Bridge', '3/2/1', undefined, 'glute-bridge'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 4, '10 reps', 45,
        ['Lie on a bench, dumbbells over your chest.', 'Lower the weights slowly to chest level.', 'Press up until your arms are straight.'],
        'Floor press instead.',
        'Push-up on a bench', '3/2/1', undefined, 'dumbbell-floor-press'),
      e('single-arm-dumbbell-row', 'Single-Arm Dumbbell Row', 4, '10 reps each arm', 45,
        ['One hand and knee on a bench, dumbbell in the free hand.', 'Pull the weight to your hip.', 'Lower slowly for 3 seconds.'],
        'Use a lighter dumbbell or a band.',
        'Seated Cable Row', '3/2/1', DEREK_CLIP, 'seated-cable-row'),
      e('overhead-press', 'Dumbbell Overhead Press', 4, '10 reps', 45,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/2/1', undefined, 'seated-dumbbell-overhead-press'),
      e('single-leg-rdl', 'Single-Leg Romanian Deadlift', 2, '8 reps each leg', 45,
        ['Stand on one leg, soft knee, dumbbell in the opposite hand.', 'Hinge at the hips and reach toward the floor.', 'Stand tall, squeezing your glute.'],
        'Touch a wall for balance.',
        'Romanian deadlift with two legs', '3/2/1', "Derek's video", 'romanian-deadlift'),
      e('step-up', 'Step-Up', 2, '10 reps each leg', 45,
        ['Stand facing a low step or box.', 'Step up and drive through your heel.', 'Step down slowly and switch legs.'],
        'Use a lower step or hold a wall.',
        'Split Squat', '3/2/1', undefined, 'split-squat'),
      e('pallof-press', 'Pallof Press', 4, '10 reps each side', 30,
        ['Stand sideways to a cable or band at chest height.', 'Press the handle straight out and hold.', 'Resist the pull. Return slowly.'],
        'Use a lighter band or shorten the hold.',
        'Dead Bug', '3/2/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p3-60',
    title: 'Phase 3 Longest Full-Body Workout',
    phase: 3,
    day: 'Longest day',
    minutes: 60,
    note: 'Main lifts get 90 seconds to 2 minutes of rest. Accessories get 0 to 60 seconds. Take 1 to 2 rest days between strength days.',
    exercises: [
      e('barbell-back-squat', 'Barbell Back Squat', 4, '6 reps', 120,
        ['Set the bar across your upper back, feet shoulder-width.', 'Sit back and down, chest up, knees tracking over toes.', 'Drive through your whole foot to stand.'],
        'Goblet squat with a dumbbell.',
        'Leg Press', '3/1/1', DEREK_CLIP, 'goblet-squat'),
      e('romanian-deadlift', 'Romanian Deadlift', 4, '8 reps', 90,
        ['Hold dumbbells in front of your thighs, knees soft.', 'Push your hips back and lower the weights down your legs.', 'Stand tall, squeezing your glutes.'],
        'Use lighter dumbbells or no weight.',
        'Glute Bridge', '3/1/1', undefined, 'glute-bridge'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 4, '8 reps', 90,
        ['Lie on a bench, dumbbells over your chest.', 'Lower the weights to chest level.', 'Press up until your arms are straight.'],
        'Floor press instead.',
        'Push-Up', '3/1/1', undefined, 'dumbbell-floor-press'),
      e('seated-cable-row', 'Seated Cable Row', 4, '10 reps', 90,
        ['Sit tall, knees slightly bent.', 'Pull the handle to your belly button.', 'Lower slowly.'],
        'Use a lighter weight or a band.',
        'Single-Arm Dumbbell Row', '3/1/1', DEREK_CLIP, 'single-arm-dumbbell-row'),
      e('overhead-press', 'Dumbbell Overhead Press', 4, '8 reps', 90,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/1/1', undefined, 'seated-dumbbell-overhead-press'),
      e('single-leg-rdl', 'Single-Leg Romanian Deadlift', 5, '8 reps each leg', 45,
        ['Stand on one leg, soft knee.', 'Hinge at the hips and reach toward the floor.', 'Stand tall, squeezing your glute.'],
        'Touch a wall for balance.',
        'Romanian deadlift with two legs', '3/1/1', "Derek's video", 'romanian-deadlift'),
      e('pallof-press', 'Pallof Press', 5, '10 reps each side', 30,
        ['Stand sideways to a cable or band at chest height.', 'Press the handle straight out and hold.', 'Resist the pull. Return slowly.'],
        'Use a lighter band or shorten the hold.',
        'Dead Bug', '3/1/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p4-60',
    title: 'Phase 4 Longest Full-Body Workout',
    phase: 4,
    day: 'Longest day',
    minutes: 60,
    note: 'Maximal strength. Rest 3 to 5 minutes between sets on main lifts. Only after Phase 3 and a clean Week 12 retest. Take 1 to 2 rest days between strength days.',
    exercises: [
      e('barbell-back-squat', 'Barbell Back Squat', 4, '3 reps', 180,
        ['Set the bar across your upper back, feet shoulder-width.', 'Sit back and down with control, chest up.', 'Drive through your whole foot to stand.'],
        'Drop to a goblet squat at a lighter load.',
        'Leg Press', '3/1/1', DEREK_CLIP, 'goblet-squat'),
      e('romanian-deadlift', 'Romanian Deadlift', 4, '5 reps', 180,
        ['Hold dumbbells in front of your thighs, knees soft.', 'Push your hips back and lower the weights down your legs.', 'Stand tall, squeezing your glutes.'],
        'Use lighter dumbbells or no weight.',
        'Glute Bridge', '3/1/1', undefined, 'glute-bridge'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 4, '5 reps', 180,
        ['Lie on a bench, dumbbells over your chest.', 'Lower the weights to chest level.', 'Press up with control.'],
        'Floor press instead.',
        'Push-Up', '3/1/1', undefined, 'dumbbell-floor-press'),
      e('seated-cable-row', 'Seated Cable Row', 4, '5 reps', 180,
        ['Sit tall, knees slightly bent.', 'Pull the handle to your belly button.', 'Lower slowly.'],
        'Use a lighter weight.',
        'Single-Arm Dumbbell Row', '3/1/1', DEREK_CLIP, 'single-arm-dumbbell-row'),
      e('overhead-press', 'Dumbbell Overhead Press', 4, '5 reps', 180,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/1/1', undefined, 'seated-dumbbell-overhead-press'),
      e('split-squat', 'Split Squat', 5, '5 reps each leg', 120,
        ['Take a long step forward, both feet flat on the floor.', 'Lower straight down until your back knee nearly touches the floor.', 'Press through your front foot to stand tall.'],
        'Hold a chair for balance and shorten the range.',
        'Glute Bridge', '3/1/1', undefined, 'glute-bridge'),
      e('pallof-press', 'Pallof Press', 6, '5 reps each side', 60,
        ['Stand sideways to a cable or band at chest height.', 'Press the handle straight out and hold.', 'Resist the pull. Return slowly.'],
        'Use a lighter band.',
        'Dead Bug', '3/1/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p5-60',
    title: 'Phase 5 Longest Full-Body Workout',
    phase: 5,
    day: 'Longest day',
    minutes: 60,
    note: 'Power. Fast, controlled, explosive reps. Rest 3 to 5 minutes between sets on main lifts. Locked until a clean form retest and Derek approves it in Coach.',
    exercises: [
      e('barbell-back-squat', 'Barbell Back Squat', 4, '3 reps', 180,
        ['Set the bar across your upper back.', 'Lower with control, then drive up fast.', 'Land the rep with steady feet and a braced core.'],
        'Goblet squat at a lighter load, driven up fast.',
        'Leg Press', '3/1/1', DEREK_CLIP, 'goblet-squat'),
      e('kettlebell-swing', 'Kettlebell Swing', 4, '5 reps', 180,
        ['Stand with feet wide, kettlebell on the floor in front of you.', 'Hinge at the hips and swing the weight up to chest height.', 'Let it fall back and hinge again. Keep your back flat.'],
        'Use a lighter kettlebell, or a dumbbell held with both hands.',
        'Glute Bridge', '1/0/1', undefined, 'glute-bridge'),
      e('push-up', 'Push-Up', 4, '5 reps', 180,
        ['Hands under shoulders, body in one straight line.', 'Lower with control.', 'Push up fast and strong.'],
        'Push-up on a bench.',
        'Dumbbell Bench Press', '3/1/1', undefined, 'dumbbell-floor-press'),
      e('overhead-press', 'Dumbbell Overhead Press', 4, '5 reps', 180,
        ['Hold dumbbells at shoulder height.', 'Press up fast and strong.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/1/1', undefined, 'seated-dumbbell-overhead-press'),
      e('seated-cable-row', 'Seated Cable Row', 4, '5 reps', 180,
        ['Sit tall, knees slightly bent.', 'Pull the handle to your belly button.', 'Lower slowly.'],
        'Use a lighter weight.',
        'Single-Arm Dumbbell Row', '3/1/1', DEREK_CLIP, 'single-arm-dumbbell-row'),
      e('single-leg-rdl', 'Single-Leg Romanian Deadlift', 5, '5 reps each leg', 180,
        ['Stand on one leg, soft knee.', 'Hinge and reach toward the floor.', 'Drive up fast and stand tall.'],
        'Touch a wall for balance.',
        'Romanian deadlift with two legs', '3/1/1', "Derek's video", 'romanian-deadlift'),
      e('pallof-press', 'Pallof Press', 5, '5 reps each side', 60,
        ['Stand sideways to a cable or band at chest height.', 'Press the handle straight out and hold.', 'Resist the pull. Return slowly.'],
        'Use a lighter band.',
        'Dead Bug', '3/1/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p1-45',
    title: 'Phase 1 Longer Full-Body Workout',
    phase: 1,
    day: 'Longer day',
    minutes: 45,
    note: 'Slow tempo on every rep. Lower for 3 to 4 seconds. Take 1 to 2 rest days between strength days.',
    exercises: [
      e('goblet-squat', 'Dumbbell Goblet Squat', 3, '12 reps', 60,
        ['Hold one dumbbell at your chest with both hands.', 'Sit back and down until your thighs are about parallel to the floor.', 'Push through your whole foot to stand.'],
        'Squat to a chair. Sit down, then stand up.',
        'Bodyweight Squat', '4/2/1', DEREK_CLIP, 'bodyweight-squat'),
      e('romanian-deadlift', 'Romanian Deadlift', 3, '12 reps', 60,
        ['Hold dumbbells in front of your thighs, knees soft.', 'Push your hips back and lower the weights down your legs.', 'Stop when you feel a stretch in your hamstrings, then stand tall.'],
        'Use very light dumbbells or no weight, hands on thighs.',
        'Glute Bridge', '4/2/1', undefined, 'glute-bridge'),
      e('split-squat', 'Split Squat', 3, '12 reps each leg', 60,
        ['Take a long step forward and plant both feet.', 'Lower straight down until your back knee nearly touches the floor.', 'Push through your front foot to stand.'],
        'Hold a chair for balance and shorten the range.',
        'Glute Bridge', '4/2/1', undefined, 'glute-bridge'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 2, '12 reps', 60,
        ['Lie on a bench, dumbbells over your chest.', 'Lower the weights slowly to chest level.', 'Press up until your arms are straight.'],
        'Floor press. Lie on the floor so your elbows stop at the floor.',
        'Push-up on a wall', '4/2/1', undefined, 'dumbbell-floor-press'),
      e('seated-cable-row', 'Seated Cable Row', 2, '12 reps', 60,
        ['Sit tall, knees slightly bent, and hold the handle with both hands.', 'Pull the handle to your belly button, squeezing your shoulder blades together.', 'Lower slowly for 3 to 4 seconds.'],
        'Use a lighter weight or a resistance band.',
        'Single-Arm Dumbbell Row', '4/2/1', DEREK_CLIP, 'single-arm-dumbbell-row'),
      e('overhead-press', 'Dumbbell Overhead Press', 2, '12 reps', 60,
        ['Hold dumbbells at shoulder height, palms forward.', 'Press up until your arms are straight.', 'Lower slowly for 3 to 4 seconds.'],
        'Press one arm at a time while seated.',
        'Push-up on a wall', '4/2/1', undefined, 'seated-dumbbell-overhead-press'),
      e('pallof-press', 'Pallof Press', 2, '12 reps each side', 30,
        ['Stand sideways to a cable or band at chest height.', 'Press the handle straight out and hold.', 'Resist the pull. Return slowly.'],
        'Use a lighter band or shorten the hold.',
        'Dead Bug', '4/2/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p2-45',
    title: 'Phase 2 Longer Full-Body Workout',
    phase: 2,
    day: 'Longer day',
    minutes: 45,
    note: 'Heavier than Phase 1, still controlled. Rest 0 to 60 seconds between moves. Take 1 to 2 rest days between strength days.',
    exercises: [
      e('barbell-back-squat', 'Barbell Back Squat', 4, '8 reps', 60,
        ['Set the bar across your upper back, feet shoulder-width.', 'Sit back and down, chest up, knees tracking over toes.', 'Push through your whole foot to stand.'],
        'Goblet squat with a dumbbell.',
        'Leg Press', '3/2/1', DEREK_CLIP, 'goblet-squat'),
      e('romanian-deadlift', 'Romanian Deadlift', 4, '10 reps', 45,
        ['Hold dumbbells in front of your thighs, knees soft.', 'Push your hips back and lower the weights down your legs.', 'Stand tall, squeezing your glutes.'],
        'Use lighter dumbbells or no weight.',
        'Glute Bridge', '3/2/1', undefined, 'glute-bridge'),
      e('step-up', 'Step-Up', 4, '10 reps each leg', 45,
        ['Stand facing a low step or box.', 'Step up and drive through your heel.', 'Step down slowly and switch legs.'],
        'Use a lower step or hold a wall.',
        'Split Squat', '3/2/1', undefined, 'split-squat'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 3, '10 reps', 45,
        ['Lie on a bench, dumbbells over your chest.', 'Lower the weights slowly to chest level.', 'Press up until your arms are straight.'],
        'Floor press instead.',
        'Push-up on a bench', '3/2/1', undefined, 'dumbbell-floor-press'),
      e('single-arm-dumbbell-row', 'Single-Arm Dumbbell Row', 3, '10 reps each arm', 45,
        ['One hand and knee on a bench, dumbbell in the free hand.', 'Pull the weight to your hip.', 'Lower slowly for 3 seconds.'],
        'Use a lighter dumbbell or a band.',
        'Seated Cable Row', '3/2/1', DEREK_CLIP, 'seated-cable-row'),
      e('overhead-press', 'Dumbbell Overhead Press', 3, '10 reps', 45,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/2/1', undefined, 'seated-dumbbell-overhead-press'),
      e('pallof-press', 'Pallof Press', 3, '10 reps each side', 30,
        ['Stand sideways to a cable or band at chest height.', 'Press the handle straight out and hold.', 'Resist the pull. Return slowly.'],
        'Use a lighter band or shorten the hold.',
        'Dead Bug', '3/2/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'p3-45',
    title: 'Phase 3 Longer Full-Body Workout',
    phase: 3,
    day: 'Longer day',
    minutes: 45,
    note: 'Main lifts get 90 seconds to 2 minutes of rest. Accessories get 0 to 60 seconds. Take 1 to 2 rest days between strength days.',
    exercises: [
      e('barbell-back-squat', 'Barbell Back Squat', 4, '6 reps', 120,
        ['Set the bar across your upper back, feet shoulder-width.', 'Sit back and down, chest up, knees tracking over toes.', 'Drive through your whole foot to stand.'],
        'Goblet squat with a dumbbell.',
        'Leg Press', '3/1/1', DEREK_CLIP, 'goblet-squat'),
      e('romanian-deadlift', 'Romanian Deadlift', 4, '8 reps', 90,
        ['Hold dumbbells in front of your thighs, knees soft.', 'Push your hips back and lower the weights down your legs.', 'Stand tall, squeezing your glutes.'],
        'Use lighter dumbbells or no weight.',
        'Glute Bridge', '3/1/1', undefined, 'glute-bridge'),
      e('split-squat', 'Split Squat', 5, '10 reps each leg', 45,
        ['Take a long step forward and plant both feet.', 'Lower straight down until your back knee nearly touches the floor.', 'Push through your front foot to stand.'],
        'Hold a chair for balance and shorten the range.',
        'Glute Bridge', '3/1/1', undefined, 'glute-bridge'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 3, '8 reps', 90,
        ['Lie on a bench, dumbbells over your chest.', 'Lower the weights to chest level.', 'Press up until your arms are straight.'],
        'Floor press instead.',
        'Push-Up', '3/1/1', undefined, 'dumbbell-floor-press'),
      e('seated-cable-row', 'Seated Cable Row', 3, '10 reps', 90,
        ['Sit tall, knees slightly bent.', 'Pull the handle to your belly button.', 'Lower slowly.'],
        'Use a lighter weight or a band.',
        'Single-Arm Dumbbell Row', '3/1/1', DEREK_CLIP, 'single-arm-dumbbell-row'),
      e('overhead-press', 'Dumbbell Overhead Press', 3, '8 reps', 90,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/1/1', undefined, 'seated-dumbbell-overhead-press'),
      e('pallof-press', 'Pallof Press', 4, '10 reps each side', 30,
        ['Stand sideways to a cable or band at chest height.', 'Press the handle straight out and hold.', 'Resist the pull. Return slowly.'],
        'Use a lighter band or shorten the hold.',
        'Dead Bug', '3/1/1', undefined, 'dead-bug'),
    ],
  },
  {
    id: 'track-block-1',
    title: 'Short Track: Block 1',
    phase: 1,
    day: 'Short track',
    minutes: 15,
    note: 'The short track for busy days. Shorter workouts need more days a week to hit the same weekly total. Do one block, or stack blocks when you have more time.',
    exercises: [
      e('goblet-squat', 'Dumbbell Goblet Squat', 3, '12 reps', 60,
        ['Hold one dumbbell at your chest.', 'Sit back and down, chest up.', 'Push through your whole foot to stand.'],
        'Squat to a chair.',
        'Bodyweight Squat', '4/2/1', DEREK_CLIP, 'bodyweight-squat'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 3, '12 reps', 60,
        ['Lie on a bench, dumbbells over your chest.', 'Lower slowly to chest level.', 'Press up until your arms are straight.'],
        'Floor press instead.',
        'Push-up on a wall', '4/2/1', undefined, 'dumbbell-floor-press'),
      e('seated-cable-row', 'Seated Cable Row', 2, '12 reps', 60,
        ['Sit tall and hold the handle with both hands.', 'Pull to your belly button.', 'Lower slowly.'],
        'Use a lighter weight or a band.',
        'Single-Arm Dumbbell Row', '4/2/1', DEREK_CLIP, 'single-arm-dumbbell-row'),
      e('glute-bridge', 'Glute Bridge', 2, '12 reps', 30,
        ['Lie on your back, knees bent.', 'Push through your heels and lift your hips.', 'Lower slowly.'],
        'Shorten the lift.',
        'Hip thrust with a dumbbell', '4/2/1'),
      e('overhead-press', 'Dumbbell Overhead Press', 2, '12 reps', 60,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a wall', '4/2/1', undefined, 'seated-dumbbell-overhead-press'),
    ],
  },
  {
    id: 'track-block-2',
    title: 'Short Track: Block 2',
    phase: 1,
    day: 'Short track',
    minutes: 15,
    note: 'The short track for busy days. Shorter workouts need more days a week to hit the same weekly total. Do one block, or stack blocks when you have more time.',
    exercises: [
      e('split-squat', 'Split Squat', 2, '12 reps each leg', 60,
        ['Take a long step forward.', 'Lower straight down.', 'Push through your front foot to stand.'],
        'Hold a chair for balance.',
        'Glute Bridge', '4/2/1', undefined, 'glute-bridge'),
      e('single-leg-rdl', 'Single-Leg Romanian Deadlift', 2, '12 reps each leg', 60,
        ['Stand on one leg, soft knee.', 'Hinge and reach toward the floor.', 'Stand tall.'],
        'Touch a wall for balance.',
        'Romanian deadlift with two legs', '4/2/1', "Derek's video", 'romanian-deadlift'),
      e('overhead-press', 'Dumbbell Overhead Press', 3, '12 reps', 60,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a wall', '4/2/1', undefined, 'seated-dumbbell-overhead-press'),
      e('lat-pulldown', 'Lat Pulldown', 2, '12 reps', 60,
        ['Sit at the machine, knees under the pad.', 'Pull the bar down to your upper chest.', 'Let it rise slowly.'],
        'Use a lighter weight or a band.',
        'Seated Cable Row', '4/2/1', DEREK_CLIP, 'seated-cable-row'),
      e('push-up', 'Push-Up', 2, '12 reps', 60,
        ['Hands under shoulders, body in one straight line.', 'Lower with control.', 'Push up strong.'],
        'Push-up on a bench.',
        'Dumbbell Bench Press', '4/2/1', undefined, 'dumbbell-floor-press'),
    ],
  },
  // Short blocks scale with the phase: Phase 2 and 3 blocks use
  // that phase's rep range, set counts, tempo, and rest, so a client
  // past Phase 1 never trains on Phase 1 loads. Phase 4 and 5 have
  // no short blocks: the 3 to 5 minute rests on main lifts turn a
  // short block into a full session, so the short split falls back
  // to Push / Pull / Legs there (see splitForDays).
  {
    id: 'track-block-1-p2',
    title: 'Short Track: Block 1',
    phase: 2,
    day: 'short track',
    minutes: 20,
    note: 'The short track for busy days. About 20 minutes, start to finish. Shorter workouts need more days a week to hit the same weekly total. Do one block, or stack blocks when you have more time.',
    exercises: [
      e('goblet-squat', 'Dumbbell Goblet Squat', 4, '10 reps', 45,
        ['Hold one dumbbell at your chest.', 'Sit back and down, chest up.', 'Push through your whole foot to stand.'],
        'Squat to a chair.',
        'Bodyweight Squat', '3/2/1', DEREK_CLIP, 'bodyweight-squat'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 2, '10 reps', 45,
        ['Lie on a bench, dumbbells over your chest.', 'Lower slowly to chest level.', 'Press up until your arms are straight.'],
        'Floor press instead.',
        'Push-up on a bench', '3/2/1', undefined, 'dumbbell-floor-press'),
      e('seated-cable-row', 'Seated Cable Row', 2, '10 reps', 45,
        ['Sit tall and hold the handle with both hands.', 'Pull to your belly button.', 'Lower slowly.'],
        'Use a lighter weight or a band.',
        'Single-Arm Dumbbell Row', '3/2/1', DEREK_CLIP, 'single-arm-dumbbell-row'),
      e('glute-bridge', 'Glute Bridge', 3, '12 reps', 30,
        ['Lie on your back, knees bent.', 'Push through your heels and lift your hips.', 'Lower slowly.'],
        'Shorten the lift.',
        'Hip thrust with a dumbbell', '3/2/1'),
      e('overhead-press', 'Dumbbell Overhead Press', 2, '10 reps', 45,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/2/1', undefined, 'seated-dumbbell-overhead-press'),
    ],
  },
  {
    id: 'track-block-2-p2',
    title: 'Short Track: Block 2',
    phase: 2,
    day: 'short track',
    minutes: 20,
    note: 'The short track for busy days. About 20 minutes, start to finish. Shorter workouts need more days a week to hit the same weekly total. Do one block, or stack blocks when you have more time.',
    exercises: [
      e('split-squat', 'Split Squat', 2, '10 reps each leg', 45,
        ['Take a long step forward.', 'Lower straight down.', 'Push through your front foot to stand.'],
        'Hold a chair for balance.',
        'Glute Bridge', '3/2/1', undefined, 'glute-bridge'),
      e('single-leg-rdl', 'Single-Leg Romanian Deadlift', 2, '10 reps each leg', 45,
        ['Stand on one leg, soft knee.', 'Hinge and reach toward the floor.', 'Stand tall.'],
        'Touch a wall for balance.',
        'Romanian deadlift with two legs', '3/2/1', "Derek's video", 'romanian-deadlift'),
      e('overhead-press', 'Dumbbell Overhead Press', 2, '10 reps', 45,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/2/1', undefined, 'seated-dumbbell-overhead-press'),
      e('lat-pulldown', 'Lat Pulldown', 2, '10 reps', 45,
        ['Sit at the machine, knees under the pad.', 'Pull the bar down to your upper chest.', 'Let it rise slowly.'],
        'Use a lighter weight or a band.',
        'Seated Cable Row', '3/2/1', DEREK_CLIP, 'seated-cable-row'),
      e('push-up', 'Push-Up', 2, '10 reps', 45,
        ['Hands under shoulders, body in one straight line.', 'Lower with control.', 'Push up strong.'],
        'Push-up on a bench.',
        'Dumbbell Bench Press', '3/2/1', undefined, 'dumbbell-floor-press'),
    ],
  },
  {
    id: 'track-block-1-p3',
    title: 'Short Track: Block 1',
    phase: 3,
    day: 'short track',
    minutes: 25,
    note: 'The short track for busy days. About 25 minutes, start to finish. Shorter workouts need more days a week to hit the same weekly total. Do one block, or stack blocks when you have more time.',
    exercises: [
      e('goblet-squat', 'Dumbbell Goblet Squat', 5, '8 reps', 120,
        ['Hold one dumbbell at your chest.', 'Sit back and down, chest up.', 'Push through your whole foot to stand.'],
        'Squat to a chair.',
        'Bodyweight Squat', '3/1/1', DEREK_CLIP, 'bodyweight-squat'),
      e('dumbbell-bench-press', 'Dumbbell Bench Press', 3, '8 reps', 90,
        ['Lie on a bench, dumbbells over your chest.', 'Lower slowly to chest level.', 'Press up until your arms are straight.'],
        'Floor press instead.',
        'Push-Up', '3/1/1', undefined, 'dumbbell-floor-press'),
      e('seated-cable-row', 'Seated Cable Row', 3, '10 reps', 90,
        ['Sit tall and hold the handle with both hands.', 'Pull to your belly button.', 'Lower slowly.'],
        'Use a lighter weight or a band.',
        'Single-Arm Dumbbell Row', '3/1/1', DEREK_CLIP, 'single-arm-dumbbell-row'),
      e('glute-bridge', 'Glute Bridge', 4, '12 reps', 45,
        ['Lie on your back, knees bent.', 'Push through your heels and lift your hips.', 'Lower slowly.'],
        'Shorten the lift.',
        'Hip thrust with a dumbbell', '3/1/1'),
      e('overhead-press', 'Dumbbell Overhead Press', 3, '8 reps', 90,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/1/1', undefined, 'seated-dumbbell-overhead-press'),
    ],
  },
  {
    id: 'track-block-2-p3',
    title: 'Short Track: Block 2',
    phase: 3,
    day: 'short track',
    minutes: 20,
    note: 'The short track for busy days. About 20 minutes, start to finish. Shorter workouts need more days a week to hit the same weekly total. Do one block, or stack blocks when you have more time.',
    exercises: [
      e('split-squat', 'Split Squat', 3, '10 reps each leg', 45,
        ['Take a long step forward.', 'Lower straight down.', 'Push through your front foot to stand.'],
        'Hold a chair for balance.',
        'Glute Bridge', '3/1/1', undefined, 'glute-bridge'),
      e('single-leg-rdl', 'Single-Leg Romanian Deadlift', 3, '8 reps each leg', 45,
        ['Stand on one leg, soft knee.', 'Hinge and reach toward the floor.', 'Stand tall.'],
        'Touch a wall for balance.',
        'Romanian deadlift with two legs', '3/1/1', "Derek's video", 'romanian-deadlift'),
      e('overhead-press', 'Dumbbell Overhead Press', 3, '8 reps', 90,
        ['Hold dumbbells at shoulder height.', 'Press up until your arms are straight.', 'Lower slowly.'],
        'Press one arm at a time while seated.',
        'Push-up on a bench', '3/1/1', undefined, 'seated-dumbbell-overhead-press'),
      e('lat-pulldown', 'Lat Pulldown', 3, '8 reps', 90,
        ['Sit at the machine, knees under the pad.', 'Pull the bar down to your upper chest.', 'Let it rise slowly.'],
        'Use a lighter weight or a band.',
        'Seated Cable Row', '3/1/1', DEREK_CLIP, 'seated-cable-row'),
      e('push-up', 'Push-Up', 3, '8 reps', 90,
        ['Hands under shoulders, body in one straight line.', 'Lower with control.', 'Push up strong.'],
        'Push-up on a bench.',
        'Dumbbell Bench Press', '3/1/1', undefined, 'dumbbell-floor-press'),
      e('side-plank', 'Side Plank', 2, '30 seconds each side', 30,
        ['Lie on your side, elbow under your shoulder.', 'Lift your hips into a straight line.', 'Hold and breathe.'],
        'Side plank on knees.',
        'Dead Bug', '3/1/1', undefined, 'dead-bug'),
    ],
  },
];


// ------------------------------------------- CORE / BALANCE / MOBILITY DAY
// The 5th training day in a 5-day week. Uses moves already in the app.

export const CORE_BALANCE_WORKOUT: Workout = {
  id: 'core-balance-mobility',
  title: 'Core, Balance, and Mobility Day',
  phase: 1,
  day: 'Core day',
  minutes: 15,
  note: 'No heavy lifting today. Core, balance, and mobility only. A good 5th day in the week.',
  exercises: [
        e('russian-twist', 'Russian Twist', 2, '10 reps each side', 30,
      ['Sit on the floor, knees bent, feet on the floor.', 'Lean back a little and twist to one side.', 'Twist to the other side. Keep your chest up.'],
      'Lean back less and twist only a little.', 'Standing Trunk Rotation', '4/2/1', undefined, 'standing-trunk-rotation'), e('pallof-press', 'Pallof Press', 2, '12 reps each side', 30,
      ['Stand sideways to a cable or band at chest height.', 'Press the handle straight out and hold.', 'Resist the pull. Return slowly.'],
      'Use a lighter band or shorten the hold.', 'Dead Bug', '4/2/1', undefined, 'dead-bug'),
    e('bird-dog', 'Bird Dog', 2, '12 reps each side', 30,
      ['Start on hands and knees, back flat.', 'Reach one arm forward and the opposite leg back.', 'Hold for 2 seconds, then switch sides without rocking your hips.'],
      'Lift only the arm, or only the leg.', 'Dead Bug', '4/2/1', undefined, 'dead-bug'),
    e('glute-bridge', 'Glute Bridge', 2, '12 reps', 30,
      ['Lie on your back, knees bent, feet flat.', 'Push through your heels and lift your hips.', 'Lower slowly for 3 to 4 seconds.'],
      'Shorten the lift. Raise your hips only halfway.', 'Hip thrust with a dumbbell', '4/2/1'),
    e('side-plank', 'Side Plank', 2, '15 seconds each side', 30,
      ['Lie on your side, elbow under your shoulder.', 'Lift your hips into a straight line.', 'Hold and breathe. Switch sides.'],
      'Side plank on knees instead of feet.', 'Dead Bug', '4/2/1', undefined, 'dead-bug'),
  ],
};

// Light Core, Balance and Mobility day: the extra day in a 5-day
// Full-body or Upper / Lower week, and the 6th day in a 6-day Short
// week. The full Core, Balance and Mobility day adds 8 core sets,
// which pushes a 5-day week over the phase range when the 4-day
// split is already at the top of it, so this day is one set each
// on two balance and core moves only, no hinge work.
export const CORE_BALANCE_LIGHT_WORKOUT: Workout = {
  id: 'core-balance-mobility-light',
  title: 'Balance and Mobility Day',
  phase: 1,
  day: 'Light core day',
  minutes: 10,
  note: 'A light extra day. Balance and core only, one set each. A good 5th or 6th day in the week.',
  exercises: [
    e('bird-dog', 'Bird Dog', 1, '12 reps each side', 30,
      ['Start on hands and knees, back flat.', 'Reach one arm forward and the opposite leg back.', 'Hold for 2 seconds, then switch sides without rocking your hips.'],
      'Lift only the arm, or only the leg.',
      'Dead Bug', '4/2/1', undefined, 'dead-bug'),
    e('side-plank', 'Side Plank', 1, '15 seconds each side', 30,
      ['Lie on your side, elbow under your shoulder.', 'Lift your hips into a straight line.', 'Hold and breathe. Switch sides.'],
      'Side plank on knees instead of feet.',
      'Dead Bug', '4/2/1', undefined, 'dead-bug'),
  ],
};

// Planes across the week (Derek, Dec 19, 2026): full-body A carries
// frontal lower-body work, full-body B carries rotational core work,
// and the core day carries both. Sets and rest stay with the slot, so
// weekly volume per muscle is unchanged.
function replacePlannedExercise(workout: Workout, fromName: string, toName: string, reps?: string): void {
  const i = workout.exercises.findIndex((ex) => ex.name === fromName);
  if (i < 0) return;
  const slot = workout.exercises[i];
  const found = findExerciseByName(toName);
  if (!found) return;
  workout.exercises[i] = { ...found, sets: slot.sets, reps: reps ?? slot.reps, restSec: slot.restSec, tempo: slot.tempo ?? found.tempo };
}
for (const id of ['p1a', 'p2a', 'p3a', 'p4a', 'p5a']) {
  const w = WORKOUTS.find((x) => x.id === id);
  if (w) replacePlannedExercise(w, 'Step-Up', 'Lateral Lunge');
}
for (const [id, from] of [['p1b', 'Side Plank'], ['p2b', 'Bird Dog'], ['p3b', 'Side Plank'], ['p4b', 'Pallof Press'], ['p5b', 'Pallof Press']] as const) {
  const w = WORKOUTS.find((x) => x.id === id);
  if (w) {
    const phase = w.phase;
    replacePlannedExercise(w, from, 'Russian Twist', phase === 1 ? '12 reps each side' : phase === 2 || phase === 3 ? '10 reps each side' : '8 reps each side');
  }
}
{
  const p1b = WORKOUTS.find((x) => x.id === 'p1b');
  if (p1b) replacePlannedExercise(p1b, 'Glute Bridge', 'Lateral Lunge', '12 reps each leg');
  replacePlannedExercise(CORE_BALANCE_WORKOUT, 'Glute Bridge', 'Lateral Lunge', '10 reps each leg');
  replacePlannedExercise(CORE_BALANCE_WORKOUT, 'Bird Dog', 'Dead Bug', '12 reps');
}

// ------------------------------------------------------- FOCUS AREAS
// 8 sliders in the assessment: what the client wants to focus on.
// 1 means not a focus, 5 means a big focus. They shape the plan's
// emphasis only. They never lock a goal or a workout.

export const FOCUS_AREAS: { id: string; label: string }[] = [
  { id: 'strength', label: 'Getting stronger' },
  { id: 'balance', label: 'Balance' },
  { id: 'mobility', label: 'Moving freely' },
  { id: 'cardio', label: 'Cardio and endurance' },
  { id: 'weight-loss', label: 'Losing weight' },
  { id: 'sleep', label: 'Sleep and recovery' },
  { id: 'consistency', label: 'Showing up regularly' },
  { id: 'pain-free', label: 'Moving with less discomfort' },
];

// ------------------------------------------------- WEEKLY SPLITS
// Training days per week, 2 to 6, with real splits. The split only
// names the day. The workouts themselves are the phase workouts, the
// Push / Pull / Legs and Upper / Lower workouts, the 15-minute track,
// and the Core, Balance and Mobility day. The workout ids follow the
// client's phase.

// How a client trains. The session pick comes first (Derek, Dec 19,
// 2026): minutes never get pushed past the pick, so days and style
// redistribute instead. Full-body fits 45 minutes at 3 days in
// Phases 1-2 and 60 minutes at 2 days in Phases 1-2 or 3 days in
// Phases 3-5. Upper / Lower fits 4 days at 45 minutes, or 60 in
// Phase 4. Push / Pull / Legs sessions fit 30 minutes and run
// 6 days, A and B variants alternating. Short daily sessions fit
// 30 minutes, run 6 days, and cover Phases 1-2. A pick that cannot
// hit the weekly sets is not offered as-is: planForPick says why,
// and splitForDays falls back to the nearest plan that fits the
// minutes and hits the volume, with the label saying so.
export type TrainingStyle = 'full-body' | 'ppl' | 'short' | 'upper-lower';

export const TRAINING_STYLES: { id: TrainingStyle; name: string; blurb: string }[] = [
  { id: 'upper-lower', name: 'Upper / Lower', blurb: 'Upper days work chest, back, shoulders, arms, and core. Lower days work legs, glutes, and core. Four days a week, each muscle rests 2 to 3 days before its next session.' },
  { id: 'ppl', name: 'Push / Pull / Legs', blurb: 'Push, Pull, and Legs days, A and B variants, six days a week. Sessions fit 30 minutes, so shorter picks still hit the same weekly total. Each muscle rests 2 to 3 days before its next session. Day 7 is a full rest day.' },
  { id: 'short', name: 'Short daily sessions', blurb: 'Short sessions that fit 30 minutes, six days a week in Phases 1 and 2. Shorter workouts mean more days a week, so you still hit the same weekly total. Day 7 is a full rest day. If you are sore or tired, take the day off instead.' },
  { id: 'full-body', name: 'Full-body A/B', blurb: 'The same muscles every strength day, A and B alternating, so take 1 to 2 rest days between strength days. Longer sessions, fewer days a week.' },
];

export interface SplitDay { name: string; workoutId: string; group?: 'push' | 'pull' | 'legs' | 'short' | 'full' | 'upper' | 'lower'; }
// Phase 4 and 5 Longer sessions are real 45-minute sessions now
// (Dec 19, 2026 time fit), so the old p4-45 and p5-45 aliases to
// the 60-minute session are gone. A saved log under those ids now
// reads as the Longer session it names.
export const WORKOUT_ID_ALIASES: Record<string, string> = {};
export function resolveWorkoutId(id: string): string {
  return WORKOUT_ID_ALIASES[id] || id;
}

export interface PlanPick {
  feasible: boolean;
  days: number;
  style: TrainingStyle;
  minutes: 30 | 45 | 60;
  line: string;
  split: { label: string; days: SplitDay[] };
}

function feasiblePlans(phase: number, minutes: 30 | 45 | 60): { days: number; style: TrainingStyle }[] {
  const out: { days: number; style: TrainingStyle }[] = [];
  if (minutes === 45 && phase <= 2) out.push({ days: 3, style: 'full-body' });
  if (minutes === 60) out.push({ days: phase <= 2 ? 2 : 3, style: 'full-body' });
  if (minutes >= 45 && !(phase === 4 && minutes < 60)) out.push({ days: 4, style: 'upper-lower' });
  out.push({ days: 6, style: 'ppl' });
  if (phase <= 2) out.push({ days: 6, style: 'short' });
  return out;
}

function splitDaysFor(phase: number, days: number, style: TrainingStyle, minutes: 30 | 45 | 60): SplitDay[] {
  const p = phase;
  if (style === 'full-body') {
    const w = minutes === 60 ? `p${p}-60` : `p${p}-45`;
    const tier = minutes === 60 ? 'Longest' : 'Longer';
    const list: SplitDay[] = [
      { name: `Day 1: Full-body ${tier} A`, workoutId: w, group: 'full' },
      { name: `Day 2: Full-body ${tier} B`, workoutId: `${w}-b`, group: 'full' },
    ];
    if (days >= 3) list.push({ name: `Day 3: Full-body ${tier} A`, workoutId: w, group: 'full' });
    return list;
  }
  if (style === 'upper-lower') {
    return [
      { name: 'Day 1: Upper A', workoutId: `p${p}upper-a`, group: 'upper' },
      { name: 'Day 2: Lower A', workoutId: `p${p}lower-a`, group: 'lower' },
      { name: 'Day 3: Upper B', workoutId: `p${p}upper-b`, group: 'upper' },
      { name: 'Day 4: Lower B', workoutId: `p${p}lower-b`, group: 'lower' },
    ];
  }
  if (style === 'short') {
    const b1 = p === 1 ? 'track-block-1' : `track-block-1-p${p}`;
    const b2 = p === 1 ? 'track-block-2' : `track-block-2-p${p}`;
    return [
      { name: 'Day 1: Short session 1', workoutId: b1, group: 'short' },
      { name: 'Day 2: Short session 2', workoutId: b2, group: 'short' },
      { name: 'Day 3: Core, Balance, and Mobility', workoutId: 'core-balance-mobility', group: 'short' },
      { name: 'Day 4: Short session 1', workoutId: b1, group: 'short' },
      { name: 'Day 5: Short session 2', workoutId: b2, group: 'short' },
      { name: 'Day 6: Balance and Mobility', workoutId: 'core-balance-mobility-light', group: 'short' },
    ];
  }
  return [
    { name: 'Day 1: Push A', workoutId: `p${p}push`, group: 'push' },
    { name: 'Day 2: Pull A', workoutId: `p${p}pull`, group: 'pull' },
    { name: 'Day 3: Legs A', workoutId: `p${p}legs`, group: 'legs' },
    { name: 'Day 4: Push B', workoutId: `p${p}push-b`, group: 'push' },
    { name: 'Day 5: Pull B', workoutId: `p${p}pull-b`, group: 'pull' },
    { name: 'Day 6: Legs B', workoutId: `p${p}legs-light`, group: 'legs' },
  ];
}

const STYLE_NAMES: Record<TrainingStyle, string> = {
  'full-body': 'Full-body A/B',
  'upper-lower': 'Upper / Lower',
  ppl: 'Push / Pull / Legs',
  short: 'Short daily sessions',
};

/** The plan for a days, style, and minutes pick. When the pick
 * cannot fit the minutes and hit the weekly sets, feasible is
 * false, the line says what the pick needs, and the split is the
 * nearest plan that does fit, at the same minutes. Minutes are
 * never pushed past the pick. */
export function planForPick(
  days: number,
  phase = 1,
  style: TrainingStyle = 'full-body',
  sessionMinutes: 30 | 45 | 60 = 30,
): PlanPick {
  const p = Math.min(Math.max(phase, 1), 5);
  const candidates = feasiblePlans(p, sessionMinutes);
  const exact = candidates.find((c) => c.days === days && c.style === style);
  const chosen = exact || [...candidates].sort((a, b) => {
    const styleScore = (c: { style: TrainingStyle }) => (c.style === style ? 0 : 1);
    return styleScore(a) - styleScore(b) || Math.abs(a.days - days) - Math.abs(b.days - days);
  })[0];
  const split = {
    label: `${STYLE_NAMES[chosen.style]}, ${chosen.days} days a week, sessions fit ${sessionMinutes} minutes`,
    days: splitDaysFor(p, chosen.days, chosen.style, sessionMinutes),
  };
  if (exact) {
    return {
      feasible: true,
      days: chosen.days,
      style: chosen.style,
      minutes: sessionMinutes,
      line: `${sessionMinutes}-minute sessions, ${chosen.days} days a week. Each session fits your pick, warm-up, corrective work, and cool-down counted, and the week hits your Phase ${p} sets per muscle.`,
      split,
    };
  }
  const needs = candidates
    .map((c) => `${STYLE_NAMES[c.style]} at ${c.days} days`)
    .join(', or ');
  return {
    feasible: false,
    days: chosen.days,
    style: chosen.style,
    minutes: sessionMinutes,
    line: `${sessionMinutes}-minute sessions in Phase ${p} cannot hit your weekly sets at ${days} days a week as ${STYLE_NAMES[style]}. The sessions still fit ${sessionMinutes} minutes. To hit the weekly sets at this length, train ${needs}. This plan shows ${STYLE_NAMES[chosen.style]} at ${chosen.days} days. Pick a longer session if you want fewer days.`,
    split,
  };
}

export function splitForDays(days: number, phase = 1, style: TrainingStyle = 'full-body', sessionMinutes: 30 | 45 | 60 = 30): { label: string; days: SplitDay[] } {
  return planForPick(days, phase, style, sessionMinutes).split;
}

// ------------------------------------------------- PUSH / PULL / LEGS
// One muscle group a day, for 5 to 6 training days a week. Built ONLY
// from moves already in the app (cloned by name, so how-to, regression,
// swap, and video all come along). No new moves, nothing new to film.
// Distinct patterns in one session (Derek, Dec 19, 2026): Push is
// horizontal press, vertical press, chest fly, lateral raise (frontal
// plane), and side plank, not two overhead presses and two horizontal
// presses. Legs is squat, leg curl (knee flexion), single-leg, single-
// leg hinge, and glute bridge, not squat then leg press. Accessory
// slots keep their sets but use accessory reps and rest, so a Phase 4
// fly or leg curl is never a heavy 3 to 5 rep lift.
// NASM check, Nov 22: same loads as the phase full-body workouts, so a
// Phase 1 client never gets Phase 4/5 loads or power moves on a PPL day;
// compound lifts first; tempo is slow on the lowering (P1 4/2/1, P2
// 3/2/1, P3-5 3/1/1); rest follows the phase (P3 main lifts 90s-2min,
// accessories 0-60s; P4 main lifts 3-5min); each muscle is hit twice a
// week at 6 days, so weekly sets per muscle = 2 x per-session sets,
// inside PHASE_WEEKLY_SETS (P1 6-10, P2 8-12, P3 10-15, P4 12-18,
// P5 10-15); each muscle rests 2 to 3 days between its sessions; start
// with your movement warm-up (corrective work first, as the assessment
// flagged it). Phase gating is the same as the full-body workouts:
// the Workout.phase field drives the existing unlock checks, so Phase 4
// stays locked behind the Week 12 retest and Phase 5 behind a clean
// retest plus Coach approval. No brand names anywhere client-visible.

function pplEx(name: string, sets: number, reps: string, restSec: number, tempo: string): Exercise {
  const found = findExerciseByName(name);
  if (!found) throw new Error(`PPL exercise not found: ${name}`);
  return { ...found, sets, reps, restSec, tempo };
}

type PplRow = [string, number, string, number, string?];
function pplWorkout(id: string, title: string, phase: number, minutes: number, note: string, tempo: string, rows: PplRow[]): Workout {
  return { id, title, phase, day: title.replace(`Phase ${phase} `, ''), minutes, note, exercises: rows.map(([name, sets, reps, restSec, rowTempo]) => pplEx(name, sets, reps, restSec, rowTempo ?? tempo)) };
}

export const PPL_WORKOUTS: Workout[] = [
  pplWorkout('p1push', 'Phase 1 Push', 1, 35, 'Push day: chest, shoulders, and triceps. Compound lifts first. Lower for 3 to 4 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Push day.', '4/2/1', [
    ['Dumbbell Bench Press', 2, '12 reps', 60], ['Dumbbell Overhead Press', 2, '12 reps', 60], ['Dumbbell Chest Fly', 2, '12 reps', 60], ['Dumbbell Lateral Raise', 2, '12 reps', 60], ['Side Plank', 2, '15 seconds each side', 30],
  ]),
  pplWorkout('p1pull', 'Phase 1 Pull', 1, 30, 'Pull day: back and the hinge. Compound lifts first. Lower for 3 to 4 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Pull day.', '4/2/1', [
    ['Lat Pulldown', 2, '12 reps', 60], ['Seated Cable Row', 2, '12 reps', 60], ['Romanian Deadlift', 2, '12 reps', 60], ['Pallof Press', 2, '12 reps each side', 30],
  ]),
  pplWorkout('p1legs', 'Phase 1 Legs', 1, 40, 'Legs day: squat, single-leg, and hinge. Compound lifts first. Lower for 3 to 4 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Legs day.', '4/2/1', [
    ['Dumbbell Goblet Squat', 3, '12 reps', 60], ['Leg Curl', 3, '12 reps', 60], ['Split Squat', 3, '12 reps each leg', 60], ['Single-Leg Romanian Deadlift', 3, '12 reps each leg', 60], ['Lateral Lunge', 2, '12 reps each leg', 60],
  ]),
  pplWorkout('p2push', 'Phase 2 Push', 2, 40, 'Push day: chest, shoulders, and triceps. Compound lifts first. Lower for 3 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Push day.', '3/2/1', [
    ['Dumbbell Bench Press', 3, '10 reps', 45], ['Dumbbell Overhead Press', 3, '10 reps', 45], ['Dumbbell Chest Fly', 3, '10 reps', 45], ['Dumbbell Lateral Raise', 3, '10 reps', 45], ['Side Plank', 3, '30 seconds each side', 30],
  ]),
  pplWorkout('p2pull', 'Phase 2 Pull', 2, 35, 'Pull day: back and the hinge. Compound lifts first. Lower for 3 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Pull day.', '3/2/1', [
    ['Lat Pulldown', 3, '10 reps', 45], ['Seated Cable Row', 3, '10 reps', 45], ['Romanian Deadlift', 3, '10 reps', 45], ['Pallof Press', 3, '10 reps each side', 30],
  ]),
  pplWorkout('p2legs', 'Phase 2 Legs', 2, 50, 'Legs day: squat, single-leg, and hinge. Compound lifts first. Lower for 3 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Legs day.', '3/2/1', [
    ['Barbell Back Squat', 4, '8 reps', 60], ['Leg Curl', 4, '10 reps', 60], ['Split Squat', 4, '10 reps each leg', 45], ['Single-Leg Romanian Deadlift', 4, '8 reps each leg', 45], ['Lateral Lunge', 3, '10 reps each leg', 60],
  ]),
  pplWorkout('p3push', 'Phase 3 Push', 3, 45, 'Push day: chest, shoulders, and triceps. Main lifts get 90 seconds to 2 minutes of rest. Accessories get 0 to 60 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Push day.', '3/1/1', [
    ['Dumbbell Bench Press', 3, '8 reps', 90], ['Dumbbell Overhead Press', 3, '8 reps', 90], ['Dumbbell Chest Fly', 3, '10 reps', 60], ['Dumbbell Lateral Raise', 3, '10 reps', 60], ['Side Plank', 3, '30 seconds each side', 30],
  ]),
  pplWorkout('p3pull', 'Phase 3 Pull', 3, 40, 'Pull day: back and the hinge. Main lifts get 90 seconds to 2 minutes of rest. Accessories get 0 to 60 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Pull day.', '3/1/1', [
    ['Lat Pulldown', 3, '8 reps', 90], ['Seated Cable Row', 3, '10 reps', 90], ['Romanian Deadlift', 4, '8 reps', 90], ['Pallof Press', 3, '10 reps each side', 30],
  ]),
  pplWorkout('p3legs', 'Phase 3 Legs', 3, 55, 'Legs day: squat, single-leg, and hinge. Main lifts get 90 seconds to 2 minutes of rest. Accessories get 0 to 60 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Legs day.', '3/1/1', [
    ['Barbell Back Squat', 5, '6 reps', 120], ['Leg Curl', 5, '10 reps', 60], ['Split Squat', 5, '10 reps each leg', 45], ['Single-Leg Romanian Deadlift', 5, '8 reps each leg', 45], ['Lateral Lunge', 3, '10 reps each leg', 60],
  ]),
  pplWorkout('p4push', 'Phase 4 Push', 4, 50, 'Push day: maximal strength. Rest 3 to 5 minutes between sets on main lifts. Only after Phase 3 and a clean Week 12 retest. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Push day.', '3/1/1', [
    ['Dumbbell Bench Press', 4, '5 reps', 180], ['Dumbbell Overhead Press', 4, '5 reps', 180], ['Dumbbell Chest Fly', 4, '8 reps', 60], ['Dumbbell Lateral Raise', 4, '8 reps', 60], ['Side Plank', 3, '45 seconds each side', 60],
  ]),
  pplWorkout('p4pull', 'Phase 4 Pull', 4, 45, 'Pull day: maximal strength. Rest 3 to 5 minutes between sets on main lifts. Only after Phase 3 and a clean Week 12 retest. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Pull day.', '3/1/1', [
    ['Lat Pulldown', 4, '5 reps', 180], ['Seated Cable Row', 4, '5 reps', 180], ['Barbell Deadlift', 5, '3 reps', 240], ['Russian Twist', 3, '8 reps each side', 60],
  ]),
  pplWorkout('p4legs', 'Phase 4 Legs', 4, 65, 'Legs day: maximal strength. Rest 3 to 5 minutes between sets on main lifts. Only after Phase 3 and a clean Week 12 retest. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Legs day.', '3/1/1', [
    ['Barbell Back Squat', 6, '3 reps', 240], ['Leg Curl', 6, '8 reps', 60], ['Split Squat', 6, '5 reps each leg', 120], ['Single-Leg Romanian Deadlift', 6, '5 reps each leg', 120], ['Lateral Lunge', 3, '8 reps each leg', 60],
  ]),
  pplWorkout('p5push', 'Phase 5 Push', 5, 50, 'Push day: power. Fast, controlled reps. Locked until a clean form retest AND Derek approves it in Coach. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Push day.', '3/1/1', [
    ['Dumbbell Bench Press', 3, '5 reps', 180], ['Dumbbell Overhead Press', 4, '5 reps', 180], ['Dumbbell Chest Fly', 4, '8 reps', 60], ['Dumbbell Lateral Raise', 3, '8 reps', 60], ['Side Plank', 3, '30 seconds each side', 60],
  ]),
  pplWorkout('p5pull', 'Phase 5 Pull', 5, 45, 'Pull day: power. Fast, controlled reps. Locked until a clean form retest AND Derek approves it in Coach. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Pull day.', '3/1/1', [
    ['Lat Pulldown', 4, '5 reps', 180], ['Barbell Deadlift', 4, '3 reps', 240], ['Seated Cable Row', 3, '5 reps', 180], ['Russian Twist', 3, '8 reps each side', 60],
  ]),
  pplWorkout('p5legs', 'Phase 5 Legs', 5, 60, 'Legs day: power. Fast, controlled, explosive reps. Locked until a clean form retest AND Derek approves it in Coach. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Legs day.', '3/1/1', [
    ['Barbell Back Squat', 5, '3 reps', 240], ['Lateral Lunge', 5, '8 reps each leg', 60], ['Step-Up', 5, '5 reps each leg', 180], ['Single-Leg Romanian Deadlift', 5, '5 reps each leg', 120], ['Kettlebell Swing', 3, '5 reps', 120, '1/0/1'],
  ]),
  // Light Legs day: the second Legs day in a 6-day week. Same moves
  // and same loads as the first Legs day, fewer sets, so the second
  // Legs day does not double the weekly squat and single-leg sets
  // past the phase range. Used only as Day 6 (see splitForDays).
  pplWorkout('p1legs-light', 'Phase 1 Legs (Light)', 1, 30, 'Second Legs day of the week. Lighter than the first Legs day, same moves and same loads, fewer sets. Each muscle rests 2 to 3 days before its next Legs day.', '4/2/1', [
    ['Dumbbell Goblet Squat', 2, '12 reps', 60], ['Leg Curl', 2, '12 reps', 60], ['Split Squat', 2, '12 reps each leg', 60], ['Single-Leg Romanian Deadlift', 2, '12 reps each leg', 60], ['Lateral Lunge', 2, '12 reps each leg', 60],
  ]),
  pplWorkout('p2legs-light', 'Phase 2 Legs (Light)', 2, 30, 'Second Legs day of the week. Lighter than the first Legs day, same moves and same loads, fewer sets. Each muscle rests 2 to 3 days before its next Legs day.', '3/2/1', [
    ['Barbell Back Squat', 2, '8 reps', 60], ['Leg Curl', 2, '10 reps', 60], ['Split Squat', 2, '10 reps each leg', 45], ['Single-Leg Romanian Deadlift', 2, '8 reps each leg', 45], ['Lateral Lunge', 2, '10 reps each leg', 60],
  ]),
  pplWorkout('p3legs-light', 'Phase 3 Legs (Light)', 3, 35, 'Second Legs day of the week. Lighter than the first Legs day, same moves and same loads, fewer sets. Each muscle rests 2 to 3 days before its next Legs day.', '3/1/1', [
    ['Barbell Back Squat', 3, '6 reps', 120], ['Leg Curl', 2, '10 reps', 60], ['Split Squat', 2, '10 reps each leg', 45], ['Single-Leg Romanian Deadlift', 3, '8 reps each leg', 45], ['Lateral Lunge', 2, '10 reps each leg', 60],
  ]),
  pplWorkout('p4legs-light', 'Phase 4 Legs (Light)', 4, 40, 'Second Legs day of the week. Lighter than the first Legs day, same moves and same loads, fewer sets. Maximal strength. Only after Phase 3 and a clean Week 12 retest. Each muscle rests 2 to 3 days before its next Legs day.', '3/1/1', [
    ['Barbell Back Squat', 3, '3 reps', 240], ['Leg Curl', 3, '8 reps', 60], ['Split Squat', 3, '5 reps each leg', 120], ['Single-Leg Romanian Deadlift', 3, '5 reps each leg', 120], ['Lateral Lunge', 2, '8 reps each leg', 60],
  ]),
  pplWorkout('p5legs-light', 'Phase 5 Legs (Light)', 5, 35, 'Second Legs day of the week. Lighter than the first Legs day, same moves and same loads, fewer sets. Locked until a clean form retest AND Derek approves it in Coach. Each muscle rests 2 to 3 days before its next Legs day.', '3/1/1', [
    ['Barbell Back Squat', 3, '3 reps', 240], ['Lateral Lunge', 2, '8 reps each leg', 60], ['Step-Up', 2, '5 reps each leg', 180], ['Single-Leg Romanian Deadlift', 3, '5 reps each leg', 120], ['Kettlebell Swing', 2, '5 reps', 120, '1/0/1'],
  ]),
];

// PPL workouts live in the main WORKOUTS list, so phase gating, the
// rest timer, swaps, class focus, PRs, and XP all treat them exactly
// like the full-body workouts.
WORKOUTS.push(...PPL_WORKOUTS);

// ------------------------------------------------- UPPER / LOWER
// Distinct patterns in one session (Derek, Dec 19, 2026): Upper A
// pairs one vertical press with a lateral raise, Upper B pairs one
// horizontal press with a chest fly, and Phase 5 Upper B uses a curl
// instead of a second row. Sets per slot are unchanged, so weekly
// volume per muscle is unchanged.
// Upper days (chest, back, shoulders, arms, core) and Lower days
// (legs, glutes, core) for 4 to 5 training days a week. Built ONLY
// from moves already in the app (cloned by name, so how-to, regression,
// swap, and video all come along). No new moves, nothing new to film.
// Same loads as the phase full-body workouts, so a Phase 1 client never
// gets Phase 4/5 loads or power moves on an Upper / Lower day; compound
// lifts first; tempo is slow on the lowering (P1 4/2/1, P2 3/2/1,
// P3-5 3/1/1); rest follows the phase (P3 main lifts 90s-2min,
// accessories 0-60s; P4 main lifts 3-5min); each muscle rests 2 to 3
// days between its sessions; start with your movement warm-up
// (corrective work first, as the assessment flagged it). Phase gating
// is the same as the full-body workouts: the Workout.phase field drives
// the existing unlock checks, so Phase 4 stays locked behind the Week
// 12 retest and Phase 5 behind a clean retest plus Coach approval.
// No brand names anywhere client-visible.

type UlRow = [string, number, string, number, string?];
function ulWorkout(id: string, title: string, phase: number, minutes: number, note: string, tempo: string, rows: UlRow[]): Workout {
  return { id, title, phase, day: title.replace(`Phase ${phase} `, ''), minutes, note, exercises: rows.map(([name, sets, reps, restSec, rowTempo]) => pplEx(name, sets, reps, restSec, rowTempo ?? tempo)) };
}

export const UPPER_LOWER_WORKOUTS: Workout[] = [
  ulWorkout('p1upper-a', 'Phase 1 Upper A', 1, 35, 'Upper day: chest, back, shoulders, and core. Compound lifts first. Lower for 3 to 4 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Upper day.', '4/2/1', [
    ['Dumbbell Bench Press', 2, '12 reps', 60], ['Seated Cable Row', 2, '12 reps', 60], ['Dumbbell Overhead Press', 2, '12 reps', 60], ['Dumbbell Lateral Raise', 2, '12 reps', 60], ['Pallof Press', 2, '12 reps each side', 30],
  ]),
  ulWorkout('p1upper-b', 'Phase 1 Upper B', 1, 40, 'Upper day: chest, back, shoulders, and core. Compound lifts first. Lower for 3 to 4 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Upper day.', '4/2/1', [
    ['Dumbbell Bench Press', 2, '12 reps', 60], ['Dumbbell Chest Fly', 2, '12 reps', 60], ['Seated Dumbbell Overhead Press', 2, '12 reps', 60], ['Lat Pulldown', 2, '12 reps', 60], ['Single-Arm Dumbbell Row', 2, '12 reps', 60], ['Side Plank', 2, '15 seconds each side', 30],
  ]),
  ulWorkout('p1lower-a', 'Phase 1 Lower A', 1, 30, 'Lower day: legs, glutes, and core. Compound lifts first. Lower for 3 to 4 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Lower day.', '4/2/1', [
    ['Dumbbell Goblet Squat', 3, '12 reps', 60], ['Split Squat', 2, '12 reps each leg', 60], ['Lateral Lunge', 3, '12 reps each leg', 60], ['Bird Dog', 2, '12 reps each side', 30],
  ]),
  ulWorkout('p1lower-b', 'Phase 1 Lower B', 1, 35, 'Lower day: legs, glutes, and core. Compound lifts first. Lower for 3 to 4 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Lower day.', '4/2/1', [
    ['Dumbbell Goblet Squat', 3, '12 reps', 60], ['Romanian Deadlift', 3, '12 reps', 60], ['Step-Up', 2, '12 reps each leg', 60], ['Single-Leg Romanian Deadlift', 2, '12 reps each leg', 60], ['Russian Twist', 2, '12 reps each side', 30],
  ]),
  ulWorkout('p2upper-a', 'Phase 2 Upper A', 2, 40, 'Upper day: chest, back, shoulders, and core. Compound lifts first. Lower for 3 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Upper day.', '3/2/1', [
    ['Dumbbell Bench Press', 3, '10 reps', 45], ['Seated Cable Row', 3, '10 reps', 45], ['Dumbbell Overhead Press', 3, '10 reps', 45], ['Dumbbell Lateral Raise', 3, '10 reps', 45], ['Pallof Press', 2, '10 reps each side', 30],
  ]),
  ulWorkout('p2upper-b', 'Phase 2 Upper B', 2, 45, 'Upper day: chest, back, shoulders, and core. Compound lifts first. Lower for 3 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Upper day.', '3/2/1', [
    ['Dumbbell Bench Press', 3, '10 reps', 45], ['Dumbbell Chest Fly', 3, '10 reps', 45], ['Seated Dumbbell Overhead Press', 3, '10 reps', 45], ['Lat Pulldown', 3, '10 reps', 45], ['Single-Arm Dumbbell Row', 3, '10 reps each arm', 45], ['Side Plank', 3, '30 seconds each side', 30],
  ]),
  ulWorkout('p2lower-a', 'Phase 2 Lower A', 2, 40, 'Lower day: legs, glutes, and core. Compound lifts first. Lower for 3 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Lower day.', '3/2/1', [
    ['Barbell Back Squat', 4, '8 reps', 60], ['Split Squat', 3, '10 reps each leg', 45], ['Lateral Lunge', 4, '10 reps each leg', 60], ['Bird Dog', 3, '8 reps each side', 30],
  ]),
  ulWorkout('p2lower-b', 'Phase 2 Lower B', 2, 45, 'Lower day: legs, glutes, and core. Compound lifts first. Lower for 3 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Lower day.', '3/2/1', [
    ['Leg Press', 4, '8 reps', 120], ['Romanian Deadlift', 4, '10 reps', 45], ['Step-Up', 3, '10 reps each leg', 45], ['Single-Leg Romanian Deadlift', 3, '8 reps each leg', 45], ['Russian Twist', 2, '10 reps each side', 30],
  ]),
  ulWorkout('p3upper-a', 'Phase 3 Upper A', 3, 45, 'Upper day: chest, back, shoulders, and core. Main lifts get 90 seconds to 2 minutes of rest. Accessories get 0 to 60 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Upper day.', '3/1/1', [
    ['Dumbbell Bench Press', 3, '8 reps', 90], ['Seated Cable Row', 3, '10 reps', 90], ['Dumbbell Overhead Press', 3, '8 reps', 90], ['Dumbbell Lateral Raise', 4, '10 reps', 60], ['Pallof Press', 3, '10 reps each side', 30],
  ]),
  ulWorkout('p3upper-b', 'Phase 3 Upper B', 3, 50, 'Upper day: chest, back, shoulders, and core. Main lifts get 90 seconds to 2 minutes of rest. Accessories get 0 to 60 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Upper day.', '3/1/1', [
    ['Dumbbell Bench Press', 4, '8 reps', 90], ['Dumbbell Chest Fly', 3, '10 reps', 60], ['Seated Dumbbell Overhead Press', 4, '8 reps', 90], ['Lat Pulldown', 3, '8 reps', 90], ['Single-Arm Dumbbell Row', 4, '8 reps each arm', 90], ['Side Plank', 3, '30 seconds each side', 30],
  ]),
  ulWorkout('p3lower-a', 'Phase 3 Lower A', 3, 45, 'Lower day: legs, glutes, and core. Main lifts get 90 seconds to 2 minutes of rest. Accessories get 0 to 60 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Lower day.', '3/1/1', [
    ['Barbell Back Squat', 5, '6 reps', 120], ['Split Squat', 3, '10 reps each leg', 45], ['Lateral Lunge', 5, '10 reps each leg', 60], ['Bird Dog', 3, '8 reps each side', 30],
  ]),
  ulWorkout('p3lower-b', 'Phase 3 Lower B', 3, 45, 'Lower day: legs, glutes, and core. Main lifts get 90 seconds to 2 minutes of rest. Accessories get 0 to 60 seconds. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Lower day.', '3/1/1', [
    ['Leg Press', 5, '6 reps', 120], ['Barbell Deadlift', 5, '6 reps', 120], ['Step-Up', 3, '10 reps each leg', 45], ['Single-Leg Romanian Deadlift', 4, '8 reps each leg', 45], ['Russian Twist', 3, '10 reps each side', 30],
  ]),
  ulWorkout('p4upper-a', 'Phase 4 Upper A', 4, 50, 'Upper day: maximal strength. Rest 3 to 5 minutes between sets on main lifts. Only after Phase 3 and a clean Week 12 retest. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Upper day.', '3/1/1', [
    ['Dumbbell Bench Press', 4, '5 reps', 180], ['Seated Cable Row', 4, '5 reps', 180], ['Dumbbell Overhead Press', 4, '5 reps', 180], ['Dumbbell Lateral Raise', 4, '8 reps', 60], ['Pallof Press', 3, '5 reps each side', 60],
  ]),
  ulWorkout('p4upper-b', 'Phase 4 Upper B', 4, 55, 'Upper day: maximal strength. Rest 3 to 5 minutes between sets on main lifts. Only after Phase 3 and a clean Week 12 retest. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Upper day.', '3/1/1', [
    ['Dumbbell Bench Press', 4, '5 reps', 180], ['Dumbbell Chest Fly', 4, '8 reps', 60], ['Seated Dumbbell Overhead Press', 4, '5 reps', 180], ['Lat Pulldown', 4, '5 reps', 180], ['Single-Arm Dumbbell Row', 4, '5 reps each arm', 180], ['Side Plank', 3, '45 seconds each side', 60],
  ]),
  ulWorkout('p4lower-a', 'Phase 4 Lower A', 4, 50, 'Lower day: maximal strength. Rest 3 to 5 minutes between sets on main lifts. Only after Phase 3 and a clean Week 12 retest. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Lower day.', '3/1/1', [
    ['Barbell Back Squat', 6, '3 reps', 240], ['Split Squat', 4, '5 reps each leg', 120], ['Lateral Lunge', 6, '8 reps each leg', 60], ['Bird Dog', 3, '5 reps each side', 60],
  ]),
  ulWorkout('p4lower-b', 'Phase 4 Lower B', 4, 55, 'Lower day: maximal strength. Rest 3 to 5 minutes between sets on main lifts. Only after Phase 3 and a clean Week 12 retest. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Lower day.', '3/1/1', [
    ['Leg Press', 6, '3 reps', 240], ['Barbell Deadlift', 6, '3 reps', 240], ['Step-Up', 4, '5 reps each leg', 120], ['Single-Leg Romanian Deadlift', 4, '5 reps each leg', 120], ['Russian Twist', 3, '8 reps each side', 60],
  ]),
  ulWorkout('p5upper-a', 'Phase 5 Upper A', 5, 55, 'Upper day: power. Fast, controlled reps. Locked until a clean form retest AND Derek approves it in Coach. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Upper day.', '3/1/1', [
    ['Dumbbell Bench Press', 3, '5 reps', 180], ['Seated Cable Row', 3, '5 reps', 180], ['Dumbbell Overhead Press', 4, '5 reps', 180], ['Dumbbell Chest Fly', 4, '8 reps', 60], ['Dumbbell Lateral Raise', 4, '8 reps', 60], ['Pallof Press', 3, '5 reps each side', 60],
  ]),
  ulWorkout('p5upper-b', 'Phase 5 Upper B', 5, 55, 'Upper day: power. Fast, controlled reps. Locked until a clean form retest AND Derek approves it in Coach. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Upper day.', '3/1/1', [
    ['Lat Pulldown', 4, '5 reps', 180], ['Seated Cable Row', 3, '5 reps', 180], ['Seated Dumbbell Overhead Press', 4, '5 reps', 180], ['Dumbbell Chest Fly', 4, '8 reps', 60], ['Dumbbell Biceps Curl', 3, '8 reps', 60], ['Side Plank', 3, '30 seconds each side', 60],
  ]),
  ulWorkout('p5lower-a', 'Phase 5 Lower A', 5, 50, 'Lower day: power. Fast, controlled reps. Locked until a clean form retest AND Derek approves it in Coach. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Lower day.', '3/1/1', [
    ['Barbell Back Squat', 5, '3 reps', 240], ['Step-Up', 3, '5 reps each leg', 180], ['Lateral Lunge', 5, '8 reps each leg', 60], ['Bird Dog', 3, '5 reps each side', 60],
  ]),
  ulWorkout('p5lower-b', 'Phase 5 Lower B', 5, 55, 'Lower day: power. Fast, controlled, explosive reps. Locked until a clean form retest AND Derek approves it in Coach. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Lower day.', '3/1/1', [
    ['Leg Press', 5, '3 reps', 240], ['Barbell Deadlift', 5, '3 reps', 240], ['Leg Curl', 3, '8 reps', 60], ['Single-Leg Romanian Deadlift', 4, '5 reps each leg', 120], ['Split Squat', 3, '5 reps each leg', 120], ['Russian Twist', 3, '8 reps each side', 60],
  ]),
];

// Upper / Lower workouts live in the main WORKOUTS list, so phase gating,
// the rest timer, swaps, class focus, PRs, and XP all treat them exactly
// like the full-body workouts.
WORKOUTS.push(...UPPER_LOWER_WORKOUTS);
// ------------------------------------------------- LONG FULL-BODY B
// 45 and 60 minute full-body used to repeat one workout all week, with
// no frontal-plane move. Each long session now has a B partner with
// the same sets per muscle, different patterns, a frontal lower-body
// move, a lateral raise, and rotational core work. A and B alternate.
function longBExercise(slot: Exercise, name: string, phase: number): Exercise {
  const accessoryReps = phase === 1 ? '12 reps' : phase === 2 || phase === 3 ? '10 reps' : '8 reps';
  const reps = name === 'Dumbbell Lateral Raise' || name === 'Glute Bridge'
    ? accessoryReps
    : name === 'Russian Twist'
      ? `${accessoryReps} each side`
      : name === 'Lateral Lunge' || name === 'Split Squat' || name === 'Step-Up' || name === 'Single-Leg Romanian Deadlift'
        ? `${phase === 1 ? 12 : phase === 2 || phase === 3 ? 10 : 5} reps each leg`
        : name === 'Lat Pulldown'
          ? `${parseReps(slot.reps).count ?? 10} reps`
          : slot.reps;
  const restSec = exerciseKind(name) === 'core' ? Math.min(slot.restSec, 60) : exerciseKind(name) === 'accessory' ? 60 : slot.restSec;
  return pplEx(name, slot.sets, reps, restSec, slot.tempo || '4/2/1');
}

function longBWorkout(a: Workout): Workout {
  const used = new Set<string>();
  const pick = (slot: Exercise, choices: string[]): Exercise => {
    const name = choices.find((c) => !used.has(c)) || choices[0];
    used.add(name);
    return longBExercise(slot, name, a.phase);
  };
  const exercises = a.exercises.map((slot) => {
    switch (slot.name) {
      case 'Barbell Back Squat':
      case 'Dumbbell Goblet Squat':
        return pick(slot, ['Split Squat', 'Step-Up', 'Lateral Lunge']);
      case 'Romanian Deadlift':
        return pick(slot, ['Single-Leg Romanian Deadlift', 'Lateral Lunge', 'Glute Bridge']);
      case 'Dumbbell Bench Press':
        return pick(slot, ['Push-Up', 'Dumbbell Floor Press']);
      case 'Push-Up':
        return pick(slot, ['Dumbbell Bench Press', 'Dumbbell Floor Press']);
      case 'Seated Cable Row':
      case 'Single-Arm Dumbbell Row':
        return pick(slot, ['Lat Pulldown', 'Seated Cable Row', 'Single-Arm Dumbbell Row']);
      case 'Dumbbell Overhead Press':
        return pick(slot, ['Dumbbell Lateral Raise', 'Pike Push-Up']);
      case 'Split Squat':
      case 'Step-Up':
        return pick(slot, ['Lateral Lunge', 'Glute Bridge', 'Split Squat']);
      case 'Single-Leg Romanian Deadlift':
        return pick(slot, ['Lateral Lunge', 'Glute Bridge', 'Romanian Deadlift']);
      case 'Pallof Press':
        return pick(slot, ['Russian Twist', 'Standing Trunk Rotation']);
      default:
        used.add(slot.name);
        return slot;
    }
  });
  return {
    id: `${a.id}-b`,
    title: `Phase ${a.phase} ${a.id.endsWith('-60') ? 'Longest' : 'Longer'} Full-Body Workout B`,
    phase: a.phase,
    day: 'Day B',
    minutes: a.minutes,
    note: 'Full-body B. Alternate A and B, with 1 to 2 rest days between strength days. Compound lifts first, then accessories, core last. Start with your movement warm-up.',
    exercises: sortExercisesByOrder(exercises),
  };
}

export const LONG_FULL_BODY_B_WORKOUTS: Workout[] = ['p1-45', 'p2-45', 'p3-45', 'p1-60', 'p2-60', 'p3-60', 'p4-60', 'p5-60']
  .map((id) => WORKOUTS.find((w) => w.id === id))
  .filter((w): w is Workout => !!w)
  .map(longBWorkout);
WORKOUTS.push(...LONG_FULL_BODY_B_WORKOUTS);


// ------------------------------------------------- TIME-FIT DOSE
// Derek, Dec 19, 2026: "Don't push the minutes they need to fit in
// the time constraints. If you need to drop exercises go ahead just
// make sure volume is good throughout week." Every planned session
// below is dosed to fit its tier under the honest model, with the
// full corrective cap for the tier counted inside the total:
// full-body A/B and Push / Pull / Legs and short blocks fit 30
// minutes, the Longer full-body and Upper / Lower fit 45 (Phase 4
// Upper / Lower fits 60), and the Longest full-body fits 60.
// Exercises were dropped and sets trimmed, compounds kept first,
// accessories and core supersetted where the phase allows it
// (antagonist pairs in Phases 1-3, accessory groups in Phase 4 so
// main-lift rest stays 3 minutes, strength and power pairs in
// Phase 5), and accessory work rotates A/B across the week so
// weekly sets per muscle stay in the phase range at the days the
// plan asks for. Superset partners are paired so no accessory or
// core move is walked before a compound it would fatigue (a fly
// before the bench, a curl before the row, a side plank before a
// lunge): compounds first, accessories next, core last, in the
// player order as well as on paper. Core anti-rotation work is
// dosed at 5 to 8 reps
// each side and labelled that way, not at main-lift rep ranges.
// Row format: name, sets, reps, rest seconds, superset group.
type DoseRow = [string, number, string, number, string?];
const TIME_FIT_DOSE: Record<string, DoseRow[]> = {
  'p1a': [['Dumbbell Goblet Squat', 2, '12 reps', 45, 'a'], ['Seated Cable Row', 2, '12 reps', 45, 'a'], ['Dumbbell Bench Press', 1, '12 reps', 45, 'b'], ['Side Plank', 2, '15 seconds each side', 30, 'b']],
  'p1b': [['Romanian Deadlift', 1, '12 reps', 45, 'a'], ['Dumbbell Overhead Press', 2, '12 reps', 45, 'a'], ['Push-Up', 1, '12 reps', 45, 'b'], ['Lateral Lunge', 1, '8 reps each leg', 45, 'b']],
  'p2a': [['Barbell Back Squat', 2, '8 reps', 45, 'a'], ['Seated Cable Row', 2, '10 reps', 45, 'a'], ['Dumbbell Bench Press', 2, '10 reps', 45, 'b'], ['Romanian Deadlift', 1, '10 reps', 45, 'b'], ['Dumbbell Overhead Press', 2, '10 reps', 45, 'c'], ['Side Plank', 1, '30 seconds each side', 30, 'c']],
  'p2b': [['Split Squat', 1, '10 reps each leg', 45, 'a'], ['Lat Pulldown', 2, '10 reps', 45, 'a'], ['Push-Up', 2, '10 reps', 45, 'b'], ['Lateral Lunge', 1, '10 reps each leg', 45, 'b'], ['Dumbbell Lateral Raise', 1, '10 reps', 45, 'c'], ['Pallof Press', 1, '6 reps each side', 30, 'c']],
  'p3a': [['Barbell Back Squat', 3, '6 reps', 90], ['Dumbbell Bench Press', 2, '8 reps', 90, 'a'], ['Seated Cable Row', 2, '10 reps', 90, 'a'], ['Side Plank', 2, '30 seconds each side', 30]],
  'p3b': [['Barbell Deadlift', 3, '6 reps', 90], ['Dumbbell Overhead Press', 2, '8 reps', 90, 'a'], ['Lat Pulldown', 2, '8 reps', 90, 'a'], ['Pallof Press', 1, '6 reps each side', 30]],
  'p4a': [['Barbell Back Squat', 3, '3 reps', 180], ['Dumbbell Chest Fly', 2, '8 reps', 30, 'a'], ['Dumbbell Lateral Raise', 2, '8 reps', 30, 'a'], ['Side Plank', 2, '45 seconds each side', 30]],
  'p4b': [['Barbell Deadlift', 3, '3 reps', 180], ['Dumbbell Biceps Curl', 2, '8 reps', 30, 'a'], ['Dumbbell Lateral Raise', 2, '8 reps', 30, 'a'], ['Side Plank', 2, '45 seconds each side', 30]],
  'p5a': [['Kettlebell Swing', 2, '5 reps', 120, 'a'], ['Barbell Back Squat', 2, '3 reps', 180, 'a'], ['Dumbbell Bench Press', 2, '5 reps', 180], ['Side Plank', 2, '30 seconds each side', 30]],
  'p5b': [['Kettlebell Swing', 2, '5 reps', 120, 'a'], ['Split Squat', 1, '5 reps each leg', 120, 'a'], ['Seated Cable Row', 2, '5 reps', 180], ['Pallof Press', 2, '5 reps each side', 30]],
  'p1-45': [['Dumbbell Goblet Squat', 2, '12 reps', 45, 'a'], ['Seated Cable Row', 2, '12 reps', 45, 'a'], ['Dumbbell Bench Press', 2, '12 reps', 45, 'b'], ['Romanian Deadlift', 1, '12 reps', 45, 'b'], ['Dumbbell Overhead Press', 2, '12 reps', 45, 'c'], ['Pallof Press', 1, '8 reps each side', 30, 'c'], ['Side Plank', 1, '15 seconds each side', 30]],
  'p1-45-b': [['Glute Bridge', 1, '12 reps', 30, 'c'], ['Lat Pulldown', 2, '12 reps', 45], ['Push-Up', 2, '12 reps', 45, 'b'], ['Lateral Lunge', 1, '8 reps each leg', 45, 'b'], ['Dumbbell Lateral Raise', 2, '12 reps', 45, 'c'], ['Side Plank', 2, '15 seconds each side', 30, 'c']],
  'p2-45': [['Barbell Back Squat', 3, '8 reps', 45, 'a'], ['Seated Cable Row', 3, '10 reps', 45, 'a'], ['Dumbbell Bench Press', 3, '10 reps', 45, 'b'], ['Romanian Deadlift', 1, '10 reps', 45, 'b'], ['Dumbbell Overhead Press', 3, '10 reps', 45, 'c'], ['Side Plank', 4, '30 seconds each side', 30, 'c']],
  'p2-45-b': [['Glute Bridge', 2, '12 reps', 30, 'c'], ['Lat Pulldown', 3, '10 reps', 45], ['Push-Up', 3, '10 reps', 45, 'b'], ['Lateral Lunge', 1, '10 reps each leg', 45, 'b'], ['Dumbbell Lateral Raise', 3, '10 reps', 45, 'c'], ['Pallof Press', 2, '6 reps each side', 30, 'c']],
  'p3-45': [['Barbell Back Squat', 2, '6 reps', 90], ['Dumbbell Bench Press', 2, '8 reps', 90, 'a'], ['Seated Cable Row', 2, '10 reps', 90, 'a'], ['Romanian Deadlift', 1, '8 reps', 90], ['Dumbbell Chest Fly', 2, '10 reps', 30, 'c'], ['Dumbbell Biceps Curl', 1, '10 reps', 30, 'c'], ['Dumbbell Overhead Press', 2, '8 reps', 90, 'c'], ['Dumbbell Lateral Raise', 2, '10 reps', 30, 'c'], ['Side Plank', 3, '30 seconds each side', 30]],
  'p3-45-b': [['Barbell Deadlift', 2, '6 reps', 90], ['Push-Up', 2, '8 reps', 90, 'a'], ['Lat Pulldown', 2, '8 reps', 90, 'a'], ['Split Squat', 1, '10 reps each leg', 45, 'b'], ['Dumbbell Biceps Curl', 2, '10 reps', 30, 'b'], ['Dumbbell Chest Fly', 1, '10 reps', 30, 'b'], ['Seated Dumbbell Overhead Press', 2, '8 reps', 90, 'b'], ['Dumbbell Lateral Raise', 2, '10 reps', 30, 'b'], ['Pallof Press', 1, '6 reps each side', 30, 'd'], ['Side Plank', 1, '30 seconds each side', 30, 'd']],
  'p4-45': [['Barbell Back Squat', 3, '3 reps', 180], ['Dumbbell Bench Press', 3, '5 reps', 180], ['Dumbbell Chest Fly', 2, '8 reps', 30, 'a'], ['Dumbbell Biceps Curl', 3, '8 reps', 30, 'a'], ['Dumbbell Lateral Raise', 3, '8 reps', 30, 'a'], ['Side Plank', 3, '45 seconds each side', 30]],
  'p4-45-b': [['Barbell Deadlift', 3, '3 reps', 180], ['Seated Cable Row', 3, '5 reps', 180], ['Dumbbell Chest Fly', 3, '8 reps', 30, 'a'], ['Dumbbell Pullover', 2, '8 reps', 30, 'a'], ['Dumbbell Lateral Raise', 3, '8 reps', 30, 'a'], ['Pallof Press', 3, '5 reps each side', 30]],
  'p5-45': [['Kettlebell Swing', 2, '5 reps', 120, 'a'], ['Barbell Back Squat', 3, '3 reps', 180, 'a'], ['Dumbbell Bench Press', 3, '5 reps', 180, 'b'], ['Seated Cable Row', 3, '5 reps', 180, 'b'], ['Dumbbell Overhead Press', 2, '5 reps', 180, 'c'], ['Dumbbell Lateral Raise', 1, '8 reps', 30, 'c'], ['Side Plank', 3, '30 seconds each side', 30]],
  'p5-45-b': [['Kettlebell Swing', 2, '5 reps', 120, 'a'], ['Split Squat', 1, '5 reps each leg', 120, 'a'], ['Push-Up', 3, '5 reps', 180, 'b'], ['Lat Pulldown', 3, '5 reps', 180, 'b'], ['Seated Dumbbell Overhead Press', 2, '5 reps', 180, 'c'], ['Dumbbell Lateral Raise', 1, '8 reps', 30, 'c'], ['Pallof Press', 3, '5 reps each side', 30]],
  'p1-60': [['Dumbbell Goblet Squat', 3, '12 reps', 45, 'a'], ['Seated Cable Row', 3, '12 reps', 45, 'a'], ['Dumbbell Bench Press', 3, '12 reps', 45, 'b'], ['Romanian Deadlift', 1, '12 reps', 45, 'b'], ['Dumbbell Overhead Press', 3, '12 reps', 45, 'c'], ['Pallof Press', 1, '8 reps each side', 30, 'c'], ['Side Plank', 2, '15 seconds each side', 30]],
  'p1-60-b': [['Split Squat', 1, '8 reps each leg', 45, 'a'], ['Lat Pulldown', 3, '12 reps', 45, 'a'], ['Push-Up', 3, '12 reps', 45, 'b'], ['Dumbbell Sumo Squat', 2, '12 reps', 45, 'b'], ['Dumbbell Lateral Raise', 3, '12 reps', 45, 'c'], ['Side Plank', 3, '15 seconds each side', 30, 'c']],
  'p2-60': [['Barbell Back Squat', 4, '8 reps', 60, 'a'], ['Seated Cable Row', 4, '10 reps', 45, 'a'], ['Dumbbell Bench Press', 4, '10 reps', 45, 'b'], ['Romanian Deadlift', 3, '10 reps', 45, 'b'], ['Dumbbell Overhead Press', 4, '10 reps', 45, 'c'], ['Side Plank', 4, '30 seconds each side', 30, 'c']],
  'p2-60-b': [['Glute Bridge', 2, '12 reps', 30, 'c'], ['Lat Pulldown', 4, '10 reps', 45], ['Push-Up', 4, '10 reps', 45, 'b'], ['Lateral Lunge', 2, '10 reps each leg', 45, 'b'], ['Dumbbell Lateral Raise', 4, '10 reps', 45, 'c'], ['Pallof Press', 3, '6 reps each side', 30, 'c'], ['Side Plank', 1, '30 seconds each side', 30, 'c']],
  'p3-60': [['Barbell Back Squat', 3, '6 reps', 90], ['Dumbbell Bench Press', 4, '8 reps', 90, 'a'], ['Seated Cable Row', 4, '10 reps', 90, 'a'], ['Romanian Deadlift', 2, '8 reps', 90], ['Dumbbell Chest Fly', 1, '10 reps', 30, 'c'], ['Dumbbell Overhead Press', 3, '8 reps', 90, 'c'], ['Dumbbell Lateral Raise', 2, '10 reps', 30, 'c'], ['Side Plank', 4, '30 seconds each side', 30]],
  'p3-60-b': [['Barbell Deadlift', 3, '6 reps', 90], ['Push-Up', 4, '8 reps', 90, 'a'], ['Lat Pulldown', 4, '8 reps', 90, 'a'], ['Split Squat', 1, '10 reps each leg', 45, 'b'], ['Dumbbell Biceps Curl', 1, '10 reps', 30, 'b'], ['Seated Dumbbell Overhead Press', 3, '8 reps', 90, 'b'], ['Dumbbell Lateral Raise', 2, '10 reps', 30, 'b'], ['Pallof Press', 2, '6 reps each side', 30, 'd'], ['Side Plank', 2, '30 seconds each side', 30, 'd']],
  'p4-60': [['Barbell Back Squat', 3, '3 reps', 180], ['Dumbbell Bench Press', 3, '5 reps', 180], ['Dumbbell Overhead Press', 2, '5 reps', 180], ['Dumbbell Chest Fly', 2, '8 reps', 30, 'a'], ['Dumbbell Biceps Curl', 4, '8 reps', 30, 'a'], ['Dumbbell Lateral Raise', 3, '8 reps', 30, 'a'], ['Leg Curl', 2, '8 reps', 30, 'b'], ['Side Plank', 4, '45 seconds each side', 30, 'b']],
  'p4-60-b': [['Barbell Deadlift', 3, '3 reps', 180], ['Seated Cable Row', 3, '5 reps', 180], ['Seated Dumbbell Overhead Press', 2, '5 reps', 180], ['Dumbbell Pullover', 2, '8 reps', 30, 'a'], ['Dumbbell Chest Fly', 4, '8 reps', 30, 'a'], ['Dumbbell Lateral Raise', 3, '8 reps', 30, 'a'], ['Split Squat', 2, '5 reps each leg', 120, 'b'], ['Pallof Press', 4, '5 reps each side', 30, 'b']],
  'p5-60': [['Kettlebell Swing', 2, '5 reps', 120, 'a'], ['Barbell Back Squat', 3, '3 reps', 180, 'a'], ['Dumbbell Bench Press', 4, '5 reps', 180, 'b'], ['Seated Cable Row', 4, '5 reps', 180, 'b'], ['Dumbbell Overhead Press', 3, '5 reps', 180, 'c'], ['Dumbbell Lateral Raise', 1, '8 reps', 30, 'c'], ['Side Plank', 4, '30 seconds each side', 30]],
  'p5-60-b': [['Kettlebell Swing', 2, '5 reps', 120, 'a'], ['Split Squat', 2, '5 reps each leg', 120, 'a'], ['Push-Up', 4, '5 reps', 180, 'b'], ['Lat Pulldown', 4, '5 reps', 180, 'b'], ['Seated Dumbbell Overhead Press', 3, '5 reps', 180, 'c'], ['Dumbbell Lateral Raise', 1, '8 reps', 30, 'c'], ['Pallof Press', 4, '5 reps each side', 30]],
  'p1push': [['Dumbbell Bench Press', 2, '12 reps', 45, 'a'], ['Dumbbell Lateral Raise', 2, '12 reps', 45, 'a'], ['Dumbbell Chest Fly', 2, '12 reps', 45]],
  'p1push-b': [['Dumbbell Overhead Press', 2, '12 reps', 45, 'a'], ['Dumbbell Chest Fly', 2, '12 reps', 45, 'a'], ['Dumbbell Lateral Raise', 2, '12 reps', 45]],
  'p1pull': [['Seated Cable Row', 2, '12 reps', 45, 'a'], ['Side Plank', 2, '15 seconds each side', 30, 'a'], ['Romanian Deadlift', 1, '12 reps', 45], ['Dumbbell Biceps Curl', 1, '12 reps', 45, 'a']],
  'p1pull-b': [['Lat Pulldown', 2, '12 reps', 45, 'a'], ['Pallof Press', 1, '8 reps each side', 30, 'a'], ['Glute Bridge', 1, '12 reps', 30, 'b'], ['Dumbbell Biceps Curl', 1, '12 reps', 45, 'b'], ['Side Plank', 1, '15 seconds each side', 30]],
  'p1legs': [['Dumbbell Goblet Squat', 2, '12 reps', 45, 'a'], ['Side Plank', 2, '15 seconds each side', 30], ['Lateral Lunge', 1, '8 reps each leg', 45, 'a']],
  'p1legs-light': [['Split Squat', 1, '8 reps each leg', 45, 'a'], ['Side Plank', 2, '15 seconds each side', 30, 'a'], ['Dumbbell Sumo Squat', 2, '12 reps', 45]],
  'p2push': [['Dumbbell Bench Press', 3, '10 reps', 45, 'a'], ['Dumbbell Lateral Raise', 3, '10 reps', 45, 'a'], ['Dumbbell Chest Fly', 3, '10 reps', 30, 'b'], ['Side Plank', 1, '30 seconds each side', 30, 'b']],
  'p2push-b': [['Dumbbell Overhead Press', 3, '10 reps', 45, 'a'], ['Dumbbell Chest Fly', 2, '10 reps', 30, 'a'], ['Dumbbell Lateral Raise', 2, '10 reps', 45, 'b'], ['Side Plank', 2, '30 seconds each side', 30, 'b']],
  'p2pull': [['Seated Cable Row', 3, '10 reps', 45, 'a'], ['Pallof Press', 2, '6 reps each side', 30, 'a'], ['Romanian Deadlift', 2, '10 reps', 45], ['Dumbbell Biceps Curl', 2, '10 reps', 30, 'a']],
  'p2pull-b': [['Lat Pulldown', 3, '10 reps', 45, 'a'], ['Side Plank', 2, '30 seconds each side', 30, 'a'], ['Glute Bridge', 2, '12 reps', 30, 'b'], ['Dumbbell Biceps Curl', 2, '10 reps', 30, 'b']],
  'p2legs': [['Barbell Back Squat', 3, '8 reps', 45, 'a'], ['Side Plank', 2, '30 seconds each side', 30], ['Lateral Lunge', 1, '10 reps each leg', 45, 'a']],
  'p2legs-light': [['Split Squat', 1, '10 reps each leg', 45, 'a'], ['Side Plank', 2, '30 seconds each side', 30, 'a'], ['Dumbbell Sumo Squat', 3, '10 reps', 45]],
  'p3push': [['Dumbbell Bench Press', 3, '8 reps', 90], ['Dumbbell Chest Fly', 3, '10 reps', 30, 'a'], ['Dumbbell Lateral Raise', 4, '10 reps', 30, 'a'], ['Side Plank', 1, '30 seconds each side', 30]],
  'p3push-b': [['Dumbbell Overhead Press', 3, '8 reps', 90], ['Dumbbell Lateral Raise', 3, '10 reps', 30, 'a'], ['Dumbbell Chest Fly', 4, '10 reps', 30, 'a'], ['Side Plank', 1, '30 seconds each side', 30]],
  'p3pull': [['Seated Cable Row', 3, '10 reps', 90], ['Dumbbell Biceps Curl', 2, '10 reps', 30, 'a'], ['Pallof Press', 2, '6 reps each side', 30, 'a'], ['Romanian Deadlift', 2, '8 reps', 90]],
  'p3pull-b': [['Lat Pulldown', 3, '8 reps', 90], ['Dumbbell Biceps Curl', 2, '10 reps', 30, 'a'], ['Side Plank', 3, '30 seconds each side', 30, 'a'], ['Glute Bridge', 2, '12 reps', 30]],
  'p3legs': [['Barbell Back Squat', 3, '6 reps', 90], ['Leg Curl', 2, '10 reps', 30, 'a'], ['Side Plank', 2, '30 seconds each side', 30, 'a']],
  'p3legs-light': [['Barbell Deadlift', 3, '6 reps', 90], ['Split Squat', 1, '10 reps each leg', 45, 'a'], ['Side Plank', 2, '30 seconds each side', 30], ['Lateral Lunge', 1, '10 reps each leg', 45, 'a']],
  'p4push': [['Dumbbell Bench Press', 3, '5 reps', 180], ['Dumbbell Chest Fly', 3, '8 reps', 30, 'a'], ['Dumbbell Lateral Raise', 4, '8 reps', 30, 'a'], ['Side Plank', 1, '45 seconds each side', 30]],
  'p4push-b': [['Dumbbell Overhead Press', 3, '5 reps', 180], ['Dumbbell Lateral Raise', 3, '8 reps', 30, 'a'], ['Dumbbell Chest Fly', 3, '8 reps', 30, 'a'], ['Side Plank', 2, '45 seconds each side', 30]],
  'p4pull': [['Seated Cable Row', 3, '5 reps', 180], ['Dumbbell Biceps Curl', 3, '8 reps', 30, 'a'], ['Dumbbell Chest Fly', 3, '8 reps', 30, 'a'], ['Pallof Press', 3, '5 reps each side', 30]],
  'p4pull-b': [['Lat Pulldown', 3, '5 reps', 180], ['Dumbbell Biceps Curl', 2, '8 reps', 30, 'a'], ['Dumbbell Lateral Raise', 2, '8 reps', 30, 'a'], ['Side Plank', 3, '45 seconds each side', 30]],
  'p4legs': [['Barbell Back Squat', 3, '3 reps', 180], ['Leg Curl', 2, '8 reps', 30, 'a'], ['Standing Calf Raise', 2, '12 reps', 30, 'a'], ['Side Plank', 2, '45 seconds each side', 30]],
  'p4legs-light': [['Barbell Deadlift', 3, '3 reps', 180], ['Split Squat', 2, '5 reps each leg', 120, 'a'], ['Dumbbell Biceps Curl', 1, '8 reps', 30, 'a'], ['Pallof Press', 3, '5 reps each side', 30]],
  'p5push': [['Dumbbell Bench Press', 3, '5 reps', 180], ['Dumbbell Chest Fly', 3, '8 reps', 30, 'a'], ['Dumbbell Lateral Raise', 4, '8 reps', 30, 'a'], ['Side Plank', 1, '30 seconds each side', 30]],
  'p5push-b': [['Dumbbell Overhead Press', 3, '5 reps', 180], ['Dumbbell Lateral Raise', 3, '8 reps', 30, 'a'], ['Dumbbell Chest Fly', 4, '8 reps', 30, 'a'], ['Side Plank', 1, '30 seconds each side', 30]],
  'p5pull': [['Kettlebell Swing', 2, '5 reps', 120, 'a'], ['Seated Cable Row', 3, '5 reps', 180, 'a'], ['Dumbbell Biceps Curl', 2, '8 reps', 30, 'b'], ['Pallof Press', 2, '5 reps each side', 30, 'b']],
  'p5pull-b': [['Lat Pulldown', 3, '5 reps', 180], ['Dumbbell Biceps Curl', 2, '8 reps', 30, 'a'], ['Side Plank', 3, '30 seconds each side', 30, 'a']],
  'p5legs': [['Kettlebell Swing', 2, '5 reps', 120, 'a'], ['Barbell Back Squat', 3, '3 reps', 180, 'a'], ['Side Plank', 2, '30 seconds each side', 30]],
  'p5legs-light': [['Kettlebell Swing', 2, '5 reps', 120, 'a'], ['Split Squat', 2, '5 reps each leg', 120, 'a'], ['Lateral Lunge', 1, '8 reps each leg', 45, 'b'], ['Pallof Press', 2, '5 reps each side', 30, 'b']],
  'p1upper-a': [['Dumbbell Bench Press', 2, '12 reps', 45, 'a'], ['Seated Cable Row', 2, '12 reps', 45, 'a'], ['Dumbbell Overhead Press', 2, '12 reps', 45, 'b'], ['Dumbbell Chest Fly', 1, '12 reps', 45, 'b'], ['Dumbbell Biceps Curl', 1, '12 reps', 45, 'c'], ['Dumbbell Lateral Raise', 1, '12 reps', 45, 'c'], ['Side Plank', 2, '15 seconds each side', 30]],
  'p1upper-b': [['Push-Up', 2, '12 reps', 45, 'a'], ['Lat Pulldown', 2, '12 reps', 45, 'a'], ['Seated Dumbbell Overhead Press', 2, '12 reps', 45, 'b'], ['Dumbbell Chest Fly', 1, '12 reps', 45, 'b'], ['Dumbbell Biceps Curl', 1, '12 reps', 45, 'c'], ['Dumbbell Lateral Raise', 1, '12 reps', 45, 'c'], ['Pallof Press', 1, '8 reps each side', 30, 'd'], ['Side Plank', 1, '15 seconds each side', 30, 'd']],
  'p1lower-a': [['Dumbbell Goblet Squat', 2, '12 reps', 45], ['Side Plank', 2, '15 seconds each side', 30], ['Romanian Deadlift', 1, '12 reps', 45, 'b'], ['Lateral Lunge', 1, '8 reps each leg', 45, 'b']],
  'p1lower-b': [['Split Squat', 1, '8 reps each leg', 45, 'a'], ['Side Plank', 2, '15 seconds each side', 30, 'b'], ['Dumbbell Sumo Squat', 2, '12 reps', 45, 'a'], ['Glute Bridge', 1, '12 reps', 30, 'b']],
  'p2upper-a': [['Dumbbell Bench Press', 3, '10 reps', 45, 'a'], ['Seated Cable Row', 3, '10 reps', 45, 'a'], ['Dumbbell Overhead Press', 3, '10 reps', 45, 'b'], ['Dumbbell Chest Fly', 1, '10 reps', 30, 'b'], ['Dumbbell Biceps Curl', 1, '10 reps', 30, 'c'], ['Dumbbell Lateral Raise', 1, '10 reps', 30, 'c'], ['Side Plank', 3, '30 seconds each side', 30]],
  'p2upper-b': [['Push-Up', 3, '10 reps', 45, 'a'], ['Lat Pulldown', 3, '10 reps', 45, 'a'], ['Seated Dumbbell Overhead Press', 3, '10 reps', 45, 'b'], ['Dumbbell Chest Fly', 1, '10 reps', 30, 'b'], ['Dumbbell Biceps Curl', 1, '10 reps', 30, 'c'], ['Dumbbell Lateral Raise', 1, '10 reps', 30, 'c'], ['Pallof Press', 3, '6 reps each side', 30]],
  'p2lower-a': [['Barbell Back Squat', 3, '8 reps', 45, 'a'], ['Side Plank', 3, '30 seconds each side', 30], ['Romanian Deadlift', 2, '10 reps', 45, 'a']],
  'p2lower-b': [['Split Squat', 1, '10 reps each leg', 45, 'a'], ['Side Plank', 3, '30 seconds each side', 30, 'b'], ['Dumbbell Sumo Squat', 3, '10 reps', 45, 'a'], ['Glute Bridge', 1, '12 reps', 30, 'b']],
  'p3upper-a': [['Dumbbell Bench Press', 3, '8 reps', 90, 'a'], ['Seated Cable Row', 3, '10 reps', 90, 'a'], ['Dumbbell Overhead Press', 3, '8 reps', 90, 'b'], ['Dumbbell Chest Fly', 2, '10 reps', 30, 'b'], ['Dumbbell Biceps Curl', 2, '10 reps', 30, 'c'], ['Dumbbell Lateral Raise', 2, '10 reps', 30, 'c'], ['Side Plank', 2, '30 seconds each side', 30]],
  'p3upper-b': [['Push-Up', 3, '8 reps', 90, 'a'], ['Lat Pulldown', 3, '8 reps', 90, 'a'], ['Seated Dumbbell Overhead Press', 3, '8 reps', 90, 'b'], ['Dumbbell Chest Fly', 2, '10 reps', 30, 'b'], ['Dumbbell Biceps Curl', 2, '10 reps', 30, 'c'], ['Dumbbell Lateral Raise', 2, '10 reps', 30, 'c'], ['Pallof Press', 1, '6 reps each side', 30, 'd'], ['Side Plank', 1, '30 seconds each side', 30, 'd']],
  'p3lower-a': [['Barbell Back Squat', 3, '6 reps', 90], ['Romanian Deadlift', 2, '8 reps', 90, 'a'], ['Leg Curl', 1, '10 reps', 30, 'a'], ['Side Plank', 3, '30 seconds each side', 30]],
  'p3lower-b': [['Barbell Deadlift', 3, '6 reps', 90], ['Split Squat', 1, '10 reps each leg', 45, 'a'], ['Lateral Lunge', 1, '10 reps each leg', 45, 'a'], ['Dumbbell Sumo Squat', 1, '10 reps', 45], ['Side Plank', 3, '30 seconds each side', 30]],
  'p4upper-a': [['Dumbbell Bench Press', 3, '5 reps', 180], ['Seated Cable Row', 3, '5 reps', 180], ['Dumbbell Overhead Press', 3, '5 reps', 180], ['Dumbbell Chest Fly', 3, '8 reps', 30, 'a'], ['Dumbbell Biceps Curl', 3, '8 reps', 30, 'a'], ['Dumbbell Lateral Raise', 3, '8 reps', 30, 'a'], ['Side Plank', 3, '45 seconds each side', 30]],
  'p4upper-b': [['Push-Up', 3, '5 reps', 180], ['Lat Pulldown', 3, '5 reps', 180], ['Seated Dumbbell Overhead Press', 3, '5 reps', 180], ['Dumbbell Chest Fly', 3, '8 reps', 30, 'a'], ['Dumbbell Pullover', 3, '8 reps', 30, 'a'], ['Dumbbell Lateral Raise', 3, '8 reps', 30, 'a'], ['Pallof Press', 3, '5 reps each side', 30]],
  'p4lower-a': [['Barbell Back Squat', 3, '3 reps', 180], ['Romanian Deadlift', 2, '5 reps', 180, 'a'], ['Leg Curl', 2, '8 reps', 30, 'a'], ['Side Plank', 3, '45 seconds each side', 30]],
  'p4lower-b': [['Barbell Deadlift', 3, '3 reps', 180], ['Split Squat', 2, '5 reps each leg', 120, 'a'], ['Lateral Lunge', 1, '8 reps each leg', 45, 'a'], ['Dumbbell Sumo Squat', 1, '8 reps', 45], ['Side Plank', 3, '45 seconds each side', 30]],
  'p5upper-a': [['Dumbbell Bench Press', 3, '5 reps', 180, 'a'], ['Seated Cable Row', 3, '5 reps', 180, 'a'], ['Dumbbell Overhead Press', 3, '5 reps', 180, 'b'], ['Dumbbell Chest Fly', 2, '8 reps', 30, 'b'], ['Dumbbell Biceps Curl', 2, '8 reps', 30, 'c'], ['Dumbbell Lateral Raise', 2, '8 reps', 30, 'c'], ['Side Plank', 3, '30 seconds each side', 30]],
  'p5upper-b': [['Push-Up', 3, '5 reps', 180, 'a'], ['Lat Pulldown', 3, '5 reps', 180, 'a'], ['Seated Dumbbell Overhead Press', 3, '5 reps', 180, 'b'], ['Dumbbell Chest Fly', 2, '8 reps', 30, 'b'], ['Dumbbell Pullover', 2, '8 reps', 30, 'c'], ['Dumbbell Lateral Raise', 2, '8 reps', 30, 'c'], ['Pallof Press', 3, '5 reps each side', 30]],
  'p5lower-a': [['Kettlebell Swing', 2, '5 reps', 120, 'a'], ['Barbell Back Squat', 3, '3 reps', 180, 'a'], ['Leg Curl', 1, '8 reps', 30, 'b'], ['Side Plank', 3, '30 seconds each side', 30, 'b']],
  'p5lower-b': [['Kettlebell Swing', 2, '5 reps', 120, 'a'], ['Split Squat', 2, '5 reps each leg', 120, 'a'], ['Lateral Lunge', 1, '8 reps each leg', 45, 'b'], ['Dumbbell Sumo Squat', 1, '8 reps', 45, 'b'], ['Side Plank', 3, '30 seconds each side', 30]],
  'track-block-1': [['Dumbbell Bench Press', 2, '12 reps', 45, 'a'], ['Seated Cable Row', 2, '12 reps', 45, 'a'], ['Dumbbell Chest Fly', 1, '12 reps', 45, 'b'], ['Dumbbell Biceps Curl', 1, '12 reps', 45, 'b']],
  'track-block-2': [['Dumbbell Overhead Press', 2, '12 reps', 45], ['Dumbbell Lateral Raise', 1, '12 reps', 45, 'b'], ['Lateral Lunge', 1, '8 reps each leg', 45, 'b'], ['Side Plank', 2, '15 seconds each side', 30, 'b'], ['Glute Bridge', 1, '12 reps', 30, 'b']],
  'track-block-1-p2': [['Dumbbell Bench Press', 3, '10 reps', 45, 'a'], ['Seated Cable Row', 3, '10 reps', 45, 'a'], ['Dumbbell Chest Fly', 1, '10 reps', 30, 'b'], ['Dumbbell Biceps Curl', 1, '10 reps', 30, 'b'], ['Barbell Back Squat', 2, '8 reps', 45]],
  'track-block-2-p2': [['Dumbbell Overhead Press', 3, '10 reps', 45], ['Dumbbell Lateral Raise', 1, '10 reps', 30, 'b'], ['Lateral Lunge', 1, '10 reps each leg', 45, 'b'], ['Side Plank', 2, '30 seconds each side', 30, 'b'], ['Glute Bridge', 2, '12 reps', 30, 'b']],
  'track-block-1-p3': [['Dumbbell Bench Press', 3, '8 reps', 90, 'a'], ['Seated Cable Row', 3, '10 reps', 90, 'a'], ['Dumbbell Chest Fly', 2, '10 reps', 30, 'b'], ['Dumbbell Biceps Curl', 2, '10 reps', 30, 'b']],
  'track-block-2-p3': [['Dumbbell Overhead Press', 3, '8 reps', 90], ['Dumbbell Lateral Raise', 2, '10 reps', 30, 'b'], ['Split Squat', 1, '10 reps each leg', 45, 'b'], ['Glute Bridge', 2, '12 reps', 30, 'b'], ['Side Plank', 2, '30 seconds each side', 30]],
  'core-balance-mobility': [['Pallof Press', 2, '8 reps each side', 30, 'a'], ['Side Plank', 2, '15 seconds each side', 30, 'a'], ['Glute Bridge', 2, '12 reps', 30]],
  'core-balance-mobility-light': [['Bird Dog', 1, '8 reps each side', 30, 'a'], ['Side Plank', 1, '15 seconds each side', 30, 'a']],
  'day1-first': [['Dumbbell Goblet Squat', 1, '12 reps', 60], ['Seated Cable Row', 1, '12 reps', 60], ['Dead Bug', 1, '8 reps', 30]],
};

// Push / Pull B partners and Phase 4-5 Longer sessions are new
// sessions cloned from their A partners, then dosed above. The old
// light Legs day is now the Legs B session in the rotation.
for (let phase = 1; phase <= 5; phase++) {
  for (const part of ['push', 'pull'] as const) {
    const base = WORKOUTS.find((w) => w.id === `p${phase}${part}`);
    if (base && !WORKOUTS.some((w) => w.id === `p${phase}${part}-b`)) {
      WORKOUTS.push({
        ...base,
        id: `p${phase}${part}-b`,
        title: `Phase ${phase} ${part === 'push' ? 'Push' : 'Pull'} B`,
        day: `${part === 'push' ? 'Push' : 'Pull'} B`,
        exercises: base.exercises.map((ex) => ({ ...ex })),
      });
    }
  }
  const legsLight = WORKOUTS.find((w) => w.id === `p${phase}legs-light`);
  if (legsLight) {
    legsLight.title = `Phase ${phase} Legs B`;
    legsLight.day = 'Legs B';
    legsLight.note = 'Legs B: the second Legs day of the week, different patterns from Legs A. Compound lifts first. Start with your movement warm-up. Each muscle rests 2 to 3 days before its next Legs day.';
  }
  const pushA = WORKOUTS.find((w) => w.id === `p${phase}push`);
  if (pushA) { pushA.title = `Phase ${phase} Push A`; pushA.day = 'Push A'; }
  const pullA = WORKOUTS.find((w) => w.id === `p${phase}pull`);
  if (pullA) { pullA.title = `Phase ${phase} Pull A`; pullA.day = 'Pull A'; }
  const legsA = WORKOUTS.find((w) => w.id === `p${phase}legs`);
  if (legsA) { legsA.title = `Phase ${phase} Legs A`; legsA.day = 'Legs A'; }
}
for (const phase of [4, 5]) {
  for (const suffix of ['', '-b']) {
    const base = WORKOUTS.find((w) => w.id === `p${phase}-60${suffix}`);
    if (base && !WORKOUTS.some((w) => w.id === `p${phase}-45${suffix}`)) {
      WORKOUTS.push({
        ...base,
        id: `p${phase}-45${suffix}`,
        title: `Phase ${phase} Longer Full-Body Workout${suffix ? ' B' : ''}`,
        day: suffix ? 'Day B' : 'Day A',
        exercises: base.exercises.map((ex) => ({ ...ex })),
      });
    }
  }
}

const PHASE_TEMPO_LABEL: Record<number, string> = { 1: '4/2/1', 2: '3/2/1', 3: '3/1/1', 4: '3/1/1', 5: '3/1/1' };

/** Minute tier a planned session is dosed to fit. */
export function workoutTierMinutes(w: Workout): number {
  if (w.id === 'day1-first') return 15;
  if (/-60(-b)?$/.test(w.id)) return 60;
  if (/-45(-b)?$/.test(w.id)) return 45;
  if (/upper|lower/.test(w.id)) return w.phase >= 4 ? 60 : 45;
  return 30;
}

const DOSE_SEED = new Map<string, Exercise>();
for (const w of WORKOUTS) for (const ex of w.exercises) if (!DOSE_SEED.has(ex.name)) DOSE_SEED.set(ex.name, ex);
for (const ex of CUSTOM_ONLY_EXERCISES) if (!DOSE_SEED.has(ex.name)) DOSE_SEED.set(ex.name, ex);
for (const w of [...WORKOUTS, CORE_BALANCE_WORKOUT, CORE_BALANCE_LIGHT_WORKOUT]) {
  const rows = TIME_FIT_DOSE[w.id];
  if (!rows) continue;
  w.exercises = rows.map(([name, sets, reps, restSec, superset]) => {
    const found = DOSE_SEED.get(name);
    if (!found) throw new Error(`Time-fit dose exercise not found: ${name}`);
    return {
      ...found,
      sets,
      reps,
      restSec,
      superset,
      tempo: name === 'Kettlebell Swing' ? '1/0/1' : PHASE_TEMPO_LABEL[w.phase] || found.tempo,
    };
  });
  const tier = workoutTierMinutes(w);
  w.minutes = estimatedWorkoutMinutes(w, {
    correctiveMinutes: correctiveCapForPick(tier),
    sessionMinutes: tier,
  });
}


// Canonical session order for every planned workout and core day, so
// the list, the player, and verification all read the same order.
for (const w of [...WORKOUTS, CORE_BALANCE_WORKOUT, CORE_BALANCE_LIGHT_WORKOUT]) {
  w.exercises = sortExercisesByOrder(w.exercises);
}


// ------------------------------------------------- MUSCLE MAP + VOLUME
// Primary muscle for every move in the app, by exercise name. One muscle
// per move, so the weekly volume table never double-counts a set. Used
// for the Workouts search filter and the per-muscle weekly sets table.
export type MuscleGroup = 'chest' | 'back' | 'shoulders' | 'legs' | 'core';
export type FilterGroup = 'push' | 'pull' | 'legs' | 'core';

export const EXERCISE_MUSCLE: Record<string, MuscleGroup> = {
  'Dumbbell Bench Press': 'chest',
  'Push-Up': 'chest',
  'Incline Push-Up': 'chest',
  'Standing Side Arm Raise': 'shoulders',
  'Dumbbell Overhead Press': 'shoulders',
  'Lat Pulldown': 'back',
  'Seated Cable Row': 'back',
  'Single-Arm Dumbbell Row': 'back',
  'Dumbbell Goblet Squat': 'legs',
  'Barbell Back Squat': 'legs',
  'Romanian Deadlift': 'legs',
  'Barbell Deadlift': 'legs',
  'Split Squat': 'legs',
  'Step-Up': 'legs',
  'Single-Leg Romanian Deadlift': 'legs',
  'Glute Bridge': 'legs',
  'Plank': 'core',
  'Dead Bug': 'core',
  'Bird Dog': 'core',
  'Side Plank': 'core',
  'Pallof Press': 'core',
  // Custom-only moves (see CUSTOM_ONLY_EXERCISES). The app tracks five
  // muscle groups and has no arms group, so curls count toward back and
  // triceps work toward shoulders, the push and pull groups they assist.
  'Barbell Bench Press': 'chest',
  'Incline Dumbbell Bench Press': 'chest',
  'Dumbbell Chest Fly': 'chest',
  'Dumbbell Floor Press': 'chest',
  'Barbell Row': 'back',
  'Pull-Up': 'back',
  'Suspension Row': 'back',
  'Resistance Band Row': 'back',
  'Two-Arm Dumbbell Row': 'back',
  'Doorframe Row': 'back',
  'Towel Row': 'back',
  'Dumbbell Pullover': 'back',
  'Barbell Overhead Press': 'shoulders',
  'Dumbbell Lateral Raise': 'shoulders',
  'Dumbbell Shrug': 'shoulders',
  'Seated Dumbbell Overhead Press': 'shoulders',
  'Leg Press': 'legs',
  'Leg Curl': 'legs',
  'Standing Hamstring Curl': 'legs',
  'Standing March': 'core',
  'Leg Extension': 'legs',
  'Walking Lunge': 'legs',
  'Hip Thrust': 'legs',
  'Standing Calf Raise': 'legs',
  'Kettlebell Swing': 'legs',
  'Lateral Lunge': 'legs',
  'Pike Push-Up': 'shoulders',
  'Standing Trunk Rotation': 'core',
  'Bodyweight Squat': 'legs',
  'Dumbbell Lunge': 'legs',
  'Dumbbell Sumo Squat': 'legs',
  'Dumbbell Biceps Curl': 'back',
  'Dumbbell Hammer Curl': 'back',
  'Towel Biceps Curl': 'back',
  'Dumbbell Triceps Extension': 'shoulders',
  'Cable Triceps Pushdown': 'shoulders',
  'Crunch': 'core',
  'Leg Raise': 'core',
  'Russian Twist': 'core',
  "Farmer's Carry": 'core',
};

/** Search filter group for a move: push is chest and shoulders, pull is back. */
export function filterGroupForExercise(name: string): FilterGroup {
  const m = EXERCISE_MUSCLE[name];
  if (m === 'chest' || m === 'shoulders') return 'push';
  if (m === 'back') return 'pull';
  if (m === 'legs') return 'legs';
  return 'core';
}

// ------------------------------------------------- CUSTOM WORKOUTS
// A workout the client did on their own, not from the plan (Derek,
// Nov 25, 2026). They pick the moves they did from the moves already
// in the app, and log weight, sets, reps, and rest for each one. No
// new moves, nothing new to film. The entry is stored as a normal
// workout log entry with workoutId 'custom-workout' and title
// 'My workout', plus the filter groups it hit, so volume, streaks,
// and the split rotation all read it the same as a planned workout.
export const CUSTOM_WORKOUT_ID = 'custom-workout';
export const CUSTOM_WORKOUT_TITLE = 'My workout';

/** Every move in the app, once each, by first appearance in the
 * planned workouts (full-body, Push / Pull / Legs, Upper / Lower),
 * plus the custom-only moves for the custom workout log.
 * Reference tracks reuse the same moves, so they add nothing new.
 * The Core, Balance and Mobility day adds Plank, Bird Dog, Dead Bug,
 * Glute Bridge, and Side Plank, all already in the planned workouts. */
export const ALL_EXERCISES: Exercise[] = (() => {
  const seen = new Set<string>();
  const out: Exercise[] = [];
  for (const w of WORKOUTS) {
    for (const ex of w.exercises) {
      if (seen.has(ex.id)) continue;
      seen.add(ex.id);
      out.push(ex);
    }
  }
  for (const ex of CUSTOM_ONLY_EXERCISES) {
    if (seen.has(ex.id)) continue;
    seen.add(ex.id);
    out.push(ex);
  }
  return [...out].sort((a, b) => a.name.localeCompare(b.name));
})();

export const EXERCISE_BY_ID: Map<string, Exercise> = new Map(
  ALL_EXERCISES.map((ex) => [ex.id, ex]),
);

/** Filter groups a custom log hit, most sets first. A group counts
 * when at least one logged move in it has sets. Used for the split
 * rotation: a custom legs day must not be followed by another legs
 * day, and a custom push day must not be followed by push again. */
export function customGroupsForLog(
  log: Record<string, { s?: string | number } | undefined> | undefined,
): FilterGroup[] {
  const setsByGroup: Record<FilterGroup, number> = { push: 0, pull: 0, legs: 0, core: 0 };
  for (const [exId, entry] of Object.entries(log || {})) {
    const sets = Number(entry?.s) || 0;
    if (sets <= 0) continue;
    const ex = EXERCISE_BY_ID.get(exId);
    if (!ex) continue;
    setsByGroup[filterGroupForExercise(ex.name)] += sets;
  }
  return (Object.keys(setsByGroup) as FilterGroup[])
    .filter((g) => setsByGroup[g] > 0)
    .sort((a, b) => setsByGroup[b] - setsByGroup[a]);
}

/** The split group a filter group maps to, for the client's style.
 * Push / Pull / Legs keeps push, pull, and legs apart. Upper / Lower
 * folds push and pull into upper, legs into lower. Core on its own
 * never blocks a strength day, so it maps to 'short', which no
 * planned split day in Push / Pull / Legs or Upper / Lower uses. */
export function splitGroupForFilterGroup(
  group: FilterGroup,
  style: 'full-body' | 'ppl' | 'short' | 'upper-lower',
): 'push' | 'pull' | 'legs' | 'short' | 'full' | 'upper' | 'lower' {
  if (style === 'upper-lower') {
    if (group === 'legs') return 'lower';
    if (group === 'core') return 'short';
    return 'upper';
  }
  if (group === 'core') return 'short';
  return group;
}

/** Weekly sets target range per muscle, by phase. Same ranges as
 * PHASE_WEEKLY_SETS, as numbers so the volume table can compare. */
export const PHASE_VOLUME_RANGE: Record<number, [number, number]> = {
  1: [6, 10],
  2: [8, 12],
  3: [10, 15],
  4: [12, 18],
  5: [10, 15],
};

export const VOLUME_MUSCLES: { id: MuscleGroup; label: string }[] = [
  { id: 'chest', label: 'Chest' },
  { id: 'back', label: 'Back' },
  { id: 'shoulders', label: 'Shoulders' },
  { id: 'legs', label: 'Legs' },
  { id: 'core', label: 'Core' },
];

/** Sets per muscle per week, from the workouts in the client's current
 * split. Counts each exercise once, under its primary muscle. Legs run
 * high on purpose: squats, hinges, and single-leg moves all count
 * toward legs, so being over the range on legs is normal. With a class
 * id, the sets are the class-adjusted sets the player actually uses
 * (applyClassFocus, same as the workout player), so the table shows
 * the volume the client really does, not the base volume. */
export function weeklyVolumeForSplit(split: { days: SplitDay[] }, workouts: Workout[], classId?: string): Record<MuscleGroup, number> {
  const out: Record<MuscleGroup, number> = { chest: 0, back: 0, shoulders: 0, legs: 0, core: 0 };
  const byId = new Map(workouts.map((w) => [w.id, w]));
  for (const day of split.days) {
    const w = byId.get(day.workoutId);
    if (!w) continue;
    const exercises = classId ? applyClassFocusToSession(w.exercises, classId, w.phase, workoutTierMinutes(w)) : w.exercises;
    for (const ex of exercises) {
      const m = EXERCISE_MUSCLE[ex.name];
      if (m) out[m] += ex.sets;
    }
  }
  return out;
}

// ------------------------------------------------- LEGS PATTERN COUNTING
// Legs count as one muscle group against the phase weekly range:
// squat, hinge, and single-leg patterns rotate across the week and
// add up to the legs total (Dec 19, 2026 time fit; judging each
// pattern against the full range cannot fit any 30, 45, or 60
// minute pick at the honest time model). The pattern split below
// is shown so no pattern goes missing, not judged as its own
// muscle. A move with no sub-bucket (standing calf raise) counts
// toward legs in weeklyVolumeForSplit above.
export type LegSubgroup = 'squat' | 'hinge' | 'single-leg';

export const LEG_SUBGROUP: Record<string, LegSubgroup> = {
  'Dumbbell Goblet Squat': 'squat',
  'Barbell Back Squat': 'squat',
  'Leg Press': 'squat',
  'Leg Extension': 'squat',
  'Bodyweight Squat': 'squat',
  'Dumbbell Sumo Squat': 'squat',
  'Romanian Deadlift': 'hinge',
  'Barbell Deadlift': 'hinge',
  'Glute Bridge': 'hinge',
  'Hip Thrust': 'hinge',
  'Leg Curl': 'hinge',
  'Kettlebell Swing': 'hinge',
  'Split Squat': 'single-leg',
  'Step-Up': 'single-leg',
  'Single-Leg Romanian Deadlift': 'single-leg',
  'Walking Lunge': 'single-leg',
  'Lateral Lunge': 'single-leg',
  'Dumbbell Lunge': 'single-leg',
};

export const LEG_SUBGROUPS: { id: LegSubgroup; label: string }[] = [
  { id: 'squat', label: 'Squat' },
  { id: 'hinge', label: 'Hinge' },
  { id: 'single-leg', label: 'Single-leg' },
];

export interface WeeklyVolumeDetail {
  chest: number;
  back: number;
  shoulders: number;
  core: number;
  legs: number;
  squat: number;
  hinge: number;
  singleLeg: number;
}

/** Weekly sets per muscle, with legs split into squat, hinge, and
 * single-leg, from the workouts in the client's current split. With a
 * class id, the sets are the class-adjusted sets the player actually
 * uses, so the table matches what the client does. */
export function weeklyVolumeDetailForSplit(split: { days: SplitDay[] }, workouts: Workout[], classId?: string): WeeklyVolumeDetail {
  const base = weeklyVolumeForSplit(split, workouts, classId);
  const out: WeeklyVolumeDetail = { ...base, squat: 0, hinge: 0, singleLeg: 0 };
  const byId = new Map(workouts.map((w) => [w.id, w]));
  for (const day of split.days) {
    const w = byId.get(day.workoutId);
    if (!w) continue;
    const exercises = classId ? applyClassFocusToSession(w.exercises, classId, w.phase, workoutTierMinutes(w)) : w.exercises;
    for (const ex of exercises) {
      const sub = LEG_SUBGROUP[ex.name];
      if (sub === 'squat') out.squat += ex.sets;
      else if (sub === 'hinge') out.hinge += ex.sets;
      else if (sub === 'single-leg') out.singleLeg += ex.sets;
    }
  }
  return out;
}

// ------------------------------------------------- DAILY FOOD QUESTS
// One small rotating food quest a day, shown on Today when Nutrition is
// on. Skippable, no calorie counting, no tracking. Rotates by the day
// of the year, so every client sees the same quest on the same day.
export const FOOD_QUESTS: string[] = [
  'Add protein to breakfast',
  'Drink water with lunch',
  'Add a vegetable to dinner',
  'Eat a piece of fruit today',
  'Add protein to lunch',
  'Drink water before each meal',
  'Add a vegetable to lunch',
  'Eat until satisfied, about 80 percent full, at dinner',
  'Add protein to your afternoon snack',
  'Swap one sugary drink for water today',
  'Add a vegetable to breakfast',
  'Eat a handful of nuts or seeds today',
  'Add protein to dinner',
  'Drink a glass of water when you wake up',
];

export function foodQuestForDate(date: Date): string {
  const start = new Date(date.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((date.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
  return FOOD_QUESTS[dayOfYear % FOOD_QUESTS.length];
}

// ------------------------------------------------ REFERENCE TRACKS
// Adapted reference tracks, built from the moves already in the app.
// Neutral names only. No brand credit anywhere client-visible. Each
// track reuses existing exercises, so nothing new needs filming.
// High-volume is reduced volume only, for advanced clients. Performance
// stays locked behind Phase 5, like the Phase 5 workouts.

function trackEx(name: string, sets: number, reps: string, restSec: number): Exercise {
  const found = findExerciseByName(name);
  if (!found) throw new Error(`Reference track exercise not found: ${name}`);
  return { ...found, sets, reps, restSec };
}

export interface ReferenceTrack {
  id: string;
  name: string;
  blurb: string;
  minutes: number;
  /** Phase the track's loads belong to. A track with a phase is gated
   * exactly like a workout from that phase: the Strong and Advanced
   * Builder tracks need a clean approved Week 12 retest, and the
   * Performance track needs Phase 5. Tracks with no phase use the
   * client's current phase and are never phase-gated. */
  phase?: number;
  locked?: string;
  advancedOnly?: boolean;
  exercises: Exercise[];
}

export const REFERENCE_TRACKS: ReferenceTrack[] = [
  {
    id: 'track-over-40',
    name: 'Over-40 Track',
    blurb: 'Joint-friendly, slow and controlled. Good for beginners over 40.',
    minutes: 30,
    exercises: [
      trackEx('Dumbbell Goblet Squat', 2, '12 reps', 60),
      trackEx('Seated Cable Row', 2, '12 reps', 60),
      trackEx('Glute Bridge', 2, '12 reps', 30),
      trackEx('Bird Dog', 2, '8 reps each side', 30),
      trackEx('Plank', 2, '20 seconds', 30),
    ],
  },
  {
    id: 'track-muscle-builder',
    name: 'Muscle Builder Track',
    blurb: 'Heavier sets in the 6-to-12-rep range. For building muscle once form is solid.',
    minutes: 45,
    phase: 3,
    exercises: [
      trackEx('Barbell Back Squat', 4, '6 reps', 120),
      trackEx('Barbell Deadlift', 4, '6 reps', 120),
      trackEx('Dumbbell Bench Press', 3, '8 reps', 90),
      trackEx('Single-Arm Dumbbell Row', 3, '8 reps each arm', 45),
      trackEx('Plank', 3, '40 seconds', 30),
    ],
  },
  {
    id: 'track-high-volume',
    name: 'High-Volume Track',
    blurb: 'More sets than a usual session, trimmed from the full high-volume version. Advanced clients only. Stop if form slips.',
    minutes: 45,
    // Phase 3: the loads are 10-rep sets at Phase 3 weight, so a
    // Phase 1 beginner must not start it. The phase also gates it in
    // lockReason, like every other phased workout, and gives it the
    // Phase 3 rep label (6 to 12 reps) instead of the Phase 1 label.
    phase: 3,
    advancedOnly: true,
    exercises: [
      trackEx('Dumbbell Goblet Squat', 4, '10 reps', 45),
      trackEx('Dumbbell Bench Press', 4, '10 reps', 45),
      trackEx('Lat Pulldown', 4, '10 reps', 45),
      trackEx('Romanian Deadlift', 4, '10 reps', 45),
      trackEx('Step-Up', 3, '10 reps each leg', 45),
    ],
  },
  {
    id: 'track-primer',
    name: 'Primer Track',
    blurb: 'A short primer before the main workout. Light, easy, and quick.',
    minutes: 15,
    exercises: [
      trackEx('Glute Bridge', 2, '12 reps', 30),
      trackEx('Bird Dog', 2, '8 reps each side', 30),
      trackEx('Dead Bug', 2, '8 reps', 30),
      trackEx('Plank', 2, '20 seconds', 30),
    ],
  },
  {
    id: 'track-primer-pro',
    name: 'Primer Pro Track',
    blurb: 'A longer primer with more moves, for days when you have more time.',
    minutes: 20,
    exercises: [
      trackEx('Glute Bridge', 2, '15 reps', 30),
      trackEx('Bird Dog', 2, '8 reps each side', 30),
      trackEx('Dead Bug', 2, '8 reps', 30),
      trackEx('Split Squat', 2, '10 reps each leg', 45),
      trackEx('Side Plank', 2, '15 seconds each side', 30),
    ],
  },
  {
    id: 'track-suspension',
    name: 'Suspension Track',
    blurb: 'Uses a suspension trainer, straps that hang, plus one dumbbell row. No barbell.',
    minutes: 30,
    exercises: [
      trackEx('Split Squat', 2, '10 reps each leg', 45),
      trackEx('Push-Up', 2, '8 reps', 45),
      trackEx('Single-Arm Dumbbell Row', 2, '10 reps each arm', 45),
      trackEx('Plank', 2, '30 seconds', 30),
      trackEx('Glute Bridge', 2, '12 reps', 30),
    ],
  },
  {
    id: 'track-unilateral',
    name: 'Unilateral Track',
    blurb: 'One side at a time. Weaker side first, then match it on the stronger side.',
    minutes: 30,
    exercises: [
      trackEx('Single-Leg Romanian Deadlift', 2, '8 reps each leg', 60),
      trackEx('Single-Arm Dumbbell Row', 3, '10 reps each arm', 45),
      trackEx('Split Squat', 2, '10 reps each leg', 45),
      trackEx('Step-Up', 2, '10 reps each leg', 45),
      trackEx('Side Plank', 2, '15 seconds each side', 30),
    ],
  },
  {
    id: 'track-performance',
    name: 'Performance Track',
    blurb: 'Fast, explosive moves for power. Locked until Phase 5.',
    minutes: 50,
    phase: 5,
    locked: 'Locked until Phase 5. You need a clean form retest and Derek\'s approval in Coach.',
    exercises: [
      trackEx('Barbell Back Squat', 4, '3 reps', 240),
      trackEx('Barbell Deadlift', 4, '3 reps', 240),
      trackEx('Push-Up', 4, '5 reps', 180),
      trackEx('Step-Up', 4, '5 reps each leg', 180),
      trackEx('Single-Leg Romanian Deadlift', 3, '5 reps each leg', 120),
    ],
  },
  {
    id: 'track-advanced-builder',
    name: 'Advanced Builder Track',
    blurb: 'Heavier and longer than the Muscle Builder track. Advanced clients only, no failure sets.',
    minutes: 50,
    phase: 4,
    advancedOnly: true,
    exercises: [
      trackEx('Barbell Back Squat', 5, '3 reps', 240),
      trackEx('Barbell Deadlift', 5, '3 reps', 240),
      trackEx('Dumbbell Bench Press', 4, '5 reps', 180),
      trackEx('Dumbbell Overhead Press', 4, '5 reps', 180),
      trackEx('Lat Pulldown', 4, '5 reps', 120),
    ],
  },
  {
    id: 'track-strong',
    name: 'Strong Track',
    blurb: 'Heavy low-rep lifting for your strongest lifts. Only after Phase 3 and a clean Week 12 retest.',
    minutes: 50,
    phase: 4,
    exercises: [
      trackEx('Barbell Back Squat', 5, '3 reps', 240),
      trackEx('Barbell Deadlift', 5, '3 reps', 240),
      trackEx('Dumbbell Bench Press', 4, '5 reps', 180),
      trackEx('Seated Cable Row', 4, '5 reps', 120),
      trackEx('Plank', 3, '45 seconds', 60),
    ],
  },
];

// ---------------------------------------------------------- EQUIPMENT
// The Muse prototype had 14 equipment options. The assessment asks this
// question, and workouts swap out moves the user cannot do with what they
// have. "Gym full access" counts as having everything below it.


for (const t of REFERENCE_TRACKS) t.exercises = sortExercisesByOrder(t.exercises);

// Stated minutes are the estimate (audit item 3, time fit Dec 19,
// 2026). Every planned workout and core day carries the minutes its
// dose takes at the top of the rep range, with the full corrective
// cap for its tier counted inside the warm-up segment, so the label
// fits the tier even when corrective work uses the whole cap. The
// label is the estimate, rounded up, never the tier number itself.
// Reference tracks are optional extras: their dose is trimmed to
// fit 60 minutes with the corrective cap counted, accessories and
// core giving sets back first.
for (const w of [...WORKOUTS, CORE_BALANCE_WORKOUT, CORE_BALANCE_LIGHT_WORKOUT]) {
  const tier = workoutTierMinutes(w);
  w.minutes = estimatedWorkoutMinutes(w, {
    correctiveMinutes: correctiveCapForPick(tier),
    sessionMinutes: tier,
  });
}
for (const t of REFERENCE_TRACKS) {
  const phase = t.phase ?? 1;
  t.exercises = sortExercisesByOrder(fitExercisesToMinutes(t.exercises, phase, 60, correctiveCapForPick(60)));
  t.minutes = estimatedWorkoutMinutes(
    { id: t.id, title: t.name, phase, day: 'Reference track', minutes: 60, exercises: t.exercises },
    { correctiveMinutes: correctiveCapForPick(60), sessionMinutes: 60 },
  );
}
export const EQUIPMENT_OPTIONS: string[] = [
  'Bodyweight only',
  'Dumbbells',
  'Resistance bands',
  'Kettlebell',
  'Barbell',
  'Cable machine',
  'Bench',
  'Step platform',
  'Stability ball',
  'Foam roller',
  'Suspension trainer',
  'Pull-up bar',
  'Leg press machine',
  'Gym full access',
];

export const DEFAULT_EQUIPMENT: string[] = ['Bodyweight only', 'Dumbbells'];

export const EQUIPMENT_NOTES: Record<string, string> = {
  'Bodyweight only': 'No gear needed.',
  Dumbbells: 'Hand weights.',
  'Resistance bands': 'Stretchy bands.',
  Kettlebell: 'A handled weight.',
  Barbell: 'A long bar with plates.',
  'Cable machine': 'Pulley machine at a gym.',
  Bench: 'A flat workout bench.',
  'Step platform': 'A low step.',
  'Stability ball': 'A big exercise ball.',
  'Foam roller': 'For rolling tight muscles.',
  'Suspension trainer': 'Straps that hang, like TRX.',
  'Pull-up bar': 'A bar to hang from.',
  'Leg press machine': 'A gym machine for legs.',
  'Gym full access': 'You have everything.',
};

/** Equipment already saved, or the default for accounts made before this question existed. */
export function effectiveEquipment(equipment: string[] | undefined | null): string[] {
  return equipment && equipment.length > 0 ? equipment : [...DEFAULT_EQUIPMENT];
}

export function hasEquipment(equipment: string[] | undefined | null, need: string | null): boolean {
  if (!need) return true;
  const eff = effectiveEquipment(equipment);
  if (eff.includes('Gym full access')) return true;
  return eff.includes(need);
}

/** What a move needs, by exercise id. Bodyweight moves need nothing. */
export const EXERCISE_EQUIPMENT: Record<string, { need?: string; anyOf?: string[] }> = {
  'seated-cable-row': { need: 'Cable machine' },
  'lat-pulldown': { need: 'Cable machine' },
  'pallof-press': { anyOf: ['Cable machine', 'Resistance bands'] },
  'barbell-back-squat': { need: 'Barbell' },
  'barbell-deadlift': { need: 'Barbell' },
  'goblet-squat': { need: 'Dumbbells' },
  'dumbbell-goblet-squat': { need: 'Dumbbells' },
  'dumbbell-bench-press': { need: 'Dumbbells' },
  'overhead-press': { need: 'Dumbbells' },
  'romanian-deadlift': { need: 'Dumbbells' },
  'single-leg-rdl': { need: 'Dumbbells' },
  'single-arm-dumbbell-row': { need: 'Dumbbells' },
  'step-up': { need: 'Step platform' },
  // Custom-only moves. A move needs one piece of gear; where a move
  // needs two (a bench and dumbbells), the load is the gate and the
  // bench is assumed. Leg curl and leg extension need a gym machine
  // that is not in the equipment list, so only Gym full access sees them.
  'barbell-bench-press': { need: 'Barbell' },
  'incline-dumbbell-bench-press': { need: 'Dumbbells' },
  'dumbbell-chest-fly': { need: 'Dumbbells' },
  'dumbbell-floor-press': { need: 'Dumbbells' },
  'barbell-row': { need: 'Barbell' },
  'pull-up': { need: 'Pull-up bar' },
  'suspension-row': { need: 'Suspension trainer' },
  'resistance-band-row': { need: 'Resistance bands' },
  'two-arm-dumbbell-row': { need: 'Dumbbells' },
  'dumbbell-pullover': { need: 'Dumbbells' },
  'barbell-overhead-press': { need: 'Barbell' },
  'dumbbell-lateral-raise': { need: 'Dumbbells' },
  'dumbbell-shrug': { need: 'Dumbbells' },
  'seated-dumbbell-overhead-press': { need: 'Dumbbells' },
  'leg-press': { need: 'Leg press machine' },
  'leg-curl': { need: 'Gym full access' },
  'leg-extension': { need: 'Gym full access' },
  'hip-thrust': { need: 'Dumbbells' },
  'kettlebell-swing': { need: 'Kettlebell' },
  'dumbbell-lunge': { need: 'Dumbbells' },
  'dumbbell-sumo-squat': { need: 'Dumbbells' },
  'dumbbell-biceps-curl': { need: 'Dumbbells' },
  'dumbbell-hammer-curl': { need: 'Dumbbells' },
  'dumbbell-triceps-extension': { need: 'Dumbbells' },
  'cable-triceps-pushdown': { need: 'Cable machine' },
  'farmers-carry': { need: 'Dumbbells' },
};

/** Fallback moves, by exercise id, tried in order after the exercise's own swap field.
 * Back slots fall back to back moves only, never to core: band row
 * with bands, pull-up or suspension row with that gear, a dumbbell
 * row variant with dumbbells, and a doorframe or towel row with no
 * gear at all (Dec 19, 2026 audit, item 4). Two back slots in one
 * session resolve to two different rows, so back sets are never
 * halved or dumped into core. */
export const EXERCISE_FALLBACKS: Record<string, string[]> = {
  'seated-cable-row': ['Single-Arm Dumbbell Row', 'Two-Arm Dumbbell Row', 'Resistance Band Row', 'Suspension Row', 'Pull-Up', 'Doorframe Row', 'Towel Row'],
  'lat-pulldown': ['Pull-Up', 'Single-Arm Dumbbell Row', 'Two-Arm Dumbbell Row', 'Resistance Band Row', 'Suspension Row', 'Doorframe Row', 'Towel Row'],
  'pallof-press': ['Standing March', 'Side Plank', 'Standing Trunk Rotation', 'Bird Dog', 'Dead Bug'],
  'barbell-back-squat': ['Dumbbell Goblet Squat', 'Bodyweight Squat', 'Split Squat', 'Lateral Lunge', 'Walking Lunge', 'Glute Bridge'],
  'barbell-deadlift': ['Romanian Deadlift', 'Lateral Lunge', 'Split Squat', 'Walking Lunge', 'Bodyweight Squat', 'Glute Bridge'],
  'goblet-squat': ['Bodyweight Squat', 'Split Squat', 'Lateral Lunge', 'Glute Bridge'],
  'dumbbell-goblet-squat': ['Bodyweight Squat', 'Split Squat', 'Lateral Lunge', 'Glute Bridge'],
  'dumbbell-bench-press': ['Push-Up', 'Incline Push-Up', 'Dumbbell Floor Press', 'Pike Push-Up'],
  'overhead-press': ['Seated Dumbbell Overhead Press', 'Pike Push-Up', 'Dumbbell Lateral Raise', 'Standing Side Arm Raise', 'Push-Up'],
  'romanian-deadlift': ['Glute Bridge', 'Lateral Lunge', 'Split Squat', 'Walking Lunge', 'Bodyweight Squat', 'Standing Hamstring Curl'],
  'single-leg-rdl': ['Romanian Deadlift', 'Glute Bridge', 'Lateral Lunge', 'Split Squat', 'Walking Lunge', 'Bodyweight Squat', 'Standing Hamstring Curl', 'Standing March'],
  'single-arm-dumbbell-row': ['Two-Arm Dumbbell Row', 'Seated Cable Row', 'Resistance Band Row', 'Suspension Row', 'Pull-Up', 'Doorframe Row', 'Towel Row'],
  'step-up': ['Walking Lunge', 'Split Squat', 'Glute Bridge'],
  // Custom-only moves.
  'barbell-bench-press': ['Dumbbell Bench Press', 'Push-Up'],
  'incline-dumbbell-bench-press': ['Dumbbell Bench Press', 'Push-Up', 'Incline Push-Up'],
  'dumbbell-chest-fly': ['Incline Push-Up', 'Dumbbell Bench Press', 'Dumbbell Floor Press', 'Push-Up', 'Pike Push-Up'],
  'dumbbell-floor-press': ['Push-Up'],
  'barbell-row': ['Two-Arm Dumbbell Row', 'Single-Arm Dumbbell Row', 'Resistance Band Row', 'Suspension Row', 'Pull-Up', 'Doorframe Row', 'Towel Row'],
  'pull-up': ['Lat Pulldown', 'Resistance Band Row', 'Single-Arm Dumbbell Row', 'Two-Arm Dumbbell Row', 'Suspension Row', 'Doorframe Row', 'Towel Row'],
  'suspension-row': ['Seated Cable Row', 'Resistance Band Row', 'Single-Arm Dumbbell Row', 'Two-Arm Dumbbell Row', 'Pull-Up', 'Doorframe Row', 'Towel Row'],
  'resistance-band-row': ['Seated Cable Row', 'Single-Arm Dumbbell Row', 'Two-Arm Dumbbell Row', 'Suspension Row', 'Pull-Up', 'Doorframe Row', 'Towel Row'],
  'dumbbell-pullover': ['Seated Cable Row', 'Lat Pulldown', 'Resistance Band Row', 'Single-Arm Dumbbell Row', 'Two-Arm Dumbbell Row', 'Doorframe Row', 'Towel Row'],
  'two-arm-dumbbell-row': ['Single-Arm Dumbbell Row', 'Seated Cable Row', 'Resistance Band Row', 'Suspension Row', 'Pull-Up', 'Doorframe Row', 'Towel Row'],
  'doorframe-row': ['Towel Row', 'Resistance Band Row', 'Suspension Row', 'Pull-Up', 'Single-Arm Dumbbell Row', 'Two-Arm Dumbbell Row'],
  'towel-row': ['Doorframe Row', 'Resistance Band Row', 'Suspension Row', 'Pull-Up', 'Single-Arm Dumbbell Row', 'Two-Arm Dumbbell Row'],
  'barbell-overhead-press': ['Dumbbell Overhead Press', 'Push-Up'],
  'dumbbell-lateral-raise': ['Standing Side Arm Raise', 'Dumbbell Shrug', 'Pike Push-Up', 'Push-Up'],
  'dumbbell-shrug': ['Dumbbell Overhead Press', 'Push-Up'],
  'seated-dumbbell-overhead-press': ['Dumbbell Overhead Press', 'Push-Up', 'Pike Push-Up'],
  'leg-press': ['Dumbbell Goblet Squat', 'Split Squat', 'Glute Bridge', 'Lateral Lunge', 'Bodyweight Squat'],
  'leg-curl': ['Standing Hamstring Curl', 'Hip Thrust', 'Lateral Lunge', 'Romanian Deadlift', 'Glute Bridge', 'Split Squat', 'Bodyweight Squat', 'Walking Lunge', 'Step-Up', 'Bird Dog'],
  'leg-extension': ['Dumbbell Goblet Squat', 'Split Squat', 'Glute Bridge'],
  'walking-lunge': ['Split Squat', 'Glute Bridge'],
  'hip-thrust': ['Glute Bridge', 'Lateral Lunge', 'Romanian Deadlift'],
  'standing-calf-raise': ['Glute Bridge'],
  'kettlebell-swing': ['Glute Bridge', 'Hip Thrust', 'Romanian Deadlift', 'Lateral Lunge', 'Split Squat', 'Walking Lunge', 'Bodyweight Squat'],
  'bodyweight-squat': ['Dumbbell Goblet Squat', 'Split Squat'],
  'dumbbell-lunge': ['Split Squat', 'Glute Bridge'],
  'dumbbell-sumo-squat': ['Dumbbell Goblet Squat', 'Bodyweight Squat', 'Split Squat', 'Lateral Lunge', 'Glute Bridge'],
  'dumbbell-biceps-curl': ['Towel Biceps Curl', 'Dumbbell Hammer Curl', 'Single-Arm Dumbbell Row', 'Two-Arm Dumbbell Row', 'Resistance Band Row', 'Doorframe Row', 'Towel Row'],
  'dumbbell-hammer-curl': ['Towel Biceps Curl', 'Dumbbell Biceps Curl', 'Single-Arm Dumbbell Row', 'Two-Arm Dumbbell Row', 'Resistance Band Row', 'Doorframe Row', 'Towel Row'],
  'dumbbell-triceps-extension': ['Push-Up', 'Dead Bug'],
  'cable-triceps-pushdown': ['Push-Up', 'Dead Bug'],
  'crunch': ['Plank', 'Dead Bug'],
  'leg-raise': ['Dead Bug', 'Plank'],
  'russian-twist': ['Side Plank', 'Pallof Press', 'Bird Dog', 'Dead Bug'],
  'farmers-carry': ['Plank', 'Dead Bug'],
  'lateral-lunge': ['Split Squat', 'Side Plank', 'Glute Bridge'],
  'pike-push-up': ['Push-Up', 'Incline Push-Up', 'Dumbbell Lateral Raise', 'Standing Side Arm Raise'],
  'incline-push-up': ['Push-Up', 'Pike Push-Up'],
  'towel-biceps-curl': ['Dumbbell Biceps Curl', 'Doorframe Row', 'Towel Row'],
  'standing-march': ['Side Plank', 'Bird Dog', 'Dead Bug'],
  'standing-hamstring-curl': ['Glute Bridge', 'Romanian Deadlift', 'Lateral Lunge'],
  'standing-side-arm-raise': ['Dumbbell Lateral Raise', 'Pike Push-Up'],
  'standing-trunk-rotation': ['Side Plank', 'Pallof Press', 'Bird Dog', 'Dead Bug'],
  'glute-bridge': ['Lateral Lunge', 'Romanian Deadlift', 'Split Squat', 'Walking Lunge', 'Bodyweight Squat', 'Step-Up', 'Hip Thrust'],
  'bird-dog': ['Side Plank', 'Pallof Press', 'Standing Trunk Rotation', 'Dead Bug'],
  'dead-bug': ['Side Plank', 'Pallof Press', 'Bird Dog', 'Standing Trunk Rotation'],
  // Standing core options last, for floor-transfer flags where the
  // lunge and lateral raise are already in the session.
  'side-plank': ['Lateral Lunge', 'Dumbbell Lateral Raise', 'Dead Bug', 'Pallof Press', 'Standing March'],
};

export function exerciseNeeds(ex: Exercise): string | null {
  const gate = EXERCISE_EQUIPMENT[ex.id];
  if (!gate) return null;
  if (gate.anyOf) return gate.anyOf.join(' or ');
  return gate.need ?? null;
}

export function exerciseNeedsMet(ex: Exercise, equipment: string[] | undefined | null): boolean {
  const gate = EXERCISE_EQUIPMENT[ex.id];
  if (!gate) return true;
  const eff = effectiveEquipment(equipment);
  if (eff.includes('Gym full access')) return true;
  if (gate.anyOf) return gate.anyOf.some((n) => eff.includes(n));
  return eff.includes(gate.need ?? '');
}

export function findExerciseByName(name: string): Exercise | undefined {
  const want = name.trim().toLowerCase();
  for (const w of WORKOUTS) {
    const found = w.exercises.find((x) => x.name.trim().toLowerCase() === want);
    if (found) return found;
  }
  const custom = CUSTOM_ONLY_EXERCISES.find((x) => x.name.trim().toLowerCase() === want);
  if (custom) return custom;
  return undefined;
}

export interface ResolvedExercise {
  exercise: Exercise;
  swappedFrom: string | null;
  missingEquipment: string | null;
  unavailable: boolean;
}

/** Swap phrases that name a variation, not a move in the app. "Trap
 * bar deadlift", "Push-up on a bench", and the rest never matched a
 * move name, so auto-swap silently fell through to the fallback list
 * while the player still printed the phrase as text. Each phrase maps
 * to the real move it means, so the swap resolves and the player
 * prints a move the client can actually do. */
export const SWAP_ALIASES: Record<string, string> = {
  'trap bar deadlift': 'Romanian Deadlift',
  'push-up on a bench': 'Push-Up',
  'push-up on a wall': 'Push-Up',
  'romanian deadlift with two legs': 'Romanian Deadlift',
  'plank on knees': 'Plank',
  'hip thrust with a dumbbell': 'Glute Bridge',
  'hip thrust with a dumbbell on your lap': 'Glute Bridge',
  'bodyweight squat to a chair': 'Bodyweight Squat',
};

/** Canonical move name for a swap phrase, or null when the phrase is
 * already a real move name (or nothing like one). */
export function resolveSwapName(name: string): string | null {
  return SWAP_ALIASES[name.trim().toLowerCase()] ?? null;
}

/**
 * Swap a move the user cannot do for one they can, keeping the original
 * sets, reps, rest, and tempo. Tries the move's own swap field first, then
 * its fallback list. If nothing the user owns works, the original is kept
 * and marked unavailable so the UI can show the easier version instead.
 */
export function resolveExercise(
  ex: Exercise,
  equipment: string[] | undefined | null,
  healthFlags: string[] = [],
): ResolvedExercise {
  const contraReason = exerciseContraindicationReason(ex.name, healthFlags);
  if (!contraReason && exerciseNeedsMet(ex, equipment)) {
    return { exercise: ex, swappedFrom: null, missingEquipment: null, unavailable: false };
  }
  const missing = contraReason ? `contraindication: ${contraReason}` : exerciseNeeds(ex);
  const candidates: string[] = [];
  if (ex.swap) candidates.push(resolveSwapName(ex.swap) ?? ex.swap);
  candidates.push(...(EXERCISE_FALLBACKS[ex.id] ?? []));
  for (const name of candidates) {
    const candidate = findExerciseByName(name);
    if (!candidate) continue;
    if (!exerciseNeedsMet(candidate, equipment)) continue;
    if (exerciseContraindicationReason(candidate.name, healthFlags)) continue;
    return {
      exercise: { ...candidate, sets: ex.sets, reps: repsForSwap(ex, candidate), restSec: ex.restSec, tempo: ex.tempo ?? candidate.tempo, superset: ex.superset },
      swappedFrom: ex.name,
      missingEquipment: missing,
      unavailable: false,
    };
  }
  return { exercise: ex, swappedFrom: null, missingEquipment: missing, unavailable: true };
}

// ---------------------------------------------------------- CES TEMPLATES
// Corrective structure for each impairment, in plain words: Inhibit
// (calm a tight muscle down, foam roll, hold 30-60 seconds), Lengthen
// (stretch it, 30 seconds), Activation (wake up the muscles that should
// do the work, 1-2 sets of 10-15 reps, tempo 4/2/1, 30 seconds rest),
// Integration (put it together in a full move). Tempo 4/2/1 means lower
// for 4 seconds, pause for 2, lift for 1.
export const CES_STEP_GLOSSES: { step: string; gloss: string }[] = [
  { step: 'Inhibit', gloss: 'Calm a tight muscle down first, usually with a foam roller.' },
  { step: 'Lengthen', gloss: 'Stretch that same muscle after rolling it.' },
  { step: 'Activation', gloss: 'Wake up the muscles that should be doing the work, with light, controlled reps.' },
  { step: 'Integration', gloss: 'Put it together in a full move, like a squat, with the new pattern.' },
];

// Corrective structure for each impairment: Inhibit (SMR, hold 30-60
// seconds), Lengthen (static stretch, 30 seconds), Activation (1-2 sets of
// 10-15 reps, tempo 4/2/1, 30 seconds rest), Integration.

export const CES_TEMPLATES: CesTemplate[] = [
  {
    id: 'feet-turn-out',
    name: 'Feet Turn Out',
    plainName: 'Feet that point outward when you squat or walk',
    inhibit: 'Foam roll the calves and the outside of the lower leg (peroneals). Hold tender spots for 30-60 seconds.',
    lengthen: 'Calf stretch against a wall, knee straight then knee bent. Hold 30 seconds each side.',
    activation: 'Side-lying hip abduction. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Squat with feet straight ahead, knees tracking over the second toe.',
    progression: [
      'Add a light resistance band around the knees during the squat.',
      'Move from a chair squat to a free goblet squat with feet straight.',
      'Check foot position in a mirror on every warm-up set.',
    ],
  },
  {
    id: 'heel-rise',
    name: 'Heel Rise',
    plainName: 'Heels lift off the floor when you squat',
    inhibit: 'Foam roll the calves and the soles of the feet. Hold tender spots for 30-60 seconds.',
    lengthen: 'Calf stretch against a wall, knee straight then knee bent. Hold 30 seconds each side.',
    activation: 'Toe lifts against a wall (anterior tibialis, the muscle on the front of the shin): back to the wall, heels on the floor, lift your toes toward your shins. Then glute bridges. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Squat to a box with heels glued to the floor.',
    progression: [
      'Lower the box height a little each week while heels stay down.',
      'Add a light goblet squat once heels stay down on a bodyweight squat.',
      'Practice ankle mobility daily, 2 minutes per side.',
    ],
  },
  {
    id: 'overpronation',
    name: 'Overpronation',
    plainName: 'Arches collapse inward when you stand or squat',
    inhibit: 'Foam roll the calves and the soles of the feet. Hold tender spots for 30-60 seconds.',
    lengthen: 'Calf stretch against a wall, knee straight then knee bent. Hold 30 seconds each side.',
    activation: 'Short foot exercise, scrunch the arch up without curling the toes. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Squat with weight spread across the whole foot, big toe pressing down.',
    progression: [
      'Hold the arch lift for 5 seconds per rep.',
      'Add the arch hold to a bodyweight squat.',
      'Practice barefoot balance on one foot, 30 seconds per side.',
    ],
  },
  {
    id: 'knee-dominance',
    name: 'Knee Dominance',
    plainName: 'Knees do most of the work and hips barely move',
    inhibit: 'Foam roll the quadriceps and the hip flexors. Hold tender spots for 30-60 seconds.',
    lengthen: 'Kneeling hip flexor stretch. Hold 30 seconds each side.',
    activation: 'Glute bridge with a 2-second hold at the top. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Hip hinge pattern first, then squat, so the hips share the work.',
    progression: [
      'Move from glute bridge to Romanian deadlift with light dumbbells.',
      'Add a hip hinge to every warm-up.',
      'Film one squat set a week and check that hips move back first.',
    ],
  },
  {
    id: 'knee-valgus',
    name: 'Knee Valgus',
    plainName: 'Knees cave inward when you squat',
    inhibit: 'Foam roll the inner thighs (adductors) and the calves. Hold tender spots for 30-60 seconds.',
    lengthen: 'Inner thigh stretch, seated wide legs leaning forward. Hold 30 seconds.',
    activation: 'Side-lying hip abduction and clamshells. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Squat with a light band around the knees, pressing out gently against it.',
    progression: [
      'Move from banded bodyweight squats to banded goblet squats.',
      'Add single-leg work like step-ups once knees track straight.',
      'Check knee tracking in a mirror on every squat set.',
    ],
  },
  {
    id: 'knee-varus',
    name: 'Knee Varus',
    plainName: 'Knees bow outward when you squat',
    inhibit: 'Foam roll the outer thighs (IT band area) and the calves. Hold tender spots for 30-60 seconds.',
    lengthen: 'Outer hip stretch, figure-four lying down. Hold 30 seconds each side.',
    activation: 'Inner thigh squeeze with a ball between the knees. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Squat with knees tracking straight over the second toe, no bowing out.',
    progression: [
      'Add the ball squeeze to a wall sit.',
      'Move from bodyweight squats to goblet squats with straight knee tracking.',
      'Check knee position from the front in a mirror each session.',
    ],
  },
  {
    id: 'asymmetric-weight-shift',
    name: 'Asymmetric Weight Shift',
    plainName: 'You lean to one side when you squat',
    inhibit: 'Foam roll the calves, hip flexors, and outer hips on the side you lean toward. Hold tender spots for 30-60 seconds.',
    lengthen: 'Hip flexor stretch and calf stretch on the tighter side. Hold 30 seconds each side.',
    activation: 'Single-leg glute bridge on the weaker side. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Squat with even weight across both feet, using a mirror to check level hips.',
    progression: [
      'Add an extra set on the weaker side only.',
      'Move to split squats with even weight on both legs.',
      'Film one squat set a week and compare hip height left and right.',
    ],
  },
  {
    id: 'excessive-anterior-pelvic-tilt',
    name: 'Excessive Anterior Pelvic Tilt',
    plainName: 'Low back arches too much and belly pushes forward',
    inhibit: 'Foam roll the hip flexors and the low back muscles (beside the spine, never on it). Hold tender spots for 30-60 seconds.',
    lengthen: 'Kneeling hip flexor stretch. Hold 30 seconds each side.',
    activation: 'Dead bug with low back pressed to the floor. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Squat and hinge with ribs down and pelvis level.',
    progression: [
      'Add a plank with a posterior pelvic tilt, ribs down.',
      'Move to goblet squats with a level pelvis.',
      'Practice standing tall with ribs down for 2 minutes a day.',
    ],
  },
  {
    id: 'excessive-forward-trunk-lean',
    name: 'Excessive Forward Trunk Lean',
    plainName: 'Chest falls forward too far when you squat',
    inhibit: 'Foam roll the calves, hip flexors, and chest. Hold tender spots for 30-60 seconds.',
    lengthen: 'Calf stretch and doorway chest stretch. Hold 30 seconds each.',
    activation: 'Glute bridge with a 2-second hold at the top. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Squat to a box, chest tall, eyes forward.',
    progression: [
      'Lower the box height as the chest stays tall.',
      'Add a goblet squat with a light weight and a tall chest.',
      'Film one squat set a week and check trunk angle.',
    ],
  },
  {
    id: 'excessive-posterior-pelvic-tilt',
    name: 'Excessive Posterior Pelvic Tilt',
    plainName: 'Low back rounds and tucks under at the bottom of a squat',
    inhibit: 'Foam roll the hamstrings and glutes. Hold tender spots for 30-60 seconds.',
    lengthen: 'Seated hamstring stretch, back straight. Hold 30 seconds each side.',
    activation: 'Glute bridge with a 2-second hold at the top. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Squat only as deep as you can keep a flat low back.',
    progression: [
      'Add depth one inch at a time as the back stays flat.',
      'Add ankle mobility work if depth is limited by stiff ankles.',
      'Film one squat set a week and check the low back at the bottom.',
    ],
  },
  {
    id: 'arms-fall-forward',
    name: 'Arms Fall Forward',
    plainName: 'Arms drift forward when you raise them overhead',
    inhibit: 'Foam roll the chest and the lats. Hold tender spots for 30-60 seconds.',
    lengthen: 'Doorway chest stretch and lat stretch on a bench. Hold 30 seconds each.',
    activation: 'Prone Y raise, thumbs up, slow and light. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Overhead press with ribs down and arms in line with the ears.',
    progression: [
      'Add a light band to the Y raise.',
      'Move to a seated dumbbell overhead press with full range.',
      'Check arm position in a mirror on every press set.',
    ],
  },
  {
    id: 'scapular-winging',
    name: 'Scapular Winging',
    plainName: 'Shoulder blades stick out from the ribs',
    inhibit: 'Foam roll the chest and the lats. Hold tender spots for 30-60 seconds.',
    lengthen: 'Doorway chest stretch. Hold 30 seconds each side.',
    activation: 'Serratus wall slide, push the wall away as arms rise. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Push-up with shoulder blades wrapping the ribs at the top.',
    progression: [
      'Move from wall slides to floor slides on a towel.',
      'Add a push-up plus, pushing the floor away at the top.',
      'Check shoulder blades in a mirror during rows and presses.',
    ],
  },
  {
    id: 'shoulder-elevation-forward-head',
    name: 'Shoulder Elevation With Forward Head Posture',
    plainName: 'Shoulders shrug up and head sits forward',
    inhibit: 'Foam roll the upper traps and the chest. Hold tender spots for 30-60 seconds.',
    lengthen: 'Upper trap stretch, ear to shoulder, and doorway chest stretch. Hold 30 seconds each.',
    activation: 'Chin tucks and scapular depression, shoulders down and back. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Row and press with shoulders down, head stacked over the spine.',
    progression: [
      'Hold the chin tuck for 5 seconds per rep.',
      'Add rows with a focus on shoulders staying down.',
      'Set a daily reminder to check posture at your desk or in the car.',
    ],
  },
  {
    id: 'shoulder-elevation-no-forward-head',
    name: 'Shoulder Elevation Without Forward Head Posture',
    plainName: 'Shoulders shrug up, head position is fine',
    inhibit: 'Foam roll the upper traps and the lats. Hold tender spots for 30-60 seconds.',
    lengthen: 'Upper trap stretch, ear to shoulder. Hold 30 seconds each side.',
    activation: 'Scapular depression, pull shoulders down and hold. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Lat pulldown and rows with shoulders down and away from the ears.',
    progression: [
      'Hold the depression for 5 seconds per rep.',
      'Add a light lat pulldown with shoulders staying down.',
      'Check shoulder height in a mirror on every pull set.',
    ],
  },
  {
    id: 'elbow-flexion',
    name: 'Elbow Flexion',
    plainName: 'Elbows stay bent when arms should hang straight',
    inhibit: 'Foam roll the biceps and forearms. Hold tender spots for 30-60 seconds.',
    lengthen: 'Biceps stretch on a wall, arm straight, palm up. Hold 30 seconds each side.',
    activation: 'Triceps pushdown with a full straighten at the bottom. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Rows and pulldowns with arms fully straight at the start of each rep.',
    progression: [
      'Add a slow 4-second lower on the pushdown.',
      'Move to full-range rows with straight arms at the start.',
      'Check elbow position in a mirror on every pull set.',
    ],
  },
  {
    id: 'non-neutral-wrist',
    name: 'Non-Neutral Wrist',
    plainName: 'Wrists bend back or flop during pressing',
    inhibit: 'Foam roll the forearms. Hold tender spots for 30-60 seconds.',
    lengthen: 'Wrist flexor stretch, palm up, gentle pull. Hold 30 seconds each side.',
    activation: 'Wrist curls and reverse wrist curls with a light weight. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Press with wrists straight and stacked over the forearms.',
    progression: [
      'Add a light grip squeeze hold, 5 seconds per rep.',
      'Move to dumbbell presses with straight wrists.',
      'Check wrist position in a mirror on every press set.',
    ],
  },
  {
    id: 'forward-head-posture',
    name: 'Forward Head Posture',
    plainName: 'Head sits forward of the shoulders',
    inhibit: 'Foam roll the upper traps and the chest. Hold tender spots for 30-60 seconds.',
    lengthen: 'Upper trap stretch and doorway chest stretch. Hold 30 seconds each.',
    activation: 'Chin tucks, pull the head straight back. 1-2 sets of 10-15 reps, tempo 4/2/1, rest 30 seconds.',
    integration: 'Stand, squat, and press with the head stacked over the spine.',
    progression: [
      'Hold each chin tuck for 5 seconds.',
      'Add chin tucks to your warm-up every session.',
      'Set a daily reminder to check head position at your desk or in the car.',
    ],
  },
];

// ------------------------------------------------------- CONTRAINDICATIONS

export const CONTRAINDICATIONS: Contraindication[] = [
  {
    flag: 'High blood pressure',
    appliesTo: 'Foam rolling, heavy lifting, and grip work',
    action: 'No foam rolling. Avoid heavy lifting, holding your breath under load (Valsalva), and hard over-gripping. Use seated or standing moves only. Stand up slowly. Check with your doctor before starting.',
  },
  {
    flag: 'Pregnancy',
    appliesTo: 'Position, foam rolling, and high-impact moves',
    action: 'No lying on your back or stomach after 12 weeks. No foam rolling on areas with varicose veins or swelling. No plyometrics in the 2nd or 3rd trimester. Check with your doctor before starting.',
  },
  {
    flag: 'Diabetes',
    appliesTo: 'Impact and foot care',
    action: 'Use lower-impact moves. Check your feet after every session for blisters or sores. Keep glucose tablets nearby if your doctor advises it. Check with your doctor before starting.',
  },
  {
    flag: 'Coronary or heart condition',
    appliesTo: 'Heart rate, heavy lifting, and grip work',
    action: 'Monitor your heart rate and stay in the range your doctor gave you. Avoid heavy lifting, holding your breath under load, and hard over-gripping. Stop and rest if you feel chest discomfort. Check with your doctor before starting.',
  },
  {
    flag: 'Osteoporosis',
    appliesTo: 'Spine loading and twisting',
    action: 'Avoid loaded spinal flexion, twisting under load, and high-impact moves. Use supported, upright moves and light loads with perfect form. Check with your doctor before starting.',
  },
  {
    flag: 'Deep vein thrombosis (DVT)',
    appliesTo: 'Foam rolling and leg work',
    action: 'No foam rolling on the affected leg. Avoid hard squeezing or compression on that leg. Check with your doctor before starting.',
  },
  {
    flag: 'Cancer',
    appliesTo: 'Fatigue, bone health, and treatment side effects',
    action: 'Keep sessions short and gentle on treatment days. Skip moves that hurt or feel wrong. Check with your doctor before starting, and tell Derek about any treatment changes.',
  },
  {
    flag: 'Bleeding disorder or blood thinners',
    appliesTo: 'Foam rolling and bruising risk',
    action: 'Use very light foam rolling pressure or skip it. Watch for unusual bruising. Avoid moves that risk a hard bump or fall. Check with your doctor before starting.',
  },
  {
    flag: 'Recent injury or surgery',
    appliesTo: 'The injured or operated area',
    action: 'Follow your surgeon or physical therapist\'s plan first. Skip moves that load the healing area until you are cleared. Tell Derek what you are cleared to do.',
  },
  {
    flag: 'Acute injury',
    appliesTo: 'Foam rolling and the injured area',
    action: 'No foam rolling on the low back, on joints, or on any acute injury. Rest the area and see a doctor or physical therapist. Do not train through sharp, new, or worsening pain.',
  },
];

// Contraindications applied (Dec 19, 2026 audit, item 1). The
// action copy above is the source: these helpers turn a client's
// saved health flags, contraindication names, or health-screen
// answers into rules the workout, corrective, and assessment code
// can enforce, and into the renderable action entries themselves.
// Matching is loose on purpose: "High blood pressure",
// "hypertension", and a yes to the blood pressure screen question
// all land on the same rule. Derek still reviews every assessment,
// and nothing here replaces a doctor's clearance.
export interface ContraindicationRules {
  noFoamRoll: boolean;
  noSupine: boolean;
  noProne: boolean;
  noTwist: boolean;
  noHeavy: boolean;
  noHighImpact: boolean;
  noFloorTransfer: boolean;
  actions: Contraindication[];
}

type ContraCategory =
  | 'hypertension' | 'pregnancy' | 'dvt' | 'bleeding' | 'osteoporosis'
  | 'heart' | 'diabetes' | 'cancer' | 'recent-injury' | 'acute-injury';

const CONTRA_LABEL: Record<ContraCategory, string> = {
  hypertension: 'high blood pressure',
  pregnancy: 'pregnancy',
  dvt: 'deep vein thrombosis',
  bleeding: 'a bleeding disorder or blood thinners',
  osteoporosis: 'osteoporosis',
  heart: 'a heart condition',
  diabetes: 'diabetes',
  cancer: 'cancer',
  'recent-injury': 'a recent injury or surgery',
  'acute-injury': 'an acute injury',
};

function contraCategoriesFor(flags: string[]): Set<ContraCategory> {
  const out = new Set<ContraCategory>();
  for (const raw of flags || []) {
    const f = ` ${String(raw).toLowerCase()} `;
    if (/hypertension|high blood pressure|blood pressure/.test(f)) out.add('hypertension');
    if (/pregnan/.test(f)) out.add('pregnancy');
    if (/\bdvt\b|deep vein|thrombosis|blood clot/.test(f)) out.add('dvt');
    if (/bleeding|blood thinner|anticoagulant|hemophilia|haemophilia/.test(f)) out.add('bleeding');
    if (/osteoporosis|osteopenia|low bone/.test(f)) out.add('osteoporosis');
    if (/heart|coronary|cardiac|chest pain|chest discomfort/.test(f)) out.add('heart');
    if (/diabet|blood sugar/.test(f)) out.add('diabetes');
    if (/cancer|oncology|chemotherapy/.test(f)) out.add('cancer');
    if (/acute/.test(f)) out.add('acute-injury');
    else if (/recent injury|recent surgery|injury or surgery|surgery|operated/.test(f)) out.add('recent-injury');
  }
  return out;
}

export function contraindicationRulesFor(flags: string[]): ContraindicationRules {
  const cats = contraCategoriesFor(flags);
  const has = (...cs: ContraCategory[]) => cs.some((c) => cats.has(c));
  return {
    // No foam rolling: high blood pressure, pregnancy (varicose
    // veins and swelling), DVT, bleeding risk, and any injured or
    // healing area.
    noFoamRoll: has('hypertension', 'pregnancy', 'dvt', 'bleeding', 'recent-injury', 'acute-injury'),
    // No lying on the back or stomach: pregnancy after 12 weeks.
    noSupine: has('pregnancy'),
    noProne: has('pregnancy'),
    // No twisting under load: osteoporosis and pregnancy.
    noTwist: has('osteoporosis', 'pregnancy'),
    // No heavy lifting or holding the breath under load: high
    // blood pressure, heart condition, osteoporosis light loads,
    // and a healing area.
    noHeavy: has('hypertension', 'heart', 'osteoporosis', 'recent-injury', 'acute-injury'),
    // Lower impact only: pregnancy, osteoporosis, diabetes foot
    // care, bleeding fall risk, and a healing area.
    noHighImpact: has('pregnancy', 'osteoporosis', 'diabetes', 'bleeding', 'recent-injury', 'acute-injury'),
    // Getting down to the floor and back up is its own risk with
    // osteoporosis, a bleeding disorder, or a healing area. Use
    // standing or seated versions instead.
    noFloorTransfer: has('osteoporosis', 'bleeding', 'recent-injury', 'acute-injury'),
    actions: CONTRAINDICATIONS.filter((c) => {
      const entryCats = contraCategoriesFor([c.flag]);
      return [...entryCats].some((cat) => cats.has(cat));
    }),
  };
}

/** Plain-words reason a named move is not in this client's plan,
 * or null when it fits their flags. The reason reads as a clause
 * after "because": "because twisting under load does not fit your
 * osteoporosis flag". Blocked: twisting moves for osteoporosis and
 * pregnancy, lying-on-your-back moves and prone moves for
 * pregnancy, heavy barbell moves for high blood pressure, a heart
 * condition, and osteoporosis, swing and jump moves for pregnancy,
 * osteoporosis, and diabetes, and any foam-roll step when foam
 * rolling is out. */
export function exerciseContraindicationReason(name: string, flags: string[]): string | null {
  const cats = contraCategoriesFor(flags);
  if (!cats.size) return null;
  const n = name.trim().toLowerCase();
  const rules = contraindicationRulesFor(flags);
  if (/foam roll|foam rolling|self-myofascial|\bsmr\b/.test(n) && rules.noFoamRoll) {
    return 'foam rolling does not fit your health flags, so that step is skipped';
  }
  const twistMove = /russian twist|trunk rotation|twisting/.test(n);
  if (twistMove && cats.has('osteoporosis')) {
    return 'twisting under load does not fit your osteoporosis flag';
  }
  if (twistMove && cats.has('pregnancy')) {
    return 'twisting does not fit your pregnancy flag';
  }
  if (/^(crunch|leg raise)$/.test(n) && cats.has('osteoporosis')) {
    return 'loaded spine flexion does not fit your osteoporosis flag';
  }
  const supineMove = /dead bug|glute bridge|hip thrust|crunch|leg raise|floor press|bench press|chest fly|pullover/.test(n);
  if (supineMove && cats.has('pregnancy')) {
    return 'lying on your back does not fit your pregnancy flag';
  }
  if (supineMove && cats.has('hypertension')) {
    return 'seated or standing moves only with your high blood pressure flag, so lying-down work is swapped out';
  }
  // Getting down to the floor and back up is its own risk with
  // osteoporosis, a bleeding disorder, or a healing area. The
  // noFloorTransfer rule existed but no move was ever checked
  // against it, so floor core work was prescribed as written.
  const floorMove = /dead bug|side plank|^plank$|bird dog|glute bridge|crunch|leg raise|russian twist|floor press/.test(n);
  if (floorMove && rules.noFloorTransfer) {
    return 'getting down to the floor and back up does not fit your health flags, so a standing or seated version is swapped in';
  }
  const proneMove = /bird dog|leg curl|^prone/.test(n);
  if (proneMove && cats.has('pregnancy')) {
    return 'lying face down does not fit your pregnancy flag';
  }
  const heavyMove = /^barbell /.test(n);
  if (heavyMove && rules.noHeavy) {
    const label = cats.has('heart') ? CONTRA_LABEL.heart
      : cats.has('hypertension') ? CONTRA_LABEL.hypertension
      : cats.has('osteoporosis') ? CONTRA_LABEL.osteoporosis
      : cats.has('acute-injury') ? CONTRA_LABEL['acute-injury'] : CONTRA_LABEL['recent-injury'];
    return `heavy barbell lifting does not fit your ${label} flag`;
  }
  const impactMove = /kettlebell swing|jump|plyometric|burpee|bounding|hopping/.test(n);
  if (impactMove && rules.noHighImpact) {
    const label = cats.has('pregnancy') ? CONTRA_LABEL.pregnancy
      : cats.has('osteoporosis') ? CONTRA_LABEL.osteoporosis
      : cats.has('diabetes') ? CONTRA_LABEL.diabetes
      : cats.has('bleeding') ? CONTRA_LABEL.bleeding
      : cats.has('acute-injury') ? CONTRA_LABEL['acute-injury'] : CONTRA_LABEL['recent-injury'];
    return `high-impact work does not fit your ${label} flag`;
  }
  return null;
}

// Boss rounds: one practice fight per land, with real health that drops
// when a spell lands. HP stays beaten once it hits 0.
export const BOSS_ROUNDS: { id: string; week: number; name: string; land: string; maxHp: number; unlockPhase: number }[] = [
  { id: 'boss-week-4', week: 4, name: 'Week 4 boss round', land: 'Sapphire Forest', maxHp: 300, unlockPhase: 1 },
  { id: 'boss-week-8', week: 8, name: 'Week 8 boss round', land: 'Crystal Shores', maxHp: 400, unlockPhase: 2 },
  { id: 'boss-week-12', week: 12, name: 'Week 12 boss round', land: 'Navy Peaks', maxHp: 500, unlockPhase: 3 },
  // Second stretch, Ember Highlands. HP climbs every round, so each
  // one is a real step up from the last. HP is sized so a boss takes
  // several days of earned daily attacks, never one day of tapping.
  { id: 'boss-week-16', week: 16, name: 'The Heavy Fog', land: 'Ember Highlands', maxHp: 550, unlockPhase: 3 },
  { id: 'boss-week-20', week: 20, name: 'The Rust Giant', land: 'Ember Highlands', maxHp: 600, unlockPhase: 4 },
  { id: 'boss-week-24', week: 24, name: 'The Ember Drake', land: 'Ember Highlands', maxHp: 650, unlockPhase: 4 },
  // Third stretch, Storm Coast.
  { id: 'boss-week-28', week: 28, name: 'The Gale Howler', land: 'Storm Coast', maxHp: 700, unlockPhase: 4 },
  { id: 'boss-week-32', week: 32, name: 'The Tide Troll', land: 'Storm Coast', maxHp: 750, unlockPhase: 4 },
  { id: 'boss-week-36', week: 36, name: 'The Storm Serpent', land: 'Storm Coast', maxHp: 800, unlockPhase: 4 },
  // Fourth stretch, Golden Summit, plus the review retest.
  { id: 'boss-week-40', week: 40, name: 'The Gold Golem', land: 'Golden Summit', maxHp: 850, unlockPhase: 4 },
  { id: 'boss-week-44', week: 44, name: 'The Summit Wraith', land: 'Golden Summit', maxHp: 900, unlockPhase: 4 },
  { id: 'boss-week-48', week: 48, name: 'The Peak Keeper', land: 'Golden Summit', maxHp: 950, unlockPhase: 4 },
  { id: 'boss-week-52', week: 52, name: 'The Summit Review', land: 'Golden Summit', maxHp: 1000, unlockPhase: 4 },
];

// ---------------------------------------------------------------- MONSTERS

export const MONSTERS: Monster[] = [
  {
    id: 'the-slump',
    name: 'The Slump',
    land: 'Sapphire Forest',
    castle: 'Forest Castle',
    weeks: 'Weeks 1-4',
    bossRound: 'Week 4',
    blurb: 'A heavy, sleepy fog that makes every chair feel like a trap. Beat it by showing up, day after day, and it clears. You move on without it.',
  },
  {
    id: 'stiff-hips-goblin',
    name: 'Stiff Hips Goblin',
    land: 'Sapphire Forest',
    castle: 'Forest Castle',
    weeks: 'Weeks 1-4',
    bossRound: 'Week 4',
    blurb: 'A grumpy little goblin who guards the forest paths and hates hip openers. Beat him with steady mobility work and he is gone. The path is yours.',
  },
  {
    id: 'achy-knees-troll',
    name: 'Achy Knees Troll',
    land: 'Crystal Shores',
    castle: 'Lake Castle',
    weeks: 'Weeks 5-8',
    bossRound: 'Week 8',
    blurb: 'A big troll who blocks the lake bridge and complains about every step. Teach your knees to track straight and you push past him. He stays behind you.',
  },
  {
    id: 'tired-back-beast',
    name: 'Tired Back Beast',
    land: 'Crystal Shores',
    castle: 'Lake Castle',
    weeks: 'Weeks 5-8',
    bossRound: 'Week 8',
    blurb: 'A tired old beast who carries too much and never rests. Beat it by recovering well, and it is done. You walk on, stronger than it was.',
  },
  {
    id: 'wobbly-balance-sprite',
    name: 'Wobbly Balance Sprite',
    land: 'Navy Peaks',
    castle: 'Navy Castle',
    weeks: 'Weeks 9-12',
    bossRound: 'Week 12',
    blurb: 'A quick, giggling sprite who loves to tip you over. Practice your balance holds and you beat it. It is gone, and you stay standing.',
  },
];

// ---------------------------------------------------------------- CREATURES

export const CREATURES: Creature[] = [
  {
    id: 'bram',
    name: 'Bram',
    kind: 'Dwarf blacksmith',
    place: 'Armor vault',
    line: 'Bram forges your armor, one piece at a time, and never lets you leave the forge with gear you have not earned.',
    meetWeek: 1,
    effect: '+5 XP on your first workout each week.',
  },
  {
    id: 'sylva',
    name: 'Sylva',
    kind: 'Elf guide',
    place: 'Cardio and balance',
    line: 'Sylva knows every forest trail and every balance beam in the kingdom, and she walks them with you.',
    meetWeek: 1,
    effect: '+5 XP when you log cardio.',
  },
  {
    id: 'kaelith',
    name: 'Kaelith',
    kind: 'Dragon',
    place: 'Week 12 final-round gate',
    line: 'Kaelith is a dragon you befriend at the Week 12 gate. She is not a boss. She opens the gate once your retest is done.',
    meetWeek: 12,
    effect: 'Opens the Week 12 gate once your retest is done. No XP.',
  },
  {
    id: 'tilda',
    name: 'Tilda',
    kind: 'Halfling innkeeper',
    place: 'Nutrition',
    line: 'Tilda runs the inn kitchen, serves real food in honest portions, and always saves you a seat.',
    meetWeek: 5,
    effect: '+5 XP when you log a rest day.',
  },
  {
    id: 'pip',
    name: 'Pip',
    kind: 'Gnome map keeper',
    place: 'Journey',
    line: 'Pip keeps your map, marks every step you take, and never lets you get lost on the road.',
    meetWeek: 5,
    effect: 'Shows your next step clearly on Journey. No XP, just guidance.',
  },
  {
    id: 'hoot',
    name: 'Hoot',
    kind: 'Owl',
    place: 'Progress',
    line: 'Hoot watches from the rafters, counts your wins, and hoots softly every time you show up.',
    meetWeek: 9,
    effect: '+5 XP when you check in.',
  },
  {
    id: 'ash',
    name: 'Ash',
    kind: 'Dire wolf',
    place: 'Journey',
    line: 'Ash is a dire wolf you befriend by showing up steadily, week after week. He walks beside you and guards the road while you train.',
    meetWeek: 2,
    effect: '+5 XP when you train two or more times in a week.',
  },
  {
    id: 'ember',
    name: 'Ember',
    kind: 'Small dragon',
    place: 'Journey',
    line: 'Ember is a small, friendly dragon you befriend after your first boss round. She is not a boss. She keeps your fire lit and cheers your wins.',
    meetWeek: 4,
    effect: '+5 XP on your first spell cast each day.',
  },
  {
    id: 'rowan',
    name: 'Rowan',
    kind: 'Retired knight',
    place: 'Journey',
    line: 'Rowan is a retired knight you befriend on the road. He walks beside you and shows you how to pace yourself, never rushing a set.',
    meetWeek: 6,
    effect: '+5 XP when you finish a workout at a steady pace, not rushed.',
  },
  {
    id: 'mara',
    name: 'Mara',
    kind: 'Healer',
    place: 'Recovery',
    line: 'Mara is a healer you befriend after a hard week. She helps you rest and recover, and reminds you that sleep counts as training.',
    meetWeek: 8,
    effect: '+5 XP when you log sleep.',
  },
  {
    id: 'quill',
    name: 'Quill',
    kind: 'Raven',
    place: 'Journey',
    line: 'Quill is a raven you befriend with a few crumbs and a kind word. He carries your messages to Derek and brings back the replies.',
    meetWeek: 7,
    effect: '+5 XP when you message Derek.',
  },
  {
    id: 'miso',
    name: 'Miso',
    kind: 'Cat',
    place: 'Rest days',
    line: 'Miso is a cat you befriend at the inn. She keeps you company on rest days and naps beside you while you stretch.',
    meetWeek: 3,
    effect: '+5 XP when you log a rest day.',
  },
  // Later-stretch companions. Befriendable people and animals only. Bosses
  // are never friends, and none of these four is a boss.
  {
    id: 'wren',
    name: 'Wren',
    kind: 'Scout',
    place: 'Ember Highlands',
    line: 'Wren is a scout you meet on the climb into the Ember Highlands. She knows every shortcut and counts your steps along the way.',
    meetWeek: 14,
    effect: '+5 XP when you log steps.',
  },
  {
    id: 'fern',
    name: 'Fern',
    kind: 'Gardener',
    place: 'Ember Highlands',
    line: 'Fern is a gardener who tends the rest stops in the Highlands. She keeps a notebook of every measurement, and cheers when the numbers move.',
    meetWeek: 18,
    effect: '+5 XP when you log a measurement.',
  },
  {
    id: 'ansel',
    name: 'Ansel',
    kind: 'Old climber',
    place: 'Storm Coast',
    line: 'Ansel is an old climber you meet on the Storm Coast. He has climbed these stairs a hundred times and knows that steady beats fast.',
    meetWeek: 26,
    effect: '+5 XP when you set a personal record.',
  },
  {
    id: 'lark',
    name: 'Lark',
    kind: 'Messenger bird',
    place: 'Golden Summit',
    line: 'Lark is a messenger bird who flies ahead with news of the road home. She sings when a boss round falls.',
    meetWeek: 38,
    effect: '+5 XP when you beat a boss round.',
  },
];

// -------------------------------------------------------------------- STORY

export const STORY: { firstLine: string; expanded: string[] } = {
  firstLine: 'The guardian woke up tired and out of shape.',
  expanded: [
    'The guardian had spent a long time sitting, rushing, and putting everyone else first. One morning, the armor did not fit the way it used to, the stairs felt longer, and the forest outside felt very far away. So the guardian made a simple choice: start small, and keep going.',
    'The road starts through three lands. Sapphire Forest comes first, green and quiet, where the Forest Castle stands. Then Crystal Shores, where the Lake Castle shines. Then Navy Peaks, where the Navy Castle waits at the top of the climb. Each land has its own monsters, and each monster guards a lesson.',
    'In Weeks 1 to 4, the guardian meets The Slump and the Stiff Hips Goblin. In Weeks 5 to 8, the Achy Knees Troll and the Tired Back Beast block the road. In Weeks 9 to 12, the Wobbly Balance Sprite dances on the mountain path. At Week 4, Week 8, and Week 12, a boss round tests everything the guardian has learned.',
    'The monsters are challenges, not friends. When you beat a monster with steady work, it is done and you move on. The Slump clears. The goblin is gone. The troll stays behind you. The beast is beaten. The sprite is gone, and you stay standing. Every win is yours, and the road ahead is open.',
    'Along the road you befriend people and animals: Bram, Sylva, Tilda, Pip, Hoot, Kaelith, Ash the dire wolf, Ember the small dragon, Rowan the retired knight, Mara the healer, Quill the raven, Miso the cat, and later Wren the scout, Fern the gardener, Ansel the old climber, and Lark the messenger bird. They walk with you. The monsters do not.',
    'Mana is the fuel for your spells: the points you spend to cast. XP is experience points, earned for showing up, and they raise your level. Your guardian HP bar shows recovery from sleep, energy, and soreness, and the boss HP bar drops when your spells land. You earn mana by finishing workouts, checking in, and beating boss rounds. Spend it on spells that fit your class, or save it for the big rounds. A guardian who rests well earns more than a guardian who grinds without sleep.',
    'The journey follows five phases, from slow and steady control to real strength and then power. A phase is one step in your training plan. Each phase unlocks new gear, new moves, and new ground. After Week 12, the retest shows how far you have come, and the next stretch of the road begins. Nothing resets, and the story keeps going with you in it.',
  ],
};

// ----------------------------------------------------------- CLASSES, SPELLS

export const CLASS_GOOD_FOR: Record<string, string> = {
  Guardian: 'Good for: getting stronger, lifting heavy, sticking with it.',
  Ranger: 'Good for: moving better, balance, cardio and endurance.',
  Spellweaver: 'Good for: getting stronger, steady habits, sleep and recovery, weight loss.',
};

// Suggested goals per class, in plain words. Suggestions only: any goal type
// works with any class, and progress is driven by the goal, not the class.
export const CLASS_SUGGESTED_GOALS: Record<string, string[]> = {
  Guardian: ['stronger', 'consistency', 'weight-loss'],
  Ranger: ['move-better', 'balance', 'cardio', 'endurance', 'weight-loss'],
  Spellweaver: ['stronger', 'consistency', 'sleep', 'weight-loss'],
};

// -------------------------------------------------- CLASS WORKOUT FOCUS
// Class now changes workout focus and volume, not just spells, weapon,
// avatar, and background. Phase, phase reps and sets ranges, compound
// lifts first, and 1 to 2 rest days between strength days never change.
// No class removes strength work. Guardian adds volume to main lifts and
// trims core and balance moves. Ranger adds volume to balance, single-leg,
// and core moves, plus more cardio. Spellweaver adds volume to core and
// mobility moves, with the same strength work, not instead of it.

export const MAIN_LIFT_IDS: string[] = [
  'barbell-back-squat',
  'barbell-deadlift',
  'goblet-squat',
  'romanian-deadlift',
  'dumbbell-bench-press',
  'overhead-press',
  'lat-pulldown',
  'seated-cable-row',
  'single-arm-dumbbell-row',
  'push-up',
];

export const BALANCE_SINGLE_LEG_IDS: string[] = [
  'single-leg-rdl',
  'split-squat',
  'step-up',
  'bird-dog',
];

export const CORE_MOBILITY_IDS: string[] = [
  'plank',
  'side-plank',
  'dead-bug',
  'pallof-press',
  'glute-bridge',
  'bird-dog',
];

export const CLASS_WORKOUT_FOCUS: Record<string, { line: string; detail: string; cardioLine?: string }> = {
  Guardian: {
    line: 'Guardian focus: getting stronger.',
    detail:
      'Your Guardian focus moves one set onto a main lift from an accessory or core move when the session has room inside your time pick. Same weekly sets, compound lifts first.',
  },
  Ranger: {
    line: 'Ranger focus: moving better.',
    detail:
      'Your Ranger focus moves one set onto single-leg, balance, or core work from an accessory move when the session has room inside your time pick. Same weekly sets, with steady cardio: aim for 150 to 300 minutes a week, Zone 2.',
    cardioLine: 'Aim for the top of your cardio range, 150 to 300 minutes a week.',
  },
  Spellweaver: {
    line: 'Spellweaver focus: rest, recovery, and steady habits.',
    detail:
      'Your Spellweaver focus moves one set onto core work when the session has room inside your time pick. Same weekly sets. Strength first, recovery built in, not instead of it.',
  },
};

/** Top of the phase sets range, e.g. Phase 1 is 1-3 sets, so the max is 3. */
export function phaseMaxSets(phase: number): number {
  const p = PHASES.find((x) => x.phase === phase);
  if (!p) return 5;
  const m = p.sets.match(/(\d+)\s*-\s*(\d+)/);
  return m ? Number(m[2]) : 5;
}

export interface ClassFocusResult {
  exercise: Exercise;
  delta: number;
  reason: string;
}

/**
 * Adjust one exercise for the client's class. Kept for single-move
 * callers; session dose uses applyClassFocusToSession below, which
 * is set-neutral so class focus never pushes a session past its
 * time pick or a muscle out of its weekly range.
 */
export function applyClassFocus(
  ex: Exercise,
  classId: string | undefined | null,
  phase: number,
): ClassFocusResult {
  if (!classId) return { exercise: ex, delta: 0, reason: '' };
  const max = phaseMaxSets(phase);
  let delta = 0;
  let reason = '';
  if (classId === 'Guardian') {
    if (MAIN_LIFT_IDS.includes(ex.id)) {
      delta = 1;
      reason = 'guardian-main-lift';
    } else if (BALANCE_SINGLE_LEG_IDS.includes(ex.id) || CORE_MOBILITY_IDS.includes(ex.id)) {
      delta = -1;
      reason = 'guardian-core-balance';
    }
  } else if (classId === 'Ranger') {
    if (BALANCE_SINGLE_LEG_IDS.includes(ex.id)) {
      delta = 1;
      reason = 'ranger-balance-single-leg';
    } else if (CORE_MOBILITY_IDS.includes(ex.id)) {
      delta = 1;
      reason = 'ranger-core';
    }
  } else if (classId === 'Spellweaver') {
    if (CORE_MOBILITY_IDS.includes(ex.id)) {
      delta = 1;
      reason = 'spellweaver-core-mobility';
    }
  }
  if (delta === 0) return { exercise: ex, delta: 0, reason: '' };
  const sets = Math.max(1, Math.min(max, ex.sets + delta));
  if (sets === ex.sets) return { exercise: ex, delta: 0, reason: '' };
  return { exercise: { ...ex, sets }, delta: sets - ex.sets, reason };
}

/** Move one set onto each recipient move from a donor move in the
 * same session, preferring a donor for the same muscle so weekly
 * volume per muscle does not change. A recipient with no donor
 * keeps its sets. This is how class focus and the Week 3 main-lift
 * step stay inside the time pick. */
function moveSetsToRecipients(
  exercises: Exercise[],
  phase: number,
  isRecipient: (ex: Exercise) => boolean,
  isDonor: (ex: Exercise) => boolean,
  maxRecipients: number,
  capMinutes?: number,
  correctiveMinutes?: number,
): Exercise[] {
  const out = exercises.map((ex) => ({ ...ex }));
  const max = phaseMaxSets(phase);
  let moved = 0;
  for (let i = 0; i < out.length && moved < maxRecipients; i++) {
    const recipient = out[i];
    if (!isRecipient(recipient) || recipient.sets >= max) continue;
    const donorIdx = out
      .map((ex, j) => ({ ex, j }))
      .filter(({ ex, j }) => j !== i && ex.sets > 1 && isDonor(ex))
      .sort((a, b) => {
        const sameA = EXERCISE_MUSCLE[a.ex.name] === EXERCISE_MUSCLE[recipient.name] ? 0 : 1;
        const sameB = EXERCISE_MUSCLE[b.ex.name] === EXERCISE_MUSCLE[recipient.name] ? 0 : 1;
        return sameA - sameB || b.j - a.j;
      })[0]?.j;
    if (donorIdx === undefined) continue;
    // Only move a set when the donor trains the same muscle, so a
    // muscle never drops under its weekly range for another muscle.
    if (EXERCISE_MUSCLE[out[donorIdx].name] !== EXERCISE_MUSCLE[recipient.name]) continue;
    const donorBefore = out[donorIdx];
    out[donorIdx] = { ...donorBefore, sets: donorBefore.sets - 1 };
    out[i] = { ...recipient, sets: recipient.sets + 1 };
    // A set moved onto a main lift carries main-lift rest, so the
    // move only stands when the session still fits its time pick.
    // Otherwise the planned dose stands and volume stays in range.
    if (capMinutes && estimatedWorkoutMinutes(
      { id: '', title: '', phase, day: '', minutes: capMinutes, exercises: out },
      { correctiveMinutes: correctiveMinutes ?? correctiveCapForPick(capMinutes), sessionMinutes: capMinutes },
    ) > capMinutes) {
      out[donorIdx] = donorBefore;
      out[i] = recipient;
      continue;
    }
    moved++;
  }
  return out;
}

/** Class focus for a whole session, set-neutral (Dec 19, 2026 time
 * fit): Guardian moves one set onto a main lift, Ranger onto
 * single-leg, balance, or core work, Spellweaver onto core work,
 * each from a same-muscle accessory or core set in the session. */
export function applyClassFocusToSession(
  exercises: Exercise[],
  classId: string | undefined | null,
  phase: number,
  capMinutes?: number,
  correctiveMinutes?: number,
): Exercise[] {
  if (!classId) return exercises;
  const isAccessoryOrCore = (ex: Exercise) => exerciseKind(ex.name) === 'accessory' || exerciseKind(ex.name) === 'core';
  if (classId === 'Guardian') {
    return moveSetsToRecipients(exercises, phase, (ex) => MAIN_LIFT_IDS.includes(ex.id), isAccessoryOrCore, 1, capMinutes, correctiveMinutes);
  }
  if (classId === 'Ranger') {
    return moveSetsToRecipients(
      exercises,
      phase,
      (ex) => BALANCE_SINGLE_LEG_IDS.includes(ex.id) || CORE_MOBILITY_IDS.includes(ex.id),
      isAccessoryOrCore,
      1,
      capMinutes,
      correctiveMinutes,
    );
  }
  if (classId === 'Spellweaver') {
    return moveSetsToRecipients(exercises, phase, (ex) => CORE_MOBILITY_IDS.includes(ex.id), isAccessoryOrCore, 1, capMinutes, correctiveMinutes);
  }
  return exercises;
}

/** Week stepping for a whole session. Week 3 moves one set onto
 * each main lift from a same-muscle accessory or core set, so the
 * session still fits its pick. Other weeks change no sets here;
 * the Week 2 rep step is applied per move in the player. */
export function applyWeekStepToSession(
  exercises: Exercise[],
  phase: number,
  setsDelta: number,
  capMinutes?: number,
  correctiveMinutes?: number,
): Exercise[] {
  if (!setsDelta) return exercises;
  return moveSetsToRecipients(
    exercises,
    phase,
    (ex) => MAIN_LIFT_IDS.includes(ex.id),
    (ex) => exerciseKind(ex.name) === 'accessory' || exerciseKind(ex.name) === 'core',
    exercises.length,
    capMinutes,
    correctiveMinutes,
  );
}

export const CLASSES: ClassInfo[] = [
  {
    id: 'Guardian',
    name: 'Guardian',
    description: 'Steady and strong. The Guardian protects the party, lifts heavy, and never quits a set early.',
    spells: ['shield-wall', 'stone-grip'],
  },
  {
    id: 'Ranger',
    name: 'Ranger',
    description: 'Quick and sure-footed. The Ranger moves well, balances on any trail, and hits every target.',
    spells: ['steady-aim', 'forest-step'],
  },
  {
    id: 'Spellweaver',
    name: 'Spellweaver',
    description: 'Clever and calm. The Spellweaver trains strength like everyone else, and turns rest, food, and sleep into quiet power.',
    spells: ['deep-rest', 'clear-mind'],
  },
];

// Spells (expanded Derek, Dec 20, 2026): two starters per class,
// then unlocks by level, badge, boss rounds beaten, and phase.
// Equip a loadout in Customize guardian (Gear tab); only equipped
// spells cast in Combat. Damage stays near 5 per mana at every
// rarity, and the biggest spells rest for full days between casts,
// so a bigger spellbook never speeds a boss round past its pace.
// Mythical spells stay ??? until unlocked, like Mythical gear.
export const SPELLS: Spell[] = [
  // Guardian
  { id: 'shield-wall', name: 'Shield Wall', classId: 'Guardian', cost: 3, damage: 15, rarity: 'Common', icon: '🛡', unlock: { kind: 'starter' }, unlockLabel: 'Guardian starter spell.', cooldownDays: 0, effect: 'Steady hit. No rest needed.', blurb: 'Raise your shield and stand firm. A steady hit for 3 mana.' },
  { id: 'stone-grip', name: 'Stone Grip', classId: 'Guardian', cost: 5, damage: 29, rarity: 'Rare', icon: '⬢', unlock: { kind: 'starter' }, unlockLabel: 'Guardian starter spell.', cooldownDays: 0, effect: 'Heavier hit for more mana.', blurb: 'Grip like stone and hit hard. Costs more mana, deals more damage.' },
  { id: 'guardians-oath', name: "Guardian's Oath", classId: 'Guardian', cost: 2, damage: 9, rarity: 'Common', icon: '◆', unlock: { kind: 'level', level: 3 }, unlockLabel: 'Unlocks at Level 3.', cooldownDays: 0, effect: 'Cheap hit for low-mana days.', blurb: 'A promise kept, one small hit at a time. Only 2 mana.' },
  { id: 'mountain-slam', name: 'Mountain Slam', classId: 'Guardian', cost: 6, damage: 36, rarity: 'Epic', icon: '▲', unlock: { kind: 'badge', badgeId: 'first-pr', label: 'First PR badge' }, unlockLabel: 'Unlocks with the First PR badge.', cooldownDays: 1, effect: 'Big hit, then rests 1 full day.', blurb: 'Strength you proved in training, dropped on the boss all at once.' },
  { id: 'aegis-nova', name: 'Aegis Nova', classId: 'Guardian', cost: 7, damage: 43, rarity: 'Epic', icon: '✦', unlock: { kind: 'boss', count: 1 }, unlockLabel: 'Unlocks after your first boss round win.', cooldownDays: 1, effect: 'Shield light bursts outward. Rests 1 full day.', blurb: 'Your shield flashes like sunrise. Bosses hate sunrise.' },
  { id: 'summit-judgment', name: 'Summit Judgment', classId: 'Guardian', cost: 8, damage: 50, rarity: 'Legendary', icon: '♛', unlock: { kind: 'phase', phase: 4 }, unlockLabel: 'Unlocks in Phase 4.', cooldownDays: 2, effect: 'Huge hit, then rests 2 full days.', blurb: 'Heavy-phase strength, saved for the round that matters.' },
  { id: 'dawnbrand-verdict', name: 'Dawnbrand Verdict', classId: 'Guardian', cost: 10, damage: 64, rarity: 'Mythical', icon: '☀', unlock: { kind: 'badge', badgeId: 'year-finisher', label: 'Summit Finisher badge' }, unlockLabel: '??? Unlocks with a summit badge.', cooldownDays: 2, effect: 'The biggest Guardian hit. Rests 2 full days.', blurb: 'A long road, ended in one bright strike.' },
  // Ranger
  { id: 'steady-aim', name: 'Steady Aim', classId: 'Ranger', cost: 3, damage: 15, rarity: 'Common', icon: '◎', unlock: { kind: 'starter' }, unlockLabel: 'Ranger starter spell.', cooldownDays: 0, effect: 'Steady hit. No rest needed.', blurb: 'Breathe, aim, and strike true. A steady hit for 3 mana.' },
  { id: 'forest-step', name: 'Forest Step', classId: 'Ranger', cost: 5, damage: 29, rarity: 'Rare', icon: '➶', unlock: { kind: 'starter' }, unlockLabel: 'Ranger starter spell.', cooldownDays: 0, effect: 'Heavier hit for more mana.', blurb: 'Move quickly and quietly through the trees, then strike. Costs more mana, deals more damage.' },
  { id: 'quick-shot', name: 'Quick Shot', classId: 'Ranger', cost: 2, damage: 9, rarity: 'Common', icon: '➹', unlock: { kind: 'level', level: 3 }, unlockLabel: 'Unlocks at Level 3.', cooldownDays: 0, effect: 'Cheap hit for low-mana days.', blurb: 'Fast hands, small hit, only 2 mana. Perfect on a busy day.' },
  { id: 'thorn-volley', name: 'Thorn Volley', classId: 'Ranger', cost: 6, damage: 36, rarity: 'Epic', icon: '❧', unlock: { kind: 'badge', badgeId: '150-club', label: '150 Club badge' }, unlockLabel: 'Unlocks with the 150 Club badge.', cooldownDays: 1, effect: 'A rain of thorns. Rests 1 full day.', blurb: 'Cardio legs, thorn arrows. The whole trail shoots with you.' },
  { id: 'gale-piercer', name: 'Gale Piercer', classId: 'Ranger', cost: 7, damage: 43, rarity: 'Epic', icon: '➳', unlock: { kind: 'boss', count: 1 }, unlockLabel: 'Unlocks after your first boss round win.', cooldownDays: 1, effect: 'One arrow, all the wind behind it. Rests 1 full day.', blurb: 'You beat a boss once. The wind remembers, and helps.' },
  { id: 'starfall-arrow', name: 'Starfall Arrow', classId: 'Ranger', cost: 8, damage: 50, rarity: 'Legendary', icon: '★', unlock: { kind: 'phase', phase: 4 }, unlockLabel: 'Unlocks in Phase 4.', cooldownDays: 2, effect: 'Huge hit, then rests 2 full days.', blurb: 'An arrow that falls like a star. Save it for a big round.' },
  { id: 'moonshot', name: 'Moonshot', classId: 'Ranger', cost: 10, damage: 64, rarity: 'Mythical', icon: '☾', unlock: { kind: 'badge', badgeId: 'ten-prs', label: 'Ten PRs badge' }, unlockLabel: '??? Unlocks with a record badge.', cooldownDays: 2, effect: 'The biggest Ranger hit. Rests 2 full days.', blurb: 'Ten records taught your aim. This one does not miss.' },
  // Spellweaver
  { id: 'deep-rest', name: 'Deep Rest', classId: 'Spellweaver', cost: 3, damage: 15, rarity: 'Common', icon: '☽', unlock: { kind: 'starter' }, unlockLabel: 'Spellweaver starter spell.', cooldownDays: 0, effect: 'Steady hit. No rest needed.', blurb: 'Rest is part of training. A steady hit for 3 mana, earned by recovering well.' },
  { id: 'clear-mind', name: 'Clear Mind', classId: 'Spellweaver', cost: 5, damage: 29, rarity: 'Rare', icon: '◐', unlock: { kind: 'starter' }, unlockLabel: 'Spellweaver starter spell.', cooldownDays: 0, effect: 'Heavier hit for more mana.', blurb: 'Clear your mind and focus the hit. Costs more mana, deals more damage.' },
  { id: 'ember-spark', name: 'Ember Spark', classId: 'Spellweaver', cost: 2, damage: 9, rarity: 'Common', icon: '✧', unlock: { kind: 'level', level: 3 }, unlockLabel: 'Unlocks at Level 3.', cooldownDays: 0, effect: 'Cheap hit for low-mana days.', blurb: 'A small warm spark. Only 2 mana, still counts.' },
  { id: 'dream-current', name: 'Dream Current', classId: 'Spellweaver', cost: 6, damage: 36, rarity: 'Epic', icon: '≈', unlock: { kind: 'badge', badgeId: 'sleep-30', label: '30 Nights Logged badge' }, unlockLabel: 'Unlocks with the 30 Nights Logged badge.', cooldownDays: 1, effect: 'Sleep turned into power. Rests 1 full day.', blurb: 'Thirty nights of rest, flowing into one strong hit.' },
  { id: 'astral-bloom', name: 'Astral Bloom', classId: 'Spellweaver', cost: 7, damage: 43, rarity: 'Epic', icon: '✿', unlock: { kind: 'boss', count: 1 }, unlockLabel: 'Unlocks after your first boss round win.', cooldownDays: 1, effect: 'Starlight blooms open. Rests 1 full day.', blurb: 'A flower made of starlight, opened over the boss.' },
  { id: 'eclipse-weave', name: 'Eclipse Weave', classId: 'Spellweaver', cost: 8, damage: 50, rarity: 'Legendary', icon: '◑', unlock: { kind: 'phase', phase: 4 }, unlockLabel: 'Unlocks in Phase 4.', cooldownDays: 2, effect: 'Huge hit, then rests 2 full days.', blurb: 'Day and night woven together. Heavy, calm, final.' },
  { id: 'worldroot-awakening', name: 'Worldroot Awakening', classId: 'Spellweaver', cost: 10, damage: 64, rarity: 'Mythical', icon: '♣', unlock: { kind: 'badge', badgeId: 'year-finisher', label: 'Summit Finisher badge' }, unlockLabel: '??? Unlocks with a summit badge.', cooldownDays: 2, effect: 'The biggest Spellweaver hit. Rests 2 full days.', blurb: 'The oldest roots wake up, and they are on your side.' },
  // Any class
  { id: 'trail-spark', name: 'Trail Spark', classId: 'any', cost: 4, damage: 22, rarity: 'Rare', icon: '⚡', unlock: { kind: 'level', level: 5 }, unlockLabel: 'Unlocks at Level 5, any class.', cooldownDays: 0, effect: 'Solid middle hit, any class.', blurb: 'Every class walks the same trail. This spark walks with you.' },
  { id: 'second-wind', name: 'Power Strike', classId: 'any', cost: 6, damage: 36, rarity: 'Epic', icon: '✸', unlock: { kind: 'level', level: 9 }, unlockLabel: 'Unlocks at Level 9, any class.', cooldownDays: 0, effect: 'Free once a day when your charge meter is full.', blurb: 'Every class can learn this at Level 9. A big hit for 6 mana, or free once a day when your charge meter is full.' },
  { id: 'ember-surge', name: 'Ember Surge', classId: 'any', cost: 7, damage: 43, rarity: 'Epic', icon: '♨', unlock: { kind: 'badge', badgeId: 'twenty-five-workouts', label: '25 Workouts badge' }, unlockLabel: 'Unlocks with the 25 Workouts badge, any class.', cooldownDays: 1, effect: 'Twenty-five workouts of fire. Rests 1 full day.', blurb: 'Showing up 25 times builds a fire. Let it out.' },
  { id: 'phoenix-rally', name: 'Phoenix Rally', classId: 'any', cost: 9, damage: 56, rarity: 'Legendary', icon: '☄', unlock: { kind: 'boss', count: 3 }, unlockLabel: 'Unlocks after 3 boss round wins, any class.', cooldownDays: 2, effect: 'Comeback fire. Rests 2 full days.', blurb: 'Three bosses down. You always get back up, brighter.' },
];


// ------------------------------------------------------------------- BADGES

export const BADGES: Badge[] = [
  { id: 'three-in-a-row', name: '3 in a Week', how: 'Finish 3 workouts within 7 days.' },
  { id: 'week-1-finished', name: 'Week 1 Finished', how: 'Finish your first full week.' },
  { id: 'three-day-checkin', name: '3-Day Check-In Streak', how: 'Check in 3 days in a row.' },
  { id: 'full-sequence-week', name: 'Full Week', how: 'Finish all your planned workouts within 7 days, at least 2 workouts.' },
  { id: 'balance-breakthrough', name: 'Balance Breakthrough', how: 'Beat your starting balance hold at an approved retest.' },
  { id: '150-club', name: '150 Club', how: 'Hit 150 credited cardio minutes in one week.' },
  { id: 'phase-1-finisher', name: 'Phase 1 Finisher', how: 'Finish Phase 1.' },
  { id: 'phase-2-finisher', name: 'Phase 2 Finisher', how: 'Finish Phase 2.' },
  { id: 'phase-3-finisher', name: 'Phase 3 Finisher', how: 'Finish Phase 3.' },
  { id: 'first-pr', name: 'First PR', how: 'Beat your best weight on a move. Your first log is your starting point, not a record.' },
  { id: 'five-prs', name: 'Five PRs', how: 'Set 5 personal records.' },
  { id: 'two-to-three-strength', name: '2 to 3 Strength This Week', how: 'Finish 2 to 3 strength workouts in one week.' },
  // Stretch badges: one per stretch milestone, plus monthly result badges.
  { id: 'cycle-1-finisher', name: 'First Stretch Finisher', how: 'Finish the first stretch: pass the Week 12 retest with clean form, approved by Derek.' },
  { id: 'cycle-2-finisher', name: 'Second Stretch Finisher', how: 'Finish the second stretch: pass the Week 24 retest with clean form, approved by Derek.' },
  { id: 'cycle-3-finisher', name: 'Third Stretch Finisher', how: 'Finish the third stretch: pass the Week 36 retest with clean form, approved by Derek.' },
  { id: 'cycle-4-finisher', name: 'Fourth Stretch Finisher', how: 'Finish the fourth stretch: pass the Week 48 retest with clean form, approved by Derek.' },
  { id: 'year-finisher', name: 'Summit Finisher', how: 'Finish the final stretch: pass the last review retest with clean form, approved by Derek.' },
  { id: 'ten-prs', name: 'Ten PRs', how: 'Set 10 personal records.' },
  { id: 'twenty-five-workouts', name: '25 Workouts', how: 'Finish 25 workouts.' },
  { id: 'fifty-workouts', name: '50 Workouts', how: 'Finish 50 workouts.' },
  { id: 'two-week-checkin', name: '14-Day Check-In Streak', how: 'Check in 14 days in a row.' },
  { id: 'cardio-1000', name: '1,000 Cardio Minutes', how: 'Log 1,000 credited cardio minutes in total.' },
  { id: 'sleep-30', name: '30 Nights Logged', how: 'Log sleep 30 times.' },
  { id: 'measurement-tracker', name: 'Measurement Tracker', how: 'Log 6 measurements.' },
];

// -------------------------------------------------------------------- ARMOR
// 18 level pieces: 10 Common by level, 4 Peakforged (Phase 4), 4 Stormforged
// (Phase 5). Plus 3 class weapons, 9 rarity pieces, and 8 epic weapons
// (famous-weapon-inspired, renamed). Every effect is plain
// words and never blocks a workout, quest, check-in, or retest.

export const ARMOR: ArmorPiece[] = [
  { id: 'travelers-boots', name: "Traveler's Boots", tier: 'Common', how: 'Finish your first workout.', effect: 'Steadier steps. Your walks feel a little easier.', tip: "The first workout is the hardest one to start. Put it on the calendar like an appointment and keep the bar low." },
  { id: 'apprentice-gloves', name: 'Apprentice Gloves', tier: 'Common', how: 'Reach Level 2.', effect: 'Better grip. Dumbbells feel more secure in your hands.', tip: "Grip the dumbbells firmly, not white-knuckle tight. Squeeze, lift, and set them down with control." },
  { id: 'sturdy-belt', name: 'Sturdy Belt', tier: 'Common', how: 'Reach Level 3.', effect: 'A braced core. Your lifts feel more solid.', tip: "Brace like someone is about to poke you in the stomach. That brace protects every lift you do." },
  { id: 'trail-cloak', name: 'Trail Cloak', tier: 'Common', how: 'Reach Level 4.', effect: 'Warm on cold mornings. You recover a little faster between sets.', tip: "Rest between sets is part of the workout. Walk around, breathe slowly, then go again." },
  { id: 'iron-bracers', name: 'Iron Bracers', tier: 'Common', how: 'Reach Level 5.', effect: 'Stronger wrists. Presses feel more stable.', tip: "Keep your wrists straight when you press, like you are punching the ceiling. Bent wrists leak strength." },
  { id: 'wanderers-helm', name: "Wanderer's Helm", tier: 'Common', how: 'Reach Level 6.', effect: 'Clear focus. You remember your cues on every rep.', tip: "Pick one cue per set, like chest up or push the floor away. One thought beats five." },
  { id: 'sturdy-pauldrons', name: 'Sturdy Pauldrons', tier: 'Common', how: 'Reach Level 7.', effect: 'Shoulders sit tall. Your posture holds through the day.', tip: "Stand tall before every set. Shoulders down and back, ribs down, then lift." },
  { id: 'trail-leggings', name: 'Trail Leggings', tier: 'Common', how: 'Reach Level 8.', effect: 'Springy legs. Stairs feel shorter than they used to.', tip: "Stairs are free training. Take them when you can, one step at a time, handrail only if you need it." },
  { id: 'guardians-tabard', name: "Guardian's Tabard", tier: 'Common', how: 'Reach Level 9.', effect: 'A calm chest. Your breathing stays steady under load.', tip: "Breathe in before the rep, brace, then breathe out through the hard part. Steady breathing, steady reps." },
  { id: 'veterans-chestplate', name: "Veteran's Chestplate", tier: 'Common', how: 'Reach Level 10.', effect: 'A strong heart. You finish workouts with energy to spare.', tip: "Ten levels means the habit is built. Protect it: same days, same time, week after week." },
  { id: 'peakforged-helm', name: 'Peakforged Helm', tier: 'Rare', set: 'Peakforged', how: 'Unlock Phase 4.', effect: 'Mountain focus. Heavy sets feel less scary.', tip: "Heavy work is earned, not rushed. Warm up with lighter sets and save the big effort for when you are ready." },
  { id: 'peakforged-chestplate', name: 'Peakforged Chestplate', tier: 'Rare', set: 'Peakforged', how: 'Finish your first Phase 4 workout.', effect: 'A braced torso. Your heavy lifts stay tight and safe.', tip: "On heavy days, form is the whole job. If the form breaks, the set is done, no matter the number." },
  { id: 'peakforged-greaves', name: 'Peakforged Greaves', tier: 'Rare', set: 'Peakforged', how: 'Finish 4 Phase 4 workouts.', effect: 'Strong legs. Your squat and deadlift keep climbing.', tip: "Strong legs carry everything else. Squat and hinge with control and the rest of life gets easier." },
  { id: 'peakforged-gauntlets', name: 'Peakforged Gauntlets', tier: 'Rare', set: 'Peakforged', how: 'Reach Phase 4 with a personal record on the books.', effect: 'An iron grip. The bar stays put in your hands.', tip: "A PR is a test, not a workout. Test rarely, train often, and leave a rep in the tank most days." },
  { id: 'stormforged-helm', name: 'Stormforged Helm', tier: 'Legendary', set: 'Stormforged', how: 'Unlock Phase 5.', effect: 'Lightning focus. Fast reps stay clean and controlled.', tip: "Fast only counts when it is clean. Speed with sloppy form is just practice at being sloppy." },
  { id: 'stormforged-chestplate', name: 'Stormforged Chestplate', tier: 'Legendary', set: 'Stormforged', how: 'Finish your first Phase 5 workout.', effect: 'Storm-strong core. Explosive moves stay safe.', tip: "Power starts from the ground. Push hard through your feet and let the strength travel up." },
  { id: 'stormforged-greaves', name: 'Stormforged Greaves', tier: 'Legendary', set: 'Stormforged', how: 'Finish 4 Phase 5 workouts.', effect: 'Quick feet. You move fast and land steadily.', tip: "Land softly and quietly. If your landing is loud, the jump was too much for today." },
  { id: 'stormforged-gauntlets', name: 'Stormforged Gauntlets', tier: 'Legendary', set: 'Stormforged', how: 'Reach Phase 5 with a personal record on the books.', effect: 'A thunder grip. Power moves feel sharp and strong.', tip: "Power fades fast, so rest longer between hard sets. Fresh reps build power, tired reps just build fatigue." },
  { id: 'blade-long-game', name: 'Blade of the Long Game', tier: 'Rare', set: 'Class weapon', how: 'Guardian weapon. Set 3 personal records as a Guardian. Once earned, any class can equip it.', effect: 'Patience made sharp. Your progress adds up, week after week.', tip: "Records come from boring weeks done well. Add a little weight or one more rep, then repeat." },
  { id: 'bow-steady-steps', name: 'Bow of Steady Steps', tier: 'Rare', set: 'Class weapon', how: 'Ranger weapon. Hold a balance stand for 30 seconds as a Ranger. Once earned, any class can equip it.', effect: 'True aim. Your balance holds longer with every try.', tip: "Balance is a skill, and skills need practice. A minute a day near the counter beats one long session a week." },
  { id: 'staff-deep-rest', name: 'Staff of Deep Rest', tier: 'Rare', set: 'Class weapon', how: 'Spellweaver weapon. Check in 7 days in a row as a Spellweaver. Once earned, any class can equip it.', effect: 'Rest made powerful. Good sleep fuels your next workout.', tip: "Sleep is where the workout pays off. Guard your bedtime like you guard your training days." },
  { id: 'trailwarden-cloak', name: 'Trailwarden Cloak', tier: 'Rare', how: 'Finish 3 workouts in total.', effect: 'The road trusts you. Showing up feels easier to keep.', tip: "Three workouts in, you have a rhythm started. Keep showing up and motivation matters a lot less." },
  { id: 'ember-shortblade', name: 'Ember Shortblade', tier: 'Rare', how: 'Set 3 personal records.', effect: 'A warm edge. Your best lifts burn a little brighter.', tip: "Write your numbers down. You cannot beat a record you do not remember." },
  { id: 'riverstep-boots', name: 'Riverstep Boots', tier: 'Rare', how: 'Hit 150 credited cardio minutes in one week.', effect: 'Light feet. Long walks feel like nothing.', tip: "Easy cardio should feel easy. If you can talk in full sentences, you are in the right zone." },
  { id: 'sunforged-chestplate', name: 'Sunforged Chestplate', tier: 'Legendary', how: 'Finish Phase 2.', effect: 'Morning light in your chest. You wake up ready to move.', tip: "Finishing a phase means your body is ready for more. Trust the order: control first, then load." },
  { id: 'stormcaller-longbow', name: 'Stormcaller Longbow', tier: 'Legendary', how: 'Defeat your first boss round.', effect: 'Thunder on your side. Boss rounds feel winnable.', tip: "Boss rounds are just check-ins with a costume. Show up daily and the boss takes care of itself." },
  { id: 'gauntlets-many-wins', name: 'Gauntlets of Many Wins', tier: 'Legendary', how: 'Earn 8 badges.', effect: 'Hands that have done the work. Every win is written on them.', tip: "Small wins stack. A walk, a check-in, a good night of sleep. Count them all." },
  { id: 'voidforged-greatblade', name: 'Voidforged Greatblade', tier: 'Mythical', how: 'Defeat your first 3 boss rounds.', effect: 'A blade that has seen every boss fall. Nothing on the road scares you now.', tip: "You have beaten hard weeks before. On the next one, shrink the goal instead of quitting." },
  { id: 'mantle-long-road', name: 'Mantle of the Long Road', tier: 'Mythical', how: 'Finish 25 workouts.', effect: 'The road is yours. Twenty-five workouts prove you show up.', tip: "Twenty-five workouts is proof, not luck. The plan now is simple: keep the streak of weeks going." },
  { id: 'circlet-full-journey', name: 'Circlet of the Full Journey', tier: 'Mythical', how: 'Unlock Phase 5.', effect: 'A crown for the whole journey. You earned every step of it.', tip: "You built the base, the strength, and now the power. Each phase made the next one possible." },
  // Stretch gear: one new set per stretch after the first, plus three
  // pieces. Legendary and Mythical pieces stay hidden until earned.
  { id: 'emberforged-helm', name: 'Emberforged Helm', tier: 'Rare', set: 'Emberforged', how: 'Defeat the Week 16 boss round.', effect: 'Warm focus. The Highlands feel less steep.', tip: "Hard stretches end. When training feels steep, cut the workout in half instead of skipping it." },
  { id: 'emberforged-chestplate', name: 'Emberforged Chestplate', tier: 'Rare', set: 'Emberforged', how: 'Finish the second stretch: pass the Week 24 retest with clean form, approved by Derek.', effect: 'A strong chest. Getting stronger feels normal now.', tip: "You made getting stronger feel normal. Keep the same days and let time work." },
  { id: 'emberforged-greaves', name: 'Emberforged Greaves', tier: 'Rare', set: 'Emberforged', how: 'Set 10 personal records.', effect: 'Legs that keep a record of every PR.', tip: "Ten records means the system works. Small jumps, logged honestly, beat big jumps guessed at." },
  { id: 'tideforged-helm', name: 'Tideforged Helm', tier: 'Rare', set: 'Tideforged', how: 'Defeat the Week 28 boss round.', effect: 'Clear head in the storm. Heavy sets stay steady.', tip: "When life gets stormy, train lighter, not never. An easy session keeps the habit alive." },
  { id: 'tideforged-chestplate', name: 'Tideforged Chestplate', tier: 'Rare', set: 'Tideforged', how: 'Finish the third stretch: pass the Week 36 retest with clean form, approved by Derek.', effect: 'Storm-steady. You hold your form when the work gets hard.', tip: "Form under fatigue is the real test. Slow the reps down when they start to get ugly." },
  { id: 'tideforged-greaves', name: 'Tideforged Greaves', tier: 'Rare', set: 'Tideforged', how: 'Finish 40 workouts.', effect: 'Legs with forty workouts behind them.', tip: "Forty workouts in, recovery matters more, not less. Sleep and protein are part of the program." },
  { id: 'summitforged-helm', name: 'Summitforged Helm', tier: 'Rare', set: 'Summitforged', how: 'Defeat the Week 40 boss round.', effect: 'Summit focus. The top is in sight.', tip: "Near the top, patience wins. The last stretch is climbed one steady week at a time." },
  { id: 'summitforged-chestplate', name: 'Summitforged Chestplate', tier: 'Rare', set: 'Summitforged', how: 'Finish the fourth stretch: pass the Week 48 retest with clean form, approved by Derek.', effect: 'A peak chest. A long stretch of training sits behind every rep.', tip: "Take an easier week when you need it so you can keep going for years." },
  { id: 'summitforged-greaves', name: 'Summitforged Greaves', tier: 'Rare', set: 'Summitforged', how: 'Finish 50 workouts.', effect: 'Fifty workouts. The road is worn smooth under your feet.', tip: "Fifty workouts. At this point you are not trying to be consistent; you just are. Protect the routine." },
  { id: 'crown-year', name: 'Crown of the Summit', tier: 'Mythical', how: 'Finish the final stretch: pass the last review retest with clean form, approved by Derek.', effect: 'A crown for a long road, well walked.', tip: "A retest is a report card, not a judgment. Whatever it says, it tells us what to train next." },
  { id: 'cloak-year', name: 'Cloak of Twenty Wins', tier: 'Legendary', how: 'Earn 20 badges.', effect: 'Twenty wins sewn into one cloak.', tip: "Twenty badges means twenty different kinds of effort. Variety keeps training fresh and joints happy." },
  { id: 'boots-year', name: 'Boots of Two Thousand Minutes', tier: 'Legendary', how: 'Log 2,000 credited cardio minutes in total.', effect: 'Two thousand minutes of moving. Your heart knows the road.', tip: "Two thousand minutes of cardio. Your heart and legs thank you every time you climb stairs." },
  // Epic weapons: inspired by famous weapons from popular movies and
  // shows, renamed so nothing here uses a movie, show, or brand name.
  // Legendary and Mythical, so they stay hidden until earned.
  { id: 'epic-excalibur', name: 'Excalibur, Sword of the Stone', tier: 'Mythical', set: 'Epic weapons', how: 'Defeat 5 boss rounds.', effect: 'A sword pulled from stone. Boss rounds feel winnable, because you have done it five times.', tip: "Five boss rounds down. Hard things are just daily things done long enough." },
  { id: 'epic-stormhammer', name: 'Stormhammer Mjolnir', tier: 'Legendary', set: 'Epic weapons', how: 'Set 5 personal records.', effect: 'Thunder in your hands. Your heavy lifts hit harder and steadier.', tip: "Heavy lifts reward setup. Feet planted, grip set, brace hard, then pull." },
  { id: 'epic-starforged-blade', name: 'Starforged Blade', tier: 'Legendary', set: 'Epic weapons', how: 'Finish 15 workouts.', effect: 'A blade that hums with light. Fifteen workouts, and it is yours.', tip: "Fifteen workouts is where most people quit. You did not. That is the whole secret." },
  { id: 'epic-windrunner-bow', name: 'Windrunner Bow', tier: 'Legendary', set: 'Epic weapons', how: 'Hold a balance stand for 45 seconds.', effect: 'An arrow that finds its mark. Balance you can trust on one leg.', tip: "Forty-five seconds on one leg is real balance. Keep practicing both sides, the weak side needs it most." },
  { id: 'epic-starfall-staff', name: 'Starfall Staff', tier: 'Legendary', set: 'Epic weapons', how: 'Check in 14 days in a row.', effect: 'A glowing crystal orb at the end of a gnarled staff. Showing up every day is the real magic.', tip: "Fourteen check-ins in a row. Awareness is a training tool: what you track, you improve." },
  { id: 'epic-vanguard-shield', name: 'Vanguard Shield', tier: 'Mythical', set: 'Epic weapons', how: 'Earn 12 badges.', effect: 'A shield that has seen twelve wins. Nothing gets through.', tip: "Twelve badges, twelve proofs. On a low day, read the list instead of trusting the mood." },
  { id: 'epic-truthbound-lasso', name: 'Truthbound Lasso', tier: 'Legendary', set: 'Epic weapons', how: 'Log sleep 30 times.', effect: 'A rope that only tells the truth: rest is part of training.', tip: "Thirty nights logged tells the truth about recovery. Fix sleep first and energy follows." },
  { id: 'epic-shadowstep-dagger', name: 'Shadowstep Dagger', tier: 'Mythical', set: 'Epic weapons', how: 'Reach Level 12.', effect: 'Quick and quiet. Twelve levels of showing up, in one small blade.', tip: "Twelve levels of showing up. Quiet consistency beats loud effort every time." },
  { id: 'epic-feral-claws', name: 'Feral Claws', tier: 'Mythical', set: 'Epic weapons', how: 'Defeat 3 boss rounds.', effect: 'Three sharp claws, quick and fierce. For the days you need to fight through.', tip: "Some days you fight through, some days you scale back. Knowing which day it is is the skill." },
  // Epic helmets: famous helmets, retold, same rule as the epic
  // weapons, no movie, show, or brand names anywhere, in UI or
  // code. Names must include "Helm" so armorKind() in equip.ts
  // reads them as helms (a "Crown of the ..." name would read as
  // a crown instead). Legendary and Mythical stay hidden until earned.
  { id: 'epic-helm-mountain-king', name: 'Helm of the Mountain King', tier: 'Mythical', set: 'Epic helmets', how: 'Defeat 6 boss rounds.', effect: 'A crown of stone and gold, worn by the king under the mountain. Six boss rounds bow to it.', tip: "Six boss rounds. You do not need to feel ready. You need a plan and a start time." },
  { id: 'epic-helm-horned-north', name: 'Horned Helm of the North', tier: 'Legendary', set: 'Epic helmets', how: 'Finish 20 workouts.', effect: 'Two curved horns, a cold wind at your back. Twenty workouts of northern grit.', tip: "Twenty workouts of grit. Cold mornings and busy weeks included. That is what counts." },
  { id: 'epic-helm-dragonlord', name: 'Helm of the Dragonlord', tier: 'Legendary', set: 'Epic helmets', how: 'Reach Level 11.', effect: 'Scales and fire, tempered into steel. Eleven levels of showing up.', tip: "Eleven levels in, the basics still run the show: squat, hinge, push, pull, carry, walk." },
  { id: 'epic-helm-winged-swift', name: 'Winged Helm of the Swift', tier: 'Rare', set: 'Epic helmets', how: 'Hold a balance stand for 60 seconds.', effect: 'Small wings at the temples. Sixty seconds on one leg, steady as a hawk.', tip: "Sixty seconds on one leg. Balance like that protects you on trails, curbs, and icy steps." },
  { id: 'epic-helm-first-light', name: 'Helm of the First Light', tier: 'Mythical', set: 'Epic helmets', how: 'Check in 30 days in a row.', effect: 'Dawn on polished steel. Thirty days of showing up, and the light is yours.', tip: "Thirty days in a row. The routine runs itself now. Keep the mornings simple and it stays that way." },
];

// ---------------------------------------------------------------- NUTRITION

export const NUTRITION: {
  protein: NutritionSection;
  carbs: NutritionSection;
  fats: NutritionSection;
  fiber: NutritionSection;
} = {
  protein: {
    title: 'Protein',
    short: 'Protein builds and repairs muscle. Aim for 0.7 to 1 gram per pound of goal body weight each day.',
    detail:
      'Protein cannot be stored, so daily intake matters. Spread it across your meals instead of eating it all at once. A palm-sized portion at each meal gets most people close. Portions scale with size: bigger people need bigger portions.',
    sources: ['Chicken breast', 'Eggs', 'Greek yogurt', 'Cottage cheese', 'Tuna', 'Lean ground beef', 'Tofu', 'Lentils'],
  },
  carbs: {
    title: 'Carbs',
    short: 'Carbs are fuel for workouts and daily life. Choose whole, slow foods most of the time.',
    detail:
      'Carbs are not the enemy. They give your muscles energy to train and recover. Whole carbs with fiber keep you full longer than white bread and sweets. Eat more on training days, a little less on rest days, and stop when you feel satisfied, about 80 percent full.',
    sources: ['Oats', 'Brown rice', 'Sweet potatoes', 'Whole wheat bread', 'Beans', 'Fruit', 'Quinoa'],
  },
  fats: {
    title: 'Healthy Fats',
    short: 'Healthy fats do not make you fat. Excess calories do.',
    detail:
      'Fat helps your hormones, your brain, and your joints. A little healthy fat at meals helps you feel full and satisfied. What adds body fat is eating more total calories than you burn, over time, not fat by itself.',
    sources: ['Olive oil', 'Avocados', 'Nuts', 'Salmon', 'Seeds', 'Nut butter'],
  },
  fiber: {
    title: 'Fiber',
    short: 'Fiber keeps you full and keeps digestion steady. About 25 grams a day for women, about 38 grams a day for men.',
    detail:
      'Fiber is the quiet helper in weight loss. It slows digestion, steadies energy, and helps a smaller meal feel like enough. Add it slowly and drink water with it, or your stomach will complain.',
    sources: ['Oats', 'Beans', 'Lentils', 'Berries', 'Apples', 'Broccoli', 'Whole wheat bread', 'Chia seeds'],
  },
};

// ---------------------------------------------------------------------- FAQS

export const FAQS: Faq[] = [
  {
    q: 'How many rest days do I need between strength days?',
    a: 'Take 1 to 2 rest days between strength days. The gym gives the stimulus, recovery builds on it. Rest days can still include an easy walk.',
  },
  {
    q: 'How much protein should I eat?',
    a: 'Aim for 0.7 to 1 gram of protein per pound of goal body weight each day. Spread it across your meals. Protein cannot be stored, so daily intake matters.',
  },
  {
    q: 'What do I do if a move hurts?',
    a: 'Stop the move. Sharp, new, or worsening pain is a sign to see a doctor or physical therapist. Derek cannot fix, treat, diagnose, or cure pain. Try the regression or swap instead, and tell Derek what happened.',
  },
  {
    q: 'What if I miss a workout?',
    a: 'Nothing bad happens. Do the next workout when you can, and keep going. One missed session never ruins a week. If you miss a whole week, start again with the current week, not from the beginning.',
  },
  {
    q: 'Do I have to count calories?',
    a: 'No. The app does not count calories by default. Eat whole foods, stop when you feel satisfied at about 80 percent full, and hit your protein target. A rough calorie estimate is available only if Derek turns it on for you, and it is a starting guess to adjust as you progress or regress.',
  },
  {
    q: 'Do I have to film myself for the assessment?',
    a: 'No. Filming is optional, and there is always a Skip button that never blocks you from finishing. Videos help Derek see your form, but the assessment works fine without them.',
  },
  {
    q: 'How do check-ins work?',
    a: 'Your daily check-in is in the app. You complete your tasks in the app, then log how it went. You can also pick live video calls with Derek: 30 minutes each, at most once a week, 1, 2, 3, or 4 a month. You request times in the app, Derek confirms the time and sends the call link. The app itself does not do the video call.',
  },
  {
    q: 'How fast does Derek reply to check-ins?',
    a: 'Within one business day. If you check in on a weekend, expect a reply by the next business day.',
  },
  {
    q: 'What do XP, mana, and HP mean?',
    a: 'XP means points, earned for showing up, and they raise your guardian level. Mana is the fuel for your spells: you earn it from daily things, it refills each day up to 10, and you spend it to cast. HP means health. Your guardian Health (HP) bar shows recovery from sleep, energy, and soreness, and low HP just points at rest or a lighter day. The boss has its own HP bar, and that one drops when your spells land.',
  },
  {
    q: 'What does tempo 4/2/1 mean?',
    a: 'Tempo is the speed of a rep. 4/2/1 means lower for 4 seconds, pause for 2, lift for 1. The lowering part is the slow part.',
  },
  {
    q: 'What is a deload week?',
    a: 'A planned easier week: lighter weights and fewer sets, so your body can catch up before your retest. Easier on purpose is still training.',
  },
  {
    q: 'What do Inhibit, Lengthen, Activation, and Integration mean?',
    a: 'They are the four steps of your movement warm-up. Inhibit calms a tight muscle down with a foam roller. Lengthen stretches it. Activation wakes up the muscles that should do the work. Integration puts it together in a full move.',
  },
  {
    q: 'What does provisional mean?',
    a: 'Not final yet. Your starting phase is provisional until Derek reviews your assessment and approves it. Then your workouts unlock and your first week begins.',
  },
];

// ---------------------------------------------------------------- GOAL TYPES

export const GOAL_TYPES: GoalTypeInfo[] = [
  { id: 'weight-loss', label: 'Lose weight', measures: 'Body weight, waist measurement, and how your clothes fit.', nextMilestone: 'Lose your first 5 pounds.' },
  { id: 'stronger', label: 'Get stronger', measures: 'Your best lifts and how many reps you can do.', nextMilestone: 'Set your first personal record.' },
  { id: 'move-better', label: 'Move better', measures: 'Your assessment findings and how daily moves feel.', nextMilestone: 'Clear your first assessment finding.' },
  { id: 'balance', label: 'Improve balance', measures: 'Your one-leg balance hold in seconds, left and right.', nextMilestone: 'Hold 30 seconds on each leg.' },
  { id: 'cardio', label: 'Improve cardio', measures: 'Minutes of Zone 2 cardio per week.', nextMilestone: 'Hit 150 minutes in one week.' },
  { id: 'endurance', label: 'Build endurance', measures: 'How long you can walk, hike, or ride without stopping.', nextMilestone: 'Walk 30 minutes without a break.' },
  { id: 'consistency', label: 'Stay consistent', measures: 'Workouts finished per week and check-in streaks.', nextMilestone: 'Finish 3 workouts in one week.' },
  { id: 'sleep', label: 'Sleep and recover better', measures: 'Sleep hours and morning energy on check-ins.', nextMilestone: 'Sleep 7 hours, 5 nights in a row.' },
  { id: 'eat-better', label: 'Eat better', measures: 'Protein at most meals, whole foods most of the time, and eating until satisfied.', nextMilestone: 'Eat protein at most meals for a full week.' },
  { id: 'own-words', label: 'Something else, in my own words', measures: 'Whatever you write down, tracked your way.', nextMilestone: 'Write your goal and pick your first small step.' },
];

// Goal finisher: a small optional add-on at the end of a workout, tied to
// the client's main goal. Only on a workout day, only after the last move,
// +5 XP, once per workout. It never moves the phase, the corrective order,
// or the rest between strength days. Own-words goals have no finisher.
export const GOAL_FINISHERS: Record<string, { name: string; text: string }> = {
  'weight-loss': { name: 'Easy walk', text: '5-minute easy walk after the workout.' },
  stronger: { name: 'Slow finish', text: 'One slow set of 5 bodyweight squats, easy pace.' },
  'move-better': { name: 'Long stretch', text: '2 minutes stretching the tightest area from your warm-up.' },
  balance: { name: 'Steady finish', text: '1-minute single-leg hold each side. Hold a chair if you need it.' },
  cardio: { name: 'Easy walk', text: '5-minute easy walk after the workout.' },
  endurance: { name: 'Easy walk', text: '5-minute easy walk after the workout.' },
  consistency: { name: 'Plan tomorrow', text: 'Write down tomorrow\'s workout time before you leave.' },
  sleep: { name: 'Slow breathing', text: '2 minutes of slow breathing, in through the nose, out slowly.' },
  'eat-better': { name: 'Plan protein', text: 'Drink a glass of water and plan tomorrow\'s protein.' },
};

// ------------------------------------------------------------------- PRICING

export const PRICES: PriceOption[] = [
  { label: 'Monthly', price: 150, note: 'per month' },
  { label: '3 months prepaid', price: 420, note: 'Save $30 over monthly' },
  { label: '6 months prepaid', price: 810, note: 'Save $90 over monthly' },
  { label: '12 months prepaid', price: 1530, note: 'Save $270 over monthly' },
  { label: 'Household, each', price: 135, note: 'per month, per person, same household' },
];

export const TRIAL_DAYS = 14;
// Beta code value is server-side only (env/settings). Never hardcode it client-side.
export const BETA_USES = 25;
export const BETA_EXPIRES = '2027-02-19';

// ---------------------------------------------------------------------- HIIT

export const HIIT: { examples: string[]; precautions: string[] } = {
  examples: [
    'Bike intervals: 30 seconds hard, 90 seconds easy, repeat 4 to 6 times.',
    'Hill or incline walk: 1 minute brisk uphill, 2 minutes easy, repeat 4 to 6 times.',
    'Rower intervals: 30 seconds hard, 90 seconds easy, repeat 4 to 6 times.',
    'Elliptical intervals: 1 minute hard, 2 minutes easy, repeat 4 to 6 times.',
    'Pool intervals: 1 length fast, 1 length easy, repeat 4 to 6 times.',
    'Talk test: during the hard part you should only manage a few words. During the easy part you should be able to talk in full sentences. That is the whole intensity guide. No heart rate number to chase.',
  ],
  precautions: [
    'Always warm up for 5 minutes and cool down for 5 minutes.',
    'Do high-intensity work 1 to 2 times a week at most, and only once Derek has cleared you for it.',
    'Stop and rest if you feel chest pain, dizziness, or unusual shortness of breath.',
    'Check with your doctor first if you have a heart condition or high blood pressure.',
    'If you take a beta blocker or any medicine that slows your heart rate, your heart rate will not show how hard you are working. Use the talk test, and check with your doctor before high-intensity work.',
    'Start with low-impact options like the bike, pool, or incline walk.',
    'If a move hurts your joints, swap to a joint-friendly option or back to Zone 2 cardio.',
  ],
};

// -------------------------------------------------------------------- WEEK 13

export const WEEK13: { title: string; text: string; options: string[] } = {
  title: 'Week 13: Keep Going',
  text: 'You finished 12 weeks. Nothing resets. Your retest shows what changed, and the next stretch of the road begins from there. Pick what comes next.',
  options: [
    'Pick a new goal and keep training.',
    'Ask Derek for your next plan.',
    'Retest and start the next stretch.',
  ],
};

// ------------------------------------------------------- ASSESSMENT QUESTIONS

export const ASSESSMENT_QUESTIONS: { questions: string[]; parq: string[] } = {
  questions: [
    'What is your main goal for the next 12 weeks?',
    'What is your health and training history?',
    'How much training experience do you have, and what have you done before?',
    'Do you have any aches, pains, or old injuries I should know about?',
    'Do you have any health flags, like high blood pressure, diabetes, or a heart condition?',
    'What equipment do you have at home or at the gym?',
    'What space do you have to train in?',
    'How much time can you train each week, and on which days?',
  ],
  parq: [
    'Has your doctor ever said you have a heart condition and should only do physical activity your doctor recommends?',
    'Do you feel pain in your chest when you do physical activity?',
    'In the past month, have you had chest pain when you were not doing physical activity?',
    'Do you lose your balance because of dizziness, or have you ever lost consciousness?',
    'Do you have a bone or joint problem that could be made worse by a change in your physical activity?',
    'Is your doctor currently prescribing drugs for your blood pressure or heart condition?',
    'Do you have high blood pressure?',
    'Do you have diabetes?',
    'Are you pregnant, or could you be pregnant?',
    'Have you had a recent injury or surgery?',
    'Do you know of any other reason you should not do physical activity?',
  ],
};

// ------------------------------------------- ASSESSMENT EXAMPLE DEMOS
// Text demos for each assessment move. There is no playable example video
// Assessment example videos. These are Derek's own clips from the posts he
// filmed: overhead squat, single-leg squat, postural assessment, and balance
// hold. The shoulder-check clip is NOT used here, it is not an assessment.
// The front-view squat clip is NOT used for the overhead squat, it shows
// arms crossed over the chest, not arms overhead.

export interface AssessmentExample {
  id: string;
  title: string;
  whatToDo: string[];
  goodForm: string;
  videoUrl: string;
}

export const ASSESSMENT_EXAMPLES: AssessmentExample[] = [
  {
    id: 'overhead-squat',
    title: 'Overhead Squat',
    whatToDo: [
      'Stand with feet about shoulder-width apart, toes pointing slightly out.',
      'Raise both arms straight overhead, elbows soft, palms facing each other.',
      'Sit back and down like you are sitting into a chair. Lower slowly for 3 to 4 seconds.',
      'Go as low as you can with your heels down and your chest up, then stand back up.',
    ],
    goodForm: 'Good form looks like heels staying down, knees tracking over toes, arms staying up, and a slow lowering.',
    videoUrl: 'https://www.youtube.com/watch?v=qlVImbnRld0',
  },
  {
    id: 'single-leg-squat',
    title: 'Single-Leg Squat',
    whatToDo: [
      'Stand near something stable you can touch if you wobble.',
      'Lift one foot just off the floor and hold your arms out in front of you.',
      'Bend the standing knee a little and sit back. Lower slowly for 3 to 4 seconds.',
      'Come back up the same way. Do one side, then the other.',
    ],
    goodForm: 'Good form looks like the standing knee tracking over the toes, hips level, and a slow, controlled lowering.',
    videoUrl: 'https://www.youtube.com/watch?v=Jx7HDp84MG4',
  },
  {
    id: 'postural-assessment',
    title: 'Postural Assessment',
    whatToDo: [
      'Stand tall and relaxed, arms at your sides, feet about shoulder-width apart.',
      'Look straight ahead and breathe normally. Do not pose or pull yourself up.',
      'Derek looks at your head, shoulders, hips, knees, and feet from the front, side, and back.',
      'Note anything that looks uneven, like one shoulder higher than the other.',
    ],
    goodForm: 'Good posture looks like head over shoulders, shoulders over hips, and weight even on both feet.',
    videoUrl: 'https://www.youtube.com/watch?v=TLg2juA9phk',
  },
  {
    id: 'balance-baseline',
    title: 'Balance Baseline',
    whatToDo: [
      'Stand near something stable, like a chair or a wall.',
      'Lift one foot just off the floor and hold still.',
      'Count the seconds until you put your foot down or wobble too much to hold it.',
      'Do one side, then the other. Stop if you feel unsteady.',
    ],
    goodForm: 'Good balance looks like standing still, hips level, and arms relaxed at your sides.',
    videoUrl: 'https://www.youtube.com/watch?v=BIfbvOuRRWw',
  },
];

// ----------------------------------------------------------- PHASE RECOMMENDER

export function recommendPhase(
  findingsCount: number,
  experience: 'new' | 'some' | 'regular',
  yearsTraining: 'under1' | '1to3' | 'over3',
  forms: { squatForm: FormRating; hingeForm: FormRating; benchForm: FormRating },
  opts?: {
    balanceMinSec?: number | null;
    age?: number | null;
    healthFlagCount?: number;
    contraindicationCount?: number;
  },
): { phase: 1 | 2 | 3; reason: string } {
  const allGood =
    forms.squatForm === 'good' && forms.hingeForm === 'good' && forms.benchForm === 'good';
  const anyPoor =
    forms.squatForm === 'poor' || forms.hingeForm === 'poor' || forms.benchForm === 'poor';
  const healthCount = Math.max(0, opts?.healthFlagCount || 0);
  const contraCount = Math.max(0, opts?.contraindicationCount || 0);
  const hasHealthFlags = healthCount > 0 || contraCount > 0;
  // A blank balance field is not a zero. Only a measured balance
  // under 10 seconds counts against placement, so an unmeasured
  // client is never locked into Phase 1 by an empty box, and a
  // measured 3 second hold never starts above Phase 1.
  const balanceMeasured = opts?.balanceMinSec != null && Number.isFinite(opts.balanceMinSec) && opts.balanceMinSec > 0;
  const balanceLow = balanceMeasured && (opts?.balanceMinSec as number) < 10;
  const olderWithFlags = (opts?.age ?? 0) >= 65 && (findingsCount > 0 || hasHealthFlags);

  if (anyPoor) {
    return {
      phase: 1,
      reason:
        'One of your main lifts needs form work first, so you start in Phase 1. Slow, controlled work cleans up the pattern before any heavier lifting.',
    };
  }
  if (balanceLow) {
    return {
      phase: 1,
      reason:
        'Your balance hold was under 10 seconds, so you start in Phase 1. Slow, controlled work builds balance and joint control first.',
    };
  }
  if (olderWithFlags) {
    return {
      phase: 1,
      reason:
        'With your assessment findings and health flags, you start in Phase 1. Slow, controlled work builds the base first, and Derek reviews your plan before anything heavier.',
    };
  }
  if (findingsCount > 0) {
    return {
      phase: 1,
      reason:
        'Your assessment found movement patterns to clean up first, so you start in Phase 1. Slow, controlled work builds the base that heavier phases need.',
    };
  }
  if (experience === 'new') {
    return {
      phase: 1,
      reason:
        'You are new to training, so you start in Phase 1. Slow, controlled work teaches good form before any heavier lifting.',
    };
  }
  // Health flags cap the start at Phase 2. Phase 3 is heavier
  // loading, and nobody with a flagged condition starts there on a
  // self-report. Derek can move a client up after review.
  if (experience === 'regular' && yearsTraining === 'over3' && allGood && !hasHealthFlags) {
    return {
      phase: 3,
      reason:
        'Your screen was clean, you train regularly with a long stretch of training behind you, and your form looked good on all three lifts. You start in Phase 3.',
    };
  }
  return {
    phase: 2,
    reason: hasHealthFlags
      ? 'Your screen was clean and you have some training experience, so you start in Phase 2. With your health flags, Phase 2 is the starting cap until Derek reviews your plan.'
      : 'Your screen was clean and you have some training experience, so you start in Phase 2. It builds on what you already know with heavier, controlled work.',
  };
}
