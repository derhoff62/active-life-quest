// Avatar HP / mana / XP bars (Derek, Dec 20, 2026).
//
// HP is readiness, not punishment: it is the recovery score from the
// last check-in (today or yesterday), the same number that already
// adjusts workout volume. Low HP never takes XP, mana, gear, or
// progress away. It only points at rest, a walk, balance work, or a
// lighter day. No fresh check-in means HP is unknown, shown as an
// empty striped bar with a check-in prompt, never as zero health.
//
// Mana is the existing spell pool (cap 10, refills daily), read
// straight from the profile so the avatar card and boss combat can
// never disagree. XP is progress into the current level.
import {
  levelForXp, localDayKey, recoveryScore, todayDayKey, volumeTierForDoc,
  yesterdayDayKey, type ProfileDoc,
} from './store';

export const MANA_CAP = 10;

export type HpState = 'ready' | 'lighter' | 'rest' | 'pain' | 'unknown';

export interface AvatarBars {
  /** Recovery score 0 to 100, or null when no fresh check-in. */
  hp: number | null;
  hpState: HpState;
  hpLabel: string;
  hpGuidance: string;
  mana: number;
  manaCap: number;
  level: number;
  xpIntoLevel: number;
  xpForNext: number;
  xpPct: number;
}

/** Fresh recovery (check-in today or yesterday), or null. Mirrors
 * volumeTierForDoc freshness so the bar and the volume plan agree,
 * but still reads during a pain flag so the bar can show rest. */
export function freshRecovery(doc: ProfileDoc): number | null {
  const checkins = doc.checkins || [];
  if (checkins.length === 0) return null;
  const last = [...checkins]
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    .pop() as { date?: string; energy?: number; sleepHours?: number; soreness?: number } | undefined;
  if (!last) return null;
  const d = new Date(String(last.date || ''));
  if (Number.isNaN(d.getTime())) return null;
  const day = localDayKey(d);
  if (day !== todayDayKey() && day !== yesterdayDayKey()) return null;
  const lastSleep = [...(doc.sleep || [])]
    .filter((e) => {
      const sd = new Date(String(e.date || ''));
      return !Number.isNaN(sd.getTime())
        && (localDayKey(sd) === todayDayKey() || localDayKey(sd) === yesterdayDayKey());
    })
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    .pop() as { hours?: number } | undefined;
  const sleepHours = typeof last.sleepHours === 'number'
    ? last.sleepHours
    : (typeof lastSleep?.hours === 'number' ? lastSleep.hours : 7);
  const energy = typeof last.energy === 'number' ? last.energy : 7;
  const soreness = typeof last.soreness === 'number' ? last.soreness : 3;
  return recoveryScore(sleepHours, soreness, energy, true);
}

export function avatarBarsForDoc(doc: ProfileDoc): AvatarBars {
  const tier = volumeTierForDoc(doc).tier;
  const hp = freshRecovery(doc);
  let hpState: HpState;
  let hpLabel: string;
  let hpGuidance: string;
  if (tier === 'pain') {
    hpState = 'pain';
    hpLabel = 'Resting';
    hpGuidance = 'Rest today and message Derek. Rest is how HP comes back.';
  } else if (hp === null) {
    hpState = 'unknown';
    hpLabel = 'Check in to see';
    hpGuidance = 'Do today\u2019s check-in and your health bar fills in from sleep, energy, and soreness.';
  } else if (tier === 'bad') {
    hpState = 'rest';
    hpLabel = 'Rest day';
    hpGuidance = 'Low HP just means rest helps most today: corrective work, a walk, or balance. Nothing is taken away.';
  } else if (tier === 'ok') {
    hpState = 'lighter';
    hpLabel = 'Lighter day';
    hpGuidance = 'HP is a little low, so today runs lighter. An adjusted day still counts and earns full XP.';
  } else {
    hpState = 'ready';
    hpLabel = 'Ready';
    hpGuidance = 'Recovered and ready. Train as planned.';
  }

  const level = levelForXp(doc.xp);
  let xpIntoLevel = doc.xp;
  for (let l = 1; l < level; l += 1) xpIntoLevel -= 100 + (l - 1) * 25;
  const xpForNext = 100 + (level - 1) * 25;
  const mana = Math.max(0, Math.min(MANA_CAP, Math.round(doc.mana || 0)));
  return {
    hp, hpState, hpLabel, hpGuidance,
    mana, manaCap: MANA_CAP,
    level, xpIntoLevel, xpForNext,
    xpPct: Math.min(100, Math.max(0, (xpIntoLevel / xpForNext) * 100)),
  };
}
