import { approximate, exact, numeric, real } from './numbers.mjs';

// Dimensions: [L (m), M (kg), T (s), I (A), Theta (K), N (mol), J (cd), Ang (rad), Info (bit)]
const D = (L = 0, M = 0, T = 0, I = 0, Th = 0, N = 0, J = 0, A = 0, B = 0) => [L, M, T, I, Th, N, J, A, B];
const addDims = (a, b, sign = 1) => a.map((v, i) => v + sign * b[i]);
const scaleDims = (a, k) => a.map(v => v * k);
const sameDims = (a, b) => a.every((v, i) => v === b[i]);
const zeroDims = a => a.every(v => v === 0);

// All standard TI-Nspire CAS unit definitions -> { factor, dims, display }
const unitTable = {
  // Length
  _m: { factor: 1, dims: D(1) },
  _km: { factor: 1000, dims: D(1) },
  _hm: { factor: 100, dims: D(1) },
  _dam: { factor: 10, dims: D(1) },
  _dm: { factor: 0.1, dims: D(1) },
  _cm: { factor: 0.01, dims: D(1) },
  _mm: { factor: 0.001, dims: D(1) },
  _µm: { factor: 1e-6, dims: D(1) },
  _μm: { factor: 1e-6, dims: D(1) },
  _um: { factor: 1e-6, dims: D(1) },
  _nm: { factor: 1e-9, dims: D(1) },
  _pm: { factor: 1e-12, dims: D(1) },
  _fm: { factor: 1e-15, dims: D(1) },
  _Å: { factor: 1e-10, dims: D(1) },
  _angstrom: { factor: 1e-10, dims: D(1) },
  _in: { factor: 0.0254, dims: D(1) },
  _ft: { factor: 0.3048, dims: D(1) },
  _yd: { factor: 0.9144, dims: D(1) },
  _mi: { factor: 1609.344, dims: D(1) },
  _nmi: { factor: 1852, dims: D(1) },
  _mil: { factor: 2.54e-5, dims: D(1) },
  _fath: { factor: 1.8288, dims: D(1) },
  _rd: { factor: 5.0292, dims: D(1) },
  _au: { factor: 149597870700, dims: D(1) },
  _ly: { factor: 9.4607304725808e15, dims: D(1) },
  _pc: { factor: 3.085677581491367e16, dims: D(1) },
  // Area
  _ha: { factor: 10000, dims: D(2) },
  _acre: { factor: 4046.8564224, dims: D(2) },
  // Volume
  _l: { factor: 0.001, dims: D(3) },
  _L: { factor: 0.001, dims: D(3) },
  _ml: { factor: 1e-6, dims: D(3) },
  _mL: { factor: 1e-6, dims: D(3) },
  _gal: { factor: 0.003785411784, dims: D(3) },
  _galUK: { factor: 0.00454609, dims: D(3) },
  _qt: { factor: 0.000946352946, dims: D(3) },
  _pt: { factor: 0.000473176473, dims: D(3) },
  _cup: { factor: 0.0002365882365, dims: D(3) },
  _ozfl: { factor: 2.95735295625e-5, dims: D(3) },
  _tbsp: { factor: 1.478676478125e-5, dims: D(3) },
  _tsp: { factor: 4.92892159375e-6, dims: D(3) },
  _bbl: { factor: 0.158987294928, dims: D(3) },
  // Time
  _s: { factor: 1, dims: D(0, 0, 1) },
  _ms: { factor: 1e-3, dims: D(0, 0, 1) },
  _µs: { factor: 1e-6, dims: D(0, 0, 1) },
  _μs: { factor: 1e-6, dims: D(0, 0, 1) },
  _us: { factor: 1e-6, dims: D(0, 0, 1) },
  _ns: { factor: 1e-9, dims: D(0, 0, 1) },
  _ps: { factor: 1e-12, dims: D(0, 0, 1) },
  _min: { factor: 60, dims: D(0, 0, 1) },
  _hr: { factor: 3600, dims: D(0, 0, 1) },
  _day: { factor: 86400, dims: D(0, 0, 1) },
  _wk: { factor: 604800, dims: D(0, 0, 1) },
  _yr: { factor: 31556925.9747, dims: D(0, 0, 1) },
  _syr: { factor: 31558149.7632, dims: D(0, 0, 1) },
  // Velocity
  _kph: { factor: 1000 / 3600, dims: D(1, 0, -1) },
  _mph: { factor: 1609.344 / 3600, dims: D(1, 0, -1) },
  _knot: { factor: 1852 / 3600, dims: D(1, 0, -1) },
  // Frequency
  _Hz: { factor: 1, dims: D(0, 0, -1) },
  _kHz: { factor: 1e3, dims: D(0, 0, -1) },
  _MHz: { factor: 1e6, dims: D(0, 0, -1) },
  _GHz: { factor: 1e9, dims: D(0, 0, -1) },
  // Mass
  _kg: { factor: 1, dims: D(0, 1) },
  _gm: { factor: 1e-3, dims: D(0, 1) },
  _mg: { factor: 1e-6, dims: D(0, 1) },
  _µg: { factor: 1e-9, dims: D(0, 1) },
  _μg: { factor: 1e-9, dims: D(0, 1) },
  _ug: { factor: 1e-9, dims: D(0, 1) },
  _tonne: { factor: 1000, dims: D(0, 1) },
  _ton: { factor: 907.18474, dims: D(0, 1) },
  _tonUK: { factor: 1016.0469088, dims: D(0, 1) },
  _lb: { factor: 0.45359237, dims: D(0, 1) },
  _oz: { factor: 0.028349523125, dims: D(0, 1) },
  _slug: { factor: 14.5939029372, dims: D(0, 1) },
  _amu: { factor: 1.6605390666e-27, dims: D(0, 1) },
  // Force
  _N: { factor: 1, dims: D(1, 1, -2) },
  _kN: { factor: 1e3, dims: D(1, 1, -2) },
  _dyn: { factor: 1e-5, dims: D(1, 1, -2) },
  _lbf: { factor: 4.4482216152605, dims: D(1, 1, -2) },
  _kgf: { factor: 9.80665, dims: D(1, 1, -2) },
  _tonf: { factor: 8896.443230521, dims: D(1, 1, -2) },
  // Pressure
  _Pa: { factor: 1, dims: D(-1, 1, -2) },
  _kPa: { factor: 1e3, dims: D(-1, 1, -2) },
  _MPa: { factor: 1e6, dims: D(-1, 1, -2) },
  _GPa: { factor: 1e9, dims: D(-1, 1, -2) },
  _bar: { factor: 1e5, dims: D(-1, 1, -2) },
  _mbar: { factor: 100, dims: D(-1, 1, -2) },
  _atm: { factor: 101325, dims: D(-1, 1, -2) },
  _mmHg: { factor: 133.322387415, dims: D(-1, 1, -2) },
  _torr: { factor: 101325 / 760, dims: D(-1, 1, -2) },
  _psi: { factor: 6894.757293168361, dims: D(-1, 1, -2) },
  _inHg: { factor: 3386.388640341, dims: D(-1, 1, -2) },
  _inH2O: { factor: 249.08891, dims: D(-1, 1, -2) },
  // Energy
  _J: { factor: 1, dims: D(2, 1, -2) },
  _kJ: { factor: 1e3, dims: D(2, 1, -2) },
  _MJ: { factor: 1e6, dims: D(2, 1, -2) },
  _cal: { factor: 4.1868, dims: D(2, 1, -2) },
  _kcal: { factor: 4186.8, dims: D(2, 1, -2) },
  _Cal: { factor: 4186.8, dims: D(2, 1, -2) },
  _Btu: { factor: 1055.05585262, dims: D(2, 1, -2) },
  _eV: { factor: 1.602176634e-19, dims: D(2, 1, -2) },
  _keV: { factor: 1.602176634e-16, dims: D(2, 1, -2) },
  _MeV: { factor: 1.602176634e-13, dims: D(2, 1, -2) },
  _erg: { factor: 1e-7, dims: D(2, 1, -2) },
  _ftlb: { factor: 1.3558179483314004, dims: D(2, 1, -2) },
  _Wh: { factor: 3600, dims: D(2, 1, -2) },
  _kWh: { factor: 3.6e6, dims: D(2, 1, -2) },
  _latm: { factor: 101.325, dims: D(2, 1, -2) },
  // Power
  _W: { factor: 1, dims: D(2, 1, -3) },
  _kW: { factor: 1e3, dims: D(2, 1, -3) },
  _MW: { factor: 1e6, dims: D(2, 1, -3) },
  _mW: { factor: 1e-3, dims: D(2, 1, -3) },
  _hp: { factor: 745.6998715822702, dims: D(2, 1, -3) },
  // Electric & Magnetic
  _A: { factor: 1, dims: D(0, 0, 0, 1) },
  _mA: { factor: 1e-3, dims: D(0, 0, 0, 1) },
  _µA: { factor: 1e-6, dims: D(0, 0, 0, 1) },
  _μA: { factor: 1e-6, dims: D(0, 0, 0, 1) },
  _coul: { factor: 1, dims: D(0, 0, 1, 1) },
  _C: { factor: 1, dims: D(0, 0, 1, 1) },
  _V: { factor: 1, dims: D(2, 1, -3, -1) },
  _mV: { factor: 1e-3, dims: D(2, 1, -3, -1) },
  _kV: { factor: 1e3, dims: D(2, 1, -3, -1) },
  _F: { factor: 1, dims: D(-2, -1, 4, 2) },
  _mF: { factor: 1e-3, dims: D(-2, -1, 4, 2) },
  _µF: { factor: 1e-6, dims: D(-2, -1, 4, 2) },
  _μF: { factor: 1e-6, dims: D(-2, -1, 4, 2) },
  _nF: { factor: 1e-9, dims: D(-2, -1, 4, 2) },
  _pF: { factor: 1e-12, dims: D(-2, -1, 4, 2) },
  _ohm: { factor: 1, dims: D(2, 1, -3, -2) },
  _Ω: { factor: 1, dims: D(2, 1, -3, -2) },
  _kΩ: { factor: 1e3, dims: D(2, 1, -3, -2) },
  _MΩ: { factor: 1e6, dims: D(2, 1, -3, -2) },
  _S: { factor: 1, dims: D(-2, -1, 3, 2) },
  _H: { factor: 1, dims: D(2, 1, -2, -2) },
  _mH: { factor: 1e-3, dims: D(2, 1, -2, -2) },
  _Wb: { factor: 1, dims: D(2, 1, -2, -1) },
  _T: { factor: 1, dims: D(0, 1, -2, -1) },
  _Gs: { factor: 1e-4, dims: D(0, 1, -2, -1) },
  // Temperature (difference/scale units; absolute offsets handled in tmpCnv)
  '_°K': { factor: 1, dims: D(0, 0, 0, 0, 1) },
  '_°C': { factor: 1, dims: D(0, 0, 0, 0, 1) },
  '_°R': { factor: 5 / 9, dims: D(0, 0, 0, 0, 1) },
  '_°F': { factor: 5 / 9, dims: D(0, 0, 0, 0, 1) },
  _K: { factor: 1, dims: D(0, 0, 0, 0, 1) },
  // Amount, Light, Radiation, Angle, Information
  _mol: { factor: 1, dims: D(0, 0, 0, 0, 0, 1) },
  _mmol: { factor: 1e-3, dims: D(0, 0, 0, 0, 0, 1) },
  _cd: { factor: 1, dims: D(0, 0, 0, 0, 0, 0, 1) },
  _lm: { factor: 1, dims: D(0, 0, 0, 0, 0, 0, 1) },
  _lx: { factor: 1, dims: D(-2, 0, 0, 0, 0, 0, 1) },
  _Bq: { factor: 1, dims: D(0, 0, -1) },
  _Gy: { factor: 1, dims: D(2, 0, -2) },
  _Sv: { factor: 1, dims: D(2, 0, -2) },
  _rad: { factor: 1, dims: D(0, 0, 0, 0, 0, 0, 0, 1) },
  _deg: { factor: Math.PI / 180, dims: D(0, 0, 0, 0, 0, 0, 0, 1) },
  _grad: { factor: Math.PI / 200, dims: D(0, 0, 0, 0, 0, 0, 0, 1) },
  _rev: { factor: 2 * Math.PI, dims: D(0, 0, 0, 0, 0, 0, 0, 1) },
  _bit: { factor: 1, dims: D(0, 0, 0, 0, 0, 0, 0, 0, 1) },
  _byte: { factor: 8, dims: D(0, 0, 0, 0, 0, 0, 0, 0, 1) },
  _kB: { factor: 8 * 1024, dims: D(0, 0, 0, 0, 0, 0, 0, 0, 1) },
  _MB: { factor: 8 * 1024 ** 2, dims: D(0, 0, 0, 0, 0, 0, 0, 0, 1) },
  _GB: { factor: 8 * 1024 ** 3, dims: D(0, 0, 0, 0, 0, 0, 0, 0, 1) },
};

