// Spell icon with rarity look (Derek, Dec 20, 2026): Common plain,
// Rare trim and soft glow, Epic ornate particles, Legendary aura and
// filigree, Mythical ??? dramatic effects. The glyph stays bold in
// the middle and effects sit around it, never over it, so the icon
// reads at 96px and below. Locked Mythical spells show ???.
import type { Spell } from '../lib/types';
import { rarityColor } from '../lib/combat';

export function SpellIcon({ spell, unlocked = true, size = 44 }: { spell: Spell; unlocked?: boolean; size?: number }) {
  const hidden = !unlocked && spell.rarity === 'Mythical';
  const color = rarityColor(spell.rarity);
  const r = spell.rarity;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label={hidden ? 'Hidden Mythical spell' : `${spell.name}, ${spell.rarity} spell`}
      style={{ flexShrink: 0, overflow: 'visible' }}
      className={`spell-icon rarity-${r.toLowerCase()}`}
    >
      {/* Aura behind the glyph: Legendary and Mythical only. */}
      {(r === 'Legendary' || r === 'Mythical') && (
        <circle cx="24" cy="24" r="21" fill={color} opacity={r === 'Mythical' ? 0.28 : 0.2} />
      )}
      {r === 'Mythical' && <circle cx="24" cy="24" r="22.5" fill="none" stroke="#c9a227" strokeWidth="1.6" strokeDasharray="5 4" />}
      {r === 'Legendary' && <circle cx="24" cy="24" r="22" fill="none" stroke="#c9a227" strokeWidth="1.4" opacity="0.8" />}
      {/* Frame: plain Common, trimmed Rare, ornate Epic+. */}
      <rect
        x="4" y="4" width="40" height="40" rx="10"
        fill={r === 'Common' ? '#eef1f4' : r === 'Rare' ? '#eaf2fd' : r === 'Epic' ? '#fdf0e6' : r === 'Legendary' ? '#fdf6dd' : '#f6ecff'}
        stroke={color}
        strokeWidth={r === 'Common' ? 1.4 : r === 'Rare' ? 2.2 : 2.8}
      />
      {(r === 'Epic' || r === 'Legendary' || r === 'Mythical') && (
        <rect x="7.5" y="7.5" width="33" height="33" rx="8" fill="none" stroke={color} strokeWidth="1" opacity="0.65" />
      )}
      {/* Filigree corners on Legendary and Mythical. */}
      {(r === 'Legendary' || r === 'Mythical') && (
        <g fill={r === 'Mythical' ? '#c9a227' : color} aria-hidden>
          <circle cx="6" cy="6" r="2.2" /><circle cx="42" cy="6" r="2.2" />
          <circle cx="6" cy="42" r="2.2" /><circle cx="42" cy="42" r="2.2" />
        </g>
      )}
      {/* Particles on Epic and up, outside the glyph. */}
      {(r === 'Epic' || r === 'Legendary' || r === 'Mythical') && (
        <g fill={color} aria-hidden className="spell-particles">
          <circle cx="10" cy="13" r="1.7" /><circle cx="39" cy="11" r="1.4" />
          <circle cx="41" cy="34" r="1.7" /><circle cx="9" cy="37" r="1.3" />
          {r === 'Mythical' && (<><circle cx="24" cy="7" r="1.8" fill="#c9a227" /><circle cx="13" cy="24" r="1.4" fill="#c9a227" /><circle cx="36" cy="24" r="1.4" fill="#c9a227" /></>)}
        </g>
      )}
      <text
        x="24" y="31" textAnchor="middle"
        fontSize={hidden ? 15 : 19} fontWeight="800"
        fill={hidden ? '#7b2fbe' : color}
      >
        {hidden ? '???' : spell.icon}
      </text>
    </svg>
  );
}
