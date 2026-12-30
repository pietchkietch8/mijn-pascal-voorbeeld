/* Dashboard · what one client sees (/klant/…/dashboard) and the standard for everyone (Instellingen → Dashboard). Both pages work
   without this file. With it a switch is saved where it stands, a line is dragged to its place, and the dashboard beside it follows.
     data-db           the page; every form of it comes back at data-db-page
     data-db-live      a part the server draws again: only what differs is touched, so the focus, what is folded open and what moves stay
     data-db-form      a form sent in the background; data-db-say: its message shows, data-db-about: the line or block it is about
     data-db-row       a line, named after its part or aanrader; data-db-grip drags it
     data-db-frame     the dashboard itself, an ordinary page of ours that only shows; its blocks carry the same names in data-part
   What is tapped shows at once. When it cannot be saved the page says so, and goes back to what the server has. */
(() => {
 'use strict';
 const q = (selector, root = document) => root.querySelector(selector);
 const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));

 /* An aanrader comes from the Aanbod or has words of its own; one of his own asks a question or links out. */
 const sort = (form) => {
  const chosen = (name) => q(`[name=${name}]:checked`, form)?.value;
  for (const el of all('[data-kind]', form)) el.hidden = el.dataset.kind !== chosen('kind');
  for (const el of all('[data-action]', form)) el.hidden = el.dataset.action !== chosen('action');
 };
 for (const form of all('[data-cta-form]')) sort(form);
 document.addEventListener('change', (event) => { if (event.target.form?.matches('[data-cta-form]')) sort(event.target.form); });
 document.addEventListener('reset', (event) => { if (event.target.matches('[data-cta-form]')) setTimeout(sort, 0, event.target); });

 const desk = q('[data-db]');
 if (!desk || !window.fetch || !window.DOMParser) return;
 const here = new URL(desk.dataset.dbPage, location.href).pathname;
 const calm = matchMedia('(prefers-reduced-motion: reduce)');
 const GLIDE = 'cubic-bezier(.16,1,.3,1)';
 const rows = () => all('[data-db-row]', desk);
 const rowOf = (id) => rows().find((row) => row.dataset.dbRow === id) ?? null;
 const wait = (time) => new Promise((done) => { setTimeout(done, calm.matches ? 0 : time); });
 let drag = null;

 /* ── What the server drew, taken over. Elements are matched by their id, or in the frame by the name of their block ── */
 const KEPT = ['open', 'style', 'data-db-lit', 'aria-haspopup', 'aria-controls'];
 const name = (el) => (el.nodeType === 1 ? el.id || el.dataset.part || '' : '');
 const saved = (el) => {
  if (el.matches('input[type=radio],input[type=checkbox]')) return el.defaultChecked;
  if (el.matches('option')) return el.defaultSelected;
  return el.matches('input,textarea') ? el.defaultValue : null;
 };
 const morph = (now, next) => {
  if (now.nodeType !== 1) {
   if (now.data !== next.data) now.data = next.data;
   return;
  }
  const before = saved(now), after = saved(next);
  for (const attribute of Array.from(next.attributes)) {
   if (!KEPT.includes(attribute.name) && now.getAttribute(attribute.name) !== attribute.value) now.setAttribute(attribute.name, attribute.value);
  }
  for (const attribute of Array.from(now.attributes)) {
   if (!KEPT.includes(attribute.name) && !next.hasAttribute(attribute.name)) now.removeAttribute(attribute.name);
  }
  const fresh = Array.from(next.childNodes), names = new Set(fresh.map(name).filter(Boolean));
  let at = now.firstChild;
  const drop = () => { const rest = at.nextSibling; at.remove(); at = rest; };
  for (const child of fresh) {
   while (at && name(at) && !names.has(name(at))) drop();
   const same = name(child) ? Array.from(now.children).find((el) => name(el) === name(child) && el.nodeName === child.nodeName)
    : at && at.nodeName === child.nodeName && !name(at) ? at : null;
   if (!same) { now.insertBefore(now.ownerDocument.importNode(child, true), at); continue; }
   if (same === at) at = at.nextSibling;
   else now.insertBefore(same, at);
   morph(same, child);
  }
  while (at) drop();
  /* A field somebody typed in no longer follows its attribute, so what was saved is put in it. */
  if (before === after) return;
  if (typeof after !== 'boolean') now.value = after;
  else if (now.matches('option')) now.selected = after;
  else now.checked = after;
 };
 /* The arrows for whoever has no JavaScript go, the grip comes. */
 const tidy = (page) => {
  for (const el of all('noscript', page)) el.remove();
  for (const grip of all('[data-db-grip]', page)) grip.hidden = false;
  return page;
 };
 const live = (page) => new Map(all('[data-db-live]', page).map((part) => [part.id, part.cloneNode(true)]));
 let server = live(tidy(document));
 const draw = () => { for (const part of all('[data-db-live]')) if (server.has(part.id)) morph(part, server.get(part.id)); };
 /* A button as the server knows it: tapped twice in a row, the second time asks the opposite of the first. */
 const asked = (button) => {
  const known = button.id ? Array.from(server.values(), (part) => q('#' + CSS.escape(button.id), part)).find(Boolean) : null;
  return known ?? button;
 };

 /* ── What is said ── */
 const said = document.createElement('p');
 said.className = 'sr-only';
 said.setAttribute('role', 'status');
 desk.append(said);
 const say = (text) => { said.textContent = ''; requestAnimationFrame(() => { said.textContent = text; }); };
 const toast = (piece) => {
  if (!piece) return;
  q('[data-toast]')?.remove();
  document.getElementById('main').prepend(document.importNode(piece, true));
  document.dispatchEvent(new Event('mp:toast'));
 };

 /* ── The dashboard beside it ── */
 const stage = (() => {
  const frame = q('[data-db-frame]', desk), screen = q('[data-db-screen]', desk), canvas = q('[data-db-canvas]', desk), widths = q('[data-db-widths]', desk);
  if (!frame) return null;
  const WIDE = 1120, NARROW = 390, TALL = 780, BAR = 30, KEY = 'mp-dashboard-scherm';
  let doc = null, ring = null, lit = null, pointed = false, over = null, narrow = false, resting = 0, turn = 0, faded = Promise.resolve();
  try { narrow = localStorage.getItem(KEY) === 'smal'; } catch { /* a browser that keeps nothing starts with the computer */ }
  const shown = () => doc !== null && canvas.offsetParent !== null;
  /* Voor jou te doen stands there twice: a line beside the title, and the list. A switch is about the list, which comes last; what is
     pointed at here is itself (over). A part with nothing in it has no place on the page. */
  const places = (id) => (id && doc ? all('[data-part]', doc).filter((el) => el.dataset.part === id && el.getClientRects().length > 0) : []);
  const block = (id) => (over?.isConnected && over.dataset.part === id ? over : places(id).pop() ?? null);
  /* The switch that hides a block. There is none for what this page does not decide: in the standard an aanrader, or a part that one
     client has on by itself. */
  const hider = (id) => {
   const button = id && document.getElementById('db-zet-' + id);
   return button && button.getAttribute('aria-checked') === 'true' ? button : null;
  };
  /* The bar of the client's own page, and its tabs on a phone, lie over what scrolls under them. */
  const top = () => q('.bar', doc)?.getBoundingClientRect().bottom ?? 0;
  const low = () => {
   const tabs = q('.mp-tabbar', doc)?.getBoundingClientRect();
   return tabs?.height ? tabs.top : doc.defaultView.innerHeight;
  };

  /* The page keeps the width of a real screen and is drawn smaller. Where only a phone fits, it is a phone. */
  const size = () => {
   const width = canvas.clientWidth, height = canvas.clientHeight;
   if (!width || !height) return;
   const phone = narrow || getComputedStyle(widths).display === 'none';
   const scale = phone ? Math.min(1, height / TALL, width / NARROW) : Math.min(1, width / WIDE);
   const box = phone ? { width: NARROW * scale, height: Math.min(height, 844 * scale) } : { width, height };
   screen.classList.toggle('is-phone', phone);
   Object.assign(screen.style, { width: box.width + 'px', height: box.height + 'px' });
   Object.assign(frame.style, { width: box.width / scale + 'px', height: (box.height - (phone ? 0 : BAR)) / scale + 'px', transform: `scale(${scale})` });
   ring?.style.setProperty('--db-size', String(Math.min(1.9, 1 / scale)));
   place();
  };
  const place = () => {
   const el = block(lit);
   if (!ring) return;
   if (el) {
    const box = el.getBoundingClientRect(), jump = !ring.classList.contains('is-on');
    if (jump) ring.style.transition = 'none';
    Object.assign(ring.style, { top: box.top + doc.defaultView.scrollY + 'px', left: box.left + 'px', width: box.width + 'px', height: box.height + 'px' });
    ring.classList.toggle('is-low', box.height < 96);
    if (jump) { ring.getBoundingClientRect(); ring.style.transition = ''; }
   }
   ring.classList.toggle('is-on', el !== null);
   if (!el) ring.classList.remove('is-ready');
  };
  /* One block has the ring, and its line too when it was pointed at here. */
  const light = (id, here = false, el = null) => {
   clearTimeout(resting);
   if (id === lit && here === pointed && el === over) return;
   lit = id;
   pointed = here;
   over = el;
   place();
   ring?.classList.toggle('is-ready', here && block(id) !== null && hider(id) !== null);
   for (const row of rows()) row.toggleAttribute('data-db-lit', here && row.dataset.dbRow === id);
  };
  const inView = (el) => {
   const box = el.getBoundingClientRect(), high = doc.defaultView.innerHeight;
   return box.top >= top() && (box.bottom <= high || box.top < high * .35);
  };
  /* Shows a block; says whether the page had to go there. */
  const go = (el) => {
   if (inView(el)) return false;
   const view = doc.defaultView, to = Math.max(0, el.getBoundingClientRect().top + view.scrollY - top() - 28);
   if (Math.abs(to - view.scrollY) < 8) return false;
   view.scrollTo({ top: to, behavior: calm.matches ? 'auto' : 'smooth' });
   return true;
  };
  const flash = (id) => { light(id); resting = setTimeout(() => light(null), 1700); };

  /* Off: the page goes to the block, it fades, and what follows closes the gap once the server agreed. */
  const gone = (id, off) => {
   const el = shown() ? block(id) : null;
   if (!el) return;
   const both = places(id);
   light(null);
   if (!off) { for (const place of both) place.removeAttribute('data-db-gone'); return; }
   faded = wait(go(el) ? 480 : 0).then(() => { for (const place of both) place.setAttribute('data-db-gone', ''); return wait(260); });
  };
  const back = () => { if (doc) for (const el of all('[data-db-gone]', doc)) el.removeAttribute('data-db-gone'); };

  /* The page as it is now. Blocks that stay go to their new place, a new one comes up. */
  const swap = (page, id) => {
   const next = q('#app', page);
   if (!next) return;
   const was = new Map(all('[data-part]', doc).filter((el) => el.getClientRects().length > 0).map((el) => [el, el.getBoundingClientRect()]));
   morph(q('#app', doc), next);
   const el = block(id), far = el !== null && go(el);
   if (id === 'titel') doc.defaultView.scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
   if (!calm.matches) {
    for (const part of all('[data-part]', doc)) {
     const old = was.get(part), box = part.getBoundingClientRect();
     const x = old ? old.left - box.left : 0, y = old ? old.top - box.top : 0;
     if (!old) part.animate([{ opacity: 0, transform: 'translateY(26px) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 640, easing: GLIDE, delay: far ? 280 : 60, fill: 'backwards' });
     else if (!far && (Math.abs(x) > 1 || Math.abs(y) > 1)) part.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 640, easing: GLIDE });
    }
   }
   light(null);
   if (el) setTimeout(() => { if (lit === null) flash(id); }, calm.matches ? 0 : 660);
  };
  const follow = async (id) => {
   if (!shown()) { frame.dataset.stale = ''; return; }
   const mine = ++turn;
   try {
    const answer = await fetch(frame.src, { headers: { Accept: 'text/html' } });
    if (!answer.ok) throw new Error('status ' + answer.status);
    const page = tidy(new DOMParser().parseFromString(await answer.text(), 'text/html'));
    await faded;
    if (mine === turn && shown()) swap(page, id);
   } catch { frame.src = frame.src; }
  };

  /* The page came: from here on it is ours to light up. Nothing in it can be used, so every event belongs to the page as a whole. */
  const dress = () => {
   const page = frame.contentDocument;
   if (page === doc && ring?.isConnected) return;
   doc = page && q('#app', page) ? page : null;
   lit = null;
   pointed = false;
   over = null;
   if (doc) {
    tidy(doc);
    ring = doc.importNode(q('[data-db-hide]', desk).content.firstElementChild, true);
    doc.body.append(ring);
    const under = (event) => (event.clientY < top() || event.clientY > low() ? null : all('[data-part]', doc).find((el) => {
     const box = el.getBoundingClientRect();
     return event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    }) ?? null);
    const onHide = (event) => Boolean(event.target.closest?.('.db-hide'));
    doc.addEventListener('pointermove', (event) => {
     if (event.pointerType === 'touch' || onHide(event)) return;
     const el = under(event);
     light(el?.dataset.part ?? null, true, el);
    });
    doc.documentElement.addEventListener('pointerleave', (event) => { if (event.pointerType !== 'touch') light(null); });
    doc.addEventListener('click', (event) => {
     const el = onHide(event) ? over : under(event), id = onHide(event) ? lit : el?.dataset.part ?? null, row = rowOf(id);
     if (row) row.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
     if (onHide(event)) hider(id)?.click();
     else light(id, true, el);
    });
   }
   size();
   delete screen.dataset.wait;
  };
  screen.dataset.wait = '';
  frame.addEventListener('load', dress);
  if (frame.contentDocument?.readyState === 'complete' && q('#app', frame.contentDocument)) dress();
  new ResizeObserver(() => {
   size();
   if (shown() && 'stale' in frame.dataset) { delete frame.dataset.stale; follow(null); }
  }).observe(canvas);

  /* A computer or a phone. */
  widths.hidden = false;
  const press = () => { for (const button of all('button', widths)) button.setAttribute('aria-pressed', String((button.value === 'smal') === narrow)); };
  widths.addEventListener('click', (event) => {
   const button = event.target.closest('button');
   if (!button || (button.value === 'smal') === narrow) return;
   narrow = button.value === 'smal';
   try { localStorage.setItem(KEY, button.value); } catch { /* then only for now */ }
   press();
   light(null);
   screen.dataset.wait = '';
   size();
   setTimeout(() => { delete screen.dataset.wait; }, calm.matches ? 0 : 200);
  });
  press();
  size();

  /* The standard, as somebody else sees it. */
  q('[data-db-eyes]', desk)?.addEventListener('change', (event) => {
   const option = event.target.selectedOptions[0];
   screen.dataset.wait = '';
   frame.title = 'Het dashboard van ' + option.text;
   frame.src = option.dataset.dbSrc;
   history.replaceState(null, '', location.pathname + '?klant=' + encodeURIComponent(option.value));
  });

  /* A line that is pointed at shows its block; a moment later the page goes there. */
  desk.addEventListener('pointerover', (event) => {
   if (event.pointerType === 'touch' || !shown() || drag) return;
   const row = event.target.closest('[data-db-row]'), el = row && block(row.dataset.dbRow);
   if (row && row.contains(event.relatedTarget)) return;
   light(el ? row.dataset.dbRow : null);
   if (el) resting = setTimeout(() => go(el), 420);
  });
  desk.addEventListener('pointerout', (event) => {
   const row = event.target.closest('[data-db-row]');
   if (row && !row.contains(event.relatedTarget)) light(null);
  });
  return { gone, back, follow };
 })();

 /* ── Saving: one at a time and in the order they were tapped; the last answer has all of them ── */
 let line = Promise.resolve(), waiting = 0, later = null;
 const sheets = new Set();
 const post = async (form, body) => {
  const answer = await fetch(form.getAttribute('action'), { method: 'POST', body, headers: { Accept: 'text/html' }, keepalive: true });
  /* Somebody who is signed out in the meantime signs in, and comes back here. */
  if (answer.ok && new URL(answer.url).pathname !== here) { location.reload(); return new Promise(() => {}); }
  if (!answer.ok) throw new Error('status ' + answer.status);
  return tidy(new DOMParser().parseFromString(await answer.text(), 'text/html'));
 };
 const take = (job, page) => {
  const known = rows().map((row) => row.dataset.dbRow);
  draw();
  document.dispatchEvent(new Event('mp:added'));
  for (const form of sheets) {
   form.reset();
   form.dispatchEvent(new Event('mp:pristine'));
  }
  sheets.clear();
  for (const form of all('[data-cta-form]')) sort(form);
  const come = rows().map((row) => row.dataset.dbRow).find((id) => !known.includes(id));
  const about = job.about ?? come ?? null, message = q('[data-toast]', page);
  if (job.form.matches('[data-db-say]')) toast(message);
  else if (!job.told) say(q('template[data-toast-message]', page)?.content.textContent.trim() ?? '');
  if (!job.about && come) rowOf(come)?.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
  stage?.follow(about);
 };
 const push = (job) => {
  waiting += 1;
  line = line.then(async () => {
   try {
    const page = await post(job.form, job.body());
    if (q('#errors', page)) {
     /* In a sheet the fields say what is wrong: that is the ordinary page. */
     if (job.form.closest('dialog')) { HTMLFormElement.prototype.submit.call(job.form); return; }
     throw new Error('refused');
    }
    server = live(page);
    if (job.form.closest('dialog')) {
     sheets.add(job.form);
     job.form.closest('dialog').close();
    }
    if (waiting > 1) return;
    if (drag) later = () => take(job, page);
    else take(job, page);
   } catch {
    job.once?.removeAttribute('aria-busy');
    if (waiting === 1) { draw(); stage?.back(); }
    toast(q('[data-db-failed]', desk)?.content.firstElementChild);
   }
  }).finally(() => { waiting -= 1; });
 };
 document.addEventListener('submit', (event) => {
  const form = event.target, button = event.submitter;
  if (event.defaultPrevented || !form.matches('[data-db-form]')) return;
  event.preventDefault();
  const row = button?.closest('[data-db-row]'), toggles = button?.matches('[role=switch],[aria-pressed]') ?? false;
  /* A switch goes along with every tap. Anything else is asked once: a second tap waits for the answer to the first. */
  const once = toggles ? null : form.id === 'db-show' ? button : form;
  if (once?.getAttribute('aria-busy') === 'true') return;
  once?.setAttribute('aria-busy', 'true');
  if (toggles) {
   const state = button.matches('[role=switch]') ? 'aria-checked' : 'aria-pressed', on = button.getAttribute(state) !== 'true';
   button.setAttribute(state, String(on));
   if (row && button.id === 'db-zet-' + row.dataset.dbRow) {
    row.classList.toggle('is-off', !on);
    stage?.gone(row.dataset.dbRow, !on);
   }
  }
  const body = new FormData(form);
  push({
   form,
   once,
   about: form.dataset.dbAbout ?? row?.dataset.dbRow ?? null,
   told: button?.matches('[role=switch]') ?? false,
   body: () => {
    const from = button?.name ? asked(button) : null;
    if (from) body.append(from.name, from.value);
    return body;
   },
  });
 });

 /* ── The order: dragging a line by its grip, or with a mouse by the line itself, and the arrow keys on the grip ── */
 let order = null;
 const keep = (row) => {
  const ids = rows().map((el) => el.dataset.dbRow);
  say(`${q('b', row).textContent} staat nu op plek ${ids.indexOf(row.dataset.dbRow) + 1} van ${ids.length}.`);
  if (order) { Object.assign(order, { ids, about: row.dataset.dbRow }); return; }
  const mine = { ids, form: q('#db-order', desk), about: row.dataset.dbRow, told: true, body: () => {
   order = null;
   const body = new FormData(mine.form);
   for (const id of mine.ids) body.append('volgorde[]', id);
   return body;
  } };
  order = mine;
  push(mine);
 };
 const slide = (el, from) => {
  const by = from - el.getBoundingClientRect().top;
  if (!calm.matches && Math.abs(by) > 1) el.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: 340, easing: GLIDE });
 };
 const move = () => {
  const held = drag.boxes[drag.from], last = drag.boxes.at(-1);
  const by = Math.min(last.top + last.height - held.top - held.height, Math.max(-held.top, drag.y - drag.start + scrollY - drag.scroll));
  drag.to = drag.from;
  drag.boxes.forEach((box, index) => {
   const middle = box.top + box.height / 2;
   if (index > drag.from && held.top + by + held.height > middle) drag.to = index;
   if (index < drag.from && held.top + by < middle && index < drag.to) drag.to = index;
  });
  drag.row.style.transform = `translateY(${by}px)`;
  drag.rows.forEach((row, index) => {
   if (row === drag.row) return;
   const step = index > drag.from && index <= drag.to ? -held.height : index < drag.from && index >= drag.to ? held.height : 0;
   row.style.transform = step ? `translateY(${step}px)` : '';
  });
 };
 /* Near the edge of the window the page goes along. */
 const roll = () => {
  if (!drag) return;
  const low = innerHeight - 90, high = 130;
  const speed = drag.y > low ? Math.min(14, (drag.y - low) / 5) : drag.y < high ? -Math.min(14, (high - drag.y) / 5) : 0;
  if (speed) { scrollBy(0, speed); move(); }
  drag.frame = requestAnimationFrame(roll);
 };
 const lift = (row, event) => {
  const list = row.parentElement, lines = rows();
  drag = { row, list, rows: lines, from: lines.indexOf(row), to: lines.indexOf(row), start: event.clientY, y: event.clientY, scroll: scrollY, boxes: lines.map((el) => ({ top: el.offsetTop, height: el.offsetHeight })) };
  list.classList.add('is-sorting');
  row.classList.add('is-held');
  drag.frame = requestAnimationFrame(roll);
 };
 const drop = (cancel = false) => {
  if (!drag) return;
  const { row, list, rows: lines, from, to } = drag, tops = lines.map((el) => el.getBoundingClientRect().top);
  cancelAnimationFrame(drag.frame);
  drag = null;
  list.classList.remove('is-sorting');
  row.classList.remove('is-held');
  if (!cancel && to !== from) lines[to][to > from ? 'after' : 'before'](row);
  for (const el of lines) el.style.transform = '';
  lines.forEach((el, index) => slide(el, tops[index]));
  const rest = later;
  later = null;
  if (!cancel && to !== from) keep(row);
  else rest?.();
 };
 desk.addEventListener('pointerdown', (event) => {
  const grip = event.target.closest('[data-db-grip]'), row = event.target.closest('[data-db-row]');
  if (event.button !== 0 || !row || drag) return;
  if (!grip && (event.pointerType !== 'mouse' || !event.target.closest('.db-what'))) return;
  if (grip) event.preventDefault();
  const start = { x: event.clientX, y: event.clientY };
  const far = (now) => Math.abs(now.clientY - start.y) > (grip ? 2 : 7) && Math.abs(now.clientY - start.y) > Math.abs(now.clientX - start.x);
  const onMove = (now) => {
   if (now.pointerId !== event.pointerId) return;
   if (!drag) {
    if (!far(now)) return;
    lift(row, event);
    row.setPointerCapture(event.pointerId);
   }
   drag.y = now.clientY;
   move();
  };
  const end = (now) => {
   if (now.type !== 'keydown' && now.pointerId !== event.pointerId) return;
   if (now.type === 'keydown' && now.key !== 'Escape') return;
   for (const [type, act] of [['pointermove', onMove], ['pointerup', end], ['pointercancel', end], ['keydown', end]]) removeEventListener(type, act);
   if (!drag) return;
   /* Letting go is not a tap on the line. */
   const still = (click) => { click.preventDefault(); click.stopPropagation(); };
   addEventListener('click', still, { capture: true, once: true });
   setTimeout(() => removeEventListener('click', still, { capture: true }), 60);
   drop(now.type !== 'pointerup');
  };
  for (const [type, act] of [['pointermove', onMove], ['pointerup', end], ['pointercancel', end], ['keydown', end]]) addEventListener(type, act);
 });
 desk.addEventListener('keydown', (event) => {
  const grip = event.target.closest('[data-db-grip]'), up = event.key === 'ArrowUp';
  if (!grip || !(up || event.key === 'ArrowDown')) return;
  event.preventDefault();
  const row = grip.closest('[data-db-row]'), other = up ? row.previousElementSibling : row.nextElementSibling;
  if (!other?.matches('[data-db-row]')) return;
  const tops = [row, other].map((el) => el.getBoundingClientRect().top);
  if (up) other.before(row);
  else other.after(row);
  slide(row, tops[0]);
  slide(other, tops[1]);
  grip.focus({ preventScroll: true });
  row.scrollIntoView({ block: 'nearest' });
  keep(row);
 });
})();