// NIST 2018 physical constants from CAS Reference Guide p. 262
export const physicalConstants = {
  _c: { value: 299792458, units: [['_m', 1], ['_s', -1]] },
  _Cc: { value: 8987551792.261, units: [['_m', 1], ['_F', -1]] },
  _Fc: { value: 96485.33212, units: [['_coul', 1], ['_mol', -1]] },
  _g: { value: 9.80665, units: [['_m', 1], ['_s', -2]] },
  _Gc: { value: 6.6743e-11, units: [['_m', 3], ['_kg', -1], ['_s', -2]] },
  _h: { value: 6.62607015e-34, units: [['_J', 1], ['_s', 1]] },
  _k: { value: 1.380649e-23, units: [['_J', 1], ['_°K', -1]] },
  _m0: { value: 1.25663706127e-6, units: [['_N', 1], ['_A', -2]] },
  _mb: { value: 9.274009994e-24, units: [['_J', 1], ['_m', 2], ['_Wb', -1]] },
  _Me: { value: 9.10938371390e-31, units: [['_kg', 1]] },
  _Mm: { value: 1.883531627e-28, units: [['_kg', 1]] },
  _Mn: { value: 1.67492750058e-27, units: [['_kg', 1]] },
  _Mp: { value: 1.67262192595e-27, units: [['_kg', 1]] },
  _Na: { value: 6.02214076e23, units: [['_mol', -1]] },
  _q: { value: 1.602176634e-19, units: [['_coul', 1]] },
  _R: { value: 0.0831, units: [['_L', 1], ['_bar', 1], ['_mol', -1], ['_°K', -1]] },
  _Rb: { value: 5.29177210903e-11, units: [['_m', 1]] },
  _Rc: { value: 8.314462618, units: [['_J', 1], ['_mol', -1], ['_°K', -1]] },
  _Rdb: { value: 10973731.568160, units: [['_m', -1]] },
  _Re: { value: 2.8179403262e-15, units: [['_m', 1]] },
  _u: { value: 1.66053906893e-27, units: [['_kg', 1]] },
  _Vm: { value: 2.241396954e-2, units: [['_m', 3], ['_mol', -1]] },
  _H0: { value: 8.8541878188e-12, units: [['_F', 1], ['_m', -1]] },
  _s: { value: 5.670367e-8, units: [['_W', 1], ['_m', -2], ['_°K', -4]] },
  _f0: { value: 2.067833831e-15, units: [['_Wb', 1]] },
};

