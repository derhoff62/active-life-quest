// GuardianAvatar — V6 EXACT MOCKUP PORT (Derek, Dec 20, 2026: "The
// mockup looks better" than v5). This is a literal translation of the
// puppet mockup drawing code (hidden_files/puppet-v3-dec20/gen3.py,
// poses from puppet-emotes-dec20/gen.py) into SVG: same 460x520
// coordinate space, same shape coordinates, same colors, same
// shading passes (cape folds, filigree, embroidery, gem glow, rim
// light, layered long-hair strands, almond eyes). The square card
// shows viewBox "0 30 460 460", the same cover-crop the side-by-side
// sheet used for the mockup. Classes, hair, skin, builds, colors,
// all 56 gear pieces, back items and the 22 puppet emotes are mapped
// onto that exact figure. No external images, no AI images.
import { memo, useId } from 'react';
import type { GuardianMood, GuardianState } from '../lib/store';
import { ARMOR } from '../lib/data';
import { armorKind, tierColor, weaponKind, equippedArmorPieces, equippedArmorInKind } from '../lib/equip';
import {
  COLOR_HEX,
  GEM_HEX,
  GEM_LIGHT_HEX,
  HAIR_COLOR_HEX,
  HAIR_WITH_BEARD,
  SLOT_TO_WING,
  WING_TO_SLOT,
  buildWidth,
  gemNameFor,
  guardianClassFor,
  hairColorFor,
  isBackItemChoice,
  hairForLook,
  skinHex,
  skinToneFor,
} from '../lib/guardianOptions';
import { equippedCosmetic } from '../lib/badgeCosmetics';
import { RARITY_ORDER, rarityColor, rarityOf, rarityRank } from '../lib/combat';

const SIZES = { large: 180, medium: 120, compact: 96, small: 72 } as const;
export type GuardianAvatarSize = keyof typeof SIZES;

export type PuppetAction =
  | 'idle' | 'wave' | 'celebrate' | 'attack' | 'block' | 'bow'
  | 'thumbs' | 'flex' | 'jump' | 'spin' | 'sleep' | 'hurt'
  | 'levelup' | 'taunt' | 'dance' | 'kneel' | 'point' | 'cheer'
  | 'sad' | 'determined' | 'shield-slam' | 'bow-draw' | 'cast';

export const PUPPET_ACTIONS: PuppetAction[] = [
  'wave', 'celebrate', 'attack', 'block', 'bow', 'thumbs', 'flex',
  'jump', 'spin', 'sleep', 'hurt', 'levelup', 'taunt', 'dance',
  'kneel', 'point', 'cheer', 'sad', 'determined', 'shield-slam',
  'bow-draw', 'cast',
];

export type GuardianScene = 'guardian' | 'ranger' | 'spellweaver' | 'forest' | 'shores' | 'peaks';
const CLASS_SCENE: Record<string, GuardianScene> = {
  Guardian: 'guardian', Ranger: 'ranger', Spellweaver: 'spellweaver',
};

export const DEFAULT_GUARDIAN: GuardianState = {
  name: 'Your guardian', classId: 'Guardian', color: 'Navy',
  gem: 'Sapphire', cape: true, skinColor: 'Light',
};

