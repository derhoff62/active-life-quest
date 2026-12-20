import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { subscribeToast, type ToastItem } from '../lib/toast';
import { bossAvatarId, type RewardPicture } from '../lib/rewards';
import { ARMOR } from '../lib/data';
import GuardianAvatar from './GuardianAvatar';
import { GearIcon } from './GearIcon';
// Companion/boss portraits and generated badge art are hundreds of
// KB of base64; load them only when a reward popup needs a picture,
// not on every first load (Dec 20, 2026 perf audit).
const CompanionAvatar = lazy(() => import('./CompanionAvatar'));
const BossAvatar = lazy(() => import('./CompanionAvatar').then((m) => ({ default: m.BossAvatar })));
const RewardBadgePic = lazy(() => import('./RewardBadgePic'));
const picFallback = <span aria-hidden="true" style={{ display: 'inline-block', width: 56, height: 56, borderRadius: '50%', background: '#124571' }} />;

/** Picture for one reward line (Derek, Dec 19, 2026): gear icon, badge
 * medallion, guardian avatar, companion or boss portrait, streak
 * flame, mana orb, PR trophy. Existing art only, readable at 56px. */
function RewardPic({ picture }: { picture: RewardPicture }) {
  switch (picture.kind) {
    case 'guardian':
      return (
        <span className="reward-pic reward-pic-guardian" aria-hidden="true">
          <GuardianAvatar guardian={picture.guardian} level={picture.level} size="small" action={picture.action ?? 'celebrate'} />
        </span>
      );
    case 'gear': {
      const piece = ARMOR.find((p) => p.id === picture.pieceId);
      return piece ? <span className="reward-pic" aria-hidden="true"><GearIcon piece={piece} size={56} /></span> : null;
    }
    case 'badge':
      return (
        <span className="reward-pic badge-pop" aria-hidden="true">
          <Suspense fallback={picFallback}><RewardBadgePic badgeId={picture.badgeId} /></Suspense>
        </span>
      );
    case 'companion':
      return <span className="reward-pic" aria-hidden="true"><Suspense fallback={picFallback}><CompanionAvatar id={picture.companionId} /></Suspense></span>;
    case 'boss':
      return <span className="reward-pic" aria-hidden="true"><Suspense fallback={picFallback}><BossAvatar id={bossAvatarId(picture.bossId)} /></Suspense></span>;
    case 'streak':
      return (
        <span className="reward-pic" aria-hidden="true">
          <svg width="56" height="56" viewBox="0 0 56 56" role="img" aria-label={`${picture.days} day streak`}>
            <rect x="8" y="12" width="40" height="36" rx="5" fill="#fff" stroke="#124571" strokeWidth="3" />
            <rect x="8" y="12" width="40" height="10" rx="5" fill="#124571" />
            <path d="M28 24 C22 31 20 35 20 39 a8 8 0 0 0 16 0 C36 35 34 31 28 24 Z" fill="#e07b24" />
            <path d="M28 33 C25.5 36 24.5 38 24.5 40 a3.5 3.5 0 0 0 7 0 C31.5 38 30.5 36 28 33 Z" fill="#c9a227" />
          </svg>
        </span>
      );
    case 'mana':
      return (
        <span className="reward-pic" aria-hidden="true">
          <svg width="56" height="56" viewBox="0 0 56 56" role="img" aria-label="Mana">
            <circle cx="28" cy="28" r="20" fill="#2f6fd0" stroke="#124571" strokeWidth="3" />
            <circle cx="21" cy="21" r="6" fill="#bcd8ff" />
            <polygon points="30,14 21,30 27,30 24,42 36,26 29,26" fill="#fff" />
          </svg>
        </span>
      );
    case 'pr':
      return (
        <span className="reward-pic" aria-hidden="true">
          <svg width="56" height="56" viewBox="0 0 56 56" role="img" aria-label="Personal record">
            <path d="M16 10 h24 v8 a12 12 0 0 1 -24 0 Z" fill="#c9a227" stroke="#8a6d00" strokeWidth="2" />
            <path d="M16 14 H8 a8 8 0 0 0 10 8 M40 14 h8 a8 8 0 0 1 -10 8" fill="none" stroke="#8a6d00" strokeWidth="3" />
            <rect x="25" y="30" width="6" height="10" fill="#8a6d00" />
            <rect x="17" y="40" width="22" height="6" rx="2" fill="#124571" />
          </svg>
        </span>
      );
    default:
      return null;
  }
}

