// Badge cosmetics picker for Customize guardian (Derek, Dec 20,
// 2026). Every badge unlocks one cosmetic; locked ones show their
// name and how to earn the badge, earned ones equip with one tap
// and the sticky preview above changes at once. Looks only: the
// copy says so, because a client must never wonder if a frame
// makes them stronger.
import { useState } from 'react';
import { BADGES } from '../lib/data';
import {
  BADGE_COSMETIC_SLOTS,
  cosmeticsForSlot,
} from '../lib/badgeCosmetics';
import type { BadgeCosmeticPicks, BadgeCosmeticSlot } from '../lib/badgeCosmetics';

function scrubHow(how: string): string {
  // Hide the future week number, name which stretch it belongs to.
  return how.replace(/the Week (1[3-9]|[2-4][0-9]|5[0-2]) (retest|boss round)/g, (_m, w, kind) => {
    const week = Number(w);
    const stretch = week <= 24 ? 'second' : week <= 36 ? 'third' : week <= 48 ? 'fourth' : 'final';
    return `the ${stretch} stretch's ${kind}`;
  });
}

export default function BadgeCosmeticsPicker({
  picks,
  earnedBadgeIds,
  onChange,
  capeOn,
  naturalHairColor,
}: {
  picks: BadgeCosmeticPicks | undefined;
  earnedBadgeIds: string[];
  onChange: (next: BadgeCosmeticPicks | undefined) => void;
  capeOn?: boolean;
  naturalHairColor?: string;
}) {
  const earned = new Set(earnedBadgeIds);
  const unlocked = BADGE_COSMETIC_SLOTS.reduce(
    (n, s) => n + cosmeticsForSlot(s.id).filter((c) => earned.has(c.id)).length,
    0,
  );
  // A saved pick only counts when it is real, in this slot, and
  // earned. A wrong-slot or unearned pick used to leave the group
  // with nothing pressed, or a locked button pressed and disabled.
  const validPick = (slot: BadgeCosmeticSlot) => {
    const c = cosmeticsForSlot(slot).find((x) => x.id === picks?.[slot]);
    return c && earned.has(c.id) ? c : undefined;
  };
  const [open, setOpen] = useState<boolean | null>(null);
  const wearing = BADGE_COSMETIC_SLOTS.map((s) => validPick(s.id)?.name).filter(Boolean) as string[];
  const pick = (slot: BadgeCosmeticSlot, id: string | undefined) => {
    const next: BadgeCosmeticPicks = { ...(picks || {}) };
    if (id) next[slot] = id;
    else delete next[slot];
    onChange(Object.keys(next).length ? next : undefined);
  };
  return (
    <details className="card" open={open ?? wearing.length > 0} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} style={{ marginTop: 14, padding: '10px 12px' }}>
      <summary>
        <strong>Badge cosmetics ({unlocked} of 24 unlocked)</strong>
        <span className="small muted" style={{ display: 'block', overflowWrap: 'anywhere' }}>
          {wearing.length ? `Wearing now: ${wearing.join(' · ')}` : 'Nothing picked yet. Tap to see what your badges unlocked.'}
        </span>
      </summary>
      <p className="small muted">
        Every badge unlocks a look for your guardian: a frame, a title, an aura, a hair
        color, a cape pattern, a gem effect, an emote trail, or a pin. Pick one in each
        group, or none. These are looks only. They never change your XP, workouts, or
        boss damage. Locked ones show how to earn them.
      </p>
      {BADGE_COSMETIC_SLOTS.map((slot) => {
        const options = cosmeticsForSlot(slot.id);
        const selected = validPick(slot.id)?.id;
        return (
          <div key={slot.id}>
            <p style={{ fontWeight: 600, margin: '12px 0 2px' }}>{slot.label}</p>
            <p className="small muted" style={{ margin: '0 0 4px' }}>{slot.blurb}</p>
            {slot.id === 'hair' && selected && (
              <p className="small muted" style={{ margin: '0 0 4px' }}>
                This badge hair color is showing instead of your natural hair color{naturalHairColor ? ` (${naturalHairColor})` : ''} above. Pick None here to go back to it.
              </p>
            )}
            {slot.id === 'cape' && capeOn === false && (
              <p className="small muted" style={{ margin: '0 0 4px' }}>
                Your cape is off, so a cape pattern will not show until you turn Wear a cape on above. Your pick is kept either way.
              </p>
            )}
            {picks?.[slot.id] && !selected && (
              <p className="small muted" style={{ margin: '0 0 4px' }}>A saved pick here is no longer available, so None is showing. Pick again, or leave it as None.</p>
            )}
            <div className="row" role="group" aria-label={slot.label}>
              <button
                type="button"
                aria-pressed={!selected}
                onClick={() => pick(slot.id, undefined)}
                style={{ flex: '1 1 120px', overflowWrap: 'anywhere', ...(!selected ? { background: '#124571', color: '#fff', borderColor: '#c9a227', borderWidth: 2 } : {}) }}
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
                    style={{ flex: '1 1 140px', overflowWrap: 'anywhere', ...(isSel ? { background: '#124571', color: '#fff', borderColor: '#c9a227', borderWidth: 2 } : {}) }}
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
