// Nutrition plateau prompt (Derek, Dec 20, 2026): when training is
// getting done but weight loss or muscle/strength progress is not
// showing, food is the next honest place to look. Pure logic over data
// already logged. No blame, no calorie counting, no diagnosis: missing
// logs are only ever described as missing logs, never as proof of what
// someone ate.
import { cardioCreditedSum, localDayKey, type ProfileDoc } from './store';

export type NutritionPlateauKind = 'weight-loss' | 'muscle-strength' | 'nutrition-blind-spot';

export interface NutritionPlateau {
  kind: NutritionPlateauKind;
  /** Stable for this exact plateau, so dismissing it does not hide a
   * later, different plateau. */
  key: string;
  title: string;
  /** Plain evidence lines, from logs only. */
  evidence: string[];
  /** Supporting food-log facts (protein light/missing, nutrition off). */
  foodFacts: string[];
  proteinTarget: string;
  healthLine: string | null;
  workouts21: number;
  cardio21: number;
  proteinTicks14: number;
}

const DAY = 24 * 60 * 60 * 1000;

function ms(date: unknown): number {
  const t = new Date(String(date || '')).getTime();
  return Number.isFinite(t) ? t : NaN;
}
function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}
function fmt(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}
function signed(n: number): string {
  return `${n > 0 ? '+' : ''}${fmt(n)}`;
}

interface WeighIn { t: number; date: string; weight: number }

export function weighInsFor(doc: ProfileDoc, now = Date.now()): WeighIn[] {
  const byDay = new Map<string, WeighIn>();
  for (const m of doc.measurements || []) {
    if ((m as { kind?: string }).kind !== 'weigh-in') continue;
    const t = ms(m.date);
    const weight = num((m as { weight?: unknown }).weight);
    if (!Number.isFinite(t) || t > now + DAY || !(weight >= 50 && weight <= 700)) continue;
    const day = localDayKey(new Date(t));
    const prev = byDay.get(day);
    if (!prev || t > prev.t) byDay.set(day, { t, date: String(m.date), weight });
  }
  return [...byDay.values()].sort((a, b) => a.t - b.t);
}

function waistChange(doc: ProfileDoc, sinceMs: number): number | null {
  const rows = (doc.measurements || [])
    .map((m) => ({ t: ms(m.date), waist: num((m as { waist?: unknown }).waist) }))
    .filter((r) => Number.isFinite(r.t) && r.t >= sinceMs && r.waist >= 15 && r.waist <= 100)
    .sort((a, b) => a.t - b.t);
  if (rows.length < 2 || rows[rows.length - 1].t - rows[0].t < 14 * DAY) return null;
  return rows[rows.length - 1].waist - rows[0].waist;
}

function goalText(doc: ProfileDoc): string {
  return [
    doc.mainGoal || '',
    ...(doc.goals || []).flatMap((g) => [String(g.type || ''), String(g.label || ''), String(g.why || '')]),
  ].join(' ').toLowerCase();
}

export function nutritionGoalKind(doc: ProfileDoc): 'weight-loss' | 'muscle-strength' | null {
  const types = (doc.goals || []).map((g) => String(g.type || ''));
  const latest = (weighInsFor(doc)[weighInsFor(doc).length - 1]?.weight) ?? doc.body?.weightLb ?? null;
  const goalWeight = doc.body?.goalWeightLb ?? null;
  // A picked goal type is the client's stated goal and wins over
  // free text. A weight-loss client who also wrote "build muscle"
  // (recomposition) is still judged on the scale and waist, never
  // told the scale should creep up. Eat-better on its own has no
  // measurable stall, so it never triggers a plateau prompt.
  if (types.includes('weight-loss')) return 'weight-loss';
  if (types.includes('stronger')) return 'muscle-strength';
  if (types.length > 0) return null;
  // Free text only when no goal was picked, and only in phrases
  // that name the outcome. "Build habits", "gain confidence", and
  // "not lose my balance" are not muscle or weight-loss goals.
  const text = goalText(doc);
  if (/\b(lose|losing|loss of)\s+(weight|fat|pounds|lbs|the belly|belly fat)\b|\bfat loss\b|\bweight loss\b|\blean out\b/.test(text)) return 'weight-loss';
  if (/\b(build|gain|add|grow)\s+(muscle|mass|size|weight)\b|\bbulk(ing)? up\b|\bget (stronger|bigger)\b|\bstronger\b|\bstrength\b/.test(text)) return 'muscle-strength';
  // A goal weight well above current weight is a gain goal even
  // when the words do not say so.
  if (goalWeight && latest && goalWeight > latest + 5) return 'muscle-strength';
  if (goalWeight && latest && goalWeight < latest - 5) return 'weight-loss';
  return null;
}

