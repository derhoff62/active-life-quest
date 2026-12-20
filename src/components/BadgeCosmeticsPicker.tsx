// Badge cosmetics picker for Customize guardian (Derek, Dec 20,
// 2026). Every badge unlocks one cosmetic; locked ones show their
// name and how to earn the badge, earned ones equip with one tap
// and the sticky preview above changes at once. Looks only: the
// copy says so, because a client must never wonder if a frame
// makes them stronger.
import { BADGES } from '../lib/data';
import {
  BADGE_COSMETIC_SLOTS,
  cosmeticsForSlot,
} from '../lib/badgeCosmetics';
import type { BadgeCosmeticPicks, BadgeCosmeticSlot } from '../lib/badgeCosmetics';

function scrubHow(how: string): string {
  return how.replace(/the Week (?:1[3-9]|[2-4][0-9]|5[0-2]) (retest|boss round)/g, "that stretch's $1");
}

export default function BadgeCosmeticsPicker({
  picks,
  earnedBadgeIds,
  onChange,
}: {
  picks: BadgeCosmeticPicks | undefined;
  earnedBadgeIds: string[];
  onChange: (next: BadgeCosmeticPicks | undefined) => void;
}) {
  const earned = new Set(earnedBadgeIds);
  const unlocked = BADGE_COSMETIC_SLOTS.reduce(
    (n, s) => n + cosmeticsForSlot(s.id).filter((c) => earned.has(c.id)).length,
    0,
  );
  const pick = (slot: BadgeCosmeticSlot, id: string | undefined) => {
    const next: BadgeCosmeticPicks = { ...(picks || {}) };
    if (id) next[slot] = id;
    else delete next[slot];
    onChange(Object.keys(next).length ? next : undefined);
  };
  return (
    <details className="card" style={{ marginTop: 14 }}>
      <summary>
        <strong>Badge cosmetics ({unlocked} of 24 unlocked)</strong>
      </summary>
      <p className="small muted">
        Every badge unlocks a look for your guardian: a frame, a title, an aura, a hair
        color, a cape pattern, a gem effect, an emote trail, or a pin. Pick one in each
        group, or none. These are looks only. They never change your XP, workouts, or
        boss damage. Locked ones show how to earn them.
      </p>
      {BADGE_COSMETIC_SLOTS.map((slot) => {
        const options = cosmeticsForSlot(slot.id);
        const selected = picks?.[slot.id];
        return (
          <div key={slot.id}>
            <p style={{ fontWeight: 600, margin: '12px 0 2px' }}>{slot.label}</p>
            <p className="small muted" style={{ margin: '0 0 4px' }}>{slot.blurb}</p>
            <div className="row" role="group" aria-label={slot.label}>
              <button
                type="button"
                aria-pressed={!selected}
                onClick={() => pick(slot.id, undefined)}
                style={!selected ? { background: '#124571', color: '#fff', borderColor: '#c9a227', borderWidth: 2 } : {}}
              >
                {!selected ? '✓ ' : ''}None
              </button>
              {options.map((c) => {
                const has = earned.has(c.id);
                const isSel = selected === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={!has}
                    aria-pressed={isSel}
                    onClick={() => pick(slot.id, c.id)}
                    style={isSel ? { background: '#124571', color: '#fff', borderColor: '#c9a227', borderWidth: 2 } : {}}
                  >
                    <span
                      aria-hidden
                      style={{
                        display: 'inline-block', width: 14, height: 14, borderRadius: '50%',
                        background: c.hair ? c.hair[0] : c.color, marginRight: 6,
                        verticalAlign: 'middle', border: '1px solid #5b6b7a',
                      }}
                    />
                    {isSel ? '✓ ' : ''}{c.name}{has ? '' : ' (locked)'}
                  </button>
                );
              })}
            </div>
            {options.map((c) => {
              const badge = BADGES.find((b) => b.id === c.id);
              return (
                <p key={c.id} className="small muted" style={{ margin: '2px 0' }}>
                  {earned.has(c.id)
                    ? `${c.name}: ${c.blurb}`
                    : `${c.name} (locked): earn the ${badge?.name ?? 'badge'} badge. ${badge ? scrubHow(badge.how) : ''}`}
                </p>
              );
            })}
          </div>
        );
      })}
    </details>
  );
}
