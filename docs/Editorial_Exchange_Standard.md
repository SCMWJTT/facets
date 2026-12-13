# Facets Editorial Exchange Standard

**Version 1.5, 13 December 2026.** 1.5 (Facets 0.15) adds **words for the map types and the Comparison Pair** (sections 5.7.1 and 7.5.1): a request carries each **Map Group** with one image per group and the place names its photos carry, and the writer returns a title and description for its Cover and each group (field `io.map`); **Story Bar** headline and summary, and **Comparison Pair** labels and caption, use the existing `io.text` and `io.items`. Requests carry `standards/IO_Standard_0.4.md`. Only additions. 1.4 (Facets 0.13) adds **words for Image Objects** (sections 5.7, 7.5 and 9.15): a `story` or `collection` request carries the Image Objects of its pages that want words, each with an image cut to its crop and its marks drawn; the writer returns words only. Everything else is as in 1.3.

**Version 1.3, 9 December 2026.** Version 1.1 (Facets 0.8.0) added the image size and quality chosen per request, the owner's marked areas with close-ups, key photos, and Features as Parts. Version 1.2 (Facets 0.9) used the new words (Collection, Story, Feature Story), added the `collection` request, each Story's own Facets, roles, Feature notes, house style, `standards/` in every request and the watched folder (section 10). **Version 1.3 (Facets 0.10, the Living Story Tree) sends the Perspective the Story is written for, the Story's intention, needs, the author's points and pinned photos; returns the Story's headline, its own titles and captions for its photos, suggested needs and sources; adds the `scope` request; adds the Editorial Approach Guide to `standards/`; and gives the writer a fixed working protocol and checklist (section 8).** Formats `facets-editorial-request/1` and `facets-editorial-response/1` (additive). © Cynmark Systems Limited.

This file belongs in two repositories, `SCMWJTT/facets` and `SCMWJTT/photo`, with the same text in both. If one copy changes, change the other in the same session. It is a companion to the **Web Content Standard** (1.6) and uses its names and identifiers. For long articles it hands over to the **Feature Standard**. For how to approach a subject (nature, an event, a place…) it hands over to the **Editorial Approach Guide**, which travels in the same `standards/` folder.

**Flexible and firm.** What is written is worked out between the author (the owner) and the writer: angle, research, wording. **What the writer receives and returns is fixed:** the folder, the file names, the formats and the rules in this standard. Facets reads nothing else.

**What it is for.** Facets makes an **editorial request**: a folder holding small images of the photos, their data and a written brief. A writer (Claude, another AI or a person) answers with an **editorial response** in the same folder. Facets imports the response onto a review screen. The owner accepts, edits or rejects each item, and the accepted text becomes ordinary Facets data. The website plays no part in this exchange. It receives the approved text at the next Publish, the same way it receives everything else.

---

## 1. Principles

1. **The owner owns structure and identification.** Collections, Stories, membership, the keyword trees and *what is in a photo* are decided in Facets by the owner. The writer fills in text and makes **suggestions**. A response cannot create, move or delete a Collection, Story or photo. 1.2: every Story is classified on its own terms; a writer writes it as its own narrative, not as a slice of its Collection.
2. **Nothing is published without review.** Imported text arrives as **proposed**. Only accepted text can be published. Imported keyword assignments arrive as **Internal**, which the Web Content Standard already treats as never published until promoted.
3. **Everything is keyed by permanent references,** never by file names or positions on a contact sheet.
4. **Named only when confirmed.** A writer names a species, person, place or thing in published text only when the request marks it **confirmed**. Everything else goes into suggestion fields.
5. **Every claim is either sourced or marked.** Facts that are not from the owner's notes and not visible in the photo carry a source. Anything uncertain carries `[VERIFY: …]`, and Facets will not publish a field that still contains `[VERIFY`.
6. **A request is private.** It may contain raw names, exact positions and the owner's notes. It never goes into a site repository, and Private or Internal photos are never put in one.
7. **Additive versions.** Version 1.x only adds fields. Readers ignore fields they do not know.
8. **Written for a reader (1.3).** Every request names a **Perspective**: who the Story is told for, why they would care, what they should leave with and what they might do next. In Facets 0.10 there is one Perspective, *General*. The Story's texts are written for that Perspective.
9. **The author's working notes guide, never appear (1.3).** The Story's **points** (what the author wants said) and **pins** (the photos that show it best, with notes) steer the writing. They are never quoted as notes, never returned and never published. The Story's **intention** says why the Story exists; its **needs** say what it still lacks.
10. **The Story's words belong to the Story (1.3).** A title or caption written for a photo *in this Story* is the Story's text for that photo. The photo's own title and caption (used everywhere else) are written only when the request asks for them.

---

## 2. Levels: what can be written for

| Level | Object in Facets | Fields the writer can fill | Where it shows on the site |
|---|---|---|---|
| **Photo** | One photo | `title`, `caption`, `alt`, `note`; keyword suggestions; identity suggestion | The photo's **own** text: photo page, Albums, and any Story that has no text of its own for it |
| **Story** | A Story of a Collection, at any of its three levels, with its **own** Facets, written for the request's Perspective | `headline`, `summary`, `writeup` (shown as Narrative); **the Story's titles and captions for its photos** (1.3); suggested `needs` and `sources` (1.3) | Its own Story page and the photos shown in it; the Collection page; its marker on the **Atlas**; the Albums of its Facets |
| **Collection** | A Collection | `title`, `summary`, `narrative` (together its **Scope**), `sources` | Collection page; cards; Atlas pop-ups |
| **Album intro** | A node of a Facet (Subject, Activity, Event, People, Theme, Place) | `description` | The Album page for that node |
| **Feature** | A **Feature Story** (a Story marked as long-form, with a slug) | A Feature package (see the Feature Standard), plus the Story's summary | A Feature page, delivered by Facets (Web Content Standard 1.5 section 9) |

The **Atlas** is a view, not a level. It uses the Story's name and summary and the Collection summary, so writing those also writes the Atlas.

An **Album** is not part of a Collection. Albums are built from the keyword trees. Their only text is the node's description ("Album intro").

---

## 3. Request types

| Type | Covers | Typical size | Returns |
|---|---|---|---|
| `identify` | Selected photos | 5–50 photos | An identity suggestion and confidence for each photo. No text. Run it before writing when IDs are missing |
| `photos` | Selected photos | 5–50 photos | Title, caption, alt and keyword suggestions for each photo |
| `story` | One Story with its sub-Stories and photos, for one Perspective | 5–40 photos | The Story's (and sub-Stories') headline, summary and write-up; the Story's titles and captions for the photos `textsFor` names; alt text and keyword suggestions if asked; **for a Feature Story also its Feature package**. This is the usual request (1.3) |
| `scope` (1.3) | A Collection's Scope, or a parent Story's narrative, after its tree has grown | The child Stories' texts, up to 40 photos | The Collection's `summary` and `narrative`, or the parent Story's `summary` and `writeup`. Introduces the children; does not repeat them |
| `collection` | **Everything for one Collection** (1.2) | Up to 200 photos | The Collection's title, summary and narrative; every Story's summary and write-up (each with its own Facets); the Feature package of each Feature Story; Album intros for the Facet keywords that are Primary or Secondary on the Collection or its Stories and have no intro yet; the photo output. The owner can untick any of these |
| `album` | Chosen nodes | 1–30 nodes | Album intros (node descriptions) |

