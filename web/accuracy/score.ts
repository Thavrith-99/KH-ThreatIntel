import type { Checked } from '../src/lib/message';
import { MAX_MESSAGE } from '../src/lib/message';

export interface Row {
  id: string;
  label: 'scam' | 'normal';
  language: 'km' | 'en' | 'mixed';
  source: string;
  text: string;
}
export interface Counts {
  caught: number;
  missed: number;
  falseAlarm: number;
  quiet: number;
  softScam: number;
  softNormal: number;
}
const COLUMNS = ['id', 'label', 'language', 'source', 'text'];

/** Reads CSV as Excel writes it: quotes, commas and line breaks inside a cell, and a BOM. */
export function parseCsv(file: string): string[][] {
  const text = file.replace(/^\ufeff/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (quoted) throw new Error('A quote is opened but never closed.');
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

/** Finds likely phone, account and card numbers, codes and email addresses. It cannot find names. */
export function looksPrivate(text: string): boolean {
  const plain = text
    .replace(/[\u17e0-\u17e9]/g, (d) => String(d.charCodeAt(0) - 0x17e0))
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ');
  if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(plain.replace(/\S*:\/\/\S*/g, ' '))) return true;
  return (plain.match(/\d(?:[ .-]?\d){5,}/g) ?? []).some((n) => /[1-9]/.test(n.replace(/0+$/, '').slice(1)));
}

/** Problems name the row, never its text. */
export function readRows(file: string): { rows: Row[]; problems: string[] } {
  const [header, ...lines] = parseCsv(file);
  if (header?.map((h) => h.trim().toLowerCase()).join() !== COLUMNS.join()) {
    return { rows: [], problems: [`The first line must be: ${COLUMNS.join(',')}`] };
  }
  const rows: Row[] = [];
  const problems: string[] = [];
  const ids = new Set<string>();
  const texts = new Map<string, string>();
  for (const [i, line] of lines.entries()) {
    const [id = '', label = '', language = '', source = '', text = ''] = line.map((c) => c.trim());
    const goodId = /^[\w-]{1,40}$/.test(id);
    const where = goodId ? `Row ${id}` : `Table row ${i + 2}`;
    const same = text.toLowerCase().replace(/\s+/g, ' ');
    const wrong = [
      line.length !== COLUMNS.length && `has ${line.length} columns, not ${COLUMNS.length}`,
      !goodId && 'needs an id of letters, numbers, - or _',
      ids.has(id) && 'uses an id twice',
      !/^(scam|normal)$/.test(label) && 'label must be scam or normal',
      !/^(km|en|mixed)$/.test(language) && 'language must be km, en or mixed',
      !source && 'needs a source',
      !text && 'has no text',
      text.length > MAX_MESSAGE && `is longer than ${MAX_MESSAGE} characters`,
      /\ufffd|\?{4}/.test(text) && 'has broken letters. In Excel, save as "CSV UTF-8"',
      looksPrivate(text) && 'may hold a phone number, account number, code or email. Remove it',
      text && texts.has(same) && `has the same text as row ${texts.get(same)}`,
    ].filter((w) => typeof w === 'string' && w);
    if (wrong.length) problems.push(`${where}: ${wrong.join('; ')}`);
    else rows.push({ id, label: label as Row['label'], language: language as Row['language'], source, text });
    ids.add(id);
    if (goodId) texts.set(same, id);
  }
  return { rows, problems };
}

/** 95% Wilson interval. It stays honest when there are few samples. */
export function interval(hits: number, total: number): [number, number] {
  const z = 1.96;
  const p = hits / total;
  const middle = p + (z * z) / (2 * total);
  const spread = z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total));
  const scale = 1 + (z * z) / total;
  return [Math.max(0, (middle - spread) / scale), Math.min(1, (middle + spread) / scale)];
}

export function rate(hits: number, total: number): string {
  if (!total) return 'no samples';
  const [low, high] = interval(hits, total).map((x) => Math.round(x * 100));
  return `${((hits / total) * 100).toFixed(1)}% (${hits} of ${total}, likely ${low}-${high}%)`;
}

const warns = (checked: Checked[]) => checked.some((c) => /^(red|high|yellow)$/.test(c.result.level));

export function report(rows: Row[], check: (text: string) => Checked[]): string {
  const isSample = (row: Row) => /^sample/i.test(row.source);
  const real = rows.filter((row) => !isSample(row));
  const used = real.length ? real : rows;
  const groups = new Map<string, Counts>();
  const missed: string[] = [];
  const alarms: string[] = [];
  const causes = new Map<string, number>();
  for (const row of used) {
    const checked = check(row.text);
    const warned = warns(checked);
    const kind = row.label === 'scam' ? (warned ? 'caught' : 'missed') : warned ? 'falseAlarm' : 'quiet';
    for (const name of ['all', row.language]) {
      const counts = groups.get(name) ?? { caught: 0, missed: 0, falseAlarm: 0, quiet: 0, softScam: 0, softNormal: 0 };
      counts[kind]++;
      if (!warned && checked.some((c) => c.result.level === 'careful')) counts[row.label === 'scam' ? 'softScam' : 'softNormal']++;
      groups.set(name, counts);
    }
    if (kind === 'missed') missed.push(row.id);
    if (kind === 'falseAlarm') {
      alarms.push(row.id);
      const reasons = checked.filter((c) => warns([c])).flatMap((c) => c.result.findings.map((f) => f.reason));
      for (const reason of new Set(reasons)) causes.set(reason, (causes.get(reason) ?? 0) + 1);
    }
  }
  const out: string[] = [];
  if (!real.length) out.push('SAMPLE ROWS ONLY. These numbers show the format. They are NOT accuracy.', '');
  else if (real.length < rows.length) out.push(`Left out ${rows.length - real.length} SAMPLE rows.`, '');
  for (const name of ['all', 'km', 'en', 'mixed']) {
    const c = groups.get(name);
    if (!c) continue;
    out.push(
      { all: 'All messages', km: 'Khmer', en: 'English', mixed: 'Mixed' }[name]!,
      `  Scams caught:   ${rate(c.caught, c.caught + c.missed)}`,
      `  False alarms:   ${rate(c.falseAlarm, c.falseAlarm + c.quiet)}`,
      `  Warnings right: ${rate(c.caught, c.caught + c.falseAlarm)}`,
      `  Only "Be careful": ${c.softScam} missed scams, ${c.softNormal} normal messages`,
      '',
    );
  }
  out.push(`Missed scams: ${missed.join(', ') || 'none'}`, `False alarms: ${alarms.join(', ') || 'none'}`);
  const sorted = [...causes].sort((a, b) => b[1] - a[1]);
  if (sorted.length) out.push(`Reasons behind false alarms: ${sorted.map(([r, n]) => `${r} ${n}`).join(', ')}`);
  const total = groups.get('all')!;
  out.push('', '"Warnings right" depends on how many scams are in the table. Real life has far fewer scams.');
  if (total.caught + total.missed < 100 || total.falseAlarm + total.quiet < 100) {
    out.push('Too few messages to publish a number. Collect at least 100 scam and 100 normal messages.');
  }
  return out.join('\n');
}
