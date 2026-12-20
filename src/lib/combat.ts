// Combat stats (Derek, Dec 20, 2026): spell unlocks, equip loadout
// rules, weapon stats, and the rarity ladder look. Pure helpers with
// no store import, so store.ts, Armor, Journey, and the avatar can
// all read the same numbers. Balance rule: damage stays near 5 per
// mana at every rarity, big spells rest for full days, and weapon
// stats add a capped bonus, so boss pacing (several days of earned
// attacks per round) does not change. Nothing here is for sale:
// every spell and stat is earned by training.
import { ARMOR, SPELLS } from './data';
import { weaponKind } from './equip';
import type { ArmorPiece, ClassId, Rarity, Spell } from './types';

export const RARITY_ORDER: Rarity[] = ['Common', 'Rare', 'Epic', 'Legendary', 'Mythical'];

/** Display rarity of a gear piece. The epic weapon/helmet sets
 * display as Epic (between Rare and Legendary on the ladder); their
 * stored tier still drives the hidden-until-earned rule. */
export function rarityOf(piece: ArmorPiece): Rarity {
  if (piece.set === 'Epic weapons' || piece.set === 'Epic helmets') return 'Epic';
  return piece.tier;
}

export function rarityRank(r: Rarity): number {
  return RARITY_ORDER.indexOf(r);
}

export function rarityColor(r: Rarity): string {
  if (r === 'Mythical') return '#7b2fbe';
  if (r === 'Legendary') return '#c9a227';
  if (r === 'Epic') return '#d35400';
  if (r === 'Rare') return '#2f6fd0';
  return '#5b6b7a';
}

/** Plain look line per rarity, same words on cards and sheets. */
export const RARITY_LOOK: Record<Rarity, string> = {
  Common: 'Plain and honest. No glow.',
  Rare: 'Blue trim and a soft glow.',
  Epic: 'Ornate trim with drifting particles.',
  Legendary: 'Gold aura and filigree.',
  Mythical: '??? Dramatic purple and gold effects.',
};

// ---------------------------------------------------------------- spells

export interface SpellContext {
  classId: ClassId | undefined;
  level: number;
  badges: string[];
  bossesBeaten: number;
  phase: number;
}

export function spellUnlocked(spell: Spell, ctx: SpellContext): boolean {
  if (spell.classId !== 'any' && spell.classId !== ctx.classId) return false;
  const u = spell.unlock;
  if (u.kind === 'starter') return true;
  if (u.kind === 'level') return ctx.level >= u.level;
  if (u.kind === 'badge') return ctx.badges.includes(u.badgeId);
  if (u.kind === 'boss') return ctx.bossesBeaten >= u.count;
  return ctx.phase >= u.phase;
}

/** Every spell this guardian has unlocked (class + any-class). */
export function unlockedSpells(ctx: SpellContext): Spell[] {
  return SPELLS.filter((s) => spellUnlocked(s, ctx));
}

/** Spells for the picker: this class plus any-class, locked included
 * so the unlock path is visible. Other classes' spells stay out. */
export function pickerSpells(classId: ClassId | undefined): Spell[] {
  return SPELLS.filter((s) => s.classId === 'any' || s.classId === classId);
}

export function starterSpellIds(classId: ClassId | undefined): string[] {
  return SPELLS.filter((s) => s.unlock.kind === 'starter' && s.classId === classId).map((s) => s.id);
}

/** Loadout slots: 2 from the start, a 3rd at Level 5, a 4th at
 * Level 9. More choice as the spellbook grows, never all at once. */
export function spellSlots(level: number): number {
  if (level >= 9) return 4;
  if (level >= 5) return 3;
  return 2;
}

/** Clean a saved loadout: real spells only, unlocked only, no
 * duplicates, capped at the slot count, starters filled in when the
 * pick is empty or all locked (class switch, corrupt save). A
 * guardian can never end up with no spell to cast. */
export function sanitizeLoadout(ids: unknown, ctx: SpellContext): string[] {
  const unlocked = new Set(unlockedSpells(ctx).map((s) => s.id));
  const out: string[] = [];
  if (Array.isArray(ids)) {
    for (const id of ids) {
      if (typeof id === 'string' && unlocked.has(id) && !out.includes(id)) out.push(id);
    }
  }
  const capped = out.slice(0, spellSlots(ctx.level));
  if (capped.length === 0) return starterSpellIds(ctx.classId).slice(0, spellSlots(ctx.level));
  return capped;
}

export function spellById(id: string | undefined | null): Spell | undefined {
  if (!id) return undefined;
  return SPELLS.find((s) => s.id === id);
}

/** Locked Mythical spells hide name and icon, like Mythical gear. */
export function spellDisplayName(spell: Spell, unlocked: boolean): string {
  return !unlocked && spell.rarity === 'Mythical' ? '???' : spell.name;
}

// ------------------------------------------------------------- cooldowns

/** Day key N days after a YYYY-MM-DD key, in UTC so DST never shifts
 * a cooldown by an hour into the wrong day. */
