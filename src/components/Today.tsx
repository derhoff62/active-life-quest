import { useState } from 'react';
import type { Ctx } from '../App';
import * as api from '../lib/api';
import * as dataLib from '../lib/data';
import * as storeLib from '../lib/store';
import { PHASES, WORKOUTS, CORE_BALANCE_WORKOUT, CORE_BALANCE_LIGHT_WORKOUT, WEEK13, CLASS_GOOD_FOR, GOAL_TYPES, planForPick, resolveSessionExercises, applyClassFocusToSession, applyWeekStepToSession, fitExercisesToMinutes, weekStepFor, foodQuestForDate, DELOAD_LINE, JARGON_GLOSSES, CONTRAINDICATIONS } from '../lib/data';
import { phaseForDoc, recoveryScore, levelForXp, titleForLevel, metCompanionIds, currentWeekForDoc, checkinPreferenceText, checkinFrequenciesForMode, normalizeCheckinFrequency, loggedToday, isTodayLocal, todayDayKey, yesterdayDayKey, awardBadges, streakDaysForDoc, awardStreakBonuses, messageXpEarnedToday, lastLoggedLabel, cardioCreditedSum, hasApprovedRetest, pendingRetests, assessmentApproved, assessmentPending, hasFullAccess, volumeTierForDoc, volumeChoiceForDoc, applyRecoveryToExercises, recoveryPartsLine, latestWorkout, lastSplitIndex, DAILY_UNLOCK_LEVELS, dailyUnlocked, monthlyChallengeForDoc, weekLabelForDoc, isDeloadForDoc, truePrCount, correctiveBlockActive, CORRECTIVE_BLOCK_LINE, correctivePlanForDoc, latestWorkoutSplitGroups } from '../lib/store';
import { stretchForWeek, nextRetestWeek, nextBossWeek, nextRetestLabel, nextBossLabel } from '../lib/yearPlan';
import type { AssessmentVideo } from '../lib/store';
import GuardianAvatar from './GuardianAvatar';
import GuidedToday from './GuidedToday';
import { guidedTodaySteps } from '../lib/guidedToday';
import AttentionBadge from './AttentionBadge';
import { retestDue, unreadCount, mainGoalType } from '../lib/badges';
import GuardianEmote, { EMOTES } from './GuardianEmote';
import Faq from './Faq';
import { autoMood } from '../lib/mood';


// Must-fix slice (Dec 19, 2026 audit items 1, 3, 8, 10): new
// data/store interfaces read defensively through the namespaces, so
// this file typechecks before those slices land and uses them when
// they do. Same parsing as Workouts.tsx.
const dataAny = dataLib as unknown as Record<string, unknown>;
const storeAny = storeLib as unknown as Record<string, unknown>;
function callAny(fn: unknown, ...args: unknown[]): unknown {
  if (typeof fn !== 'function') return undefined;
  try { return (fn as (...a: unknown[]) => unknown)(...args); } catch { return undefined; }
}

