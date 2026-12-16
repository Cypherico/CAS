import { sheetAnalysisTitles } from './sheet-stats.mjs';
import { approximate, numeric, real } from '../core/numbers.mjs';
import {
  columnLetter, sheetWidth, sheetHeight, validListName, dataModel, statsColumn, columnQuickStats,
  moveSheetColumn, insertSheetCell, insertSheetRow, insertSheetColumn, deleteSheetColumn,
  generateSequenceValues, evaluateCaptureValue, parseCsvToSheetCells, exportSheetToCsv,
} from './data.mjs';
import { calculate } from '../core/engine.mjs';
import { parse } from '../core/parser.mjs';
import { format } from '../core/values.mjs';
import { graphDisplay } from '../graphs/graph.mjs';

function element(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createSheet(root, update, quickGraph, graphBridge = null) {
  const quickStatsBar = element('div', { class: 'sheet-quick-stats', 'aria-live': 'polite' });
  const note = element('output', { role: 'status' });
  const layout = element('div', { class: 'sheet-layout' });
  const scroller = element('div', { class: 'sheet-scroll' });
  const table = element('table', { 'aria-label': 'Lists & Spreadsheet' });
  scroller.append(table);
  const fnTablePane = element('aside', { class: 'sheet-function-table', hidden: '' });
  layout.append(scroller, fnTablePane);
  const dialog = element('dialog');
  const form = element('form');
  dialog.append(form);
  root.append(layout, quickStatsBar, note, dialog);
  table.addEventListener('focusin', event => { const col = event.target?.dataset?.key?.[0]; if (col) updateQuickStats(col); });
  function updateQuickStats(colKey) {
    const key = (colKey && /^[a-p]$/i.test(colKey)) ? colKey.toLowerCase() : (active?.dataset?.key?.[0] ?? selected[0] ?? 'a');
    if (!values || !key) { quickStatsBar.textContent = ''; return; }
    const stats = columnQuickStats(values, page, key);
    const colLabel = key.toUpperCase();
    if (!stats) {
      quickStatsBar.textContent = `Col ${colLabel}: —`;
      return;
    }
    const fmtNum = v => Number.isFinite(v) ? Number(v.toPrecision(settings?.digits ?? 6)).toString() : '—';
    quickStatsBar.textContent = `Col ${colLabel} · n=${stats.count} · Σ=${fmtNum(stats.sum)} · x̄=${fmtNum(stats.mean)} · Med=${fmtNum(stats.median)} · min=${fmtNum(stats.min)} · max=${fmtNum(stats.max)}`;
  }
  let sheet, values, settings, page, active, anchor, selected = [], selectedRow = 0, selectedRange = null, count = 24;

  function field(kind, key, label, value) {
    const input = element('input', { 'data-kind': kind, 'data-key': key, 'aria-label': label,
      autocomplete: 'off', spellcheck: 'false', maxlength: kind === 'names' ? 24 : 2048 });
    input.value = value ?? '';
    return input;
  }

  function inSelectedRange(key) {
    if (!selectedRange || !key) return false;
    const col = key.charCodeAt(0), row = Number(key.slice(1));
    return col >= selectedRange.minCol && col <= selectedRange.maxCol &&
      row >= selectedRange.minRow && row <= selectedRange.maxRow;
  }

  function showSelection() {
    for (const column of table.querySelectorAll('[data-column]')) {
      const chosen = selected.includes(column.dataset.column);
      column.classList.toggle('sheet-column-selected', chosen);
      const button = column.querySelector('button');
      if (button) button.setAttribute('aria-pressed', String(chosen));
    }
    for (const row of table.tBodies[0]?.rows ?? []) {
      row.classList.toggle('sheet-row-selected', Number(row.dataset.row) === selectedRow);
      for (const input of row.querySelectorAll('input[data-kind="cells"]')) {
        input.parentElement.classList.toggle('sheet-range-selected', inSelectedRange(input.dataset.key));
      }
    }
  }

  function selectColumns(column, extend) {
    selectedRow = 0;
    if (!extend || !anchor) anchor = column;
    const low = Math.min(anchor.charCodeAt(0), column.charCodeAt(0));
    const high = Math.max(anchor.charCodeAt(0), column.charCodeAt(0));
    selected = Array.from({ length: high - low + 1 }, (_, i) => String.fromCharCode(low + i));
    showSelection();
    updateQuickStats(selected[0]);
  }

  function draw() {
    const focus = active?.dataset;
    const refocus = root.contains(document.activeElement) && document.activeElement === active;
    table.replaceChildren();
    const header = table.createTHead();
    const names = header.insertRow(), formulas = header.insertRow();
    names.append(element('th', { scope: 'col' }));
    formulas.append(element('th', { scope: 'row' }, '='));
    for (let col = 0; col < sheetWidth; col++) {
      const letter = columnLetter(col), key = letter.toLowerCase();
      const heading = element('th', { scope: 'col', 'data-column': key });
      const colWidth = sheet.widths?.[key];
      if (colWidth) heading.style.width = colWidth + 'px';
      const selector = element('button', { type: 'button', 'aria-label': 'Select column ' + letter }, letter);
      selector.onclick = event => selectColumns(key, event.shiftKey);
      selector.onkeydown = event => {
        if (!event.shiftKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        const next = col + (event.key === 'ArrowLeft' ? -1 : 1);
        if (next < 0 || next >= sheetWidth) return;
        event.preventDefault();
        const nextKey = columnLetter(next).toLowerCase();
        selectColumns(nextKey, true);
        table.querySelector('th[data-column="' + nextKey + '"] button').focus();
      };
      heading.append(selector);
      if (sheet.captures?.[key]) {
        const capBtn = element('button', {
          type: 'button',
          class: 'sheet-capture-btn',
          title: 'Capture ' + sheet.captures[key].expr + ' (' + sheet.captures[key].mode + ')',
        }, sheet.captures[key].mode === 'automatic' ? '⟳' : '⊕');
        capBtn.onclick = () => captureToColumn(key);
        heading.append(capBtn);
      }
      heading.append(field('names', key, 'Column ' + letter + ' name', sheet.names[key]));
      names.append(heading);
      const formula = field('formulas', key, 'Column ' + letter + ' formula', sheet.formulas[key]);
      formula.readOnly = Boolean(statsColumn(sheet, key));
      formula.title = values.errors.get(page + ':' + key) ?? '';
      const formulaCell = formulas.insertCell();
      formulaCell.dataset.column = key;
      formulaCell.append(formula);
    }
    table.createTBody();
    appendRows(1);
    if (sheet.widths) {
      for (const input of table.querySelectorAll('td[data-column] input, th[data-column] input')) {
        const col = input.closest('[data-column]')?.dataset.column;
        if (col && sheet.widths[col]) input.style.width = sheet.widths[col] + 'px';
      }
    }
    renderFunctionTable();
    active = focus && table.querySelector('[data-kind="' + focus.kind + '"][data-key="' + focus.key + '"]');
    if (refocus) active?.focus();
    extendViewport();
    updateQuickStats(active?.dataset?.key?.[0] ?? selected[0]);
  }

  function appendRows(start) {
    const body = table.tBodies[0];
    for (let row = start; row <= count; row++) {
      const line = body.insertRow();
      line.dataset.row = row;
      line.append(element('th', { scope: 'row' }, row));
      for (let col = 0; col < sheetWidth; col++) {
        const letter = columnLetter(col), key = letter.toLowerCase() + row;
        const value = values.read(page, key);
        const error = values.errors.get(page + ':' + key);
        const display = error ? 'Error' : value.type !== 'undef' ?
          (value.type === 'string' ? value.value : format(value, settings.digits)) : sheet.cells[key] === '_' ? '_' : '';
        const input = field('cells', key, letter + row, display);
        input.title = error ?? '';
        input.readOnly = Boolean(sheet.formulas[key[0]] || statsColumn(sheet, key[0]));
        const cell = line.insertCell();
        cell.dataset.column = key[0];
        cell.append(input);
      }
    }
    showSelection();
  }

  function grow() {
    if (!sheet || root.hidden || count >= sheetHeight) return;
    const start = count + 1;
    count = Math.min(count + 24, sheetHeight);
    appendRows(start);
  }
  function extendViewport() {
    if (!sheet || root.hidden || !scroller.clientHeight || !table.tBodies.length) return;
    while (count < sheetHeight && scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120) grow();
  }
  scroller.addEventListener('scroll', extendViewport);
  new ResizeObserver(extendViewport).observe(scroller);

  function commit(input, source = input.value) {
    const { kind, key } = input.dataset;
    if (input.readOnly) return;
    const text = source.trim();
    const next = kind === 'names' ? text.toLowerCase() : text;
    if (next && kind === 'names' && (!validListName(next) ||
        (values.owners.has(next) && sheet.names[key] !== next))) {
      note.textContent = 'Use a unique list name, such as time or distance.';
      input.value = sheet.names[key] ?? '';
      return;
    }
    if ((sheet[kind][key] ?? '') === next) return;
    const updated = { ...sheet[kind] };
    if (next) updated[key] = next;
    else delete updated[key];
    note.textContent = '';
    update({ ...sheet, [kind]: updated });
  }

  function focusCell(kind, key) {
    table.querySelector('[data-kind="' + kind + '"][data-key="' + key + '"]')?.focus();
  }
  root.addEventListener('focusin', event => {
    if (!event.target.dataset.kind) return;
    if (event.target !== active) { selected = []; selectedRow = 0; anchor = undefined; showSelection(); }
    active = event.target;
    const { kind, key } = active.dataset;
    if (!active.readOnly) active.value = sheet[kind][key] ?? '';
    active.select();
  });
  root.addEventListener('focusout', event => {
    if (!event.target.dataset.kind || !sheet || !table.contains(event.target)) return;
    const origin = page;
    const input = event.target, source = input.value;
    queueMicrotask(() => {
      if (page === origin && sheet && table.contains(input)) commit(input, source);
    });
    // Restore the calculated value even when the source was unchanged.
    if (table.contains(event.target) && event.target.dataset.kind === 'cells') {
      const value = values.read(page, event.target.dataset.key);
      event.target.value = event.target.title ? 'Error' : value.type === 'undef' ?
        (event.target.value === '_' ? '_' : '') : value.type === 'string' ? value.value : format(value, settings.digits);
    }
  });
  table.addEventListener('keydown', event => {
    const input = event.target;
    if (!input.dataset.kind) return;
    if (event.key === 'Escape') {
      input.value = sheet[input.dataset.kind][input.dataset.key] ?? '';
      input.blur();
    }
    if (['Enter', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      move(event.key === 'ArrowUp' ? -1 : 1);
    }
  });
  function move(step) {
    if (!active) return;
    const { kind, key } = active.dataset;
    const row = kind === 'names' ? -1 : kind === 'formulas' ? 0 : Number(key.slice(1));
    const next = Math.max(-1, Math.min(sheetHeight, row + step));
    commit(active);
    if (next >= count - 4) grow();
    focusCell(next < 0 ? 'names' : next === 0 ? 'formulas' : 'cells', key[0] + (next > 0 ? next : ''));
  }

  table.addEventListener('paste', event => {
    if (event.target.dataset.kind !== 'cells' || event.target.readOnly) return;
    const text = event.clipboardData.getData('text/plain');
    if (!/[\t\r\n]/.test(text)) return;
    event.preventDefault();
    const start = event.target.dataset.key;
    const col = start.charCodeAt(0) - 97, row = Number(start.slice(1));
    const cells = { ...sheet.cells };
    for (const [dy, line] of text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').slice(0, sheetHeight - row + 1).entries()) {
      for (const [dx, value] of line.split('\t').slice(0, sheetWidth - col).entries()) {
        const column = columnLetter(col + dx).toLowerCase();
        if (sheet.formulas[column] || statsColumn(sheet, column)) continue;
        const key = column + (row + dy);
        if (value.trim()) cells[key] = value.trim().slice(0, 2048);
        else delete cells[key];
      }
      count = Math.max(count, row + dy);
    }
    update({ ...sheet, cells });
  });
  function graphSelection() {
    const columns = selected.length ? selected : active ? [active.dataset.key[0]] : [];
    if (!columns.length || columns.length > 2 || columns.some(column => !sheet.names[column])) {
      note.textContent = 'Select one or two adjacent named columns.';
      return;
    }
    quickGraph({ x: sheet.names[columns[0]], y: sheet.names[columns[1]] ?? '' });
  };

  function wizard(title, fields, submit) {
    const heading = element('h2', {}, title);
    const error = element('output', { role: 'status' });
    form.replaceChildren(heading);
    for (const [key, label, value = '', required = true] of fields) {
      const row = element('label', {}, label + ' ');
      const input = element('input', { name: key, spellcheck: 'false', autocomplete: 'off', maxlength: '48' });
      input.required = required;
      input.value = value;
      row.append(input);
      form.append(row);
    }
    const buttons = element('div', { class: 'dialog-actions' });
    const ok = element('button', { type: 'submit' }, 'OK');
    const cancel = element('button', { type: 'button' }, 'Cancel');
    cancel.onclick = () => dialog.close();
    buttons.append(ok, cancel);
    form.append(error, buttons);
    form.onsubmit = event => {
      event.preventDefault();
      try {
        const afterClose = submit(Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim().toLowerCase()])));
        dialog.close();
        afterClose?.();
      } catch (failure) { error.textContent = failure.message; }
    };
    dialog.showModal();
    form.querySelector('input')?.select();
  }

  const currentColumn = () => selected[0] ?? active?.dataset.key[0] ?? 'a';
  function busy(column) {
    return Boolean(sheet.names[column] || sheet.formulas[column] || statsColumn(sheet, column) ||
      Object.keys(sheet.cells).some(key => key[0] === column));
  }

  function firstFreePair() {
    const free = Array.from({ length: sheetWidth - 1 }, (_, i) => columnLetter(i).toLowerCase())
      .find((column, i) => !busy(column) && !busy(columnLetter(i + 1).toLowerCase()));
    return free ? free + '[]' : '';
  }

  function storeStatistics(destination, request) {
    const first = destination.trim().toLowerCase().replace(/\[\]$/, '');
    if (!/^[a-o]$/.test(first)) throw new Error('Choose two adjacent result columns, starting at a[] through o[].');
    const second = String.fromCharCode(first.charCodeAt(0) + 1);
    if (!sheet.statistics?.[first] && (busy(first) || busy(second))) throw new Error('Choose two empty columns for the results.');
    const references = request.kind === 'inference' ? request.args : [request.x, request.y, request.frequency];
    const destinationPattern = new RegExp('\\b[' + first + second + '](?:\\[\\]|[1-9]\\d*\\b)', 'i');
    if (references.some(source => destinationPattern.test(source))) throw new Error('The input and result columns must differ.');
    values.analyze(page, request);
    update({ ...sheet, statistics: { ...sheet.statistics, [first]: request } });
    return () => focusCell('cells', first + '1');
  }

  function statistics(kind) {
    const title = sheetAnalysisTitles[kind];
    const first = currentColumn(), next = String.fromCharCode(Math.min(112, first.charCodeAt(0) + 1));
    wizard(title, [
      ['x', kind === 'one' ? 'X1 List' : 'X List', first + '[]'],
      ...(kind === 'one' ? [] : [['y', 'Y List', (selected[1] ?? next) + '[]']]),
      ['frequency', 'Frequency List', '', false], ['destination', '1st Result', firstFreePair()],
    ], ({ x, y = '', frequency, destination }) => storeStatistics(destination, { kind, x, y, frequency }));
  }

  function goTo(address) {
    const key = address.toLowerCase();
    if (!/^[a-p][1-9]\d{0,2}$/.test(key) || Number(key.slice(1)) > sheetHeight) {
      throw new Error('Enter a cell address from A1 to P' + sheetHeight + '.');
    }
    while (Number(key.slice(1)) > count) grow();
    return () => focusCell('cells', key);
  }

  function fill() {
    const key = active?.dataset.kind === 'cells' ? active.dataset.key : '';
    const source = sheet.cells[key];
    if (!source) { note.textContent = 'Select a cell containing the value or formula to fill.'; return; }
    const row = Number(key.slice(1));
    wizard('Fill', [['end', 'Last Cell', key[0] + Math.min(row + 1, sheetHeight)]], ({ end }) => {
      const last = Number(end.slice(1));
      if (!/^[a-p][1-9]\d{0,2}$/.test(end) || end[0] !== key[0] || last <= row || last > sheetHeight) {
        throw new Error('Choose a cell below the source in the same column.');
      }
      const cells = { ...sheet.cells };
      for (let target = row + 1; target <= last; target++) {
        cells[key[0] + target] = !source.startsWith('=') ? source : source.replace(
          /"(?:[^"\\]|\\.)*"|\b([a-p])([1-9]\d{0,2})\b/gi,
          (match, column, reference) => column ? column + (Number(reference) + target - row) : match);
      }
      update({ ...sheet, cells });
    });
  }

  function sortColumns() {
    const columns = selected.length ? selected : [currentColumn()];
    if (columns.some(column => sheet.formulas[column] || statsColumn(sheet, column))) {
      note.textContent = 'Select columns with manually entered values to sort.';
      return;
    }
    wizard('Sort', [['key', 'Sort By', columns[0]], ['order', 'Order', 'Ascending']], ({ key, order }) => {
      if (!columns.includes(key) || !['ascending', 'descending'].includes(order)) {
        throw new Error('Choose a selected column and Ascending or Descending.');
      }
      const cells = { ...sheet.cells };
      const last = Math.max(0, ...Object.keys(cells).filter(key => columns.includes(key[0])).map(key => Number(key.slice(1))));
      const rows = Array.from({ length: last }, (_, i) => {
        const row = i + 1;
        const value = values.read(page, key + row);
        if (value.type !== 'undef' && (!numeric(value) || !Number.isFinite(real(value)))) {
          throw new Error('The sort column must contain numbers.');
        }
        return { row, number: value.type === 'undef' ? null : real(value) };
      });
      const sign = order === 'ascending' ? 1 : -1;
      rows.sort((a, b) => a.number === null ? (b.number === null ? 0 : 1) :
        b.number === null ? -1 : sign * (a.number - b.number));
      for (const [index, { row }] of rows.entries()) for (const column of columns) {
        const value = sheet.cells[column + row];
        const destination = column + (index + 1);
        if (value === undefined) delete cells[destination];
        else cells[destination] = value;
      }
      update({ ...sheet, cells });
    });
  }

  function nextEmptyRow(col) {
    for (let r = 1; r <= sheetHeight; r++) {
      if (sheet.cells[col + r] === undefined) return r;
    }
    return null;
  }

  function captureToColumn(col) {
    const cap = sheet.captures?.[col];
    if (!cap) return;
    if (sheet.formulas?.[col] || statsColumn(sheet, col)) {
      note.textContent = 'Cannot capture into a formula or statistics column.';
      return;
    }
    const row = nextEmptyRow(col);
    if (!row) { note.textContent = 'Column ' + col.toUpperCase() + ' is full.'; return; }
    try {
      const val = evaluateCaptureValue(cap.expr, values.variables, settings);
      const text = val.type === 'string' ? val.value : format(val, settings.digits);
      const cells = { ...sheet.cells, [col + row]: text };
      const captures = { ...sheet.captures, [col]: { ...cap, last: text } };
      count = Math.max(count, row);
      note.textContent = 'Captured ' + cap.expr + ' = ' + text + ' into ' + col.toUpperCase() + row + '.';
      update({ ...sheet, cells, captures });
    } catch (failure) {
      note.textContent = failure.message;
    }
  }

  function renderFunctionTable() {
    const ft = sheet?.functionTable;
    if (!ft?.active) {
      fnTablePane.hidden = true;
      fnTablePane.replaceChildren();
      return;
    }
    fnTablePane.hidden = false;
    const fns = graphBridge?.getFunctions?.() ?? [];
    const fnIndex = Math.max(0, Number(ft.fn.slice(1)) - 1);
    const expr = fns[fnIndex] ?? '';
    const head = element('div', { class: 'sheet-ft-header' });
    head.append(element('strong', {}, ft.fn + '(x) = ' + (expr || '(empty)')));
    const closeBtn = element('button', { type: 'button', class: 'sheet-ft-close', 'aria-label': 'Close Function Table' }, '×');
    closeBtn.onclick = () => update({ ...sheet, functionTable: { ...ft, active: false } });
    head.append(closeBtn);
    const ftTable = element('table', { 'aria-label': 'Function Table' });
    const thead = ftTable.createTHead().insertRow();
    thead.append(element('th', { scope: 'col' }, 'x'), element('th', { scope: 'col' }, ft.fn + '(x)'));
    const tbody = ftTable.createTBody();
    const rowsCount = 16;
    const askList = Array.isArray(ft.askX) ? ft.askX : [];
    for (let i = 0; i < rowsCount; i++) {
      const tr = tbody.insertRow();
      const xVal = ft.independent === 'ask' ? (askList[i] ?? '') : (ft.x0 + i * ft.step);
      if (ft.independent === 'ask') {
        const tdX = tr.insertCell();
        const inp = element('input', { type: 'text', value: String(xVal), 'aria-label': 'x row ' + (i + 1) });
        inp.onchange = () => {
          const nextAsk = [...askList];
          const num = Number(inp.value.trim());
          nextAsk[i] = inp.value.trim() === '' ? '' : (Number.isFinite(num) ? num : '');
          update({ ...sheet, functionTable: { ...ft, askX: nextAsk } });
        };
        tdX.append(inp);
      } else {
        tr.insertCell().textContent = graphDisplay(xVal, settings.digits);
      }
      let yText = '';
      if (expr && xVal !== '') {
        try {
          const val = calculate({ source: expr, variables: { ...values.variables, x: approximate(Number(xVal)) }, settings }, parse(expr)).result;
          yText = val.type === 'undef' ? 'undef' : val.type === 'string' ? val.value : format(val, settings.digits);
        } catch {
          yText = 'undef';
        }
      }
      tr.insertCell().textContent = yText;
    }
    fnTablePane.replaceChildren(head, ftTable);
  }

  function activeRowNumber() {
    if (selectedRow) return selectedRow;
    if (active?.dataset.kind === 'cells') return Number(active.dataset.key.slice(1));
    return 1;
  }

  function tool(action) {
    if (action === 'sheet-import-csv') {
      const picker = document.createElement('input');
      picker.type = 'file';
      picker.accept = '.csv,text/csv,text/plain';
      picker.onchange = async () => {
        const file = picker.files?.[0];
        if (!file) return;
        const text = await file.text();
        const cells = parseCsvToSheetCells(text, sheet.cells);
        count = Math.max(count, ...Object.keys(cells).map(k => Number(k.slice(1))));
        update({ ...sheet, cells });
        note.textContent = 'Imported ' + file.name + '.';
      };
      picker.click();
      return;
    }
    if (action === 'sheet-export-csv') {
      const csv = exportSheetToCsv(sheet, values, page, settings.digits);
      if (!csv) { note.textContent = 'No spreadsheet data to export.'; return; }
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'spreadsheet.csv';
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      note.textContent = 'Exported spreadsheet.csv.';
      return;
    }
    if (action === 'sheet-quick') graphSelection();
    if (action === 'sheet-recalculate') update({ ...sheet });
    if (action === 'sheet-select-column') { selectedRange = null; selectColumns(currentColumn(), false); }
    if (action === 'sheet-select-row' && active?.dataset.kind === 'cells') {
      selected = []; anchor = undefined; selectedRange = null;
      selectedRow = Number(active.dataset.key.slice(1)); showSelection();
    }
    if (action === 'sheet-select-range') {
      const base = active?.dataset.kind === 'cells' ? active.dataset.key : 'a1';
      wizard('Select Range', [['start', 'Start Cell', base], ['end', 'End Cell', base]], ({ start, end }) => {
        if (!/^[a-p][1-9]\d{0,2}$/.test(start) || !/^[a-p][1-9]\d{0,2}$/.test(end)) {
          throw new Error('Enter valid cell addresses from A1 to P' + sheetHeight + '.');
        }
        const r1 = Number(start.slice(1)), r2 = Number(end.slice(1));
        if (r1 > sheetHeight || r2 > sheetHeight) throw new Error('Row must be <= ' + sheetHeight + '.');
        selected = []; selectedRow = 0; anchor = undefined;
        selectedRange = {
          minCol: Math.min(start.charCodeAt(0), end.charCodeAt(0)),
          maxCol: Math.max(start.charCodeAt(0), end.charCodeAt(0)),
          minRow: Math.min(r1, r2),
          maxRow: Math.max(r1, r2),
        };
        showSelection();
      });
    }
    if (action === 'sheet-move-column') {
      const fromCol = currentColumn();
      wizard('Move Column', [['target', 'Move Column ' + fromCol.toUpperCase() + ' To', fromCol]], ({ target }) => {
        if (!/^[a-p]$/.test(target)) throw new Error('Enter a column letter from A to P.');
        selectedRange = null;
        update(moveSheetColumn(sheet, fromCol, target));
        note.textContent = 'Moved column ' + fromCol.toUpperCase() + ' to ' + target.toUpperCase() + '.';
      });
    }
    if (action === 'sheet-resize') {
      const col = currentColumn();
      const cur = sheet.widths?.[col] ?? 104;
      wizard('Resize Column ' + col.toUpperCase(), [['width', 'Width (64–320 px)', String(cur)]], ({ width }) => {
        const px = Number(width);
        if (!Number.isInteger(px) || px < 64 || px > 320) throw new Error('Enter an integer width between 64 and 320.');
        update({ ...sheet, widths: { ...sheet.widths, [col]: px } });
      });
    }
    if (action === 'sheet-insert-cell') {
      const col = currentColumn(), row = activeRowNumber();
      try {
        update(insertSheetCell(sheet, col, row));
        note.textContent = 'Inserted cell at ' + col.toUpperCase() + row + '.';
      } catch (failure) { note.textContent = failure.message; }
    }
    if (action === 'sheet-insert-row') {
      const row = activeRowNumber();
      update(insertSheetRow(sheet, row));
      note.textContent = 'Inserted row ' + row + '.';
    }
    if (action === 'sheet-insert-column') {
      const col = currentColumn();
      try {
        update(insertSheetColumn(sheet, col));
        note.textContent = 'Inserted column at ' + col.toUpperCase() + '.';
      } catch (failure) { note.textContent = failure.message; }
    }
    if (action === 'sheet-delete-column') {
      const col = currentColumn();
      if (statsColumn(sheet, col)) {
        const stats = statsColumn(sheet, col);
        const statistics = { ...sheet.statistics };
        delete statistics[stats[0]];
        update({ ...sheet, statistics });
        return;
      }
      update(deleteSheetColumn(sheet, col));
      note.textContent = 'Deleted column ' + col.toUpperCase() + '.';
    }
    if (action === 'sheet-generate-sequence') {
      const col = currentColumn();
      wizard('Generate Sequence', [
        ['formula', 'u(n) =', '2*n+1'],
        ['initial', 'Initial Terms', '', false],
        ['n0', 'n0', '1'],
        ['nmax', 'nMax', '10'],
        ['step', 'nStep', '1'],
        ['dest', 'Column', col],
      ], ({ formula, initial, n0, nmax, step, dest }) => {
        if (!/^[a-p]$/.test(dest)) throw new Error('Choose a destination column from A to P.');
        if (sheet.formulas?.[dest] || statsColumn(sheet, dest)) throw new Error('Destination column has a formula or statistics result.');
        const seq = generateSequenceValues(formula, initial, Number(n0), Number(nmax), Number(step), values.variables, settings);
        const cells = { ...sheet.cells };
        seq.forEach((val, idx) => {
          cells[dest + (idx + 1)] = val.type === 'string' ? val.value : format(val, settings.digits);
        });
        count = Math.max(count, seq.length);
        update({ ...sheet, cells });
        note.textContent = 'Generated ' + seq.length + ' sequence terms in column ' + dest.toUpperCase() + '.';
      });
    }
    if (action === 'sheet-capture-auto' || action === 'sheet-capture-manual') {
      const mode = action === 'sheet-capture-auto' ? 'automatic' : 'manual';
      const col = currentColumn();
      if (mode === 'manual' && sheet.captures?.[col]?.mode === 'manual') {
        captureToColumn(col);
        return;
      }
      wizard('Data Capture (' + (mode === 'automatic' ? 'Automatic' : 'Manual') + ')', [
        ['expr', 'Var / Expression', sheet.captures?.[col]?.expr ?? 'x'],
        ['dest', 'Column', col],
      ], ({ expr, dest }) => {
        if (!/^[a-p]$/.test(dest)) throw new Error('Choose a column from A to P.');
        if (sheet.formulas?.[dest] || statsColumn(sheet, dest)) throw new Error('Cannot capture into a formula or statistics column.');
        const val = evaluateCaptureValue(expr, values.variables, settings);
        const text = val.type === 'string' ? val.value : format(val, settings.digits);
        const row = nextEmptyRow(dest);
        const cells = { ...sheet.cells };
        if (row) { cells[dest + row] = text; count = Math.max(count, row); }
        const captures = { ...sheet.captures, [dest]: { expr, mode, last: text } };
        update({ ...sheet, cells, captures });
        note.textContent = 'Data Capture (' + mode + ') bound to ' + dest.toUpperCase() + '.';
      });
    }
    if (action === 'sheet-table-toggle') {
      const fns = graphBridge?.getFunctions?.() ?? [];
      const firstIdx = fns.findIndex(e => e && e.trim());
      const defaultFn = firstIdx >= 0 ? 'f' + (firstIdx + 1) : 'f1';
      const cur = sheet.functionTable ?? { active: false, fn: defaultFn, x0: 0, step: 1, independent: 'auto' };
      update({ ...sheet, functionTable: { ...cur, active: !cur.active } });
    }
    if (action === 'sheet-table-select') {
      const cur = sheet.functionTable ?? { active: true, fn: 'f1', x0: 0, step: 1, independent: 'auto' };
      wizard('Select Function', [['fn', 'Function (e.g. f1)', cur.fn]], ({ fn }) => {
        if (!/^f[1-9]\d?$/.test(fn)) throw new Error('Enter a function name like f1 or f2.');
        update({ ...sheet, functionTable: { ...cur, active: true, fn } });
      });
    }
    if (action === 'sheet-table-settings') {
      const cur = sheet.functionTable ?? { active: true, fn: 'f1', x0: 0, step: 1, independent: 'auto' };
      wizard('Function Table Settings', [
        ['x0', 'Table Start', String(cur.x0)],
        ['step', 'Table Step', String(cur.step)],
        ['independent', 'Independent (auto/ask)', cur.independent],
      ], ({ x0, step, independent }) => {
        const start = Number(x0), delta = Number(step);
        if (!Number.isFinite(start) || !Number.isFinite(delta) || delta === 0) throw new Error('Enter numeric Start and non-zero Step.');
        if (!['auto', 'ask'].includes(independent)) throw new Error('Independent must be auto or ask.');
        update({ ...sheet, functionTable: { ...cur, active: true, x0: start, step: delta, independent } });
      });
    }
    if (action === 'sheet-table-edit-expr') {
      const cur = sheet.functionTable ?? { active: true, fn: 'f1', x0: 0, step: 1, independent: 'auto' };
      const fns = graphBridge?.getFunctions?.() ?? [];
      const idx = Math.max(0, Number(cur.fn.slice(1)) - 1);
      wizard('Edit ' + cur.fn + '(x)', [['expr', cur.fn + '(x) =', fns[idx] ?? '']], ({ expr }) => {
        if (!graphBridge?.setFunction) throw new Error('No Graph page linked in this problem.');
        graphBridge.setFunction(idx, expr);
        update({ ...sheet, functionTable: { ...cur, active: true } });
        note.textContent = 'Updated ' + cur.fn + '(x) = ' + expr + '.';
      });
    }
    if (action === 'sheet-goto') wizard('Go To', [['address', 'Cell', active?.dataset.key ?? 'a1']], ({ address }) => goTo(address));
    if (action === 'sheet-fill') fill();
    if (action === 'sheet-sort') sortColumns();
    if (action === 'sheet-clear') {
      if (selectedRange) {
        const cells = { ...sheet.cells };
        for (const key of Object.keys(cells)) {
          if (inSelectedRange(key)) delete cells[key];
        }
        selectedRange = null;
        update({ ...sheet, cells });
        return;
      }
      const column = currentColumn();
      const stats = statsColumn(sheet, column);
      const formulas = { ...sheet.formulas }, statistics = { ...sheet.statistics };
      delete formulas[column];
      if (stats) delete statistics[stats[0]];
      const cells = Object.fromEntries(Object.entries(sheet.cells).filter(([key]) => key[0] !== column));
      update({ ...sheet, cells, formulas, statistics });
    }
    if (action.startsWith('sheet-stat:')) statistics(action.slice(11));
    if (action === 'sheet-summary') wizard('Summary Plot', [
      ['x', 'X List', sheet.names[currentColumn()] ?? ''], ['y', 'Summary List'],
    ], ({ x, y }) => {
      if ([x, y].some(name => values.variables[name]?.type !== 'list')) throw new Error('Choose two named lists.');
      quickGraph({ x, y, type: 'bar' });
    });
  }

  return {
    tool, firstFreePair,
    recordInference(destination, statement, args) {
      return storeStatistics(destination, { kind: 'inference', statement, args });
    },
    render(next, result, prefs, index) {
      root.hidden = !next;
      if (!next) { sheet = undefined; active = undefined; return; }
      if (sheet === next && values === result && settings === prefs && page === index) return;
      if (!sheet || page !== index) { active = anchor = undefined; selected = []; selectedRow = 0; selectedRange = null; count = 24; note.textContent = ''; }
      sheet = next; values = result; settings = prefs; page = index;
      count = Math.max(count, ...Object.keys(sheet.cells).map(key => Number(key.slice(1))),
        ...Object.keys(sheet.formulas).map(key => values.read(page, key).items?.length ?? 0));
      draw();
    },
    focus() { (active ?? table.querySelector('[data-key="a1"]'))?.focus(); },
    edit(action) {
      if (action === 'enter' || action === 'approximate' || action.startsWith('history:')) {
        move(action === 'history:-1' ? -1 : 1);
        return true;
      }
      if (!active) return false;
      if (action === 'delete' || action === 'clear-entry') {
        if (!active.readOnly) {
          if (action === 'clear-entry') active.value = '';
          else {
            const start = active.selectionStart, end = active.selectionEnd;
            active.setRangeText('', start === end ? Math.max(0, start - 1) : start, end, 'end');
          }
        }
        return true;
      }
      if (['tab', 'move:-1', 'move:1'].includes(action)) {
        const { key, kind } = active.dataset;
        const col = key.charCodeAt(0) - 97 + (action === 'move:-1' ? -1 : 1);
        if (col >= 0 && col < sheetWidth) focusCell(kind, columnLetter(col).toLowerCase() + key.slice(1));
        return true;
      }
      return false;
    },
    insert(text, offset) {
      this.focus();
      if (!active || active.readOnly) return;
      const start = active.selectionStart, end = active.selectionEnd;
      if (active.value.length - (end - start) + text.length > active.maxLength) return;
      active.setRangeText(text, start, end, 'end');
      active.setSelectionRange(start + offset, start + offset);
    },
  };
}

