# Reproducible release procedure

## Source and acceptance gate

1. Use the exact source revisions in `tools/ingest/sources.lock.json`. Clone both repositories as described in `tools/ingest/README.md`. Do not change their existing GitHub Actions.
2. Run `npm ci`, `python tools/ingest/build.py --check`, the Python integrity tests, `npm run typecheck`, `npm test`, `npm run check:rights`, `npm run check:licenses`, and `npm audit --omit=dev --audit-level=high`.
3. Run `npm run build`. It restores generated catalogs and verifies every imported Smithsonian GLB against the recorded hash. The generated routes must include 117 ATLAS and 150 HELIOS pages, plus the weekly edition.
4. Run `npm run test:e2e` against a running local app. Keep the Playwright JSON report, Vitest JSON report, visual regression baselines and screenshots. Run `npm run reports:tests` after the reports pass so the source viewer shows real results.

## Independent Vercel preview

Create a **new** Vercel project for this application, with framework `Next.js` and root directory `apps/engineering-atlas` if deploying the independent branch in `Personfu/engineering`. Use a preview environment only. Do not attach `furulie.com` or change an existing project or alias.

After linking the new project with an account that can create projects:

```sh
vercel link --scope furuliellc --project furulie-engineering-atlas
vercel deploy --scope furuliellc --environment preview --yes
```

Specify `--environment preview` even for the first deployment: Vercel otherwise assigns a new project's first deployment to production and creates default aliases. Keep the project protected with Vercel Authentication while reviewing the preview.

Wait for a ready deployment and verify `/`, `/investigations/atlas-d04`, `/missions/helios-001`, `/weekly/2026-11-29-flight-and-force`, `/feed.xml`, `/models/wright-flyer/flyer-draco.glb`, `/pyodide/pyodide.asm.wasm`, and `/api/source?repo=engineering&path=models/data/exoplanet_sample.csv`. Re-run browser flows on the preview URL, checking the 3D model, fixed Pyodide run and vtk.js beam field.

Only after explicit release approval, list the exact production aliases on the intended Vercel project and confirm their ownership. Promote a reviewed production build using the platform release procedure; verify the aliases again after promotion. The preview deployment and a successful local build do not imply a production release.

## Weekly issue workflow

Add a dated, source-reviewed edition to the weekly data module; update the Atom feed and changelog from published material only. Verify asset-specific rights and record exact source URLs. An edition is released only after its numerical, source, visual and browser checks pass. No automatic weekly issue is claimed without that reviewed publishing work.
