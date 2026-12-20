import type { Ctx } from '../App';
import Assessment from './Assessment';
import Workouts from './Workouts';
import AttentionBadge from './AttentionBadge';
import GuardianAvatar from './GuardianAvatar';
import AvatarBars from './AvatarBars';
import { assessmentPending, assessmentApproved, levelForXp, phaseForDoc, titleForLevel } from '../lib/store';
import { PHASES } from '../lib/data';
import { autoMood } from '../lib/mood';
import { nextRetestDueWeek } from '../lib/badges';

// Train: everything about training, in one tab. Workouts first, because
// that is the one next step on most days. Assessment and retests sit
// right below it. Collapse (Derek, Nov 28, 2026): the assessment
// section starts closed like every other section, and carries a badge
// when something is due (first assessment, a pending review, or a
// retest week) instead of starting open. Nothing is removed: the old
// Assessment tab lives here, whole.
export default function Train({ ctx }: { ctx: Ctx }) {
  const { doc, go } = ctx;
  const level = levelForXp(doc.xp);
  const retestDue = nextRetestDueWeek(doc) !== null;
  const needsAssessment = !doc.assessmentDone || assessmentPending(doc) || retestDue;
  const phase = phaseForDoc(doc);
  const phaseName = PHASES.find((p) => p.phase === phase)?.name || '';
  const goalLabel = doc.goals[0]?.label || doc.mainGoal || 'No goal set yet';
  return (
    <div>
      {/* Avatar visible (Derek, Dec 1, 2026): the guardian stays
          visible at the top of Train even when every section is
          collapsed, same small card as on Today. */}
      <div className="card gold-frame">
        <GuardianAvatar guardian={doc.guardian} backItemAllowed={assessmentApproved(doc)} level={level} size="large" face={autoMood(doc)?.face} label={`${doc.guardian ? `${doc.guardian.name} the ${doc.guardian.classId}` : 'Your guardian'} · Level ${level} ${titleForLevel(level)} · ${doc.xp} XP`} />
        <AvatarBars doc={doc} />
      </div>
      <p className="small" style={{ textAlign: 'center' }}>Your goal: <strong>{goalLabel}</strong> · {!doc.assessmentDone ? 'Phase not set yet. Your assessment sets it.' : `Phase ${phase}${phaseName ? ` (${phaseName})` : ''}${assessmentPending(doc) ? ', provisional (not final yet) until Derek approves your assessment' : ''}`}</p>
      {doc.goals.length === 0 && !doc.mainGoal && (
        <p className="small" style={{ textAlign: 'center' }}>
          <button type="button" style={{ minHeight: 48 }} onClick={() => go('today', undefined, 'today-goal')}>Pick my goal on Today</button>
        </p>
      )}
      <p className="small muted" style={{ textAlign: 'center' }}>A phase is one step in your training plan. Each step builds on the last, and a retest (a repeat movement check) checks your movement before you move up. XP means experience points, earned for showing up.</p>
      {needsAssessment && (
        <div className="card gold-frame">
          <h3 style={{ margin: '0 0 4px' }}>
            {!doc.assessmentDone ? 'Start here: your assessment' : assessmentPending(doc) ? 'Your assessment is with Derek' : 'A retest is due'}
          </h3>
          <p className="small" style={{ margin: '0 0 8px' }}>
            {!doc.assessmentDone
              ? 'Workouts below stay locked until the assessment sets your starting phase. It takes 30 to 45 minutes.'
              : assessmentPending(doc)
                ? `Workouts unlock once Derek approves it. You can look at your answers below. Nothing else is needed from you right now.${retestDue ? ' A retest is also due, and it waits until this review is done.' : ''}`
                : 'The retest checks your movement again before your phase moves up. Derek reviews it first.'}
          </p>
          <button
            type="button"
            className="primary"
            style={{ minHeight: 56, maxWidth: '100%', overflowWrap: 'anywhere' }}
            onClick={() => go('train', undefined, 'assessment-retests')}
          >
            {!doc.assessmentDone ? 'Start the assessment' : assessmentPending(doc) ? 'See my assessment' : 'Open the retest'}
          </button>
        </div>
      )}
      <Workouts ctx={ctx} />
      <details className="card" id="assessment-retests">
        <summary>
          <strong>Assessment and retests</strong>
          {needsAssessment && <AttentionBadge />}
          {needsAssessment && <span className="small muted"> · Something is due here.</span>}
        </summary>
        <p className="small muted">Your first assessment sets your starting phase. Retests every 4 weeks check your movement again. Derek reviews every one before your phase moves.</p>
        <Assessment ctx={ctx} />
      </details>
    </div>
  );
}
