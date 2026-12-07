import {
  clearTutorConfig,
  isTutorConfigured,
  loadTutorConfig,
  requestTutorReply,
  saveTutorConfig,
} from '../core/tutor.mjs';

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createTutorSidebar(root, getContext, onInsertCommand) {
  let config = loadTutorConfig();
  let messages = [];
  let busy = false;

  const header = el('div', { class: 'tutor-header' });
  const title = el('strong', {}, 'CAS Tutor');
  const actions = el('div', { class: 'tutor-header-actions' });
  const setupBtn = el('button', { type: 'button', 'aria-label': 'Configure CAS Tutor API' }, 'API');
  const clearBtn = el('button', { type: 'button', 'aria-label': 'Clear chat' }, 'Clear');
  const closeBtn = el('button', { type: 'button', 'aria-label': 'Close tutor' }, '×');
  actions.append(setupBtn, clearBtn, closeBtn);
  header.append(title, actions);

  const log = el('div', { class: 'tutor-messages', 'aria-live': 'polite' });
  const status = el('output', { class: 'tutor-status', role: 'status' });

  const form = el('form', { class: 'tutor-form' });
  const input = el('textarea', {
    rows: '2',
    placeholder: 'Ask how to solve or graph something…',
    'aria-label': 'Ask CAS Tutor',
    maxlength: '2000',
  });
  const sendBtn = el('button', { type: 'submit' }, 'Send');
  form.append(input, sendBtn);

  const dialog = el('dialog', { class: 'tutor-dialog', 'aria-label': 'CAS Tutor API Setup' });
  const cfgForm = el('form', { method: 'dialog' });
  const epLabel = el('label', {}, 'OpenAI-Compatible Endpoint ');
  const epInput = el('input', { type: 'url', placeholder: 'https://api.openai.com/v1', required: '' });
  epLabel.append(epInput);
  const keyLabel = el('label', {}, 'API Key ');
  const keyInput = el('input', { type: 'password', placeholder: 'sk-…', autocomplete: 'off', required: '' });
  keyLabel.append(keyInput);
  const modelLabel = el('label', {}, 'Model ');
  const modelInput = el('input', { type: 'text', placeholder: 'gpt-4o-mini' });
  modelLabel.append(modelInput);
  const cfgButtons = el('div', { class: 'dialog-actions' });
  const wipeBtn = el('button', { type: 'button', class: 'tutor-wipe' }, 'Disable & Wipe');
  const cancelBtn = el('button', { type: 'button' }, 'Cancel');
  const saveBtn = el('button', { type: 'submit' }, 'Save');
  cfgButtons.append(wipeBtn, cancelBtn, saveBtn);
  cfgForm.append(el('h2', {}, 'CAS Tutor Setup'), el('p', { class: 'tutor-note' },
    'Stored locally in this browser only. Never included in exported documents.'), epLabel, keyLabel, modelLabel, cfgButtons);
  dialog.append(cfgForm);

  root.replaceChildren(header, log, status, form, dialog);

  function renderMessageBody(container, text) {
    const parts = String(text).split(/(`[^`\n]+`)/g);
    for (const part of parts) {
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        const cmd = part.slice(1, -1);
        const btn = el('button', { type: 'button', class: 'tutor-cmd', title: 'Insert into workbench' }, cmd);
        btn.onclick = () => onInsertCommand?.(cmd);
        container.append(btn);
      } else if (part) {
        container.append(document.createTextNode(part));
      }
    }
  }

  function renderMessages() {
    log.replaceChildren();
    if (!messages.length) {
      log.append(el('p', { class: 'tutor-empty' }, 'Ask how to use Calculator, Graphs, Geometry, Spreadsheet, Notes, Program Editor, or Python.'));
      return;
    }
    for (const msg of messages) {
      const bubble = el('div', { class: 'tutor-msg tutor-msg-' + msg.role });
      renderMessageBody(bubble, msg.content);
      log.append(bubble);
    }
    log.scrollTop = log.scrollHeight;
  }

  function openSetup() {
    epInput.value = config.endpoint || 'https://api.openai.com/v1';
    keyInput.value = config.apiKey || '';
    modelInput.value = config.model || 'gpt-4o-mini';
    dialog.showModal();
    epInput.focus();
  }

  function open() {
    if (!isTutorConfigured(config)) {
      openSetup();
      return;
    }
    root.hidden = false;
    renderMessages();
    input.focus();
  }

  function close() {
    root.hidden = true;
  }

  function toggle() {
    if (root.hidden) open();
    else close();
  }

  setupBtn.onclick = openSetup;
  clearBtn.onclick = () => { messages = []; status.textContent = ''; renderMessages(); };
  closeBtn.onclick = close;
  cancelBtn.onclick = () => dialog.close();
  wipeBtn.onclick = () => {
    config = clearTutorConfig();
    messages = [];
    status.textContent = '';
    dialog.close();
    close();
  };
  cfgForm.onsubmit = event => {
    event.preventDefault();
    config = saveTutorConfig({ endpoint: epInput.value, apiKey: keyInput.value, model: modelInput.value });
    dialog.close();
    if (isTutorConfigured(config)) {
      root.hidden = false;
      renderMessages();
      input.focus();
    }
  };

  async function send() {
    const text = input.value.trim();
    if (!text || busy) return;
    if (!isTutorConfigured(config)) { openSetup(); return; }
    input.value = '';
    messages = [...messages, { role: 'user', content: text }];
    renderMessages();
    busy = true;
    sendBtn.disabled = true;
    status.textContent = 'Thinking…';
    try {
      const reply = await requestTutorReply(config, messages.slice(-12), getContext?.() ?? {});
      messages = [...messages, { role: 'assistant', content: reply }];
      status.textContent = '';
    } catch (err) {
      status.textContent = err.message;
    } finally {
      busy = false;
      sendBtn.disabled = false;
      renderMessages();
    }
  }

  form.onsubmit = event => { event.preventDefault(); send(); };
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  });

  return {
    open,
    close,
    toggle,
    openSetup,
    get configured() { return isTutorConfigured(config); },
  };
}
