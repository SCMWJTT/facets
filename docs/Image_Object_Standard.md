# Image Object (IO) Standard

**Version 1.0 draft · 12 December 2026** · *Long-term target. The working subset being built now is [IO Standard 0.1](IO_Standard_0.1.md).*

## 1. Scope and conformance

An Image Object describes a specific editorial use of one or more photos. This standard defines the public exchange and the editorial handoff for that use. It applies to photojournalism and other photography-to-publishing workflows. Facets and Fotografia are reference implementations.

**MUST** denotes a requirement. **SHOULD** denotes the normal behaviour. **MAY** denotes an option. The [public schema](io/public.schema.json), [editorial schema](io/editorial.schema.json), and rules below jointly define conformance. The schemas specify field names, data types, ranges, and required properties. This text specifies reference resolution, cross-record checks, defaults, lifecycle, and rendering. The [examples](io/) use fictional records. Attachments, transport, storage, and UI are implementation choices.

## 2. Nomenclature

| Term | Meaning |
| --- | --- |
| Photo / Photo ID | The source photograph and its lasting identity. A source revision identifies a specific upright image. A rendition is a size, crop, or encoding derived from it. |
| Collection / Story | A Collection organizes related Stories. A Story is an editorial unit with its own identity, text, eligible photos, and optional cover. |
| Album / Atlas / Feature | An Album is a browseable grouping. An Atlas is a geographic presentation. A Feature is an authored article. |
| Image Object (IO) / IO ID | A single editorial use of one photo, a group, or a gallery source, identified by a stable IO ID. |
| IO type / IO item | Type defines the editorial function. An item is a photo reference within an IO, with its own role, text, or framing where supported. |
| IO owner / placement | Owner identifies the responsible content record. Placement defines the target surface, slot, order, and any passage anchor. A surface is a reader-facing view such as a Story page or Atlas. |
| VIP use / VIP candidate | A VIP use is a prominent role a photo holds in an IO. A VIP candidate is a private flag for a potential use. A photo may have several uses and candidates. Store relationships on IOs, with no separate public VIP or group ID on the photo. |
| Map subgroup / Representative / Member | A subgroup is an ordered display group within a Map Group. Its Representative opens its ordered Members. Subgroups are independent of Story hierarchy. |
| Image mark | A point, path, or region on the upright source image. Marks carry geometry and may carry labels and notes. |
| Simple Image Note (SIN) / IO guidance / IO copy | A SIN is private source-photo context. IO guidance is private direction for one use. IO copy is text intended for readers. |
| Draft / proposal / approved revision | A draft is editable work. A proposal is a writer's suggested change. An approved revision is a fixed version that can be queued for a destination. |
| Destination / order / job | A destination is one site or edition. An order requests a change for it. A job freezes and sends a set of its orders. |
| Publication snapshot / Publish ID | The destination's complete accepted content state at a delivery. The Publish ID identifies that delivery. |
| Retire / withdraw / restore / rollback | Retire removes a use from one destination through publication. Withdraw revokes permission to serve specified content, including historical versions. Restore copies an earlier IO into a new revision. Rollback activates an earlier eligible snapshot. |

```mermaid
flowchart TD
    C["Collection"] --> S["Story"]
    P["Photo library and source revisions"] --> I["Image Object"]
    S --> I
    O["Other owners: Collection, Album, Feature, site"] --> I
    I --> D["Draft and preview"]
    D -->|Optional| E["Editorial request → writer proposal → review"]
    E --> A["Approved revision for destination"]
    D -->|Direct approval| A
    A --> Q["Publish orders → job"]
    Q --> N["Accepted snapshot and exact revisions"]
    N --> L["Publisher renders and activates"]
    N --> H["Publish history and rollback"]
```

## 3. Public exchange

A delivery's optional IO section validates against `io/public.schema.json`. It contains `version: 1` and the complete ordered `objects` array for **one destination**. The surrounding delivery identifies the destination, its unique Publish ID, and the last accepted Publish ID on which the job was based. A first delivery has no base. All identifiers are opaque, case-sensitive strings. A producer MUST reuse IDs for the same records and MUST never assign a retired ID to a different use.

### Common fields

