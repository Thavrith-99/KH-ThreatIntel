import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';

// The local preview sends the same security headers as the real host.
const headers = Object.fromEntries(
  readFileSync(new URL('./public/_headers', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => /^\s+[A-Za-z-]+:/.test(line))
    .map((line) => [line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()]),
);

const site = JSON.parse(readFileSync(new URL('./src/data/site.json', import.meta.url), 'utf8'));
// The site names real websites, so people must be able to ask for a correction.
if (site.launched && !(site.correctionContact && site.siteUrl)) {
  throw new Error('site.json: set correctionContact and siteUrl before you set launched to true.');
}

// Only the browser tests set this. They use made-up data, built outside `dist`.
const samples = Boolean(process.env.KHTI_SAMPLES);
const alias = [{ find: /^.*\/data\/generated\//, replacement: fileURLToPath(new URL('./.samples/', import.meta.url)).replaceAll('\\', '/') }];

// Nothing is inlined, so the Content Security Policy can forbid inline code.
export default defineConfig({
  output: 'static',
  outDir: samples ? './node_modules/.samples-build' : './dist',
  devToolbar: { enabled: false },
  server: { headers },
  build: { inlineStylesheets: 'never' },
  vite: { resolve: { alias: samples ? alias : [] }, build: { assetsInlineLimit: 0 }, server: { fs: { allow: ['..'] } } },
});
