# Facets 0.7: Series and Parts, Working groups, Hierarchies

> **History. Names and rules changed in 0.9; see Facets_0.9_Spec.md** (Series → Collection, Part → Story; only published Stories publish).

Version 1.0, 5 December 2026. Agreed with the owner (Wilmark) after the first real publish to Fotografia (Facets 0.6.1, 5 Dec 2026). © Cynmark Systems Limited.

This document is the brief for the 0.7 build. It wins over `Facets_Requirements.md` where they differ. Read `HANDOVER.md` first for the current state of the code.

---

## 0. Session brief (what the build session does)

1. Read, in this order: `docs/HANDOVER.md`, this document, `docs/Web_Content_Standard.md` (1.2), then the parts of `docs/Facets_Requirements.md` that sections below point to (§11 Series, §12 Facets and hierarchies).
2. Build in the stages of section 9. **One installer at the end** (`Facets-Setup-0.7.0.exe`), released through the repository's build workflow. The owner does not test intermediate stages; he does not run npm or a terminal.
3. **Never break an existing library**: migrations only add (library format 5). Existing Series, parts, Working groups and keywords must come through intact (section 8).
4. Add automated tests for every rule marked **[test]**; screenshot every new or changed screen before release.
5. Change the Web Content Standard to **1.3** in **both** repositories (`SCMWJTT/facets` and `SCMWJTT/photo`, identical copies) as section 7 describes, and leave a note in `SCMWJTT/photo/docs/HANDOVER.md` for the website session. The live site must keep working with 1.3 deliveries before it is updated (all changes are additive).
6. Update `docs/HANDOVER.md` and `README.md` at the end. Short, plain-language answers to the owner, one recommended path.

**Out of scope for 0.7:** the Features module (long-form content; "next generation", section 10), any change to the website itself, sub-groups in Working groups (there are none).

---

## 1. The workflow this version serves

```
Import › Working groups (temporary sorting) › Series and their Parts (editorial structure) › Facets (the collection's structure) › Publish
```

- **Working groups** are temporary containers for sorting. They are flat (no sub-groups). Photos are put in them, looked at, moved into Series, and the groups are deleted when sorting is done.
- **Series and their Parts** carry the editorial work. A Series has a tree of Parts, up to three levels below the Series: *Birds* (Series) › *Hummingbirds* (Part) › *Hummingbirds in flight* (sub-part). Each Series and each Part has its own write-up.
- **Facets** (the five Facet trees) build the structure of the collection: the website's Albums. Keywords imported from Lightroom are sorted into the Facets. The structure grows several levels deep as more Series are added.
- The owner's words: *"The driver is the Series and their parts; this is how the editorialising process takes place."*

---

## 2. Series and Parts

### 2.1 The model

- A **Series** has members (photos) and a tree of **Parts**.
- **Depth:** Part › Sub-part › Sub-sub-part: **at most three levels below the Series**. Creating a fourth level is refused with a plain message. **[test]**
- **Parts have names, not numbers.** No part numbers are shown anywhere. A Part's name is required (default "New part"). Internally each Part has a stable number that never changes and is never reused within its Series (for the website and the ledger).
- **Every photo added to a Series goes to the Series itself** (its outer container, shown as "Not in a part"). From there it is moved or copied into Parts.
- **A photo can be in several Parts of the same Series** (copy). Removing it from one Part leaves it in the others. Removing it from the Series removes it from every Part. **[test]**
- A photo in a Part is always a member of the Series. A photo can be a member with no Part.
- **Order:** the Series has an order of its members; each Part has its own order of its photos. Parts are ordered among their siblings. **A newly made Part goes to the top** of its level.
- Each Part has: name, **cover** (representative photo; defaults to its first photo), **summary** (one or two sentences), **write-up** (Markdown, like the Series narrative), optional date label, notes (private, never published). Optional per Part: its own Primary Facet keyword (a Part can be "Hummingbirds" under a Series "Birds"; if set it must be a descendant-or-equal of the Series' Primary Facet or in any Facet tree; it is used for the website's Album links and shown as a chip).
- Each Series keeps everything it has now (title, short name, slug, summary, narrative, Primary and Secondary Facets, supporting keywords, cover, featured, places, anchor, dates, write-up, sources, privacy, status, verified).

### 2.2 Creating, deleting

