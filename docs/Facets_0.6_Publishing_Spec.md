# Facets 0.6.0: publishing to websites (build specification)

Version 1.0, 3 December 2026. Agreed with the owner in the session of 3 Dec 2026. © Cynmark Systems Limited.

Read with **[Web_Content_Standard.md](Web_Content_Standard.md)** (the contract with the websites; the same file is in `SCMWJTT/photo`). This document says how Facets implements its side. Where this document and the brief (`Facets_Requirements.md` §22) disagree, this one wins.

---

## 1. Goal

The last leg of the owner's workflow: **Filter** (culling) › **Lightroom** (editing, JPEG export) › **Facets** (keywording, mapping, Series and editorial text) › **website**.

In 0.6.0 the owner ticks Series and photos for a site, opens the Publish module, presses **Publish to Fotografia**, and a few minutes later the site is live with the new content. Facets makes every file the site needs (data, image sizes, public sidecars) and commits them to the site's GitHub repository itself. No GitHub Desktop, no terminal, no Cloudflare details.

## 2. Decisions this build rests on

| Date | Decision |
|---|---|
| 3 Dec 2026 | Three content types: **Albums** (sorted by keyword, built automatically), **Series** (curated; shown on the Atlas as one marker per part), **Features** (written in depth, outside Facets) |
| 3 Dec 2026 | Features live only in the site repository and reference Facets content by ID. Facets does not manage them ("go with simple") |
| 3 Dec 2026 | Choosing content: a per-site tick on Series (brings its members), on single photos, and on Sets (ticks their photos once). No separate Ready step; checks run before sending |
| 3 Dec 2026 | Facets makes all assets: the image sizes, public sidecars and data files. The site does not resize images |
| 3 Dec 2026 | Facets sends deliveries to GitHub directly with a repository-only access key; "Save to folder" remains as a fallback |
| 3 Dec 2026 | Unticking removes at the next publish, after a confirmation listing what goes |
| 3 Dec 2026 | Every publish can be rolled back; Facets can trigger the site's rollback |
| 3 Dec 2026 | Reusable: anyone with a site built to the standard can publish from Facets |

---

## 3. What the owner sees

### 3.1 The site tick

- **Series editor** (Series tab and Series module): a "Websites" row under Privacy with one tick per site: `Publish on: [x] Fotografia  [ ] Natura`. A Private or Internal Series shows the tick disabled with the reason.
- **Photos** (Details tab): the same row for the selection; mixed states show as a partial tick; clicking sets all. A photo chosen only through a Series shows "via SER-14" and a ticked-but-grey box.
- **Menus:** right-click photos › Websites › Publish on Fotografia / Stop publishing on Fotografia. Right-click a Set › Tick its photos for Fotografia.
- **Thumbnails:** a small globe icon (switchable like the others): outline = ticked, not yet live; filled = live; red = live but will be removed; amber dot = live but changed since.
- **Navigator:** a "Websites" section: `Fotografia` with counts; click to show what is ticked. Under it: *New*, *Changed*, *To remove*, *Live*, *Blocked* (each a filter).
- **Icon bar and filters:** "On Fotografia", "Not live yet", "Changed since publish".

### 3.2 Publish module (new tab after Series: Library | Map | Series | **Publish** | Hierarchies | Registry | History)

Three panes, resizable like the Series module.

| Left: sites | Middle: this publish | Right: history |
|---|---|---|
| Each site with its address, last publish (ID, time, result) and a status light. **Settings…** button. | Summary in plain words: "37 new photos, 2 changed, 1 new Series, 3 to remove, 236 Albums". Tabs: **New**, **Changed**, **Removed**, **Blocked**, **Warnings**, each a thumbnail list (click to show it in the Library). A note box for this publish. Buttons: **Publish to Fotografia** (primary), **Save to folder…** | Every publish: ID, time, counts, result (Live, Failed, Rolled back), the site's report link, **Open site**, **Roll the site back to here** (with a confirmation that names what will be undone) |

While publishing, the middle pane shows the steps with ticks: *Checking › Making images (312 of 412) › Sending (12 MB of 380 MB) › Site processing › Site building › Live*. The owner may leave the module; a strip in the status bar shows progress. Closing Facets during sending asks first; an interrupted send resumes next time (already-sent files are reused).

