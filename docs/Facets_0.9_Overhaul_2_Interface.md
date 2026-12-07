# Facets 0.9, Overhaul 2: Interface clean-up

> **Second brief for 0.9.** Read it together with `Facets_0.9_Overhaul_1_Collections_and_Stories.md` (Overhaul 1). Overhaul 1 sets the names and the structure; this document sets how the interface works.
> Owner's notes of 7 December 2026, checked against the code at 0.8.0. © Cynmark Systems Limited.

Version 1.0 (draft for build), 7 December 2026.

---

## 0. Session brief

1. Read `docs/HANDOVER.md`, then Overhaul 1, then this document.
2. **Words.** This document uses the **current names** (Series, Part, Not in a part) because the owner wrote his notes that way. When building, apply Overhaul 1's renaming everywhere: Series → **Collection**, Part → **Story**, "Not in a part" → **Not in a Story**, `SER-12` → `COL-12`.
3. Where this document and Overhaul 1 differ, **this document wins** on the interface and on the two points listed in section 11.
4. Same rules as always: never break a library (migrations only add), permanent IDs never change, one complete installer, tests for every **[test]**, screenshots of every changed screen, update HANDOVER, README and CLAUDE.md.
5. Principle from Overhaul 1 §12.5: **remove before adding.** Every screen should end up simpler than it is now.

---

## 1. The frame every module follows

Every module uses the same three panes:

| Pane | Job | Rule |
|---|---|---|
| **Left: Select** | What you are working on: a list, a tree, a set of choices | Picking something here decides what the middle shows. Nothing is edited here except order and names (drag, rename) |
| **Middle: Work** | Where the module's work gets done: the photos, the map, the tree, the request | The module's own work only |
| **Right: Inspector** | Edit anything in the system that relates to what is selected, from any module | The same Inspector everywhere (section 5). The module decides which Inspector tabs show by default |
| **Bottom: Status bar** | What is selected, what is being edited, what is running | Section 7 |

Status of each module against the frame:

| Module | Left | Middle | Right | Change needed |
|---|---|---|---|---|
| Library | Navigator | Grid, table, single | Inspector | Fits. Tidy only |
| Map | Navigator | Map | Inspector | Fits. Add search (section 8) |
| **Series** | Series list | Structure **above** photos | Inspector | **Rebuild (section 4)**: the Structure moves to the left pane |
| Hierarchies | (none) | Full-width columns and its own Detail pane | (none) | Later step: trees on the left, columns in the middle, keyword details in the Inspector |
| Editorial | Requests | Review | (none) | Later step: Inspector shows the object being reviewed |
| Publish | Sites | This publish | (none) | Later step: Inspector shows the item picked in a list |
| Registry | (none) | Table | (none) | Later step |

This build does **Series** and the **Inspector** completely. Hierarchies, Editorial, Publish and Registry move to the frame in a later step; nothing in this build may make that harder.

---

## 2. Thumbnails: what they can show

### 2.1 The tile as built (the owner's screenshot)

```
 [pin] [Location entry] POSP [lock] [dashed tag] [globe+amber dot] (orange ring)   ▼ red triangle
 |                         photo                                              |
 Untitled                                              (0)  ≡2  ●
 POSP-00045
 Series: SER-3: St Clair
```

| Seen | Meaning | Can it be switched off? |
|---|---|---|
| Pin | Has a map position | Yes (Position) |
| Pin with tick | Has a Location entry | Yes |
| POSP | Shoot code | Yes |
| Lock | Private (photo, its Shoot or a Private Series) | Yes |
| Dashed tag | Internal or unreviewed tags | Yes |
| Globe with amber dot | Live on a website and changed since publish | Yes (Websites) |
| Orange ring | Missing required fields | Yes |
| Red triangle (top right) | Working group, in the group's colour | **No** |
| Untitled / POSP-00045 / Series line | Footer lines 1 to 3 | Yes (choose up to three) |
| (0) | Keyword count (yellow when zero); click opens Keywords | **No** |
| ≡2 | In 2 Sets; click to jump to one | **No** |
| Grey dot | Status (draft, ready, published, withdrawn) | **No** |

**Problems found in the code**
- The option **"AI proposals pending"** in Thumbnail display has no icon behind it. It does nothing. **[test]**: every option in the dialog draws something.
- The keyword count, Sets count, status dot and Working group triangles cannot be switched off.
- The **Series module uses its own tile** with a fixed look (Cover, Part cover, Key, Featured star, groups, title and part names). It ignores the Thumbnail display settings.
- The "Series" icon exists for the icon bar but is never drawn on a tile.

