// Combat experience layer (Derek, Dec 20, 2026): boss telegraphs,
// an accessible Brace (shield block) choice, a combo streak across
// cast days, companion assist, land/terrain bonuses, and victory
// rewards. Pure helpers, no store import, so the UI can preview the
// exact numbers recordCast will apply.
//
// Fairness rules for older beginners, on purpose:
// - No reflex timing. The telegraph is shown before the cast and
//   Brace is a calm tap that arms for the next cast. Nothing is
//   ever lost for being slow.
// - No defeat state and no shame. A boss never heals back up, HP
//   (readiness) is never taken away by combat, and the worst an
//   unblocked heavy telegraph does is restart the combo counter.
// - Bonuses are capped small (see BONUS_CAP) so boss pacing stays
//   several days of earned attacks, exactly as audited. Showing up
//   daily is the strategy; grinding taps is not.
// - Everything is earned by training and daily habits. Nothing is
//   for sale and no bonus needs a paid anything.

export type TelegraphKind = 'open' | 'guarded' | 'heavy' | 'rally';

export interface Telegraph {
  kind: TelegraphKind;
  icon: string;
  title: string;
  /** Plain line shown before casting. Says exactly what will happen. */
  line: string;
  /** Damage adjustment applied to the cast, before the bonus cap. */
  damageMod: number;
}

// A learnable cycle, offset per boss round so rounds feel different
// but a client who pays attention can plan: open, guarded, heavy,
// open, rally, then repeat. Indexed by casts already used today, so
// the telegraph for the NEXT cast is stable until that cast lands.
const CYCLE: TelegraphKind[] = ['open', 'guarded', 'heavy', 'open', 'rally'];

const TELEGRAPHS: Record<TelegraphKind, Omit<Telegraph, 'kind'>> = {
  open: {
    icon: '◎',
    title: 'Boss is open',
    line: 'The boss left an opening. Your next cast deals +1 damage.',
    damageMod: 1,
  },
  guarded: {
    icon: '⛨',
    title: 'Boss is guarded',
    line: 'The boss is guarding. A small spell deals 1 less; a spell costing 5 mana or more breaks through for full damage. Either way still counts.',
    damageMod: -1,
  },
  heavy: {
    icon: '⚠',
    title: 'Heavy hit coming',
    line: 'The boss is winding up a heavy hit. Tap Brace before you cast to block it and deal +2. If you do not brace, nothing bad happens to you; only your combo counter restarts.',
    damageMod: 0,
  },
  rally: {
    icon: '✦',
    title: 'Rally moment',
    line: 'Your companions cheer you on. Your next cast deals +1 and gives 1 mana back.',
    damageMod: 1,
  },
};

/** Telegraph for the next cast against this boss today. */
export function telegraphFor(bossWeek: number, castsUsedToday: number): Telegraph {
  const kind = CYCLE[(Math.max(0, castsUsedToday) + Math.max(0, bossWeek)) % CYCLE.length];
  return { kind, ...TELEGRAPHS[kind] };
}

/** Guarded only bites small spells; big spells break through. */
export function telegraphDamageMod(t: Telegraph, spellCost: number, braced: boolean): number {
  if (t.kind === 'guarded') return spellCost >= 5 ? 0 : t.damageMod;
  if (t.kind === 'heavy') return braced ? 2 : 0;
  return t.damageMod;
}

// ---------------------------------------------------------------- combo

/** Combo bonus damage: +1 at a 3-day cast streak, +2 at 5, +3 at 7+.
 * Small on purpose; the streak is the reward, damage is a nudge. */
export function comboBonus(comboCount: number): number {
  if (comboCount >= 7) return 3;
  if (comboCount >= 5) return 2;
  if (comboCount >= 3) return 1;
  return 0;
}

/** Next combo count for a cast on `todayKey`. Same day keeps the
 * count, yesterday extends it, any older day restarts at 1. A missed
 * day is never punished beyond the counter restarting; copy in the
 * UI says so plainly. */
