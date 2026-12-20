import { useState } from 'react';
import type { Ctx } from '../App';
import { guidedProgress, type GuidedStep } from '../lib/guidedToday';

// Guided Today (Derek, Dec 19, 2026): the day in the right order, one
// obvious next step. Done and skipped steps collapse to one line, the
// next step is big with one clear button, later steps stay quiet.
// Skipping is recorded on the profile so Derek can see it.
//
// Dummy-proof pass (Dec 19, 2026): only the next step carries the big
// primary button and the Skip button, so there is one obvious next
// action and a later step cannot be skipped before its turn. Later
// steps keep one quiet button for real life (a meal before a workout). Skipping takes a confirm tap
// that says what skipping means, and a skip can always be undone.
// Blocked steps say so in words and keep only the safe action.
const SKIP_WARNING: Record<string, string> = {
  checkin: 'Skip the check-in today? Your workout will not adjust for sleep and energy, and Derek will not see how you feel today.',
  corrective: 'Skip the fix-up moves today? They are the work that helps your movement get better.',
  main: 'Skip this today? You can still do it later today if you change your mind.',
  nutrition: 'Skip protein and food today? You can still log a meal later today.',
  'nutrition-check': 'Skip the food check today? It comes back tomorrow while the numbers still say the same thing. Snooze and dismiss live in Health, under Nutrition.',
  daily: 'Skip the small daily step today?',
  winddown: 'Skip the wind-down note today? Sleep tonight still sets up tomorrow.',
};

