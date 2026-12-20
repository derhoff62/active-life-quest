// Client profile document: the whole client state in one object.
// It is saved to the server (Neon profiles.data) when the API is available,
// and always to localStorage so the app works offline and before deploy.
import type { AssessmentResult, Exercise, FindingId, GoalType, PainReport, RetestEntry, Spell, Workout } from './types';
import { ALL_EXERCISES, ARMOR, BOSS_ROUNDS, CES_TEMPLATES, CREATURES, CUSTOM_WORKOUT_ID, GOAL_TYPES, SPELLS, contraindicationRulesFor, customGroupsForLog, estimatedWorkoutMinutes as dataEstimatedWorkoutMinutes, exerciseContraindicationReason, fitExercisesToMinutes, splitGroupForFilterGroup, resolveWorkoutId, exerciseKind } from './data';
export { estimatedWorkoutMinutes } from './data';
import { DELOAD_WEEKS, MONTHLY_CHALLENGES, RETEST_WEEKS, elapsedMonthForDays, weekLabel, weekStretchLabel } from './yearPlan';
import { armorKind } from './equip';
import type { SplitDay, TrainingStyle } from './data';
import { BUILD_OPTIONS, DEFAULT_HAIR, GUARDIAN_COLORS, GUARDIAN_GEMS, HAIR_COLORS, HAIR_OPTIONS, SKIN_TONES, WING_TO_SLOT, isBackItemChoice, isWingChoice } from './guardianOptions';
import type { BackItemChoice, BackItemSlot, WingChoice, WingId } from './guardianOptions';
import { sanitizeBadgeCosmetics } from './badgeCosmetics';
import { activeWeaponStats, addDaysKey, critMultiplier, sanitizeLoadout, spellReadyDay, spellUnlocked, unlockedSpells } from './combat';
import { COMPANION_ASSIST_DAMAGE, cappedBonus, comboBonus, companionAssistFor, nextComboCount, telegraphDamageMod, telegraphFor, terrainFor, victoryReward } from './combatExperience';
import type { Telegraph } from './combatExperience';
import type { SpellContext, WeaponStats } from './combat';
import type { BadgeCosmeticPicks } from './badgeCosmetics';

export const GUARDIAN_MOODS = ['celebrate', 'determined', 'tired', 'strong', 'struggling', 'thumbs-up'] as const;
export type GuardianMood = (typeof GUARDIAN_MOODS)[number];

export interface GuardianState {
  name: string;
  classId: 'Guardian' | 'Ranger' | 'Spellweaver';
  color: string;
  gem: string;
  cape: boolean;
  look?: 'Female' | 'Male';
  hair?: string;
  hairColor?: string;
  build?: 'Slim' | 'Athletic' | 'Strong';
  // Skin tone name, one of SKIN_TONES in guardianOptions. Optional on
  // old profiles: store.ts fills in 'Light' (the tone the avatar
  // shipped with) so existing guardians do not break.
  skinColor?: string;
  bodyColor?: string;
  armColor?: string;
  legColor?: string;
  capeColor?: string;
  // Equipped gear (Derek, Nov 22 8:53 PM: armor and weapons change the
  // avatar when equipped). One weapon slot plus one armor slot PER KIND
  // (Dec 5, 2026: helm/crown, chest, boots, cloak, hands, belt,
  // pauldrons, trim), so equipping gloves no longer unequips boots.
  // equippedArmorByKind maps an armor kind to the ARMOR id in that slot.
  // Optional on old profiles: normalize migrates the old single
  // equippedArmorId into its own kind slot, so existing guardians keep
  // what they were wearing.
  equippedWeaponId?: string;
  equippedArmorId?: string;
  equippedArmorByKind?: Partial<Record<string, string>>;
  // Default mood / emote face (Derek, Nov 22 9:21 PM: the guardian
  // should not be stuck with the angry Determined look). The client
  // picks it in Customize guardian; Today can override it for the day
  // based on how they are doing (see lib/mood.ts). Optional on old
  // profiles: normalize fills in 'determined', the look the avatar
  // shipped with.
  mood?: GuardianMood;
  // Earned wings (Dec 18, 2026): which wing type shows behind the
  // guardian, or 'none'. Optional on old profiles: undefined means
  // the old behavior, Feathered wings from Level 8. Only earned
  // wings are selectable in Customize, and the server strips an
  // unearned pick on save, so this can never self-grant.
  wing?: WingChoice;
  // Class back item (Dec 18, 2026): milestone slot choice; the item
  // shown depends on class (Guardian banner, Ranger hawk,
  // Spellweaver wings). Undefined = first tier from Level 8, none
  // below. Legacy wing picks migrate to their slot in normalize.
  backItem?: BackItemChoice;
  // Badge cosmetics (Derek, Dec 20, 2026): one earned cosmetic per
  // slot (frame, title, aura, hair, cape, gem, emote, pin), keyed
  // by slot, value is the badge id that unlocked it. Looks only,
  // never a number. Normalize strips any pick whose badge is not
  // earned, and the server save gate mirrors that, so a cosmetic
  // can never be self-granted. Undefined on old profiles.
  badgeCosmetics?: BadgeCosmeticPicks;
  // Equipped spell loadout (Derek, Dec 20, 2026): spell ids picked
  // in Customize guardian, 2 slots at first, 3 at Level 5, 4 at
  // Level 9. Only equipped spells cast in Combat. Undefined on old
  // profiles: normalize fills in the class starters. Locked or
  // other-class picks are stripped on normalize and in the picker,
  // so a loadout can never self-grant a spell.
  equippedSpellIds?: string[];
}

export interface ProgressPhoto {
  id: string;
  key: string;
  date: string;
  note: string;
  sizeBytes: number;
  contentType: string;
}

export interface ClientMessage {
  id: string;
  kind: 'question' | 'message' | 'video-call-request';
  body: string;
  date: string;
  // Chat thread (Dec 20, 2026): who sent this bubble. Undefined on
  // every message written before the thread existed, which were all
  // client-sent, so undefined reads as 'client'. Derek's own bubbles
  // are written only by Coach (server-pinned; a client save cannot
  // forge sender:'coach', see server merge). coachReply below stays
  // as the legacy reply slot and renders as a Derek bubble in the
  // thread, so old conversations read correctly with no migration.
  sender?: 'client' | 'coach';
  // Read receipts. readByClientAt is stamped when the client opens
  // the thread (for Derek bubbles and legacy coachReply bubbles,
  // where it lives on the parent message). readByCoachAt is stamped
  // when Derek opens the client in Coach; server-pinned so a client
  // save cannot fake being seen.
  readByClientAt?: string;
  readByCoachAt?: string;
  // Context card pinned above this bubble in the thread, e.g. the
  // nutrition-plateau numbers a message was sent from, so Derek sees
  // what the client was looking at without hunting through Coach.
  context?: {
    kind: 'assessment' | 'plateau' | 'pain' | 'call' | 'checkin';
    title: string;
    detail?: string;
  };
  coachReply?: string;
  repliedAt?: string;
  video?: AssessmentVideo;
  callStatus?: 'requested' | 'confirmed';
  callTime?: string;
  // Custom guardian emote id, e.g. 'celebrate'. The body always carries
  // a plain-text fallback ("Sent an emote: Celebrate") so the message
  // still reads if the face ever fails to render.
  emote?: string;
}

export interface LogEntry {
  id: string;
  date: string;
  [key: string]: unknown;
}

/** Reward receipt stamped on a finished workout entry (Dec 19, 2026
 * dummy-proof round 2): exactly what finishing that workout paid, so
 * deleting a mistapped workout from history can take back exactly
 * that much and nothing else. prKeys are `exercise|weight|reps|date`
 * (the same key shape rewards.ts diffs PRs by). badgesEarned and
 * gearEarned are the diffs across the finish: badges awardBadges
 * added, and gear earnedArmorIds gained. Entries finished before
 * receipts existed have no receipt; deleting one removes the entry
 * only and leaves XP, badges, and gear alone. */
export interface WorkoutRewardReceipt {
  xpEarned: number;
  manaAwarded: number;
  prKeys: string[];
  badgesEarned: string[];
  gearEarned: string[];
}

/** Tombstone left by deleting a finished workout. The server merge
 * normally never lets XP, badges, or gear go backwards; a tombstone
 * that matches the stored workout's receipt, with that workout gone
 * from the incoming doc, is the one verified exception. The server
 * drops the tombstone once it is consumed. Capped at 50. */
export interface DeletedWorkoutTombstone {
  id: string;
  xpEarned: number;
  badgesEarned: string[];
  gearEarned: string[];
  deletedAt: string;
}

export interface AssessmentVideo {
  id: string;
  key: string;
  label: string;
  date: string;
  week: number;
  sizeBytes: number;
  contentType: string;
}

export interface ExerciseFeedback {
  exerciseId: string;
  exerciseName: string;
  kind: 'dislike' | 'hurts';
  reason: 'too-hard' | 'hurts' | 'dont-like' | 'no-equipment';
  date: string;
}

export interface BalanceTest {
  id: string;
  date: string;
  leftSec: number;
  rightSec: number;
}

// Protein meals (Derek, Nov 25, 2026): four ticks a day, breakfast,
// lunch, afternoon snack, dinner. Just "I had protein at this meal".
// Grams are optional, never required, and never add extra attacks.
export type ProteinMeal = 'breakfast' | 'lunch' | 'snack' | 'dinner';
export interface ProteinMealEntry {
  id: string;
  date: string;
  meal: ProteinMeal;
  grams?: number;
  /** Stamped when the log paid mana / Tilda XP, so undo takes back
   * exactly what this entry paid, never more. */
  manaGain?: boolean;
  xpGain?: number;
}
export const PROTEIN_MEALS: { id: ProteinMeal; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'snack', label: 'Afternoon snack' },
  { id: 'dinner', label: 'Dinner' },
];

export interface NutritionJournalEntry {
  id: string;
  date: string;
  text: string;
}

/** Nutrition plateau prompt state (Dec 20, 2026). The trigger itself is
 * worked out from logs in lib/nutritionPlateau.ts; this only records
 * what the client chose, so the prompt can snooze, stay dismissed for
 * that exact plateau, and Derek can see the choice in Coach. */
export interface NutritionPlateauState {
  snoozedUntil?: string;
  dismissedKey?: string;
  dismissedAt?: string;
  journalStartedAt?: string;
  journalCompletedAt?: string;
  messageSentAt?: string;
  messageKey?: string;
}

export interface ProfileDoc {
  version: number;
  displayName: string;
  email: string;
  guardian: GuardianState | null;
  guardianPicked: boolean;
  tutorialDone: boolean;
  storySkipped: boolean;
  assessment: AssessmentResult | null;
  assessmentDone: boolean;
  // First-assessment review (Derek, Nov 24, 2026): the first assessment
  // is provisional until Derek reviews it in Coach. Legacy profiles
  // saved before this field existed have no status and count as
  // approved, so existing clients are never locked out.
  assessmentStatus?: 'pending' | 'approved' | 'not-yet';
  assessmentReviewedAt?: string;
  // Week-by-time anchor (Dec 18, 2026): the week advances from the
  // assessment-approved date. assessmentApprovedAt is when Derek
  // approved the first assessment. weekAnchorAt / weekAnchorWeek pin
  // the current 4-week block: on that date the client was in that
  // week, and each 7 days after it is one more week, held at the
  // next retest week until Derek reviews that retest. Approving (or
  // marking not yet) a retest re-anchors at the next week, so time
  // spent waiting for review never bursts the client forward.
  assessmentApprovedAt?: string;
  weekAnchorAt?: string;
  weekAnchorWeek?: number;
  healthFlags: string[];
  contraindications: string[];
  body: { sex: string; heightIn: number | null; weightLb: number | null; goalWeightLb: number | null; age: number | null; activity: string };
  equipment: string[];
  goals: { type: GoalType; label: string; why: string; started: string }[];
  // Metrics picked for an own-words goal, at most 2 metric keys
  // (Derek, Nov 28, 2026). Empty until the client picks in Metrics.
  goalMetrics?: string[];
  mainGoal: string;
  xp: number;
  level: number;
  mana: number;
  badges: string[];
  armorEarned: string[];
  // Gear ever earned (Dec 18, 2026): once earned, never lost. This
  // stored set unions with the recomputed set on every read, after
  // each stored piece is validated against evidence it could ever
  // have been earned (see validatedStoredGear). armorEarned stays
  // the display cache; this is the permanent record.
  armorEarnedEver?: string[];
  rarityEarned: string[];
  prs: { exercise: string; weight: number; reps: number; date: string }[];
  workouts: LogEntry[];
  // Deleted-workout tombstones (see DeletedWorkoutTombstone above).
  // Optional on old profiles; normalize fills in [] and caps at 50.
  deletedWorkouts?: DeletedWorkoutTombstone[];
  sessions: { workoutId: string; step: number; log: Record<string, unknown>; startedAt: string; rest?: { endsAt: number | null; left: number; running: boolean; label: string } | null } | null;
  cardio: LogEntry[];
  checkins: LogEntry[];
  sleep: LogEntry[];
  measurements: LogEntry[];
  photos: { id: string; date: string; note: string }[];
  quests: LogEntry[];
  retests: LogEntry[];
  bossHp: Record<string, number>;
  // Boss casts used on a day (Dec 18, 2026): casting is gated by
  // attacks earned that day, so casts are counted per local day.
  // The day key keeps yesterday's casts from blocking today.
  bossCastsToday?: number;
  bossCastsDay?: string;
  // Spell cooldowns (Dec 20, 2026): last local day each spell was
  // cast, keyed by spell id. Big spells rest full days between
  // casts, so the bigger spellbook cannot outrun boss pacing.
  spellLastCastDay?: Record<string, string>;
  // Combat experience (Dec 20, 2026): combo streak across cast days,
  // once-a-day companion/terrain assist stamp, and optional combat
  // sound/haptics (both off until the client turns them on).
  combatComboCount?: number;
  combatComboDay?: string;
  combatComboBest?: number;
  combatAssistDay?: string;
  combatSound?: boolean;
  combatHaptics?: boolean;
  // Protein meals logged (see ProteinMealEntry above) and the Power
  // Strike charge meter: how many charged hits were used on a day, so
  // the meter can be worked out from today's daily things without
  // storing a separate count that could drift. Only one charged hit
  // is free per day (see powerCharged), so this count also caps it.
  proteinMeals: ProteinMealEntry[];
  nutritionJournal?: NutritionJournalEntry[];
  nutritionPlateau?: NutritionPlateauState;
  powerChargeUsed: number;
  powerChargeUsedDay: string;
  assessmentVideos: AssessmentVideo[];
  progressPhotos: ProgressPhoto[];
  balanceBaseline: { left: number; right: number } | null;
  messages: ClientMessage[];
  nudges: { id: string; text: string; date: string; read: boolean }[];
  nutritionEnabled: boolean;
  calorieCalcEnabled: boolean;
  largeText: boolean;
  // Reminder card times on Today. An empty string means that
  // reminder is off (dummy-proof round 4: times could be changed
  // but never turned off, so a card always showed).
  reminderTimes: { workout: string; checkin: string; streak: string };
  // Phone notifications (Dec 20, 2026): which kinds may buzz this
  // client. Only matters after they turn notifications on in
  // Settings and subscribe a device; an explicit off always wins.
  // Quiet hours hold back timed reminders (workout, check-in,
  // streak). A direct reply from Derek or an assessment approval
  // still sends. timeZone is the client's own zone, saved when
  // they touch notification settings, so timed reminders and
  // quiet hours follow their clock, not the server's.
  notificationPrefs: {
    workout: boolean;
    checkin: boolean;
    streak: boolean;
    message: boolean;
    assessment: boolean;
  };
  quietHours: { start: string; end: string };
  timeZone: string;
  reminderPhone: string;
  reminderEmail: string;
  reminderEmailOk: boolean;
  reminderTextOk: boolean;
  checkinFrequency: 'daily' | '1x-month' | '2x-month' | '3x-month' | '4x-month';
  checkinMode: 'text' | 'live-call';
  trainingDays: number;
  trainingStyle: TrainingStyle;
  sessionMinutes: 30 | 45 | 60;
  dislikedExercises: string[];
  hurtExercises: string[];
  exerciseFeedback: ExerciseFeedback[];
  balanceTests: BalanceTest[];
  doctorCleared: boolean;
  reducedMotion: boolean;
  focus: Record<string, number>;
  socialPermission: boolean;
  steps: LogEntry[];
  cesStep: Record<string, number>;
  phaseOverride: number | null;
  phase5Approved: boolean;
  // Coach-only override for the severe-imbalance corrective-first
  // block. Server-pinned like phase5Approved; the client never sets it.
  correctiveOverrideApproved?: boolean;
  correctiveOverrideReviewedAt?: string;
  // When the override was granted. An override older than the latest
  // assessment submission does not carry over a retake (Dec 19, 2026).
  correctiveOverrideAt?: string;
  // When the latest assessment was submitted, so a retake can retire
  // an older corrective override. Optional on old profiles.
  assessmentSubmittedAt?: string;
  // HIIT safety gate (Dec 19, 2026): heart, blood pressure, or
  // pregnancy flags keep HIIT locked until Derek clears it in Coach.
  // Server-pinned like phase5Approved; the client never sets it.
  hiitClearedByCoach?: boolean;
  // Pain reports stay active until Derek clears them in Coach.
  // painClearedAt is that clear time; reports and check-in pain notes
  // at or before it no longer block training.
  painReports?: PainReport[];
  painClearedAt?: string;
  // Sleep, energy, and recovery volume choices (Dec 19, 2026): the
  // client can take the adjusted workout, override to the full plan,
  // or pick a light day. Every choice is recorded here so Derek sees
  // it in Coach. Keyed to the check-in that set the tier, so a new
  // check-in starts fresh instead of inheriting an old override.
  volumeChoices?: VolumeChoiceEntry[];
  // Coach rest-rule override for one occurrence: honored only when
  // restOverrideApprovedAt is today or yesterday, so it never becomes
  // a permanent pass to train the same muscles daily.
  restOverrideApproved?: boolean;
  restOverrideApprovedAt?: string;
  cesSheet?: { marks: string[]; sides?: Record<string, 'right' | 'left' | 'both'>; davies?: { right: number | null; left: number | null }; notes: string; date: string };
  manaLastRefill: string;
  week13Goal: string | null;
  week13PlanRequested: boolean;
  // Tab-badge "seen" counters: how much gear the client had seen the last
  // time they opened Armor, and which journey week they had seen the last
  // time they opened Journey. Badges clear when the tab is visited.
  armorSeenCount: number;
  journeySeenWeek: number;
  // Community board: opt-in only, off by default. Turning it off removes
  // the client from the board. Only the guardian name and this month's
  // consistency counts are ever shared. Never a real name, weight, or
  // measurements.
  communityOptIn: boolean;
  trialStartedAt: string | null;
  betaRedeemed: boolean;
  betaRedeemedAt?: string | null;
  betaExpiresAt?: string | null;
  betaExpired?: boolean;
  joinedAt: string;
  lastActive: string;
  streakDays: number;
  lastWorkoutDate: string | null;
  // Streak bonus milestones already paid (7, 14, 30 days), so a bonus
  // is never paid twice. See STREAK_BONUSES below.
  streakBonuses?: number[];
}

export function defaultProfile(email = '', displayName = ''): ProfileDoc {
  const now = new Date().toISOString();
  return {
    version: 1,
    displayName,
    email,
    guardian: null,
    guardianPicked: false,
    tutorialDone: false,
    storySkipped: false,
    assessment: null,
    assessmentDone: false,
    healthFlags: [],
    contraindications: [],
    body: { sex: '', heightIn: null, weightLb: null, goalWeightLb: null, age: null, activity: '' },
    equipment: [],
    goals: [],
    goalMetrics: [],
    mainGoal: '',
    xp: 0,
    level: 1,
    mana: 10,
    badges: [],
    armorEarned: [],
    rarityEarned: [],
    prs: [],
    workouts: [],
    deletedWorkouts: [],
    sessions: null,
    cardio: [],
    checkins: [],
    sleep: [],
    measurements: [],
    photos: [],
    quests: [],
    retests: [],
    bossHp: {},
    spellLastCastDay: {},
    combatComboCount: 0,
    combatComboDay: '',
    combatComboBest: 0,
    combatAssistDay: '',
    combatSound: false,
    combatHaptics: false,
    proteinMeals: [],
    nutritionJournal: [],
    nutritionPlateau: {},
    powerChargeUsed: 0,
    powerChargeUsedDay: '',
    assessmentVideos: [],
    progressPhotos: [],
    balanceBaseline: null,
    messages: [],
    nudges: [],
    nutritionEnabled: false,
    calorieCalcEnabled: false,
    largeText: false,
    reminderTimes: { workout: '07:30', checkin: '20:00', streak: '18:00' },
    notificationPrefs: { workout: true, checkin: true, streak: true, message: true, assessment: true },
    quietHours: { start: '21:00', end: '07:00' },
    timeZone: '',
    reminderPhone: '',
    reminderEmail: '',
    reminderEmailOk: false,
    reminderTextOk: false,
    checkinFrequency: 'daily',
    checkinMode: 'text',
    trainingDays: 3,
    trainingStyle: 'full-body',
    sessionMinutes: 30,
    dislikedExercises: [],
    hurtExercises: [],
    exerciseFeedback: [],
    balanceTests: [],
    painReports: [],
    doctorCleared: false,
    reducedMotion: false,
    focus: {},
    socialPermission: false,
    steps: [],
    cesStep: {},
    phaseOverride: null,
    phase5Approved: false,
    manaLastRefill: now.slice(0, 10),
    week13Goal: null,
    week13PlanRequested: false,
    armorSeenCount: 0,
    journeySeenWeek: 0,
    communityOptIn: false,
    trialStartedAt: null,
    betaRedeemed: false,
    joinedAt: now,
    lastActive: now,
    streakDays: 0,
    lastWorkoutDate: null,
    streakBonuses: [],
  };
}

/** Fill in any field missing from a profile saved by an older version of
 * the app, so old accounts never crash a tab that touches a newer field.
 * Profiles are saved whole, so a field added later (steps, prs, progress
 * photos, retests, ...) stays undefined forever on an old account unless
 * it is filled in here. Idempotent: a complete profile comes back unchanged. */
