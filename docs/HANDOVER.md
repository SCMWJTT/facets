**CURRENT RELEASE: 0.15.0 (13 Dec 2026), section 10.22: Map Group, Story Icon, Story Bar, Map Inset → Map Group, Make the map set, the Comparison Pair; IO Standard 0.4; Editorial Exchange 1.5. No new library format. NEXT: the owner's acceptance on io.cynmark.app (spec §J; the site team builds IO Standard 0.4 §2 to §8), then spec §I (an Image Object without its page).** Before it 0.14.0 (13 Dec 2026), section 10.21: the Collection tick is permission only ("Allowed on"); each Story and Image Object chooses its own sites (library format 12, `object_sites`); Kept Image Objects; Words view, box fixes and the Text box (IO Standard 0.3). NEXT: 0.15.0 from `docs/Facets_0.15_Spec.md` (written 13 Dec 2026 while the owner tests 0.14): Map Group, Story Icon, Story Bar, Map Inset linked to a Map Group, Make the map set, the Comparison Pair (added 13 Dec 2026 at the owner's request, so every type of the original set can be tested), words through Editorial Exchange 1.5; site contract `docs/IO_Standard_0.4.md` + `docs/io/v0.4.example.json`. An Image Object without its page follows after it.** Before it 0.13.0 (13 Dec 2026), section 10.19: publish job status, key checks, posters and drawing (IO Standard 0.2), words for Image Objects (Editorial Exchange 1.4). Image Objects: 0.12.0 (12 Dec 2026) built IO Standard 0.1 (section 10.17). The working subset is [IO Standard 0.1](IO_Standard_0.1.md) with [the example](io/v0.1.example.json) and the build spec [Facets_0.12_IO_Build_1.md](Facets_0.12_IO_Build_1.md). The [Image Object Standard 1.0 draft](Image_Object_Standard.md) and its two implementation notes are the long-term direction only; the nine-type brief is historical. Web Content Standard stays 1.6.

**Read this file first, then `docs/Facets_Requirements.md` (the original brief).** This file records what has been built, every decision that changes or extends the brief, how to build and release, and what comes next. When the two disagree, this file wins: it is newer.

