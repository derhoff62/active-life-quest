import { useState } from 'react';
import * as api from '../lib/api';
import { PRICES, TRIAL_DAYS } from '../lib/data';
import { LOGO_CIRCLE } from '../lib/logo';

export default function Auth({ onAuth, largeText, onTextSize }: {
  onAuth: (a: { email: string; displayName: string }) => void;
  largeText: boolean;
  onTextSize: (large: boolean) => void;
}) {
  const [mode, setMode] = useState<'signup' | 'login' | 'forgot' | 'reset'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (api.getMode() === 'local') {
        // Local mode: no server yet. Create a local account on this device.
        if (mode === 'forgot' || mode === 'reset') {
          setInfo(mode === 'forgot'
            ? 'Password reset needs a connection. Email Derek at activelifepersonal@gmail.com for a one-time reset code, then tap "I have a reset code" below and enter it.'
            : 'Password reset needs a connection. Email Derek at activelifepersonal@gmail.com for a one-time reset code and enter it here once you are back online.');
          return;
        }
        if (!email.includes('@') || password.length < 8) {
          setError('Use a real email address and a password of at least 8 characters.');
          return;
        }
        onAuth({ email: email.trim().toLowerCase(), displayName: name.trim() || email.split('@')[0] });
        return;
      }
      if (mode === 'signup') {
        const r = await api.signup(email.trim().toLowerCase(), password, name.trim() || email.split('@')[0]);
        onAuth(r.user);
      } else if (mode === 'login') {
        const r = await api.login(email.trim().toLowerCase(), password);
        onAuth(r.user);
      } else if (mode === 'forgot') {
        await api.forgotPassword(email.trim().toLowerCase());
        setInfo('No reset email is sent in beta yet. Email Derek at activelifepersonal@gmail.com for a one-time reset code. Then tap "I have a reset code" below and enter the code.');
      } else {
        await api.resetPassword(token.trim(), password);
        setInfo('Password updated. Sign in with your new password.');
        setMode('login');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="banner banner-signin">
        <img className="signin-logo" src={LOGO_CIRCLE} alt="Active Life Personal Training by Derek logo" />
        <h1>Active Life Quest</h1>
        <p>Assessment first, then a plan built around you. Gamified weight loss and corrective movement for beginners.</p>
      </div>

      <div className="card">
        <h2>Who Derek is</h2>
        <p>Derek Hoffman is a NASM Certified Personal Trainer (CPT), NASM Certified Nutrition Coach (CNC), and NASM Corrective Exercise Specialist (CES) in Centralia and Chehalis, WA. Active Life Quest is online coaching only.</p>
        <p className="small muted">Questions before you sign up? Email Derek at activelifepersonal@gmail.com.</p>
        <p style={{ margin: '10px 0 6px' }}><strong>Text size</strong></p>
        <div className="row">
          <button
            type="button"
            onClick={() => onTextSize(false)}
            style={!largeText ? { background: '#124571', color: '#fff' } : {}}
            aria-pressed={!largeText}
          >
            Standard
          </button>
          <button
            type="button"
            onClick={() => onTextSize(true)}
            style={largeText ? { background: '#124571', color: '#fff', fontSize: '1.15rem' } : { fontSize: '1.15rem' }}
            aria-pressed={largeText}
          >
            Large
          </button>
        </div>
      </div>

      <div className="card gold-frame">
        <h2>Free plan</h2>
        <p>The assessment and Week 1 are free. After that, you can start a {TRIAL_DAYS}-day trial. No card is taken for the trial, and nothing auto-charges when it ends.</p>
        <p className="small muted">
          Have a code from Derek? Enter it here after you sign up.
        </p>
        <table>
          <tbody>
            {PRICES.map((p) => (
              <tr key={p.label}>
                <td>{p.label}</td>
                <td>${p.price}</td>
                <td className="muted">{p.note || ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted">These are the planned coaching prices. This is a beta: no payment is taken in the app right now, and no one is charged in beta. Derek will tell you before any paid coaching starts.</p>
      </div>

      <div className="card">
        <h2>{mode === 'signup' ? 'Create your account' : mode === 'login' ? 'Welcome back' : mode === 'forgot' ? 'Reset your password' : 'Set a new password'}</h2>
        {api.getMode() === 'local' && (
          <p className="small muted">
            This copy is running in local mode (no database connected). Your account and progress save on this device only, so they will not carry to another device.
          </p>
        )}
        {error && <div className="error">{error}</div>}
        {info && <div className="ok">{info}</div>}
        {(mode === 'forgot' || mode === 'reset') && (
          <p className="small muted">No reset email is sent in beta yet. Email Derek at activelifepersonal@gmail.com for a one-time reset code{mode === 'forgot' ? ', then tap "I have a reset code" below and enter it' : ' and enter it here'}.</p>
        )}
        <form onSubmit={submit}>
          {mode === 'signup' && (
            <>
              <label htmlFor="auth-name">Your first name</label>
              <input id="auth-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />
            </>
          )}
          <label htmlFor="auth-email">Email</label>
          <input id="auth-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          {mode === 'reset' && (
            <>
              <label htmlFor="auth-token">Reset code</label>
              <input id="auth-token" value={token} onChange={(e) => setToken(e.target.value)} required />
            </>
          )}
          {mode !== 'forgot' && (
            <>
              <label htmlFor="auth-pass">Password (at least 8 characters)</label>
              <input id="auth-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            </>
          )}
          <div style={{ marginTop: 14 }}>
            <button className="primary" type="submit" disabled={busy} style={{ width: '100%' }}>
              {busy ? (mode === 'signup' ? 'Creating your account…' : mode === 'login' ? 'Signing you in…' : mode === 'forgot' ? 'Requesting a reset code…' : 'Setting your new password…') : mode === 'signup' ? 'Create account' : mode === 'login' ? 'Sign in' : mode === 'forgot' ? 'Request a reset code' : 'Set new password'}
            </button>
          </div>
        </form>
        <div className="row" style={{ marginTop: 12 }}>
          {mode !== 'signup' && <button onClick={() => setMode('signup')}>Create an account</button>}
          {mode !== 'login' && <button onClick={() => setMode('login')}>Sign in</button>}
          {mode !== 'forgot' && mode !== 'reset' && <button onClick={() => setMode('forgot')}>Forgot password</button>}
          {mode === 'forgot' && <button onClick={() => setMode('reset')}>I have a reset code</button>}
        </div>
      </div>

      <div className="card">
        <h3>How it works</h3>
        <ol className="how-steps">
          <li>Create your account.</li>
          <li>Pick your guardian look, or skip it and customize later in Gear. You will still pick your goal and equipment.</li>
          <li>Do the assessment. Plan on 30 to 45 minutes.</li>
          <li>Derek reviews every assessment himself before your workouts unlock.</li>
          <li>After Derek approves it, find your next step on Today and start your first workout.</li>
        </ol>
        <p className="small muted">Derek cannot fix, treat, diagnose, or cure pain. This app helps you move better with less discomfort. For sharp, new, worsening, or non-improving pain, see a doctor or physical therapist.</p>
      </div>
    </div>
  );
}
