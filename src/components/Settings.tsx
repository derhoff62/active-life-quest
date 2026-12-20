import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Ctx } from '../App';
import Faq from './Faq';
import Switch from './Switch';
import * as api from '../lib/api';
import {
  deviceTimeZone,
  isInstalledApp,
  isIosDevice,
  pushDeviceState,
  sendTestPush,
  turnOffPushOnThisDevice,
  turnOnPushOnThisDevice,
  type PushDeviceState,
} from '../lib/push';

const DEREK_EMAIL = 'activelifepersonal@gmail.com';

// One Settings screen (dummy-proof round 2). Text size used to sit in
// the footer, reduced motion and reminder contact sat inside the FAQ
// at the bottom of Today, reminder times sat in a different card on
// Today, and sign out and delete sat in the footer. A client who
// wanted any of them had to already know where it was. Everything
// lives here now, reached from the Settings button in the footer on
// every tab and from the Questions and settings card on Today. The
// bottom nav keeps its six tabs; Settings is a hidden tab like Coach.
// About, pricing, and the FAQ stay below the settings, reusing Faq
// with its old settings card removed, so nothing is duplicated.
export interface SettingsProps {
  ctx: Ctx;
  /** The email this account signs in with. */
  email: string;
  /** Plain plan line, same words as the banner (Free plan, trial, beta). */
  planStatus: string;
  /** Whether photo and video uploads can work right now, null while checking. */
  uploadsAvailable: boolean | null;
  /** Beta code card from App, shown here too so the code box is findable. */
  betaCard: ReactNode;
  /** True when changes are not saved to the account yet. */
  unsavedChanges: boolean;
  confirmSignOut: boolean;
  setConfirmSignOut: (v: boolean) => void;
  signingOut: boolean;
  onSignOut: () => void;
  confirmDelete: boolean;
  setConfirmDelete: (v: boolean) => void;
  deleting: boolean;
  onDeleteAccount: () => void;
  deleteMsg: string;
}

