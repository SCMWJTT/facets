# Facets Feature Standard

**Version 1.2, 7 December 2026.** Version 1.1 made a Feature a Part of a Series, with key photos. **Version 1.2 (Facets 0.9) uses the new words: a Feature is a Feature Story of a Collection. Its photos have roles (Cover, Key, Supporting) in that Story only; the package comes back in the editorial response and Facets stores it and publishes it with the Story (section 7); authors never copy it into a site by hand; every embedded photo must be a member of the Feature Story.** Note for Facets 0.10 (no change to the package): a Feature Story's summary and narrative are its *General* Perspective texts (Editorial Exchange Standard 1.3), and pinned photos guide the article like key photos. © Cynmark Systems Limited.

This file belongs in two repositories, `SCMWJTT/photo` and `SCMWJTT/facets`, with the same text in both. It defines a **Feature**: the long, heavily written and illustrated article type of the Web Content Standard (1.5, section 9, which points here). Section 9's front matter and embed tags stay valid; this file is the fuller statement.

A Feature can be written by the owner, by a person, or by an AI writer answering a `story` or `collection` request under the **Editorial Exchange Standard** (1.2). In every case the result is the same **Feature package**.

---

## 1. Principles

1. **A Feature is files.** Text, illustrations, data and media references sit in one folder. Facets stores the folder with its Feature Story and delivers it; the site builds the page from it. Facets never edits a Feature's text (it only turns photo refs into Photo IDs, section 7).
2. **Photographs come from Facets, by ID.** A Feature never contains a copy of a published photograph. It refers to photos by Photo ID, and the site shows them from the image store with their Facets captions or a caption written for the Feature.
3. **Every visual is labelled for what it is:** photograph, illustration, diagram, map, chart or video. Material made with AI is labelled as such.
4. **Every fact is sourced or marked.** Sources are numbered and listed. `[VERIFY: …]` markers stop a Feature from being published (status cannot be `published` while one remains).
5. **Nothing breaks.** A reference to something not published is left out of the page and listed in the build report.

---

## 2. The Feature package

```
features/<slug>/
  index.md                 the article: front matter + text (always)
  illustrations/           SVG diagrams, maps, drawings; PNG or WebP where SVG is not possible
  data/                    CSV or JSON behind charts and interactive plates
  media/                   media.json: video and audio references (the files themselves are not here)
  briefs.md                requests for visuals still to be made (optional, never published)
  sources.md               full source list if too long for the front matter (optional)
```

- **Slug:** lower-case words joined by hyphens, the same as the Feature Story's slug in Facets. It is frozen once published.
- **Where it is made:** an AI writer returns the package inside its editorial response (`ER-0012/response/feature/<slug>/`), one folder per Feature Story asked for. On import Facets **stores it in its library** (`<library>/features/<slug>/`, keeping the previous version as `<slug>.prev/`) and links it to the Feature Story; a package made another way is stored with **Replace from a folder** on the Feature Story. Facets **publishes it with the delivery** (Web Content Standard 1.5, section 9). Nobody copies it into a site repository by hand.
- **Size:** illustrations are each kept under 500 KB, and the whole package (excluding media) under 5 MB.

## 3. `index.md`

### 3.1 Front matter

```yaml
---
title: Wetlands of Trinidad
subtitle: Mangrove, marsh and mudflat, and the birds that depend on them
summary: About 240 characters, for cards and link previews.
cover: TOBP-00031             # the Feature Story's Cover photo (a Photo ID), or illustrations/<file>
date: 2026-12-10
updated: 2026-12-10
status: draft                 # draft | review | published
author: Wilmark
writer: { kind: ai, name: Claude, request: ER-0015 }   # omit when the owner wrote it
readingTime: 12               # minutes; the site works it out if omitted
topics:
  series: [SER-000009]          # the Collection (the key keeps its 1.1 name)
  nodes: [plc-0012, subj-0010]
  photos: [TOBP-00031]
  area: { lat: 10.6, lon: -61.4, radiusKm: 25 }
sections: true                # show a contents list built from ## headings
sources:
  - id: s1
    text: "BirdLife International, Caroni Swamp IBA factsheet"
    url: https://datazone.birdlife.org/…
    accessed: 2026-12-06
---
```