function shade(hex: string, amount: number): string {
  const n = hex.replace('#', '');
  const num = parseInt(n.length === 3 ? n.split('').map((c) => c + c).join('') : n, 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amount));
  const b = Math.min(255, Math.max(0, (num & 0xff) + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

type Pt = [number, number];
const R = (n: number) => Math.round(n * 10) / 10;
const P = (a: Pt[]) => a.map((p) => `${R(p[0])},${R(p[1])}`).join(' ');
const rotp = (p: Pt, c: Pt, deg: number): Pt => {
  const a = (deg * Math.PI) / 180; const x = p[0] - c[0]; const y = p[1] - c[1];
  return [c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a)];
};
// gen3 limb_pts, verbatim
function limb(p0: Pt, p1: Pt, w0: number, w1: number, bulge = 0): string {
  const dx = p1[0] - p0[0]; const dy = p1[1] - p0[1]; const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L; const ny = dx / L;
  const mx = (p0[0] + p1[0]) / 2; const my = (p0[1] + p1[1]) / 2;
  const q = (a: Pt, b: Pt) => `Q${R(a[0])} ${R(a[1])} ${R(b[0])} ${R(b[1])}`;
  return [
    `M${R(p0[0] + nx * w0)} ${R(p0[1] + ny * w0)}`,
    q([mx + nx * (w0 + w1) / 2 * (1 + bulge), my + ny * (w0 + w1) / 2 * (1 + bulge)], [p1[0] + nx * w1, p1[1] + ny * w1]),
    q([p1[0] + dx / L * w1 * 0.9, p1[1] + dy / L * w1 * 0.9], [p1[0] - nx * w1, p1[1] - ny * w1]),
    q([mx - nx * (w0 + w1) / 2 * (1 + bulge), my - ny * (w0 + w1) / 2 * (1 + bulge)], [p0[0] - nx * w0, p0[1] - ny * w0]),
    q([p0[0] - dx / L * w0 * 0.9, p0[1] - dy / L * w0 * 0.9], [p0[0] + nx * w0, p0[1] + ny * w0]),
    'Z',
  ].join(' ');
}
function star(c: Pt, r: number, r2?: number): string {
  const pts: Pt[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 === 0 ? r : (r2 ?? r * 0.48);
    pts.push([c[0] + rr * Math.cos(a), c[1] + rr * Math.sin(a)]);
  }
  return P(pts);
}
// deterministic pseudo-random for backdrop stars / gold dust
function rng(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// Pose table: gen3 BASE + puppet-emotes gen.py overrides, verbatim.
type Pose = { shR: number; elR: number; shL: number; elL: number; head: number; bounce: number; lean: number; smile: number; sparkle: number; blink: number };
const BASE: Pose = { shR: 25, elR: -20, shL: 27, elL: -40, head: 0, bounce: 0, lean: 0, smile: 0.35, sparkle: 0, blink: 0 };
const POSES: Record<PuppetAction, Partial<Pose>> = {
  idle: {},
  wave: { shR: 128, elR: 34, head: -5, smile: 0.8 },
  celebrate: { shR: 128, elR: 8, shL: 126, elL: 10, smile: 1, bounce: -5, sparkle: 1 },
  attack: { shR: 105, elR: -55, shL: 55, elL: -70, lean: 7, smile: 0.15 },
  block: { shL: 78, elL: -18, shR: 35, elR: -65, lean: -3, smile: 0.1 },
  bow: { shR: 18, elR: -78, shL: 18, elL: -78, lean: 13, head: 14, smile: 0.5, bounce: 7 },
  thumbs: { shR: 66, elR: -118, head: -3, smile: 0.85 },
  flex: { shR: 80, elR: -148, shL: 80, elL: -148, smile: 0.9, bounce: -3 },
  jump: { shR: 128, elR: 5, shL: 128, elL: 5, smile: 1, bounce: -9, sparkle: 0.7 },
  spin: { shR: 96, elR: 0, shL: 96, elL: 0, lean: -6, smile: 0.9 },
  sleep: { shR: 30, elR: -95, head: 9, smile: 0.05, blink: 0.9 },
  hurt: { shR: 55, elR: -90, shL: 60, elL: -95, lean: -8, head: 6, smile: 0, bounce: 4 },
  levelup: { shR: 130, elR: 6, shL: 130, elL: 6, smile: 1, bounce: -8, sparkle: 1 },
  taunt: { shR: 112, elR: -38, shL: 42, elL: -88, lean: 5, head: -4, smile: 0.55 },
  dance: { shR: 118, elR: 36, shL: 58, elL: -105, lean: -7, head: -7, smile: 1, bounce: -6, sparkle: 0.6 },
  kneel: { shR: 16, elR: -35, shL: 16, elL: -35, head: 10, smile: 0.3, bounce: 20, lean: 5 },
  point: { shR: 92, elR: 0, head: -2, smile: 0.7 },
  cheer: { shR: 130, elR: 4, shL: 130, elL: 4, smile: 1, bounce: -6, sparkle: 0.8 },
  sad: { shR: 10, elR: -12, shL: 10, elL: -12, head: 13, smile: 0, lean: 6, bounce: 8 },
  determined: { shR: 48, elR: -95, shL: 48, elL: -95, lean: 4, head: -2, smile: 0.2 },
  'shield-slam': { shL: 96, elL: -10, shR: 70, elR: -80, lean: 9, smile: 0.3, bounce: 5 },
  'bow-draw': { shR: 86, elR: -18, shL: 36, elL: -166, lean: -4, smile: 0.25 },
  cast: { shR: 118, elR: -30, shL: 88, elL: -60, smile: 0.6, sparkle: 0.8 },
};

function GuardianAvatarInner({
  guardian, level, size = 'large', label, background, face, action, backItemAllowed = true,
}: {
  guardian: GuardianState | null;
  level: number;
  size?: GuardianAvatarSize;
  label?: string;
  background?: GuardianScene;
  face?: GuardianMood;
  action?: PuppetAction;
  // False until Derek approves the assessment: back items are
  // approval-gated like gear (earnedBackItemSlots), so the Level 8
  // default must not show early. Callers with the doc pass
  // assessmentApproved(doc); reward popups leave the default.
  backItemAllowed?: boolean;
}) {
  const g = guardian ?? DEFAULT_GUARDIAN;
  // Unknown saved class reads as Guardian everywhere (audit3: it kept
  // shield/sword/scene but lost the circlet and the level crown).
  const classId = guardianClassFor(g.classId);
  const isRanger = classId === 'Ranger';
  const isSpellweaver = classId === 'Spellweaver';
  const isFemale = g.look !== 'Male';
  const hair = hairForLook(g.look, g.hair);
  const hasBeard = !isFemale && HAIR_WITH_BEARD.includes(hair);
  const bw = buildWidth(g.build);
  const px = SIZES[size];
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const id = (n: string) => `${n}-${uid}`;
  const scene: GuardianScene = background ?? CLASS_SCENE[classId];

  const actionFace: Partial<Record<PuppetAction, GuardianMood>> = {
    wave: 'thumbs-up', celebrate: 'celebrate', attack: 'strong', block: 'determined',
    bow: 'thumbs-up', thumbs: 'thumbs-up', flex: 'strong', jump: 'celebrate',
    spin: 'celebrate', sleep: 'tired', hurt: 'struggling', levelup: 'celebrate',
    taunt: 'strong', dance: 'celebrate', kneel: 'tired', point: 'determined',
    cheer: 'celebrate', sad: 'struggling', determined: 'determined',
    'shield-slam': 'strong', 'bow-draw': 'determined', cast: 'strong',
  };
  const MOODS: GuardianMood[] = ['celebrate', 'determined', 'tired', 'strong', 'struggling', 'thumbs-up'];
  const moodFor = (m: string | undefined): GuardianMood | undefined =>
    m && (MOODS as string[]).includes(m) ? (m as GuardianMood) : undefined;
  const faceId: GuardianMood = moodFor(face) ?? (action ? actionFace[action] : undefined) ?? moodFor(g.mood) ?? 'determined';
  // A picked mood is a face, not a permanent pose: Celebrate/Strong as
  // the default mood used to leave the avatar arms-up / mid-attack on
  // every tab that passes no action. Poses come from `action` only.
  const act: PuppetAction = action ?? 'idle';
  const p: Pose = { ...BASE, ...POSES[act] };
  // Stored mood uses the same smile values as the explicit face
  // below, so the Customize preview matches every other tab exactly.
  if (!action && faceId === 'celebrate') p.smile = 0.95;
  if (!action && faceId === 'strong') p.smile = 0.68;
  if (!action && faceId === 'determined') p.smile = 0.18;
  if (!action && faceId === 'tired') { p.blink = 0.85; p.smile = 0.05; p.head = 6; }
  if (!action && faceId === 'struggling') { p.smile = 0; p.head = 8; p.lean = 4; }
  if (!action && faceId === 'thumbs-up') p.smile = 0.88;
  // An explicit mood face (Customize preview passes action="wave"
  // face={mood}) overrides the pose smile/brows/mouth below, so the
  // preview actually changes per mood. Sad/hurt/sleep actions keep
  // their own expression via `expr` in the head art.
  if (face) {
    if (faceId === 'celebrate') p.smile = 0.95;
    if (faceId === 'strong') p.smile = 0.68;
    if (faceId === 'thumbs-up') p.smile = 0.88;
    if (faceId === 'determined') p.smile = 0.18;
    if (faceId === 'tired') { p.smile = 0.05; p.blink = Math.max(p.blink, 0.8); }
    if (faceId === 'struggling') p.smile = 0;
  }

  // --- palette: mockup GEAR.base verbatim for the default guardian ---
  // Unknown body/overall color reads as exact Navy (audit3: 'Neon'
  // shaded a different navy torso mismatching Navy arms/legs).
  const bodyName = g.bodyColor && COLOR_HEX[g.bodyColor] ? g.bodyColor
    : g.color && COLOR_HEX[g.color] ? g.color : 'Navy';
  const main = COLOR_HEX[bodyName];
  const palFor = (name: string): [string, string] =>
    name === 'Navy' ? ['#3d6db4', '#1d3a6e'] : [shade(COLOR_HEX[name] ?? main, 55), shade(COLOR_HEX[name] ?? main, -35)];
  const armor: [string, string] = palFor(bodyName);
  const armorHi = bodyName === 'Navy' ? '#7fa8dd' : shade(armor[0], 55);
  const armorLo = bodyName === 'Navy' ? '#12264a' : shade(armor[1], -30);
  // Arms / Legs color slots (Customize + onboarding pickers): fall back
  // to the body color on old profiles that never picked them. These
  // pickers used to change nothing on the avatar at all.
  const armName = g.armColor && COLOR_HEX[g.armColor] ? g.armColor : bodyName;
  const armPal: [string, string] = armName === bodyName ? armor : palFor(armName);
  const armHi = armName === 'Navy' ? '#7fa8dd' : shade(armPal[0], 55);
  const legName = g.legColor && COLOR_HEX[g.legColor] ? g.legColor : bodyName;
  const legPal: [string, string] = legName === bodyName ? armor : palFor(legName);
  const legHi = legName === 'Navy' ? '#7fa8dd' : shade(legPal[0], 55);
  const capeName = g.capeColor && COLOR_HEX[g.capeColor] ? g.capeColor : isRanger ? 'Forest' : isSpellweaver ? 'Purple' : 'Crimson';
  const capeMain = COLOR_HEX[capeName];
  const cape: [string, string] = capeName === 'Crimson' ? ['#c2273a', '#6e0f1e'] : [shade(capeMain, 30), shade(capeMain, -55)];
  const capeHi = capeName === 'Crimson' ? '#e5566a' : shade(cape[0], 45);
  const trim: [string, string] = ['#f6d67c', '#c9932b'];
  const trimHi = '#ffe9a8';
  const gemName = gemNameFor(g.gem);
  const gem = GEM_HEX[gemName];
  const gemLight = GEM_LIGHT_HEX[gemName];
  const pants: [string, string] = legName === 'Navy' ? ['#2c3e63', '#16233f']
    : legName === 'Purple' ? ['#3a2a63', '#1d1438']
    : [shade(COLOR_HEX[legName] ?? main, -15), shade(COLOR_HEX[legName] ?? main, -75)];
  const shieldPal: [string, string] = bodyName === 'Navy'
    ? ['#3d6db4', '#16294f'] : [armor[0], shade(armor[1], -18)];

  const skinTone = skinToneFor(g.skinColor);
  const skinBase = skinHex(skinTone);
  const SKIN: [string, string] = skinTone === 'Light' ? ['#f7cf9f', '#e8a96f'] : [shade(skinBase, 18), shade(skinBase, -38)];
  const SKIN_SH = skinTone === 'Light' ? '#d18a4e' : shade(skinBase, -62);
  const SKIN_HI = skinTone === 'Light' ? '#ffe3ba' : shade(skinBase, 42);
  const skinIsDark = skinTone === 'Brown' || skinTone === 'Deep';
  // Badge cosmetics (Dec 20, 2026): earned looks only, one per
  // slot. Normalize already stripped unearned picks, so whatever
  // is here was earned. Fantasy hair color overrides the natural
  // hair color pick while equipped; unequipping brings it back.
  const bcFrame = equippedCosmetic(g.badgeCosmetics, 'frame');
  const bcTitle = equippedCosmetic(g.badgeCosmetics, 'title');
  const bcAura = equippedCosmetic(g.badgeCosmetics, 'aura');
  const bcHair = equippedCosmetic(g.badgeCosmetics, 'hair');
  const bcCape = equippedCosmetic(g.badgeCosmetics, 'cape');
  const bcGem = equippedCosmetic(g.badgeCosmetics, 'gem');
  const bcEmote = equippedCosmetic(g.badgeCosmetics, 'emote');
  const bcPin = equippedCosmetic(g.badgeCosmetics, 'pin');
  const hairPal = bcHair?.hair ?? HAIR_COLOR_HEX[hairColorFor(g.hairColor)];
  const HAIR: [string, string] = [hairPal[0], hairPal[1]];
  const HAIR_HI = hairPal[2];
  const HAIR_DARK = shade(hairPal[1], -18);
  // Beard/brows from the LIGHT end of the palette: the dark end made
  // Blonde beards brown, Gray near-black and White mid-gray, and
  // White/Gray brows vanished on Fair skin. Darken just enough for
  // contrast against skin; fantasy badge hair keeps its own palette.
  const BEARD = shade(hairPal[0], -28);
  const BROW = shade(hairPal[0], -62);
  const BOOT: [string, string] = ['#6b4630', '#3a2415'];
  const STEEL: [string, string] = ['#f2f6fb', '#93a9c4'];
  const STEEL_D = '#5f7896';

  // equipped gear
  const equippedWeapon = ARMOR.find((a) => a.id === g.equippedWeaponId);
  const equippedArmors = equippedArmorPieces(g);
  const kinds = new Set(equippedArmors.map((a) => armorKind(a)));
  const pieceIn = (k: string) => equippedArmors.find((a) => armorKind(a) === k);
  const tierOf = (k: string) => { const pc = pieceIn(k); return pc ? tierColor(rarityOf(pc)) : null; };
  const weaponKindEq = equippedWeapon ? weaponKind(equippedWeapon) : null;
  const weaponTier = equippedWeapon ? tierColor(rarityOf(equippedWeapon)) : null;
  // Rarity look (Derek, Dec 20, 2026): the highest rarity worn
  // drives the aura. Common plain, Rare soft trim glow, Epic
  // particles, Legendary gold aura and filigree, Mythical dramatic
  // purple and gold. Behind the figure, never over the face.
  const wornRarities = [equippedWeapon, ...equippedArmors].filter(Boolean).map((pc) => rarityOf(pc!));
  const topRarity = wornRarities.length
    ? RARITY_ORDER[Math.max(...wornRarities.map((r) => rarityRank(r)))]
    : 'Common';
  const topRarityColor = rarityColor(topRarity);
  const helmEquipped = kinds.has('helm');
  const crownPiece = equippedArmorInKind(g, 'crown');
  // An equipped crown/circlet piece always wins over the level-10
  // auto-crown, so equipping the circlet at high level still shows it.
  const showCrown = (!!crownPiece && /crown/i.test(crownPiece.name))
    || (level >= 10 && classId === 'Guardian' && !crownPiece);
  const circletEquipped = !!crownPiece && /circlet/i.test(crownPiece.name);
  // Equipped-only set motif colour (Dec 20, 2026 gear audit): pieces in
  // the same kind and tier used to render pixel-identical because only
  // the tier accent changed. The motif (ember orange, tide cyan, peak
  // pale, storm yellow...) plus a bigger per-kind element below makes
  // every equipped piece visibly different. Baseline (no gear) is the
  // untouched mockup.
  const nameOf = (k: string) => pieceIn(k)?.name.toLowerCase() ?? '';
  const motifOf = (n: string): string | null =>
    /ember|flame/.test(n) ? '#e86a1e'
    : /tide|river|wave/.test(n) ? '#2aa8c8'
    : /summit/.test(n) ? '#eef4fa'
    : /peak|snow/.test(n) ? '#7d9dbd'
    : /storm|lightning/.test(n) ? '#f2d878'
    : /first light/.test(n) ? '#ffd23c'
    : /sun|dawn/.test(n) ? '#ff9a3c'
    : /void|night|shadow/.test(n) ? '#5b3a9e'
    : /star|crystal/.test(n) ? '#bfe3ff'
    : /wind/.test(n) ? '#a8e0d8'
    : /excalibur|truthbound|twenty wins/.test(n) ? '#f2d878'
    : /feral/.test(n) ? '#e8dcc4'
    : /thousand/.test(n) ? '#57d7e8'
    : /long road/.test(n) ? '#c9a86a'
    : /trailwarden/.test(n) ? '#1e9e8a'
    : /long game|trail|steady|wanderer|traveler/.test(n) ? '#3f8a52'
    : /iron|veteran|sturdy|apprentice|guardian|mountain king|dragon/.test(n) ? '#8a9aa8'
    : null;
  const accentOf = (k: string) => motifOf(nameOf(k)) ?? tierOf(k) ?? undefined;
  // A bogus saved backItem (corrupt draft/profile that skipped
  // normalize) must read as no pick, never reach the palette
  // lookups below: bannerPal/hawkPal[unknown] is undefined and
  // destructuring it crashed every tab for all three classes.
  const backPick = isBackItemChoice(g.backItem) ? g.backItem : undefined;
  const backSlot = !backItemAllowed || backPick === 'none' || g.wing === 'none'
    ? null
    : backPick ?? (g.wing ? WING_TO_SLOT[g.wing] : level >= 8 ? 'level8' : null);
  const wingType = backSlot && isSpellweaver ? SLOT_TO_WING[backSlot] : null;

  const name = guardian ? `${g.name} the ${classId}` : 'Your guardian';
  const caption = label ?? `${name} · Level ${level}`;

  // --- geometry, gen3 draw_guardian at t=0.6 (breath/cape/hair sway) ---
  const cx = 230; const ground = 468;
  const bounce = p.bounce; const bob = 0.99;
  const hipY = 292 + bounce * 0.35;
  const shoY = 168 + bounce + bob;
  const lean = p.lean;
  const L = (x: number, y: number): Pt => rotp([cx + x, y], [cx, hipY], lean);
  const T = (x: number, y: number): Pt => L(x * bw * (1 + 0.896 * 0.006), y);
  const capeSw = 4.0; const hairSw = 2.27;

  // strand, gen3 draw_strand verbatim (static sway)
  const strand = (root: Pt, length: number, side: number, drift: number, wave: number, phase: number, sway: number, width: number, fill: string, key: string) => {
    const c: [number, number, number][] = [];
    for (let i = 0; i <= 26; i++) {
      const s = i / 26;
      c.push([root[0] + side * drift * s + Math.sin(s * 2.1 * Math.PI + phase) * wave * s + sway * s * s,
        root[1] + length * s - Math.sin(s * Math.PI) * 4, s]);
    }
    const left: Pt[] = []; const right: Pt[] = [];
    for (const [x, y, s] of c) {
      const w = width * (1 - s * 0.88) * (0.55 + 0.45 * Math.sin(Math.min(1, s * 1.6) * Math.PI / 2));
      left.push([x - w, y]); right.push([x + w, y]);
    }
    const tip: Pt = [c[26][0] + sway * 0.15, c[26][1] + 12];
    const hl = c.slice(2, -3).map(([x, y, s]) => [x - width * 0.32 * (1 - s * 0.7), y] as Pt);
    const hl2 = c.slice(3, -5).map(([x, y, s]) => [x + width * 0.3 * (1 - s * 0.7), y] as Pt);
    return (
      <g key={key}>
        <polygon points={P([...left, tip, ...right.reverse()])} fill={fill} stroke={HAIR_DARK} strokeWidth="1.5" strokeLinejoin="round" />
        <polyline points={P(hl)} fill="none" stroke={HAIR_HI} strokeWidth="2.3" opacity="0.59" strokeLinecap="round" />
        <polyline points={P(hl2)} fill="none" stroke={HAIR_DARK} strokeWidth="2" opacity="0.43" strokeLinecap="round" />
      </g>
    );
  };

  // long hair back, gen3 draw_long_hair_back verbatim
  const longHairBack = (headC: Pt) => {
    const length = isFemale ? 218 : 172;
    const dark: [string, string] = [HAIR[1], HAIR_DARK];
    const left: Pt[] = []; const right: Pt[] = []; const hem: Pt[] = [];
    for (let i = 0; i <= 20; i++) {
      const s = i / 20;
      left.push([headC[0] - 48 - Math.sin(s * Math.PI) * 15 + Math.sin(s * 5.2 + 0.84) * 3.5 * s + hairSw * s * s,
        headC[1] - 18 + (length - 6) * s]);
    }
    for (let k = 0; k < 7; k++) {
      const fx = -38 + k * 12.6;
      hem.push([headC[0] + fx + hairSw, headC[1] - 18 + length - 4 - (k % 2 ? 10 : 0)]);
      if (k < 6) hem.push([headC[0] + fx + 6.3 + hairSw, headC[1] - 18 + length + 13 - (k % 3) * 4]);
    }
    for (let i = 20; i >= 0; i--) {
      const s = i / 20;
      right.push([headC[0] + 48 + Math.sin(s * Math.PI) * 15 + Math.sin(s * 5.2 + 2.94) * 3.5 * s + hairSw * s * s,
        headC[1] - 18 + (length - 6) * s]);
    }
    const top: Pt[] = [[headC[0] + 34, headC[1] - 38], [headC[0], headC[1] - 50], [headC[0] - 34, headC[1] - 38]];
    const rows: [number, number, string, number][] = [
      [-30, 0.92, dark[0], 10.5], [-18, 1.0, dark[0], 11], [-6, 0.96, dark[0], 11],
      [6, 1.02, dark[0], 11], [18, 0.98, dark[0], 11], [30, 0.9, dark[0], 10.5],
      [-36, 0.86, `url(#${id('hairGrad')})`, 9.5], [-24, 0.97, `url(#${id('hairGrad')})`, 10],
      [-12, 1.04, `url(#${id('hairGrad')})`, 10], [0, 0.94, `url(#${id('hairGrad')})`, 10],
      [12, 1.05, `url(#${id('hairGrad')})`, 10], [24, 0.96, `url(#${id('hairGrad')})`, 10],
      [36, 0.85, `url(#${id('hairGrad')})`, 9.5],
    ];
    return (
      <g className="puppet-hair-back">
        <polygon points={P([...left, ...hem, ...right, ...top])} fill={`url(#${id('hairDarkGrad')})`} stroke={HAIR_DARK} strokeWidth="2" strokeLinejoin="round" />
        {rows.map(([dx, lf, fill, wdt], idx) => strand(
          [headC[0] + dx, headC[1] - 30 + Math.abs(dx) * 0.28], length * lf,
          dx < 0 ? -1 : 1, 21 + Math.abs(dx) * 0.3, 6.5, idx * 0.85,
          Math.sin(0.6 * 2 * Math.PI / 3.4 + 0.8 - idx * 0.22) * 5.5, wdt, fill, `lh${idx}`,
        ))}
        {[46, 96, 148].filter((yy) => yy <= length - 24).map((yy, k) => {
          const pts: Pt[] = [];
          for (let i = 0; i <= 12; i++) {
            const s = i / 12;
            pts.push([headC[0] - 40 + 80 * s, headC[1] + yy + Math.sin(s * Math.PI) * 9]);
          }
          return <polyline key={k} points={P(pts)} fill="none" stroke={HAIR_HI} strokeWidth={5.5 - k} opacity="0.25" strokeLinecap="round" filter={`url(#${id('soft')})`} />;
        })}
      </g>
    );
  };

  // --- backdrop, gen3 _backdrop_draw + particles (static t=0.6) ---
  const sky: [string, string] = scene === 'ranger' || scene === 'forest' ? ['#1e4630', '#0a2016']
    : scene === 'spellweaver' ? ['#33245c', '#140d2c']
    : scene === 'shores' ? ['#1d4a66', '#0a2438']
    : scene === 'peaks' ? ['#2c3e52', '#101c2a']
    : ['#1e345c', '#0d1a34'];
  const starRnd = rng(11);
  const bgStars = Array.from({ length: 46 }, () => [8 + starRnd() * 444, 8 + starRnd() * 392, 0.8 + starRnd() * 1.2, 0.2 + starRnd() * 0.39] as const);
  const dustRnd = rng(23);
  const dust = Array.from({ length: 34 }, (_, i) => {
    const bx = 50 + dustRnd() * 360; const by = 36 + dustRnd() * 394;
    const speed = 4 + dustRnd() * 7; const ph = dustRnd() * 6.28;
    const x = bx + Math.sin(0.42 + ph) * 7;
    const y = by - ((0.6 * speed + ph * 13) % 46);
    const r = 1.1 + dustRnd() * 1.8;
    const a = (70 + 90 * (0.5 + 0.5 * Math.sin(1.02 + ph * 3))) / 255;
    return { x, y, r, a, spark: i % 7 === 0 };
  });

  // arm geometry, gen3 verbatim
  const armGeo = (side: number, shA: number, elA: number) => {
    const sho = L(side * 54 * bw, shoY + 12);
    const dirv = (deg: number): Pt => { const a = (deg * Math.PI) / 180; return [side * Math.sin(a), Math.cos(a)]; };
    const dv = dirv(shA);
    const elb: Pt = [sho[0] + dv[0] * 56, sho[1] + dv[1] * 56];
    const dv2 = dirv(shA + elA);
    const hand: Pt = [elb[0] + dv2[0] * 52, elb[1] + dv2[1] * 52];
    return { sho, elb, hand, dv2 };
  };
  const armL = armGeo(-1, p.shL, p.elL);
  const armR = armGeo(1, p.shR, p.elR);

  const scroll = (fc: Pt, fr: number, start: number, key: string, w = 2.2, op = 0.8) => {
    const pts: Pt[] = [];
    for (let i = 0; i < 17; i++) {
      const a = (i / 16) * Math.PI * 1.85 + start;
      pts.push([fc[0] + Math.cos(a) * fr * (1 - i / 46), fc[1] + Math.sin(a) * fr * 0.78 * (1 - i / 46)]);
    }
    return <polyline key={key} points={P(pts)} fill="none" stroke={trim[0]} strokeWidth={w} opacity={op} strokeLinecap="round" />;
  };

  // back items behind cape
  const bannerPal: Record<string, [string, string, string]> = {
    level8: ['#7a8a99', '#4a5a68', '#d8dee6'], balance: ['#1e7a46', '#0f4a28', '#f2d878'],
    boss: ['#2c1e44', '#140c24', '#8b5cf6'], phase3: ['#a83232', '#5e1616', '#f2d878'],
    streak: ['#e86a1e', '#8a3a0c', '#ffe9b0'], level12: ['#f2d878', '#b8912a', '#ffffff'],
  };
  const hawkPal: Record<string, [string, string, string]> = {
    level8: ['#8a6238', '#6b4a26', '#e8d9b0'], balance: ['#2e7a6b', '#1c5548', '#f2d878'],
    boss: ['#2c2440', '#171126', '#c4a5f5'], phase3: ['#c46a2a', '#8a4416', '#ffffff'],
    streak: ['#e86a1e', '#b84a10', '#fff3c4'], level12: ['#f2d878', '#d9b64a', '#ffffff'],
  };
  const wingPal: Record<string, [string, string]> = {
    feathered: ['#dbe7f2', '#8aa4bd'], fairy: ['#bfe8d8', '#5fb894'], shadow: ['#3a2a55', '#171126'],
    dragon: ['#a83232', '#5e1616'], phoenix: ['#f28a3c', '#a83232'], crystal: ['#cfe8ff', '#7ab4dd'],
  };
  const backItemArt = !backSlot ? null : isSpellweaver && wingType ? (
    <g>
      {[-1, 1].map((s) => {
        const [wc, wd] = wingPal[wingType];
        return (
          <g key={s}>
            {[0, 1, 2, 3].map((k) => (
              <path key={k} d={`M${cx + s * 38} ${shoY + 26 + k * 22} C${cx + s * (104 + k * 10)} ${shoY - 64 + k * 40} ${cx + s * (148 + k * 6)} ${shoY - 30 + k * 44} ${cx + s * (138 + k * 4)} ${shoY + 22 + k * 36} C${cx + s * 104} ${shoY + 8 + k * 30} ${cx + s * 66} ${shoY + 18 + k * 22} ${cx + s * 38} ${shoY + 26 + k * 22} Z`}
                fill={k % 2 ? wd : wc} opacity={(wingType === 'fairy' ? 0.55 : 0.95) - k * 0.07}
                stroke={wingType === 'shadow' ? '#8b5cf6' : wd} strokeWidth="2.6" />
            ))}
            {wingType === 'fairy' && [0, 1, 2].map((k) => (
              <circle key={k} cx={cx + s * (96 + k * 26)} cy={shoY - 18 + k * 42} r={7 - k} fill="#ffffff" opacity="0.75" />
            ))}
            {wingType === 'dragon' && (
              <g>
                <path d={`M${cx + s * 128} ${shoY - 52} L${cx + s * 150} ${shoY - 84} L${cx + s * 140} ${shoY - 40} Z`} fill="#e8dcc4" stroke="#8a7a5c" strokeWidth="2" />
                {[0, 1, 2].map((k) => (
                  <path key={k} d={`M${cx + s * 44} ${shoY + 20 + k * 26} Q${cx + s * 104} ${shoY - 6 + k * 40} ${cx + s * (140 + k * 4)} ${shoY + 16 + k * 36}`}
                    fill="none" stroke="#5e1616" strokeWidth="3.4" opacity="0.8" />
                ))}
              </g>
            )}
            {wingType === 'phoenix' && [0, 1, 2].map((k) => (
              <path key={k} d={`M${cx + s * (132 + k * 4)} ${shoY + 6 + k * 38} Q${cx + s * (156 + k * 4)} ${shoY - 14 + k * 38} ${cx + s * (142 + k * 4)} ${shoY + 26 + k * 38} Q${cx + s * 134} ${shoY + 18 + k * 38} ${cx + s * (132 + k * 4)} ${shoY + 6 + k * 38} Z`}
                fill="#ffd23c" stroke="#e86a1e" strokeWidth="2" opacity="0.95" />
            ))}
            {(wingType === 'crystal' || wingType === 'shadow' || wingType === 'feathered') && [0, 1, 2, 3].map((k) => (
              <path key={k} d={`M${cx + s * 48} ${shoY + 22 + k * 22} L${cx + s * (136 + k * 4)} ${shoY + 16 + k * 36}`}
                stroke={wingType === 'shadow' ? '#b388e8' : wingType === 'feathered' ? '#5f7896' : '#ffffff'} strokeWidth="2.6" opacity="0.85" strokeLinecap="round" />
            ))}
          </g>
        );
      })}
    </g>
  ) : isRanger ? (() => {
    const [hb, hw, ha] = hawkPal[backSlot];
    const hx = cx - 120; const hy = shoY - 6;
    return (
      <g transform={`translate(${hx} ${hy + 30}) scale(1.18) translate(${-hx} ${-(hy + 30)})`}>
        {/* perch branch the talons grip, running into the cape */}
        <path d={`M${hx - 42} ${hy + 62} Q${hx + 6} ${hy + 50} ${hx + 58} ${hy + 56}`} fill="none" stroke="#4a2f18" strokeWidth="9" strokeLinecap="round" />
        <path d={`M${hx - 42} ${hy + 60} Q${hx + 6} ${hy + 48} ${hx + 58} ${hy + 54}`} fill="none" stroke="#7a4a21" strokeWidth="4.5" strokeLinecap="round" />
        <path d={`M${hx - 34} ${hy + 58} Q${hx - 44} ${hy + 42} ${hx - 34} ${hy + 34} Q${hx - 26} ${hy + 46} ${hx - 34} ${hy + 58} Z`} fill="#3f8a52" stroke="#1d4a2c" strokeWidth="1.6" />
        <path d={`M${hx + 6} ${hy + 34} L${hx - 8} ${hy + 78} L${hx + 4} ${hy + 82} L${hx + 14} ${hy + 44} Z`} fill={hw} />
        <ellipse cx={hx} cy={hy + 22} rx="17" ry="24" fill={hb} stroke={hw} strokeWidth="2" transform={`rotate(-14 ${hx} ${hy + 22})`} />
        <path d={`M${hx - 12} ${hy + 2} Q${hx + 16} ${hy + 16} ${hx + 8} ${hy + 44} Q${hx - 8} ${hy + 34} ${hx - 12} ${hy + 2} Z`} fill={hw} opacity="0.85" />
        <circle cx={hx + 10} cy={hy - 6} r="12" fill={hb} stroke={hw} strokeWidth="2" />
        <path d={`M${hx + 20} ${hy - 10} Q${hx + 32} ${hy - 4} ${hx + 21} ${hy + 3} Q${hx + 16} ${hy - 3} ${hx + 20} ${hy - 10} Z`} fill="#e8a91c" stroke="#8a5c00" strokeWidth="1.6" />
        <circle cx={hx + 13} cy={hy - 8} r="2.6" fill="#140c04" />
        <path d={`M${hx + 2} ${hy - 16} Q${hx + 12} ${hy - 20} ${hx + 19} ${hy - 13}`} fill="none" stroke={ha} strokeWidth="3" strokeLinecap="round" />
        <path d={`M${hx - 4} ${hy + 44} L${hx - 5} ${hy + 53} M${hx + 6} ${hy + 44} L${hx + 7} ${hy + 53}`} stroke="#e8a91c" strokeWidth="3.4" strokeLinecap="round" />
        <path d={`M${hx - 10} ${hy + 52} Q${hx - 5} ${hy + 58} ${hx} ${hy + 52} M${hx + 2} ${hy + 52} Q${hx + 7} ${hy + 58} ${hx + 12} ${hy + 52}`} fill="none" stroke="#e8a91c" strokeWidth="3" strokeLinecap="round" />
        {backSlot === 'level8' && <path d={`M${hx - 10} ${hy + 12} Q${hx + 2} ${hy + 20} ${hx + 12} ${hy + 12} L${hx + 12} ${hy + 20} Q${hx + 2} ${hy + 28} ${hx - 10} ${hy + 20} Z`} fill="#3f8a52" opacity="0.95" />}
        {backSlot === 'balance' && <circle cx={hx + 2} cy={hy + 30} r="6" fill="#f2d878" stroke="#8a5c00" strokeWidth="1.8" />}
        {backSlot === 'boss' && <circle cx={hx + 13} cy={hy - 8} r="4.4" fill="#c4a5f5" opacity="0.9" />}
        {backSlot === 'phase3' && <path d={`M${hx} ${hy - 17} Q${hx + 12} ${hy - 22} ${hx + 21} ${hy - 14}`} fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />}
        {backSlot === 'streak' && [0, 1, 2].map((k) => (
          <path key={k} d={`M${hx + 2 + k * 5} ${hy - 16} Q${hx - 2 + k * 5} ${hy - 34} ${hx + 6 + k * 5} ${hy - 18} Z`} fill="#ffd23c" stroke="#e86a1e" strokeWidth="1.6" />
        ))}
        {backSlot === 'level12' && <polygon points={star([hx + 2, hy + 26], 9, 3.6)} fill="#bfe3ff" stroke="#ffffff" strokeWidth="1.6" />}
      </g>
    );
  })() : (() => {
    const [bc, bd, bt] = bannerPal[backSlot];
    const bx = cx - 140;
    return (
      <g>
        <rect x={bx - 3} y={shoY - 88} width="6" height="330" rx="3" fill="#5b3a1e" stroke="#3a2415" strokeWidth="1.6" />
        <circle cx={bx} cy={shoY - 94} r="7" fill={bt} stroke={bd} strokeWidth="2" />
        <path d={`M${bx + 3} ${shoY - 80} L${bx + 66} ${shoY - 80} L${bx + 66} ${shoY + 34} L${bx + 34} ${shoY + 14} L${bx + 3} ${shoY + 34} Z`}
          fill={bc} stroke={bd} strokeWidth="2.4" />
        <path d={`M${bx + 10} ${shoY - 72} L${bx + 59} ${shoY - 72} L${bx + 59} ${shoY + 24} L${bx + 34} ${shoY + 6} L${bx + 10} ${shoY + 24} Z`}
          fill="none" stroke={bt} strokeWidth="2.4" opacity="0.85" />
        <polygon points={star([bx + 34, shoY - 34], 17)} fill={bt} opacity="0.95" />
      </g>
    );
  })();

  // cape, gen3 verbatim
  const capeD = (() => {
    const a = L(-52 * bw, shoY + 4); const b = L(52 * bw, shoY + 4);
    return `M${R(a[0])} ${R(a[1])} C${cx - 112} ${shoY + 96} ${cx - 104 + capeSw} 380 ${cx - 80 + capeSw * 1.4} ${ground - 4} ` +
      `Q${cx - 44 + capeSw * 1.2} ${ground - 18} ${cx - 18 + capeSw} ${ground - 6} ` +
      `Q${cx + capeSw} ${ground - 18} ${cx + 18 + capeSw} ${ground - 6} ` +
      `Q${cx + 46 + capeSw * 1.2} ${ground - 18} ${cx + 82 + capeSw * 1.4} ${ground - 4} ` +
      `C${cx + 106 + capeSw} 380 ${cx + 114} ${shoY + 96} ${R(b[0])} ${R(b[1])} Q${cx} ${shoY + 22} ${R(a[0])} ${R(a[1])} Z`;
  })();
  const hemPts: Pt[] = [
    [cx - 76 + capeSw * 1.35, ground - 16], [cx - 44 + capeSw * 1.2, ground - 30],
    [cx - 18 + capeSw, ground - 18], [cx + capeSw, ground - 30],
    [cx + 18 + capeSw, ground - 18], [cx + 46 + capeSw * 1.2, ground - 30],
    [cx + 78 + capeSw * 1.35, ground - 16],
  ];
  const cloakTier = tierOf('cloak');
  const cloakPiece = pieceIn('cloak');
  const capeArt = g.cape === false && !cloakPiece ? null : (
    <g className="puppet-cape">
      <path d={capeD} fill={`url(#${id('capeGrad')})`} stroke="#2a0a12" strokeWidth="2" />
      {([[-52, 15, 0.27], [-16, 11, 0.22], [26, 13, 0.25], [58, 10, 0.2]] as const).map(([fx, wdt, al], i) => (
        <path key={i} d={`M${cx + fx * 0.55} ${shoY + 26} C${cx + fx + capeSw * 0.6} 300 ${cx + fx + capeSw} 390 ${cx + fx * 1.12 + capeSw * 1.3} ${ground - 14} L${cx + (fx + wdt) * 1.12 + capeSw * 1.3} ${ground - 14} C${cx + fx + wdt + capeSw} 390 ${cx + fx + wdt + capeSw * 0.6} 300 ${cx + (fx + wdt) * 0.55} ${shoY + 26} Z`}
          fill="#000" opacity={al} filter={`url(#${id('soft')})`} />
      ))}
      {[-34, 8, 44].map((fx) => (
        <path key={fx} d={`M${cx + fx * 0.55} ${shoY + 30} C${cx + fx + capeSw * 0.6} 300 ${cx + fx + capeSw} 390 ${cx + fx * 1.1 + capeSw * 1.3} ${ground - 18}`}
          fill="none" stroke={capeHi} strokeWidth="3.2" opacity="0.43" strokeLinecap="round" filter={`url(#${id('soft')})`} />
      ))}
      <path d={`M${R(L(52 * bw, shoY + 8)[0])} ${R(L(52 * bw, shoY + 8)[1])} C${cx + 110} ${shoY + 102} ${cx + 104 + capeSw} 380 ${cx + 82 + capeSw * 1.4} ${ground - 8}`}
        fill="none" stroke="#ffd9a0" strokeWidth="3" opacity="0.59" strokeLinecap="round" />
      <polyline points={P(hemPts)} fill="none" stroke={cloakTier ?? trim[1]} strokeWidth="5" opacity="0.86" strokeLinejoin="round" />
      <polyline points={P(hemPts)} fill="none" stroke={cloakTier ?? trim[0]} strokeWidth="2.6" opacity="0.94" strokeLinejoin="round" />
      <polyline points={P(hemPts.map(([x, y]) => [x, y - 13] as Pt))} fill="none" stroke={trim[0]} strokeWidth="1.8" opacity="0.71" strokeLinejoin="round" />
      {hemPts.slice(1, -1).map(([hx, hy], i) => (
        <polygon key={i} points={P([[hx, hy - 24], [hx + 5, hy - 18], [hx, hy - 12], [hx - 5, hy - 18]])} fill={cloakTier ?? trim[0]} opacity="0.88" />
      ))}
      {cloakPiece && (
        <g>
          {[-1, 1].map((s) => (
            <path key={s} d={`M${cx + s * 58 * bw} ${shoY + 16} C${cx + s * 104} ${shoY + 100} ${cx + s * 98 + capeSw} 380 ${cx + s * 76 + capeSw * 1.35} ${ground - 12}`}
              fill="none" stroke={accentOf('cloak') ?? trim[0]} strokeWidth="5" opacity="0.85" strokeLinecap="round" />
          ))}
          {/mantle/.test(nameOf('cloak')) && (
            <path d={`M${cx - 66 * bw} ${shoY + 30} Q${cx} ${shoY - 6} ${cx + 66 * bw} ${shoY + 30} L${cx + 58 * bw} ${shoY + 48} Q${cx} ${shoY + 14} ${cx - 58 * bw} ${shoY + 48} Z`}
              fill={shade(accentOf('cloak') ?? '#c9a86a', -25)} stroke={armorLo} strokeWidth="2" opacity="0.95" />
          )}
          {/twenty wins/.test(nameOf('cloak')) && hemPts.map(([hx, hy], i) => (
            <polygon key={i} points={star([hx, hy - 38], 7, 3)} fill={cloakTier ?? trim[0]} opacity="0.95" />
          ))}
          {/long road/.test(nameOf('cloak')) && [-1, 1].map((s) => (
            <path key={s} d={`M${cx + s * 84} ${shoY + 120} C${cx + s * 92 + capeSw} 330 ${cx + s * 84 + capeSw * 1.2} 400 ${cx + s * 70 + capeSw * 1.3} ${ground - 20}`}
              fill="none" stroke="#fff3c4" strokeWidth="4" strokeDasharray="10 9" opacity="0.8" strokeLinecap="round" />
          ))}
        </g>
      )}
      {bcCape && [-1, 1].map((s) => [0, 1, 2, 3].map((k) => {
        // Motifs step inward as the cape narrows and stop well above
        // the hem (the 5th row used to float below the cape at the feet).
        const px2 = cx + s * (84 - k * 5) + capeSw * (0.7 + k * 0.16);
        const py2 = shoY + 92 + k * 48;
        if (bcCape.kind === 'chevron') return (
          <polyline key={`${s}-${k}`} points={P([[px2 - 15, py2 - 9], [px2, py2 + 8], [px2 + 15, py2 - 9]])}
            fill="none" stroke={bcCape.color} strokeWidth="6" opacity="0.92" strokeLinecap="round" strokeLinejoin="round" />
        );
        if (bcCape.kind === 'wave') return (
          <path key={`${s}-${k}`} d={`M${px2 - 17} ${py2} Q${px2 - 8} ${py2 - 12} ${px2} ${py2} Q${px2 + 8} ${py2 + 12} ${px2 + 17} ${py2}`}
            fill="none" stroke={bcCape.color} strokeWidth="5.4" opacity="0.92" strokeLinecap="round" />
        );
        return (
          <polygon key={`${s}-${k}`} points={P([[px2, py2 - 15], [px2 + 10.5, py2], [px2, py2 + 15], [px2 - 10.5, py2]])}
            fill={bcCape.color} stroke="#8a5c00" strokeWidth="1.8" opacity="0.95" />
        );
      }))}
      {[-1, 1].map((s) => [0, 1, 2].map((k) => {
        const bx = cx + s * (58 - k * 17) + capeSw * 1.25; const by = ground - 52 - k * 15;
        const pts: Pt[] = [];
        for (let i = 0; i < 15; i++) {
          const a = (i / 14) * Math.PI * 1.7 + (s > 0 ? 0 : Math.PI);
          pts.push([bx + Math.cos(a) * (9 - k * 1.6), by + Math.sin(a) * (7 - k * 1.2)]);
        }
        return <polyline key={`${s}-${k}`} points={P(pts)} fill="none" stroke={cloakTier ?? trim[0]} strokeWidth="2.1" opacity="0.75" strokeLinecap="round" />;
      }))}
    </g>
  );

  // legs, gen3 verbatim
  const bootsTier = tierOf('boots');
  const legsArt = (
    <g>
      {[-1, 1].map((side) => {
        const kneeling = act === 'kneel';
        const hip: Pt = [cx + side * 26 * bw, hipY];
        const knee: Pt = kneeling
          ? (side < 0 ? [cx - 64 * bw, hipY + 70] : [cx + 50 * bw, ground - 16])
          : [cx + side * 35 * bw, hipY + 72];
        const ankle: Pt = kneeling
          ? (side < 0 ? [cx - 60 * bw, ground - 26] : [cx + 106 * bw, ground - 14])
          : [cx + side * 39 * bw, ground - 26];
        const [bx, by] = ankle;
        return (
          <g key={side}>
            <path d={limb(hip, knee, 21, 15, 0.12)} fill={`url(#${id('pantsGrad')})`} stroke="#0d1526" strokeWidth="2" />
            <path d={limb(knee, ankle, 15.5, 11, 0.1)} fill={`url(#${id('legGrad')})`} stroke={armorLo} strokeWidth="2" />
            {/leggings/.test(nameOf('boots')) && <path d={limb(hip, knee, 20, 14, 0.12)} fill={accentOf('boots') ?? undefined} opacity="0.5" />}
            {/greaves/.test(nameOf('boots')) && (
              <g>
                <path d={limb(knee, ankle, 14.5, 10, 0.1)} fill={accentOf('boots') ?? undefined} opacity="0.45" />
                <path d={`M${knee[0]} ${knee[1] + 14} L${ankle[0]} ${ankle[1] - 12}`} stroke={bootsTier ?? trim[0]} strokeWidth="4" strokeLinecap="round" />
              </g>
            )}
            <path d={`M${knee[0] + side * 2} ${knee[1] + 8} L${ankle[0] + side * 2} ${ankle[1] - 4}`} stroke={legHi} strokeWidth="3" opacity="0.59" strokeLinecap="round" />
            {bootsTier && <path d={`M${knee[0] - 13} ${ankle[1] - 16} L${ankle[0] + 13} ${ankle[1] - 16}`} stroke={bootsTier} strokeWidth="5" strokeLinecap="round" />}
            <ellipse cx={knee[0]} cy={knee[1]} rx="15" ry="13" fill={/greaves/.test(nameOf('boots')) ? (accentOf('boots') ?? undefined) : `url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="2" />
            <ellipse cx={knee[0] - 4} cy={knee[1] - 4} rx="6" ry="4.5" fill={trimHi} opacity="0.78" />
            {kneeling && side > 0 ? (
              <g>
                <path d={`M${bx - 16} ${by - 6} L${bx + 18} ${by - 4} Q${bx + 30} ${by - 2} ${bx + 30} ${by + 6} Q${bx + 30} ${by + 13} ${bx + 18} ${by + 13} L${bx - 14} ${by + 12} Q${bx - 20} ${by + 4} ${bx - 16} ${by - 6} Z`}
                  fill={/boots/.test(nameOf('boots')) ? shade(accentOf('boots') ?? '#6b4630', -35) : `url(#${id('bootGrad')})`} stroke="#241207" strokeWidth="2" />
                <path d={`M${bx - 15} ${by - 7} L${bx - 6} ${by - 7} L${bx - 6} ${by + 12} L${bx - 15} ${by + 12} Z`}
                  fill={bootsTier ?? `url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="1.6" />
              </g>
            ) : (
              <g>
                <path d={`M${bx - 14} ${by - 8} L${bx + 14} ${by - 8} C${bx + 15} ${by + 4} ${bx + 22} ${by + 8} ${bx + 23} ${by + 16} Q${bx + 23} ${by + 24} ${bx + 14} ${by + 24} L${bx - 14} ${by + 24} Q${bx - 17} ${by + 24} ${bx - 16} ${by + 14} L${bx - 14} ${by - 8} Z`}
                  fill={/boots/.test(nameOf('boots')) ? shade(accentOf('boots') ?? '#6b4630', -35) : `url(#${id('bootGrad')})`} stroke="#241207" strokeWidth="2" />
                <path d={`M${bx - 15} ${by - 10} L${bx + 15} ${by - 10} L${bx + 15} ${by - 2} L${bx - 15} ${by - 2} Z`}
                  fill={bootsTier ?? `url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="1.6" />
              </g>
            )}
          </g>
        );
      })}
      {act === 'kneel' && <ellipse cx={cx} cy={ground - 6} rx="72" ry="13" fill="#000" opacity="0.25" filter={`url(#${id('soft')})`} />}
    </g>
  );

  // torso, gen3 verbatim
  const chestTier = tierOf('chest');
  const beltTier = tierOf('belt');
  const gemC = T(0, shoY + 58);
  const torsoArt = (
    <g>
      <path d={`M${P([T(-56, shoY + 2)])} C${P([T(-61, shoY + 42)])} ${P([T(-48, shoY + 86)])} ${P([T(-38, hipY - 18)])} Q${P([T(0, hipY - 6)])} ${P([T(40, hipY - 18)])} C${P([T(48, shoY + 86)])} ${P([T(61, shoY + 42)])} ${P([T(56, shoY + 2)])} Q${P([T(0, shoY - 14)])} ${P([T(-56, shoY + 2)])} Z`}
        fill={`url(#${id('armorGrad')})`} stroke={armorLo} strokeWidth="2.4" />
      {[-1, 1].map((s) => (
        <path key={s} d={`M${P([T(s * 6, shoY + 16)])} Q${P([T(s * 38, shoY + 8)])} ${P([T(s * 46, shoY + 38)])} Q${P([T(s * 40, shoY + 66)])} ${P([T(s * 10, shoY + 70)])} Q${P([T(s * 2, shoY + 42)])} ${P([T(s * 6, shoY + 16)])} Z`}
          fill={armorHi} opacity="0.27" filter={`url(#${id('soft')})`} />
      ))}
      <path d={`M${P([T(0, shoY + 14)])} L${P([T(0, hipY - 34)])}`} stroke={armorLo} strokeWidth="2.4" opacity="0.55" strokeLinecap="round" />
      {pieceIn('chest') && /chestplate/.test(nameOf('chest')) && (
        <g>
          <path d={`M${P([T(-46, shoY + 14)])} Q${P([T(0, shoY + 2)])} ${P([T(46, shoY + 14)])} C${P([T(50, shoY + 52)])} ${P([T(40, shoY + 88)])} ${P([T(30, hipY - 30)])} Q${P([T(0, hipY - 20)])} ${P([T(-30, hipY - 30)])} C${P([T(-40, shoY + 88)])} ${P([T(-50, shoY + 52)])} ${P([T(-46, shoY + 14)])} Z`}
            fill={accentOf('chest') ?? undefined} opacity="0.48" />
          <path d={`M${P([T(-40, shoY + 30)])} L${P([T(0, shoY + 76)])} L${P([T(40, shoY + 30)])}`} fill="none" stroke={chestTier ?? trim[0]} strokeWidth="4" opacity="0.9" strokeLinejoin="round" />
          {/summit/.test(nameOf('chest')) && [[-30, 34], [-14, 24], [16, 26], [30, 38]].map(([dx, dy], i) => { const sp = T(dx, shoY + dy); return <circle key={i} cx={sp[0]} cy={sp[1]} r="4" fill="#ffffff" opacity="0.95" />; })}
          {/peak/.test(nameOf('chest')) && <polygon points={star(T(0, shoY + 30), 9, 3.6)} fill="#57d7e8" opacity="0.95" />}
          {/storm/.test(nameOf('chest')) && (() => { const bp = T(37, shoY + 60); return <polygon points={P([[bp[0] + 7, bp[1] - 16], [bp[0] - 8, bp[1] + 3], [bp[0] - 1, bp[1] + 3], [bp[0] - 5, bp[1] + 17], [bp[0] + 10, bp[1] - 4], [bp[0] + 2, bp[1] - 4]])} fill="#ffffff" stroke="#c9932b" strokeWidth="1.8" strokeLinejoin="round" />; })()}
          {/sun/.test(nameOf('chest')) && (() => { const sp = T(37, shoY + 60); return (
            <g>
              <circle cx={sp[0]} cy={sp[1]} r="8" fill="#ffd23c" stroke="#e86a1e" strokeWidth="2.4" />
              {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
                <path key={a} d={`M${sp[0] + Math.cos(a * Math.PI / 180) * 11} ${sp[1] + Math.sin(a * Math.PI / 180) * 11} L${sp[0] + Math.cos(a * Math.PI / 180) * 16} ${sp[1] + Math.sin(a * Math.PI / 180) * 16}`} stroke="#ff9a3c" strokeWidth="3.4" strokeLinecap="round" />
              ))}
            </g> ); })()}
        </g>
      )}
      {chestTier && <ellipse cx={gemC[0]} cy={gemC[1]} rx="23" ry="25" fill="none" stroke={chestTier} strokeWidth="5" opacity="0.95" />}
      <path d={`M${P([T(-44, shoY + 22)])} Q${P([T(0, shoY + 44)])} ${P([T(44, shoY + 22)])}`} fill="none" stroke={chestTier ?? trim[0]} strokeWidth="4.5" opacity="0.92" strokeLinecap="round" />
      <path d={`M${P([T(-44, shoY + 22)])} Q${P([T(0, shoY + 44)])} ${P([T(44, shoY + 22)])}`} fill="none" stroke={trimHi} strokeWidth="1.6" opacity="0.86" strokeLinecap="round" />
      {[-1, 1].map((s) => (
        <g key={s}>
          {([[34, shoY + 52, 11], [26, shoY + 78, 8], [38, shoY + 92, 6.5]] as const).map(([fx, fy, fr], k) =>
            scroll(T(s * fx, fy), fr, s > 0 ? 2.6 : 0.5, `tf${s}-${k}`))}
          <polygon points={P([[T(s * 42, shoY + 66)[0], T(s * 42, shoY + 66)[1] - 6], [T(s * 42, shoY + 66)[0] + 4.5, T(s * 42, shoY + 66)[1]], [T(s * 42, shoY + 66)[0], T(s * 42, shoY + 66)[1] + 6], [T(s * 42, shoY + 66)[0] - 4.5, T(s * 42, shoY + 66)[1]]])} fill={trim[0]} opacity="0.9" />
        </g>
      ))}
      {/* Ranger strap under the gem, not across it */}
      {isRanger && <path d={`M${P([T(-42, shoY + 8)])} L${P([T(38, hipY - 16)])}`} stroke="#5b3a1e" strokeWidth="9" opacity="0.85" strokeLinecap="round" />}
      <ellipse cx={gemC[0]} cy={gemC[1]} rx="36" ry="38" fill={gemLight} opacity="0.34" filter={`url(#${id('soft2')})`} />
      <ellipse cx={gemC[0]} cy={gemC[1]} rx="22" ry="24" fill="#fff" opacity="0.16" filter={`url(#${id('soft')})`} />
      {/* dark halo so a gem matching the body colour still reads */}
      <ellipse cx={gemC[0]} cy={gemC[1]} rx="20" ry="22" fill="#0d1830" opacity="0.88" />
      <ellipse cx={gemC[0]} cy={gemC[1]} rx="17" ry="19" fill={`url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="2" />
      <ellipse cx={gemC[0]} cy={gemC[1]} rx="13" ry="15" fill={`url(#${id('gemGrad')})`} stroke={shade(gem, -85)} strokeWidth="2.6" />
      <path d={`M${gemC[0] - 13} ${gemC[1]} L${gemC[0] + 13} ${gemC[1]} M${gemC[0]} ${gemC[1] - 15} L${gemC[0]} ${gemC[1] + 15}`} stroke={shade(gem, -70)} strokeWidth="1.8" opacity="0.65" />
      <ellipse cx={gemC[0] - 4.5} cy={gemC[1] - 6} rx="4.4" ry="6" fill="#fff" opacity="0.9" />
      <polygon points={star(gemC, 4.8)} fill="#fff" opacity="0.92" />
      {bcGem?.kind === 'sparkle' && ([[-30, -22], [30, -26], [-34, 16], [34, 12], [0, -38]] as const).map(([dx, dy], i) => (
        <polygon key={i} points={star([gemC[0] + dx, gemC[1] + dy], i === 4 ? 15 : 12, 4.2)} fill={bcGem.color} stroke="#c9932b" strokeWidth="1.6" opacity="0.96" />
      ))}
      {bcGem?.kind === 'pulse' && [26, 36, 46].map((r, i) => (
        <ellipse key={r} cx={gemC[0]} cy={gemC[1]} rx={r} ry={r * 1.08} fill="none" stroke={bcGem.color} strokeWidth={4.4 - i} opacity={0.9 - i * 0.22} />
      ))}
      {bcGem?.kind === 'starburst' && Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * 2 * Math.PI + 0.4;
        return <path key={i} d={`M${gemC[0] + Math.cos(a) * 24} ${gemC[1] + Math.sin(a) * 26} L${gemC[0] + Math.cos(a) * 46} ${gemC[1] + Math.sin(a) * 50}`}
          stroke={bcGem.color} strokeWidth="5" opacity="0.92" strokeLinecap="round" />;
      })}
      {[shoY + 88, shoY + 104].map((yy) => (
        <path key={yy} d={`M${P([T(-26, yy)])} Q${P([T(0, yy + 7)])} ${P([T(26, yy)])}`} fill="none" stroke={armorLo} strokeWidth="2.2" opacity="0.43" strokeLinecap="round" />
      ))}
      <path d={`M${P([T(55, shoY + 10)])} C${P([T(58, shoY + 46)])} ${P([T(50, shoY + 82)])} ${P([T(41, hipY - 20)])}`}
        fill="none" stroke="#ffd9a0" strokeWidth="3" opacity="0.65" strokeLinecap="round" />
      {/* belt + faulds */}
      <path d={`M${P([T(-43, hipY - 24)])} Q${P([T(0, hipY - 14)])} ${P([T(43, hipY - 24)])} L${P([T(42, hipY - 4)])} Q${P([T(0, hipY + 5)])} ${P([T(-42, hipY - 4)])} Z`}
        fill={beltTier ? shade(beltTier, -45) : `url(#${id('bootGrad')})`} stroke="#241207" strokeWidth="2" />
      {beltTier && [-32, -20, 20, 32].map((dx) => { const sp = T(dx, hipY - 13); return <circle key={dx} cx={sp[0]} cy={sp[1]} r="3.6" fill={beltTier} stroke={armorLo} strokeWidth="1.2" />; })}
      {(() => { const bc = T(0, hipY - 13); return (
        <g>
          <path d={`M${bc[0] - 14} ${bc[1] - 9} L${bc[0] + 14} ${bc[1] - 9} Q${bc[0] + 16} ${bc[1]} ${bc[0] + 13} ${bc[1] + 10} L${bc[0] - 13} ${bc[1] + 10} Q${bc[0] - 16} ${bc[1]} ${bc[0] - 14} ${bc[1] - 9} Z`}
            fill={beltTier ?? `url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="2" />
          <polygon points={star(bc, 7)} fill={armorLo} />
        </g> ); })()}
      {[-1, 0, 1].map((s) => { const fx = s * 30; return (
        <g key={s}>
          <path d={`M${P([T(fx - 17, hipY - 2)])} L${P([T(fx + 17, hipY - 2)])} C${P([T(fx + 16, hipY + 22)])} ${P([T(fx + 10, hipY + 36)])} ${P([T(fx, hipY + 40)])} C${P([T(fx - 10, hipY + 36)])} ${P([T(fx - 16, hipY + 22)])} ${P([T(fx - 17, hipY - 2)])} Z`}
            fill={`url(#${id('armorGrad')})`} stroke={armorLo} strokeWidth="2" />
          <polyline points={P([T(fx - 13, hipY + 30), T(fx, hipY + 37), T(fx + 13, hipY + 30)])} fill="none" stroke={trim[0]} strokeWidth="3" opacity="0.86" strokeLinejoin="round" />
        </g> ); })}
      {/* cape clasps + chain */}
      {[-1, 1].map((s) => { const cl = T(s * 40, shoY + 16); return (
        <g key={s}>
          <circle cx={cl[0]} cy={cl[1]} r="8" fill={`url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="1.8" />
          <circle cx={cl[0]} cy={cl[1]} r="3.6" fill={`url(#${id('gemGrad')})`} />
        </g> ); })}
      <path d={`M${P([T(-40, shoY + 18)])} Q${P([T(0, shoY + 34)])} ${P([T(40, shoY + 18)])}`} fill="none" stroke={trim[0]} strokeWidth="2.4" opacity="0.78" />
    </g>
  );

  // Tabard hangs from the hip OUTSIDE the animated upper group:
  // inside it, upper rotation swung the tip sideways over the legs
  // (decorative lines crossing legs) and detached it at the waist.
  // The belt/faulds in the upper group cover its top edge.
  const tabardArt = (
    <g>
      {/* tabard */}
      <path d={`M${P([T(-19, hipY - 6)])} L${P([T(19, hipY - 6)])} C${P([T(17, hipY + 42)])} ${P([T(12, hipY + (act === 'kneel' ? 48 : 78))])} ${P([T(0, hipY + (act === 'kneel' ? 60 : isSpellweaver ? 118 : 96))])} C${P([T(-12, hipY + (act === 'kneel' ? 48 : 78))])} ${P([T(-17, hipY + 42)])} ${P([T(-19, hipY - 6)])} Z`}
        fill={/tabard/.test(nameOf('chest')) ? shade(accentOf('chest') ?? '#3d6db4', -20) : `url(#${id('capeGrad')})`} stroke="#2a0a12" strokeWidth="2" />
      <path d={`M${P([T(-15, hipY + 2)])} C${P([T(-13, hipY + 42)])} ${P([T(-9, hipY + 72)])} ${P([T(0, hipY + 88)])} C${P([T(9, hipY + 72)])} ${P([T(13, hipY + 42)])} ${P([T(15, hipY + 2)])}`}
        fill="none" stroke={chestTier ?? trim[0]} strokeWidth="2.6" opacity="0.86" />
      <polygon points={star(T(0, hipY + 34), /tabard/.test(nameOf('chest')) ? 14 : 10)} fill={/tabard/.test(nameOf('chest')) ? (chestTier ?? trim[0]) : trim[0]} opacity="0.94" />
      {bcPin && (() => { const pc = T(0, hipY + (act === 'kneel' ? 44 : 64)); return (
        <g>
          <circle cx={pc[0]} cy={pc[1]} r="16.5" fill={bcPin.color} stroke={trim[0]} strokeWidth="3.4" />
          {bcPin.kind === 'star' && <polygon points={star(pc, 8.5, 3.6)} fill="#fff" />}
          {bcPin.kind === 'diamond' && <polygon points={P([[pc[0], pc[1] - 8.5], [pc[0] + 6.5, pc[1]], [pc[0], pc[1] + 8.5], [pc[0] - 6.5, pc[1]]])} fill="#fff" />}
          {bcPin.kind === 'wave' && <path d={`M${pc[0] - 8} ${pc[1]} Q${pc[0] - 4} ${pc[1] - 7} ${pc[0]} ${pc[1]} Q${pc[0] + 4} ${pc[1] + 7} ${pc[0] + 8} ${pc[1]}`} fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />}
        </g>
      ); })()}
    </g>
  );

  // arms + pauldrons, gen3 verbatim
  const handsTier = tierOf('hands');
  const gloved = /glove|gauntlet/.test(nameOf('hands'));
  const gripFill = gloved ? shade(handsTier ?? '#7d93a8', 5) : `url(#${id('skinGrad')})`;
  const pauldronTier = tierOf('pauldrons');
  const armArt = (side: number, a: ReturnType<typeof armGeo>) => {
    const { sho, elb, hand, dv2 } = a;
    const mid: Pt = [(elb[0] + hand[0]) / 2, (elb[1] + hand[1]) / 2];
    const pc: Pt = [sho[0] + side * 7, sho[1] - 9];
    return (
      <g key={side}>
        <path d={limb(sho, elb, 19, 14.5, 0.16)} fill={`url(#${id('armGrad')})`} stroke={armorLo} strokeWidth="2" />
        <circle cx={elb[0]} cy={elb[1]} r="14.5" fill={armPal[0]} />
        <path d={limb(elb, hand, 15.5, 11.5, 0.14)} fill={handsTier ? shade(accentOf('hands') ?? handsTier, 20) : `url(#${id('armGrad')})`} stroke={armorLo} strokeWidth="2" />
        <path d={`M${mid[0] - dv2[1] * 13} ${mid[1] + dv2[0] * 13} L${mid[0] + dv2[1] * 13} ${mid[1] - dv2[0] * 13}`}
          stroke={handsTier ?? trim[0]} strokeWidth="4" opacity="0.9" strokeLinecap="round" />
        <path d={`M${elb[0] + side * 5} ${elb[1] + 6} L${hand[0] + side * 4} ${hand[1] - 6}`} stroke={armHi} strokeWidth="3" opacity="0.55" strokeLinecap="round" />
        {/bracer/.test(nameOf('hands')) && [0.3, 0.62].map((f) => {
          const bp: Pt = [elb[0] + (hand[0] - elb[0]) * f, elb[1] + (hand[1] - elb[1]) * f];
          return <path key={f} d={`M${bp[0] - dv2[1] * 14} ${bp[1] + dv2[0] * 14} L${bp[0] + dv2[1] * 14} ${bp[1] - dv2[0] * 14}`} stroke={accentOf('hands') ?? trim[0]} strokeWidth="7" strokeLinecap="round" />;
        })}
        {/gauntlet/.test(nameOf('hands')) && (() => { const wp: Pt = [elb[0] + (hand[0] - elb[0]) * 0.8, elb[1] + (hand[1] - elb[1]) * 0.8]; return (
          <path d={`M${wp[0] - dv2[1] * 17} ${wp[1] + dv2[0] * 17} L${wp[0] + dv2[1] * 17} ${wp[1] - dv2[0] * 17}`} stroke={accentOf('hands') ?? trim[0]} strokeWidth="11" strokeLinecap="round" />
        ); })()}
        {/glove/.test(nameOf('hands')) && (() => { const wp: Pt = [elb[0] + (hand[0] - elb[0]) * 0.8, elb[1] + (hand[1] - elb[1]) * 0.8]; return (
          <path d={`M${wp[0] - dv2[1] * 13} ${wp[1] + dv2[0] * 13} L${wp[0] + dv2[1] * 13} ${wp[1] - dv2[0] * 13}`} fill="none" stroke="#fff3c4" strokeWidth="3" strokeDasharray="5 4" strokeLinecap="round" />
        ); })()}
        {/many wins/.test(nameOf('hands')) && <polygon points={star(mid, 10, 4)} fill="#ffffff" stroke={handsTier ?? trim[0]} strokeWidth="1.6" opacity="0.98" />}
        {/storm/.test(nameOf('hands')) && <polygon points={P([[mid[0] + 5, mid[1] - 14], [mid[0] - 7, mid[1] + 2], [mid[0] - 1, mid[1] + 2], [mid[0] - 4, mid[1] + 15], [mid[0] + 9, mid[1] - 3], [mid[0] + 2, mid[1] - 3]])} fill="#ffffff" stroke="#c9932b" strokeWidth="1.6" strokeLinejoin="round" />}
        <ellipse cx={hand[0]} cy={hand[1]} rx="12.5" ry="13.5" fill={gripFill} stroke={SKIN_SH} strokeWidth="1.8" />
        <ellipse cx={hand[0] - side * 9} cy={hand[1] + 3} rx="5.5" ry="7" fill={gripFill} stroke={SKIN_SH} strokeWidth="1.4" transform={`rotate(${side * 24} ${hand[0] - side * 9} ${hand[1] + 3})`} />
        <ellipse cx={hand[0] - 3} cy={hand[1] - 5} rx="5" ry="4" fill={SKIN_HI} opacity="0.71" />
        {act === 'thumbs' && side === 1 && (
          <g>
            <path d={`M${hand[0] - 5} ${hand[1] - 6} Q${hand[0] - 9} ${hand[1] - 34} ${hand[0] + 1} ${hand[1] - 37} Q${hand[0] + 11} ${hand[1] - 34} ${hand[0] + 8} ${hand[1] - 6} Z`}
              fill={gripFill} stroke={SKIN_SH} strokeWidth="2" />
            {[-2, 4, 10].map((dy) => (
              <path key={dy} d={`M${hand[0] - 9} ${hand[1] + dy} Q${hand[0]} ${hand[1] + dy + 3} ${hand[0] + 9} ${hand[1] + dy}`}
                fill="none" stroke={SKIN_SH} strokeWidth="1.8" strokeLinecap="round" />
            ))}
          </g>
        )}
        {act === 'point' && side === 1 && (
          <path d={`M${hand[0] + 4} ${hand[1] - 3} L${hand[0] + 38} ${hand[1] - 5} Q${hand[0] + 46} ${hand[1] - 4} ${hand[0] + 38} ${hand[1] + 2} L${hand[0] + 6} ${hand[1] + 5} Z`}
            fill={gripFill} stroke={SKIN_SH} strokeWidth="1.8" strokeLinejoin="round" />
        )}
        {act === 'wave' && side === 1 && [-9, -3, 3, 9].map((dx) => (
          <path key={dx} d={`M${hand[0] + dx} ${hand[1] - 8} Q${hand[0] + dx * 1.5} ${hand[1] - 30} ${hand[0] + dx * 1.7} ${hand[1] - 34}`}
            fill="none" stroke={gloved ? gripFill : SKIN[0]} strokeWidth="7" strokeLinecap="round" />
        ))}
        {act === 'flex' && (
          <ellipse cx={(sho[0] + elb[0]) / 2 + side * 6} cy={(sho[1] + elb[1]) / 2 - 13} rx="21" ry="15"
            fill={armPal[0]} stroke={armorLo} strokeWidth="2"
            transform={`rotate(${side * -18} ${(sho[0] + elb[0]) / 2} ${(sho[1] + elb[1]) / 2 - 13})`} />
        )}
        {([[25, 19, 9], [27, 20, 0], [24, 18, -10]] as const).map(([rw, rh, dy], i) => (
          <path key={i} d={`M${pc[0] - rw} ${pc[1] + dy + 8} C${pc[0] - rw} ${pc[1] + dy - rh} ${pc[0] + rw} ${pc[1] + dy - rh} ${pc[0] + rw} ${pc[1] + dy + 8} Q${pc[0]} ${pc[1] + dy + 17} ${pc[0] - rw} ${pc[1] + dy + 8} Z`}
            fill={i === 0 && pauldronTier ? shade(pauldronTier, 35) : i < 2 ? `url(#${id('armGrad')})` : armHi} stroke={armorLo} strokeWidth="2" />
        ))}
        <path d={`M${pc[0] - 26} ${pc[1] + 2} Q${pc[0]} ${pc[1] + 12} ${pc[0] + 26} ${pc[1] + 2}`}
          fill="none" stroke={pauldronTier ?? trim[0]} strokeWidth="4" opacity="0.92" strokeLinecap="round" />
        <path d={`M${pc[0] - 15} ${pc[1] - 9} Q${pc[0]} ${pc[1] - 17} ${pc[0] + 15} ${pc[1] - 9}`}
          fill="none" stroke={pauldronTier ?? trim[0]} strokeWidth="1.9" opacity="0.78" strokeLinecap="round" />
        <polygon points={P([[pc[0], pc[1] - 22], [pc[0] + 4, pc[1] - 16], [pc[0], pc[1] - 10], [pc[0] - 4, pc[1] - 16]])} fill={pauldronTier ?? trim[0]} opacity="0.92" />
        <path d={`M${pc[0] - 17} ${pc[1] - 20} L${pc[0] - 4} ${pc[1] - 26}`} stroke="#fff" strokeWidth="3.4" opacity="0.75" strokeLinecap="round" />
        <ellipse cx={pc[0] - 11} cy={pc[1] - 17} rx="13" ry="6" fill="#fff" opacity="0.47" transform={`rotate(-16 ${pc[0] - 11} ${pc[1] - 17})`} />
        {side === 1 && <path d={`M${pc[0] + 24} ${pc[1] - 20} Q${pc[0] + 32} ${pc[1] - 4} ${pc[0] + 29} ${pc[1] + 8}`}
          fill="none" stroke="#ffd9a0" strokeWidth="3" opacity="0.67" strokeLinecap="round" />}
      </g>
    );
  };

  // shield, gen3 verbatim (Guardian class shield / equipped shield)
  // Block/shield-slam always show a shield (Ranger/Spellweaver used
  // to mime it with an empty arm); bow-draw needs both hands on the
  // bow and flex needs both fists, so the shield comes off there
  // (it slid up and covered the flexed arm/chest).
  const showShield = act === 'block' || act === 'shield-slam'
    ? true
    : act === 'bow-draw' || act === 'flex' ? false
    // Guardian shield stays visible in every other pose, whatever
    // weapon is equipped (Dec 21, 2026: point hid weapon AND shield,
    // leaving an empty pointing arm). Equipped shield always shows.
    : weaponKindEq === 'shield' || (!isRanger && !isSpellweaver);
  const shieldArt = !showShield ? null : (() => {
    // Anchor to the forearm, not the elbow (Dec 20, 2026 shield
    // audit, Derek: "shield doesn't look like it's in the right
    // spot"). The old elbow offset left the shield floating left of
    // the body with the forearm hidden behind it and the hand
    // emerging below the rim, gripping nothing. Center now sits on
    // the forearm midpoint pushed outward, tilted along the forearm,
    // with the strap and grip hand drawn over the inner rim.
    const mid: Pt = [(armL.elb[0] + armL.hand[0]) / 2, (armL.elb[1] + armL.hand[1]) / 2];
    const n1: Pt = [-armL.dv2[1], armL.dv2[0]];
    const outward: Pt = n1[0] <= 0 ? n1 : [-n1[0], -n1[1]];
    const sc: Pt = [mid[0] + outward[0] * 16, mid[1] + outward[1] * 16];
    const rot = Math.max(-28, Math.min(28, (Math.atan2(armL.dv2[0], armL.dv2[1]) * 180) / Math.PI * 0.55));
    const raisedShield = act === 'jump' ? 0.62 : act === 'cheer' || act === 'celebrate' || act === 'levelup' ? 0.78 : 1;
    const big = (weaponKindEq === 'shield' ? 1.14 : 1) * raisedShield;
    const S = (x: number, y: number): Pt => [sc[0] + x * big, sc[1] + y * big];
    const outer = `M${P([S(-40, -50)])} Q${P([S(0, -60)])} ${P([S(40, -50)])} C${P([S(42, -6)])} ${P([S(30, 34)])} ${P([S(0, 60)])} C${P([S(-30, 34)])} ${P([S(-42, -6)])} ${P([S(-40, -50)])} Z`;
    const inner = `M${P([S(-31, -42)])} Q${P([S(0, -50)])} ${P([S(31, -42)])} C${P([S(32, -4)])} ${P([S(22, 28)])} ${P([S(0, 48)])} C${P([S(-22, 28)])} ${P([S(-32, -4)])} ${P([S(-31, -42)])} Z`;
    return (
      <g>
        {/* forearm strap: visible link from elbow into the shield back */}
        <path d={`M${P([armL.elb])} L${P([sc])}`} stroke="#3a2415" strokeWidth="13" strokeLinecap="round" />
        <path d={`M${P([armL.elb])} L${P([sc])}`} stroke={armPal[0]} strokeWidth="8" strokeLinecap="round" />
       <g className={act === 'shield-slam' ? 'puppet-slam-shield' : act === 'block' ? 'puppet-block-shield' : undefined}
          style={{ transformBox: 'view-box', transformOrigin: `${sc[0]}px ${sc[1]}px` }}>
        <g transform={`rotate(${rot} ${sc[0]} ${sc[1]})`}>
        <path d={outer} fill={`url(#${id('shieldGrad')})`} stroke={armorLo} strokeWidth="2.6" />
        <path d={inner} fill={armorHi} opacity="0.47" />
        <path d={inner} fill="none" stroke={weaponKindEq === 'shield' && weaponTier ? weaponTier : trim[0]} strokeWidth="3.4" opacity="0.92" />
        <circle cx={sc[0]} cy={sc[1] - 4 * big} r={17 * big} fill={`url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="2" />
        <polygon points={star([sc[0], sc[1] - 4 * big], 11.5 * big)} fill={weaponKindEq === 'shield' && weaponTier ? weaponTier : armorLo} />
        {[-1, 1].map((s) => [-30, 22].map((fy, k) => scroll(S(s * 23, fy), (8 - k * 1.5) * big, s > 0 ? 2.4 : 0.7, `sf${s}-${k}`, 2, 0.82)))}
        <path d={`M${P([S(-24, -40)])} L${P([S(-12, 34)])}`} stroke="#fff" strokeWidth="5" opacity="0.41" strokeLinecap="round" />
        <path d={`M${P([S(-19, -42)])} L${P([S(-8, 30)])}`} stroke="#fff" strokeWidth="2.2" opacity="0.67" strokeLinecap="round" />
        <ellipse cx={S(-16, -34)[0]} cy={S(-16, -34)[1]} rx="12" ry="20" fill="#fff" opacity="0.35" transform={`rotate(18 ${S(-16, -34)[0]} ${S(-16, -34)[1]})`} />
        {([[-33, -44], [33, -44], [-36, 2], [36, 2], [0, 52]] as const).map(([dx, dy], i) => (
          <circle key={i} cx={S(dx, dy)[0]} cy={S(dx, dy)[1]} r="3.6" fill={`url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="1.2" />
        ))}
        </g>
       </g>
        {/* grip hand over the inner rim, same hand armArt drew behind;
            outside the tilt group so it stays on the arm end */}
        <ellipse cx={armL.hand[0]} cy={armL.hand[1]} rx="11.5" ry="12.5"
          fill={gripFill}
          stroke={SKIN_SH} strokeWidth="1.7" />
        <path d={`M${armL.hand[0] - 8} ${armL.hand[1] - 3} Q${armL.hand[0]} ${armL.hand[1]} ${armL.hand[0] + 8} ${armL.hand[1] - 3} M${armL.hand[0] - 8} ${armL.hand[1] + 4} Q${armL.hand[0]} ${armL.hand[1] + 7} ${armL.hand[0] + 8} ${armL.hand[1] + 4}`}
          fill="none" stroke={SKIN_SH} strokeWidth="1.6" strokeLinecap="round" />
      </g>
    );
  })();

  // weapons in right hand; sword + axe are gen3 verbatim
  const baseWeaponKind = weaponKindEq ?? (isRanger ? 'bow' : isSpellweaver ? 'staff' : 'sword');
  // Bow-draw always puts a bow in the extended right hand (Guardian/
  // Spellweaver used to draw an invisible bow / hold a sword low
  // while the other arm reached out empty). Point/wave keep the
  // equipped weapon, rotated down to the hip like thumbs/flex
  // (Dec 21, 2026: suppressing it left an empty pointing arm).
  // Cast keeps only a staff (orb at its tip); other weapons
  // would clip and fight the cast orb in the same fist. Block/slam
  // with a bow/staff/lasso equipped: both hands belong to the shield.
  const weaponKindEff = act === 'bow-draw' ? 'bow' : baseWeaponKind;
  const weaponSuppressed =
    (act === 'cast' && weaponKindEff !== 'staff')
    || ((act === 'block' || act === 'shield-slam') && ['bow', 'staff', 'lasso'].includes(weaponKindEff))
    || weaponKindEff === 'shield';
  // Raised/horizontal emotes used to clip weapon tips out of frame in
  // 11 actions. Shrink + rotate about the grip hand (grip stays on
  // the fist) instead of vanishing; thumbs/flex rotate melee weapons
  // down to the hip so the earned weapon stays visible.
  const weaponTransform = (() => {
    const h = armR.hand;
    const t = (deg: number, sc: number) =>
      `translate(${h[0]} ${h[1]}) rotate(${deg}) scale(${sc}) translate(${-h[0]} ${-h[1]})`;
    const tall = ['bow', 'staff', 'lasso'].includes(weaponKindEff);
    switch (act) {
      case 'celebrate': return tall ? t(42, 0.6) : t(24, 0.7);
      case 'levelup': return tall ? t(42, 0.57) : t(24, 0.7);
      case 'cheer': return tall ? t(42, 0.56) : t(24, 0.66);
      case 'jump': return tall ? t(42, 0.5) : t(28, 0.62);
      case 'dance': return tall ? t(42, 0.55) : t(30, 0.66);
      case 'attack': return t(10, tall ? 0.62 : 0.56);
      case 'taunt': return t(16, tall ? 0.58 : 0.52);
      case 'spin': return t(-18, 0.62);
      case 'cast': return t(16, 0.62);
      case 'thumbs': case 'flex': return tall ? t(0, 0.82) : t(-104, 0.68);
      // Point: forearm horizontal, rotate weapon down past the hip.
      // Wave: forearm raised, rotate weapon down the other way.
      case 'point': return tall ? t(82, 0.6) : t(96, 0.68);
      case 'wave': return tall ? t(178, 0.6) : t(176, 0.68);
      default: return undefined;
    }
  })();
  const weaponArt = weaponSuppressed ? null : (() => {
    const { hand, dv2 } = armR;
    const kind = weaponKindEff;
    const wa = Math.atan2(dv2[1], dv2[0]) - (10 * Math.PI) / 180;
    const wd: Pt = [Math.cos(wa), Math.sin(wa)]; const wn: Pt = [-wd[1], wd[0]];
    const at = (u: number, v: number): Pt => [hand[0] + wn[0] * u + wd[0] * v, hand[1] + wn[1] * u + wd[1] * v];
    const tier = weaponTier ?? trim[0];
    const wname = equippedWeapon?.name.toLowerCase() ?? '';
    const wAccent = motifOf(wname) ?? tier;
    if (kind === 'axe') {
      // gen3 draw_axe, angle -60 in its local frame == along forearm dir
      const A = (u: number, v: number): Pt => at(u, v);
      const blade = `M${P([A(-7, 96)])} C${P([A(14, 104)])} ${P([A(34, 102)])} ${P([A(44, 92)])} C${P([A(54, 78)])} ${P([A(55, 58)])} ${P([A(48, 42)])} C${P([A(43, 30)])} ${P([A(34, 22)])} ${P([A(24, 20)])} C${P([A(28, 34)])} ${P([A(26, 48)])} ${P([A(16, 56)])} C${P([A(8, 62)])} ${P([A(0, 63)])} ${P([A(-7, 62)])} L${P([A(-7, 96)])} Z`;
      const belly = `M${P([A(-4, 92)])} C${P([A(12, 98)])} ${P([A(28, 96)])} ${P([A(36, 88)])} C${P([A(43, 76)])} ${P([A(43, 60)])} ${P([A(37, 48)])} C${P([A(30, 58)])} ${P([A(18, 64)])} ${P([A(6, 66)])} L${P([A(-4, 66)])} L${P([A(-4, 92)])} Z`;
      const edge = `M${P([A(44, 92)])} C${P([A(54, 78)])} ${P([A(55, 58)])} ${P([A(48, 42)])} C${P([A(43, 30)])} ${P([A(34, 22)])} ${P([A(24, 20)])}`;
      return (
        <g>
          <path d={`M${P([A(0, -36)])} L${P([A(0, 104)])}`} stroke="#2a1708" strokeWidth="14" strokeLinecap="round" />
          <path d={`M${P([A(0, -36)])} L${P([A(0, 104)])}`} stroke="#8a5a33" strokeWidth="9.5" strokeLinecap="round" />
          <path d={`M${P([A(-2.4, -30)])} L${P([A(-2.4, 96)])}`} stroke="#a9743f" strokeWidth="2.6" opacity="0.78" strokeLinecap="round" />
          {[-30, -22, -14, 16, 24].map((v) => (
            <path key={v} d={`M${P([A(-6.5, v)])} L${P([A(6.5, v + 5)])}`} stroke="#3a2415" strokeWidth="5.2" strokeLinecap="round" />
          ))}
          <circle cx={A(0, -39)[0]} cy={A(0, -39)[1]} r="8.5" fill={`url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="1.8" />
          <path d={blade} fill={`url(#${id('steelGrad')})`} stroke="#42566e" strokeWidth="2.6" />
          <path d={belly} fill="#8aa4bd" opacity="0.78" />
          <path d={edge} fill="none" stroke="#fff" strokeWidth="6.5" opacity="0.96" strokeLinecap="round" />
          <path d={edge} fill="none" stroke="#d9ecff" strokeWidth="2.6" strokeLinecap="round" />
          <path d={`M${P([A(36, 88)])} C${P([A(44, 76)])} ${P([A(44, 60)])} ${P([A(38, 47)])}`} fill="none" stroke={tier} strokeWidth="2.4" opacity="0.92" />
          <circle cx={A(16, 80)[0]} cy={A(16, 80)[1]} r="3.2" fill={`url(#${id('gemGrad')})`} stroke={armorLo} strokeWidth="1.2" />
          <polygon points={star(A(49, 62), 9, 2.6)} fill="#fff" opacity="0.9" />
          <path d={`M${P([A(-10, 98)])} L${P([A(10, 98)])} L${P([A(10, 60)])} L${P([A(-10, 60)])} Z`} fill="#7d97b5" stroke="#33465c" strokeWidth="2.2" />
          {[94, 64].map((v) => <path key={v} d={`M${P([A(-10, v)])} L${P([A(10, v)])}`} stroke={tier} strokeWidth="4.6" strokeLinecap="round" />)}
          <path d={`M${P([A(-9, 92)])} L${P([A(-26, 84)])} L${P([A(-30, 78)])} L${P([A(-26, 70)])} L${P([A(-9, 64)])} Z`} fill="#a9bfd4" stroke="#42566e" strokeWidth="2.2" />
          <path d={`M${P([A(-5, 100)])} L${P([A(0, 118)])} L${P([A(5, 100)])} Z`} fill={`url(#${id('steelGrad')})`} stroke="#42566e" strokeWidth="2" />
          <ellipse cx={hand[0]} cy={hand[1]} rx="11.5" ry="12.5" fill={gripFill} stroke={SKIN_SH} strokeWidth="1.7" />
        </g>
      );
    }
    if (kind === 'bow') {
      // Bow length by name (the three bows were near-duplicates):
      // longbow longest, Windrunner shortest, class bow between.
      const bowLen = /longbow/.test(wname) ? 120 : /windrunner/.test(wname) ? 90 : 104;
      const top: Pt = [hand[0] - 40, hand[1] - bowLen]; const bot: Pt = [hand[0] - 40, hand[1] + bowLen]; // wide arc: tips 40 left of the grip, limb bulges right of the fist so it reads as a bow, not a hair strand
      const grip: Pt = hand;
      const drawn = act === 'bow-draw';
      // Idle string runs straight tip-to-tip; drawn string pulls back
      // to the left (draw) hand at the cheek, arrow through the grip.
      const nock: Pt = drawn ? [armL.hand[0] + 8, armL.hand[1] - 4] : [hand[0] - 40, hand[1]];
      return (
        <g className={drawn ? 'puppet-bowdraw' : undefined}
           style={drawn ? { transformBox: 'view-box', transformOrigin: `${hand[0]}px ${hand[1]}px` } : undefined}>
          <path d={`M${P([top])} C${hand[0] + 18} ${hand[1] - 60} ${hand[0] + 18} ${hand[1] + 60} ${P([bot])}`} fill="none" stroke="#4a2f18" strokeWidth="13" strokeLinecap="round" />
          <path d={`M${P([top])} C${hand[0] + 18} ${hand[1] - 60} ${hand[0] + 18} ${hand[1] + 60} ${P([bot])}`} fill="none" stroke="#c98a4b" strokeWidth="6.5" strokeLinecap="round" />
          <path d={`M${P([top])} L${P([nock])} L${P([bot])}`} fill="none" stroke="#fff" strokeWidth="3.2" opacity="0.95" />
          {equippedWeapon && (
            <g>
              <circle cx={top[0]} cy={top[1]} r="8" fill={wAccent} stroke="#4a2f18" strokeWidth="2" />
              <circle cx={bot[0]} cy={bot[1]} r="8" fill={wAccent} stroke="#4a2f18" strokeWidth="2" />
              {/* grip wrap ON the limb, under the fist (was floating right of it) */}
              <path d={`M${hand[0] - 4} ${hand[1] - 17} Q${hand[0] + 8} ${hand[1]} ${hand[0] - 4} ${hand[1] + 17}`} fill="none" stroke={wAccent} strokeWidth="10" strokeLinecap="round" />
              {/storm/.test(wname) && <polygon points={P([[top[0] + 14, top[1] + 6], [top[0] + 2, top[1] + 30], [top[0] + 10, top[1] + 30], [top[0] + 4, top[1] + 48], [top[0] + 22, top[1] + 24], [top[0] + 14, top[1] + 24]])} fill="#f2d878" stroke="#c9932b" strokeWidth="1.8" strokeLinejoin="round" />}
              {/wind/.test(wname) && <ellipse cx={top[0] + 16} cy={top[1] + 26} rx="7" ry="18" fill="#a8e0d8" stroke="#5fb894" strokeWidth="2" transform={`rotate(24 ${top[0] + 16} ${top[1] + 26})`} />}
              {/steady/.test(wname) && <polygon points={star([top[0] + 14, top[1] + 24], 10, 4)} fill="#3f8a52" stroke="#1d4a2c" strokeWidth="1.8" />}
            </g>
          )}
          {drawn && (
            <g>
              <path d={`M${P([nock])} L${hand[0] + 34} ${hand[1]}`} stroke="#e8c98a" strokeWidth="6" strokeLinecap="round" />
              <polygon points={P([[hand[0] + 52, hand[1]], [hand[0] + 22, hand[1] - 13], [hand[0] + 30, hand[1]], [hand[0] + 22, hand[1] + 13]])} fill="#f2f6fb" stroke={STEEL_D} strokeWidth="2" />
              <polygon points={P([nock, [nock[0] - 30, nock[1] - 17], [nock[0] - 19, nock[1]], [nock[0] - 30, nock[1] + 17]])} fill="#c2273a" />
              <circle cx={hand[0] + 42} cy={hand[1]} r="7" fill={gem} opacity="0.55" filter={`url(#${id('soft')})`} />
            </g>
          )}
          {drawn && <ellipse cx={armL.hand[0]} cy={armL.hand[1]} rx="11" ry="12" fill={gripFill} stroke={SKIN_SH} strokeWidth="1.7" />}
          <ellipse cx={grip[0]} cy={grip[1]} rx="11" ry="12" fill={gripFill} stroke={SKIN_SH} strokeWidth="1.7" />
        </g>
      );
    }
    if (kind === 'staff') {
      const top: Pt = [hand[0] + 30, hand[1] - 146];
      return (
        <g>
          <path d={`M${P([top])} C${hand[0] + 14} ${hand[1] - 96} ${hand[0] + 4} ${hand[1] - 40} ${P([hand])} C${hand[0] + 8} ${hand[1] + 52} ${hand[0] + 14} ${hand[1] + 96} ${hand[0] + 10} ${hand[1] + 116}`}
            fill="none" stroke="#3a2415" strokeWidth="13" strokeLinecap="round" />
          <path d={`M${P([top])} C${hand[0] + 14} ${hand[1] - 96} ${hand[0] + 4} ${hand[1] - 40} ${P([hand])} C${hand[0] + 8} ${hand[1] + 52} ${hand[0] + 14} ${hand[1] + 96} ${hand[0] + 10} ${hand[1] + 116}`}
            fill="none" stroke="#7a4a21" strokeWidth="8.5" strokeLinecap="round" />
          <ellipse cx={top[0]} cy={top[1] - 16} rx="34" ry="34" fill={gem} opacity="0.32" filter={`url(#${id('soft2')})`} />
          <path d={`M${top[0] - 24} ${top[1] + 16} Q${top[0] - 30} ${top[1] - 22} ${top[0] - 14} ${top[1] - 34} M${top[0] + 24} ${top[1] + 16} Q${top[0] + 30} ${top[1] - 22} ${top[0] + 14} ${top[1] - 34}`}
            fill="none" stroke="#7a4a21" strokeWidth="9" strokeLinecap="round" />
          {equippedWeapon && (
            <g>
              <ellipse cx={hand[0] + 13} cy={hand[1] - 72} rx="9" ry="5.5" fill="none" stroke={wAccent} strokeWidth="5" transform={`rotate(-18 ${hand[0] + 13} ${hand[1] - 72})`} />
              <ellipse cx={hand[0] + 12} cy={hand[1] + 68} rx="9" ry="5.5" fill="none" stroke={wAccent} strokeWidth="5" transform={`rotate(14 ${hand[0] + 12} ${hand[1] + 68})`} />
              <circle cx={top[0]} cy={top[1] - 16} r="26" fill="none" stroke={tier} strokeWidth="4.5" opacity="0.95" />
              {/deep rest/.test(wname) && <path d={`M${top[0] + 34} ${top[1] - 44} A17 17 0 1 0 ${top[0] + 34} ${top[1] - 10} A13 13 0 1 1 ${top[0] + 34} ${top[1] - 44} Z`} fill="#f2d878" stroke="#c9932b" strokeWidth="1.8" />}
              {/starfall/.test(wname) && [[-36, -40], [38, -52], [44, -6]].map(([dx, dy], i) => (
                <polygon key={i} points={star([top[0] + dx, top[1] + dy], 9, 3.4)} fill="#ffe9a8" opacity="0.95" />
              ))}
            </g>
          )}
          <circle cx={top[0]} cy={top[1] - 16} r="22.5" fill="none" stroke={shade(gem, -85)} strokeWidth="3" />
          <circle cx={top[0]} cy={top[1] - 16} r="21" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="2" />
          <polygon points={star([top[0], top[1] - 16], 11, 4)} fill="#fff" opacity="0.92" />
          <ellipse cx={hand[0]} cy={hand[1]} rx="11" ry="12" fill={gripFill} stroke={SKIN_SH} strokeWidth="1.7" />
        </g>
      );
    }
    if (kind === 'hammer') {
      const headC = at(0, 96);
      return (
        <g>
          <path d={`M${P([at(0, -30)])} L${P([at(0, 104)])}`} stroke="#3a2415" strokeWidth="13" strokeLinecap="round" />
          <path d={`M${P([at(0, -30)])} L${P([at(0, 104)])}`} stroke="#8a5a33" strokeWidth="8.5" strokeLinecap="round" />
          <polygon points={P([at(-34, 122), at(34, 122), at(40, 96), at(34, 70), at(-34, 70), at(-40, 96)])}
            fill={`url(#${id('steelGrad')})`} stroke="#42566e" strokeWidth="2.6" strokeLinejoin="round" />
          <path d={`M${P([at(-34, 122)])} L${P([at(-34, 70)])} M${P([at(34, 122)])} L${P([at(34, 70)])}`} stroke={tier} strokeWidth="6" strokeLinecap="round" />
          {/storm/.test(wname)
            ? <polygon points={P([at(7, 116), at(-9, 94), at(-1, 94), at(-6, 76), at(12, 100), at(3, 100)])} fill="#f2d878" stroke="#c9932b" strokeWidth="2" strokeLinejoin="round" />
            : <polygon points={star(headC, 13)} fill={tier} opacity="0.95" />}
          {[-22, -12, 18, 30].map((v) => <path key={v} d={`M${P([at(-6, v)])} L${P([at(6, v + 4)])}`} stroke="#3a2415" strokeWidth="4.6" strokeLinecap="round" />)}
          <circle cx={at(0, -34)[0]} cy={at(0, -34)[1]} r="8" fill={`url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="1.8" />
          <ellipse cx={hand[0]} cy={hand[1]} rx="11" ry="12" fill={gripFill} stroke={SKIN_SH} strokeWidth="1.7" />
        </g>
      );
    }
    if (kind === 'dagger' || kind === 'claws' || kind === 'lasso') {
      if (kind === 'lasso') return (
        <g>
          <ellipse cx={hand[0] + 36} cy={hand[1] - 40} rx="36" ry="46" fill="none" stroke="#c9a86a" strokeWidth="7" transform={`rotate(-18 ${hand[0] + 36} ${hand[1] - 40})`} />
          <ellipse cx={hand[0] + 36} cy={hand[1] - 40} rx="25" ry="35" fill="none" stroke="#a8843f" strokeWidth="5" transform={`rotate(-18 ${hand[0] + 36} ${hand[1] - 40})`} />
          {/* rope from the loop bottom straight into the fist */}
          <path d={`M${hand[0] + 24} ${hand[1] + 2} Q${hand[0] + 12} ${hand[1] + 4} ${hand[0] + 2} ${hand[1] + 2}`} fill="none" stroke="#c9a86a" strokeWidth="6.5" strokeLinecap="round" />
          <path d={`M${hand[0] + 8} ${hand[1] + 6} Q${hand[0] + 24} ${hand[1] + 34} ${hand[0] + 12} ${hand[1] + 60}`} fill="none" stroke="#c9a86a" strokeWidth="6" strokeLinecap="round" />
          <circle cx={hand[0] + 24} cy={hand[1] - 82} r="7" fill={tier} stroke="#8a5c00" strokeWidth="2" />
          <circle cx={hand[0] + 10} cy={hand[1] + 2} r="7.5" fill="#a8843f" stroke="#6e5220" strokeWidth="2" />
          <polygon points={star([hand[0] + 12, hand[1] + 68], 10, 4)} fill={wAccent} stroke="#8a5c00" strokeWidth="1.6" />
          <ellipse cx={hand[0]} cy={hand[1]} rx="11" ry="12" fill={gripFill} stroke={SKIN_SH} strokeWidth="1.7" />
        </g>
      );
      if (kind === 'claws') return (
        <g>
          {[-16, 0, 16].map((u) => (
            <path key={u} d={`M${P([at(u, 8)])} C${P([at(u * 1.5, 44)])} ${P([at(u * 1.2, 78)])} ${P([at(u * 0.5, 104)])} C${P([at(u * 0.2, 72)])} ${P([at(u * 0.5, 40)])} ${P([at(u - 7, 8)])} Z`}
              fill={/feral/.test(wname) ? '#e8dcc4' : `url(#${id('steelGrad')})`} stroke={STEEL_D} strokeWidth="2" />
          ))}
          <path d={`M${P([at(-24, 10)])} L${P([at(24, 10)])}`} stroke={tier} strokeWidth="9" strokeLinecap="round" />
          <ellipse cx={hand[0]} cy={hand[1]} rx="11" ry="12" fill={gripFill} stroke={SKIN_SH} strokeWidth="1.7" />
        </g>
      );
      const base = at(0, 14); const tip = at(0, 82);
      return (
        <g>
          <polygon points={P([at(-7, 14), at(-5, 58), tip, at(5, 58), at(7, 14)])} fill={/shadow/.test(wname) ? '#4a4460' : `url(#${id('steelGrad')})`} stroke={STEEL_D} strokeWidth="2" strokeLinejoin="round" />
          <path d={`M${P([at(0, 18)])} L${P([at(0, 74)])}`} stroke={wAccent} strokeWidth="3.4" strokeLinecap="round" />
          <path d={`M${P([at(-18, 12)])} L${P([at(18, 12)])}`} stroke={tier} strokeWidth="8" strokeLinecap="round" />
          <path d={`M${P([at(0, -16)])} L${P([base])}`} stroke="#3a2415" strokeWidth="10" strokeLinecap="round" />
          <circle cx={at(0, -20)[0]} cy={at(0, -20)[1]} r="6.5" fill={`url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="1.6" />
          <ellipse cx={hand[0]} cy={hand[1]} rx="11" ry="12" fill={gripFill} stroke={SKIN_SH} strokeWidth="1.7" />
        </g>
      );
    }
    // sword, gen3 verbatim shape; equipped swords vary by name
    const bladeLen = /shortblade/.test(wname) ? 90 : /greatblade/.test(wname) ? 146 : /excalibur/.test(wname) ? 140 : /starforged/.test(wname) ? 130 : 126;
    const bladeW = /greatblade/.test(wname) ? 11.5 : 8.5;
    const base: Pt = [hand[0] + wd[0] * 15, hand[1] + wd[1] * 15];
    const tip: Pt = [hand[0] + wd[0] * bladeLen, hand[1] + wd[1] * bladeLen];
    const blade: Pt[] = [
      [base[0] + wn[0] * bladeW, base[1] + wn[1] * bladeW],
      [(base[0] + tip[0]) / 2 + wn[0] * (bladeW - 2), (base[1] + tip[1]) / 2 + wn[1] * (bladeW - 2)], tip,
      [(base[0] + tip[0]) / 2 - wn[0] * (bladeW - 2), (base[1] + tip[1]) / 2 - wn[1] * (bladeW - 2)],
      [base[0] - wn[0] * bladeW, base[1] - wn[1] * bladeW],
    ];
    const guardW = /greatblade/.test(wname) ? 29 : 23;
    const g1: Pt = [hand[0] + wd[0] * 13 + wn[0] * guardW, hand[1] + wd[1] * 13 + wn[1] * guardW];
    const g2: Pt = [hand[0] + wd[0] * 13 - wn[0] * guardW, hand[1] + wd[1] * 13 - wn[1] * guardW];
    const gl: Pt = [base[0] + (tip[0] - base[0]) * 0.52, base[1] + (tip[1] - base[1]) * 0.52];
    return (
      <g>
        <polygon points={P(blade)} fill={`url(#${id('steelGrad')})`} stroke={STEEL_D} strokeWidth="2" strokeLinejoin="round" />
        {equippedWeapon && <polygon points={P(blade)} fill={wAccent} opacity="0.28" />}
        <path d={`M${P([base])} L${tip[0] - wd[0] * 10} ${tip[1] - wd[1] * 10}`} stroke={equippedWeapon ? wAccent : STEEL_D} strokeWidth={equippedWeapon ? 4.2 : 2.4} opacity={equippedWeapon ? 0.9 : 0.67} strokeLinecap="round" />
        {/starforged/.test(wname) && [0.3, 0.55, 0.8].map((f) => (
          <polygon key={f} points={star([base[0] + (tip[0] - base[0]) * f + wn[0] * 13, base[1] + (tip[1] - base[1]) * f + wn[1] * 13], 8, 3)} fill="#ffe9a8" opacity="0.95" />
        ))}
        {/ember/.test(wname) && <path d={`M${hand[0] - 6} ${hand[1] + 16} Q${hand[0] - 14} ${hand[1] + 34} ${hand[0] - 2} ${hand[1] + 44} Q${hand[0] + 8} ${hand[1] + 32} ${hand[0] + 4} ${hand[1] + 16} Z`} fill="#f28a3c" stroke="#c6530f" strokeWidth="1.8" opacity="0.95" />}
        <path d={`M${base[0] + wn[0] * 4} ${base[1] + wn[1] * 4} L${(base[0] + tip[0]) / 2 + wn[0] * 3} ${(base[1] + tip[1]) / 2 + wn[1] * 3}`} stroke="#fff" strokeWidth="2.6" opacity="0.78" strokeLinecap="round" />
        <circle cx={gl[0]} cy={gl[1]} r="13" fill="#cfe8ff" opacity="0.27" filter={`url(#${id('soft')})`} />
        <polygon points={star(gl, 9, 2.6)} fill="#fff" opacity="0.88" />
        <path d={`M${P([g1])} L${P([g2])}`} stroke={trim[1]} strokeWidth="10" strokeLinecap="round" />
        <path d={`M${P([g1])} L${P([g2])}`} stroke={tier} strokeWidth="6" strokeLinecap="round" />
        <circle cx={g1[0]} cy={g1[1]} r="5" fill={`url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="1.4" />
        <circle cx={g2[0]} cy={g2[1]} r="5" fill={`url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="1.4" />
        <path d={`M${hand[0] - wd[0] * 13} ${hand[1] - wd[1] * 13} L${hand[0] + wd[0] * 12} ${hand[1] + wd[1] * 12}`} stroke={BOOT[1]} strokeWidth="11" strokeLinecap="round" />
        <circle cx={hand[0] - wd[0] * 17} cy={hand[1] - wd[1] * 17} r={/excalibur/.test(wname) ? 11 : 8.5} fill={equippedWeapon ? wAccent : `url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="1.8" />
        <ellipse cx={hand[0]} cy={hand[1]} rx="11" ry="12" fill={gripFill} stroke={SKIN_SH} strokeWidth="1.6" />
      </g>
    );
  })();

  // head, gen3 verbatim
  const neck = L(0, shoY + 2);
  const headC: Pt = [neck[0], neck[1] - 46 + bob * 0.5];
  const ht = p.head + lean * 0.5;
  const HP = (x: number, y: number): Pt => rotp([headC[0] + x, headC[1] + y], headC, ht);
  const hairTopD = isFemale
    ? `M${P([HP(-33, 2)])} C${P([HP(-36, -30)])} ${P([HP(-18, -48)])} ${P([HP(2, -48)])} C${P([HP(24, -48)])} ${P([HP(36, -30)])} ${P([HP(33, 2)])} C${P([HP(30, -14)])} ${P([HP(22, -26)])} ${P([HP(8, -30)])} C${P([HP(-8, -34)])} ${P([HP(-24, -28)])} ${P([HP(-30, -12)])} Q${P([HP(-32, -4)])} ${P([HP(-33, 2)])} Z`
    : `M${P([HP(-32, -2)])} C${P([HP(-34, -28)])} ${P([HP(-16, -46)])} ${P([HP(4, -46)])} C${P([HP(26, -46)])} ${P([HP(35, -28)])} ${P([HP(32, -4)])} C${P([HP(28, -16)])} ${P([HP(18, -24)])} ${P([HP(6, -25)])} C${P([HP(-6, -27)])} ${P([HP(-18, -24)])} ${P([HP(-26, -14)])} Q${P([HP(-30, -8)])} ${P([HP(-32, -2)])} Z`;
  const sideLockArt = (s: number, endY: number, wdt = 13) => (
    <g key={s}>
      <path d={`M${P([HP(s * 32, -6)])} C${P([HP(s * (32 + wdt), 26)])} ${P([HP(s * (30 + wdt), endY - 18)])} ${P([HP(s * 34, endY)])} C${P([HP(s * 30, endY - 30)])} ${P([HP(s * 29, 10)])} ${P([HP(s * 30, -10)])} Z`}
        fill={`url(#${id('hairGrad')})`} stroke={HAIR_DARK} strokeWidth="1.8" />
      <path d={`M${P([HP(s * 37, 8)])} Q${P([HP(s * 40, endY / 2)])} ${P([HP(s * 36, endY - 10)])}`} fill="none" stroke={HAIR_HI} strokeWidth="2.6" opacity="0.65" strokeLinecap="round" />
    </g>
  );
  // Bun = big low knot, Topknot = small high knot, ManBun = mid knot
  // (audit3: all three were the same ball, 0.03-0.10% apart).
  const knot = hair === 'Bun' ? { r: 19, y: -47, sr: 17, sy: 12 }
    : hair === 'ManBun' ? { r: 16, y: -52, sr: 15, sy: 8 }
    : { r: 13.5, y: -57, sr: 12.5, sy: 2 };
  const knotArt = (gemBand: boolean) => isSpellweaver ? (
    // Side bun below the hat brim: the top knot poked through the cone.
    <g>
      <circle cx={HP(-42, knot.sy)[0]} cy={HP(-42, knot.sy)[1]} r={knot.sr} fill={`url(#${id('hairGrad')})`} stroke={HAIR_DARK} strokeWidth="2" />
      <path d={`M${P([HP(-42 - knot.sr * 0.66, knot.sy - 6)])} Q${P([HP(-42, knot.sy - 12)])} ${P([HP(-42 + knot.sr * 0.66, knot.sy - 6)])}`} fill="none" stroke={HAIR_HI} strokeWidth="3" opacity="0.8" strokeLinecap="round" />
      {gemBand && <path d={`M${P([HP(-42 - knot.sr * 0.8, knot.sy + 6)])} Q${P([HP(-42, knot.sy + 12)])} ${P([HP(-42 + knot.sr * 0.8, knot.sy + 6)])}`} fill="none" stroke={gem} strokeWidth="5" strokeLinecap="round" />}
    </g>
  ) : (
    <g>
      <circle cx={HP(0, knot.y)[0]} cy={HP(0, knot.y)[1]} r={knot.r} fill={`url(#${id('hairGrad')})`} stroke={HAIR_DARK} strokeWidth="2" />
      <path d={`M${P([HP(-knot.r * 0.7, knot.y - 6)])} Q${P([HP(0, knot.y - 12)])} ${P([HP(knot.r * 0.7, knot.y - 6)])}`} fill="none" stroke={HAIR_HI} strokeWidth="3" opacity="0.8" strokeLinecap="round" />
      {gemBand && <path d={`M${P([HP(-knot.r * 0.88, knot.y + 8)])} Q${P([HP(0, knot.y + 13)])} ${P([HP(knot.r * 0.88, knot.y + 8)])}`} fill="none" stroke={gem} strokeWidth="5" strokeLinecap="round" />}
    </g>
  );
  // Hair extras (knot, ponytail, braid, bob locks, curly puffs) are
  // drawn again over the Ranger hood / Spellweaver hat below: under
  // the headwear they were completely invisible, so Bun, Topknot,
  // ManBun, Ponytail and Braided all read as the same short hair.
  const hairExtras = helmEquipped ? null : (
    <g>
      {(hair === 'Bun' || hair === 'Topknot' || hair === 'ManBun') && (
        <g>{knotArt(hair !== 'Bun')}{sideLockArt(-1, 62, 9)}{sideLockArt(1, 62, 9)}</g>
      )}
      {hair === 'ShortBob' && <g>{sideLockArt(-1, 56, 12)}{sideLockArt(1, 56, 12)}</g>}
      {/* Sideburns: Short/ShortBeard vs Buzz/Bald were 0.01% apart
          under the Spellweaver hat (and near-identical under the
          Ranger hood) because the hair top is hidden. */}
      {(hair === 'Short' || hair === 'ShortBeard') && [-1, 1].map((s) => (
        <path key={s} d={`M${P([HP(s * 29, -8)])} L${P([HP(s * 34, -6)])} L${P([HP(s * 33, 16)])} Q${P([HP(s * 30, 20)])} ${P([HP(s * 29, 14)])} Z`}
          fill={`url(#${id('hairGrad')})`} stroke={HAIR_DARK} strokeWidth="1.6" />
      ))}
      {hair === 'Ponytail' && (
        <g>
          {strand(HP(30, -26), 118, 1, 26, 9, 1.4, 4, 13, `url(#${id('hairGrad')})`, 'pony')}
          <circle cx={HP(38, -18)[0]} cy={HP(38, -18)[1]} r="6" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1.6" />
        </g>
      )}
      {hair === 'Braided' && (
        <g fill={`url(#${id('hairGrad')})`} stroke={HAIR_DARK} strokeWidth="1.5">
          {[0, 1, 2, 3, 4].map((k) => (
            <circle key={k} cx={HP(40 + (k % 2 ? -3 : 3), 2 + k * 17)[0]} cy={HP(40 + (k % 2 ? -3 : 3), 2 + k * 17)[1]} r={10 - k * 0.7} />
          ))}
          <circle cx={HP(40, 92)[0]} cy={HP(40, 92)[1]} r="5.5" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1.4" />
        </g>
      )}
      {hair === 'Curly' && (
        <g fill={`url(#${id('hairGrad')})`} stroke={HAIR_DARK} strokeWidth="1.6">
          {(isFemale
            ? ([[-33, -12, 13], [33, -12, 13], [-36, 10, 12], [36, 10, 12], [-34, 30, 10], [34, 30, 10]] as const)
            : ([[-32, -14, 11], [32, -14, 11], [-33, 2, 9], [33, 2, 9]] as const)).map(([x, y, r], i) => (
            <circle key={i} cx={HP(x, y)[0]} cy={HP(x, y)[1]} r={r} />
          ))}
        </g>
      )}
    </g>
  );
  const hairArt = helmEquipped ? null : hair === 'Bald' ? (
    <ellipse cx={HP(-6, -30)[0]} cy={HP(-6, -30)[1]} rx="13" ry="5" fill="#fff" opacity="0.28" transform={`rotate(${ht - 14} ${HP(-6, -30)[0]} ${HP(-6, -30)[1]})`} />
  ) : hair === 'Curly' ? (
    <g fill={`url(#${id('hairGrad')})`} stroke={HAIR_DARK} strokeWidth="1.6">
      {(isFemale
        ? ([[-24, -30, 15], [0, -40, 17], [24, -30, 15], [-33, -12, 13], [33, -12, 13], [-36, 10, 12], [36, 10, 12], [-34, 30, 10], [34, 30, 10]] as const)
        : ([[-22, -32, 13], [0, -40, 15], [22, -32, 13], [-32, -14, 11], [32, -14, 11], [-33, 2, 9], [33, 2, 9]] as const)).map(([x, y, r], i) => (
        <circle key={i} cx={HP(x, y)[0]} cy={HP(x, y)[1]} r={r} />
      ))}
      <path d={`M${P([HP(-20, -38)])} Q${P([HP(-8, -46)])} ${P([HP(4, -40)])} M${P([HP(10, -42)])} Q${P([HP(22, -44)])} ${P([HP(28, -34)])}`}
        fill="none" stroke={HAIR_HI} strokeWidth="3" opacity="0.75" strokeLinecap="round" />
    </g>
  ) : (
    <g>
      <path d={hair === 'Buzz'
        ? `M${P([HP(-31, -4)])} C${P([HP(-32, -30)])} ${P([HP(-14, -44)])} ${P([HP(4, -44)])} C${P([HP(24, -44)])} ${P([HP(32, -28)])} ${P([HP(31, -6)])} C${P([HP(26, -20)])} ${P([HP(14, -28)])} ${P([HP(2, -28)])} C${P([HP(-12, -29)])} ${P([HP(-24, -22)])} ${P([HP(-31, -4)])} Z`
        : hairTopD}
        fill={`url(#${id('hairGrad')})`} stroke={HAIR_DARK} strokeWidth="2" />
      {([[-24, -6], [-12, 8], [2, 20]] as const).map(([x0, x1], i) => (
        <path key={i} d={`M${P([HP(x0, -34 + i * 3)])} Q${P([HP((x0 + x1) / 2 + hairSw, -42 + i * 3)])} ${P([HP(x1, -30 + i * 4)])}`}
          fill="none" stroke={HAIR_HI} strokeWidth="3.4" opacity="0.59" strokeLinecap="round" />
      ))}
      <ellipse cx={HP(-10, -36)[0]} cy={HP(-10, -36)[1]} rx="17" ry="6" fill="#fff" opacity="0.27" transform={`rotate(${ht - 12} ${HP(-10, -36)[0]} ${HP(-10, -36)[1]})`} />
      {hair === 'Long' && (
        <g className="puppet-hair-front">
          {[-1, 1].map((s) => [0, 1].map((k) => {
            const ln = (k === 0 ? 106 : 84) * (isFemale ? 1 : 0.82);
            return strand(HP(s * (k === 0 ? 33 : 39), -16 + k * 8), ln, s, 17, 10.5,
              1.2 + k * 1.7 + (s > 0 ? 0 : 2.4), Math.sin(1.909 - k * 0.5 - (s > 0 ? 0 : 0.35)) * 6,
              k === 0 ? 10 : 7.5, `url(#${id('hairGrad')})`, `fh${s}-${k}`);
          }))}
          {([[-28, -34], [-16, -30], [16, 30], [28, 34]] as const).map(([x0, x1], i) => (
            <path key={i} d={`M${P([HP(x0, -38 + (i % 2) * 4)])} Q${P([HP((x0 + x1) / 2 + hairSw * 0.4, -30)])} ${P([HP(x1, -12)])}`}
              fill="none" stroke={HAIR_HI} strokeWidth="2.8" opacity="0.65" strokeLinecap="round" />
          ))}
        </g>
      )}
      {hairExtras}
    </g>
  );

  const helmPiece = pieceIn('helm');
  const helmArt = !helmPiece ? null : (() => {
    const n = helmPiece.name.toLowerCase();
    const htier = tierColor(helmPiece.tier);
    return (
      <g>
        {(n.includes('horn') || n.includes('dragon')) && [-1, 1].map((s) => (
          <path key={s} d={`M${P([HP(s * 30, -26)])} C${P([HP(s * 58, -44)])} ${P([HP(s * 62, -72)])} ${P([HP(s * 48, -72)])} C${P([HP(s * 52, -62)])} ${P([HP(s * 42, -42)])} ${P([HP(s * 24, -34)])} Z`}
            fill={n.includes('dragon') ? '#7a3c2a' : '#e8dcc4'} stroke={n.includes('dragon') ? '#4a2015' : '#8a7a5c'} strokeWidth="2.2" />
        ))}
        {n.includes('dragon') && [-1, 1].map((s) => (
          <path key={s} d={`M${P([HP(s * 32, -18)])} C${P([HP(s * 52, -26)])} ${P([HP(s * 56, -8)])} ${P([HP(s * 44, 2)])} C${P([HP(s * 48, -12)])} ${P([HP(s * 40, -16)])} ${P([HP(s * 32, -10)])} Z`}
            fill="#a83232" stroke="#5e1616" strokeWidth="2" />
        ))}
        {n.includes('first light') && [-52, -26, 0, 26, 52].map((a) => {
          const r1 = HP(Math.sin(a * Math.PI / 180) * 44, -30 - Math.cos(a * Math.PI / 180) * 30);
          const r2 = HP(Math.sin(a * Math.PI / 180) * 56, -30 - Math.cos(a * Math.PI / 180) * 40);
          return <path key={a} d={`M${P([r1])} L${P([r2])}`} stroke="#ffd23c" strokeWidth="5" strokeLinecap="round" opacity="0.95" />;
        })}
        {n.includes('wing') && [-1, 1].map((s) => (
          <path key={s} d={`M${P([HP(s * 30, -30)])} C${P([HP(s * 66, -58)])} ${P([HP(s * 74, -34)])} ${P([HP(s * 58, -18)])} C${P([HP(s * 66, -8)])} ${P([HP(s * 44, -2)])} ${P([HP(s * 30, -12)])} Z`}
            fill="#dbe7f2" stroke={STEEL_D} strokeWidth="2.2" />
        ))}
        {n.includes('flame') || n.includes('ember') ? (
          <g>
            <path d={`M${P([HP(-16, -44)])} C${P([HP(-20, -68)])} ${P([HP(-6, -78)])} ${P([HP(0, -74)])} C${P([HP(8, -76)])} ${P([HP(20, -66)])} ${P([HP(16, -44)])} Q${P([HP(0, -54)])} ${P([HP(-16, -44)])} Z`}
              fill="#f28a3c" stroke="#c6530f" strokeWidth="2.2" />
            <path d={`M${P([HP(-8, -46)])} C${P([HP(-9, -62)])} ${P([HP(-3, -68)])} ${P([HP(1, -64)])} C${P([HP(6, -66)])} ${P([HP(9, -58)])} ${P([HP(8, -46)])} Q${P([HP(0, -52)])} ${P([HP(-8, -46)])} Z`}
              fill="#ffd23c" opacity="0.95" />
          </g>
        ) : null}
        {n.includes('lightning') || n.includes('storm') ? (
          <polygon points={P([HP(6, -72), HP(-12, -50), HP(-1, -50), HP(-8, -34), HP(17, -56), HP(5, -56)])} fill="#f2d878" stroke="#c9932b" strokeWidth="2" strokeLinejoin="round" />
        ) : null}
        {(n.includes('crest') || n.includes('king') || n.includes('sun') || n.includes('first light')) && (
          <path d={`M${P([HP(-6, -46)])} Q${P([HP(0, -70)])} ${P([HP(6, -46)])} Q${P([HP(0, -54)])} ${P([HP(-6, -46)])} Z`}
            fill={htier} stroke={armorLo} strokeWidth="2" />
        )}
        <path d={`M${P([HP(-36, 6)])} C${P([HP(-38, -30)])} ${P([HP(-20, -50)])} ${P([HP(0, -52)])} C${P([HP(20, -50)])} ${P([HP(38, -30)])} ${P([HP(36, 6)])} L${P([HP(30, 6)])} C${P([HP(28, -22)])} ${P([HP(16, -36)])} ${P([HP(0, -37)])} C${P([HP(-16, -36)])} ${P([HP(-28, -22)])} ${P([HP(-30, 6)])} Z`}
          fill={n.includes('mountain king') ? '#9aa5b1' : n.includes('dragon') ? '#8a5a4a' : n.includes('first light') ? '#f2e2b0' : n.includes('summit') ? '#eef4fa' : n.includes('peak') ? '#8fb0cc' : n.includes('tide') ? '#7fc4d8' : n.includes('ember') ? '#d8a878' : n.includes('storm') ? '#c9bd96' : n.includes('wanderer') ? '#a8b09a' : `url(#${id('steelGrad')})`} stroke="#42566e" strokeWidth="2.4" />
        <path d={`M${P([HP(-36, -8)])} Q${P([HP(0, -18)])} ${P([HP(36, -8)])}`} fill="none" stroke={htier} strokeWidth="6" strokeLinecap="round" />
        {n.includes('mountain king') && [-22, 0, 22].map((x) => (
          <polygon key={x} points={P([HP(x - 7, -14), HP(x, -30), HP(x + 7, -14)])} fill="#f6d67c" stroke="#8a5c00" strokeWidth="1.6" strokeLinejoin="round" />
        ))}
        <path d={`M${P([HP(-4, -10)])} L${P([HP(4, -10)])} L${P([HP(3, 18)])} Q${P([HP(0, 21)])} ${P([HP(-3, 18)])} Z`}
          fill={`url(#${id('steelGrad')})`} stroke="#42566e" strokeWidth="1.8" />
        <circle cx={HP(0, -26)[0]} cy={HP(0, -26)[1]} r="6" fill={htier} stroke={armorLo} strokeWidth="1.8" />
        {(n.includes('snow') || n.includes('summit') || n.includes('peak')) && (
          <g>
            <path d={`M${P([HP(-30, -34)])} Q${P([HP(0, -56)])} ${P([HP(30, -34)])} Q${P([HP(14, -42)])} ${P([HP(0, -36)])} Q${P([HP(-14, -42)])} ${P([HP(-30, -34)])} Z`} fill="#fff" opacity="0.92" />
            {n.includes('summit') && [-20, -7, 7, 20].map((x) => (
              <polygon key={x} points={P([HP(x - 4, -38), HP(x + 4, -38), HP(x, -24)])} fill="#dff2ff" stroke="#a9c4dd" strokeWidth="1.4" strokeLinejoin="round" />
            ))}
            {n.includes('peak') && <polygon points={star(HP(0, -46), 7, 2.8)} fill="#57d7e8" opacity="0.95" />}
          </g>
        )}
        {(n.includes('wave') || n.includes('tide')) && (
          <path d={`M${P([HP(-28, -38)])} Q${P([HP(-14, -52)])} ${P([HP(0, -40)])} Q${P([HP(14, -52)])} ${P([HP(28, -38)])}`} fill="none" stroke="#57d7e8" strokeWidth="6" strokeLinecap="round" />
        )}
      </g>
    );
  })();

  const crownArt = !showCrown ? null : (
    <g transform={helmEquipped ? 'translate(0 -34)' : isSpellweaver ? 'translate(0 -16)' : undefined}>
      <path d={`M${P([HP(-30, -24)])} L${P([HP(-30, -52)])} L${P([HP(-15, -36)])} L${P([HP(0, -58)])} L${P([HP(15, -36)])} L${P([HP(30, -52)])} L${P([HP(30, -24)])} Q${P([HP(0, -16)])} ${P([HP(-30, -24)])} Z`}
        fill={`url(#${id('trimGrad')})`} stroke={armorLo} strokeWidth="2.2" strokeLinejoin="round" />
      {[-18, 0, 18].map((x) => <circle key={x} cx={HP(x, -30)[0]} cy={HP(x, -30)[1]} r="4.6" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1.2" />)}
    </g>
  );

  const classHeadArt = helmEquipped ? null : isRanger ? (
    <g>
      <path d={`M${P([HP(-40, 34)])} C${P([HP(-46, -22)])} ${P([HP(-24, -54)])} ${P([HP(0, -56)])} C${P([HP(24, -54)])} ${P([HP(46, -22)])} ${P([HP(40, 34)])} L${P([HP(31, 30)])} C${P([HP(34, -14)])} ${P([HP(20, -38)])} ${P([HP(0, -39)])} C${P([HP(-20, -38)])} ${P([HP(-34, -14)])} ${P([HP(-31, 30)])} Z`}
        fill={`url(#${id('capeGrad')})`} stroke={shade(cape[1], -20)} strokeWidth="2.4" />
      <path d={`M${P([HP(-31, 30)])} C${P([HP(-34, -14)])} ${P([HP(-20, -38)])} ${P([HP(0, -39)])} C${P([HP(20, -38)])} ${P([HP(34, -14)])} ${P([HP(31, 30)])}`}
        fill="none" stroke={trim[0]} strokeWidth="3" opacity="0.8" />
    </g>
  ) : isSpellweaver ? (
    <g>
      <path d={`M${P([HP(-34, -18)])} C${P([HP(-18, -52)])} ${P([HP(4, -78)])} ${P([HP(26, -90)])} C${P([HP(20, -62)])} ${P([HP(30, -40)])} ${P([HP(36, -18)])} Q${P([HP(0, -28)])} ${P([HP(-34, -18)])} Z`}
        fill={`url(#${id('armorGrad')})`} stroke={armorLo} strokeWidth="2.4" />
      <ellipse cx={HP(0, -16)[0]} cy={HP(0, -16)[1]} rx="52" ry="11" fill={armor[0]} stroke={armorLo} strokeWidth="2.4" transform={`rotate(${ht} ${HP(0, -16)[0]} ${HP(0, -16)[1]})`} />
      <path d={`M${P([HP(-30, -24)])} Q${P([HP(0, -33)])} ${P([HP(32, -24)])}`} fill="none" stroke={trim[0]} strokeWidth="5" strokeLinecap="round" />
      <polygon points={star(HP(6, -54), 9, 3.4)} fill={trimHi} opacity="0.95" />
      <circle cx={HP(26, -90)[0]} cy={HP(26, -90)[1]} r="6" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1.6" />
    </g>
  ) : null;

  const sm = p.smile;
  const headArt = (
    <g className="puppet-head">
      <polygon points={P([L(-13, shoY + 8), L(13, shoY + 8), HP(12, 36), HP(-12, 36)])} fill={SKIN[1]} />
      <ellipse cx={headC[0]} cy={headC[1] + 40} rx="17" ry="8" fill="#b06a34" opacity="0.47" filter={`url(#${id('soft')})`} />
      {[-1, 1].map((s) => { const e = HP(s * 31, 6); return (
        <ellipse key={s} cx={e[0]} cy={e[1]} rx="6.5" ry="8.5" fill={`url(#${id('skinGrad')})`} stroke={SKIN_SH} strokeWidth="1.4" /> ); })}
      <path d={`M${P([HP(-31, -14)])} C${P([HP(-33, 12)])} ${P([HP(-26, 32)])} ${P([HP(-12, 41)])} Q${P([HP(0, 46)])} ${P([HP(12, 41)])} C${P([HP(26, 32)])} ${P([HP(33, 12)])} ${P([HP(31, -14)])} C${P([HP(28, -36)])} ${P([HP(-28, -36)])} ${P([HP(-31, -14)])} Z`}
        fill={`url(#${id('skinGrad')})`} stroke={SKIN_SH} strokeWidth="1.8" />
      <ellipse cx={HP(-16, 16)[0]} cy={HP(-16, 16)[1]} rx="13" ry="9" fill={SKIN_HI} opacity="0.43" filter={`url(#${id('soft')})`} />
      <ellipse cx={HP(17, 15)[0]} cy={HP(17, 15)[1]} rx="11" ry="8" fill="#fff" opacity="0.27" filter={`url(#${id('soft')})`} />
      {[-1, 1].map((s) => (
        <ellipse key={s} cx={HP(s * 20, 18)[0]} cy={HP(s * 20, 18)[1]} rx="8.5" ry="5" fill="#f0a184" opacity={faceId === 'thumbs-up' ? 0.6 : 0.33} filter={`url(#${id('soft')})`} />
      ))}
      {hasBeard && (
        <path d={`M${P([HP(-29, 8)])} C${P([HP(-30, 34)])} ${P([HP(-16, 48)])} ${P([HP(0, 50)])} C${P([HP(16, 48)])} ${P([HP(30, 34)])} ${P([HP(29, 8)])} C${P([HP(22, 26)])} ${P([HP(12, 34)])} ${P([HP(0, 35)])} C${P([HP(-12, 34)])} ${P([HP(-22, 26)])} ${P([HP(-29, 8)])} Z`}
          fill={BEARD} stroke={HAIR_DARK} strokeWidth="1.8" />
      )}
      {hairArt}
      {classHeadArt}
      {(isRanger || isSpellweaver) && hairExtras}
      {helmArt}
      {crownArt}
      {/* Mood marks over hair/headwear (audit3: the tired Z was drawn
          under the Ranger hood / Spellweaver hat and vanished).
          Celebrate sparkles separate it from Proud at 96px. */}
      {(act === 'sad' || faceId === 'struggling') && (
        <path d={`M${P([HP(24, 10)])} Q${P([HP(29, 19)])} ${P([HP(24, 23)])} Q${P([HP(19, 19)])} ${P([HP(24, 10)])} Z`} fill="#57b7e8" stroke="#2a7ab0" strokeWidth="1.4" />
      )}
      {faceId === 'tired' && act !== 'sleep' && (
        <path d={`M${P([HP(36, -26)])} L${P([HP(50, -26)])} L${P([HP(36, -12)])} L${P([HP(50, -12)])}`} fill="none" stroke="#bfe3ff" strokeWidth="4.5" strokeLinejoin="round" />
      )}
      {faceId === 'celebrate' && act !== 'sleep' && (
        <g fill="#f6d67c" stroke="#c9932b" strokeWidth="1.2">
          <polygon points={star(HP(-42, -26), 8.5, 3.4)} />
          <polygon points={star(HP(44, -36), 9.5, 3.8)} />
        </g>
      )}
      {/* brows: each mood distinct (Determined angled in, Strong one
          raised, Proud/Celebrate raised arcs, Tired droopy,
          Struggling/Sad worried up-in, Hurt squeezed down) */}
      {[-1, 1].map((s) => {
        const inner = act === 'hurt' ? -3 : act === 'sad' || faceId === 'struggling' ? -13
          : faceId === 'determined' ? -4.5 : faceId === 'strong' ? (s < 0 ? -4 : -12)
          : faceId === 'tired' ? -8 : -12;
        const outer = act === 'hurt' ? -10 : act === 'sad' || faceId === 'struggling' ? -5
          : faceId === 'determined' ? -9 : faceId === 'strong' ? (s < 0 ? -9 : -8)
          : faceId === 'tired' ? -5.5 : -8.5;
        return (
          <path key={s} d={`M${P([HP(s * 6.5, inner)])} Q${P([HP(s * 14, Math.min(inner, outer) - 2.5)])} ${P([HP(s * 21, outer)])}`}
            fill="none" stroke={BROW} strokeWidth={isFemale ? 2.7 : 3.4} opacity="0.95" strokeLinecap="round" />
        );
      })}
      {/* almond eyes */}
      {[-1, 1].map((s) => {
        const ec = HP(s * 14, 3);
        if (act === 'hurt') return (
          <path key={s} d={`M${P([HP(s * 14 - 7, -1)])} L${P([HP(s * 14 + 7, 5)])} M${P([HP(s * 14 - 7, 5)])} L${P([HP(s * 14 + 7, -1)])}`}
            fill="none" stroke={HAIR_DARK} strokeWidth="2.6" strokeLinecap="round" />
        );
        if (p.blink > 0.72 || faceId === 'celebrate') return (
          <path key={s} d={`M${P([HP(s * 14 - 7.5, 2)])} Q${P([HP(s * 14, faceId === 'celebrate' && act !== 'sleep' ? -3 : 6)])} ${P([HP(s * 14 + 7.5, 2)])}`}
            fill="none" stroke={HAIR_DARK} strokeWidth="2.8" strokeLinecap="round" />
        );
        const eh = 5.6;
        return (
          <g key={s} className="puppet-eye">
            <path d={`M${P([HP(s * 14 - 8, 3)])} Q${P([HP(s * 14, 3 - eh * 1.5)])} ${P([HP(s * 14 + 8, 3)])} Q${P([HP(s * 14, 3 + eh)])} ${P([HP(s * 14 - 8, 3)])} Z`} fill="#fff8ee" />
            <ellipse cx={ec[0]} cy={ec[1] + 0.4} rx="4.3" ry="4.3" fill="#5a3418" />
            <ellipse cx={ec[0]} cy={ec[1] + 0.4} rx="2.2" ry="2.2" fill="#1c1008" />
            <circle cx={ec[0] - 1.6} cy={ec[1] - 1.8} r="1.5" fill="#fff" opacity="0.94" />
            <path d={`M${P([HP(s * 14 - 8, 3)])} Q${P([HP(s * 14, 3 - eh * 1.6)])} ${P([HP(s * 14 + 8, 3)])}`}
              fill="none" stroke="#4a2c14" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        );
      })}
      <path d={`M${P([HP(1.5, 8)])} Q${P([HP(3.5, 14)])} ${P([HP(0.5, 16.5)])}`} fill="none" stroke={SKIN_SH} strokeWidth="2.2" opacity="0.67" strokeLinecap="round" />
      {(() => {
        const mw = 8 + sm * 4; const md = 3.5 + sm * 4.5;
        const mouthCol = skinIsDark && !hasBeard ? '#a85a44' : '#9c4a38';
        if (act === 'sad' || act === 'hurt' || faceId === 'struggling') return (
          <path d={`M${P([HP(-8.5, 29)])} Q${P([HP(0, 22.5)])} ${P([HP(8.5, 29)])}`} fill="none" stroke={mouthCol} strokeWidth="3" strokeLinecap="round" />
        );
        if (faceId === 'tired' || act === 'sleep') return (
          <path d={`M${P([HP(-7, 26.5)])} Q${P([HP(0, 27.5)])} ${P([HP(7, 26.5)])}`} fill="none" stroke={mouthCol} strokeWidth="2.9" strokeLinecap="round" />
        );
        if (faceId === 'determined' && sm < 0.4) return (
          <path d={`M${P([HP(-7.5, 25.5)])} L${P([HP(7.5, 25.5)])}`} fill="none" stroke={mouthCol} strokeWidth="3" strokeLinecap="round" />
        );
        if (faceId === 'strong' && sm >= 0.4 && sm <= 0.75) return (
          <g>
            <path d={`M${P([HP(-11, 23)])} Q${P([HP(0, 33)])} ${P([HP(11, 23)])} Q${P([HP(0, 27)])} ${P([HP(-11, 23)])} Z`}
              fill="#fff" stroke={mouthCol} strokeWidth="1.8" />
            <path d={`M${P([HP(-11, 23)])} Q${P([HP(0, 27)])} ${P([HP(11, 23)])}`} fill="none" stroke={mouthCol} strokeWidth="1.4" />
          </g>
        );
        if (sm > 0.75) return (
          <g>
            <path d={`M${P([HP(-mw, 24)])} Q${P([HP(0, 24 + md * 2.1)])} ${P([HP(mw, 24)])} Q${P([HP(0, 24 + md * 0.7)])} ${P([HP(-mw, 24)])} Z`}
              fill="#9c4a38" stroke="#7c3626" strokeWidth="1.4" />
            <path d={`M${P([HP(-mw + 2, 24.6)])} Q${P([HP(0, 24 + md * 1.15)])} ${P([HP(mw - 2, 24.6)])} Q${P([HP(0, 26.5)])} ${P([HP(-mw + 2, 24.6)])} Z`} fill="#fff" opacity="0.92" />
          </g>
        );
        return (
          <path d={`M${P([HP(-mw, 23.5)])} Q${P([HP(0, 23.5 + md * 1.7)])} ${P([HP(mw, 23.5)])}`}
            fill="none" stroke={mouthCol} strokeWidth="2.9" strokeLinecap="round" />
        );
      })()}
      {/* circlet, gen3 verbatim (Guardian; equipped circlet any class) */}
      {!showCrown && (circletEquipped || (!helmEquipped && !crownPiece && classId === 'Guardian')) && (
        <g transform={helmEquipped ? 'translate(0 -10)' : undefined}>
          <path d={`M${P([HP(-27, -19)])} Q${P([HP(0, -27)])} ${P([HP(27, -19)])}`} fill="none" stroke={circletEquipped && crownPiece ? tierColor(crownPiece.tier) : trim[1]} strokeWidth={circletEquipped ? 10 : 5} opacity={circletEquipped ? 0.95 : 0.92} strokeLinecap="round" />
          <path d={`M${P([HP(-27, -19)])} Q${P([HP(0, -27)])} ${P([HP(27, -19)])}`} fill="none" stroke={trim[0]} strokeWidth="3" opacity="0.96" strokeLinecap="round" />
          {circletEquipped && [-19, 19].map((x) => (
            <circle key={x} cx={HP(x, -21.5)[0]} cy={HP(x, -21.5)[1]} r="5.6" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1.4" />
          ))}
          <ellipse cx={HP(0, -23.5)[0]} cy={HP(0, -23.5)[1]} rx={circletEquipped ? 8.5 : 6.5} ry={circletEquipped ? 10.5 : 8} fill="#0d1830" opacity="0.85" />
          <ellipse cx={HP(0, -23.5)[0]} cy={HP(0, -23.5)[1]} rx={circletEquipped ? 7 : 5} ry={circletEquipped ? 9 : 6.5} fill={`url(#${id('gemGrad')})`} stroke={shade(gem, -85)} strokeWidth="1.8" />
          <ellipse cx={HP(0, -23.5)[0] - 1.6} cy={HP(0, -23.5)[1] - 2.2} rx="1.6" ry="2.2" fill="#fff" opacity="0.9" />
          {circletEquipped && <polygon points={star(HP(0, -8), 8.5, 3.4)} fill={crownPiece ? tierColor(crownPiece.tier) : trim[0]} stroke="#fff" strokeWidth="1" />}
        </g>
      )}
    </g>
  );

  // emote fx, puppet-emotes gen.py fx_draw (simplified strokes)
  const fxArt = (() => {
    const stars = (n: number, r: number, cy = 235) => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 2 * Math.PI;
      return <polygon key={i} points={star([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.82], 11, 3.4)} fill="#ffe9a8" opacity="0.92" />;
    });
    switch (act) {
      case 'celebrate': case 'cheer': return <g className="puppet-fx">{stars(16, 125)}</g>;
      case 'levelup': return (
        <g className="puppet-fx">{stars(16, 150)}
          {[92, 128, 164].map((r) => <ellipse key={r} cx={cx} cy="235" rx={r} ry={r * 0.85} fill="none" stroke="#f6d67c" strokeWidth="3" opacity="0.59" />)}
        </g>);
      case 'attack': return (
        <g className="puppet-slash">
          <path d="M312 142 C368 188 378 262 342 338" fill="none" stroke="#fff" strokeWidth="9" opacity="0.5" strokeLinecap="round" />
          <path d="M312 142 C368 188 378 262 342 338" fill="none" stroke="#bfe3ff" strokeWidth="4" opacity="0.85" strokeLinecap="round" />
        </g>);
      case 'block': return (
        <g className="puppet-fx">
          <path d="M88 150 Q230 95 372 150 Q385 320 230 430 Q75 320 88 150 Z" fill="none" stroke="#57d7e8" strokeWidth="7" opacity="0.78" />
          <path d="M88 150 Q230 95 372 150 Q385 320 230 430 Q75 320 88 150 Z" fill="none" stroke="#fff" strokeWidth="2.4" opacity="0.9" />
        </g>);
      case 'thumbs': return (
        <g className="puppet-fx"><circle cx="404" cy="92" r="27" fill="#f6d67c" stroke="#c9932b" strokeWidth="3" />
          <polygon points={star([404, 92], 15, 6.5)} fill="#7a4a00" /></g>);
      case 'flex': return <g className="puppet-fx">{[64, 396].map((x) => <polygon key={x} points={star([x, 128], 22, 8)} fill="#ffe9a8" stroke="#c9932b" strokeWidth="1.6" />)}</g>;
      case 'jump': return <g className="puppet-fx">{[130, 230, 330].map((x) => <path key={x} d={`M${x} 455 L${x} 425`} stroke="#fff" strokeWidth="5" opacity="0.67" strokeLinecap="round" />)}</g>;
      case 'spin': return (
        <g className="puppet-fx">{[[-1, 190], [1, 240], [-1, 300], [1, 350]].map(([sd, yy], i) => (
          <path key={i} d={`M${cx + sd * 118} ${yy} Q${cx + sd * 168} ${yy - 26} ${cx + sd * 182} ${yy + 14}`} fill="none" stroke="#ffe9a8" strokeWidth="5" opacity="0.8" strokeLinecap="round" />))}</g>);
      case 'sleep': return (
        <g className="puppet-fx">{([[322, 98, 18], [350, 72, 24], [384, 44, 30]] as const).map(([x, y, s], i) => (
          <path key={i} d={`M${x} ${y} L${x + s} ${y} L${x} ${y + s} L${x + s} ${y + s}`} fill="none" stroke="#bfe3ff" strokeWidth="5" strokeLinejoin="round" />))}</g>);
      case 'hurt': return <g className="puppet-fx">{[150, 230, 312].map((x, i) => <polygon key={x} points={star([x, i === 1 ? 48 : 72], 15, 5)} fill="#ffe9a8" />)}</g>;
      case 'taunt': return <polygon className="puppet-fx" points={star([382, 110], 24, 8)} fill="#ff7a5c" stroke="#a8321e" strokeWidth="2" />;
      case 'dance': return (
        <g className="puppet-fx">{([[78, 120], [382, 100], [350, 210]] as const).map(([x, y], i) => (
          <g key={i}><ellipse cx={x} cy={y} rx="13" ry="10" fill="#ffe9a8" transform={`rotate(-18 ${x} ${y})`} />
            <path d={`M${x + 11} ${y - 3} L${x + 11} ${y - 42} L${x + 30} ${y - 34}`} fill="none" stroke="#ffe9a8" strokeWidth="5" strokeLinejoin="round" /></g>))}</g>);
      case 'point': return (
        <g className="puppet-point-arm"><path d="M352 205 L420 205" stroke="#ffe9a8" strokeWidth="7" strokeLinecap="round" />
          <polygon points={P([[420, 188], [448, 205], [420, 222]])} fill="#ffe9a8" /></g>);
      case 'sad': return (
        <g className="puppet-fx">
          {([[175, 78, 30], [225, 64, 38], [278, 78, 30]] as const).map(([x, y, r], i) => (
            <ellipse key={i} cx={x} cy={y} rx={r} ry={r * 0.62} fill="#9db4cc" opacity="0.86" />))}
          {[185, 230, 275].map((x) => <path key={x} d={`M${x} 105 L${x - 7} 132`} stroke="#57d7e8" strokeWidth="4" opacity="0.78" strokeLinecap="round" />)}
        </g>);
      case 'determined': return (
        <g className="puppet-fx">{[92, 368].map((x) => (
          <g key={x}>
            <path d={`M${x} 190 C${x - 24} 150 ${x - 8} 118 ${x} 88 C${x + 12} 122 ${x + 26} 150 ${x} 190 Z`} fill="#ff8a3c" stroke="#c6530f" strokeWidth="2" />
            <path d={`M${x} 182 C${x - 11} 156 ${x - 3} 138 ${x} 120 C${x + 8} 140 ${x + 12} 158 ${x} 182 Z`} fill="#ffd23c" />
          </g>))}</g>);
      case 'shield-slam': {
        // Burst around the shield (same centre math as shieldArt):
        // the old burst sat at the feet while the shield slams at
        // shoulder height, so the impact read detached (audit3 C).
        const mid: Pt = [(armL.elb[0] + armL.hand[0]) / 2, (armL.elb[1] + armL.hand[1]) / 2];
        const n1: Pt = [-armL.dv2[1], armL.dv2[0]];
        const outward: Pt = n1[0] <= 0 ? n1 : [-n1[0], -n1[1]];
        const sc: Pt = [mid[0] + outward[0] * 16, mid[1] + outward[1] * 16];
        return (
        <g className="puppet-impact">{Array.from({ length: 9 }, (_, i) => {
          const a = Math.PI * (0.53 + i * 0.1175);
          return <path key={i} d={`M${sc[0] + Math.cos(a) * 64} ${sc[1] + Math.sin(a) * 64} L${sc[0] + Math.cos(a) * 94} ${sc[1] + Math.sin(a) * 94}`}
            stroke="#ffe9a8" strokeWidth="5" opacity="0.86" strokeLinecap="round" />;
        })}</g>);
      }
      case 'cast': {
        // Orb sits IN the raised fist; with a staff it rings the
        // staff orb instead of floating detached beside it. Staff
        // tip after the cast weapon transform (rotate16 scale.62
        // about the hand): hand + (48,-90).
        const staffCast = weaponKindEff === 'staff';
        const oc: Pt = staffCast ? [armR.hand[0] + 48, armR.hand[1] - 90] : [armR.hand[0] - 4, armR.hand[1] - 30];
        return (
        <g className="puppet-cast-fx">
          <circle cx={oc[0]} cy={oc[1]} r="46" fill="#b388e8" opacity="0.35" filter={`url(#${id('soft2')})`} />
          {!staffCast && <circle cx={oc[0]} cy={oc[1]} r="27" fill={`url(#${id('gemGrad')})`} stroke={shade(gem, -85)} strokeWidth="3" />}
          <polygon points={star(oc, staffCast ? 12 : 15, 5)} fill="#fff" />
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * 2 * Math.PI;
            return <polygon key={i} points={star([oc[0] + Math.cos(a) * 40, oc[1] + Math.sin(a) * 40], 7.5, 2.8)} fill="#e2ccff" />;
          })}
        </g>);
      }
      case 'wave': return (
        <g className="puppet-fx">{[28, 44].map((r) => (
          <path key={r} d={`M${368 + r * 0.34} ${118 - r * 0.94} Q${368 + r} 118 ${368 + r * 0.34} ${118 + r * 0.94}`}
            fill="none" stroke="#ffe9a8" strokeWidth="4" opacity="0.78" strokeLinecap="round" />))}</g>);
      default: return null;
    }
  })();

  const sparkleArt = p.sparkle > 0.05 ? (() => {
    const r2 = rng(7);
    return (
      <g>{Array.from({ length: 14 }, (_, i) => {
        const sx = cx + (r2() * 300 - 150); const sy = 50 + r2() * 280; const rr = (4 + r2() * 5) * p.sparkle;
        return <polygon key={i} points={star([sx, sy], rr, rr * 0.32)} fill="#ffe9a8" opacity={0.82 * p.sparkle} />;
      })}</g>
    );
  })() : null;

  const figClass = ['jump', 'spin', 'dance', 'kneel', 'bow', 'sad', 'sleep', 'hurt', 'levelup', 'celebrate', 'cheer', 'taunt', 'flex', 'determined'].includes(act)
    ? `puppet-figure puppet-fig-${act}` : 'puppet-figure';
  const upperClass = act === 'idle' ? 'puppet-upper puppet-idle' : `puppet-upper puppet-${act}`;
  // Hand-tracked fx (cast orb ring, wave arcs, attack slash, point
  // arrow, shield-slam burst) rides the upper group so it stays on
  // the fist/weapon/shield at mid-animation; ambient fx renders
  // outside the figure group below (audit3 slice C).
  const fxInUpper = ['cast', 'wave', 'attack', 'point', 'shield-slam'].includes(act);

  const grad = (name: string, c: [string, string]) => (
    <linearGradient id={id(name)} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={c[0]} /><stop offset="100%" stopColor={c[1]} />
    </linearGradient>
  );

  return (
    <div className="guardian-wrap">
      <svg width={px} height={px} viewBox="0 30 460 460" role="img" aria-label={caption}>
        <defs>
          <clipPath id={id('frame')}><rect x="0" y="30" width="460" height="460" rx="40" /></clipPath>
          <radialGradient id={id('skyGrad')} cx="50%" cy="38%" r="78%">
            <stop offset="0%" stopColor={sky[0]} /><stop offset="100%" stopColor={sky[1]} />
          </radialGradient>
          {grad('armorGrad', armor)}{grad('armGrad', armPal)}{grad('legGrad', legPal)}{grad('capeGrad', cape)}{grad('trimGrad', trim)}
          {grad('skinGrad', SKIN)}{grad('hairGrad', HAIR)}{grad('hairDarkGrad', [HAIR[1], HAIR_DARK])}
          {grad('pantsGrad', pants)}{grad('shieldGrad', shieldPal)}{grad('steelGrad', STEEL)}
          {grad('bootGrad', BOOT)}{grad('gemGrad', [gemLight, gem])}
          <filter id={id('soft')} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
          <filter id={id('soft2')} x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="10" />
          </filter>
        </defs>
        <g clipPath={`url(#${id('frame')})`}>
          <rect x="0" y="30" width="460" height="460" fill={`url(#${id('skyGrad')})`} />
          {bgStars.map(([x, y, r, o], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity={o} />)}
          <ellipse cx="230" cy="212" rx="178" ry="178" fill="none" stroke={bcAura?.color ?? '#c9932b'} strokeWidth={bcAura ? 8 : 3} opacity={bcAura ? 0.95 : 0.75} />
          <ellipse cx="230" cy="212" rx="168" ry="168" fill="none" stroke={bcAura?.color2 ?? '#f6d67c'} strokeWidth={bcAura ? 3.4 : 1.6} opacity={bcAura ? 0.8 : 0.35} />
          <ellipse cx="230" cy="212" rx="150" ry="150" fill={bcAura?.color ?? '#ffe9a8'} opacity={bcAura ? 0.2 : 0.1} filter={`url(#${id('soft2')})`} />
          {dust.map((q, i) => (
            <g key={i}>
              <circle cx={q.x} cy={q.y} r={q.r * 2.6} fill="#ffe9a8" opacity={q.a / 3} />
              <circle cx={q.x} cy={q.y} r={q.r} fill="#ffe9a8" opacity={q.a} />
              {q.spark && <polygon points={star([q.x, q.y], q.r * 3.4, q.r * 1.1)} fill="#fff3c4" opacity={q.a} />}
            </g>
          ))}
          {/* Rarity aura: scaled by highest rarity worn. */}
          {topRarity !== 'Common' && (
            <g aria-hidden className={`rarity-aura rarity-${topRarity.toLowerCase()}`}>
              <ellipse cx="230" cy="252" rx="196" ry="224" fill={topRarityColor}
                opacity={topRarity === 'Rare' ? 0.1 : topRarity === 'Epic' ? 0.14 : 0.18} filter={`url(#${id('soft2')})`} />
              <ellipse cx="230" cy="252" rx={topRarity === 'Rare' ? 176 : 192} ry={topRarity === 'Rare' ? 204 : 220}
                fill="none" stroke={topRarityColor}
                strokeWidth={topRarity === 'Rare' ? 7 : topRarity === 'Epic' ? 9 : topRarity === 'Mythical' ? 15 : 11}
                strokeDasharray={topRarity === 'Mythical' ? '18 10' : undefined}
                opacity={topRarity === 'Rare' ? 0.8 : 0.95} />
              {(topRarity === 'Legendary' || topRarity === 'Mythical') && (
                <ellipse cx="230" cy="252" rx="198" ry="226" fill="none"
                  stroke={topRarity === 'Mythical' ? '#c9a227' : topRarityColor}
                  strokeWidth="3" opacity="0.65" />
              )}
              {(topRarity === 'Epic' || topRarity === 'Legendary' || topRarity === 'Mythical') && (
                <g fill={topRarityColor} className="rarity-particles">
                  {([[64, 150], [396, 138], [52, 320], [408, 330], [110, 76], [352, 70]] as const).map(([x, y], i) => (
                    <polygon key={i} points={star([x, y], topRarity === 'Mythical' ? 17 : 14, 5.5)} opacity="0.9" />
                  ))}
                  {topRarity === 'Mythical' && ([[230, 48], [84, 238], [376, 238]] as const).map(([x, y], i) => (
                    <polygon key={`m${i}`} points={star([x, y], 15, 5.5)} fill="#c9a227" opacity="0.95" />
                  ))}
                </g>
              )}
              {(topRarity === 'Legendary' || topRarity === 'Mythical') && (
                <g fill={topRarity === 'Mythical' ? '#c9a227' : topRarityColor}>
                  {([[52, 66], [408, 66], [52, 448], [408, 448]] as const).map(([x, y], i) => (
                    <polygon key={i} points={P([[x, y - 16], [x + 11, y], [x, y + 16], [x - 11, y]])} opacity="0.95" />
                  ))}
                </g>
              )}
            </g>
          )}
          {/* Ground shadow stays OUTSIDE the animated figure group:
              inside it, jump lifted the shadow with the boots, spin
              squashed it to a line and kneel/sad sank it (audit3 C). */}
          <ellipse cx={cx} cy={ground + 8} rx="108" ry="16" fill="#000" opacity="0.27" filter={`url(#${id('soft2')})`} />
          <ellipse cx={cx} cy={ground + 6} rx="86" ry="12" fill="#000" opacity="0.47" filter={`url(#${id('soft')})`} />
          <ellipse cx={cx} cy={ground + 4} rx="52" ry="8" fill="#000" opacity="0.43" filter={`url(#${id('soft')})`} />
          <g className={figClass}>
            {backItemArt}
            {capeArt}
            {hair === 'Long' && longHairBack([L(0, shoY + 2)[0], L(0, shoY + 2)[1] - 46 + bob * 0.5])}
            {legsArt}
            {tabardArt}
            <g className={upperClass}>
              {torsoArt}
              {armArt(-1, armL)}
              {armArt(1, armR)}
              {shieldArt}
              {weaponKindEff !== 'bow' && <g transform={weaponTransform}>{weaponArt}</g>}
              {headArt}
              {weaponKindEff === 'bow' && <g transform={weaponTransform}>{weaponArt}</g>}
              {fxInUpper && fxArt}
            </g>
          </g>
          {/* Ambient fx + badge trail OUTSIDE the figure group: inside
              it, spin crushed confetti/gold-burst/spin-arcs to the
              centre line and jump lifted its own ground streaks. */}
          {sparkleArt}
          {!fxInUpper && fxArt}
            {bcEmote?.kind === 'confetti' && ([[86, 120, 20], [140, 78, -30], [330, 84, 40], [382, 140, -18], [96, 300, 55], [370, 310, -45], [180, 56, 12], [286, 52, -24]] as const).map(([x, y, r], i) => (
              <rect key={i} x={x - 12} y={y - 5} width="24" height="10" rx="2" fill={i % 3 === 0 ? bcEmote.color : i % 3 === 1 ? bcEmote.color2 : '#f6d67c'} opacity="0.95" transform={`rotate(${r} ${x} ${y})`} />
            ))}
            {bcEmote?.kind === 'flame' && [76, 384].map((x) => (
              <g key={x}>
                <path d={`M${x} 392 C${x - 26} 348 ${x - 8} 316 ${x} 282 C${x + 14} 320 ${x + 28} 350 ${x} 392 Z`} fill={bcEmote.color} stroke="#c6530f" strokeWidth="2.4" opacity="0.95" />
                <path d={`M${x} 384 C${x - 12} 356 ${x - 3} 338 ${x} 318 C${x + 9} 340 ${x + 13} 358 ${x} 384 Z`} fill={bcEmote.color2} opacity="0.95" />
              </g>
            ))}
            {bcEmote?.kind === 'goldburst' && Array.from({ length: 12 }, (_, i) => {
              const a = (i / 12) * 2 * Math.PI;
              return <polygon key={i} points={star([cx + Math.cos(a) * 168, 238 + Math.sin(a) * 168], 15, 5.4)} fill={bcEmote.color} stroke={bcEmote.color2} strokeWidth="1.8" opacity="0.96" />;
            })}
          {bcFrame && (
            <g>
              <rect x="7" y="37" width="446" height="446" rx="38" fill="none" stroke={bcFrame.color2} strokeWidth="13" />
              <rect x="7" y="37" width="446" height="446" rx="38" fill="none" stroke={bcFrame.color} strokeWidth="7" />
              {([[26, 56], [434, 56], [26, 464], [434, 464]] as const).map(([x, y], i) => (
                <polygon key={i} points={P([[x, y - 13], [x + 9, y], [x, y + 13], [x - 9, y]])} fill={bcFrame.color} stroke={bcFrame.color2} strokeWidth="2" />
              ))}
            </g>
          )}
          {bcPin && (
            <g>
              <circle cx="404" cy="88" r="25" fill={bcPin.color} stroke={trim[0]} strokeWidth="4.4" />
              {bcPin.kind === 'star' && <polygon points={star([404, 88], 15, 6.4)} fill="#fff" />}
              {bcPin.kind === 'diamond' && <polygon points={P([[404, 73], [415, 88], [404, 103], [393, 88]])} fill="#fff" />}
              {bcPin.kind === 'wave' && <path d="M390 88 Q397 76 404 88 Q411 100 418 88" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />}
            </g>
          )}
        </g>
      </svg>
      {bcTitle?.title && (
        <p className="guardian-title" style={{ margin: '2px 0 0', fontWeight: 700, color: bcTitle.color, textAlign: 'center' }}>
          {bcTitle.title}
        </p>
      )}
    </div>
  );
}

// Memoized: the avatar is a several-hundred-node SVG with blur
// filters, rendered on every tab, and App clones the whole doc on
// every update, so identity comparison never hits. Compare the
// guardian by value; everything else is a primitive.
const GuardianAvatar = memo(GuardianAvatarInner, (a, b) =>
  a.level === b.level && a.size === b.size && a.label === b.label
  && a.background === b.background && a.face === b.face && a.action === b.action
  && a.backItemAllowed === b.backItemAllowed
  && JSON.stringify(a.guardian) === JSON.stringify(b.guardian));
export default GuardianAvatar;
