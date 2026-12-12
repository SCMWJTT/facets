# Facets 0.12.0: Image Objects, build 1

**Agreed with the owner 12 December 2026 · one build · installer `Facets-Setup-0.12.0.exe` · library format 11 · © Cynmark Systems Limited**

## 0. Purpose and ground rules

Facets gets **Image Objects (IOs)**: the editor decides what each photo *does* on a web page (lead, inset, card, poster, gallery, sequence, annotated detail, small map), with its own crop and words for that use. A new, plain **IO test site** shows the result. The contract is **[IO Standard 0.1](IO_Standard_0.1.md)**, with every field in **[io/v0.1.example.json](io/v0.1.example.json)**. The [1.0 draft](Image_Object_Standard.md), [Facets IO notes](Facets_IO_Implementation.md) and [publisher IO notes](Publisher_IO_Implementation.md) are the long-term direction, **not** instructions for this build.

- **Everything is test data.** Build no privacy, eligibility, withdrawal, replay, revision-history, stale-crop or accessibility checks for IOs. Publishing warns; it holds an IO only where section 5 says so.
- **Facets is content-agnostic.** No wording, defaults or samples tied to one subject or place.
- **Shared pieces first.** One type register, one editor, one canvas. Later types (Map Group, Story Bar and so on) must slot in without rework.
- **Don't break anything.** The migration only adds. Fotografia and every site without **Send Image Objects** get exactly what they get today.
- Owner words: **Image Object** (short form IO), **Collection**, **Story**. Add "Image Object" to `tests/words.ts` if needed.
- Read `docs/HANDOVER.md` first; update it and `CLAUDE.md` at the end.

## 1. Storage (library format 11)

Append one migration in `src/main/db/schema.ts` adding a table `image_objects`:

| Column | Notes |
|---|---|
| `id` TEXT primary key | `IO-` + UUID. Copying an IO gives a new ID. |
| `type` TEXT | Type code from the register. |
| `owner_kind` TEXT | `story`, `collection` or `site`. |
| `series_id`, `part_id`, `site_id` | The owner, using the library's own keys (`site_id` only for `site`). Deleting the owner deletes its IOs. |
| `slot` TEXT, `ord` INTEGER | `lead`, `body`, `end`; order default 0. |
| `status` TEXT | `draft` or `ready`. |
| `revision` INTEGER | +1 each time it is marked Ready. |
| `data` TEXT (JSON) | `items` (photo **library ids**, crop, keep, marks, per-item text), `text`, `destination`, `source`, `anchor` and type options (`fade`, `side`, `layout`). Public Photo IDs, Collection IDs and Story ids are resolved only at export. |
| `created_at`, `updated_at` | |

Saving, reordering, marking Ready and deleting go through the existing transaction and Undo conventions. Backups include the table automatically. Store a library-format-10 upgrade test.

## 2. Type register

One file in `src/shared/` (e.g. `io-types.ts`) lists each type: code, display name, allowed owners and slots, number of photos (min/max), required and optional text fields, options with their values and defaults, which canvas tools apply, and how its rough preview is drawn. The Inspector, editor, defaults, checks and export all read from it. Adding a type later means adding an entry and its preview, nothing else.

The eight types, owners and slots for this build:

| Type | Owners | Slots | Photos | Canvas tools |
|---|---|---|---|---|
| Full-width | story, collection, site | lead, body, end | 1 | crop, keep |
| Inset Image | story | body | 1 | crop |
| Gallery Grid | story, collection, site | end | 0+ (or a source) | — |
| Story Card | collection, site | end | 1 | crop (square) |
| Gallery Poster | story, collection, site | lead, end | 1 | crop, keep |
| Photo Sequence | story, collection, site | body, end | 2+ | crop per photo |
| Annotated Detail | story, collection, site | body, end | 1 | crop, point, rectangle |
| Map Inset | story, collection | body, end | 0+ | — |

## 3. What the owner sees

**Inspector tab "Image Objects"** (registered in `inspectors.ts` / `Inspector.tsx` like the other tabs):
- **Collections, a Story or Collection in focus** (no photo selection needed): its IOs grouped by slot, in order, each with type, first photo thumbnail, status (Draft / Ready / Published / Changed since publish) and drag to reorder. **Add Image Object ▾** lists the types allowed for that owner. Double-click or **Edit** opens the editor.
- **Library (or Collections), one photo selected:** every IO that uses it, with owner and type; click to open.
- **Several photos selected:** **Create Image Object from selection** → choose type and owner (defaults to the focused Story) → editor opens with those photos in that order.

**Settings › Sites:** a **Send Image Objects** checkbox per site (off by default), and a list of the site's home-page IOs with **Add** and **Edit** (owner `site`).

**The editor** opens in the centre pane, with Back returning to where it was opened:
1. **Header:** type, owner, slot, order, status, revision. Buttons **Save**, **Mark Ready**, **Back to Draft**, **Duplicate**, **Delete**.
2. **Photos strip:** add from the current selection or the owner's photos, drag to reorder, remove. A photo not in the owner's published Stories gets a small warning mark (section 5), but is allowed.
3. **Canvas:** the selected photo, upright, with zoom and pan. Tools from the register:
   - **Crop:** drag a box; aspect presets Free, 16:9, 1:1, 4:5; outside the crop is dimmed; **Reset**.
   - **Keep visible:** a second box, drawn in a different colour.
   - **Point** and **Rectangle** marks: click or drag to place, drag to move, each with label and note in a side list that can be reordered; numbered as on the site.
   - Numeric x/y/w/h fields for the selected box or point.
