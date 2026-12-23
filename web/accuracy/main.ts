import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import brands from '../src/data/brands.json';
import indicators from '../src/data/generated/indicators.json';
import { checkMessage } from '../src/lib/message';
import type { Indicator } from '../src/lib/types';
import { readRows, report } from './score';

/** Returns the exit code: 0 done, 1 the table needs work. */
export function main(path: string | undefined, startedIn: string, project: string): number {
  const file = path ? resolve(startedIn, path) : resolve(project, 'eval/private/messages.csv');
  if (!existsSync(file) || !statSync(file).isFile()) {
    console.error(`No table at ${file}. Copy eval/messages.template.csv there first.`);
    return 1;
  }
  if (statSync(file).size > 20 * 1024 * 1024) {
    console.error('The table is over 20 MB.');
    return 1;
  }
  const { rows, problems } = readRows(readFileSync(file, 'utf8'));
  if (problems.length) {
    console.error(`Fix these rows first. Nothing was measured.\n${problems.map((p) => `- ${p}`).join('\n')}`);
    return 1;
  }
  if (!rows.length) {
    console.error('The table is empty. Add messages, then run this again. See eval/README.md.');
    return 1;
  }
  // Sample indicators are not real threats, so they must not help the score.
  const list = (indicators as Indicator[]).filter((i) => i.origin !== 'sample');
  console.log(report(rows, (text) => checkMessage(text, list, brands)));
  return 0;
}
