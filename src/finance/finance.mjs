import { approximate, exact, integer, numeric, real } from '../core/numbers.mjs';
import { matrix } from '../core/collections.mjs';
import { numericalSolve } from '../algebra/numerical-solver.mjs';

export const financeCommands = {
  tvmn: [4, 5, 6, 7], tvmi: [4, 5, 6, 7], tvmpv: [4, 5, 6, 7], tvmpmt: [4, 5, 6, 7], tvmfv: [4, 5, 6, 7],
  npv: [3, 4], irr: [2, 3], mirr: [4, 5], eff: [2], nom: [2],
  bal: [4, 5, 6, 7, 8, 9], sigmaint: [5, 6, 7, 8, 9, 10], sigmaprn: [5, 6, 7, 8, 9, 10],
  amorttbl: [4, 5, 6, 7, 8, 9, 10],
};

export const financeLabels = {
  tvmn: 'tvmN', tvmi: 'tvmI', tvmpv: 'tvmPV', tvmpmt: 'tvmPmt', tvmfv: 'tvmFV',
  sigmaint: 'ΣInt', sigmaprn: 'ΣPrn', amorttbl: 'amortTbl',
};

const num = (v, label = 'number') => {
  if (!numeric(v) || !Number.isFinite(real(v))) throw new TypeError('Expected a finite ' + label + '.');
  return real(v);
};

function periodicRate(annualPercent, ppy, cpy) {
  if (ppy <= 0 || cpy <= 0) throw new RangeError('PpY and CpY must be positive.');
  if (annualPercent === 0) return 0;
  const base = 1 + annualPercent / (100 * cpy);
  if (base <= 0) throw new RangeError('Interest rate is outside the valid domain.');
  return base ** (cpy / ppy) - 1;
}

function tvmResidual(n, i, pv, pmt, fv, pmtAt) {
  if (i === 0) return pv + pmt * n + fv;
  const factor = (1 + i) ** n;
  const s = pmtAt ? 1 + i : 1;
  return pv * factor + pmt * s * (factor - 1) / i + fv;
}

function solveTvmPmt(n, i, pv, fv, pmtAt) {
  if (n <= 0) throw new RangeError('N must be positive.');
  if (i === 0) return -(pv + fv) / n;
  const factor = (1 + i) ** n;
  const s = pmtAt ? 1 + i : 1;
  return -(pv * factor + fv) * i / (s * (factor - 1));
}

function amortizationSchedule(nPmt, n, annualPercent, pv, pmtArg, fvArg, ppy = 1, cpy = 1, pmtAt = 0) {
  if (!Number.isInteger(nPmt) || nPmt < 0 || nPmt > 1200) throw new RangeError('Payment number must be between 0 and 1200.');
  const i = periodicRate(annualPercent, ppy, cpy);
  const fv = fvArg ?? 0;
  const pmt = pmtArg ?? solveTvmPmt(n, i, pv, fv, pmtAt);
  let balance = pv;
  const rows = [{ n: 0, interest: 0, principal: 0, balance }];
  for (let k = 1; k <= nPmt; k++) {
    let interest = 0;
    if (pmtAt && k === 1) {
      interest = 0;
    } else if (pmtAt) {
      interest = -(balance + pmt) * i;
    } else {
      interest = -balance * i;
    }
    const principal = pmt - interest;
    balance = balance + principal;
    rows.push({ n: k, interest, principal, balance });
  }
  return rows;
}

function expandCashFlows(cf0, cfList, cfFreq) {
  if (cfList.type !== 'list' || !cfList.items.length) throw new TypeError('Expected a nonempty cash flow list.');
  if (cfFreq && (cfFreq.type !== 'list' || cfFreq.items.length !== cfList.items.length)) {
    throw new RangeError('Cash flow frequencies must match cash flow list length.');
  }
  const flows = [num(cf0, 'initial cash flow')];
  for (let i = 0; i < cfList.items.length; i++) {
    const cf = num(cfList.items[i], 'cash flow');
    const freq = cfFreq ? Number(integer(cfFreq.items[i])) : 1;
    if (freq < 0 || freq > 1000) throw new RangeError('Cash flow frequency must be between 0 and 1000.');
    for (let k = 0; k < freq; k++) flows.push(cf);
  }
  return flows;
}

