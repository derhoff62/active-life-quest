import { useEffect, useRef, useState } from 'react';
import { subscribeToast, type ToastItem } from '../lib/toast';

/** Fixed toast host, rendered once at the top of the app in App.tsx.
 * Toasts QUEUE (Dec 17, 2026): a save toast, a new-badge toast, and a
 * level-up toast can all fire from one tap, and each one gets its own
 * 2.6 seconds instead of the newest wiping the rest. The queue is
 * capped at 4 so the screen never fills with stacked messages. */
export default function ToastHost() {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const [leaving, setLeaving] = useState(false);
  const queueRef = useRef<ToastItem[]>([]);
  const showingRef = useRef(false);

  useEffect(() => {
    const showNext = () => {
      const next = queueRef.current.shift();
      if (!next) {
        showingRef.current = false;
        setToast(null);
        return;
      }
      showingRef.current = true;
      setLeaving(false);
      setToast(next);
      window.setTimeout(() => setLeaving(true), 2600);
      window.setTimeout(showNext, 3000);
    };
    return subscribeToast((t) => {
      if (queueRef.current.length >= 4) queueRef.current.shift();
      queueRef.current.push(t);
      if (!showingRef.current) showNext();
    });
  }, []);

  if (!toast) return null;
  return (
    <div key={toast.id} className={`toast${leaving ? ' toast-leaving' : ''}`} role="status" aria-live="polite">
      <span aria-hidden="true">✓</span> {toast.text}
    </div>
  );
}
