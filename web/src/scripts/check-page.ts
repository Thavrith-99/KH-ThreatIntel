import './motion';
import brands from '../data/brands.json';
import indicators from '../data/generated/indicators.json';
import { checkFile } from '../lib/check';
import { checkMessage, type Checked } from '../lib/message';
import { paymentName } from '../lib/payment';
import { inspect, type Inside } from '../lib/inspect';
import { root } from '../lib/root';
import type { Indicator, Result } from '../lib/types';
import { checkStrings, type Lang } from '../i18n';
import { icons, type IconName } from '../lib/icons';

const MAX_FILE = 100 * 1024 * 1024;
const data = indicators as Indicator[];
const lang: Lang = document.documentElement.lang === 'en' ? 'en' : 'km';
const t = checkStrings[lang];
const prefix = root + (lang === 'en' ? '/en' : '');

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const output = $('result');
let latest = 0;

const defang = (text: string) => text.replace(/^http/i, 'hxxp').replace(/\./g, '[.]');

function el(tag: string, text: string, className = ''): HTMLElement {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

function icon(name: IconName): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', icons[name]);
  svg.append(path);
  return svg;
}

/** Moves the reader to the answer, below the fixed header. */
function reveal(): void {
  output.focus({ preventScroll: true });
  output.scrollIntoView({ block: 'start' });
}

function message(text: string, isError = false): void {
  const note = el('p', text, isError ? 'panel pad error' : 'panel pad');
  if (isError) note.prepend(icon('warning'));
  output.replaceChildren(note);
}

function part(title: string, ...content: Node[]): HTMLElement {
  const section = el('section', '');
  section.append(el('h3', title), ...content);
  return section;
}

function button(name: IconName, text: string, onClick: (label: HTMLElement) => void): HTMLElement {
  const node = el('button', '', 'button secondary') as HTMLButtonElement;
  node.type = 'button';
  const label = el('span', text);
  node.append(icon(name), label);
  node.addEventListener('click', () => onClick(label));
  return node;
}

interface Extra {
  inside?: Inside | undefined;
  hash?: string | null;
  /** The words of a message were checked, not a link. */
  isMessage?: boolean | undefined;
  /** Shows only the verdict until the reader opens it. */
  closed?: boolean;
}

/** `checked` is the untrusted link, message or file name, shown as plain text. */
function build(result: Result, checked: string, { inside, hash, isMessage, closed }: Extra = {}): HTMLElement {
  const card = el('article', '', `panel result ${result.level}`);
  const words = t.levels[result.level];
  const title = result.brand ? t.official(result.brand) : words.title;
  const short = checked.length > 200 ? `${checked.slice(0, 200)}...` : checked;
  const verdict = el(closed ? 'summary' : 'div', '', 'verdict');
  const heading = el('div', '');
  heading.append(el('h2', title));
  if (closed) heading.append(el('bdi', short, 'peek'));
  verdict.append(icon(words.icon), heading);
  let body = card;
  if (closed) {
    body = el('details', '', 'more');
    card.append(body);
  }
  body.append(verdict);
  if (result.match?.origin === 'sample') body.append(el('p', t.sample, 'sample'));
  if (result.match?.origin === 'public-research') body.append(el('p', t.research, 'sample'));

  const reasons = el('ul', '');
  for (const f of result.findings) {
    const item = el('li', t.reasons[f.reason]);
    if (f.detail) {
      const isAddress = f.reason === 'hiddenAddress' || f.reason === 'specialLetters';
      item.append(' ', el('bdi', isAddress ? defang(f.detail) : f.detail, 'value'));
    }
    reasons.append(item);
  }
  const steps = el('ol', '');
  const isApp = result.findings.some((f) => f.reason === 'appFile');
  const advice = isApp ? t.appSteps : isMessage && result.level !== 'careful' ? t.messageSteps : words.steps;
  for (const step of advice) steps.append(el('li', step));
  const item = el('p', `${t.item}: `, 'item');
  item.append(el('bdi', short, 'value'));
  body.append(part(t.next, steps), part(t.why, reasons, item));

  if (hash || inside?.kind === 'app') {
    const details = el('details', '', 'tech');
    const facts = el('dl', '');
    const add = (name: string, ...values: string[]) => {
      facts.append(el('dt', name), ...values.map((value) => el('dd', value)));
    };
    if (inside?.kind === 'app') {
      add(t.appId, inside.id.slice(0, 200));
      const names = inside.permissions.slice(0, 100).map((p) => p.replace('android.permission.', '').slice(0, 200));
      add(t.permissions, ...(names.length ? names : [t.noPermissions]));
    }
    if (hash) add('SHA-256', hash);
    details.append(el('summary', t.details), facts);
    body.append(details);
  }

  const actions = el('div', '', 'actions');
  if (result.match) {
    const link = el('a', t.readReport, 'button') as HTMLAnchorElement;
    link.href = `${prefix}/reports/${encodeURIComponent(result.match.report_id)}/`;
    actions.append(link);
  }
  actions.append(
    button('copy', t.copy, async (label) => {
      const why = [...reasons.children].map((li) => `- ${li.textContent}`);
      const lines = [`KH-ThreatIntel: ${title}`, '', `${t.next}:`, ...advice.map((s) => `- ${s}`), '', `${t.item}:`, short, '', `${t.why}:`, ...why];
      if (result.match?.origin === 'sample') lines.splice(1, 0, t.sample);
      if (hash) lines.push('', `SHA-256: ${hash}`);
      await navigator.clipboard.writeText(lines.join('\n'));
      label.textContent = t.copied;
    }),
    button('again', t.again, () => {
      clearAnswer();
      input.value = '';
      const tab = tabs.find((x) => x.getAttribute('aria-selected') === 'true')!;
      tab.focus();
      $('controls').scrollIntoView({ block: 'center' });
    }),
  );
  body.append(actions);
  return card;
}