### 2.2 Everything a tile could show

The owner's rule: **the more the merrier, but chosen in Settings.** Below is every item Facets has the data for. "Now" = exists at 0.8.

**Identity**
| Item | Shows | Now |
|---|---|---|
| Title | Title, or "Untitled" | Footer |
| Photo ID | `POSP-00045`, or raw key if none | Footer |
| Raw key | `20121227-GZ3A6486` (+ variant) | Footer |
| Published name | The file name used on websites | New |
| Variant | `v2` badge | Icon |
| File name and folder | Where the JPEG is | New (hover only) |

**Description**
| Item | Shows | Now |
|---|---|---|
| Caption | First line of the caption | New |
| Alt text present | Small "ALT" mark, red when missing | New |
| Note present | Small note mark | New |
| For writers | Mark when the photo has a brief or "What's in it" identities | New |
| Rating | Stars, click to set | Option |

**Classification**
| Item | Shows | Now |
|---|---|---|
| Keyword count | (n), not counting Location | Always on |
| Facet dots | One small coloured dot per Facet the photo has a keyword in (Subject, Activity, Event, People, Theme, Place) | New |
| Entries of one Facet | e.g. "Hummingbirds, Copper-rumped" | Footer (one line per Facet) |
| Unreviewed tags | Dashed tag | Icon |
| People | Shows identifiable people | Icon |

**Location**
| Item | Shows | Now |
|---|---|---|
| Position | Pin / needs position / withheld | Icon |
| Location entry | Pin with tick | Icon |
| Location path | "Trinidad › Port of Spain › St Clair" | Footer |
| Elevation | "312 m" | New |
| Position source | Camera, placed by hand, from Location entry | New (hover only) |

**Membership**
| Item | Shows | Now |
|---|---|---|
| Shoot | Code badge, or "POSP · Port of Spain" line | Icon and footer |
| Series | Series line `SER-3: St Clair`, or titles | Footer |
| **Parts** | "Birds › Hummingbirds", or "Not in a part" | Series module only. **New for every module** |
| Sets | ≡n | Always on |
| Working groups | Triangles | Always on |
| Selection buffer | Small mark when the photo is in a saved selection (section 6) | New |

**Roles inside a Series** (Series module, or anywhere when one Series is in view)
| Item | Shows | Now |
|---|---|---|
| Series cover | "Cover" | Series module only |
| Part cover | "Part cover" | Series module only |
| Key photo | "Key" | Series module only |
| Featured | Star | Series module only |
| In several Parts | "×3" | New |

**Publishing**
| Item | Shows | Now |
|---|---|---|
| Websites | Globe: ticked, live, changed, to be removed | Icon |
| Will publish | Tick when the photo is in a published Part of a published Series (section 4.1) | New |
| Status | Dot: draft, ready, published, withdrawn | Always on |
| Changed since export | Mark | Filter only. New on tile |
| Private | Lock | Icon |

**Problems**
| Item | Shows | Now |
|---|---|---|
| Missing fields | Orange ring | Icon |
| Offline | File not found (drive not connected) | Icon |
| No thumbnail yet | Grey tile | As now |

**Camera and file**
| Item | Shows | Now |
|---|---|---|
| Capture date | Date and time | Footer |
| Camera settings | 100 mm · f/8 · 1/250 s · ISO 200 | Footer |
| Camera and lens | Body and lens names | New |
| Size | 6000 × 4000, orientation | New |
| Imported / modified | Dates | New (hover only) |

### 2.3 Where items go on a tile (zones)

| Zone | What goes there | Notes |
|---|---|---|
| **Top-left icon row** | Status icons (position, Shoot, lock, tags, people, globe, ALT, Facet dots…) | Fixed order, as now |
| **Top-right** | Working group triangles, selection-buffer mark | |
| **Bottom-right of the image** | Series roles: Cover, Part cover, Key, Featured, ×3 | Over the image, small |
| **Footer lines** | Up to **four** lines (now three) | Any text item above |
| **Footer indicators** | Stars, (n) keywords, ≡ Sets, status dot | Each one switchable |
| **Hover card** | Everything **not** shown on the tile, after a short pause (about half a second) | Switchable; the owner chooses which items it lists |

