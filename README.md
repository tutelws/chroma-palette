# Chroma

Chroma is a browser-based palette editor. [Open the app](https://tutelws.github.io/chroma-palette/).

- **Add color** generates a new swatch that fits the current palette, even if no swatches are locked. Select any unlocked swatch to edit it with the wheel or enter a HEX value.
- Choose a palette-wide mode in **Harmony**. Each mode saves its own swatches, locks, and background. A new mode starts from the current reference and matches the other colors to its own harmony.
- Lock a swatch to keep a reference color fixed. With no locks, the first filled swatch acts as the reference. Choose a reference beside **Harmony** when multiple colors are locked. The slider below the wheel previews the available lightness levels for the selected color.
- Use **Randomize** or press **Space** to generate unlocked colors. When no colors are locked, the entire palette is generated around a new reference and a single harmony.
- Use the **Undo** and **Redo** arrows beside **Background** to revisit palette and background changes. A continuous drag counts as one edit. The shortcuts are **Ctrl/Cmd+Z** and **Ctrl/Cmd+Shift+Z**, with **Ctrl+Y** also available for redo.
- Click a swatch's HEX code to copy it. A confirmation appears next to the clicked code. Below the code, Chroma shows the closest color name from the catalog.
- Open **Background** to preview the palette against another color. **Color snapping** is on by default. It guides new picks and moves the existing background to the closest matching color when enabled or when the reference changes. The lightest and darkest background settings stay at their respective ends when the palette changes. Turn snapping off for free picking or entering an exact HEX. **Night mode** inverts the background's lightness and leaves the palette colors intact.

Palette and background settings are saved in your browser.

Open `index.html` to run locally. GitHub Pages serves the root of the `main` branch. No build step is required.

Color names are sourced from the curated `bestof` subset of [Color Name List 14.51.0](https://github.com/meodai/color-names). Exact HEX matches keep the catalog name. Other colors use the closest match in OKLab. The catalog is distributed under the [MIT license](COLOR-NAMES-LICENSE.txt).
