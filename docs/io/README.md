# IO conformance fixtures

The JSON examples are structural fixtures. The public example includes all eleven initial types and a reciprocal Map Group / Story Bar reference. In an integration fixture, seed a public Story `COL-1 / ST-1`, public Album `AL-1`, and photos `PH-1` through `PH-3`. Use upright source revisions `img-a` and `img-b` for `PH-1` and `PH-2`. Give the Story passage ID `opening` and text “The boats leave at first light.” Give the Story and two of the photos public map positions. Leave one Member without a public position.

| Case | Input | Required result |
| --- | --- | --- |
| Public example | Load the complete example into a supporting destination. | Eleven valid records. The reciprocal map reference renders once. The unpositioned Member is list-only. |
| Private exchange | Apply the response against the supplied request and its draft. | One proposed deck. The existing approved revision stays intact until explicit approval. Notes stay private. |
| Stale proposal | Modify the draft token before importing the same response. | Show the proposal as stale for review. Preserve current draft values. |
| Same use, changed crop | Increment the Gallery Poster's revision and edit its photo crop. | Update the same IO ID. Other uses retain their previous framing. |
| Atomic replacement | Retire a Story Card and add a new Story Bar in one change group. | Both changes take effect together. If the Bar is blocked, the eligible Card remains. |
| Separate destinations | Queue the replacement for Site A only. Publish a separate job to Site B. | Site B keeps its Card and its own revision history. |
| Replay and stale base | Replay the same ID and payload, then send a different job based on a superseded snapshot. | Replay leaves state unchanged. The stale job is refused. |
| Missing vs empty list | Publish with the section absent, then with `{"version":1,"objects":[]}`. | Preserve eligible active IOs in the first case. Clear all IOs in the second. |
| Extended type | Exchange an unknown type with an eligible explicit simple-figure fallback. | Use the fallback and report the unsupported type. |
| Invalid geometry | Change an image's source revision without re-approving its existing geometry. | Use full-frame safe rendering, omit stale overlays, and retain approved explanatory copy. |
| Unresolved anchor | Remove the passage ID and rewrite the quote so it cannot match uniquely. | Place the IO after the body and report the anchor. |
| Rollback with withdrawal | Withdraw an asset then activate a historical snapshot containing it. | The asset and dependent placements are excluded or use eligible approved alternatives. |
