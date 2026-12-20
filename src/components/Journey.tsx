import { useEffect, useRef, useState } from 'react';
import type { Ctx } from '../App';
import { CREATURES, STORY, CLASSES, BOSS_ROUNDS, JARGON_GLOSSES } from '../lib/data';
import { spellDamageRange, equippedSpellsForDoc, weaponStatsForDoc, combatPreviewForDoc } from '../lib/store';
import { retryLine, terrainFor } from '../lib/combatExperience';
import { playCombatCue } from '../lib/combatFx';
import { weaponStatsLine } from '../lib/combat';
import { SpellIcon } from './SpellIcon';
import { YEAR_CYCLES, nextRetestWeek, nextBossWeek, nextRetestLabel, nextBossLabel } from '../lib/yearPlan';
import { assessmentApproved, levelForXp, titleForLevel, metCompanionIds, currentWeekForDoc, dailyAttacks, powerCharge, powerCharged, powerChargeUsedToday, todayDayKey, DAILY_UNLOCK_LEVELS, lockedDailyThings, pendingRetests, bossUnlockedForDoc, canCastSpell, recordCast, castsLeftToday } from '../lib/store';
import { readyBoss, retestDue } from '../lib/badges';
import { autoMood } from '../lib/mood';
import AttentionBadge from './AttentionBadge';
import GuardianAvatar, { type PuppetAction } from './GuardianAvatar';
import AvatarBars from './AvatarBars';
import JourneyMap from './JourneyMap';
import CompanionAvatar, { BossAvatar } from './CompanionAvatar';
import BackToTop from './BackToTop';

// Every boss round has its own picture (Derek Nov 25, 2026). No round
// reuses another round's portrait.
const BOSS_AVATAR: Record<string, string> = {
  'boss-week-4': 'the-slump',
  // Week 8 is the Mirror of Doubt round: the generated Mirror portrait is
  // mapped to this round specifically (Derek Nov 23, 2026). The Mirror is
  // a display name for the round, not a monster in data.ts — the Achy
  // Knees Troll stays its own monster in the monster list.
  'boss-week-8': 'mirror-of-doubt',
  'boss-week-12': 'wobbly-balance-sprite',
  'boss-week-16': 'heavy-fog',
  'boss-week-20': 'rust-giant',
  'boss-week-24': 'ember-drake',
  'boss-week-28': 'gale-howler',
  'boss-week-32': 'tide-troll',
  'boss-week-36': 'storm-serpent',
  'boss-week-40': 'gold-golem',
  'boss-week-44': 'summit-wraith',
  'boss-week-48': 'peak-keeper',
  'boss-week-52': 'summit-review',
};

