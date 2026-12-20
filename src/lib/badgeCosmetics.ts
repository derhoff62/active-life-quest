// Badge cosmetics (Derek, Dec 20, 2026: "Can the badges do
// something with the avatar customization?"). Every one of the 24
// badges unlocks one cosmetic for the guardian: a card frame, a
// title under the name, an aura color, a fantasy hair color (the
// natural hair colors are free for everyone; these are the earned
// ones), a cape pattern, a gem effect, an emote trail, or a badge
// pin worn on the tabard and the card corner. Eight slots, three
// badges each, one pick per slot, "none" always allowed.
//
// Cosmetics are looks only. They never change XP, mana, damage,
// workouts, or anything else with a number on it, so a client who
// never earns a badge loses nothing but decoration.
//
// The cosmetic id IS the badge id, so "earned" is just "the badge
// is in doc.badges" everywhere: the picker, normalize in store.ts,
// and the server save gate all check the same thing and cannot
// drift. Locked cosmetics show their name and how to earn them in
// Customize (Derek asked for locked-with-how there), unlike hidden
// Legendary gear.

export type BadgeCosmeticSlot =
  | 'frame' | 'title' | 'aura' | 'hair'
  | 'cape' | 'gem' | 'emote' | 'pin';

export interface BadgeCosmetic {
  /** Same id as the badge that unlocks it. */
  id: string;
  slot: BadgeCosmeticSlot;
  /** Cosmetic name shown in Customize. */
  name: string;
  /** Plain line saying what it does to the look. */
  blurb: string;
  /** Main color (frame, aura, pattern, gem effect, trail, pin). */
  color: string;
  /** Second color where the art uses two. */
  color2?: string;
  /** Title text for the title slot. */
  title?: string;
  /** Hair palette [light, dark, highlight], same shape as HAIR_COLOR_HEX. */
  hair?: [string, string, string];
  /** Art variant: cape pattern / gem effect / emote trail / pin symbol. */
  kind?: string;
}

export const BADGE_COSMETIC_SLOTS: { id: BadgeCosmeticSlot; label: string; blurb: string }[] = [
  { id: 'frame', label: 'Card frame', blurb: 'The border around your guardian card, on every tab.' },
  { id: 'title', label: 'Title', blurb: 'A title under your guardian, on every tab.' },
  { id: 'aura', label: 'Aura', blurb: 'The glowing ring behind your guardian.' },
  { id: 'hair', label: 'Badge hair color', blurb: 'Earned hair colors. The natural colors above stay free for everyone.' },
  { id: 'cape', label: 'Cape pattern', blurb: 'A pattern down both sides of your cape. Shows when the cape is on.' },
  { id: 'gem', label: 'Gem effect', blurb: 'Sparkles, rings, or rays around your chest gem.' },
  { id: 'emote', label: 'Emote trail', blurb: 'Confetti, flames, or a gold burst around your guardian when it moves.' },
  { id: 'pin', label: 'Badge pin', blurb: 'A pin on your tabard and the corner of your card.' },
];

