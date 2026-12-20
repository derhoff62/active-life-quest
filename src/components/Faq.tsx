import { useState } from 'react';
import type { Ctx } from '../App';
import { FAQS } from '../lib/data';
import { trialEndsAt } from '../lib/store';
import Switch from './Switch';

// Identity, pricing, trial, beta terms, and privacy live here in plain
// words (Dec 18, 2026 audit items 14, 15, 19). Prices match Derek's
// online coaching offer. No card is taken in the app and nothing
// auto-charges: payment is set up with Derek directly, outside the
// beta, only if the client chooses a paid plan.
const LOCAL_FAQS = [
  {
    q: 'Who is Derek?',
    a: 'Derek Hoffman, a NASM certified personal trainer, certified nutrition coach, and corrective exercise specialist in Centralia and Chehalis, Washington. Active Life Personal Training by Derek is online coaching only. There is no in-person location for this app. Questions: activelifepersonal@gmail.com.',
  },
  {
    q: 'What does coaching cost after the beta?',
    a: 'Online coaching is $150 a month, $420 for 3 months, $810 for 6 months, or $1,530 for 12 months. Two people in one household are $135 a month each. The beta is free. Nothing is charged in the app, no card is taken here, and nothing auto-charges. If you move to a paid plan, Derek sets that up with you directly first.',
  },
  {
    q: 'How does the 14-day trial work?',
    a: 'The trial runs 14 days from the day it starts, and your trial end date is shown below. No card is taken to start it and nothing auto-charges when it ends. When the trial ends, full access pauses until you either enter a beta code from Derek or set up a paid plan with him.',
  },
  {
    q: 'What are the beta terms, in plain words?',
    a: 'The beta is free while it runs. Derek may end the beta, or turn it into a paid plan, and free beta access does not promise free access after the beta. Feedback is part of the deal: tell Derek what breaks, what confuses you, and what helps. Your progress, badges, and gear may not carry over if the app changes or restarts after the beta. Derek cannot fix, treat, diagnose, or cure pain, and this app is general coaching education, not medical care.',
  },
  {
    q: 'What does Derek see, and what stays private?',
    a: 'Derek sees what you log for coaching: your assessment answers, health screen answers, workouts, check-ins, messages, and any photo or video you send him. Progress photos and videos are private between you and Derek. Posting one anywhere else takes your separate permission first, and saying no never affects your coaching. The community board is the one public place, and only if you turn it on: your guardian name is public there, so do not use your real name as your guardian name if you want to stay anonymous. Your real name, email, weight, measurements, and photos are never on that board.',
  },
  {
    q: 'Can I upload photos or videos in the app?',
    a: 'Only when Derek says photo and video storage is turned on. Until then, the app does not offer an upload button that would fail. Assessment videos go by email to activelifepersonal@gmail.com if you choose to film, and filming is always optional. To have an emailed video or a photo deleted, ask Derek and he will delete it.',
  },
];

