import Cardio from './Cardio';
import Sleep from './Sleep';
import Nutrition from './Nutrition';
import Strength from './Strength';
import Balance from './Balance';
import GuardianAvatar from './GuardianAvatar';
import AvatarBars from './AvatarBars';
import { assessmentApproved, levelForXp, titleForLevel } from '../lib/store';
import { autoMood } from '../lib/mood';
import type { Ctx } from '../App';

// Health: the daily habits, in one tab. One section at a time, picked
// with short buttons at the top: Strength, Balance, Cardio, Sleep,
// Food. Strength and Balance are education sections (Derek, Dec 18,
// 2026); the workouts live in Train. Cardio carries the weekly
// target. Food is optional and off by default, same as before.
// Note: switching sections unmounts the other log forms. Cardio,
// Sleep, and Nutrition keep half-typed drafts in session storage, so
// switching sections does not lose typed work.
export type HealthSection = 'strength' | 'balance' | 'cardio' | 'sleep' | 'food';

// Logging first, in the order a day usually goes, reading last:
// Cardio is the section Health opens on, so it is the first button,
// not the third. Strength and Balance are reading only.
const SECTIONS: { id: HealthSection; label: string }[] = [
  { id: 'cardio', label: 'Cardio' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'food', label: 'Nutrition' },
  { id: 'strength', label: 'Strength' },
  { id: 'balance', label: 'Balance' },
];

export default function Health({ ctx, section, onSection }: { ctx: Ctx; section: HealthSection; onSection: (s: HealthSection) => void }) {
  const { doc } = ctx;
  const level = levelForXp(doc.xp);
  return (
    <div>
      {/* Avatar visible (Derek, Dec 1, 2026): the guardian stays
          visible at the top of Health even when every section is
          collapsed, same small card as on Today. */}
      <div className="card gold-frame">
        <GuardianAvatar guardian={doc.guardian} backItemAllowed={assessmentApproved(doc)} level={level} size="large" face={autoMood(doc)?.face} label={`${doc.guardian ? `${doc.guardian.name} the ${doc.guardian.classId}` : 'Your guardian'} · Level ${level} ${titleForLevel(level)} · ${doc.xp} XP`} />
        <AvatarBars doc={doc} />
      </div>
      <p className="small muted">Cardio, sleep, and nutrition to log, plus strength and balance reading, in one place. Pick one below. XP means experience points, earned for showing up, and they raise your level.</p>
      <div className="row" role="group" aria-label="Daily habits">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            className={section === s.id ? 'primary' : ''}
            onClick={() => onSection(s.id)}
            aria-pressed={section === s.id}
            aria-current={section === s.id ? 'true' : undefined}
            style={{ flex: '1 1 30%', minWidth: 0, paddingLeft: 8, paddingRight: 8 }}
          >
            {s.label}
          </button>
        ))}
      </div>
      <p className="small" aria-live="polite">
        {section === 'strength' && 'Strength is reading only. Your workouts are in Train, at the bottom of the screen.'}
        {section === 'balance' && 'Balance is reading and practice tips. Balance work itself is built into your workouts in Train.'}
        {section === 'cardio' && 'Next step: open Log cardio below and enter the minutes you did. The reading cards above it are optional.'}
        {section === 'sleep' && 'Next step: open Log sleep below and enter last night. The reading cards are optional.'}
        {section === 'food' && 'Nutrition is optional. Next step if you want it: open Protein and water today below. That works even while Nutrition is off.'}
      </p>
      {section === 'strength' && <Strength ctx={ctx} />}
      {section === 'balance' && <Balance ctx={ctx} />}
      {section === 'cardio' && <Cardio ctx={ctx} />}
      {section === 'sleep' && <Sleep ctx={ctx} />}
      {section === 'food' && <Nutrition ctx={ctx} />}
    </div>
  );
}
