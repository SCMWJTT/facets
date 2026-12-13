# Facets

Facets is a Windows desktop application by **Cynmark Systems Limited**. It turns an edited photographic archive into a structured, searchable, privacy-controlled library and (in later stages) publishes it to websites as JSON. It reads the exported JPEGs and never changes them.

© Cynmark Systems Limited. Facets and its concept are owned by Cynmark Systems Limited. All rights reserved.

The full brief is [docs/Facets_Requirements.md](docs/Facets_Requirements.md). Facets is built in the stages of its section 29.

## Version 0.1.0: stage 1, Foundation

- **Installs beside Legend.** Its own app ID (`app.cynmark.facets`), program folder, settings folder (`%APPDATA%\Facets`) and library format (`*.facetslib`). Facets refuses to open a Legend library and never writes to one.
- **Complete data model.** The library database already holds every table the later stages need (Series, Facet trees, domains, palettes, sites, the operation history, AI exchange, workflow progress), with full-text search and a spatial index. Future versions only add to it.
- **Five Facets and Location.** A new library has Subject, Activity, Event, People and Theme with their starter top levels, plus the Location tree. People › Family is Private.
- **Import.** Folders of JPEGs, matched by raw key. Importing the same folder again changes nothing. Re-exported files keep all catalogue data. Two files with one raw key ask: variants or replacement. Lightroom keywords map into the Facets (Options › Keyword root mapping) and arrive as **Internal** tags until reviewed. An import can be told **not to retain location** for private places.
- **Views.** Grid, table and single view. The whole photo always fits its tile, portrait or landscape, and the footer text always shows.
- **Thumbnail display.** Up to three footer lines, each icon switchable, seven sizes (slider or Ctrl+wheel), and the presets Clean, Cataloguing and Locating. View › Icon legend explains every icon.
- **Menu bar** (File, Edit, View, Organise, Tools, Options, Help, with Alt access keys) and workspace tabs. Commands from later stages are shown greyed with their stage number.
- **About Facets** with the ownership notice, also shown on the welcome screen.
- Carried over from Legend: the look, describe and bulk editing, copy and paste fields, undo and redo, shoots and Photo IDs, the name registry, the hierarchy explorer, and the small Locate map.

## Version 0.2.0: stages 2 and 3, Sets, Shoots, Facets and Series

- **Title bar:** the modules (Library, Map, Series, Hierarchies, Registry, History) sit on the right in larger type, like Lightroom. The menus are File, Edit, View, Organise, Tools and Help (Settings is under Edit). The library name is in the status bar.
- **Single view:** drag the bar under the large photo to give the thumbnails more rows. The thumbnails are the same tiles as the grid, with the same icons, footer lines and sizes (Ctrl+wheel).
- **Sets as the working scope:** click a Set to make it active. Beneath it the navigator shows its Shoots, Series and Facet entries, with counts that filter the Set when clicked. A scope switch (Active Set / All Library / Current selection) sits at the left of the toolbar. Each Set remembers its filters, sort and view, and Facets reopens the last Set after a restart. Set commands: add or remove the selection, replace contents, duplicate, rename, archive, and New Set from the current view.
- **Shoots:** Tools › Propose Shoots suggests Shoots from time gaps and position jumps. Nothing is created until you accept. Shoot details show the derived date span.
- **Facet trees:** cross-references between entries in different trees (Hierarchies, entry details). Short codes work in every picker. Tree files: export one tree or all trees as JSON, and import a tree file with a preview first. Node IDs are kept, so keyword trees built in a test library can be carried into new libraries and later versions. Tidy-up report. Adding a sixth Facet is a guarded, advanced action.
- **Series:** New Series from the selection (Ctrl+Shift+N) with a warning when it would largely repeat another Series. Each Series has a permanent ID (SER-000001), one Primary Facet and keyword, supporting keywords, summary, narrative, cover, up to 12 featured photos, a manual or capture-time order, places, an anchor, privacy and status. It appears once in the navigator under its Primary Facet. The Series workspace shows every Series as cards with the full editor. The inspector's Series tab lists a photo's Series, and becomes the Series editor when a Series is the target. "Apply Series keywords to members" is an explicit, previewed, undoable command. The Registry lists every Series ID with its earlier titles.
- **Filter manifest** (File › Read Filter Manifest) and **Re-read embedded metadata** for chosen fields (Tools).

## Version 0.3.0: working groups, the Map module and simpler Series

- **Working groups** (T001, T002…): quick, throwaway selections. Select photos and press Ctrl+T. They sit in the navigator, can be shown, added to, named, saved as a Set or deleted. They are kept on this computer, not in the library.
- **Map module**: the thumbnails are replaced by a map. The main group (the current Library view, or a working group) shows as thumbnails that grow as you zoom in; other working groups show as coloured pins; "All photos" adds every placed photo as grey dots. Click to select (Ctrl adds), Shift+drag a box to select, the crosshair tool places the selection. The navigator and inspector work as in the Library; drag the selection strip onto a Series, Set or group.
- **Small Locate map**: a pin button stops it zooming to each selection, and the bar under it changes its height.
- **Series**: each has a unique short name (up to 10 characters) and is shown as "SER-12: Short". The navigator lists them in number order. Thumbnails show a third line ("Series: SER-12: Short", "Series: 12, 24" or "Series: None") and a blue badge at the top right; clicking the badge selects that Series' photos in the view.
- **Icon bar** above the grid: every thumbnail icon with its meaning and count. Click one to show only those photos.
- Library format 2: adds the Series short-name column. Older libraries are backed up and upgraded when opened; nothing is removed.

