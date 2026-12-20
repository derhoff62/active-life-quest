// Phone notifications on this device (Web Push, Dec 20, 2026).
//
// Honest platform rules, mirrored in the Settings copy:
// - iPhone/iPad: push only works in the installed app (Add to
//   Home Screen, iOS 16.4 or newer), opened from the Home Screen
//   icon. A Safari tab cannot subscribe at all.
// - Android and desktop Chrome/Edge/Firefox: push works in the
//   browser, installed or not, after the client allows it.
// - Permission denied is sticky: the browser will not ask again,
//   so Settings shows the exact taps to undo it instead of a
//   dead Turn on button.
// - Turning off here unsubscribes this device only. Other devices
//   keep their own switch, and the per-kind toggles in Settings
//   stop a kind everywhere at once.
import * as api from './api';

export type PushDeviceState =
  | 'unsupported' // no service worker / PushManager in this browser
  | 'ios-not-installed' // iPhone/iPad Safari tab: install first
  | 'denied' // permission blocked in browser settings
  | 'subscribed' // this device is signed up
  | 'ready'; // can ask

export function isIosDevice(): boolean {
  const ua = navigator.userAgent || '';
  // iPadOS reports as Macintosh with touch points.
  return /iPhone|iPad|iPod/.test(ua)
    || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function isInstalledApp(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches
    || nav.standalone === true;
}

export function pushSupported(): boolean {
  return 'serviceWorker' in navigator
    && 'PushManager' in window
    && 'Notification' in window;
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/-/g, '+').replace(/_/g, '/');
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
  const binary = window.atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  // Production registers /sw.js in main.tsx. In dev there is no
  // worker, so this rejects and Settings says not available here.
  return navigator.serviceWorker.ready;
}

export async function pushDeviceState(): Promise<PushDeviceState> {
  if (isIosDevice() && !isInstalledApp()) return 'ios-not-installed';
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    return sub ? 'subscribed' : 'ready';
  } catch {
    return 'unsupported';
  }
}

export interface PushActionResult {
  ok: boolean;
  /** Plain words safe to show as-is. */
  message: string;
  state: PushDeviceState;
}

/** Ask permission, subscribe this device, and save it to the
 * account. Every failure path says what happened and what to do
 * next, in plain words. */
export async function turnOnPushOnThisDevice(): Promise<PushActionResult> {
  if (isIosDevice() && !isInstalledApp()) {
    return {
      ok: false,
      state: 'ios-not-installed',
      message: 'On iPhone and iPad, notifications only work in the installed app. Tap Share, then Add to Home Screen, open Quest from the new icon, and turn notifications on there.',
    };
  }
  if (!pushSupported()) {
    return {
      ok: false,
      state: 'unsupported',
      message: 'This browser cannot do phone notifications. Reminder cards on Today still work. Try the installed app, or Chrome, Edge, or Firefox.',
    };
  }
  let config: { configured: boolean; publicKey: string };
  try {
    config = await api.fetchPushConfig();
  } catch {
    return {
      ok: false,
      state: await pushDeviceState(),
      message: 'The app could not reach the server, so notifications were not turned on. Check your connection and try again.',
    };
  }
  if (!config.configured || !config.publicKey) {
    return {
      ok: false,
      state: await pushDeviceState(),
      message: 'Phone notifications are not set up yet, so nothing was turned on. Reminder cards on Today still work, and Derek will say when this is ready.',
    };
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      state: permission === 'denied' ? 'denied' : 'ready',
      message: permission === 'denied'
        ? 'Notifications are blocked for Quest in your browser settings, so nothing was turned on. The steps to unblock them are right below.'
        : 'Notifications were not allowed, so nothing was turned on. Tap Turn on notifications when you are ready, then tap Allow.',
    };
  }
  try {
    const reg = await registration();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(config.publicKey) as BufferSource,
      });
    }
    await api.pushSubscribe(sub.toJSON());
    return {
      ok: true,
      state: 'subscribed',
      message: 'Notifications are on for this device. Send a test below to check they arrive.',
    };
  } catch (e) {
    return {
      ok: false,
      state: await pushDeviceState(),
      message: e instanceof Error && e.message
        ? e.message
        : 'Notifications could not be turned on. Nothing changed. Try again.',
    };
  }
}

/** Unsubscribe this device only, on the browser and the account.
 * Easy off is part of the deal: one tap, no confirm maze. */
export async function turnOffPushOnThisDevice(): Promise<PushActionResult> {
  try {
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe().catch(() => false);
      await api.pushUnsubscribe(endpoint).catch(() => undefined);
    }
    return {
      ok: true,
      state: 'ready',
      message: 'Notifications are off on this device. Reminder cards on Today still work. Turn them back on any time.',
    };
  } catch {
    return {
      ok: false,
      state: await pushDeviceState(),
      message: 'Notifications could not be turned off here. Try again, or turn them off in your browser settings for Quest.',
    };
  }
}

export async function sendTestPush(): Promise<PushActionResult> {
  try {
    const result = await api.pushTest();
    return {
      ok: true,
      state: await pushDeviceState(),
      message: `Test sent to ${result.sent} device${result.sent === 1 ? '' : 's'}. It should arrive in a few seconds. If nothing shows, check that notifications for Quest are allowed in your phone settings, then try again.`,
    };
  } catch (e) {
    return {
      ok: false,
      state: await pushDeviceState(),
      message: e instanceof Error && e.message
        ? e.message
        : 'The test could not be sent. Nothing changed. Try again.',
    };
  }
}

/** The client's own timezone, saved with notification settings so
 * timed reminders follow their clock. */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}
