import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createCliSession, evaluateInSession } from '../src/cli/session.mjs';
import { needsContinuation } from '../src/cli/multiline.mjs';
import { isDotCommand, runDotCommand } from '../src/cli/commands.mjs';
import { saveSessionDocument, loadDocumentIntoSession } from '../src/cli/documents.mjs';
import { saveCliHistory, loadCliHistory } from '../src/cli/history.mjs';
import { newDocument } from '../src/core/documents.mjs';
import { exact } from '../src/core/numbers.mjs';

test('CLI session steps, multiline apostrophes, and decimal dot-command disambiguation', () => {
  const session = createCliSession({ steps: true });
  const entry = evaluateInSession(session, 'derivative(x^3, x)');
  assert.ok(entry.steps.length >= 3);

  assert.equal(needsContinuation("deSolve(y''+y=0, x, y)"), false);
  assert.equal(needsContinuation("deSolve(y'+2*y=0,"), true);

  assert.equal(isDotCommand('.5'), false);
  assert.equal(isDotCommand('.25*x'), false);
  assert.equal(isDotCommand('.help'), true);

  assert.throws(() => runDotCommand('.plot x 10 5', session, { stdout: { write() {} } }), /xmin < xmax/);
  assert.throws(() => runDotCommand('.table x 0 0 5', session, { stdout: { write() {} } }), /nonzero/);
  assert.throws(() => runDotCommand('.bench x 5000', session, { stdout: { write() {} } }), /1000/);
});

test('CLI document load preserves state/multi-page without re-execution and supports .cas.json', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cas-cli-doc-'));
  try {
    const doc = newDocument();
    doc.problems[0].variables.x = exact(42n);
    doc.problems[0].pages[0].ans = exact(99n);
    doc.problems[0].pages[0].history = [{ source: '1+1', forceApproximate: false, result: exact(2n) }];
    doc.problems[0].pages.push({
      history: [],
      ans: null,
      notes: { blocks: [{ kind: 'text', style: 'body', text: 'Keep me' }] },
    });
    const studyFile = path.join(tmpDir, 'test.studycas');
    fs.writeFileSync(studyFile, JSON.stringify(doc, (_, v) => typeof v === 'bigint' ? v.toString() : v), 'utf8');
    // Use encodeDocument via saveSessionDocument on a session first
    const s1 = createCliSession();
    s1.sourceDoc = doc;
    s1.variables.x = exact(42n);
    s1.ans = exact(99n);
    s1.history = [{ source: '1+1', forceApproximate: false, result: exact(2n) }];
    saveSessionDocument(studyFile, s1);

    const s2 = createCliSession();
    loadDocumentIntoSession(studyFile, s2);
    // ans must remain 99 (NOT overwritten by re-executing 1+1 -> 2!)
    assert.equal(BigInt(s2.ans.n), 99n);
    assert.equal(BigInt(s2.variables.x.n), 42n);

    // Re-saving preserves the second Notes page
    saveSessionDocument(studyFile, s2);
    const reloaded = JSON.parse(fs.readFileSync(studyFile, 'utf8'));
    assert.equal(reloaded.problems[0].pages.length, 2);
    assert.equal(reloaded.problems[0].pages[1].notes.blocks[0].text, 'Keep me');

    // .cas.json round-trip
    const casJsonFile = path.join(tmpDir, 'session.cas.json');
    saveSessionDocument(casJsonFile, s2);
    const s3 = createCliSession();
    loadDocumentIntoSession(casJsonFile, s3);
    assert.equal(BigInt(s3.ans.n), 99n);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('CLI history respects STUDY_CAS_NO_HISTORY and writes with 0600 permissions', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cas-cli-hist-'));
  const histFile = path.join(tmpDir, 'history');
  const prev = process.env.STUDY_CAS_NO_HISTORY;
  try {
    process.env.STUDY_CAS_NO_HISTORY = '1';
    assert.equal(saveCliHistory(['1+1'], histFile), false);
    assert.equal(fs.existsSync(histFile), false);

    delete process.env.STUDY_CAS_NO_HISTORY;
    assert.equal(saveCliHistory(['1+1', '2+2'], histFile), true);
    const mode = fs.statSync(histFile).mode & 0o777;
    assert.equal(mode, 0o600);
    assert.deepEqual(loadCliHistory(histFile), ['1+1', '2+2']);
  } finally {
    if (prev !== undefined) process.env.STUDY_CAS_NO_HISTORY = prev;
    else delete process.env.STUDY_CAS_NO_HISTORY;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
