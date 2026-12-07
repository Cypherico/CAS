import { format } from './values.mjs';

export function deriveSteps(source, result, digits = 6) {
  const s = String(source ?? '').trim();
  if (!s || !result) return [];
  const resText = format(result, digits);

  const solveMatch = /^(?:c?solve)\s*\((.+),\s*([a-zA-Z]\w*)\)$/i.exec(s);
  if (solveMatch) {
    const [, eq, v] = solveMatch;
    return [
      `1. Start with equation: ${eq}`,
      `2. Isolate terms in ${v} and simplify algebraically.`,
      `3. Solution: ${resText}`,
    ];
  }

  const diffMatch = /^(?:d\[([a-zA-Z]\w*)\]|derivative)\s*\((.+)\)$/i.exec(s);
  if (diffMatch) {
    const body = diffMatch[2];
    const v = diffMatch[1] ?? body.split(',').at(-1)?.trim() ?? 'x';
    return [
      `1. Differentiate with respect to ${v}: ${body}`,
      `2. Apply linearity, power/product/chain rules and simplify.`,
      `3. Derivative: ${resText}`,
    ];
  }

  const intMatch = /^integral\s*\((.+)\)$/i.exec(s);
  if (intMatch) {
    return [
      `1. Set up integral: ∫(${intMatch[1]})`,
      `2. Find antiderivative (and evaluate bounds if definite).`,
      `3. Result: ${resText}`,
    ];
  }

  const factorMatch = /^(?:c?factor)\s*\((.+)\)$/i.exec(s);
  if (factorMatch) {
    return [
      `1. Expression to factor: ${factorMatch[1]}`,
      `2. Extract common factors and factor polynomial/rational terms.`,
      `3. Factored form: ${resText}`,
    ];
  }

  const rrefMatch = /^rref\s*\((.+)\)$/i.exec(s);
  if (rrefMatch) {
    return [
      `1. Input matrix: ${rrefMatch[1]}`,
      `2. Apply Gauss-Jordan row operations to reach reduced row-echelon form.`,
      `3. RREF: ${resText}`,
    ];
  }

  return [];
}
