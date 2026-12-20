// Strength and Power, a Health section (Derek, Dec 18, 2026):
// education only. The workouts themselves live in Train; this section
// explains why strength matters after 40 and how the phases build
// it, in plain words. No log form here, so nothing double-logs.
import type { Ctx } from '../App';

export default function Strength({ ctx }: { ctx: Ctx }) {
  const { go } = ctx;
  return (
    <div>
      <div className="card">
        <p style={{ margin: 0 }}><strong>New here?</strong> There is nothing to log on this screen, and the reading cards below are optional. Your workouts, matched to your phase, are in Train.</p>
        <button className="primary" style={{ marginTop: 10 }} onClick={() => go('train')}>Go to my workouts in Train</button>
      </div>
      <details className="card">
        <summary>Strength and Power</summary>
        <p>Muscle is what keeps you independent. It protects your joints, supports your bones, and makes stairs, groceries, and getting up from a chair feel easy instead of hard.</p>
        <p>After 40, muscle slowly shrinks if you do not use it. Strength training is how you keep it, and beginners gain it back faster than they expect.</p>
        <p>You do not need to lift heavy to start. You need good form, a little more challenge over time, and rest days between sessions.</p>
      </details>

      <details className="card">
        <summary>Why strength and power matter</summary>
        <p>After 40, muscle slowly shrinks if it is not trained. That loss is quiet at first, then everyday things get harder: stairs, carrying groceries, yard work, getting up from the floor, keeping up with family. Strength training is how you stop that slide and build it back.</p>
        <ul>
          <li><strong>Independence.</strong> Strong legs, hips, and grip are what let you live your life without asking for help. This is the main reason we train.</li>
          <li><strong>Bones.</strong> General information: bones respond to load, and regular resistance training supports bone density as you age. If you have a bone condition or have been told to limit loading, check with your doctor and tell Derek.</li>
          <li><strong>Joints.</strong> Strong muscles share the load around a joint, so the joint itself does less of the work. Steady, controlled training in a pain-free range is the goal. This does not fix or treat joint pain; ongoing pain belongs with your doctor or physical therapist.</li>
          <li><strong>Weight and energy.</strong> Muscle uses energy all day, even at rest. Keeping muscle makes it easier to lose fat and keep it off, without counting every calorie.</li>
          <li><strong>Confidence.</strong> Knowing you can carry it, climb it, or get up from it changes how you move through your day. Structure builds that. Motivation comes and goes.</li>
        </ul>
        <p>Power is strength used quickly: catching yourself when you trip, stepping up fast, rising from a low chair without your hands. Power fades faster than strength as we age, which is why your later phases train it on purpose, safely, after the strength base is built. You do not start there. You earn it.</p>
      </details>

      <details className="card">
        <summary>How your phases build strength</summary>
        <p>Your plan builds in order. A phase is a block of training with one main job. Each phase earns the next one, and your retests show when you are ready to move up. A retest is a short check, every few weeks, that Derek reviews. You do not pick your phase. The plan and Derek do that.</p>
        <ul>
          <li><strong>Phase 1, Stabilization and Endurance.</strong> Slow, controlled moves that build balance, joint control, and good form. Stability first, always.</li>
          <li><strong>Phase 2, Strength and Endurance.</strong> Heavier moves with steady control. Everyday life starts to feel easier.</li>
          <li><strong>Phase 3, Building Strength and Mobility.</strong> The main lifts get heavier and rest gets longer. This is where muscle and strength grow the most.</li>
          <li><strong>Phase 4, Maximal Strength.</strong> Heavy, low-rep lifting for your strongest lifts, unlocked by a clean retest.</li>
          <li><strong>Phase 5, Power.</strong> Fast, controlled moves that build speed on top of strength, unlocked by a clean retest and Derek's approval.</li>
        </ul>
        <p>Skipping ahead does not speed this up. Strength built on shaky form does not last.</p>
      </details>

      <details className="card">
        <summary>Getting stronger, week to week</summary>
        <p>Progressive overload is the whole idea, in plain words: do a little more than last time, then recover, then repeat.</p>
        <ul>
          <li>One more rep counts. A rep is one full repeat of a move, and a set is a group of reps done together. So does a slightly heavier weight, or the same weight with better form.</li>
          <li>Big moves come first, while you are fresh. Squats, hinges (bending at the hips, like a deadlift), pushes, and pulls, then smaller moves after.</li>
          <li>Lower the weight slowly. The lowering part is where a lot of the strength is built. Tempo means the speed of a rep: tempo 4/2/1 means lower for 4 seconds, pause for 2, lift for 1.</li>
          <li>Leave a rep in the tank. Most sets should end with one or two good reps still in you. Grinding to failure is not required, and it slows recovery.</li>
          <li>Rest 1 to 2 days between strength days. Muscle grows between workouts, not during them.</li>
        </ul>
        <p>Protein helps the rebuilding. The Nutrition section in Health shows how much to aim for.</p>
        <button onClick={() => go('health', 'food', 'protein-water')}>See protein in Nutrition</button>
      </details>

      <details className="card">
        <summary>Muscular endurance: strength that lasts</summary>
        <p>Muscular endurance is your muscles keeping going rep after rep without fading. It is what carries you up a flight of stairs, through yard work, and through a long day on your feet.</p>
        <ul>
          <li>Your higher-rep phases build it. Phase 1 uses 12 to 20 reps, and Phase 2, Strength and Endurance, uses 8 to 12 reps with short rest. In plain words: moderate weight, more reps, not much rest, steady form.</li>
          <li>Short rest periods are part of the training. Little rest between moves, up to about 60 seconds, teaches your muscles to recover while you keep working. The workout tells you the rest time. You do not need to work it out.</li>
          <li>Later phases lift heavier with longer rest. That builds top-end strength, and the endurance base underneath it is what lets you use that strength all day.</li>
          <li>Both kinds matter. Endurance without strength fades under load. Strength without endurance fades over time. Your phases build them in order.</li>
        </ul>
        <p>Cardio endurance is the other half, in Cardio and Endurance in Health.</p>
        <button onClick={() => go('health', 'cardio')}>See Cardio and Endurance</button>
      </details>

      {/* Common issues (Derek, Dec 18, 2026): same pattern as
          Cardio, Sleep, and Nutrition. Starts closed. No badge. */}
      <details className="card">
        <summary>Common issues, and what helps</summary>
        <ul>
          <li><strong>Soreness after workouts.</strong> Mild soreness for a day or two is normal when you start or change phases. It is not a score, and you do not need to chase it. Keep moving gently, sleep well, and it fades as your body adapts. Sharp, new, or worsening pain is different: stop and tell Derek.</li>
          <li><strong>Stuck at the same weight.</strong> A plateau means progress has stalled for a while, and plateaus are normal. First check sleep, protein, and rest days. Then add one rep before adding weight. A deload is a planned easier week, lighter weights and fewer sets, so your body can catch up. If you are stuck for several weeks, tell Derek in a check-in and he can adjust the plan.</li>
          <li><strong>Afraid of lifting heavy.</strong> Heavy is relative, and you only lift what your form can handle. The phases build up slowly on purpose. A weight that feels challenging with clean form is heavy enough.</li>
          <li><strong>Joints ache.</strong> General information only: strong muscles support joints, and many people find steady, controlled training comfortable. Use a pain-free range, lower slowly, and swap any move that hurts. If you have a joint condition or ongoing pain, check with your doctor or physical therapist, and tell Derek so he can adjust your moves.</li>
          <li><strong>Not enough time.</strong> Short sessions count. The plan already adjusts sets to the time you picked, so a 30-minute session done well beats a long session skipped. Consistency over weeks is what builds strength.</li>
          <li><strong>Comparing yourself to your younger self.</strong> Train the body you have today. Beginners over 40 make real, measurable progress, and your retests prove it. Compare yourself to last month, not to age 25.</li>
        </ul>
      </details>

      <div className="card">
        <p>Your workouts are in Train, matched to your phase and your time.</p>
        <button onClick={() => go('train')}>Go to Train</button>
      </div>
    </div>
  );
}
