# Chroma

Chroma is a browser-based palette editor. [Open the app](https://tutelws.github.io/chroma-palette/).

- Add a swatch, select it, and pick a color on the wheel or enter a HEX value.
- Lock a swatch to use it as a harmony anchor. The wheel snaps unlocked colors to the selected harmony, and the lightness slider moves in steps relative to the anchor. Choose an anchor in the editor when multiple colors are locked.
- Click a swatch's HEX code to copy it. Below the code, Chroma shows the closest color name from the catalog.
- Open **Background** to preview the palette against any color. Choose a color on the wheel or enter a HEX value. **Night mode** inverts the background's lightness and leaves the palette colors intact.

Palette and background settings are saved in your browser.

Open `index.html` to run locally. GitHub Pages serves the root of the `main` branch. No build step is required.

Color names are sourced from the curated `bestof` subset of [Color Name List 14.51.0](https://github.com/meodai/color-names). Exact HEX matches keep the catalog name. Other colors use the closest match in OKLab. The catalog is distributed under the [MIT license](COLOR-NAMES-LICENSE.txt).
