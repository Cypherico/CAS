import { format } from './values.mjs';

function splitTopArgs(text) {
  const args = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      args.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  args.push(text.slice(start).trim());
  return args.filter(Boolean);
}

export function deriveSteps(source, result, digits = 6) {
  const s = String(source ?? '').trim();
  if (!s || !result) return [];
  const resText = format(result, digits);

  const solveMatch = /^(?:c?solve)\s*\((.+),\s*([a-zA-Z]\w*)\)$/i.exec(s);
  if (solveMatch) {
    const [, eq, v] = solveMatch;
    const isComplex = /^csolve/i.test(s);
    const hasPower = /\^2|\b(?:sin|cos|tan|ln|log|exp)\b/i.test(eq);
    return [
      `1. Start with equation: ${eq}`,
      hasPower
        ? `2. Rearrange into standard form and solve for ${v}${isComplex ? ' over ℂ' : ''}.`
        : `2. Isolate terms in ${v} and simplify algebraically${isComplex ? ' over ℂ' : ''}.`,
      `3. Solution: ${resText}`,
    ];
  }

  const linSolveMatch = /^linSolve\s*\((.+)\)$/i.exec(s);
  if (linSolveMatch) {
    const args = splitTopArgs(linSolveMatch[1]);
    return [
      `1. Form linear system: ${args[0] ?? linSolveMatch[1]}`,
      `2. Eliminate variables via row reduction for ${args.slice(1).join(', ') || 'unknowns'}.`,
      `3. Solution: ${resText}`,
    ];
  }

  const diffMatch = /^(?:d\[([a-zA-Z]\w*)\]|derivative)\s*\((.+)\)$/i.exec(s);
  if (diffMatch) {
    const body = diffMatch[2];
    const args = splitTopArgs(body);
    const v = diffMatch[1] ?? args[1] ?? 'x';
    const order = args[2] ? ` (order ${args[2]})` : '';
    return [
      `1. Differentiate ${args[0] ?? body} with respect to ${v}${order}.`,
      `2. Apply linearity, power/product/chain rules and simplify.`,
      `3. Derivative: ${resText}`,
    ];
  }

  const intMatch = /^integral\s*\((.+)\)$/i.exec(s);
  if (intMatch) {
    const args = splitTopArgs(intMatch[1]);
    const isDefinite = args.length >= 4;
    return [
      isDefinite
        ? `1. Set up definite integral: ∫(${args[0]}) d${args[1] ?? 'x'} from ${args[2]} to ${args[3]}`
        : `1. Set up indefinite integral: ∫(${args[0] ?? intMatch[1]}) d${args[1] ?? 'x'}`,
      isDefinite
        ? `2. Find an antiderivative F(${args[1] ?? 'x'}) and evaluate F(${args[3]}) − F(${args[2]}).`
        : `2. Apply linearity, substitution, or integration by parts to find an antiderivative.`,
      `3. Result: ${resText}`,
    ];
  }

  const limitMatch = /^limit\s*\((.+)\)$/i.exec(s);
  if (limitMatch) {
    const args = splitTopArgs(limitMatch[1]);
    const dir = args[3] ? ` (direction ${args[3]})` : '';
    return [
      `1. Evaluate limit of ${args[0] ?? limitMatch[1]} as ${args[1] ?? 'x'} → ${args[2] ?? 'a'}${dir}.`,
      `2. Check direct substitution; resolve indeterminate forms via algebraic cancellation or L'Hôpital's rule.`,
      `3. Limit: ${resText}`,
    ];
  }

  const taylorMatch = /^(?:taylor|series)\s*\((.+)\)$/i.exec(s);
  if (taylorMatch) {
    const args = splitTopArgs(taylorMatch[1]);
    return [
      `1. Expand ${args[0] ?? taylorMatch[1]} in ${args[1] ?? 'x'} up to order ${args[2] ?? 'n'}${args[3] ? ` around ${args[3]}` : ''}.`,
      `2. Compute successive derivatives at the expansion point and divide by k!.`,
      `3. Series: ${resText}`,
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

  const expandMatch = /^expand\s*\((.+)\)$/i.exec(s);
  if (expandMatch) {
    return [
      `1. Expression to expand: ${expandMatch[1]}`,
      `2. Distribute products/powers and combine like terms.`,
      `3. Expanded form: ${resText}`,
    ];
  }

  const completeSqMatch = /^completeSquare\s*\((.+)\)$/i.exec(s);
  if (completeSqMatch) {
    const args = splitTopArgs(completeSqMatch[1]);
    return [
      `1. Group ${args[1] ?? 'x'}² and ${args[1] ?? 'x'} terms in ${args[0] ?? completeSqMatch[1]}.`,
      `2. Factor leading coefficient and add/subtract (b/2a)² to form a perfect square.`,
      `3. Vertex form: ${resText}`,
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

  const detMatch = /^det\s*\((.+)\)$/i.exec(s);
  if (detMatch) {
    return [
      `1. Input square matrix: ${detMatch[1]}`,
      `2. Reduce to upper-triangular form (or apply cofactor expansion) tracking row swaps.`,
      `3. Determinant: ${resText}`,
    ];
  }

  const eigMatch = /^(eigVl|eigVc)\s*\((.+)\)$/i.exec(s);
  if (eigMatch) {
    const isVec = /^eigVc$/i.test(eigMatch[1]);
    return [
      `1. Input square matrix A = ${eigMatch[2]}`,
      isVec
        ? `2. Find eigenvalues λ from det(A − λI) = 0 and solve (A − λI)v = 0 for each eigenvector.`
        : `2. Form characteristic polynomial det(A − λI) = 0 and find its roots.`,
      `3. ${isVec ? 'Eigenvectors' : 'Eigenvalues'}: ${resText}`,
    ];
  }

  const traceMatch = /^trace\s*\((.+)\)$/i.exec(s);
  if (traceMatch) {
    return [
      `1. Input square matrix: ${traceMatch[1]}`,
      `2. Sum the main diagonal entries a₁₁ + a₂₂ + … + aₙₙ.`,
      `3. Trace: ${resText}`,
    ];
  }

  const laplaceMatch = /^(i?laplace)\s*\((.+)\)$/i.exec(s);
  if (laplaceMatch) {
    const isInv = /^i/i.test(laplaceMatch[1]);
    const args = splitTopArgs(laplaceMatch[2]);
    return [
      isInv
        ? `1. Transform F(${args[1] ?? 's'}) = ${args[0] ?? laplaceMatch[2]} back to time domain ${args[2] ?? 't'}.`
        : `1. Compute Laplace transform ℒ{${args[0] ?? laplaceMatch[2]}}(${args[2] ?? 's'}) for ${args[1] ?? 't'} ≥ 0.`,
      isInv
        ? `2. Match shifted rational/exponential/trig patterns and apply linearity.`
        : `2. Apply standard transform pairs, s-shifting, and frequency-differentiation rules.`,
      `3. Result: ${resText}`,
    ];
  }

  const odeMatch = /^deSolve\s*\((.+)\)$/i.exec(s);
  if (odeMatch) {
    const args = splitTopArgs(odeMatch[1]);
    return [
      `1. Differential equation: ${args[0] ?? odeMatch[1]} (${args[2] ?? 'y'} as a function of ${args[1] ?? 'x'}).`,
      `2. Solve homogeneous/linear ODE, find particular solution if forced, and apply initial conditions.`,
      `3. Solution: ${resText}`,
    ];
  }

  return [];
}
