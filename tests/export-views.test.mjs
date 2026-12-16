import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import {
  escapeLatex,
  exprToLatex,
  valueToLatex,
  exportCalculatorLatex,
  exportCalculatorMarkdown,
  exportNotesLatex,
  exportNotesMarkdown,
  exportSvgAsPng,
  serializeSvgElement,
} from '../src/core/export-views.mjs';
import { calculate } from '../src/core/engine.mjs';
import { exact } from '../src/core/numbers.mjs';

test('escapeLatex does not double-escape backslashes and handles Unicode safely', () => {
  assert.equal(escapeLatex('a\\b & c_1 % $ # {x}'), 'a\\textbackslash{}b \\& c\\_1 \\% \\$ \\# \\{x\\}');
  assert.ok(!escapeLatex('\\').includes('\\{'));
  assert.equal(escapeLatex('π ≤ ∞ → θ'), '$\\pi$ $\\le$ $\\infty$ $\\to$ $\\theta$');
});

test('exportNotesLatex and exportNotesMarkdown use real Notes schema (style=heading, source, result)', () => {
  const res = calculate({ source: 'integral(x^2, x)', variables: {}, settings: { mode: 'exact' } }).result;
  const notes = {
    blocks: [
      { kind: 'text', style: 'heading', text: 'Integration & Limits' },
      { kind: 'text', style: 'body', text: 'Cost is 100% exact.' },
      { kind: 'math', source: 'integral(x^2, x)', result: res },
      { kind: 'math', source: '1/0', error: 'Division by zero' },
      { kind: 'math', source: 'when(false, 1)', result: { type: 'undef' } },
    ],
  };
  const tex = exportNotesLatex(notes, 'Calc Notes');
  assert.match(tex, /\\documentclass\[11pt\]\{article\}/);
  assert.match(tex, /\\section\*\{Integration \\& Limits\}/);
  assert.match(tex, /Cost is 100\\% exact\./);
  assert.match(tex, /\\int \{x\}\^\{2\} \\, dx/);
  assert.match(tex, /\\text\{\(Error: Division by zero\)\}/);
  assert.ok(!tex.includes('= \\text{undef}'), 'undef should not emit misleading = sign');
  assert.equal(exportNotesLatex({ blocks: [] }), '');

  const md = exportNotesMarkdown(notes);
  assert.match(md, /## Integration & Limits/);
  assert.match(md, /\$\$integral\(x\^2, x\) = x\^3\/3\$\$/);
  assert.match(md, /\*\(Error: Division by zero\)\*/);
});

test('AST/value LaTeX renderer handles exponents, fractions, radicals, matrices, lists, derivatives, Greek, inequalities, piecewise', () => {
  assert.equal(exprToLatex('x^10'), '{x}^{10}');
  assert.equal(exprToLatex('(a+b)/(c+d)'), '\\frac{a + b}{c + d}');
  assert.equal(exprToLatex('sqrt(sqrt(x)+1)'), '\\sqrt{\\sqrt{x} + 1}');
  assert.equal(exprToLatex('[1, 2; 3, 4]'), '\\begin{bmatrix}1 & 2 \\\\ 3 & 4\\end{bmatrix}');
  assert.equal(exprToLatex('{1, 2, 3}'), '\\left\\{1, 2, 3\\right\\}');
  assert.equal(exprToLatex('d(x^3, x, 2)'), '\\frac{d^{2}}{dx^{2}}\\left({x}^{3}\\right)');
  assert.equal(exprToLatex('integral(x^2, x, 0, 1)'), '\\int_{0}^{1} {x}^{2} \\, dx');
  assert.equal(exprToLatex('alpha + beta >= 0'), '\\alpha + \\beta \\ge 0');
  assert.match(exprToLatex('piecewise(x>0, x, -x)'), /\\begin\{cases\}.*\\end\{cases\}/);
  assert.equal(valueToLatex(exact(-3n, 4n)), '-\\frac{3}{4}');
});

test('exportCalculatorLatex formats calculator history entries and compiles with pdflatex if available', () => {
  const tex = exportCalculatorLatex([
    { source: 'sqrt(16)', result: exact(4n) },
    { source: '2*pi', result: exact(6n) },
    { source: '[1, 2; 3, 4]', result: calculate({ source: '[1, 2; 3, 4]', variables: {}, settings: { mode: 'exact' } }).result },
    { source: 'x^10 / (x + 1)', result: calculate({ source: 'x^10 / (x + 1)', variables: {}, settings: { mode: 'exact' } }).result },
  ], 6, 'Test & Export \\ Session');
  assert.match(tex, /\\begin\{enumerate\}/);
  assert.match(tex, /\\sqrt\{16\}/);
  assert.match(tex, /2 \\cdot \\pi/);
  assert.equal(exportCalculatorLatex([]), '');
  assert.match(exportCalculatorMarkdown([{ source: '1+1', result: exact(2n) }]), /1\. `1\+1` → `2`/);

  // Compile generated .tex with pdflatex if installed
  let hasPdflatex = false;
  try {
    execFileSync('which', ['pdflatex'], { stdio: 'ignore' });
    hasPdflatex = true;
  } catch {}
  if (hasPdflatex) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cas-tex-'));
    try {
      const texFile = path.join(tmpDir, 'export.tex');
      fs.writeFileSync(texFile, tex, 'utf8');
      execFileSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', '-output-directory', tmpDir, texFile], { stdio: 'pipe' });
      assert.ok(fs.existsSync(path.join(tmpDir, 'export.pdf')), 'pdflatex should produce export.pdf');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
});

test('serializeSvgElement adds XML header, resolves dimensions/viewBox, and exportSvgAsPng handles null safely', async () => {
  assert.equal(await exportSvgAsPng(null), null);
  const fakeSvg = {
    clientWidth: 400,
    clientHeight: 300,
    getAttribute(k) { return k === 'width' ? '100%' : null; },
    cloneNode() {
      return {
        attrs: { width: '100%' },
        setAttribute(k, v) { this.attrs[k] = v; },
        getAttribute(k) { return this.attrs[k] ?? null; },
        outerHTML: '<svg width="400" height="300" viewBox="0 0 400 300"></svg>',
      };
    },
  };
  const xml = serializeSvgElement(fakeSvg);
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<svg/);
  assert.match(xml, /viewBox="0 0 400 300"/);
});
