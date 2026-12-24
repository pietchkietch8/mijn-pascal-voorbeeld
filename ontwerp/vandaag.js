/* Vandaag · forms that save without the page moving. A form with data-live-form is sent in the background; the server
   answers with the page it always returns to, and only the parts marked data-live are taken over from it (matched by id).
   The scroll position, what is folded open and text being typed stay as they are.
     data-live         a part to refresh; its own element stays, its content is replaced
     data-live-form    a form to send this way; outside a data-live part the form itself is refreshed too (a new token)
     data-live-next    the id of the line that gets the focus when the form's own line is gone
     data-live-key     what this form ticks off; the form with the same data-live-undo on the new page puts it back
     data-live-toast   where the message shows (role=status), with that undo
   Without this file, when the answer is another page, or when anything fails, the form is sent the ordinary way. */
(() => {
  'use strict';
  const toast = document.querySelector('[data-live-toast]');
  if (!toast || !window.fetch || !window.DOMParser) return;
  const find = (id, page = document) => (id ? page.getElementById(id) : null);
  const reveal = (el) => { for (let fold = el?.parentElement?.closest('details'); fold; fold = fold.parentElement?.closest('details')) fold.open = true; };

  /* Back from a form that was sent the ordinary way: a line in a folded list is opened, also where the browser does not. */
  const target = find(decodeURIComponent(location.hash.slice(1)));
  if (target?.closest('details:not([open])')) {
    reveal(target);
    target.scrollIntoView({ block: 'nearest' });
  }

  /* ---- the message ---- */
  const text = toast.querySelector('[data-live-text]');
  const undoHere = toast.querySelector('[data-live-undo-here]');
  const close = toast.querySelector('[data-live-close]');
  let timer = 0;
  const hide = () => {
    clearTimeout(timer);
    if (toast.contains(document.activeElement)) document.getElementById('main')?.focus({ preventScroll: true });
    toast.classList.remove('is-shown');
    close.hidden = true;
    undoHere.replaceChildren();
    text.textContent = '';
  };
  // At least 20 s, and as long as the pointer or the focus is on it (as the message of an ordinary page, portaal.js).
  const stay = () => { clearTimeout(timer); timer = setTimeout(hide, 20000); };
  for (const type of ['pointerenter', 'focusin']) toast.addEventListener(type, () => clearTimeout(timer));
  for (const type of ['pointerleave', 'focusout']) toast.addEventListener(type, stay);
  close.addEventListener('click', hide);
  const say = (message, undo) => {
    document.querySelector('[data-toast]')?.setAttribute('hidden', '');
    undoHere.replaceChildren(...(undo ? [undo] : []));
    text.textContent = '';
    requestAnimationFrame(() => { text.textContent = message; });
    close.hidden = false;
    toast.classList.add('is-shown');
    stay();
  };

  /* ---- the new page ---- */
  const refresh = (page, form, ring) => {
    const line = form.closest('li[id]')?.id;
    const card = form.closest('section[id]')?.id;
    const before = find(card)?.getBoundingClientRect().top;
    const had = document.activeElement;
    // Someone who went on typing elsewhere keeps the focus; a button that is replaced hands it on.
    const passes = !had || had === document.body || toast.contains(had) || had.closest('[data-live]') !== null || form.contains(had);
    const folds = new Map([...document.querySelectorAll('[data-live] details[id]')].map((fold) => [fold.id, fold.open]));
    for (const part of document.querySelectorAll('[data-live]')) {
      const fresh = find(part.id, page);
      if (fresh) part.replaceChildren(...fresh.childNodes);
    }
    for (const [id, open] of folds) {
      const fold = find(id);
      if (fold) fold.open = open;
    }
    const fresh = form.isConnected && !toast.contains(form) ? find(form.id) : null;
    const own = fresh === form ? find(form.id, page) : null;
    if (own) form.replaceWith(own);
    // The timer in the bar starts and stops along.
    const clock = document.querySelector('.bar [data-ur-timer]');
    const running = page.querySelector('.bar [data-ur-timer]');
    if (clock && running) clock.replaceWith(running);
    const after = find(card)?.getBoundingClientRect().top;
    if (before !== undefined && after !== undefined && after !== before) scrollBy(0, after - before);

    const undo = form.dataset.liveKey ? document.querySelector(`[data-live-undo="${CSS.escape(form.dataset.liveKey)}"]`)?.cloneNode(true) : null;
    if (undo) undo.dataset.liveNext = line || '';
    say(page.getElementById('errors')?.textContent.trim() || page.querySelector('template[data-toast-message]')?.content.textContent.trim() || 'Bijgewerkt.', undo);

    if (!passes) return;
    const place = own || find(had?.id) || find(form.dataset.liveNext) || find(line) || find(card);
    const control = own ? own.querySelector('[aria-invalid=true]') || own.querySelector('input:not([type=hidden])')
      : place?.matches('button, a[href], input') ? place : place?.querySelector('summary, button, a[href], input:not([type=hidden])');
    reveal(control);
    control?.focus({ preventScroll: true, focusVisible: ring });
  };

  /* ---- sending: one at a time, so three quick ticks are three ticks; the last answer has all of them ---- */
  let queue = Promise.resolve();
  let waiting = 0;
  const send = async (form, body, ring) => {
    try {
      const response = await fetch(form.action, { method: 'POST', body, headers: { Accept: 'text/html' } });
      if (!response.ok || !response.redirected || new URL(response.url).pathname !== location.pathname) throw new Error('not this page');
      const page = new DOMParser().parseFromString(await response.text(), 'text/html');
      if (waiting === 1) refresh(page, form, ring);
    } catch {
      form.submit();
    }
  };
  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (event.defaultPrevented || !(form instanceof HTMLFormElement) || !form.matches('[data-live-form]')) return;
    event.preventDefault();
    if (form.getAttribute('aria-busy') === 'true') return;
    form.setAttribute('aria-busy', 'true');
    const button = event.submitter;
    const ring = button?.matches(':focus-visible') ?? false;
    const body = new FormData(form);
    form.closest('[popover]')?.hidePopover?.();
    if (form.dataset.liveKey) form.closest('li')?.classList.add('is-busy');
    waiting += 1;
    queue = queue.then(() => send(form, body, ring)).finally(() => { waiting -= 1; });
  });
})();
