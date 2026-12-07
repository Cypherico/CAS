export function createNotesWorkspace(root, { update, evaluateExpression, renderMath }) {
  const docEl = root.querySelector('.notes-document');
  const statusEl = root.querySelector('[role="status"]');
  const headingBtn = root.querySelector('[data-notes="toggle-heading"]');
  let current = { blocks: [{ kind: 'text', text: '', style: 'body' }] };
  let activeIndex = 0;

  function autoSize(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = Math.max(34, textarea.scrollHeight) + 'px';
  }

  function syncHeadingButton() {
    const block = current.blocks[activeIndex];
    const isHeading = block?.kind === 'text' && block.style === 'heading';
    headingBtn.setAttribute('aria-pressed', String(isHeading));
    headingBtn.disabled = block?.kind !== 'text';
  }

  function commit(nextBlocks, variables, focusIndex = activeIndex) {
    current = { blocks: nextBlocks };
    activeIndex = Math.max(0, Math.min(focusIndex, nextBlocks.length - 1));
    update(current, variables);
    renderBlocks();
    syncHeadingButton();
  }

  function evaluateBlock(index) {
    const block = current.blocks[index];
    if (!block || block.kind !== 'math') return;
    const source = block.source.trim();
    if (!source) {
      const next = current.blocks.map((item, i) => i === index ? { kind: 'math', source: block.source } : item);
      commit(next, undefined, index);
      return;
    }
    const outcome = evaluateExpression(source);
    const nextBlock = outcome.error
      ? { kind: 'math', source: block.source, error: outcome.error }
      : { kind: 'math', source: block.source, output: outcome.output, result: outcome.result };
    const next = current.blocks.map((item, i) => i === index ? nextBlock : item);
    commit(next, outcome.variables, index);
  }

  function evaluateAll() {
    let count = 0;
    let variables;
    const next = current.blocks.map(block => {
      if (block.kind !== 'math' || !block.source.trim()) return block;
      count++;
      const outcome = evaluateExpression(block.source.trim(), variables);
      if (outcome.variables) variables = outcome.variables;
      return outcome.error
        ? { kind: 'math', source: block.source, error: outcome.error }
        : { kind: 'math', source: block.source, output: outcome.output, result: outcome.result };
    });
    commit(next, variables, activeIndex);
    statusEl.textContent = count ? `Evaluated ${count} math ${count === 1 ? 'box' : 'boxes'}.` : 'No math boxes to evaluate.';
  }

  function insertBlock(kind) {
    const block = kind === 'math' ? { kind: 'math', source: '' } : { kind: 'text', text: '', style: 'body' };
    const insertAt = Math.min(current.blocks.length, activeIndex + 1);
    const next = [...current.blocks.slice(0, insertAt), block, ...current.blocks.slice(insertAt)];
    commit(next, undefined, insertAt);
    focusBlock(insertAt);
  }

  function deleteBlock(index = activeIndex) {
    if (current.blocks.length <= 1) {
      const replacement = current.blocks[0]?.kind === 'math' ? { kind: 'math', source: '' } : { kind: 'text', text: '', style: 'body' };
      commit([replacement], undefined, 0);
      focusBlock(0);
      return;
    }
    const next = current.blocks.filter((_, i) => i !== index);
    const target = Math.max(0, Math.min(index, next.length - 1));
    commit(next, undefined, target);
    focusBlock(target);
  }

  function focusBlock(index = activeIndex) {
    const rows = docEl.querySelectorAll('.notes-block');
    const target = rows[Math.max(0, Math.min(index, rows.length - 1))];
    const field = target?.querySelector('textarea, input');
    field?.focus();
  }

  function renderBlocks() {
    docEl.replaceChildren();
    current.blocks.forEach((block, index) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'notes-block ' + (block.kind === 'math' ? 'notes-math-block' : 'notes-text-block');
      if (block.kind === 'text') wrapper.dataset.style = block.style === 'heading' ? 'heading' : 'body';

      if (block.kind === 'text') {
        const textarea = document.createElement('textarea');
        textarea.rows = 1;
        textarea.value = block.text ?? '';
        textarea.setAttribute('aria-label', block.style === 'heading' ? 'Note heading' : 'Note text');
        textarea.placeholder = block.style === 'heading' ? 'Heading…' : 'Write notes here…';
        textarea.addEventListener('focus', () => { activeIndex = index; syncHeadingButton(); });
        textarea.addEventListener('input', () => {
          autoSize(textarea);
          current = {
            blocks: current.blocks.map((item, i) => i === index ? { ...item, text: textarea.value.slice(0, 16000) } : item),
          };
          update(current);
        });
        textarea.addEventListener('keydown', event => {
          if (event.key === 'Backspace' && !textarea.value && current.blocks.length > 1) {
            event.preventDefault();
            deleteBlock(index);
          } else if (event.key.toLowerCase() === 'm' && (event.ctrlKey || event.metaKey) && !event.altKey) {
            event.preventDefault();
            activeIndex = index;
            insertBlock('math');
          }
        });
        wrapper.append(textarea);
        requestAnimationFrame(() => autoSize(textarea));
      } else {
        const row = document.createElement('div');
        row.className = 'notes-math-row';
        const prompt = document.createElement('span');
        prompt.className = 'notes-math-prompt';
        prompt.setAttribute('aria-hidden', 'true');
        prompt.textContent = '›';

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'notes-math-input';
        input.value = block.source ?? '';
        input.setAttribute('aria-label', 'Math box expression');
        input.placeholder = 'Enter CAS expression (press Enter to evaluate)…';
        input.autocomplete = 'off';
        input.autocapitalize = 'off';
        input.spellcheck = false;
        input.addEventListener('focus', () => { activeIndex = index; syncHeadingButton(); });
        input.addEventListener('input', () => {
          current = {
            blocks: current.blocks.map((item, i) => i === index ? { kind: 'math', source: input.value.slice(0, 2048) } : item),
          };
          update(current);
        });
        input.addEventListener('keydown', event => {
          if (event.key === 'Enter' && !event.altKey) {
            event.preventDefault();
            activeIndex = index;
            evaluateBlock(index);
            if (event.ctrlKey || event.metaKey) insertBlock('text');
            else focusBlock(index);
          } else if (event.key === 'Backspace' && !input.value && current.blocks.length > 1) {
            event.preventDefault();
            deleteBlock(index);
          }
        });

        const evalBtn = document.createElement('button');
        evalBtn.type = 'button';
        evalBtn.className = 'notes-math-eval';
        evalBtn.textContent = '=';
        evalBtn.title = 'Evaluate math box';
        evalBtn.setAttribute('aria-label', 'Evaluate math box');
        evalBtn.addEventListener('click', () => {
          activeIndex = index;
          evaluateBlock(index);
          focusBlock(index);
        });

        row.append(prompt, input, evalBtn);
        wrapper.append(row);

        if (block.error) {
          const err = document.createElement('div');
          err.className = 'notes-math-error';
          err.textContent = block.error;
          wrapper.append(err);
        } else if (block.result) {
          const res = document.createElement('div');
          res.className = 'notes-math-result';
          res.append(renderMath(block.result));
          wrapper.append(res);
        } else if (block.output) {
          const res = document.createElement('div');
          res.className = 'notes-math-result';
          res.textContent = block.output;
          wrapper.append(res);
        }
      }

      if (current.blocks.length > 1) {
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'notes-block-remove';
        removeBtn.textContent = '×';
        removeBtn.setAttribute('aria-label', 'Remove block');
        removeBtn.addEventListener('click', () => deleteBlock(index));
        wrapper.append(removeBtn);
      }

      docEl.append(wrapper);
    });
    syncHeadingButton();
  }

  function action(name) {
    statusEl.textContent = '';
    switch (name) {
      case 'math-box': insertBlock('math'); break;
      case 'text-box': insertBlock('text'); break;
      case 'eval-active':
        if (current.blocks[activeIndex]?.kind === 'math') {
          evaluateBlock(activeIndex);
          focusBlock(activeIndex);
        } else {
          evaluateAll();
        }
        break;
      case 'eval-all': evaluateAll(); break;
      case 'clear-outputs':
        commit(current.blocks.map(b => b.kind === 'math' ? { kind: 'math', source: b.source } : b));
        statusEl.textContent = 'Cleared math box outputs.';
        break;
      case 'delete-block': deleteBlock(activeIndex); break;
      case 'style-body':
      case 'style-heading':
      case 'toggle-heading': {
        const block = current.blocks[activeIndex];
        if (!block || block.kind !== 'text') return;
        const style = name === 'style-heading' ? 'heading' : name === 'style-body' ? 'body' : (block.style === 'heading' ? 'body' : 'heading');
        commit(current.blocks.map((item, i) => i === activeIndex ? { ...item, style } : item));
        focusBlock(activeIndex);
        break;
      }
    }
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('[data-notes]');
    if (button) action(button.dataset.notes);
  });

  function load(notesData) {
    if (notesData === current) return;
    current = notesData?.blocks?.length ? notesData : { blocks: [{ kind: 'text', text: '', style: 'body' }] };
    activeIndex = Math.min(activeIndex, current.blocks.length - 1);
    statusEl.textContent = '';
    renderBlocks();
  }
  return {
    load,
    render(notesData) {
      root.hidden = !notesData;
      if (notesData) load(notesData);
    },
    focus() { focusBlock(activeIndex); },
    action,
  };
}
