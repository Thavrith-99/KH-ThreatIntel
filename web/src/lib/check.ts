import type { Inside, Power } from './inspect';
import type { Finding, Indicator, Reason, Result } from './types';

export const MAX_INPUT = 2048;

export interface Brand {
  /** Long names, found even inside a longer word. */
  names: string[];
  /** Short names, matched only as a whole word: "aba" but not "alibaba". */
  words?: string[];
  /** Name shown in the "official address" result. */
  label: string;
  /** Anyone can publish pages or accounts on the site, so the result says so. */
  anyone?: boolean;
  /** Real domains of the brand that mostly carry other people's files or accounts. */
  notOfficial?: string[];
  domains: string[];
  /** Real websites, and normal words that start in the same way. */
  ignore?: string[];
}

const DOCUMENT = 'pdf|docx?|xlsx?|pptx?|txt|csv|jpe?g|png|gif|mp4|mp3';
const PROGRAM =
  'exe|scr|com|bat|cmd|pif|vbs|vbe|js|jse|wsf|hta|ps1|msi|msix|lnk|jar|apk|apks|apkm|xapk|dll|cpl|reg|sh|docm|xlsm|pptm';
const DOUBLE = new RegExp(`\\.(${DOCUMENT})[\\s_]*\\.(${PROGRAM})$`, 'i');
const RISKY = new RegExp(`\\.(${PROGRAM})$`, 'i');
// Endings that are never a website name. "com" and "sh" are left out because websites use them.
const FILE_NAME = /^[^/:?#@]+\.(exe|scr|bat|cmd|pif|vbs|vbe|jse|wsf|hta|ps1|msi|lnk|apk|apks|apkm|xapk|jar|x?html?|shtml|mhtml?|svg)[\s.]*$/i;
// These open in the browser and can show a false login page.
const WEB_FILE = /\.(x?html?|shtml|mhtml?|svg)$/i;
const ARCHIVE = /\.(zip|rar|7z|iso|img|cab|gz|tar)$/i;
// Control, zero-width and text-direction characters.
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/;
const HIDDEN_ALL = new RegExp(HIDDEN.source, 'g');
const SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'is.gd', 'v.gd', 'cutt.ly', 'rebrand.ly', 'ow.ly', 'shorturl.at', 'rb.gy',
]);

const within = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

function build(findings: Finding[], match?: Indicator): Result {
  if (match?.status === 'active') {
    return { level: 'red', findings: [{ reason: 'known' }, ...findings], match };
  }
  const level = findings.some((f) => f.reason === 'appMix') ? 'high' : 'yellow';
  if (match) {
    const reason = match.status === 'disputed' ? 'underReview' : 'listedBefore';
    return { level, findings: [{ reason }, ...findings], match };
  }
  if (findings.length) return { level, findings };
  return { level: 'grey', findings: [{ reason: 'notFound' }] };
}

/** An active entry wins over an old or disputed one. */
function pick(list: Indicator[], test: (i: Indicator) => boolean): Indicator | undefined {
  const hits = list.filter(test);
  return hits.find((i) => i.status === 'active') ?? hits[0];
}

export function refang(text: string): string {
  return text
    .replace(/^hxxp/i, 'http')
    .replace(/\[:\]/g, ':')
    .replace(/\[\.\]|\(\.\)|\{\.\}|\[dot\]/gi, '.');
}

export function parseLink(text: string): URL | null {
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) || /^(javascript|data|file|blob|vbscript|mailto|tel):/i.test(text);
  try {
    const url = new URL(hasScheme ? text : `https://${text}`);
    if (hasScheme && !/^https?:$/.test(url.protocol)) return url;
    return url.hostname.includes('.') || url.hostname.startsWith('[') ? url : null;
  } catch {
    return null;
  }
}

/** Ignores http/https, letter case of the host, "#..." and any user name. */
function linkKey(url: URL): string {
  return `${url.host.replace(/\.(?=:|$)/, '')}${url.pathname}${url.search}`;
}

function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/0/g, 'o')
    .replace(/[1i]/g, 'l')
    .replace(/3/g, 'e')
    .replace(/5/g, 's');
}

