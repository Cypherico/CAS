import { parse } from './parser.mjs';
import { calculate } from './engine.mjs';
import { format } from './values.mjs';

function astToText(node) {
  if (!node) return '';
  switch (node.type) {
    case 'number':
      return node.value;
    case 'name':
      return node.name;
    case 'string':
      return `"${node.value}"`;
    case 'prefix':
      return `${node.op}${astToText(node.arg)}`;
    case 'postfix':
      return `${astToText(node.arg)}${node.op === 'prime' ? '′' : node.op}`;
    case 'binary': {
      const l = astToText(node.left);
      const r = astToText(node.right);
      if (node.op === '^') {
        const ls = node.left.type === 'binary' ? `(${l})` : l;
        const rs = node.right.type === 'binary' ? `(${r})` : r;
        return `${ls}^${rs}`;
      }
      if (node.op === '*' || node.op === '/') {
        const ls = node.left.type === 'binary' && (node.left.op === '+' || node.left.op === '-') ? `(${l})` : l;
        const rs = node.right.type === 'binary' && (node.right.op === '+' || node.right.op === '-' || (node.op === '/' && (node.right.op === '*' || node.right.op === '/'))) ? `(${r})` : r;
        return `${ls}${node.op}${rs}`;
      }
      return `${l}${node.op === '=' ? '=' : node.op}${r}`;
    }
    case 'call':
      return `${node.name}(${node.args.map(astToText).join(', ')})`;
    case 'list':
      return `{${node.items.map(astToText).join(', ')}}`;
    case 'matrix':
      return `[${node.rows.map(r => r.map(astToText).join(', ')).join('; ')}]`;
    default:
      return '';
  }
}

function safeCalc(source, variables = {}, settings = {}) {
  try {
    return calculate({ source, variables, settings: { mode: 'exact', ...settings } });
  } catch {
    return null;
  }
}

function unwrapCommand(stmt) {
  if (!stmt) return null;
  if (stmt.type === 'binary' && (stmt.op === ':=' || stmt.op === 'sto')) {
    return stmt.right;
  }
  return stmt;
}

function deriveDiffRules(exprNode, varName, digits, variables, settings) {
  const steps = [];
  if (!exprNode) return steps;
  if (exprNode.type === 'number' || (exprNode.type === 'name' && exprNode.name !== varName)) {
    steps.push(`Constant rule: d/d${varName}(${astToText(exprNode)}) = 0`);
    return steps;
  }
  if (exprNode.type === 'name' && exprNode.name === varName) {
    steps.push(`Identity rule: d/d${varName}(${varName}) = 1`);
    return steps;
  }
  if (exprNode.type === 'binary') {
    const lText = astToText(exprNode.left);
    const rText = astToText(exprNode.right);
    if (exprNode.op === '+' || exprNode.op === '-') {
      const dl = safeCalc(`derivative(${lText}, ${varName})`, variables, settings);
      const dr = safeCalc(`derivative(${rText}, ${varName})`, variables, settings);
      if (dl && dr) {
        steps.push(`Linearity: d/d${varName}(${lText}) ${exprNode.op} d/d${varName}(${rText}) = (${format(dl.result, digits)}) ${exprNode.op} (${format(dr.result, digits)})`);
        return steps;
      }
    }
    if (exprNode.op === '*') {
      const dl = safeCalc(`derivative(${lText}, ${varName})`, variables, settings);
      const dr = safeCalc(`derivative(${rText}, ${varName})`, variables, settings);
      if (dl && dr) {
        steps.push(`Product rule: (${format(dl.result, digits)})·(${rText}) + (${lText})·(${format(dr.result, digits)})`);
        return steps;
      }
    }
    if (exprNode.op === '/') {
      const dl = safeCalc(`derivative(${lText}, ${varName})`, variables, settings);
      const dr = safeCalc(`derivative(${rText}, ${varName})`, variables, settings);
      if (dl && dr) {
        steps.push(`Quotient rule: ((${format(dl.result, digits)})·(${rText}) − (${lText})·(${format(dr.result, digits)})) / (${rText})²`);
        return steps;
      }
    }
    if (exprNode.op === '^' && exprNode.left.type === 'name' && exprNode.left.name === varName) {
      steps.push(`Power rule: ${rText}·${varName}^(${rText}−1)`);
      return steps;
    }
    if (exprNode.op === '^') {
      const dBase = safeCalc(`derivative(${lText}, ${varName})`, variables, settings);
      if (dBase) {
        steps.push(`Power & chain rule: ${rText}·(${lText})^(${rText}−1) · (${format(dBase.result, digits)})`);
        return steps;
      }
    }
  }
  if (exprNode.type === 'call' && exprNode.args.length === 1) {
    const inner = astToText(exprNode.args[0]);
    const dInner = safeCalc(`derivative(${inner}, ${varName})`, variables, settings);
    if (dInner && inner !== varName) {
      steps.push(`Chain rule: outer derivative of ${exprNode.name}(u) at u=${inner}, multiplied by u' = ${format(dInner.result, digits)}`);
      return steps;
    }
  }
  return steps;
}