export function normalizeProfile(raw: unknown): ProfileDoc {
  const base = defaultProfile();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<ProfileDoc>;
  const out: ProfileDoc = { ...base, ...r };
  const arrFields = [
    'healthFlags', 'contraindications', 'equipment', 'goals', 'badges',
    'armorEarned', 'armorEarnedEver', 'rarityEarned', 'prs', 'workouts', 'deletedWorkouts', 'cardio', 'checkins',
    'sleep', 'measurements', 'photos', 'quests', 'retests', 'proteinMeals',
    'assessmentVideos', 'progressPhotos', 'messages', 'nudges', 'nutritionJournal',
    'dislikedExercises', 'hurtExercises', 'steps', 'exerciseFeedback', 'balanceTests', 'painReports', 'volumeChoices',
  ] as const;
  for (const f of arrFields) {
    if (!Array.isArray((r as Record<string, unknown>)[f])) (out as unknown as Record<string, unknown>)[f] = [];
  }
  // Drop null/non-object entries from object arrays: one bad entry
  // (partial save, old shape) must never crash a tab reading .date.
  for (const f of ['checkins', 'sleep', 'workouts', 'deletedWorkouts', 'quests', 'retests', 'painReports', 'volumeChoices', 'balanceTests', 'cardio', 'measurements', 'messages', 'nudges', 'exerciseFeedback', 'goals', 'goalMetrics', 'prs', 'photos', 'progressPhotos', 'assessmentVideos', 'proteinMeals', 'nutritionJournal', 'steps'] as const) {
    const v = (out as unknown as Record<string, unknown>)[f];
    if (Array.isArray(v)) (out as unknown as Record<string, unknown>)[f] = v.filter((x) => x && typeof x === 'object');
  }
  if (!Array.isArray((r as Record<string, unknown>).goalMetrics)) out.goalMetrics = [];
  out.nutritionJournal = (out.nutritionJournal || [])
    .filter((x) => x && typeof x === 'object' && typeof x.text === 'string' && x.text.trim())
    .map((x) => ({ id: typeof x.id === 'string' && x.id ? x.id : `nj-${String(x.date || '')}`, date: typeof x.date === 'string' ? x.date : '', text: x.text.trim().slice(0, 2000) }))
    .slice(-30);
  out.nutritionPlateau = out.nutritionPlateau && typeof out.nutritionPlateau === 'object' && !Array.isArray(out.nutritionPlateau)
    ? out.nutritionPlateau : {};
  // Deleted-workout tombstones: keep only well-formed ones, newest
  // 50, so a corrupt entry can never wedge the server merge.
  out.deletedWorkouts = (out.deletedWorkouts || [])
    .filter((t) => t && typeof t === 'object' && typeof t.id === 'string' && !!t.id)
    .map((t) => ({
      id: t.id,
      xpEarned: typeof t.xpEarned === 'number' && Number.isFinite(t.xpEarned) && t.xpEarned > 0 ? Math.floor(t.xpEarned) : 0,
      badgesEarned: Array.isArray(t.badgesEarned) ? t.badgesEarned.filter((x): x is string => typeof x === 'string') : [],
      gearEarned: Array.isArray(t.gearEarned) ? t.gearEarned.filter((x): x is string => typeof x === 'string') : [],
      deletedAt: typeof t.deletedAt === 'string' ? t.deletedAt : '',
    }))
    .slice(-50);
  // Goblet squat id merge (Dec 20, 2026 org audit): the Phase 3
  // workouts called the move 'dumbbell-goblet-squat' while every
  // other phase called it 'goblet-squat', so last-time weights, PR
  // baselines, and hurt/disliked flags split across two ids for one
  // move. Rewrite every stored reference to the one id. PR entries
  // key on the display name, which never changed, so they need no
  // rewrite. If one workout somehow logged both ids, keep the
  // heavier entry (then more reps, then more sets) so no best is
  // lost. Idempotent: a merged profile has no old id left.
  {
    const OLD_GOBLET = 'dumbbell-goblet-squat';
    const NEW_GOBLET = 'goblet-squat';
    const mergeLog = (log: Record<string, unknown> | undefined) => {
      if (!log || typeof log !== 'object' || !(OLD_GOBLET in log)) return;
      const oldEntry = log[OLD_GOBLET] as { w?: string; r?: string; s?: string } | undefined;
      const newEntry = log[NEW_GOBLET] as { w?: string; r?: string; s?: string } | undefined;
      delete log[OLD_GOBLET];
      if (!newEntry) { log[NEW_GOBLET] = oldEntry; return; }
      const score = (e?: { w?: string; r?: string; s?: string }) =>
        [Number(e?.w) || 0, Number(e?.r) || 0, Number(e?.s) || 0];
      const a = score(oldEntry); const b = score(newEntry);
      if (a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2])))) {
        log[NEW_GOBLET] = oldEntry;
      }
    };
    for (const w of out.workouts as Record<string, unknown>[]) {
      if (w && typeof w === 'object') mergeLog(w.log as Record<string, unknown> | undefined);
    }
    if (out.sessions && typeof out.sessions === 'object') {
      mergeLog(out.sessions.log as Record<string, unknown> | undefined);
    }
    const remapIds = (ids: string[]) => [...new Set((ids || []).map((id) => (id === OLD_GOBLET ? NEW_GOBLET : id)))];
    out.hurtExercises = remapIds(out.hurtExercises);
    out.dislikedExercises = remapIds(out.dislikedExercises);
    for (const f of out.exerciseFeedback || []) {
      if (f && f.exerciseId === OLD_GOBLET) f.exerciseId = NEW_GOBLET;
    }
  }
  // Migrate stored goal types (Derek, Nov 28, 2026): an older account
  // can hold a goal type that is not a current goal id, so every
  // goal-gated read (Metrics, badges, notices) fell through to the
  // no-goal branch even though the goal label showed fine. Resolve
  // from the stored label and rewrite the type in place, so the stored
  // doc is fixed once instead of worked around on every read.
  for (const g of out.goals as Record<string, unknown>[]) {
    if (!g || typeof g !== 'object') continue;
    const t = typeof g.type === 'string' ? g.type : '';
    if (t && GOAL_TYPES.some((x) => x.id === t)) continue;
    const label = typeof g.label === 'string' ? g.label.trim().toLowerCase() : '';
    const byLabel = label ? GOAL_TYPES.find((x) => x.label.toLowerCase() === label) : undefined;
    if (byLabel) {
      g.type = byLabel.id;
    } else if (t.trim().toLowerCase() === 'strength') {
      g.type = 'stronger';
    }
  }
  // First assessment saved before coach review existed has no status:
  // it was saved under the old instant-place system, so it counts as
  // approved. A status that is not one of the three known values is
  // treated the same way, never as pending. A profile with no
  // assessment yet keeps no status.
  if (out.assessmentDone) {
    const s = (out as { assessmentStatus?: string }).assessmentStatus;
    if (s !== 'pending' && s !== 'approved' && s !== 'not-yet') out.assessmentStatus = 'approved';
  }
  // Retests saved before coach review existed have no status: they were
  // saved under the old instant-advance system, so they count as
  // approved. A status that is not one of the three known values is
  // treated the same way, never as pending.
  for (const rt of out.retests as Record<string, unknown>[]) {
    if (rt && typeof rt === 'object') {
      const s = rt.status;
      if (s !== 'pending' && s !== 'approved' && s !== 'not-yet') rt.status = 'approved';
    }
  }
  out.body = { ...base.body, ...((r.body as object) || {}) };
  out.reminderTimes = { ...base.reminderTimes, ...((r.reminderTimes as object) || {}) };
  // Each reminder time is either a real HH:MM time or '' (off).
  // Anything else (a stale or hand-edited value) falls back to the
  // default time instead of breaking the Today reminder cards.
  for (const k of ['workout', 'checkin', 'streak'] as const) {
    const v = out.reminderTimes[k];
    if (v !== '' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || ''))) {
      out.reminderTimes[k] = base.reminderTimes[k];
    }
  }
  // Reminder contact (Derek, Nov 24, 2026): optional email and phone so
  // reminders can be sent later if a client forgets to log in. Nothing
  // is sent yet. Old profiles have neither field, so the sign-up email
  // pre-fills the reminder email and the phone starts empty.
  if (typeof out.reminderPhone !== 'string') out.reminderPhone = '';
  else out.reminderPhone = out.reminderPhone.trim();
  if (typeof out.reminderEmail !== 'string' || !out.reminderEmail.trim()) {
    out.reminderEmail = typeof out.email === 'string' ? out.email.trim() : '';
  } else {
    out.reminderEmail = out.reminderEmail.trim();
  }
  // Reminder permissions (Derek, Nov 24, 2026): both off unless the
  // client turned them on. Old profiles have neither flag.
  if (typeof out.reminderEmailOk !== 'boolean') out.reminderEmailOk = false;
  if (typeof out.reminderTextOk !== 'boolean') out.reminderTextOk = false;
  // Phone notification prefs: only an explicit false turns a kind
  // off, so old profiles and corrupt values cannot silently mute
  // or unmute anything. Quiet hours must be real HH:MM times or
  // they fall back to 9pm to 7am. Timezone must be a string the
  // server can hand to Intl; anything else clears to the fallback.
  const rawPrefs = (r.notificationPrefs && typeof r.notificationPrefs === 'object'
    ? r.notificationPrefs
    : {}) as Record<string, unknown>;
  out.notificationPrefs = {
    workout: rawPrefs.workout !== false,
    checkin: rawPrefs.checkin !== false,
    streak: rawPrefs.streak !== false,
    message: rawPrefs.message !== false,
    assessment: rawPrefs.assessment !== false,
  };
  const rawQuiet = (r.quietHours && typeof r.quietHours === 'object'
    ? r.quietHours
    : {}) as Record<string, unknown>;
  const validTime = (v: unknown, fallback: string) =>
    typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fallback;
  out.quietHours = {
    start: validTime(rawQuiet.start, base.quietHours.start),
    end: validTime(rawQuiet.end, base.quietHours.end),
  };
  out.timeZone = typeof r.timeZone === 'string' && /^[A-Za-z_]+\/[A-Za-z_+-]+$/.test(r.timeZone)
    ? r.timeZone
    : '';
  if (!out.bossHp || typeof out.bossHp !== 'object') out.bossHp = {};
  if (!out.focus || typeof out.focus !== 'object') out.focus = {};
  if (!out.cesStep || typeof out.cesStep !== 'object') out.cesStep = {};
  // A guardian that is not a plain object (corrupt or hand-edited
  // profile) is no guardian: writing fields onto a string or array
  // below would throw and take the whole profile load down with it.
  if (!out.guardian || typeof out.guardian !== 'object' || Array.isArray(out.guardian)) out.guardian = null;
  // Hair and build are optional on old profiles: fill in safe defaults so
  // the avatar never crashes and always has a look. Every picker field
  // is validated against the same option lists Customize and onboarding
  // offer, so an unknown saved value can never leave a picker with
  // nothing selected, a preview that disagrees with the label, or a
  // crash (BACK_ITEMS[classId] on an unknown class).
  if (out.guardian) {
    if (typeof out.guardian.name !== 'string' || !out.guardian.name.trim()) out.guardian.name = 'Brave Beginner';
    out.guardian.name = out.guardian.name.trim().slice(0, 40);
    if (!['Guardian', 'Ranger', 'Spellweaver'].includes(out.guardian.classId)) out.guardian.classId = 'Guardian';
    if (!(GUARDIAN_COLORS as readonly string[]).includes(out.guardian.color)) out.guardian.color = 'Navy';
    if (!(GUARDIAN_GEMS as readonly string[]).includes(out.guardian.gem)) out.guardian.gem = 'Sapphire';
    if (typeof out.guardian.cape !== 'boolean') out.guardian.cape = true;
    const look = out.guardian.look === 'Male' ? 'Male' : 'Female';
    out.guardian.look = look;
    const validHair = HAIR_OPTIONS[look];
    if (!out.guardian.hair || !validHair.includes(out.guardian.hair)) {
      out.guardian.hair = DEFAULT_HAIR[look];
    }
    if (!out.guardian.hairColor || !(HAIR_COLORS as readonly string[]).includes(out.guardian.hairColor)) {
      out.guardian.hairColor = 'Brown';
    }
    if (!(BUILD_OPTIONS as readonly string[]).includes(out.guardian.build || '')) {
      out.guardian.build = 'Athletic';
    }
    // Skin tone: old profiles have none, so fill in 'Light', the tone
    // the avatar shipped with. An unknown value is reset the same way.
    if (!out.guardian.skinColor || !(SKIN_TONES as readonly string[]).includes(out.guardian.skinColor)) {
      out.guardian.skinColor = 'Light';
    }
    // Equipped gear: an unknown id (a piece that no longer exists) is
    // cleared, so the avatar falls back to the class weapon / no trim.
    for (const f of ['equippedWeaponId', 'equippedArmorId'] as const) {
      const v = out.guardian[f];
      if (v && !ARMOR.some((a) => a.id === v)) out.guardian[f] = undefined;
    }
    // Per-kind armor slots (Dec 5, 2026): migrate the old single
    // equippedArmorId into its own kind slot, so a guardian who was
    // wearing boots keeps wearing boots. The old field is cleared
    // after migration so it never overwrites the map again. Unknown
    // ids in the map are cleared the same way as above.
    // A corrupt equippedArmorByKind (string, number, array from a
    // hand-edited or partial save) must never crash profile load:
    // deleting keys on a string or writing a kind onto a number
    // throws in strict mode. Anything that is not a plain object
    // starts over as an empty map; the legacy equippedArmorId
    // migration below still rescues the one worn piece.
    const rawByKind: unknown = out.guardian.equippedArmorByKind;
    const byKind: Record<string, string> =
      rawByKind && typeof rawByKind === 'object' && !Array.isArray(rawByKind)
        ? { ...(rawByKind as Record<string, string>) }
        : {};
    const g = out.guardian;
    if (g.equippedArmorId) {
      const piece = ARMOR.find((a) => a.id === g.equippedArmorId);
      if (piece) {
        const kind = armorKind(piece);
        if (!byKind[kind]) byKind[kind] = piece.id;
      }
      g.equippedArmorId = undefined;
    }
    for (const kind of Object.keys(byKind)) {
      if (!ARMOR.some((a) => a.id === byKind[kind])) delete byKind[kind];
    }
    out.guardian.equippedArmorByKind = byKind;
    // Default mood: old profiles have none, so fill in 'determined',
    // the look the avatar shipped with. An unknown value is reset
    // the same way.
    if (!out.guardian.mood || !(GUARDIAN_MOODS as readonly string[]).includes(out.guardian.mood)) {
      out.guardian.mood = 'determined';
    }
    // Wings: an unknown value is cleared back to the Level 8
    // Feathered default. Earned-ness is checked where wings are
    // picked (Customize) and on the server save gate.
    if (out.guardian.wing !== undefined && !isWingChoice(out.guardian.wing)) {
      out.guardian.wing = undefined;
    }
    // Back item: migrate a legacy wing pick to its milestone slot,
    // clear unknown values back to the Level 8 first-tier default.
    if (out.guardian.backItem !== undefined && !isBackItemChoice(out.guardian.backItem)) {
      out.guardian.backItem = undefined;
    }
    if (out.guardian.backItem === undefined && out.guardian.wing !== undefined) {
      out.guardian.backItem = out.guardian.wing === 'none' ? 'none' : WING_TO_SLOT[out.guardian.wing];
    }
    // Per-part colors default to the overall color, so old profiles and a
    // single overall pick still look the same.
    const validColors = GUARDIAN_COLORS as readonly string[];
    for (const f of ['bodyColor', 'armColor', 'legColor', 'capeColor'] as const) {
      const v = out.guardian[f];
      if (!v || !validColors.includes(v)) out.guardian[f] = out.guardian.color;
    }
    // Badge cosmetics: keep only real picks in the right slot whose
    // badge is actually earned. A badge removed by deleting a
    // mistapped workout takes its cosmetic with it here.
    out.guardian.badgeCosmetics = sanitizeBadgeCosmetics(
      out.guardian.badgeCosmetics,
      Array.isArray(out.badges) ? out.badges.filter((b): b is string => typeof b === 'string') : [],
    );
  }
  // A check-in pick saved by an older version can pair a live video call
  // with a text frequency, or a text check-in with a weekly frequency.
  // Text check-in is daily only, and video calls are 30 minutes, at most
  // once a week, 1 to 4 times a month, so an invalid pick is reset here,
  // on every load.
  // A corrective override granted before the latest assessment was
  // submitted does not survive that retake: the new assessment gets
  // its own review. Only when both dates are known.
  if (out.correctiveOverrideApproved === true) {
    const overrideAt = out.correctiveOverrideAt || out.correctiveOverrideReviewedAt || '';
    const submittedAt = out.assessmentSubmittedAt || '';
    if (overrideAt && submittedAt && overrideAt < submittedAt) out.correctiveOverrideApproved = false;
  }
  if (typeof out.hiitClearedByCoach !== 'boolean') out.hiitClearedByCoach = false;
  out.checkinMode = normalizeCheckinMode(out.checkinMode);
  out.checkinFrequency = normalizeCheckinFrequency(out.checkinMode, out.checkinFrequency);
  if (typeof out.xp !== 'number') out.xp = 0;
  if (typeof out.mana !== 'number') out.mana = 10;
  if (typeof out.powerChargeUsed !== 'number') out.powerChargeUsed = 0;
  if (typeof out.powerChargeUsedDay !== 'string') out.powerChargeUsedDay = '';
  if (typeof out.level !== 'number') out.level = 1;
  if (typeof out.armorSeenCount !== 'number') out.armorSeenCount = 0;
  if (typeof out.journeySeenWeek !== 'number') out.journeySeenWeek = 0;
  if (typeof out.communityOptIn !== 'boolean') out.communityOptIn = false;
  if (typeof out.streakDays !== 'number') out.streakDays = 0;
  if (typeof out.trainingDays !== 'number') out.trainingDays = 3;
  if (out.sessionMinutes !== 30 && out.sessionMinutes !== 45 && out.sessionMinutes !== 60) out.sessionMinutes = 30;
  if (typeof out.doctorCleared !== 'boolean') out.doctorCleared = false;
  if (typeof out.reducedMotion !== 'boolean') out.reducedMotion = false;
  if (out.trainingStyle !== 'full-body' && out.trainingStyle !== 'ppl' && out.trainingStyle !== 'short' && out.trainingStyle !== 'upper-lower') out.trainingStyle = 'full-body';
  // Week anchor migration (Dec 18, 2026): a profile approved before
  // week-by-time existed, or approved on the server (which sets
  // status and reviewedAt but not the anchor), gets its anchor
  // derived here from the review dates. Idempotent once anchored.
  syncWeekAnchor(out);
  if (typeof out.bossCastsToday !== 'number') out.bossCastsToday = 0;
  if (typeof out.bossCastsDay !== 'string') out.bossCastsDay = '';
  // Spell cooldowns: keep only real spell ids with real day keys.
  {
    const rawCd: unknown = out.spellLastCastDay;
    const cd: Record<string, string> = {};
    if (rawCd && typeof rawCd === 'object' && !Array.isArray(rawCd)) {
      for (const [id, day] of Object.entries(rawCd as Record<string, unknown>)) {
        if (SPELLS.some((sp) => sp.id === id) && typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)) cd[id] = day;
      }
    }
    out.spellLastCastDay = cd;
  }
  // Combat experience fields: clamp counts, validate day keys,
  // booleans default off. Corrupt values can never buy damage:
  // bonuses are recomputed and capped in recordCast either way.
  out.combatComboCount = typeof out.combatComboCount === 'number' && Number.isFinite(out.combatComboCount)
    ? Math.max(0, Math.min(365, Math.floor(out.combatComboCount))) : 0;
  out.combatComboBest = typeof out.combatComboBest === 'number' && Number.isFinite(out.combatComboBest)
    ? Math.max(out.combatComboCount, Math.min(365, Math.floor(out.combatComboBest))) : out.combatComboCount;
  if (typeof out.combatComboDay !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(out.combatComboDay)) out.combatComboDay = '';
  if (typeof out.combatAssistDay !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(out.combatAssistDay)) out.combatAssistDay = '';
  if (typeof out.combatSound !== 'boolean') out.combatSound = false;
  if (typeof out.combatHaptics !== 'boolean') out.combatHaptics = false;
  // Earned gear (Dec 18, 2026): recomputed from current rules and
  // unioned with the validated ever-earned set, so gear is never
  // lost when a streak breaks, cardio drops, or the class switches,
  // and a stale stored piece that was never legitimately earned
  // (the Sunforged chestplate on a fresh pending account) never
  // resurrects. While the assessment is provisional, nothing is
  // earned or shown, but the ever-earned record is preserved so a
  // retake under review does not wipe legitimately earned gear.
  // Equipped pieces that are not earned are unequipped so they
  // never display or persist as worn.
  const earnedNow = earnedArmorIds(out);
  out.armorEarned = earnedNow;
  out.rarityEarned = earnedNow;
  if (assessmentApproved(out)) {
    out.armorEarnedEver = earnedNow;
  } else if (!Array.isArray(out.armorEarnedEver)) {
    out.armorEarnedEver = [];
  }
  if (assessmentApproved(out) && out.armorSeenCount > earnedNow.length) out.armorSeenCount = earnedNow.length;
  if (out.guardian) {
    const earnedSet = new Set(earnedNow);
    if (out.guardian.equippedWeaponId && !earnedSet.has(out.guardian.equippedWeaponId)) {
      out.guardian.equippedWeaponId = undefined;
    }
    const byKind = out.guardian.equippedArmorByKind || {};
    for (const kind of Object.keys(byKind)) {
      if (byKind[kind] && !earnedSet.has(byKind[kind] as string)) delete byKind[kind];
    }
    out.guardian.equippedArmorByKind = byKind;
    // Spell loadout: unlocked spells only, slot-capped, starters
    // filled when empty, so Combat always has a castable spell.
    out.guardian.equippedSpellIds = sanitizeLoadout(out.guardian.equippedSpellIds, spellContextForDoc(out));
  }
  return out;
}

/** Unlock context for spells: level, badges, bosses beaten, phase. */
export function spellContextForDoc(doc: ProfileDoc): SpellContext {
  return {
    classId: doc.guardian?.classId,
    level: levelForXp(doc.xp),
    badges: Array.isArray(doc.badges) ? doc.badges.filter((b): b is string => typeof b === 'string') : [],
    bossesBeaten: Object.values(doc.bossHp || {}).filter((hp) => typeof hp === 'number' && hp <= 0).length,
    phase: phaseForDoc(doc),
  };
}

export function levelForXp(xp: number): number {
  // Level thresholds: roughly 100 XP per level, growing slowly.
  let level = 1;
  let need = 100;
  let remaining = xp;
  while (remaining >= need && level < 30) {
    remaining -= need;
    level += 1;
    need = 100 + (level - 1) * 25;
  }
  return level;
}

export function titleForLevel(level: number): string {
  if (level >= 15) return 'Hero';
  if (level >= 10) return 'Guardian';
  if (level >= 5) return 'Adventurer';
  return 'Apprentice';
}

export function recoveryParts(sleepHours: number, aches: number, energy: number, rested: boolean) {
  // Sleep 40 / Aches 25 / Energy 25 / Rest rhythm 10. Each part is
  // points earned out of its own top score, so the parts add to the
  // total. Display only: the score math is unchanged.
  const sleep = Math.max(0, Math.min(40, (sleepHours / 8) * 40));
  const ache = Math.max(0, Math.min(25, ((10 - aches) / 10) * 25));
  const en = Math.max(0, Math.min(25, (energy / 10) * 25));
  const rest = rested ? 10 : 0;
  return { sleep, aches: ache, energy: en, rest, total: Math.round(sleep + ache + en + rest) };
}

export function recoveryScore(sleepHours: number, aches: number, energy: number, rested: boolean): number {
  return recoveryParts(sleepHours, aches, energy, rested).total;
}

/** Plain line naming each recovery part as points earned of its top
 * score, so 40, 25, 25, 10 never reads as parts that should add to
 * the total. One decimal where needed, so the parts do add up. */
export function recoveryPartsLine(sleepHours: number, aches: number, energy: number, rested: boolean): string {
  const p = recoveryParts(sleepHours, aches, energy, rested);
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  return `Sleep ${fmt(p.sleep)} of 40, aches ${fmt(p.aches)} of 25, energy ${fmt(p.energy)} of 25, rest rhythm ${fmt(p.rest)} of 10.`;
}

/** Sleep label by the actual log date. Only a log from today is
 * "Last night" (sleep is logged in the morning for the night just
 * past). Anything older names its date, so a stale log never reads
 * as last night. */
