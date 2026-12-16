const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function createGeometryWorkspace(root, { update }) {
  const svg = root.querySelector('.geometry-canvas');
  const statusEl = root.querySelector('[role="status"]');
  const toolButtons = [...root.querySelectorAll('[data-geom-tool]')];
  const axesBtn = root.querySelector('[data-geom="toggle-axes"]');
  const snapBtn = root.querySelector('[data-geom="toggle-snap"]');

  let current = { objects: [], axes: true, grid: true, measurements: [] };
  let activeTool = 'point';
  let pendingPoints = [];
  let dragPointId = null;
  let pointerWorld = null;
  let snapToGrid = false;
  const view = { xMin: -10, xMax: 10, yMin: -6.5, yMax: 6.5 };

  function svgPoint(event) {
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    const nx = (event.clientX - rect.left) / rect.width;
    const ny = (event.clientY - rect.top) / rect.height;
    const step = snapToGrid ? 2 : 20;
    return {
      x: Math.round((view.xMin + nx * (view.xMax - view.xMin)) * step) / step,
      y: Math.round((view.yMax - ny * (view.yMax - view.yMin)) * step) / step,
    };
  }

  function toScreen(pt) {
    return { x: pt.x, y: -pt.y };
  }

  function nextLabel(objects) {
    const used = new Set(objects.filter(o => o.kind === 'point').map(o => o.label));
    for (const ch of LETTERS) if (!used.has(ch)) return ch;
    let i = 1;
    while (used.has('P' + i)) i++;
    return 'P' + i;
  }

  function nextId(prefix, objects) {
    let i = objects.length + 1;
    const used = new Set(objects.map(o => o.id));
    while (used.has(prefix + i)) i++;
    return prefix + i;
  }

  function findNearPoint(world, objects = current.objects) {
    const threshold = 0.55;
    let best = null, bestDist = threshold;
    for (const obj of objects) {
      if (obj.kind !== 'point') continue;
      const d = Math.hypot(obj.x - world.x, obj.y - world.y);
      if (d < bestDist) { bestDist = d; best = obj; }
    }
    return best;
  }

  function pointById(id, objects = current.objects) {
    return objects.find(o => o.kind === 'point' && o.id === id);
  }

  function distToSegment(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  }

  function findNearObject(world) {
    const pt = findNearPoint(world);
    if (pt) return pt;
    for (const obj of current.objects) {
      if (obj.kind === 'segment' || obj.kind === 'vector') {
        const a = pointById(obj.a), b = pointById(obj.b);
        if (a && b && distToSegment(world, a, b) < 0.4) return obj;
      } else if (obj.kind === 'circle') {
        const c = pointById(obj.center), e = pointById(obj.edge);
        if (c && e) {
          const r = Math.hypot(e.x - c.x, e.y - c.y);
          if (Math.abs(Math.hypot(world.x - c.x, world.y - c.y) - r) < 0.45) return obj;
        }
      }
    }
    return null;
  }

  function recomputeConstraints(objects) {
    const pts = new Map(objects.filter(o => o.kind === 'point').map(o => [o.id, { ...o }]));
    for (let pass = 0; pass < 3; pass++) {
      for (const pt of pts.values()) {
        if (!pt.constraint) continue;
        const c = pt.constraint;
        const pa = pts.get(c.a), pb = pts.get(c.b);
        if (!pa || !pb) continue;
        if (c.kind === 'midpoint') {
          pt.x = (pa.x + pb.x) / 2;
          pt.y = (pa.y + pb.y) / 2;
        } else if (c.kind === 'perp-bisector-dir') {
          const pm = pts.get(c.m);
          if (pm) {
            pt.x = pm.x - (pb.y - pa.y);
            pt.y = pm.y + (pb.x - pa.x);
          }
        } else if (c.kind === 'perp-dir') {
          const pc = pts.get(c.c);
          if (pc) {
            pt.x = pc.x - (pb.y - pa.y);
            pt.y = pc.y + (pb.x - pa.x);
          }
        } else if (c.kind === 'parallel-dir') {
          const pc = pts.get(c.c);
          if (pc) {
            pt.x = pc.x + (pb.x - pa.x);
            pt.y = pc.y + (pb.y - pa.y);
          }
        }
      }
    }
    return objects.map(o => o.kind === 'point' ? (pts.get(o.id) ?? o) : o);
  }

  function cascadeDeletePoint(pointId, objects, measurements) {
    const removedPts = new Set([pointId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const o of objects) {
        if (o.kind === 'point' && o.constraint && !removedPts.has(o.id)) {
          const c = o.constraint;
          if (removedPts.has(c.a) || removedPts.has(c.b) || (c.c && removedPts.has(c.c)) || (c.m && removedPts.has(c.m))) {
            removedPts.add(o.id);
            changed = true;
          }
        }
      }
    }
    const nextObjects = objects.filter(o => {
      if (o.kind === 'point') return !removedPts.has(o.id);
      if (removedPts.has(o.a) || removedPts.has(o.b) || removedPts.has(o.center) || removedPts.has(o.edge)) return false;
      if (Array.isArray(o.points) && o.points.some(p => removedPts.has(p))) return false;
      return true;
    });
    const nextMeasurements = (measurements || []).filter(m =>
      !removedPts.has(m.a) && !removedPts.has(m.b) && (!m.c || !removedPts.has(m.c))
    );
    return { objects: nextObjects, measurements: nextMeasurements };
  }

  function commit(next) {
    current = { ...next, objects: recomputeConstraints(next.objects || []) };
    update(current);
    renderCanvas();
  }

  function setTool(tool) {
    activeTool = tool;
    pendingPoints = [];
    for (const btn of toolButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.geomTool === tool));
    }
    const hints = {
      select: 'Drag any point to move constructions.',
      point: 'Click canvas to place a point.',
      segment: 'Click two points to create a segment.',
      line: 'Click two points to create a line.',
      ray: 'Click start point, then direction point.',
      vector: 'Click tail, then head of vector.',
      circle: 'Click center, then a point on the circle.',
      triangle: 'Click three vertices to create a triangle.',
      'measure-length': 'Click two points to measure distance.',
      'measure-angle': 'Click three points (A, vertex B, C) to measure angle.',
      'measure-area': 'Click three vertices (A, B, C) to measure area and perimeter.',
      midpoint: 'Click two points to construct their midpoint.',
      'perp-bisector': 'Click two points to construct their perpendicular bisector.',
      'perp-line': 'Click two line points, then a point for the perpendicular line.',
      'parallel-line': 'Click two line points, then a point for the parallel line.',
      delete: 'Click a point or shape to delete it.',
    };
    statusEl.textContent = hints[tool] ?? '';
    renderCanvas();
  }

  function createEl(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function computeMeasurementText(m) {
    if (m.kind === 'length') {
      const a = pointById(m.a), b = pointById(m.b);
      if (!a || !b) return null;
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      return `${a.label}${b.label} = ${d.toFixed(2)}`;
    }
    if (m.kind === 'angle') {
      const a = pointById(m.a), b = pointById(m.b), c = pointById(m.c);
      if (!a || !b || !c) return null;
      const v1x = a.x - b.x, v1y = a.y - b.y;
      const v2x = c.x - b.x, v2y = c.y - b.y;
      const n1 = Math.hypot(v1x, v1y), n2 = Math.hypot(v2x, v2y);
      if (!n1 || !n2) return null;
      const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (n1 * n2)));
      const deg = (Math.acos(cos) * 180) / Math.PI;
      return `∠${a.label}${b.label}${c.label} = ${deg.toFixed(1)}°`;
    }
    if (m.kind === 'area') {
      const a = pointById(m.a), b = pointById(m.b), c = pointById(m.c);
      if (!a || !b || !c) return null;
      const area = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
      const perim = Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - b.x, c.y - b.y) + Math.hypot(a.x - c.x, a.y - c.y);
      return `△${a.label}${b.label}${c.label}: Area=${area.toFixed(2)}, P=${perim.toFixed(2)}`;
    }
    return null;
  }

  function renderCanvas() {
    svg.setAttribute('viewBox', `${view.xMin} ${-view.yMax} ${view.xMax - view.xMin} ${view.yMax - view.yMin}`);
    svg.replaceChildren();
    axesBtn.setAttribute('aria-pressed', String(Boolean(current.axes)));

    if (current.grid) {
      const g = createEl('g', { class: 'geom-grid' });
      for (let x = Math.ceil(view.xMin); x <= Math.floor(view.xMax); x++) {
        g.append(createEl('line', { x1: x, y1: -view.yMax, x2: x, y2: -view.yMin }));
      }
      for (let y = Math.ceil(view.yMin); y <= Math.floor(view.yMax); y++) {
        g.append(createEl('line', { x1: view.xMin, y1: -y, x2: view.xMax, y2: -y }));
      }
      svg.append(g);
    }

    if (current.axes) {
      const ax = createEl('g', { class: 'geom-axes' });
      ax.append(createEl('line', { x1: view.xMin, y1: 0, x2: view.xMax, y2: 0 }));
      ax.append(createEl('line', { x1: 0, y1: -view.yMax, x2: 0, y2: -view.yMin }));
      svg.append(ax);
    }

    const shapesGroup = createEl('g', { class: 'geom-shapes' });
    for (const obj of current.objects) {
      if (obj.kind === 'polygon') {
        const pts = (obj.points || []).map(id => pointById(id)).filter(Boolean);
        if (pts.length >= 3) {
          shapesGroup.append(createEl('polygon', {
            class: 'geom-polygon',
            points: pts.map(p => `${p.x},${-p.y}`).join(' '),
          }));
        }
      } else if (obj.kind === 'circle') {
        const c = pointById(obj.center), e = pointById(obj.edge);
        if (c && e) {
          const r = Math.hypot(e.x - c.x, e.y - c.y);
          shapesGroup.append(createEl('circle', { class: 'geom-circle', cx: c.x, cy: -c.y, r }));
        }
      } else if (obj.kind === 'segment') {
        const a = pointById(obj.a), b = pointById(obj.b);
        if (a && b) shapesGroup.append(createEl('line', { class: 'geom-line', x1: a.x, y1: -a.y, x2: b.x, y2: -b.y }));
      } else if (obj.kind === 'line' || obj.kind === 'ray') {
        const a = pointById(obj.a), b = pointById(obj.b);
        if (a && b) {
          const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
          if (len > 1e-6) {
            const ux = dx / len, uy = dy / len;
            const p1 = obj.kind === 'line' ? { x: a.x - ux * 40, y: a.y - uy * 40 } : a;
            const p2 = { x: a.x + ux * 40, y: a.y + uy * 40 };
            shapesGroup.append(createEl('line', { class: 'geom-line', x1: p1.x, y1: -p1.y, x2: p2.x, y2: -p2.y }));
          }
        }
      } else if (obj.kind === 'vector') {
        const a = pointById(obj.a), b = pointById(obj.b);
        if (a && b) {
          shapesGroup.append(createEl('line', { class: 'geom-vector', x1: a.x, y1: -a.y, x2: b.x, y2: -b.y }));
          const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
          if (len > 0.25) {
            const ux = dx / len, uy = dy / len;
            const px = -uy, py = ux;
            const tip = toScreen(b);
            const left = toScreen({ x: b.x - ux * 0.45 + px * 0.2, y: b.y - uy * 0.45 + py * 0.2 });
            const right = toScreen({ x: b.x - ux * 0.45 - px * 0.2, y: b.y - uy * 0.45 - py * 0.2 });
            shapesGroup.append(createEl('polygon', {
              class: 'geom-arrow',
              points: `${tip.x},${tip.y} ${left.x},${left.y} ${right.x},${right.y}`,
            }));
          }
        }
      }
    }

    if (pendingPoints.length && pointerWorld) {
      const p0 = pointById(pendingPoints[0]);
      if (p0) {
        if (activeTool === 'circle') {
          const r = Math.hypot(pointerWorld.x - p0.x, pointerWorld.y - p0.y);
          shapesGroup.append(createEl('circle', { class: 'geom-preview', cx: p0.x, cy: -p0.y, r }));
        } else if (['segment', 'line', 'ray', 'vector', 'triangle'].includes(activeTool)) {
          shapesGroup.append(createEl('line', {
            class: 'geom-preview', x1: p0.x, y1: -p0.y, x2: pointerWorld.x, y2: -pointerWorld.y,
          }));
        }
      }
    }
    svg.append(shapesGroup);

    const ptsGroup = createEl('g', { class: 'geom-points' });
    for (const obj of current.objects) {
      if (obj.kind !== 'point') continue;
      const selected = pendingPoints.includes(obj.id);
      ptsGroup.append(createEl('circle', {
        class: selected ? 'geom-point selected' : 'geom-point',
        cx: obj.x, cy: -obj.y, r: 0.2,
      }));
      const label = createEl('text', { class: 'geom-label', x: obj.x + 0.28, y: -obj.y - 0.28 });
      label.textContent = obj.label;
      ptsGroup.append(label);
    }
    svg.append(ptsGroup);

    const measurements = (current.measurements || []).map(computeMeasurementText).filter(Boolean);
    if (measurements.length) {
      const mGroup = createEl('g', { class: 'geom-measurements' });
      measurements.forEach((text, idx) => {
        const t = createEl('text', { x: view.xMin + 0.45, y: -view.yMax + 0.65 + idx * 0.6 });
        t.textContent = text;
        mGroup.append(t);
      });
      svg.append(mGroup);
    }
  }

  function ensurePoint(world, objects) {
    const existing = findNearPoint(world, objects);
    if (existing) return { point: existing, objects };
    const pt = { id: nextId('p', objects), kind: 'point', x: world.x, y: world.y, label: nextLabel(objects) };
    return { point: pt, objects: [...objects, pt] };
  }

  svg.addEventListener('pointerdown', event => {
    const world = svgPoint(event);
    if (activeTool === 'select') {
      const pt = findNearPoint(world);
      if (pt) {
        if (pt.constraint) {
          statusEl.textContent = `${pt.label} is a constructed point; drag its defining points.`;
          return;
        }
        dragPointId = pt.id;
        svg.setPointerCapture(event.pointerId);
      }
      return;
    }
    if (activeTool === 'delete') {
      const target = findNearObject(world);
      if (!target) return;
      let objects;
      let measurements = current.measurements || [];
      if (target.kind === 'point') {
        ({ objects, measurements } = cascadeDeletePoint(target.id, current.objects, measurements));
      } else {
        objects = current.objects.filter(o => o.id !== target.id);
      }
      commit({ ...current, objects, measurements });
      return;
    }
    if (activeTool === 'point') {
      const { objects } = ensurePoint(world, current.objects);
      commit({ ...current, objects });
      return;
    }

    const { point, objects } = ensurePoint(world, current.objects);
    if (objects !== current.objects) {
      current = { ...current, objects };
    }
    pendingPoints = [...pendingPoints, point.id];

    if (['segment', 'line', 'ray', 'vector', 'circle'].includes(activeTool) && pendingPoints.length === 2) {
      const [a, b] = pendingPoints;
      if (a !== b) {
        const shape = activeTool === 'circle'
          ? { id: nextId('s', current.objects), kind: 'circle', center: a, edge: b }
          : { id: nextId('s', current.objects), kind: activeTool, a, b };
        pendingPoints = [];
        commit({ ...current, objects: [...current.objects, shape] });
        return;
      }
      pendingPoints = [a];
    } else if (activeTool === 'triangle' && pendingPoints.length === 3) {
      const [a, b, c] = pendingPoints;
      if (new Set([a, b, c]).size === 3) {
        const poly = { id: nextId('s', current.objects), kind: 'polygon', points: [a, b, c] };
        pendingPoints = [];
        commit({ ...current, objects: [...current.objects, poly] });
        return;
      }
      pendingPoints = pendingPoints.slice(0, 2);
    } else if (activeTool === 'measure-length' && pendingPoints.length === 2) {
      const [a, b] = pendingPoints;
      pendingPoints = [];
      if (a !== b) {
        const measurements = [...(current.measurements || []), { kind: 'length', a, b }];
        commit({ ...current, measurements });
        return;
      }
    } else if (activeTool === 'measure-area' && pendingPoints.length === 3) {
      const [a, b, c] = pendingPoints;
      pendingPoints = [];
      if (new Set([a, b, c]).size === 3) {
        const measurements = [...(current.measurements || []), { kind: 'area', a, b, c }];
        commit({ ...current, measurements });
        return;
      }
    } else if (activeTool === 'measure-angle' && pendingPoints.length === 3) {
      const [a, b, c] = pendingPoints;
      pendingPoints = [];
      if (new Set([a, b, c]).size === 3) {
        const measurements = [...(current.measurements || []), { kind: 'angle', a, b, c }];
        commit({ ...current, measurements });
        return;
      }
    } else if (activeTool === 'midpoint' && pendingPoints.length === 2) {
      const [a, b] = pendingPoints;
      pendingPoints = [];
      const pa = pointById(a, current.objects), pb = pointById(b, current.objects);
      if (pa && pb && a !== b) {
        const m = {
          id: nextId('p', current.objects), kind: 'point',
          x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2,
          label: nextLabel(current.objects),
          constraint: { kind: 'midpoint', a, b },
        };
        commit({ ...current, objects: [...current.objects, m] });
        return;
      }
    } else if (activeTool === 'perp-bisector' && pendingPoints.length === 2) {
      const [a, b] = pendingPoints;
      pendingPoints = [];
      const pa = pointById(a, current.objects), pb = pointById(b, current.objects);
      if (pa && pb && a !== b) {
        const dx = pb.x - pa.x, dy = pb.y - pa.y;
        if (Math.hypot(dx, dy) < 1e-9) {
          statusEl.textContent = 'Select two distinct non-coincident points.';
          renderCanvas();
          return;
        }
        const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
        const mId = nextId('p', current.objects);
        const mPt = { id: mId, kind: 'point', x: mx, y: my, label: nextLabel(current.objects), constraint: { kind: 'midpoint', a, b } };
        const objs1 = [...current.objects, mPt];
        const qId = nextId('p', objs1);
        const qPt = { id: qId, kind: 'point', x: mx - dy, y: my + dx, label: nextLabel(objs1), constraint: { kind: 'perp-bisector-dir', a, b, m: mId } };
        const objs2 = [...objs1, qPt];
        const ln = { id: nextId('s', objs2), kind: 'line', a: mId, b: qId };
        commit({ ...current, objects: [...objs2, ln] });
        return;
      }
    } else if ((activeTool === 'perp-line' || activeTool === 'parallel-line') && pendingPoints.length === 3) {
      const [a, b, c] = pendingPoints;
      pendingPoints = [];
      const pa = pointById(a, current.objects), pb = pointById(b, current.objects), pc = pointById(c, current.objects);
      if (pa && pb && pc && a !== b) {
        const dx = pb.x - pa.x, dy = pb.y - pa.y;
        if (Math.hypot(dx, dy) < 1e-9) {
          statusEl.textContent = 'Reference line points cannot be coincident.';
          renderCanvas();
          return;
        }
        const nx = activeTool === 'perp-line' ? -dy : dx;
        const ny = activeTool === 'perp-line' ? dx : dy;
        const qId = nextId('p', current.objects);
        const cKind = activeTool === 'perp-line' ? 'perp-dir' : 'parallel-dir';
        const qPt = { id: qId, kind: 'point', x: pc.x + nx, y: pc.y + ny, label: nextLabel(current.objects), constraint: { kind: cKind, a, b, c } };
        const objs = [...current.objects, qPt];
        const ln = { id: nextId('s', objs), kind: 'line', a: c, b: qId };
        commit({ ...current, objects: [...objs, ln] });
        return;
      }
    }
    renderCanvas();
  });

  svg.addEventListener('pointermove', event => {
    const world = svgPoint(event);
    pointerWorld = world;
    if (dragPointId) {
      const objects = recomputeConstraints(current.objects.map(o => o.id === dragPointId ? { ...o, x: world.x, y: world.y } : o));
      current = { ...current, objects };
      renderCanvas();
      return;
    }
    if (pendingPoints.length) renderCanvas();
  });

  svg.addEventListener('pointerup', () => {
    if (dragPointId) {
      dragPointId = null;
      commit(current);
    }
  });

  function transformPoints(fn) {
    const objects = current.objects.map(o => (o.kind === 'point' && !o.constraint) ? { ...o, ...fn(o) } : o);
    commit({ ...current, objects });
  }

  function action(name) {
    if (name === 'toggle-axes') {
      commit({ ...current, axes: !current.axes, grid: !current.axes });
    } else if (name === 'toggle-snap') {
      snapToGrid = !snapToGrid;
      if (snapBtn) snapBtn.setAttribute('aria-pressed', String(snapToGrid));
      statusEl.textContent = snapToGrid ? 'Snap to 0.5 grid enabled.' : 'Snap to grid disabled.';
    } else if (name === 'clear') {
      pendingPoints = [];
      commit({ ...current, objects: [], measurements: [] });
    } else if (name === 'reflect-x') {
      transformPoints(p => ({ x: p.x, y: -p.y }));
    } else if (name === 'reflect-y') {
      transformPoints(p => ({ x: -p.x, y: p.y }));
    } else if (name === 'translate') {
      transformPoints(p => ({ x: p.x + 2, y: p.y + 1 }));
    } else if (name === 'rotate-90') {
      transformPoints(p => ({ x: -p.y, y: p.x }));
    } else if (name === 'dilate-2') {
      transformPoints(p => ({ x: p.x * 2, y: p.y * 2 }));
    } else {
      setTool(name);
    }
  }

  root.addEventListener('click', event => {
    const toolBtn = event.target.closest('[data-geom-tool]');
    if (toolBtn) { setTool(toolBtn.dataset.geomTool); return; }
    const actBtn = event.target.closest('[data-geom]');
    if (actBtn) action(actBtn.dataset.geom);
  });

  setTool('point');

  return {
    render(geometryData) {
      root.hidden = !geometryData;
      if (!geometryData || geometryData === current) return;
      current = {
        objects: geometryData.objects ?? [],
        axes: geometryData.axes ?? true,
        grid: geometryData.grid ?? true,
        measurements: geometryData.measurements ?? [],
      };
      pendingPoints = [];
      renderCanvas();
    },
    focus() { svg.focus(); },
    action,
  };
}