export default function Journey({ ctx }: { ctx: Ctx }) {
  const { doc, update, toast, go } = ctx;
  const [showStory, setShowStory] = useState(false);
  const [bossHit, setBossHit] = useState('');
  const [castLock, setCastLock] = useState(false);
  const [castAction, setCastAction] = useState<PuppetAction | null>(null);
  // Combat experience (Dec 20, 2026): Brace arms for the next cast
  // (calm tap, no reflex timing), lastDamage drives the damage pop
  // and boss shake, both cleared by the next cast.
  const [braced, setBraced] = useState(false);
  const [lastDamage, setLastDamage] = useState<{ dealt: number; crit: boolean; key: number } | null>(null);
  // Show more collapsing (Derek, Nov 25, 2026): long reference lists
  // start short, one tap expands them, one tap hides them again. The
  // current stretch, the selected boss, and the companions you have met
  // plus the next two to meet always stay visible.
  const [showAllBosses, setShowAllBosses] = useState(false);
  const [showAllCompanions, setShowAllCompanions] = useState(false);
  // Same as Armor: the "new companion" badge and the top notice stay
  // while you are on this tab, and clear when you leave it. The
  // boss-ready part of the badge does not clear on a visit at all: it
  // clears when the boss is beaten.
  const docRef = useRef(doc);
  docRef.current = doc;
  const updateRef = useRef(update);
  updateRef.current = update;
  useEffect(
    () => () => {
      const d = docRef.current;
      const week = currentWeekForDoc(d);
      if (week > (d.journeySeenWeek || 0)) {
        updateRef.current((x) => {
          x.journeySeenWeek = currentWeekForDoc(x);
        });
      }
    },
    [],
  );
  const level = levelForXp(doc.xp);
  // Next step on the road, in plain words, so the map reads top to
  // bottom: where you are, what comes next, then the boss and retest.
  const journeyWeek = currentWeekForDoc(doc);
  const journeyDoneRetests = new Set(doc.retests.map((r) => (r as { week?: number }).week || 0));
  const journeyNextRetest = nextRetestWeek(journeyWeek, journeyDoneRetests);
  const journeyBeatenBossWeeks = new Set(
    Object.entries(doc.bossHp || {}).filter(([, hp]) => hp <= 0).map(([id]) => Number(id.replace('boss-week-', ''))),
  );
  const journeyNextBoss = nextBossWeek(journeyWeek, journeyBeatenBossWeeks);
  // Attention badges (Derek, Nov 28, 2026): the map and Combat both
  // signal when a boss round is ready, a retest is due, or a retest
  // is waiting for Derek to review. readyBoss is the existing
  // boss-ready computation from the tab badge; retestDue is the
  // existing retest-due computation. No new fields, no logic change.
  const mapAttention = readyBoss(doc) !== null || retestDue(doc) || pendingRetests(doc).length > 0;
  const combatAttention = readyBoss(doc) !== null || retestDue(doc);
  // Equipped loadout only (Dec 20, 2026): spells are unlocked by
  // level, badge, boss wins, and phase, then equipped in Customize
  // guardian. Combat casts what is equipped, nothing else.
  const mySpells = doc.guardian ? equippedSpellsForDoc(doc) : [];
  const weaponStats = weaponStatsForDoc(doc);
  const met = metCompanionIds(doc);
  // Boss health, stored on the profile so a beaten boss stays beaten.
  const bossHpMap = doc.bossHp || {};
  const hpOf = (r: (typeof BOSS_ROUNDS)[number]) => bossHpMap[r.id] ?? r.maxHp;
  const firstOpen = BOSS_ROUNDS.find((r) => bossUnlockedForDoc(doc, r) && hpOf(r) > 0)
    || BOSS_ROUNDS.find((r) => hpOf(r) > 0) || BOSS_ROUNDS[0];
  const [selectedBoss, setSelectedBoss] = useState(firstOpen.id);
  const boss = BOSS_ROUNDS.find((r) => r.id === selectedBoss) || BOSS_ROUNDS[0];
  const bossHp = hpOf(boss);
  const bossBeaten = bossHp <= 0;
  const bossUnlocked = bossUnlockedForDoc(doc, boss);
  const preview = combatPreviewForDoc(doc, boss, { braced });
  const terrain = terrainFor(boss.land);
  // Suggested cast: best damage per mana among affordable equipped
  // spells, so tapping the obvious button is never the wrong play.
  // A charged Power Strike always wins the suggestion.
  const suggestedSpellId = (() => {
    const affordable = mySpells.filter((sp) => canCastSpell(doc, sp, boss, sp.id === 'second-wind' && powerCharged(doc) ? 0 : undefined).ok);
    if (affordable.length === 0) return null;
    const chargedStrike = affordable.find((sp) => sp.id === 'second-wind' && powerCharged(doc));
    if (chargedStrike) return chargedStrike.id;
    return [...affordable].sort((a, b) => (b.damage / b.cost) - (a.damage / a.cost) || b.damage - a.damage)[0].id;
  })();

  // One boss row, used for the selected boss (always visible) and for
  // the rest of the rounds behind Show all boss rounds.
  const bossRow = (r: (typeof BOSS_ROUNDS)[number]) => {
    const hp = hpOf(r);
    const locked = !bossUnlockedForDoc(doc, r) && hp > 0;
    // Future bosses stay hidden (dummy-proof round 4): a locked
    // round shows a silhouette and ???, never its name, land, or HP,
    // so Show all cannot spoil the whole road on day one. Beaten and
    // open rounds show in full.
    return (
      <div className="creature" key={r.id} style={{ margin: '12px 0' }}>
        <div
          className="avatar"
          aria-hidden
          style={locked ? { filter: 'grayscale(1) brightness(0.25)', opacity: 0.75 } : undefined}
        >
          <BossAvatar id={BOSS_AVATAR[r.id]} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <button
            onClick={() => {
              setSelectedBoss(r.id);
              if (selectedBoss === r.id) return;
              setBossHit(locked
                ? 'That boss round is locked. Keep training and it will open. Nothing here blocks your workouts.'
                : hp <= 0
                  ? `${r.name} is already beaten. Pick an open boss round to attack.`
                  : `Now attacking: ${r.name}. The spell buttons are in Combat, above the boss list.`);
            }}
            style={selectedBoss === r.id ? { background: '#124571', color: '#fff' } : {}}
            aria-pressed={selectedBoss === r.id}
          >
            {locked
              ? 'Locked: ??? · A land ahead'
              : hp <= 0
                ? `Beaten: ${r.name} · ${r.land}`
                : `${selectedBoss === r.id ? 'Attacking: ' : 'Tap to attack: '}${r.name} · ${r.land}`}
          </button>
          {!locked && (
            <div className="progress-bar boss-bar" style={{ marginTop: 8 }} role="progressbar" aria-label={`${r.name} health`} aria-valuemin={0} aria-valuemax={r.maxHp} aria-valuenow={Math.max(0, Math.min(hp, r.maxHp))} aria-valuetext={hp <= 0 ? 'Beaten' : `${hp} of ${r.maxHp} HP left`}>
              <div style={{ width: `${Math.max(0, Math.min(100, (hp / r.maxHp) * 100))}%` }} />
            </div>
          )}
          <p className="small" style={{ margin: '4px 0 0' }}>
            {locked
              ? '??? HP · Locked. Keep training and this round will open. Its name and health stay hidden until then.'
              : hp <= 0
                ? 'Beaten. You move on to the next land.'
                : `${hp} of ${r.maxHp} HP`}
          </p>
        </div>
      </div>
    );
  };
  const otherBosses = BOSS_ROUNDS.filter((r) => r.id !== boss.id);

  // Your road ahead: the stretch you are in now only. Later stretches
  // are not listed, so no future week ranges show on day one and the
  // length of the road stays hidden.
  const currentStretch = YEAR_CYCLES.find((c) => journeyWeek >= c.weeks[0] && journeyWeek <= c.weeks[1])
    || (journeyWeek > YEAR_CYCLES[YEAR_CYCLES.length - 1].weeks[1] ? YEAR_CYCLES[YEAR_CYCLES.length - 1] : YEAR_CYCLES[0]);
  const stretchBlock = (c: (typeof YEAR_CYCLES)[number]) => {
    const shownBossWeeks = c.bossWeeks.filter((w) => w !== 52);
    const beaten = shownBossWeeks.filter((w) => ((doc.bossHp || {})[`boss-week-${w}`] ?? 999) <= 0).length;
    return (
      <div key={c.cycle} style={{ marginBottom: 12 }}>
        <p><strong>{c.stretchLabel}: {c.name} · You are here</strong></p>
        <p className="small">Goal: {c.goal} · {c.phases} · {c.lands}</p>
        <p className="small">{c.story}</p>
        <p className="small"><strong>Easier week (deload):</strong> {c.deload} A deload is a lighter week so your body can recover. It is part of the plan, not falling behind.</p>
        <p className="small muted">Boss rounds guard the end of each land in this stretch{beaten > 0 ? ` · ${beaten} beaten` : ''} · {c.track}</p>
      </div>
    );
  };

  // Companions in full: met companions plus the next two to meet stay
  // visible, the rest hide behind Show all companions.
  const unmetCompanions = CREATURES.filter((c) => !met.has(c.id)).sort((a, b) => a.meetWeek - b.meetWeek);
  const visibleCompanions = [
    ...CREATURES.filter((c) => met.has(c.id)),
    ...unmetCompanions.slice(0, 2),
  ];
  const hiddenCompanions = CREATURES.filter((c) => !visibleCompanions.includes(c));
  const creatureRow = (c: (typeof CREATURES)[number]) => {
    const isMet = met.has(c.id);
    if (!isMet) {
      return (
        <div className="creature" key={c.id} style={{ margin: '10px 0', opacity: 0.7 }}>
          <div className="avatar" aria-hidden><CompanionAvatar id="unknown" /></div>
          <p><strong>???</strong> <span className="small muted">Someone you have not met yet. {c.meetWeek <= 12 ? `You meet them around Week ${c.meetWeek}.` : 'You meet them later in your journey, after this stretch.'} Keep training and they will show up.</span></p>
        </div>
      );
    }
    return (
      <div className="creature" key={c.id} style={{ margin: '10px 0' }}>
        <div className="avatar" aria-hidden><CompanionAvatar id={c.id} /></div>
        <div>
          <p><strong>{c.name}</strong> ({c.kind}, {c.place}): {c.line}</p>
          <p className="small" style={{ margin: 0 }}><strong>Helps you:</strong> {c.effect}</p>
        </div>
      </div>
    );
  };
  return (
    <div>
      {/* Avatar visible (Derek, Dec 1, 2026): the guardian stays
          visible at the top of Journey even when every section is
          collapsed, same small card as on Today. */}
      <div className="card gold-frame">
        <GuardianAvatar guardian={doc.guardian} backItemAllowed={assessmentApproved(doc)} level={level} size="large" face={castAction ? undefined : autoMood(doc)?.face} action={castAction ?? (bossBeaten ? 'cheer' : bossUnlocked && castsLeftToday(doc) > 0 ? 'taunt' : bossUnlocked ? 'block' : undefined)} label={`${doc.guardian ? `${doc.guardian.name} the ${doc.guardian.classId}` : 'Your guardian'} · Level ${level} ${titleForLevel(level)} · ${doc.xp} XP`} />
        <AvatarBars doc={doc} />
      </div>
      {/* Collapse (Derek, Nov 28, 2026): "Your journey" (the map)
          starts closed like every other section, with a badge when
          a boss round or retest needs doing. Combat starts closed too. */}
      <details id="journey-map">
        <summary>
          <strong>Your journey, the map</strong>
          {mapAttention && <AttentionBadge />}
        </summary>
      <div className="card">
        <p><strong>{nextRetestLabel(journeyNextRetest)} {nextBossLabel(journeyNextBoss)}</strong></p>
        <JourneyMap currentWeek={currentWeekForDoc(doc)} met={met} bossHp={doc.bossHp || {}} />
        <p className="small muted">Boss rounds guard the end of each land, plus a review retest at the end of the road. Win the round with your class moves and mana, then do the retest to open the next land. The map above shows the first stretch. The road continues below.</p>
        <p className="small"><button onClick={() => go('journey', undefined, 'companions')}>See companions</button> The portraits on the map are the companions you meet on that step. A ? is someone you have not met yet. Companions live on this tab, in "Your companions, in full" below.</p>
      </div>
      </details>

      {/* Order (Dec 20, 2026 org audit): map first, Combat second,
          road ahead third. Each section is its own details block
          with its own id, so anchors and state are unchanged. */}
      <details className="card" id="combat">
        <summary>
          <strong>Combat</strong>
          {combatAttention && <AttentionBadge />}
        </summary>
        {(() => {
          const earned = dailyAttacks(doc);
          const charge = powerCharge(doc);
          const charged = powerCharged(doc);
          const chargeOpen = level >= DAILY_UNLOCK_LEVELS.charge;
          const locked = lockedDailyThings(doc);
          const earnedText = earned.total > 0
            ? `You earned ${earned.total} attack${earned.total === 1 ? '' : 's'} today from ${earned.items.map((i) => i.label).join(', ')}.`
            : 'Log a check-in, sleep, cardio, a balance hold, a daily quest, a rest day, or a workout to earn attacks today.';
          // Combat cut (Derek, Nov 28, 2026): the Combat explainer is
          // exactly two lines. Line 1 is the boss round, the spells
          // with their mana costs and damage ranges, and the mana pool.
          // Line 2 is attacks earned today, the Power Strike charge
          // meter with its Level lock, and every other daily level
          // lock. Damage still varies a little each time, and spells
          // still never block a workout, quest, check-in, or retest.
          // Power Strike is named in line 1 at every level because
          // the charge meter in line 2 already talks about it.
          const spellList = mySpells.length
            ? mySpells.map((s) => `${s.name} (${s.cost} mana, ${spellDamageRange(doc, s)} damage)`).join(', ')
            : 'no spells equipped yet';
          return (
            <>
              <p>A boss round is a practice fight at the end of a land, plus a review retest when you get there. Win the round, do the retest, and the next land opens. Attack with your equipped spells: {spellList}. Weapon: {weaponStats.name} ({weaponStatsLine(weaponStats)}). Mana: {doc.mana}/10, refills daily. Damage varies a little each time, and Speed can land a crit for extra. Equip spells in Gear, under Customize guardian.</p>
              <p className="small muted">{JARGON_GLOSSES.mana} {JARGON_GLOSSES.hp}</p>
              <p className="small"><strong>Attacks left today: {castsLeftToday(doc)}.</strong> Each cast uses 1 attack. <strong>{chargeOpen ? `Power Strike charge: ${charge} of 5.` : `Power Strike charge unlocks at Level ${DAILY_UNLOCK_LEVELS.charge}.`}</strong> {earnedText} {chargeOpen ? (charged ? 'Power Strike is charged, free to use once.' : charge === 5 && powerChargeUsedToday(doc) >= 1 ? 'The free hit is used for today. The meter keeps filling.' : 'Each daily thing adds charge. At 5, Power Strike costs no mana.') : 'Daily things still earn attacks and mana. They just do not fill a charge meter yet.'}{locked.length > 0 ? ` ${locked.map((t) => `${t.label} unlocks at Level ${t.level}`).join('. ')}.` : ''} Spells never block a workout, quest, check-in, or retest.</p>
            </>
          );
        })()}
        <p><strong>What to do here:</strong> {bossBeaten ? 'This boss is beaten. Pick another boss below, or keep training for the next land.' : !bossUnlocked ? 'This boss round is locked. Keep training and it will open. Nothing here blocks your workouts.' : castsLeftToday(doc) <= 0 ? 'You have used today\'s attacks. Log a check-in, sleep, cardio, or a workout tomorrow to earn more. Your workouts still count today.' : 'Tap one spell button below to attack. Each tap uses 1 attack for today, so tap once and read the result.'}</p>
        <div key={lastDamage ? lastDamage.key : 'boss'} className={lastDamage && !doc.reducedMotion ? 'combat-boss-shake' : undefined} style={{ position: 'relative' }}>
          {bossRow(boss)}
          {lastDamage && (
            <span className="combat-damage-pop" aria-hidden>
              -{lastDamage.dealt}{lastDamage.crit ? ' CRIT' : ''}
            </span>
          )}
        </div>
        <p className="small"><strong>{bossBeaten || !bossUnlocked ? 'Viewing:' : 'Attacking:'}</strong> {bossBeaten || bossUnlocked ? boss.name : '???'}. {bossBeaten ? 'Already beaten.' : bossUnlocked ? `${bossHp} of ${boss.maxHp} HP left.` : '??? HP · Locked. Keep training and this round will open.'} Attacks left today: {castsLeftToday(doc)}.</p>
        {(bossBeaten || !bossUnlocked) && firstOpen.id !== boss.id && bossUnlockedForDoc(doc, firstOpen) && hpOf(firstOpen) > 0 && (
          <p>
            <button className="primary" onClick={() => { setSelectedBoss(firstOpen.id); setBossHit(`Now attacking: ${firstOpen.name}. Tap one spell button below to attack.`); }}>
              Attack the open boss: {firstOpen.name}
            </button>
          </p>
        )}
        {mySpells.length === 0 && (
          <div>
            <p>No spells yet, because no guardian class is picked. Pick your guardian and your class spells show here.</p>
            <button className="primary" onClick={() => go('gear')}>Pick my guardian in Gear</button>
          </div>
        )}
        {bossUnlocked && !bossBeaten && (
          <div className="card" style={{ margin: '12px 0', padding: 14 }} aria-live="polite">
            <p style={{ margin: '0 0 6px' }}>
              <strong>{preview.telegraph.icon} {preview.telegraph.title}.</strong> {preview.telegraph.line}
            </p>
            <p className="small" style={{ margin: '0 0 8px' }}>
              Combo: {preview.combo} cast day{preview.combo === 1 ? '' : 's'} in a row
              {preview.comboBonus > 0 ? ` (+${preview.comboBonus} damage on your first cast today)` : ' (bonus starts at 3 days)'}.
              {preview.companionName ? ` ${preview.companionName} assists your first cast today (+${preview.companionDamage}).` : ''}
              {preview.terrainLine ? ` ${preview.terrainLine} (+${preview.terrainDamage} on your first cast today).` : terrain ? ` ${boss.land} wakes up with ${terrain.dailyLabel} today (+${terrain.damage} on your first cast).` : ''}
              {' '}Bonuses are capped, so showing up daily beats tapping more.
            </p>
            <div className="row">
              <button
                aria-pressed={braced}
                onClick={() => { setBraced((v) => !v); if (!braced) setCastAction('block'); }}
                style={braced ? { background: '#124571', color: '#fff' } : {}}
              >
                {braced ? 'Braced: shield up for your next cast' : 'Brace: raise your shield for the next cast'}
              </button>
              <button
                aria-pressed={Boolean(doc.combatSound)}
                onClick={() => update((d) => { d.combatSound = !d.combatSound; })}
              >
                Combat sound: {doc.combatSound ? 'on' : 'off'}
              </button>
              <button
                aria-pressed={Boolean(doc.combatHaptics)}
                onClick={() => update((d) => { d.combatHaptics = !d.combatHaptics; })}
              >
                Vibration: {doc.combatHaptics ? 'on' : 'off'}
              </button>
            </div>
            <p className="small muted" style={{ margin: '8px 0 0' }}>
              Brace is a calm tap, never a reflex test. Sound and vibration are off until you turn them on, and vibration does nothing on iPhone Safari.
            </p>
          </div>
        )}
        {bossUnlocked && !bossBeaten && castsLeftToday(doc) <= 0 && (
          <p className="small">{retryLine(boss.name, bossHp, boss.maxHp)}</p>
        )}
        <div className="row">
          {mySpells.map((s) => {
            // Power Strike at full charge costs no mana, once. Every
            // other spell pays its cost. canCastSpell gates the cast on
            // the boss week and phase, attacks left today, and mana;
            // recordCast applies it. No hand-rolled mana, HP, or XP:
            // cast XP pays on the first cast of the day only, and that
            // first-cast bonus is Ember's bonus, never per tap.
            const isChargedStrike = s.id === 'second-wind' && powerCharged(doc);
            const costOverride = isChargedStrike ? 0 : undefined;
            const verdict = canCastSpell(doc, s, boss, costOverride);
            const reason = !bossUnlocked && !bossBeaten
              ? 'This boss round is locked. Keep training and it will open. Nothing here blocks your workouts.'
              : verdict.reason;
            return (
              <span key={s.id}>
                <button
                  disabled={!verdict.ok || castLock}
                  aria-describedby={!verdict.ok ? `spell-reason-${s.id}` : undefined}
                  style={{ maxWidth: '100%', whiteSpace: 'normal', overflowWrap: 'anywhere' }}
                  onClick={() => {
                    if (castLock) return;
                    setCastLock(true);
                    window.setTimeout(() => setCastLock(false), 800);
                    let result: ReturnType<typeof recordCast> = null;
                    let larkBonus = false;
                    update((d) => {
                      result = recordCast(d, s, boss, { costOverride, braced });
                      if (!result) return;
                      if (isChargedStrike) {
                        const today = todayDayKey();
                        d.powerChargeUsed = d.powerChargeUsedDay === today ? (d.powerChargeUsed || 0) + 1 : 1;
                        d.powerChargeUsedDay = today;
                      }
                      larkBonus = result.beaten && met.has('lark');
                      if (larkBonus) d.xp += 5;
                    });
                    if (!result) {
                      setBossHit(reason);
                      return;
                    }
                    const cast = result as NonNullable<ReturnType<typeof recordCast>>;
                    const xpText = cast.xp > 0
                      ? (met.has('ember') ? ` Ember cheers you on (+${cast.xp} XP).` : ` +${cast.xp} XP for your first cast today.`)
                      : '';
                    const critText = cast.crit ? ` Critical hit. ${cast.weaponName} Speed landed it extra hard.` : '';
                    const manaText = cast.manaRefunded > 0 ? ` ${cast.manaRefunded} mana came back.` : '';
                    const bonusText = cast.bonusLines.length > 0 ? ` Bonuses: ${cast.bonusLines.join(', ')}.` : '';
                    const blockText = cast.blockedHeavy ? ' You braced and blocked the heavy hit.' : cast.comboReset ? ' The heavy hit restarted your combo counter. Nothing else was lost, and your health bar is untouched.' : '';
                    const victoryText = cast.beaten ? ` Victory reward: +${cast.victoryXp} XP and +${cast.victoryMana} mana for the road ahead.` : '';
                    const retryText = !cast.beaten && cast.castsLeft <= 0 ? ` ${retryLine(boss.name, cast.newHp, boss.maxHp)}` : '';
                    setBraced(false);
                    setLastDamage({ dealt: cast.dealt, crit: cast.crit, key: Date.now() });
                    playCombatCue(cast.beaten ? 'victory' : cast.blockedHeavy ? 'block' : cast.crit ? 'crit' : 'cast', Boolean(doc.combatSound), Boolean(doc.combatHaptics));
                    setBossHit(
                      cast.beaten
                        ? `${boss.name} beaten. You move on to the next land.${critText}${bonusText}${blockText}${victoryText}${manaText}${larkBonus ? ' Lark sings (+5 XP).' : ''}${xpText} Attacks left today: ${cast.castsLeft}.`
                        : `${s.name} dealt ${cast.dealt} damage.${critText}${bonusText}${blockText} Boss took ${cast.dealt} damage, ${cast.newHp} of ${boss.maxHp} HP left.${isChargedStrike ? ' Power Strike was charged, so it cost no mana.' : ''}${manaText}${xpText} Attacks left today: ${cast.castsLeft}.${retryText}`,
                    );
                    const castAct: PuppetAction = cast.beaten ? 'cheer'
                      : s.rarity === 'Legendary' || s.rarity === 'Mythical' ? 'levelup'
                      : doc.guardian?.classId === 'Ranger' ? 'bow-draw' : doc.guardian?.classId === 'Spellweaver' ? 'cast' : 'shield-slam';
                    if (cast.blockedHeavy && !cast.beaten) {
                      setCastAction('block');
                      window.setTimeout(() => setCastAction(castAct), 900);
                    } else {
                      setCastAction(castAct);
                    }
                    // 2 whole animation loops each (cheer 0.9s, bow-draw
                    // 1.8s, cast 1.7s, shield-slam 1.5s): a single 3200ms
                    // timeout cut every one mid-pose (audit3 slice C).
                    window.setTimeout(() => setCastAction(null), (cast.blockedHeavy && !cast.beaten ? 900 : 0) + (castAct === 'cheer' ? 1800 : castAct === 'bow-draw' ? 3600 : castAct === 'cast' ? 3400 : 3000));
                    toast(cast.beaten ? `${boss.name} beaten.` : cast.crit ? `${s.name} crit for ${cast.dealt}.` : `${s.name} cast.`);
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <SpellIcon spell={s} size={34} />
                    <span>{suggestedSpellId === s.id ? 'Suggested: ' : ''}{s.name} · {s.rarity} ({isChargedStrike ? 'charged, free' : `${s.cost} mana`}, {spellDamageRange(doc, s)} damage{s.cooldownDays ? `, rests ${s.cooldownDays} day${s.cooldownDays === 1 ? '' : 's'}` : ''})</span>
                  </span>
                </button>
                {!verdict.ok && <span id={`spell-reason-${s.id}`} className="small muted" style={{ display: 'block', maxWidth: 260 }}>{reason}</span>}
              </span>
            );
          })}
        </div>
        {bossHit && <p className="ok" role="status" aria-live="polite">{bossHit}</p>}
        <p className="small muted">Your class: {doc.guardian?.classId || 'not picked yet'}. {CLASSES.find((c) => c.id === doc.guardian?.classId)?.description || ''}</p>
        <button onClick={() => setShowAllBosses((v) => !v)}>{showAllBosses ? 'Hide boss rounds' : 'Show boss rounds ahead'}</button>
        {showAllBosses && <p className="small muted">Locked rounds show as ??? with a silhouette. Their names, lands, and health appear when they open.</p>}
        {showAllBosses && otherBosses.map((r) => bossRow(r))}
      </details>

      {/* Collapse (Derek, Nov 27, 2026): "Your road ahead" starts
          collapsed behind Show more. Combat starts closed too (Nov 28, 2026). */}
      <details className="card" id="road-ahead">
        <summary>
          <strong>Your road ahead</strong>
        </summary>
        <p className="small muted">Each stretch is different: a new goal, a new land, new boss rounds, and new companions. A new stretch only opens after the last stretch's retest.</p>
        {stretchBlock(currentStretch)}
        <p><strong>Keep going.</strong> When this stretch ends, the next one opens with a new goal and a new land. The road keeps going. There is no finish line here.</p>
      </details>

      {/* Tier 3, item 26: the "Your guardian" card is deleted. It was
          the third large avatar on the tab (also on Gear and Today),
          and its caption and class text already live in the Combat
          footer above and in the Armor vault. */}

      {/* Collapse (Derek, Nov 27, 2026): "The story" starts collapsed
          behind Show more. Combat starts closed too (Nov 28, 2026). */}
      <details className="card">
        <summary>
          <strong>The story</strong>
        </summary>
        <p>{STORY.firstLine}</p>
        {!doc.storySkipped && (
          <>
            <button onClick={() => setShowStory((v) => !v)}>{showStory ? 'Hide the story' : 'Read the story'}</button>
            {showStory && STORY.expanded.map((p, i) => <p key={i}>{p}</p>)}
            <button
              onClick={() => update((d) => { d.storySkipped = true; })}
              style={{ marginLeft: 8 }}
            >
              Skip the story
            </button>
          </>
        )}
        {doc.storySkipped && (
          <p className="muted small">
            Story skipped. You can still read it here any time.{' '}
            <button onClick={() => update((d) => { d.storySkipped = false; })}>Read the story</button>
          </p>
        )}
      </details>

      {/* Collapse (Derek, Nov 27, 2026): "Your companions, in full"
          starts collapsed behind Show more. The map and Combat stay
          open. */}
      <details className="card" id="companions">
        <summary>
          <strong>Your companions, in full</strong>
        </summary>
        <p className="small muted">People and animals you befriend along the road, one at a time as you get further. Bosses are not companions. They are challenges you beat.</p>
        {visibleCompanions.map((c) => creatureRow(c))}
        {showAllCompanions && hiddenCompanions.map((c) => creatureRow(c))}
        {hiddenCompanions.length > 0 && (
          <button onClick={() => setShowAllCompanions((v) => !v)}>{showAllCompanions ? 'Hide companions' : `Show all companions (${hiddenCompanions.length} more)`}</button>
        )}
      </details>

      {/* Collapse (Derek, Nov 28, 2026): "How it all fits together"
          starts collapsed behind Show more. Combat starts closed too (Nov 28, 2026). */}
      <details className="card">
        <summary>
          <strong>How it all fits together</strong>
        </summary>
        <p>1. Assessment draws your map. 2. Correctives clear the path. 3. Workouts move you through the lands. 4. Retests open the next castle. 5. After Week 12, pick a new goal and start the next stretch.</p>
        {/* Tier 3, item 24: the "Phases 1 to 5" details are deleted.
            They duplicated Today "Your plan" and Train. */}
      </details>
      <BackToTop />
    </div>
  );
}
