/* Klanten → Koppelen. The page works without this file: "Verder" asks the server what becomes of what was chosen. With it that shows
   at once, and nobody has to look for what a click did.
     data-kp-form       the form; its two parts (data-kp-part) come back from the server
     data-kp-company    a company: whose they can be changes with it, and what it becomes
     data-kp-who        whose they are, and data-kp-typed who that is: only what it becomes
     data-kp-take       "Kies deze": ticks the companies of a suggestion, and nothing else
     data-kp-read       somebody else was the contact person here: that has to be seen before it is saved
     data-kp-find       a word leaves only the companies that have it */
(() => {
 'use strict';
 const q = (selector, root = document) => root.querySelector(selector);
 const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
 const form = q('[data-kp-form]');
 if (!form) return;
 const says = q('[data-kp-says]', form), companies = all('[data-kp-company]', form), ideas = all('[data-kp-take]', form);
 const part = (name, root = form) => q(`[data-kp-part=${name}]`, root);

 /* The button: nothing to do yet, something still missing, or ready. */
 const fit = () => {
  const button = q('[data-kp-do]', form);
  if (button) button.disabled = button.dataset.kpHold === 'met';
  const ticked = companies.filter((box) => box.checked).map((box) => box.value).sort().join(',');
  for (const idea of ideas) idea.closest('.kp-idea').classList.toggle('is-taken', idea.dataset.kpTake.split(',').sort().join(',') === ticked);
 };
 const show = (what, block = 'start') => what.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block });
 /* Whether a row can be read from its first line to its last, with nothing in front of it: the bar floats, so both ends say too little. */
 const seen = (row) => {
  const at = row.getBoundingClientRect(), x = at.left + at.width / 2;
  for (let y = at.top + 14; y < at.bottom - 8; y += 12) if (!row.contains(document.elementFromPoint(x, y))) return false;
  return true;
 };
 /* Where something is missing. */
 const lead = () => {
  const hold = q('[data-kp-do]', form)?.dataset.kpHold;
  const field = hold === 'wie' ? q('[data-kp-who]', form) : form.elements.namedItem(hold ?? '');
  show(part('wie'));
  if (field instanceof HTMLElement) field.focus({ preventScroll: true });
 };

 const short = () => q('[data-kp-short]', form);
 let waiting = 0, asking = null, both = false, busy = Promise.resolve(true), leaving = 0, read = new Set(), since = 0, tapped = false, told = short()?.textContent.trim() ?? '';
 /* What stands there: the server gives it another token as soon as something else would happen. */
 const stands = () => `${form.elements.namedItem('token')?.value} ${q('[data-kp-do]', form)?.dataset.kpHold ?? ''}`;
 const ask = async () => {
  const mine = asking = new AbortController(), whose = both, body = new FormData(form), outcome = part('wordt'), before = stands();
  outcome.setAttribute('aria-busy', 'true');
  try {
   const answer = await fetch(form.dataset.kpLook, { method: 'POST', body, signal: mine.signal, headers: { Accept: 'text/html', 'X-Requested-With': 'XMLHttpRequest' } });
   if (!answer.ok) throw new Error(String(answer.status));
   const page = new DOMParser().parseFromString(await answer.text(), 'text/html');
   if (mine !== asking) return false;
   /* Signed out in the meantime: the answer is the page to sign in, and that does not belong here. */
   if (!part('wordt', page)) throw new Error('other page');
   const old = new Set(all('[data-kp-branch]', outcome).map((branch) => branch.dataset.kpBranch + branch.classList.contains('is-new')));
   const held = document.activeElement, from = whose && part('wie').contains(held) ? 'wie' : outcome.contains(held) ? 'wordt' : '';
   for (const name of whose ? ['wie', 'wordt'] : ['wordt']) part(name).replaceChildren(...part(name, page).childNodes);
   if (whose) both = false;
   if (stands() !== before) since = performance.now();
   for (const branch of all('[data-kp-branch]', outcome)) if (!old.has(branch.dataset.kpBranch + branch.classList.contains('is-new'))) branch.classList.add('is-fresh');
   if (from) (held.id ? document.getElementById(held.id) : q(`[name="${held.name}"][value="${held.value}"]`, form))?.focus({ preventScroll: true });
   fit();
   says.textContent = told = short()?.textContent.trim() ?? '';
   return true;
  } catch {
   if (mine !== asking) return false;
   /* What stands there is about another choice. The button asks the server itself then, as it does without this file. */
   const button = q('[data-kp-do]', form);
   if (button) { button.disabled = false; button.formAction = form.dataset.kpLook; delete button.dataset.kpHold; button.dataset.kpAway = ''; }
   return true;
  } finally {
   if (mine === asking) outcome.removeAttribute('aria-busy');
  }
 };
 const look = (delay = 0) => {
  clearTimeout(waiting);
  asking?.abort();
  asking = null;
  read = new Set();
  busy = new Promise((done) => { waiting = setTimeout(async () => { waiting = 0; done(await ask()); }, delay); });
 };

 /* A tap on "Iemand anders" goes on to the name; whoever walks past it with the arrow keys stays where they are. */
 for (const kind of ['pointerdown', 'keydown']) form.addEventListener(kind, () => { tapped = kind === 'pointerdown'; }, true);
 form.addEventListener('change', (event) => {
  if (event.target.matches('[data-kp-company]')) { both = true; for (const error of all('.ws-error', form)) error.remove(); look(60); }
  else if (event.target.matches('[data-kp-who]')) { look(); if (event.target.value === 'new' && tapped) form.elements.namedItem('name')?.focus(); }
 });
 form.addEventListener('input', (event) => { if (event.target.matches('[data-kp-typed]')) look(350); });
 for (const idea of ideas) {
  idea.addEventListener('click', (event) => {
   if (event.metaKey || event.ctrlKey || event.shiftKey) return;
   event.preventDefault();
   const these = idea.dataset.kpTake.split(',');
   for (const box of companies) box.checked = these.includes(box.value);
   both = true;
   fit();
   look();
  });
 }

 /* This click only shows what the next one saves: the row that has to be read first, or else what changes. */
 const reveal = (row = all('[data-kp-read]', form).find((one) => !seen(one)) ?? q('[data-kp-part=wordt] .is-new', form)) => {
  const asks = 'Klopt het zo? Kies dan Koppelen.';
  if (row && !seen(row)) show(row, 'center');
  if (short()) short().textContent = asks;
  says.textContent = `${row?.matches('[data-kp-read]') ? row.textContent.replace(/\s+/g, ' ').trim() : `${told}.`} ${asks}`;
  /* The second half of a double click is not an answer to that. */
  since = performance.now() + 200;
 };
 /* One click saves what stands there, and never what nobody has seen yet. */
 form.addEventListener('submit', async (event) => {
  const button = event.submitter;
  if (leaving) { event.preventDefault(); return; }
  if (!button?.matches('[data-kp-do]')) {
   /* Enter in a field: only look. */
   event.preventDefault();
   look();
   return;
  }
  if (waiting || part('wordt').getAttribute('aria-busy') === 'true') {
   /* The answer to the last choice is still on its way. Does it say the same as what he saw, then this click counts. */
   event.preventDefault();
   const before = stands();
   if (short()) short().textContent = 'Even kijken…';
   if (!await busy) return;
   const next = q('[data-kp-do]', form);
   if (stands() === before || next?.matches('[data-kp-hold],[data-kp-away]')) next?.click(); else reveal();
   return;
  }
  if (button.dataset.kpHold) { event.preventDefault(); lead(); return; }
  if ('kpAway' in button.dataset) return;
  /* It changed right under the click. */
  if (performance.now() - since < 400) { event.preventDefault(); reveal(); return; }
  /* Out of sight, under the bar of a phone or further down in the card: first let it be read, each of them once. */
  const rows = all('[data-kp-read]', form);
  for (const row of rows) if (seen(row)) read.add(row);
  const missed = rows.find((row) => !read.has(row));
  if (missed) { event.preventDefault(); read.add(missed); reveal(missed); return; }
  leaving = setTimeout(() => { leaving = 0; }, 8000);
 });
 /* Back on this page: what he had ticked is ticked again, and the rest has to follow. */
 addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload();
  else if (companies.some((box) => box.checked !== box.defaultChecked)) { both = true; fit(); look(); }
 });

 const finder = q('[data-kp-finder]', form), find = q('[data-kp-find]', form), none = q('[data-kp-none]', form);
 if (find) {
  finder.hidden = false;
  const plain = (text) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const rows = all('[data-kp-words]', form).map((row) => [row, plain(row.dataset.kpWords)]);
  find.addEventListener('input', () => {
   const words = plain(find.value).split(/\s+/).filter(Boolean);
   let left = 0;
   for (const [row, text] of rows) { row.hidden = !words.every((word) => text.includes(word)); if (!row.hidden) left++; }
   none.hidden = left > 0;
  });
 }
 fit();
})();