/** Weight the protein target is figured from. Goal weight is the
 * base (0.7 to 1 g per lb of target bodyweight), but a goal weight
 * far from the latest weigh-in reads as a typo or a stale entry,
 * so it is capped near current weight instead of printing an
 * absurd target (a 260 lb goal on a 200 lb client is not a
 * 182 to 260g protein target). */
function proteinTargetBase(doc: ProfileDoc): number | null {
  const latest = weighInsFor(doc)[weighInsFor(doc).length - 1]?.weight || doc.body?.weightLb || null;
  const goal = doc.body?.goalWeightLb || null;
  if (goal && latest) return Math.min(Math.max(goal, latest * 0.7), latest * 1.15);
  return goal || latest;
}

function proteinFacts(doc: ProfileDoc, now: number): { ticks14: number; days14: number; fact: string | null } {
  const since = now - 14 * DAY;
  const rows = (doc.proteinMeals || []).filter((p) => ms(p.date) >= since && ms(p.date) <= now + DAY);
  const days = new Set(rows.map((p) => localDayKey(new Date(ms(p.date))))).size;
  const targetBase = proteinTargetBase(doc);
  const lowTarget = targetBase ? Math.round(targetBase * 0.7) : null;
  // Grams only count as evidence on days where at least 3 meals carry
  // grams; a single ticked meal with grams says nothing about the day.
  const byDay = new Map<string, { grams: number; withGrams: number }>();
  for (const p of rows) {
    const day = localDayKey(new Date(ms(p.date)));
    const cur = byDay.get(day) || { grams: 0, withGrams: 0 };
    if (typeof p.grams === 'number' && p.grams > 0) { cur.grams += p.grams; cur.withGrams += 1; }
    byDay.set(day, cur);
  }
  const fullGramDays = [...byDay.values()].filter((d) => d.withGrams >= 3);
  if (lowTarget && fullGramDays.length >= 3) {
    const avg = fullGramDays.reduce((s, d) => s + d.grams, 0) / fullGramDays.length;
    if (avg < lowTarget * 0.8) {
      return { ticks14: rows.length, days14: days, fact: `On days with grams logged, protein averaged about ${Math.round(avg)} g, below the low end of your target (${lowTarget} g).` };
    }
  }
  if (rows.length === 0) {
    return { ticks14: 0, days14: 0, fact: 'No protein meals are logged in the last 2 weeks, so food is a blind spot right now. That says nothing about what you ate, only that it is not in the app.' };
  }
  if (rows.length < 14 || days < 5) {
    return { ticks14: rows.length, days14: days, fact: `Protein is logged at ${rows.length} meal${rows.length === 1 ? '' : 's'} over ${days} day${days === 1 ? '' : 's'} in the last 2 weeks, so the picture is thin.` };
  }
  return { ticks14: rows.length, days14: days, fact: null };
}

function adherence(doc: ProfileDoc, now: number) {
  const since21 = now - 21 * DAY;
  const workouts21 = (doc.workouts || []).filter((w) => ms(w.date) >= since21 && ms(w.date) <= now + DAY).length;
  const workouts28 = (doc.workouts || []).filter((w) => ms(w.date) >= now - 28 * DAY && ms(w.date) <= now + DAY).length;
  const cardio21 = Math.round(cardioCreditedSum(doc.cardio || [], since21));
  const stepDays21 = new Set((doc.steps || [])
    .filter((s) => ms(s.date) >= since21 && ms(s.date) <= now + DAY && num((s as { steps?: unknown }).steps) >= 3000)
    .map((s) => localDayKey(new Date(ms(s.date))))).size;
  const planned = Math.max(2, Math.min(6, doc.trainingDays || 3));
  // About two thirds of the planned strength work over 3 weeks.
  const strengthOk = workouts21 >= Math.max(5, Math.round(planned * 2));
  const cardioOk = cardio21 >= 120 || stepDays21 >= 7;
  return { workouts21, workouts28, cardio21, stepDays21, strengthOk, cardioOk };
}

