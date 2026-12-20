// Reward display (Derek, Dec 19, 2026): "Can you display what they
// earn when it pops up?" and "Will it have a picture?" Every award
// that flows through App.update is diffed here, once, so the popup
// shows exactly what was earned with a picture, and no action toast
// repeats the amounts. Display only: award logic is untouched, so
// nothing can be awarded twice by showing it.
import { ARMOR, BADGES, BOSS_ROUNDS, CREATURES } from './data';
import { levelForXp, metCompanionIds, titleForLevel, STREAK_BONUSES, type GuardianState, type ProfileDoc } from './store';
import type { PuppetAction } from '../components/GuardianAvatar';
import { cosmeticById } from './badgeCosmetics';

export type RewardPicture =
  | { kind: 'guardian'; guardian: GuardianState | null; level: number; action?: PuppetAction }
  | { kind: 'gear'; pieceId: string }
  | { kind: 'badge'; badgeId: string }
  | { kind: 'companion'; companionId: string }
  | { kind: 'boss'; bossId: string }
  | { kind: 'streak'; days: number }
  | { kind: 'mana' }
  | { kind: 'pr' };

export interface RewardLine {
  text: string;
  picture: RewardPicture;
  // Puppet emote guardian shown beside the picture (Dec 20, 2026):
  // the original gear/badge/streak/PR/boss/companion picture stays,
  // the guardian reacts next to it.
  actionPic?: RewardPicture;
}

const BOSS_AVATAR: Record<string, string> = {
  'boss-week-4': 'the-slump',
  'boss-week-8': 'mirror-of-doubt',
  'boss-week-12': 'wobbly-balance-sprite',
  'boss-week-16': 'heavy-fog',
  'boss-week-20': 'rust-giant',
  'boss-week-24': 'ember-drake',
  'boss-week-28': 'gale-howler',
  'boss-week-32': 'tide-troll',
  'boss-week-36': 'storm-serpent',
  'boss-week-40': 'gold-golem',
  'boss-week-44': 'summit-wraith',
  'boss-week-48': 'peak-keeper',
  'boss-week-52': 'summit-review',
};

export function bossAvatarId(bossId: string): string {
  return BOSS_AVATAR[bossId] || 'the-slump';
}

/** What one update earned, as display lines with pictures. Empty when
 * the update earned nothing (settings, messages with no XP left, and
 * so on), so no popup fires for plain saves. */
