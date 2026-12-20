import { useRef, useState } from 'react';
import * as api from '../lib/api';
import { PRICES, TRIAL_DAYS } from '../lib/data';
import { LOGO_CIRCLE } from '../lib/logo';

const DEREK_EMAIL = 'activelifepersonal@gmail.com';

type Mode = 'signup' | 'login' | 'forgot' | 'reset';

// Plain next step for every error, so no one is left staring at a
// message with nowhere to go.
function plainError(mode: Mode, raw: string): string {
  const msg = raw || 'Something went wrong.';
  if (/already exists/i.test(msg)) {
    return 'An account with that email already exists. Tap "I already have an account" above and sign in instead. If you forgot the password, tap "Forgot password" below.';
  }
  if (/not correct|invalid credentials/i.test(msg)) {
    return 'That email or password is not correct. Check the email spelling, tap "Show password" to check what you typed, and try again. Still stuck? Tap "Forgot password" below.';
  }
  if (/too many|rate limit|try again in|wait.*minute|locked/i.test(msg)) {
    return 'Too many tries in a row, so sign-in is paused for a bit. Wait a few minutes before trying again. Trying again right away can make the wait longer. If you are not sure of your password, tap "Forgot password" below instead of guessing.';
  }
  if (/at least 8|too short|password.*short/i.test(msg)) {
    return 'That password is too short. It needs at least 8 characters. Add a few more letters or numbers and try again.';
  }
  if (/reset link is not valid|reset.*expired/i.test(msg)) {
    return 'That reset code did not work. Codes work once and last 1 hour, so it may have expired or already been used. Email Derek for a new code, then enter the new code here.';
  }
  if (/could not reach|network/i.test(msg)) {
    return 'The app could not reach its server. Check your internet connection, wait a moment, and tap the button again. Nothing was saved yet.';
  }
  if (/not set up yet/i.test(msg)) {
    return 'The app server is not ready yet, so sign-in cannot finish right now. Wait a little and try again. If it keeps happening, email Derek.';
  }
  if (/request failed/i.test(msg)) {
    return 'Something went wrong on the app side. Wait a moment and try again. If it keeps happening, email Derek and tell him what you tapped.';
  }
  if (mode === 'reset') return `${msg} Check the code and your new password, then try again.`;
  return `${msg} Check what you typed and try again.`;
}

