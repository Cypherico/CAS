import { decodeDocument, encodeDocument } from './documents.mjs';

export const fileIndexKey = 'study-cas-files-index-v1';
export const filePrefix = 'study-cas-file-v1:';
const maxNameLength = 80;

function normalizeName(name) {
  const trimmed = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (!trimmed) throw new TypeError('Enter a file name.');
  if (trimmed.length > maxNameLength) throw new RangeError(`File name must be ${maxNameLength} characters or fewer.`);
  return trimmed;
}

function summarizeDocument(doc) {
  const problems = Array.isArray(doc?.problems) ? doc.problems.length : 1;
  const pages = Array.isArray(doc?.problems)
    ? doc.problems.reduce((total, problem) => total + (Array.isArray(problem?.pages) ? problem.pages.length : 0), 0)
    : 1;
  return { problems, pages };
}

function makeFileId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createStorageAdapter(backend) {
  if (backend && typeof backend.get === 'function' && typeof backend.set === 'function' && typeof backend.remove === 'function') {
    return backend;
  }
  const chromeLocal = !backend && globalThis.chrome?.storage?.local;
  if (chromeLocal && typeof chromeLocal.get === 'function' && typeof chromeLocal.set === 'function' && typeof chromeLocal.remove === 'function') {
    return {
      kind: 'chrome.storage.local',
      get(key) {
        return new Promise((resolve, reject) => {
          const maybePromise = chromeLocal.get([key], result => {
            const err = globalThis.chrome?.runtime?.lastError;
            if (err) reject(new Error(err.message || 'Chrome storage read failed.'));
            else resolve(result?.[key] ?? null);
          });
          if (maybePromise && typeof maybePromise.then === 'function') {
            maybePromise.then(result => resolve(result?.[key] ?? null), reject);
          }
        });
      },
      set(key, value) {
        return new Promise((resolve, reject) => {
          const maybePromise = chromeLocal.set({ [key]: value }, () => {
            const err = globalThis.chrome?.runtime?.lastError;
            if (err) reject(new Error(err.message || 'Chrome storage write failed.'));
            else resolve();
          });
          if (maybePromise && typeof maybePromise.then === 'function') {
            maybePromise.then(() => resolve(), reject);
          }
        });
      },
      remove(key) {
        return new Promise((resolve, reject) => {
          const maybePromise = chromeLocal.remove([key], () => {
            const err = globalThis.chrome?.runtime?.lastError;
            if (err) reject(new Error(err.message || 'Chrome storage delete failed.'));
            else resolve();
          });
          if (maybePromise && typeof maybePromise.then === 'function') {
            maybePromise.then(() => resolve(), reject);
          }
        });
      },
    };
  }
  const webStorage = backend ?? globalThis.localStorage;
  if (!webStorage || typeof webStorage.getItem !== 'function') {
    throw new Error('Browser local storage is not available.');
  }
  return {
    kind: 'localStorage',
    async get(key) {
      return webStorage.getItem(key);
    },
    async set(key, value) {
      try {
        webStorage.setItem(key, value);
      } catch (error) {
        if (error?.name === 'QuotaExceededError' || error?.code === 22) {
          throw new Error('Browser storage is full. Delete an older saved file or save a .studycas file.');
        }
        throw error;
      }
    },
    async remove(key) {
      webStorage.removeItem(key);
    },
  };
}

function parseIndex(raw) {
  if (!raw) return [];
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(item =>
    item && typeof item === 'object' &&
    typeof item.id === 'string' && item.id.length > 0 &&
    typeof item.name === 'string' && item.name.length > 0
  );
}

async function readIndex(adapter) {
  try {
    const entries = parseIndex(await adapter.get(fileIndexKey));
    return entries.sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')));
  } catch {
    return [];
  }
}

async function writeIndex(adapter, entries) {
  await adapter.set(fileIndexKey, JSON.stringify(entries));
}

export async function listSavedFiles(backend) {
  const adapter = createStorageAdapter(backend);
  return readIndex(adapter);
}

export async function saveSavedFile(name, doc, backend) {
  const cleanName = normalizeName(name);
  const adapter = createStorageAdapter(backend);
  const contents = encodeDocument(doc);
  const entries = await readIndex(adapter);
  const existing = entries.find(item => item.name.toLowerCase() === cleanName.toLowerCase());
  const id = existing ? existing.id : makeFileId();
  const { problems, pages } = summarizeDocument(doc);
  const entry = {
    id,
    name: cleanName,
    updatedAt: new Date().toISOString(),
    size: contents.length,
    problems,
    pages,
  };
  await adapter.set(filePrefix + id, contents);
  const next = [entry, ...entries.filter(item => item.id !== id)];
  await writeIndex(adapter, next);
  return entry;
}

export async function loadSavedFile(id, backend) {
  const adapter = createStorageAdapter(backend);
  const entries = await readIndex(adapter);
  const entry = entries.find(item => item.id === id);
  if (!entry) throw new Error('Saved file not found.');
  const raw = await adapter.get(filePrefix + id);
  if (typeof raw !== 'string') throw new Error('Saved file data is missing or corrupted.');
  const document = decodeDocument(raw);
  return { entry, document };
}

export async function renameSavedFile(id, newName, backend) {
  const cleanName = normalizeName(newName);
  const adapter = createStorageAdapter(backend);
  const entries = await readIndex(adapter);
  const target = entries.find(item => item.id === id);
  if (!target) throw new Error('Saved file not found.');
  const collision = entries.find(item => item.id !== id && item.name.toLowerCase() === cleanName.toLowerCase());
  if (collision) throw new Error('A saved file with that name already exists.');
  const updated = { ...target, name: cleanName, updatedAt: new Date().toISOString() };
  const next = [updated, ...entries.filter(item => item.id !== id)];
  await writeIndex(adapter, next);
  return updated;
}

export async function deleteSavedFile(id, backend) {
  const adapter = createStorageAdapter(backend);
  const entries = await readIndex(adapter);
  const next = entries.filter(item => item.id !== id);
  await adapter.remove(filePrefix + id);
  await writeIndex(adapter, next);
  return next;
}
