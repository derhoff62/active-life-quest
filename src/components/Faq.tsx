import { useState } from 'react';
import type { Ctx } from '../App';
import { FAQS } from '../lib/data';
import { trialEndsAt } from '../lib/store';

// Identity, pricing, trial, beta terms, and privacy live here in plain
// words (Dec 18, 2026 audit items 14, 15, 19). Prices match Derek's
// online coaching offer. No card is taken in the app and nothing
// auto-charges: payment is set up with Derek directly, outside the
// beta, only if the client chooses a paid plan.
// Price, trial status, beta terms, and privacy are in the cards
// above, so they are not repeated here as questions. Repeating them
// made this screen three copies of the same words, with sign out
// buried under all of it. These questions cover the gaps instead.
const LOCAL_FAQS = [
  {
    q: 'When should I start the 14-day trial?',
    a: 'After Derek approves your assessment. The assessment and Week 1 are free, and the trial runs 14 days from the day you start it and cannot be paused, so starting it while you wait for his review wastes trial days. No card is taken to start it and nothing auto-charges when it ends. Your trial end date and time are shown at the top of this screen once it starts.',
  },
  {
    q: 'What happens when my trial or beta access ends?',
    a: 'Nothing is charged, because no card was taken and nothing auto-charges. Full access pauses until you enter a beta code from Derek or set up a paid plan with him directly. Message Derek if you want to keep going, and do not create a second account: your progress is on this account.',
  },
  {
    q: 'How do I change my password or email?',
    a: 'Password: on this Settings screen, under Change my password, type your current password and pick a new one. You stay signed in here and other devices are signed out. Forgot your current password? Email Derek at activelifepersonal@gmail.com for a one-time reset code, then sign out, tap "Forgot password", then "I have a reset code". Codes work once and last 1 hour, so ask when you are ready to use it. Account email: email Derek and he moves it for you, because the app cannot verify a new email yet. Do not create a second account with a new email, because your progress would not carry over.',
  },
  {
    q: 'Do I have to film myself for the assessment?',
    a: 'No. Filming is always optional, and skipping every video never blocks you from finishing. There is no upload button to hunt for. If Derek asks to see your movement, prop your phone where your whole body fits in the frame, film your overhead squat and single-leg squat, and email the video to activelifepersonal@gmail.com with your name and the week in the subject, like: Your Name - Week 1 Assessment. To have an emailed video deleted, ask Derek.',
  },
  {
    q: 'Does the app work without internet?',
    a: 'Partly, and here is the honest line. After the app has loaded once with a connection, reopening it offline shows the app and your last saved copy on this device instead of an error page. Logging offline saves on this device and syncs to your account when the connection returns. Sign-in, messages to Derek, photo and video uploads, exercise demo videos, and anything Derek changed in Coach still need a connection, so reconnect before you rely on those. The written steps for a move still show offline.',
  },
  {
    q: 'How do I pick which spells I take into a boss round?',
    a: 'In Gear, tap Customize guardian, then scroll to Equipped spells. Tap Equip spell on the ones you want, and tap an equipped one again to take it out. You start with 2 spell slots, a 3rd opens at Level 5, and a 4th at Level 9. Keep at least one spell equipped, and keep a cheap spell in the mix: big spells rest for full days between casts, and the card says how long. New spells unlock by level, badges, boss wins, and phase, and locked cards say how. Cast the equipped ones on Journey, in Combat. Spells never block a workout, quest, check-in, or retest.',
  },
  {
    q: 'What do weapon stats and rarity mean?',
    a: 'Rarity is how special a piece of gear or a spell is, from lowest to highest: Common, Rare, Epic, Legendary, Mythical. Higher rarity looks fancier and, for weapons, hits a little harder. Nothing is for sale: every piece is earned by training. Weapon stats apply to every cast while that weapon is in your hand: Power adds damage to every cast, Speed is how often a hit lands extra hard (a crit), Crit is how much extra damage a crit does, and Mana, when a weapon has it, comes back on your first cast each day. Your starter weapon always works, so an earned weapon is an upgrade, never something you need to keep up. See a weapon in Gear, under All gear, and equip it there.',
  },
  {
    q: 'What do badges do for my guardian look?',
    a: 'Every badge unlocks one look: a card frame, a title, an aura, a hair color, a cape pattern, a gem effect, an emote trail, or a pin. Pick them in Gear, tap Customize guardian, then open Badge cosmetics. You can pick one in each group, or none. These are looks only: they never change your XP, workouts, or boss damage. Locked ones say which badge earns them. The badge list itself is in Gear, under Badges, then All badges.',
  },
  {
    q: 'Where is my gear, and why are the groups closed?',
    a: 'In Gear. Your guardian and Customize guardian are at the top. Below that, Armor vault is the count, Wearing now is what your guardian has on, and All gear is everything grouped by type. Tap a group name to open or close it. Groups start closed so the list stays short on a phone, and groups with equipped gear start open. Inside All gear you can search, show only earned pieces, or open all groups at once. Legendary and Mythical pieces stay hidden as ??? until you earn them.',
  },
  {
    q: 'Where are my messages with Derek?',
    a: 'On Today, under Message Derek, or tap Need help? Message Derek at the bottom of any screen. It works like a text thread: your messages and Derek replies in order, with the day and time on each. Sent means it went, Seen means Derek opened it. It is not live chat. If you turn phone notifications on in Settings, your phone can buzz when Derek replies. If not, check back here for his reply. Derek replies within one business day. Quick replies and guardian emotes are in the same card, under the thread.',
  },
  {
    q: 'How do phone notifications work?',
    a: 'They are optional and off until you turn them on in Settings, under Phone notifications. At most one workout, one check-in, and one streak reminder a day, at the reminder times you picked, never during quiet hours. Derek replies and assessment approvals can also buzz you. Each kind has its own switch, and turning a device off takes one tap. On iPhone and iPad, notifications only work in the installed app: tap Share in Safari, tap Add to Home Screen, open Quest from the new icon, then turn them on in Settings. If notifications are blocked, Settings shows the exact taps to unblock them. Reminder cards on Today work either way.',
  },
  {
    q: 'Where do I watch how a move looks?',
    a: 'In Train, open your workout and tap the move. Watch how it looks is at the top of the move, above the written steps, and How to do it below it has the steps and an easier version. Most moves have a video. A few do not yet, and those say No video for this move yet: read the steps, and message Derek if the move is still unclear. Videos need an internet connection. Offline, the written steps still show.',
  },
  {
    q: 'Do I need supplements?',
    a: 'No. Food comes first, and none of them are required. General notes are in Health, under Nutrition, then Supplements, and that section only shows while Nutrition is turned on. Derek does not give supplement amounts or tell you to take one. If you take medication or have a health condition, ask your doctor before using any supplement.',
  },
  {
    q: 'Can I upload photos or videos in the app?',
    a: 'Only when Derek says photo and video storage is turned on. Until then, the app does not offer an upload button that would fail. Assessment videos go by email to activelifepersonal@gmail.com if you choose to film, and filming is always optional. A progress photo you uploaded in the app is yours to view and delete in Progress, under Progress photos. To have an emailed video deleted, ask Derek and he will delete it.',
  },
];

