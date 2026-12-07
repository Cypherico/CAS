import { exact } from '../core/numbers.mjs';
import { combine, list, operation, symbol, truth, zero } from '../core/values.mjs';

const zeroValue = exact(0n);
const unit = exact(1n);
const negative = value => value.op === '-' ? combine('-', value.right, value.left) : combine('-', zeroValue, value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function relation(op, left, right) {
  return same(left, right) ? truth(op === '=') : combine(op, left, right);
}

function clauses(op, ...conditions) {
  const identity = op === 'and';
  if (conditions.some(value => value.type === 'boolean' && value.value !== identity)) return truth(!identity);
  return conditions.filter(value => value.type !== 'boolean')
    .reduce((result, value) => result ? operation(op, result, value) : value, null) ?? truth(identity);
}

const all = (...conditions) => clauses('and', ...conditions);
const any = (...conditions) => clauses('or', ...conditions);
function zeroRelation(op, value) {
  if (value.op === '*') {
    if (value.left.type === 'exact' && !zero(value.left)) return zeroRelation(op, value.right);
    if (value.right.type === 'exact' && !zero(value.right)) return zeroRelation(op, value.left);
  }
  return value.op === '-' ? relation(op, value.left, value.right) : relation(op, value, zeroValue);
}
const nonzero = value => zeroRelation('≠', value);
const vanishes = value => zeroRelation('=', value);

function linearTerms(value, variables) {
  const fieldCount = variables.length + 1;
  const constant = value => [value, ...Array(variables.length).fill(zeroValue)];
  const fixed = terms => terms.slice(1).every(zero);
  if (value.type === 'exact') return constant(value);
  if (value.type === 'symbol') {
    const index = variables.indexOf(value.name);
    return index >= 0 ? Array.from({ length: fieldCount }, (_, i) => i === index + 1 ? unit : zeroValue) : constant(value);
  }
  if (value.type === 'constant' && ['pi', 'e'].includes(value.name)) return constant(value);
  if (value.type === 'operation') {
    const { op } = value;
    const a = linearTerms(value.left, variables);
    const b = linearTerms(value.right, variables);
    if (op === '+' || op === '-') return a.map((item, i) => combine(op, item, b[i]));
    if (op === '*' && fixed(a)) return b.map(item => combine('*', item, a[0]));
    if (op === '*' && fixed(b)) return a.map(item => combine('*', item, b[0]));
    if (op === '/' && fixed(b) && b[0].type === 'exact') return a.map(item => combine('/', item, b[0]));
    if (op === '^' && fixed(a) && fixed(b) && b[0].type === 'exact' && b[0].d === '1' && BigInt(b[0].n) > 0n) {
      return constant(combine('^', a[0], b[0]));
    }
  }
  throw new TypeError('Expected a linear equation with supported coefficients.');
}

function symbolicSystem(rows, variables, asList) {
  const [x, y] = variables.map(symbol);
  const divide = (numerator, denominator) => combine('/', numerator, denominator);
  const product = (a, b) => combine('*', a, b);
  const difference = (a, b) => combine('-', a, b);
  const assignment = (variable, coefficient, target) => {
    const present = nonzero(coefficient);
    const branch = present.type === 'boolean' && !present.value ? present
      : all(present, operation('=', variable, divide(target, coefficient)));
    return any(branch, all(vanishes(coefficient), vanishes(target)));
  };
  const unique = (values, condition) => {
    if (condition.type === 'boolean') {
      if (!condition.value) throw new TypeError('The system has no unique solution.');
      return list(values);
    }
    return operation('|', list(values), condition);
  };
  if (rows.length === 1 && variables.length === 1) {
    const [[a, t]] = rows;
    return asList ? unique(zero(a) ? [] : [divide(t, a)], nonzero(a)) : assignment(x, a, t);
  }
  if (rows.length !== 2 || variables.length !== 2) {
    throw new TypeError('Symbolic coefficients currently require a one-variable equation or a two-by-two linear system.');
  }
  const [[a, b, t], [c, d, s]] = rows;
  let diagonal;
  if (zero(b) && zero(c)) diagonal = [a, d, t, s];
  else if (zero(a) && zero(d)) diagonal = [c, b, s, t];
  else if (same(a, c) && same(b, negative(d))) {
    diagonal = [product(exact(2n), a), product(exact(2n), b), combine('+', t, s), difference(t, s)];
  } else if (same(a, negative(c)) && same(b, d)) {
    diagonal = [product(exact(2n), a), product(exact(2n), b), difference(t, s), combine('+', t, s)];
  }
  if (diagonal) {
    const [left, right, first, second] = diagonal;
    if (asList) return unique(zero(left) || zero(right) ? [] : [divide(first, left), divide(second, right)], all(nonzero(left), nonzero(right)));
    return all(assignment(x, left, first), assignment(y, right, second));
  }

  const determinant = difference(product(a, d), product(b, c));
  const dx = difference(product(t, d), product(b, s));
  const dy = difference(product(a, s), product(t, c));
  const invertible = nonzero(determinant);
  const solutions = zero(determinant) ? [] : [divide(dx, determinant), divide(dy, determinant)];
  if (asList) return unique(solutions, invertible);
  const fullRank = solutions.length ? all(invertible, operation('=', x, solutions[0]), operation('=', y, solutions[1])) : truth(false);
  const rowsWithPivots = [
    [a, x, b, y, t], [b, y, a, x, t], [c, x, d, y, s], [d, y, c, x, s],
  ];
  const rankOne = rowsWithPivots.map(([pivot, variable, other, free, target], index) => {
    if (zero(pivot)) return truth(false);
    const preceding = rowsWithPivots.slice(0, index).map(([value]) => vanishes(value));
    return all(...preceding, nonzero(pivot), operation('=', variable, divide(difference(target, product(other, free)), pivot)));
  });
  const singular = all(vanishes(determinant), vanishes(dx), vanishes(dy), any(...rankOne));
  const rankZero = all(...rowsWithPivots.map(([pivot]) => vanishes(pivot)), vanishes(t), vanishes(s));
  return any(fullRank, singular, rankZero);
}

export function linearSystem(equations, variables, asList) {
  const size = variables.length;
  if (size === 0 || size > 12 || equations.length === 0 || equations.length > 12) {
    throw new RangeError('Linear systems support up to 12 equations and 12 variables.');
  }
  if (!asList && size !== equations.length) throw new TypeError('Supply one variable for each equation.');
  const rows = equations.map(equation => {
    if (equation.type === 'boolean') return [...Array(size).fill(zeroValue), equation.value ? zeroValue : unit];
    if (equation.type !== 'operation' || equation.op !== '=') throw new TypeError('Expected a system of equations.');
    const residual = combine('-', equation.left, equation.right);
    const [constant, ...coefficients] = linearTerms(residual, variables);
    return [...coefficients, negative(constant)];
  });
  if (rows.some(row => row.slice(0, size).some(value => value.type !== 'exact'))) return symbolicSystem(rows, variables, asList);

  const pivots = [];
  for (let column = 0; column < size && pivots.length < rows.length; column++) {
    const rank = pivots.length;
    const pivot = rows.findIndex((row, index) => index >= rank && !zero(row[column]));
    if (pivot < 0) continue;
    [rows[pivot], rows[rank]] = [rows[rank], rows[pivot]];
    const scale = rows[rank][column];
    rows[rank] = rows[rank].map(item => combine('/', item, scale));
    for (const [i, row] of rows.entries()) {
      if (i === rank || zero(row[column])) continue;
      rows[i] = row.map((item, j) => combine('-', item, combine('*', row[column], rows[rank][j])));
    }
    pivots.push(column);
  }
  const compatibility = all(...rows.filter(row => row.slice(0, size).every(zero)).map(row => vanishes(row[size])));
  if (compatibility.type === 'boolean' && !compatibility.value) {
    if (asList) throw new TypeError('The system has no solution.');
    return truth(false);
  }
  if (asList && pivots.length !== size) throw new TypeError('The system has no unique solution.');
  if (asList) {
    const result = list(rows.slice(0, size).map(row => row[size]));
    return compatibility.type === 'boolean' ? result : operation('|', result, compatibility);
  }
  const solution = pivots.map((column, index) => {
    const row = rows[index];
    let result = row[size];
    for (const [i, name] of variables.entries()) {
      if (!pivots.includes(i) && !zero(row[i])) result = combine('-', result, combine('*', row[i], symbol(name)));
    }
    return operation('=', symbol(variables[column]), result);
  });
  return all(...solution, compatibility);
}

export function splitEquations(node) {
  if (node.type === 'list') return node.items;
  if (node.type === 'call' && node.name === 'system') return node.args;
  if (node.type === 'binary' && node.op === 'and') {
    const ordered = [];
    const collect = entry => {
      if (entry.type === 'binary' && entry.op === 'and') {
        collect(entry.left);
        collect(entry.right);
      } else ordered.push(entry);
    };
    collect(node);
    return ordered;
  }
  return [node];
}