export default function Auth({ onAuth, largeText, onTextSize, initialEmail, initialMode }: {
  onAuth: (a: { email: string; displayName: string }) => void;
  largeText: boolean;
  onTextSize: (large: boolean) => void;
  // Session expiry routes back here in login mode with the email
  // already filled in, so the client only types their password.
  // App passes these; a brand-new visitor gets neither and lands
  // on sign-up as before.
  initialEmail?: string;
  initialMode?: 'signup' | 'login';
}) {
  const [mode, setMode] = useState<Mode>(initialMode || 'signup');
  const [email, setEmail] = useState(initialEmail || '');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Sign-up asks for the email back once before creating the account.
  // A typo here makes an account Derek cannot find and a password
  // reset that can never reach the client. Login only asks when the
  // app cannot reach its server, because then any password would
  // open a device-only copy instead of the real account.
  const [confirming, setConfirming] = useState(false);
  // State updates are async, so a fast double tap can fire submit
  // twice before the disabled button renders. The ref closes that gap.
  const busyRef = useRef(false);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const tokenRef = useRef<HTMLInputElement | null>(null);

  function switchMode(next: Mode) {
    if (busyRef.current) return;
    setMode(next);
    setShowPassword(false);
    setConfirming(false);
    setError('');
    setInfo('');
  }

  function fail(message: string, focus?: React.RefObject<HTMLInputElement | null>) {
    setError(message);
    focus?.current?.focus();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busyRef.current) return;
    setError('');
    setInfo('');
    const cleanEmail = email.trim().toLowerCase();
    const cleanToken = token.replace(/\s+/g, '');

    // Check the typing here first, in plain words. The browser's own
    // pop-up bubbles are easy to miss and do not say what to do next.
    if (mode !== 'reset') {
      if (!cleanEmail) {
        fail('Type your email address first, for example you@example.com.', emailRef);
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        fail('That email looks incomplete. It needs an @ and an ending like .com, for example you@example.com. Check for typos and try again.', emailRef);
        return;
      }
    }
    if (mode === 'reset' && !cleanToken) {
      fail('Type or paste the reset code Derek sent you. It is a long code with letters and numbers.', tokenRef);
      return;
    }
    if (mode !== 'forgot') {
      if (!password) {
        fail(mode === 'login' ? 'Type your password, then tap Sign in.' : 'Pick a password of at least 8 characters, then tap the button again.', passwordRef);
        return;
      }
      if (mode !== 'login' && password.length < 8) {
        fail(`Your password is ${password.length} character${password.length === 1 ? '' : 's'} long. It needs at least 8. Add a few more letters or numbers and try again.`, passwordRef);
        return;
      }
    }

    if (mode !== 'login' && mode !== 'forgot' && password !== password.trim()) {
      fail('Your new password starts or ends with a space. Spaces at the edge are hard to see and easy to miss next time you sign in. Remove the space at the start or end, then try again.', passwordRef);
      return;
    }
    if ((mode === 'signup' || (mode === 'login' && api.getMode() === 'local')) && !confirming) {
      setConfirming(true);
      return;
    }

    if (mode === 'forgot') {
      // No reset email is sent in beta, and the old "Request a reset
      // code" button created a code nobody could deliver, so people
      // waited for an email that never came. The honest next step is
      // emailing Derek, who makes a one-time code in Coach.
      const subject = encodeURIComponent('Active Life Quest reset code');
      const body = encodeURIComponent(`Hi Derek, I need a one-time reset code for my Active Life Quest account. My email is ${cleanEmail}.`);
      setInfo(`Your email app should open with a message to Derek ready to send. Tap Send in your email app. When Derek replies with a code, come back here and tap "I have a reset code". If no email app opened, email Derek yourself at ${DEREK_EMAIL} and ask for a one-time reset code.`);
      window.location.href = `mailto:${DEREK_EMAIL}?subject=${subject}&body=${body}`;
      return;
    }

    busyRef.current = true;
    setBusy(true);
    try {
      // Recheck the connection at submit time. A stale "local" answer
      // from a momentary outage must not quietly create a device-only
      // account when the server is actually reachable.
      const liveMode = await api.detectMode(true);
      if (liveMode === 'local') {
        // Local mode: no server yet. Create a local account on this device.
        if (mode === 'reset') {
          setInfo(`Password reset needs a connection, and the app cannot reach its server right now. Check your internet, then try the code again. If it still fails, email Derek at ${DEREK_EMAIL}.`);
          return;
        }
        onAuth({ email: cleanEmail, displayName: name.trim() || cleanEmail.split('@')[0] });
        return;
      }
      if (mode === 'signup') {
        const r = await api.signup(cleanEmail, password, name.trim() || cleanEmail.split('@')[0]);
        onAuth(r.user);
      } else if (mode === 'login') {
        const r = await api.login(cleanEmail, password);
        onAuth(r.user);
      } else {
        await api.resetPassword(cleanToken, password);
        setToken('');
        setMode('login');
        setInfo(cleanEmail
          ? 'Password updated. Your email and new password are filled in below. Tap Sign in.'
          : 'Password updated. Type your email below. Your new password is already filled in. Then tap Sign in.');
      }
    } catch (err) {
      setError(plainError(mode, err instanceof Error ? err.message : 'Something went wrong.'));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const localMode = api.getMode() === 'local';

  return (
    <div>
      <div className="banner banner-signin">
        <img className="signin-logo" src={LOGO_CIRCLE} alt="Active Life Personal Training by Derek logo" />
        <h1>Active Life Quest</h1>
        <p>Assessment first, then a plan built around you. A step-by-step fitness game that helps beginners move better and lose weight.</p>
      </div>

      {/* The form comes first. It used to sit below the prices, so a
          new client had to scroll past two cards to find where to
          start. Text size sits at the top of the form card so it can
          be picked before reading anything else. */}
      <div className="card">
        <p style={{ margin: '0 0 6px' }}><strong>Text size</strong></p>
        <div className="row" role="group" aria-label="Text size">
          <button
            type="button"
            onClick={() => onTextSize(false)}
            style={{ flex: '1 1 140px', ...(!largeText ? { background: '#124571', color: '#fff' } : {}) }}
            aria-pressed={!largeText}
          >
            {!largeText ? '✓ ' : ''}Standard text
          </button>
          <button
            type="button"
            onClick={() => onTextSize(true)}
            style={{ flex: '1 1 140px', fontSize: '1.15rem', ...(largeText ? { background: '#124571', color: '#fff' } : {}) }}
            aria-pressed={largeText}
          >
            {largeText ? '✓ ' : ''}Large text
          </button>
        </div>

        <h2 style={{ marginTop: 18 }}>{mode === 'signup' ? 'Create your account' : mode === 'login' ? 'Welcome back' : mode === 'forgot' ? 'Forgot your password?' : 'Set a new password'}</h2>

        {(mode === 'signup' || mode === 'login') && (
          <div className="row" role="group" aria-label="New or returning">
            <button
              type="button"
              disabled={busy}
              onClick={() => switchMode('signup')}
              aria-pressed={mode === 'signup'}
              style={{ flex: '1 1 160px', ...(mode === 'signup' ? { background: '#124571', color: '#fff' } : {}) }}
            >
              {mode === 'signup' ? '✓ ' : ''}I am new here
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => switchMode('login')}
              aria-pressed={mode === 'login'}
              style={{ flex: '1 1 160px', ...(mode === 'login' ? { background: '#124571', color: '#fff' } : {}) }}
            >
              {mode === 'login' ? '✓ ' : ''}I already have an account
            </button>
          </div>
        )}

        {localMode && mode !== 'forgot' && mode !== 'reset' && (
          <p className="notice">The app cannot reach its server right now, so your account and progress will save on this device only. They will not carry to another phone or computer. If you already have an account, check your internet connection and reload this page before signing in.</p>
        )}
        {error && <div className="error" role="alert">{error}</div>}
        {info && <div className="ok" role="status">{info}</div>}
        {(mode === 'forgot' || mode === 'reset') && (
          <p>No reset email is sent yet. Derek makes reset codes himself. {mode === 'forgot'
            ? 'Type your email below and tap the button. It opens an email to Derek asking for a one-time code.'
            : 'Type the code Derek sent you and pick a new password. Codes work once and last 1 hour.'}</p>
        )}
        <form onSubmit={submit} noValidate>
          {mode === 'signup' && (
            <>
              <label htmlFor="auth-name">Your first name (optional)</label>
              <input id="auth-name" value={name} onChange={(e) => { setName(e.target.value); setConfirming(false); }} autoComplete="given-name" maxLength={60} placeholder="So Derek knows what to call you" />
            </>
          )}
          {mode !== 'reset' && (
            <>
              <label htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                ref={emailRef}
                type="email"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={(e) => { setEmail(e.target.value); setConfirming(false); }}
                autoComplete="email"
                maxLength={254}
                placeholder="you@example.com"
              />
            </>
          )}
          {mode === 'reset' && (
            <>
              <label htmlFor="auth-token">Reset code from Derek</label>
              <input
                id="auth-token"
                ref={tokenRef}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                autoComplete="one-time-code"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={200}
                placeholder="Paste the long code here"
              />
              <p className="small muted">You do not need to type your email here. The code is tied to your account already.</p>
            </>
          )}
          {mode !== 'forgot' && (
            <>
              <label htmlFor="auth-pass">{mode === 'reset' ? 'New password (at least 8 characters)' : mode === 'signup' ? 'Pick a password (at least 8 characters)' : 'Password'}</label>
              <input
                id="auth-pass"
                ref={passwordRef}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => { setPassword(e.target.value); setConfirming(false); }}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                maxLength={200}
              />
              <div className="row" style={{ marginTop: 8 }}>
                <button type="button" aria-pressed={showPassword} onClick={() => setShowPassword((v) => !v)}>
                  {showPassword ? 'Hide password' : 'Show password'}
                </button>
                {mode !== 'login' && password.length > 0 && (
                  <span className="small muted">{password.length} of 8 characters{password.length >= 8 ? '. Long enough.' : '. Keep typing.'}</span>
                )}
              </div>
            </>
          )}
          {confirming && (mode === 'signup' || mode === 'login') && (
            <div className="notice" role="alert" style={{ marginTop: 14 }}>
              {mode === 'signup' ? (
                <p style={{ margin: '0 0 8px' }}><strong>Check your email before we create the account:</strong> {email.trim().toLowerCase()}. Derek uses this email for your account and for a password reset code if you ever need one. A typo here means he cannot reach you.{localMode ? ' The app also cannot reach its server right now, so this account would save on this device only and would not carry to another phone or computer.' : ''}</p>
              ) : (
                <p style={{ margin: '0 0 8px' }}><strong>The app cannot reach its server right now.</strong> Signing in would open a copy saved on this device only, not your online account, and it will not check your password against your real account. If you already have an account, check your internet connection and reload this page instead.</p>
              )}
              <div className="row">
                <button type="button" disabled={busy} onClick={() => { if (mode === 'signup') { setConfirming(false); emailRef.current?.focus(); } else { window.location.reload(); } }} style={{ flex: '1 1 180px' }}>
                  {mode === 'signup' ? 'Fix my email' : 'Wait and check my connection'}
                </button>
              </div>
              <p className="small muted" style={{ margin: '8px 0 0' }}>{mode === 'signup' ? 'Email looks right? Tap "Yes, create my account" below.' : 'Still want the device-only copy? Tap "Sign in on this device only" below.'}</p>
            </div>
          )}
          <div style={{ marginTop: 14 }}>
            <button className="primary" type="submit" disabled={busy} style={{ width: '100%', minHeight: 56 }}>
              {busy
                ? (mode === 'signup' ? 'Creating your account, please wait…' : mode === 'login' ? 'Signing you in, please wait…' : 'Setting your new password, please wait…')
                : confirming && mode === 'signup' ? 'Yes, create my account' : confirming && mode === 'login' ? 'Sign in on this device only' : mode === 'signup' ? 'Create my account' : mode === 'login' ? 'Sign in' : mode === 'forgot' ? 'Email Derek for a reset code' : 'Set my new password'}
            </button>
          </div>
        </form>
        <div className="row" style={{ marginTop: 12 }}>
          {mode === 'forgot' && (
            <button className="primary" disabled={busy} onClick={() => switchMode('reset')} style={{ flex: '1 1 200px' }}>I have a reset code</button>
          )}
          {(mode === 'signup' || mode === 'login') && (
            <button disabled={busy} onClick={() => switchMode('forgot')}>Forgot password</button>
          )}
          {(mode === 'forgot' || mode === 'reset') && (
            <button disabled={busy} onClick={() => switchMode('login')}>Back to sign in</button>
          )}
          {mode === 'reset' && (
            <button disabled={busy} onClick={() => switchMode('forgot')}>I need a new code</button>
          )}
        </div>
        <p className="small muted" style={{ marginTop: 12 }}>
          Stuck? Email Derek at <a href={`mailto:${DEREK_EMAIL}`}>{DEREK_EMAIL}</a> and tell him what screen you are on.
        </p>
      </div>

      <div className="card">
        <h2>Who Derek is</h2>
        <p>Derek Hoffman is a NASM Certified Personal Trainer (CPT), NASM Certified Nutrition Coach (CNC), and NASM Corrective Exercise Specialist (CES) in Centralia and Chehalis, WA. In plain words: a certified trainer and nutrition coach who checks how you move before building your plan. Active Life Quest is online coaching only.</p>
        <p className="small muted">Questions before you sign up? Email Derek at <a href={`mailto:${DEREK_EMAIL}`}>{DEREK_EMAIL}</a>.</p>
      </div>

      <div className="card gold-frame">
        <h2>Free to start, prices after the beta</h2>
        <p>The assessment and Week 1 are free. After that, you can start a {TRIAL_DAYS}-day trial. No card is taken for the trial, and nothing auto-charges when it ends. The trial runs {TRIAL_DAYS} days from the day you start it and cannot be paused, so the best time to start it is after Derek approves your assessment, not while you are still waiting for his review. The start button is on Today once your guardian is picked.</p>
        <p className="small muted">
          Have a code from Derek? Create your account first. Right after you sign up, the top of the first screen has a button that says "Have a code from Derek? Enter it here". Tap it and type your code there. You do not need to finish picking your guardian first. The same code box is also in Settings, under Your account.
        </p>
        {/* A list, not a 3-column table: at Large text the table notes
            squeezed into a narrow column on a phone. */}
        <div>
          {PRICES.map((p) => (
            <div key={p.label} style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <span>{p.label}{p.note ? <span className="muted"> ({p.note})</span> : null}</span>
              <strong>${p.price}</strong>
            </div>
          ))}
        </div>
        <p className="small muted" style={{ marginTop: 10 }}>The 3-, 6-, and 12-month prices are one payment for the whole stretch, not per month. These are the planned coaching prices. The app is still being tested (a beta), so no payment is taken in the app right now and no one is charged. Derek will tell you before any paid coaching starts.</p>
      </div>

      <div className="card">
        <h3>How it works</h3>
        <ol className="how-steps">
          <li>Create your account above.</li>
          <li>Pick your guardian look, or skip it and customize later in Gear. You will still pick your goal and equipment.</li>
          <li>Do the assessment. Plan on 30 to 45 minutes.</li>
          <li>Derek reviews every assessment himself before your workouts unlock.</li>
          <li>After Derek approves it, find your next step on Today and start your first workout. Week 1 is free, and that is the best time to start your {TRIAL_DAYS}-day trial if you want it.</li>
        </ol>
        <p className="small muted">Derek cannot fix, treat, diagnose, or cure pain. This app helps you move better with less discomfort. For sharp, new, worsening, or non-improving pain, see a doctor or physical therapist.</p>
      </div>
    </div>
  );
}
