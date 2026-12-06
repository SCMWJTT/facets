# Facets Editorial Exchange Standard

**Version 1.0, 6 December 2026.** Formats `facets-editorial-request/1` and `facets-editorial-response/1`. © Cynmark Systems Limited.

This file belongs in two repositories, `SCMWJTT/facets` and `SCMWJTT/photo`, with the same text in both. If one copy changes, change the other in the same session. It is a companion to the **Web Content Standard** (1.3) and uses its names and identifiers. For long articles it hands over to the **Feature Standard**.

**What it is for.** Facets makes an **editorial request**: a folder holding small images of the photos, their data and a written brief. A writer (Claude, another AI or a person) answers with an **editorial response** in the same folder. Facets imports the response onto a review screen. The owner accepts, edits or rejects each item, and the accepted text becomes ordinary Facets data. The website plays no part in this exchange. It receives the approved text at the next Publish, the same way it receives everything else.

---

## 1. Principles

1. **The owner owns structure and identification.** Series, Parts, membership, the keyword trees and *what is in a photo* are decided in Facets by the owner. The writer fills in text and makes **suggestions**. A response cannot create, move or delete a Series, Part or photo.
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
| **Part** | A Part, Sub-part or Sub-sub-part of a Series (up to 3 levels) | `summary`, `writeup` | Series page; the Part's marker on the **Atlas** (name, summary, representative photo) |
| **Series** | A Series | `title`, `summary`, `narrative`, `sources` | Series page; Series cards; Atlas pop-ups |
| **Album intro** | A node of a Facet tree (Subject, Activity, Event, People, Theme, Place) | `description` | The Album page for that node |
| **Feature** | A Feature tag in Facets (a slug) | A Feature package (see the Feature Standard) | A Feature page, built in the site repository |

The **Atlas** is a view, not a level. It uses the Part's name and summary and the Series summary, so writing those also writes the Atlas.

An **Album** is not part of a Series. Albums are built from the keyword trees. Their only text is the node's description ("Album intro").

---

## 3. Request types

| Type | Covers | Typical size | Returns |
|---|---|---|---|
| `identify` | Selected photos | 5–50 photos | An identity suggestion and confidence for each photo. No text. Run it before writing when IDs are missing |
| `photos` | Selected photos | 5–50 photos | Title, caption, alt and keyword suggestions for each photo |
| `part` | One Part and its photos | 5–20 photos | Part summary and write-up, plus the `photos` output for its photos |
| `series` | One Series, all its Parts and photos | Up to 200 photos | Series summary and narrative, every Part, every photo |
| `album` | Chosen nodes | 1–30 nodes | Album intros (node descriptions) |
| `feature` | One Feature tag and its tagged photos | 5–40 photos | A Feature package in `response/feature/<slug>/` |

A request has exactly one type. The `fields` list in `request.json` (section 5.6) can narrow it further, for example "captions only, no keywords".

**Recommended order for new material:** `identify` first, the owner confirms identities in Facets, then `part` or `series`. If the owner already knows every identity, go straight to writing.

---

## 4. The request folder