const svgNS = 'http://www.w3.org/2000/svg';
const palette = ['#395aa0', '#a04a39', '#497756', '#735797', '#a47939', '#397983'];
function drawChart(svg, model, config, decimals, variables = {}, settings = {}) {
  const width = Math.max(240, svg.clientWidth), height = Math.max(200, svg.clientHeight);
  const left = 58, right = width - 24, top = 22, bottom = height - 56;
  const display = value => graphDisplay(value, decimals);
  svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
  svg.replaceChildren();
  function add(tag, attrs, title) {
    const node = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (title !== undefined) {
      const label = document.createElementNS(svgNS, 'title');
      label.textContent = title;
      node.append(label);
    }
    svg.append(node);
    return node;
  }
  const line = (x1, y1, x2, y2, stroke = '#4c5560') => add('line', { x1, y1, x2, y2, stroke });
  const label = (x, y, text, anchor = 'middle') => {
    add('text', { x, y, 'text-anchor': anchor }).textContent = text;
  };
  const circle = (x, y, title, color = palette[0]) => {
    const dot = add('circle', { cx: x, cy: y, r: 4, fill: color, tabindex: 0, 'aria-label': title }, title);
    dot.addEventListener('click', () => dot.classList.toggle('picked'));
  };
  const categories = model.categories ?? [];
  if (model.type === 'pie' && categories.length) {
    const total = categories.reduce((sum, [, value]) => sum + value, 0);
    if (!total || !Number.isFinite(total)) return;
    const radius = Math.max(20, Math.min((right - left) / 3.4, (bottom - top) / 2));
    const cx = left + radius, cy = (top + bottom) / 2;
    let angle = -Math.PI / 2;
    categories.forEach(([name, value], index) => {
      const next = angle + value / total * Math.PI * 2;
      const color = palette[index % palette.length], text = name + ' · ' + display(100 * value / total) + '%';
      if (value === total) add('circle', { cx, cy, r: radius, fill: color }, text);
      else if (value) add('path', { d: `M${cx} ${cy} L${cx + radius * Math.cos(angle)} ${cy + radius * Math.sin(angle)}
        A${radius} ${radius} 0 ${next - angle > Math.PI ? 1 : 0} 1 ${cx + radius * Math.cos(next)} ${cy + radius * Math.sin(next)} Z`,
        fill: color, stroke: '#fff' }, text);
      const y = top + 16 * (index + 1);
      if (y < height - 8) {
        add('rect', { x: cx + radius + 12, y: y - 10, width: 9, height: 9, fill: color });
        label(cx + radius + 26, y, text, 'start');
      }
      angle = next;
    });
    return;
  }
  const points = model.points ?? [], bins = model.bins ?? [], box = model.box ?? [];
  if (!points.length && !bins.length && !box.length && !categories.length) {
    line(left, bottom, right, bottom);
    line(left, top, left, bottom);
    return;
  }
  if (model.vertical) {
    const values = points.map(point => point.x);
    const lo = Math.min(...values), hi = Math.max(...values);
    const pad = lo === hi ? Math.abs(lo) * 0.1 || 1 : (hi - lo) * 0.06;
    const span = hi - lo + 2 * pad;
    if (!Number.isFinite(span)) throw new Error('Plot range is outside numeric precision');
    const y = value => bottom - (bottom - top) * ((value - lo + pad) / span);
    const maxCount = Math.max(...points.map(point => point.y));
    const step = Math.max(1, Math.ceil(maxCount / 160));
    const spacing = Math.min(12, (right - left - 12) / maxCount);
    line(left, bottom, right, bottom);
    line(left, top, left, bottom);
    for (let i = 0; i <= 4; i++) {
      const value = lo - pad + span * i / 4;
      line(left - 4, y(value), left + 4, y(value));
      label(left - 8, y(value) + 4, display(value), 'end');
    }
    for (const point of points) for (let i = point.y - point.count + 1; i <= point.y; i += step) {
      circle(left + i * spacing, y(point.x), 'Row ' + point.row + ' · ' + display(point.x));
    }
    return;
  }
  const xs = [...points.map(point => point.x), ...bins.flatMap(bin => [bin.x, bin.x + model.width]), ...box];
  const ys = [...points.map(point => point.y).filter(Number.isFinite), ...bins.map(bin => bin.y), ...categories.map(([, n]) => n)];
  if (config.density && model.sd > 0) ys.push(model.densityScale / (model.sd * Math.sqrt(2 * Math.PI)));
  const span = (values, flat) => {
    const lo = Math.min(...values), hi = Math.max(...values);
    if (lo === hi) {
      const pad = Math.abs(lo) * 0.1 || 1;
      return [lo - pad, hi + pad];
    }
    const pad = flat ? 0 : hi * 0.06 - lo * 0.06;
    return [lo - pad, hi + pad];
  };
  const [loX, hiX] = categories.length ? [0, categories.length] : span(xs, bins.length > 0);
  const counts = bins.length || categories.length || model.type === 'dot';
  const [loY, hiY] = counts ? [0, Math.max(1, ...ys) * 1.09] : span(ys.length ? [...ys, ...(model.type === 'residual' ? [0] : [])] : [0, 1]);
  if (![loX, hiX, loY, hiY, hiX - loX, hiY - loY].every(Number.isFinite)) throw new Error('Plot range is outside numeric precision');
  const x = value => left + (right - left) * ((value - loX) / (hiX - loX));
  const y = value => bottom - (bottom - top) * ((value - loY) / (hiY - loY));
  line(left, bottom, right, bottom);
  if (!box.length) line(left, top, left, bottom);
  if (!categories.length) for (let i = 0; i <= 5; i++) {
    const value = loX + (hiX - loX) * i / 5;
    line(x(value), bottom - 4, x(value), bottom + 4);
    label(x(value), bottom + 18, display(value));
  }
  if (!box.length && model.type !== 'dot') for (let i = 0; i <= 4; i++) {
    const value = loY + (hiY - loY) * i / 4;
    line(left - 4, y(value), left + 4, y(value));
    label(left - 8, y(value) + 4, display(value), 'end');
  }
  if (model.type === 'residual') line(left, y(0), right, y(0), '#adb6bf');
  const yName = model.type === 'normal' ? 'Normal quantile' : model.type === 'histogram' ?
    { count: 'Frequency', percent: 'Percent', density: 'Density' }[config.scale] : model.type === 'residual' ? 'Residual' : '';
  if (!box.length && yName && model.type !== 'dot') {
    const node = add('text', { transform: `translate(14 ${(top + bottom) / 2}) rotate(-90)`, 'text-anchor': 'middle' });
    node.textContent = yName;
  }
  const plotLine = (values, stroke) => add('polyline', {
    points: values.map(point => x(point.x) + ',' + y(point.y)).join(' '),
    stroke, fill: 'none', 'stroke-width': 1.5,
  });
  if (model.type === 'line') plotLine(points, palette[0]);
  if (model.regression && model.type !== 'residual') {
    const sampled = [];
    for (let i = 0; i <= 120; i++) {
      const xv = loX + (hiX - loX) * i / 120;
      const yv = model.regression.fn(xv);
      if (Number.isFinite(yv) && yv >= loY - (hiY - loY) && yv <= hiY + (hiY - loY)) sampled.push({ x: xv, y: yv });
    }
    if (sampled.length > 1) plotLine(sampled, palette[1]);
  }
  if (config.fit && model.fit && model.type !== 'residual') {
    const ends = [loX, hiX].map(value => ({ x: value, y: model.fit.intercept + model.fit.slope * value }));
    const [a, b] = ends;
    if (a.y !== b.y) for (const [p, other] of [[a, b], [b, a]]) {
      const bound = Math.min(hiY, Math.max(loY, p.y));
      if (bound !== p.y) { p.x += (other.x - p.x) * (bound - p.y) / (other.y - p.y); p.y = bound; }
    }
    if (ends.every(p => p.y >= loY && p.y <= hiY)) plotLine(ends, palette[1]);
  }
  if (box.length) {
    const [min, q1, med, q3, max] = box.map(x), center = (top + bottom) / 2, band = 18;
    line(min, center, max, center);
    for (const px of [min, max]) line(px, center - band / 2, px, center + band / 2);
    add('rect', { x: q1, width: q3 - q1, y: center - band, height: band * 2, fill: '#dae4f6', stroke: palette[0] },
      box.map(display).join(', '));
    line(med, center - band, med, center + band);
    for (const point of points) circle(x(point.x), center, display(point.x));
  } else {
    const stack = model.type === 'dot', step = stack ? Math.max(1, Math.ceil(hiY / 160)) : 1;
    const groups = model.groups ?? [];
    for (const point of points) {
      const color = point.group ? palette[Math.max(0, groups.indexOf(point.group)) % palette.length] : '#395aa0';
      const title = 'Row ' + point.row + (point.group ? ' [' + point.group + ']' : '') + ' · ' + display(point.x) + (stack ? '' : ', ' + display(point.y));
      if (!stack) add('circle', { cx: x(point.x), cy: y(point.y), r: 3.5, fill: color }, title);
      else for (let i = point.y - point.count + 1; i <= point.y; i += step) add('circle', { cx: x(point.x), cy: y(i), r: 3.5, fill: color }, title);
    }
    if (groups.length) {
      groups.slice(0, 6).forEach((name, idx) => {
        const ly = top + 14 + idx * 16;
        add('circle', { cx: right - 68, cy: ly - 4, r: 4, fill: palette[idx % palette.length] });
        label(right - 58, ly, name, 'start');
      });
    }
  }
  if (config.plotFn && !box.length && !categories.length) {
    try {
      const ast = parse(config.plotFn);
      const sampled = [];
      for (let i = 0; i <= 120; i++) {
        const xv = loX + (hiX - loX) * i / 120;
        try {
          const val = calculate({ source: config.plotFn, variables: { ...variables, x: approximate(xv) }, settings }, ast).result;
          const yv = real(val);
          if (Number.isFinite(yv) && yv >= loY - (hiY - loY) && yv <= hiY + (hiY - loY)) sampled.push({ x: xv, y: yv });
        } catch {}
      }
      if (sampled.length > 1) plotLine(sampled, palette[2]);
    } catch {}
  }
  const ml = config.movableLine;
  const activeSlope = ml?.active ? ml : (config.fit && model.fit && config.movableLine?.showResiduals ? { m: model.fit.slope, b: model.fit.intercept, showResiduals: true, active: false } : null);
  if (activeSlope && !box.length && !categories.length && !bins.length) {
    if (activeSlope.showResiduals) {
      for (const point of points) {
        const yHat = activeSlope.m * point.x + activeSlope.b;
        const px1 = x(point.x), py1 = y(point.y), py2 = y(yHat);
        const side = Math.abs(py2 - py1);
        if (side > 0.5 && Number.isFinite(side)) {
          add('rect', {
            x: point.y >= yHat ? px1 : Math.max(left, px1 - side),
            y: Math.min(py1, py2),
            width: side,
            height: side,
            fill: '#a04a3926',
            stroke: '#a04a3988',
            'stroke-width': 1,
          });
        }
      }
    }
    if (ml?.active) {
      const p1 = { x: loX, y: ml.m * loX + ml.b };
      const p2 = { x: hiX, y: ml.m * hiX + ml.b };
      add('line', { x1: x(p1.x), y1: y(p1.y), x2: x(p2.x), y2: y(p2.y), stroke: '#2c7a56', 'stroke-width': 2, 'stroke-dasharray': '5 3' });
      add('circle', { cx: x(p1.x), cy: y(p1.y), r: 6, fill: '#2c7a56', stroke: '#fff', 'stroke-width': 1.5, class: 'movable-handle', 'data-end': 'left', style: 'cursor:ns-resize' });
      add('circle', { cx: x(p2.x), cy: y(p2.y), r: 6, fill: '#2c7a56', stroke: '#fff', 'stroke-width': 1.5, class: 'movable-handle', 'data-end': 'right', style: 'cursor:ns-resize' });
    }
  }
  for (const bin of bins) add('rect', { x: x(bin.x), y: y(bin.y), width: x(bin.x + model.width) - x(bin.x),
    height: bottom - y(bin.y), fill: '#a5badf', stroke: palette[0] },
    display(bin.x) + ' to ' + display(bin.x + model.width) + ' · ' + display(bin.y));
  if (bins.length && config.density && model.sd > 0) {
    plotLine(Array.from({ length: 161 }, (_, index) => {
      const value = loX + (hiX - loX) * index / 160;
      return { x: value, y: model.densityScale * Math.exp(-0.5 * ((value - model.mean) / model.sd) ** 2) /
        (model.sd * Math.sqrt(2 * Math.PI)) };
    }), palette[1]);
  }
  categories.forEach(([name, value], index) => {
    const px = x(index + 0.5), title = name + ' · ' + display(value);
    if (categories.length <= 16 || index % Math.ceil(categories.length / 16) === 0) label(px, bottom + 18, name);
    if (model.type === 'dotchart') {
      const step = Math.max(1, Math.ceil(hiY / 140));
      for (let i = 1; i <= value; i += step) circle(px, y(i), title);
    } else {
      add('rect', { x: x(index + 0.15), width: x(index + 0.85) - x(index + 0.15), y: y(value),
        height: bottom - y(value), fill: palette[index % palette.length] }, title);
    }
  });
  return { loX, hiX, loY, hiY, left, right, top, bottom };
}

