// Custom guardian emotes: the client's own guardian face, drawn in the
// same flat style as GuardianAvatar (skin circle, dark dot eyes, strong
// brows, thin mouth — no white sclera, no realistic nose or ears, no
// generic emoji). One row of 6, used in Message Derek on Today, and
// shown to Derek in Coach. The message body always carries a plain-text
// fallback ("Sent an emote: Celebrate") so the emote still reads if the
// face ever fails to render.
import type { GuardianState } from '../lib/store';
import { HAIR_COLOR_HEX, HAIR_WITH_BEARD, SKIN_HEX, hairColorFor, hairForLook } from '../lib/guardianOptions';

export type EmoteId = 'celebrate' | 'determined' | 'tired' | 'strong' | 'struggling' | 'thumbs-up';

export interface EmoteDef {
  id: EmoteId;
  label: string;
  // Plain words for the message body and for Derek in Coach.
  text: string;
}

export const EMOTES: EmoteDef[] = [
  { id: 'celebrate', label: 'Celebrate', text: 'Celebrate. I did it!' },
  { id: 'determined', label: 'Determined', text: 'Determined. Ready to go.' },
  { id: 'tired', label: 'Tired', text: 'Tired. I need a rest day.' },
  { id: 'strong', label: 'Strong', text: 'Strong. Feeling powerful today.' },
  { id: 'struggling', label: 'Struggling', text: 'Struggling. Today is hard.' },
  // "Good job" did not make sense (Derek, Nov 25): the client sends
  // these emotes TO Derek, so praising him is backwards, and the old
  // face was the angry Determined brows with a thumb blob on the
  // cheek. "Proud" keeps the thumbs-up praise, pointed at the
  // client's own work. The id stays 'thumbs-up' so stored profiles
  // and Coach messages keep working.
  { id: 'thumbs-up', label: 'Proud', text: 'Proud. I am proud of how that went.' },
];

export function emoteById(id: string | undefined): EmoteDef | undefined {
  return EMOTES.find((e) => e.id === id);
}

const DARK = '#1c2b3a';

