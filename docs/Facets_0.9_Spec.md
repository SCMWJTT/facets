# Facets 0.9: the consolidated build specification

Version 1.0, 7 December 2026. Agreed with the owner (Wilmark). © Cynmark Systems Limited.

**This is the document the 0.9 build sessions work from.** It merges:
- `Facets_0.9_Overhaul_1_Collections_and_Stories.md` (Overhaul 1: names, structure, Story identity);
- `Facets_0.9_Overhaul_2_Interface.md` (Overhaul 2: the interface clean-up);
- the owner's answers and decisions of 7 December 2026 (section 2);
- the editorial changes found while preparing to test 0.8 (section 6).

The two Overhaul briefs stay as the **detailed source** for what they describe. Where they differ from this document, **this document wins**. Where this document is silent, the Overhaul briefs apply (Overhaul 2 wins over Overhaul 1 on the interface, as it says). This document wins over `Facets_Requirements.md`, `Facets_0.7_Spec.md` and `HANDOVER.md`.

The permanent rules for how the interface behaves are in **`docs/Interface_Principles.md`** (new, written with this spec). Every screen in 0.9 must follow them.

---

## 0. How 0.9 is built: two builds, one after the other

0.9 is about three times the size of 0.8, so it is built in **two sessions**. A very long session loses earlier detail. Each build ends with an installer.

| Build | Version | What it holds | What the owner does with it |
|---|---|---|---|
| **Build 1** | **0.9.0-a** (GitHub pre-release) | Everything below the interface: renaming, library format 7, Stories with their own identity, the publishing rule, Feature Stories, the editorial side, the three standards, the website brief. Uses the **current 0.8 layout** with the new words | A **rough check only**: his library upgrades intact, names read right, Stories and Feature Stories look right, one test publish to a folder (Publish › Save to folder). No deep testing: the layout is about to change |
| **Build 2** | **0.9.0** (release) | The interface: the three-pane frame in **every** module, the Collections module rebuild, the shared tile and display profiles, Inspector tabs, one menu order, the selection buffer, the status bar, map paste and search | **The version he tests properly**, including the full editorial run and the first publish to Fotografia under standard 1.5 |

The owner starts Build 2 by saying **"Build 0.9 part 2"** after his check of Build 1. Build 2 starts in a new session too (section 12 has both starting prompts).

Rules for both builds (as always): never break a library (migrations only add; backup before upgrade); permanent IDs never change; tests for every **[test]**; screenshots of every changed screen; Windows CI must pass; update `HANDOVER.md`, `README.md` and `CLAUDE.md` at the end of each build, and say in HANDOVER exactly what Build 2 still has to do.

---

## 1. What Facets is (unchanged from Overhaul 1 §2)

> **Facets turns photographs into a structured, classified and written body of content, and publishes it to your own website.** Collections provide context. Stories establish narratives. Nested Stories develop those narratives. Facets connect the whole body of content across several dimensions.

Six Facets: Subject, Activity, Event, People, Theme, **Place**. Location is geo data, not a Facet (Overhaul 1 §5).

---

## 2. Owner's decisions of 7 December 2026 (in addition to both Overhaul briefs)

