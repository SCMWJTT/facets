# Image Object Standard 0.4 (working subset)

**13 December 2026 · © Cynmark Systems Limited** · *Draft for Facets 0.15, to be agreed with the owner.*

Facets 0.15 sends 0.4. **0.4 only adds to [0.3](IO_Standard_0.3.md)** (which added to 0.2 and 0.1). Every 0.3 record is a valid 0.4 record, and a site that reads 0.4 must still show 0.1 to 0.3 records. Everything is still test data. Field names follow the [1.0 draft](Image_Object_Standard.md) §4.

**For the site team (io.cynmark.app).** Everything new is in sections 2 to 6 and 8: three map types (**Map Group**, **Story Icon**, **Story Bar**), a new place **`atlas`**, an optional link from **Map Inset** to a Map Group, and the **Comparison Pair** (§8). Read `manifest.json › imageObjects.standard` (`"0.1"` to `"0.4"`). Ignore fields and types you don't know. Example records: [io/v0.4.example.json](io/v0.4.example.json).

**Positions.** Markers use **only** the `position` of each photo in `photos.json` (Web Content Standard 1.6 §4 and §7), and the Story's `position` in `series.json` for the anchor. An Image Object never carries coordinates of its own. A photo whose `position` is `null` is shown in the list, never on the map.

## 1. Unchanged from 0.3

Everything in 0.3: the envelope, the record, coordinates as fractions of the whole upright photo, the eight types and their options, the text box, the marks.

## 2. New place: `atlas`

`placement.slot` may be **`atlas`** for `story-icon` and `story-bar`. Such an Image Object is **not shown on the page**: the site uses it on its Atlas (or any map of Stories it has) for the Story in `destination`.

- **One per Story per type:** if a site gets several `story-icon` (or several `story-bar`) records with slot `atlas` for the same Story, the lowest `placement.order` wins, then the lowest `id`.
- A Story with no `story-icon` is shown on the Atlas as the site does today (Web Content Standard 1.6 §6.3).

## 3. `map-group`

A Story told on a map in three levels: **Cover** › **groups** (each with a **Representative**) › **Members**.

```json
{
  "id": "IO-0401-map",
  "type": "map-group",
  "revision": 1,
  "owner": { "kind": "story", "collectionId": "SER-000003", "storyId": "p9" },
  "placement": { "slot": "end", "order": 0 },
  "items": [ { "photoId": "BIRD-00140", "title": "Snowy Egret", "description": "…" } ],
  "destination": { "kind": "story", "collectionId": "SER-000003", "storyId": "p9" },
  "subgroups": [
    { "representative": { "photoId": "BIRD-00141", "title": "Fishing", "description": "…" },
      "members": [ { "photoId": "BIRD-00142" }, { "photoId": "BIRD-00143", "caption": "…" } ] }
  ],
  "anchor": { "kind": "story-position" },
  "atlas": true,
  "storyBarId": "IO-0403-bar"
}
```

| Field | Values | What the site does |
|---|---|---|
| `items` | exactly 1: the **Cover**, with `title` (≤ 60) and `description` (≤ 300) | The first marker. Activating it shows the Representatives. |
| `subgroups` | 1 or more, in order | Each has a `representative` (`photoId`, `title`, `description`, optional `crop`, `alt`) and `members` (1 or more items, in order; `title`, `caption`, `alt`, `crop` optional as for other items). Activating a Representative shows its Members; activating a Member opens that photo in the viewer, with previous and next in that group's order. |
| `anchor` | `{ "kind": "story-position" }` (default) or `{ "kind": "photo", "photoId": "…" }` | Where the map centres at first: the Story's `position`, or that photo's. |
| `atlas` | `true` / missing | `true`: this is the Story's map on the Atlas (activating the Story's marker there opens this group). Missing: only on the page. |
| `storyBarId` | an `IO-` id | Show that Story Bar beside the map when there is room. Only sent when the bar is in the same delivery. |
| `placement.slot` | `lead`, `body`, `end` | Where the map sits on the page, as for other types. |