export function lastSleepLabel(entry: { date?: string; hours?: number } | undefined): string {
  if (!entry || typeof entry.hours !== 'number') return 'No sleep logged yet';
  const hours = `${entry.hours} ${entry.hours === 1 ? 'hour' : 'hours'}`;
  const d = new Date(String(entry.date || ''));
  if (Number.isNaN(d.getTime())) return `Last logged: ${hours}`;
  const key = localDayKey(d);
  if (key === todayDayKey()) return `Last night: ${hours}`;
  if (key === yesterdayDayKey()) return `Last logged yesterday: ${hours}`;
  return `Last logged ${d.toLocaleDateString()}: ${hours}`;
}

export function proteinRange(goalWeightLb: number | null): string {
  if (!goalWeightLb) return '0.7 to 1 g per lb of goal body weight';
  return `${Math.round(goalWeightLb * 0.7)} to ${Math.round(goalWeightLb * 1)} g per day`;
}

export function fiberTarget(sex: string): string {
  if (sex === 'female') return 'about 25 g a day';
  if (sex === 'male') return 'about 38 g a day';
  return 'about 25 to 38 g a day';
}

export function normalizeCheckinMode(mode: string | undefined): 'text' | 'live-call' {
  return mode === 'live-call' ? 'live-call' : 'text';
}

export function checkinModeLabel(mode: string | undefined): string {
  if (mode === 'live-call') return 'live video call, 30 minutes';
  return 'text check-in in the app';
}

export function checkinFrequencyLabel(freq: string | undefined): string {
  if (freq === '1x-month') return '1 time a month';
  if (freq === '2x-month') return '2 times a month';
  if (freq === '3x-month') return '3 times a month';
  if (freq === '4x-month') return '4 times a month';
  return 'daily';
}

/** Daily check-in is in the app, every day: the client completes their
 * tasks in the app, then logs how it went. Text check-in is daily only,
 * there is no other text frequency to pick. Live video calls with Derek
 * are 30 minutes each, at most once a week, and the client picks 1, 2, 3,
 * or 4 a month. Recorded video is NOT a check-in type: it stays only for
 * form-check clips (assessment, and attached to a message to Derek about
 * form). */
export type CheckinFrequency = 'daily' | '1x-month' | '2x-month' | '3x-month' | '4x-month';
export function checkinFrequenciesForMode(mode: string | undefined): { value: CheckinFrequency; label: string }[] {
  if (mode === 'live-call') {
    return [
      { value: '1x-month', label: '1 time a month' },
      { value: '2x-month', label: '2 times a month' },
      { value: '3x-month', label: '3 times a month' },
      { value: '4x-month', label: '4 times a month' },
    ];
  }
  // Text check-in is daily only. No frequency picker for text.
  return [{ value: 'daily', label: 'Daily' }];
}

export function normalizeCheckinFrequency(mode: string | undefined, freq: string | undefined): CheckinFrequency {
  if (mode !== 'live-call') return 'daily';
  const allowed = checkinFrequenciesForMode(mode).map((f) => f.value);
  if (freq && allowed.includes(freq as CheckinFrequency)) return freq as CheckinFrequency;
  return '1x-month';
}

export function checkinPreferenceText(doc: ProfileDoc): string {
  const mode = normalizeCheckinMode(doc.checkinMode);
  const freq = normalizeCheckinFrequency(mode, doc.checkinFrequency);
  return `Your check-ins: ${checkinModeLabel(mode)}, ${checkinFrequencyLabel(freq)}.`;
}

export function phaseForDoc(doc: ProfileDoc): number {
  // Severe imbalance holds the phase in the corrective-first block.
  if (correctiveBlockActive(doc)) return 1;
  if (doc.phaseOverride) return doc.phaseOverride;
  return doc.assessment?.startingPhase ?? 1;
}

// ---------- Coach-reviewed first assessment (Derek, Nov 24, 2026) ----------
// The first assessment used to place the client in a phase the moment
// they tapped Finish, with no Derek review. Now the placement is
// PROVISIONAL: the client sees their starting phase, but workouts do
// not unlock until Derek approves the assessment in Coach. Approve
// confirms the placement and opens Week 1. Not yet leaves the
// placement provisional and the client can re-submit the assessment.
// No XP here: the +60 XP for the first assessment is earned on save,
// retests are +20 only on approve.
export type AssessmentStatus = 'pending' | 'approved' | 'not-yet';

export function assessmentStatus(doc: ProfileDoc): AssessmentStatus {
  const s = (doc as { assessmentStatus?: string }).assessmentStatus;
  if (s === 'pending' || s === 'approved' || s === 'not-yet') return s;
  return doc.assessmentDone ? 'approved' : 'pending';
}

export function assessmentApproved(doc: ProfileDoc): boolean {
  return doc.assessmentDone && assessmentStatus(doc) === 'approved';
}

export function assessmentPending(doc: ProfileDoc): boolean {
  return doc.assessmentDone && assessmentStatus(doc) === 'pending';
}

/** Apply Derek's review of a pending first assessment. Returns false
 * when there is no pending assessment (already reviewed, or never
 * saved). Approve confirms the provisional phase and opens Week 1.
 * Not yet keeps the phase provisional; the client re-submits. */
export function applyAssessmentReview(doc: ProfileDoc, approved: boolean): boolean {
  if (!doc.assessmentDone || assessmentStatus(doc) !== 'pending') return false;
  const now = new Date().toISOString();
  doc.assessmentStatus = approved ? 'approved' : 'not-yet';
  doc.assessmentReviewedAt = now;
  if (approved) {
    // The clock starts at approval, never at sign-up or assessment:
    // time spent waiting for Derek is not training time. The anchor
    // week is the placement block's first week (Phase 1 = Week 1,
    // Phase 2 = Week 5, Phase 3 = Week 9).
    doc.assessmentApprovedAt = now;
    doc.weekAnchorAt = now;
    doc.weekAnchorWeek = baseWeekForPhase(doc.assessment?.startingPhase ?? 1);
  }
  return true;
}

/** First week of a placement phase's block. */
export function baseWeekForPhase(phase: number): number {
  return phase >= 4 ? 13 : phase === 3 ? 9 : phase === 2 ? 5 : 1;
}

// ---------- Coach-reviewed retests (Derek, Nov 24, 2026) ----------
// A client cannot always see their own imbalance, so a retest is never
// self-graded. The client saves balance numbers plus their own view
// ("I think my movement looks clean"), and the retest sits PENDING until
// Derek reviews it in Coach. Only an APPROVED retest moves the phase,
// moves the corrective steps, or earns XP. Legacy retests saved before
// this change have no status field: they were saved under the old
// instant-advance system, so they count as approved.
export type RetestStatus = 'pending' | 'approved' | 'not-yet';

export function retestStatus(r: { status?: unknown }): RetestStatus {
  const s = (r as { status?: string }).status;
  return s === 'pending' || s === 'approved' || s === 'not-yet' ? s : 'approved';
}

export function approvedRetests(doc: ProfileDoc): LogEntry[] {
  return (doc.retests || []).filter((r) => retestStatus(r as never) === 'approved');
}

export function pendingRetests(doc: ProfileDoc): LogEntry[] {
  return (doc.retests || []).filter((r) => retestStatus(r as never) === 'pending');
}

export function hasApprovedRetest(doc: ProfileDoc, week: number): boolean {
  return approvedRetests(doc).some((r) => Number((r as { week?: number }).week || 0) === week);
}

export function hasCleanApprovedRetest(doc: ProfileDoc): boolean {
  return approvedRetests(doc).some((r) => (r as { clean?: boolean }).clean === true);
}

/** True when the client has an APPROVED retest for this week that they
 * called clean. Phase 4 needs a clean approved Week 12 retest, the
 * same as Phase 5 needs a clean approved retest: an approved retest
 * the client did not call clean never unlocks the next phase. */
export function hasCleanApprovedRetestWeek(doc: ProfileDoc, week: number): boolean {
  return approvedRetests(doc).some(
    (r) => Number((r as { week?: number }).week || 0) === week && (r as { clean?: boolean }).clean === true,
  );
}

/** Phase a retest week moves to, once Derek approves it. Weeks 4 and 8
 * move the phase; Week 12 moves to Phase 4, or to Phase 5 when Derek
 * has approved Phase 5 in Coach (the gate the Coach message promises:
 * clean retest plus his approval). A later clean retest (Week 24, 36,
 * 48, 52) also opens Phase 5 for a Phase 4 client when Derek has
 * approved it, so a client whose approval came after their Week 12
 * retest is not stuck in Phase 4. Later retests otherwise keep the
 * phase the client is in. */
export function retestNextPhase(doc: ProfileDoc, week: number): number {
  if (week >= 12 && (doc.phase5Approved === true) && phaseForDoc(doc) === 4) return 5;
  const mapped = week === 4 ? 2 : week === 8 ? 3 : week === 12 ? 4 : phaseForDoc(doc);
  // A retest never demotes: a client placed in Phase 3 whose first
  // retest lands on an early week keeps Phase 3.
  return Math.max(phaseForDoc(doc), mapped);
}

/** Apply Derek's review of one pending retest. Returns false when there
 * is no pending retest for that week (already reviewed, or never saved).
 * Approve, clean: phase moves, corrective steps for templates still
 * flagged move one step forward, +20 XP, badges are re-checked. An
 * approved retest that carries re-screened findings replaces the
 * assessment findings, so cleared templates leave the corrective
 * plan. Approve, not clean, no findings: the retest is recorded, but
 * the phase, corrective steps and XP stay put. Not yet:
 * nothing moves; the client stays in their phase until the next retest. */
export function applyRetestReview(doc: ProfileDoc, week: number, approved: boolean): boolean {
  const entry = (doc.retests || []).find(
    (r) => Number((r as { week?: number }).week || 0) === week && retestStatus(r as never) === 'pending',
  );
  if (!entry) return false;
  const now = new Date().toISOString();
  (entry as Record<string, unknown>).status = approved ? 'approved' : 'not-yet';
  (entry as Record<string, unknown>).reviewedAt = now;
  // Either verdict resolves the block: the next block's clock starts
  // at the review, so weeks spent held at the retest week waiting
  // for Derek do not burst the client through the next block.
  if (week + 1 > (doc.weekAnchorWeek || 0)) {
    doc.weekAnchorWeek = Math.min(52, week + 1);
    doc.weekAnchorAt = now;
  }
  if (!approved) return true;
  const clean = (entry as { clean?: boolean }).clean === true;
  // Phase is worked out before findings change, so clearing findings
  // in this same review cannot change the phase math mid-step.
  const nextPhase = clean ? retestNextPhase(doc, week) : null;
  // Re-screen (Dec 19, 2026): an approved retest may carry the
  // findings Derek re-checked. Those become the current findings, so
  // a cleared template leaves the corrective plan on its own and a
  // newly flagged one joins it. Unknown ids are dropped, never stored.
  const retest = entry as unknown as RetestEntry;
  const providedFindings = Array.isArray(retest.findings);
  if (providedFindings && doc.assessment) {
    const valid = new Set(CES_TEMPLATES.map((t) => t.id));
    const next = [...new Set((retest.findings || []).filter((f) => valid.has(f)))];
    retest.previousFindingsCount = doc.assessment.findings.length;
    retest.findings = next;
    doc.assessment = { ...doc.assessment, findings: next };
  }
  if (clean && nextPhase !== null) {
    doc.phaseOverride = nextPhase;
    doc.xp += 20;
  }
  // Corrective steps advance only for templates still flagged, never
  // all 17: a template that cleared has nothing to progress, and one
  // that was never flagged was never being worked. A clean retest
  // advances the still-flagged steps; so does an approved re-screen,
  // because the weeks of corrective work behind it were real.
  if (clean || providedFindings) {
    const flagged = new Set(doc.assessment?.findings || []);
    for (const t of CES_TEMPLATES) {
      if (!flagged.has(t.id)) continue;
      const cur = doc.cesStep?.[t.id] || 0;
      doc.cesStep = { ...(doc.cesStep || {}), [t.id]: Math.min(cur + 1, t.progression.length - 1) };
    }
  }
  // The balance baseline only moves once Derek has reviewed the
  // retest: unreviewed numbers must never earn gear. A pending save
  // leaves the old baseline alone (see Assessment.tsx).
  const balL = Number((entry as { balanceLeftSec?: number }).balanceLeftSec || 0);
  const balR = Number((entry as { balanceRightSec?: number }).balanceRightSec || 0);
  if (balL > 0 || balR > 0) doc.balanceBaseline = { left: balL, right: balR };
  awardBadges(doc);
  return true;
}


// ---------- Corrective time budget + severe imbalance gate ----------
// Derek, Dec 19, 2026: corrective work must not eat the workout, and
// it must stay in CES order. One whole template is about 10 minutes:
// Inhibit 2, Lengthen 2, Activation 4, Integration 2 (each step is
// dosed for both sides, so the old 5-minute estimate understated it).
// Inside a strength session corrective work is capped so the
// compounds and accessories still fit: 6 minutes in a 30-minute
// session, 9 in 45, 10 in 60. Whole templates go in first, in the
// order the assessment flagged them. Templates that do not fit whole
// move whole to a separate corrective day. Only when no whole
// template fits the cap does the first template split, and then only
// as a prefix in Inhibit, Lengthen, Activation, Integration order:
// activation never comes before lengthening, and the rest of that
// template continues on the separate day in the same order. That day
// is corrective work, not a strength workout: it does not count as
// training the muscles, so it sits well on a day between strength
// days and never replaces the rest rule.
export const CORRECTIVE_STEP_MINUTES = { inhibit: 2, lengthen: 2, activation: 4, integration: 2 } as const;
export type CorrectiveStepId = keyof typeof CORRECTIVE_STEP_MINUTES;
export const CORRECTIVE_STEP_ORDER: CorrectiveStepId[] = ['inhibit', 'lengthen', 'activation', 'integration'];
export const CORRECTIVE_TEMPLATE_MINUTES = 10;

export function correctiveCapMinutes(sessionMinutes: number): number {
  if (sessionMinutes >= 60) return 10;
  if (sessionMinutes >= 45) return 9;
  if (sessionMinutes >= 30) return 6;
  return Math.max(4, Math.round(sessionMinutes / 3));
}

/** Every health flag and contraindication on the doc, deduped. This
 * is the list contraindication rules are read from, so a flag recorded
 * in either place changes the plan the same way. */
export function docHealthFlags(doc: ProfileDoc): string[] {
  return [...new Set([...(doc.healthFlags || []), ...(doc.contraindications || [])].map((f) => String(f).trim()).filter(Boolean))];
}

interface ContraRulesLike {
  noFoamRoll?: boolean;
  noSupine?: boolean;
  avoidSupine?: boolean;
  noTwist?: boolean;
  avoidTwist?: boolean;
  noLoadedTwist?: boolean;
  avoidLoadedTwist?: boolean;
  noProne?: boolean;
  noFloorTransfer?: boolean;
  reasons?: string[];
  notes?: string[];
}

function contraRulesForDoc(doc: ProfileDoc): ContraRulesLike {
  return (contraindicationRulesFor(docHealthFlags(doc)) || {}) as ContraRulesLike;
}

export interface CorrectiveTemplatePlan {
  template: (typeof CES_TEMPLATES)[number];
  inWorkoutSteps: CorrectiveStepId[];
  separateDaySteps: CorrectiveStepId[];
  inWorkoutMinutes: number;
  separateDayMinutes: number;
  /** Replacement text for a step, when a contraindication or missing
   * equipment changes how that step is done. Render this instead of
   * the template text for that step. */
  stepText: Partial<Record<CorrectiveStepId, string>>;
  /** Steps to skip outright, with the plain reason. Their minutes are
   * already left out of the minute counts. */
  skippedSteps: { step: CorrectiveStepId; reason: string }[];
  /** Plain notes about swaps for this template, for example a seated
   * or standing alternative to a lying-on-your-back activation. */
  notes: string[];
}

export interface CorrectivePlan {
  templates: CorrectiveTemplatePlan[];
  fullMinutes: number;
  capMinutes: number;
  inWorkoutMinutes: number;
  separateDayMinutes: number;
  needsSeparateDay: boolean;
  line: string;
  separateDayLine: string;
  /** Contraindication notes that shaped this plan, in plain words. */
  contraindicationNotes: string[];
}

const SUPINE_STEP = /lying on your back|on your back|supine|dead bug|glute bridge|floor press|lying face up/i;
const TWIST_STEP = /russian twist|twist|trunk rotation|standing rotation/i;

export function correctivePlanForDoc(doc: ProfileDoc, sessionMinutes: number): CorrectivePlan {
  // Priority order is the order the assessment flagged them, so the
  // first flagged template is the first one worked in the workout.
  const byId = new Map(CES_TEMPLATES.map((t) => [t.id, t]));
  const templates = [...new Set(doc.assessment?.findings || [])]
    .map((id) => byId.get(id))
    .filter((t): t is (typeof CES_TEMPLATES)[number] => Boolean(t));
  const capMinutes = correctiveCapMinutes(sessionMinutes);
  const flags = docHealthFlags(doc);
  const rules = contraRulesForDoc(doc);
  const noFoamRoll = rules.noFoamRoll === true;
  const noSupine = rules.noSupine === true || rules.avoidSupine === true;
  const noTwist = rules.noTwist === true || rules.avoidTwist === true || rules.noLoadedTwist === true || rules.avoidLoadedTwist === true;
  const noProne = rules.noProne === true;
  const noFloorTransfer = rules.noFloorTransfer === true;
  const hasFoamRoller = (doc.equipment || []).includes('Foam roller') || (doc.equipment || []).includes('Gym full access');
  const contraindicationNotes: string[] = [];
  if (noFoamRoll) contraindicationNotes.push('No foam rolling with your health flags. The Inhibit step uses gentle hand pressure instead, or you skip it.');
  else if (!hasFoamRoller && templates.length > 0) contraindicationNotes.push('No foam roller in your equipment. The Inhibit step uses gentle hand pressure instead, or you skip it.');
  if (noSupine) contraindicationNotes.push('No lying on your back with your health flags. Lying-down activation steps swap to a seated or standing version.');
  if (noTwist) contraindicationNotes.push('No twisting under load with your health flags. Twist steps swap to a no-twist version.');
  if (noProne) contraindicationNotes.push('No lying face down with your health flags. Face-down steps swap to a seated or standing version.');
  if (noFloorTransfer) contraindicationNotes.push('No getting down to the floor and back up with your health flags. Use the standing or seated version of any floor step, or skip it and ask Derek.');
  for (const note of [...(rules.reasons || []), ...(rules.notes || [])]) {
    const text = String(note).trim();
    if (text && !contraindicationNotes.includes(text)) contraindicationNotes.push(text);
  }

  const plans: CorrectiveTemplatePlan[] = templates.map((template) => ({
    template,
    inWorkoutSteps: [],
    separateDaySteps: [],
    inWorkoutMinutes: 0,
    separateDayMinutes: 0,
    stepText: {},
    skippedSteps: [],
    notes: [],
  }));

  // Contraindication and equipment swaps, decided per step before
  // minutes are counted, so a skipped step never inflates the plan.
  for (const plan of plans) {
    const t = plan.template;
    if (noFoamRoll || !hasFoamRoller) {
      plan.stepText.inhibit = noFoamRoll
        ? 'No foam rolling with your health flags. Use gentle pressure with your hands on the same area for 30 to 60 seconds, or skip this step. Skip it if Derek or your doctor told you no pressure there. Then go to Lengthen.'
        : 'No foam roller needed. Use gentle pressure with your hands on the same area for 30 to 60 seconds, or skip this step and go to Lengthen.';
      plan.notes.push(noFoamRoll ? 'Inhibit swapped: no foam rolling, gentle hand pressure or skip.' : 'Inhibit swapped: no foam roller, gentle hand pressure or skip.');
    }
    for (const step of CORRECTIVE_STEP_ORDER) {
      const text = t[step];
      if (step === 'activation' && noSupine && SUPINE_STEP.test(text)) {
        plan.stepText.activation = 'Do this activation seated or standing instead of lying on your back, same muscles, same slow tempo. If you are not sure of the seated or standing version, skip it and ask Derek. Do not lie flat on your back for it.';
        plan.notes.push('Activation swapped: seated or standing instead of lying on your back.');
        continue;
      }
      if (noProne && /lying face down|face down|prone|bird dog/i.test(text)) {
        plan.stepText[step] = 'Do this step seated or standing instead of lying face down, same muscles, same slow tempo. If you are not sure of the seated or standing version, skip it and ask Derek.';
        plan.notes.push('Step swapped: seated or standing instead of lying face down.');
        continue;
      }
      if (noTwist && TWIST_STEP.test(text)) {
        plan.stepText[step] = 'Skip the twist version. Do the same step with no twisting and no load through a twist, ribs and hips facing the same way. If there is no no-twist version you know, skip this step and ask Derek.';
        plan.notes.push(`${step === 'activation' ? 'Activation' : 'Step'} swapped: no twisting under load.`);
        continue;
      }
      if (plan.stepText[step]) continue;
      const reason = exerciseContraindicationReason(text, flags);
      if (reason) {
        plan.stepText[step] = `Skip this step for now, because ${reason}. Ask Derek for your version.`;
        plan.skippedSteps.push({ step, reason: String(reason) });
      }
    }
  }

  const stepMinutes = (plan: CorrectiveTemplatePlan, step: CorrectiveStepId): number =>
    plan.skippedSteps.some((x) => x.step === step) ? 0 : CORRECTIVE_STEP_MINUTES[step];
  const templateMinutes = (plan: CorrectiveTemplatePlan): number =>
    CORRECTIVE_STEP_ORDER.reduce((sum, step) => sum + stepMinutes(plan, step), 0);

  // Whole templates first, in findings order. A template is never
  // split just to fill leftover cap minutes.
  let used = 0;
  let wholeInWorkout = 0;
  for (const plan of plans) {
    const mins = templateMinutes(plan);
    if (used + mins > capMinutes) break;
    plan.inWorkoutSteps = [...CORRECTIVE_STEP_ORDER];
    used += mins;
    wholeInWorkout += 1;
  }
  // No whole template fits: the first template splits as a prefix in
  // CES order, only when the cap can hold at least Inhibit and
  // Lengthen. Activation is never pulled ahead of Lengthen to fill
  // time, and Integration never jumps Activation.
  let partial: CorrectiveTemplatePlan | null = null;
  if (wholeInWorkout === 0 && plans.length > 0 && capMinutes >= CORRECTIVE_STEP_MINUTES.inhibit + CORRECTIVE_STEP_MINUTES.lengthen) {
    partial = plans[0];
    for (const step of CORRECTIVE_STEP_ORDER) {
      const mins = stepMinutes(partial, step);
      if (used + mins > capMinutes) break;
      partial.inWorkoutSteps.push(step);
      used += mins;
    }
    if (partial.inWorkoutSteps.length === 0) partial = null;
  }
  for (const plan of plans) {
    plan.separateDaySteps = CORRECTIVE_STEP_ORDER.filter((step) => !plan.inWorkoutSteps.includes(step));
    plan.inWorkoutMinutes = plan.inWorkoutSteps.reduce((sum, step) => sum + stepMinutes(plan, step), 0);
    plan.separateDayMinutes = plan.separateDaySteps.reduce((sum, step) => sum + stepMinutes(plan, step), 0);
  }
  const fullMinutes = plans.reduce((sum, plan) => sum + templateMinutes(plan), 0);
  const separateDayMinutes = fullMinutes - used;
  const needsSeparateDay = separateDayMinutes > 0;
  const separateCount = plans.filter((plan) => plan.separateDayMinutes > 0).length;
  const orderLine = 'Each template runs Inhibit, Lengthen, Activation, Integration, in that order.';
  return {
    templates: plans,
    fullMinutes,
    capMinutes,
    inWorkoutMinutes: used,
    separateDayMinutes,
    needsSeparateDay,
    contraindicationNotes,
    line: templates.length === 0
      ? 'No corrective warm-up flagged from your assessment.'
      : !needsSeparateDay
        ? `Corrective warm-up: ${templates.length === 1 ? '1 whole template' : `${templates.length} whole templates`}, about ${used} minutes, inside this ${sessionMinutes}-minute workout. ${orderLine}`
        : partial
          ? `Corrective warm-up is time-boxed in this ${sessionMinutes}-minute workout: the first steps of your first template, about ${used} minutes, in Inhibit, Lengthen, Activation, Integration order. The full corrective work is about ${fullMinutes} minutes. The other ${separateDayMinutes} minutes go on a separate corrective day, continuing in the same order.`
          : `Corrective warm-up: ${wholeInWorkout === 1 ? '1 whole template' : `${wholeInWorkout} whole templates`}, about ${used} minutes, inside this ${sessionMinutes}-minute workout, so you still have time to finish. The full corrective work is about ${fullMinutes} minutes. The other ${separateCount === 1 ? 'template' : `${separateCount} templates`}, about ${separateDayMinutes} minutes, go on a separate corrective day. ${orderLine}`,
    separateDayLine: needsSeparateDay
      ? `Separate corrective day: about ${separateDayMinutes} minutes, whole templates in Inhibit, Lengthen, Activation, Integration order${partial ? ', starting where the workout left off' : ''}. Do it on a day between strength days. It is corrective work, not a strength workout, so your muscles still get their rest.`
      : 'No separate corrective day needed. It all fits in the workout.',
  };
}