## Version 0.4.0: editing, Series parts, Place, backups

- **Place** is the sixth Facet ("Which place is this about?"), separate from Location (the map position). Older libraries gain it when opened.
- **Series parts**: a return visit becomes Part 2, Part 3… of the same Series. Each part has a label and a representative photo (shown on the map). Up to two keywords per Series can be marked **Secondary Facets**.
- **Inspector**: tabs are Details (Describe and Keywords together), Locate, Shoot, Series. Drag the panel as wide as three-quarters of the window; when wide, Details shows two columns. The Series tab shows the wider Series of the selected photos, their part, and every part.
- **Editing table** (Table view): Filename first, then the columns you choose (Columns…, with saved layouts). Type into cells; copy rows for Excel and paste them back. Pasted rows are matched by Filename and every change is shown before it is applied (one undo step). "Selected" lists just the photos you had selected.
- **Map**: "Series" view shows one thumbnail per Series part (with its photo count), filterable by Facet; other photos in the Library view appear as small markers, merged with a number when crowded. In the Map module the Locate tab shows the selected photo instead of a second map.
- **Thumbnails**: the Series badge is gone; the second line now carries a keyword count (click it to see the keywords), the number of Sets the photo is in, and a status dot.
- **File menu**: Back Up Everything (JSON) and Restore from Backup rebuild a complete library; Export Spreadsheet (CSV) gives one row per photo; Write Sidecar Files (.xmp) writes catalogue data beside each JPEG without touching it.
- Library format 3: adds Series parts. Older libraries are backed up and upgraded when opened; nothing is removed.

## Building keyword trees on a test library

Everything you build is kept when you install a newer version: libraries are only ever added to, never rebuilt. You can also move your trees between libraries: in Hierarchies, choose **+ › Export all trees (JSON)**, then in another library **+ › Import tree file (JSON)**. Entries keep their IDs, short codes, aliases and cross-references.

## Installing on Windows

Run `Facets-Setup-x.y.z.exe`. It installs for your user only (no administrator rights), lets you choose the folder, and adds a desktop shortcut and a Start menu entry named Facets. Windows may show "Windows protected your PC" the first time, because the installer is not signed yet: choose **More info**, then **Run anyway**.

Installing a newer version over an older one keeps everything. Uninstalling never deletes a library; it asks whether to remove Facets settings as well (the default is No).

Every push of a version tag (for example `v0.1.0`) to GitHub builds the installer on a Windows machine and attaches it to the release under **Releases**. It can also be built from the **Actions** tab ("Build Windows installer", then "Run workflow").

## Where things are stored

