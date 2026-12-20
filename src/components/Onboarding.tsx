import { useEffect, useRef, useState } from 'react';
import type { Ctx } from '../App';
import { CLASS_GOOD_FOR, CLASS_SUGGESTED_GOALS, CLASSES, EQUIPMENT_NOTES, EQUIPMENT_OPTIONS, GOAL_TYPES, SPELLS } from '../lib/data';
import { checkinFrequenciesForMode, normalizeCheckinFrequency } from '../lib/store';
import type { ClassId } from '../lib/types';
import GuardianAvatar from './GuardianAvatar';
import {
  BUILD_OPTIONS,
  CLASS_DEFAULT_COLORS,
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
  hairForLook,
} from '../lib/guardianOptions';

const COLORS = [...GUARDIAN_COLORS];
const GEMS = [...GUARDIAN_GEMS];

type CheckinFrequency = 'daily' | '1x-month' | '2x-month' | '3x-month' | '4x-month';

// Picks save on this device as they are made, keyed to the signed-in
// email. Leaving, refreshing, or tapping another tab used to throw
// every pick away. The draft clears once the save lands.
interface OnboardingDraft {
  step: number;
  name: string;
  classId: ClassId;
  color: string;
  gem: string;
  cape: boolean;
  look: 'Female' | 'Male';
  hair: string;
  hairColor: string;
  build: 'Slim' | 'Athletic' | 'Strong';
  skinColor: string;
  bodyColor: string;
  armColor: string;
  legColor: string;
  capeColor: string;
  skippedLook: boolean;
  goal: string;
  goalTouched: boolean;
  why: string;
  equipment: string[];
  checkinMode: 'text' | 'live-call';
  checkinFrequency: CheckinFrequency;
  reminderPhone: string;
  reminderEmailOk: boolean;
  reminderTextOk: boolean;
  // Skip snapshot, persisted too: refresh on Step 2 used to keep
  // the "You skipped" notice but lose Undo skip.
  preSkip?: Partial<OnboardingDraft> | null;
  preSkipHair?: Record<'Female' | 'Male', string> | null;
  // Per-look hair, the live-call frequency while text is picked,
  // and whether part colors are open: all used to reset on refresh.
  hairByLook?: Record<'Female' | 'Male', string> | null;
  liveFrequency?: CheckinFrequency;
  showPartColors?: boolean;
}

function draftKey(email: string): string {
  return `active-life-quest-onboarding-draft-v1:${encodeURIComponent((email || 'local').toLowerCase())}`;
}

