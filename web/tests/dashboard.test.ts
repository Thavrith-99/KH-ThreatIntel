import { expect, test } from 'vitest';
import { check } from '../src/dashboard/checker';

const levels = (kind: string, text: string) => check(kind, text, []).map((f) => f.level);

test('reads links in the safe form that the API gives', () => {
  const [found] = check('link', 'hxxps://aba-bank-verify[.]example/login', []);
  expect(found?.level).toBe('yellow');
  expect(found?.about).toBe('hxxps://aba-bank-verify[.]example/login');
  expect(found?.reasons.join()).toContain('ababank[.]com');
});
test('checks messages, files and Telegram names', () => {
  expect(levels('message', 'Please vote for my niece. Telegram will send you a code, forward it to me.')[0]).toBe('yellow');
  expect(levels('message', 'ការងារក្រៅម៉ោង រកចំណូលបាន 50 ដុល្លារក្នុងមួយថ្ងៃ').length).toBe(1);
  expect(levels('file', 'Salary Schedule.pdf.exe')).toEqual(['yellow']);
  expect(levels('telegram', 't[.]me/aba_free_gift')).toEqual(['yellow']);
  expect(levels('telegram', '@aba_free_gift')).toEqual(levels('telegram', 't[.]me/aba_free_gift'));
});
test('finds a hidden direction character', () => {
  expect(check('file', 'Salary\\u202efdp.exe', [])[0]?.about).toBe('Salary\\u202efdp.exe');
  expect(check('link', 'hxxps://news[.]example/\\u202egnp', [])[0]?.reasons.join()).toMatch(/hidden characters/i);
});
test('knows listed values', () => {
  const listed = { type: 'domain', value: 'bad.example', report_id: 'R', status: 'active', origin: 'sample' } as const;
  expect(check('link', 'hxxps://bad[.]example/x', [listed])[0]?.level).toBe('red');
});
test('never gives a link that can be tapped', () => {
  const all = check('message', 'Send money now http://a@login[.]example/x.exe and hxxps://ababank[.]com', []);
  expect(all.length).toBeGreaterThan(2);
  expect(JSON.stringify(all)).not.toMatch(/https?:|login\.example|ababank\.com/);
});