export function nextComboCount(
  prevCount: number,
  prevDay: string,
  todayKey: string,
  yesterdayKey: string,
): number {
  if (prevDay === todayKey) return Math.max(1, prevCount || 1);
  if (prevDay === yesterdayKey) return Math.max(1, (prevCount || 0) + 1);
  return 1;
}

// ------------------------------------------------------- companion assist

/** Companion who assists on the first cast of the day: rotates
 * through met companions by day so different friends get a moment.
 * +2 damage, once a day, named in the result. No companion met yet
 * means no assist and no penalty; Bram and Sylva are met Week 1. */
export const COMPANION_ASSIST_DAMAGE = 2;

export function companionAssistFor<T extends { id: string; name: string }>(
  met: T[],
  todayKey: string,
): T | null {
  if (met.length === 0) return null;
  let h = 0;
  for (const ch of todayKey) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return met[h % met.length];
}

// ---------------------------------------------------------------- terrain

export interface Terrain {
  land: string;
  /** Daily-attack id that wakes this land up (see dailyAttacks). */
  dailyId: string;
  dailyLabel: string;
  line: string;
  damage: number;
}

// One land, one healthy habit. Doing that habit today wakes the
// land for +2 on the first cast. The habit is always a normal daily
// thing the client already earns attacks from, never extra grind.
const TERRAIN: Record<string, Omit<Terrain, 'land'>> = {
  'Sapphire Forest': { dailyId: 'balance', dailyLabel: 'a balance hold', line: 'The forest rewards steady feet.', damage: 2 },
  'Crystal Shores': { dailyId: 'walk', dailyLabel: 'a walk', line: 'The shore path is firm under your feet.', damage: 2 },
  'Navy Peaks': { dailyId: 'workout', dailyLabel: 'a workout', line: 'The peaks respect strong legs.', damage: 2 },
  'Ember Highlands': { dailyId: 'cardio', dailyLabel: 'a cardio session', line: 'The highland air feeds your fire.', damage: 2 },
  'Storm Coast': { dailyId: 'sleep', dailyLabel: 'sleep logged', line: 'A rested guardian reads the storm.', damage: 2 },
  'Golden Summit': { dailyId: 'checkin', dailyLabel: 'a check-in', line: 'The summit rewards showing up.', damage: 2 },
};

export function terrainFor(land: string): Terrain | null {
  const t = TERRAIN[land];
  return t ? { land, ...t } : null;
}

// ----------------------------------------------------------------- caps

/** Hard cap on total bonus damage from telegraph + combo +
 * companion + terrain on one cast. Keeps a perfect day from
 * speeding a boss round past its audited pace. The guarded -1 is
 * outside the cap because it is a reduction, not a bonus. */
export const BONUS_CAP = 6;

export function cappedBonus(parts: number[]): number {
  const positive = parts.filter((p) => p > 0).reduce((s, p) => s + p, 0);
  const negative = parts.filter((p) => p < 0).reduce((s, p) => s + p, 0);
  return Math.min(BONUS_CAP, positive) + negative;
}

// -------------------------------------------------------------- victory

/** First-win victory reward, paid once on the beaten transition
 * only, so it can never be farmed. XP scales gently with the round
 * and mana refills a little for the road ahead. */
export function victoryReward(bossWeek: number): { xp: number; mana: number } {
  return { xp: Math.min(35, 10 + Math.round(bossWeek / 2)), mana: 3 };
}

/** Kind retry line when attacks or mana run out. Progress is kept,
 * the boss never heals, and tomorrow is a fresh set of attacks. */
export function retryLine(bossName: string, hpLeft: number, maxHp: number): string {
  const pct = maxHp > 0 ? Math.round(((maxHp - hpLeft) / maxHp) * 100) : 0;
  return `${bossName} is ${pct}% beaten and stays that way. Boss health never goes back up. Earn fresh attacks tomorrow with a check-in, sleep, cardio, balance, or a workout, and pick up right here.`;
}