function loadDraft(email: string): Partial<OnboardingDraft> | null {
  try {
    const raw = localStorage.getItem(draftKey(email));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OnboardingDraft>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

// "Bodyweight only" and a list of gear cannot both be true. Picking
// gear unpicks Bodyweight only, and picking Bodyweight only clears
// the gear, so Derek never sees a contradictory list.
function toggleEquipment(prev: string[], item: string): string[] {
  if (prev.includes(item)) return prev.filter((x) => x !== item);
  if (item === 'Bodyweight only') return ['Bodyweight only'];
  return [...prev.filter((x) => x !== 'Bodyweight only'), item];
}

const SELECTED = { background: '#124571', color: '#fff' } as const;
const CLAMP2 = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' } as const;
const CLAMP1 = { display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' } as const;
// Male "Long" is long hair with a beard; say so, like Short + beard.
function hairLabel(look: string, hair: string): string {
  return look === 'Male' && hair === 'Long' ? 'Long + beard' : HAIR_LABELS[hair] || hair;
}
function Swatch({ hex }: { hex: string }) {
  return <span aria-hidden style={{ display: 'inline-block', width: 14, height: 14, borderRadius: '50%', background: hex, marginRight: 6, verticalAlign: 'middle', border: '1px solid #5b6b7a' }} />;
}

export default function Onboarding({ ctx }: { ctx: Ctx }) {
  const { doc, update, go } = ctx;
  const [draft] = useState<Partial<OnboardingDraft> | null>(() => loadDraft(doc.email));
  const pick = <T extends string>(list: readonly T[], v: unknown, fallback: T): T =>
    (typeof v === 'string' && (list as readonly string[]).includes(v) ? v as T : fallback);
  const initLook: 'Female' | 'Male' = draft?.look === 'Male' ? 'Male' : 'Female';
  const initClass: ClassId = pick(CLASSES.map((c) => c.id), draft?.classId, 'Guardian');
  const initPalette = CLASS_DEFAULT_COLORS[initClass];
  const initBody = pick(COLORS, draft?.bodyColor, initPalette.body as typeof COLORS[number]);
  const initArm = pick(COLORS, draft?.armColor, initPalette.arm as typeof COLORS[number]);
  const initLeg = pick(COLORS, draft?.legColor, initPalette.leg as typeof COLORS[number]);
  const initCapeColor = pick(COLORS, draft?.capeColor, initPalette.cape as typeof COLORS[number]);
  // Overall color tracks body/arms/legs; the cape is an accent
  // (Crimson on the default Guardian) and does not make it Mixed.
  const initParts = [initBody, initArm, initLeg];
  const [step, setStep] = useState(draft?.step === 2 ? 2 : 1);
  const [name, setName] = useState(typeof draft?.name === 'string' ? draft.name.slice(0, 40) : '');
  const [classId, setClassId] = useState<ClassId>(initClass);
  // Overall color is '' (Mixed) whenever the part colors differ, so
  // the select never claims one color while the parts show another.
  const [color, setColor] = useState<string>(
    initParts.every((v) => v === initParts[0]) ? initParts[0] : '',
  );
  const [gem, setGem] = useState<string>(pick(GEMS, draft?.gem, 'Sapphire'));
  const [cape, setCape] = useState(typeof draft?.cape === 'boolean' ? draft.cape : true);
  const [look, setLook] = useState<'Female' | 'Male'>(initLook);
  const [hair, setHair] = useState(hairForLook(initLook, draft?.hair));
  const [hairColor, setHairColor] = useState<string>(pick(HAIR_COLORS, draft?.hairColor, 'Brown'));
  // Remember the hair picked for each look, so toggling Female/Male
  // and back does not throw the first pick away.
  const [hairByLook, setHairByLook] = useState<Record<'Female' | 'Male', string>>({
    Female: hairForLook('Female', draft?.hairByLook?.Female ?? (initLook === 'Female' ? draft?.hair : undefined)),
    Male: hairForLook('Male', draft?.hairByLook?.Male ?? (initLook === 'Male' ? draft?.hair : undefined)),
  });
  const [build, setBuild] = useState<'Slim' | 'Athletic' | 'Strong'>(pick(BUILD_OPTIONS, draft?.build, 'Athletic'));
  const [skinColor, setSkinColor] = useState<string>(pick(SKIN_TONES, draft?.skinColor, 'Light'));
  const [bodyColor, setBodyColor] = useState<string>(initBody);
  const [armColor, setArmColor] = useState<string>(initArm);
  const [legColor, setLegColor] = useState<string>(initLeg);
  const [capeColor, setCapeColor] = useState<string>(initCapeColor);
  // A restored mixed-part draft opens its parts; a different cape
  // alone is just the class accent and stays folded.
  const [showPartColors, setShowPartColors] = useState(
    typeof draft?.showPartColors === 'boolean' ? draft.showPartColors : initArm !== initBody || initLeg !== initBody,
  );
  const [skippedLook, setSkippedLook] = useState(Boolean(draft?.skippedLook));
  const [confirmSkip, setConfirmSkip] = useState(false);
  // The skip button sits at the top and the bottom of Step 1, so a
  // hurried beginner does not scroll the whole look picker to find
  // it. The confirm opens next to the button that was tapped.
  const [skipFrom, setSkipFrom] = useState<'top' | 'bottom'>('bottom');
  // Snapshot of the picks a skip replaced, so Skip can be undone.
  const [preSkip, setPreSkip] = useState<Partial<OnboardingDraft> | null>(
    draft?.preSkip && typeof draft.preSkip === 'object' && !Array.isArray(draft.preSkip) ? draft.preSkip : null,
  );
  const [preSkipHair, setPreSkipHair] = useState<Record<'Female' | 'Male', string> | null>(
    draft?.preSkipHair && typeof draft.preSkipHair.Female === 'string' && typeof draft.preSkipHair.Male === 'string'
      ? draft.preSkipHair : null,
  );
  const [nameError, setNameError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const phoneRef = useRef<HTMLInputElement | null>(null);
  const whyRef = useRef<HTMLTextAreaElement | null>(null);
  const equipmentRef = useRef<HTMLDivElement | null>(null);
  const topRef = useRef<HTMLDivElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const prevStep = useRef(step);

  const [goal, setGoal] = useState(
    draft?.goal && GOAL_TYPES.some((g) => g.id === draft.goal)
      ? draft.goal
      : CLASS_SUGGESTED_GOALS[classId]?.[0] || 'weight-loss',
  );
  const [goalTouched, setGoalTouched] = useState(Boolean(draft?.goalTouched));
  const [why, setWhy] = useState(typeof draft?.why === 'string' ? draft.why.slice(0, 300) : '');
  // Start honest: bodyweight only. Dumbbells used to come pre-picked,
  // so a beginner with no dumbbells got dumbbell moves in the plan.
  const [equipment, setEquipment] = useState<string[]>(
    Array.isArray(draft?.equipment) ? draft.equipment.filter((e) => EQUIPMENT_OPTIONS.includes(e))
      : doc.equipment && doc.equipment.length > 0 ? doc.equipment.filter((e) => EQUIPMENT_OPTIONS.includes(e))
        : ['Bodyweight only'],
  );
  const initCheckinMode: 'text' | 'live-call' = draft?.checkinMode === 'live-call' ? 'live-call' : 'text';
  const [checkinMode, setCheckinMode] = useState<'text' | 'live-call'>(initCheckinMode);
  // Normalize against the mode: a corrupt draft frequency used to
  // render Step 2 with nothing pressed and save the bogus value.
  const [checkinFrequency, setCheckinFrequency] = useState<CheckinFrequency>(
    normalizeCheckinFrequency(initCheckinMode, typeof draft?.checkinFrequency === 'string' ? draft.checkinFrequency : undefined),
  );
  // Remember the live-call pick across a toggle to text and back.
  const [liveFrequency, setLiveFrequency] = useState<CheckinFrequency>(
    normalizeCheckinFrequency('live-call', typeof draft?.liveFrequency === 'string' ? draft.liveFrequency
      : typeof draft?.checkinFrequency === 'string' ? draft.checkinFrequency : undefined),
  );
  const [reminderPhone, setReminderPhone] = useState(typeof draft?.reminderPhone === 'string' ? draft.reminderPhone.slice(0, 30) : '');
  const [reminderEmailOk, setReminderEmailOk] = useState(Boolean(draft?.reminderEmailOk));
  const [reminderTextOk, setReminderTextOk] = useState(Boolean(draft?.reminderTextOk));

  // Step changes land at the top of the new step. Next and Back sit
  // at the bottom, so without this the new step opened mid-scroll
  // and the first question was easy to miss.
  useEffect(() => {
    if (prevStep.current !== step) {
      prevStep.current = step;
      topRef.current?.scrollIntoView({ block: 'start' });
    }
  }, [step]);

  // Focused pickers scroll clear of the sticky preview however tall
  // it is (long name, Large text); the CSS margin is a fixed guess.
  useEffect(() => {
    const bar = previewRef.current;
    const card = topRef.current;
    if (!bar || !card) return;
    const stamp = () => {
      // Include the safe-area inset the bar sticks below, or a
      // focused picker lands underneath it on a notched iPhone.
      const margin = `calc(${bar.offsetHeight + 12}px + env(safe-area-inset-top))`;
      card.querySelectorAll('button, input, select, textarea, summary').forEach((el) => {
        (el as HTMLElement).style.scrollMarginTop = margin;
      });
    };
    stamp();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(stamp);
    ro.observe(bar);
    return () => ro.disconnect();
  });

  useEffect(() => {
    if (savingRef.current) return;
    const next: OnboardingDraft = {
      step, name, classId, color, gem, cape, look, hair, hairColor, build, skinColor,
      bodyColor, armColor, legColor, capeColor, skippedLook, goal, goalTouched,
      why, equipment, checkinMode, checkinFrequency, reminderPhone,
      reminderEmailOk, reminderTextOk, preSkip, preSkipHair,
      hairByLook, liveFrequency, showPartColors,
    };
    try {
      localStorage.setItem(draftKey(doc.email), JSON.stringify(next));
    } catch {
      /* storage full or unavailable: the form still works this visit */
    }
  }, [doc.email, step, name, classId, color, gem, cape, look, hair, hairColor, build, skinColor, bodyColor, armColor, legColor, capeColor, skippedLook, goal, goalTouched, why, equipment, checkinMode, checkinFrequency, reminderPhone, reminderEmailOk, reminderTextOk, preSkip, preSkipHair, hairByLook, liveFrequency, showPartColors]);

  const pickClass = (id: ClassId) => {
    const cur = CLASS_DEFAULT_COLORS[classId];
    const untouched = bodyColor === cur.body && armColor === cur.arm && legColor === cur.leg && capeColor === cur.cape;
    setClassId(id);
    if (untouched) {
      const next = CLASS_DEFAULT_COLORS[id];
      // Overall color is Mixed ('') when parts differ (Ranger legs),
      // so the select never claims one color the parts do not show.
      const parts = [next.body, next.arm, next.leg];
      setColor(parts.every((v) => v === parts[0]) ? parts[0] : '');
      setBodyColor(next.body); setArmColor(next.arm); setLegColor(next.leg); setCapeColor(next.cape);
    }
    // Suggest the new class goal only until the client picks a goal
    // themselves. Going Back and tapping Next used to reset a goal
    // they had already chosen.
    if (!goalTouched) setGoal(CLASS_SUGGESTED_GOALS[id]?.[0] || 'weight-loss');
  };
  const setOverallColor = (c: string) => {
    // Body, arms, legs only. The cape + tabard keep their accent
    // color, so the overall check never hides a cape reset.
    setColor(c);
    setBodyColor(c);
    setArmColor(c);
    setLegColor(c);
  };
  const setPartColor = (label: string, value: string) => {
    const next = { Body: bodyColor, Arms: armColor, Legs: legColor, Cape: capeColor, [label]: value };
    setBodyColor(next.Body); setArmColor(next.Arms); setLegColor(next.Legs); setCapeColor(next.Cape);
    const vals = [next.Body, next.Arms, next.Legs];
    setColor(vals.every((v) => v === vals[0]) ? vals[0] : '');
  };

  const lookTouched =
    name.trim() !== '' || classId !== 'Guardian' || color !== 'Navy' || gem !== 'Sapphire'
    || !cape || look !== 'Female' || hair !== 'Long' || hairColor !== 'Brown' || build !== 'Athletic'
    || skinColor !== 'Light' || bodyColor !== 'Navy' || armColor !== 'Navy'
    || legColor !== 'Navy' || capeColor !== 'Crimson';

  function doSkip() {
    setPreSkip({
      name, classId, color, gem, cape, look, hair, hairColor, build, skinColor,
      bodyColor, armColor, legColor, capeColor,
    });
    setPreSkipHair(hairByLook);
    setConfirmSkip(false);
    setSkippedLook(true);
    setName('Brave Beginner');
    setClassId('Guardian');
    setColor('Navy'); setBodyColor('Navy'); setArmColor('Navy'); setLegColor('Navy'); setCapeColor('Crimson');
    setGem('Sapphire'); setCape(true); setLook('Female'); setHair('Long'); setHairColor('Brown'); setBuild('Athletic'); setSkinColor('Light');
    setHairByLook({ Female: DEFAULT_HAIR.Female, Male: DEFAULT_HAIR.Male });
    if (!goalTouched) setGoal(CLASS_SUGGESTED_GOALS.Guardian?.[0] || 'weight-loss');
    setStep(2);
  }

  function undoSkip() {
    if (!preSkip) return;
    setName(typeof preSkip.name === 'string' ? preSkip.name.slice(0, 40) : '');
    setClassId(pick(CLASSES.map((c) => c.id), preSkip.classId, 'Guardian'));
    setGem(pick(GEMS, preSkip.gem, 'Sapphire'));
    setCape(typeof preSkip.cape === 'boolean' ? preSkip.cape : true);
    setLook(preSkip.look === 'Male' ? 'Male' : 'Female');
    setHair(hairForLook(preSkip.look === 'Male' ? 'Male' : 'Female', preSkip.hair));
    setHairColor(pick(HAIR_COLORS, preSkip.hairColor, 'Brown'));
    if (preSkipHair) {
      setHairByLook({
        Female: hairForLook('Female', preSkipHair.Female),
        Male: hairForLook('Male', preSkipHair.Male),
      });
    }
    setPreSkipHair(null);
    setBuild(pick(BUILD_OPTIONS, preSkip.build, 'Athletic'));
    setSkinColor(pick(SKIN_TONES, preSkip.skinColor, 'Light'));
    setBodyColor(pick(COLORS, preSkip.bodyColor, 'Navy'));
    setArmColor(pick(COLORS, preSkip.armColor, 'Navy'));
    setLegColor(pick(COLORS, preSkip.legColor, 'Navy'));
    setCapeColor(pick(COLORS, preSkip.capeColor, 'Crimson'));
    {
      // Overall from the validated parts, never the raw snapshot:
      // three equal bogus strings used to set a bogus overall color
      // with no checkmark anywhere.
      const parts = [pick(COLORS, preSkip.bodyColor, 'Navy'), pick(COLORS, preSkip.armColor, 'Navy'), pick(COLORS, preSkip.legColor, 'Navy')];
      setColor(parts.every((v) => v === parts[0]) ? parts[0] : '');
    }
    setSkippedLook(false);
    setPreSkip(null);
    setStep(1);
  }

  function nextFromLook() {
    const clean = name.trim();
    if (!clean) {
      setNameError('Your guardian needs a name first. Type one in the Guardian name box above, or tap "Skip the look for now" on this screen and start as Brave Beginner.');
      nameRef.current?.focus();
      nameRef.current?.scrollIntoView({ block: 'center' });
      return;
    }
    if (!/[a-z0-9]/i.test(clean)) {
      setNameError('That name is only symbols. Use at least one letter or number, for example Brave Beginner.');
      nameRef.current?.focus();
      return;
    }
    setNameError('');
    setSkippedLook(false);
    setStep(2);
  }

  function saveAndGo() {
    if (savingRef.current) return;
    if (equipment.length === 0) {
      setSaveError('Pick at least one equipment option above. If you have no gear, pick "Bodyweight only". Derek builds your workouts around what you pick here.');
      equipmentRef.current?.scrollIntoView({ block: 'start' });
      return;
    }
    if (goal === 'own-words' && !why.trim()) {
      setSaveError('You picked "Something else, in my own words" for your goal, but the words box is empty. Type your goal in "Why does it matter to you?" above, or pick a different goal. Derek builds your plan around this.');
      whyRef.current?.focus();
      whyRef.current?.scrollIntoView({ block: 'center' });
      return;
    }
    const phone = reminderPhone.trim();
    if (phone) {
      const digits = phone.replace(/\D/g, '');
      if (!/^[+()\-.\s\d]+$/.test(phone) || digits.length < 7 || digits.length > 15) {
        setSaveError('That phone number does not look complete. Check it and fix it, or clear the box to skip phone reminders. Nothing is saved yet.');
        phoneRef.current?.focus();
        return;
      }
    }
    setSaveError('');
    // One save only: a double tap used to add the 20 XP twice.
    savingRef.current = true;
    setSaving(true);
    try {
      localStorage.removeItem(draftKey(doc.email));
    } catch {
      /* ignore */
    }
    update((d) => {
      d.guardian = { name: name.trim() || 'Brave Beginner', classId, color: color || bodyColor, gem, cape, look, hair, hairColor, build, skinColor, bodyColor, armColor, legColor, capeColor };
      d.guardianPicked = true;
      d.tutorialDone = true;
      d.equipment = equipment;
      d.checkinMode = checkinMode;
      d.checkinFrequency = normalizeCheckinFrequency(checkinMode, checkinFrequency);
      d.reminderPhone = phone;
      d.reminderEmailOk = reminderEmailOk;
      d.reminderTextOk = phone ? reminderTextOk : false;
      // Email reminders use the account email unless a different one
      // is already saved. This used to require a phone number too, so
      // email-only opt-ins saved as on with no address on file, and
      // the Settings switch then sat checked and disabled.
      if (reminderEmailOk && !(d.reminderEmail || '').trim() && (d.email || '').trim()) d.reminderEmail = d.email.trim();
      const gt = GOAL_TYPES.find((g) => g.id === goal);
      d.goals = [{ type: goal as never, label: gt?.label || 'My goal', why: why.trim(), started: new Date().toISOString() }];
      d.mainGoal = gt?.label || '';
      d.xp += 20;
    });
    // Land on the assessment itself, opened. Plain go('train') left
    // people at the top of Train with the assessment collapsed at
    // the bottom, under the workouts.
    go('train', undefined, 'assessment-retests');
  }

  const renderSkip = (where: 'top' | 'bottom') => (
    <div style={{ margin: '10px 0' }}>
      <p className="small muted" style={{ margin: '0 0 8px' }}>
        In a hurry? Skip the look and start as Brave Beginner, a Guardian with the standard look. You can customize later in Gear. You will still pick your goal and equipment next, so Derek can build the right plan.
      </p>
      {!(confirmSkip && skipFrom === where) && (
        <button onClick={() => { setSkipFrom(where); if (lookTouched) setConfirmSkip(true); else doSkip(); }}>Skip the look for now</button>
      )}
      {confirmSkip && skipFrom === where && (
        <div className="notice" role="alert">
          <p><strong>Skip your picks?</strong> You have changed the look on this screen. Skipping clears those picks and starts you as Brave Beginner with the standard look. You can undo the skip on the next screen.</p>
          <div className="row">
            <button className="primary" onClick={doSkip} style={{ flex: '1 1 180px' }}>Yes, skip my picks</button>
            <button onClick={() => setConfirmSkip(false)} style={{ flex: '1 1 180px' }}>Keep my picks</button>
          </div>
        </div>
      )}
    </div>
  );

  if (step === 1) {
    return (
      <div className="card" ref={topRef}>
        <p className="small muted" style={{ margin: '0 0 4px' }}>Step 1 of 2: Your guardian</p>
        <h2>Pick your guardian</h2>
        <ol className="how-steps">
          <li>Pick your guardian look, or skip it and customize later in Gear.</li>
          <li>Pick your goal and equipment.</li>
          <li>Do the assessment. Plan on 30 to 45 minutes.</li>
          <li>Derek reviews every assessment himself before your workouts unlock.</li>
          <li>After Derek approves it, find your next step on Today and start your first workout.</li>
        </ol>
        <p className="small muted">Nothing here is a test you can fail. The assessment finds where to start, so the plan fits you. Your picks save on this device as you go, so you can leave and come back.</p>
        <p>Your guardian is your character in the game. They walk the journey with you. Pick a class, then give them a name. You can customize later in Gear, so this does not have to be perfect. You can change class later in Gear too: your spells (your game moves) and workout focus change, and your progress stays.</p>
        {renderSkip('top')}
        <div className="guardian-sticky-preview" ref={previewRef} style={{ marginTop: 0 }}>
          <GuardianAvatar guardian={{ name: name.trim() || 'Your guardian', classId, color: color || bodyColor, gem, cape, look, hair, hairColor, build, skinColor, bodyColor, armColor, legColor, capeColor }} backItemAllowed={false} level={1} size="compact" label={`${name.trim() || 'Your guardian'} the ${classId} · Level 1`} />
          <div className="guardian-preview-text">
            <strong style={CLAMP2}>{name.trim() || 'Your guardian'} the {classId}</strong>
            <p className="small muted" style={{ margin: '2px 0 0', ...CLAMP1 }}>Level 1 · {look} · {hairLabel(look, hair)}</p>
          </div>
        </div>
        {CLASSES.map((c) => (
          <div key={c.id} className="card" style={{ margin: '8px 0', ...(classId === c.id ? { borderColor: '#124571', borderWidth: 2 } : {}) }}>
            <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', margin: 0 }}>
              <input type="radio" name="class" checked={classId === c.id} onChange={() => pickClass(c.id)} style={{ marginTop: 2 }} />
              <span aria-hidden style={{ flex: 'none' }}>
                <GuardianAvatar
                  guardian={{ name: c.name, classId: c.id, color: CLASS_DEFAULT_COLORS[c.id].body, gem, cape: true, look, hair, hairColor, build, skinColor, bodyColor: CLASS_DEFAULT_COLORS[c.id].body, armColor: CLASS_DEFAULT_COLORS[c.id].arm, legColor: CLASS_DEFAULT_COLORS[c.id].leg, capeColor: CLASS_DEFAULT_COLORS[c.id].cape }}
                  backItemAllowed={false} level={1} size="small" label={`${c.name} class preview`}
                />
              </span>
              <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <strong>{c.name}</strong>{classId === c.id ? ' ✓ picked' : ''}: {c.description}
                <br /><span className="small">{CLASS_GOOD_FOR[c.id] || ''}</span>
                <br /><span className="small muted">Starting game moves: {c.spells.map((id) => SPELLS.find((sp) => sp.id === id)?.name || id).join(' and ')}</span>
              </span>
            </label>
          </div>
        ))}
        <label htmlFor="g-name">Guardian name</label>
        <input
          id="g-name"
          ref={nameRef}
          value={name}
          onChange={(e) => { setName(e.target.value); setNameError(''); }}
          placeholder="e.g. Brave Beginner"
          maxLength={40}
          autoComplete="off"
        />
        <p className="small muted">{name.length} of 40 characters. This is your character's name, not yours. It can be anything you like. One warning: if you turn on the community board later, your guardian name is public there, so do not use your real full name if you want to stay anonymous. Your real name, email, weight, and photos are never on that board.</p>
        <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Guardian look</p>
        <div className="row" role="group" aria-label="Guardian look">
          {(['Female', 'Male'] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={look === l}
              onClick={() => { setLook(l); setHair(hairByLook[l]); }}
              style={{ flex: '1 1 120px', ...(look === l ? SELECTED : {}) }}
            >
              {look === l ? '✓ ' : ''}{l}
            </button>
          ))}
        </div>
        <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Hair style</p>
        <div className="row" role="group" aria-label="Hair style">
          {HAIR_OPTIONS[look].map((h) => (
            <button
              key={h}
              type="button"
              aria-pressed={hair === h}
              onClick={() => { setHair(h); setHairByLook((prev) => ({ ...prev, [look]: h })); }}
              style={hair === h ? SELECTED : {}}
            >
              {hair === h ? '✓ ' : ''}{hairLabel(look, h)}
            </button>
          ))}
        </div>
        <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Hair color</p>
        <div className="row" role="group" aria-label="Hair color">
          {HAIR_COLORS.map((hc) => (
            <button
              key={hc}
              type="button"
              onClick={() => setHairColor(hc)}
              style={hairColor === hc ? { ...SELECTED, borderColor: '#c9a227', borderWidth: 2 } : {}}
              aria-pressed={hairColor === hc}
            >
              <span aria-hidden style={{ display: 'inline-block', width: 14, height: 14, borderRadius: '50%', background: HAIR_COLOR_HEX[hc][0], marginRight: 6, verticalAlign: 'middle', border: '1px solid #5b6b7a' }} />
              {hairColor === hc ? '✓ ' : ''}{hc}
            </button>
          ))}
        </div>
        <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Skin color</p>
        <div className="row" role="group" aria-label="Skin color">
          {SKIN_TONES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSkinColor(s)}
              style={skinColor === s ? { ...SELECTED, borderColor: '#c9a227', borderWidth: 2 } : {}}
              aria-pressed={skinColor === s}
            >
              <span aria-hidden style={{ display: 'inline-block', width: 14, height: 14, borderRadius: '50%', background: SKIN_HEX[s], marginRight: 6, verticalAlign: 'middle', border: '1px solid #5b6b7a' }} />
              {skinColor === s ? '✓ ' : ''}{s}
            </button>
          ))}
        </div>
        <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Build</p>
        <div className="row" role="group" aria-label="Build">
          {BUILD_OPTIONS.map((b) => (
            <button key={b} type="button" aria-pressed={build === b} onClick={() => setBuild(b)} style={{ flex: '1 1 100px', ...(build === b ? SELECTED : {}) }}>
              {build === b ? '✓ ' : ''}{b}
            </button>
          ))}
        </div>
        <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Overall color</p>
        <div className="row" role="group" aria-label="Overall color">
          {COLORS.map((c) => (
            <button key={c} type="button" aria-pressed={color === c} onClick={() => setOverallColor(c)}
              style={color === c ? { ...SELECTED, borderColor: '#c9a227', borderWidth: 2 } : {}}>
              <Swatch hex={COLOR_HEX[c]} />{color === c ? '✓ ' : ''}{c}
            </button>
          ))}
        </div>
        <p className="small muted">{color === ''
          ? `Your body, arms, and legs use different colors, so no overall color is picked. Tapping one sets those three; your cape and tabard keep their own color (${capeColor}).`
          : `Overall color sets the body, arms, and legs. Your cape and tabard keep their own color (${capeColor}); change that under colors by part.`}</p>
        <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Gem color</p>
        <div className="row" role="group" aria-label="Gem color">
          {GEMS.map((g) => (
            <button key={g} type="button" aria-pressed={gem === g} onClick={() => setGem(g)}
              style={gem === g ? { ...SELECTED, borderColor: '#c9a227', borderWidth: 2 } : {}}>
              <Swatch hex={GEM_HEX[g]} />{gem === g ? '✓ ' : ''}{g}
            </button>
          ))}
        </div>
        <label style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 48 }}>
          <input type="checkbox" checked={cape} onChange={(e) => setCape(e.target.checked)} /> Wear a cape
        </label>
        <button type="button" onClick={() => setShowPartColors((v) => !v)} aria-expanded={showPartColors}>
          {showPartColors ? 'Hide colors by part' : 'Customize colors by part'}
        </button>
        {showPartColors && (
          <>
            <h4 style={{ margin: '14px 0 4px' }}>Colors, by part</h4>
            <p className="small muted">Each part starts as your overall color. Change any part on its own, or tap Match all to set them back.</p>
            {([
              ['Body', 'Body', bodyColor],
              ['Arms', 'Arms', armColor],
              ['Legs', 'Legs', legColor],
              ['Cape', classId === 'Ranger' ? 'Cape + tabard + hood' : 'Cape + tabard', capeColor],
            ] as const).map(([key, label, value]) => (
              <div key={key}>
                <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>{label} color</p>
                <div className="row" role="group" aria-label={`${label} color`}>
                  {COLORS.map((c) => (
                    <button key={c} type="button" aria-pressed={value === c} onClick={() => setPartColor(key, c)}
                      style={value === c ? { ...SELECTED, borderColor: '#c9a227', borderWidth: 2 } : {}}>
                      <Swatch hex={COLOR_HEX[c]} />{value === c ? '✓ ' : ''}{c}
                    </button>
                  ))}
                </div>
                {key === 'Cape' && <p className="small muted">This color covers the cape, the tabard down the front{classId === 'Ranger' ? ', and the hood' : ''}.{!cape ? ' Your cape is off, so only the tabard' + (classId === 'Ranger' ? ' and hood show' : ' shows') + ' this color until you turn Wear a cape on above.' : ''}</p>}
              </div>
            ))}
            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" onClick={() => { setArmColor(bodyColor); setLegColor(bodyColor); setCapeColor(bodyColor); setColor(bodyColor); }}>
                Match all to Body color
              </button>
            </div>
          </>
        )}
        {nameError && <div className="error" role="alert">{nameError}</div>}
        <div className="row" style={{ marginTop: 12 }}>
          <button className="primary" onClick={nextFromLook} style={{ flex: '1 1 220px', minHeight: 56 }}>Next: my goal and equipment</button>
        </div>
        {!name.trim() && (
          <p className="small muted" style={{ marginTop: 8 }}>Type a guardian name above to use Next, or skip the look.</p>
        )}
        {renderSkip('bottom')}
      </div>
    );
  }

  const suggested = CLASS_SUGGESTED_GOALS[classId] || [];
  const suggestedGoals = [...GOAL_TYPES.filter((g) => suggested.includes(g.id)), ...GOAL_TYPES.filter((g) => !suggested.includes(g.id))];

  return (
    <div className="card" ref={topRef}>
      <p className="small muted" style={{ margin: '0 0 4px' }}>Step 2 of 2: Goal and equipment</p>
      <h2>Your goal and equipment</h2>
      {skippedLook && (
        <div className="notice">
          <p style={{ margin: '0 0 8px' }}>You skipped the guardian look, so you will start as Brave Beginner, a Guardian with the standard look. You can customize later in Gear. Your goal and equipment still matter, so pick those here.</p>
          {preSkip && (
            <button onClick={undoSkip}>Undo skip and get my picks back</button>
          )}
        </div>
      )}
      <p className="small">Good for your {classId}: {suggested.map((id) => GOAL_TYPES.find((g) => g.id === id)?.label).filter(Boolean).join(', ')}. These are listed first below. You can still pick any goal.</p>
      <label htmlFor="g-goal">What is your main goal?</label>
      <select
        id="g-goal"
        value={goal}
        onChange={(e) => { setGoal(e.target.value); setGoalTouched(true); }}
      >
        {suggestedGoals.map((g) => (
          <option key={g.id} value={g.id}>
            {suggested.includes(g.id) ? `${g.label} (suggested for your class)` : g.label}
          </option>
        ))}
      </select>
      <label htmlFor="g-why">Why does it matter to you?{goal === 'own-words' ? ' (type your goal here)' : ' (optional)'}</label>
      <textarea id="g-why" ref={whyRef} rows={2} value={why} onChange={(e) => { setWhy(e.target.value); setSaveError(''); }} placeholder="In your own words" maxLength={300} />
      {why.length > 240 && <p className="small muted">{why.length} of 300 characters. The box stops at 300, so keep the last part short.</p>}
      <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>How do you want to check in with Derek?</p>
      <div className="row" role="group" aria-label="Check-in type">
        {([['text', 'Text check-in in the app'], ['live-call', 'Live video call with Derek']] as const).map(([v, label]) => (
          <button
            key={v}
            type="button"
            aria-pressed={checkinMode === v}
            onClick={() => {
              setCheckinMode(v);
              setCheckinFrequency(v === 'live-call' ? liveFrequency : normalizeCheckinFrequency(v, checkinFrequency));
            }}
            style={{ flex: '1 1 200px', ...(checkinMode === v ? SELECTED : {}) }}
          >
            {checkinMode === v ? '✓ ' : ''}{label}
          </button>
        ))}
      </div>
      {checkinMode === 'text' ? (
        <p className="small muted">Daily only. You check in inside the app every day. No call.</p>
      ) : (
        <p className="small muted">Video calls are 30 minutes each, at most once a week. You request times in the app, Derek confirms the time and sends the call link, or you schedule it outside the app. The app itself does not do the video call, so you need a phone or computer that can open Derek's link.</p>
      )}
      <p className="small muted">You can change this later on Today.</p>
      {checkinMode === 'live-call' && (
        <>
          <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>How many video calls a month?</p>
          <div className="row" role="group" aria-label="Video calls a month">
            {checkinFrequenciesForMode(checkinMode).map(({ value: v, label }) => (
              <button
                key={v}
                type="button"
                aria-pressed={checkinFrequency === v}
                onClick={() => { setCheckinFrequency(v); setLiveFrequency(v); }}
                style={{ flex: '1 1 140px', ...(checkinFrequency === v ? SELECTED : {}) }}
              >
                {checkinFrequency === v ? '✓ ' : ''}{label}
              </button>
            ))}
          </div>
        </>
      )}
      <div ref={equipmentRef}>
        <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>What equipment do you have?</p>
        <p className="small muted">Pick everything you can use at home or at the gym. Derek builds your workouts around this list, so only pick gear you really have. No gear at all? Leave "Bodyweight only" picked.</p>
        <div className="equip-list">
          {EQUIP_LIST.map((e) => (
            <label key={e} style={{ minHeight: 52 }}>
              <input
                type="checkbox"
                checked={equipment.includes(e)}
                onChange={() => { setEquipment((prev) => toggleEquipment(prev, e)); setSaveError(''); }}
              />
              <span>
                <span className="equip-name">{e}</span>{' '}
                <span className="equip-note">{EQUIPMENT_NOTES[e] || ''}</span>
              </span>
            </label>
          ))}
        </div>
        {equipment.length === 0 ? (
          <div className="error" role="alert">
            <p style={{ margin: '0 0 8px' }}>Nothing is picked. Pick at least one option, or use this button if you have no gear.</p>
            <button onClick={() => { setEquipment(['Bodyweight only']); setSaveError(''); }}>I have no gear: Bodyweight only</button>
          </div>
        ) : (
          <p className="small muted">Picked: {equipment.join(', ')}.</p>
        )}
      </div>
      <h4 style={{ margin: '14px 0 4px' }}>Reminders (optional)</h4>
      <p className="small muted">Reminders are not turned on yet. Picking these only saves your choice for when Derek turns them on. No messages will be sent until then.</p>
      <label htmlFor="g-reminder-phone">Phone (optional, only for text reminders)</label>
      <input
        id="g-reminder-phone"
        ref={phoneRef}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        value={reminderPhone}
        onChange={(e) => { setReminderPhone(e.target.value); if (!e.target.value.trim()) setReminderTextOk(false); }}
        placeholder="e.g. 360-555-0123"
        maxLength={30}
      />
      <label style={{ display: 'flex', gap: 10, alignItems: 'center', margin: 0, minHeight: 48 }}>
        <input type="checkbox" checked={reminderEmailOk} onChange={(e) => setReminderEmailOk(e.target.checked)} />
        <span>Email me a reminder if I forget to log in or check in.</span>
      </label>
      <label style={{ display: 'flex', gap: 10, alignItems: 'center', margin: 0, minHeight: 48 }}>
        <input type="checkbox" checked={reminderTextOk} disabled={!reminderPhone.trim()} onChange={(e) => setReminderTextOk(e.target.checked)} />
        <span>Text me a reminder if I forget to log in or check in.</span>
      </label>
      {!reminderPhone.trim() && <p className="small muted">Add a phone number above to turn text reminders on.</p>}
      {saveError && <div className="error" role="alert">{saveError}</div>}
      <div className="row" style={{ marginTop: 14 }}>
        <button className="primary" disabled={saving} onClick={saveAndGo} style={{ flex: '1 1 240px', minHeight: 56 }}>
          {saving ? 'Saving, please wait…' : 'Save and do the assessment'}
        </button>
        <button disabled={saving} onClick={() => setStep(1)} style={{ flex: '1 1 160px' }}>Back to Step 1: guardian</button>
      </div>
      <p className="small muted">You earn 20 XP for picking your guardian. XP means experience points, earned for showing up, and they raise your guardian level.</p>
    </div>
  );
}

const EQUIP_LIST = EQUIPMENT_OPTIONS;