// Plain-word fixes for answers that live in lib/data, applied here
// so the words a client reads never send them hunting for a button
// that does not exist or leave a coaching term unexplained.
const ANSWER_FIXES: Record<string, string> = {
  'How many rest days do I need between strength days?':
    'Take 1 to 2 rest days between strength days. Training tells your body to get stronger, and rest is when it does the work. Rest days can still include an easy walk.',
  'What do I do if a move hurts?':
    'Stop the move and stop the workout for today. Tap "This hurts" and the app flags it for Derek and swaps the move out for later, but training stays blocked until Derek clears it, even if it feels minor. That block is deliberate: Derek reviews every pain flag himself. Sharp, new, or worsening pain is a sign to see a doctor or physical therapist. Derek cannot fix, treat, diagnose, or cure pain.',
  'Do I have to count calories?':
    'No. The app does not count calories by default. Eat whole foods, stop when you feel satisfied at about 80 percent full, and hit your protein target. A rough calorie estimate is available only if Derek turns it on for you, and it is a starting guess Derek adjusts as your weight changes.',
  'What do XP, mana, and HP mean?':
    'All three bars sit under your guardian at the top of every tab. XP means experience points, earned for showing up, and they raise your guardian level. Mana is the fuel for your spells (your game moves): you spend it to cast in Combat on Journey, and each cast also uses 1 earned attack. It refills to 10 each day, and 10 is the most you can hold. Daily things earn more the same day: check in, finish a workout, log cardio, sleep, steps, a balance hold, the daily quest, water, a stretch, a rest day, or protein at a meal. Big spells cost more mana and rest 1 or 2 full days after a cast. Small spells need no rest. Example: a 3-mana spell cast at 10 mana leaves 7, and tomorrow morning it is back to 10. Tap What health and mana mean under the bars for the same explainer in place. Health (HP) shows recovery from sleep, energy, and soreness, and low HP just points at rest or a lighter day. Nothing is taken away. If it says Check in to see, do the daily check-in on Today. The boss has its own HP bar in Combat, and that one drops when your spells land.',
  'How much protein should I eat?':
    'A general starting point is 0.7 to 1 gram of protein per pound of goal body weight each day, spread across your meals. That is general coaching education, not a prescription for you. If you have a health condition or take medication, check with your doctor, and tell Derek so he can adjust the target with you. The day-to-day version is simpler: protein at every meal, in Health under Nutrition.',
};

