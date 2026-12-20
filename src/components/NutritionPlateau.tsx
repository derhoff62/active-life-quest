import { useState } from 'react';
import type { Ctx } from '../App';
import { journalDaysLogged, nutritionPlateauVisible, plateauMessageBody } from '../lib/nutritionPlateau';
import { localDayKey, messageXpEarnedToday, metCompanionIds } from '../lib/store';

// Nutrition plateau prompt (Derek, Dec 20, 2026): shows only when the
// logged data says training is consistent but results are not moving,
// or food is a complete blind spot. Plain, no blame, no calorie
// counting. Actions: turn Nutrition on, keep a simple 3-day food
// journal (words only, Derek can see it in Coach), message Derek with
// the evidence attached, snooze 2 weeks, or dismiss this plateau.
export default function NutritionPlateau({ ctx }: { ctx: Ctx }) {
  const { doc, update, toast } = ctx;
  const plateau = nutritionPlateauVisible(doc);
  const [journalText, setJournalText] = useState('');
  const [confirmMessage, setConfirmMessage] = useState(false);
  const [confirmDismiss, setConfirmDismiss] = useState(false);
  const [busy, setBusy] = useState(false);
  const days = journalDaysLogged(doc);
  const journalStarted = !!doc.nutritionPlateau?.journalStartedAt;
  const journalDone = days.length >= 3;
  const todayLogged = days.includes(localDayKey());

  if (!plateau && !journalStarted) return null;
  if (!plateau && journalDone) return null;

  const startJournal = () => {
    update((d) => {
      d.nutritionPlateau = { ...(d.nutritionPlateau || {}), journalStartedAt: d.nutritionPlateau?.journalStartedAt || new Date().toISOString() };
      d.nutritionEnabled = true;
    });
    toast('Journal started. Write what you eat today, in plain words. No amounts, no calories.');
  };

  const saveJournalDay = () => {
    const text = journalText.trim();
    if (!text) { toast('Write what you ate today first, then tap Save.'); return; }
    if (busy) return;
    setBusy(true);
    window.setTimeout(() => setBusy(false), 700);
    let completed = false;
    update((d) => {
      d.nutritionJournal = d.nutritionJournal || [];
      const today = localDayKey();
      const existing = d.nutritionJournal.find((e) => localDayKey(new Date(e.date)) === today);
      if (existing) existing.text = text.slice(0, 2000);
      else d.nutritionJournal.push({ id: `nj${Date.now()}`, date: new Date().toISOString(), text: text.slice(0, 2000) });
      const logged = new Set(d.nutritionJournal.map((e) => localDayKey(new Date(e.date)))).size;
      d.nutritionPlateau = {
        ...(d.nutritionPlateau || {}),
        journalStartedAt: d.nutritionPlateau?.journalStartedAt || new Date().toISOString(),
        journalCompletedAt: logged >= 3 ? new Date().toISOString() : d.nutritionPlateau?.journalCompletedAt,
      };
      completed = logged >= 3;
    });
    setJournalText('');
    toast(completed
      ? 'That is 3 days logged. Message Derek below and he can see the journal in Coach.'
      : 'Saved. Derek can see this in Coach. Two more days like this is plenty.');
  };

  const sendMessage = () => {
    if (!plateau || busy) return;
    setBusy(true);
    window.setTimeout(() => setBusy(false), 900);
    const gain = Math.max(0, 10 - messageXpEarnedToday(doc, metCompanionIds(doc).has('quill') ? 10 : 5));
    const body = plateauMessageBody(plateau) + (days.length ? `\nI have logged ${days.length} journal day${days.length === 1 ? '' : 's'} in the app.` : '');
    update((d) => {
      // Guard inside the write: one message per plateau per tap burst.
      const already = d.nutritionPlateau?.messageKey === plateau.key
        && d.nutritionPlateau?.messageSentAt
        && Date.now() - new Date(d.nutritionPlateau.messageSentAt).getTime() < 60 * 1000;
      if (already) return;
      d.messages.unshift({ id: `m${Date.now()}`, kind: 'message', body, date: new Date().toISOString() });
      d.xp += gain;
      d.nutritionPlateau = { ...(d.nutritionPlateau || {}), messageSentAt: new Date().toISOString(), messageKey: plateau.key };
    });
    setConfirmMessage(false);
    toast('Message sent to Derek with your numbers attached. He replies within one business day.');
  };

  const snooze = () => {
    if (!plateau) return;
    const until = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    update((d) => {
      d.nutritionPlateau = { ...(d.nutritionPlateau || {}), snoozedUntil: until.toISOString() };
    });
    toast(`Snoozed until ${until.toLocaleDateString()}. It only comes back if the numbers still say the same thing.`);
  };

  const dismiss = () => {
    if (!plateau) return;
    update((d) => {
      d.nutritionPlateau = { ...(d.nutritionPlateau || {}), dismissedKey: plateau.key, dismissedAt: new Date().toISOString() };
    });
    setConfirmDismiss(false);
    toast('Dismissed. It will not nag about this same stretch again. A new plateau later can still show.');
  };

  return (
    <section className="card gold-frame" id="nutrition-plateau" aria-label="Look at food">
      <h3 style={{ marginTop: 0 }}>{plateau ? plateau.title : 'Your 3-day food journal'}</h3>
      {plateau && plateau.evidence.map((line) => <p key={line}>{line}</p>)}
      {plateau && plateau.foodFacts.map((line) => <p key={line} className="small">{line}</p>)}
      {plateau && (
        <>
          <p><strong>What helps, without counting calories:</strong></p>
          <ul>
            <li>Mostly whole foods: food that looks like food, most of the time.</li>
            <li>Protein at most meals. Your target is {plateau.proteinTarget}. A palm-sized portion at each meal gets most people close.</li>
            <li>Eat until satisfied, about 80 percent full, then stop. Not stuffed, not still hungry.</li>
          </ul>
          {plateau.healthLine && <p className="small">{plateau.healthLine}</p>}
        </>
      )}

      <h4 style={{ marginBottom: 4 }}>Simple 3-day food journal</h4>
      <p className="small">
        {journalDone
          ? 'Done: 3 days logged. Derek can see it in Coach. Message him below so he knows to look.'
          : `Write what you eat for 3 normal days, in plain words. No amounts, no calories, no weighing food. ${days.length} of 3 days logged${todayLogged ? ', today included' : ''}. Derek can see it in Coach.`}
      </p>
      {!journalStarted && !journalDone && (
        <div className="row">
          <button type="button" className="primary" style={{ minHeight: 56, maxWidth: '100%' }} onClick={startJournal}>
            Start my 3-day journal
          </button>
          {!doc.nutritionEnabled && (
            <button
              type="button"
              style={{ minHeight: 56, maxWidth: '100%' }}
              onClick={() => { update((d) => { d.nutritionEnabled = true; }); toast('Nutrition turned on. Protein and water are below.'); }}
            >
              Just turn Nutrition on
            </button>
          )}
        </div>
      )}
      {journalStarted && !journalDone && (
        <>
          <label htmlFor="plateau-journal">What I ate today</label>
          <textarea
            id="plateau-journal"
            rows={4}
            maxLength={2000}
            value={journalText}
            onChange={(e) => setJournalText(e.target.value)}
            placeholder="Example: eggs and toast, chicken sandwich and apple, Greek yogurt, beef, rice, and broccoli. Water with meals."
          />
          <button type="button" className="primary" style={{ marginTop: 8, minHeight: 56, maxWidth: '100%' }} disabled={busy || !journalText.trim()} onClick={saveJournalDay}>
            {todayLogged ? 'Update today in my journal' : 'Save today in my journal'}
          </button>
          {!journalText.trim() && <p className="small muted">Write today above and the Save button turns on. Rough is fine.</p>}
        </>
      )}
      {(doc.nutritionJournal || []).length > 0 && (
        <details>
          <summary className="small">My journal so far</summary>
          {(doc.nutritionJournal || []).slice(-3).map((e) => (
            <p key={e.id} className="small" style={{ overflowWrap: 'anywhere' }}>
              <strong>{new Date(e.date).toLocaleDateString()}:</strong> {e.text}
            </p>
          ))}
        </details>
      )}

      {plateau && (
        <>
          {!confirmMessage && !confirmDismiss && (
            <div className="row" style={{ marginTop: 12 }}>
              <button type="button" className="primary" style={{ minHeight: 56, maxWidth: '100%', overflowWrap: 'anywhere' }} onClick={() => setConfirmMessage(true)}>
                Message Derek about my food
              </button>
              <button type="button" style={{ minHeight: 48 }} onClick={snooze}>Snooze 2 weeks</button>
              <button type="button" style={{ minHeight: 48 }} onClick={() => setConfirmDismiss(true)}>Dismiss this</button>
            </div>
          )}
          {confirmMessage && (
            <div style={{ marginTop: 12 }}>
              <p className="small"><strong>Send this to Derek?</strong> It includes the numbers above so he does not have to guess. Nothing else is shared.</p>
              <p className="small muted" style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{plateauMessageBody(plateau)}</p>
              <div className="row">
                <button type="button" className="primary" style={{ minHeight: 56 }} disabled={busy} onClick={sendMessage}>Yes, send it</button>
                <button type="button" style={{ minHeight: 48 }} onClick={() => setConfirmMessage(false)}>Not yet</button>
              </div>
            </div>
          )}
          {confirmDismiss && (
            <div style={{ marginTop: 12 }}>
              <p className="small"><strong>Dismiss this check?</strong> It stays quiet about this same stretch. If results stall again later, it can show again. Derek can still see your logs in Coach either way.</p>
              <div className="row">
                <button type="button" className="primary" style={{ minHeight: 56 }} onClick={() => setConfirmDismiss(false)}>Keep it, I will look</button>
                <button type="button" style={{ minHeight: 48 }} onClick={dismiss}>Yes, dismiss</button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