| Field | Required | Notes |
|---|---|---|
| `title`, `summary`, `cover`, `date`, `status` | Yes | As in the Web Content Standard 9.2. `review` behaves like `draft` but is listed on the site's private preview |
| `subtitle`, `updated`, `author`, `writer`, `readingTime`, `sections` | No | |
| `topics` | Yes, at least one entry | Decides where "Read more" links to this Feature appear |
| `sources` | Yes if any fact is sourced | Numbered by `id`. Long lists may go in `sources.md` instead, with the same format |

### 3.2 Structure of the text

| Element | Rule |
|---|---|
| **Lead** | The first paragraph, 40–80 words: what the Feature is about and why it matters. No heading above it |
| **Sections** | `##` headings, 3–8 of them; `###` for sub-sections. No deeper levels |
| **Length** | 1,200–3,000 words by default; a request's `length` overrides it |
| **Visual rhythm** | A photo, illustration or plate roughly every 250–400 words. No two full-width visuals in a row without text between them |
| **Close** | A short final section that sums up or points onward (to a Collection, an Album or another Feature) |
| **Citations** | `[^s1]` after the sentence. The site turns these into numbered notes linked to the source list |
| **Language** | Plain, as in the house style of the Editorial Exchange Standard (section 6) |

---

## 4. Embeds

The tags of Web Content Standard 9.3 remain:

| Write | Shows |
|---|---|
| `{{photo ID}}` / `{{photo ID "Own caption"}}` | One photo |
| `{{photos ID ID ID}}` | A row of photos |
| `{{series SER-000014}}` | A Collection card |
| `{{album subj-0142}}` / `{{album subj-0142 grid=8}}` | An Album card or grid |
| `{{map series=…}}`, `{{map nodes=…}}`, `{{map area}}` | A small map of published items |
| `{{illustration file.svg "Caption"}}` | A file from `illustrations/`, labelled as an illustration |

This standard adds the following. They are **new in 1.0 and will be built with the Features stage of the site**. Until then the site lists them in the build report and shows nothing in their place.

| Write | Shows | Notes |
|---|---|---|
| `{{photo ID wide}}` / `{{photo ID full}}` | A photo wider than the text column, or edge to edge | Sizes: `inline` (default), `wide`, `full` |
| `{{gallery ID ID ID … "Caption"}}` | A small grid of 3–9 photos with one shared caption, opening in the viewer | |
| `{{compare ID ID "Caption"}}` | Two photos side by side for comparison (for example Snowy Egret vs Cattle Egret) | |
| `{{diagram file.svg "Caption"}}` | An explanatory diagram, labelled *Diagram* | SVG preferred (section 5) |
| `{{chart data/file.csv type=bar x=year y=count "Caption"}}` | A chart drawn from a data file, labelled *Chart*, with its source | Types: `bar`, `line`, `scatter`. Data stays readable as a table for screen readers |
| `{{figure illustrations/file.webp "Caption" credit="…"}}` | A drawing, painting, scan or other image that is not a Facets photograph | Labelled *Illustration*; an AI-made image is labelled *AI-generated illustration* |
| `{{video key "Caption"}}` | A video from `media/media.json`, with its poster image | Section 6 |
| `{{audio key "Caption"}}` | A sound clip (for example a bird call) from `media/media.json` | Section 6 |
| `{{aside "Title"}} … {{/aside}}` | A boxed side note (a definition, a how-to, a "did you know") | Keep to 150 words or fewer |
| `{{quote "Text" — "Who, where"}}` | A pulled quotation, sourced | Under 30 words; quotations from published works under 15 words |
| `{{feature slug}}` | A card linking to another Feature | |
| `{{plate name}}` | An interactive plate from `data/` | Reserved for later. Behaves like Natura's Compendium plates |

