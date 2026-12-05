const ColorWheel = (() => {
  const keys = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowDown: [0, -.06], ArrowUp: [0, .06] };

  function positionMarker(node, color) {
    node.hidden = !color;
    if (!color) return;
    const angle = color.h / 360 * Chroma.tau;
    const radius = Chroma.radiusOf(color) * 50;
    node.style.left = (50 + radius * Math.cos(angle)) + '%';
    node.style.top = (50 + radius * Math.sin(angle)) + '%';
  }

  function attach(canvas, { getLightness, getColor, onPick, onReset, onDragStart, onDragEnd, getPreviewLightness = getLightness }) {
    const context = canvas.getContext('2d');
    let pointerId = null;
    let lastPoint = null;
    let lastDrawn;

    function draw() {
      const light = Math.round(getPreviewLightness() * 100) / 100;
      if (lastDrawn === light) return;
      lastDrawn = light;
      const size = canvas.width;
      const center = size / 2;
      const image = context.createImageData(size, size);
      const gamut = Array.from({ length: 720 }, (_, index) => Chroma.maxChroma(light, index / 2));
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

    function reset() {
      lastPoint = null;
      onReset?.();
    }

    function pick(hue, radius) {
      lastPoint = Chroma.wheelColor(getLightness(), hue, Chroma.clamp(radius));
      onPick(lastPoint);
    }

    function pickFromPointer(event) {
      const bounds = canvas.getBoundingClientRect();
      const dx = (event.clientX - bounds.left) / bounds.width * 2 - 1;
      const dy = (event.clientY - bounds.top) / bounds.height * 2 - 1;
      const hue = Math.atan2(dy, dx) / Chroma.tau * 360;
      pick(hue, Math.hypot(dx, dy));
    }

    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || pointerId !== null || canvas.getAttribute('aria-disabled') === 'true') return;
      pointerId = event.pointerId;
      canvas.setPointerCapture(pointerId);
      onDragStart?.();
      pickFromPointer(event);
    });
    canvas.addEventListener('pointermove', event => { if (event.pointerId === pointerId) pickFromPointer(event); });
    canvas.addEventListener('lostpointercapture', () => {
      pointerId = null;
      reset();
      onDragEnd?.();
    });
    canvas.addEventListener('blur', reset);
    canvas.addEventListener('keydown', event => {
      const delta = keys[event.key];
      if (!Array.isArray(delta) || canvas.getAttribute('aria-disabled') === 'true') return;
      event.preventDefault();
      const previous = lastPoint ?? getColor() ?? Chroma.wheelColor(getLightness(), 0, .5);
      pick(previous.h + delta[0], Chroma.radiusOf(previous) + delta[1]);
    });

    return { draw, reset };
  }

  return { attach, positionMarker };
})();