export interface SevereImbalance {
  severe: boolean;
  reasons: string[];
  findings: number;
  poorForms: number;
  balanceMinSec: number;
}

/** Plain severe-imbalance threshold from assessment data only. This
 * is a coaching gate, not a diagnosis: many flagged movement patterns,
 * poor form ratings, very short balance, or health flags together
 * mean fix the imbalance first before moving forward. */
export function severeImbalanceForDoc(doc: ProfileDoc): SevereImbalance {
  const a = doc.assessment;
  const findings = a?.findings.length ?? 0;
  const poorForms = a ? [a.squatForm, a.hingeForm, a.benchForm].filter((f) => f === 'poor').length : 0;
  // A blank balance (0, 0, or missing) is unmeasured, not a failed
  // test: it never triggers the balance reason. Only a measured side
  // over 0 and under 10 seconds counts.
  const measuredSides = a
    ? [Number(a.balanceLeftSec || 0), Number(a.balanceRightSec || 0)].filter((n) => Number.isFinite(n) && n > 0)
    : [];
  const balanceMinSec = measuredSides.length > 0 ? Math.min(...measuredSides) : 0;
  const healthCount = (doc.healthFlags?.length ?? 0) + (doc.contraindications?.length ?? 0);
  const reasons: string[] = [];
  if (findings >= 5) reasons.push(`${findings} movement patterns flagged`);
  if (findings >= 3 && poorForms >= 2) reasons.push(`${findings} movement patterns flagged and ${poorForms} poor form ratings`);
  if (findings >= 3 && balanceMinSec > 0 && balanceMinSec < 10) reasons.push(`${findings} movement patterns flagged and balance under 10 seconds on one side`);
  if (findings >= 4 && healthCount > 0) reasons.push(`${findings} movement patterns flagged with health flags to work around`);
  return { severe: reasons.length > 0, reasons, findings, poorForms, balanceMinSec };
}

function correctiveRetestImproved(doc: ProfileDoc): boolean {
  const a = doc.assessment;
  if (!a) return false;
  const since = doc.assessmentApprovedAt || doc.assessmentReviewedAt || '';
  return approvedRetests(doc).some((r) => {
    if (since && String(r.date || '') < since) return false;
    if ((r as { clean?: boolean }).clean === true) return true;
    // A not-clean retest releases the block only when its re-screen
    // shows fewer findings than before. Better balance alone no
    // longer releases it: balance was never the whole picture.
    const retest = r as unknown as RetestEntry;
    if (!Array.isArray(retest.findings)) return false;
    if (typeof retest.previousFindingsCount === 'number') {
      return retest.findings.length < retest.previousFindingsCount;
    }
    return retest.findings.length < a.findings.length;
  });
}

/** True when Derek's corrective override is in force for the current
 * assessment. An override older than the latest assessment submission
 * was granted for the old assessment and does not carry over. */
export function correctiveOverrideActive(doc: ProfileDoc): boolean {
  if (doc.correctiveOverrideApproved !== true) return false;
  const overrideAt = doc.correctiveOverrideAt || doc.correctiveOverrideReviewedAt || '';
  const submittedAt = doc.assessmentSubmittedAt || '';
  if (overrideAt && submittedAt && overrideAt < submittedAt) return false;
  return true;
}

/** Corrective-first block: severe imbalance holds the phase at Phase 1
 * and locks strength workouts until a retest improves or Derek
 * approves moving forward in Coach. Corrective days, walking, and
 * balance practice stay open. Derek cannot fix, treat, diagnose, or
 * cure pain; sharp, new, or worsening pain goes to a doctor or
 * physical therapist. */
export function correctiveBlockActive(doc: ProfileDoc): boolean {
  if (!doc.assessmentDone || assessmentStatus(doc) !== 'approved') return false;
  if (!severeImbalanceForDoc(doc).severe) return false;
  if (correctiveOverrideActive(doc)) return false;
  return !correctiveRetestImproved(doc);
}

export const CORRECTIVE_BLOCK_LINE =
  'Fix the imbalance first. Your assessment flagged enough movement patterns that strength workouts stay locked for now. Do your corrective day, walk, and practice balance. A retest that improves, or Derek approving it in Coach, opens strength training. Derek cannot fix, treat, diagnose, or cure pain. Sharp, new, or worsening pain goes to a doctor or physical therapist.';

/** Mana refills to full once a day. Call on save; harmless if already done today. Local day, not UTC. */
export function refillMana(doc: ProfileDoc): void {
  const today = localDayKey();
  if (doc.manaLastRefill !== today) {
    doc.mana = 10;
    doc.manaLastRefill = today;
  }
}

/** True when the list has an entry dated today (local date). Used to stop
 * the same daily reward being earned over and over by tapping again.
 * Local day, like isTodayLocal: a 9 PM Pacific log is today, not
 * tomorrow. Stored dates are UTC instants, so the raw slice would read
 * tomorrow after about 4 PM Pacific. */
export function loggedToday(entries: { date?: string }[] | undefined, kind?: string): boolean {
  return (entries || []).some((e) => {
    if (kind && (e as { kind?: string }).kind !== kind) return false;
    return isTodayLocal(e.date);
  });
}

/** Credited cardio minutes for one log entry. Clients log ACTUAL
 * minutes plus the intensity. Only the hard interval portion of a
 * HIIT session counts double, never the whole session: credit is
 * minutes plus the interval minutes, capped at the session length.
 * With no interval minutes logged, about a third of the session is
 * taken as hard intervals, so a 30-minute HIIT session credits about
 * 40, not 60. Zone 2 counts as logged. Old entries with no zone
 * count as logged. */
export function cardioCreditMinutes(entry: { minutes?: unknown; zone?: unknown; intervalMinutes?: unknown }): number {
  const mins = Number(entry.minutes || 0);
  if (!Number.isFinite(mins) || mins <= 0) return 0;
  // Sanity cap: a typo entry cannot credit more than 600 minutes.
  const capped = Math.min(mins, 600);
  if (entry.zone !== 'HIIT') return capped;
  const rawInterval = Number(entry.intervalMinutes);
  const interval = Number.isFinite(rawInterval) && rawInterval >= 0 ? rawInterval : capped / 3;
  return Math.min(600, capped + Math.min(interval, capped));
}

/** Credited cardio minutes across entries, optionally only since a time. */
export function cardioCreditedSum(entries: { date?: string; minutes?: unknown; zone?: unknown; intervalMinutes?: unknown }[] | undefined, sinceMs?: number): number {
  const futureCap = Date.now() + 24 * 60 * 60 * 1000;
  return (entries || [])
    .filter((c) => { const t = new Date(String(c.date)).getTime(); return Number.isFinite(t) && t <= futureCap && (sinceMs === undefined || t >= sinceMs); })
    .reduce((s, c) => s + cardioCreditMinutes(c), 0);
}

/** Credited Zone 2 minutes in total: every non-HIIT entry. Old
 * entries with no zone count here, the same as they count as logged. */
export function zone2BaseMinutes(doc: ProfileDoc): number {
  return (doc.cardio || [])
    .filter((c) => (c as { zone?: unknown }).zone !== 'HIIT')
    .reduce((sum, c) => sum + cardioCreditMinutes(c as { minutes?: unknown; zone?: unknown; intervalMinutes?: unknown }), 0);
}

function weeksSinceApproval(doc: ProfileDoc): number {
  const start = programStartMs(doc);
  if (start === null) return 0;
  return Math.max(0, Math.floor((Date.now() - start) / (7 * 24 * 60 * 60 * 1000)));
}

export interface Zone2Target {
  minutes: number;
  line: string;
}

/** Weekly Zone 2 target, ramped instead of presenting 150 to 300 on
 * day one: 60, then 90, 120, then 150 minutes a week as the weeks
 * since approval and the logged base grow. At 150 the range opens to
 * 150 to 300. Talk test: full sentences the whole time. */
export function zone2TargetForDoc(doc: ProfileDoc): Zone2Target {
  const weeks = weeksSinceApproval(doc);
  const base = zone2BaseMinutes(doc);
  const byWeeks = weeks >= 6 ? 150 : weeks >= 4 ? 120 : weeks >= 2 ? 90 : 60;
  const byBase = base >= 600 ? 150 : base >= 300 ? 120 : base >= 150 ? 90 : 60;
  const minutes = Math.max(byWeeks, byBase);
  if (minutes >= 150) {
    return { minutes, line: 'Zone 2 target: 150 to 300 minutes a week, easy enough to talk in full sentences the whole time. Build toward the top of that range only as it stays easy.' };
  }
  return { minutes, line: `Zone 2 target for now: about ${minutes} minutes a week, easy enough to talk in full sentences the whole time. It builds toward 150 to 300 minutes a week over the first weeks. Start where you are and add a little at a time.` };
}

export interface HiitGate {
  unlocked: boolean;
  line: string;
}

const HIIT_FLAG = /heart|coronary|blood pressure|hypertension|pregnan|osteoporosis|osteopenia|diabet|bleeding|blood thinner|anticoagulant|injury|surgery|dvt|blood clot|cancer/i;

/** HIIT gate (Dec 19, 2026): HIIT is not a day-one option. It unlocks
 * once the assessment is approved and either the client is in Phase 2
 * or later, or they have at least 4 weeks of approved training with
 * at least 300 credited Zone 2 minutes of base. Heart, blood
 * pressure, or pregnancy flags keep it locked until Derek clears it
 * in Coach, whatever the phase. */
export function hiitGateForDoc(doc: ProfileDoc): HiitGate {
  if (!assessmentApproved(doc)) {
    return { unlocked: false, line: 'HIIT unlocks after Derek approves your assessment and your easy cardio base is built. For now, Zone 2 walking is the work.' };
  }
  const flagged = docHealthFlags(doc).filter((f) => HIIT_FLAG.test(f));
  if (flagged.length > 0 && doc.hiitClearedByCoach !== true) {
    return { unlocked: false, line: 'HIIT stays locked with your health flags until Derek clears it in Coach and your doctor is fine with hard efforts. Zone 2 counts toward the same weekly total.' };
  }
  const phase = phaseForDoc(doc);
  const weeks = weeksSinceApproval(doc);
  const base = Math.round(zone2BaseMinutes(doc));
  if (phase >= 2 || (weeks >= 4 && base >= 300)) {
    return { unlocked: true, line: 'HIIT is open: 1 to 2 short sessions a week at most, hard efforts with easy recovery between. Only the hard interval minutes count double. If you take a beta blocker, go by effort and the talk test, not heart rate numbers.' };
  }
  return { unlocked: false, line: `HIIT unlocks in Phase 2, or after 4 weeks of approved training with 300 credited Zone 2 minutes of base. You have about ${base} Zone 2 minutes so far. Zone 2 counts toward the same weekly total.` };
}

/** Honest session length line for one workout, from the data layer
 * estimate (tempo, rest, sets, transitions), with the corrective
 * warm-up that sits inside it named. With no workout, it names the
 * session length the client picked. */
export function sessionMinutesLineForDoc(doc: ProfileDoc, workout?: Workout): string {
  if (!workout) {
    return `You picked ${doc.sessionMinutes || 30}-minute sessions. Each workout fits that pick, corrective warm-up counted inside it.`;
  }
  const cap = doc.sessionMinutes || workout.minutes || 30;
  const corrective = correctivePlanForDoc(doc, cap);
  const fitted = fitExercisesToMinutes(workout.exercises, workout.phase, cap, corrective.inWorkoutMinutes);
  const estimated = dataEstimatedWorkoutMinutes({ ...workout, exercises: fitted }, { correctiveMinutes: corrective.inWorkoutMinutes, sessionMinutes: cap });
  const minutes = Number.isFinite(estimated) && estimated > 0 ? Math.round(estimated) : workout.minutes;
  const correctivePart = corrective.inWorkoutMinutes > 0
    ? ` That includes about ${corrective.inWorkoutMinutes} minutes of corrective warm-up.`
    : '';
  return `Plan on about ${minutes} minutes for this workout.${correctivePart}`;
}

/** "Last logged 12 Nov" for a log list, or null when nothing is logged.
 * The latest by DATE, not the last inserted: a backdated entry logged
 * later must not hide a newer entry. Ties keep the last inserted. */
export function lastLoggedLabel(entries: { date?: string }[] | undefined): string | null {
  const list = (entries || []).filter((e) => e.date);
  if (list.length === 0) return null;
  let last = list[0];
  for (const e of list) {
    if (String(e.date || '').slice(0, 10) >= String(last.date || '').slice(0, 10)) last = e;
  }
  return `Last logged ${new Date(String(last.date)).toLocaleDateString()}`;
}

/** Day key (YYYY-MM-DD) of a stored date string. */
export function dayKeyOf(date: string | undefined): string {
  return String(date || '').slice(0, 10);
}

/** Local day key (YYYY-MM-DD) for a Date, on the device clock, not
 * UTC. At 9:56 PM PST on Nov 25 this is 2026-11-25, where
 * toISOString() would already say 2026-11-26. Every day key the
 * client picks or sees (workout dates, the backdate picker, trained
 * today / yesterday) must use this, never the UTC date. */
export function localDayKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Today, as a day key, on the client's local date. */
export function todayDayKey(now: Date = new Date()): string {
  return localDayKey(now);
}

/** Yesterday, as a day key, on the client's local date. */
export function yesterdayDayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return localDayKey(d);
}

/** True when a stored date falls on the client's local today. Stored
 * dates are UTC timestamps, so comparing the raw slice would read
 * tomorrow after about 4 PM Pacific. Converting through the device
 * clock keeps a 9 PM log on today. Workout entries are stamped at
 * local midday instead, so their slice already reads as the picked day. */
export function isTodayLocal(date: string | undefined): boolean {
  if (!date) return false;
  const d = new Date(String(date));
  if (Number.isNaN(d.getTime())) return false;
  return localDayKey(d) === todayDayKey();
}

// -------------------------------------------------------------------
// Boss combat: variable damage, daily attacks, Power Strike charge.
// (Derek, Nov 25, 2026: daily things give extra attacks, some attacks
// do less damage sometimes, and Power Strike charges up from the
// small things done through the day.)
// -------------------------------------------------------------------

/** One spell's damage range, plus or minus 20 percent, rounded:
// 15 becomes 12 to 18, 20 becomes 16 to 24, 30 becomes 24 to 36. */
export function damageRange(base: number): string {
  return `${Math.round(base * 0.8)}-${Math.round(base * 1.2)}`;
}

/** Roll one attack's damage inside its range. A weak roll is the low
 * end, never zero, and never a miss. Pass a fixed rand in tests. */
export function rollDamage(base: number, rand: () => number = Math.random): number {
  const low = Math.round(base * 0.8);
  const high = Math.round(base * 1.2);
  return low + Math.floor(rand() * (high - low + 1));
}

/** Level locks for the new daily things (Derek, Nov 25, 2026:
 * stair-step, so a new client is not overwhelmed). Level 1, open
 * from the start: workout, check-in, sleep, balance hold, daily
 * quest, cardio, rest day. Level 2: protein. Level 3: water and
 * walk (steps). Level 4: stretch and the Power Strike charge meter.
 * Power Strike itself still unlocks at Level 9, as before; only the
 * charge meter unlocks at Level 4. Below Level 4 daily things still
 * earn mana and attacks, they just do not fill a charge meter. */
export const DAILY_UNLOCK_LEVELS: Record<string, number> = {
  protein: 2,
  water: 3,
  walk: 3,
  stretch: 4,
  charge: 4,
};

/** The level at which one daily thing unlocks. Core things
 * (check-in, sleep, cardio, balance, quest, workout, rest day)
 * unlock at Level 1, so they are always open. */
export function dailyUnlockLevel(id: string): number {
  if (id.startsWith('protein-')) return DAILY_UNLOCK_LEVELS.protein;
  return DAILY_UNLOCK_LEVELS[id] ?? 1;
}

/** True when this daily thing is open for this profile. Levels
 * only go up, so an unlock is never lost. */
export function dailyUnlocked(doc: ProfileDoc, id: string): boolean {
  return levelForXp(doc.xp) >= dailyUnlockLevel(id);
}

/** Locked daily things for this profile, with their unlock level,
 * for plain "Unlocks at Level 2" labels in the UI. */
export function lockedDailyThings(doc: ProfileDoc): { id: string; label: string; level: number }[] {
  const level = levelForXp(doc.xp);
  const all = [
    { id: 'protein', label: 'Protein', level: DAILY_UNLOCK_LEVELS.protein },
    { id: 'water', label: 'Water', level: DAILY_UNLOCK_LEVELS.water },
    { id: 'walk', label: 'Walk', level: DAILY_UNLOCK_LEVELS.walk },
    { id: 'stretch', label: 'Stretch', level: DAILY_UNLOCK_LEVELS.stretch },
    { id: 'charge', label: 'Power Strike charge', level: DAILY_UNLOCK_LEVELS.charge },
  ];
  return all.filter((t) => level < t.level);
}

export interface DailyAttack {
  id: string;
  label: string;
  attacks: number;
}

/** Attacks earned today from the small things, once per thing per
 * day, so logging the same thing twice does not farm attacks.
 * Check-in 1, sleep 1, cardio 1, balance hold 1, daily quest 1,
 * water 1, walk 1, stretch 1, rest day 1, workout 2, protein 1 per
 * meal (up to 4). The balance quest counts as the quest, not as the
 * balance hold, so one action never earns twice. Mana already granted
 * at the log (check-in, sleep, workout) IS that thing's attack;
 * cardio, balance, quest, water, walk, stretch, protein, and rest day
 * add their +1 mana at their own log, capped at 10. The rest-day
 * grant lives in Workouts (logRestDay), like the other logs. */
export function dailyAttacks(doc: ProfileDoc): { items: DailyAttack[]; total: number } {
  const today = todayDayKey();
  const items: DailyAttack[] = [];
  const hasToday = (entries: { date?: string }[] | undefined) =>
    (entries || []).some((e) => isTodayLocal(e.date));
  if (hasToday(doc.checkins)) items.push({ id: 'checkin', label: 'check-in', attacks: 1 });
  if (hasToday(doc.sleep)) items.push({ id: 'sleep', label: 'sleep', attacks: 1 });
  if (hasToday(doc.cardio)) items.push({ id: 'cardio', label: 'cardio', attacks: 1 });
  if ((doc.balanceTests || []).some((t) => isTodayLocal(t.date))) {
    items.push({ id: 'balance', label: 'balance hold', attacks: 1 });
  }
  if ((doc.quests || []).some((q) => ((q as { kind?: string }).kind === 'food-quest' || (q as { kind?: string }).kind === 'balance-quest') && isTodayLocal(q.date))) {
    items.push({ id: 'quest', label: 'daily quest', attacks: 1 });
  }
  // Water, walk, stretch, and rest day (Derek, Nov 25, 2026): one
  // attack each, once a day. A walk is its own thing, not a cardio
  // session: a 10-minute walk counts even when cardio is logged too.
  // The walk reuses the steps log on Progress, so no second walk
  // button exists. The rest-day log already exists in Workouts and is
  // wired in here, not duplicated. Water, walk, and stretch are
  // level-locked (see DAILY_UNLOCK_LEVELS): below their unlock level
  // they earn nothing here, and the log buttons are greyed out in
  // the UI, so a locked thing cannot be tapped at all.
  if (dailyUnlocked(doc, 'water') && (doc.quests || []).some((q) => (q as { kind?: string }).kind === 'water' && isTodayLocal(q.date))) {
    items.push({ id: 'water', label: 'water', attacks: 1 });
  }
  if (dailyUnlocked(doc, 'walk') && hasToday(doc.steps)) items.push({ id: 'walk', label: 'walk', attacks: 1 });
  if (dailyUnlocked(doc, 'stretch') && (doc.quests || []).some((q) => (q as { kind?: string }).kind === 'stretch-quest' && isTodayLocal(q.date))) {
    items.push({ id: 'stretch', label: 'stretch', attacks: 1 });
  }
  if ((doc.quests || []).some((q) => (q as { kind?: string }).kind === 'rest-day' && isTodayLocal(q.date))) {
    items.push({ id: 'rest', label: 'rest day', attacks: 1 });
  }
  if ((doc.workouts || []).some((w) => dayKeyOf(String(w.date || '')) === today)) {
    items.push({ id: 'workout', label: 'workout', attacks: 2 });
  }
  for (const m of PROTEIN_MEALS) {
    if (dailyUnlocked(doc, 'protein') && (doc.proteinMeals || []).some((p) => p.meal === m.id && isTodayLocal(p.date))) {
      items.push({ id: `protein-${m.id}`, label: `protein at ${m.label.toLowerCase()}`, attacks: 1 });
    }
  }
  return { items, total: items.reduce((s, i) => s + i.attacks, 0) };
}

/** Charged hits used today, 0 on any other day. The day key keeps
 * the count from carrying over: a hit used yesterday never blocks
 * a free hit today. */
export function powerChargeUsedToday(doc: ProfileDoc): number {
  return doc.powerChargeUsedDay === todayDayKey() ? doc.powerChargeUsed || 0 : 0;
}

/** Power Strike charge, 0 to 5, filled by today's daily attacks.
 * It is worked out from the attacks earned today minus 5 per charged
 * hit already used today, so after a charged hit the meter starts
 * again at 0 and fills from the next daily thing. The meter keeps
 * showing charges earned after a hit is used. The charge meter
 * unlocks at Level 4: below that it stays at 0, and daily things
 * still earn mana and attacks, they just do not fill a charge meter. */
export function powerCharge(doc: ProfileDoc): number {
  if (levelForXp(doc.xp) < DAILY_UNLOCK_LEVELS.charge) return 0;
  const usedToday = powerChargeUsedToday(doc);
  return Math.max(0, Math.min(5, dailyAttacks(doc).total - 5 * usedToday));
}

/** True when the charge meter is full and Power Strike is free.
 * One charged hit per day (Derek, Nov 28, 2026): once a free
 * charged hit is used today, no second one is free that day, even
 * if the meter refills from more daily things. The meter still
 * shows the refill (see powerCharge), but this stays false until
 * tomorrow. */
