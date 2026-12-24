/* Communicatie · the step Versturen and the report. Both pages work without this file; with it nothing jumps.
     data-cv-live    a part the server draws again: matched by id, only touched when it changed
     data-cv-form    the choices of Versturen: saved at once, and the dark button asks its question on the same page
     data-cv-poll    look again every so many seconds while something is on its way; not while the tab is hidden
     data-cv-once    a form that is sent once, however often it is clicked
     data-cv-test    the test to Pascal's own address: what was chosen but not saved, such as the moment, stays as it is */
(() => {
 'use strict';
 const q = (selector, root = document) => root.querySelector(selector);
 const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));

 /* The parts of a page the server made, put in this one. What has the focus gets it back, and what was unfolded stays open. */
 const drawn = new Map();
 const draw = (page) => {
  for (const part of all('[data-cv-live]')) {
   const fresh = part.id ? page.getElementById(part.id) : null;
   if (!fresh || fresh.isEqualNode(part) || drawn.get(part.id) === fresh.innerHTML) continue;
   drawn.set(part.id, fresh.innerHTML);
   const held = part.contains(document.activeElement) ? document.activeElement : null;
   const place = held ? all('a[href],button,input,select,summary', part).indexOf(held) : -1;
   const folds = new Map(all('details', part).map((fold) => [q('summary', fold)?.textContent, fold.open]));
   part.className = fresh.className;
   part.replaceChildren(...fresh.cloneNode(true).childNodes);
   for (const fold of all('details', part)) fold.open = folds.get(q('summary', fold)?.textContent) ?? fold.open;
   if (place >= 0) all('a[href],button,input,select,summary', part)[place]?.focus({ preventScroll: true });
  }
 };
 /* portaal.js bound the buttons that open a dialog when the page came; these came later. */
 document.addEventListener('click', (event) => {
  const opener = event.target instanceof Element ? event.target.closest('[data-cv-live] [data-open]') : null;
  const dialog = opener && document.getElementById(opener.dataset.open);
  if (!(dialog instanceof HTMLDialogElement) || event.defaultPrevented) return;
  event.preventDefault();
  dialog.showModal();
 });
 const read = async (response) => {
  if (!response.ok) throw new Error('status ' + response.status);
  return new DOMParser().parseFromString(await response.text(), 'text/html');
 };

 /* A dialog that was filled again: its own buttons to close it have to be bound again too. */
 const fill = (dialog, page) => {
  const fresh = page.getElementById(dialog.id), body = q('.dialog-body', dialog), next = fresh && q('.dialog-body', fresh);
  if (!body || !next) return false;
  body.replaceChildren(...next.cloneNode(true).childNodes);
  for (const button of all('[data-close]', dialog)) button.addEventListener('click', () => dialog.close());
  return fresh.hasAttribute('open');
 };
 document.addEventListener('submit', (event) => {
  const form = event.target;
  if (event.defaultPrevented || !form.matches('[data-cv-once]')) return;
  if (form.getAttribute('aria-busy') === 'true') { event.preventDefault(); return; }
  form.setAttribute('aria-busy', 'true');
 });
 addEventListener('pageshow', () => { for (const form of all('form[aria-busy]')) form.removeAttribute('aria-busy'); });

 /* A dialog the server opened for a browser without JavaScript (portaal.js took its "open" off): from here on top of the page. */
 const sheets = { plannen: 'cv-vraag', verplaatsen: 'cv-verplaats', annuleren: 'cv-annuleer', stoppen: 'cv-stop', weghalen: 'cv-weg', sjabloon: 'cv-sjabloon' };
 const sheet = document.getElementById(sheets[new URLSearchParams(location.search).get('venster')] || '');
 if (sheet instanceof HTMLDialogElement) {
  history.replaceState(null, '', location.pathname + location.hash);
  if (!q('dialog[open]') && q('form', sheet)) sheet.showModal();
 }

 const form = q('[data-cv-form]');
 let queue = Promise.resolve();
 if (form) {
  const bar = q('#cv-bar'), dialog = q('#cv-vraag'), preview = q('[data-cm-preview]');
  const saver = q('[data-cv-save]', form);
  if (saver) saver.hidden = true;
  const picked = (name) => q(`[name=${name}]:checked`, form)?.value;

  /* "Plan in voor morgen om 09:00": the words of the card, or the day and time that were typed. */
  const words = () => {
   const label = q('[data-cv-plan]', form);
   if (!label) return;
   const when = picked('wanneer');
   let moment = '';
   if (when === 'zelf') {
    const day = form.elements.dag.value, time = form.elements.tijd.value;
    const date = day && time ? new Date(day + 'T' + time) : null;
    if (date && !Number.isNaN(date.getTime())) moment = new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' }).format(date) + ' om ' + time.slice(0, 5);
   } else if (when && when !== 'nu') {
    const name = q('b', q('[name=wanneer]:checked', form).closest('label')).textContent;
    moment = name.charAt(0).toLowerCase() + name.slice(1);
   }
   label.replaceChildren('Plan in', Object.assign(document.createElement('span'), { textContent: moment ? ' voor ' + moment : '' }));
  };

  /* One request at a time; the last answer has every choice. Anything unexpected goes the ordinary way. */
  let waiting = 0, asking = false;
  const send = (button) => {
   const body = new FormData(form);
   if (button) { body.append(button.name, button.value); asking = true; }
   waiting += 1;
   bar?.classList.add('is-busy');
   queue = queue.then(async () => {
    // The version this choice builds on is the one the answer before it gave.
    const revision = q('[name=revision]', form);
    body.set('revision', revision.value);
    const response = await fetch(form.action, { method: 'POST', body, headers: { Accept: 'text/html' } });
    if (!response.redirected || new URL(response.url).pathname !== location.pathname) { location.assign(response.url); return; }
    const page = await read(response);
    waiting -= 1;
    revision.value = q('#cv-bar [name=revision]', page)?.value ?? revision.value;
    if (waiting > 0) return;
    asking = false;
    draw(page);
    bar?.classList.remove('is-busy');
    say(page);
    if (dialog && fill(dialog, page)) dialog.showModal();
    else if (button) q('[aria-invalid=true]', form)?.focus();
   }).catch(() => {
    waiting = 0;
    asking = false;
    if (button) { form.append(Object.assign(document.createElement('input'), { type: 'hidden', name: button.name, value: button.value })); form.submit(); } else location.reload();
   });
  };
  /* What was refused stands at the moment or in the list of open points; anything else, such as a second tab, at the top. */
  const say = (page) => {
   const said = page.getElementById('errors'), old = q('#errors');
   old?.remove();
   const field = q('#cv-moment-fout', form), fresh = page.getElementById('cv-moment-fout');
   field?.remove();
   for (const input of all('.cv-own input', form)) { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
   if (fresh) {
    q('.cv-own', form)?.after(document.importNode(fresh, true));
    for (const input of all('.cv-own input', form)) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'cv-moment-fout'); }
   } else if (said) {
    const notice = document.importNode(said, true);
    q('.mp-back')?.before(notice);
    notice.scrollIntoView({ block: 'center' });
   }
  };

  form.addEventListener('change', (event) => {
   const name = event.target.name;
   if (['wanneer', 'dag', 'tijd'].includes(name)) { words(); return; }
   if (name === 'kanaal') q(`[name=vorm][value=${picked('kanaal') === 'portaal' ? 'portaal' : 'mail'}]`, preview || document)?.click();
   const measured = q('.cv-measure > summary > small', form);
   if (measured) measured.textContent = q('.cv-measure input[type=checkbox]:checked', form) ? 'Staat aan' : 'Staat uit';
   send(null);
   queue.then(() => document.dispatchEvent(new Event('cm:saved')));
  });
  form.addEventListener('input', words);
  form.addEventListener('submit', (event) => {
   const button = event.submitter;
   if (!button || button.name !== 'actie') return;
   event.preventDefault();
   if (!asking) send(button);
  });
  words();
 }

 /* A test, as the client that is chosen in the preview gets it, after the choices that are still being saved. The answer is a message
    on this page. */
 const tell = (text) => {
  const toast = document.importNode(q('[data-cv-toast]').content.firstElementChild, true);
  q('[data-toast-message]', toast).content.textContent = text;
  q('[data-toast]')?.remove();
  q('.mp-back').before(toast);
  document.dispatchEvent(new Event('mp:toast'));
 };
 document.addEventListener('submit', (event) => {
  const test = event.target;
  if (event.defaultPrevented || !test.matches('[data-cv-test]')) return;
  event.preventDefault();
  if (test.getAttribute('aria-busy') === 'true') return;
  test.setAttribute('aria-busy', 'true');
  const as = q('[data-cm-preview] select[name=als]');
  if (as) test.elements.als.value = as.value;
  queue = queue.then(async () => {
   const response = await fetch(test.action, { method: 'POST', body: new FormData(test), headers: { Accept: 'text/html' } });
   if (response.ok && new URL(response.url).pathname !== location.pathname) { location.assign(response.url); return; }
   const page = await read(response);
   tell(page.getElementById('errors')?.textContent.trim() || q('[data-toast-message]', page)?.content.textContent.trim() || 'De test is weg.');
  }).catch((error) => {
   if (error instanceof TypeError) tell('Geen verbinding. Probeer het zo weer.'); else test.submit();
  }).finally(() => { for (const form of all('[data-cv-test]')) form.removeAttribute('aria-busy'); });
 });

 /* While something goes out the page looks again by itself. It moves on when the message did. */
 const watched = q('[data-cv-poll]');
 if (watched) {
  let timer = 0;
  const wait = () => {
   clearTimeout(timer);
   const seconds = Number(q('[data-cv-poll]')?.dataset.cvPoll || 0);
   if (seconds > 0 && !document.hidden) timer = setTimeout(look, seconds * 1000);
  };
  const look = async () => {
   try {
    if (q('dialog[open]')) { wait(); return; }
    const response = await fetch(location.href, { headers: { Accept: 'text/html' } });
    if (new URL(response.url).pathname !== location.pathname) { location.assign(response.url); return; }
    draw(await read(response));
   } catch { /* The next look tries again. */ }
   wait();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else if (q('[data-cv-poll]')) look(); });
  wait();
 }
})();
