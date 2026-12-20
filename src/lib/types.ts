// Active Life Quest content/data layer types.
// Plain TypeScript only. No React imports. No em-dashes in user-facing copy.

export type ClassId = 'Guardian' | 'Ranger' | 'Spellweaver';

export interface Guardian {
  name: string;
  classId: ClassId;
  color: string;
  gem: string;
  cape: string;
}

export type FindingId =
  | 'feet-turn-out'
  | 'heel-rise'
  | 'overpronation'
  | 'knee-dominance'
  | 'knee-valgus'
  | 'knee-varus'
  | 'asymmetric-weight-shift'
  | 'excessive-anterior-pelvic-tilt'
  | 'excessive-forward-trunk-lean'
  | 'excessive-posterior-pelvic-tilt'
  | 'arms-fall-forward'
  | 'scapular-winging'
  | 'shoulder-elevation-forward-head'
  | 'shoulder-elevation-no-forward-head'
  | 'elbow-flexion'
  | 'non-neutral-wrist'
  | 'forward-head-posture';

export type FormRating = 'good' | 'ok' | 'poor';

export interface AssessmentResult {
  findings: FindingId[];
  balanceLeftSec: number;
  balanceRightSec: number;
  experience: 'new' | 'some' | 'regular';
  yearsTraining: 'under1' | '1to3' | 'over3';
  squatForm: FormRating;
  hingeForm: FormRating;
  benchForm: FormRating;
  startingPhase: 1 | 2 | 3;
  recommendedPhase: 1 | 2 | 3;
  reason: string;
}

export interface Exercise {
  id: string;
  name: string;
  sets: number;
  reps: string;
  restSec: number;
  tempo?: string;
  /** Superset group inside one workout (Dec 19, 2026 time fit):
   * moves sharing a group alternate one set each, then rest after
   * the round. The time model counts that shared rest once. */
  superset?: string;
  howTo: string[];
  regression: string;
  /** Id of the easier move the "Use the easier version" button switches
   * to. Must be an exercise that exists in the app. When there is no
   * easier move, only the regression text above, the button stays hidden:
   * some regressions are a shorter range or a lighter load on the same
   * move, not a different move. */
  regressionId?: string;
  swap?: string;
  videoLabel?: string;
  videoUrl?: string;
  demoUrl?: string;
}

export interface Workout {
  id: string;
  title: string;
  phase: number;
  day: string;
  minutes: number;
  exercises: Exercise[];
  note?: string;
}

export interface CesTemplate {
  id: FindingId;
  name: string;
  plainName: string;
  inhibit: string;
  lengthen: string;
  activation: string;
  integration: string;
  progression: string[];
}

export interface Monster {
  id: string;
  name: string;
  land: string;
  castle: string;
  weeks: string;
  bossRound: string;
  blurb: string;
}

export interface Creature {
  id: string;
  name: string;
  kind: string;
  place: string;
  line: string;
  meetWeek: number;
  effect: string;
}

export interface Badge {
  id: string;
  name: string;
  how: string;
}

export type ArmorTier = 'Common' | 'Rare' | 'Legendary' | 'Mythical';
/** Display rarity ladder (Derek, Dec 20, 2026). Epic sits between
 * Rare and Legendary: the epic weapon/helmet sets display as Epic
 * while their stored tier keeps the old hidden-until-earned rule. */
export type Rarity = 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'Mythical';

export interface ArmorPiece {
  id: string;
  name: string;
  tier: ArmorTier;
  how: string;
  effect: string;
  /** Coach tip shown in the gear detail once the piece is earned. */
  tip: string;
  /** Optional set label, used for the Peakforged (Phase 4), Stormforged (Phase 5) and class weapon sets, plus the stretch sets Emberforged (second stretch), Tideforged (third stretch) and Summitforged (fourth stretch). */
  set?: 'Peakforged' | 'Stormforged' | 'Class weapon' | 'Emberforged' | 'Tideforged' | 'Summitforged' | 'Epic weapons' | 'Epic helmets';
}

export type SpellUnlock =
  | { kind: 'starter' }
  | { kind: 'level'; level: number }
  | { kind: 'badge'; badgeId: string; label: string }
  | { kind: 'boss'; count: number }
  | { kind: 'phase'; phase: number };

export interface Spell {
  id: string;
  name: string;
  classId: ClassId | 'any';
  cost: number;
  damage: number;
  blurb: string;
  /** Rarity drives the card, icon, and cast effect look. Mythical
   * spells stay ??? until unlocked, like Mythical gear. */
  rarity: Rarity;
  /** Short glyph drawn in the spell icon, readable at 96px. */
  icon: string;
  unlock: SpellUnlock;
  /** Plain unlock line shown while locked (never names a Mythical). */
  unlockLabel: string;
  /** Full days that must pass before this spell can cast again.
   * 0 = cast any time attacks and mana allow. Big spells rest. */
  cooldownDays: number;
  /** One-line special effect, in plain words. */
  effect: string;
}

export type GoalType =
  | 'weight-loss'
  | 'stronger'
  | 'move-better'
  | 'balance'
  | 'cardio'
  | 'endurance'
  | 'consistency'
  | 'sleep'
  | 'eat-better'
  | 'own-words';

export interface Faq {
  q: string;
  a: string;
}

export interface Checkin {
  id: string;
  date: string;
  energy: number;
  sleepHours: number;
  soreness: number;
  note: string;
}

export interface NutritionSection {
  title: string;
  short: string;
  detail: string;
  sources: string[];
}

export interface PhaseInfo {
  phase: number;
  name: string;
  weeks: string;
  reps: string;
  sets: string;
  rest: string;
  description: string;
  why: string;
}

export interface Contraindication {
  flag: string;
  appliesTo: string;
  action: string;
}

export interface ClassInfo {
  id: ClassId;
  name: string;
  description: string;
  spells: string[];
}

export interface PriceOption {
  label: string;
  price: number;
  note?: string;
}

export interface GoalTypeInfo {
  id: GoalType;
  label: string;
  measures: string;
  nextMilestone: string;
}

/** One retest entry (Dec 19, 2026 re-screen): an approved retest may
 * carry the findings Derek re-screened, so cleared templates leave
 * the corrective plan instead of the first assessment ruling forever.
 * previousFindingsCount is stamped when the retest is approved, so a
 * findings drop stays provable after assessment.findings is updated. */
export interface RetestEntry {
  id?: string;
  date: string;
  week?: number;
  clean?: boolean;
  findings?: FindingId[];
  previousFindingsCount?: number;
  balanceLeftSec?: number;
  balanceRightSec?: number;
  status?: 'pending' | 'approved' | 'not-yet';
  reviewedAt?: string;
  note?: string;
}

/** One recorded pain report, from a hurts swap, a check-in note, or
 * Coach. It stays active until Derek clears it (painClearedAt on the
 * profile), never just because a day passed. */
export interface PainReport {
  date: string;
  move?: string;
  context?: string;
  note?: string;
}