export const unitCatalogNames = [
  ...Object.keys(unitTable),
  ...Object.keys(physicalConstants),
];

const siBaseNames = ['_m', '_kg', '_s', '_A', '_°K', '_mol', '_cd', '_rad', '_bit'];

function lookupUnit(name) {
  if (Object.hasOwn(unitTable, name)) return unitTable[name];
  const lower = Object.keys(unitTable).find(key => key.toLowerCase() === name.toLowerCase());
  if (lower) return unitTable[lower];
  return null;
}

export function unitEntry(name) {
  if (Object.hasOwn(physicalConstants, name)) {
    const entry = physicalConstants[name];
    return { type: 'quantity', value: approximate(entry.value), units: entry.units };
  }
  const found = lookupUnit(name);
  if (found) {
    const canonical = Object.hasOwn(unitTable, name) ? name : Object.keys(unitTable).find(k => k.toLowerCase() === name.toLowerCase());
    return { type: 'quantity', value: exact(1n), units: [[canonical, 1]] };
  }
  // Allow user-created custom units starting with _ (treated as independent base unit).
  return { type: 'quantity', value: exact(1n), units: [[name, 1]] };
}

function signatureOf(units) {
  let factor = 1;
  let dims = D();
  const custom = new Map();
  for (const [name, power] of units) {
    if (!power) continue;
    const found = lookupUnit(name);
    if (found) {
      factor *= found.factor ** power;
      dims = addDims(dims, scaleDims(found.dims, power));
    } else {
      custom.set(name, (custom.get(name) ?? 0) + power);
    }
  }
  for (const [k, v] of custom.entries()) if (!v) custom.delete(k);
  return { factor, dims, custom };
}

