/**
 * The browser skips rows far from the screen, or every tap in a long list redraws them all. Each is
 * laid out before that, so it keeps its height and nothing moves on the way back to it.
 */
export function skipFarRows(rows: readonly Element[]) {
  const watch = new IntersectionObserver(
    seen => {
      for (const { target, isIntersecting } of seen)
        target.classList.toggle('far', !isIntersecting);
    },
    { rootMargin: '100% 0px' }
  );
  let width = 0,
    live = true,
    frame = 0;
  function observe() {
    frame = requestAnimationFrame(() => {
      if (!live) return;
      width = window.innerWidth;
      void document.fonts.ready.then(() => {
        if (live) for (const row of rows) watch.observe(row);
      });
    });
  }
  function resize() {
    // The address bar of a phone changes the height while scrolling.
    if (window.innerWidth === width) return;
    watch.disconnect();
    for (const row of rows) row.classList.remove('far');
    observe();
  }
  observe();
  window.addEventListener('resize', resize);
  return () => {
    live = false;
    cancelAnimationFrame(frame);
    watch.disconnect();
    window.removeEventListener('resize', resize);
  };
}
