import { cp, mkdir, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const output = process.argv[2] ? pathToFileURL(resolve(process.argv[2]) + sep) : new URL('dist/', root);
const sourceRoot = fileURLToPath(new URL('src/', root));
const posix = path => path.split(sep).join('/');
// Paths are made relative to src/ so the checkout's own location (spaces, a parent folder
// named src/cli..., Windows drive letters) can never change which modules are shipped.
const sourceFiles = (await readdir(sourceRoot, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile() && entry.name.endsWith('.mjs'))
  .map(entry => posix(relative(sourceRoot, join(entry.parentPath, entry.name))))
  .filter(path => !path.startsWith('cli/'))
  .sort()
  .map(path => 'src/' + path);
if (!sourceFiles.length) throw new Error('No source modules found under ' + sourceRoot);
const studyDir = new URL('study/', root);
const landingFiles = existsSync(studyDir)
  ? (await readdir(studyDir, { withFileTypes: true })).filter(entry => entry.isFile()).map(entry => 'study/' + entry.name).sort()
  : [];
const files = ['index.html', 'workbench.css', 'manifest.webmanifest', 'icon.svg', ...sourceFiles];
const hash = createHash('sha256');
for (const file of [...files, ...landingFiles]) {
  const input = new URL(file, root);
  hash.update(file).update(readFileSync(input));
  if (file.endsWith('.mjs') && spawnSync(process.execPath, ['--check', fileURLToPath(input)], { stdio: 'inherit' }).status !== 0) process.exit(1);
}
await mkdir(new URL('src/', output), { recursive: true });
for (const file of [...files, ...landingFiles]) {
  await mkdir(new URL('./', new URL(file, output)), { recursive: true });
  await cp(new URL(file, root), new URL(file, output));
}
await cp(new URL('LICENSE', root), new URL('LICENSE', output));
const offlineSource = readFileSync(new URL('scripts/offline.js', root), 'utf8');
const buildId = hash.update(offlineSource).digest('hex').slice(0, 16);
const buildFiles = JSON.stringify(['./', ...files.map(file => './' + file)]);
const offline = offlineSource
  .replace('BUILD_ID', () => buildId)
  .replace('BUILD_FILES', () => buildFiles);
await writeFile(new URL('offline.js', output), offline);
