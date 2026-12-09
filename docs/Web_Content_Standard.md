# Facets Web Content Standard

**Version 1.6, 9 December 2026.** Export format `facets-export/1`. Version 1.1 added the **image store** choice (section 7.1). Version 1.2 added the site's **position accuracy and elevation** settings (section 4), camera details in images and sidecars (sections 7 and 8), Feature tags (section 6.8) and the duplicate check (section 5.3). Version 1.3 added the tree of named Parts with write-ups, photos in several Parts and redirects for merged keywords. Version 1.4 added Feature Parts and key photos and holds back text still marked `[VERIFY` (section 5.3). **Version 1.5 (Facets 0.9) renames Series to Collections and Parts to Stories, and gives every Story its own identity**: its own slug, address, Facets, cover and publish status (section 6.3); **only photos in published Stories are delivered** (section 5.2); Collections and Stories live at `/collections/…` with redirects from `/series/…` (sections 3 and 6.9); Albums list the Stories classified under them (section 6.4); and **Feature articles are delivered by Facets** in `features/<slug>/` (sections 6.8 and 9). File and field names that 1.4 sites read stay the same (`series.json`, `parts`, `series`, `part`). All additive: a 1.0–1.4 site still works, though it shows Collections at the old addresses until it is updated. **Version 1.6 (Facets 0.10, the Living Story Tree)** adds to each Story its `headline`, the `perspective` it is told for (`general`), its **own titles and captions for its photos** (`texts`), its `sources`, its public **update notes** (`updates`) and its own map `position` when set; Collections gain `origin`. A 1.5 site ignores the new fields and keeps working (section 6.3). © Cynmark Systems Limited.

This file is identical in two repositories: `SCMWJTT/facets` (the app that writes the content) and `SCMWJTT/photo` (Fotografia, the first site that reads it). If one copy changes, change the other in the same session.

It is the contract between a cataloguing app (Facets) and any website built to receive its content. Anyone who catalogues photographs in Facets and sets up a site repository the same way can publish with it. Nothing here is specific to Fotografia, Trinidad and Tobago, or one owner's keyword trees.

---

## 1. Principles

1. **Three kinds of content, one source of truth for each.** Albums and Collections come from Facets. Features are written in the site repository. A site never invents or edits Facets data; Facets never edits Features.
2. **One button.** The owner prepares content in Facets and presses Publish. Facets makes every file the site needs (data, image sizes, sidecars) and delivers them to the site repository in one commit. The site processes the delivery and rebuilds itself. Nobody runs a command.
3. **Deny by default.** Only data that is explicitly Public, chosen for that site, and passes the checks leaves the owner's computer. The most restrictive setting always wins.
4. **Permanent identities.** Photo IDs, Collection IDs and node IDs never change and are never reused. Titles, slugs and names can change; old ones are kept for redirects.
5. **Every publish can be undone.** Each successful publish is recorded and tagged on the site; the site can be returned to any earlier publish (section 11).
6. **Additive versions.** Version 1.x only adds fields. A site must ignore fields it does not know. A breaking change becomes `facets-export/2`.

---

## 2. The content model

### 2.1 Three content types

| | **Albums** | **Collections** (with their **Stories**) | **Features** |
|---|---|---|---|
| In one line | Photos *sorted* by keyword | Photos *curated* into a story of a visit or subject | A topic *written* in depth |
| What it is | Every Public node of a Facet tree that has published photos (or published Stories classified under it, 1.5) becomes an Album (keywords still waiting in Subject › Unsorted do not). Built automatically | A Collection gives context (title, summary, narrative, cover, one Primary Facet); its **Stories** carry the narratives, each with its own write-up, cover and Facets (1.5). Only photos in published Stories are delivered | An article about a place, a thing or an activity, heavily written and illustrated, drawing on any Albums, Collections, Stories, places and single photos |
| Made in | Facets (keywording) | Facets (Collections module) | Written outside Facets (by the owner or a writer), stored in Facets with its Feature Story and delivered by Facets (1.5) |
| Writing needed | None; the node's description becomes the Album introduction | Light: summaries, narrative, Story write-ups | Heavy |
| Site pages | One page per Album, nested as the tree is (listing its photos and its Stories) | One page per Collection and one per Story, plus the **Atlas** | One page per Feature |
| Links | To the Collections and Stories that use the keyword | To its Albums and Places | To anything, by ID |

**Words (1.5).** A **Collection** (called a Series up to 1.4) gives context: a trip, a place, an event, a listing. Inside it, **Stories** (called Parts up to 1.4) tell narratives, nested up to three levels (Collection › Story › Story › Story). **Every Story has its own identity**: name, permanent id, slug and address, Primary and Secondary Facets from any Facet, keywords, summary, write-up, cover, key photos and publish status. A Story takes only its *position* from its parent; it is classified on its own terms. A **Feature Story** is a Story whose text is a long-form article (the Feature Standard). The data files keep their 1.4 names: a Collection is an entry of `series.json`, its Stories are its `parts`.

