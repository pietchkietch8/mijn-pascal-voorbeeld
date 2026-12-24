/* Communicatie · what its pages share: the preview frame, small menus and the count of a field. Every page works without it.
     data-cm-preview    the preview (partials/cm-preview): a choice loads at once, the frame grows with the message, and it loads
                        again when the document gets the event 'cm:saved' (the editor, after saving). In a narrow column
                        "Computer" is a wide screen made smaller, not the layout of a phone
     details.cm-menu    closes on Escape, on a click outside it and when something in it is chosen; a window that opened from it
                        gives the focus back to the menu
     data-cm-count      "48 tekens" for the field whose id it names; data-cm-ideal is the length that reads best */
(() => {
 'use strict';
 const q = (selector, root = document) => root.querySelector(selector);
 const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));

 for (const box of all('[data-cm-preview]')) {
  const form = q('form', box), frame = q('iframe', box), screen = q('[data-cm-screen]', box), widths = q('[data-cm-widths]', box);
  if (!form || !frame || !screen) continue;
  const forms = all('button[name=vorm]', form);
  let shape = forms.find((button) => button.getAttribute('aria-pressed') === 'true')?.value || 'mail';
  const address = () => {
   const query = new URLSearchParams();
   const who = q('select[name=als]', form)?.value;
   if (who) query.set('als', who);
   query.set('vorm', shape);
   return box.dataset.cmPreview + '?' + query;
  };
  const narrow = () => screen.classList.contains('is-narrow');
  /* From this width on each of them has its layout for a computer. Plain text has only one. */
  const WIDE = { mail: 560, portaal: 740 };
  /* The mail is shown in full: no second scrollbar on a computer. As on a phone it scrolls inside its own screen. */
  const fit = () => {
   const room = screen.clientWidth, wide = WIDE[shape] || 0;
   /* Without the choice between the two (on a phone) it simply has the width there is. */
   const scale = !narrow() && widths?.offsetParent && room > 0 && room < wide ? room / wide : 1;
   screen.classList.toggle('is-scaled', scale < 1);
   frame.style.width = scale < 1 ? wide + 'px' : '';
   frame.style.transform = scale < 1 ? 'scale(' + scale + ')' : '';
   screen.style.height = '';
   if (narrow()) { frame.style.height = ''; return; }
   try {
    const page = frame.contentDocument?.documentElement;
    if (!page) return;
    frame.style.height = '320px';
    const height = Math.min(6000, Math.max(320, page.scrollHeight));
    frame.style.height = height + 'px';
    if (scale < 1) screen.style.height = Math.round(height * scale) + 'px';
   } catch { frame.style.height = ''; }
  };
  /* The same place in the message after it was loaded again. */
  let place = 0;
  const load = () => {
   place = narrow() ? (frame.contentWindow?.scrollY || 0) : 0;
   frame.contentWindow?.location.replace(address());
  };
  frame.addEventListener('load', () => {
   fit();
   const links = frame.contentDocument ? all('a[href]', frame.contentDocument) : [];
   for (const link of links) link.target = '_blank';
   if (place) frame.contentWindow.scrollTo(0, place);
   for (const image of frame.contentDocument ? all('img', frame.contentDocument) : []) if (!image.complete) image.addEventListener('load', fit, { once: true });
  });
  form.addEventListener('submit', (event) => { event.preventDefault(); load(); });
  q('select[name=als]', form)?.addEventListener('change', load);
  for (const button of forms) {
   button.addEventListener('click', (event) => {
    event.preventDefault();
    shape = button.value;
    for (const other of forms) other.setAttribute('aria-pressed', String(other === button));
    load();
   });
  }
  if (widths) {
   widths.hidden = false;
   for (const button of all('button', widths)) {
    button.addEventListener('click', () => {
     screen.classList.toggle('is-narrow', button.value === 'smal');
     for (const other of all('button', widths)) other.setAttribute('aria-pressed', String(other === button));
     fit();
    });
   }
  }
  let waiting = 0;
  addEventListener('resize', () => { clearTimeout(waiting); waiting = setTimeout(fit, 150); }, { passive: true });
  document.addEventListener('cm:saved', load);
  fit();
 }

 const menus = all('details.cm-menu');
 for (const menu of menus) {
  menu.addEventListener('keydown', (event) => {
   if (event.key !== 'Escape' || !menu.open) return;
   event.stopPropagation();
   menu.open = false;
   q('summary', menu)?.focus();
  });
 }
 for (const item of all('.cm-menu [data-open]')) {
  document.getElementById(item.dataset.open)?.addEventListener('close', () => q('summary', item.closest('details'))?.focus({ preventScroll: true }));
 }
 if (menus.length) document.addEventListener('click', (event) => {
  for (const menu of menus) if (menu.open && !(event.target instanceof Node && q('summary', menu)?.contains(event.target))) queueMicrotask(() => { menu.open = false; });
 });

 for (const count of all('[data-cm-count]')) {
  const field = document.getElementById(count.dataset.cmCount);
  if (!field) continue;
  const ideal = Number(count.dataset.cmIdeal || 0);
  const show = () => {
   const length = [...field.value.trim()].length;
   count.textContent = length === 0 ? '' : length + ' tekens' + (ideal && length > ideal ? ', liever onder ' + ideal : '');
   count.classList.toggle('is-over', Boolean(ideal && length > ideal));
  };
  field.addEventListener('input', show);
  show();
 }
})();
