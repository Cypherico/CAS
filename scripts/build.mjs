import { cp, mkdir, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const output = process.argv[2] ? pathToFileURL(resolve(process.argv[2]) + sep) : new URL('dist/', root);
const sourceFiles = await readdir(new URL('src/', root), { recursive: true, withFileTypes: true });
const studyDir = new URL('study/', root);
const landingFiles = existsSync(studyDir)
  ? (await readdir(studyDir, { withFileTypes: true })).filter(entry => entry.isFile()).map(entry => 'study/' + entry.name)
  : [];
const files = ['index.html', 'workbench.css', 'manifest.webmanifest', 'icon.svg', ...sourceFiles.filter(entry => entry.isFile() && entry.name.endsWith('.mjs') && !entry.parentPath.replaceAll('\\', '/').includes('/src/cli')).map(entry => 'src/' + entry.parentPath.replaceAll('\\', '/').split('/src/').at(-1) + '/' + entry.name)];
const hash = createHash('sha256');
for (const file of [...files, ...landingFiles]) {
  const input = new URL(file, root);
  hash.update(file).update(readFileSync(input));
  if (file.endsWith('.mjs') && spawnSync(process.execPath, ['--check', input.pathname], { stdio: 'inherit' }).status !== 0) process.exit(1);
}
await mkdir(new URL('src/', output), { recursive: true });
for (const file of [...files, ...landingFiles]) {
  await mkdir(new URL('./', new URL(file, output)), { recursive: true });
  await cp(new URL(file, root), new URL(file, output));
}
await cp(new URL('LICENSE', root), new URL('LICENSE', output));
const offlineSource = readFileSync(new URL('scripts/offline.js', root), 'utf8');
const offline = offlineSource
  .replace('BUILD_ID', hash.update(offlineSource).digest('hex').slice(0, 16))
  .replace('BUILD_FILES', JSON.stringify(['./', ...files.map(file => './' + file)]));
await writeFile(new URL('offline.js', output), offline);
