// Tiny global toast bus. Any component can call showToast('Saved') and the
// toast appears at the top of the screen for a few seconds, then fades.
// Reward popups (Dec 19, 2026) ride the same queue with a picture and
// one line per thing earned, a dismiss button, and a longer read time.
// No native dialogs: window.alert / prompt / confirm never show in Safari
// or an in-app WebView, so feedback has to be an on-page toast instead.
import type { RewardLine } from './rewards';

export interface ToastItem {
  id: number;
  text: string;
  /** Present on reward popups: one line per thing earned, with picture. */
  rewards?: RewardLine[];
}

type Listener = (t: ToastItem) => void;

const listeners = new Set<Listener>();
let nextId = 1;

export function showToast(text: string): void {
  if (!text.trim()) return;
  const item: ToastItem = { id: nextId, text };
  nextId += 1;
  listeners.forEach((l) => l(item));
}

export function showReward(rewards: RewardLine[]): void {
  rewards = rewards.filter((r) => r.text.trim());
  if (!rewards.length) return;
  const item: ToastItem = {
    id: nextId,
    text: rewards.map((r) => r.text).join(' '),
    rewards,
  };
  nextId += 1;
  listeners.forEach((l) => l(item));
}

export function subscribeToast(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
