// Gear emblem, split out of Armor.tsx (Dec 20, 2026 perf audit) so
// Toast reward popups can show it without pulling the whole Gear
// tab (and its generated badge/companion art) into the first load.
import type { ArmorPiece } from '../lib/types';
import { rarityColor, rarityOf } from '../lib/combat';

// Small SVG emblem per piece, picked by name. No external images.
export function GearIcon({ piece, size = 40 }: { piece: ArmorPiece; size?: number }) {
  const n = piece.name.toLowerCase();
  const rarity = rarityOf(piece);
  const tierColor = rarityColor(rarity);
  // Motif tint (same family colours as the avatar art) inside a
  // tier-coloured ring: same-kind, same-tier pieces used to share a
  // pixel-identical icon, so the reward picture could not tell a
  // Peakforged Helm from a Summitforged one.
  const motif =
    /crown|circlet/.test(n) ? '#c9932b'
    : /dragon/.test(n) ? '#a85a4a'
    : /horned/.test(n) ? '#a8843f'
    : /winged/.test(n) ? '#7d9dbd'
    : /ember|flame/.test(n) ? '#e86a1e'
    : /tide|river|wave/.test(n) ? '#2aa8c8'
    : /summit/.test(n) ? '#7d9dbd'
    : /peak|snow/.test(n) ? '#4a7ab5'
    : /storm|lightning/.test(n) ? '#c9932b'
    : /first light|sun|dawn/.test(n) ? '#e8862a'
    : /void|night|shadow/.test(n) ? '#5b3a9e'
    : /star|crystal/.test(n) ? '#5f9fd8'
    : /wind/.test(n) ? '#2e9e8a'
    : /excalibur|truthbound|twenty wins/.test(n) ? '#c9932b'
    : /feral/.test(n) ? '#a8843f'
    : /thousand/.test(n) ? '#2aa8c8'
    : /long road/.test(n) ? '#a8843f'
    : /trailwarden/.test(n) ? '#1e9e8a'
    : /long game|trail|steady|wanderer|traveler/.test(n) ? '#3f8a52'
    : /iron|veteran|sturdy|apprentice|guardian|mountain king|dragon/.test(n) ? '#6b7a8a'
    : null;
  const iconColor = motif ?? tierColor;
  const common = { stroke: iconColor, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const };
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={`${piece.name}, ${rarity}`} style={{ flexShrink: 0, overflow: 'visible' }} className={`gear-icon rarity-${rarity.toLowerCase()}`}>
      {/* Rarity look (Derek, Dec 20, 2026): Common plain, Rare trim
          and glow, Epic ornate particles, Legendary aura and
          filigree, Mythical dramatic purple and gold. Effects sit
          behind and around the emblem, never over it, so the piece
          still reads at 96px and below. */}
      {(rarity === 'Legendary' || rarity === 'Mythical') && (
        <circle cx="20" cy="20" r="18.5" fill={tierColor} opacity={rarity === 'Mythical' ? 0.26 : 0.18} />
      )}
      {rarity === 'Mythical' && <circle cx="20" cy="20" r="19.4" fill="none" stroke="#c9a227" strokeWidth="1.3" strokeDasharray="4 3" />}
      {rarity !== 'Common' && (
        <rect x="1.6" y="1.6" width="36.8" height="36.8" rx="9" fill="none" stroke={tierColor} strokeWidth={rarity === 'Rare' ? 1.6 : 2.2} opacity="0.9" />
      )}
      {(rarity === 'Epic' || rarity === 'Legendary' || rarity === 'Mythical') && (
        <g fill={tierColor} aria-hidden className="gear-particles">
          <circle cx="6" cy="10" r="1.4" /><circle cx="34" cy="8" r="1.2" />
          <circle cx="35" cy="30" r="1.4" /><circle cx="5" cy="32" r="1.1" />
          {rarity === 'Mythical' && (<><circle cx="20" cy="3.5" r="1.5" fill="#c9a227" /><circle cx="3.5" cy="20" r="1.2" fill="#c9a227" /><circle cx="36.5" cy="20" r="1.2" fill="#c9a227" /></>)}
        </g>
      )}
      {(rarity === 'Legendary' || rarity === 'Mythical') && (
        <g fill={rarity === 'Mythical' ? '#c9a227' : tierColor} aria-hidden>
          <circle cx="3.4" cy="3.4" r="1.8" /><circle cx="36.6" cy="3.4" r="1.8" />
          <circle cx="3.4" cy="36.6" r="1.8" /><circle cx="36.6" cy="36.6" r="1.8" />
        </g>
      )}
      <circle cx="20" cy="20" r="18.6" fill="none" stroke={tierColor} strokeWidth="1.6" opacity="0.75" />
      {n.includes('claw') ? (
        <g {...common}><path d="M12 28 L16 28 L13 8 L9 12 Z" fill={iconColor} stroke="none" /><path d="M18 28 L22 28 L20 5 L18 5 Z" fill={iconColor} stroke="none" /><path d="M24 28 L28 28 L31 12 L27 8 Z" fill={iconColor} stroke="none" /><rect x="8" y="28" width="24" height="6" rx="3" fill={iconColor} stroke="none" opacity="0.9" /></g>
      ) : n.includes('axe') ? (
        <g {...common}><path d="M14 36 L24 10" stroke="#7a4a21" strokeWidth="4" /><path d="M23 5 Q36 8 35 20 Q28 16 22 18 Q20 10 23 5 Z" fill={iconColor} stroke="none" /><path d="M33 9 Q35 14 34 19" stroke="#fff" strokeWidth="2" /><circle cx="23" cy="12" r="2" fill="#fff" stroke="none" /></g>
      ) : n.includes('hammer') ? (
        <g {...common}><rect x="10" y="7" width="20" height="11" rx="3" fill={iconColor} stroke="none" opacity="0.9" /><path d="M20 18 L20 36" strokeWidth="4" /><circle cx="20" cy="12" r="2" fill="#fff" stroke="none" /></g>
      ) : n.includes('shield') ? (
        <g {...common}><path d="M20 5 L32 9 L32 20 Q32 30 20 35 Q8 30 8 20 L8 9 Z" fill={iconColor} stroke="none" opacity="0.85" /><circle cx="20" cy="19" r="5" fill="#fff" stroke="none" /><circle cx="20" cy="19" r="2.5" fill={iconColor} stroke="none" /></g>
      ) : n.includes('lasso') ? (
        <g {...common}><circle cx="20" cy="14" r="8" /><path d="M20 22 L28 34" /><circle cx="20" cy="14" r="3" fill={iconColor} stroke="none" /></g>
      ) : n.includes('dagger') ? (
        <g {...common}><path d="M20 4 L24 14 L20 28 L16 14 Z" fill={iconColor} stroke="none" /><path d="M12 28 L28 28 M20 28 L20 36" /></g>
      ) : n.includes('sword') ? (
        <g {...common}><path d="M20 4 L24 12 L20 28 L16 12 Z" fill={iconColor} stroke="none" /><path d="M11 29 L29 29 M20 29 L20 36" /><circle cx="20" cy="14" r="2" fill="#fff" stroke="none" /></g>
      ) : n.includes('blade') || n.includes('shortblade') || n.includes('greatblade') ? (
        <g {...common}><path d="M20 4 L24 12 L20 30 L16 12 Z" fill={iconColor} stroke="none" /><path d="M12 30 L28 30 M20 30 L20 36" /></g>
      ) : n.includes('bow') ? (
        <g {...common}><path d="M28 6 Q10 20 28 34" /><line x1="28" y1="6" x2="28" y2="34" /><line x1="28" y1="20" x2="14" y2="20" /></g>
      ) : n.includes('staff') ? (
        <g {...common}><line x1="20" y1="12" x2="20" y2="36" /><polygon points="20,4 23,10 29,10 24,14 26,20 20,16 14,20 16,14 11,10 17,10" fill={iconColor} stroke="none" /></g>
      ) : n.includes('helm') ? (
        <g {...common}><path d="M8 24 Q8 10 20 10 Q32 10 32 24 Z" fill={iconColor} stroke="none" opacity="0.85" /><path d="M8 24 L32 24" /></g>
      ) : n.includes('tabard') ? (
        <g {...common}><path d="M13 6 L27 6 L25 24 L20 35 L15 24 Z" fill={iconColor} stroke="none" opacity="0.9" /><polygon points="20,13 22,18 27,18 23,21 24,26 20,23 16,26 17,21 13,18 18,18" fill="#fff" stroke="none" /></g>
      ) : n.includes('chestplate') ? (
        <g {...common}><path d="M12 8 L28 8 L28 20 Q28 30 20 34 Q12 30 12 20 Z" fill={iconColor} stroke="none" opacity="0.85" /><path d="M20 12 L20 30" stroke="#fff" /></g>
      ) : n.includes('cloak') || n.includes('mantle') ? (
        <g {...common}><path d="M20 6 L30 34 L10 34 Z" fill={iconColor} stroke="none" opacity="0.85" /><circle cx="20" cy="12" r="2.5" fill="#fff" stroke="none" /></g>
      ) : n.includes('crown') ? (
        <g {...common}><path d="M7 28 L9 12 L15 20 L20 9 L25 20 L31 12 L33 28 Z" fill={iconColor} stroke="none" opacity="0.9" /><rect x="7" y="28" width="26" height="5" rx="2" fill={iconColor} stroke="none" /><circle cx="20" cy="24" r="2.2" fill="#fff" stroke="none" /><circle cx="12" cy="25" r="1.6" fill="#fff" stroke="none" /><circle cx="28" cy="25" r="1.6" fill="#fff" stroke="none" /></g>
      ) : n.includes('circlet') ? (
        <g {...common}><polygon points="8,26 12,12 18,22 20,10 22,22 28,12 32,26" fill={iconColor} stroke="none" opacity="0.9" /><circle cx="20" cy="26" r="2" fill={iconColor} stroke="none" /></g>
      ) : n.includes('pauldron') ? (
        <g {...common}><path d="M4 24 Q4 12 14 11 Q20 11 20 18 L20 26 L6 26 Q4 26 4 24 Z" fill={iconColor} stroke="none" opacity="0.9" /><path d="M36 24 Q36 12 26 11 Q20 11 20 18 L20 26 L34 26 Q36 26 36 24 Z" fill={iconColor} stroke="none" opacity="0.75" /><path d="M6 21 Q12 19 18 21 M22 21 Q28 19 34 21" stroke="#fff" strokeWidth="1.6" /><circle cx="12" cy="15" r="1.8" fill="#fff" stroke="none" /><circle cx="28" cy="15" r="1.8" fill="#fff" stroke="none" /></g>
      ) : n.includes('leggings') ? (
        <g {...common}><path d="M11 6 L29 6 L28 20 L27 34 L21 34 L20 19 L19 34 L13 34 L12 20 Z" fill={iconColor} stroke="none" opacity="0.85" /><rect x="11" y="6" width="18" height="5" fill={iconColor} stroke="none" /><path d="M13 29 L19 29 M21 29 L27 29" stroke="#fff" strokeWidth="1.6" /></g>
      ) : n.includes('greaves') ? (
        <g {...common}><path d="M9 8 L17 8 L17 30 Q13 34 9 30 Z" fill={iconColor} stroke="none" opacity="0.9" /><path d="M23 8 L31 8 L31 30 Q27 34 23 30 Z" fill={iconColor} stroke="none" opacity="0.75" /><circle cx="13" cy="14" r="3" fill="#fff" stroke="none" /><circle cx="27" cy="14" r="3" fill="#fff" stroke="none" /><path d="M9 22 L17 22 M23 22 L31 22" stroke="#fff" strokeWidth="1.6" /></g>
      ) : n.includes('boots') ? (
        <g {...common}><path d="M7 7 L15 7 L15 22 Q15 25 19 26 L19 31 L7 31 Z" fill={iconColor} stroke="none" opacity="0.9" /><path d="M22 7 L30 7 L30 22 Q30 25 34 26 L34 31 L22 31 Z" fill={iconColor} stroke="none" opacity="0.72" /><rect x="6" y="5" width="10" height="5" rx="2" fill={iconColor} stroke="none" /><rect x="21" y="5" width="10" height="5" rx="2" fill={iconColor} stroke="none" /><path d="M6 31 L20 31 M21 31 L35 31" strokeWidth="3" /><path d="M9 14 L13 14 M9 18 L13 18 M24 14 L28 14 M24 18 L28 18" stroke="#fff" strokeWidth="1.5" /></g>
      ) : n.includes('belt') ? (
        <g {...common}><rect x="8" y="15" width="24" height="9" rx="4" fill={iconColor} stroke="none" opacity="0.85" /><rect x="17" y="16" width="6" height="7" fill="#fff" stroke="none" /></g>
      ) : n.includes('bracers') ? (
        <g {...common}><rect x="10" y="9" width="8" height="22" rx="3" fill={iconColor} stroke="none" opacity="0.9" /><rect x="22" y="9" width="8" height="22" rx="3" fill={iconColor} stroke="none" opacity="0.7" /><path d="M10 16 L18 16 M10 23 L18 23 M22 16 L30 16 M22 23 L30 23" stroke="#fff" strokeWidth="1.8" /></g>
      ) : n.includes('gauntlet') || n.includes('gloves') ? (
        <g {...common}><path d="M14 8 L26 8 L26 26 Q26 32 20 32 Q14 32 14 26 Z" fill={iconColor} stroke="none" opacity="0.85" />{n.includes('storm') ? <polygon points="22,12 16,21 19,21 17,28 24,18 21,18" fill="#fff" stroke="none" /> : n.includes('many wins') ? <polygon points="20,13 22,18 27,18 23,21 24,26 20,23 16,26 17,21 13,18 18,18" fill="#fff" stroke="none" /> : <path d="M14 24 L26 24" stroke="#fff" strokeWidth="1.8" />}</g>
      ) : (
        <g {...common}><polygon points="20,6 30,20 20,34 10,20" fill={iconColor} stroke="none" opacity="0.85" /></g>
      )}
    </svg>
  );
}
