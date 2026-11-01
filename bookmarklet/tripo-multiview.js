(() => {
  const HOST_ID = 'tmp-bookmarklet-panel';
  const existing = document.getElementById(HOST_ID);
  if (existing) { existing.__tmpCleanup && existing.__tmpCleanup(); existing.remove(); return; }

  /* Tripo Multiview slot order: FRONT / LEFT / RIGHT / BACK */
  const DIRS = ['front', 'left', 'right', 'back'];
  const LABELS = { front: 'FRONT 正面', left: 'LEFT 左', right: 'RIGHT 右', back: 'BACK 背面' };
  const MIN_VIEWS = 3;
  const state = window.__tmpState || (window.__tmpState = { slots: [null, null, null, null], autoClear: true, selected: -1 });
  let busy = false;

  /* ---------- panel UI (shadow DOM keeps it invisible to Tripo DOM queries) ---------- */
  const host = document.createElement('div');
  host.id = HOST_ID;
  Object.assign(host.style, { position: 'fixed', top: '16px', right: '16px', zIndex: '2147483647', width: '440px', maxWidth: 'calc(100vw - 32px)' });
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
<style>
:host{all:initial}
*{box-sizing:border-box;font-family:system-ui,"Microsoft YaHei",sans-serif}
.p{background:#16181d;color:#e8e8ea;border:1px solid #2c2f36;border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.5);padding:10px;font-size:12px}
.h{display:flex;align-items:center;gap:8px;cursor:move;user-select:none;margin-bottom:8px}
.h b{font-size:13px}.h span{color:#8b8f98;flex:1}
button{background:#262a32;color:#e8e8ea;border:1px solid #363b45;border-radius:8px;padding:6px 10px;font-size:12px;cursor:pointer}
button:hover{background:#2f343e}button:disabled{opacity:.5;cursor:default}
.x{padding:2px 8px}
.pri{background:#3b6cf6;border-color:#3b6cf6;color:#fff}.pri:hover{background:#4d7bff}
.g{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.s{position:relative;aspect-ratio:1;border:1.5px dashed #3a3f4a;border-radius:10px;overflow:hidden;
 background:#1d2026 repeating-conic-gradient(#20242b 0 25%,#1b1e24 0 50%) 0 0/16px 16px;display:flex;align-items:center;justify-content:center;cursor:pointer}
.s.f{border-style:solid;cursor:grab}.s.sel{border-color:#3b6cf6;box-shadow:0 0 0 2px rgba(59,108,246,.35) inset}.s.ov{border-color:#7fd17f}
.s img{width:100%;height:100%;object-fit:contain;pointer-events:none}
.l{position:absolute;left:6px;top:6px;background:rgba(0,0,0,.6);padding:2px 6px;border-radius:6px;font-size:11px;font-weight:600}
.e{color:#6c717c}
.d{position:absolute;right:6px;top:6px;padding:0 7px;line-height:20px;border-radius:6px}
.st{min-height:18px;margin:8px 2px;color:#a9adb6;word-break:break-word}.st.err{color:#ff8a80}.st.ok{color:#8fd88f}
.b{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.b label{flex:1;display:flex;align-items:center;gap:4px;color:#a9adb6;cursor:pointer}
</style>
<div class="p">
 <div class="h"><b>Tripo 四视图</b><span>Ctrl+V 粘贴 · 拖动交换 · 点格子指定位置</span><button class="x" data-a="close">×</button></div>
 <div class="g"></div>
 <div class="st"></div>
 <div class="b">
  <label><input type="checkbox" data-a="auto"> 填入前清空</label>
  <button data-a="reset">清空面板</button>
  <button data-a="clear">清空 Tripo</button>
  <button class="pri" data-a="fill">填入 Tripo</button>
 </div>
</div>`;
  const $ = (s) => root.querySelector(s);
  const grid = $('.g');
  const statusEl = $('.st');
  const autoBox = $('[data-a="auto"]');
  autoBox.checked = state.autoClear;

  function setStatus(text, kind) { statusEl.textContent = text || ''; statusEl.className = 'st' + (kind ? ' ' + kind : ''); }

  function render() {
    grid.innerHTML = '';
    DIRS.forEach((dir, i) => {
      const slot = state.slots[i];
      const el = document.createElement('div');
      el.className = 's' + (slot ? ' f' : '') + (state.selected === i ? ' sel' : '');
      el.dataset.i = i;
      el.draggable = Boolean(slot);
      el.innerHTML = (slot ? `<img src="${slot.url}">` : '<span class="e">空</span>') +
        `<span class="l">${LABELS[dir]}</span>` + (slot ? '<button class="d" title="移除">×</button>' : '');
      grid.appendChild(el);
    });
    const n = state.slots.filter(Boolean).length;
    $('[data-a="fill"]').disabled = busy || n < MIN_VIEWS;
    $('[data-a="fill"]').textContent = `填入 Tripo (${n})`;
  }

  function putFile(i, file) {
    const old = state.slots[i];
    if (old) URL.revokeObjectURL(old.url);
    state.slots[i] = { file, url: URL.createObjectURL(file) };
  }

  function addFiles(files, start) {
    let placed = 0;
    let cursor = start >= 0 ? start : -1;
    for (const file of files) {
      let target = -1;
      if (cursor >= 0 && placed === 0) target = cursor;
      else target = state.slots.findIndex((s, idx) => !s && idx > (cursor >= 0 ? cursor : -1));
      if (target < 0) target = state.slots.findIndex((s) => !s);
      if (target < 0) break;
      putFile(target, file);
      cursor = target;
      placed++;
    }
    const next = state.slots.findIndex((s) => !s);
    state.selected = next;
    render();
    if (placed < files.length) setStatus(`4 格已满，有 ${files.length - placed} 张未放入。先移除或点选一个格子再粘贴。`, 'err');
    else setStatus(`已放入 ${placed} 张。`, 'ok');
  }

  /* ---------- events ---------- */
  const onPaste = (e) => {
    const files = [...((e.clipboardData && e.clipboardData.items) || [])]
      .filter((it) => it.kind === 'file' && String(it.type).startsWith('image/'))
      .map((it) => it.getAsFile()).filter(Boolean);
    if (!files.length) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    addFiles(files, state.selected);
  };
  window.addEventListener('paste', onPaste, true);
  host.__tmpCleanup = () => window.removeEventListener('paste', onPaste, true);

  root.addEventListener('click', async (e) => {
    const t = e.target;
    const act = t.closest && t.closest('[data-a]') && t.closest('[data-a]').dataset.a;
    if (t.classList.contains('d')) {
      const i = Number(t.closest('.s').dataset.i);
      URL.revokeObjectURL(state.slots[i].url);
      state.slots[i] = null;
      state.selected = i;
      render();
      return;
    }
    const slotEl = t.closest && t.closest('.s');
    if (slotEl) { const i = Number(slotEl.dataset.i); state.selected = state.selected === i ? -1 : i; render(); return; }
    if (act === 'close') { host.__tmpCleanup(); host.remove(); }
    else if (act === 'auto') state.autoClear = autoBox.checked;
    else if (act === 'reset') { state.slots.forEach((s) => s && URL.revokeObjectURL(s.url)); state.slots = [null, null, null, null]; state.selected = 0; render(); setStatus('面板已清空。'); }
    else if (act === 'clear') await run(async () => { const r = await clearTripo(); report(r, r.ok ? 'Tripo 已清空。' : null); });
    else if (act === 'fill') await run(fill);
  });

  let dragFrom = -1;
  root.addEventListener('dragstart', (e) => {
    const el = e.target.closest && e.target.closest('.s');
    if (!el) return;
    dragFrom = Number(el.dataset.i);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', 'tmp-slot');
  });
  root.addEventListener('dragend', () => { dragFrom = -1; });
  root.addEventListener('dragover', (e) => {
    const el = e.target.closest && e.target.closest('.s');
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    root.querySelectorAll('.ov').forEach((n) => n.classList.remove('ov'));
    el.classList.add('ov');
  });
  root.addEventListener('dragleave', (e) => { const el = e.target.closest && e.target.closest('.s'); if (el) el.classList.remove('ov'); });
  root.addEventListener('drop', (e) => {
    const el = e.target.closest && e.target.closest('.s');
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    const to = Number(el.dataset.i);
    if (dragFrom >= 0) {
      const tmp = state.slots[to]; state.slots[to] = state.slots[dragFrom]; state.slots[dragFrom] = tmp;
      dragFrom = -1;
      render();
      return;
    }
    const files = [...(e.dataTransfer.files || [])].filter((f) => String(f.type).startsWith('image/'));
    if (files.length) addFiles(files, to); else render();
  });

  /* drag the panel by its header */
  $('.h').addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const r = host.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    const move = (ev) => { host.style.left = Math.max(0, ev.clientX - dx) + 'px'; host.style.top = Math.max(0, ev.clientY - dy) + 'px'; host.style.right = 'auto'; };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });

  async function run(fn) {
    if (busy) return;
    busy = true; render(); setStatus('处理中…');
    try { await fn(); } catch (err) { setStatus(String((err && err.message) || err), 'err'); console.warn('[Tripo 四视图]', err, inspectUploadUi()); }
    finally { busy = false; render(); }
  }

  function report(r, okText) {
    if (r.ok) setStatus(okText || r.message || '完成。', 'ok');
    else { setStatus(r.error || '失败。', 'err'); console.warn('[Tripo 四视图] diagnostic', inspectUploadUi()); }
  }

  async function fill() {
    const entries = DIRS.map((dir, i) => {
      const s = state.slots[i];
      if (!s) return null;
      const type = s.file.type || 'image/png';
      const ext = (type.split('/')[1] || 'png').replace('jpeg', 'jpg');
      return { direction: dir, file: new File([s.file], `${dir}.${ext}`, { type, lastModified: Date.now() }) };
    });
    if (entries.filter(Boolean).length < MIN_VIEWS) throw new Error(`至少需要 ${MIN_VIEWS} 张图。`);
    if (state.autoClear) {
      const c = await clearTripo();
      if (!c.ok) { report(c); return; }
      await wait(300);
    }
    const r = await applyMultiview(entries);
    report(r, `已填入 ${r.populatedDirections.length} 个视图：${r.populatedDirections.join(' / ').toUpperCase()}`);
  }

  /* ---------- Tripo page adapter (ported from content-tripo.js v0.3.3) ---------- */
  async function clearTripo() {
    const resolution = resolveUploadInputs();
    const roots = [];
    const inputs = [];
    if (resolution.mode === 'four-inputs') {
      resolution.inputs.forEach((input, i) => {
        inputs.push(input);
        const r = findUploadSlotRoot(input, DIRS[i]);
        if (r && !roots.includes(r)) roots.push(r);
      });
    } else if (resolution.mode === 'single-multiple-input') {
      inputs.push(resolution.input);
      const r = findUploadSlotRoot(resolution.input, '');
      if (r) roots.push(r);
    } else {
      for (const dir of DIRS) {
        const target = findDirectionalDropTarget(dir);
        if (!target) continue;
        const r = findUploadSlotRoot(target, dir);
        if (r && !roots.includes(r)) roots.push(r);
      }
    }

    const globalClear = findExplicitGlobalClearControl();
    if (globalClear) { safeClick(globalClear); await wait(450); return { ok: true }; }

    const controls = [];
    for (const r of roots) {
      const c = findExplicitLocalClearControl(r);
      if (c && !controls.includes(c)) controls.push(c);
    }
    for (const c of controls) { safeClick(c); await wait(180); }

    let resetInputs = 0;
    for (const input of inputs) {
      if (!input || !input.files || !input.files.length) continue;
      try { setInputFiles(input, new DataTransfer().files); dispatchInputEvents(input); resetInputs++; } catch (_) {}
    }
    await wait(320);
    const remaining = roots.filter(hasLikelyUploadedPreview).length;
    if (remaining > 0 && controls.length === 0 && resetInputs === 0) {
      return { ok: false, error: `检测到 Tripo 里还有 ${remaining} 个视图有图，但找不到安全的删除按钮。请手动清空一次，或取消勾选“填入前清空”。` };
    }
    return { ok: true };
  }

  function findUploadSlotRoot(node, direction) {
    let current = node instanceof Element ? node : null;
    let best = (current && current.parentElement) || current;
    for (let depth = 0; current && depth < 8; depth++, current = current.parentElement) {
      if (!(current instanceof HTMLElement)) continue;
      const rect = current.getBoundingClientRect();
      if (rect.width < 80 || rect.height < 60) continue;
      const text = getNodeDescriptor(current).toLowerCase();
      if (!direction || directionMatches(direction, text) || current.querySelector('img,canvas,[style*="background-image"]')) best = current;
      if (rect.width > Math.min(window.innerWidth * 0.8, 900) || rect.height > Math.min(window.innerHeight * 0.8, 700)) break;
    }
    return best || null;
  }

  function findExplicitGlobalClearControl() {
    const pattern = /clear\s*all|remove\s*all|reset\s*(all|multiview|views?)|清空全部|全部清除|重置全部|清空多视图/i;
    return [...document.querySelectorAll('button,[role="button"]')].find((n) => isRendered(n) && pattern.test(getNodeDescriptor(n))) || null;
  }

  function findExplicitLocalClearControl(r) {
    if (!r || !r.querySelectorAll) return null;
    const pattern = /\b(remove|delete|clear|discard|close)\b|移除|删除|清除|清空|关闭/i;
    const score = (d) => { const t = d.toLowerCase(); let s = 0; if (/remove|delete|clear|移除|删除|清除|清空/.test(t)) s += 20; if (/aria-label|title|testid/.test(t)) s += 2; if (/close|关闭/.test(t)) s += 4; return s; };
    const c = [...r.querySelectorAll('button,[role="button"]')].filter(isRendered)
      .map((node) => ({ node, d: getNodeDescriptor(node) })).filter((x) => pattern.test(x.d));
    c.sort((a, b) => score(b.d) - score(a.d));
    return c[0] ? c[0].node : null;
  }

  function getNodeDescriptor(node) {
    if (!node) return '';
    return [node.textContent, node.getAttribute && node.getAttribute('aria-label'), node.getAttribute && node.getAttribute('title'),
      node.getAttribute && node.getAttribute('data-testid'), node.getAttribute && node.getAttribute('data-test-id'), node.id,
      typeof node.className === 'string' ? node.className : ''].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }

  function hasLikelyUploadedPreview(r) {
    if (!r || !r.querySelectorAll) return false;
    return [...r.querySelectorAll('img,canvas,[style*="background-image"]')].some((n) => {
      if (!isRendered(n)) return false;
      const rect = n.getBoundingClientRect();
      if (rect.width < 64 || rect.height < 64) return false;
      if (n.tagName === 'IMG') { const src = String(n.getAttribute('src') || ''); if (!src || /logo|icon|avatar/i.test(src)) return false; }
      return true;
    });
  }

  function safeClick(n) { n.scrollIntoView && n.scrollIntoView({ block: 'center', inline: 'center' }); n.click(); }

  function isRendered(n) {
    if (!(n instanceof Element)) return false;
    const s = getComputedStyle(n);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = n.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  async function applyMultiview(normalized) {
    const provided = normalized.filter(Boolean);
    const resolution = resolveUploadInputs();
    const ok = (strategy) => ({ ok: true, strategy, populatedDirections: provided.map((e) => e.direction) });

    if (resolution.mode === 'four-inputs') {
      for (let i = 0; i < 4; i++) {
        if (!normalized[i]) continue;
        applyFilesToInput(resolution.inputs[i], [normalized[i].file]);
        await wait(180);
      }
      return ok(resolution.strategy);
    }
    if (resolution.mode === 'single-multiple-input') {
      const idx = normalized.map((e, i) => (e ? i : -1)).filter((i) => i >= 0);
      if (idx.every((v, p) => v === p)) { applyFilesToInput(resolution.input, provided.map((e) => e.file)); return ok('single-multiple-input'); }
      if (await tryDirectionalDropZones(normalized)) return ok('directional-drop-zones');
      throw new Error('Tripo 只有一个多文件上传框，中间缺一个方向时无法保证顺序。请补齐前几个方向。');
    }
    if (await tryDirectionalDropZones(normalized)) return ok('directional-drop-zones');
    throw new Error(`找不到 Tripo 的上传位置（检测到 ${resolution.totalInputs} 个文件框）。请先切换到 Multiview 多视图模式。`);
  }

  function resolveUploadInputs() {
    const inputs = [...document.querySelectorAll('input[type="file"]')].filter(isLikelyImageInput);
    if (inputs.length === 1 && inputs[0].multiple) return { mode: 'single-multiple-input', input: inputs[0], totalInputs: 1 };

    const mapped = new Map();
    const used = new Set();
    for (const dir of DIRS) {
      const m = inputs.find((input) => !used.has(input) && directionMatches(dir, getInputContext(input)));
      if (m) { mapped.set(dir, m); used.add(m); }
    }
    if (DIRS.every((d) => mapped.has(d))) return { mode: 'four-inputs', strategy: 'direction-context', inputs: DIRS.map((d) => mapped.get(d)), totalInputs: inputs.length };
    if (inputs.length === 4) return { mode: 'four-inputs', strategy: 'document-order', inputs, totalInputs: 4 };
    const likely = inputs.filter((i) => /(multi\s*view|multiview|reference|image|upload)/i.test(getInputContext(i)));
    if (likely.length === 4) return { mode: 'four-inputs', strategy: 'multiview-context', inputs: likely, totalInputs: inputs.length };
    return { mode: 'unresolved', inputs, totalInputs: inputs.length };
  }

  function isLikelyImageInput(input) {
    const a = String(input.accept || '').toLowerCase();
    return !a || a.includes('image') || /\.png|\.jpe?g|\.webp|\.gif/.test(a);
  }

  function getInputContext(input) {
    const chunks = [input.getAttribute('aria-label'), input.getAttribute('title'), input.getAttribute('name'), input.id, input.accept].filter(Boolean);
    let node = input.parentElement;
    for (let d = 0; node && d < 5; d++, node = node.parentElement) {
      const l = node.getAttribute && node.getAttribute('aria-label');
      const t = node.getAttribute && node.getAttribute('title');
      if (l) chunks.push(l);
      if (t) chunks.push(t);
      const text = String(node.innerText || '').trim();
      if (text && text.length <= 300) chunks.push(text);
    }
    return chunks.join(' ').toLowerCase();
  }

  function directionMatches(dir, text) {
    return ({
      front: /\bfront\b|front view|正面|前视/,
      left: /\bleft\b|left view|左面|左视/,
      right: /\bright\b|right view|右面|右视/,
      back: /\bback\b|\brear\b|back view|背面|后视/
    })[dir].test(text);
  }

  function applyFilesToInput(input, files) {
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    setInputFiles(input, dt.files);
    dispatchInputEvents(input);
  }

  function setInputFiles(input, fileList) {
    try { input.files = fileList; return; } catch (_) {}
    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'files');
    if (!desc || !desc.set) throw new Error('浏览器不允许给这个上传框赋值。');
    desc.set.call(input, fileList);
  }

  function dispatchInputEvents(input) {
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  async function tryDirectionalDropZones(entries) {
    const populated = entries.filter(Boolean);
    const targets = {};
    for (const e of populated) {
      const t = findDirectionalDropTarget(e.direction);
      if (!t) return false;
      targets[e.direction] = t;
    }
    for (const e of populated) {
      const dt = new DataTransfer();
      dt.items.add(e.file);
      for (const type of ['dragenter', 'dragover', 'drop']) {
        targets[e.direction].dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: dt }));
      }
      await wait(180);
    }
    return true;
  }

  function findDirectionalDropTarget(dir) {
    const scored = [];
    for (const node of document.querySelectorAll('button, label, [role="button"], [class*="upload"], [class*="drop"]')) {
      const text = `${node.getAttribute('aria-label') || ''} ${node.getAttribute('title') || ''} ${node.innerText || ''}`.trim().toLowerCase();
      if (!text || !directionMatches(dir, text)) continue;
      let score = 0;
      if (/upload|drop|image|reference/.test(text)) score += 10;
      if (node.matches('button, label, [role="button"]')) score += 5;
      const r = node.getBoundingClientRect();
      if (r.width > 80 && r.height > 60) score += 3;
      scored.push({ node, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored[0] ? scored[0].node : null;
  }

  function inspectUploadUi() {
    return {
      url: location.href,
      fileInputs: [...document.querySelectorAll('input[type="file"]')].map((i, index) => ({ index, accept: i.accept, multiple: i.multiple, context: getInputContext(i).slice(0, 200) }))
    };
  }

  function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

  (document.body || document.documentElement).appendChild(host);
  if (state.selected < 0) state.selected = state.slots.findIndex((s) => !s);
  render();
  setStatus('在 Tripo 切到 Multiview 模式，然后 Ctrl+V 粘贴图片。');
})();
