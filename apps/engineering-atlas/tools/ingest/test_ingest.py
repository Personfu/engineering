"""Acceptance checks for source identity, evidence and generated relationships."""

from __future__ import annotations

import json
import unittest
from pathlib import Path

from ingest import APP_ROOT, read_json, validate_schema


DATA = APP_ROOT / "src" / "data" / "generated"
SCHEMAS = APP_ROOT / "schemas"


class CatalogIntegrityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.catalog = read_json(DATA / "catalog.json")
        cls.asset_manifest = read_json(DATA / "asset-manifest.json")
        cls.search = read_json(DATA / "search-index.json")
        cls.report = read_json(DATA / "ingest-report.json")

    def test_outputs_conform_to_versioned_schemas(self) -> None:
        validate_schema(self.catalog, read_json(SCHEMAS / "catalog.schema.json"))
        validate_schema(self.asset_manifest, read_json(SCHEMAS / "asset-manifest.schema.json"))
        validate_schema(self.search, read_json(SCHEMAS / "search-index.schema.json"))

    def test_original_id_sets_and_permanent_routes(self) -> None:
        atlas = self.catalog["investigations"]
        helios = self.catalog["missions"]
        self.assertEqual(117, len(atlas))
        self.assertEqual(150, len(helios))
        self.assertEqual([f"{n:03d}" for n in range(1, 151)], [item["id"] for item in helios])
        self.assertEqual([f"atlas-{item['id'].lower()}" for item in atlas], [item["slug"] for item in atlas])
        self.assertEqual([f"helios-{item['id']}" for item in helios], [item["slug"] for item in helios])
        self.assertEqual(267, len({item["slug"] for item in atlas + helios}))

    def test_pinned_source_and_rights(self) -> None:
        commits = {item["repository"]: item["commit"] for item in self.catalog["generatedFrom"]}
        self.assertEqual("3ac0dab9b3cb57731282d597b0d094c379cc69bf", commits["engineering"])
        self.assertEqual("1fc11464a343852453e5828e84fd3467f64d35ca", commits["CyberEngineering"])
        for record in self.catalog["investigations"] + self.catalog["missions"]:
            source = record["source"]
            self.assertEqual(commits[source["repository"]], source["commit"])
            self.assertIn(source["commit"], source["url"])
            self.assertEqual("PROPOSED", record["evidence"])
            self.assertEqual("link-only-unverified", record["rights"])
        self.assertTrue(all(asset["rights"] == "link-only-unverified" for asset in self.asset_manifest["assets"]))

    def test_data_evidence_and_missingness(self) -> None:
        datasets = self.catalog["datasets"]
        observed = [item for item in datasets if item["evidence"] == "OBSERVED"]
        self.assertEqual(["exoplanet_sample"], [item["name"] for item in observed])
        self.assertEqual(200, observed[0]["rows"])
        self.assertEqual(13, sum(item["evidence"] == "SYNTHETIC" for item in datasets))
        for dataset in datasets:
            for column in dataset["columns"]:
                self.assertEqual(dataset["rows"], column["missing"] + column["nonempty"])
                self.assertLessEqual(column["numeric"], column["nonempty"])

    def test_graph_links_have_real_endpoints_and_basis(self) -> None:
        graph = self.catalog["graph"]
        nodes = {node["id"] for node in graph["nodes"]}
        for edge in graph["edges"]:
            self.assertIn(edge["source"], nodes)
            self.assertIn(edge["target"], nodes)
            self.assertTrue(edge["basis"])
        self.assertEqual([], self.report["brokenLinks"])


if __name__ == "__main__":
    unittest.main()