export function calculateFinance(name, args) {
  if (name === 'eff' || name === 'nom') {
    const rate = num(args[0], 'interest rate');
    const cpy = num(args[1], 'compounding periods');
    if (cpy <= 0) throw new RangeError('CpY must be positive.');
    if (name === 'eff') return approximate(100 * ((1 + rate / (100 * cpy)) ** cpy - 1));
    if (1 + rate / 100 <= 0) throw new RangeError('Effective rate must exceed -100%.');
    return approximate(100 * cpy * ((1 + rate / 100) ** (1 / cpy) - 1));
  }
  if (name === 'npv') {
    const r = num(args[0], 'interest rate') / 100;
    if (r <= -1) throw new RangeError('Interest rate must exceed -100%.');
    const flows = expandCashFlows(args[1], args[2], args[3]);
    const total = flows.reduce((sum, cf, t) => sum + cf / (1 + r) ** t, 0);
    return approximate(total);
  }
  if (name === 'irr') {
    const flows = expandCashFlows(args[0], args[1], args[2]);
    const hasPos = flows.some(f => f > 0), hasNeg = flows.some(f => f < 0);
    if (!hasPos || !hasNeg) throw new RangeError('IRR requires both positive and negative cash flows.');
    const f = r => flows.reduce((sum, cf, t) => sum + cf / (1 + r) ** t, 0);
    const grid = [-0.999, -0.99, -0.95, -0.9, -0.75, -0.5, -0.25, -0.1, -0.05, 0, 0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.5, 0.75, 1, 2, 5, 10, 25, 50, 100];
    let root = null;
    for (let k = 0; k < grid.length - 1; k++) {
      let a = grid[k], b = grid[k + 1], fa = f(a), fb = f(b);
      if (fa === 0) { root = a; break; }
      if (fb === 0) { root = b; break; }
      if (Number.isFinite(fa) && Number.isFinite(fb) && (fa < 0) !== (fb < 0)) {
        for (let step = 0; step < 100; step++) {
          const m = (a + b) / 2, fm = f(m);
          if (fm === 0 || Math.abs(b - a) <= 1e-14 * Math.max(1, Math.abs(m))) { root = m; break; }
          if ((fa < 0) !== (fm < 0)) { b = m; fb = fm; } else { a = m; fa = fm; }
        }
        root ??= (a + b) / 2;
        break;
      }
    }
    if (root === null) root = numericalSolve(f, { lower: -0.9999, upper: 100, guess: 0.1 });
    if (root === null) throw new RangeError('No IRR solution found.');
    return approximate(root * 100);
  }
  if (name === 'mirr') {
    const fr = num(args[0], 'finance rate') / 100;
    const rr = num(args[1], 'reinvestment rate') / 100;
    const flows = expandCashFlows(args[2], args[3], args[4]);
    const n = flows.length - 1;
    if (n <= 0) throw new RangeError('MIRR requires at least one future cash flow.');
    const pvNeg = flows.reduce((sum, cf, t) => cf < 0 ? sum + (-cf) / (1 + fr) ** t : sum, 0);
    const fvPos = flows.reduce((sum, cf, t) => cf > 0 ? sum + cf * (1 + rr) ** (n - t) : sum, 0);
    if (pvNeg <= 0 || fvPos <= 0) throw new RangeError('MIRR requires both positive and negative cash flows.');
    return approximate(100 * ((fvPos / pvNeg) ** (1 / n) - 1));
  }
  if (name.startsWith('tvm')) {
    const [a0, a1, a2, a3, ppyArg, cpyArg, pmtAtArg] = args;
    const ppy = ppyArg ? num(ppyArg, 'PpY') : 1;
    const cpy = cpyArg ? num(cpyArg, 'CpY') : ppy;
    const pmtAt = pmtAtArg ? (num(pmtAtArg, 'PmtAt') !== 0 ? 1 : 0) : 0;
    if (name === 'tvmn') {
      const [I, pv, pmt, fv] = [a0, a1, a2, a3].map(v => num(v));
      const i = periodicRate(I, ppy, cpy);
      if (i === 0) {
        if (pmt === 0) throw new RangeError('Cannot solve for N when I=0 and Pmt=0.');
        return approximate(-(pv + fv) / pmt);
      }
      const s = pmtAt ? 1 + i : 1;
      const numVal = pmt * s - fv * i;
      const denVal = pv * i + pmt * s;
      if (numVal * denVal <= 0) throw new RangeError('No real solution for N.');
      return approximate(Math.log(numVal / denVal) / Math.log(1 + i));
    }
    if (name === 'tvmi') {
      const [n, pv, pmt, fv] = [a0, a1, a2, a3].map(v => num(v));
      const root = numericalSolve(annual => {
        try { return tvmResidual(n, periodicRate(annual, ppy, cpy), pv, pmt, fv, pmtAt); }
        catch { return NaN; }
      }, { lower: -99.9, upper: 1000, guess: 5 });
      if (root === null) throw new RangeError('No real solution for I.');
      return approximate(root);
    }
    if (name === 'tvmpv') {
      const [n, I, pmt, fv] = [a0, a1, a2, a3].map(v => num(v));
      const i = periodicRate(I, ppy, cpy);
      if (i === 0) return approximate(-(pmt * n + fv));
      const factor = (1 + i) ** n;
      const s = pmtAt ? 1 + i : 1;
      return approximate(-(pmt * s * (factor - 1) / i + fv) / factor);
    }
    if (name === 'tvmpmt') {
      const [n, I, pv, fv] = [a0, a1, a2, a3].map(v => num(v));
      return approximate(solveTvmPmt(n, periodicRate(I, ppy, cpy), pv, fv, pmtAt));
    }
    if (name === 'tvmfv') {
      const [n, I, pv, pmt] = [a0, a1, a2, a3].map(v => num(v));
      const i = periodicRate(I, ppy, cpy);
      if (i === 0) return approximate(-(pv + pmt * n));
      const factor = (1 + i) ** n;
      const s = pmtAt ? 1 + i : 1;
      return approximate(-(pv * factor + pmt * s * (factor - 1) / i));
    }
  }
  if (name === 'bal' || name === 'amorttbl') {
    const [nPmtArg, nArg, iArg, pvArg, pmtArg, fvArg, ppyArg, cpyArg, pmtAtArg] = args;
    const nPmt = Number(integer(nPmtArg));
    const rows = amortizationSchedule(
      nPmt, num(nArg), num(iArg), num(pvArg),
      pmtArg ? num(pmtArg) : undefined, fvArg ? num(fvArg) : undefined,
      ppyArg ? num(ppyArg) : 1, cpyArg ? num(cpyArg) : (ppyArg ? num(ppyArg) : 1), pmtAtArg ? num(pmtAtArg) : 0
    );
    if (name === 'bal') return approximate(rows[nPmt].balance);
    return matrix(rows.map(r => [exact(BigInt(r.n)), approximate(r.interest), approximate(r.principal), approximate(r.balance)]));
  }
  if (name === 'sigmaint' || name === 'sigmaprn') {
    const [n1Arg, n2Arg, nArg, iArg, pvArg, pmtArg, fvArg, ppyArg, cpyArg, pmtAtArg] = args;
    const n1 = Number(integer(n1Arg)), n2 = Number(integer(n2Arg));
    if (n1 < 1 || n2 < n1) throw new RangeError('Expected 1 ≤ NPmt1 ≤ NPmt2.');
    const rows = amortizationSchedule(
      n2, num(nArg), num(iArg), num(pvArg),
      pmtArg ? num(pmtArg) : undefined, fvArg ? num(fvArg) : undefined,
      ppyArg ? num(ppyArg) : 1, cpyArg ? num(cpyArg) : (ppyArg ? num(ppyArg) : 1), pmtAtArg ? num(pmtAtArg) : 0
    );
    const total = rows.slice(n1, n2 + 1).reduce((sum, r) => sum + (name === 'sigmaint' ? r.interest : r.principal), 0);
    return approximate(total);
  }
  throw new TypeError('Unknown finance command.');
}

export function solveTvmField(target, state) {
  const n = Number(state.n ?? 0);
  const i = Number(state.i ?? 0);
  const pv = Number(state.pv ?? 0);
  const pmt = Number(state.pmt ?? 0);
  const fv = Number(state.fv ?? 0);
  const ppy = Number(state.ppy ?? 12);
  const cpy = Number(state.cpy ?? 12);
  const pmtAt = Number(state.pmtAt ?? 0);
  const map = {
    n: ['tvmn', [i, pv, pmt, fv, ppy, cpy, pmtAt]],
    i: ['tvmi', [n, pv, pmt, fv, ppy, cpy, pmtAt]],
    pv: ['tvmpv', [n, i, pmt, fv, ppy, cpy, pmtAt]],
    pmt: ['tvmpmt', [n, i, pv, fv, ppy, cpy, pmtAt]],
    fv: ['tvmfv', [n, i, pv, pmt, ppy, cpy, pmtAt]],
  };
  const entry = map[target];
  if (!entry) throw new TypeError('Choose N, I%, PV, PMT, or FV to solve.');
  const res = calculateFinance(entry[0], entry[1].map(approximate));
  return Number(res.value);
}
