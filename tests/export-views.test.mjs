import test from 'node:test';
import assert from 'node:assert/strict';
import {
  exportCalculatorLatex,
  exportCalculatorMarkdown,
  exportNotesLatex,
  exportNotesMarkdown,
  exportSvgAsPng,
  serializeSvgElement,
} from '../src/core/export-views.mjs';
import { exact } from '../src/core/numbers.mjs';

test('exportNotesLatex formats headings, escaped prose, and math blocks', () => {
  const tex = exportNotesLatex({
    blocks: [
      { kind: 'text', heading: true, text: 'Integration & Limits' },
      { kind: 'text', heading: false, text: 'Cost is 100% exact.' },
      { kind: 'math', expression: 'integral(x^2,x)', output: '(1/3)*x^3' },
    ],
  }, 'Calc Notes');
  assert.match(tex, /\\documentclass\[11pt\]\{article\}/);
  assert.match(tex, /\\section\*\{Integration \\& Limits\}/);
  assert.match(tex, /Cost is 100\\% exact\./);
  assert.match(tex, /\\\[[\s\S]*integral\(x\^2,x\) = \(1\/3\) \\cdot x\^3[\s\S]*\\\]/);
  assert.equal(exportNotesLatex({ blocks: [] }), '');
});

test('exportCalculatorLatex formats calculator history entries', () => {
  const tex = exportCalculatorLatex([
    { source: 'sqrt(16)', result: exact(4n) },
    { source: '2*pi', result: exact(6n) },
  ], 6);
  assert.match(tex, /\\begin\{enumerate\}/);
  assert.match(tex, /\\sqrt\{16\}/);
  assert.match(tex, /2 \\cdot \\pi/);
  assert.equal(exportCalculatorLatex([]), '');
  assert.match(exportCalculatorMarkdown([{ source: '1+1', result: exact(2n) }]), /1\. `1\+1` → `2`/);
  assert.match(exportNotesMarkdown({ blocks: [{ kind: 'text', heading: true, text: 'Hi' }] }), /## Hi/);
});

test('serializeSvgElement adds XML header and exportSvgAsPng handles null safely', async () => {
  assert.equal(await exportSvgAsPng(null), null);
  const fakeSvg = {
    clientWidth: 400,
    clientHeight: 300,
    cloneNode() {
      return {
        attrs: {},
        setAttribute(k, v) { this.attrs[k] = v; },
        getAttribute(k) { return this.attrs[k] ?? null; },
        outerHTML: '<svg width="400" height="300"></svg>',
      };
    },
  };
  const xml = serializeSvgElement(fakeSvg);
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<svg/);
});