- **New Series** button in the Series module (left list header) and in the Library's Series section menu: makes an **empty** Series (title "New Series", Private, no members) and opens it. No Primary Facet is needed to create it. **[test]**
- **Delete Series** (permanently): allowed at any time, with a confirmation that names how many photos are members ("The photos themselves are not affected"). If the Series is live on a website, the confirmation also says: "It is removed from Fotografia at the next publish (visitors are redirected)". The Series ID is kept in the registry as deleted and **never reused**. Undo works until the library is closed. **[test]**
- **Retire** stays for Series you want to keep but not use.
- **Delete Part**: its photos go back to the parent level (they stay in the Series); its sub-parts move up one level. Confirmation names both counts. **[test]**

### 2.3 Rules that change

- **Short name:** up to **30 characters** (was 10). **[test]**
- **"A Series whose Primary Facet is Theme needs a rationale"** stops being a block. It becomes a warning in the Series editor and in Publish's Warnings. **[test]**
- A Series may exist without a Primary Facet (it cannot be *published* without one: unchanged, Publish lists it under Blocked).
- On thumbnails, **"Series: None" is shown in the normal muted colour** (not orange).

### 2.4 The Series module (layout)

Three panes plus the inspector:

| Pane | Contents |
|---|---|
| **Left: Series** | Search; list of Series (cover, title, short name, counts, privacy, status, globe if ticked/live). Header button **New Series**. Right-click: Open, Rename, Duplicate (structure only), Delete…, Retire, Publish on <site> / Stop publishing |
| **Middle top: Structure** | The focused Series as an **expandable tree**: the Series at the top, "Not in a part (n)", then Parts and sub-parts, each with a small cover, name and photo count. Drag a Part to reorder it among its siblings or to nest it under another Part (children move with it; three-level limit enforced). Buttons: **New part** (at the top of the level of the selected Part, or top level), **New sub-part**. Double-click or F2 renames |
| **Middle bottom: Photos** | The photos of whatever is selected in the Structure (the Series = all members; "Not in a part"; a Part = its own photos; a toggle "include sub-parts"). Thumbnail grid with the normal selection rules (section 4). Drag to reorder within a Part |
| **Right: Inspector** | The normal inspector tabs (**Details, Locate, Shoot**) acting on the photos selected in the grid, plus a **Series** tab that edits whatever is in focus in the Structure: the Series' fields, or the selected Part's fields (name, cover, summary, write-up, date label, notes, optional Primary Facet). The inspector is **not** lost when working in Series: the owner asked for this explicitly |

Moving photos (from the grid):
- **Drag onto a Part** in the Structure = **move** (taken out of the Part they were shown in, put in the target). **Ctrl+drag = copy** (kept where they were and added to the target). Drag onto the Series line = take out of the Part (back to "Not in a part").
- Right-click on selected photos (Series module only): **Move to part ›**, **Copy to part ›** (submenus showing the Part tree), **Take out of this part**, **Remove from Series…**, **Make cover of this part**, **Make cover of the Series**. Nothing else. **[test]** for move, copy, take out, remove.
- Library left panel keeps the **simple Series list** (no Part tree), as the owner asked.

### 2.5 Title maker (Details tab)

In Details, a small **Title maker** row, shown when two or more photos are selected (works in the Library and in the Series module):
- A text box ("Pelicans at Crown Point"), a tick **Number them** (on by default), and **Apply**.
- Numbered: titles become "Pelicans at Crown Point 1", "… 2", … **in the order shown in the grid** (Series or Part order in the Series module). Unnumbered: all get the same title.
- One undo step. Existing titles are replaced; the confirmation says how many photos already had a title. **[test]**
- Shortcut to pre-fill: when the photos are all in one Part, the box starts with the Part's name.

### 2.6 Publishing history per Series and Part

- The Series tab shows, per website: "Live on Fotografia since P-0003 · last changed in P-0005" or "Ticked, not published yet", from `publishes` and `publish_items`. Clicking a Publish ID opens the Publish module at that history entry.
- Part history comes from the same records (the Series record includes its Parts): "changed in P-0005" when the Series record changed and the Part's content differs. Keep it simple: show the Series' history on each Part with "(as part of the Series)".

---

## 3. Working groups

### 3.1 Stored in the library

Today Working groups live only in the window (`localStorage`). In 0.7 they move into the library (format 5) so they survive reinstalling, backups and other computers. On the first open in 0.7, existing groups from `localStorage` are copied into the library once. **[test]** (migration function, with fake stored groups)

