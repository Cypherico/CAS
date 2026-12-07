import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession, pageOf, problemOf, reduce } from '../src/core/session.mjs';
import { decodeDocument, emptyProgram, encodeDocument, newDocument } from '../src/core/documents.mjs';
import { compileProgram, executeProgram } from '../src/core/program-runner.mjs';
import { calculate } from '../src/core/engine.mjs';
import { calculatorMenu, insertMenu, programMenu } from '../src/ui/menus.mjs';

test('program editor page round-trips through session and document encoding', () => {
  let state = createSession(newDocument());
  state = reduce(state, { type: 'addPage', program: true });
  assert.deepEqual(pageOf(state).program, emptyProgram());

  const updated = {
    name: 'fact',
    kind: 'func',
    params: ['n'],
    lib: 'pub',
    source: 'Local res, i\nres := 1\nFor i, 1, n\n  res := res * i\nEndFor\nReturn res',
  };
  state = reduce(state, { type: 'program', program: updated });
  const compiled = compileProgram(updated);
  state = reduce(state, { type: 'storeVariable', name: compiled.name, value: compiled.value });

  assert.equal(problemOf(state).variables.fact.type, 'callable');
  const decoded = decodeDocument(encodeDocument(state.document));
  assert.deepEqual(decoded.problems[0].pages[1].program, updated);
  assert.equal(decoded.problems[0].variables.fact.type, 'callable');
});

test('compiled TI-Basic Func and Prgm run via executeProgram and Calculator evaluate()', () => {
  const { name, value } = compileProgram({
    name: 'sumup',
    kind: 'func',
    params: ['n'],
    source: 'Local s, k\ns := 0\nFor k, 1, n\n  If k > 2 Then\n    s := s + k\n  EndIf\nEndFor\nDisp "sum=", s\nReturn s',
  });

  const execRes = executeProgram(value, [calculate({ source: '5' }).result]);
  assert.equal(execRes.result.n, '12'); // 3 + 4 + 5 = 12
  assert.deepEqual(execRes.output, ['sum= 12']);

  const calcRes = calculate({ source: `${name}(5)`, variables: { [name]: value } });
  assert.equal(calcRes.result.n, '12');
});

test('program compiler rejects unclosed control blocks and invalid names', () => {
  assert.throws(() => compileProgram({ name: 'bad', kind: 'prgm', source: 'If x>0 Then\nDisp x' }), /Unclosed if block/);
  assert.throws(() => compileProgram({ name: 'sin', kind: 'func', source: 'Return x' }), /Invalid program/);
});

test('insertMenu enables Program Editor (9) and calculatorMenu unlocks Functions & Programs (9)', () => {
  const progItem = insertMenu.find(item => item.key === '9');
  assert.equal(progItem?.label, 'Program Editor');
  assert.equal(progItem?.action, 'addProgram');
  assert.equal(progItem?.unavailable, undefined);

  const calcProg = calculatorMenu.find(item => item.key === '9');
  assert.equal(calcProg?.label, 'Functions & Programs');
  assert.equal(calcProg?.unavailable, undefined);
  assert.ok(Array.isArray(calcProg?.items) && calcProg.items.length >= 2);
  assert.ok(programMenu.length >= 3);
});
