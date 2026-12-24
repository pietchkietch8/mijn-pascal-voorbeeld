/* Mijn Pascal · before the first paint (head-assets, not deferred, a few lines). With motion allowed, on a fresh page at
   its top, the blocks of the page wait a few pixels low (shell.css html.mp-enter) and motion.js lets them rise once.
   Never on Back/Forward, a reload, a #link (the browser restores a place on the page) or within one area, and never longer than
   1.5 s: a slow or blocked motion.js leaves the page exactly where it is. Opacity is never touched, so the first paint
   shows everything. */
(function () {
  var root = document.documentElement;
  try {
    if (!window.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches || location.hash) return;
    var entry = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if (entry && (entry.type === 'back_forward' || entry.type === 'reload')) return;
    /* Moving between the pages of one area (a client's tabs, Instellingen) is like switching tabs in an app: the page is
       simply there. Only arriving somewhere new rises. */
    var area = function (path) { return path.split('/').slice(0, 3).join('/'); };
    var from = document.referrer ? new URL(document.referrer) : null;
    if (from && from.origin === location.origin && area(from.pathname) === area(location.pathname)) return;
    root.classList.add('mp-enter');
    setTimeout(function () { root.classList.remove('mp-enter'); }, 1500);
  } catch (e) {
    root.classList.remove('mp-enter');
  }
})();
