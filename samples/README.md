# Sample delivery (Web Content Standard 1.6)

Made by Facets' tests (`tests/sample.test.ts`, run with `FACETS_SAMPLE=1`), Facets 0.10.0. © Cynmark Systems Limited.

- `P-0001/`: a complete first delivery for **Fotografia** with image store `r2`. It is what Facets commits to `incoming/P-0001/`:
  - 5 photos (one Shoot `NRES`), all in **published Stories** (1.5: only those are delivered).
  - Two Public **Collections** (`series.json`; labels `COL-1`, `COL-2`). `COL-1` has a Story tree: "First visit" with the sub-Story "Drying the beans", and "2016 visit", a **Feature Story** (`kind: feature`, slug `cocoa-from-pod-to-bean`) with photo **roles** (cover, key, supporting). One photo is in two Stories. Every Story has its own slug, `path`, cover and Facets (Primary and Secondary from any Facet, not its Collection's). `COL-2` has one Story, "Maracas Bay".
  - 1.6: "First visit" has a `headline`, `perspective: "general"`, its own title and caption for one photo (`texts`, by Photo ID: show it on the Story page, the photo's own text elsewhere), `sources` and an `updates` note; `COL-1` has an `origin`. Its Intention is a working note and is not in the delivery.
  - Albums in Subject, Activity and Place; `facets.json` nodes list the Stories classified under them (`stories`, `storyCount`).
  - `redirects.json`: `/series/…` to `/collections/…` for both Collections, and one earlier Story slug (`first-trip` → `first-visit`).
  - `features.json` and `features/cocoa-from-pod-to-bean/`: the Feature article as stored in Facets (photo refs already turned into Photo IDs; `briefs.md` left out), with an SVG diagram.
  - One Location branch, full-accuracy positions with elevation, camera details, public sidecars.
- `r2/`: the image files as they would sit in the R2 bucket (`<site folder>/<size>/<Photo ID>-<hash8>.jpg`), so a site can be previewed locally by serving this folder in place of `https://img.cynmark.app`.

The pictures are synthetic (flat colours). Camera file names never appear anywhere; Facets' privacy check passed.