**The Atlas is a view, not a content type.** It shows Collections on a map: one marker per published Story that has a position (its cover's, else the centre of its photos), with the Story's cover, title, short label and count, and the Collection marker (its anchor) as before. Individual photos can show as a second layer. A Collection or Story with no public position still has its page; it is just not on the map. Sites without a map lose nothing.

### 2.2 Supporting objects

| Object | What it is | Site use |
|---|---|---|
| **Photo** | One published image, identified by its Photo ID | Photo page; member of Albums, Stories, Features |
| **Facet tree** | A classification tree. Facets ships six: Subject, Activity, Event, People, Theme, Place. Owners may rename, extend or hide trees; a site reads whatever trees the export lists | Album hierarchy |
| **Node** | One entry in a tree (for example Subject › Living things › Plants › Cocoa), with label, aliases, short code, description, cover photo and cross-references | Album page |
| **Place** | A node in the Place tree: a named place of interest (Maracas Bay) | Album; Feature subject; Atlas labels |
| **Location** | The geographic tree (Country › Island or Region › Area › Locality › Site) and coordinates. Separate from Place. Optional | Atlas, "where" facts |
| **Shoot** | The outing a photo came from (code `ASHW`). Provenance only | May be shown as a fact; not a content type |

Sets and working groups in Facets are working tools. They never appear on a site.

---

## 3. Identifiers and addresses

| Identifier | Pattern | Example | Rule |
|---|---|---|---|
| Photo ID | Shoot code (4 capitals or digits) + `-` + 5 or more digits | `ASHW-00001` | Never changes, never reused. The only public name of a photo |
| Collection ID | `SER-` + 6 digits | `SER-000014` | Never changes, never reused (the stored prefix stays `SER-`) |
| Collection label | `COL-` + number + `: ` + short name (≤ 30 characters, unique) | `COL-14: Cocoa` | Short name can change. 1.4 deliveries said `SER-14: Cocoa` |
| Collection slug | lower-case words from the title | `cocoa-estates-of-the-northern-range` | Frozen at first publication; earlier slugs kept |
| Story id | `p` + its number within the Collection | `p7` | Never changes, never reused within the Collection |
| Story slug | lower-case words from the Story's name, unique among its siblings | `drying-the-beans` | Follows the name until the Story is first live, then frozen; earlier slugs kept |
| Node ID | tree prefix + `-` + 4 or more digits | `subj-0142`, `act-0077`, `evt-`, `ppl-`, `thm-`, `plc-`, `loc-` | Never changes, never reused |
| Node slug | lower-case label | `cocoa` | Album path is the chain of slugs |
| Feature slug | chosen by the author | `pepper-in-moruga` | Folder name in the site repository |
| Publish ID | `P-` + 4 digits, per site | `P-0007` | One per publish or rollback. Facets takes the next number after the site's latest (read from the site's ledger), so rollbacks never cause a clash |
| Raw key | camera file name | `20130115-GZ3A7589` | **Never leaves the owner's computer** |

Recommended public addresses (a site may choose others, but must keep them stable):

| Page | Address |
|---|---|
| Photo | `/photo/ASHW-00001/` |
| Collection | `/collections/<collection slug>/` (1.5; was `/series/<slug>/`, which now redirects) |
| Story | `/collections/<collection slug>/<story slug>/<story slug>/` (its `path`, 1.5) |
| Album | `/albums/<tree slug>/<node slug>/<node slug>/` |
| Feature | `/features/<feature slug>/` |
| Atlas | `/atlas/` (optional `?series=SER-000014&part=p7`) |

---

## 4. Privacy rules (both sides enforce them)