/** Fixed toast host, rendered once at the top of the app in App.tsx.
 * Toasts QUEUE: a save toast and a reward popup can fire from one tap,
 * and each gets its own time instead of the newest wiping the rest.
 * Reward popups (Dec 19, 2026) show a picture and one line per thing
 * earned, stay longer, and can be dismissed. The queue is capped so
 * the screen never fills with stacked messages; reward popups are
 * never dropped to make room for plain toasts. */
export default function ToastHost() {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const [leaving, setLeaving] = useState(false);
  const queueRef = useRef<ToastItem[]>([]);
  const showingRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const dismissRef = useRef<() => void>(() => {});
  const currentRef = useRef<ToastItem | null>(null);
  const interactRef = useRef<() => void>(() => {});

  useEffect(() => {
    const clearTimers = () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
    const showNext = () => {
      clearTimers();
      const next = queueRef.current.shift();
      if (!next) {
        showingRef.current = false;
        currentRef.current = null;
        setToast(null);
        return;
      }
      showingRef.current = true;
      currentRef.current = next;
      setLeaving(false);
      setToast(next);
      // Reward popups get read time per line, older-adult readable.
      const hold = next.rewards ? Math.min(12000, 4200 + next.rewards.length * 1400) : 2600;
      timersRef.current.push(window.setTimeout(() => setLeaving(true), hold));
      timersRef.current.push(window.setTimeout(showNext, hold + 400));
    };
    const dismiss = () => showNext();
    dismissRef.current = dismiss;
    // Reading or scrolling a reward popup restarts its clock, so it
    // never vanishes mid-read. Got it still closes it at once.
    interactRef.current = () => {
      if (!currentRef.current?.rewards) return;
      clearTimers();
      setLeaving(false);
      timersRef.current.push(window.setTimeout(() => setLeaving(true), 10000));
      timersRef.current.push(window.setTimeout(showNext, 10400));
    };
    const unsub = subscribeToast((t) => {
      // The same plain toast again (double tap, repeated save) does
      // not queue a second copy behind the first.
      if (!t.rewards) {
        const last = queueRef.current[queueRef.current.length - 1];
        if ((currentRef.current && !currentRef.current.rewards && currentRef.current.text === t.text)
          || (last && !last.rewards && last.text === t.text)) return;
      }
      if (queueRef.current.length >= 6) {
        const dropIdx = queueRef.current.findIndex((q) => !q.rewards);
        if (dropIdx >= 0) queueRef.current.splice(dropIdx, 1);
        else if (!t.rewards) return;
        else queueRef.current.shift();
      }
      queueRef.current.push(t);
      if (!showingRef.current) showNext();
    });
    return () => { unsub(); clearTimers(); };
  }, []);

  if (!toast) return null;
  if (toast.rewards) {
    return (
      <div
        key={toast.id}
        className={`toast reward-popup${leaving ? ' toast-leaving' : ''}`}
        role="status"
        aria-live="polite"
        onPointerDown={() => interactRef.current()}
        onFocus={() => interactRef.current()}
        onScroll={() => interactRef.current()}
        onKeyDown={(e) => { if (e.key === 'Escape') dismissRef.current(); }}
      >
        <p className="reward-title">You earned</p>
        <ul className="reward-lines">
          {toast.rewards.map((r, i) => (
            <li key={i}>
              <RewardPic picture={r.picture} />
              {r.actionPic && <RewardPic picture={r.actionPic} />}
              <span>{r.text}</span>
            </li>
          ))}
        </ul>
        <button type="button" className="primary reward-dismiss" onClick={() => dismissRef.current()}>
          Got it
        </button>
      </div>
    );
  }
  return (
    <div key={toast.id} className={`toast toast-plain${leaving ? ' toast-leaving' : ''}`} role="status" aria-live="polite">
      <span aria-hidden="true">✓</span> {toast.text}
    </div>
  );
}
