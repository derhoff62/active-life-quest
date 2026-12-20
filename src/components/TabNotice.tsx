// A notice at the top of a tab, in plain words, with a button that
// takes you to the thing to do. Only two notices remain (Nov 28,
// 2026, Derek: keep only the "Needs you" badge): Week 13 ready to
// pick, and unread messages for Derek in Coach. Everything else the
// banner used to repeat is now signalled only by the "Needs you"
// badge on its section. It disappears the moment the thing is done,
// because the notice is recomputed from the profile on every render.
import type { NoticeAction, TabNotice } from '../lib/tabNotices';

export default function TabNoticeCard({
  notice,
  onAction,
}: {
  notice: TabNotice;
  onAction: (action: NoticeAction) => void;
}) {
  return (
    <div className="notice" role="status">
      <strong>To do:</strong> {notice.text}
      <div className="row" style={{ marginTop: 8 }}>
        {notice.actions.map((a) => (
          <button key={a.label} type="button" className="primary" onClick={() => onAction(a)}>
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}
