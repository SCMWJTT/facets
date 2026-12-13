# Image Object Standard 0.2 (working subset)

**13 December 2026 · © Cynmark Systems Limited**

Facets 0.13 sends 0.2. **0.2 only adds to [0.1](IO_Standard_0.1.md):** every 0.1 record is a valid 0.2 record, and a site that reads 0.2 must still show 0.1 records. The [1.0 draft](Image_Object_Standard.md) stays the long-term target. Everything is still test data, with none of the 1.0 rules.

**For the site team (io.cynmark.app).** Section 2 lists everything that is new. Read `manifest.json › imageObjects.standard` (`"0.1"` or `"0.2"`). Ignore any field you don't know. Where a new field is missing, behave exactly as in 0.1. Example records: [io/v0.2.example.json](io/v0.2.example.json).

## 1. Unchanged from 0.1

- The envelope (`manifest.json › imageObjects = { standard, objects }`, the complete list for the site).
- The record (`id`, `type`, `revision`, `owner`, `placement`, `items`, `text`, `destination`, `source`).
- Coordinates as fractions of the whole upright photo, boxes `[x, y, width, height]`.
- The eight types.

## 2. New in 0.2

### 2.1 Words on photos: `overlay`, `textPosition`, `textTone`, `buttonStyle`

These apply to **`gallery-poster`**, and to **`full-width`** when its new option `captionOn` is `"image"`.

```json
"overlay": { "kind": "gradient", "from": "bottom", "strength": 0.6, "colour": "dark" },
"textPosition": "auto",
"textTone": "auto",
"buttonStyle": "solid"
```

| Field | Values | Default | What the site does |
|---|---|---|---|
| `overlay.kind` | `gradient`, `solid`, `none` | `gradient` | Shade behind the words so they can be read. `gradient` fades from full strength at the `from` edge to nothing about 70% of the way across. `solid` is an even tint over the whole photo. |
| `overlay.from` | `bottom`, `top`, `left`, `right` | the side the words are on | The edge where the gradient is strongest (gradient only). |
| `overlay.strength` | 0 to 1 | 0.55 | How opaque the shade is at its strongest (0 = clear, 1 = solid). |
| `overlay.colour` | `dark`, `light` | `dark` | Dark shade for light words, light shade for dark words. The site picks its own exact colours. |
| `textPosition` | `auto`, `bottom-left`, `bottom-right`, `top-left`, `top-right`, `left`, `right`, `center` | `auto` | Where the words sit on the photo. `auto` is the 0.1 rule: the side away from the `keep` box. On a narrow screen the site may move the words below the photo. |
| `textTone` | `auto`, `light`, `dark` | `auto` | Colour of the words. `auto` = light on a dark overlay, dark on a light one. |
| `buttonStyle` | `solid`, `outline`, `link`, `none` | `solid` | How `text.actionLabel` is drawn. `none` hides it (the poster still opens its `destination`). |

`full-width` gains `captionOn`: `below` (default, as in 0.1) or `image`, with the caption placed as above. 0.1's `fade` is still accepted. When `overlay` is missing, `fade: "bottom"` means `overlay: { kind: "gradient", from: "bottom" }`.

### 2.2 More marks (Annotated Detail)

0.1 had `point` and `rect`. 0.2 adds three shapes and two fields for every mark.

```json
{ "shape": "arrow", "from": [0.20, 0.80], "to": [0.42, 0.55], "label": "Racket tail", "note": "…", "colour": "yellow", "labelOnPhoto": true }
{ "shape": "circle", "box": [0.35, 0.20, 0.20, 0.15], "label": "Crown", "note": "", "colour": "white" }
{ "shape": "line", "points": [[0.10, 0.60], [0.15, 0.58], [0.22, 0.61]], "label": "Path of the flight", "note": "", "colour": "accent" }
```

| Field | Meaning |
|---|---|
| `shape: "arrow"` | A straight arrow from `from` to `to` (the head is at `to`). Its number sits at `from`. |
| `shape: "circle"` | An ellipse that fills `box`. Its number sits at the top left of the box. |
| `shape: "line"` | A freehand line through `points` (2 to 200 points, already simplified by Facets). Its number sits at the first point. |
| `colour` | `accent` (the site's own), `white`, `black`, `red`, `yellow`. Default `accent`. The site maps each name to its own shade. |
| `labelOnPhoto` | `true`: show the label as a small tag on the photo beside the number. `false` (default): only the number; the label and note go in the numbered list underneath, as in 0.1. |

All marks are still numbered in order, and the numbered list underneath still holds every label and note.

## 3. Change log

| Version | Date | Change |
|---|---|---|
| 0.2 | 13 Dec 2026 | Facets 0.13. Poster and full-width words on the photo (`overlay`, `textPosition`, `textTone`, `buttonStyle`, full-width `captionOn`). Marks `arrow`, `circle`, `line`; `colour` and `labelOnPhoto` on every mark. Only additions. |
| 0.1 | 12 Dec 2026 | Facets 0.12. First working subset: eight types, crop, keep box, point and rectangle marks. |
