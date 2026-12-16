import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';

test('native/bundle.py produces valid macOS resources and runnable calculation.js', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cas-native-'));
  try {
    execFileSync('python3', ['native/bundle.py', dir], { stdio: 'pipe' });
    const calcPath = path.join(dir, 'calculation.js');
    const htmlPath = path.join(dir, 'index.html');
    assert.ok(fs.existsSync(calcPath));
    assert.ok(fs.existsSync(htmlPath));
    assert.ok(fs.existsSync(path.join(dir, 'LICENSE')));

    const context = vm.createContext({ Object, JSON, Math, Number, String, Array, Boolean, Error, TypeError, RangeError, Map, Set, RegExp, Date, Promise, console, globalThis: null });
    context.globalThis = context;
    vm.runInContext(fs.readFileSync(calcPath, 'utf8'), context);
    const out = JSON.parse(context.studyCalculate(JSON.stringify({ id: 7, source: 'expand((x+1)^2)', mode: 'exact' })));
    assert.equal(out.id, 7);
    assert.ok(!out.error, out.error);
    assert.ok(out.result);

    const html = fs.readFileSync(htmlPath, 'utf8');
    const script = html.slice(html.lastIndexOf('<script>\n') + 9, html.lastIndexOf('\n</script>'));
    assert.doesNotThrow(() => new vm.Script(script));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
