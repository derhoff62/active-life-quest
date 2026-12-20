import type { Ctx } from '../App';
import Armor from './Armor';
import BadgesSection, { BADGE_GROUPS } from './Badges';
import { BADGES } from '../lib/data';

// Gear: everything your guardian wears and everything you have earned,
// in one tab. Armor first (what you have on, what is up next, all gear
// behind Show all gear), then badges. Badges follow the same pattern:
// the count and the next two to aim at sit behind "Show more: Badges",
// and the full list of 24 stays behind Show all badges. Locked badges
// stay as ??? with how to earn them, the same reveal rule as gear.
// Nothing is removed: the old Armor tab is whole above, the old badges
// list is whole below.
// Badge wording comes from the badge list. Client copy never names a
// later stretch by its absolute week, so scrub that here at render.
function plainHow(how: string): string {
  return how
    .replace(/\bWeek (1[3-9]|[2-9][0-9]) (retest|boss round)\b/g, (_m, w, kind) => {
      const week = Number(w);
      const stretch = week <= 24 ? 'second' : week <= 36 ? 'third' : week <= 48 ? 'fourth' : 'final';
      return `${stretch} stretch ${kind}`;
    })
    .replace(/\bcycles\b/gi, 'stretches')
    .replace(/\bcycle\b/gi, 'stretch');
}

export default function Gear({ ctx }: { ctx: Ctx }) {
  const { doc, go } = ctx;
  const earnedIds = doc.badges || [];
  const earnedCount = BADGES.filter((b) => earnedIds.includes(b.id)).length;
  // Next to aim at: the first two unearned badges, in group order.
  // Locked badges never show their name, only what to do to earn them.
  const nextUp = BADGE_GROUPS.flatMap((g) =>
    g.ids.map((id) => BADGES.find((b) => b.id === id)).filter((b): b is NonNullable<typeof b> => Boolean(b)),
  )
    .filter((b) => !earnedIds.includes(b.id))
    .slice(0, 2);
  return (
    <div>
      <Armor ctx={ctx} />
      {/* Collapse (Derek, Nov 28, 2026): "Badges" starts collapsed
          behind Show more, same as Today. The count, the next two to
          aim at, and the full list all sit inside. */}
      <details className="card" id="badges">
        <summary>
          <strong>Badges ({earnedCount} of {BADGES.length} earned)</strong>
        </summary>
        <p className="small muted">Tap All badges below to see every badge and what to do to earn it.</p>
        {nextUp.length > 0 && (
          <div>
            <p className="small muted" style={{ marginBottom: 4 }}>Next to aim at:</p>
            {nextUp.map((b) => (
              <p className="small" key={b.id} style={{ margin: '4px 0' }}>??? · To unlock: {plainHow(b.how)}</p>
            ))}
            <p className="small muted">Locked badges stay hidden as ??? until you earn them. The line under each one says what to do.</p>
          </div>
        )}
        {nextUp.length === 0 && <p className="small">Every badge earned.</p>}
        <details>
          <summary>
            <strong>All badges</strong>
          </summary>
          <BadgesSection earnedIds={earnedIds} />
        </details>
        <p className="small">
          <button onClick={() => go('journey', undefined, 'companions')}>See companions on Journey</button>
        </p>
      </details>
    </div>
  );
}
