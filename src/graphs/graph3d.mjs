import { calculate } from '../core/engine.mjs';
import { approximate, real } from '../core/numbers.mjs';
import { parse } from '../core/parser.mjs';

export const emptyGraph3d = () => ({
  expressions: ['', '', '', ''],
  window: { xMin: -5, xMax: 5, yMin: -5, yMax: 5, zMin: -5, zMax: 5 },
  view: { azimuth: 35, elevation: 25, grid: 16, wireframe: false, zoom: 1 },
});

export function normalizeAzimuth3d(az) {
  return ((az % 360) + 360) % 360;
}

export function validGraph3d(g) {
  if (!g || typeof g !== 'object' || Array.isArray(g)) return false;
  if (!Array.isArray(g.expressions) || g.expressions.length < 1 || g.expressions.length > 4 ||
    !g.expressions.every(s => typeof s === 'string' && s.length <= 2048)) return false;
  const w = g.window;
  if (!w || typeof w !== 'object') return false;
  for (const k of ['xMin', 'xMax', 'yMin', 'yMax', 'zMin', 'zMax']) {
    if (typeof w[k] !== 'number' || !Number.isFinite(w[k])) return false;
  }
  if (w.xMin >= w.xMax || w.yMin >= w.yMax || w.zMin >= w.zMax) return false;
  const v = g.view;
  if (!v || typeof v !== 'object' ||
    typeof v.azimuth !== 'number' || !Number.isFinite(v.azimuth) ||
    typeof v.elevation !== 'number' || !Number.isFinite(v.elevation) ||
    !Number.isInteger(v.grid) || v.grid < 6 || v.grid > 32) return false;
  if (v.wireframe !== undefined && typeof v.wireframe !== 'boolean') return false;
  if (v.zoom !== undefined && (typeof v.zoom !== 'number' || !Number.isFinite(v.zoom) || v.zoom <= 0 || v.zoom > 10)) return false;
  return true;
}

export function projectPoint3d(x, y, z, window, view, width, height) {
  const nx = 2 * (x - window.xMin) / (window.xMax - window.xMin) - 1;
  const ny = 2 * (y - window.yMin) / (window.yMax - window.yMin) - 1;
  const nz = 2 * (z - window.zMin) / (window.zMax - window.zMin) - 1;

  const az = (view.azimuth * Math.PI) / 180;
  const el = (view.elevation * Math.PI) / 180;
  const ca = Math.cos(az), sa = Math.sin(az);
  const ce = Math.cos(el), se = Math.sin(el);

  // Rotate around Z (azimuth), then tilt around X (elevation)
  const x1 = nx * ca - ny * sa;
  const y1 = nx * sa + ny * ca;
  const z1 = nz;

  const y2 = y1 * ce - z1 * se;
  const z2 = y1 * se + z1 * ce;

  const dist = 4.2;
  const camZoom = Math.max(0.25, Math.min(4, Number(view?.zoom) || 1));
  const scale = Math.min(width, height) * 0.34 * camZoom * (dist / (dist - y2 * 0.55));
  return {
    sx: width / 2 + x1 * scale,
    sy: height / 2 - z2 * scale,
    depth: y2,
  };
}

const surfaceCache = new Map();
const SURFACE_CACHE_LIMIT = 32;
const SURFACE_CACHE_MAX_POINTS = 32768;
let surfaceCachePoints = 0;

export function clearSurfaceCache3d() {
  surfaceCache.clear();
  surfaceCachePoints = 0;
}

function isCacheableSurfaceExpr(expr) {
  return !/\b(?:rand|randInt|randNorm|randBin|randSamp|randPoly|getTime|sto)\b|:=|→/i.test(expr);
}

function cloneSurfaceRows(rows) {
  return rows.map(row => row.map(pt => ({ x: pt.x, y: pt.y, z: pt.z })));
}

export function zoomView3d(view, factor) {
  const cur = Number(view?.zoom) || 1;
  const next = Math.max(0.25, Math.min(4, cur * (Number(factor) || 1)));
  return { ...view, zoom: next };
}

export function zoomWindow3d(w, factor) {
  const scale = Math.max(0.2, Math.min(5, Number(factor) || 1));
  const span = (a, b) => {
    const mid = (a + b) / 2;
    const half = Math.max(1e-4, Math.min(5e5, ((b - a) / 2) * scale));
    return [mid - half, mid + half];
  };
  const [xMin, xMax] = span(w.xMin, w.xMax);
  const [yMin, yMax] = span(w.yMin, w.yMax);
  const [zMin, zMax] = span(w.zMin, w.zMax);
  return { xMin, xMax, yMin, yMax, zMin, zMax };
}