export function diffRewards(before: ProfileDoc, next: ProfileDoc): RewardLine[] {
  const lines: RewardLine[] = [];
  const level = levelForXp(next.xp || 0);
  const guardianPic: RewardPicture = { kind: 'guardian', guardian: next.guardian, level, action: 'celebrate' };

  const xpGain = (next.xp || 0) - (before.xp || 0);
  if (xpGain > 0) lines.push({ text: `+${xpGain} XP`, picture: guardianPic });

  const manaGain = (next.mana || 0) - (before.mana || 0);
  // The daily refill runs inside save(), so the first save of a day
  // jumps mana to full whatever the action was. That is a refill, not
  // mana earned by the action, and the popup must not claim it as an
  // earn (a plain settings change would otherwise pop "+7 mana").
  const refilled = next.manaLastRefill !== before.manaLastRefill;
  if (manaGain > 0 && refilled) {
    lines.push({ text: `Mana refilled to ${next.mana} for today.`, picture: { kind: 'mana' } });
  } else if (manaGain > 0) {
    lines.push({ text: `+${manaGain} mana`, picture: { kind: 'mana' } });
  }

  const beforeLevel = levelForXp(before.xp || 0);
  if (level > beforeLevel) {
    lines.push({ text: `Level up. You are Level ${level}, ${titleForLevel(level)}.`, picture: { kind: 'guardian', guardian: next.guardian, level, action: 'levelup' } });
  }

  const beforeBadges = new Set(before.badges || []);
  for (const id of (next.badges || []).filter((b) => !beforeBadges.has(b))) {
    const badge = BADGES.find((b) => b.id === id);
    lines.push({
      text: badge
        ? `New badge: ${badge.name}. It unlocks ${cosmeticById(id)?.name ?? 'a guardian cosmetic'}. Equip it in Gear, under Customize guardian.`
        : 'New badge earned. See it in Gear.',
      picture: { kind: 'badge', badgeId: id },
      actionPic: { kind: 'guardian', guardian: next.guardian, level, action: 'dance' },
    });
  }

  const beforeGear = new Set([...(before.armorEarnedEver || []), ...(before.armorEarned || [])]);
  const nextGear = [...new Set([...(next.armorEarnedEver || []), ...(next.armorEarned || [])])];
  for (const id of nextGear.filter((g) => !beforeGear.has(g))) {
    const piece = ARMOR.find((p) => p.id === id);
    if (!piece) continue;
    lines.push({
      text: `New gear: ${piece.name} (${piece.tier}). Equip it in Gear.`,
      picture: { kind: 'gear', pieceId: id },
      actionPic: { kind: 'guardian', guardian: next.guardian, level, action: 'spin' },
    });
  }

  const beforeStreak = new Set(before.streakBonuses || []);
  for (const days of (next.streakBonuses || []).filter((d) => !beforeStreak.has(d))) {
    const bonus = STREAK_BONUSES.find((b) => b.days === days);
    // The bonus XP and mana are already inside the +XP / +mana totals
    // above. Naming the amounts again here reads as a second award,
    // so this line only says the bonus is included.
    lines.push({
      text: bonus
        ? `${days}-day streak bonus included in the totals above.`
        : `${days}-day streak bonus earned.`,
      picture: { kind: 'streak', days },
      actionPic: { kind: 'guardian', guardian: next.guardian, level, action: 'jump' },
    });
  }

  // Boss damage: HP only ever drops when a spell lands.
  for (const [bossId, hp] of Object.entries(next.bossHp || {})) {
    const prev = (before.bossHp || {})[bossId];
    if (typeof prev === 'number' && hp < prev) {
      const boss = BOSS_ROUNDS.find((b) => b.id === bossId);
      const dealt = prev - hp;
      lines.push({
        text: hp <= 0
          ? `${boss?.name || 'Boss'} beaten. ${dealt} damage.`
          : `Boss damage: ${dealt}. ${hp} of ${boss?.maxHp ?? prev} HP left.`,
        picture: { kind: 'boss', bossId },
        actionPic: { kind: 'guardian', guardian: next.guardian, level, action: hp <= 0 ? 'cheer' : next.guardian?.classId === 'Ranger' ? 'bow-draw' : next.guardian?.classId === 'Spellweaver' ? 'cast' : 'shield-slam' },
      });
    }
  }

  const beforeMet = metCompanionIds(before);
  for (const id of metCompanionIds(next)) {
    if (beforeMet.has(id)) continue;
    const c = CREATURES.find((x) => x.id === id);
    if (!c) continue;
    lines.push({
      text: `New companion met: ${c.name}. See them in Journey.`,
      picture: { kind: 'companion', companionId: id },
      actionPic: { kind: 'guardian', guardian: next.guardian, level, action: 'wave' },
    });
  }

  const beforePrs = new Set((before.prs || []).map((p) => `${p.exercise}|${p.weight}|${p.reps}|${p.date}`));
  for (const pr of (next.prs || []).filter((p) => !beforePrs.has(`${p.exercise}|${p.weight}|${p.reps}|${p.date}`))) {
    lines.push({
      text: `New personal record: ${pr.exercise}, ${pr.weight} lb for ${pr.reps} reps.`,
      picture: { kind: 'pr' },
      actionPic: { kind: 'guardian', guardian: next.guardian, level, action: 'flex' },
    });
  }

  return lines;
}
