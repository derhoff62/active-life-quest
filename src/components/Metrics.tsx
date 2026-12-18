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
import { metCompanionIds, cardioCreditMinutes, loggedToday, lastLoggedLabel, awardBadges, DAILY_UNLOCK_LEVELS, dailyUnlocked, sanityCheck, validateWeightLb } from '../lib/store';
import { goalMetricPlan, goalMetricsForDoc, mainGoalType } from '../lib/badges';

type MetricKey =
  | 'weight' | 'waist' | 'chest' | 'hips' | 'arms' | 'thighs'
  | 'strength' | 'sleep' | 'steps' | 'cardio';

const METRICS: { key: MetricKey; label: string; unit: string }[] = [
  { key: 'weight', label: 'Weight', unit: 'lb' },
  { key: 'waist', label: 'Waist', unit: 'in' },
  { key: 'chest', label: 'Chest', unit: 'in' },
  { key: 'hips', label: 'Hips', unit: 'in' },
  { key: 'arms', label: 'Arms', unit: 'in' },
  { key: 'thighs', label: 'Thighs', unit: 'in' },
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
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString();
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
      .map((p) => ({ ...p, label: `${p.value} in` }))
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
  let min = Math.min(...values);
  let max = Math.max(...values);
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
        Highest {max} {unit} · Lowest {min} {unit}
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
  const [measure, setMeasure] = useState<Record<string, string>>({});
  const [clothes, setClothes] = useState('');
  const [weigh, setWeigh] = useState('');
  const [weighMsg, setWeighMsg] = useState('');
  const [measureMsg, setMeasureMsg] = useState('');
  const [measureBusy, setMeasureBusy] = useState(false);
  const [stepsToday, setStepsToday] = useState('');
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
  const change = latest && first && points.length >= 2 ? latest.value - first.value : null;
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
    if (!update || !toast) return;
    const check = sanityCheck('steps', stepsToday);
    if (!stepsToday || !check.ok) {
      setStepsMsg(stepsToday ? check.reason : 'Enter your steps for today.');
      return;
    }
    const steps = Math.round(check.value);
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
      d.steps.push({ id: `s${Date.now()}`, date: new Date().toISOString(), steps });
      // Wren's +5 XP is once a day, on the first steps log: logging
      // steps again today still adds to the count, never to XP.
      if (wren && firstWalkToday) d.xp += 5;
      if (manaGain) d.mana = Math.min(10, d.mana + 1);
    });
    const xpNote = wren && firstWalkToday ? ' +5 XP from Wren.' : '';
    const manaNote = manaGain ? ' +1 mana.' : firstWalkToday && walkOpen ? ' Your mana is already full.' : '';
    toast(`Steps logged: ${steps.toLocaleString()}.${xpNote}${manaNote}`);
    setStepsMsg(`Steps logged: ${steps.toLocaleString()}.${xpNote}${manaNote}`);
    setStepsToday('');
  }

  function logMeasurement() {
    if (!update || !toast || measureBusy) return;
    const filled: Record<string, string> = {};
    for (const f of visibleBodyFields) {
      const raw = (measure[f.key] || '').trim();
      if (!raw) continue;
      const n = Number(raw);
      if (Number.isNaN(n) || n <= 0 || n > 100) {
        setMeasureMsg(`Enter ${f.label.toLowerCase()} in inches, as a number over 0 and no more than 100. A bigger number looks like a typo.`);
        return;
      }
      filled[f.key] = raw;
    }
    if (Object.keys(filled).length === 0 && !clothes.trim()) {
      setMeasureMsg('Enter at least one measurement, or how clothes fit.');
      return;
    }
    setMeasureBusy(true);
    window.setTimeout(() => setMeasureBusy(false), 700);
    const entry = { ...filled, clothesFit: clothes.trim() || undefined };
    const fern = metCompanionIds(doc).has('fern');
    // Fern's +5 XP is once a day, on the first measurement of the day:
    // logging measurements again today still saves them, never XP.
    const firstMeasureToday = !loggedToday(doc.measurements);
    update((d) => {
      d.measurements.push({ id: `m${Date.now()}`, date: new Date().toISOString(), ...entry });
      if (fern && firstMeasureToday) d.xp += 5;
      // Badges fire when the measurement is saved, not on the next
      // workout: the measurement-tracker badge is earned here.
      awardBadges(d);
    });
    toast(fern && firstMeasureToday ? 'Measurement saved. +5 XP from Fern.' : 'Measurement saved.');
    setMeasureMsg(fern && firstMeasureToday ? 'Measurement saved. +5 XP from Fern.' : 'Measurement saved.');
    setMeasure({});
    setClothes('');
  }

  function logWeighIn() {
    if (!update || !toast) return;
    const weighCheck = validateWeightLb(weigh);
    if (!weigh || !weighCheck.ok || weighCheck.value <= 0) {
      setWeighMsg(weigh && !weighCheck.ok ? weighCheck.reason : 'Enter your weight in pounds.');
      return;
    }
    // Once a week, same day and time: a weigh-in in the last 6 days is
    // already this week's one. Daily weigh-ins stay blocked.
    const sixDaysAgo = Date.now() - 6 * 24 * 60 * 60 * 1000;
    const recent = (doc.measurements || []).some(
      (m) => (m as { kind?: string }).kind === 'weigh-in' && new Date(String(m.date)).getTime() >= sixDaysAgo,
    );
    if (recent) {
      setWeighMsg('You already weighed in this week. Same day and time next week, and only the trend over weeks matters.');
      return;
    }
    update((d) => {
      d.measurements.push({ id: `m${Date.now()}`, date: new Date().toISOString(), weight: Number(weigh), kind: 'weigh-in' });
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
            Change
          </button>
        </p>
      )}
      <div className="row" role="group" aria-label="Pick a metric">
        {METRICS.filter((m) => plan.core.includes(m.key)).map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setMetric(m.key)}
            style={effectiveMetric === m.key ? { background: '#124571', color: '#fff' } : {}}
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
            {effectiveMetric === 'strength' && 'No personal records yet. A personal record means beating your all-time best on a move. Your first log of a move is the baseline, not a record.'}
            {effectiveMetric === 'sleep' && 'No sleep logged yet. Log it in Health, under Sleep.'}
            {effectiveMetric === 'steps' && 'No steps logged yet. Log them below.'}
            {effectiveMetric === 'cardio' && 'No cardio logged yet. Log it in Health, under Cardio. Target 150 to 300 minutes a week, Zone 2.'}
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
            {effectiveMetric === 'cardio' && cardioWeek !== null && <p className="small">Last 7 days: {cardioWeek} {cardioWeek === 1 ? 'minute' : 'minutes'} of the 150 to 300 target. Total logged: {cardioTotal} {cardioTotal === 1 ? 'minute' : 'minutes'}.</p>}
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
                <label htmlFor={`metric-${f.key}`}>{f.label} (in)</label>
                <input
                  id={`metric-${f.key}`}
                  inputMode="decimal"
                  value={measure[f.key] || ''}
                  onChange={(e) => setMeasure((prev) => ({ ...prev, [f.key]: e.target.value }))}
                  placeholder="e.g. 38.5"
                />
              </div>
            ))}
          </div>
          <label htmlFor="metric-clothes">How do clothes fit?</label>
          <input id="metric-clothes" value={clothes} onChange={(e) => setClothes(e.target.value)} placeholder="e.g. Belt one notch tighter" />
          <button className="primary" style={{ marginTop: 10 }} disabled={measureBusy} onClick={logMeasurement}>
            {measureBusy ? 'Saving…' : 'Log measurement'}
          </button>
          {measureMsg && <p className={measureMsg.startsWith('Enter') ? 'error' : 'ok'}>{measureMsg}</p>}
        </div>
      )}

      {!readOnly && effectiveMetric === 'weight' && (
        <div id="weigh-in" style={{ marginTop: 12 }}>
          <label htmlFor="metric-weigh">Once-a-week weigh-in (lb, same day and time)</label>
          {(() => {
            const weighIns = (doc.measurements || []).filter((m) => (m as { kind?: string }).kind === 'weigh-in');
            return weighIns.length > 0 ? <p className="small muted">Last logged {new Date(String(weighIns[weighIns.length - 1].date)).toLocaleDateString()}.</p> : <p className="small muted">No weigh-in logged yet.</p>;
          })()}
          <input id="metric-weigh" inputMode="decimal" value={weigh} onChange={(e) => { setWeigh(e.target.value); setWeighMsg(''); }} placeholder="e.g. 188" />
          <button style={{ marginTop: 8 }} onClick={logWeighIn}>Log weigh-in</button>
          {weighMsg && <p className={weighMsg.startsWith('Weigh-in logged') ? 'ok' : 'error'}>{weighMsg}</p>}
        </div>
      )}

      {!readOnly && effectiveMetric === 'strength' && (
        <p className="small muted" style={{ marginTop: 12 }}>Personal records are recorded when you finish a workout. Beat your all-time best on a move and it counts here. Your first log of a move is the baseline, not a record.</p>
      )}
      {!readOnly && effectiveMetric === 'sleep' && (
        <p className="small muted" style={{ marginTop: 12 }}>Sleep is logged in Health, under Sleep.</p>
      )}
      {!readOnly && effectiveMetric === 'steps' && (
        <div style={{ marginTop: 12 }}>
          <h4 style={{ margin: '0 0 6px' }}>Steps (optional)</h4>
          <p className="small muted">Steps are optional. Log today's count if you track them. XP means experience points, earned for showing up, and mana is the fuel for your spells in a boss round.{dailyUnlocked(doc, 'walk') ? '' : ` Walk attacks unlock at Level ${DAILY_UNLOCK_LEVELS.walk}.`}</p>
          {lastLoggedLabel(doc.steps || []) && <p className="small muted">{lastLoggedLabel(doc.steps || [])}.</p>}
          <div className="row">
            <input inputMode="numeric" value={stepsToday} onChange={(e) => { setStepsToday(e.target.value); setStepsMsg(''); }} placeholder="Steps today" style={{ maxWidth: 140 }} aria-label="Steps today" />
            <button className="primary" onClick={logSteps}>
              Log steps
            </button>
          </div>
          {stepsMsg && <p className={stepsMsg.startsWith('Steps logged') ? 'ok' : 'error'}>{stepsMsg}</p>}
        </div>
      )}
      {!readOnly && effectiveMetric === 'cardio' && (
        <p className="small muted" style={{ marginTop: 12 }}>Log cardio in Health, under Cardio. It shows up here. Target 150 to 300 minutes a week, Zone 2, easy enough to talk. High intensity counts double automatically when you log it as HIIT.</p>
      )}

      {points.length > 5 && (
        <div style={{ marginTop: 12 }}>
          <button onClick={() => setShowHistory((v) => !v)}>{showHistory ? 'Hide history' : 'Show all history'}</button>
          {showHistory && points.slice(0, points.length - 5).reverse().map((p, i) => (
            <p key={i} className="small" style={{ margin: '2px 0' }}>{fmtDate(p.date)}: {p.label}</p>
          ))}
        </div>
      )}
    </div>
  );
}