### 2.4 Settings: Thumbnail display

- **One display profile per place**: Library grid, Series module, filmstrip and single-view strip, Map strip, Publish and Editorial thumbnails. Each module draws the **same tile** from its profile (the separate Series tile goes). **[test]**
- Each profile has: size, the zone contents (section 2.3, a tick list per zone), up to four footer lines, the indicators, the hover card on or off and what it lists.
- **Presets** (built in, then copied and edited): Clean (title, stars) · Cataloguing (as now) · Locating · **Editorial** (title, caption line, ALT, For writers, Parts) · **Publishing** (globe, will publish, status, missing, private) · **Everything**. The owner can save his own presets.
- The **View › Thumbnails** menu and the eye button keep switching presets for the current module.
- The **Icon legend** and the **icon bar** are built from the same list, so they always match the tile.

---

## 3. Context menus

### 3.1 As built

| Where | Items now | Notes |
|---|---|---|
| Photo in Library | 9–10 | Add to Working group, Add to Series, Classify, Websites, Feature tags, Editorial request, Export, Show in Explorer, (Remove from this Set) |
| Photo in a Working group | 5 | Different list: Add to Series, Add to Part, Remove from group, Add to another group, Editorial request |
| Photo in Series module | 7–8 | Move to part, Copy to part, Take out of part, Remove from Series, Key photo, Editorial request, Make cover |
| Series (Series list) | 8+ | Open, Rename, Duplicate structure, Editorial request, Delete, Retire, Websites |
| Part (Structure) | 8 | New sub-part, Rename, Set cover, Select its photos, Feature on/off, Editorial request, Delete |
| Series (Navigator) | 4 | Open in Series module, Select its photos, … Delete |
| Working group (Navigator) | 6 | Make a Series, Add to Series, Rename, Colour, Delete |
| Set, Shoot, keyword, tree, site | 3–8 each | |
| Keyword (Hierarchies) | 9–10 | |

The menus are short (0.7 rule kept), but the **same photo gets three different menus** in three places, "Add to…" is spread over several items, and Feature tags are now out of date (Features are Parts since 0.8; Overhaul 1 makes them Feature Stories).

### 3.2 Rules
1. **At most eight items** at the top level; more goes into a submenu.
2. **Same order everywhere**: heading › actions for *this place* › Add to › Describe and classify › Publishing › Editorial › Show/reveal › separator › Remove/Delete (last, red).
3. **The same photo menu everywhere**, plus a short block of actions that only make sense in the current place. A photo should never lose an action because of where it is shown.
4. Every action that opens an Inspector tab says which one (e.g. "Keywords…").

### 3.3 The photo menu (everywhere)
```
24 photos
── this place (only what applies) ──────────
  Move to part ›      (Series module)
  Copy to part ›      (Series module)
  Take out of this part   (Series module, a Part shown)
  Make cover ›  /  Key photo   (Series module)
  Remove from this group / this Set
── always ──────────────────────────────────
  Add to ›   Working group › · Series › · Part › · Set ›  · New Series from these… · New Part from these…
  Describe and classify ›   Describe… · Keywords… · Locate… · Copy fields · Paste fields
  Websites ›
  Editorial request…
  Remember this selection        (section 6)
  Export…  ·  Show in Explorer
─────────────────────────────────────────────
  Remove from Series…     (Series module)
```
When the "this place" block is long, it is grouped into one submenu so the total stays at eight.

### 3.4 Other menus
- **Series row (left pane)**: Open · Show photos in Library · Rename… · New part · Websites › · Editorial request… · More › (Duplicate structure, Retire…) · Delete…
- **Part row (left pane)**: New sub-part · Rename (F2) · Make a Part from › (these photos / a keyword / a Working group: Overhaul 1 §8) · Select its photos · Feature on/off · Websites › (publish this Part) · Editorial request… · Delete part…
- **"Not in a part" header**: Select all · New Part from these… · Make Parts from keywords… (Overhaul 1 §8)
- **Working group, Set, Shoot, keyword, tree, site**: same order rule; no new items except "Remember as selection" on groups and Sets.

---

## 4. The Series module (rebuild)

