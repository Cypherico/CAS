import { calculate } from '../core/engine.mjs';
import { format } from '../core/values.mjs';
import { engineSettings } from './session.mjs';

function evalNumericAt(expr, xVal, session) {
  const scope = Object.assign(Object.create(null), session.variables, {
    x: { type: 'approximate', value: xVal },
  });
  try {
    const out = calculate({
      source: expr,
      variables: scope,
      settings: engineSettings(session),
      forceApproximate: true,
    });
    const r = out.result;
    if (r?.type === 'approximate' && Number.isFinite(r.value)) return r.value;
    if (r?.type === 'exact') {
      const n = Number(r.n) / Number(r.d);
      if (Number.isFinite(n)) return n;
    }
  } catch {
    return NaN;
  }
  return NaN;
}

export function renderAsciiPlot(expr, session, options = {}) {
  const xmin = options.xmin ?? -10;
  const xmax = options.xmax ?? 10;
  const width = options.width ?? 60;
  const height = options.height ?? 18;
  if (!(xmax > xmin)) throw new RangeError('xmax must be greater than xmin.');

  const ys = Array.from({ length: width }, (_, col) => {
    const x = xmin + (col / (width - 1)) * (xmax - xmin);
    return evalNumericAt(expr, x, session);
  });
  const finite = ys.filter(Number.isFinite);
  if (!finite.length) throw new RangeError(`No finite values for "${expr}" on [${xmin}, ${xmax}].`);

  let ymin = Math.min(...finite);
  let ymax = Math.max(...finite);
  if (Math.abs(ymax - ymin) < 1e-12) { ymin -= 1; ymax += 1; }

  const grid = Array.from({ length: height }, () => Array(width).fill(' '));
  const yZeroRow = (0 >= ymin && 0 <= ymax)
    ? Math.round(((ymax - 0) / (ymax - ymin)) * (height - 1))
    : -1;
  const xZeroCol = (0 >= xmin && 0 <= xmax)
    ? Math.round(((0 - xmin) / (xmax - xmin)) * (width - 1))
    : -1;

  if (yZeroRow >= 0) {
    for (let c = 0; c < width; c++) grid[yZeroRow][c] = '─';
  }
  if (xZeroCol >= 0) {
    for (let r = 0; r < height; r++) grid[r][xZeroCol] = grid[r][xZeroCol] === '─' ? '┼' : '│';
  }

  for (let c = 0; c < width; c++) {
    const y = ys[c];
    if (!Number.isFinite(y)) continue;
    const r = Math.max(0, Math.min(height - 1, Math.round(((ymax - y) / (ymax - ymin)) * (height - 1))));
    grid[r][c] = '*';
  }

  const header = `y = ${expr}   x ∈ [${xmin}, ${xmax}]   y ∈ [${ymin.toPrecision(4)}, ${ymax.toPrecision(4)}]`;
  const lines = [header, ...grid.map(row => row.join(''))];
  return lines.join('\n');
}

export function renderValueTable(expr, session, options = {}) {
  const start = options.start ?? -5;
  const step = options.step ?? 1;
  const count = Math.max(1, Math.min(50, options.count ?? 11));
  const rows = [];
  for (let i = 0; i < count; i++) {
    const x = start + i * step;
    const scope = Object.assign(Object.create(null), session.variables, {
      x: { type: 'approximate', value: x },
    });
    let yStr = 'undef';
    try {
      const out = calculate({
        source: expr,
        variables: scope,
        settings: engineSettings(session),
        forceApproximate: !session.exact,
      });
      yStr = format(out.result, session.digits);
    } catch {
      yStr = 'undef';
    }
    rows.push([String(Number(x.toPrecision(6))), yStr]);
  }
  const wX = Math.max(1, ...rows.map(r => r[0].length));
  const wY = Math.max(4, ...rows.map(r => r[1].length));
  const sep = `${'-'.repeat(wX + 2)}+${'-'.repeat(wY + 2)}`;
  return [
    ` ${'x'.padStart(wX)} | ${expr.padEnd(wY)} `,
    sep,
    ...rows.map(([x, y]) => ` ${x.padStart(wX)} | ${y.padEnd(wY)} `),
  ].join('\n');
}
