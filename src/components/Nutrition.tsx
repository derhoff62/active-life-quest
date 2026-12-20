import { useEffect, useState } from 'react';
import type { Ctx } from '../App';
import Switch from './Switch';
import AttentionBadge from './AttentionBadge';
import { NUTRITION } from '../lib/data';
import { proteinRange, fiberTarget, PROTEIN_MEALS, proteinToday, proteinGramsToday, workoutDateIso, todayDayKey, isTodayLocal, DAILY_UNLOCK_LEVELS, dailyUnlocked, metCompanionIds } from '../lib/store';
import { proteinIsCoreForGoal } from '../lib/badges';
import NutritionPlateau from './NutritionPlateau';
import { readDraft, writeDraft } from '../lib/drafts';

const RULES = [
  { n: 1, title: 'Eat mostly whole foods', text: 'Food that looks like food, most of the time.' },
  { n: 2, title: 'Eat protein at most meals', text: 'A palm-sized portion at each meal gets most people close.' },
  { n: 3, title: 'Eat until satisfied, then stop', text: 'About 80 percent full. Not stuffed, not still hungry.' },
];

const MACRO_ICONS: Record<string, string> = {
  protein: 'P',
  carbs: 'C',
  fats: 'F',
  fiber: 'Fi',
};

// A sample day of eating. An example only, not a meal plan to follow.
// Every meal has a protein in it, so it shows what "protein at most
// meals" looks like in a normal day.
const SAMPLE_DAY = [
  { meal: 'Breakfast', food: 'Greek yogurt with oats and berries, or eggs with whole wheat toast.' },
  { meal: 'Lunch', food: 'Chicken breast or tuna sandwich on whole wheat bread, with an apple.' },
  { meal: 'Snack', food: 'Cottage cheese with fruit, or a handful of nuts and a piece of fruit.' },
  { meal: 'Dinner', food: 'Lean ground beef or salmon, brown rice, and broccoli or green beans.' },
];

// Whole foods grocery list, grouped so shopping is simple. No brands.
const GROCERY_LIST = [
  { group: 'Protein', foods: 'Chicken breast, eggs, Greek yogurt, cottage cheese, tuna, lean ground beef, tofu, lentils, beans.' },
  { group: 'Carbs', foods: 'Oats, brown rice, sweet potatoes, whole wheat bread, quinoa, fruit.' },
  { group: 'Healthy fats', foods: 'Olive oil, avocados, nuts, seeds, salmon, nut butter.' },
  { group: 'Fruit and veg', foods: 'Berries, apples, bananas, broccoli, green beans, carrots, spinach, tomatoes.' },
];

// Eating out, plain swaps. Nothing to count, nothing to weigh.
const EATING_OUT_SWAPS = [
  'Grilled, not fried. Grilled chicken or fish instead of breaded or fried.',
  'Sauce on the side. You decide how much goes on.',
  'Water instead of a sugary drink.',
  'Start with a salad or vegetables when they are on the menu.',
  'Take half home when the portion is big. Stop at satisfied, about 80 percent full.',
];

// Supplements, in one place: the only Supplements block, with
// plain facts about each one. No amounts, no directions, no claims
// about what a supplement does for you: specific doses and medical
// supplements are outside Derek's scope as a trainer.
// None of these are required.
const SUPPLEMENTS_LIST = [
  { name: 'Creatine monohydrate', text: 'Often talked about for strength training. It is not required, and food comes first.' },
  { name: 'Fish oil', text: 'Made from fish. It is not required, and food comes first.' },
  { name: 'Magnesium glycinate', text: 'A form of magnesium. It is not required, and food comes first.' },
  { name: 'Protein powder', text: 'Whey or plant protein. Useful when a meal is short on protein. A palm-sized portion of real food does the same job.' },
];

