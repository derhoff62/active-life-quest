// Badge groups + SVG medallion, split out of Badges.tsx (Dec 20,
// 2026 perf audit) so Toast can render a badge reward without
// pulling the generated badge images into the first load.

// Badges, grouped by what they reward. Earned badges first inside each
// group, locked ones after. The groups are presentation only: unlock logic
// in store.ts is untouched, and every badge id here must exist in BADGES
// (a missing id is skipped, never shown as a blank row).
export const BADGE_GROUPS: { title: string; ids: string[] }[] = [
  { title: 'Training & workouts', ids: ['three-in-a-row', 'week-1-finished', 'full-sequence-week', 'two-to-three-strength', 'twenty-five-workouts', 'fifty-workouts'] },
  { title: 'Check-ins & tracking', ids: ['three-day-checkin', 'two-week-checkin', 'sleep-30', 'measurement-tracker'] },
  { title: 'Cardio & balance', ids: ['150-club', 'cardio-1000', 'balance-breakthrough'] },
  { title: 'Phases and stretches', ids: ['phase-1-finisher', 'phase-2-finisher', 'phase-3-finisher', 'cycle-1-finisher', 'cycle-2-finisher', 'cycle-3-finisher', 'cycle-4-finisher', 'year-finisher'] },
  { title: 'Personal records (your best lifts)', ids: ['first-pr', 'five-prs', 'ten-prs'] },
];

// Simple SVG medallion for badges without a generated image: gold ring on
// navy, with one plain glyph per group. It reads at 56px, where the
// generated medallions' fine knotwork would turn to muddle.
export function BadgeMedallion({ group, size }: { group: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" role="img" aria-label="Badge" style={{ flexShrink: 0 }}>
      <circle cx="28" cy="28" r="26" fill="#124571" stroke="#c9a227" strokeWidth="3" />
      <circle cx="28" cy="28" r="20" fill="none" stroke="#c9a227" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.8" />
      <g fill="#c9a227" stroke="#c9a227" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
        {group === 'Training & workouts' && (
          <g>
            <rect x="14" y="20" width="5" height="16" rx="2" />
            <rect x="37" y="20" width="5" height="16" rx="2" />
            <rect x="19" y="26" width="18" height="4" rx="2" />
          </g>
        )}
        {group === 'Check-ins & tracking' && (
          <g>
            <polygon points="20,18 22,24 28,24 23,28 25,34 20,30 15,34 17,28 12,24 18,24" fill="none" />
            <polygon points="36,26 37.5,30.5 42,30.5 38.5,33.5 40,38 36,35 32,38 33.5,33.5 30,30.5 34.5,30.5" fill="none" />
          </g>
        )}
        {group === 'Cardio & balance' && (
          <polygon points="32,12 20,30 27,30 24,44 38,26 30,26" fill="#c9a227" stroke="none" />
        )}
        {group === 'Phases and stretches' && (
          <polygon points="28,14 44,42 12,42" fill="none" strokeWidth="2.5" />
        )}
        {group === 'Personal records (your best lifts)' && (
          <g>
            <polygon points="28,12 34,26 22,26" fill="#c9a227" stroke="none" />
            <rect x="25.5" y="26" width="5" height="14" rx="2" fill="#c9a227" stroke="none" />
          </g>
        )}
      </g>
    </svg>
  );
}