| What | Where |
|---|---|
| The catalogue | `Name.facetslib\library.sqlite` |
| Thumbnails | `Name.facetslib\thumbs\` (rebuildable) |
| Automatic backups (last 30) | `Name.facetslib\backups\` |
| Logs | `Name.facetslib\logs\` |
| Window layout and interface preferences | `%APPDATA%\Facets\` |

## For developers

Node.js 22 or newer. `npm install`, then `npm test` and `npm run dist` (the installer appears in `dist`). The reference implementation is SCMWJTT/legend.

## Version 0.5.0: steadier Series editing, large preview, table and Series module

- **Series tab stays put.** The Series tab sits beside Details, Locate and Shoot and edits the whole Series the selected photos belong to. Clicking photos inside the Series no longer flips the panel back. When the photos are in several Series, chips at the top choose which one.
- **Large preview in Details.** The selected photo is shown across the width of the panel. Drag its bottom edge to change the height. Arrows (and the left and right keys) step through the selected photos; with one photo selected they move to the next photo shown. The picture button on the tab row hides it.
- **Quick keywords** in Details: type words separated by commas. They go to Subject › Unsorted, to be moved or merged later in Hierarchies.
- **Selection:** Select Inverse (Ctrl+Shift+I) and Select All work on whatever is shown: the Library view, the Map's main layer or the Series module's photos. A tick button on the toolbar has Select all, Select inverse and Select none.
- **Editing table:** drag the edge of a column heading to change its width (double-click resets it). A tick-box column picks several rows; selected rows are clearly highlighted.
- **Light grey theme** (Settings › Appearance).
- **Single view:** the thumbnails underneath can be rows (as before) or one long filmstrip.
- **Series module** rebuilt in three resizable panes: Series grouped by Primary Facet with counts (each row shows a thumbnail, title and summary); the chosen Series' photos with Cover, Rep, part (P2) and featured marks; and the Series editor. Making a new Series opens it here. "Show in Library" buttons are labelled as such.
- **Settings** is one fixed-size window with its tabs down the left, adding Appearance, Files and exports, and Shortcuts.
- **Sidecar files:** after writing, a report lists how many were written, how many failed, and the folders they went to (each .xmp sits beside its JPEG), with a button to open each folder.


## Version 0.6.0-a: websites, first test build

The first of three test builds for publishing to websites (Fotografia first).

- **Settings › Sites** (also Tools › Sites…): add a website with its address, GitHub repository and branch, image store (Cloudflare R2 bucket, site folder, public address, S3 address), image size preset (Standard 2000/1200/600, Large 3000/1600/800 or custom), JPEG quality, position accuracy (full, about 100 m or about 1 km), elevation on or off, and which Facet trees to publish.
- **Access keys** (GitHub, R2) are encrypted by Windows and kept on this computer only (`%APPDATA%\Facets\sites-keys.json`), never in the library or a backup. The page shows only "Key saved (ends …4f2a)".
- **Test connection** checks the key, repository, branch, permission to write, the site's jobs and last publish, then writes, reads, checks and removes a small test file in R2.
- **What's on the site** reads the site straight from GitHub: last publish, photos, Series with parts, Albums as a tree.
- **The tick:** "Publish on Fotografia" in the Series editor (Public Series only) and in Details for the selected photos ("via SER-14" when a ticked Series brings them in); right-click photos › Websites; right-click a Set › Tick its photos.
- **Globe icon** on thumbnails (outline: ticked, filled: live, amber dot: changed, red: to remove) and icon bar filters; a **Websites** section in the left panel with New, Changed, To remove, Live and Blocked.
- Locate tab: "Position on websites" is now Site setting / Approximate / Hidden (elevation follows the site).
- Library format 4 (adds only; a backup is made before the upgrade).

## Version 0.6.0: publishing to websites

Everything from 0.6.0-a, plus the whole publishing workflow:

- **Publish** module (tab after Series): each site with its last publish; a plain summary ("37 new photos, 2 changed, 1 new Series, 3 to remove…"); lists of New, Changed, Removed, Blocked and Warnings (missing alt text, titles, captions, Album descriptions, covers, part representatives, **possible duplicates** shown side by side); a note; **Publish to Fotografia** and **Save to folder…**.
- One button: checks and privacy audit › image sizes made once and cached (camera details kept inside, all GPS removed) › **upload to R2** with versioned names and a check at the public address › **one commit** to `incoming/<Publish ID>/` in the site repository (a waiting delivery is replaced) › the site's answer (live, or refused with its reason). Progress shows in the module and in the status bar; closing Facets during a publish asks first.
- **History** per site: each publish with counts, result, the site's report; **Roll the site back to here** (with a confirmation naming what is undone); Check this delivery; Open its folder.
- **Check a delivery…** (Tools or Publish): opens any delivery folder and says whether it is right: contents, hashes, positions, sidecars, no camera file names, image sizes and no GPS inside images (fetched from the public address for an R2 site).
- **Feature tags** (Details, right-click › Feature tags, Tools › Feature tags…): mark photos used in a long-form Feature; they are published as usual and listed in `features.json`.
- **Remove images now** (Removed list) deletes a withdrawn photo's files from R2 at once.
- Facets reads the site's ledger at every check and keeps the globe icons in step with what is really live (also after a rollback).
- The last 10 deliveries per site are kept in the library's `exports\sites\<site>` folder. A sample delivery is in `samples/`.

## Version 0.6.1: site settings fix

- **Settings › Sites**: every field saves as you leave it (or press Enter); saving a key no longer clears what you typed; no grey example text inside empty fields (examples are beside the labels); the name and site key can be changed until the first publish, and keys follow a key change.
- **Use Fotografia's values** fills in the standard values (name Fotografia, key `fotografia`, address, repository `SCMWJTT/photo`, branch `main`, R2 bucket `cynmark-images`, folder `fotografia`, public address `https://img.cynmark.app/fotografia`, full accuracy with elevation). The S3 address and the keys stay as entered.
- Wider Settings window so long addresses fit.

## Version 0.15.0: Stories on a map, and the Comparison Pair

- **Map Group:** a Story told on a map in three levels: a **Cover** photo opens **groups**, each group's photo opens its own photos. Build it by dragging photos into the outline (or right-click: Make Cover, Make Representative, Move to group, Remove), with a real map underneath showing the round markers. **Quick fill** makes the groups for you from the child Stories, by visit or by place, after a preview. The Cover and every group need a short title and a description. Photos without a published position stay in the list with no marker (PUB-076).
- **Story Icon** (a small square marker for the Story on the Atlas, optional photo count) and **Story Bar** (a lead photo, headline, summary and a row of thumbnails beside a large map, taken from a Map Group or its own list). A new place, **On the Atlas**.
- **Make the map set…** (Story menu, and the Image Objects tab): a Map Group, a Story Icon and a Story Bar in one step, linked, all Draft. Undo removes all three.
- **Map Inset** can open into a Map Group.
- **Comparison Pair:** two photos side by side (or a slider), each with a label, and one caption saying what the pair shows. Swap button. Different crop shapes with the slider are flagged (PUB-078).
- **Editorial:** the writer gets each Map Group with one image per group and the place names, and returns the titles and descriptions; Story Bar and Comparison Pair words too (Editorial Exchange Standard 1.5).
- **Publishing** sends IO Standard 0.4 (docs/IO_Standard_0.4.md). Links between Image Objects that do not go to the same site are left out (PUB-077).

