import http from 'node:http';
import fs from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../docs', import.meta.url));
const port = Number(process.env.PORT ?? 4314);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const mime = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'], ['.svg', 'image/svg+xml'], ['.png', 'image/png'],
  ['.json', 'application/json; charset=utf-8'],
]);
const headers = {
  'Content-Security-Policy': "default-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};
function answer(request, response, status, type, content) {
  response.writeHead(status, { ...headers, 'Content-Type': type });
  response.end(request.method === 'HEAD' ? undefined : content);
}
http.createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    answer(request, response, 405, 'text/plain; charset=utf-8', 'Method not permitted');
    return;
  }
  try {
    let path = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = resolve(root, '.' + path);
    if (!file.startsWith(root + sep) || !mime.has(extname(file))) {
      answer(request, response, 404, 'text/plain; charset=utf-8', 'Local fixture not found');
      return;
    }
    const content = await fs.readFile(file);
    answer(request, response, 200, mime.get(extname(file)), content);
  } catch {
    answer(request, response, 404, 'text/plain; charset=utf-8', 'Local fixture not found');
  }
}).listen(port, '127.0.0.1', () => console.log('QualityCheck — http://127.0.0.1:' + port));