export default function Settings(props: SettingsProps) {
  const { ctx, email, planStatus, uploadsAvailable, betaCard } = props;
  const { doc, update, go, toast } = ctx;
  // Reminder contact is typed locally and saved when the field is
  // left, not on every keystroke with a toast each time. (Moved here
  // from Faq.tsx unchanged.)
  const [reminderEmail, setReminderEmail] = useState(doc.reminderEmail || '');
  const [reminderPhone, setReminderPhone] = useState(doc.reminderPhone || '');
  const [reminderMsg, setReminderMsg] = useState('');
  // If the saved contact changes somewhere else, follow it here
  // instead of showing a stale box that could overwrite it on blur.
  // A box being typed in (different from the last saved value) is
  // left alone.
  const lastSavedEmail = useRef(doc.reminderEmail || '');
  const lastSavedPhone = useRef(doc.reminderPhone || '');
  useEffect(() => {
    const saved = doc.reminderEmail || '';
    if (saved !== lastSavedEmail.current) {
      setReminderEmail((cur) => (cur === lastSavedEmail.current ? saved : cur));
      lastSavedEmail.current = saved;
    }
  }, [doc.reminderEmail]);
  useEffect(() => {
    const saved = doc.reminderPhone || '';
    if (saved !== lastSavedPhone.current) {
      setReminderPhone((cur) => (cur === lastSavedPhone.current ? saved : cur));
      lastSavedPhone.current = saved;
    }
  }, [doc.reminderPhone]);
  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reminderEmail.trim());
  const phoneDigits = reminderPhone.trim().replace(/\D/g, '').length;
  const phoneLooksValid = /^[+()\-.\s\d]+$/.test(reminderPhone.trim()) && phoneDigits >= 7 && phoneDigits <= 15;
  const saveReminderEmail = () => {
    const value = reminderEmail.trim();
    if (value && !emailLooksValid) {
      setReminderMsg('That email does not look complete. Check it. It should look like name@example.com. It was not saved.');
      return;
    }
    if (value === (doc.reminderEmail || '')) {
      setReminderMsg(value ? 'Reminder email saved.' : 'Reminder email is empty. Email reminders are off.');
      return;
    }
    lastSavedEmail.current = value;
    update((d) => { d.reminderEmail = value; if (!value) d.reminderEmailOk = false; });
    setReminderMsg(value ? 'Reminder email saved.' : 'Reminder email cleared. Email reminders are off.');
    toast('Reminder contact saved.');
  };
  const saveReminderPhone = () => {
    const value = reminderPhone.trim();
    const digits = value.replace(/\D/g, '').length;
    if (value && (!/^[+()\-.\s\d]+$/.test(value) || digits < 7 || digits > 15)) {
      setReminderMsg('That phone number does not look complete. Check it. It should look like 360-555-0123. It was not saved.');
      return;
    }
    if (value === (doc.reminderPhone || '')) {
      setReminderMsg(value ? 'Reminder phone saved.' : 'Reminder phone is empty. Text reminders are off.');
      return;
    }
    lastSavedPhone.current = value;
    update((d) => { d.reminderPhone = value; if (!value) d.reminderTextOk = false; });
    setReminderMsg(value ? 'Reminder phone saved.' : 'Reminder phone cleared. Text reminders are off.');
    toast('Reminder contact saved.');
  };

  // Self-serve password change (dummy-proof round 4). The server
  // checks the current password and rate-limits guesses, so this is
  // safe to offer signed in. Fields clear on success and are never
  // stored as drafts. Email change still runs through Derek: there
  // is no verification email yet, and an unverified email change
  // could lock the client out of their own account.
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwShow, setPwShow] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState('');
  const [pwError, setPwError] = useState('');
  // Phone notifications (Dec 20, 2026). State is per device: this
  // phone can be on while a tablet is off. The per-kind toggles
  // and quiet hours below save to the account and apply to every
  // subscribed device. No spam defaults: at most one workout, one
  // check-in, and one streak reminder a day, only at the times
  // picked above, never in quiet hours.
  const [pushState, setPushState] = useState<PushDeviceState | 'checking'>('checking');
  const [pushConfigured, setPushConfigured] = useState<boolean | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState('');
  const [pushError, setPushError] = useState('');
  useEffect(() => {
    let alive = true;
    void pushDeviceState().then((s) => { if (alive) setPushState(s); });
    void api.fetchPushConfig()
      .then((cfg) => { if (alive) setPushConfigured(cfg.configured); })
      .catch(() => { if (alive) setPushConfigured(null); });
    return () => { alive = false; };
  }, []);
  const runPushAction = async (action: () => Promise<{ ok: boolean; message: string; state: PushDeviceState }>) => {
    if (pushBusy) return;
    setPushBusy(true);
    setPushMsg('');
    setPushError('');
    try {
      const result = await action();
      setPushState(result.state);
      if (result.ok) {
        setPushMsg(result.message);
        // Save this device's timezone with the account so timed
        // reminders and quiet hours follow the client's clock.
        const tz = deviceTimeZone();
        if (tz && tz !== doc.timeZone) update((d) => { d.timeZone = tz; });
      } else {
        setPushError(result.message);
      }
    } finally {
      setPushBusy(false);
    }
  };

  const changePassword = async () => {
    if (pwBusy) return;
    setPwMsg('');
    setPwError('');
    if (!pwCurrent) { setPwError('Type your current password first.'); return; }
    if (pwNew.length < 8) { setPwError(`Your new password is ${pwNew.length} character${pwNew.length === 1 ? '' : 's'} long. It needs at least 8.`); return; }
    if (pwNew !== pwNew.trim()) { setPwError('Your new password starts or ends with a space. Remove the space at the start or end, then try again.'); return; }
    if (pwNew === pwCurrent) { setPwError('That is the same as your current password. Pick a different new password.'); return; }
    if (pwNew !== pwConfirm) { setPwError('The two new passwords do not match. Type the new password the same way in both boxes.'); return; }
    setPwBusy(true);
    try {
      await api.changePassword(pwCurrent, pwNew);
      setPwCurrent('');
      setPwNew('');
      setPwConfirm('');
      setPwShow(false);
      setPwMsg('Password changed. Use the new password next time you sign in. Other devices were signed out.');
      toast('Password changed.');
    } catch (e) {
      setPwError(e instanceof Error ? e.message : 'Your password could not be changed. It has not changed. Try again.');
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Settings</h2>
        <p className="small muted">Text size, reminders, privacy, and your account, all in one place. Your password is in Your account, right below. About Derek, pricing, beta terms, and common questions are further down this screen, below Sign out.</p>
        <div className="row">
          <button type="button" style={{ minHeight: 48 }} onClick={() => document.getElementById('settings-questions')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Common questions</button>
          <button type="button" style={{ minHeight: 48 }} onClick={() => document.getElementById('settings-pricing')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Pricing and the beta</button>
        </div>
      </div>

      <div className="card">
        <h3>Your account</h3>
        <p>
          Signed in as <strong>{email || doc.email || 'this device'}</strong>
          {doc.displayName ? <> ({doc.displayName})</> : null}
        </p>
        <p className="small muted">That email is the one you sign in with. Your plan: {planStatus}.</p>
        <h4>Change my password</h4>
        {ctx.serverMode ? (
          <>
            <p className="small muted">Type your current password and pick a new one. You stay signed in here, and other devices are signed out.</p>
            <label htmlFor="pw-current">Current password</label>
            <input id="pw-current" type={pwShow ? 'text' : 'password'} autoComplete="current-password" value={pwCurrent} onChange={(e) => setPwCurrent(e.target.value)} />
            <label htmlFor="pw-new">New password (at least 8 characters)</label>
            <input id="pw-new" type={pwShow ? 'text' : 'password'} autoComplete="new-password" value={pwNew} onChange={(e) => setPwNew(e.target.value)} />
            {pwNew.length > 0 && <p className="small muted" style={{ margin: '4px 0' }}>{pwNew.length} of 8 characters{pwNew.length >= 8 ? '. Long enough.' : '. Keep typing.'}</p>}
            <label htmlFor="pw-confirm">Type the new password again</label>
            <input id="pw-confirm" type={pwShow ? 'text' : 'password'} autoComplete="new-password" value={pwConfirm} onChange={(e) => setPwConfirm(e.target.value)} />
            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" className="primary" disabled={pwBusy} onClick={() => void changePassword()}>
                {pwBusy ? 'Changing...' : 'Change my password'}
              </button>
              <button type="button" aria-pressed={pwShow} onClick={() => setPwShow((v) => !v)}>
                {pwShow ? 'Hide passwords' : 'Show passwords'}
              </button>
            </div>
            {pwMsg && <p className="ok" role="status">{pwMsg}</p>}
            {pwError && <p className="error" role="alert">{pwError}</p>}
            <p className="small muted">Forgot your current password? Email Derek for a one-time reset code, then sign out on this screen, tap "Forgot password", then "I have a reset code". Codes work once and last 1 hour, so ask when you are ready to use it.</p>
          </>
        ) : (
          <p>The app cannot reach its server right now, so your password cannot be changed here. Check your connection and reload. If you forgot your password, email Derek for a one-time reset code, then sign out, tap "Forgot password", then "I have a reset code". Codes work once and last 1 hour.</p>
        )}
        <div className="row" style={{ marginBottom: 12 }}>
          <button onClick={() => { window.location.href = `mailto:${DEREK_EMAIL}?subject=${encodeURIComponent('Active Life Quest reset code')}&body=${encodeURIComponent(`Hi Derek, I need a one-time reset code for my Active Life Quest account. My email is ${email || doc.email || ''}.`)}`; }}>
            Email Derek for a reset code
          </button>
        </div>
        <p><strong>Account email.</strong> To change the email you sign in with, email Derek. He moves it for you, because the app cannot verify a new email yet and a typo could lock you out. Do not create a second account with the new email: your progress stays on this account and would not carry over.</p>
        {betaCard}
      </div>

      <div className="card">
        <h3>Reading and motion</h3>
        <p style={{ margin: '0 0 6px' }}><strong>Text size</strong></p>
        <div className="row" style={{ marginBottom: 12 }}>
          <button
            onClick={() => { if (doc.largeText) { update((d) => { d.largeText = false; }); toast('Text size set to Standard.'); } }}
            style={!doc.largeText ? { background: '#124571', color: '#fff' } : {}}
            aria-pressed={!doc.largeText}
          >
            {!doc.largeText ? '✓ ' : ''}Standard text
          </button>
          <button
            onClick={() => { if (!doc.largeText) { update((d) => { d.largeText = true; }); toast('Text size set to Large.'); } }}
            style={doc.largeText ? { background: '#124571', color: '#fff', fontSize: '1.15rem' } : { fontSize: '1.15rem' }}
            aria-pressed={doc.largeText}
          >
            {doc.largeText ? '✓ ' : ''}Large text
          </button>
        </div>
        <div className="switch-row">
          <span>
            <strong>Reduced motion</strong>
            <span className="switch-helper">Turns off the bobbing, glowing, and shimmer animations.</span>
          </span>
          <Switch
            checked={doc.reducedMotion}
            onChange={() => { update((d) => { d.reducedMotion = !d.reducedMotion; }); toast(doc.reducedMotion ? 'Reduced motion turned off.' : 'Reduced motion turned on.'); }}
            label="Reduced motion on or off"
            hint="Tap to turn reduced motion on or off"
          />
        </div>
      </div>

      <div className="card">
        <h3>Reminders</h3>
        <h4>Reminder times in the app</h4>
        <p className="small muted">Pick when you want a reminder card on Today, or turn a reminder off. Times save as you pick them. The card shows when you open the app after that time. If you turn phone notifications on below, these same times are when your phone buzzes.</p>
        <div className="grid2">
          {([
            ['workout', 'Workout reminder', '07:30'],
            ['checkin', 'Check-in reminder', '20:00'],
            ['streak', 'Streak reminder', '18:00'],
          ] as const).map(([key, label, fallback]) => {
            const value = doc.reminderTimes[key];
            const on = !!value;
            return (
              <div key={key}>
                <label htmlFor={`rt-${key}`}>{label}{on ? '' : ' (off)'}</label>
                <input
                  id={`rt-${key}`}
                  type="time"
                  value={value}
                  disabled={!on}
                  onChange={(e) => { const v = e.target.value; if (/^\d{2}:\d{2}$/.test(v)) update((d) => { d.reminderTimes[key] = v; }); }}
                />
                <div className="switch-row" style={{ marginTop: 6 }}>
                  <span className="small">{on ? `${label} on` : `${label} off. No card on Today.`}</span>
                  <Switch
                    checked={on}
                    onChange={() => {
                      update((d) => { d.reminderTimes[key] = on ? '' : fallback; });
                      toast(on ? `${label} off.` : `${label} on.`);
                    }}
                    label={`${label} on or off`}
                    hint={`Tap to turn the ${label.toLowerCase()} on or off`}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <h4>Email and phone for reminders</h4>
        <p>Email and phone for reminders if you forget to log in. We only use them to remind you, never to share them.</p>
        <label htmlFor="reminder-email">Email for reminders</label>
        <input id="reminder-email" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="email" maxLength={254} placeholder="e.g. name@example.com" value={reminderEmail} onChange={(e) => setReminderEmail(e.target.value)} onBlur={saveReminderEmail} />
        <div className="row" style={{ marginTop: 8 }}>
          <button type="button" onClick={saveReminderEmail}>Save reminder email</button>
        </div>
        <label htmlFor="reminder-phone">Phone for reminders</label>
        <input id="reminder-phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={30} placeholder="e.g. 360-555-0123" value={reminderPhone} onChange={(e) => setReminderPhone(e.target.value)} onBlur={saveReminderPhone} />
        <div className="row" style={{ marginTop: 8 }}>
          <button type="button" onClick={saveReminderPhone}>Save reminder phone</button>
        </div>
        <p className="small muted">Tap a Save button, or tap outside the box, to save. Nothing is saved while you are still typing.</p>
        {reminderMsg && <p className={reminderMsg.includes('not saved') ? 'error' : 'ok'} role={reminderMsg.includes('not saved') ? 'alert' : 'status'}>{reminderMsg}</p>}
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', margin: 0 }}>
          <input type="checkbox" checked={doc.reminderEmailOk === true} disabled={!emailLooksValid && doc.reminderEmailOk !== true} onChange={(e) => { saveReminderEmail(); update((d) => { d.reminderEmailOk = e.target.checked; }); toast(e.target.checked ? 'Email reminders on.' : 'Email reminders off.'); }} style={{ width: 'auto', minHeight: 0 }} />
          <span>Email me a reminder if I forget to log in or check in.</span>
        </label>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', margin: 0 }}>
          <input type="checkbox" checked={doc.reminderTextOk === true} disabled={!phoneLooksValid && doc.reminderTextOk !== true} onChange={(e) => { saveReminderPhone(); update((d) => { d.reminderTextOk = e.target.checked; }); toast(e.target.checked ? 'Text reminders on.' : 'Text reminders off.'); }} style={{ width: 'auto', minHeight: 0 }} />
          <span>Text me a reminder if I forget to log in or check in.</span>
        </label>
        {!emailLooksValid && doc.reminderEmailOk !== true && <p className="small muted">Add a complete email above to turn email reminders on.</p>}
        {!phoneLooksValid && doc.reminderTextOk !== true && <p className="small muted">{reminderPhone.trim() ? 'That phone number does not look complete yet. It should look like 360-555-0123. Finish it above to turn text reminders on.' : 'Add a phone number above to turn text reminders on.'}</p>}
        <p className="small muted">No email or text reminders are sent yet, so nothing will arrive by email or text for now. Derek will turn them on later. The reminder times above still put a card on Today. Your email and phone here are only for reminders, never shared.</p>
      </div>

      <div className="card">
        <h3>Phone notifications</h3>
        <p className="small muted">
          Optional. At most one workout, one check-in, and one streak reminder a day, at the times you picked above, never during quiet hours. Derek replies and assessment approvals can also buzz you. Turn any kind off below, or turn this device off with one tap. Reminder cards on Today work either way.
        </p>
        {pushConfigured === false && (
          <p className="small">Phone notifications are not set up yet, so there is nothing to turn on right now. Derek will say when this is ready. Reminder cards on Today still work.</p>
        )}
        {pushState === 'checking' && <p className="small muted">Checking this device...</p>}
        {pushState === 'ios-not-installed' && (
          <>
            <p><strong>On iPhone and iPad, notifications only work in the installed app.</strong> In a Safari tab they cannot work at all. To install:</p>
            <ol className="small" style={{ margin: '4px 0 8px', paddingLeft: 22 }}>
              <li>Tap the Share button at the bottom of Safari.</li>
              <li>Tap <strong>Add to Home Screen</strong>, then Add.</li>
              <li>Open Quest from the new Home Screen icon.</li>
              <li>Come back here in Settings and tap Turn on notifications.</li>
            </ol>
            <p className="small muted">You need iOS 16.4 or newer. Check under your phone Settings, General, Software Update.</p>
          </>
        )}
        {pushState === 'unsupported' && (
          <p className="small">This browser cannot do phone notifications. Reminder cards on Today still work. Try the installed app, or Chrome, Edge, or Firefox.</p>
        )}
        {pushState === 'denied' && (
          <>
            <p><strong>Notifications are blocked for Quest on this device.</strong> The browser will not ask again, so the Turn on button cannot fix it. To unblock:</p>
            {isIosDevice() ? (
              <ol className="small" style={{ margin: '4px 0 8px', paddingLeft: 22 }}>
                <li>Open your phone <strong>Settings</strong> app.</li>
                <li>Tap <strong>Notifications</strong>, then <strong>Quest</strong>.</li>
                <li>Turn on <strong>Allow Notifications</strong>.</li>
                <li>Come back here and tap Turn on notifications.</li>
              </ol>
            ) : (
              <ol className="small" style={{ margin: '4px 0 8px', paddingLeft: 22 }}>
                <li>Tap the lock or tune icon next to the web address.</li>
                <li>Find <strong>Notifications</strong> and set it to <strong>Allow</strong>.</li>
                <li>Reload Quest, come back here, and tap Turn on notifications.</li>
              </ol>
            )}
          </>
        )}
        {pushState === 'subscribed' && (
          <p className="ok" role="status">Notifications are on for this device{isInstalledApp() ? ' (installed app)' : ''}. Other devices have their own switch.</p>
        )}
        <div className="row" style={{ marginTop: 8 }}>
          {pushState !== 'subscribed' && pushState !== 'checking' && (
            <button
              type="button"
              className="primary"
              style={{ minHeight: 48 }}
              disabled={pushBusy || pushConfigured === false}
              onClick={() => void runPushAction(turnOnPushOnThisDevice)}
            >
              {pushBusy ? 'Working...' : 'Turn on notifications'}
            </button>
          )}
          {pushState === 'subscribed' && (
            <>
              <button
                type="button"
                className="primary"
                style={{ minHeight: 48 }}
                disabled={pushBusy}
                onClick={() => void runPushAction(sendTestPush)}
              >
                {pushBusy ? 'Sending...' : 'Send a test notification'}
              </button>
              <button
                type="button"
                style={{ minHeight: 48 }}
                disabled={pushBusy}
                onClick={() => void runPushAction(turnOffPushOnThisDevice)}
              >
                Turn off on this device
              </button>
            </>
          )}
        </div>
        {pushMsg && <p className="ok" role="status">{pushMsg}</p>}
        {pushError && <p className="error" role="alert">{pushError}</p>}

        <h4>What may buzz you</h4>
        <p className="small muted">These save to your account and apply to every device you turned on. Off means off everywhere.</p>
        {([
          ['workout', 'Workout reminder', 'At your workout time above, only on a training day you have not trained yet.'],
          ['checkin', 'Check-in reminder', 'At your check-in time above, only if you have not checked in.'],
          ['streak', 'Streak reminder', 'At your streak time above, only if nothing is logged yet that day.'],
          ['message', 'Derek replies', 'When Derek sends you a message in the thread.'],
          ['assessment', 'Assessment reviewed', 'When Derek approves or reviews your assessment.'],
        ] as const).map(([key, label, helper]) => (
          <div className="switch-row" key={key}>
            <span>
              <strong>{label}</strong>
              <span className="switch-helper">{helper}</span>
            </span>
            <Switch
              checked={doc.notificationPrefs[key]}
              onChange={() => {
                const turningOn = !doc.notificationPrefs[key];
                const tz = deviceTimeZone();
                update((d) => {
                  d.notificationPrefs[key] = turningOn;
                  if (tz) d.timeZone = tz;
                });
                toast(turningOn ? `${label} notifications on.` : `${label} notifications off.`);
              }}
              label={`${label} notifications on or off`}
              hint={`Tap to turn ${label.toLowerCase()} notifications on or off`}
            />
          </div>
        ))}

        <h4>Quiet hours</h4>
        <p className="small muted">
          Timed reminders never buzz during quiet hours{doc.timeZone ? ` (${doc.timeZone} time)` : ' (your phone time, saved when you change a switch above)'}. A direct reply from Derek or an assessment approval can still come through, because those are answers you are waiting for. Set both times the same to clear quiet hours.
        </p>
        <div className="grid2">
          {([
            ['start', 'Quiet from'],
            ['end', 'Quiet until'],
          ] as const).map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`quiet-${key}`}>{label}</label>
              <input
                id={`quiet-${key}`}
                type="time"
                value={doc.quietHours[key]}
                onChange={(e) => {
                  const v = e.target.value;
                  if (!/^\d{2}:\d{2}$/.test(v)) return;
                  const tz = deviceTimeZone();
                  update((d) => {
                    d.quietHours[key] = v;
                    if (tz) d.timeZone = tz;
                  });
                }}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>Privacy and sharing</h3>
        <div className="switch-row">
          <span>
            <strong>Derek may ask to share my progress or photos</strong>
            <span className="switch-helper">
              Off means no: Derek will not post your progress, photos, or videos anywhere. On only means he may ask. He still checks with you first, every time, before anything is posted. Saying no, or turning this off later, never affects your coaching.
            </span>
          </span>
          <Switch
            checked={doc.socialPermission === true}
            onChange={() => {
              const turningOn = doc.socialPermission !== true;
              update((d) => { d.socialPermission = turningOn; });
              toast(turningOn
                ? 'Sharing permission on. Derek may ask, and he will check with you first every time.'
                : 'Sharing permission off. Derek will not post your progress, photos, or videos.');
            }}
            label="Derek may ask to share my progress or photos, on or off"
            hint="Tap to turn sharing permission on or off"
          />
        </div>
        {uploadsAvailable === null && (
          <p className="small muted">Checking whether photo and video uploads are available right now. If Derek needs assessment videos from you, email is always an option, and filming is always optional.</p>
        )}
        {uploadsAvailable === false && (
          <p className="small muted">Photo and video uploads are not available in the app right now, so there is no upload button to tap. If Derek needs assessment videos from you, he will tell you another way to send them.</p>
        )}
        {uploadsAvailable === true && (
          <p className="small muted">Photos and videos you upload in the app are for Derek to review your form. Posting a photo or video on social media is separate, and Derek will not post yours unless you give separate permission for that.</p>
        )}
      </div>

      <div className="card">
        <h3>More controls</h3>
        {doc.guardianPicked ? (
          <>
            <p className="small muted">A few picks live on the screen where you use them. These buttons take you straight to each one.</p>
            <div className="row">
              <button onClick={() => go('today', undefined, 'today-checkin')}>How I check in with Derek</button>
              <button onClick={() => go('today', undefined, 'today-goal')}>My goal</button>
              <button onClick={() => go('today', undefined, 'today-messages')}>Messages with Derek</button>
              <button onClick={() => go('train', undefined, 'assessment-retests')}>Assessment, equipment, and retests</button>
              <button onClick={() => go('gear')}>Guardian look and gear</button>
              <button onClick={() => go('progress', undefined, 'community')}>Community board</button>
              <button onClick={() => go('health', 'sleep')}>Sleep logging</button>
              <button onClick={() => go('health', 'food')}>Food logging</button>
            </div>
          </>
        ) : (
          <p className="small muted">Finish picking your guardian first. After that, buttons here take you to your goal, check-in picks, guardian look, and the community board.</p>
        )}
        <p style={{ marginTop: 12 }}>
          Stuck, or something looks wrong?{' '}
          {doc.guardianPicked ? (
            <button onClick={() => go('today', undefined, 'today-messages')}>Message Derek</button>
          ) : (
            <button onClick={() => { window.location.href = `mailto:${DEREK_EMAIL}?subject=${encodeURIComponent('Active Life Quest help')}`; }}>Email Derek</button>
          )}
        </p>
      </div>

      {/* Sign out sits before the long About and questions section,
          so nobody scrolls past pricing and privacy to find it.
          Delete stays at the very bottom, out of the way. */}
      <div className="card">
        <h3>Sign out</h3>
        <div className="row">
          {!props.confirmSignOut ? (
            <button onClick={() => props.setConfirmSignOut(true)}>Sign out</button>
          ) : (
            <span>
              {props.unsavedChanges
                ? 'Sign out? You have changes that are not saved to your account yet, and signing out will leave them behind on this device. '
                : 'Sign out? Your saved progress stays on your account, and you can sign back in with the same email and password. '}
              <button className="primary" disabled={props.signingOut} onClick={props.onSignOut}>
                {props.signingOut ? 'Signing out...' : 'Yes, sign out'}
              </button>{' '}
              <button disabled={props.signingOut} onClick={() => props.setConfirmSignOut(false)}>Cancel, stay signed in</button>
            </span>
          )}
        </div>
      </div>

      <Faq ctx={ctx} />

      <div className="card">
        <h3>Delete my account</h3>
        <div className="row">
          {!props.confirmDelete ? (
            <button onClick={() => props.setConfirmDelete(true)}>Delete my account</button>
          ) : (
            <span>
              Delete your account and all your progress? This cannot be undone.{' '}
              <button disabled={props.deleting} onClick={props.onDeleteAccount}>
                {props.deleting ? 'Deleting...' : 'Yes, delete everything'}
              </button>{' '}
              <button className="primary" disabled={props.deleting} onClick={() => props.setConfirmDelete(false)}>Cancel, keep my account</button>
            </span>
          )}
        </div>
        {props.deleteMsg && <p className="error" role="alert">{props.deleteMsg}</p>}
      </div>
    </div>
  );
}
