# Facets 0.10: the Living Story Tree takes root

Version 1.0, 9 December 2026. Written with the owner (Wilmark). © Cynmark Systems Limited.

**This is the document the 0.10 build sessions work from.** 0.10 builds Facets around the Living Story Tree (`Living_Story_Tree.md`) and makes the editorial workflow work the way the owner uses it. It closes steps 2 to 4 of the order of work in `Living_Story_Tree_Gap_Assessment.md` §6, but with **one Perspective only** (*General*). More Perspectives, and branching, splitting, merging and promoting Stories, come in 0.11, once the open points are settled.

Where this document differs from `Facets_0.9_Spec.md`, `HANDOVER.md` or `Facets_Requirements.md`, **this document wins**. Every screen follows `Interface_Principles.md`. The three standards it changes are listed in section 9.

---

## 0. How 0.10 is built: two builds, one after the other

| Build | Version | What it holds | What the owner does with it |
|---|---|---|---|
| **Build 1** | **0.10.0-a** (pre-release) | Everything below the interface: library format 8, the Story base layer, the *General* Perspective, Story image texts, points and pins, identities for many photos and from a file, stages, milestones, review prompts, the editorial engine (standard 1.3), import mapping, Web Content Standard 1.6. Uses the **0.9.1 layout**, with the new fields placed in the existing Collection/Story tab | A **rough check**: his library upgrades intact; one small editorial request goes out and comes back |
| **Build 2** | **0.10.0** (release) | The interface: new Inspector tabs (Story, Perspective, Editorial, Milestones), pins on tiles, the New Story window, the Coverage panel, stage and review marks in the left tree, the Editorial module and review screen updated | **The version he tests properly**, with the full workflow of section 1 on *Birds of Trinidad and Tobago* (section 12) |

The owner starts Build 2 by saying **"Build 0.10 part 2"**. Both builds start in a new session (section 13).

Rules as always: never break a library (migrations only add; backup before upgrade); permanent IDs never change; files never change; tests for every **[test]**; screenshots of every changed screen; Windows CI must pass; every build ends with an installer (`Facets-Setup-x.y.z.exe`); update `HANDOVER.md`, `README.md` and `CLAUDE.md` at the end of each build.

**The owner keeps every Inspector tab** and is happy to have more. Nothing is removed in 0.10. Clean-up waits until the workflows are final.

---

## 1. The workflow 0.10 must deliver (the owner's own description)

This is the contract. Every step names where it happens and what it uses. Section 3 gives the detail.

