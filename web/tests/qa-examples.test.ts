// Every example from the QA rounds. A new rule must never break an old answer.
import { describe, expect, it } from 'vitest';
import brands from '../src/data/brands.json';
import { checkFile } from '../src/lib/check';
import { inspect } from '../src/lib/inspect';
import { checkMessage } from '../src/lib/message';
import { zip } from './fixtures';

const answer = (text: string) => checkMessage(text, [], brands)[0]?.result.level ?? 'nothing';
const file = async (name: string, data: Buffer = Buffer.from('harmless text')) =>
  checkFile(name, data.subarray(0, 2), 'c'.repeat(64), [], await inspect(new Blob([new Uint8Array(data)]), name));

describe('scam messages get a warning', () => {
  it.each([
    'Mom, I lost my phone. Send me 200 dollars…',
    'Mom, I lost my phone. This is my new number. Send me 200 dollars, it is urgent.',
    'Hi, this is my new number. Can you lend me some money?',
    'Please send me the OTP you just got',
    'Do not tell anyone, send me the code',
    'URGENT: your account will be suspended within 24 hours',
    'Part-time job: work from home and earn $50 per day. Contact us on Telegram.',
    'We are hiring! Online job, earn 200 USD a day, no experience needed',
    'Invest $100 today and get a guaranteed profit of 20% every day',
    'Join our trading group. Double your money in one week, no risk',
    'Please vote for my niece in the contest. You will get a code, send it to me.',
    'Vote for my daughter here. Enter the code that Telegram sends you.',
    'ម៉ាក់ កូនបាត់ទូរស័ព្ទ។ សូមផ្ញើលុយ ២០០ ដុល្លារមកកូនជាបន្ទាន់',
    'ម៉ាក់ កូនបាត់ទូរស័ព្ទ។ នេះជាលេខថ្មីរបស់កូន។ សូមផ្ញើលុយ 200 ដុល្លារមកកូនជាបន្ទាន់។',
    'សូមប្រាប់លេខកូដ OTP មកខ្ញុំ',
    'ការងារក្រៅម៉ោង ធ្វើការពីផ្ទះ រកចំណូលបាន 50 ដុល្លារក្នុងមួយថ្ងៃ',
    'វិនិយោគ 100 ដុល្លារ ធានាចំណេញ 20% រាល់ថ្ងៃ',
    'សូមជួយបោះឆ្នោតឱ្យក្មួយខ្ញុំ រួចផ្ញើលេខកូដមកខ្ញុំ',
  ])('%s', (text) => expect(answer(text)).toBe('yellow'));
});

describe('normal messages get no warning', () => {
  it.each([
    ['Call me on my new number', 'careful'],
    ['Meeting is urgent, please send the report today', 'careful'],
    ['Can you lend me 5 dollars for lunch?', 'careful'],
    ['Part-time job interview is at 9 tomorrow', 'careful'],
    ['Do not forget to vote for the class leader', 'careful'],
    ['See you at lunch tomorrow', 'nothing'],
    ['Your OTP is 123456. Do not share this code with anyone.', 'nothing'],
    ['Never give your PIN, password or OTP to anyone', 'nothing'],
    ['I will send you the money tomorrow', 'nothing'],
    ['Please send me the salary list', 'nothing'],
    ['I got a new job, I start on Monday', 'nothing'],
    ['សូមផ្ញើតារាងប្រាក់ខែមកខ្ញុំ', 'nothing'],
    ['លេខកូដរបស់អ្នកគឺ 123456។ កុំប្រាប់លេខកូដនេះទៅនរណាម្នាក់', 'nothing'],
    ['ប្រជុំបន្ទាន់ សូមផ្ញើរបាយការណ៍ថ្ងៃនេះ', 'careful'],
    ['ថ្ងៃនេះខ្ញុំទៅបោះឆ្នោត', 'careful'],
    ['សួស្តី ជួបគ្នាថ្ងៃស្អែក', 'nothing'],
  ])('%s', (text, level) => expect(answer(text)).toBe(level));
});

describe('links', () => {
  it.each([
    ['aba-bank.example', 'yellow'], ['https://ababank.com@login.example/verify', 'yellow'], ['https://ababank-kh.example/', 'yellow'],
    ['tele-gram.example', 'yellow'], ['https://facebok.com/', 'yellow'], ['t.me/abafreegift', 'yellow'],
    ['https://l.facebook.com/l.php?u=x', 'yellow'], ['https://www.google.com/url?q=x', 'yellow'],
    ['https://www.ababank.com/', 'official'], ['https://www.acledabank.com.kh/', 'official'],
    ['facebook.com', 'official'], ['https://www.google.com/', 'official'], ['https://telegram.org/', 'official'],
    ['aba.org', 'grey'], ['aba.com', 'grey'], ['alibaba.example', 'grey'], ['canadian-bank.example', 'grey'],
    ['t.me/abaya_shop', 'grey'], ['https://x.googleusercontent.com/a', 'grey'], ['https://news.example/index.html', 'grey'],
  ])('%s is %s', (text, level) => expect(answer(text)).toBe(level));

  it('says that anyone can publish on an open site', () => {
    expect(checkMessage('facebook.com', [], brands)[0]?.result.findings.map((f) => f.reason)).toEqual(['official', 'anyoneCanPost']);
    expect(checkMessage('ababank.com', [], brands)[0]?.result.findings.map((f) => f.reason)).toEqual(['official']);
  });
});

describe('files', () => {
  it.each(['invoice.html', 'Invoice.HTM', 'scan.svg', 'invoice.pdf.html'])('%s opens as a web page', async (name) => {
    const result = await file(name);
    expect(result.level).toBe('yellow');
    expect(result.findings.map((f) => f.reason)).toContain('webFile');
    expect(checkMessage(name, [], brands)[0]?.result.findings.map((f) => f.reason)).toContain('webFile');
  });
  it.each([
    ['not a ZIP', Buffer.from('this is only text, not a packed file')],
    ['cut short', zip([['a.txt', Buffer.from('a')]]).subarray(0, 40)],
  ])('a damaged ZIP says so: %s', async (_, data) => {
    expect((await file('files.zip', data)).findings.map((f) => f.reason)).toContain('unreadable');
  });
  it('still finds disguised programs', async () => {
    expect((await file('Salary_Schedule.pdf.exe')).level).toBe('yellow');
    expect((await file('Invoice.pdf', Buffer.from('MZ harmless'))).findings).toEqual([{ reason: 'reallyProgram' }]);
    expect((await file('notes.txt')).level).toBe('grey');
  });
});