### 4.1 Rule: only Parts publish
**Any publishable work must be inside a Part.** The Series' outer layer ("Not in a part") is a **holding area** for content still being sorted.
- A photo in "Not in a part" is **never published**, even when the Series is.
- A photo publishes when it is in at least one **published Part** of a **published Series**. **[test]**
- The Series page itself still publishes: title, summary, narrative, cover, and links to its Parts. Its cover must be a photo that is in a Part. **[test]**
- Publish lists photos left in "Not in a part" of a published Series under **Warnings** ("12 photos are not in a part and will not publish"), not Blocked.
- Migration: an existing published Series whose photos are not in any Part gets **one Part made for it** named after the Series, holding those photos, published, with the Series' slug path kept, so the next publish changes nothing visible. **[test]**

This changes Overhaul 1 §6.2 (see section 11).

### 4.2 Left pane: Series and their Parts
- The Series list stays grouped by Primary Facet, with search and **New Series**.
- Each Series row has a **caret** that opens its Parts as a tree under it (three levels, as now). Each row shows: cover thumbnail, name, photo count, Primary Facet mark (Overhaul 1 §11), Feature mark, publish state.
- The Series row also shows a one-line summary of what it holds: `142 photos · 6 parts · 18 not in a part · Ready`.
- **"Not in a part"** is the first child of every open Series, with its count.
- **Reorder and nest Parts here** by dragging (before / into / after, as the Structure does now). Alt+Up / Alt+Down moves the Part in focus. F2 renames. Delete deletes (with the usual question).
- Photos can be **dropped on a Part row** here (move or copy, section 4.4).
- The Structure panel above the photos is **removed**; the left pane replaces it.

### 4.3 Middle pane: what it shows

| Clicked on the left | Middle shows |
|---|---|
| **A Series** | **"Not in a part" at the top**, then **every Part** as a collapsible section, sub-Parts as indented sections inside their parent. This is the sorting view: move and copy freely between all of them |
| **A Part** | **Only that Part's photos.** Its sub-Parts appear as collapsible sections under its own photos |
| **"Not in a part"** | Only the photos in no Part |

Each section header: caret, cover thumbnail, path ("Birds › Hummingbirds"), count, Primary Facet mark, publish state, and a **Select all** tick. Headers are drop targets too.
- **Expand all / Collapse all** buttons. Open or closed is remembered per Series. The owner chooses whether "Not in a part" starts open or closed.
- A photo in several Parts appears in **each** section. Selecting it in one section outlines its other copies.
- Empty Parts show a short "Drop photos here" line, so they can still be filled.
- Reordering photos inside a section by dragging stays as now.

### 4.4 Moving and copying (Windows conventions)

| Action | Result |
|---|---|
| Drag | **Move** (out of the section it came from, into the target) |
| **Ctrl** + drag | **Copy** (stays where it was, also goes into the target) |
| **Shift** + drag | Move, even where the default would be copy |
| **Right-drag** | On release, a small menu: Move here · Copy here · Cancel |
| Drag from outside the Series (Library, Working group, Map) | Adds to the Series, into the section dropped on |
| Ctrl+X / Ctrl+C, then Ctrl+V on a section | Move / copy the selected photos into the section in focus |
| Esc during a drag | Cancel |

- The drag badge shows what will happen and how many: **"Move 12"** or **"Copy 12"**, and changes live when Ctrl or Shift is pressed. **[test]** for the rules (not the drawing).
- Drop into "Not in a part" = take out of the Part they came from.
- Every move and copy is one Undo step, and the status bar shows it (section 7).

### 4.5 Right pane
The Inspector (section 5). With nothing picked in the grid, its **Series** tab edits the Series or the Part clicked on the left. With photos picked, the other tabs edit the photos and the Series tab stays on the Series or Part (as 0.5 decided).

---

## 5. The Inspector

### 5.1 The problem
Four tabs (Details, Locate, Shoot, Series) with **Details** doing far too much: Describe, Websites, Features, Quick keywords, Classify and For writers in one long page. Above the tabs sits a bar ("Editing 1 photo", "Editing the whole Series") that the owner wants gone.

### 5.2 Inspectors are separate, optional tabs
Each Inspector tab is a small, self-contained panel. Facets keeps a list of them; the owner chooses which show.

