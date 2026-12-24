// Serves one built folder for the browser tests, with the headers from public/_headers.
// Astro's own preview allows only one server for each project, and the tests need two.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const root = resolve(process.argv[2]);
const port = Number(process.argv[3]);
// Optional: the folder that the site is in, such as /KH-ThreatIntel.
const base = process.argv[4] ?? '';
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const headers = Object.fromEntries(
  [...readFileSync('public/_headers', 'utf8').matchAll(/^\s+([A-Za-z-]+):\s*(.+)$/gm)].map((m) => [m[1], m[2].trim()]),
);

createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  let file = path.startsWith(`${base}/`) ? join(root, path.slice(base.length)) : root;
  if (file.endsWith(sep)) file = join(file, 'index.html');
  const found = file.startsWith(root + sep) && existsSync(file) && statSync(file).isFile();
  if (!found) file = join(root, '404.html');
  response.writeHead(found ? 200 : 404, { ...headers, 'content-type': types[extname(file)] ?? 'text/plain; charset=utf-8' });
  createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1');
