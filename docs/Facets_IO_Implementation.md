# Facets 0.11 implementation notes for Image Objects

**Build proposal.** Implement [Image Object Standard 1.0](Image_Object_Standard.md) on the 0.11 orders-and-jobs architecture. The currently shipped Web Content Standard 1.6 and Editorial Exchange 1.3 remain the default until the receiving side is ready. This guide supersedes the earlier [nine-type brief](Facets_Image_Objects_Spec.md).

## 1. Workspaces and Inspector

| Workspace | Change |
| --- | --- |
| Collections | Add **Image Objects** to the shared Inspector in `inspectors.ts` and `components/Inspector.tsx`. Works with the focused Story or Collection even without a photo selection. List placements, site, preview status, and approval. Open a large centre-pane editor from the tab. Keep **Story** and **Text** as the sources of the default cover, titles, and captions. |
| Library | Offer the same **Image Objects** tab for single-photo VIP uses, candidate flags, and creating an IO from a selection. Rename **For Writers** to **Photo Notes** using the existing Inspector key so saved layouts still resolve. Keep the existing brief and identity data and open the shared mark editor from identity entries. |
| Map | Reuse the tab and the existing map/selection events. Add a visual Cover → Representatives → Members editor with an ordered list, expand/collapse, and an unpositioned list. Keep **Locate** and Story position controls as the sources of public locations. |
| Hierarchies | Use the same tab for the selected publishable Album. Keep **Keyword** for taxonomy. |
| Editorial | Show IO proposals in the current review flow, with an open-in-editor action. In the Collections Inspector’s **Editorial** tab keep Story-wide Points and Pins. Display photo briefs, pin notes, and Feature photo notes through one guidance editor with explicit photo, Story, Feature, or IO scope. Preserve existing note scopes and request history. |
| Publish | Keep **Details** for queued changes and job results. Show the destination, old/new type, revision, change group, held reason, and Go to IO. |
| Settings › Sites | Declare the site's supported IO version, surface/slot and type support, and optional preview profile. A site-level IO opens the shared editor from here. |

Keep all current modules. Replace the old rectangle dialog implementation with the shared canvas, keeping **Draw marked area** as an entry point. Keep rectangle exports and close-ups for older requests. Remove the shortcut that turns writer pins into Key photos on closing a request, including its UI wording. Existing Keys remain explicit Story roles and can be offered as IO suggestions. Seed draft choices from eligible covers and Keys without creating new approved uses or automatically changing existing ones.

## 2. Editor and storage

Add an additive migration in `src/main/db/schema.ts` after library format 10. Use separate storage for stable IO identity and owner, editable drafts, immutable revisions, per-site target revision or retirement, and any pending replacement group. Store photo IDs using the library's normal references and resolve public IDs on export. Store the source image revision with vector geometry. Draft persistence may reuse the existing editorial transaction pattern. Keep immutable revision history separate from any undoable pointer, retirement decision, or draft. Undo and redo update the current state and queue, without reusing or erasing an approved revision number. Preserve existing library entries, backup, identity and Story milestones. If an IO-aware milestone is restored, restore drafts or create new revisions through the normal workflow.

Use one type register to drive field controls, allowed placement and ownership, layout defaults, and preview rendering. Validate registered record shapes against the public schema and cross-record rules when approving. Use a vector overlay on the upright image with zoom/pan, point and vertex selection, shape tools, drag handles, text labels, and keyboard or numeric edits. Reuse the rectangle interaction in `components/Editorial.tsx` and existing marked-image and close-up generation in `services/editorial/request.ts`. Provide separate controls for crop, protected region, and explanatory marks. Support in-place card and poster editing and map interactions on the large canvas. Use existing transactions for save, reorder, and approval. Preview generically if a site profile is unavailable.

Track the source revision independently of the display JPG sizes. Keep a stable reference to the upright source across regeneration of byte-identical renditions. If a Lightroom re-export changes the source geometry or content, show Needs review and use safe framing until reapproved. Inspect marked and approved shapes when the photo is reused in multiple placements.

## 3. Editorial Exchange

Extend `src/main/services/editorial/request.ts` and `response.ts` to carry an optional top-level `imageObjects` packet in each existing JSON exchange, using a request packet in `request.json` and a response packet in `response.json`. Preserve current request IDs, ZIP layout, watcher and older response imports. Bundle the IO standard and editorial schema for requests with IOs. The packet's request ID equals the enclosing request ID. For text proposals, use explicit paths such as `/text/headline`, `/text/deck`, or `/items/0/caption` where the type permits the field. Auto-fill a proposed draft with existing caption/cover defaults where appropriate. Keep the same human or AI writer workflow.

Use the existing response items and review UI to display proposed IO changes with provenance. Validate the draft token and allowed paths, list stale changes for review, and apply accepted changes to the draft only. **Approve and queue** records an explicit approval for the chosen site and updates its target revision. Older request closings may still clear or keep temporary Story pins and points. Persistent IO guidance and SIN survive request closure. Keep private marks and explanatory notes distinct from an explicitly approved public annotation.

## 4. Publish orders and delivery

- In `publish/orders.ts`, add an IO order kind and stable IO target. Compare per-site approved revisions with `published_records`, not with drafts. Generate publish/update/remove candidates through the same library-change, undo, cancellation and fingerprint behaviour. Assign a replacement group's retire and add rows one queue action and one readiness decision. If one row is blocked or cancelled, carry forward the previous eligible use.
- In `publish/merge.ts`, add published IO state and ordered changes to the plan. Start from the destination baseline, apply only ready IOs against the resulting owners and photos, and recheck carried-forward uses when current rights or membership remove their dependencies. Existing urgent withdrawal stays independent of layout support.
- In `publish/build.ts` and `delivery.ts`, resolve scopes, inherited text, image revisions, and body anchors against the final cleaned delivery. The adapter maps the IO envelope to optional `manifest.json.imageObjects`, with version 1. Advertise the proposed Web Content Standard 1.7 only after both repositories adopt the mapping. Keep `facets-export/1`, ordinary data files, and current R2 renditions. Include the base Publish ID for IO-aware deliveries and add canonical revision digests keyed by `io:<id>` using the existing record hash convention. Manifest absence means preserve eligible IOs. Clearing all placements sends an explicit empty list.
- In `publish/published.ts` and `run.ts`, persist delivered IO records, revisions and the job's base Publish ID. Recover from the current delivery folder or site snapshot manifest as in `ensurePublished`. Keep Save to folder isolated from a remote destination's live state. Check accepted and live separately. A failed build can leave an accepted candidate while the public site still serves its earlier live state.
- Extend the current queue checks and Go to targets. Missing optional copy, unsafe overlay, stale geometry, or an outdated anchor should have a readable fallback where possible. Hold invalid required data or unresolved replacement groups. Existing publication rights and withdrawal continue to govern asset eligibility. Include approved IO copy in the existing cleaning and privacy checks. Omit private guidance, source notes, and writer attachments from public artifacts.

## 5. Build and verification

1. Add storage, the shared editor and the type register. Verify library format 10 upgrade, saved tabs, marks, Story roles, and Undo.
2. Extend the writer exchange and approvals. Exercise direct approval and a human or AI writer proposal, a stale response, and the current v1.3 import.
3. Extend queue, merge, snapshot recovery and Save to folder. Use existing publishing tests as the integration entry point. Verify IO-only updates, two destinations, replacement blocked or cancelled on one site, a failed build, a retry, and withdrawal on a rolled-back site.
4. Pair with the publisher pilot. Test all eleven types and the sample deliveries through a preview destination before enabling the IO setting on the demonstration site.
