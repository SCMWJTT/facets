# Facets Image Objects

> **Historical brief.** See the revised [Image Object Standard](Image_Object_Standard.md), [Facets implementation notes](Facets_IO_Implementation.md), and [publisher implementation notes](Publisher_IO_Implementation.md).

**Status:** Implementation specification, revision 1. Proposed addition to Web Content Standard 1.7 and the Feature Standard. The current shipping contract is Web Content Standard 1.6 on `facets-export/1`. Coordinate the shared standards update with Fotografia when the sender and receiver are ready.

**Goal:** After Lightroom, the editor chooses what each photograph does in a Story, gallery, or map. Facets previews and publishes those choices. Fotografia applies them on every publish using its own layouts, with no page-by-page editing.

## 1. One photograph, several uses

- **Photo record.** The existing Photo ID, upright photograph, dimensions, alt text, title, caption, rights, and approved public position remain the source. An Image Object does not grant publication rights or move a photo into a published Story.
- **Image Object (IO).** One editorial placement owns a type, one or more photo references (or a gallery source), and any text, order, framing, or display intent specific to that placement. A photo can have different approved crops for a square Story Card, a wide cover, and an Atlas circle. A Story or Collection's existing cover remains its default selection.
- **VIP image.** A local review status with visible reasons. Facets derives it from Collection, Story, Album, and Feature covers, Story Cards, Gallery Posters, full-width leads, and Map Group anchor images. Editors can flag additional photos, such as key comparison frames. VIP status neither publishes an asset nor changes its meaning on another site. Regular images remain valid and need descriptive alt text.
- **Story and Perspective.** Placement belongs to the Story, Collection, Feature, Album, or site using it. Story-owned placements can belong to a Perspective. The first release supports the existing `general` Perspective. Editorial rationale can live on the draft or the writer's request. Published captions and notes are separate from that private rationale.

## 2. Where it lives in Facets

Use the existing shared, right-hand **Inspector**. Register **Image Objects** as a normal text tab, with the same **+** menu and per-module tab order as the other tabs. Preserve the single selection, the Back behaviour, and the module's existing editing tabs.

| Place | Inspector behaviour |
|---|---|
| **Collections → Story or Collection in focus** | Primary authoring entry. Show the public placements for the selected site and scope, including its existing cover and any Feature that belongs to the Story. Include **Add Image Object**, a list of types, and the order of placements where the slot can repeat. The tab can work with a Story in focus and no photo selected. |
| **Library or Map → one photo selected** | Show why the photo is VIP and every placement that uses it. Selecting a use opens its crop, text, and preview. The photo's default framing can also be edited here. In the Map module, “use this position” opens **Locate** or the Story's existing map-position control for approval. It does not create a private bypass. |
| **Collections, Library or Map → several photos selected** | **Create Image Object from selection** opens the same Inspector and asks for the destination Story or Collection if unclear. Reorder and remove photos before saving. Group actions may select photos for a Map Group, Pair, Sequence, or Grid. Individual crop settings stay per image. |
| **Hierarchies → a publishable Album selected** | Offer the same tab for that Album's cover, Gallery Poster, and Gallery Grid. It acts on the selected node through the shared Inspector. |
| **Editorial → request or result selected** | Include the approved selection, order, and requested words in the existing request workflow. A response can propose the placement copy, captions, map notes, labels, or alternate selection for review. **Edit Image Object** opens the same Inspector. Approval uses the existing accept, edit, reject, and Undo conventions. A response never silently changes the owner's crops, positions, or copy. |
| **Publish → job selected** | Keep the existing **Details** tab for checks and history. List actionable IO warnings with **Review Image Object**, which jumps to the editable placement and lets the editor return to the job. |
| **Settings → Sites** | Select the target site's negotiated IO support and preview profile. Offer an entry to site-owned placements, such as a home lead, using the same Inspector editor. |

### The editing order

