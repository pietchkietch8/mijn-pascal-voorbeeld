/* L6 · Activiteit: "bijna aangevraagd". An aanvraag form with data-draft="aanvraag" tells the portal once that its sheet
   opened (stage=open) and, a moment after typing stops, what is in it so far (stage=draft), so Pascal can follow up on an
   aanvraag that was never sent. The server keeps only the fields of the form, encrypted, and deletes them on sending; the
   form opens with them again. The line that says so ([data-draft-note]) shows only where this runs. The klantweergave
   leaves the hook out. Without JavaScript nothing is posted. No cookies, no storage, no globals. */
(() => {
  'use strict';

  const forms = document.querySelectorAll('form[data-draft="aanvraag"][data-draft-url]');
  if (!forms.length || !('fetch' in window) || !('FormData' in window)) return;

  const WAIT = 1500;

  forms.forEach((form) => {
    const url = form.dataset.draftUrl;
    const token = form.querySelector('input[name="_token"]');
    const sheet = form.closest('dialog');
    const note = form.querySelector('[data-draft-note]');
    if (note) note.hidden = false;
    let opened = false;
    let dirty = false;
    let sending = false;
    let timer = 0;

    const post = (stage, keepalive) => {
      const body = stage === 'draft' ? new FormData(form) : new FormData();
      if (token) body.set('_token', token.value);
      body.set('stage', stage);
      return fetch(url, {
        method: 'POST',
        body,
        credentials: 'same-origin',
        keepalive: Boolean(keepalive),
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      }).catch(() => {});
    };

    const flush = (keepalive) => {
      clearTimeout(timer);
      if (!dirty || sending) return;
      dirty = false;
      post('draft', keepalive);
    };

    const open = () => {
      if (opened) return;
      opened = true;
      post('open');
    };

    const changed = () => {
      if (sending) return;
      dirty = true;
      clearTimeout(timer);
      timer = setTimeout(() => flush(false), WAIT);
    };

    if (sheet instanceof HTMLDialogElement) {
      if (sheet.open) open();
      new MutationObserver(() => { if (sheet.open) open(); }).observe(sheet, { attributes: true, attributeFilter: ['open'] });
      sheet.addEventListener('close', () => flush(false));
    } else {
      open();
    }

    form.addEventListener('input', changed);
    form.addEventListener('change', changed);
    form.addEventListener('submit', () => { sending = true; clearTimeout(timer); });
    window.addEventListener('pagehide', () => flush(true));
  });
})();
