import test from 'node:test';
import assert from 'node:assert/strict';
import { newDocument } from '../src/core/documents.mjs';
import {
  deleteSavedFile,
  listSavedFiles,
  loadSavedFile,
  renameSavedFile,
  saveSavedFile,
} from '../src/core/file-library.mjs';

function makeLocalStorageMock({ quotaBytes = Infinity } = {}) {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      const total = [...store.entries()].reduce((sum, [k, v]) => sum + (k === key ? 0 : v.length), 0) + String(value).length;
      if (total > quotaBytes) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

function makeChromeStorageMock() {
  const store = new Map();
  return {
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async set(key, value) {
      store.set(key, value);
    },
    async remove(key) {
      store.delete(key);
    },
  };
}

test('saves, lists, loads, renames, and deletes documents in localStorage-shaped storage', async () => {
  const storage = makeLocalStorageMock();
  const doc = newDocument();
  doc.settings.angle = 'degree';
  doc.problems[0].pages.push({ history: [], ans: null, python: { source: 'print(42)' } });

  const saved = await saveSavedFile('  Methods SAC 1  ', doc, storage);
  assert.equal(saved.name, 'Methods SAC 1');
  assert.equal(saved.pages, 2);
  assert.equal(saved.problems, 1);
  assert.ok(saved.size > 0);

  const listed = await listSavedFiles(storage);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].id, saved.id);

  const loaded = await loadSavedFile(saved.id, storage);
  assert.equal(loaded.entry.name, 'Methods SAC 1');
  assert.equal(loaded.document.settings.angle, 'degree');
  assert.equal(loaded.document.problems[0].pages[1].python.source, 'print(42)');

  // Overwriting by name (case-insensitive) updates in place rather than duplicating.
  const doc2 = newDocument();
  const overwritten = await saveSavedFile('methods sac 1', doc2, storage);
  assert.equal(overwritten.id, saved.id);
  assert.equal(overwritten.name, 'methods sac 1');
  assert.equal((await listSavedFiles(storage)).length, 1);

  const renamed = await renameSavedFile(saved.id, 'Final Exam Prep', storage);
  assert.equal(renamed.name, 'Final Exam Prep');

  await saveSavedFile('Second File', newDocument(), storage);
  await assert.rejects(() => renameSavedFile(saved.id, 'second file', storage), /already exists/);

  const remaining = await deleteSavedFile(saved.id, storage);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].name, 'Second File');
  await assert.rejects(() => loadSavedFile(saved.id, storage), /not found/);
});

test('works with async chrome.storage.local-shaped backend and validates errors', async () => {
  const storage = makeChromeStorageMock();
  const doc = newDocument();
  const entry = await saveSavedFile('Specialist Notes', doc, storage);
  const { document } = await loadSavedFile(entry.id, storage);
  assert.deepEqual(document.settings, doc.settings);

  await assert.rejects(() => saveSavedFile('   ', doc, storage), /Enter a file name/);
  await assert.rejects(() => saveSavedFile('a'.repeat(81), doc, storage), /80 characters/);

  const tinyStorage = makeLocalStorageMock({ quotaBytes: 20 });
  await assert.rejects(() => saveSavedFile('Too Big', doc, tinyStorage), /Browser storage is full/);
});
