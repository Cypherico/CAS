import { compileProgram, executeProgram, traceProgram } from '../core/program-runner.mjs';
import { calculate } from '../core/engine.mjs';
import { format } from '../core/values.mjs';

const TEMPLATES = {
  if: 'If x>0 Then\n  Disp x\nElse\n  Disp -x\nEndIf',
  for: 'For i, 1, 5\n  Disp i\nEndFor',
  while: 'While n>0\n  n := n-1\nEndWhile',
  local: 'Local temp',
  disp: 'Disp ',
  return: 'Return ',
};

export function createProgramWorkspace(root, { update, storeVariable, getVariables, getSettings }) {
  const nameInput = root.querySelector('.program-name');
  const kindSelect = root.querySelector('.program-kind');
  const paramsInput = root.querySelector('.program-params');
  const libSelect = root.querySelector('.program-lib');
  const sourceEl = root.querySelector('.program-source');
  const argsInput = root.querySelector('.program-run-args');
  const outputEl = root.querySelector('.program-output');
  const statusEl = root.querySelector('[role="status"]');

  let current = { name: 'myprog', kind: 'prgm', params: [], lib: null, source: '' };
  let visible = false;

  function setStatus(msg, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.dataset.state = isError ? 'error' : 'ok';
  }

  function syncFromDom() {
    const params = paramsInput.value
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    current = {
      name: nameInput.value.trim() || 'myprog',
      kind: kindSelect.value === 'func' ? 'func' : 'prgm',
      params,
      lib: libSelect.value === 'pub' || libSelect.value === 'priv' ? libSelect.value : null,
      source: sourceEl.value,
    };
    update(current);
  }

  function checkAndStore() {
    syncFromDom();
    try {
      const compiled = compileProgram(current);
      storeVariable?.(compiled.name, compiled.value);
      setStatus(`Stored ${compiled.value.kind === 'func' ? 'Func' : 'Prgm'} "${compiled.name}(${compiled.value.params.join(', ')})" successfully.`);
      return compiled;
    } catch (error) {
      setStatus(error?.message || 'Syntax error.', true);
      return null;
    }
  }


  let debugSteps = [], debugIdx = 0;
  const debugBar = document.createElement('div');
  debugBar.className = 'debug-bar';
  debugBar.hidden = true;
  const prevStep = document.createElement('button'); prevStep.type = 'button'; prevStep.textContent = '◀ Step';
  const nextStep = document.createElement('button'); nextStep.type = 'button'; nextStep.textContent = 'Step ▶';
  const closeDbg = document.createElement('button'); closeDbg.type = 'button'; closeDbg.textContent = '×';
  const dbgInfo = document.createElement('span'); dbgInfo.className = 'debug-info';
  debugBar.append(prevStep, nextStep, dbgInfo, closeDbg);
  root.querySelector('.program-tools')?.append((() => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.progAction = 'debug'; b.textContent = 'Debug';
    return b;
  })());
  outputEl?.parentNode?.insertBefore(debugBar, outputEl);

  function renderDebugStep() {
    if (!debugSteps.length) { debugBar.hidden = true; return; }
    debugBar.hidden = false;
    const s = debugSteps[debugIdx];
    const varsText = Object.entries(s.vars).map(([k, v]) => `${k}=${v}`).join(', ');
    dbgInfo.textContent = `L${s.line}: ${s.text}` + (varsText ? `  [${varsText}]` : '');
  }
  prevStep.onclick = () => { if (debugIdx > 0) { debugIdx--; renderDebugStep(); } };
  nextStep.onclick = () => { if (debugIdx < debugSteps.length - 1) { debugIdx++; renderDebugStep(); } };
  closeDbg.onclick = () => { debugBar.hidden = true; debugSteps = []; };

  function debugProgram() {
    try {
      const { value } = compileProgram(current);
      const { steps, output, error } = traceProgram(value, [], getVariables(), getSettings());
      debugSteps = steps;
      debugIdx = 0;
      renderDebugStep();
      if (output.length && outputEl) outputEl.textContent = output.join('\n');
      setStatus(error ? 'Debug error: ' + error : `Debug: ${steps.length} step(s).`, Boolean(error));
    } catch (err) {
      setStatus(err.message, true);
    }
  }

  function runProgram() {
    const compiled = checkAndStore();
    if (!compiled) return;
    try {
      const settings = getSettings?.() ?? { mode: 'auto', angle: 'radian', complex: 'real', digits: 12 };
      const variables = getVariables?.() ?? {};
      const rawArgs = (argsInput?.value || '').trim();
      const argValues = rawArgs
        ? rawArgs.split(',').map(s => calculate({ source: s.trim(), settings, variables }).result)
        : [];
      const res = executeProgram(compiled.value, argValues, variables, settings);
      const formattedResult = format(res.result, settings.digits ?? 12, 0, false, settings);
      const lines = [...res.output, `Result: ${formattedResult}`];
      if (outputEl) outputEl.textContent = lines.join('\n');
      setStatus(`Executed ${compiled.name}(${rawArgs}).`);
    } catch (error) {
      if (outputEl) outputEl.textContent = `Error: ${error?.message || error}`;
      setStatus(error?.message || 'Runtime error.', true);
    }
  }

  function insertTemplate(key) {
    const snippet = TEMPLATES[key];
    if (!snippet || !sourceEl) return;
    const start = sourceEl.selectionStart ?? sourceEl.value.length;
    const end = sourceEl.selectionEnd ?? start;
    const prefix = start > 0 && sourceEl.value[start - 1] !== '\n' ? '\n' : '';
    sourceEl.value = sourceEl.value.slice(0, start) + prefix + snippet + sourceEl.value.slice(end);
    sourceEl.focus();
    const pos = start + prefix.length + snippet.length;
    sourceEl.setSelectionRange(pos, pos);
    syncFromDom();
  }

  nameInput?.addEventListener('change', syncFromDom);
  kindSelect?.addEventListener('change', syncFromDom);
  paramsInput?.addEventListener('change', syncFromDom);
  libSelect?.addEventListener('change', syncFromDom);
  sourceEl?.addEventListener('input', syncFromDom);

  root.querySelector('[data-prog-action="store"]')?.addEventListener('click', checkAndStore);
  root.querySelector('[data-prog-action="run"]')?.addEventListener('click', runProgram);
  root.querySelector('[data-prog-action="debug"]')?.addEventListener('click', debugProgram);
  for (const btn of root.querySelectorAll('[data-prog-template]')) {
    btn.addEventListener('click', () => insertTemplate(btn.dataset.progTemplate));
  }

  return {
    render(data) {
      visible = Boolean(data);
      root.hidden = !visible;
      if (!visible) return;
      current = {
        name: data.name || 'myprog',
        kind: data.kind === 'func' ? 'func' : 'prgm',
        params: Array.isArray(data.params) ? data.params : [],
        lib: data.lib ?? null,
        source: data.source ?? '',
      };
      if (nameInput && document.activeElement !== nameInput) nameInput.value = current.name;
      if (kindSelect && document.activeElement !== kindSelect) kindSelect.value = current.kind;
      if (paramsInput && document.activeElement !== paramsInput) paramsInput.value = current.params.join(', ');
      if (libSelect && document.activeElement !== libSelect) libSelect.value = current.lib || '';
      if (sourceEl && document.activeElement !== sourceEl) sourceEl.value = current.source;
    },
    action(name) {
      if (name === 'store') checkAndStore();
      else if (name === 'run') runProgram();
      else if (name.startsWith('template:')) insertTemplate(name.slice(9));
    },
    focus() {
      sourceEl?.focus();
    },
  };
}