**CURRENT RELEASE: 0.12.1 (13 Dec 2026; R2 upload fix, end of section 10.17). 0.12.0 (12 Dec 2026; section 10.17: Image Objects build 1, library format 11). Before it 0.11.0 (11 Dec 2026; section 10.16: publishing rebuilt around orders and jobs, library format 10). Earlier: 0.10.4 (10 Dec 2026; section 10.14: publish logs, website build status, Details panel; fix for flattened Feature text)**. 0.10.3 (section 10.13: the Publish job queue, warn never block; library format 9). Before it 0.10.1–0.10.2 (sections 10.11–10.12). 0.10.0 (9 Dec 2026), built in ONE build from `docs/Facets_0.10_Spec.md` (the owner asked for one or two stages; Build 1 and Build 2 were merged). See section 10.10.** Library format 8; standards: Editorial Exchange 1.3, Editorial Approach Guide 1.0, Web Content 1.6, Feature 1.2 (note). **NEXT:** the owner's acceptance test of section 12 of the spec on *Birds of Trinidad and Tobago* (identities from `website/editorial/identities.csv`, then the Mot Mot pilot through Claude, then publish), then his notes decide 0.11 (spec §11: more Perspectives, branching, split/merge/promote). The site's small 1.6 update is `docs/10_Site_Update_for_Standard_1.6.md` in `SCMWJTT/photo` (PR #2 there holds the standards copy and samples).

**0.9 is complete (0.9.0, 7 Dec 2026).** Build 1 (0.9.0-a) changed the model; Build 2 (0.9.0) changed the interface (section 10.8). **Next:** the owner uses 0.9.0 on his library and publishes to Fotografia for the first time (after the website session has brought the site to standard 1.5); his notes decide the next build. Loose ends Build 2 left are listed in section 10.8.

Last updated: 13 December 2026: **0.15.0 released (section 10.22)**. Before that: **0.14.0 released (section 10.21)**. Before that: **0.13.0 released (section 10.19)**. Before that: 0.12.1 released; 0.13 planned (section 10.18). Before that: 12 December 2026: release **0.12.0**, Image Objects build 1 (section 10.17). Before that: 11 December 2026: 0.11 publishing plan agreed (section 10.15); current release **0.10.4** (section 10.14). Before that: 9 December 2026, after release **0.10.0** (section 10.10). Before that: 7 December 2026, after release **0.9.0** (0.9 Build 2: every module in the three-pane frame, small separate Inspector tabs, one shared thumbnail with display profiles per place in Settings › Thumbnails, the Collections module rebuilt, one photo menu everywhere, the selection buffer, the new status bar, map paste and search, "will publish" instead of photo ticks).
© Cynmark Systems Limited.

---

## 1. The owner and how to work with him

- The owner (Wilmark, Cynmark Systems Limited, Trinidad and Tobago) is **not a programmer**. Keep answers **short and in plain language**. Give one recommended path, not a list of alternatives. No jargon (say "the right-hand panel", not "the inspector component").
- He **never runs anything from npm or a terminal**. Every deliverable is a Windows installer, `Facets-Setup-x.y.z.exe`, sent to him as a file.
- He tests by using the app on his own photo library (Trinidad and Tobago nature, agriculture and culture photos, shot 2013 onward on a Canon 5D Mark III, edited in Lightroom). His workflow is **Filter → Lightroom → Facets → website (Natura, natura.cynmark.app)**.
- **Never break an existing library.** Migrations only add (new tables, new columns, new rows). Every upgrade makes a backup first. Older libraries must open in newer versions.
- **Never change image files.** Facets reads JPEGs; the only files it writes beside them are `.xmp` sidecars, and only when asked.
- **Never change the Legend repository** (`SCMWJTT/legend`). It is reference material only. Facets installs and runs beside Legend without affecting it.
- He follows his workflow rather than the stage numbers in the brief, and he says so. Build what he asks for, in the order he asks, and keep the stage plan (section 9 below) updated.
- When a request is ambiguous and the choice matters (for example writing into files vs. sidecars), ask one short question with a recommendation. If he says "go ahead" without answering, use the recommendation and say which one you used.

---

## 2. Status at a glance

| Version | Date | What it delivered |
|---|---|---|
| 0.1.0 | Nov 2026 | Stage 1, Foundation: schema, import, grid/table/single views, tiles, icon legend, menus, installer, CI |
| 0.2.0 | Nov 2026 | Stages 2 and 3: Sets, Shoots, Photo IDs, five Facet trees, Hierarchies workspace, Classify, tree JSON/outline import–export, Series (records, editor, workspace, overlap warning, Series tab, Apply Series keywords), Registry |
| 0.3.0 | 23 Nov 2026 | Working groups (T001…), first Map module, pinnable/resizable Locate map, Series short names (`SER-12: Short`), Series line on tiles, icon bar filter |
| 0.4.0 | 1 Dec 2026 | Place Facet (sixth), Series parts (return visits) with representative photos, Secondary Facets, Details tab, wide inspector, editing table with Excel copy/paste, Map "Series" view, tile indicator row, JSON backup and restore, CSV export, XMP sidecars |
| 0.5.0 | 3 Dec 2026 | Owner's working notes: Series tab stays put (no swapping), large preview in Details, quick keywords, Select Inverse everywhere, table column resize + tick column, light grey theme, filmstrip option, Series module in three resizable panes, Settings as one fixed window (Appearance, Files and exports, Shortcuts), sidecar report |
| 0.7.0 | 6 Dec 2026 | Built from `docs/Facets_0.7_Spec.md`: Series module with Structure (Part tree, three levels) over the photos and the normal inspector beside it; Parts with names, covers, summaries, write-ups; photos in several Parts (move/copy/take out); New (empty) Series; permanent Delete Series; short names to 30; Theme rationale a warning; title maker; publishing history per Series; Working groups in the library (G1…, twelve colours, dots on tiles); sticky selection; short context menus; Hierarchies module (Facets / Keywords / Places columns, Detail pane, cross-tree move, merge with redirects, delete, suggestions, Website view); Subject › Unsorted no longer published; library format 5; standard 1.3 in both repositories |
| **0.9.0-a** | 7 Dec 2026 | **0.9 Build 1** (pre-release, rough check only), from `docs/Facets_0.9_Spec.md` §3–7: Series → **Collections**, Parts → **Stories** everywhere the owner reads (`COL-12`); **Stories with their own identity** (own slug and address, Primary and Secondary Facets from any Facet, keywords, cover, publish switch; parent's Facets offered, never copied); **only photos in published Stories publish**; Collection and Story covers required; **Feature Stories** with photo roles (Cover / Key / Supporting) and Feature notes, articles stored in the library and delivered; Feature tags turned into Feature Stories; *Make a Story from* these photos / a keyword / a Working group; editorial exchange 1.2 (`collection` request asking for everything, standards in every request, house style, folder workflow with **Answer ready**, editorial state); library format 7; standards 1.5 / 1.2 / 1.2 in both repositories; one-time upgrade note |
| 0.9.0 | 7 Dec 2026 | **0.9 Build 2, the interface** (section 10.8): three-pane frame in every module (Hierarchies, Editorial, Publish, Registry rebuilt into it); Inspector as small separate tabs (Describe, Keywords, Locate, Collection, Shoot, Websites, Writers, Camera, History, Preview, Keyword, Publish item, ID record) chosen per module; one shared thumbnail with display profiles per place and presets (Settings › Thumbnails); Collections module rebuilt (Story trees on the left, sections in the middle, Windows move/copy); one photo menu everywhere (≤ 8 items); selection buffer and Ctrl+Alt+Z; status bar with Last action · Undo; paste positions from Google Maps and map search; photos publish only through published Stories ("will publish") |
| **0.15.0** | 13 Dec 2026 | Section 10.22, from `docs/Facets_0.15_Spec.md`: Map Group (outline + map, quick fill, words), Story Icon, Story Bar, place `atlas`, Map Inset → Map Group, Make the map set, **Comparison Pair** (added at the owner's request), IO Standard 0.4, PUB-076 to PUB-078, Editorial Exchange 1.5 (also copied to `SCMWJTT/photo`). No new library format |
| **0.14.0** | 13 Dec 2026 | Section 10.21, from `docs/Facets_0.14_Spec.md`: library format 12 (`object_sites`); the Collection tick is **Allowed on** (permission only; withdrawing it makes a notice, not orders); each Story and Image Object has its own Sites (Publish · Hold · Remove), many at once, Settings › Sites › New Stories and Image Objects; Sites tab ("Where is it"); Kept Image Objects; posters: Words view, boxes above the words, a click never replaces a box, back to Select after a box, length guides, **Text box** (IO Standard 0.3), PUB-075; Jobs status column fix |
| **0.13.0** | 13 Dec 2026 | Section 10.19, from `docs/Facets_0.13_Spec.md`: one-line job status everywhere in Publish, progress line, log open with Copy log; key checks in Settings › Sites; IO Standard 0.2 (poster/full-width style, arrow/circle/freehand marks with colours and labels); Editorial Exchange 1.4 (words for Image Objects, review, Approve and queue marks them Ready). No new library format |
| **0.11.0** | 11 Dec 2026 | **Publishing rebuilt around orders and jobs** (section 10.16): library format 10; orders worked out from the library (ticks, untick of live items, every edit to live content), checks when queued with error codes and Go to, per-site Rules, only ordered changes go (published records + merge), numbered jobs, Live only after the website build is confirmed, urgent Withdraw now, Editorial › Approve and queue, Help › Publishing error codes |
| **0.10.0** | 9 Dec 2026 | **The Living Story Tree** (section 10.10): library format 8; Story base layer (Intention, Needs, Stage, Sources, own map position), the *General* Perspective (headline, reader note, takeaway, what next) and the Story's own photo titles and captions; pins and Points for writers; identities for many photos, Identify every photo, CSV import; milestones (auto at request close and publish, by hand; compare; go back); review prompts and `scope` requests; Collection Origin / Scope / Coverage / Wanted / Stage, Collection pool; editorial 1.3 (perspective, textsFor, approach notes, Approach Guide, working protocol, stable Answer ready, refs → Photo IDs, close options: pinned → Key, clear points and pins); Web Content 1.6; new Inspector tabs Story, Text, Editorial, Milestones; New Story and Identify windows; end-to-end test on the owner's Birds sample |
| 0.9.0-a | 7 Dec 2026 | **0.9 Build 1** (pre-release, section 10.6): Collections and Stories, library format 7, only published Stories publish, Feature Stories, editorial 1.2, standards 1.5 / 1.2 / 1.2 |
| 0.8.0 | 6 Dec 2026 | **Editorial module** (Editorial Exchange Standard 1.1): request folders and zips for Claude or another writer (types identify / photos / part / series / album / feature; fields; brief; image size 1024/1568/2048 and JPEG quality 60/70/80 per request; marked copies and close-ups; contact sheets; keyword scope), import of `response.json` / CSV / zip, review with Accept / Edit / Reject / Accept all, provenance, Undo import; "What's in it" identities with marks (boxes) and briefs on photos, Parts, Series and keywords; **Feature Parts** with slug and **key photos**; **Back** button (5 places; Alt+Left, mouse back); keyword paths (`Birds > Hummingbirds > Copper-rumped`) in quick keywords and found in text; **Export** selected photos (size, quality, names, CSV/JSON); Working groups shown as small solid **downward triangles**; `[VERIFY` text never published; library format 6; standards 1.4 / 1.1 / 1.1 in both repositories |
| 0.6.1 | 5 Dec 2026 | Settings › Sites: fields save on leaving them, no look-alike example text, keys no longer wipe unsaved edits, name and key editable until the first publish, **Use Fotografia's values**, wider window. Cause of the "Fotographia" problem: the name typed at Add site became the name and key, the grey examples looked like stored values, and edits needed a Save button |
| 0.6.0 | 4 Dec 2026 | Publishing to websites, complete: Publish module (summary, New/Changed/Removed/Blocked/Warnings, note, Publish, Save to folder), checks incl. duplicates, privacy audit, image sizes with cache, public sidecars, R2 upload, one GitHub commit, watching the site, history, rollback trigger, Remove images now, Check a delivery, Feature tags, status-bar progress |
| 0.6.0-a | 3 Dec 2026 | Websites, test build 1: library format 4; Settings › Sites (presets, accuracy, elevation, R2 image store, encrypted keys), Test connection (GitHub + R2), What's on the site; the site tick on Series, photos and Sets; globe icon and icon-bar filters; Websites section in the navigator. Released as a GitHub pre-release |

All installers are published as GitHub Releases on `SCMWJTT/facets` (tags `v0.1.0` … `v0.5.0`, then `v0.6.0-a` (pre-release), `v0.6.0`, `v0.7.0`, `v0.8.0`, `v0.9.0-a` (pre-release), `v0.9.0`; the workflow marks any version with a hyphen as pre-release).

Publishing to websites (0.6.0) is specified in `docs/Facets_0.6_Publishing_Spec.md` and `docs/Web_Content_Standard.md` (now 1.4); 0.7.0 in `docs/Facets_0.7_Spec.md`; 0.8.0 in `docs/Editorial_Exchange_Standard.md` (1.1) and `docs/Feature_Standard.md` (1.1). See section 10.

Tests: **208 automated tests, all passing (0.15.0: `tests/v015.test.ts`)**. Before: 203 (0.14.0: `tests/v014.test.ts`), 193 (0.13.0: `tests/v013.test.ts`) (0.11.0: `tests/v011.test.ts` for the merge, the queue and the rules, and the spec's acceptance tests at the end of `tests/v060.test.ts`; 0.10.4; 0.10.3 with `tests/v0103.test.ts` for the job queue; 0.10.0: `tests/v0100.test.ts` holds the 0.10 tests and the end-to-end workflow on `samples/birdsoftt`) (`npm test`), also run on Windows in CI before every installer is built.

---

## 3. Build, test and release

### 3.1 Repositories and tools
- App repo: `SCMWJTT/facets` (push to `main` directly; that is how all releases so far were made).
- Reference: `SCMWJTT/legend` (read only).
- Stack: Electron + electron-vite + React 18 + zustand + TypeScript. `better-sqlite3` (bundled N-API prebuilds incl. win32-x64), `sharp` (thumbnails), `exiftool-vendored` (metadata read; sidecar write), Leaflet + leaflet.markercluster (maps), `@tanstack/react-virtual` (grid and table).
- Node 22 in CI.

### 3.2 Local development (Linux sandbox)
```bash
cd facets
npm_config_nodedir=$(dirname $(dirname $(readlink -f $(which node)))) npm ci   # node-gyp needs local headers
npx tsc --noEmit -p tsconfig.json     # type check
npm test                              # vitest, 50 tests; temp data goes to tests/tmp (git-ignored)
npm run build                         # electron-vite build into out/
```
A local Windows installer cannot be built in the sandbox (wine's `wineboot` crashes). **Always build installers in CI.**

### 3.3 Looking at the app without a screen (screenshots)
The main process has a test harness (`src/main/index.ts`):
```bash
FACETS_LIBRARY=/tmp/shot/Demo.facetslib \
FACETS_SHOT=/tmp/shot/out.png FACETS_SHOT_JS=/tmp/shot/script.js \
FACETS_SHOT_DELAY=2500 FACETS_SHOT_AFTER=3000 \
xvfb-run -a -s "-screen 0 1600x1000x24" npx electron --no-sandbox out/main/index.js
rm -f /tmp/shot/Demo.facetslib/library.lock
```
- `FACETS_SHOT_JS` runs in the window before the capture; its return value is printed as `[shot-js] …`.
- In that script: `window.__facets` is the zustand store (`getState()`, `setSource`, `select`, `setUi`, `set`, `applyDelta`…). `window.facets.call(method, ...args)` calls the main-process API and returns `{ ok, value | error }`; apply `value.delta` with `applyDelta` after a changing call.
- Make a demo library by importing a few JPEGs, or copy an existing `.facetslib` folder. Map tiles do not load in the sandbox (no internet); markers still draw.

### 3.4 Releasing an installer
1. Bump `"version"` in `package.json` (and add a README section).
2. Commit with the attribution lines below, push to `main`.
3. Start the build:
   ```bash
   gh api -X POST repos/SCMWJTT/facets/actions/workflows/build.yml/dispatches -f ref=main
   id=$(gh run list --repo SCMWJTT/facets --limit 1 --json databaseId -q '.[0].databaseId')
   gh run watch $id --repo SCMWJTT/facets --exit-status
   ```
   The workflow (`.github/workflows/build.yml`, windows-latest) runs `npm ci`, `npm test`, `npm run dist`, and publishes a Release `v<version>` with the installer.
4. Download it and send it to the owner:
   ```bash
   curl -sSL -o Facets-Setup-X.Y.Z.exe https://github.com/SCMWJTT/facets/releases/download/vX.Y.Z/Facets-Setup-X.Y.Z.exe
   ```
   (Pushing tags and downloading Actions artifacts are blocked from the sandbox; the Release route works.)

Commit messages end with:
```
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: <the current session link>
```

### 3.5 Installer
`electron-builder.yml`: appId `app.cynmark.facets`, NSIS per-user, `artifactName: Facets-Setup-${version}.${ext}`. `build/installer.nsh` asks on uninstall whether to remove `%APPDATA%\Facets` (default No; skipped on update). Installs over the previous version.

---

## 4. Architecture

### 4.1 Processes and files
| Area | File | Responsibility |
|---|---|---|
| Main | `src/main/index.ts` | App start (`app.setName('Facets')`), window, IPC bridge, screenshot harness |
| | `src/main/api.ts` | Every method the interface can call. Changing methods go through `act()` → `Library.action()` and return an `ActionResult` with a `delta` |
| | `src/main/db/schema.ts` | `MIGRATIONS[]` (one SQL string per library format version) and `SCHEMA_VERSION` |
| | `src/main/db/library.ts` | Open/create/upgrade, Legend-library refusal, locking, backups, `action()` with persistent undo/redo, default settings |
| | `src/main/services/catalog.ts` | Photos, trees, nodes, Sets, Shoots, field edits, positions, default trees (`FACET_TREES`), shoot proposals |
| | `src/main/services/series.ts` | Collection: IDs, short names, members, the Story tree (create, move, delete, add/take out/move photos, reorder), delete Collection, duplicate structure, featured, supporting/secondary, places, overlap warnings, registry, publishing history |
| | `src/main/services/articles.ts` | 0.9: Feature articles: `storeArticle` (copy into the library, keep `.prev`, check, refs → Photo IDs), `checkPackage`, `readArticle`, `recheckArticle` |
| | `src/main/services/groups.ts` | Working groups (0.7.0): read, create (code, colour), add/remove, rename/colour, delete, `nextGroupColor`, `importLegacyGroups` |
| | `src/main/services/taxonomy.ts` | Tree JSON import/export, cross-references, tidy report |
| | `src/main/services/importer.ts` | Folder import, re-read metadata, Filter manifest |
| | `src/main/services/thumbs.ts` | Thumbnail queue (grid and preview sizes) |
| | `src/main/services/exif.ts` | ExifTool read; `writeXmpSidecar` |
| | `src/main/services/backup.ts` | JSON backup/restore, CSV export, `nodePaths` |
| | `src/main/services/sidecar.ts` | XMP sidecar writer |
| Shared | `src/shared/types.ts` | All shared types (`PhotoRow`, `Series`, `SeriesPart`, `Tree`, `TNode`, `PHOTO_FIELDS`, `LOCATION_STATES`…) |
| | `src/shared/shortname.ts` | Collection short names, `seriesNumber`, `seriesLabel` ("COL-12: Short") |
| | `src/shared/naming.ts` | Slugs and naming helpers |
| | `src/shared/similar.ts` | Keyword suggestions (0.7.0): `similarity` (case, plurals, spelling distance) |
| Renderer | `src/renderer/src/store.ts` | zustand store: data snapshot, source, filters, selection, UI prefs (`facets.ui` in localStorage, `prefsVer` 4), working groups |
| | `logic.ts` | Filtering (`filterPhotos`, `useVisible`), context (`useCtx`), tile icons (`TILE_ICONS`, `iconHit`), required-field checks |
| | `commands.ts` | Menu/keyboard commands (selection, Sets, Shoots, Collections, working groups, backups, sidecars) |
| | `paste.ts` | Editing-table columns, Excel clipboard parsing, paste plan (pure, tested) |
| | `App.tsx` | Title bar, modules, keyboard shortcuts, workspace layout, splitters |
| | `components/*` | `LibraryView` (grid, single view, tiles, icon bar), `EditTable`, `Navigator`, `Inspector` (also inside the Collections module, with `TitleMaker`), `SeriesEditor` (+ `PartEditor`, `PhotoSeriesTab`, `deleteSeries`, `partTreeMenu`), `SeriesWorkspace` (list, `Structure`, `SeriesPhotos`), `MapView` (Map module), `MapPanel` (small Locate map), `Explorer` (Hierarchies: `Structures`, `Column`, `KeywordPicker`, `DetailPane`, Cross view, Tidy-up), `Registry`, `MenuBar`, `Dialogs`, `Dialogs2`, `NodePicker`, `Icon`, `ui` (menus, prompts, Dialog), `StatusBar`, `Welcome` |
| | `styles.css` | All styling (Legend's design tokens; 0.3.0 and 0.4.0 blocks at the end) |

### 4.2 How a change flows
1. Interface calls `act('method', …)` (renderer `api.ts`) → IPC → `Api.method` → `this.act(label, fn, message, bulkCount)`.
2. `Library.action(label, fn, opts)` opens a transaction and passes a `Tx`. Writes go through `tx.set / tx.insert / tx.delete` so every change is recorded in `operations` and `changes` (persistent undo/redo, survives restart). `tx.touchedPhotos` / `tx.touchedTables` decide what is sent back.
3. The result carries a `delta` (changed photos, trees, Collections…) that the renderer merges with `applyDelta`. Things issued outside undo: Photo IDs (`id_registry`) and Collection IDs (`meta.next_series` + `series_registry`), so an ID is never reused.
4. Big changes (> 500 photos) take a backup first.

### 4.3 Library and settings
- A library is a folder `Name.facetslib/` holding `library.sqlite`, `thumbs/`, `backups/`, `logs/`, `exports/`.
- `meta.format = 'facets-library/1'`, `meta.library_id` (uuid), `meta.schema_version`.
- App settings: `%APPDATA%\Facets\`. Interface preferences: `localStorage['facets.ui']` (`prefsVer` 6). Working groups: in the library since 0.7.0 (format 5); the old per-computer copy `localStorage['facets.groups.<library path>']` is moved in once on the first open and kept aside as `….moved-0.7`.
- Legend libraries are refused before any write (`Library.isLegend`).

### 4.4 Library format versions (migrations only add)
| Format | Version | Adds |
|---|---|---|
| 1 | 0.1.0 | The whole data model (Appendix B of the brief) |
| 2 | 0.3.0 | `series.short_name` (existing Collections get one on upgrade) |
| 3 | 0.4.0 | `series_parts` table; `series_members.part_no` (default 1) |
| 4 | 0.6.0-a | `photo_sites` / `series_sites` gain `ticked`, `live_hash`, (`live_image_hash`), `live_publish`; new `publishes`, `publish_items`, `features`, `photo_features` |
| 5 | 0.7.0 | `series_parts` gains `parent_id`, `sort_order`, `summary`, `writeup`, `date_label`, `primary_node_id`, `deleted`; new `series_part_members`; `series.deleted`; new `working_groups`, `working_group_members`; `nodes.merged_into`, `merged_at`. Old Stories converted once by `migratePartsV5` (library.ts); `series_members.part_no` stays but is no longer used |
| 7 | 0.9.0-a | `series_parts` gains `published`, `slug_frozen`; new `story_nodes` (Story Secondary Facets and keywords), `story_photo_roles` (per-Story role `key`/`supporting` and `feature_note`; the Cover role is `series_parts.cover_photo_id`), `feature_articles` (stored Feature packages, files in `<library>\features\<slug>\`). Converted once by `migrateV7` (library.ts): Stories of Collections ticked for or live on a site start **published**, others not; a published Collection with photos in no Story gets one Story named after it holding them (published); ordinary Stories get slugs from their names; `is_key` becomes role `key`; published Stories without a cover get their first photo; a Collection cover outside its Stories moves to the first photo of its first published Story; Feature tags merge into the Feature Story of the same slug or become a new unpublished Feature Story in the Collection holding most of their photos (others listed). What changed is kept in `meta.v7_report`, shown once (`v7_report_shown`) and under Publish › Warnings. `series_part_members.is_key` and the `features`/`photo_features` tables stay, no longer used |
| 6 | 0.8.0 | New `photo_editorial` (photo brief, identity JSON with marks); `series.brief`; `series_parts.brief`, `kind` (`part`/`feature`), `slug`; `series_part_members.is_key`; `nodes.brief`; new `editorial_requests`, `editorial_items`, `editorial_provenance` |
| 12 | 0.14.0 | New `object_sites` (`obj_kind` story/io, `obj_id`, `site_id`, `state` publish/hold/remove, `updated_at`; unique per object and site). `series_sites.ticked` now means *allowed*; `series_parts.published` is kept in step (on = Publish on some site) for older code. `image_objects.status` may be `kept`. Set once by `migrateV12` (library.ts): published Stories → publish on the sites their Collection is ticked for; live where the tick is off → hold; live, unpublished, ticked → remove; Ready IOs → publish on sites with Send Image Objects that allow their Collection (home-page ones: their site); live elsewhere → hold; waiting Remove orders from a Collection untick → cancelled with `V12_CANCEL_NOTE`. Report in `meta.v12_report`, shown once (`v12_report_shown`) and as notes under Publish › Warnings |
Also on open: missing Facet trees are added (`addMissingFacets`, used for Place), and Collections deleted in an earlier session have their links cleared (`purgeDeletedSeries`; the Collection row stays, deleted and retired, for the registry and redirects). Tests cover upgrading formats 1, 3, 4 and 5 to 6.

Tables: `meta settings photos photo_fts photo_rtree shoots series series_members series_featured series_nodes series_places series_fts series_parts trees nodes node_closure node_xrefs photo_nodes sets set_members saved_views palettes palette_buttons sites photo_sites series_sites id_registry series_registry name_history aliases imports exports operations changes ai_batches ai_proposals progress`. Tables for Palettes, sites, AI and progress exist but are not used yet.

---

## 5. The model as built (including changes to the brief)

### 5.1 Facets: six, plus Location
| Tree | Key | ID prefix | Question |
|---|---|---|---|
| Subject | `subject` | `subj-` | What is shown? |
| Activity | `activity` | `act-` | What is being done? |
| Event | `event` | `evt-` | Which occasion? |
| People | `people` | `ppl-` | Who is the focus? (names Private by default) |
| Theme | `theme` | `thm-` | What bigger idea? (Primary needs a written rationale) |
| **Place** | `place` | `plc-` | **Which place is this about?** (added 0.4.0) |
| Location | `location` | `loc-` | Where on the map (separate, optional; not a Facet) |

- **Place vs Location (owner's decision, 24 Nov 2026):** Location is geography (coordinates, country › region › area, the map pin). Place is the named place of interest (Maracas Bay, Pitch Lake). Most of his interest is in Place. A Place entry can be cross-referenced to a Location entry. Subject is the kind of thing (Lighthouses); Place is the particular place (Galera Point).
- Place starter top levels: Beaches and coast; Parks and reserves; Rivers and waterfalls; Towns and villages; Estates and farms; Landmarks and heritage sites; Markets and public spaces.
- Lightroom keyword root "Place" maps to the Place tree (`keywordRoots` in library settings).
- Photography technique (aerial, macro…) is **not** a Facet; if needed later it is a separate optional tree that can never be a Primary.

### 5.2 Collection
- Each Collection has exactly one **Primary Facet** keyword (its home; "This Collection exists mainly to document ___"), up to **two Secondary Facets** (0.4.0; stored as `series_nodes.role = 'secondary'`), and any number of supporting keywords.
- **Short name** (0.3.0): unique among live Collections, at most **30** characters since 0.7.0 (suggestions stay about 12), suggested from the title, editable. Displayed everywhere as **`COL-12: Short`** (0.9; was `SER-12`) (number from the `SER-000012` ID). The full ID never changes.
- **Stories** (0.7.0, replaces the 0.4.0 numbered parts): a tree of named Stories up to three levels below the Collection (`PART_MAX_DEPTH`). New Stories go to the top of their level. Each Story has a name, cover (chosen, else its first photo, own then sub-Stories'), summary, write-up, date label, private notes and an optional Primary Facet keyword. `part_no` is a stable number, never reused (deleted Stories are kept with `deleted = 1`; new Stories start at 2 so that 1 can stand for "not in a Story" on 1.2 sites). Photos added to a Collection are "Not in a Story"; a photo can be in several Stories (`series_part_members`, own order per Story). Out of the Collection = out of every Story. Deleting a Story: its photos go to the parent Story (or stay in the Collection), its sub-Stories move up into its place. In `Series`: `parts` (depth first), `memberParts[i]` = the Story ids of member i.
- **Delete Collection** (0.7.0): `series.deleted = 1` and `retired = 1` in one undoable step; on the next open the links are cleared (`purgeDeletedSeries`), the registry shows it as deleted, the ID is never reused. If it was live, the next publish withdraws it with a redirect.
- Cover photo, featured photos (max 12), manual or capture-time member order, places, anchor, privacy, summary/narrative, slug (follows title until frozen), name history, overlap warning (> 80 % shared members + same primary or similar title).
- **Navigator:** a flat list in number order, `COL-12  Short` (the Facet grouping was removed at the owner's request; it looked too complicated). The **Collections module** (0.5.0) does group them by Primary Facet, with rich rows.

### 5.3 Other concepts
- **Sets:** saved working scopes (Set state remembered; duplicate, replace, archive).
- **Shoots:** capture provenance, codes like `MALM`; propose Shoots by time gap and distance.
- **Working groups** (0.7.0 form): flat, temporary sorting containers in the library, codes G1, G2…, each with one of twelve colours (`GROUP_PALETTE`; lowest unused, repeating only past twelve). Membership is not content (no modified-time change). Thumbnails show one dot per group (up to four, then +n). Used as Map layers and as a source; Make a Collection from a group; "Take these n photos out of the group" offer; empty group offers to delete itself.
- **Domains:** public / private / internal on keyword assignments. Lightroom keywords arrive as Internal (dashed chips). "Promote to Public" is still to come (stage 7).
- **Location states:** known, missing GPS, intentionally unknown/hidden/not kept.

---

## 6. The interface as built (0.5.0)

### 6.0 Changes in 0.5.0 (owner's working notes, 3 Dec 2026)
- **Series tab no longer swaps.** The old `seriesTarget` "edit the Series instead" mode is gone. `seriesTarget` now only records which Series the Series tab and Series module show; clicking photos does not clear it. `useActiveSeries()` (Inspector.tsx) picks: the chosen Series if the selection is in it → else the selection's most common Series → else the Series being shown (source) → else the chosen one when nothing is selected. Series tab = chips (when the selection is in several Series) + "Add to Series" + a line saying how many selected photos are in it (Move to part, Add the others, remove) + Show its photos in the Library / Open in the Series module + the full `SeriesEditor`.
- **Large preview** (`BigPreview` in Inspector.tsx) at the top of Details, `ui.showPreview`, `ui.previewH` (drag the bottom edge). Arrows step through the selection by changing `focusId` only; with one photo selected they select the next shown photo. The small Head is hidden while it shows.
- **Quick keywords** (Details › Keywords): comma-separated → `api.quickKeywords` → `C.addQuickKeywords` puts them under **Subject › Unsorted › word** (Public, like a manual Add; same place the importer puts flat Lightroom keywords), reusing an entry of the same name ignoring case.
- **Selection:** `cmd.displayedIds()` = what is on screen in the current module (`cmd.setDisplayed('map'|'series', ids)` from MapView and the Series module, otherwise the Library view). Ctrl+A, Ctrl+Shift+I (Select Inverse), Ctrl+D are global keys now. Toolbar tick button → `selectMenu()` (LibraryView.tsx). Select All no longer jumps to the Library.
- **Editing table:** `ui.colWidths` per column (drag the grip on a heading's right edge; double-click resets; Settings › Appearance resets all). A tick column toggles rows in the selection; header tick selects all rows / clears.
- **Light grey theme:** `ui.theme`, `html.light` overrides the CSS variables (end of styles.css). Not white, on purpose.
- **Single view:** `ui.stripMode` 'rows' (grid, scrolls up) or 'film' (horizontal virtualised `Filmstrip`); switch on the strip handle or in Settings.
- **Series module** (SeriesWorkspace.tsx): three panes, widths `ui.seriesListW`, `ui.seriesPhotosW` (splitters), editor fills the rest. Left: groups by Primary Facet, expandable (`ui.seriesOpen`), rows with thumbnail, `SER-n Short`, status, title, two-line summary, counts. Middle: `SeriesMembers` (the editor's Members block, big tiles, click/Ctrl-click selects, Cover/Rep/P2/featured marks, hover tools, drag between parts). Right: `SeriesEditor noMembers`. New Series (dialog) → `cmd.openSeriesModule(id)`. All "show photos" buttons say "in the Library".
- **Settings:** one fixed-size window (860 × 640) with tabs down the left: Appearance (this computer, applies at once), Defaults, Import, Names, Map, Files and exports (explains where sidecars, backups and CSVs go), Library, Shortcuts. Opens on Appearance.
- **Sidecars:** `writeSidecars` returns `SidecarReport` (`asked, written, folders[{folder,count,sample}], skipped`); a dialog lists folders with "Open folder" buttons. Files still go beside each JPEG.
- UI preferences version is now `prefsVer` 5 (new keys have defaults; nothing reset). Library format unchanged (still 3).

### 6.1 As built in 0.4.0 (still true unless changed above)

- **Title bar:** Facets mark, menus (File, Edit, View, Organise, Tools, Help), undo/redo, Import, and module tabs on the right: **Library, Map, Series, Hierarchies, Registry, History** (Ctrl+1…6).
- **Navigator (left):** Library (All photos, Needs attention, Not in a Shoot, Location unknown, Pending review), Working groups, Sets, Series, Locations, Shoots, Facets, other trees, Saved views. Drop photos onto Sets, Series and groups.
- **Library centre:**
  - Grid with tiles: icons along the top-left (hover for meaning), three footer lines (title, Photo ID, **"Series: SER-12: Short" / "Series: 12, 24" / "Series: None"**), stars on line 1, **indicator row on line 2**: keyword-count circle (click → Details at Keywords), Sets count (click → menu), status dot. The blue Series badge from 0.3.0 was **removed** in 0.4.0 at the owner's request.
  - **Icon bar** above the grid: every icon with meaning and count; click to show only photos with it.
  - **Editing table** (Table view, key T): Filename first (fixed), chosen columns (Columns… menu, built-in and saved layouts: Editorial, Alt text and people, Rights, Position, Keywords). Editable: title, caption, description (`note`), alt text, rating, people, creator, copyright, licence, credit line, latitude, longitude. Read only: Photo ID, captured, Shoot, Series, location state, status, keyword trees, full path. Rows: "This view" or "Selected" (a snapshot; entering the table with several photos selected shows just those). Keys: type to edit, Enter saves and moves down, Tab across, Esc cancels, Delete clears, Ctrl+C copies (with a header row) for Excel, Ctrl+V pastes. **Paste matches rows by Filename** (also Photo ID or raw key), ignores read-only columns, skips unchanged values, rejects invalid ratings/numbers, and shows a preview before applying as one undo step. A single pasted value fills the active column for every selected row.
  - Single view with a resizable strip that can hold several rows of thumbnails.
- **Right panel (inspector):** tabs **Details** (Describe and Keywords together), **Locate**, **Shoot**, **Series**. The History tab was removed (History stays as a module). Width can be dragged up to 75 % of the window, or toggled with the arrow button; when wider than 620 px, Details shows two columns. A Series target shows the Series editor instead (parts with labels, drag between parts, representative-photo pin button, Secondary star on supporting keywords).
  - **Series tab:** for any selected photo(s), each Series they belong to: cover, `SER-n: Short`, title, counts, Primary and Secondary, which part, summary, part thumbnails (click to select), Show Series, Select all, Edit, Move to part, remove; "Add to Series" menu (existing part or new part).
  - **Locate tab:** in the Library, a small map with a **pin button** (stops auto-zoom) and a **drag bar** for its height. In the Map module the small map is replaced by a **preview of the selected photo**.
- **Map module:** the grid is replaced by a map; navigator and inspector stay.
  - Main layer: the current Library view, a working group, or **Series** (one square thumbnail per Series part with its photo count and `SER-n·part` label, coloured by Primary Facet; Facet filter). Thumbnails grow with zoom and cluster when zoomed out.
  - Also show: other working groups as coloured pins; "All photos" as grey dots; in Series view, "Other photos in view" as small markers merged into numbered clusters (click a cluster to zoom; click a single marker to select it and show it in Locate).
  - Tools: move/select (click, Ctrl adds), box select (or Shift+drag), place (click to position the selection), zoom to main group, zoom to selection, Map/Satellite. A strip of selected photos at the bottom can be dragged onto Series, Sets or groups; New group and New Series buttons.
- **File menu additions (0.4.0):** Back Up Everything (JSON), Export Spreadsheet (CSV) › All / Selected, Write Sidecar Files (.xmp) for Selection, Restore from Backup. Items for later stages are shown disabled with their stage number.
- **Shortcuts:** Ctrl+1…6 modules, Ctrl+Z/Y undo/redo, Ctrl+I import, Ctrl+F search, Ctrl+, settings, Ctrl+N new Shoot, Ctrl+Shift+N new Series, Ctrl+T new working group, Ctrl+A/D select all/none, G/T/E grid/table/single, Tab hide panels, F facets columns, F11 full screen, Ctrl+Shift+C/V copy/paste fields.

---

## 7. Files Facets writes

| What | Format | Notes |
|---|---|---|
| Tree file | `facets-taxonomy/1` JSON | Structure only; re-import matches by ID then label/alias. Used to reuse keyword trees across test libraries |
| JSON backup | `facets-backup/1` | `tables`: every user table as `{columns, rows}` (derived tables like FTS, R-tree and closure are rebuilt); `photos`: readable summary (ignored on restore). History optional. Restore builds a new library folder, accepts older backups (row objects) and older formats, resets thumbnails. Contains Private data: never publish |
| CSV | UTF-8 with BOM, CRLF | One row per photo: Filename, Photo ID, Title, Caption, Description, Alt text, Rating, Status, Captured, Latitude, Longitude, Location state, Shoot, Series (with part), one column per tree (full paths joined with "; "), Full path. Not a full backup |
| XMP sidecar | `<name>.xmp` beside the JPEG | Title, Headline, Description (caption), Rating, Subject (leaf keywords), `lr:HierarchicalSubject` (`Tree|Path|…`), alt text, Identifier (Photo ID), GPS unless private/hidden. Private keywords left out by default; Internal never written. **Lightroom Classic does not read sidecars for JPEGs** (only RAW); digiKam, Bridge and darktable do. Writing into the JPEG itself ("option B") was offered and not chosen |

---

## 8. Decisions log (changes to the brief, newest first)

| Date | Decision |
|---|---|
| 9 Dec 2026 | **The Living Story Tree** (`docs/Living_Story_Tree.md`, draft 0.2, replaces the Story ontology draft): Facets is organised around ideas, not images; Stories can exist before images; Perspectives (creator–consumer pairings, each with its own narrative); image layers 1–3 vs Story layers 4–6; a child Story's pool is drawn from its parent's; Collections' scope grows; Liveness and milestones. Gaps against 0.9.1 and order of work in `docs/Living_Story_Tree_Gap_Assessment.md`. Open points listed in its B6 |
| 7 Dec 2026 | **0.9 Build 2 choices** (for the owner to confirm in use): (1) the owner's note on 0.9.0-a: each place has its own thumbnail choices in **Settings › Thumbnails** (Library, Collections, strips, Map strip), and the Collections module starts with Working-group marks **off**; the 0.8 footer and icon choices became the Library's; (2) "right-drag asks" is done with **Alt+drag** (Windows browsers cannot drag with the right button); the badge follows the pointer and changes live with Ctrl/Shift/Alt; (3) a selection enters the buffer when the new one keeps less than half of it (so Shift/Ctrl-click growing a selection does not fill the buffer), when cleared, and when the Source changes; (4) ordinary confirmations no longer pop up: they go to the status bar's Last action (with Undo); warnings and errors still pop up; (5) the photo and Set website ticks no longer send photos (only published Stories do); the Websites tab shows "will publish" and offers to clear old ticks; the navigator's per-site views follow the Story rule; (6) the Hierarchies left side shows any of Facets / Keywords / Places (switch on two to drag between them); (7) map search uses OpenStreetMap's free search only on Enter, at most one request a second, cached for the session; (8) a short Google Maps link is followed online by Facets to find the position; (9) Ctrl+X/C then Ctrl+V on a section moves/copies in the Collections module; Ctrl+V on the Map pastes a position |
| 7 Dec 2026 | **0.9 Build 1 choices** (made in the build session, for the owner to confirm in use): (1) a Collection is **published** when it is ticked for (or live on) any website, and only then can its Stories be published; (2) on upgrade, Stories of published Collections start published, all others unpublished; (3) a photo ticked on its own is no longer sent unless it is in a published Story (Publish warns); (4) a published Story whose parent Story is unpublished does not publish (warning), and a Blocked Story takes its sub-Stories with it; (5) the Feature package's article file is `index.md` (Feature Standard); an `article.md` is accepted and renamed; (6) a Story's map position is its cover's, else the centre of its photos (no longer the Collection anchor); (7) adding photos to a Story without a cover makes the first one its cover, and publishing a Story without a cover sets one, so the "cover required" rule rarely bites; (8) slugs drop apostrophes (Queen's → `queens`); (9) a complete `redirects.json` goes with every delivery; (10) the standards travel in request folders from `docs/` as built into the app; (11) the Feature-tag menus and panels are gone, the tag tables stay read only; (12) a `collection` request's Album intros are the Facet keywords that are Primary or Secondary on the Collection or its Stories and have no intro yet |
| 7 Dec 2026 | **0.9 = a series of overhauls; Overhaul 1 agreed** (`docs/Facets_0.9_Overhaul_1_Collections_and_Stories.md`): Series → Collection, Part → Story at every level, Feature Part → Feature Story; Stories classified on their own terms (own Primary/Secondary Facets from any Facet, own address and publish status; parent's Facets offered, never copied); six Facets incl. Place, Location stays geo data; stored IDs unchanged, displayed `COL-12`; `/series/` addresses redirect to `/collections/` |
| 6 Dec 2026 | **0.8.0: editorial work with AI writers** (owner's notes of 6 Dec). (1) A request is a folder plus a zip, outside any site repository (default `Documents\Facets Editorial`); the owner attaches the zip to a Claude chat and imports the answer. (2) **Image size and quality are chosen per request**; default **1568 px, quality 70**: Claude sees at most about 1568 px (≈1.15 MP; tokens ≈ width × height ÷ 750, about 2,200 a photo), so larger only costs upload; 2048 is offered for other writers. (3) The owner's **marks** (boxes on "What's in it" entries) are the temporary editorial tags: sent as outlined copies and full-resolution close-ups, never published or written into images. (4) **A Feature is a Part** marked as a Feature, with a slug; a Feature tag with the same slug is the same Feature; the tag's title wins. (5) **Key photos** per Part, like covers. (6) Accept all never takes replacements of the owner's text, new keywords or identities. (7) New keywords from writers are created **Internal**. (8) Working-group markers: small solid downward triangles, no outline. (9) Back remembers five places (module, view, source, Series/Part, selection) |
| 6 Dec 2026 | **0.7.0 built from `docs/Facets_0.7_Spec.md`** (spec decisions in its §11). Build-session choices, for the owner to confirm in use: (1) Subject › Unsorted is **not published** as Albums (it is "not yet in the structure"); (2) moving a keyword into another tree **keeps its public ID** (the prefix shows where it came from) and makes its Internal Lightroom tags Public when it lands in a Facet; (3) the photos in no Part go first as entry `p0` in a delivery (a 1.2 site shows them as part 1); (4) keyword suggestions: four letters or fewer must match exactly, five or six may differ by one letter, longer by two; (5) a photo whose only keywords are unsorted counts in Needs attention; (6) Part notes are never published (1.2 sent them) |
| 3 Dec 2026 (pm) | **Standard 1.2** (both repositories): position accuracy and elevation are **site settings**; Fotografia publishes full accuracy (6 decimals) and elevation; never GPS inside image files; camera details kept in images and sidecars; Feature tags (`features.json`); duplicate warning. Per-photo precision is Site setting / Approximate / Hidden (`exact` and `rounded` both mean "site setting") |
| 3 Dec 2026 (pm) | **Images in Cloudflare R2 from the first publish** (photo docs/07), versioned names; R2 moved into 0.6.0 |
| 3 Dec 2026 (pm) | Facets reads what is on the site from GitHub (no local copy); direct commit, no pull requests; image sizes are per-site presets; Series need only be Public to tick (no shortcut); sites added by the owner (nothing seeded); keys in Facets' settings on the PC |
| 3 Dec 2026 (pm) | Eligibility uses the photo's **own** privacy only: a Private Shoot or a Private Series does not block a photo (standard 4 and 6.6). Ticking does not change a photo's "modified" time (`photo_sites` is not content) |
| 3 Dec 2026 (pm) | Feature-tagged photos still appear in Albums, Series and the Atlas; the tag only marks use in a long-form Feature |
| 3 Dec 2026 | Owner's UI notes built first as 0.5.0; website export moves to 0.6.0 |
| 3 Dec 2026 | Website content types: Albums, Series (Atlas = their map view), Features (written in the site repository, not in Facets) |
| 3 Dec 2026 | Publishing: per-site tick, no Ready step, Facets makes all files and commits them to GitHub itself, every publish can be rolled back; written as a reusable standard (Web_Content_Standard.md, also in SCMWJTT/photo) |
| 3 Dec 2026 | Series stays a tab beside Details/Locate/Shoot and edits the whole Series; it must not swap back when photos are clicked |
| 3 Dec 2026 | Quick keywords: comma-separated box in Details → Subject › Unsorted, moved or merged later |
| 3 Dec 2026 | Select Inverse wanted often; Select All / Inverse act on whatever is displayed |
| 3 Dec 2026 | Filmstrip is an option only; the scrolling rows stay the default |
| 3 Dec 2026 | Series module: three resizable panes, Series grouped by Facet with rich rows; new Series opens there |
| 3 Dec 2026 | This handover file becomes the first thing a new session reads |
| 1 Dec 2026 | Export to websites (stage 7) comes next, before Legend import (stage 4) |
| 1 Dec 2026 | Sidecars (option A) rather than writing into JPEGs |
| 1 Dec 2026 | Full JSON backup + CSV export + restore added (owner wants to be able to rebuild the system) |
| 1 Dec 2026 | Editing table follows the selection or the Series; Excel round trip matched by Filename with preview |
| 1 Dec 2026 | Inspector tabs: Details (Describe + Classify), Locate, Shoot, Series. History tab dropped. Panel can be much wider |
| 1 Dec 2026 | Series parts with representative photos; map shows a thumbnail + count per part; Secondary Facets (max 2) |
| 1 Dec 2026 | Tile Series badge removed; indicator row (keyword count, Sets, status) added |
| 1 Dec 2026 | In the Map module the Locate tab shows the photo, not a map |
| 24 Nov 2026 | **Place** becomes the sixth Facet, independent of Location |
| 23 Nov 2026 | Series short names (≤ 10, unique), shown as `SER-12: Short`; navigator lists Series flat by number |
| 23 Nov 2026 | Working groups (T001…) and the Map module built early, following the owner's workflow (select groups → create Series → sort and characterise) |
| 23 Nov 2026 | Icon bar with counts that filters by icon |
| Nov 2026 | Modules as distinct tabs on the right of the title bar; fewer menus; no "Photos" word after "Facets" |

The owner's core workflow, in his words: *select groups (often by where they are), create Series, sort them and add characteristics by selecting groups; develop editorial material for Sets and prepare them to publish online; then edit a few individual images of those Series in Details.* It must handle **1,000+ photos at a time without struggling**.

---

## 9. Stage plan: what is done and what remains

| Stage (brief §29) | State | Remaining |
|---|---|---|
| 1 Foundation | Done | — |
| 2 Sets, Shoots, Facets | Done (now six Facets) | — |
| 3 Series | Done, extended (short names, parts, Secondary) | — |
| 4 Legend import | **Not started** | Import Legend Library with mapping screen; note-cleanup assistant; Legend subgroups → Series (or Series parts) |
| 5 Palettes and Locate | Locate done (states, small map); **Palettes not started** | Palettes panel and buttons (tables exist), "Suggest Locations" |
| 6 Map workspace | Partly done (0.3.0/0.4.0) | Missing-location lane, timeline, clustering proposals, 100,000-photo performance check, Series anchors editing on the map |
| 7 Privacy and export | Backups/CSV/sidecars done; **site export not started** | **Next build (0.6.0)**: see section 10 |
| 8 AI exchange | Not started | Package export, patch import with review |
| 9 History and progress | History module (list + undo) exists | Historical revert with conflict preview, workflow progress per Set, Check Library, Find Duplicates, Ready checks |

Acceptance scenarios still to prove: 6 (privacy leak test), 7, 9 (100k map), 10 (Atlas Series marker), 12 (migration), 14 (historical revert), 15 (snapshot vs sidecar).

---

## 10. Next build: 0.6.0, publishing to websites

**Specified on 3 Dec 2026. Build from [Facets_0.6_Publishing_Spec.md](Facets_0.6_Publishing_Spec.md) and [Web_Content_Standard.md](Web_Content_Standard.md).** They replace the earlier export plan (brief §22 and the list that stood here) wherever they differ.

In short:

- **Three content types** on the websites: **Albums** (photos sorted by keyword, built automatically from the Facet trees), **Series** (curated; the website Atlas shows one marker per Series part), **Features** (in-depth articles written in the site repository; Facets does not manage them).
- **Choosing:** a per-site tick on Series (brings their members), photos and Sets. No separate Ready step; checks run before sending. Unticking removes at the next publish, after confirmation.
- **Facets makes everything:** the data files (`facets-export/1`), the 2000/1200/600 px images (metadata stripped, named by Photo ID, cached) and public sidecars.
- **One button:** the new **Publish** module sends the delivery as one commit to `incoming/<Publish ID>/` in the site repository (`SCMWJTT/photo` for Fotografia) with a repository-only GitHub key stored encrypted on the PC; it watches the site's job and reports "Live". **Save to folder** is the fallback.
- **Rollback:** every publish is tagged on the site; Publish › History › Roll the site back to here triggers the site's rollback job.
- **Reusable:** the standard is written for anyone with a site set up the same way. Fotografia (`SCMWJTT/photo` docs/06) is the reference site.
- Stages: 0.6.0-a (Sites settings, ticks, icons), 0.6.0-b (Publish module, images, Save to folder), 0.6.0 (GitHub sending, history, rollback). Library format 4, additions only.
- The Legend-compatible export and Promote Internal tags are no longer part of 0.6.0 (spec §11).

The Fotografia site is **not built yet** (no code, no Cloudflare project). Facets 0.6.0 can be built first: until the site's receiving job exists, deliveries wait in `incoming/` and Facets says so.

### 10.1 Progress in 0.6.0 (spec §0 and §9 are the plan)

**0.6.0-a, done (3 Dec 2026):**
- Engine: `services/sites.ts` (site rows, `normaliseConfig`, `tickPhotos` / `tickSeries` / `tickSet`, `markLive`), `services/keystore.ts` (`KeyStore` with an injected `Crypt`; the app uses Electron `safeStorage`; file `%APPDATA%\Facets\sites-keys.json`, keyed `<library id>:<site key>`, names `github`, `r2Id`, `r2Secret`), `services/publish/net.ts` (SigV4 signing, tested against Amazon's published example), `publish/github.ts` (`GitHub` client over REST with injected fetch, `testGitHub`, `readSiteContents`, `albumTree`), `publish/r2.ts` (`R2` client: HEAD/GET/PUT/DELETE, `testR2`). The app passes Electron `net.fetch`.
- Api: `createSite`, `updateSite` (renames keys when the site key changes; key frozen after a live publish), `retireSite`, `setSiteKey`, `removeSiteKey`, `testSite`, `siteContents`, `tickPhotos`, `tickSeries`, `tickSet`. Snapshot and delta carry `sites`.
- Data on rows: `PhotoRow.siteTicks` (ticked directly), `sites` (live), `siteChanged` (live and modified since `published_at`); `Series.sites` (ticked), `sitesLive`.
- Interface: `components/Websites.tsx` (Series and photo tick rows, `SitesPage`, `SiteGuideDialog`); Settings gains a **Sites** tab; Tools › Sites…; Help › Setting up a website; navigator **Websites** section (`Source` kind `site` with views all/new/changed/remove/live/blocked; `logic.ts` `siteState`, `siteCounts`, `globeState`, `publishBlock`); tile icon `web` (globe) and bar-only filters `webnew`, `webchg`, `webdel` (`TILE_ICONS[].bar`). Old `pub`/`chg` icons removed.
- Locate tab: "Position on websites" = Site setting / Approximate / Hidden; per-photo "Publish elevation" removed (site setting).

**0.6.0, done (4 Dec 2026)** (0.6.0-b was folded in at the owner's request):
- `services/publish/build.ts`: `selectContent` (eligibility, standard 5.2: own privacy only; Series need Public, a Public Primary Facet in a published tree, and an eligible member), `publishedPosition` (site accuracy; approximate = Location node; private place = none and Location cut to the region level, Place dropped), `buildRecords` (photos, series, facets, locations, shoots, features exactly per standard 6), `diffAgainst` (ledger), `buildWithdrawn` (redirects, slug renames), `runChecks` (warnings incl. duplicates), `privacyAudit` (camera file names, local paths, unpublished node references, decimals, Private items, private.json), `nextPublishId`.
- `publish/images.ts`: `makeImages` (sharp: rotate, fit inside, sRGB with ICC, mozjpeg progressive, EXIF IFD0/IFD2 camera details and rights, small XMP with Photo ID; nothing else, so no GPS or serials), cache in `<library>\cache\publish\<key>\` (key = source hash + sizes + quality + embedded metadata + `IMAGE_RECIPE`), `lookupImages`, `publicSidecar` (standard 8 XMP, hand-written).
- `publish/delivery.ts`: `prepare`, `deliveryFiles` (manifest last), `writeDeliveryFolder`, `pruneDeliveries` (10 kept), `r2Key`/`publicUrl`, `checkDelivery` (repository images read locally; R2 images fetched from the public address, a sample of 12).
- `publish/github.ts` `Sender`: `waiting`, `filesUnder`, `commit` (binary as blobs, text inline in trees, 400 entries per tree part chained on base_tree, manifest last, ref update with three tries if the branch moved), `runsFor`, `dispatchRollback`. `publish/r2.ts`: `listKeys`.
- `publish/run.ts` `Publisher`: `preview`, `publish` (build › local copy › R2 upload and HEAD check › one commit replacing waiting deliveries › watch `receive.yml` runs for the commit, then ledger or `reports/<id>-refused.md`), `refresh`, `saveToFolder` (R2 sites upload images first), `history`, `rollbackPreview`, `rollback`, `removeImagesNow`, `check`; `syncLive` brings `photo_sites`/`series_sites` in line with the ledger (not undoable; freezes Series slugs once live).
- Feature tags: `services/features.ts`; `PhotoRow.features`; snapshot/delta `features`.
- Interface: `components/Publish.tsx` (`PublishWorkspace`, `DeliveryCheckDialog`, `FeaturesDialog`, `PhotoFeatures`, `PublishStrip`); workspace `publish`; Tools › Publish / Check a delivery / Feature tags; right-click photos › Feature tags; closing during a publish asks.
- `tests/v060.test.ts` (16) and `tests/sample.test.ts` (makes `samples/`, only with `FACETS_SAMPLE=1`; also copied to `SCMWJTT/photo/samples/`).

**Not yet seen against the real services:** GitHub and R2 were tested against fakes in `tests/v060.test.ts`. The first real publish is the true test; if anything fails, nothing is committed and the error is in the history and `facets.log`.

**Next:** the Fotografia site session (photo docs/06), so deliveries are processed instead of waiting; then the owner's findings from real publishing.

### 10.2 0.7.0 (6 Dec 2026): built

Built in one session from **`docs/Facets_0.7_Spec.md`**, released as `Facets-Setup-0.7.0.exe` (stages A–D of its §9). Tests: `tests/v070.test.ts` (18: Parts depth, several Parts, move/copy/take out, delete Part, delete Series, rules, title maker, group colours and migration, keyword path/move/merge/delete, suggestions, Website view, format 5 upgrade, 1.3 records) and `tests/v070store.test.ts` (sticky selection). Screens checked by screenshots: Series module (Part and Series focus), Library with group dots and the short menus (also in a group view with the take-out bar), Hierarchies (three columns, Detail pane, Place under… picker, Website view).

Standard 1.3 is in both repositories; `samples/` regenerated (a Part tree with a sub-part and a photo in two Parts) and copied to `SCMWJTT/photo/samples/`; the unchanged site passes its tests and sample build with them. A note for the website session is in `SCMWJTT/photo/docs/HANDOVER.md` §7.

### 10.3 0.8.0 (6 Dec 2026): built

Built in one session from the owner's notes (editorial workflow with AI; back button; triangle markers; Features inside Series with key photos; keyword paths in text; export) and released as `Facets-Setup-0.8.0.exe`. Engine: `src/main/services/editorial/` (`request.ts` writes folders, images, marks, close-ups, sheets, `request.json`, `REQUEST.md`, zip; `response.ts` loads JSON/CSV/zip, imports, accept/reject/accept-all/undo, provenance; `notes.ts` briefs and identities; `zip.ts`), `src/main/services/exporter.ts`, `src/shared/kwpath.ts`. Interface: `components/Editorial.tsx` (module, New request dialog, Mark dialog, Export dialog), `nav.ts` (Back), Inspector "For writers" section, Part editor (brief, Feature, slug), Series editor brief, Hierarchies brief and *Album intro request…*, key-photo menu and badge. Tests: `tests/v080.test.ts` (11). Screens checked by screenshots: Editorial review, New request dialog, Mark dialog, Series grid with Key badges and triangles.

Standards: Web Content 1.4, Editorial Exchange 1.1, Feature Standard 1.1, all three identical in both repositories; `samples/` regenerated (one Feature Part with key photos) and copied to the photo repository, whose tests and sample build pass.

### 10.4 Next (superseded on 7 Dec 2026 by docs/Facets_0.9_Spec.md)

**IMPORTANT: the next update is 0.9, a series of overhauls.** Overhaul 1 is agreed: `docs/Facets_0.9_Overhaul_1_Collections_and_Stories.md` (Series → Collection, Part → Story, Stories with their own Facets and identity, standards 1.5 / 1.2). Overhaul 2 (interface clean-up) waits for the owner's notes. Ask the owner which overhauls go into the 0.9 installer before building.

1. The owner tests one request end to end: Series › a Part › right-click › *Editorial request…*; mark a bird in one photo first (Details › For writers › What's in it › the crop button); attach the zip to a Claude chat with the copied instruction; save Claude's `response.json`; Editorial › Import › review.
2. The `editorial/` test folder in `SCMWJTT/photo` should be moved out of the site repository by the owner (note in photo HANDOVER §7).
3. Fotografia website session: Part tree on the Series page, Feature Part links (photo HANDOVER §7).
4. Later: send requests to Claude directly with an API key (Editorial Exchange §9 "Later"); Features build on the website.
5. Still open from the brief: Legend import (stage 4), Palettes (stage 5), Map additions (stage 6), history revert (stage 9).

### 10.5 Earlier next steps (0.7.0)

1. The owner tries 0.7.0 on his library: first open converts the parts and moves his working groups in (a backup is made first). Collect his notes.
2. Fotografia website session: show the Part tree on the Series page, use `series[].parts`, add the `node` redirects (photo HANDOVER §7).
3. Next generation: **Features** (spec 0.7 §10), after the Atlas, Gallery and keywording are right on the website.
4. Still open from the brief: Legend import (stage 4), Palettes (stage 5), Map additions (stage 6), AI exchange (stage 8), history revert (stage 9).

### 10.6 0.9 Build 1 (0.9.0-a, 7 Dec 2026): built

Built in one session from `docs/Facets_0.9_Spec.md` §3–7, released as the GitHub **pre-release** `v0.9.0-a` (`Facets-Setup-0.9.0-a.exe`). It uses the **0.8 layout** with the new words; the interface overhaul is Build 2.

- **Engine.** `series.ts`: Story identity (`freeStorySlug`, slug follows the name until frozen, `story_slug` history), `setStorySecondary` / `setStorySupporting` / `takeParentFacets` (offered, never automatic), `setStoryPublished` (needs the Collection ticked for a site; sets a cover if missing), `setPhotoRole` (cover / key / supporting, per Story) and `setFeatureNote`, `storyFromPhotos` / `storyFromKeyword` (Primary = the keyword) / `storyFromGroup`. `readSeriesFull` gives each Story `published`, `slugFrozen`, `secondary`, `supporting`, `featureNotes`, and `keyPhotos` from the roles table.
- **Publishing (standard 1.5).** `publish/build.ts` `selectContent`: only photos in published Stories of chosen Collections; Story checks (`storyBlock`: [VERIFY], Feature article re-checked read-only, cover); Collection cover must be delivered; notes (`RuleNote`: not in a Story, no Primary Facet, parent unpublished, ticked photos not sent, Feature Story without article, upgrade report) appear as Publish › Warnings. `buildRecords`: Story entries with identity fields, `roles`, cover/centre position; no `p0`; Albums list Stories (`stories`, `storyCount`); `features.json` from Feature Stories. `buildRedirects` → `redirects.json`. `delivery.ts` adds `features/<slug>/` (no `briefs.md`), audits their text. `run.ts` records the Stories sent (`publish_items.kind = 'story'`) and `syncLive` freezes their slugs once live.
- **Feature articles.** `services/articles.ts`; stored at import of an editorial response (`response/feature/<slug>/`) or with *Replace from a folder*; previous kept as `<slug>.prev`.
- **Editorial 1.2.** `editorial/request.ts`: types `collection` / `story` (old ones mapped), field names `collection.*` / `story.*`, `introNodes`, per-Story Facets, roles and Feature notes, `features[]`, `style` from Settings › Editorial (`houseStyle`), `standards/` written from `docs/*.md?raw`, the folder instruction (`instructionFor`, copied to the clipboard). `response.ts`: 1.2 names (`collection`, `stories`, `stories.csv`), Feature packages stored, `answersReady` (polled every few seconds by the Editorial module and the status bar: **Answer ready**), `editorialState` (needs text / requested / to review / done).
- **Interface (0.8 layout).** Visible words renamed (Collections module, Collection tab, `COL-12`, Story); Story editor in the Collection tab gains *Publish this Story* with its editorial state and web name, **Facets of this Story** (Primary, Secondary stars, keywords, *Offer the parent's Facets*), **Feature Story** with the stored article (words, date, Open folder, Replace from a folder, problems); Structure rows show the Primary Facet's coloured icon (hover: all its Facets) and a globe when published; menus: Collection row › *Make a Story from* (these photos / a keyword / a Working group) and *Editorial request (everything)*; Story row › *Publish this Story*, *Make a sub-Story from*; photo grid › *Role in this Story* (Cover, Key, Supporting, Feature note…), *Make a Story from these…*; Settings › **Editorial** (editorial folder, house style); New request dialog for `collection`/`story` with what it asks for; one-time upgrade note; Hierarchies › Website view counts Stories. Feature-tag menus and panels removed.
- **Tests** (`tests/v090.test.ts`, 14): format 7 upgrade from a 0.8 library (published Parts → published Stories, a Story for loose photos, covers fixed and reported, key → role, Feature tags merged / made / listed, same photos published); cover move reported; Story Facets independent of the parent, at most two Secondary, parent offered; slug follows the name until frozen, history kept; publishing a Story needs its Collection; Make a Story from a keyword / Working group; only published Stories publish, notes; covers required and valid; 1.5 records, Albums with Stories, redirects, 1.4 fields kept; Feature roles scoped to their Story, D6 photos added to the Collection, article checks, refs → Photo IDs, package delivered without `briefs.md`; editorial request 1.2 (types old and new, own Facets, roles, style, standards); Answer ready and 1.2 import with the Feature package stored; editorial state; **no visible "Series" or "Part"** (`tests/words.ts` scans string literals and JSX text in `src/renderer` and the main services). Older tests were brought to the 0.9 rules (Stories must be published).
- **Screens checked** by screenshots: Collections module with a Story in focus (publish switch, state, web name, cover), the Feature Story editor (Facets block, article panel), the New request dialog for a Collection, Publish with the new warning, the upgrade note.
- **Standards** 1.5 / 1.2 / 1.2 in `docs/` and identical in `SCMWJTT/photo/docs/`; `samples/` regenerated (two Collections, a Story tree, a Feature Story with its article, `redirects.json`) and copied there. The site builds unchanged from them (`npm run build:sample`); its own `scripts/test.mjs` test 3 needs a small change, noted in photo HANDOVER §7.

**What the owner checks in 0.9.0-a (rough check only):** his library opens and upgrades (backup first), the upgrade note reads right; words read right (Collections, Stories, `COL-12`); Stories and Feature Stories look right in the Collection tab; one test publish with **Publish › Save to folder**. No deep testing: the layout changes in Build 2.

### 10.7 0.9 Build 2: the list it was built from

The list written after Build 1 (kept for the record; every item is done unless section 10.8 says otherwise).


Start from `docs/Facets_0.9_Spec.md` §8 (wins), `docs/Facets_0.9_Overhaul_2_Interface.md` (with the new words) and `docs/Interface_Principles.md`, plus the owner's notes from his check of 0.9.0-a. Build 1 changed nothing in the layout; everything below is still to do.

1. **Interface strings in one table** (spec §8.6, principle 8). Move every visible string into one table (e.g. `src/renderer/src/strings.ts`, and the main-process messages); point the "no Series/Part" test at the table instead of the source scan in `tests/words.ts` (keep the scan as a safety net).
2. **The three-pane frame in every module** (spec D9, §8.1): Library and Map tidy; **Collections module rebuilt** per Overhaul 2 §4 (Collections expand into their Story trees on the **left**, with cover, name, count, the Primary Facet mark, Feature mark, publish state and the **editorial state mark** (`editorialState`, already in the engine) on every Story row; "Not in a Story" first, collapsible, open when it has photos (D3); clicking a Collection shows "Not in a Story" then every Story as collapsible sections; clicking a Story shows only it; drag to reorder/nest on the left; drop photos on rows; the Structure panel above the photos goes); **Hierarchies** (Facets / Keywords / Places as left choices, the branch in the middle, a new **Keyword** Inspector replacing the Detail pane); **Editorial** (requests left, proposals middle, Inspector shows the object in focus: Writers, Describe or the Collection tab); **Publish** (sites and past publishes left, lists middle, a **Publish item** Inspector saying what changes, why Blocked, with a link to fix: Blocked Stories already carry `storyId`); **Registry** (kinds left, table middle, **ID record** Inspector).
3. **Inspector tabs** (Overhaul 2 §5): Describe, Keywords, Locate, Collection, Shoot, Websites, Writers, Camera, History, Preview, plus Keyword, Publish item, ID record; small text tabs, **+** and View › Inspectors, per-module defaults (spec §8.2), every old field in exactly one tab **[test]**. Remove the "Editing the Story in focus" bar above the tabs (it moves to the status bar). Move the **Feature note** from the grid-menu prompt into the Collection tab (per photo, when a Feature Story is in view). Let ordinary Stories edit their web name before first publish (today only Feature Stories show the slug field).
4. **Thumbnails** (Overhaul 2 §2, spec §8.4): one shared tile everywhere (the Collections module's own tile goes), display profiles per place with presets (Clean, Cataloguing, Locating, **Editorial**, Publishing, Everything), zones, footer lines, hover card; the **roles zone shows Feature roles** (Cover / Key / Supporting) only when that Feature Story is in view **[test]**; icon legend and icon bar from the same list; remove the dead "AI proposals pending" option.
5. **Menus** (Overhaul 2 §3, principle 4): at most eight top-level items, one order everywhere, the same photo menu everywhere plus a "this place" block **[test]**; place *Make a Story from…* per Overhaul 2 §3.4 (Story row, "Not in a Story" header: *New Story from these…*, *Make Stories from keywords…*). Build 1 put them in the Collection row, Story row and grid menus.
6. **Selection** (Overhaul 2 §6): one selection across modules, kept through resizes and filters ("24 selected · 3 hidden"), the **selection buffer** of five (plus pinned, D4), Save as Set, *Remember this selection*, Ctrl+Alt+Z, kept per library **[tests]**.
7. **Status bar** (Overhaul 2 §7, D5): selection with buffer ▾, scope, editing line, one module fact, **Last action · Undo** replacing vanishing toasts (last ten listed). *Answer ready* is already there (keep it).
8. **Moving and copying** (Overhaul 2 §4.4, principle 7): drag = move, Ctrl = copy, Shift = move, right-drag asks, Ctrl+X/C/V on a section, Esc cancels, badge "Move 12"/"Copy 12" **[test for the rules]**.
9. **Maps** (Overhaul 2 §8): paste positions in every listed format **[test each]** (Plus codes later), search (own Location entries and Place keywords, then Collections and Stories with positions, then Nominatim on Enter, cached).
10. **Websites tick on photos and Sets**: since 0.9 only Stories publish, so a photo's own tick no longer sends it (Publish warns). Recommend removing the photo and Set ticks (and the navigator's per-site photo views that depend on them) and showing instead "will publish" (in a published Story of a published Collection), per Overhaul 2 §2.2 Publishing.
11. **Editorial module in the frame** with the review per spec §6.8; the Inspector shows the Collection tab for Collection/Story proposals.
12. **Clean-ups**: the unused `History` component in Inspector.tsx; `series_part_members.is_key` is no longer read (roles table); the `features`/`photo_features` tables are read only (leave them).
13. Release `0.9.0` (not a pre-release); update this file, README and CLAUDE.md; screenshots of every module.

The Fotografia website session (photo `docs/09_Site_Update_for_Facets_0.9.md`) can start any time now that standard 1.5 and the samples are in the photo repository.

Sandbox note: `safeStorage` is not available under xvfb, so keys cannot be saved in screenshots; on Windows it uses DPAPI.

---

### 10.8 0.9 Build 2 (0.9.0, 7 Dec 2026): built

What changed, by place (files in `src/renderer/src/` unless named):

- **Pure rules, tested** (`tests/v090b.test.ts`, 17 tests): `position.ts` (every Google Maps format), `dragrules.ts` (move/copy/ask/add, badge text, the change it makes), `buffer.ts` (five plus pinned, no duplicates, per library), `tiles.ts` (the tile catalogue: zones, presets Clean · Cataloguing · Locating · Editorial · Publishing · Everything, default profiles per place), `tilemodel.ts` (what a tile shows, the hover card, "will publish", roles incl. Feature roles), `inspectors.ts` (the Inspector registry, module defaults, where every old field lives), `menus.ts` (eight items at most, the "always" block, More), `strings.ts` (the words table).
- **Shared tile** `components/Tile.tsx`, used by the Library grid, the single-view strip, the Collections module, the Map strip, Hierarchies and the Settings example. The old Collections tile and the 0.8 Thumbnail dialog are gone; **Settings › Thumbnails** replaces it; the icon legend is built from the same list.
- **Inspector** (`components/Inspector.tsx`): small text tabs, **+** (and right-click a tab) to show, hide and move tabs, **View › Inspectors**; each module remembers its tabs (`ui.inspTabs`) and the open tab (`ui.inspCur`). Modules pass their own tabs' bodies (`custom`): Keyword (Hierarchies), Publish item (Publish), ID record (Registry). The "Editing…" bar is gone (status bar). Feature note per photo in the Collection tab; ordinary Stories edit their web name until first published.
- **Collections module** (`components/SeriesWorkspace.tsx`): left = Collections by Primary Facet, each opening into "Not in a Story" and its Story tree (cover, name, count, Facet mark, publish globe, **editorial state dot**, Feature tag; drag to reorder/nest, Alt+Up/Down, F2, Delete; drop photos on rows); middle = sections (a Collection: "Not in a Story" then every Story; a Story: its photos then its sub-Stories); Expand/Collapse all, Select all per section, open/closed remembered; drag = move, Ctrl = copy, Shift = move, Alt = ask, from outside = add; Ctrl+X/C/V on a section; menus per Overhaul 2 §3.4.
- **Menus**: one photo menu everywhere (`commands.photoMenu` / `photoAlways`), place block first, Remove last; Collection, Story and "Not in a Story" menus; "Remember as selection" on Working groups and Sets.
- **Selection and status bar** (`store.ts`, `components/StatusBar.tsx`): "24 selected · 3 hidden ▾ ×" opens the buffer (thumbnails, where, time, ★ pin, Show, Save as Set…, Remember this selection); Ctrl+Alt+Z; scope; Editing line; one module fact; Last action · Undo (click for the last ten).
- **Maps** (`components/MapSearch.tsx`, `commands.pastePosition`, main `readClipboard`, `followMapLink`, `searchPlaces`): Paste position reads the Windows clipboard; search box on the Map and the Locate map.
- **Hierarchies** (`components/Explorer.tsx`): left = Facets / Keywords / Places (any of them), middle = the keyword in focus (sub-keywords, Collections and Stories using it, its photos), right = Inspector with the Keyword tab.
- **Editorial**: Inspector on the right; clicking a proposal shows its object (photo, Collection or Story).
- **Publish**: past publishes on the left under the sites; a **Publish item** Inspector says what happens to the item clicked and links to the fix.
- **Registry**: kinds on the left, the table in the middle, an **ID record** Inspector.

Left for later (small): the main-process messages are not yet in the strings table (only the interface words, module and tab names); the single-view **filmstrip** mode still draws its own small thumbnails (the strip's rows mode uses the shared tile); Plus codes (spec: later); the History module is still "coming".

### 10.9 0.9.1 (8 Dec 2026): Story editing from the middle pane

Owner's note from using 0.9.0: clicking a Story in the middle pane never changed the Collection tab; it stayed on the Collection. Fixed:
- New store field `storyEdit` (a Story id, `'collection'` or null = follow `partFocus`), cleared whenever `seriesTarget` or `partFocus` changes; `editedStory()` in `store.ts` gives what the tab edits.
- Middle pane: a mouse-down anywhere in a section (photo, empty space, Select all) makes that Story the one edited ("Not in a Story" = the Collection). Clicking a section heading edits that Story and brings the tab forward; only the arrow folds the section. A pencil on each Story heading does the same. The edited section is outlined in the accent colour.
- The tab reads **Story** when a Story is edited; the Story editor's heading is `COL-9: Birds › Birds of Tobago`, and clicking the Collection part goes back to the Collection. The status bar's Editing line follows.
- The Story's "Write-up" is labelled **Narrative**, as on Collections (field unchanged).
- Discussed, not built yet: Sources and an optional map position for Stories (needs format 8 and standard 1.6), one shared layout for the Collection and Story editors.

### 10.22 0.15.0 (13 Dec 2026): built

The owner asked (13 Dec 2026) for every remaining type of the original set to be testable, maps and groups of images first. All map types were already in the 0.15 spec; the only group type left was the **Comparison Pair**, added to the spec (§E), IO Standard 0.4 (§8), the example and Error_Codes (PUB-078) before the build. Facets now has twelve types: the eleven of the 1.0 draft register plus the Comparison Pair. Built in one session, order A to F. 208 tests pass (`tests/v015.test.ts`: 5 new; older tests updated for standard 1.5 / IO 0.4 / twelve types). No new library format (everything is in the Image Object's `data`).

**For the developer:**
- **Register** (`io-types.ts`): types `map-group` (tools none, Cover = `items[0]`, words on items incl. `description`), `story-icon` (slot `atlas`, crop 1:1), `story-bar` (slots `atlas`/`end`), `comparison-pair` (exactly 2, crop + keep, item `title` = label, `itemLimits.title` 32, option `view` side/slider). New `IOSlot` `atlas`; `IOTypeDef.selfDestination` (destination = owner, nothing to choose) and `itemLimits`; `IOData.groups` (`IOGroup` = representative + members), `mapAnchor`, `atlas`, `links` (`storyBar`/`mapGroup`, Image Object row ids), `showCount`, `thumbs`; `IOItem.description`; `mapGroupPhotos`, `MAP_GUIDES`; `ioProblems` covers Cover/group words, empty groups, a photo twice, Story Bar thumbnails, pair labels. `IO_LIMITS.description` 300, `mapTitle` 60.
- **Service** (`imageobjects.ts`): `cleanData` keeps the new fields and enforces "a photo once per Map Group" (later uses dropped); defaults: the map types open their owner, Cover/lead/icon = the Story's cover, Story Bar headline = Story name, Map Group `atlas` on for a Story owner; a Comparison Pair starts with the page's first two photos. On the Atlas the order counts per type. `ownerPhotos`, `fillMapGroup(lib, owner, 'children'|'visit'|'place')` (preview only; groups need ≥ 1 Member; by visit = another day or > 3 h; by place = the public Place Facet, else "Other"), `makeMapSet` (one Tx). API `ioFillMapGroup`, `ioMakeMapSet`; `ioTypes` lists twelve.
- **Export** (`publish/io.ts`): `IO_STANDARD = '0.4'`; `subgroups`, `anchor`, `atlas`, `showCount`, `thumbnailPhotoIds`, `view`; `destination` = owner for the map types; `fitIO` drops a group whose Representative is gone (and groups left with no Members), Members and thumbnails not delivered. Links resolved after all records are built: `storyBarId` / `mapGroupId` only when the linked Image Object is in the same delivery, else PUB-077 (a Story Bar then sends `thumbnailPhotoIds` from its Map Group's delivered photos). PUB-076 per Map Group with photos whose delivered `position` is null (says when Cover and every Representative have none). PUB-078 for a slider pair whose crop shapes differ > 10% (photo width/height from the library). Rules in `rules.ts`.
- **Editorial 1.5** (`editorial/io.ts`): field `io.map` (DEFAULT_FIELDS for story and collection); `wordsOf` gives a Map Group `map.title`, `map.description`, `map.caption` (caption never "missing"), Story Icon nothing; entry `map` (cover + groups with `n`, `images/io/<id>-cover.jpg` and `<id>-g<n>.jpg` made by `groupImage`: Representative large, Members as a strip; `places` from the Place tree and location trees, never coordinates); Story Bar entry `mapGroup`; `ioCsvToResponse` reads `map.*` (n 0 = Cover); `ioProposals` reads `map` (fields `io.map.<title|description|caption>`, extra `where` cover/group/member, `group`, `item`, `photo`); `ioWordNow`/`setIOWord` via `mapItem`. Request carries `standards/IO_Standard_0.4.md`; `STANDARD_VERSION = '1.5'`. Review labels in Editorial.tsx (`ioFieldLabel`).
- **Interface** (`components/MapGroupEditor.tsx` + `ImageObjects.tsx`): for a Map Group the editor's left pane is the page's photos as tiles (drag, or click for a menu; a pin badge = no published position), the centre is the outline (Cover, groups with Representative and Members; drop on Cover / a group / a Member / "New group"; right-click Make Representative, Make Cover, Move to group, Start a new group, Remove; groups up/down; Quick fill with a preview) over a Leaflet map (`MapGroupMap`: round thumbnails, Cover → Representatives → the picked group's Members; click a marker to pick; "Map not available offline"), the right pane the words of what is picked, The map centres on, Use on the Atlas, Story Bar to show with it. Story Bar: Thumbnails (From a Map Group / Its own list). Map Inset: Map group to use. Story Icon: Show the number of photos. Comparison Pair: label fields with length tags, Swap. Rough previews for all four (Map Group click-through and the plain list; slider). Image Objects tab: On the Atlas group, Map Group line "2 groups · 17 photos · 1 without a position", **Make the map set…** button; Story menu › **Make the map set…** (SeriesWorkspace).

**Differences from the spec:** the Map Group's photos have no crop tool (markers use the whole photo, round; the standard's crop is optional). Moving a Representative out promotes its first Member; Make Representative keeps the group's title and description on the new Representative; Make Cover puts the old Cover where the new one came from. "Make the map set" quick-fills from the child Stories, falling back to by visit when they give no group.

**Next:** the owner's acceptance (spec §J, now with item 7 for the Comparison Pair) on io.cynmark.app once the site team has IO Standard 0.4; then spec §I.

### 10.21 0.14.0 (13 Dec 2026): built

Built in one session from `docs/Facets_0.14_Spec.md`, order A+B (data), A+B (interface), C, D. 203 tests pass (`tests/v014.test.ts`: 10 new; older tests updated where the spec changed the behaviour: allowing a site sends nothing, unticking "Publish on all allowed sites" holds instead of removing, new Image Objects need their own site choice, IO standard 0.3).

**For the developer:**
- **Storage and service** (`services/objectsites.ts`): `readChoices`, `choiceOf`, `allowedSites`, `cannotPublish` (no permission, site retired, site does not take IOs, home-page IO elsewhere), `setChoice(tx, lib, kind, ids, siteId, state|null)` (one step for many; Publish refused per object with the reason; keeps `series_parts.published` in step; a Story set to Publish gets a cover), `publishOnAllowed` (the old switch: on = Publish on every allowed site, off = Hold where it was Publish), `startSites` (Settings `newObjectSites`: `none` default or `allowed`; called by `createPart` and `createIO`), `copyChoices` (Duplicate), `heldNotices` / `leaveHeld` (meta `held_ack:<site>` keeps the "Leave them" keys), `whereIs` (one line per site: choice, state on/waiting/removing/held/not-sent/not-allowed, order id, job id/number). `SeriesPart.siteChoice` and `ImageObject.siteChoice` come with every read; `deltaFor` re-reads Collections and IOs on `object_sites`.
- **What goes** (`publish/build.ts` `forSite`): for each site, a Story counts as published only where its own choice is Publish; `selectContent` and `candidates` use it. `publish/orders.ts`: no permission → nothing, except the owner's Remove choices (Story orders; the Collection order when every Story there is set to Remove); a Collection page goes with its first Story set to Publish (allowing alone makes no order); Story Hold or no choice → nothing (the merge keeps the site's version); IO choice Remove → a Remove order. Sources `story sites` / `image object sites` (shown "Story tab" / "Image Objects").
- **Image Objects** (`publish/io.ts`): only Ready IOs set to Publish on the site, of a Collection allowed there. A page the site already holds counts (`Content.held` = the site's published Collections and photos, set by `syncOrders`), so an IO goes while its Story is on Hold there. PUB-070 carries `storyToPublish` → order check `fix` → **Publish its Story on <site> too** (`Api.publishStoryOn`). `setIOStatus(..., 'kept', 'remove'|'hold')`: live sites get Remove or Hold, other choices are cleared.
- **API**: `setObjectSites`, `whereIs`, `heldNotices`, `leaveHeld`, `removeHeld`, `publishStoryOn`, `upgradeReport14`, `ioSetStatus(id, status, kept)`.
- **Interface**: `Websites.tsx`: `SeriesWebsites` = **Allowed on** with its help line; `ObjectSites` (rows per site, Publish · Hold · Remove, state from `whereIs`, greyed when not allowed or the site does not take IOs); `WhereIsIt`; `NewObjectSites` (Settings › Sites). Story tab (`StoryPublish` in SeriesEditor): **Publish on all allowed sites** + Sites. Collections module: Ctrl+click Stories, right-click › Sites…; Story menu › Sites… (`cmd.chooseSitesMenu`). Image Objects tab: Kept group, Keep with the Story…, Sites…, Ctrl+click several. IO editor: Draft · Ready · Kept switch, Sites, Where is it. Inspector tab **Sites** (`sites`, in the Collections module's defaults; `prefsVer` 9 adds it to a saved tab list). Publish: `HeldNotices` above the queue, the check's fix button, Go to order/job from Where is it (`facets:publish-goto` event). `ui.choose` = a two-answer question. Upgrade dialog `upgrade14`.
- **Posters (C)**: `io-types.ts`: `IOData.textBox` (`IOTextBox`: box in fractions of the **crop**, align, size, deck, panel), `TEXTBOX_DEFAULTS`, `cleanTextBox`, `wordsOnImage`, `cropToPhoto` / `photoToCrop`. Canvas: tool `text`; a box is made only by a drag of at least 1% (a click selects the box under it: text, keep, rect/circle mark, crop); after drawing a box the tool returns to Select (Point, Arrow, Freehand stay; Esc → Select); the words layer is drawn under the SVG boxes; Words view (`facets.io.wordsView` in localStorage). `IOStyle.tsx`: `WordsLayer` with `textBox` and `view`, words past the guide faded (`.w-over`). Editor: "n of max" beside word boxes (`LenTag`), `TextBoxStyle`, "Words go" greyed ("The text box decides"). Export: `IO_STANDARD = '0.3'`, `textBoxRecord` (posters carry `deck`; `panel` only with a colour), `textPosition` left out when a text box is drawn; PUB-072 for a headline or supporting line past its guide (not for the supporting line with *Let the site shorten it*); new rule **PUB-075** (Warn) for a text box under 15% of the crop's width or height (rules.ts, Error_Codes.md).
- **D**: a poster made on a Story starts with only its headline (tested; the 330-character supporting line did not come from Facets' defaults: most likely the writer's answer in the 0.13 editorial loop; such words are now flagged by length). Publish › Jobs: fixed table layout so the status line shortens with "…".

**Differences from the spec:** "Where is it" in the Image Object editor is a fold-out section in its right panel (the editor has no tabs). "Leave them" is remembered per site for exactly what the notice counts (it comes back if that changes). The 0.13 editorial request still ships IO Standard 0.2 to writers (0.3 adds nothing writers fill in).

**Next:** the owner's acceptance (spec §G); then spec §F: an Image Object without its page (needs the Web Content Standard and the site team), Map Group / Story Icon / Story Bar / Comparison Pair, and the Editorial Exchange 1.4 copy in `SCMWJTT/photo`.

### 10.20 0.14.0 plan (13 Dec 2026): agreed, built as 0.14.0 (section 10.21)

The owner's first test of 0.13 on io.cynmark.app found:
- **Unticking Fotografia on the Collection queued a Remove of Mot Mot on Fotografia.** He wanted Mot Mot only on the IO site. Until 0.14 is installed he cancels that order (or re-ticks Fotografia and does not publish there).
- **The poster's keep-visible box was hidden under the words, and a click with the Keep tool replaced it** with a tiny box, so the words were placed away from the wrong area. The site showed the words in a band under the photo (probably still on IO 0.1; the owner is checking the delivered manifest). His supporting line was about 330 characters.

**His direction:** each object carries its own sites; the Collection's site tick only grants permission (a necessary condition); Image Objects compete with the Story workflow and may become the smallest unit of publication; an Image Object can be kept with its Story for later.

**docs/Facets_0.14_Spec.md** (one build, order A, B, C, D): A permission only (withdrawing sends and removes nothing; a notice offers *Choose what to remove*); B per-object sites (library format 12, table `object_sites` with Publish / Hold / Remove; upgrade rules; Sites sections; "Where is it" tab; Kept status for Image Objects); C posters (Words view Show/Faint/Hide, boxes drawn on top, a click never replaces a box, back to Select after drawing, length warnings, the **Text box** tool = **docs/IO_Standard_0.3.md** + docs/io/v0.3.example.json, PUB-075); D small fixes. Section F holds the next steps: an Image Object without its page (needs Web Content Standard and site changes), then 0.13 §E.

### 10.19 0.13.0 (13 Dec 2026): built

Built in one session from `docs/Facets_0.13_Spec.md`, in the order A, B, D, C. **No new library format** (IO style and new marks are in the IO's `data` JSON; IO proposals use `editorial_items` with `obj_kind = 'io'`; a job's end time is `publishes.info.finishedAt`). 193 tests pass (`tests/v013.test.ts`: 11 new).

**For the developer:**
- **A (Publish):** `src/shared/joblines.ts` (`jobLine` for a finished job, `runLine` for progress; pure, tested). `HistoryRow.finishedAt` from `info` (set by `setState` whenever a final result is written). `Publish.tsx`: the progress line (`RunLine`) sits above both tabs (`.pub-topline`); job rows show `lineOf(h, run)`; the Queue footer shows "Last job J-…: …"; `LogBox` re-reads every 2 s while its job runs, scrolls to the end, **Copy log**. `run.ts` logs `IMAGES` (check/upload/public check/making), `COMMIT` (sha or failure), `BUILD` (was `WEBSITE`) and `FAILED [code] at step "…"`.
- **B (keys):** `src/shared/keycheck.ts` (`cleanKey`, `keyWarning`). `KeyStore.set` trims with `cleanKey`; `KeyStore.state` adds `warnings` for saved keys; `KeyRow` shows the typed or saved warning; `testSite` puts warnings first; GitHub "Permission to write files: no" names the fix.
- **D (IO 0.2):** `io-types.ts`: `IOMark` has five shapes (`point`, `rect`, `arrow` with `from`/`to`, `circle` with `box`, `line` with `points`), `colour`, `labelOnPhoto`; `IOData.options` is `IOOptions` with nested `overlay`; register options gain `control: 'slider'`, `style`, `when`, `names`; helpers `optGet/optVal/optSet/optShown/cleanOptions`, `cleanMark`, `simplifyPath` (RDP) and `fitLine` (≤ 200 points), `markAnchor`, `moveMark`, `IO_LIMITS` (also each text field's `maxLength`). Style options are never stored as defaults (`defaults()` skips `style`). `publish/io.ts`: `IO_STANDARD = '0.2'`, `markRecord`, `optionFields` (0.1 options always as before; style options only when chosen and in play; `overlay` whole whenever chosen; full-width style only with `captionOn: image`). Editor: tools Arrow, Circle, Freehand; Select moves any mark (`moveMark`), arrow end handles, circle corner handles; colour swatches and Label on photo in the Marks list; **Style** section (`OptionControl`); `components/IOStyle.tsx` (`WordsLayer`, `lookOf`) draws the overlay and words on the canvas (guide) and in the rough preview; `PvMarks` draws marks in the preview. Tests: export = `docs/io/v0.2.example.json` field for field; 0.1 IOs unchanged; simplification.
- **C (Editorial 1.4):** `services/editorial/io.ts`: `planIOs` (Image Objects of the request's Stories, and the Collection page for `collection`; `wants` = all words or the missing ones), `writeIOEntries` (`images/io/<IO id>-<n>.jpg`: cut to the crop, marks drawn by `marksSvg`), `ioRequestMd`, `ioCsvToResponse`, `ioProposals` (only `wants`; type/photos/crops/marks changes listed and ignored), `ioWordNow`, `setIOWord`. `request.ts`: standard **1.4**, fields `io.text/io.items/io.marks` (dropped from the plan when no IO comes), `spec.ioWords`, `request.json › imageObjects`, `standards/IO_Standard_0.2.md`, spec stores `ios` (IO id → wants). `response.ts`: `imageObjects` and `image_objects.csv`; items `obj_kind 'io'`, field `io.<group>.<key>`, extra `{ key, ioId, item, photo, ref, n }`; accept/undo through `setIOWord` (an empty text word removes the key); provenance field `text.headline` / `items.alt:<ref>` / `marks.note:<ref>#n`. `Api.approveImageObjects(requestRow)`: IOs with accepted words and nothing pending → Ready (one step), `syncOrders` on sites that take IOs, `markIOSource` (orders.ts). Editorial review: `ObjectCard` kind `io` with `IOCut` (ImageObjects.tsx), labels from the register, guide-length tag; request dialog: **Image Objects: words for**; Approve and queue confirms with the list of Stories and Image Objects.
- Docs: Editorial Exchange Standard **1.4** (sections 5.7, 7.5, 9.15). The same text goes to `SCMWJTT/photo` when that repository is next touched (not done in this session).

**Differences from the spec:** none of substance. The overlay's `from` is written only when chosen and not "The side the words are on" (the site's default). "Only those missing words" counts an Image Object's own word for a photo as missing even when the photo has its own text (the request sends that text as `own`).

### 10.18 0.13.0 plan (13 Dec 2026): agreed, built as 0.13.0 (section 10.19)

The owner tested 0.12.1 on io.cynmark.app: publishing by Image Objects works (after fixing an R2 Access Key ID
that had 53 characters and a GitHub token that did not list `SCMWJTT/io`). He is away for some weeks and wants one
more build to test: **docs/Facets_0.13_Spec.md**:
- A. a one-line status on every publish job, a progress line, and the log open by default
- B. key checks when site settings are saved
- D. posters and drawing, **IO Standard 0.2** (`docs/IO_Standard_0.2.md`, `docs/io/v0.2.example.json`)
- C. the editorial loop with Image Objects (**Editorial Exchange Standard 1.4**, written in that build; the owner now
  uses the ChatGPT app with the request zip)

Build order A, B, D, C. **Another team builds io.cynmark.app from these documents**; Facets only sends. Map Group,
Story Icon and Story Bar come after the owner's test.

### 10.17 0.12.0 (12 Dec 2026): Image Objects, build 1, built

Agreed with the owner the same day and built in one session from `docs/Facets_0.12_IO_Build_1.md`. The owner's
direction: everything is test data; trim the 1.0 rules to accelerate; Facets is content-agnostic; a **new, plain IO test
site** (separate repository, not yet created) shows the result, Fotografia stays as it is until Facets is richer.

**What was built (for the developer):**
- **Storage** (library format 11): table `image_objects` (integer `id` for Tx/undo, `io_id` = `IO-<uuid>`, type, owner
  kind + `series_id`/`part_id`/`site_id`, `slot`, `ord`, `status` draft|ready, `revision` (+1 on each Mark Ready), `data`
  JSON in library row ids). Service `services/imageobjects.ts` (`readImageObjects` leaves out IOs of deleted Stories or
  Collections and adds `live`/`waiting` site ids from `published_records` / `publish_orders`; `createIO` with defaults:
  covers, Story card headline and destination, grid source = owner; `updateIO`, `setIOStatus`, `duplicateIO`,
  `deleteIO`, `reorderIO`). `imageObjects` is in the snapshot and in deltas (touched `image_objects`, `series*`, `sites`)
  and is re-sent after each queue sync. API: `imageObjects`, `ioCreate`, `ioUpdate`, `ioSetStatus`, `ioDuplicate`,
  `ioDelete`, `ioReorder`, `ioTypes`.
- **One type register**: `src/shared/io-types.ts` (`IO_TYPES`: owners, slots, photo counts, canvas tools, fixed aspect,
  words, per-photo words, options, destination/source), plus `ioProblems`, `paragraphs`, `plainText`, `quoteOf`,
  `clampBox`. Adding a type = an entry + its rough preview (`Preview` in `ImageObjects.tsx`) + a case in `fitIO` if needed.
- **Publishing** (`publish/io.ts`): `buildRecords` adds `imageObjects` + `ioChecks` only when `site.config.imageObjects`
  (absent otherwise, so older sites' deliveries are byte-for-byte as before). `buildIORecords` resolves Photo IDs,
  `SER-…`/`p<no>`, cleans words with the delivery cleaner, rebuilds the body anchor quote from the delivered write-up,
  writes options at top level (`fade`, `side`, `layout`). `fitIO` (items left out when their photo is not delivered,
  links dropped, null when the page is missing or too few photos) is used both when building and in `mergeRecords`
  (step 8), so the invariants hold with IOs. `Published.imageObjects`, `Plan.ios`, `published_records` kind `io`,
  `planAll`, `publishedFrom(Folder)`, `savePublishedSet` all carry them. `orders.ts`: kind `io`, item key `io:IO-…`,
  source `image objects`; Ready new → publish, changed hash → update, row deleted → remove, Draft → nothing (site keeps
  its version), held (PUB-070, or PUB-071 with too few photos) → a Blocked order. Rules PUB-070 (locked Block) to
  PUB-074 (Warn) in `rules.ts` and docs/Error_Codes.md. `diffAgainst` adds `io:<id>` record hashes; `deliveryFiles`
  adds `manifest.imageObjects = { standard: '0.1', objects }` and `counts.imageObjects`; `standard` stays `1.6`.
  `sitesWithWork` includes sites that own home-page IOs.
- **Interface** (`components/ImageObjects.tsx`): Inspector tab **Image Objects** (key `imageObjects`, in the Collections
  module's default tabs; the Library keeps its four defaults, the tab can be added with **+**): page list grouped by slot
  with status (Draft / Ready / Waiting to publish / on site), problem count, menu (Edit, Ready/Draft, Duplicate, Move
  up/down, Delete); one photo → its uses; several → Create Image Object from selection (type → page). Settings › Sites:
  **Send Image Objects** + `SiteIOList`. The **editor** (`IOEditor`, store `ioEdit`) replaces the workspace (App.tsx)
  rather than sitting in the centre pane between the panels: left photos, centre canvas (SVG overlay in 0–1 units, crop
  mask, HTML handles and numbers, aspect presets, zoom), right words/options/anchor picker/links/rough preview. Leaving it
  by a module button or Go to saves pending changes as one step; Back asks first. Publish › Go to on an `io` order or
  check opens the editor (`cmd.goTo` kind `io`).
- **Tests**: `tests/v012.test.ts` (storage + undo, defaults, problems, paragraphs; queue: no IO for a site without the
  switch, publish/update/draft/remove, Blocked PUB-070, PUB-071; merge invariants with IOs; a delivery saved to a folder
  carries the manifest section and hashes). Upgrade tests strip format 11 (`stripFormat11` in helpers).

**Differences from the build spec:** reorder in the list is Move up/down (menu), not drag; the editor takes the whole
workspace instead of the centre pane only; the Library's default tabs are unchanged (add Image Objects with **+**).

**0.12.1 (13 Dec 2026): R2 upload fix.** The first publish to io.cynmark.app failed twice with PUB-103 "R2 answered 400"
on the first image, while Test connection (PUT + GET) passed. Publishing first sends HEAD to see if an image is already
there, and a HEAD answer has no body, so the reason was lost. Now `R2.exists` falls back to a one-byte GET
(`range: bytes=0-0`; 200/206/416 = there, 404 = not) and, if that fails too, throws with R2's code and message;
`r2Explain` adds `<Message>` (or the first 200 characters of a body with no code). In `run.ts` a failed check no longer
stops the upload: Facets uploads anyway and, if the upload fails, the error names the upload and includes the check's
reason; both go to facets.log. Cause on the owner's bucket still unknown; the next failure will say. Test in v012.

**Next:** the owner creates the IO test site repository and adds it as a site with Send Image Objects on; a separate
session builds the site from `docs/IO_Standard_0.1.md` and `docs/io/v0.1.example.json` (build spec §7). Then the
acceptance checks of build spec §9; then the later items of §8 in order.

### 10.16 0.11.0 (11 Dec 2026): publishing rebuilt around orders and jobs, built

Built in one session from `docs/Facets_0.11_Publishing_Spec.md` (the owner asked for the publishing module first; the
Image Objects spec (`docs/Facets_Image_Objects_Spec.md`, "IO" with its VIP images) waits: its gaps (an order kind for IO
edits, the complete IO list built from published records + orders, IO rule codes, VIP vs Key, the site's preview
profile) are to be settled and the spec shortened with the owner before it is built on top of 0.11).

**How it works (for the developer):**
- **Orders are worked out, not stored by ticks** (`publish/orders.ts`): `candidates()` compares what the library would
  send now (`selectContent` + `buildRecords`, with image details of photos not made yet taken from the published record)
  with `published_records`, and `applyCandidates()` brings `publish_orders` in line: new orders for new candidates,
  updated ones (same id; the changes list grows), waiting ones with no candidate removed (so Undo takes an order away).
  A cancelled order keeps its `fingerprint` and returns only when its item changes again. `queueJob` (0.10.3) is now a
  no-op; `publish_jobs` stays in the library unused (the waiting 0.10.x jobs are worked out again as orders, not copied).
- **When:** `Library.onChange` (new, called after every action, undo and redo) → `Api.scheduleOrders()` (2.5 s
  debounce) → `Publisher.syncOrders()` for each site with work, then an `orders` event to the interface (status bar
  count, queue refresh). Preview and Publish work it out again themselves.
- **Only ordered changes go** (`publish/merge.ts`, pure): `mergeRecords(fresh, published, plan)`; Collections, Stories,
  photos and Albums take the fresh record only when ordered (a Collection's first Publish takes all its ticked Stories);
  memberships, counts, Album numbers and Shoot dates are worked out again from the result. Tested invariants: nothing
  ordered = exactly the published set; everything ordered = exactly the fresh build. Live photos held only for a missing
  file or Photo ID stay in their Stories as they are (`plan.keep`).
- **Published records** (`publish/published.ts`): saved after the site received a job (`Publisher.delivered`), after
  Save to folder, and caught up from the delivery folder when a job is confirmed later (`catchUpLocal`). Before every
  preview and job `ensurePublished` compares with the site's ledger: newer on the site (first run after the upgrade, a
  rollback) → read from the delivery folder of that publish, else from the site's `content/*.json`; if neither can be
  read, PUB-001 holds the job. Feature packages not ordered are copied from the last delivery folder.
- **Jobs** are rows of `publishes` with `job_no`, `result` (live, received, build_failed, refused, failed, waiting, saved),
  `result_code`, `build_url`, `info`. `webStatus` (Check again) moves the result between received / build_failed / live.
  Orders of a job that failed or was refused go back to the queue with the reason (`returned`).
- **Rules** (`publish/rules.ts`, table `site_rules`): codes, defaults, locked ones; PUB-020/021 change what
  `selectContent`/`photoHold` hold and what the privacy audit checks (only photos sent fresh); PUB-051 at Warn/Off sends a
  Story under its nearest published Story (`buildRecords` re-parents). Extra codes added beyond the spec's table:
  PUB-022 (Collection Private/Internal, locked), PUB-046 (no Primary Facet anywhere, locked), PUB-052 (nothing in it can
  go, locked), PUB-1xx/2xx as listed in `docs/Error_Codes.md`.
- **Interface:** `components/Publish.tsx` rewritten (Left: Queue / Jobs tabs with counts; Middle: order or job table and
  the Publish button; Inspector › Details: order or job). Settings › Sites › **Rules** (`Websites.tsx` `SiteRules`).
  `commands.ts`: `goTo(target)` (Go to; `Commit` fields carry `data-field`), `publishStory` / `tickCollection` ask before
  unticking something live. Editorial review: **Approve and queue** (`approveAndQueue` in `api.ts`). Help › Publishing
  error codes (`ErrorCodesDialog`).
- **Spec deviations (small):** orders keep `kind` (story, feature, collection, photo, album) plus a separate `action`
  (publish, update, remove) instead of a "remove" kind; Save to folder is the "test destination" (a second site without
  GitHub works through it); a job's log is per Publish ID as in 0.10.4.
- Tests: `tests/v011.test.ts` (merge invariants, queue, Undo, Cancel, codes, rules, review) and "0.11: orders and jobs
  (spec §12)" in `tests/v060.test.ts` (two destinations, un-ordered edits stay out, Live means verified, held photos
  listed, rules, urgent withdrawal, upgrade). Screenshot library (`tests/shotlib.test.ts`) makes a queue with every
  status. In this sandbox Electron needs `--disable-gpu --disable-dev-shm-usage --in-process-gpu` for screenshots.

**Open / next:** the owner's Fotografia note (skip a Feature it cannot read instead of failing the whole build); the
clean-up of hidden rules in other modules (new Shoots default to Private, etc.); then the Image Objects spec, shortened.

### 10.15 0.11, publishing rebuilt (agreed 11 Dec 2026; built as 0.11.0, section 10.16)

After testing 0.10.4 (P-0014, P-0015 went through, Buccoo Reef and the Scarlet Ibis Feature published) the owner asked
for publishing to be made user-focused. Agreed plan: **docs/Facets_0.11_Publishing_Spec.md** (merges the owner's model,
Claude's proposal and a team member's review in `temp/publishing-recommend.txt`). In short: orders from every module
go to a per-site queue, checked when queued (Ready / with warnings / Blocked, with error codes and Go to links); Publish
sends the Ready orders as one numbered job; only ordered changes go (Facets keeps the last published record of each
item); Live only after the website build is confirmed; per-site Rules (Block / Warn / Off, a few locked). The owner
chose all of Claude's recommendations: edits to live content queue automatically as Ready, only ordered changes go,
rules per site. Build it in a fresh session as one update.

Known from P-0015: the website build check asks for the wrong permission in its message (needs **Checks: read**), and
"Live" is shown while the build is unconfirmed; both are covered by the plan.

### 10.14 0.10.4 (10 Dec 2026): publish logs and the website build

**What went wrong with 0.10.3:** the cleaner (`makeCleaner` in `build.ts`) collapsed double spaces in any text it changed; the Scarlet Ibis Feature `index.md` had a raw name swapped, so its YAML front matter lost its indentation and Fotografia's Astro build failed (P-0012, P-0013 committed and received, Cloudflare Pages failed; the live site stayed at P-0011). Facets said Published because it only watched the receiving job. Fixed: removed names leave a marker and only that spot is tidied; test in `tests/v0103.test.ts`. **Site note (not done, owner to decide):** one bad Feature file stops Fotografia's whole build; the site could skip a Feature it cannot read instead (its build already skips Features with `[VERIFY` etc.).

- **Log file per Publish ID:** `exports/sites/<key>/logs/<P-id>.log` (`Publisher.lg`, lines buffered until the ID is known; a later try with the same ID appends; early stop → `stopped-<stamp>.log`). Lines: site read, content and diff counts, HELD, NOTE, PRIVACY, JOB taken/held, step changes, commit, site answer, WEBSITE. `readLog`, `openLogs`; API `publishLog`, `openPublishLogs`.
- **Website build:** `GitHub.siteCommitFor(publishId)` (the site's own "Publish P-…" commit) and `GitHub.checkRuns(sha)`; `Publisher.webStatus` keeps a failed build in `publishes.error` (state stays live) and clears it when built. `watch()` waits up to 5 minutes after the site receives a publish. `refreshPublishes` checks the latest live publish. Jobs of a live publish with an error show **Site build failed**. A fine-grained GitHub key needs read access to Checks; without it the status is "Not known" with that hint.
- **Publish page:** a job's expanded line shows its notes and the publish log; each past publish lists its jobs; the Inspector tab "Details" (key `publishItem`) shows the job or publish, website build and log (Copy, Open the logs folder). Text on the page is selectable (`.sel`, `.logbox`).
- **Error codes:** none yet in Facets (messages are plain text). Owner asked to consider them for the next build.

### 10.13 0.10.3 (10 Dec 2026): the Publish page rebuilt as a job queue; warn, never block

Asked for by the owner after his first publishes: too many blocks and checks, failed jobs he could not find, messages that told him nothing, thumbnails he did not need. "Warn but still publish in a log… We can easily check the site after publishing and then come back and correct."

- **Library format 9** adds `publish_jobs` (site, Collection, Story or NULL, kind story|feature|collection|remove, label, created, `publish_row` = the publish that took it (NULL = waiting), `notes` JSON, `held` reason). No migrate step. Jobs are written through the Tx (`queueJob` in `publish/jobs.ts`, called from `setStoryPublished` and `tickSeries`), so Undo removes them.
- **The queue:** `Publisher.record()` (not Save to folder) calls `takeJobs`: every waiting job, and every job whose publish failed, points at the new publish with the notes about its item (`RuleNote.seriesId/storyId`; Collection notes go on the Collection job when one is in the publish, else on its Story jobs). Items held back keep waiting with the reason. A publish that stops before anything is recorded writes "The last publish stopped: …" on the waiting jobs. Status is derived: publishes.state live → Published (with notes), failed → Failed (taken again next time).
- **Only holds:** a Private or Internal photo, a photo with no Photo ID, a missing file (`photoBlock`); the Collection itself Private/Internal; no usable Primary Facet anywhere; a Story with no photos that can go; a Story under an unticked Story. The site unreachable stops the publish (as before).
- **Now notes, not blocks:** `[VERIFY…]` anywhere (removed by `makeCleaner` in `build.ts`); camera file names (swapped, or taken out when the photo has no Photo ID; Feature article text files too, via `featureFiles(c, log)` returning cleaned `text`); Collection and Story covers (fall back to the first photo sent); Seed stage (no longer skipped); Feature article problems (Story goes, article stays behind). The privacy audit stays as a last resort (it should never fire now for names).
- **Publish page** (`components/Publish.tsx`): the stops, compact progress, the job list (expandable log, Open it, Take off the queue), "Also in this publish" summary line, "Show N other notes", note field, Publish and Save to folder. Thumbnails, tabs and the photo-pair views are gone. History on the left unchanged.
- Tests: `tests/v0103.test.ts`; blocking tests in v060/v080/v090/v0100 rewritten to the new rule. Screenshot library makes a site with one publish and waiting jobs.
- **Owner's notes still open for the clean-up version:** new Shoots default to Private (lock on every tile); too many hidden rules elsewhere. The Fotografia changes he mentioned (no COL codes on cards, showing 1.6 fields) wait for his request.

### 10.12 0.10.2 (9 Dec 2026): privacy check on the first Story publish

After Photo IDs and a Collection cover, the owner's Mot Mot publish stopped at "Privacy check: series.json contains a camera file name" (twice: the raw-name list and the raw-name pattern). 0.10.1 swapped raw names only in summaries, narratives and Story captions; 0.10.2 swaps them in **every string** of the Collection and Feature records (`deep(pub())` at the end of `buildRecords`), and the audit message now names the raw name and where it is (`in "<Story or photo name>" (<field>)`), with what to do. A raw name of a photo with no Photo ID is never swapped (the check still stops it). Owner's notes for the clean-up version: the Collection cover rule ("must be a photo in a published Story") was hard to find and fix; publish blocks and checks are too many and too scattered; new Shoots default to Private, which locks every photo's tile.

### 10.11 0.10.1 (9 Dec 2026): first real publish of a Story

The owner's first Mot Mot publish showed "No changes" with 12 Blocked: the bird photos (imported for the test) had **no Photo IDs** (no Shoot, so never named), so the Story and the Collection were held back; the reason only showed in the Blocked tab and on the photo. Fixed in 0.10.1: the Story tab warns with **Select them** and the steps; Publish › Blocked gives the reason with the steps; the publish headline says "N held back (see Blocked)". And because his request was imported before the photos had Photo IDs, its narrative kept raw names (import can only swap a ref for a Photo ID that exists): `buildRecords` now swaps raw names for Photo IDs at publish too (`pub()` in `publish/build.ts`), for Story summary, narrative and Story captions and the Collection Scope. Test: `0.10.1` block in `tests/v0100.test.ts`. Also remember: a `[VERIFY` left in any Story text holds that Story back (by design).

### 10.10 0.10.0 (9 Dec 2026): the Living Story Tree, built

**One build** from `docs/Facets_0.10_Spec.md` (Build 1 + Build 2 together, at the owner's request: "one or two stages", all tabs kept so he sees everything).

**Decisions made in the build (the owner agreed on 9 Dec):**
- All Inspector tabs kept; new ones added. Saved tab choices for the Collections module gain Story, Text, Editorial, Milestones once (`prefsVer` 8).
- **Special photos:** pins are the writer's working marks; when a request closes, the pinned photos become **Key** (one tick, on by default) and points and pins are cleared (on by default). The owner marks once. Options are set on the review screen before the last decision (no extra dialog); stored in the request's `spec.close`.
- The Perspective tab is called **Text** (the word Perspective appears only in Settings › Editorial and the standards until a second Perspective exists, 0.11).
- **Storage choices (simpler than the spec, same behaviour):** the General Perspective's summary and narrative stay in `series_parts.summary` / `writeup` (no copy, so nothing can drift and a rollback to 0.9.1 reads them); `story_perspectives` holds headline, reader note, takeaway, what next; `story_perspective_photos` the Story's image texts. Points are the existing `series_parts.brief` (shown as Points; no move). Milestone snapshots are a `data` column of `milestones` (no separate table).
- Review prompts count only once a Scope or narrative exists (a new Collection's Stories are not "changes").
- **Found by the end-to-end test:** the standard asks writers to cite photos by `ref` (the raw name) in narratives, and the privacy check then blocked the publish (camera file name). Import now turns every `ref` in text into the photo's Photo ID (standard 1.3 §9.11). Also found: some of the owner's raw names carry a **doubled date** (`20130821-20130821-GZ3A4713`, from a Lightroom export naming); the identities CSV import matches both forms.
- `tests/sample.test.ts` used to delete the whole `samples/` folder; it now only replaces `samples/P-0001` and `samples/r2` (the owner's `samples/birdsoftt` is kept).

**Where things are:**
- Engine: `src/main/services/story.ts` (base layer, image texts, needs, pins, close of pins, milestones, coverage, identities and CSV); review prompts `noteChangeBelow` in `series.ts`; editorial 1.3 in `editorial/request.ts` (scope type, perspective, textsFor, approach, REQUEST.md in the 1.3 order) and `editorial/response.ts` (headline, `photoTitle`/`photoCaption` items with `useAsOwn`, `need` items, Story sources, refs → Photo IDs, `closeRequest`, `setCloseOptions`, `STABLE_MS`); publishing 1.6 in `publish/build.ts`; milestones at publish in `publish/run.ts` (`record`).
- Interface: `components/StoryTabs.tsx` (Story, Text, Editorial, Milestones tabs; Collection growth; Identify and New Story windows); pins on tiles (`Tile.tsx` `pin` prop); Collections module marks and menus (`SeriesWorkspace.tsx`); review screen and request dialog (`Editorial.tsx`); Writers tab for many photos (`Inspector.tsx` `SharedIdentities`); Settings › Editorial General Perspective and approach notes (`Dialogs.tsx`); File › Import Identities (CSV).
- Tests: `tests/v0100.test.ts`, fixtures `tests/birds.ts` (loads `samples/birdsoftt`), screenshot library `tests/shotlib.test.ts` (`FACETS_MAKE_SHOT=/tmp/shot npx vitest run tests/shotlib.test.ts`, then the harness of 3.3 with `FACETS_LIBRARY=/tmp/shot/Birds.facetslib`; set `NODE_OPTIONS=` first in this sandbox).
- Acceptance test material: `website/editorial/identities.csv` (82 rows from the eight editorials; species named in their captions; the White Egrets set marked probable); imports into the sample with none missing.

**Not built from the spec (small, for 0.11):** the stage filter in the left tree (stages show as a letter mark: S, M, R; Growing shows none); Perspective selection/order per photo (spec says 0.11 anyway).

## 11. Known limitations and loose ends

- Map tiles need an internet connection (street and satellite). Offline, markers still show.
- The editing table cannot edit keywords or status (use Details); status may be made editable once Ready checks exist.
- Collections module: the photos pane is a plain grid (not virtualised); fine for Collections of a few thousand photos. Reordering by drag works within a Story (own photos) or the whole Collection.
- Hierarchies: Expand all opens every keyword of the column; very large Lightroom trees are best explored with the search box.
- In the Map module Ctrl+A now selects the map's main layer (fixed in 0.5.0).
- The 100,000-photo targets (§30) have been tested for import/filter (`tests/scale.test.ts`) but not for the Map module.
- Restore keeps the backup's `library_id`; opening the original and the restored library at the same time is allowed (they are separate folders).
- Sidecars overwrite an existing `<name>.xmp` of the same name.
- Menu items for later stages are visible but disabled, each showing its stage number.

---

## 12. Tests

| File | Covers |
|---|---|
| `tests/core.test.ts` (17) | Library create/open/upgrade, Legend refusal, import matching and variants, IDs, trees and node IDs through rename/move/merge, undo/redo across restart, field edits |
| `tests/stage23.test.ts` (17) | Sets, Shoots, codes, Collection rules, overlap, taxonomy import/export, cross-references, re-read metadata, Filter manifest |
| `tests/scale.test.ts` (3) | Large-library import and filtering performance |
| `tests/v030.test.ts` (3) | Short names (suggest, unique, ≤ 10, undo) and upgrading a format-1 library |
| `tests/v040.test.ts` (7) | Place Facet (new and older libraries), Collection Stories and representative photos, Secondary limits, row edits, JSON backup → identical restore, CSV, sidecars without changing the JPEG |
| `tests/paste.test.ts` (3) | Excel clipboard parsing, Filename matching, unmatched/ignored/invalid handling, fill-down |
| `tests/v050.test.ts` (3) | Quick keywords (cleaning, Subject › Unsorted, reuse, undo); sidecar report folders and failures |
| `tests/v060.test.ts` (16) | Eligibility, positions (full, 3 decimals, approximate, private place), determinism, differences and withdrawals, Feature tags, image cache and metadata (camera kept, no GPS or serials), delivery and sidecars, privacy audit, repository-store delivery and Check a delivery (also a tampered one), publishing against a fake GitHub + R2 (waiting, live, refused, failed upload, branch moved, Save to folder, Remove images now, rollback dispatch) |
| `tests/v070.test.ts` (18) | Collection Stories (depth, top of level, numbers never reused, several Stories, move/copy/take out, delete Story), new empty Collection, Delete Collection (undo, purge on reopen, ID kept), short names 30, Theme warning, title maker, Working group colours and legacy import, keyword path/move across trees/merge/delete, suggestions, Website view = delivery counts (Unsorted not published), format 4 → 5 upgrade with Stories, standard 1.3 records and node redirects |
| `tests/v070store.test.ts` (2) | Sticky selection at store level |
| `tests/v090.test.ts` (14) | 0.9 Build 1: format 7 upgrade, Story identity and Facets, slugs, publishing a Story, Make a Story from…, only published Stories publish, covers, standard 1.5 records and redirects, Feature roles and articles, editorial 1.2 (types, own Facets, roles, style, standards, Answer ready, Feature package import, editorial state), no old words in the interface |
| `tests/v090b.test.ts` (17) | 0.9 Build 2: every position format, move/copy rules, selection buffer and selection across modules (and a restart), every thumbnail option draws something, profiles and presets, hover card, "will publish", Feature roles only in their Story, the Collections module uses the shared tile, every old field in one Inspector, module tab defaults, menus (≤ 8, same always block), strings table |
| `tests/v014.test.ts` (10) | 0.14: upgrade 11 → 12 (Publish where allowed, Held where the tick is off, the untick Remove cancelled, report and notes); permission only (allowing sends nothing, withdrawing makes a notice, Choose what to remove, the last Story removes the Collection page); per-object sites (A and B, all allowed, undo, many at once, new Stories); an Image Object with its Story on Hold, PUB-070 with its fix; Kept; Text box export = `io/v0.3.example.json`, crop fractions, cleaning, PUB-072 and PUB-075; poster defaults; words |
| `tests/v060a.test.ts` (13) | Format 3 → 4 upgrade; sites (defaults, presets, accuracy, key frozen after publish, undo); ticks on photos, Collections (Public only), Sets, retired sites; ticking is not an edit; changed since publish; key store; SigV4 example; R2 test with a fake bucket; GitHub test and site contents against a fake server |

Rule: every new feature that touches the data gets a test; every new library format gets an upgrade test from format 1.

---

## 13. Starting the next session (checklist)

0. **After 0.10.0:** read section 10.10, then ask the owner for his notes from the acceptance test (spec §12).
1. Confirm access to `SCMWJTT/facets` (push) and `SCMWJTT/legend` (read). Clone, `npm ci` as in 3.2, `npm test`, `npm run build`.
2. Read this file, then `docs/Facets_0.6_Publishing_Spec.md` and `docs/Web_Content_Standard.md` (they win over the brief), then brief §14 privacy and §26 storage. Fotografia's side: `SCMWJTT/photo` docs/06.
3. Ask the owner the open questions in section 10 (short, with recommendations), then build.
4. Use the task list; check the app with screenshots (3.3); run tests; bump the version; release through CI (3.4); send the installer with a short plain-language summary of what changed and how to try it.
5. **Update this file** before the session ends: status table, decisions log, stage plan, next build, known limitations.