export function powerCharged(doc: ProfileDoc): boolean {
  return powerChargeUsedToday(doc) < 1 && powerCharge(doc) >= 5;
}

/** Protein meals logged today, in meal order. */
export function proteinToday(doc: ProfileDoc): ProteinMealEntry[] {
  const order = PROTEIN_MEALS.map((m) => m.id);
  return (doc.proteinMeals || [])
    .filter((p) => isTodayLocal(p.date))
    .sort((a, b) => order.indexOf(a.meal) - order.indexOf(b.meal));
}

/** Grams logged today: the total entered, and how many of today's
 * meals have grams. Meals with no grams still count as a tick. */
export function proteinGramsToday(doc: ProfileDoc): { total: number; withGrams: number; count: number } {
  const list = proteinToday(doc);
  const withGrams = list.filter((p) => typeof p.grams === 'number' && p.grams > 0);
  return {
    total: withGrams.reduce((s, p) => s + (p.grams || 0), 0),
    withGrams: withGrams.length,
    count: list.length,
  };
}

/** Backdating window: local today back to 7 days ago, inclusive. */
export function workoutDateRange(): { min: string; max: string } {
  const max = todayDayKey();
  const d = new Date();
  d.setDate(d.getDate() - 7);
  return { min: localDayKey(d), max };
}

/** Clamp a picked workout day into the backdating window. Bad or
 * missing input falls back to today, never a future or older date. */
export function clampWorkoutDate(day: string | undefined): string {
  const { min, max } = workoutDateRange();
  const picked = String(day || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(picked)) return max;
  if (picked < min) return min;
  if (picked > max) return max;
  return picked;
}

/** ISO timestamp for a workout day, stamped at midday UTC so the day
 * key never shifts with timezone: slice(0, 10) always reads back the
 * day the client picked. */
export function workoutDateIso(day: string): string {
  return `${clampWorkoutDate(day)}T12:00:00.000Z`;
}

/** The client's latest workout by DATE, not insertion order. Ties keep
 * the last inserted, so two workouts on the same day rotate as before. */
export function latestWorkout(doc: ProfileDoc): LogEntry | null {
  const workouts = doc.workouts || [];
  if (workouts.length === 0) return null;
  let best = workouts[0];
  for (const w of workouts) {
    if (dayKeyOf(String(w.date || '')) >= dayKeyOf(String(best.date || ''))) best = w;
  }
  return best;
}

/** Day key of the latest workout, or null when none is logged. */
export function latestWorkoutDate(doc: ProfileDoc): string | null {
  const latest = latestWorkout(doc);
  return latest ? dayKeyOf(String(latest.date || '')) : null;
}

/** Friendly day label, like "Fri Dec 18", from a day key or a stored
 * workout date. The YYYY-MM-DD prefix is read as a local calendar
 * day, never through a UTC instant, so the weekday never shifts
 * with timezone. Anything unparseable comes back as-is. */
export function friendlyDayLabel(dayOrDate: string | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dayOrDate || ''));
  if (!m) return String(dayOrDate || '');
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return String(dayOrDate || '');
  const weekday = d.toLocaleDateString(undefined, { weekday: 'short' });
  const month = d.toLocaleDateString(undefined, { month: 'short' });
  return `${weekday} ${month} ${d.getDate()}`;
}

/** Key for one stored PR, matching the shape rewards.ts diffs by. */
export function prKeyFor(pr: { exercise: string; weight: number; reps: number; date: string }): string {
  return `${pr.exercise}|${pr.weight}|${pr.reps}|${pr.date}`;
}

function cleanReceiptStrings(v: unknown): string[] {
  return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && !!x))] : [];
}

function cleanReceiptNumber(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** The reward receipt on a finished workout entry, cleaned, or null
 * for a legacy entry finished before receipts existed. */
export function workoutReceiptOf(entry: LogEntry | null | undefined): WorkoutRewardReceipt | null {
  const r = (entry as { receipt?: unknown } | null | undefined)?.receipt;
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const o = r as Record<string, unknown>;
  return {
    xpEarned: cleanReceiptNumber(o.xpEarned),
    manaAwarded: cleanReceiptNumber(o.manaAwarded),
    prKeys: cleanReceiptStrings(o.prKeys),
    badgesEarned: cleanReceiptStrings(o.badgesEarned),
    gearEarned: cleanReceiptStrings(o.gearEarned),
  };
}

export interface DeletedWorkoutResult {
  entry: LogEntry;
  receipt: WorkoutRewardReceipt | null;
  /** Mana actually taken back: the receipt amount only when the
   * workout was today, else 0 (mana refills daily, so taking it
   * back on a later day would steal today's mana). */
  manaSubtracted: number;
}

/** Delete one finished workout from history and reverse exactly
 * what its receipt says it paid: XP off, mana off only when the
 * workout was today, its PR entries removed (one match per stamped
 * key), its badges and gear removed from every earned list (and
 * unequipped), lastWorkoutDate recomputed from what remains, and a
 * tombstone left so the server merge permits the decrease. A legacy
 * entry with no receipt is removed entry-only: XP, mana, PRs,
 * badges, and gear stay, and no tombstone is left, because there is
 * no verified decrease for the server to permit. Returns null when
 * no workout has that id. Mutates doc; the caller saves. */
export function deleteWorkoutFromDoc(
  doc: ProfileDoc,
  id: string,
  opts: { today?: string; nowIso?: string } = {},
): DeletedWorkoutResult | null {
  const workouts = doc.workouts || [];
  const idx = workouts.findIndex((w) => String(w.id) === String(id));
  if (idx < 0) return null;
  const [entry] = workouts.splice(idx, 1);
  doc.workouts = workouts;
  const receipt = workoutReceiptOf(entry);
  let manaSubtracted = 0;
  if (receipt) {
    doc.xp = Math.max(0, (doc.xp || 0) - receipt.xpEarned);
    doc.level = levelForXp(doc.xp);
    const today = opts.today || todayDayKey();
    if (dayKeyOf(String(entry.date || '')) === today && receipt.manaAwarded > 0) {
      manaSubtracted = Math.min(doc.mana || 0, receipt.manaAwarded);
      doc.mana = Math.max(0, (doc.mana || 0) - receipt.manaAwarded);
    }
    for (const key of receipt.prKeys) {
      const prIdx = (doc.prs || []).findIndex((pr) => prKeyFor(pr) === key);
      if (prIdx >= 0) doc.prs.splice(prIdx, 1);
    }
    if (receipt.badgesEarned.length) {
      const gone = new Set(receipt.badgesEarned);
      doc.badges = (doc.badges || []).filter((b) => !gone.has(b));
    }
    if (receipt.gearEarned.length) {
      const gone = new Set(receipt.gearEarned);
      doc.armorEarned = (doc.armorEarned || []).filter((g) => !gone.has(g));
      doc.armorEarnedEver = (doc.armorEarnedEver || []).filter((g) => !gone.has(g));
      doc.rarityEarned = (doc.rarityEarned || []).filter((g) => !gone.has(g));
      if (doc.guardian) {
        if (doc.guardian.equippedWeaponId && gone.has(doc.guardian.equippedWeaponId)) {
          doc.guardian.equippedWeaponId = undefined;
        }
        if (doc.guardian.equippedArmorId && gone.has(doc.guardian.equippedArmorId)) {
          doc.guardian.equippedArmorId = undefined;
        }
        const rawByKind: unknown = doc.guardian.equippedArmorByKind;
        const byKind: Record<string, string> =
          rawByKind && typeof rawByKind === 'object' && !Array.isArray(rawByKind)
            ? { ...(rawByKind as Record<string, string>) }
            : {};
        for (const kind of Object.keys(byKind)) {
          if (byKind[kind] && gone.has(byKind[kind] as string)) delete byKind[kind];
        }
        doc.guardian.equippedArmorByKind = byKind;
      }
      if ((doc.armorSeenCount || 0) > doc.armorEarned.length) {
        doc.armorSeenCount = doc.armorEarned.length;
      }
    }
    const tombstone: DeletedWorkoutTombstone = {
      id: String(entry.id),
      xpEarned: receipt.xpEarned,
      badgesEarned: [...receipt.badgesEarned],
      gearEarned: [...receipt.gearEarned],
      deletedAt: opts.nowIso || new Date().toISOString(),
    };
    doc.deletedWorkouts = [
      ...(doc.deletedWorkouts || []).filter((t) => t && String(t.id) !== tombstone.id),
      tombstone,
    ].slice(-50);
  }
  doc.lastWorkoutDate = latestWorkoutDate(doc);
  return { entry, receipt, manaSubtracted };
}

/** Split groups the latest workout hit, mapped for the client's
 * style. A planned workout contributes its split day group; a custom
 * workout contributes every filter group it hit, mapped the same way
 * (push and pull fold into upper on Upper / Lower, legs into lower,
 * core on its own maps to 'short' and never blocks a strength day).
 * Empty when nothing is logged. Used for the rest-day check: on
 * Push / Pull / Legs or Upper / Lower, tomorrow is a rest day only
 * when the planned group is one the client trained yesterday. */
export function latestWorkoutSplitGroups(doc: ProfileDoc, days: SplitDay[], style: TrainingStyle): string[] {
  const latest = latestWorkout(doc);
  if (!latest) return [];
  const wid = resolveWorkoutId(String(latest.workoutId || ''));
  if (wid === CUSTOM_WORKOUT_ID) {
    const log = (latest as { log?: Record<string, { s?: string }> }).log;
    return customGroupsForLog(log).map((g) => splitGroupForFilterGroup(g, style));
  }
  const day = days.find((d) => d.workoutId === wid);
  return day?.group ? [day.group] : [];
}

/** Index of the latest workout in the client's split rotation, so the
 * next day follows it instead of restarting. Planned: the split day
 * with that workout id. Custom: the LAST split day whose group
 * matches the custom workout's biggest group (last, so a Push day at
 * split positions 1 and 4 advances to Pull, not back to Push; a Legs
 * day at the end wraps to Push). -1 when nothing matches, so the
 * rotation starts at the first day. */
export function lastSplitIndex(doc: ProfileDoc, days: SplitDay[], style: TrainingStyle): number {
  const latest = latestWorkout(doc);
  if (!latest) return -1;
  const wid = resolveWorkoutId(String(latest.workoutId || ''));
  if (wid === CUSTOM_WORKOUT_ID) {
    const log = (latest as { log?: Record<string, { s?: string }> }).log;
    const groups = customGroupsForLog(log);
    if (groups.length === 0) return -1;
    const want = splitGroupForFilterGroup(groups[0], style);
    let idx = -1;
    days.forEach((d, i) => { if (d.group === want) idx = i; });
    return idx;
  }
  return days.findIndex((d) => d.workoutId === wid);
}

// ---------- Rest rule gate (Dec 19, 2026) ----------
// The copy always said muscles rest 1 to 2 days, but any workout
// could start any day. This gate is the plain version: a strength
// workout is blocked when the same muscle group was trained today or
// yesterday (under 24 hours by day), unless Derek overrode it in
// Coach for this occurrence. A different muscle group, Zone 2,
// corrective work, and balance practice stay open.
export interface RestGate {
  blocked: boolean;
  line: string;
  /** Muscle groups that overlap with the last workout: push, pull, legs. */
  groups: string[];
}

const GROUP_MUSCLES: Record<string, string[]> = {
  full: ['push', 'pull', 'legs'],
  upper: ['push', 'pull'],
  lower: ['legs'],
  push: ['push'],
  pull: ['pull'],
  legs: ['legs'],
  short: [],
};

/** Split group for a workout id or title, or null when it cannot be
 * told. Short, core, balance, and cardio sessions are not strength
 * days and never block or get blocked. */
export function workoutGroupFor(workout: { id?: string; title?: string; day?: string } | string): string | null {
  const id = typeof workout === 'string' ? workout : String(workout.id || '');
  const text = `${id} ${typeof workout === 'string' ? '' : `${workout.title || ''} ${workout.day || ''}`}`.toLowerCase();
  // Short daily blocks are strength sessions, not rest days.
  if (/track-block|short session/.test(text)) return 'full';
  if (/core|balance|mobility|cardio|zone|corrective/.test(text)) return 'short';
  if (/push/.test(text)) return 'push';
  if (/pull/.test(text)) return 'pull';
  if (/legs|lower/.test(text)) return 'legs';
  if (/upper/.test(text)) return 'upper';
  if (/full|day1|p[1-5][ab]\b|p[1-5]-(30|45|60)\b|p[1-5]a|p[1-5]b/.test(text)) return 'full';
  return null;
}

function workoutGroupsOf(entry: LogEntry): string[] {
  const wid = resolveWorkoutId(String(entry.workoutId || ''));
  if (wid === CUSTOM_WORKOUT_ID) {
    const log = (entry as { log?: Record<string, { s?: string }> }).log;
    return customGroupsForLog(log).filter((g) => g !== 'core');
  }
  const group = workoutGroupFor(wid);
  return group ? GROUP_MUSCLES[group] || [] : [];
}

/** Muscle groups trained today or yesterday, across every workout
 * logged those days. Reading only the latest workout let a core
 * day logged after a strength workout hide it, so a second
 * same-muscle strength workout the same day slipped the gate. */
function recentWorkoutGroups(doc: ProfileDoc): { groups: string[]; when: string } {
  const today = todayDayKey();
  const yesterday = yesterdayDayKey();
  const groups = new Set<string>();
  let when = '';
  for (const w of doc.workouts || []) {
    const day = dayKeyOf(String(w.date || ''));
    if (day !== today && day !== yesterday) continue;
    const gs = workoutGroupsOf(w);
    if (gs.length && day === today) when = 'today';
    else if (gs.length && !when) when = 'yesterday';
    for (const g of gs) groups.add(g);
  }
  return { groups: [...groups], when };
}

export function restGateForDoc(doc: ProfileDoc, workout: Workout | { id?: string; title?: string; day?: string }): RestGate {
  const group = workoutGroupFor(workout as { id?: string; title?: string; day?: string });
  if (!group || group === 'short') {
    return { blocked: false, line: 'Rest rule: this is not a strength day, so it stays open.', groups: [] };
  }
  const recent = recentWorkoutGroups(doc);
  if (!recent.when) {
    return { blocked: false, line: 'Rest rule: your muscles have had their rest. Train as planned.', groups: [] };
  }
  const trained = recent.groups;
  const wanted = GROUP_MUSCLES[group] || [];
  const overlap = wanted.filter((g) => trained.includes(g));
  if (overlap.length === 0) {
    return { blocked: false, line: 'Rest rule: different muscles than your last workout, so this stays open.', groups: [] };
  }
  const overrideDay = doc.restOverrideApprovedAt ? dayKeyOf(doc.restOverrideApprovedAt) : '';
  const overrideLive = doc.restOverrideApproved === true
    && (!overrideDay || overrideDay === todayDayKey() || overrideDay === yesterdayDayKey());
  const when = recent.when;
  const names = overlap.join(' and ');
  if (overrideLive) {
    return { blocked: false, line: `You trained ${names} ${when}. Derek overrode the rest rule in Coach for this one. Keep it honest and stop if form falls apart.`, groups: overlap };
  }
  return {
    blocked: true,
    line: `You trained ${names} ${when}. The same muscles need 1 to 2 rest days before they train hard again, so this workout is blocked today. Do Zone 2, your corrective day, balance practice, or a different muscle group instead. Derek can override this in Coach.`,
    groups: overlap,
  };
}

/** Plain weekly schedule truth for the client's style and days, so a
 * full-body pick that cannot fit rest days in a week says so. */
export function weeklyScheduleLine(doc: ProfileDoc): string {
  const days = doc.trainingDays || 3;
  if (doc.trainingStyle === 'full-body') {
    if (days > 3) {
      return `Full-body trains the same muscles every strength day, so it needs 1 to 2 rest days between sessions. That fits 2 to 3 days a week, not ${days}. At ${days} days, Upper / Lower or Push / Pull / Legs fits the week with rest built in.`;
    }
    return `Full-body ${days} ${days === 1 ? 'day' : 'days'} a week, with 1 to 2 rest days between strength days. Zone 2 and corrective work can sit on the days between.`;
  }
  if (doc.trainingStyle === 'short') {
    return 'Short sessions most days, with a rest day between block days and one full rest day in the week. Sore or tired beats the schedule: take the day off.';
  }
  return `${days} strength days a week. Each muscle group rests before it trains hard again, and one day in the week is a full rest day.`;
}

/** Whole days since the last check-in, 0 when one was logged today. */
export function missedCheckinDays(doc: ProfileDoc): number {
  const days = (doc.checkins || []).map((c) => String(c.date || '').slice(0, 10));
  if (days.length === 0) return Number.POSITIVE_INFINITY;
  const last = days.sort()[days.length - 1];
  return Math.floor((Date.now() - new Date(`${last}T12:00:00`).getTime()) / (24 * 60 * 60 * 1000));
}

/** Recovery score from the last check-in actually logged, or null. */
export function recoveryScoreForDoc(doc: ProfileDoc): number | null {
  const last = (doc.checkins || [])[(doc.checkins || []).length - 1] as { energy?: number; sleepHours?: number; soreness?: number } | undefined;
  if (!last) return null;
  const lastSleep = (doc.sleep || [])[(doc.sleep || []).length - 1] as { hours?: number } | undefined;
  return recoveryScore(last.sleepHours ?? lastSleep?.hours ?? 7, last.soreness ?? 3, last.energy ?? 7, true);
}

/** Sleep, energy, and recovery volume autoregulation (Derek,
 * Dec 19, 2026). How hard today should be follows the last check-in
 * (today or yesterday; older is stale, train as planned). Three
 * inputs count, each on its own, so one bad night or one flat
 * energy score is never masked by the others:
 * - Sleep hours: under 5 is very low, under 6.5 is low.
 * - Energy (1 to 10): 3 or less is very low, 5 or less is low.
 * - Recovery score (sleep 40, aches 25, energy 25, rest 10):
 *   under 50 is very low, 50 to 69 is low.
 * Sleep under 6 hours with energy 4 or less is also very low: the
 * two together say more than either alone. Soreness counts through
 * the recovery score.
 * Good trains as planned. Low keeps every compound lift and drops
 * 1 set from accessory and core moves, load lighter, 3 to 4 reps in
 * reserve. Very low offers corrective work, a walk, and balance
 * first; strength stays available (pain flags still block), with
 * compounds kept, accessory and core down to 1 set, load light,
 * 4 to 5 reps in reserve, no PR attempt. The client can override
 * to the full plan; the choice is recorded for Coach. An adjusted
 * day earns full XP and counts as the workout. Pain is different:
 * a pain flag blocks training until Derek clears it in Coach. */
export type VolumeTier = 'good' | 'ok' | 'bad' | 'none' | 'pain';
export type VolumeChoice = 'adjusted' | 'full-plan' | 'light-day';
export interface VolumeChoiceEntry {
  id: string;
  date: string;
  dayKey: string;
  checkinDate: string;
  tier: 'ok' | 'bad';
  choice: VolumeChoice;
  sleepHours: number | null;
  energy: number | null;
  recovery: number | null;
}
export interface VolumeAdjustment {
  tier: VolumeTier;
  /** Accessory and core sets dropped per move on the adjusted plan.
   * Very low drops to 1 set, so this reads 0 there; use
   * applyRecoveryToExercises for the real trim. Compounds never drop. */
  setsDrop: number;
  dropAccessories: boolean;
  /** True when the light day (corrective, walk, balance) is offered first. */
  shortOnly: boolean;
  sleepHours: number | null;
  energy: number | null;
  soreness: number | null;
  recovery: number | null;
  checkinDate: string;
  /** Plain reasons, one per input that set the tier. */
  reasons: string[];
  loadLine: string;
  line: string;
}
const PAIN_NOTE = /\b(pain|painful|hurts?|hurting|numb|numbness|tingling|chest (tightness|pain|pressure)|shortness of breath|short of breath|faint|fainted|fainting|dizzy|dizziness|swelling|swollen|stabbing|worsening|getting worse)\b/i;
const PAIN_NEGATED = /\b(no|not|never|without|isn't|isnt|don't|dont|doesn't|doesnt|free of)\s+(any\s+|more\s+|sharp\s+|real\s+)?(pain|painful|hurts?|hurting|numb|numbness|tingling|dizzy|dizziness|faint|fainting|swelling|swollen|chest pain|chest pressure|shortness of breath)\b|\bpain[-\s]?free\b|\bnot hurting\b|\bpain is gone\b|\bno longer (hurts|in pain)\b/gi;

/** True when a note reports pain or a red-flag symptom. Plain
 * negations do not count: "no pain", "pain free", and "not hurting"
 * are good news, not a pain flag. "No pain but dizzy" still counts,
 * because only the negated phrase is removed. */
export function painNoteMatches(note: string | undefined | null): boolean {
  const text = String(note || '').replace(PAIN_NEGATED, ' ');
  return PAIN_NOTE.test(text);
}

export interface PainFlag {
  active: boolean;
  line: string;
  /** Date of the latest pain report or pain note still in force. */
  since: string | null;
}

/** Persistent pain flag (Dec 19, 2026): a pain report or a check-in
 * pain note stays in force until Derek clears it in Coach
 * (painClearedAt). It does not expire because a day passed or a later
 * check-in forgot to mention it. Derek cannot fix, treat, diagnose,
 * or cure pain; sharp, new, or worsening pain, chest symptoms,
 * numbness, tingling, swelling, fainting, or shortness of breath go
 * to a doctor or physical therapist. */
export function painFlagForDoc(doc: ProfileDoc): PainFlag {
  const clearedAt = doc.painClearedAt || '';
  const hits: string[] = [];
  // A future-dated report (clock skew or a bad save) is ignored:
  // Derek clearing the flag today could never clear a date that
  // has not happened yet, so it would block training for good.
  const futureCap = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  for (const report of doc.painReports || []) {
    const date = String(report.date || '');
    if (date && date > clearedAt && date <= futureCap) hits.push(date);
  }
  for (const checkin of doc.checkins || []) {
    const date = String(checkin.date || '');
    if (date && date > clearedAt && date <= futureCap && painNoteMatches(String((checkin as { note?: string }).note || ''))) {
      hits.push(date);
    }
  }
  if (hits.length === 0) {
    return { active: false, line: 'No pain flag in force.', since: null };
  }
  const since = hits.sort()[hits.length - 1];
  return {
    active: true,
    since,
    line: 'Pain flag in force. See a doctor or physical therapist, and tell Derek. No workout until Derek clears this in Coach. Derek cannot fix, treat, diagnose, or cure pain.',
  };
}

function fmtHours(h: number): string {
  return `${Number.isInteger(h) ? h : h.toFixed(1)} ${h === 1 ? 'hour' : 'hours'}`;
}

/** Tier from the three inputs alone. Pure, so Coach history and
 * verification read the same thresholds the player uses. */
export function volumeTierFromInputs(sleepHours: number, energy: number, recovery: number): 'good' | 'ok' | 'bad' {
  if (recovery < 50 || sleepHours < 5 || energy <= 3 || (sleepHours < 6 && energy <= 4)) return 'bad';
  if (recovery < 70 || sleepHours < 6.5 || energy <= 5) return 'ok';
  return 'good';
}

export function volumeTierForDoc(doc: ProfileDoc): VolumeAdjustment {
  const checkins = doc.checkins || [];
  const base = {
    setsDrop: 0, dropAccessories: false, shortOnly: false,
    sleepHours: null, energy: null, soreness: null, recovery: null,
    checkinDate: '', reasons: [] as string[], loadLine: '',
  };
  const planned: VolumeAdjustment = { ...base, tier: 'none', line: 'No check-in yet. Train as planned.' };
  const pain = painFlagForDoc(doc);
  if (pain.active) {
    return { ...base, tier: 'pain', line: pain.line };
  }
  if (checkins.length === 0) return planned;
  // Latest check-in by date, not insertion order: a backdated
  // check-in logged later must not hide today's.
  const last = [...checkins].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))[checkins.length - 1] as { date?: string; note?: string; energy?: number; sleepHours?: number; soreness?: number } | undefined;
  if (!last) return planned;
  const lastD = new Date(String(last.date || ''));
  const lastDate = Number.isNaN(lastD.getTime()) ? '' : localDayKey(lastD);
  if (lastDate !== todayDayKey() && lastDate !== yesterdayDayKey()) {
    return { ...planned, line: 'No check-in in the last day. Train as planned.' };
  }
  // Sleep from the log only when it is last night's (logged today
  // or yesterday). A stale sleep entry from weeks ago must not
  // set today's tier.
  const lastSleep = [...(doc.sleep || [])]
    .filter((e) => { const d = new Date(String(e.date || '')); return !Number.isNaN(d.getTime()) && (localDayKey(d) === todayDayKey() || localDayKey(d) === yesterdayDayKey()); })
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    .pop() as { hours?: number } | undefined;
  const sleepKnown = typeof last.sleepHours === 'number' || typeof lastSleep?.hours === 'number';
  const sleepHours = typeof last.sleepHours === 'number' ? last.sleepHours : (typeof lastSleep?.hours === 'number' ? lastSleep.hours : 7);
  const energy = typeof last.energy === 'number' ? last.energy : 7;
  const soreness = typeof last.soreness === 'number' ? last.soreness : 3;
  const recovery = recoveryScore(sleepHours, soreness, energy, true);
  const tier = volumeTierFromInputs(sleepHours, energy, recovery);
  const reasons: string[] = [];
  if (sleepKnown && sleepHours < 5) reasons.push(`sleep was ${fmtHours(sleepHours)}, under 5 hours`);
  else if (sleepKnown && sleepHours < 6.5) reasons.push(`sleep was ${fmtHours(sleepHours)}, under 6.5 hours`);
  if (energy <= 3) reasons.push(`energy is ${energy} of 10, 3 or less`);
  else if (energy <= 5) reasons.push(`energy is ${energy} of 10, 5 or less`);
  if (recovery < 50) reasons.push(`recovery is ${recovery} of 100, under 50`);
  else if (recovery < 70) reasons.push(`recovery is ${recovery} of 100, under 70`);
  if (tier === 'bad' && sleepHours >= 5 && energy > 3 && recovery >= 50) {
    reasons.push(`sleep under 6 hours with energy ${energy} of 10 together`);
  }
  const inputs = sleepKnown
    ? `Sleep ${fmtHours(sleepHours)}, energy ${energy} of 10, recovery ${recovery} of 100.`
    : `Sleep not logged, so today reads from energy ${energy} of 10 and recovery ${recovery} of 100. Log last night in Health and the next check-in gets sharper.`;
  const shared = {
    ...base, sleepHours, energy, soreness, recovery,
    checkinDate: String(last.date || ''), reasons,
  };
  if (tier === 'good') {
    return {
      ...shared, tier,
      loadLine: 'Normal load. Stop each set with 2 to 3 good reps still in you.',
      line: `${inputs} Sleep, energy, and recovery look good today, so train as planned. Full workout, normal load, stop each set with 2 to 3 good reps still in you.`,
    };
  }
  if (tier === 'ok') {
    return {
      ...shared, tier, setsDrop: 1, dropAccessories: true,
      loadLine: 'Lighter load than usual. Stop each set with 3 to 4 good reps still in you. No PR attempt today.',
      line: `${inputs} Today is adjusted because ${reasons.join(', and ')}. Compound lifts stay, accessory and core moves drop 1 set each. Use a lighter load than usual and stop each set with 3 to 4 good reps still in you. No PR attempt today. An adjusted day still counts and earns full XP. You can do the full plan instead, and Derek sees the choice.`,
    };
  }
  return {
    ...shared, tier, dropAccessories: true, shortOnly: true,
    loadLine: 'Light load only. Stop each set with 4 to 5 good reps still in you. No PR attempt today.',
    line: `${inputs} Recovery is very low today because ${reasons.join(', and ')}. Best today is corrective work, a walk, and balance practice. If you train, compound lifts stay, accessory and core moves drop to 1 set each, load stays light with 4 to 5 good reps still in you, and no PR attempt. An adjusted day still counts and earns full XP. You can do the full plan instead, and Derek sees the choice.`,
  };
}

