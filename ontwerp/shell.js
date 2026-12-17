/* Mijn Pascal · the app shell on phones and tablets (shell.css, below 900px). The large title condenses into the bar
   once it has scrolled under it, as on iOS, and Meer's sheet keeps aria-expanded in step. Without this file the shell
   still works: the title simply stays in the page, and the sheet opens and closes on its own (a popover). */
(() => {
  'use strict';
  const app = document.getElementById('app');
  if (!app) return;
  const bar = app.querySelector(':scope > .bar');

  /* Large title: the bar shows the page title (.mp-bar-title) once the h1 has passed under the bar's bottom edge. The
     edge is measured, not assumed: the bar is taller in a dossier, and the safe area moves it on an iPhone. */
  const title = app.querySelector(':scope > main > .heading h1');
  if (bar && title && bar.querySelector('.mp-bar-title') && 'IntersectionObserver' in window) {
    let observer = null;
    let edge = -1;
    const watch = () => {
      const next = Math.max(0, Math.round(bar.getBoundingClientRect().bottom));
      if (next === edge && observer) return;
      edge = next;
      observer?.disconnect();
      observer = new IntersectionObserver(([entry]) => {
        bar.classList.toggle('mp-titled', !entry.isIntersecting && entry.boundingClientRect.top < edge);
      }, { rootMargin: `-${edge}px 0px 0px 0px` });
      observer.observe(title);
    };
    watch();
    let timer = 0;
    addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(watch, 150); }, { passive: true });
  }

  /* Rows that scroll sideways on a phone (filter chips, sub-navs, the dossier's tabs): the current item starts in view,
     centred where the row allows, without moving the page. */
  document.querySelectorAll('.order-filters, .oz-subnav, .mp-dossier-links, .bh-scopes').forEach((row) => {
    if (row.scrollWidth <= row.clientWidth + 1) return;
    const current = row.querySelector(':scope > [aria-current]');
    if (!current) return;
    const box = row.getBoundingClientRect();
    const at = current.getBoundingClientRect();
    row.scrollLeft += at.left - box.left - (box.width - at.width) / 2;
  });

  /* Aanbod's section bar scrolls sideways on a phone: the section in view (portaal.js marks it) stays in view in the bar. */
  const store = document.querySelector('[data-store-nav]');
  if (store && 'MutationObserver' in window) {
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    new MutationObserver(() => {
      const current = store.querySelector(':scope > [aria-current]');
      if (!current || store.scrollWidth <= store.clientWidth + 1) return;
      const box = store.getBoundingClientRect();
      const at = current.getBoundingClientRect();
      store.scrollTo({ left: store.scrollLeft + at.left - box.left - (box.width - at.width) / 2, behavior: still.matches ? 'auto' : 'smooth' });
    }).observe(store, { subtree: true, attributeFilter: ['aria-current'] });
  }

  /* Two columns of unequal length (Klanten: Vandaag beside Cijfers; Mijn werk, Checklist and the dossier: the list beside
     its side column). On a wide screen the short column settles: it scrolls with the page until all of it is in view,
     under the bar or with its foot on the bottom edge if it is taller than the window, and stays there while the long
     column goes on. Without this file both columns simply scroll. */
  const sides = [...document.querySelectorAll('#app>main .oz-dossier-grid>.oz-side, #app>main .oz-cockpit>.oz-figures')];
  if (sides.length && bar) {
    const wide = matchMedia('(min-width: 1021px)');
    const settle = () => {
      const stuck = getComputedStyle(bar).position === 'sticky' || getComputedStyle(bar).position === 'fixed';
      const under = stuck ? (Number.parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight + 16 : 16;
      for (const side of sides) {
        const main = side.parentElement.firstElementChild;
        const on = wide.matches && main !== side && main.offsetHeight > side.offsetHeight + 80;
        side.classList.toggle('mp-settle', on);
        if (on) side.style.setProperty('--mp-settle-top', Math.round(Math.min(under, innerHeight - side.offsetHeight - 16)) + 'px');
      }
    };
    settle();
    let frame = 0;
    const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(settle); };
    addEventListener('resize', later, { passive: true });
    if ('ResizeObserver' in window) { const ro = new ResizeObserver(later); for (const side of sides) { ro.observe(side); ro.observe(side.parentElement); } }
    document.fonts?.ready.then(later);
  }

  /* Meer in the tab bar: aria-expanded follows the sheet; Escape and a tap outside close it (the browser does that). */
  document.querySelectorAll('.mp-tabbar [popovertarget]').forEach((button) => {
    const sheet = document.getElementById(button.getAttribute('popovertarget') || '');
    if (!sheet || !('popover' in sheet)) return;
    sheet.addEventListener('toggle', (event) => {
      const open = event.newState === 'open';
      button.setAttribute('aria-expanded', String(open));
      if (!open && sheet.contains(document.activeElement)) button.focus({ preventScroll: true });
    });
  });
})();