| Field | Meaning and default |
| --- | --- |
| `id`, `revision`, `type` | Stable IO ID, positive revision number, and registered type code. Revision numbers increase on each approval and may skip values. |
| `owner` | Typed stable content reference. A Story or Feature reference is scoped by Collection ID and Story ID. When supported, `perspectiveId` scopes that reference to an edition of its text. Omission selects the default perspective. |
| `placement` | `surface` is the target view. `slot` selects the position in that surface. `order` defaults to 0. `anchor` is required on a body slot and forbidden elsewhere. |
| `items` | Ordered photo references. If an item has `crop`, `protectedRegion`, or image `marks`, `sourceRevision` MUST identify the image those coordinates refer to. |
| `text` | Approved reader-facing copy and type-specific presentation preferences. Copy is plain text. An omitted optional preference leaves the decision to the publisher unless a default below applies. Null is invalid. |
| `fallback` | An optional approved simple figure with `photoId` and optional `caption`. An eligible legacy surface may provide a fallback where listed. |

Resolve IDs against the candidate public content snapshot, including fallbacks, and enforce the owner's photo eligibility. A site owner may use any photo eligible for its destination. An IO MUST NOT cause a photo, private location, or unpublished page to become eligible. Use IO alt text when supplied and appropriate, then approved Story-context alt, then photo alt. Captions describe the editorial context independently. For a singleton slot, choose the first eligible record sorted by order, then by ID using code-point order. Report additional records. Repeating slots use the same order. Use the declared item array order within an IO.

A body anchor supplies a target `blockId`, a `quote` with optional immediate `prefix` and `suffix`, or both. Match the stable ID first. Quote matching uses the delivered body after conversion to plain text, Unicode NFC normalization, and whitespace collapse. Match within that body, excluding front matter and navigation. Require a unique match after applying supplied context. If unresolved, place the eligible IO after the body and report it. `side` is always explicit.

### Geometry and display

Coordinates are normalized against the upright, uncropped source. `[0,0]` is top left. `[1,1]` is bottom right. A rectangle is `[x,y,width,height]`, with positive dimensions and corners inside the source. Paths begin with a start point and continue with line or cubic Bézier segments. A closed path closes from its final endpoint to the start. Freehand input is stored as a path. A labelled path point refers to vertex 0 at the start or vertex 1 onward at segment endpoints. Reject out-of-range or duplicate labelled vertex references. A closed path used as a region MUST enclose positive area. A protected region MUST be a rectangle or closed path.

Convert geometry through the crop and displayed image transform. Use an eligible approved crop where it fits. If protected substantive content would be cut off, prefer a crop retaining it or show the whole image. Keep overlay text outside the protected interior where possible. Move text outside the image if contrast or readability would otherwise fail or the protected subject would be obscured. Stale source revisions invalidate their geometry. Use the uncropped image and outside text, omit stale marks, and keep approved explanatory copy readable.

Geographic coordinates are separate from image coordinates. When exchanged, they are **WGS 84 longitude, latitude** in decimal degrees. For the initial map types, resolve positions from the approved public Story or photo records. An anchor declared as `story-position` uses the linked Story position. A `photo` anchor uses the named public photo. Without an anchor, try the Story position, then the Story Cover's position. If no anchor resolves, present the ordered list. A photo without a public position remains list-only. Visual marker offsets MUST preserve the association with the real public position.

## 4. Initial type register

The public schema is the exact input contract for each code. The table states additional checks, defaults, and required reader behaviour. A copy field marked required in the schema may be empty during drafting, but MUST contain approved text at delivery. Supplying an owner default means resolving it to a public value when it is a required delivered field.

