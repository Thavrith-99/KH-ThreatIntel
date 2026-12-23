import { describe, expect, it } from 'vitest';
import { checkFile } from '../src/lib/check';
import { inspect } from '../src/lib/inspect';
import { app, manifest, quietTags, riskyTags, zip } from './fixtures';

const blob = (data: Buffer) => new Blob([new Uint8Array(data)]);
const look = (data: Buffer, name = 'a.apk') => inspect(blob(data), name);
const reasons = async (data: Buffer, name = 'a.apk') =>
  checkFile(name, new Uint8Array(), 'c'.repeat(64), [], await look(data, name));

describe('Android apps', () => {
  it.each([{}, { utf8: true }, { hideNames: true }, { utf8: true, hideNames: true }])('reads the manifest %j', async (options) => {
    expect(await look(app(riskyTags, [], options))).toMatchObject({
      kind: 'app',
      id: 'com.example.fakebank',
      powers: ['screen', 'sms', 'notifications', 'overlay', 'admin', 'install'],
    });
  });

  it('explains a risky app, with the strongest reason near the top', async () => {
    const result = await reasons(app(riskyTags, [['assets/next.apk', Buffer.from('x')]]));
    expect(result.level).toBe('high');
    expect(result.findings.map((f) => f.reason)).toEqual([
      'appFile', 'appMix', 'appScreen', 'appSms', 'appNotifications', 'appOverlay', 'appAdmin', 'appInstall', 'appHidden',
    ]);
  });

  it('never gives a quiet app a clean result', async () => {
    const result = await reasons(app(quietTags));
    expect(result).toEqual({ level: 'yellow', findings: [{ reason: 'appFile' }] });
  });

  it('knows an app that has a false name', async () => {
    const result = await reasons(app(riskyTags), 'photo.jpg');
    expect(result.findings.map((f) => f.reason)).toContain('appSms');
    expect(result.findings.map((f) => f.reason)).toContain('appFile');
  });
});

describe('ZIP files', () => {
  it('finds a program inside', async () => {
    const result = await reasons(zip([['docs/a.txt', Buffer.from('a')], ['Salary.pdf.exe', Buffer.from('b')]]), '6.zip');
    expect(result.findings).toContainEqual({ reason: 'programInside', detail: 'Salary.pdf.exe' });
  });
  it('does not warn about programs in a normal ZIP or document', async () => {
    const office = zip([['[Content_Types].xml', Buffer.from('a')], ['word/document.xml', Buffer.from('b')]]);
    expect((await reasons(office, 'letter.docx')).level).toBe('grey');
  });
  it('ignores other files', async () => {
    expect(await look(Buffer.from('hello, this is only some text'), 'a.txt')).toBeUndefined();
    expect(await look(Buffer.alloc(0), 'a.txt')).toBeUndefined();
  });
});

describe('damaged and hostile files', () => {
  const good = app(riskyTags);
  it.each([
    ['text named apk', Buffer.from('not an app, only some text here')],
    ['empty', Buffer.alloc(0)],
    ['cut short', good.subarray(0, good.length - 30)],
    ['no manifest', zip([['classes.dex', Buffer.from('x')]])],
    ['unknown packing', zip([['AndroidManifest.xml', manifest(riskyTags), 99]])],
    ['manifest is text', zip([['AndroidManifest.xml', Buffer.from('<manifest package="a"/>')]])],
    ['manifest bomb', zip([['AndroidManifest.xml', Buffer.alloc(50 * 1024 * 1024)]])],
  ])('%s is reported as unreadable', async (_, data) => {
    expect(await look(data)).toEqual({ kind: 'unreadable' });
  });

  it('survives random damage quickly', async () => {
    const start = performance.now();
    let seed = 7;
    const random = (max: number) => (seed = (seed * 48271) % 2147483647) % max;
    const raw = manifest(riskyTags);
    for (let i = 0; i < 400; i++) {
      const copy = Buffer.from(raw);
      for (let j = 0; j < 4; j++) copy[random(copy.length)] = random(256);
      const result = await look(zip([['AndroidManifest.xml', copy, 0]]));
      expect(['app', 'unreadable']).toContain(result?.kind);
    }
    expect(performance.now() - start).toBeLessThan(5000);
  });
});