## Version 0.14.0: each Story and Image Object chooses its sites; posters you can see and place

Built from [docs/Facets_0.14_Spec.md](docs/Facets_0.14_Spec.md). Library format 12 (your library is backed up and upgraded the first time; a note says what was set).

- **Allowed on:** a Collection's site tick is now only permission. Allowing a site sends nothing; taking the tick off sends and removes nothing. What is on the site stays there (held), and the Publish queue shows a notice with **Leave them** or **Choose what to remove…**.
- **Each Story and each Image Object has its own Sites:** Publish · Hold · Remove per site (Story tab, Image Object editor), with what the site has (*On site since J-0007*, *Waiting*, *Held*, *Not sent*). "Publish this Story" is now **Publish on all allowed sites**. Ctrl+click several Stories (left) or Image Objects (Image Objects tab), then right-click › **Sites…** to set them together. Settings › Sites › *New Stories and Image Objects* chooses where new ones start (no sites, or the allowed ones).
- **Sites tab ("Where is it"):** the Collection, its Stories and Image Objects, site by site, with Go to the order or job.
- **Kept** Image Objects stay with their Story and go nowhere; a published one asks whether to remove it from its sites or leave it there.
- **Posters:** Words view **Show · Faint · Hide**; the crop and keep-visible boxes are drawn above the words; a click never replaces a box (it selects it); after drawing a box the tool goes back to Select; "212 of 160" beside long words. New **Text box** tool ([IO Standard 0.3](docs/IO_Standard_0.3.md)): draw where the words go, with a dark or light see-through panel, alignment, headline size and whether the site may shorten the supporting line. Checks PUB-072 (long words) and PUB-075 (small text box).
- The job status column in Publish › Jobs shortens with "…" on a narrow window; the numbers stay in view.

## Version 0.13.0: publish status, key checks, posters and drawing, words for Image Objects

Built from [docs/Facets_0.13_Spec.md](docs/Facets_0.13_Spec.md). No new library format.

- **Publish:** every job row says in one line what it is doing or how it ended (`Sending · uploading images 12 of 45`, `Live 09:41 · 6 orders`, `Failed (nothing sent) 09:12 · PUB-103: …`). A progress line sits at the top of the Publish page while a job runs. The Queue shows the last job's line under the Publish button. A job's log is open in Details, newest line at the bottom, with **Copy log**; each step that can fail (images, commit, build) is named in it.
- **Settings › Sites:** pasted keys are trimmed. A key that looks wrong (an R2 Access Key ID that is not 32 characters, a Secret that is not 64, a GitHub key not starting `github_pat_` or `ghp_`) is pointed out beside the field and at the top of Test connection. Saving still works.
- **Posters and full-width images ([IO Standard 0.2](docs/IO_Standard_0.2.md)):** a **Style** section for words on the photo: the shade (gradient, even tint or none, its edge, strength and colour), where the words go, their colour and the button style. Full-width images can put their caption on the photo. The canvas and the rough preview show it.
- **Annotated details:** new marks **Arrow**, **Circle** and **Freehand**, every mark with a colour and a **Label on photo** tick.
- **Editorial ([Editorial Exchange 1.4](docs/Editorial_Exchange_Standard.md)):** a Story or Collection request can ask for the words of its Image Objects (all, only missing, none). The writer sees each photo cut and marked as the reader will. The answer is reviewed field by field; **Approve and queue** marks the Image Objects Ready and queues them.

## Version 0.12.1: image upload fix

If the image store refuses the check for an image that is already there, Facets now asks again in a way that gives the store's reason, uploads anyway, and shows R2's own error code and message if the upload fails (also in facets.log).

## Version 0.12.0: Image Objects (build 1)

Built from [docs/Facets_0.12_IO_Build_1.md](docs/Facets_0.12_IO_Build_1.md), sending [IO Standard 0.1](docs/IO_Standard_0.1.md). Library format 11 (your library is backed up and upgraded the first time; nothing is removed).

