import { useEffect, useRef, useState } from 'react';
import type { Ctx } from '../App';
import { ASSESSMENT_EXAMPLES, ASSESSMENT_QUESTIONS, CES_TEMPLATES, CONTRAINDICATIONS, contraindicationRulesFor, EQUIPMENT_NOTES, EQUIPMENT_OPTIONS, FOCUS_AREAS, recommendPhase } from '../lib/data';
import { bestBalanceSec, currentWeekForDoc, lastLoggedLabel, loggedToday, hasApprovedRetest, pendingRetests, retestStatus, retestNextPhase, assessmentStatus, phaseForDoc, severeImbalanceForDoc, correctivePlanForDoc, correctiveBlockActive, CORRECTIVE_BLOCK_LINE } from '../lib/store';
import { RETEST_WEEKS, weekLabel } from '../lib/yearPlan';
import { nextRetestDueWeek } from '../lib/badges';
import AttentionBadge from './AttentionBadge';
import type { AssessmentResult, FindingId, FormRating } from '../lib/types';
import ExampleVideo from './ExampleVideo';

const FINDING_LABELS: { id: FindingId; label: string }[] = CES_TEMPLATES.map((t) => ({ id: t.id, label: t.plainName }));

export interface ContraRule { flag: string; appliesTo?: string; action: string }

// Contraindication action copy for the flags on a profile, from
// contraindicationRulesFor in lib/data. The table is the fallback
// for a flag the rules do not categorize.
function contraRulesFor(flags: string[]): ContraRule[] {
  const actions = contraindicationRulesFor(flags).actions;
  if (actions.length > 0) return actions;
  const alias: Record<string, string> = { 'Heart condition': 'Coronary or heart condition' };
  const wanted = flags.map((f) => alias[f] || f);
  return CONTRAINDICATIONS.filter((c) => wanted.includes(c.flag));
}

// The action copy lives in lib/data. Swap the few clinical terms a
// beginner would trip on for plain words at render time.
function plainAction(action: string): string {
  return action
    .replace(/ \(Valsalva\)/g, '')
    .replace(/plyometrics/gi, 'jumping moves')
    .replace(/loaded spinal flexion/gi, 'bending your back under load')
    .replace(/spinal flexion/gi, 'bending your back')
    .replace(/varicose veins/gi, 'swollen leg veins (varicose veins)');
}

function ContraList({ flags }: { flags: string[] }) {
  const rules = contraRulesFor(flags);
  if (rules.length === 0) {
    return (
      <p className="small" style={{ margin: '6px 0' }}>
        No automatic move swaps for {flags.join(', ')}, but Derek reviews {flags.length === 1 ? 'it' : 'them'} when he reviews your assessment and adjusts your plan himself. Skip any move that hurts, and tell Derek in a check-in.
      </p>
    );
  }
  return (
    <div>
      {rules.map((r) => (
        <p key={r.flag} className="small" style={{ margin: '6px 0' }}>
          <strong>{r.flag}:</strong> {plainAction(r.action)}
        </p>
      ))}
    </div>
  );
}

// "Bodyweight only" and a list of gear cannot both be true.
function toggleEquipmentList(prev: string[], item: string): string[] {
  if (prev.includes(item)) return prev.filter((x) => x !== item);
  if (item === 'Bodyweight only') return ['Bodyweight only'];
  return [...prev.filter((x) => x !== 'Bodyweight only'), item];
}

// One plain check for every number box. Blank is fine where the field
// is optional. Nonsense (letters, negatives, 9999) gets a sentence
// that says what to type instead, never a silent save.
function numberProblem(
  value: string,
  label: string,
  min: number,
  max: number,
  example: string,
): string {
  const v = value.trim();
  if (!v) return '';
  const n = Number(v);
  if (!Number.isFinite(n)) return `${label} needs to be a number, for example ${example}. Clear the box if you do not know it.`;
  if (n < min || n > max) return `${label} looks off. It should be between ${min} and ${max}, for example ${example}. Fix it, or clear the box if you do not know it.`;
  return '';
}

// Long boxes stop typing at their limit. Say so before the limit,
// or the last sentence a client writes silently never lands.
function CharCount({ value, max }: { value: string; max: number }) {
  if (value.length <= max - 200) return null;
  return <p className="small muted">{value.length} of {max} characters. The box stops at {max}, so keep the last part short.</p>;
}

type FormPick = FormRating | 'not-tried';

// Step 2 answers (Dec 18, 2026 audit item 8): these used to print as
// bullets with nowhere to type, so Derek never got the answers. They now
// save inside doc.assessment.answers, next to the movement results, so
// they travel with the profile Derek reviews in Coach. The type lives
// here until lib/types.ts grows the same fields on AssessmentResult.
// Goal and equipment are not asked twice: the goal answer also writes
// the existing doc.mainGoal, and equipment keeps its checklist below.
export interface AssessmentAnswers {
  mainGoal12Weeks: string;
  healthAndTrainingHistory: string;
  trainingBackground: string;
  achesPainsInjuries: string;
  healthNote: string;
  otherEquipment: string;
  trainingSpace: string;
  weeklyTimeAndDays: string;
  movementNote?: string;
  // Every health-screen question with its explicit Yes or No, keyed by
  // the question text. Unchecked used to mean "no, or skipped".
  parq: Record<string, 'yes' | 'no'>;
}

type AssessmentWithAnswers = AssessmentResult & { answers?: AssessmentAnswers };

const EMPTY_ANSWERS: AssessmentAnswers = {
  mainGoal12Weeks: '',
  healthAndTrainingHistory: '',
  trainingBackground: '',
  achesPainsInjuries: '',
  healthNote: '',
  otherEquipment: '',
  trainingSpace: '',
  weeklyTimeAndDays: '',
  movementNote: '',
  parq: {},
};

// Leaving mid-assessment must not lose answers (audit item 8). The draft
// lives in localStorage on this device, keyed to the signed-in email so
// two accounts on one phone do not share a draft. It clears on finish.
interface AssessmentDraft {
  step: number;
  retaking: boolean;
  parqAnswers: Record<string, 'yes' | 'no'>;
  flags: string[];
  findings: FindingId[];
  experience: 'new' | 'some' | 'regular';
  years: 'under1' | '1to3' | 'over3';
  squat: FormPick;
  hinge: FormPick;
  bench: FormPick;
  skippedMoves?: boolean;
  balL: string;
  balR: string;
  sex: string;
  height: string;
  weight: string;
  goalWeight: string;
  age: string;
  equipment: string[];
  focus: Record<string, number>;
  socialPerm: boolean;
  doctorCleared: boolean | null;
  cleanScreen?: boolean;
  answers: AssessmentAnswers;
}

function draftKey(email: string): string {
  return `active-life-quest-assessment-draft-v1:${encodeURIComponent((email || 'local').toLowerCase())}`;
}

