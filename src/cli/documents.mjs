import fs from 'node:fs';
import { decodeDocument, encodeDocument, newDocument } from '../core/documents.mjs';
import { exportCalculatorLatex, exportCalculatorMarkdown } from '../core/export-views.mjs';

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

function isCalcOnlyPage(p) {
  return !p.graph && !p.sheet && !p.data && !p.geometry && !p.notes && !p.python && !p.widget && !p.program;
}

export function sessionToDocument(session) {
  const baseDoc = session.sourceDoc ? structuredClone(session.sourceDoc) : newDocument();
  baseDoc.settings = {
    ...(baseDoc.settings ?? {}),
    mode: session.exact ? 'exact' : 'approximate',
    angle: ANGLE_TO_ENGINE[session.angle] ?? 'radian',
    digits: session.digits,
    complex: session.complex,
    expFormat: session.expFormat ?? 'normal',
    vectorFormat: session.vectorFormat ?? 'rectangular',
    base: session.base ?? 'decimal',
    unitSystem: session.unitSystem ?? 'si',
  };
  const problem = baseDoc.problems[0];
  problem.variables = { ...session.variables };
  let calcIdx = problem.pages.findIndex(isCalcOnlyPage);
  if (calcIdx < 0) calcIdx = 0;
  problem.pages[calcIdx] = {
    ...problem.pages[calcIdx],
    ans: session.ans ?? null,
    history: session.history.slice(-200).map(item => ({
      source: item.source,
      forceApproximate: Boolean(item.forceApproximate),
      result: item.result,
      ...(Array.isArray(item.output) ? { output: item.output } : {}),
    })),
  };
  return baseDoc;
}

export function saveSessionDocument(filePath, session) {
  if (filePath.endsWith('.cas.json')) {
    const payload = {
      format: 'cas-session',
      version: 1,
      settings: {
        exact: session.exact,
        angle: session.angle,
        digits: session.digits,
        complex: session.complex,
        expFormat: session.expFormat ?? 'normal',
        vectorFormat: session.vectorFormat ?? 'rectangular',
        base: session.base ?? 'decimal',
        unitSystem: session.unitSystem ?? 'si',
      },
      variables: session.variables,
      ans: session.ans ?? null,
      history: session.history.slice(-200),
    };
    fs.writeFileSync(filePath, JSON.stringify(payload, (_, v) => typeof v === 'bigint' ? `${v}n` : v, 2), 'utf8');
    return payload;
  }
  const doc = sessionToDocument(session);
  session.sourceDoc = doc;
  fs.writeFileSync(filePath, encodeDocument(doc), 'utf8');
  return doc;
}

export function loadDocumentIntoSession(filePath, session) {
  const raw = fs.readFileSync(filePath, 'utf8');
  if (filePath.endsWith('.cas.json')) {
    const data = JSON.parse(raw, (_, v) => typeof v === 'string' && /^-?\d+n$/.test(v) ? BigInt(v.slice(0, -1)) : v);
    if (data.settings) {
      if (typeof data.settings.exact === 'boolean') session.exact = data.settings.exact;
      if (data.settings.angle) session.angle = data.settings.angle;
      if (Number.isInteger(data.settings.digits)) session.digits = data.settings.digits;
      if (data.settings.complex) session.complex = data.settings.complex;
      if (data.settings.expFormat) session.expFormat = data.settings.expFormat;
      if (data.settings.vectorFormat) session.vectorFormat = data.settings.vectorFormat;
      if (data.settings.base) session.base = data.settings.base;
      if (data.settings.unitSystem) session.unitSystem = data.settings.unitSystem;
    }
    session.variables = Object.assign(Object.create(null), data.variables ?? {});
    session.ans = data.ans ?? null;
    session.history = Array.isArray(data.history) ? data.history.slice(-1000) : [];
    session.sourceDoc = null;
    return data;
  }
  const doc = decodeDocument(raw);
  const settings = doc.settings ?? {};
  if (settings.mode) session.exact = settings.mode !== 'approximate';
  if (settings.angle) session.angle = ENGINE_TO_ANGLE[settings.angle] ?? session.angle;
  if (Number.isInteger(settings.digits)) session.digits = settings.digits;
  if (settings.complex) session.complex = settings.complex;
  if (settings.expFormat) session.expFormat = settings.expFormat;
  if (settings.vectorFormat) session.vectorFormat = settings.vectorFormat;
  if (settings.base) session.base = settings.base;
  if (settings.unitSystem) session.unitSystem = settings.unitSystem;

  const problem = doc.problems[0];
  session.variables = Object.assign(Object.create(null), problem.variables ?? {});
  const calcPage = problem.pages.find(isCalcOnlyPage) ?? problem.pages[0];
  session.ans = calcPage?.ans ?? null;
  session.history = (calcPage?.history ?? []).map(item => ({
    source: item.source,
    forceApproximate: Boolean(item.forceApproximate),
    result: item.result,
    output: item.output,
    notice: '',
    steps: [],
    elapsedMs: 0,
  }));
  session.sourceDoc = doc;
  return doc;
}

export function exportSessionText(session, kind = 'md') {
  if (kind === 'tex' || kind === 'latex') {
    return exportCalculatorLatex(session.history, session.digits);
  }
  return exportCalculatorMarkdown(session.history, session.digits);
}