function canonicalUnitsFromSig({ dims, custom }) {
  const units = [];
  dims.forEach((exp, idx) => { if (exp) units.push([siBaseNames[idx], exp]); });
  for (const [name, exp] of [...custom.entries()].sort()) units.push([name, exp]);
  return units;
}

function mergeUnits(leftUnits, rightUnits, sign = 1) {
  const map = new Map();
  for (const [u, p] of leftUnits) map.set(u, (map.get(u) ?? 0) + p);
  for (const [u, p] of rightUnits) map.set(u, (map.get(u) ?? 0) + sign * p);
  return [...map.entries()].filter(([, p]) => p !== 0);
}

export function makeQuantity(value, units) {
  const clean = units.filter(([, p]) => p !== 0);
  if (!clean.length) return value;
  return { type: 'quantity', value, units: clean };
}

export function combineQuantities(op, left, right, arithmeticFn) {
  const lq = left.type === 'quantity' ? left : { type: 'quantity', value: left, units: [] };
  const rq = right.type === 'quantity' ? right : { type: 'quantity', value: right, units: [] };
  if (!numeric(lq.value) || (op !== '^' && !numeric(rq.value))) return null;

  if (op === '*' || op === '/') {
    const units = mergeUnits(lq.units, rq.units, op === '*' ? 1 : -1);
    const val = arithmeticFn(op, lq.value, rq.value);
    return val ? makeQuantity(val, units) : null;
  }

  if (op === '^') {
    if (rq.units.length) throw new TypeError('Exponent cannot carry units.');
    if (!numeric(rq.value)) return null;
    const exp = real(rq.value);
    if (!Number.isInteger(exp)) throw new TypeError('Unit exponent must be an integer.');
    const units = lq.units.map(([u, p]) => [u, p * exp]).filter(([, p]) => p !== 0);
    const val = arithmeticFn('^', lq.value, rq.value);
    return val ? makeQuantity(val, units) : null;
  }

  if (['+', '-', '=', '≠', '<', '≤', '>', '≥'].includes(op)) {
    const ls = signatureOf(lq.units);
    const rs = signatureOf(rq.units);
    if (!sameDims(ls.dims, rs.dims) || ls.custom.size !== rs.custom.size ||
        [...ls.custom.entries()].some(([k, v]) => rs.custom.get(k) !== v)) {
      throw new RangeError('Inconsistent units.');
    }
    const lSI = real(lq.value) * ls.factor;
    const rSI = real(rq.value) * rs.factor;
    if (['=', '≠', '<', '≤', '>', '≥'].includes(op)) {
      const tol = 1e-13 * Math.max(1, Math.abs(lSI), Math.abs(rSI));
      const eq = Math.abs(lSI - rSI) <= tol;
      if (op === '=') return { type: 'boolean', value: eq };
      if (op === '≠') return { type: 'boolean', value: !eq };
      if (op === '<') return { type: 'boolean', value: lSI < rSI && !eq };
      if (op === '≤') return { type: 'boolean', value: lSI <= rSI || eq };
      if (op === '>') return { type: 'boolean', value: lSI > rSI && !eq };
      if (op === '≥') return { type: 'boolean', value: lSI >= rSI || eq };
    }
    // Convert to SI canonical units when combining different unit labels, or preserve identical units.
    const sameList = lq.units.length === rq.units.length &&
      lq.units.every(([u, p], idx) => rq.units[idx][0] === u && rq.units[idx][1] === p);
    if (sameList) {
      const sum = arithmeticFn(op, lq.value, rq.value);
      return sum ? makeQuantity(sum, lq.units) : null;
    }
    const combinedSI = op === '+' ? lSI + rSI : lSI - rSI;
    return makeQuantity(approximate(combinedSI), canonicalUnitsFromSig(ls));
  }
  return null;
}