1. **Use.** Show the site, owner, type, and where it appears. When opened from a photo, start with its list of uses. When opened from a Story, show that Story's placements. Make the current target explicit when the same photo appears on several sites.
2. **Photos.** Reuse the existing picker or current selection. Show the chosen cover, order, and per-photo eligibility. Private or unavailable candidates show the existing lock or reason. Never silently replace a chosen photo.
3. **Framing.** Draw a focal point, a keep-visible area, or a crop. Show the crop mask and the area outside it. For map thumbnails, show the actual circular mask. Allow keyboard or numeric editing of points and rectangles, and reset to inherited framing.
4. **Words and layout.** Show only controls supported by the selected type. Distinguish a photo's alt text, the Story's caption, and copy for this placement. Link to **Describe** for base photo text and to the Story's **Text** tab for Perspective copy. Keep this tab for IO overrides.
5. **Preview and approve.** Show the site's light and dark previews at wide and narrow sizes. Show the selected placement and the fallback when a crop, contrast, overlay fit, or eligibility check fails. Saving a crop, reordering a group, approving edits, or removing a placement uses the existing transaction and Undo conventions. A draft can be saved incomplete.

Use the same editor for the object regardless of how it was opened. Reuse the tile and menu conventions. Prepare previews in the background and leave the app responsive. This change must be an additive library migration. Keep the current backup behaviour and preserve existing photo IDs, covers, memberships, and public addresses.

## 3. Framing, text, and size

**Units.** Coordinates are relative to the upright, uncropped source JPEG after orientation has been applied. The origin is the upper-left corner. A point is `[x,y]` in the inclusive range 0–1. A rectangle is `[x,y,width,height]` with positive dimensions, wholly inside the frame. These are image coordinates, independent of the photograph's GPS position and the output file's pixel size.

| Field | Meaning and rule |
|---|---|
| `focalPoint` | Where automatic framing should favour the subject. Omitted means centred. |
| `keepVisible` | The protected area that must survive cropping and stay clear of overlay text. Check the actual visible mask, including the corners cut from circular thumbnails. |
| `crops.wide`, `crops.square`, `crops.narrow` | Approved crops for the site's corresponding presentation profiles. The Fotografia preview starts with wide `16:9`, square `1:1`, and narrow `4:5`. Whole-frame display is allowed. The site can publish a different profile for its templates and must choose the same crop key that Facets previews. |
| `safeText.wide`, `safeText.square`, `safeText.narrow` | Optional boxes where text is allowed on the source frame. Project each box into the displayed crop before placing words. A box outside the crop cannot be used. |
| `size` | Display intent, one of `thumbnail`, `inset`, `wide`, or `full`. This is separate from the source file resolution and CSS font size. Each type has a default. |
| `text.layout`, `text.anchor`, `text.align` | Layout is `overlay`, `split`, or `below`. Anchor is one of `top-left`, `top-centre`, `top-right`, `centre-left`, `centre`, `centre-right`, `bottom-left`, `bottom-centre`, `bottom-right`. Alignment is `start`, `centre`, or `end`. Use anchors for a preference and safe boxes for exact control. |
| `text.emphasis`, `text.treatment` | Emphasis is `standard`, `large`, or `display`. Treatment is `auto`, `none`, `gradient`, or `scrim`. Fotografia owns its fonts, size scale, theme colours, and contrast. An unsafe overlay always falls back to visible text outside the image. |

**Precedence.** An approved crop for the active profile takes priority, provided it preserves the protected area. Otherwise try an automatic crop of that profile around the focal point. If it still cuts the protected area, fit the whole photograph inside the frame. The circular thumbnail uses its square framing and can show the whole image inside the circle on a neutral backing. If there are no settings, use the existing site default. A slot-specific value overrides the corresponding photo default. Unset fields inherit. **Reset crop** removes the override and exposes the inherited preview.

**Overlay.** Try the chosen anchor inside the safe area, or the template's default text area when none is drawn. Check rendered bounds, subject overlap, and contrast in the actual light and dark variants. Use readable HTML text. Meet WCAG AA contrast against the background under the words. If the text, scrim, or gradient cannot meet those conditions, use the template's split layout or put the words below the photo, keeping the full message. Never shrink text below the site's readable minimum or silently cut the headline. Narrow and zoomed layouts can fall back independently.

**Resolution.** The first delivery reuses the existing site JPEG renditions and their original ratio. The browser crops to the approved rectangle. Facets previews the effective pixel area after cropping at the sizes the site declares and warns if it is too small. Use the site size preset to choose an available higher-resolution rendition when possible. Never upscale the local export. A placement-only edit does not require another R2 upload or change the base image hash. Dedicated cropped files can be added later through a registered rendition extension with explicit dimensions, hashes, retention, and rollback behaviour.

