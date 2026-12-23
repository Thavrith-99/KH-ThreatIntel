import { checkText, type Brand } from './check';
import { findSigns } from './signs';
import type { Indicator, Result } from './types';

export const MAX_MESSAGE = 10000;
export interface Checked {
  text: string;
  result: Result;
  /** True when the words were checked, not a link. */
  message?: boolean;
}

const LEVELS = { red: 0, high: 1, yellow: 2, careful: 3, grey: 4, official: 5 };
const EDGES = /^[([{<"'«“‘*_]+|[)\]}>"'»”’*_.,;:!?…]+$/g;
const DOMAIN = /^(?:[\p{L}\p{N}-]{1,63}(?:\.|\[\.\]))+[\p{L}\p{N}-]{2,63}\.?(?:[/:?#].*)?$/u;
const FILE = /\.(exe|scr|bat|cmd|pif|vbs|vbe|jse|wsf|hta|ps1|msi|lnk|apk|apks|xapk|jar|html?|svg)$/i;

/** Finds links and program names in a message. Khmer text can touch a link with no space. */
export function findLinks(message: string): string[] {
  const found = new Set<string>();
  for (const word of message.split(/[\s\u1780-\u17ff\u19e0-\u19ff]+/)) {
    const start = word.search(/h(?:tt|xx)ps?(?::|\[:\])\/\//i);
    const text = (start >= 0 ? word.slice(start) : word).replace(EDGES, '');
    if (start >= 0 || DOMAIN.test(text) || FILE.test(text)) found.add(text);
  }
  return [...found];
}

/** Checks one item, or the words and every link of a message. The most serious result comes first. */
export function checkMessage(input: string, indicators: Indicator[], brands: Brand[]): Checked[] {
  const text = input.trim();
  if (!text || text.length > MAX_MESSAGE) return [];
  const single =
    !/[\r\n\u1780-\u17ff]/.test(text) && (!/\s/.test(text) || (FILE.test(text) && text.length <= 100));
  const checked: Checked[] = [];
  const signs = single ? [] : findSigns(text);
  if (signs.length) {
    // One sign is common in normal messages. A request for a code never is.
    const strong = signs.length > 1 || signs.some((sign) => sign.reason === 'askCode');
    checked.push({ text, message: true, result: { level: strong ? 'yellow' : 'careful', findings: signs } });
  }
  for (const item of single ? [text] : findLinks(text)) {
    const result = checkText(item, indicators, brands);
    if (result) checked.push({ text: item, result });
  }
  return checked.sort((a, b) => LEVELS[a.result.level] - LEVELS[b.result.level]);
}
