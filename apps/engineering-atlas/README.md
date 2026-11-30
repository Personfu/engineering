# Engineering Atlas

An independent TypeScript/Next.js engineering workstation for the public ATLAS and HELIOS source corpora. It combines a GPU-instanced spatial catalog, a real Smithsonian museum-object scan, five checked educational solvers, a pinned source viewer, and a CSV explorer. The application distinguishes proposals and synthetic calculations from observations.

## Source locks and content

| Corpus | Pinned commit | Published in the atlas |
| --- | --- | --- |
| [Personfu/engineering](https://github.com/Personfu/engineering/tree/3ac0dab9b3cb57731282d597b0d094c379cc69bf) | `3ac0dab9b3cb57731282d597b0d094c379cc69bf` | 117 ATLAS investigation profiles, IDs A01–I13 |
| [Personfu/CyberEngineering](https://github.com/Personfu/CyberEngineering/tree/1fc11464a343852453e5828e84fd3467f64d35ca) | `1fc11464a343852453e5828e84fd3467f64d35ca` | 150 original HELIOS mission proposals, IDs 001–150 |

The later HELIOS frontier 151–180 is inventoried separately. The 117 ATLAS acquisition CSVs are empty proposed contracts. Of the 14 saved CSV data sets in the catalog, the documented 200-row NASA Exoplanet Archive snapshot is `OBSERVED`; the other 13 are `SYNTHETIC`. Ingestion preserves original IDs, builds permanent `atlas-a01`/`helios-001` slugs, checks relative paths and duplicates, and records SHA-256 hashes. Its lock file is `tools/ingest/sources.lock.json`; generated JSON is packed for source control and restored before build.

Neither source repository has a root redistribution license. The workstation links source prose, diagrams and CSVs to exact commits rather than copying those bytes into `public/`. The read-only source endpoint accepts only catalogued files from the two locked repositories. Source SVGs are displayed with a sandboxed response policy. The separate [Smithsonian 1903 Wright Flyer](https://www.si.edu/object/3d/1903-wright-flyer%3Ad8c62e5e-4ebc-11ea-b77f-2e728ce88125) model is CC0; `src/data/wright-flyer-assets.json` records official URLs, hashes, units, object credit, and source annotations. It is a digitized museum scan, not manufacturing CAD. The three-part exploded view uses actual Smithsonian scene components, with scale and displayed dimensions sourced from the museum record.

## Architecture

- `src/components/AtlasCanvas.tsx`: Three.js/React Three Fiber GPU instances, stable ID-to-position mapping, shader depth field, camera flight, membership geometry and frame-budget display. The map is conceptual; a non-WebGL list exposes the same records.
- `src/components/ModelInspector.tsx`: GLTFLoader with Draco and KTX2 support, lazy detail levels, disposal, clipping, wireframe, mesh selection, orthographic/perspective cameras and six Smithsonian annotations.
- `src/science/`: Strictly typed solvers and transferable-array workers for orbit, thermal RC, drag, feedback response and static beam. Each exposes assumptions, source-linked KaTeX equations, analytic checks, sensitivity sweeps, CSV export and a SHA-256 parameter manifest. A fixed Pyodide module worker runs the curated thermal example; vtk.js draws a synthetic beam scalar field on demand.
- `src/components/SourcePanel.tsx`: Pinned file navigation, Markdown reader, Monaco source editor, section outline and verified test artifact panel.
- `src/components/DataExplorer.tsx`: Actual source CSV retrieval, worker parsing, saved column schemas, units, missing counts, linked scatter and row table, export.
- `src/data/weekly.ts`: The released 29 November 2026 exhibit, original interactive challenge, official reading list and changelog. `/feed.xml` is an Atom feed for released editions.

No visitor code is accepted for execution on the server. Bookmarks and learning paths stay in browser storage. The site ships no analytics or repeat-visitor tracking.

## Run and verify

Use Node 24 or later and Python 3.11 or later. With the source checkouts at the sibling paths documented in `tools/ingest/README.md`:

```sh
npm ci
python tools/ingest/build.py --check
python -m unittest discover -s tools/ingest -p 'test_*.py'
npm run typecheck
npm test
npm run check:rights
npm run check:licenses
npm run build
npm run dev
npm run test:e2e
```

`prebuild` restores the packed catalog, copies local Pyodide/Draco/KTX2 runtime files and fetches missing Smithsonian CC0 GLBs by pinned URL with SHA-256 verification. The full development and release procedure is in [RELEASE.md](RELEASE.md).