- **Image Objects** say what photos *do* on a page: a **full-width** image, an **inset** beside a paragraph, a **gallery grid**, a **Story card**, a **gallery poster**, a **photo sequence**, an **annotated detail** (numbered marks with notes) or a small **map inset**. Each has its own crop and its own words, so one photo can be a wide lead, a square card and a tight inset at once.
- **Where:** the new **Image Objects** tab in Collections lists the Story's (or Collection's) Image Objects by place on the page (lead, in the write-up, after it) with **Add Image Object**. With one photo selected (any module, if you add the tab with **+**) it shows every Image Object using it; with several, **Create Image Object from selection**. A site's home-page Image Objects are in Settings › Sites.
- **The editor** opens over the workspace: photos on the left (add selected, order, take out), the photo in the middle with **Crop** (Free, 16:9, 3:2, 1:1, 4:5), **Keep visible**, **Point** and **Rectangle** marks (drag to move, corners to resize, exact numbers below), and on the right the place on the page, the words, the photo's own words for this use, links, options and a **rough preview** (wide and narrow). **Save**, **Mark Ready**, **Back to Draft**, **Duplicate**, **Delete**; Ctrl+S saves; everything undoes.
- **Publishing:** only sites with **Send Image Objects** turned on (Settings › Sites) get them, in `manifest.json › imageObjects`; Fotografia gets exactly what it got before. Ready → a Publish order; changed → Update; deleted → Remove; Back to Draft leaves what the site has. New checks PUB-070 to PUB-074 (docs/Error_Codes.md), warnings except when the page is not delivered.
- Not yet: Image Object words through the editorial exchange, Map Group / Story Icon / Story Bar, curved marks, and the IO 1.0 rules (privacy, revision history and so on).

## Version 0.11.0: publishing rebuilt around orders and jobs

Built from [docs/Facets_0.11_Publishing_Spec.md](docs/Facets_0.11_Publishing_Spec.md). Library format 10 (your library is backed up and upgraded the first time; nothing is removed).

- **Orders.** Anything you want on or off a site becomes an order in that site's queue: ticking a Story or Collection (Publish), unticking a live one (Remove, after a question), and **any edit to live content** (a Story's text, a photo's caption, a cover, Facets, an Album's description) as an Update, Ready by default. One waiting order per item; later edits add to its list of changes. Undo takes an order away again.
- **Only what you ordered changes on the site.** Facets keeps the last record it published of every Collection, Story, photo and Album; a job sends the site's last version plus the Ready orders only. Cancel an order and its change stays out; it comes back only if you change the item again.
- **Checked when queued:** Ready, Ready with warnings, Blocked or Needs review, with plain reasons. Every reason has an **error code** and a **Go to** that opens the exact place (the Story field with the `[VERIFY]` marker, the photo with no Photo ID). Notes about other Stories no longer appear in a job.
- **Hold only what is affected:** a Private photo holds that photo; a Story whose photos are all held is held and lists each one; a Feature article with problems holds the article, not its Story. The whole job is held only when the site or image store cannot be reached, the site's last version cannot be read, or the privacy check fails.
- **Jobs:** each press of **Publish N orders to Fotografia** is a numbered job (J-0002 · P-0016) with its result, its orders and its log. **Live** only after the website build is confirmed; otherwise "Received, website build not confirmed" (with **Check again** and how to fix the key: it needs read access to **Checks**), "Website build failed", "Refused by the site" or "Failed (nothing sent)". Failed or refused orders go back to the queue with the reason.
- **Urgent:** making a live photo Private queues an urgent removal with **Withdraw now** (its images are deleted from the store at once, then a job with only that order removes it from the pages).
- **Rules per site** (Settings › Sites › Rules): each check with its code, Block, Warn or Off; a few are locked. A relaxed rule is noted in every job that relied on it. **Edits to live content need review** (off by default) makes edits wait until marked ready.
- **The Publish page**, three parts as every module: left the Queue and Jobs tabs with their counts; middle one row per order (or per job) and the Publish button; right the Details of the order or job (changes, checks with Go to, Cancel; for a job its result, next step, orders, links and full log). All text can be selected and copied.
- **Editorial › Approve and queue** puts the Stories whose text you accepted into the queue. **Help › Publishing error codes** lists every code (also in docs/Error_Codes.md). The status bar shows how many orders are ready.
- The site contract (Web Content Standard 1.6) does not change: Fotografia still receives a complete delivery.

## Version 0.10.4: publish logs, website build status, details on the right

- **Fix:** 0.10.3 flattened the spacing of a Feature article when it swapped a camera file name, which broke Fotografia's build (P-0012 and P-0013 reached the site's repository, but the site did not rebuild). Only the spot where a name is taken out is tidied now.
- **A log for every publish:** `exports\sites\<site>\logs\P-xxxx.log` in the library folder (a publish that stops before it has a number: `stopped-<date>.log`). It lists what was read from the site, the content and changes, every item held and why, every note, the jobs taken, the commit, the site's answer and the website build.
- **Website build:** after the site receives a publish, Facets waits for the website build (Cloudflare Pages, read from GitHub) and says plainly when it failed. Jobs then show **Site build failed**. Opening Publish checks the latest publish again.
- Expanding a job shows its notes and its publish's log. Each past publish on the left lists the jobs it took. The right-hand **Details** panel shows the job or publish picked: status, notes, website build (Check again, Open the build page), the log with **Copy** and **Open the logs folder**.
- Text on the Publish page and in the logs can be selected and copied.

## Version 0.10.3: the Publish page is a job queue; warn, never block

