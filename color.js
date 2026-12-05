const Chroma = (() => {
  const turns = {
    wide: [0, 30, 90, 120, 150, 180, 210, 240, 270, 330],
    analogous: [-30, 0, 30],
    complementary: [0, 180],
    triad: [0, 120, 240],
    mono: [0],
    exact: []
  };
  // Full-chroma zones for close hues, complements, and split or triadic accents.
  const wideZones = [[0, 44, 25], [90, 13, 22], [120, 25, 24], [180, 39, 24], [240, 25, 24], [270, 13, 22]];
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

  function angles(mode, anchor) {
    // An achromatic reference has no meaningful hue.
    return anchor.c < .004 ? [] : turns[mode].map(turn => wrap(anchor.h + turn));
  }

  function wideBands(anchor) {
    return anchor.c < .018 ? [] : wideZones.map(([offset, width, fade]) => ({ h: wrap(anchor.h + offset), width, fade }));
  }

  function wideGuidance(color, anchor) {
    const bands = wideBands(anchor);
    if (!bands.length) return { open: true, limit: Infinity };
    const strength = bands.reduce((best, { h, width, fade }) => {
      const t = clamp(1 - (hueDistance(h, color.h) - width) / fade);
      return Math.max(best, t * t * (3 - 2 * t));
    }, 0);
    const quiet = .075 + .055 * clamp(Math.abs(color.l - anchor.l) / .42);
    const limit = quiet + (.4 - quiet) * strength;
    return { zone: strength === 1, muted: color.c <= quiet, softened: color.c > limit + .0015, limit };
  }

  function lightnessSteps(anchor) {
    const steps = [];
    for (let offset = -6; offset <= 6; offset += 1) {
      const lightness = anchor.l + offset * .15;
      if (lightness >= 0 && lightness <= 1) steps.push(lightness);
    }
    return steps;
  }

  function closestStep(steps, value) {
    return steps.reduce((closest, step) => Math.abs(step - value) < Math.abs(closest - value) ? step : closest);
  }

  function quantize(color, mode, anchor) {
    if (!anchor || mode === 'exact') return color;
    if (mode === 'wide') {
      const guidance = wideGuidance(color, anchor);
      return guidance.softened ? { ...color, c: guidance.limit } : color;
    }
    const lightness = closestStep(lightnessSteps(anchor), color.l);
    const hues = angles(mode, anchor);
    if (!hues.length || color.c < .004) return { ...color, l: lightness, c: 0 };

    const hue = hues.reduce((closest, option) => {
      const distance = option => hueDistance(option, color.h);
      return distance(option) < distance(closest) ? option : closest;
    });
    const radius = closestStep(chromaSteps, radiusOf(color));
    return wheelColor(lightness, hue, radius);
  }

  function inkFor(hex) {
    const channels = hex.slice(1).match(/../g).map(channel => toLinear(parseInt(channel, 16) / 255));
    const luminance = channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
    return luminance > .179 ? '#000000' : '#FFFFFF';
  }

  return { turns, tau, chromaSteps, clamp, wrap, fromHex, maxChroma, toRgb, toHex, toLab, wheelColor, radiusOf, angles, wideBands, wideGuidance, lightnessSteps, closestStep, quantize, inkFor, invertLightness };
})();

if (typeof module !== 'undefined') module.exports = Chroma;
