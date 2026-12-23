import type { Indicator } from '../lib/types';
import { check, type Found } from './checker';
import type { Category, Day, Item, Kind, SourceApp, Status } from './types';

// Small helpers. Reports and names come from strangers, so text only ever goes in as text, never as HTML.
export function $(id: string): HTMLElement {
  const node = document.getElementById(id);
  if (!node) throw new Error(`The page has no part called ${id}`);
  return node;
}
export const CATEGORIES: Record<Category, string> = { bank: 'Fake bank', job: 'Fake job', money: 'Asks for money', account: 'Account theft', file: 'Harmful file or app', other: 'Other' };
export const KINDS: Record<Kind, string> = { link: 'Link', message: 'Message', file: 'File', telegram: 'Telegram name' };
export const APPS: Record<SourceApp, string> = { telegram: 'Telegram', sms: 'SMS', facebook: 'Facebook', email: 'Email', other: 'Other' };
export const STATUS: Record<Status, string> = { waiting: 'Waiting', evidence: 'Needs evidence', approved: 'Approved', rejected: 'Rejected' };

// The checker of the website, in this browser. The answer helps you, but the decision is yours.
let listed: Indicator[] | undefined;
export async function checkAll(items: Item[]): Promise<Map<number, Found[]>> {
  const list = (listed ??= await api<Indicator[]>('indicators'));
  return new Map(items.map((i) => [i.id, check(i.kind, i.value, list)]));
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const dayName = (day: string) => new Date(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const timeName = (time: string) => new Date(time).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
export const say = (text = '') => { $('message').textContent = text; };
export const tell = (text: string) => { $('live').textContent = text; };

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** The caller says which type the API sends. The server tests check that this is true. */
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/v1/${path}`, body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => { throw new Error('The server does not answer. Is it running?'); });
  const data: unknown = await response.json().catch(() => ({}));
  if (response.ok) return data as T;
  const detail = data && typeof data === 'object' && 'detail' in data ? data.detail : undefined;
  const text = response.status >= 500 && response.status !== 503 ? 'The server has a problem. Try again.'
    : typeof detail === 'string' ? detail : 'Something in the form is not right.';
  throw new ApiError(text, response.status);
}

type Child = Node | string | null | undefined;
interface Options {
  text?: string | number;
  on?: { [E in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[E]) => void };
  [attribute: string]: unknown;
}
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, options: Options = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  const { text, on, ...attributes } = options;
  if (text !== undefined) node.textContent = String(text);
  for (const [event, run] of Object.entries(on ?? {})) node.addEventListener(event, run as EventListener);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== false) node.setAttribute(name, value === true ? '' : String(value));
  }
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}
export function svg<K extends keyof SVGElementTagNameMap>(tag: K, options: Record<string, string | number> = {}, ...children: Node[]): SVGElementTagNameMap[K] {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(options)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
}
export function select<T extends string | number>(label: string, value: T, choices: [T, string][], onChange: (value: T) => void) {
  const box: HTMLSelectElement = el('select', { on: { change: () => { const chosen = choices[box.selectedIndex]; if (chosen) onChange(chosen[0]); } } },
    ...choices.map(([v, t]) => el('option', { value: v, text: t, selected: v === value })));
  return el('label', { text: label }, box);
}
export const table = (label: string, heads: string[], rows: Child[][]) => el('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': label },
  el('table', {}, el('thead', {}, el('tr', {}, ...heads.map((t) => el('th', { scope: 'col', text: t })))),
    el('tbody', {}, ...rows.map((cells) => el('tr', {}, ...cells.map((c) => el('td', {}, c)))))));

const tip = $('tip');
export const hideTip = () => { tip.hidden = true; };
function showTip(target: Element, text: string) {
  tip.textContent = text;
  tip.hidden = false;
  const at = target.getBoundingClientRect();
  tip.style.left = `${Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, at.left + at.width / 2 - tip.offsetWidth / 2))}px`;
  tip.style.top = `${Math.max(8, at.top - tip.offsetHeight - 6)}px`;
}

export function dayChart(days: Day[]) {
  const wide = innerWidth > 700;
  const W = wide ? 720 : 360, H = 220, left = 28, bottom = 24, top = 10;
  const max = Math.max(4, Math.ceil(Math.max(...days.map((d) => d.reports)) / 4) * 4);
  const y = (n: number) => top + (H - top - bottom) * (1 - n / max);
  const step = (W - left) / days.length;
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'group', 'aria-label': 'Reports per day' });
  const write = (x: number, at: number, anchor: string, text: string) => {
    const label = svg('text', { x, y: at, 'text-anchor': anchor });
    label.textContent = text;
    chart.append(label);
  };
  for (let i = 0; i <= 4; i++) {
    const n = (max / 4) * i;
    chart.append(svg('line', { x1: left, x2: W, y1: y(n), y2: y(n), class: 'grid-line' }));
    write(left - 6, y(n) + 4, 'end', String(n));
  }
  const every = Math.ceil(days.length / (wide ? 8 : 4));
  days.forEach(({ day, reports: n }, i) => {
    const width = Math.min(28, step - 2), x = left + i * step + (step - width) / 2, h = y(0) - y(n), r = Math.min(4, h);
    const text = `${dayName(day)}: ${plural(n, 'report')}`;
    const group = svg('g', { tabindex: 0, role: 'img', 'aria-label': text }, svg('rect', { x: left + i * step, y: top, width: step, height: H - top - bottom, class: 'hit' }));
    if (n) group.append(svg('path', { class: 'bar-mark', d: `M${x} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${width - 2 * r}q${r} 0 ${r} ${r}v${h - r}z` }));
    for (const event of ['mouseenter', 'focus']) group.addEventListener(event, () => showTip(group.lastElementChild ?? group, text));
    for (const event of ['mouseleave', 'blur']) group.addEventListener(event, hideTip);
    chart.append(group);
    const last = i === days.length - 1;
    if ((days.length - 1 - i) % every === 0) write(last ? W : left + i * step + step / 2, H - 6, last ? 'end' : 'middle', dayName(day));
  });
  return chart;
}
