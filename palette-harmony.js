const PaletteHarmony = (() => {
  const labOf = hex => Chroma.toLab(Chroma.fromHex(hex));
  const distanceSquared = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const angleDistance = (a, b) => Math.abs(Chroma.wrap(a - b + 180) - 180);
  const referenceHues = (mode, colors) => colors.map(hex => Chroma.angles(mode, Chroma.fromHex(hex))).filter(hues => hues.length);

  function hueMismatch(color, references) {
    if (!color.radius || !references.length) return 0;
    return references.reduce((total, hues) => total + Math.min(...hues.map(hue => angleDistance(hue, color.h))), 0) / references.length;
  }

  function candidates(mode, anchor, lightness = Chroma.lightnessSteps(anchor)) {
    const hues = Chroma.angles(mode, anchor);
    const unique = new Map();

    function add(color, radius) {
      const hex = Chroma.toHex(color);
      if (!unique.has(hex)) unique.set(hex, { ...color, hex, lab: labOf(hex), radius });
    }

    for (const l of lightness) {
      add({ l, c: 0, h: 0 }, 0);
      for (const h of hues) {
        const max = Chroma.maxChroma(l, h);
        for (const radius of Chroma.chromaSteps.slice(1)) add({ l, h, c: max * radius }, radius);
      }
    }
    return [...unique.values()];
  }

  function createMatcher(mode, anchor, related = [], lightness) {
    const references = referenceHues(mode, related);
    const palette = candidates(mode, anchor, lightness).map(color => ({
      color,
      penalty: .006 * Math.min(1, hueMismatch(color, references) / 75)
    }));
    return (hex, lightness) => {
      const lab = labOf(hex);
      let closest;
      let distance = Infinity;
      for (const { color, penalty } of palette) {
        if (lightness !== undefined && color.l !== lightness) continue;
        const delta = distanceSquared(lab, color.lab) + penalty;
        if (delta >= distance) continue;
        closest = color;
        distance = delta;
      }
      return closest?.hex ?? hex;
    };
  }

  function match(colors, mode, anchor) {
    const closest = createMatcher(mode, anchor);
    return colors.map(hex => closest(hex));
  }

  function generate(previousColors, mode, { anchorHex, related = [], random = Math.random } = {}) {
    if (!previousColors.length) return [];
    const result = [];
    if (!anchorHex) {
      const seed = Chroma.wheelColor(.48 + random() * .29, random() * 360, .57 + random() * .29);
      anchorHex = Chroma.toHex(seed);
      result.push(anchorHex);
      if (mode === 'wide') {
        const schemes = ['analogous', 'complementary', 'triad'];
        mode = schemes[Math.floor(random() * schemes.length)];
      }
    }

    const anchor = Chroma.fromHex(anchorHex);
    const otherColors = [...new Set(related)].filter(hex => hex !== anchorHex);
    const references = referenceHues(mode, otherColors);
    const existing = [anchorHex, ...otherColors];
    const used = new Set(existing);
    const existingLab = existing.map(labOf);
    const all = candidates(mode, anchor);
    const usable = all.filter(({ l, radius }) => l >= .23 && l <= .955 && (radius === 0 || radius >= .38));
    const pool = (usable.length ? usable : all).map(color => {
      return {
        color,
        separation: Math.min(...existingLab.map(lab => distanceSquared(lab, color.lab))),
        affinity: -.19 * Math.min(1, hueMismatch(color, references) / 75)
      };
    });

    for (const previous of previousColors.slice(result.length)) {
      const alternatives = pool.filter(({ color }) => !used.has(color.hex) && color.hex !== previous);
      const options = alternatives.length ? alternatives : pool;
      let best = options[0];
      let highest = -Infinity;
      for (const option of options) {
        const score = 2 * Math.min(.28, Math.sqrt(option.separation)) + option.affinity + .09 * option.color.radius + .25 * random();
        if (score <= highest) continue;
        best = option;
        highest = score;
      }
      result.push(best.color.hex);
      used.add(best.color.hex);
      for (const option of pool) {
        option.separation = Math.min(option.separation, distanceSquared(best.color.lab, option.color.lab));
      }
    }
    return result;
  }

  return { match, generate, createMatcher };
})();
