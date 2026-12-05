# Chroma

Chroma is a browser-based palette editor. [Open the app](https://tutelws.github.io/chroma-palette/).

- **Add color** generates a new swatch that fits the current palette, even if no swatches are locked. Select any unlocked swatch to edit it with the wheel or enter a HEX value.
- Choose a palette-wide mode in **Harmony**. Modes share the number and order of swatches and the locks. Each mode saves its colors and background separately.
- Drag a swatch left or right to change its position. On touch screens, drag its grip. You can also focus a swatch and use **Alt+Left** or **Alt+Right**.
- **Wide** combines adjacent, contrasting, and neutral harmonies. The wheel shows each target as a dot, **Harmony points** lists its rules, and the arcs show the permitted deviation. **More harmonies** opens individual rule families, including split complements, tetrads, hexads, neutrals, and an artist-wheel preset.
- **Snapping tolerance**, below the selected color’s HEX field, controls deviation from rule points in three dimensions. At zero, hue uses the outer dots, saturation uses the inner dots, and lightness uses the taller ticks. Higher values widen the hue windows (up to 23° where points are far enough apart), allow up to 4.5 percentage points around each saturation stop, and add lightness steps within 3.5 percentage points of each tonal anchor. Gaps remain at every setting. Background snapping uses the same tolerance.
- The rule catalog draws on [Adobe’s palette guide](https://www.adobe.com/uk/creativecloud/design/discover/color-palette.html), [Adobe’s split and square harmonies](https://blog.adobe.com/en/publish/2020/04/27/color-your-spring-with-adobe-color-gradients), [Itten’s color chords](https://architecture-history.org/books/The%20art%20of%20color%20BY%20%20Itten%2C%20Johannes.pdf#page=62), and [NIST’s bibliography of color harmony](https://nvlpubs.nist.gov/nistpubs/Legacy/LC/nbslettercircular987.pdf). In addition to applying geometric rules directly in [OKLCH](https://www.w3.org/TR/css-color-4/#ok-lab), Wide projects traditional red–yellow–blue wheel relationships onto OKLCH using interpolated hue landmarks.
- **Exact** keeps manually selected swatch and background HEX values without harmony snapping. Randomize still generates a coordinated palette.
- The leftmost locked swatch keeps its exact HEX and serves as the reference. Other locks keep the closest allowed color to their original HEX in each mode. With no locks, the first filled swatch starts as the reference and can be moved without changing the palette. The slider below the wheel previews the available lightness levels for the selected color.
- With multiple locks, the wheel and HEX input rank nearby allowed hues using the same hue affinity and color separation as **Randomize**. Outlined rim points show hues favored by the locked colors. Click a point to pick it directly.
- Use **Randomize** or press **Space** to generate unlocked colors. When no colors are locked, the entire palette is generated around a new reference and a single harmony.
- Use the **Undo** and **Redo** arrows beside **Background** to revisit palette and background changes. A continuous drag counts as one edit. The shortcuts are **Ctrl/Cmd+Z** and **Ctrl/Cmd+Shift+Z**, with **Ctrl+Y** also available for redo.
- Click a swatch's HEX code to copy it. A confirmation appears next to the clicked code. Below the code, Chroma shows the closest color name from the catalog.
- Open **Background** to preview the palette against another color. **Color snapping** is on by default. It guides new picks and moves the existing background to the closest matching color when enabled or when the reference changes. The lightest and darkest background settings stay at their respective ends when the palette changes. Turn snapping off for free picking or entering an exact HEX. **Night mode** inverts the background's lightness and leaves the palette colors intact.

Palette and background settings are saved in your browser.

Open `index.html` to run locally. GitHub Pages serves the root of the `main` branch. No build step is required.

Color names are sourced from the curated `bestof` subset of [Color Name List 14.51.0](https://github.com/meodai/color-names). Exact HEX matches keep the catalog name. Other colors use the closest match in OKLab. The catalog is distributed under the [MIT license](COLOR-NAMES-LICENSE.txt).
