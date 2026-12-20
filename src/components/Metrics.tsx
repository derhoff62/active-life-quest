// Metrics tracker: one metric at a time, with a simple trend line.
// Shared by Progress (client, can log) and Coach (read-only, Derek sees
// the same numbers for each client). All data comes from fields the app
// already records: measurements, weigh-ins, PRs, sleep, steps, cardio.
// Nothing here invents a new log: PRs still come from finishing a
// workout, sleep from Today, steps and cardio from Progress below.
// Weight stays once a week, same day and time, and only the trend over
// weeks matters. Measurements, photos, strength, and how clothes fit
// come first; the scale is last. Steps are logged here in the Steps view.
import { useEffect, useState } from 'react';
import * as api from '../lib/api';
import type { ProfileDoc } from '../lib/store';
import { metCompanionIds, cardioCreditMinutes, loggedToday, lastLoggedLabel, awardBadges, DAILY_UNLOCK_LEVELS, dailyUnlocked, sanityCheck, validateWeightLb, zone2TargetForDoc } from '../lib/store';
import { goalMetricPlan, goalMetricsForDoc, mainGoalType } from '../lib/badges';

type MetricKey =
  | 'weight' | 'waist' | 'chest' | 'hips' | 'arms' | 'thighs'
  | 'strength' | 'sleep' | 'steps' | 'cardio';

const METRICS: { key: MetricKey; label: string; unit: string }[] = [
  { key: 'weight', label: 'Weight', unit: 'lb' },
  { key: 'waist', label: 'Waist', unit: 'inches' },
  { key: 'chest', label: 'Chest', unit: 'inches' },
  { key: 'hips', label: 'Hips', unit: 'inches' },
  { key: 'arms', label: 'Arms', unit: 'inches' },
  { key: 'thighs', label: 'Thighs', unit: 'inches' },
  { key: 'strength', label: 'Strength', unit: 'lb' },
  { key: 'sleep', label: 'Sleep', unit: 'hours' },
  { key: 'steps', label: 'Steps', unit: 'steps' },
  { key: 'cardio', label: 'Cardio', unit: 'min' },
];

// Body measurements live on one measurement entry, alongside waist.
// Old entries only have waist / weight / clothes fit; the new fields are
// optional, so old profiles never crash and never show a fake zero.
const BODY_FIELDS: { key: 'waist' | 'chest' | 'hips' | 'arms' | 'thighs'; label: string }[] = [
  { key: 'waist', label: 'Waist' },
  { key: 'chest', label: 'Chest' },
  { key: 'hips', label: 'Hips' },
  { key: 'arms', label: 'Arms' },
  { key: 'thighs', label: 'Thighs' },
];

interface Point { date: string; value: number; label: string }

