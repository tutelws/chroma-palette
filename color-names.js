const ColorNames = (() => {
  function coordinates(hex) {
    const { l, c, h } = Chroma.fromHex(hex);
    const radians = h * Chroma.tau / 360;
    return [l, c * Math.cos(radians), c * Math.sin(radians)];
  }

  const namesByHex = new Map(colorNameCatalog);
  const catalog = [...namesByHex].map(([hex, name]) => ({ name, lab: coordinates(hex) }));

  function closest(hex) {
    const exact = namesByHex.get(hex);
    if (exact) return exact;

    const [l, a, b] = coordinates(hex);
    let nearest;
    let shortestDistance = Infinity;
    for (const { name, lab } of catalog) {
      const distance = (l - lab[0]) ** 2 + (a - lab[1]) ** 2 + (b - lab[2]) ** 2;
      if (distance < shortestDistance) {
        nearest = name;
        shortestDistance = distance;
      }
    }
    return nearest;
  }

  return { closest };
})();
