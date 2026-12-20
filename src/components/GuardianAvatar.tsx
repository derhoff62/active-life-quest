// GuardianAvatar — V3 PREMIUM PUPPET ART (Derek, Dec 20, 2026:
// "Can you make these the new avatars?"). Warm almond eyes, softer
// oval face, gold filigree, cape embroidery, tabard + knee cops,
// layered long hair to the hips, deep-navy halo scene. All classes,
// hair, skin, builds, 56 gear pieces, back items and puppet emotes
// keep their existing slots on the new body.
// Previously REBUILT FROM SCRATCH (Nov 22, 2026, v55).
// Derek, Nov 22 6:47 PM: "The head is floating and they don't look like
// the picture I sent." The old file had accumulated patches (a 0.72-scaled
// face group, a separate head circle, a moved neck rect) and the head was
// detached from the body. This rebuild draws ONE connected figure in ONE
// coordinate space, no scale transforms on the face or hair, in the style
// of Derek's five reference sheets:
//   1. 12 flat characters (main style lead): full-body, clean flat colours,
//      one shade strip, simple faces, distinct outfits at a glance.
//   2. 9 cartoon characters: richer shading, stronger poses.
//   3. Large set + red dragon: outfit/weapon variety.
//   4. Cartoon set + blue dragon: fierce cartoon bosses.
//   5. Orcs/wolves/griffin/horse + flat weapons: creatures and gear.
// The figure: COMPACT — head ~1/5 of the short figure, legs about as long as the torso, like the reference paladin. Derek, Nov 22 7:48 PM: "I think it looks weird cause the guardian is too tall" — the old figure was ~173 units tall (legs 66, torso 64) and filled the whole card, head far up, long body below. Now ~139 units (legs 48, torso 48), shifted down 17 in the frame so it sits centred with breathing room above and below.
// Neck: SHORT — the collar rises to just under the chin, only ~1.5
// units of skin show, like the reference sheets, where the chin nearly
// touches the collar. No bare neck column,
// no gap, no floating, no dark band between head and body. Face: small
// dark dot eyes, strong brows, firm straight mouth, a THIN short light
// mouth line (never a thick dark band),
// NO nose, NO ears, NO white sclera, NO blush, NO smile (Derek: things
// don't have to look friendly). No external images, no AI images.
// GLOW (Derek, Nov 22 6:49 PM: "Make sure there's still glowing effects
// when there needs to be"): glow is CONTEXTUAL, never a permanent aura
// ring around the figure. Kept: chest gem pulse (.guardian-gem), the
// Spellweaver orb's glow, the Ranger arrow's glowing tip, the shield
// gem's soft glow, the sword pommel gem, Legendary/Mythical gear shine
// (Armor), boss/companion map glows (JourneyMap). NOT kept: any permanent
// halo/aura around the guardian — that was part of the old shape look.
// BACKGROUNDS (Derek, Nov 22 6:49 PM: "Can the background look really
// cool then?"): each class gets a detailed flat scene — castle training
// ground, deep forest, starry night — detailed behind the figure, lower
// contrast than the figure, nothing crossing the face. The Spellweaver
// sky is steel blue (#35567e), NOT navy, and the hat is a LIGHT fill, so
// the navy-on-navy camouflage that hid the hat in v53 cannot happen.
// DETAILS (Derek, Nov 22 6:50 PM: "Add a bunch of details"): belt buckle
// and studs, straps, gem studs, pauldron rivets, chest-plate emblem,
// boot straps, cape clasp, quiver strap, robe folds and hem, hat band,
// sword fuller + wrapped grip + pommel gem, bow string + fletching,
// staff carved rings + wrapped grip, hair strand lines, braid segments,
// curl bumps, bun wrap, ponytail gem tie. Clean lines only — nothing
// that turns to muddle at 56px.
import { useId } from 'react';
import type { GuardianMood, GuardianState } from '../lib/store';
import { ARMOR } from '../lib/data';
import { armorKind, tierColor, weaponKind, equippedArmorPieces, equippedArmorInKind } from '../lib/equip';
import {
  COLOR_HEX,
  GEM_HEX,
  GEM_LIGHT_HEX,
  HAIR_WITH_BEARD,
  SLOT_TO_WING,
  WING_TO_SLOT,
  backItemName,
  buildWidth,
  hairForLook,
  skinHex,
  skinToneFor,
} from '../lib/guardianOptions';

const COLOR_MAP: Record<string, string> = COLOR_HEX;
const GEM_MAP: Record<string, string> = GEM_HEX;

const SIZES = { large: 180, medium: 120, compact: 96, small: 72 } as const;

export type GuardianAvatarSize = keyof typeof SIZES;

// Puppet emotes (Derek, Dec 20, 2026: build all). 22 actions plus
// idle. Each maps to an app moment (see trigger wiring in Today,
// Journey, Armor, Toast/rewards); reduced motion freezes the motion
// and leaves the static pose/effect readable.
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

// Custom backgrounds: one scene per class, plus one per Journey land.
// All pure SVG flat shapes, no external images.
export type GuardianScene = 'guardian' | 'ranger' | 'spellweaver' | 'forest' | 'shores' | 'peaks';

const SCENE_LABEL: Record<GuardianScene, string> = {
  guardian: 'Training Ground',
  ranger: 'Sapphire Forest',
  spellweaver: 'Starry Night',
  forest: 'Sapphire Forest',
  shores: 'Crystal Shores',
  peaks: 'Navy Peaks',
};

const CLASS_SCENE: Record<string, GuardianScene> = {
  Guardian: 'guardian',
  Ranger: 'ranger',
  Spellweaver: 'spellweaver',
};

export const DEFAULT_GUARDIAN: GuardianState = {
  name: 'Your guardian',
  classId: 'Guardian',
  color: 'Navy',
  gem: 'Sapphire',
  cape: true,
  skinColor: 'Light',
};

