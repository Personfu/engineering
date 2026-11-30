# Source ingestion

`build.py` reads two local Git checkouts at the exact revisions in
`sources.lock.json`. It never fetches live branch content during a build.

```sh
git clone https://github.com/Personfu/engineering.git ../sources/engineering
git -C ../sources/engineering checkout 3ac0dab9b3cb57731282d597b0d094c379cc69bf
git clone https://github.com/Personfu/CyberEngineering.git ../sources/CyberEngineering
git -C ../sources/CyberEngineering checkout 1fc11464a343852453e5828e84fd3467f64d35ca
python tools/ingest/build.py
python tools/ingest/build.py --check
python -m unittest discover -s tools/ingest -p 'test_*.py'
```

The output under `src/data/generated/` is committed to the application, so a
deployment does not depend on GitHub being available at build time. The check
mode recomputes every output and requires byte-for-byte equality. The tool
checks commit identity, registry IDs, permanent slugs, source file existence,
relative Markdown links, source hashes, CSV shape, units where provided,
missing-value counts, graph endpoints and the versioned JSON schemas.

`catalog.json` contains 117 ATLAS investigations and the 150 original HELIOS
missions. HELIOS frontier files 151–180 are inventoried separately and are not
presented as original 1–150 missions. The ATLAS profiles and HELIOS missions
remain **proposals** unless source files support another evidence state. Actual
CSV tables are described separately: 13 are synthetic and the 200-row NASA
Exoplanet Archive extract is an observed, selection-limited catalog snapshot.

Neither repository has a root redistribution license. Source visual files and
tables stay at exact-commit GitHub links with SHA-256 and `link-only-unverified`
rights. This build does not copy their bytes into the deployed site. The source
repositories also distinguish diagrams, empty acquisition contracts and shared
educational model outputs from project-specific empirical results; the import
preserves that distinction.