1.1 names are still accepted on import and when Facets reads an old request: `series` = `collection`, `part` = `story`, `feature` = a `story` request on a Feature Story.

A request has exactly one type. The `fields` list in `request.json` (section 5.1) can narrow it further, for example "captions only, no keywords".

**Recommended order for new material:** `identify` first, the owner confirms identities in Facets, then `story` or `collection`. If the owner already knows every identity, go straight to writing.

---

## 4. The request folder

Facets writes each request into the **editorial folder**, a project folder outside any website repository (Settings › Editorial; default `Documents\Facets Editorial\`), and next to it a zip of the folder without `response/`, for anyone who prefers attaching it to a chat:

```
ER-0012/                          one folder per request, named by Request ID
  REQUEST.md                      the brief in plain words, readable by any writer (always)
  request.json                    the data (always)
  images/
    20120712-GZ3A0619.jpg         one image per photo, named by its raw name
    20120712-GZ3A0521.jpg
    marked/
      20120712-GZ3A0619.jpg       1.1: the same photo with the owner's marked areas outlined and numbered
    detail/
      20120712-GZ3A0619-1.jpg     1.1: a close-up of marked area 1, cut from the full-size photo
    io/
      IO-3f2a….-1.jpg             1.4: photo 1 of an Image Object, cut to its crop, its marks drawn and numbered
      IO-7c1d….-cover.jpg         1.5: a Map Group's Cover
      IO-7c1d….-g1.jpg            1.5: group 1 of a Map Group: its Representative large, its photos as a strip under it
  sheets/
    sheet-01.jpg                  optional contact sheets, labelled with the same names
  standards/                      the standards, as built into the app (always)
    Editorial_Exchange_Standard.md
    Feature_Standard.md
    Editorial_Approach_Guide.md   1.3
    IO_Standard_0.4.md            1.4: when the request carries Image Objects (0.2 in 1.4, 0.4 from 1.5)
  reference/                      optional: owner's own material (notes, PDFs, sketches, earlier drafts)
  response/                       empty; the writer writes here (section 7); Facets watches it
ER-0012.zip                       the folder above without response/, to attach to a chat
```

**Request ID:** `ER-` plus 4 digits, numbered per library and never reused.

**Fixed rules for the folder (1.3).**
- The writer **reads** everything in the request folder and **writes only inside `response/`**. It never changes, renames or deletes anything else.
- File names in `response/` are exactly those in section 7. Anything else there is ignored (except `NOTES.md`).
- The writer writes `response.json` **last**, in one go, once everything else is in place. Facets treats the answer as ready only when `response.json` reads as valid JSON and has not changed for 3 seconds.
- Paths inside the files are relative to the request folder and use `/`.
- Everything is UTF-8.

### 4.1 Images

| Item | Rule |
|---|---|
| Size | Chosen per request (1.1): long edge **1024, 1568 (default) or 2048 px**, recorded in `request.json` › `images.longEdge`. Never enlarged |
| Format | JPEG, quality chosen per request: **60, 70 (default) or 80**, in `images.quality`. sRGB, orientation applied |
| Name | `<raw name>.jpg`, for example `20120712-GZ3A0619.jpg`, using the single-date raw name exactly as Facets stores it |
| Embedded metadata | None needed: everything is in `request.json`. Strip it all, including GPS |
| Which photos | Only those in the request. Never a Private or Internal photo |

**Why 1568 px.** Claude looks at an image at up to about 1568 px on the long side (about 1.15 megapixels); larger images are shrunk to that before it sees them. A 1568 × 1045 image costs about 2,200 tokens (width × height ÷ 750), so 20 photos are about 44,000 tokens. A bigger image gives Claude no more detail, only a bigger upload; 2048 is offered for other writers. JPEG quality 60–70 makes no visible difference for this purpose. For a small subject (a bird in a large frame), a **marked area** (4.4) helps far more than a bigger whole image, because its close-up comes from the full-size original.

### 4.2 Contact sheets (optional)

For `collection` and `photos` requests over 20 photos, Facets may add sheets of up to 12 thumbnails each, labelled with the raw name and, for a Collection, the Story name. Sheets are for a quick overview. The `images/` files are what the writer works from. 1.1: the owner chooses whether to include sheets; their names are listed in `images.sheets`.

### 4.3 `REQUEST.md`

A short page Facets fills in from a template so the request can be done without reading all of this standard. In this order (1.3):

1. **What is asked**: type, Request ID, the Collection and Stories, the Perspective (reader, purpose, takeaway, what next), the fields wanted and which photos want texts.
2. **For each Story**: its name, intention, Primary Facet, stage, needs, the author's **points**, and its **pinned photos** with their notes; then a table of its photos (raw name, confirmed identity, place path, date).
3. **The house style** (section 6) and the **approach** for the Story's Primary Facet (from the Approach Guide and the owner's notes).
4. **How to work**: "Follow the working protocol in `standards/Editorial_Exchange_Standard.md` section 8."
5. **How to answer**: "Write `response/response.json` in the format of section 7 of the Facets Editorial Exchange Standard 1.3." A writer that cannot produce JSON may answer with the CSV files in section 7.4 instead.
6. **The checklist** (section 8.2), to tick before saying the work is done.

### 4.4 Marked areas (1.1)

AI writers are poor at finding a small or particular subject in a photo, so the owner can show it. In Facets (Details › *What's in it*) each identity entry can carry a **mark**: a box the owner drags around the subject. A photo can have several marks, numbered 1, 2, 3 in the order of its identity list.

- `images/marked/<ref>.jpg` is the request image with each box outlined in yellow and numbered.
- `images/detail/<ref>-<n>.jpg` is a close-up of box *n*, cut from the **full-size** original with a margin of 15% on each side, at up to the request's long edge.
- In `request.json` the photo's `identity[]` entries carry `mark` and `box`, and the photo lists `marked` and `details` (section 5.3).

A mark is a **working note for writers only**. It is kept in Facets with the identity, sent only in editorial requests, and never published, never written into an exported or published image and never sent to a website. It is the "temporary tag" of the editorial process. The writer uses the number when it answers about one subject (`identity` › `for`, see 7.3).

---

## 5. `request.json`

```json
{
  "format": "facets-editorial-request/1",
  "standard": "1.3",
  "requestId": "ER-0012",
  "type": "collection",
  "title": "Queen's Park Savannah",
  "createdAt": "2026-12-08T10:15:00-04:00",
  "app": { "name": "Facets", "version": "0.10.0" },
  "library": "Main",
  "owner": { "name": "Wilmark", "creator": "…", "copyright": "© 2016 …" },
  "perspective": { "key": "general", "name": "General", "reader": "Visitors and nature lovers who know little about the place", "purpose": "Show what is there and why it matters", "voice": "", "takeaway": "knowledge", "whatNext": "Visit; follow the Album" },
  "fields": ["collection.title", "collection.summary", "collection.narrative", "story.headline", "story.summary", "story.writeup", "story.photos", "story.needs", "story.sources", "feature", "node.description", "photo.alt", "photo.keywords"],
  "textsFor": "pinned",
  "images": { "longEdge": 1568, "quality": 70, "marked": true, "sheets": [] },
  "style": { "language": "en-GB", "tone": "Plain and knowledgeable", "avoid": "stunning, breathtaking, nestled", "lengths": "", "example": "A paragraph in the owner's voice.", "notes": "", "approach": { "subject": "Owner's own notes for Subject Stories, if any" } },
  "brief": "The Savannah as Port of Spain uses it: the zoo, Carnival, the big houses.",
  "collection": { … },
  "photos": [ … ],
  "vocabulary": { … },
  "nodes": [ … ],
  "features": [ … ],
  "feature": null,
  "excluded": []
}
```

- `perspective` (1.3) is the Perspective every Story text in this request is written for: `reader` (who), `purpose` (why it is told to them), `voice` (anything beyond the house style), `takeaway` (one of knowledge, appreciation, understanding, experience, discovery, connection, or free text) and `whatNext` (what the reader might do next). A Story can add its own `readerNote`, `takeaway` and `whatNext` (5.2).
- `textsFor` (1.3) says which photos want the Story's titles and captions (`story.photos`): `pinned` (the Story's pinned photos), `pinnedAndKey`, `all`, or `none`. Every photo of the Story is sent either way, so the writer sees the whole Story.
- `images` records the size and quality chosen for this request, whether marked copies and close-ups are included, and the contact sheets.
- `style` (1.2) is the owner's **house style** from Settings › Editorial (section 6): language and spelling, tone, words to avoid, preferred lengths and an example paragraph; `notes` is anything added for this request. `style.approach` (1.3) holds the owner's own approach notes for the Primary Facets of the Stories in the request (keys `subject`, `activity`, `event`, `people`, `theme`, `place`); they add to, and win over, the Approach Guide.
- `collection` (1.2; `series` in 1.1) is the Collection and its Stories (5.2); `null` for `identify`, `photos` and `album`.
- `features` (1.2) lists every Feature article asked for (5.6). `feature` repeats the first one for 1.1 readers.
- `excluded` lists photos Facets left out and why (Private or Internal photos, missing files).

### 5.1 `fields`

The fields the owner wants filled, named `level.field` (1.4 adds `io.text`: an Image Object's own words (headline, deck, summary, caption, button words); `io.items`: each photo's caption, title and alt for this use; `io.marks`: mark labels and notes; see 5.7; 1.5 adds `io.map`: a Map Group's Cover and group titles and descriptions, see 5.7.1): `photo.title`, `photo.caption`, `photo.alt`, `photo.note`, `photo.keywords`, `photo.identity`, `story.headline` (1.3), `story.summary`, `story.writeup`, `story.photos` (1.3: the Story's titles and captions for the photos `textsFor` names), `story.needs` (1.3), `story.sources` (1.3), `collection.title`, `collection.summary`, `collection.narrative`, `node.description`, and `feature` (Feature packages). **`photo.title` and `photo.caption` are the photo's own text** (used outside the Story); a `story` request normally asks for `story.photos` instead. The writer fills only these; Facets ignores anything else and lists it. 1.1 names are read as the new ones: `part.*` = `story.*`, `series.*` = `collection.*`.

### 5.2 `collection`

The Collection and its whole Story tree, with what they already hold, so the writer sees the structure and can keep or improve existing text. **Each Story carries its own Facets** (`primary`, `secondary`, `keywords`), never its parent's: a Story about birds inside a Collection about a park is written as a bird Story.

```json
{
  "id": "SER-000009",
  "label": "COL-9: Savannah",
  "title": "Queen's Park Savannah",
  "summary": "",
  "narrative": "",
  "brief": "Owner's notes for the whole Collection.",
  "primary": "plc-0031",
  "secondary": [],
  "keywords": ["thm-0004"],
  "target": true,
  "stories": [
    { "id": "p2", "parent": null, "depth": 1, "order": 1, "name": "The Zoo", "kind": "story", "slug": "the-zoo", "published": true,
      "primary": "subj-0310", "secondary": [], "keywords": [], "summary": "", "writeup": "", "brief": "",
      "members": ["20160301-GZ3A1000"], "key": [], "cover": "20160301-GZ3A1000", "target": true },
    { "id": "p3", "parent": "p2", "depth": 2, "order": 1, "name": "Birds", "kind": "story", "slug": "birds", "published": true,
      "primary": "subj-0010", "secondary": ["plc-0031"], "keywords": ["plc-0031"], "headline": "", "summary": "", "writeup": "", "brief": "Mostly macaws and the pelicans' pond.",
      "intention": "This Story shows the zoo's birds that visitors usually walk past.",
      "stage": "growing",
      "needs": [ { "text": "A close view of the macaws feeding", "kind": "imagery", "met": false } ],
      "points": "Say the pelicans are wild visitors, not zoo birds. Mention the morning feeding.",
      "pins": [ { "ref": "20160301-GZ3A1002", "note": "Best view of the pond" } ],
      "readerNote": "", "takeaway": "", "whatNext": "",
      "texts": { "20160301-GZ3A1001": { "title": "", "caption": "" } },
      "sources": [],
      "members": ["20160301-GZ3A1001", "20160301-GZ3A1002"], "key": ["20160301-GZ3A1002"], "cover": "20160301-GZ3A1001", "target": true },
    { "id": "p6", "parent": null, "depth": 1, "order": 3, "name": "President's House", "kind": "feature", "slug": "presidents-house", "published": true,
      "primary": "plc-0044", "secondary": ["thm-0004"], "keywords": ["thm-0004"], "summary": "", "writeup": "", "brief": "",
      "members": ["20160301-GZ3A1009", "20160301-GZ3A1010"], "key": ["20160301-GZ3A1010"], "cover": "20160301-GZ3A1010",
      "roles": { "20160301-GZ3A1009": "supporting", "20160301-GZ3A1010": "cover" },
      "featureNotes": { "20160301-GZ3A1009": "Before the restoration" }, "target": true }
  ],
  "notInStory": ["20160301-GZ3A1005"]
}
```

- `target: true` marks what to write: the Collection itself (a `collection` request) and the Stories to write.
- `members` are photo `ref`s (section 5.3), in the Story's order; `notInStory` lists the Collection's photos in no Story (they are not published; mention them only if the brief asks).
- `brief` holds the owner's notes, facts the writer may use. They are never published as they stand.
- `key` lists the Story's **key photos**, the ones the owner says matter most; `cover` is the Story's cover. Lean on them.
- **Roles and Feature notes (1.2).** A Feature Story gives each of its photos a role in that Story only (`roles`: `cover`, `key`, `supporting`) and may have a note on a photo for that Story only (`featureNotes`). They say which photos lead the article; they mean nothing outside it.
- **The Living Story Tree fields (1.3).** Each Story also carries:
  - `intention`: why the Story exists ("This Story shows ___"). Write to it; never quote it.
  - `stage`: `seed`, `growing`, `mature` or `resting`. A `seed` Story may have few or no photos: then the most useful answer is good `needs`.
  - `needs`: what the Story still lacks (`kind`: `imagery`, `context`, `detail`, `narrative`; `met`).
  - `points`: the author's points for this write-up. Make them, in the writer's own words, unless one is wrong or cannot be supported: then raise it with the author (section 8) or flag it.
  - `pins`: the photos the author says show the Story best, each with an optional `note`. Build the write-up around them, name them in it, and give them the best titles and captions.
  - `headline`, `summary`, `writeup` and `texts` (the Story's current titles and captions for its photos, by `ref`) are its current text for the Perspective. Keep or improve what is there.
  - `readerNote`, `takeaway`, `whatNext`: the Story's own additions to the Perspective, when set.
  - `sources`: sources already on the Story (`{ text, url }`).
- **`scope` requests (1.3).** The `collection` (or the parent Story, with `target: true`) is what is rewritten; its child Stories are sent with their current `headline`, `summary`, `writeup`, `intention`, cover and key photos, and `target: false`. Only the photos named by their `cover` and `key` are included.

### 5.3 `photos`

```json
{
  "ref": "20120712-GZ3A0619",
  "photoId": "TOBP-00014",
  "image": "images/20120712-GZ3A0619.jpg",
  "marked": "images/marked/20120712-GZ3A0619.jpg",
  "details": [ { "mark": 1, "image": "images/detail/20120712-GZ3A0619-1.jpg" } ],
  "size": { "width": 5760, "height": 3840 },
  "captured": "2012-07-12T09:41:10",
  "camera": { "body": "Canon EOS 5D Mark III", "lens": "EF100-400mm", "focal": 400, "aperture": 5.6, "shutter": "1/2000", "iso": 400 },
  "position": { "lat": 11.1497, "lon": -60.8395, "elevation": 3.0 },
  "place": ["plc-0040"],
  "location": "loc-0210",
  "locationPath": "Trinidad and Tobago › Tobago › Crown Point",
  "rating": 4,
  "identity": [
    { "mark": 1, "name": "Brown Pelican", "node": "subj-0231", "status": "confirmed", "box": [0.42, 0.18, 0.2, 0.3] },
    { "mark": 2, "name": "gull", "node": null, "status": "probable", "note": "possibly Laughing Gull", "box": [0.05, 0.1, 0.08, 0.06] }
  ],
  "keywords": ["subj-0231", "act-0012"],
  "current": { "title": "", "caption": "", "alt": "", "note": "" },
  "brief": "Diving sequence, frame 3 of 5.",
  "collections": [{ "id": "SER-000009", "stories": ["p3"], "key": ["p3"], "roles": {}, "featureNotes": {} }]
}
```

- **`ref`** is the key the response must use. It is the photo's raw name, which is unique and permanent in the library. `photoId` is given when one has been assigned.
- **`identity`** is what is in the photo, decided by the owner. `status` is one of:

| Status | Meaning | What the writer may do |
|---|---|---|
| `confirmed` | The owner has identified it | Name it in titles, captions and write-ups |
| `probable` | The owner thinks so but has not confirmed | Describe it neutrally ("a gull"); put the name in the identity suggestion |
| `unknown` | Not identified | Describe only what is visible; give a suggestion if possible |

  A photo with an empty `identity` counts as `unknown`.
- **`mark` and `box` (1.1).** `box` is `[x, y, width, height]` as fractions of the full photo (0 to 1, from the top left), drawn by the owner; `mark` is the entry's number (1, 2, 3 … in list order), the same number shown on the marked image and in the close-up's name; only entries with a `box` have a close-up. `marked` and `details` are present only when the photo has marks and the request includes them.
- `size` is the full-size photo's pixel size. `collections` (1.2; `series` in 1.1) lists the Collections the photo is in: `stories` the Stories it is in, `key` those where it is a key photo, `roles` and `featureNotes` its role and note in each Feature Story it is in.
- `keywords` are the node IDs already on the photo. `current` holds the text already on it.

### 5.4 `vocabulary`: the keyword library

The Stories of the owner's keyword trees the writer may use, so suggestions reuse existing keywords instead of inventing new ones.

```json
{
  "trees": [ { "key": "subject", "name": "Subject", "levels": ["Group", "Subgroup", "Family", "Species"] } ],
  "nodes": [
    { "id": "subj-0010", "tree": "subject", "path": "Living things › Animals › Birds", "label": "Birds", "aliases": [] },
    { "id": "subj-0231", "tree": "subject", "path": "Living things › Animals › Birds › Pelicans › Brown Pelican", "label": "Brown Pelican", "aliases": ["Pelecanus occidentalis"] }
  ],
  "scope": "subject: Birds branch; activity: all; place: Tobago"
}
```

- Facets sends the branches that matter (set in the request dialog: the whole library, or only the branches under the request's Primary Facets). For a large library, `scope` says what was left out.
- Only Public and Internal nodes are sent. Private nodes never are.
- While the library is young, most suggestions will be **new keywords** (section 7.2). As it grows, more will be **existing** ones. The rules are the same either way.

### 5.5 `nodes` (types `album` and `collection`)

The nodes to write Album intros for, each with `id`, `tree`, `path`, `label`, `aliases`, current `description`, `brief`, and the refs of up to 12 of its best-rated photos (whose images are included). A `collection` request (1.2) lists the Facet keywords that are Primary or Secondary on the Collection or its Stories and have no intro yet, unless the owner unticked `node.description`.

### 5.6 `features` (types `story` and `collection`)

```json
[
  {
    "slug": "presidents-house",
    "title": "President's House",
    "collection": "SER-000009",
    "story": "p6",
    "brief": "The house, its gardens and the long restoration.",
    "length": "1200-3000",
    "illustrations": [],
    "media": [],
    "photos": ["20160301-GZ3A1009", "20160301-GZ3A1010"],
    "key": ["20160301-GZ3A1010"],
    "cover": "20160301-GZ3A1010",
    "nodes": ["plc-0044", "thm-0004"],
    "article": false
  }
]
```

One entry per Feature Story whose article is asked for. `photos` are its photos (with its sub-Stories'); every photo the article embeds must be one of them. `cover` and `key` come from its roles; they are the natural choices for the article's cover, `{{wide}}` and `{{full}}`. `nodes` are the Story's own Facets. `article: true` means an earlier article is stored in Facets: write a complete new package. The answer follows the **Feature Standard** (in `standards/`); the Story's `summary` may be proposed in `stories` as usual.

### 5.7 `imageObjects` (1.4; types `story` and `collection`)

An **Image Object** is one editorial use of photos on one page: a poster, a full-width image, a card, an annotated detail and so on (the Image Object Standard 0.2, in `standards/`). The owner makes them in Facets with photos, crops and marks; the writer gives them **words**.

When making the request the owner chooses **Image Objects: words for** *All of them*, *Only those missing words* (default) or *None*. *Only those missing words* includes an Image Object when any word its type uses is empty (its own words, its photos' words for this use, its marks' labels and notes). Draft and Ready Image Objects are both included. A request covers the Image Objects of its Stories (and, for `collection`, of the Collection page).

```json
"imageObjects": [
  { "id": "IO-3f2a…",
    "type": "gallery-poster",
    "typeName": "Gallery poster",
    "purpose": "A large photo with big words that opens a Story or Collection.",
    "owner": { "collection": "SER-000003", "story": "p1" },
    "slot": "lead",
    "anchor": "By seven the fish vendors have laid out the morning catch on",
    "opens": { "collection": "SER-000003", "story": "p2", "title": "The spice sellers" },
    "items": [
      { "ref": "20121227-GZ3A6486", "image": "images/io/IO-3f2a…-1.jpg", "title": "", "caption": "", "alt": "",
        "own": { "title": "…", "caption": "…", "alt": "…" },
        "marks": [ { "n": 1, "shape": "arrow", "label": "", "note": "" } ] }
    ],
    "text": { "headline": "", "deck": "", "actionLabel": "" },
    "wants": ["text.headline", "text.deck", "text.actionLabel", "items.alt"],
    "limits": { "headline": 60, "deck": 160, "actionLabel": 28, "alt": 160 } }
]
```

- `id` is the Image Object's permanent id. `ref` is the photo's raw name, as everywhere in the exchange.
- `owner` and `opens` use the request's Collection and Story ids. `slot` is the place on the page: `lead` (top), `body` (beside a paragraph of the narrative) or `end` (after it). `anchor` is that paragraph's opening words.
- `items[].image` is the photo **cut to the Image Object's crop**, at the request's size, with its marks drawn in their colours and numbered: what the reader will see. The whole photo is in `images/` as usual. `own` is the photo's own text, used when the Image Object's word for it is empty.
- `wants` lists **exactly** the words asked for: `text.<key>`, `items.<title|caption|alt>`, `marks.label`, `marks.note`. With *Only those missing words* these are the empty ones (an `items.` or `marks.` word is listed when any photo or mark lacks it).
- `limits` are guide lengths in characters. Longer is allowed but flagged on review.
- `REQUEST.md` has a short section **Image Objects**, one line per Image Object: type, page, place on the page, what to write.

#### 5.7.1 Map Group, Story Bar and Comparison Pair (1.5)

A **Map Group** tells a Story on a map: a **Cover** photo opens **groups**, each group's **Representative** opens its photos (**Members**). Its entry has no `items`; it has `map`:

```json
{ "id": "IO-7c1d…", "type": "map-group", "typeName": "Map group", "owner": { "collection": "SER-000003", "story": "p9" }, "slot": "end",
  "items": [], "text": {},
  "map": {
    "cover": { "ref": "20130112-GZ3A0140", "image": "images/io/IO-7c1d…-cover.jpg", "title": "Snowy Egret", "description": "", "places": ["Caroni Swamp"] },
    "groups": [
      { "n": 1, "image": "images/io/IO-7c1d…-g1.jpg",
        "representative": { "ref": "20130112-GZ3A0141", "title": "Fishing", "description": "" },
        "members": [ { "ref": "20130112-GZ3A0142", "caption": "" } ],
        "places": ["Caroni Swamp", "Orange Valley"] } ] },
  "wants": ["map.description"],
  "limits": { "title": 60, "description": 300, "caption": 220 } }
```

- `wants` names `map.title`, `map.description` (the Cover's and every group's) and, with *All of them*, `map.caption` (the Members' captions, never required). With *Only those missing words* a word is listed when the Cover or any group lacks it.
- A description is about **50 words**: what the reader finds at that place or in that group. A title is short (it labels a marker).
- `places` are the Place and Location **names** the photos carry. Facets never sends coordinates.
- A **Story Bar** entry is as in 5.7 (`text.headline`, `text.summary`, `items.alt`), with `mapGroup` naming the Map Group its thumbnails come from, when it has one.
- A **Comparison Pair** entry is as in 5.7 with two `items`, in order: `items.title` is each photo's short **label** (guide 32, e.g. "Before", "Male") and `text.caption` says what the pair shows.
- **Story Icon** and **Map Inset** have no words and are not sent.

## 6. House style (applies to every response)

| Field | Length | Rules |
|---|---|---|
| `photo.title` | Up to 60 characters | Says something about this frame, not just the species name. Unique within the request |
| `photo.caption` | 1–2 sentences, up to 220 characters | Only what is visible plus confirmed facts. No guessing at behaviour the photo does not show |
| `photo.alt` | Up to 125 characters | A plain description for screen readers. Not a copy of the caption |
| `photo.note` | 0–150 words | Only when asked: background for the photo page |
| `story.photos` title and caption (1.3) | As `photo.title` and `photo.caption` | Written **for this Story and its reader**: say what the photo adds to the Story. Unique within the Story |
| `story.headline` (1.3) | Up to 70 characters | Optional. Speaks to the reader; not just the Story name |
| `story.summary` | Up to 240 characters | Used on Atlas pop-ups and cards |
| `story.writeup` | 200–400 words | Simple `##` headings. Refers to photos by title in *italics*, with the ref the first time a photo is named. Names every pinned photo. Answers the Perspective: what the reader leaves with |
| `story.needs` (1.3) | Up to 5 items, one line each | Concrete: a shot, a fact to find, a detail to check |
| `collection.summary` | Up to 240 characters | |
| `collection.narrative` | 300–800 words | Introduces the Stories; does not repeat them. In a `scope` request, says what the Collection now covers |
| `node.description` | 50–150 words | What the Album holds; no photo-by-photo detail |

- **Markdown-light only**, as in the Web Content Standard: paragraphs, `*italic*`, `**bold**`, links, and `##` headings in write-ups and narratives. No HTML.
- **Plain language.** No marketing words ("stunning", "breathtaking", "nestled"). The text should read like a knowledgeable local writing for visitors.
- **Places:** name only places given in the request (`place`, `locationPath`, `brief`). Do not work out a place from coordinates or the scenery.
- **Facts:** history, numbers and science need a source in `sources` (section 7.1). Anything not settled carries `[VERIFY: what to check]`.
- **Spelling** follows `style.language` (default `en-GB`).
- **The owner's house style** (1.2, `style`): follow its `tone`, never use the words in `avoid`, prefer its `lengths` over the table above when given, and match the voice of its `example`.
- **The approach** (1.3): follow the Editorial Approach Guide for the Story's Primary Facet, and the owner's `style.approach` notes, which win over the Guide.
- **The author's points and pins are not text.** Never paste a point or a pin note into a field as it stands; write it properly. Never mention "points", "pins", "the brief" or "the request" in published text.
- 1.2 names in this table (`part.*`, `series.*`) are still read as `story.*` and `collection.*`.

---

## 7. The response

The writer writes into the request's `response/` folder:

```
ER-0012/response/
  response.json             (always)
  feature/<slug>/           one folder per Feature article asked for (the package, per the Feature Standard)
  NOTES.md                  (optional: anything the writer wants the owner to read)
```

### 7.1 `response.json`

```json
{
  "format": "facets-editorial-response/1",
  "standard": "1.3",
  "requestId": "ER-0012",
  "perspective": "general",
  "writer": { "name": "Claude", "kind": "ai", "model": "claude-opus-5-5" },
  "createdAt": "2026-12-08T11:02:00-04:00",
  "collection": { "id": "SER-000009", "summary": "…", "narrative": "…", "sources": ["s1"] },
  "stories": [
    { "collection": "SER-000009", "story": "p3",
      "headline": "Diving for breakfast at Crown Point",
      "summary": "Brown Pelicans fish the surf off Crown Point…",
      "writeup": "## Fishing off Crown Point\n\nThe water off Crown Point…",
      "photos": [
        { "ref": "20120712-GZ3A0619", "title": "The Dive Begins", "caption": "Wings folded, a Brown Pelican commits to the dive, the moment the whole Story turns on." }
      ],
      "needs": [ { "text": "A frame of a pelican swallowing its catch", "kind": "imagery" } ],
      "sources": ["s1"] }
  ],
  "photos": [
    { "ref": "20120712-GZ3A0619",
      "title": "Pelican Dives",
      "caption": "A Brown Pelican folds into a steep dive over open water, with gulls circling nearby.",
      "alt": "Brown pelican diving head-first toward the sea.",
      "keywords": {
        "use": [ { "node": "subj-0231" }, { "node": "act-0012" } ],
        "propose": [ { "label": "Plunge diving", "tree": "activity", "parent": "act-0010", "aliases": [], "reason": "Seen in 6 photos in this request" } ]
      },
      "identity": [ { "name": "Laughing Gull", "confidence": "medium", "reason": "Dark hood, size next to the pelican", "for": "gull" } ],
      "flags": [] }
  ],
  "nodes": [ { "id": "subj-0231", "description": "…" } ],
  "sources": [
    { "id": "s1", "text": "BirdLife International, West Coast Mudflats IBA factsheet", "url": "https://datazone.birdlife.org/…" }
  ],
  "flags": [
    { "ref": "20120717-GZ3A4418", "text": "Dated five days after the rest of the set: check the place." }
  ]
}
```

Rules:

- Every object refers to the request by `ref` (photos), `collection` + `story` (Stories: the Story `id`, e.g. `p3`), `id` (the Collection and nodes). Facets ignores anything it cannot match and lists it.
- 1.1 names are still read: `series` (a list) for `collection`, `parts` with `series` + `part` for `stories`.
- **Feature articles** go in `response/feature/<slug>/`, one folder per Feature Story asked for, named by its slug. Facets stores each one with its Feature Story when the response is imported (section 9).
- **`perspective`** (1.3) repeats the request's Perspective key. Every Story text in the response is for it.
- **`stories[].photos`** (1.3) are the Story's titles and captions, one entry per photo `textsFor` named (a writer may add others it thinks need one; the owner decides). Every `ref` must be a member of that Story or its child Stories. These are **not** the photo's own text.
- **`photos[]`** carries the photo's own `title` and `caption` only when the request's `fields` include `photo.title` / `photo.caption`; `alt`, `keywords` and `identity` as asked. A photo with nothing to say is left out.
- **`stories[].needs`** (1.3) are suggestions; each has `text` and `kind` (`imagery`, `context`, `detail`, `narrative`).
- **`stories[].sources`** (1.3) refer to the response's `sources` list by `id`, like the Collection's.
- A writer never returns points, pins, briefs, intention, stage, marks or roles. Facets ignores them if sent.
- A field left out means "no proposal". An empty string means "propose clearing this field" and is shown to the owner as such.
- `sources` are listed once and referred to by `id` from the Collection and the Stories (a Feature package keeps its own sources).
- `flags` are notes for the owner and are never published: unclear frames, doubts, things to check.
- `identity` holds suggestions only. `for` says which identity entry in the request the suggestion answers.

### 7.2 Keywords

| Kind | Meaning | What Facets does on import |
|---|---|---|
| `use` | An existing node from `vocabulary` | Proposes the assignment. Accepted assignments become the node's normal assignment; until then they are **Internal** |
| `propose` | A new keyword, with a suggested `tree`, `parent` node, `aliases` and the `reason` | Creates nothing until the owner accepts. On acceptance the node is created as **Internal** under the chosen parent, or in that tree's **Unsorted** branch if the owner prefers, and the photo is assigned to it |

- Use existing nodes first. Match on labels **and** aliases, so "Pelecanus occidentalis" finds "Brown Pelican".
- Propose a new keyword only when no existing node fits, and at the most specific level that is **confirmed**. An unconfirmed species becomes a keyword proposal only at a level that is certain ("Herons", not "Little Blue Heron").
- Do not propose keywords for things already in a Collection or Story name unless they also work as an Album.
- Keyword proposals across a whole request should be consistent: the same label and parent every time.

### 7.3 Identity suggestions

An identity suggestion is a proposal for the owner, never published. `for` names the request's identity entry it answers: its `name`, its `note`, or its mark number (`"2"`). Facets uses it to put the confirmed name on that entry and keeps the owner's box. On the review screen the owner confirms it, which sets `status: confirmed` and, if chosen, assigns the matching Subject node, or rejects it. A confirmed identity can then be used by the next writing request. This is the purpose of the `identify` request type. `confidence` is `high`, `medium` or `low`, or (1.3) `author` when the author confirmed it during the session (section 8.1); Facets pre-ticks **Confirm** for those, but the owner still accepts each one.

### 7.4 CSV fallback

A writer that cannot write JSON may return these files with UTF-8 encoding and a header row:

- `response/photos.csv`: `ref, title, caption, alt, note, keywords_use, keywords_propose, identity, flags`, with lists separated by `; ` and proposals written as `label > tree > parent`.
- `response/stories.csv` (1.2; `parts.csv` still read): `collection, story, headline, summary, writeup, needs, sources` (1.1 headers `series, part` still read; `headline` and `needs` are 1.3, needs separated by `; `).
- `response/story_photos.csv` (1.3): `collection, story, ref, title, caption`, the Story's titles and captions for its photos.

Facets reads them the same way. JSON is preferred.

### 7.5 `imageObjects` (1.4)

```json
"imageObjects": [
  { "id": "IO-3f2a…",
    "text": { "headline": "Saturday at the market", "deck": "A morning among the stalls.", "actionLabel": "See the photographs" },
    "items": [ { "ref": "20121227-GZ3A6486", "alt": "Stalls of fruit under blue tarpaulins.", "caption": "" } ],
    "marks": [ { "ref": "20121227-GZ3A6486", "n": 1, "label": "Racket tail", "note": "Two bare shafts ending in paddles." } ] }
]
```

- The writer fills **only** what `wants` lists. Facets ignores other words and lists them.
- The writer **never** changes the type, photos, crops, marks' places or their order. Facets ignores anything of that kind if sent and lists it.
- `n` is the mark's number in the request. `ref` on a mark may be left out when the Image Object has one photo with marks.
- Lengths over `limits` are allowed but flagged on review.
- **CSV fallback:** `response/image_objects.csv` with the columns `id, ref, n, field, value`, where `field` is for example `text.headline`, `items.alt` or `marks.note` (`ref` for `items.` and `marks.`; `n` for `marks.`).

#### 7.5.1 Map Group words (1.5)

```json
{ "id": "IO-7c1d…",
  "map": {
    "cover": { "title": "Snowy Egret", "description": "A bright white heron of the mangroves and mudflats…" },
    "groups": [
      { "n": 1, "title": "Fishing", "description": "Stalking the shallows at low tide…",
        "members": [ { "ref": "20130112-GZ3A0143", "caption": "A strike, and a silverside caught." } ] } ] } }
```

- `n` is the group's number in the request (groups may also be given in order without `n`). Members are matched by `ref` within their group.
- The writer never moves photos between groups, adds or removes groups, or changes the Cover. Facets ignores that if sent and lists it.
- **CSV:** `field` `map.title`, `map.description` or `map.caption`; `n` = 0 (or empty) for the Cover, the group number for a group; `ref` for a Member's caption.
- Story Bar and Comparison Pair words come back in `text` and `items` as in 7.5.

---

## 8. Working with the author (1.3)

The author (the owner) usually works **with** the writer in the same session: they discuss, the writer researches and drafts, the author corrects. This section fixes **how the session runs**; what is written stays flexible. It is written for an AI writer (Claude) in a session that has the editorial folder; a person can follow it too.

### 8.1 The working protocol

| Step | The writer does | Ends when |
|---|---|---|
| **1. Read** | Reads `REQUEST.md`, `request.json`, the Approach Guide section for each Story's Primary Facet, and looks at **every** image (the pinned ones first, with their marked copies and close-ups). Reads `reference/` if present | Everything is read |
| **2. Check** | Tells the author, briefly: what is asked; how many photos and Stories; photos with no confirmed identity; anything that looks wrong (a photo that does not seem to fit its Story, a date or place that does not match, a point it cannot support, a missing file) | The author has seen the check |
| **3. Plan** | Proposes, per Story: the **angle** (one or two sentences, answering the intention for the Perspective's reader), an **outline** of the write-up (its `##` headings), the **facts it means to use** with where they come from, and its **questions** for the author. Research here is proportionate: enough to be right and interesting, not exhaustive | The author agrees or changes it |
| **4. Draft** | Writes the headline, summary and write-up, and the titles and captions for the photos `textsFor` names, **in the chat**, Story by Story | The author approves each Story (or says "write the rest the same way") |
| **5. Write the files** | Writes `response/` exactly as section 7 says: `feature/<slug>/` first if any, `NOTES.md` if useful, **`response.json` last** | The files are written |
| **6. Check the files** | Runs the checklist (8.2) against what it wrote and fixes anything that fails | Every item passes |
| **7. Report** | Tells the author in a few lines: what was written (counts per field), `[VERIFY` markers left and why, flags, and that Facets should now show **Answer ready** | Done |

- If the author says **"write it straight away"** (or the request's `style.notes` says so), steps 3 and 4 are skipped: the writer reads, checks, writes the files, checks them and reports.
- If the author changes something **after** the files are written, the writer rewrites `response.json` completely (never patches part of it) and runs the checklist again.
- The writer **never** writes outside `response/`, never renames images and never invents a `ref`, Story `id` or node `id`.
- Identities: the writer names in published text only what the request marks **confirmed** (principle 4). If the author confirms an identity during the session, the writer may use it, and **also** returns it as an `identity` suggestion with `confidence: "author"` so Facets records it.

### 8.2 The checklist (run before saying the work is done)

1. `response/response.json` exists, reads as valid JSON, and has `format` `facets-editorial-response/1`, `standard` `1.5` (or the request's own `standard`), the request's `requestId` and `perspective`.
2. Every `ref` is a photo of the request; every Story `id` (`story`) is a Story of the request; every `collection` id and node `id` is one of the request's.
3. Every `stories[].photos[].ref` is a member of that Story or its child Stories.
4. Only fields named in `fields` are filled; nothing is returned for points, pins, briefs, intention, stage, marks or roles.
5. Lengths are within section 6 (or the house style's `lengths`); titles are unique within each Story.
6. No HTML; only Markdown-light; `##` headings only in write-ups and narratives.
7. No species, person, place or thing is named unless confirmed; no place is named that is not in the request.
8. No word from `style.avoid`; spelling follows `style.language`.
9. Every fact not from the request or the image has a source in `sources`; every doubt is a `[VERIFY: …]`, and each one is listed in the report.
10. No published text mentions points, pins, the brief, the request or the writer.
11. Every pinned photo is named in its Story's write-up and has a title and caption (when `textsFor` includes it).
12. Feature packages (if asked) are in `response/feature/<slug>/` and pass the Feature Standard's own checks.

---

## 9. Import into Facets

In the **Editorial** module, **Import** reads `response/response.json` (or the CSV fallback, or a zip holding either) from the request's `response/` folder, or from a file the owner chooses. A zip is unpacked into `response/`. 1.2: Facets **watches the response folders of open requests**; when an answer appears and can be read, the request shows **Answer ready** (also in the status bar) and import is one click.

1. **Checks:**
   - the format and `requestId` match an open request
   - every key matches something in the request
   - no field holds HTML
   - fields that are too long are listed

   A mismatch is shown, never guessed.
2. **Review screen**, one object at a time, in Collection › Story › photo order:
   - the image, its current text and the proposed text side by side, with the changes highlighted
   - for each field: **Accept**, **Edit then accept**, **Reject**
   - keywords listed as chips: existing (`use`) and new (`propose`), each accepted or rejected, with the parent shown for new ones
   - identity suggestions with **Confirm** or **Reject**
   - flags shown at the top of the object
   - **Accept all remaining** for the current object, Story or request
3. **Owner text is never overwritten silently.** If a field already has text, the proposal shows as a replacement and needs its own accept.
4. **Provenance.** Each accepted field records where it came from (`ai`, `person` or `owner`: `owner` when the owner edited it before accepting) and the Request ID. It is kept in Facets and never published.
5. **`[VERIFY` blocks publishing.** A field containing `[VERIFY` can be accepted, but the Publish checks (Web Content Standard 5.3) treat it as **blocking** for that object until the marker is removed.
6. **Closing.** When nothing is left to review, the request is **closed**. The folder is kept: it is the record of what was asked and what came back. Rejected proposals stay in `response.json` and are never applied.
7. **Undo.** **Undo this import** restores the fields an import changed, as long as they have not been edited since, and takes accepted keywords off again.
8. **Accept all remaining** never accepts a replacement of the owner's own text, a new keyword or an identity: those need their own accept.
9. **Feature articles (1.2).** Each `response/feature/<slug>/` that matches a Feature Story of the request is **stored in the library** at once (the previous version is kept) and linked to that Story. Facets checks it (Feature Standard section 8: `index.md` with a title, every embedded photo a member of the Feature Story, files and media present, no `[VERIFY` or `{{brief …}}` left) and turns any photo `ref` into its Photo ID. A package with a problem is kept but **Blocked** at publish until it is fixed. The package is published with the Story (Web Content Standard 1.5 section 9); nobody copies it into a site by hand.
10. **Editorial state.** Facets shows, for the Collection and each Story, whether it **needs text**, is **requested** (an open request covers it), has text **to review**, or is **done**. It is worked out each time, never stored. 1.3: worked out from the Story's text for the request's Perspective.
11. **Raw names never reach a website (1.3).** A writer cites a photo in a narrative by its `ref` (section 6). Raw names are camera file names, which the website privacy check refuses, so on import Facets replaces every `ref` in a summary, narrative, caption, note or Album intro with the photo's **Photo ID** (as it does in Feature articles). The review screen shows the text as it will be stored.
12. **Where the text lands (1.3).** Story `headline`, `summary`, `writeup` and `photos` go to the Story's text for the response's Perspective (*General* in Facets 0.10). Each Story photo text also offers **"use as the photo's own"**, ticked when the photo has no title or caption of its own. `photos[]` titles and captions go to the photo's own text; `alt` always does. `needs` become proposed Needs, accepted one by one. `sources` are added to the Story or Collection.
13. **Closing (1.3).** When the request closes, Facets asks whether to **clear the points and pins** it used (the request folder keeps a copy) and records a **milestone** for each Story and Collection it changed.
14. **Answer ready (1.3)** appears only when `response.json` reads as valid JSON and has not changed for 3 seconds. Problems found by the checks are shown beside it ("Answer ready · 2 problems").
15. **Image Objects (1.4).** After the Stories, the review screen shows each Image Object: its cut image with the marks, its type, page and place on the page, and its current versus proposed words, field by field, with **Accept**, **Edit then accept** and **Reject**. Accepted words go into the Image Object's own data (`text.*` to its words, `items.*` to that photo's words for this use, marks matched by `n`), each with its provenance. **Accept all remaining** fills only empty words (rule 8). A Ready Image Object whose words change stays Ready, and the next queue sync makes its Update order. **Approve and queue** also marks the request's Image Objects Ready once all their proposals are decided, and lists them in its confirmation. **Undo this import** puts their words back. `[VERIFY` works as for other fields (rule 5).

### 9.1 Fields Facets needs

| Object | Field | Purpose |
|---|---|---|
| Photo | `identity[]` (`name`, `node`, `status`, `note`, `box`) | What is in the photo; status `confirmed`, `probable` or `unknown`; 1.1: the owner's mark |
| Story | `kind`, `slug`, key photos | 1.1: Feature Stories and key photos |
| Story | own Primary and Secondary Facets and keywords; photo roles (`cover`, `key`, `supporting`) and Feature notes, per Story | 1.2 |
| Feature Story | stored article (folder, words, date, request, problems) | 1.2 |
| Library | house style (language, tone, words to avoid, lengths, example); editorial folder | 1.2: Settings › Editorial |
| Proposal | object, field, proposed value, previous value, status (`pending`, `accepted`, `rejected`, `undone`) | Suggestions waiting for review, including identity suggestions |
| Photo, Story, Collection, node | `brief` | Owner's notes for writers. Private, never published. 1.3: a Story's and Collection's brief is shown as **Points** |
| Story | `intention`, `needs`, `stage`, `sources`, map position | 1.3: the Story's base layer |
| Story | `pins` (photo, note) | 1.3: temporary, cleared or kept when a request closes; never published |
| Perspective; Story × Perspective | reader, purpose, voice, takeaway, what next; headline, summary, narrative, reader note, image texts (title, caption per photo) | 1.3: *General* only in Facets 0.10 |
| Settings › Editorial | approach notes per Facet | 1.3 |
| Every editable text field | `provenance` (`source`, `requestId`, `at`) | Where the text came from |
| Request | `ER-` ID, type, status (`open`, `answered`, `closed`), folder, dates | The Editorial › Requests list |

---

## 10. Making a request in Facets

0. **Before the request (1.3).** On the Story: write its **Intention**, add **Points** for the writer, **pin** the photos that show it best (with a note where useful), and confirm what is in the photos (Writers tab, for one or many photos, or File › Import › Identities).
1. Choose **Editorial request…** on a Story (the usual case: type `story`, its child Stories ticked), on a Collection (type `collection`: **everything**, section 3), on a Collection or parent Story marked *needs review* (**Ask a writer**: type `scope`), on selected photos (right-click), on keywords (Hierarchies: *Album intro request…*), or **New request** in the Editorial module. Untick what you do not want.
2. Choose the fields and which photos want texts (`textsFor`: pinned, pinned and key, all, none). Add notes for this request. Choose the image size and JPEG quality, marked copies and close-ups, contact sheets, and the keyword scope. Facets warns when photos have no confirmed identity and offers **Identify every photo…**.
3. Facets writes the folder (with `standards/`) and its zip in the **editorial folder** and copies the instruction.
4. **The folder workflow (no attachments).** In the Claude desktop app, the owner adds the editorial folder once (**+** › **Add folder**). For each request he starts a new chat and pastes the copied instruction, which is all Claude needs:

   > *Complete Facets editorial request ER-0012 in the folder ER-0012 of this folder. Start by reading ER-0012\REQUEST.md and follow the working protocol in ER-0012\standards\Editorial_Exchange_Standard.md section 8.*

5. The owner and Claude work through the protocol (section 8). Claude writes `response/response.json` (and any `response/feature/<slug>/`) and checks it. Facets notices it (**Answer ready**) and the owner presses **Import**.

**Attaching still works.** For a writer without folder access, attach `ER-0012.zip` to a chat with: *"Please complete Facets editorial request ER-0012 in the attached zip, following REQUEST.md and the working protocol in section 8 of standards/Editorial_Exchange_Standard.md (1.3). Write response/response.json (and any Feature package in response/feature/<slug>/) and give it back to me as a file or zip."* Then import the file it returns.

**Later: one button.** Facets may send the request directly to an AI service with the owner's API key and import the reply. The files and the review steps stay exactly the same.

---

## 11. Worked example (from the first test, 6 Dec 2026)

Series `SER-9: Birds`, Part *Pelicans of Tobago*, 24 photos. The owner's brief gave the place (Crown Point, near the airport), the identity table and the story. The response held:

- a 240-character summary
- a 269-word write-up under four headings
- a title, caption and alt text for every photo
- flags for five frames (one possibly off-date, four with unreadable labels)

Under this standard the unreadable labels cannot happen, because every photo comes with its `ref`. The "gull" frames would arrive as `probable` with an identity suggestion, instead of as a guess in a caption.

---

## 12. Change log

| Version | Date | Change |
|---|---|---|
| 1.5 | 13 Dec 2026 | Facets 0.15. Map Group words (field `io.map`; request › `imageObjects[].map` with the Cover and groups, one image per group and place names, 5.7.1; response › `map`, 7.5.1; CSV `map.*`); Story Bar (`mapGroup`) and Comparison Pair labels; `standards/IO_Standard_0.4.md`. Only additions |
| 1.4 | 13 Dec 2026 | Facets 0.13. Words for Image Objects: fields `io.text`, `io.items`, `io.marks`; request › `imageObjects` (5.7) with `wants` and `limits`, images in `images/io/` cut to the crop with marks drawn; `standards/IO_Standard_0.2.md`; response › `imageObjects` (7.5) and `image_objects.csv`; review, accept into the Image Object, Approve and queue marks them Ready (9.15). Only additions |
| 1.3 | 9 Dec 2026 | Facets 0.10, the Living Story Tree. Import turns a `ref` in text into its Photo ID (9.11). "Flexible and firm" stated. Principles 8–10 (Perspective; points and pins guide but never appear; the Story's words belong to the Story). Request: `perspective`, `textsFor`, `style.approach`; each Story carries `intention`, `stage`, `needs`, `points`, `pins`, `headline`, `texts`, `readerNote`, `takeaway`, `whatNext`, `sources`. New type `scope`. Fields `story.headline`, `story.photos`, `story.needs`, `story.sources`. `standards/` adds the Editorial Approach Guide. Fixed folder rules (write only in `response/`, `response.json` last). Response: `perspective`, `stories[].headline`, `stories[].photos` (the Story's titles and captions), `stories[].needs`, `stories[].sources`; `story_photos.csv`. New section 8: the working protocol and the checklist. Import: where each field lands, "use as the photo's own", clear points and pins, milestone on close, Answer ready when stable. Sections 8–11 of 1.2 are now 9–12 |
| 1.2 | 7 Dec 2026 | Facets 0.9. New words: Collection, Story, Feature Story. Request types `collection` (everything for one Collection: its text, every Story, Feature articles, Album intros for its Facets, photos) and `story`; `series`, `part` and `feature` still accepted. Fields `collection.*` and `story.*` (`series.*` and `part.*` still read). `request.json` › `collection` (with `stories`, each with its **own** Facets, slug, published, roles and Feature notes) replaces `series`; photos list `collections`; `features` (one per Feature article asked for); `style` carries the owner's house style. Every request folder holds `standards/`. Folder workflow: the owner adds the editorial folder to Claude once; Facets watches the response folders (Answer ready). Response: `collection` and `stories` (1.1 `series` and `parts` still read), `stories.csv`; Feature packages in `response/feature/<slug>/` are stored in Facets on import, checked, and published with their Story. Editorial state per Collection and Story |
| 1.1 | 6 Dec 2026 | Image size (1024/1568/2048) and JPEG quality (60/70/80) chosen per request (`images`); marked areas: `identity[].mark` and `box`, marked copies and full-resolution close-ups (`marked`, `details`), never published; photo `size`; Part `kind`, `slug`, `key`, `cover`; a `feature` request is for a Feature Part (`feature.series`, `part`, `key`); `excluded`; a zip next to the folder; import from a chosen file or zip; Accept all leaves replacements, new keywords and identities for their own accept |
| 1.0 | 6 Dec 2026 | First version: request and response folders, levels, request types, identity status, keyword `use`/`propose`, house style, import and review rules, Facets fields |
