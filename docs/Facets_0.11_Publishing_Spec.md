# Facets 0.11 — Publishing, rebuilt around orders and jobs

Status: **agreed plan, 11 Dec 2026**, for a fresh build session. Owner: Wilmark (Cynmark Systems Limited).
Sources: the owner's notes after testing 0.10.4 (P-0012 to P-0015), Claude's proposal, and a team member's review
(`temp/publishing-recommend.txt`). Where this document and earlier publishing documents disagree, this one wins.
The site contract (docs/Web_Content_Standard.md 1.6) does not change: Fotografia still receives a complete delivery.

---

## 1. Why

0.10.3–0.10.4 made publishing warn instead of block and added a job list and logs, but the owner found the page
"barely scraped through": lots of text, not much of it about what he wanted. The causes:

1. **Ticking "Publish this Story" is a state, not an order.** Every publish sends everything ticked, so the job list
   only records ticks (P-0013 and P-0015 show the same two jobs although nothing changed). "Take off the queue"
   does not stop anything: the Story stays ticked and still goes.
2. **Checks run at send time**, mixed into the sending, instead of when something is queued.
3. **Notes are not filtered:** notes about other Stories ("Savannah Flora has no Intention") appear in a Buccoo
   Reef job. Editorial notes belong in the Collections and Editorial modules.
4. **No single job record** says "Job 12: from the Story tab, 2 Stories, 14 images, to Fotografia, Live".
5. **"Live" was shown when the website build could not be read** (P-0015). The build check message also asks for
   the wrong GitHub permission (it needs **Checks: read**, not Contents and Actions).

## 2. The model in one paragraph

You work in Stories, Collections, Editorial, Library and Hierarchies. Anything you want on (or off) the site becomes
an **order** in that site's **publishing queue**. Each order is checked the moment it is made and whenever its item
changes: **Ready**, **Ready with warnings** or **Blocked**. Pressing **Publish** sends the site's Ready orders as
one numbered **job**. Only what was ordered changes on the site; everything else stays as last published. The job
gets a result (**Live** only after the website build is confirmed), a log, and an entry per order saying what went,
what was held and why.

## 3. Words (what the owner sees)

