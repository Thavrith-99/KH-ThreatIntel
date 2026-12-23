import { expect, it } from 'vitest';
import { interval, looksPrivate, parseCsv, rate, readRows, report, type Row } from '../accuracy/score';
import type { Checked } from '../src/lib/message';

const head = 'id,label,language,source,text\n';
const row = (id: string, label: Row['label'], text: string, source = 'friend'): Row => ({ id, label, language: 'en', source, text });
const fake = (text: string): Checked[] =>
  text.includes('warn') ? [{ text, message: true, result: { level: 'yellow', findings: [{ reason: 'urgent' }] } }] : [];

it('reads CSV the way Excel writes it', () => {
  expect(parseCsv('\ufeffa,b\r\n"x, ""y""\r\nz",ខ្មែរ\r\n,\r\n')).toEqual([['a', 'b'], ['x, "y"\r\nz', 'ខ្មែរ']]);
  expect(() => parseCsv('a,"b')).toThrow('never closed');
});

it.each(['call 012 345 678', 'code 493817', '០១២៣៤៥៦៧៨', '+855-12-345-678', 'write me@mail.example', 'https://wa.me/85512345678'])(
  'finds private data in %s', (text) => expect(looksPrivate(text)).toBe(true));
it.each(['code 000000', 'on 2026-12-23', 'pay 500 dollars', 'pay 2000000 riel', 'win 1,000,000', 'https://ababank.com@login.example/'])(
  'allows %s', (text) => expect(looksPrivate(text)).toBe(false));

it('explains bad rows without repeating their text', () => {
  const { rows, problems } = readRows(`${head}a,scam,en,x,secret 012345678\nb,maybe,en,x,hi\nb,scam,fr,,hi\nc,scam,en,x,????? ??\nd,scam,en,x,one,two\ne,normal,en,x,fine\nf,normal,en,x,FINE\n`);
  expect(rows.map((r) => r.id)).toEqual(['e']);
  expect(problems).toHaveLength(6);
  expect(problems.join()).not.toMatch(/secret|012345678/);
  expect(problems[5]).toContain('same text as row e');
  expect(readRows('text,label\n').problems[0]).toContain('first line must be');
});

it('counts right and wrong answers', () => {
  const text = report([row('s1', 'scam', 'warn'), row('s2', 'scam', 'private words'), row('n1', 'normal', 'warn'), row('n2', 'normal', 'b'), row('n3', 'normal', 'c'), row('x', 'scam', 'z', 'SAMPLE')], fake);
  expect(text).toContain('Scams caught:   50.0% (1 of 2');
  expect(text).toContain('False alarms:   33.3% (1 of 3');
  expect(text).toContain('Warnings right: 50.0% (1 of 2');
  expect(text).toContain('Missed scams: s2');
  expect(text).toContain('False alarms: n1');
  expect(text).toContain('urgent 1');
  expect(text).toContain('Left out 1 SAMPLE');
  expect(text).toContain('Too few messages');
  expect(text).not.toContain('private words');
});

it('never presents sample rows as accuracy', () => {
  expect(report([row('a', 'scam', 'warn', 'SAMPLE')], fake)).toContain('NOT accuracy');
});

it('gives a known 95% interval', () => {
  const [low, high] = interval(8, 10);
  expect(low).toBeCloseTo(0.4902, 3);
  expect(high).toBeCloseTo(0.9433, 3);
  expect(rate(0, 0)).toBe('no samples');
});
