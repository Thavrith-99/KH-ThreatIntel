/** The checker of the website, for the reviewers' dashboard. `npm run checker` builds it into server/web/. */
import { checkMessage } from './lib/message';
import type { Indicator, Result } from './lib/types';
import { checkStrings } from './i18n';
import brands from './data/brands.json';

export interface Found {
  level: Result['level'];
  title: string;
  /** The link or name this is about. Empty when it is about the words of the message. */
  about: string;
  reasons: string[];
}

/** The API shows links and hidden characters in a safe form. The checker needs the text as it was sent. */
function asSent(shown: string): string {
  return shown
    .replace(/\\u(200[ef]|202[a-e]|206[6-9])/g, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
    .replace(/hxxp(?=s?:)/gi, 'http')
    .replaceAll('[.]', '.');
}
const defang = (text: string) => text.replace(/http(?=s?:)/gi, 'hxxp').replace(/\.(?=[\p{L}\p{N}])/gu, '[.]');

export function check(kind: string, shown: string, indicators: Indicator[]): Found[] {
  const text = asSent(shown).replace(/^@(?=\w+$)/, kind === 'telegram' ? 't.me/' : '@');
  const t = checkStrings.en;
  return checkMessage(text, indicators, brands).map(({ text: item, result, message }) => ({
    level: result.level,
    title: result.brand ? t.official(result.brand) : t.levels[result.level].title,
    about: message ? '' : kind === 'file' ? shown : defang(item),
    reasons: result.findings.map((f) => t.reasons[f.reason] + (f.detail ? ` ${defang(f.detail)}` : '')),
  }));
}
