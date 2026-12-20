// Tab badges: removed Nov 28, 2026 (Derek: keep only the "Needs you"
// badge). The gold light / number on a bottom-nav tab used to repeat
// the same items the "Needs you" section badges already show, so the
// nav dots are gone. The only count left is Coach, on the Coach
// sign-in button in the footer, which is not a nav tab and has no
// section badge of its own. The helper rules below (workout due,
// retest due, weigh-in due, boss ready, and the rest) stay: the
// section badges and the remaining notices still use them.
import { ARMOR, BOSS_ROUNDS, CREATURES, GOAL_TYPES } from './data';
import { clientUnreadCount } from './thread';
import { RETEST_WEEKS } from './yearPlan';
import {
  bossUnlockedForDoc,
  castsLeftToday,
  companionWeekForDoc,
  currentWeekForDoc,
  earnedArmorIds,
  cardioCreditedSum,
  assessmentApproved,
  todayDayKey,
  yesterdayDayKey,
  equippedSpellsForDoc,
  type ProfileDoc,
} from './store';

export type TabBadge = { count?: number } | null;

const DAY = 24 * 60 * 60 * 1000;

function todayStr(): string {
  // Local date, not UTC: lastWorkoutDate is a local-picked day key,
  // so comparing it to the UTC date would call a late-night workout
  // tomorrow. todayDayKey / yesterdayDayKey live in store.ts.
  return todayDayKey();
}

function yesterdayStr(): string {
  return yesterdayDayKey();
}

export function cardioThisWeek(doc: ProfileDoc): number {
  const weekAgo = Date.now() - 7 * DAY;
  // Credited minutes: high-intensity minutes count double.
  return cardioCreditedSum(doc.cardio, weekAgo);
}

export function unreadCount(doc: ProfileDoc): number {
  // Thread read receipts (Dec 20, 2026). The old test,
  // coachReply && !repliedAt, could never fire because repliedAt is
  // always stamped with the reply, so Derek replies never showed
  // as unread. Now: Derek bubbles (replies, coach messages, nudges)
  // the client has not opened the thread to see.
  return clientUnreadCount(doc);
}

export function workoutDueToday(doc: ProfileDoc): boolean {
  // Workouts are locked until Derek approves the first assessment, so
  // a pending client is never told a workout is due.
  if (!assessmentApproved(doc)) return false;
  if (doc.lastWorkoutDate === todayStr()) return false;
  // Rest is per muscle group: a full-body day yesterday means today is a
  // rest day; a Push/Pull/Legs, Upper/Lower, or short session yesterday
  // leaves a different group due today.
  if (doc.lastWorkoutDate === yesterdayStr() && (doc.trainingStyle || 'full-body') === 'full-body') return false;
  return true;
}

export function retestDue(doc: ProfileDoc): boolean {
  return nextRetestDueWeek(doc) !== null;
}

/** First retest week that is due and not saved yet, or null. The
 * week advances by time and holds at the retest week, so this
 * fires when the retest week arrives. A saved retest waiting for
 * Derek is not due again, and a provisional assessment has no
 * retest due. */
export function nextRetestDueWeek(doc: ProfileDoc): number | null {
  if (!assessmentApproved(doc)) return null;
  const saved = new Set((doc.retests || []).map((r) => Number((r as { week?: number }).week || 0)));
  const week = currentWeekForDoc(doc);
  return RETEST_WEEKS.find((w) => week >= w && !saved.has(w)) ?? null;
}

export function weighInDue(doc: ProfileDoc): boolean {
  if (!doc.assessmentDone) return false;
  // Goal-aware (Derek, Nov 28, 2026): the weekly weigh-in is only a
  // reminder for Lose weight. Every other goal never names weight, so
  // no weigh-in badge, notice, or tab badge fires for it. No goal set
  // yet means no gating, the old behaviour.
  const goal = mainGoalType(doc);
  if (goal && goal !== 'weight-loss') return false;
  const sixDaysAgo = Date.now() - 6 * DAY;
  return !(doc.measurements || []).some(
    (m) => (m as { kind?: string }).kind === 'weigh-in' && new Date(String(m.date)).getTime() >= sixDaysAgo,
  );
}

// Goal-aware metrics (Derek, Nov 28, 2026): Metrics only offers the
// metrics that matter for the client's main goal (doc.goals[0]).
// Core metrics are reminded about, optional ones can be logged with no
// reminder, hidden ones are not offered in Metrics at all. The data
// stays on the doc and in Coach, only the offer and the reminder change.
// No goal set yet means no gating, everything shows as before.
export type GoalMetricKey =
  | 'weight' | 'waist' | 'chest' | 'hips' | 'arms' | 'thighs'
  | 'strength' | 'sleep' | 'steps' | 'cardio';

