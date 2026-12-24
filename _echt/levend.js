/* Mijn Pascal, werkend voorbeeld (tools/voorbeeld/echt): de service worker zet dit script in elke pagina van de app.
   Het houdt de service worker (waar PHP draait) wakker zolang de pagina open is, en zet onderaan een rustige regel terug
   naar het begin (ook op het inlogscherm, met de knoppen om in te loggen als Pascal of klant). No globals. */
(() => {
  'use strict';
  const script = document.currentScript;
  const root = new URL('../', script ? script.src : location.href);
  const sw = navigator.serviceWorker;
  if (sw) {
    const ping = () => { if (sw.controller) sw.controller.postMessage({ type: 'ping' }); };
    ping();
    setInterval(ping, 20000);
  }
  const ready = () => {
    const app = document.getElementById('app');
    const entry = document.getElementById('entry'); // inloggen, wachtwoord vergeten: zonder #app
    if ((!app && !entry) || document.querySelector('.vb-badge')) return;
    const badge = document.createElement('a');
    badge.className = 'vb-badge frost';
    badge.href = new URL('index.html', root).href;
    badge.textContent = 'Voorbeeld met verzonnen gegevens · wat je wijzigt, blijft in deze browser · naar het begin';
    // Inside #app, after its footer: above the space #app keeps free for the tab bar on a phone.
    const footer = app && app.querySelector(':scope > footer');
    if (footer) footer.after(badge);
    else if (app) app.append(badge);
    else entry.after(badge);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
  else ready();
})();