const input = $<HTMLTextAreaElement>('link');

const problem = $('link-error');

/** Defangs every address inside a message, and keeps normal full stops. */
const defangMessage = (text: string) => text.replace(/http(?=s?:)/gi, 'hxxp').replace(/\.(?=[\p{L}\p{N}])/gu, '[.]');

function show(items: Checked[]): void {
  const shown = items.slice(0, 10);
  output.replaceChildren(
    ...shown.map(({ text, result, message: isMessage }, i) =>
      build(result, isMessage ? defangMessage(text) : defang(text), { isMessage, closed: i > 0 }),
    ),
  );
  const links = items.filter((item) => !item.message).length;
  if (items.length > 1) output.prepend(el('p', t.found(links, shown.length), 'panel pad'));
}

function clearProblem(): void {
  problem.hidden = true;
  input.removeAttribute('aria-invalid');
}

/** An old answer must never stand beside new text. */
function clearAnswer(): void {
  latest++;
  output.replaceChildren();
  clearProblem();
}
input.addEventListener('input', clearAnswer);

function checkInput(): void {
  clearAnswer();
  const items = checkMessage(input.value, data, brands);
  if (items.length) {
    show(items);
    reveal();
    return;
  }
  problem.lastElementChild!.textContent = input.value.trim() ? t.badInput : t.emptyInput;
  problem.hidden = false;
  input.setAttribute('aria-invalid', 'true');
  input.focus();
}

$<HTMLFormElement>('link-form').addEventListener('submit', (event) => {
  event.preventDefault();
  checkInput();
});

const paste = $('paste');
paste.hidden = !navigator.clipboard?.readText;
paste.addEventListener('click', async () => {
  try {
    input.value = (await navigator.clipboard.readText()).slice(0, input.maxLength);
    clearAnswer();
  } catch {
    // The user or the browser said no. They can still paste by hand.
  }
  input.focus();
});

for (const example of document.querySelectorAll<HTMLButtonElement>('[data-example]')) {
  example.addEventListener('click', () => {
    input.value = example.dataset['example']!;
    checkInput();
  });
}

async function runFile(file: File): Promise<void> {
  const turn = ++latest;
  message(t.working);
  try {
    const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    let hash: string | null = null;
    if (file.size <= MAX_FILE) {
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    }
    const inside = await inspect(file, file.name);
    if (turn === latest) {
      const result = checkFile(file.name, head, hash, data, inside);
      const empty = head.length === 0;
      if (empty) result.findings.push({ reason: 'emptyFile' });
      if (empty && result.level === 'grey') message(t.reasons.emptyFile, true);
      else output.replaceChildren(build(result, file.name, { inside, hash }));
    }
  } catch {
    if (turn === latest) message(t.fileError, true);
  }
  if (turn === latest) reveal();
}

async function runQr(file: File): Promise<void> {
  const turn = ++latest;
  message(t.working);
  let text: string | null = null;
  let failed = t.fileError;
  try {
    // Loaded only when needed, to keep the page small.
    const { readQr } = await import('../lib/qr');
    failed = t.notPicture;
    text = await readQr(file);
    failed = t.noQr;
  } catch {
    // The message in "failed" says which step went wrong.
  }
  if (turn !== latest) return;
  if (!text) message(failed, true);
  else {
    const name = paymentName(text);
    const items = checkMessage(text, data, brands);
    if (name !== undefined) {
      const finding = name ? { reason: 'payment' as const, detail: name.slice(0, 100) } : { reason: 'payment' as const };
      output.replaceChildren(build({ level: 'yellow', findings: [finding] }, t.qrFrom));
    } else if (items.length) {
      show(items);
    } else message(`${t.qrText} ${text.slice(0, 300)}`);
  }
  reveal();
}

// A file dropped anywhere is stopped here, so the browser never opens it.
const pickers: [drop: HTMLElement, input: HTMLInputElement, run: (file: File) => Promise<void>][] = [
  [$('drop'), $<HTMLInputElement>('file'), runFile],
  [$('qr-drop'), $<HTMLInputElement>('qr'), runQr],
];
for (const [, picker, run] of pickers) {
  picker.addEventListener('change', async () => {
    const file = picker.files?.[0];
    if (!file) return;
    await run(file);
    picker.value = '';
  });
}
document.addEventListener('dragover', (event) => {
  event.preventDefault();
  for (const [drop] of pickers) drop.classList.toggle('over', drop.contains(event.target as Node));
});
document.addEventListener('drop', (event) => {
  event.preventDefault();
  const file = event.dataTransfer?.files[0];
  for (const [drop, , run] of pickers) {
    drop.classList.remove('over');
    if (file && drop.contains(event.target as Node)) void run(file);
  }
});

const tabs = [$('tab-link'), $('tab-file'), $('tab-qr')];
function openTab(tab: HTMLElement): void {
  for (const other of tabs) {
    const on = other === tab;
    other.setAttribute('aria-selected', String(on));
    other.tabIndex = on ? 0 : -1;
    $(other.getAttribute('aria-controls')!).hidden = !on;
  }
  clearAnswer();
}
for (const [i, tab] of tabs.entries()) {
  tab.addEventListener('click', () => openTab(tab));
  tab.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const next = tabs[(i + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]!;
    openTab(next);
    next.focus();
  });
}

$('controls').hidden = false;
