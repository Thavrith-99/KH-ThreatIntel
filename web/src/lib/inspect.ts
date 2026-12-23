/**
 * Looks inside ZIP and Android app (APK) files as data. Nothing is run or saved.
 * Only the file list and the app's manifest are read, so large files are fine.
 */

export type Power = 'screen' | 'sms' | 'overlay' | 'notifications' | 'admin' | 'install';

export type Inside =
  | { kind: 'app'; id: string; permissions: string[]; powers: Power[]; hiddenApp: string | undefined }
  | { kind: 'zip'; program: string | undefined }
  | { kind: 'unreadable' };

const MAX_LIST = 32 * 1024 * 1024;
const MAX_MANIFEST = 4 * 1024 * 1024;
const PROGRAM = /\.(exe|scr|com|bat|cmd|pif|vbs|vbe|jse|wsf|hta|ps1|msi|lnk|apk)$/i;

interface Entry {
  name: string;
  method: number;
  packed: number;
  offset: number;
}

const bytes = async (blob: Blob, start: number, end: number) =>
  new DataView(await blob.slice(start, end).arrayBuffer());

async function listZip(file: Blob): Promise<Entry[]> {
  const tailStart = Math.max(0, file.size - 65557);
  const tail = await bytes(file, tailStart, file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('no file list');
  const size = tail.getUint32(end + 12, true);
  const start = tail.getUint32(end + 16, true);
  if (size > MAX_LIST || start + size > file.size) throw new Error('bad file list');

  const list = await bytes(file, start, start + size);
  const text = new TextDecoder();
  const entries: Entry[] = [];
  let at = 0;
  while (at + 46 <= list.byteLength && list.getUint32(at, true) === 0x02014b50) {
    const nameLength = list.getUint16(at + 28, true);
    entries.push({
      name: text.decode(new Uint8Array(list.buffer, at + 46, Math.min(nameLength, list.byteLength - at - 46))),
      method: list.getUint16(at + 10, true),
      packed: list.getUint32(at + 20, true),
      offset: list.getUint32(at + 42, true),
    });
    at += 46 + nameLength + list.getUint16(at + 30, true) + list.getUint16(at + 32, true);
  }
  return entries;
}

/** Stops as soon as the output is too large, so a zip bomb cannot fill the memory. */
async function readEntry(file: Blob, entry: Entry): Promise<ArrayBuffer> {
  const head = await bytes(file, entry.offset, entry.offset + 30);
  if (head.getUint32(0, true) !== 0x04034b50) throw new Error('bad entry');
  const start = entry.offset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  const data = file.slice(start, start + entry.packed);
  if (entry.packed > MAX_MANIFEST) throw new Error('too large');
  if (entry.method === 0) return data.arrayBuffer();
  if (entry.method !== 8) throw new Error('unknown packing');

  const reader = data.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_MANIFEST) {
      await reader.cancel();
      throw new Error('too large');
    }
    parts.push(value as Uint8Array<ArrayBuffer>);
  }
  return new Blob(parts).arrayBuffer();
}

function readStrings(view: DataView, chunk: number): string[] {
  const count = view.getUint32(chunk + 8, true);
  const utf8 = (view.getUint32(chunk + 16, true) & 0x100) !== 0;
  const base = chunk + view.getUint32(chunk + 20, true);
  const table = chunk + view.getUint16(chunk + 2, true);
  if (count > view.byteLength / 4) throw new Error('bad strings');
  const decoder = new TextDecoder(utf8 ? 'utf-8' : 'utf-16le');
  const strings: string[] = [];
  for (let i = 0; i < count; i++) {
    let at = base + view.getUint32(table + i * 4, true);
    let length: number;
    if (utf8) {
      at += view.getUint8(at) & 0x80 ? 2 : 1;
      length = view.getUint8(at++);
      if (length & 0x80) length = ((length & 0x7f) << 8) | view.getUint8(at++);
    } else {
      length = view.getUint16(at, true);
      at += 2;
      if (length & 0x8000) {
        length = ((length & 0x7fff) << 16) | view.getUint16(at, true);
        at += 2;
      }
      length *= 2;
    }
    // One broken string must not hide the rest of the file.
    const from = Math.min(at, view.byteLength);
    strings.push(decoder.decode(new Uint8Array(view.buffer, from, Math.min(length, view.byteLength - from, 65536))));
  }
  return strings;
}