function baseFacts(doc: ProfileDoc, now: number) {
  const adh = adherence(doc, now);
  const protein = proteinFacts(doc, now);
  const targetBase = proteinTargetBase(doc);
  const proteinTarget = targetBase
    ? `${Math.round(targetBase * 0.7)} to ${Math.round(targetBase)} g of protein a day (0.7 to 1 g per lb of goal weight)`
    : '0.7 to 1 g of protein per lb of goal weight a day';
  const flags = [...(doc.healthFlags || []), ...(doc.contraindications || [])].filter(Boolean);
  const healthLine = flags.length
    ? 'You have health flags on file. This is general coaching, not medical advice. If a health condition or medication could be part of this, check with your doctor and tell Derek what they say.'
    : null;
  const foodFacts: string[] = [];
  if (!doc.nutritionEnabled) foodFacts.push('Nutrition is turned off, so the food side is not being tracked at all. Turning it on is free and you can turn it back off.');
  if (protein.fact) foodFacts.push(protein.fact);
  return { adh, protein, proteinTarget, healthLine, foodFacts };
}

/** The plateau trigger, or null. `now` is injectable for tests. */
export function nutritionPlateauFor(doc: ProfileDoc, now = Date.now()): NutritionPlateau | null {
  const kind = nutritionGoalKind(doc);
  if (!kind || !doc.assessmentDone) return null;
  const { adh, protein, proteinTarget, healthLine, foodFacts } = baseFacts(doc, now);
  const weighIns = weighInsFor(doc, now);
  const latest = weighIns[weighIns.length - 1];
  const trainingLine = `${adh.workouts21} workouts and ${adh.cardio21} cardio minutes logged in the last 3 weeks. The training side is getting done.`;

  if (kind === 'weight-loss') {
    // Need a real 3+ week trend: a baseline 21 to 42 days back, a
    // recent weigh-in, and at least 3 weigh-ins in between.
    if (latest && now - latest.t <= 10 * DAY && adh.strengthOk && adh.cardioOk) {
      const baseline = [...weighIns].reverse().find((w) => latest.t - w.t >= 21 * DAY && latest.t - w.t <= 42 * DAY);
      const inWindow = baseline ? weighIns.filter((w) => w.t >= baseline.t && w.t <= latest.t) : [];
      if (baseline && inWindow.length >= 3) {
        const change = latest.weight - baseline.weight;
        const weeks = Math.max(3, Math.round((latest.t - baseline.t) / (7 * DAY)));
        const waist = waistChange(doc, baseline.t - 7 * DAY);
        // Waist shrinking is progress even when the scale sits still.
        if (change > -0.5 && !(waist !== null && waist <= -0.5)) {
          return {
            kind,
            key: `weight-loss:${localDayKey(new Date(baseline.t))}:${localDayKey(new Date(latest.t))}`,
            title: 'Training is happening. Time to look at food.',
            evidence: [
              `Your weight went from ${fmt(baseline.weight)} lb to ${fmt(latest.weight)} lb over about ${weeks} weeks (${signed(change)} lb), with ${inWindow.length} weigh-ins in that stretch.`,
              trainingLine,
              ...(waist !== null ? [`Your waist changed ${signed(waist)} inches in that stretch, so that is not hiding progress either.`] : []),
              'When workouts and cardio are consistent and the scale sits still for 3 or more weeks, food is usually the lever left. That is not a failure. It is just the next place to look.',
            ],
            foodFacts, proteinTarget, healthLine,
            workouts21: adh.workouts21, cardio21: adh.cardio21, proteinTicks14: protein.ticks14,
          };
        }
        // Losing at a real pace, or waist shrinking: progress is
        // happening, so no prompt and no blind-spot nag either.
        if (change <= -0.5 || (waist !== null && waist <= -0.5)) return null;
      }
    }
  } else {
    // Muscle / strength: training consistent, no new PR in 4 weeks,
    // and body weight not climbing (or not weighed recently enough
    // to tell). A recent PR means it is working; stay quiet.
    const prTimes = (doc.prs || []).map((p) => ms(p.date)).filter((t) => Number.isFinite(t) && t <= now + DAY).sort((a, b) => a - b);
    const lastPr = prTimes[prTimes.length - 1];
    const prRecent = lastPr !== undefined && now - lastPr < 28 * DAY;
    if (prRecent) return null;
    if (adh.workouts28 >= 8 && lastPr !== undefined) {
      const baseline = latest ? [...weighIns].reverse().find((w) => latest.t - w.t >= 21 * DAY && latest.t - w.t <= 42 * DAY) : undefined;
      const change = latest && baseline ? latest.weight - baseline.weight : null;
      const weightFlat = change === null || change <= 0.5;
      if (weightFlat) {
        const weeksSincePr = Math.max(4, Math.floor((now - lastPr) / (7 * DAY)));
        return {
          kind,
          key: `muscle-strength:${localDayKey(new Date(lastPr))}:${latest ? localDayKey(new Date(latest.t)) : 'no-weigh-in'}`,
          title: 'Strength has stalled. Time to look at food.',
          evidence: [
            `No new personal record in about ${weeksSincePr} weeks, with ${adh.workouts28} workouts logged in the last 4 weeks.`,
            change !== null && latest && baseline
              ? `Your weight went from ${fmt(baseline.weight)} lb to ${fmt(latest.weight)} lb in that stretch (${signed(change)} lb). Building muscle usually needs the scale creeping up slowly, not sitting still.`
              : 'There is no recent weigh-in trend to check, so we cannot tell if you are eating enough to build.',
            'Muscle is built from training plus enough food, especially protein. When the training is consistent and lifts stall, food is the next place to look.',
          ],
          foodFacts, proteinTarget, healthLine,
          workouts21: adh.workouts21, cardio21: adh.cardio21, proteinTicks14: protein.ticks14,
        };
      }
      return null;
    }
  }

  // Blind spot: relevant goal, training consistent for 3 weeks, but
  // food is not tracked (nutrition off, or protein logs missing/light)
  // and there is not enough trend data above to judge results yet.
  // Only after the goal has had 3 weeks to run.
  // The 3-week clock runs from when this goal started, not from
  // when the account joined: a goal picked yesterday on an old
  // account has not had 3 weeks to stall.
  const goalStarts = (doc.goals || []).map((g) => ms(g.started)).filter(Number.isFinite);
  const goalStarted = goalStarts.length ? Math.min(...goalStarts) : ms(doc.joinedAt);
  const foodBlind = !doc.nutritionEnabled || protein.ticks14 < 7;
  if (adh.strengthOk && foodBlind && now - goalStarted >= 21 * DAY) {
    return {
      kind: 'nutrition-blind-spot',
      key: `blind-spot:${kind}:${localDayKey(new Date(now - (now % (7 * DAY))))}`,
      title: 'One blind spot: food is not tracked.',
      evidence: [
        trainingLine,
        kind === 'weight-loss'
          ? 'For weight loss, training alone often is not enough to move the scale. Without any food picture, neither you nor Derek can tell what to adjust.'
          : 'For muscle and strength, training alone often is not enough. Without any food picture, neither you nor Derek can tell if you are eating enough to build.',
      ],
      foodFacts, proteinTarget, healthLine,
      workouts21: adh.workouts21, cardio21: adh.cardio21, proteinTicks14: protein.ticks14,
    };
  }
  return null;
}