- Ticking **Publish this Story** (or a Feature Story), or ticking a Collection for a site, adds a **job**. Unticking something already on the site adds a **Remove from site** job; unticking before it went takes the job back. Undo removes a job with its tick.
- The Publish page lists the jobs, one line each: **Waiting**, **Held** (with why), **Published**, **Published with notes**, **Failed** (with why; it goes again at the next publish). Click a line for its log. **Take off the queue** removes a waiting job without unticking.
- **Only three things hold an item back:** the site cannot be reached, a photo is Private (or its file is missing), a photo has no Photo ID. Everything else publishes and is logged on the job: `[VERIFY…]` markers are removed from the published text; camera file names become Photo IDs (names of photos without one are taken out), Feature articles included; a missing or invalid cover becomes the first photo sent; a missing Collection Primary Facet borrows its first Story's; a Feature article with problems stays behind while its Story goes.
- No thumbnails on the Publish page; a one-line summary of what else goes; other notes behind **Show other notes**. Past publishes stay on the left with Roll back.

## Version 0.10.2: no camera names reach the site

- Every text sent with a Collection (headline, the Story's photo titles and captions, sources, update notes, narratives) has camera file names of photos with a Photo ID swapped for the Photo ID when you publish.
- If a camera name is still found (a photo with no Photo ID), the privacy check now says which name and where, e.g. `20131229-GZ3A1417 in "Mot Mot" (writeup)`.

## Version 0.10.1: clearer publish blocks

- A Story whose photos have **no Photo ID** now says so on its Story tab (with **Select them**) and in Publish › Blocked, with what to do: put them in a Shoot (Organise › New Shoot from Selection), then Organise › Assign Photo IDs.
- The publish headline says when a Collection or Story is held back ("see Blocked").
- Raw file names left in a Story's text (imported before its photos had Photo IDs) become the Photo IDs when you publish.

## Version 0.10.0: the Living Story Tree, and the editorial workflow end to end

Built from [docs/Facets_0.10_Spec.md](docs/Facets_0.10_Spec.md) in one build. Library format 8 (your library is backed up and upgraded the first time; nothing is lost).

- **The Story first.** Every Story now has an **Intention** ("This Story shows ___"), **Needs** (what it still wants: a shot, a fact), a **Stage** (Seed, Growing, Mature, Resting), **Sources** and an optional **map position**. A Story can start with no photos (a Seed; it never publishes).
- **Its own words.** The **Text** tab holds the Story's headline, summary, narrative, and its **own titles and captions for its photos** (shown in that Story on the website; the photo's own text shows everywhere else). Paste them from Excel if you like.
- **Working notes for the writer** (never published): **Points** (what you want the write-up to say) in the **Editorial** tab, and **pins** on the photos that show the Story best (hover a tile in a Story › the pin, or right-click › Editorial › Pin for writer), each with an optional note.
- **What's in the photos, faster:** the Writers tab works on many photos at once ("on 4 of 10", Add to all selected); **Identify every photo…** on a Story; **File › Import Identities (CSV)…** (`ref, name, status, note, keyword`).
- **Editorial requests (standard 1.3):** a Story request takes two clicks; it sends the Story's intention, needs, points, pins, every photo with its facts, the reader it is written for (Settings › Editorial › General Perspective), your approach notes per Facet, and the new **Editorial Approach Guide**. Claude follows a fixed working protocol and checklist. **Answer ready** shows only once the answer is complete. On import, raw file names in the text become Photo IDs (the website refuses camera names).
- **Review and close:** the Story's photo titles and captions show beside each photo, with **"Also use as the photo's own"** (ticked when the photo has none). Before the last decision you choose: **make the pinned photos Key** and **clear the points and pins** (both on). Closing makes a **milestone**.
- **Milestones:** made when a request closes, at each publish, and by hand. Compare with now; Go back in one step (Undo brings you forward again). A public note ("Updated March 2027: the return visit") is published with the Story.
- **Review prompts:** a Collection or parent Story is marked when its Stories change after its Scope or narrative was written; **Ask a writer** makes a `scope` request.
- **Collections grow:** Origin, Scope (the summary and narrative), a worked-out **Coverage** panel, Wanted, Stage. "Not in a Story" is now the **Collection pool**.
- **Publishing (Web Content Standard 1.6):** Stories carry their headline, own photo texts, sources, update notes and own position; Collections their origin. Nothing private (intention, needs, points, pins) is ever sent. Fotografia keeps working; its small update is `docs/10` in the site repository.
- **New Story…** asks three things: what it is about, why it exists, who it is for.

## Version 0.9.1: edit Stories from where you work

- In the Collections module, clicking a Story's heading (or anywhere in its section) now shows **that Story** in the right-hand panel; the tab reads **Story** and its heading shows `COL-9: Birds › Birds of Tobago`. Click the Collection's name there to go back to the Collection. Only the small arrow folds a section; the pencil on a heading also opens the Story.
- A Story's write-up is now called **Narrative**, as on Collections.

## Version 0.9.0: the new screens

0.9.0 keeps everything 0.9.0-a changed below the screens and re-arranges the screens. Every module now has the same three parts: **choose on the left, work in the middle, edit on the right**, with a useful status bar underneath.