| # | Step | Where | Uses |
|---|---|---|---|
| 1 | **Group images into Stories** in a Collection, classified by Facets | Collections module | Stories (3 levels), Primary and Secondary Facets, keywords, cover (all built in 0.9) |
| 2 | **Say what the Story is for**: its intention, what it still needs, and the **points** the author wants made | Inspector › **Story** tab (Intention, Needs) and **Editorial** tab (Points) | New fields (section 4.1, 4.5) |
| 3 | **Pin the photos that matter**: "this photo shows it best", with an optional note | Pin on the tile in the Story; Editorial tab lists them | New: **pins** (section 4.5). Temporary, never published |
| 4 | **Confirm what is in the photos** (the bird, the person, the thing) | Inspector › **Writers** tab, for **one or many** photos; or File › Import › Identities | "What's in it", now for many photos at once and from a CSV (section 4.6) |
| 5 | **Make the editorial request for the Story** (with its child Stories) | Right-click the Story › **Editorial request…**, or the Editorial tab | Request type `story` for the *General* Perspective (section 5) |
| 6 | Facets **writes the request folder**: small images, all their metadata (date, camera, position, place, identities, keywords), the brief, the standards and the approach guide, in the **editorial folder** | Settings › Editorial (folder); `ER-0001\` inside it | Editorial Exchange Standard **1.3**, `Editorial_Approach_Guide.md` |
| 7 | The author **works with the AI** in a session that has the editorial folder: discuss, research, draft, agree | Claude desktop app (folder added once) | The **working protocol** in the standard (§8 of 1.3). The content is flexible; the files are not |
| 8 | The AI **writes the answer files** in the request's `response\` folder and checks them | `ER-0001\response\response.json` (or the CSV pair) | Standard 1.3 §7 and its checklist |
| 9 | Facets **sees the answer** (*Answer ready*), the owner **imports, reviews, edits, accepts** | Editorial module | Review screen; every field lands in a fixed place (section 6) |
| 10 | Points and pins are **cleared** (or kept for the next request); a **milestone** records the new state | Closing the request | Section 4.5, 4.8 |
| 11 | **Publish**: the site updates with all content types | Publish module | Web Content Standard **1.6** (section 7) |

What is **temporary** (never published, never sent to a site): Points, pins, writer notes on photos ("brief"), marks (boxes), the request folder. What is **kept**: Intention and Needs (the Story's own record), identities (facts about the photo), the accepted texts.

---

## 2. Decisions for 0.10

Decisions **D1 to D6** were made with the owner on 9 December 2026. **D7 to D16 were chosen in writing this spec** to keep the build moving; the owner changes any of them before Build 1 if he disagrees.

| # | Topic | Decision |
|---|---|---|
| D1 | The workflow | Section 1 is the contract |
| D2 | What the AI writes | Flexible in content (the author works with it directly); **firm** on the files it receives and returns, their names, their place and their format |
| D3 | Temporary editorial tags | Points, pins, briefs and marks are working notes for writers only. Never published |
| D4 | Inspector tabs | All kept; new ones added (section 8.1). Clean-up later |
| D5 | Living Story Tree | 0.10 builds Facets around it: Story base layer, the Perspective layer, stages, milestones, review prompts, Collection growth |
| D6 | Version | A new version, built before the owner's full test |
| D7 | Perspectives | **One Perspective, *General*,** in 0.10. The data is built for several; the interface shows no Perspective switch (Interface principle: invisible until needed). Adding a second Perspective is 0.11 |
| D8 | What moves to the Perspective in 0.10 | Story **headline, summary, narrative, image texts, reader note, takeaway, what next, editorial state**. **Key photos, Feature roles, Feature notes and the publish switch stay on the Story** until a second Perspective exists (0.11) |
| D9 | Imported photo titles and captions | Land on the **Story** (its *General* Perspective image texts), not on the photo. Alt text lands on the photo. When the photo has **no** title or caption of its own, the review screen also offers "use as the photo's own" (ticked) |
| D10 | Pins vs key photos | Two different things. **Pin** = temporary, for the writer. **Key** = a published role. A pinned photo is not made key unless the owner does it |
| D11 | Clearing points and pins | When a request closes, Facets asks "Clear the points and pins used by ER-0012?" (default **Clear**; "Keep for the next request" is the other choice). The request folder keeps a copy |
| D12 | Which photos get texts | Chosen per request: **Pinned photos** (default when any are pinned) · **Pinned and key** · **All photos** · **None**. Every photo of the Story is still sent, so the writer sees the whole Story |
| D13 | Approach by subject | A built-in **Editorial Approach Guide** (one section per Facet) travels with every request; the owner can add his own notes per Facet in Settings › Editorial |
| D14 | Working with the AI | The standard gives the AI a fixed **working protocol**: check, plan with the author, draft with the author, write the files, check them, report. The author can say "write it straight away" to skip planning and drafting |
| D15 | Stages | Seed, Growing, Mature, Resting on Stories and Collections; separate from the publishing status |
| D16 | Milestones | Made automatically when a request closes and at each publish, and by hand. List, compare, go back (one undoable step). Branching from a milestone is 0.11 |

---

## 3. The workflow in detail

### 3.1 Steps 1–2: the Story and what it is for
- Stories, nesting, Facets and covers work as in 0.9.1.
- New on every Story (Story tab): **Intention** ("This Story shows / explores / documents ___"), **Needs** (a short list), **Stage**, **Sources**, **Map position** (optional). Section 4.1.
- New on the Editorial tab: **Points for the writer**: a plain text box (several lines) for the points the author wants made in this write-up. It replaces the Story **Brief** box: the old brief text moves into Points on upgrade **[test]**.

### 3.2 Step 3: pins
- In the Collections module, each tile in a Story section shows a small **pin** on hover; clicking it pins the photo **for that Story**. Pinned tiles show the pin always.
- The photo menu gets **Editorial › Pin for writer / Unpin** (for the Story in focus), working on the whole selection.
- A pin can carry a **note** ("the best view of the beak"), edited in the Editorial tab's pin list.
- A pin belongs to one Story. The same photo pinned in two Stories is two pins **[test]**.
- Pins are never published and never sent to a site **[test]**.

### 3.3 Step 4: identities
- **Writers tab for many photos**: with several photos selected, "What's in it" shows the entries they share and **Add to all selected** (name, status, optional Subject keyword). Removing a shared entry removes it from all selected. Entries that only some photos have show as "on 4 of 10" **[test]**.
- **Story menu › Identify every photo…**: one name and status added to every photo of the Story (and its child Stories, if ticked) that does not have it already **[test]**.
- **File › Import › Identities…** reads a CSV (UTF-8, header row) with columns `ref, name, status, note, keyword`:
  - `ref` is the raw name (single date, no extension);
  - `status` is `confirmed`, `probable` or `unknown` (default `confirmed`);
  - `keyword` (optional) is a keyword path (`Birds > Motmots > Trinidad Motmot`) to assign at the same time.
  The import adds, never removes, and reports "212 rows: 180 added, 25 already there, 7 not found (listed)" **[test]**.
- The request dialog says how many photos have no confirmed identity and offers **Identify every photo…** before going on.

### 3.4 Steps 5–6: the request
- **Editorial request…** on a Story (left tree, section heading, Story tab, Editorial tab) opens the dialog with the type `story` and that Story ticked; its child Stories are ticked too and can be unticked. On a Collection the type is `collection` (everything, as in 0.9).
- The dialog (one screen): what to write (Story headline, summary and narrative; child Stories' too; photo texts for *pinned / pinned and key / all / none*; alt text; keyword suggestions; identity suggestions; needs suggestions; Feature package for a Feature Story); image size and quality (1568 / 70 by default); marked copies and close-ups; extra notes for this request.
- Facets writes the folder exactly as Standard 1.3 §4 says and copies the instruction to the clipboard **[test]**. The instruction names the request and the folder:
  > *Complete Facets editorial request ER-0012 in the folder ER-0012 of this folder. Start by reading ER-0012\REQUEST.md and follow the working protocol in ER-0012\standards\Editorial_Exchange_Standard.md section 8.*

### 3.5 Steps 7–8: working with the AI
- The AI follows the **working protocol** (Standard 1.3 §8): check what it was given, propose an angle and outline and ask its questions, draft in the chat, change the draft with the author, then write the files and check them against the checklist.
- The content is the author's and the AI's to shape. The files are fixed: `response\response.json` (or `response\photos.csv` + `response\stories.csv`), optional `response\NOTES.md`, and `response\feature\<slug>\` for a Feature Story.
- Facets treats the answer as ready only when `response.json` parses and has not changed for 3 seconds **[test]**.

### 3.6 Steps 9–10: import, review, close
- As in 0.9 (Answer ready, one-click Import, Accept / Edit / Reject / Accept all remaining, provenance, Undo import, `[VERIFY` blocks publishing), with the field mapping of section 6.
- The review screen shows, for each Story, its photo texts beside each image, and for each photo whether the text goes to the Story, to the photo, or both (D9).
- When nothing is left to review the request **closes**: Facets asks about points and pins (D11) and makes a **milestone** of every Story the request changed (4.8) **[test]**.

### 3.7 Step 11: publish
- Publish works as in 0.9.1. The delivery now carries the Story's image texts, headline, sources, own map position and public update notes (Web Content Standard 1.6, section 7).

---

## 4. The model (library format 8; additions only)

### 4.1 Story base layer (`series_parts` gains columns; new `story_needs`)

| Field | Column | Meaning |
|---|---|---|
| Intention | `intention` (text) | "This Story shows ___". Optional; a Warning in Publish when empty on a published Story |
| Needs | table `story_needs` (`part_id`, `order`, `text`, `kind` = imagery/context/detail/narrative, `met` 0/1, `created`) | What the Story still wants. Never published |
| Stage | `stage` (`seed`/`growing`/`mature`/`resting`) | Section 4.7 |
| Sources | `sources` (JSON list of `{ text, url }`) | Published with the Story (1.6) |
| Map position | `lat`, `lon` (null = worked out from the cover or the photos, as now) | Published as the Story's position (1.6) |
| Origin | `origin_story`, `origin_milestone` (null) | For branching in 0.11; set nowhere yet |

### 4.2 The Perspective layer

- New table `perspectives`: `id`, `key` (`general`), `name` (*General*), `reader`, `purpose`, `voice` (free text; the house style stays in Settings › Editorial and is used with it), `takeaway`, `what_next`, `order`. The upgrade creates *General* **[test]**.
- New table `story_perspectives`: `part_id`, `perspective_id`, `headline`, `summary`, `narrative`, `reader_note`, `takeaway`, `what_next`, `updated`.
- New table `story_perspective_photos`: `part_id`, `perspective_id`, `photo_id`, `title`, `caption`. (Selection and order per Perspective come in 0.11; in 0.10 the Perspective uses the Story's photos in the Story's order.)
- **Upgrade**: each Story's summary and write-up are copied into its *General* row. The old columns stay and are kept in step by the engine for one version, so a rollback to 0.9.1 still reads them **[test]**.
- The Story's editorial state (needs text / requested / to review / done) is worked out from its *General* row.

### 4.3 Image texts: which caption shows where
- A photo keeps its own title, caption and alt text (layer 3).
- A Story can give a photo a title and caption **for that Story** (its *General* image text).
- Facets and the site show the **Story's text in that Story** (its page, its Atlas pop-ups, its Feature) and the **photo's own text everywhere else** (photo page, Albums, search). When the Story has no text for a photo, its own text shows **[test]**.

### 4.4 Collections (`series` gains columns)

| Field | Meaning |
|---|---|
| **Origin** (`origin`) | Why it was started. Written once |
| **Scope** | Today's summary and narrative, relabelled **Scope** in the interface; same fields |
| **Coverage** | Worked out, never stored: Stories and child Stories, photos, Facets spanned, places, date range, last grown |
| **Wanted** (`wanted`, text) | Planned Stories; the interface also lists the open Needs of its Stories |
| **Stage** (`stage`) | As for Stories |
| **Pool** | "Not in a Story" is shown as **Collection pool** (same rule: never publishes) |

### 4.5 Points and pins
- `story_points`: `part_id`, `text`, `updated`. One per Story (the Points box). The upgrade moves each Story's brief here.
- `story_pins`: `part_id`, `photo_id`, `note`, `created`. The Story's pinned photos.
- The Collection keeps its own brief, shown as **Points** on the Collection's Editorial tab.
- Photo briefs ("notes for writers" on one photo, Writers tab) and marks stay as in 0.8.
- None of these is ever published or delivered **[test]**.

### 4.6 Identities
Unchanged in shape (`photo_editorial.identity`: name, node, status, note, box). New: the bulk actions and the CSV import of section 3.3.

### 4.7 Stages
- Stories and Collections: **Seed** (an idea, or no photos), **Growing**, **Mature**, **Resting**. Set by the owner; Facets suggests Seed for a Story with no photos.
- Upgrade: every Story and Collection starts **Growing**; **Mature** if live on a site; **Seed** if empty **[test]**.
- A Seed Story never publishes (it has nothing to show); other stages do not affect publishing.

### 4.8 Milestones
- Tables `milestones` (`id`, owner kind `story`/`collection`, owner id, `name`, `note`, `public_note`, `made` = manual/request/publish, `request_id`, `at`) and `milestone_data` (a JSON snapshot: base layer, *General* Perspective texts, image texts, members and order, child Stories).
- Made automatically when a request closes (each Story it changed) and at each publish (each Story delivered), and by hand (**Mark milestone…**).
- Actions: list; **Compare** with now ("+12 photos, narrative changed, 1 new child Story"); **Go back** (one undoable step; never changes photos' own data or files) **[test]**.
- **Public note** (optional, e.g. "Updated March 2027: the return visit") is published with the Story as an update note (1.6).

### 4.9 Review prompts
- A Collection or parent Story is marked **needs review** when, since its Scope or narrative was last edited, a child Story was added, removed, renamed, or had its narrative accepted from a request.
- Shown as a small dot in the left tree, in the Story/Collection tab ("3 changes below since this was written") and in Publish › Warnings. Never an automatic rewrite.
- **Ask a writer** turns it into a `scope` request (Standard 1.3) **[test]**.

---

## 5. The editorial engine (Editorial Exchange Standard 1.3)

The standard is the full statement. In short, what changes from 1.2:

1. Every request names its **Perspective** (`perspective`: *General* in 0.10) with reader, purpose, voice, takeaway and what next.
2. Each Story in the request carries its **intention, needs, stage, points, pins** (with notes) and its *General* texts.
3. Every photo of the Story is sent; `textsFor` says which ones want titles and captions (D12).
4. New type **`scope`**: rewrite a Collection's Scope or a parent Story's narrative after its tree has grown. The request carries the child Stories' current summaries.
5. New response parts: `stories[].headline`, `stories[].photos[]` (the Story's image texts), `stories[].needs` (suggested needs), `stories[].sources`.
6. `standards\` holds the Exchange Standard, the Feature Standard and the **Editorial Approach Guide**. `REQUEST.md` ends with the checklist.
7. The **working protocol** (§8 of 1.3) and the **checklist** the AI runs before it says it is finished.
8. Answers are read only when `response.json` parses and is stable for 3 seconds.
9. Settings › Editorial gains **Approach notes per Facet** (Subject, Activity, Event, People, Theme, Place), added to the request's `style.approach` for the Story's Primary Facet.

`identify`, `photos`, `story`, `collection` and `album` stay; 1.1 and 1.2 names are still read **[test]**.

---

## 6. Where every imported field lands

| Response field | Lands on | Notes |
|---|---|---|
| `collection.title`, `summary`, `narrative`, `sources` | The Collection (Scope) | Origin is never written by a writer |
| `stories[].headline` | Story › *General* headline | Falls back to the Story name when empty |
| `stories[].summary`, `stories[].writeup` | Story › *General* summary and narrative | `writeup` keeps its 1.2 name |
| `stories[].photos[].title`, `.caption` | Story › *General* image texts | Plus the photo's own title/caption when it has none and the owner leaves "use as the photo's own" ticked (D9) |
| `stories[].needs[]` | Proposals for the Story's Needs | Each accepted separately |
| `stories[].sources` | Story sources | |
| `photos[].title`, `.caption` | The photo's own text | **Only** when the request asked for `photo.title` / `photo.caption` (types `photos`, or a Collection request with that ticked) |
| `photos[].alt` | The photo's own alt text | |
| `photos[].keywords` | Keyword proposals (Internal until accepted) | As in 1.2 |
| `photos[].identity` | Identity suggestions | Confirm or reject; never automatic |
| `nodes[].description` | Album intros | As in 1.2 |
| `response\feature\<slug>\` | The Feature Story's stored article | As in 1.2 |
| `flags`, `NOTES.md` | Shown on the review screen | Never stored as text |
| Points, pins, marks, briefs | **Never returned or changed by a writer** | Facets ignores them if sent |

Owner text is never overwritten silently; Accept all remaining never accepts replacements, new keywords, identities or needs (as in 0.9) **[test]**.

---

## 7. Publishing: Web Content Standard 1.6 (additive)

- `series.json` › each Story (`parts[]`) gains:
  - `headline` (may be empty);
  - `perspective`: `"general"`;
  - `texts`: `{ "<Photo ID>": { "title": "…", "caption": "…" } }`, the Story's own image texts, only for photos that have one;
  - `sources`: `[{ "text", "url" }]`;
  - `updates`: `[{ "date", "note" }]`, the public notes of its milestones, newest first.
- `position` uses the Story's own map position when set (then as 1.5).
- `summary` and `writeup` carry the *General* summary and narrative (same field names).
- Collections: `summary` and `narrative` carry the Scope (same names); `origin` is added; Coverage, Wanted and Stage are not published.
- **Display rule for sites** (4.3): in a Story's context use `texts`, else the photo's own text.
- A 1.5 site ignores the new fields and keeps working; Fotografia is updated in its own session (section 9).
- Intention, needs, points, pins, stage and milestones' private notes are never delivered **[test]**.

---

## 8. The interface (Build 2)

### 8.1 Inspector tabs
Existing tabs stay. New tabs, each one job (Interface principle 3):

| Tab | Works on | Holds |
|---|---|---|
| **Story** | The Story in focus | Name, slug, Intention, Facets, cover, Stage, Needs (list with tick boxes), Sources, Map position (pick on map or paste), date label, private notes, needs-review notice |
| **Perspective** | The Story in focus | Headline, Summary, Narrative, reader note, takeaway, what next; **Image texts**: a table of the Story's photos (thumbnail, Story title, Story caption, photo's own caption greyed beside it), paste from Excel |
| **Editorial** | The Story or Collection in focus | Points; pinned photos (thumbnail, note, Unpin); editorial state; requests that cover it; **Editorial request…**; **Clear points and pins** |
| **Milestones** | The Story or Collection in focus | List; Mark milestone…; Compare; Go back; public note |

- The **Collection** tab keeps the Collection only (Title, Origin, Scope, Coverage panel, Wanted, Stage, Facets, cover, sources, sites). Its Story part moves to the Story and Perspective tabs.
- **Writers** works on many photos (3.3).
- The Collections module shows Story, Perspective and Editorial by default; the others are under **+**.

### 8.2 Collections module
- Pins on tiles (3.2). Pin count on each Story heading.
- Left tree: a small stage mark, the editorial-state mark (0.9) and the needs-review dot; a filter by stage.
- **New Story…** opens a small window with three questions: *What is it about?* (name and Primary Facet), *Why does it exist?* (Intention), *Who is it for?* (reader note). Everything else later. A Story can be made with no photos (Seed).
- "Not in a Story" reads **Collection pool**.

### 8.3 Editorial module
- Requests on the left (ID, target, type, state, Answer ready).
- The review screen in the middle shows each Story's texts and its photo texts beside the images, with the "use as the photo's own" tick (D9).
- Closing a request asks about points and pins (D11).

### 8.4 Settings › Editorial
House style (as now) plus the *General* Perspective (reader, purpose, voice, takeaway, what next) and **Approach notes per Facet**.

---

## 9. Documents to update

| Document | When | Change |
|---|---|---|
| `docs/Facets_0.10_Spec.md` (this) | written 9 Dec | The build source |
| `docs/Editorial_Exchange_Standard.md` → **1.3** | written 9 Dec | Copy to `SCMWJTT/photo`; the app writes it into every request |
| `docs/Editorial_Approach_Guide.md` (new, 1.0) | written 9 Dec | The app writes it into every request's `standards\` |
| `docs/Web_Content_Standard.md` → **1.6** | Build 1 | Section 7; copy to `SCMWJTT/photo`; regenerate `samples/` |
| `docs/Feature_Standard.md` | Build 1 | Version note only: a Feature Story's texts sit in its *General* Perspective; nothing else changes |
| `docs/Living_Story_Tree.md`, `…_Gap_Assessment.md` | Build 2 | Mark what 0.10 built; open points stay open |
| `docs/HANDOVER.md`, `README.md`, `CLAUDE.md` | each build | Status and what is next |
| `SCMWJTT/photo`: a brief `10_Site_Update_for_Standard_1.6.md` | Build 1 | For the website session: use `texts`, `headline`, `sources`, `updates`, Story `position` |

---

## 10. Tests (summary)

All **[test]** marks above, notably:
- Format 8 upgrade from a copy of a 0.9.1 library: nothing lost; *General* made; summaries and write-ups copied; briefs → Points; stages set; old columns still filled.
- Image texts: Story text in its Story, own text elsewhere; fallback; "use as the photo's own".
- Pins per Story; never delivered; cleared or kept on close.
- Identities for many photos; Identify every photo; CSV import report.
- Request 1.3 folder contents, `textsFor`, perspective, points and pins in `request.json`, approach notes, `scope` type; old types still read.
- Answer ready only when stable; import mapping of section 6; Accept all exceptions.
- Milestones made on close and publish; compare; go back.
- Review prompts raised and cleared.
- Standard 1.6 fields; 1.5 fields unchanged; nothing private delivered.

---

## 11. Not in 0.10 (0.11 or later)

A second Perspective and the Perspective switch; selection and order per Perspective; key photos and roles per Perspective; one or several Perspectives per site; Theme on Story or Perspective; Feature as a Story or a Perspective form; Perspectives on Collections; branching, split, merge, promote; branching from a milestone; sending requests to an AI service directly; reference taxonomies (birds of Trinidad and Tobago, places); SEO.

---

## 12. Acceptance test: *Birds of Trinidad and Tobago*

The owner's Collection of 11 Stories (about 190 photos): Pelicans of Tobago, Birds of Tobago, Snowy Egret (with *Fishing* and *In flight*), Humming Birds, Scarlet Ibis, Shoreline Birds, Wetland Birds, Misc Birds, Mot Mot.

1. **Identities**: import them from a CSV made from `website/editorial/editorials.md` (test 1); use **Identify every photo…** on single-species Stories (Mot Mot, Scarlet Ibis, Snowy Egret).
2. **Pilot**: *Mot Mot* (10 photos): Intention, two Points, three pins; Story request; work it through with Claude; import; review; close; publish to Fotografia.
3. **Whole Collection**: a `collection` request, then a `scope` request after one Story is added.
4. Note every flaw found for 0.11.

---

## 13. Starting prompts

**Build 1 (new session):**
> Build Facets 0.10 part 1 (version 0.10.0-a) from docs/Facets_0.10_Spec.md. Read its section 0 first, then docs/HANDOVER.md, docs/Living_Story_Tree.md and docs/Editorial_Exchange_Standard.md (1.3). Write access to SCMWJTT/photo is OK for the standards, the samples and the site brief. One pre-release installer at the end, and update HANDOVER with exactly what Build 2 must do.

**Build 2 (new session, after the owner's check):**
> Build Facets 0.10 part 2 (version 0.10.0) from docs/Facets_0.10_Spec.md section 8 and docs/Interface_Principles.md. Start with docs/HANDOVER.md, which says what Build 1 left. My notes from checking 0.10.0-a: [notes]. One installer at the end.
