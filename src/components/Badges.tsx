import { BADGES } from '../lib/data';
import type { Badge } from '../lib/types';
import { GENERATED_BADGES } from '../lib/generatedBadges';
import { cosmeticById } from '../lib/badgeCosmetics';
import { BADGE_GROUPS, BadgeMedallion } from './BadgeMedallion';
export { BADGE_GROUPS, BadgeMedallion } from './BadgeMedallion';

// One badge row. Locked badges follow the epic-gear reveal rule: "???",
// a grey silhouette, "Hidden until earned", no name, no image. The how
// still shows, like gear, so the client can see what to do to earn it.
// Earned badges reveal their image (generated medallion where one exists,
// otherwise the SVG medallion) plus their name and how.
export function BadgeRow({ badge, group, earned }: { badge: Badge; group: string; earned: boolean }) {
  const img = GENERATED_BADGES[badge.id];
  // Future stretch week numbers stay hidden: the how line names the
  // stretch, not the week count, so the length of the road never shows.
  const how = badge.how.replace(/the Week (1[3-9]|[2-4][0-9]|5[0-2]) (retest|boss round)/g, (_m, w, kind) => {
    const week = Number(w);
    const stretch = week <= 24 ? 'second' : week <= 36 ? 'third' : week <= 48 ? 'fourth' : 'final';
    return `the ${stretch} stretch's ${kind}`;
  });
  return (
    <div className="row" style={{ gap: 10, alignItems: 'flex-start', margin: '8px 0' }}>
      {earned ? (
        <span className="badge-pop" style={{ flexShrink: 0, display: 'inline-flex' }}>
          {img ? (
            <img src={img} alt={badge.name} width={56} height={56} style={{ flexShrink: 0, borderRadius: '50%' }} />
          ) : (
            <BadgeMedallion group={group} size={56} />
          )}
        </span>
      ) : (
        <svg width="56" height="56" viewBox="0 0 56 56" role="img" aria-label="Hidden badge" style={{ flexShrink: 0 }}>
          <circle cx="28" cy="28" r="25" fill="#e8e8e8" stroke="#7b2fbe" strokeWidth="2" strokeDasharray="4 3" />
          <text x="28" y="37" textAnchor="middle" fontSize="24" fontWeight="700" fill="#7b2fbe">?</text>
        </svg>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        {earned ? (
          <p className="small" style={{ margin: 0 }}>
            <strong>✓ {badge.name}</strong> · {how}
            {cosmeticById(badge.id) && (
              <><br />Unlocks {cosmeticById(badge.id)?.name} for your guardian. Equip it in Customize guardian, under Badge cosmetics.</>
            )}
          </p>
        ) : (
          <p className="small" style={{ margin: 0 }}>
            <strong>???</strong>{' '}
            <span className="tier-pill">Hidden until earned</span>
            <br />To unlock: {how}
            <br />Earning it also unlocks a guardian cosmetic. See Customize guardian, under Badge cosmetics.
          </p>
        )}
      </div>
    </div>
  );
}

// The full badge list, grouped, earned first in each group. Shared by the
// Gear tab and the Progress summary, so the two never drift apart.
export default function BadgesSection({ earnedIds }: { earnedIds: string[] }) {
  return (
    <div>
      {BADGE_GROUPS.map((g) => {
        const groupBadges = g.ids
          .map((id) => BADGES.find((b) => b.id === id))
          .filter((b): b is Badge => Boolean(b));
        const earnedCount = groupBadges.filter((b) => earnedIds.includes(b.id)).length;
        const ordered = [
          ...groupBadges.filter((b) => earnedIds.includes(b.id)),
          ...groupBadges.filter((b) => !earnedIds.includes(b.id)),
        ];
        return (
          <div key={g.title} style={{ marginTop: 12 }}>
            <h4 style={{ margin: '0 0 4px' }}>{g.title} · {earnedCount} of {groupBadges.length}</h4>
            {ordered.map((b) => (
              <BadgeRow key={b.id} badge={b} group={g.title} earned={earnedIds.includes(b.id)} />
            ))}
          </div>
        );
      })}
      <p className="small muted">Earned: {BADGES.filter((b) => earnedIds.includes(b.id)).length} of {BADGES.length} badges. Finish workouts and check-ins to earn more. PR means personal record: your best weight, or the same weight for more reps, on a move.</p>
    </div>
  );
}