const ALL_METRIC_KEYS: GoalMetricKey[] = [
  'weight', 'waist', 'chest', 'hips', 'arms', 'thighs',
  'strength', 'sleep', 'steps', 'cardio',
];

export function mainGoalType(doc: ProfileDoc): string | null {
  const g = doc.goals && doc.goals[0];
  const raw = g ? String((g as { type?: unknown }).type || '') : '';
  // The stored type is the source of truth when it is a known goal id.
  if (raw && GOAL_TYPES.some((x) => x.id === raw)) return raw;
  // Older accounts can hold a stored type that is not a known id (a
  // legacy id, or the label saved in the type field). The label is
  // stored alongside it, so resolve from the label before giving up:
  // without this, goalMetricPlan falls through to the no-goal branch
  // and Metrics offers all 10 metrics with Weight as the default,
  // even though the goal label shows fine everywhere else.
  const label = String((g as { label?: unknown })?.label || doc.mainGoal || '').trim().toLowerCase();
  if (label) {
    const byLabel = GOAL_TYPES.find((x) => x.label.toLowerCase() === label);
    if (byLabel) return byLabel.id;
  }
  // Legacy ids that predate the current GOAL_TYPES list.
  const alias: Record<string, string> = {
    strength: 'stronger',
    'get-stronger': 'stronger',
    'get stronger': 'stronger',
    'lose-weight': 'weight-loss',
    'improve-balance': 'balance',
    'improve-cardio': 'cardio',
    'build-endurance': 'endurance',
    'stay-consistent': 'consistency',
    'sleep-better': 'sleep',
  };
  const hit = alias[raw.trim().toLowerCase()];
  if (hit) return hit;
  return null;
}

/** Metrics the client picked for an own-words goal, at most 2. */
export function goalMetricsForDoc(doc: ProfileDoc): GoalMetricKey[] {
  const picked = (doc as { goalMetrics?: unknown }).goalMetrics;
  if (!Array.isArray(picked)) return [];
  return picked.filter((k): k is GoalMetricKey => typeof k === 'string' && (ALL_METRIC_KEYS as string[]).includes(k)).slice(0, 2);
}

export interface GoalMetricPlan {
  core: GoalMetricKey[];
  optional: GoalMetricKey[];
  hidden: GoalMetricKey[];
  /** Core work that is not a Metrics metric, e.g. the balance hold. */
  coreNote: string | null;
}

export function goalMetricPlan(doc: ProfileDoc): GoalMetricPlan {
  const goal = mainGoalType(doc);
  const all = ALL_METRIC_KEYS;
  if (!goal) return { core: all, optional: [], hidden: [], coreNote: null };
  if (goal === 'own-words') {
    const picked = goalMetricsForDoc(doc);
    if (picked.length === 0) return { core: all, optional: [], hidden: [], coreNote: null };
    return {
      core: picked,
      optional: all.filter((k) => !picked.includes(k)),
      hidden: [],
      coreNote: null,
    };
  }
  switch (goal) {
    case 'weight-loss':
      return {
        core: ['weight', 'waist'],
        optional: ['chest', 'hips', 'arms', 'thighs', 'strength', 'sleep', 'cardio'],
        hidden: ['steps'],
        coreNote: null,
      };
    case 'stronger':
      return {
        core: ['strength', 'sleep'],
        optional: ['weight', 'arms', 'chest', 'thighs', 'cardio'],
        hidden: ['waist', 'hips', 'steps'],
        coreNote: null,
      };
    case 'move-better':
      return {
        core: [],
        optional: ['sleep', 'strength'],
        hidden: ['weight', 'waist', 'chest', 'hips', 'arms', 'thighs', 'steps', 'cardio'],
        coreNote: 'Your balance hold is tracked in the daily balance quest on Today, and at your retests.',
      };
    case 'balance':
      return {
        core: [],
        optional: ['sleep'],
        hidden: ['weight', 'waist', 'chest', 'hips', 'arms', 'thighs', 'steps', 'cardio'],
        coreNote: 'Your balance hold is tracked in the daily balance quest on Today, and at your retests.',
      };
    case 'cardio':
      return {
        core: ['cardio'],
        optional: ['steps'],
        hidden: ['weight', 'waist', 'chest', 'hips', 'arms', 'thighs', 'strength', 'sleep'],
        coreNote: null,
      };
    case 'endurance':
      return {
        core: ['cardio', 'steps'],
        optional: ['sleep'],
        hidden: ['weight', 'waist', 'chest', 'hips', 'arms', 'thighs', 'strength'],
        coreNote: null,
      };
    case 'consistency':
      return {
        core: [],
        optional: ['sleep', 'cardio'],
        hidden: ['weight', 'waist', 'chest', 'hips', 'arms', 'thighs', 'strength', 'steps'],
        coreNote: 'Workouts finished per week and your check-in streak are shown in your progress for this goal.',
      };
    case 'sleep':
      return {
        core: ['sleep'],
        optional: ['cardio', 'steps'],
        hidden: ['weight', 'waist', 'chest', 'hips', 'arms', 'thighs', 'strength'],
        coreNote: null,
      };
    case 'eat-better':
      return {
        core: [],
        optional: ['weight', 'waist'],
        hidden: ['chest', 'hips', 'arms', 'thighs', 'strength', 'steps', 'cardio', 'sleep'],
        coreNote: 'Protein and water are logged in Health, under Food.',
      };
    default:
      return { core: all, optional: [], hidden: [], coreNote: null };
  }
}

