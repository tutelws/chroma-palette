const Chroma = (() => {
  const turns = {
    wide: [],
    analogous: [-30, 0, 30],
    complementary: [0, 180],
    triad: [0, 120, 240],
    mono: [0],
    split: [0, 150, 210],
    doubleSplit: [0, 30, 150, 210, 330],
    accented: [0, 30, 180, 330],
    adjacentComplement: [0, 90, 180],
    rectangle: [0, 60, 180, 240],
    square: [0, 90, 180, 270],
    pentad: [0, 120, 240],
    hexad: [0, 60, 120, 180, 240, 300],
    halfCircle: [0, 45, 90, 270, 315],
    artist: [],
    neutral: [],
    exact: []
  };
  const ruleNames = {
    analogous: 'Analogous', complementary: 'Complementary', triad: 'Triadic', mono: 'Monochromatic',
    split: 'Split complementary', doubleSplit: 'Double split complementary', accented: 'Accented analogous',
    adjacentComplement: 'Adjacent complementary', rectangle: 'Rectangular tetrad', square: 'Square tetrad',
    pentad: 'Triad + black and white', hexad: 'Hexadic', halfCircle: 'Half-circle', neutral: 'Neutrals'
  };
  // OKLCH hue landmarks for the twelve sectors of a traditional red–yellow–blue wheel.
  const artistHues = [27, 36, 59, 78, 95, 125, 144, 182, 266, 289, 318, 368, 387];
  const artistRules = ['analogous', 'complementary', 'split', 'triad', 'rectangle', 'square', 'hexad'];
  const defaultTolerance = 75;
  const pointCache = new Map();
  const tau = Math.PI * 2;
  const chromaSteps = [0, .14, .26, .38, .50, .62, .74, .86, 1];
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const wrap = angle => ((angle % 360) + 360) % 360;
  const hueDistance = (a, b) => Math.abs(wrap(a - b + 180) - 180);
  const toLinear = value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  const toSrgb = value => value <= .0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - .055;

  function fromHex(hex) {
    const [r, g, b] = hex.slice(1).match(/../g).map(channel => toLinear(parseInt(channel, 16) / 255));
    const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
    const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
    const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    const light = .2104542553 * l + .793617785 * m - .0040720468 * s;
    const a = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s;
    const z = .0259040371 * l + .7827717662 * m - .808675766 * s;
    return { l: clamp(light), c: Math.hypot(a, z), h: wrap(Math.atan2(z, a) / tau * 360) };
  }

  function linearRgb(light, chroma, hue) {
    const angle = hue * tau / 360;
    const a = chroma * Math.cos(angle);
    const b = chroma * Math.sin(angle);
    const l = (light + .3963377774 * a + .2158037573 * b) ** 3;
    const m = (light - .1055613458 * a - .0638541728 * b) ** 3;
    const s = (light - .0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
      -.0041960863 * l - .7034186147 * m + 1.707614701 * s
    ];
  }

  function maxChroma(light, hue) {
    let inside = 0;
    let outside = .45;
    for (let step = 0; step < 15; step += 1) {
      const c = (inside + outside) / 2;
      const fits = linearRgb(light, c, hue).every(channel => channel >= 0 && channel <= 1);
      if (fits) inside = c;
      else outside = c;
    }
    return inside;
  }

  function toRgb({ l, c, h }) {
    return linearRgb(l, c, h).map(value => Math.round(255 * clamp(toSrgb(value))));
  }

  function toHex(color) {
    return '#' + toRgb(color).map(channel => channel.toString(16).padStart(2, '0')).join('').toUpperCase();
  }

  function wheelColor(light, hue, radius) {
    return { l: light, c: maxChroma(light, hue) * radius, h: wrap(hue) };
  }

  function radiusOf(color) {
    return clamp(color.c / (maxChroma(color.l, color.h) || 1));
  }

  function toLab({ l, c, h }) {
    const angle = h * tau / 360;
    return [l, c * Math.cos(angle), c * Math.sin(angle)];
  }

  function invertLightness(hex) {
    const { l, c, h } = fromHex(hex);
    const light = 1 - l;
    return toHex({ l: light, c: Math.min(c, maxChroma(light, h)), h });
  }

  function artistHue(hue, turn) {
    const h = hue < artistHues[0] ? hue + 360 : hue;
    const index = artistHues.findIndex((value, position) => position < 12 && h >= value && h < artistHues[position + 1]);
    const fraction = (h - artistHues[index]) / (artistHues[index + 1] - artistHues[index]);
    const position = wrap((index + fraction) * 30 + turn) / 30;
    const sector = Math.floor(position);
    return wrap(artistHues[sector] + (position - sector) * (artistHues[sector + 1] - artistHues[sector]));
  }

  function harmonyPoints(mode, anchor) {
    if (!anchor || anchor.c < .004 || mode === 'exact' || mode === 'neutral') return [];
    const key = `${mode}:${anchor.h}`;
    if (pointCache.has(key)) return pointCache.get(key);
    const points = [];
    function add(hue, name) {
      const point = points.find(({ h }) => hueDistance(h, hue) < 3);
      if (!point) points.push({ h: hue, rules: [name] });
      else if (!point.rules.includes(name)) point.rules.push(name);
    }
    if (mode !== 'artist') {
      const schemes = mode === 'wide' ? Object.keys(ruleNames).filter(rule => rule !== 'neutral') : [mode];
      for (const scheme of schemes) {
        for (const turn of turns[scheme]) add(wrap(anchor.h + turn), ruleNames[scheme]);
      }
      if (mode === 'wide') add(wrap(anchor.h + 300), 'Rectangular tetrad');
    }
    if (mode === 'wide' || mode === 'artist') {
      for (const scheme of artistRules) {
        for (const turn of turns[scheme]) add(artistHue(anchor.h, turn), `Artist wheel: ${ruleNames[scheme]}`);
      }
      add(artistHue(anchor.h, 300), 'Artist wheel: Rectangular tetrad');
    }
    points.sort((a, b) => a.h - b.h);
    if (pointCache.size >= 96) pointCache.delete(pointCache.keys().next().value);
    pointCache.set(key, points);
    return points;
  }

  function angles(mode, anchor) {
    return harmonyPoints(mode, anchor).map(point => point.h);
  }

  const hueTolerance = tolerance => clamp(tolerance, 0, 100) * .23;
  const radiusTolerance = tolerance => clamp(tolerance, 0, 100) * .00045;
  const neutralLimit = tolerance => .004 + clamp(tolerance, 0, 100) * .0009;
  const isNeutralTint = (color, tolerance, radius = radiusOf(color)) =>
    color.c <= neutralLimit(tolerance) && radius <= chromaSteps[1] + radiusTolerance(tolerance) + .000001;

  function nearestPoint(color, points) {
    return points.reduce((closest, point) => hueDistance(point.h, color.h) < hueDistance(closest.h, color.h) ? point : closest);
  }

  function pointWindow(points, point, tolerance) {
    const index = points.indexOf(point);
    const previous = points.at(index === 0 ? -1 : index - 1);
    const next = points[(index + 1) % points.length];
    const fraction = .4 * clamp(tolerance / 100);
    const leftGap = wrap(point.h - previous.h) || 360;
    const rightGap = wrap(next.h - point.h) || 360;
    return { left: Math.min(hueTolerance(tolerance), leftGap * fraction), right: Math.min(hueTolerance(tolerance), rightGap * fraction) };
  }

  function lightnessSteps(anchor, tolerance = 0) {
    const keys = [0];
    for (let offset = -6; offset <= 6; offset += 1) {
      const lightness = anchor.l + offset * .15;
      if (lightness > .035 && lightness < .965) keys.push(lightness);
    }
    keys.push(1);
    if (!tolerance) return keys;
    const fraction = clamp(tolerance / 100);
    const subdivisions = Math.ceil(3 * fraction);
    return keys.flatMap((key, index) => {
      const levels = [key];
      if (index > 0) {
        const width = Math.min(.035, (key - keys[index - 1]) * .4) * fraction;
        for (let i = subdivisions; i > 0; i -= 1) levels.unshift(key - width * (subdivisions - i + 1) / subdivisions);
      }
      if (index < keys.length - 1) {
        const width = Math.min(.035, (keys[index + 1] - key) * .4) * fraction;
        for (let i = 1; i <= subdivisions; i += 1) levels.push(key + width * i / subdivisions);
      }
      return levels;
    });
  }

  function closestStep(steps, value) {
    return steps.reduce((closest, step) => Math.abs(step - value) < Math.abs(closest - value) ? step : closest);
  }

  function quantize(color, mode, anchor, tolerance = defaultTolerance, forcedLightness) {
    if (!anchor || mode === 'exact') return color;
    const steps = forcedLightness === undefined ? lightnessSteps(anchor, tolerance) : [];
    const l = forcedLightness ?? (steps.length ? closestStep(steps, color.l) : color.l);
    const points = harmonyPoints(mode, anchor);
    const inputRadius = radiusOf(color);
    const nearestRadius = closestStep(chromaSteps, inputRadius);
    const allowance = radiusTolerance(tolerance);
    const radius = clamp(inputRadius, Math.max(0, nearestRadius - allowance), Math.min(1, nearestRadius + allowance));
    let h = color.h;
    const neutralTint = mode === 'wide' && isNeutralTint(color, tolerance, radius);
    if (points.length && Math.max(color.c, maxChroma(l, h) * radius) > .004 && radius > 0 && !neutralTint) {
      const target = nearestPoint(color, points);
      const window = pointWindow(points, target, tolerance);
      const delta = wrap(color.h - target.h + 180) - 180;
      if (delta < -window.left || delta > window.right) h = wrap(target.h + clamp(delta, -window.left, window.right));
    }
    let c = h === color.h && l === color.l && radius === inputRadius ? color.c : maxChroma(l, h) * radius;
    if (mode === 'neutral') c = Math.min(c, neutralLimit(tolerance));
    if (mode === 'mono' && !points.length) c = 0;
    return h === color.h && l === color.l && c === color.c ? color : { l, h, c };
  }

  function inkFor(hex) {
    const channels = hex.slice(1).match(/../g).map(channel => toLinear(parseInt(channel, 16) / 255));
    const luminance = channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
    return luminance > .179 ? '#000000' : '#FFFFFF';
  }

  return { turns, ruleNames, defaultTolerance, tau, chromaSteps, clamp, wrap, fromHex, maxChroma, toRgb, toHex, toLab, wheelColor, radiusOf, angles, harmonyPoints, nearestPoint, pointWindow, hueTolerance, radiusTolerance, isNeutralTint, lightnessSteps, closestStep, quantize, inkFor, invertLightness };
})();

if (typeof module !== 'undefined') module.exports = Chroma;