export function sampleSurface3d(expr, window, grid = 16, variables = {}, settings = {}) {
  const trimmed = String(expr ?? '').trim();
  if (!trimmed) return [];
  const canCache = (!variables || Object.keys(variables).length === 0) && isCacheableSurfaceExpr(trimmed);
  const cacheKey = canCache
    ? JSON.stringify([
        trimmed,
        window.xMin,
        window.xMax,
        window.yMin,
        window.yMax,
        grid,
        settings?.angle ?? 'radian',
        settings?.mode ?? 'exact',
        settings?.complexFormat ?? 'real',
      ])
    : null;
  if (cacheKey && surfaceCache.has(cacheKey)) {
    const hit = surfaceCache.get(cacheKey);
    surfaceCache.delete(cacheKey);
    surfaceCache.set(cacheKey, hit);
    return cloneSurfaceRows(hit.rows);
  }
  const ast = parse(trimmed);
  const rows = [];
  for (let i = 0; i <= grid; i++) {
    const x = window.xMin + (window.xMax - window.xMin) * (i / grid);
    const row = [];
    for (let j = 0; j <= grid; j++) {
      const y = window.yMin + (window.yMax - window.yMin) * (j / grid);
      let z = NaN;
      try {
        const res = calculate({
          source: trimmed,
          variables: { ...variables, x: approximate(x), y: approximate(y) },
          settings,
        }, ast).result;
        const val = real(res);
        if (Number.isFinite(val)) z = val;
      } catch {}
      row.push({ x, y, z });
    }
    rows.push(row);
  }
  if (cacheKey) {
    const pts = (grid + 1) * (grid + 1);
    while ((surfaceCache.size >= SURFACE_CACHE_LIMIT || surfaceCachePoints + pts > SURFACE_CACHE_MAX_POINTS) && surfaceCache.size > 0) {
      const oldestKey = surfaceCache.keys().next().value;
      const oldest = surfaceCache.get(oldestKey);
      surfaceCache.delete(oldestKey);
      surfaceCachePoints -= oldest.pts;
    }
    surfaceCache.set(cacheKey, { rows: cloneSurfaceRows(rows), pts });
    surfaceCachePoints += pts;
  }
  return rows;
}

export function buildMeshFaces3d(gridRows, window, view, width, height, hueOffset = 0, wireframe = Boolean(view?.wireframe)) {
  if (!gridRows.length) return [];
  const projected = gridRows.map(row => row.map(pt =>
    Number.isFinite(pt.z)
      ? { ...projectPoint3d(pt.x, pt.y, Math.max(window.zMin, Math.min(window.zMax, pt.z)), window, view, width, height), z: pt.z }
      : null));
  const faces = [];
  for (let i = 0; i < projected.length - 1; i++) {
    for (let j = 0; j < projected[i].length - 1; j++) {
      const p00 = projected[i][j];
      const p10 = projected[i + 1][j];
      const p11 = projected[i + 1][j + 1];
      const p01 = projected[i][j + 1];
      if (!p00 || !p10 || !p11 || !p01) continue;
      const depth = (p00.depth + p10.depth + p11.depth + p01.depth) / 4;
      const zAvg = (p00.z + p10.z + p11.z + p01.z) / 4;
      const t = Math.max(0, Math.min(1, (zAvg - window.zMin) / (window.zMax - window.zMin)));
      const hue = (220 - t * 180 + hueOffset + 360) % 360;
      faces.push({
        depth,
        points: `${p00.sx.toFixed(1)},${p00.sy.toFixed(1)} ${p10.sx.toFixed(1)},${p10.sy.toFixed(1)} ${p11.sx.toFixed(1)},${p11.sy.toFixed(1)} ${p01.sx.toFixed(1)},${p01.sy.toFixed(1)}`,
        fill: wireframe ? 'none' : `hsla(${hue.toFixed(0)}, 68%, 58%, 0.82)`,
        stroke: wireframe ? `hsla(${hue.toFixed(0)}, 68%, 42%, 0.88)` : '#24344044',
      });
    }
  }
  faces.sort((a, b) => a.depth - b.depth);
  return faces;
}
