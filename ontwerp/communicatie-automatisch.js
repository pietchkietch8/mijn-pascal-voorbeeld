/* Communicatie · Automatisch: the page of one automation. Everything on it works without this file.
     data-ca-form    the form „Wanneer”: only the fields that belong to what is chosen show (data-ca-for), the parts around it
                     (data-ca-part) follow what is chosen (data-ca-moments), and as long as something is not saved the page says so
     data-ca-dates   a list of dates to add to and take from; its value is the most there can be
     data-ca-on      "Zet aan": saves first when the form has something that is not saved
     data-ca-ask     the dialog a link or the server asks for; data-ca-cancel in it closes it */
(() => {
 'use strict';
 const q = (selector, root = document) => root.querySelector(selector);
 const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));

 /* Annuleren leads to the page without the question. Here the page is already there, so it closes the dialog as its cross does. */
 for (const link of all('dialog [data-ca-cancel]')) {
  link.addEventListener('click', (event) => {
   const cross = q('.cap [data-close]', link.closest('dialog'));
   if (!cross) return;
   event.preventDefault();
   cross.click();
  });
 }

 const asked = q('[data-ca-ask]')?.dataset.caAsk;
 const question = asked ? document.getElementById(asked) : null;
 if (question instanceof HTMLDialogElement) {
  /* Once every script is there, so this one opens and closes as all others do. Nobody clicked, so nothing in it is chosen yet. */
  document.addEventListener('DOMContentLoaded', () => {
   if (question.open) return;
   question.tabIndex = -1;
   question.showModal();
   question.focus({ preventScroll: true });
  }, { once: true });
  const address = new URL(location.href);
  address.searchParams.delete('vraag');
  history.replaceState(history.state, '', address);
 }

 const form = q('[data-ca-form]');
 if (!form) return;
 form.classList.add('is-live');

 /* ── Only the fields that belong to what is chosen ── */
 const chosen = all('[data-ca-frequency],[data-ca-event],[data-ca-moment],[data-ca-kind]', form);
 const fit = () => {
  const names = chosen.map((field) => field.value);
  for (const field of all('[data-ca-for]', form)) field.hidden = !field.dataset.caFor.split(' ').some((name) => names.includes(name));
 };

 /* ── What it is about goes along with how often ──
    Who changes a review per quarter into one per year means the whole year, unless something else was chosen there. The report of
    a month is always about a month. */
 const often = q('[data-ca-frequency]', form), about = q('[data-ca-along]', form);
 let along = about?.value === often?.value;
 often?.addEventListener('input', () => {
  if (along && about && Array.from(about.options).some((one) => one.value === often.value)) about.value = often.value;
 });
 about?.addEventListener('input', () => { along = about.value === often?.value; });

 /* ── A list of dates ── */
 const dates = q('[data-ca-dates]', form);
 const list = dates && q('ul', dates), fresh = dates && q('template', dates), add = dates && q('[data-ca-add]', dates);
 const cross = (item) => q('button', item);
 const number = () => {
  const rows = all('li', list);
  rows.forEach((item, index) => {
   q('input', item).setAttribute('aria-label', 'Datum ' + (index + 1));
   cross(item).setAttribute('aria-label', 'Haal datum ' + (index + 1) + ' weg');
   cross(item).hidden = rows.length === 1;
  });
  add.hidden = rows.length >= Number(dates.dataset.caDates);
 };
 if (dates) {
  for (const item of all('li', list)) item.append(document.importNode(cross(fresh.content), true));
  number();
  add.addEventListener('click', () => {
   list.append(document.importNode(fresh.content, true));
   number();
   q('li:last-child input', list).focus();
   follow();
  });
  list.addEventListener('click', (event) => {
   const button = event.target instanceof Element ? event.target.closest('button') : null;
   if (!button) return;
   const item = button.closest('li'), next = item.nextElementSibling || item.previousElementSibling;
   item.remove();
   number();
   (cross(next).hidden ? q('input', next) : cross(next)).focus();
   follow();
  });
 }

 /* ── What is not saved yet ──
    Compared with what the server put in the fields: a browser that goes back fills in what was typed before this runs. */
 const words = (now) => Array.from(form.elements).filter((field) => field.name && field.type !== 'hidden' && field.type !== 'submit').map((field) => {
  if (field.type === 'checkbox' || field.type === 'radio') return (now ? field.checked : field.defaultChecked) ? field.name + '=' + field.value : '';
  if (field instanceof HTMLSelectElement) {
   const option = now ? field.selectedOptions[0] : Array.from(field.options).find((one) => one.defaultSelected) || field.options[0];
   return field.name + '=' + (option ? option.value : '');
  }
  const value = now ? field.value : field.defaultValue;
  return field.name.endsWith('[]') && !value ? '' : field.name + '=' + value;
 }).filter(Boolean).join('&');
 const kept = words(false);
 const state = q('[data-ca-state]', form), rest = state?.dataset.caState || '';
 const on = q('[data-ca-on]'), onWord = on && q('span', on);
 let leaving = false;
 const guard = (event) => {
  if (leaving) return;
  event.preventDefault();
  event.returnValue = '';
 };
 const open = () => form.hasAttribute('data-ca-dirty');
 const mark = () => {
  const dirty = form.hasAttribute('data-ca-typed') || words(true) !== kept;
  form.toggleAttribute('data-ca-dirty', dirty);
  if (onWord) onWord.textContent = dirty ? 'Bewaar en zet aan' : 'Zet aan';
  if (dirty) addEventListener('beforeunload', guard);
  else removeEventListener('beforeunload', guard);
  tell();
 };

 /* ── The page around the form, for what is in it now ── */
 const ahead = q('[data-ca-part=momenten]'), live = q('[data-ca-live]');
 const next = () => (ahead && q('[data-ca-says]', ahead)?.dataset.caNext) || '';
 const tell = () => {
  if (!state) return;
  const bold = document.createElement('b');
  bold.textContent = 'Nog niet bewaard.';
  state.replaceChildren(...(open() ? [bold, ' ' + (next() || rest)] : [rest]));
 };
 let waiting = 0, asking = null, shown = words(false);
 const ask = async () => {
  const now = words(true);
  if (!ahead || now === shown) return;
  const body = new FormData(form);
  body.delete('_method');
  asking?.abort();
  const mine = asking = new AbortController();
  ahead.setAttribute('aria-busy', 'true');
  try {
   const answer = await fetch(form.dataset.caMoments, { method: 'POST', body, signal: mine.signal, headers: { Accept: 'text/html', 'X-Requested-With': 'XMLHttpRequest' } });
   if (!answer.ok) throw new Error(String(answer.status));
   const page = new DOMParser().parseFromString(await answer.text(), 'text/html');
   if (mine !== asking) return;
   /* Signed out in the meantime: the answer is the page to sign in, and that does not belong here. */
   if (!q('[data-ca-says]', page)) throw new Error('other page');
   for (const part of all('[data-ca-part]', page)) q(`[data-ca-part=${part.dataset.caPart}]`)?.replaceChildren(...part.childNodes);
   shown = now;
   tell();
   if (live) live.textContent = [...new Set([q('[data-ca-says]', ahead)?.textContent.trim(), next()])].filter(Boolean).join('. ');
  } catch {
   if (mine !== asking || leaving) return;
   /* What is there now is about another choice: better nothing than something that is not true. */
   const title = q('.blockhead', ahead), note = document.createElement('p');
   note.className = 'cm-quiet';
   note.textContent = 'Dit kon nu niet worden bijgewerkt. Na het bewaren staat het hier weer.';
   ahead.replaceChildren(...(title ? [title] : []), note);
   shown = '';
   tell();
  } finally {
   if (mine === asking) ahead.removeAttribute('aria-busy');
  }
 };
 const follow = () => {
  mark();
  clearTimeout(waiting);
  waiting = setTimeout(ask, 350);
 };
 for (const kind of ['input', 'change']) form.addEventListener(kind, () => { fit(); follow(); });
 form.addEventListener('submit', () => { leaving = true; clearTimeout(waiting); });
 /* Back to a page the browser kept: after it was saved it is out of date. Otherwise what was typed is there again. */
 addEventListener('pageshow', (event) => {
  if (event.persisted && leaving) { location.reload(); return; }
  fit();
  follow();
 });

 /* "Zet aan" with something that is not saved: first save, then on. Before the click reaches the button, that may open a dialog. */
 document.addEventListener('click', (event) => {
  if (!on || !open() || !(event.target instanceof Node) || !on.contains(event.target)) return;
  event.preventDefault();
  event.stopPropagation();
  const both = document.createElement('input');
  both.type = 'hidden';
  both.name = 'aan';
  both.value = '1';
  form.append(both);
  form.requestSubmit();
 }, true);

 fit();
 mark();
 q('[aria-invalid=true]', form)?.focus();
})();