function shade(hex: string, amount: number): string {
  const n = hex.replace('#', '');
  const num = parseInt(n.length === 3 ? n.split('').map((c) => c + c).join('') : n, 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amount));
  const b = Math.min(255, Math.max(0, (num & 0xff) + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

// Flat cartoon palette: solid steel, solid gold, solid wood. Skin is
// NOT a constant any more: it comes from the guardian's picked skin
// tone (SKIN_TONES in guardianOptions), default Light (#f7d9ae, the
// tone the avatar shipped with).
const STEEL = '#b9c9d8';
const STEEL_DARK = '#7d93a8';
const GOLD = '#c9a227';
const GOLD_DARK = '#8a6d00';
const WOOD = '#7a4a21';
const WOOD_DARK = '#5b3a1e';
const BOOT = '#3a2410';
const HAIR_C = '#5b3a1e';
const HAIR_L = '#8a6238';
// Beard fill: DARKER than the hair cap (#5b3a1e) so it reads at 56px.
// Derek, Nov 22 7:58 PM: "I can't see the facial hair well" — the v64
// chin crescent was 15 wide, ~3 units thick at the centre, in the same
// medium brown as the hair, and it vanished at preview size. Still brown,
// not black, and still chin-only (see the beard block below).
// Beard fill now rides beardGrad (premium pass); base tone #40260f.

export default function GuardianAvatar({
  guardian,
  level,
  size = 'large',
  label,
  background,
  face,
  action,
}: {
  guardian: GuardianState | null;
  level: number;
  size?: GuardianAvatarSize;
  label?: string;
  background?: GuardianScene;
  // Explicit face override (Today's auto mood). Without it the face is
  // the guardian's picked default mood (guardian.mood, 'determined'
  // on old profiles) — never stuck on angry.
  face?: GuardianMood;
  // Puppet action (Dec 20, 2026): idle breathing/blink/cape+hair sway
  // always; wave/celebrate/attack are one-shot-feeling loops on the
  // upper-body puppet group. Default derives from face.
  action?: PuppetAction;
}) {
  const g = guardian ?? DEFAULT_GUARDIAN;
  const isRanger = g.classId === 'Ranger';
  const isSpellweaver = g.classId === 'Spellweaver';
  const main = COLOR_MAP[g.bodyColor ?? g.color] ?? COLOR_MAP.Navy;
  const light = shade(main, 100);
  const dark = shade(main, -45);
  // Skin tone (Derek, Nov 22 8:22 PM: "I need skin color customization
  // as well"): the picked tone drives the face, the neck, and the hands.
  // Old profiles have no skinColor, so skinToneFor falls back to
  // 'Light', the tone the avatar shipped with.
  const skinTone = skinToneFor(g.skinColor);
  const SKIN = skinHex(skinTone);
  // Head outline: a warm TAN (darkened skin), NOT dark navy. PIL on the
  // v55 render proved the old dark-navy chin arc + the mouth line + the
  // circle's side strokes merged at preview size into one dark band
  // across the lower face (dark pixels x88.5-111.2 at y37-38). A tan
  // outline reads as shading, never as a band, and the mouth stays a
  // separate thin line.
  const headStroke = shade(SKIN, -55);
  // Face-feature contrast, REWORKED (Derek, Nov 22 8:30 PM: "I don't
  // see a difference" — live v67 test: on Deep the brows and mouth
  // effectively vanish, on Brown they are faint). Why the v67 fix did
  // NOT read: Deep skin #54371e and near-black #1c2b3a are both dark
  // (relative luminance ~0.05 vs ~0.03), so a dark brow on dark skin
  // has almost no contrast, and a 1.2-1.4 unit stroke is 0.34-0.4 px
  // at the 56px preview — sub-pixel, so it disappears whatever its
  // colour. The mouth on dark tones was shade(skin,+70) = #9a7d64, a
  // mid-tan 1.4-unit line: a faint mark, not a mouth.
  // Fix: on the two darkest tones the brow is drawn TWICE — a wide
  // light-cream halo underneath (#ffe3c2, the Fair tone) and a dark
  // near-black core on top — so the dark brow is rimmed in light and
  // separates from both the dark skin and the dark hair. The mouth on
  // dark tones is a light-cream line, thicker (2.8) and longer (8
  // units), so it reads as a mouth, not a faint mark. On light tones
  // the brow stays dark brown and the mouth stays muted brown, both
  // thickened a little (brows 2.2->3.0 male, mouth 1.4->2.0) so they
  // read at 56px without becoming a band. Eyes get slightly bigger
  // dots (r2.4->2.7); they already read on every tone.
  const skinIsDark = skinTone === 'Brown' || skinTone === 'Deep';
  const browCore = skinIsDark ? '#120a04' : HAIR_C;
  // BROW FIX, ROUND 3 (Derek, Nov 25 1:21 PM: "Eyebrows still look
  // weird", after the Ranger eye fix went live). Diagnosis, measured
  // at 180px: the cream halo was 4.6/5.2 units wide against a 2.4/3.0
  // core — nearly twice the brow — so on Ranger each brow read as a
  // big pale oval with a dark centre, like white goggles against the
  // dark hood. On Guardian the core alone was the problem: 3.0 units
  // thick, angled steeply down (22.5 to 25), its inner end sitting
  // BELOW the eye top (24.8), so brow + eye merged into one angry
  // dark mass (166-209 dark px in the brow band at 180px). Fix: the
  // halo now exists ONLY on dark skin, where contrast genuinely
  // needs it, and only ~0.6 units wider than the core on each side,
  // so it is a thin rim, not a pale slug. On light skin a dark brow
  // reads fine with no halo, same as Guardian always did. Mouth
  // thickened for Ranger too (see mouthWidth below).
  const browHalo = skinIsDark ? '#ffe3c2' : null;
  const mouthStroke = skinIsDark ? '#ffe3c2' : '#6b4a3a';
  const mouthWidth = isRanger ? 2.4 : skinIsDark ? 2.8 : 2.0;
  // Beard edge on dark skin: the old dark outline (#2e1a08) vanished
  // into Deep skin (#54371e) next to beard fill #40260f, so the beard
  // edge gets a light-tan rim on dark tones instead.
  const beardStroke = skinIsDark ? '#e5b183' : '#2e1a08';
  const gem = GEM_MAP[g.gem] ?? GEM_MAP.Sapphire;
  const gemLight = GEM_LIGHT_HEX[g.gem] ?? GEM_LIGHT_HEX.Sapphire;
  // Equipped gear (Derek, Nov 22 8:53 PM): an equipped weapon replaces
  // the class weapon in the hand, an equipped armor piece adds a
  // tier-coloured trim + kind-specific piece (helm band, crown, chest
  // plate tint, boot bands, cape edge). No equipped gear = class weapon
  // and no trim, exactly as before, so old profiles look unchanged.
  // Per-kind slots (Dec 5, 2026): every equipped kind draws its own
  // piece, each in its own tier colour. The trim band uses the
  // highest-tier equipped piece, so any equipped armor still reads.
  const equippedWeapon = ARMOR.find((a) => a.id === g.equippedWeaponId);
  const equippedArmors = equippedArmorPieces(g);
  const equippedArmorKinds = new Set(equippedArmors.map((a) => armorKind(a)));
  const tierRank = (t: string) => (t === 'Mythical' ? 3 : t === 'Legendary' ? 2 : t === 'Rare' ? 1 : 0);
  const topArmor = [...equippedArmors].sort((a, b) => tierRank(b.tier) - tierRank(a.tier))[0];
  const equippedWeaponKind = equippedWeapon ? weaponKind(equippedWeapon) : null;
  // Shield hand (Derek, Nov 22 10:02 PM: "if a shield is equipped you
  // shouldn't be able to see the hand right?"): correct — the hand
  // holding a shield is BEHIND the shield, so it must not be drawn
  // over the shield face. The class Guardian shield is drawn whenever
  // no weapon is equipped, or a one-handed left-hand weapon is
  // equipped (sword/dagger/hammer/claws); an equipped shield also
  // covers the right hand. In those cases the right hand is omitted
  // at the end (see Hands below), not drawn over the shield.
  const shieldCoversRightHand =
    equippedWeaponKind === 'shield' ||
    (g.classId === 'Guardian' &&
      (!equippedWeapon ||
        equippedWeaponKind === 'sword' ||
        equippedWeaponKind === 'dagger' ||
        equippedWeaponKind === 'hammer' ||
        equippedWeaponKind === 'axe' ||
        equippedWeaponKind === 'claws'));
  const helmEquipped = equippedArmorKinds.has('helm');
  const equipTier = topArmor ? tierColor(topArmor.tier) : null;
  // FULL HELMET (Derek, Nov 23 10:18 PM: a full helmet that covers
  // the head when equipped, plus famous ones to unlock). The old
  // helm was only a thin tier-coloured band across the crown. When
  // a helm is equipped, the hair / hood / wizard hat are NOT drawn
  // at all (see the head section below): the helmet replaces them,
  // on all 3 classes — the Ranger hood and the Spellweaver hat are
  // class headgear, and the helmet takes their place while it is
  // equipped. The helmet itself is drawn just before {faceArt}, so
  // brows, eyes and mouth are drawn AFTER it and stay visible.
  const weaponTier = equippedWeapon ? tierColor(equippedWeapon.tier) : null;
  const px = SIZES[size];
  // Earned wings (Dec 18, 2026): undefined keeps the old behavior
  // (Feathered from Level 8), 'none' hides wings, a named type shows
  // that type. Only earned types are selectable in Customize and
  // the server strips unearned picks, so the avatar trusts the pick.
  // Class back item (Dec 18, 2026): saved milestone slot, legacy
  // wing pick migrated, or first tier from Level 8. Spellweaver
  // shows wings, Guardian a banner, Ranger a hawk.
  const backSlot = g.backItem === 'none' || g.wing === 'none'
    ? null
    : g.backItem ?? (g.wing ? WING_TO_SLOT[g.wing] : level >= 8 ? 'level8' : null);
  const wingType = backSlot && g.classId === 'Spellweaver' ? SLOT_TO_WING[backSlot] : null;
  const showWings = wingType !== null;
  const bannerPalette: Record<string, { cloth: string; dark: string; trim: string; emblem: string; glow: boolean }> = {
    level8: { cloth: '#7a8a99', dark: '#4a5a68', trim: '#d8dee6', emblem: '#eef3f8', glow: false },
    balance: { cloth: '#1e7a46', dark: '#0f4a28', trim: '#f2d878', emblem: '#eafff2', glow: false },
    boss: { cloth: '#2c1e44', dark: '#140c24', trim: '#8b5cf6', emblem: '#e6dcff', glow: true },
    phase3: { cloth: '#a83232', dark: '#5e1616', trim: '#f2d878', emblem: '#fff3c4', glow: true },
    streak: { cloth: '#e86a1e', dark: '#8a3a0c', trim: '#ffe9b0', emblem: '#fff8e0', glow: true },
    level12: { cloth: '#f2d878', dark: '#b8912a', trim: '#ffffff', emblem: '#7a5c00', glow: true },
  };
  const hawkPalette: Record<string, { body: string; wing: string; head: string; accent: string; scale: number; glow: boolean }> = {
    level8: { body: '#8a6238', wing: '#6b4a26', head: '#a87c4c', accent: '#e8d9b0', scale: 0.9, glow: false },
    balance: { body: '#2e7a6b', wing: '#1c5548', head: '#4aa892', accent: '#f2d878', scale: 0.95, glow: false },
    boss: { body: '#2c2440', wing: '#171126', head: '#453a63', accent: '#c4a5f5', scale: 1.05, glow: true },
    phase3: { body: '#a85a2a', wing: '#7a3c16', head: '#c97e42', accent: '#ffe9b0', scale: 1.1, glow: true },
    streak: { body: '#e86a1e', wing: '#b84a10', head: '#f7a03c', accent: '#fff3c4', scale: 1.12, glow: true },
    level12: { body: '#f2d878', wing: '#d9b64a', head: '#fff3c4', accent: '#ffffff', scale: 1.18, glow: true },
  };
  const showCrown = level >= 10 && g.classId === 'Guardian';
  const name = guardian ? `${g.name} the ${g.classId}` : 'Your guardian';
  const caption = label ?? `${name} · Level ${level}`;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const id = (n: string) => `${n}-${uid}`;
  // GLOW v2 (Derek, Nov 23 3:14 PM: keep fixing the glow — live Nov 23
  // 3:10 PM it was still flat: no pulse, only a faint wash. DIAGNOSIS
  // (pixel-measured at the LIVE sizes, 96px/180px, not 800px): the v1
  // gradient disc DID render — the scan shows a pale fade — but (a) its
  // colour #8db4f2 at 0.5 opacity over steel plate / steel-blue sky is
  // only ~20-40 RGB units from the background, (b) it fades to
  // transparent by 45-100% of its radius, so the bright part is only
  // ~2-3px at 96px, and (c) the CSS pulse (scale 1->1.22, opacity
  // .55->.95) moves that faint edge by ~2px, below perception in a
  // 5s-apart live check. Fix: bigger discs, a SOLID translucent core
  // (a solid disc cannot wash out the way a gradient does), a white
  // inner ring, brighter gradient stops, and a much bigger pulse
  // (scale 1->1.35, opacity .6->1.0 in styles.css). The gem/orb itself
  // is drawn AFTER this, so it covers the centre. No permanent
  // whole-figure halo — per-gem only, per Derek Nov 22. */
  // PULSE v3 (Derek, Nov 23 4:26 PM): the v2 CSS pulse never showed
  // live — two crops 5s apart identical — because the live-check
  // browser runs with reduced motion forced, and the
  // prefers-reduced-motion media query sets animation: none on
  // .guardian-glow-pulse (see styles.css). SMIL <animate> is NOT
  // affected by CSS animation: none or that media query, so the pulse
  // now also lives in SMIL: each circle's r animates 1 -> 1.2, and
  // the group's opacity 0.7 -> 0.95. In a normal browser CSS wins
  // over SMIL on opacity (same property) and SMIL r still runs —
  // CSS never touches r — so nothing compounds. In a reduced-motion
  // browser CSS is dead and SMIL runs both. Either way dim =
  // opacity 0.7, r x1.0; bright = opacity 0.95, r x1.2.
  // TONE-DOWN (Derek, Nov 23 10:13 PM: "The aura is a little too
  // much now"): radii cut ~25-30% from v2 (chest 20->15, orb 22->17,
  // shield/arrow 18->14, pommel 16->12, equipped 24->18, cast hand
  // 14->11), solid core 0.5->0.35, white ring 0.35->0.25, SMIL
  // radius 1.4->1.2 and opacity 0.5->1.0 to 0.7->0.95 (same in
  // styles.css). Glow still visible at 96px, just subtler — not
  // removed, no permanent whole-figure halo. */
  const glowDisc = (cx: number, cy: number, r: number, fillUrl: string, light: string) => (
    <g className="guardian-glow-pulse">
      <circle cx={cx} cy={cy} r={r} fill={fillUrl}>
      </circle>
      <circle cx={cx} cy={cy} r={r * 0.62} fill={light} opacity="0.28">
      </circle>
      <circle cx={cx} cy={cy} r={r * 0.42} fill="#ffffff" opacity="0.25">
      </circle>
    </g>
  );
  const scene: GuardianScene = background ?? CLASS_SCENE[g.classId] ?? 'guardian';
  const isFemale = g.look === 'Female';
  // RANGER FACE FIX, ROUND 2: r3.2 eyes + glint still dominated the
  // face at 180px (shiny eyeballs under thick brow bars). The
  // Ranger-only enlargement was the overshoot — Guardian eyes r2.7
  // read fine. Ranger now uses the SAME eye/brow sizes as Guardian
  // (r2.7, glint r0.9); only the Ranger brow SHAPE (raised, shorter)
  // and eye height (cy29) stay distinct, so the face keeps its own
  // look without the bug eyes.
  // BROW FIX, ROUND 3 (Nov 25): Guardian + Ranger brows are now
  // THIN simple lines (core 1.8 Female / 2.2 Male, halo 3.0 / 3.4
  // where a halo exists at all). Spellweaver keeps the old widths
  // (2.4 / 3.0, halo 4.6 / 5.2) — Derek said Spellweaver looks
  // good, so its brows are not touched.
  const browCoreWidth = isSpellweaver ? (isFemale ? 2.4 : 3.0) : isFemale ? 1.8 : 2.2;
  const browHaloWidth = isSpellweaver ? (isFemale ? 4.6 : 5.2) : isFemale ? 3.0 : 3.4;
  const hair = hairForLook(g.look, g.hair);
  const hasBeard = !isFemale && HAIR_WITH_BEARD.includes(hair);
  const bw = buildWidth(g.build);
  const partName = (v: string | undefined) => (v && COLOR_HEX[v] ? v : g.color);
  const armName = partName(g.armColor);
  const legName = partName(g.legColor);
  const capeName = partName(g.capeColor);
  const armMain = COLOR_HEX[armName];
  const armDark = shade(armMain, -45);
  // Sleeve fill rides armGrad (premium pass), lighter than torso.
  // Sleeve fill, LIGHTER than the torso: the old arms used armMain
  // itself, so on Ranger and Spellweaver (no pauldrons, torso and
  // arms the same Navy) the arm was a thin dark strip that read as
  // a seam, not a limb — the hands floated at the waist.
  const legMain = COLOR_HEX[legName];
  const legDark = shade(legMain, -45);
  const capeMain = COLOR_HEX[capeName];
  const capeDark = shade(capeMain, -45);
  const f = (n: number) => Math.round(n * 100) / 100;

  // Face (Derek, Nov 22 9:21 PM: the guardian must not be stuck with
  // the angry Determined look). Six faces, same shapes as GuardianEmote:
  // Celebrate, Determined, Tired, Strong, Struggling, Good job.
  // `face` (Today's auto mood) wins; otherwise the guardian's picked
  // default mood; old profiles get 'determined'. Brows are thin lines
  // with a narrow halo on dark skin only (round 3, Nov 25), so they
  // read on every tone without becoming pale slugs; closed/half-closed
  // eyes get the same halo treatment. No nose, no ears, no white sclera.
  const actionFace: Partial<Record<PuppetAction, GuardianMood>> = {
    wave: 'thumbs-up', celebrate: 'celebrate', attack: 'strong',
    block: 'determined', bow: 'thumbs-up', thumbs: 'thumbs-up',
    flex: 'strong', jump: 'celebrate', spin: 'celebrate',
    sleep: 'tired', hurt: 'struggling', levelup: 'celebrate',
    taunt: 'strong', dance: 'celebrate', kneel: 'tired',
    point: 'determined', cheer: 'celebrate', sad: 'struggling',
    determined: 'determined', 'shield-slam': 'strong',
    'bow-draw': 'determined', cast: 'strong',
  };
  const faceId: GuardianMood = face ?? (action ? actionFace[action] : undefined) ?? g.mood ?? 'determined';
  const resolvedAction: PuppetAction = action ?? (faceId === 'celebrate' ? 'celebrate' : faceId === 'strong' ? 'attack' : 'idle');
  // RANGER FACE (Derek, Nov 23 6:44 PM: "Ranger needs touch ups:
  // eyebrows, hair, the beard isn't on the face, you can't see the
  // eyes"). Ranger-only: brows raised ~2.5 units, shorter (5.5 vs
  // 7 long), shallower angle (drop 1.5, not 2.5), and the eyes moved
  // DOWN to cy29 — so there is a clear skin gap between brow and
  // eye on every mood.
  // BROW FIX, ROUND 3 (Nov 25): the old Guardian geometry (22.5 to
  // 25, inner end below the eye top at 24.8) merged brow + eye into
  // one angry mass. Guardian brows are now raised ~2 units and
  // flattened (inner end never below y23), so a clear skin gap sits
  // above the eyes on every mood (inner bottom edge 23.1 vs eye top
  // 24.8). Spellweaver keeps the old shared geometry exactly —
  // Derek said it looks good.
  const browD: Record<GuardianMood, string> = isRanger
    ? {
        determined: 'M90 20 L95.5 21.5 M104.5 21.5 L110 20',
        celebrate: 'M90 18.5 L95.5 17 M104.5 17 L110 18.5',
        tired: 'M90 21 L95.5 21 M104.5 21 L110 21',
        strong: 'M90 17.5 L95.5 20 M104.5 22.5 L110 20',
        struggling: 'M90 21.5 L95.5 18.5 M104.5 18.5 L110 21.5',
        'thumbs-up': 'M90 18 L95.5 16.5 M104.5 16.5 L110 18',
      }
    : isSpellweaver
      ? {
          determined: 'M88.5 22.5 L95.5 25 M104.5 25 L111.5 22.5',
          celebrate: 'M88.5 21 L95.5 19.5 M104.5 19.5 L111.5 21',
          tired: 'M88.5 23.5 L95.5 23.5 M104.5 23.5 L111.5 23.5',
          strong: 'M88.5 20 L95.5 22.5 M104.5 25 L111.5 22.5',
          struggling: 'M88.5 24 L95.5 21 M104.5 21 L111.5 24',
          'thumbs-up': 'M88.5 20.5 L95.5 19 M104.5 19 L111.5 20.5',
        }
      : {
          determined: 'M88.5 20.5 L95.5 22 M104.5 22 L111.5 20.5',
          celebrate: 'M88.5 20 L95.5 19 M104.5 19 L111.5 20',
          tired: 'M88.5 22.5 L95.5 22.5 M104.5 22.5 L111.5 22.5',
          strong: 'M88.5 19.5 L95.5 21.5 M104.5 21.5 L111.5 19.5',
          struggling: 'M88.5 23 L95.5 21 M104.5 21 L111.5 23',
          'thumbs-up': 'M88.5 20 L95.5 19 M104.5 19 L111.5 20',
        };
  const eyeCy = isRanger ? 29 : 27.5;
  const faceArt = (
    <g>
      {browHalo && (
        <path d={browD[faceId]} fill="none" stroke={browHalo} strokeWidth={browHaloWidth} strokeLinecap="round" />
      )}
      <path d={browD[faceId]} fill="none" stroke={browCore} strokeWidth={browCoreWidth} strokeLinecap="round" />
      {/* Female determined brow flicks, kept at the brow's outer ends.
          Round 3: moved up with the raised Guardian brows and thinned
          to match the new core; the old Ranger flick sat at y24-26,
          below the brow and right above the eye. Spellweaver keeps
          the old flick exactly. */}
      {isFemale && faceId === 'determined' && (
        <path
          d={isSpellweaver ? 'M90 24.5 L88.5 22.5 M110 24.5 L111.5 22.5' : isRanger ? 'M90 21.5 L88.5 20 M110 21.5 L111.5 20' : 'M90 23 L88.5 21.5 M110 23 L111.5 21.5'}
          fill="none"
          stroke={browCore}
          strokeWidth={isSpellweaver ? '1.8' : isRanger ? '1.6' : '1.4'}
          strokeLinecap="round"
        />
      )}
      {faceId === 'celebrate' ? (
        <>
          {browHalo && (
            <path d={`M89 ${eyeCy} Q92.5 ${eyeCy - 3.5} 96 ${eyeCy} M104 ${eyeCy} Q107.5 ${eyeCy - 3.5} 111 ${eyeCy}`} fill="none" stroke={browHalo} strokeWidth="4.4" strokeLinecap="round" />
          )}
          <path d={`M89 ${eyeCy} Q92.5 ${eyeCy - 3.5} 96 ${eyeCy} M104 ${eyeCy} Q107.5 ${eyeCy - 3.5} 111 ${eyeCy}`} fill="none" stroke="#1c2b3a" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M94 32 Q100 39.5 106 32 Q100 35.5 94 32 Z" fill={mouthStroke} />
        </>
      ) : faceId === 'tired' ? (
        <>
          {browHalo && (
            <path d={`M89.5 ${eyeCy} L95.5 ${eyeCy} M104.5 ${eyeCy} L110.5 ${eyeCy}`} fill="none" stroke={browHalo} strokeWidth="4.4" strokeLinecap="round" />
          )}
          <path d={`M89.5 ${eyeCy} L95.5 ${eyeCy} M104.5 ${eyeCy} L110.5 ${eyeCy}`} fill="none" stroke="#1c2b3a" strokeWidth="2" strokeLinecap="round" />
          <path d={`M89.5 ${eyeCy} Q92.5 ${eyeCy + 2.3} 95.5 ${eyeCy} M104.5 ${eyeCy} Q107.5 ${eyeCy + 2.3} 110.5 ${eyeCy}`} fill="none" stroke="#1c2b3a" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M96 35 L104 35" fill="none" stroke={mouthStroke} strokeWidth={mouthWidth} strokeLinecap="round" />
          {/* "Z" sits in clear sky: top-right for Guardian/Ranger, but
              top-LEFT for Spellweaver, whose staff orb glow disc sits
              top-right and the Z stamped on it read as a misprint. */}
          <text x={g.classId === 'Spellweaver' ? 70 : 126} y="14" fontSize="11" fill="#f2d878" fontWeight="700">Z</text>
        </>
      ) : (
        <>
          {/* V3 warm almond eyes: almond outline, brown iris, lid
              line, almost no white showing (the staring sclera was
              what read creepy in puppet v1). */}
          {[92.5, 107.5].map((cx) => (
            <g key={cx}>
              <ellipse className="puppet-eye" cx={cx} cy={eyeCy} rx="3.7" ry="3" fill="#2e1a08" />
              <circle cx={cx} cy={eyeCy + 0.2} r="1.7" fill="#8a5a2b" />
              <circle cx={cx} cy={eyeCy + 0.2} r="0.9" fill="#140c04" />
              <circle cx={cx - 1.1} cy={eyeCy - 1.1} r="0.95" fill="#fff" opacity="0.95" />
              <path d={`M${cx - 3.9} ${eyeCy - 1.6} Q${cx} ${eyeCy - 4.4} ${cx + 3.9} ${eyeCy - 1.6}`} fill="none" stroke="#2e1a08" strokeWidth="1.5" strokeLinecap="round" />
            </g>
          ))}
          {!hasBeard && (
            <g fill="#e88a7a" opacity="0.22">
              <ellipse cx="88.5" cy={eyeCy + 5.5} rx="3.4" ry="2" />
              <ellipse cx="111.5" cy={eyeCy + 5.5} rx="3.4" ry="2" />
            </g>
          )}
          {faceId === 'determined' && (
            <path d="M95.5 34 Q100 36.8 104.5 34" fill="none" stroke={mouthStroke} strokeWidth={mouthWidth} strokeLinecap="round" />
          )}
          {faceId === 'strong' && (
            <path d="M94 32 Q100 38.5 106 32 Q100 35.5 94 32 Z" fill="#fff" stroke={mouthStroke} strokeWidth="1.4" />
          )}
          {faceId === 'struggling' && (
            <>
              <path d="M96 36 Q100 33.5 104 36" fill="none" stroke={mouthStroke} strokeWidth={mouthWidth} strokeLinecap="round" />
              <path d="M110 30.5 Q112 33.5 110 35.5 Q108 33.5 110 30.5 Z" fill="#4a90c2" />
            </>
          )}
          {faceId === 'thumbs-up' && (
            <path d="M95 32 Q100 36.5 105 32" fill="none" stroke={mouthStroke} strokeWidth={mouthWidth} strokeLinecap="round" />
          )}
        </>
      )}
      {/* V3 gold circlet with gem (Guardian, no helm/crown): sits on
          the hairline, never over the brows or eyes. */}
      {g.classId === 'Guardian' && !helmEquipped && !showCrown && !equippedArmorInKind(g, 'crown') && (
        <g>
          <path d="M87.5 20.5 Q100 15.5 112.5 20.5" fill="none" stroke={GOLD} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="100" cy="17.8" r="2.4" fill={gem} stroke="#fff" strokeWidth="1" />
        </g>
      )}
    </g>
  );

  // --- Geometry, ONE coordinate space, viewBox 0 0 200 200 ---
  // Head: centre (100,29), r13, y16-42. Hair top y13.5, chin y42, so
  // head+hair is ~28 of ~173, about 1/6. The head was r11 in v56/v57
  // and read TINY live — Derek's own screenshot (Nov 22, 7:15 PM)
  // shows a tiny head on a huge black torso, a big brown beard bib,
  // floating hands, and plain red stick legs. The torso is NARROWER
  // now (male ±19 at the widest, was ±23), the pauldrons sit closer
  // in, and the arms are drawn AFTER the torso so they are VISIBLE
  // from shoulder to hand instead of hidden behind the tunic.
  // SHOULDERS RAISED (Derek, Nov 22 7:24 PM: "Why is the head still
  // really high?"): his 7:24 screenshot shows the head perched high
  // above the shoulders — chin y42, then a tall black collar dome
  // down to y58, pauldrons at cy65 (top y57), flanking the chest
  // plate, not the head. The fix moves the SHOULDERS up to the chin,
  // not the head down: torso top y54->46, collar a shallow cap
  // (y41.5-50, was y41.5-58), pauldrons cy65->52 (tops y44, only 2
  // units below the chin), chest plate up 10, arms starting at the
  // new shoulder line. The head now sits BETWEEN the pauldrons, chin
  // just above the chest plate, like the reference paladins. Hanging
  // hair (locks, braid, ponytail tail) is drawn AFTER the pauldrons
  // (hangingHair) so it falls IN FRONT of the raised armour instead
  // of being swallowed by it.
  // Neck and mouth are UNCHANGED from v56/v57 (both verified FIXED
  // live Nov 22, 7:11-7:15 PM): neck short, collar rises to just
  // under the chin, ~1.5 units of skin show; mouth a thin short
  // light line at y34.5. Legs (y94-142, 48 tall) are about as long as the torso (y46-94,
  // 48 tall), with a shade strip and a knee band each, so they
  // read as armoured legs, not sticks. The whole figure is ~139
  // units tall (was ~173) and is shifted down 17 by the outer
  // wrapper <g> below, so it sits centred in the 200 frame.
  // Neck: SHORT, NARROW, TAPERED — top 10 wide at the chin, widening
  // to 14 at the shoulders, mostly hidden by the collar, which rises
  // to just under the chin. Only ~1.5 units of skin show between chin
  // and collar. Like the reference sheets: the chin nearly touches
  // the collar, there is no bare column of neck.
  // Hands: image-left hand holds the sword (figure's right), image-right
  // hand holds the shield / bow / staff (figure's left).
  const handLx = isFemale ? 81 : 76;
  const handRx = isFemale ? 119 : 124;
  const handR = isFemale ? 5 : 5.5;
  // RANGER BOW RAISED (Derek, Nov 23 6:44 PM: "the bow is held at a
  // higher spot"): the class bow was gripped at the waist (y90, arrow
  // across the belt). Ranger-only, class bow only: the grip moves to
  // shoulder height y60 — bow arc y38-82, arrow horizontal at y60,
  // just above the chest gem (top y62) so the arrow never crosses
  // it, bow top tip at (handRx,38) clear of the face (right edge
  // x113). With an equipped weapon the hands stay at the waist (y87)
  // where the equipped weapon is drawn.
  const rangerBowRaised = isRanger && !equippedWeapon;
  const bowY = rangerBowRaised ? 60 : 90;
  const bowTopY = rangerBowRaised ? 38 : 70;
  const bowBottomY = rangerBowRaised ? 82 : 112;
  // ACTION POSES (Derek, Nov 23 4:29 PM: "Action poses, one per
  // class"). Guardian: sword raised, shield forward, wide planted
  // stance. Ranger: bow drawn — string pulled back to the left
  // hand, long arrow. Spellweaver: staff tilted up, left hand out
  // casting. Hands stay on grips: the sword rotates about its grip
  // point, the bow string pulls to the existing left hand, the
  // staff rotates about its grip point. Legs widen by scaling x
  // about centre 100 (y untouched, feet stay on the ground, belt
  // still covers the leg tops). Poses are a clear ready/action
  // stance, not a lunge or jump — nothing contorted at 100px.
  const legSpread = g.classId === 'Guardian' ? 1 : g.classId === 'Ranger' ? 1.12 : 1;
  // GUARDIAN STANCE (Derek, Nov 23 6:46 PM: fix the Guardian stance).
  // The old 1.25x legSpread did NOT read wide live (Nov 23 6:32 PM
  // check: "legs are vertical and parallel, tan boots close together,
  // feet together"). Measured why: Female legs are x88-95 / x105-112,
  // gap 10 units; 1.25x about centre 100 moves the centres only
  // ~2 units out (gap 12.5), AND it scales the boots wider too
  // (rx 10 -> 12.5), so the boots OVERLAP by ~2.5 units and read as
  // one tan patch. Scaling alone can never open a boot gap.
  // Fix: Guardian legs are now ANGLED trapezoids, not vertical
  // rectangles — hips stay under the belt (tops x89-95 / x105-111
  // Female), ankles splay out ~12 units each side (bottoms x79-89 /
  // x111-121 Female), ~15 degrees, boots centred on the ankles
  // (cx84 / cx116 Female) rotated 10 degrees toes-out (was 18,
  // narrowed Nov 25, see below), with a clear 12-unit gap between
  // the boots (~5.8px at 96px). No scale transform on Guardian legs
  // any more (legSpread 1), so boots keep their size and the angle
  // is not distorted. Ranger keeps its 1.12x scale, Spellweaver
  // its robe.
  // GUARDIAN STANCE NARROWED (Derek, Nov 25 12:59 PM: "the
  // guardians legs seem too far apart"). The Nov 23 fix overshot:
  // ankles splayed to bottoms x71-81 / x119-129, boots cx76 / cx124
  // (Male 74.5 / 125.5), ~48 units ankle-to-ankle, boots spanning
  // x66-134 — two-thirds of the figure width, a split, not a
  // stance. Now ankles come in ~8 units each side: bottoms x79-89 /
  // x111-121 Female (x77-88 / x112-123 Male), boots cx84 / cx116
  // (Male 82.5 / 117.5), ~12-unit gap between the boots (~5.8px at
  // 96px), toes-out 18° -> 10°. Still a planted stance, hips still
  // under the belt, splay ~10°, not feet together.
  // Spellweaver casting hand: out to the left, raised to chest
  // height, with a glow (see the hands block). Null for other
  // classes, so their hands are untouched.
  const castHand = g.classId === 'Spellweaver' ? { x: handLx - 10, y: 62 } : null;
  // Staff grip: the wizard staff is present exactly when the class
  // is Spellweaver with no equipped weapon, or when the equipped
  // weapon is a staff (any class). Only then does the right hand
  // get the gripping-fist treatment in the hands block below.
  const isStaffGrip =
    (!equippedWeapon && g.classId === 'Spellweaver') || equippedWeaponKind === 'staff';
  // Wizard staff (Derek, Nov 23 7:32 AM: "Can the staff look more
  // like [a wizard] staff rather than a stick with a star?").
  // A proper wizard staff, not a straight stick with a star on top:
  // gnarled / twisted natural wood shaft (BOLD S-curve swinging
  // 12-14 units each way, large knots, thick bark lines, gold carved
  // rings), and a forked crook top holding a glowing crystal
  // orb IN the fork — the orb sits DOWN between two wide prongs
  // and in a wood cup under it, clearly mounted, no gap, no floating. The
  // glow disc is drawn FIRST (before the shaft) so it never tints
  // the wood grey-blue and reads as a gap — that was the last
  // star-gap bug. Orb: gem-coloured crystal with a white heart, so
  // it reads as glowing crystal at 56px, not a flat star. The
  // equipped staff uses the same shape; its glow is the tier colour
  // (Legendary gold) and its orb stays the gem colour.
  // NON-DEMONIC (Derek, Nov 23 9:54 AM: "I just don't want the staff
  // to look like a demonic thing"): NO sharp horns, no trident, no
  // pointed black/red spikes, no red/black colours, no jagged or
  // claw-like prongs. The fork here is a tree-branch CUP / CRADLE,
  // not horns: two short, thick, ROUNDED lobes (ellipses, fully
  // rounded tips, leaning gently outward) that cup the orb from the
  // sides, warm brown wood, pale blue/white orb, soft glow. If it
  // ever reads as horns or a trident, it has failed this rule.
  const wizardStaff = (orbFill: string, glowFill: string) => {
    // BOLD wizard staff, v4 (Nov 23: live 10:09 AM, fork v3 PASSED —
    // gnarled shaft, wide rounded fork, orb nestled low, not demonic —
    // but the HAND failed: "3-4px gap between the pale hand circle
    // and the brown shaft, no fingers wrapping it", and the left sky
    // gap was only a 1-2px sliver).
    // HAND DIAGNOSIS (measured, not guessed): the generic hand sat
    // at (handRx,90) but the shaft centreline at the grip is
    // (handRx-2,90), and above the grip it bends LEFT (x109 at y64,
    // x114 at y85 — bezier-sampled), so the hand's right half hung
    // in empty air right of the shaft, and its thick dark-navy ring
    // (1.5 units on a 5-unit circle) read at preview size as a dark
    // separator between hand and wood. The fix is in the hands block
    // below (fist centred ON the shaft centreline, thin outline,
    // finger lines across the shaft), not in this function.
    // LEFT-GAP DIAGNOSIS: the v3 arms' inner edges sat ~ox+/-13 at
    // orb height, so after the orb's white stroke and the r10 glow
    // disc tinting the gap, only ~2px of sky read at 100px on the
    // left. V4 widens both arms (tips ox-23 / ox+22, controls
    // ox-/+28) so ~7-8 units of sky show, and shrinks the glow disc
    // to r9 so it tints less of the gap. (V6 supersedes the arm
    // geometry: the whole staff top moved right, ox = handRx+17,
    // arms thinner at 8/5.5 — see FACE-BLOCK FIX below.)
    // FOOT DIAGNOSIS: the v3 lower segment bulged RIGHT to x125.7
    // at y120 then came back LEFT to x117 at y146, reading live as
    // a pronounced leftward hook at robe-hem level. V4 ends the
    // shaft at (handRx+2,146) with a much smaller lower bend, so
    // the foot plants straight down; the gnarl stays in the upper
    // S-curve and the knots.
    // FACE-BLOCK FIX v6 (Derek, Nov 23 2:54 PM: "The staff blocks
    // the face"): measured — the v4/v5 fork's LEFT arm passed through
    // (101,28) Female / (106,28) Male, i.e. dead centre of the face
    // (head (100,29) r13, right eye ~x107), and the orb at
    // (handRx+2,28) sat at x112.5, touching the face edge (x113) and
    // the Spellweaver hat brim (ends x119). The shaft's upper bend
    // also swung LEFT to x105-106 at y55-72, over the chin/shoulder.
    // Fix: the whole staff TOP moves right, ox = handRx+17 (was +2),
    // while the GRIP stays at (handRx-2,90) so the fist still holds
    // it — the shaft now leans gently right from grip to knob instead
    // of bending left over the face. Orb centre (ox,28) r8.5: left
    // edge ox-8.5 = 127.5 Female / 132.5 Male, clear of the face by
    // 14.5+ and of the hat brim (ends x126 after the Nov 23 brim
    // widening, rx26) by ~1.5 Female / ~6.5 Male. Fork arms are THINNER (8/5.5,
    // was 10/7) so a sky gap fits: left arm centre ~122.5 at y27
    // (left edge 118.5, clear of the face by 5.5; inner edge 126.5,
    // ~2 units of sky to the orb), right arm centre ~150.5 (inner
    // edge ~146.5, ~3 units of sky). Arms stay rounded, warm brown,
    // non-demonic (see rule above). Knob, cup, glow disc, knots,
    // bark and gold rings all move with the new centreline.
    // BIGGER FIXES (Derek, Nov 23 10:12 PM, diagnosis Nov 23
    // 10:11 PM): the brim is now rx33 (tips x67/133) and the live
    // check (Nov 23 7:09 PM) found the orb sitting ON the hat's
    // lower right at brim height. Two causes, both fixed: (1) ox
    // moves further right, handRx+17 -> handRx+24, so the orb's
    // left edge is 134.5 Female / 139.5 Male before the pose
    // rotation; (2) the pose rotation was rotate(-8), which swings
    // the staff top LEFT by ~9 units at orb height — the old
    // comment claiming -8 swings the top right was wrong (a point
    // above the grip rotated -8 deg moves left, not right), and
    // that leftward pull is what put the orb over the hat. The
    // Spellweaver staff pose is now rotate(+8), swinging the top
    // RIGHT, so the orb lands ~10 units clear of the brim tip
    // (see the pose block below). Equipped staffs are not rotated,
    // so their orb sits 1.5 units clear of the brim tip — tight,
    // but the class staff is the live case.
    const ox = handRx + 24;
    const oy = 28;
    // Centreline: top (knob) -> gentle curve RIGHT-DOWN to the grip
    // -> small bend RIGHT -> straight foot. No leftward excursion
    // above the grip any more.
    const shaftD = `M${ox} 40 C${ox - 5} 55 ${ox - 9} 72 ${handRx - 2} 90 C${handRx + 4} 108 ${handRx + 6} 126 ${handRx + 2} 146`;
    return (
      <g>
        {/* Gnarled shaft: dark outline stroke, then wood, so the bend
            has a visible edge at preview size. Width 14 -> 11.5. */}
        <path d={shaftD} fill="none" stroke={WOOD_DARK} strokeWidth="14" strokeLinecap="round" />
        <path d={shaftD} fill="none" stroke={WOOD} strokeWidth="11.5" strokeLinecap="round" />
        {/* Wood highlight following the bend, split at the grip. */}
        <path d={`M${ox - 3} 46 C${ox - 6} 58 ${ox - 8} 70 ${handRx - 4} 84 M${handRx + 1} 98 C${handRx + 4} 112 ${handRx + 5} 124 ${handRx + 2} 142`} fill="none" stroke="#a8763e" strokeWidth="3" opacity="0.8" strokeLinecap="round" />
        {/* Knots: LARGE dark blobs with a light centre dot, on the bends. */}
        <ellipse cx={ox - 6} cy="62" rx="5.5" ry="6.5" fill={WOOD_DARK} opacity="0.9" />
        <circle cx={ox - 6} cy="62" r="2.2" fill="#a8763e" opacity="0.9" />
        <ellipse cx={handRx + 5} cy="124" rx="5.5" ry="6.5" fill={WOOD_DARK} opacity="0.9" />
        <circle cx={handRx + 5} cy="124" r="2.2" fill="#a8763e" opacity="0.9" />
        {/* Bark lines: thick dark diagonals across the shaft. */}
        <path d={`M${ox - 11} 48 L${ox} 55 M${handRx - 1} 104 L${handRx + 10} 111 M${handRx - 4} 134 L${handRx + 7} 141`} fill="none" stroke={WOOD_DARK} strokeWidth="4" opacity="0.75" strokeLinecap="round" />
        {/* Carved gold rings: thick bands across the shaft. */}
        <path d={`M${handRx - 2} 76 L${handRx + 12} 76 M${handRx - 1} 112 L${handRx + 13} 112`} stroke={GOLD} strokeWidth="5" strokeLinecap="round" />
        {/* Forked crook: big rounded knob, then a wide wood cup under
            the orb. The cup is drawn BEFORE the orb, so the orb sits
            in it. */}
        <circle cx={ox} cy="40" r="6.5" fill={WOOD} stroke={WOOD_DARK} strokeWidth="2" />
        <path d={`M${ox - 11} 32 Q${ox} 42 ${ox + 11} 32 L${ox + 9} 38 Q${ox} 44 ${ox - 9} 38 Z`} fill={WOOD} stroke={WOOD_DARK} strokeWidth="1.5" />
        {/* Orb glow, GLOW FIX (Derek, Nov 23 2:55 PM): the old disc
            was r9, opacity 0.3, drawn FIRST before the shaft, only
            0.5 units bigger than the orb — visible ring 0.25px at
            100px, and the shaft/fork/orb covered the rest, so live
            it was a flat solid blue orb. Now r18, radialGradient
            fading to transparent, drawn AFTER the shaft/fork/cup
            but BEFORE the orb, so it spills around the orb and
            between the prongs instead of hiding behind the shaft.
            It pulses (.guardian-glow-pulse) so the spill breathes;
            the orb itself stays static. */}
        <defs>
          <radialGradient id={id('glowOrb')} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={shade(glowFill, 80)} stopOpacity="1" />
            <stop offset="35%" stopColor={glowFill} stopOpacity="0.8" />
            <stop offset="70%" stopColor={glowFill} stopOpacity="0.3" />
            <stop offset="100%" stopColor={glowFill} stopOpacity="0" />
          </radialGradient>
        </defs>
        {glowDisc(ox, oy, 17, `url(#${id('glowOrb')})`, shade(glowFill, 80))}
        {/* Crystal orb, DOWN between the prongs: centre (ox,28),
            r8.5, bottom y36.5 overlaps the cup and the shaft top,
            so it is mounted, not floating. */}
        <circle cx={ox} cy={oy} r="8.5" fill={orbFill} stroke="#fff" strokeWidth="1" />
        {/* White heart kept SMALL (r2.2, not r3.5): a bigger white
            centre read at large size as a pupil, like a blue eye. */}
        <circle cx={ox} cy={oy} r="2.2" fill="#fff" opacity="0.85" />
        <circle cx={ox - 3} cy={oy - 3} r="1.4" fill="#fff" opacity="0.9" />
        <path d={`M${ox - 6} ${oy - 4} L${ox} ${oy - 8} L${ox + 6} ${oy - 4} L${ox} ${oy + 7} Z`} fill="#fff" opacity="0.28" />
        <path d={`M${ox - 8} 52 C${ox - 10} 64 ${ox - 11} 74 ${handRx - 6} 84 M${handRx + 7} 102 C${handRx + 9} 114 ${handRx + 9} 126 ${handRx + 6} 140`} fill="none" stroke={WOOD_DARK} strokeWidth="1.6" opacity="0.55" strokeLinecap="round" />
        {/* Rounded cup/cradle arms, drawn AFTER the orb so they are
            never hidden behind it. CONTINUOUS curved arms, not
            isolated blobs: each arm starts at the knob (ox,42) and
            curves up and out, then slightly back in, ending in a
            fully rounded tip — a tree-branch cup, NOT horns or a
            trident: no points, no spikes, no isolated eggs. V6
            (face-block fix): arms are THINNER (8 dark / 5.5 wood,
            was 10/7) and stay right of the face — left arm centre
            ~122.5 at orb height (Female), right arm centre ~150.5,
            so ~2-3 units of sky show between each arm and the orb
            and nothing crosses the face, eye, or hat brim. */}
        <path d={`M${ox} 42 Q${ox - 18} 28 ${ox - 18} 10`} fill="none" stroke={WOOD_DARK} strokeWidth="8" strokeLinecap="round" />
        <path d={`M${ox} 42 Q${ox + 20} 30 ${ox + 18} 11`} fill="none" stroke={WOOD_DARK} strokeWidth="8" strokeLinecap="round" />
        <path d={`M${ox} 42 Q${ox - 18} 28 ${ox - 18} 10`} fill="none" stroke={WOOD} strokeWidth="5.5" strokeLinecap="round" />
        <path d={`M${ox} 42 Q${ox + 20} 30 ${ox + 18} 11`} fill="none" stroke={WOOD} strokeWidth="5.5" strokeLinecap="round" />
      </g>
    );
  };
  const torsoD = isFemale
    ? `M100 46 L${f(100 + 11 * bw)} 50 L${f(100 + 13 * bw)} 74 L${f(100 + 8 * bw)} 94 L${f(100 - 8 * bw)} 94 L${f(100 - 13 * bw)} 74 L${f(100 - 11 * bw)} 50 Z`
    : `M100 46 L${f(100 + 17 * bw)} 50 L${f(100 + 19 * bw)} 76 L${f(100 + 12.5 * bw)} 94 L${f(100 - 12.5 * bw)} 94 L${f(100 - 19 * bw)} 76 L${f(100 - 17 * bw)} 50 Z`;
  const beltW = (isFemale ? 24 : 30) * bw;
  const pauldronRx = (isFemale ? 10 : 11) * bw;
  const pauldronDx = isFemale ? 15 : 20;

  // --- Hair, flat with strand lines, in the SAME coordinates as the head.
  // Head: centre (100,29), r13, top y16, sides x87/113, chin y42, brows
  // y22.5-25, eyes cy27.5. ONE anchored system for all 3 classes:
  // every hair piece starts ON the head (cap side point, or under the
  // hood / hat brim) and ends ON the shoulders — never floating, never
  // past the shoulders, never covering the face or the brows.
  // The old cap was the root bug (Derek, Nov 22 7:02 PM: "I can see the
  // arms the hair doesn't line up"): its sides ran down to y37-38 as
  // cheek tabs and its forehead arc sat at y21-24, right on the brows,
  // so short hair read as a headband/helmet and the brows vanished.
  // The new hairline ends at the temples (y31), above the eyes, and the
  // strand line sits near the crown, so the brows stay visible.
  const hairCap = (
    <g>
      <path d="M86 32 Q84 14 100 13 Q116 14 114 32 Q112 21 100 20 Q88 21 86 32 Z" fill={`url(#${id('hairGrad')})`} />
      <path d="M94 17 Q100 15.5 106 17" fill="none" stroke={HAIR_L} strokeWidth="2" opacity="0.8" strokeLinecap="round" /><path d="M90 20 Q92 15 97 14 M103 14 Q108 15 110 20" fill="none" stroke="#c79a5e" strokeWidth="1.6" opacity="0.75" strokeLinecap="round" />
    </g>
  );
  // One side lock: starts ON the cap side point (86,31)/(114,31),
  // ends rounded ON the shoulder. Round 2 (Derek, Dec 18, 2026:
  // "The hair on the guardian sits in front of face still"): the
  // whole lock sits OUTSIDE the face silhouette (head r13 at
  // (100,29), sides x87/113) — inner edge x86.5/113.5 at its
  // closest, so no hair overlaps cheeks, chin, or jaw at any size.
  const sideLock = (left: boolean, endY = 57, topY = 30) => {
    const d = left
      ? `M85 ${topY} Q79 ${topY + 14} 80 ${endY} Q82.5 ${endY + 3} 86.5 ${endY - 2} Q85.5 ${topY + 13} 86 ${topY + 1} Z`
      : `M115 ${topY} Q121 ${topY + 14} 120 ${endY} Q117.5 ${endY + 3} 113.5 ${endY - 2} Q114.5 ${topY + 13} 114 ${topY + 1} Z`;
    const strand = left
      ? `M83 ${topY + 12} Q82 ${topY + 20} 83 ${endY - 2}`
      : `M117 ${topY + 12} Q118 ${topY + 20} 117 ${endY - 2}`;
    return (
      <g fill={`url(#${id('hairGrad')})`}>
        <path d={d} />
        <path d={strand} fill="none" stroke={HAIR_L} strokeWidth="2" opacity="0.7" strokeLinecap="round" />
      </g>
    );
  };
  // LONG hair (Derek, Nov 22 9:18 PM: "The long hair looks weird").
  // History: it first read as TWO separate side locks with armour
  // showing between them (live Nov 22 9:45/9:58/10:06 PM), so a
  // broad front panel was added (v77) joining the locks down the
  // centre chest to y78 with a gem brooch in it. That fixed the
  // two-strand read — but the full health check (Nov 23 7:32 AM)
  // found the cure reads as a BEARD: a large brown mass covering
  // the chin and chest, with a blue gem in it. A solid brown bib
  // down the centre front IS a beard shape, whatever it is called.
  // The redesign (v78): NO centre panel at all. The hair frames
  // the face from the sides and falls BESIDE the torso, OVER the
  // shoulders — never down the centre front. The locks are WIDE
  // (~18 units each, not the old 9-wide straps) and connected at
  // the crown by the cap, so they do not read as two thin separate
  // strands; between them, under the chin, a small gap shows skin
  // (neck), collar clasp, and chest plate — the centre chest shows
  // ARMOUR, not hair. The chest-plate gem stays on the chest
  // plate at (100,70), where it belongs, not in the hair. Male
  // Long keeps its under-chin band (it passed live, and a bearded
  // man with long hair is expected to have hair meeting beard).
  // LONG hair redesign (Derek, Dec 18, 2026: "The hair still looks
  // weird" on the fresh Level 1 sheet). The v78 wide front locks
  // (~17 units each, inner edge x97/103) rendered as two thick
  // brown slabs hanging in front of the chest like a beard, face
  // small between them, on all 3 classes. Now the mass falls
  // BEHIND the shoulders (backHair, drawn before the torso, tips
  // peeking beside the torso to y86) and only slim front strands
  // (~7 units, inner edge x90/110, clear of the face and chest
  // plate) frame the face, tapering to a point on the pauldron.
  // Male Long loses the under-chin band: with the beard it merged
  // into a bib; the beard alone defines the chin now.
  // Round 2 (Derek, Dec 18, 2026, after the before/after sheet:
  // "The hair on the guardian sits in front of face still"): even
  // the slim strands (inner edge x90/110) overlapped the cheeks —
  // the face silhouette runs to x87/113, so anything drawn in
  // front of the head inside that band sits ON the face. Front
  // strands are gone entirely on all 3 classes. The long look is
  // carried by the cap plus backHair behind the shoulders (drawn
  // before the head, so its side panels peek beside the face and
  // pauldrons without ever covering skin). Face, eyes, cheeks,
  // and chin are 100% unobstructed.
  const longHair = (_topY = 30, _endY = 54) => null;
  // Back hair mass for Long (all classes/looks): drawn after the
  // cape, before the torso, so the length falls behind the
  // shoulders and only the sides and wavy tips show beside the
  // torso/arms. Shows under a helm too (hair below a helmet is
  // natural; the front strands stay suppressed there).
  const backHair = hair === 'Long' ? (
    <g className="puppet-hair-back" fill={`url(#${id('hairGrad')})`}>
      {/* Premium long hair (Dec 20, 2026): layered flowing strands
          BEHIND the shoulders, face fully clear, tapered wavy tips,
          sheen ribbons. Never a slab, never in front of the face. */}
      <path d={isFemale
        ? 'M85 24 Q69 38 68 64 Q67 92 74 112 Q77 122 81 114 Q84 124 88 115 Q91 122 94 112 L96 96 Q100 102 104 96 L106 112 Q109 122 112 115 Q116 124 119 114 Q123 122 126 112 Q133 92 132 64 Q131 38 115 24 Q100 15 85 24 Z'
        : 'M85 24 Q70 38 69 62 Q68 86 75 102 Q78 110 82 103 Q85 112 89 104 Q92 110 95 100 L97 88 Q100 93 103 88 L105 100 Q108 110 111 104 Q115 112 118 103 Q122 110 125 102 Q132 86 131 62 Q130 38 115 24 Q100 15 85 24 Z'} />
      <path d="M75 38 Q71 68 76 104 Q80 78 79 46 Z M125 38 Q129 68 124 104 Q120 78 121 46 Z" fill="#2e1a08" opacity="0.35" />
      <path d="M76 44 Q74 74 78 106 M124 44 Q126 74 122 106 M82 40 Q80 70 84 102 M118 40 Q120 70 116 102" fill="none" stroke={HAIR_L} strokeWidth="1.8" opacity="0.6" strokeLinecap="round" />
      <path d="M78 46 Q76 76 80 103 M122 46 Q124 76 120 103 M86 34 Q83 64 87 94 M114 34 Q117 64 113 94" fill="none" stroke="#e0b878" strokeWidth="1.4" opacity="0.65" strokeLinecap="round" />
      <path d="M72 58 Q78 64 84 60 M116 60 Q122 64 128 58 M73 84 Q79 90 85 86 M115 86 Q121 90 127 84" fill="none" stroke="#e0b878" strokeWidth="1.6" opacity="0.5" strokeLinecap="round" />
    </g>
  ) : null;
  // longLocks keeps the old call shape: Guardian/Ranger pass topY
  // only (endY = topY + 24 = 54); Spellweaver passes topY 22 AND
  // endY 54, so its locks hang to the pauldrons like the others.
  const longLocks = (topY = 30, endY = topY + 24) => longHair(topY, endY);
  // Short side locks (Bun / Topknot / ManBun / ShortBob): same anchored
  // shape, ending a little higher (y54) so they read as short, not long.
  const shortLocks = (
    <g>
      {sideLock(true, 52)}
      {sideLock(false, 52)}
    </g>
  );
  // ONE ponytail tail, on the right side only: thick (9-10 wide),
  // starting under the cap at (108,26), sweeping out to x121 and down
  // to y58 with a rounded end. Gem ties are SMALL (r3) so they read as
  // ties on the tail, not balls hiding it — the old r4.5-5 ties dwarfed
  // the thin tail and read as two blue earrings.
  const ponytailTail = (
    <g>
      <path d="M116 25 Q124 31 124 46 Q124 56 119 58 Q114 57 115 47 Q116 34 114 28 Z" fill={`url(#${id('hairGrad')})`} />
      <path d="M120 36 Q121 46 120 54" fill="none" stroke={HAIR_L} strokeWidth="2" opacity="0.7" strokeLinecap="round" />
      <circle cx="120" cy="34" r="3" fill={gem} stroke="#fff" strokeWidth="1.2" />
      <circle cx="120" cy="55" r="3" fill={gem} stroke="#fff" strokeWidth="1.2" />
    </g>
  );
  // ONE braid, on the right side only: a solid spine from the cap side
  // (y30) to the shoulder (y57), overlapping segment circles, and
  // SMALL gem ties (r3) at the top and the end. The old braid was
  // loose circles hidden behind two big gem ties, plus a stray thin
  // lock on the left that did not match — both are gone.
  const braid = (
    <g fill={`url(#${id('hairGrad')})`}>
      <path d="M117 32 Q121 44 118 57 L115 57 Q113 44 115 32 Z" />
      <circle cx="118" cy="37" r="3.8" />
      <circle cx="117" cy="43" r="3.8" />
      <circle cx="118" cy="50" r="3.8" />
      <circle cx="118" cy="56" r="3.5" />
      <path d="M114 41 L121 41 M114 48 L121 48 M114 55 L121 55" fill="none" stroke={HAIR_L} strokeWidth="1.6" opacity="0.8" strokeLinecap="round" />
      <circle cx="118" cy="58" r="3" fill={gem} stroke="#fff" strokeWidth="1.2" />
    </g>
  );
  // Curly: one connected cloud, not detached balls. Top circles overlap
  // the head by 3-4 units and each other; side curls overlap the face
  // side; bridge curls join the top to the lower curls, which rest ON
  // the pauldrons. The old side balls at (85,35)/(115,35) and chest
  // balls at (86,50)/(114,50) floated with visible gaps.
  const curlyTop = (
    <g fill={`url(#${id('hairGrad')})`}>
      <circle cx="90" cy="20" r="6" />
      <circle cx="100" cy="17" r="6.5" />
      <circle cx="110" cy="20" r="6" />
      <circle cx="84.5" cy="27" r="5" />
      <circle cx="115.5" cy="27" r="5" />
      <path d="M91 23 Q95 20 100 23 M104 23 Q109 20 113 23" fill="none" stroke={HAIR_L} strokeWidth="1.8" strokeLinecap="round" />
    </g>
  );
  const curlySides = (
    <g fill={`url(#${id('hairGrad')})`}>
      <circle cx="81.5" cy="36" r="5" />
      <circle cx="118.5" cy="36" r="5" />
      <circle cx="80.5" cy="44" r="4.5" />
      <circle cx="119.5" cy="44" r="4.5" />
      <circle cx="82" cy="52" r="4.5" />
      <circle cx="118" cy="52" r="4.5" />
    </g>
  );
  // A knot that sits INTO what is below it (cap top y13, hood top y15,
  // hat cone): centre y11, r7.5, so its bottom overlaps by ~4 units
  // instead of balancing on top like a pom-pom.
  const knot = (withGemBand: boolean) => (
    <g fill={`url(#${id('hairGrad')})`}>
      <circle cx="100" cy="11" r="7.5" />
      <path d="M94 8 Q100 5 106 8" fill="none" stroke={HAIR_L} strokeWidth="2" opacity="0.8" strokeLinecap="round" />
      {withGemBand && <path d="M93 14 Q100 11 107 14" fill="none" stroke={gem} strokeWidth="3" strokeLinecap="round" />}
    </g>
  );
  const buzzCap = (
    <g>
      <path d="M86 30 Q85 15 100 14 Q115 15 114 30 Q112 23 100 22 Q88 23 86 30 Z" fill={`url(#${id('hairGrad')})`} />
      <path d="M95 17 Q100 16 105 17" fill="none" stroke={HAIR_L} strokeWidth="2" opacity="0.8" strokeLinecap="round" />
    </g>
  );
  const hairArt = isFemale ? (
    <g>
      {hair === 'Curly' ? curlyTop : hairCap}
      {hair === 'Long' && <path d="M100 14.5 L100 18.5" stroke={SKIN} strokeWidth="1.2" strokeLinecap="round" />}
      {hair === 'Bun' && knot(false)}
      {hair === 'Topknot' && knot(true)}
    </g>
  ) : hair === 'Bald' ? (
    <g>
      <ellipse cx="97" cy="22" rx="5.5" ry="1.8" fill="#fff" opacity="0.25" />
    </g>
  ) : (
    <g>
      {/* Short / Long / ManBun share the new cap: sides end at the
          temples, brows stay visible. Buzz gets its own tighter cap —
          higher hairline, shorter sides — so it reads as a buzz cut
          next to Short instead of being identical to it. */}
      {hair === 'Curly' ? curlyTop : hair === 'Buzz' ? buzzCap : hairCap}
      {hair === 'Long' && <path d="M100 14.5 L100 18.5" stroke={SKIN} strokeWidth="1.2" strokeLinecap="round" />}
      {hair === 'ManBun' && knot(true)}
    </g>
  );

  // Hanging hair, drawn AFTER the pauldrons (in front of the armour),
  // so long hair falls over the shoulders like the reference sheets.
  const hangingHair = isFemale ? (
    <g>
      {hair === 'Long' && longLocks()}
      {hair === 'Ponytail' && ponytailTail}
      {hair === 'Bun' && shortLocks}
      {hair === 'Curly' && curlySides}
      {hair === 'Braided' && braid}
      {hair === 'ShortBob' && (<g>{sideLock(true, 48)}{sideLock(false, 48)}</g>)}
      {hair === 'Topknot' && shortLocks}
    </g>
  ) : (
    <g>
      {hair === 'Long' && longLocks()}
      {hair === 'Curly' && curlySides}
      {hair === 'ManBun' && shortLocks}
    </g>
  );

  // RANGER HAIR (Derek, Nov 23 6:44 PM: "Ranger needs touch ups:
  // eyebrows, hair"). Measured in the renders: the shared Long locks
  // are 18-wide brown curtains (x79-97 / 103-121, y29-58) covering
  // the cheeks and hanging to the chest, so the face is a narrow
  // pale oval squeezed between two brown slabs; the Ponytail gem
  // ties (r3 + white ring) read as a blue eyeball on the tail; the
  // Braid is a short brown stub on the shoulder; Curly sides are two
  // big brown pom-poms (r5.5 at cx86/114) sitting ON the jaw; and
  // the hood's inner opening (x90-110) pinches the face. Ranger-only
  // versions, all moved OUTWARD so the inner edge stays at x89/110,
  // clear of the face edge (x87/113): narrower locks, smaller gem
  // ties, smaller curls, and a wider hood opening (x88-112).
  // Male Long gets NO under-chin band here — the shared band merges
  // with the beard into a bib (see the Ranger beard below).
  // Round 2 (Dec 18): no front strands at all — backHair behind
  // the shoulders carries Ranger Long, face fully clear.
  const rangerLongLocks = null;
  const rangerSideLock = (left: boolean) => (
    <g fill={`url(#${id('hairGrad')})`}>
      {left ? (
        <path d="M85 31 Q78 38 78 48 Q79 53 85.5 52 Q86.5 44 86.5 36 Z" />
      ) : (
        <path d="M115 31 Q122 38 122 48 Q121 53 114.5 52 Q113.5 44 113.5 36 Z" />
      )}
    </g>
  );
  const rangerCurlySides = (
    <g fill={`url(#${id('hairGrad')})`}>
      <circle cx="82" cy="36" r="4.5" />
      <circle cx="118" cy="36" r="4.5" />
      <circle cx="81" cy="44" r="4" />
      <circle cx="119" cy="44" r="4" />
      <circle cx="83" cy="52" r="4" />
      <circle cx="117" cy="52" r="4" />
    </g>
  );
  const rangerPonytailTail = (
    <g>
      <path d="M116.5 25 Q122.5 31 122.5 46 Q122.5 56 118.5 58 Q114.5 57 115.5 47 Q115.5 34 114.5 28 Z" fill={`url(#${id('hairGrad')})`} />
      <path d="M119.5 36 Q120.5 46 119.5 54" fill="none" stroke={HAIR_L} strokeWidth="2" opacity="0.7" strokeLinecap="round" />
      <circle cx="119.5" cy="34" r="2" fill={gem} stroke="#fff" strokeWidth="0.8" />
      <circle cx="119.5" cy="55" r="2" fill={gem} stroke="#fff" strokeWidth="0.8" />
    </g>
  );
  const rangerBraid = (
    <g fill={`url(#${id('hairGrad')})`}>
      <path d="M117 32 Q121 44 119 58 L116 58 Q114 44 116 32 Z" />
      <circle cx="119" cy="37" r="3.2" />
      <circle cx="118" cy="43" r="3.2" />
      <circle cx="119" cy="50" r="3.2" />
      <circle cx="119" cy="56" r="3" />
      <path d="M116 41 L122 41 M116 48 L122 48 M116 55 L122 55" fill="none" stroke={HAIR_L} strokeWidth="1.6" opacity="0.8" strokeLinecap="round" />
      <circle cx="119" cy="59" r="2.5" fill={gem} stroke="#fff" strokeWidth="1" />
    </g>
  );
  // Ranger hair TOP (Derek, Nov 25 5:18 PM: "The hair on the ranger is
  // weird it doesn't change the top when I change the style"). The old
  // hoodHair drew ONE solid hood first and only side locks / curls /
  // braid / knot at the sides, never a hair top: Short, Buzz and Bald
  // shared the same top, and ShortBeard rendered identical to Bald
  // (verified by file hash in the baseline renders). Now every style
  // gets a distinct hair band peeking from under the hood, drawn AFTER
  // the hood so it sits in the opening: top y14 (1 unit above the
  // hood's top edge, a peek of hair), sides down to y30 where the side
  // locks start, bottom edge per style at y19-21, always above the
  // brows (y20-21.5, drawn later on top) with a skin gap. Bald gets
  // no band at all. Short and ShortBeard share the top by design —
  // the beard below is what tells them apart.
  const rangerTop = (
    <g>
      {hair === 'Bald' ? null : hair === 'Curly' ? (
        <g fill={`url(#${id('hairGrad')})`}>
          <circle cx="91" cy="18" r="4" />
          <circle cx="100" cy="16.5" r="4.5" />
          <circle cx="109" cy="18" r="4" />
          <circle cx="87" cy="22" r="3" />
          <circle cx="113" cy="22" r="3" />
        </g>
      ) : (
        <g>
          <path
            d={
              hair === 'Buzz'
                ? 'M88 30 Q86 17 100 16.5 Q114 17 112 30 Q110 22 100 21 Q90 22 88 30 Z'
                : hair === 'ShortBob'
                  ? 'M88 30 Q86 14 100 14 Q114 14 112 30 L112 20.5 L88 20.5 Z'
                  : hair === 'Ponytail'
                    ? 'M88 30 Q86 14 100 14 Q114 14 112 30 L112 21.5 Q100 19 88 17.5 Z'
                    : 'M88 30 Q86 14 100 14 Q114 14 112 30 Q110 21 100 20 Q90 21 88 30 Z'
            }
            fill={`url(#${id('hairGrad')})`}
          />
          {(hair === 'Short' || hair === 'ShortBeard' || hair === 'Bun' || hair === 'Topknot' || hair === 'ManBun') && (
            <path d="M94 17 Q100 15.5 106 17" fill="none" stroke={HAIR_L} strokeWidth="2" opacity="0.8" strokeLinecap="round" />
          )}
          {hair === 'Long' && <path d="M100 14.5 L100 19" stroke={SKIN} strokeWidth="1.2" strokeLinecap="round" />}
          {hair === 'Ponytail' && (
            <path d="M92 17 Q100 18.5 108 20.5" fill="none" stroke={HAIR_L} strokeWidth="2" opacity="0.8" strokeLinecap="round" />
          )}
          {hair === 'Braided' && (
            <g fill={`url(#${id('hairGrad')})`}>
              <circle cx="92" cy="15.5" r="2.5" />
              <circle cx="100" cy="14.5" r="2.5" />
              <circle cx="108" cy="15.5" r="2.5" />
              <path d="M90 15 L94 16 M98 14 L102 15 M106 16 L110 15" fill="none" stroke={HAIR_L} strokeWidth="1.4" opacity="0.8" strokeLinecap="round" />
            </g>
          )}
        </g>
      )}
    </g>
  );
  // Ranger hood: the hood frames the face, so only the bits that peek out
  // are drawn — side locks, a braid, a bob, curls, or a knot poking above
  // the hood, plus the hair top (rangerTop) peeking from under it.
  // Buzz / Short / Bald used to show nothing extra on top; Bald still
  // shows none, by design.
  const hoodHair = (
    <g>
      <path d="M85 46 Q80 15 100 15 Q120 15 115 46 L112 36 Q110 20 100 20 Q90 20 88 36 Z" fill={`url(#${id('capeGrad')})`} stroke={dark} strokeWidth="2.5" />
      <path d="M91 23 Q95 20 100 20" fill="none" stroke={light} strokeWidth="2" opacity="0.6" strokeLinecap="round" />
      {rangerTop}
      {isFemale && hair === 'Long' && rangerLongLocks}
      {isFemale && hair === 'Ponytail' && rangerPonytailTail}
      {isFemale && hair === 'Bun' && (
        <g>
          {knot(false)}
          {rangerSideLock(true)}
          {rangerSideLock(false)}
        </g>
      )}
      {isFemale && hair === 'Curly' && rangerCurlySides}
      {isFemale && hair === 'Braided' && rangerBraid}
      {isFemale && hair === 'ShortBob' && (<g>{rangerSideLock(true)}{rangerSideLock(false)}</g>)}
      {isFemale && hair === 'Topknot' && (
        <g>
          {knot(true)}
          {rangerSideLock(true)}
          {rangerSideLock(false)}
        </g>
      )}
      {!isFemale && hair === 'Curly' && rangerCurlySides}
      {!isFemale && hair === 'Long' && rangerLongLocks}
      {!isFemale && hair === 'ManBun' && (
        <g>
          {knot(true)}
          {rangerSideLock(true)}
          {rangerSideLock(false)}
        </g>
      )}
    </g>
  );

  // Spellweaver hair: the old code drew hairArt as null for this class,
  // so EVERY Spellweaver hairstyle rendered the same bald face under
  // the hat (Long, Braided and Bun shared one image hash). Hair is
  // drawn BEFORE the hat, so the locks start tucked under the brim
  // (topY 22, on the brim edge). The knot is NOT drawn here: a knot
  // behind the cone would only peek out as two bumps flanking it — it
  // is drawn after the hat instead (knotOnHat, below), perched on the
  // cone tip where it reads as one bun.
  const spellweaverHair = (
    <g>
      {hair === 'Long' && longLocks(22, 54)}
      {hair === 'Ponytail' && ponytailTail}
      {hair === 'Braided' && braid}
      {hair === 'Curly' && curlySides}
      {hair === 'ShortBob' && (
        <g>
          {sideLock(true, 48, 22)}
          {sideLock(false, 48, 22)}
        </g>
      )}
      {(hair === 'Bun' || hair === 'Topknot' || hair === 'ManBun') && (
        <g>
          {sideLock(true, 48, 22)}
          {sideLock(false, 48, 22)}
        </g>
      )}
    </g>
  );
  // Bun / Topknot / ManBun under a wizard hat: one knot perched on the
  // cone tip (drawn AFTER the hat), overlapping it by ~3.5 units.
  // Cone tip is at (101,-4), so the knot centre is (101,-6).
  const knotOnHat = (
    <g fill={`url(#${id('hairGrad')})`}>
      <circle cx="101" cy="-6" r="5.5" />
      <path d="M97 -8 Q101 -10 105 -8" fill="none" stroke={HAIR_L} strokeWidth="1.8" opacity="0.8" strokeLinecap="round" />
      {(hair === 'Topknot' || hair === 'ManBun') && <path d="M96 -3 Q101 -5 106 -3" fill="none" stroke={gem} strokeWidth="2.5" strokeLinecap="round" />}
    </g>
  );

  // --- Scene backgrounds: detailed flat cartoon scenes, one per class.
  // Detail stays BEHIND the figure and away from the face (the figure
  // occupies x70-150, y17-170 in the frame (after the +17 shift)
  // and is drawn on top, opaque). The
  // Spellweaver sky is steel blue #35567e, NOT navy, so the figure and
  // the light hat read against it — the navy-on-navy camouflage of v53
  // cannot happen.
  const sceneArt = (
    <>
      {scene === 'guardian' && (
        <g>
          {/* Distant hills + far towers (depth layer, premium pass) */}
          <path d="M0 92 Q40 62 84 84 Q128 58 200 88 L200 120 L0 120 Z" fill="#c9d6c2" opacity="0.65" />
          <rect x="44" y="66" width="16" height="34" fill="#aebcc9" opacity="0.7" />
          <rect x="140" y="62" width="16" height="38" fill="#aebcc9" opacity="0.7" />
          {/* Castle wall with crenellations and stone courses */}
          <rect x="6" y="88" width="188" height="80" fill="#b9c2cc" />
          {Array.from({ length: 12 }, (_, i) => (
            <rect key={i} x={6 + i * 16} y="80" width="10" height="8" fill="#b9c2cc" />
          ))}
          <path d="M6 104 L56 104 M144 104 L194 104 M6 124 L56 124 M144 124 L194 124 M6 144 L56 144 M144 144 L194 144" stroke="#8a9aa8" strokeWidth="1.5" opacity="0.5" />
          <path d="M30 88 L30 104 M50 124 L50 144 M150 124 L150 144 M170 88 L170 104" stroke="#8a9aa8" strokeWidth="1.2" opacity="0.4" />
          {/* Towers, left and right, with windows */}
          <rect x="12" y="60" width="30" height="108" fill="#9aa7b4" />
          {[12, 24, 36].map((x) => (
            <rect key={x} x={x} y="52" width="8" height="8" fill="#9aa7b4" />
          ))}
          <path d="M22 82 L30 82 L30 96 L22 96 Z" fill="#124571" />
          <path d="M22 82 Q26 76 30 82 Z" fill="#124571" />
          <rect x="158" y="60" width="30" height="108" fill="#9aa7b4" />
          {[158, 170, 182].map((x) => (
            <rect key={x} x={x} y="52" width="8" height="8" fill="#9aa7b4" />
          ))}
          <path d="M168 82 L176 82 L176 96 L168 96 Z" fill="#124571" />
          <path d="M168 82 Q172 76 176 82 Z" fill="#124571" />
          <rect x="34" y="60" width="8" height="108" fill="#000" opacity="0.12" />
          <rect x="180" y="60" width="8" height="108" fill="#000" opacity="0.12" />
          <rect x="0" y="76" width="200" height="14" fill="#fff" opacity="0.22" />
          {/* Banners with gem emblems, hanging from the wall */}
          <g>
            <path d="M56 88 L72 88 L72 112 L64 118 L56 112 Z" fill={main} stroke={dark} strokeWidth="1.5" />
            <polygon points="64,94 69,99 64,104 59,99" fill={gem} stroke="#fff" strokeWidth="1" />
            <path d="M128 88 L144 88 L144 112 L136 118 L128 112 Z" fill={main} stroke={dark} strokeWidth="1.5" />
            <polygon points="136,94 141,99 136,104 131,99" fill={gem} stroke="#fff" strokeWidth="1" />
          </g>
          {/* Grass, path, tufts, stones, flowers */}
          <rect x="0" y="168" width="200" height="32" fill="#6da344" />
          <ellipse cx="100" cy="188" rx="34" ry="9" fill="#d9c08a" opacity="0.85" />
          <path d="M18 172 L22 164 L26 172 Z M44 176 L48 168 L52 176 Z M158 174 L162 166 L166 174 Z M180 178 L184 170 L188 178 Z" fill="#4a8a3f" />
          <ellipse cx="34" cy="184" rx="5" ry="3" fill="#8a9aa8" />
          <ellipse cx="164" cy="186" rx="5" ry="3" fill="#8a9aa8" />
          <circle cx="54" cy="178" r="2.5" fill="#e88a7a" />
          <circle cx="146" cy="180" r="2.5" fill="#f2d878" />
          <circle cx="96" cy="176" r="2" fill="#fff" />
        </g>
      )}
      {(scene === 'ranger' || scene === 'forest') && (
        <g>
          {/* Far tree line + light rays (depth layer, premium pass) */}
          <path d="M0 150 L24 96 L48 150 L76 104 L104 150 L132 98 L160 150 L184 110 L200 150 L200 168 L0 168 Z" fill="#9fd3ae" opacity="0.55" />
          <path d="M150 30 L96 168 L118 168 L168 44 Z" fill="#fff8d6" opacity="0.22" />
          <path d="M178 34 L140 168 L154 168 L190 52 Z" fill="#fff8d6" opacity="0.16" />
          {/* Back trees, dark green */}
          <polygon points="8,168 28,66 48,168" fill="#1e7a46" />
          <polygon points="54,168 74,82 94,168" fill="#1e7a46" />
          <polygon points="140,168 160,74 180,168" fill="#1e7a46" />
          <polygon points="182,168 194,108 200,140 200,168" fill="#1e7a46" />
          {/* Mid trees, brighter green */}
          <polygon points="34,168 52,94 70,168" fill="#2a9e5f" />
          <polygon points="108,168 128,86 148,168" fill="#2a9e5f" />
          <polygon points="168,168 182,118 196,168" fill="#2a9e5f" />
          {/* Falling leaves */}
          <polygon points="60,58 64,62 60,66 56,62" fill="#2a9e5f" opacity="0.75" />
          <polygon points="92,38 96,42 92,46 88,42" fill="#1e7a46" opacity="0.75" />
          <polygon points="122,66 126,70 122,74 118,70" fill="#2a9e5f" opacity="0.75" />
          <polygon points="150,48 154,52 150,56 146,52" fill="#1e7a46" opacity="0.75" />
          <polygon points="40,92 44,96 40,100 36,96" fill="#2a9e5f" opacity="0.75" />
          <path d="M28 96 L28 150 M52 116 L52 156 M128 108 L128 156 M160 96 L160 150" stroke="#14532d" strokeWidth="3" opacity="0.5" strokeLinecap="round" />
          <path d="M24 84 L30 70 M48 104 L54 92 M124 98 L130 88 M156 86 L162 76" stroke="#b7e4c7" strokeWidth="2.4" opacity="0.55" strokeLinecap="round" />
          <rect x="0" y="86" width="200" height="16" fill="#fff" opacity="0.16" />
          {/* Front bushes */}
          <circle cx="18" cy="160" r="14" fill="#3a8a4f" />
          <circle cx="182" cy="162" r="12" fill="#3a8a4f" />
          <circle cx="30" cy="166" r="9" fill="#2a9e5f" />
          <circle cx="172" cy="168" r="8" fill="#2a9e5f" />
          {/* Grass, winding path, flowers */}
          <rect x="0" y="168" width="200" height="32" fill="#4a8a3f" />
          <path d="M92 200 Q96 184 104 168 L118 168 Q110 184 114 200 Z" fill="#d9c08a" opacity="0.85" />
          <path d="M14 174 L18 166 L22 174 Z M52 178 L56 170 L60 178 Z M150 176 L154 168 L158 176 Z M186 180 L190 172 L194 180 Z" fill="#2f6f2f" />
          <circle cx="38" cy="180" r="2.5" fill="#e88a7a" />
          <circle cx="70" cy="184" r="2" fill="#f2d878" />
          <circle cx="140" cy="148" r="2.5" fill="#fff" />
          <circle cx="166" cy="178" r="2" fill="#e88a7a" />
        </g>
      )}
      {scene === 'spellweaver' && (
        <g>
          {/* Moon with glow and craters, top right */}
          <circle cx="164" cy="30" r="20" fill="#f2e6b8" opacity="0.25" />
          <circle cx="164" cy="30" r="13" fill="#f2e6b8" />
          <circle cx="159" cy="26" r="2.5" fill="#d9c08a" />
          <circle cx="168" cy="34" r="2" fill="#d9c08a" />
          <circle cx="166" cy="24" r="1.5" fill="#d9c08a" />
          {/* Stars — kept out of the x85-125 / y15-45 box behind the face */}
          {[
            [24, 28], [52, 16], [76, 26], [140, 16], [186, 52],
            [34, 62], [64, 44], [148, 42], [180, 78], [20, 100],
            [150, 66], [60, 84], [186, 110], [14, 130], [130, 90],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 2.6 : 1.8} fill="#fff" opacity="0.9" />
          ))}
          <path d="M44 52 L44 60 M40 56 L48 56" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M178 90 L178 97 M174 93 L181 93" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
          {/* Mist bands */}
          <rect x="0" y="138" width="58" height="10" rx="5" fill="#fff" opacity="0.1" />
          <rect x="142" y="138" width="58" height="10" rx="5" fill="#fff" opacity="0.1" />
          <rect x="0" y="158" width="58" height="10" rx="5" fill="#fff" opacity="0.1" />
          <rect x="142" y="158" width="58" height="10" rx="5" fill="#fff" opacity="0.1" />
          {/* Distant peaks + hill (depth layer, premium pass) */}
          <path d="M0 168 L44 104 L84 150 L122 96 L162 146 L200 112 L200 168 Z" fill="#2c4d6e" opacity="0.75" />
          <path d="M36 118 L44 104 L52 118 L47 114 L44 120 L40 114 Z" fill="#dbe9f5" opacity="0.8" />
          <path d="M114 110 L122 96 L130 110 L125 106 L122 112 L118 106 Z" fill="#dbe9f5" opacity="0.8" />
          <rect x="0" y="104" width="200" height="18" fill="#cfe4ff" opacity="0.12" />
          {/* Pine silhouettes */}
          <polygon points="18,168 30,118 42,168" fill="#24455f" />
          <polygon points="158,168 170,126 182,168" fill="#24455f" />
          {/* Glowing runes on the ground */}
          <circle cx="28" cy="178" r="7" fill={GOLD} opacity="0.25" />
          <circle cx="28" cy="178" r="3" fill={GOLD} />
          <circle cx="28" cy="178" r="1" fill="#fff" />
          <circle cx="172" cy="180" r="7" fill={GOLD} opacity="0.25" />
          <circle cx="172" cy="180" r="3" fill={GOLD} />
          <circle cx="172" cy="180" r="1" fill="#fff" />
          <circle cx="58" cy="186" r="6" fill={GOLD} opacity="0.25" />
          <circle cx="58" cy="186" r="2.5" fill={GOLD} />
          {/* Ground */}
          <rect x="0" y="168" width="200" height="32" fill="#1e3a52" />
          <path d="M10 174 L14 166 L18 174 Z M44 178 L48 170 L52 178 Z M146 176 L150 168 L154 176 Z M186 178 L190 170 L194 178 Z" fill="#142c40" />
        </g>
      )}
      {scene === 'shores' && (
        <g>
          <circle cx="36" cy="28" r="13" fill="#f2d878" />
          <path d="M80 30 Q84 26 88 30 M96 22 Q100 18 104 22" fill="none" stroke="#5b6b7a" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="0" y="118" width="200" height="50" fill="#2f6fd0" opacity="0.55" />
          <path d="M0 128 Q25 122 50 128 M150 128 Q175 122 200 128" fill="none" stroke="#fff" strokeWidth="2" opacity="0.6" />
          <path d="M0 144 Q25 138 50 144 M150 144 Q175 138 200 144" fill="none" stroke="#fff" strokeWidth="2" opacity="0.4" />
          <rect x="0" y="168" width="200" height="32" fill="#e8d9a8" />
          <path d="M28 182 Q32 176 36 182" fill="none" stroke="#c9a227" strokeWidth="2" strokeLinecap="round" />
          <path d="M168 184 Q172 178 176 184" fill="none" stroke="#c9a227" strokeWidth="2" strokeLinecap="round" />
          <polygon points="60,182 62,187 67,187 63,190 65,195 60,192 55,195 57,190 53,187 58,187" fill="#e88a7a" />
          <circle cx="140" cy="180" r="2.5" fill="#c9a227" />
        </g>
      )}
      {scene === 'peaks' && (
        <g>
          <circle cx="166" cy="28" r="13" fill="#f2d878" />
          <ellipse cx="46" cy="38" rx="22" ry="8" fill="#fff" opacity="0.85" />
          <ellipse cx="70" cy="46" rx="18" ry="7" fill="#fff" opacity="0.7" />
          <polygon points="10,168 58,84 106,168" fill="#5b6b7a" />
          <polygon points="46,108 58,84 70,108 64,102 58,110 52,102" fill="#fff" />
          <polygon points="96,168 148,72 200,168" fill="#3a4a5a" />
          <polygon points="134,98 148,72 162,98 156,92 148,100 140,92" fill="#fff" />
          <polygon points="20,168 28,138 36,168" fill="#1e7a46" />
          <polygon points="164,168 172,140 180,168" fill="#1e7a46" />
          <rect x="0" y="168" width="200" height="32" fill="#dbe9f5" />
          <path d="M40 178 L44 172 L48 178 Z M150 180 L154 174 L158 180 Z" fill="#fff" />
        </g>
      )}
    </>
  );

  // Flat scene background colour (no gradient wash, like the reference sheets).
  // Spellweaver sky is STEEL BLUE, not navy — the navy robe and the light
  // hat must both read against it.
  // Premium pass (Dec 17, 2026): gradient skies + vignette + richer
  // shading throughout. Derek's rules kept: SVG only, no nose/ears/
  // sclera/blush, glow contextual only, staff non-demonic, hair and
  // face geometry untouched so alignment cannot drift.
  const skyStops: [string, string, string] =
    scene === 'spellweaver' ? ['#2c2450', '#1c1838', '#100c24']
    : scene === 'peaks' ? ['#ffffff', '#eef5fb', '#cfe2f2']
    : scene === 'shores' ? ['#ffffff', '#eef5fb', '#cfe8f2']
    : scene === 'ranger' || scene === 'forest' ? ['#1d3a2e', '#12291f', '#0a1a14']
    : ['#1b2f52', '#122544', '#0a1830'];

  return (
    <div className="guardian-wrap">
      <svg
        width={px}
        height={px}
        viewBox="10 0 180 180"
        role="img"
        aria-label={caption}
      >
        <defs>
          <clipPath id={id('frame')}>
            <rect x="10" y="0" width="180" height="180" rx="16" />
          </clipPath>
          {/* GLOW (Derek, Nov 23 2:55 PM: fix the glow — live Nov 23
              11:30 AM it was flat everywhere, no glow, no pulse.
              Diagnosis: the chest diamond was drawn BEFORE the chest
              plate, which painted over it; the orb glow disc was
              r9, only 0.5 units bigger than the orb, drawn FIRST so
              the shaft/fork/orb covered it; shield/sword/arrow
              "glows" were same-colour flat discs, no gradient, no
              lighter colour. These gradients are the real glow,
              copied from CompanionAvatar's radialGradient aura
              (stops 0.85 -> 0.35 -> 0): bright light centre fading
              to transparent, so the spill reads as light, not a
              solid disc. glowGem = the picked gem colour, glowTier
              = the equipped piece's tier colour. NO permanent halo
              / aura ring around the whole figure — glow stays
              per-gem, contextual, per Derek Nov 22. */}
          <radialGradient id={id('glowGem')} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={gemLight} stopOpacity="1" />
            <stop offset="35%" stopColor={gemLight} stopOpacity="0.8" />
            <stop offset="70%" stopColor={gem} stopOpacity="0.3" />
            <stop offset="100%" stopColor={gem} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={id('glowTier')} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={shade(weaponTier ?? gemLight, 80)} stopOpacity="1" />
            <stop offset="35%" stopColor={weaponTier ?? gem} stopOpacity="0.8" />
            <stop offset="70%" stopColor={weaponTier ?? gem} stopOpacity="0.3" />
            <stop offset="100%" stopColor={weaponTier ?? gem} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={id('skyGrad')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={skyStops[0]} />
            <stop offset="55%" stopColor={skyStops[1]} />
            <stop offset="100%" stopColor={skyStops[2]} />
          </linearGradient>
          <radialGradient id={id('vignette')} cx="50%" cy="42%" r="75%">
            <stop offset="62%" stopColor="#000" stopOpacity="0" />
            <stop offset="100%" stopColor="#0b2239" stopOpacity="0.28" />
          </radialGradient>
          <linearGradient id={id('steelGrad')} x1="0" y1="0" x2="1" y2="0.35">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="28%" stopColor="#dbe7f2" />
            <stop offset="52%" stopColor={STEEL} />
            <stop offset="78%" stopColor={STEEL_DARK} />
            <stop offset="100%" stopColor="#5b6b7a" />
          </linearGradient>
          <linearGradient id={id('goldGrad')} x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0%" stopColor="#fff3c4" />
            <stop offset="30%" stopColor="#f2d878" />
            <stop offset="58%" stopColor={GOLD} />
            <stop offset="100%" stopColor={GOLD_DARK} />
          </linearGradient>
          <linearGradient id={id('mainGrad')} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor={shade(main, 42)} />
            <stop offset="55%" stopColor={main} />
            <stop offset="100%" stopColor={shade(main, -38)} />
          </linearGradient>
          <linearGradient id={id('armGrad')} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor={shade(armMain, 78)} />
            <stop offset="55%" stopColor={shade(armMain, 34)} />
            <stop offset="100%" stopColor={shade(armMain, -18)} />
          </linearGradient>
          <linearGradient id={id('legGrad')} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor={shade(legMain, 34)} />
            <stop offset="60%" stopColor={legMain} />
            <stop offset="100%" stopColor={shade(legMain, -42)} />
          </linearGradient>
          <linearGradient id={id('capeGrad')} x1="0" y1="0" x2="1" y2="0.3">
            <stop offset="0%" stopColor={shade(capeMain, 52)} />
            <stop offset="38%" stopColor={capeMain} />
            <stop offset="72%" stopColor={shade(capeMain, -30)} />
            <stop offset="100%" stopColor={shade(capeMain, -62)} />
          </linearGradient>
          <radialGradient id={id('skinGrad')} cx="42%" cy="36%" r="78%">
            <stop offset="0%" stopColor={shade(SKIN, 22)} />
            <stop offset="70%" stopColor={SKIN} />
            <stop offset="100%" stopColor={shade(SKIN, -26)} />
          </radialGradient>
          <linearGradient id={id('hairGrad')} x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0%" stopColor="#8a6238" />
            <stop offset="55%" stopColor={HAIR_C} />
            <stop offset="100%" stopColor="#3c2410" />
          </linearGradient>
          <linearGradient id={id('beardGrad')} x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0%" stopColor="#5b3a1e" />
            <stop offset="100%" stopColor="#2e1a08" />
          </linearGradient>
          <linearGradient id={id('tierGrad')} x1="0" y1="0" x2="1" y2="0.35">
            <stop offset="0%" stopColor={shade(equipTier ?? STEEL, 95)} />
            <stop offset="30%" stopColor={shade(equipTier ?? STEEL, 45)} />
            <stop offset="58%" stopColor={equipTier ?? STEEL} />
            <stop offset="100%" stopColor={shade(equipTier ?? STEEL, -62)} />
          </linearGradient>
          <radialGradient id={id('gemGrad')} cx="38%" cy="32%" r="80%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="35%" stopColor={gemLight} />
            <stop offset="100%" stopColor={gem} />
          </radialGradient>
          <linearGradient id={id('hatGrad')} x1="0" y1="0" x2="0.7" y2="1">
            <stop offset="0%" stopColor={shade(main, 128)} />
            <stop offset="60%" stopColor={shade(main, 92)} />
            <stop offset="100%" stopColor={shade(main, 48)} />
          </linearGradient>
          {/* Wing gradients (Dec 18, 2026 earnable wing types) */}
          <linearGradient id={id('wingDragon')} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7a2e35" />
            <stop offset="55%" stopColor="#a83232" />
            <stop offset="100%" stopColor="#4a1620" />
          </linearGradient>
          <linearGradient id={id('wingPhoenix')} x1="1" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#c22747" />
            <stop offset="52%" stopColor="#e86a1e" />
            <stop offset="100%" stopColor="#f7cf6b" />
          </linearGradient>
          <linearGradient id={id('wingFairy')} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c4a5f5" stopOpacity="0.85" />
            <stop offset="55%" stopColor="#8db4f2" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#f7b8d0" stopOpacity="0.7" />
          </linearGradient>
          <linearGradient id={id('wingShadow')} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3a2a52" />
            <stop offset="60%" stopColor="#1c1428" />
            <stop offset="100%" stopColor="#0b0812" />
          </linearGradient>
          <linearGradient id={id('wingCrystal')} x1="1" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#8a6d00" />
            <stop offset="45%" stopColor="#f2d878" />
            <stop offset="75%" stopColor="#fff3c4" />
            <stop offset="100%" stopColor="#9fc8e8" />
          </linearGradient>
        </defs>

        {/* Flat background scene, clipped to the rounded frame */}
        <g clipPath={`url(#${id('frame')})`}>
          {/* Solid sky under the gradient: if the gradient ever fails
              to resolve in a phone browser, the scene stays its sky
              colour instead of falling back to black (Dec 17, 2026
              fresh-account phone check read solid black). */}
          <rect x="0" y="0" width="200" height="200" fill={skyStops[1]} />
          <rect x="0" y="0" width="200" height="200" fill={`url(#${id('skyGrad')})`} />
          <g className="guardian-parallax-far" opacity={scene === 'shores' || scene === 'peaks' ? 1 : 0.5}>{sceneArt}</g>
          {/* V3 halo: gold ring + drifting gold dust on deep navy */}
          <circle cx="100" cy="94" r="80" fill="none" stroke={GOLD} strokeWidth="1.6" opacity="0.55" />
          <circle cx="100" cy="94" r="74" fill="none" stroke={GOLD} strokeWidth="0.9" opacity="0.3" />
          <g fill="#f2d878">
            {[[34,44,1.6],[52,24,1.2],[150,30,1.5],[168,58,1.2],[30,96,1.3],[172,108,1.5],[44,146,1.2],[160,150,1.3],[70,16,1.1],[132,14,1.2]].map(([x,y,r],i)=>(
              <circle key={i} cx={x} cy={y} r={r} opacity="0.75" />
            ))}
          </g>
          <g className="guardian-parallax-near" opacity="0.5">
            <path d="M0 200 L0 186 Q30 178 55 188 Q85 196 115 187 Q150 177 200 188 L200 200 Z" fill="#0b2239" opacity="0.35" />
          </g>
        </g>
        {/* fillOpacity caps the damage if the vignette gradient fails
            to resolve: a light wash, never a solid black cover. */}
        <rect x="0" y="0" width="200" height="200" fill={`url(#${id('vignette')})`} fillOpacity="0.35" pointerEvents="none" />
        {/* Gold frame with inner shadow line (premium pass) */}
        <rect x="14.5" y="4.5" width="171" height="171" rx="13" fill="none" stroke="#0b2239" strokeWidth="2" opacity="0.18" />
        <rect x="11.5" y="1.5" width="177" height="177" rx="15" fill="none" stroke={`url(#${id('goldGrad')})`} strokeWidth="3.5" opacity="0.95" />
        {/* Ground shadow */}
        <ellipse cx="100" cy="173" rx={g.classId === 'Guardian' ? 66 : 54} ry="9" fill="#0b2239" opacity="0.16" />
        <ellipse className="guardian-shadow" cx="100" cy="172" rx={g.classId === 'Guardian' ? 50 : 40} ry="6.5" fill="#0b2239" opacity="0.32" />

        {/* Compact figure: the whole figure is shifted down 17 in the
            frame by this plain wrapper <g> (no CSS class — the
            .guardian-bob CSS animation animates transform, so an
            attribute transform ON that group would be overridden
            live). Figure now spans y~30 (hair top) to y~170 (boots),
            ~139 units tall, centred with breathing room above and
            below instead of filling the whole card. */}
        <g transform="translate(0 13)"><g transform="translate(100 156) scale(0.94 1.09) translate(-100 -156)">
        <g className={`guardian-bob puppet-figure puppet-fig-${resolvedAction}`}>
          {/* Heroic aura/particles (Dec 18): subtle at low level,
              stronger with level; gold at 10+. Contextual glow,
              reduced-motion disables via CSS. */}
          {level >= 3 && (
            <ellipse className="guardian-aura" cx="100" cy="92" rx={level >= 10 ? 62 : level >= 6 ? 54 : 46} ry={level >= 10 ? 72 : 64} fill={`url(#${id('glowGem')})`} opacity={level >= 10 ? 0.55 : level >= 6 ? 0.42 : 0.3} />
          )}
          {level >= 4 && (
            <g fill={level >= 10 ? '#f2d878' : gemLight}>
              {[[52,60,2.2,0],[148,52,1.8,0.7],[44,104,1.6,1.3],[156,112,2.2,0.4],[66,34,1.5,1.8],[136,30,1.7,1.0]].slice(0, level >= 8 ? 6 : level >= 6 ? 4 : 3).map(([x,y,r,d],i)=>(
                <circle key={i} className="guardian-particle" cx={x} cy={y} r={r} style={{ animationDelay: `${d}s` }} />
              ))}
            </g>
          )}
          {/* Cape with folds, flat, behind the body. Outlined in the
              darker cape colour, so it reads against the tunic instead
              of vanishing into it (same colour, no edge). */}
          {g.cape && (
            <g className="guardian-cape">
              {/* Premium cape (Dec 17): flowing shape flaring past the
                  shoulders to a waved hem behind the legs, fold shading
                  light/dark, gold hem line. Colored by capeColor. */}
              <path d="M100 44 Q126 48 134 68 Q142 98 134 130 Q122 142 110 135 Q100 144 90 135 Q78 142 66 130 Q58 98 66 68 Q74 48 100 44 Z" fill={`url(#${id('capeGrad')})`} stroke={capeDark} strokeWidth="2.5" />
              {/* Legs fix (Derek, Dec 18: lines over the legs): fold
                  shading, fold lines and the gold hem stay BESIDE the
                  legs (x<86 / x>114) and never cross the leg gap, so
                  no decorative line reads across legs or boots. Light
                  folds left, shadow folds right (premium pass 2). */}
              <path d="M82 58 Q76 92 79 122 Q83 128 86 124 Q81 92 86 60 Z" fill="#fff" opacity="0.16" />
              <path d="M118 58 Q124 92 121 122 Q117 128 114 124 Q119 92 114 60 Z" fill="#000" opacity="0.2" />
              <path d="M76 64 Q71 94 74 120 M124 64 Q129 94 126 120" fill="none" stroke={capeDark} strokeWidth="1.8" opacity="0.4" strokeLinecap="round" />
              <path d="M80 62 Q76 92 78 118 M120 62 Q124 92 122 118" fill="none" stroke="#fff" strokeWidth="1.4" opacity="0.22" strokeLinecap="round" />
              <path d="M68 126 Q76 136 85 132 M115 132 Q124 136 132 126" fill="none" stroke={GOLD} strokeWidth="2.5" opacity="0.9" strokeLinecap="round" />
              {/* V3 cape embroidery: diamond row + filigree scrolls on
                  the side hems only, never crossing the legs. */}
              <g fill={GOLD} opacity="0.95">
                <polygon points="72,116 75,120 72,124 69,120" />
                <polygon points="79,122 82,126 79,130 76,126" />
                <polygon points="128,116 131,120 128,124 125,120" />
                <polygon points="121,122 124,126 121,130 118,126" />
              </g>
              <path d="M70 104 q5 -4 8 0 q-3 4 -6 1 M130 104 q-5 -4 -8 0 q3 4 6 1" fill="none" stroke={GOLD} strokeWidth="1.7" opacity="0.85" strokeLinecap="round" />
            </g>
          )}
          {/* Earnable wings (Dec 18, 2026): six types behind the
              figure, mirrored, flutter via .guardian-wings CSS
              (reduced motion disables). Feathered is the Level 8
              default; the rest are earned picks from Customize. */}
          {/* Class back items (Dec 18, 2026): Guardian banner and
              Ranger hawk behind/beside the figure, same milestone
              ladder as Spellweaver wings. Nothing crosses the face
              or legs; sway/bob CSS, reduced motion disables. */}
          {backSlot && g.classId === 'Guardian' && (() => {
            const bp = bannerPalette[backSlot];
            return (
              <g className="guardian-banner"><g transform="translate(-13 0)">
                {bp.glow && <ellipse cx="50" cy="62" rx="30" ry="42" fill={`url(#${id('glowGem')})`} opacity="0.45" />}
                <line x1="66" y1="16" x2="66" y2="128" stroke="#5b3a1e" strokeWidth="4" strokeLinecap="round" />
                <line x1="66" y1="16" x2="66" y2="128" stroke="#8a6238" strokeWidth="1.6" strokeLinecap="round" />
                <circle cx="66" cy="13" r={backSlot === 'level12' ? 6 : 4.5} fill={bp.trim} stroke={bp.dark} strokeWidth="1.6" />
                <line x1="34" y1="24" x2="68" y2="24" stroke="#5b3a1e" strokeWidth="3.4" strokeLinecap="round" />
                <path d="M38 27 L62 27 L62 92 L50 82 L38 92 Z" fill={bp.cloth} stroke={bp.dark} strokeWidth="2.2" strokeLinejoin="round" />
                <path d="M38 27 L46 27 L46 86 L38 92 Z" fill="#fff" opacity="0.16" />
                <path d="M55 27 L62 27 L62 92 L55 86 Z" fill="#000" opacity="0.16" />
                <path d="M41 31 L59 31 L59 86 L50 78 L41 86 Z" fill="none" stroke={bp.trim} strokeWidth="2" strokeLinejoin="round" opacity="0.95" />
                {backSlot === 'balance' ? (
                  <path d="M50 42 Q60 52 50 66 Q40 52 50 42 Z M50 48 L50 62" fill={bp.emblem} stroke={bp.dark} strokeWidth="1.4" />
                ) : backSlot === 'boss' ? (
                  <path d="M57 42 A13 13 0 1 0 57 68 A10 10 0 1 1 57 42 Z" fill={bp.emblem} />
                ) : backSlot === 'streak' || backSlot === 'level12' ? (
                  <g stroke={bp.emblem} strokeWidth="2.4" strokeLinecap="round">
                    <circle cx="50" cy="55" r="8" fill={bp.emblem} stroke="none" />
                    <path d="M50 40 L50 44 M50 66 L50 70 M35 55 L39 55 M61 55 L65 55 M40 45 L43 48 M57 62 L60 65 M60 45 L57 48 M43 62 L40 65" />
                  </g>
                ) : (
                  <path d="M50 40 L58 46 L58 60 Q58 69 50 73 Q42 69 42 60 L42 46 Z" fill={bp.emblem} stroke={bp.dark} strokeWidth="1.6" strokeLinejoin="round" />
                )}
                {(backSlot === 'phase3' || backSlot === 'streak' || backSlot === 'level12') && (
                  <path d="M39 90 L39 97 M46 93 L46 100 M54 93 L54 100 M61 90 L61 97" stroke={bp.trim} strokeWidth="2.2" strokeLinecap="round" />
                )}
                {backSlot === 'level12' && <path d="M32 36 L32 44 M28 40 L36 40 M64 74 L64 81 M60.5 77.5 L67.5 77.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" />}
              </g></g>
            );
          })()}
          {backSlot && g.classId === 'Ranger' && (() => {
            const hp = hawkPalette[backSlot];
            // QA Dec 20: old hawk was a big front-facing owl (two eyes,
            // spread wings) clipping the card edge. Now a smaller
            // profile hawk perched beside the shoulder: hooked beak,
            // brow ridge, one eye, folded wing, barred tail.
            return (
              <g className="guardian-hawk"><g transform={`translate(42 44) scale(${hp.scale}) translate(-50 -44)`}>
                {hp.glow && <ellipse cx="50" cy="46" rx="30" ry="24" fill={`url(#${id('glowGem')})`} opacity="0.4" />}
                <path d="M44 56 L36 76 L44 72 L48 78 L52 70 L58 74 L54 54 Z" fill={hp.wing} stroke={hp.accent} strokeWidth="1.5" strokeLinejoin="round" />
                <path d="M41 64 L55 62 M40 70 L54 68" stroke={hp.accent} strokeWidth="1.4" opacity="0.6" strokeLinecap="round" />
                <path d="M38 38 Q34 56 44 64 Q56 68 62 56 Q64 42 54 34 Q44 30 38 38 Z" fill={hp.body} stroke={hp.accent} strokeWidth="1.7" strokeLinejoin="round" />
                <path d="M42 40 Q38 54 46 62 Q54 60 56 48 Q50 40 42 40 Z" fill={hp.wing} stroke={hp.accent} strokeWidth="1.4" strokeLinejoin="round" />
                <path d="M44 46 Q48 52 46 58 M50 44 Q53 50 51 57" fill="none" stroke={hp.accent} strokeWidth="1.4" opacity="0.65" strokeLinecap="round" />
                <circle cx="56" cy="32" r="9.5" fill={hp.head} stroke={hp.accent} strokeWidth="1.7" />
                <path d="M48 27 Q56 21 64 26 Q58 25 54 28 Q50 29 48 27 Z" fill={hp.wing} />
                <path d="M50 30 Q56 27 62 30" fill="none" stroke={hp.accent} strokeWidth="2.2" strokeLinecap="round" />
                <circle cx="58" cy="32.5" r="2" fill="#14100a" />
                <circle cx="58.7" cy="31.8" r="0.7" fill="#fff" />
                <path d="M64 31 Q72 33 70 39 Q68 44 63 42 Q66 38 63 35 Z" fill="#e8a91c" stroke="#8a5c00" strokeWidth="1.2" strokeLinejoin="round" />
                <path d="M46 65 L44 71 M54 65 L55 71" stroke="#e8a91c" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M40 72 Q44 70 48 72 M51 72 Q55 70 59 72" fill="none" stroke="#8a5c00" strokeWidth="1.6" strokeLinecap="round" />
                {(backSlot === 'streak' || backSlot === 'level12') && <path d="M28 22 L28 29 M24.5 25.5 L31.5 25.5 M72 18 L72 25 M68.5 21.5 L75.5 21.5" stroke="#f2d878" strokeWidth="2" strokeLinecap="round" />}
              </g></g>
            );
          })()}
          {showWings && (
            <g className="guardian-wings" opacity="0.97"><g transform="translate(100 78) scale(1.14) translate(-100 -82)">
              {wingType === 'crystal' && (
                <ellipse cx="100" cy="72" rx="66" ry="46" fill={`url(#${id('glowGem')})`} opacity="0.5" />
              )}
              {[-1, 1].map((dir) => (
                <g key={dir} transform={`translate(100 0) scale(${dir} 1) translate(-100 0)`}>
                  {wingType === 'feathered' && (
                    <>
                      <path d="M84 60 Q62 34 46 34 Q56 48 57 60 Q47 56 41 64 Q54 72 58 84 Q48 84 44 94 Q64 106 82 100 Q90 80 84 60 Z" fill="#ffffff" stroke={shade(main, -10)} strokeWidth="2" strokeLinejoin="round" opacity="0.97" />
                      <path d="M82 66 Q66 46 54 44 Q62 56 63 68 Q55 66 50 73 Q62 80 66 92 Q57 92 53 100 Q70 106 82 100 Q86 82 82 66 Z" fill={gemLight} opacity="0.45" />
                      <path d="M80 72 Q66 82 58 98 M78 66 Q62 70 52 80" fill="none" stroke={shade(main, 30)} strokeWidth="1.6" opacity="0.55" strokeLinecap="round" />
                    </>
                  )}
                  {wingType === 'dragon' && (
                    <>
                      <path d="M86 58 Q70 34 44 30 Q54 44 52 58 Q44 54 38 62 Q50 70 52 84 Q44 84 40 94 Q62 108 84 102 Q92 78 86 58 Z" fill={`url(#${id('wingDragon')})`} stroke="#2e0d14" strokeWidth="2.2" strokeLinejoin="round" />
                      <path d="M84 62 Q68 44 50 38 M83 74 Q64 66 46 66 M82 88 Q64 90 48 94" fill="none" stroke="#2e0d14" strokeWidth="2" opacity="0.65" strokeLinecap="round" />
                      <path d="M86 58 Q70 34 44 30" fill="none" stroke="#e8d9b0" strokeWidth="3" strokeLinecap="round" />
                      <path d="M44 30 L36 24 L42 36 Z" fill="#e8d9b0" stroke="#8a6d3a" strokeWidth="1.4" strokeLinejoin="round" />
                      <path d="M52 58 L44 52 L48 64 Z M52 84 L43 80 L47 92 Z" fill="#e8d9b0" opacity="0.9" />
                    </>
                  )}
                  {wingType === 'phoenix' && (
                    <>
                      <path d="M85 62 Q66 30 42 26 Q54 42 54 56 Q44 48 36 56 Q50 66 53 80 Q43 78 38 90 Q60 108 83 102 Q91 80 85 62 Z" fill={`url(#${id('wingPhoenix')})`} stroke="#7a1e10" strokeWidth="2" strokeLinejoin="round" />
                      <path d="M83 68 Q68 44 52 38 Q60 52 60 66 Q52 60 46 67 Q58 76 61 88 Q53 88 49 97 Q66 104 82 100 Q87 82 83 68 Z" fill="#f2a03c" opacity="0.75" />
                      <path d="M81 74 Q68 56 58 50 Q64 64 65 78 Q59 74 55 80 Q65 88 68 96 Q74 100 81 98 Q85 84 81 74 Z" fill="#f7cf6b" opacity="0.9" />
                      <circle cx="48" cy="42" r="2.4" fill="#f7cf6b" />
                      <circle cx="40" cy="72" r="1.9" fill="#e86a1e" />
                    </>
                  )}
                  {wingType === 'fairy' && (
                    <>
                      <ellipse cx="62" cy="52" rx="27" ry="15" transform="rotate(-32 62 52)" fill={`url(#${id('wingFairy')})`} stroke="#8b5cf6" strokeWidth="1.8" opacity="0.9" />
                      <ellipse cx="64" cy="86" rx="22" ry="12" transform="rotate(28 64 86)" fill={`url(#${id('wingFairy')})`} stroke="#c94f7c" strokeWidth="1.8" opacity="0.85" />
                      <path d="M84 62 Q66 50 46 42 M84 70 Q64 84 50 94" fill="none" stroke="#ffffff" strokeWidth="1.6" opacity="0.8" strokeLinecap="round" />
                      <path d="M52 34 L52 42 M48 38 L56 38 M42 78 L42 85 M38.5 81.5 L45.5 81.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
                      <circle cx="66" cy="44" r="2.2" fill="#fff" opacity="0.9" />
                      <circle cx="56" cy="92" r="1.8" fill="#f7b8d0" />
                    </>
                  )}
                  {wingType === 'shadow' && (
                    <>
                      <path d="M86 60 Q68 32 42 34 Q54 46 52 58 Q42 52 35 62 Q49 70 52 84 Q42 84 37 96 Q60 110 84 103 Q92 79 86 60 Z" fill={`url(#${id('wingShadow')})`} stroke="#5b3a8a" strokeWidth="2" strokeLinejoin="round" opacity="0.96" />
                      <path d="M83 68 Q68 48 54 44 Q61 57 60 70 Q52 65 46 72 Q58 80 61 92 Q53 93 49 101 Q67 106 82 101 Q87 83 83 68 Z" fill="#2c1e44" opacity="0.85" />
                      <path d="M80 72 Q66 84 57 99 M78 65 Q61 68 50 78" fill="none" stroke="#8b5cf6" strokeWidth="1.7" opacity="0.7" strokeLinecap="round" />
                      <circle cx="48" cy="50" r="2" fill="#c4a5f5" opacity="0.9" />
                      <circle cx="42" cy="84" r="1.6" fill="#8b5cf6" opacity="0.8" />
                    </>
                  )}
                  {wingType === 'crystal' && (
                    <>
                      <path d="M86 58 Q64 28 40 30 Q52 44 52 58 Q42 52 36 62 Q50 70 53 84 Q43 84 39 95 Q62 110 84 102 Q92 78 86 58 Z" fill={`url(#${id('wingCrystal')})`} stroke="#8a6d00" strokeWidth="2" strokeLinejoin="round" />
                      <path d="M83 66 Q68 44 52 42 Q60 54 60 67 Q52 62 47 69 Q58 77 61 89 Q53 89 50 98 Q67 105 82 100 Q87 82 83 66 Z" fill="#fff3c4" opacity="0.85" />
                      <path d="M80 72 Q66 82 58 98 M78 64 Q62 66 51 76" fill="none" stroke="#c9a227" strokeWidth="1.8" opacity="0.8" strokeLinecap="round" />
                      <path d="M48 34 L48 43 M43.5 38.5 L52.5 38.5 M40 92 L40 100 M36 96 L44 96" stroke="#f2d878" strokeWidth="2" strokeLinecap="round" />
                    </>
                  )}
                </g>
              ))}
            </g></g>
          )}
          {/* Long hair mass behind the shoulders (Dec 18 redesign):
              after cape/wings, before torso/arms/pauldrons. */}
          {backHair}
          {/* Ranger quiver, worn on the back: peeks over the left shoulder
              with arrows sticking up, strap diagonal across the chest. */}
          {g.classId === 'Ranger' && (
            <g transform="translate(0 -8)">
              <g transform="rotate(-18 76 72)">
                <rect x="69" y="58" width="14" height="32" rx="7" fill={WOOD} stroke={WOOD_DARK} strokeWidth="1.5" />
                <path d="M72 62 L72 86 M79 62 L79 86" stroke={WOOD_DARK} strokeWidth="1.5" opacity="0.6" />
              </g>
              <line x1="72" y1="60" x2="68" y2="48" stroke="#e8e2d4" strokeWidth="2" strokeLinecap="round" />
              <line x1="77" y1="58" x2="76" y2="46" stroke="#e8e2d4" strokeWidth="2" strokeLinecap="round" />
              <line x1="82" y1="60" x2="84" y2="48" stroke="#e8e2d4" strokeWidth="2" strokeLinecap="round" />
              <polygon points="68,48 64,52 70,53" fill={STEEL_DARK} />
              <polygon points="76,46 72,50 78,51" fill={STEEL_DARK} />
              <polygon points="84,48 80,52 86,53" fill={STEEL_DARK} />
            </g>
          )}
          {/* Arms are drawn AFTER the torso (see below, before the
              pauldrons), so they are VISIBLE from shoulder to hand.
              The old arms were drawn here, before the torso, and the
              torso covered them — only the hands showed, floating at
              the waist, which is what Derek's screenshot shows. */}
          {/* Body: flat tunic in the main colour, one light strip on the
              left, one dark strip on the right (reference image 2 shading).
              Top edge (y46) sits under the collar (y41.5-50), which
              bridges chin to torso, so the neck never shows a gap. */}
          {/* Rim light (premium pass 2): warm edge left, cool edge
              right, beside the figure only. */}
          <path d="M70 62 Q63 96 69 126" fill="none" stroke="#ffe9b0" strokeWidth="2.4" opacity="0.5" strokeLinecap="round" />
          <path d="M130 62 Q137 96 131 126" fill="none" stroke="#cfe4ff" strokeWidth="2.4" opacity="0.45" strokeLinecap="round" />
          <path d={torsoD} fill={`url(#${id('mainGrad')})`} stroke={dark} strokeWidth="2.5" />
          <path d="M88 62 Q86 76 88 90 Q93 92 95 90 Q91 76 93 64 Z" fill="#fff" opacity="0.22" />
          <path d="M112 62 Q114 76 112 90 Q107 92 105 90 Q109 76 107 64 Z" fill="#000" opacity="0.14" />
          {/* Belt: drawn AFTER the legs and the Spellweaver robe (see
              below), so it sits ON TOP of them at the waist — the legs
              used to be drawn after the belt and covered its bottom
              3 units, so the legs read as being over the belt
              (Derek, Nov 23 1:12 PM). */}
          {/* Glowing gem on chest: MOVED (GLOW FIX, Derek Nov 23
              2:55 PM) — this diamond used to be drawn here, BEFORE
              the legs/neck/arms, and the Guardian chest plate
              (opacity 0.95, drawn ~200 lines later) painted straight
              over it, so live there was no diamond at all, only the
              plate's tiny r4 circle with no glow. The gem now lives
              after the chest plate (see below): a glow disc + gem
              for Guardian, and the diamond + glow for Ranger /
              Spellweaver, whose torso has no plate to cover it. */}
          {/* Legs, with a shade strip and a knee band each, so they read
              as armoured legs, not plain sticks (Derek's screenshot:
              long plain red rectangles, no knees, no shading). */}
          {/* POSE: Ranger legs widen 1.12x about centre 100, Spellweaver
              1; Guardian legs are ANGLED trapezoids (see legSpread
              comment above), not scaled — y untouched, feet stay on
              the ground, belt (drawn after, not in this group) still
              covers the leg tops. */}
          <g transform={legSpread !== 1 ? `translate(100 0) scale(${legSpread} 1) translate(-100 0)` : undefined}>
          {g.classId === 'Guardian' ? (
            <>
              <path d={isFemale ? 'M89 94 L79 142 L89 142 L95 94 Z' : 'M87 94 L77 142 L88 142 L97 94 Z'} fill={`url(#${id('legGrad')})`} stroke={legDark} strokeWidth="1.5" />
              <path d={isFemale ? 'M105 94 L111 142 L121 142 L111 94 Z' : 'M103 94 L112 142 L123 142 L113 94 Z'} fill={`url(#${id('legGrad')})`} stroke={legDark} strokeWidth="1.5" />
              <path d={isFemale ? 'M92 96 L84 140 L87 140 L95 96 Z' : 'M91 96 L82 140 L85 140 L94 96 Z'} fill="#000" opacity="0.14" />
              <path d={isFemale ? 'M108 96 L116 140 L113 140 L105 96 Z' : 'M109 96 L117 140 L114 140 L106 96 Z'} fill="#000" opacity="0.14" />
              <path d={isFemale ? 'M84 120 L91 120 M109 120 L116 120' : 'M82 120 L92 120 M108 120 L118 120'} fill="none" stroke={legDark} strokeWidth="2.5" opacity="0.85" strokeLinecap="round" />
              <ellipse cx={isFemale ? 84 : 82.5} cy="148" rx="10" ry="4.5" fill={BOOT} transform={`rotate(-10 ${isFemale ? 84 : 82.5} 148)`} />
              <ellipse cx={isFemale ? 116 : 117.5} cy="148" rx="10" ry="4.5" fill={BOOT} transform={`rotate(10 ${isFemale ? 116 : 117.5} 148)`} />
              <g transform={`rotate(-10 ${isFemale ? 84 : 82.5} 148)`}>
                <path d={`M${(isFemale ? 84 : 82.5) - 8} 145 L${(isFemale ? 84 : 82.5) + 8} 145`} stroke="#d9a441" strokeWidth="3" opacity="1" />
                <path d={`M${(isFemale ? 84 : 82.5) - 8} 150 L${(isFemale ? 84 : 82.5) + 8} 150`} stroke="#d9a441" strokeWidth="2.5" opacity="0.9" />
              </g>
              <g transform={`rotate(10 ${isFemale ? 116 : 117.5} 148)`}>
                <path d={`M${(isFemale ? 116 : 117.5) - 8} 145 L${(isFemale ? 116 : 117.5) + 8} 145`} stroke="#d9a441" strokeWidth="3" opacity="1" />
                <path d={`M${(isFemale ? 116 : 117.5) - 8} 150 L${(isFemale ? 116 : 117.5) + 8} 150`} stroke="#d9a441" strokeWidth="2.5" opacity="0.9" />
              </g>
            </>
          ) : (
            <>
          <path d={isFemale ? 'M89 94 L88 142 L95 142 L95 94 Z' : 'M87 94 L86 142 L97 142 L97 94 Z'} fill={`url(#${id('legGrad')})`} stroke={legDark} strokeWidth="1.5" />
          <path d={isFemale ? 'M105 94 L105 142 L112 142 L111 94 Z' : 'M103 94 L103 142 L114 142 L113 94 Z'} fill={`url(#${id('legGrad')})`} stroke={legDark} strokeWidth="1.5" />
          <rect x={isFemale ? 92 : 94} y="96" width="3" height="44" fill="#000" opacity="0.14" />
          <rect x={isFemale ? 109 : 111} y="96" width="3" height="44" fill="#000" opacity="0.14" />
          <path d={isFemale ? 'M88.5 120 L95 120 M105 120 L111.5 120' : 'M86.5 120 L97 120 M103 120 L113.5 120'} fill="none" stroke={legDark} strokeWidth="2.5" opacity="0.85" strokeLinecap="round" />
          {/* RANGER BOOTS (Derek, Nov 23 6:44 PM: "the feet look
              weird"): the shared boots are flat brown ellipses
              (rx10, ry4.5) with TWO thick gold straps each — at
              large size they read as one long gold/brown plank
              across both feet, legs ending flat with no ankle or
              toe, and the two boots touching in the middle. Ranger-
              only: each boot is a foot-shaped rounded rect (12
              wide, y142-152) with a toe pointing outward, a dark
              sole line at y150, ONE gold strap at y145, and a clear
              gap between the boots. Guardian / Spellweaver keep
              the shared ellipses + straps. */}
          {isRanger ? (
            <g>
              {/* BIGGER FIXES (Nov 23 10:12 PM): the Ranger boot gap
                  was 4 units (1.9px at 96px) — one plank live. Now
                  the boots are 12 units apart (5.8px at 96px, 6.4px
                  after the 1.12x leg scale): left x78-94, right
                  x106-122, and the single gold strap (10 wide) is
                  shorter than the boot (16 wide) so gold never
                  bridges the gap. */}
              <path d="M80 142 L92 142 Q94 142 94 146 L94 149 Q94 152 90 152 L82 152 Q78 152 78 149 L78 146 Q78 142 80 142 Z" fill={BOOT} stroke={shade(BOOT, -20)} strokeWidth="1.5" />
              <path d="M108 142 L120 142 Q122 142 122 146 L122 149 Q122 152 118 152 L110 152 Q106 152 106 149 L106 146 Q106 142 108 142 Z" fill={BOOT} stroke={shade(BOOT, -20)} strokeWidth="1.5" />
              <path d="M78 150 L94 150 M106 150 L122 150" stroke="#1e1206" strokeWidth="1.5" opacity="0.8" />
              <path d="M81 145 L91 145 M109 145 L119 145" stroke="#d9a441" strokeWidth="2.5" opacity="1" />
            </g>
          ) : (
            <g>
              <ellipse cx="91" cy="148" rx="10" ry="4.5" fill={BOOT} />
              <ellipse cx="109" cy="148" rx="10" ry="4.5" fill={BOOT} />
              {/* Boot straps, BOLD and bright — the old thin tan lines were
                  invisible at preview size live. */}
              <path d="M83 145 L99 145 M101 145 L117 145" stroke="#d9a441" strokeWidth="3" opacity="1" />
              <path d="M83 150 L99 150 M101 150 L117 150" stroke="#d9a441" strokeWidth="2.5" opacity="0.9" />
            </g>
          )}
            </>
          )}
          </g>
          {/* Spellweaver wizard robe: flows from the waist to the ankles
              over the legs, boots peeking out below. Flat, with fold
              lines, a hem trim, and a gem. */}
          {g.classId === 'Spellweaver' && (
            <g>
              <path d="M84 92 L116 92 L126 138 Q100 146 74 138 Z" fill={`url(#${id('mainGrad')})`} stroke={dark} strokeWidth="2.5" />
              <path d="M92 100 Q90 120 92 134 M108 100 Q110 120 108 134" fill="none" stroke={dark} strokeWidth="1.5" opacity="0.3" />
              <path d="M88 104 Q86 122 88 132" fill="#fff" opacity="0.2" />
              <path d="M112 104 Q114 122 112 132" fill="#000" opacity="0.16" />
              <path d="M76 134 Q100 142 124 134" fill="none" stroke={GOLD} strokeWidth="2" opacity="0.7" />
              <circle cx="100" cy="118" r="4" fill={gem} stroke="#fff" strokeWidth="1.5" />
            </g>
          )}
          {/* Belt with buckle and studs — AFTER the legs, boots and
              Spellweaver robe, so the full gold belt reads across the
              waist and the legs start BELOW it, never over it. */}
          <rect x={100 - beltW / 2} y="88" width={beltW} height="9" rx="4.5" fill={`url(#${id('goldGrad')})`} stroke={GOLD_DARK} strokeWidth="1.5" />
          <rect x="94" y="89" width="12" height="7" rx="2" fill="#fffdf4" stroke={GOLD_DARK} strokeWidth="1.5" />
          <circle cx={100 - beltW / 2 + 5} cy="92.5" r="1.5" fill={GOLD_DARK} />
          <circle cx={100 + beltW / 2 - 5} cy="92.5" r="1.5" fill={GOLD_DARK} />
          {/* V3 tabard + knee cops (Guardian/Ranger): heraldic panel
              between the legs with gold star, gold knee cops. The
              panel hangs in the leg gap, no line crosses a leg. */}
          {g.classId !== 'Spellweaver' && (
            <g>
              <path d="M93 97 L107 97 L105.5 126 L100 135 L94.5 126 Z" fill={`url(#${id('capeGrad')})`} stroke={GOLD} strokeWidth="1.8" strokeLinejoin="round" />
              <polygon points="100,106 101.8,110.6 106.7,110.9 102.9,113.9 104.2,118.7 100,116 95.8,118.7 97.1,113.9 93.3,110.9 98.2,110.6" fill={GOLD} stroke="#8a6d00" strokeWidth="0.9" strokeLinejoin="round" />
              <path d="M95.5 124 L100 129.5 L104.5 124" fill="none" stroke={GOLD} strokeWidth="1.6" opacity="0.9" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx={g.classId === 'Guardian' ? 87.5 : 91} cy="120" r="4.4" fill={`url(#${id('goldGrad')})`} stroke={GOLD_DARK} strokeWidth="1.3" />
              <circle cx={g.classId === 'Guardian' ? 112.5 : 109} cy="120" r="4.4" fill={`url(#${id('goldGrad')})`} stroke={GOLD_DARK} strokeWidth="1.3" />
              <circle cx={g.classId === 'Guardian' ? 86.2 : 89.7} cy="118.6" r="1.2" fill="#fff" opacity="0.8" />
              <circle cx={g.classId === 'Guardian' ? 111.2 : 107.7} cy="118.6" r="1.2" fill="#fff" opacity="0.8" />
            </g>
          )}
          {g.classId === 'Spellweaver' && (
            <g fill={GOLD} opacity="0.95">
              <polygon points="88,124 90,127 88,130 86,127" />
              <polygon points="100,128 102,131 100,134 98,131" />
              <polygon points="112,124 114,127 112,130 110,127" />
            </g>
          )}
          {/* Neck: SHORT, NARROW, TAPERED — like the reference sheets,
              where the chin nearly touches the collar and almost no
              neck shows. Top 10 wide at the chin (y38, inside the
              head), widening to 14 at the shoulders (y50, below the
              torso top), about half the face width. A soft shade strip
              on one side. The COLLAR drawn after it covers the bottom
              half, so only ~1.5 units of skin show between chin (y40)
              and collar (y41.5) — a neck, not a column, not a thin
              stick, never a wide block. Drawn AFTER the torso and
              BEFORE the head; the chin sits ON the neck, the neck
              disappears INTO the collar. */}
          <path d="M95 38 L105 38 L107 50 L93 50 Z" fill={`url(#${id('skinGrad')})`} />
          <path d="M102 40 L105 40 L105 42.5 L102.5 42.5 Z" fill={shade(SKIN, -30)} opacity="0.45" />
          {/* Collar: a SHALLOW dome-topped cap rising to just under the
              chin (top edge y41.5, bottom edge y50) — it joins chin to
              shoulders and covers the neck's bottom half. It used to
              run down to y58, a tall black dome that made the head
              look perched high above the shoulders (Derek, Nov 22
              7:24 PM). Main colour (hood colour for the Ranger, so it
              reads as the cowl). Light trim along the top edge. */}
          <path d="M85 50 Q85 41.5 100 41.5 Q115 41.5 115 50 Z" fill={g.classId === 'Ranger' ? `url(#${id('capeGrad')})` : `url(#${id('mainGrad')})`} stroke={dark} strokeWidth="2" />
          <path d="M88 44.5 Q100 42.5 112 44.5" fill="none" stroke={light} strokeWidth="1.5" opacity="0.5" />
          {/* Cape clasp on the collar, joining neck to shoulders */}
          <circle cx="100" cy="47" r="3.5" fill={`url(#${id('goldGrad')})`} stroke={GOLD_DARK} strokeWidth="1.5" />
          <circle cx="100" cy="47" r="1.8" fill={gem} stroke="#fff" strokeWidth="1" />
          {/* Head: one flat skin circle, r13 at (100,29), 26 units tall
              (hair top y13.5 to chin y42 is ~28 of the ~139-unit figure,
              about 1/5 — stockier, like the reference paladin).
              v56/v57 had r11 and the head read TINY live against the
              wide torso. Drawn AFTER the neck, so it overlaps the neck
              top. Same coordinates as the face and hair — no scale
              transform anywhere, so nothing can drift. Neck and mouth
              are UNCHANGED (both verified FIXED live): the neck path
              and the thin light mouth line at y34.5 are exactly as
              they were. */}
          <g className="puppet-head"><g transform="translate(100 44) scale(0.86) translate(-100 -44)"><path d="M100 15.5 C108.5 15.5 113.5 21.5 113.5 29 C113.5 37 108 42.5 100 42.5 C92 42.5 86.5 37 86.5 29 C86.5 21.5 91.5 15.5 100 15.5 Z" fill={`url(#${id('skinGrad')})`} stroke={headStroke} strokeWidth="1.2" />
          {/* NO jaw lines: the old dark strokes down the face sides
              (M90 31.5 L92 37) read at preview size as grey streaks
              running down the cheeks — they looked like stubble/tears
              on clean-shaven faces, and on bearded faces they added
              to the brown frame. The beard (or a clean jaw) defines
              the jaw on its own. */}
          {/* Hair, hood, or wizard hat — all in the same coordinates as
              the head, sitting ON it. */}
          {!helmEquipped && (g.classId === 'Ranger' ? hoodHair : g.classId === 'Spellweaver' ? spellweaverHair : hairArt)}
          {/* (helm: hair / hood / hat are skipped when a helm is
              equipped — see the fullHelmet block before {faceArt}.) */}
          {/* Spellweaver hat: a tall pointed wizard hat in a LIGHT fill
              (shade +100), so it reads against the steel-blue night sky.
              Derek, Nov 23 4:27 PM: "The spell weaver hat looks weird".
              What was weird (measured in the renders): the old cone was
              OFF-CENTRE and squat — its base ran x81-103 (centre ~92,
              8 units left of the brim centre 100), so the right half
              of the brim was bare and the cone read as a small floppy
              sock/beret perched on one side of a wide flat disc, not
              a wizard hat; it was only 18 tall against a 40-wide brim.
              The tip was a small rightward hook with a dent below it
              (Q101 13) that read as a knuckle/waist, and the white
              highlight ran as a straight strap along the left edge.
              The gem sat dead-centre ON the flat brim (r3.5 at 100,16)
              and read as a big blue button/eye on the forehead.
              New hat: a SYMMETRICAL cone, base x82-118 (centred on
              the brim), 22 tall, soft pointed tip at (101,-4) with a
              slight kink for the point, no hook, no dent, no waist.
              A gold band across the cone base carries the gem as a
              small buckle jewel (r2.8, on gold, not on the brim), and
              the dark arc line across the brim is gone, so the brim
              reads as one clean brim, not a second disc. Brim bottom
              stays y22.5, just above the brows (y22.5-25). Brim
              widened (Derek, Nov 23 6:44 PM: "make the brim bigger"):
              rx20 -> rx26, 52 wide, ends x74/126, extending past the
              hair on both sides; cone, gold band and gem unchanged.
              BIGGER FIXES (Derek, Nov 23 10:12 PM, diagnosis Nov 23
              10:11 PM): rx26 read as the cone's base live, not a
              flap - at 96px the visible flaps were only ~3.8px wide
              each, tapering to ~1.6px, in the SAME light blue as the
              cone, so there was no edge contrast. Now rx33, ry7,
              cy15.5 (bottom y22.5, still just above the brows
              y22.5-25, no face cover): each flap is 15 units wide
              past the cone base (x67-82 / x118-133, ~7px at 96px)
              and ~8-10 units tall mid-flap (~4-5px), and the brim
              is a shade DARKER than the cone (shade +70 vs +100)
              with a thicker outline (2.5), so it reads as a
              separate wide brim. The staff now clears it (see
              wizardStaff: ox handRx+24, pose rotate +8). */}
          {!helmEquipped && g.classId === 'Spellweaver' && (
            <g>
              <path d="M82 18 C85 9 92 0 101 -4 C110 -1 115 8 118 18 Z" fill={`url(#${id('hatGrad')})`} stroke={dark} strokeWidth="2" strokeLinejoin="round" />
              <path d="M88 13 Q94 6 99 1" fill="none" stroke="#fff" strokeWidth="2" opacity="0.55" strokeLinecap="round" />
              <ellipse cx="100" cy="15.5" rx="33" ry="7" fill={`url(#${id('hatGrad')})`} stroke={dark} strokeWidth="2.5" /><ellipse cx="100" cy="17.5" rx="30" ry="4.5" fill="#000" opacity="0.14" />
              <path d="M85 13.5 Q100 11 115 13.5 L115 18 L85 18 Z" fill={`url(#${id('goldGrad')})`} stroke={GOLD_DARK} strokeWidth="1" />
              <circle cx="100" cy="15.5" r="2.8" fill={gem} stroke="#fff" strokeWidth="1" />
            </g>
          )}
        {!helmEquipped && g.classId === 'Spellweaver' && (hair === 'Bun' || hair === 'Topknot' || hair === 'ManBun') && knotOnHat}
          {/* Beard: only when the picked hair style has one (Male Short +
              beard, Bald, or Long). A SHORT NEAT CHIN BEARD that
              follows the jawline — Derek, Nov 22 7:54 PM: "the facial
              hair needs fixed". What was wrong (his Nov 22 7:24 PM
              screenshot): the old beard was a wide solid crescent
              (x90-110, y38-46.5) hanging 4.5 units BELOW the chin,
              plus filled mustache lenses sitting right under the mouth
              (y36.5-38.5, reading as a dark band under the mouth),
              plus sideburn tabs down both face sides — together the
              whole lower face was framed in brown like a mask/bib.
              The new beard is NARROWER (x92.5-107.5, 15 wide, not
              20), so skin shows at both jaw corners; it ends at
              y43.5, only 1.5 below the chin, so it sits ON the chin
              and never hangs into the collar; its top edge sags to
              y~39.5 at the centre, 5 units below the mouth, so the
              mouth stays clear. NO mustache: a mustache above the
              mouth would sit 2 units from it and merge into a band
              at preview size, and lenses under the mouth were the
              band. Two short LIGHT texture lines only. Female never
              has a beard. MORE VISIBLE (Derek, Nov 22 7:58 PM: "I can't
              see the facial hair well"): the v64 crescent was 15 wide,
              ~3 units thick at the centre, medium brown, two faint light
              lines — it vanished at 56px. Now 18 wide (x91-109, still
              narrower than the face, skin shows at both jaw corners),
              ~5 units thick at the centre (top edge sags to y39.5, 5
              units below the mouth, so the mouth stays clear; bottom
              y44.5, only 2.5 below the chin, so it sits ON the chin and
              never hangs into the collar like the old bib), DARKER brown
              fill (#40260f), thin dark outline, and FOUR texture lines
              (was two light ones) so the beard reads as hair, not a
              solid block. Still NO mustache, NO sideburns, NO jaw lines.
              Female never has a beard. */}
          {hasBeard && (
            <g fill={`url(#${id('beardGrad')})`}>
              {/* RANGER BEARD (Derek, Nov 23 6:44 PM: "the beard isn't
                  on the face"): the shared beard is a wide flat band
                  (x91-109, y37-44.5) below the mouth, reading as a
                  separate brown collar strap, and on Male Long it
                  merges with the under-chin hair band into a bib.
                  Ranger-only: narrower (x93-107, 14 wide), top edge
                  following the jaw curve up at the corners (y37.5)
                  so it hugs the chin, bottom y43.5 (1.5 below the
                  chin), skin showing at both jaw corners, mouth
                  clear, two short texture lines only. */}
              {isRanger ? (
                <>
                  {/* BIGGER FIXES (Nov 23 10:12 PM): the Ranger beard
                      was 14 wide with a 1-unit outline, in #40260f
                      against #5b3a1e locks — at 96px beard + locks +
                      jaw merged into one brown lower-face band. Now
                      the outline is 2.2 units of dark #2e1a08 (light
                      tan rim on dark skin, via beardStroke) and the
                      beard is narrowed to 12 wide (x94-106), leaving
                      a 4-unit skin gap to the locks' inner edge
                      (x90/110), so the beard reads as a separate
                      chin crescent, not part of the hair. */}
                  <path d="M94 37.5 Q93 42 100 43.5 Q107 42 106 37.5 Q104 39.5 100 39.5 Q96 39.5 94 37.5 Z" stroke={beardStroke} strokeWidth="2.2" />
                  <path d="M97 40.5 L97 42.5 M103 40.5 L103 42.5" fill="none" stroke={HAIR_L} strokeWidth="1.6" opacity="0.9" strokeLinecap="round" />
                </>
              ) : (
                <>
                  <path d="M91 37 Q89.5 43 100 44.5 Q110.5 43 109 37 Q105 39.5 100 39.5 Q95 39.5 91 37 Z" stroke={beardStroke} strokeWidth="1" />
                  <path d="M95 40.5 L95 43.2 M98.5 40.5 L98.5 43.5 M101.5 40.5 L101.5 43.5 M105 40.5 L105 43.2" fill="none" stroke={HAIR_L} strokeWidth="1.6" opacity="0.9" strokeLinecap="round" />
                </>
              )}
            </g>
          )}
          {/* Crown, Level 10+, Guardian only (the hat is the Spellweaver's
              crown, the hood is the Ranger's). */}
          {showCrown && (
            <g>
              <polygon points="88,18 91,7 96,14 100,5 104,14 109,7 112,18 112,22 88,22" fill={`url(#${id('goldGrad')})`} stroke={GOLD_DARK} strokeWidth="2" />
              <circle cx="100" cy="18" r="2.4" fill={gem} stroke="#fff" strokeWidth="1.5" />
              <circle cx="91" cy="18" r="1.8" fill={gem} stroke="#fff" strokeWidth="1" />
              <circle cx="109" cy="18" r="1.8" fill={gem} stroke="#fff" strokeWidth="1" />
            </g>
          )}
          {/* FULL HELMET (Derek, Nov 23 10:18 PM): when a helm is
              equipped, a real helmet covers the crown and hair —
              not the old thin band. Drawn AFTER the head, hair
              (suppressed), hood/hat (suppressed) and beard, and
              BEFORE {faceArt}, so brows, eyes and mouth are drawn
              on top and stay visible. Geometry, head centre
              (100,29) r13, brows y22.5-25, eyes cy27.5/29: the dome
              top is y3, its bottom edge arches UP to y20.5 at the
              centre (above the brows) and down to y28 at the
              temples (x84/116, covering the hairline and side
              hair). A tier-coloured brow band sits at y17-22,
              above the brows; a steel nose guard runs down the
              centre (x98.5-101.5, y20-33) between the eyes,
              stopping above the mouth (y34.5); a tier gem sits on
              the dome at (100,11). Cheek guards run down the face
              sides (x83-88 / 112-117, y26-32), outside the face
              edge (x87/113). Beard (chin y37-44.5) is below the
              helmet and stays visible. The Level 10+ crown, drawn
              just above, is covered by the dome when a helm is
              equipped. All 3 classes get the same helmet — the
              hood and hat are replaced by it, not worn under it. */}
          {helmEquipped && equipTier && (
            <g>
              <path d="M84 28 Q83 4 100 3 Q117 4 116 28 Q108 20.5 100 20.5 Q92 20.5 84 28 Z" fill={`url(#${id('steelGrad')})`} stroke={dark} strokeWidth="2" />
              <path d="M100 5 L100 19" fill="none" stroke={STEEL_DARK} strokeWidth="2.5" strokeLinecap="round" />
              <path d="M90 10 Q94 6 98 5" fill="none" stroke="#fff" strokeWidth="2" opacity="0.5" strokeLinecap="round" />
              <path d="M87 22 Q100 17 113 22 L113 19 Q100 14 87 19 Z" fill={`url(#${id('tierGrad')})`} stroke="#fff" strokeWidth="1" />
              <path d="M84 26 L88 26 L88 32 Q84 32 84 26 Z" fill={`url(#${id('steelGrad')})`} stroke={dark} strokeWidth="1.5" />
              <path d="M116 26 L112 26 L112 32 Q116 32 116 26 Z" fill={`url(#${id('steelGrad')})`} stroke={dark} strokeWidth="1.5" />
              <rect x="98.5" y="20" width="3" height="13" rx="1.5" fill={`url(#${id('steelGrad')})`} stroke={dark} strokeWidth="1" />
              <circle cx="100" cy="11" r="2.6" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1" />
              {/* QA Dec 20: famous helms were identical silver caps.
                  Each named helm now carries its silhouette: horns,
                  side wings, dragon frill, mountain crest, sun rays,
                  ember/tide/summit accents. */}
              {(() => { const hid = equippedArmorInKind(g, 'helm')?.id ?? ''; return (<>
                {(hid === 'epic-helm-horned-north' || hid === 'epic-helm-dragonlord') && (<g fill="#e8d9b0" stroke="#8a6d3a" strokeWidth="1.6" strokeLinejoin="round">
                  <path d="M86 16 Q70 12 66 0 Q78 4 88 8 Z" />
                  <path d="M114 16 Q130 12 134 0 Q122 4 112 8 Z" />
                </g>)}
                {hid === 'epic-helm-dragonlord' && (<g fill="#7a1e2e" stroke="#2e0d14" strokeWidth="1.4" strokeLinejoin="round">
                  <path d="M92 6 L96 -2 L100 5 L104 -2 L108 6 L104 9 L96 9 Z" />
                </g>)}
                {hid === 'epic-helm-winged-swift' && (<g fill="#ffffff" stroke={STEEL_DARK} strokeWidth="1.5" strokeLinejoin="round">
                  <path d="M85 18 Q68 10 62 0 Q74 2 82 8 Q72 8 68 14 Q78 14 85 22 Z" />
                  <path d="M115 18 Q132 10 138 0 Q126 2 118 8 Q128 8 132 14 Q122 14 115 22 Z" />
                </g>)}
                {hid === 'epic-helm-mountain-king' && (<g fill={`url(#${id('tierGrad')})`} stroke="#fff" strokeWidth="1.4" strokeLinejoin="round">
                  <path d="M84 10 L92 -2 L97 5 L100 -4 L103 5 L108 -2 L116 10 L108 13 L92 13 Z" />
                </g>)}
                {hid === 'epic-helm-first-light' && (<g stroke="#f2d878" strokeWidth="2.6" strokeLinecap="round">
                  <path d="M100 -6 L100 1 M86 -3 L90 3 M114 -3 L110 3 M78 4 L84 8 M122 4 L116 8" />
                </g>)}
                {hid === 'emberforged-helm' && (<path d="M100 1 Q106 7 103 12 Q100 9 97 12 Q94 7 100 1 Z" fill="#e86a1e" stroke="#7a1e10" strokeWidth="1.3" strokeLinejoin="round" />)}
                {hid === 'tideforged-helm' && (<path d="M88 12 Q94 6 100 12 Q106 18 112 12" fill="none" stroke="#2f9fd0" strokeWidth="3" strokeLinecap="round" />)}
                {(hid === 'summitforged-helm' || hid === 'peakforged-helm') && (<path d="M92 9 L100 0 L108 9 L103 9 L100 5 L97 9 Z" fill="#ffffff" stroke={STEEL_DARK} strokeWidth="1.2" strokeLinejoin="round" />)}
                {hid === 'stormforged-helm' && (<path d="M102 0 L95 10 L100 10 L97 17 L107 7 L101 7 Z" fill="#f7cf6b" stroke="#8a6d00" strokeWidth="1.2" strokeLinejoin="round" />)}
              </>); })()}
            </g>
          )}
          {faceArt}</g></g>
          <g className={`puppet-upper puppet-${resolvedAction}`}>
          {/* Arms, drawn AFTER the torso and chest, BEFORE the
              pauldrons and weapons: WIDE SLEEVES in a lighter shade
              of the arm colour, so shoulder, arm and hand read as
              ONE connected limb, never floating circles at the waist.
              (Derek, Nov 23 7:37 AM: "The arms also don't connect
              to the body properly on two of the classes." Diagnosis
              in the renders: Ranger and Spellweaver. The old arms
              were thin (~7-9 units) dark strips in armMain, the
              same Navy as the torso/robe, with no pauldron to cover
              the joint — they read as seams, and the hands floated.
              Guardian only read connected because its steel
              pauldrons covered the arm tops. The new sleeves are
              ~13 units wide, stick out past the torso silhouette
              against the background, and are filled lighter than
              the torso so they separate from it on every class.
              SLEEVE CAPS REMOVED (Derek, Nov 23 4:27 PM: "The arms
              have weird circles on it too"): the old design put a
              standalone ellipse at each shoulder (Female (86/114,50)
              rx7.5, Male (84/116,50) rx8, full dark outline ring) on
              top of the sleeve — at large size it read as two big
              blue "ears" / discs flanking the neck on Ranger and
              Spellweaver (no pauldrons to cover them), and as light
              lobes peeking above the pauldrons on Guardian. The
              shoulder is now part of the sleeve itself: each sleeve
              is ONE closed path whose top is a rounded dome (peak
              ~y47) that runs straight into the outer and inner
              edges — no separate disc, no closed ring inside the
              arm, so nothing on the arm reads as a circle. The
              pauldrons (drawn next) cover the domes on Guardian;
              the hands (drawn last) cover the arm bottoms — so the
              joint and the grip both read.) */}
          {isFemale ? (
            <g>
              {g.classId === 'Spellweaver' ? (
                <path d="M95 52 Q88 42 79 54 Q72 58 71 62 L79 68 Q86 60 95 52 Z" fill={`url(#${id('armGrad')})`} stroke={armDark} strokeWidth="2" />
              ) : rangerBowRaised ? (
                <path d="M95 52 Q86 44 78 52 Q72 56 74 62 L84 64 Q88 58 95 52 Z" fill={`url(#${id('armGrad')})`} stroke={armDark} strokeWidth="2" />
              ) : (
                <path d="M95 52 Q88 42 79 54 Q74 68 74 88 L84 89 Q87 72 95 52 Z" fill={`url(#${id('armGrad')})`} stroke={armDark} strokeWidth="2" />
              )}
              {rangerBowRaised ? (
                <path d="M105 52 Q114 44 122 52 Q128 56 126 62 L116 64 Q112 58 105 52 Z" fill={`url(#${id('armGrad')})`} stroke={armDark} strokeWidth="2" />
              ) : (
                <path d="M105 52 Q112 42 121 54 Q126 68 126 88 L116 89 Q113 72 105 52 Z" fill={`url(#${id('armGrad')})`} stroke={armDark} strokeWidth="2" />
              )}
              <path d="M80 56 Q77 66 77 84" fill="none" stroke="#fff" strokeWidth="2" opacity="0.3" strokeLinecap="round" />
              <path d="M120 56 Q123 66 123 84" fill="none" stroke="#fff" strokeWidth="2" opacity="0.3" strokeLinecap="round" />
            </g>
          ) : (
            <g>
              {g.classId === 'Spellweaver' ? (
                <path d="M92 52 Q84 41 76 54 Q68 58 66 62 L74 68 Q84 60 92 52 Z" fill={`url(#${id('armGrad')})`} stroke={armDark} strokeWidth="2" />
              ) : rangerBowRaised ? (
                <path d="M92 52 Q84 41 76 54 Q68 58 70 62 L80 64 Q84 58 92 52 Z" fill={`url(#${id('armGrad')})`} stroke={armDark} strokeWidth="2" />
              ) : (
                <path d="M92 52 Q84 41 76 54 Q70 68 70 88 L80 89 Q83 72 92 52 Z" fill={`url(#${id('armGrad')})`} stroke={armDark} strokeWidth="2" />
              )}
              {rangerBowRaised ? (
                <path d="M108 52 Q116 41 124 54 Q130 58 128 62 L118 64 Q114 58 108 52 Z" fill={`url(#${id('armGrad')})`} stroke={armDark} strokeWidth="2" />
              ) : (
                <path d="M108 52 Q116 41 124 54 Q130 68 130 88 L120 89 Q117 72 108 52 Z" fill={`url(#${id('armGrad')})`} stroke={armDark} strokeWidth="2" />
              )}
              <path d="M76 56 Q73 66 73 84" fill="none" stroke="#fff" strokeWidth="2" opacity="0.3" strokeLinecap="round" />
              <path d="M124 56 Q127 66 127 84" fill="none" stroke="#fff" strokeWidth="2" opacity="0.3" strokeLinecap="round" />
            </g>
          )}
          {/* Guardian pauldrons, drawn AFTER the arms so they cover the
              arm tops, and BEFORE the hanging hair (hangingHair), so
              long hair falls IN FRONT of them like the reference
              sheets. RAISED to chin height (cy52, tops y44, only 2
              units below the chin at y42) — they flank the HEAD now,
              not the chest. Big steel, both looks, all hairstyles,
              with rivets and a gem stud each. */}
          {g.classId === 'Guardian' && (
            <g>
              {/* Premium pauldrons (Dec 17): shaped layered shoulder
                  armor, not pale discs. Dome plate, lower lame, gold
                  trim edge, gem stud, rivets. Tier gradient when any
                  armor is equipped, steel otherwise. */}
              {[-1, 1].map((dir) => {
                const cx = 100 + dir * pauldronDx;
                const rx = pauldronRx + 3;
                return (
                  <g key={dir}>
                    <path d={`M${cx - rx} 57 Q${cx - rx} 42 ${cx} 41 Q${cx + rx} 42 ${cx + rx} 57 Q${cx} 63 ${cx - rx} 57 Z`} fill={equipTier ? `url(#${id('tierGrad')})` : `url(#${id('steelGrad')})`} stroke={dark} strokeWidth="2" strokeLinejoin="round" />
                    <path d={`M${cx - rx + 2.5} 55 Q${cx} 60.5 ${cx + rx - 2.5} 55`} fill="none" stroke={GOLD} strokeWidth="2" opacity="0.9" strokeLinecap="round" />
                    <path d={`M${cx - rx + 3} 52 Q${cx - 4} 44 ${cx + 2} 43.5`} fill="none" stroke="#fff" strokeWidth="2.2" opacity="0.65" strokeLinecap="round" />
                    <circle cx={cx} cy="51" r="2.7" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1" />
                    <path d={`M${cx - 8} 47 q3 -3 6 0 q-2 3 -5 1 M${cx + 8} 47 q-3 -3 -6 0 q2 3 5 1`} fill="none" stroke={GOLD} strokeWidth="1.4" opacity="0.9" strokeLinecap="round" />
                    <circle cx={cx - 6} cy="54" r="1.2" fill={STEEL_DARK} />
                    <circle cx={cx + 6} cy="54" r="1.2" fill={STEEL_DARK} />
                  </g>
                );
              })}
            </g>
          )}
          {/* Equipped pauldrons on Ranger/Spellweaver: same shaped
              plates in tier colors, so the kind reads on every class. */}
          {g.classId !== 'Guardian' && equippedArmorInKind(g, 'pauldrons') && (
            <g>
              {[-1, 1].map((dir) => {
                const cx = 100 + dir * (isFemale ? 15 : 20);
                const rx = (isFemale ? 10 : 11) + 3;
                return (
                  <g key={dir}>
                    <path d={`M${cx - rx} 57 Q${cx - rx} 42 ${cx} 41 Q${cx + rx} 42 ${cx + rx} 57 Q${cx} 63 ${cx - rx} 57 Z`} fill={`url(#${id('tierGrad')})`} stroke={dark} strokeWidth="2" strokeLinejoin="round" />
                    <path d={`M${cx - rx + 2.5} 55 Q${cx} 60.5 ${cx + rx - 2.5} 55`} fill="none" stroke={GOLD} strokeWidth="2" opacity="0.9" strokeLinecap="round" />
                    <circle cx={cx} cy="51" r="2.7" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1" />
                  </g>
                );
              })}
            </g>
          )}
          {/* Guardian chest plate over the tunic, with emblem, etched
              lines, and a glowing gem. */}
          {g.classId === 'Guardian' && (
            <g>
              {/* Tapered at the top, so it reads as armour, not a bib.
                  Narrower than v56/v57 (was x84-116) so the head
                  does not look tiny next to it. Raised 10 with the
                  shoulders (top y50, was y62) so the chin sits just
                  above it. */}
              <path d="M90 50 L110 50 L112 68 L100 78 L88 68 Z" fill={`url(#${id('steelGrad')})`} stroke={STEEL_DARK} strokeWidth="2" />
              <path d="M90 50 L110 50 L111 60 L89 60 Z" fill={`url(#${id('mainGrad')})`} opacity="0.92" />
              <path d="M91.5 51.5 L108.5 51.5 L110 67 L100 75.5 L90 67 Z" fill="none" stroke={GOLD} strokeWidth="1.4" opacity="0.8" strokeLinejoin="round" />
              <path d="M100 60 L100 74 M94 54 L92 66 M106 54 L108 66" stroke={STEEL_DARK} strokeWidth="1.5" opacity="0.55" strokeLinecap="round" />
              <path d="M91 63 q3.5 -3.5 7 0 q-2.5 3.5 -6 1 M109 63 q-3.5 -3.5 -7 0 q2.5 3.5 6 1" fill="none" stroke={GOLD} strokeWidth="1.5" opacity="0.95" strokeLinecap="round" />
              <g fill={GOLD}><polygon points="94,55 95.6,57 94,59 92.4,57" /><polygon points="106,55 107.6,57 106,59 104.4,57" /></g>
              <path d="M92 52 Q96 51 99 51.5" fill="none" stroke="#fff" strokeWidth="2" opacity="0.7" strokeLinecap="round" />
              {/* Chest gem GLOW (GLOW FIX, Derek Nov 23 2:55 PM):
                  r18 radialGradient disc drawn AFTER the plate, so
                  the plate can no longer cover it — it spills past
                  the plate edges onto the torso/background. It
                  pulses (.guardian-glow-pulse); the gem itself is
                  static. The old plate gem had no glow disc at all. */}
              {glowDisc(100, 70, 11, `url(#${id('glowGem')})`, gemLight)}
              <circle cx="100" cy="70" r="4.2" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1.5" />
            </g>
          )}
          {/* Chest gem for Ranger / Spellweaver (no plate): the flat
              diamond with a white facet, drawn AFTER the torso so
              nothing covers it, with the same r18 glow disc behind
              it. Guardian already has the plate gem above, so it
              does not get a second gem here. */}
          {g.classId !== 'Guardian' && (
            <g>
              {glowDisc(100, 71, 11, `url(#${id('glowGem')})`, gemLight)}
              <polygon points="100,62 109,71 100,80 91,71" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="2" />
              <polygon points="100,66 104,71 100,76 96,71" fill="#fff" opacity="0.55" />
            </g>
          )}
          {/* Hanging hair in front of the armour (Guardian only — the
              Ranger hood and Spellweaver hat have no pauldrons to
              swallow them, so their hair stays in the early block). */}
          {g.classId === 'Guardian' && !helmEquipped && <g className="puppet-hair-front">{hangingHair}</g>}
          {/* Ranger quiver strap, diagonal across the chest */}
          {g.classId === 'Ranger' && (
            <path d="M84 58 L116 88" fill="none" stroke={WOOD_DARK} strokeWidth="4" opacity="0.7" strokeLinecap="round" />
          )}
          {/* Equipped armor: a tier-coloured trim band across the chest
              (always, so any equipped piece reads at 56px), a tier glow
              behind the chest gem for Legendary/Mythical, and one
              kind-specific piece — helm band, crown points, chest tint,
              boot bands, or cape edge. Drawn before the weapons so the
              hands and weapons stay on top. */}
          {equippedArmors.length > 0 && equipTier && (
            <g>
              <path d="M88 58 L112 58 L112 64 L88 64 Z" fill={`url(#${id('tierGrad')})`} stroke="#fff" strokeWidth="1" opacity="0.97" />
              <path d="M89 59.5 L111 59.5" stroke="#fff" strokeWidth="1.4" opacity="0.65" strokeLinecap="round" />
              <circle cx="100" cy="61" r="3" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1.5" />
              {equippedArmors.some((a) => a.tier === 'Legendary' || a.tier === 'Mythical') && (<>
                {glowDisc(100, 70, 20, `url(#${id('glowTier')})`, shade(weaponTier ?? gemLight, 80))}
                <g fill="#fff"><path className="guardian-sparkle" d="M76 48 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z"/><path className="guardian-sparkle" style={{animationDelay:'0.8s'}} d="M124 44 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6 Z"/></g>
              </>)}
              {/* Helm: the old thin band across the crown is gone —
                  a full helmet is drawn just before {faceArt} now
                  (see fullHelmet above), so this block draws
                  nothing extra for helms. */}
              {(() => { const p = equippedArmorInKind(g, 'crown'); return p ? (
                <g>
                  <g transform="translate(100 44) scale(0.86) translate(-100 -44)"><polygon points="87,17 91,5 96,14 100,3 104,14 109,5 113,17 113,21 87,21" fill={`url(#${id('goldGrad')})`} stroke={GOLD_DARK} strokeWidth="1.6" strokeLinejoin="round" />
                  <circle cx="100" cy="17" r="2.6" fill={tierColor(p.tier)} stroke="#fff" strokeWidth="1.2" />
                  <circle cx="91.5" cy="17.5" r="1.7" fill={tierColor(p.tier)} stroke="#fff" strokeWidth="1" />
                  <circle cx="108.5" cy="17.5" r="1.7" fill={tierColor(p.tier)} stroke="#fff" strokeWidth="1" /></g>
                </g>
              ) : null; })()}
              {(() => { const p = equippedArmorInKind(g, 'chest'); return p ? (
                <g>
                  {/* Solid tier chestplate (was a translucent tint):
                      metal gradient, gold bevel, engraved chevrons,
                      gem redrawn on top so it never hides. Richer
                      engraving on Legendary/Mythical. */}
                  <path d="M90 50 L110 50 L112 68 L100 78 L88 68 Z" fill={`url(#${id('tierGrad')})`} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
                  <path d="M91.5 51.5 L108.5 51.5 L110 67 L100 75.5 L90 67 Z" fill="none" stroke={GOLD} strokeWidth="1.5" opacity="0.95" strokeLinejoin="round" />
                  <path d="M93 57 L100 61 L107 57 M93 64 L100 68 L107 64" fill="none" stroke="#fff" strokeWidth="1.6" opacity="0.75" strokeLinecap="round" strokeLinejoin="round" />
                  {(p.tier === 'Legendary' || p.tier === 'Mythical') && (
                    <>
                      <path d="M92 52 Q96 51 99 51.5 M101 51.5 Q105 51 108 52" fill="none" stroke="#fff" strokeWidth="2" opacity="0.8" strokeLinecap="round" />
                      <path d="M92 60 Q94 66 97 70 M108 60 Q106 66 103 70" fill="none" stroke={GOLD} strokeWidth="1.4" opacity="0.85" strokeLinecap="round" />
                    </>
                  )}
                  {glowDisc(100, 70, 11, `url(#${id('glowGem')})`, gemLight)}
                  <circle cx="100" cy="70" r="4.2" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1.5" />
                  <path d="M96.5 68 L100 66 L103.5 68 L100 74 Z" fill="#fff" opacity="0.35" />
                </g>
              ) : null; })()}
              {(() => { const p = equippedArmorInKind(g, 'boots'); return p ? (
                <g>
                  {/* Greave plates over the shins with knee cops. */}
                  <path d={g.classId === 'Guardian' ? 'M83 116 L92 116 L90 140 L80 140 Z' : 'M86 116 L96 116 L96 140 L86 140 Z'} fill={`url(#${id('tierGrad')})`} stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" />
                  <path d={g.classId === 'Guardian' ? 'M108 116 L117 116 L120 140 L110 140 Z' : 'M104 116 L114 116 L114 140 L104 140 Z'} fill={`url(#${id('tierGrad')})`} stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" />
                  <circle cx={g.classId === 'Guardian' ? 87.5 : 91} cy="120" r="3" fill={GOLD} stroke="#fff" strokeWidth="1" />
                  <circle cx={g.classId === 'Guardian' ? 112.5 : 109} cy="120" r="3" fill={GOLD} stroke="#fff" strokeWidth="1" />
                  <path d="M84 134 L94 134 M106 134 L116 134" stroke={GOLD} strokeWidth="1.8" opacity="0.9" strokeLinecap="round" />
                </g>
              ) : null; })()}
              {(() => { const p = equippedArmorInKind(g, 'cloak'); return p && g.cape ? (
                <g>
                  {/* Legs fix: cloak tier edge runs down the SIDES
                      beside the legs only; the old full outline's
                      bottom curve crossed shins and boots. */}
                  <path d="M86 50 Q74 54 71 68 Q65 96 71 124 M114 50 Q126 54 129 68 Q135 96 129 124" fill="none" stroke={tierColor(p.tier)} strokeWidth="3" opacity="0.95" strokeLinecap="round" />
                  <path d="M71 124 Q76 131 84 130 M116 130 Q124 131 129 124" fill="none" stroke={tierColor(p.tier)} strokeWidth="2.6" opacity="0.9" strokeLinecap="round" />
                  <circle cx="84" cy="52" r="2.4" fill={tierColor(p.tier)} stroke="#fff" strokeWidth="1" />
                  <circle cx="116" cy="52" r="2.4" fill={tierColor(p.tier)} stroke="#fff" strokeWidth="1" />
                </g>
              ) : null; })()}
              {(() => { const p = equippedArmorInKind(g, 'belt'); return p ? (
                <g>
                  <rect x="84" y="87" width="32" height="10" rx="5" fill={`url(#${id('tierGrad')})`} stroke="#fff" strokeWidth="1.2" />
                  <rect x="93" y="88.5" width="14" height="7" rx="2.5" fill={`url(#${id('goldGrad')})`} stroke="#fff" strokeWidth="1.2" />
                  <circle cx="100" cy="92" r="2.4" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1" />
                </g>
              ) : null; })()}
              {(() => { const p = equippedArmorInKind(g, 'hands'); return p ? (
                <g>
                  {/* Gauntlet cuffs at both wrists (distinct shape for
                      the hands kind, Dec 17). Positions follow the
                      class pose so cuffs sit on the forearms. */}
                  <rect x={(castHand && !equippedWeapon ? castHand.x : rangerBowRaised ? handLx + 4 : handLx) - 7} y={(castHand && !equippedWeapon ? castHand.y : rangerBowRaised ? 60 : 84) - 3} width="14" height="8" rx="4" fill={`url(#${id('tierGrad')})`} stroke="#fff" strokeWidth="1.2" />
                  {!shieldCoversRightHand && (
                    <rect x={handRx - 7} y={(rangerBowRaised ? 60 : isStaffGrip ? 96 : 84) - 3} width="14" height="8" rx="4" fill={`url(#${id('tierGrad')})`} stroke="#fff" strokeWidth="1.2" />
                  )}
                  <circle cx={castHand && !equippedWeapon ? castHand.x : rangerBowRaised ? handLx + 4 : handLx} cy={(castHand && !equippedWeapon ? castHand.y : rangerBowRaised ? 60 : 84) + 1} r="1.8" fill={GOLD} stroke="#fff" strokeWidth="0.8" />
                </g>
              ) : null; })()}
              {(() => { const p = equippedArmorInKind(g, 'trim'); return p ? (
                <g fill="none" stroke={tierColor(p.tier)} strokeWidth="2.4" opacity="0.95" strokeLinecap="round">
                  {/* Trim kind: tier piping down the torso edges and
                      across the hem (distinct shape, Dec 17). */}
                  <path d="M88 54 Q86 74 90 92 M112 54 Q114 74 110 92" />
                  <path d="M89 92 L111 92" stroke={GOLD} />
                </g>
              ) : null; })()}
            </g>
          )}
          {/* Weapons, flat like reference image 5: a distinct item at a
              glance, HELD in the hand — the hand circle is drawn over the
              grip, so the grip reads. Shield in the figure's LEFT hand
              (image-right), sword in the figure's RIGHT hand (image-left). */}
          {/* Equipped weapon: replaces the class weapon entirely, in
              the same hand positions, with a tier-coloured accent so
              the change reads at preview size. Legendary/Mythical
              weapons get a soft glow disc behind the blade/orb. */}
          {equippedWeapon && equippedWeaponKind && (
            <g>
              {(equippedWeapon.tier === 'Legendary' || equippedWeapon.tier === 'Mythical') && (
                glowDisc(equippedWeaponKind === 'bow' || equippedWeaponKind === 'staff' || equippedWeaponKind === 'shield' || equippedWeaponKind === 'lasso' ? handRx + 14 : handLx - 4, 64, 12, `url(#${id('glowTier')})`, shade(weaponTier ?? gemLight, 80))
              )}
              {equippedWeaponKind === 'sword' && (
                <g transform={`rotate(-34 ${handLx} 90)`}>
                  <path d={`M${handLx - 3.2} 84 L${handLx - 3.2} 46 L${handLx} 36 L${handLx + 3.2} 46 L${handLx + 3.2} 84 Z`} fill={equippedWeapon.id === 'epic-excalibur' ? `url(#${id('goldGrad')})` : `url(#${id('steelGrad')})`} stroke={STEEL_DARK} strokeWidth="1.8" strokeLinejoin="round" />
                  <path d={`M${handLx} 42 L${handLx} 82`} stroke="#fff" strokeWidth="1.6" opacity="0.75" strokeLinecap="round" />
                  <path d={`M${handLx + 1.8} 48 L${handLx + 1.8} 80`} stroke={STEEL_DARK} strokeWidth="1.1" opacity="0.55" strokeLinecap="round" />
                  <rect x={handLx - 10} y="82" width="20" height="6" rx="3" fill={weaponTier ?? GOLD} stroke={GOLD_DARK} strokeWidth="1.5" />
                  <rect x={handLx - 4.5} y="88" width="9" height="8" rx="3" fill={WOOD} />
                  {/* SWORD BOTTOM FIX (Derek, Nov 24 7:58 AM): same as
                      the class sword — the gem sat on the crossguard
                      tip (handLx-9,85), rendering at ~(handLx-5,86),
                      a blue dot floating left of the fist, while the
                      bare grip bottom dangled at ~(handLx+7,100).
                      Grip shortened to end at y96, gold pommel cap,
                      gem set in the cap at (handLx,97.8), rendering
                      at ~(handLx+6,97) on the grip axis just below
                      the fist. NO glow disc on the pommel. */}
                  <rect x={handLx - 5.5} y="95" width="11" height="5.5" rx="2.5" fill={weaponTier ?? GOLD} stroke={GOLD_DARK} strokeWidth="1.5" />
                  <circle cx={handLx} cy="97.8" r="3" fill={weaponTier ?? gem} stroke="#fff" strokeWidth="1.5" />
                </g>
              )}
              {equippedWeaponKind === 'dagger' && (
                <g transform={`rotate(-30 ${handLx} 90)`}>
                  <path d={`M${handLx - 3.4} 84 L${handLx - 2.6} 62 L${handLx} 50 L${handLx + 2.6} 62 L${handLx + 3.4} 84 Z`} fill={`url(#${id('steelGrad')})`} stroke={STEEL_DARK} strokeWidth="1.8" strokeLinejoin="round" />
                  <path d={`M${handLx} 56 L${handLx} 82`} stroke="#fff" strokeWidth="1.4" opacity="0.8" strokeLinecap="round" />
                  <rect x={handLx - 8} y="84" width="16" height="5" rx="2.5" fill={weaponTier ?? GOLD} />
                  <rect x={handLx - 3.5} y="89" width="7" height="10" rx="3" fill={WOOD} />
                </g>
              )}
              {equippedWeaponKind === 'axe' && (
                /* Axe (Derek, Dec 20, 2026: "axe looks like a flag"):
                   long angled wooden haft through the fist, steel head
                   with a CURVED crescent blade flaring out from the
                   haft, bright cutting-edge highlight, small back spike.
                   Blade silhouette is a crescent, never a rectangle on
                   a pole, so it cannot read as a flag/banner at 96px. */
                <g transform={`rotate(-18 ${handLx} 88)`}>
                  <rect x={handLx - 3} y="34" width="6" height="66" rx="3" fill={WOOD} stroke={WOOD_DARK} strokeWidth="1.8" />
                  <path d={`M${handLx - 1} 40 L${handLx - 1} 96`} stroke="#a8763e" strokeWidth="2" opacity="0.8" strokeLinecap="round" />
                  <path d={`M${handLx + 2} 36 Q${handLx + 26} 38 ${handLx + 27} 58 Q${handLx + 15} 50 ${handLx + 3} 54 Q${handLx} 44 ${handLx + 2} 36 Z`} fill={`url(#${id('steelGrad')})`} stroke={weaponTier ?? STEEL_DARK} strokeWidth="2.2" strokeLinejoin="round" />
                  <path d={`M${handLx + 24} 42 Q${handLx + 26} 50 ${handLx + 25} 56`} fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
                  <path d={`M${handLx - 3} 40 L${handLx - 13} 46 L${handLx - 3} 52 Z`} fill={`url(#${id('steelGrad')})`} stroke={STEEL_DARK} strokeWidth="1.8" strokeLinejoin="round" />
                  <rect x={handLx - 5} y="42" width="10" height="9" rx="2" fill={weaponTier ?? GOLD} stroke={GOLD_DARK} strokeWidth="1.5" />
                  <circle cx={handLx} cy="46.5" r="2.2" fill={gem} stroke="#fff" strokeWidth="1" />
                  <rect x={handLx - 4.5} y="94" width="9" height="7" rx="3" fill={weaponTier ?? GOLD} stroke={GOLD_DARK} strokeWidth="1.5" />
                </g>
              )}
              {equippedWeaponKind === 'hammer' && (
                <g transform={`rotate(-16 ${handLx} 90)`}>
                  <rect x={handLx - 3} y="48" width="6" height="48" rx="3" fill={WOOD} stroke={WOOD_DARK} strokeWidth="1.5" />
                  <path d={`M${handLx - 19} 30 L${handLx + 19} 30 L${handLx + 14} 52 L${handLx - 14} 52 Z`} fill={`url(#${id('steelGrad')})`} stroke={STEEL_DARK} strokeWidth="2" strokeLinejoin="round" />
                  <path d={`M${handLx - 19} 30 L${handLx - 14} 52 L${handLx - 8} 52 L${handLx - 10} 30 Z M${handLx + 10} 30 L${handLx + 8} 52 L${handLx + 14} 52 L${handLx + 19} 30 Z`} fill={weaponTier ?? GOLD} opacity="0.9" />
                  <path d={`M${handLx - 15} 35 L${handLx + 15} 35`} stroke="#fff" strokeWidth="2.2" opacity="0.7" strokeLinecap="round" />
                  <circle cx={handLx} cy="41" r="3.4" fill={gem} stroke="#fff" strokeWidth="1.2" />
                  <rect x={handLx - 4.5} y="92" width="9" height="6" rx="3" fill={weaponTier ?? GOLD} stroke={GOLD_DARK} strokeWidth="1.4" />
                </g>
              )}
              {equippedWeaponKind === 'claws' && (
                <g transform={`rotate(-14 ${handLx} 90)`}>
                  <g fill={`url(#${id('steelGrad')})`} stroke={STEEL_DARK} strokeWidth="1.7" strokeLinejoin="round">
                    <path d={`M${handLx - 7} 88 Q${handLx - 16} 72 ${handLx - 17} 54 Q${handLx - 9} 68 ${handLx - 3} 86 Z`} />
                    <path d={`M${handLx - 2} 87 Q${handLx - 4} 68 ${handLx - 1} 50 Q${handLx + 4} 67 ${handLx + 3} 87 Z`} />
                    <path d={`M${handLx + 4} 87 Q${handLx + 9} 70 ${handLx + 15} 56 Q${handLx + 12} 73 ${handLx + 8} 88 Z`} />
                  </g>
                  <rect x={handLx - 10} y="85" width="20" height="8" rx="4" fill={weaponTier ?? GOLD} stroke={GOLD_DARK} strokeWidth="1.4" />
                  <circle cx={handLx} cy="89" r="2.4" fill={gem} stroke="#fff" strokeWidth="1" />
                </g>
              )}
              {equippedWeaponKind === 'bow' && (
                <g>
                  <path d={`M${handRx + 10} 44 Q${handRx + 40} 86 ${handRx + 10} 128`} fill="none" stroke="#8a5a2b" strokeWidth="6.5" strokeLinecap="round" />
                  <path d={`M${handRx + 10} 44 Q${handRx + 34} 86 ${handRx + 10} 128`} fill="none" stroke="#d9b078" strokeWidth="2.4" strokeLinecap="round" />
                  <line x1={handRx + 10} y1="44" x2={handRx} y2="86" stroke="#ffffff" strokeWidth="2.2" />
                  <line x1={handRx + 10} y1="128" x2={handRx} y2="86" stroke="#ffffff" strokeWidth="2.2" />
                  <line x1={handRx} y1="86" x2={handRx + 30} y2="86" stroke={weaponTier ?? gem} strokeWidth="3.5" strokeLinecap="round" />
                  <polygon points={`${handRx + 32},86 ${handRx + 24},82.5 ${handRx + 24},89.5`} fill={STEEL_DARK} />
                  {glowDisc(handRx + 30, 86, 12, `url(#${id('glowTier')})`, shade(weaponTier ?? gemLight, 80))}
                  <polygon points={`${handRx + 1},86 ${handRx - 12},80 ${handRx - 12},92`} fill="#fff" opacity="0.95" />
                  <path d={`M${handRx + 4} 80 L${handRx + 12} 80 M${handRx + 4} 92 L${handRx + 12} 92`} stroke={WOOD_DARK} strokeWidth="2.4" strokeLinecap="round" />
                </g>
              )}
              {equippedWeaponKind === 'staff' && wizardStaff(gem, weaponTier ?? gem)}
              {equippedWeaponKind === 'shield' && (
                <g>
                  <path d={`M${handRx - 2} 66 L${handRx + 28} 66 L${handRx + 28} 86 Q${handRx + 13} 102 ${handRx - 2} 86 Z`} fill={`url(#${id('steelGrad')})`} stroke={weaponTier ?? GOLD} strokeWidth="3" />
                  <path d={`M${handRx + 3} 71 L${handRx + 23} 71 L${handRx + 23} 85 Q${handRx + 13} 96 ${handRx + 3} 85 Z`} fill={`url(#${id('mainGrad')})`} opacity="0.95" />
                  {glowDisc(handRx + 13, 81, 14, `url(#${id('glowTier')})`, shade(weaponTier ?? gemLight, 80))}
                  <circle cx={handRx + 13} cy="81" r="5.5" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1.5" />
                </g>
              )}
              {equippedWeaponKind === 'lasso' && (
                <g fill="none" strokeLinecap="round">
                  <ellipse cx={handRx + 14} cy="70" rx="15" ry="19" stroke="#d9b078" strokeWidth="4" transform={`rotate(14 ${handRx + 14} 70)`} />
                  <ellipse cx={handRx + 14} cy="70" rx="10" ry="14" stroke={weaponTier ?? GOLD} strokeWidth="2.4" transform={`rotate(14 ${handRx + 14} 70)`} />
                  <path d={`M${handRx + 4} 86 Q${handRx - 2} 92 ${handRx} 98`} stroke="#d9b078" strokeWidth="3.6" />
                  <circle cx={handRx + 5} cy="85" r="3" fill={weaponTier ?? GOLD} stroke={GOLD_DARK} strokeWidth="1.2" />
                </g>
              )}
            </g>
          )}
          {(!equippedWeapon || equippedWeaponKind === 'sword' || equippedWeaponKind === 'dagger' || equippedWeaponKind === 'hammer' || equippedWeaponKind === 'axe' || equippedWeaponKind === 'claws') && g.classId === 'Guardian' && (
            <g>
              {/* Shield, image-right. Kept when the equipped weapon is
                  a one-handed left-hand weapon (sword / dagger / hammer
                  / claws), so equipping Excalibur does not leave the
                  shield hand empty. A right-hand equipped weapon
                  (bow / staff / shield / lasso) takes the shield's
                  place instead. */}
              {/* POSE (Guardian): shield FORWARD — shifted +6 right,
                  +4 down from the waist, so it reads pushed out in
                  front of the body instead of flat at the side. The
                  shield hand stays hidden behind it, as before. */}
              <path d={`M${handRx + 4} 70 L${handRx + 34} 70 L${handRx + 34} 90 Q${handRx + 19} 106 ${handRx + 4} 90 Z`} fill={`url(#${id('steelGrad')})`} stroke={`url(#${id('goldGrad')})`} strokeWidth="3" />
              <path d={`M${handRx + 9} 75 L${handRx + 29} 75 L${handRx + 29} 89 Q${handRx + 19} 100 ${handRx + 9} 89 Z`} fill={`url(#${id('mainGrad')})`} opacity="0.95" />
              {/* Shield gem GLOW (GLOW FIX): the old r10 disc was the
                  same colour as the gem, no gradient — a flat slightly
                  larger blue disc. Now a r14 radialGradient glow,
                  light centre fading out, pulsing. */}
              {glowDisc(handRx + 19, 85, 10.5, `url(#${id('glowGem')})`, gemLight)}
              <polygon points={`${handRx + 19},76 ${handRx + 21.2},81 ${handRx + 26.5},81.4 ${handRx + 22.4},84.6 ${handRx + 23.8},89.8 ${handRx + 19},86.8 ${handRx + 14.2},89.8 ${handRx + 15.6},84.6 ${handRx + 11.5},81.4 ${handRx + 16.8},81`} fill={GOLD} stroke="#8a6d00" strokeWidth="1" strokeLinejoin="round" />
              <path d={`M${handRx + 8} 78 q3 -3 6 0 M${handRx + 30} 78 q-3 -3 -6 0`} fill="none" stroke={GOLD} strokeWidth="1.5" opacity="0.9" strokeLinecap="round" />
              <circle cx={handRx + 19} cy="85" r="2.6" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1.2" />
              <path d={`M${handRx + 15} 82 L${handRx + 19} 80 L${handRx + 23} 82 L${handRx + 19} 90 Z`} fill="#fff" opacity="0.3" />
              <path d={`M${handRx + 8} 73 L${handRx + 30} 73`} stroke="#fff" strokeWidth="1.6" opacity="0.55" strokeLinecap="round" />
              {/* POSE (Guardian): sword RAISED — blade up-left at -38
                  about the grip point (handLx, 90), so the hand stays
                  on the grip and the blade points up, ready, instead
                  of hanging down at -12. SWORD HIGHER (Derek, Nov 25
                  12:59 PM: "a good guardian action stance would just
                  be holding the sword a bit higher"): -48 -> -38, so
                  the blade is ~8° more upright and the tip sits ~5
                  units higher, without swinging onto the face. The
                  pommel gem stays IN the gold cap at (handLx,97.8). */}
              {!equippedWeapon && (
              <g transform={`rotate(-38 ${handLx} 90)`}>
              {/* Sword, image-left: blade with fuller line, gold
                  crossguard, wrapped grip, gem in the pommel */}
                <rect x={handLx - 3} y="40" width="6" height="44" rx="3" fill={`url(#${id('steelGrad')})`} stroke={STEEL_DARK} strokeWidth="1.5" /><rect className="guardian-glint" x={handLx - 1.6} y="42" width="1.6" height="20" rx="0.8" fill="#fff" opacity="0.85" />
                <rect x={handLx - 1} y="42" width="1.8" height="38" fill="#fff" opacity="0.7" />
                <rect x={handLx + 0.9} y="44" width="1.1" height="34" fill={STEEL_DARK} opacity="0.55" />
                <rect x={handLx - 10} y="82" width="20" height="6" rx="3" fill={`url(#${id('goldGrad')})`} stroke={GOLD_DARK} strokeWidth="1.5" />
                <circle cx={handLx} cy="85" r="2" fill={gem} stroke="#fff" strokeWidth="0.8" />
                {/* Grip, BOLDER wrap — the old thin lines were invisible
                    at preview size live (grip read as solid brown). */}
                <rect x={handLx - 4.5} y="88" width="9" height="8" rx="3" fill={WOOD} />
                <path d={`M${handLx - 4.5} 90 L${handLx + 4.5} 92 M${handLx - 4.5} 93 L${handLx + 4.5} 95`} stroke={WOOD_DARK} strokeWidth="2.5" />
                {/* Sword pommel — SWORD BOTTOM FIX (Derek, Nov 24
                    7:58 AM: "The bottom of the sword got moved to a
                    weird spot"). The crotch-glow fix moved the gem to
                    the LEFT TIP of the crossguard (handLx-9,85), but
                    after the -48° pose rotation that renders at
                    ~(handLx-10,93) — ~10 units left and ~6 below the
                    fist, hanging off the end of a 6-unit-thick bar, so
                    it read as a blue dot floating left of the hand.
                    And the grip bottom was a bare brown stub rendering
                    at ~(handLx+8,97), dangling down-right toward the
                    belt. The gem belongs on the POMMEL, on the sword
                    axis just below the fist: grip shortened to end at
                    y96, gold pommel cap at y95-100.5, gem set in the
                    cap at (handLx,97.8), rendering at ~(handLx+5,96)
                    at the -38° raise — on the grip axis, attached via
                    cap and grip to the hand. NO glow disc: a pommel
                    gem is solid, and the old r12 disc is what glowed
                    in the crotch. */}
                <rect x={handLx - 5.5} y="95" width="11" height="5.5" rx="2.5" fill={`url(#${id('goldGrad')})`} stroke={GOLD_DARK} strokeWidth="1.5" />
                <circle cx={handLx} cy="97.8" r="3" fill={gem} stroke="#fff" strokeWidth="1.5" />
              </g>
              )}
            </g>
          )}
          {!equippedWeapon && g.classId === 'Ranger' && (
            <g>
              {/* Bow, image-right hand: flat brown arc, string, arrow with
                  fletching and a GLOWING tip (gem glow — a spell-like
                  effect, not a halo). */}
              {/* POSE (Ranger): bow DRAWN — the string is pulled back
                  in a V to the left hand, and the arrow is a long
                  shaft from the fletching at that hand to a tip 30
                  units past the bow, instead of a short arrow with
                  a straight vertical string. BOW RAISED (Derek, Nov
                  23 6:44 PM): the grip is now at shoulder height
                  (bowY 60, arc y38-82) instead of the waist (y90),
                  so the bow is held high and the arrow runs across
                  the upper chest, just above the chest gem. */}
              <path d={`M${handRx} ${bowTopY} Q${handRx + 28} ${bowY} ${handRx} ${bowBottomY}`} fill="none" stroke={WOOD} strokeWidth="4.5" strokeLinecap="round" />
              <path d={`M${handRx} ${bowTopY} Q${handRx + 22} ${bowY} ${handRx} ${bowBottomY}`} fill="none" stroke="#a8763e" strokeWidth="2" strokeLinecap="round" />
              <line x1={handRx} y1={bowTopY} x2={handLx + 4} y2={bowY} stroke="#e8e2d4" strokeWidth="2" />
              <line x1={handRx} y1={bowBottomY} x2={handLx + 4} y2={bowY} stroke="#e8e2d4" strokeWidth="2" />
              <path d={`M${handRx - 3} ${bowY - 4} L${handRx + 3} ${bowY - 4} M${handRx - 3} ${bowY + 4} L${handRx + 3} ${bowY + 4}`} stroke={WOOD_DARK} strokeWidth="2" />
              <path d={`M${handRx + 6} ${bowTopY + 8} Q${handRx + 20} ${bowY - 12} ${handRx + 24} ${bowY} M${handRx + 24} ${bowY} Q${handRx + 20} ${bowY + 12} ${handRx + 6} ${bowBottomY - 8}`} fill="none" stroke="#d9b078" strokeWidth="1.6" opacity="0.8" strokeLinecap="round" />
              <line x1={handLx + 4} y1={bowY} x2={handRx + 30} y2={bowY} stroke={gem} strokeWidth="3.5" strokeLinecap="round" />
              <polygon points={`${handRx + 30},${bowY} ${handRx + 23},${bowY - 3} ${handRx + 23},${bowY + 3}`} fill={STEEL_DARK} />
              {/* Arrow tip GLOW (GLOW FIX): the old r6 disc was a
                  ~3px pale-blue dot at 100px, not a glow. Now a r12
                  radialGradient glow, pulsing, around the arrowhead. */}
              {glowDisc(handRx + 30, bowY, 14, `url(#${id('glowGem')})`, gemLight)}
              {/* Fletching, BIG — the old small white triangle was
                  invisible at preview size live. A large white feather
                  at the arrow tail, with a second smaller one. */}
              <polygon points={`${handLx + 6},${bowY} ${handLx - 9},${bowY - 6} ${handLx - 9},${bowY + 6}`} fill="#fff" opacity="0.9" />
              <polygon points={`${handLx + 6},${bowY} ${handLx - 5},${bowY + 2} ${handLx - 5},${bowY + 8}`} fill="#dfe8f0" opacity="0.9" />
            </g>
          )}
          {/* POSE (Spellweaver): staff RAISED — tilted +8° about the
              grip point (handRx-2, 90), so the top swings up/RIGHT
              and the foot stays planted on the ground. It WAS -8°,
              but -8° swings a point above the grip LEFT (measured
              Nov 23 10:11 PM diagnosis: the old comment claiming
              -8° swings the top right was backwards), which pulled
              the orb ~9 units left onto the hat brim — the live
              Nov 23 7:09 PM check found the orb sitting on the
              hat's lower right at brim height. +8° with ox =
              handRx+24 lands the orb ~10 units clear of the brim
              tip (brim rx33, tips x67/133). The grip, the fist,
              and the face-clearance fix are untouched. */}
          {!equippedWeapon && g.classId === 'Spellweaver' && (
            <g transform={`rotate(8 ${handRx - 2} 90)`}>{wizardStaff(gem, gem)}</g>
          )}
          {/* Hands, drawn LAST over the weapon grips, so every weapon
              reads as held. Skin circles with a dark outline.
              HAND FIX (Derek, Nov 23 4:27 PM: "The arms have weird
              circles on it too"): the generic hands were perfect
              skin circles (r5-5.5) with a thick 1.5-unit dark ring,
              centred at y90 — just BELOW the sleeve ends (y88-89) —
              so they read as detached beige discs / buttons at the
              waist. Now centred at y87, so the top half of the hand
              overlaps the sleeve end and the hand emerges FROM the
              sleeve, and the outline is now only a BOTTOM half-arc
              (1 unit) under the hand — the top of the hand has no
              ring at all, so it merges into the sleeve instead of
              reading as a closed coin. Staff-mode left hand moved
              the same way (88 -> 87, same half-arc); the finger
              capsules are untouched.
              EXCEPT the shield hand: when a shield covers the right
              hand (class Guardian shield, or an equipped shield),
              the hand is BEHIND the shield and must NOT show on the
              shield face, so it is omitted here — see
              shieldCoversRightHand above.
              STAFF GRIP (Derek, Nov 23 11:26 AM: fix the hand grip;
              live Nov 23 10:09 AM: "3-4px gap between the pale hand
              circle and the brown shaft, no fingers wrapping it",
              other hand also detached): the generic hand sat at
              (handRx,90) while the shaft centreline at the grip is
              (handRx-2,90) and bends LEFT above it, so the hand's
              right half hung in air and its thick dark ring read as
              a separator. In staff mode the right hand is a FIST
              centred ON the shaft centreline at the grip (handRx-2,
              90), wider than the shaft (rx7.5 vs shaft half-width
              ~7), thin outline (1, not 1.5), with three finger
              lines across the shaft in darkened skin, so it reads
              as fingers wrapping the wood. The left hand moves up
              2 units onto the sleeve end (cy88, r+0.5) so it is not
              detached at the waist either. Other classes keep the
              generic hands exactly as before (they passed live).
              FINGERS v6 (Derek, Nov 23 2:54 PM: "the fingers look
              really big"): the v5 capsules were 11.5 wide x 3.5 tall
              with a 5-wide palm column — bounding box 15 x 13.5,
              ~1.4x a generic hand (10-11 across), and at live size
              they read as a big block. V6 shrinks them ~30% in skin
              area: capsules 9.5 wide x 3.0 tall (y84.7/89.0/93.3,
              gaps 1.3, total height 11.6), palm column 4 wide x
              11.6, bounding box 12 x 11.6 — proportionate to the
              hand and the shaft, fingertips ending ~3 units short
              of the shaft's far edge so wood shows on the right
              and the grip still reads as wrapping. NOT back to
              thin lines (v4, invisible) — the capsules stay
              structural, just smaller. */}
          {isStaffGrip ? (
            <g>
              {/* POSE (Spellweaver): casting hand — out to the left at
                  (handLx-10, 62), on the end of the raised casting
                  arm, with a small glow in the palm. The bottom
                  half-arc outline stays, so it reads as a palm, not
                  a closed coin. */}
              {castHand && glowDisc(castHand.x, castHand.y, 11, `url(#${id('glowGem')})`, gemLight)}
              <circle cx={castHand ? castHand.x : handLx} cy={castHand ? castHand.y : 87} r={handR + 0.5} fill={`url(#${id('skinGrad')})`} />
              <path d={`M${(castHand ? castHand.x : handLx) - handR - 0.5} ${castHand ? castHand.y : 87} A${handR + 0.5} ${handR + 0.5} 0 0 0 ${(castHand ? castHand.x : handLx) + handR + 0.5} ${castHand ? castHand.y : 87}`} fill="none" stroke={dark} strokeWidth="1" strokeLinecap="round" />
              {/* Palm column (left / body side), joins the fingers. */}
              <rect x={handRx - 10.5} y="84.7" width="4" height="11.6" rx="1.8" fill={`url(#${id('skinGrad')})`} stroke={skinIsDark ? '#ffe3c2' : dark} strokeWidth="1.2" />
              {/* Three finger capsules across the shaft; the 1.3-unit
                  gaps between them show the dark wood shaft, so the
                  fingers read as separate bands wrapping the wood. */}
              <rect x={handRx - 7.5} y="84.7" width="9.5" height="3" rx="1.5" fill={`url(#${id('skinGrad')})`} stroke={skinIsDark ? '#ffe3c2' : dark} strokeWidth="1" />
              <rect x={handRx - 7.5} y="89" width="9.5" height="3" rx="1.5" fill={`url(#${id('skinGrad')})`} stroke={skinIsDark ? '#ffe3c2' : dark} strokeWidth="1" />
              <rect x={handRx - 7.5} y="93.3" width="9.5" height="3" rx="1.5" fill={`url(#${id('skinGrad')})`} stroke={skinIsDark ? '#ffe3c2' : dark} strokeWidth="1" />
            </g>
          ) : (
            <g>
              {/* POSE (Spellweaver, no staff equipped): same casting
                  hand as the staff branch. With an equipped weapon
                  the left hand stays on its weapon, so the casting
                  hand only applies when no weapon is equipped. */}
              {castHand && !equippedWeapon && glowDisc(castHand.x, castHand.y, 11, `url(#${id('glowGem')})`, gemLight)}
              {/* Ranger raised bow: the left (draw) hand sits at the
                  string V (handLx+4, 60) and the right hand grips
                  the bow at (handRx, 60) — both on the raised sleeves
                  above, never floating at the waist. */}
              <circle cx={castHand && !equippedWeapon ? castHand.x : rangerBowRaised ? handLx + 4 : handLx} cy={castHand && !equippedWeapon ? castHand.y : rangerBowRaised ? 60 : 87} r={handR} fill={`url(#${id('skinGrad')})`} />
              <path d={`M${(castHand && !equippedWeapon ? castHand.x : rangerBowRaised ? handLx + 4 : handLx) - handR} ${castHand && !equippedWeapon ? castHand.y : rangerBowRaised ? 60 : 87} A${handR} ${handR} 0 0 0 ${(castHand && !equippedWeapon ? castHand.x : rangerBowRaised ? handLx + 4 : handLx) + handR} ${castHand && !equippedWeapon ? castHand.y : rangerBowRaised ? 60 : 87}`} fill="none" stroke={dark} strokeWidth="1" strokeLinecap="round" />
              {!shieldCoversRightHand && (
                <g>
                  <circle cx={handRx} cy={rangerBowRaised ? 60 : 87} r={handR} fill={`url(#${id('skinGrad')})`} />
                  <path d={`M${handRx - handR} ${rangerBowRaised ? 60 : 87} A${handR} ${handR} 0 0 0 ${handRx + handR} ${rangerBowRaised ? 60 : 87}`} fill="none" stroke={dark} strokeWidth="1" strokeLinecap="round" />
                </g>
              )}
            </g>
          )}
          {/* Puppet emote overlays (Dec 20, 2026): true elbow-bent
              forearms for flex/thumbs/point/wave/cheer, drawn over
              the sleeve so the bend reads at 96px; class-special art
              (shield slam shield, bow-draw bow+arrow, cast staff orb)
              for classes whose class weapon is not already that art;
              small effects per emote. Weapons/gear stay equipped and
              visible underneath except where the overlay arm covers
              the sleeve, so gear fits never break. */}
          {(resolvedAction === 'flex' || resolvedAction === 'cheer') && (
            <g>
              {[-1, 1].map((dir) => {
                const sx = 100 + dir * (isFemale ? 17 : 21);
                const ex = 100 + dir * (isFemale ? 34 : 38);
                const fx = 100 + dir * (resolvedAction === 'flex' ? (isFemale ? 37 : 41) : (isFemale ? 30 : 34));
                const fy = resolvedAction === 'flex' ? 36 : 30;
                return (
                  <g key={dir} className={dir < 0 ? 'puppet-elbow-l' : 'puppet-elbow-r'}>
                    <path d={`M${sx} 54 Q${ex} 58 ${ex} 72`} fill="none" stroke={`url(#${id('armGrad')})`} strokeWidth="13" strokeLinecap="round" />
                    <path d={`M${sx} 54 Q${ex} 58 ${ex} 72`} fill="none" stroke={armDark} strokeWidth="13" strokeLinecap="round" opacity="0.18" />
                    {resolvedAction === 'flex' && <ellipse cx={100 + dir * (isFemale ? 27 : 31)} cy="58" rx="10" ry="8" fill={`url(#${id('armGrad')})`} stroke={armDark} strokeWidth="2" transform={`rotate(${dir * -24} ${100 + dir * (isFemale ? 27 : 31)} 58)`} />}
                    <path d={`M${ex} 72 Q${ex + dir * 2} 54 ${fx} ${fy + 6}`} fill="none" stroke={dark} strokeWidth="11.5" strokeLinecap="round" />
                    <path d={`M${ex} 72 Q${ex + dir * 2} 54 ${fx} ${fy + 6}`} fill="none" stroke={SKIN} strokeWidth="8.5" strokeLinecap="round" />
                    <circle cx={ex} cy="72" r="6.5" fill={`url(#${id('armGrad')})`} stroke={armDark} strokeWidth="2" />
                    <circle cx={fx} cy={fy} r="6.5" fill={`url(#${id('skinGrad')})`} stroke={dark} strokeWidth="1.4" />
                    {resolvedAction === 'cheer' && <path d={`M${fx - 4} ${fy - 5} L${fx - 6} ${fy - 12} M${fx} ${fy - 6} L${fx} ${fy - 14} M${fx + 4} ${fy - 5} L${fx + 6} ${fy - 12}`} stroke={SKIN} strokeWidth="3.4" strokeLinecap="round" />}
                  </g>
                );
              })}
            </g>
          )}
          {resolvedAction === 'thumbs' && (
            <g className="puppet-elbow-r">
              <path d={`M${isFemale ? 117 : 121} 54 Q${isFemale ? 134 : 138} 60 ${isFemale ? 134 : 138} 74`} fill="none" stroke={`url(#${id('armGrad')})`} strokeWidth="13" strokeLinecap="round" />
              <path d={`M${isFemale ? 134 : 138} 74 Q${isFemale ? 136 : 140} 58 ${isFemale ? 132 : 136} 48`} fill="none" stroke={dark} strokeWidth="11.5" strokeLinecap="round" />
              <path d={`M${isFemale ? 134 : 138} 74 Q${isFemale ? 136 : 140} 58 ${isFemale ? 132 : 136} 48`} fill="none" stroke={SKIN} strokeWidth="8.5" strokeLinecap="round" />
              <circle cx={isFemale ? 134 : 138} cy="74" r="6.5" fill={`url(#${id('armGrad')})`} stroke={armDark} strokeWidth="2" />
              {/* Fist with thumb up, one silhouette, dark outline so it
                  reads at 96px and never as a blob on the cheek. */}
              <path d={`M${isFemale ? 124 : 128} 50 L${isFemale ? 124 : 128} 42 Q${isFemale ? 124 : 128} 38 ${isFemale ? 128 : 132} 38 L${isFemale ? 128 : 132} 30 Q${isFemale ? 128 : 132} 25 ${isFemale ? 133 : 137} 25 Q${isFemale ? 138 : 142} 25 ${isFemale ? 138 : 142} 30 L${isFemale ? 138 : 142} 38 L${isFemale ? 140 : 144} 38 Q${isFemale ? 144 : 148} 38 ${isFemale ? 144 : 148} 42 L${isFemale ? 144 : 148} 50 Z`} fill={SKIN} stroke={dark} strokeWidth="1.6" strokeLinejoin="round" />
            </g>
          )}
          {resolvedAction === 'wave' && (
            <g className="puppet-wave-arm">
              <path d={`M${isFemale ? 117 : 121} 54 Q${isFemale ? 133 : 137} 58 ${isFemale ? 134 : 138} 70`} fill="none" stroke={`url(#${id('armGrad')})`} strokeWidth="13" strokeLinecap="round" />
              <path d={`M${isFemale ? 134 : 138} 70 Q${isFemale ? 140 : 144} 50 ${isFemale ? 138 : 142} 34`} fill="none" stroke={dark} strokeWidth="11.5" strokeLinecap="round" />
              <path d={`M${isFemale ? 134 : 138} 70 Q${isFemale ? 140 : 144} 50 ${isFemale ? 138 : 142} 34`} fill="none" stroke={SKIN} strokeWidth="8.5" strokeLinecap="round" />
              <circle cx={isFemale ? 134 : 138} cy="70" r="6.5" fill={`url(#${id('armGrad')})`} stroke={armDark} strokeWidth="2" />
              <circle cx={isFemale ? 138 : 142} cy="32" r="7.5" fill={`url(#${id('skinGrad')})`} stroke={dark} strokeWidth="1.4" />
              <path d={`M${isFemale ? 132 : 136} 27 L${isFemale ? 128 : 132} 17 M${isFemale ? 138 : 142} 25 L${isFemale ? 138 : 142} 14 M${isFemale ? 144 : 148} 27 L${isFemale ? 148 : 152} 17`} stroke={SKIN} strokeWidth="3.6" strokeLinecap="round" />
            </g>
          )}
          {resolvedAction === 'point' && (
            <g className="puppet-point-arm">
              <path d={`M${isFemale ? 83 : 79} 56 Q${isFemale ? 62 : 58} 58 ${isFemale ? 48 : 44} 62`} fill="none" stroke={`url(#${id('armGrad')})`} strokeWidth="13" strokeLinecap="round" />
              <path d={`M${isFemale ? 52 : 48} 62 L${isFemale ? 36 : 32} 64`} stroke={SKIN} strokeWidth="8" strokeLinecap="round" />
              <circle cx={isFemale ? 50 : 46} cy="62" r="6" fill={`url(#${id('skinGrad')})`} stroke={dark} strokeWidth="1.4" />
              <path d={`M${isFemale ? 44 : 40} 63 L${isFemale ? 30 : 26} 64`} stroke={SKIN} strokeWidth="4" strokeLinecap="round" />
            </g>
          )}
          {resolvedAction === 'block' && (
            <g className="puppet-block-shield">
              <path d="M74 58 L126 58 L126 92 Q100 116 74 92 Z" fill={`url(#${id('steelGrad')})`} stroke={`url(#${id('goldGrad')})`} strokeWidth="4" strokeLinejoin="round" />
              <path d="M82 66 L118 66 L118 90 Q100 106 82 90 Z" fill={`url(#${id('mainGrad')})`} opacity="0.96" />
              {glowDisc(100, 84, 13, `url(#${id('glowGem')})`, gemLight)}
              <circle cx="100" cy="84" r="6.5" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1.6" />
              <path d="M80 62 L120 62" stroke="#fff" strokeWidth="2" opacity="0.6" strokeLinecap="round" />
            </g>
          )}
          {resolvedAction === 'shield-slam' && (
            <g>
              <g className="puppet-slam-shield">
                <path d="M112 66 L152 66 L152 96 Q132 116 112 96 Z" fill={`url(#${id('steelGrad')})`} stroke={`url(#${id('goldGrad')})`} strokeWidth="4" strokeLinejoin="round" />
                <path d="M119 73 L145 73 L145 94 Q132 108 119 94 Z" fill={`url(#${id('mainGrad')})`} opacity="0.96" />
                {glowDisc(132, 88, 12, `url(#${id('glowGem')})`, gemLight)}
                <circle cx="132" cy="88" r="6" fill={`url(#${id('gemGrad')})`} stroke="#fff" strokeWidth="1.6" />
              </g>
              <g className="puppet-impact" fill="none" stroke={GOLD} strokeWidth="3" strokeLinecap="round">
                <path d="M104 140 Q132 128 160 140" />
                <path d="M112 148 Q132 140 152 148" opacity="0.7" />
                <path d="M120 132 L114 124 M132 130 L132 121 M144 132 L150 124" />
              </g>
            </g>
          )}
          {resolvedAction === 'bow-draw' && !rangerBowRaised && (
            <g className="puppet-bowdraw">
              {/* Bow + drawn arrow art (same bold arc/string/arrow as
                  the equipped bow, QA Dec 20) for Guardian/Spellweaver
                  or an equipped-weapon Ranger. */}
              <path d={`M${handRx + 8} 38 Q${handRx + 42} 82 ${handRx + 8} 126`} fill="none" stroke="#8a5a2b" strokeWidth="7" strokeLinecap="round" />
              <path d={`M${handRx + 8} 38 Q${handRx + 36} 82 ${handRx + 8} 126`} fill="none" stroke="#d9b078" strokeWidth="2.6" strokeLinecap="round" />
              <line x1={handRx + 8} y1="38" x2={handLx + 2} y2="82" stroke="#ffffff" strokeWidth="2.4" />
              <line x1={handRx + 8} y1="126" x2={handLx + 2} y2="82" stroke="#ffffff" strokeWidth="2.4" />
              <line x1={handLx + 2} y1="82" x2={handRx + 34} y2="82" stroke={gem} strokeWidth="4" strokeLinecap="round" />
              <polygon points={`${handRx + 37},82 ${handRx + 28},78 ${handRx + 28},86`} fill={STEEL_DARK} />
              {glowDisc(handRx + 34, 82, 13, `url(#${id('glowGem')})`, gemLight)}
              <polygon points={`${handLx + 4},82 ${handLx - 10},76 ${handLx - 10},88`} fill="#fff" opacity="0.95" />
              <circle cx={handRx} cy="82" r={handR} fill={`url(#${id('skinGrad')})`} stroke={dark} strokeWidth="1" />
              <circle cx={handLx + 2} cy="82" r={handR} fill={`url(#${id('skinGrad')})`} stroke={dark} strokeWidth="1" />
            </g>
          )}
          {resolvedAction === 'cast' && (
            <g className="puppet-cast-fx">
              {!(g.classId === 'Spellweaver' && !equippedWeapon) && equippedWeaponKind !== 'staff' && (
                <g transform={`rotate(8 ${handRx - 2} 90)`}>{wizardStaff(gem, gem)}</g>
              )}
              {glowDisc(handRx + 22, 30, 20, `url(#${id('glowGem')})`, gemLight)}
              <g fill={gemLight}>
                <path className="guardian-sparkle" d="M150 18 l2.4 6 6 2.4 -6 2.4 -2.4 6 -2.4 -6 -6 -2.4 6 -2.4 Z" />
                <path className="guardian-sparkle" style={{ animationDelay: '0.5s' }} d="M52 34 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z" />
                <circle cx="162" cy="52" r="3" />
                <circle cx="44" cy="66" r="2.6" />
              </g>
              <path d="M58 88 Q78 70 96 84 Q114 98 140 76" fill="none" stroke={gemLight} strokeWidth="3" strokeLinecap="round" opacity="0.8" strokeDasharray="1 7" />
            </g>
          )}
          {resolvedAction === 'kneel' && (
            <g>
              {/* One knee down: bent shin + boot over the leg bottoms,
                  figure group drops via CSS so it reads kneeling/rest,
                  not standing shorter. No line crosses the legs. */}
              <path d="M84 118 Q76 134 84 146 L112 146 Q118 146 116 138 Q104 130 96 120 Z" fill={`url(#${id('legGrad')})`} stroke={legDark} strokeWidth="2" strokeLinejoin="round" />
              <ellipse cx="116" cy="149" rx="11" ry="4.5" fill={BOOT} />
              <circle cx="84" cy="140" r="9" fill={`url(#${id('legGrad')})`} stroke={legDark} strokeWidth="2" />
              <path d="M76 140 L94 140" stroke="#d9a441" strokeWidth="4" strokeLinecap="round" />
            </g>
          )}
          {(resolvedAction === 'levelup' || resolvedAction === 'celebrate' || resolvedAction === 'spin' || resolvedAction === 'jump' || resolvedAction === 'dance') && (
            <g className="puppet-fx" fill={resolvedAction === 'levelup' ? '#f2d878' : gemLight}>
              {resolvedAction === 'levelup' && <ellipse cx="100" cy="92" rx="62" ry="74" fill={`url(#${id('glowGem')})`} opacity="0.65" />}
              <path className="guardian-sparkle" d="M46 40 l2.6 6.5 6.5 2.6 -6.5 2.6 -2.6 6.5 -2.6 -6.5 -6.5 -2.6 6.5 -2.6 Z" />
              <path className="guardian-sparkle" style={{ animationDelay: '0.4s' }} d="M154 34 l2.2 5.5 5.5 2.2 -5.5 2.2 -2.2 5.5 -2.2 -5.5 -5.5 -2.2 5.5 -2.2 Z" />
              <path className="guardian-sparkle" style={{ animationDelay: '0.8s' }} d="M160 96 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z" />
              <circle cx="40" cy="92" r="3" />
              <circle cx="100" cy="14" r="3.2" />
              {resolvedAction === 'dance' && (
                <g fill="#124571" stroke="#124571" strokeWidth="2.4" strokeLinecap="round">
                  <path d="M42 34 L42 50 M42 34 Q50 32 54 38" fill="none" />
                  <ellipse cx="38" cy="51" rx="5" ry="3.6" transform="rotate(-18 38 51)" />
                  <path d="M160 48 L160 62 M160 48 Q167 46 170 51" fill="none" />
                  <ellipse cx="156" cy="63" rx="4.4" ry="3.2" transform="rotate(-18 156 63)" />
                </g>
              )}
            </g>
          )}
          {resolvedAction === 'hurt' && (
            <g className="puppet-fx" stroke="#c94f4f" strokeWidth="3" strokeLinecap="round">
              <path d="M42 52 L54 64 M54 52 L42 64" />
              <path d="M148 44 L158 54 M158 44 L148 54" opacity="0.75" />
            </g>
          )}
          {resolvedAction === 'spin' && (
            <g className="puppet-fx" fill="none" stroke={GOLD} strokeWidth="3.4" strokeLinecap="round">
              <path d="M42 66 Q58 38 92 34" />
              <path d="M158 122 Q142 150 108 154" />
              <path d="M92 34 L84 30 M92 34 L88 42 M108 154 L116 158 M108 154 L112 146" />
            </g>
          )}
          {(resolvedAction === 'taunt' || resolvedAction === 'determined') && (
            <g className="puppet-fx" stroke={GOLD} strokeWidth="3" strokeLinecap="round">
              <path d="M40 44 L48 54 M160 44 L152 54" />
              <path d="M34 66 L46 70 M166 66 L154 70" opacity="0.7" />
            </g>
          )}
          {resolvedAction === 'sad' && (
            <g className="puppet-fx" fill="#4a90c2">
              <path d="M52 36 Q58 46 52 52 Q46 46 52 36 Z" />
              <path d="M150 30 Q155 38 150 43 Q145 38 150 30 Z" opacity="0.75" />
            </g>
          )}
          {resolvedAction === 'bow' && (
            <g className="puppet-fx" fill="none" stroke={GOLD} strokeWidth="3" strokeLinecap="round">
              <path d="M56 30 Q100 16 144 30" />
              <path d="M144 30 L136 28 M144 30 L140 38" />
            </g>
          )}
          {resolvedAction === 'attack' && (
            <path className="puppet-slash" d="M38 118 Q74 62 132 40" fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
          )}
          </g>
        </g>
        </g>
        </g>
      </svg>
      <p className="guardian-caption">
        {caption}
        {backSlot && ` · ${backItemName(g.classId, backSlot)}`}
        {showCrown && ' · Crown'}
      </p>
      {(equippedWeapon || equippedArmors.length > 0) && (
        <p className="small" style={{ margin: '2px 0 0' }}>
          {equippedWeapon ? `Wielding ${equippedWeapon.name}` : ''}
          {equippedWeapon && equippedArmors.length > 0 ? ' · ' : ''}
          {equippedArmors.length > 0 ? `Wearing ${equippedArmors.map((a) => a.name).join(', ')}` : ''}
        </p>
      )}
      <p className="small muted" style={{ margin: '2px 0 0' }}>{SCENE_LABEL[scene]}</p>
    </div>
  );
}