**Re-exports.** Keep a local revision reference for manually approved geometry. If a Lightroom replacement changes the framing, orientation, or image content, mark its crops, safe boxes, and annotation points **Needs review**. Let the editor compare the old and new image. Until reviewed, use the uncropped photo and text outside it, and omit geometry-dependent callouts. Preserve approved copy and the Photo ID.

## 4. The nine types

Each row describes the inputs Facets must be able to specify, including required fields. Use the common framing controls where relevant. Every photograph still carries its own short alt text. The site may use a reviewed context-specific alt override when the placement changes what the image communicates.

| Display name and type | Required inputs from Facets | Optional inputs and rendering |
|---|---|---|
| **Full-width Image** · `full-width` | One photo and a lead or body placement. | `size` defaults to `full`. Support wide and narrow crops, optional caption and fade treatment. No extra copy required. Show the uncropped photograph when the approved crop cannot preserve the subject. |
| **Map Group** · `map-group` | An anchor reference and **3–6 distinct selected photos**, ordered by editorial intent. Each selected photo gets a short **title** and a **30–50 word note** about the image. Resolve anchor and position references from existing approved public records. | An optional centre cover introduces the group and counts separately. If also in the selection, render it only once as a photo on reveal. The short title is the marker preview. The full note is readable in the details panel by mouse, keyboard, or touch. Use circular thumbnails. If positions overlap, offset the visible markers with lines to the true points. No public position means list-only for that photo. If the anchor or all selected positions are unavailable, render the ordered photo list with its notes. |
| **Inset Image** · `inset-image` | One photo, a caption, and a body placement at a selected passage. The destination is the underlying photo in the owning Story or Feature's gallery, resolved by Photo ID. | Optional `side` of `start`, `end`, or `auto` and `size: inset`. Wide screens may let prose flow alongside. Narrow screens stack the figure in reading order. Open the viewer at that exact image. If the viewer or appropriate gallery is unavailable, use its published photo page. |
| **Gallery Poster** · `gallery-poster` | One cover, a headline, and a published gallery destination, identified by Story, Collection, or Album. | Optional supporting line, action label, crop, safe text area, and typography intent. The site uses a single accessible destination. A gallery-linked **large text banner** is this type using `display` emphasis and `overlay`, `split`, or `below`. The photograph of a boat can sit above big type when words would cover the boat. A freestanding campaign or section banner with no gallery link may be registered later as `text-banner`. |
| **Story Card** · `story-card` | A published Story reference and its default cover or one approved override photo from that Story. Use the Story title unless a short title was supplied. | Square crop, an optional teaser, and optional context drawn from public data. Derive the count from the Story. Resolve the current Story address independently of its title or slug. In Atlas context, activating the Story marker can reveal the Map Group and offer a separate link to read the Story. |
| **Comparison Pair** · `comparison-pair` | Two distinct photos in deliberate order, a shared comparison purpose or caption, and a short label for each view. | Optional crop and short caption per view. Match the rendered heights where this preserves the relevant evidence. Stack in the same order on narrow screens. If one member becomes unavailable, use the approved fallback or omit the pair and warn. Avoid presenting a lone frame as a comparison. |
| **Photo Sequence** · `photo-sequence` | Two or more distinct photos in authored order, with a short caption for each step. | Optional sequence title, shared introduction, and public capture times. Keep the authored order across layouts and the viewer. Chronological or geographic sorting never overrides it. If a required step is unavailable, report the incomplete sequence and use the fallback. |
| **Annotated Detail** · `annotated-detail` | One photo and one or more ordered callouts, each with a point, label, and explanatory note. | Optional region per point and an overall caption. Plot against the upright image and transform points through its displayed crop. Fit the full photo when necessary to keep callouts meaningful. Pair marker numbers with a readable list of notes. On a small screen or without visual markers, the list still explains the details. |
| **Gallery Grid** · `gallery-grid` | Either a published Story, Collection, or Album as the gallery source, **or** a nonempty explicit ordered selection. The rendered gallery contains only eligible public photos. | Optional title, shared introduction or caption, and explicit selection for a smaller gallery. Source-driven galleries follow the owner's existing order. Explicit galleries keep the specified order. Each tile opens the viewer at that Photo ID, with previous and next in that grid. An empty result hides the grid and records a warning. |

