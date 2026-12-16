import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const root = new URL('../' + (process.argv.includes('--dist') ? 'dist/' : ''), import.meta.url);
const port = Number(process.env.PORT || 4173);
const types = {
  html: 'text/html; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2',
};
createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/study') {
    response.writeHead(308, { Location: '/study/' }).end();
    return;
  }
  if (!/^\/(?:index\.html|workbench\.css|offline\.js|study\/(?:[a-zA-Z-]+\.(?:html|css|mjs|svg|png|woff2|txt))?|src\/(?:[a-z-]+\/)*[a-z-]+\.mjs)?$/.test(path)) {
    response.writeHead(404).end();
    return;
  }
  const file = path.slice(1) + (path.endsWith('/') ? 'index.html' : '');
  try {
    const bytes = await readFile(new URL(file, root));
    response.writeHead(200, { 'Content-Type': types[file.split('.').pop()], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' }).end(bytes);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log('Study CAS at http://127.0.0.1:' + port));
