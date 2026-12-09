# Facets Editorial Exchange Standard

**Version 1.2, 7 December 2026.** Version 1.1 (Facets 0.8.0) added the image size and quality chosen per request, the owner's marked areas with close-ups, key photos, and Features as Parts. **Version 1.2 (Facets 0.9) uses the new words (Collection, Story, Feature Story), adds the `collection` request that asks for everything in one go, sends each Story's own Facets, the photos' roles and Feature notes and the owner's house style, puts the standards in every request folder, and replaces attaching files with a shared folder that Facets watches (section 9).** Formats `facets-editorial-request/1` and `facets-editorial-response/1`. © Cynmark Systems Limited.

This file belongs in two repositories, `SCMWJTT/facets` and `SCMWJTT/photo`, with the same text in both. If one copy changes, change the other in the same session. It is a companion to the **Web Content Standard** (1.5) and uses its names and identifiers. For long articles it hands over to the **Feature Standard**.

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

---

## 2. Levels: what can be written for

| Level | Object in Facets | Fields the writer can fill | Where it shows on the site |
|---|---|---|---|
| **Photo** | One photo | `title`, `caption`, `alt`, `note`; keyword suggestions; identity suggestion | Photo page; captions everywhere the photo appears |
| **Story** | A Story of a Collection, at any of its three levels, with its **own** Facets | `summary`, `writeup` | Its own Story page; the Collection page; its marker on the **Atlas**; the Albums of its Facets |
| **Collection** | A Collection | `title`, `summary`, `narrative`, `sources` | Collection page; cards; Atlas pop-ups |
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
| `story` | One Story with its sub-Stories and photos | 5–40 photos | The Story's (and sub-Stories') summary and write-up, the photo output; **for a Feature Story also its Feature package** |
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
  sheets/
    sheet-01.jpg                  optional contact sheets, labelled with the same names
  standards/                      1.2: this standard and the Feature Standard, as built into the app (always)
    Editorial_Exchange_Standard.md
    Feature_Standard.md
  reference/                      optional: owner's own material (notes, PDFs, sketches)
  response/                       empty; the writer writes here (section 7); Facets watches it
ER-0012.zip                       the folder above without response/, to attach to a chat
```

**Request ID:** `ER-` plus 4 digits, numbered per library and never reused.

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

A short page Facets fills in from a template so the request can be done without this standard. It covers what is being asked (type and objects), the owner's brief, the identity table (photo → confirmed name), the house style (section 6), the house style (section 6) and how to answer: "write `response/response.json` in the format of the Facets Editorial Exchange Standard 1.2" (the standard is in `standards/`). A writer that cannot produce JSON may answer with the two CSV files in section 7.4 instead.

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
  "standard": "1.2",
  "requestId": "ER-0012",
  "type": "collection",
  "title": "Queen's Park Savannah",
  "createdAt": "2026-12-08T10:15:00-04:00",
  "app": { "name": "Facets", "version": "0.9.0" },
  "library": "Main",
  "owner": { "name": "Wilmark", "creator": "…", "copyright": "© 2016 …" },
  "fields": ["collection.title", "collection.summary", "collection.narrative", "story.summary", "story.writeup", "feature", "node.description", "photo.title", "photo.caption", "photo.alt", "photo.keywords"],
  "images": { "longEdge": 1568, "quality": 70, "marked": true, "sheets": [] },
  "style": { "language": "en-GB", "tone": "Plain and knowledgeable", "avoid": "stunning, breathtaking, nestled", "lengths": "", "example": "A paragraph in the owner's voice.", "notes": "" },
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

- `images` records the size and quality chosen for this request, whether marked copies and close-ups are included, and the contact sheets.
- `style` (1.2) is the owner's **house style** from Settings › Editorial (section 6): language and spelling, tone, words to avoid, preferred lengths and an example paragraph; `notes` is anything added for this request.
- `collection` (1.2; `series` in 1.1) is the Collection and its Stories (5.2); `null` for `identify`, `photos` and `album`.
- `features` (1.2) lists every Feature article asked for (5.6). `feature` repeats the first one for 1.1 readers.
- `excluded` lists photos Facets left out and why (Private or Internal photos, missing files).

### 5.1 `fields`

The fields the owner wants filled, named `level.field`: `photo.title`, `photo.caption`, `photo.alt`, `photo.note`, `photo.keywords`, `photo.identity`, `story.summary`, `story.writeup`, `collection.title`, `collection.summary`, `collection.narrative`, `node.description`, and `feature` (Feature packages). The writer fills only these; Facets ignores anything else and lists it. 1.1 names are read as the new ones: `part.*` = `story.*`, `series.*` = `collection.*`.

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
      "primary": "subj-0010", "secondary": ["plc-0031"], "keywords": ["plc-0031"], "summary": "", "writeup": "", "brief": "Mostly macaws and the pelicans' pond.",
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

## 6. House style (applies to every response)

| Field | Length | Rules |
|---|---|---|
| `photo.title` | Up to 60 characters | Says something about this frame, not just the species name. Unique within the request |
| `photo.caption` | 1–2 sentences, up to 220 characters | Only what is visible plus confirmed facts. No guessing at behaviour the photo does not show |
| `photo.alt` | Up to 125 characters | A plain description for screen readers. Not a copy of the caption |
| `photo.note` | 0–150 words | Only when asked: background for the photo page |
| `part.summary` | Up to 240 characters | Used on Atlas pop-ups and cards |
| `part.writeup` | 200–400 words | Simple `##` headings. Refers to photos by title in *italics*, with the ref the first time a photo is named |
| `series.summary` | Up to 240 characters | |
| `series.narrative` | 300–800 words | Introduces the Stories; does not repeat them |
| `node.description` | 50–150 words | What the Album holds; no photo-by-photo detail |