/** True when the goal names cardio as a core metric. */
export function cardioIsCoreForGoal(doc: ProfileDoc): boolean {
  const goal = mainGoalType(doc);
  return !goal || goal === 'cardio' || goal === 'endurance';
}

/** True when the goal names sleep as a core metric. */
export function sleepIsCoreForGoal(doc: ProfileDoc): boolean {
  const goal = mainGoalType(doc);
  return !goal || goal === 'sleep';
}

/** True when the goal names protein as a core metric. */
export function proteinIsCoreForGoal(doc: ProfileDoc): boolean {
  const goal = mainGoalType(doc);
  return !goal || goal === 'eat-better';
}

/** First boss round that is unlocked, unbeaten, and affordable, or null. */
export function readyBoss(doc: ProfileDoc): { id: string; week: number; name: string; land: string; maxHp: number; hp: number } | null {
  if (!assessmentApproved(doc)) return null;
  const equipped = equippedSpellsForDoc(doc);
  const cheapestSpell = equipped.length ? Math.min(...equipped.map((s) => s.cost)) : Infinity;
  const r = BOSS_ROUNDS.find((x) => {
    const hp = (doc.bossHp || {})[x.id] ?? x.maxHp;
    // Week gate and phase gate, plus an earned attack left today:
    // a boss is only ready when a cast can actually land.
    return bossUnlockedForDoc(doc, x) && hp > 0 && doc.mana >= cheapestSpell && castsLeftToday(doc) > 0;
  });
  if (!r) return null;
  return { ...r, hp: (doc.bossHp || {})[r.id] ?? r.maxHp };
}

/** Companions met since the client last opened Journey. */
export function newCompanions(doc: ProfileDoc): { id: string; name: string }[] {
  if (!assessmentApproved(doc)) return [];
  // Companions pace by elapsed weeks, not placement. journeySeenWeek
  // is stored as the absolute week, so it is converted the same way
  // companionWeekForDoc converts it.
  const week = companionWeekForDoc(doc);
  const base = doc.assessment?.startingPhase === 3 ? 9 : doc.assessment?.startingPhase === 2 ? 5 : 1;
  const seenWeek = Math.max(0, (doc.journeySeenWeek || 0) - (base - 1));
  return CREATURES.filter((c) => week >= c.meetWeek && c.meetWeek > seenWeek).map((c) => ({ id: c.id, name: c.name }));
}

/** Gear earned since the client last opened Armor, in award order. */
export function newGearIds(doc: ProfileDoc): string[] {
  return earnedArmorIds(doc).slice(doc.armorSeenCount || 0);
}

/** Client-visible names of the gear in newGearIds. */
export function newGearNames(doc: ProfileDoc): string[] {
  const byId = new Map(ARMOR.map((a) => [a.id, a.name]));
  return newGearIds(doc).map((id) => byId.get(id) || id).filter(Boolean);
}

export function tabBadges(doc: ProfileDoc): Record<string, TabBadge> {
  // Nav dots removed Nov 28, 2026 (Derek: keep only the "Needs you"
  // badge). Every tab used to repeat, as a gold dot or a number, the
  // same items the "Needs you" section badges already show, so all
  // six nav tabs now return null. The only count left is Coach: it
  // shows on the Coach sign-in button in the footer, not on a nav
  // tab, and it has no section badge of its own.
  const unread = unreadCount(doc);
  return {
    today: null,
    train: null,
    health: null,
    journey: null,
    progress: null,
    gear: null,
    coach: unread > 0 ? { count: unread } : null,
  };
}
