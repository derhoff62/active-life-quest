import Cardio from './Cardio';
import Sleep from './Sleep';
import Nutrition from './Nutrition';
import Strength from './Strength';
import Balance from './Balance';
import GuardianAvatar from './GuardianAvatar';
import { levelForXp, titleForLevel } from '../lib/store';
import { autoMood } from '../lib/mood';
import type { Ctx } from '../App';

// Health: the daily habits, in one tab. One section at a time, picked
// with short buttons at the top: Strength, Balance, Cardio, Sleep,
// Food. Strength and Balance are education sections (Derek, Dec 18,
// 2026); the workouts live in Train. Cardio carries the weekly
// target. Food is optional and off by default, same as before.
// Note: switching sections unmounts the other log forms, the same as
// switching tabs did before, so a half-typed log does not carry over.
export type HealthSection = 'strength' | 'balance' | 'cardio' | 'sleep' | 'food';

const SECTIONS: { id: HealthSection; label: string }[] = [
  { id: 'strength', label: 'Strength' },
  { id: 'balance', label: 'Balance' },
  { id: 'cardio', label: 'Cardio' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'food', label: 'Nutrition' },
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
        <GuardianAvatar guardian={doc.guardian} level={level} size="large" face={autoMood(doc)?.face} label={`${doc.guardian ? `${doc.guardian.name} the ${doc.guardian.classId}` : 'Your guardian'} · Level ${level} ${titleForLevel(level)} · ${doc.xp} XP`} />
      </div>
      <p className="small muted">Strength, balance, cardio, sleep, and nutrition, in one place. Pick one below. XP means experience points, earned for showing up, and they raise your level.</p>
      <div className="row" role="tablist" aria-label="Daily habits">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            className={section === s.id ? 'primary' : ''}
            onClick={() => onSection(s.id)}
            aria-current={section === s.id ? 'true' : undefined}
          >
            {s.label}
          </button>
        ))}
      </div>
      {section === 'strength' && <Strength ctx={ctx} />}
      {section === 'balance' && <Balance ctx={ctx} />}
      {section === 'cardio' && <Cardio ctx={ctx} />}
      {section === 'sleep' && <Sleep ctx={ctx} />}
      {section === 'food' && <Nutrition ctx={ctx} />}
    </div>
  );
}
