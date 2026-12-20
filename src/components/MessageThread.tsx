// Text-like chat thread (Dec 20, 2026), shared by the client's
// Message Derek card and Derek's Coach view so both sides read the
// same conversation the same way: bubbles in time order, day
// separators, timestamps, seen receipts, and context cards pinned
// above the bubble they belong to. Inline styles on purpose: the
// thread must look right even inside a collapsed card, and it adds
// no global CSS for other batches to collide with.

import { useEffect, useRef } from 'react';
import type { ProfileDoc } from '../lib/store';
import { threadBubbles, type ThreadBubble } from '../lib/thread';
import GuardianEmote from './GuardianEmote';

function dayLabel(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const today = new Date();
  const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(d, today)) return 'Today';
  if (sameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function timeLabel(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

const KIND_LABEL: Record<string, string> = {
  question: 'Question',
  'video-call-request': 'Video call request',
  nudge: 'Note from Derek',
};

export default function MessageThread({
  doc,
  perspective,
  pinnedContext,
  emptyText,
}: {
  doc: ProfileDoc;
  /** Whose screen this is: their own bubbles sit on the right. */
  perspective: 'client' | 'coach';
  /** Live context card pinned at the top, e.g. assessment waiting. */
  pinnedContext?: { title: string; detail?: string } | null;
  emptyText: string;
}) {
  const bubbles = threadBubbles(doc);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Text threads open at the newest message.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [bubbles.length]);

  let lastDay = '';
  const rows: React.ReactNode[] = [];
  bubbles.forEach((b: ThreadBubble, i: number) => {
    const day = dayLabel(b.date);
    if (day && day !== lastDay) {
      lastDay = day;
      rows.push(
        <div key={`day-${b.key}`} style={{ textAlign: 'center', margin: '10px 0 6px' }}>
          <span className="small muted" style={{ background: '#eef3f8', borderRadius: 999, padding: '2px 10px' }}>{day}</span>
        </div>,
      );
    }
    const mine = b.from === perspective;
    const isLastMine = mine && !bubbles.slice(i + 1).some((x) => x.from === b.from);
    rows.push(
      <div key={b.key} style={{ display: 'flex', flexDirection: 'column', alignItems: mine ? 'flex-end' : 'flex-start', margin: '4px 0' }}>
        {b.context && (
          <div
            style={{
              maxWidth: '88%', background: '#fff8e1', border: '1px solid #e3c766',
              borderRadius: 12, padding: '8px 12px', marginBottom: 4,
            }}
          >
            <p className="small" style={{ margin: 0 }}><strong>{b.context.title}</strong></p>
            {b.context.detail && <p className="small muted" style={{ margin: '2px 0 0' }}>{b.context.detail}</p>}
          </div>
        )}
        <div
          style={{
            maxWidth: '88%',
            background: mine ? '#124571' : '#eef3f8',
            color: mine ? '#fff' : 'inherit',
            borderRadius: mine ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
            padding: '9px 13px',
            overflowWrap: 'anywhere',
            whiteSpace: 'pre-wrap',
          }}
        >
          {KIND_LABEL[b.kind] && (
            <p className="small" style={{ margin: '0 0 2px', fontWeight: 700, opacity: 0.85 }}>{KIND_LABEL[b.kind]}</p>
          )}
          {b.emote && (
            <div style={{ marginBottom: 4 }}>
              <GuardianEmote emote={b.emote as never} guardian={doc.guardian} size={44} />
            </div>
          )}
          <p style={{ margin: 0 }}>{b.body}</p>
          {b.kind === 'video-call-request' && b.callStatus === 'confirmed' && b.callTime && (
            <p className="small" style={{ margin: '4px 0 0', fontWeight: 700 }}>Confirmed: {b.callTime}. Derek sends the call link.</p>
          )}
          {b.kind === 'video-call-request' && b.callStatus !== 'confirmed' && (
            <p className="small" style={{ margin: '4px 0 0', opacity: 0.85 }}>Waiting for Derek to set a time.</p>
          )}
          {b.hasVideo && (
            <p className="small" style={{ margin: '4px 0 0', opacity: 0.85 }}>Form-check video attached.</p>
          )}
        </div>
        <p className="small muted" style={{ margin: '2px 6px 0' }}>
          {b.from === 'coach' ? 'Derek' : perspective === 'coach' ? 'Client' : 'You'}
          {timeLabel(b.date) ? ` · ${timeLabel(b.date)}` : ''}
          {isLastMine ? (b.seen ? ' · Seen' : ' · Sent') : ''}
        </p>
      </div>,
    );
  });

  return (
    <div>
      {pinnedContext && (
        <div style={{ background: '#fff8e1', border: '1px solid #e3c766', borderRadius: 12, padding: '8px 12px', margin: '8px 0' }}>
          <p className="small" style={{ margin: 0 }}><strong>{pinnedContext.title}</strong></p>
          {pinnedContext.detail && <p className="small muted" style={{ margin: '2px 0 0' }}>{pinnedContext.detail}</p>}
        </div>
      )}
      {bubbles.length === 0 ? (
        <p className="small muted">{emptyText}</p>
      ) : (
        <div
          ref={scrollRef}
          role="log"
          aria-label="Messages"
          style={{ maxHeight: 420, overflowY: 'auto', padding: '4px 2px', WebkitOverflowScrolling: 'touch' }}
        >
          {rows}
        </div>
      )}
    </div>
  );
}
