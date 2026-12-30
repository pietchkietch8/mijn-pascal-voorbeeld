/* L6 · Overzicht: klantdashboard & beheer-cockpit. One strict-mode IIFE, data-overzicht-* hooks, no globals. */
(() => {
  'use strict';

  const bar = document.querySelector('[data-overzicht-bar]');

  /* Sticky chrome, measured: the bar's bottom edge places the sticky preview strip, the strip places the shop nav, and
     the lowest sticky edge becomes the scroll padding. A jump to #bericht-N or a Tab stop never lands under the header,
     however far the bar wraps (A11Y-15, UX-29). The client name appears in the bar once the trail is gone. */
  if (bar) {
    const root = document.documentElement.style;
    const strip = document.querySelector('.mp-trail.mp-read');
    const shop = document.querySelector('.store-nav');
    const stuck = (el) => el && getComputedStyle(el).position === 'sticky';
    const bottom = (el) => (Number.parseFloat(getComputedStyle(el).top) || 0) + el.offsetHeight;
    const measure = () => {
      root.setProperty('--oz-bar-bottom', Math.round(bottom(bar) + 8) + 'px');
      /* On a landscape phone the bar scrolls away (portaal.css, max-height:500px) and covers nothing. */
      let edge = stuck(bar) ? bottom(bar) : 0;
      if (stuck(strip)) {
        edge = bottom(strip);
        root.setProperty('--oz-strip-bottom', Math.round(edge + 8) + 'px');
      } else {
        root.removeProperty('--oz-strip-bottom');
      }
      if (stuck(shop)) edge = bottom(shop);
      root.setProperty('--oz-scroll-top', Math.round(edge + 12) + 'px');
    };
    measure();
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(measure);
      [bar, strip, shop].forEach((el) => el && observer.observe(el));
    }
    /* A height change alone (rotating, a taller window) can switch the sticky layers on or off without resizing them. */
    addEventListener('resize', measure, { passive: true });

    const trail = document.querySelector('[data-overzicht-trail]');
    if (trail && 'IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        bar.classList.toggle('oz-scrolled', !entry.isIntersecting && entry.boundingClientRect.top < 0);
      }).observe(trail);
    }
  }

  /* Where the sub-nav, the admin nav or a list filter scrolls sideways, bring the current item into view. */
  document.querySelectorAll('.oz-subnav, .bar .admin-links, .bar.oz-dossier-bar .mp-dossier-links, .tools .filters').forEach((nav) => {
    /* A current page under Meer is shown by the Meer button; the link itself sits in the closed panel. */
    const current = nav.querySelector('.oz-more.is-current') || nav.querySelector('[aria-current]:not([popover] *)');
    if (current && nav.scrollWidth > nav.clientWidth) {
      const offset = current.getBoundingClientRect().left - nav.getBoundingClientRect().left;
      nav.scrollLeft += offset - (nav.clientWidth - current.offsetWidth) / 2;
    }
    /* A Tab stop at the strip's edge counts as visible for the browser; scroll the whole pill in (R2 A11Y-12). */
    nav.addEventListener('focusin', (event) => {
      if (nav.scrollWidth > nav.clientWidth && event.target instanceof Element && !event.target.closest('[popover]')) {
        event.target.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      }
    });
  });

  /* Meer and the account button of Pascal's bar: a button with popovertarget and a popover panel (layout). Without this
     script they still open and close, and the browser closes them on Escape and on a click outside. Here: aria-expanded
     follows the panel, Escape puts focus back on the button, focus leaving button and panel closes it, and a browser
     without CSS anchor positioning gets the panel placed under its button. */
  const anchored = window.CSS?.supports?.('anchor-name: --oz') ?? false;
  document.querySelectorAll('.bar button[popovertarget]').forEach((button) => {
    const panel = document.getElementById(button.getAttribute('popovertarget') || '');
    if (!panel || !('popover' in panel)) return;
    const place = () => {
      const box = button.getBoundingClientRect();
      const left = panel.classList.contains('oz-pop-end') ? box.right - panel.offsetWidth : box.left;
      panel.style.top = Math.round(box.bottom + 10) + 'px';
      panel.style.left = Math.round(Math.max(12, Math.min(left, document.documentElement.clientWidth - panel.offsetWidth - 12))) + 'px';
      panel.style.right = 'auto';
    };
    panel.addEventListener('toggle', (event) => {
      const open = event.newState === 'open';
      button.setAttribute('aria-expanded', String(open));
      if (open && !anchored) place();
    });
    panel.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        panel.hidePopover();
        button.focus();
      }
    });
    const leave = (event) => {
      const next = event.relatedTarget;
      if (next instanceof Node && next !== button && !panel.contains(next) && panel.matches(':popover-open')) panel.hidePopover();
    };
    button.addEventListener('focusout', leave);
    panel.addEventListener('focusout', leave);
  });

  /* ⌘K / Ctrl+K palette with live results from search.results. Without JavaScript the button is a link to /zoeken. */
  const palette = document.querySelector('[data-overzicht-palette]');
  if (!(palette instanceof HTMLDialogElement)) return;
  const input = palette.querySelector('[role=combobox]');
  const list = palette.querySelector('[role=listbox]');
  const status = palette.querySelector('[data-overzicht-status]');
  const form = palette.querySelector('form');
  const endpoint = palette.dataset.endpoint;
  if (!input || !list || !status || !form || !endpoint) return;

  // Keyboard instructions sit in .oz-keys, which overzicht.css hides on a touch screen (CR-33): arrows and Enter mean
  // nothing there, and display:none keeps them out of the announcement as well.
  const say = (text, keys = '') => {
    const parts = [document.createTextNode(text)];
    if (keys) {
      const span = document.createElement('span');
      span.className = 'oz-keys';
      span.textContent = ' ' + keys;
      parts.push(span);
    }
    status.replaceChildren(...parts);
  };
  const hintText = status.firstChild?.nodeType === Node.TEXT_NODE ? status.firstChild.textContent.trim() : status.textContent.trim();
  const hintKeys = status.querySelector('.oz-keys')?.textContent.trim() || '';
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  if (!mac) {
    document.querySelectorAll('.oz-kbd').forEach((kbd) => { kbd.textContent = 'Ctrl K'; });
  }

  let options = [];
  let active = -1;
  let timer = 0;
  let controller = null;
  let last = '';

  const usable = (query) => query.length >= 2 || /^#\d+$/.test(query);

  const select = (index) => {
    options.forEach((option, i) => option.setAttribute('aria-selected', String(i === index)));
    active = index;
    if (index < 0) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    input.setAttribute('aria-activedescendant', options[index].id);
    options[index].scrollIntoView({ block: 'nearest' });
  };

  const clear = (message, keys = '') => {
    list.replaceChildren();
    list.hidden = true;
    options = [];
    select(-1);
    input.setAttribute('aria-expanded', 'false');
    say(message, keys);
  };

  const render = (data, query) => {
    list.replaceChildren();
    options = [];
    let n = 0;
    for (const group of data.groups || []) {
      const box = document.createElement('div');
      box.setAttribute('role', 'group');
      const label = document.createElement('span');
      label.className = 'oz-result-label';
      label.id = 'oz-group-label-' + group.key;
      label.textContent = group.label;
      box.setAttribute('aria-labelledby', label.id);
      box.append(label);
      for (const item of group.items || []) {
        const option = document.createElement('a');
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        option.tabIndex = -1;
        option.id = 'oz-option-' + n++;
        option.href = item.url;
        const topic = document.createElement('span');
        topic.className = 'topic';
        const title = document.createElement('b');
        title.textContent = item.title;
        topic.append(title);
        if (item.detail) {
          const detail = document.createElement('small');
          detail.textContent = item.detail;
          topic.append(detail);
        }
        const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        arrow.setAttribute('class', 'i');
        arrow.setAttribute('viewBox', '0 0 24 24');
        arrow.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', 'M3 12h17M13 5l7 7-7 7');
        arrow.append(path);
        if (item.avatar) {
          // Klantmerk: the same tile as <x-client-avatar size="sm"> (klantmerk.css): icon on a plate, else the pattern.
          const mark = document.createElement('span');
          mark.className = 'mp-swatch km-avatar km-sm' + (item.avatar.src ? ' km-image' : '');
          mark.dataset.cover = item.avatar.cover;
          const tint = item.avatar.tint;
          if (tint) for (const [name, colour] of [['--paper-color', tint.paper], ['--paint', tint.ink], ['--lines', tint.line]]) mark.style.setProperty(name, colour);
          mark.setAttribute('aria-hidden', 'true');
          if (item.avatar.src) {
            mark.dataset.fit = item.avatar.fit;
            mark.dataset.plate = item.avatar.plate;
            const image = document.createElement('img');
            image.src = item.avatar.src;
            image.alt = '';
            image.width = image.height = 32;
            image.decoding = 'async';
            mark.append(image);
          }
          option.append(mark);
        }
        option.append(topic, arrow);
        option.addEventListener('mousemove', () => { if (options[active] !== option) select(options.indexOf(option)); });
        box.append(option);
        options.push(option);
      }
      list.append(box);
    }
    if (!options.length) {
      clear('Niets gevonden voor “' + query + '”.');
      return;
    }
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    select(0);
    if (options.length === 1) say('1 resultaat.', 'Open met Enter.');
    else say(options.length + ' resultaten.', 'Kies met de pijltjes en open met Enter.');
  };

  const search = async (query) => {
    controller?.abort();
    controller = new AbortController();
    say('Zoeken…');
    try {
      const url = new URL(endpoint, location.href);
      url.searchParams.set('q', query);
      const response = await fetch(url, { headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: controller.signal });
      if (!response.ok) throw new Error(String(response.status));
      const data = await response.json();
      if (input.value.trim() !== query) return;
      render(data, query);
    } catch (error) {
      if (error.name === 'AbortError') return;
      clear('Zoeken lukt nu niet.', 'Druk op Enter voor de zoekpagina.');
    }
  };

  input.addEventListener('input', () => {
    const query = input.value.trim();
    clearTimeout(timer);
    if (query === last) return;
    last = query;
    if (!usable(query)) {
      controller?.abort();
      clear(hintText, hintKeys);
      return;
    }
    timer = setTimeout(() => search(query), 250);
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!options.length) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      select((active + step + options.length) % options.length);
    } else if (event.key === 'Home' && options.length && event.ctrlKey) {
      event.preventDefault();
      select(0);
    } else if (event.key === 'End' && options.length && event.ctrlKey) {
      event.preventDefault();
      select(options.length - 1);
    } else if (event.key === 'Escape') {
      /* A search field would only clear itself; Escape closes the palette in one press. */
      event.preventDefault();
      palette.close();
    } else if (event.key === 'Enter' && active >= 0 && options[active]) {
      event.preventDefault();
      location.assign(options[active].href);
    }
  });

  const open = () => {
    if (palette.open) {
      input.focus();
      input.select();
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    palette.showModal();
    input.focus();
    if (input.value.trim() !== '') input.select();
  };

  document.querySelectorAll('[data-overzicht-search]').forEach((control) => {
    control.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      open();
    });
  });

  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      open();
    }
  });

  palette.addEventListener('close', () => {
    clearTimeout(timer);
    controller?.abort();
    input.value = '';
    last = '';
    clear(hintText, hintKeys);
  });

  /* A click on the backdrop closes the palette. */
  palette.addEventListener('click', (event) => {
    if (event.target === palette) palette.close();
  });
})();
