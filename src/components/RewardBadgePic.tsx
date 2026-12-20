// Generated badge medallion for reward popups, lazy-loaded by Toast
// (Dec 20, 2026 perf audit): the base64 badge art is ~170KB of
// source and only matters when a badge reward actually pops.
import { GENERATED_BADGES } from '../lib/generatedBadges';
import { BADGE_GROUPS, BadgeMedallion } from './BadgeMedallion';

export default function RewardBadgePic({ badgeId }: { badgeId: string }) {
  const img = GENERATED_BADGES[badgeId];
  const group = BADGE_GROUPS.find((g) => g.ids.includes(badgeId))?.title || '';
  return img
    ? <img src={img} alt="" width={56} height={56} style={{ borderRadius: '50%' }} />
    : <BadgeMedallion group={group} size={56} />;
}
