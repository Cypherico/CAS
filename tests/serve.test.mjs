import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { request } from 'node:http';
import test from 'node:test';
import { createStudyServer } from '../scripts/serve.mjs';

const root = new URL('../', import.meta.url);

async function withServer(run) {
  const server = createStudyServer(root);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(server.address().port);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

const send = (port, path, method = 'GET') => new Promise((resolve, reject) => {
  const req = request({ host: '127.0.0.1', port, path, method, agent: false }, response => {
    response.resume();
    response.on('end', () => resolve(response));
  });
  req.on('error', reject);
  req.end();
});

test('the dev server serves every file that the build ships', async () => {
  const modules = (await readdir(new URL('src/', root), { recursive: true }))
    .filter(path => path.endsWith('.mjs') && !path.startsWith('cli'))
    .map(path => '/src/' + path.split('\\').join('/'));
  const landing = (await readdir(new URL('study/', root), { withFileTypes: true }))
    .filter(entry => entry.isFile()).map(entry => '/study/' + entry.name);
  const paths = ['/', '/index.html', '/workbench.css', '/manifest.webmanifest', '/icon.svg', '/study/', ...modules, ...landing];
  assert.ok(modules.some(path => path === '/src/graphs/graph3d.mjs'), 'digits in module names must be covered');
  await withServer(async port => {
    const missing = [];
    for (const path of paths) {
      const response = await send(port, path);
      if (response.statusCode !== 200 || !response.headers['content-type']) missing.push(path + ' -> ' + response.statusCode);
    }
    assert.deepEqual(missing, []);
  });
});

test('the dev server rejects unknown paths and methods without crashing on bad request targets', async () => {
  await withServer(async port => {
    assert.equal((await send(port, '//')).statusCode, 400);
    assert.equal((await send(port, '/src/../package.json')).statusCode, 404);
    assert.equal((await send(port, '/package.json')).statusCode, 404);
    assert.equal((await send(port, '/index.html', 'POST')).statusCode, 405);
    assert.equal((await send(port, '/study')).statusCode, 308);
    assert.equal((await send(port, '/')).statusCode, 200, 'the server must still be up');
  });
});