export function convertQuantity(source, target) {
  if (source.type !== 'quantity' || target.type !== 'quantity') {
    throw new TypeError('Unit conversion requires unit expressions.');
  }
  if (!numeric(source.value) || !numeric(target.value)) {
    throw new TypeError('Unit conversion expects numeric quantities.');
  }
  const hasTemp = q => q.units.some(([u]) => ['_°C', '_°F'].includes(u));
  if (hasTemp(source) || hasTemp(target)) {
    throw new RangeError('Use tmpCnv() or ΔtmpCnv() to convert temperature units.');
  }
  const ls = signatureOf(source.units);
  const rs = signatureOf(target.units);
  if (!sameDims(ls.dims, rs.dims) || ls.custom.size !== rs.custom.size ||
      [...ls.custom.entries()].some(([k, v]) => rs.custom.get(k) !== v)) {
    throw new RangeError('Inconsistent units.');
  }
  const ratio = ls.factor / (rs.factor * real(target.value));
  const converted = real(source.value) * ratio;
  const val = source.value.type === 'exact' && Number.isInteger(converted) && Math.abs(converted) <= Number.MAX_SAFE_INTEGER
    ? exact(BigInt(Math.round(converted))) : approximate(converted);
  return makeQuantity(val, target.units);
}

const tempUnits = new Set(['_°C', '_°F', '_°K', '_°R']);

