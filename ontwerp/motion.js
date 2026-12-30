/* Mijn Pascal · motion, on GSAP 3.13 (vendor/gsap.min.js, the studio site's own build). One vocabulary with the site:
   PascalEase (out for what arrives, in-out for what travels, soft for colour and fades, spring for a small thing that
   settles) and its four durations. Calm and quick: nothing here takes longer than 0.6 s, and only transform and opacity
   move. Every behaviour is an enhancement of something that already works without this file:
     enter    the blocks of a page and the first rows rise once per navigation (motion-boot.js holds them before paint)
     sheets   dialogs and popovers (Meer, account, the Meer sheet) open on a spring and glide away when closed
     lens     the current item of a sub-nav, the bar's nav, the tab bar, a filter track or a segmented choice is one pill
              that glides to the item you pick
     count    large figures count up once when the page opens
     press    every control gives way under a finger or a click, like iOS (the site's "druk": ~5 px over its longest side)
     drag     the Meer sheet follows a finger down and closes past a threshold
   With prefers-reduced-motion, or without GSAP, none of it runs: the page is the same, only still. */
(() => {
  'use strict';
  const gsap = window.gsap;
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const release = () => root.classList.remove('mp-enter');
  if (!gsap || reduce.matches) { release(); return; }
  root.classList.add('mp-motion');
  const on = () => !reduce.matches;
  reduce.addEventListener?.('change', () => { if (reduce.matches) { root.classList.remove('mp-motion'); release(); } });

  /* ---- PascalEase: the site's cubic-bezier curves as GSAP ease functions (shape-system.js, the same values). ---- */
  const bezier = (x1, y1, x2, y2) => {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = (t) => ((ax * t + bx) * t + cx) * t, Y = (t) => ((ay * t + by) * t + cy) * t, dX = (t) => (3 * ax * t + 2 * bx) * t + cx;
    return (p) => {
      if (p <= 0) return 0;
      if (p >= 1) return 1;
      let t = p;
      for (let i = 0; i < 6; i++) { const e = X(t) - p, d = dX(t); if (Math.abs(e) < 1e-6) return Y(t); if (Math.abs(d) < 1e-6) break; t -= e / d; }
      let lo = 0, hi = 1; t = p;
      for (let i = 0; i < 24; i++) { const x = X(t); if (Math.abs(x - p) < 1e-6) break; if (x < p) lo = t; else hi = t; t = (lo + hi) / 2; }
      return Y(t);
    };
  };
  const E = window.PascalEase || { out: bezier(.16, 1, .3, 1), inOut: bezier(.65, 0, .35, 1), soft: bezier(.22, 1, .36, 1), spring: bezier(.34, 1.32, .64, 1), t1: .16, t2: .32, t3: .6, t4: .9, bezier };
  window.PascalEase = E;
  const accel = bezier(.4, 0, 1, 1); // leaving: the mirror of soft
  const phone = matchMedia('(max-width: 720px)');
  const all = (s, el = document) => Array.from(el.querySelectorAll(s));
  const inFlow = (el) => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.position !== 'fixed' && cs.position !== 'absolute' && el.offsetHeight > 0; };

  /* ---- enter: once per navigation ------------------------------------------------------------------------------- */
  const ROWS = ':is(.oz-items > li, .vd-lines > li, .list > .line, .list > a.line, .wide > .line, .list > ul > li, .act-cards > li)';
  const enter = () => {
    if (!root.classList.contains('mp-enter')) return;
    const blocks = all('#app > main > *').filter(inFlow);
    if (window.scrollY > 0 || !blocks.length) { release(); return; }
    const fold = innerHeight;
    const seen = blocks.filter((el) => el.getBoundingClientRect().top < fold).slice(0, 7);
    const rows = all(`#app > main ${ROWS}`).filter((el) => { const r = el.getBoundingClientRect(); return r.top < fold && r.height > 0; }).slice(0, 14);
    // Take over from the boot class without a frame in between: the same offsets, now inline, then let go of the class.
    // A page without list rows in view (a form, an empty state) passes no rows: GSAP would warn about an empty target.
    if (seen.length) gsap.set(seen, { y: 12 });
    if (rows.length) gsap.set(rows, { y: 8 });
    release();
    if (seen.length) gsap.to(seen, { y: 0, duration: E.t3, ease: E.out, stagger: .045, clearProps: 'transform' });
    if (rows.length) gsap.to(rows, { y: 0, duration: E.t3, ease: E.out, stagger: .022, delay: .06, clearProps: 'transform' });
  };

  /* ---- dialogs: spring in, glide out ---------------------------------------------------------------------------- */
  // A dialog opens wherever showModal() is called (portaal.js and every lane). Its open attribute is watched; the first
  // frame already has the start pose, because a MutationObserver runs before the next paint.
  const surface = (d) => d.querySelector(':scope > .dialog-body') || d;
  const openDialog = (d) => {
    const body = surface(d);
    gsap.killTweensOf(body);
    if (phone.matches) {
      // A bottom sheet on a phone (basis.css): it slides up from below the screen and settles.
      gsap.fromTo(body, { y: () => Math.max(80, innerHeight - body.getBoundingClientRect().top) }, { y: 0, duration: .52, ease: E.out, clearProps: 'transform' });
    } else {
      gsap.fromTo(body, { opacity: 0 }, { opacity: 1, duration: E.t2 * .8, ease: E.soft });
      gsap.fromTo(body, { y: 18, scale: .965 }, { y: 0, scale: 1, duration: .5, ease: E.spring, clearProps: 'transform,opacity' });
    }
  };
  new MutationObserver((list) => {
    for (const m of list) {
      const d = m.target;
      if (d instanceof HTMLDialogElement && d.open && m.oldValue === null && on()) openDialog(d);
    }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'], attributeOldValue: true });

  // Closing glides only when the person closes it (✕, Annuleren with data-close, a tap on the backdrop, Escape): then the
  // dialog stays open for 0.2 s more while it leaves. A close from code (after a save, switching sheets) stays instant,
  // so no script ever finds a dialog that is still open after it closed it.
  const nativeClose = HTMLDialogElement.prototype.close;
  let intent = false;
  document.addEventListener('click', (event) => {
    const t = event.target;
    if (t instanceof HTMLDialogElement || (t instanceof Element && t.closest('dialog [data-close]'))) {
      intent = true;
      setTimeout(() => { intent = false; }, 0);
    }
  }, true);
  const glideShut = (d, value) => {
    const body = surface(d);
    d.classList.add('mp-closing');
    gsap.killTweensOf(body);
    const done = () => {
      d.classList.remove('mp-closing');
      nativeClose.call(d, value);
      gsap.set(body, { clearProps: 'transform,opacity' });
    };
    if (phone.matches) gsap.to(body, { y: () => innerHeight - body.getBoundingClientRect().top, duration: .3, ease: accel, onComplete: done });
    else gsap.to(body, { y: 10, scale: .985, opacity: 0, duration: .2, ease: accel, onComplete: done });
  };
  HTMLDialogElement.prototype.close = function close(value) {
    if (!intent || !on() || !this.open || this.classList.contains('mp-closing')) return nativeClose.call(this, value);
    intent = false;
    glideShut(this, value);
    return undefined;
  };
  // Escape: the lanes' own cancel handlers run first (a form with changes asks before it closes); if none of them kept
  // the dialog open, it glides out instead of vanishing. The listener is added to the dialog during capture, so it runs last.
  document.addEventListener('cancel', (event) => {
    const d = event.target;
    if (!(d instanceof HTMLDialogElement)) return;
    d.addEventListener('cancel', (late) => {
      if (late.defaultPrevented || !late.cancelable || !on() || !d.open) return;
      late.preventDefault();
      glideShut(d);
    }, { once: true });
  }, true);

  /* ---- popovers: Meer, the account menu and the Meer sheet ------------------------------------------------------- */
  // Opening: the panel grows from its button (a menu) or rises from the bottom (the sheet) on the spring. Closing: the
  // browser hides a popover at once, whatever closed it (a tap outside, Escape, the button), so a ghost (a picture of the
  // panel, inert and out of the accessibility tree) takes its place for 0.2 s and leaves. The real panel is closed at once.
  // A line's menu on Vandaag is both: a menu on a desktop, a sheet where the tab bar is.
  const isSheet = (el) => (el.classList.contains('mp-sheet') && matchMedia('(max-width:899px)').matches) || (el.hasAttribute('data-sheet') && getComputedStyle(el).position === 'fixed');
  document.addEventListener('beforetoggle', (event) => {
    const el = event.target;
    if (!(el instanceof HTMLElement) || !el.hasAttribute('popover') || !on()) return;
    gsap.killTweensOf(el);
    if (event.newState === 'open') {
      if (isSheet(el)) gsap.fromTo(el, { y: () => innerHeight * .45, opacity: 1 }, { y: 0, duration: .5, ease: E.out, clearProps: 'transform' });
      else {
        gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: E.t1, ease: E.soft });
        gsap.fromTo(el, { y: -6, scale: .96, transformOrigin: el.classList.contains('oz-pop-end') ? '100% 0' : '0 0' }, { y: 0, scale: 1, duration: .42, ease: E.spring, clearProps: 'transform,opacity' });
      }
      return;
    }
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const ghost = el.cloneNode(true);
    ghost.removeAttribute('popover'); // its root keeps the id (the panel's styles hang on it); getElementById still finds the real one first
    ghost.classList.add('mp-ghost');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    for (const named of ghost.querySelectorAll('[id],[name]')) { named.removeAttribute('id'); named.removeAttribute('name'); }
    Object.assign(ghost.style, { left: box.left + 'px', top: box.top + 'px', right: 'auto', bottom: 'auto', width: box.width + 'px', height: box.height + 'px', display: 'block', transform: 'none', opacity: '1' });
    document.body.append(ghost);
    gsap.set(el, { clearProps: 'transform,opacity' });
    const gone = () => ghost.remove();
    if (isSheet(el)) gsap.to(ghost, { y: innerHeight - box.top, duration: .32, ease: accel, onComplete: gone });
    else gsap.to(ghost, { opacity: 0, y: -4, scale: .97, transformOrigin: el.classList.contains('oz-pop-end') ? '100% 0' : '0 0', duration: E.t1 + .04, ease: accel, onComplete: gone });
  }, true);

  /* ---- drag: a sheet follows a finger down ----------------------------------------------------------------------- */
  // Listened for on the document, so a sheet that came with refreshed content (Vandaag) follows too.
  let drag = null;
  document.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' || !(event.target instanceof Element) || !event.target.closest('.mp-sheet-grip, .mp-sheet-head') || event.target.closest('button')) return;
    const sheet = event.target.closest('.mp-sheet, [data-sheet]');
    if (!sheet) return;
    drag = { sheet, y: event.clientY, t: performance.now(), id: event.pointerId, dy: 0 };
    sheet.setPointerCapture?.(event.pointerId);
  });
  document.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    drag.dy = Math.max(0, event.clientY - drag.y);
    gsap.set(drag.sheet, { y: drag.dy });
  });
  const drop = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const { sheet, dy, t } = drag;
    const speed = dy / Math.max(1, performance.now() - t);
    drag = null;
    if (dy > 90 || (dy > 24 && speed > .6)) sheet.hidePopover();
    else gsap.to(sheet, { y: 0, duration: .45, ease: E.spring, clearProps: 'transform' });
  };
  document.addEventListener('pointerup', drop);
  document.addEventListener('pointercancel', drop);

  /* ---- lens: one pill that glides to the item you pick ------------------------------------------------------------ */
  // Groups whose items are transparent on a track: the sub-navs, the bar's nav, the tab bar, filter tracks and segmented
  // radio choices (.state-set). The lens is placed on the current item; a click on another item glides it there before
  // the next page loads (or, for a radio choice, at once). Without this, each current item keeps its own pill (CSS).
  const lensed = new Map();
  const currentIn = (group) => group.querySelector(':scope > [aria-current], :scope > .oz-more.is-current, :scope > .mp-tab.is-current, :scope > [aria-pressed=true], :scope > [aria-selected=true], :scope > label:has(> input:checked)');
  const place = (group, target, animate) => {
    const lens = lensed.get(group);
    if (!lens) return;
    if (!target || target.offsetParent === null) { gsap.set(lens, { opacity: 0 }); return; }
    const pose = { x: target.offsetLeft, y: target.offsetTop, width: target.offsetWidth, height: target.offsetHeight, opacity: 1 };
    if (group.classList.contains('mp-tabbar')) { pose.y = 0; delete pose.height; }
    if (target.matches('label')) { const pill = target.querySelector(':scope > span'); if (pill) { pose.x += pill.offsetLeft; pose.y += pill.offsetTop; pose.width = pill.offsetWidth; pose.height = pill.offsetHeight; } }
    if (animate && on()) gsap.to(lens, { ...pose, duration: E.t2 + .06, ease: E.inOut, overwrite: true });
    else gsap.set(lens, pose);
  };
  const LENS_GROUPS = '.ur-switch, .oz-subnav, .bar .admin-links, .bar .mp-dossier-links, .mp-tabbar, .tools .filters, .order-filters, .store-nav, .sp-tabs, .state-set';
  for (const group of all(LENS_GROUPS)) {
    const current = currentIn(group);
    if (!current && !group.matches('.state-set')) continue;
    if (getComputedStyle(group).display === 'none') continue;
    const lens = group.querySelector(':scope > .mp-tab-lens') || Object.assign(document.createElement('i'), { className: 'mp-lens' });
    lens.setAttribute('aria-hidden', 'true');
    if (!lens.parentNode) group.prepend(lens);
    lensed.set(group, lens);
    group.classList.add('has-lens');
    place(group, current, false);
    if (group.matches('.state-set')) {
      group.addEventListener('change', () => place(group, currentIn(group), true));
      continue;
    }
    // Aanbod's section bar marks the section in view as you scroll (portaal.js), a ticket's tabs mark the open panel
    // (support.js): the lens follows what they mark.
    if (group.matches('[data-store-nav], .sp-tabs')) {
      new MutationObserver(() => place(group, currentIn(group), true)).observe(group, { subtree: true, attributeFilter: ['aria-current', 'aria-selected', 'hidden'] });
      continue;
    }
    group.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const item = event.target instanceof Element ? event.target.closest(':scope > a, :scope > button') : null;
      if (!item || item.parentNode !== group || item.matches('[popovertarget]')) return;
      const was = currentIn(group);
      if (item === was) return;
      was?.classList.add('is-unlensed');
      item.classList.add('is-lensed');
      place(group, item, true);
    });
  }
  // Fonts, a resize or a wrapped row move the items: the lens follows without animating.
  const replace = () => { for (const group of lensed.keys()) place(group, group.querySelector('.is-lensed') || currentIn(group), false); };
  if ('ResizeObserver' in window) { const ro = new ResizeObserver(replace); for (const group of lensed.keys()) ro.observe(group); }
  document.fonts?.ready.then(replace);
  // Back from the page cache: the page is as it was left, the lens goes back to what is current.
  addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    for (const el of all('.is-lensed, .is-unlensed')) el.classList.remove('is-lensed', 'is-unlensed');
    replace();
  });

  /* ---- count: large figures count up once ------------------------------------------------------------------------- */
  // Only figures in view when the page opens, only the first number in the text; the format (1.234, 11,5) is kept. The same
  // figure counts once per session: on a page that is open all day, an amount that is something else for a second is noise.
  const NUMBER = /(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?/;
  const count = (el) => {
    const node = [...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && NUMBER.test(n.textContent));
    if (!node) return;
    const text = node.textContent, m = NUMBER.exec(text);
    const decimals = m[2] ? m[2].length - 1 : 0;
    const target = Number(m[1].replace(/\./g, '') + (m[2] ? '.' + m[2].slice(1) : ''));
    if (!Number.isFinite(target) || target < 2) return;
    try {
      const seen = 'mp-count ' + location.pathname + ' ' + text.trim();
      if (sessionStorage.getItem(seen)) return;
      sessionStorage.setItem(seen, '1');
    } catch { /* No storage: it counts, as before. */ }
    const fmt = new Intl.NumberFormat('nl-NL', { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: m[1].includes('.') });
    const before = text.slice(0, m.index), after = text.slice(m.index + m[0].length);
    const state = { v: 0 };
    gsap.to(state, { v: target, duration: E.t4, ease: E.out, delay: .1, onUpdate: () => { node.textContent = before + fmt.format(decimals ? state.v : Math.round(state.v)) + after; }, onComplete: () => { node.textContent = text; } });
  };
  if (root.classList.contains('mp-enter') || document.readyState !== 'complete') {
    for (const el of all('#app > main :is(.oz-figure dd > b, .metric strong, [data-count])')) {
      if (el.getBoundingClientRect().top < innerHeight) count(el);
    }
  }

  /* ---- press: controls give way under a finger (the site's druk) -------------------------------------------------- */
  // The individual scale property, so it composes with any transform a control already has. Depth: 5 px over the longest
  // side (0.95 to 0.997). Touch waits 55 ms for intent, so a swipe that starts on a row stays a scroll.
  const PRESS = 'a[href], button:not(:disabled), summary, [role="tab"], label.check-line, .state-set label';
  const NO_PRESS = '.skip, [data-no-press], .mp-ghost *, input, select, textarea';
  const pressable = (target) => {
    const el = target instanceof Element ? target.closest(PRESS) : null;
    if (!el || el.matches(NO_PRESS)) return null;
    const d = getComputedStyle(el).display;
    return d === 'inline' || d === 'contents' || d === 'none' ? null : el;
  };
  const springs = new WeakMap();
  const press = (el) => {
    if (!on()) return;
    const r = el.getBoundingClientRect(), dim = Math.max(r.width, r.height);
    if (!dim || dim > 1000) return;
    const depth = Math.min(.997, Math.max(.95, 1 - 5 / dim));
    const s = springs.get(el) || { v: 1 };
    springs.set(el, s);
    gsap.to(s, { v: depth, duration: .14, ease: E.soft, overwrite: true, onUpdate: () => { el.style.scale = s.v.toFixed(4); } });
  };
  const letGo = (el) => {
    const s = springs.get(el);
    if (!s) return;
    gsap.to(s, { v: 1, duration: .5, ease: E.spring, overwrite: true, onUpdate: () => { el.style.scale = s.v.toFixed(4); }, onComplete: () => { el.style.removeProperty('scale'); springs.delete(el); } });
  };
  let held = null;
  document.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const el = pressable(event.target);
    if (!el) return;
    if (held) { clearTimeout(held.timer); if (held.down) letGo(held.el); }
    const h = held = { el, id: event.pointerId, x: event.clientX, y: event.clientY, down: false, timer: 0 };
    if (event.pointerType === 'mouse') { h.down = true; press(el); }
    else h.timer = setTimeout(() => { if (held === h) { h.down = true; press(el); } }, 55);
  }, { passive: true, capture: true });
  document.addEventListener('pointermove', (event) => {
    if (!held || event.pointerId !== held.id) return;
    const dx = event.clientX - held.x, dy = event.clientY - held.y;
    if (dx * dx + dy * dy > 81) { clearTimeout(held.timer); if (held.down) letGo(held.el); held = null; }
  }, { passive: true, capture: true });
  const up = (event) => {
    if (!held || event.pointerId !== held.id) return;
    const h = held;
    held = null;
    clearTimeout(h.timer);
    if (h.down) letGo(h.el);
    else if (event.type === 'pointerup') { press(h.el); setTimeout(() => letGo(h.el), 70); }
  };
  document.addEventListener('pointerup', up, { passive: true, capture: true });
  document.addEventListener('pointercancel', up, { passive: true, capture: true });
  // Keyboard: Enter on a link or button, Space on a button, presses it too.
  document.addEventListener('keydown', (event) => {
    if (event.repeat || (event.key !== 'Enter' && event.key !== ' ') || event.metaKey || event.ctrlKey || event.altKey) return;
    const a = document.activeElement;
    if (!(a instanceof Element) || (event.key === ' ' && !a.matches('button, summary, [role="tab"]'))) return;
    const el = pressable(a);
    if (el) { press(el); setTimeout(() => letGo(el), 90); }
  }, { passive: true });

  /* ---- go ---------------------------------------------------------------------------------------------------------- */
  enter();
  addEventListener('pageshow', (event) => { if (event.persisted) release(); });
})();
