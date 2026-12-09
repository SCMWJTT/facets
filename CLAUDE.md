# Facets

Start with **docs/HANDOVER.md**: current status, decisions that change the brief, build and release steps, and the next build. Then read docs/Facets_Requirements.md (the original brief) before writing code. Where they disagree, HANDOVER.md is newer and wins.

- **0.7.0 (built 6 Dec 2026): docs/Facets_0.7_Spec.md** (Series and Parts tree, Working groups, selection, Hierarchies module, standard 1.3).
- **0.8.0 (built 6 Dec 2026): Editorial module, Features as Parts, Back button** (HANDOVER §10.3). Standards now: **docs/Editorial_Exchange_Standard.md** 1.2 and **docs/Feature_Standard.md** 1.2 (identical copies in `SCMWJTT/photo`; request folders carry them, built in from `docs/`).
- **0.9, in two builds from docs/Facets_0.9_Spec.md** (the consolidated spec; it wins over the two Overhaul briefs it merges: docs/Facets_0.9_Overhaul_1_Collections_and_Stories.md and docs/Facets_0.9_Overhaul_2_Interface.md). **Build 1 = 0.9.0-a, built 7 Dec 2026** (Collections and Stories, library format 7, only published Stories publish, Feature Stories with roles and stored articles, editorial 1.2, standards 1.5/1.2/1.2; HANDOVER §10.6). **Build 2 = 0.9.0, built 7 Dec 2026** (the interface: three-pane frame everywhere, Inspector tabs, shared tile with Settings › Thumbnails, Collections module rebuilt, one photo menu, selection buffer, status bar, map paste and search; HANDOVER §10.8). **NEXT: the owner's notes from using 0.9.0.** Every screen follows **docs/Interface_Principles.md**.
- **The Living Story Tree: docs/Living_Story_Tree.md** (what Facets is built around: Stories, Perspectives, image and Story layers, Liveness; draft under discussion) and **docs/Living_Story_Tree_Gap_Assessment.md** (what 0.9.1 lacks and the order of work). Check every change to Stories, Collections, editorial or publishing against them; nothing in them is a build instruction until the owner agrees.
- Words: the owner sees **Collection** and **Story** (never Series or Part; `tests/words.ts` checks). Code and tables keep `series` / `series_parts`.
- Publishing to websites (0.6.0): **docs/Facets_0.6_Publishing_Spec.md** and **docs/Web_Content_Standard.md** (the contract, now 1.5; an identical copy is in `SCMWJTT/photo`; change both together).
- Reference implementation: SCMWJTT/legend (copy its interface and engine as described in section 2.3).
- Work in the stages of section 29; deliver each stage as an installer (Facets-Setup-x.y.z.exe).
- The owner does not run apps from npm. Never break an existing library: migrations only add.
- The owner is not a programmer: short, plain-language answers. Update docs/HANDOVER.md at the end of every session.
- © Cynmark Systems Limited.