| Inspector | Holds (from today's tabs) | Works on |
|---|---|---|
| **Describe** | Title, caption, alt, note, title maker, rating, flags | Photos |
| **Keywords** | Quick keywords, Classify by Facet, keyword paths | Photos |
| **Locate** | Map, coordinates, paste and search (section 8), elevation, location state, Location entry, position on websites | Photos |
| **Series** | Photo: its Series and Parts. Series module: the Series or Part editor | Photos / Series / Part |
| **Shoot** | Shoot, Photo IDs | Photos |
| **Websites** | Site ticks, live and changed state, Feature Parts | Photos |
| **Writers** | "What's in it" identities, brief | Photos |
| **Camera** | Camera, lens, settings, size, file path, dates, variant | Photos (read only) |
| **History** | Changes to the selected photos | Photos |
| **Preview** | Large preview with arrows | Photos |
| Later | SEO, Keyword (Hierarchies), Request item (Editorial), Publish item, ID record (Registry) | Their module's object |

**[test]**: every field in today's Details, Locate, Shoot and Series tabs is in exactly one Inspector.

### 5.3 The tab bar
- **Small, neat text tabs**, sized to their words (no stretching). The selected tab is clearly marked (bright text and an underline).
- **Unused space stays blank.** No filler.
- At the end, a small **+** opens the list of all Inspectors with ticks (show / hide). The same list is in **View › Inspectors**.
- Drag tabs to reorder. Right-click a tab: Hide · Move left / right · Reset to module default.
- If the tabs do not fit, a **»** at the end lists the rest. No wrapping, no scrolling tab bar.
- **Each module remembers its own tabs and order.** Defaults:

| Module | Default tabs |
|---|---|
| Library | Describe · Keywords · Locate · Series |
| Series | Series · Describe · Keywords · Locate |
| Map | Locate · Describe |
| Editorial | Writers · Describe |
| Publish | Websites |

### 5.4 Removed
- The bar above the tabs ("Editing 1 photo", "Editing the whole Series"). Its message moves to the status bar (section 7). The small head with thumbnails of what is selected stays.

---

## 6. Selections that are not lost

### 6.1 Rules
1. The selection is **one selection across all modules.** Moving between modules, views and Sources keeps it. **[test]**
2. **Window and panel resizing never change the selection**, and the grid keeps the photo in focus (or the first selected) in view after a resize. **[test]**
3. A filter that hides selected photos does not unselect them. The status bar says "24 selected · 3 hidden".
4. A selection is cleared only by the owner (Ctrl+D, clicking empty space, Esc). Even then it goes into the buffer and can be brought back.

### 6.2 The selection buffer
- Facets keeps the **last five selections of two or more photos**. A selection enters the buffer when it is replaced by a different one, or when the owner moves to another place. The same set of photos is never listed twice.
- Click **"24 selected ▾"** at the bottom left to open the buffer. Each entry: count, three small thumbnails, where it was made ("Series: St Clair › Birds", "Working group G3"), and the time.
- Click an entry to **restore it**. If its photos are not in view, Facets offers "Show these photos" (the existing Selection source).
- **Pin** an entry (★) so it never drops off. Pinned entries do not count toward the five.
- **Save as Set…** makes a pinned selection permanent.
- **Remember this selection** (photo menu, section 3.3) pins the current selection at once.
- Shortcut: **Ctrl+Alt+Z** brings back the previous selection (the build session checks it clashes with nothing).
- The buffer is kept per library and survives closing Facets.
- The Back button (0.8) is unchanged. Back is about places; the buffer is about selections.

---

## 7. The status bar

Left to right, small and quiet:

| Part | Shows | Example |
|---|---|---|
| **Selection** | Count, hidden count, buffer menu ▾, × to clear | `24 selected · 3 hidden ▾ ×` |
| **Scope** | What is shown and how many | `Series: St Clair › Birds · 38 photos` |
| **Editing** | What the Inspector is changing (replaces the bar above the tabs), muted | `Editing: 24 photos` · `Editing: Part Birds › Hummingbirds` |
| **Module line** | One fact about the module | Series: `18 not in a part` · Publish: `3 blocked` · Map: `112 without position` |
| **Last action** | The last change, with Undo | `Moved 12 photos to Hummingbirds · Undo` |
| (space) | | |
| **Tasks** | Import, thumbnails, publishing progress, as now | |
| **Library** | Name (path on hover) | |
| **?** | Shortcuts | |

- The "Take these photos out of the group" offer (0.7) shows in the Last action spot.
- Messages that now pop up as toasts and vanish are also kept in the Last action spot until the next one; clicking it lists the last ten.

---

## 8. Maps

### 8.1 Positions from Google Maps
In the **Locate** Inspector and on the Map, with photos selected, **paste a position** (Ctrl+V, or the **Paste position** button, which now reads the Windows clipboard as well as Facets' own). Facets reads all of these: **[test]** for each format
- `10.652, -61.441` (Google Maps: right-click a spot, click the numbers to copy them)
- A Google Maps link: `…/@10.6521,-61.4410,17z`, `…!3d10.6521!4d-61.4410`, `…?q=10.6521,-61.4410`
- A short share link `maps.app.goo.gl/…` (Facets follows the link online to find the position)
- Degrees, minutes, seconds: `10°39'07.6"N 61°26'27.6"W`
- Plus codes, e.g. `JG2R+…` (later, if simple)

Facets shows the pasted point on the map, places the selected photos there, and says so in the status bar with Undo. Photos that already had a position: Facets asks once before replacing.

### 8.2 Search on the map
A **search box** on the Locate map and the Map module. One list of results, in this order:
1. Your **Location entries** and **Place** keywords
2. Your **Series and Parts** that have positions
3. **Places on the open map** (OpenStreetMap's free search, Nominatim: searched only when Enter is pressed, results cached, used within its fair-use rules)

Picking a result centres the map and drops a temporary search pin, with buttons: **Place selection here** · **Make a Location entry here** · Close.

### 8.3 Later (not this build)
Facets' own maps from open map data (for example MapLibre with an OpenStreetMap basemap kept as one file): its own style and colours, works offline, and the same map can be used on the website. Discussion only.

---

## 9. Smaller clean-ups found in the code

- Remove the dead "AI proposals pending" icon option, or give it an icon when that feature exists.
- Rename the icon "Has a Location entry" consistently (it shows a pin with a tick; it is not the Place Facet).
- "Feature tags" in menus and the Details tab: replaced by Feature Parts (Overhaul 1 §7). Remove the old wording.
- Series module: clicking empty space no longer loses work, because the selection goes into the buffer (section 6).

---

## 10. Tests to add

- Every Thumbnail display option draws something; the Series module uses the shared tile.
- Photo menu has at most eight top-level items in every place; the "always" block is identical everywhere.
- Only photos in a published Part of a published Series publish; "Not in a part" never does; Series cover must be in a Part; migration makes one Part for Series without Parts and keeps the addresses.
- Move / copy / Shift / Ctrl+X-C-V rules between sections.
- Every field of the old tabs is in exactly one Inspector; module tab sets are remembered.
- Selection survives module change, view change, resize and filtering; the buffer keeps five, ignores duplicates, keeps pinned entries, survives a restart.
- Every position format in section 8.1.

---

## 11. Where this changes Overhaul 1

| Overhaul 1 | This document |
|---|---|
| §6.2: "An unpublished Story's photos still publish through the Collection" | **Only photos in a published Story publish.** "Not in a Story" is a holding area and never publishes (section 4.1) |
| §11: the Structure tree with Facet marks in the Collections module | The Story tree moves to the **left pane**; the Facet marks go there (section 4.2) |

---

## 12. Questions for the owner before building

1. Series page cover: must it come from a photo in a Part (proposed), or may it be any member?
2. Should a published **Part** also need a Primary Facet before it publishes, or only a warning (Overhaul 1 says warning)?
3. "Not in a part" section: open or closed by default?
4. Selection buffer: five entries enough, or more?
5. Status bar "Last action with Undo": wanted, or too busy?

---

## 13. Decisions (7 December 2026, owner's notes)

| Decision |
|---|
| Every module follows Left: select · Middle: work · Right: Inspector, with a useful status bar |
| Thumbnails: everything Facets knows can be shown, chosen per module in Settings, with presets and a hover card |
| Context menus: one photo menu everywhere plus a short block for the current place; eight items at most |
| Series module: Series expand into their Parts on the left; clicking a Series shows all Parts as collapsible sections with "Not in a part" at the top; clicking a Part shows only it; Parts reorder on the left; standard Windows move/copy |
| **Only Parts publish**; the Series' outer layer is a holding area |
| Inspectors are separate optional tabs, small and neat, chosen from View › Inspectors or +; each module remembers its own |
| The "Editing…" bar goes; its message moves to the status bar |
| The selection is kept across the whole app; the last five selections are kept in a buffer at the bottom left, with pin and Save as Set |
| Maps: paste positions from Google Maps in any common form; search the map (own places first, then OpenStreetMap); own maps later |
