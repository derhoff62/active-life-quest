// Guided Today (Derek, Dec 19, 2026): one obvious list, in the right
// order, so a client never has to guess what to do today. Pure logic:
// the component renders what this returns, and the verification script
// checks the order and the states without a browser.
//
// Order: 1 check-in (sleep and energy set the day), 2 corrective,
// 3 the main work (workout, or walk / balance on rest, light, severe,
// and pending days), 4 protein and food when nutrition is on,
// 5 steps, water, or a quest, 6 wind down for sleep.
// Done states come from the logs themselves. A skip is recorded as a
// quest entry (kind 'guided-skip', text = step id) so Derek can see it
// and it never re-nags that day. Pain blocks the movement steps.
import type { ProfileDoc } from './store';
import { isTodayLocal, localDayKey, loggedToday } from './store';
import { journalDaysLogged, nutritionPlateauVisible } from './nutritionPlateau';

export type GuidedStepId = 'checkin' | 'corrective' | 'main' | 'nutrition' | 'nutrition-check' | 'daily' | 'winddown';
// 'later' is for tonight's wind-down before evening: it is on the
// list, but it is never the big next step in the morning and it
// cannot be skipped before its time.
export type GuidedStatus = 'done' | 'skipped' | 'blocked' | 'todo' | 'later';

export interface GuidedAction {
  label: string;
  tab: 'today' | 'train' | 'health';
  section?: string;
  anchor?: string;
}

export interface GuidedStep {
  id: GuidedStepId;
  title: string;
  why: string;
  minutes: string;
  status: GuidedStatus;
  note?: string;
  action: GuidedAction;
}

export interface GuidedContext {
  assessmentDone: boolean;
  assessmentPending: boolean;
  severeBlock: boolean;
  painActive: boolean;
  painLine?: string;
  restDay: boolean;
  recoveryTier: 'good' | 'ok' | 'bad' | 'none' | 'pain';
  workoutTitle?: string;
  workoutMinutes?: number;
  correctiveInWorkoutMinutes: number;
  correctiveSeparateMinutes: number;
  correctiveFullMinutes: number;
}

function questToday(doc: ProfileDoc, kind: string): boolean {
  return loggedToday(doc.quests, kind);
}

function skippedToday(doc: ProfileDoc, id: GuidedStepId): boolean {
  return (doc.quests || []).some(
    (q) => (q as { kind?: string }).kind === 'guided-skip'
      && (q as { text?: string }).text === id
      && isTodayLocal(q.date),
  );
}

