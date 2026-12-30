/* Mijn Pascal voorbeeld (tools/voorbeeld): the static preview has no server. Forms keep working on screen but never
   submit, requests to the server fail quietly, dialogs that were open in the snapshot open again, and "Uitloggen" goes
   back to the start page. Loaded first in every page, before the portal's own scripts. No globals. */
(() => {
  'use strict';
  const script = document.currentScript;
  const root = new URL('../', script ? script.src : location.href);
  const start = new URL('index.html', root).href;
  const KEY = 'mp-voorbeeld-sleutel';

  // No server: a same-origin request other than a file (search, Moneybird lookup, order drafts) fails like a network error.
  // The working version (echt/ and its files in _echt/, see tools/voorbeeld/echt) does have one, in the service worker.
  const realFetch = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  const echt = [new URL('echt/', root).pathname, new URL('_echt/', root).pathname];
  if (realFetch) {
    window.fetch = (input, init) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, location.href);
      if (url.origin === location.origin && !/\.(css|js|png|jpe?g|webp|gif|svg|avif|woff2?|ico)$/i.test(url.pathname)
        && !echt.some((prefix) => url.pathname.startsWith(prefix))) {
        return Promise.reject(new TypeError('Niet beschikbaar in het voorbeeld'));
      }
      return realFetch(input, init);
    };
  }
  if (navigator.sendBeacon) navigator.sendBeacon = () => false;

  let toast = null;
  let timer = 0;
  const say = (text) => {
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'toast frost vb-toast';
      if ('popover' in toast) toast.popover = 'manual';
      toast.innerHTML = '<p class="toast-text" role="status"></p><button type="button" class="toast-close" aria-label="Melding sluiten">'
        + '<svg aria-hidden="true" focusable="false" class="i" viewBox="0 0 24 24"><path d="m5 5 14 14M5 19 19 5"/></svg></button>';
      toast.querySelector('button').addEventListener('click', () => hide());
      document.body.append(toast);
    }
    const line = toast.querySelector('.toast-text');
    line.textContent = '';
    // Above an open dialog: a popover goes into the top layer, after the dialog.
    if (toast.popover) {
      if (toast.matches(':popover-open')) toast.hidePopover();
      toast.showPopover();
    }
    requestAnimationFrame(() => {
      line.textContent = text;
      toast.classList.add('is-shown');
    });
    clearTimeout(timer);
    timer = setTimeout(hide, 6000);
  };
  const hide = () => {
    clearTimeout(timer);
    if (!toast) return;
    toast.classList.remove('is-shown');
    setTimeout(() => { if (toast.popover && toast.matches(':popover-open') && !toast.classList.contains('is-shown')) toast.hidePopover(); }, 400);
  };

  const query = (form, submitter) => {
    let data;
    try { data = new FormData(form, submitter || undefined); } catch { data = new FormData(form); }
    const pairs = [...data].filter(([key, value]) => typeof value === 'string' && value !== '' && key !== '_token');
    pairs.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return new URLSearchParams(pairs).toString();
  };

  const handle = (form, submitter) => {
    const method = (submitter?.getAttribute('formmethod') || form.getAttribute('method') || 'get').toLowerCase();
    if (form.hasAttribute('data-vb-logout')) {
      location.href = start;
      return;
    }
    if (method === 'get') {
      let routes = {};
      try { routes = JSON.parse(form.getAttribute('data-vb-routes') || '{}'); } catch { routes = {}; }
      const target = routes[query(form, submitter)];
      if (target) {
        location.href = new URL(target, location.href).href;
        return;
      }
      say('Deze zoekopdracht of dit filter zit niet in het voorbeeld.');
      return;
    }
    const dialog = form.closest('dialog');
    if (dialog && dialog.open) {
      dialog.close();
      form.reset();
    }
    say('In het voorbeeld wordt niets opgeslagen.');
  };

  // Capture phase on window: before any handler of the portal, so its draft and submit logic never runs either.
  window.addEventListener('submit', (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    const submitter = event.submitter || null;
    const method = (submitter?.getAttribute('formmethod') || form.getAttribute('method') || 'get').toLowerCase();
    if (method === 'dialog') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    handle(form, submitter);
  }, true);
  HTMLFormElement.prototype.submit = function submit() { handle(this, null); };

  const ready = () => {
    for (const dialog of document.querySelectorAll('dialog[data-vb-open="modal"]')) {
      if (!dialog.open) {
        try { dialog.showModal(); } catch { /* another dialog is open */ }
      }
    }
    for (const back of document.querySelectorAll('[data-vb-back]')) {
      back.addEventListener('click', () => {
        if (history.length > 1 && document.referrer) history.back();
        else location.href = start;
      });
    }
    let stored = false;
    try { stored = Boolean(sessionStorage.getItem(KEY) || localStorage.getItem(KEY)); } catch { stored = false; }
    for (const lock of document.querySelectorAll('[data-vb-lock]')) {
      lock.hidden = !stored;
      lock.addEventListener('click', () => {
        try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); } catch { /* nothing stored */ }
        location.reload();
      });
    }
    const why = document.querySelector('[data-vb-why]');
    const reason = new URLSearchParams(location.search).get('waarom');
    if (why && reason === 'download') why.textContent = 'Downloads, pdf’s en exports zitten niet in het voorbeeld. In het echte portaal krijg je hier het bestand.';
    else if (why && reason === 'opslaan') why.textContent = 'In het voorbeeld wordt niets opgeslagen of verstuurd.';
    // A portal page (not the start page): a quiet line at the very end, back to the choice between Pascal and klant.
    if (document.getElementById('app') && !document.querySelector('.vb-badge')) {
      const badge = document.createElement('a');
      badge.className = 'vb-badge frost';
      badge.href = start;
      badge.textContent = 'Voorbeeld met verzonnen gegevens · naar het begin';
      document.body.append(badge);
    }
    // document.write (after unlocking) does not scroll to the fragment by itself.
    if (location.hash.length > 1 && window.scrollY === 0) {
      let target = null;
      try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch { target = null; }
      if (target) requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
  else ready();
})();