- **Thumbnails, your way, per place.** **Settings › Thumbnails** chooses what thumbnails show in the Library, the Collections module, the single-view strip and the Map strip, each on its own: icons, up to four footer lines, roles, size and a hover card. Start from a preset (Clean, Cataloguing, Locating, Editorial, Publishing, Everything) and change anything. The Collections module starts without Working-group marks. Hover a thumbnail to see everything it does not show.
- **The right-hand panel** is now small separate tabs, each doing one job: Describe, Keywords, Locate, Collection, Shoot, Websites, Writers, Camera, History, Preview (plus Keyword in Hierarchies, Publish item in Publish and ID record in the Registry). Press **+** (or View › Inspectors) to choose which tabs a module shows; each module remembers its own.
- **Collections module.** On the left, each Collection opens into "Not in a Story" and its Story tree, with each Story's Facet, publish state, Feature mark and a coloured dot for its text (orange needs text, blue requested, pink to review, green done). Click a Collection to see "Not in a Story" and every Story as sections; click a Story to see just it. **Drag photos to move them, hold Ctrl to copy, Alt to choose on release**; the badge says "Move 12" or "Copy 12". Ctrl+X or Ctrl+C, click a section, Ctrl+V works too. Drag Stories on the left to reorder or nest them.
- **One right-click menu for photos everywhere**, at most eight items: what fits the place you are in first, then Add to, Describe and classify, Websites, Editorial request, Remember this selection and File.
- **Selections are not lost.** The bottom-left corner shows "24 selected ▾": click it for your last five selections (pin ★ the ones to keep, Save as Set). **Ctrl+Alt+Z** brings back the previous selection.
- **Status bar.** What is shown, what the right-hand panel is editing, one fact about the module, and your **last action with Undo** (click it for the last ten). Confirmations no longer pop up; warnings and errors still do.
- **Maps.** Copy a position in Google Maps (right-click a spot, click the numbers, or copy a link) and press **Paste position** (or Ctrl+V on the Map): the selected photos go there. A **search box** on both maps finds your own places, Collections and Stories, and on Enter places on OpenStreetMap; pick one, then *Place selection here* or *Make a Location entry here*.
- **Websites.** Photos go to a website only through published Stories, so photos and Sets no longer have their own website ticks; the Websites tab says whether each photo **will publish**, and can clear old ticks.
- **Hierarchies, Editorial, Publish, Registry** follow the same layout: Hierarchies shows the keyword you choose in the middle (its sub-keywords, the Stories using it and its photos); Publish keeps past publishes on the left and explains any item you click on the right, with a link to fix it; the Registry shows an ID's record on the right.

## Version 0.9.0-a (pre-release): Collections and Stories

A first build of 0.9 for a **rough check only**: everything below the screens has changed; the screens themselves are re-arranged in 0.9.0.

- **New words.** Series are now **Collections** (shown as `COL-12: Short`; the stored ID `SER-000012` never changes) and Parts are now **Stories**, at every level. A Feature Part is a **Feature Story**. The Series module is the **Collections** module and the Series tab is the **Collection** tab.
- **Stories have their own identity.** Each Story has its own web name, its own **Primary Facet from any Facet**, up to two Secondary Facets and keywords, its own cover and its own **Publish this Story** switch. Nothing is copied from the Collection or the Story above; *Offer the parent's Facets* copies them once if you want.
- **Only Stories publish.** A photo goes to a website only when it is in a **published Story** of a Collection ticked for that site. "Not in a Story" is a holding area; Publish › Warnings says how many photos stay behind. Every published Story needs a cover from its own photos, and the Collection's cover must be in one of its published Stories.
- **Make a Story from…** these photos, a keyword (the keyword becomes its Primary Facet) or a Working group: right-click the Collection or a Story in the Structure, or photos in the grid.
- **Feature Stories.** Right-click photos in a Feature Story › *Role in this Story*: **Cover**, **Key** or **Supporting**, plus a **Feature note**; they belong to that Story only. The article a writer returns is **stored in Facets** and published with the Story; the Collection tab shows it (words, date, Open folder, Replace from a folder) and anything that would block it. Old Feature tags became Feature Stories.
- **Editorial.** One request for a **whole Collection** asks for everything (its text, every Story, Feature articles, Album intros, photos); untick what you do not want. The standards and your **house style** (Settings › Editorial) go with every request. In the Claude desktop app add your editorial folder once (**+** › **Add folder**) and paste the instruction Facets copies; when Claude's answer lands in the request's folder, Facets shows **Answer ready** and import is one click. Each Story shows whether its text is needed, requested, to review or done.
- **Websites** get Web Content Standard 1.5: Collections and Stories at `/collections/…` (old `/series/…` addresses redirect), Albums list the Stories classified under them, Feature articles arrive with the delivery. The Fotografia site keeps working until it is updated.
- Library format 7 (adds only; a backup is made first). On the first open a short note says what the upgrade changed.

## Version 0.8.0: editorial work with Claude, Features inside Series, Back button

