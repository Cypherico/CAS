import { compilePython, createPythonSession } from './python.mjs';

export function createPythonWorkspace(root, update, bridge = null) {
  const editor = root.querySelector('textarea');
  const editorPane = root.querySelector('.python-editor');
  const shellPane = root.querySelector('.python-shell');
  const consoleOutput = shellPane.querySelector('pre');
  const command = shellPane.querySelector('input');
  const status = root.querySelector('[role="status"]');
  const editorButton = root.querySelector('[data-python="editor"]');
  const shellButton = root.querySelector('[data-python="shell"]');
  let canvas = shellPane.querySelector('canvas.python-canvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'python-canvas';
    canvas.width = 360;
    canvas.height = 240;
    canvas.hidden = true;
    shellPane.insertBefore(canvas, consoleOutput);
  }
  let active, runtime, showShell = false;

  let pyTrace = [], pyTraceIdx = 0;
  const pyDbgBar = document.createElement('div');
  pyDbgBar.className = 'debug-bar';
  pyDbgBar.hidden = true;
  const pyPrev = document.createElement('button'); pyPrev.type = 'button'; pyPrev.textContent = '◀ Step';
  const pyNext = document.createElement('button'); pyNext.type = 'button'; pyNext.textContent = 'Step ▶';
  const pyDbgClose = document.createElement('button'); pyDbgClose.type = 'button'; pyDbgClose.textContent = '×';
  const pyDbgInfo = document.createElement('span'); pyDbgInfo.className = 'debug-info';
  pyDbgBar.append(pyPrev, pyNext, pyDbgInfo, pyDbgClose);
  shellPane.insertBefore(pyDbgBar, consoleOutput);
  const toolsBar = root.querySelector('.python-tools');
  if (toolsBar && !toolsBar.querySelector('[data-python="debug"]')) {
    const db = document.createElement('button');
    db.type = 'button'; db.dataset.python = 'debug'; db.textContent = 'Debug';
    toolsBar.append(db);
  }
  function renderPyTrace() {
    if (!pyTrace.length) { pyDbgBar.hidden = true; return; }
    pyDbgBar.hidden = false;
    const s = pyTrace[pyTraceIdx];
    const vars = Object.entries(s.vars).map(([k, v]) => `${k}=${v}`).join(', ');
    pyDbgInfo.textContent = `Step ${pyTraceIdx + 1}/${pyTrace.length} (L${s.line})` + (vars ? ` [${vars}]` : '');
  }
  pyPrev.onclick = () => { if (pyTraceIdx > 0) { pyTraceIdx--; renderPyTrace(); } };
  pyNext.onclick = () => { if (pyTraceIdx < pyTrace.length - 1) { pyTraceIdx++; renderPyTrace(); } };
  pyDbgClose.onclick = () => { pyDbgBar.hidden = true; pyTrace = []; };


  function makeSession() {
    const opts = bridge ? bridge() : {};
    return createPythonSession(opts);
  }

  function renderCanvas(plotCommands = [], drawCommands = []) {
    if (!plotCommands.length && !drawCommands.length) return;
    canvas.hidden = false;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width, H = canvas.height;
    if (plotCommands.some(c => c.cmd === 'cls') || drawCommands.some(c => c.cmd === 'clear') || plotCommands.length) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
    }
    let xmin = -10, xmax = 10, ymin = -10, ymax = 10;
    let color = '#195e75', lineWidth = 1.5;
    let showAxes = true, titleText = '', xLabel = '', yLabel = '';
    for (const c of plotCommands) {
      if (c.cmd === 'window') [xmin, xmax, ymin, ymax] = c.args;
      if (c.cmd === 'axes') showAxes = c.args[0] !== 'off';
      if (c.cmd === 'title') titleText = c.args[0];
      if (c.cmd === 'labels') [xLabel, yLabel] = c.args;
    }
    if (plotCommands.length) {
      const pad = 28;
      const px = x => pad + (W - 2 * pad) * (x - xmin) / Math.max(1e-9, xmax - xmin);
      const py = y => H - pad - (H - 2 * pad) * (y - ymin) / Math.max(1e-9, ymax - ymin);
      if (showAxes) {
        ctx.strokeStyle = '#9aa5b1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (ymin <= 0 && ymax >= 0) { ctx.moveTo(pad, py(0)); ctx.lineTo(W - pad, py(0)); }
        if (xmin <= 0 && xmax >= 0) { ctx.moveTo(px(0), pad); ctx.lineTo(px(0), H - pad); }
        ctx.strokeRect(pad, pad, W - 2 * pad, H - 2 * pad);
        ctx.stroke();
      }
      if (titleText) { ctx.fillStyle = '#223038'; ctx.font = '12px system-ui'; ctx.fillText(titleText, W / 2 - ctx.measureText(titleText).width / 2, 16); }
      if (xLabel) { ctx.fillStyle = '#546773'; ctx.font = '11px system-ui'; ctx.fillText(xLabel, W / 2 - ctx.measureText(xLabel).width / 2, H - 6); }
      if (yLabel) { ctx.fillStyle = '#546773'; ctx.font = '11px system-ui'; ctx.fillText(yLabel, 6, 16); }
      for (const c of plotCommands) {
        if (c.cmd === 'color') color = 'rgb(' + c.args.join(',') + ')';
        if (c.cmd === 'pen') lineWidth = c.args[0] === 'thick' ? 3 : c.args[0] === 'medium' ? 2 : 1.5;
        if (c.cmd === 'line') {
          ctx.strokeStyle = color; ctx.lineWidth = lineWidth;
          ctx.beginPath(); ctx.moveTo(px(c.args[0]), py(c.args[1])); ctx.lineTo(px(c.args[2]), py(c.args[3])); ctx.stroke();
        }
        if (c.cmd === 'plot' || c.cmd === 'scatter') {
          const [xs, ys] = c.args;
          ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = lineWidth;
          if (c.cmd === 'plot' && xs.length > 1) {
            ctx.beginPath();
            xs.forEach((xv, i) => { const x0 = px(xv), y0 = py(ys[i] ?? 0); if (i === 0) ctx.moveTo(x0, y0); else ctx.lineTo(x0, y0); });
            ctx.stroke();
          }
          xs.forEach((xv, i) => { ctx.beginPath(); ctx.arc(px(xv), py(ys[i] ?? 0), 3, 0, Math.PI * 2); ctx.fill(); });
        }
        if (c.cmd === 'text_at') {
          ctx.fillStyle = color; ctx.font = '12px system-ui';
          ctx.fillText(c.args[1], pad + 6, pad + 14 + (c.args[0] - 1) * 16);
        }
      }
    }
    for (const c of drawCommands) {
      if (c.cmd === 'set_color') color = 'rgb(' + c.args.join(',') + ')';
      if (c.cmd === 'set_pen') lineWidth = c.args[0] === 'thick' ? 3 : c.args[0] === 'medium' ? 2 : 1.5;
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = lineWidth;
      if (c.cmd === 'draw_line') { ctx.beginPath(); ctx.moveTo(c.args[0], c.args[1]); ctx.lineTo(c.args[2], c.args[3]); ctx.stroke(); }
      if (c.cmd === 'draw_rect') ctx.strokeRect(...c.args);
      if (c.cmd === 'fill_rect') ctx.fillRect(...c.args);
      if (c.cmd === 'draw_circle') { ctx.beginPath(); ctx.arc(c.args[0], c.args[1], c.args[2], 0, Math.PI * 2); ctx.stroke(); }
      if (c.cmd === 'fill_circle') { ctx.beginPath(); ctx.arc(c.args[0], c.args[1], c.args[2], 0, Math.PI * 2); ctx.fill(); }
      if (c.cmd === 'draw_text') { ctx.font = '13px system-ui'; ctx.fillText(c.args[2], c.args[0], c.args[1]); }
    }
  }

  function append(text) {
    consoleOutput.textContent = (consoleOutput.textContent + text).slice(-48000);
    consoleOutput.scrollTop = consoleOutput.scrollHeight;
  }

  function view(shell) {
    showShell = shell;
    editorPane.hidden = shell;
    shellPane.hidden = !shell;
    editorButton.setAttribute('aria-pressed', String(!shell));
    shellButton.setAttribute('aria-pressed', String(shell));
  }

  const focus = () => (showShell ? command : editor).focus();
  function location(error) {
    return (error.line ? 'Line ' + error.line + ' · ' : '') + error.message;
  }

  function writeResult(result) {
    append(result.output);
    renderCanvas(result.plotCommands, result.drawCommands);
    if (result.error) append(result.error.name + ': ' + location(result.error) + '\n');
  }

  function action(name) {
    if (name === 'editor' || name === 'shell') { view(name === 'shell'); focus(); return; }
    if (name === 'clear') { consoleOutput.textContent = ''; canvas.hidden = true; return; }
    if (name === 'reset') { runtime = makeSession(); consoleOutput.textContent = ''; canvas.hidden = true; return; }
    if (!['run', 'check', 'debug'].includes(name)) return;
    let program;
    status.textContent = '';
    try { program = compilePython(editor.value, { modules: Object.keys(bridge?.()?.modules ?? {}) }); }
    catch (error) {
      view(false);
      status.textContent = 'SyntaxError: ' + location(error);
      const start = editor.value.split('\n').slice(0, Math.max(0, (error.line ?? 1) - 1))
        .reduce((offset, line) => offset + line.length + 1, 0);
      editor.setSelectionRange(start, start + (editor.value.slice(start).split('\n')[0]?.length ?? 0));
      focus();
      return;
    }
    if (name === 'check') { status.textContent = 'Syntax checked. Program saved in the document.'; return; }
    runtime = makeSession();
    canvas.hidden = true;
    view(true);
    const res = runtime.run(program, false, { trace: name === 'debug' });
    writeResult(res);
    if (name === 'debug' && res.trace?.length) { pyTrace = res.trace; pyTraceIdx = 0; renderPyTrace(); } else { pyTrace = []; pyDbgBar.hidden = true; }
    focus();
  }

  function insert(text, offset = text.length) {
    const field = showShell ? command : editor;
    focus();
    const start = field.selectionStart, end = field.selectionEnd;
    if (field.value.length - (end - start) + text.length > field.maxLength) return;
    field.setRangeText(text, start, end, 'end');
    field.setSelectionRange(start + offset, start + offset);
    if (!showShell) update(editor.value);
  }

  function submit() {
    const source = command.value.trim();
    if (!source) return;
    command.value = '';
    append('>>> ' + source + '\n');
    try { writeResult(runtime.run(compilePython(source), true)); }
    catch (error) { append('SyntaxError: ' + location(error) + '\n'); }
  }

  function indent() {
    if (showShell) return;
    const before = editor.value.slice(0, editor.selectionStart).split('\n').at(-1);
    const spaces = before.match(/^ */)[0].length + (before.trimEnd().endsWith(':') ? 4 : 0);
    insert('\n' + ' '.repeat(spaces));
  }

  root.addEventListener('click', event => {
    const name = event.target.closest('button')?.dataset.python;
    if (name) action(name);
  });
  root.querySelector('form').addEventListener('submit', event => { event.preventDefault(); submit(); });
  editor.addEventListener('input', () => { status.textContent = ''; update(editor.value); });
  root.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && ['r', 'b'].includes(key)) {
      event.preventDefault();
      action(key === 'r' ? 'run' : 'check');
    } else if (event.target === editor && !event.altKey && !event.metaKey && !event.ctrlKey) {
      if (event.key === 'Enter') { event.preventDefault(); indent(); }
      if (event.key === 'Tab' && !event.shiftKey) { event.preventDefault(); insert('    '); }
    }
  });

  return {
    action, insert, focus,
    get shell() { return showShell; },
    edit(key) {
      const field = showShell ? command : editor;
      if (key === 'enter' || key === 'approximate') { if (showShell) submit(); else indent(); return true; }
      if (key === 'tab' && !showShell) { insert('    '); return true; }
      if (key.startsWith('move:') || key.startsWith('history:')) {
        const direction = key.endsWith('-1') ? -1 : 1;
        const start = field.selectionStart, end = field.selectionEnd;
        let next;
        if (key.startsWith('move:')) {
          next = direction < 0 ? start - (start === end ? 1 : 0) : end + (start === end ? 1 : 0);
        } else {
          const before = field.value.slice(0, start).split('\n');
          const row = before.length - 1 + direction, lines = field.value.split('\n');
          if (row < 0 || row >= lines.length) return true;
          next = lines.slice(0, row).reduce((sum, line) => sum + line.length + 1, 0) +
            Math.min(lines[row].length, before.at(-1).length);
        }
        field.setSelectionRange(Math.max(0, next), Math.max(0, next));
        focus();
        return true;
      }
      if (key !== 'delete' && key !== 'clear-entry') return false;
      if (key === 'clear-entry') field.value = '';
      else field.setRangeText('', Math.max(0, field.selectionStart - (field.selectionStart === field.selectionEnd ? 1 : 0)),
        field.selectionEnd, 'end');
      if (!showShell) update(editor.value);
      focus();
      return true;
    },
    render(program, id) {
      root.hidden = !program;
      if (!program) { active = undefined; return; }
      if (id !== active) {
        active = id;
        runtime = createPythonSession();
        consoleOutput.textContent = command.value = status.textContent = '';
        view(false);
      }
      if (editor.value !== program.source) editor.value = program.source;
    },
  };
}