export const BADGE_COSMETICS: BadgeCosmetic[] = [
  // Card frames: the longer the road, the better the metal.
  { id: 'week-1-finished', slot: 'frame', name: 'Bronze Frame', blurb: 'A bronze border for finishing your first week.', color: '#c98a4b', color2: '#8a5a24' },
  { id: 'phase-2-finisher', slot: 'frame', name: 'Silver Frame', blurb: 'A silver border for finishing Phase 2.', color: '#d7e2ec', color2: '#8a9aa8' },
  { id: 'cycle-4-finisher', slot: 'frame', name: 'Crystal Frame', blurb: 'A crystal-blue border for finishing the fourth stretch.', color: '#9fdcff', color2: '#2f7fe0' },
  // Titles.
  { id: 'three-in-a-row', slot: 'title', name: 'Title: Steady Starter', blurb: 'Shows "Steady Starter" under your guardian.', color: '#3f8a52', title: 'Steady Starter' },
  { id: 'twenty-five-workouts', slot: 'title', name: 'Title: Road Tested', blurb: 'Shows "Road Tested" under your guardian.', color: '#c9932b', title: 'Road Tested' },
  { id: 'year-finisher', slot: 'title', name: 'Title: Summit Finisher', blurb: 'Shows "Summit Finisher" under your guardian.', color: '#8b5cf6', title: 'Summit Finisher' },
  // Auras.
  { id: 'balance-breakthrough', slot: 'aura', name: 'Teal Aura', blurb: 'A steady teal ring, for balance that keeps improving.', color: '#2dd4bf', color2: '#0e7a7a' },
  { id: '150-club', slot: 'aura', name: 'Sky Aura', blurb: 'A bright sky-blue ring, for a big cardio week.', color: '#57c8f8', color2: '#2f7fe0' },
  { id: 'sleep-30', slot: 'aura', name: 'Moon Aura', blurb: 'A soft moon-violet ring, for thirty nights logged.', color: '#c4a5f5', color2: '#8b5cf6' },
  // Fantasy hair colors: records burn brighter each time.
  { id: 'first-pr', slot: 'hair', name: 'Copper Flame Hair', blurb: 'Copper-orange hair for your first record.', color: '#e86a1e', hair: ['#f08a3c', '#8a3a0c', '#ffc46b'] },
  { id: 'five-prs', slot: 'hair', name: 'Crimson Hair', blurb: 'Deep crimson hair for five records.', color: '#c22747', hair: ['#d94f6a', '#6e0f24', '#ff9db0'] },
  { id: 'ten-prs', slot: 'hair', name: 'Violet Hair', blurb: 'Violet hair for ten records.', color: '#8b5cf6', hair: ['#a87ef8', '#4a2a8a', '#d9c2ff'] },
  // Cape patterns.
  { id: 'phase-1-finisher', slot: 'cape', name: 'Diamond Cape Pattern', blurb: 'Gold diamonds down both sides of your cape.', color: '#f6d67c', kind: 'diamond' },
  { id: 'cycle-1-finisher', slot: 'cape', name: 'Chevron Cape Pattern', blurb: 'Gold chevrons down both sides of your cape.', color: '#f6d67c', kind: 'chevron' },
  { id: 'cycle-2-finisher', slot: 'cape', name: 'Wave Cape Pattern', blurb: 'Pale waves down both sides of your cape.', color: '#bfe8ff', kind: 'wave' },
  // Gem effects: showing up makes the gem glow.
  { id: 'three-day-checkin', slot: 'gem', name: 'Gem Sparkles', blurb: 'Small sparkles around your chest gem.', color: '#ffe9a8', kind: 'sparkle' },
  { id: 'two-week-checkin', slot: 'gem', name: 'Gem Pulse Rings', blurb: 'Glowing rings around your chest gem.', color: '#57d7e8', kind: 'pulse' },
  { id: 'measurement-tracker', slot: 'gem', name: 'Gem Starburst', blurb: 'Light rays bursting from your chest gem.', color: '#ffd23c', kind: 'starburst' },
  // Emote trails.
  { id: 'full-sequence-week', slot: 'emote', name: 'Confetti Trail', blurb: 'Confetti around your guardian when it celebrates.', color: '#e5566a', color2: '#57c8f8', kind: 'confetti' },
  { id: 'two-to-three-strength', slot: 'emote', name: 'Flame Trail', blurb: 'Small flames at your guardian\'s sides when it moves.', color: '#ff8a3c', color2: '#ffd23c', kind: 'flame' },
  { id: 'fifty-workouts', slot: 'emote', name: 'Gold Burst Trail', blurb: 'A ring of gold stars when your guardian celebrates.', color: '#f6d67c', color2: '#c9932b', kind: 'goldburst' },
  // Badge pins.
  { id: 'phase-3-finisher', slot: 'pin', name: 'Phase Pin', blurb: 'A gold star pin for finishing Phase 3.', color: '#c9932b', color2: '#f6d67c', kind: 'star' },
  { id: 'cycle-3-finisher', slot: 'pin', name: 'Stretch Pin', blurb: 'A teal diamond pin for finishing the third stretch.', color: '#0e7a7a', color2: '#2dd4bf', kind: 'diamond' },
  { id: 'cardio-1000', slot: 'pin', name: 'Thousand Pin', blurb: 'A sky-blue wave pin for 1,000 cardio minutes.', color: '#2f7fe0', color2: '#9fdcff', kind: 'wave' },
];

export type BadgeCosmeticPicks = Partial<Record<BadgeCosmeticSlot, string>>;

export function cosmeticById(id: string | undefined): BadgeCosmetic | undefined {
  return id ? BADGE_COSMETICS.find((c) => c.id === id) : undefined;
}

export function cosmeticsForSlot(slot: BadgeCosmeticSlot): BadgeCosmetic[] {
  return BADGE_COSMETICS.filter((c) => c.slot === slot);
}

/** The equipped cosmetic in one slot, or undefined for none. */
export function equippedCosmetic(
  picks: BadgeCosmeticPicks | undefined,
  slot: BadgeCosmeticSlot,
): BadgeCosmetic | undefined {
  const c = cosmeticById(picks?.[slot]);
  return c && c.slot === slot ? c : undefined;
}

/**
 * Keep only picks that are real, in the right slot, and unlocked by
 * an earned badge. Used by normalize (store.ts) so a hand-edited or
 * stale profile can never wear a cosmetic it did not earn; the
 * server save gate mirrors the same rule.
 */
export function sanitizeBadgeCosmetics(
  picks: unknown,
  earnedBadgeIds: string[],
): BadgeCosmeticPicks | undefined {
  if (!picks || typeof picks !== 'object' || Array.isArray(picks)) return undefined;
  const earned = new Set(earnedBadgeIds);
  const out: BadgeCosmeticPicks = {};
  for (const slot of BADGE_COSMETIC_SLOTS) {
    const id = (picks as Record<string, unknown>)[slot.id];
    if (typeof id !== 'string') continue;
    const c = cosmeticById(id);
    if (c && c.slot === slot.id && earned.has(id)) out[slot.id] = id;
  }
  return Object.keys(out).length ? out : undefined;
}