**Text on an image.** The visible headline or caption explains the layout or editorial context. Alt text describes the photograph. A Map Group's note is neither a replacement for short alt text nor a hover-only instruction. An accessible control gets a meaningful name from its title or photo description. Use a plain “Photograph 2 of 4” when both are missing. Report the missing description so it can be fixed in Facets. Generated maps, diagrams, and illustrations follow the Feature Standard's labelling and credit rules. They are never substituted silently for a published photograph.

## 5. The Facets-to-site contract

### Records and placements

Publish an optional `manifest.json.imageObjects` envelope, containing `version: 1` and the site's **complete** ordered `objects` list. Keep `format: "facets-export/1"`. Use `standard: "1.7"` only when that site is configured for the revised shared standard. No new top-level delivery file or image namespace is needed for this revision. Old readers can ignore the optional envelope. Opt in after the site's receiver and renderer have been tested, because older readers will not use the placement data. An omitted envelope or an empty list clears the site's previous IO list for that snapshot, while legacy cover/gallery rendering remains available. The envelope is replaced with the rest of each successful publish and restored with its tagged manifest on rollback.

| Field | Contract |
|---|---|
| `id`, `type` | Stable opaque IO ID and registered lower-case type. Use `IO-` followed by the stored generated ID (a UUID is recommended). Copying a placement gives it a new ID. Moving or renaming keeps its ID. |
| `owner` | Object with `kind` and the existing stable owning key. `site` uses `key` (the manifest site key), `collection` uses `collectionId`, and `album` uses `nodeId`. `story` and `feature` use `collectionId` and `storyId`; resolve the current slug from delivered data. Include `perspective` on Story or Feature owners when applicable, default `general`. |
| `placement` | `slot` of `hero`, `cover`, `card`, `atlas`, `gallery`, or `body`, plus a nonnegative integer `order`, default 0. The receiving template owns placement availability. Sort equal orders by ID. A singleton slot uses the first valid object and reports extras. |
| `items` | Ordered photo references using `photoId`. Per-item fields can include `title`, `caption`, `note`, `altOverride`, and `framing`. Context precedence for photo text is approved IO override → Story/Perspective text → photo text. Map Group titles and notes must be explicit before approval and are validated independently. |
| Type fields | `text` carries visible placement-wide text, headings, and display intent. Use a typed `destination` for links, a typed `source` for a source-driven grid, `anchor` for Map Group, and `callouts` for Annotated Detail. Use `framing` for the placement's main image; item framing overrides it for that image. Export the effective public framing, never the private working notes behind it. |
| `fallback` | Optional approved `photoId` and `caption` for a simple figure. If omitted, use the current slot's eligible legacy cover or figure when the template has one. For unsupported inline types without a fallback, omit the object and report it. |

`destination` and `source` use the same typed references as `owner` for Collection, Story, or Album. The receiver resolves their current published addresses. Inset Image resolves its destination from the owner and first item's Photo ID. Use trusted internal references and escaped text. There is no raw HTML, arbitrary CSS, or script in the envelope.

Use the following field names for type-specific controls. Geometry and display settings remain separate from copy.

| Field | Use |
|---|---|
| `text.headline`, `text.deck`, `text.caption`, `text.actionLabel` | Placement headline, supporting line, shared caption or comparison purpose, and optional call to action. All are plain text. Gallery Poster requires `headline`. Story Card uses the default Story title when omitted and uses `deck` for its teaser. |
| `items[].title`, `items[].caption`, `items[].note` | A short label, figure or step caption, and longer editorial map note. Inset Image requires the item's `caption`. Comparison Pair requires its shared `text.caption` and both item `title` labels. Photo Sequence requires every item's `caption`. |
| `side` | Inset-only placement preference beside the prose. Defaults to `auto`. |
| `callouts[]` | Ordered objects with `point`, `label`, and `note`, plus optional `region`. Assign visible numbering from the order. |
| `source` | Gallery Grid uses either a source reference or explicit `items`. Omit `items` when using a source reference. |

