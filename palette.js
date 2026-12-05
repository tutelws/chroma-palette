(() => {
  'use strict';

  const icons = {
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    lock: '<path d="M7.5 10.5V7a4.5 4.5 0 0 1 9 0v3.5"/><path fill="currentColor" fill-rule="evenodd" stroke="none" d="M6.5 10h11a2.5 2.5 0 0 1 2.5 2.5v6a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5v-6A2.5 2.5 0 0 1 6.5 10ZM12 13a1.45 1.45 0 0 0-.75 2.69V18h1.5v-2.31A1.45 1.45 0 0 0 12 13Z"/>',
    unlock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M7.5 10.5V7a4.5 4.5 0 0 1 8.6-1.8M12 14v3"/>',
    close: '<path d="m7 7 10 10M17 7 7 17"/>',
    wordmark: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18m0-18a9 9 0 0 0 0 18M3 12h18"/>',
    background: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="m4.5 19.5 15-15"/>',
    moon: '<path d="M20.8 13A8.9 8.9 0 0 1 11 3.2a9 9 0 1 0 9.8 9.8Z"/>',
    dice: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8" cy="8" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="16" cy="16" r="1.1" fill="currentColor" stroke="none"/>',
    snap: '<path d="M5 5v7a7 7 0 0 0 14 0V5h-4v7a3 3 0 0 1-6 0V5ZM5 8h4m6 0h4"/>',
    undo: '<path d="M9 5l-5 5 5 5m-5-5h10a5 5 0 0 1 0 10h-2"/>',
    redo: '<path d="M15 5l5 5-5 5m5-5H10a5 5 0 0 0 0 10h2"/>',
    grip: '<path stroke-width="3" d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>'
  };
  const element = id => document.getElementById(id);
  const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  document.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });

  const storageKey = 'chroma-palette-v1';
  const paletteVersion = 2;
  const defaultMode = 'wide';
  const defaultBackground = () => ({ hex: '#FFFFFF', night: false, editedAtNight: false, snapping: true, lightnessEdge: 'max' });
  function initial() {
    const seed = '#A98AF2';
    const colors = [seed, ...PaletteHarmony.match(['#F19B93', '#818DEB'], defaultMode, Chroma.fromHex(seed))];
    return {
      swatches: colors.map((hex, index) => ({ id: index + 1, hex, input: hex, locked: false })),
      activeId: 1, mode: defaultMode, nextId: 4, version: paletteVersion,
      background: defaultBackground(), modes: {}, slotIds: [1, 2, 3], locks: {}, tolerance: Chroma.defaultTolerance
    };
  }
  const isHex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

  function lightnessEdge(lightness, steps) {
    if (lightness <= steps[0] + .03) return 'min';
    if (lightness >= steps.at(-1) - .02) return 'max';
    return null;
  }

  function restoreBackgroundEdge(workspace) {
    const { background, swatches, anchorId } = workspace;
    if (Object.hasOwn(background, 'lightnessEdge')) return;
    const locked = swatches.filter(swatch => swatch.locked);
    const basis = locked.find(swatch => swatch.id === anchorId) ?? locked[0] ?? swatches.find(swatch => swatch.hex);
    const steps = basis && background.snapping !== false ? Chroma.lightnessSteps(Chroma.fromHex(basis.hex)) : [0, 1];
    background.lightnessEdge = lightnessEdge(Chroma.fromHex(background.hex).l, steps);
  }

  function readLayout(workspace) {
    if (Array.isArray(workspace.slotIds)) return;
    const previousReference = workspace.swatches.find(swatch => swatch.id === workspace.anchorId && swatch.locked)?.hex;
    workspace.slotIds = workspace.swatches.map(swatch => swatch.id);
    workspace.locks = Object.fromEntries(workspace.swatches.filter(swatch => swatch.locked && swatch.hex).map(swatch => [swatch.id, swatch.hex]));
    for (const profile of Object.values(workspace.modes)) {
      const basis = profile.swatches.find(swatch => swatch.id === profile.anchorId && swatch.locked)
        ?? profile.swatches.find(swatch => swatch.locked) ?? profile.swatches.find(swatch => swatch.hex);
      const selected = profile.swatches.findIndex(swatch => swatch.id === profile.activeId);
      restoreBackgroundEdge(profile);
      profile.referenceHex = basis?.hex;
      profile.activeId = workspace.slotIds[selected];
      profile.swatches = profile.swatches.slice(0, workspace.slotIds.length).map((swatch, index) => ({ ...swatch, id: workspace.slotIds[index] }));
    }
    applyLocks(workspace);
    const basis = workspace.swatches.find(swatch => swatch.locked);
    if (previousReference && basis.hex !== previousReference) matchUnlocked(workspace, basis);
  }

  function applyLocks(workspace) {
    for (const swatch of workspace.swatches) swatch.locked = Object.hasOwn(workspace.locks, swatch.id);
    const [basis, ...remaining] = workspace.swatches.filter(swatch => swatch.locked);
    if (!basis) return;
    basis.input = basis.hex = workspace.locks[basis.id];
    if (!remaining.length) return;
    const matched = PaletteHarmony.match(remaining.map(swatch => workspace.locks[swatch.id]), workspace.mode, Chroma.fromHex(basis.hex), workspace.tolerance);
    remaining.forEach((swatch, index) => { swatch.input = swatch.hex = matched[index]; });
  }

  function matchUnlocked(workspace, basis, useIntent = false) {
    const editable = workspace.swatches.filter(swatch => swatch.hex && !swatch.locked && swatch.id !== basis.id);
    if (!editable.length) return;
    const wanted = editable.map(swatch => useIntent ? swatch.input ?? swatch.hex : swatch.hex);
    const matched = PaletteHarmony.match(wanted, workspace.mode, Chroma.fromHex(basis.hex), workspace.tolerance);
    editable.forEach((swatch, index) => {
      swatch.hex = matched[index];
      if (!useIntent) swatch.input = wanted[index];
    });
  }

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved?.swatches?.length && saved.swatches.every(swatch => Number.isSafeInteger(swatch.id) && (swatch.hex === null || isHex(swatch.hex)) && (swatch.input === null || isHex(swatch.input)) && (!swatch.locked || swatch.hex)) && Object.hasOwn(Chroma.turns, saved.mode)) {
        if (saved.version === undefined && saved.mode === 'analogous') saved.mode = defaultMode;
        saved.version = paletteVersion;
        saved.tolerance = Number.isFinite(saved.tolerance) ? Chroma.clamp(saved.tolerance, 0, 100) : Chroma.defaultTolerance;
        if (saved.activeId !== null && !saved.swatches.some(swatch => swatch.id === saved.activeId)) saved.activeId = saved.swatches[0].id;
        saved.nextId = saved.swatches.reduce((id, swatch) => Math.max(id, swatch.id + 1), saved.nextId || 1);
        if (!isHex(saved.background?.hex)) saved.background = defaultBackground();
        saved.modes ??= {};
        if (saved.background.hex === '#F3F3F1' && !saved.background.editedAtNight && !saved.background.custom) {
          saved.background.hex = defaultBackground().hex;
        }
        restoreBackgroundEdge(saved);
        readLayout(saved);
        return saved;
      }
    } catch {}
    return initial();
  }

  const state = restore();
  const historyLimit = 100;
  const storedHistory = state.history;
  delete state.history;
  const prior = readHistory(storedHistory?.prior);
  const later = readHistory(storedHistory?.later);
  let committed = revision();
  let editSource = null;
  const active = () => state.swatches.find(swatch => swatch.id === state.activeId);
  const locked = () => state.swatches.filter(swatch => swatch.locked);
  const anchor = () => state.swatches.find(swatch => swatch.locked);
  const referenceSwatch = () => anchor() ?? state.swatches.find(swatch => swatch.id === state.referenceId && swatch.hex)
    ?? state.swatches.find(swatch => swatch.hex);
  const referenceColor = () => referenceSwatch() ? Chroma.fromHex(referenceSwatch().hex) : null;
  const editingReference = () => state.activeId !== null && active()?.id === referenceSwatch()?.id;
  const editReference = () => editingReference() || state.mode === 'exact' ? null : referenceColor();
  const swatchLevels = reference => reference ? Chroma.lightnessSteps(reference, state.tolerance) : [];
  let manualPickerCache;
  function manualPicker(reference) {
    if (!reference) return null;
    const colors = locked().map(swatch => swatch.hex);
    const key = JSON.stringify([state.mode, state.tolerance, referenceSwatch()?.hex, colors]);
    if (manualPickerCache?.key !== key) {
      manualPickerCache = { key, ...PaletteHarmony.createPicker(state.mode, reference, colors, state.tolerance) };
    }
    return manualPickerCache;
  }
  const swatches = element('swatches');
  const randomizeButton = element('randomize');
  const undoButton = element('undo');
  const redoButton = element('redo');
  const wheel = element('wheel');
  const hexField = element('hex');
  const selectedTitle = element('selected-title');
  const range = element('lightness');
  const ticks = element('lightness-ticks');
  const lightnessHelp = element('lightness-help');
  const marker = element('marker');
  const intent = element('intent');
  const guides = element('guides');
  const anchorSlot = element('anchor-slot');
  const valueMessage = element('value-message');
  const wideFeedback = element('wide-feedback');
  const harmonyButtons = [...element('harmonies').querySelectorAll('button')];
  const moreHarmonies = element('more-harmonies');
  const toleranceSlider = element('tolerance');
  const cards = new Map();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let rawPoint = null;
  let shade = .68;
  let anchorKey;
  let rangeSource;
  let toastTimer;
  let toastAnchor;
  let dragSession;
  let suppressSwatchClick;
  const picker = ColorWheel.attach(wheel, {
    getLightness: () => shade,
    getColor: () => active()?.hex ? Chroma.fromHex(active().hex) : null,
    onDragStart: () => beginEdit(wheel),
    onDragEnd: () => finishEdit(wheel),
    onPick(color) { rawPoint = color; applyColor(color); },
    onReset() { rawPoint = null; intent.hidden = true; }
  });

  function revision() {
    const { swatches, mode, nextId, background, activeId, modes, slotIds, locks, referenceId, tolerance } = state;
    return { activeId, contents: JSON.stringify({ swatches, mode, nextId, background, modes, slotIds, locks, referenceId, tolerance }) };
  }

  function readHistory(stack) {
    if (!Array.isArray(stack)) return [];
    return stack.slice(-historyLimit).filter(entry => {
      try {
        const saved = JSON.parse(entry.contents);
        return (entry.activeId === null || saved.swatches.some(swatch => swatch.id === entry.activeId))
          && Object.hasOwn(Chroma.turns, saved.mode) && isHex(saved.background?.hex);
      } catch { return false; }
    });
  }

  function pushRevision(stack, entry) {
    stack.push(entry);
    if (stack.length > historyLimit) stack.shift();
  }

  function save() {
    if (editSource) return;
    const next = revision();
    if (next.contents !== committed.contents) {
      pushRevision(prior, committed);
      later.length = 0;
    }
    committed = next;
    undoButton.disabled = prior.length === 0;
    redoButton.disabled = later.length === 0;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ...state, history: { prior, later } }));
    } catch {
      try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
    }
  }

  function beginEdit(source) {
    if (editSource === source) return;
    finishEdit();
    editSource = source;
  }

  function finishEdit(source) {
    if (!editSource || (source && source !== editSource)) return;
    editSource = null;
    save();
  }

  function groupSlider(slider) {
    slider.addEventListener('pointerdown', event => {
      if (event.button === 0 && !slider.disabled) beginEdit(slider);
    });
    slider.addEventListener('change', () => finishEdit(slider));
    slider.addEventListener('blur', () => finishEdit(slider));
  }

  function restoreRevision(from, to) {
    finishSwatchDrag(false);
    finishEdit();
    const target = from.pop();
    if (!target) return;
    pushRevision(to, committed);
    committed = target;
    Object.assign(state, { modes: {}, slotIds: undefined, referenceId: undefined, tolerance: Chroma.defaultTolerance }, JSON.parse(target.contents), { activeId: target.activeId });
    restoreBackgroundEdge(state);
    readLayout(state);
    committed = revision();
    reconcileSwatches();
    refreshBackground();
    refresh();
    if (active()) revealSwatch(cards.get(state.activeId).card);
  }

  function reconcileSwatches() {
    const restoredIds = new Set(state.swatches.map(swatch => swatch.id));
    swatches.querySelectorAll('.is-collapsed[inert]').forEach(card => card.remove());
    for (const [id, { card }] of cards) {
      if (restoredIds.has(id)) continue;
      card.remove();
      cards.delete(id);
    }
    let nextCard = swatches.firstElementChild;
    for (const { id } of state.swatches) {
      const { card } = cards.get(id) ?? makeCard(id);
      if (card !== nextCard) swatches.insertBefore(card, nextCard);
      nextCard = card.nextElementSibling;
    }
  }

  function retune(useIntent = false) {
    const basis = referenceSwatch();
    if (!basis) return;
    retuneBackground(useIntent);
    matchUnlocked(state, basis, useIntent);
  }

  function revealSwatch(card, smooth = false) {
    const track = swatches.getBoundingClientRect();
    const bounds = card.getBoundingClientRect();
    const delta = bounds.left < track.left ? bounds.left - track.left : Math.max(0, bounds.right - track.right);
    if (delta) swatches.scrollBy({ left: delta, behavior: smooth ? 'smooth' : 'instant' });
  }

  function moveSwatch(id, target) {
    const origin = state.slotIds.indexOf(id);
    if (origin < 0 || target === origin || target < 0 || target >= state.slotIds.length) return;
    const previousReference = referenceSwatch();
    if (!anchor()) state.referenceId = previousReference?.id;
    const [swatch] = state.swatches.splice(origin, 1);
    state.swatches.splice(target, 0, swatch);
    state.slotIds.splice(origin, 1);
    state.slotIds.splice(target, 0, id);
    if (previousReference?.id !== referenceSwatch()?.id) {
      applyLocks(state);
      retune();
    }
    reconcileSwatches();
    refresh();
  }

  function startSwatchDrag(event, id, card) {
    if (event.button !== 0 || !event.isPrimary || state.slotIds.length < 2) return;
    finishSwatchDrag(false);
    suppressSwatchClick = undefined;
    dragSession = {
      id, card, pointerId: event.pointerId, control: event.currentTarget,
      startX: event.clientX, startY: event.clientY, x: event.clientX,
      offset: event.clientX - card.getBoundingClientRect().left
    };
  }

  function positionSwatchDrag(drag) {
    const trackLeft = swatches.getBoundingClientRect().left - swatches.scrollLeft;
    const source = drag.slots[drag.origin];
    const last = drag.slots.at(-1);
    const left = Chroma.clamp(drag.x - trackLeft - drag.offset, drag.slots[0].left, last.left + last.width - source.width);
    const center = left + source.width / 2;
    let target = drag.origin;
    while (target > 0 && center < (drag.slots[target - 1].center + drag.slots[target].center) / 2) target -= 1;
    while (target < drag.slots.length - 1 && center > (drag.slots[target + 1].center + drag.slots[target].center) / 2) target += 1;
    drag.target = target;
    drag.slots.forEach((slot, index) => {
      let translate = 0;
      if (index === drag.origin) translate = left - source.left;
      else if (index > drag.origin && index <= target) translate = drag.slots[index - 1].left - slot.left;
      else if (index < drag.origin && index >= target) translate = drag.slots[index + 1].left - slot.left;
      slot.card.style.translate = `${translate}px`;
    });
  }

  function scrollSwatchDrag(drag) {
    const track = swatches.getBoundingClientRect();
    const reach = 34;
    const left = Chroma.clamp((track.left + reach - drag.x) / reach);
    const right = Chroma.clamp((drag.x - track.right + reach) / reach);
    const before = swatches.scrollLeft;
    if (left || right) swatches.scrollLeft += 12 * (right - left);
    if (before !== swatches.scrollLeft) positionSwatchDrag(drag);
    drag.frame = requestAnimationFrame(() => scrollSwatchDrag(drag));
  }

  function finishSwatchDrag(commit) {
    const drag = dragSession;
    if (!drag) return;
    dragSession = undefined;
    if (!drag.slots) return;
    cancelAnimationFrame(drag.frame);
    if (drag.control.hasPointerCapture(drag.pointerId)) drag.control.releasePointerCapture(drag.pointerId);
    suppressSwatchClick = drag.id;
    const before = drag.slots.map(({ card }) => [card, card.getBoundingClientRect().left]);
    swatches.classList.remove('is-reordering');
    drag.card.classList.remove('is-dragged');
    drag.slots.forEach(({ card }) => { card.style.translate = ''; });
    if (commit) moveSwatch(drag.id, drag.target);
    if (!reducedMotion.matches) {
      for (const [card, start] of before) {
        const delta = start - card.getBoundingClientRect().left;
        if (Math.abs(delta) > .5) card.animate([{ transform: `translateX(${delta}px)` }, { transform: 'none' }], { duration: 180, easing: 'ease-out' });
      }
    }
  }

  document.addEventListener('pointermove', event => {
    const drag = dragSession;
    if (!drag || drag.pointerId !== event.pointerId) return;
    drag.x = event.clientX;
    if (!drag.slots) {
      const distance = Math.abs(drag.x - drag.startX);
      if (distance < 9 || distance < Math.abs(event.clientY - drag.startY)) return;
      const trackLeft = swatches.getBoundingClientRect().left - swatches.scrollLeft;
      drag.origin = state.slotIds.indexOf(drag.id);
      drag.slots = state.slotIds.map(id => {
        const { card } = cards.get(id);
        const rect = card.getBoundingClientRect();
        const left = rect.left - trackLeft;
        return { card, left, width: rect.width, center: left + rect.width / 2 };
      });
      drag.control.setPointerCapture(event.pointerId);
      swatches.classList.add('is-reordering');
      drag.card.classList.add('is-dragged');
      scrollSwatchDrag(drag);
    }
    event.preventDefault();
    positionSwatchDrag(drag);
  });
  document.addEventListener('pointerup', event => {
    if (dragSession?.pointerId === event.pointerId) finishSwatchDrag(true);
  });
  document.addEventListener('pointercancel', event => {
    if (dragSession?.pointerId === event.pointerId) finishSwatchDrag(false);
  });

  function afterResize(card, finish) {
    card.getBoundingClientRect();
    const animations = card.getAnimations();
    if (animations.length) Promise.allSettled(animations.map(animation => animation.finished)).then(finish);
    else finish();
  }

  function select(id, focus = false, reveal = true) {
    state.activeId = id;
    picker.reset();
    rangeSource = undefined;
    shade = active().hex ? Chroma.fromHex(active().hex).l : .68;
    clearHexError();
    render();
    if (focus) cards.get(id).select.focus({ preventScroll: true });
    if (reveal) revealSwatch(cards.get(id).card);
    save();
  }

  function toggleLock(id) {
    const swatch = state.swatches.find(item => item.id === id);
    if (!swatch?.hex) return;
    if (swatch.locked) delete state.locks[id];
    else state.locks[id] = swatch.hex;
    swatch.input = swatch.hex;
    applyLocks(state);
    retune();
    refresh();
  }

  function deleteSwatch(id) {
    if (state.swatches.length === 1) return;
    const index = state.swatches.findIndex(swatch => swatch.id === id);
    const wasLocked = state.swatches[index].locked;
    const wasReference = referenceSwatch()?.id === id;
    const { card } = cards.get(id);
    cards.delete(id);
    card.inert = true;
    card.classList.add('is-collapsed');
    state.swatches.splice(index, 1);
    state.slotIds.splice(index, 1);
    delete state.locks[id];
    for (const profile of Object.values(state.modes)) profile.swatches = profile.swatches.filter(swatch => swatch.id !== id);
    if (wasLocked) applyLocks(state);
    if (wasReference) retune();
    else if (wasLocked) retuneBackground();
    if (state.activeId === id) select(state.swatches[Math.min(index, state.swatches.length - 1)].id, true, false);
    else {
      refresh();
      cards.get(state.activeId)?.select.focus({ preventScroll: true });
    }
    afterResize(card, () => card.remove());
  }

  function makeCard(id) {
    const card = document.createElement('div');
    card.className = 'swatch';
    card.innerHTML = `<button type="button" class="swatch-select" aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"></button><button type="button" class="icon-button grip" tabindex="-1">${icon('grip')}</button><button type="button" class="icon-button remove">${icon('close')}</button><div class="swatch-meta"><div class="swatch-name"><button type="button" class="swatch-copy"><span class="swatch-value"></span>${icon('copy')}</button><span class="swatch-caption"></span></div><button type="button" class="icon-button pin"></button></div>`;
    const selectButton = card.querySelector('.swatch-select');
    const grip = card.querySelector('.grip');
    const pin = card.querySelector('.pin');
    const remove = card.querySelector('.remove');
    const copyButton = card.querySelector('.swatch-copy');
    selectButton.addEventListener('click', event => {
      if (event.detail > 0 && suppressSwatchClick === id) {
        suppressSwatchClick = undefined;
        return;
      }
      select(id);
    });
    selectButton.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'touch') startSwatchDrag(event, id, card);
      else suppressSwatchClick = undefined;
    });
    grip.addEventListener('pointerdown', event => startSwatchDrag(event, id, card));
    selectButton.addEventListener('keydown', event => {
      if (!event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      const index = state.slotIds.indexOf(id);
      event.preventDefault();
      moveSwatch(id, index + (event.key === 'ArrowLeft' ? -1 : 1));
      selectButton.focus({ preventScroll: true });
      revealSwatch(card);
    });
    pin.addEventListener('click', event => {
      toggleLock(id);
      if (event.detail > 0) cards.get(state.activeId)?.select.focus({ preventScroll: true });
    });
    remove.addEventListener('click', () => deleteSwatch(id));
    copyButton.addEventListener('click', () => {
      const hex = state.swatches.find(swatch => swatch.id === id)?.hex;
      if (hex) copy(hex, copyButton);
    });
    swatches.append(card);
    const parts = { card, select: selectButton, pin, remove, grip, copyButton, value: card.querySelector('.swatch-value'), caption: card.querySelector('.swatch-caption') };
    cards.set(id, parts);
    return parts;
  }

  function renderSwatches() {
    randomizeButton.disabled = state.swatches.every(swatch => swatch.locked);
    state.swatches.forEach((swatch, index) => {
      const parts = cards.get(swatch.id) ?? makeCard(swatch.id);
      const { card, select, pin, remove, grip, copyButton, value, caption } = parts;
      const current = swatch.id === state.activeId;
      card.classList.toggle('active', current);
      card.classList.toggle('empty', !swatch.hex);
      card.style.setProperty('--color', swatch.hex ?? 'transparent');
      card.style.setProperty('--ink', swatch.hex ? Chroma.inkFor(swatch.hex) : 'var(--foreground)');
      const name = `Swatch ${index + 1}`;
      value.textContent = swatch.hex ?? 'Empty swatch';
      if (parts.namedHex !== swatch.hex) {
        caption.textContent = swatch.hex ? ColorNames.closest(swatch.hex) : '';
        parts.namedHex = swatch.hex;
      }
      const description = swatch.hex ? `${swatch.hex}, ${caption.textContent}` : value.textContent;
      select.setAttribute('aria-label', `${name}, ${description}${swatch.locked ? ', locked' : ''}`);
      select.setAttribute('aria-pressed', current);
      copyButton.disabled = !swatch.hex;
      copyButton.setAttribute('aria-label', `Copy ${swatch.hex ?? 'HEX'} from swatch ${index + 1}`);
      copyButton.title = swatch.hex ? `Copy ${swatch.hex}` : '';
      pin.disabled = !swatch.hex;
      pin.title = swatch.locked ? 'Unlock color' : 'Lock color';
      pin.setAttribute('aria-label', `${pin.title}, swatch ${index + 1}`);
      if (pin.getAttribute('aria-pressed') !== String(swatch.locked)) pin.innerHTML = icon(swatch.locked ? 'lock' : 'unlock');
      pin.setAttribute('aria-pressed', swatch.locked);
      remove.disabled = state.swatches.length === 1;
      remove.title = 'Remove swatch';
      remove.setAttribute('aria-label', `Remove swatch ${index + 1}`);
      grip.setAttribute('aria-label', `Drag swatch ${index + 1} to reorder`);
    });
  }

  function renderGuides(container, reference, choose, list, color, recommended = []) {
    const points = Chroma.harmonyPoints(state.mode, reference);
    const radialHue = points.length && color?.c > .01 ? Chroma.nearestPoint(color, points).h : reference?.h;
    const key = JSON.stringify([state.mode, reference?.h, points, radialHue, state.tolerance, recommended]);
    if (container.dataset.hues === key) return;
    container.dataset.hues = key;
    const zones = state.tolerance ? points.map(point => {
      const { left, right } = Chroma.pointWindow(points, point, state.tolerance);
      const zone = document.createElement('span');
      zone.className = 'guide-zone';
      zone.style.background = `conic-gradient(from ${point.h + 90 - left}deg, #ffffff45 0deg ${left + right}deg, transparent ${left + right}deg)`;
      return zone;
    }) : [];
    const dots = points.map(({ h, rules }) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'guide-point';
      dot.tabIndex = -1;
      dot.title = `${Math.round(h)}° · ${rules.join(' / ')}`;
      if (recommended.includes(h)) {
        dot.classList.add('recommended');
        dot.title += ' · Favored by locked colors';
      }
      dot.setAttribute('aria-label', dot.title);
      const angle = h * Chroma.tau / 360;
      dot.style.left = `${50 + 46 * Math.cos(angle)}%`;
      dot.style.top = `${50 + 46 * Math.sin(angle)}%`;
      dot.addEventListener('click', () => choose(h));
      return dot;
    });
    if (reference && state.mode !== 'exact') {
      const center = document.createElement('button');
      center.type = 'button';
      center.tabIndex = -1;
      center.className = 'guide-point neutral';
      center.style.left = center.style.top = '50%';
      center.title = 'Neutrals · black, white, grays and muted tints';
      center.setAttribute('aria-label', center.title);
      center.addEventListener('click', () => choose(null));
      dots.push(center);
    }
    const rings = [];
    if (radialHue !== undefined && state.mode !== 'exact') {
      const angle = radialHue * Chroma.tau / 360;
      for (const radius of Chroma.chromaSteps.slice(1)) {
        const ring = document.createElement('span');
        ring.className = 'guide-ring';
        ring.style.width = `${radius * 100}%`;
        rings.push(ring);
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.tabIndex = -1;
        dot.className = 'guide-point radial';
        dot.title = `Saturation ${Math.round(radius * 100)}%`;
        dot.setAttribute('aria-label', dot.title);
        dot.style.left = `${50 + 50 * radius * Math.cos(angle)}%`;
        dot.style.top = `${50 + 50 * radius * Math.sin(angle)}%`;
        dot.addEventListener('click', () => choose(radialHue, radius));
        rings.push(dot);
      }
    }
    container.replaceChildren(...zones, ...rings, ...dots);
    if (list) {
      list.parentElement.hidden = !dots.length;
      list.replaceChildren(...dots.map(dot => {
        const item = document.createElement('li');
        item.textContent = dot.title;
        return item;
      }));
    }
  }

  function renderWideFeedback(swatch, color, reference) {
    const points = Chroma.harmonyPoints('wide', reference);
    if (color && points.length && swatch.input && swatch.input !== swatch.hex) {
      const wanted = rawPoint ?? Chroma.fromHex(swatch.input);
      const gridColor = Chroma.quantize(wanted, 'wide', reference, state.tolerance);
      const jointFit = manualPicker(reference).fit(wanted);
      if ([jointFit, gridColor].some(fitted => fitted !== wanted && Chroma.toHex(fitted) === swatch.hex)) {
        showColorAdjustment(`${swatch.input} → ${swatch.hex}`, Chroma.toHex(gridColor) === swatch.hex
          ? 'Adjusted to the snapping grid' : 'Adjusted for locked colors');
        return 'Adjusted to tolerance';
      }
    }
    clearColorAdjustment();
    if (!color) return null;
    if (!points.length) return 'Neutral reference';
    if (Chroma.isNeutralTint(color, state.tolerance)) return 'Neutral tone';
    return Chroma.nearestPoint(color, points).rules[0];
  }

  function showColorAdjustment(change, reason) {
    if (wideFeedback.firstElementChild?.textContent === change && wideFeedback.lastChild?.textContent.trim() === reason) return;
    const hex = document.createElement('code');
    hex.textContent = change;
    wideFeedback.replaceChildren(hex, ` ${reason}`);
  }

  function clearColorAdjustment() {
    if (wideFeedback.hasChildNodes()) wideFeedback.replaceChildren();
  }

  function renderWheel(reference, color, readOnly) {
    picker.draw();
    wheel.setAttribute('aria-disabled', readOnly);
    const mode = element('mode');
    mode.textContent = state.mode === 'exact' ? 'Exact HEX' : editingReference() ? 'Reference' : reference ? (state.mode === 'wide' ? 'Soft guidance' : 'Harmony snap') : 'Free pick';
    let help = editingReference() ? 'Set the reference freely. Other swatches follow its rule points.' : 'Click or drag to pick a color.';
    if (!active()) {
      mode.textContent = 'No selection';
      help = 'Select a swatch to edit its color.';
    } else if (readOnly) help = 'Unlock this swatch to edit its color.';
    else if (state.mode === 'exact') help = 'Pick any color or enter its exact HEX.';
    else if (reference && state.mode === 'wide') {
      mode.textContent = renderWideFeedback(active(), color, reference) ?? 'Soft guidance';
      help = mode.textContent === 'Neutral reference' ? 'A neutral reference leaves hue selection open.'
        : 'Rim dots mark hue rules. Inner dots mark saturation. The arcs show allowed hue ranges.';
    }
    else if (reference) help = reference.c < .004 ? 'Adjust lightness to pick a shade of gray.' : 'The guides show where colors snap.';
    if (!reference || readOnly || state.mode !== 'wide') clearColorAdjustment();
    const recommended = readOnly ? [] : manualPicker(reference)?.recommended ?? [];
    if (recommended.length) help = 'Outlined rim dots show hues favored by your locked colors. All dots are selectable.';
    element('wheel-help').textContent = help;
    renderGuides(guides, state.mode === 'exact' ? null : referenceColor(), (hue, radius) => {
      const selected = active();
      if (!selected || selected.locked) return;
      const current = selected.hex ? Chroma.fromHex(selected.hex) : null;
      picker.reset();
      const sample = Chroma.wheelColor(shade, hue ?? 0, radius ?? (hue === null ? 0 : current ? Math.max(.35, Chroma.radiusOf(current)) : .65));
      applyColor(sample, undefined, { keepHue: true });
    }, element('point-list'), color, recommended);
    ColorWheel.positionMarker(marker, color);
    if (color) marker.style.background = active().hex;
    ColorWheel.positionMarker(intent, reference && rawPoint && !readOnly ? rawPoint : null);
  }

  function renderAnchor() {
    const basis = referenceSwatch();
    const key = basis?.id + ':' + basis?.hex;
    if (key !== anchorKey) {
      anchorKey = key;
      anchorSlot.replaceChildren();
      if (basis) {
        const label = document.createElement('span');
        const dot = document.createElement('span');
        label.className = 'anchor-label';
        dot.className = 'anchor-dot';
        dot.style.background = basis.hex;
        label.append('Reference ', dot, basis.hex);
        anchorSlot.append(label);
      }
    }
    harmonyButtons.forEach(button => button.setAttribute('aria-pressed', button.dataset.mode === state.mode));
    moreHarmonies.value = [...moreHarmonies.options].some(option => option.value === state.mode) ? state.mode : '';
    toleranceSlider.disabled = state.mode === 'exact';
    toleranceSlider.value = state.tolerance;
    element('tolerance-value').textContent = `${state.tolerance}%`;
    const levelCount = swatchLevels(basis ? Chroma.fromHex(basis.hex) : null).length;
    element('tolerance-help').textContent = state.mode === 'exact' ? 'Exact keeps the HEX you enter.' : state.tolerance === 0
      ? `Exact hue points · ${levelCount} lightness levels · ${Chroma.chromaSteps.length} saturation levels`
      : `Up to ±${Math.round(Chroma.hueTolerance(state.tolerance))}° hue · ±${+(Chroma.radiusTolerance(state.tolerance) * 100).toFixed(1)}% saturation · ${levelCount} lightness levels`;
  }

  function renderLightness(slider, output, marks, shade, steps, preview, rules = []) {
    const percentage = `${+(shade * 100).toFixed(1)}%`;
    slider.value = shade * 100;
    slider.setAttribute('aria-valuetext', percentage);
    output.textContent = percentage;
    marks.hidden = !steps.length;
    const key = JSON.stringify([steps, rules]);
    if (marks.dataset.levels !== key) {
      marks.dataset.levels = key;
      marks.replaceChildren(...steps.map(level => {
        const tick = document.createElement('span');
        tick.style.left = `${level * 100}%`;
        if (rules.includes(level)) tick.className = 'rule-step';
        return tick;
      }));
    }
    const levels = steps.length ? steps : [0, .125, .25, .375, .5, .625, .75, .875, 1];
    const interval = 100 / (levels.length - 1);
    const fill = levels.map((level, index) => {
      const hex = preview(level);
      if (!steps.length) return `${hex} ${index * interval}%`;
      const start = index === 0 ? 0 : 50 * (levels[index - 1] + level);
      const end = index === levels.length - 1 ? 100 : 50 * (level + levels[index + 1]);
      return `${hex} ${start}% ${end}%`;
    });
    slider.style.setProperty('--lightness-preview', `linear-gradient(90deg, ${fill.join(', ')})`);
    slider.style.setProperty('--thumb-color', preview(shade));
  }

  function stepLightness(slider, steps, event) {
    if (!steps.length) return;
    const index = steps.indexOf(Chroma.closestStep(steps, Number(slider.value) / 100));
    const positions = { ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: steps.length - 1 };
    if (!Object.hasOwn(positions, event.key)) return;
    event.preventDefault();
    slider.value = steps[Chroma.clamp(positions[event.key], 0, steps.length - 1)] * 100;
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function render() {
    const swatch = active();
    const color = swatch?.hex ? Chroma.fromHex(swatch.hex) : null;
    const reference = swatch ? editReference() : null;
    const disabled = !swatch || swatch.locked;
    const steps = disabled ? [] : swatchLevels(reference);
    if (steps.length && !color) shade = Chroma.closestStep(steps, shade);
    renderSwatches();
    renderWheel(reference, color, disabled);
    renderAnchor();
    hexField.value = swatch?.hex ?? '';
    hexField.disabled = disabled;
    range.disabled = disabled;
    const source = rangeSource ?? lightnessSource(swatch, reference);
    renderLightness(range, element('lightness-value'), ticks, shade, steps, level => {
      const sample = Chroma.wheelColor(level, source.h, source.radius);
      return Chroma.toHex(Chroma.quantize(sample, state.mode, reference, state.tolerance));
    }, steps.length ? Chroma.lightnessSteps(reference) : []);
    lightnessHelp.hidden = !steps.length;
    selectedTitle.textContent = swatch ? cards.get(swatch.id).caption.textContent || 'Empty swatch' : 'Select a swatch';
    selectedTitle.style.setProperty('--title-fill', swatch?.hex ?? 'transparent');
    selectedTitle.style.setProperty('--title-ink', swatch?.hex ? Chroma.inkFor(swatch.hex) : 'var(--foreground)');
  }

  function clearHexError() {
    valueMessage.hidden = true;
    hexField.removeAttribute('aria-invalid');
  }

  function refresh() {
    picker.reset();
    rangeSource = undefined;
    shade = active()?.hex ? Chroma.fromHex(active().hex).l : .68;
    clearHexError();
    render();
    save();
  }

  function applyColor(color, exactHex, { keepHue = false } = {}) {
    const swatch = active();
    if (!swatch || swatch.locked) return;
    clearHexError();
    const adjustsPalette = state.mode !== 'exact' && (editingReference() || !referenceSwatch());
    const reference = editReference();
    const joint = keepHue ? null : manualPicker(reference);
    const applied = joint ? joint.fit(color) : Chroma.quantize(color, state.mode, reference, state.tolerance);
    swatch.input = exactHex ?? Chroma.toHex(color);
    swatch.hex = applied === color ? swatch.input : Chroma.toHex(applied);
    shade = applied.l;
    if (adjustsPalette) retune();
    render();
    save();
  }

  function normalizeHex(input) {
    let value = input.trim().replace(/^#/, '').toUpperCase();
    if (/^[0-9A-F]{3}$/.test(value)) value = [...value].map(letter => letter.repeat(2)).join('');
    return '#' + value;
  }

  function commitHex() {
    const swatch = active();
    if (!swatch || swatch.locked) return;
    const hex = normalizeHex(hexField.value);
    if (hex === '#' && !swatch.hex) {
      clearHexError();
      return;
    }
    if (!isHex(hex)) {
      hexField.setAttribute('aria-invalid', 'true');
      valueMessage.textContent = 'Enter a HEX value with 3 or 6 digits.';
      valueMessage.hidden = false;
      return;
    }
    picker.reset();
    if (hex !== swatch.hex) applyColor(Chroma.fromHex(hex), hex);
    else { clearHexError(); hexField.value = hex; }
  }

  hexField.addEventListener('focus', () => hexField.select());
  hexField.addEventListener('click', () => hexField.select());
  hexField.addEventListener('change', commitHex);
  hexField.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); commitHex(); }
    if (event.key === 'Escape') { clearHexError(); hexField.value = active()?.hex ?? ''; }
  });

  function lightnessSource(swatch, reference) {
    const source = Chroma.fromHex(swatch?.input ?? swatch?.hex ?? '#808080');
    const h = reference && swatch?.hex && locked().length > 1 ? Chroma.fromHex(swatch.hex).h : source.h;
    return { h, radius: Chroma.radiusOf(source) };
  }

  range.addEventListener('input', () => {
    const swatch = active();
    if (!swatch) return;
    const steps = swatchLevels(editReference());
    const position = Number(range.value) / 100;
    const value = steps.length ? Chroma.closestStep(steps, position) : position;
    picker.reset();
    if (!swatch.hex) { shade = value; render(); return; }
    rangeSource ??= lightnessSource(swatch, editReference());
    applyColor(Chroma.wheelColor(value, rangeSource.h, rangeSource.radius), undefined, { keepHue: true });
  });
  range.addEventListener('keydown', event => stepLightness(range, swatchLevels(editReference()), event));
  range.addEventListener('blur', () => { rangeSource = undefined; });
  groupSlider(range);

  function selectMode(mode) {
    if (mode === state.mode) return;
    finishSwatchDrag(false);
    const { swatches, background } = state;
    const existing = state.modes[mode];
    const lockKey = JSON.stringify(state.locks);
    state.modes[state.mode] = { swatches, background, referenceHex: referenceSwatch()?.hex, referenceId: state.referenceId, lockKey, tolerance: state.tolerance };
    delete state.modes[mode];
    state.mode = mode;
    const savedSwatches = new Map((existing?.swatches ?? swatches).map(swatch => [swatch.id, swatch]));
    state.swatches = state.slotIds.map(id => ({ id, hex: null, input: null, ...savedSwatches.get(id) }));
    if (existing) state.referenceId = existing.referenceId ?? existing.swatches.find(swatch => swatch.hex)?.id;
    state.activeId = null;
    state.background = existing?.background ?? { ...background };
    restoreBackgroundEdge(state);
    applyLocks(state);
    const missing = state.swatches.filter(swatch => !swatch.hex && !savedSwatches.has(swatch.id));
    if (missing.length) {
      const related = state.swatches.map(swatch => swatch.hex).filter(Boolean);
      const colors = PaletteHarmony.generate(missing.map(() => null), state.mode, { anchorHex: referenceSwatch()?.hex, related, tolerance: state.tolerance });
      missing.forEach((swatch, index) => { swatch.input = swatch.hex = colors[index]; });
    }
    reconcileSwatches();
    refreshBackground();
    if (!existing || existing.referenceHex !== referenceSwatch()?.hex) retune();
    else if (existing.tolerance !== state.tolerance) retune(true);
    else if (existing.lockKey !== lockKey) retuneBackground();
    refresh();
  }

  harmonyButtons.forEach(button => button.addEventListener('click', () => selectMode(button.dataset.mode)));
  moreHarmonies.addEventListener('change', () => {
    if (moreHarmonies.value) selectMode(moreHarmonies.value);
    else moreHarmonies.value = state.mode;
  });
  toleranceSlider.addEventListener('input', () => {
    state.tolerance = Number(toleranceSlider.value);
    applyLocks(state);
    retune(true);
    refresh();
  });
  groupSlider(toleranceSlider);

  function randomizePalette() {
    const editable = state.swatches.filter(swatch => !swatch.locked);
    if (!editable.length) return;
    if (!anchor()) state.referenceId = undefined;
    const colors = PaletteHarmony.generate(editable.map(swatch => swatch.hex), state.mode, {
      anchorHex: anchor()?.hex,
      related: locked().map(swatch => swatch.hex), tolerance: state.tolerance
    });
    editable.forEach((swatch, index) => { swatch.input = swatch.hex = colors[index]; });
    retuneBackground();
    refresh();
  }

  randomizeButton.addEventListener('click', randomizePalette);
  undoButton.addEventListener('click', () => restoreRevision(prior, later));
  redoButton.addEventListener('click', () => restoreRevision(later, prior));
  document.addEventListener('click', event => {
    if (event.detail === 0) return;
    const button = event.target.closest?.('button');
    if (button === document.activeElement) button.blur();
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || (!event.ctrlKey && !event.metaKey) || event.altKey) return;
    if (event.target.closest?.('input:not([type="range"]), textarea, [contenteditable]')) return;
    const key = event.key.toLowerCase();
    const undo = key === 'z' && !event.shiftKey;
    const redo = (key === 'z' && event.shiftKey) || (key === 'y' && event.ctrlKey && !event.shiftKey);
    if (!undo && !redo) return;
    event.preventDefault();
    restoreRevision(undo ? prior : later, undo ? later : prior);
  });
  function finishSliderPointer() {
    const source = editSource;
    if (source instanceof HTMLInputElement) setTimeout(() => finishEdit(source), 0);
  }
  document.addEventListener('pointerup', finishSliderPointer, true);
  document.addEventListener('pointercancel', finishSliderPointer, true);
  window.addEventListener('pagehide', () => finishEdit());
  document.addEventListener('keydown', event => {
    if (event.key !== ' ' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || randomizeButton.disabled) return;
    if (event.target.closest?.('input, textarea, select, [contenteditable], [popover], button:not(.swatch-select), a[href]')) return;
    event.preventDefault();
    if (!event.repeat) randomizePalette();
  });

  element('add').addEventListener('click', () => {
    const id = state.nextId++;
    const related = state.swatches.map(swatch => swatch.hex).filter(Boolean);
    const anchorHex = referenceSwatch()?.hex;
    const [hex] = PaletteHarmony.generate([null], state.mode, { anchorHex, related, tolerance: state.tolerance });
    state.slotIds.push(id);
    state.swatches.push({ id, hex, input: hex, locked: false });
    const { card } = makeCard(id);
    card.classList.add('is-collapsed');
    select(id, true, false);
    card.getBoundingClientRect();
    card.classList.remove('is-collapsed');
    afterResize(card, () => {
      if (state.activeId === id && cards.get(id)?.card === card) revealSwatch(card, !reducedMotion.matches);
    });
  });

  function positionToast() {
    const notice = element('toast');
    if (notice.hidden || !toastAnchor) return;
    const bounds = toastAnchor.getBoundingClientRect();
    if (!toastAnchor.isConnected || bounds.right <= 0 || bounds.left >= innerWidth || bounds.bottom <= 0 || bounds.top >= innerHeight) {
      notice.hidden = true;
      return;
    }
    const beside = bounds.right + notice.offsetWidth + 12 <= innerWidth;
    const left = beside ? bounds.right + 7 : bounds.left;
    const top = beside ? (bounds.top + bounds.bottom - notice.offsetHeight) / 2 : bounds.top - notice.offsetHeight - 6;
    notice.style.left = `${Math.max(8, Math.min(left, innerWidth - notice.offsetWidth - 8))}px`;
    notice.style.top = `${Math.max(8, Math.min(top, innerHeight - notice.offsetHeight - 8))}px`;
  }

  function toast(message, target) {
    const notice = element('toast');
    toastAnchor = target;
    notice.textContent = message;
    notice.hidden = false;
    positionToast();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { notice.hidden = true; }, 2200);
  }

  document.addEventListener('scroll', positionToast, true);
  window.addEventListener('resize', positionToast);

  async function copy(value, target) {
    try {
      await navigator.clipboard.writeText(value);
      toast(`${value} copied`, target);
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
      toast(copied ? `${value} copied` : 'Clipboard access is unavailable', target);
    }
  }

  function setupBackground() {
    const panel = element('background-panel');
    const field = element('background-hex');
    const message = element('background-message');
    const lightness = element('background-lightness');
    const output = element('background-lightness-value');
    const lightnessTicks = element('background-lightness-ticks');
    const backgroundWheel = element('background-wheel');
    const marker = element('background-marker');
    const backgroundGuides = element('background-guides');
    const snapControl = element('background-snap');
    const snapHelp = element('background-snap-help');
    const nightMode = element('night-mode');
    const themeColor = document.querySelector('meta[name="theme-color"]');
    let background = state.background;
    const snapping = () => background.snapping !== false;
    const backgroundReference = () => snapping() && state.mode !== 'exact' ? referenceColor() : null;
    const backgroundLevels = (reference, tolerance = state.tolerance) => reference
      ? [.045, ...Chroma.lightnessSteps(reference, tolerance).filter(level => level > .07 && level < .95), .985] : [];
    const displayedHex = () => background.night === background.editedAtNight ? background.hex : Chroma.invertLightness(background.hex);
    const displayedColor = () => Chroma.fromHex(displayedHex());
    function displayedEdge() {
      const edge = background.lightnessEdge;
      if (!edge || background.night === background.editedAtNight) return edge;
      return edge === 'max' ? 'min' : 'max';
    }
    const wheelLightness = () => {
      const { l } = displayedColor();
      if (l > .9) return .73;
      if (l < .14) return .39;
      return l;
    };
    let rangeColor;
    let matchKey;
    let matchBackground;

    const backgroundPicker = ColorWheel.attach(backgroundWheel, {
      getLightness: wheelLightness,
      getPreviewLightness: () => .69,
      getColor: displayedColor,
      onDragStart: () => beginEdit(backgroundWheel),
      onDragEnd: () => finishEdit(backgroundWheel),
      onPick(color) {
        const steps = backgroundLevels(backgroundReference());
        const step = steps.length ? Chroma.closestStep(steps, color.l) : undefined;
        applyBackground(Chroma.toHex(color), step);
      }
    });

    function renderBackground(requestedLightness) {
      const hex = displayedHex();
      const color = Chroma.fromHex(hex);
      const reference = backgroundReference();
      const steps = backgroundLevels(reference);
      const foreground = Chroma.inkFor(hex);
      const root = document.documentElement;
      root.style.setProperty('--background', hex);
      root.style.setProperty('--foreground', foreground);
      root.style.colorScheme = foreground === '#FFFFFF' ? 'dark' : 'light';
      themeColor.content = hex;
      field.value = hex;
      const source = rangeColor ?? color;
      const radius = Chroma.radiusOf(source);
      renderLightness(lightness, output, lightnessTicks, requestedLightness ?? color.l, steps, level => {
        const sample = Chroma.toHex(Chroma.wheelColor(level, source.h, radius));
        return reference ? snappedHex(sample, steps.length ? Chroma.closestStep(steps, level) : level) : sample;
      }, backgroundLevels(reference, 0));
      snapControl.disabled = state.mode === 'exact';
      snapControl.checked = snapping() && !snapControl.disabled;
      snapHelp.hidden = !snapping() && !snapControl.disabled;
      snapHelp.textContent = snapControl.disabled ? 'Exact mode keeps your background HEX.'
        : reference && state.mode === 'wide' ? 'Background hue, saturation, and lightness use the palette’s snapping tolerance.'
          : reference ? 'New picks follow this palette’s harmony.' : 'Add a color to guide new picks.';
      nightMode.checked = background.night;
      marker.style.background = hex;
      ColorWheel.positionMarker(marker, color);
      renderGuides(backgroundGuides, reference, (hue, radius) => {
        const steps = backgroundLevels(backgroundReference());
        const target = wheelLightness();
        const shade = steps.length ? Chroma.closestStep(steps, target) : target;
        applyBackground(Chroma.toHex(Chroma.wheelColor(shade, hue ?? 0, radius ?? (hue === null ? 0 : .58))), shade);
      }, null, color);
      if (panel.matches(':popover-open')) backgroundPicker.draw();
    }

    function clearBackgroundError() {
      message.hidden = true;
      field.removeAttribute('aria-invalid');
    }

    function snappedHex(hex, requestedLightness) {
      const reference = backgroundReference();
      if (!reference || (requestedLightness === undefined && /^#(?:FFFFFF|000000)$/i.test(hex))) return hex;
      const basis = referenceSwatch();
      const key = [state.mode, basis.hex, state.tolerance].join(',');
      if (matchKey !== key) {
        matchKey = key;
        matchBackground = PaletteHarmony.createMatcher(state.mode, reference, backgroundLevels(reference), state.tolerance);
      }
      return matchBackground(hex, requestedLightness);
    }

    function setBackground(hex, edge) {
      background.hex = hex;
      background.editedAtNight = background.night;
      background.custom = true;
      background.lightnessEdge = edge;
    }

    function retuneBackground(useIntent = false) {
      const current = displayedHex();
      const wanted = useIntent && background.requestedAtNight === background.night ? background.requestedHex ?? current : current;
      const reference = backgroundReference();
      if (reference && !/^#(?:FFFFFF|000000)$/i.test(wanted)) {
        const steps = backgroundLevels(reference);
        const edge = displayedEdge();
        const lightness = Chroma.fromHex(current).l;
        const max = steps.at(-1) ?? Math.max(lightness, .985);
        const min = steps[0] ?? Math.min(lightness, .045);
        const level = edge === 'max' ? max : edge === 'min' ? min : undefined;
        const closest = snappedHex(wanted, level);
        if (closest !== current) setBackground(closest, edge ?? lightnessEdge(Chroma.fromHex(closest).l, steps.length ? steps : [0, 1]));
      }
      renderBackground();
    }

    function applyBackground(hex, requestedLightness) {
      clearBackgroundError();
      const reference = backgroundReference();
      const closest = snappedHex(hex, requestedLightness);
      const level = requestedLightness ?? Chroma.fromHex(closest).l;
      const steps = backgroundLevels(reference);
      background.requestedHex = hex;
      background.requestedAtNight = background.night;
      setBackground(closest, lightnessEdge(level, steps.length ? steps : [0, 1]));
      renderBackground(requestedLightness);
      save();
    }

    function commitBackgroundHex() {
      const hex = normalizeHex(field.value);
      if (!isHex(hex)) {
        field.setAttribute('aria-invalid', 'true');
        message.textContent = 'Enter a HEX value with 3 or 6 digits.';
        message.hidden = false;
        return;
      }
      if (hex !== displayedHex()) {
        backgroundPicker.reset();
        applyBackground(hex);
      } else {
        clearBackgroundError();
        field.value = hex;
      }
    }

    field.addEventListener('change', commitBackgroundHex);
    field.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); commitBackgroundHex(); }
      if (event.key === 'Escape' && field.value !== displayedHex()) {
        event.preventDefault();
        clearBackgroundError();
        field.value = displayedHex();
      }
    });
    lightness.addEventListener('input', () => {
      rangeColor ??= displayedColor();
      const steps = backgroundLevels(backgroundReference());
      const position = Number(lightness.value) / 100;
      const shade = steps.length ? Chroma.closestStep(steps, position) : position;
      const color = Chroma.wheelColor(shade, rangeColor.h, Chroma.radiusOf(rangeColor));
      backgroundPicker.reset();
      applyBackground(Chroma.toHex(color), shade);
    });
    lightness.addEventListener('keydown', event => stepLightness(lightness, backgroundLevels(backgroundReference()), event));
    lightness.addEventListener('change', () => { rangeColor = null; renderBackground(); });
    groupSlider(lightness);
    snapControl.addEventListener('change', () => {
      background.snapping = snapControl.checked;
      rangeColor = null;
      clearBackgroundError();
      backgroundPicker.reset();
      retuneBackground();
      save();
    });
    nightMode.addEventListener('change', () => {
      background.night = nightMode.checked;
      backgroundPicker.reset();
      clearBackgroundError();
      renderBackground();
      save();
    });
    panel.addEventListener('toggle', event => {
      if (event.newState === 'open') renderBackground();
      else { clearBackgroundError(); field.value = displayedHex(); }
    });
    renderBackground();
    return {
      retuneBackground,
      refreshBackground() {
        background = state.background;
        rangeColor = null;
        clearBackgroundError();
        backgroundPicker.reset();
        renderBackground();
      }
    };
  }

  const { retuneBackground, refreshBackground } = setupBackground();
  refresh();
})();
