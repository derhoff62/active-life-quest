// Shared guardian look options, used by GuardianAvatar, Onboarding, and
// Armor (Customize guardian), so the three screens can never drift apart.
// Colors are tunic colors; they must read clearly with the gold border,
// white text, and gem glow, in light and dark mode.
export const GUARDIAN_COLORS = [
  'Navy',
  'Forest',
  'Crimson',
  'Gold',
  'Teal',
  'Purple',
  'Silver',
  'Orange',
  'Pink',
  'Brown',
  'Black',
] as const;

export const COLOR_HEX: Record<string, string> = {
  Navy: '#124571',
  Forest: '#1e7a46',
  Crimson: '#a83232',
  Gold: '#c9a227',
  Teal: '#0e7a7a',
  Purple: '#6b3fa0',
  Silver: '#8a9aa8',
  Orange: '#c96a1e',
  Pink: '#c94f7c',
  Brown: '#7a4a21',
  Black: '#2b2f33',
};

export const GUARDIAN_GEMS = [
  'Sapphire',
  'Ruby',
  'Emerald',
  'Topaz',
  'Amethyst',
  'Diamond',
] as const;

export const GEM_HEX: Record<string, string> = {
  Sapphire: '#2f7fe0',
  Ruby: '#c22747',
  Emerald: '#1e9e5a',
  Topaz: '#e8a91c',
  Amethyst: '#8b5cf6',
  Diamond: '#9fc8e8',
};

export const GEM_LIGHT_HEX: Record<string, string> = {
  Sapphire: '#a8c8ff',
  Ruby: '#f08a9d',
  Emerald: '#7ed3a4',
  Topaz: '#f7cf6b',
  Amethyst: '#c4a5f5',
  Diamond: '#ffffff',
};

// Skin tones, plain names. Light (#f7d9ae) is the tone the avatar
// shipped with, so it is the default for old profiles. All six are
// spaced far enough apart to read clearly at 56px and at large
// preview, and dark enough / light enough that the dark dot eyes and
// firm mouth still read on every tone (see GuardianAvatar, which
// switches the brow/mouth shade on the two darkest tones).
export const SKIN_TONES = ['Fair', 'Light', 'Medium', 'Tan', 'Brown', 'Deep'] as const;
export const SKIN_HEX: Record<string, string> = {
  Fair: '#ffedd6',
  Light: '#f7d9ae',
  Medium: '#e5b183',
  Tan: '#c98a5a',
  Brown: '#8d5a35',
  Deep: '#54371e',
};
export const DEFAULT_SKIN_TONE = 'Light';
export function skinHex(tone: string | undefined): string {
  return (tone && SKIN_HEX[tone]) || SKIN_HEX.Light;
}
export function skinToneFor(tone: string | undefined): string {
  return tone && (SKIN_TONES as readonly string[]).includes(tone) ? tone : DEFAULT_SKIN_TONE;
}

// Hair styles, per look. Male "Short + beard" is the beard look; "Short"
// is clean-shaven; "Bald" is shaved with a beard, so the face is never bare.
// "Long" for Male is long hair with a beard. Female never has a beard.
export type GuardianLook = 'Female' | 'Male';
export const HAIR_OPTIONS: Record<GuardianLook, string[]> = {
  Female: ['Long', 'Ponytail', 'Bun', 'Curly', 'Braided', 'ShortBob', 'Topknot'],
  Male: ['Short', 'ShortBeard', 'Bald', 'Curly', 'Buzz', 'Long', 'ManBun'],
};
export const HAIR_LABELS: Record<string, string> = {
  Long: 'Long',
  Ponytail: 'Ponytail',
  Bun: 'Bun',
  Curly: 'Curly',
  Braided: 'Braided',
  ShortBob: 'Short bob',
  Topknot: 'Topknot',
  Short: 'Short',
  ShortBeard: 'Short + beard',
  Bald: 'Bald + beard',
  Buzz: 'Buzz cut',
  ManBun: 'Man bun',
};
// Which hair styles have a beard (Male only, never Female).
export const HAIR_WITH_BEARD = ['ShortBeard', 'Bald', 'Long'];
export const DEFAULT_HAIR: Record<GuardianLook, string> = {
  Female: 'Long',
  Male: 'ShortBeard',
};
// Hair colors (Dec 20, 2026 audit): style had a picker but color was
// fixed brown for everyone. Brown is the shipped tone, so old
// profiles keep their exact look. Each entry is [light, dark,
// highlight]; the dark end doubles as beard/brow shade, light enough
// on Gray/White that brows still read against skin.
export const HAIR_COLORS = ['Brown', 'Black', 'Blonde', 'Auburn', 'Gray', 'White'] as const;
export const HAIR_COLOR_HEX: Record<string, [string, string, string]> = {
  Brown: ['#8a4b2a', '#46230f', '#c98a4b'],
  Black: ['#3a3f47', '#14171c', '#7d8794'],
  Blonde: ['#e3b95c', '#9a742a', '#f7dc9a'],
  Auburn: ['#b5522a', '#5e2410', '#e88a52'],
  Gray: ['#9aa3ab', '#565e66', '#ccd3da'],
  White: ['#eef1f4', '#a9b2ba', '#ffffff'],
};
export const DEFAULT_HAIR_COLOR = 'Brown';
export function hairColorFor(v: string | undefined): string {
  return v && (HAIR_COLORS as readonly string[]).includes(v) ? v : DEFAULT_HAIR_COLOR;
}

