import { describe, expect, it } from 'vitest';
import brands from '../src/data/brands.json';
import { checkStrings } from '../src/i18n';
import { checkFile, checkText, oneEdit } from '../src/lib/check';
import type { Inside, Power } from '../src/lib/inspect';
import type { Indicator } from '../src/lib/types';

const entry = (type: Indicator['type'], value: string, status: Indicator['status'] = 'active'): Indicator => ({
  type, value, status, report_id: 'SAMPLE-0001', origin: 'sample',
});
const hash = 'a'.repeat(64);
const list = [
  entry('domain', 'bad.example'),
  entry('url', 'https://files.other.example/a/Get.exe?x=1'),
  entry('ip', '192.0.2.7'),
  entry('sha256', hash),
  entry('domain', 'old.example', 'inactive'),
  entry('domain', 'asked.example', 'disputed'),
];
const check = (text: string) => checkText(text, list, brands);
const reasons = (text: string) => check(text)?.findings.map((f) => f.reason);
const none = new Uint8Array();

describe('known threats', () => {
  it.each([
    'bad.example', 'BAD.example.', 'https://www.bad.example/x?y#z', 'http://bad.example:8080/', 'hxxps[:]//bad[.]example/x',
    'https://ababank.com@bad.example/', 'http://files.other.example/a/Get.exe?x=1#top', 'http://192.0.2.7/x',
    'http://3221225991/', hash, hash.toUpperCase(), 'bad\u200b.example',
  ])('finds %s', (text) => expect(check(text)?.level).toBe('red'));

  it.each(['notbad.example', 'bad.example.org', 'https://files.other.example/', 'b'.repeat(64)])(
    'does not match %s', (text) => expect(check(text)?.level).not.toBe('red'));

  it('does not show old or disputed entries as known threats', () => {
    expect(check('old.example')).toMatchObject({ level: 'yellow', findings: [{ reason: 'listedBefore' }] });
    expect(check('asked.example')).toMatchObject({ level: 'yellow', findings: [{ reason: 'underReview' }] });
  });
});

describe('warning signs', () => {
  it.each([
    ['https://ababank.com@login.example/', 'hiddenAddress'],
    ['http://198.51.100.4/login', 'ipAddress'],
    ['https://аbabank.com/', 'specialLetters'],
    ['https://ababank.com.login.example/', 'lookAlike'],
    ['https://ababank-kh.example/', 'lookAlike'],
    ['https://telegrarn.example/', 'lookAlike'],
    ['https://telegran.example/', 'lookAlike'],
    ['https://faceb00k.example/', 'lookAlike'],
    ['https://bit.ly/abc', 'shortLink'],
    ['https://site.example/Salary.pdf.exe', 'riskyLinkFile'],
    ['https://site.example/Salary%2Epdf%2Eexe', 'riskyLinkFile'],
    ['javascript:alert(1)', 'notWebLink'],
    ['data:text/html,<script>alert(1)</script>', 'notWebLink'],
    ['https://site.example/\u202egpj.exe', 'hiddenCharacters'],
  ])('%s gives %s', (text, reason) => {
    expect(check(text)?.level).toBe('yellow');
    expect(reasons(text)).toContain(reason);
  });

  it.each([
    'aba-bank.example', 'www.aba-bank-login.example', 'aba.bank.example', 'aba.login.example', 'secure-aba.example',
    'pay.acleda.example', 'acleda-bank.example', 'wing-bank.example', 'canadia.example', 'tele-gram.example', 'login.a.telegram.example',
  ])('finds the copied name in %s', (text) => expect(reasons(text)).toContain('lookAlike'));

  it.each(['https://t.me/abafreegift', 't.me/ABA_support', 't.me/s/acleda_gift', 'https://telegram.me/wingbank2026', 'abafreegift.t.me', 't.me/free_aba'])(
    'finds a bank name in the Telegram link %s', (text) => {
      expect(check(text)?.level).toBe('yellow');
      expect(reasons(text)).toContain('telegramName');
    });

  it.each(['t.me/durov', 't.me/abaya_shop', 't.me/abacus', 't.me/alibaba_deals', 't.me/canadian_news', 't.me/+AbaXyz123', 't.me/joinchat/abaXyz', 'aba.org', 'www.aba.org'])(
    'gives no false alarm for %s', (text) => expect(check(text)?.level).toBe('grey'));

  it.each([
    'alibaba.example', 'abacus.example', 'cabanas.example', 'aba.com', 'chicken-wing.example', 'growing-bank.example',
    'canadian.example', 'canadian-bank.example', 'canada.example',
  ])('gives no false alarm for %s', (text) => expect(check(text)?.level).toBe('grey'));

  it.each([
    ['https://www.ababank.com/en/', 'ABA Bank'], ['ababank.com', 'ABA Bank'], ['https://camcert.gov.kh/', 'CamCERT'],
    ['https://www.acledabank.com.kh/', 'ACLEDA Bank'],
  ])('%s matches the official address of %s', (text, brand) => expect(check(text)).toMatchObject({ level: 'official', brand }));

  it.each(['https://www.ababank.com:8443/', 'https://x@www.ababank.com/', 'https://www.ababank.com/a.apk', 'https://ababank.com.login.example/', 'https://notababank.com/'])(
    'does not call %s official', (text) => expect(check(text)?.level).not.toBe('official'));

  it('a listed threat wins over an official address', () => {
    expect(checkText('https://www.ababank.com/x', [entry('url', 'https://www.ababank.com/x')], brands)?.level).toBe('red');
  });

  it.each(['https://web.telegram.org/', 'https://www.google.com.kh/', 'https://docs.google.com/forms/x', 'https://www.facebook.com/x'])(
    '%s is official, with a note that anyone can publish there', (text) => {
      expect(check(text)?.level).toBe('official');
      expect(reasons(text)).toContain('anyoneCanPost');
    });

  it.each(['https://news.example/a%ZZ'])(
    'no warning for %s', (text) => expect(check(text)?.level).toBe('grey'));

  it.each(['', '   ', 'hello', 'two words.example here', 'a'.repeat(5000), 'https://', 'a'.repeat(63)])(
    'refuses %j', (text) => expect(check(text)).toBeNull());
});