Story and Feature body objects draw from their owner's eligible gallery. A Collection or Album can only use photos eligible for that Collection or node. A site-level object may use any photo in that site's delivered set. A destination never exposes an unpublished Story, private Album, or undelivered asset. Preserve existing Feature membership checks.

**Body placement.** In Facets the editor picks a paragraph and **Before** or **After**. Keep that selection with the draft and record the resulting `placement.anchor` at delivery as `{ block, digest, side }`. `block` is the zero-based index among nonempty source blocks separated by blank lines after normalizing line endings to LF. Count headings as blocks. A fenced Markdown block is counted once and is ineligible as a paragraph target. `digest` is the SHA-256 hex of the trimmed, LF-normalized UTF-8 block. `side` is `before` or `after`. Build the anchor against the **final delivered text** after the existing publish cleaning. Scope the index to the correct delivered Story write-up or Feature article body, excluding Feature front matter. Validate the exact block and digest before inserting the IO. If an edit invalidates it, warn and render the object after the body in its authored order. Keep 1.6 body text and existing Feature embeds valid. Add markers to the preview, not to legacy published text.

**Map anchor.** Use `{ "kind": "story-position" }` for the owner's existing public Story position, or `{ "kind": "photo", "photoId": "…" }` for a published anchor photo. Optional `coverPhotoId` chooses the introductory image independently of the centre's coordinates. The map uses only the approved positions already in the delivery. To choose a different centre point, use the existing public Story position control. For an initially empty or unpublished map, leave the photo list available. An IO must never add a second source of coordinates or silently choose a location from the Photo's private metadata.

**Example of an approved Gallery Poster record** (illustrative IDs and crop preferences).

```json
{
  "version": 1,
  "objects": [
    {
      "id": "IO-997c0153-361f-4f93-b4f2-60fe33a80397",
      "type": "gallery-poster",
      "owner": { "kind": "story", "collectionId": "SER-000016", "storyId": "p2", "perspective": "general" },
      "placement": { "slot": "hero", "order": 0 },
      "items": [{ "photoId": "BURF-00002" }],
      "destination": { "kind": "story", "collectionId": "SER-000016", "storyId": "p2" },
      "size": "wide",
      "framing": { "focalPoint": [0.5, 0.35], "keepVisible": [0.2, 0.16, 0.55, 0.55] },
      "text": {
        "headline": "Across the shallows",
        "deck": "Follow the glass-bottom boats out towards Buccoo Reef.",
        "layout": "below",
        "align": "start",
        "emphasis": "display",
        "actionLabel": "Explore the photographs"
      },
      "fallback": { "photoId": "BURF-00002", "caption": "A glass-bottom boat off Buccoo Reef." }
    }
  ]
}
```

### Prepare, validate, send, receive

1. **Prepare the site snapshot.** Resolve the site, eligible owners, Story or Album membership, and the eligible Photo IDs before building the IO envelope. Include approved public values only. A draft cannot add a photo to the published set. Hold a draft independently of an already approved version. Removal or withdrawal of an owner or asset rechecks the previously approved record before it can travel again.
2. **Validate both sides.** Check type requirements, ID ownership and membership, unique references where needed, enum values, coordinate bounds, mapped eligibility, layout and text fit, and destination availability. Scan the envelope and all approved text with the same text and privacy checks as the rest of the delivery. Preserve existing image rights, public-position precision, location suppression, and withdraw rules. Private drafts, notes, editorial pins, raw filenames, secrets, and writer marks never enter the public envelope.
3. **Warn or use the fallback.** Missing alt text, too-small crops, missing optional copy, unsafe overlays, and out-of-date geometry go to the existing Publish job notes and log, with the Story, photo, placement, recommended fix, and fallback. An invalid IO uses its approved fallback if that is eligible, or is held while the rest of the valid Story can publish. Local privacy checks hold an offending object before delivery. A received payload that violates the existing privacy boundary follows the receiver's existing refusal rules. No layout warning relaxes eligibility or location rules.
4. **Send and record.** Use the existing image preparation, upload-before-commit, Save to folder, publish history, and rollback paths. A change to IO metadata counts as a publishable content change even when zero photo bytes changed. Include canonical IO hashes under `recordHashes` using an `io:<id>` key, following the existing record-hash convention. Count IO additions, changes, removals, and warnings in the report. Snapshot removal is authoritative, so a withdrawn placement does not persist on a retry or later publish.
5. **Render.** Fotografia resolves the current content and stable IDs, uses the compositor for crop and text treatment, and shares the gallery, viewer, and Atlas components. It loads responsive image sizes; defer below-fold images and map tiles and preserve image aspect ratios to avoid page jumps. Honour reduced motion. Keep labels and captions visible or reachable without hover. A missing image or map tile leaves a readable Story, an alternate photograph only if approved, and the associated text when it can still be understood.

