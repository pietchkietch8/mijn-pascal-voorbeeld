/* Klanten → Uitnodigen. The page works without this file; with it nobody has to look for what a click did.
     data-iv-pick       a tick: the bar counts, and the mail beside the list becomes that of whoever was ticked last
     data-iv-show       the same without a tick, while nothing can be sent
     data-iv-words      the sentence for every invitation: kept while he types, then the mail loads again ("cm:saved")
     data-iv-send       the dark button asks once more, with the names, before anything leaves; so does data-iv-again */
(() => {
 'use strict';
 const q = (selector, root = document) => root.querySelector(selector);
 const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
 const form = q('[data-iv-form]');
 if (!form) return;
 const as = q('[data-iv-as]', form), choice = q('[data-cm-preview] select[name=als]'), picks = all('[data-iv-pick]', form);

 /* Whose mail stands beside the list. */
 const show = (key) => {
  if (as) as.value = key;
  for (const row of all('[data-iv-row]')) row.classList.toggle('is-shown', row.dataset.ivRow === key);
  for (const link of all('[data-iv-show]')) if (link.dataset.ivShow === key) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
 };
 const look = (key) => {
  if (!choice || choice.value === key || !all('option', choice).some((option) => option.value === key)) return;
  choice.value = key;
  choice.dispatchEvent(new Event('change', { bubbles: true }));
 };
 choice?.addEventListener('change', () => show(choice.value));
 for (const link of all('[data-iv-show]')) {
  link.addEventListener('click', (event) => {
   if (event.metaKey || event.ctrlKey || event.shiftKey) return;
   event.preventDefault();
   look(link.dataset.ivShow);
   const mail = document.getElementById('voorbeeld');
   if (mail && getComputedStyle(mail.parentElement).position !== 'sticky') mail.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
 }

 /* How many, and what the button does. */
 const button = q('[data-iv-send]', form), label = q('[data-iv-label]', form), count = q('[data-iv-count]', form), every = q('[data-iv-all]', form);
 const chosen = () => picks.filter((pick) => pick.checked);
 /* The address at the line itself: what stands there now is where the mail goes, also when he just typed it. */
 const address = (pick) => pick.closest('[data-iv-row]')?.querySelector('.iv-edit input[type=email]');
 const tell = () => {
  for (const pick of picks) { const field = address(pick); if (field) field.required = pick.checked; }
  if (!button) return;
  const number = chosen().length;
  button.disabled = number === 0;
  label.replaceChildren(number === 0 ? 'Versturen' : 'Verstuur ' + number, Object.assign(document.createElement('span'), { className: 'iv-long', textContent: number === 0 ? '' : number === 1 ? ' uitnodiging' : ' uitnodigingen' }));
  if (number === 0) count.textContent = 'Vink aan wie je uitnodigt.';
  else count.replaceChildren(Object.assign(document.createElement('b'), { textContent: number === picks.length && number > 1 ? 'Iedereen' : String(number) }), number === picks.length && number > 1 ? ' gekozen' : (number === 1 ? ' klant gekozen' : ' klanten gekozen'));
  if (every) every.textContent = number === picks.length ? 'Niets kiezen' : 'Alles kiezen';
 };
 for (const pick of picks) pick.addEventListener('change', () => { tell(); if (pick.checked) look(pick.dataset.ivPick); });
 if (every) {
  every.hidden = false;
  every.addEventListener('click', () => {
   const on = chosen().length < picks.length;
   for (const pick of picks) pick.checked = on;
   tell();
  });
 }
 tell();
 /* A mistake in a field that is folded away: open it, and let the browser say there what is wrong. Safari gives up on a field it
    could not see a moment ago, so it is asked once more. Without this file the server checks the addresses and opens that line. */
 form.noValidate = false;
 let asking = false;
 form.addEventListener('invalid', (event) => {
  const fold = event.target.closest('details');
  if (!fold || fold.open) return;
  fold.open = true;
  if (asking) return;
  asking = true;
  requestAnimationFrame(() => {
   asking = false;
   if (!document.activeElement?.matches(':invalid')) form.reportValidity();
  });
 }, true);

 /* The last question names everybody, so a wrong address is seen before it is too late. */
 const ask = document.getElementById('iv-vraag'), names = ask && q('[data-iv-ask]', ask), yes = ask && q('[data-iv-yes]', ask);
 let sure = false;
 const question = (people, target) => {
  names.replaceChildren(...people.map((person) => {
   const line = document.createElement('li');
   line.append(Object.assign(document.createElement('b'), { textContent: person.dataset.ivName }), Object.assign(document.createElement('small'), { textContent: address(person)?.value.trim() || person.dataset.ivTo }));
   return line;
  }));
  names.classList.toggle('is-long', people.length > 4);
  q('[data-iv-earlier]', ask).hidden = target === form;
  q('#iv-vraag-title', ask).textContent = people.length === 1 ? 'Eén uitnodiging versturen?' : people.length + ' uitnodigingen versturen?';
  q('[data-iv-yes-label]', yes).textContent = people.length === 1 ? 'Verstuur de uitnodiging' : people.length === 2 ? 'Verstuur ze allebei' : 'Verstuur ze alle ' + people.length;
  yes.setAttribute('form', target.id);
  ask.showModal();
  names.scrollTop = 0;
 };
 yes?.addEventListener('click', () => { sure = true; });
 ask?.addEventListener('close', () => { sure = false; });
 document.addEventListener('submit', (event) => {
  const target = event.target;
  if (sure || !ask) return;
  if (target === form && event.submitter === button) {
   event.preventDefault();
   if (chosen().length) question(chosen(), form);
  } else if (target.matches('[data-iv-again]')) {
   event.preventDefault();
   question(all('[data-iv-name]', target), target);
  }
 }, true);

 /* The sentence. One request at a time, and the last words win. */
 const words = q('[data-iv-words]', form), kept = q('[data-iv-kept]', form);
 if (words) {
  let last = words.value.trim(), timer = 0, busy = Promise.resolve();
  const keep = () => {
   clearTimeout(timer);
   busy = busy.then(async () => {
    const text = words.value.trim();
    if (text === last) return;
    const body = new FormData();
    body.set('_token', q('[name=_token]', form).value);
    body.set('words', text);
    const response = await fetch(form.dataset.ivKeep, { method: 'POST', body, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('status ' + response.status);
    last = text;
    kept.textContent = 'Bewaard';
    document.dispatchEvent(new Event('cm:saved'));
   }).catch(() => { kept.textContent = 'Nog niet bewaard'; });
  };
  words.addEventListener('input', () => {
   kept.textContent = '';
   clearTimeout(timer);
   timer = setTimeout(keep, 900);
  });
  words.addEventListener('change', keep);
 }
})();
