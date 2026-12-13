# Image Object Standard 0.3 (working subset)

**13 December 2026 · © Cynmark Systems Limited**

Facets 0.14 sends 0.3. **0.3 only adds to [0.2](IO_Standard_0.2.md)** (which only added to [0.1](IO_Standard_0.1.md)). Every 0.2 record is a valid 0.3 record, and a site that reads 0.3 must still show 0.1 and 0.2 records. Everything is still test data.

**For the site team (io.cynmark.app).** Section 2 is everything new: a **text box** the author draws on the photo for the words, with an optional see-through panel behind them. Read `manifest.json › imageObjects.standard` (`"0.1"`, `"0.2"` or `"0.3"`). Ignore any field you don't know. Where `textBox` is missing, behave exactly as in 0.2. Example records: [io/v0.3.example.json](io/v0.3.example.json).

**Please also check 0.2 first.** The owner's first poster test showed the words in a band under the photo. If the site does not read `overlay`, `textPosition`, `textTone` and `buttonStyle` yet (0.2 §2.1), that is the first thing to add.

## 1. Unchanged from 0.2

Everything in 0.2: the envelope, the record, coordinates as fractions of the whole upright photo, the eight types, `overlay`, `textPosition`, `textTone`, `buttonStyle`, full-width `captionOn`, the five mark shapes with `colour` and `labelOnPhoto`.

## 2. New in 0.3: `textBox`

Applies to **`gallery-poster`** with `layout: "overlay"`, and to **`full-width`** with `captionOn: "image"`.

```json
"textBox": {
  "box": [0.04, 0.30, 0.42, 0.60],
  "align": "left",
  "size": "l",
  "deck": "full",
  "panel": { "colour": "dark", "opacity": 0.6, "corners": "rounded" }
}
```

| Field | Values | Default | What the site does |
|---|---|---|---|
| `box` | `[x, y, width, height]` | — (required) | Where the words go, as fractions of the **crop** (the part of the photo shown), not of the whole photo: `[0, 0, 1, 1]` is the whole crop. Put the words inside this box. |
| `align` | `left`, `center`, `right` | `left` | Alignment of every line, the button included. |
| `size` | `s`, `m`, `l` | `m` | The headline's size (or the caption's, for full-width). The site picks the actual sizes and scales them with the box's width. |
| `deck` | `full`, `shorten` | `full` | `full`: show the whole supporting line, even if it overflows the box downwards. `shorten`: the site may cut it to fit the box, ending with "…". Posters only. |
| `panel.colour` | `none`, `dark`, `light` | `none` | A panel filling the box behind the words. `dark` for light words, `light` for dark words. The site picks its exact shades. |
| `panel.opacity` | 0 to 1 | 0.6 | How solid the panel is (0 = clear, 1 = solid). |
| `panel.corners` | `square`, `rounded` | `square` | The panel's corners. |

**Rules for the site:**
- When `textBox` is present, **`textPosition` is ignored**. `textTone`, `buttonStyle` and `overlay` still apply. The overall `overlay` shade and the panel can be used together.
- When `panel.colour` is `none`, `panel` may be left out.
- **On a narrow screen** the site may move the words below the photo, as in 0.1 and 0.2, and then draws the panel as the background of the words.
- The `keep` box stays a hint: the author is responsible for keeping the text box clear of it.

## 3. Change log

| Version | Date | Change |
|---|---|---|
| 0.3 | 13 Dec 2026 | Facets 0.14. `textBox` (place, alignment, size, supporting line fit, see-through panel) on posters and on full-width images with the caption on the photo. Only additions. |
| 0.2 | 13 Dec 2026 | Facets 0.13. `overlay`, `textPosition`, `textTone`, `buttonStyle`, full-width `captionOn`; marks `arrow`, `circle`, `line`, `colour`, `labelOnPhoto`. |
| 0.1 | 12 Dec 2026 | Facets 0.12. First working subset. |
