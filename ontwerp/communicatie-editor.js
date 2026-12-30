/* Communicatie · the editor (communicatie/editor). The letter is one state, {fields, blocks}, as Draft saves it; the page is drawn
   from it with the templates of communicatie/blok, and what is typed goes straight back into it. Everything that changes the
   state ends in changed(): that keeps the undo list, a copy on this device and the save that follows.
   1 text: the small markdown of Berichten\Markdown to a page and back · 2 drawing blocks · 3 choosing one, and its settings ·
   4 adding, moving, removing · 5 undo · 6 saving, and what was left behind · 7 typing · 8 links and variables · 9 images ·
   10 dragging · 11 the preview, the sheet on a phone and leaving the page */
(() => {
 'use strict';
 const root = document.querySelector('[data-ce]');
 if (!root) return;
 const q = (selector, from = root) => from.querySelector(selector);
 const all = (selector, from = root) => Array.from(from.querySelectorAll(selector));
 const hook = (name, from = root) => q(`[data-ce-${name}]`, from);
 const start = JSON.parse(root.dataset.ce);
 const names = JSON.parse(root.dataset.ceNames);
 const { fresh, limits, rhythm } = start;
 const images = { ...start.images }, saved = { ...start.saved };
 const list = hook('blocks'), paper = q('.ce-paper'), bar = hook('bar'), side = hook('side'), panel = hook('settings'), fields = hook('fields'), palette = hook('add'), pop = hook('pop');
 const sheet = document.getElementById('ce-sheet');
 const small = matchMedia('(max-width:980px)');
 const calm = matchMedia('(prefers-reduced-motion:reduce)');
 const FORMS = '[data-ce-line],[data-ce-rich],[data-ce-cell]';
 let state = { fields: start.fields, blocks: start.blocks };
 let live = { ...start.live }, problems = start.problems, who = start.who;
 const block = (id) => state.blocks.find((one) => one.id === id);
 const place = (id) => state.blocks.findIndex((one) => one.id === id);
 const item = (id) => list.children.namedItem('blok-' + id);
 const say = (text) => { const said = hook('said'); said.textContent = ''; setTimeout(() => { said.textContent = text; }, 60); };
 const make = (name, value) => q(`template[data-ce-${name}="${value}"]`)?.content.cloneNode(true);

 /* ── 1 · Text ── A variable ({{voornaam}}) and a place to fill in ([[datum]]) are one sign each, never half deleted. HERE stands
    for the caret while a text is taken apart and put together again; GAP gives the caret a place beside a sign. */
 const SIGN = /(\{\{\s*[a-z_]+\s*(?:\|[^{}|]{0,200})?\}\}|\[\[[^[\]\n]{1,300}\]\])/;
 const LINK = /\[([^[\]\n]{1,300})\]\(([^()\s]{1,2000})\)/g;
 const BOLD = /\*\*(\S(?:.*?\S)??)\*\*/g;
 const HERE = '\uE000', GAP = '\u200B';
 const rich = (box) => box.hasAttribute('data-ce-rich');
 /* An address inside [text](address) has no brackets or spaces of its own. */
 const plainly = (target) => target.replace(/[()\s]/g, (one) => '%' + one.charCodeAt(0).toString(16).padStart(2, '0'));
 const sign = (text) => {
  const spot = text.startsWith('[[');
  const [, name, back] = spot ? [] : /^\{\{\s*([a-z_]+)\s*(?:\|(.*))?\}\}$/.exec(text);
  if (!spot && !names[name]) return document.createTextNode(text);
  const node = document.createElement('span');
  node.className = spot ? 'ce-spot' : 'ce-chip';
  node.contentEditable = 'false';
  node.dataset.sign = text;
  node.textContent = spot ? text.slice(2, -2).trim() : name.replaceAll('_', ' ');
  node.title = spot ? 'Vul dit nog in' : names[name][0] + (back ? ', of anders „' + back + '”' : '');
  return node;
 };
 const words = (text, into) => { for (const part of text.split(SIGN)) if (part) into.append(SIGN.test(part) ? sign(part) : document.createTextNode(part)); };
 const strong = (text, into) => {
  let at = 0;
  for (const found of text.matchAll(BOLD)) {
   words(text.slice(at, found.index), into);
   const node = document.createElement('strong');
   words(found[1], node);
   into.append(node);
   at = found.index + found[0].length;
  }
  words(text.slice(at), into);
 };
 const inline = (text, into) => {
  let at = 0;
  for (const found of text.matchAll(LINK)) {
   strong(text.slice(at, found.index), into);
   const node = document.createElement('a');
   node.dataset.href = found[2];
   node.title = goalName(found[2]);
   strong(found[1], node);
   into.append(node);
   at = found.index + found[0].length;
  }
  strong(text.slice(at), into);
 };
 /* A sign at the edge of a line, or beside another one, leaves no room for the caret. */
 const roomy = (line) => {
  for (const node of all('[data-sign]', line)) {
   if (node.previousSibling?.nodeType !== 3) node.before(GAP);
   if (node.nextSibling?.nodeType !== 3) node.after(GAP);
  }
  if (!line.hasChildNodes()) line.append(document.createElement('br'));
  return line;
 };
 const write = (box, text) => {
  box.textContent = '';
  if (!rich(box)) { words(text, box); if (box.hasChildNodes()) roomy(box); }
  else {
   for (const chunk of text.split(/\n[ \t]*\n+/)) {
    let last = null;
    for (const line of chunk.split('\n')) {
     if (!line.trim()) continue;
     const point = /^\s*- +(.*)$/.exec(line) || (line.trim() === '-' ? ['', ''] : null);
     if (point) {
      if (last?.tagName !== 'UL') { last = document.createElement('ul'); box.append(last); }
      const entry = document.createElement('li');
      inline(point[1], entry);
      last.append(roomy(entry));
     } else if (last?.tagName === 'P') { last.append(document.createElement('br')); inline(line.trimStart(), last); roomy(last); }
     else { last = document.createElement('p'); inline(line.trimStart(), last); box.append(roomy(last)); }
    }
   }
   if (!box.hasChildNodes()) box.append(roomy(document.createElement('p')));
  }
  box.classList.toggle('is-empty', text.replace(HERE, '').trim() === '');
 };
 /* Google Docs puts everything it copies in a <b> that says it is not bold, and bold words in a <span> that says they are. */
 const loudly = (node) => {
  const weight = /font-weight:\s*(\w+)/i.exec(node.getAttribute('style') || '')?.[1];
  return weight ? /^(bold|bolder|[6-9]00)$/i.test(weight) : /^(STRONG|B)$/.test(node.tagName);
 };
 /* What stands in a field, as text. Whatever a browser makes of typing (a div, a span, a list in a paragraph) is read as the
    paragraph, line or list it looks like; markup the letter does not know falls away. */
 const read = (box) => {
  const lines = [];
  let line = null;
  const open = (kind) => { if (line && !line.runs.length) line.kind = line.kind === 'li' ? 'li' : kind; else lines.push(line = { kind, runs: [] }); };
  const add = (text, mark) => { if (!line) open('p'); line.runs.push({ text, ...mark }); };
  const walk = (node, mark) => {
   for (const child of node.childNodes) {
    if (child.nodeType === 3) { const text = child.data.replaceAll(GAP, '').replaceAll('\u00A0', ' '); if (text) add(text, mark); continue; }
    if (child.nodeType !== 1) continue;
    if (child.dataset.sign) add(child.dataset.sign, mark);
    else if (child.tagName === 'BR') add('\n', mark);
    else if (/^(UL|OL)$/.test(child.tagName)) { line = null; walk(child, mark); line = null; }
    else if (child.tagName === 'LI') { line = null; open('li'); walk(child, mark); line = null; }
    else if (/^(P|DIV|H[1-6]|BLOCKQUOTE|SECTION|ARTICLE|TR)$/.test(child.tagName)) { open('p'); walk(child, mark); line = null; }
    else if (loudly(child)) walk(child, { ...mark, bold: true });
    else if (child.tagName === 'A') walk(child, { ...mark, href: child.dataset.href || child.getAttribute('href') || '' });
    else if (!/^(STYLE|SCRIPT|TITLE|META|HEAD|TEMPLATE)$/.test(child.tagName)) walk(child, mark);
   }
  };
  walk(box, {});
  if (!rich(box)) return lines.map((one) => one.runs.map((run) => run.text).join('')).join(' ').replace(/\s*\n\s*/g, ' ').replace(/^ +/, '');
  const loud = (runs) => {
   let out = '';
   for (let at = 0; at < runs.length;) {
    let text = '', to = at;
    while (to < runs.length && Boolean(runs[to].bold) === Boolean(runs[at].bold)) text += runs[to++].text;
    const [, before, core, after] = /^(\s*)([^]*?)(\s*)$/.exec(text);
    out += runs[at].bold && core && core !== HERE ? `${before}**${core}**${after}` : text;
    at = to;
   }
   return out;
  };
  const compose = (runs) => {
   let out = '';
   for (let at = 0; at < runs.length;) {
    let to = at;
    while (to < runs.length && runs[to].href === runs[at].href) to++;
    const text = loud(runs.slice(at, to));
    const plain = text.trim();
    out += runs[at].href && plain && plain !== HERE && !/[[\]]/.test(plain) ? text.replace(plain, () => `[${plain}](${plainly(runs[at].href)})`) : text;
    at = to;
   }
   return out;
  };
  let text = '', before = null;
  for (const one of lines) {
   const parts = [[]];
   for (const run of one.runs) run.text.split('\n').forEach((part, index) => { if (index) parts.push([]); if (part) parts.at(-1).push({ ...run, text: part }); });
   // A browser keeps an empty line open with a <br>: that is not a line of its own.
   while (parts.length > 1 && !parts.at(-1).length) parts.pop();
   const said = parts.map(compose).join(one.kind === 'li' ? ' ' : '\n');
   if (!said.trim()) continue;
   text += (before === null ? '' : before === 'li' && one.kind === 'li' ? '\n' : '\n\n') + (one.kind === 'li' ? '- ' + said.trimStart() : said);
   before = one.kind;
  }
  return text;
 };

 /* The caret, as a character in the text. A choice of text is taken out first, as typing over it would. */
 const lift = (node, box) => {
  for (let up; (up = node.parentElement.closest('strong,b,a')) && box.contains(up);) {
   const tail = up.cloneNode(false);
   while (node.nextSibling) tail.append(node.nextSibling);
   up.after(node, tail);
  }
 };
 let hushed = false;
 const mark = (box, apart) => {
  const choice = getSelection();
  if (!choice.isCollapsed) { hushed = true; document.execCommand('delete'); hushed = false; }
  const node = document.createTextNode(HERE);
  if (!choice.rangeCount || !box.contains(choice.getRangeAt(0).startContainer)) (rich(box) ? box.lastElementChild || box : box).append(node);
  else choice.getRangeAt(0).insertNode(node);
  if (apart) lift(node, box);
 };
 const land = (box) => {
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
   const node = walker.currentNode, at = node.data.indexOf(HERE);
   if (at < 0) continue;
   node.deleteData(at, 1);
   const line = node.parentElement;
   if (!node.data && !line.querySelector('[data-sign]') && !line.textContent) { line.replaceChildren(document.createElement('br')); getSelection().collapse(line, 0); }
   else { if (!node.data) node.data = GAP; getSelection().collapse(node, Math.min(at || node.data.length * Number(node.data === GAP), node.data.length)); }
   return;
  }
 };
 const caretAt = (box, end = true) => {
  box.focus({ preventScroll: true });
  const range = document.createRange(), line = rich(box) ? (end ? box.lastElementChild : box.firstElementChild) || box : box;
  range.selectNodeContents(line);
  range.collapse(!end || !line.textContent);
  getSelection().removeAllRanges();
  getSelection().addRange(range);
 };
 /* Changes the text around the caret: `piece` in its place, or what `change` makes of it. */
 const splice = (box, piece, { apart = false, change = (text) => text.replace(HERE, () => piece + HERE) } = {}) => {
  mark(box, apart);
  const text = change(read(box));
  if (tooLong(box, text)) { write(box, value(box)); caretAt(box); return false; }
  write(box, text);
  land(box);
  put(box, 'plak' + Date.now());
  return true;
 };
 const tooLong = (box, text) => {
  const max = Number(box.dataset.ceMax || 0);
  const over = max > 0 && [...text.replace(HERE, '')].length > max;
  if (over) toast('Hier passen ' + max + ' tekens.' + (rich(box) ? ' Verdeel de tekst over meer blokken.' : ''), box.closest('.ce-block')?.dataset.id);
  return over;
 };

 /* ── 2 · Drawing ── */
 const goals = new Map(all('option', q('template[data-ce-popup=link]').content).map((option) => [option.value, option.textContent]));
 const goalName = (target) => target === '{{portaal_link}}' ? 'Mijn Pascal' : goals.has(target) && target !== 'web' ? goals.get(target) : target.replace(/^(https?:\/\/(www\.)?|mailto:|tel:)/i, '').replace(/\/$/, '');
 const typable = (box, max) => {
  box.contentEditable = 'true';
  box.setAttribute('role', 'textbox');
  if (box.dataset.ceHint) box.setAttribute('aria-placeholder', box.dataset.ceHint);
  if (rich(box)) box.setAttribute('aria-multiline', 'true');
  if (max) box.dataset.ceMax = max;
 };
 /* An icon in the letter is a button on its tile; where one can still come it says so. Every icon is drawn from the small window. */
 const glyphs = new Map(all('[data-ce-glyph]:not([data-ce-glyph=""])', q('template[data-ce-popup=icon]').content).map((button) => [button.dataset.ceGlyph, button]));
 const tile = (node, icon) => {
  const from = glyphs.get(icon), about = from ? 'Icoon: ' + from.title + '. Kies een ander' : 'Kies een icoon';
  if (node.dataset.icon === (from ? icon : '')) return;
  node.dataset.icon = from ? icon : '';
  node.classList.toggle('is-none', !from);
  node.title = from ? from.title : about;
  node.setAttribute('aria-label', about);
  node.replaceChildren(q('svg', from || q('.ce-end')).cloneNode(true));
 };
 /* What a price is for says nothing without one. */
 const priceless = (key, data) => key === 'per' && !data.price;
 /* A title on a drawing has no icon, and "Let op" has a sign of its own. */
 const iconless = (data) => Boolean(data.size === 'title' && data.cover) || data.tone === 'attention';
 /* A day on a leaf of the calendar, as Parts::leaf writes it: with the year when it is far away. */
 const leaf = (node, day) => {
  const date = day ? new Date(day + 'T12:00') : null, far = date && Math.abs(date - Date.now()) > 180 * 864e5;
  const say = (options) => new Intl.DateTimeFormat('nl-NL', options).format(date);
  const month = date && (far ? say({ month: 'short' }).replace(/^(?!mei)(\w+)\.?$/, '$1.') + ' ' + date.getFullYear() : say({ month: 'long' }));
  all('i,b', node).forEach((part, at) => { part.textContent = (date ? [month, date.getDate(), say({ weekday: 'long' })] : ['Kies', '+', 'een dag'])[at]; });
  node.classList.toggle('is-none', !date);
  if (hook('day', node) !== document.activeElement) hook('day', node).value = day;
 };
 const makeRow = (type) => {
  const row = make('row', type).firstElementChild;
  for (const cell of all('[data-ce-cell]', row)) typable(cell, limits[type][cell.dataset.ceCell]);
  return row;
 };
 const set = (box, text) => { if (read(box) !== text || !box.hasChildNodes()) write(box, text); };
 const fill = (li) => {
  const one = block(li.dataset.id), { data, type } = one;
  for (const key of (li.dataset.looks || '').split(' ').filter(Boolean)) li.setAttribute('data-' + key, String(data[key]));
  li.dataset.show = one.show;
  for (const box of all('[data-ce-line],[data-ce-rich]', li)) {
   const text = data[box.dataset.ceLine || box.dataset.ceRich] || '';
   set(box, text);
   if (box.hasAttribute('data-ce-spare') && box !== document.activeElement) box.hidden = text === '' || priceless(box.dataset.ceLine, data);
  }
  const rows = hook('rows', li);
  if (rows) {
   const values = data[rows.dataset.ceRows];
   while (rows.children.length > values.length) rows.lastElementChild.remove();
   while (rows.children.length < values.length) rows.append(makeRow(type));
   values.forEach((value, at) => {
    const own = hook('tile', rows.children[at]);
    if (own) tile(own, value.icon || '');
    for (const cell of all('[data-ce-cell]', rows.children[at])) set(cell, value[cell.dataset.ceCell] || '');
   });
   q('.ce-more', li).hidden = values.length >= limits[type].rows;
  }
  const own = !rows && hook('tile', li);
  if (own) { tile(own, data.icon || ''); own.hidden = !data.icon || iconless(data); li.classList.toggle('has-icon', !own.hidden); }
  if (type === 'date') leaf(hook('leaf', li), data.day);
  if (type === 'heading') dress(); else if (type === 'image' || type === 'figures') space();
  if (type === 'image') {
   const picture = q('img', li), drop = q('.ce-drop', li), url = images[data.image];
   picture.hidden = !url;
   drop.hidden = Boolean(url);
   if (url && picture.getAttribute('src') !== url) picture.src = url;
   picture.alt = data.alt;
  }
  const goal = hook('goal', li);
  if (goal) {
   goal.textContent = !data.link ? 'Nog geen adres' : 'Naar ' + (goals.has(data.link) ? `„${goalName(data.link)}”` : goalName(data.link));
   goal.classList.toggle('is-open', !data.link);
   goal.hidden = type === 'card' && !data.label && !data.link;
  }
  if (type === 'figures') long(li, Math.max(...data.rows.map((row) => [...row.value].length)), 4, 7);
  if (type === 'grid') long(li, longest(data.rows), 13, 15);
  number(li);
 };
 /* What the letter takes from its covers, as mail.bericht does: the first one gives the colours of everything below it, and carries
    the logo when the message starts with it. A long title or figure is smaller, and the words a message opens with are larger. */
 const mail = q('.ce-mail');
 const shown = (text) => text.replace(/\{\{\s*([a-z_]+)[^}]*\}\}/g, (all, name) => names[name]?.[1] ?? '');
 const wears = (one) => one?.type === 'heading' && one.data.size === 'title' ? one.data.cover || '' : '';
 /* The longest word in the titles of the tiles: half a phone has room for some thirteen letters (mail.deel). */
 const longest = (rows) => Math.max(0, ...rows.flatMap((row) => shown(row.title || '').split(/[\s-]+/)).map((word) => [...word].length));
 const long = (li, length, some, more) => { li.dataset.long = length <= some ? 'nee' : length <= more ? 'wat' : 'ja'; };
 const dress = () => {
  const sent = state.blocks.filter((one) => one.show !== 'portal'), first = sent[0], lead = sent.find((one) => one.type !== 'heading');
  const put = (node, key) => { if (key) node.dataset.omslag = key; else delete node.dataset.omslag; };
  put(mail, wears(sent.find(wears) || state.blocks.find(wears)));
  mail.classList.toggle('has-cover', Boolean(wears(first)));
  for (const li of list.children) {
   const one = block(li.dataset.id);
   if (!one) continue;
   put(li, wears(one));
   li.classList.toggle('is-first', one === first);
   li.classList.toggle('is-lead', one === lead && one.type === 'text');
   if (one.type === 'heading') long(li, [...shown(one.data.text || '')].length, 26, 52);
  }
  space();
 };
 /* How far the blocks are apart, as Rhythm says it for the mail. Half of that white belongs to the upper one and half to the lower
    one, so the frame of a block, the plus and the line of a drag are all in the middle of it. */
 const LOOKS = { callout: 'box', card: 'box', grid: 'box', date: 'box', points: 'list', divider: 'line' };
 const edges = ({ id, type, data }) => {
  if (type === 'heading') return Array(2).fill(data.size !== 'title' ? 'heading' : data.cover ? 'cover' : 'title');
  if (type === 'image') return Array(2).fill({ full: 'box', wide: 'wide' }[data.width] || 'image');
  if (type === 'figures') return ['box', data.note ? 'text' : 'box'];
  const [top = 'box', end = 'text'] = live[id]?.edges || [];
  return !hook('live', item(id)) ? Array(2).fill(LOOKS[type] || type) : ['title' in data ? 'heading' : top, end];
 };
 const space = () => {
  let over = null;
  for (const one of state.blocks) {
   const li = item(one.id);
   if (!li) continue;
   const [top, end] = edges(one), white = over ? rhythm.under[over.end][top] / 2 : rhythm.first[top];
   li.style.setProperty('--top', white + 'px');
   over?.li.style.setProperty('--end', white + 'px');
   over = { li, end };
  }
  over?.li.style.removeProperty('--end');
 };
 const number = (li) => {
  const name = q(`template[data-ce-set="${li.dataset.type}"]`).dataset.ceLabel;
  hook('grip', li).setAttribute('aria-label', `${name}, blok ${place(li.dataset.id) + 1} van ${state.blocks.length}. Met de pijltjes omhoog en omlaag verplaats je het.`);
  hook('grip', li).title = name + ': sleep om te verplaatsen';
 };
 /* What the server says for the client Pascal looks at. The html is made and escaped there (berichten.deel). */
 const show = (li) => {
  const box = hook('live', li), about = live[li.dataset.id];
  if (!box) return;
  li.classList.toggle('is-waiting', !about);
  if (!about) return;
  const page = new DOMParser().parseFromString(about.html, 'text/html');
  box.replaceChildren(...page.body.childNodes);
  long(li, Math.max(0, ...all('.mb-figures dd', box).map((sum) => [...sum.textContent].length)), 4, 7);
  const nothing = hook('nothing', li);
  nothing.hidden = !about.note;
  nothing.textContent = about.note;
 };
 const draw = (one) => {
  const li = hook('shell').content.firstElementChild.cloneNode(true), view = q(`template[data-ce-view="${one.type}"]`);
  li.id = 'blok-' + one.id;
  li.dataset.id = one.id;
  li.dataset.type = one.type;
  li.dataset.looks = view.dataset.ceLook || '';
  q('.ce-view', li).append(view.content.cloneNode(true));
  for (const box of all('[data-ce-line],[data-ce-rich]', li)) typable(box, limits[one.type][box.dataset.ceLine || box.dataset.ceRich]);
  return li;
 };
 /* The page as the state has it: what is still there stays, so the caret and the pictures do too. */
 const drawAll = () => {
  for (const li of [...list.children]) if (block(li.dataset.id)?.type !== li.dataset.type) li.remove();
  state.blocks.forEach((one, at) => {
   const li = item(one.id) || draw(one);
   if (list.children[at] !== li) list.insertBefore(li, list.children[at] || null);
   fill(li);
   show(li);
  });
  dress();
  list.classList.toggle('is-bare', !state.blocks.length);
  hook('end-text').textContent = state.blocks.length ? 'Blok toevoegen' : 'Zet er een eerste blok in';
  head();
  wrongs();
 };
 const head = () => {
  for (const box of all('.ce-head [data-ce-line]')) { set(box, state.fields[box.dataset.ceLine] || ''); count(box); }
  for (const field of all('[data-ce-head]')) if (field !== document.activeElement) field.value = state.fields[field.dataset.ceHead] || '';
 };
 const count = (box) => {
  const sum = q(`[data-ce-count="${box.dataset.ceLine}"]`), ideal = Number(box.dataset.ceIdeal);
  const length = [...shown(read(box))].length;
  sum.textContent = length ? length + ' tekens' + (length > ideal ? ', liever onder ' + ideal : '') : '';
  sum.classList.toggle('is-over', length > ideal);
 };
 /* Open points, quietly. At the block that is worked on only what was there before Pascal began, never something about a word
    that is half typed; and a place to fill in already stands out in the text. */
 let known = '';
 // Neither has a letter that only greets to be told that it is still empty: the last step does.
 const plain = (problem) => problem.message.startsWith('Vul nog in: ') || (Boolean(problem.block) && problem.message === 'Je bericht heeft nog geen tekst.');
 const wrongAt = (id) => problems.find((problem) => problem.block === id && !plain(problem))?.message || '';
 const wrongs = () => {
  const loud = problems.filter((problem) => !plain(problem));
  for (const li of list.children) {
   const line = hook('wrong-text', li), about = wrongAt(li.dataset.id);
   line.hidden = !about || (li.dataset.id === chosen && about !== known);
   q('span', line).textContent = about;
  }
  const whole = hook('wrong-all'), about = loud.find((problem) => !problem.block && problem.field === 'blocks');
  whole.hidden = !about;
  q('span', whole).textContent = about?.message || '';
  hook('period')?.classList.toggle('is-wrong', loud.some((problem) => problem.field === 'period'));
  for (const box of all('[data-ce-wrong]', fields)) {
   const first = problems.find((problem) => problem.block === chosen && problem.field === box.dataset.ceWrong && problem.message !== 'Je bericht heeft nog geen tekst.');
   box.hidden = !first || justAdded.has(chosen) || box.closest('.cm-field').contains(document.activeElement);
   box.textContent = first?.message || '';
  }
 };

 /* ── 3 · Choosing a block, and its settings ── */
 let chosen = null;
 /* Blocks that were just added: nothing is said about what is missing until Pascal has been elsewhere. */
 const justAdded = new Set();
 const toolbox = hook('toolbox').content.firstElementChild.cloneNode(true);
 const choose = (id) => {
  if (chosen === id) return;
  if (chosen) { item(chosen)?.classList.remove('is-on'); justAdded.delete(chosen); }
  chosen = id;
  known = id ? wrongAt(id) : '';
  const li = id && item(id);
  if (li) { li.classList.add('is-on'); li.append(toolbox); tools(); } else toolbox.remove();
  settings();
  upwards();
  wrongs();
 };
 /* What just came in the column beside the letter, or in the sheet, begins at its first line. */
 const upwards = () => { for (const part of [side, sheet, hook('sheet', sheet)]) part.scrollTop = 0; };
 side.addEventListener('scroll', () => side.classList.toggle('is-rolled', side.scrollTop > 6), { passive: true });
 const tools = () => {
  const at = place(chosen);
  q('[data-ce-do=up]', toolbox).disabled = at <= 0;
  q('[data-ce-do=down]', toolbox).disabled = at === state.blocks.length - 1;
  q('[data-ce-do=copy]', toolbox).disabled = state.blocks.length >= Number(root.dataset.ceMax);
 };
 const settings = () => {
  const one = block(chosen);
  panel.hidden = !one;
  palette.classList.toggle('is-quiet', Boolean(one));
  if (!one) { fields.replaceChildren(); if (sheet.contains(panel)) sheet.close(); return; }
  const from = q(`template[data-ce-set="${one.type}"]`);
  hook('set-title').textContent = from.dataset.ceLabel;
  fields.replaceChildren(from.content.cloneNode(true));
  reflect();
 };
 /* The settings as the state has them. */
 const reflect = () => {
  const one = block(chosen);
  if (!one || !fields.hasChildNodes()) return;
  for (const field of all('[name]', fields)) {
   const value = field.name === 'show' ? one.show : one.data[field.name];
   if (field === document.activeElement && field.type !== 'radio') continue;
   if (field.type === 'radio') field.checked = field.value === value;
   else if (field.type === 'checkbox') field.checked = Boolean(value);
   else if (field.hasAttribute('data-ce-goalpick')) aim(field, value || '');
   else field.value = value ?? '';
  }
  for (const part of all('[data-ce-only]', fields)) part.hidden = ({ icon: iconless(one.data), price: !one.data.price })[part.dataset.ceOnly] ?? one.data.size !== part.dataset.ceOnly;
  const now = hook('sign-now', fields), chosenIcon = glyphs.get(one.data.icon);
  if (now) now.replaceChildren(...(chosenIcon ? [q('svg', chosenIcon).cloneNode(true), chosenIcon.title] : ['Geen']));
  const eyes = hook('who', fields);
  if (eyes) eyes.value = who;
 };
 /* The two fields of a link: a page or a way to reach Pascal, or an address that is typed. */
 const aim = (pick, target) => {
  const web = hook('goalweb', pick.closest('form'));
  const known = goals.has(target) && target !== 'web';
  const other = target !== '' && !known;
  pick.value = known ? target : other || !q('option[value=""]', pick) ? 'web' : '';
  web.hidden = pick.value !== 'web';
  web.value = other ? target.replace(/^(mailto|tel):/i, '') : '';
 };
 const address = (typed) => {
  const text = typed.trim();
  if (text === '' || /^[a-z][a-z0-9+.-]*:/i.test(text) || text.startsWith('{{')) return text;
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(text)) return 'mailto:' + text;
  if (/^\+?[\d\s()-]{8,20}$/.test(text)) return 'tel:' + text.replace(/[^\d+]/g, '');
  return 'https://' + text;
 };
 /* While a year is typed a browser gives 0002 and 0020 first. */
 const complete = (field) => field.value === '' || field.value >= field.min;
 fields.addEventListener('submit', (event) => event.preventDefault());
 const setting = (event) => {
  const one = block(chosen), field = event.target;
  if (!one || !(field instanceof Element)) return;
  if (field.hasAttribute('data-ce-who')) { who = field.value; look(); refresh = true; save(); return; }
  const done = event.type === 'change';
  if (field.hasAttribute('data-ce-goalpick') || field.hasAttribute('data-ce-goalweb')) {
   const pick = hook('goalpick', fields), web = hook('goalweb', fields);
   web.hidden = pick.value !== 'web';
   if (field === pick && pick.value === 'web') { web.value = ''; web.focus(); }
   one.data[pick.name] = pick.value === 'web' ? address(web.value) : pick.value;
  } else if (!field.name) return;
  else if (field.name === 'show') one.show = field.value;
  else if (field.type === 'checkbox') one.data[field.name] = field.checked;
  else if (field.type === 'number') { if (!done) return; one.data[field.name] = Math.min(Number(field.max), Math.max(Number(field.min), Math.round(Number(field.value)) || Number(field.min))); field.value = one.data[field.name]; }
  else if (field.name === 'offering') one.data.offering = Number(field.value) || null;
  else if (field.type === 'date') { if (!complete(field)) return; one.data[field.name] = field.value; }
  else one.data[field.name] = field.value;
  const li = item(one.id), asks = Boolean(hook('live', li));
  fill(li);
  if (/^(size|cover|tone|icon|price)$/.test(field.name)) reflect();
  if (field.name === 'show') dress();
  if (changed('kies-' + one.id + field.name, asks ? 250 : undefined) && asks) li.classList.add('is-waiting');
 };
 fields.addEventListener('input', setting);
 fields.addEventListener('change', setting);
 // What is wrong with a field is said once Pascal leaves it.
 fields.addEventListener('focusout', () => setTimeout(wrongs));

 /* ── 4 · Adding, moving, removing ── */
 const freshId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (number) => (number % 36).toString(36)).join('');
 let below = null;
 const main = (li) => hook('main', li) || q('[data-ce-cell]', li);
 const visible = (li) => {
  const box = li.getBoundingClientRect(), top = bar.getBoundingClientRect().bottom + 24, bottom = innerHeight - 130;
  if (box.top < top) scrollBy({ top: box.top - top, behavior: calm.matches ? 'auto' : 'smooth' });
  else if (box.bottom > bottom) scrollBy({ top: Math.min(box.top - top, box.bottom - bottom), behavior: calm.matches ? 'auto' : 'smooth' });
 };
 const arrive = (id, typing = true) => {
  const li = item(id), drop = q('.ce-drop:not([hidden]),.is-none>[data-ce-day]', li);
  choose(id);
  // A data block or a line has nothing to type first: no keyboard then on a phone.
  const box = typing && !drop && !hook('live', li) && main(li);
  if (box) caretAt(box); else (drop || hook('grip', li)).focus({ preventScroll: true });
  visible(li);
 };
 const add = (blocks, at) => {
  if (!blocks.length) return null;
  if (state.blocks.length + blocks.length > Number(root.dataset.ceMax)) { toast('Een bericht heeft hooguit ' + root.dataset.ceMax + ' blokken.'); return null; }
  const last = state.blocks.at(-1);
  const to = at ?? (below !== null && place(below) >= 0 ? place(below) + 1 : chosen ? place(chosen) + 1 : last?.type === 'signature' && blocks[0].type !== 'signature' ? state.blocks.length - 1 : state.blocks.length);
  const placed = blocks.map((one) => ({ ...structuredClone(one), id: freshId() }));
  for (const one of placed) {
   justAdded.add(one.id);
   for (const [key, value] of Object.entries(one.data)) if (key === 'rows' && !value.length) one.data.rows = one.type === 'grid' ? [emptyRow('grid'), emptyRow('grid')] : [emptyRow(one.type)];
  }
  state.blocks.splice(to, 0, ...placed);
  spot(null);
  drawAll();
  changed('erbij' + placed[0].id, placed.some((one) => hook('live', item(one.id))) ? 100 : undefined);
  return placed[0].id;
 };
 const emptyRow = (type) => { const row = make('row', type); return { ...(hook('tile', row) ? { icon: '' } : {}), ...Object.fromEntries(all('[data-ce-cell]', row).map((cell) => [cell.dataset.ceCell, ''])) }; };
 /* A row with only an icon says nothing: the server leaves it out as well. */
 const blankRow = ({ icon, ...words }) => !Object.values(words).join('').trim();
 const addType = (type, at) => add([{ type, show: 'all', data: structuredClone(fresh[type]) }], at);
 /* "Omslag": the title at the top gets a drawing, or a new title with one comes there. */
 const addCover = (key) => {
  const first = state.blocks[0], top = below === null && !wears(first);
  if (top && first?.type === 'heading' && first.data.size === 'title') { first.data.cover = key; fill(item(first.id)); changed('omslag' + Date.now()); return first.id; }
  return add([{ type: 'heading', show: 'all', data: { ...structuredClone(fresh.heading), size: 'title', cover: key } }], top ? 0 : undefined);
 };
 /* Where the next block comes: a line in the letter, and the choices beside it (or in a sheet) ask for one. */
 const spot = (id) => {
  below = id;
  for (const li of list.children) li.classList.toggle('is-spot', li.dataset.id === id);
 };
 const move = (id, to) => {
  const from = place(id);
  if (to < 0 || to >= state.blocks.length || to === from) return;
  const li = item(id), focus = document.activeElement, was = new Map(Array.from(list.children, (other) => [other, other.getBoundingClientRect().top]));
  const { anchorNode: node, anchorOffset: offset } = getSelection();
  state.blocks.splice(to, 0, ...state.blocks.splice(from, 1));
  list.insertBefore(li, list.children[to > from ? to + 1 : to] || null);
  if (li.contains(focus)) { focus.focus({ preventScroll: true }); if (focus === here && here.contains(node)) getSelection().collapse(node, offset); }
  for (const other of list.children) number(other);
  dress();
  if (chosen) tools();
  if (!calm.matches && li.animate) for (const [other, top] of was) {
   const shift = top - other.getBoundingClientRect().top;
   if (shift) other.animate([{ transform: `translateY(${shift}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.22,1,.36,1)' });
  }
  visible(li);
  say('Blok staat nu op plek ' + (to + 1) + ' van ' + state.blocks.length + '.');
  changed('plek' + id + Date.now());
 };
 const remove = (id, back = false) => {
  const at = place(id);
  state.blocks.splice(at, 1);
  delete live[id];
  choose(null);
  drawAll();
  const next = state.blocks[back ? Math.max(0, at - 1) : Math.min(at, state.blocks.length - 1)];
  if (next && back) arrive(next.id); else if (next) hook('grip', item(next.id)).focus({ preventScroll: true });
  say('Blok verwijderd. Met Ongedaan maken staat het er weer.');
  changed('weg' + id);
 };

 /* ── 5 · Undo ── Every change is one step; typing in one field is one step until there is a pause. */
 let past = [], future = [], now = JSON.stringify(state), kind = '', when = 0;
 const changed = (what, wait = 1100) => {
  const next = JSON.stringify(state);
  if (next === now) return false;
  if (what !== kind || Date.now() - when > 900) past.push(now);
  if (past.length > 200) past.shift();
  [now, kind, when, future] = [next, what, Date.now(), []];
  steps();
  keepHere();
  clearTimeout(timer);
  timer = setTimeout(save, wait);
  status('Nog niet bewaard');
  return true;
 };
 const steps = () => {
  q('[data-ce-do=undo]', bar).disabled = !past.length;
  q('[data-ce-do=redo]', bar).disabled = !future.length;
 };
 const travel = (from, to) => {
  if (!from.length) return;
  const before = new Map(state.blocks.map((one) => [one.id, JSON.stringify(one)]));
  to.push(now);
  now = from.pop();
  state = JSON.parse(now);
  kind = '';
  const other = state.blocks.find((one) => before.get(one.id) !== JSON.stringify(one));
  if (chosen && !block(chosen)) choose(null);
  const typing = document.activeElement?.matches(FORMS) ? document.activeElement : null, was = typing && read(typing);
  drawAll();
  if (typing?.isConnected) caretAt(typing);
  if (typing?.isConnected && was !== read(typing)) turned(typing, was);
  if (other) { choose(other.id); visible(item(other.id)); }
  reflect();
  if (chosen) tools();
  steps();
  keepHere();
  clearTimeout(timer);
  timer = setTimeout(save, 600);
  status('Nog niet bewaard');
 };

 /* The caret at the end of what an undo changed in this text. */
 const turned = (box, was) => {
  const text = read(box), most = Math.min(text.length, was.length);
  let head = 0, tail = 0;
  while (head < most && text[head] === was[head]) head++;
  while (tail < most - head && text.at(-1 - tail) === was.at(-1 - tail)) tail++;
  const at = text.length - tail;
  write(box, text.slice(0, at) + HERE + text.slice(at));
  if (read(box).replace(HERE, '') === text) land(box); else { write(box, text); caretAt(box); }
 };

 /* ── 6 · Saving ── One save at a time. What could not be saved stays on this device until it is; the key carries who is signed in,
    and signing out clears it (support.js). */
 const DRAFT = 'mp-draft:' + (q('#app', document)?.dataset.draftOwner || '') + ':cm:' + root.dataset.ceKey;
 const store = (() => { try { localStorage.getItem('x'); return localStorage; } catch { return null; } })();
 let revision = start.revision, sent = now, busy = null, timer = 0, copying = 0, refresh = false, tries = 0, halted = false;
 const dirty = () => now !== sent;
 const status = (text, loud = false) => { const line = hook('saved-at'); if (line.textContent !== text) line.textContent = text; line.classList.toggle('is-alert', loud); };
 const keepHere = () => { clearTimeout(copying); copying = setTimeout(() => { if (dirty()) try { store?.setItem(DRAFT, JSON.stringify({ at: Date.now(), revision, state })); } catch { /* full: the save still follows */ } }, 250); };
 const forget = () => { clearTimeout(copying); store?.removeItem(DRAFT); };
 const send = (url, options) => fetch(url, { credentials: 'same-origin', ...options, headers: { Accept: 'application/json', 'X-CSRF-TOKEN': root.dataset.ceToken, 'X-Requested-With': 'XMLHttpRequest', ...options.headers } });
 const json = (method, data, more = {}) => ({ method, body: JSON.stringify(data), headers: { 'Content-Type': 'application/json' }, ...more });
 const body = () => ({ ...state.fields, blocks: state.blocks, revision, als: who });
 const save = () => {
  clearTimeout(timer);
  if (busy) return busy.then(() => (dirty() && !halted ? save() : !dirty()));
  if (halted) return Promise.resolve(false);
  // Typed back to what was saved: nothing to send, and nothing left to keep on this device.
  if (!dirty() && !refresh) { forget(); status('Alles is bewaard'); return Promise.resolve(true); }
  const text = now;
  refresh = false;
  if (dirty()) status('Bezig met bewaren');
  busy = send(root.dataset.ceSave, json('PATCH', body())).then(async (answer) => {
   if (answer.status === 409) { conflict(await answer.json()); return false; }
   if (answer.status === 401 || answer.status === 419) { signedOut(); return false; }
   if (!answer.ok) throw new Error(String(answer.status));
   receive(await answer.json(), text);
   return true;
  }).catch(() => {
   tries += 1;
   status('Nog niet bewaard. Ik probeer het zo weer', true);
   timer = setTimeout(save, Math.min(60000, 4000 * 2 ** Math.min(tries - 1, 4)));
   return false;
  }).finally(() => { busy = null; });
  return busy;
 };
 const receive = (news, text) => {
  const fresher = text !== sent;
  revision = news.revision;
  sent = text;
  tries = 0;
  problems = news.problems;
  live = { ...news.live };
  for (const li of list.children) show(li);
  space();
  if (news.steps !== start.steps) hook('steps', document).innerHTML = start.steps = news.steps;
  if (news.title !== start.title) { start.title = news.title; const title = q('.heading h1', document); title.textContent = news.title; document.title = news.title + ' · Mijn Pascal'; }
  const period = hook('period');
  if (period) period.hidden = !news.period;
  wrongs();
  if (fresher) seen = false;
  if (dirty()) { timer = setTimeout(save, 400); return; }
  forget();
  status('Bewaard om ' + new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }));
 };
 const notice = (text, ways) => {
  const line = hook('notice');
  hook('notice-text').textContent = text;
  hook('notice-ways').replaceChildren(...ways.map(([label, act]) => {
   const button = document.createElement('button');
   button.type = 'button';
   button.className = 'text-link';
   button.textContent = label;
   button.addEventListener('click', () => { line.hidden = true; act(); });
   return button;
  }));
  line.hidden = false;
  line.scrollIntoView({ block: 'nearest' });
 };
 const conflict = (there) => {
  halted = true;
  status('Niet bewaard', true);
  const newest = ['Toon de nieuwste versie', () => { sent = now; forget(); location.reload(); }];
  if (!there.open) { notice('Dit bericht is ergens anders al ingepland of verstuurd. Wat je hier net typte, is niet bewaard.', [newest]); return; }
  notice('Dit bericht is intussen ergens anders gewijzigd. Wat je hier net typte, is nog niet bewaard.', [newest, ['Houd mijn versie', () => { halted = false; revision = there.revision; save(); }]]);
 };
 const signedOut = () => {
  halted = true;
  status('Niet bewaard', true);
  notice('Je bent uitgelogd. Je tekst staat nog op dit apparaat: na het inloggen zet je hem hier terug.', [['Log opnieuw in', () => { sent = now; location.reload(); }]]);
 };
 const trimmed = (some) => JSON.stringify({ ...some, blocks: some.blocks.map((one) => ({ ...one, data: { ...one.data, ...(one.data.rows ? { rows: one.data.rows.filter((row) => !blankRow(row)) } : {}) } })) }, (key, value) => (typeof value === 'string' ? value.trim() : value));
 const recover = () => {
  let left = null;
  try { left = JSON.parse(store?.getItem(DRAFT) || 'null'); } catch { left = null; }
  if (!left?.state?.blocks || trimmed(left.state) === trimmed(state)) { forget(); return; }
  const day = new Date(left.at), today = day.toDateString() === new Date().toDateString();
  notice('Van ' + (today ? '' : day.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' }) + ' ') + day.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }) + ' staan er nog wijzigingen op dit apparaat die niet bewaard zijn.', [
   ['Zet ze terug', () => { state = { fields: { ...state.fields, ...left.state.fields }, blocks: left.state.blocks.filter((one) => fresh[one.type]) }; choose(null); drawAll(); changed('terug', 100); }],
   ['Gooi ze weg', forget],
  ]);
 };
 /* What went wrong, at the block it is about; it goes when the block changes or something else is chosen. */
 const toast = (text, id = null) => {
  const line = id && item(id) ? hook('wrong-text', item(id)) : null;
  if (!line) { status(text, true); return; }
  line.hidden = false;
  q('span', line).textContent = text;
  say(text);
 };
 addEventListener('online', () => { if (dirty()) save(); });

 /* ── 7 · Typing ── */
 let here = null, range = null;
 const typing = (target) => target instanceof Element ? target.closest(FORMS) : target?.parentElement?.closest(FORMS);
 const home = (box) => {
  const li = box.closest('.ce-block');
  if (!li) return { data: state.fields, key: box.dataset.ceLine, id: null };
  const one = block(li.dataset.id);
  if (!box.dataset.ceCell) return { data: one.data, key: box.dataset.ceLine || box.dataset.ceRich, id: one.id };
  const row = box.closest('.ce-row');
  return { data: one.data.rows[Array.from(row.parentElement.children).indexOf(row)], key: box.dataset.ceCell, id: one.id, row };
 };
 const value = (box) => { const { data, key } = home(box); return data[key] || ''; };
 const put = (box, what) => {
  const { data, key, id } = home(box), text = read(box);
  box.classList.toggle('is-empty', !text.trim());
  if (!box.closest('.ce-block')) count(box);
  if (data[key] === text) return;
  data[key] = text;
  if (id && box.hasAttribute('data-ce-spare')) { reflect(); if (key === 'price') fill(item(id)); }
  if (id && box.dataset.ceLine === 'text') dress();
  if (box.dataset.ceCell === 'title' && block(id).type === 'grid') long(item(id), longest(block(id).data.rows), 13, 15);
  if (box.dataset.ceCell === 'value') long(item(id), Math.max(...block(id).data.rows.map((row) => [...row.value].length)), 4, 7);
  changed(what || 'typ-' + (id || '') + key + (box.dataset.ceCell ? place(id) : ''));
 };
 /* Enter makes a paragraph, and bold is a word of the page and no style. Firefox only listens once somebody is typing. */
 const separate = () => { try { document.execCommand('defaultParagraphSeparator', false, 'p'); document.execCommand('styleWithCSS', false, 'false'); } catch { /* upright() and read() know what comes instead */ } };
 root.addEventListener('focusin', (event) => {
  const box = typing(event.target);
  if (box) {
   here = box;
   separate();
   const li = box.closest('.ce-block');
   if (li) { spot(null); choose(li.dataset.id); } else choose(null);
  } else if (!bar.contains(event.target) && !pop.contains(event.target)) here = null;
  abilities();
 });
 /* Where the caret or the chosen words are, in the text that is worked on. */
 const remember = () => {
  const choice = getSelection();
  if (!here || !choice.rangeCount || !here.contains(choice.anchorNode)) return false;
  range = choice.getRangeAt(0).cloneRange();
  return true;
 };
 document.addEventListener('selectionchange', () => { if (remember()) abilities(); });
 const abilities = () => {
  const full = Boolean(here && rich(here));
  for (const name of ['bold', 'link', 'list']) q(`[data-ce-do=${name}]`, bar).disabled = !full;
  q('[data-ce-do=variable]', bar).disabled = !here;
  const at = full && range && here.contains(range.startContainer) ? (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement) : null;
  // In this text: the letter is a list itself, of blocks.
  for (const [name, tags] of [['bold', 'strong,b'], ['link', 'a'], ['list', 'ul,ol']]) q(`[data-ce-do=${name}]`, bar).setAttribute('aria-pressed', String(here?.contains(at?.closest(tags) || null) || false));
 };
 /* Back to where the caret was, after a button or a small window had the focus. */
 const resume = () => {
  if (!here?.isConnected) return false;
  const back = range;
  here.focus({ preventScroll: true });
  if (back && here.contains(back.startContainer)) { getSelection().removeAllRanges(); getSelection().addRange(back); }
  return true;
 };
 root.addEventListener('focusout', (event) => { if (event.target.hasAttribute?.('data-ce-spare') && !read(event.target)) event.target.hidden = true; });
 root.addEventListener('input', (event) => {
  const box = typing(event.target);
  if (hushed) return;
  if (!box) { const field = event.target.closest('[data-ce-head]'); if (field) { state.fields[field.dataset.ceHead] = field.value; changed('kop-' + field.dataset.ceHead); } return; }
  if (rich(box)) upright(box);
  const text = read(box);
  if (tooLong(box, text)) { write(box, value(box)); caretAt(box); return; }
  put(box);
  // "{{" asks which variable; it takes the place of what was typed.
  // "[[datum]]" is a place to fill in later, as soon as it is closed.
  if (event.data === ']' && /\[\[[^[\]\n]{1,300}\]\]$/.test(before(306))) { splice(box, ''); return; }
  if (event.data === '{' && before(2) === '{{') { const caret = getSelection().getRangeAt(0).getClientRects()[0]; openPop('variable', null, caret?.height ? caret : null); return; }
  // "- " at the start of a line begins a list.
  if (rich(box) && event.data === ' ') {
   const line = getSelection().anchorNode?.parentElement?.closest('p');
   if (line && line.textContent.replaceAll(GAP, '').replaceAll('\u00A0', ' ') === '- ') { line.textContent = ''; line.append(document.createElement('br')); getSelection().collapse(line, 0); points(box); }
  }
 });
 /* The last characters before the caret. */
 const before = (length) => { const { anchorNode: node, anchorOffset: at } = getSelection(); return node?.nodeType === 3 ? node.data.slice(0, at).replaceAll(GAP, '').slice(-length) : ''; };
 /* Every line of a text stands in a paragraph of its own. Firefox types bare words into a text that was emptied and makes a div of
    the next line; a list or a line break would not work there. The caret stays where it is. */
 const upright = (box) => {
  const loose = (node) => !/^(P|UL|OL)$/.test(node.nodeName), nodes = Array.from(box.childNodes);
  if (!nodes.some(loose)) return;
  const { anchorNode, anchorOffset } = getSelection(), next = anchorNode === box ? nodes[anchorOffset] : null;
  let line = null, caret = anchorNode;
  for (const node of nodes) {
   if (!loose(node)) { line = null; continue; }
   if (node.nodeName !== 'DIV') { if (!line) { line = document.createElement('p'); node.before(line); } line.append(node); continue; }
   line = null;
   const own = document.createElement('p');
   own.append(...node.childNodes);
   node.replaceWith(own);
   if (caret === node) caret = own;
  }
  if (caret === box) { const at = next?.isConnected ? next : null; if (at) getSelection().collapse(at.parentNode, Array.from(at.parentNode.childNodes).indexOf(at)); else getSelection().collapse(box.lastChild, box.lastChild.childNodes.length); }
  else if (box.contains(caret)) getSelection().collapse(caret, anchorOffset);
 };
 const beside = (box, back) => {
  const choice = getSelection();
  if (!choice.isCollapsed || !choice.rangeCount) return null;
  let node = choice.anchorNode, at = choice.anchorOffset;
  if (node.nodeType === 3) {
   const rest = back ? node.data.slice(0, at) : node.data.slice(at);
   if (rest.replaceAll(GAP, '')) return null;
   // Past the invisible character, or the first press would only take that away.
   if (rest) choice.collapse(node, back ? 0 : node.data.length);
   node = back ? node.previousSibling : node.nextSibling;
  } else node = node.childNodes[back ? at - 1 : at];
  while (node?.nodeType === 3 && !node.data.replaceAll(GAP, '')) node = back ? node.previousSibling : node.nextSibling;
  return node?.dataset?.sign ? node : null;
 };
 root.addEventListener('beforeinput', (event) => {
  const box = typing(event.target), type = event.inputType || '';
  if (!box) return;
  if (type === 'historyUndo' || type === 'historyRedo') { event.preventDefault(); if (type === 'historyUndo') travel(past, future); else travel(future, past); return; }
  if (type.startsWith('format') && !(type === 'formatBold' && rich(box))) { event.preventDefault(); return; }
  if (!rich(box) && /^insert(Paragraph|LineBreak)$/.test(type)) { event.preventDefault(); return; }
  if (type === 'insertParagraph') { const line = getSelection().anchorNode, entry = (line?.nodeType === 1 ? line : line?.parentElement)?.closest('li'); if (entry && box.contains(entry) && bare(entry)) { event.preventDefault(); leave(box, entry); } return; }
  if (/^delete(Content|Word|SoftLine|HardLine)(Backward|Forward)$/.test(type)) {
   const node = beside(box, type.endsWith('Backward'));
   if (node) { event.preventDefault(); untoken(box, node, ''); }
   return;
  }
  const picked = picking(box);
  if (picked && type === 'insertText' && event.data) { event.preventDefault(); untoken(box, picked, event.data); }
 });
 const bare = (line) => !q('[data-sign]', line) && !line.textContent.replaceAll(GAP, '').trim();
 /* Enter in an empty line of a list ends the list there; what came below goes on as a list of its own. */
 const leave = (box, entry) => {
  const before = entry.parentElement, after = before.cloneNode(false), line = document.createElement('p');
  while (entry.nextSibling) after.append(entry.nextSibling);
  line.append(document.createElement('br'));
  entry.remove();
  before.after(line);
  if (after.hasChildNodes()) line.after(after);
  if (!before.hasChildNodes()) before.remove();
  getSelection().collapse(line, 0);
  put(box, 'lijst' + Date.now());
 };
 /* The one sign that is selected, if that is all that is. */
 const picking = (box) => {
  const choice = getSelection();
  return choice.isCollapsed ? null : all('[data-sign]', box).find((node) => choice.containsNode(node) && choice.toString().replaceAll(GAP, '').trim() === node.textContent.trim()) || null;
 };
 const untoken = (box, node, text) => {
  const mark = document.createTextNode(text + HERE);
  node.replaceWith(mark);
  write(box, read(box));
  land(box);
  put(box, text ? undefined : 'teken' + Date.now());
 };
 root.addEventListener('keydown', (event) => {
  const box = typing(event.target), key = event.key.toLowerCase(), command = (event.metaKey || event.ctrlKey) && !event.altKey;
  const grip = event.target.closest?.('[data-ce-grip]');
  if (command && key === 'z') { event.preventDefault(); if (event.shiftKey) travel(future, past); else travel(past, future); return; }
  if (command && key === 'y') { event.preventDefault(); travel(future, past); return; }
  if (command && key === 's') { event.preventDefault(); save(); return; }
  // From the text to its buttons and back, without passing every block above it.
  if (event.altKey && key === 'f10' && here) { event.preventDefault(); q('.ce-tools-text button:not(:disabled)', bar)?.focus(); return; }
  if (key === 'escape' && here && bar.contains(event.target)) { resume(); return; }
  // After the plus under a block: no block after all.
  if (key === 'escape' && below !== null && item(below)) { const plus = hook('grip', item(below)); choose(below); spot(null); plus.focus({ preventScroll: true }); say('Er komt geen blok bij.'); return; }
  if (grip && /^(arrowup|arrowdown|delete|backspace)$/.test(key)) {
   const { id } = grip.closest('.ce-block').dataset;
   event.preventDefault();
   if (key.startsWith('arrow')) move(id, place(id) + (key === 'arrowup' ? -1 : 1)); else remove(id);
   return;
  }
  if (!box || event.isComposing) return;
  if (command && rich(box) && key === 'b') { event.preventDefault(); bold(); return; }
  if (command && rich(box) && key === 'k') { event.preventDefault(); event.stopPropagation(); openPop('link'); return; }
  if (command && /^[iu]$/.test(key)) { event.preventDefault(); return; }
  if (key === 'enter' && !rich(box)) { event.preventDefault(); enter(box); return; }
  if (key === 'backspace' && !read(box) && box.closest('.ce-block')) empty(event, box);
 });
 /* Enter in a line goes on where a reader would: the next line, the next row, the next block. */
 const enter = (box) => {
  const { id, row, data } = home(box);
  if (id === null) { const lines = all('.ce-head [data-ce-line]'); const next = lines[lines.indexOf(box) + 1]; if (next) caretAt(next); else if (state.blocks[0]) arrive(state.blocks[0].id); return; }
  const one = block(id);
  if (row) {
   const at = one.data.rows.indexOf(data), blank = blankRow(data), next = one.data.rows[at + 1];
   if (!blank && next && blankRow(next)) { caretAt(hook('cell', hook('rows', item(id)).children[at + 1])); return; }
   if (!blank && one.data.rows.length < limits[one.type].rows) { addRow(id, at + 1); return; }
   if (blank && one.data.rows.length > 1) { one.data.rows.splice(at, 1); fill(item(id)); changed('rij' + Date.now()); }
  } else {
   const boxes = all('[data-ce-line]:not([hidden]),[data-ce-rich]', item(id)), next = boxes[boxes.indexOf(box) + 1];
   if (next) { caretAt(next); return; }
   if (!/^(heading|button|card|date)$/.test(one.type)) return;
  }
  const after = state.blocks[place(id) + 1];
  if (after?.type === 'text') { choose(after.id); caretAt(main(item(after.id)), false); } else arrive(addType('text', place(id) + 1) || id);
 };
 const addRow = (id, at) => {
  const one = block(id);
  one.data.rows.splice(at, 0, emptyRow(one.type));
  fill(item(id));
  caretAt(hook('cell', hook('rows', item(id)).children[at]));
  changed('rij' + Date.now());
 };
 const empty = (event, box) => {
  const { id, row, data } = home(box), one = block(id);
  if (row) {
   if (!blankRow(data) || one.data.rows.length < 2) return;
   event.preventDefault();
   const at = one.data.rows.indexOf(data);
   one.data.rows.splice(at, 1);
   fill(item(id));
   caretAt(all('[data-ce-cell]', hook('rows', item(id)).children[Math.max(0, at - 1)])[0]);
   changed('rij' + Date.now());
  } else if (one.type === 'text' && state.blocks.length > 1 && !q('ul', box)) { event.preventDefault(); remove(id, place(id) > 0); }
 };
 /* What comes from elsewhere is read as text with bold, links and lists; the rest of its looks stay behind. */
 root.addEventListener('paste', (event) => {
  const box = typing(event.target);
  if (!box) return;
  event.preventDefault();
  const picture = Array.from(event.clipboardData.files).find((file) => file.type.startsWith('image/'));
  const html = event.clipboardData.getData('text/html'), plain = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').trim();
  if (picture && !plain) { upload(picture, null, box.closest('.ce-block')?.dataset.id); return; }
  if (!rich(box)) { if (plain) splice(box, plain.replace(/\s+/g, ' ')); return; }
  if (/^https?:\/\/\S+$/.test(plain)) {
   const target = plainly(plain);
   if (getSelection().isCollapsed) splice(box, `[${goalName(plain).replace(/[[\]]/g, '')}](${target})`, { apart: true }); else link(target);
   return;
  }
  let text = plain;
  if (html) {
   const page = new DOMParser().parseFromString(html, 'text/html').body;
   for (const node of all('a', page)) if (!/^(https?|mailto|tel):/i.test(node.getAttribute('href') || '')) node.replaceWith(...node.childNodes);
   for (const node of page.querySelectorAll('*')) for (const child of [...node.childNodes]) if (child.nodeType === 3) child.data = child.data.replace(/[\n\t ]+/g, ' ');
   page.setAttribute('data-ce-rich', '');
   text = read(page).split('\n').map((line) => line.trim()).join('\n') || plain;
  }
  if (!text) return;
  splice(box, text, { apart: /\n|\*\*|\]\(/.test(text), change: (whole) => {
   const [before, after] = whole.split(HERE);
   const open = before.slice(before.lastIndexOf('\n') + 1).trim(), rest = after.split('\n')[0].trim();
   if (open === '-') return before + text.replace(/^- /, '') + HERE + after;
   return before + (/^- /.test(text) && open ? '\n\n' : '') + text + HERE + (/(^|\n)- [^\n]*$/.test(text) && rest ? '\n\n' : '') + after;
  } });
 });
 const act = (name) => { if (!resume()) return; name(); abilities(); };
 const bold = () => { document.execCommand('bold'); put(here, 'vet' + Date.now()); abilities(); };
 const points = (box) => { hushed = true; document.execCommand('insertUnorderedList'); hushed = false; splice(box, ''); };

 /* ── 8 · Links, variables and icons ── A small window under the bar, or at the sign or the tile that was chosen. */
 let anchor = null, keyed = false;
 const openPop = (name, at = null, caret = null) => {
  remember();
  anchor = at;
  keyed = Boolean(at) && at === document.activeElement;
  pop.replaceChildren(make('popup', name));
  pop.setAttribute('aria-label', { link: 'Link', variable: 'Gegeven van de klant', fallback: 'Gegeven van de klant', spot: 'Een plek om later in te vullen', icon: 'Kies een icoon' }[name]);
  pop.hidden = false;
  const box = paper.getBoundingClientRect(), from = caret || (at || q(`[data-ce-do=${name}]`, bar) || bar).getBoundingClientRect();
  pop.style.top = from.bottom - box.top + 10 + 'px';
  pop.style.left = Math.max(12, Math.min(from.left - box.left - 12, box.width - pop.offsetWidth - 12)) + 'px';
  if (name === 'link') linking();
  if (name === 'fallback') {
   const [, key, back] = /^\{\{\s*([a-z_]+)\s*(?:\|(.*))?\}\}$/.exec(at.dataset.sign);
   hook('about', pop).textContent = names[key][0];
   hook('example', pop).textContent = 'Bijvoorbeeld: ' + names[key][1];
   q('input', pop).value = back || '';
  }
  if (name === 'icon') {
   for (const button of all('.ce-signs button', pop)) button.setAttribute('aria-pressed', String(button.dataset.ceGlyph === at.dataset.icon));
   hook('glyphless', pop).hidden = !at.dataset.icon;
  }
  // On a phone the keyboard would cover the list to choose from.
  (q('[data-ce-glyph][aria-pressed=true]', pop) || all(name === 'variable' && small.matches ? 'button' : 'input,select,button', pop).find((field) => field.offsetParent))?.focus({ preventScroll: true });
  // At a place low in the letter it would open below the edge of the window.
  const over = at ? pop.getBoundingClientRect().bottom - (innerHeight - 92) : 0;
  if (over > 0) scrollBy({ top: Math.min(over, at.getBoundingClientRect().top - bar.getBoundingClientRect().bottom - 12), behavior: calm.matches ? 'auto' : 'smooth' });
 };
 /* The icon that was chosen, for the row or the block its tile belongs to. */
 const decorate = (icon) => {
  const node = anchor, li = node.closest('.ce-block'), row = node.closest('.ce-row');
  (row ? home(hook('cell', row)).data : block(li.dataset.id).data).icon = icon;
  closePop();
  fill(li);
  if (node.hidden && (keyed || !here)) hook('grip', li).focus({ preventScroll: true });
  reflect();
  changed('icoon' + Date.now());
 };
 /* The variables that fit what is typed above them; the whole name with its brackets chooses it at once. */
 const find = (field) => {
  const typed = field.value.toLowerCase(), wanted = typed.replace(/[{}]/g, '').trim();
  const exact = /\}\}\s*$/.test(typed) && q(`[data-ce-name="${CSS.escape(wanted)}"]`, pop);
  if (exact) { exact.click(); return; }
  for (const group of all('.ce-vars:not(.ce-own)', pop)) {
   for (const li of all('li', group)) li.hidden = !(li.textContent + ' ' + q('button', li).dataset.ceName.replaceAll('_', ' ') + ' ' + q('button', li).dataset.ceName).toLowerCase().includes(wanted);
   group.hidden = !q('li:not([hidden])', group);
  }
  hook('found', pop).hidden = Boolean(q('.ce-vars:not([hidden],.ce-own)', pop));
 };
 /* What no client has on record: a place Pascal fills in himself. A name that was looked for in vain is already in it. */
 const later = () => {
  const box = pop.getBoundingClientRect(), wanted = hook('found', pop).hidden ? '' : hook('find', pop).value.replace(/[{}[\]]/g, '').trim();
  openPop('spot', null, { bottom: box.top - 10, left: box.left + 12 });
  q('input', pop).value = wanted;
 };
 pop.addEventListener('input', (event) => { if (event.target.hasAttribute('data-ce-find')) find(event.target); });
 const closePop = (back = true) => { if (pop.hidden) return; pop.hidden = true; pop.replaceChildren(); if (back && (keyed || !resume()) && anchor?.hasAttribute('data-ce-tile')) anchor.focus({ preventScroll: true }); };
 const linking = () => {
  const form = hook('linkform', pop), inside = range && here?.contains(range.startContainer) ? (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement).closest('a') : null;
  anchor = inside;
  aim(form.elements.goal, inside?.dataset.href || '');
  hook('linkwords', pop).hidden = Boolean(inside) || Boolean(range && !range.collapsed);
  q('[data-ce-do=unlink]', pop).hidden = !inside;
  if (inside) q('.primary', pop).textContent = 'Wijzig link';
 };
 const link = (target) => {
  const own = 'https://hier.invalid/';
  document.execCommand('createLink', false, own);
  for (const node of all('a', here)) if (node.getAttribute('href') === own) { node.dataset.href = target; node.removeAttribute('href'); node.title = goalName(target); }
  put(here, 'link' + Date.now());
 };
 pop.addEventListener('change', (event) => {
  if (!event.target.hasAttribute('data-ce-goalpick')) return;
  const web = hook('goalweb', pop);
  web.hidden = event.target.value !== 'web';
  if (!web.hidden) web.focus();
 });
 pop.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  if (form.hasAttribute('data-ce-spotform')) {
   const about = form.elements.spot.value.replace(/[[\]]/g, '').trim();
   if (!about) { form.elements.spot.focus(); return; }
   closePop();
   splice(here, '', { change: (text) => text.replace(/(\{\{)?\uE000/, () => '[[' + about + ']]' + HERE) });
   return;
  }
  if (form.hasAttribute('data-ce-fallback')) {
   const name = /^\{\{\s*([a-z_]+)/.exec(anchor.dataset.sign)[1], back = form.elements.back.value.replace(/[{}|]/g, '').trim(), node = anchor;
   closePop();
   untoken(node.closest(FORMS), node, '{{' + name + (back ? '|' + back : '') + '}}');
   return;
  }
  const target = form.elements.goal.value === 'web' ? plainly(address(form.elements.web.value)) : form.elements.goal.value;
  if (!target || target === 'https://') { const wrong = hook('popwrong', pop); wrong.hidden = false; wrong.textContent = 'Kies of typ waar de link heen gaat.'; form.elements.web.focus(); return; }
  const old = anchor, text = form.elements.words.value.replace(/[[\]]/g, '').trim() || goalName(target).replace(/[[\]]/g, '');
  closePop();
  if (old) { old.dataset.href = target; old.title = goalName(target); put(here, 'link' + Date.now()); }
  else if (range && !range.collapsed) link(target);
  else splice(here, `[${text}](${target})`, { apart: true });
 });
 document.addEventListener('pointerdown', (event) => { if (!pop.hidden && !pop.contains(event.target) && !bar.contains(event.target) && !event.target.closest?.('[data-ce-tile]')) closePop(false); });
 pop.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { event.stopPropagation(); closePop(); return; }
  const icons = all('.ce-signs button', pop), on = icons.indexOf(event.target);
  if (on >= 0 && /^Arrow/.test(event.key)) {
   const across = icons.filter((icon) => icon.offsetTop === icons[0].offsetTop).length;
   event.preventDefault();
   icons[on + { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -across, ArrowDown: across }[event.key]]?.focus();
   return;
  }
  const field = hook('find', pop);
  if (!field) return;
  const names = all('[data-ce-name],[data-ce-do=later]', pop).filter((name) => name.offsetParent), at = names.indexOf(event.target);
  if (event.key === 'Enter' && event.target === field) { event.preventDefault(); names[0]?.click(); }
  if (/^Arrow(Down|Up)$/.test(event.key)) { event.preventDefault(); (names[at + (event.key === 'ArrowDown' ? 1 : -1)] || (at <= 0 ? field : names[at])).focus(); }
 });

 /* The leaf of a calendar is a date field: it opens the calendar of the browser, and typing a day works too. */
 list.addEventListener('click', (event) => { if (event.target.hasAttribute('data-ce-day')) try { event.target.showPicker(); } catch { /* it has the caret, and the settings have the same field */ } });
 list.addEventListener('change', (event) => {
  const field = event.target;
  if (!field.hasAttribute('data-ce-day') || !complete(field)) return;
  const li = field.closest('.ce-block');
  block(li.dataset.id).data.day = field.value;
  fill(li);
  reflect();
  changed('dag' + li.dataset.id);
 });

 /* ── 9 · Images ── Made smaller here first: a photo of a phone is many times what a mail shows. */
 const file = hook('file');
 let goal = null;
 const shrink = async (picture) => {
  if (picture.size < 1500000 || !/^image\/(jpeg|png|webp)$/.test(picture.type) || !window.createImageBitmap) return picture;
  try {
   const bitmap = await createImageBitmap(picture), scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height)), canvas = document.createElement('canvas');
   canvas.width = Math.round(bitmap.width * scale);
   canvas.height = Math.round(bitmap.height * scale);
   canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
   const type = picture.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
   const made = await new Promise((done) => canvas.toBlob(done, type, 0.92));
   return made && made.size < picture.size ? new File([made], 'afbeelding', { type }) : picture;
  } catch { return picture; }
 };
 const upload = async (picture, id, after) => {
  const fits = /^image\/(jpeg|png|webp|gif)$/.test(picture.type);
  if (!fits && !id) { toast('Kies een JPG, PNG, WebP of GIF.', after); return; }
  const target = id || addType('image', after ? place(after) + 1 : undefined);
  if (!target) return;
  if (!fits) { toast('Kies een JPG, PNG, WebP of GIF.', target); return; }
  choose(target);
  item(target).classList.add('is-waiting');
  const form = new FormData();
  form.append('image', await shrink(picture), 'afbeelding');
  try {
   const answer = await send(root.dataset.ceImages, { method: 'POST', body: form });
   const news = await answer.json().catch(() => ({}));
   if (!answer.ok) throw new Error(news.errors?.image?.[0] || (answer.status === 413 ? 'Deze afbeelding is te groot.' : 'De afbeelding kon niet worden bewaard. Probeer het opnieuw.'));
   images[news.id] = news.url;
   const one = block(target);
   if (!one) return;
   one.data.image = news.id;
   fill(item(target));
   changed('beeld' + news.id);
   if (!one.data.alt) caretAt(q('[data-ce-line=alt]', item(target)));
  } catch (error) { toast(error instanceof TypeError ? 'Geen verbinding. Probeer het zo weer.' : error.message, target); } finally { item(target)?.classList.remove('is-waiting'); }
 };
 file.addEventListener('change', () => { if (file.files[0] && goal) upload(file.files[0], goal); file.value = ''; });
 const carries = (event) => Array.from(event.dataTransfer?.types || []).includes('Files');
 paper.addEventListener('dragover', (event) => { if (!carries(event)) return; event.preventDefault(); list.classList.add('is-over'); });
 paper.addEventListener('dragleave', (event) => { if (!paper.contains(event.relatedTarget)) list.classList.remove('is-over'); });
 paper.addEventListener('drop', (event) => {
  event.preventDefault();
  list.classList.remove('is-over');
  const picture = event.dataTransfer.files[0], li = event.target.closest?.('.ce-block');
  if (picture) upload(picture, li?.dataset.type === 'image' ? li.dataset.id : null, li?.dataset.id);
 });

 /* ── 10 · Dragging ── By the grip, with a finger or a mouse: a line shows where the block will stand. */
 list.addEventListener('pointerdown', (event) => {
  const grip = event.target.closest('[data-ce-grip]');
  if (!grip || event.button) return;
  const li = grip.closest('.ce-block'), id = li.dataset.id, from = event.clientY;
  let y = from, to = null, ghost = null, frame = 0;
  const aimAt = () => {
   const others = Array.from(list.children).filter((other) => other !== li);
   const next = others.findIndex((other) => { const box = other.getBoundingClientRect(); return y < box.top + box.height / 2; });
   to = next < 0 ? others.length : next;
   others.forEach((other, at) => { other.classList.toggle('is-before', at === to); other.classList.toggle('is-after', to === others.length && at === to - 1); });
   ghost.style.transform = `translateY(${y - from}px)`;
  };
  const roll = () => {
   const top = bar.getBoundingClientRect().bottom + 30, edge = y < top ? -1 : y > innerHeight - 110 ? 1 : 0;
   if (edge) { scrollBy(0, edge * 11); aimAt(); }
   frame = requestAnimationFrame(roll);
  };
  const follow = (moved) => {
   y = moved.clientY;
   if (!ghost) {
    if (Math.abs(y - from) < 6) return;
    ghost = document.createElement('div');
    ghost.className = 'ce-ghost';
    ghost.textContent = q(`template[data-ce-set="${li.dataset.type}"]`).dataset.ceLabel;
    ghost.style.top = from - 20 + 'px';
    ghost.style.left = li.getBoundingClientRect().left + 24 + 'px';
    document.body.append(ghost);
    li.classList.add('is-held');
    frame = requestAnimationFrame(roll);
   }
   aimAt();
  };
  const done = (ended) => {
   grip.removeEventListener('pointermove', follow);
   for (const name of ['pointerup', 'pointercancel']) grip.removeEventListener(name, done);
   document.removeEventListener('keydown', stop, true);
   cancelAnimationFrame(frame);
   if (!ghost) return;
   ghost.remove();
   li.classList.remove('is-held');
   for (const other of list.children) other.classList.remove('is-before', 'is-after');
   if (ended?.type === 'pointerup' && to !== null) { choose(id); move(id, to); }
  };
  const stop = (pressed) => { if (pressed.key === 'Escape') { pressed.preventDefault(); done(null); } };
  grip.setPointerCapture(event.pointerId);
  grip.addEventListener('pointermove', follow);
  for (const name of ['pointerup', 'pointercancel']) grip.addEventListener(name, done);
  document.addEventListener('keydown', stop, true);
 });

 /* ── 11 · Buttons, the preview, the sheet and leaving ── */
 const opened = (part, name) => {
  if (!small.matches) return false;
  hook('sheet-name', sheet).textContent = name;
  hook('sheet', sheet).append(part);
  part.hidden = false;
  if (!sheet.open) sheet.showModal();
  return true;
 };
 const inPlace = () => { if (sheet.contains(panel)) side.prepend(panel); if (sheet.contains(palette)) { side.append(palette); spot(null); } };
 sheet.addEventListener('close', inPlace);
 small.addEventListener('change', () => { if (sheet.open) sheet.close(); inPlace(); });
 const asking = (id) => {
  spot(id);
  if (id) choose(null);
  if (opened(palette, 'Blok toevoegen')) return;
  palette.classList.remove('is-quiet');
  palette.classList.add('is-asking');
  setTimeout(() => palette.classList.remove('is-asking'), 900);
  upwards();
  q('button[data-ce-type]', palette).focus({ preventScroll: true });
 };
 const fromPalette = (id) => { if (sheet.open) sheet.close(); if (id) arrive(id); };
 const keeping = document.getElementById('ce-block'), keepForm = q('[data-ce-keepform]', keeping);
 const doing = {
  bold: () => act(bold), list: () => act(() => points(here)), undo: () => travel(past, future), redo: () => travel(future, past),
  link: () => { if (pop.hidden) openPop('link'); else closePop(); }, variable: () => { if (pop.hidden) openPop('variable'); else closePop(); },
  later,
  unlink: () => { const old = anchor; closePop(); old.replaceWith(...old.childNodes); put(here, 'link' + Date.now()); },
  untoken: () => { const old = anchor; closePop(); untoken(old.closest(FORMS), old, ''); },
  up: () => move(chosen, place(chosen) - 1), down: () => move(chosen, place(chosen) + 1), remove: () => remove(chosen),
  copy: () => { const id = add([block(chosen)], place(chosen) + 1); if (id) { arrive(id, false); say('Kopie van het blok gemaakt.'); } },
  settings: () => opened(panel, hook('set-title').textContent), ready: () => { const li = item(chosen); if (sheet.open) sheet.close(); else { choose(null); hook('grip', li)?.focus({ preventScroll: true }); } },
  below: (button) => asking(button.closest('.ce-block').dataset.id), end: () => { choose(null); asking(null); },
  row: (button) => { const id = button.closest('.ce-block').dataset.id; addRow(id, block(id).data.rows.length); },
  rowup: (button) => { const { id, row, data } = home(hook('cell', button.closest('.ce-row'))), rows = block(id).data.rows, at = rows.indexOf(data); if (at > 0) { rows.splice(at - 1, 0, ...rows.splice(at, 1)); fill(item(id)); q('[data-ce-do=rowup]', row.parentElement.children[at - 1]).focus(); changed('rij' + Date.now()); } },
  rowgone: (button) => { const { id, data } = home(hook('cell', button.closest('.ce-row'))), rows = block(id).data.rows; if (rows.length > 1) rows.splice(rows.indexOf(data), 1); else rows[0] = emptyRow(block(id).type); fill(item(id)); changed('rij' + Date.now()); },
  image: (button) => { goal = button.closest('.ce-block')?.dataset.id || chosen; file.click(); },
  icon: (button) => { if (!pop.hidden && anchor === button) { closePop(); return; } choose(button.closest('.ce-block').dataset.id); openPop('icon', button); },
  keep: () => { hook('keepwrong', keeping).hidden = true; if (sheet.open) sheet.close(); keeping.showModal(); },
 };
 // The caret stays where it is while a button is used with a mouse or a finger. On a phone the bar with "Naar ontvangers" comes back
 // as soon as nobody types: it would slide over the plus before the finger is up.
 for (const part of [bar, toolbox, list]) part.addEventListener('pointerdown', (event) => { if (event.target.closest('button:not([data-ce-grip])')) event.preventDefault(); });
 const click = (event) => {
  const button = event.target.closest('button');
  if (button?.dataset.ceDo) { doing[button.dataset.ceDo](button); return; }
  if (button?.dataset.ceType) { fromPalette(addType(button.dataset.ceType)); return; }
  if (button?.dataset.ceCover) { fromPalette(addCover(button.dataset.ceCover)); return; }
  if (button?.dataset.ceKept) { fromPalette(saved[button.dataset.ceKept] ? add(saved[button.dataset.ceKept]) : null); return; }
  if (button?.dataset.ceForget) { drop(button); return; }
  if (button?.dataset.ceName) { const name = button.dataset.ceName; closePop(); splice(here, '', { change: (text) => text.replace(/(\{\{)?\uE000/, () => '{{' + name + '}}' + HERE) }); return; }
  if (button?.dataset.ceGlyph !== undefined) { decorate(button.dataset.ceGlyph); return; }
  if (button?.dataset.ceMode) { mode(button.dataset.ceMode); return; }
  const token = event.target.closest('[data-sign]');
  if (token) {
   here = token.closest(FORMS);
   here.focus({ preventScroll: true });
   const whole = document.createRange();
   whole.selectNode(token);
   getSelection().removeAllRanges();
   getSelection().addRange(whole);
   if (token.classList.contains('ce-chip')) openPop('fallback', token);
   return;
  }
  const li = event.target.closest('.ce-block');
  if (li && li.dataset.id !== chosen) { choose(li.dataset.id); if (button?.hasAttribute('data-ce-grip')) button.focus({ preventScroll: true }); }
  else if (!li && hook('stage').contains(event.target)) choose(null);
 };
 root.addEventListener('click', click);
 sheet.addEventListener('click', (event) => { if (event.target.closest('[data-ce-settings],[data-ce-add]')) click(event); });
 const drop = async (button) => {
  const answer = await send(button.dataset.ceForget, { method: 'DELETE' }).catch(() => null);
  if (!answer?.ok) { toast('Verwijderen lukte niet. Probeer het zo weer.'); return; }
  button.closest('li').remove();
  hook('saved', palette).hidden = !q('li', hook('saved', palette));
  say('Bewaard blok verwijderd.');
 };
 keepForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const wrong = hook('keepwrong', keeping), answer = await send(root.dataset.ceKeep, json('POST', { name: keepForm.elements.name.value, blocks: [block(chosen)] })).catch(() => null);
  const news = await answer?.json().catch(() => null);
  if (!answer?.ok) { wrong.hidden = false; wrong.textContent = Object.values(news?.errors || {})[0]?.[0] || 'Bewaren lukte niet. Probeer het zo weer.'; return; }
  saved[news.id] = news.blocks;
  const group = hook('saved', palette), entry = document.createElement('li');
  const use = document.createElement('button'), gone = document.createElement('button'), label = document.createElement('span');
  Object.assign(use, { type: 'button' }).dataset.ceKept = news.id;
  label.textContent = news.name;
  use.append(q(`[data-ce-type="${news.icon}"] svg`, palette).cloneNode(true), label);
  Object.assign(gone, { type: 'button', className: 'ce-forget' }).dataset.ceForget = root.dataset.ceKeep + '/' + news.id;
  gone.setAttribute('aria-label', 'Verwijder ' + news.name);
  gone.append(q('[data-close] svg', sheet).cloneNode(true));
  entry.append(use, gone);
  q('ul', group).append(entry);
  group.hidden = false;
  keepForm.reset();
  keepForm.dispatchEvent(new CustomEvent('mp:pristine'));
  keeping.close();
  status('Blok bewaard: je vindt het onder „Bewaard”');
 });
 /* Looking at it as somebody gets it. The frame loads again only when something changed since the last look. */
 const looking = hook('looking'), eyes = q('select[name=als]', looking), test = q('[data-ce-test]', looking);
 let seen = true;
 const look = () => { if (eyes) eyes.value = who; test.elements.als.value = who; seen = false; };
 const mode = async (name) => {
  const on = name === 'look';
  closePop(false);
  for (const button of all('[data-ce-mode]')) button.setAttribute('aria-pressed', String(button.dataset.ceMode === name));
  if (on) { choose(null); await save(); }
  for (const part of all('[data-ce-writing]')) part.hidden = on;
  side.classList.toggle('is-away', on);
  looking.hidden = !on;
  if (on && !seen) document.dispatchEvent(new CustomEvent('cm:saved'));
  seen = true;
  if (paper.getBoundingClientRect().top < 0) paper.scrollIntoView({ block: 'start' });
 };
 eyes?.addEventListener('change', () => { who = eyes.value; test.elements.als.value = who; refresh = true; save(); });
 /* Leaving with something that is not saved yet: first save, then go. */
 let going = false;
 document.addEventListener('click', (event) => {
  const away = event.target.closest?.('a[href]');
  if (going || !away || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || away.target || away.getAttribute('href').startsWith('#') || !dirty() || halted) return;
  event.preventDefault();
  Promise.race([save(), new Promise((done) => { setTimeout(done, 4000); })]).then(() => { location.href = away.href; });
 });
 document.addEventListener('submit', (event) => {
  const form = event.target;
  if (going || root.contains(form) && form !== test || form === keepForm || form.method !== 'post' || !dirty() || halted) return;
  event.preventDefault();
  event.stopPropagation();
  save().then(() => { going = true; form.requestSubmit(event.submitter && !event.submitter.disabled ? event.submitter : undefined); setTimeout(() => { going = false; }, 1500); });
 }, true);
 addEventListener('pagehide', () => { if (dirty() && !halted) send(root.dataset.ceSave, json('PATCH', body(), { keepalive: true })).catch(() => {}); });
 document.addEventListener('visibilitychange', () => { if (document.hidden && dirty()) save(); });
 // Safari may show the page as it was left; the server has a newer version by then.
 addEventListener('pageshow', (event) => { if (event.persisted) location.reload(); });

 separate();
 for (const box of all('.ce-head [data-ce-line]')) typable(box);
 const period = hook('period');
 if (period) period.hidden = !start.period;
 drawAll();
 root.hidden = false;
 steps();
 recover();
 if (location.hash === '#voorbeeld') mode('look');
 else if (/^#blok-[a-z0-9]+$/.test(location.hash) && item(location.hash.slice(6))) arrive(location.hash.slice(6), false);
})();