/** The part of a plateau key that names the kind of plateau, without
 * the dates. The full key changes on every new weigh-in (and weekly
 * for the blind spot), so matching the full key made a dismissal or
 * a message to Derek stop working the next day, while the copy
 * promised it would stay quiet about this stretch. */
function plateauKeyPrefix(p: NutritionPlateau): string {
  return p.kind === 'nutrition-blind-spot'
    ? p.key.slice(0, p.key.lastIndexOf(':') + 1)
    : `${p.kind}:`;
}

/** Dismissed this kind of plateau within the last 4 weeks. Longer
 * than a snooze (2 weeks), because dismiss is the stronger choice;
 * after that a stall that is still there can show again. A dismissal
 * with no date stamp (older save) only matches its exact key. */
export function plateauDismissed(doc: ProfileDoc, p: NutritionPlateau, now = Date.now()): boolean {
  const st = doc.nutritionPlateau || {};
  if (!st.dismissedKey || !st.dismissedKey.startsWith(plateauKeyPrefix(p))) return false;
  const at = ms(st.dismissedAt);
  if (!Number.isFinite(at)) return st.dismissedKey === p.key;
  // A future stamp (clock skew or a bad save) must not silence
  // the prompt for weeks past its own date.
  return at <= now + DAY && now - at < 28 * DAY;
}

