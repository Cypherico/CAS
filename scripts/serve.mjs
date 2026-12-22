import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const types = {
  html: 'text/html; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2',
  webmanifest: 'application/manifest+json; charset=utf-8',
};
// Keep this allowlist in step with scripts/build.mjs: every file the build ships must be
// served here too, or the app fails to load in `npm start` (tests/serve.test.mjs checks it).
const allowed = /^\/(?:index\.html|workbench\.css|offline\.js|manifest\.webmanifest|icon\.svg|study\/(?:[a-zA-Z0-9-]+\.(?:html|css|mjs|svg|png|woff2|txt))?|src\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.mjs)?$/;

export function createStudyServer(root) {
  return createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    let path;
    try {
      path = new URL(request.url, 'http://localhost').pathname;
    } catch {
      response.writeHead(400).end();
      return;
    }
    if (path === '/study') {
      response.writeHead(308, { Location: '/study/' }).end();
      return;
    }
    if (!allowed.test(path)) {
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
  });
}

if (import.meta.filename === process.argv[1]) {
  const root = new URL('../' + (process.argv.includes('--dist') ? 'dist/' : ''), import.meta.url);
  const port = Number(process.env.PORT || 4173);
  createStudyServer(root).listen(port, '127.0.0.1', () => console.log('Study CAS at http://127.0.0.1:' + port));
}