### Adding a type later

Keep a shared type register. A new entry specifies allowed owners and slots, number of photos, required fields, defaults, fallbacks, Inspector controls, how the photographer previews it, and receiver examples. Add optional fields and new types within the same envelope when existing meanings stay intact. An unfamiliar type uses an eligible generic fallback when supplied. Unfamiliar optional fields can be ignored. Facets should show which types a site supports and never advertise a preview as exact when the site's profile is unavailable. Keep incompatible record semantics for a new envelope version. Update both copies of the shared publishing standards together, using a sample delivery to verify that a 1.6 reader and the new receiver both build.

## 6. Implementation order and acceptance

1. **Facets foundation.** Add placement records and the shared Inspector, reuse current cover and key-photo choices as authoring defaults, preserve existing library and Undo behaviour, and implement site-scoped approval and validation. Show drafts and warnings in the existing workflow. Add sample records for all nine types.
2. **Facets exporter and Fotografia receiver.** Agree the exact envelope fixtures, extend both standards copies and the sample deliveries, then enable the new site setting for a preview. Update Fotografia's templates and viewers to consume delivered records and replace the guide's curated examples with approved placements. Keep the existing Stories, gallery routes, covers, and redirects eligible throughout the comparison.
3. **Pilot and rollout.** Publish from Facets to the preview site using the existing Lightroom exports. Compare the result with the current site. Bring the data-driven site live only after the preview and rollback exercise work.

| Acceptance check | What must happen |
|---|---|
| **Mot Mot crops** | Use one photo in a wide lead, square card, round Atlas thumbnail, and Inset Image. Approve different crops where needed. The intended tail or crown stays visible. Clicking the inset opens the gallery at the exact image. Editing the square does not alter its wide use. |
| **Buccoo Reef** | Publish a Gallery Poster, four-photo Map Group with individual notes, a Comparison Pair, and a Photo Sequence. A display headline clears the boat on desktop or moves outside the photo. Test the notes with mouse, keyboard, and touch. The sequence and comparison use their approved order. A photo without a public position stays in the reading list. |
| **Savannah or Magnificent Seven** | Choose a cover and a Gallery Grid from the published heritage Story and place an Annotated Detail. A callout remains tied to the right part of the frame on wide and narrow screens. An older 1.6 delivery and an empty example selection still build. |
| **Editing, privacy, and recovery** | Review and reject a writer change; undo approval, reorder, and removal; re-export a crop from Lightroom and get a review warning. Attempt to include a private or unticked image, a hidden location, and private writer marks. Verify that they never reach the metadata, fallback, or map. Remove an IO, retry a publish, and roll back to the earlier tagged state. |
| **Compatibility and rendering** | Test each type in both themes and narrow/wide profiles, the absent envelope, empty list, unknown type, stale anchor, missing destination, and overlapping coordinates. A supported 1.7 publish makes no manual site edits. The existing 1.6 reader still publishes with its familiar covers and galleries. |

## References

- [Facets handover and Publish behaviour](HANDOVER.md)
- [Facets requirements](Facets_Requirements.md)
- [Interface Principles](Interface_Principles.md)
- [Facets 0.10 specification](Facets_0.10_Spec.md) and [Living Story Tree](Living_Story_Tree.md)
- [Publishing implementation](Facets_0.6_Publishing_Spec.md) and [Web Content Standard](Web_Content_Standard.md)
- [Editorial Exchange Standard](Editorial_Exchange_Standard.md) and [Feature Standard](Feature_Standard.md)
- [Fotografia Image Objects guide](https://fotografia.cynmark.app/frame-to-story/image-objects/)
- [WCAG contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
