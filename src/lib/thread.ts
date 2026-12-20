// Chat thread model (Dec 20, 2026). Derek asked whether client
// messages should work like a text thread. Answer built here: one
// thread per client, bubbles in time order, built from the records
// that already exist so no profile migration is needed:
//
// - Client messages/questions/call requests/emotes are client
//   bubbles (sender undefined on old records reads as client).
// - A legacy coachReply on a client message renders as a Derek
//   bubble right after it, dated repliedAt.
// - Derek's new bubbles are messages with sender:'coach', written
//   only through Coach (server-pinned against client forgery).
// - Nudges render as Derek bubbles too, so there is one place to
//   read everything Derek sent, not two.
//
// Read state: readByClientAt / readByCoachAt stamps. This also
// fixes the old client unread count, which tested
// `coachReply && !repliedAt` even though repliedAt is always set
// with the reply, so a Derek reply never counted as unread.

import type { ClientMessage, ProfileDoc } from './store';

export interface ThreadBubble {
  /** Stable render key. */
  key: string;
  /** Source message id, when the bubble came from doc.messages. */
  messageId?: string;
  from: 'client' | 'coach';
  body: string;
  date: string;
  kind: ClientMessage['kind'] | 'nudge';
  emote?: string;
  context?: ClientMessage['context'];
  callStatus?: ClientMessage['callStatus'];
  callTime?: string;
  hasVideo?: boolean;
  /** The other side has opened the thread since this bubble. */
  seen: boolean;
}

function timeOf(iso: string): number {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : 0;
}

/** Every bubble in the conversation, oldest first (text order). */
export function threadBubbles(doc: ProfileDoc): ThreadBubble[] {
  const out: ThreadBubble[] = [];
  for (const m of doc.messages || []) {
    if (!m || typeof m.body !== 'string') continue;
    const fromCoach = m.sender === 'coach';
    out.push({
      key: m.id,
      messageId: m.id,
      from: fromCoach ? 'coach' : 'client',
      body: m.body,
      date: m.date,
      kind: m.kind,
      emote: m.emote,
      context: m.context,
      callStatus: m.callStatus,
      callTime: m.callTime,
      hasVideo: !!m.video,
      // A client bubble is seen once Derek opened the client or
      // replied to it; a Derek bubble once the client opened the
      // thread after it arrived.
      seen: fromCoach ? !!m.readByClientAt : !!m.readByCoachAt || !!m.coachReply,
    });
    if (m.coachReply) {
      out.push({
        key: `${m.id}-reply`,
        messageId: m.id,
        from: 'coach',
        body: m.coachReply,
        date: m.repliedAt || m.date,
        kind: 'message',
        seen: !!m.readByClientAt,
      });
    }
  }
  for (const n of doc.nudges || []) {
    if (!n || typeof n.text !== 'string') continue;
    out.push({
      key: `nudge-${n.id}`,
      from: 'coach',
      body: n.text,
      date: (n as { date?: string; createdAt?: string }).date
        || (n as { createdAt?: string }).createdAt
        || '',
      kind: 'nudge',
      seen: !!n.read,
    });
  }
  // Stable chronological order; same-instant bubbles keep record
  // order so a reply never jumps above its question.
  return out
    .map((b, i) => ({ b, i }))
    .sort((a, z) => timeOf(a.b.date) - timeOf(z.b.date) || a.i - z.i)
    .map(({ b }) => b);
}

/** Derek bubbles the client has not opened the thread to see. */
export function clientUnreadCount(doc: ProfileDoc): number {
  return threadBubbles(doc).filter((b) => b.from === 'coach' && !b.seen).length;
}

/** Client bubbles Derek has not opened this client to see. */
export function coachUnreadCount(doc: ProfileDoc): number {
  return threadBubbles(doc).filter((b) => b.from === 'client' && !b.seen).length;
}

/** Last bubble for inbox previews, or null for an empty thread. */
export function lastBubble(doc: ProfileDoc): ThreadBubble | null {
  const all = threadBubbles(doc);
  return all.length ? all[all.length - 1] : null;
}

/** Stamp every Derek bubble read (client opened the thread). */
export function markThreadReadByClient(doc: ProfileDoc, now = new Date().toISOString()): boolean {
  let changed = false;
  for (const m of doc.messages || []) {
    if ((m.sender === 'coach' || m.coachReply) && !m.readByClientAt) {
      m.readByClientAt = now;
      changed = true;
    }
  }
  for (const n of doc.nudges || []) {
    if (!n.read) {
      n.read = true;
      changed = true;
    }
  }
  return changed;
}

/** Stamp every client bubble read (Derek opened this client). */
export function markThreadReadByCoach(doc: ProfileDoc, now = new Date().toISOString()): boolean {
  let changed = false;
  for (const m of doc.messages || []) {
    if (m.sender !== 'coach' && !m.readByCoachAt) {
      m.readByCoachAt = now;
      changed = true;
    }
  }
  return changed;
}

/** Quick replies: tap fills the composer, never auto-sends, so a
 * mistap cannot send words the sender did not mean. */
export const CLIENT_QUICK_REPLIES = [
  'How is my form looking?',
  'I need an easier option for a move.',
  'Something hurts. Can we look at it?',
  'Can we talk this week?',
] as const;

export const COACH_QUICK_REPLIES = [
  'Nice work this week. Keep doing what you are doing.',
  'Send me a short form-check video of that move.',
  'Let us cover this at your weekly check-in.',
  'Stop that move for now. Tell me how it feels tomorrow.',
] as const;

/** Guardrail copy, one wording everywhere the thread appears.
 * Messaging is for the weekly check-in, not unlimited live chat,
 * Phone notifications are optional and off until the client
 * turns them on in Settings; without them the thread only
 * updates when the app is opened. */
export const THREAD_GUARDRAIL_CLIENT =
  'This works like a text thread, but it is not live chat. Send questions here for your weekly check-in. Derek replies within one business day. If you turned phone notifications on in Settings, your phone can buzz when Derek replies. If not, check back here for his reply.';

export const THREAD_GUARDRAIL_COACH =
  'One thread per client. Clients are told this is for their weekly check-in, you reply within one business day, and phone notifications only buzz clients who turned them on in Settings. Opening a client marks their messages seen.';