function loadDraft(email: string): Partial<AssessmentDraft> | null {
  try {
    const raw = localStorage.getItem(draftKey(email));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AssessmentDraft>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export default function Assessment({ ctx }: { ctx: Ctx }) {
  const { doc, update, toast, go } = ctx;
  // A saved draft (same device) restores every answer, including a
  // half-finished retake, so leaving and coming back loses nothing.
  const [draft] = useState<Partial<AssessmentDraft> | null>(() => loadDraft(doc.email));
  const [step, setStep] = useState(() => Math.min(2, Math.max(0, draft?.step ?? 0)));
  // Step changes land at the top of the step, not wherever the Next
  // or Back button sat at the bottom of the step before.
  const topRef = useRef<HTMLDivElement | null>(null);
  const prevStep = useRef(step);
  useEffect(() => {
    if (prevStep.current !== step) {
      prevStep.current = step;
      topRef.current?.scrollIntoView({ block: 'start' });
    }
  }, [step]);
  const [parqAnswers, setParqAnswers] = useState<Record<string, 'yes' | 'no'>>(draft?.parqAnswers || {});
  const [flags, setFlags] = useState<string[]>(draft?.flags || []);
  const [findings, setFindings] = useState<FindingId[]>(draft?.findings || []);
  const [experience, setExperience] = useState<'new' | 'some' | 'regular'>(draft?.experience || 'new');
  const [years, setYears] = useState<'under1' | '1to3' | 'over3'>(draft?.years || 'under1');
  const [squat, setSquat] = useState<FormPick>(draft?.squat || 'ok');
  const [hinge, setHinge] = useState<FormPick>(draft?.hinge || 'ok');
  const [bench, setBench] = useState<FormPick>(draft?.bench || 'ok');
  // Skipping a move is allowed and safe. It is its own answer, so a
  // skipped screen never has to pretend it looked clean.
  const [skippedMoves, setSkippedMoves] = useState(Boolean(draft?.skippedMoves));
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [balL, setBalL] = useState(draft?.balL || '');
  const [balR, setBalR] = useState(draft?.balR || '');
  const [sex, setSex] = useState(draft?.sex || '');
  const [height, setHeight] = useState(draft?.height || '');
  const [weight, setWeight] = useState(draft?.weight || '');
  const [goalWeight, setGoalWeight] = useState(draft?.goalWeight || '');
  const [age, setAge] = useState(draft?.age || '');
  const [equipment, setEquipment] = useState<string[]>(
    // An empty draft list means the client unpicked everything on
    // purpose, so it wins over the saved equipment and the defaults.
    Array.isArray(draft?.equipment)
      ? draft.equipment
      : doc.equipment && doc.equipment.length > 0 ? doc.equipment : ['Bodyweight only'],
  );
  const [focus, setFocus] = useState<Record<string, number>>(draft?.focus || doc.focus || {});
  const [socialPerm, setSocialPerm] = useState<boolean>(draft?.socialPerm ?? doc.socialPermission ?? false);
  const [answers, setAnswers] = useState<AssessmentAnswers>({ ...EMPTY_ANSWERS, ...(draft?.answers || {}), parq: {} });
  // Open on the retest that is actually due, not always Week 4. A
  // client in Week 20 who saves the default Week 4 form gets an
  // error for a week they already did.
  const [retestWeek, setRetestWeek] = useState(() => nextRetestDueWeek(doc) ?? 4);
  const [retestClean, setRetestClean] = useState(false);
  // Re-screen: start from the patterns currently on file, unpick the
  // ones that look resolved, pick any new ones. Derek reviews the
  // list before any corrective work clears.
  const [retestFindings, setRetestFindings] = useState<FindingId[]>(() => [...(doc.assessment?.findings || [])]);
  const [retestOverrideNote, setRetestOverrideNote] = useState('');
  const [retestBalL, setRetestBalL] = useState('');
  const [retestBalR, setRetestBalR] = useState('');
  const [retestMsg, setRetestMsg] = useState('');
  const [balTestL, setBalTestL] = useState('');
  const [balTestR, setBalTestR] = useState('');
  const [balTestMsg, setBalTestMsg] = useState('');
  const [done, setDone] = useState(false);
  const [retaking, setRetaking] = useState(Boolean(draft?.retaking && doc.assessmentDone));
  const [showRetakeWarning, setShowRetakeWarning] = useState(false);
  // Null means not answered yet. Clearance is an explicit Yes or Not yet,
  // never an ambiguous unticked box.
  const [doctorCleared, setDoctorCleared] = useState<boolean | null>(draft?.doctorCleared ?? null);
  // Leaving every pattern unpicked used to mean both "clean screen"
  // and "forgot this part". Clean is now an explicit answer.
  const [cleanScreen, setCleanScreen] = useState(Boolean(draft?.cleanScreen));
  const [stepError, setStepError] = useState('');
  const [confirmCancelRetake, setConfirmCancelRetake] = useState(false);
  const [confirmStartOver, setConfirmStartOver] = useState(false);
  const [showDraftNotice, setShowDraftNotice] = useState(
    Boolean(draft && (draft.step || Object.keys(draft.parqAnswers || {}).length > 0)),
  );
  const [bodyOpen, setBodyOpen] = useState(
    Boolean(draft?.sex || draft?.height || draft?.weight || draft?.goalWeight),
  );
  const finishingRef = useRef(false);
  const [finishing, setFinishing] = useState(false);
  const [savedRetestWeek, setSavedRetestWeek] = useState<number | null>(null);
  const [balanceJustSaved, setBalanceJustSaved] = useState(false);
  const [confirmWeek13Phase, setConfirmWeek13Phase] = useState<number | null>(null);
  const parqRefs = useRef<Record<string, HTMLFieldSetElement | null>>({});
  const equipmentRef = useRef<HTMLDivElement | null>(null);
  // Equipment stays editable on the done screen. Before this, the
  // only way to fix a wrong list was retaking the whole assessment.
  const [doneEquipment, setDoneEquipment] = useState<string[]>(doc.equipment || []);
  const [doneEquipmentDirty, setDoneEquipmentDirty] = useState(false);
  const [doneEquipmentMsg, setDoneEquipmentMsg] = useState('');
  useEffect(() => {
    if (!doneEquipmentDirty) setDoneEquipment(doc.equipment || []);
  }, [doc.equipment, doneEquipmentDirty]);

  const toggle = (arr: string[], v: string, set: (a: string[]) => void) =>
    set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const parqYes = ASSESSMENT_QUESTIONS.parq.filter((q) => parqAnswers[q] === 'yes');
  const parqAnswered = ASSESSMENT_QUESTIONS.parq.filter((q) => parqAnswers[q] === 'yes' || parqAnswers[q] === 'no').length;
  const parqComplete = parqAnswered === ASSESSMENT_QUESTIONS.parq.length;
  const needsClearance = parqYes.length > 0;
  const setAnswer = (key: keyof AssessmentAnswers, value: string) =>
    setAnswers((prev) => ({ ...prev, [key]: value }));

  // Save the draft on every change. The done view never writes one, so a
  // finished assessment cannot resurrect as a blank draft.
  useEffect(() => {
    if (done || (doc.assessmentDone && !retaking)) return;
    const next: AssessmentDraft = {
      step, retaking, parqAnswers, flags, findings, experience, years,
      squat, hinge, bench, balL, balR, sex, height, weight, goalWeight,
      age, equipment, focus, socialPerm, doctorCleared, cleanScreen, skippedMoves, answers,
    };
    try {
      localStorage.setItem(draftKey(doc.email), JSON.stringify(next));
    } catch {
      /* storage full or unavailable: the form still works this visit */
    }
  }, [done, doc.assessmentDone, doc.email, step, retaking, parqAnswers, flags, findings, experience, years, squat, hinge, bench, skippedMoves, balL, balR, sex, height, weight, goalWeight, age, equipment, focus, socialPerm, doctorCleared, cleanScreen, answers]);

  function clearDraft() {
    try {
      localStorage.removeItem(draftKey(doc.email));
    } catch {
      /* ignore */
    }
  }

  const result = doc.assessment;

  function focusField(id: string) {
    const el = document.getElementById(id);
    el?.scrollIntoView({ block: 'center' });
    el?.focus();
  }

  // Step 1 gate: the Next button stays tappable and explains itself,
  // instead of sitting greyed out with the reason below the fold.
  function nextFromHealth() {
    if (!parqComplete) {
      const first = ASSESSMENT_QUESTIONS.parq.find((q) => !parqAnswers[q]);
      setStepError(`Tap Yes or No for every question. ${ASSESSMENT_QUESTIONS.parq.length - parqAnswered} left. The first one you missed is highlighted below.`);
      if (first) {
        parqRefs.current[first]?.scrollIntoView({ block: 'center' });
        parqRefs.current[first]?.focus();
      }
      return;
    }
    if (needsClearance && doctorCleared !== true) {
      setStepError('You answered yes to a health question, so this step opens once your doctor clears you to start training. Your answers stay saved on this device. Talk to your doctor, then come back and tap "Yes, my doctor cleared me".');
      return;
    }
    setStepError('');
    setStep(1);
  }

  function step2Problem(): { message: string; fieldId?: string } | null {
    const ageProblem = numberProblem(age, 'Age', 5, 110, '45');
    if (ageProblem) return { message: ageProblem, fieldId: 'a-age-main' };
    if (height.trim() && Number(height) > 0 && Number(height) <= 8) {
      return {
        message: 'Height is in inches, not feet. For example, 5 feet 6 inches is 66. Type the inches, or clear the box.',
        fieldId: 'a-height',
      };
    }
    const heightProblem = numberProblem(height, 'Height in inches', 36, 96, '66');
    if (heightProblem) return { message: heightProblem, fieldId: 'a-height' };
    const weightProblem = numberProblem(weight, 'Weight in pounds', 50, 1000, '190');
    if (weightProblem) return { message: weightProblem, fieldId: 'a-weight' };
    const goalProblem = numberProblem(goalWeight, 'Goal weight in pounds', 50, 1000, '165');
    if (goalProblem) return { message: goalProblem, fieldId: 'a-goalw' };
    if (equipment.length === 0) {
      return { message: 'Pick at least one equipment option. If you have no gear, tap "I have no gear: Bodyweight only" under the list. Derek builds your workouts around this list.' };
    }
    return null;
  }

  function nextFromGoals() {
    const problem = step2Problem();
    if (problem) {
      setStepError(problem.message);
      if (problem.fieldId) {
        if (['a-height', 'a-weight', 'a-goalw'].includes(problem.fieldId)) setBodyOpen(true);
        window.setTimeout(() => focusField(problem.fieldId as string), 50);
      } else {
        equipmentRef.current?.scrollIntoView({ block: 'start' });
      }
      return;
    }
    setStepError('');
    setStep(2);
  }

  function finish() {
    if (finishingRef.current) return;
    const problem = step2Problem();
    if (problem) {
      setStepError(`${problem.message} It is on Step 2. Tap Back below to fix it. Your other answers stay saved.`);
      return;
    }
    const balProblem =
      numberProblem(balL, 'Left leg balance in seconds', 0, 300, '12')
      || numberProblem(balR, 'Right leg balance in seconds', 0, 300, '9');
    if (balProblem) {
      setStepError(`${balProblem} Leave a side blank if you did not measure it.`);
      focusField(numberProblem(balL, 'Left', 0, 300, '12') ? 'a-bal-l' : 'a-bal-r');
      return;
    }
    if (findings.length === 0 && !cleanScreen && !skippedMoves) {
      setStepError('One last check: pick every movement pattern you noticed above, tap "None of these in the moves I did", or tap "I skipped some moves" so Derek knows what happened. Then tap Finish again.');
      return;
    }
    if (!confirmFinish) {
      setStepError('');
      setConfirmFinish(true);
      return;
    }
    setStepError('');
    // One finish only: a double tap used to add the 60 XP twice.
    finishingRef.current = true;
    setFinishing(true);
    // Match each picked flag to its contraindication by exact name, with
    // one alias (Heart condition is the Coronary entry). The old fuzzy
    // match could pair a flag with the wrong entry.
    const alias: Record<string, string> = { 'Heart condition': 'Coronary or heart condition' };
    const contra = CONTRAINDICATIONS.filter((c) =>
      flags.some((f) => c.flag === f || c.flag === alias[f]),
    ).map((c) => c.flag);
    // Placement reads balance, age, and health load too, not just the
    // screen. Blank balance means not measured, so it passes as
    // undefined and never counts as a zero hold. Age is optional.
    const measuredBalance = [Number(balL), Number(balR)].filter((n) => Number.isFinite(n) && n > 0);
    const ageNum = Number(age);
    const formOrOk = (f: FormPick): FormRating => (f === 'not-tried' ? 'ok' : f);
    const rec = recommendPhase(findings.length, experience, years, { squatForm: formOrOk(squat), hingeForm: formOrOk(hinge), benchForm: formOrOk(bench) }, {
      balanceMinSec: measuredBalance.length > 0 ? Math.min(...measuredBalance) : undefined,
      age: Number.isFinite(ageNum) && ageNum > 0 ? ageNum : undefined,
      healthFlagCount: new Set([...flags, ...parqYes]).size,
      contraindicationCount: contra.length,
    });
    const firstTime = !doc.assessmentDone;
    const savedAnswers: AssessmentAnswers = { ...answers, parq: parqAnswers };
    update((d) => {
      const assessment: AssessmentWithAnswers = {
        findings,
        balanceLeftSec: Number(balL) || 0,
        balanceRightSec: Number(balR) || 0,
        experience,
        yearsTraining: years,
        squatForm: formOrOk(squat),
        hingeForm: formOrOk(hinge),
        benchForm: formOrOk(bench),
        startingPhase: rec.phase,
        recommendedPhase: rec.phase,
        reason: rec.reason,
        answers: savedAnswers,
      };
      // Age and measured flags ride with the assessment so Coach and
      // the server see the same placement inputs. Blank balance is
      // not measured, never a zero hold.
      const extra = assessment as unknown as Record<string, unknown>;
      extra.age = Number.isFinite(ageNum) && ageNum > 0 ? ageNum : null;
      // "Not tried" and "skipped" ride along so Derek never reads a
      // default Okay or an empty pattern list as a clean screen.
      extra.formsNotTried = [
        squat === 'not-tried' ? 'squat' : '',
        hinge === 'not-tried' ? 'hinge' : '',
        bench === 'not-tried' ? 'push' : '',
      ].filter(Boolean);
      extra.skippedMoves = skippedMoves;
      extra.balanceLeftMeasured = Number(balL) > 0;
      extra.balanceRightMeasured = Number(balR) > 0;
      d.assessment = assessment;
      // The goal answer also lands in the existing mainGoal field Derek
      // already sees in Coach. Blank keeps the goal picked earlier.
      if (answers.mainGoal12Weeks.trim()) d.mainGoal = answers.mainGoal12Weeks.trim();
      d.assessmentDone = true;
      // The first assessment is provisional until Derek reviews it in
      // Coach. A retake re-submits it for review too.
      d.assessmentStatus = 'pending';
      d.assessmentSubmittedAt = new Date().toISOString();
      // Health-screen answers are health flags too: a yes to any of them
      // is saved on the profile so Derek sees it, not thrown away. The
      // full Yes and No set rides along in assessment.answers.parq.
      d.healthFlags = [...new Set([...flags, ...parqYes])];
      d.equipment = equipment;
      d.contraindications = contra;
      d.balanceBaseline = Number(balL) > 0 || Number(balR) > 0
        ? { left: Number(balL) || 0, right: Number(balR) || 0 }
        : null;
      // Clearance only counts when a yes answer needed it. Changing
      // every yes back to no must not leave a stale "doctor cleared".
      d.doctorCleared = needsClearance && doctorCleared === true;
      d.body = {
        sex,
        heightIn: Number(height) || null,
        weightLb: Number(weight) || null,
        goalWeightLb: Number(goalWeight) || null,
        age: Number(age) || null,
        activity: d.body.activity,
      };
      d.focus = focus;
      d.socialPermission = socialPerm;
      // 60 XP is for the first assessment only. Retaking it to update
      // answers does not earn again.
      if (firstTime) d.xp += 60;
      // A retake is a new screen: a corrective override or a HIIT
      // clearance from the old assessment does not carry over. Derek
      // grants them again in Coach after he reviews the retake. The
      // server clears them the same way on a retake submission.
      if (!firstTime) {
        d.correctiveOverrideApproved = false;
        delete d.correctiveOverrideReviewedAt;
        delete d.correctiveOverrideAt;
        d.hiitClearedByCoach = false;
        delete (d as unknown as Record<string, unknown>).hiitClearedReviewedAt;
      }
    });
    clearDraft();
    setConfirmFinish(false);
    setDone(true);
    setRetaking(false);
    setShowRetakeWarning(false);
    setConfirmCancelRetake(false);
    finishingRef.current = false;
    setFinishing(false);
    toast('Assessment saved. Derek will review your movement before your plan starts.');
  }

  function resetForm() {
    clearDraft();
    setParqAnswers({});
    setAnswers({ ...EMPTY_ANSWERS });
    setFlags([]);
    setFindings([]);
    setCleanScreen(false);
    setSkippedMoves(false);
    setConfirmFinish(false);
    setExperience('new');
    setYears('under1');
    setSquat('ok');
    setHinge('ok');
    setBench('ok');
    setBalL('');
    setBalR('');
    setSex('');
    setHeight('');
    setWeight('');
    setGoalWeight('');
    setAge('');
    setEquipment(doc.equipment && doc.equipment.length > 0 ? doc.equipment : ['Bodyweight only']);
    setFocus(doc.focus || {});
    setSocialPerm(doc.socialPermission || false);
    setDoctorCleared(null);
    setStepError('');
    setConfirmStartOver(false);
    setShowDraftNotice(false);
    setStep(0);
  }

  function startRetake() {
    // A retake starts blank, with the client's current answers cleared,
    // so old findings and body details do not silently carry over. The
    // warning above this button says so before anyone taps it, and the
    // saved assessment stays in place until the retake is finished.
    resetForm();
    setShowRetakeWarning(false);
    setConfirmCancelRetake(false);
    setDone(false);
    setRetaking(true);
  }

  function cancelRetake() {
    // Back out of a retake without touching the saved assessment.
    clearDraft();
    setRetaking(false);
    setShowRetakeWarning(false);
    setConfirmCancelRetake(false);
    setStep(0);
  }

  if (result && (done || doc.assessmentDone) && !retaking) {
    const templates = CES_TEMPLATES.filter((t) => result.findings.includes(t.id));
    // Week 13 only pops up after the Week 12 retest is approved, same as Today.
    const week12Done = hasApprovedRetest(doc, 12);
    const aStatus = assessmentStatus(doc);
    return (
      <div>
        <div className="card gold-frame">
          <h2>{aStatus === 'approved' ? 'Your assessment is done' : 'Assessment saved'}</h2>
          <p><strong>Starting phase: Phase {result.startingPhase}{aStatus === 'pending' ? ' (provisional, meaning not final yet)' : ''}.</strong> A phase is one step in your training plan. {result.reason}</p>
          {aStatus === 'pending' && (
            <p className="notice">Assessment saved. Derek will review your movement before your plan starts. Your workouts unlock once he approves it.</p>
          )}
          {aStatus === 'not-yet' && (
            <p className="notice">Keep working on your patterns. Derek will check again. Retake the assessment below when you are ready, and it goes back to Derek for review.</p>
          )}
          <div className="row" style={{ margin: '12px 0' }}>
            <button className="primary" onClick={() => go('today')} style={{ flex: '1 1 240px', minHeight: 56 }}>
              {aStatus === 'approved' ? 'Go to Today and start' : 'Go to Today: see what to do next'}
            </button>
          </div>
          {aStatus === 'pending' && (
            <p className="small muted">Nothing else is needed from you here. Derek reviews your assessment himself, and your workouts unlock once he approves it.</p>
          )}
          <p className="muted small">Total time: 30 to 45 minutes, goals and history plus the movement screen. The first assessment earns 60 XP. XP means experience points, earned for showing up, and they raise your guardian level.</p>
          <p className="small muted">If Derek asks to see your movement, email is the way to send video: film your overhead squat and single-leg squat and email the video to <a href="mailto:activelifepersonal@gmail.com">activelifepersonal@gmail.com</a>. Put your name and the week in the subject, like: Your Name - Week 1 Assessment.</p>
          {result.findings.length === 0 && <p>Your screen was clean, meaning no movement patterns were flagged. No corrective work was added. Corrective work means gentle exercises that help you move better.</p>}
          {result.findings.length > 0 && <p>Movement patterns to work on: {result.findings.map((f) => FINDING_LABELS.find((x) => x.id === f)?.label).join(', ')}.</p>}
          {result.findings.length > 0 && <p className="small">{correctivePlanForDoc(doc, doc.sessionMinutes || 30).line} {correctivePlanForDoc(doc, doc.sessionMinutes || 30).separateDayLine}</p>}
          {severeImbalanceForDoc(doc).severe && (
            <p className="notice">{correctiveBlockActive(doc) ? CORRECTIVE_BLOCK_LINE : 'Your assessment flagged enough movement patterns that Derek may keep you in a corrective-first block: fix the imbalance first, then move forward. He decides when he reviews it, and a retest that improves opens strength training.'}</p>
          )}
          <p>Balance baseline: {(result.balanceLeftSec || 0) > 0 ? `${result.balanceLeftSec}s left` : 'left not measured'}, {(result.balanceRightSec || 0) > 0 ? `${result.balanceRightSec}s right` : 'right not measured'}. A baseline is your starting number, so you can see change later. Blank meant not measured, not a zero hold, and it does not count against you. This is a general balance check, not a formal test.</p>
          <p><strong>Your equipment.</strong> Workouts swap out moves you cannot do with this gear. Got new gear, or picked something by mistake? Change the list here and tap Save. No need to retake the assessment.</p>
          <div className="equip-list">
            {EQUIPMENT_OPTIONS.map((e) => (
              <label key={e} style={{ minHeight: 52 }}>
                <input
                  type="checkbox"
                  checked={doneEquipment.includes(e)}
                  onChange={() => {
                    setDoneEquipment((prev) => toggleEquipmentList(prev, e));
                    setDoneEquipmentDirty(true);
                    setDoneEquipmentMsg('');
                  }}
                />
                <span>
                  <span className="equip-name">{e}</span>{' '}
                  <span className="equip-note">{EQUIPMENT_NOTES[e] || ''}</span>
                </span>
              </label>
            ))}
          </div>
          {doneEquipment.length === 0 && (
            <div className="error" role="alert">
              <p style={{ margin: '0 0 8px' }}>Nothing is picked. Pick at least one option, or use this button if you have no gear.</p>
              <button onClick={() => { setDoneEquipment(['Bodyweight only']); setDoneEquipmentDirty(true); setDoneEquipmentMsg(''); }}>I have no gear: Bodyweight only</button>
            </div>
          )}
          {doneEquipmentMsg && <p className={doneEquipmentMsg.startsWith('Equipment saved') ? 'ok' : 'error'} role="status">{doneEquipmentMsg}</p>}
          {doneEquipmentDirty && (
            <div className="row" style={{ margin: '10px 0' }}>
              <button
                className="primary"
                style={{ flex: '1 1 200px' }}
                onClick={() => {
                  if (doneEquipment.length === 0) {
                    setDoneEquipmentMsg('Pick at least one equipment option first, then tap Save equipment.');
                    return;
                  }
                  update((d) => { d.equipment = doneEquipment; });
                  setDoneEquipmentDirty(false);
                  setDoneEquipmentMsg(`Equipment saved: ${doneEquipment.join(', ')}. Your workouts will use this list.`);
                  toast('Equipment saved.');
                }}
              >
                Save equipment
              </button>
              <button
                style={{ flex: '1 1 160px' }}
                onClick={() => { setDoneEquipment(doc.equipment || []); setDoneEquipmentDirty(false); setDoneEquipmentMsg(''); }}
              >
                Undo my changes
              </button>
            </div>
          )}
          {!showRetakeWarning && (
            <div style={{ marginTop: 14 }}>
              <button onClick={() => setShowRetakeWarning(true)}>Retake the assessment</button>
              <p className="small muted" style={{ marginTop: 6 }}>Only retake if your health, goals, or movement have changed. Fixing your equipment list above does not need a retake.</p>
            </div>
          )}
          {showRetakeWarning && (
            <div className="notice" role="alert">
              <p><strong>Before you retake:</strong> the retake starts with blank answers, so you fill in the health screen, your goals and history, and the movement screen again. Your current assessment stays saved until you finish. Once you finish, your workouts lock again until Derek reviews the new assessment. You do not earn the 60 XP again.</p>
              <div className="row">
                <button className="primary" onClick={startRetake}>Yes, start the retake</button>
                <button onClick={() => setShowRetakeWarning(false)}>Keep my current assessment</button>
              </div>
            </div>
          )}
        </div>
        <div className="card" id="retest">
          <h3>Retests every 4 weeks</h3>
          <details>
            <summary>About retests {(nextRetestDueWeek(doc) !== null || pendingRetests(doc).length > 0) && <AttentionBadge />}</summary>
            <p className="small muted">A retest is a short check, not the full assessment. Do one every 4 weeks, at the week shown on the buttons below. There is a review retest too, then you keep going with a new goal. You may not be able to see your own imbalance, so Derek reviews your movement screen before your phase moves. A retest Derek approves as clean moves you to the next phase. Corrective work for a pattern clears only when a retest Derek approves shows that pattern is gone. Patterns you still pick stay in your warm-up and move one step forward. Every fourth retest week is also a deload week. A deload is a lighter week on purpose, with lighter loads, so your body can recover. The next stretch only opens after that retest is approved.</p>
          </details>
          {aStatus !== 'approved' && (
            <p className="notice">Retests open after Derek approves your first assessment. There is nothing to fill in here yet. Your workouts unlock once he approves it, and your first retest comes at Week 4.</p>
          )}
          {doc.retests.length === 0 && aStatus === 'approved' && (
            <p className="small muted">No retests saved yet. Your first retest is at Week 4. When you reach it, pick Week 4 below and fill in the short check.</p>
          )}
          {pendingRetests(doc).length > 0 && (
            <p className="notice">Waiting for Derek to review: {pendingRetests(doc).map((r) => weekLabel(Number((r as { week?: number }).week || 0))).join(', ')}. Your phase does not move until he approves it.</p>
          )}
          {[...doc.retests].reverse().slice(0, 5).map((r) => {
            const w = Number((r as { week?: number }).week || 0);
            const st = retestStatus(r as never);
            return (
              <p key={`${w}-${String(r.date)}`} className="small" style={{ margin: '2px 0' }}>
                {weekLabel(w)} retest · {new Date(String(r.date)).toLocaleDateString()} · {st === 'pending' ? 'Waiting for Derek to review' : st === 'approved' ? 'Approved by Derek' : 'Not yet. Keep working on your patterns. Derek will check again at your next retest.'}
              </p>
            );
          })}
          {aStatus === 'approved' && (<>
          <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Which week are you retesting?</p>
          <div className="row">
            {RETEST_WEEKS.map((w) => (
              <button key={w} type="button" aria-pressed={retestWeek === w} onClick={() => { setRetestWeek(w); setRetestMsg(''); }} style={retestWeek === w ? { background: '#124571', color: '#fff' } : {}}>{retestWeek === w ? '✓ ' : ''}{weekLabel(w)}{doc.retests.some((r) => Number((r as { week?: number }).week || 0) === w && retestStatus(r as never) !== 'not-yet') ? ' (saved)' : ''}</button>
            ))}
          </div>
          {(() => {
            const cur = currentWeekForDoc(doc);
            const early = retestWeek > cur;
            return (
              <div>
                <p className="small muted">You are in Week {cur}. A retest opens when you reach its week, so the {weekLabel(retestWeek)} retest {early ? `opens in Week ${retestWeek}` : 'is open now'}. Retesting early does not move your phase sooner, Derek still reviews every retest.</p>
                {early && (
                  <div>
                    <label htmlFor="retest-override-note">Derek told me to retest early (write what he said)</label>
                    <input id="retest-override-note" value={retestOverrideNote} onChange={(e) => setRetestOverrideNote(e.target.value)} placeholder="Only if Derek asked for an early retest. He sees this note when he reviews it." maxLength={300} />
                  </div>
                )}
              </div>
            );
          })()}
          <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Movement patterns you still notice</p>
          <p className="small muted">This starts with the patterns from your last screen. Unpick any that look resolved; pick any new ones you notice. Corrective work for a pattern clears only when Derek approves a retest that no longer flags it. If you are not sure, leave it picked and Derek will check.</p>
          <div className="row">
            {FINDING_LABELS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={retestFindings.includes(f.id)}
                onClick={() => setRetestFindings((prev) => (prev.includes(f.id) ? prev.filter((x) => x !== f.id) : [...prev, f.id]))}
                style={{ flex: '1 1 260px', textAlign: 'left', ...(retestFindings.includes(f.id) ? { background: '#124571', color: '#fff' } : {}) }}
              >
                {retestFindings.includes(f.id) ? '✓ ' : ''}{f.label}
              </button>
            ))}
          </div>
          <p className="small muted">{retestFindings.length === 0 ? 'No patterns picked. That is a clean re-screen, and Derek still reviews it before correctives clear.' : `${retestFindings.length} pattern${retestFindings.length === 1 ? '' : 's'} still picked. Those stay in your corrective warm-up after Derek reviews this retest.`}</p>
          <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Balance now (seconds each side, general check)</p>
          <p className="small muted">Leave a side blank if you did not measure it. Blank means not measured, not zero seconds, and it does not count against you or trigger a lock on its own.</p>
          <div className="grid2">
            <div>
              <label htmlFor="retest-bal-l">Left leg (seconds)</label>
              <input id="retest-bal-l" inputMode="decimal" value={retestBalL} onChange={(e) => setRetestBalL(e.target.value)} placeholder={(result.balanceLeftSec || 0) > 0 ? `Was ${result.balanceLeftSec}s` : 'Not measured yet'} maxLength={6} />
            </div>
            <div>
              <label htmlFor="retest-bal-r">Right leg (seconds)</label>
              <input id="retest-bal-r" inputMode="decimal" value={retestBalR} onChange={(e) => setRetestBalR(e.target.value)} placeholder={(result.balanceRightSec || 0) > 0 ? `Was ${result.balanceRightSec}s` : 'Not measured yet'} maxLength={6} />
            </div>
          </div>
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 400, minHeight: 48 }}>
            <input type="checkbox" checked={retestClean && retestFindings.length === 0} disabled={retestFindings.length > 0} onChange={(e) => setRetestClean(e.target.checked)} />
            I think my movement looks clean this time.{retestFindings.length > 0 ? ' (Unpick every pattern above first; clean means none flagged.)' : ''}
          </label>
          <p className="small muted">That is your view, not the verdict. Derek reviews every retest, because you cannot always see your own imbalance. For sharp, new, or worsening pain, see a doctor or physical therapist.</p>
          <p className="small muted">If Derek asks to see your movement, email is the way to send video: film your overhead squat and single-leg squat and email the video to <a href="mailto:activelifepersonal@gmail.com">activelifepersonal@gmail.com</a>. Put your name and the week in the subject, like: Your Name - Week 4 Retest.</p>
          {retestMsg && <p className="notice" role="alert">{retestMsg}</p>}
          <button
            className="primary"
            disabled={savedRetestWeek === retestWeek}
            style={{ minHeight: 56 }}
            onClick={() => {
              if (savedRetestWeek === retestWeek) return;
              const balProblem =
                numberProblem(retestBalL, 'Left leg balance in seconds', 0, 300, '12')
                || numberProblem(retestBalR, 'Right leg balance in seconds', 0, 300, '9');
              if (balProblem) {
                setRetestMsg(`${balProblem} Leave a side blank if you did not measure it, then tap Save my retest again.`);
                return;
              }
              // Retests open only after Derek approves the first
              // assessment: a pending client has no confirmed phase yet.
              if (aStatus !== 'approved') {
                setRetestMsg('Derek reviews your first assessment before retests open. Your workouts unlock once he approves it.');
                return;
              }
              // One retest per week, in order, across all four cycles.
              // Saving Week 8 before Week 4, or the same week twice, used
              // to hand out +20 XP and a phase jump every tap. A saved
              // retest now sits PENDING: no phase move, no corrective
              // step, no XP until Derek reviews it in Coach.
              // Dec 5, 2026: a retest Derek marked "not yet" does NOT
              // count as done, so that week can be re-saved after more
              // work. Before this, a "not yet" blocked the week forever.
              const doneWeeks = new Set(doc.retests.filter((r) => retestStatus(r as never) !== 'not-yet').map((r) => (r as { week?: number }).week));
              if (doneWeeks.has(retestWeek)) {
                setRetestMsg(`${weekLabel(retestWeek)} retest is already saved. Pick the next week.`);
                return;
              }
              const retestIdx = RETEST_WEEKS.indexOf(retestWeek);
              const prevRetest = retestIdx > 0 ? RETEST_WEEKS[retestIdx - 1] : null;
              if (prevRetest !== null && !doneWeeks.has(prevRetest)) {
                setRetestMsg(`Do the ${weekLabel(prevRetest)} retest first.`);
                return;
              }
              const curWeek = currentWeekForDoc(doc);
              if (retestWeek > curWeek && !retestOverrideNote.trim()) {
                setRetestMsg(`You are in Week ${curWeek}. The ${weekLabel(retestWeek)} retest opens in Week ${retestWeek}. If Derek told you to retest early, write what he said in the note above and save again. He sees that note when he reviews it.`);
                return;
              }
              const cleanNow = retestClean && retestFindings.length === 0;
              const nextPhase = retestNextPhase(doc, retestWeek);
              update((d) => {
                d.retests.push({
                  week: retestWeek,
                  date: new Date().toISOString(),
                  clean: cleanNow,
                  findings: [...retestFindings],
                  balanceLeftSec: Number(retestBalL) || 0,
                  balanceRightSec: Number(retestBalR) || 0,
                  balanceLeftMeasured: Number(retestBalL) > 0,
                  balanceRightMeasured: Number(retestBalR) > 0,
                  ...(retestWeek > curWeek && retestOverrideNote.trim() ? { coachOverrideNote: retestOverrideNote.trim().slice(0, 300) } : {}),
                  status: 'pending',
                } as never);
                // The balance baseline does NOT move here: the retest
                // is still pending. It only moves when Derek approves
                // it (applyRetestReview), so unreviewed numbers never
                // earn gear.
              });
              setRetestMsg(`Retest saved with ${retestFindings.length} pattern${retestFindings.length === 1 ? '' : 's'} still flagged. Derek will review your movement before your phase moves or any corrective work clears. If he approves it as clean, you move to Phase ${nextPhase} and earn +20 XP.`);
              toast('Retest saved. Waiting for Derek to review it.');
              // Reset the form so the next retest starts unchecked too:
              // a leftover tick from this save must never carry over.
              setRetestClean(false);
              setRetestBalL('');
              setRetestBalR('');
              setRetestOverrideNote('');
              // A second tap before the saved retest renders used to
              // save the same week twice. Lock this week until the
              // client picks a different one.
              setSavedRetestWeek(retestWeek);
            }}
          >
            {savedRetestWeek === retestWeek ? `${weekLabel(retestWeek)} retest saved` : 'Save my retest'}
          </button>
          <p className="small muted">Targets: 10 seconds per side at Week 4, 20 at Week 8, 30 at Week 12, then hold 30 seconds and beat your best each stretch after.</p>
          </>)}
        </div>
        <div className="card" id="balance-test">
          <h3>Balance test</h3>
          <p className="small muted">A standalone balance check, any time, not just at a retest. Stand near a chair or wall you can hold, eyes open, lift one foot just off the floor, and time each side with a phone stopwatch, a helper, or counting seconds out loud. Stop the count when your foot touches down or you grab support. Leave a side blank if you did not measure it. This is a general balance check, not a formal test.</p>
          {(doc.balanceTests || []).length > 0 ? (
            <p className="small"><strong>Your best hold so far: {bestBalanceSec(doc)} seconds.</strong> {lastLoggedLabel(doc.balanceTests)}.</p>
          ) : (
            <p className="small">No balance test saved yet. Time each leg above, type the seconds, and tap Save balance test. That becomes your starting number to beat.</p>
          )}
          <div className="grid2">
            <div>
              <label htmlFor="bal-test-l">Left leg (seconds)</label>
              <input id="bal-test-l" inputMode="decimal" value={balTestL} onChange={(e) => { setBalTestL(e.target.value); setBalTestMsg(''); setBalanceJustSaved(false); }} placeholder={doc.balanceBaseline && doc.balanceBaseline.left > 0 ? `Was ${doc.balanceBaseline.left}s` : 'Seconds'} maxLength={6} />
            </div>
            <div>
              <label htmlFor="bal-test-r">Right leg (seconds)</label>
              <input id="bal-test-r" inputMode="decimal" value={balTestR} onChange={(e) => { setBalTestR(e.target.value); setBalTestMsg(''); setBalanceJustSaved(false); }} placeholder={doc.balanceBaseline && doc.balanceBaseline.right > 0 ? `Was ${doc.balanceBaseline.right}s` : 'Seconds'} maxLength={6} />
            </div>
          </div>
          <button
            className="primary"
            disabled={balanceJustSaved}
            style={{ marginTop: 10, minHeight: 56 }}
            onClick={() => {
              if (balanceJustSaved) return;
              const balProblem =
                numberProblem(balTestL, 'Left leg seconds', 0, 300, '12')
                || numberProblem(balTestR, 'Right leg seconds', 0, 300, '9');
              if (balProblem) {
                setBalTestMsg(balProblem);
                return;
              }
              const l = Number(balTestL) || 0;
              const r = Number(balTestR) || 0;
              if (l <= 0 && r <= 0) {
                setBalTestMsg('Type the seconds for at least one leg first, for example 12. Then tap Save balance test.');
                return;
              }
              const prevBest = bestBalanceSec(doc);
              const newBest = Math.max(l, r);
              // First balance hold of the day adds +1 mana, one attack
              // in Combat. Checked before saving, or the test just
              // added would always make this look done already.
              const firstBalanceToday = !loggedToday(doc.balanceTests);
              // New-best XP pays once a day, on the first balance
              // test: paying per improvement let typing 1, 2, 3...
              // seconds farm +10 XP a tap. Later tests today still
              // save and still raise the best, they just do not pay
              // again until tomorrow.
              const balanceXp = newBest > prevBest && firstBalanceToday;
              update((d) => {
                d.balanceTests = [...(d.balanceTests || []), { id: `b${Date.now()}`, date: new Date().toISOString(), leftSec: l, rightSec: r }];
                if (balanceXp) d.xp += 10;
                if (firstBalanceToday) d.mana = Math.min(10, d.mana + 1);
              });
              setBalTestL('');
              setBalTestR('');
              // Lock until new seconds are typed: a double tap used
              // to save the same test twice and pay the bonus twice.
              setBalanceJustSaved(true);
              setBalTestMsg(balanceXp ? `New balance best: ${newBest} seconds. +10 XP. Type new seconds to save another test.` : newBest > prevBest ? `New balance best: ${newBest} seconds. Balance XP pays once a day, so no XP this time. Type new seconds to save another test.` : `Balance test saved: ${l > 0 ? `${l}s left` : 'left not measured'}, ${r > 0 ? `${r}s right` : 'right not measured'}. Type new seconds to save another test.`);
              toast(newBest > prevBest ? `New balance best: ${newBest} seconds.` : 'Balance test saved.');
            }}
          >
            Save balance test
          </button>
          {balTestMsg && <p className={/saved|New balance best/.test(balTestMsg) ? 'ok' : 'error'} role="alert">{balTestMsg}</p>}
          {(doc.balanceTests || []).length > 0 && (
            <div style={{ marginTop: 10 }}>
              {[...doc.balanceTests].reverse().slice(0, 5).map((t) => (
                <p key={t.id} className="small" style={{ margin: '2px 0' }}>
                  {new Date(String(t.date)).toLocaleDateString()}: {t.leftSec > 0 ? `${t.leftSec}s left` : 'left not measured'}, {t.rightSec > 0 ? `${t.rightSec}s right` : 'right not measured'}
                </p>
              ))}
            </div>
          )}
          <p className="small muted">Keep the 2-minute balance practice going too: it is a daily quest on Today (+15 XP).</p>
        </div>
        {(week12Done || doc.week13Goal) && (
        <div className="card" id="week13-plan">
          <h3>Week 13: keep going</h3>
          <p className="small muted">After Week 12, pick where to go next. Nothing resets. Your guardian (your character in the game), gear, and XP (experience points) stay.</p>
          {week12Done && (
          <div className="row">
            {[1, 2, 3].map((ph) => (
              <button
                key={ph}
                type="button"
                aria-pressed={doc.week13Goal === `Go back to Phase ${ph}`}
                style={doc.week13Goal === `Go back to Phase ${ph}` ? { background: '#124571', color: '#fff' } : {}}
                onClick={() => setConfirmWeek13Phase(ph)}
              >
                {doc.week13Goal === `Go back to Phase ${ph}` ? '✓ ' : ''}Go back to Phase {ph}
              </button>
            ))}
            {/* Stay keeps the phase the clean Week 12 retest set: Phase 5
                when Derek approved it in Coach, Phase 4 otherwise. The
                label names the real phase, never "4 or 5". */}
            <button
              type="button"
              aria-pressed={Boolean(doc.week13Goal && doc.week13Goal.startsWith('Keep going'))}
              style={doc.week13Goal && doc.week13Goal.startsWith('Keep going') ? { background: '#124571', color: '#fff' } : {}}
              onClick={() => { const ph = phaseForDoc(doc); setConfirmWeek13Phase(null); update((d) => { d.week13Goal = `Keep going in Phase ${ph}`; }); setRetestMsg(`Week 13 plan saved. Keep going in Phase ${ph}.`); toast(`Week 13 plan saved. Keep going in Phase ${ph}.`); }}
            >
              {doc.week13Goal && doc.week13Goal.startsWith('Keep going') ? '✓ ' : ''}Stay in Phase {phaseForDoc(doc)}
            </button>
          </div>
          )}
          {confirmWeek13Phase !== null && (
            <div className="notice" role="alert">
              <p><strong>Move back to Phase {confirmWeek13Phase}?</strong> Your workouts change to Phase {confirmWeek13Phase} moves. Your guardian, gear, and XP stay. You can change this again here later.</p>
              <div className="row">
                <button
                  className="primary"
                  style={{ flex: '1 1 200px' }}
                  onClick={() => {
                    const ph = confirmWeek13Phase;
                    update((d) => { d.phaseOverride = ph; d.week13Goal = `Go back to Phase ${ph}`; });
                    setConfirmWeek13Phase(null);
                    setRetestMsg(`Week 13 plan saved. You are back in Phase ${ph}.`);
                    toast(`Week 13 plan saved. You are back in Phase ${ph}.`);
                  }}
                >
                  Yes, move to Phase {confirmWeek13Phase}
                </button>
                <button style={{ flex: '1 1 160px' }} onClick={() => setConfirmWeek13Phase(null)}>Keep my current phase</button>
              </div>
            </div>
          )}
          {doc.week13Goal && <p className="small">Your Week 13 plan: {doc.week13Goal}</p>}
        </div>
        )}
        {templates.map((t) => (
          <details className="card" key={t.id}>
            <summary>{t.plainName} ({t.name})</summary>
            <p className="small muted">Four steps, in plain words. Inhibit means calm down tight, overworking muscles. Lengthen means gently stretch them. Activation means wake up weaker muscles. Integration means practice the whole movement together.</p>
            <p><strong>Inhibit (calm it down):</strong> {t.inhibit}</p>
            <p><strong>Lengthen (gentle stretch):</strong> {t.lengthen}</p>
            <p><strong>Activation (wake it up):</strong> {t.activation.replace(/tempo 4\/2\/1/gi, 'slow lowering for 4 counts, pause for 2, up for 1 (tempo 4/2/1)').replace(/tempo 2\/0\/2/gi, 'lower for 2 counts, no pause, up for 2 (tempo 2/0/2)')}</p>
            <p><strong>Integration (practice it together):</strong> {t.integration}</p>
            <p className="small muted">Next steps: {t.progression.join(' Then: ')}</p>
            <p className="small muted">Derek cannot fix pain. These moves help you move better with less discomfort. For sharp, new, worsening, or non-improving pain, see a doctor or physical therapist.</p>
          </details>
        ))}
        {(doc.contraindications.length > 0 || (doc.healthFlags || []).length > 0) && (
          <div className="notice">
            <p style={{ margin: '2px 0' }}><strong>Notes for your plan.</strong> The app swaps out or changes moves that clash with these notes, and Derek reviews them when he reviews your assessment. Tell Derek if anything changes.</p>
            <ContraList flags={doc.contraindications} />
            {(() => {
              const covered = new Set(contraRulesFor(doc.contraindications).map((r) => r.flag));
              const alias: Record<string, string> = { 'Heart condition': 'Coronary or heart condition' };
              const other = (doc.healthFlags || []).filter((f) => !covered.has(alias[f] || f));
              return other.length > 0 ? (
                <p className="small" style={{ margin: '6px 0' }}>Also on file for Derek to review: {other.join(', ')}. Skip any move that hurts, and tell Derek in a check-in.</p>
              ) : null;
            })()}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="card" id="assessment-start" ref={topRef}>
      <h2>Assessment, 30 to 45 minutes</h2>
      <p className="muted small">Goals and history, then the movement screen: overhead squat, single-leg squat, and a postural check, meaning how you stand. Filming is optional and never required. Skip any video and you can still finish.</p>
      <p className="muted small">Your answers save on this device as you go. You can leave and come back, and pick up where you left off. There are 3 steps. You are on Step {step + 1} of 3.</p>
      {showDraftNotice && !retaking && (
        <div className="notice" role="status">
          <p style={{ margin: '0 0 8px' }}><strong>Welcome back.</strong> Your answers from last time were saved on this device, and you are on Step {step + 1} of 3. Keep going below, or start over with blank answers.</p>
          {!confirmStartOver && (
            <div className="row">
              <button className="primary" onClick={() => setShowDraftNotice(false)} style={{ flex: '1 1 200px' }}>Keep my answers and carry on</button>
              <button onClick={() => setConfirmStartOver(true)} style={{ flex: '1 1 160px' }}>Start over</button>
            </div>
          )}
          {confirmStartOver && (
            <div role="alert">
              <p><strong>Start over?</strong> This clears the answers saved on this device and takes you back to Step 1. This cannot be undone.</p>
              <div className="row">
                <button className="primary" onClick={resetForm} style={{ flex: '1 1 200px' }}>Yes, clear my answers</button>
                <button onClick={() => setConfirmStartOver(false)} style={{ flex: '1 1 160px' }}>Keep my answers</button>
              </div>
            </div>
          )}
        </div>
      )}
      {retaking && (
        <div className="notice">
          <p>You are retaking the assessment. Your current assessment stays saved until you finish this one. Once you finish, your workouts lock again until Derek reviews the new assessment.</p>
          {!confirmCancelRetake && (
            <button onClick={() => setConfirmCancelRetake(true)}>Cancel the retake and keep my current assessment</button>
          )}
          {confirmCancelRetake && (
            <div role="alert">
              <p><strong>Cancel the retake?</strong> The retake answers you typed will be cleared. Your current saved assessment stays as it is.</p>
              <div className="row">
                <button className="primary" onClick={cancelRetake} style={{ flex: '1 1 220px' }}>Yes, cancel the retake</button>
                <button onClick={() => setConfirmCancelRetake(false)} style={{ flex: '1 1 180px' }}>Keep retaking</button>
              </div>
            </div>
          )}
        </div>
      )}

      {step === 0 && (
        <div>
          <h3>Step 1 of 3: Health screen</h3>
          <p>Answer honestly. Tap Yes or No for every question, so nothing is left unclear. A yes pauses the movement part until your doctor clears you to start.</p>
          <p className="small muted">Answered {parqAnswered} of {ASSESSMENT_QUESTIONS.parq.length} questions.</p>
          {ASSESSMENT_QUESTIONS.parq.map((q, i) => (
            <fieldset
              key={q}
              ref={(el) => { parqRefs.current[q] = el; }}
              tabIndex={-1}
              style={{
                border: `2px solid ${stepError && !parqAnswers[q] ? '#c0392b' : '#d7e3ee'}`,
                borderRadius: 12, padding: '10px 12px', margin: '10px 0',
              }}
            >
              <legend style={{ fontWeight: 600, padding: '0 4px' }}>{i + 1}. {q}</legend>
              <div className="row">
                <button
                  type="button"
                  aria-pressed={parqAnswers[q] === 'yes'}
                  onClick={() => { setParqAnswers((prev) => ({ ...prev, [q]: 'yes' })); setStepError(''); }}
                  style={{ flex: '1 1 120px', minHeight: 52, ...(parqAnswers[q] === 'yes' ? { background: '#124571', color: '#fff' } : {}) }}
                >
                  {parqAnswers[q] === 'yes' ? '✓ Yes' : 'Yes'}
                </button>
                <button
                  type="button"
                  aria-pressed={parqAnswers[q] === 'no'}
                  onClick={() => { setParqAnswers((prev) => ({ ...prev, [q]: 'no' })); setStepError(''); }}
                  style={{ flex: '1 1 120px', minHeight: 52, ...(parqAnswers[q] === 'no' ? { background: '#124571', color: '#fff' } : {}) }}
                >
                  {parqAnswers[q] === 'no' ? '✓ No' : 'No'}
                </button>
              </div>
            </fieldset>
          ))}
          <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>Health flags that change your plan</p>
          <p className="small muted">Pick any that apply, tap again to unpick. Some repeat the questions above on purpose: the questions check safety, and these flags tell the app which moves to swap out or change.</p>
          <div className="row">
            {['High blood pressure', 'Diabetes', 'Pregnancy', 'Heart condition', 'Osteoporosis', 'Recent injury or surgery', 'Knee pain', 'Back pain'].map((f) => (
              <button key={f} type="button" aria-pressed={flags.includes(f)} onClick={() => toggle(flags, f, setFlags)} style={{ flex: '1 1 180px', ...(flags.includes(f) ? { background: '#124571', color: '#fff' } : {}) }}>
                {flags.includes(f) ? '✓ ' : ''}{f}
              </button>
            ))}
          </div>
          {flags.length > 0 && (
            <div className="notice" style={{ marginTop: 14 }}>
              <p style={{ margin: '2px 0' }}><strong>What these flags change:</strong> the app swaps out or changes moves that clash with these notes, and Derek reviews them when he reviews your assessment.</p>
              <ContraList flags={flags} />
            </div>
          )}
          {needsClearance && (
            <div className="notice" style={{ marginTop: 14 }} role="alert">
              <p><strong>You answered yes to {parqYes.length} health question{parqYes.length === 1 ? '' : 's'}.</strong> Talk to your doctor before the movement part, and only carry on once your doctor clears you to start training. Derek cannot clear you himself, and he cannot fix, treat, or diagnose pain or a health condition.</p>
              <p>Has your doctor cleared you to start training?</p>
              <div className="row">
                <button
                  type="button"
                  aria-pressed={doctorCleared === true}
                  onClick={() => { setDoctorCleared(true); setStepError(''); }}
                  style={{ flex: '1 1 220px', ...(doctorCleared === true ? { background: '#124571', color: '#fff' } : {}) }}
                >
                  {doctorCleared === true ? '✓ ' : ''}Yes, my doctor cleared me
                </button>
                <button
                  type="button"
                  aria-pressed={doctorCleared === false}
                  onClick={() => setDoctorCleared(false)}
                  style={{ flex: '1 1 140px', ...(doctorCleared === false ? { background: '#124571', color: '#fff' } : {}) }}
                >
                  {doctorCleared === false ? '✓ ' : ''}Not yet
                </button>
              </div>
              {doctorCleared === false && (
                <p style={{ marginTop: 10 }}>Pause here and talk to your doctor first. You do not need to start over: your answers stay saved on this device. Come back after your doctor clears you, tap "Yes, my doctor cleared me," and carry on where you left off.</p>
              )}
              {doctorCleared === true && (
                <p style={{ marginTop: 10 }}>Thank you. Derek will see your yes answers and your doctor clearance when he reviews your assessment, and he will adjust your plan himself.</p>
              )}
            </div>
          )}
          {stepError && <div className="error" role="alert">{stepError}</div>}
          <div className="row" style={{ marginTop: 14 }}>
            <button className="primary" onClick={nextFromHealth} style={{ flex: '1 1 260px', minHeight: 56 }}>
              Next: Step 2, your goals and history
            </button>
          </div>
          {!parqComplete && (
            <p className="small muted">Tap Yes or No for every question above to carry on. {ASSESSMENT_QUESTIONS.parq.length - parqAnswered} left.</p>
          )}
          {parqComplete && needsClearance && doctorCleared !== true && (
            <p className="small muted">This step opens once your doctor clears you to start training. Your answers stay saved on this device until then.</p>
          )}
        </div>
      )}

      {step === 1 && (
        <div>
          <h3>Step 2 of 3: Goals and history</h3>
          <p>Derek reads these answers when he reviews your assessment. Short answers are fine, and every writing box on this step is optional. Leave a box blank if you have nothing to add. The only picks Derek needs here are your equipment, below.</p>
          <label htmlFor="a-goal">What is your main goal for the next 12 weeks? (optional)</label>
          {(doc.goals[0]?.label || doc.mainGoal) && (
            <p className="small muted">You already picked: {doc.goals[0]?.label || doc.mainGoal}. Add detail here, or write a different goal. Leave this blank to keep the goal you picked.</p>
          )}
          <textarea maxLength={1000} id="a-goal" rows={2} value={answers.mainGoal12Weeks} onChange={(e) => setAnswer('mainGoal12Weeks', e.target.value)} placeholder="In your own words, for example: get stronger and keep up with my grandkids." />
          <CharCount value={answers.mainGoal12Weeks} max={1000} />
          <label htmlFor="a-history">What is your health and training history? (optional)</label>
          <textarea maxLength={1000} id="a-history" rows={3} value={answers.healthAndTrainingHistory} onChange={(e) => setAnswer('healthAndTrainingHistory', e.target.value)} placeholder="Anything Derek should know about your health and what training you have done over the years." />
          <CharCount value={answers.healthAndTrainingHistory} max={1000} />
          <label htmlFor="a-age-main">Age (optional)</label>
          <p className="small muted">Age helps Derek place you safely. Leave it blank if you prefer not to say; placement still works from your screen, balance, and health flags.</p>
          <input id="a-age-main" inputMode="numeric" value={age} onChange={(e) => { setAge(e.target.value); setStepError(''); }} placeholder="e.g. 45" maxLength={3} style={{ maxWidth: 160 }} />
          <label htmlFor="a-experience">Training experience</label>
          <select id="a-experience" value={experience} onChange={(e) => setExperience(e.target.value as never)}>
            <option value="new">New to training</option>
            <option value="some">Some experience</option>
            <option value="regular">Train regularly</option>
          </select>
          <label htmlFor="a-years">How long have you trained?</label>
          <p className="small muted">Pick what fits best. Derek checks this with you when he reviews your assessment, so it does not have to be exact.</p>
          <select id="a-years" value={years} onChange={(e) => setYears(e.target.value as never)}>
            <option value="under1">Less than 1 year</option>
            <option value="1to3">1 to 3 years</option>
            <option value="over3">More than 3 years</option>
          </select>
          {((experience === 'new' && years !== 'under1') || (experience === 'regular' && years === 'under1')) && (
            <p className="notice" role="status">Quick check: you picked {experience === 'new' ? '"New to training"' : '"Train regularly"'} and {years === 'under1' ? '"Less than 1 year"' : years === '1to3' ? '"1 to 3 years"' : '"More than 3 years"'}. If one of those is a mis-tap, fix it above. If both are true, carry on: Derek checks this with you when he reviews your assessment.</p>
          )}
          <label htmlFor="a-background">What have you done before? (optional)</label>
          <textarea maxLength={1000} id="a-background" rows={2} value={answers.trainingBackground} onChange={(e) => setAnswer('trainingBackground', e.target.value)} placeholder="For example: walking, classes, weights at a gym, sports, physical work. Or: nothing yet, this is new." />
          <CharCount value={answers.trainingBackground} max={1000} />
          <label htmlFor="a-aches">Do you have any aches, pains, or old injuries Derek should know about? (optional)</label>
          <textarea maxLength={1000} id="a-aches" rows={2} value={answers.achesPainsInjuries} onChange={(e) => setAnswer('achesPainsInjuries', e.target.value)} placeholder="Where it is, how long it has been there, and what makes it better or worse. Derek cannot fix, treat, or diagnose pain, but he will adjust your plan around it." />
          <CharCount value={answers.achesPainsInjuries} max={1000} />
          <label htmlFor="a-health-note">Anything else about your health Derek should know? (optional)</label>
          <p className="small muted">You already answered the health questions and picked any health flags in Step 1, so you do not need to list those again. Add detail here only if it helps, like a condition you are managing or medicine that affects exercise.</p>
          <textarea maxLength={1000} id="a-health-note" rows={2} value={answers.healthNote} onChange={(e) => setAnswer('healthNote', e.target.value)} placeholder="Optional. For sharp, new, or worsening pain, see a doctor or physical therapist." />
          <CharCount value={answers.healthNote} max={1000} />
          <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>What do you want to focus on?</p>
          <p className="small muted">Slide each one from 1 (not a focus) to 5 (a big focus). Leaving them all at 3 is fine.</p>
          {FOCUS_AREAS.map((f) => (
            <div key={f.id} className="focus-slider">
              <label htmlFor={`focus-${f.id}`}>
                <span>{f.label}</span>
                <span className="focus-value">{focus[f.id] || 3} of 5</span>
              </label>
              <input id={`focus-${f.id}`} type="range" min={1} max={5} step={1} value={focus[f.id] || 3} aria-label={`${f.label}, ${focus[f.id] || 3} of 5`} onChange={(e) => setFocus((p) => ({ ...p, [f.id]: Number(e.target.value) }))} />
              <div className="range-labels" aria-hidden>
                <span>1, not a focus</span>
                <span>5, a big focus</span>
              </div>
            </div>
          ))}
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 400, minHeight: 52 }}>
            <input type="checkbox" checked={socialPerm} onChange={(e) => setSocialPerm(e.target.checked)} />
            <span>Derek may ask to share my progress or photos in his posts. He will still check with me first, every time. Leave this unticked to say no. You can change this any time in Settings, under Privacy and sharing.</span>
          </label>
          <div ref={equipmentRef}>
            <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>What equipment do you have?</p>
            <p className="small muted">Pick everything you can use at home or at the gym. Your workouts swap out moves you cannot do. No cable machine, no cable row: you get a different row instead. Only pick gear you really have.</p>
            <div className="equip-list">
              {EQUIPMENT_OPTIONS.map((e) => (
                <label key={e} style={{ minHeight: 52 }}>
                  <input
                    type="checkbox"
                    checked={equipment.includes(e)}
                    onChange={() => { setEquipment((prev) => toggleEquipmentList(prev, e)); setStepError(''); }}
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
                <button onClick={() => { setEquipment(['Bodyweight only']); setStepError(''); }}>I have no gear: Bodyweight only</button>
              </div>
            ) : (
              <p className="small muted">Picked: {equipment.join(', ')}.</p>
            )}
          </div>
          <label htmlFor="a-other-equipment">Any other equipment, at home or at the gym? (optional)</label>
          <input id="a-other-equipment" maxLength={200} value={answers.otherEquipment} onChange={(e) => setAnswer('otherEquipment', e.target.value)} placeholder="Optional. Anything not on the list above." />
          <label htmlFor="a-space">What space do you have to train in? (optional)</label>
          <textarea maxLength={1000} id="a-space" rows={2} value={answers.trainingSpace} onChange={(e) => setAnswer('trainingSpace', e.target.value)} placeholder="For example: a corner of the living room, a garage, or a gym. Note anything in the way, like low ceilings or no wall space." />
          <CharCount value={answers.trainingSpace} max={1000} />
          <label htmlFor="a-weekly-time">How much time can you train each week, and on which days? (optional)</label>
          <textarea maxLength={1000} id="a-weekly-time" rows={2} value={answers.weeklyTimeAndDays} onChange={(e) => setAnswer('weeklyTimeAndDays', e.target.value)} placeholder="For example: 30 minutes on Monday, Wednesday, and Friday mornings. Be honest about what fits your week." />
          <CharCount value={answers.weeklyTimeAndDays} max={1000} />
          <details open={bodyOpen} onToggle={(e) => setBodyOpen((e.target as HTMLDetailsElement).open)}>
            <summary>Body details (optional, tap to open)</summary>
            <p className="small muted">These help Derek set your nutrition numbers and starting point. Leave any of them blank if you prefer not to say.</p>
            <div className="grid2">
              <div>
                <label htmlFor="a-sex">Sex (for nutrition numbers)</label>
                <select id="a-sex" value={sex} onChange={(e) => setSex(e.target.value)}>
                  <option value="">Prefer not to say</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                </select>
              </div>
              <div>
                <label htmlFor="a-height">Height in inches (5 foot 6 is 66)</label>
                <input id="a-height" inputMode="decimal" value={height} onChange={(e) => { setHeight(e.target.value); setStepError(''); }} placeholder="e.g. 66" maxLength={5} />
              </div>
              <div>
                <label htmlFor="a-weight">Weight in pounds</label>
                <input id="a-weight" inputMode="decimal" value={weight} onChange={(e) => { setWeight(e.target.value); setStepError(''); }} placeholder="e.g. 190" maxLength={6} />
              </div>
              <div>
                <label htmlFor="a-goalw">Goal weight in pounds</label>
                <input id="a-goalw" inputMode="decimal" value={goalWeight} onChange={(e) => { setGoalWeight(e.target.value); setStepError(''); }} placeholder="e.g. 165" maxLength={6} />
              </div>
            </div>
          </details>
          {stepError && <div className="error" role="alert">{stepError}</div>}
          <div className="row" style={{ marginTop: 14 }}>
            <button className="primary" onClick={nextFromGoals} style={{ flex: '1 1 260px', minHeight: 56 }}>Next: Step 3, movement screen</button>
            <button onClick={() => { setStepError(''); setStep(0); }} style={{ flex: '1 1 200px' }}>Back to Step 1: health screen</button>
          </div>
          <p className="small muted">Going back does not lose your answers. They save on this device as you type.</p>
        </div>
      )}

      {step === 2 && (
        <div>
          <h3>Step 3 of 3: Movement screen</h3>
          <p>Do an overhead squat, a single-leg squat, and a postural check, meaning how you stand, or watch Derek do them and mark what you see. Pick every pattern you notice.</p>
          <p className="notice"><strong>Stay safe:</strong> stand near a chair or wall you can hold. Stop any move that hurts or makes you dizzy. Skipping a move is fine. Tap "I skipped some moves" below and tell Derek what happened in the note at the bottom of this step.</p>
          <p className="small muted"><strong>Filming yourself is optional.</strong> You do not need a video to finish, and there is no upload button here. If you want Derek to see your form, prop your phone where your whole body fits in the frame, film the overhead squat and single-leg squat, and email the video to <a href="mailto:activelifepersonal@gmail.com">activelifepersonal@gmail.com</a> with your name and the week in the subject, like: Your Name - Week 1 Assessment. Or wait: Derek will ask if he needs it.</p>
          <h3 style={{ marginTop: 16 }}>Watch how to do it</h3>
          <p className="small muted">One example per move. Open one to see it.</p>
          {ASSESSMENT_EXAMPLES.map((ex) => (
            <details className="card" key={ex.id}>
              <summary>{ex.title}</summary>
              {ex.whatToDo.map((s, i) => (
                <p key={i}>· {s}</p>
              ))}
              <p><strong>Good form:</strong> {ex.goodForm}</p>
              <ExampleVideo src={ex.videoUrl} label={`Derek shows the ${ex.title.toLowerCase()}.`} />
            </details>
          ))}
          <h3 style={{ marginTop: 16 }}>What did you notice?</h3>
          <p className="small muted">Tap every pattern you saw, in yourself or in a mirror or video. Tap again to unpick. If you are not sure about one, pick it and Derek will check. He reviews every assessment before your plan starts.</p>
          <div className="row">
            {FINDING_LABELS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={findings.includes(f.id)}
                onClick={() => {
                  setFindings((prev) => (prev.includes(f.id) ? prev.filter((x) => x !== f.id) : [...prev, f.id]));
                  setCleanScreen(false);
                  setStepError('');
                }}
                style={{ flex: '1 1 260px', textAlign: 'left', ...(findings.includes(f.id) ? { background: '#124571', color: '#fff' } : {}) }}
              >
                {findings.includes(f.id) ? '✓ ' : ''}{f.label}
              </button>
            ))}
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button
              type="button"
              aria-pressed={cleanScreen && findings.length === 0}
              onClick={() => { setFindings([]); setCleanScreen(true); setStepError(''); }}
              style={{ flex: '1 1 280px', ...(cleanScreen && findings.length === 0 ? { background: '#124571', color: '#fff' } : {}) }}
            >
              {cleanScreen && findings.length === 0 ? '✓ ' : ''}None of these in the moves I did
            </button>
            <button
              type="button"
              aria-pressed={skippedMoves}
              onClick={() => { setSkippedMoves((v) => !v); setStepError(''); setConfirmFinish(false); }}
              style={{ flex: '1 1 280px', ...(skippedMoves ? { background: '#124571', color: '#fff' } : {}) }}
            >
              {skippedMoves ? '✓ ' : ''}I skipped some moves, or could not do them
            </button>
          </div>
          <p className="small muted" role="status">
            {findings.length > 0
              ? `${findings.length} pattern${findings.length === 1 ? '' : 's'} picked. Derek will review ${findings.length === 1 ? 'it' : 'them'} and build your warm-up around ${findings.length === 1 ? 'it' : 'them'}.`
              : skippedMoves
                ? 'Skipped moves noted. That is fine and safe. Tell Derek which move and why in the note below, and he will adjust your plan.'
                : cleanScreen
                  ? 'Clean screen picked for the moves you did. Derek still reviews it before your plan starts.'
                  : 'Nothing picked yet. Pick the patterns you noticed, tap "None of these in the moves I did", or tap "I skipped some moves" so Derek knows what happened.'}
          </p>
          <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>How did the moves look overall?</p>
          <p className="small muted">Only rate a move you actually tried. The hinge (bending at the hips) and push moves are not in the examples above, so "I did not try this" is an honest answer for those. Not sure how it looked? Leave it on Okay and say so in the note below. Derek checks your movement himself before your plan starts, so this is a starting guess, not a grade.</p>
          <div className="grid2">
            <div>
              <label htmlFor="a-squat">Squat form</label>
              <select id="a-squat" value={squat} onChange={(e) => setSquat(e.target.value as FormPick)}>
                <option value="good">Good</option>
                <option value="ok">Okay</option>
                <option value="poor">Needs work</option>
                <option value="not-tried">I did not try this</option>
              </select>
            </div>
            <div>
              <label htmlFor="a-hinge">Hinge form (bending at the hips, like a deadlift)</label>
              <select id="a-hinge" value={hinge} onChange={(e) => setHinge(e.target.value as FormPick)}>
                <option value="good">Good</option>
                <option value="ok">Okay</option>
                <option value="poor">Needs work</option>
                <option value="not-tried">I did not try this</option>
              </select>
            </div>
            <div>
              <label htmlFor="a-bench">Push form (like a bench press or push-up)</label>
              <select id="a-bench" value={bench} onChange={(e) => setBench(e.target.value as FormPick)}>
                <option value="good">Good</option>
                <option value="ok">Okay</option>
                <option value="poor">Needs work</option>
                <option value="not-tried">I did not try this</option>
              </select>
            </div>
          </div>
          <h3 style={{ marginTop: 16 }}>Balance baseline (general check)</h3>
          <p className="small muted">A baseline is your starting number, so you can see change later. Stand near something stable, eyes open, and lift one foot just off the floor. Time it with a phone stopwatch on a chair, ask someone to time you, or count seconds out loud: a close count is fine; this is a starting number, not a test you can fail. Stop the count when your foot touches down or you grab support, and stop at once if you feel unsteady. Leave a side blank if you did not measure it. Blank means not measured, not zero seconds, and it does not count against you or lock your workouts on its own.</p>
          <div className="grid2">
            <div>
              <label htmlFor="a-bal-l">Left leg (seconds)</label>
              <input id="a-bal-l" inputMode="decimal" value={balL} onChange={(e) => { setBalL(e.target.value); setStepError(''); }} placeholder="e.g. 12" maxLength={6} />
            </div>
            <div>
              <label htmlFor="a-bal-r">Right leg (seconds)</label>
              <input id="a-bal-r" inputMode="decimal" value={balR} onChange={(e) => { setBalR(e.target.value); setStepError(''); }} placeholder="e.g. 9" maxLength={6} />
            </div>
          </div>
          <label htmlFor="a-movement-note">Anything Derek should know about the movement screen? (optional)</label>
          <textarea
            id="a-movement-note"
            rows={2}
            maxLength={1000}
            value={answers.movementNote || ''}
            onChange={(e) => setAnswer('movementNote', e.target.value)}
            placeholder="For example: I skipped the single-leg squat, my knee hurt. Or: I was not sure what to look for."
          />
          <CharCount value={answers.movementNote || ''} max={1000} />
          {stepError && <div className="error" role="alert">{stepError}</div>}
          {confirmFinish && (
            <div className="notice" role="alert" style={{ marginTop: 14 }}>
              <p style={{ margin: '0 0 8px' }}><strong>Send this assessment to Derek?</strong> {findings.length > 0 ? `You picked ${findings.length} movement pattern${findings.length === 1 ? '' : 's'} for him to review.` : skippedMoves ? 'You noted that you skipped some moves, and that is fine.' : 'You marked the moves you did as clean.'} Equipment: {equipment.join(', ')}. Your workouts unlock once Derek approves it. Changing answers after this means retaking the assessment, and your workouts lock again until he reviews the new one.</p>
              <div className="row">
                <button disabled={finishing} onClick={() => setConfirmFinish(false)} style={{ flex: '1 1 200px' }}>Go back and check my answers</button>
              </div>
              <p className="small muted" style={{ margin: '8px 0 0' }}>Ready? Tap "Yes, send to Derek" below.</p>
            </div>
          )}
          <div className="row" style={{ marginTop: 14 }}>
            <button className="primary" disabled={finishing} onClick={finish} style={{ flex: '1 1 260px', minHeight: 56 }}>
              {finishing ? 'Saving your assessment, please wait…' : confirmFinish ? 'Yes, send to Derek' : 'Finish my assessment'}
            </button>
            <button disabled={finishing} onClick={() => { setStepError(''); setConfirmFinish(false); setStep(1); }} style={{ flex: '1 1 220px' }}>Back to Step 2: goals and history</button>
          </div>
          <p className="small muted">Finishing sends this to Derek for review. Your workouts unlock once he approves it. Going back does not lose your answers.</p>
        </div>
      )}
    </div>
  );
}
