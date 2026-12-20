import { useEffect, useRef, useState } from 'react';
import type { Ctx } from '../App';
import { ARMOR, CLASSES, CLASS_GOOD_FOR, CLASS_WORKOUT_FOCUS } from '../lib/data';
import type { ArmorPiece } from '../lib/types';
import { assessmentApproved, earnedArmorIds, earnedBackItemSlots, levelForXp, phaseForDoc, titleForLevel, weaponStatsForDoc } from '../lib/store';
import { pickerSpells, rarityOf, sanitizeLoadout, spellDisplayName, spellSlots, spellUnlocked, starterWeaponStats, weaponStats, weaponStatsLine } from '../lib/combat';
import type { WeaponStats } from '../lib/combat';
import { SpellIcon } from './SpellIcon';
import { newGearIds } from '../lib/badges';
import AttentionBadge from './AttentionBadge';
import { armorKind, equipSlot, equippedArmorPieces, equippedWeaponName, weaponKind } from '../lib/equip';
import { showToast } from '../lib/toast';
import type { GuardianState } from '../lib/store';
import type { ClassId } from '../lib/types';
import GuardianAvatar, { type PuppetAction } from './GuardianAvatar';
import AvatarBars from './AvatarBars';
import GuardianEmote, { EMOTES } from './GuardianEmote';
import { GearIcon } from './GearIcon';
import BadgeCosmeticsPicker from './BadgeCosmeticsPicker';
import { equippedCosmetic, sanitizeBadgeCosmetics } from '../lib/badgeCosmetics';
export { GearIcon } from './GearIcon';

// Same color, gem, hair, and build options as onboarding, so a client can
// change after signup what they picked (or skipped) at signup.
import {
  BUILD_OPTIONS,
  COLOR_HEX,
  DEFAULT_HAIR,
  GEM_HEX,
  GUARDIAN_COLORS,
  GUARDIAN_GEMS,
  HAIR_COLORS,
  HAIR_COLOR_HEX,
  HAIR_LABELS,
  HAIR_OPTIONS,
  SKIN_HEX,
  SKIN_TONES,
  BACK_ITEMS,
  BACK_ITEM_SLOTS,
  WING_TO_SLOT,
  hairForLook,
  isBackItemChoice,
  isWingChoice,
} from '../lib/guardianOptions';
import type { BackItemChoice } from '../lib/guardianOptions';
const COLORS = [...GUARDIAN_COLORS];
const GEMS = [...GUARDIAN_GEMS];

const DEFAULT_DRAFT: GuardianState = {
  name: 'Brave Beginner',
  classId: 'Guardian',
  color: 'Navy',
  gem: 'Sapphire',
  cape: true,
  look: 'Female',
  hair: 'Long',
  hairColor: 'Brown',
  build: 'Athletic',
  skinColor: 'Light',
  bodyColor: 'Navy',
  armColor: 'Navy',
  legColor: 'Navy',
  capeColor: 'Crimson',
};


