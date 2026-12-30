/* L3 · Loaded on every page; Communicatie has scripts of its own (communicatie*.js). */
(() => {
 'use strict';
 /* On a phone the filters above a list (Klanten, Berichten) scroll sideways: the chosen one starts in view, in the middle where
    the row allows, without moving the page. */
 const scopes = document.querySelector('[data-beheer-scopes]');
 const chosen = scopes?.querySelector('[aria-current]');
 if (chosen && scopes.scrollWidth > scopes.clientWidth) scopes.scrollLeft = Math.max(0, chosen.offsetLeft - scopes.offsetLeft - (scopes.clientWidth - chosen.offsetWidth) / 2);
 /* data-once: a form that a double click may not send twice, as the second time there is nothing left to delete. Back on the page
    it can be sent again. */
 for (const form of document.querySelectorAll('form[data-once]')) {
  let sent = false;
  form.addEventListener('submit', (event) => {
   if (sent) event.preventDefault();
   sent ||= !event.defaultPrevented;
  });
  addEventListener('pageshow', () => { sent = false; });
 }
})();
