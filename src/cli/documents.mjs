import fs from 'node:fs';
import { decodeDocument, encodeDocument, newDocument } from '../core/documents.mjs';
import { exportCalculatorLatex, exportCalculatorMarkdown } from '../core/export-views.mjs';
import { evaluateInSession } from './session.mjs';

const ENGINE_TO_ANGLE = {
  radian: 'rad',
  degree: 'deg',
  gradian: 'grad',
};

const ANGLE_TO_ENGINE = {
  rad: 'radian',
  deg: 'degree',
  grad: 'gradian',
};

export function sessionToDocument(session) {
  const doc = newDocument();
  doc.settings = {
    mode: session.exact ? 'exact' : 'approximate',
    angle: ANGLE_TO_ENGINE[session.angle] ?? 'radian',
    digits: session.digits,
    complex: session.complex,
  };
  doc.problems[0].variables = { ...session.variables };
  doc.problems[0].pages[0].ans = session.ans ?? null;
  doc.problems[0].pages[0].history = session.history.map(item => ({
    source: item.source,
    forceApproximate: Boolean(item.forceApproximate),
    result: item.result,
  }));
  return doc;
}

export function saveSessionDocument(filePath, session) {
  const doc = sessionToDocument(session);
  fs.writeFileSync(filePath, encodeDocument(doc), 'utf8');
  return doc;
}

export function loadDocumentIntoSession(filePath, session) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const doc = decodeDocument(raw);
  const settings = doc.settings ?? {};
  if (settings.mode) session.exact = settings.mode !== 'approximate';
  if (settings.angle) session.angle = ENGINE_TO_ANGLE[settings.angle] ?? session.angle;
  if (Number.isInteger(settings.digits)) session.digits = settings.digits;
  if (settings.complex) session.complex = settings.complex;

  const problem = doc.problems[0];
  session.variables = Object.assign(Object.create(null), problem.variables ?? {});
  const calcPage = problem.pages.find(p => !p.graph && !p.sheet && !p.data && !p.geometry && !p.notes && !p.python && !p.widget && !p.program) ?? problem.pages[0];
  session.ans = calcPage?.ans ?? null;
  session.history = [];
  for (const item of calcPage?.history ?? []) {
    try {
      evaluateInSession(session, item.source, { forceApproximate: item.forceApproximate, steps: false });
    } catch {
      // Preserve loaded variables even if a historical entry cannot re-evaluate.
    }
  }
  return doc;
}

export function exportSessionText(session, kind = 'md') {
  if (kind === 'tex' || kind === 'latex') {
    return exportCalculatorLatex(session.history, session.digits);
  }
  return exportCalculatorMarkdown(session.history, session.digits);
}