const NAME = 0x01010003;
const PERMISSION = 0x01010006;

/** Reads Android's binary XML. Names can be removed to confuse tools, so IDs are used. */
export function readManifest(buffer: ArrayBuffer): { id: string; permissions: string[]; bound: string[] } {
  const view = new DataView(buffer);
  let strings: string[] = [];
  let ids: number[] = [];
  let id = '';
  const permissions = new Set<string>();
  const bound = new Set<string>();
  let at = view.getUint16(2, true);
  while (at + 8 <= view.byteLength) {
    const type = view.getUint16(at, true);
    const size = view.getUint32(at + 4, true);
    if (size < 8) throw new Error('bad chunk');
    if (type === 0x0001 && !strings.length) strings = readStrings(view, at);
    if (type === 0x0180) {
      ids = Array.from({ length: Math.min((size - 8) / 4, strings.length) }, (_, i) => view.getUint32(at + 8 + i * 4, true));
    }
    if (type === 0x0102) {
      const body = at + view.getUint16(at + 2, true);
      const tag = strings[view.getUint32(body + 4, true)];
      const first = body + view.getUint16(body + 8, true);
      const step = view.getUint16(body + 10, true);
      const count = view.getUint16(body + 12, true);
      for (let i = 0; i < count; i++) {
        const attribute = first + i * step;
        const key = view.getUint32(attribute + 4, true);
        const raw = view.getUint32(attribute + 8, true);
        const isText = view.getUint8(attribute + 15) === 3;
        const value = strings[isText ? view.getUint32(attribute + 16, true) : raw];
        if (value === undefined) continue;
        if (tag === 'manifest' && strings[key] === 'package') id = value;
        if (tag?.startsWith('uses-permission') && ids[key] === NAME) permissions.add(value);
        if ((tag === 'service' || tag === 'receiver') && ids[key] === PERMISSION) bound.add(value);
      }
    }
    at += size;
  }
  if (!id) throw new Error('no app ID');
  return { id, permissions: [...permissions].sort(), bound: [...bound] };
}

export function findPowers(permissions: string[], bound: string[]): Power[] {
  const asks = (...names: string[]) => names.some((n) => permissions.includes(`android.permission.${n}`));
  const binds = (name: string) => bound.includes(`android.permission.${name}`);
  const powers: [Power, boolean][] = [
    ['screen', binds('BIND_ACCESSIBILITY_SERVICE')],
    ['sms', asks('READ_SMS', 'RECEIVE_SMS')],
    ['notifications', binds('BIND_NOTIFICATION_LISTENER_SERVICE')],
    ['overlay', asks('SYSTEM_ALERT_WINDOW')],
    ['admin', binds('BIND_DEVICE_ADMIN')],
    ['install', asks('REQUEST_INSTALL_PACKAGES')],
  ];
  return powers.filter(([, on]) => on).map(([power]) => power);
}

/** Returns undefined when the file is neither a ZIP nor named like a ZIP or an Android app. */
export async function inspect(file: Blob, name: string): Promise<Inside | undefined> {
  const namedApp = /\.apk[\s.]*$/i.test(name);
  const namedZip = /\.zip[\s.]*$/i.test(name);
  const isZip = file.size >= 22 && (await bytes(file, 0, 4)).getUint32(0, true) === 0x04034b50;
  if (!isZip) return namedApp || namedZip ? { kind: 'unreadable' } : undefined;
  try {
    const entries = await listZip(file);
    const manifest = entries.find((e) => e.name === 'AndroidManifest.xml');
    if (!manifest) {
      if (namedApp) return { kind: 'unreadable' };
      return { kind: 'zip', program: entries.find((e) => PROGRAM.test(e.name))?.name };
    }
    const { id, permissions, bound } = readManifest(await readEntry(file, manifest));
    return {
      kind: 'app',
      id,
      permissions,
      powers: findPowers(permissions, bound),
      hiddenApp: entries.find((e) => /\.apk$/i.test(e.name))?.name,
    };
  } catch {
    return { kind: 'unreadable' };
  }
}
