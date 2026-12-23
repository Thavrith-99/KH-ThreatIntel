'use strict';
// Prototype only. All text goes in with textContent, never as HTML, because reports are untrusted.
const main = document.getElementById('main');
const tip = document.getElementById('tip');
const state = { period: 14, category: '', status: 'waiting', reviewCategory: '', sort: 'reports', search: '', open: null };

const defang = (text) => text.replace(/http(?=s?:)/gi, 'hxxp').replace(/\.(?=[\p{L}\p{N}])/gu, '[.]');
const shown = (item) => (item.kind === 'file' ? item.value : defang(item.value));
const dayName = (ago) => new Date(Date.parse(TODAY) - ago * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const oldest = (item) => Math.max(...item.days);
const newest = (item) => Math.min(...item.days);
const within = (item, from, to) => item.days.filter((d) => d >= from && d < to).length;
const ago = (d) => (d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`);

function el(tag, options = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(options)) {
    if (name === 'text') node.textContent = value;
    else if (name === 'on') for (const [event, run] of Object.entries(value)) node.addEventListener(event, run);
    else if (value !== undefined && value !== false) node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}
function svg(tag, options = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(options)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}
function select(label, value, choices, onChange) {
  const box = el('select', { on: { change: (e) => onChange(e.target.value) } }, ...choices.map(([v, t]) => el('option', { value: v, text: t, selected: String(v) === String(value) })));
  return el('label', { text: label }, box);
}
const categoryChoices = [['', 'All types'], ...Object.entries(CATEGORIES)];

function say(text) { document.getElementById('live').textContent = text; }
function showTip(target, text) {
  tip.textContent = text;
  tip.hidden = false;
  const at = target.getBoundingClientRect();
  tip.style.left = `${Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, at.left + at.width / 2 - tip.offsetWidth / 2))}px`;
  tip.style.top = `${Math.max(8, at.top - tip.offsetHeight - 6)}px`;
}
const hideTip = () => { tip.hidden = true; };

function dayChart(counts) {
  const wide = innerWidth > 700;
  const W = wide ? 720 : 360, H = 220, left = 28, bottom = 24, top = 10;
  const max = Math.max(4, Math.ceil(Math.max(...counts) / 4) * 4);
  const y = (n) => top + (H - top - bottom) * (1 - n / max);
  const step = (W - left) / counts.length;
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'group', 'aria-label': 'Reports per day' });
  for (let i = 0; i <= 4; i++) {
    const n = (max / 4) * i;
    chart.append(svg('line', { x1: left, x2: W, y1: y(n), y2: y(n), class: 'grid-line' }));
    const label = svg('text', { x: left - 6, y: y(n) + 4, 'text-anchor': 'end' });
    label.textContent = n;
    chart.append(label);
  }
  const every = Math.ceil(counts.length / (wide ? 8 : 4));
  counts.forEach((n, i) => {
    const day = counts.length - 1 - i;
    const width = Math.min(28, step - 2), x = left + i * step + (step - width) / 2, h = y(0) - y(n), r = Math.min(4, h);
    const text = `${dayName(day)}: ${plural(n, 'report')}`;
    const group = svg('g', { tabindex: 0, role: 'img', 'aria-label': text }, svg('rect', { x: left + i * step, y: top, width: step, height: H - top - bottom, class: 'hit' }));
    if (n) group.append(svg('path', { class: 'bar-mark', d: `M${x} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${width - 2 * r}q${r} 0 ${r} ${r}v${h - r}z` }));
    for (const event of ['mouseenter', 'focus']) group.addEventListener(event, () => showTip(group.lastChild, text));
    for (const event of ['mouseleave', 'blur']) group.addEventListener(event, hideTip);
    chart.append(group);
    if (day % every === 0) {
      const label = svg('text', { x: left + i * step + step / 2, y: H - 6, 'text-anchor': i === counts.length - 1 ? 'end' : 'middle' });
      if (i === counts.length - 1) label.setAttribute('x', W);
      label.textContent = dayName(day);
      chart.append(label);
    }
  });
  return chart;
}

function openReview(changes) {
  Object.assign(state, { status: 'waiting', reviewCategory: '', search: '', open: null }, changes);
  if (location.hash === '#review') draw(); else location.hash = '#review';
}

function overview() {
  const items = ITEMS.filter((i) => !state.category || i.category === state.category);
  const P = state.period;
  const counts = Array.from({ length: P }, (_, i) => items.reduce((sum, item) => sum + within(item, P - 1 - i, P - i), 0));
  const total = counts.reduce((a, b) => a + b, 0);
  const before = items.reduce((sum, item) => sum + within(item, P, 2 * P), 0);
  const waiting = items.filter((i) => i.status === 'waiting');
  const longest = waiting.length ? Math.max(...waiting.map(oldest)) : 0;
  const strong = waiting.filter((i) => i.signs.length >= 2 && i.days.length >= 5).sort((a, b) => b.days.length - a.days.length);
  const c = state.category;
  // Older data ends at 30 days, so the longest period has nothing to compare with.
  const change = P === 30 ? 'In the last 30 days' : `In the last ${P} days. It was ${before} in the ${P} days before`;

  const types = Object.entries(CATEGORIES).map(([key, name]) => [key, name, ITEMS.filter((i) => i.category === key).reduce((s, i) => s + within(i, 0, P), 0)]).sort((a, b) => b[2] - a[2]);
  const most = Math.max(1, ...types.map((t) => t[2]));
  const rising = items.map((item) => ({ item, now: within(item, 0, 3), was: within(item, 3, 6) })).filter((r) => r.now >= 3 && r.now > r.was).sort((a, b) => b.now - b.was - (a.now - a.was));

  return [
    el('div', { class: 'brief' },
      el('h1', {}, ...(waiting.length ? [`${plural(waiting.length, 'item')} ${waiting.length === 1 ? 'waits' : 'wait'} for you. `, ...(strong.length ? [el('mark', { text: `Start with ${strong.length === 1 ? 'this one' : `these ${strong.length}`}.` })] : [])] : ['Nothing waits for you.'])),
      el('p', { text: waiting.length ? `${strong.length ? 'Marked items have 5 or more reports and 2 or more signs of a scam. ' : ''}The longest wait is ${plural(longest, 'day')}, and the goal is 3.` : 'New reports appear here.' })),
    strong.length ? el('ul', { class: 'panel list first' }, ...strong.map((item) => el('li', {}, el('button', { type: 'button', class: 'row', on: { click: () => openReview({ open: item.id }) } },
      el('span', { class: 'big' }, String(item.days.length), el('small', { text: 'reports' })),
      el('span', {}, el('span', { class: 'value', text: shown(item) }), el('span', { class: 'meta' }, el('span', { text: CATEGORIES[item.category] }), el('span', { text: item.signs.join(', ') }), el('span', { class: oldest(item) > 3 ? 'late' : '', text: `waiting ${plural(oldest(item), 'day')}` }))),
      el('span', { class: 'go', text: 'Review' }))))) : null,
    el('div', { class: 'head sub' },
      el('div', {}, el('h2', { text: `${plural(total, 'report')} received` }), el('p', { class: 'muted', text: `${change}. Sample data up to ${dayName(0)} 2026.` })),
      el('div', { class: 'filters' },
        select('Period', P, [[7, 'Last 7 days'], [14, 'Last 14 days'], [30, 'Last 30 days']], (v) => { state.period = Number(v); draw(); }),
        select('Type', c, categoryChoices, (v) => { state.category = v; draw(); }))),
    el('div', { class: 'grid two' },
      el('section', { class: 'panel pad' }, el('h2', { text: 'Reports per day' }), dayChart(counts),
        el('details', {}, el('summary', { text: 'Show as a table' }), el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col', text: 'Day' }), el('th', { scope: 'col', text: 'Reports' }))), el('tbody', {}, ...counts.map((n, i) => el('tr', {}, el('td', { text: dayName(P - 1 - i) }), el('td', { text: n })))))))),
      el('section', { class: 'panel pad' }, el('h2', { text: 'Reports by type' }), el('p', { class: 'muted', text: 'Choose a type to review its reports' }),
        el('ul', { class: 'hbars' }, ...types.map(([key, name, n]) => el('li', {}, el('button', { type: 'button', on: { click: () => openReview({ reviewCategory: key, status: '' }) } }, el('span', { text: name }), svg('svg', { 'aria-hidden': 'true' }, svg('rect', { width: `${(n / most) * 100}%`, height: 12, rx: 4 })), el('b', { text: n })))))),
      el('section', { class: 'panel' }, el('div', { class: 'pad' }, el('h2', { text: 'Rising now' }), el('p', { class: 'muted', text: 'More reports in the last 3 days than in the 3 days before' })),
        rising.length ? el('ul', { class: 'list' }, ...rising.slice(0, 5).map(({ item, now, was }) => el('li', {}, el('button', { type: 'button', class: 'row', on: { click: () => openReview({ status: '', open: item.id }) } }, el('span', { class: 'value', text: shown(item) }), el('span', { class: 'meta' }, el('span', { text: `${plural(now, 'report')}, was ${was}` }), el('span', { text: CATEGORIES[item.category] }), el('span', { text: STATUS[item.status] })))))) : el('p', { class: 'pad muted', text: 'Nothing is rising.' })),
      el('section', { class: 'panel pad' }, el('h2', { text: 'Decisions so far' }), el('table', {}, el('tbody', {}, ...Object.entries(STATUS).map(([key, name]) => el('tr', {}, el('th', { scope: 'row', text: name }), el('td', { text: items.filter((i) => i.status === key).length }))))))),
  ];
}

function review() {
  const sorts = { reports: (a, b) => b.days.length - a.days.length, oldest: (a, b) => oldest(b) - oldest(a), newest: (a, b) => newest(a) - newest(b) };
  const words = state.search.toLowerCase().replace(/hxxp/g, 'http').replace(/\[\.\]/g, '.');
  const found = ITEMS.filter((i) => (!state.status || i.status === state.status) && (!state.reviewCategory || i.category === state.reviewCategory) && (!words || `${i.id} ${i.value}`.toLowerCase().includes(words))).sort(sorts[state.sort]);
  const item = found.find((i) => i.id === state.open) ?? (innerWidth >= 960 ? found[0] : undefined);
  const search = el('input', { type: 'search', id: 'search', value: state.search, on: { change: (e) => { state.search = e.target.value; draw(); } } });
  return [
    el('div', { class: 'head' }, el('div', {}, el('h1', { text: 'Review' }), el('p', { class: 'muted', text: 'The same item reported many times is shown once.' })),
      el('div', { class: 'filters' },
        select('Status', state.status, [['', 'All'], ...Object.entries(STATUS)], (v) => { state.status = v; draw(); }),
        select('Type', state.reviewCategory, categoryChoices, (v) => { state.reviewCategory = v; draw(); }),
        select('Order', state.sort, [['reports', 'Most reported'], ['oldest', 'Longest wait'], ['newest', 'Newest']], (v) => { state.sort = v; draw(); }),
        el('label', { text: 'Search' }, search))),
    el('div', { class: 'grid review' },
      el('section', { class: 'panel', 'aria-label': `${plural(found.length, 'item')}` },
        found.length ? el('ul', { class: 'list' }, ...found.map((i) => el('li', {}, el('button', { type: 'button', class: 'row', 'data-id': i.id, 'aria-current': i === item ? 'true' : undefined, on: { click: () => { state.open = i.id; draw(); document.getElementById('detail')?.focus(); } } },
          el('span', { class: 'value', text: shown(i) }),
          el('span', { class: 'meta' }, el('span', { text: plural(i.days.length, 'report') }), el('span', { text: CATEGORIES[i.category] }), el('span', { text: `last ${ago(newest(i))}` }), el('span', { class: 'tag', text: STATUS[i.status] })))))) : el('p', { class: 'pad', text: 'No items match. Change the filters above.' })),
      item ? detail(item) : null),
  ];
}

function detail(item) {
  const note = el('textarea', { rows: 3, id: 'note' });
  const confidence = el('select', { id: 'confidence' }, ...['Choose', 'Low', 'Medium', 'High'].map((t) => el('option', { value: t === 'Choose' ? '' : t, text: t })));
  const problem = el('p', { class: 'error', role: 'alert' });
  function decide(status, what) {
    if (!note.value.trim()) { problem.textContent = 'Write why first. The reason goes into the activity log.'; note.focus(); return; }
    if (status === 'approved' && !confidence.value) { problem.textContent = 'Choose how sure you are before you approve.'; confidence.focus(); return; }
    item.status = status;
    LOG.unshift({ when: `${TODAY} (now)`, who: 'Owner', what, item: item.id, note: note.value.trim() + (status === 'approved' ? `. ${confidence.value} confidence` : '') });
    state.open = null;
    draw();
    say(`${item.id}: ${STATUS[status]}`);
    main.focus();
  }
  const act = (text, status, what, extra = '') => el('button', { type: 'button', class: `button ${extra}`, text, on: { click: () => decide(status, what) } });
  const fact = (name, value) => el('div', {}, el('dt', { text: name }), el('dd', { text: value }));
  const history = LOG.filter((l) => l.item === item.id);
  return el('section', { class: 'panel detail', id: 'detail', tabindex: -1, 'aria-label': `Details of ${item.id}` },
    el('div', { class: 'pad stack' }, el('h2', { text: `${item.id}: ${KINDS[item.kind]}` }), el('p', { class: 'value', text: shown(item) }), el('p', { class: 'muted', text: 'Shown as text only. The server never opens it.' })),
    el('div', { class: 'pad' }, el('dl', { class: 'facts' }, fact('Status', STATUS[item.status]), fact('Type', CATEGORIES[item.category]), fact('Reports', String(item.days.length)), fact('First and last', `${dayName(oldest(item))} to ${dayName(newest(item))}`), fact('Came from', item.channel), fact('Language', item.language))),
    el('div', { class: 'pad stack' }, el('h3', { text: 'What the checker found' }), item.signs.length ? el('ul', { class: 'plain' }, ...item.signs.map((s) => el('li', { text: s }))) : el('p', { text: 'No common signs. Look carefully, because this may be a real website.' })),
    el('div', { class: 'pad stack' }, el('h3', { text: 'Your decision' }),
      el('label', { text: 'Why, and what evidence did you see?' }, note), el('label', { text: 'How sure are you? (needed to approve)' }, confidence), problem,
      el('div', { class: 'buttons' }, act('Approve', 'approved', 'Approved', 'main'), act('Needs evidence', 'evidence', 'Asked for evidence'), act('Reject', 'rejected', 'Rejected'), item.status !== 'waiting' ? act('Send back to waiting', 'waiting', 'Sent back to waiting') : null),
      el('p', { class: 'muted', text: 'Approve does not publish. It adds the item to a draft list. You check that list and publish it yourself.' })),
    history.length ? el('div', { class: 'pad stack' }, el('h3', { text: 'History' }), el('ul', { class: 'plain' }, ...history.map((l) => el('li', { text: `${l.when}, ${l.who}: ${l.what}. ${l.note}` })))) : null);
}

function activity() {
  return [
    el('div', { class: 'head' }, el('div', {}, el('h1', { text: 'Activity log' }), el('p', { class: 'muted', text: 'Every decision, who made it and why. Nobody can edit or delete it.' }))),
    el('div', { class: 'panel scroll', tabindex: 0, role: 'region', 'aria-label': 'Activity log' }, el('table', {}, el('thead', {}, el('tr', {}, ...['When', 'Who', 'What', 'Item', 'Why'].map((t) => el('th', { scope: 'col', text: t })))), el('tbody', {}, ...LOG.map((l) => el('tr', {}, ...[l.when, l.who, l.what, l.item, l.note].map((t) => el('td', { text: t }))))))),
  ];
}

const looksPrivate = (text) => /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(text) || (text.replace(/[\u17e0-\u17e9]/g, (d) => d.charCodeAt(0) - 0x17e0).match(/\d(?:[ .-]?\d){5,}/g) ?? []).some((n) => /[1-9]/.test(n));

function form() {
  const text = el('textarea', { rows: 4, id: 'text', maxlength: 2000 });
  const type = el('select', {}, ...Object.entries(CATEGORIES).map(([v, t]) => el('option', { value: v, text: t })));
  const channel = el('select', {}, ...CHANNELS.map((t) => el('option', { text: t })));
  const agree = el('input', { type: 'checkbox', id: 'agree', style: undefined });
  const problem = el('p', { class: 'error', role: 'alert' });
  const send = () => {
    const value = text.value.trim();
    problem.textContent = !value ? 'Paste the link or message first.' : looksPrivate(value) ? 'Please remove phone numbers, account numbers, codes and email addresses first.' : !agree.checked ? 'Tick the box to agree before you send.' : '';
    if (problem.textContent) return;
    const same = ITEMS.find((i) => i.value.toLowerCase() === value.toLowerCase());
    const link = /^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(value);
    if (same) same.days.push(0);
    else ITEMS.push({ id: `R-${1043 + ITEMS.length - 12}`, kind: /^(https:\/\/)?t\.me\//i.test(value) ? 'telegram' : link ? 'link' : 'message', category: type.value, value, channel: channel.value, language: /[\u1780-\u17ff]/.test(value) ? 'Khmer' : 'English', status: 'waiting', signs: ['Prototype: the real checker is not connected'], days: [0] });
    draw();
    document.getElementById('sent').hidden = false;
    say('Report added to the review list.');
  };
  return [
    el('div', { class: 'head' }, el('div', {}, el('h1', { text: 'User form' }), el('p', { class: 'muted', text: 'What people would see on the website. Try it: your report appears in Review.' }))),
    el('div', { class: 'grid two' },
      el('section', { class: 'panel pad stack' }, el('h2', { text: 'Send us a scam' }), el('p', { id: 'sent', class: 'note', hidden: true, text: 'Thank you. A person will review it. We may not publish it, and we cannot reply.' }),
        el('label', { text: 'The link, Telegram name or message' }, text), el('label', { text: 'What kind of scam is it?' }, type), el('label', { text: 'Where did you get it?' }, channel),
        el('div', { class: 'agree' }, agree, el('label', { for: 'agree', text: 'I removed names and phone numbers. I agree that KH-ThreatIntel stores this text.' })), problem,
        el('button', { type: 'button', class: 'button main', text: 'Send report', on: { click: send } })),
      el('section', { class: 'panel pad stack' }, el('h2', { text: 'We store' }), el('ul', { class: 'plain' }, ...['The text of the report', 'Type, source app and language', 'The day it was sent', 'What our checker found'].map((t) => el('li', { text: t }))),
        el('h2', { text: 'We do not keep' }), el('ul', { class: 'plain' }, ...['Names, phone numbers or email addresses. We ask people to remove them, and delete any we find', 'IP addresses with a report', 'Files. People send only a file name', 'What people check on the Check page'].map((t) => el('li', { text: t }))))),
  ];
}

const VIEWS = { overview, review, activity, form };
function draw() {
  hideTip();
  const name = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'overview';
  main.replaceChildren(...VIEWS[name]().filter(Boolean));
  document.getElementById('nav-count').textContent = ITEMS.filter((i) => i.status === 'waiting').length;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.getAttribute('href') === `#${name}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}
addEventListener('hashchange', () => { draw(); scrollTo(0, 0); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width && document.activeElement?.tagName !== 'TEXTAREA') { width = innerWidth; draw(); } });
draw();
