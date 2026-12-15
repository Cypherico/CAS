import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('geometry toolbar and workspace wire midpoint, bisector, perp, parallel, and area tools', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  for (const tool of ['measure-area', 'midpoint', 'perp-bisector', 'perp-line', 'parallel-line']) {
    assert.ok(html.includes(`data-geom-tool="${tool}"`), `Missing button for ${tool}`);
  }
  const gw = fs.readFileSync('src/ui/geometry-workspace.mjs', 'utf8');
  assert.ok(!gw.includes('pointById(current.objects,'), 'pointById should not be called with objects first');
  assert.ok(gw.includes("m.kind === 'area'"));
});

test('geometry toolbar includes Snap-to-Grid toggle', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  assert.ok(html.includes('data-geom="toggle-snap"'));
  const gw = fs.readFileSync('src/ui/geometry-workspace.mjs', 'utf8');
  assert.ok(gw.includes("name === 'toggle-snap'"));
});
