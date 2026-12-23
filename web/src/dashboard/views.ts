import type { Found } from './checker';
import type { AccountEvent, Category, Confidence, Decision, ItemDetail, ItemPage, Me, Overview, SetupCode, Status, TeamMember } from './types';
import { $, APPS, CATEGORIES, KINDS, STATUS, api, checkAll, dayChart, dayName, el, plural, select, svg, table, tell, timeName } from './ui';

const PAGE = 50;
interface Filters {
  status: Status | '';
  category: Category | '';
  search: string;
  open: number | null;
  shown: number;
}
const fresh: Filters = { status: 'waiting', category: '', search: '', open: null, shown: PAGE };
const state: Filters & { days: number; order: 'reports' | 'oldest' | 'newest' } = { days: 14, order: 'reports', ...fresh };
const drafts = new Map<number, { reason: string; confidence: Confidence | '' }>(); // What you typed for each item, so a login in the middle does not lose it.
let newCode: { name: string; value: string } | null = null;
const MANY = 5;

const entries = <K extends string>(names: Record<K, string>) => Object.entries(names) as [K, string][];
const ago = (n: number) => (n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`);
const daysSince = (day: string, today: string) => Math.round((Date.parse(today) - Date.parse(day)) / 864e5);
const warning = (found: Found[] | undefined) => {
  const worst = found?.[0];
  return worst && ['red', 'high', 'yellow'].includes(worst.level) ? span(worst.title, 'tag') : null;
};
const span = (text: string, name?: string) => el('span', { text, class: name });

interface Page {
  draw: () => Promise<void>;
  run: (action: () => unknown) => Promise<void>;
}
type Nodes = (Node | null)[];

export function makeViews({ draw, run }: Page) {
  const set = (changes: Partial<typeof state>) => {
    Object.assign(state, changes);
    return draw();
  };
  const openReview = (changes: Partial<Filters>) => {
    Object.assign(state, fresh, changes);
    if (location.hash === '#review') void draw(); else location.hash = '#review';
  };
  const act = (text: string, action: () => unknown, extra = '') => el('button', { type: 'button', class: `button ${extra}`, text, on: { click: () => run(action) } });

  async function overview(): Promise<Nodes> {
    const [data, top] = await Promise.all([api<Overview>(`overview?days=${state.days}`), api<ItemPage>(`items?status=waiting&limit=${MANY}`)]);
    const waiting = data.by_status.waiting ?? 0;
    const first = top.items.filter((i) => i.reports >= MANY);
    const found = await checkAll(first);
    const counts = new Map(data.by_category.map((c) => [c.category, c.reports]));
    const types = entries(CATEGORIES).map(([key, name]) => ({ key, name, n: counts.get(key) ?? 0 })).sort((a, b) => b.n - a.n);
    const most = Math.max(1, ...types.map((t) => t.n));
    const late = data.longest_wait > 3;
    return [
      el('div', { class: 'brief' },
        el('h1', {}, waiting ? `${plural(waiting, 'item')} ${waiting === 1 ? 'waits' : 'wait'} for you. ` : 'Nothing waits for you.',
          first.length ? el('mark', { text: `Start with ${first.length === 1 ? 'this one' : `these ${first.length}`}.` }) : null),
        el('p', { text: waiting ? `The longest wait is ${plural(data.longest_wait, 'day')}, and the goal is 3.${late ? ' Some items are late.' : ''}` : 'New reports appear here.' })),
      first.length ? el('ul', { class: 'panel list first' }, ...first.map((i) => el('li', {}, el('button', { type: 'button', class: 'row', on: { click: () => openReview({ open: i.id }) } },
        el('span', { class: 'big' }, String(i.reports), el('small', { text: 'reports' })),
        el('span', {}, span(i.value, 'value'), el('span', { class: 'meta' }, span(CATEGORIES[i.category]), warning(found.get(i.id)), span(`waiting ${plural(i.waiting_days, 'day')}`, i.waiting_days > 3 ? 'late' : ''))),
        span('Review', 'go'))))) : null,
      el('div', { class: 'head sub' },
        el('div', {}, el('h2', { text: `${plural(data.reports, 'report')} received` }), el('p', { class: 'muted', text: `In the last ${state.days} days. It was ${data.reports_before} in the ${state.days} days before.` })),
        el('div', { class: 'filters' }, select('Period', state.days, [[7, 'Last 7 days'], [14, 'Last 14 days'], [30, 'Last 30 days']], (v) => set({ days: v })))),
      el('div', { class: 'grid two' },
        el('section', { class: 'panel pad' }, el('h2', { text: 'Reports per day' }), dayChart(data.per_day),
          el('details', {}, el('summary', { text: 'Show as a table' }), table('Reports per day', ['Day', 'Reports'], data.per_day.map((d) => [dayName(d.day), String(d.reports)])))),
        el('section', { class: 'panel pad' }, el('h2', { text: 'Reports by type' }), el('p', { class: 'muted', text: 'Choose a type to see its items' }),
          el('ul', { class: 'hbars' }, ...types.map(({ key, name, n }) => el('li', {}, el('button', { type: 'button', on: { click: () => openReview({ category: key, status: '' }) } },
            span(name), svg('svg', { 'aria-hidden': 'true' }, svg('rect', { width: `${(n / most) * 100}%`, height: 12, rx: 4 })), el('b', { text: n })))))),
        el('section', { class: 'panel' }, el('div', { class: 'pad' }, el('h2', { text: 'Rising now' }), el('p', { class: 'muted', text: '3 or more reports in the last 3 days, and more than in the 3 days before' })),
          data.rising.length ? el('ul', { class: 'list' }, ...data.rising.map((i) => el('li', {}, el('button', { type: 'button', class: 'row', on: { click: () => openReview({ status: '', open: i.id }) } },
            span(i.value, 'value'), el('span', { class: 'meta' }, span(`${plural(i.now, 'report')}, was ${i.was}`), span(STATUS[i.status])))))) : el('p', { class: 'pad muted', text: 'Nothing is rising.' })),
        el('section', { class: 'panel pad' }, el('h2', { text: 'All items by status' }), el('table', {}, el('tbody', {}, ...entries(STATUS).map(([key, name]) => el('tr', {}, el('th', { scope: 'row', text: name }), el('td', { text: data.by_status[key] ?? 0 }))))))),
    ];
  }

  async function review(): Promise<Nodes> {
    const query = new URLSearchParams({ order: state.order, search: state.search });
    if (state.status) query.set('status', state.status);
    if (state.category) query.set('category', state.category);
    const pages = await Promise.all(Array.from({ length: state.shown / PAGE }, (_, n) => api<ItemPage>(`items?${query}&limit=${PAGE}&offset=${n * PAGE}`)));
    const { total, today } = pages[0] ?? { total: 0, today: '' };
    const items = pages.flatMap((p) => p.items);
    const open = state.open ?? (innerWidth >= 960 ? items[0]?.id : null);
    // An item opened from the overview may be further down the list, so it is loaded by its number.
    const item = open ? await api<ItemDetail>(`items/${open}`) : null;
    const found = await checkAll(item ? [...items, item] : items);
    const search: HTMLInputElement = el('input', { type: 'search', id: 'search', maxlength: 200, value: state.search, on: { change: () => set({ search: search.value.trim(), open: null, shown: PAGE }) } });
    return [
      el('div', { class: 'head' }, el('div', {}, el('h1', { text: 'Review' }), el('p', { class: 'muted', text: `${plural(total, 'item')}. The same item reported many times is shown once.` })),
        el('div', { class: 'filters' },
          select('Status', state.status, [['', 'All'], ...entries(STATUS)], (v) => set({ status: v, open: null, shown: PAGE })),
          select('Type', state.category, [['', 'All types'], ...entries(CATEGORIES)], (v) => set({ category: v, open: null, shown: PAGE })),
          select('Order', state.order, [['reports', 'Most reported'], ['oldest', 'Longest wait'], ['newest', 'Newest']], (v) => set({ order: v, open: null, shown: PAGE })),
          el('label', { text: 'Search' }, search))),
      el('div', { class: 'grid review' },
        el('section', { class: 'panel', 'aria-label': 'Items' },
          items.length ? el('ul', { class: 'list' }, ...items.map((i) => el('li', {}, el('button', { type: 'button', class: 'row', 'aria-current': i.id === open ? 'true' : undefined, on: { click: async () => { await set({ open: i.id }); document.getElementById('detail')?.focus(); } } },
            span(i.value, 'value'), el('span', { class: 'meta' }, span(plural(i.reports, 'report')), span(CATEGORIES[i.category]), span(`last ${ago(daysSince(i.last_day, today))}`), warning(found.get(i.id)), span(STATUS[i.status], 'tag'))))))
            : el('p', { class: 'pad', text: 'No items match. Change the filters above.' }),
          total > items.length ? el('div', { class: 'pad' }, act(`Show more (${total - items.length} left)`, () => set({ shown: state.shown + PAGE }))) : null),
        item ? detail(item, found.get(item.id) ?? []) : null),
    ];
  }

  function detail(item: ItemDetail, found: Found[]) {
    const draft = drafts.get(item.id) ?? { reason: '', confidence: '' };
    drafts.set(item.id, draft);
    const note: HTMLTextAreaElement = el('textarea', { rows: 3, maxlength: 2000, on: { input: () => { draft.reason = note.value; } } });
    note.value = draft.reason;
    const confidence: HTMLSelectElement = el('select', { on: { input: () => { draft.confidence = confidence.value as Confidence | ''; } } }, ...[['', 'Choose'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']].map(([v, t]) => el('option', { value: v ?? '', text: t ?? '' })));
    confidence.value = draft.confidence;
    const problem = el('p', { class: 'error', role: 'alert' });
    const decide = (text: string, action: Status, extra?: string) => act(text, async () => {
      const reason = note.value.trim();
      const stop = (words: string, box: HTMLElement) => { problem.textContent = words; box.focus(); };
      if (reason.length < 3) return stop('Write why first. The reason goes into the activity log.', note);
      if (action === 'approved' && !confidence.value) return stop('Choose how sure you are before you approve.', confidence);
      await api(`items/${item.id}/decisions`, { action, reason, confidence: action === 'approved' ? confidence.value : null });
      drafts.delete(item.id);
      state.open = null;
      await draw();
      tell(`Item ${item.id}: ${STATUS[action]}`);
      $('main').focus();
    }, extra);
    const fact = (name: string, value: string) => el('div', {}, el('dt', { text: name }), el('dd', { text: value }));
    return el('section', { class: 'panel detail', id: 'detail', tabindex: -1, 'aria-label': `Item ${item.id}` },
      el('div', { class: 'pad stack' }, el('h2', { text: `Item ${item.id}: ${KINDS[item.kind]}` }), el('p', { class: 'value long', text: item.value }), el('p', { class: 'muted', text: 'Shown as text only. The server never opens it.' })),
      el('div', { class: 'pad' }, el('dl', { class: 'facts' }, fact('Status', STATUS[item.status]), fact('Type', CATEGORIES[item.category]), fact('Reports', String(item.reports)), fact('First and last', `${dayName(item.first_day)} to ${dayName(item.last_day)}`), fact('Mostly from', APPS[item.source_app]), fact('Language', item.language === 'km' ? 'Khmer' : 'English'))),
      el('div', { class: 'pad stack' }, el('h3', { text: 'What the checker found' }),
        ...(found.length ? found.slice(0, 5).flatMap((f) => [
          el('p', {}, el('strong', { text: f.title }), f.about && f.about !== item.value ? `: ${f.about}` : null),
          el('ul', { class: 'plain' }, ...f.reasons.map((r) => el('li', { text: r }))),
        ]) : [el('p', { text: 'No common signs of a scam. This does not mean it is safe.' })]),
        found.length > 5 ? el('p', { text: `And ${found.length - 5} more links.` }) : null,
        el('p', { class: 'muted', text: 'This is the checker of the website. It can be wrong, so look yourself too.' })),
      el('div', { class: 'pad stack' }, el('h3', { text: 'Your decision' }),
        el('label', { text: 'Why, and what evidence did you see?' }, note), el('label', { text: 'How sure are you? (needed to approve)' }, confidence), problem,
        el('div', { class: 'buttons' }, decide('Approve', 'approved', 'main'), decide('Needs evidence', 'evidence'), decide('Reject', 'rejected'), item.status !== 'waiting' ? decide('Send back to waiting', 'waiting') : null),
        el('p', { class: 'muted', text: 'Approve does not publish anything. It only changes the status here.' })),
      item.history.length ? el('div', { class: 'pad stack' }, el('h3', { text: 'History' }), el('ul', { class: 'plain' }, ...item.history.map((h) => el('li', { text: `${timeName(h.decided_at)}, ${h.reviewer}: ${what(h)}. ${h.reason}` })))) : null);
  }
  const what = (d: Decision) => STATUS[d.action] + (d.confidence ? `, ${d.confidence} confidence` : '');

  async function activity(): Promise<Nodes> {
    const rows = (list: Decision[]) => list.map((d) => [timeName(d.decided_at), d.reviewer, what(d), `Item ${d.item_id}`, d.reason]);
    const log = await api<Decision[]>(`decisions?limit=${PAGE}`);
    const box = el('div', { class: 'panel' }, table('Activity log', ['When', 'Who', 'What', 'Item', 'Why'], rows(log)));
    let last = log.at(-1)?.id;
    const more = act('Show older', async () => {
      const older = await api<Decision[]>(`decisions?limit=${PAGE}&before=${last}`);
      last = older.at(-1)?.id;
      box.querySelector('tbody')?.append(...rows(older).map((r) => el('tr', {}, ...r.map((t) => el('td', { text: t })))));
      more.hidden = older.length < PAGE;
    });
    more.hidden = log.length < PAGE;
    return [
      el('div', { class: 'head' }, el('div', {}, el('h1', { text: 'Activity log' }), el('p', { class: 'muted', text: 'Every decision, who made it and why. Nobody can edit or delete it here.' }))),
      log.length ? box : el('p', { class: 'panel pad', text: 'No decisions yet.' }), more,
    ];
  }

  const EVENTS: Record<AccountEvent['event'], string> = {
    login: 'logged in', logout: 'logged out', passkey_added: 'added a passkey', code_made: 'got a setup code on the server',
    added: 'was added', reset: 'was reset', turned_off: 'was turned off', turned_on: 'was turned on',
  };
  async function people(me: Me): Promise<Nodes> {
    const [team, log] = await Promise.all([api<TeamMember[]>('reviewers'), api<AccountEvent[]>('account-log')]);
    const name = el('input', { required: true, maxlength: 80, autocomplete: 'off', id: 'name' });
    const role = el('select', { id: 'role' }, el('option', { value: 'reviewer', text: 'Reviewer: can read and decide' }), el('option', { value: 'owner', text: 'Owner: can also manage people' }));
    const code = newCode ? el('div', { class: 'note', id: 'newcode' }, el('p', {}, 'Setup code for ', el('strong', { text: newCode.name }), '. It works once, for 24 hours, and is shown only now:'), el('p', {}, el('code', { text: newCode.value }))) : null;
    const show = async (who: string, value: string) => { newCode = { name: who, value }; await draw(); document.getElementById('newcode')?.scrollIntoView({ block: 'nearest' }); };
    newCode = null;
    const actions = (p: TeamMember) => (p.id === me.id ? 'This is you' : el('span', { class: 'buttons' },
      p.active ? act(`Reset ${p.name}`, async () => show(p.name, (await api<SetupCode>(`reviewers/${p.id}/reset`, {})).setup_code)) : null,
      act(`Turn ${p.active ? 'off' : 'on'} ${p.name}`, async () => { await api(`reviewers/${p.id}/active`, { active: !p.active }); await draw(); })));
    return [
      el('div', { class: 'head' }, el('div', {}, el('h1', { text: 'People' }), el('p', { class: 'muted', text: 'Reset is for a lost device. It removes the passkeys of that person and gives a new code.' }))),
      code,
      el('div', { class: 'panel' }, table('People', ['Name', 'Role', 'Passkeys', 'Status', 'Actions'], team.map((p) => [p.name, p.role === 'owner' ? 'Owner' : 'Reviewer', String(p.passkeys), p.active ? 'Active' : 'Turned off', actions(p)]))),
      el('div', { class: 'grid two gap' },
        el('section', { class: 'panel pad' }, el('h2', { text: 'Account log' }), log.length ? el('ul', { class: 'plain' }, ...log.map((l) => el('li', { text: `${timeName(l.at)}: ${l.name} ${EVENTS[l.event]}${l.by && l.by !== l.name ? ` by ${l.by}` : ''}` }))) : el('p', { text: 'Nothing yet.' })),
        el('section', { class: 'panel pad' }, el('h2', { text: 'Add a person' }),
          el('form', { id: 'add', class: 'stack', on: { submit: (e) => { e.preventDefault(); void run(async () => { const who = name.value.trim(); await show(who, (await api<SetupCode>('reviewers', { name: who, role: role.value })).setup_code); }); } } },
            el('label', { text: 'Name' }, name), el('label', { text: 'Role' }, role), el('button', { class: 'button', text: 'Add this person' })))),
    ];
  }

  return { overview, review, activity, people };
}
