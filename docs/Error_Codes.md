# Facets publishing error codes

Version 0.15.0, 13 December 2026 (PUB-076 to PUB-078 added for the map types and the Comparison Pair). Earlier: 0.14.0 (PUB-075 added for the text box; PUB-070 and PUB-072 reworded); 0.12.0 (PUB-070 to PUB-074 added for Image Objects). © Cynmark Systems Limited.

Every check, stop and result in Publish carries one of these codes: in the order or job row, in Details and in the log (docs/Facets_0.11_Publishing_Spec.md §9). The same list is in Facets under Help › Publishing error codes. Other modules may adopt the scheme later (EDT- for Editorial, LIB- for Library).

## Checks (PUB-0xx)

Set per site in Settings › Sites › Rules: Block, Warn or Off. Locked rules cannot be changed because there is no way to publish around them. What Block holds: the whole job, one photo (the rest goes), or the order.

| Code | Check | Default | Block holds | |
|---|---|---|---|---|
| PUB-001 | The site cannot be reached or its last version cannot be read | Block | the whole job | locked |
| PUB-002 | The image store cannot be reached | Block | the whole job | locked |
| PUB-010 | A photo's image file is missing | Block | that photo | locked |
| PUB-011 | A photo has no Photo ID | Block | that photo | locked |
| PUB-012 | A GPS position, camera file name or other private detail would leave (privacy check) | Block | the whole job | locked |
| PUB-020 | A photo is Private | Block | that photo |  |
| PUB-021 | A photo is Internal | Block | that photo |  |
| PUB-022 | The Collection is Private or Internal | Block | the order | locked |
| PUB-030 | Text has a [VERIFY] marker (removed when sent) | Warn | the order |  |
| PUB-031 | Text names a camera file (swapped for its Photo ID when sent) | Warn | the order |  |
| PUB-040 | No cover, or the cover is not in what is sent (first photo used) | Warn | the order |  |
| PUB-041 | The Collection has no usable Primary Facet (its first Story's is used) | Warn | the order |  |
| PUB-042 | A Story has no Primary Facet (it appears in no Album) | Warn | the order |  |
| PUB-043 | A photo has no alt text | Off | the order |  |
| PUB-044 | A photo has no caption | Off | the order |  |
| PUB-046 | The Collection has no Primary Facet at all (none of its Stories has one to borrow) | Block | the order | locked |
| PUB-050 | A Feature article has problems (the article is held, its Story goes) | Warn | the order |  |
| PUB-051 | A Story is under a Story that is not published | Block | the order |  |
| PUB-052 | Nothing in it can go (no photos, or every photo is held) | Block | the order | locked |
| PUB-060 | Edits to live content need review before they go | Off | the order |  |
| PUB-070 | An Image Object's Story or Collection page is not on this site and not set to Publish there (the check offers "Publish its Story on <site> too") | Block | that Image Object | locked |
| PUB-071 | A photo of an Image Object is not in this delivery (left out; held when too few are left) | Warn | that Image Object |  |
| PUB-072 | An Image Object is incomplete or its words are longer than their guide (required words empty, no marks, no page to open; from 0.14 also a headline or supporting line past its guide length with *Show all*) | Warn | that Image Object |  |
| PUB-073 | An Image Object's paragraph is not in the write-up (the site puts it after the write-up) | Warn | that Image Object |  |
| PUB-074 | The page an Image Object opens or shows is not delivered (it goes without it) | Warn | that Image Object |  |
| PUB-075 | An Image Object's text box is smaller than 15% of the crop's width or height (the site may not fit the words) | Warn | that Image Object |  |
| PUB-076 | A photo in a Map Group has no published position (it is in the list but has no marker; with no position on the Cover and every Representative the site shows the list only) | Warn | that Image Object |  |
| PUB-077 | An Image Object links to another (Map Group ↔ Story Bar, Map Inset → Map Group) that does not go to this site (the link is left out) | Warn | that Image Object |  |
| PUB-078 | A Comparison Pair set to Slider has two crops of different shapes (the slider works best with the same crop) | Warn | that Image Object |  |

## Sending (PUB-1xx)

| Code | Meaning |
|---|---|
| PUB-100 | Nothing is Ready to publish |
| PUB-101 | GitHub refused the key (check the key and its permissions) |
| PUB-102 | The branch moved while sending (Facets tried again) |
| PUB-103 | Uploading images failed, so nothing was sent |
| PUB-104 | The commit to GitHub failed, so nothing was sent |
| PUB-105 | Images could not be made, so nothing was sent |
| PUB-106 | Stopped by you before anything was sent |

## The site (PUB-2xx)

| Code | Meaning |
|---|---|
| PUB-201 | The site refused the delivery (its receiving job said no); nothing changed |
| PUB-202 | The website build failed; the live site still shows the previous version |
| PUB-203 | Received, but the website build could not be confirmed (the GitHub key needs read access to Checks) |
| PUB-204 | The site has no receiving job yet; the delivery waits in incoming/ |
