// Builds the dashboard's copy of the checker. With --check, only tells if that copy is out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const target = at('../server/web/checker.js');
const [result] = await build({
  root: at('.'),
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  build: { write: false, minify: false, target: 'es2023', lib: { entry: at('src/reviewer.ts'), formats: ['es'] } },
});
const code = `// Made from web/src/reviewer.ts by "npm run checker". Do not edit.\n${result.output[0].code}`;
if (!process.argv.includes('--check')) writeFileSync(target, code);
else if (readFileSync(target, 'utf8').replaceAll('\r\n', '\n') !== code) {
  console.error('server/web/checker.js is out of date. Run: npm run checker');
  process.exit(1);
}