### 3.3 Settings › Sites (new tab)

Add, edit or retire a site: the settings of the standard §10.1. The access key field shows only "Key saved (ends …4f2a)" once saved; **Replace key**, **Remove key**. **Test connection** reports in plain words, one line each:

- Key accepted; repository `SCMWJTT/photo` found; branch `main` found.
- Permission to write files: yes. Permission to run and read site jobs: yes.
- Site's receiving job found (`.github/workflows/receive.yml`): yes / **not yet** ("deliveries will wait in incoming/ until the site is built").
- Site's rollback job found: yes / not yet.
- Site's last publish: P-0006 on 10 Dec 2026 / none yet.

A short guide (Help › Setting up a website) walks through creating the access key on github.com with screenshots-in-words: Settings › Developer settings › Fine-grained tokens › Generate › only `SCMWJTT/photo` › Contents read and write, Actions read and write.

### 3.4 Existing commands kept

File › Write Sidecar Files (beside the originals, exact position, for the owner's own tools) stays as it is. File › Back Up Everything and Export Spreadsheet stay.

---

## 4. Data (library format 4; migrations only add)

Existing tables are used as designed: `sites`, `photo_sites`, `series_sites`.

| Change | Detail |
|---|---|
| `sites` | Use `key`, `name`, `decimals`, `trees`, `config` (JSON: url, repo, branch, sizes, quality, askBeforeRemoving, folderFallback). Seed nothing; the owner adds sites |
| `photo_sites.state` | `selected` = ticked; `published` = ticked and live; `withdrawn` = was live, now unticked or removed. Add `ticked INTEGER NOT NULL DEFAULT 1`, `live_hash TEXT`, `live_image_hash TEXT`, `live_publish TEXT` |
| `series_sites` | Same additions: `ticked`, `live_hash`, `live_publish` |
| New `publishes` | `id`, `site_id`, `publish_id` (`P-0007`), `created_at`, `state` (`building`, `sending`, `processing`, `live`, `failed`, `rolled_back`, `rollback`), `counts` JSON, `note`, `commit_sha`, `site_commit_sha`, `report_url`, `error`, `rollback_of`, `delivery_folder` |
| New `publish_items` | `publish_id`, `kind` (`photo`, `series`), `public_id`, `change` (`new`, `changed`, `removed`), `hash`: what each publish did, for the history and for rollback messages |
| Access keys | **Not in the library.** `%APPDATA%\Facets\sites-keys.json`, each key encrypted with Electron `safeStorage` (Windows DPAPI), keyed by library ID + site key |

Library actions (tick, untick) go through the existing undo and history. Publishing itself is not undoable in Facets; it is undone with rollback (§7).

---

## 5. Building a delivery

Exactly as the standard §5 and §6. Implementation notes:

- `src/main/services/publish/` with `eligible.ts` (selection and eligibility), `audit.ts` (privacy audit and checks, returning blocking and warning lists with plain-language reasons), `records.ts` (the JSON records; stable key order, stable sort, so an unchanged library gives byte-identical files apart from `createdAt` and `publishId`), `images.ts`, `xmp.ts`, `delivery.ts` (writes the folder), `github.ts` (§6), `ledger.ts` (reads `content/published.json`).
- **Differences** come from the site's ledger, not from Facets' memory: compare each record hash and image hash with `content/published.json`. If the ledger cannot be read, treat everything as new (and say so).
- **Images** (`images.ts`): sharp, from the imported JPEG: `rotate()`, resize `fit: inside`, `withoutEnlargement`, sRGB, mozjpeg quality 82 progressive; write copyright, creator, title and Photo ID only (sharp `withMetadata` off, then ExifTool to add the four tags, or sharp `withExif` with exactly those). Four at a time in a worker so the interface stays smooth. **Cache** in `<library>\cache\web\<size>\<Photo ID>.jpg` keyed by source file size + modified time + size settings, so a second publish makes nothing new. Hash the 2000 px file.
- **Public sidecars** (`xmp.ts`): the standard §8, written with the existing ExifTool service to `xmp/<Photo ID>.xmp`.
- **Removal list:** photos and Series live on the site (ledger) that are no longer eligible, with redirects as the standard §5.4.
- **Local copy:** each delivery is kept in `<library>\exports\sites\<site key>\<Publish ID>\` (last 10), plus `private.json` and `export-report.txt` beside it (never sent).
- **Checks** show before sending; blocking items can be opened in the Library to fix.

## 6. Sending to GitHub (`github.ts`)

- Electron `net.fetch` to `https://api.github.com` with the key; `X-GitHub-Api-Version: 2022-11-28`.
- Read: `GET /repos/{repo}/contents/content/published.json?ref={branch}`; `GET /repos/{repo}/git/ref/heads/{branch}`.
- Write one commit: `POST git/blobs` per file (base64; skip blobs whose SHA the repository already has, using the Git blob SHA computed locally), `POST git/trees` with `base_tree` = the branch head's tree and only the `incoming/<Publish ID>/…` entries, `POST git/commits` (message `Facets publish P-0007 for fotografia`), `PATCH git/refs/heads/{branch}`. If the branch moved meanwhile (someone pushed a Feature), rebuild the tree on the new head and retry.
- **Order:** all images and sidecars, then data files, `manifest.json` last. Over about 1,500 files or 500 MB: several commits to the same folder, the manifest in the last.
- **Watching:** poll `GET actions/runs?head_sha=<commit>` every 15 s (up to 30 min) for the receiving job; then read the ledger until `latest` equals this Publish ID; then (optional) check the site address answers. Show each step. On a refused delivery, show the job's summary text (the site writes a plain-language reason).
- **Rate and failures:** retry network errors three times with back-off; a 401 or 403 says "The access key was refused or lacks permission; open Settings › Sites"; resume an interrupted send by reusing blob SHAs.
- **Rollback trigger:** `POST actions/workflows/rollback.yml/dispatches` with input `to: P-0006`, then watch as above.

## 7. Rollback from Facets

History › **Roll the site back to here** on a live publish: confirmation ("The site will return to P-0006. Publishes P-0007 and P-0008 are undone on the site. Nothing changes in your library."), then the trigger above. When the site reports done, the history marks the undone publishes *Rolled back*, and the next Publish summary shows their content as New or Changed again.

## 8. Fallback: Save to folder

Same delivery, written to a chosen folder (default: the site's local repository `incoming\` folder if set). The Publish ID is still issued; the publish stays *Sent by hand* until Facets next reads the ledger and finds it live.

---

## 9. Build stages inside 0.6.0 (each an installer for the owner to test)

| Stage | Delivers | Owner can test |
|---|---|---|
| 0.6.0-a | Library format 4; Settings › Sites with Test connection; the site tick on Series, photos and Sets; globe icon; navigator Websites section | Ticking, counts, connection test against `SCMWJTT/photo` |
| 0.6.0-b | Publish module with the summary, checks, image making with cache, public sidecars, **Save to folder** | A complete delivery on disk to inspect |
| 0.6.0 | Sending to GitHub, watching, history, rollback trigger | One button, once the site's receiving job exists |

If the Fotografia receiving job is not ready when 0.6.0 ships, deliveries wait in `incoming/` and Facets shows "Sent; the site has not processed it yet".

## 10. Tests to add

1. Eligibility: Private Series absent; its members published on their own ticks only; People names only when Public; private-place forces no position.
2. Precision: exact → site decimals; rounded → 2; approximate → node; hidden → null; never more decimals than the site allows.
3. No raw key anywhere in the delivery (file names, JSON, XMP, image metadata), no GPS in any image, no `private.json`.
4. Same library twice → identical data files apart from `createdAt` and `publishId`.
5. Differences against a fake ledger: new, changed (title edit changes one record hash only), removed with redirects.
6. Image cache: second run makes no images; changed source remakes only that photo.
7. GitHub client against a recorded fake server: one commit, manifest last, branch-moved retry, resume after interruption, refusal message shown.
8. Rollback trigger and history state changes.

## 11. Later (not 0.6.0)

- **Preview before live:** publish to a `preview` branch; Cloudflare gives a preview address; **Go live** merges it. (Map tiles will not show on the preview address; Stadia authorises only the real domain.)
- **Images on Cloudflare R2** once a site passes about 1,000 photos: Facets uploads sizes to R2 directly and sends only data to GitHub (setting per site; the standard's file names stay the same).
- Natura compatibility export (brief §22.4), if Natura is ever fed from Facets.
