// Builds the dashboard from web/src/dashboard/. With --check, only tells if the built file is out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const target = at('../server/web/app.js');
const [result] = await build({
  root: at('.'),
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  build: { write: false, minify: false, target: 'es2023', lib: { entry: at('src/dashboard/app.ts'), formats: ['es'] } },
});
const code = `// Made from web/src/dashboard/ by "npm run dashboard". Do not edit.\n${result.output[0].code}`;
if (!process.argv.includes('--check')) writeFileSync(target, code);
else if (readFileSync(target, 'utf8').replaceAll('\r\n', '\n') !== code) {
  console.error('server/web/app.js is out of date. Run: npm run dashboard');
  process.exit(1);
}