// Male "Long" is long hair with a beard; say so, like Short + beard.
function hairLabel(look: string | undefined, hair: string | undefined): string {
  if (look === 'Male' && hair === 'Long') return 'Long + beard';
  return HAIR_LABELS[hair ?? 'Long'] || hair || 'Long';
}
const CLAMP2 = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' } as const;
const CLAMP1 = { display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' } as const;

// Future stretch week numbers stay hidden in gear how lines: the
// stretch is named, not the week count. Name WHICH stretch, or a
// hidden helm's "that stretch's boss round" says nothing at all.
function scrubHow(how: string): string {
  return how.replace(/the Week (1[3-9]|[2-4][0-9]|5[0-2]) (retest|boss round)/g, (_m, w, kind) => {
    const week = Number(w);
    const stretch = week <= 24 ? 'second' : week <= 36 ? 'third' : week <= 48 ? 'fourth' : 'final';
    return `the ${stretch} stretch's ${kind}`;
  });
}

// The spot a piece equips into, in plain words, so the button says
// what it will replace (a tabard and a chestplate share the chest
// spot; a circlet and a crown share the crown spot).
function equipSpotLabel(piece: ArmorPiece): string {
  const wk = weaponKind(piece);
  if (wk) return wk === 'shield' ? 'shield (weapon spot)' : 'weapon';
  return {
    helm: 'helm', crown: 'crown spot', chest: 'chest spot', boots: 'boots spot',
    cloak: 'cloak spot', hands: 'hands spot', belt: 'belt', pauldrons: 'shoulders spot', trim: 'armor',
  }[armorKind(piece)];
}

// One gear row. Compact by default: name, tier, Earned / Equipped pills,
// and the Equip button. How to earn it and what it does only show when
// the client taps Details, so the vault no longer reads as a wall of
// stats. Hidden Legendary / Mythical pieces keep their old shape: name
// stays "???", only the tier and the way to unlock show.
function GearCard({ piece, earned, equipped, expanded, onToggleEquip, onToggleDetails, compareWeapon }: {
  piece: ArmorPiece;
  earned: boolean;
  equipped?: boolean;
  expanded?: boolean;
  onToggleEquip?: () => void;
  onToggleDetails?: () => void;
  /** Stats of the weapon in hand now, for compare lines. */
  compareWeapon?: WeaponStats;
}) {
  const rarity = rarityOf(piece);
  const stats = weaponKind(piece) ? weaponStats(piece) : null;
  if (!earned && (piece.tier === 'Legendary' || piece.tier === 'Mythical')) {
    return (
      <div className={`gear-item rarity-${rarity.toLowerCase()} gear-hidden`}>
        <span className="gear-shine" aria-hidden />
        {rarity === 'Mythical' && <><span className="gear-sparkle" aria-hidden>✦</span><span className="gear-sparkle second" aria-hidden>✦</span></>}
        <svg width="40" height="40" viewBox="0 0 40 40" role="img" aria-label="Hidden gear" style={{ flexShrink: 0 }}>
          <circle cx="20" cy="20" r="16" fill="none" stroke="#7b2fbe" strokeWidth="2" strokeDasharray="4 3" />
          <text x="20" y="27" textAnchor="middle" fontSize="18" fontWeight="700" fill="#7b2fbe">?</text>
        </svg>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row" style={{ gap: 6 }}>
            <strong>???</strong>
            <span className={`tier-pill tier-${rarity.toLowerCase()}`}>{rarity}</span>
            <span className="tier-pill">Hidden until earned</span>
          </div>
          <p className="small" style={{ margin: '2px 0' }}>To unlock: {scrubHow(piece.how)}</p>
        </div>
      </div>
    );
  }
  return (
    <div className={`gear-item rarity-${rarity.toLowerCase()}${earned ? ' earned' : ''}`}>
      {(rarity === 'Epic' || rarity === 'Legendary' || rarity === 'Mythical') && <span className="gear-shine" aria-hidden />}
      {rarity === 'Mythical' && <span className="gear-sparkle" aria-hidden>✦</span>}
      {rarity === 'Mythical' && <span className="gear-sparkle second" aria-hidden>✦</span>}
      {(rarity === 'Epic' || rarity === 'Legendary') && <span className="gear-sparkle" aria-hidden>✦</span>}
      <GearIcon piece={piece} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="row" style={{ gap: 6 }}>
          <strong>{piece.name}</strong>
          <span className={`tier-pill tier-${rarity.toLowerCase()}`}>{rarity}</span>
          {earned ? <span className="tier-pill tier-earned">Earned</span> : <span className="tier-pill">Not earned yet</span>}
          {equipped && <span className="tier-pill">Equipped</span>}
        </div>
        {expanded && (
          <>
            <p className="small" style={{ margin: '2px 0' }}>{scrubHow(piece.how)}</p>
            <p className="small muted" style={{ margin: 0 }}>Effect: {piece.effect}</p>
            {stats && (
              <div className="weapon-stats" aria-label={`${piece.name} weapon stats`}>
                <p className="small" style={{ margin: '4px 0 0' }}><strong>Weapon stats:</strong> {weaponStatsLine(stats)}</p>
                <p className="small muted" style={{ margin: 0 }}>{stats.special} Power adds damage to every cast. Speed is your crit chance. Crit is extra damage when a crit lands.{stats.mana ? ' Mana comes back on your first cast each day.' : ''}</p>
                {compareWeapon && !equipped && (
                  <p className="small" style={{ margin: '2px 0 0' }}>
                    <strong>Vs {compareWeapon.name} in hand:</strong>{' '}
                    {([
                      ['Power', stats.power - compareWeapon.power],
                      ['Speed', stats.speed - compareWeapon.speed],
                      ['Crit', stats.crit - compareWeapon.crit],
                      ['Mana', stats.mana - compareWeapon.mana],
                    ] as const).map(([label, d]) => `${label} ${d > 0 ? `+${d}` : d < 0 ? `${d}` : 'same'}`).join(' · ')}
                  </p>
                )}
                {equipped && <p className="small" style={{ margin: '2px 0 0' }}>This is the weapon in your hand now. Its stats apply to every cast.</p>}
              </div>
            )}
            {earned && (
              <p className="small" style={{ margin: '4px 0 0' }}><strong>Coach tip:</strong> {piece.tip}</p>
            )}
          </>
        )}
        <div className="row" style={{ gap: 6, marginTop: 6 }}>
          {onToggleDetails && (
            <button type="button" onClick={onToggleDetails} aria-expanded={!!expanded} aria-label={`${expanded ? 'Hide details for' : 'Details for'} ${piece.name}`}>
              {expanded ? 'Hide details' : 'Details'}
            </button>
          )}
          {earned && onToggleEquip && (
            <button type="button" onClick={onToggleEquip} aria-label={`${equipped ? 'Unequip' : 'Equip'} ${piece.name}`}>
              {equipped ? 'Unequip' : `Equip ${equipSpotLabel(piece)}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// Gear groups for the full list, by what the piece is, not by tier or
// set. A piece lands in the first group whose test matches, so every
// piece shows exactly once. Weapons first, then head, chest, legs,
// hands, cloaks, belts and shoulders, then anything left over.
const GEAR_GROUPS: { id: string; label: string; test: (a: ArmorPiece) => boolean }[] = [
  { id: 'weapons', label: 'Weapons', test: (a) => !!weaponKind(a) },
  { id: 'helmets', label: 'Helmets', test: (a) => armorKind(a) === 'helm' || armorKind(a) === 'crown' },
  { id: 'chest', label: 'Chest', test: (a) => armorKind(a) === 'chest' },
  { id: 'boots', label: 'Boots and legs', test: (a) => armorKind(a) === 'boots' },
  { id: 'hands', label: 'Hands', test: (a) => armorKind(a) === 'hands' },
  { id: 'cloaks', label: 'Cloaks', test: (a) => armorKind(a) === 'cloak' },
  { id: 'belt', label: 'Belts and shoulders', test: (a) => armorKind(a) === 'belt' || armorKind(a) === 'pauldrons' },
  { id: 'other', label: 'Other gear', test: () => true },
];

export default function Armor({ ctx }: { ctx: Ctx }) {
  const { doc, update, go } = ctx;
  const [equipAction, setEquipAction] = useState<PuppetAction | null>(null);
  const [previewCast, setPreviewCast] = useState<{ spellId: string; rarity: string; name: string } | null>(null);
  // The "new gear" badge and the top notice stay while you are on this
  // tab, and clear when you leave it: the seen count is only ever raised
  // on unmount. Refs, not the first render's closure, so leaving never
  // writes a stale copy of the profile over newer progress.
  const docRef = useRef(doc);
  docRef.current = doc;
  const updateRef = useRef(update);
  updateRef.current = update;
  useEffect(
    () => () => {
      const d = docRef.current;
      const earned = earnedArmorIds(d).length;
      if (earned > (d.armorSeenCount || 0)) {
        updateRef.current((x) => {
          x.armorSeenCount = earnedArmorIds(x).length;
        });
      }
    },
    [],
  );
  // Earned gear is the union of the recomputed set and the stored
  // ever-earned set (earnedArmorIds), so once earned it is never lost.
  const earned = new Set(earnedArmorIds(doc));
  const rarityEarned = earned;
  const earnedCount = ARMOR.filter((a) => earned.has(a.id) || rarityEarned.has(a.id)).length;
  const next = ARMOR.find((a) => !earned.has(a.id) && !rarityEarned.has(a.id));
  const nextHidden = next && (next.tier === 'Legendary' || next.tier === 'Mythical');
  // Gear view state: the full list stays hidden behind "Show all gear",
  // and one piece at a time shows its details. Nothing is removed.
  const [expandedGearId, setExpandedGearId] = useState<string | null>(null);
  const [gearListOpen, setGearListOpen] = useState(false);
  // Collapsible gear groups (Derek, Dec 20, 2026): each slot is its
  // own white card so nobody scrolls past every weapon to reach
  // boots. Open groups are remembered for the session; with no
  // saved state, groups holding equipped gear start open (or the
  // first group when nothing is equipped).
  const [gearSearch, setGearSearch] = useState('');
  const [gearFilter, setGearFilter] = useState<'all' | 'earned' | 'locked'>('all');
  // Groups the client closed by hand while searching. Search forces
  // matching groups open; without this, tapping one shut snapped
  // straight back open and the control lied.
  const [searchClosedGroups, setSearchClosedGroups] = useState<ReadonlySet<string>>(new Set());
  const gearSearchRef = useRef<HTMLInputElement | null>(null);
  const [openGearGroups, setOpenGearGroups] = useState<Record<string, boolean> | null>(() => {
    try {
      const raw = window.sessionStorage.getItem('al-quest-gear-groups-open');
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      const out: Record<string, boolean> = {};
      for (const g of GEAR_GROUPS) {
        const v = (parsed as Record<string, unknown>)[g.id];
        if (typeof v === 'boolean') out[g.id] = v;
      }
      return Object.keys(out).length ? out : null;
    } catch {
      return null;
    }
  });
  const setGearGroupOpen = (id: string, open: boolean) => {
    setOpenGearGroups((cur) => {
      const next = { ...(cur || {}), [id]: open };
      try { window.sessionStorage.setItem('al-quest-gear-groups-open', JSON.stringify(next)); } catch { /* session only */ }
      return next;
    });
  };
  const setAllGearGroups = (open: boolean) => {
    const next = Object.fromEntries(GEAR_GROUPS.map((g) => [g.id, open]));
    try { window.sessionStorage.setItem('al-quest-gear-groups-open', JSON.stringify(next)); } catch { /* session only */ }
    setOpenGearGroups(next);
  };
  const isEarned = (a: ArmorPiece) => earned.has(a.id) || rarityEarned.has(a.id);
  const equippedIds = new Set([
    ...(doc.guardian?.equippedWeaponId && earned.has(doc.guardian.equippedWeaponId) ? [doc.guardian.equippedWeaponId] : []),
    ...equippedArmorPieces(doc.guardian).filter((p) => earned.has(p.id)).map((p) => p.id),
  ]);
  const gearCardProps = (a: ArmorPiece) => ({
    compareWeapon: weaponStatsForDoc(doc),
    earned: isEarned(a),
    equipped: equippedIds.has(a.id),
    expanded: expandedGearId === a.id,
    onToggleEquip: doc.guardian ? () => toggleEquip(a) : undefined,
    onToggleDetails: () => setExpandedGearId((cur) => (cur === a.id ? null : a.id)),
  });
  // Tier 3, item 44: "Wearing now" only renders when something is
  // equipped. At Level 1 it is empty, and its text duplicates the
  // vault header "Equipped:" line above. "Up next" is deleted: it
  // was just the first 2 unearned pieces, already in "All gear"
  // below, and the vault header already names the next piece
  // ("Next: ..."). Equipped pieces still show in the vault header
  // and in "All gear" (earned-first in each group). This changes
  // Derek's established Gear pattern (Wearing now / Up next /
  // Show all gear) to Wearing now (only when equipped) / All gear.
  // Wearing now: the weapon plus every equipped armor piece, one per
  // kind (Dec 5, 2026: helm, chest, boots, cloak, hands, belt,
  // pauldrons, trim). Full list: grouped by type, earned first in
  // each group, then still to earn.
  const equippedWeapon = ARMOR.find((a) => a.id === doc.guardian?.equippedWeaponId && earned.has(a.id));
  const equippedArmors = equippedArmorPieces(doc.guardian).filter((p) => earned.has(p.id));
  // Collapse (Derek, Nov 28, 2026): the Armor vault starts closed
  // like every other section. It used to stay open while nothing
  // was equipped; the badge on Wearing now below is the signal
  // when new gear is waiting instead.
  // New gear earned and not yet viewed: earnedArmorIds past the
  // seen count, the same computation as the Gear tab badge. The
  // seen count only rises when the client leaves this tab.
  const newGearAttention = newGearIds(doc).length > 0;
  const gearQuery = gearSearch.trim().toLowerCase();
  const gearSearching = gearQuery.length > 0 || gearFilter !== 'all';
  const gearMatches = (a: ArmorPiece, groupLabel: string) => {
    if (gearFilter === 'earned' && !isEarned(a)) return false;
    if (gearFilter === 'locked' && isEarned(a)) return false;
    if (!gearQuery) return true;
    // Hidden Legendary/Mythical names stay hidden in search too.
    const hidden = !isEarned(a) && (a.tier === 'Legendary' || a.tier === 'Mythical');
    // Plain words a beginner types, not just exact piece names:
    // the placeholder says "sword", but every sword-kind piece is
    // named Blade/Greatblade/Shortblade (and the one Sword is a
    // hidden Mythical), so "sword" used to match nothing at all.
    // Kind synonyms never leak a hidden name.
    const wk = weaponKind(a);
    const kindWords = wk
      ? `${wk} weapon ${wk === 'sword' ? 'blade' : ''} ${wk === 'bow' ? 'longbow arrow' : ''}`
      : {
          helm: 'helm helmet', crown: 'crown circlet', chest: 'chest chestplate tabard armor',
          boots: 'boots greaves leggings legs', hands: 'hands gloves gauntlets bracers',
          cloak: 'cloak mantle cape', belt: 'belt', pauldrons: 'pauldrons shoulders', trim: 'trim',
        }[armorKind(a)];
    const hay = [
      hidden ? '???' : a.name, a.tier, groupLabel, kindWords, scrubHow(a.how),
      // Earned pieces can also be found by set and effect; hidden
      // pieces keep both back so search cannot reveal them early.
      hidden ? '' : `${a.set || ''} ${a.effect}`,
      isEarned(a) ? 'earned' : 'locked not earned',
      equippedIds.has(a.id) ? 'equipped wearing' : '',
    ].join(' ').toLowerCase().replace(/['’]/g, '');
    // Every word must match, so "rare boots" and "travelers boots"
    // (no apostrophe) both work instead of matching nothing.
    return gearQuery.replace(/['’]/g, '').split(/\s+/).every((word) => hay.includes(word));
  };
  const gearGroups = GEAR_GROUPS.map((g) => {
    const pieces = ARMOR.filter((a) => GEAR_GROUPS.find((x) => x.test(a))?.id === g.id)
      .sort((x, y) => Number(isEarned(y)) - Number(isEarned(x)));
    const shown = pieces.filter((a) => gearMatches(a, g.label));
    const equippedNames = pieces.filter((a) => equippedIds.has(a.id)).map((a) => a.name);
    return { ...g, pieces, shown, earnedCount: pieces.filter(isEarned).length, equippedNames };
  }).filter((g) => g.pieces.length > 0);
  const gearMatchCount = gearGroups.reduce((n, g) => n + g.shown.length, 0);
  const anyEquippedGroup = gearGroups.some((g) => g.equippedNames.length > 0);
  const gearGroupIsOpen = (g: (typeof gearGroups)[number], index: number) => {
    if (gearSearching) return g.shown.length > 0 && !searchClosedGroups.has(g.id);
    if (openGearGroups && g.id in openGearGroups) return !!openGearGroups[g.id];
    return anyEquippedGroup ? g.equippedNames.length > 0 : index === 0;
  };
  // Back item already showing on the avatar (saved pick, legacy wing
  // pick, or the Level 8 default). It stays selectable in Customize
  // even when earnedBackItemSlots does not list it yet (assessment
  // still pending), so picking "No back item" can never trap the
  // client out of the item their guardian is already wearing.
  const earnedBack = earnedBackItemSlots(doc);
  const backApproved = assessmentApproved(doc);
  const shownBackSlot: BackItemChoice =
    doc.guardian?.backItem
    ?? (doc.guardian?.wing && doc.guardian.wing !== 'none' ? WING_TO_SLOT[doc.guardian.wing] : undefined)
    ?? (doc.guardian?.wing === 'none' ? 'none' : backApproved && levelForXp(doc.xp) >= 8 ? 'level8' : 'none');
  const spellCtxFor = (classId: ClassId) => ({
    classId,
    level: levelForXp(doc.xp),
    badges: doc.badges || [],
    bossesBeaten: Object.values(doc.bossHp || {}).filter((hp) => typeof hp === 'number' && hp <= 0).length,
    phase: phaseForDoc(doc),
  });
  const [showCustomize, setShowCustomize] = useState(false);
  const [draft, setDraft] = useState<GuardianState>(DEFAULT_DRAFT);
  const [customizeMsg, setCustomizeMsg] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [draftStart, setDraftStart] = useState('');
  const [nameError, setNameError] = useState('');
  // Part colors (44 buttons) start folded away like onboarding,
  // unless the saved guardian already uses different part colors.
  const [showPartColors, setShowPartColors] = useState(false);
  // Hair picked for each look, remembered across a Female/Male toggle
  // (same as onboarding): Ponytail -> Male -> Female used to come back
  // as Long because the Male default is invalid for Female.
  const [hairByLook, setHairByLook] = useState<Record<'Female' | 'Male', string>>({
    Female: DEFAULT_HAIR.Female,
    Male: DEFAULT_HAIR.Male,
  });
  const previewRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);
  const customizeBtnRef = useRef<HTMLButtonElement | null>(null);
  const confirmRef = useRef<HTMLDivElement | null>(null);
  // Canonical form for the dirty check: a trailing space in the name,
  // picking the back item already showing (undefined -> explicit), or
  // re-picking a badge cosmetic in a different key order is not a
  // change and must not demand the throw-away confirm. Equipped gear
  // and the legacy color field are not edited here, so they are out.
  const canonicalDraft = (d: GuardianState): string => {
    const picks = d.badgeCosmetics && typeof d.badgeCosmetics === 'object' && !Array.isArray(d.badgeCosmetics)
      ? Object.fromEntries(Object.entries(d.badgeCosmetics).filter(([, v]) => v).sort(([a], [b]) => a.localeCompare(b)))
      : {};
    return JSON.stringify({
      name: d.name.trim().slice(0, 40), classId: d.classId, gem: d.gem, cape: d.cape,
      look: d.look, hair: d.hair, hairColor: d.hairColor, build: d.build,
      skinColor: d.skinColor, bodyColor: d.bodyColor, armColor: d.armColor,
      legColor: d.legColor, capeColor: d.capeColor, mood: d.mood || 'determined',
      backItem: d.backItem ?? shownBackSlot,
      badgeCosmetics: Object.keys(picks).length ? picks : undefined,
      equippedSpellIds: sanitizeLoadout(d.equippedSpellIds, spellCtxFor(d.classId)),
    });
  };
  const customizeDraftKey = `active-life-quest-customize-draft-v1:${encodeURIComponent((doc.email || 'local').toLowerCase())}`;
  const clearPersistedDraft = () => { try { localStorage.removeItem(customizeDraftKey); } catch { /* ignore */ } };
  // Opening Customize scrolls the live preview into view: the card
  // opens below the hero avatar, so without this the tap looked like
  // nothing happened on a phone.
  useEffect(() => {
    if (showCustomize) previewRef.current?.scrollIntoView({ block: 'start' });
  }, [showCustomize]);

  const openCustomize = () => {
    const g = doc.guardian;
    const color = g?.color && COLORS.includes(g.color as typeof COLORS[number]) ? g.color : 'Navy';
    const look = g?.look === 'Male' ? 'Male' : 'Female';
    const part = (v: string | undefined) => (v && COLORS.includes(v as typeof COLORS[number]) ? v : color);
    const startDraft: GuardianState = {
      name: typeof g?.name === 'string' && g.name.trim() ? g.name.slice(0, 40) : 'Brave Beginner',
      classId: (CLASSES.some((c) => c.id === g?.classId) ? g?.classId : 'Guardian') as ClassId,
      color,
      gem: g?.gem && GEMS.includes(g.gem as typeof GEMS[number]) ? g.gem : 'Sapphire',
      cape: typeof g?.cape === 'boolean' ? g.cape : true,
      look,
      hair: hairForLook(look, g?.hair),
      hairColor: g?.hairColor && (HAIR_COLORS as readonly string[]).includes(g.hairColor) ? g.hairColor : 'Brown',
      build: g?.build && BUILD_OPTIONS.includes(g.build) ? g.build : 'Athletic',
      skinColor: g?.skinColor && SKIN_TONES.includes(g.skinColor as typeof SKIN_TONES[number]) ? g.skinColor : 'Light',
      bodyColor: part(g?.bodyColor),
      armColor: part(g?.armColor),
      legColor: part(g?.legColor),
      capeColor: part(g?.capeColor),
      equippedWeaponId: g?.equippedWeaponId,
      equippedArmorByKind: g?.equippedArmorByKind ? { ...g.equippedArmorByKind } : undefined,
      mood: g?.mood || 'determined',
      wing: g?.wing,
      backItem: g?.backItem,
      badgeCosmetics: g?.badgeCosmetics ? { ...g.badgeCosmetics } : undefined,
      equippedSpellIds: sanitizeLoadout(g?.equippedSpellIds, spellCtxFor((CLASSES.some((c) => c.id === g?.classId) ? g?.classId : 'Guardian') as ClassId)),
    };
    // Pick up unsaved customize changes left behind by a tab switch
    // or refresh, but only when they were made against this exact
    // saved guardian. A stale draft against a changed guardian is
    // dropped instead of silently overwriting newer picks.
    let restored: GuardianState | null = null;
    let restoredHair: Record<'Female' | 'Male', string> | null = null;
    let restoredPartColors: boolean | null = null;
    try {
      const raw = localStorage.getItem(customizeDraftKey);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const rec = parsed as { start?: unknown; draft?: unknown; hairByLook?: unknown; showPartColors?: unknown };
        if (rec.start === canonicalDraft(startDraft) && rec.draft && typeof rec.draft === 'object' && !Array.isArray(rec.draft)) {
          // Validate every field against the picker lists. The raw
          // spread used to let a corrupt draft (bogus classId, look,
          // backItem, colors) crash Customize on open
          // (BACK_ITEMS[classId], HAIR_OPTIONS[look]) or leave a
          // picker with nothing checked. Bad fields fall back to
          // the saved guardian; good picks are kept exactly.
          const d = rec.draft as Partial<GuardianState>;
          const pickFrom = <T extends string>(list: readonly T[], v: unknown, fallback: T): T =>
            (typeof v === 'string' && (list as readonly string[]).includes(v) ? v as T : fallback);
          const rLook = d.look === 'Male' || d.look === 'Female' ? d.look : startDraft.look;
          restored = {
            ...startDraft,
            name: typeof d.name === 'string' ? d.name.slice(0, 40) : startDraft.name,
            classId: pickFrom(CLASSES.map((c) => c.id), d.classId, startDraft.classId),
            color: pickFrom(COLORS, d.color, startDraft.color),
            gem: pickFrom(GEMS, d.gem, startDraft.gem),
            cape: typeof d.cape === 'boolean' ? d.cape : startDraft.cape,
            look: rLook,
            hair: hairForLook(rLook, typeof d.hair === 'string' ? d.hair : undefined),
            hairColor: pickFrom(HAIR_COLORS, d.hairColor, startDraft.hairColor || 'Brown'),
            build: pickFrom(BUILD_OPTIONS, d.build, startDraft.build || 'Athletic'),
            skinColor: pickFrom(SKIN_TONES, d.skinColor, startDraft.skinColor || 'Light'),
            bodyColor: pickFrom(COLORS, d.bodyColor, startDraft.bodyColor || startDraft.color),
            armColor: pickFrom(COLORS, d.armColor, startDraft.armColor || startDraft.color),
            legColor: pickFrom(COLORS, d.legColor, startDraft.legColor || startDraft.color),
            capeColor: pickFrom(COLORS, d.capeColor, startDraft.capeColor || startDraft.color),
            mood: EMOTES.some((e) => e.id === d.mood) ? d.mood : startDraft.mood,
            // Back item must also be earned (or the one already
            // showing): a corrupt draft naming a locked slot used
            // to preview and save it locally as if earned. The
            // server strips it on save, but the client must not
            // show a self-granted item in the meantime.
            wing: isWingChoice(d.wing) && (d.wing === 'none' || (earnedBack as string[]).includes(WING_TO_SLOT[d.wing]) || WING_TO_SLOT[d.wing] === shownBackSlot)
              ? d.wing : startDraft.wing,
            backItem: isBackItemChoice(d.backItem) && (d.backItem === 'none' || (earnedBack as string[]).includes(d.backItem) || d.backItem === shownBackSlot)
              ? d.backItem : startDraft.backItem,
            badgeCosmetics: sanitizeBadgeCosmetics(d.badgeCosmetics, doc.badges || []),
            equippedSpellIds: sanitizeLoadout(d.equippedSpellIds, spellCtxFor(pickFrom(CLASSES.map((c) => c.id), d.classId, startDraft.classId))),
            equippedWeaponId: startDraft.equippedWeaponId,
            equippedArmorByKind: startDraft.equippedArmorByKind,
          };
          if (rec.hairByLook && typeof rec.hairByLook === 'object' && !Array.isArray(rec.hairByLook)) {
            const h = rec.hairByLook as Record<string, unknown>;
            restoredHair = {
              Female: hairForLook('Female', typeof h.Female === 'string' ? h.Female : undefined),
              Male: hairForLook('Male', typeof h.Male === 'string' ? h.Male : undefined),
            };
          }
          if (typeof rec.showPartColors === 'boolean') restoredPartColors = rec.showPartColors;
          if (canonicalDraft(restored) === canonicalDraft(startDraft)) restored = null;
        } else {
          clearPersistedDraft();
        }
      }
    } catch { /* corrupt draft: start clean */ }
    setDraft(restored ?? startDraft);
    setDraftStart(canonicalDraft(startDraft));
    setHairByLook(restoredHair ?? {
      Female: look === 'Female' ? startDraft.hair || DEFAULT_HAIR.Female : DEFAULT_HAIR.Female,
      Male: look === 'Male' ? startDraft.hair || DEFAULT_HAIR.Male : DEFAULT_HAIR.Male,
    });
    // Cape is an accent (Crimson on the default Guardian), so a
    // different cape alone does not open the 44-button part picker.
    setShowPartColors(restoredPartColors ?? [startDraft.armColor, startDraft.legColor].some((v) => v !== startDraft.bodyColor));
    setConfirmDiscard(false);
    setNameError('');
    setCustomizeMsg(restored ? 'Picked up your unsaved customize changes from last time. Save guardian to keep them, or Cancel to throw them away.' : '');
    setShowCustomize(true);
  };

  const draftDirty = showCustomize && canonicalDraft(draft) !== draftStart;
  // Unsaved customize changes survive a tab switch or refresh on
  // this device (same promise onboarding makes), and the browser
  // warns before a refresh throws them away.
  useEffect(() => {
    if (!showCustomize) return;
    try {
      if (draftDirty) localStorage.setItem(customizeDraftKey, JSON.stringify({ start: draftStart, draft, hairByLook, showPartColors }));
      else localStorage.removeItem(customizeDraftKey);
    } catch { /* storage unavailable: the form still works this visit */ }
  }, [showCustomize, draftDirty, draft, draftStart, customizeDraftKey, hairByLook, showPartColors]);
  useEffect(() => {
    if (!draftDirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draftDirty]);
  // Focused pickers must scroll clear of the sticky preview however
  // tall it is (long name, Large text). The CSS margin is a fixed
  // guess; measure the real bar and stamp it on this card's controls.
  useEffect(() => {
    if (!showCustomize) return;
    const bar = previewRef.current;
    const card = bar?.parentElement;
    if (!bar || !card) return;
    const stamp = () => {
      // The bar sticks at top: env(safe-area-inset-top), so the
      // margin must include that inset or a focused picker lands
      // underneath the bar on a notched iPhone.
      const margin = `calc(${bar.offsetHeight + 12}px + env(safe-area-inset-top))`;
      card.querySelectorAll('button, input, select, textarea, summary').forEach((el) => {
        (el as HTMLElement).style.scrollMarginTop = margin;
      });
    };
    stamp();
    // Rotation or a system font-size change can grow the bar with
    // no re-render; re-stamp when its height actually changes.
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(stamp);
    ro.observe(bar);
    return () => ro.disconnect();
  });
  useEffect(() => {
    if (confirmDiscard) confirmRef.current?.scrollIntoView({ block: 'center' });
  }, [confirmDiscard]);
  // Closing from the bottom used to strand the client in the gear
  // sections with the confirmation far above. Land back on the hero.
  const closeCustomize = (msg: string) => {
    clearPersistedDraft();
    setShowCustomize(false);
    setConfirmDiscard(false);
    setCustomizeMsg(msg);
    if (msg) showToast(msg);
    requestAnimationFrame(() => {
      heroRef.current?.scrollIntoView({ block: 'start' });
      customizeBtnRef.current?.focus({ preventScroll: true });
    });
  };
  const requestCloseCustomize = () => {
    // While the throw-away confirm is up, Close/Cancel do nothing:
    // only its own buttons decide. A double tap used to fall through
    // to the close below and discard the draft with no confirm at all.
    if (confirmDiscard) return;
    if (draftDirty) {
      setConfirmDiscard(true);
      return;
    }
    closeCustomize('');
  };

  // Equip (Derek, Nov 22 8:53 PM): one weapon slot plus one armor slot
  // PER KIND (Dec 5, 2026). Only earned pieces get a button (GearCard
  // hides it otherwise), so this never equips a locked piece. Tapping
  // an equipped piece unequips it; tapping another piece in the same
  // kind swaps it, and never touches a different kind. The guardian
  // (Classic SVG) changes at once — Today and the Armor preview both
  // render from doc.guardian.
  const toggleEquip = (piece: ArmorPiece) => {
    if (!doc.guardian) return;
    if (!earned.has(piece.id) && !equippedIds.has(piece.id)) return;
    setEquipAction('spin');
    // 2 full spin loops (1.6s each): 2600ms cut the spin mid-squeeze.
    window.setTimeout(() => setEquipAction(null), 3200);
    const slot = equipSlot(piece);
    if (slot === 'weapon') {
      const isEquipped = doc.guardian.equippedWeaponId === piece.id;
      const replaced = !isEquipped && doc.guardian.equippedWeaponId
        ? ARMOR.find((a) => a.id === doc.guardian?.equippedWeaponId)
        : undefined;
      update((d) => {
        if (!d.guardian) return;
        d.guardian.equippedWeaponId = isEquipped ? undefined : piece.id;
      });
      showToast(isEquipped
        ? `Unequipped ${piece.name}. No weapon equipped now.`
        : `Equipped ${piece.name}.${replaced ? ` It replaced ${replaced.name}, which is still yours.` : ''}`);
      return;
    }
    const kind = armorKind(piece);
    const isEquipped = equippedArmorPieces(doc.guardian).some((p) => p.id === piece.id);
    const replaced = !isEquipped
      ? equippedArmorPieces(doc.guardian).find((p) => armorKind(p) === kind)
      : undefined;
    update((d) => {
      if (!d.guardian) return;
      const byKind = { ...(d.guardian.equippedArmorByKind || {}) };
      if (isEquipped) delete byKind[kind];
      else byKind[kind] = piece.id;
      d.guardian.equippedArmorByKind = byKind;
    });
    showToast(isEquipped
      ? `Unequipped ${piece.name}.`
      : `Equipped ${piece.name}.${replaced ? ` It replaced ${replaced.name} in that spot. ${replaced.name} is still yours.` : ''}`);
  };

  return (
    <div>
      {/* Guardian avatar + Customize button stay OUTSIDE the
          collapsible vault (Derek, Nov 27, 2026): the avatar must
          stay visible while customizing, and customization is
          non-negotiable. The vault below collapses; this card
          never does. */}
      <div className="card gold-frame" ref={heroRef}>
        <GuardianAvatar guardian={doc.guardian} level={levelForXp(doc.xp)} size="large" backItemAllowed={backApproved} action={equipAction ?? undefined} label={`${doc.guardian ? `${doc.guardian.name} the ${doc.guardian.classId}` : 'Your guardian'} · Level ${levelForXp(doc.xp)} ${titleForLevel(levelForXp(doc.xp))} · ${doc.xp} XP`} />
        <AvatarBars doc={doc} />
        {/* Name, level, title, and XP ride in the avatar label, once,
            same as every other tab (Dec 17, 2026 dedupe). */}

        <div className="creature">
          <div>
            {doc.guardian ? (
              <p className="small muted">Change class, color, gem, cape, look, skin color, or name in Customize guardian below. Your XP, level, and earned gear stay. Once earned, gear is yours to keep.</p>
            ) : (
              <p className="small"><strong>No guardian picked yet.</strong> Tap Customize guardian, make it yours, then tap Save guardian at the bottom of that box. Nothing is saved until you tap Save guardian.</p>
            )}
            {/* TOGGLE, not open-only: the old handler called
                openCustomize() every time, which always ran
                setShowCustomize(true) — so "Close customize" did
                nothing (and re-initialised the draft). Closing
                discards the unsaved draft, exactly like Cancel. */}
            <button ref={customizeBtnRef} disabled={confirmDiscard} onClick={() => { if (showCustomize) { requestCloseCustomize(); } else { openCustomize(); } }}>
              {showCustomize ? 'Close customize' : 'Customize guardian'}
            </button>
            {showCustomize && draftDirty && !confirmDiscard && <p className="small muted">You have changes that are not saved yet. Tap Save guardian in the customize box below to keep them.</p>}
            {confirmDiscard && <p className="small muted">Answer "Throw away your changes?" at the bottom of the customize box below. Nothing is thrown away until you tap Yes there.</p>}
            {customizeMsg && <p className="small" style={{ color: '#1e7a46' }}>{customizeMsg}</p>}
          </div>
        </div>
      </div>

      {showCustomize && (
        <div className="card">
          <h3>Customize guardian</h3>
          <p className="small muted">Change how your guardian looks, any time. Your XP, level, earned gear, workouts, and progress stay the same, including a class weapon you already earned. Changing class changes your spells and workout focus. Below, in order: name and class, look and colors, back item, badge cosmetics, equipped spells, and default mood. Tap Save guardian at the bottom to keep changes.</p>
          <div className="guardian-sticky-preview" ref={previewRef} style={{ marginTop: 0 }}>
            {/* No wave action here: the wave smile overrode the mood
                face, so 4 of 6 moods looked identical in preview. */}
            <div style={{ position: 'relative' }}>
              <GuardianAvatar guardian={draft} level={levelForXp(doc.xp)} size="compact" backItemAllowed={backApproved} face={draft.mood} action={previewCast ? (draft.classId === 'Ranger' ? 'bow-draw' : draft.classId === 'Spellweaver' ? 'cast' : 'shield-slam') : undefined} label={`${draft.name.trim() || 'Your guardian'} the ${draft.classId} · Level ${levelForXp(doc.xp)}`} />
              {previewCast && (
                <span className={`cast-burst rarity-${previewCast.rarity.toLowerCase()}`} aria-hidden>
                  <span className="cast-burst-ring" />
                  <span className="cast-burst-name">{previewCast.name}</span>
                </span>
              )}
            </div>
            <div className="guardian-preview-text">
              <strong style={CLAMP2}>{draft.name.trim() || 'Your guardian'} the {draft.classId}</strong>
              <p className="small muted" style={{ margin: '2px 0 0', ...CLAMP1 }}>Level {levelForXp(doc.xp)} · {draft.look} · {hairLabel(draft.look, draft.hair)}</p>
              {equippedCosmetic(draft.badgeCosmetics, 'title')?.title && (
                <p className="small" style={{ margin: '2px 0 0', fontWeight: 700, color: equippedCosmetic(draft.badgeCosmetics, 'title')?.color, ...CLAMP1 }}>
                  {equippedCosmetic(draft.badgeCosmetics, 'title')?.title}
                </p>
              )}
              <p className="small guardian-preview-equipped" style={{ margin: '2px 0 0' }}>
                {[draft.equippedWeaponId && earned.has(draft.equippedWeaponId) ? equippedWeaponName(draft) : undefined, ...equippedArmorPieces(draft).filter((p) => earned.has(p.id)).map((p) => p.name)].filter(Boolean).length > 0
                  ? `Equipped: ${[draft.equippedWeaponId && earned.has(draft.equippedWeaponId) ? equippedWeaponName(draft) : undefined, ...equippedArmorPieces(draft).filter((p) => earned.has(p.id)).map((p) => p.name)].filter(Boolean).join(' · ')}`
                  : 'Nothing equipped.'}
              </p>
            </div>
          </div>
          <label htmlFor="g-custom-name">Guardian name</label>
          <input
            id="g-custom-name"
            value={draft.name}
            onChange={(e) => { setDraft((d) => ({ ...d, name: e.target.value })); setNameError(''); }}
            placeholder="e.g. Brave Beginner"
            maxLength={40}
          />
          <p className="small muted">{draft.name.length} of 40 characters. This name is public if you join the community board, so use a guardian name, not your real name. {draft.name.trim() ? '' : 'Give your guardian a name to save.'}</p>
          {nameError && <p className="error" role="alert">{nameError}</p>}
          <label htmlFor="g-custom-class">Class</label>
          <select
            id="g-custom-class"
            value={draft.classId}
            onChange={(e) => { const nextClass = e.target.value as ClassId; setDraft((d) => ({ ...d, classId: nextClass, equippedSpellIds: sanitizeLoadout(d.equippedSpellIds, spellCtxFor(nextClass)) })); }}
          >
            {CLASSES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <p className="small">{CLASS_GOOD_FOR[draft.classId] || ''}</p>
          <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Guardian look</p>
          <div className="row" role="group" aria-label="Guardian look">
            {(['Female', 'Male'] as const).map((l) => (
              <button key={l} type="button" aria-pressed={draft.look === l} onClick={() => setDraft((d) => ({ ...d, look: l, hair: hairByLook[l] }))} style={{ flex: '1 1 120px', ...(draft.look === l ? { background: '#124571', color: '#fff' } : {}) }}>
                {draft.look === l ? '✓ ' : ''}{l}
              </button>
            ))}
          </div>
          <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Hair style</p>
          <div className="row" role="group" aria-label="Hair style">
            {HAIR_OPTIONS[draft.look || 'Female'].map((h) => (
              <button key={h} type="button" aria-pressed={draft.hair === h} onClick={() => { setDraft((d) => ({ ...d, hair: h })); setHairByLook((prev) => ({ ...prev, [draft.look || 'Female']: h })); }} style={draft.hair === h ? { background: '#124571', color: '#fff' } : {}}>
                {draft.hair === h ? '✓ ' : ''}{hairLabel(draft.look, h)}
              </button>
            ))}
          </div>
          <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Hair color</p>
          <div className="row" role="group" aria-label="Hair color">
            {HAIR_COLORS.map((hc) => (
              <button
                key={hc}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, hairColor: hc }))}
                style={draft.hairColor === hc ? { background: '#124571', color: '#fff', borderColor: '#c9a227', borderWidth: 2 } : {}}
                aria-pressed={draft.hairColor === hc}
              >
                <span aria-hidden style={{ display: 'inline-block', width: 14, height: 14, borderRadius: '50%', background: HAIR_COLOR_HEX[hc][0], marginRight: 6, verticalAlign: 'middle', border: '1px solid #5b6b7a' }} />
                {draft.hairColor === hc ? '✓ ' : ''}{hc}
              </button>
            ))}
          </div>
          {equippedCosmetic(draft.badgeCosmetics, 'hair') && (
            <p className="small muted">Your badge hair color ({equippedCosmetic(draft.badgeCosmetics, 'hair')?.name}) is showing instead of {draft.hairColor} above. Pick None for Badge hair color in Badge cosmetics below to go back to {draft.hairColor}.</p>
          )}
          <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Skin color</p>
          <div className="row" role="group" aria-label="Skin color">
            {SKIN_TONES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, skinColor: s }))}
                style={draft.skinColor === s ? { background: '#124571', color: '#fff', borderColor: '#c9a227', borderWidth: 2 } : {}}
                aria-pressed={draft.skinColor === s}
              >
                <span aria-hidden style={{ display: 'inline-block', width: 14, height: 14, borderRadius: '50%', background: SKIN_HEX[s], marginRight: 6, verticalAlign: 'middle', border: '1px solid #5b6b7a' }} />
                {draft.skinColor === s ? '✓ ' : ''}{s}
              </button>
            ))}
          </div>
          <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Build</p>
          <div className="row" role="group" aria-label="Build">
            {BUILD_OPTIONS.map((b) => (
              <button key={b} type="button" aria-pressed={draft.build === b} onClick={() => setDraft((d) => ({ ...d, build: b }))} style={{ flex: '1 1 100px', ...(draft.build === b ? { background: '#124571', color: '#fff' } : {}) }}>
                {draft.build === b ? '✓ ' : ''}{b}
              </button>
            ))}
          </div>
          <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Overall color</p>
          <div className="row" role="group" aria-label="Overall color">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, color: c, bodyColor: c, armColor: c, legColor: c }))}
                style={[draft.bodyColor, draft.armColor, draft.legColor].every((v) => v === c) ? { background: '#124571', color: '#fff', borderColor: '#c9a227', borderWidth: 2 } : {}}
                aria-pressed={[draft.bodyColor, draft.armColor, draft.legColor].every((v) => v === c)}
              >
                <span aria-hidden style={{ display: 'inline-block', width: 14, height: 14, borderRadius: '50%', background: COLOR_HEX[c], marginRight: 6, verticalAlign: 'middle', border: '1px solid #5b6b7a' }} />
                {[draft.bodyColor, draft.armColor, draft.legColor].every((v) => v === c) ? '✓ ' : ''}{c}
              </button>
            ))}
          </div>
          <p className="small muted">{[draft.bodyColor, draft.armColor, draft.legColor].every((v) => v === draft.bodyColor)
            ? `Overall color sets the body, arms, and legs. Your cape and tabard keep their own color (${draft.capeColor}); change that under colors by part.`
            : 'Your body, arms, and legs use different colors, so no overall color is picked. Tapping one above sets those three parts; the cape and tabard keep their own color.'}</p>
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 48 }}>
            <input type="checkbox" checked={draft.cape} onChange={(e) => setDraft((d) => ({ ...d, cape: e.target.checked }))} style={{ width: 'auto', minHeight: 0 }} /> Wear a cape
          </label>
          <button type="button" onClick={() => setShowPartColors((v) => !v)} aria-expanded={showPartColors}>
            {showPartColors ? 'Hide colors by part' : 'Customize colors by part'}
          </button>
          {showPartColors && (<>
          <h4 style={{ margin: '14px 0 4px' }}>Colors, by part</h4>
          {([
            ['Body', 'bodyColor'],
            ['Arms', 'armColor'],
            ['Legs', 'legColor'],
            [draft.classId === 'Ranger' ? 'Cape + tabard + hood' : 'Cape + tabard', 'capeColor'],
          ] as const).map(([label, field]) => (
            <div key={field}>
              <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>{label} color</p>
              <div className="row" role="group" aria-label={`${label} color`}>
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, [field]: c }))}
                    style={draft[field] === c ? { background: '#124571', color: '#fff', borderColor: '#c9a227', borderWidth: 2 } : {}}
                    aria-pressed={draft[field] === c}
                  >
                    <span aria-hidden style={{ display: 'inline-block', width: 14, height: 14, borderRadius: '50%', background: COLOR_HEX[c], marginRight: 6, verticalAlign: 'middle', border: '1px solid #5b6b7a' }} />
                    {draft[field] === c ? '✓ ' : ''}{c}
                  </button>
                ))}
              </div>
              {field === 'capeColor' && <p className="small muted">This color covers the cape, the tabard down the front{draft.classId === 'Ranger' ? ', and the hood' : ''}.{!draft.cape ? ' Your cape is off, so only the tabard' + (draft.classId === 'Ranger' ? ' and hood show' : ' shows') + ' this color until you turn Wear a cape on above.' : ''}</p>}
            </div>
          ))}
          <div className="row" style={{ marginTop: 8 }}>
            <button
              type="button"
              onClick={() => setDraft((d) => { const c = d.bodyColor || d.color; return { ...d, armColor: c, legColor: c, capeColor: c, color: c }; })}
            >
              Match all to Body color
            </button>
          </div>
          </>)}
          <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Gem</p>
          <div className="row" role="group" aria-label="Gem">
            {GEMS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, gem: g }))}
                style={draft.gem === g ? { background: '#124571', color: '#fff', borderColor: '#c9a227', borderWidth: 2 } : {}}
                aria-pressed={draft.gem === g}
              >
                <span aria-hidden style={{ display: 'inline-block', width: 14, height: 14, borderRadius: '50%', background: GEM_HEX[g], marginRight: 6, verticalAlign: 'middle', border: '1px solid #5b6b7a' }} />
                {draft.gem === g ? '✓ ' : ''}{g}
              </button>
            ))}
          </div>
          <h4 style={{ margin: '14px 0 4px' }}>Back item</h4>
          <p className="small muted">{draft.classId === 'Guardian' ? 'Guardians earn banners and standards.' : draft.classId === 'Ranger' ? 'Rangers earn hawk companions.' : 'Spellweavers earn wings.'} Earned from real milestones. Pick an earned one, or none. Locked items show how to earn them. Switching class swaps your pick for that class's version at the same milestone, so you never lose it.</p>
          <div className="row" role="group" aria-label="Back item">
            {(['none', ...BACK_ITEM_SLOTS.map((b) => b.id)] as BackItemChoice[]).map((choice) => {
              const slot = BACK_ITEM_SLOTS.find((b) => b.id === choice);
              const earnedItem = choice === 'none' || (earnedBack as string[]).includes(choice) || choice === shownBackSlot;
              const selected = (draft.backItem ?? shownBackSlot) === choice;
              const hidden = !earnedItem && slot && (slot.tier === 'Legendary' || slot.tier === 'Mythical');
              return (
                <button
                  key={choice}
                  type="button"
                  disabled={!earnedItem && !selected}
                  onClick={() => setDraft((d) => ({ ...d, backItem: choice, wing: undefined }))}
                  style={selected ? { background: '#124571', color: '#fff', borderColor: '#c9a227', borderWidth: 2 } : {}}
                  aria-pressed={selected}
                >
                  {selected ? '✓ ' : ''}{choice === 'none' ? 'No back item' : hidden ? '???' : BACK_ITEMS[draft.classId][choice]}
                  {slot && !earnedItem ? ' (locked)' : slot && choice === shownBackSlot && backApproved && !(earnedBack as string[]).includes(choice) ? ' (showing now)' : ''}
                </button>
              );
            })}
          </div>
          {shownBackSlot !== 'none' && !(earnedBack as string[]).includes(shownBackSlot) && (
            <p className="small muted" style={{ margin: '2px 0' }}>{backApproved
              ? `${BACK_ITEMS[draft.classId][shownBackSlot]} is already showing on your guardian, so you can keep it or pick none and come back to it.`
              : `${BACK_ITEMS[draft.classId][shownBackSlot]} is saved as your pick. Back items show after Derek approves your assessment.`}</p>
          )}
          {BACK_ITEM_SLOTS.filter((b) => !(earnedBack as string[]).includes(b.id) && b.id !== shownBackSlot).map((b) => (
            <p key={b.id} className="small muted" style={{ margin: '2px 0' }}>
              {(b.tier === 'Legendary' || b.tier === 'Mythical') ? '???' : BACK_ITEMS[draft.classId][b.id]}: {b.how}
            </p>
          ))}
          <BadgeCosmeticsPicker
            picks={draft.badgeCosmetics}
            earnedBadgeIds={doc.badges || []}
            capeOn={draft.cape}
            naturalHairColor={draft.hairColor}
            onChange={(next) => setDraft((d) => ({ ...d, badgeCosmetics: next }))}
          />

          <h4 style={{ margin: '14px 0 4px' }}>Equipped spells</h4>
          {(() => {
            const ctx = spellCtxFor(draft.classId);
            const slots = spellSlots(ctx.level);
            const loadout = sanitizeLoadout(draft.equippedSpellIds, ctx);
            const toggleSpell = (id: string) => {
              setDraft((d) => {
                const cur = sanitizeLoadout(d.equippedSpellIds, spellCtxFor(d.classId));
                if (cur.includes(id)) {
                  if (cur.length <= 1) return d;
                  return { ...d, equippedSpellIds: cur.filter((x) => x !== id) };
                }
                if (cur.length >= slots) return d;
                return { ...d, equippedSpellIds: [...cur, id] };
              });
            };
            return (
              <>
                <p className="small muted">
                  Pick up to {slots} spells to take into Combat. {loadout.length} of {slots} equipped.
                  {slots < 4 ? ` A ${slots === 2 ? '3rd slot opens at Level 5' : '4th slot opens at Level 9'}.` : ''}
                  {' '}New spells unlock by level, badges, boss wins, and phase. Big spells rest full days between casts, so keep a cheap spell equipped too.
                  Weapon in hand: {(draft.equippedWeaponId && earned.has(draft.equippedWeaponId) ? weaponStatsForDoc(doc) : starterWeaponStats(draft.classId)).name}
                  {' '}({weaponStatsLine(draft.equippedWeaponId && earned.has(draft.equippedWeaponId) ? weaponStatsForDoc(doc) : starterWeaponStats(draft.classId))}).
                </p>
                <div className="spell-picker">
                  {pickerSpells(draft.classId).map((spell) => {
                    const unlocked = spellUnlocked(spell, ctx);
                    const equipped = loadout.includes(spell.id);
                    const full = !equipped && loadout.length >= slots;
                    const last = loadout.length <= 1 && equipped;
                    return (
                      <div key={spell.id} className={`spell-card rarity-${spell.rarity.toLowerCase()}${equipped ? ' equipped' : ''}${unlocked ? '' : ' locked'}`}>
                        {(spell.rarity === 'Epic' || spell.rarity === 'Legendary' || spell.rarity === 'Mythical') && <span className="gear-shine" aria-hidden />}
                        <SpellIcon spell={spell} unlocked={unlocked} size={44} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="row" style={{ gap: 6 }}>
                            <strong>{spellDisplayName(spell, unlocked)}</strong>
                            <span className={`tier-pill tier-${spell.rarity.toLowerCase()}`}>{spell.rarity}</span>
                            {equipped && <span className="tier-pill tier-earned">Equipped</span>}
                            {!unlocked && <span className="tier-pill">Locked</span>}
                          </div>
                          {unlocked ? (
                            <>
                              <p className="small" style={{ margin: '2px 0' }}>{spell.cost} mana · {spell.damage} damage before weapon Power{spell.cooldownDays ? ` · rests ${spell.cooldownDays} full day${spell.cooldownDays === 1 ? '' : 's'}` : ' · no rest'}</p>
                              <p className="small muted" style={{ margin: 0 }}>{spell.effect} {spell.blurb}</p>
                            </>
                          ) : (
                            <p className="small" style={{ margin: '2px 0' }}>{spell.unlockLabel}</p>
                          )}
                          <div className="row" style={{ gap: 6, marginTop: 6 }}>
                            <button
                              type="button"
                              disabled={!unlocked || full || last}
                              aria-pressed={equipped}
                              aria-label={`${equipped ? 'Unequip' : 'Equip'} ${spellDisplayName(spell, unlocked)}`}
                              onClick={() => toggleSpell(spell.id)}
                            >
                              {equipped ? '✓ Equipped' : full ? 'Slots full' : 'Equip spell'}
                            </button>
                            {unlocked && (
                              <button
                                type="button"
                                aria-label={`Preview cast ${spell.name}`}
                                onClick={() => {
                                  setPreviewCast({ spellId: spell.id, rarity: spell.rarity, name: spell.name });
                                  previewRef.current?.scrollIntoView({ block: 'start' });
                                  window.setTimeout(() => setPreviewCast((cur) => (cur?.spellId === spell.id ? null : cur)), 2200);
                                }}
                              >
                                Preview cast
                              </button>
                            )}
                          </div>
                          {last && <p className="small muted" style={{ margin: '2px 0 0' }}>Keep at least one spell equipped, so Combat always has a cast.</p>}
                          {full && unlocked && <p className="small muted" style={{ margin: '2px 0 0' }}>All {slots} slots are full. Unequip one spell first.</p>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}
          <h4 style={{ margin: '14px 0 4px' }}>Default mood</h4>
          <p className="small muted">Your guardian's usual face, not stuck on angry. Pick one; the preview above changes at once. On Today the face can still change for the day based on how you are doing (tired after a short night, celebrating a personal record), and Today will say why.</p>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            {EMOTES.map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, mood: e.id }))}
                style={draft.mood === e.id ? { background: '#124571', color: '#fff', borderColor: '#c9a227', borderWidth: 2 } : {}}
                aria-pressed={draft.mood === e.id}
              >
                <span aria-hidden style={{ display: 'block', textAlign: 'center' }}>
                  <GuardianEmote emote={e.id} guardian={draft} size={44} />
                </span>
                {draft.mood === e.id ? '✓ ' : ''}{e.label}
              </button>
            ))}
          </div>
          {doc.guardian && draft.classId !== doc.guardian.classId && (
            <p className="small">Switching to {draft.classId} changes your spells and workout focus. Your XP, level, and earned gear stay, including a class weapon you already earned. Your back item becomes the {draft.classId} version at the same milestone.</p>
          )}
          {!draft.name.trim() && <p className="error">Give your guardian a name above, then Save guardian will work.</p>}
          {confirmDiscard && (
            <div ref={confirmRef} role="alert">
              <p><strong>Throw away your changes?</strong> They are not saved yet. Keep editing and you lose nothing.</p>
              <div className="row">
                <button className="primary" onClick={() => setConfirmDiscard(false)}>Keep editing</button>
                <button onClick={() => closeCustomize('Changes thrown away. Your guardian is unchanged.')}>Yes, throw them away</button>
              </div>
            </div>
          )}
          <div className="row" style={{ marginTop: 12 }}>
            <button
              className="primary"
              disabled={!draft.name.trim() || confirmDiscard}
              onClick={() => {
                const name = draft.name.trim().slice(0, 40);
                if (!/[a-z0-9]/i.test(name)) {
                  setNameError('That name is only symbols. Use at least one letter or number, for example Brave Beginner.');
                  document.getElementById('g-custom-name')?.focus();
                  document.getElementById('g-custom-name')?.scrollIntoView({ block: 'center' });
                  return;
                }
                setNameError('');
                update((d) => {
                  d.guardian = {
                    ...draft,
                    equippedSpellIds: sanitizeLoadout(draft.equippedSpellIds, spellCtxFor(draft.classId)),
                    name,
                    color: draft.bodyColor || draft.color,
                    equippedWeaponId: d.guardian?.equippedWeaponId,
                    equippedArmorId: undefined,
                    equippedArmorByKind: d.guardian?.equippedArmorByKind,
                  };
                  d.guardianPicked = true;
                });
                closeCustomize(`Guardian updated. ${name} is ready.`);
              }}
            >
              Save guardian
            </button>
            <button disabled={confirmDiscard} onClick={requestCloseCustomize}>Cancel</button>
          </div>
        </div>
      )}

      <details className="card gold-frame">
        <summary>
          <strong>Armor vault</strong>
        </summary>
        <div className="creature">
          <div>
            <p>
              {earnedCount} of {ARMOR.length} {earnedCount === 1 ? 'piece' : 'pieces'} earned
              {next ? ` · Also to earn: ${nextHidden ? '??? (hidden until earned)' : next.name}` : ''}
            </p>
            <p className="small muted">Armor and weapons never block a workout, quest, check-in, or retest. They are earned, one at a time, from real milestones. Once earned, gear is yours to keep: a broken streak, a lighter cardio week, or switching class does not take earned gear away.</p>
            <p className="small">
              {[equippedWeapon?.name, ...equippedArmors.map((p) => p.name)].filter(Boolean).length > 0
                ? `Equipped: ${[equippedWeapon?.name, ...equippedArmors.map((p) => p.name)].filter(Boolean).join(' · ')}`
                : 'Nothing equipped yet. Equip earned gear below and your guardian changes.'}
            </p>
            {doc.guardian && <p className="small">{CLASS_GOOD_FOR[doc.guardian.classId] || ''}</p>}
            {doc.guardian && CLASS_WORKOUT_FOCUS[doc.guardian.classId] && (
              <p className="small"><strong>{CLASS_WORKOUT_FOCUS[doc.guardian.classId].line}</strong></p>
            )}
          </div>
        </div>
      </details>

      <p className="small muted note-line">Equip spells in Customize guardian above. Cast them on Journey, in Combat. <button onClick={() => go('journey', undefined, 'combat')}>Go to Combat</button></p>

      {(equippedWeapon || equippedArmors.length > 0) && (
      <details className="card">
        <summary>
          <strong>Wearing now</strong>
          {newGearAttention && <AttentionBadge />}
        </summary>
        <p className="small muted">What your guardian has on. Tap Details on a piece to see how you earned it, what it does, and a coach tip.</p>
        {equippedWeapon && <GearCard key={equippedWeapon.id} piece={equippedWeapon} {...gearCardProps(equippedWeapon)} />}
        {equippedArmors.map((p) => <GearCard key={p.id} piece={p} {...gearCardProps(p)} />)}
      </details>
      )}

      {/* Collapse (Derek, Nov 28, 2026): "All gear" starts collapsed
          behind Show more, same as Today. The guardian avatar and
          Customize guardian stay visible above; Wearing now starts
          closed too, with a badge when new gear is waiting. */}
      <details className="card" id="gear-list" onToggle={(e) => setGearListOpen((e.target as HTMLDetailsElement).open)}>
        <summary>
          <strong>All gear</strong>
          {newGearAttention && <AttentionBadge />}
        </summary>
        <p className="small muted">
          {earnedCount} of {ARMOR.length} pieces earned. Grouped by type, earned pieces first in each group.
          Legendary and Mythical pieces stay hidden as ??? until earned. Equipping a full helmet puts it on your guardian.
        </p>
        {!doc.guardian && <p className="small"><strong>Pick your guardian first</strong> with Customize guardian above. Earned gear can only be equipped on a guardian.</p>}
        {gearListOpen && (
          <>
            <label htmlFor="gear-search">Search gear</label>
            <input
              id="gear-search"
              ref={gearSearchRef}
              type="search"
              value={gearSearch}
              onChange={(e) => { setGearSearch(e.target.value); setSearchClosedGroups(new Set()); }}
              placeholder="Try sword, boots, or Rare"
              autoComplete="off"
            />
            <div className="row" role="group" aria-label="Show gear" style={{ marginTop: 8 }}>
              {([['all', 'All'], ['earned', 'Earned'], ['locked', 'Not earned yet']] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={gearFilter === id}
                  onClick={() => { setGearFilter(id); setSearchClosedGroups(new Set()); }}
                  style={gearFilter === id ? { background: '#124571', color: '#fff' } : {}}
                >
                  {gearFilter === id ? '✓ ' : ''}{label}
                </button>
              ))}
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" disabled={gearSearching} onClick={() => setAllGearGroups(true)}>Open all groups</button>
              <button type="button" disabled={gearSearching} onClick={() => setAllGearGroups(false)}>Close all groups</button>
              {gearSearching && (
                <button type="button" onClick={() => { setGearSearch(''); setGearFilter('all'); setSearchClosedGroups(new Set()); requestAnimationFrame(() => gearSearchRef.current?.focus()); }}>Clear search</button>
              )}
            </div>
            <p className="small muted" role="status">
              {gearSearching
                ? `${gearMatchCount} ${gearMatchCount === 1 ? 'piece matches' : 'pieces match'}. Matching groups open for you; tap a group to close it. Open all and Close all work again after you clear the search.`
                : 'Tap a group to open or close it. Groups with equipped gear start open.'}
            </p>
            {gearSearching && gearMatchCount === 0 && (
              <p className="small"><strong>No gear matches that.</strong> Try a shorter word, or tap Clear search to see everything again.</p>
            )}
            {/* While searching, groups with no matches drop out
                instead of sitting closed with "nothing matches"
                inside, burying the groups that did match. */}
            {gearGroups.filter((g) => !gearSearching || g.shown.length > 0).map((g, index) => (
              <details
                key={g.id}
                className="gear-group"
                open={gearGroupIsOpen(g, index)}
                onToggle={(e) => {
                  const open = (e.target as HTMLDetailsElement).open;
                  if (gearSearching) {
                    setSearchClosedGroups((cur) => {
                      const next = new Set(cur);
                      if (open) next.delete(g.id); else next.add(g.id);
                      return next;
                    });
                  } else {
                    setGearGroupOpen(g.id, open);
                  }
                }}
              >
                <summary aria-label={`${g.label}, ${g.earnedCount} of ${g.pieces.length} earned${g.equippedNames.length ? `, equipped: ${g.equippedNames.join(', ')}` : ''}`}>
                  <strong>{g.label}</strong>
                  <span className="tier-pill">{g.earnedCount} of {g.pieces.length} earned</span>
                  {gearSearching && <span className="tier-pill">{g.shown.length} shown</span>}
                  {g.equippedNames.length > 0 && (
                    <span className="tier-pill tier-earned">Equipped: {g.equippedNames.join(' · ')}</span>
                  )}
                </summary>
                {g.shown.map((a) => (
                  <GearCard key={a.id} piece={a} {...gearCardProps(a)} />
                ))}
                {g.shown.length === 0 && <p className="small muted">Nothing in this group matches.</p>}
              </details>
            ))}
          </>
        )}
      </details>
    </div>
  );
}
