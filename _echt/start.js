/* Mijn Pascal, werkend voorbeeld (tools/voorbeeld/echt): de knoppen op de beginpagina. "Probeer als …" registreert de
   service worker (sw.js, waar PHP in draait), haalt eenmalig de app en PHP op, maakt de app open met de sleutel van het
   voorbeeld (die slot.js na het wachtwoord bewaarde), logt in met het gekozen demo-account en opent de app onder echt/.
   ?echt=/pad (van de service worker of 404.html) gaat zonder in te loggen verder op dat pad. ?als=pascal of ?als=klant logt
   meteen in: samen met #wachtwoord=… (slot.js) is dat de link van een QR-code. No globals. */
(() => {
  'use strict';
  const box = document.querySelector('[data-vb-echt]');
  if (!box) return;
  const script = document.currentScript;
  const root = new URL('../', script ? script.src : location.href);
  const KEY = 'mp-voorbeeld-sleutel';
  const AAD = new TextEncoder().encode('mijn-pascal-voorbeeld/v1');
  const status = box.querySelector('[data-vb-echt-status]');
  const buttons = [...box.querySelectorAll('[data-vb-echt-als]')];
  const again = box.querySelector('[data-vb-echt-opnieuw]');

  const say = (text, error = false) => {
    status.hidden = !text;
    status.textContent = text || '';
    status.classList.toggle('flash-error', error);
  };
  const busy = (on) => {
    document.body.classList.toggle('vb-busy', on);
    for (const button of buttons) button.disabled = on;
    if (again) again.disabled = on;
  };

  const supported = 'serviceWorker' in navigator && typeof WebAssembly === 'object' && typeof DecompressionStream === 'function'
    && window.isSecureContext && window.crypto && window.crypto.subtle && typeof indexedDB === 'object';
  if (!supported) {
    for (const button of buttons) button.disabled = true;
    say('Deze browser kan de werkende versie niet starten. Gebruik een recente Chrome, Edge, Safari of Firefox, of kijk rond in de versie zonder opslaan.', true);
    return;
  }

  const fromB64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const storedKey = () => {
    for (const area of ['sessionStorage', 'localStorage']) {
      try {
        const saved = JSON.parse(window[area].getItem(KEY) || 'null');
        if (saved && typeof saved.k === 'string') return saved.k;
      } catch { /* geen opslag */ }
    }
    return null;
  };

  /** Vraag iets aan de service worker en wacht op zijn antwoord (MessageChannel). */
  const ask = (worker, message, transfer = []) => new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => reject(new Error('de service worker antwoordt niet')), 120000);
    channel.port1.onmessage = (event) => { clearTimeout(timer); resolve(event.data || {}); };
    worker.postMessage(message, [channel.port2, ...transfer]);
  });

  const activeWorker = async () => {
    const registration = await navigator.serviceWorker.register(new URL('sw.js', root).href, { scope: root.pathname });
    try { await registration.update(); } catch { /* offline: de geregistreerde versie */ }
    for (let i = 0; i < 300; i++) {
      if (registration.active && !registration.installing && !registration.waiting && registration.active.state === 'activated') return registration.active;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('de service worker start niet');
  };

  /** Haal bestanden op met één voortgang over allemaal. */
  const download = async (urls) => {
    const sizes = new Map();
    const loaded = new Map();
    const show = () => {
      const total = [...sizes.values()].reduce((a, b) => a + b, 0);
      const done = [...loaded.values()].reduce((a, b) => a + b, 0);
      if (total) say(`Mijn Pascal ophalen: ${Math.round(done / 1e6)} van ${Math.round(total / 1e6)} MB (eenmalig).`);
    };
    return Promise.all(urls.map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url} kon niet geladen worden (${response.status})`);
      sizes.set(url, Number(response.headers.get('content-length')) || 0);
      const reader = response.body.getReader();
      const parts = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        size += value.length;
        loaded.set(url, size);
        show();
      }
      const bytes = new Uint8Array(size);
      let at = 0;
      for (const part of parts) { bytes.set(part, at); at += part.length; }
      return bytes;
    }));
  };

  const refresh = async () => {
    try {
      if (sessionStorage.getItem('mp-voorbeeld-vers')) return false;
      sessionStorage.setItem('mp-voorbeeld-vers', '1');
      await fetch(location.pathname, { cache: 'reload' });
    } catch {
      return false;
    }
    location.reload();
    return true;
  };

  const begin = async ({ email = null, path = '/' } = {}) => {
    busy(true);
    try {
      say('Mijn Pascal wordt in je browser gestart…');
      let worker = await activeWorker();
      const newest = () => fetch(new URL('_echt/versie.json', root).href, { cache: 'no-store' }).then((r) => r.json()).then((v) => v.version).catch(() => null);
      let expected = await newest();
      let info = await ask(worker, { type: 'versie' });
      // Net gepubliceerd: GitHub geeft nog even het ene bestand oud en het andere nieuw.
      for (let i = 0; expected && info.version !== expected && i < 12; i++) {
        say('Er komt net een nieuwe versie aan. Een moment…');
        await new Promise((resolve) => setTimeout(resolve, 5000));
        worker = await activeWorker();
        expected = await newest();
        info = await ask(worker, { type: 'versie' });
      }
      if (expected && info.version !== expected) {
        throw new Error('er staat net een nieuwe versie klaar. Ververs deze pagina.');
      }
      if (!info.pak) {
        const saved = storedKey();
        if (!saved) throw new Error('het wachtwoord is niet meer bekend. Ververs deze pagina en vul het opnieuw in.');
        const [sealed] = await download([new URL('_echt/app.pak', root).href, new URL('_echt/php_8_4.wasm.gz', root).href]);
        say('Openen…');
        let plain;
        try {
          const key = await crypto.subtle.importKey('raw', fromB64(saved), 'AES-GCM', false, ['decrypt']);
          plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.subarray(0, 12), additionalData: AAD }, key, sealed.subarray(12));
        } catch {
          // Deze pagina (en haar sleutel) kwam nog uit het geheugen van de browser en de app is nieuwer: één keer vers ophalen.
          if (await refresh()) return;
          throw new Error('de app kon niet geopend worden met dit wachtwoord. Ververs deze pagina en vul het opnieuw in.');
        }
        try { sessionStorage.removeItem('mp-voorbeeld-vers'); } catch { /* geen opslag */ }
        info = await ask(worker, { type: 'pak', bytes: plain }, [plain]);
        if (!info.ok) throw new Error(info.error || 'de app kon niet worden klaargezet');
      }
      say('PHP starten…');
      let answer = await ask(worker, { type: 'start' });
      if (!answer.ok) throw new Error(answer.error || 'PHP startte niet');
      if (email) {
        say('Inloggen…');
        answer = await ask(worker, { type: 'inloggen', email });
        if (!answer.ok) throw new Error(answer.error || 'inloggen lukte niet');
      }
      say('Openen…');
      location.href = new URL(`echt${path.startsWith('/') ? path : `/${path}`}`, root).href;
    } catch (error) {
      busy(false);
      say(`Starten lukte niet: ${error.message || error}`, true);
    }
  };

  for (const button of buttons) {
    button.addEventListener('click', () => begin({ email: button.getAttribute('data-vb-echt-als') }));
  }
  if (again) {
    again.addEventListener('click', async () => {
      busy(true);
      try {
        const worker = await activeWorker();
        const answer = await ask(worker, { type: 'opnieuw' });
        if (!answer.ok && answer.error !== 'pak') throw new Error(answer.error);
        say('Alles staat weer op de verse demo. Je bent uitgelogd.');
      } catch (error) {
        say(`Opnieuw beginnen lukte niet: ${error.message || error}`, true);
      } finally {
        busy(false);
      }
    });
  }
  // Vergrendelen: ook de geopende app in de service worker vergeten, daarna doet voorbeeld.js de rest (sleutel weg).
  for (const lock of document.querySelectorAll('[data-vb-lock]')) {
    lock.addEventListener('click', async (event) => {
      if (lock.dataset.vbEchtLocked) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      try {
        const registration = await navigator.serviceWorker.getRegistration(root.pathname);
        if (registration && registration.active) await ask(registration.active, { type: 'vergrendel' });
      } catch { /* geen service worker: niets te vergeten */ }
      lock.dataset.vbEchtLocked = '1';
      lock.click();
    }, true);
  }

  const params = new URLSearchParams(location.search);
  const resume = params.get('echt');
  const as = { pascal: 'admin@example.test', klant: 'tuin-eigenaar@example.test' }[params.get('als')];
  if (resume !== null || as) history.replaceState(null, '', location.pathname);
  if (as) begin({ email: as });
  else if (resume !== null) begin({ path: resume.startsWith('/') ? resume : '/' });
})();