### 3.2 Behaviour

- **Flat**: no sub-groups.
- Each group has a name, a code (G1, G2…), a **colour** and its photos. Colours come from a palette of 12 clearly different colours, assigned **round-robin to the lowest unused colour**, so the groups that exist at one time are distinguishable (colours repeat only past 12 groups). The colour can be changed (right-click › Colour).
- **On thumbnails:** the tick mark in the upper right goes (the selection frame already shows selection). In its place, **one small solid circle per Working group** the photo is in, in the group's colour (up to four circles, then "+n"). Hovering shows the group names. **[test]** for colour assignment
- Navigator › Working groups: each group with its colour dot, name and count.

### 3.3 Moving from a group to a Series

- Right-click a group: **Make a Series from this group** (creates a Series with the group's photos, title = group name, opens it in the Series module), **Add its photos to Series ›** (list of Series; photos land in "Not in a part"), Rename, Colour ›, **Delete group** (photos are not affected).
- Right-click photos in a group view: **Add to Series ›**, **Add to Part ›** (Series › Part tree, for an existing Series), **Remove from this group**.
- After photos are added to a Series from a group, a small bar offers: **"Take these n photos out of the group"** (once, not a setting). When a group becomes empty: **"G3 is empty. Delete it?"**
- Context menus stay short and depend on where you are (section 5).

---

## 4. Selection

- **Sticky selection:** the selection is kept when switching the left-panel source, the view (grid, table, map) or the module, as long as the photos still exist. It is cleared only by the owner (Select none, clicking empty space in the grid, or a new click selection). **[test]** at store level
- **Select none:** Edit › Select none, **Ctrl+D**, and a small "×" next to the selection count in the status bar.
- **Select all** (Ctrl+A) and **Select inverse** (Ctrl+Shift+I) work in the Library grid, the Series module grid and the Publish lists.
- Shift-click selects a range, Ctrl-click toggles: unchanged.
- The status bar always says "n selected" (with the ×) when anything is selected, wherever it is.

---

## 5. Context menus: short and specific

Rule: a context menu offers only what makes sense **for that object in that place**, the most-used first, at most about eight items plus at most two submenus. Rare actions live in the menu bar. The build session reviews every existing context menu against this rule; the table below is the target for the places 0.7 touches.

| Where | Right-click on | Items |
|---|---|---|
| Library grid | photos | Add to Working group ›, Add to Series ›, Classify… (opens Details at Keywords), Websites ›, Feature tags ›, Show in Explorer (folder), Remove from this Set (only in a Set view) |
| Library grid, in a Working group view | photos | Add to Series ›, Add to Part ›, Remove from this group, Add to another group › |
| Navigator | a Working group | Make a Series from this group, Add its photos to Series ›, Rename, Colour ›, Delete group |
| Navigator | a Series | Open in Series module, Select its photos, Publish on <site> / Stop publishing, Delete… |
| Series module, left | a Series | Open, Rename, Duplicate structure, Delete…, Retire, Publish on <site> |
| Series module, Structure | a Part | New sub-part, Rename, Set cover from selection, Select its photos, Delete part… |
| Series module, grid | photos | Move to part ›, Copy to part ›, Take out of this part, Remove from Series…, Make cover ›(Part / Series) |
| Hierarchies | a keyword | see section 6.4 |

---

## 6. Facets and keyword hierarchies (the Hierarchies module)

The owner: *"Facets build the structure of the collection. I need to build several levels below the main editorial content. As we add more Series, the structure will be built out."* The website's Albums are built from the Facet trees, so the structure must be easy to build, see and correct. The Hierarchies module has a lot of room and should use it.

### 6.1 Layout: all structures side by side

The module shows **three columns at once**, each a full, scrollable, searchable tree with photo counts:

| Column | Contents |
|---|---|
| **Facets** | The five Facet trees (Subject, Activity, Event, People, Theme) and Place, as collapsible sections, each in its Facet colour. This is the structure the website publishes |
| **Keywords** | Everything that is **not yet** part of the Facet structure: imported Lightroom keyword trees (today's "legacy" trees), **Subject › Unsorted** (quick keywords and flat Lightroom keywords) and any custom trees. Shown in grey until placed |
| **Places on the map (Geo)** | The Location tree (Country › Island or Region › Area › Locality › Site) with positions |

Below or beside the columns (resizable), a **Detail pane** for the selected keyword (6.3). A toolbar: search (all columns; matches label, alias, short code; shows full paths), **Expand all / Collapse all** per column, a **"Website view"** toggle (6.5), Import / Export tree files (as now).

Counts beside every keyword: photos (including sub-keywords) and Series using it. Keywords with no photos and no Series are shown faint.

### 6.2 Building and changing the structure

All of these are **one undo step** each and recorded in History:

- **New keyword** under any keyword (button, right-click, or type a path with `>` in the search box and press "Create Living things › Birds › Hummingbirds"). Existing parts of the path are reused. **[test]**
- **Rename** inline (F2 or double-click). The old label is kept as an alias.
- **Move by dragging**, within a tree or **across columns and trees**: drop *onto* a keyword = make it a child; drop *between* = reorder. Moving carries the keyword's children and **all its photo and Series assignments** with it. Moving a keyword from the Keywords column into a Facet tree is how imported keywords are sorted. **[test]** for cross-tree move with assignments, cycle prevention, Location tree accepts only Location
- **Merge**: drag with **Alt** onto another keyword, or right-click › Merge into… (picker). Photos, Series references and children move to the target; the merged label becomes an alias of the target; Facets' public ID of the merged keyword is kept in the registry and redirects (for the website, standard 6.7 withdrawn type `node`, section 7). **[test]**
- **Delete**: allowed when the keyword has no photos, no Series and no children; otherwise the menu offers **Retire** (hidden from pickers, kept on photos) or **Merge into…**. A whole branch can be deleted when nothing in it is used. **[test]**
- **Domain**: Public / Private / Internal per keyword (right-click › Visibility ›), shown by the chip style used elsewhere.
- **Multi-select** keywords (Ctrl/Shift) to move, merge or retire several at once.

### 6.3 Detail pane (selected keyword)

Full path; label; aliases; short code; **description** (the Album introduction on the website: a larger box, Markdown); cover photo (pick from its photos); domain; cross-references to other trees; counts; a strip of its photos (click opens them in the Library); the Series that use it (as Primary, Secondary or supporting); its public ID. Editing here saves on leaving each field (like Settings › Sites in 0.6.1).

### 6.4 Sorting the unplaced keywords

- The Keywords column has a header line: **"37 keywords not in a Facet yet (412 photos)"**. Clicking it filters the column to the unplaced ones with photos, largest first.
- For each unplaced keyword, right-click offers: **Place under… (picker of Facet keywords, with suggestions)**, **Merge into… (picker)**, **Make it a top-level keyword of Subject / Activity / Event / People / Theme / Place ›**, Rename, Delete (unused only).
- **Suggestions**: Facet keywords with the same or a similar label or alias (case-insensitive, singular/plural, spelling distance ≤ 2), shown first in the pickers with their path. **[test]** for the matching rule
- Photos whose only keywords are unplaced count as "not classified" in Library › Needs attention.

### 6.5 Website view

A toggle that shows each Facet tree **as the website will show it** for a chosen site: only Public keywords with at least one photo that would publish there; counts of publishable photos and Series; keywords without a description marked (the website shows the description as the Album introduction). This lets the owner build and check the Album structure before publishing. It uses the same eligibility rules as Publish (`selectContent` and `buildRecords`), not a second copy. **[test]** that the counts equal those in a built delivery

### 6.6 Working from the Series side

- In the Series tab, the Primary Facet and Secondary pickers can **create** keywords by path (as now) and offer **"Show in Hierarchies"**.
- In the Hierarchies Detail pane, the Series list for a keyword opens the Series in the Series module.

### 6.7 What stays

Cross view and Tidy-up report stay, as tabs at the top of the module (Structures | Cross view | Tidy-up). Tree file import and export (JSON and Lightroom outline) stay unchanged.

---

## 7. Web Content Standard 1.3 (additive)

Change both copies identically; the live site must keep working before it is updated.

| Change | Detail |
|---|---|
| **Part tree** | In `series.json`, each Part gains `id` (stable within the Series, e.g. `p3`), `parent` (`null` or a Part id), `name`, `summary`, `writeup` (Markdown), `order` (among siblings), `depth` (1–3), and keeps `no`, `label` (= name), `representative`, `members`, `count`, `position`, `dates` for 1.2 sites. A Part's `members` lists only its own photos (not its sub-parts'); `count` includes sub-parts |
| **Photos in several Parts** | In `photos.json` › `series[]`, each entry gains `parts: ["p3", "p7"]` (all Parts of that Series the photo is in; empty when it is in no Part) and keeps `part` (= the first Part's `no`, or 1) for 1.2 sites |
| **Not in a part** | Series members in no Part are listed in the Series' `members` as before; 1.2 sites show them in part 1 |
| **Merged keywords** | `withdrawn.json` gains `{ "type": "node", "id": "subj-0142", "into": "subj-0098" }` so Album addresses of merged keywords redirect |
| **Change log** | 1.3 entry |

The 0.7 session also adds a note to `SCMWJTT/photo/docs/HANDOVER.md`: "Standard 1.3: Part tree, photos in several Parts, merged-keyword redirects; the site still works unchanged; update the Series page to show the Part tree with write-ups" (website session's job, not 0.7's).

---

## 8. Library format 5 (adds only)

| Addition | Purpose |
|---|---|
| `series_parts`: `parent_id`, `sort_order`, `summary`, `writeup`, `date_label`, `primary_node_id`, `deleted` | Part tree and its text. `part_no` stays as the stable number |
| `series_part_members (id, part_id, photo_id, sort_order, UNIQUE(part_id, photo_id))` | A photo in several Parts, with order per Part |
| `series.deleted` (and registry entry kind `deleted`) | Permanent delete keeps the ID reserved |
| `working_groups (id, code, name, color, created_at, sort_order)` and `working_group_members (group_id, photo_id, UNIQUE)` | Working groups in the library |
| `nodes`: nothing new beyond what exists, unless merge redirects need `merged_into` | Merge redirects |

**Migration of existing Series parts** **[test]**:
- A Series with only part 1 and no label: all members are "Not in a part" (no Part is created).
- Otherwise each existing part becomes a top-level Part named by its label (or "Part n" if it had none), in part-number order, with its cover and notes; `series_members.part_no` becomes rows in `series_part_members`.
- `series_members.part_no` stays in the table (not used by 0.7 code except to migrate).

**Backup and undo:** the new tables join the normal backup export and the undo system (they are content: photo modified times follow the existing rule, except `working_group_members`, which is not content, like `photo_sites`).

---

## 9. Build stages (inside the one session)

| Stage | Contents | Done when |
|---|---|---|
| A | Library format 5 and migrations; engine for the Part tree, multi-Part membership, delete Series/Part, rules in 2.3; Working groups in the library; standard 1.3 records (`buildRecords`) | Engine tests pass, including migration of a 0.6 library and an unchanged 1.2 site reading a 1.3 delivery (the site's own sample-based test in `SCMWJTT/photo/scripts/test.mjs` passes with a regenerated `samples/`) |
| B | Series module (2.4), title maker (2.5), publishing history (2.6), selection (4), Working groups on thumbnails and navigator (3), context menus (5) | Screenshots of each screen |
| C | Hierarchies module (6) | Screenshots; cross-tree move, merge, delete, suggestions and Website view tests |
| D | Regenerate `samples/` (both repositories), docs, HANDOVER, README, release `Facets-Setup-0.7.0.exe` | Installer on the release page |

---

## 10. Next generation (not in 0.7): Features

Recorded from the owner's notes so it is not lost; to be specified after the Atlas, Gallery and keywording are right on the website.

- A **Features** tab in the inspector and a Features list; Features are **grouped by Facet**.
- **The text drives a Feature**: a title, a blurb and up to three levels of headings, like a Word document. Images and other content are secondary.
- Images: some general to the Feature, others tied to a particular section of the text, each with a short caption, so the website knows where to place them.
- Illustrations and video: represented as objects in Facets and stored elsewhere (to be decided).
- Until then, 0.6's simple Feature tags stay as they are.

---

## 11. Owner's decisions behind this document (5 Dec 2026)

| Decision | |
|---|---|
| Working groups have **no sub-groups**; the Birds › Hummingbirds › In flight example in the notes is a Series with Parts | |
| Parts: at most **three levels** below the Series; names, not numbers; newest at the top | |
| A photo **can be in several Parts** of one Series | |
| **Delete Series permanently** is wanted (some Series start badly and are redone) | |
| Facet and keyword hierarchies come **in 0.7**, because the website's Albums depend on them; Features move to the next generation | |
| Context menus must be thoughtful for where they are, not overdone | |
| The inspectors must be available while working in the Series module | |
