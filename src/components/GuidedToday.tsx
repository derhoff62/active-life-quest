import type { Ctx } from '../App';
import { guidedProgress, type GuidedStep } from '../lib/guidedToday';

// Guided Today (Derek, Dec 19, 2026): the day in the right order, one
// obvious next step. Done and skipped steps collapse to one line, the
// next step is big with one clear button, later steps stay quiet.
// Skipping is recorded on the profile so Derek can see it.
export default function GuidedToday({ ctx, steps }: { ctx: Ctx; steps: GuidedStep[] }) {
  const { update, go, toast } = ctx;
  const { doneCount, total, next } = guidedProgress(steps);
  const pct = total ? Math.round((doneCount / total) * 100) : 0;

  const skip = (step: GuidedStep) => {
    update((d) => {
      d.quests.push({ id: `q${Date.now()}`, date: new Date().toISOString(), kind: 'guided-skip', text: step.id } as never);
    });
    toast(`Skipped for today: ${step.title}.`);
  };
  const undoSkip = (step: GuidedStep) => {
    update((d) => {
      d.quests = d.quests.filter((q) => !((q as { kind?: string }).kind === 'guided-skip' && (q as { text?: string }).text === step.id
        && new Date(String(q.date)).toDateString() === new Date().toDateString()));
    });
    toast(`Back on today's list: ${step.title}.`);
  };

  return (
    <section className="card gold-frame guided-today" aria-label="Your day, in order">
      <h3 style={{ margin: '0 0 4px' }}>Your day, in order</h3>
      <p className="small muted" style={{ margin: '0 0 8px' }}>
        {next ? `Next up: step ${steps.indexOf(next) + 1} of ${total}. One step at a time.` : doneCount === total ? 'All done for today. Nice work.' : 'Nothing left you can do today. Rest well.'}
      </p>
      <div className="progress-bar" role="progressbar" aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={total} aria-label={`${doneCount} of ${total} steps done today`}>
        <div style={{ width: `${pct}%` }} />
      </div>
      <p className="small muted" style={{ margin: '4px 0 10px' }}>{doneCount} of {total} done</p>
      <ol className="guided-steps">
        {steps.map((step, i) => {
          const isNext = next?.id === step.id;
          if (step.status === 'done' || step.status === 'skipped') {
            return (
              <li key={step.id} className="guided-step guided-done">
                <span aria-hidden="true">{step.status === 'done' ? '✓' : '–'}</span>{' '}
                <span>{i + 1}. {step.title}{step.status === 'skipped' ? ' (skipped today)' : ''}</span>
                {step.status === 'skipped' && (
                  <button type="button" className="guided-undo" onClick={() => undoSkip(step)}>Undo skip</button>
                )}
              </li>
            );
          }
          return (
            <li key={step.id} className={`guided-step${isNext ? ' guided-next' : ''}${step.status === 'blocked' ? ' guided-blocked' : ''}`}>
              <p className="guided-title">
                <span className="guided-num" aria-hidden="true">{i + 1}</span> {step.title}
                {isNext && <span className="tier-pill"> Next up</span>}
              </p>
              <p className="small" style={{ margin: '2px 0' }}>{step.why}</p>
              <p className="small muted" style={{ margin: '2px 0' }}>{step.minutes}</p>
              {step.note && <p className="small" style={{ margin: '2px 0' }}>{step.note}</p>}
              <div className="row" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className={isNext ? 'primary guided-big' : ''}
                  onClick={() => go(step.action.tab, step.action.section, step.action.anchor)}
                >
                  {step.action.label}
                </button>
                {step.status === 'todo' && (
                  <button type="button" onClick={() => skip(step)}>Skip today</button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
