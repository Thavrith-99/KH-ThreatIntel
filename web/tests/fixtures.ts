/** Builds harmless test files in memory. The "apps" hold only a manifest, so they cannot be installed. */
import { deflateRawSync } from 'node:zlib';

type Attribute = [key: string, value: string];
type Tag = [name: string, attributes: Attribute[]];
const IDS: Record<string, number> = { name: 0x01010003, permission: 0x01010006 };

const u16 = (...n: number[]) => Buffer.from(new Uint16Array(n).buffer);
const u32 = (...n: number[]) => Buffer.from(new Uint32Array(n).buffer);

export function manifest(tags: Tag[], options: { utf8?: boolean; hideNames?: boolean } = {}): Buffer {
  // Names with an Android ID come first, as in real files.
  const strings = [...new Set([...Object.keys(IDS), ...tags.flatMap(([t, a]) => [t, ...a.flat()])])];
  const index = (s: string) => strings.indexOf(s);
  const stored = strings.map((s) => (options.hideNames && s in IDS ? '' : s));
  const data = stored.map((s) =>
    options.utf8
      ? Buffer.concat([Buffer.from([s.length, Buffer.byteLength(s)]), Buffer.from(`${s}\0`)])
      : Buffer.concat([u16(s.length), Buffer.from(`${s}\0`, 'utf16le')]),
  );
  const offsets: number[] = [];
  data.reduce((sum, d) => (offsets.push(sum), sum + d.length), 0);
  let body = Buffer.concat(data);
  body = Buffer.concat([body, Buffer.alloc((4 - (body.length % 4)) % 4)]);
  const from = 28 + strings.length * 4;
  const pool = Buffer.concat([
    u16(1, 28), u32(from + body.length, strings.length, 0, options.utf8 ? 0x100 : 0, from, 0), u32(...offsets), body,
  ]);
  const ids = Object.values(IDS);
  const map = Buffer.concat([u16(0x0180, 8), u32(8 + ids.length * 4, ...ids)]);
  const none = 0xffffffff;
  const elements = tags.map(([tag, attributes]) =>
    Buffer.concat([
      u16(0x0102, 16), u32(36 + attributes.length * 20, 1, none, none, index(tag)), u16(20, 20, attributes.length, 0, 0, 0),
      ...attributes.map(([k, v]) => Buffer.concat([u32(none, index(k), index(v)), u16(8), Buffer.from([0, 3]), u32(index(v))])),
    ]),
  );
  const all = Buffer.concat([pool, map, ...elements]);
  return Buffer.concat([u16(3, 8), u32(8 + all.length), all]);
}

export function zip(files: [name: string, data: Buffer, method?: number][]): Buffer {
  const parts: Buffer[] = [];
  const list: Buffer[] = [];
  let offset = 0;
  for (const [name, data, method = 8] of files) {
    const packed = method === 0 ? data : deflateRawSync(data);
    const n = Buffer.from(name);
    const common = [u16(20, 0, method, 0, 0), u32(0, packed.length, data.length), u16(n.length, 0)];
    parts.push(u32(0x04034b50), ...common, n, packed);
    list.push(u32(0x02014b50), u16(20), ...common, u16(0, 0, 0), u32(0, offset), n);
    offset += 30 + n.length + packed.length;
  }
  const directory = Buffer.concat(list);
  return Buffer.concat([...parts, directory, u32(0x06054b50), u16(0, 0, files.length, files.length), u32(directory.length, offset), u16(0)]);
}

const P = 'android.permission.';
export const quietTags: Tag[] = [
  ['manifest', [['package', 'com.example.notes']]],
  ['uses-permission', [['name', `${P}INTERNET`]]],
];
export const riskyTags: Tag[] = [
  ['manifest', [['package', 'com.example.fakebank']]],
  ...['READ_SMS', 'SYSTEM_ALERT_WINDOW', 'REQUEST_INSTALL_PACKAGES'].map((n): Tag => ['uses-permission', [['name', P + n]]]),
  ['service', [['name', '.Helper'], ['permission', `${P}BIND_ACCESSIBILITY_SERVICE`]]],
  ['service', [['name', '.Reader'], ['permission', `${P}BIND_NOTIFICATION_LISTENER_SERVICE`]]],
  ['receiver', [['name', '.Admin'], ['permission', `${P}BIND_DEVICE_ADMIN`]]],
];
export const app = (tags: Tag[], extra: [string, Buffer][] = [], options = {}) =>
  zip([['AndroidManifest.xml', manifest(tags, options)], ...extra]);