/** True when one insert, delete, change or neighbour swap turns a into b. */
export function oneEdit(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) {
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  if (a.slice(i + 1) === b.slice(i + 1)) return true;
  return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
}

/** Checks every part of the host name, with and without hyphens and dots. */
export function lookAlike(host: string, brands: Brand[]): string | undefined {
  if (brands.some((b) => [...b.domains, ...(b.ignore ?? [])].some((d) => within(host, d)))) return undefined;
  const labels = host.split('.').filter((label) => !label.startsWith('xn--'));
  const words = labels.flatMap((label) => label.split('-')).filter(Boolean);
  // A name split by hyphens or dots must start where a word starts, so "growing-bank" is not "wingbank".
  const joined = words.map((_, i) => fold(words.slice(i, i + 8).join('')));
  const whole = [...words, ...labels.map((label) => label.replace(/-/g, ''))];
  for (const brand of brands) {
    const near = whole.filter((word) => word.length >= 6 && !brand.ignore?.includes(word));
    const copied = brand.names.some((name) => {
      const folded = fold(name);
      return (
        joined.some((text) => text.startsWith(folded)) ||
        words.some((word) => fold(word).includes(folded)) ||
        near.some((word) => oneEdit(word, name))
      );
    });
    if (copied || brand.words?.some((word) => words.includes(word))) return brand.domains[0];
  }
  return undefined;
}

/** Pages on Google and Facebook that only send the visitor to another website. */
function forwards(host: string, path: string): boolean {
  return (/^(www\.)?google\.com(\.kh)?$/.test(host) && path === '/url') || /^lm?\.facebook\.com$/.test(host);
}

