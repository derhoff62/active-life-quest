import type { Ctx } from '../App';
import Assessment from './Assessment';
import Workouts from './Workouts';
import AttentionBadge from './AttentionBadge';
import GuardianAvatar from './GuardianAvatar';
import { assessmentPending, levelForXp, phaseForDoc, titleForLevel } from '../lib/store';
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
  const { doc } = ctx;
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
        <GuardianAvatar guardian={doc.guardian} level={level} size="large" face={autoMood(doc)?.face} label={`${doc.guardian ? `${doc.guardian.name} the ${doc.guardian.classId}` : 'Your guardian'} · Level ${level} ${titleForLevel(level)} · ${doc.xp} XP`} />
      </div>
      <p className="small" style={{ textAlign: 'center' }}>Your goal: <strong>{goalLabel}</strong> · Phase {phase}{phaseName ? ` (${phaseName})` : ''}{assessmentPending(doc) ? ', provisional (not final yet) until Derek approves your assessment' : ''}</p>
      <p className="small muted" style={{ textAlign: 'center' }}>A phase is one step in your training plan. Each step builds on the last, and a retest checks your movement before you move up. XP means experience points, earned for showing up.</p>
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