**Common rules:** every visual tag carries a caption. Every illustration, diagram, figure and chart has alt text, written as `alt="…"` in the tag; for photos, the alt text comes from Facets.

---

## 5. Illustrations and diagrams

| Kind | Format | Rules |
|---|---|---|
| Diagram (process, cross-section, zones, life cycle) | SVG | Text as real text, not paths, so it can be read and translated. Uses the site's colour variables or a neutral palette. At least 14 px text at full width. Width 1200 in the view box |
| Map | SVG, or `{{map …}}` for live maps of published items | A drawn map carries north, a scale and a source line for its base data |
| Chart | `{{chart}}` from `data/`, or SVG for one-off charts | The data file is kept so the chart can be redrawn. Source in the caption |
| Drawing, painting, scan | WebP (or PNG), long edge up to 2000 px | `credit=` names the artist or source and licence |
| AI-generated image | WebP | Allowed for illustration only, never presented as a photograph. Labelled *AI-generated illustration* |

**Briefs for visuals still to be made.** When a writer cannot produce a visual (a painting, a photo the owner still has to take or find), it puts a placeholder in the text and an entry in `briefs.md`:

```
## B1: Mangrove zones
- Kind: diagram
- Placement: section "How a mangrove works", after the second paragraph
- Shows: red, black and white mangrove from sea to land, tide lines, where ibis roost
- Caption: The three mangroves of Caroni, from the sea inward.
- Status: to do
```

In the text the placeholder is `{{brief B1}}`. The site shows nothing there and lists it in the build report. A Feature cannot be `published` while a `{{brief …}}` remains.

---

## 6. Video and audio

Media files are never stored in the repository. They sit in the shared Cloudflare R2 store next to the images, under `<site folder>/media/`, or on a video service. `media/media.json` describes them:

```json
[
  { "key": "skimmer-feeding", "kind": "video",
    "src": "https://img.cynmark.app/fotografia/media/skimmer-feeding-1080.mp4",
    "poster": "TOBP-00052",
    "duration": 42, "width": 1920, "height": 1080,
    "captions": "https://img.cynmark.app/fotografia/media/skimmer-feeding.en.vtt",
    "transcript": "",
    "credit": "Wilmark", "made": "camera" },
  { "key": "ibis-roost-youtube", "kind": "video", "provider": "youtube", "id": "XXXXXXXXXXX", "poster": "TOBP-00061" }
]
```

| Item | Rule |
|---|---|
| Video files | MP4 (H.264, AAC), 1080 p maximum, under 50 MB per file. Uploaded to R2 by the owner, or by Facets when it gains media support |
| Poster | A Photo ID or a file in `illustrations/` |
| Captions | A WebVTT file for any video with speech; a short transcript for audio |
| Provider videos | `youtube` or `vimeo`, loaded only when the reader presses play |
| `made` | `camera`, `screen`, `animation` or `ai`. `ai` is labelled on the page |

---

## 7. Features in Facets (1.2: a Feature is a Feature Story)

