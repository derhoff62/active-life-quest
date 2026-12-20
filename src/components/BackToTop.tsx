// Back to top button for long tabs (Progress, Journey, Workouts).
// Appears once the page is scrolled down, scrolls back to the top.
// Hides again near the page bottom so it never covers the footer.
import { useEffect, useState } from 'react';

export default function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const nearBottom = window.scrollY + window.innerHeight >= doc.scrollHeight - 180;
      setShow(window.scrollY > 600 && !nearBottom);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);
  if (!show) return null;
  return (
    <button
      type="button"
      className="primary"
      aria-label="Back to top"
      style={{ position: 'fixed', right: 'calc(16px + env(safe-area-inset-right))', bottom: 'calc(96px + env(safe-area-inset-bottom))', zIndex: 50, borderRadius: 999, padding: '10px 16px' }}
      onClick={() => {
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
          || !!document.querySelector('.reduced-motion');
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
        // This button unmounts near the top. Without moving focus, a
        // keyboard user is dropped back to the start of the page
        // order with no place. Land on the page heading instead.
        const heading = document.querySelector('h1, h2');
        if (heading instanceof HTMLElement) {
          heading.setAttribute('tabindex', '-1');
          heading.focus({ preventScroll: true });
        }
      }}
    >
      Back to top
    </button>
  );
}
