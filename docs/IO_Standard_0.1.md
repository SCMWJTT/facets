# Image Object Standard 0.1 (working subset)

**12 December 2026 · © Cynmark Systems Limited** · *Superseded by [IO Standard 0.2](IO_Standard_0.2.md) (only additions; every 0.1 record is valid 0.2).*

This is the contract that Facets 0.12 sends and that the IO test site reads. It is a deliberately small, working subset of the [Image Object Standard 1.0 draft](Image_Object_Standard.md). The 1.0 draft stays as the long-term target. Field names here match 1.0 wherever possible, so later versions add to 0.1 without renaming anything.

Everything is test data. 0.1 has **no** privacy, eligibility, withdrawal, replay, stale-base, change-group, revision-history, stale-geometry or accessibility rules. They come back when Facets is mature.

## 1. What an Image Object is

An **Image Object (IO)** is one editorial use of one or more photos on a web page: a lead image, a card, a gallery, a map and so on. The same photo can be used by many IOs, each with its own crop and its own words. An IO never changes the photo itself.

## 2. Where it travels

The IO list travels inside the existing delivery (`facets-export/1`, Web Content Standard 1.6), as one optional key in `manifest.json`:

```json
"imageObjects": { "standard": "0.1", "objects": [ … ] }
```

- Facets sends this key only to sites that have **Send Image Objects** turned on. Other sites (Fotografia) never see it.
- `objects` is always the **complete** list for that site. An empty list means the site has no IOs. Every IO is listed in `recordHashes` as `io:<id>`.
- No new files and no new images. Every photo an IO uses is already in the delivery's `photos.json`.

## 3. The record

```json
{
  "id": "IO-3f2a…",
  "type": "gallery-poster",
  "revision": 2,
  "owner": { "kind": "story", "collectionId": "SER-000003", "storyId": "p2" },
  "placement": { "slot": "lead", "order": 0 },
  "items": [ { "photoId": "MKTA-00012", "crop": [0.05, 0.10, 0.90, 0.60] } ],
  "text": { "headline": "Saturday at the market" },
  "destination": { "kind": "story", "collectionId": "SER-000003", "storyId": "p2" }
}
```

| Field | Meaning |
|---|---|
| `id` | `IO-` + a generated ID. Never changes, never reused. |
| `type` | One of the eight codes in section 5. |
| `revision` | Goes up by 1 each time the IO is marked Ready again. For information only. |
| `owner` | The page the IO belongs to. `story` (with `collectionId` and `storyId`) = that Story's page. `collection` (with `collectionId`) = that Collection's page. `site` = the home page. |
| `placement.slot` | `lead` (top of the page, one only), `body` (inside the write-up, Story pages only) or `end` (after the write-up, in order). |
| `placement.order` | Whole number, default 0. Lower comes first. Ties: by `id`. For `lead`, the lowest wins and the rest are ignored. |
| `placement.anchor` | `body` only: `{ "quote": "…", "side": "before" \| "after" }`. `quote` is the first 60 characters of the paragraph's plain text as delivered. If no paragraph starts with it, the site puts the IO after the write-up. |
| `items` | Ordered photos. See section 4. |
| `text` | Plain-text words for this use. Which fields apply depends on the type. |
| `destination` | Where a click goes: `{ "kind": "story", collectionId, storyId }` or `{ "kind": "collection", collectionId }`. |

The site ignores fields it does not know, IOs of a type it does not know, and items whose photo is not in `photos.json`.

## 4. Items, crops and marks

```json
{ "photoId": "MKTA-00012", "crop": [x, y, w, h], "keep": [x, y, w, h], "marks": [ … ], "title": "…", "caption": "…", "alt": "…" }
```

- **Coordinates** are fractions of the whole, upright photo: `[0,0]` top left, `[1,1]` bottom right. A box is `[x, y, width, height]`.
- **`crop`**: the part of the photo to show for this use. Omitted = the site's normal framing.
- **`keep`**: the part that must stay visible and free of overlaid text. Used by Gallery Poster and Full-width to place words.
- **`marks`** (Annotated Detail only): ordered list. A point is `{ "shape": "point", "at": [x, y], "label": "…", "note": "…" }`. A rectangle is `{ "shape": "rect", "box": [x, y, w, h], "label": "…", "note": "…" }`. The site numbers them in order.
- **`title`, `caption`, `alt`**: words for this photo in this use only. Omitted = the photo's own text from `photos.json` (or the Story's text for that photo).

## 5. The eight types

| Type | Needs | Optional | What the site does |
|---|---|---|---|
| `full-width` | 1 item | `text.caption`, `fade` (`none`, `left`, `right`, `top`, `bottom`: the edge where text may sit) | A full-width photo, cropped, caption below or on the fade edge. |
| `inset-image` | 1 item, `text.caption`, slot `body` | `side` (`start`, `end`, `auto`) | A small figure beside the paragraph; stacked on phones. Click opens the photo in the viewer. |
| `gallery-grid` | `items` (1 or more) **or** `source` (`{kind:"story"…}` / `{kind:"collection"…}`) | `text.headline`, `text.caption` | A grid in the given order (or the source's order). Click opens the viewer there. |
| `story-card` | 1 item (cover), `destination` (a Story), `text.headline` | `text.summary` | A square card that opens the Story. Facets fills the cover and headline from the Story by default. |
| `gallery-poster` | 1 item, `destination`, `text.headline` | `text.deck`, `text.actionLabel`, `layout` (`overlay` default, `split`, `below`) | A large photo with big words. Overlay text avoids the `keep` box; if it can't fit, the words go below. |
| `photo-sequence` | 2 or more items | `text.headline`, `text.deck`, per-item `caption` | A row of photos in authored order with step captions; the viewer keeps that order. |
| `annotated-detail` | 1 item with at least 1 mark | `text.caption` | The photo with numbered markers, and a numbered list of labels and notes underneath. |
| `map-inset` | owner `story` or `collection` | `items` (else all of the owner's photos that have a position in `photos.json`), `text.headline` | A small map with a dot for each photo. Click expands it to a large map; clicking a dot opens the photo. Photos without a position are left off. |

## 6. Not in 0.1

Map Group, Story Icon, Story Bar, Comparison Pair, freehand and curved marks, per-site revision history, perspectives, IO words through the editorial exchange, previews per site profile, and all the rules listed at the top. See the 1.0 draft for where each is headed.