- **Domains:** every node and every keyword assignment is Public, Private or Internal. Only Public may be published. Private = never anywhere (names, homes, exact private positions). Internal = provisional or machine tags, never published until promoted.
- **Privacy on objects:** a photo or Collection set to Private or Internal is never published. **A Private Collection is absent as a whole**: no ID, title, membership or link. A photo inside it may still be published on its own merits, with nothing about that Collection.
- **People flag** on a photo: People-tree names on it are published only if both the node and the assignment are Public.
- **Private-place flag** on a photo: forces its position hidden and drops its Place and Location below the region level.
- **Position accuracy is a site setting** (1.2). Each site chooses how accurate published positions are: `decimals` **6 = full accuracy** (as recorded by the camera's GPS or placed in Facets), **3** (about 100 m) or **2** (about 1 km). The owner takes responsibility for private positions in Facets and before; a site that publishes full accuracy (Fotografia does) is expected to. The manifest states the setting (`position.decimals`) and the site refuses anything finer.
- **Position per photo:** each photo has a location state and a publishing precision. The export carries the position **after precision**:

| Photo precision | Published position |
|---|---|
| `site` (default; older libraries' `exact` and `rounded` mean the same) | the photo's position at the site's accuracy |
| approximate | the photo's Location node position, if Public, at the site's accuracy; otherwise none |
| hidden | none |

  Location states `hidden`, `not_retained`, `unknown`, `missing_gps`, `not_applicable` always publish no position.
- **Elevation** is a site setting too (1.2): when the site publishes elevation, every photo with a recorded elevation and a published position carries it (metres, 1 decimal). Otherwise `null`.
- **Positions are never inside image files.** All GPS is removed from published images; the position travels only in the data (`photos.json`) and the public sidecar (section 8).
- **Raw keys, source file paths and camera serial numbers** are never in any published file, file name, image metadata or text field.
- **Private file:** Facets keeps a local `private.json` (Photo ID → raw key, source file, exact position) for its own records. It is **never** Story of a delivery.

---

## 5. Choosing what is published

### 5.1 The site tick

Each site defined in Facets has a tick ("Publish on: Fotografia"). It can be set on:

| On | Effect |
|---|---|
| A **Collection** | The Collection is chosen for the site. 1.5: of its photos, only those in its **published Stories** are sent |
| A **photo** | 1.4 only. From 1.5 a ticked photo is sent only when it is in a published Story of a chosen Collection; Facets warns about ticked photos that are not |
| A **Set** | Every photo currently in the Set is ticked (a one-off action, not a live link) |

There is no separate "Ready" step: the tick (on the Collection) and the Story's publish switch are the decision. Facets' status field follows publishing (`published` once live, `withdrawn` after removal).

### 5.2 What goes into a delivery

**Only Stories publish (1.5).** A photo is delivered only when it is in at least one **published Story** of a **chosen Collection**. Photos in a Collection that are in no Story ("Not in a Story") are a holding area and are never sent; Facets lists them under Warnings.

A **Story** is delivered when it is published, every Story above it is published, its own texts have no `[VERIFY`, it has a cover among its delivered photos (its own or its sub-Stories'), it has at least one deliverable photo, and (a Feature Story) its stored article passes the checks of section 9. A published Story whose parent is not published is not delivered (warning).
A **Collection** is delivered when it is chosen, Public, has a Public Primary Facet in a published tree, has at least one delivered Story, and its cover is one of the photos of its delivered Stories.
A **photo** in a delivered Story is delivered when it has a Photo ID, its own privacy is not Private or Internal, its file is present and its texts have no `[VERIFY`.
Albums are derived: every Public node that has at least one delivered photo or is the Primary or Secondary Facet of a delivered Story, with its Public ancestors.

### 5.3 Checks before sending

| Check | Result |
|---|---|
| Privacy audit (section 4) fails | **Blocks** the publish |
| Photo without a Photo ID, or its file is missing | **Blocks** that photo; listed |
| Collection without a cover, or with a cover outside its delivered Stories (1.5) | **Blocks** that Collection |
| Published Story without a cover, or whose cover cannot be delivered (1.5) | **Blocks** that Story (and the Stories below it) |
| Published Story without a Primary Facet (1.5) | Warning: it publishes but appears in no Album |
| Photos of a chosen Collection in no Story, or in no published Story (1.5) | Warning: they are not sent |
| Feature Story without an article (1.5) | Warning: its photos publish, its article page does not |
| Feature article with a problem (section 9.4) | **Blocks** that Feature Story |
| Photo without alt text, title or caption | Warning |
| Album node without a description | Warning |
| Collection whose Primary Facet node is not Public | **Blocks** that Collection |
| Text still containing `[VERIFY` (1.4; the marker writers leave on facts to check) | In a photo's title, caption or alt text: **blocks** that photo. In a Collection's title, summary or narrative: **blocks** that Collection. In a Story's name, summary or write-up (1.5): **blocks** that Story. In an Album intro: the intro is sent empty, with a warning |
| Possible duplicate (1.2): two different Photo IDs from the same camera file, the same file name, or an identical picture; or a picture already on the site under another Photo ID | Warning, with the pair shown. A photo re-exported from Lightroom with new edits or metadata keeps its Photo ID and is simply **changed**, not a duplicate |

### 5.4 Removal

Unticking a Collection or photo, making it Private, or retiring it removes it at the next publish. Facets lists what will be removed and asks for confirmation. The removal is recorded in `withdrawn.json` with a redirect (a photo to its first published Collection, else its first Album; a Collection to the Album of its Primary Facet. 1.5: addresses are `/collections/…`).

---

## 6. The delivery (one publish)

Facets writes one folder per publish and commits it to the site repository at `incoming/<Publish ID>/`:

```
incoming/P-0007/
  manifest.json        what this delivery is (always)
  photos.json          every eligible photo, complete (always)
  series.json          every eligible Series, complete (always)
  facets.json          trees and the Public nodes in use (always)
  locations.json       Public Location nodes in use (always)
  shoots.json          Shoots of eligible photos (always)
  withdrawn.json       everything removed since the site's last publish (always; may be empty)
  features.json        Feature Stories: which published photos each Feature uses, with their roles (1.2; always; may be empty)
  redirects.json       every old address and where it goes now (1.5; always; complete)
  features/<slug>/     the article of each delivered Feature Story, as stored in Facets (1.5; section 9)
  images/2000/ASHW-00001.jpg     image sizes, only for photos that are new or whose image changed,
  images/1200/ASHW-00001.jpg       and only when the site's image store is "repository";
  images/600/ASHW-00001.jpg        with "r2" the images go to the bucket instead (section 7.1)
  xmp/ASHW-00001.xmp             public-safe sidecar, only for photos that are new or changed
```

- **Data files are always complete** for the site (the full current picture), so the site can replace its data wholesale. They are small.
- **Images and sidecars are incremental**: only what the site does not already have. Facets learns what the site has by reading the site's ledger `content/published.json` (section 10) before building the delivery. If the ledger is missing, Facets sends everything.
- **Feature articles** (1.5) travel complete with every delivery in which their Feature Story is delivered; `briefs.md` never does.
- A delivery never contains `private.json`, an export report, raw files, Facets backups or anything Private.

### 6.1 `manifest.json`

```json
{
  "format": "facets-export/1",
  "standard": "1.6",
  "publishId": "P-0007",
  "previousPublishId": "P-0006",
  "site": { "key": "fotografia", "name": "Fotografia", "url": "https://fotografia.cynmark.app" },
  "app": { "name": "Facets", "version": "0.6.0" },
  "createdAt": "2026-12-10T14:32:05-04:00",
  "complete": true,
  "counts": { "photos": 412, "series": 18, "stories": 57, "nodes": 236, "locations": 41, "shoots": 22, "withdrawn": 3, "features": 2 },
  "position": { "decimals": 6, "elevation": true },
  "images": { "sizes": [2000, 1200, 600], "format": "jpeg", "sent": 37, "store": "r2", "base": "https://img.cynmark.app/fotografia", "naming": "<size>/<id>-<hash8>.jpg" },
  "imageHashes": { "ASHW-00001": "sha256:…", "…": "…" },
  "recordHashes": { "photo:ASHW-00001": "sha256:…", "series:SER-000014": "sha256:…" },
  "privacyAudit": { "passed": true, "checkedAt": "2026-12-10T14:32:04-04:00" },
  "note": "Owner's optional note for this publish"
}
```

`imageHashes` lists **every** published photo (not only those sent), so the site always knows the full image set. A hash is of the 2000 px file as written. `recordHashes` hash each record's JSON as written, so a site can tell exactly what changed.

### 6.2 `photos.json`

An array, ordered by Photo ID.

```json
{
  "id": "ASHW-00001",
  "name": "2026-02-18-ash-wednesday-ASHW-00001",
  "previousNames": [],
  "title": "Ash Wednesday, Port of Spain",
  "caption": "One or two sentences.",
  "note": "Long editorial text. Paragraphs, *italic*, **bold**.",
  "alt": "What is visible, for screen readers.",
  "rating": 4,
  "captured": "2026-02-18T09:14:22",
  "year": 2026,
  "width": 2000, "height": 1333,
  "aspect": 1.5004,
  "camera": { "body": "Canon EOS 5D Mark III", "lens": "EF24-105mm f/4L IS USM", "focal": 47, "aperture": 8, "shutter": "1/250", "iso": 200 },
  "rights": { "creator": "…", "copyright": "© 2026 …", "licence": "All rights reserved", "credit": "…" },
  "position": { "lat": 10.657432, "lon": -61.517210, "precision": "site", "elevation": 42.5 },
  "shoot": "ASHW",
  "facets": {
    "subject": ["subj-0142"],
    "activity": [],
    "event": ["evt-0009"],
    "people": [],
    "theme": [],
    "place": ["plc-0031"]
  },
  "location": "loc-0107",
  "series": [{ "id": "SER-000014", "part": 3, "parts": ["p3", "p7"], "order": 3 }],
  "features": [],
  "sortKey": "2026-02-18T09:14:22|ASHW-00001",
  "imageHash": "sha256:…"
}
```

- `facets` holds only the **chosen** nodes per tree, Public only; ancestors are implied and found in `facets.json`. Trees the owner added appear under their own key.
- `position` is `null` when no position may be published. Coordinates are already reduced (section 4).
- `series` lists the delivered Collections the photo is in (the key keeps its 1.4 name). `parts` lists every **delivered Story** of that Collection the photo is in (their `id`s; 1.5: never empty, because only photos in published Stories are delivered). `part` is kept for 1.2 sites: the `no` of the first of those Stories in tree order.
- Text fields use "Markdown-light": paragraphs separated by a blank line, `*italic*`, `**bold**`, links `[text](https://…)`. No HTML.

### 6.3 `series.json` (the Collections and their Stories)

One entry per delivered Collection. The file and its field names keep their 1.4 names (`series.json`, `parts`).

```json
{
  "id": "SER-000014",
  "label": "COL-14: Cocoa",
  "shortName": "Cocoa",
  "slug": "cocoa-estates-of-the-northern-range",
  "previousSlugs": [],
  "address": "/collections/cocoa-estates-of-the-northern-range/",
  "title": "Cocoa estates of the Northern Range",
  "summary": "About 240 characters, for cards and map pop-ups.",
  "narrative": "Long text, Markdown-light, may use # headings.",
  "primary": "plc-0031",
  "secondary": ["subj-0142"],
  "supporting": ["act-0077", "thm-0004"],
  "themeRationale": "",
  "cover": "ASHW-00004",
  "featured": ["ASHW-00004", "ASHW-00011"],
  "members": ["ASHW-00001", "ASHW-00004", "ASHW-00011"],
  "parts": [
    { "id": "p3", "parent": null, "name": "First visit", "summary": "January, in the dry season.", "writeup": "Markdown-light, may use # headings.",
      "order": 1, "depth": 1, "kind": "story", "slug": "first-visit", "previousSlugs": [], "path": ["cocoa-estates-of-the-northern-range", "first-visit"],
      "primary": "subj-0142", "secondary": ["plc-0031"], "keywords": ["plc-0031", "thm-0004"], "published": true,
      "cover": "ASHW-00004", "key": ["ASHW-00004"],
      "no": 3, "label": "First visit", "notes": "", "representative": "ASHW-00004",
      "members": ["ASHW-00001", "ASHW-00004"], "count": 3,
      "position": { "lat": 10.72, "lon": -61.29 }, "dates": { "from": "2013-01-15", "to": "2013-01-15" },
      "headline": "Cocoa in the dry season", "perspective": "general",
      "texts": { "ASHW-00004": { "title": "Pods in the shade", "caption": "Ripe pods under the immortelle trees that shade the estate." } },
      "sources": [{ "text": "Cocoa Research Centre, UWI", "url": "https://sta.uwi.edu/cru/" }],
      "updates": [{ "date": "2026-12-09", "note": "Updated December 2026: the return visit" }] },
    { "id": "p7", "parent": "p3", "name": "Drying the beans", "summary": "", "writeup": "", "order": 1, "depth": 2,
      "kind": "feature", "slug": "drying-the-beans", "previousSlugs": [], "path": ["cocoa-estates-of-the-northern-range", "first-visit", "drying-the-beans"],
      "primary": "act-0077", "secondary": [], "keywords": [], "published": true,
      "cover": "ASHW-00011", "key": ["ASHW-00004"], "roles": { "ASHW-00004": "key", "ASHW-00011": "cover" },
      "no": 7, "label": "Drying the beans", "notes": "", "representative": "ASHW-00011",
      "members": ["ASHW-00004", "ASHW-00011"], "count": 2, "position": { "lat": 10.7205, "lon": -61.2911 }, "dates": { "from": "2013-01-15", "to": "2013-01-15" } }
  ],
  "places": ["loc-0107"],
  "anchor": { "lat": 10.72, "lon": -61.29, "mode": "approximate" },
  "dates": { "from": "2013-01-15", "to": "2016-03-01", "label": "" },
  "writeup": "",
  "sources": "",
  "sortKey": "SER-000014",
  "origin": "Started on a first visit to the estates in 2013."
}
```

- `members` is the editorial order (capture time or manual, as set in Facets) of the Collection's **delivered** photos: those in its delivered Stories (1.5). Photos in no Story are never listed.
- `cover` (required, 1.5) is a delivered photo of one of the Collection's Stories. `address` (1.5) is its page.
- **Stories (1.5; the Part tree of 1.3).** A Collection has Stories up to three levels deep (Collection › Story › Story › Story). `parts` lists the **delivered** Stories depth first, siblings in order. **There is no `p0` entry any more**: photos in no Story are not delivered (a 1.4 site simply shows no "no part" group).
  - `id` is `p<no>`, stable within the Collection (never reused); `parent` is the parent Story's `id` or `null`; `depth` 1–3; `order` the place among its siblings (1 = first).
  - **Identity (1.5).** `slug` (the Story's own, unique among its siblings), `previousSlugs` (earlier slugs, for redirects), `path` (slugs from the Collection down: the Story's address is `/collections/` + `path` joined by `/` + `/`), `kind` (`story` or `feature`; 1.4's `part` still means an ordinary Story), `published` (always `true` in a delivery: only published Stories are sent).
  - **Classification (1.5).** Every Story is classified **on its own terms**, not by its parent: `primary` (a Facet node id from any Facet; `null` when it has none: then it is in no Album), `secondary` (up to two node ids), `keywords` (its supporting keywords, including the Secondary ones). Nothing is inherited from the Collection or the Story above.
  - `name`, `summary` (one or two sentences), `writeup` (Markdown-light).
  - `members` lists the Story's **own** delivered photos in the Story's order (not its sub-Stories'); `count` includes its sub-Stories' photos, each once. A photo can be in several Stories (section 6.2).
  - `cover` (required, 1.5) is the Story's cover, one of its own or its sub-Stories' delivered photos; `representative` (1.3) is the same photo. `key` lists its key photos.
  - **Roles (1.5, Feature Stories only).** `roles` gives each photo of the Feature Story its role in that Story only: `cover` (one; the Story's cover), `key` or `supporting`. The same photo can have another role, or none, in other Stories.
  - `position` (1.5) is the cover's published position, else the centre of the Story's photos that have one, else `null`. It is no longer the Collection anchor. **1.6:** when the owner has set the Story's own map position, that position is used (rounded to the site's accuracy).
  - **The Story's own words (1.6, the Living Story Tree).** A Story is told for a **Perspective** (a reader); in Facets 0.10 there is one, `"general"`, given in `perspective`. Its `summary` and `writeup` are that Perspective's summary and narrative (same field names). `headline` (may be empty) is a line written for the reader; when empty the site shows the Story's `name`.
  - **`texts` (1.6)** holds the Story's **own title and caption for some of its photos**, by Photo ID, only for photos that have one. **Display rule:** on the Story's page, in its Atlas pop-ups and in its Feature, show the Story's `texts` for a photo when present, else the photo's own `title` and `caption` (`photos.json`). Everywhere else (photo page, Albums, search) show the photo's own text.
  - `sources` (1.6): `[{ "text", "url" }]` for the Story, shown at the end of its page.
  - `updates` (1.6): the Story's public update notes (from its milestones), newest first, `{ "date": "YYYY-MM-DD", "note": "…" }`. Show them on the Story page ("Updated March 2027: the return visit").
  - **Never delivered (1.6):** the Story's intention, needs, stage, the author's points and pins, and milestones' private notes. They are working notes in Facets.
  - **Seed Stories (1.6)** (an idea with nothing to show yet) never publish.
  - Kept for 1.2 sites: `no` (the Story's number), `label` (= `name`) and `notes` (always empty: Story notes are private and never published).
- **Atlas markers**: one per Story entry with a `position`, and the Collection's `anchor` as before.
- `anchor` is `null` when the anchor is hidden or absent.
- `origin` (1.6): why the Collection was started (may be empty). Its `summary` and `narrative` are its **Scope**: what it covers now. Coverage, wanted Stories and stage stay in Facets.

### 6.4 `facets.json`

```json
{
  "trees": [
    { "key": "subject", "name": "Subject", "question": "What is shown?", "icon": "leaf", "levels": ["Group", "Subgroup", "Family", "Species"], "order": 1 }
  ],
  "nodes": [
    { "id": "subj-0142", "tree": "subject", "parent": "subj-0040", "label": "Cocoa", "slug": "cocoa",
      "path": ["subj-0003", "subj-0040", "subj-0142"], "aliases": ["Theobroma cacao"], "shortCode": "",
      "description": "Album introduction, Markdown-light.", "cover": "ASHW-00004", "order": 12,
      "crossRefs": ["act-0077"], "photoCount": 23, "seriesCount": 2,
      "stories": [{ "collection": "SER-000014", "story": "p3", "role": "primary" }], "storyCount": 3 }
  ]
}
```

Only Public nodes that are used (by a delivered photo, Collection or Story) and their Public ancestors. A cross-reference to a node that is not published is left out.

**Albums gain Stories (1.5).** `stories` lists the delivered Stories whose Primary (`role: "primary"`) or Secondary (`role: "secondary"`) Facet is this node, so an Album page can show the narratives classified under it, from any Collection. `storyCount` counts them with those of the sub-Albums, like `photoCount`. This is how cross-Facet discovery reaches the site: every Carnival, every heritage site, every bird Story, whatever Collection it sits in.

### 6.5 `locations.json`

Same shape as a node, tree `location`, with `position` (after the site's precision) and `level` (Country, Island or Region, Area, Locality, Site). Private Location nodes are left out together with their descendants.

### 6.6 `shoots.json`

`[{ "code": "ASHW", "name": "Ash Wednesday 2026", "slug": "ash-wednesday-2026", "dates": { "from": "2026-02-18", "to": "2026-02-18" }, "photoCount": 31 }]`. Shoots set to Private publish only their code.

### 6.7 `withdrawn.json`

```json
[
  { "type": "photo", "id": "ASHW-00017", "names": ["2026-02-18-ash-wednesday-ASHW-00017"], "redirect": "/collections/cocoa-estates-of-the-northern-range/" },
  { "type": "series", "id": "SER-000009", "slugs": ["old-slug"], "redirect": "/albums/subject/living-things/plants/" }
]
```

Also lists renames: a Collection whose slug changed appears with `"type": "slug"` and its old and new address (1.5: `/collections/…`). The complete list of redirects is `redirects.json` (section 6.9).

**Merged keywords (1.3).** When the owner merges one keyword into another in Facets after the site's last publish, the delivery lists it so the old Album address can redirect: `{ "type": "node", "id": "subj-0142", "into": "subj-0098" }`. The site looks up the old node's address in its previous `facets.json` and redirects it to the Album of `into`. A 1.2 site ignores this entry.

### 6.8 `features.json` (added in 1.2; Feature Stories in 1.5)

A **Feature Story** (1.5) is a Story of a Collection marked as long-form. Its photos are the Story's (with its sub-Stories'); photos from other Collections are added to its Collection in Facets, so all of them are delivered with it. Its article is written outside Facets, stored in Facets and delivered in `features/<slug>/` (section 9).

```json
[
  { "slug": "drying-the-beans", "title": "Drying the beans", "summary": "One or two sentences.",
    "photos": ["ASHW-00004", "ASHW-00011"], "series": "SER-000014", "part": "p7",
    "key": ["ASHW-00004"], "roles": { "ASHW-00004": "key", "ASHW-00011": "cover" },
    "published": true, "package": true }
]
```

- One entry per **delivered** Feature Story. `slug` is the Feature's slug (and its folder `features/<slug>/`); `series` and `part` say which Collection and Story it is (`part` is the Story `id` of 6.3).
- `photos` lists its delivered photos, in the Story's order. Each photo in `photos.json` also carries `"features": ["drying-the-beans"]` (empty array when none).
- `key` and `roles` (1.5): the photos' roles in this Feature Story only (`cover`, `key`, `supporting`). They show and count nowhere else.
- `published` (1.5) is `true` (only published Feature Stories are delivered). `package` (1.5) is `true` when the article is in the delivery.
- 1.4 entries could be plain **Feature tags** (no `series`). From 1.5 Facets no longer produces them: its tags were turned into Feature Stories. A site should still accept an entry without `series`.

### 6.9 `redirects.json` (added in 1.5)

```json
[
  { "from": "/series/cocoa-estates-of-the-northern-range/", "to": "/collections/cocoa-estates-of-the-northern-range/" },
  { "from": "/collections/cocoa-estates-of-the-northern-range/first-trip/", "to": "/collections/cocoa-estates-of-the-northern-range/first-visit/" }
]
```

Complete in every delivery (not only what changed): the 1.4 address `/series/<slug>/` of every delivered Collection (and of its earlier slugs), earlier Collection slugs under `/collections/`, and earlier Story slugs. The site makes a permanent redirect for each, so search engines and old links keep working. `withdrawn.json` still lists what was removed and keyword merges.

---

## 7. Images

| Item | Rule |
|---|---|
| Source | The JPEG Facets imported (Lightroom's export) |
| Sizes | Long edge 2000, 1200 and 600 px by default; set per site. Never enlarged |
| File names | `images/<size>/<Photo ID>.jpg` |
| Colour | sRGB |
| Quality | JPEG quality 82 (mozjpeg), progressive |
| Orientation | Applied to the pixels (no rotation tag left) |
| Metadata kept | Copyright, creator, title, Photo ID (`dc:identifier`); camera details (1.2): camera body, lens, focal length, aperture, shutter speed, ISO, capture date and time |
| Metadata removed | **All GPS** (position and elevation; they travel in the data and sidecar only), camera and lens serial numbers, owner name fields other than creator, original file name, raw key, Lightroom history, thumbnails |
| Hash | sha256 of the 2000 px file as written |

A site may make further sizes or formats (WebP, AVIF) from the 2000 px file.

### 7.1 Image store (added in 1.1)

Set per site in Facets › Settings › Sites. Recorded in `manifest.json` › `images.store`.

| | `"repository"` (1.0 behaviour) | `"r2"` (recommended; Fotografia uses it) |
|---|---|---|
| Where images go | In the delivery, `incoming/<Publish ID>/images/<size>/<Photo ID>.jpg`, then the site's `public/images/` | Uploaded by Facets to a Cloudflare R2 bucket (S3-compatible) **before** the delivery is committed |
| File names | `<size>/<Photo ID>.jpg` | `<site folder>/<size>/<Photo ID>-<hash8>.jpg`, where `hash8` is the first 8 hex characters of `imageHash` (after `sha256:`). A changed image gets a new name; old files stay |
| Address on the site | `/images/<size>/<Photo ID>.jpg` | `images.base` + `/<size>/<Photo ID>-<hash8>.jpg`, for example `https://img.cynmark.app/fotografia/1200/ASHW-00001-3f9a1c2e.jpg` |
| Upload settings | | `Content-Type: image/jpeg`; `Cache-Control: public, max-age=31536000, immutable`. Skip a file that already exists with that name |
| Repository growth | Every image ever sent stays in Git history | None: the repository holds data and sidecars only |
| Rollback | Restores images from the tag | Restores data only; the images of every earlier publish still exist |
| Removal | The site deletes the files of withdrawn photos | Files stay (rollback needs them). Facets offers **Remove images now** for a photo that must disappear at once, which deletes its files from the bucket |
| Keys | GitHub key only | GitHub key, plus an R2 key limited to the one bucket (Object Read and Write), stored encrypted on the owner's computer, never in a repository or export |

Order of work with `"r2"`: upload every missing image, check each one is reachable at its public address, **then** commit the delivery. If an upload fails, nothing is committed and the publish is marked failed.

---

## 8. Sidecar files (`xmp/<Photo ID>.xmp`)

A public-safe XMP file per photo so other tools and other sites can read the description without the JSON. It is a **copy for portability; `photos.json` is authoritative**.

| XMP tag | Content |
|---|---|
| `dc:identifier` | Photo ID |
| `dc:title`, `photoshop:Headline` | Title |
| `dc:description` | Caption |
| `xmpDM:logComment` | Note |
| `Iptc4xmpCore:AltTextAccessibility` | Alt text |
| `xmp:Rating` | Rating |
| `dc:creator`, `dc:rights`, `xmpRights:UsageTerms`, `photoshop:Credit` | Rights |
| `dc:subject` | Public leaf labels |
| `lr:hierarchicalSubject` | Public paths, tree name first, `|` separated: `Subject|Living things|Plants|Cocoa` |
| `exif:GPSLatitude`, `exif:GPSLongitude` | The **published** position (at the site's accuracy, section 4); absent if none |
| `exif:GPSAltitude`, `exif:GPSAltitudeRef` | The published elevation (1.2); absent if none |
| `tiff:Model`, `aux:Lens`, `exif:FocalLength`, `exif:FNumber`, `exif:ExposureTime`, `exif:ISOSpeedRatings`, `exif:DateTimeOriginal` | Camera details (1.2), as in `photos.json` › `camera` and `captured` |

Different from the sidecar File › Write Sidecar Files writes beside the original JPEGs on the owner's computer: that one is for the owner's own tools and carries the exact position.

---

## 9. Features (written outside Facets, delivered by Facets)

The full statement of a Feature (its package, embeds, illustrations, media and checks) is the **Feature Standard** (1.2). This section says how Features reach a site.

### 9.1 Where they live

1.5: a Feature's article is a **Feature package** written outside Facets (normally by a writer answering an editorial request), **stored in Facets** with its Feature Story and **delivered by Facets** with every publish that delivers that Story:

```
incoming/P-0007/features/<feature slug>/
  index.md            text with front matter
  illustrations/      diagrams, drawings, maps, charts (SVG, WebP, PNG)
  data/               optional data files for charts and plates
  media/media.json    video and audio references
```

The site copies the folder to its own `features/<slug>/` when it processes the delivery (replacing the previous version). Nobody copies Feature folders into the site repository by hand any more; a 1.4 site that still keeps hand-made Features in `features/` keeps them, and a delivered package of the same slug replaces it. `briefs.md` is never delivered.

### 9.2 Front matter

```yaml
---
title: Pepper in Moruga
summary: About 240 characters for cards.
cover: ASHW-00004            # a Photo ID: the Feature Story's Cover
date: 2026-12-10
status: published            # draft = built only in local preview
topics:                      # what it is about (any of these)
  series: [SER-000014]
  nodes: [subj-0142, plc-0031, act-0077]
  photos: [ASHW-00011]
  area: { lat: 10.1, lon: -61.3, radiusKm: 15 }   # optional: everything published in this area
sources:
  - "Author, title, year"
---
```

### 9.3 Embedding content in the text

| Write | Shows |
|---|---|
| `{{photo ASHW-00004}}` | One photo, linked to its page, caption from Facets |
| `{{photo ASHW-00004 "Own caption"}}` | Same, with a caption written for the Feature |
| `{{photos ASHW-00001 ASHW-00004 ASHW-00011}}` | A row of photos |
| `{{series SER-000014}}` | A Collection card (cover, title, summary, link) |
| `{{album subj-0142}}` | An Album card, or `{{album subj-0142 grid=8}}` for its first 8 photos by rating |
| `{{map series=SER-000014}}`, `{{map nodes=plc-0031}}`, `{{map area}}` | A small map of those items |
| `{{illustration pepper-cross-section.svg "Caption"}}` | A file from `illustrations/`, labelled as an illustration |

The Feature Standard adds wide and full photos, galleries, comparisons, diagrams, charts, figures, video, audio, asides and quotes.

### 9.4 Rules

- Every photo a Feature embeds is a member of its Feature Story (Facets checks this when the article comes in, and turns any camera file name into its Photo ID). Photographs, sourced material and illustrations stay distinguishable on the page (illustrations are labelled).
- Facets does not deliver an article with a problem: `index.md` missing or without a title, a photo not in the Feature Story or without a Photo ID, a file or media key referred to but missing, or a `[VERIFY` marker or `{{brief …}}` placeholder left in the text. That Feature Story is Blocked until it is fixed.
- A reference to something not published (or later withdrawn) does not break the build: it is left out of the page and listed in the build report. A Feature with a missing cover uses its first available photo.
- Albums, Collections, Stories and photo pages list the Features that reference them ("Read more").

## 10. Delivery to the site repository

### 10.1 What the owner sets up once (per site, in Facets › Settings › Sites)

| Setting | Example |
|---|---|
| Site key and name | `fotografia`, Fotografia |
| Site address | `https://fotografia.cynmark.app` |
| Repository and branch | `SCMWJTT/photo`, `main` |
| Access key | A GitHub fine-grained personal access token for **that repository only**, with Contents: read and write, Actions: read and write, Metadata: read. Stored encrypted by Windows on the owner's computer, never in the library or exports |
| Position accuracy | `6` (full), `3` (about 100 m) or `2` (about 1 km). Fotografia: 6 |
| Publish elevation | yes or no. Fotografia: yes |
| Image sizes | A preset (Standard 2000/1200/600, Large 3000/1600/800) or custom long edges, plus JPEG quality (default 82) |
| Image store | `r2` (bucket, site folder, public address, R2 key) or `repository` (section 7.1) |
| Trees to publish | all Facet trees, or a chosen list |
| Removals | ask before removing (default) |

### 10.2 What Facets does when the owner presses Publish

1. Reads the site's ledger `content/published.json` and its latest publish from the repository.
2. Works out the eligible content (section 5.2) and the differences: new, changed, removed.
3. Runs the checks (section 5.3). Shows a summary: "37 new photos, 2 changed, 1 Collection new, 3 removed; 4 warnings". Blocking problems stop here, listed in plain words.
4. On confirmation, builds the delivery (section 6) in a local folder (kept: the last 10 deliveries per site). With image store `r2`, uploads the missing images to the bucket and checks them (section 7.1) before going on.
5. Sends it as **one commit** to the branch, adding only `incoming/<Publish ID>/` (Git Data API: blobs, tree, commit, branch update; the tree is built in parts with the manifest in the last part). A delivery still **waiting** in `incoming/` (the site has not processed it yet) is removed in the same commit: the new delivery supersedes it, because its data files are complete and its sidecars and images are worked out against the ledger. Its Publish ID is the next after the site's latest, any waiting delivery and Facets' own history.
6. Watches the site's processing run and reports the result: "Live: P-0007, 37 new photos…", with a link to the site and the processing report. If the site refuses the delivery, Facets shows the site's reason and marks the publish failed; nothing is marked published.
7. Records the publish in its history (Publish ID, time, counts, result, the site's commit) and marks photos and Collections published.

**Fallback:** "Save to folder" writes the same delivery into any folder (for example the site repository's local `incoming\` folder) for the owner to push with GitHub Desktop. The site treats it the same way.

### 10.3 What the receiving site does with `incoming/`

Recommended job names: `.github/workflows/receive.yml` and `.github/workflows/rollback.yml` (Facets' connection test looks for them). Both run in one queue so they never overlap.

1. Runs on any push that adds files under `incoming/`.
2. Waits until the delivery's `manifest.json` is present (it is written last).
3. Refuses a delivery (and reports why) if: the format is unknown; `private.json` or any raw-key pattern is present; a coordinate has more decimals than allowed; anything Private or Internal appears; an image is missing for a new photo (with store `r2`: not reachable at its public address); `previousPublishId` does not match the site's latest publish (a stale delivery).
4. Replaces its data with the delivery's data files; adds and replaces sidecars; replaces each delivered Feature folder (1.5); keeps the redirects of `redirects.json` (1.5); with store `repository`, also adds and replaces images and deletes images of withdrawn photos; adds redirects.
5. Writes the ledger `content/published.json`:

```json
{
  "site": "fotografia",
  "latest": "P-0007",
  "publishedAt": "2026-12-10T14:41:12-04:00",
  "images": { "ASHW-00001": "sha256:…" },
  "records": { "photo:ASHW-00001": "sha256:…" },
  "history": [ { "id": "P-0007", "at": "…", "commit": "…", "photos": 412, "series": 18, "added": 37, "changed": 2, "removed": 3, "rollbackOf": null } ]
}
```

6. Removes the processed `incoming/<Publish ID>/` folder, commits the result in **one commit** with the message `Publish P-0007: 37 new, 2 changed, 3 removed`, and **tags** it `publish-P-0007`.
7. The host then rebuilds the site from that commit.

Processing the same delivery twice changes nothing.

---

## 11. Undoing a publish (rollback)

| Situation | What to do | Effect |
|---|---|---|
| The live site looks wrong right after a publish and needs to go back **now** | Cloudflare › Workers & Pages › the project › Deployments › an earlier deployment › **Rollback** | Instant. Temporary: the next build replaces it |
| Return the site's content to an earlier publish **properly** | Facets › Publish › History › **Roll the site back to P-0006** (or GitHub › Actions › "Roll back" › Run workflow, enter `P-0006`) | The site's rollback workflow restores `content/` and the sidecars (and, with store `repository`, the images) exactly as they were at tag `publish-P-0006`, commits `Rollback to P-0006 (undoes P-0007)`, tags it `publish-P-0008` with `rollbackOf: "P-0007"` in the ledger, and the site rebuilds |
| A code or design change broke the build | Nothing: a failed build never replaces the live site. Fix the code, or revert that commit in GitHub Desktop (History › right-click › Revert changes in commit) | The live site stays on the last good build |

After a rollback, Facets reads the ledger at the next Publish and sees the site's real state: anything the rollback removed shows as "new" or "changed" again, so nothing is lost on the Facets side.

Features delivered by Facets (1.5) are restored with the content like everything else in the delivery. Features still kept by hand in the repository are covered by ordinary Git history and by the code rollback above.

---

## 12. Setting up a new site to this standard (for anyone)

1. A repository with the receiving workflow (section 10.3), the rollback workflow (section 11) and a static site generator that reads `content/` and `features/`. Fotografia is the reference implementation.
2. A host that builds from the repository on each push (Cloudflare Pages is the reference).
3. In Facets: Settings › Sites › Add site, with the settings in section 10.1, then **Test connection**.
4. Tick Collections for the site, publish their Stories, press Publish.

---

## 13. Change log

| Version | Date | Change |
|---|---|---|
| 1.6 | 9 Dec 2026 | Facets 0.10, the Living Story Tree: Stories gain `headline`, `perspective` (`general`), `texts` (the Story's own titles and captions for its photos, by Photo ID, with the display rule: Story text in the Story's context, else the photo's own), `sources`, `updates` (public milestone notes) and use their own `position` when set; Seed Stories never publish; Collections gain `origin` (summary and narrative are its Scope). Intention, needs, stage, points, pins and private milestone notes are never delivered. A 1.5 site keeps working |
| 1.5 | 7 Dec 2026 | Facets 0.9: **Series → Collections, Parts → Stories** (words only; file and field names stay). **Only photos in published Stories are delivered**; no `p0` entry. Story entries gain `slug`, `previousSlugs`, `path`, `secondary`, `keywords`, `published`, `cover` (required), `kind` `story`/`feature` (1.4's `part` still accepted) and, for Feature Stories, `roles`; Story `position` is its cover's or the centre of its photos. Collections: `label` `COL-14: …`, `address`, `cover` must be delivered. Addresses `/collections/<slug>/<story>/…` with `redirects.json` (complete; from `/series/…` and earlier slugs). `facets.json` nodes gain `stories` and `storyCount`. `features.json` entries are Feature Stories with `roles`, `published`, `package`, `summary`; Feature articles delivered in `features/<slug>/`. Manifest counts gain `stories`. Checks: Collection and Story covers required (Blocked), Story without a Primary Facet and photos not in a Story are Warnings, a Feature article with problems is Blocked. A 1.4 site keeps working |
| 1.4 | 6 Dec 2026 | Feature Parts: `series.json` › `parts[]` gains `kind` (`part` or `feature`), `slug` (Feature Parts only) and `key` (key photos); `features.json` entries may carry `series`, `part` and `key`. Text containing `[VERIFY` is never sent: a photo's title, caption or alt text blocks that photo; a Series or Part text blocks the Series; an Album intro is sent empty with a warning. All additive: 1.3 sites keep working |
| 1.3 | 6 Dec 2026 | Series Part tree (`parts[]` gains `id`, `parent`, `name`, `summary`, `writeup`, `order`, `depth`, `primary`; Part `members` are its own photos, `count` includes sub-parts; photos in no Part come first as entry `p0`; Part notes are never published); `photos.json` › `series[]` gains `parts`; `withdrawn.json` gains `"type": "node"` for merged keywords; Subject › Unsorted (keywords waiting to be sorted) is never published as an Album. All additive: 1.2 sites keep working |
| 1.2 | 3 Dec 2026 | Position accuracy and elevation become site settings (full accuracy allowed; never inside image files); per-photo precision `site` / `approximate` / `hidden`; manifest `position`; camera details kept in images and added to sidecars; Feature tags (`features.json`, `photos.json` › `features`); duplicate check |
| 1.1 | 3 Dec 2026 | Added the image store choice (section 7.1): images in a Cloudflare R2 bucket with versioned file names, uploaded by Facets; repository mode unchanged. New manifest fields `images.store`, `images.base`, `images.naming`; new setting in 10.1 |
| 1.0 | 3 Dec 2026 | First version: three content types (Albums, Series, Features), the site tick, delivery by commit to `incoming/`, image sizes and public sidecars made by Facets, the ledger, rollback |