| Type code | Required content | Type parameters and rendering |
| --- | --- | --- |
| `full-width` | One item and a lead or body slot. | Item crop and protected region. `text.caption` and `fade` optional. Fade values `none`, `left`, `right`, `top`, `bottom` describe the edge available for text. Omission defaults to `none`. |
| `gallery-poster` | One cover item, a gallery `destination`, and `text.headline`. | Optional `deck`, `actionLabel`, `treatment` of `solid`, `transparent`, or `floating`, and preferred `layout` of `overlay`, `split`, or `below`. The poster links to the approved gallery. |
| `story-icon` | Story `destination` and cover item. | Optional `showCount`, default false. Count is derived from eligible Story photos. Compact shape and visible focus or selection state. Square is the default design intent. |
| `story-card` | Story `destination`, cover item, and `text.headline`. | Optional short `place` and `summary`. Keep readable on large maps and allow opening the Story. Focus or activation MUST expose the information available on hover. |
| `story-bar` | Story `destination`, lead item, `mapGroupId` or ordered `thumbnailPhotoIds`, and `text.headline`. | Optional `text.summary`. A referenced Map Group supplies its subgroup order and each subgroup's Representative followed by Members, deduplicated by first occurrence. With either source, thumbnails open the corresponding photo. |
| `map-group` | Story `destination`, Story Cover item, and at least one ordered subgroup. Every subgroup has a Representative and at least one ordered Member. Cover and Representatives require a short title and description. | Optional `anchor` and `storyBarId`. Cover opens Representatives, then Representative opens Members. The Cover, Representatives, and Members are distinct within a group. A Member belongs to one subgroup. Counts come from the selected records. Use a Story Bar beside a large map when space permits. If a bar links back to its group, use the reference for content lookup without recursively rendering components. |
| `map-inset` | Story `destination` and `expand: true`. | Optional `mapGroupId`. Start with a compact Story representation. Expand when activated and use the referenced group's hierarchy where supplied. The publisher chooses the larger view. |
| `inset-image` | One item, `text.caption`, and a body placement. | Optional crop, `widthPercent`, and `side` of `start`, `end`, or `auto` (default). Open the exact photo in the host gallery if available, then its public photo page if available. |
| `photo-sequence` | Two or more distinct items in authored order. | Optional step captions, `text.headline`, `text.deck`, `visibleItems` (preferred count, default 3), and per-item Story destination. Activation uses the supplied Story or a larger view of the photo. Keep sequence order in the viewer. |
| `annotated-detail` | One item with at least one image mark. | Optional `text.caption`, labels, notes, path vertices and `marker` styling. The publisher chooses omitted styles. Show supplied explanations as readable text independently of the markers. |
| `gallery-grid` | Either a published `source` or a nonempty ordered `items` selection. | Optional headline, caption, `tileSize`, `spacing`, `tileShape`, and `frame`. Preserve source or authored order. Open the viewer at the selected item. An empty eligible result omits the grid and is reported. |

Initial VIP uses include full-width lead, poster cover, Story Icon cover, Story Card cover, Story Bar lead, Map Group cover, and Map Representative. Derive them from the IO type, slot, and roles. Inset, sequence, detail, and grid items may independently be candidates. SIN is a private photo field. Comparison Pair is reserved for a later type definition.

Map references MUST resolve to an approved record of the expected type and the same Story, including perspective when applicable. A Map Group's optional Story Bar may use an explicit thumbnail list. A Map Inset without a group uses eligible Story photos available to the publisher. A Collection-level map may open its Stories through publisher navigation.

## 5. Editorial exchange and approval

The [editorial schema](io/editorial.schema.json) defines two private packets identified by `kind`. A request carries the current draft, notes, optional marked renditions, and the exact fields a writer may propose. Draft values may be partial. Public schema checks apply to the complete record on approval. A response references the request and, per proposal, the IO ID and draft token; its changes carry JSON Pointers rooted at the draft's `values`. The authoring system validates pointers and values against the permission list and registered type before presenting proposed changes. JSON Pointer escaping follows RFC 6901. A `set` replaces the named value. A `remove` clears an optional value.

The authoring system MUST show Draft, Proposed, and Approved distinctly and preserve the current approved revision while editing. A stale draft token requires review against the current draft. Only explicit acceptance applies proposals, and only destination approval makes a revision eligible to queue. Identity, placement, photo selection, and geometry remain under editor control unless requested for proposal. A preview SHOULD show the layout, framing, text, order, and relevant interactions without opening private guidance. Label a generic preview when no destination profile is available. Credits, approved public alt text, and other asset permissions come from the eligible source records.

### Writer fields by type

The following are the ordinary proposal paths. Here `{i}`, `{g}`, and `{m}` stand for existing zero-based indices. A request MUST send concrete pointers, never patterns. The authoring system converts accepted copy into required fields before approval.