| Word | Meaning |
|---|---|
| **Order** | One request for one site: publish, update or remove one Story, Feature Story, Collection, or a photo/Album change. |
| **Queue** | A site's orders that have not been sent yet. |
| **Job** | One press of Publish for one site: a number (J-0001, shown with the delivery's Publish ID P-0016), the orders it carried, its result and its log. |
| **Result** | Live · Received, website build not confirmed · Website build failed · Refused by the site · Failed (nothing sent). |
| **Rule** | A check, set per site to Block, Warn or Off (a few are locked; section 8). |

Code may keep `series`/`series_parts`; the owner sees Collection and Story only (tests/words.ts).

## 4. Where orders come from

| From | Action | Order |
|---|---|---|
| Story tab (Story, Feature Story) | **Publish this Story** (tick) | *Publish* (first time) or *Update* |
| Story tab | Untick on a live Story | *Remove from site* (asks to confirm) |
| Collection tab / site ticks | Tick a Collection for a site | *Publish Collection* |
| Collection tab | Untick a live Collection | *Remove from site* |
| Editorial | **Approve and queue** after accepting Claude's text | *Update* (or *Publish*) for that Story |
| Any edit to live content (Story text, photo title/caption/alt, cover, Facets, a photo's membership, an Album's keyword tree) | automatic | *Update*, Ready by default; shows the pages it affects |
| Library / Describe | Make a live photo **Private** | *Remove photo* marked **Urgent**, with a "Withdraw now" button |

- The tick stays as "this belongs on the site"; the **order** is what makes something change. Unticking before the
  order is sent simply cancels the order.
- Edits to live content queue as Ready. A per-site rule **Edits to live content need review** (Off by default)
  makes them wait as *Needs review* until marked ready, for teams.
- One edit makes at most one waiting order per item and site; later edits update it (its "changes" list grows).
- Where an item's Collection is ticked for several sites, one order per site is made. With one site (today) no
  site picker is shown; with more, the order panel shows the sites with check boxes.

## 5. Checks

- Run when the order is made, again when its item (or a photo in it) changes, and once more when Publish is pressed.
- Each order shows its status and, under it, plain reasons, each with an **error code** and a **Go to** link that
  opens the exact place: the Story field holding a `[VERIFY]` marker, the photo with no Photo ID, the site setting.
- **Hold only what is affected.** A Private photo holds that photo; a Story whose every photo is held is held and
  lists each photo with its reason; a Feature article with problems holds the article, not its Story.
- **Hold the whole job** only when Facets cannot read the site's last version, cannot reach the site or the image
  store, or cannot build a safe delivery (privacy check of the files fails).
- Warnings are about **what goes out** only. Notes about other Stories (no Intention, needs review) stay in the
  Collections and Editorial modules.

## 6. Publishing a job

1. The Publish button shows the count: **Publish 3 orders to Fotografia** (disabled when none are Ready).
2. Facets builds the delivery from the **site's last accepted version plus the Ready orders only**. Unordered edits,
   held orders and drafts stay out. Facets keeps, per site, the last record it published of every Collection,
   Story, photo and Feature (section 11) so un-ordered items are sent exactly as before.
3. Images: only new or changed ones are uploaded (as now).
4. One commit to the site; Facets watches the receiving job, then **confirms the website build**:
   - **Live**: the site received it and the build succeeded.
   - **Received, website build not confirmed**: received, but the build could not be read (shows why and how to fix
     the key), with **Check again**.
   - **Website build failed**: received, the live site still shows the previous version; link to the build page.
   - **Refused by the site**: the receiving job said no; nothing changed; orders go back to the queue.
   - **Failed (nothing sent)**: stopped before the commit; orders go back to the queue with the reason.
5. If the site already received a job and only the build is in doubt, Facets **checks the build again** rather than
   sending the job again.
6. While running: one line with the current stage (Checking · Making images · Uploading · Sending · Site
   receiving · Website building). After: the result first, then what to do next.

## 7. The Publish page

Three parts, as every module (docs/Interface_Principles.md):

| Part | Shows |
|---|---|
| **Left** | Site selector (hidden with one site). Two tabs: **Queue** (counts: Ready, with warnings, Blocked, Needs review) and **Jobs** (newest first). |
| **Middle** | *Queue tab:* one row per order — action (Publish, Update, Remove), title, from (Story tab, Editorial, Library…), status, photos affected; the Publish button and a note field at the bottom. *Jobs tab:* one row per job — J-number / P-ID, date, result, orders, photos affected, images uploaded. |
| **Right (Details)** | The order or job picked. Order: its changes, its checks with Go to links, Cancel order. Job: result and next step, each order with what went or why it was held, links to the receiving report, build page and delivery folder, and the full log (selectable, Copy, Open the logs folder). |

Removed: thumbnails, the step strip after a job ends, "Also in this publish", "Show other notes", the old History
list (its Roll back moves onto each job in the Jobs tab). All text on the page is selectable.

## 8. Rules (Settings › Sites › your site › Rules)

Each check with a code, a plain description and **Block / Warn / Off**. Locked rules cannot be turned off because
there is no way to publish around them.

| Code | Check | Default | |
|---|---|---|---|
| PUB-001 | The site cannot be reached or its last version cannot be read | Block job | locked |
| PUB-002 | The image store cannot be reached | Block job | locked |
| PUB-010 | A photo's image file is missing | Block photo | locked |
| PUB-011 | A photo has no Photo ID | Block photo | locked |
| PUB-012 | A GPS position or camera serial would be in a public image | Block job | locked |
| PUB-020 | A photo is Private | Block photo | |
| PUB-021 | A photo is Internal | Block photo | |
| PUB-030 | Text has a `[VERIFY]` marker (removed when sent) | Warn | |
| PUB-031 | Text names a camera file (swapped for its Photo ID when sent) | Warn | |
| PUB-040 | No cover, or cover not in the Story (first photo used) | Warn | |
| PUB-041 | Collection has no usable Primary Facet (first Story's used) | Warn | |
| PUB-042 | Story has no Primary Facet (in no Album) | Warn | |
| PUB-043 | Photo has no alt text | Off | |
| PUB-044 | Photo has no caption | Off | |
| PUB-050 | Feature article has problems (article held, Story goes) | Warn | |
| PUB-051 | Story is under a Story that is not published | Block Story | |
| PUB-060 | Edits to live content need review | Off | |

Rule settings are saved with the site; "If we decide to break our own rules it will be our fault" — turning a rule
Off is logged in every job that relied on it ("PUB-020 is Off: 2 Private photos sent").

## 9. Error codes everywhere

- Every check, stop and result message carries a code: PUB-0xx checks (section 8), PUB-1xx sending (101 GitHub key
  rejected, 102 branch moved, 103 upload failed, 104 commit failed), PUB-2xx site (201 refused by the receiving job,
  202 website build failed, 203 build not confirmed, 204 receiving job missing).
- The code appears in the order/job row, in Details and in the log line, and a short list is in Help.
- docs/Error_Codes.md lists them; other modules can adopt the scheme later (EDT- for Editorial, LIB- for Library).

## 10. Logs

As in 0.10.4 (`exports/sites/<site>/logs/<P-id>.log`), plus: the job number, each order with its result and codes,
the rules that were Off, photos affected vs images uploaded, and the build result. Only lines about this job.

## 11. Data (for the developer)

New library format (migrations only add):

- `publish_orders` — id, site_id, kind (`story|feature|collection|photo|album|remove`), series_id, part_id, photo_id,
  source (`story|collection|editorial|library|hierarchies|auto`), changes JSON, status (`ready|warn|blocked|review`),
  checks JSON (code, text, target), created, updated, job_id (NULL = in the queue), result per order, urgent flag.
  Replaces `publish_jobs` (copy waiting 0.10.x jobs across as orders; keep the old table).
- `publish_runs` (or extend `publishes`) — job number, site, P-ID, orders, counts (photos affected, images uploaded,
  Collections/Stories changed), result, result code, build URL, report URL, log file.
- `published_records` — site_id, kind, public id, record JSON, hash, P-ID: the last record Facets published of each
  item, so a delivery = these records + the ordered changes (the site still receives the full set, standard 1.6).
- `site_rules` — site_id, code, setting.
- Build on 0.10.4: `selectContent`/`buildRecords` already produce records per item; the new step merges them with
  `published_records` by order. `makeCleaner`, logs, `webStatus` and the job list code are reused.
- First run after upgrade: fill `published_records` from the site's current delivery (read from the repository) so
  nothing changes on the site until something is ordered.

## 12. Acceptance tests

1. **Two modules, two destinations:** queue an update from the Story tab and from Editorial (Approve and queue) for
   Fotografia and for a test destination (Save to folder). Cancel one order, leave one Blocked for one destination
   only, publish. Each destination receives only its approved changes; the cancelled and blocked ones stay out.
2. **Un-ordered edits stay out:** edit a live Story's text, then cancel its update order; publish another order; the
   site still shows the old text.
3. **Live means verified:** with a key lacking Checks access, the result is "Received, website build not confirmed"
   (PUB-203) with the fix; with a failing build, "Website build failed" (PUB-202); only a confirmed build shows Live.
4. **Regression (Buccoo Reef):** a `[VERIFY]` warning's Go to opens the exact field; a Story with no photo that can
   go lists each photo and its reason.
5. **Rules:** set PUB-020 to Warn; a Private photo goes, the job log says PUB-020 was relaxed; locked rules cannot be
   changed.
6. **Urgent withdrawal:** make a live photo Private; the urgent Remove order appears; Withdraw now removes it.
7. Upgrade a 0.10.4 library: waiting jobs become orders; nothing on the site changes until something is ordered.

## 13. Out of scope for 0.11

- Fotografia changes (owner to request separately). Suggested for the site: skip a Feature it cannot read instead
  of failing the whole build (that one bad file stopped P-0012 and P-0013 from going live).
- The wider clean-up of hidden rules in other modules (new Shoots defaulting to Private, etc.) — listed in HANDOVER.