function num(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

/** One series per metric, oldest first, from fields the app already logs. */
export function metricSeries(doc: ProfileDoc, key: MetricKey, exercise?: string): Point[] {
  const measurements = doc.measurements || [];
  const byDate = (a: Point, b: Point) => new Date(a.date).getTime() - new Date(b.date).getTime();
  if (key === 'weight') {
    return measurements
      .filter((m) => (m as { kind?: string }).kind === 'weigh-in')
      .map((m) => ({ date: String(m.date), value: num((m as { weight?: unknown }).weight), label: '' }))
      .filter((p): p is Point => p.value !== null)
      .map((p) => ({ ...p, label: `${p.value} lb` }))
      .sort(byDate);
  }
  if (BODY_FIELDS.some((f) => f.key === key)) {
    return measurements
      .map((m) => ({ date: String(m.date), value: num((m as Record<string, unknown>)[key]), label: '' }))
      .filter((p): p is Point => p.value !== null)
      .map((p) => ({ ...p, label: `${p.value} inches` }))
      .sort(byDate);
  }
  if (key === 'strength') {
    if (!exercise) return [];
    return (doc.prs || [])
      .filter((p) => p.exercise === exercise)
      .map((p) => ({ date: p.date, value: p.weight, label: `${p.weight} lb x ${p.reps}` }))
      .sort(byDate);
  }
  if (key === 'sleep') {
    return (doc.sleep || [])
      .map((s) => ({ date: String(s.date), value: num((s as { hours?: unknown }).hours), label: '' }))
      .filter((p): p is Point => p.value !== null)
      .map((p) => ({ ...p, label: `${p.value} ${p.value === 1 ? 'hour' : 'hours'}` }))
      .sort(byDate);
  }
  if (key === 'steps') {
    return (doc.steps || [])
      .map((s) => ({ date: String(s.date), value: num((s as { steps?: unknown }).steps), label: '' }))
      .filter((p): p is Point => p.value !== null)
      .map((p) => ({ ...p, label: `${p.value.toLocaleString()} steps` }))
      .sort(byDate);
  }
  // Cardio: one point per log, credited minutes (HIIT counts double).
  return (doc.cardio || [])
    .map((c) => ({ date: String(c.date), value: cardioCreditMinutes(c as { minutes?: unknown; zone?: unknown }), label: (c as { zone?: string }).zone === 'HIIT' ? `${Number((c as { minutes?: number }).minutes || 0)} min HIIT = ${cardioCreditMinutes(c as { minutes?: unknown; zone?: unknown })} credited` : `${cardioCreditMinutes(c as { minutes?: unknown; zone?: unknown })} min` }))
    .filter((p): p is Point => p.value !== null && p.value > 0)
    .sort(byDate);
}

/** Latest value for one metric, for a one-line Coach summary. */
export function latestMetric(doc: ProfileDoc, key: MetricKey): Point | null {
  const s = metricSeries(doc, key);
  return s.length ? s[s.length - 1] : null;
}

export function TrendChart({ points, unit }: { points: Point[]; unit: string }) {
  if (points.length < 2) {
    return <p className="muted">Log 2 entries to see a trend line here.</p>;
  }
  const W = 340;
  const H = 150;
  const PAD = 8;
  const values = points.map((p) => p.value);
  const realMin = Math.min(...values);
  const realMax = Math.max(...values);
  let min = realMin;
  let max = realMax;
  if (min === max) { min -= 1; max += 1; }
  const span = max - min || 1;
  const x = (i: number) => PAD + (i * (W - PAD * 2)) / Math.max(1, points.length - 1);
  const y = (v: number) => PAD + ((max - v) / span) * (H - PAD * 2 - 18);
  const line = points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ');
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Trend chart, ${points.length} entries, from ${points[0].value} to ${points[points.length - 1].value} ${unit}`}>
        <polyline points={line} fill="none" stroke="#124571" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.value)} r="5" fill="#c9a227" stroke="#124571" strokeWidth="2" />
        ))}
        <text x={PAD} y={H - 4} fontSize="11" fill="#124571">{fmtDate(points[0].date)}</text>
        <text x={W - PAD} y={H - 4} fontSize="11" fill="#124571" textAnchor="end">{fmtDate(points[points.length - 1].date)}</text>
      </svg>
      <p className="small muted" style={{ margin: '2px 0' }}>
        Highest {realMax} {unit} · Lowest {realMin} {unit}{realMin === realMax ? ' (every entry the same)' : ''}
      </p>
    </div>
  );
}

interface MetricsProps {
  doc: ProfileDoc;
  // Omit update/toast for a read-only view (Coach). With them, the client
  // can log measurements and weigh-ins here.
  update?: (fn: (d: ProfileDoc) => void) => void;
  toast?: (msg: string) => void;
}

export default function Metrics({ doc, update, toast }: MetricsProps) {
  const readOnly = !update || !toast;
  // Goal-aware metrics (Derek, Nov 28, 2026): only the metrics that
  // matter for the client's main goal are offered. Core first, optional
  // behind Show more, hidden not offered at all. No goal set yet, or
  // an own-words goal with nothing picked, shows everything as before.
  const plan = goalMetricPlan(doc);
  const [metric, setMetric] = useState<MetricKey>(plan.core[0] ?? plan.optional[0] ?? 'weight');
  // The picked metric is state, so it only initialises once. If the
  // component mounts before the profile loads (no goal yet, default
  // Weight) or the goal changes, the default would stay stuck on
  // Weight even though the goal's first core metric is now Strength
  // or Sleep. Reset to the goal's first core metric whenever the
  // resolved goal type changes. A tap the client makes is kept until
  // the goal itself changes.
  const goalType = mainGoalType(doc);
  const [metricGoal, setMetricGoal] = useState<string | null>(goalType);
  if (metricGoal !== goalType) {
    setMetricGoal(goalType);
    setMetric(plan.core[0] ?? plan.optional[0] ?? 'weight');
  }
  // The picked metric may stop being offered if the goal changes, so
  // the view falls back to the goal's first core metric.
  const effectiveMetric: MetricKey = plan.core.includes(metric) || plan.optional.includes(metric)
    ? metric
    : (plan.core[0] ?? plan.optional[0] ?? 'weight');
  // Body fields offered in the log form: core and optional only, so a
  // hidden measurement can never be logged from here.
  const visibleBodyFields = BODY_FIELDS.filter((f) => plan.core.includes(f.key) || plan.optional.includes(f.key));
  const isOwnWords = mainGoalType(doc) === 'own-words';
  const pickedGoalMetrics = goalMetricsForDoc(doc);
  const [pickMetrics, setPickMetrics] = useState<string[]>([]);
  const [showMetricPick, setShowMetricPick] = useState(false);
  const [exercise, setExercise] = useState('');
  // Drafts survive switching tabs (the form unmounts), so typed work
  // is not lost. Session only, cleared after a successful log.
  const draft = (() => {
    try { return JSON.parse(window.sessionStorage.getItem('al-quest-metrics-draft') || '{}') as { measure?: Record<string, string>; clothes?: string; weigh?: string; steps?: string }; } catch { return {}; }
  })();
  const [measure, setMeasure] = useState<Record<string, string>>(draft.measure || {});
  const [clothes, setClothes] = useState(draft.clothes || '');
  const [weigh, setWeigh] = useState(draft.weigh || '');
  const [weighMsg, setWeighMsg] = useState('');
  const [measureMsg, setMeasureMsg] = useState('');
  const [measureBusy, setMeasureBusy] = useState(false);
  const [stepsToday, setStepsToday] = useState(draft.steps || '');
  const [stepsBusy, setStepsBusy] = useState(false);
  const [weighBusy, setWeighBusy] = useState(false);
  // Soft unit check: a number that looks like kilograms typed into a
  // pounds box pauses for one plain question instead of logging a
  // weigh-in that blocks the real one for a week.
  const [weighConfirm, setWeighConfirm] = useState<{ typed: number; asKgLb: number } | null>(null);
  const [undoArm, setUndoArm] = useState<string | null>(null);
  // Soft unit check, same pattern as the weigh-in: a measurement that
  // looks like centimeters typed into an inches box pauses for one
  // plain question instead of wrecking the trend.
  const [measureConfirm, setMeasureConfirm] = useState<{ asInches: Record<string, string>; converted: Record<string, string>; lines: string[] } | null>(null);
  const [stepsArm, setStepsArm] = useState(false);
  useEffect(() => {
    try { window.sessionStorage.setItem('al-quest-metrics-draft', JSON.stringify({ measure, clothes, weigh, steps: stepsToday })); } catch { /* draft only */ }
  }, [measure, clothes, weigh, stepsToday]);
  const [stepsMsg, setStepsMsg] = useState('');
  const [storageAvailable, setStorageAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    api.fetchUploadsAvailable().then((v) => { if (live) setStorageAvailable(v); }).catch(() => { if (live) setStorageAvailable(false); });
    return () => { live = false; };
  }, []);
  // History (Derek, Nov 25, 2026): latest 5 entries stay visible, the
  // older entries hide behind Show all history at the bottom of the
  // card, after the log forms, so expanding never buries the log form.
  const [showHistory, setShowHistory] = useState(false);

  const exercises = [...new Set((doc.prs || []).map((p) => p.exercise))].sort();
  const pickedExercise = exercise || exercises[0] || '';
  const points = metricSeries(doc, effectiveMetric, pickedExercise);
  const meta = METRICS.find((m) => m.key === effectiveMetric)!;
  const latest = points.length ? points[points.length - 1] : null;
  const first = points.length ? points[0] : null;
  const change = latest && first && points.length >= 2 ? Math.round((latest.value - first.value) * 10) / 10 : null;
  const cardioWeek = effectiveMetric === 'cardio'
    ? (doc.cardio || [])
      .filter((c) => Date.now() - new Date(String(c.date)).getTime() < 7 * 24 * 60 * 60 * 1000)
      .reduce((s, c) => s + cardioCreditMinutes(c as { minutes?: unknown; zone?: unknown }), 0)
    : null;
  const cardioTotal = (doc.cardio || [])
    .reduce((s, c) => s + cardioCreditMinutes(c as { minutes?: unknown; zone?: unknown }), 0);
  const stepsWeek = effectiveMetric === 'steps'
    ? (doc.steps || [])
      .filter((s) => Date.now() - new Date(String(s.date)).getTime() < 7 * 24 * 60 * 60 * 1000)
      .reduce((t, s) => t + Number((s as { steps?: number }).steps || 0), 0)
    : null;

  function logSteps() {
    if (!update || !toast || stepsBusy) return;
    const check = sanityCheck('steps', stepsToday);
    if (!stepsToday.trim() || !check.ok || check.value < 1 || !Number.isInteger(check.value)) {
      setStepsMsg(!check.ok && stepsToday.trim() ? check.reason : 'Enter your whole steps for today, 1 or more. For example, 6500. Zero steps earns nothing, so it does not log.');
      return;
    }
    if (check.value > 30000 && !stepsArm) {
      setStepsArm(true);
      setStepsMsg(`That is ${check.value.toLocaleString()} steps in one day. Check for an extra zero. If it is right, tap Log steps again.`);
      return;
    }
    setStepsArm(false);
    setStepsBusy(true);
    window.setTimeout(() => setStepsBusy(false), 700);
    const steps = check.value;
    const wren = metCompanionIds(doc).has('wren');
    // First steps log of the day is the walk attack: +1 mana
    // in Combat. Logging steps again today adds to the count,
    // not to mana.
    const firstWalkToday = !loggedToday(doc.steps);
    // Walk attacks unlock at Level 3: below that, steps
    // still log as a metric, they just earn no mana or attack.
    const walkOpen = dailyUnlocked(doc, 'walk');
    const manaGain = firstWalkToday && walkOpen && doc.mana < 10;
    update((d) => {
      d.steps.push({ id: `s${Date.now()}`, date: new Date().toISOString(), steps, xpGain: wren && firstWalkToday ? 5 : 0, manaGain });
      // Wren's +5 XP is once a day, on the first steps log: logging
      // steps again today still adds to the count, never to XP.
      if (wren && firstWalkToday) d.xp += 5;
      if (manaGain) d.mana = Math.min(10, d.mana + 1);
    });
    const xpNote = wren && firstWalkToday ? ' +5 XP from Wren.' : '';
    const manaNote = manaGain ? ' +1 mana.' : firstWalkToday && walkOpen ? ' Your mana is already full.' : '';
    toast(`Steps logged: ${steps.toLocaleString()}.`);
    setStepsMsg(`Steps logged: ${steps.toLocaleString()}.${xpNote}${manaNote}`);
    setStepsToday('');
  }

  function logMeasurement(confirmed?: Record<string, string>) {
    if (!update || !toast || measureBusy) return;
    const filled: Record<string, string> = {};
    const ranges: Record<string, [number, number]> = { waist: [15, 100], chest: [15, 100], hips: [15, 100], arms: [5, 40], thighs: [8, 60] };
    for (const f of visibleBodyFields) {
      const raw = (measure[f.key] || '').trim();
      if (!raw) continue;
      const n = Number(raw);
      const [lo, hi] = ranges[f.key] || [1, 100];
      if (!Number.isFinite(n) || n < lo || n > hi) {
        setMeasureMsg(`Enter ${f.label.toLowerCase()} in inches, from ${lo} to ${hi}. For example, 38.5. A number outside that looks like a typo, so nothing was saved. Check it and try again.`);
        return;
      }
      filled[f.key] = String(Math.round(n * 10) / 10);
    }
    if (Object.keys(filled).length === 0 && !clothes.trim()) {
      setMeasureMsg('Enter at least one measurement, or how clothes fit.');
      return;
    }
    if (!confirmed) {
      // Looks like centimeters: waist, chest, or hips at 65 or more
      // inches is rare, and the same number in centimeters converts
      // to an ordinary inches value. Ask, never silently convert.
      const cmFields = visibleBodyFields.filter((f) => ['waist', 'chest', 'hips'].includes(f.key) && Number(filled[f.key] || 0) >= 65);
      if (cmFields.length > 0) {
        const converted = { ...filled };
        const lines = cmFields.map((f) => {
          const cm = Number(filled[f.key]);
          const inches = Math.round((cm / 2.54) * 10) / 10;
          converted[f.key] = String(inches);
          return `${f.label}: you typed ${cm}. As inches that is ${cm} inches. If your tape showed ${cm} centimeters, that is about ${inches} inches.`;
        });
        setMeasureConfirm({ asInches: filled, converted, lines });
        return;
      }
    }
    setMeasureConfirm(null);
    const finalFilled = confirmed ?? filled;
    setMeasureBusy(true);
    window.setTimeout(() => setMeasureBusy(false), 700);
    const entry = { ...finalFilled, clothesFit: clothes.trim().slice(0, 120) || undefined };
    const fern = metCompanionIds(doc).has('fern');
    // Fern's +5 XP is once a day, on the first measurement of the day:
    // logging measurements again today still saves them, never XP.
    const firstMeasureToday = !loggedToday(doc.measurements);
    update((d) => {
      d.measurements.push({ id: `m${Date.now()}`, date: new Date().toISOString(), ...entry, xpGain: fern && firstMeasureToday ? 5 : 0 });
      if (fern && firstMeasureToday) d.xp += 5;
      // Badges fire when the measurement is saved, not on the next
      // workout: the measurement-tracker badge is earned here.
      awardBadges(d);
    });
    toast('Measurement saved.');
    setMeasureMsg(fern && firstMeasureToday ? 'Measurement saved. +5 XP from Fern.' : 'Measurement saved.');
    setMeasure({});
    setClothes('');
  }

  function logWeighIn(confirmedValue?: number) {
    if (!update || !toast || weighBusy) return;
    const typed = confirmedValue ?? Number(weigh);
    const weighCheck = validateWeightLb(String(typed));
    if ((confirmedValue === undefined && !weigh.trim()) || !weighCheck.ok || weighCheck.value < 50) {
      setWeighMsg(weigh.trim() && !weighCheck.ok ? weighCheck.reason : 'Enter your weight in pounds, from 50 to 700. For example, 188. A smaller number looks like a typo, and a wrong weigh-in blocks the next one for a week, so nothing was saved.');
      return;
    }
    setWeighBusy(true);
    window.setTimeout(() => setWeighBusy(false), 700);
    // Once a week, same day and time: a weigh-in in the last 6 days is
    // already this week's one. Daily weigh-ins stay blocked.
    const sixDaysAgo = Date.now() - 6 * 24 * 60 * 60 * 1000;
    const recent = (doc.measurements || []).some(
      (m) => (m as { kind?: string }).kind === 'weigh-in' && new Date(String(m.date)).getTime() >= sixDaysAgo,
    );
    if (recent) {
      setWeighMsg('You already weighed in this week. Same day and time next week, and only the trend over weeks matters. If that weigh-in was a typo, undo it below, then log the right number.');
      return;
    }
    if (confirmedValue === undefined) {
      const weighIns = (doc.measurements || []).filter((m) => (m as { kind?: string }).kind === 'weigh-in');
      const lastLb = weighIns.length ? Number((weighIns[weighIns.length - 1] as { weight?: number }).weight || 0) : 0;
      const asKgLb = Math.round(typed * 2.20462 * 10) / 10;
      // Looks like kilograms: a small number with no (or a much
      // heavier) last weigh-in, or a sharp drop that lands right
      // back near the last weigh-in once converted from kilograms.
      const looksKg = asKgLb <= 700 && (
        (typed <= 130 && (lastLb === 0 || lastLb >= typed * 1.5))
        || (lastLb > 0 && typed < lastLb * 0.75 && Math.abs(asKgLb - lastLb) <= lastLb * 0.25)
      );
      if (looksKg) {
        setWeighBusy(false);
        setWeighConfirm({ typed, asKgLb });
        return;
      }
    }
    setWeighConfirm(null);
    update((d) => {
      d.measurements.push({ id: `m${Date.now()}`, date: new Date().toISOString(), weight: Math.round(typed * 10) / 10, kind: 'weigh-in', xpGain: metCompanionIds(doc).has('fern') ? 5 : 0 });
      if (metCompanionIds(doc).has('fern')) d.xp += 5;
      // Badges fire when the weigh-in is logged, not on the next workout.
      awardBadges(d);
    });
    setWeigh('');
    setWeighMsg('Weigh-in logged.');
    toast('Weigh-in logged.');
  }

  const isBody = BODY_FIELDS.some((f) => f.key === effectiveMetric);

  return (
    <div className="card">
      <p className="small muted">
        Do not live on the scale. Weight swings a few pounds day to day with water, food, and sleep, and muscle gain can hide fat loss.
        Track measurements, how clothes fit, and strength first. Pick one metric at a time.
      </p>
      <p className="small muted">
        Progress photos are private. Only you and Derek see a photo you send him, and posting one anywhere else takes your separate permission first. {storageAvailable === false ? 'Photo uploads in the app are not turned on yet, so there is no photo button here. Do not try to upload one in the app yet.' : 'If you send Derek a progress photo, it stays between you and Derek unless you separately say he may post it.'}
      </p>
      {doc.goals.length > 0 && (
        <p className="small muted">Shown for your goal: <strong>{doc.goals[0].label}</strong>. These are the metrics that matter for it. The rest are optional or not shown.</p>
      )}
      {plan.coreNote && <p className="small">{plan.coreNote}</p>}
      {isOwnWords && !readOnly && (pickedGoalMetrics.length === 0 || showMetricPick) && (
        <div style={{ marginTop: 10 }}>
          <p><strong>Pick 1 or 2 metrics that matter for your goal.</strong></p>
          {METRICS.map((m) => {
            const checked = pickMetrics.includes(m.key);
            const atMax = pickMetrics.length >= 2 && !checked;
            return (
              <label key={m.key} style={{ display: 'block', margin: '4px 0' }}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={atMax}
                  onChange={() => setPickMetrics((prev) => checked ? prev.filter((k) => k !== m.key) : [...prev, m.key])}
                />{' '}
                {m.label}
              </label>
            );
          })}
          <p className="small muted" aria-live="polite">
            {pickMetrics.length === 0
              ? 'Tick at least 1 box above, then Save my metrics turns on.'
              : pickMetrics.length >= 2
                ? 'That is 2 picked, the most allowed. Untick one if you want a different one.'
                : 'One picked. You can pick one more, or save now.'}
          </p>
          <button
            className="primary"
            style={{ marginTop: 8 }}
            disabled={pickMetrics.length === 0}
            onClick={() => {
              if (!update || !toast) return;
              const picked = pickMetrics.slice(0, 2);
              update((d) => { d.goalMetrics = picked; });
              setShowMetricPick(false);
              setMetric(picked[0] as MetricKey);
              toast('Metrics picked for your goal.');
            }}
          >
            Save my metrics
          </button>
        </div>
      )}
      {isOwnWords && pickedGoalMetrics.length > 0 && !showMetricPick && !readOnly && (
        <p className="small muted">
          Tracking {pickedGoalMetrics.map((k) => METRICS.find((m) => m.key === k)?.label).join(' and ')} for your goal.{' '}
          <button
            onClick={() => { setPickMetrics(pickedGoalMetrics); setShowMetricPick(true); }}
          >
            Change metrics
          </button>
        </p>
      )}
      <div className="row" role="group" aria-label="Pick a metric">
        {METRICS.filter((m) => plan.core.includes(m.key)).map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setMetric(m.key)}
            aria-pressed={effectiveMetric === m.key}
            style={{ flex: '1 1 30%', minWidth: 0, paddingLeft: 8, paddingRight: 8, ...(effectiveMetric === m.key ? { background: '#124571', color: '#fff' } : {}) }}
          >
            {m.label}
          </button>
        ))}
      </div>
      {plan.optional.length > 0 && (
        <details style={{ marginTop: 8 }}>
          <summary>More metrics (optional)</summary>
          <div className="row" role="group" aria-label="More metrics, optional" style={{ marginTop: 8 }}>
            {METRICS.filter((m) => plan.optional.includes(m.key)).map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setMetric(m.key)}
                aria-pressed={effectiveMetric === m.key}
                style={effectiveMetric === m.key ? { background: '#124571', color: '#fff' } : {}}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="small muted">Optional. No reminder for these, log them only if you want to.</p>
        </details>
      )}

      {effectiveMetric === 'strength' && exercises.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <label htmlFor="metric-exercise">Which lift?</label>
          <select id="metric-exercise" value={pickedExercise} onChange={(e) => setExercise(e.target.value)}>
            {exercises.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
        </div>
      )}

      <div style={{ marginTop: 10 }}>
        {points.length === 0 ? (
          <p className="muted">
            {effectiveMetric === 'weight' && 'No weigh-ins yet. Log one below, once a week, same day and time.'}
            {isBody && 'No measurements for this one yet. Log one below.'}
            {effectiveMetric === 'strength' && 'No personal records yet. A personal record means beating your all-time best on a move. Your first log of a move is the baseline, not a record. Next step: do a workout in Train. Records appear here on their own.'}
            {effectiveMetric === 'sleep' && 'No sleep logged yet. Next step: tap Health at the bottom, then Sleep, then Log sleep.'}
            {effectiveMetric === 'steps' && 'No steps logged yet. Log them below.'}
            {effectiveMetric === 'cardio' && `No cardio logged yet. Next step: tap Health at the bottom, then Cardio, then Log cardio. Your current target is ${zone2TargetForDoc(doc).minutes} minutes in 7 days, building toward 150 to 300. Zone 2 means easy enough to talk in full sentences.`}
          </p>
        ) : (
          <>
            <p>
              <strong>Latest: {latest!.label}</strong> · {fmtDate(latest!.date)}
              {change !== null && (
                <> · Change since first: {change > 0 ? '+' : ''}{change} {meta.unit} (first {first!.label}, {fmtDate(first!.date)})</>
              )}
            </p>
            {effectiveMetric === 'weight' && <p className="small muted">Only the trend over weeks matters, not one weigh-in.</p>}
            {effectiveMetric === 'cardio' && cardioWeek !== null && <p className="small">Last 7 days: {cardioWeek} {cardioWeek === 1 ? 'minute' : 'minutes'} of your current {zone2TargetForDoc(doc).minutes} minute target, building toward 150 to 300. Total logged: {cardioTotal} {cardioTotal === 1 ? 'minute' : 'minutes'}.</p>}
            {effectiveMetric === 'steps' && stepsWeek !== null && <p className="small">Last 7 days: {stepsWeek.toLocaleString()} steps.</p>}
            <TrendChart points={points} unit={meta.unit} />
            <p className="small muted">{points.length} {points.length === 1 ? 'entry' : 'entries'} logged.</p>
            {points.slice(-5).reverse().map((p, i) => (
              <p key={i} className="small" style={{ margin: '2px 0' }}>{fmtDate(p.date)}: {p.label}</p>
            ))}
          </>
        )}
      </div>

      {!readOnly && isBody && (
        <div style={{ marginTop: 12 }}>
          <h4 style={{ margin: '0 0 6px' }}>Log measurements (inches, optional)</h4>
          <p className="small muted">Log them together, once a week if you like. Leave any blank you do not want to track.</p>
          <div className="grid2">
            {visibleBodyFields.map((f) => (
              <div key={f.key}>
                <label htmlFor={`metric-${f.key}`}>{f.label} (inches)</label>
                <input
                  id={`metric-${f.key}`}
                  inputMode="decimal"
                  value={measure[f.key] || ''}
                  onChange={(e) => { setMeasure((prev) => ({ ...prev, [f.key]: e.target.value })); setMeasureConfirm(null); }}
                  placeholder="e.g. 38.5"
                  maxLength={6}
                />
              </div>
            ))}
          </div>
          <label htmlFor="metric-clothes">How do clothes fit?</label>
          <input id="metric-clothes" value={clothes} maxLength={120} onChange={(e) => setClothes(e.target.value)} placeholder="e.g. Belt one notch tighter" />
          <p className="small muted">Short is fine. {clothes.length} of 120 characters.</p>
          <button className="primary" style={{ marginTop: 10 }} disabled={measureBusy} onClick={() => logMeasurement()}>
            {measureBusy ? 'Saving…' : 'Log measurement'}
          </button>
          {measureConfirm && (
            <div className="notice" role="group" aria-label="Check the measurement unit">
              <p style={{ margin: '0 0 8px' }}><strong>Check the unit.</strong> These boxes are inches.</p>
              {measureConfirm.lines.map((l) => <p key={l} style={{ margin: '0 0 8px' }}>{l}</p>)}
              <div className="row">
                <button type="button" className="primary" disabled={measureBusy} onClick={() => setMeasureConfirm(null)}>Keep editing</button>
                <button type="button" disabled={measureBusy} onClick={() => logMeasurement(measureConfirm.asInches)}>Log as inches, as typed</button>
                <button type="button" disabled={measureBusy} onClick={() => logMeasurement(measureConfirm.converted)}>Log the centimeter numbers converted to inches</button>
              </div>
            </div>
          )}
          {measureMsg && <p className={measureMsg.startsWith('Measurement saved') || measureMsg.startsWith('Last measurement removed') ? 'ok' : 'error'} role={measureMsg.startsWith('Measurement saved') || measureMsg.startsWith('Last measurement') ? 'status' : 'alert'}>{measureMsg}</p>}
          {(() => {
            const todays = (doc.measurements || []).filter((m) => (m as { kind?: string }).kind !== 'weigh-in' && loggedToday([m]));
            const last = todays[todays.length - 1];
            if (!last) return null;
            const confirming = undoArm === 'measure';
            return (
              <div className="row" style={{ marginTop: 8 }}>
                <span className="small muted" style={{ flex: '1 1 12rem' }}>Wrong measurement today? Undo the last one, then log it again.</span>
                <button type="button" onClick={() => {
                  if (!confirming) { setUndoArm('measure'); return; }
                  setUndoArm(null);
                  update((d) => {
                    const i = (d.measurements || []).findIndex((m) => m.id === last.id);
                    if (i < 0) return;
                    const removed = d.measurements[i] as { xpGain?: number };
                    d.measurements.splice(i, 1);
                    if (removed.xpGain) d.xp = Math.max(0, d.xp - removed.xpGain);
                  });
                  setMeasureMsg('Last measurement removed. Log it again above with the right numbers.');
                  toast('Last measurement removed.');
                }}>{confirming ? 'Tap again to undo' : 'Undo last measurement'}</button>
                {confirming && <button type="button" onClick={() => setUndoArm(null)}>Keep it</button>}
              </div>
            );
          })()}
        </div>
      )}

      {!readOnly && effectiveMetric === 'weight' && (
        <div id="weigh-in" style={{ marginTop: 12 }}>
          <label htmlFor="metric-weigh">Once-a-week weigh-in (pounds, same day and time)</label>
          {(() => {
            const weighIns = (doc.measurements || []).filter((m) => (m as { kind?: string }).kind === 'weigh-in');
            return weighIns.length > 0 ? <p className="small muted">Last logged {new Date(String(weighIns[weighIns.length - 1].date)).toLocaleDateString()}.</p> : <p className="small muted">No weigh-in logged yet.</p>;
          })()}
          <input id="metric-weigh" inputMode="decimal" min={50} max={700} maxLength={6} value={weigh} onChange={(e) => { setWeigh(e.target.value); setWeighMsg(''); setWeighConfirm(null); }} placeholder="e.g. 188" />
          <button className="primary" style={{ marginTop: 8 }} disabled={weighBusy} onClick={() => logWeighIn()}>{weighBusy ? 'Saving…' : 'Log weigh-in'}</button>
          {weighConfirm && (
            <div className="notice" role="group" aria-label="Check the weight unit">
              <p style={{ margin: '0 0 8px' }}><strong>Check the unit.</strong> You typed {weighConfirm.typed}. This box is pounds, so that logs as {weighConfirm.typed} pounds. If your scale showed {weighConfirm.typed} kilograms, that is about {weighConfirm.asKgLb} pounds.</p>
              <div className="row">
                <button type="button" className="primary" disabled={weighBusy} onClick={() => setWeighConfirm(null)}>Keep editing</button>
                <button type="button" disabled={weighBusy} onClick={() => logWeighIn(weighConfirm.typed)}>Log {weighConfirm.typed} pounds</button>
                <button type="button" disabled={weighBusy} onClick={() => logWeighIn(weighConfirm.asKgLb)}>Log {weighConfirm.asKgLb} pounds instead</button>
              </div>
            </div>
          )}
          {weighMsg && <p className={weighMsg.startsWith('Weigh-in logged') || weighMsg.startsWith('Weigh-in removed') ? 'ok' : 'error'} role={weighMsg.startsWith('Weigh-in logged') ? 'status' : 'alert'}>{weighMsg}</p>}
          {(() => {
            const weighIns = (doc.measurements || []).filter((m) => (m as { kind?: string }).kind === 'weigh-in');
            const last = weighIns[weighIns.length - 1];
            if (!last || Date.now() - new Date(String(last.date)).getTime() >= 6 * 24 * 60 * 60 * 1000) return null;
            const confirming = undoArm === 'weigh';
            return (
              <div className="row" style={{ marginTop: 8 }}>
                <span className="small muted" style={{ flex: '1 1 12rem' }}>Was that weigh-in a typo? Undo it, then log the right number. This is the only way to weigh in again this week.</span>
                <button type="button" onClick={() => {
                  if (!confirming) { setUndoArm('weigh'); return; }
                  setUndoArm(null);
                  update((d) => {
                    const i = (d.measurements || []).findIndex((m) => m.id === last.id);
                    if (i < 0) return;
                    const removed = d.measurements[i] as { xpGain?: number };
                    d.measurements.splice(i, 1);
                    if (removed.xpGain) d.xp = Math.max(0, d.xp - removed.xpGain);
                  });
                  setWeighMsg('Weigh-in removed. Log the right number above.');
                  toast('Weigh-in removed.');
                }}>{confirming ? 'Tap again to undo' : 'Undo this weigh-in'}</button>
                {confirming && <button type="button" onClick={() => setUndoArm(null)}>Keep it</button>}
              </div>
            );
          })()}
        </div>
      )}

      {!readOnly && effectiveMetric === 'strength' && (
        <p className="small muted" style={{ marginTop: 12 }}>Personal records are recorded when you finish a workout in Train. There is nothing to type here. Beat your all-time best on a move and it counts here. Your first log of a move is the baseline, not a record.</p>
      )}
      {!readOnly && effectiveMetric === 'sleep' && (
        <p className="small muted" style={{ marginTop: 12 }}>Sleep is logged in Health, under Sleep. Tap Health at the bottom, then Sleep. There is nothing to type here.</p>
      )}
      {!readOnly && effectiveMetric === 'steps' && (
        <div style={{ marginTop: 12 }}>
          <h4 style={{ margin: '0 0 6px' }}>Steps (optional)</h4>
          <p className="small muted">Steps are optional. Log today's count if you track them. XP means experience points, earned for showing up, and mana is the fuel for your spells in a boss round.{dailyUnlocked(doc, 'walk') ? '' : ` Walk attacks unlock at Level ${DAILY_UNLOCK_LEVELS.walk}.`}</p>
          {lastLoggedLabel(doc.steps || []) && <p className="small muted">{lastLoggedLabel(doc.steps || [])}.</p>}
          <label htmlFor="metric-steps">Steps today</label>
          <div className="row">
            <input id="metric-steps" inputMode="numeric" min={1} max={100000} maxLength={6} value={stepsToday} onChange={(e) => { setStepsToday(e.target.value); setStepsMsg(''); setStepsArm(false); }} placeholder="e.g. 6500" style={{ maxWidth: 160 }} aria-label="Steps today" />
            <button className="primary" disabled={stepsBusy} onClick={logSteps}>
              {stepsBusy ? 'Saving…' : stepsArm ? 'Tap again to log these steps' : 'Log steps'}
            </button>
          </div>
          {stepsMsg && <p className={stepsMsg.startsWith('Steps logged') || stepsMsg.startsWith('Last steps entry removed') ? 'ok' : 'error'} role={stepsMsg.startsWith('Steps logged') || stepsMsg.startsWith('Last steps') ? 'status' : 'alert'}>{stepsMsg}</p>}
          {(() => {
            const todays = (doc.steps || []).filter((x) => loggedToday([x]));
            const last = todays[todays.length - 1];
            if (!last) return null;
            const confirming = undoArm === 'steps';
            return (
              <div className="row" style={{ marginTop: 8 }}>
                <span className="small muted" style={{ flex: '1 1 12rem' }}>Wrong steps today? Undo the last entry, then log the right count. Logging again adds to today, it does not replace it.</span>
                <button type="button" onClick={() => {
                  if (!confirming) { setUndoArm('steps'); return; }
                  setUndoArm(null);
                  update((d) => {
                    const i = (d.steps || []).findIndex((x) => x.id === last.id);
                    if (i < 0) return;
                    const removed = d.steps[i] as { xpGain?: number; manaGain?: boolean };
                    d.steps.splice(i, 1);
                    if (removed.xpGain) d.xp = Math.max(0, d.xp - removed.xpGain);
                    if (removed.manaGain) d.mana = Math.max(0, d.mana - 1);
                  });
                  setStepsMsg('Last steps entry removed. Log the right count above.');
                  toast('Last steps entry removed.');
                }}>{confirming ? 'Tap again to undo' : 'Undo last steps'}</button>
                {confirming && <button type="button" onClick={() => setUndoArm(null)}>Keep it</button>}
              </div>
            );
          })()}
        </div>
      )}
      {!readOnly && effectiveMetric === 'cardio' && (
        <p className="small muted" style={{ marginTop: 12 }}>Log cardio in Health, under Cardio. Tap Health at the bottom, then Cardio. It shows up here. There is nothing to type here. Your current target is {zone2TargetForDoc(doc).minutes} minutes in 7 days, building toward 150 to 300. Zone 2 means easy enough to talk in full sentences. HIIT means short hard efforts with rest between, and only the hard minutes count double.</p>
      )}

      {points.length > 5 && (
        <div style={{ marginTop: 12 }}>
          <button aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)}>{showHistory ? 'Hide history' : `Show all history (${points.length - 5} older)`}</button>
          {showHistory && points.slice(0, points.length - 5).reverse().map((p, i) => (
            <p key={i} className="small" style={{ margin: '2px 0' }}>{fmtDate(p.date)}: {p.label}</p>
          ))}
        </div>
      )}
    </div>
  );
}
