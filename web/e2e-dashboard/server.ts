import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
// Its own project name, so it never touches the data of the server that you use.
const compose = (args: string[], input?: string) =>
  execFileSync('docker', ['compose', '-p', 'khti-e2e', '-f', 'server/compose.yaml', ...args], { cwd: root, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });

export const sql = (query: string) => compose(['exec', '-T', 'db', 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'khti', '-qAt'], query).trim();
export const down = () => compose(['down', '-v']);
export function up() {
  down();
  compose(['up', '-d', '--build', '--wait']);
  sql(readFileSync(`${root}server/db/sample.sql`, 'utf8'));
}