export function guidedTodaySteps(doc: ProfileDoc, ctx: GuidedContext): GuidedStep[] {
  const steps: GuidedStep[] = [];
  const push = (s: Omit<GuidedStep, 'status'> & { done: boolean; blocked?: boolean; later?: boolean }) => {
    const { done, blocked, later, ...rest } = s;
    const status: GuidedStatus = done ? 'done' : blocked ? 'blocked' : skippedToday(doc, s.id) ? 'skipped' : later ? 'later' : 'todo';
    steps.push({ ...rest, status });
  };

  const workoutDone = (doc.workouts || []).some((w) => isTodayLocal(w.date));
  const cardioDone = (doc.cardio || []).some((c) => isTodayLocal(c.date));
  const balanceDone = questToday(doc, 'balance-quest');
  const correctiveDone = questToday(doc, 'corrective-day');
  const restLogged = questToday(doc, 'rest-day');
  const lightDay = ctx.recoveryTier === 'bad';

  // 1. Check-in first: sleep and energy set how hard today should be.
  push({
    id: 'checkin',
    title: 'Check in: energy and soreness',
    why: 'Energy and soreness set how hard today should be. Sleep comes from your sleep log in Health, so log last night there first if it is missing.',
    minutes: 'About 1 minute',
    done: loggedToday(doc.checkins),
    action: { label: 'Do my check-in', tab: 'today', anchor: 'today-checkin' },
  });

  // 2. Corrective before strength work, time-boxed inside the workout
  // or on its own day when it does not fit.
  if (!ctx.assessmentDone) {
    push({
      id: 'corrective',
      title: 'Do your assessment',
      why: 'It sets your starting phase (your first step in the plan) and your fix-up moves.',
      minutes: '30 to 45 minutes',
      done: false,
      blocked: ctx.painActive,
      note: ctx.painActive ? ctx.painLine : undefined,
      action: ctx.painActive
        ? { label: 'Message Derek', tab: 'today', anchor: 'today-messages' }
        : { label: 'Start the assessment', tab: 'train', anchor: 'assessment-retests' },
    });
  } else if (ctx.assessmentPending) {
    push({
      id: 'corrective',
      title: 'Practice balance by a counter',
      why: 'A few seconds on each foot while Derek reviews your assessment.',
      minutes: 'About 2 minutes',
      done: balanceDone,
      blocked: ctx.painActive,
      note: ctx.painActive ? ctx.painLine : undefined,
      action: { label: 'Open the balance quest', tab: 'today', anchor: 'today-balance' },
    });
  } else if (ctx.correctiveFullMinutes <= 0) {
    push({
      id: 'corrective',
      title: 'Fix-up warm-up',
      why: 'Nothing was flagged in your assessment, so there are no fix-up moves today.',
      minutes: 'No time needed',
      done: true,
      action: { label: 'Open Train', tab: 'train' },
    });
  } else if (workoutDone && !ctx.severeBlock) {
    // Trained anyway on a rest or light day: the in-workout fix-up
    // work already happened, and the separate-day overflow belongs
    // between strength days, not stacked on after today's workout.
    push({
      id: 'corrective',
      title: 'Fix-up warm-up',
      why: 'Done inside today\'s workout. Any separate fix-up work goes on a day between strength days, not after this workout.',
      minutes: 'Done today',
      done: true,
      action: { label: 'Open Train', tab: 'train' },
    });
  } else if (ctx.severeBlock || ((ctx.restDay || lightDay) && ctx.correctiveSeparateMinutes > 0)) {
    // A separate fix-up day only exists when some corrective work
    // does not fit inside a workout (or strength is blocked). On a
    // rest or light day with no separate minutes, Train has no
    // fix-up day to log, so do not send the client hunting for one.
    // A finished workout also does not reopen this step: the
    // overflow belongs on a day between strength days, not stacked
    // on after today's workout.
    const mins = ctx.severeBlock ? ctx.correctiveFullMinutes : ctx.correctiveSeparateMinutes;
    push({
      id: 'corrective',
      title: 'Do your fix-up day (corrective work)',
      why: ctx.severeBlock
        ? 'Fix the weak spot first. This is the work that opens strength training.'
        : 'The fix-up moves that do not fit inside a workout, done on their own day.',
      minutes: `About ${Math.max(1, mins)} minute${Math.max(1, mins) === 1 ? '' : 's'}`,
      done: correctiveDone,
      blocked: ctx.painActive,
      note: ctx.painActive ? ctx.painLine : undefined,
      action: { label: 'Open my fix-up day in Train', tab: 'train' },
    });
  } else if ((ctx.restDay || lightDay) && !workoutDone) {
    push({
      id: 'corrective',
      title: 'Fix-up warm-up',
      why: 'No separate fix-up day is needed today. Your fix-up moves fit inside your next workout, so today stays a rest or light day.',
      minutes: 'No time needed today',
      done: true,
      action: { label: 'Open Train', tab: 'train' },
    });
  } else {
    push({
      id: 'corrective',
      title: 'Fix-up warm-up, inside your workout',
      why: 'These are the corrective moves from your assessment. They come first in the workout and are kept short so you still finish on time.',
      minutes: `About ${Math.max(1, ctx.correctiveInWorkoutMinutes)} minute${Math.max(1, ctx.correctiveInWorkoutMinutes) === 1 ? '' : 's'}, counted in your workout`,
      done: workoutDone || correctiveDone,
      blocked: ctx.painActive,
      note: ctx.painActive ? ctx.painLine : ctx.correctiveSeparateMinutes > 0
        ? `About ${ctx.correctiveSeparateMinutes} more minute${ctx.correctiveSeparateMinutes === 1 ? '' : 's'} go${ctx.correctiveSeparateMinutes === 1 ? 'es' : ''} on a separate fix-up day between strength days, not after this workout.`
        : undefined,
      action: { label: 'Open my workout in Train', tab: 'train' },
    });
  }

  // 3. The main work, matched to the day.
  if (ctx.painActive) {
    push({
      id: 'main',
      title: 'Rest and tell Derek',
      why: 'Pain today means no workout, cardio, quest, or fix-up work. Rest is the plan today.',
      minutes: 'Rest today',
      done: false,
      blocked: true,
      note: ctx.painLine,
      action: { label: 'Message Derek', tab: 'today', anchor: 'today-messages' },
    });
  } else if (!ctx.assessmentDone || ctx.assessmentPending) {
    push({
      id: 'main',
      title: 'Take a walk',
      why: ctx.assessmentPending
        ? 'Your workouts unlock once Derek approves your assessment. A walk is good work until then.'
        : 'An easy walk today, at a pace where you can talk in full sentences.',
      minutes: '10 to 30 minutes',
      done: cardioDone || (doc.steps || []).some((s) => isTodayLocal(s.date)),
      action: { label: 'Log a walk', tab: 'health', section: 'cardio' },
    });
  } else if (ctx.severeBlock) {
    push({
      id: 'main',
      title: 'Walk and practice balance',
      why: 'Strength stays locked until a retest (a repeat movement check) improves or Derek approves. Walking and balance stay open.',
      minutes: '10 to 30 minutes',
      done: cardioDone || balanceDone,
      action: { label: 'Log a walk', tab: 'health', section: 'cardio' },
    });
  } else if (ctx.restDay && !workoutDone) {
    push({
      id: 'main',
      title: 'Active rest: walk or balance',
      why: 'Your muscles build on rest days. Gentle movement, no strength workout.',
      minutes: '10 to 30 minutes',
      done: cardioDone || balanceDone || restLogged,
      action: { label: 'Log a walk', tab: 'health', section: 'cardio' },
    });
  } else if (lightDay && !workoutDone) {
    push({
      id: 'main',
      title: 'Light day: walk and balance',
      why: 'Sleep, energy, or recovery is very low, so light work is the plan today. You can still pick strength in Train, but the warning there applies.',
      minutes: '10 to 30 minutes',
      done: cardioDone || balanceDone,
      action: { label: 'Log a walk', tab: 'health', section: 'cardio' },
    });
  } else {
    push({
      id: 'main',
      title: ctx.workoutTitle ? `Workout: ${ctx.workoutTitle}` : 'Do your workout',
      why: ctx.recoveryTier === 'ok'
        ? 'Adjusted for sleep and energy: the main lifts stay, the smaller moves do fewer sets. It still counts in full.'
        : 'Main lifts first after the warm-up, smaller moves after, core (stomach and back) last.',
      minutes: ctx.workoutMinutes ? `About ${ctx.workoutMinutes} minutes, warm-up and cool-down counted` : 'Inside your session pick',
      done: workoutDone,
      action: { label: workoutDone ? 'Open Train' : 'Start my workout', tab: 'train' },
    });
  }

  // 4. Protein and food. A nutrition plateau (Dec 20, 2026) replaces
  // or adds this step even when Nutrition is off: training is getting
  // done but results are not moving, so food is the next step. Done
  // when today's journal day is logged or Derek was messaged today.
  const plateau = nutritionPlateauVisible(doc);
  if (plateau) {
    const journalDays = journalDaysLogged(doc);
    const journalToday = journalDays.includes(localDayKey());
    const messagedToday = !!doc.nutritionPlateau?.messageSentAt && isTodayLocal(doc.nutritionPlateau.messageSentAt);
    push({
      id: 'nutrition-check',
      title: 'Look at food: 3-day journal',
      why: plateau.kind === 'nutrition-blind-spot'
        ? 'Training is consistent, but food is not tracked, so there is no way to tell what to adjust. A simple 3-day journal in plain words fixes that. No calories.'
        : 'Training is consistent but results have stalled, so food is the next place to look. A simple 3-day journal in plain words, or message Derek. No calories, no blame.',
      minutes: 'About 2 minutes',
      done: journalToday || messagedToday,
      note: journalDays.length ? `${Math.min(3, journalDays.length)} of 3 journal days logged.` : undefined,
      action: { label: 'Open the food check', tab: 'health', section: 'food', anchor: 'nutrition-plateau' },
    });
  }
  if (doc.nutritionEnabled && !plateau) {
    const proteinCount = (doc.proteinMeals || []).filter((p) => isTodayLocal(p.date)).length;
    push({
      id: 'nutrition',
      title: 'Protein at your meals',
      why: 'Protein at each meal protects muscle while you lose weight.',
      minutes: 'At each meal',
      done: proteinCount >= 3 || questToday(doc, 'food-quest'),
      note: proteinCount > 0 ? `Protein logged at ${proteinCount} meal${proteinCount === 1 ? '' : 's'} so far today.` : undefined,
      action: { label: 'Open protein and food', tab: 'health', section: 'food' },
    });
  }

  // 5. Small daily things.
  const dailyDone = (doc.steps || []).some((s) => isTodayLocal(s.date))
    || questToday(doc, 'water') || balanceDone || questToday(doc, 'stretch-quest') || questToday(doc, 'food-quest');
  push({
    id: 'daily',
    title: 'Balance quest, steps, or water',
    why: 'One small daily thing. The balance quest below counts, and so do steps or water logged in Health.',
    minutes: '2 to 5 minutes',
    done: dailyDone,
    blocked: ctx.painActive,
    note: ctx.painActive ? 'Quests stay blocked while pain is flagged. Water and rest are fine.' : undefined,
    action: ctx.painActive
      ? { label: 'Message Derek', tab: 'today', anchor: 'today-messages' }
      : { label: 'Open the balance quest', tab: 'today', anchor: 'today-balance' },
  });

  // 6. Wind down. Sleep logged this evening counts; a morning sleep
  // log is last night, not tonight's wind-down.
  const winddownDone = (doc.sleep || []).some((s) => {
    if (!isTodayLocal(s.date)) return false;
    const d = new Date(String(s.date));
    return !Number.isNaN(d.getTime()) && d.getHours() >= 18;
  });
  push({
    id: 'winddown',
    title: 'Wind down for sleep',
    why: 'Sleep tonight sets tomorrow\'s energy and recovery.',
    minutes: 'Tonight',
    note: !winddownDone && new Date().getHours() < 18
      ? 'This one is for tonight. Nothing to do now. It checks off when you log sleep this evening.'
      : undefined,
    done: winddownDone,
    later: !winddownDone && new Date().getHours() < 18,
    action: { label: 'Open sleep', tab: 'health', section: 'sleep' },
  });

  return steps;
}

export function guidedProgress(steps: GuidedStep[]): { doneCount: number; skippedCount: number; handledCount: number; total: number; next: GuidedStep | null } {
  // Done means done. Skipped is counted on its own so no caller can
  // report a skipped step as completed work.
  const doneCount = steps.filter((s) => s.status === 'done').length;
  const skippedCount = steps.filter((s) => s.status === 'skipped').length;
  const next = steps.find((s) => s.status === 'todo') || null;
  return { doneCount, skippedCount, handledCount: doneCount + skippedCount, total: steps.length, next };
}