/** Messaged Derek about food within the last 2 weeks, whatever the
 * current key is: he is already in the conversation, so the prompt
 * does not come back just because a new weigh-in changed the key. */
export function plateauMessagedRecently(doc: ProfileDoc, now = Date.now()): boolean {
  const st = doc.nutritionPlateau || {};
  return !!st.messageSentAt && Number.isFinite(ms(st.messageSentAt)) && ms(st.messageSentAt) <= now + DAY && now - ms(st.messageSentAt) < 14 * DAY;
}

/** Whether the prompt should show right now, honoring snooze, a
 * dismissal of this kind of plateau, a recent journal, and a recent
 * message to Derek. */
export function nutritionPlateauVisible(doc: ProfileDoc, now = Date.now()): NutritionPlateau | null {
  const p = nutritionPlateauFor(doc, now);
  if (!p) return null;
  const st = doc.nutritionPlateau || {};
  if (st.snoozedUntil && ms(st.snoozedUntil) > now) return null;
  if (plateauDismissed(doc, p, now)) return null;
  if (plateauMessagedRecently(doc, now)) return null;
  if (st.journalCompletedAt && now - ms(st.journalCompletedAt) < 21 * DAY) return null;
  // A journal in progress keeps the card (it holds the journal), even
  // if the trigger would otherwise quiet down.
  return p;
}

export interface JournalCycle {
  /** Local day keys logged in the current journal cycle, sorted. */
  days: string[];
  /** A journal is under way (started, or entries exist with no stamp). */
  started: boolean;
  /** The current cycle has its 3 days. */
  done: boolean;
  /** A previous cycle finished 21+ days ago, so a new plateau can
   * start a fresh journal. History entries are kept, just not
   * counted as the current cycle. */
  stale: boolean;
}

/** The current 3-day journal cycle. Entries count only on or after
 * the local day journalStartedAt falls on (day keys, not timestamps,
 * so an entry earlier on the start day still counts). Entries from
 * an earlier cycle never count again: once a finished journal is
 * 21+ days old (the same window that lets the prompt show again),
 * the cycle reads as not started, so the client can start fresh
 * and every count (card, Guided Today, Coach, message) says 0.
 * An unfinished journal keeps counting however old it is, and a
 * journal with entries but no start stamp (older save) counts all
 * its entries, as before. */
export function journalCycle(doc: ProfileDoc, now = Date.now()): JournalCycle {
  const st = doc.nutritionPlateau || {};
  const startMs = ms(st.journalStartedAt);
  const startDay = Number.isFinite(startMs) ? localDayKey(new Date(startMs)) : null;
  const entries = (doc.nutritionJournal || [])
    .filter((e) => e.text && e.text.trim() && Number.isFinite(ms(e.date)) && localDayKey(new Date(ms(e.date))) <= localDayKey(new Date(now)))
    .map((e) => ({ t: ms(e.date), day: localDayKey(new Date(ms(e.date))) }))
    .filter((e) => !startDay || e.day >= startDay);
  const days = [...new Set(entries.map((e) => e.day))].sort();
  const done = days.length >= 3;
  if (done) {
    // Completion stamp, or the last logged day when the stamp is
    // missing, decides whether this finished cycle is stale.
    const completedMs = ms(st.journalCompletedAt);
    const finishedMs = Number.isFinite(completedMs) && (!Number.isFinite(startMs) || completedMs >= startMs)
      ? completedMs
      : Math.max(...entries.map((e) => e.t));
    if (now - finishedMs >= 21 * DAY) {
      return { days: [], started: false, done: false, stale: true };
    }
  }
  return { days, started: !!startDay || days.length > 0, done, stale: false };
}

export function journalDaysLogged(doc: ProfileDoc, now = Date.now()): string[] {
  return journalCycle(doc, now).days;
}

export function plateauMessageBody(p: NutritionPlateau): string {
  return [
    'Hi Derek, the app suggested we look at my food.',
    ...p.evidence,
    ...p.foodFacts,
    `My protein target in the app: ${p.proteinTarget}.`,
    'Can we talk through what to adjust? I am happy to keep a simple 3-day food journal if that helps.',
  ].join('\n');
}