- **Markdown-light only**, as in the Web Content Standard: paragraphs, `*italic*`, `**bold**`, links, and `##` headings in write-ups and narratives. No HTML.
- **Plain language.** No marketing words ("stunning", "breathtaking", "nestled"). The text should read like a knowledgeable local writing for visitors.
- **Places:** name only places given in the request (`place`, `locationPath`, `brief`). Do not work out a place from coordinates or the scenery.
- **Facts:** history, numbers and science need a source in `sources` (section 7.1). Anything not settled carries `[VERIFY: what to check]`.
- **Spelling** follows `style.language` (default `en-GB`).
- **The owner's house style** (1.2, `style`): follow its `tone`, never use the words in `avoid`, prefer its `lengths` over the table above when given, and match the voice of its `example`.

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
  "standard": "1.2",
  "requestId": "ER-0012",
  "writer": { "name": "Claude", "kind": "ai", "model": "claude-opus-5-5" },
  "createdAt": "2026-12-08T11:02:00-04:00",
  "collection": { "id": "SER-000009", "summary": "…", "narrative": "…", "sources": ["s1"] },
  "stories": [
    { "collection": "SER-000009", "story": "p3",
      "summary": "Brown Pelicans fish the surf off Crown Point…",
      "writeup": "## Fishing off Crown Point\n\nThe water off Crown Point…",
      "sources": [] }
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
- **Feature articles** go in `response/feature/<slug>/`, one folder per Feature Story asked for, named by its slug. Facets stores each one with its Feature Story when the response is imported (section 8).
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

An identity suggestion is a proposal for the owner, never published. `for` names the request's identity entry it answers: its `name`, its `note`, or its mark number (`"2"`). Facets uses it to put the confirmed name on that entry and keeps the owner's box. On the review screen the owner confirms it, which sets `status: confirmed` and, if chosen, assigns the matching Subject node, or rejects it. A confirmed identity can then be used by the next writing request. This is the purpose of the `identify` request type.

### 7.4 CSV fallback

A writer that cannot write JSON may return two files with UTF-8 encoding and a header row:

- `response/photos.csv`: `ref, title, caption, alt, note, keywords_use, keywords_propose, identity, flags`, with lists separated by `; ` and proposals written as `label > tree > parent`.
- `response/stories.csv` (1.2; `parts.csv` still read): `collection, story, summary, writeup, sources` (1.1 headers `series, part` still read).

Facets reads them the same way. JSON is preferred.

---

## 8. Import into Facets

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
10. **Editorial state.** Facets shows, for the Collection and each Story, whether it **needs text**, is **requested** (an open request covers it), has text **to review**, or is **done**. It is worked out each time, never stored.

### 8.1 Fields Facets needs

| Object | Field | Purpose |
|---|---|---|
| Photo | `identity[]` (`name`, `node`, `status`, `note`, `box`) | What is in the photo; status `confirmed`, `probable` or `unknown`; 1.1: the owner's mark |
| Story | `kind`, `slug`, key photos | 1.1: Feature Stories and key photos |
| Story | own Primary and Secondary Facets and keywords; photo roles (`cover`, `key`, `supporting`) and Feature notes, per Story | 1.2 |
| Feature Story | stored article (folder, words, date, request, problems) | 1.2 |
| Library | house style (language, tone, words to avoid, lengths, example); editorial folder | 1.2: Settings › Editorial |
| Proposal | object, field, proposed value, previous value, status (`pending`, `accepted`, `rejected`, `undone`) | Suggestions waiting for review, including identity suggestions |
| Photo, Story, Collection, node | `brief` | Owner's notes for writers. Private, never published |
| Every editable text field | `provenance` (`source`, `requestId`, `at`) | Where the text came from |
| Request | `ER-` ID, type, status (`open`, `answered`, `closed`), folder, dates | The Editorial › Requests list |

---

## 9. Making a request in Facets

1. Choose **Editorial request…** on a Collection or a Story (Collections module), on selected photos (right-click), on keywords (Hierarchies: *Album intro request…*), or **New request** in the Editorial module. For a Collection the request asks for **everything** (section 3); untick what you do not want.
2. Choose the fields. Write the brief. Choose the image size and JPEG quality, marked copies and close-ups, contact sheets, and the keyword scope. Facets warns when photos have no confirmed identity and suggests an `identify` request first.
3. Facets writes the folder (with `standards/`) and its zip in the **editorial folder** and copies the instruction.
4. **The folder workflow (1.2, no attachments).** In the Claude desktop app, the owner adds the editorial folder once (**+** › **Add folder**). For each request he pastes the copied instruction, which is all Claude needs:

   > *Complete editorial request ER-0012 in the folder ER-0012 of this folder, following its REQUEST.md and the standards in its standards folder. Write your answer into its response folder.*

5. Claude writes `response/response.json` (and any `response/feature/<slug>/`). Facets notices it (**Answer ready**) and the owner presses **Import**.

**Attaching still works.** For a writer without folder access, attach `ER-0012.zip` to a chat with: *"Please complete editorial request ER-0012 in the attached zip, following REQUEST.md and the standards in its standards folder (Facets Editorial Exchange Standard 1.2). Write response/response.json (and any Feature package in response/feature/<slug>/) and give it back to me as a file or zip."* Then import the file it returns.

**Later: one button.** Facets may send the request directly to an AI service with the owner's API key and import the reply. The files and the review steps stay exactly the same.

---

## 10. Worked example (from the first test, 6 Dec 2026)

Series `SER-9: Birds`, Part *Pelicans of Tobago*, 24 photos. The owner's brief gave the place (Crown Point, near the airport), the identity table and the story. The response held:

- a 240-character summary
- a 269-word write-up under four headings
- a title, caption and alt text for every photo
- flags for five frames (one possibly off-date, four with unreadable labels)

Under this standard the unreadable labels cannot happen, because every photo comes with its `ref`. The "gull" frames would arrive as `probable` with an identity suggestion, instead of as a guess in a caption.

---

## 11. Change log

| Version | Date | Change |
|---|---|---|
| 1.2 | 7 Dec 2026 | Facets 0.9. New words: Collection, Story, Feature Story. Request types `collection` (everything for one Collection: its text, every Story, Feature articles, Album intros for its Facets, photos) and `story`; `series`, `part` and `feature` still accepted. Fields `collection.*` and `story.*` (`series.*` and `part.*` still read). `request.json` › `collection` (with `stories`, each with its **own** Facets, slug, published, roles and Feature notes) replaces `series`; photos list `collections`; `features` (one per Feature article asked for); `style` carries the owner's house style. Every request folder holds `standards/`. Folder workflow: the owner adds the editorial folder to Claude once; Facets watches the response folders (Answer ready). Response: `collection` and `stories` (1.1 `series` and `parts` still read), `stories.csv`; Feature packages in `response/feature/<slug>/` are stored in Facets on import, checked, and published with their Story. Editorial state per Collection and Story |
| 1.1 | 6 Dec 2026 | Image size (1024/1568/2048) and JPEG quality (60/70/80) chosen per request (`images`); marked areas: `identity[].mark` and `box`, marked copies and full-resolution close-ups (`marked`, `details`), never published; photo `size`; Part `kind`, `slug`, `key`, `cover`; a `feature` request is for a Feature Part (`feature.series`, `part`, `key`); `excluded`; a zip next to the folder; import from a chosen file or zip; Accept all leaves replacements, new keywords and identities for their own accept |
| 1.0 | 6 Dec 2026 | First version: request and response folders, levels, request types, identity status, keyword `use`/`propose`, house style, import and review rules, Facets fields |
