/* Mijn Pascal · before the first paint (head-assets, not deferred, a few lines). With motion allowed, on a fresh page at
   its top, the blocks of the page wait a few pixels low (shell.css html.mp-enter) and motion.js lets them rise once.
   Never on Back/Forward, a reload or a #link (the browser restores a place on the page), and never longer than
   1.5 s: a slow or blocked motion.js leaves the page exactly where it is. Opacity is never touched, so the first paint
   shows everything. */
(function () {
  var root = document.documentElement;
  try {
    if (!window.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches || location.hash) return;
    var entry = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if (entry && (entry.type === 'back_forward' || entry.type === 'reload')) return;
    root.classList.add('mp-enter');
    setTimeout(function () { root.classList.remove('mp-enter'); }, 1500);
  } catch (e) {
    root.classList.remove('mp-enter');
  }
})();