Facets writes each request into the editorial folder set in **Settings › Editorial** (for example `H:\Photo\Editorial\`):

```
ER-0012/                          one folder per request, named by Request ID
  REQUEST.md                      the brief in plain words, readable by any writer (always)
  request.json                    the data (always)
  images/
    20120712-GZ3A0619.jpg         one small image per photo, named by its raw name
    20120712-GZ3A0521.jpg
  sheets/
    sheet-01.jpg                  optional contact sheets, labelled with the same names
  reference/                      optional: owner's own material (notes, PDFs, sketches)
  response/                       empty; the writer writes here (section 7)
```

**Request ID:** `ER-` plus 4 digits, numbered per library and never reused.

### 4.1 Images

| Item | Rule |
|---|---|
| Size | Long edge **1024 px**. That is large enough to identify a small bird and small enough for 20 images to send easily |
| Format | JPEG quality 70, sRGB, orientation applied |
| Name | `<raw name>.jpg`, for example `20120712-GZ3A0619.jpg`, using the single-date raw name exactly as Facets stores it |
| Embedded metadata | None needed: everything is in `request.json`. Strip it all, including GPS |
| Which photos | Only those in the request. Never a Private or Internal photo |

### 4.2 Contact sheets (optional)

For `series` and `photos` requests over 20 photos, Facets may add sheets of up to 12 thumbnails each, labelled with the raw name and, for Series, the Part name. Sheets are for a quick overview. The `images/` files are what the writer works from.

### 4.3 `REQUEST.md`

A short page Facets fills in from a template so the request can be done without this standard. It covers what is being asked (type and objects), the owner's brief, the identity table (photo → confirmed name), the house style (section 6), and how to answer: "write `response/response.json` in the format of the Facets Editorial Exchange Standard 1.0". A writer that cannot produce JSON may answer with the two CSV files in section 7.4 instead.

---

## 5. `request.json`

```json
{
  "format": "facets-editorial-request/1",
  "standard": "1.0",
  "requestId": "ER-0012",
  "type": "part",
  "createdAt": "2026-12-08T10:15:00-04:00",
  "app": { "name": "Facets", "version": "0.8.0" },
  "library": "Main",
  "owner": { "name": "Wilmark", "creator": "…", "copyright": "© 2012 …" },
  "fields": ["part.summary", "part.writeup", "photo.title", "photo.caption", "photo.alt", "photo.keywords"],
  "style": { "language": "en-GB", "house": "default", "notes": "No adjectives like stunning or breathtaking." },
  "brief": "The pelican story. Shot off Crown Point near the airport. Pelicans fish freely here; other birds feed where the waves break.",
  "series": [ … ],
  "photos": [ … ],
  "vocabulary": { … },
  "nodes": [],
  "feature": null
}
```

### 5.1 `fields`

The fields the owner wants filled, named `level.field`: `photo.title`, `photo.caption`, `photo.alt`, `photo.note`, `photo.keywords`, `photo.identity`, `part.summary`, `part.writeup`, `series.title`, `series.summary`, `series.narrative`, `node.description`. The writer fills only these.

### 5.2 `series`

The Series and Parts in the request, with what they already hold, so the writer can see the structure and keep or improve existing text.

```json
{
  "id": "SER-000009",
  "label": "SER-9: Birds",
  "title": "Birds of Trinidad and Tobago",
  "summary": "",
  "narrative": "",
  "brief": "Owner's notes for the whole Series.",
  "primary": "subj-0010",
  "parts": [
    { "id": "p1", "parent": null, "depth": 1, "order": 1, "name": "Birds of Tobago",
      "summary": "", "writeup": "", "brief": "", "members": [] },
    { "id": "p2", "parent": "p1", "depth": 2, "order": 1, "name": "Pelicans",
      "summary": "", "writeup": "", "brief": "Pelicans fish freely here…",
      "members": ["20120712-GZ3A0521", "20120712-GZ3A0619"], "target": true }
  ]
}
```

- `parts` lists the Series' whole Part tree, so the writer knows where the target sits. `target: true` marks the Parts to write.
- `members` are photo `ref`s (section 5.3), in the Part's order.
- `brief` holds the owner's notes, which are facts the writer may use. They are never published as they stand.

### 5.3 `photos`

```json
{
  "ref": "20120712-GZ3A0619",
  "photoId": "TOBP-00014",
  "image": "images/20120712-GZ3A0619.jpg",
  "captured": "2012-07-12T09:41:10",
  "camera": { "body": "Canon EOS 5D Mark III", "lens": "EF100-400mm", "focal": 400, "aperture": 5.6, "shutter": "1/2000", "iso": 400 },
  "position": { "lat": 11.1497, "lon": -60.8395, "elevation": 3.0 },
  "place": ["plc-0040"],
  "location": "loc-0210",
  "locationPath": "Trinidad and Tobago › Tobago › Crown Point",
  "rating": 4,
  "identity": [
    { "name": "Brown Pelican", "node": "subj-0231", "status": "confirmed" },
    { "name": "gull", "node": null, "status": "probable", "note": "possibly Laughing Gull" }
  ],
  "keywords": ["subj-0231", "act-0012"],
  "current": { "title": "", "caption": "", "alt": "", "note": "" },
  "brief": "Diving sequence, frame 3 of 5.",
  "series": [{ "id": "SER-000009", "parts": ["p2"] }],
  "features": []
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
- `keywords` are the node IDs already on the photo. `current` holds the text already on it.

### 5.4 `vocabulary`: the keyword library

The parts of the owner's keyword trees the writer may use, so suggestions reuse existing keywords instead of inventing new ones.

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

### 5.5 `nodes` (type `album` only)

The nodes to write Album intros for, each with `id`, `path`, `label`, `aliases`, current `description`, `brief`, and the refs of up to 12 of its best-rated photos (whose images are included).

### 5.6 `feature` (type `feature` only)

```json
{
  "slug": "wetlands-of-trinidad",
  "title": "Wetlands of Trinidad",
  "brief": "What a wetland is, why Caroni and Nariva matter, the birds, the threats.",
  "length": "2000-3000",
  "illustrations": ["map of the main wetlands", "diagram: mangrove zones from sea to land"],
  "media": [],
  "photos": ["20130829-GZ3A7449", "20130328-GZ3A8319"],
  "series": ["SER-000009"],
  "nodes": ["plc-0012"]
}
```

`photos` are the photos tagged with this Feature in Facets. The answer follows the **Feature Standard**.

---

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
| `series.narrative` | 300–800 words | Introduces the Parts; does not repeat them |
| `node.description` | 50–150 words | What the Album holds; no photo-by-photo detail |

- **Markdown-light only**, as in the Web Content Standard: paragraphs, `*italic*`, `**bold**`, links, and `##` headings in write-ups and narratives. No HTML.
- **Plain language.** No marketing words ("stunning", "breathtaking", "nestled"). The text should read like a knowledgeable local writing for visitors.
- **Places:** name only places given in the request (`place`, `locationPath`, `brief`). Do not work out a place from coordinates or the scenery.
- **Facts:** history, numbers and science need a source in `sources` (section 7.1). Anything not settled carries `[VERIFY: what to check]`.
- **Spelling** follows `style.language` (default `en-GB`).

---

## 7. The response

The writer writes into the request's `response/` folder:

```
ER-0012/response/
  response.json             (always)
  feature/<slug>/           (type feature only: the package, per the Feature Standard)
  NOTES.md                  (optional: anything the writer wants the owner to read)
```

### 7.1 `response.json`

```json
{
  "format": "facets-editorial-response/1",
  "standard": "1.0",
  "requestId": "ER-0012",
  "writer": { "name": "Claude", "kind": "ai", "model": "claude-opus-5-5" },
  "createdAt": "2026-12-08T11:02:00-04:00",
  "series": [
    { "id": "SER-000009", "summary": "…", "narrative": "…", "sources": ["s1"] }
  ],
  "parts": [
    { "series": "SER-000009", "part": "p2",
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
  "feature": null,
  "sources": [
    { "id": "s1", "text": "BirdLife International, West Coast Mudflats IBA factsheet", "url": "https://datazone.birdlife.org/…" }
  ],
  "flags": [
    { "ref": "20120717-GZ3A4418", "text": "Dated five days after the rest of the set: check the place." }
  ]
}
```

Rules:

- Every object refers to the request by `ref` (photos), `series` + `part` (Parts), `id` (Series and nodes). Facets ignores anything it cannot match and lists it.
- A field left out means "no proposal". An empty string means "propose clearing this field" and is shown to the owner as such.
- `sources` are listed once and referred to by `id` from Series, Parts and the Feature.
- `flags` are notes for the owner and are never published: unclear frames, doubts, things to check.
- `identity` holds suggestions only. `for` says which identity entry in the request the suggestion answers.

### 7.2 Keywords

| Kind | Meaning | What Facets does on import |
|---|---|---|
| `use` | An existing node from `vocabulary` | Proposes the assignment. Accepted assignments become the node's normal assignment; until then they are **Internal** |
| `propose` | A new keyword, with a suggested `tree`, `parent` node, `aliases` and the `reason` | Creates nothing until the owner accepts. On acceptance the node is created as **Internal** under the chosen parent, or in that tree's **Unsorted** branch if the owner prefers, and the photo is assigned to it |

- Use existing nodes first. Match on labels **and** aliases, so "Pelecanus occidentalis" finds "Brown Pelican".
- Propose a new keyword only when no existing node fits, and at the most specific level that is **confirmed**. An unconfirmed species becomes a keyword proposal only at a level that is certain ("Herons", not "Little Blue Heron").
- Do not propose keywords for things already in a Series or Part name unless they also work as an Album.
- Keyword proposals across a whole request should be consistent: the same label and parent every time.

### 7.3 Identity suggestions

An identity suggestion is a proposal for the owner, never published. On the review screen the owner confirms it, which sets `status: confirmed` and, if chosen, assigns the matching Subject node, or rejects it. A confirmed identity can then be used by the next writing request. This is the purpose of the `identify` request type.

### 7.4 CSV fallback

A writer that cannot write JSON may return two files with UTF-8 encoding and a header row:

- `response/photos.csv`: `ref, title, caption, alt, note, keywords_use, keywords_propose, identity, flags`, with lists separated by `; ` and proposals written as `label > tree > parent`.
- `response/parts.csv`: `series, part, summary, writeup, sources`.

Facets reads them the same way. JSON is preferred.

---

## 8. Import into Facets

**Editorial › Import response** reads `response/response.json` (or the CSV fallback) for an open request.

1. **Checks:**
   - the format and `requestId` match an open request
   - every key matches something in the request
   - no field holds HTML
   - fields that are too long are listed

   A mismatch is shown, never guessed.
2. **Review screen**, one object at a time, in Series › Part › photo order:
   - the image, its current text and the proposed text side by side, with the changes highlighted
   - for each field: **Accept**, **Edit then accept**, **Reject**
   - keywords listed as chips: existing (`use`) and new (`propose`), each accepted or rejected, with the parent shown for new ones
   - identity suggestions with **Confirm** or **Reject**
   - flags shown at the top of the object
   - **Accept all remaining** for the current object, Part or request
3. **Owner text is never overwritten silently.** If a field already has text, the proposal shows as a replacement and needs its own accept.
4. **Provenance.** Each accepted field records where it came from (`ai`, `person` or `owner`) and the Request ID. It is kept in Facets and never published.
5. **`[VERIFY` blocks publishing.** A field containing `[VERIFY` can be accepted, but the Publish checks (Web Content Standard 5.3) treat it as **blocking** for that object until the marker is removed.
6. **Closing.** When nothing is left to review, the request is **closed**. The folder is kept: it is the record of what was asked and what came back. Rejected proposals stay in `response.json` and are never applied.
7. **Undo.** **Editorial › History › Undo import** restores the fields an import changed, as long as they have not been edited since.

### 8.1 Fields Facets needs

| Object | Field | Purpose |
|---|---|---|
| Photo | `identity[]` (`name`, `node`, `status`, `note`) | What is in the photo; status `confirmed`, `probable` or `unknown` |
| Photo | `identitySuggestions[]` | Pending suggestions from responses |
| Photo, Part, Series, node | `brief` | Owner's notes for writers. Private, never published |
| Every editable text field | `provenance` (`source`, `requestId`, `at`) | Where the text came from |
| Every editable text field | `pending` | A proposed value waiting for review |
| Request | `ER-` ID, type, status (`open`, `answered`, `closed`), folder, dates | The Editorial › Requests list |

---

## 9. Making a request in Facets

1. Select photos, a Part, a Series, nodes or a Feature tag, then choose **Editorial › New request**.
2. Choose the type and the fields. Write or edit the brief. Check the identity table: Facets lists every photo whose identity is not `confirmed` and suggests an `identify` request first.
3. Choose the vocabulary scope.
4. Facets writes the folder (section 4), opens it in Explorer and copies a one-line instruction to the clipboard: *"Please complete editorial request ER-0012 in the attached folder, following REQUEST.md."*
5. The owner zips the folder and gives it to the writer, for example by attaching it to a Claude chat. The writer returns the `response/` folder or a zip of it. The owner places it in the request folder and chooses **Editorial › Import response**.

**Later: one button.** Facets may send the request directly to an AI service with the owner's API key and import the reply. The files and the review steps stay exactly the same. Only the hand-carrying in step 5 goes away.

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
| 1.0 | 6 Dec 2026 | First version: request and response folders, levels, request types, identity status, keyword `use`/`propose`, house style, import and review rules, Facets fields |
