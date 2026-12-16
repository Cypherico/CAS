import { calculate } from '../core/engine.mjs';
import { deriveSteps } from '../core/steps.mjs';

const ANGLE_TO_ENGINE = {
  rad: 'radian',
  deg: 'degree',
  grad: 'gradian',
};

export function createCliSession(options = {}) {
  const session = {
    exact: options.exact ?? true,
    angle: options.angle ?? 'rad',
    digits: options.digits ?? 6,
    complex: options.complex ?? 'real',
    expFormat: options.expFormat ?? 'normal',
    vectorFormat: options.vectorFormat ?? 'rectangular',
    base: options.base ?? 'decimal',
    unitSystem: options.unitSystem ?? 'si',
    steps: options.steps ?? false,
    latex: options.latex ?? false,
    pretty: options.pretty ?? false,
    json: options.json ?? false,
    time: options.time ?? false,
    variables: Object.create(null),
    ans: null,
    history: [],
  };
  return session;
}

export function engineSettings(session) {
  return {
    mode: session.exact ? 'exact' : 'approximate',
    angle: ANGLE_TO_ENGINE[session.angle] ?? 'radian',
    digits: session.digits,
    complex: session.complex,
    expFormat: session.expFormat ?? 'normal',
    vectorFormat: session.vectorFormat ?? 'rectangular',
    base: session.base ?? 'decimal',
    unitSystem: session.unitSystem ?? 'si',
  };
}

export function evaluateInSession(session, source, overrides = {}) {
  const trimmed = String(source ?? '').trim();
  if (!trimmed) return null;
  const t0 = performance.now();
  const forceApproximate = overrides.forceApproximate ?? !session.exact;
  const out = calculate({
    source: trimmed,
    variables: session.variables,
    ans: session.ans,
    settings: engineSettings(session),
    forceApproximate,
  });
  const elapsedMs = performance.now() - t0;
  session.variables = Object.assign(Object.create(null), out.variables ?? session.variables);
  session.ans = out.result;
  const eng = engineSettings(session);
  const steps = (overrides.steps ?? session.steps) ? deriveSteps(trimmed, out.result, session.digits, session.variables, eng) : [];
  const entry = {
    source: trimmed,
    forceApproximate,
    result: out.result,
    notice: out.notice ?? '',
    steps,
    elapsedMs,
  };
  session.history.push(entry);
  if (session.history.length > 1000) session.history.shift();
  return entry;
}

export function resetSession(session) {
  session.variables = Object.create(null);
  session.ans = null;
  session.history = [];
}