// Questions grouped under plain headings (Dec 20, 2026 organization
// audit): a flat list of 25 was a wall to scan for an older beginner.
// Order inside Training and food puts pain first. Any question not
// named here still shows, at the end of Training and food, so a new
// FAQ in lib/data can never silently vanish from this screen.
const ALL_FAQS = [...LOCAL_FAQS, ...FAQS.filter((f) => !LOCAL_FAQS.some((l) => l.q === f.q))];
const pickFaqs = (qs: string[]) =>
  qs.map((q) => ALL_FAQS.find((f) => f.q === q)).filter((f): f is (typeof ALL_FAQS)[number] => Boolean(f));
const GROUPED_QS = new Set([
  'When should I start the 14-day trial?',
  'What happens when my trial or beta access ends?',
  'How do I change my password or email?',
  'Does the app work without internet?',
  'Can I upload photos or videos in the app?',
  'What do I do if a move hurts?',
  'How many rest days do I need between strength days?',
  'What if I miss a workout?',
  'How much protein should I eat?',
  'Do I have to count calories?',
  'Do I need supplements?',
  'What does tempo 4/2/1 mean?',
  'What is a deload week?',
  'What do Inhibit, Lengthen, Activation, and Integration mean?',
  'What does provisional mean?',
  'How do check-ins work?',
  'How fast does Derek reply to check-ins?',
  'Do I have to film myself for the assessment?',
  'What do XP, mana, and HP mean?',
  'How do I pick which spells I take into a boss round?',
  'What do weapon stats and rarity mean?',
  'What do badges do for my guardian look?',
  'Where is my gear, and why are the groups closed?',
  'Where are my messages with Derek?',
  'How do phone notifications work?',
  'Where do I watch how a move looks?',
]);
const FAQ_GROUPS = [
  {
    title: 'Your account, trial, and access',
    questions: pickFaqs([
      'When should I start the 14-day trial?',
      'What happens when my trial or beta access ends?',
      'How do I change my password or email?',
      'Does the app work without internet?',
      'Can I upload photos or videos in the app?',
    ]),
  },
  {
    title: 'Training and food',
    questions: [
      ...pickFaqs([
        'What do I do if a move hurts?',
        'How many rest days do I need between strength days?',
        'What if I miss a workout?',
        'How much protein should I eat?',
        'Do I have to count calories?',
        'Do I need supplements?',
        'What does tempo 4/2/1 mean?',
        'What is a deload week?',
        'What do Inhibit, Lengthen, Activation, and Integration mean?',
        'What does provisional mean?',
        'How do check-ins work?',
        'How fast does Derek reply to check-ins?',
        'Do I have to film myself for the assessment?',
      ]),
      ...ALL_FAQS.filter((f) => !GROUPED_QS.has(f.q)),
    ],
  },
  {
    title: 'Your guardian, gear, and boss rounds',
    questions: pickFaqs([
      'What do XP, mana, and HP mean?',
      'How do I pick which spells I take into a boss round?',
      'What do weapon stats and rarity mean?',
      'What do badges do for my guardian look?',
      'Where is my gear, and why are the groups closed?',
    ]),
  },
  {
    title: 'Messages and videos',
    questions: pickFaqs([
      'Where are my messages with Derek?',
      'How do phone notifications work?',
      'Where do I watch how a move looks?',
    ]),
  },
];