// Per-class starting colors for onboarding (Dec 20, 2026 audit).
// One source, so the class buttons, draft restore, skip, and the
// untouched check can never disagree. Cape is an accent that
// contrasts the body (Ranger Forest-on-Forest and Spellweaver
// Purple-on-Purple capes were invisible against the torso).
export const CLASS_DEFAULT_COLORS: Record<GuardianClassId, { body: string; arm: string; leg: string; cape: string }> = {
  Guardian: { body: 'Navy', arm: 'Navy', leg: 'Navy', cape: 'Crimson' },
  Ranger: { body: 'Forest', arm: 'Forest', leg: 'Brown', cape: 'Brown' },
  Spellweaver: { body: 'Purple', arm: 'Purple', leg: 'Purple', cape: 'Teal' },
};

export function hairForLook(look: GuardianLook | undefined, hair: string | undefined): string {
  const l: GuardianLook = look === 'Male' ? 'Male' : 'Female';
  const opts = HAIR_OPTIONS[l];
  return hair && opts.includes(hair) ? hair : DEFAULT_HAIR[l];
}

// Body shape: Slim, Athletic, Strong. A small width change only, heroic
// and respectful, never a joke or a body-warping effect.
export const BUILD_OPTIONS = ['Slim', 'Athletic', 'Strong'] as const;
export type BuildType = (typeof BUILD_OPTIONS)[number];
export function buildWidth(build: string | undefined): number {
  if (build === 'Slim') return 0.84;
  if (build === 'Strong') return 1.18;
  return 1;
}

// Earnable wings (Derek, Dec 18, 2026: different wing types they can
// earn). Feathered is the Level 8 default every guardian already got;
// the rest are earned from real milestones already tracked in the
// profile (see earnedWingIds in store.ts) and picked in Customize
// guardian. Locked Legendary/Mythical wings hide their name as ???
// until earned, same as gear. 'none' is always selectable.
export const WING_TYPES = [
  { id: 'feathered', name: 'Feathered Wings', tier: 'Rare', how: 'Reach Level 8.' },
  { id: 'fairy', name: 'Fairy Wings', tier: 'Rare', how: 'Hold a balance test for 45 seconds.' },
  { id: 'shadow', name: 'Shadow Wings', tier: 'Legendary', how: 'Defeat 3 boss rounds.' },
  { id: 'dragon', name: 'Dragon Wings', tier: 'Legendary', how: 'Finish Phase 3 with an approved retest, or be moved up to Phase 4.' },
  { id: 'phoenix', name: 'Phoenix Wings', tier: 'Legendary', how: 'Check in 30 days in a row.' },
  { id: 'crystal', name: 'Crystal Wings', tier: 'Mythical', how: 'Reach Level 12.' },
] as const;
export type WingId = (typeof WING_TYPES)[number]['id'];
export type WingChoice = WingId | 'none';
export function isWingChoice(v: unknown): v is WingChoice {
  return v === 'none' || WING_TYPES.some((w) => w.id === v);
}

