/* Communicatie · who gets it: the step Ontvangers and a group. The pages work without it, with buttons that ask the server.
     data-co-form     the form of a choice. After every change it asks data-co-ask what the choice leads to and puts the answer in
                      the place of [data-co-reach]; the last answer wins. Nothing is saved by it.
     data-co-follows  the name of a new group: it says what was chosen (data-co-name in the answer) until Pascal types one
     data-co-new      the pattern of a condition, for the list ([data-co-rows]) a button add:list:condition names
     data-co-search   a field that hides what does not match in the [data-co-values] beside it
     data-co-client   one client in the list to pick from: the whole client, or some of its people
   And the page Communicatie in a dossier, where every row is a link and every switch has a button:
     data-co-send     a form with one switch, saved as soon as it is turned
     data-co-open     a message, opened in the window [data-co-letter] instead of as a page (Berichten\ClientMessage::look) */
(() => {
 'use strict';
 const q = (selector, root = document) => root.querySelector(selector);
 const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
 const plain = (text) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

 /* ---- find by typing ---- */
 /* A condition that was found by one of its values, such as the name of a tool, takes that value along: "Gebruikt de tool: ClickHello". */
 const aim = (button, words) => {
  const [does, list, field] = button.value.split(':'), own = plain(button.dataset.coLabel + ' ' + q('small', button.closest('[data-co-group]')).textContent);
  const rest = words.filter((word) => !own.includes(word)), pattern = q('template[data-co-new="' + field + '"]');
  const found = rest.length && pattern ? all('.co-tick', pattern.content).filter((tick) => rest.every((word) => plain(tick.textContent).includes(word))) : [];
  const only = found.length === 1 ? found[0] : null;
  button.value = [does, list, field].concat(only ? q('input', only).value : []).join(':');
  button.textContent = button.dataset.coLabel + (only ? ': ' + only.textContent.trim() : '');
 };
 const search = (box) => {
  const input = q('input', box), values = q('[data-co-values]', box.parentElement), none = q('[data-co-none]', box.parentElement);
  if (!input || !values) return;
  box.hidden = false;
  const items = q('[data-co-words]', values) ? all('[data-co-words]', values) : [...values.children];
  const show = () => {
   const words = plain(input.value).split(/\s+/).filter(Boolean);
   for (const item of items) {
    const text = plain(item.dataset.coWords || item.textContent);
    item.hidden = !words.every((word) => text.includes(word));
   }
   for (const item of items) if (item.dataset.coLabel) aim(item, words);
   for (const group of all('[data-co-group]', values)) group.hidden = !q('[data-co-words]:not([hidden])', group);
   if (none) none.hidden = items.some((item) => !item.hidden);
  };
  input.addEventListener('input', show);
  input.addEventListener('keydown', (event) => {
   if (event.key === 'Escape' && input.value !== '') {
    event.preventDefault();
    input.value = '';
    show();
   }
   if (event.key !== 'Enter') return;
   /* Enter takes the first one that is left, never the button that saves the page. */
   event.preventDefault();
   const first = input.value.trim() === '' ? null : items.find((item) => !item.hidden);
   if (first) (first.matches('button') ? first : q('input[type=checkbox]', first))?.click();
  });
 };
 for (const box of all('[data-co-search]')) search(box);

 /* ---- a switch that saves itself ---- */
 for (const sender of all('form[data-co-send]')) {
  q('button', sender).hidden = true;
  sender.addEventListener('change', () => sender.requestSubmit());
 }

 /* ---- a message as this client has it ---- */
 const letter = q('[data-co-letter]');
 if (letter) {
  const sheet = letter.closest('dialog'), frame = q('iframe', letter), screen = frame.parentElement;
  let look = null, eye = '', shape = '';
  const load = () => {
   screen.setAttribute('aria-busy', 'true');
   frame.contentWindow.location.replace(look.url + '?' + new URLSearchParams({ als: eye, vorm: shape }));
  };
  /* The mail in full: the window scrolls, not the frame in it. */
  const fit = () => {
   const page = frame.contentDocument?.documentElement;
   if (!page) return;
   frame.style.height = '320px';
   frame.style.height = Math.min(6000, Math.max(320, page.scrollHeight)) + 'px';
  };
  frame.addEventListener('load', () => {
   /* The animation takes the window apart for a moment once it is shut, and that loads the empty frame again. */
   if (!look || !sheet.open) return;
   screen.removeAttribute('aria-busy');
   fit();
   /* The title as this person reads it. */
   q('h2', sheet).textContent = frame.contentDocument.title || look.title;
   for (const link of all('a[href]', frame.contentDocument)) link.target = '_blank';
   for (const image of all('img', frame.contentDocument)) if (!image.complete) image.addEventListener('load', fit, { once: true });
  });
  const offer = (place, options, pick) => {
   const names = Object.entries(options);
   place.hidden = names.length < 2;
   place.replaceChildren(...names.map(([value, name], index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.setAttribute('aria-pressed', String(index === 0));
    button.addEventListener('click', () => {
     for (const other of place.children) other.setAttribute('aria-pressed', String(other === button));
     pick(value);
     load();
    });
    return button;
   }));
   pick(names[0]?.[0] ?? '');
  };
  for (const link of all('[data-co-open]')) {
   link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    look = JSON.parse(link.dataset.coOpen);
    q('h2', sheet).textContent = look.title;
    q('.cap small', sheet).textContent = look.when;
    q('[data-co-page]', letter).href = look.page;
    offer(q('[data-co-forms]', letter), look.forms, (value) => { shape = value; });
    offer(q('[data-co-eyes]', letter), look.eyes, (value) => { eye = value; });
    /* Safari gives a clicked link no focus; with it the window hands the focus back when it closes. */
    link.focus({ preventScroll: true });
    sheet.showModal();
    /* Not on the scrolling body of the window, which would get a ring around all of it. */
    q('[data-close]', sheet)?.focus({ preventScroll: true });
    load();
   });
  }
  sheet.addEventListener('close', () => {
   look = null;
   frame.contentWindow.location.replace('about:blank');
  });
  addEventListener('resize', () => { if (look) fit(); }, { passive: true });
 }

 const form = q('[data-co-form]');
 if (!form) return;
 const count = q('[data-co-count]', form), name = q('[data-co-follows]', form);
 const reach = () => q('[data-co-reach]', form);
 const mode = () => (q('input[name=mode]:checked', form) || q('input[name=mode]', form))?.value;
 let dirty = false, turn = 0, waiting = 0, made = 0, asking = null, called = name?.dataset.coFollows;

 /* ---- what the choice leads to ---- */
 const say = (text) => { if (count && count.textContent !== text) count.textContent = text; };
 const put = (fresh) => {
  const old = reach(), place = q('.co-lists', old)?.scrollTop || 0;
  /* What was folded open or looked at stays so. */
  const folds = new Map(all('details', old).map((fold) => [fold.dataset.coFold, fold.open]));
  for (const fold of all('details', fresh)) if (folds.has(fold.dataset.coFold)) fold.open = folds.get(fold.dataset.coFold);
  const seen = q('input[name=bekijk]:checked', old)?.value, view = all('input[name=bekijk]', fresh).find((choice) => choice.value === seen);
  if (view) view.checked = true;
  const everybody = q('[data-co-all]', fresh);
  if (everybody) everybody.checked = Boolean(q('[data-co-all]', old)?.checked);
  old.replaceWith(fresh);
  const lists = q('.co-lists', fresh);
  if (lists) lists.scrollTop = place;
  say(fresh.dataset.coText || '');
  if (name && fresh.dataset.coName !== old.dataset.coName && name !== document.activeElement && (name.value === '' || name.value === called)) name.value = called = fresh.dataset.coName || '';
 };
 const ask = async (act = '', then = null) => {
  clearTimeout(waiting);
  asking?.abort();
  asking = new AbortController();
  const mine = ++turn, data = new FormData(form);
  data.delete('_method');
  data.delete('act');
  if (act) data.append('act', act);
  reach().setAttribute('aria-busy', 'true');
  try {
   const response = await fetch(form.dataset.coAsk, { method: 'POST', body: data, headers: { Accept: 'text/html', 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin', signal: asking.signal });
   if (!response.ok || response.redirected) throw new Error('Geen antwoord');
   const fresh = q('[data-co-reach]', new DOMParser().parseFromString(await response.text(), 'text/html'));
   if (mine !== turn) return;
   if (!fresh) throw new Error('Geen antwoord');
   put(document.importNode(fresh, true));
   then?.();
  } catch {
   if (mine !== turn) return;
   reach().removeAttribute('aria-busy');
   say('Het aantal is niet bijgewerkt. Bewaar om het te zien.');
  }
 };
 const later = (wait = 260) => {
  dirty = true;
  clearTimeout(waiting);
  waiting = setTimeout(ask, wait);
 };
 form.addEventListener('change', (event) => {
  const field = event.target, client = field.closest('[data-co-client]');
  if (!field.name || field.name === 'bekijk') return;
  if (field.name === 'name') { dirty = true; return; }
  /* The whole client or some of its people: the last one ticked counts. */
  if (client && field.checked) for (const other of all(field.name === 'clients[]' ? 'input[name="people[]"]' : 'input[name="clients[]"]', client)) other.checked = false;
  later();
 });
 form.addEventListener('input', (event) => { if (event.target.type === 'number') later(500); });

 /* ---- a condition more or less ---- */
 const rows = (list) => q('[data-co-rows="' + list + '"]', form);
 const picker = (list) => q('[data-co-add="' + list + '"]', form);
 const fit = (list) => {
  const box = picker(list), full = rows(list).children.length >= 12;
  if (box) box.hidden = full;
  const quick = q('[data-co-quick]', form);
  if (quick && list === 'rules') quick.hidden = Boolean(q('[data-co-rule="groep"]', rows(list)));
 };
 const add = (list, field, value) => {
  const pattern = q('template[data-co-new="' + field + '"]', form);
  const row = pattern?.content.firstElementChild?.cloneNode(true);
  if (!row || !rows(list)) return false;
  const number = 'n' + (++made);
  for (const part of [row, ...all('*', row)]) {
   for (const name of ['id', 'name', 'value', 'aria-labelledby']) {
    const text = part.getAttribute(name);
    if (text?.includes('__')) part.setAttribute(name, text.replace('__list__', list).replace('__row__', number));
   }
  }
  const tick = value ? all('input[type=checkbox]', row).find((box) => box.value === value) : null;
  if (tick) tick.checked = true;
  for (const box of all('[data-co-search]', row)) search(box);
  rows(list).append(row);
  const from = picker(list), typed = from && q('[data-co-search] input', from);
  if (from) from.open = false;
  if (typed?.value) { typed.value = ''; typed.dispatchEvent(new Event('input')); }
  fit(list);
  /* On to what has to be chosen: find a value, tick it, the days, or yes and no. */
  (tick || ['[data-co-search] input', 'input[type=checkbox]', 'input[type=number]', 'input[type=radio]:checked'].map((kind) => q(kind, row)).find(Boolean))?.focus({ preventScroll: true });
  row.scrollIntoView({ block: 'nearest' });
  later(0);
  return true;
 };
 const drop = (row) => {
  const list = row.closest('[data-co-rows]').dataset.coRows, next = row.nextElementSibling || row.previousElementSibling;
  row.remove();
  fit(list);
  (next ? q('.co-drop', next) : q('summary', picker(list)))?.focus({ preventScroll: true });
  later(0);
 };

 /* ---- leave somebody out, or put them back ---- */
 const leave = (button, key) => {
  const list = button.closest('ul'), index = all('.co-leave', list).indexOf(button), fold = button.closest('details')?.dataset.coFold;
  const focus = () => {
   const same = fold ? q('details[data-co-fold="' + fold + '"]', reach()) : q('.co-yes>.co-people-list', reach());
   const buttons = same ? all('.co-leave', same) : [];
   (buttons[Math.min(index, buttons.length - 1)] || q('h2', reach()))?.focus({ preventScroll: true });
  };
  dirty = true;
  if (button.value.startsWith('skip:') && mode() === 'chosen') {
   /* Who was picked by hand is simply no longer picked, at none of their companies. A client that is ticked brings them along
      again: then the server leaves them out by name. */
   const box = key.startsWith('k') ? q('[data-co-client="' + key.slice(1) + '"]', form) : null, same = (button.dataset.coSame || key).split(' ');
   const ticks = box ? all('input:checked', box) : all('input[name="people[]"]:checked', form).filter((tick) => same.includes(tick.value));
   for (const tick of ticks) tick.checked = false;
   if (ticks.length && (box || !q('input[name="clients[]"]:checked', form))) return ask('', focus);
  }
  return ask(button.value, focus);
 };

 form.addEventListener('click', (event) => {
  const button = event.target.closest('button[name=act]');
  if (!button) return;
  const [does, what, which, ...value] = button.value.split(':');
  if (does === 'add') { if (add(what, which, value.join(':'))) event.preventDefault(); }
  if (does === 'drop') { event.preventDefault(); drop(button.closest('.co-rule')); }
  if (does === 'skip' || does === 'back') { event.preventDefault(); leave(button, what); }
 });

 /* ---- nothing gets lost by going to another step ---- */
 form.addEventListener('submit', () => { dirty = false; });
 addEventListener('beforeunload', (event) => { if (dirty) event.preventDefault(); });
 for (const link of all('.cm-steps a:not([aria-current])')) {
  link.addEventListener('click', (event) => {
   if (!dirty || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
   event.preventDefault();
   const go = document.createElement('button');
   go.name = 'act';
   go.value = link.href === form.dataset.coContent ? 'content' : 'next';
   go.hidden = true;
   form.append(go);
   form.requestSubmit(go);
  });
 }
})();
