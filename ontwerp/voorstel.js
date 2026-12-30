/* Voorstel sturen, and the signature under it (Instellingen → Handtekening). Both pages work without this file; with it the mail
   beside the form changes while he types.
     data-vs-form       what stands in the form is kept a moment after he stops typing, then the mail is asked for again ("cm:saved")
     data-vs-pick       the Aanbod as a list: a choice fills in its name, amount and period, and the list folds away
     data-vs-signature  the end of the mail with what stands in the form, before it is saved */
(() => {
 'use strict';
 const q = (selector, root = document) => root.querySelector(selector);
 const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));

 const sign = q('[data-vs-signature]'), sample = q('[data-vs-frame]');
 if (sign && sample) {
  const page = sample.getAttribute('src');
  let timer = 0;
  sign.addEventListener('input', () => {
   clearTimeout(timer);
   timer = setTimeout(() => {
    const typed = new URLSearchParams();
    for (const field of ['name', 'role', 'email', 'site']) typed.set(field, sign.elements[field].value);
    if (q('[type=checkbox][name=photo]', sign).checked) typed.set('photo', '1');
    sample.contentWindow.location.replace(page + '?' + typed);
   }, 250);
  });
 }

 const form = q('[data-vs-form]');
 if (!form) return;
 const fields = form.elements, pick = q('[data-vs-pick]', form);
 const value = (name) => fields[name]?.value ?? '';
 const choice = (name) => q('input[name=' + name + ']:checked', form);

 /* What the chosen service and package bring along. Another one brings its own, unless he typed something else: the same rule as
    ProposalDraft::keep(). */
 const brings = () => {
  const option = choice('offering')?.dataset ?? {}, plan = !pick || 'packages' in option ? choice('plan') : null;
  return { name: (plan && plan.value !== 'eigen' && plan.dataset.name) || option.name || '', price: option.price || '', period: option.period || 'month', start: plan?.dataset.start ?? option.start ?? '' };
 };
 let before = brings();
 const fill = () => {
  const now = brings();
  for (const [term, usual] of Object.entries(now)) if (fields[term] && (value(term).trim() === '' || value(term) === before[term])) fields[term].value = usual;
  before = now;
 };
 /* What only counts for this service: how it can be charged, a price that starts at an amount, a free month. */
 const from = q('[data-vs-from]', form), trial = q('[data-vs-trial]', form), bill = q('[data-vs-bill]', form);
 const suit = () => {
  const option = choice('offering')?.dataset;
  if (option) {
   const fits = (option.periods || 'month year once').split(' ');
   for (const period of all('input[name=period]', form)) period.disabled = !fits.includes(period.value);
   if (!choice('period') || choice('period').disabled) fields.period.value = fits[0];
   from.hidden = !option.from;
   if (option.from) q('[data-vs-from-rate]', from).textContent = option.from;
  }
  /* The first invoice comes after the free month: said once, under the amount. */
  trial.hidden = !(option ? 'trial' in option : trial.dataset.vsTrial) || value('period') === 'once';
  bill.hidden = !trial.hidden;
 };
 if (pick) {
  const chosen = q('[data-vs-chosen]', pick), rate = q('[data-vs-rate]', pick), icon = q('[data-vs-icon]', pick);
  /* Arrow keys walk through the list, so it only folds away after a click or Enter. */
  const done = () => {
   pick.open = false;
   const option = choice('offering'), next = option?.value === '' ? fields.name : 'packages' in option.dataset ? choice('plan') || q('input[name=plan]:not(:disabled)', form) : value('price') === '' ? fields.price : null;
   if (next) next.focus({ preventScroll: true }); else q('summary', pick).focus({ preventScroll: true });
  };
  for (const option of all('input[name=offering]', pick)) {
   option.addEventListener('change', () => {
    const row = option.closest('label');
    chosen.textContent = q('b', row).textContent;
    rate.textContent = q('small', row).textContent;
    icon.replaceChildren(q('.cm-icon .i', row).cloneNode(true));
    fill();
    suit();
   });
   option.addEventListener('click', (event) => { if (event.detail) done(); });
   option.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); done(); } });
  }
 }
 for (const plan of all('input[name=plan]', form)) plan.addEventListener('change', fill);
 for (const period of all('input[name=period]', form)) period.addEventListener('change', suit);
 suit();

 /* His words: how many are left once it matters, and the greeting or the name he typed himself, which the mail does not say twice. */
 const words = q('[data-vs-words]', form), count = q('[data-vs-count]', form), hello = q('[data-vs-greeting]', form), bye = q('[data-vs-farewell]', form);
 const name = bye.lastChild.textContent.trim();
 const read = () => {
  const text = words.value, left = words.maxLength - text.length;
  count.hidden = left > 200;
  count.textContent = 'Nog ' + left + (left === 1 ? ' teken' : ' tekens');
  hello.classList.toggle('is-own', /^\s*(hoi|hai|hallo|hey|hé|hi|dag|beste|geachte|goede ?(morgen|middag|avond|navond)|goeie ?(morgen|middag|avond|navond))(?![\p{L}\p{N}_])/iu.test(text));
  bye.classList.toggle('is-own', text.trim().replace(/[\s.!]+$/, '').toLocaleLowerCase('nl').split(/[^\p{L}\p{N}_]+/u).at(-1) === name.toLocaleLowerCase('nl'));
 };
 words.addEventListener('input', read);
 read();

 /* Who gets it, as far as he fills that in here: without an address the proposal is only put ready. */
 const button = q('[data-vs-send]', form), who = q('[data-vs-who]', form), address = fields.contact_email;
 if (button && address) {
  const tell = () => {
   const to = address.value.trim(), right = to !== '' && address.validity.valid;
   who.textContent = right ? 'Naar ' + to : who.dataset.vsNone;
   q('[data-vs-label]', button).textContent = right ? 'Voorstel sturen' : 'Voorstel klaarzetten';
  };
  address.addEventListener('input', tell);
  tell();
 }

 /* One request at a time, and the last words win. */
 const kept = q('[data-vs-kept]', form);
 const said = () => { const data = new FormData(form); data.delete('token'); return new URLSearchParams(data).toString(); };
 let last = said(), timer = 0, busy = Promise.resolve(), sent = false;
 const keep = () => {
  clearTimeout(timer);
  busy = busy.then(async () => {
   const now = said();
   if (sent || now === last) return;
   const response = await fetch(form.dataset.vsKeep, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
   if (!response.ok) throw new Error('status ' + response.status);
   hello.textContent = (await response.json()).greeting;
   last = now;
   kept.textContent = 'Bewaard';
   document.dispatchEvent(new Event('cm:saved'));
  }).catch(() => { kept.textContent = 'Nog niet bewaard'; });
 };
 form.addEventListener('input', () => {
  kept.textContent = '';
  clearTimeout(timer);
  timer = setTimeout(keep, 400);
 });
 form.addEventListener('change', keep);
 form.addEventListener('submit', () => { sent = true; clearTimeout(timer); });
 window.addEventListener('pageshow', (event) => { if (event.persisted) sent = false; });
})();