function shade(hex: string, amount: number): string {
  const n = hex.replace('#', '');
  const num = parseInt(n, 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amount));
  const b = Math.min(255, Math.max(0, (num & 0xff) + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}
const MOUTH = '#6b4a3a';
const GOLD = '#c9a227';

// The face is the guardian's own: Female gets slimmer brows and lashes,
// Male gets thick brows, and bearded Male styles get the same narrow
// chin crescent the avatar has (never a bib).
function faceFor(guardian: GuardianState | null): { female: boolean; bearded: boolean; hair: string } {
  // Same defaults as GuardianAvatar: no look saved means Female, and
  // the beard styles are the HAIR_WITH_BEARD ids ('ShortBeard', not the
  // 'Short+beard' label this used to test, which never matched).
  const female = guardian?.look !== 'Male';
  const hair = hairForLook(guardian?.look, guardian?.hair);
  const bearded = !female && HAIR_WITH_BEARD.includes(hair);
  return { female, bearded, hair };
}

export default function GuardianEmote({ emote, guardian, size = 44 }: { emote: EmoteId; guardian?: GuardianState | null; size?: number }) {
  const { female, bearded, hair } = faceFor(guardian ?? null);
  const tone = guardian?.skinColor ?? 'Light';
  const skin = SKIN_HEX[tone] ?? '#f7d9ae';
  const darkSkin = tone === 'Brown' || tone === 'Deep';
  const browW = female ? 1.4 : 2;
  const hairPal = HAIR_COLOR_HEX[hairColorFor(guardian?.hairColor)];
  const browStroke = shade(hairPal[0], -62);
  const beardFill = shade(hairPal[0], -28);
  const mouthStroke = darkSkin ? '#a85a44' : MOUTH;
  const faceStroke = darkSkin ? '#e5b183' : '#c0a277';
  const dotEyes = emote === 'determined' || emote === 'strong' || emote === 'struggling' || emote === 'thumbs-up';
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      role="img"
      aria-label={emoteById(emote)?.label || 'Emote'}
      style={{ flexShrink: 0 }}
    >
      {/* Face. */}
      <circle cx="24" cy="26" r="18" fill={skin} stroke={faceStroke} strokeWidth="1.2" />
      {/* Hair cap over the face (it used to be drawn first, so the face
          circle covered all but a sliver and every emote looked bald).
          Bald gets no cap. */}
      {hair === 'Curly' ? (
        <g fill={hairPal[0]}>
          {(female
            ? [[10, 14, 6], [17, 9, 6.5], [24, 7.5, 7], [31, 9, 6.5], [38, 14, 6], [7.5, 22, 5.5], [40.5, 22, 5.5], [8.5, 30, 5], [39.5, 30, 5]]
            : [[11, 13, 5.5], [18, 8.5, 6], [25, 7.5, 6], [32, 9, 5.5], [37.5, 14, 5], [8.5, 20, 4.5], [39.5, 20, 4.5]]
          ).map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={cy} r={r} />)}
        </g>
      ) : hair !== 'Bald' && (
        <g fill={hairPal[0]}>
          <path d={hair === 'Buzz'
            ? "M7.5 21 Q8.5 8.5 24 8.5 Q39.5 8.5 40.5 21 Q36 13 24 13 Q12 13 7.5 21 Z"
            : "M6.5 24 Q7 7 24 7 Q41 7 41.5 24 Q37 14.5 24 14.5 Q11 14.5 6.5 24 Z"} />
          {(hair === 'Long' || hair === 'ShortBob') && (
            <g>
              <path d={`M6.5 20 Q4.5 34 8 42 L13 42 Q10.5 30 11 20 Z`} />
              <path d={`M41.5 20 Q43.5 34 40 42 L35 42 Q37.5 30 37 20 Z`} />
            </g>
          )}
          {hair === 'Ponytail' && <path d="M38 12 Q46 20 44 36 Q42 42 38.5 40 Q41 26 36 16 Z" />}
          {hair === 'Braided' && [0, 1, 2, 3].map((k) => (
            <circle key={k} cx={42 + (k % 2 ? -1.2 : 1.2)} cy={22 + k * 5.5} r={3.4 - k * 0.3} />
          ))}
          {(hair === 'Bun' || hair === 'Topknot' || hair === 'ManBun') && (
            <circle cx="24" cy={hair === 'Bun' ? 6.5 : 4.5} r={hair === 'Bun' ? 5.5 : 5} />
          )}
        </g>
      )}
      {darkSkin && dotEyes && (
        <g fill="#ffe3c2">
          <circle cx="16" cy="25.5" r="2.7" />
          <circle cx="32" cy="25.5" r="2.7" />
        </g>
      )}
      {/* Beard: a thin crescent hugging the chin only (top ~y38, chin y44),
          so the mouth at y33 stays clear. The first version sat at y33.5
          and filled the whole lower face like a second mouth. */}
      {bearded && (
        <path d="M16 40 Q16 43.5 24 44 Q32 43.5 32 40 Q28 42 24 42 Q20 42 16 40 Z" fill={beardFill} stroke={shade(hairPal[1], -20)} strokeWidth="0.8" />
      )}
      {emote === 'celebrate' && (
        <g>
          {/* Happy closed eyes, big open smile, gold star above. */}
          <path d="M13 25 Q16.5 21.5 20 25 M28 25 Q31.5 21.5 35 25" fill="none" stroke={DARK} strokeWidth="2" strokeLinecap="round" />
          <path d="M17 30 Q24 38 31 30 Q24 33.5 17 30 Z" fill={mouthStroke} />
          <path d="M24 1 L25.2 4 L28.5 4 L26 6 L27 9.2 L24 7.2 L21 9.2 L22 6 L19.5 4 L22.8 4 Z" fill={GOLD} />
        </g>
      )}
      {emote === 'determined' && (
        <g>
          {/* The guardian's own face: brows angled down, dot eyes, firm straight mouth. */}
          <path d="M12.5 20 L19 22.5 M29 22.5 L35.5 20" fill="none" stroke={browStroke} strokeWidth={browW} strokeLinecap="round" />
          <circle cx="16" cy="25.5" r="2.2" fill={DARK} />
          <circle cx="32" cy="25.5" r="2.2" fill={DARK} />
          <path d="M20.5 33 L27.5 33" fill="none" stroke={mouthStroke} strokeWidth="1.4" strokeLinecap="round" />
        </g>
      )}
      {emote === 'tired' && (
        <g>
          {/* Half-closed eyes, flat tired mouth, small "Z". */}
          <path d="M13 24.5 L19 24.5 M29 24.5 L35 24.5" fill="none" stroke={DARK} strokeWidth="2" strokeLinecap="round" />
          <path d="M13 24.5 Q16 27 19 24.5 M29 24.5 Q32 27 35 24.5" fill="none" stroke={DARK} strokeWidth="1.4" strokeLinecap="round" />
          <path d="M20.5 33.5 L27.5 33.5" fill="none" stroke={mouthStroke} strokeWidth="1.4" strokeLinecap="round" />
          <text x="38" y="12" fontSize="9" fill="#124571" fontWeight="700">Z</text>
        </g>
      )}
      {emote === 'strong' && (
        <g>
          {/* Big grin, one brow raised, determined eyes. */}
          <path d="M12.5 19 L19 22 M29 22.5 L35.5 21" fill="none" stroke={browStroke} strokeWidth={browW} strokeLinecap="round" />
          <circle cx="16" cy="25.5" r="2.2" fill={DARK} />
          <circle cx="32" cy="25.5" r="2.2" fill={DARK} />
          <path d="M17 30 Q24 37 31 30 Q24 33 17 30 Z" fill="#fff" stroke={mouthStroke} strokeWidth="1.2" />
        </g>
      )}
      {emote === 'struggling' && (
        <g>
          {/* Worried brows raised in the middle, downturned mouth, small tear. */}
          <path d="M12.5 22 L19 19.5 M29 19.5 L35.5 22" fill="none" stroke={browStroke} strokeWidth={browW} strokeLinecap="round" />
          <circle cx="16" cy="25.5" r="2.2" fill={DARK} />
          <circle cx="32" cy="25.5" r="2.2" fill={DARK} />
          <path d="M20 34 Q24 31 28 34" fill="none" stroke={mouthStroke} strokeWidth="1.4" strokeLinecap="round" />
          <path d="M35 28 Q37 31.5 35 33.5 Q33 31.5 35 28 Z" fill="#4a90c2" />
        </g>
      )}
      {emote === 'thumbs-up' && (
        <g>
          {/* Proud: happy brows raised (not the angry down-angle the old
              version copied from Determined), big open smile, and a
              clear thumbs-up hand: a fist with the thumb up on top,
              bottom right, outlined dark so it reads against the face
              instead of blending into the cheek like the old blob. */}
          <path d="M12.5 18 L19 16.5 M29 16.5 L35.5 18" fill="none" stroke={browStroke} strokeWidth={browW} strokeLinecap="round" />
          <circle cx="16" cy="25.5" r="2.2" fill={DARK} />
          <circle cx="32" cy="25.5" r="2.2" fill={DARK} />
          <path d="M17 30 Q24 38 31 30 Q24 33.5 17 30 Z" fill={mouthStroke} />
          {/* One silhouette: the thumb grows out of the top of the fist,
              no dividing line between them, so it cannot read as a
              handle on a bag (the v1/v2 two-shape versions did). */}
          <path
            d="M32 45 L32 40 Q32 37 35 37 L35 33 Q35 30.5 38.5 30.5 Q42 30.5 42 33 L42 37 L43 37 Q46 37 46 40 L46 45 Z"
            fill={skin}
            stroke={darkSkin ? '#ffe3c2' : DARK}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path d="M35 41.5 L43 41.5" fill="none" stroke={faceStroke} strokeWidth="0.8" strokeLinecap="round" />
        </g>
      )}
      {female && emote !== 'celebrate' && (
        <g>
          {/* Small lashes, Female only, kept off the celebrate face where the eyes are closed. */}
          <path d="M14.5 23.5 L13 21.5 M33.5 23.5 L35 21.5" fill="none" stroke={DARK} strokeWidth="1" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
