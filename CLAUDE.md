# Facets

Start with **docs/HANDOVER.md**: current status, decisions that change the brief, build and release steps, and the next build. Then read docs/Facets_Requirements.md (the original brief) before writing code. Where they disagree, HANDOVER.md is newer and wins.

- **0.7.0 (built 6 Dec 2026): docs/Facets_0.7_Spec.md** (Series and Parts tree, Working groups, selection, Hierarchies module, standard 1.3).
- **0.8.0 (built 6 Dec 2026): Editorial module, Features as Parts, Back button** (HANDOVER §10.3). Standards: **docs/Editorial_Exchange_Standard.md** 1.1 and **docs/Feature_Standard.md** 1.1 (identical copies in `SCMWJTT/photo`). What comes next is in HANDOVER §10.4.
- **NEXT: 0.9, a series of overhauls. Overhaul 1 (IMPORTANT): docs/Facets_0.9_Overhaul_1_Collections_and_Stories.md** (Collections, Stories, Facets). Overhaul 2, the interface clean-up, is still to be specified.
- Publishing to websites (0.6.0): **docs/Facets_0.6_Publishing_Spec.md** and **docs/Web_Content_Standard.md** (the contract, now 1.4; an identical copy is in `SCMWJTT/photo`; change both together).
- Reference implementation: SCMWJTT/legend (copy its interface and engine as described in section 2.3).
- Work in the stages of section 29; deliver each stage as an installer (Facets-Setup-x.y.z.exe).
- The owner does not run apps from npm. Never break an existing library: migrations only add.
- The owner is not a programmer: short, plain-language answers. Update docs/HANDOVER.md at the end of every session.
- © Cynmark Systems Limited.