export default function Faq({ ctx }: { ctx: Ctx }) {
  const { doc, update, toast } = ctx;
  const [open, setOpen] = useState<string | null>(null);
  // Reminder contact is typed locally and saved when the field is
  // left, not on every keystroke with a toast each time.
  const [reminderEmail, setReminderEmail] = useState(doc.reminderEmail || '');
  const [reminderPhone, setReminderPhone] = useState(doc.reminderPhone || '');
  const [reminderMsg, setReminderMsg] = useState('');
  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reminderEmail.trim());
  const saveReminderEmail = () => {
    const value = reminderEmail.trim();
    if (value && !emailLooksValid) {
      setReminderMsg('That email does not look complete. Check it, like name@example.com. It was not saved.');
      return;
    }
    if (value === (doc.reminderEmail || '')) return;
    update((d) => { d.reminderEmail = value; if (!value) d.reminderEmailOk = false; });
    setReminderMsg(value ? 'Reminder email saved.' : 'Reminder email cleared. Email reminders are off.');
    toast('Reminder contact saved.');
  };
  const saveReminderPhone = () => {
    const value = reminderPhone.trim();
    if (value && value.replace(/\D/g, '').length < 7) {
      setReminderMsg('That phone number looks too short. Check it. It was not saved.');
      return;
    }
    if (value === (doc.reminderPhone || '')) return;
    update((d) => { d.reminderPhone = value; if (!value) d.reminderTextOk = false; });
    setReminderMsg(value ? 'Reminder phone saved.' : 'Reminder phone cleared. Text reminders are off.');
    toast('Reminder contact saved.');
  };
  const trialEnd = trialEndsAt(doc);
  const trialEndDate = trialEnd ? new Date(trialEnd) : null;
  const trialActive = trialEndDate !== null && trialEndDate.getTime() > Date.now();
  return (
    <div>
      <div className="card">
        <h2>About Derek, pricing, and the beta</h2>
        <p>
          <strong>Derek Hoffman</strong>, NASM certified personal trainer, certified nutrition coach, and corrective exercise specialist, in Centralia and Chehalis, Washington. Active Life Personal Training by Derek is online coaching only, with no in-person location for this app. Questions: <a href="mailto:activelifepersonal@gmail.com">activelifepersonal@gmail.com</a>.
        </p>
        <p>
          <strong>Price after the beta:</strong> $150 a month, $420 for 3 months, $810 for 6 months, or $1,530 for 12 months. Two people in one household are $135 a month each.
        </p>
        {doc.betaRedeemed ? (
          <p><strong>Your access:</strong> beta access, free while the beta runs. No card was taken and nothing auto-charges. Derek may end the beta or turn it into a paid plan, and your progress may not carry over if the app changes or restarts after the beta.</p>
        ) : trialActive && trialEndDate ? (
          <p><strong>Your trial:</strong> 14 days free, ending {trialEndDate.toLocaleDateString()}. No card was taken and nothing auto-charges when it ends. After that date, full access pauses until you enter a beta code from Derek or set up a paid plan with him.</p>
        ) : trialEndDate ? (
          <p><strong>Your trial ended {trialEndDate.toLocaleDateString()}.</strong> Nothing was charged, because no card was taken and nothing auto-charges. Full access stays paused until you enter a beta code from Derek or set up a paid plan with him.</p>
        ) : (
          <p><strong>Trial and beta:</strong> the trial is 14 days free, with the end date shown here once it starts. No card is taken and nothing auto-charges. Beta access from Derek is free while the beta runs.</p>
        )}
      </div>
      <div className="card">
        <h3>Beta terms and privacy, one page</h3>
        <p><strong>Free during the beta.</strong> Derek may end the beta, or turn it into a paid plan. Free beta access does not promise free access after the beta, and nothing auto-charges: a paid plan only starts if you agree to one with Derek directly.</p>
        <p><strong>Feedback is part of the deal.</strong> Tell Derek what breaks, what confuses you, and what helps. That is how the app gets better before anyone pays for it.</p>
        <p><strong>Progress may not carry over.</strong> If the app changes or restarts after the beta, your progress, badges, and gear may not carry over.</p>
        <p><strong>What Derek sees.</strong> What you log for coaching: assessment and health screen answers, workouts, check-ins, messages, and any photo or video you send him. He uses it to coach you, and does not sell it.</p>
        <p><strong>Photos and videos stay private.</strong> Only you and Derek see a photo or video you send him. Posting one anywhere else takes your separate permission first. To have one deleted, ask Derek. Filming is always optional.</p>
        <p><strong>The board is the one public place.</strong> It is off unless you turn it on. Your guardian name is public there, so do not use your real name as your guardian name if you want to stay anonymous. Your real name, email, weight, measurements, and photos are never on the board.</p>
        <p><strong>Scope.</strong> Derek cannot fix, treat, diagnose, or cure pain. This is general coaching education, not medical care. For pain or a health condition, see your doctor or physical therapist, and tell Derek so he can adjust your plan.</p>
        <p><strong>Deleting your information.</strong> Ask Derek at <a href="mailto:activelifepersonal@gmail.com">activelifepersonal@gmail.com</a> and he will delete your account information, plus any photo or video you emailed him. Deleting your whole account yourself is at the bottom of the app, under Delete my account. It asks you to confirm first, because it cannot be undone.</p>
      </div>
      <div className="card">
        <h2>Frequently asked questions</h2>
        <p className="small muted">Tap a question to open its answer. Tap it again to close it.</p>
        {[...LOCAL_FAQS, ...FAQS].map((f, i) => (
          <div key={i} style={{ borderTop: '1px solid #d7e3ee', padding: '10px 0' }}>
            <button
              style={{ width: '100%', textAlign: 'left', border: 'none', background: 'none', padding: '12px 0', minHeight: 48, color: '#124571', fontWeight: 700, overflowWrap: 'anywhere' }}
              onClick={() => setOpen(open === f.q ? null : f.q)}
              aria-expanded={open === f.q}
            >
              {open === f.q ? 'Close: ' : 'Open: '}{f.q}
            </button>
            {open === f.q && <p style={{ marginTop: 6 }}>{f.a}</p>}
          </div>
        ))}
      </div>
      <div className="card">
        <h3>Settings</h3>
        <p style={{ margin: '0 0 6px' }}><strong>Text size</strong></p>
        <div className="row" style={{ marginBottom: 12 }}>
          <button
            onClick={() => { if (doc.largeText) { update((d) => { d.largeText = false; }); toast('Text size set to Standard.'); } }}
            style={!doc.largeText ? { background: '#124571', color: '#fff' } : {}}
            aria-pressed={!doc.largeText}
          >
            Standard{!doc.largeText ? ' (current)' : ''}
          </button>
          <button
            onClick={() => { if (!doc.largeText) { update((d) => { d.largeText = true; }); toast('Text size set to Large.'); } }}
            style={doc.largeText ? { background: '#124571', color: '#fff', fontSize: '1.15rem' } : { fontSize: '1.15rem' }}
            aria-pressed={doc.largeText}
          >
            Large{doc.largeText ? ' (current)' : ''}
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
        <h4>Reminders</h4>
        <p>Email and phone for reminders if you forget to log in. We only use them to remind you, never to share them.</p>
        <label htmlFor="reminder-email">Email for reminders</label>
        <input id="reminder-email" type="email" autoComplete="email" placeholder="e.g. name@example.com" value={reminderEmail} onChange={(e) => setReminderEmail(e.target.value)} onBlur={saveReminderEmail} />
        <label htmlFor="reminder-phone">Phone for reminders</label>
        <input id="reminder-phone" type="tel" autoComplete="tel" placeholder="e.g. 360-555-0123" value={reminderPhone} onChange={(e) => setReminderPhone(e.target.value)} onBlur={saveReminderPhone} />
        <p className="small muted">Tap outside the box to save. Nothing is saved while you are still typing.</p>
        {reminderMsg && <p className={reminderMsg.includes('not saved') ? 'error' : 'ok'}>{reminderMsg}</p>}
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', margin: 0 }}>
          <input type="checkbox" checked={doc.reminderEmailOk === true} disabled={!emailLooksValid} onChange={(e) => { saveReminderEmail(); update((d) => { d.reminderEmailOk = e.target.checked; }); toast(e.target.checked ? 'Email reminders on.' : 'Email reminders off.'); }} style={{ width: 'auto', minHeight: 0 }} />
          <span>Email me a reminder if I forget to log in or check in.</span>
        </label>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', margin: 0 }}>
          <input type="checkbox" checked={doc.reminderTextOk === true} disabled={!reminderPhone.trim()} onChange={(e) => { saveReminderPhone(); update((d) => { d.reminderTextOk = e.target.checked; }); toast(e.target.checked ? 'Text reminders on.' : 'Text reminders off.'); }} style={{ width: 'auto', minHeight: 0 }} />
          <span>Text me a reminder if I forget to log in or check in.</span>
        </label>
        {!emailLooksValid && <p className="small muted">Add a complete email above to turn email reminders on.</p>}
        {!reminderPhone.trim() && <p className="small muted">Add a phone number above to turn text reminders on.</p>}
        <p className="small muted">No reminders are sent yet, so nothing will arrive by email or text for now. Derek will turn them on later. Your email and phone here are only for reminders, never shared.</p>
      </div>
    </div>
  );
}
