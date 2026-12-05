(() => {
  'use strict';

  const icons = {
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
    unlock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7.5-2m-3.5 9v3"/>',
    close: '<path d="m7 7 10 10M17 7 7 17"/>'
  };
  const element = id => document.getElementById(id);
  const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  document.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });

  const storageKey = 'chroma-palette-v1';
  const paletteVersion = 2;
  const defaultMode = 'wide';
  const initial = () => ({
    swatches: ['#A98AF2', '#F19B93', '#818DEB'].map((hex, index) => ({ id: index + 1, hex, input: hex, locked: false })),
    activeId: 1, anchorId: null, mode: defaultMode, nextId: 4, version: paletteVersion
  });
  const isHex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved?.swatches?.length && saved.swatches.every(swatch => Number.isSafeInteger(swatch.id) && (swatch.hex === null || isHex(swatch.hex)) && (swatch.input === null || isHex(swatch.input)) && (!swatch.locked || swatch.hex)) && Object.hasOwn(Chroma.turns, saved.mode)) {
        if (saved.version === undefined && saved.mode === 'analogous') saved.mode = defaultMode;
        saved.version = paletteVersion;
        if (!saved.swatches.some(swatch => swatch.id === saved.activeId)) saved.activeId = saved.swatches[0].id;
        saved.nextId = saved.swatches.reduce((id, swatch) => Math.max(id, swatch.id + 1), 1);
        return saved;
      }
    } catch {}
    return initial();
  }

  const state = restore();
  const active = () => state.swatches.find(swatch => swatch.id === state.activeId);
  const locked = () => state.swatches.filter(swatch => swatch.locked);
  const anchor = () => locked().find(swatch => swatch.id === state.anchorId) ?? locked()[0];
  const anchorColor = () => anchor() ? Chroma.fromHex(anchor().hex) : null;
  const swatches = element('swatches');
  const wheel = element('wheel');
  const context = wheel.getContext('2d');
  const hexField = element('hex');
  const range = element('lightness');
  const marker = element('marker');
  const intent = element('intent');
  const guides = element('guides');
  const anchorSlot = element('anchor-slot');
  const valueMessage = element('value-message');
  const harmonyButtons = [...element('harmonies').querySelectorAll('button')];
  const cards = new Map();
  let pointerId = null;
  let rawPoint = null;
  let shade = .68;
  let lastDrawn;
  let guideKey;
  let anchorKey;
  let toastTimer;

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
  }

  function retune() {
    const reference = anchorColor();
    if (!reference) return;
    for (const swatch of state.swatches) {
      if (swatch.input && !swatch.locked) {
        swatch.hex = Chroma.toHex(Chroma.quantize(Chroma.fromHex(swatch.input), state.mode, reference));
      }
    }
  }

  function select(id, focus = false) {
    state.activeId = id;
    rawPoint = null;
    shade = active().hex ? Chroma.fromHex(active().hex).l : .68;
    clearHexError();
    render();
    if (focus) cards.get(id).select.focus({ preventScroll: true });
    cards.get(id).card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    save();
  }

  function toggleLock(id) {
    const swatch = state.swatches.find(item => item.id === id);
    if (!swatch?.hex) return;
    swatch.locked = !swatch.locked;
    if (swatch.locked || state.anchorId === id) state.anchorId = swatch.locked ? id : locked()[0]?.id ?? null;
    swatch.input = swatch.hex;
    retune();
    refresh();
  }

  function deleteSwatch(id) {
    if (state.swatches.length === 1) return;
    const index = state.swatches.findIndex(swatch => swatch.id === id);
    state.swatches.splice(index, 1);
    if (state.anchorId === id) {
      state.anchorId = locked()[0]?.id ?? null;
      retune();
    }
    if (state.activeId === id) select(state.swatches[Math.min(index, state.swatches.length - 1)].id, true);
    else {
      refresh();
      cards.get(state.activeId).select.focus({ preventScroll: true });
    }
  }

  function makeCard(id) {
    const card = document.createElement('div');
    card.className = 'swatch';
    card.innerHTML = `<button type="button" class="swatch-select"><span class="swatch-value"></span><span class="swatch-caption"></span></button><div class="swatch-buttons"><button type="button" class="icon-button pin"></button><button type="button" class="icon-button remove">${icon('close')}</button></div>`;
    const selectButton = card.querySelector('.swatch-select');
    const pin = card.querySelector('.pin');
    const remove = card.querySelector('.remove');
    selectButton.addEventListener('click', () => select(id));
    pin.addEventListener('click', () => toggleLock(id));
    remove.addEventListener('click', () => deleteSwatch(id));
    swatches.append(card);
    const parts = { card, select: selectButton, pin, remove, value: card.querySelector('.swatch-value'), caption: card.querySelector('.swatch-caption') };
    cards.set(id, parts);
    return parts;
  }

  function renderSwatches() {
    state.swatches.forEach((swatch, index) => {
      const { card, select, pin, remove, value, caption } = cards.get(swatch.id) ?? makeCard(swatch.id);
      const current = swatch.id === state.activeId;
      const ink = swatch.hex ? Chroma.inkFor(swatch.hex) : '#212039';
      card.classList.toggle('active', current);
      card.classList.toggle('empty', !swatch.hex);
      card.style.setProperty('--color', swatch.hex ?? '#f0eff6');
      card.style.setProperty('--ink', ink);
      card.style.setProperty('--over', ink === '#FFFFFF' ? '#00000031' : '#ffffff55');
      card.style.setProperty('--hover', ink === '#FFFFFF' ? '#00000055' : '#ffffff90');
      const name = `Образец ${index + 1}`;
      value.textContent = swatch.hex ?? 'Пустой образец';
      caption.textContent = swatch.locked ? (swatch.id === anchor()?.id ? 'Цвет-опора' : 'Закреплён') : name;
      select.setAttribute('aria-label', `${name}, ${value.textContent}${swatch.locked ? ', ' + caption.textContent : ''}`);
      select.setAttribute('aria-pressed', current);
      pin.disabled = !swatch.hex;
      pin.title = swatch.locked ? 'Открепить цвет' : 'Закрепить цвет';
      pin.setAttribute('aria-label', `${pin.title}, образец ${index + 1}`);
      if (pin.getAttribute('aria-pressed') !== String(swatch.locked)) pin.innerHTML = icon(swatch.locked ? 'lock' : 'unlock');
      pin.setAttribute('aria-pressed', swatch.locked);
      remove.disabled = state.swatches.length === 1;
      remove.title = 'Удалить образец';
      remove.setAttribute('aria-label', `Удалить образец ${index + 1}`);
    });
    const ids = new Set(state.swatches.map(swatch => swatch.id));
    for (const [id, parts] of cards) {
      if (ids.has(id)) continue;
      parts.card.remove();
      cards.delete(id);
    }
    element('count').textContent = state.swatches.length;
    element('copy-palette').disabled = !state.swatches.some(swatch => swatch.hex);
  }

  function drawWheel(light) {
    if (lastDrawn === light) return;
    lastDrawn = light;
    const size = wheel.width;
    const center = size / 2;
    const image = context.createImageData(size, size);
    const gamut = Array.from({ length: 720 }, (_, i) => Chroma.maxChroma(light, i / 2));
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const dx = x + .5 - center;
        const dy = y + .5 - center;
        const radius = Math.hypot(dx, dy) / center;
        if (radius >= 1) continue;
        const hue = Chroma.wrap(Math.atan2(dy, dx) / Chroma.tau * 360);
        const chroma = gamut[Math.floor(hue * 2)] * radius;
        const [r, g, b] = Chroma.toRgb({ l: light, c: chroma, h: hue });
        const offset = (y * size + x) * 4;
        image.data[offset] = r;
        image.data[offset + 1] = g;
        image.data[offset + 2] = b;
        image.data[offset + 3] = Math.min(255, (1 - radius) * center * 255);
      }
    }
    context.putImageData(image, 0, 0);
  }

  function showPoint(node, color) {
    node.hidden = !color;
    if (!color) return;
    const angle = color.h / 360 * Chroma.tau;
    const radius = Chroma.radiusOf(color) * 50;
    node.style.left = `${50 + radius * Math.cos(angle)}%`;
    node.style.top = `${50 + radius * Math.sin(angle)}%`;
  }

  function renderWheel(reference, color, readOnly) {
    drawWheel(Math.round(shade * 100) / 100);
    wheel.setAttribute('aria-disabled', readOnly);
    const mode = element('mode');
    mode.textContent = reference ? 'С привязкой' : 'Свободный выбор';
    mode.classList.toggle('on', Boolean(reference));
    element('wheel-help').textContent = readOnly ? 'Открепите образец, чтобы изменить его' : reference ? (reference.c < .004 ? 'Светлота регулирует оттенок серого' : 'Пунктир показывает разрешённые оттенки') : 'Нажмите на круг или перетащите точку';
    const hues = reference ? Chroma.angles(state.mode, reference) : [];
    const key = readOnly ? '' : hues.join(',');
    if (key !== guideKey) {
      guideKey = key;
      guides.replaceChildren(...(readOnly ? [] : hues.map(hue => {
        const ray = document.createElement('span');
        ray.className = 'guide';
        ray.style.transform = `rotate(${hue}deg)`;
        return ray;
      })));
    }
    showPoint(marker, color);
    if (color) marker.style.background = active().hex;
    showPoint(intent, reference && rawPoint && !readOnly ? rawPoint : null);
  }

  function renderAnchor(reference) {
    const locks = locked();
    const basis = anchor();
    const key = locks.map(swatch => `${state.swatches.indexOf(swatch)}:${swatch.id}:${swatch.hex}`).join(',') + `/${basis?.id}`;
    if (key !== anchorKey) {
      anchorKey = key;
      anchorSlot.replaceChildren();
      if (locks.length === 1) {
        const label = document.createElement('span');
        const dot = document.createElement('span');
        label.className = 'anchor-label';
        dot.className = 'anchor-dot';
        dot.style.background = basis.hex;
        label.append(dot, basis.hex);
        anchorSlot.append(label);
      } else if (locks.length > 1) {
        const picker = document.createElement('div');
        picker.className = 'anchor-picker';
        const dropdown = document.createElement('select');
        dropdown.className = 'anchor-select';
        dropdown.setAttribute('aria-label', 'Цвет-опора');
        for (const swatch of locks) {
          const index = state.swatches.indexOf(swatch) + 1;
          dropdown.add(new Option(`${swatch.hex} · ${index}`, swatch.id));
        }
        dropdown.value = basis.id;
        dropdown.addEventListener('change', () => {
          state.anchorId = Number(dropdown.value);
          retune();
          refresh();
          anchorSlot.querySelector('select')?.focus();
        });
        picker.append(dropdown);
        anchorSlot.append(picker);
      }
    }
    let help = 'Закрепите образец, чтобы включить привязку.';
    if (reference?.c < .004) help = 'Серая опора даёт оттенки серого.';
    else if (reference && state.mode === 'wide') help = 'На круге доступны соседние оттенки и контрастные акценты.';
    else if (reference) help = 'Свободные образцы подстраиваются под цвет-опору.';
    element('harmony-help').textContent = help;
    harmonyButtons.forEach(button => button.setAttribute('aria-pressed', button.dataset.mode === state.mode));
  }

  function render() {
    const swatch = active();
    const color = swatch.hex ? Chroma.fromHex(swatch.hex) : null;
    const reference = anchorColor();
    renderSwatches();
    renderWheel(reference, color, swatch.locked);
    renderAnchor(reference);
    hexField.value = swatch.hex ?? '';
    hexField.disabled = swatch.locked;
    element('copy-color').disabled = !swatch.hex;
    element('value-chip').style.background = swatch.hex ?? '';
    range.disabled = swatch.locked;
    range.value = Math.round(shade * 100);
    element('lightness-value').textContent = `${range.value}%`;
    element('selected-title').textContent = `Образец ${state.swatches.indexOf(swatch) + 1}`;
  }

  function clearHexError() {
    valueMessage.hidden = true;
    hexField.removeAttribute('aria-invalid');
  }

  function refresh() {
    rawPoint = null;
    if (active().hex) shade = Chroma.fromHex(active().hex).l;
    clearHexError();
    render();
    save();
  }

  function applyColor(color, exactHex) {
    const swatch = active();
    if (swatch.locked) return;
    clearHexError();
    const reference = anchorColor();
    swatch.input = exactHex ?? Chroma.toHex(color);
    swatch.hex = reference ? Chroma.toHex(Chroma.quantize(color, state.mode, reference)) : swatch.input;
    shade = color.l;
    render();
    save();
  }

  function applyPoint(event) {
    const bounds = wheel.getBoundingClientRect();
    const dx = (event.clientX - bounds.left) / bounds.width * 2 - 1;
    const dy = (event.clientY - bounds.top) / bounds.height * 2 - 1;
    const hue = Math.atan2(dy, dx) / Chroma.tau * 360;
    rawPoint = Chroma.wheelColor(shade, hue, Chroma.clamp(Math.hypot(dx, dy)));
    applyColor(rawPoint);
  }

  wheel.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointerId !== null || active().locked) return;
    pointerId = event.pointerId;
    wheel.setPointerCapture(pointerId);
    applyPoint(event);
  });
  wheel.addEventListener('pointermove', event => { if (pointerId === event.pointerId) applyPoint(event); });
  wheel.addEventListener('lostpointercapture', () => {
    pointerId = null;
    rawPoint = null;
    intent.hidden = true;
  });
  wheel.addEventListener('blur', () => { rawPoint = null; intent.hidden = true; });
  wheel.addEventListener('keydown', event => {
    const keys = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowDown: [0, -.06], ArrowUp: [0, .06] };
    const delta = keys[event.key];
    if (!Array.isArray(delta) || active().locked) return;
    event.preventDefault();
    const previous = rawPoint ?? (active().hex ? Chroma.fromHex(active().hex) : Chroma.wheelColor(shade, 0, .5));
    rawPoint = Chroma.wheelColor(shade, previous.h + delta[0], Chroma.clamp(Chroma.radiusOf(previous) + delta[1]));
    applyColor(rawPoint);
  });

  function commitHex() {
    const swatch = active();
    if (swatch.locked) return;
    let value = hexField.value.trim().replace(/^#/, '').toUpperCase();
    if (!value && !swatch.hex) {
      clearHexError();
      return;
    }
    if (/^[0-9A-F]{3}$/.test(value)) value = [...value].map(letter => letter.repeat(2)).join('');
    const hex = '#' + value;
    if (!isHex(hex)) {
      hexField.setAttribute('aria-invalid', 'true');
      valueMessage.textContent = 'Введите HEX из 3 или 6 символов.';
      valueMessage.hidden = false;
      return;
    }
    rawPoint = null;
    if (hex !== swatch.hex) applyColor(Chroma.fromHex(hex), hex);
    else { clearHexError(); hexField.value = hex; }
  }

  hexField.addEventListener('change', commitHex);
  hexField.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); commitHex(); }
    if (event.key === 'Escape') { clearHexError(); hexField.value = active().hex ?? ''; }
  });
  range.addEventListener('input', () => {
    const value = Number(range.value) / 100;
    const swatch = active();
    rawPoint = null;
    if (!swatch.hex) { shade = value; render(); return; }
    const previous = Chroma.fromHex(swatch.input ?? swatch.hex);
    applyColor(Chroma.wheelColor(value, previous.h, Chroma.radiusOf(previous)));
  });

  harmonyButtons.forEach(button => button.addEventListener('click', () => {
    state.mode = button.dataset.mode;
    retune();
    refresh();
  }));
  element('add').addEventListener('click', () => {
    const id = state.nextId++;
    state.swatches.push({ id, hex: null, input: null, locked: false });
    select(id, true);
  });

  function toast(message) {
    const notice = element('toast');
    notice.textContent = message;
    notice.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { notice.hidden = true; }, 2200);
  }

  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      toast('HEX скопирован');
    } catch {
      const field = document.createElement('textarea');
      field.value = value;
      field.style.cssText = 'position:fixed;opacity:0';
      const focused = document.activeElement;
      document.body.append(field);
      field.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch {}
      field.remove();
      focused?.focus({ preventScroll: true });
      toast(copied ? 'HEX скопирован' : 'Браузер не разрешил копирование');
    }
  }

  element('copy-color').addEventListener('click', () => { if (active().hex) copy(active().hex); });
  element('copy-palette').addEventListener('click', () => copy(state.swatches.map(swatch => swatch.hex).filter(Boolean).join(', ')));
  refresh();
})();