// Class back items (Derek, Dec 18, 2026): one milestone ladder, a
// different back item per class. Spellweaver earns the six wings
// above; Guardian earns banners/standards; Ranger earns hawk
// companions. The saved choice is the milestone SLOT, so switching
// class shows the equivalent item for the new class and nobody is
// locked out of the reward track for their starting class.
export const BACK_ITEM_SLOTS = [
  { id: 'level8', tier: 'Rare', how: 'Reach Level 8.' },
  { id: 'balance', tier: 'Rare', how: 'Hold a balance test for 45 seconds.' },
  { id: 'boss', tier: 'Legendary', how: 'Defeat 3 boss rounds.' },
  { id: 'phase3', tier: 'Legendary', how: 'Finish Phase 3 with an approved retest, or be moved up to Phase 4.' },
  { id: 'streak', tier: 'Legendary', how: 'Check in 30 days in a row.' },
  { id: 'level12', tier: 'Mythical', how: 'Reach Level 12.' },
] as const;
export type BackItemSlot = (typeof BACK_ITEM_SLOTS)[number]['id'];
export type BackItemChoice = BackItemSlot | 'none';
export type GuardianClassId = 'Guardian' | 'Ranger' | 'Spellweaver';
export const BACK_ITEMS: Record<GuardianClassId, Record<BackItemSlot, string>> = {
  Guardian: {
    level8: 'Trail Banner',
    balance: 'Steady Banner',
    boss: 'Night Standard',
    phase3: 'War Standard',
    streak: 'Dawn Banner',
    level12: 'Crystal Standard',
  },
  Ranger: {
    level8: 'Trail Hawk',
    balance: 'Steady Hawk',
    boss: 'Night Hawk',
    phase3: 'Ridge Hawk',
    streak: 'Dawn Hawk',
    level12: 'Crystal Hawk',
  },
  Spellweaver: {
    level8: 'Feathered Wings',
    balance: 'Fairy Wings',
    boss: 'Shadow Wings',
    phase3: 'Dragon Wings',
    streak: 'Phoenix Wings',
    level12: 'Crystal Wings',
  },
};
export function isBackItemChoice(v: unknown): v is BackItemChoice {
  return v === 'none' || BACK_ITEM_SLOTS.some((s) => s.id === v);
}
// Legacy wing picks (saved before back items) map to their slot.
export const WING_TO_SLOT: Record<string, BackItemSlot> = {
  feathered: 'level8',
  fairy: 'balance',
  shadow: 'boss',
  dragon: 'phase3',
  phoenix: 'streak',
  crystal: 'level12',
};
export const SLOT_TO_WING: Record<BackItemSlot, WingId> = {
  level8: 'feathered',
  balance: 'fairy',
  boss: 'shadow',
  phase3: 'dragon',
  streak: 'phoenix',
  level12: 'crystal',
};
export function backItemName(classId: string, slot: BackItemSlot): string {
  const items = BACK_ITEMS[classId as GuardianClassId] ?? BACK_ITEMS.Guardian;
  return items[slot] ?? items.level8;
}

// Unknown-value fallbacks (Dec 20, 2026 audit): a saved color, gem, or
// class the current lists no longer know must read as the shipped
// default everywhere, never as undefined art or a picker with nothing
// selected. normalizeProfile already rewrites the stored profile;
// these cover any read that happens before or outside normalize.
export const GUARDIAN_CLASSES: GuardianClassId[] = ['Guardian', 'Ranger', 'Spellweaver'];
export function guardianClassFor(v: string | undefined): GuardianClassId {
  return (GUARDIAN_CLASSES as string[]).includes(v || '') ? (v as GuardianClassId) : 'Guardian';
}
export function colorNameFor(v: string | undefined): string {
  return v && (GUARDIAN_COLORS as readonly string[]).includes(v) ? v : 'Navy';
}
export function colorHexFor(v: string | undefined): string {
  return COLOR_HEX[colorNameFor(v)];
}
export function gemNameFor(v: string | undefined): string {
  return v && (GUARDIAN_GEMS as readonly string[]).includes(v) ? v : 'Sapphire';
}
export function gemHexFor(v: string | undefined): string {
  return GEM_HEX[gemNameFor(v)];
}
export function classDefaultColorsFor(v: string | undefined): { body: string; arm: string; leg: string; cape: string } {
  return CLASS_DEFAULT_COLORS[guardianClassFor(v)];
}
