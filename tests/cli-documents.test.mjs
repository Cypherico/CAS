import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createCliSession, evaluateInSession } from '../src/cli/session.mjs';
import { exportSessionText, loadDocumentIntoSession, saveSessionDocument } from '../src/cli/documents.mjs';
import { format } from '../src/core/values.mjs';

test('CLI session saves and reloads .studycas documents and exports md/tex', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cas-doc-'));
  try {
    const file = path.join(dir, 'test.studycas');
    const s1 = createCliSession({ exact: true, angle: 'deg', digits: 8 });
    evaluateInSession(s1, 'r := 5');
    evaluateInSession(s1, 'r^2 + sin(30)');
    saveSessionDocument(file, s1);

    const s2 = createCliSession();
    loadDocumentIntoSession(file, s2);
    assert.equal(s2.angle, 'deg');
    assert.equal(s2.digits, 8);
    assert.equal(format(s2.ans, s2.digits), '51/2');
    assert.equal(s2.history.length, 2);

    const md = exportSessionText(s2, 'md');
    const tex = exportSessionText(s2, 'tex');
    assert.ok(md.includes('51/2'));
    assert.ok(tex.includes('\\documentclass'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

import { runDotCommand } from '../src/cli/commands.mjs';

test('CLI .save, .load, and .export dot-commands work end-to-end', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cas-doc-cmd-'));
  try {
    const docFile = path.join(dir, 'session.studycas');
    const texFile = path.join(dir, 'session.tex');
    let out = '';
    const io = { stdout: { write: str => { out += str; } } };
    const s1 = createCliSession();
    evaluateInSession(s1, 'expand((x+2)^2)');
    runDotCommand(`.save ${docFile}`, s1, io);
    runDotCommand(`.export tex ${texFile}`, s1, io);
    assert.ok(fs.existsSync(texFile));

    const s2 = createCliSession();
    runDotCommand(`.load ${docFile}`, s2, io);
    assert.equal(s2.history.length, 1);
    assert.ok(out.includes('Loaded'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