export function createDataWorkspace(root, update) {
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('aria-label', 'Statistical plot');
  const surface = element('div', { class: 'data-surface' });
  const axes = element('div', { class: 'data-axes' });
  surface.append(svg, axes);
  const status = element('output', { role: 'status' });
  const binsDialog = element('dialog', { 'aria-label': 'Bin Settings' });
  const binsForm = element('form', { method: 'dialog' });
  const binsLabel = element('label', {}, 'Number of equal-width bins ');
  const bins = element('input', { type: 'number', min: 1, max: 40, required: '', 'aria-label': 'Number of bins' });
  const binWidthLabel = element('label', {}, 'Bin Width (optional) ');
  const binWidthInput = element('input', { type: 'number', step: 'any', min: '0.0001', 'aria-label': 'Bin Width' });
  const binAlignLabel = element('label', {}, 'Alignment (optional) ');
  const binAlignInput = element('input', { type: 'number', step: 'any', 'aria-label': 'Bin Alignment' });
  const buttons = element('div', { class: 'dialog-actions' });
  buttons.append(element('button', { value: 'cancel', formnovalidate: '' }, 'Cancel'),
    element('button', { value: 'apply' }, 'OK'));
  binsLabel.append(bins);
  binWidthLabel.append(binWidthInput);
  binAlignLabel.append(binAlignInput);
  binsForm.append(element('h2', {}, 'Bin Settings'), binsLabel, binWidthLabel, binAlignLabel, buttons);
  binsDialog.append(binsForm);
  const fnDialog = element('dialog', { 'aria-label': 'Plot Function' });
  const fnForm = element('form', { method: 'dialog' });
  const fnLabel = element('label', {}, 'f(x) = ');
  const fnInput = element('input', { type: 'text', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Plot function expression' });
  const fnButtons = element('div', { class: 'dialog-actions' });
  fnButtons.append(element('button', { value: 'cancel', formnovalidate: '' }, 'Cancel'),
    element('button', { value: 'apply' }, 'OK'));
  fnLabel.append(fnInput);
  fnForm.append(element('h2', {}, 'Plot Function'), fnLabel, fnButtons);
  fnDialog.append(fnForm);
  root.append(surface, status, binsDialog, fnDialog);
  let page, variables, settings, model, chartBounds = null, draggingEnd = null;
  binsForm.addEventListener('submit', event => {
    if (event.submitter?.value !== 'cancel') {
      const next = { ...page, bins: bins.valueAsNumber };
      if (binWidthInput.value.trim() && Number.isFinite(binWidthInput.valueAsNumber) && binWidthInput.valueAsNumber > 0) next.binWidth = binWidthInput.valueAsNumber;
      else delete next.binWidth;
      if (binAlignInput.value.trim() && Number.isFinite(binAlignInput.valueAsNumber)) next.binAlign = binAlignInput.valueAsNumber;
      else delete next.binAlign;
      update(next);
    }
  });
  fnForm.addEventListener('submit', event => {
    if (event.submitter?.value !== 'cancel') {
      const expr = fnInput.value.trim();
      const next = { ...page };
      if (expr) next.plotFn = expr;
      else delete next.plotFn;
      update(next);
    }
  });
  svg.addEventListener('pointerdown', event => {
    const handle = event.target.closest?.('.movable-handle');
    if (!handle || !chartBounds || !page?.movableLine?.active) return;
    draggingEnd = handle.dataset.end;
    handle.setPointerCapture?.(event.pointerId);
  });
  svg.addEventListener('pointermove', event => {
    if (!draggingEnd || !chartBounds || !page?.movableLine?.active) return;
    const rect = svg.getBoundingClientRect();
    const py = (event.clientY - rect.top) * (svg.viewBox.baseVal.height / Math.max(1, rect.height));
    const { loX, hiX, loY, hiY, top, bottom } = chartBounds;
    const yVal = loY + (bottom - py) / Math.max(1, bottom - top) * (hiY - loY);
    const ml = page.movableLine;
    const yLeft = draggingEnd === 'left' ? yVal : ml.m * loX + ml.b;
    const yRight = draggingEnd === 'right' ? yVal : ml.m * hiX + ml.b;
    const m = (yRight - yLeft) / Math.max(1e-9, hiX - loX);
    const b = yLeft - m * loX;
    update({ ...page, movableLine: { ...ml, m, b } });
  });
  svg.addEventListener('pointerup', () => { draggingEnd = null; });
  function paint() {
    if (!page || !model) { svg.replaceChildren(); chartBounds = null; return; }
    try { chartBounds = drawChart(svg, model, page, settings.graphDecimals, variables, settings); }
    catch (error) { svg.replaceChildren(); chartBounds = null; status.textContent = error.message; }
  }
  new ResizeObserver(paint).observe(svg);
  function select(parent, key, title, options, initial) {
    const field = element('select', { 'aria-label': title });
    if (initial) field.append(element('option', { value: '' }, initial));
    for (const [value, label] of Object.entries(options)) field.append(element('option', { value }, label));
    if (page[key] && ![...field.options].some(option => option.value === page[key])) {
      field.append(element('option', { value: page[key] }, page[key] + ' (unavailable)'));
    }
    field.value = page[key];
    field.onchange = () => update({ ...page, [key]: field.value });
    const wrapper = element('label', { class: 'data-axis data-axis-' + key });
    wrapper.append(field);
    parent.append(wrapper);
  }
  return {
    focus(axis = 'x') {
      const select = axes.querySelector('.data-axis-' + axis + ' select');
      select?.focus();
    },
    get plotType() { return model?.type; },
    editBins() {
      bins.value = page.bins;
      binWidthInput.value = page.binWidth ?? '';
      binAlignInput.value = page.binAlign ?? '';
      binsDialog.showModal();
      bins.select();
    },
    editPlotFunction() {
      fnInput.value = page.plotFn ?? '';
      fnDialog.showModal();
      fnInput.select();
    },
    toggleMovableLine() {
      const cur = page.movableLine;
      if (cur?.active) {
        update({ ...page, movableLine: { ...cur, active: false } });
        return;
      }
      const m = model?.fit?.slope ?? 1;
      const b = model?.fit?.intercept ?? 0;
      update({ ...page, movableLine: { active: true, m, b, showResiduals: cur?.showResiduals ?? false } });
    },
    toggleResiduals() {
      const cur = page.movableLine ?? { active: false, m: model?.fit?.slope ?? 1, b: model?.fit?.intercept ?? 0, showResiduals: false };
      update({ ...page, movableLine: { ...cur, showResiduals: !cur.showResiduals } });
    },
    render(data, lists, prefs) {
      root.hidden = !data;
      if (!data) { page = undefined; return; }
      if (data === page && lists === variables && prefs === settings) return;
      const previous = document.activeElement.getAttribute('aria-label');
      const focused = root.contains(document.activeElement);
      page = data; variables = lists; settings = prefs;
      axes.replaceChildren(); model = undefined;
      const options = Object.fromEntries(Object.keys(variables).filter(name => variables[name].type === 'list').sort().map(name => [name, name]));
      select(axes, 'x', 'X variable', options, 'Click to add variable');
      select(axes, 'y', 'Y variable', options, 'Click to add variable');
      status.textContent = '';
      try {
        model = dataModel(page, variables);
        if (!page.x && !model.vertical) status.textContent = 'Choose a named list on the x-axis.';
        else if (!model.points?.length && !model.categories?.length && !model.bins?.length && !model.box) status.textContent = 'No plottable data for these variables.';
        else if (page.movableLine?.active && model.points?.length) {
          const { m, b } = page.movableLine;
          const ssRes = model.points.reduce((acc, p) => acc + (p.y - (m * p.x + b)) ** 2, 0);
          status.textContent = 'Movable: y = ' + graphDisplay(m, prefs.graphDecimals) + 'x ' +
            (b < 0 ? '− ' : '+ ') + graphDisplay(Math.abs(b), prefs.graphDecimals) +
            '  (SS_res = ' + graphDisplay(ssRes, prefs.graphDecimals) + ')';
        } else if (model.regression && model.type !== 'residual') {
          status.textContent = model.regression.label + (Number.isFinite(model.regression.r2) ? '  (R² = ' + graphDisplay(model.regression.r2, prefs.graphDecimals) + ')' : '');
        } else if (page.fit && model.fit && model.type !== 'residual') status.textContent =
          'y = ' + graphDisplay(model.fit.slope, prefs.graphDecimals) + 'x ' +
          (model.fit.intercept < 0 ? '− ' : '+ ') + graphDisplay(Math.abs(model.fit.intercept), prefs.graphDecimals);
      } catch (error) { status.textContent = error.message; }
      paint();
      if (focused) [...root.querySelectorAll('select, input')].find(field => field.getAttribute('aria-label') === previous)?.focus();
    },
  };
}