export function addDaysKey(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const t = Date.UTC(y || 2026, (m || 1) - 1, d || 1) + days * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

/** Next day this spell can cast again, or null when it is ready.
 * cooldownDays counts FULL days of rest: cast Monday with a 1-day
 * cooldown, rest Tuesday, ready Wednesday. */
export function spellReadyDay(spell: Spell, lastCastDay: string | undefined, todayKey: string): string | null {
  if (!spell.cooldownDays || !lastCastDay) return null;
  const ready = addDaysKey(lastCastDay, spell.cooldownDays + 1);
  return todayKey < ready ? ready : null;
}

// ---------------------------------------------------------- weapon stats

export interface WeaponStats {
  /** Flat damage added to every cast. */
  power: number;
  /** Crit chance, percent. Speed is how often a hit lands extra hard. */
  speed: number;
  /** Extra crit damage percent. A crit deals 1.5x plus this:
   * Crit +50 means a crit deals double. See critMultiplier. */
  crit: number;
  /** Mana back on the first cast of the day, capped at the pool. */
  mana: number;
  special: string;
  rarity: Rarity;
  name: string;
}

const RARITY_BASE: Record<Rarity, { power: number; speed: number; crit: number; mana: number }> = {
  Common: { power: 2, speed: 4, crit: 20, mana: 0 },
  Rare: { power: 3, speed: 6, crit: 30, mana: 0 },
  Epic: { power: 4, speed: 8, crit: 40, mana: 1 },
  Legendary: { power: 5, speed: 10, crit: 50, mana: 1 },
  Mythical: { power: 6, speed: 12, crit: 65, mana: 2 },
};

const KIND_MOD: Record<string, { power: number; speed: number; crit: number; mana: number; special: string }> = {
  sword: { power: 0, speed: 0, crit: 0, mana: 0, special: 'Balanced in every stat.' },
  axe: { power: 2, speed: -2, crit: 10, mana: 0, special: 'Heavy chops. Slow, but they land hard.' },
  hammer: { power: 2, speed: -3, crit: 5, mana: 0, special: 'Slow swings, biggest single hits.' },
  dagger: { power: -1, speed: 7, crit: 15, mana: 0, special: 'Fast and sneaky. Crits often.' },
  claws: { power: -1, speed: 8, crit: 10, mana: 0, special: 'Fastest weapon. Crits often.' },
  bow: { power: 0, speed: 3, crit: 15, mana: 0, special: 'True aim. Strong crits.' },
  staff: { power: -1, speed: 0, crit: 0, mana: 2, special: 'Feeds your mana back each day.' },
  shield: { power: -1, speed: 0, crit: 0, mana: 1, special: 'Steady guard. Returns mana daily.' },
  lasso: { power: -1, speed: 5, crit: 5, mana: 1, special: 'Quick loops, honest hits.' },
};

/** Stats for an earned weapon piece, derived from rarity and kind
 * so every weapon in the vault has real, comparable numbers. */
export function weaponStats(piece: ArmorPiece): WeaponStats {
  const rarity = rarityOf(piece);
  const base = RARITY_BASE[rarity];
  const kind = weaponKind(piece) || 'sword';
  const mod = KIND_MOD[kind] || KIND_MOD.sword;
  return {
    power: Math.max(0, base.power + mod.power),
    speed: Math.max(1, base.speed + mod.speed),
    crit: Math.max(0, base.crit + mod.crit),
    mana: Math.max(0, base.mana + mod.mana),
    special: mod.special,
    rarity,
    name: piece.name,
  };
}

/** The class starter weapon every guardian carries with nothing
 * equipped. Viable on purpose: equipping earned gear is an upgrade,
 * never a requirement to keep up. */
export function starterWeaponStats(classId: ClassId | undefined): WeaponStats {
  const name = classId === 'Ranger' ? 'Training Bow' : classId === 'Spellweaver' ? 'Training Staff' : 'Training Sword';
  const kind = classId === 'Ranger' ? 'bow' : classId === 'Spellweaver' ? 'staff' : 'sword';
  const mod = KIND_MOD[kind];
  return {
    power: Math.max(1, 1 + mod.power),
    speed: Math.max(2, 4 + mod.speed),
    crit: 20 + mod.crit,
    mana: mod.mana,
    special: 'Your starter weapon. Always with you.',
    rarity: 'Common',
    name,
  };
}

/** Stats that actually apply to a cast: equipped earned weapon, or
 * the class starter when nothing is equipped. */
export function activeWeaponStats(
  guardian: { classId?: ClassId; equippedWeaponId?: string } | null | undefined,
  earnedIds: Set<string>,
): WeaponStats {
  const id = guardian?.equippedWeaponId;
  if (id && earnedIds.has(id)) {
    const piece = ARMOR.find((a) => a.id === id);
    if (piece && weaponKind(piece)) return weaponStats(piece);
  }
  return starterWeaponStats(guardian?.classId);
}

/** Crit damage multiplier: a crit always deals at least 1.5x, and
 * the Crit stat adds on top (Crit 50 = 2x total). */
export function critMultiplier(stats: WeaponStats): number {
  return 1.5 + stats.crit / 100;
}

/** Expected damage of one cast, for balance checks and compare UI:
 * spell average roll, plus weapon power, plus crit expectation. */
export function expectedCastDamage(spell: Spell, stats: WeaponStats): number {
  const base = spell.damage + stats.power;
  return base * (1 + (stats.speed / 100) * (critMultiplier(stats) - 1));
}

export function weaponStatsLine(stats: WeaponStats): string {
  return `Power +${stats.power} · Speed ${stats.speed}% crit chance · Crit +${stats.crit}%${stats.mana ? ` · Mana +${stats.mana}/day` : ''}`;
}
