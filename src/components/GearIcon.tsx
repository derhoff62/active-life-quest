// Gear emblem, split out of Armor.tsx (Dec 20, 2026 perf audit) so
// Toast reward popups can show it without pulling the whole Gear
// tab (and its generated badge/companion art) into the first load.
import type { ArmorPiece } from '../lib/types';

// Small SVG emblem per piece, picked by name. No external images.
export function GearIcon({ piece, size = 40 }: { piece: ArmorPiece; size?: number }) {
  const n = piece.name.toLowerCase();
  const tierColor =
    piece.tier === 'Mythical' ? '#7b2fbe'
    : piece.tier === 'Legendary' ? '#c9a227'
    : piece.tier === 'Rare' ? '#2f6fd0'
    : '#5b6b7a';
  const common = { stroke: tierColor, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const };
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={piece.name} style={{ flexShrink: 0 }}>
      {n.includes('claw') ? (
        <g {...common}><path d="M12 28 L16 28 L13 8 L9 12 Z" fill={tierColor} stroke="none" /><path d="M18 28 L22 28 L20 5 L18 5 Z" fill={tierColor} stroke="none" /><path d="M24 28 L28 28 L31 12 L27 8 Z" fill={tierColor} stroke="none" /><rect x="8" y="28" width="24" height="6" rx="3" fill={tierColor} stroke="none" opacity="0.9" /></g>
      ) : n.includes('axe') ? (
        <g {...common}><path d="M14 36 L24 10" stroke="#7a4a21" strokeWidth="4" /><path d="M23 5 Q36 8 35 20 Q28 16 22 18 Q20 10 23 5 Z" fill={tierColor} stroke="none" /><path d="M33 9 Q35 14 34 19" stroke="#fff" strokeWidth="2" /><circle cx="23" cy="12" r="2" fill="#fff" stroke="none" /></g>
      ) : n.includes('hammer') ? (
        <g {...common}><rect x="10" y="7" width="20" height="11" rx="3" fill={tierColor} stroke="none" opacity="0.9" /><path d="M20 18 L20 36" strokeWidth="4" /><circle cx="20" cy="12" r="2" fill="#fff" stroke="none" /></g>
      ) : n.includes('shield') ? (
        <g {...common}><path d="M20 5 L32 9 L32 20 Q32 30 20 35 Q8 30 8 20 L8 9 Z" fill={tierColor} stroke="none" opacity="0.85" /><circle cx="20" cy="19" r="5" fill="#fff" stroke="none" /><circle cx="20" cy="19" r="2.5" fill={tierColor} stroke="none" /></g>
      ) : n.includes('lasso') ? (
        <g {...common}><circle cx="20" cy="14" r="8" /><path d="M20 22 L28 34" /><circle cx="20" cy="14" r="3" fill={tierColor} stroke="none" /></g>
      ) : n.includes('dagger') ? (
        <g {...common}><path d="M20 4 L24 14 L20 28 L16 14 Z" fill={tierColor} stroke="none" /><path d="M12 28 L28 28 M20 28 L20 36" /></g>
      ) : n.includes('sword') ? (
        <g {...common}><path d="M20 4 L24 12 L20 28 L16 12 Z" fill={tierColor} stroke="none" /><path d="M11 29 L29 29 M20 29 L20 36" /><circle cx="20" cy="14" r="2" fill="#fff" stroke="none" /></g>
      ) : n.includes('blade') || n.includes('shortblade') || n.includes('greatblade') ? (
        <g {...common}><path d="M20 4 L24 12 L20 30 L16 12 Z" fill={tierColor} stroke="none" /><path d="M12 30 L28 30 M20 30 L20 36" /></g>
      ) : n.includes('bow') ? (
        <g {...common}><path d="M28 6 Q10 20 28 34" /><line x1="28" y1="6" x2="28" y2="34" /><line x1="28" y1="20" x2="14" y2="20" /></g>
      ) : n.includes('staff') ? (
        <g {...common}><line x1="20" y1="12" x2="20" y2="36" /><polygon points="20,4 23,10 29,10 24,14 26,20 20,16 14,20 16,14 11,10 17,10" fill={tierColor} stroke="none" /></g>
      ) : n.includes('helm') ? (
        <g {...common}><path d="M8 24 Q8 10 20 10 Q32 10 32 24 Z" fill={tierColor} stroke="none" opacity="0.85" /><path d="M8 24 L32 24" /></g>
      ) : n.includes('chestplate') || n.includes('tabard') ? (
        <g {...common}><path d="M12 8 L28 8 L28 20 Q28 30 20 34 Q12 30 12 20 Z" fill={tierColor} stroke="none" opacity="0.85" /><path d="M20 12 L20 30" stroke="#fff" /></g>
      ) : n.includes('cloak') || n.includes('mantle') ? (
        <g {...common}><path d="M20 6 L30 34 L10 34 Z" fill={tierColor} stroke="none" opacity="0.85" /><circle cx="20" cy="12" r="2.5" fill="#fff" stroke="none" /></g>
      ) : n.includes('crown') ? (
        <g {...common}><path d="M7 28 L9 12 L15 20 L20 9 L25 20 L31 12 L33 28 Z" fill={tierColor} stroke="none" opacity="0.9" /><rect x="7" y="28" width="26" height="5" rx="2" fill={tierColor} stroke="none" /><circle cx="20" cy="24" r="2.2" fill="#fff" stroke="none" /><circle cx="12" cy="25" r="1.6" fill="#fff" stroke="none" /><circle cx="28" cy="25" r="1.6" fill="#fff" stroke="none" /></g>
      ) : n.includes('circlet') ? (
        <g {...common}><polygon points="8,26 12,12 18,22 20,10 22,22 28,12 32,26" fill={tierColor} stroke="none" opacity="0.9" /><circle cx="20" cy="26" r="2" fill={tierColor} stroke="none" /></g>
      ) : n.includes('pauldron') ? (
        <g {...common}><path d="M4 24 Q4 12 14 11 Q20 11 20 18 L20 26 L6 26 Q4 26 4 24 Z" fill={tierColor} stroke="none" opacity="0.9" /><path d="M36 24 Q36 12 26 11 Q20 11 20 18 L20 26 L34 26 Q36 26 36 24 Z" fill={tierColor} stroke="none" opacity="0.75" /><path d="M6 21 Q12 19 18 21 M22 21 Q28 19 34 21" stroke="#fff" strokeWidth="1.6" /><circle cx="12" cy="15" r="1.8" fill="#fff" stroke="none" /><circle cx="28" cy="15" r="1.8" fill="#fff" stroke="none" /></g>
      ) : n.includes('leggings') ? (
        <g {...common}><path d="M11 6 L29 6 L28 20 L27 34 L21 34 L20 19 L19 34 L13 34 L12 20 Z" fill={tierColor} stroke="none" opacity="0.85" /><rect x="11" y="6" width="18" height="5" fill={tierColor} stroke="none" /><path d="M13 29 L19 29 M21 29 L27 29" stroke="#fff" strokeWidth="1.6" /></g>
      ) : n.includes('greaves') ? (
        <g {...common}><path d="M9 8 L17 8 L17 30 Q13 34 9 30 Z" fill={tierColor} stroke="none" opacity="0.9" /><path d="M23 8 L31 8 L31 30 Q27 34 23 30 Z" fill={tierColor} stroke="none" opacity="0.75" /><circle cx="13" cy="14" r="3" fill="#fff" stroke="none" /><circle cx="27" cy="14" r="3" fill="#fff" stroke="none" /><path d="M9 22 L17 22 M23 22 L31 22" stroke="#fff" strokeWidth="1.6" /></g>
      ) : n.includes('boots') ? (
        <g {...common}><path d="M7 7 L15 7 L15 22 Q15 25 19 26 L19 31 L7 31 Z" fill={tierColor} stroke="none" opacity="0.9" /><path d="M22 7 L30 7 L30 22 Q30 25 34 26 L34 31 L22 31 Z" fill={tierColor} stroke="none" opacity="0.72" /><rect x="6" y="5" width="10" height="5" rx="2" fill={tierColor} stroke="none" /><rect x="21" y="5" width="10" height="5" rx="2" fill={tierColor} stroke="none" /><path d="M6 31 L20 31 M21 31 L35 31" strokeWidth="3" /><path d="M9 14 L13 14 M9 18 L13 18 M24 14 L28 14 M24 18 L28 18" stroke="#fff" strokeWidth="1.5" /></g>
      ) : n.includes('belt') ? (
        <g {...common}><rect x="8" y="15" width="24" height="9" rx="4" fill={tierColor} stroke="none" opacity="0.85" /><rect x="17" y="16" width="6" height="7" fill="#fff" stroke="none" /></g>
      ) : n.includes('gauntlet') || n.includes('gloves') || n.includes('bracers') ? (
        <g {...common}><path d="M14 8 L26 8 L26 26 Q26 32 20 32 Q14 32 14 26 Z" fill={tierColor} stroke="none" opacity="0.85" /></g>
      ) : (
        <g {...common}><polygon points="20,6 30,20 20,34 10,20" fill={tierColor} stroke="none" opacity="0.85" /></g>
      )}
    </svg>
  );
}
