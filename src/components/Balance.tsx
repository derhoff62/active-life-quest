// Stability and Balance, a Health section (Derek, Dec 18, 2026):
// education only. Balance practice and corrective work live in the
// workouts and assessment; this section explains why balance matters
// and how it improves, in plain words. No log form here.
import type { Ctx } from '../App';

export default function Balance({ ctx }: { ctx: Ctx }) {
  const { go } = ctx;
  return (
    <div>
      <div className="card">
        <p style={{ margin: 0 }}><strong>New here?</strong> Tap the <strong>Stability and Balance</strong> heading below to open it, then <strong>How balance practice works</strong>. There is nothing to log on this screen. Your balance practice is built into your workouts, and the small daily balance quest is logged on Today, not here.</p>
        <div className="row" style={{ marginTop: 10 }}>
          <button type="button" className="primary" onClick={() => go('train')}>Go to my workouts in Train</button>
          <button type="button" onClick={() => go('today', undefined, 'today-balance')}>Open the daily balance quest on Today</button>
        </div>
      </div>
      <details className="card">
        <summary>Stability and Balance</summary>
        <p>Balance is a skill, and like any skill it improves with practice. It is also what keeps you steady on stairs, on uneven ground, and when life bumps into you.</p>
        <p>Many falls can be prevented. Strong legs, strong ankles and hips, and regular balance practice are the main tools, and your plan trains all three.</p>
        <p>Balance fades with age if it is not trained, and a fall can change everything: injury, fear, moving less, getting weaker. Training balance now is how you protect your independence later. It also makes you steadier carrying, climbing, and turning quickly, not just standing still.</p>
        <p>You do not need to be steady to start. You start where you are, holding on as much as you need.</p>
      </details>

      <details className="card">
        <summary>How balance practice works</summary>
        <p>Start holding a counter or a sturdy chair. Practice standing on one leg, tall and steady, breathing normally. Clear the floor first, wear shoes that grip or go barefoot on a dry floor, and keep support within reach the whole time.</p>
        <p><strong>Stop and sit down</strong> if you feel dizzy, faint, or sharp pain. Do not practice through dizziness. Tell Derek, and see your doctor if it happens again.</p>
        <ul>
          <li>When that feels easy, hold on with one hand. Then fingertips. Then hover your hands just above the counter.</li>
          <li>Only remove support when you can stay steady without grabbing. Wobbling a little is fine. Grabbing means add support back.</li>
          <li>Practice both sides. One side is usually steadier, and the weaker side catches up with practice.</li>
          <li>Short practice often beats long practice rarely. A minute here and there adds up.</li>
        </ul>
        <p>One-leg strength is the other half. Step-ups (stepping up onto a low step), split squats (one foot forward, one back, lowering straight down), and other one-leg moves in your workouts build the ankle and hip strength that balance stands on. You do not need to add these on your own. They are already in your plan when you are ready for them.</p>
      </details>

      <details className="card">
        <summary>Endurance for daily life</summary>
        <p>Stability is not just standing still. It is carrying groceries without leaning, climbing stairs with the rail nearby, and getting up from the floor without help.</p>
        <ul>
          <li>Stairs: strong legs and steady hips make each step a small step-up. Keep the rail in reach and use it whenever you need it.</li>
          <li>Carrying: grip, core, and leg strength share the load, so one bag does not throw you off balance.</li>
          <li>Getting up from the floor: leg strength plus practice getting down and up, near furniture at first.</li>
          <li>Long days: muscular endurance (your muscles keeping going without tiring fast), built in your higher-rep phases, keeps you going without fading.</li>
        </ul>
        <p>Your assessment and retests measure this directly. A retest is a short check, every few weeks, that shows what improved. It looks at balance time, one-leg control, and how your movement looks. Corrective work means movement practice that targets what the assessment found. Retests show it improving.</p>
        <button type="button" onClick={() => go('train', undefined, 'assessment-retests')}>See assessment and retests</button>
      </details>

      {/* Common issues (Derek, Dec 18, 2026): same pattern as
          Cardio, Sleep, and Nutrition. Starts closed. No badge. */}
      <details className="card">
        <summary>Common issues, and what helps</summary>
        <ul>
          <li><strong>I wobble right away.</strong> That is the starting point, not a failure. Hold the counter with both hands and practice short, steady holds. Wobble means the muscles that steady you are working.</li>
          <li><strong>I get dizzy.</strong> General information only: stop, sit down, and hold on to something sturdy. Dizziness can have medical causes, including medication and blood pressure. If it happens more than once, or with chest pain or fainting, see your doctor before practicing balance, and tell Derek.</li>
          <li><strong>I am afraid of falling.</strong> Fear is common and it makes people move less, which weakens balance further. Practice near a counter, with support in reach, and build up slowly. Confidence follows strength.</li>
          <li><strong>One side is weaker.</strong> Almost everyone has a steadier side. Give the weaker side the same practice, sometimes a little extra, and let it catch up over weeks. Tell Derek if one side feels dramatically different.</li>
          <li><strong>Stiff ankles.</strong> Stiff ankles make balance harder because the ankle is your first line of steadying. Gentle ankle movement and calf strength work in your plan help. Move in a pain-free range, and check with your doctor or physical therapist if stiffness comes with pain or swelling.</li>
          <li><strong>Balance gets worse with age.</strong> It can, if it is not trained. Balance responds to practice at any age, and leg strength is trainable for life. That is the whole point of this section of your plan.</li>
        </ul>
      </details>

      <div className="card">
        <p>Balance and corrective work are built into your workouts in Train. Corrective work means movement practice that targets what your assessment found, like a warm-up step before the main moves. It does not fix, treat, or diagnose pain.</p>
        <button type="button" onClick={() => go('train')}>Go to Train</button>
      </div>
    </div>
  );
}