export default function Today({ ctx }: { ctx: Ctx }) {
  const { doc, update, go, toast } = ctx;
  const [msgMode, setMsgMode] = useState<'question' | 'message'>('question');
  const [msgBody, setMsgBody] = useState('');
  const [checkinNote, setCheckinNote] = useState('');
  const [checkinMsg, setCheckinMsg] = useState('');
  const [energy, setEnergy] = useState(7);
  const [soreness, setSoreness] = useState(3);
  const [goalPick, setGoalPick] = useState('');
  const [goalWhy, setGoalWhy] = useState('');
  const [goalMsg, setGoalMsg] = useState('');
  const [msgVideoFile, setMsgVideoFile] = useState<File | null>(null);
  const [msgVideoPreview, setMsgVideoPreview] = useState('');
  const [msgVideoUploading, setMsgVideoUploading] = useState(false);
  const [msgVideoMsg, setMsgVideoMsg] = useState('');
  const [msgVideoError, setMsgVideoError] = useState('');
  const [msgVideo, setMsgVideo] = useState<AssessmentVideo | null>(null);
  const [callWhen, setCallWhen] = useState('');
  const [callTopic, setCallTopic] = useState('');
  const [callMsg, setCallMsg] = useState('');
  // Short busy guard on the once-a-day XP buttons: the form disappears
  // after the first tap, but a fast double-tap before React re-renders
  // could log twice. Disabled + "Saving…" also tells the client the tap
  // landed, instead of the button sitting still.
  const [checkinBusy, setCheckinBusy] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [questBusy, setQuestBusy] = useState(false);

  const phase = phaseForDoc(doc);
  const phaseInfo = PHASES.find((p) => p.phase === phase);
  // Next workout rotates through the phase workouts instead of always
  // showing Day 1, even after many workouts.
  const phaseWorkouts = WORKOUTS.filter((w) => w.phase === phase && (w.id === 'day1-first' || w.id === `p${phase}a` || w.id === `p${phase}b`));
  // Latest workout by DATE, not insertion order: a backdated workout
  // logged later must not rewind the next-workout rotation.
  const lastWorkoutId = latestWorkout(doc) ? String(latestWorkout(doc)!.workoutId || '') : '';
  const lastIdx = phaseWorkouts.findIndex((w) => w.id === lastWorkoutId);
  const plan = planForPick(doc.trainingDays || 3, phase, doc.trainingStyle || 'full-body', (doc.sessionMinutes || 30) as 30 | 45 | 60);
  const nextWorkout =
    doc.workouts.length === 0
      ? WORKOUTS.find((w) => w.id === 'day1-first')
      : (() => {
          const idx = lastSplitIndex(doc, plan.split.days, plan.style);
          const next = plan.split.days[(idx + 1) % plan.split.days.length];
          return WORKOUTS.find((w) => w.id === next.workoutId)
            || (next.workoutId === 'core-balance-mobility' ? CORE_BALANCE_WORKOUT : undefined)
            || (next.workoutId === 'core-balance-mobility-light' ? CORE_BALANCE_LIGHT_WORKOUT : undefined)
            || phaseWorkouts[(lastIdx + 1) % Math.max(1, phaseWorkouts.length)];
        })();
  const unfinished = doc.sessions;
  const week12Done = hasApprovedRetest(doc, 12);
  // Where you are in this stretch, and results so far, not
  // just XP. Waist change comes from first vs latest measurement.
  const yearWeek = currentWeekForDoc(doc);
  const { stretch: yearStretch, isReview } = stretchForWeek(yearWeek);
  const yearDoneRetests = new Set(doc.retests.map((r) => (r as { week?: number }).week || 0));
  const yearNextRetest = nextRetestWeek(yearWeek, yearDoneRetests);
  const yearBeatenBossWeeks = new Set(
    Object.entries(doc.bossHp || {}).filter(([, hp]) => hp <= 0).map(([id]) => Number(id.replace('boss-week-', ''))),
  );
  const yearNextBoss = nextBossWeek(yearWeek, yearBeatenBossWeeks);
  const yearCardioTotal = cardioCreditedSum(doc.cardio);
  const yearStreak = streakDaysForDoc(doc);
  const yearWaists = (doc.measurements || []).map((m) => Number((m as { waist?: string }).waist || 0)).filter((w) => w > 0);
  const yearWaistChange = yearWaists.length >= 2 ? yearWaists[yearWaists.length - 1] - yearWaists[0] : null;
  const yearChallenge = monthlyChallengeForDoc(doc);
  // Today journey features. All read-only: no XP, no badges, no
  // programming changes. Guarded against empty arrays throughout.
  const firstWeekWorkoutDone = (doc.workouts || []).length > 0;
  const firstWeekCheckinDone = (doc.checkins || []).length > 0;
  const firstWeekBalanceDone = (doc.balanceTests || []).length > 0 || ((doc.balanceBaseline?.left || 0) > 0 || (doc.balanceBaseline?.right || 0) > 0);
  const firstWeekDoneCount = [firstWeekWorkoutDone, firstWeekCheckinDone, firstWeekBalanceDone].filter(Boolean).length;
  // Local days, not UTC: a check-in logged late evening Pacific is
  // today, and yesterday is yesterday, on the device clock.
  const todayStr = todayDayKey();
  const yesterdayStr = yesterdayDayKey();
  const checkinDates = (doc.checkins || []).map((c) => String(c.date || '').slice(0, 10));
  const missedYesterday =
    checkinDates.length > 0 && !checkinDates.includes(yesterdayStr) && !checkinDates.includes(todayStr);
  const lastSleep = doc.sleep[doc.sleep.length - 1] as { hours?: number } | undefined;
  // Recovery score comes from the last check-in you actually logged, not
  // from the slider positions. Until the first check-in, it uses last
  // night's sleep and a neutral middle for energy and soreness.
  const lastCheckin = doc.checkins[doc.checkins.length - 1] as { energy?: number; sleepHours?: number; soreness?: number } | undefined;
  // Check-in adaptive volume: today's workout follows the last
  // check-in (today, or yesterday). See volumeTierForDoc in store.ts.
  const vol = volumeTierForDoc(doc);
  const painFlag = (() => {
    const r = callAny(storeAny.painFlagForDoc, doc);
    if (r && typeof r === 'object') {
      const o = r as Record<string, unknown>;
      if (o.active) { const baseLine = typeof o.line === 'string' && o.line ? o.line : 'You noted pain. Sharp, new, or worsening pain: stop and see a doctor or physical therapist, and tell Derek.'; return { active: true, line: /quest/i.test(baseLine) ? baseLine : `${baseLine} No quest, cardio, or corrective work today either.` }; }
      if (o.active === false && vol.tier !== 'pain') return { active: false, line: '' };
    }
    return vol.tier === 'pain'
      ? { active: true, line: 'You noted sharp, new, or worsening pain. Stop and see a doctor or physical therapist, and tell Derek. No workout, quest, cardio, or corrective work today.' }
      : { active: false, line: '' };
  })();
  const estFor = (w: { minutes: number; phase?: number; exercises?: Parameters<typeof resolveSessionExercises>[0] } | undefined | null): number => {
    if (!w) return 0;
    const cap = doc.sessionMinutes || 30;
    let corr = 0;
    try { corr = correctivePlanForDoc(doc, cap).inWorkoutMinutes || 0; } catch { corr = 0; }
    let exercises = w.exercises
      ? resolveSessionExercises(w.exercises, doc.equipment, [...(doc.dislikedExercises || []), ...(doc.hurtExercises || [])])
          .filter((i) => !i.resolved.unavailable)
          .map((i) => i.resolved.exercise)
      : [];
    const wPhase = w.phase || phase;
    exercises = applyClassFocusToSession(exercises, doc.guardian?.classId, wPhase, cap, corr);
    const { weekInStretch } = stretchForWeek(currentWeekForDoc(doc));
    exercises = applyWeekStepToSession(exercises, wPhase, weekStepFor(weekInStretch).setsDelta, cap, corr);
    exercises = fitExercisesToMinutes(exercises, wPhase, cap, corr);
    // Minutes preview matches the adjusted dose on a low sleep,
    // energy, or recovery day, compounds kept.
    exercises = applyRecoveryToExercises(exercises, vol.tier, volumeChoiceForDoc(doc, vol)).exercises;
    const r = callAny(dataAny.estimatedWorkoutMinutes, { ...w, exercises }, { correctiveMinutes: corr, sessionMinutes: cap });
    if (typeof r === 'number' && r > 0) return Math.round(r);
    return Math.min(cap, Math.round(w.minutes));
  };
  const zone2Line = (() => {
    const r = callAny(storeAny.zone2TargetForDoc, doc);
    if (typeof r === 'string' && r) return r;
    if (r && typeof r === 'object') {
      const o = r as Record<string, unknown>;
      if (typeof o.line === 'string' && o.line) return o.line;
      const lo = Number(o.min ?? o.low ?? o.minutes ?? 0);
      if (lo > 0) return `Zone 2 target: about ${lo} minutes a week, easy enough to talk in full sentences.`;
    }
    return 'Cardio target: build toward 150 to 300 minutes a week, easy enough to talk in full sentences.';
  })();
  const contraLines = (() => {
    const flags = [...(doc.healthFlags || []), ...(doc.contraindications || [])];
    if (!flags.length) return [] as string[];
    const rules = callAny(dataAny.contraindicationRulesFor, flags);
    const out: string[] = [];
    if (rules && typeof rules === 'object') {
      const o = rules as Record<string, unknown>;
      for (const key of ['actions', 'actionLines', 'lines', 'reasons', 'notes', 'summary']) {
        const v = o[key];
        if (Array.isArray(v)) for (const x of v) { if (typeof x === 'string' && x) out.push(x); else if (x && typeof x === 'object' && typeof (x as Record<string, unknown>).action === 'string') out.push(String((x as Record<string, unknown>).action)); }
        else if (typeof v === 'string' && v) out.push(v);
      }
      if (o.noFoamRoll) out.push('No foam rolling for your health flags. Your corrective work shows the no-roller version.');
      if (o.noSupine || o.avoidSupine) out.push('No lying on your back or stomach. Standing or seated versions are swapped in.');
      if (o.noTwist || o.noLoadedTwist || o.avoidTwist || o.avoidLoadedTwist) out.push('No twisting under load. A steadier core move is swapped in.');
      if (o.noProne) out.push('No lying face down. Standing or seated versions are swapped in.');
      if (o.noHighImpact) out.push('No high impact moves like jumps or swings. Lower impact versions are swapped in.');
      if (o.noFloorTransfer) out.push('No getting down to the floor and back up as part of a move. Seated or standing versions with chair support are shown instead.');
    }
    if (!out.length) {
      const lower = flags.map((x) => x.toLowerCase());
      for (const c of CONTRAINDICATIONS) {
        if (lower.some((x) => x.includes(c.flag.toLowerCase()) || c.flag.toLowerCase().includes(x))) out.push(c.action);
      }
    }
    return [...new Set(out)];
  })();
  const restCopy = (doc.trainingDays || 3) >= 4 && doc.trainingStyle && doc.trainingStyle !== 'full-body'
    ? 'Each muscle group rests before it trains hard again, with some overlap on back to back days.'
    : (doc.trainingDays || 3) >= 4
      ? 'Full-body at 4 or 5 days trains the same muscles on back to back days, so it cannot fit 1 to 2 rest days between every strength day. Train shows the spacing warning and the rest gate.'
      : 'Take 1 to 2 rest days between strength days.';
  const rec = recoveryScore(
    lastCheckin?.sleepHours ?? lastSleep?.hours ?? 7,
    lastCheckin?.soreness ?? 3,
    lastCheckin?.energy ?? 7,
    !!lastCheckin,
  );
  const level = levelForXp(doc.xp);
  // Today's face: the auto mood (how they are doing) wins over the
  // picked default mood; null means no rule fired, so the avatar
  // falls back to the picked mood. Computed once, used for the face
  // and for the caption under it.
  const moodToday = autoMood(doc);
  // XP into the current level: thresholds are 100, 125, 150, ... per level.
  let xpIntoLevel = doc.xp;
  let needForNext = 100;
  for (let l = 1; l < level; l += 1) {
    xpIntoLevel -= 100 + (l - 1) * 25;
  }
  needForNext = 100 + (level - 1) * 25;
  const xpPct = Math.min(100, Math.max(0, (xpIntoLevel / needForNext) * 100));

  const met = metCompanionIds(doc);

  // Attention badges (Derek, Nov 28, 2026): every section starts
  // closed, so a summary carries a badge only when something in it
  // needs doing today or is waiting. All from fields already on the
  // doc or already computed above. No wording, XP, or logic changes.
  const heroAttention = assessmentPending(doc) || pendingRetests(doc).length > 0 || retestDue(doc) || !loggedToday(doc.checkins);
  const checkinAttention = !loggedToday(doc.checkins);
  const balanceDoneToday = loggedToday(doc.quests, 'balance-quest');
  // Goal-aware (Derek, Nov 28, 2026): the daily balance quest badge
  // only fires for balance / move-better goals, or when no goal is
  // set yet. Other goals never name balance, so no badge for them.
  // The quest itself, its XP/mana, and the retest balance
  // measurement are unchanged.
  const balanceGoal = mainGoalType(doc);
  const balanceAttention = !balanceDoneToday && (!balanceGoal || balanceGoal === 'balance' || balanceGoal === 'move-better');
  const stretchDoneToday = loggedToday(doc.quests, 'stretch-quest');
  // Stretch only signals when it can actually be done: below its
  // unlock level the button is disabled, so a badge would point at
  // a task the client cannot do yet.
  const stretchAttention = dailyUnlocked(doc, 'stretch') && !stretchDoneToday;
  const foodDoneToday = loggedToday(doc.quests, 'food-quest');
  const foodSkippedToday = loggedToday(doc.quests, 'food-quest-skip');
  const whereAttention = assessmentPending(doc) || pendingRetests(doc).length > 0 || retestDue(doc) || isDeloadForDoc(doc);
  const messageAttention = unreadCount(doc) > 0 || doc.messages.some((m) => m.kind === 'video-call-request' && m.callStatus !== 'confirmed');
  const goalAttention = doc.goals.length === 0;

  function sendEmote(emoteId: string) {
    const emote = EMOTES.find((e) => e.id === emoteId);
    if (!emote) return;
    const quillBonus = met.has('quill');
    // Messages and emotes together earn at most +10 XP a day, so
    // sending emotes all day cannot farm XP. The emote still sends.
    const gain = Math.max(0, 10 - messageXpEarnedToday(doc, quillBonus ? 10 : 5));
    update((d) => {
      d.messages.unshift({
        id: `m${Date.now()}`,
        kind: 'message',
        body: `Sent an emote: ${emote.text}`,
        date: new Date().toISOString(),
        emote: emote.id,
      });
      d.xp += gain;
    });
    toast('Emote sent.');
  }

  function sendMessage() {
    if (!msgBody.trim()) return;
    const quillBonus = met.has('quill');
    // Same +10 XP a day cap as emotes: the message still sends.
    const gain = Math.max(0, 10 - messageXpEarnedToday(doc, quillBonus ? 10 : 5));
    update((d) => {
      d.messages.unshift({
        id: `m${Date.now()}`,
        kind: msgMode,
        body: msgBody.trim(),
        date: new Date().toISOString(),
        video: msgVideo || undefined,
      });
      d.xp += gain;
    });
    toast('Message sent.');
    setMsgBody('');
    setMsgVideo(null);
  }

  // Recorded video clip attach: pick, preview, upload. Filming is always
  // optional. A failed upload never blocks the check-in or the message.
  function pickClip(file: File | undefined) {
    setMsgVideoMsg('');
    setMsgVideoError('');
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setMsgVideoError('That file is not a video. Pick a video file.');
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      setMsgVideoError('That video is over 100 MB. Pick a shorter clip.');
      return;
    }
    if (msgVideoPreview) URL.revokeObjectURL(msgVideoPreview);
    setMsgVideoFile(file);
    setMsgVideoPreview(URL.createObjectURL(file));
  }

  async function uploadClip() {
    if (!msgVideoFile || msgVideoUploading) return;
    setMsgVideoUploading(true);
    setMsgVideoMsg('');
    setMsgVideoError('');
    try {
      const r = await api.uploadCheckinVideo(msgVideoFile, 'Form-check video', currentWeekForDoc(doc));
      setMsgVideo(r.video);
      setMsgVideoMsg('Video uploaded. It will go with your message.');
      toast('Video uploaded. It will go with your message.');
      if (msgVideoPreview) URL.revokeObjectURL(msgVideoPreview);
      setMsgVideoPreview('');
      setMsgVideoFile(null);
    } catch (e) {
      setMsgVideoError(e instanceof Error ? e.message : 'The video could not be uploaded. You can still send the message without it.');
    } finally {
      setMsgVideoUploading(false);
    }
  }

  function sendCallRequest() {
    if (!callWhen.trim() && !callTopic.trim()) return;
    // One open request at a time: a second request while Derek has not
    // answered the first one just makes a pile in Coach.
    if (doc.messages.some((m) => m.kind === 'video-call-request' && m.callStatus !== 'confirmed')) {
      setCallMsg('You already have a video call request waiting. Derek will reply within one business day.');
      return;
    }
    // Call requests share the same +10 XP a day cap as messages and
    // emotes: the request still sends, it just earns no more XP today.
    const gain = Math.max(0, 10 - messageXpEarnedToday(doc, 5));
    update((d) => {
      d.messages.unshift({
        id: `m${Date.now()}`,
        kind: 'video-call-request',
        body: `Video call request. Times that work: ${callWhen.trim() || 'any time Derek picks'}. What I want to talk about: ${callTopic.trim() || 'my check-in'}.`,
        date: new Date().toISOString(),
        callStatus: 'requested',
      });
      d.xp += gain;
    });
    setCallWhen('');
    setCallTopic('');
    setCallMsg('Request sent. Derek will reply within one business day to set a time and send the call link.');
    toast('Video call request sent.');
  }

  // Guided Today (Dec 19, 2026): the day in the right order. Rest day
  // uses the same rule as Train: same muscle group trained yesterday.
  const guidedSteps = (() => {
    const plannedDay = plan.split.days[(lastSplitIndex(doc, plan.split.days, plan.style) + 1) % plan.split.days.length];
    const lastGroups = latestWorkoutSplitGroups(doc, plan.split.days, plan.style);
    const trainedYesterday = doc.lastWorkoutDate === yesterdayStr;
    const restDay = plan.style === 'ppl' || plan.style === 'upper-lower'
      ? trainedYesterday && lastGroups.includes(plannedDay?.group || '')
      : trainedYesterday;
    const corr = correctivePlanForDoc(doc, doc.sessionMinutes || 30);
    return guidedTodaySteps(doc, {
      assessmentDone: doc.assessmentDone,
      assessmentPending: assessmentPending(doc),
      severeBlock: correctiveBlockActive(doc),
      painActive: painFlag.active,
      painLine: painFlag.line,
      restDay,
      recoveryTier: vol.tier,
      workoutTitle: nextWorkout?.title,
      workoutMinutes: nextWorkout ? estFor(nextWorkout) : undefined,
      correctiveInWorkoutMinutes: corr.inWorkoutMinutes,
      correctiveSeparateMinutes: corr.separateDayMinutes,
      correctiveFullMinutes: corr.fullMinutes,
    });
  })();

  return (
    <div>
      {/* Avatar visible (Derek, Nov 28, 2026): the guardian stays
          visible at the top of Today even when every section is
          collapsed. Small card, avatar + name and level only. The
          hero below stays collapsed by default with its badge. */}
      <div className="card gold-frame">
        <GuardianAvatar guardian={doc.guardian} level={level} size="large" face={moodToday?.face} label={`${doc.guardian ? `${doc.guardian.name} the ${doc.guardian.classId}` : 'Your guardian'} · Level ${level} ${titleForLevel(level)} · ${doc.xp} XP`} />
      </div>

      <GuidedToday ctx={ctx} steps={guidedSteps} />

      {/* Collapse (Derek, Nov 28, 2026): every section starts closed,
          except the hero, which stays open (Dec 5, 2026): it holds the
          one daily action, Start my workout, and hiding it behind a
          tap every visit cost a tap for nothing. It still carries a
          badge when the assessment or a retest is waiting, or the
          check-in is not done today. */}
      <details className="card guardian-hero" open>
        <summary>
          <strong>{moodToday?.face === 'struggling' ? 'Take today gently' : moodToday?.face === 'tired' ? 'A gentle start today' : moodToday?.face === 'celebrate' ? 'Nice work. Keep going' : moodToday?.face === 'strong' ? 'Strong work today' : heroAttention ? 'One small step today' : 'Ready for your next step'}</strong>
          {heroAttention && <AttentionBadge />}
        </summary>
        {moodToday && (
          <p className="small muted" style={{ textAlign: 'center' }}>
            Your guardian looks {moodToday.label}. {moodToday.reason}.
          </p>
        )}
        <div className="progress-bar xp-glow" aria-label={`Level ${level}, ${xpIntoLevel} of ${needForNext} XP to Level ${level + 1}`}>
          <div style={{ width: `${xpPct}%` }} />
        </div>
        <p className="small muted" style={{ textAlign: 'center' }}>{xpIntoLevel} of {needForNext} XP to Level {level + 1}</p>
        <p className="small muted" style={{ textAlign: 'center' }}>{JARGON_GLOSSES.xp}</p>
        <div className="creature">
          <div>
            {doc.guardian && <p className="small">{CLASS_GOOD_FOR[doc.guardian.classId] || ''}</p>}
            {!doc.assessmentDone && <p>Do the assessment first. It takes 30 to 45 minutes and sets your starting phase.</p>}
            {assessmentPending(doc) && <p className="notice">Assessment waiting for Derek to review. Your plan starts once he approves it.</p>}
            {assessmentPending(doc) && (
              <div className="card gold-frame" style={{ margin: '12px 0' }}>
                <h4 style={{ margin: '0 0 6px' }}>While Derek reviews</h4>
                <p className="small" style={{ margin: '0 0 6px' }}>Your workouts unlock once Derek approves your assessment. Until then, these are good ways to start:</p>
                <ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
                  <li>Take a walk each day, at a pace where you can still talk in full sentences.</li>
                  <li>Practice your balance holding a counter or a sturdy chair, a few seconds on each foot.</li>
                  <li>Check in each day below. It builds your streak and helps Derek see how you are doing.</li>
                  <li>Set up your training space and gear so day one is easy to start.</li>
                </ul>
              </div>
            )}
            {assessmentApproved(doc) && !doc.workouts.length && <p>Your next step: do Day 1. Plan on about {estFor(nextWorkout) || 15} minutes, warm-up and cool-down counted.</p>}
            {assessmentApproved(doc) && doc.workouts.length > 0 && <p>Your next step: your Phase {phase} workout{nextWorkout ? `, ${nextWorkout.title}, about ${estFor(nextWorkout)} minutes` : ''}. {phaseInfo?.name}. {restCopy}</p>}
            {assessmentApproved(doc) && vol.tier !== 'none' && <p className="small"><strong>{vol.line}</strong></p>}
            {painFlag.active && <p className="notice">{painFlag.line}</p>}
            {yearWeek === 1 && (
              <p className="small">First week: {firstWeekDoneCount} of 3. {firstWeekWorkoutDone ? '✓' : '○'} 1 short workout · {firstWeekCheckinDone ? '✓' : '○'} 1 check-in · {firstWeekBalanceDone ? '✓' : '○'} 1 balance hold.{firstWeekDoneCount === 3 ? ' First week done. Nice start.' : ''}</p>
            )}
            <div className="row">
              {!doc.assessmentDone && <button className="primary" onClick={() => go('train', undefined, 'assessment-retests')}>Start the assessment</button>}
              {assessmentPending(doc) && <button className="primary" onClick={() => go('train', undefined, 'assessment-retests')}>See my assessment</button>}
              {assessmentApproved(doc) && <button className="primary" onClick={() => go('train')}>Start my workout</button>}
              <button onClick={() => go('journey', undefined, 'journey-map')}>See my journey</button>
            </div>
          </div>
        </div>
      </details>

      {unfinished && (
        <details className="card" id="resume-workout">
          <summary>
            <strong>Continue where you left off</strong>
            <AttentionBadge />
          </summary>
          <p>
            {(() => {
              const w = WORKOUTS.find((x) => x.id === unfinished.workoutId) || (unfinished.workoutId === 'core-balance-mobility' ? CORE_BALANCE_WORKOUT : undefined)
              || (unfinished.workoutId === 'core-balance-mobility-light' ? CORE_BALANCE_LIGHT_WORKOUT : undefined);
              return w ? `${w.title} · Exercise ${(unfinished.step || 0) + 1} of ${w.exercises.length}` : 'You left a workout partway.';
            })()}
          </p>
          <div className="row">
            <button className="primary" onClick={() => go('train')}>Resume workout</button>
            {!confirmDiscard ? (
              <button onClick={() => setConfirmDiscard(true)}>Discard it</button>
            ) : (
              <span>
                Discard this workout and lose your spot?{' '}
                <button className="primary" onClick={() => { update((d) => { d.sessions = null; }); setConfirmDiscard(false); toast('Unfinished workout discarded.'); }}>Yes, discard it</button>{' '}
                <button onClick={() => setConfirmDiscard(false)}>Keep it</button>
              </span>
            )}
          </div>
        </details>
      )}

      {doc.assessmentDone && (
        <details className="card">
          <summary>
            <strong>Where you are</strong>
            {whereAttention && <AttentionBadge />}
          </summary>
          <h3 style={{ margin: 0 }}>{weekLabelForDoc(doc)} · {yearStretch.stretchLabel}: {yearStretch.name}</h3>
          <p className="small">{isReview ? 'Review retest. ' : ''}This stretch's goal: <strong>{yearStretch.goal}</strong> · {yearStretch.phases} · {yearStretch.track}</p>
          <p className="small">{nextRetestLabel(yearNextRetest)} {nextBossLabel(yearNextBoss)}</p>
          {pendingRetests(doc).length > 0 && <p className="small"><strong>Retest waiting for Derek to review:</strong> {pendingRetests(doc).map((r) => `Week ${Number((r as { week?: number }).week || 0)}`).join(', ')}. Your phase does not move until he approves it.</p>}
          {isDeloadForDoc(doc) && <p className="small"><strong>{DELOAD_LINE}</strong></p>}
          <p className="small muted">Results so far: {truePrCount(doc)} personal record{truePrCount(doc) === 1 ? '' : 's'} · {yearCardioTotal.toLocaleString()} cardio minutes · Streak {yearStreak} {yearStreak === 1 ? 'day' : 'days'}{yearWaistChange !== null ? ` · Waist ${yearWaistChange > 0 ? '+' : ''}${yearWaistChange} in since your first measurement` : ''} · {doc.badges.length} {doc.badges.length === 1 ? 'badge' : 'badges'}</p>
          <p className="small">This month's challenge: {yearChallenge.challenge.detail} {yearChallenge.line}</p>
          <p className="small">This week: {plan.days} strength days, {doc.sessionMinutes || 30} minute sessions{nextWorkout ? `, next session about ${estFor(nextWorkout)} minutes with warm-up, cool-down, and corrective work counted` : ''}, plus walks and a daily check-in. {plan.line}</p>
          <p className="small muted">{zone2Line} Weigh in once, same day each week. {restCopy}</p>
          <div className="row"><button onClick={() => go('journey', undefined, 'road-ahead')}>See the road ahead</button><button onClick={() => go('progress')}>See my results</button></div>
        </details>
      )}

      {doc.nudges.filter((n) => !n.read).map((n) => (
        <div className="notice" key={n.id}>
          <strong>From Derek:</strong> {n.text}
          <div><button onClick={() => { update((d) => { const x = d.nudges.find((y) => y.id === n.id); if (x) x.read = true; }); toast('Noted.'); }}>Got it</button></div>
        </div>
      ))}


      {week12Done && !doc.week13Goal && (
        <div className="card gold-frame">
          <h3>{WEEK13.title}</h3>
          <p>{WEEK13.text}</p>
          <div className="row">
            {WEEK13.options.map((o) => (
              <button key={o} onClick={() => { update((d) => { d.week13Goal = o; d.week13PlanRequested = true; }); toast('Week 13 plan saved. Derek has your request.'); }}>{o}</button>
            ))}
          </div>
          <p className="small muted">Nothing resets. Your streak, level, badges, and PRs stay.</p>
        </div>
      )}
      {week12Done && doc.week13Goal && (
        <div className="card">
          <h3>Your next step</h3>
          <p>New goal: {doc.week13Goal}. Derek has your request for the next plan.</p>
        </div>
      )}

      {missedYesterday && (
        <p className="notice">Missed yesterday? No problem, do today's check-in, don't try to catch up.</p>
      )}

      <details className="card" id="today-checkin">
        <summary>
          <strong>Daily check-in</strong>
          {checkinAttention && <AttentionBadge />}
        </summary>
        <p className="muted small">
          Recovery score from your last check-in: {lastCheckin ? `${rec} of 100. ${recoveryPartsLine(lastCheckin.sleepHours ?? lastSleep?.hours ?? 7, lastCheckin.soreness ?? 3, lastCheckin.energy ?? 7, true)}` : 'not set yet, log your first check-in below. It is scored out of 100: sleep up to 40, aches up to 25, energy up to 25, rest rhythm up to 10.'}
        </p>
        <p className="small">Sleep is logged in Health. <button onClick={() => go('health', 'sleep')}>Log sleep in Health</button></p>
        {lastCheckin && <p className="small"><strong>{vol.line}</strong></p>}
        <p className="small">Your daily check-in is in the app. Complete your tasks for the day, then log how it went here.</p>
        {lastLoggedLabel(doc.checkins) && <p className="small muted">{lastLoggedLabel(doc.checkins)}.</p>}
        <p className="small"><strong>{checkinPreferenceText(doc)}</strong></p>
        <label>How do you want to check in with Derek?</label>
        <div className="row">
          {([['text', 'Text check-in in the app'], ['live-call', 'Live video call with Derek']] as const).map(([v, label]) => (
            <button key={v} type="button" onClick={() => update((d) => { d.checkinMode = v; d.checkinFrequency = normalizeCheckinFrequency(v, d.checkinFrequency); })} style={doc.checkinMode === v ? { background: '#124571', color: '#fff' } : {}}>
              {label}
            </button>
          ))}
        </div>
        <p className="small muted">Daily check-in is in the app: you complete your tasks in the app, no call. Live video call with Derek, 30 minutes, up to once a week. Pick 1, 2, 3, or 4 a month. You request times in the app, Derek confirms the time and sends the call link, or you schedule it outside the app. The app itself does not do the video call. Recorded video is not a check-in type. It is only for form-check clips, in the assessment and attached to a message about form.</p>
        {doc.checkinMode === 'live-call' && (
          <>
            <label>How many video calls a month?</label>
            <p className="small muted">Video check-ins are 30 minutes each, at most once a week. Pick 1, 2, 3, or 4 a month.</p>
            <div className="row">
              {checkinFrequenciesForMode(doc.checkinMode).map(({ value: v, label }) => (
                <button key={v} type="button" onClick={() => update((d) => { d.checkinFrequency = v; })} style={doc.checkinFrequency === v ? { background: '#124571', color: '#fff' } : {}}>
                  {label}
                </button>
              ))}
            </div>
          </>
        )}
        {doc.checkinMode === 'text' && (
          <p className="small muted">Daily only. Your check-in is in the app every day. There is nothing else to pick for text check-ins.</p>
        )}
        {loggedToday(doc.checkins) ? (
          <p className="small ok">Check-in logged today. Come back tomorrow for the next one.</p>
        ) : (
          <div>
            <label>Energy (1 to 10): {energy}</label>
            <input type="range" min={1} max={10} value={energy} onChange={(e) => setEnergy(Number(e.target.value))} />
            <label>Soreness (1 to 10): {soreness}</label>
            <input type="range" min={1} max={10} value={soreness} onChange={(e) => setSoreness(Number(e.target.value))} />
            <label htmlFor="ci-note">Anything to tell Derek?</label>
            <input id="ci-note" value={checkinNote} onChange={(e) => setCheckinNote(e.target.value)} placeholder="Optional" />
            <p className="small muted">If you have sharp, new, or worsening pain, write it in the note and see a doctor or physical therapist.</p>
            <button
              className="primary"
              style={{ marginTop: 10 }}
              disabled={checkinBusy}
              onClick={() => {
                if (checkinBusy) return;
                setCheckinBusy(true);
                window.setTimeout(() => setCheckinBusy(false), 700);
                // One check-in a day earns XP. Tapping again tomorrow earns
                // again. Tapping twice today does not.
                // Sleep hours for the check-in come from last night's
                // logged sleep (Sleep tab), not a slider here: the sleep
                // slider moved to the Sleep tab. Default 7 until the
                // first sleep log.
                // Streak bonus (Dec 5, 2026): this check-in may reach a
                // 7, 14, or 30-day streak milestone, which pays a small
                // extra bonus once. Worked out here, before the save, so
                // the message below can name it.
                const checkinNow = { id: `c${Date.now()}`, date: new Date().toISOString(), energy, sleepHours: lastSleep?.hours ?? 7, soreness, note: checkinNote };
                update((d) => {
                  d.checkins.push(checkinNow as never);
                  d.xp += met.has('hoot') ? 15 : 10;
                  d.mana = Math.min(10, d.mana + 1);
                  // Badges fire when the check-in happens, not on the
                  // next workout: a 3-day check-in streak is earned here.
                  awardBadges(d);
                  awardStreakBonuses(d);
                });
                setCheckinNote('');
                // Earned amounts show in the reward popup, not here.
                setCheckinMsg('Check-in logged.');
                toast('Check-in logged.');
              }}
            >
              {checkinBusy ? 'Saving…' : `Log check-in (+10 XP${met.has('hoot') ? ', +5 from Hoot' : ''})`}
            </button>
            {checkinMsg && <p className="ok">{checkinMsg}</p>}
          </div>
        )}
        <div style={{ borderTop: '1px solid #d7e3ee', marginTop: 12, paddingTop: 12 }}>
          <h4 style={{ margin: '0 0 4px' }}>Book a video call</h4>
          <label htmlFor="call-when">Times that work for you</label>
          <input id="call-when" value={callWhen} onChange={(e) => setCallWhen(e.target.value)} placeholder="e.g. Tue or Thu morning, or any weekday after 5" />
          <label htmlFor="call-topic">What do you want to talk about?</label>
          <input id="call-topic" value={callTopic} onChange={(e) => setCallTopic(e.target.value)} placeholder="e.g. my squat form, or my Week 4 retest" />
          <button className="primary" style={{ marginTop: 10 }} onClick={sendCallRequest} disabled={!callWhen.trim() && !callTopic.trim()}>
            Request a video call
          </button>
          {callMsg && <p className="ok">{callMsg}</p>}
        </div>
      </details>

      <details className="card" id="today-balance">
        <summary>
          <strong>2-minute balance quest (+15 XP)</strong>
          {balanceAttention && <AttentionBadge />}
        </summary>
        <p className="small muted">Stand on one leg for 2 minutes, switching sides. Hold a chair or wall if you need it. Once a day.</p>
        {painFlag.active && <p className="notice">{painFlag.line}</p>}
        {(() => {
          // Local day, not UTC: a quest done late evening Pacific is
          // done today, not tomorrow.
          const done = doc.quests.some((q) => q.kind === 'balance-quest' && isTodayLocal(q.date));
          if (done) return <p className="small ok">Done today. +15 XP earned.</p>;
          return (
            <button
              className="primary"
              disabled={questBusy || painFlag.active}
              onClick={() => {
                if (questBusy || painFlag.active) return;
                setQuestBusy(true);
                window.setTimeout(() => setQuestBusy(false), 700);
                // First daily quest of the day adds +1 mana, one attack
                // in Combat. Check before pushing, or the quest just
                // added would always make this look done already.
                const firstQuestToday = !loggedToday(doc.quests, 'food-quest') && !loggedToday(doc.quests, 'balance-quest');
                update((d) => {
                  d.quests.push({ id: `q${Date.now()}`, date: new Date().toISOString(), kind: 'balance-quest' });
                  d.xp += 15;
                  if (firstQuestToday) d.mana = Math.min(10, d.mana + 1);
                });
                toast('Balance quest done.');
              }}
            >
              {painFlag.active ? 'Balance quest blocked by pain' : questBusy ? 'Saving…' : 'I did my 2-minute balance quest'}
            </button>
          );
        })()}
      </details>

      <details className="card">
        <summary>
          <strong>5-minute stretch</strong>
          {stretchAttention && <AttentionBadge />}
        </summary>
        <p className="small muted">Five minutes of easy stretching, from your corrective work or any stretch you know. Once a day, +1 attack in boss fights. {dailyUnlocked(doc, 'stretch') ? '' : `Unlocks at Level ${DAILY_UNLOCK_LEVELS.stretch}.`}</p>
        {painFlag.active && <p className="notice">{painFlag.line}</p>}
        {(() => {
          const done = doc.quests.some((q) => q.kind === 'stretch-quest' && isTodayLocal(q.date));
          if (done) return <p className="small ok">Done today. Stretch logged.</p>;
          if (!dailyUnlocked(doc, 'stretch')) {
            return (
              <button className="primary" disabled style={{ opacity: 0.5 }}>
                Unlocks at Level {DAILY_UNLOCK_LEVELS.stretch}
              </button>
            );
          }
          return (
            <button
              className="primary"
              disabled={questBusy || painFlag.active}
              onClick={() => {
                if (questBusy || painFlag.active) return;
                setQuestBusy(true);
                window.setTimeout(() => setQuestBusy(false), 700);
                update((d) => {
                  d.quests.push({ id: `q${Date.now()}`, date: new Date().toISOString(), kind: 'stretch-quest' });
                  d.mana = Math.min(10, d.mana + 1);
                });
                toast('Stretch done.');
              }}
            >
              {painFlag.active ? 'Stretch blocked by pain' : questBusy ? 'Saving…' : doc.mana < 10 ? 'I did my 5-minute stretch (+1 mana)' : 'I did my 5-minute stretch'}
            </button>
          );
        })()}
      </details>

      {doc.nutritionEnabled && (
        <details className="card" id="today-food">
          <summary>
            <strong>Today's food quest</strong>
            {!foodDoneToday && !foodSkippedToday && <AttentionBadge />}
          </summary>
          <p className="small muted">One small food step a day. No calorie counting, no tracking. Skip it any time.</p>
          {painFlag.active && <p className="notice">{painFlag.line}</p>}
          {(() => {
            const quest = foodQuestForDate(new Date());
            const done = doc.quests.some((q) => (q as { kind?: string }).kind === 'food-quest' && isTodayLocal(q.date));
            const skipped = doc.quests.some((q) => (q as { kind?: string }).kind === 'food-quest-skip' && isTodayLocal(q.date));
            if (done) return <p className="small ok">Done today: {quest}.</p>;
            if (skipped) return <p className="small muted">Skipped today: {quest}. A new one comes tomorrow.</p>;
            return (
              <div>
                <p><strong>{quest}</strong></p>
                <div className="row">
                  <button
                    className="primary"
                    disabled={questBusy || painFlag.active}
                    onClick={() => {
                      if (questBusy || painFlag.active) return;
                      setQuestBusy(true);
                      window.setTimeout(() => setQuestBusy(false), 700);
                      const firstQuestToday = !loggedToday(doc.quests, 'food-quest') && !loggedToday(doc.quests, 'balance-quest');
                      update((d) => { d.quests.push({ id: `q${Date.now()}`, date: new Date().toISOString(), kind: 'food-quest', text: quest } as never); d.xp += 5; if (firstQuestToday) d.mana = Math.min(10, d.mana + 1); });
                      toast('Food quest done.');
                    }}
                  >
                    {painFlag.active ? 'Quest blocked by pain' : questBusy ? 'Saving…' : 'I did it (+5 XP)'}
                  </button>
                  <button
                    onClick={() => {
                      update((d) => { d.quests.push({ id: `q${Date.now()}`, date: new Date().toISOString(), kind: 'food-quest-skip', text: quest } as never); });
                      toast('Skipped. A new food quest comes tomorrow.');
                    }}
                  >
                    Skip today
                  </button>
                </div>
              </div>
            );
          })()}
        </details>
      )}

      <details className="card" id="today-messages">
        <summary>
          <strong>Message Derek</strong>
          {messageAttention && <AttentionBadge />}
        </summary>
        <p className="small muted">This is not live chat. Derek replies within one business day.</p>
        <div className="row">
          <button onClick={() => setMsgMode('question')} style={msgMode === 'question' ? { background: '#124571', color: '#fff' } : {}}>Ask a question</button>
          <button onClick={() => setMsgMode('message')} style={msgMode === 'message' ? { background: '#124571', color: '#fff' } : {}}>Send a message</button>
        </div>
        <label htmlFor="msg-body">{msgMode === 'question' ? 'Your question for Derek' : 'Your message for Derek'}</label>
        <textarea id="msg-body" rows={3} value={msgBody} onChange={(e) => setMsgBody(e.target.value)} />
        <div style={{ marginTop: 12 }}>
          <h4 style={{ margin: '0 0 4px' }}>Attach a form-check video (optional)</h4>
          <p className="small muted">A short clip of a move helps Derek check your form. Filming is never required. Video uploads are not open yet, so a clip may not upload. Your message still sends without it, and Derek can tell you another way to share a clip.</p>
          {!msgVideo && (
            <label>
              <input type="file" accept="video/*" aria-label="Pick a form-check video" onChange={(e) => pickClip(e.target.files?.[0])} />
              <span className="button-like">Pick a video or record one</span>
            </label>
          )}
          {msgVideoPreview && msgVideoFile && (
            <div>
              <video src={msgVideoPreview} controls style={{ width: '100%', maxHeight: 240 }} />
              <p className="small muted">{msgVideoFile.name} · {(msgVideoFile.size / 1024 / 1024).toFixed(1)} MB</p>
              <div className="row">
                <button className="primary" disabled={msgVideoUploading} onClick={() => uploadClip()}>{msgVideoUploading ? 'Uploading...' : 'Upload this video'}</button>
                <button onClick={() => { if (msgVideoPreview) URL.revokeObjectURL(msgVideoPreview); setMsgVideoPreview(''); setMsgVideoFile(null); }}>Remove</button>
              </div>
            </div>
          )}
          {msgVideo && <p className="small ok">Video ready: {(msgVideo.sizeBytes / 1024 / 1024).toFixed(1)} MB. It goes with your message. <button onClick={() => setMsgVideo(null)}>Remove</button></p>}
          {msgVideoMsg && <p className="ok">{msgVideoMsg}</p>}
          {msgVideoError && <p className="error">{msgVideoError}</p>}
        </div>
        <button className="primary" style={{ marginTop: 10 }} onClick={sendMessage}>
          {msgMode === 'question' ? 'Send question' : 'Send message'}
        </button>
        {/* Custom guardian emotes: one row of 6, your guardian's own face,
            not generic emoji. Tapping one sends it as a message to Derek,
            same +5 XP as a typed message. No custom upload. */}
        <div style={{ marginTop: 12 }}>
          <h4 style={{ margin: '0 0 4px' }}>Send a quick emote instead</h4>
          <p className="small muted">Your guardian's face, not a generic emoji. Tap one and it goes to Derek as a message.</p>
          <div className="row" style={{ gap: 6 }}>
            {EMOTES.map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => sendEmote(e.id)}
                aria-label={`Send ${e.label} emote`}
                title={e.label}
                style={{ padding: 4, lineHeight: 0, minWidth: 0 }}
              >
                <GuardianEmote emote={e.id} guardian={doc.guardian} size={44} />
                <span style={{ display: 'block', fontSize: 11, lineHeight: '14px', marginTop: 2 }}>{e.label}</span>
              </button>
            ))}
          </div>
        </div>
        {met.has('quill') && <p className="small muted">Quill carries your message to Derek (+5 XP).</p>}
        {doc.messages.slice(0, 5).map((m) => (
          <div key={m.id} style={{ borderTop: '1px solid #d7e3ee', padding: '8px 0' }}>
            {m.emote && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <GuardianEmote emote={m.emote as never} guardian={doc.guardian} size={44} />
              </div>
            )}
            <p><strong>{m.kind === 'question' ? 'Question' : m.kind === 'video-call-request' ? 'Video call request' : 'Message'}:</strong> {m.body}</p>
            {m.kind === 'video-call-request' && m.callStatus === 'confirmed' && m.callTime && <p className="ok">Confirmed: video call on {m.callTime}. Derek will send the call link.</p>}
            {m.kind === 'video-call-request' && m.callStatus !== 'confirmed' && <p className="small muted">Request sent. Derek will reply within one business day to set a time.</p>}
            {m.video && <p className="small muted">Video attached ({(m.video.sizeBytes / 1024 / 1024).toFixed(1)} MB). Derek can watch it in Coach.</p>}
            {m.coachReply && <p className="ok">Derek replied: {m.coachReply}</p>}
            {!m.coachReply && m.kind !== 'video-call-request' && <p className="small muted">Waiting for Derek.</p>}
          </div>
        ))}
      </details>

      <details className="card">
        <summary>
          <strong>Your plan</strong>
          {whereAttention && <AttentionBadge />}
        </summary>
        <p>Phase {phase}: {phaseInfo?.name}{assessmentPending(doc) ? ' (provisional, until Derek approves your assessment)' : ''}. {phaseInfo?.description}</p>
        <p className="small muted">{phaseInfo?.why}</p>
        {correctiveBlockActive(doc) ? <p className="small"><strong>{CORRECTIVE_BLOCK_LINE}</strong> Corrective day: about {correctivePlanForDoc(doc, doc.sessionMinutes || 30).fullMinutes} minutes in Train.{painFlag.active ? ` ${painFlag.line}` : ''}</p> : nextWorkout && <p className="small">{assessmentPending(doc) ? 'First workout after Derek approves' : 'Next workout'}: {nextWorkout.title}, about {estFor(nextWorkout)} minutes inside your {doc.sessionMinutes || 30} minute pick, warm-up, cool-down, and corrective work counted.{!hasFullAccess(doc) && nextWorkout.id !== 'day1-first' ? ' It unlocks with the trial or beta access. Train shows the Week 1 workout open now.' : ''}</p>}
        {contraLines.length > 0 && (
          <div>
            <p className="small"><strong>Worked around your health flags:</strong></p>
            {contraLines.map((line) => <p key={line} className="small">{line}</p>)}
            <p className="small muted">Moves that do not fit are swapped out in Train, and the swap says why. Check with your doctor before starting.</p>
          </div>
        )}
        {painFlag.active && <p className="notice">{painFlag.line}</p>}
      </details>

      <details className="card">
        <summary>
          <strong>My goal</strong>
          {goalAttention && <AttentionBadge />}
        </summary>
        {doc.goals.length > 0 && (
          <p className="small">Your main goal now: <strong>{doc.goals[0].label}</strong>{doc.goals[0].why ? `, ${doc.goals[0].why}` : ''}.</p>
        )}
        {doc.goals.length === 0 && <p className="small muted">No goal picked yet. Pick one here and it shapes your plan.</p>}
        <label htmlFor="today-goal">What is your main goal?</label>
        {/* No saved goal means no selection: the old code defaulted the
           dropdown to 'weight-loss', so it showed "Lose weight" as picked
           while the line above correctly said "No goal picked yet". */}
        <select id="today-goal" value={goalPick || doc.goals[0]?.type || ''} onChange={(e) => setGoalPick(e.target.value)}>
          <option value="" disabled>Pick a goal…</option>
          {GOAL_TYPES.map((g) => (
            <option key={g.id} value={g.id}>{g.label}</option>
          ))}
        </select>
        <label htmlFor="today-why">Why does it matter to you? (optional)</label>
        <input id="today-why" value={goalWhy} onChange={(e) => setGoalWhy(e.target.value)} placeholder="In your own words" />
        <button
          className="primary"
          style={{ marginTop: 10 }}
          onClick={() => {
            const type = goalPick || doc.goals[0]?.type || '';
            if (!type) {
              setGoalMsg('Pick a goal first, then save it.');
              toast('Pick a goal first, then save it.');
              return;
            }
            const gt = GOAL_TYPES.find((g) => g.id === type);
            update((d) => {
              d.goals = [{ type: type as never, label: gt?.label || 'My goal', why: goalWhy, started: new Date().toISOString() }];
              d.mainGoal = gt?.label || '';
            });
            setGoalMsg(`Goal saved: ${gt?.label || 'your goal'}.`);
            toast(`Goal saved: ${gt?.label || 'your goal'}.`);
            setGoalWhy('');
          }}
        >
          Save my goal
        </button>
        {goalMsg && <p className="ok">{goalMsg}</p>}
      </details>

      {/* Questions and settings used to be their own tab. They live here
          now, at the bottom of Today, closed behind one tap. */}
      <details className="card">
        <summary>
          <strong>Questions and settings</strong>
        </summary>
        <div className="card">
          <h3>Reminder times</h3>
          <p className="small muted">Pick when you want a reminder card on Today. In-app reminders only, no push notifications yet.</p>
          <div className="grid2">
            <div>
              <label htmlFor="rt-workout">Workout reminder</label>
              <input id="rt-workout" type="time" value={doc.reminderTimes.workout} onChange={(e) => update((d) => { d.reminderTimes.workout = e.target.value; })} />
            </div>
            <div>
              <label htmlFor="rt-checkin">Check-in reminder</label>
              <input id="rt-checkin" type="time" value={doc.reminderTimes.checkin} onChange={(e) => update((d) => { d.reminderTimes.checkin = e.target.value; })} />
            </div>
            <div>
              <label htmlFor="rt-streak">Streak reminder</label>
              <input id="rt-streak" type="time" value={doc.reminderTimes.streak} onChange={(e) => update((d) => { d.reminderTimes.streak = e.target.value; })} />
            </div>
          </div>
          {(() => {
            const now = new Date();
            const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
            // Local day, not UTC: a workout or check-in logged late
            // evening Pacific counts as today.
            const workedToday = doc.workouts.some((w) => isTodayLocal(w.date));
            const checkedToday = loggedToday(doc.checkins);
            const cards: string[] = [];
            if (hhmm >= doc.reminderTimes.workout && !workedToday) cards.push('Reminder: time for your workout today.');
            if (hhmm >= doc.reminderTimes.checkin && !checkedToday) cards.push('Reminder: your daily check-in is waiting.');
            if (hhmm >= doc.reminderTimes.streak && doc.workouts.length > 0 && !workedToday) cards.push('Reminder: keep your streak going with one small step today.');
            return cards.map((c) => <p key={c} className="notice">{c}</p>);
          })()}
        </div>
        <Faq ctx={ctx} />
      </details>
    </div>
  );
}