// About, pricing, beta terms, privacy, and questions only. The
// settings that used to sit in a card at the bottom of this file
// (text size, reduced motion, reminder contact and opt-ins) moved
// to the dedicated Settings screen (Settings.tsx), which renders
// this file below its settings. Nothing is duplicated.
export default function Faq({ ctx }: { ctx: Ctx }) {
  const { doc } = ctx;
  const [open, setOpen] = useState<string | null>(null);
  const trialEnd = trialEndsAt(doc);
  const trialEndDate = trialEnd ? new Date(trialEnd) : null;
  const trialActive = trialEndDate !== null && trialEndDate.getTime() > Date.now();
  const betaExpired = (doc as typeof doc & { betaExpired?: boolean }).betaExpired === true;
  const trialEndText = trialEndDate
    ? trialEndDate.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
    : '';
  return (
    <div>
      <div className="card" id="settings-pricing">
        <h2>About Derek, pricing, and the beta</h2>
        <p>
          <strong>Derek Hoffman</strong>, NASM Certified Personal Trainer (CPT), NASM Certified Nutrition Coach (CNC), and NASM Corrective Exercise Specialist (CES), in Centralia and Chehalis, Washington. Active Life Personal Training by Derek is online coaching only, with no in-person location for this app. Questions: <a href="mailto:activelifepersonal@gmail.com">activelifepersonal@gmail.com</a>.
        </p>
        <p>
          <strong>Price after the beta:</strong> $150 a month, $420 for 3 months, $810 for 6 months, or $1,530 for 12 months. Two people in one household are $135 a month each.
        </p>
        {betaExpired ? (
          <p><strong>Your beta access has ended.</strong> Nothing was charged, because no card was taken and nothing auto-charges. Full access stays paused until you enter a new beta code from Derek or set up a paid plan with him. Message Derek if you want to keep going, and do not create a second account: your progress is on this account.</p>
        ) : doc.betaRedeemed ? (
          <p><strong>Your access:</strong> beta access, free while the beta runs. No card was taken and nothing auto-charges. Derek may end the beta or turn it into a paid plan, and your progress may not carry over if the app changes or restarts after the beta.</p>
        ) : trialActive && trialEndDate ? (
          <p><strong>Your trial:</strong> 14 days free, ending {trialEndText}. No card was taken and nothing auto-charges when it ends. After that time, full access pauses until you enter a beta code from Derek or set up a paid plan with him.</p>
        ) : trialEndDate ? (
          <p><strong>Your trial ended {trialEndText}.</strong> Nothing was charged, because no card was taken and nothing auto-charges. Full access stays paused until you enter a beta code from Derek or set up a paid plan with him.</p>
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
        <p><strong>Photos and videos stay private.</strong> Only you and Derek see a photo or video you send him. Posting one anywhere else takes your separate permission first. A progress photo you uploaded in the app can be viewed and deleted by you in Progress. For an emailed video, ask Derek to delete it. Filming is always optional.</p>
        <p><strong>The board is the one public place.</strong> It is off unless you turn it on. Your guardian name is public there, so do not use your real name as your guardian name if you want to stay anonymous. Your real name, email, weight, measurements, and photos are never on the board.</p>
        <p><strong>Scope.</strong> Derek cannot fix, treat, diagnose, or cure pain. This is general coaching education, not medical care. For pain or a health condition, see your doctor or physical therapist, and tell Derek so he can adjust your plan.</p>
        <p><strong>Deleting your information.</strong> Ask Derek at <a href="mailto:activelifepersonal@gmail.com">activelifepersonal@gmail.com</a> and he will delete your account information, plus any photo or video you emailed him. Deleting your whole account yourself is on this Settings screen, under Delete my account at the bottom. It asks you to confirm first, because it cannot be undone.</p>
      </div>
      <div className="card" id="settings-questions">
        <h2>Frequently asked questions</h2>
        <p className="small muted">Price, your trial or beta status, beta terms, and privacy are in the cards above. Tap a question below to open its answer. Tap it again to close it.</p>
        {FAQ_GROUPS.map((group) => (
          <div key={group.title}>
            <h3 style={{ margin: '18px 0 0' }}>{group.title}</h3>
            {group.questions.map((f) => (
          <div key={f.q} style={{ borderTop: '1px solid #d7e3ee', padding: '10px 0' }}>
            <button
              style={{ width: '100%', textAlign: 'left', border: 'none', background: 'none', padding: '12px 0', minHeight: 48, color: '#124571', fontWeight: 700, overflowWrap: 'anywhere' }}
              onClick={() => setOpen(open === f.q ? null : f.q)}
              aria-expanded={open === f.q}
            >
              {open === f.q ? '- ' : '+ '}{f.q}
            </button>
              {open === f.q && <p style={{ marginTop: 6 }}>{ANSWER_FIXES[f.q] || f.a}</p>}
            </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