describe('files', () => {
  const names = (name: string, head = none) => checkFile(name, head, 'c'.repeat(64), list).findings.map((f) => f.reason);
  it('checks names', () => {
    expect(names('Salary.pdf.exe')).toEqual(['doubleExtension', 'riskyType']);
    expect(names('Salary.pdf      .exe')).toContain('doubleExtension');
    expect(names('Salary.PDF.EXE. ')).toContain('doubleExtension');
    expect(names('Salary\u202efdp.exe')).toContain('hiddenCharacters');
    expect(names('../../Salary Schedule.exe')).toEqual(['riskyType']);
    expect(names('app.apk')).toEqual(['appFile']);
    expect(names('6.zip')).toEqual(['archive']);
    expect(names('តារាងប្រាក់ខែ.pdf')).toEqual(['notFound']);
  });
  it('spots programs with a false name', () => {
    expect(names('Salary.pdf', new Uint8Array([0x4d, 0x5a]))).toEqual(['reallyProgram']);
  });
  it('matches hashes and never claims a large file was fully checked', () => {
    expect(checkFile('a.txt', none, hash, list).level).toBe('red');
    expect(checkFile('a.txt', none, null, list)).toMatchObject({ level: 'yellow', findings: [{ reason: 'tooLarge' }] });
  });
});

describe('dangerous apps', () => {
  const app = (powers: Power[]) =>
    checkFile('a.apk', none, 'c'.repeat(64), list, { kind: 'app', id: 'x', permissions: [], powers, hiddenApp: undefined } as Inside);
  it('get their own level', () => {
    expect(app(['screen', 'sms']).level).toBe('high');
    expect(app(['sms']).level).toBe('yellow');
    expect(app(['sms', 'install']).level).toBe('yellow');
    expect(checkFile('a.apk', none, hash, list, { kind: 'app', id: 'x', permissions: [], powers: ['screen', 'sms'] } as unknown as Inside).level).toBe('red');
  });
});

describe('robustness', () => {
  it('stays fast on hostile input', () => {
    const start = performance.now();
    for (const part of ['.', '.pdf', 'a.', '-', '%2e', '\u200b', '[.]', ' ', '_']) {
      check(`https://x.example/${part.repeat(2000)}`.slice(0, 2048));
      checkFile(part.repeat(5000), none, null, list);
    }
    expect(performance.now() - start).toBeLessThan(1000);
  });
  it('oneEdit', () => {
    expect(oneEdit('telegram', 'telegram')).toBe(false);
    expect(oneEdit('telegarm', 'telegram')).toBe(true);
    expect(oneEdit('telgram', 'telegram')).toBe(true);
    expect(oneEdit('telxxram', 'telegram')).toBe(false);
  });
  it('only uses the word "safe" to say that something may not be', () => {
    const text = JSON.stringify(checkStrings.en).replace('this does not mean it is safe', '');
    expect(text).not.toMatch(/\bsafe\b/i);
  });
});