- **Editorial module** (new, after Series). Ask a writer such as Claude for titles, captions, alt text, keywords, Part and Series write-ups, Album intros or a whole Feature. Choose **Editorial request…** on a Part or Series, on selected photos, or on keywords in Hierarchies. Pick what to fill, write a brief, and choose the **image size** (1024, 1568 or 2048 px) and **JPEG quality** (60, 70 or 80). Facets makes a folder and a zip and copies a one-line instruction: attach the zip to a Claude chat and paste it. Save the `response.json` Claude gives back and press **Import**. Every proposal is shown beside your own text: **Accept**, edit then accept, or reject. *Accept all remaining* never replaces your own text, adds new keywords or confirms identities without you. *Undo this import* puts things back.
- **Image size:** Claude sees images at up to about 1568 px, so the default 1568 px at quality 70 is all it can use. For small subjects, **mark** them instead (next point).
- **What's in it** (Details › For writers): list what is in a photo (Confirmed, Probable, Unknown) and **drag a box** around each subject. Writers get the photo with the boxes numbered and a sharp close-up of each box from the full-size file. Marks are working notes only: never published, never in exported images. Each photo, Part, Series and keyword also has a private **brief** for writers.
- **Features inside Series**: mark a Part as a **Feature** (Part editor or its right-click menu) and give it a web name. Right-click photos in a Part › **Mark as key photo** (a yellow *Key* badge). A Feature request sends the Part's brief, photos and key photos; the writer returns a Feature package.
- **Back** button (left of Undo, or Alt+Left, or the mouse's back button) returns to exactly where you were: module, view, Series and Part, selection. It remembers five places.
- **Keyword paths in text**: type `Birds > Hummingbirds > Copper-rumped` in quick keywords to create and assign the whole path; paths written in a caption or note are offered as chips to add.
- **Export** selected photos (File › Export Selected Photos…, or right-click): size, quality, file names (raw name, Photo ID or title), and a CSV or JSON of their data.
- **Working groups** are shown as small solid downward triangles in their colour.
- Text still marked `[VERIFY …]` is never published. Websites get standard 1.4 (Feature Parts and key photos). Library format 6 (adds only; a backup is made first).

## Version 0.7.0: Series and their Parts, Working groups in the library, Hierarchies

- **Series module** in a new layout: the Series list on the left (**New Series** makes an empty, Private Series and opens it); in the middle the **Structure** (the Series, "Not in a part", then its Parts and sub-parts) above the **photos** of whatever is chosen there; on the right the normal panel with **Details, Locate and Shoot** for the selected photos and a **Series** tab that edits the Series or the Part in focus.
- **Parts**: named, not numbered, up to three levels (Birds › Hummingbirds › In flight), newest at the top. Each Part has a cover, a summary, a write-up, a date label, private notes and an optional Primary Facet. Photos added to a Series land in "Not in a part"; drag them onto a Part to **move** them, Ctrl+drag to **copy** (a photo can be in several Parts); drag a Part to reorder or nest it. Right-click photos: Move to part, Copy to part, Take out of this part, Remove from Series, Make cover. Deleting a Part puts its photos back one level and moves its sub-parts up.
- **Delete Series** permanently (the confirmation says how many photos are members and whether it is live on a website). Undo works until the library is closed; its ID is never reused. Short names up to 30 characters. A Theme Series without a rationale is only a warning now.
- **Title maker** (Details, two or more photos): "Pelicans at Crown Point 1, 2, 3…" in the order shown, or all the same; one undo step. Starts with the Part's name when the photos are all in one Part.
- **On websites** (Series tab): "Live on Fotografia since P-0003 · last changed in P-0005"; click a Publish ID to open it in the Publish module.
- **Working groups** are kept in the library (they survive reinstalling, backups and other computers); old groups are moved in once. Codes G1, G2…; each has one of twelve clear colours (right-click › Colour). Thumbnails show a small coloured circle per group instead of the tick. Right-click a group: Make a Series from this group, Add its photos to Series, Rename, Colour, Delete. After photos go from a group into a Series, the status bar offers to take them out of the group; an empty group offers to delete itself.
- **Selection** stays when you change the source, the view or the module. Select none: Ctrl+D, Edit › Select None or the × beside "n selected" in the status bar. Select all and Select inverse also work in the Series module and the Publish lists.
- **Shorter right-click menus**, specific to where you are (rarer commands are in the menu bar).
- **Hierarchies** shows all structures side by side: **Facets** (the website's Albums), **Keywords** (Lightroom keyword trees and Subject › Unsorted, waiting to be sorted, with a "37 keywords not in a Facet yet" line that lists them largest first) and **Places on the map**, plus a Detail pane (description = the Album introduction, cover, visibility, Series that use it, photos). Drag keywords to move them, also into another tree (their photos and Series go with them; Lightroom tags become Public in a Facet); Alt+drag merges. Right-click an unsorted keyword: Place under… or Merge into… with suggestions of the same or similar names. Type a path with > in the search box to create it. **Website view** shows each Facet tree as the website will show it, with publishable counts and missing descriptions marked. Cross view and Tidy-up are tabs.
- **Websites (standard 1.3)**: the Part tree with names and write-ups, photos in several Parts and redirects for merged keywords are published; keywords still in Subject › Unsorted are not published as Albums. The current Fotografia site keeps working until its Series page is updated.
- Library format 5 (adds only; a backup is made before the upgrade). Existing parts become Parts named by their label (or "Part 2"); a Series that only had an unlabelled part 1 has no Parts.
