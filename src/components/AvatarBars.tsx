// Avatar HP / mana / XP bars under the guardian card on every tab
// (Derek, Dec 20, 2026). Plain labels and numbers on every bar, a
// shape icon per bar (heart, orb, star) so color is never the only
// signal, and text that wraps at Large text instead of clipping.
// Inline styles on purpose: this batch stays out of styles.css,
// which the spells/rarity build is editing in parallel.
import type { ProfileDoc } from '../lib/store';
import { avatarBarsForDoc } from '../lib/avatarBars';

function HeartIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" style={{ flex: '0 0 auto' }}>
      <path d="M12 21s-7.5-4.6-10-9.3C.4 8.6 2.3 5 5.7 5c2 0 3.4 1.1 4.3 2.4h4C15 6.1 16.4 5 18.4 5c3.4 0 5.3 3.6 3.7 6.7C19.5 16.4 12 21 12 21z" fill="#c2273a" transform="scale(0.92) translate(1 0)" />
    </svg>
  );
}
function OrbIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" style={{ flex: '0 0 auto' }}>
      <circle cx="12" cy="12" r="9" fill="#2f6fd0" />
      <circle cx="9" cy="9" r="3" fill="#bcd7ff" />
    </svg>
  );
}
function StarIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" style={{ flex: '0 0 auto' }}>
      <path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z" fill="#c9a227" />
    </svg>
  );
}

interface BarProps {
  icon: React.ReactNode;
  label: string;
  valueText: string;
  pct: number | null;
  fill: string;
  ariaLabel: string;
  segments?: number;
  filledSegments?: number;
}

function Bar({ icon, label, valueText, pct, fill, ariaLabel, segments, filledSegments }: BarProps) {
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        {icon}
        <strong style={{ fontSize: '0.95rem' }}>{label}</strong>
        <span style={{ marginLeft: 'auto', fontSize: '0.95rem', overflowWrap: 'anywhere', textAlign: 'right' }}>{valueText}</span>
      </div>
      {segments ? (
        <div
          role="progressbar"
          aria-label={ariaLabel}
          aria-valuemin={0}
          aria-valuemax={segments}
          aria-valuenow={filledSegments ?? 0}
          style={{ display: 'flex', gap: 3, marginTop: 4 }}
        >
          {Array.from({ length: segments }, (_, i) => (
            <div
              key={i}
              style={{
                flex: 1, height: 14, borderRadius: 4,
                border: '1px solid rgba(20,40,80,0.45)',
                background: i < (filledSegments ?? 0) ? fill : 'rgba(20,40,80,0.10)',
              }}
            />
          ))}
        </div>
      ) : (
        <div
          role="progressbar"
          aria-label={ariaLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct === null ? undefined : Math.round(pct)}
          aria-valuetext={pct === null ? valueText : undefined}
          style={{
            height: 14, borderRadius: 999, marginTop: 4, overflow: 'hidden',
            border: '1px solid rgba(20,40,80,0.45)',
            background: pct === null
              ? 'repeating-linear-gradient(45deg, rgba(20,40,80,0.14) 0 8px, rgba(20,40,80,0.04) 8px 16px)'
              : 'rgba(20,40,80,0.10)',
          }}
        >
          {pct !== null && (
            <div style={{ height: '100%', width: `${Math.max(0, Math.min(100, pct))}%`, background: fill, borderRadius: 999 }} />
          )}
        </div>
      )}
    </div>
  );
}

export default function AvatarBars({ doc }: { doc: ProfileDoc }) {
  const b = avatarBarsForDoc(doc);
  const hpFill = b.hpState === 'ready' ? '#2e8b57' : b.hpState === 'lighter' ? '#d98a1f' : '#c2273a';
  return (
    <div aria-label="Guardian health, mana, and level progress" style={{ maxWidth: 420, margin: '4px auto 0', textAlign: 'left' }}>
      <Bar
        icon={<HeartIcon />}
        label="Health (HP)"
        valueText={b.hp === null ? b.hpLabel : `${b.hp} of 100 · ${b.hpLabel}`}
        pct={b.hp}
        fill={hpFill}
        ariaLabel={b.hp === null ? `Health unknown. ${b.hpGuidance}` : `Health ${b.hp} of 100, ${b.hpLabel}. ${b.hpGuidance}`}
      />
      <p className="small muted" style={{ margin: '4px 0 0', overflowWrap: 'anywhere' }}>
        Health shows recovery from sleep, energy, and soreness, and sets today&apos;s workout load. {b.hpGuidance}
      </p>
      <Bar
        icon={<OrbIcon />}
        label="Mana"
        valueText={`${b.mana} of ${b.manaCap} · refills daily`}
        pct={(b.mana / b.manaCap) * 100}
        fill="#2f6fd0"
        segments={b.manaCap}
        filledSegments={b.mana}
        ariaLabel={`Mana ${b.mana} of ${b.manaCap}. Mana casts spells in boss combat. Refills daily, earn more from healthy habits.`}
      />
      <p className="small muted" style={{ margin: '4px 0 0', overflowWrap: 'anywhere' }}>
        Mana casts spells in boss combat. Refills daily, earn more from healthy habits.
      </p>
      <Bar
        icon={<StarIcon />}
        label={`Level ${b.level} XP`}
        valueText={`${b.xpIntoLevel} of ${b.xpForNext} XP to Level ${b.level + 1}`}
        pct={b.xpPct}
        fill="linear-gradient(90deg, #2f6fd0, #c9a227)"
        ariaLabel={`Level ${b.level}. ${b.xpIntoLevel} of ${b.xpForNext} XP to Level ${b.level + 1}. XP means experience points, earned for showing up.`}
      />
      {/* Plain explainer in the same card as the bars (Derek,
          Dec 20, 2026): what HP and mana do, and how mana comes
          back. Collapsed so the card stays short on every tab. */}
      <details style={{ marginTop: 10 }}>
        <summary style={{ cursor: 'pointer', minHeight: 48, display: 'flex', alignItems: 'center', fontWeight: 600 }}>
          What health and mana mean
        </summary>
        <p className="small" style={{ margin: '4px 0 6px', overflowWrap: 'anywhere' }}>
          <strong>Health (HP)</strong> is how recovered you are. It comes from your last check-in: sleep, energy, and soreness. It sets how hard today&apos;s workout should be. Low HP means a lighter day or rest. It never takes XP, mana, gear, or progress away. Sleep, rest, and an easy walk are how it comes back. Check in each day so the bar stays current.
        </p>
        <p className="small" style={{ margin: '0 0 6px', overflowWrap: 'anywhere' }}>
          <strong>Mana</strong> casts your equipped spells in boss combat, on the Journey tab. Each cast spends mana and 1 earned attack. Bigger spells cost more mana, and the biggest ones rest 1 or 2 full days after you cast them. Small spells need no rest, so a low-mana day still has a cast.
        </p>
        <p className="small" style={{ margin: 0, overflowWrap: 'anywhere' }}>
          Mana refills to {b.manaCap} each day, and {b.manaCap} is the most you can hold. To earn more the same day, do the daily things: check in, finish a workout, log cardio, log sleep, log steps, hold a balance, do the daily quest, drink water, stretch, log a rest day, or log protein at a meal. Each one adds mana once a day, up to the cap. Equip spells in Gear, under Customize guardian.
        </p>
      </details>
    </div>
  );
}