**Rules:**
- Every photo appears once in a Map Group (Cover, Representatives and Members are all different).
- Markers are **round thumbnails** at each photo's published position. Where markers overlap, offset them and draw a short line to the true point.
- **Without positions:** a photo with `position: null` is in the list, not on the map. If the Cover and every Representative have no position, show the list only (Cover, then each group's Representative and Members, with their words).
- **Readable without hover:** titles and descriptions must be reachable by click, keyboard and touch. Below the map (or on narrow screens instead of it) show the same three levels as a list.
- A `subgroups` entry whose Representative is missing from `photos.json` is left out with its Members.

## 4. `story-icon`

```json
{ "id": "IO-0402-icon", "type": "story-icon", "revision": 1,
  "owner": { "kind": "story", "collectionId": "SER-000003", "storyId": "p9" },
  "placement": { "slot": "atlas", "order": 0 },
  "items": [ { "photoId": "BIRD-00140", "crop": [0.2, 0.1, 0.5, 0.5] } ],
  "destination": { "kind": "story", "collectionId": "SER-000003", "storyId": "p9" },
  "showCount": true }
```

| Field | What the site does |
|---|---|
| `items` | Exactly 1 photo. The `crop` is square (in the photo's real proportions). Draw it as a small square marker or tile, with a visible focus state. |
| `showCount` | `true`: show the number of photos the site holds for that Story. Missing = `false`. |
| — | The label is the Story's title from `series.json`. Activating it opens the Story's Map Group if one has `atlas: true`, else the Story page. |

## 5. `story-bar`

```json
{ "id": "IO-0403-bar", "type": "story-bar", "revision": 1,
  "owner": { "kind": "story", "collectionId": "SER-000003", "storyId": "p9" },
  "placement": { "slot": "atlas", "order": 0 },
  "items": [ { "photoId": "BIRD-00140" } ],
  "destination": { "kind": "story", "collectionId": "SER-000003", "storyId": "p9" },
  "mapGroupId": "IO-0401-map",
  "text": { "headline": "Snowy Egret", "summary": "…" } }
```

| Field | What the site does |
|---|---|
| `items` | Exactly 1: the lead photo at the top of the bar. |
| `text.headline` (required, ≤ 60), `text.summary` (≤ 200) | Under the lead photo. |
| `mapGroupId` **or** `thumbnailPhotoIds` | The row of thumbnails. With `mapGroupId`: the Map Group's Cover, then each Representative followed by its Members, each photo once (first time it appears). With `thumbnailPhotoIds`: that list in that order. A thumbnail opens its photo. If the Map Group is not in the delivery, Facets sends `thumbnailPhotoIds` instead. |
| `placement.slot` | `atlas` (beside the map when the Story is opened there) or `end` (after the write-up on the Story page). |
| — | A link at the bottom opens the Story page. |

## 6. `map-inset`: new optional `mapGroupId`

Map Inset (0.1) may carry `"mapGroupId": "IO-…"`. Then it starts as the Story's marker and, when expanded, opens that Map Group's levels. Without it, unchanged. If the Map Group is not in the delivery, Facets leaves the field out.

## 7. Links between Image Objects

`mapGroupId` and `storyBarId` always name an Image Object **in the same delivery** (Facets checks this). A site that cannot find one ignores the field. Never render a linked object inside itself in a loop.

## 8. `comparison-pair`

Two photos side by side in a set order, each with a short label, and one caption saying what the pair shows (before and after, male and female, dry and wet season).

```json
{ "id": "IO-0405-pair", "type": "comparison-pair", "revision": 1,
  "owner": { "kind": "story", "collectionId": "SER-000003", "storyId": "p9" },
  "placement": { "slot": "end", "order": 1 },
  "items": [
    { "photoId": "BIRD-00141", "title": "Fishing", "crop": [0.1, 0.1, 0.8, 0.8] },
    { "photoId": "BIRD-00150", "title": "In flight", "caption": "Same bird, an hour later." }
  ],
  "text": { "headline": "Two sides of the egret", "caption": "Patient in the shallows, light on the wing: the same egret at the Caroni." },
  "view": "side" }
```

| Field | What the site does |
|---|---|
| `items` | Exactly **2 different** photos, in order: first on the left (on top when stacked on narrow screens). Each has a required `title` (the **label**, ≤ 32, e.g. "Before"), and optional `caption`, `alt`, `crop`, `keep` as for other items. |
| `text.caption` (required, ≤ 220) | What the comparison shows; under the pair. |
| `text.headline` (≤ 60) | Optional heading above the pair. |
| `view` | `side` (default when missing): side by side, matched heights. `slider`: one photo over the other with a handle to drag across (keyboard and touch too); labels at each side. A site without a slider shows `side`. |
| `placement.slot` | `body` (with `anchor`, as for other types) or `end`. |

**Rules:**
- Keep the order on every screen size and in the viewer. Activating a photo opens it in the viewer, with the other as previous/next.
- If one photo is missing from `photos.json`, Facets does not send the pair (a lone photo is not a comparison). A site that finds only one anyway leaves the pair out.
- Labels must stay readable (on the photo with a shade, or just above it).

## 9. Change log

| Version | Date | Change |
|---|---|---|
| 0.4 | 13 Dec 2026 | Facets 0.15 (draft). Types `map-group`, `story-icon`, `story-bar`, `comparison-pair`; place `atlas`; `map-inset.mapGroupId`. Only additions. |
| 0.3 | 13 Dec 2026 | Facets 0.14. `textBox` on posters and full-width images. |
| 0.2 | 13 Dec 2026 | Facets 0.13. Poster and full-width style; more marks. |
| 0.1 | 12 Dec 2026 | Facets 0.12. First working subset. |
