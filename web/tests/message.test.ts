import { expect, it } from 'vitest';
import brands from '../src/data/brands.json';
import { checkMessage, findLinks } from '../src/lib/message';
import { paymentName } from '../src/lib/payment';
import type { Indicator } from '../src/lib/types';

const list: Indicator[] = [{ type: 'domain', value: 'bad.example', status: 'active', report_id: 'SAMPLE-0001', origin: 'sample' }];
const levels = (text: string) => checkMessage(text, list, brands).map((c) => [c.text, c.result.level]);

it.each([
  ['Hi, see https://a.example/x, now!', ['https://a.example/x']],
  ['សូមចូលhttps://a.example/xឥឡូវនេះ។', ['https://a.example/x']],
  ['(bad[.]example) and "www.b.example".', ['bad[.]example', 'www.b.example']],
  ['go:https://a.example https://a.example', ['https://a.example']],
  ['Open Salary.pdf.exe today', ['Salary.pdf.exe']],
  ['write to me@mail.example or call 012 345 678. Thanks... ok', []],
  ['see аbabank.com now', ['аbabank.com']],
])('finds links in %j', (text, links) => expect(findLinks(text)).toEqual(links));

it('puts the most serious result first', () => {
  expect(levels('a https://news.example/ b https://bit.ly/x c bad.example')).toEqual([
    ['bad.example', 'red'], ['https://bit.ly/x', 'yellow'], ['https://news.example/', 'grey'],
  ]);
});

it.each(['Salary.pdf.exe', 'Salary Schedule.exe', 'bank.apk'])('treats %s as a file name, not a website', (name) => {
  expect(levels(name)).toEqual([[name, 'yellow']]);
});

it('returns nothing for text with no link, and stays fast', () => {
  expect(levels('hello there')).toEqual([]);
  expect(levels('')).toEqual([]);
  const start = performance.now();
  for (const part of ['a.', '.', 'http://', '-', '(', 'a.b ', '[.]', '1.exe ', '))']) {
    checkMessage(part.repeat(10000).slice(0, 10000), list, brands);
    checkMessage(`x ${part.repeat(10000)}`.slice(0, 10000), list, brands);
  }
  expect(performance.now() - start).toBeLessThan(2000);
});

it('reads the name in a payment code', () => {
  expect(paymentName('00020101021159' + '04SHOP' + '6002KH')).toBe('SHOP');
  expect(paymentName('000201')).toBe('');
  expect(paymentName('000201xxxx')).toBe('');
  expect(paymentName('https://a.example')).toBeUndefined();
});

const signs = (text: string) => checkMessage(text, list, brands).filter((c) => c.message).flatMap((c) => c.result.findings.map((f) => f.reason));

it.each([
  ['Mom, I lost my phone. Send me 200 dollars…', ['askMoney', 'newNumber']],
  ['Hi, this is my new number. Can you lend me some money?', ['askMoney', 'newNumber']],
  ['Please send me the OTP you just got', ['askCode']],
  ['Do not tell anyone, send me the code', ['askCode']],
  ['URGENT: your account will be suspended within 24 hours', ['accountThreat', 'urgent']],
  ['Congratulations! You have won a prize', ['prize']],
  ['ម៉ាក់ កូនបាត់ទូរស័ព្ទ។ សូមផ្ញើលុយ ២០០ ដុល្លារមកកូនជាបន្ទាន់', ['askMoney', 'newNumber', 'urgent']],
  ['សូមប្រាប់លេខកូដ OTP មកខ្ញុំ', ['askCode']],
  ['អបអរសាទរ អ្នកឈ្នះរង្វាន់', ['prize']],
])('finds scam signs in %j', (text, expected) => {
  expect(signs(text)).toEqual(expected);
  const level = expected.length > 1 || expected[0] === 'askCode' ? 'yellow' : 'careful';
  expect(checkMessage(text, list, brands)[0]).toMatchObject({ result: { level } });
});

it.each([
  'See you at lunch tomorrow',
  'Your OTP is 123456. Do not share this code with anyone.',
  'Never give your PIN, password or OTP to anyone',
  'I will send you the money tomorrow',
  'Please send me the salary list',
  'សូមផ្ញើតារាងប្រាក់ខែមកខ្ញុំ',
  'លេខកូដរបស់អ្នកគឺ 123456។ កុំប្រាប់លេខកូដនេះទៅនរណាម្នាក់',
  'សួស្តី ជួបគ្នាថ្ងៃស្អែក',
])('finds no scam signs in %j', (text) => expect(levels(text)).toEqual([]));

it('shows a message warning together with its links', () => {
  const found = checkMessage('Send me your password. https://www.ababank.com/', list, brands);
  expect(found.map((c) => [Boolean(c.message), c.result.level])).toEqual([[true, 'yellow'], [false, 'official']]);
});
