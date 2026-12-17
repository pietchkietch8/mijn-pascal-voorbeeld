/* Mijn Pascal voorbeeld (tools/voorbeeld/protect.mjs): opens an encrypted page. The key comes from the password with
   PBKDF2-SHA256 and the salt of this build, or from sessionStorage/localStorage once it was opened before. Only the derived
   key is kept, never the password. Decrypting fails on a wrong password (AES-GCM checks its tag). No globals. */
(() => {
  'use strict';
  const STORE = 'mp-voorbeeld-sleutel';
  const AAD = new TextEncoder().encode('mijn-pascal-voorbeeld/v1');
  const blob = document.getElementById('vb-data');
  const form = document.getElementById('vb-slot');
  if (!blob || !form) return;
  const data = JSON.parse(blob.textContent);
  const error = form.querySelector('[role=alert]');
  const button = form.querySelector('button');
  const label = button.querySelector('span');
  const html = document.documentElement;

  const fromB64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const toB64 = (bytes) => {
    let text = '';
    for (const byte of bytes) text += String.fromCharCode(byte);
    return btoa(text);
  };
  const say = (text) => {
    html.classList.remove('vb-auto');
    document.body.classList.remove('vb-busy');
    label.textContent = 'Openen';
    error.textContent = text;
    error.hidden = false;
  };
  const subtle = window.isSecureContext && window.crypto && window.crypto.subtle;
  if (!subtle || (data.z === 'gzip' && typeof DecompressionStream === 'undefined')) {
    say('Deze browser kan het voorbeeld niet openen. Gebruik een recente Safari, Chrome, Edge of Firefox, via https.');
    button.disabled = true;
    return;
  }

  const open = async (key) => {
    const plain = await subtle.decrypt({ name: 'AES-GCM', iv: fromB64(data.iv), additionalData: AAD }, key, fromB64(data.ct));
    if (data.z !== 'gzip') return new TextDecoder().decode(plain);
    const stream = new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).text();
  };
  // The page replaces this one in place: same address, so its relative links, scripts and the back button keep working.
  const show = (page) => {
    document.open();
    document.write(page);
    document.close();
  };
  const stored = () => {
    for (const area of ['sessionStorage', 'localStorage']) {
      try {
        const saved = JSON.parse(window[area].getItem(STORE) || 'null');
        if (saved && saved.salt === data.salt && typeof saved.k === 'string') return saved.k;
      } catch { /* storage off or damaged */ }
    }
    return null;
  };
  const forget = () => {
    try { sessionStorage.removeItem(STORE); localStorage.removeItem(STORE); } catch { /* nothing stored */ }
  };

  (async () => {
    const saved = stored();
    if (saved) {
      try {
        const key = await subtle.importKey('raw', fromB64(saved), 'AES-GCM', false, ['decrypt']);
        show(await open(key));
        return;
      } catch {
        forget();
      }
    }
    html.classList.remove('vb-auto');
    form.elements.password.focus({ preventScroll: true });
  })();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = form.elements.password.value;
    if (!password) {
      say('Vul het wachtwoord in.');
      form.elements.password.focus();
      return;
    }
    error.hidden = true;
    document.body.classList.add('vb-busy');
    label.textContent = 'Even geduld…';
    let key;
    let page;
    try {
      const material = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
      key = await subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(data.salt), iterations: data.iter }, material,
        { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
      page = await open(key);
    } catch {
      say('Dat wachtwoord klopt niet. Probeer het opnieuw.');
      form.elements.password.select();
      return;
    }
    try {
      const saved = JSON.stringify({ v: 1, salt: data.salt, k: toB64(new Uint8Array(await subtle.exportKey('raw', key))) });
      sessionStorage.setItem(STORE, saved);
      if (form.elements.remember.checked) localStorage.setItem(STORE, saved);
      else localStorage.removeItem(STORE);
    } catch { /* private mode without storage: this page still opens, the next one asks again */ }
    show(page);
  });
})();
