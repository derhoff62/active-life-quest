// Optional combat sound + haptics (Derek, Dec 20, 2026). Both are
// OFF until the client turns them on in Combat, both are free
// (WebAudio oscillator + navigator.vibrate, no files, no paid
// service), and both fail silently where the phone does not support
// them. iPhone Safari has no web vibration, so haptics simply do
// nothing there; sound needs the cast tap itself to unlock audio,
// which is exactly when this runs.

export type CombatCue = 'cast' | 'crit' | 'block' | 'victory';

let audioCtx: AudioContext | null = null;

function tone(freq: number, startIn: number, length: number, gainPeak: number) {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime + startIn;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + length + 0.05);
}

/** Soft two-note cues, never a buzzer. Victory is a small rising
 * three-note line; block is one low steady note. */
export function playCombatCue(cue: CombatCue, soundOn: boolean, hapticsOn: boolean) {
  if (hapticsOn && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(cue === 'victory' ? [40, 60, 40, 60, 90] : cue === 'crit' ? [30, 40, 60] : 35);
    } catch {
      // Vibration blocked by the browser: stay silent, never throw.
    }
  }
  if (!soundOn || typeof window === 'undefined') return;
  try {
    const AC = window.AudioContext
      || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    if (cue === 'cast') { tone(520, 0, 0.16, 0.06); tone(780, 0.07, 0.18, 0.05); }
    if (cue === 'crit') { tone(660, 0, 0.14, 0.07); tone(990, 0.06, 0.2, 0.07); }
    if (cue === 'block') { tone(240, 0, 0.22, 0.07); }
    if (cue === 'victory') { tone(523, 0, 0.2, 0.06); tone(659, 0.12, 0.2, 0.06); tone(784, 0.24, 0.32, 0.07); }
  } catch {
    // Audio blocked or unavailable: combat still works silently.
  }
}