| Type | Ordinary writable paths |
| --- | --- |
| Full-Width Image | `/text/caption` |
| Gallery Poster | `/text/headline`, `/text/deck`, `/text/actionLabel` |
| Story Icon | No type-specific copy |
| Story Card | `/text/headline`, `/text/place`, `/text/summary` |
| Story Bar | `/text/headline`, `/text/summary` |
| Map Group | `/items/0/title`, `/items/0/description`, `/subgroups/{g}/representative/title`, `/subgroups/{g}/representative/description` |
| Map Inset | No type-specific copy |
| Inset Image | `/text/caption` |
| Photo Sequence | `/text/headline`, `/text/deck`, `/items/{i}/caption` |
| Annotated Detail | `/text/caption`, `/items/0/marks/{m}/label`, `/items/0/marks/{m}/note` |
| Gallery Grid | `/text/headline`, `/text/caption` |

An eligible photo's contextual `alt` may also be requested. For a requested object-valued optional field, a request may allow a whole-object set, or it may include an empty parent object so the writer can set a named leaf. The adapter MUST validate any changed value against the target field schema. A removal cannot leave the record eligible for approval if the removed field is required. An authoring application may explicitly request non-copy suggestions within a type's schema, with the same review and permission checks.

## 6. Revision and publication semantics

- **Edit or replace.** Editing the same use keeps its ID. Replacing a type or creating a separate use allocates a new ID. Approving a replacement for one destination queues retirement and addition in the same change group. The job MUST apply both together or carry forward the previous eligible use and report the reason. A withdrawal overrides carry-forward.
- **Track revisions.** Record approval time, approving editor, predecessor revision, change reason when provided, and each destination's accepted and live Publish IDs. Approved contents are immutable. A draft or a newer approval during delivery does not mutate the revisions frozen in the job.
- **Build the next snapshot.** Merge approved ordered changes onto the destination's last accepted state. The IO list, when present, is authoritative. An explicit empty array clears all IOs. If the section is absent, carry forward prior eligible IOs. Recheck references and current withdrawals against the candidate snapshot in all cases.
- **Deliver and activate.** Validate before acceptance. Retry the same Publish ID with identical content idempotently. Refuse a different payload under the same ID or a new delivery based on a superseded snapshot. Accepted and live are distinct. Make one candidate snapshot live as a unit after its presentation is ready.
- **Restore, roll back, and withdraw.** Restoring creates a new higher revision and goes through the ordinary queue. A rollback references an eligible historical snapshot and records the resulting state. An effective withdrawal prevents the withdrawn content from being served from current or historical snapshots, including retry and rollback. Retiring a placement does not withdraw the photo itself.

## 7. Compatibility and conformance

Declare supported envelope versions, IO type codes, surface/slot combinations, and optional preview profiles. The producer sends only supported types or an agreed fallback. A receiver with an unexpected type uses its eligible explicit fallback or omits the object with a warning. Unknown optional fields may be ignored. An unknown required version or invalid known record MUST be rejected or isolated before activation so it cannot overwrite a valid existing use. Contract versions are independent of IO revision counters.

A registered extension MUST supply its type code, fields and cardinalities, allowed surfaces/slots, writer permissions, revision consequences, render behaviour, fallback, schema, and examples. Use owner-qualified type codes for third-party extensions. An incompatible envelope change requires a new envelope version. Older destinations may continue publishing their base content with the IO section absent.

Conformance includes an example for every registered type, plus a retry, stale-base rejection, an atomic replacement, absent vs empty IO lists, stale geometry, unsupported type fallback, destination isolation, and rollback with a withdrawal. The schemas check structure. Implementations MUST also check the cross-record and lifecycle rules in this document.

## References

- Photo metadata fields and image region concepts follow [IPTC Photo Metadata](https://iptc.org/standards/photo-metadata/iptc-standard/).
- Image and passage targeting draw on [W3C Web Annotation](https://www.w3.org/TR/annotation-model/). Editorial field pointers follow [RFC 6901](https://www.rfc-editor.org/rfc/rfc6901).
- Ordered items and nested groups draw on [IIIF Presentation 3.0](https://iiif.io/api/presentation/3.0/#54-range).
- Stable news item versions and publication status draw on [IPTC NewsML-G2](https://iptc.org/std/NewsML-G2/2.36/specification/NewsML-G2-2.36-specification.html).
- Web renderers SHOULD meet [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/) for text, controls, keyboard operation and contrast.