/** The client's recorded choice for today's tier, or the adjusted
 * plan by default. A choice only counts for the check-in and tier
 * it was made under, today. */
export function volumeChoiceForDoc(doc: ProfileDoc, vol: VolumeAdjustment): VolumeChoice {
  if (vol.tier !== 'ok' && vol.tier !== 'bad') return 'full-plan';
  const today = todayDayKey();
  const entries = (doc.volumeChoices || []).filter(
    (e) => e && e.dayKey === today && e.checkinDate === vol.checkinDate && e.tier === vol.tier,
  );
  const last = entries[entries.length - 1];
  return last ? last.choice : 'adjusted';
}

/** True when a heavier log today earns no PR reward or celebration:
 * a low or very low day done as adjusted, or as strength on a picked
 * light day, logged for today. The copy on those days says no PR
 * attempt, so the log still saves as history but no PR entry, PR XP,
 * companion PR bonus, or PR badge or gear comes from it. A full-plan
 * override, a good day, and a backdated log keep normal PR counting. */
export function prSuppressedForRecovery(tier: VolumeTier, choice: VolumeChoice, backdated: boolean): boolean {
  return !backdated && (tier === 'ok' || tier === 'bad') && (choice === 'adjusted' || choice === 'light-day');
}

export function makeVolumeChoiceEntry(vol: VolumeAdjustment, choice: VolumeChoice): VolumeChoiceEntry {
  return {
    id: `vc${Date.now()}`,
    date: new Date().toISOString(),
    dayKey: todayDayKey(),
    checkinDate: vol.checkinDate,
    tier: vol.tier === 'bad' ? 'bad' : 'ok',
    choice,
    sleepHours: vol.sleepHours,
    energy: vol.energy,
    recovery: vol.recovery,
  };
}

/** Sets for one move on the adjusted plan. Compounds and power
 * moves never drop: they give the most bang for the buck, and a low
 * day trims around them. Accessory and core drop 1 set when low,
 * down to 1 set when very low. Never below 1. */
export function volumeSetsFor(sets: number, tier: VolumeTier, kind?: string): number {
  if (kind === 'compound' || kind === 'power') return sets;
  if (tier === 'ok') return Math.max(1, sets - 1);
  if (tier === 'bad') return 1;
  return sets;
}

export interface RecoveryTrim {
  exercises: Exercise[];
  setsTrimmed: number;
  plannedSets: number;
  adjustedSets: number;
}

/** Apply the adjusted plan to a resolved session. Full-plan choice,
 * good, none, and pain change nothing here (pain blocks the
 * workout before it starts). */
export function applyRecoveryToExercises(
  exercises: Exercise[],
  tier: VolumeTier,
  choice: VolumeChoice = 'adjusted',
): RecoveryTrim {
  const plannedSets = exercises.reduce((t, ex) => t + ex.sets, 0);
  if ((tier !== 'ok' && tier !== 'bad') || choice !== 'adjusted') {
    return { exercises, setsTrimmed: 0, plannedSets, adjustedSets: plannedSets };
  }
  const out = exercises.map((ex) => ({ ...ex, sets: volumeSetsFor(ex.sets, tier, exerciseKind(ex.name)) }));
  const adjustedSets = out.reduce((t, ex) => t + ex.sets, 0);
  return { exercises: out, setsTrimmed: plannedSets - adjustedSets, plannedSets, adjustedSets };
}

/** Best balance hold so far, in seconds, from the baseline and tests. */
export function bestBalanceSec(doc: ProfileDoc): number {
  const base = Math.max(doc.balanceBaseline?.left || 0, doc.balanceBaseline?.right || 0);
  const tests = Math.max(0, ...(doc.balanceTests || []).map((t) => Math.max(t.leftSec || 0, t.rightSec || 0)));
  // Sanity cap: a 999-second typo never becomes a balance best.
  return Math.min(300, Math.max(base, tests));
}

/** Day numbers (1-31) of entries that fall in the given month and year.
 * A calendar must never light up a day just because an old entry shares
 * the same day number in a different month. */
export function daysInMonthSet(entries: { date?: string }[] | undefined, year: number, month: number): Set<number> {
  const out = new Set<number>();
  for (const e of entries || []) {
    const d = new Date(String(e.date || ''));
    if (!Number.isNaN(d.getTime()) && d.getFullYear() === year && d.getMonth() === month) out.add(d.getDate());
  }
  return out;
}

/** Current streak: consecutive days ending today or yesterday with a
 * workout, a check-in, or a logged rest day. A planned rest day is
 * part of the plan, so logging it keeps the streak (dummy-proof
 * round 4: rest used to break the streak unless the client also
 * checked in, which punished following the plan). Check-in streak
 * bonuses and badges stay check-in only (checkinStreakDays below),
 * and the copy says so. Worked out from the dates, so it can never
 * get stuck at 0 the way the stored streakDays field did. Local
 * days, not UTC: stored dates are UTC instants, so the raw slice
 * would read tomorrow after about 4 PM Pacific. */