export default function GuidedToday({ ctx, steps }: { ctx: Ctx; steps: GuidedStep[] }) {
  const { update, go, toast } = ctx;
  const { total, next } = guidedProgress(steps);
  const doneCount = steps.filter((s) => s.status === 'done').length;
  const skippedCount = steps.filter((s) => s.status === 'skipped').length;
  const handled = doneCount + skippedCount;
  const laterCount = steps.filter((s) => s.status === 'later').length;
  const pct = total ? Math.round((handled / total) * 100) : 0;
  const [confirmSkipId, setConfirmSkipId] = useState<string | null>(null);

  const skip = (step: GuidedStep) => {
    setConfirmSkipId(null);
    update((d) => {
      // Guard inside the write: a fast double-tap must not record
      // the same skip twice.
      const already = (d.quests || []).some((q) => (q as { kind?: string }).kind === 'guided-skip'
        && (q as { text?: string }).text === step.id
        && new Date(String(q.date)).toDateString() === new Date().toDateString());
      if (!already) {
        d.quests.push({ id: `q${Date.now()}`, date: new Date().toISOString(), kind: 'guided-skip', text: step.id } as never);
      }
    });
    toast(`Skipped for today: ${step.title}. Tap Undo skip below to bring it back.`);
  };
  const undoSkip = (step: GuidedStep) => {
    update((d) => {
      d.quests = d.quests.filter((q) => !((q as { kind?: string }).kind === 'guided-skip' && (q as { text?: string }).text === step.id
        && new Date(String(q.date)).toDateString() === new Date().toDateString()));
    });
    toast(`Back on today's list: ${step.title}.`);
  };

  if (!steps.length) {
    return (
      <section className="card gold-frame guided-today" aria-label="Your day, in order">
        <h3 style={{ margin: '0 0 4px' }}>Your day, in order</h3>
        <p className="small" style={{ margin: '0 0 8px' }}>Nothing is on today's list yet. Start with your check-in below, or open Train.</p>
        <button type="button" className="primary guided-big" style={{ maxWidth: '100%' }} onClick={() => go('train')}>
          Open Train
        </button>
      </section>
    );
  }

  return (
    <section className="card gold-frame guided-today" aria-label="Your day, in order">
      <h3 style={{ margin: '0 0 4px' }}>Your day, in order</h3>
      <p className="small muted" style={{ margin: '0 0 8px' }}>
        {next
          ? `Next up: step ${steps.indexOf(next) + 1} of ${total}. One step at a time. Later steps are below if you need one early.`
          : doneCount === total
            ? 'All done for today. Nice work.'
            : laterCount > 0
              ? 'All done for now. The last step is for tonight, and it becomes the next step this evening.'
              : skippedCount > 0
              ? 'Nothing left on the list today. Skipped steps can come back with Undo skip below.'
              : 'Nothing left you can do today. Rest well.'}
      </p>
      <div className="progress-bar" role="progressbar" aria-valuenow={handled} aria-valuemin={0} aria-valuemax={total} aria-label={`${doneCount} of ${total} steps done today${skippedCount ? `, ${skippedCount} skipped` : ''}`}>
        <div style={{ width: `${pct}%` }} />
      </div>
      <p className="small muted" style={{ margin: '4px 0 10px' }}>
        {doneCount} of {total} done{skippedCount ? ` · ${skippedCount} skipped` : ''}
      </p>
      <ol className="guided-steps">
        {steps.map((step, i) => {
          const isNext = next?.id === step.id;
          if (step.status === 'done' || step.status === 'skipped') {
            return (
              <li key={step.id} className="guided-step guided-done">
                <span aria-hidden="true">{step.status === 'done' ? '✓' : '–'}</span>{' '}
                <span style={{ overflowWrap: 'anywhere' }}>{i + 1}. {step.title}{step.status === 'skipped' ? ' (skipped today)' : ' (done)'}</span>
                {step.status === 'skipped' && (
                  <button type="button" className="guided-undo" style={{ minHeight: 48 }} onClick={() => undoSkip(step)}>Undo skip</button>
                )}
              </li>
            );
          }
          const later = step.status === 'todo' && !isNext;
          const tonight = step.status === 'later';
          return (
            <li key={step.id} className={`guided-step${isNext ? ' guided-next' : ''}${step.status === 'blocked' ? ' guided-blocked' : ''}`}>
              <p className="guided-title" style={{ overflowWrap: 'anywhere' }}>
                <span className="guided-num" aria-hidden="true">{i + 1}</span> {step.title}
                {isNext && <span className="tier-pill"> Next up</span>}
                {step.status === 'blocked' && <span className="tier-pill"> Not today</span>}
                {tonight && <span className="tier-pill"> Tonight</span>}
                {later && <span className="small muted"> (after the step above)</span>}
              </p>
              <p className="small" style={{ margin: '2px 0' }}>{step.why}</p>
              <p className="small muted" style={{ margin: '2px 0' }}>{step.minutes}</p>
              {step.note && <p className="small" style={{ margin: '2px 0' }}>{step.note}</p>}
              {step.status === 'blocked' && (
                <>
                  <p className="small" style={{ margin: '2px 0' }}>This step is blocked today, so there is nothing to skip. The button below is the safe next move.</p>
                  <div className="row" style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      style={{ maxWidth: '100%', overflowWrap: 'anywhere' }}
                      onClick={() => go(step.action.tab, step.action.section, step.action.anchor)}
                    >
                      {step.action.label}
                    </button>
                  </div>
                </>
              )}
              {(later || tonight) && (
                <div className="row" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    style={{ minHeight: 48, maxWidth: '100%', overflowWrap: 'anywhere' }}
                    onClick={() => go(step.action.tab, step.action.section, step.action.anchor)}
                  >
                    {step.action.label} ({tonight ? 'tonight, nothing to do now' : 'later step'})
                  </button>
                </div>
              )}
              {isNext && confirmSkipId !== step.id && (
                <div className="row" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="primary guided-big"
                    style={{ flex: '1 1 200px', maxWidth: '100%', overflowWrap: 'anywhere' }}
                    onClick={() => go(step.action.tab, step.action.section, step.action.anchor)}
                  >
                    {step.action.label}
                  </button>
                  <button type="button" style={{ minHeight: 48 }} onClick={() => setConfirmSkipId(step.id)}>Skip today</button>
                </div>
              )}
              {isNext && confirmSkipId === step.id && (
                <div style={{ marginTop: 8 }}>
                  <p className="small" style={{ margin: '0 0 8px' }}>
                    <strong>{SKIP_WARNING[step.id] || 'Skip this step today?'}</strong>{' '}
                    Skipping only clears it for today. It comes back tomorrow; Undo skip brings it back today, and Derek can see that you skipped it.
                  </p>
                  <div className="row">
                    <button type="button" className="primary" style={{ minHeight: 48 }} onClick={() => setConfirmSkipId(null)}>
                      Keep it, do this step
                    </button>
                    <button type="button" style={{ minHeight: 48 }} onClick={() => skip(step)}>
                      Yes, skip today
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
