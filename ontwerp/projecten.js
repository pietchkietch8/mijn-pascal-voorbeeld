/* Projectruimte: project templates, link presets and kinds, and the invite shortcut. One strict-mode IIFE, data-* hooks, no globals. */
(() => {
  'use strict';

  /* Nieuw project: a template fills the steps, as long as Pascal did not type his own (or only kept the last template),
     and sets "Paskamer gebruiken", as long as Pascal did not tick or untick it himself. */
  for (const select of document.querySelectorAll('[data-project-template]')) {
    const steps = select.form && select.form.querySelector('[data-project-steps]');
    if (!steps) continue;
    const paskamer = select.form.querySelector('[data-project-paskamer]');
    let applied = '';
    let chosen = false;
    const apply = () => {
      const option = select.selectedOptions[0];
      const lines = option ? option.dataset.steps || '' : '';
      if (steps.value.trim() === '' || steps.value === applied) {
        steps.value = lines;
        applied = lines;
      }
      if (paskamer && !chosen) paskamer.checked = !!option && option.dataset.paskamer === '1';
    };
    select.addEventListener('change', apply);
    if (paskamer) paskamer.addEventListener('change', () => { chosen = true; });
    select.form.addEventListener('reset', () => { applied = ''; chosen = false; });
  }

  /* "Mail de klant" goes along with what the client waits for, as long as Pascal did not tick or untick it himself: one of
     its statuses when that is a new one, or a new bericht. */
  for (const box of document.querySelectorAll('[data-project-mail]:not(:disabled)')) {
    const status = box.form && box.form.elements.namedItem('status');
    const reply = box.form && box.form.elements.namedItem('reply');
    if (!status) continue;
    const saved = [...status.options].find((option) => option.defaultSelected);
    let chosen = false;
    const follow = () => {
      if (chosen) return;
      const moved = !saved || status.value !== saved.value;
      const said = !!reply && reply.value.trim() !== '' && reply.value !== reply.defaultValue;
      box.checked = said || (moved && box.dataset.projectMail.split(' ').includes(status.value));
    };
    status.addEventListener('change', follow);
    if (reply) reply.addEventListener('input', follow);
    box.addEventListener('change', () => { chosen = true; });
    box.form.addEventListener('reset', () => { chosen = false; });
  }

  /* Fields for one kind of link only (the Paskamer-koppeling of a presentation) follow the chosen kind. */
  const followKind = (kind) => {
    for (const part of kind.form.querySelectorAll('[data-kind-only]')) {
      part.hidden = part.dataset.kindOnly !== kind.value;
    }
  };
  for (const kind of document.querySelectorAll('[data-link-kind]')) {
    if (!kind.form) continue;
    kind.addEventListener('change', () => followKind(kind));
    kind.form.addEventListener('reset', () => queueMicrotask(() => followKind(kind)));
    followKind(kind);
  }

  /* "Hoort vaak bij dit project: + Presentatie" opens Link toevoegen with that kind chosen. */
  for (const button of document.querySelectorAll('[data-link-preset]')) {
    button.addEventListener('click', () => {
      const dialog = document.getElementById(button.dataset.open);
      const form = dialog && dialog.querySelector('form');
      const kind = form && form.querySelector('[data-link-kind]');
      if (!kind) return;
      kind.value = button.dataset.linkPreset;
      followKind(kind);
      form.dispatchEvent(new Event('mp:pristine'));
    });
  }

  /* Toegang?uitnodigen=1 (the invite call-to-action) opens "Wie krijgt toegang?" right away. */
  const invite = document.getElementById('invite');
  if (invite instanceof HTMLDialogElement && !document.getElementById('errors')
      && new URLSearchParams(location.search).get('uitnodigen') === '1') {
    invite.showModal();
    history.replaceState(null, '', location.pathname);
  }
})();
