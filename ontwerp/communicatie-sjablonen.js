/* Communicatie · "Nieuw bericht" and Sjablonen: finding a template while typing. Without it the search is an ordinary form that
   gives the same page, so what is hidden here is what the server hides (Library::found).
     data-cs-library   the search (data-cs-search) with the groups under it (data-cs-group)
     data-cs-words     on a tile: what it is found by, without capitals and accents (Words::plain)
     data-cs-twice     on a tile that is in its own group as well: only there while nothing is searched
     data-cs-jump      the row of groups to jump to; data-cs-found says how many there are; data-cs-none is for when nothing fits */
(() => {
 'use strict';
 const q = (selector, root) => root.querySelector(selector);
 const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
 const plain = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019]/g, "'").toLowerCase().split(/\s+/).filter(Boolean);

 for (const library of all('[data-cs-library]')) {
  const form = q('[data-cs-search]', library), field = form && q('input[type=search]', form);
  if (!field) continue;
  const jump = q('[data-cs-jump]', library), found = q('[data-cs-found]', library), none = q('[data-cs-none]', library);
  const groups = all('[data-cs-group]', library).map((group) => ({ group, tiles: all('[data-cs-words]', group), twice: all('[data-cs-twice]', group) }));

  const show = () => {
   const words = plain(field.value), searching = words.length > 0;
   let amount = 0;
   for (const { group, tiles, twice } of groups) {
    const before = amount;
    for (const tile of tiles) {
     tile.hidden = !words.every((word) => tile.dataset.csWords.includes(word));
     if (!tile.hidden) amount++;
    }
    for (const tile of twice) tile.hidden = searching;
    group.hidden = amount === before;
   }
   library.classList.toggle('is-searching', searching);
   if (jump) jump.hidden = searching;
   if (none) none.hidden = amount > 0;
   if (found) found.textContent = !searching ? '' : amount === 0 ? 'Niets gevonden' : amount + ' gevonden';
  };

  /* The search is in the address too, so the page is the same after a look at a template and back. */
  let waiting = 0;
  const remember = () => {
   clearTimeout(waiting);
   const address = new URL(location.href);
   if (field.value.trim() === '') address.searchParams.delete('zoek');
   else address.searchParams.set('zoek', field.value.trim());
   if (address.href !== location.href) history.replaceState(history.state, '', address);
  };
  field.addEventListener('input', () => {
   show();
   clearTimeout(waiting);
   waiting = setTimeout(remember, 400);
  });
  field.addEventListener('change', remember);
  /* Enter goes to the first one that was found: Enter again starts or opens it. */
  form.addEventListener('submit', (event) => {
   event.preventDefault();
   if (field.value.trim() !== '') q('[data-cs-words]:not([hidden]) :is(a, button)', library)?.focus();
  });
  addEventListener('pageshow', show);
 }
})();
