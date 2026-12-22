import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const inputs = ['scripts', 'src', 'study', 'index.html', 'workbench.css', 'manifest.webmanifest', 'icon.svg', 'LICENSE'];

test('build ships every module from a checkout whose path has spaces and a src/cli segment', async t => {
  const base = await mkdtemp(join(tmpdir(), 'study-cas-build-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const checkout = join(base, 'src', 'cli tools', 'CAS');
  await mkdir(checkout, { recursive: true });
  for (const name of inputs) await cp(new URL('../' + name, import.meta.url), join(checkout, name), { recursive: true });
  const output = join(base, 'out');
  const result = spawnSync(process.execPath, [join(checkout, 'scripts', 'build.mjs'), output], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);

  const offline = await readFile(join(output, 'offline.js'), 'utf8');
  assert.doesNotMatch(offline, /BUILD_ID|BUILD_FILES/);
  const shipped = JSON.parse(offline.match(/const assets = (\[.*\]);/)[1]);
  for (const expected of ['./src/core/engine.mjs', './src/graphs/graph3d.mjs', './manifest.webmanifest', './icon.svg']) {
    assert.ok(shipped.includes(expected), expected + ' must be shipped');
  }
  assert.ok(!shipped.some(path => path.startsWith('./src/cli/')), 'the CLI is not part of the web build');
  for (const path of shipped.filter(path => path !== './')) await stat(join(output, path));
});