function extractTempUnit(q) {
  if (q.type !== 'quantity' || q.units.length !== 1 || q.units[0][1] !== 1 || !tempUnits.has(q.units[0][0])) {
    throw new TypeError('Expected a temperature unit (_°C, _°F, _°K, or _°R).');
  }
  return q.units[0][0];
}

export function convertTemperature(source, target, delta = false) {
  const fromUnit = extractTempUnit(source);
  const toUnit = extractTempUnit(target);
  if (!numeric(source.value)) throw new TypeError('Expected a numeric temperature.');
  const x = real(source.value);
  let out;
  if (delta) {
    const kelvinDiff = fromUnit === '_°F' || fromUnit === '_°R' ? x * 5 / 9 : x;
    out = toUnit === '_°F' || toUnit === '_°R' ? kelvinDiff * 9 / 5 : kelvinDiff;
  } else {
    let kelvin;
    if (fromUnit === '_°C') kelvin = x + 273.15;
    else if (fromUnit === '_°F') kelvin = (x - 32) * 5 / 9 + 273.15;
    else if (fromUnit === '_°R') kelvin = x * 5 / 9;
    else kelvin = x;
    if (toUnit === '_°C') out = kelvin - 273.15;
    else if (toUnit === '_°F') out = (kelvin - 273.15) * 9 / 5 + 32;
    else if (toUnit === '_°R') out = kelvin * 9 / 5;
    else out = kelvin;
  }
  const val = source.value.type === 'exact' && Number.isInteger(out) && Math.abs(out) <= 1e15
    ? exact(BigInt(Math.round(out))) : approximate(out);
  return makeQuantity(val, [[toUnit, 1]]);
}

export function formatUnits(units) {
  const num = units.filter(([, p]) => p > 0);
  const den = units.filter(([, p]) => p < 0);
  const part = ([u, p]) => p === 1 ? u : u + '^' + p;
  const numText = num.length ? num.map(part).join('*') : '1';
  if (!den.length) return numText;
  const denText = den.map(([u, p]) => part([u, -p])).join('*');
  return numText + '/' + (den.length > 1 ? '(' + denText + ')' : denText);
}

export const unitCategories = {
  Length: ['_m', '_cm', '_mm', '_km', '_in', '_ft', '_yd', '_mi'],
  Mass: ['_kg', '_g', '_mg', '_lb', '_oz', '_ton'],
  Time: ['_s', '_ms', '_min', '_hr', '_day', '_yr'],
  Area: ['_m^2', '_cm^2', '_km^2', '_ft^2', '_acre', '_ha'],
  Volume: ['_m^3', '_L', '_mL', '_gal', '_qt', '_floz'],
  Velocity: ['_m/_s', '_km/_hr', '_mi/_hr', '_ft/_s', '_knot'],
  Energy: ['_J', '_kJ', '_cal', '_kcal', '_Wh', '_kWh', '_eV'],
  Power: ['_W', '_kW', '_MW', '_hp'],
  Pressure: ['_Pa', '_kPa', '_bar', '_atm', '_psi', '_mmHg'],
  Temperature: ['_°C', '_°F', '_°K', '_°R'],
};

function parseUnitExpr(expr) {
  const parts = String(expr).split('/');
  const parseSide = (side, sign) => side.split('*').filter(Boolean).map(tok => {
    const [u, pow] = tok.split('^');
    return [u, sign * (pow ? Number(pow) : 1)];
  });
  return [...parseSide(parts[0], 1), ...(parts[1] ? parseSide(parts[1], -1) : [])];
}

export function convertUnitValue(amount, fromUnit, toUnit) {
  const numVal = Number(amount);
  if (!Number.isFinite(numVal)) throw new TypeError('Enter a finite numeric value.');
  const fromPairs = parseUnitExpr(fromUnit);
  const toPairs = parseUnitExpr(toUnit);
  const src = makeQuantity(approximate(numVal), fromPairs);
  const dst = makeQuantity(approximate(1), toPairs);
  const tempSet = new Set(['_°C', '_°F', '_°K', '_°R']);
  const out = tempSet.has(fromUnit) && tempSet.has(toUnit)
    ? convertTemperature(src, dst, false)
    : convertQuantity(src, dst);
  return real(out.value);
}