export default function Nutrition({ ctx }: { ctx: Ctx }) {
  const { doc, update, toast } = ctx;
  const gw = doc.body.goalWeightLb;
  const enabled = doc.nutritionEnabled;
  // Protein grams typed but not ticked yet, per meal. The tick is the
  // main action; grams are optional and never block it.
  // Draft grams survive switching Health sections and closing the
  // app (lib/drafts.ts), cleared when logged and on sign-out.
  const [gramsDraft, setGramsDraft] = useState<Record<string, string>>(
    () => readDraft<Record<string, string>>('al-quest-protein-grams') || {},
  );
  useEffect(() => {
    writeDraft('al-quest-protein-grams', Object.keys(gramsDraft).length ? gramsDraft : null);
  }, [gramsDraft]);
  const [gramsError, setGramsError] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const todayProtein = proteinToday(doc);
  const proteinGrams = proteinGramsToday(doc);
  const proteinLow = gw ? Math.round(gw * 0.7) : null;
  const proteinHigh = gw ? Math.round(gw * 1) : null;
  const waterEntry = (doc.quests || []).find((q) => (q as { kind?: string }).kind === 'water' && isTodayLocal(q.date));
  const waterDone = !!waterEntry;

  // Grams are optional, but a typed number must make sense. Nothing is
  // silently clamped or dropped: a bad number gets a plain error and
  // the tick waits until it is fixed or cleared.
  function checkGrams(draft: string): { ok: boolean; grams?: number; error: string } {
    const v = draft.trim();
    if (v === '') return { ok: true, grams: undefined, error: '' };
    const g = Number(v);
    if (!Number.isFinite(g) || !Number.isInteger(g) || g < 1 || g > 200) {
      return { ok: false, error: 'Enter whole grams from 1 to 200, or clear the box. A bigger number looks like a typo.' };
    }
    return { ok: true, grams: g, error: '' };
  }
  const proteinOpen = dailyUnlocked(doc, 'protein');
  // Tilda (Dec 20, 2026): +5 XP on the first protein meal logged
  // each day. She runs the inn kitchen, so her bonus sits with food.
  // Miso keeps the rest-day bonus, so the two no longer pay for the
  // same log. Once a day, stamped on the entry so undo is exact.
  const tildaMet = metCompanionIds(doc).has('tilda');
  const tildaPaidToday = todayProtein.some((entry) => (entry.xpGain || 0) > 0);
  const waterOpen = dailyUnlocked(doc, 'water');

  return (
    <div className="nut">
      <NutritionPlateau ctx={ctx} />
      {/* Header: title and toggle, separate from everything else. */}
      <div className="card nut-header">
        <div className="switch-row">
          <span>
            <h2 style={{ margin: 0 }}>Nutrition, optional, always</h2>
            <span className="switch-helper">Track my food only when this is on. Off is fine too.</span>
          </span>
          <Switch
            checked={enabled}
            onChange={() => { update((d) => { d.nutritionEnabled = !d.nutritionEnabled; }); toast(enabled ? 'Nutrition turned off.' : 'Nutrition turned on.'); }}
            label="Nutrition on or off"
            hint="Tap to turn Nutrition on or off"
          />
        </div>
        {/* Collapse (Derek, Nov 28, 2026): only the explanatory
            paragraphs go behind a collapse. The title and Switch
            stay visible and usable without opening anything. */}
        <details>
          <summary>About Nutrition</summary>
          <p className="muted" style={{ marginTop: 10 }}>
            Nutrition is optional and off by default. Turn it on when you want it. No calorie counting unless Derek turns the calculator on for you.
          </p>
          <p style={{ marginBottom: 0 }}>
            {enabled ? 'Nutrition is on.' : 'Nutrition is off. Turn it on when you want it.'}
          </p>
        </details>
      </div>

      {/* Protein and water today: NOT behind the Nutrition toggle.
          Protein is small enough that it stays visible whether
          Nutrition is on or off (Derek, Nov 25, 2026). The rest of
          Nutrition below stays gated, as before. Collapse (Derek,
          Nov 28, 2026): starts closed, with a badge when no protein
          meal is logged today. */}
      {/* Goal-aware (Derek, Nov 28, 2026): the protein badge only
          fires for Eat better, or when no goal is set. The card itself
          stays as-is for everyone. */}
      <details className="card" id="protein-water">
        <summary>Protein and water today {proteinIsCoreForGoal(doc) && todayProtein.length === 0 && <AttentionBadge />}</summary>
        <p className="small muted">Protein is optional. You do not need Nutrition on to log it. Tick each meal where you had protein.{tildaMet ? (tildaPaidToday ? ' Tilda already added +5 XP for your first protein meal today.' : ' Tilda adds +5 XP on your first protein meal logged today.') : ''}</p>
        <p className="small muted">Each meal gives +1 mana, the fuel for your spells in a boss round. Your guardian Health (HP) bar shows recovery, and the boss HP bar is the one those spells bring down. {proteinOpen ? '' : `Protein unlocks at Level ${DAILY_UNLOCK_LEVELS.protein}. `}{waterOpen ? '' : `Water unlocks at Level ${DAILY_UNLOCK_LEVELS.water}.`}</p>
        <p><strong>{todayProtein.length} of 4 meals today.</strong>{' '}
          {proteinGrams.total > 0 || proteinHigh
            ? proteinHigh
              ? `${todayProtein.length > proteinGrams.withGrams ? 'At least' : 'About'} ${proteinGrams.total}g so far today, target ${proteinLow} to ${proteinHigh}g.`
              : `${todayProtein.length > proteinGrams.withGrams ? 'At least' : 'About'} ${proteinGrams.total}g logged today.`
            : 'No goal weight is saved, so there is no gram target yet. Ticking meals still counts. Tell Derek in a check-in if you want a target. Do not retake the assessment just for this.'}
          {todayProtein.length > proteinGrams.withGrams && todayProtein.length > 0 && ' Grams not entered for some meals.'}
        </p>
        {PROTEIN_MEALS.map((m) => {
          const entry = todayProtein.find((p) => p.meal === m.id);
          const draft = gramsDraft[m.id] ?? (entry && typeof entry.grams === 'number' ? String(entry.grams) : '');
          return (
            <div key={m.id} style={{ marginBottom: 8 }}>
              <div className="row" style={{ alignItems: 'center' }}>
                <span style={{ minWidth: '7rem' }}><strong>{m.label}</strong></span>
              {entry ? (
                <>
                  <span className="small ok">Logged</span>
                  <button
                    type="button"
                    disabled={busy !== null}
                    aria-label={`Undo protein at ${m.label}`}
                    onClick={() => {
                      if (busy) return;
                      setBusy(m.id);
                      window.setTimeout(() => setBusy(null), 700);
                      update((d) => {
                        const i = (d.proteinMeals || []).findIndex((x) => x.id === entry.id);
                        if (i < 0) return;
                        const removed = d.proteinMeals[i];
                        d.proteinMeals.splice(i, 1);
                        if (removed.manaGain) d.mana = Math.max(0, d.mana - 1);
                        if (removed.xpGain) d.xp = Math.max(0, d.xp - removed.xpGain);
                      });
                      setGramsDraft((prev) => { const next = { ...prev }; delete next[m.id]; return next; });
                      toast(`Protein at ${m.label.toLowerCase()} removed. Tap I had protein to log it again.`);
                    }}
                  >
                    Undo
                  </button>
                </>
              ) : proteinOpen ? (
                <button
                  className="primary"
                  type="button"
                  disabled={busy !== null}
                  style={{ flex: '1 1 12rem' }}
                  onClick={() => {
                    if (busy) return;
                    const checked = checkGrams(draft);
                    if (!checked.ok) {
                      setGramsError((prev) => ({ ...prev, [m.id]: checked.error }));
                      return;
                    }
                    setBusy(m.id);
                    window.setTimeout(() => setBusy(null), 700);
                    let added = false;
                    let manaGain = false;
                    let xpGain = 0;
                    update((d) => {
                      // Guard inside the update too, so a fast double tap
                      // can never log the same meal twice.
                      if ((d.proteinMeals || []).some((x) => x.meal === m.id && isTodayLocal(x.date))) return;
                      manaGain = d.mana < 10;
                      // Tilda pays once a day, on the first protein
                      // meal logged. The stamp on the entry is what
                      // undo takes back, so log, undo, re-log can
                      // never pay twice for one day.
                      xpGain = tildaMet && !(d.proteinMeals || []).some((x) => isTodayLocal(x.date) && (x.xpGain || 0) > 0) ? 5 : 0;
                      d.proteinMeals.push({ id: `p${Date.now()}`, date: workoutDateIso(todayDayKey()), meal: m.id, grams: checked.grams, manaGain, xpGain });
                      if (manaGain) d.mana = Math.min(10, d.mana + 1);
                      if (xpGain) d.xp += xpGain;
                      added = true;
                    });
                    if (!added) { toast(`Protein at ${m.label.toLowerCase()} is already logged today.`); return; }
                    setGramsDraft((prev) => { const next = { ...prev }; delete next[m.id]; return next; });
                    toast(`Protein at ${m.label.toLowerCase()} logged.${xpGain ? ' Tilda adds +5 XP.' : ''}${manaGain ? '' : ' Your mana is already full.'} Wrong tap? Use Undo.`);
                  }}
                >
                  {busy === m.id ? 'Saving…' : 'I had protein'}
                </button>
              ) : (
                <button className="primary" disabled style={{ opacity: 0.5, flex: '1 1 12rem' }}>
                  Unlocks at Level {DAILY_UNLOCK_LEVELS.protein}
                </button>
              )}
              </div>
              <details>
                <summary className="small muted">{entry && typeof entry.grams === 'number' ? `Protein grams: ${entry.grams}g (tap to change)` : 'Add grams (optional)'}</summary>
                <div className="row" style={{ alignItems: 'center', marginTop: 4 }}>
                  <label className="small muted" htmlFor={`protein-grams-${m.id}`}>Grams (optional)</label>
                  <input
                    id={`protein-grams-${m.id}`}
                    inputMode="numeric"
                    value={draft}
                    disabled={!proteinOpen && !entry}
                    min={1}
                    max={200}
                    maxLength={3}
                    onChange={(e) => {
                      const v = e.target.value;
                      setGramsDraft((prev) => ({ ...prev, [m.id]: v }));
                      const checked = checkGrams(v);
                      setGramsError((prev) => ({ ...prev, [m.id]: checked.error }));
                      // If the meal is already ticked, save valid grams on
                      // the entry. A bad number is never saved or clamped.
                      // Grams never add mana, the tick does.
                      if (entry && checked.ok) {
                        update((d) => {
                          const found = (d.proteinMeals || []).find((p) => p.id === entry.id);
                          if (found) found.grams = checked.grams;
                        });
                      }
                    }}
                    placeholder="e.g. 30"
                    style={{ maxWidth: 110 }}
                    aria-label={`Protein grams at ${m.label}`}
                  />
                </div>
                {gramsError[m.id] && <p className="error" role="alert">{gramsError[m.id]}</p>}
                <p className="small muted" style={{ margin: '4px 0 0' }}>Whole grams from 1 to 200, or leave it blank. Grams are optional and never add mana. The I had protein tick does.</p>
              </details>
            </div>
          );
        })}
        <div className="row" style={{ marginTop: 8, alignItems: 'center' }}>
          <span style={{ minWidth: '7rem' }}><strong>Water</strong></span>
          {waterDone && waterEntry ? (
            <>
              <span className="small ok">Logged today</span>
              <button
                type="button"
                disabled={busy !== null}
                aria-label="Undo water logged today"
                onClick={() => {
                  if (busy) return;
                  setBusy('water');
                  window.setTimeout(() => setBusy(null), 700);
                  update((d) => {
                    const i = (d.quests || []).findIndex((q) => q.id === waterEntry.id);
                    if (i < 0) return;
                    const removed = d.quests[i] as { manaGain?: boolean };
                    d.quests.splice(i, 1);
                    if (removed.manaGain) d.mana = Math.max(0, d.mana - 1);
                  });
                  toast('Water removed. Tap I drank water today to log it again.');
                }}
              >
                Undo
              </button>
            </>
          ) : waterOpen ? (
            <button
              className="primary"
              type="button"
              disabled={busy !== null}
              style={{ flex: '1 1 14rem' }}
              onClick={() => {
                if (busy) return;
                setBusy('water');
                window.setTimeout(() => setBusy(null), 700);
                let added = false;
                let manaGain = false;
                update((d) => {
                  if ((d.quests || []).some((q) => (q as { kind?: string }).kind === 'water' && isTodayLocal(q.date))) return;
                  manaGain = d.mana < 10;
                  d.quests.push({ id: `q${Date.now()}`, date: workoutDateIso(todayDayKey()), kind: 'water', manaGain });
                  if (manaGain) d.mana = Math.min(10, d.mana + 1);
                  added = true;
                });
                if (!added) { toast('Water is already logged today.'); return; }
                toast(manaGain ? 'Water logged. Wrong tap? Use Undo.' : 'Water logged. Your mana is already full. Wrong tap? Use Undo.');
              }}
            >
              {busy === 'water' ? 'Saving…' : 'I drank water today (+1 mana)'}
            </button>
          ) : (
            <button className="primary" disabled style={{ opacity: 0.5, flex: '1 1 14rem' }}>
              Unlocks at Level {DAILY_UNLOCK_LEVELS.water}
            </button>
          )}
        </div>
        <details>
          <summary className="small muted">How much water?</summary>
          <p>Tick water once a day, when you have had water. The tick is a daily habit check, not a glass count. Aim for water with every meal, and a glass when you wake up. Most people do well with about 6 to 8 glasses a day.</p>
          <p>Drink more when it is hot or you sweat a lot. Water with fiber helps digestion, so drink water with high fiber meals. If a doctor has told you to limit fluids, follow that instead and tell Derek.</p>
        </details>
      </details>

      {/* Three rules: one rule per card, vertical, not a paragraph.
          The 80 percent visual lives here now, with rule 3, so the
          message and the bar are in one card instead of two. */}
      <details className="card">
        <summary>
          <strong>Three rules</strong>
        </summary>
        <p className="muted small">Keep these three in mind. Everything else below is detail.</p>
        <ol className="nut-rules">
          {RULES.map((r) => (
            <li key={r.n} className="nut-rule">
              <span className="nut-rule-num" aria-hidden>{r.n}</span>
              <span>
                <strong>{r.title}</strong>
                <span className="nut-rule-text">{r.text}</span>
              </span>
            </li>
          ))}
        </ol>
        <p>Stop when you feel satisfied, about 80 percent full.</p>
        <div className="nut-scale-bar" aria-label="Fullness scale: stop at 80 percent, satisfied">
          <div className="nut-scale-fill" />
          <div className="nut-scale-marker" />
        </div>
        <div className="nut-scale-labels" style={{ flexWrap: 'wrap' }}>
          <span>0% · Hungry</span>
          <span className="nut-scale-stop">80% · Satisfied, stop here</span>
          <span>100% · Full</span>
        </div>
      </details>

      {/* Common issues (Derek, Dec 5, 2026): plain pointers for the
          usual reasons the nutrition goal gets missed. Outside the
          Nutrition toggle, like the protein card, so it shows even
          when Nutrition is off. Starts closed, like every other
          section. No badge here. General nutrition coaching only:
          no calorie counting, no doses, no medical advice. */}
      <details className="card">
        <summary>Common issues, and what helps</summary>
        <ul>
          <li><strong>Always hungry.</strong> Put protein at every meal, add fiber from fruit, veg, and whole grains, and drink water with meals. Eat slowly and stop at satisfied, about 80 percent full, not stuffed.</li>
          <li><strong>Protein is hard to hit.</strong> A palm-sized portion at each meal gets most people close. Greek yogurt, cottage cheese, eggs, chicken, tuna, and beans all count. Tick each meal with protein in the protein card in Health.</li>
          <li><strong>Eating out.</strong> Pick grilled, not fried, ask for sauce on the side, and drink water instead of a sugary drink. Take half home when the portion is big and stop at satisfied.</li>
          <li><strong>Weekends undo the week.</strong> Keep one normal pattern: protein at each meal, water with meals, and one treat you enjoy instead of a whole day off plan. A normal weekend beats five perfect days followed by a lost weekend.</li>
          <li><strong>Cravings.</strong> Eat a real meal first, with protein in it. Most cravings fade after a proper meal and a glass of water. If a craving keeps coming back at the same time each day, that is the meal to fix first.</li>
          <li><strong>No time to cook.</strong> Keep easy protein ready: eggs, Greek yogurt, cottage cheese, canned tuna, rotisserie chicken, and frozen veg. A quick meal with protein beats skipping the meal.</li>
          <li><strong>The scale is not moving.</strong> Weight moves slowly and bounces day to day. Check your waist and how your clothes fit too, and keep going for a few weeks before judging it. If nothing is changing, tell Derek in a check-in. If you take medication or have a health condition, ask your doctor.</li>
        </ul>
      </details>

      {!enabled && (
        <div className="card">
          <p style={{ margin: 0 }}><strong>More nutrition help is hidden while Nutrition is off.</strong> That is your protein and fiber numbers, food examples, a sample day, a grocery list, eating out swaps, and supplements. Protein and water above still work either way.</p>
          <button className="primary" style={{ marginTop: 10 }} onClick={() => { update((d) => { d.nutritionEnabled = true; }); toast('Nutrition turned on.'); }}>
            Turn Nutrition on to see it
          </button>
          <p className="small muted" style={{ marginBottom: 0 }}>Leaving it off is fine too. Nothing is lost.</p>
        </div>
      )}

      {enabled && (
        <>
          {/* Your numbers: Protein and Fiber on separate lines.
              Collapse (Derek, Nov 28, 2026): starts closed. No
              badge here: this component does not compute whether a
              weigh-in is due, and the weigh-in badge lives on
              Progress Metrics, which does. */}
          <details className="card">
            <summary>Your numbers</summary>
            <dl className="nut-stats">
              <div className="nut-stat">
                <dt>Protein</dt>
                <dd>
                  <strong>{proteinRange(gw)}</strong>
                  <span className="nut-stat-note">{gw ? `Goal weight ${gw} lb` : 'No goal weight saved, so this is the general range. Tell Derek in a check-in if you want your grams. Do not retake the assessment just for this.'}</span>
                </dd>
              </div>
              <div className="nut-stat">
                <dt>Fiber</dt>
                <dd>
                  <strong>{fiberTarget(doc.body.sex)}</strong>
                  <span className="nut-stat-note">A general daily target from fruit, veg, beans, and whole grains.</span>
                </dd>
              </div>
            </dl>
            <p className="small muted" style={{ marginBottom: 0 }}>
              General guidance until you add body details in the assessment. Derek adjusts the details in coaching.
            </p>
          </details>

          {/* One spacious card per macro. Examples are a vertical list. */}
          {(Object.keys(NUTRITION) as (keyof typeof NUTRITION)[]).map((key) => {
            const s = NUTRITION[key];
            return (
              <details className="card nut-macro" key={key}>
                <summary>
                  <span className="nut-macro-icon" aria-hidden>{MACRO_ICONS[key] || '•'}</span>
                  {s.title}
                </summary>
                <p className="nut-macro-short">{s.short}</p>
                <p>{s.detail}</p>
                <h4>Examples</h4>
                <ul className="nut-examples">
                  {s.sources.map((src) => <li key={src}>{src}</li>)}
                </ul>
              </details>
            );
          })}

          {/* A sample day of eating. An example only, not a plan
              to follow. Every meal has a protein in it. */}
          <details className="card">
            <summary>A sample day of eating</summary>
            <p className="small muted">This is an example, not a meal plan you must follow. Use it to see what a day with protein at every meal looks like, then build your own day the same way.</p>
            <ul>
              {SAMPLE_DAY.map((s) => (
                <li key={s.meal}><strong>{s.meal}:</strong> {s.food}</li>
              ))}
            </ul>
          </details>

          {/* Whole foods grocery list, grouped by food type. */}
          <details className="card">
            <summary>Whole foods grocery list</summary>
            <p className="small muted">Buy from these groups and most meals take care of themselves. No brands, just food that looks like food.</p>
            <ul>
              {GROCERY_LIST.map((g) => (
                <li key={g.group}><strong>{g.group}:</strong> {g.foods}</li>
              ))}
            </ul>
          </details>

          {/* Before and after a workout. Simple timing, nothing fancy. */}
          <details className="card">
            <summary>Before and after a workout</summary>
            <p><strong>Before:</strong> eat a small snack 1 to 2 hours before you train.</p>
            <p>Something with carbs and a little protein, like toast with peanut butter or yogurt with fruit. Drink water. Do not train on a full stomach.</p>
            <p style={{ marginBottom: 0 }}><strong>After:</strong> eat a normal meal with protein and carbs within a couple of hours. Your next meal already does this.</p>
            <p style={{ marginBottom: 0 }}>A palm-sized portion of protein, some carbs, and water is enough. No special shake is needed.</p>
          </details>

          {/* Eating out, without blowing it up. Plain swaps only. */}
          <details className="card">
            <summary>Eating out</summary>
            <p className="small muted">You do not need a perfect meal when you eat out. A few swaps keep it close to normal.</p>
            <ul>
              {EATING_OUT_SWAPS.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </details>

          {/* Supplements in one place. None of these are required. */}
          <details className="card">
            <summary>Supplements</summary>
            <p className="small muted">Food first. A few basics can help, but none of them replace real meals or training.</p>
            <p className="small muted">None of these are required, and none of them burn fat on their own.</p>
            <p className="small muted">Derek can talk general nutrition with you. For specific amounts, or if you take medication or have a health condition, ask your doctor.</p>
            <ul>
              {SUPPLEMENTS_LIST.map((s) => (
                <li key={s.name}><strong>{s.name}:</strong> {s.text}</li>
              ))}
            </ul>
          </details>

          {/* Cardio lives in its own tab now, with its log form and
              HIIT examples. It used to be a card here, in Nutrition. */}

          {doc.calorieCalcEnabled ? (
            <details className="card gold-frame">
              <summary>
                <strong>Calorie calculator</strong>
              </summary>
              <p className="muted small">Derek turned this on for you.</p>
              {doc.body.weightLb && doc.body.heightIn && doc.body.age ? (
                <p className="nut-cal">
                  About{' '}
                  {Math.round(
                    (doc.body.sex === 'male'
                      ? 66 + 6.2 * doc.body.weightLb + 12.7 * doc.body.heightIn - 6.76 * doc.body.age
                      : 655 + 4.35 * doc.body.weightLb + 4.7 * doc.body.heightIn - 4.7 * doc.body.age) * 1.4,
                  )}{' '}
                  calories a day to maintain your weight.
                </p>
              ) : (
                <p>Your height, weight, or age is missing, so there is no number yet. Tell Derek in a check-in and he can sort it with you. Do not retake the assessment just for this.</p>
              )}
              <p className="small muted" style={{ marginBottom: 0 }}>
                This is a rough estimate. It needs to be adjusted as you progress or regress. Derek adjusts it in check-ins.
              </p>
              <p className="small muted" style={{ marginBottom: 0 }}>
                No daily calorie tracking, and you do not have to log food.
              </p>
            </details>
          ) : (
            <p className="small muted" style={{ padding: '0 4px' }}>
              The calorie calculator is off. Derek can turn it on for you if you want it.
            </p>
          )}
        </>
      )}
    </div>
  );
}
