// Attention badge for a closed section: a small red dot plus the words
// "Needs you" in the section summary, so a closed section still signals
// that something in it needs doing today or is waiting. The badge is
// presentation only: every use site derives its condition from fields
// already on the profile doc or already computed in that component.
// No XP, locks, gating, logic, or mechanics change here.
export default function AttentionBadge() {
  return (
    <span className="attention-badge">
      <span className="attention-dot" aria-hidden="true" />
      Needs you
    </span>
  );
}
