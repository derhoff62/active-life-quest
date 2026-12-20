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
      <p className="small muted" style={{ margin: '4px 0 0', overflowWrap: 'anywhere' }}>{b.hpGuidance}</p>
      <Bar
        icon={<OrbIcon />}
        label="Mana"
        valueText={`${b.mana} of ${b.manaCap} · refills daily`}
        pct={(b.mana / b.manaCap) * 100}
        fill="#2f6fd0"
        segments={b.manaCap}
        filledSegments={b.mana}
        ariaLabel={`Mana ${b.mana} of ${b.manaCap}. Mana is the fuel for your spells in a boss round. It refills each day and daily things earn more.`}
      />
      <Bar
        icon={<StarIcon />}
        label={`Level ${b.level} XP`}
        valueText={`${b.xpIntoLevel} of ${b.xpForNext} XP to Level ${b.level + 1}`}
        pct={b.xpPct}
        fill="linear-gradient(90deg, #2f6fd0, #c9a227)"
        ariaLabel={`Level ${b.level}. ${b.xpIntoLevel} of ${b.xpForNext} XP to Level ${b.level + 1}. XP means experience points, earned for showing up.`}
      />
    </div>
  );
}