function matrixToRows(matVal) {
  if (!matVal || matVal.type !== 'matrix') return null;
  return matVal.rows.map(r => r.map(c => c));
}

function formatMat(rows, digits) {
  return '[' + rows.map(r => r.map(c => format(c, digits)).join(', ')).join('; ') + ']';
}

export function deriveSteps(source, result, digits = 6, variables = {}, settings = {}) {
  const s = String(source ?? '').trim();
  if (!s || !result) return [];
  const resText = format(result, digits);

  let stmts;
  try {
    stmts = parse(s);
  } catch {
    return [];
  }
  if (!stmts || !stmts.length) return [];
  const cmd = unwrapCommand(stmts[stmts.length - 1]);
  if (!cmd || cmd.type !== 'call') return [];

  const fn = cmd.name.toLowerCase();
  const args = cmd.args;

  // 1. Derivative: d(expr, x, [n]) or derivative(expr, x, [n])
  if ((fn === 'd' || fn === 'derivative' || fn === '∂') && args.length >= 1) {
    const exprNode = args[0];
    const exprText = astToText(exprNode);
    const v = args[1] ? astToText(args[1]) : 'x';
    const orderNum = args[2] && args[2].type === 'number' ? Number(args[2].value) : 1;
    const steps = [`1. Differentiate ${exprText} with respect to ${v}${orderNum > 1 ? ` (order ${orderNum})` : ''}.`];
    if (orderNum === 1) {
      const ruleSteps = deriveDiffRules(exprNode, v, digits, variables, settings);
      for (const rs of ruleSteps) steps.push(`${steps.length + 1}. ${rs}`);
      if (!ruleSteps.length) {
        steps.push(`2. Method summary: Apply symbolic differentiation rules with respect to ${v}.`);
      }
      steps.push(`${steps.length + 1}. Derivative: ${resText}`);
      return steps;
    }
    if (Number.isInteger(orderNum) && orderNum > 1 && orderNum <= 5) {
      let curExpr = exprText;
      for (let k = 1; k < orderNum; k++) {
        const dk = safeCalc(`derivative(${curExpr}, ${v})`, variables, settings);
        if (!dk) break;
        const dkText = format(dk.result, digits);
        steps.push(`${steps.length + 1}. Order ${k} derivative: ${dkText}`);
        curExpr = dkText;
      }
      steps.push(`${steps.length + 1}. Order ${orderNum} derivative: ${resText}`);
      return steps;
    }
    steps.push(`2. Method summary: Apply symbolic differentiation ${orderNum} times with respect to ${v}.`);
    steps.push(`3. Derivative: ${resText}`);
    return steps;
  }

  // 2. Integral: integral(expr, x, [a, b]) or ∫(...)
  if ((fn === 'integral' || fn === '∫') && args.length >= 1) {
    const exprText = astToText(args[0]);
    const v = args[1] ? astToText(args[1]) : 'x';
    if (args.length >= 4) {
      const aText = astToText(args[2]);
      const bText = astToText(args[3]);
      const steps = [`1. Set up definite integral: ∫(${exprText}) d${v} from ${aText} to ${bText}`];
      const indef = safeCalc(`integral(${exprText}, ${v})`, variables, settings);
      if (indef && indef.result && indef.result.type !== 'function') {
        const FText = format(indef.result, digits);
        steps.push(`2. Antiderivative: F(${v}) = ${FText}`);
        const fb = safeCalc(`(${FText}) | ${v}=${bText}`, variables, settings);
        const fa = safeCalc(`(${FText}) | ${v}=${aText}`, variables, settings);
        if (fb && fa) {
          steps.push(`3. Fundamental Theorem of Calculus: F(${bText}) − F(${aText}) = (${format(fb.result, digits)}) − (${format(fa.result, digits)})`);
        }
      } else {
        steps.push(`2. Method summary: Evaluate definite integral over [${aText}, ${bText}].`);
      }
      steps.push(`${steps.length + 1}. Result: ${resText}`);
      return steps;
    }
    const steps = [`1. Set up indefinite integral: ∫(${exprText}) d${v}`];
    if (args[0].type === 'binary' && (args[0].op === '+' || args[0].op === '-')) {
      const iL = safeCalc(`integral(${astToText(args[0].left)}, ${v})`, variables, settings);
      const iR = safeCalc(`integral(${astToText(args[0].right)}, ${v})`, variables, settings);
      if (iL && iR) {
        steps.push(`2. Linearity: ∫(${astToText(args[0].left)}) d${v} ${args[0].op} ∫(${astToText(args[0].right)}) d${v} = (${format(iL.result, digits)}) ${args[0].op} (${format(iR.result, digits)})`);
        steps.push(`3. Result: ${resText}`);
        return steps;
      }
    }
    steps.push(`2. Method summary: Apply symbolic antiderivative rules with respect to ${v}.`);
    steps.push(`3. Result: ${resText}`);
    return steps;
  }

  // 3. Solve / cSolve
  if ((fn === 'solve' || fn === 'csolve') && args.length >= 2) {
    const eqNode = args[0];
    const eqText = astToText(eqNode);
    const v = astToText(args[1]);
    const isComplex = fn === 'csolve';
    const steps = [`1. Start with equation: ${eqText}`];
    if (eqNode.type === 'binary' && eqNode.op === '=') {
      const diffExpr = `(${astToText(eqNode.left)}) - (${astToText(eqNode.right)})`;
      const expanded = safeCalc(`expand(${diffExpr})`, variables, settings);
      if (expanded && expanded.result) {
        const stdText = format(expanded.result, digits);
        steps.push(`2. Standard form: ${stdText} = 0`);
        // Check if quadratic or linear in v
        const c0 = safeCalc(`(${stdText}) | ${v}=0`, variables, settings);
        const d1 = safeCalc(`derivative(${stdText}, ${v})`, variables, settings);
        const d2 = safeCalc(`derivative(${stdText}, ${v}, 2)`, variables, settings);
        if (c0 && d1 && d2) {
          const a2 = safeCalc(`(${format(d2.result, 12)})/2`, variables, settings);
          const b1 = safeCalc(`(${format(d1.result, 12)}) | ${v}=0`, variables, settings);
          const aVal = a2?.result?.type === 'exact' ? Number(a2.result.n) / Number(a2.result.d) : a2?.result?.type === 'approximate' ? a2.result.value : NaN;
          if (Number.isFinite(aVal) && aVal === 0) {
            steps.push(`3. Linear equation (${format(b1.result, digits)})·${v} + (${format(c0.result, digits)}) = 0; isolate ${v}.`);
            steps.push(`4. Solution: ${resText}`);
            return steps;
          }
          if (Number.isFinite(aVal) && aVal !== 0) {
            const disc = safeCalc(`(${format(b1.result, 12)})^2 - 4*(${format(a2.result, 12)})*(${format(c0.result, 12)})`, variables, settings);
            if (disc) {
              steps.push(`3. Quadratic coefficients a=${format(a2.result, digits)}, b=${format(b1.result, digits)}, c=${format(c0.result, digits)}; discriminant Δ = ${format(disc.result, digits)}${isComplex ? ' (over ℂ)' : ''}.`);
              steps.push(`4. Solution: ${resText}`);
              return steps;
            }
          }
        }
      }
    }
    steps.push(`${steps.length + 1}. Method summary: Solve symbolically for ${v}${isComplex ? ' over ℂ' : ''}.`);
    steps.push(`${steps.length + 1}. Solution: ${resText}`);
    return steps;
  }

  // 4. completeSquare(expr, x)
  if (fn === 'completesquare' && args.length >= 1) {
    const exprText = astToText(args[0]);
    const v = args[1] ? astToText(args[1]) : 'x';
    const c0 = safeCalc(`(${exprText}) | ${v}=0`, variables, settings);
    const d1 = safeCalc(`derivative(${exprText}, ${v}) | ${v}=0`, variables, settings);
    const d2 = safeCalc(`derivative(${exprText}, ${v}, 2) / 2`, variables, settings);
    if (c0 && d1 && d2) {
      const aStr = format(d2.result, digits);
      const bStr = format(d1.result, digits);
      const cStr = format(c0.result, digits);
      const hVal = safeCalc(`-(${bStr})/(2*(${aStr}))`, variables, settings);
      if (hVal) {
        const hStr = format(hVal.result, digits);
        const kVal = safeCalc(`(${cStr}) - (${aStr})*(${hStr})^2`, variables, settings);
        if (kVal) {
          return [
            `1. Quadratic in ${v}: a = ${aStr}, b = ${bStr}, c = ${cStr}`,
            `2. Shift h = −b/(2a) = ${hStr}, constant offset k = c − ah² = ${format(kVal.result, digits)}`,
            `3. Vertex form: ${resText}`,
          ];
        }
      }
    }
    return [
      `1. Group ${v}² and ${v} terms in ${exprText}.`,
      `2. Method summary: Complete the square to rewrite in vertex form.`,
      `3. Vertex form: ${resText}`,
    ];
  }

  // 5. trace(M)
  if (fn === 'trace' && args.length >= 1) {
    const matEval = safeCalc(astToText(args[0]), variables, settings);
    if (matEval && matEval.result?.type === 'matrix') {
      const rows = matEval.result.rows;
      const diag = rows.map((r, i) => format(r[i], digits));
      return [
        `1. Matrix diagonal entries: ${diag.join(', ')}`,
        `2. Sum diagonal: ${diag.join(' + ')} = ${resText}`,
        `3. Trace: ${resText}`,
      ];
    }
  }

  // 6. det(M)
  if (fn === 'det' && args.length >= 1) {
    const matEval = safeCalc(astToText(args[0]), variables, settings);
    if (matEval && matEval.result?.type === 'matrix') {
      const rows = matEval.result.rows;
      const n = rows.length;
      if (n === 2 && rows[0].length === 2) {
        const [a, b] = rows[0].map(x => format(x, digits));
        const [c, d] = rows[1].map(x => format(x, digits));
        return [
          `1. 2×2 matrix [[${a}, ${b}]; [${c}, ${d}]]`,
          `2. Compute ad − bc = (${a})·(${d}) − (${b})·(${c})`,
          `3. Determinant: ${resText}`,
        ];
      }
      return [
        `1. ${n}×${n} square matrix ${formatMat(rows, digits)}`,
        `2. Method summary: Compute determinant via Gaussian elimination / cofactor expansion.`,
        `3. Determinant: ${resText}`,
      ];
    }
  }

  // 7. rref(M)
  if (fn === 'rref' && args.length >= 1) {
    const matEval = safeCalc(astToText(args[0]), variables, settings);
    if (matEval && matEval.result?.type === 'matrix') {
      const rows = matrixToRows(matEval.result);
      const m = rows.length, n = rows[0]?.length ?? 0;
      const canRowTrace = m <= 4 && n <= 5 && rows.every(r => r.every(c => c.type === 'exact' || c.type === 'approximate'));
      if (canRowTrace) {
        const A = rows.map(r => r.map(c => c.type === 'exact' ? Number(c.n) / Number(c.d) : c.value));
        const steps = [`1. Initial matrix: ${formatMat(rows, digits)}`];
        let r = 0;
        for (let c = 0; c < n && r < m; c++) {
          let piv = r;
          for (let i = r + 1; i < m; i++) {
            if (Math.abs(A[i][c]) > Math.abs(A[piv][c])) piv = i;
          }
          if (Math.abs(A[piv][c]) < 1e-12) continue;
          if (piv !== r) {
            [A[r], A[piv]] = [A[piv], A[r]];
            steps.push(`${steps.length + 1}. Swap R${r + 1} ↔ R${piv + 1}`);
          }
          const pv = A[r][c];
          if (Math.abs(pv - 1) > 1e-12) {
            for (let j = c; j < n; j++) A[r][j] /= pv;
            steps.push(`${steps.length + 1}. Scale R${r + 1} ← R${r + 1} / ${Number(pv.toPrecision(digits))}`);
          }
          for (let i = 0; i < m; i++) {
            if (i === r || Math.abs(A[i][c]) < 1e-12) continue;
            const factor = A[i][c];
            for (let j = c; j < n; j++) A[i][j] -= factor * A[r][j];
            steps.push(`${steps.length + 1}. Eliminate: R${i + 1} ← R${i + 1} − (${Number(factor.toPrecision(digits))})·R${r + 1}`);
          }
          r++;
        }
        steps.push(`${steps.length + 1}. RREF: ${resText}`);
        return steps;
      }
      return [
        `1. Input matrix: ${astToText(args[0])}`,
        `2. Method summary: Apply Gauss-Jordan row reduction to RREF.`,
        `3. RREF: ${resText}`,
      ];
    }
  }

  // 8. limit(expr, x, a, [dir])
  if (fn === 'limit' && args.length >= 3) {
    const exprText = astToText(args[0]);
    const v = astToText(args[1]);
    const pt = astToText(args[2]);
    const dir = args[3] ? ` (direction ${astToText(args[3])})` : '';
    const steps = [`1. Evaluate limit of ${exprText} as ${v} → ${pt}${dir}.`];
    const direct = safeCalc(`(${exprText}) | ${v}=${pt}`, variables, settings);
    if (direct && direct.result && direct.result.type !== 'undef') {
      steps.push(`2. Direct substitution at ${v} = ${pt} yields ${format(direct.result, digits)}.`);
    } else {
      steps.push(`2. Direct substitution at ${v} = ${pt} is indeterminate or undefined; resolve limit symbolically.`);
    }
    steps.push(`3. Limit: ${resText}`);
    return steps;
  }

  // 9. expand / factor / cFactor
  if (fn === 'expand' && args.length >= 1) {
    return [
      `1. Expression to expand: ${astToText(args[0])}`,
      `2. Method summary: Distribute products/powers and combine like terms.`,
      `3. Expanded form: ${resText}`,
    ];
  }
  if ((fn === 'factor' || fn === 'cfactor') && args.length >= 1) {
    return [
      `1. Expression to factor: ${astToText(args[0])}`,
      `2. Method summary: Extract common factors and factor${fn === 'cfactor' ? ' over ℂ' : ' polynomial/rational terms'}.`,
      `3. Factored form: ${resText}`,
    ];
  }

  // 10. taylor / series
  if ((fn === 'taylor' || fn === 'series') && args.length >= 2) {
    const exprText = astToText(args[0]);
    const v = astToText(args[1]);
    const order = args[2] ? astToText(args[2]) : 'n';
    const pt = args[3] ? astToText(args[3]) : '0';
    const steps = [`1. Taylor expansion of ${exprText} in ${v} up to order ${order} around ${v} = ${pt}.`];
    const f0 = safeCalc(`(${exprText}) | ${v}=${pt}`, variables, settings);
    const f1 = safeCalc(`(derivative(${exprText}, ${v})) | ${v}=${pt}`, variables, settings);
    if (f0 && f1) {
      steps.push(`2. Evaluate derivatives at ${pt}: f(${pt}) = ${format(f0.result, digits)}, f′(${pt}) = ${format(f1.result, digits)}`);
    } else {
      steps.push(`2. Method summary: Compute derivatives at ${pt} and divide by k!.`);
    }
    steps.push(`3. Series: ${resText}`);
    return steps;
  }

  // 11. linSolve
  if (fn === 'linsolve' && args.length >= 1) {
    return [
      `1. Linear system: ${astToText(args[0])}`,
      `2. Method summary: Solve linear system for ${args.slice(1).map(astToText).join(', ') || 'unknowns'}.`,
      `3. Solution: ${resText}`,
    ];
  }

  // 12. eigVl / eigVc
  if ((fn === 'eigvl' || fn === 'eigvc') && args.length >= 1) {
    const isVec = fn === 'eigvc';
    return [
      `1. Input square matrix A = ${astToText(args[0])}`,
      `2. Method summary: ${isVec ? 'Find eigenvalues λ from det(A − λI) = 0 and solve (A − λI)v = 0.' : 'Find roots of characteristic polynomial det(A − λI) = 0.'}`,
      `3. ${isVec ? 'Eigenvectors' : 'Eigenvalues'}: ${resText}`,
    ];
  }

  // 13. laplace / iLaplace
  if ((fn === 'laplace' || fn === 'ilaplace') && args.length >= 1) {
    const isInv = fn === 'ilaplace';
    const exprText = astToText(args[0]);
    const v1 = args[1] ? astToText(args[1]) : isInv ? 's' : 't';
    const v2 = args[2] ? astToText(args[2]) : isInv ? 't' : 's';
    return [
      isInv
        ? `1. Inverse Laplace transform of F(${v1}) = ${exprText} to time domain ${v2}.`
        : `1. Unilateral Laplace transform ℒ{${exprText}}(${v2}) for ${v1} ≥ 0.`,
      `2. Method summary: ${isInv ? 'Decompose rational/exponential terms and invert standard transform pairs.' : 'Apply linearity, transform pairs, and shifting theorems.'}`,
      `3. Result: ${resText}`,
    ];
  }

  // 14. deSolve
  if (fn === 'desolve' && args.length >= 1) {
    return [
      `1. Differential equation: ${astToText(args[0])} (${args[2] ? astToText(args[2]) : 'y'} of ${args[1] ? astToText(args[1]) : 'x'}).`,
      `2. Method summary: Solve homogeneous/linear ODE, find particular solution if forced, and apply conditions.`,
      `3. Solution: ${resText}`,
    ];
  }

  return [];
}
