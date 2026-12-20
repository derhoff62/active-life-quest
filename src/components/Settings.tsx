import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Ctx } from '../App';
import Faq from './Faq';
import Switch from './Switch';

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
  const saveReminderEmail = () => {
    const value = reminderEmail.trim();
    if (value && !emailLooksValid) {
      setReminderMsg('That email does not look complete. Check it, like name@example.com. It was not saved.');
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
      setReminderMsg('That phone number does not look complete. Check it, like 360-555-0123. It was not saved.');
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

  return (
    <div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Settings</h2>
        <p className="small muted">Text size, reminders, privacy, and your account, all in one place. About Derek, pricing, and common questions are below the settings on this screen.</p>
      </div>

      <div className="card">
        <h3>Your account</h3>
        <p>
          Signed in as <strong>{email || doc.email || 'this device'}</strong>
          {doc.displayName ? <> ({doc.displayName})</> : null}
        </p>
        <p className="small muted">That email is the one you sign in with. Your plan: {planStatus}.</p>
        <p><strong>Password and email.</strong> There is no change-password button in the app yet. To change your password, email Derek for a one-time reset code, then sign out on this screen, tap "Forgot password", then "I have a reset code". Codes work once and last 1 hour, so ask when you are ready to use it. To change your account email, email Derek. Do not create a second account with the new email: your progress stays on this account and would not carry over.</p>
        <div className="row" style={{ marginBottom: 12 }}>
          <button onClick={() => { window.location.href = `mailto:${DEREK_EMAIL}?subject=${encodeURIComponent('Active Life Quest reset code')}&body=${encodeURIComponent(`Hi Derek, I need a one-time reset code for my Active Life Quest account. My email is ${email || doc.email || ''}.`)}`; }}>
            Email Derek for a reset code
          </button>
        </div>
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
        <p className="small muted">Pick when you want a reminder card on Today. Times save as you pick them. In-app reminders only, no phone notifications yet, so the card shows when you open the app after that time.</p>
        <div className="grid2">
          <div>
            <label htmlFor="rt-workout">Workout reminder</label>
            <input id="rt-workout" type="time" value={doc.reminderTimes.workout} onChange={(e) => { const v = e.target.value; if (/^\d{2}:\d{2}$/.test(v)) update((d) => { d.reminderTimes.workout = v; }); }} />
          </div>
          <div>
            <label htmlFor="rt-checkin">Check-in reminder</label>
            <input id="rt-checkin" type="time" value={doc.reminderTimes.checkin} onChange={(e) => { const v = e.target.value; if (/^\d{2}:\d{2}$/.test(v)) update((d) => { d.reminderTimes.checkin = v; }); }} />
          </div>
          <div>
            <label htmlFor="rt-streak">Streak reminder</label>
            <input id="rt-streak" type="time" value={doc.reminderTimes.streak} onChange={(e) => { const v = e.target.value; if (/^\d{2}:\d{2}$/.test(v)) update((d) => { d.reminderTimes.streak = v; }); }} />
          </div>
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
        {reminderMsg && <p className={reminderMsg.includes('not saved') ? 'error' : 'ok'} role="status">{reminderMsg}</p>}
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', margin: 0 }}>
          <input type="checkbox" checked={doc.reminderEmailOk === true} disabled={!emailLooksValid && doc.reminderEmailOk !== true} onChange={(e) => { saveReminderEmail(); update((d) => { d.reminderEmailOk = e.target.checked; }); toast(e.target.checked ? 'Email reminders on.' : 'Email reminders off.'); }} style={{ width: 'auto', minHeight: 0 }} />
          <span>Email me a reminder if I forget to log in or check in.</span>
        </label>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', margin: 0 }}>
          <input type="checkbox" checked={doc.reminderTextOk === true} disabled={!reminderPhone.trim() && doc.reminderTextOk !== true} onChange={(e) => { saveReminderPhone(); update((d) => { d.reminderTextOk = e.target.checked; }); toast(e.target.checked ? 'Text reminders on.' : 'Text reminders off.'); }} style={{ width: 'auto', minHeight: 0 }} />
          <span>Text me a reminder if I forget to log in or check in.</span>
        </label>
        {!emailLooksValid && doc.reminderEmailOk !== true && <p className="small muted">Add a complete email above to turn email reminders on.</p>}
        {!reminderPhone.trim() && doc.reminderTextOk !== true && <p className="small muted">Add a phone number above to turn text reminders on.</p>}
        <p className="small muted">No email or text reminders are sent yet, so nothing will arrive by email or text for now. Derek will turn them on later. The reminder times above still put a card on Today. Your email and phone here are only for reminders, never shared.</p>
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
