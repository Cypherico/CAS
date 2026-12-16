import { calculate } from '../core/engine.mjs';
import { engineSettings } from './session.mjs';

export function benchmarkExpression(expr, session, runs = 25) {
  const count = Math.max(1, Math.min(500, Number(runs) || 25));
  const times = [];
  for (let i = 0; i < count; i++) {
    const t0 = performance.now();
    calculate({
      source: expr,
      variables: session.variables,
      ans: session.ans,
      settings: engineSettings(session),
      forceApproximate: !session.exact,
    });
    times.push(performance.now() - t0);
  }
  const total = times.reduce((a, b) => a + b, 0);
  return {
    runs: count,
    totalMs: total,
    avgMs: total / count,
    minMs: Math.min(...times),
    maxMs: Math.max(...times),
  };
}