| # | Question or topic | Decision |
|---|---|---|
| D1 | Cover of a Collection | **Must be defined, and must be a photo in one of its published Stories.** Every published **Story must have its own cover**, from its own photos (or its sub-Stories'). Missing or invalid cover = **Blocked** in Publish **[test]** |
| D2 | Story without a Primary Facet | **Warning**, not Blocked. It publishes but appears in no Album |
| D3 | "Not in a Story" | First section in the working pane, **collapsible**; open when it has photos, closed when empty. Never publishes |
| D4 | Selection buffer | Five entries (plus pinned ones) |
| D5 | Status bar "Last action · Undo" | Yes. It replaces vanishing pop-up messages |
| D6 | Where a Feature Story lives | In the Collection **the owner chooses**. Photos from elsewhere are **added to that Collection** (the same photo becomes a member of both; files are never duplicated), so all of the Feature's photos are in one place |
| D7 | Photo roles in a Feature Story | Each photo in a Feature Story can have one role: **Cover**, **Key**, **Supporting** (default). Roles, and Feature notes on a photo, **belong only to that Feature Story**: they show and count nowhere else, even though the photo also appears in other Collections and Stories **[test]** |
| D8 | Old Feature tags | See section 5.3 |
| D9 | Modules in the frame | **All modules** move to the three-pane frame in 0.9 (Overhaul 2 put Hierarchies, Editorial, Publish and Registry "later"; the owner wants the whole system done at once) |
| D10 | Editorial side | Rebuilt on the new structure (section 6): one request for a whole Collection, folder workflow without attachments, Feature articles come back into Facets and publish with deliveries |
| D11 | Interface theme | Written down once as `Interface_Principles.md` and followed by every screen |
| D12 | Builds | Two builds one after the other (section 0); Build 1 is a rough layout check only |

---

## 3. Structure and names (Build 1)

Overhaul 1 sections 3 to 8 and 10 are adopted as written, with these changes:

1. **Only Stories publish** (Overhaul 2 §4.1, replaces Overhaul 1 §6.2). A photo publishes only when it is in at least one **published Story** of a **published Collection**. "Not in a Story" is a holding area **[test]**. The Collection page still publishes (title, summary, narrative, cover, links to its Stories). Publish lists photos left in "Not in a Story" of a published Collection under **Warnings** ("12 photos are not in a Story and will not publish").
2. **Covers** as decision D1.
3. **Stories' Primary Facet** as decision D2.
4. **Migration to format 7** (Overhaul 1 §10 plus Overhaul 2 §4.1):
   - Every Series becomes a Collection, every Part a Story, ids unchanged.
   - Existing published Parts start as **published** Stories; a published Series whose photos are in no Part gets **one Story made for it**, named after the Series, holding those photos, published, so the next publish shows the same photos **[test]**.
   - Covers: a Collection whose cover is not in a Story gets the first photo of its first published Story as cover, and Publish reports the change under Warnings. A published Story without a cover gets its first photo. **[test]**
   - Key photos (`is_key`, 0.8) become role **Key** in Feature Stories; in ordinary Stories they stay key photos (the writer still gets them).
   - Feature Parts become Feature Stories, slugs unchanged.
   - Old Feature tags: section 5.3.
5. Internal table and column names may stay (`series`, `series_parts`). Only the visible words change. **[test]**: no visible "Series" or "Part" in the interface strings.

---

## 4. Story identity (Build 1)

As Overhaul 1 §6: own name, permanent id, slug (follows the name until first published, then frozen; previous slugs kept for redirects), Primary Facet (any keyword in any Facet; the 0.7 "under the Series' Primary" rule is removed), up to two Secondary Facets, supporting keywords, summary, write-up, cover, key photos, own publish status, Feature flag, date label, private notes. A Story takes only its **position** from its parent; the parent's Facets are **offered**, never copied **[test]**. Publishing a Story needs its Collection published **[test]**.

The three "Make a Story from…" actions of Overhaul 1 §8 (these photos, a keyword, a Working group) are in Build 1 in the current menus; Build 2 places them per Overhaul 2 §3.4.

---

## 5. Feature Stories (Build 1)

### 5.1 What a Feature Story is
A Story marked as long-form (Overhaul 1 §7), living in the Collection the owner chooses (D6). Its text is a **Feature package** (Feature Standard) written outside Facets, normally by a writer through an editorial request.

### 5.2 Roles (D7)
- New table for **per-Story photo roles**: `(story_id, photo_id, role)` with role `cover`, `key`, `supporting`; plus an optional per-Story photo note (`feature_note`). Stored per Story, never on the photo itself.
- One **Cover** per Feature Story (it is also the Story's cover, D1). Any number of Key photos.
- Shown only when that Feature Story is in view (tile badges per Overhaul 2 §2.3 "roles" zone), sent only in that Story's requests and deliveries **[test]**.
- Roles are available on ordinary Stories too as **Key** only (the 0.8 key photos); Cover is the Story cover.

### 5.3 Old Feature tags (D8)
- A tag whose slug matches a Feature Part: merged into that Feature Story (as 0.8 already did on publish).
- A tag with no Feature Part: Facets makes a Feature Story with that slug and title in the **Collection holding most of its photos**, unpublished. Its photos in that Collection become its members; photos only found in other Collections are **listed** for the owner (Publish › Warnings and a one-time report), who adds them himself (D6). The tag table stays (read-only) so nothing is lost.
- "Feature tags" disappear from menus and panels (Overhaul 2 §9).

### 5.4 Feature articles come back into Facets
- When an editorial response contains a Feature package (`response/feature/<slug>/`), Facets **stores it in the library** (`<library>/features/<slug>/`, keeping the previous version as `<slug>.prev/`) and links it to the Feature Story. The Collection tab of a Feature Story shows: article present, word count, date, Open folder, Replace from a folder.
- Checks on import: `feature.json` and `article.md` present; every `{{photo …}}` refers to a photo **in that Feature Story**; media files referred to exist; no `[VERIFY` left (otherwise Blocked at publish).
- The package is **published with the delivery** (Web Content Standard 1.5, section 7.1). The owner never copies folders by hand.

---

## 6. The editorial side (Build 1 engine; Build 2 interface frame)

Editorial Exchange Standard **1.2** (section 7.2) describes the files. What Facets does:

1. **Request types**: `collection` (everything for one Collection), `story` (one Story and its sub-Stories; a Feature Story asks for the Feature package too), `photos`, `identify`, `album`. `series`, `part` and `feature` are still accepted on import **[test]**.
2. **A `collection` request asks for everything in one go**: photo titles, captions, alt text, keywords; the Collection's title, summary and narrative; every Story's summary and write-up (each with its **own** Facets); the Feature package for each Feature Story; Album intros for the Facet keywords that are Primary or Secondary on the Collection or its Stories and have no intro yet. The owner can untick any of these in the dialog.
3. **The standards travel with the request**: every request folder contains `standards/Editorial_Exchange_Standard.md` and `standards/Feature_Standard.md` (copied from the app's resources, so they always match the build) **[test]**.
4. **Folder workflow, no attachments**:
   - Settings (and the Editorial module) hold the **editorial folder**, a project folder outside any website repository (e.g. `H:\DEV\_CODEII\Photo\editorial`).
   - The copied instruction is written for a Claude session that has that folder added (Claude desktop app › + › Add folder): *"Complete editorial request ER-0007 in the folder ER-0007 of this folder, following its REQUEST.md and the standards in its standards folder. Write your answer into its response folder."* The zip is still made for anyone who prefers attaching.
   - Facets **watches** the response folders of open requests. When `response/response.json` (or a CSV, or a zip) appears and parses, the request shows **"Answer ready"** and the status bar says so. Import is one click (no file dialog).
5. **Photo roles and notes** are in the request (`roles` per Story, `featureNote`), so the writer knows which photos lead.
6. **House style** (Settings › Editorial): language and spelling, tone, words to avoid, preferred lengths, an optional example paragraph. Sent with every request as `style` **[test]**.
7. **Editorial state** per Collection and per Story, shown in the left tree in Build 2 (a small mark) and in Build 1 in the Collection tab: **needs text** (summary or write-up empty) · **requested** (an open request covers it) · **to review** (pending proposals) · **done**. Derived, not stored **[test]**.
8. Review stays as in 0.8 (Accept / edit / Reject / Accept all remaining / Undo import), with the new words. In Build 2 the Editorial module follows the frame: requests on the left, proposals in the middle, the **Inspector** (Writers, Describe, or the Collection tab) shows the object of the proposal in focus.

---

## 7. Standards (Build 1; identical copies in `SCMWJTT/photo`)

The Build 1 session rewrites all three standards to match the code it builds, using these change lists, then copies them to the photo repository and regenerates `samples/` (as 0.7 and 0.8 did).

### 7.1 Web Content Standard 1.5
Everything in Overhaul 1 §9.1, plus:
- **Only photos in published Stories are delivered.** `series.json` › each Collection lists only published Stories; the `p0` ("no part") entry is no longer sent (a 1.4 site simply shows no "no part" group).
- Story entries: `slug`, `previousSlugs`, `path` (slugs from the Collection down), `primary`, `secondary`, `keywords`, `published`, `kind` (`story` or `feature`; `part` still accepted), `cover` (required), `key`, and for Feature Stories `roles` (`{ photoId: "cover" | "key" | "supporting" }`).
- Collection entries: `cover` must be a delivered photo.
- **Addresses**: Collections at `/collections/<slug>/`, Stories at `/collections/<slug>/<story>/…`; the delivery carries the redirect list from `/series/…` and from previous Story slugs.
- **Albums gain Stories**: `facets.json` (or the node records) list, per node, the Stories whose Primary or Secondary Facet is that node.
- **Atlas**: one marker per published Story that has a position (its own, or the centre of its photos); the Collection marker as before.
- **Features in the delivery**: `features/<slug>/` (the Feature package as stored in the library; image references by Photo ID) and `features.json` entries with `series`, `part`, `key`, `roles`, `published`. Tag-only entries are no longer produced.
- Field and file names used by 1.4 sites stay (`series.json`, `parts`); a 1.4 site keeps working, though it shows Collections at the old addresses until updated.

### 7.2 Editorial Exchange Standard 1.2
Section 6 above, written as the standard: new request types and words; `standards/` folder; the folder workflow and its instruction; `roles`, `featureNote`, `style`; a `story` request carries the Story's own Facets, not its parent's; the `collection` request's full field list; Album intro requests built from the Collection's Facets.

### 7.3 Feature Standard 1.2
New words (Feature Story, Collection). The roles: the Cover role is the article's cover; Key photos are the natural choices for `{{wide}}` and `{{full}}`; Supporting photos may be used in rows and grids. The package is returned in the response and stored and published by Facets (section 5.4); authors never copy it into a site by hand. Every embedded photo must be a member of the Feature Story.

---

## 8. The interface (Build 2)

`Facets_0.9_Overhaul_2_Interface.md` is adopted in full, with the new words, decisions D3–D5, and these additions:

1. **Every module in the frame** (D9), Left: select · Middle: work · Right: Inspector · Bottom: status bar:
   - **Hierarchies**: Facet Taxonomies and keyword trees on the left (the current columns become choices of what the left shows: Facets / Keywords / Places); the middle shows the chosen branch (children, photos, Stories using it, Website view as a toggle); a new **Keyword** Inspector replaces the Detail pane (name, description = Album intro, brief, cover, visibility, cross-references, merge/move).
   - **Editorial**: requests on the left; proposals in the middle; Inspector shows the object in focus (section 6.8).
   - **Publish**: sites and past publishes on the left; this publish's lists in the middle; a **Publish item** Inspector shows the item picked (what will change, why blocked, a link to fix it).
   - **Registry**: kinds of ID on the left; the table in the middle; an **ID record** Inspector.
2. **Inspector tab defaults** add: Hierarchies › Keyword · Describe; Publish › Publish item · Websites; Registry › ID record.
3. **The Collections module** follows Overhaul 2 §4 (Collections expand into their Story trees on the left; clicking a Collection shows "Not in a Story" then every Story as collapsible sections; clicking a Story shows only it; Windows move/copy rules), with the editorial state mark (section 6.7) and Facet mark on every Story row.
4. **Thumbnail profiles** as Overhaul 2 §2, including an **Editorial** preset and the roles zone showing Feature roles (D7) when a Feature Story is in view.
5. **Map**: paste positions (Overhaul 2 §8.1, Plus codes later) and search (§8.2).
6. Interface strings live in **one table** (the test for "no Series/Part" and future translation both use it).

---

## 9. Documents to update

| Document | Who | Change |
|---|---|---|
| `docs/Facets_0.9_Spec.md` (this) | written 7 Dec | The build source |
| `docs/Interface_Principles.md` | written 7 Dec | Permanent interface rules |
| `docs/Web_Content_Standard.md` → 1.5 | Build 1 | Section 7.1; copy to photo repo |
| `docs/Editorial_Exchange_Standard.md` → 1.2 | Build 1 | Section 7.2; copy to photo repo; also into the app's resources for request folders |
| `docs/Feature_Standard.md` → 1.2 | Build 1 | Section 7.3; same |
| `docs/HANDOVER.md`, `README.md`, `CLAUDE.md` | each build | Status, decisions, what is next; the new words throughout HANDOVER's current sections (history sections keep the old words) |
| `docs/Facets_Requirements.md`, `docs/Facets_0.7_Spec.md` | Build 1 | One line at the top: "History. Names and rules changed in 0.9; see Facets_0.9_Spec.md" |
| `SCMWJTT/photo`: `docs/09_Site_Update_for_Facets_0.9.md` | written 7 Dec | The website session's brief for 1.5 |
| `SCMWJTT/photo`: `docs/HANDOVER.md`, `docs/README.md` | 7 Dec, then each build | Pointers and notes |
| `SCMWJTT/photo`: docs 04 and 06 (they say Series throughout) | the website session | Brought to the new words when the site is updated; until then the 09 brief wins |

---

## 10. Tests (summary)

All **[test]** marks in this document and in both Overhaul briefs (Overhaul 2 §10), notably:
- Format 7 upgrade from a copy of a 0.8 library: nothing lost; published Parts → published Stories; one Story made for a published Series without Parts; covers fixed and reported; Feature Parts and tags migrated as section 5.3.
- Only photos in published Stories publish; "Not in a Story" never; Collection and Story covers required and valid.
- Story Facets independent of the parent; Make a Story from a keyword sets its Primary.
- Feature roles scoped to their Story; Feature package import checks; package delivered under `features/<slug>/`.
- Request types new and old; `standards/` in every request; style sent; "Answer ready" detection; editorial state derived correctly.
- Standard 1.5 records and redirects; 1.4 fields still present.
- Build 2: shared tile and profiles; menu rules; Inspector field coverage; selection rules and buffer; move/copy rules; every position format.

---

## 11. Out of scope for 0.9

Bottom-up Story suggestions; phone path without Lightroom; starter taxonomies; SEO in publishing; Microsoft Store; Mac; own map tiles; sending requests to Claude directly by API key. (Overhaul 1 §13 "later".)

---

## 12. Starting prompts

**Build 1 (new session):**
> Build Facets 0.9 part 1 (Build 1, version 0.9.0-a) from docs/Facets_0.9_Spec.md. Read its section 0 first, then the documents it lists. Write access to SCMWJTT/photo is OK for the three standards, the samples and the handover note. One pre-release installer at the end, and update HANDOVER with exactly what Build 2 must do.

**Build 2 (new session, after the owner's check):**
> Build Facets 0.9 part 2 (Build 2, version 0.9.0) from docs/Facets_0.9_Spec.md section 8, docs/Facets_0.9_Overhaul_2_Interface.md and docs/Interface_Principles.md. Start with docs/HANDOVER.md, which says what Build 1 left. My notes from checking 0.9.0-a: [notes]. One installer at the end.