export function streakDaysForDoc(doc: ProfileDoc): number {
  const days = new Set<string>();
  for (const w of doc.workouts || []) days.add(localDayKeyOf(w.date));
  for (const c of doc.checkins || []) days.add(localDayKeyOf(c.date));
  for (const q of doc.quests || []) {
    if ((q as { kind?: string }).kind === 'rest-day') days.add(localDayKeyOf(q.date));
  }
  let streak = 0;
  const d = new Date();
  // A streak is still alive if the last active day was yesterday.
  if (!days.has(localDayKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(localDayKey(d))) {
    streak += 1;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

// ---------- Streak bonuses (Dec 5, 2026) ----------
// A daily check-in is +10 XP. Sticking with it earns a small extra
// bonus at 7, 14, and 30 consecutive check-in days, paid once per
// milestone and never twice (doc.streakBonuses records the milestones
// already paid). One missed day does not wipe a month: the streak
// itself allows one grace day (see checkinStreakDays), so a bonus is
// still reached after a single miss. Amounts are small on purpose:
// a 7-day bonus is one extra check-in, 14 days is two, 30 days is
// three, with mana to match.
export const STREAK_BONUSES: { days: number; xp: number; mana: number }[] = [
  { days: 7, xp: 10, mana: 1 },
  { days: 14, xp: 20, mana: 2 },
  { days: 30, xp: 30, mana: 3 },
];

/** Milestones the client's current check-in streak has reached but that
 * have not been paid yet. Call after the check-in is saved. */
export function unpaidStreakBonuses(doc: ProfileDoc): { days: number; xp: number; mana: number }[] {
  const paid = new Set(doc.streakBonuses || []);
  const streak = checkinStreakDays(doc);
  return STREAK_BONUSES.filter((b) => streak >= b.days && !paid.has(b.days));
}

/** Pay every unpaid streak milestone: XP and mana, and record the
 * milestone so it is never paid twice. Returns the bonuses paid. */
export function awardStreakBonuses(doc: ProfileDoc): { days: number; xp: number; mana: number }[] {
  const due = unpaidStreakBonuses(doc);
  if (due.length === 0) return [];
  const paid = new Set(doc.streakBonuses || []);
  for (const b of due) {
    doc.xp += b.xp;
    doc.mana = Math.min(10, doc.mana + b.mana);
    paid.add(b.days);
  }
  doc.streakBonuses = [...paid].sort((a, b) => a - b);
  return due;
}

/** XP already earned today from messages, emotes, and call requests.
 * Those are capped at +10 XP a day in total (see Today.tsx), so a
 * client cannot farm XP by messaging all day. perMessage is +5, or
 * +10 when the Quill companion doubles it. */
export function messageXpEarnedToday(doc: ProfileDoc, perMessage: number): number {
  const today = localDayKey();
  const count = (doc.messages || []).filter(
    // Client-sent only: Derek's thread bubbles (sender 'coach') must
    // never eat the client's daily message XP cap.
    (m) => m.sender !== 'coach' && (m.kind === 'message' || m.kind === 'video-call-request') && localDayKeyOf(m.date) === today,
  ).length;
  return Math.min(10, count * perMessage);
}

/** Consecutive days of check-ins ending today or yesterday. Local days,
 * not UTC, same as streakDaysForDoc. One missed day does not wipe the
 * streak (Dec 5, 2026): a single gap day is skipped once, a second gap
 * ends it. So a 30-day streak survives one missed day, but missing two
 * days in a row, or two separate days, still breaks it. */
export function checkinStreakDays(doc: ProfileDoc): number {
  const days = new Set((doc.checkins || []).map((c) => localDayKeyOf(c.date)));
  let streak = 0;
  let graceUsed = false;
  const d = new Date();
  if (!days.has(localDayKey(d))) d.setDate(d.getDate() - 1);
  if (!days.has(localDayKey(d))) return 0;
  while (true) {
    const key = localDayKey(d);
    if (days.has(key)) {
      streak += 1;
      d.setDate(d.getDate() - 1);
      continue;
    }
    if (!graceUsed) {
      graceUsed = true;
      d.setDate(d.getDate() - 1);
      continue;
    }
    break;
  }
  return streak;
}

/** Local day key (YYYY-MM-DD) of a stored date string, on the device
 * clock. Stored dates are UTC instants, so slicing the raw string
 * would read tomorrow after about 4 PM Pacific. */
export function localDayKeyOf(date: string | undefined): string {
  const d = new Date(String(date || ''));
  if (Number.isNaN(d.getTime())) return '';
  return localDayKey(d);
}

/** Last logged weight/reps for an exercise, from workout history.
 * Latest by DATE, not insertion order: a backdated workout logged
 * later must not overwrite a newer "Last time". Ties keep the last
 * inserted, so two workouts on the same day read as before. */
export function lastTimeFor(doc: ProfileDoc, exerciseId: string): { w: string; r: string } | null {
  const workouts = doc.workouts || [];
  let best: { w: string; r: string } | null = null;
  let bestDay = '';
  for (const w of workouts) {
    const entry = (w as { log?: Record<string, { w?: string; r?: string }> }).log?.[exerciseId];
    if (!entry || (!entry.w && !entry.r)) continue;
    const day = dayKeyOf(String(w.date || ''));
    if (best === null || day >= bestDay) {
      best = { w: entry.w || '', r: entry.r || '' };
      bestDay = day;
    }
  }
  return best;
}


// ---------- Sanity caps (Dec 18, 2026) ----------
// A typo must not become a record: 999 lb, a 999-second balance hold,
// and uncapped minutes were all accepted. Components validate with
// these before saving and show the plain reason when a value is out
// of range, so the client can fix the typo instead of losing the log.
export const SANITY_CAPS = {
  weightLb: 700,
  balanceSec: 300,
  cardioMinutes: 600,
  sessionMinutes: 480,
  reps: 100,
  sleepHours: 24,
  steps: 100000,
} as const;

export type SanityKind = keyof typeof SANITY_CAPS;

export interface SanityResult {
  ok: boolean;
  value: number;
  cap: number;
  /** Plain line to show the client when ok is false. */
  reason: string;
}

const SANITY_LABELS: Record<SanityKind, string> = {
  weightLb: 'weight in pounds',
  balanceSec: 'balance hold in seconds',
  cardioMinutes: 'cardio minutes',
  sessionMinutes: 'session minutes',
  reps: 'reps',
  sleepHours: 'sleep hours',
  steps: 'steps',
};

export function sanityCheck(kind: SanityKind, raw: unknown): SanityResult {
  const cap = SANITY_CAPS[kind];
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    return { ok: false, value: 0, cap, reason: `Enter a ${SANITY_LABELS[kind]} number of 0 or more.` };
  }
  if (value > cap) {
    return { ok: false, value, cap, reason: `That ${SANITY_LABELS[kind]} number looks like a typo. The most this app accepts is ${cap}. Check the number and try again.` };
  }
  return { ok: true, value, cap, reason: '' };
}

export function validateWeightLb(raw: unknown): SanityResult {
  return sanityCheck('weightLb', raw);
}

export function validateBalanceSec(raw: unknown): SanityResult {
  return sanityCheck('balanceSec', raw);
}

export function validateMinutes(raw: unknown, kind: 'cardioMinutes' | 'sessionMinutes' = 'cardioMinutes'): SanityResult {
  return sanityCheck(kind, raw);
}

/** Clamp a value into its sanity range, for logs that save without a
 * prompt. Prefer sanityCheck where the client can fix a typo. */
export function clampSanity(kind: SanityKind, raw: unknown): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(SANITY_CAPS[kind], value);
}

// ---------- Personal records (Dec 18, 2026) ----------
// A PR beats the all-time best on that move. The first log is the
// baseline, never a PR, so workout 1 cannot dump PR badges and gear.
// The all-time best is read from workout history and the stored PR
// list together, so a baseline that was never stored as a PR still
// counts as the number to beat, and a deload-then-return to an old
// weight is not a new PR.

export interface LiftBest {
  weight: number;
  repsAtBest: number;
  /** True when any prior log or PR exists for this move. */
  hasBaseline: boolean;
}

function exerciseNameForId(exerciseId: string | undefined): string {
  if (!exerciseId) return '';
  return ALL_EXERCISES.find((e) => e.id === exerciseId)?.name || '';
}

/** All-time best for one move, by exercise id and/or display name. */
export function allTimeBestFor(doc: ProfileDoc, exerciseId?: string, exerciseName?: string): LiftBest {
  const name = exerciseName || exerciseNameForId(exerciseId);
  let weight = 0;
  let repsAtBest = 0;
  let hasBaseline = false;
  const consider = (w: number, r: number) => {
    if (!Number.isFinite(w) || w <= 0 || w > SANITY_CAPS.weightLb) return;
    hasBaseline = true;
    if (w > weight || (w === weight && r > repsAtBest)) {
      weight = w;
      repsAtBest = r;
    }
  };
  for (const pr of doc.prs || []) {
    if (name && pr.exercise === name) consider(Number(pr.weight), Number(pr.reps) || 0);
  }
  if (exerciseId) {
    for (const workout of doc.workouts || []) {
      const entry = (workout as { log?: Record<string, { w?: string; r?: string }> }).log?.[exerciseId];
      if (entry && entry.w) consider(Number(entry.w), Number(entry.r) || 0);
    }
  }
  return { weight, repsAtBest, hasBaseline };
}

export interface PrVerdict {
  isPr: boolean;
  /** First log on this move: a starting point, not a record. */
  isBaseline: boolean;
  /** False when the weight fails the sanity cap. */
  sane: boolean;
  best: LiftBest;
  reason: string;
}

/** Judge one logged lift against the all-time best BEFORE this log
 * is saved. Call before pushing the workout or any PR entry. */
export function evaluatePr(
  doc: ProfileDoc,
  lift: { exerciseId?: string; exerciseName?: string; weight: unknown; reps?: unknown },
): PrVerdict {
  const best = allTimeBestFor(doc, lift.exerciseId, lift.exerciseName);
  const check = validateWeightLb(lift.weight);
  const weight = check.value;
  const reps = Number(lift.reps) || 0;
  if (!check.ok || weight <= 0) {
    return { isPr: false, isBaseline: false, sane: false, best, reason: check.reason || 'Enter a weight above 0.' };
  }
  if (!best.hasBaseline) {
    return { isPr: false, isBaseline: true, sane: true, best, reason: 'First log on this move. That is your starting point, not a record yet.' };
  }
  const isPr = weight > best.weight || (weight === best.weight && reps > best.repsAtBest);
  return {
    isPr,
    isBaseline: false,
    sane: true,
    best,
    reason: isPr
      ? `New personal record. Your best before was ${best.weight} lb.`
      : `Your best on this move is ${best.weight} lb. Beat that for a new personal record.`,
  };
}

/** Stored PR entries that are true PRs, in date order: the first
 * entry per move was a baseline under the old counting, and an entry
 * that does not beat every earlier entry is not a record. Badges and
 * gear count these, so old inflated lists stop dumping rewards. */
export function truePrs(doc: ProfileDoc): { exercise: string; weight: number; reps: number; date: string }[] {
  const sorted = [...(doc.prs || [])]
    .filter((pr) => Number(pr.weight) > 0 && Number(pr.weight) <= SANITY_CAPS.weightLb)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const best = new Map<string, LiftBest>();
  const out: typeof sorted = [];
  for (const pr of sorted) {
    const prior = best.get(pr.exercise);
    if (prior && (pr.weight > prior.weight || (pr.weight === prior.weight && pr.reps > prior.repsAtBest))) {
      out.push(pr);
    }
    if (!prior || pr.weight > prior.weight || (pr.weight === prior.weight && pr.reps > prior.repsAtBest)) {
      best.set(pr.exercise, { weight: pr.weight, repsAtBest: pr.reps, hasBaseline: true });
    }
  }
  return out;
}

export function truePrCount(doc: ProfileDoc): number {
  return truePrs(doc).length;
}

// ---------- Ever metrics, for gear that is never lost ----------
/** Longest check-in streak ever, from the logged dates. A streak
 * that broke still happened, so streak gear stays earned. */
export function longestCheckinStreak(doc: ProfileDoc): number {
  const days = [...new Set((doc.checkins || []).map((c) => localDayKeyOf(c.date)).filter(Boolean))].sort();
  let best = 0;
  let run = 0;
  let prev = '';
  for (const day of days) {
    if (prev) {
      const gap = Math.round((new Date(`${day}T12:00:00`).getTime() - new Date(`${prev}T12:00:00`).getTime()) / (24 * 60 * 60 * 1000));
      run = gap === 1 ? run + 1 : 1;
    } else {
      run = 1;
    }
    best = Math.max(best, run);
    prev = day;
  }
  // The live streak allows one grace day; never report less than it.
  return Math.max(best, checkinStreakDays(doc));
}

/** Best rolling 7-day credited cardio total ever. A big cardio week
 * that has rolled out of the current window still happened. */
export function bestCardioWeekEver(doc: ProfileDoc): number {
  const entries = (doc.cardio || [])
    .map((c) => ({ t: new Date(String(c.date)).getTime(), mins: cardioCreditMinutes(c as { minutes?: unknown; zone?: unknown }) }))
    .filter((c) => Number.isFinite(c.t) && c.mins > 0)
    .sort((a, b) => a.t - b.t);
  let best = 0;
  let left = 0;
  let sum = 0;
  for (let right = 0; right < entries.length; right += 1) {
    sum += entries[right].mins;
    while (entries[right].t - entries[left].t >= 7 * 24 * 60 * 60 * 1000) {
      sum -= entries[left].mins;
      left += 1;
    }
    best = Math.max(best, sum);
  }
  return best;
}

/** Gear earned, worked out from what the client has actually done, so
 * armor is never stuck at zero. Level pieces by level, sets by phase
 * unlocks, workouts, PRs, cardio, badges, boss rounds, balance, check-ins.
 *
 * Once earned, never lost (Dec 18, 2026): the recomputed set unions
 * with the stored ever-earned set, after each stored piece passes
 * validatedStoredGear. Streak and cardio-week pieces recompute from
 * ever metrics, and class weapons survive a class switch through the
 * union. Provisional placement earns nothing at all: until Derek
 * approves the first assessment this returns empty, so a stale
 * stored piece on a pending account can never show or resurrect. */
export function earnedArmorIds(doc: ProfileDoc): string[] {
  if (!assessmentApproved(doc)) return [];
  const recomputed = recomputedArmorIds(doc);
  const out = new Set(recomputed);
  for (const id of storedGearIds(doc)) {
    if (!out.has(id) && validatedStoredGear(doc, id)) out.add(id);
  }
  // Stable ARMOR order, so the new-gear count never shuffles.
  return ARMOR.map((a) => a.id).filter((id) => out.has(id));
}

function storedGearIds(doc: ProfileDoc): string[] {
  const ids = [...(doc.armorEarnedEver || []), ...(doc.armorEarned || []), ...(doc.rarityEarned || [])];
  return [...new Set(ids.filter((id) => typeof id === 'string'))];
}

/** Could this stored piece ever have been legitimately earned on
 * this profile? Monotonic totals (level, workouts, bosses, badges,
 * sleep, cardio total, true PRs) and ever metrics (longest streak,
 * best cardio week, best balance) are checked against history, so a
 * piece granted by an old rule bug or a provisional placement, with
 * no evidence behind it, is dropped instead of unioned forever.
 * Phase pieces need evidence the phase was reached by finishing the
 * one before it, never placement alone. Class weapons check the
 * underlying feat, not the current class, so switching class keeps
 * the weapon that was earned as the old class. */
/** Workouts that count as Phase N work: the workout's own phase
 * field OR a pN workout id. The chestplate and greaves of a set must
 * count the same workouts (Dec 20, 2026 audit: greaves read only the
 * id prefix, so a Phase 4 workout logged without it advanced the
 * chestplate but not the greaves). */
function phaseWorkoutCount(workouts: ProfileDoc['workouts'], phase: number): number {
  return (workouts || []).filter(
    (w) => Number((w as { phase?: number }).phase || 0) === phase
      || String(w.workoutId || '').startsWith(`p${phase}`),
  ).length;
}

export function validatedStoredGear(doc: ProfileDoc, id: string): boolean {
  if (!assessmentApproved(doc)) return false;
  if (!ARMOR.some((a) => a.id === id)) return false;
  const level = levelForXp(doc.xp);
  const workouts = doc.workouts || [];
  const badges = doc.badges || [];
  const prCount = truePrCount(doc);
  const bossesBeaten = Object.values(doc.bossHp || {}).filter((hp) => hp <= 0).length;
  const bossBeaten = (bossId: string) => (doc.bossHp || {})[bossId] !== undefined && (doc.bossHp || {})[bossId]! <= 0;
  const hasRetest = (w: number) => hasCleanApprovedRetestWeek(doc, w);
  const balanceBest = Math.min(300, Math.max(
    doc.balanceBaseline?.left || 0,
    doc.balanceBaseline?.right || 0,
    ...(doc.balanceTests || []).map((t) => Math.max(Number(t.leftSec || 0), Number(t.rightSec || 0))),
  ));
  const streakEver = longestCheckinStreak(doc);
  const reachedPhase4 = hasRetest(12) || (doc.phaseOverride ?? 0) >= 4 || workouts.some((w) => String(w.workoutId || '').startsWith('p4'));
  const reachedPhase5 = doc.phase5Approved === true || (doc.phaseOverride ?? 0) >= 5 || workouts.some((w) => String(w.workoutId || '').startsWith('p5'));
  const evidence: Record<string, boolean> = {
    'travelers-boots': workouts.length >= 1,
    'apprentice-gloves': level >= 2,
    'sturdy-belt': level >= 3,
    'trail-cloak': level >= 4,
    'iron-bracers': level >= 5,
    'wanderers-helm': level >= 6,
    'sturdy-pauldrons': level >= 7,
    'trail-leggings': level >= 8,
    'guardians-tabard': level >= 9,
    'veterans-chestplate': level >= 10,
    'peakforged-helm': reachedPhase4,
    'peakforged-chestplate': phaseWorkoutCount(workouts, 4) >= 1,
    'peakforged-greaves': phaseWorkoutCount(workouts, 4) >= 4,
    'peakforged-gauntlets': prCount >= 1 && reachedPhase4,
    'stormforged-helm': reachedPhase5,
    'stormforged-chestplate': phaseWorkoutCount(workouts, 5) >= 1,
    'stormforged-greaves': phaseWorkoutCount(workouts, 5) >= 4,
    'stormforged-gauntlets': prCount >= 1 && reachedPhase5,
    'blade-long-game': prCount >= 3,
    'bow-steady-steps': balanceBest >= 30,
    'staff-deep-rest': streakEver >= 7,
    'trailwarden-cloak': workouts.length >= 3,
    'ember-shortblade': prCount >= 3,
    'riverstep-boots': bestCardioWeekEver(doc) >= 150,
    'sunforged-chestplate': hasRetest(8) || (doc.phaseOverride ?? 0) >= 3,
    'stormcaller-longbow': bossesBeaten >= 1,
    'gauntlets-many-wins': badges.length >= 8,
    'voidforged-greatblade': bossesBeaten >= 3,
    'mantle-long-road': workouts.length >= 25,
    'circlet-full-journey': badges.length >= 16 || reachedPhase5,
    'emberforged-helm': bossBeaten('boss-week-16'),
    'emberforged-chestplate': hasRetest(24),
    'emberforged-greaves': prCount >= 10,
    'tideforged-helm': bossBeaten('boss-week-28'),
    'tideforged-chestplate': hasRetest(36),
    'tideforged-greaves': workouts.length >= 40,
    'summitforged-helm': bossBeaten('boss-week-40'),
    'summitforged-chestplate': hasRetest(48),
    'summitforged-greaves': workouts.length >= 50,
    'crown-year': hasRetest(52),
    'cloak-year': badges.length >= 20,
    'boots-year': cardioCreditedSum(doc.cardio || []) >= 2000,
    'epic-excalibur': bossesBeaten >= 5,
    'epic-stormhammer': prCount >= 5,
    'epic-starforged-blade': workouts.length >= 15,
    'epic-windrunner-bow': balanceBest >= 45,
    'epic-starfall-staff': streakEver >= 14,
    'epic-vanguard-shield': badges.length >= 12,
    'epic-truthbound-lasso': (doc.sleep || []).length >= 30,
    'epic-shadowstep-dagger': level >= 12,
    'epic-feral-claws': bossesBeaten >= 2,
    'epic-helm-mountain-king': bossesBeaten >= 6,
    'epic-helm-horned-north': workouts.length >= 20,
    'epic-helm-dragonlord': level >= 11,
    'epic-helm-winged-swift': balanceBest >= 60,
    'epic-helm-first-light': streakEver >= 30,
  };
  return evidence[id] === true;
}

function recomputedArmorIds(doc: ProfileDoc): string[] {
  const level = levelForXp(doc.xp);
  const cardio = doc.cardio || [];
  const workouts = doc.workouts || [];
  const badges = doc.badges || [];
  const prCount = truePrCount(doc);
  const bossesBeaten = Object.values(doc.bossHp || {}).filter((hp) => hp <= 0).length;
  const phase = phaseForDoc(doc);
  const balanceBest = Math.min(300, Math.max(
    doc.balanceBaseline?.left || 0,
    doc.balanceBaseline?.right || 0,
    ...(doc.balanceTests || []).map((t) => Math.max(Number(t.leftSec || 0), Number(t.rightSec || 0))),
  ));
  // Ever metrics, not current state: a broken streak or a cardio
  // week that rolled out of the window still earned its gear.
  const checkinStreak = longestCheckinStreak(doc);
  const cardioBestWeek = bestCardioWeekEver(doc);
  // Only Derek-approved CLEAN retests count for gear: a pending retest
  // has not been reviewed yet, and an approved retest the client did
  // not call clean never finishes the stretch, so neither earns anything.
  const hasRetest = (w: number) => hasCleanApprovedRetestWeek(doc, w);
  const bossBeaten = (id: string) => (doc.bossHp || {})[id] !== undefined && (doc.bossHp || {})[id]! <= 0;
  const cardioTotal = cardioCreditedSum(cardio);
  const out = new Set<string>();
  const add = (id: string, ok: boolean) => { if (ok) out.add(id); };
  add('travelers-boots', workouts.length >= 1);
  add('apprentice-gloves', level >= 2);
  add('sturdy-belt', level >= 3);
  add('trail-cloak', level >= 4);
  add('iron-bracers', level >= 5);
  add('wanderers-helm', level >= 6);
  add('sturdy-pauldrons', level >= 7);
  add('trail-leggings', level >= 8);
  add('guardians-tabard', level >= 9);
  add('veterans-chestplate', level >= 10);
  // Phase gear: "Unlock Phase N" needs the approved phase, and
  // "Finish Phase 2" needs the phase actually finished (clean
  // approved Week 8 retest, which is also what sets phaseOverride
  // to 3). Being placed in a phase at assessment never counts as
  // finishing the one before it.
  add('peakforged-helm', phase >= 4);
  add('peakforged-chestplate', phaseWorkoutCount(workouts, 4) >= 1);
  add('peakforged-greaves', phaseWorkoutCount(workouts, 4) >= 4);
  add('peakforged-gauntlets', prCount >= 1 && phase >= 4);
  add('stormforged-helm', phase >= 5);
  add('stormforged-chestplate', phaseWorkoutCount(workouts, 5) >= 1);
  add('stormforged-greaves', phaseWorkoutCount(workouts, 5) >= 4);
  add('stormforged-gauntlets', prCount >= 1 && phase >= 5);
  add('blade-long-game', doc.guardian?.classId === 'Guardian' && prCount >= 3);
  add('bow-steady-steps', doc.guardian?.classId === 'Ranger' && balanceBest >= 30);
  add('staff-deep-rest', doc.guardian?.classId === 'Spellweaver' && checkinStreak >= 7);
  add('trailwarden-cloak', workouts.length >= 3);
  add('ember-shortblade', prCount >= 3);
  add('riverstep-boots', cardioBestWeek >= 150);
  add('sunforged-chestplate', hasRetest(8) || (doc.phaseOverride ?? 0) >= 3);
  add('stormcaller-longbow', bossesBeaten >= 1);
  add('gauntlets-many-wins', badges.length >= 8);
  add('voidforged-greatblade', bossesBeaten >= 3);
  add('mantle-long-road', workouts.length >= 25);
  // Circlet route added Dec 20, 2026: 16 badges (between the
  // 12-badge Vanguard Shield and the 20-badge Cloak) or Phase 5.
  // The Phase 5 path stays, so nobody who earned it the old way
  // loses it; the badge path is the distinct route.
  add('circlet-full-journey', badges.length >= 16 || phase >= 5);
  // Stretch gear: one set per stretch after the first, plus three
  // long-road pieces.
  add('emberforged-helm', bossBeaten('boss-week-16'));
  add('emberforged-chestplate', hasRetest(24));
  add('emberforged-greaves', prCount >= 10);
  add('tideforged-helm', bossBeaten('boss-week-28'));
  add('tideforged-chestplate', hasRetest(36));
  add('tideforged-greaves', workouts.length >= 40);
  add('summitforged-helm', bossBeaten('boss-week-40'));
  add('summitforged-chestplate', hasRetest(48));
  add('summitforged-greaves', workouts.length >= 50);
  add('crown-year', hasRetest(52));
  add('cloak-year', badges.length >= 20);
  add('boots-year', cardioTotal >= 2000);
  // Epic weapons: famous-weapon-inspired, renamed, earned only.
  add('epic-excalibur', bossesBeaten >= 5);
  add('epic-stormhammer', prCount >= 5);
  add('epic-starforged-blade', workouts.length >= 15);
  add('epic-windrunner-bow', balanceBest >= 45);
  add('epic-starfall-staff', checkinStreak >= 14);
  add('epic-vanguard-shield', badges.length >= 12);
  add('epic-truthbound-lasso', (doc.sleep || []).length >= 30);
  add('epic-shadowstep-dagger', level >= 12);
  // Feral Claws moved to 2 boss rounds Dec 20, 2026, so the boss
  // ladder reads 1 (Stormcaller), 2 (Feral), 3 (Voidforged),
  // 5 (Excalibur), 6 (Mountain King). Easier than the old rule, so
  // existing earners keep it.
  add('epic-feral-claws', bossesBeaten >= 2);
  // Epic helmets: each unlock is distinct from the epic weapons and
  // from the other helms (Excalibur is 5 boss rounds, so the Mountain
  // King asks for 6; no other piece asks for 20 workouts, Level 11,
  // a 60-second balance hold, or a 30-day check-in streak).
  add('epic-helm-mountain-king', bossesBeaten >= 6);
  add('epic-helm-horned-north', workouts.length >= 20);
  add('epic-helm-dragonlord', level >= 11);
  add('epic-helm-winged-swift', balanceBest >= 60);
  add('epic-helm-first-light', checkinStreak >= 30);
  return [...out];
}

/** Back-item slots earned, from milestones already tracked (Dec 18, 2026).
 * Same gates as gear: provisional placement earns nothing, balance
 * counts only after Derek approves the assessment, finishing a
 * phase means a clean approved retest, never placement. */
export function earnedBackItemSlots(doc: ProfileDoc): BackItemSlot[] {
  // Every slot is approval-gated, same as gear. The server save gate
  // in src/server/api.ts mirrors this exactly (Dec 20, 2026 audit:
  // it used to let level/boss/streak through pre-approval, used the
  // current streak instead of the longest ever, and accepted a
  // Week 12 retest that was merely not pending).
  if (!assessmentApproved(doc)) return [];
  const level = levelForXp(doc.xp);
  const balanceBest = Math.max(
    doc.balanceBaseline?.left || 0,
    doc.balanceBaseline?.right || 0,
    ...(doc.balanceTests || []).map((t) => Math.max(Number(t.leftSec || 0), Number(t.rightSec || 0))),
  );
  const bossesBeaten = Object.values(doc.bossHp || {}).filter((hp) => hp <= 0).length;
  const out: BackItemSlot[] = [];
  if (level >= 8) out.push('level8');
  if (balanceBest >= 45) out.push('balance');
  if (bossesBeaten >= 3) out.push('boss');
  if (hasCleanApprovedRetestWeek(doc, 12) || (doc.phaseOverride ?? 0) >= 4) out.push('phase3');
  if (longestCheckinStreak(doc) >= 30) out.push('streak');
  if (level >= 12) out.push('level12');
  return out;
}

/** Legacy wrapper: Spellweaver wing ids for the earned slots. */
export function earnedWingIds(doc: ProfileDoc): WingId[] {
  const map: Record<BackItemSlot, WingId> = { level8: 'feathered', balance: 'fairy', boss: 'shadow', phase3: 'dragon', streak: 'phoenix', level12: 'crystal' };
  return earnedBackItemSlots(doc).map((s) => map[s]);
}

/** Award badges that have actually been earned. Call after workouts,
 * check-ins, cardio, PRs, and retests. Never removes a badge. */
export function awardBadges(doc: ProfileDoc): string[] {
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const workouts = doc.workouts || [];
  const cardio = doc.cardio || [];
  const prCount = truePrCount(doc);
  if (!Array.isArray(doc.badges)) doc.badges = [];
  const workoutsWeek = workouts.filter((w) => new Date(String(w.date)).getTime() >= weekAgo).length;
  const cardioWeek = cardioCreditedSum(cardio, weekAgo);
  const add = (id: string, ok: boolean) => { if (ok && !doc.badges.includes(id)) doc.badges.push(id); };
  // Week 1 Finished means a full first week has passed with at least one
  // workout, not just the first workout logged.
  add('week-1-finished', workouts.length >= 1 && elapsedProgramDays(doc) >= 7);
  add('three-in-a-row', workoutsWeek >= 3);
  add('full-sequence-week', workoutsWeek >= 2 && workoutsWeek >= (doc.trainingDays || 3));
  add('two-to-three-strength', workoutsWeek >= 2 && workoutsWeek <= 3);
  add('150-club', cardioWeek >= 150);
  add('first-pr', prCount >= 1);
  add('five-prs', prCount >= 5);
  // Balance Breakthrough means an approved retest beat the assessment
  // baseline, not just starting out with a long hold.
  const baseBest = Math.max(doc.assessment?.balanceLeftSec || 0, doc.assessment?.balanceRightSec || 0);
  const retestBest = Math.max(
    0,
    ...approvedRetests(doc).map((r) => Math.max(Number((r as { balanceLeftSec?: number }).balanceLeftSec || 0), Number((r as { balanceRightSec?: number }).balanceRightSec || 0))),
  );
  add('balance-breakthrough', approvedRetests(doc).length >= 1 && retestBest > baseBest);
  // Phase finisher means the phase was finished: clean approved
  // retest for that stretch (Week 4 / Week 8), which is also what
  // sets phaseOverride past it. Assessment placement into Phase 2
  // or 3, provisional or approved, is not finishing Phase 1 or 2.
  add('phase-1-finisher', hasCleanApprovedRetestWeek(doc, 4) || (assessmentApproved(doc) && (doc.phaseOverride ?? 0) >= 2));
  add('phase-2-finisher', hasCleanApprovedRetestWeek(doc, 8) || (assessmentApproved(doc) && (doc.phaseOverride ?? 0) >= 3));
  add('phase-3-finisher', hasCleanApprovedRetestWeek(doc, 12));
  // Stretch badges: one per stretch milestone, plus monthly result badges.
  // A stretch finisher needs a clean approved retest, the same as the
  // server awards: an approved retest the client did not call clean
  // never finishes the stretch.
  const hasRetest = (w: number) => hasCleanApprovedRetestWeek(doc, w);
  add('cycle-1-finisher', hasRetest(12));
  add('cycle-2-finisher', hasRetest(24));
  add('cycle-3-finisher', hasRetest(36));
  add('cycle-4-finisher', hasRetest(48));
  add('year-finisher', hasRetest(52));
  add('ten-prs', prCount >= 10);
  add('twenty-five-workouts', workouts.length >= 25);
  add('fifty-workouts', workouts.length >= 50);
  add('two-week-checkin', checkinStreakDays(doc) >= 14);
  add('cardio-1000', cardioCreditedSum(cardio) >= 1000);
  add('sleep-30', (doc.sleep || []).length >= 30);
  add('measurement-tracker', (doc.measurements || []).length >= 6);
  // 3-Day Check-In Streak means 3 check-in days in a row, not 3 total.
  add('three-day-checkin', checkinStreakDays(doc) >= 3);
  return doc.badges;
}

// ---------- Week by time (Dec 18, 2026) ----------
// The week advances with the calendar from the assessment-approved
// date, inside the current 4-week block. Retests gate phases only:
// the week can reach the block's retest week and holds there until
// Derek reviews that retest, so a pending retest pins the phase
// without stranding the client, and the held week is a deload week.
// Approving, or marking not yet, re-anchors the clock at the next
// week, so waiting time never bursts the client forward. A
// provisional (pending) assessment has no progression at all: Week 1,
// no companions, no gear, until Derek approves it.
//
// Legacy migration: a profile approved before this existed has no
// anchor. syncWeekAnchor derives one from the latest review date
// (assessment or resolved retest), falling back to joinedAt, which
// for a pre-review profile is when placement happened. The retest
// cap keeps a long-joined legacy profile from bursting past its
// next retest week.

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function parseMs(value: string | undefined | null): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

/** Retests Derek has resolved, approved or not yet. Either verdict
 * ends the block; only a clean approval moves the phase. */
export function resolvedRetests(doc: ProfileDoc): LogEntry[] {
  return (doc.retests || []).filter((r) => retestStatus(r as never) !== 'pending');
}

/** Earliest week this profile can be in: placement block, or the
 * week after the latest resolved retest. */
export function weekFloorForDoc(doc: ProfileDoc): number {
  const resolved = resolvedRetests(doc).map((r) => Number((r as { week?: number }).week || 0));
  const floor = Math.max(baseWeekForPhase(doc.assessment?.startingPhase ?? 1), ...resolved.map((w) => w + 1));
  return Math.min(52, Math.max(1, floor));
}

/** When the program clock started: assessment approval. Legacy
 * approved profiles fall back to the review date, then joinedAt. */
export function programStartMs(doc: ProfileDoc): number | null {
  if (!assessmentApproved(doc)) return null;
  return (
    parseMs(doc.assessmentApprovedAt) ??
    parseMs(doc.assessmentReviewedAt) ??
    parseMs(doc.joinedAt)
  );
}

/** Derive and store the week anchor when it is missing or behind
 * the resolved-retest floor (server-side approval sets status and
 * reviewedAt but not the anchor). Idempotent. */
export function syncWeekAnchor(doc: ProfileDoc): void {
  if (!assessmentApproved(doc)) return;
  const floor = weekFloorForDoc(doc);
  const storedWeek = Number(doc.weekAnchorWeek || 0);
  if (storedWeek >= floor && parseMs(doc.weekAnchorAt) !== null) {
    if (!doc.assessmentApprovedAt) {
      const start = programStartMs(doc);
      if (start !== null) doc.assessmentApprovedAt = new Date(start).toISOString();
    }
    return;
  }
  const reviewTimes = [
    parseMs(doc.assessmentReviewedAt),
    ...resolvedRetests(doc).map((r) => parseMs((r as { reviewedAt?: string }).reviewedAt)),
  ].filter((t): t is number => t !== null);
  const anchorMs = reviewTimes.length
    ? Math.max(...reviewTimes)
    : (programStartMs(doc) ?? Date.now());
  doc.weekAnchorWeek = floor;
  doc.weekAnchorAt = new Date(anchorMs).toISOString();
  if (!doc.assessmentApprovedAt) {
    const start = programStartMs(doc);
    doc.assessmentApprovedAt = new Date(start ?? anchorMs).toISOString();
  }
}

function effectiveAnchor(doc: ProfileDoc): { week: number; atMs: number } {
  const floor = weekFloorForDoc(doc);
  const storedWeek = Number(doc.weekAnchorWeek || 0);
  const storedAt = parseMs(doc.weekAnchorAt);
  if (storedWeek >= floor && storedAt !== null) return { week: Math.min(52, storedWeek), atMs: storedAt };
  const reviewTimes = [
    parseMs(doc.assessmentReviewedAt),
    ...resolvedRetests(doc).map((r) => parseMs((r as { reviewedAt?: string }).reviewedAt)),
  ].filter((t): t is number => t !== null);
  const atMs = reviewTimes.length ? Math.max(...reviewTimes) : (programStartMs(doc) ?? Date.now());
  return { week: floor, atMs };
}

/** Next retest week that still gates progress, or null when every
 * retest is resolved. The week holds here until Derek reviews it. */
export function gatingRetestWeek(doc: ProfileDoc): number | null {
  const resolved = new Set(resolvedRetests(doc).map((r) => Number((r as { week?: number }).week || 0)));
  const floor = weekFloorForDoc(doc);
  return RETEST_WEEKS.find((w) => w >= floor && !resolved.has(w)) ?? null;
}

/** Current journey week, by elapsed time. One place, so every tab
 * agrees. Pass nowMs in tests to simulate approved dates. */
export function currentWeekForDoc(doc: ProfileDoc, nowMs: number = Date.now()): number {
  if (!assessmentApproved(doc)) return 1;
  const anchor = effectiveAnchor(doc);
  const elapsedWeeks = Math.max(0, Math.floor((nowMs - anchor.atMs) / WEEK_MS));
  const raw = anchor.week + elapsedWeeks;
  const cap = gatingRetestWeek(doc) ?? 52;
  return Math.max(anchor.week, Math.min(52, cap, raw));
}

/** True while the client is held at a retest week waiting for
 * Derek's review, plus the standing deload weeks. Held weeks train
 * lighter: deload while pending, never stranded. */
export function isDeloadForDoc(doc: ProfileDoc, nowMs: number = Date.now()): boolean {
  if (!assessmentApproved(doc)) return false;
  const week = currentWeekForDoc(doc, nowMs);
  if (DELOAD_WEEKS.includes(week)) return true;
  const pending = pendingRetests(doc).map((r) => Number((r as { week?: number }).week || 0));
  return pending.some((w) => w > 0 && week >= w);
}

/** Whole days since the assessment was approved, 0 while pending. */
export function elapsedProgramDays(doc: ProfileDoc, nowMs: number = Date.now()): number {
  const start = programStartMs(doc);
  if (start === null) return 0;
  return Math.max(0, Math.floor((nowMs - start) / DAY_MS));
}

/** Elapsed week count since approval, 1-based, uncapped and not
 * held by a pending retest. Companions and challenges pace by
 * elapsed time, not by placement. */
export function elapsedWeekForDoc(doc: ProfileDoc, nowMs: number = Date.now()): number {
  if (!assessmentApproved(doc)) return 0;
  return Math.floor(elapsedProgramDays(doc, nowMs) / 7) + 1;
}

/** Week count companions pace by: elapsed weeks, but never ahead
 * of the held current week, and never a placement burst. A Phase 3
 * placement meets companions from Week 1 of their own road. Legacy
 * profiles that already saw companions keep them through
 * journeySeenWeek. */
export function companionWeekForDoc(doc: ProfileDoc, nowMs: number = Date.now()): number {
  if (!assessmentApproved(doc)) return 0;
  const base = baseWeekForPhase(doc.assessment?.startingPhase ?? 1);
  const held = currentWeekForDoc(doc, nowMs) - (base - 1);
  const seen = (doc.journeySeenWeek || 0) - (base - 1);
  return Math.max(0, Math.min(elapsedWeekForDoc(doc, nowMs), Math.max(held, seen)));
}

export function metCompanionIds(doc: ProfileDoc, nowMs: number = Date.now()): Set<string> {
  const week = companionWeekForDoc(doc, nowMs);
  if (week <= 0) return new Set();
  return new Set(CREATURES.filter((c) => week >= c.meetWeek).map((c) => c.id));
}

/** Client week label: absolute week headline, stretch context. */
export function weekLabelForDoc(doc: ProfileDoc, nowMs: number = Date.now()): string {
  return weekStretchLabel(currentWeekForDoc(doc, nowMs));
}

export { weekLabel };

// ---------- Monthly challenge, by elapsed month ----------
export interface MonthlyChallengeProgress {
  /** Elapsed month since approval, 1-based, uncapped. */
  elapsedMonth: number;
  challenge: (typeof MONTHLY_CHALLENGES)[number];
  progress: number;
  target: number;
  done: boolean;
  /** Plain progress line for Today and Journey. */
  line: string;
}

const CHALLENGE_TARGETS: Record<number, number> = {
  1: 12, 2: 600, 3: 7, 4: 1, 5: 2, 6: 2, 7: 1, 8: 25, 9: 14, 10: 1000, 11: 50, 12: 1,
};

/** This month's challenge, rotating by elapsed month since approval
 * and wrapping after the twelfth, with real progress. Month-window
 * challenges count only this elapsed month; total challenges count
 * since the start. */
export function monthlyChallengeForDoc(doc: ProfileDoc, nowMs: number = Date.now()): MonthlyChallengeProgress {
  const days = elapsedProgramDays(doc, nowMs);
  const elapsedMonth = elapsedMonthForDays(days);
  const challenge = MONTHLY_CHALLENGES[(elapsedMonth - 1) % MONTHLY_CHALLENGES.length];
  const target = CHALLENGE_TARGETS[challenge.month] || 1;
  const start = programStartMs(doc) ?? nowMs;
  const windowStart = start + (elapsedMonth - 1) * 28 * DAY_MS;
  const inWindow = (entries: { date?: string }[] | undefined) =>
    (entries || []).filter((e) => {
      const t = new Date(String(e.date || '')).getTime();
      return Number.isFinite(t) && t >= windowStart && t <= nowMs;
    });
  let progress = 0;
  switch (challenge.month) {
    case 1:
      progress = new Set(inWindow(doc.checkins).map((c) => localDayKeyOf(c.date))).size;
      break;
    case 2:
      progress = Math.round(cardioCreditedSum(inWindow(doc.cardio)));
      break;
    case 3:
      progress = inWindow(doc.sleep).filter((s) => Number((s as { hours?: number }).hours || 0) >= 7).length;
      break;
    case 4:
      progress = truePrs(doc).filter((pr) => new Date(pr.date).getTime() >= windowStart).length;
      break;
    case 5:
      progress = inWindow(doc.measurements).length;
      break;
    case 6: {
      const weeks = new Map<number, number>();
      for (const c of doc.cardio || []) {
        const t = new Date(String(c.date || '')).getTime();
        if (!Number.isFinite(t) || t < windowStart || t > nowMs) continue;
        const wk = Math.floor((t - windowStart) / WEEK_MS);
        weeks.set(wk, (weeks.get(wk) || 0) + cardioCreditMinutes(c as { minutes?: unknown; zone?: unknown }));
      }
      progress = [...weeks.values()].filter((m) => m >= 150).length;
      break;
    }
    case 7: {
      const baseBest = Math.max(doc.assessment?.balanceLeftSec || 0, doc.assessment?.balanceRightSec || 0);
      const bestNow = Math.max(0, ...(doc.balanceTests || []).map((t) => Math.max(t.leftSec || 0, t.rightSec || 0)));
      progress = bestNow > baseBest ? 1 : 0;
      break;
    }
    case 8:
      progress = (doc.workouts || []).length;
      break;
    case 9:
      progress = longestCheckinStreak(doc);
      break;
    case 10:
      progress = Math.round(cardioCreditedSum(doc.cardio || []));
      break;
    case 11:
      progress = (doc.workouts || []).length;
      break;
    case 12:
      progress = hasCleanApprovedRetestWeek(doc, 52) ? 1 : 0;
      break;
    default:
      progress = 0;
  }
  const done = progress >= target;
  return {
    elapsedMonth,
    challenge,
    progress: Math.min(progress, target),
    target,
    done,
    line: done
      ? `${challenge.title}: done. ${challenge.result}.`
      : `${challenge.title}: ${Math.min(progress, target)} of ${target} so far this month.`,
  };
}

// ---------- Boss pacing: cast gating, week gate, cast XP ----------
// Boss HP in data.ts is sized for several days of earned daily
// attacks. Casting spends one earned daily attack per cast, on top
// of mana, so tapping spells cannot outrun the daily things that
// earn attacks. Cast XP pays once a day, never per tap.

/** Casts already used today, 0 on any other day. */
export function bossCastsUsedToday(doc: ProfileDoc): number {
  return doc.bossCastsDay === todayDayKey() ? doc.bossCastsToday || 0 : 0;
}

/** Casts left today: attacks earned today minus casts used. */
export function castsLeftToday(doc: ProfileDoc): number {
  return Math.max(0, dailyAttacks(doc).total - bossCastsUsedToday(doc));
}

export interface BossRoundLike {
  id: string;
  week: number;
  unlockPhase: number;
  maxHp: number;
  land?: string;
  name?: string;
}

/** A boss round opens in its week, in its phase, after approval.
 * Phase alone never opens a future boss on day 1. */
export function bossUnlockedForDoc(doc: ProfileDoc, boss: BossRoundLike, nowMs: number = Date.now()): boolean {
  return (
    assessmentApproved(doc) &&
    phaseForDoc(doc) >= boss.unlockPhase &&
    currentWeekForDoc(doc, nowMs) >= boss.week
  );
}

export function bossById(id: string): (typeof BOSS_ROUNDS)[number] | undefined {
  return BOSS_ROUNDS.find((b) => b.id === id);
}

export interface CastVerdict {
  ok: boolean;
  /** Plain line to show when ok is false. */
  reason: string;
  castsLeft: number;
}

/** Weapon stats that apply to this profile's casts right now. */
export function weaponStatsForDoc(doc: ProfileDoc): WeaponStats {
  return activeWeaponStats(doc.guardian, new Set(earnedArmorIds(doc)));
}

/** Damage range shown on a spell button: spell roll plus weapon
 * power. Crits land above this range and say so when they happen. */
export function spellDamageRange(doc: ProfileDoc, spell: Spell): string {
  const power = weaponStatsForDoc(doc).power;
  return `${Math.round(spell.damage * 0.8) + power}-${Math.round(spell.damage * 1.2) + power}`;
}

/** Can this spell be cast right now? Checks the spell is unlocked
 * and equipped, its cooldown has rested, boss week and phase gate,
 * boss still standing, earned attacks left today, and mana.
 * A charged Power Strike costs 0 mana: pass costOverride 0. */
export function canCastSpell(
  doc: ProfileDoc,
  spell: Spell,
  boss: BossRoundLike,
  costOverride?: number,
  nowMs: number = Date.now(),
): CastVerdict {
  const castsLeft = castsLeftToday(doc);
  const cost = costOverride ?? spell.cost;
  if (!spellUnlocked(spell, spellContextForDoc(doc))) {
    return { ok: false, reason: `${spell.rarity === 'Mythical' ? '???' : spell.name} is not unlocked yet. ${spell.unlockLabel}`, castsLeft };
  }
  if (!(doc.guardian?.equippedSpellIds || []).includes(spell.id)) {
    return { ok: false, reason: `${spell.name} is not in your equipped spells. Equip it in Gear, under Customize guardian, then come back.`, castsLeft };
  }
  const readyDay = spellReadyDay(spell, doc.spellLastCastDay?.[spell.id], todayDayKey(new Date(nowMs)));
  if (readyDay) {
    return { ok: false, reason: `${spell.name} is resting. Big spells rest ${spell.cooldownDays} full day${spell.cooldownDays === 1 ? '' : 's'} between casts. Ready again on ${readyDay}. Your other equipped spells still work.`, castsLeft };
  }
  if (!assessmentApproved(doc)) {
    return { ok: false, reason: 'Boss rounds unlock once Derek approves your assessment.', castsLeft };
  }
  if (!bossUnlockedForDoc(doc, boss, nowMs)) {
    return { ok: false, reason: `This boss round opens in Week ${boss.week}, in Phase ${boss.unlockPhase}. Keep training and it will open.`, castsLeft };
  }
  const hp = (doc.bossHp || {})[boss.id] ?? boss.maxHp;
  if (hp <= 0) return { ok: false, reason: 'Already beaten. You move on to the next land.', castsLeft };
  if (castsLeft <= 0) {
    return { ok: false, reason: 'No attacks left today. Earn attacks with daily things: a check-in, sleep, cardio, a balance hold, a daily quest, a rest day, or a workout.', castsLeft };
  }
  if (doc.mana < cost) {
    return { ok: false, reason: `Not enough mana. ${spell.name} costs ${cost} mana and you have ${doc.mana}. Mana refills each day and daily things earn more.`, castsLeft };
  }
  return { ok: true, reason: '', castsLeft };
}

/** XP for a cast: +5 on the first cast of the day, nothing after.
 * Ember's bonus is this same first-cast bonus, never per tap. */
export function castXpFor(doc: ProfileDoc): number {
  return bossCastsUsedToday(doc) === 0 ? 5 : 0;
}

export interface CastResult {
  dealt: number;
  newHp: number;
  beaten: boolean;
  /** Total XP paid: first-cast XP plus any victory XP. */
  xp: number;
  castsLeft: number;
  /** True when weapon Speed rolled a crit on this cast. */
  crit: boolean;
  /** Flat weapon Power included in dealt. */
  weaponPower: number;
  weaponName: string;
  /** Mana returned: weapon Mana stat and rally telegraph. */
  manaRefunded: number;
  // Combat experience layer (Dec 20, 2026).
  telegraph: Telegraph;
  braced: boolean;
  /** True when Brace blocked a heavy telegraph. */
  blockedHeavy: boolean;
  /** True when an unblocked heavy restarted the combo. */
  comboReset: boolean;
  combo: number;
  comboBest: number;
  /** Total capped bonus damage included in dealt (can be -2 guarded). */
  bonus: number;
  /** Plain lines naming each bonus, for the result text. */
  bonusLines: string[];
  companionName: string | null;
  victoryXp: number;
  victoryMana: number;
}

export interface CombatPreview {
  telegraph: Telegraph;
  combo: number;
  comboBonus: number;
  companionName: string | null;
  companionDamage: number;
  terrainLine: string | null;
  terrainDamage: number;
  /** Bonus if the client casts now, braced as given, spell cost as given. */
  bonusIfCast: number;
}

/** Preview the combat experience numbers for the next cast, using
 * the same helpers recordCast applies, so the telegraph card and
 * the result text can never disagree. */
export function combatPreviewForDoc(
  doc: ProfileDoc,
  boss: BossRoundLike,
  opts: { braced?: boolean; spellCost?: number; nowMs?: number } = {},
): CombatPreview {
  const today = todayDayKey(opts.nowMs ? new Date(opts.nowMs) : undefined);
  const telegraph = telegraphFor(boss.week, bossCastsUsedToday(doc));
  const combo = nextComboCount(doc.combatComboCount || 0, doc.combatComboDay || '', today, addDaysKey(today, -1));
  const firstCastToday = bossCastsUsedToday(doc) === 0;
  const assistReady = firstCastToday && doc.combatAssistDay !== today;
  const met = CREATURES.filter((c) => metCompanionIds(doc, opts.nowMs).has(c.id));
  const companion = assistReady ? companionAssistFor(met, today) : null;
  const terrain = boss.land ? terrainFor(boss.land) : null;
  const terrainReady = Boolean(
    assistReady && terrain && dailyAttacks(doc).items.some((i) => i.id === terrain.dailyId),
  );
  const parts = [
    telegraphDamageMod(telegraph, opts.spellCost ?? 3, Boolean(opts.braced)),
    // Combo damage pays on the first cast of the day only, so a
    // long streak can never turn extra taps into a damage farm.
    firstCastToday ? comboBonus(combo) : 0,
    companion ? COMPANION_ASSIST_DAMAGE : 0,
    terrainReady && terrain ? terrain.damage : 0,
  ];
  return {
    telegraph,
    combo,
    comboBonus: firstCastToday ? comboBonus(combo) : 0,
    companionName: companion ? companion.name : null,
    companionDamage: companion ? COMPANION_ASSIST_DAMAGE : 0,
    terrainLine: terrainReady && terrain ? `${terrain.land}: ${terrain.line}` : null,
    terrainDamage: terrainReady && terrain ? terrain.damage : 0,
    bonusIfCast: cappedBonus(parts),
  };
}

/** Apply one cast: spend one earned attack and the mana, roll
 * damage plus weapon Power, roll crit from weapon Speed, add the
 * capped combat-experience bonus (telegraph, Brace block, combo,
 * companion assist, terrain), drop boss HP, pay first-cast XP and
 * any first-win victory reward, stamp the spell cooldown, and
 * return weapon/rally mana. Returns null when the cast is not
 * allowed, changing nothing. Components call this instead of
 * hand-rolling mana, HP, and XP. Pass rand for tests: first call
 * rolls damage, second rolls crit. */
export function recordCast(
  doc: ProfileDoc,
  spell: Spell,
  boss: BossRoundLike,
  opts: { costOverride?: number; rand?: () => number; nowMs?: number; braced?: boolean } = {},
): CastResult | null {
  const verdict = canCastSpell(doc, spell, boss, opts.costOverride, opts.nowMs);
  if (!verdict.ok) return null;
  const rand = opts.rand ?? Math.random;
  const cost = opts.costOverride ?? spell.cost;
  const today = todayDayKey(opts.nowMs ? new Date(opts.nowMs) : undefined);
  const firstCastToday = bossCastsUsedToday(doc) === 0;
  const preview = combatPreviewForDoc(doc, boss, { braced: opts.braced, spellCost: cost, nowMs: opts.nowMs });
  const telegraph = preview.telegraph;
  const braced = Boolean(opts.braced);
  const blockedHeavy = telegraph.kind === 'heavy' && braced;
  const comboReset = telegraph.kind === 'heavy' && !braced;
  const bonusLines: string[] = [];
  const teleMod = telegraphDamageMod(telegraph, cost, braced);
  if (teleMod !== 0) bonusLines.push(`${telegraph.title} ${teleMod > 0 ? '+' : ''}${teleMod}`);
  if (preview.comboBonus > 0) bonusLines.push(`Combo x${preview.combo} +${preview.comboBonus}`);
  if (preview.companionName) bonusLines.push(`${preview.companionName} assists +${preview.companionDamage}`);
  if (preview.terrainLine) bonusLines.push(`${preview.terrainLine} +${preview.terrainDamage}`);
  const bonus = preview.bonusIfCast;
  const stats = weaponStatsForDoc(doc);
  const rolled = rollDamage(spell.damage, rand) + stats.power;
  const crit = rand() * 100 < stats.speed;
  const critDealt = crit ? Math.round(rolled * critMultiplier(stats)) : rolled;
  // Bonus lands after crit so a crit never multiplies the capped
  // bonus, and a guarded small spell still deals at least 1.
  const dealt = Math.max(1, critDealt + bonus);
  const hp = (doc.bossHp || {})[boss.id] ?? boss.maxHp;
  const newHp = Math.max(0, hp - dealt);
  const beaten = newHp === 0;
  const victory = beaten ? victoryReward(boss.week) : { xp: 0, mana: 0 };
  const xp = castXpFor(doc) + victory.xp;
  doc.mana = Math.max(0, doc.mana - cost);
  const rallyMana = telegraph.kind === 'rally' ? 1 : 0;
  const manaRefunded = Math.min(
    (firstCastToday ? stats.mana : 0) + rallyMana,
    10 - doc.mana,
  );
  doc.mana = Math.min(10, doc.mana + manaRefunded + victory.mana);
  doc.bossHp = { ...(doc.bossHp || {}), [boss.id]: newHp };
  doc.bossCastsToday = doc.bossCastsDay === today ? (doc.bossCastsToday || 0) + 1 : 1;
  doc.bossCastsDay = today;
  doc.spellLastCastDay = { ...(doc.spellLastCastDay || {}), [spell.id]: today };
  // Combo: an unblocked heavy restarts the counter AFTER this cast
  // still counted; every other cast extends or holds the streak.
  const combo = comboReset ? 1 : preview.combo;
  doc.combatComboCount = combo;
  doc.combatComboDay = today;
  doc.combatComboBest = Math.max(doc.combatComboBest || 0, preview.combo, combo);
  if (firstCastToday) doc.combatAssistDay = today;
  doc.xp += xp;
  return {
    dealt, newHp, beaten, xp, castsLeft: castsLeftToday(doc),
    crit, weaponPower: stats.power, weaponName: stats.name, manaRefunded,
    telegraph, braced, blockedHeavy, comboReset,
    combo, comboBest: doc.combatComboBest, bonus, bonusLines,
    companionName: preview.companionName,
    victoryXp: victory.xp, victoryMana: victory.mana,
  };
}

/** Spells this profile has unlocked, by class, level, badge, boss
 * wins, and phase. */
export function spellsForDoc(doc: ProfileDoc): Spell[] {
  return unlockedSpells(spellContextForDoc(doc));
}

/** Equipped loadout spells, in equip order. Normalize guarantees
 * this is never empty for a guardian; the fallback covers a doc
 * built by hand in a test. */
export function equippedSpellsForDoc(doc: ProfileDoc): Spell[] {
  const ids = sanitizeLoadout(doc.guardian?.equippedSpellIds, spellContextForDoc(doc));
  return ids.map((id) => SPELLS.find((s) => s.id === id)).filter((s): s is Spell => !!s);
}

export function hasFullAccess(doc: ProfileDoc): boolean {
  if (doc.betaRedeemed) return true;
  if (doc.trialStartedAt) {
    const start = new Date(doc.trialStartedAt).getTime();
    return Date.now() - start < 14 * 24 * 60 * 60 * 1000;
  }
  return false;
}

export function trialEndsAt(doc: ProfileDoc): string | null {
  if (!doc.trialStartedAt) return null;
  return new Date(new Date(doc.trialStartedAt).getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();
}

// --- local persistence ---
const KEY = 'active-life-quest-profile-v1';
const AUTH_KEY = 'active-life-quest-auth-v1';

// Onboarding draft repair (Dec 20, 2026 audit): the draft lives in
// localStorage under its own key (written by Onboarding.tsx), and a
// corrupt field there (why or reminderPhone saved as a number, a
// bogus checkinFrequency seeding the live-call pick) crashed Step 2
// on every visit until storage was cleared by hand. loadLocal runs
// before any screen mounts, so repair the stored drafts here:
// wrong-typed fields are dropped (onboarding already falls back for
// missing fields), a draft that is not a plain object is removed,
// and every valid pick is left exactly as saved.
const ONBOARDING_DRAFT_PREFIX = 'active-life-quest-onboarding-draft-v1:';
function repairOnboardingDrafts() {
  try {
    const stringFields = ['name', 'classId', 'color', 'gem', 'look', 'hair', 'hairColor', 'build', 'skinColor', 'bodyColor', 'armColor', 'legColor', 'capeColor', 'goal', 'why', 'reminderPhone'];
    const boolFields = ['cape', 'skippedLook', 'goalTouched', 'reminderEmailOk', 'reminderTextOk'];
    const frequencies = ['daily', '1x-month', '2x-month', '3x-month', '4x-month'];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(ONBOARDING_DRAFT_PREFIX)) continue;
      let parsed: unknown = null;
      try { parsed = JSON.parse(localStorage.getItem(key) || ''); } catch { parsed = null; }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        localStorage.removeItem(key);
        i -= 1;
        continue;
      }
      const draft = parsed as Record<string, unknown>;
      let changed = false;
      for (const f of stringFields) {
        if (f in draft && typeof draft[f] !== 'string') { delete draft[f]; changed = true; }
      }
      for (const f of boolFields) {
        if (f in draft && typeof draft[f] !== 'boolean') { delete draft[f]; changed = true; }
      }
      if ('step' in draft && draft.step !== 1 && draft.step !== 2) { delete draft.step; changed = true; }
      if ('checkinMode' in draft && draft.checkinMode !== 'text' && draft.checkinMode !== 'live-call') { delete draft.checkinMode; changed = true; }
      if ('checkinFrequency' in draft && !frequencies.includes(draft.checkinFrequency as string)) { delete draft.checkinFrequency; changed = true; }
      if ('equipment' in draft) {
        const clean = Array.isArray(draft.equipment)
          ? draft.equipment.filter((e) => typeof e === 'string')
          : null;
        if (!clean || clean.length !== (draft.equipment as unknown[]).length) {
          if (clean) draft.equipment = clean; else delete draft.equipment;
          changed = true;
        }
      }
      if (changed) localStorage.setItem(key, JSON.stringify(draft));
    }
  } catch {
    /* storage unavailable: onboarding still works this visit */
  }
}

export function loadLocal(): ProfileDoc | null {
  repairOnboardingDrafts();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ProfileDoc;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveLocal(doc: ProfileDoc) {
  try {
    localStorage.setItem(KEY, JSON.stringify(doc));
  } catch {
    /* storage full or unavailable */
  }
}

export function clearLocal() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(AUTH_KEY);
  } catch {
    /* ignore */
  }
}

export function loadLocalAuth(): { email: string; displayName: string } | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    return raw ? (JSON.parse(raw) as { email: string; displayName: string }) : null;
  } catch {
    return null;
  }
}

export function saveLocalAuth(auth: { email: string; displayName: string }) {
  try {
    localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
  } catch {
    /* ignore */
  }
}

export type { AssessmentResult, FindingId, GoalType, PainReport, RetestEntry };