4. **Words and options:** only the fields the type uses. Show the photo's own title/caption/alt greyed as the default under each per-item override. For a body slot, an **anchor picker** lists the Story write-up's paragraphs (first line of each) with Before/After.
5. **Preview:** a rough drawing of the type's layout using the crop, keep box, words and marks (wide and narrow width). Label it "Rough preview": the site decides the final look.

**Defaults when created:** Story Card takes the destination Story's cover and name; Full-width and Gallery Poster take the owner's cover; Gallery Grid starts with `source` = the owner; Map Inset starts with no items (meaning all positioned photos).

## 4. Status and publishing

- **Draft** is never sent. **Mark Ready** makes it publishable and adds 1 to the revision. Changing a Ready IO in the editor keeps it Ready and shows "Changed since publish" until published.
- In `publish/orders.ts` add order kind **`io`** with item key `io:<id>`, created only for sites with Send Image Objects on, through the same queue, fingerprint and Undo behaviour as the other kinds. Ready and never published → publish; Ready and fingerprint changed → update; deleted, or owner removed from the site → remove. Back to Draft after publishing leaves the last published version on the site until it is Ready again or deleted.
- Go-to targets: add `{ kind: 'io', ioId }` so Publish › Details opens the editor.
- Use `published_records` as for other kinds, so a job sends only ordered changes and the site always receives the **complete** list (section 2 of the standard).

## 5. Checks (warn by default; new codes in `docs/Error_Codes.md`, set per site like the others)

| Code | Check | Default | Effect |
|---|---|---|---|
| PUB-070 | An IO's owner is not delivered to this site | Block | holds that IO |
| PUB-071 | An item's photo is not in this delivery | Warn | that item is left out; if none are left (and the type needs photos), the IO is held |
| PUB-072 | Required words are empty | Warn | sent as is |
| PUB-073 | A body anchor's paragraph is no longer in the write-up | Warn | sent; the site places it after the write-up |
| PUB-074 | A Story Card's or Poster's destination is not delivered | Warn | sent without a link |

## 6. Export

In `publish/build.ts` / `delivery.ts`, for sites with Send Image Objects on: add `manifest.json.imageObjects = { "standard": "0.1", "objects": [...] }` with every Ready (or last-published) IO for that site, in the shape of the example file. Resolve library ids to Photo IDs, Collection IDs and Story ids. Build each anchor `quote` from the **final cleaned** write-up text (first 60 characters of the paragraph's plain text). Add `io:<id>` record hashes. Keep `format` and `standard: "1.6"`. **Save to folder** writes the same thing, which is how the test site gets its first sample delivery.

## 7. The IO test site (separate repository, separate session)

The owner creates a new repository (e.g. `SCMWJTT/iotest`) and a subdomain, and adds it as a site in Facets with Send Image Objects on. It can be built in parallel, from the example file, before Facets 0.12 exists.

- **Same delivery path as Fotografia** (incoming folder through GitHub, images in R2), with the receive step reduced to unpacking the delivery. Same site technology as Fotografia (Astro) so code can be borrowed. Light theme, plain and clean, no subject-specific wording.
- **Pages:** Home (site-owned IOs, then a plain list of Collections), Collection page, Story page, Photo page and one shared photo viewer. Each page renders, in order: its `lead` IO, its title and write-up with `body` IOs at their anchors, then its `end` IOs. A page with no IOs shows a plain fallback: the Collection's Stories as links, or the Story's photos as a simple grid.
- **The eight types** exactly as in section 5 of the standard: CSS crops from `crop` (`object-fit` / `object-position` against the original aspect ratio), overlay text placed away from `keep` (or below if it doesn't fit), numbered marks with a list underneath, the viewer opening at the clicked photo and keeping the IO's order.
- **Map Inset:** Leaflet with OpenStreetMap tiles from a CDN. A small map of the photos' positions from `photos.json`; click expands to a large map (full-screen overlay); clicking a dot opens the photo in the viewer.
- A page that lists all IOs in the latest delivery with their type and status (shown or skipped and why), so the owner can check what arrived.

## 8. Not in this build (in this order, later)

1. IO words through the editorial exchange (ChatGPT). For now the owner types or pastes them.
2. Map Group (cover, then main photos, then the photos under each), Story Icon, Story Bar.
3. Freehand and curved marks, Comparison Pair, perspectives on IOs, previews per site profile.
4. The deferred rules of the 1.0 draft. Fotografia adopts IOs when Facets is richer.

## 9. Acceptance (the owner, on the test site)

1. Upgrade an existing library: everything else looks and publishes as before; Fotografia's delivery is unchanged.
2. On one Collection with two or three Stories, make at least one IO of each type, mark them Ready and publish. All eight appear in the right places.
3. Use one photo in a Poster (wide crop), a Story Card (square crop) and an Inset (tight crop). Change the Poster's crop and republish: only the Poster changes.
4. Edit a paragraph so an anchor breaks: a warning in Publish; the inset shows after the write-up.
5. Delete an IO and publish: it is gone from the site. Undo the delete, Ready, publish: it is back.
6. A Map Inset with some photos lacking positions shows only the positioned ones, expands, and opens photos.