/** Finds a bank's name in the name of a Telegram account or channel. */
function telegramName(host: string, path: string, brands: Brand[]): string | undefined {
  const own = /^([a-z0-9_]+)\.t\.me$/.exec(host)?.[1];
  if (!own && !/^(www\.)?(t|telegram)\.me$/.test(host)) return undefined;
  const name = (own ?? path.replace(/^\/s\//, '/').split('/')[1] ?? '').toLowerCase();
  // Invitation links are random letters.
  if (name.startsWith('+') || name === 'joinchat') return undefined;
  const parts = name.split('_');
  const bank = brands.find(
    (b) =>
      !b.anyone &&
      (b.names.some((n) => fold(name.replace(/_/g, '')).includes(fold(n))) ||
        b.words?.some((w) => parts.some((p) => p.startsWith(w) && !b.ignore?.some((i) => p.startsWith(i))))),
  );
  return bank?.domains[0];
}

function nameFindings(name: string): Finding[] {
  const clean = name.replace(HIDDEN_ALL, '').replace(/[\s.]+$/, '');
  const found: Finding[] = [];
  if (HIDDEN.test(name)) found.push({ reason: 'hiddenCharacters' });
  if (DOUBLE.test(clean)) found.push({ reason: 'doubleExtension' });
  const risky = RISKY.exec(clean);
  if (/\.apk$/i.test(clean)) found.push({ reason: 'appFile' });
  else if (risky) found.push({ reason: 'riskyType', detail: `.${risky[1]!.toLowerCase()}` });
  const web = WEB_FILE.exec(clean);
  if (web) found.push({ reason: 'webFile', detail: `.${web[1]!.toLowerCase()}` });
  const archive = ARCHIVE.exec(clean);
  if (archive) found.push({ reason: 'archive', detail: `.${archive[1]!.toLowerCase()}` });
  return found;
}

/** Returns null when the text is not a link, domain or SHA-256 hash. */
export function checkText(input: string, indicators: Indicator[], brands: Brand[]): Result | null {
  const raw = input.trim();
  if (!raw || raw.length > MAX_INPUT) return null;
  if (/^[a-f0-9]{64}$/i.test(raw)) return checkHash(raw, indicators);

  if (FILE_NAME.test(refang(raw))) return build(nameFindings(refang(raw)));

  const url = parseLink(refang(raw.replace(HIDDEN_ALL, '')));
  if (!url) return null;
  const findings: Finding[] = [];
  if (HIDDEN.test(raw)) findings.push({ reason: 'hiddenCharacters' });
  if (!/^https?:$/.test(url.protocol)) {
    findings.push({ reason: 'notWebLink', detail: url.protocol });
    return build(findings);
  }

  const host = url.hostname.replace(/\.$/, '');
  const key = linkKey(url);
  const match = pick(indicators, (i) => {
    if (i.type === 'domain') return within(host, i.value);
    if (i.type === 'ip') return host.replace(/^\[|\]$/g, '') === i.value;
    if (i.type !== 'url') return false;
    const listed = parseLink(i.value);
    return listed !== null && linkKey(listed) === key;
  });

  if (url.username || url.password) findings.push({ reason: 'hiddenAddress', detail: host });
  if (/^\d+(\.\d+){3}$/.test(host) || host.startsWith('[')) findings.push({ reason: 'ipAddress' });
  if (host.split('.').some((l) => l.startsWith('xn--'))) findings.push({ reason: 'specialLetters', detail: host });
  const brand = lookAlike(host, brands);
  if (brand) findings.push({ reason: 'lookAlike', detail: brand });
  const account = telegramName(host, url.pathname, brands);
  if (account) findings.push({ reason: 'telegramName', detail: account });
  if (SHORTENERS.has(host.replace(/^www\./, '')) || forwards(host, url.pathname)) findings.push({ reason: 'shortLink' });

  let file = url.pathname.split('/').pop() ?? '';
  try {
    file = decodeURIComponent(file);
  } catch {
    // Bad percent-encoding: check the name as written.
  }
  // A normal website address may end in .html.
  if (nameFindings(file).some((f) => f.reason !== 'webFile')) findings.push({ reason: 'riskyLinkFile', detail: file.slice(0, 100) });
  const official = brands.find(
    (b) => b.domains.some((d) => within(host, d)) && !b.notOfficial?.some((d) => within(host, d)),
  );
  if (official && !match && !findings.length && !url.port) {
    const about: Finding[] = [{ reason: 'official', detail: host }];
    if (official.anyone) about.push({ reason: 'anyoneCanPost' });
    return { level: 'official', brand: official.label, findings: about };
  }
  return build(findings, match);
}

export function checkHash(hash: string, indicators: Indicator[], findings: Finding[] = []): Result {
  const wanted = hash.toLowerCase();
  return build(findings, pick(indicators, (i) => i.type === 'sha256' && i.value === wanted));
}

const POWERS: Record<Power, Reason> = {
  screen: 'appScreen',
  sms: 'appSms',
  notifications: 'appNotifications',
  overlay: 'appOverlay',
  admin: 'appAdmin',
  install: 'appInstall',
};

function insideFindings(inside: Inside): Finding[] {
  if (inside.kind === 'unreadable') return [{ reason: 'unreadable' }];
  if (inside.kind === 'zip') return inside.program ? [{ reason: 'programInside', detail: inside.program.slice(0, 100) }] : [];
  const found: Finding[] = inside.powers.map((power) => ({ reason: POWERS[power] }));
  if (inside.hiddenApp) found.push({ reason: 'appHidden', detail: inside.hiddenApp.slice(0, 100) });
  // Installing apps is common in app stores and browsers, so alone it does not count here.
  if (inside.powers.filter((power) => power !== 'install').length >= 2) found.unshift({ reason: 'appMix' });
  return found;
}

/** hash is null when the file was too large to read. */
export function checkFile(
  name: string,
  head: Uint8Array,
  hash: string | null,
  indicators: Indicator[],
  inside?: Inside,
): Result {
  const findings = nameFindings(name);
  if (inside?.kind === 'app' && !findings.some((f) => f.reason === 'appFile')) findings.push({ reason: 'appFile' });
  if (inside) findings.push(...insideFindings(inside));
  const isProgram = head[0] === 0x4d && head[1] === 0x5a;
  if (isProgram && !/\.(exe|scr|com|pif|dll|cpl)[\s.]*$/i.test(name)) findings.push({ reason: 'reallyProgram' });
  if (hash === null) {
    findings.push({ reason: 'tooLarge' });
    return build(findings);
  }
  return checkHash(hash, indicators, findings);
}
