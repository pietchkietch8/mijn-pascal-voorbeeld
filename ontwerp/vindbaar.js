/* Vindbaarheid · every website on one page (/klanten/vindbaarheid), and the same check on the page Website of a client. Both work
   without this file: every button is an ordinary form. With it the page stays where it is.
     data-vb-form    a form that is sent in the background; data-vb-quiet: what changed is seen where it was tapped, so nothing pops up
     data-vb-slow    a form that reads a website: its line shows that it is busy
     data-vb-live    a part the server draws again, matched by its id; it is only touched when it differs, and a line never moves. What
                     somebody was still typing or choosing in it stays
     data-vb-all     "Alles nakijken": one website after another until none is left (data-vb-left, data-vb-next), or until Stoppen
     data-vb-says    the message for what went wrong
   When the answer is another page, or anything fails, the form is sent the ordinary way. */
(() => {
 'use strict';
 if (!window.fetch || !window.DOMParser) return;
 const q = (selector, root = document) => root.querySelector(selector);
 const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
 const byId = (id, page = document) => (id ? page.getElementById(id) : null);
 const known = new Map();
 let run = null;

 /* ── What is said ── */
 const said = document.createElement('p');
 said.className = 'sr-only';
 said.setAttribute('role', 'status');
 document.getElementById('main').append(said);
 const message = (page) => q('template[data-toast-message]', page)?.content.textContent.trim() ?? '';
 const pop = (text) => {
  const piece = document.importNode(q('[data-vb-says]').content, true);
  q('template[data-toast-message]', piece).content.textContent = text;
  q('[data-toast]')?.remove();
  document.getElementById('main').prepend(piece);
  document.dispatchEvent(new Event('mp:toast'));
 };
 const tell = (page, quiet) => {
  const wrong = byId('errors', page)?.textContent.trim(), text = wrong || message(page);
  if (!text) return;
  if (wrong || !quiet) pop(text);
  else { said.textContent = ''; requestAnimationFrame(() => { said.textContent = text; }); }
 };

 /* A sheet covers the page: what went wrong with it stands in the sheet itself, until it closes. */
 const refuse = (sheet, page) => {
  const note = Object.assign(document.createElement('div'), { className: 'flash-error', textContent: byId('errors', page).textContent.trim() });
  note.setAttribute('role', 'alert');
  q('.flash-error', sheet)?.remove();
  q('h2', sheet).after(note);
  note.scrollIntoView({ block: 'nearest' });
  sheet.addEventListener('close', () => note.remove(), { once: true });
 };

 /* ── What he chose or typed in "Zet het zelf" and did not save yet ── */
 const fields = (root) => all('.vb-hand :is(select,textarea)', root);
 const drawnAs = (field) => (field.options ? (Array.from(field.options).find((option) => option.defaultSelected) ?? field.options[0]).value : field.defaultValue);
 const unsaved = (root) => fields(root).filter((field) => field.value !== drawnAs(field)).map((field) => [field.id, field.value]);
 const saved = (form, body) => {
  for (const field of fields(form.parentNode)) {
   if (field.form !== form || field.value !== body.get(field.name)?.replaceAll('\r\n', '\n')) continue;
   if (field.options) for (const option of field.options) option.defaultSelected = option.selected;
   else field.defaultValue = field.value;
  }
 };

 /* What he looks at keeps its place on the screen: the button he tapped, else the heading above it, else its line; without a button the
    first thing in view. Measuring again right after the change also keeps Safari from moving the page itself, which it does when the
    piece it held on to is drawn again. */
 const place = (button) => {
  const shown = (id) => byId(id)?.getClientRects()[0]?.top;
  const first = all('#vb-delen,.vb-site').find((part) => part.getBoundingClientRect().bottom > 96);
  const tops = [button?.id, button?.closest('.vb-part')?.getAttribute('aria-labelledby'), button?.closest('.vb-site')?.id, first?.id]
   .map((id) => [id, shown(id)]).filter(([, top]) => top !== undefined);
  return () => {
   const [id, top] = tops.find(([one]) => shown(one) !== undefined) ?? [];
   if (id && Math.abs(shown(id) - top) >= 1) scrollBy({ top: shown(id) - top, behavior: 'instant' });
  };
 };

 /* ── What the server drew, taken over ── */
 const take = (page, button = null) => {
  const settle = place(button);
  const active = document.activeElement, had = active?.id, caret = active?.matches('textarea') ? [active.selectionStart, active.selectionEnd] : null;
  const folds = new Map(all('[data-vb-live] details[id]').map((fold) => [fold.id, fold.open]));
  for (const part of all('[data-vb-live]')) {
   const fresh = byId(part.id, page);
   /* While he chooses in a sheet the sheets stay, and while a run goes on its button counts. */
   if (!fresh || q('dialog[open]', part) || (run && part.matches('[data-vb-all]'))) continue;
   for (const { name, value } of Array.from(fresh.attributes)) if (part.getAttribute(name) !== value) part.setAttribute(name, value);
   const drawn = fresh.innerHTML;
   if ((known.get(part.id) ?? part.innerHTML) === drawn && !q('[data-vb-touched]', part)) continue;
   known.set(part.id, drawn);
   const kept = unsaved(part);
   part.replaceChildren(...Array.from(fresh.childNodes, (node) => document.importNode(node, true)));
   for (const [id, value] of kept) if (byId(id)) byId(id).value = value;
  }
  for (const [id, open] of folds) if (byId(id)) byId(id).open = open;
  document.dispatchEvent(new Event('mp:added'));
  settle();
  if (had && document.activeElement?.id !== had) {
   byId(had)?.focus({ preventScroll: true });
   if (caret) byId(had)?.setSelectionRange(...caret);
  }
 };

 /* ── Sending: one at a time, in the order they were tapped; the last answer has all of them ── */
 const post = async (form, body) => {
  const answer = await fetch(form.getAttribute('action'), { method: 'POST', body, headers: { Accept: 'text/html' } });
  if (!answer.ok || new URL(answer.url).pathname !== location.pathname) throw new Error('not this page');
  return { url: new URL(answer.url), page: new DOMParser().parseFromString(await answer.text(), 'text/html') };
 };
 const plainly = (form, button) => {
  if (button?.name) {
   const field = Object.assign(document.createElement('input'), { type: 'hidden', name: button.name, value: button.value });
   form.append(field);
  }
  HTMLFormElement.prototype.submit.call(form);
 };
 /* The answer, the reason or the switch shows what was tapped at once, and a second tap asks the opposite. A double click is one tap. */
 const TAPS = '[role=switch],.vb-say button,.vb-tips button';
 let tapped = { id: null, at: 0 };
 const doubled = (button) => {
  const before = tapped;
  tapped = { id: button.id, at: performance.now() };
  return before.id === tapped.id && tapped.at - before.at < 600;
 };
 const press = (button) => {
  if (button.matches('[role=switch]')) {
   button.setAttribute('aria-checked', String(button.value === '1'));
   button.value = button.value === '1' ? '0' : '1';
  } else if (button.matches('.vb-say button')) {
   /* Taken back, or the same as the website says itself: then the website counts again. */
   const read = button.form.dataset.vbRead, now = button.getAttribute('aria-pressed') === 'true' ? read : button.dataset.vbAnswer;
   for (const other of all('button', button.form)) {
    const answer = other.dataset.vbAnswer;
    other.setAttribute('aria-pressed', String(answer === now));
    other.value = answer === now || answer === read ? '' : answer;
   }
  } else if (button.matches('.vb-tips button')) {
   button.setAttribute('aria-pressed', String(button.value === '1'));
   button.value = button.value === '1' ? '0' : '1';
  } else { return; }
  button.dataset.vbTouched = '';
 };
 const busy = (form, on, site = null) => {
  if (on) form.setAttribute('aria-busy', 'true');
  else form.removeAttribute('aria-busy');
  if (form.matches('[data-vb-slow]')) site?.classList.toggle('is-reading', on);
 };
 let line = Promise.resolve(), waiting = 0;
 const send = (form, button) => {
  /* The form itself may be drawn again before it is done; its line and its sheet stay. */
  const body = new FormData(form), sheet = form.closest('dialog'), site = form.closest('.vb-site');
  if (button?.name) body.append(button.name, button.value);
  const value = button?.value;
  press(button);
  if (!button.matches(TAPS)) busy(form, true, site);
  waiting += 1;
  line = line.then(async () => {
   try {
    const { page } = await post(form, body);
    if (byId('errors', page) && sheet) {
     refuse(sheet, page);
     return;
    }
    if (!byId('errors', page)) {
     sheet?.close();
     saved(form, body);
    }
    if (waiting > 1) return;
    take(page, button);
    tell(page, form.matches('[data-vb-quiet]'));
   } catch {
    if (button) button.value = value;
    plainly(form, button);
   }
  }).finally(() => {
   waiting -= 1;
   busy(form, false, site);
  });
 };

 /* ── "Alles nakijken" ── */
 const reading = (id) => { for (const site of all('.vb-site')) site.classList.toggle('is-reading', site.id === id); };
 const readAll = async (form, button) => {
  const label = q('[data-vb-label]', form), stop = q('[data-vb-stop]', form), body = new FormData(form);
  const total = Number(form.dataset.vbLeft);
  let left = total, next = form.dataset.vbNext, since = null, last = null;
  run = { stopped: false };
  busy(form, true);
  stop.hidden = false;
  stop.disabled = false;
  body.set('kort', '1');
  try {
   while (left > 0 && !run.stopped) {
    label.textContent = `${total - left + 1} van ${total}`;
    reading(next);
    const { url, page } = await post(form, body);
    last = page;
    if (byId('errors', page)) break;
    since = url.searchParams.get('vanaf');
    const fresh = byId(form.id, page);
    [left, next] = since ? [Number(fresh.dataset.vbLeft), fresh.dataset.vbNext] : [0, null];
    if (since) {
     body.set('vanaf', since);
     take(page);
    }
   }
  } catch {
   run = null;
   plainly(form, button);
   return;
  }
  /* Stopped, or it could not go on: the whole page once more, with how many are left. */
  let page = last;
  if (since) {
   const answer = await fetch(`${location.pathname}?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(location.search)), vanaf: since })}`, { headers: { Accept: 'text/html' } }).catch(() => null);
   if (answer?.ok) page = new DOMParser().parseFromString(await answer.text(), 'text/html');
  }
  run = null;
  reading(null);
  busy(form, false);
  known.delete(form.id);
  stop.hidden = true;
  take(page);
  tell(last, false);
 };

 document.addEventListener('submit', (event) => {
  const form = event.target, button = event.submitter;
  if (event.defaultPrevented || !form.matches('[data-vb-form],[data-vb-all]')) return;
  event.preventDefault();
  if (form.getAttribute('aria-busy') === 'true' || (button?.matches(TAPS) && doubled(button))) return;
  if (form.matches('[data-vb-all]')) readAll(form, button);
  else send(form, button);
 });
 document.addEventListener('click', (event) => {
  const stop = event.target.closest('[data-vb-stop]');
  if (!stop || !run) return;
  run.stopped = true;
  stop.disabled = true;
 });
})();