- **A Feature lives inside a Collection.** In Facets the owner marks a Story as a **Feature Story** (Collection tab › *This Story is a Feature Story*, or the Story's menu) and gives it a slug. It is a Story in every other way: its own Facets, address and publish status. A Collection can hold several Feature Stories. The Feature's text is written as a package (section 2), never inside Facets.
- **Its photos are its members.** The Feature Story lives in the Collection the owner chooses. Photos from other Collections are **added to that Collection** (the same photo is then a member of both; files are never copied), so all the Feature's photos are in one place and publish with it. **Every photo the article embeds must be a member of the Feature Story** (or of its sub-Stories). Facets checks this when the package comes in.
- **Roles.** Each photo in a Feature Story has one role, in that Story only:

| Role | Meaning | Use in the article |
|---|---|---|
| **Cover** | One photo: the Story's cover | The article's `cover` |
| **Key** | The photos the story leans on | The natural choices for `{{photo ID wide}}` and `{{photo ID full}}` |
| **Supporting** | Every other photo (the default) | Rows, grids, galleries and comparisons |

  The owner may add a **Feature note** to a photo for that Story only (for example "before the restoration"). Roles and notes are sent in the editorial request (`roles`, `featureNotes`) and published with the Feature Story (Web Content Standard 1.5, `roles`). They show and count nowhere else, even though the photo also appears in other Collections and Stories.
- **The editorial hooks** come with the Story: its **brief** (private notes for writers), summary, roles and Feature notes, its own Facets, and the `[VERIFY]` and source rules.
- **Photo IDs only.** A writer works from refs (raw names); when Facets stores the package it turns every ref in `cover:` and in photo embeds into the photo's **Photo ID**, because raw names never leave the owner's computer. A photo without a Photo ID yet cannot be embedded.
- **Feature tags** (1.1) were turned into Feature Stories when the library was upgraded to Facets 0.9 (photos found only in other Collections were listed for the owner to add). Facets no longer makes tags.
- A photo used in a Feature but later withdrawn is dropped from the page and reported; the rest of the Feature still builds.

## 8. Checks before a Feature is published

**In Facets (1.2), when the package comes in and again at every publish.** A package with any of these problems is kept in Facets but its Feature Story is **Blocked** at publish until it is fixed:

| Check | Result |
|---|---|
| `index.md` missing, or no `title` in its front matter | Blocked |
| A photo embedded (or the `cover`) that is not a member of the Feature Story, or has no Photo ID yet | Blocked |
| A file referred to (`{{illustration}}`, `{{diagram}}`, `{{figure}}`, `{{chart}}`) that is not in the package, or a `{{video}}`/`{{audio}}` key not in `media/media.json` | Blocked |
| A `[VERIFY` marker or a `{{brief …}}` placeholder in the text | Blocked |

**On the site**, the site's Feature build checks every Feature whose status is `published`:

| Check | Result |
|---|---|
| Front matter missing a required field | Blocks the Feature |
| A `[VERIFY` marker or `{{brief …}}` placeholder in the text | Blocks the Feature |
| A citation `[^sN]` with no matching source | Blocks the Feature |
| A referenced Photo ID, Collection, node or Feature not published | Left out of the page; listed in the build report |
| A visual without a caption, or an illustration without alt text | Warning |
| An illustration over 500 KB, or a package over 5 MB | Warning |
| Word count outside the stated length by more than 20% | Warning |

`draft` and `review` Features are built only in the local preview and listed in the report, never on the live site.

---

## 9. Change log

| Version | Date | Change |
|---|---|---|
| 1.2 | 7 Dec 2026 | Facets 0.9: Feature Story of a Collection (new words). Photo roles Cover / Key / Supporting and Feature notes, per Feature Story only. The package is returned in the editorial response (one folder per Feature Story), stored in Facets (previous version kept) and published with the delivery; authors never copy it by hand. Every embedded photo must be a member of the Feature Story; refs are turned into Photo IDs. Facets checks packages (index.md and title, members, files and media, [VERIFY], {{brief}}) and blocks a Feature Story whose package fails. Feature tags became Feature Stories |
| 1.1 | 6 Dec 2026 | A Feature is a Part of a Series marked as a Feature (with a slug); key photos; the Part's brief, summary and key photos are the editorial hooks sent with a `feature` request. Feature tags still work and merge with a Part of the same slug |
| 1.0 | 6 Dec 2026 | First version: the Feature package, extended front matter, structure, new embed tags (wide and full photos, gallery, compare, diagram, chart, figure, video, audio, aside, quote, feature, brief), illustration and media rules, labelling, checks |
