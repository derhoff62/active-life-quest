// Notices at the top of a tab. Keep only the "Needs you" badge
// (Derek, Nov 28, 2026): the "To do:" banner used to repeat the same
// items the section badges already show, so those lines are gone.
// Only two notices remain, both with NO section badge of their own:
// - Train: Week 13 is ready to pick, which has no "Needs you" badge
//   anywhere, so the banner is its only signal.
// - Coach: Derek-facing, unread messages for Derek, not a client
//   section badge.
// Plain words, no totals, no program length, no brand names.
import { unreadCount } from './badges';
import { hasApprovedRetest, type ProfileDoc } from './store';
import type { Tab } from '../App';

export interface NoticeAction {
  label: string;
  /** Open another tab. */
  go?: Tab;
  /** Pick a section inside the Health tab (Cardio, Sleep, or Food). */
  section?: string;
  /** Scroll to this element id on the current tab. */
  anchor?: string;
}

export interface TabNotice {
  text: string;
  actions: NoticeAction[];
}

export function tabNotice(doc: ProfileDoc, tab: Tab): TabNotice | null {
  switch (tab) {
    case 'today':
      // Was: check-in, workout, unread messages. All three already
      // carry a "Needs you" badge on their section, so the banner
      // only repeated them. Gone.
      return null;
    case 'train': {
      // Assessment, retest due, and workout waiting all already carry
      // a "Needs you" badge on their section, so those lines are gone.
      // Week 13 has no section badge anywhere, so its line stays.
      const week12Done = hasApprovedRetest(doc, 12);
      if (week12Done && !doc.week13Goal) {
        return {
          text: 'Your next stretch is ready. Pick what comes next.',
          actions: [{ label: 'Pick my next stretch', anchor: 'week13-plan' }],
        };
      }
      return null;
    }
    case 'health':
      // Was: cardio under 150 a week, sleep not logged. Both already
      // carry a "Needs you" badge on their log section. Gone.
      return null;
    case 'journey':
      // Was: boss round ready, new companion to meet. Both already
      // carry a "Needs you" badge on Combat / companions. Gone.
      return null;
    case 'progress':
      // Was: weigh-in due. Metrics already carries a "Needs you"
      // badge for it. Gone.
      return null;
    case 'gear':
      // Was: new gear earned. Wearing now already carries a
      // "Needs you" badge for it. Gone.
      return null;
    case 'coach': {
      // Derek-facing, not a client section badge. Kept.
      const unread = unreadCount(doc);
      if (unread === 0) return null;
      return {
        text: unread === 1 ? 'Derek has a message for you.' : `Derek has ${unread} messages for you.`,
        actions: [{ label: 'Read messages', go: 'today', anchor: 'today-messages' }],
      };
    }
    default:
      // Nutrition and FAQ never have badges, so they never have a notice.
      return null;
  }
}
