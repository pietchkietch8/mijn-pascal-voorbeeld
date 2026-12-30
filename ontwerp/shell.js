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

  /* Two columns of unequal length (Vandaag and the dossier: the list beside its side column). On a wide screen the short
     column settles: it scrolls with the page until all of it is in view, under the bar or with its foot on the bottom edge
     if it is taller than the window, and stays there while the long column goes on. Without this file both columns simply
     scroll. */
  const sides = [...document.querySelectorAll('#app>main .oz-dossier-grid>.oz-side')];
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

  /* The light in a card follows the pointer (hover.css, --px and --py). One measurement per frame, only for a mouse. */
  if (matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches) {
    let card = null, box = null, last = null, frame = 0;
    const follow = () => {
      frame = 0;
      if (!card) return;
      card.style.setProperty('--px', Math.round(last.clientX - box.left) + 'px');
      card.style.setProperty('--py', Math.round(last.clientY - box.top) + 'px');
    };
    // The light lies in the card itself, or in the box around it where all of that box is the link (.oz-kind with one row).
    const lit = (over) => (getComputedStyle(over).position === 'static' && over.offsetParent) || over;
    document.addEventListener('pointermove', (event) => {
      const over = event.target instanceof Element ? event.target.closest('.ws-care') || event.target.closest('main a, main button') : null;
      if (over !== card) { card = over; box = over && lit(over).getBoundingClientRect(); }
      if (!card) return;
      last = event;
      frame ||= requestAnimationFrame(follow);
    }, { passive: true });
    addEventListener('scroll', () => { card = null; }, { passive: true });
  }

  /* Safari 16 (an iPhone 8 or X) has no popovers: the same buttons open the same panels with a class (shell.css). */
  if ('popover' in HTMLElement.prototype) return;
  const opened = () => document.querySelector('[popover].is-open');
  const buttonsOf = (panel) => document.querySelectorAll('[popovertarget="' + panel.id + '"]');
  const show = (panel, open) => {
    if (!open && panel.contains(document.activeElement)) buttonsOf(panel)[0]?.focus({ preventScroll: true });
    panel.classList.toggle('is-open', open);
    buttonsOf(panel).forEach((button) => { if (button.hasAttribute('aria-expanded')) button.setAttribute('aria-expanded', String(open)); });
  };
  document.addEventListener('pointerdown', (event) => {
    const panel = opened();
    if (panel && !panel.contains(event.target) && ![...buttonsOf(panel)].some((button) => button.contains(event.target))) show(panel, false);
  });
  document.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[popovertarget]') : null;
    const panel = button && document.getElementById(button.getAttribute('popovertarget'));
    if (panel) show(panel, button.getAttribute('popovertargetaction') !== 'hide' && !panel.classList.contains('is-open'));
  });
  document.addEventListener('keydown', (event) => {
    const panel = event.key === 'Escape' ? opened() : null;
    if (!panel) return;
    show(panel, false);
    buttonsOf(panel)[0]?.focus({ preventScroll: true });
  });
})();
