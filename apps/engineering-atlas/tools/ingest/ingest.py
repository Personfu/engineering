"""Deterministic, read-only import of the two pinned source repositories.

Only source-derived metadata enters the application. Source files without an
explicit redistribution grant remain linked to their exact GitHub commit.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import re
import subprocess
from collections import Counter
from pathlib import Path
from typing import Any
from urllib.parse import quote, unquote


APP_ROOT = Path(__file__).resolve().parents[2]
LOCK_PATH = Path(__file__).with_name("sources.lock.json")
SOURCE_SUFFIXES = {".md", ".mdx", ".json", ".csv", ".svg", ".mmd", ".py", ".ts", ".tsx"}
VISUAL_SUFFIXES = {".svg", ".png", ".jpg", ".jpeg", ".webp", ".glb", ".gltf"}
MARKDOWN_LINK = re.compile(r"!?\[[^\]]*\]\(([^)]+)\)")
HELIOS_ITEM = re.compile(r"^\| \[(\d{3}) · ([^\]]+)\]\(([^)]+)\) \| (.*?) \|$")
HELIOS_HEADING = re.compile(r"^## (\d{2}) · (.+)$")


class IngestError(RuntimeError):
    """Source data cannot be published without an explicit correction."""


def fail_unless(condition: bool, message: str) -> None:
    if not condition:
        raise IngestError(message)


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8-sig"))


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def git_head(root: Path) -> str:
    result = subprocess.run(
        ["git", "-C", str(root), "rev-parse", "HEAD"],
        check=True, capture_output=True, text=True,
    )
    return result.stdout.strip()


def git_is_clean(root: Path) -> bool:
    result = subprocess.run(
        ["git", "-C", str(root), "status", "--porcelain", "--untracked-files=no"],
        check=True, capture_output=True, text=True,
    )
    return not result.stdout.strip()


def source_url(repo: str, commit: str, path: str) -> str:
    return f"https://github.com/{repo}/blob/{commit}/{quote(path, safe='/')}"


def raw_url(repo: str, commit: str, path: str) -> str:
    return f"https://raw.githubusercontent.com/{repo}/{commit}/{quote(path, safe='/')}"


def file_ref(root: Path, repo: str, commit: str, path: str, kind: str | None = None) -> dict[str, Any]:
    file = root / path
    fail_unless(file.is_file(), f"Missing source file: {repo}/{path}")
    return {
        "repository": repo.split("/")[-1],
        "path": path,
        "kind": kind or file.suffix.lower().lstrip(".") or "file",
        "bytes": file.stat().st_size,
        "sha256": sha256(file),
        "url": source_url(repo, commit, path),
        "rawUrl": raw_url(repo, commit, path),
        "rights": "link-only-unverified",
    }


def valid_relative_links(root: Path, file: Path) -> list[dict[str, str]]:
    problems: list[dict[str, str]] = []
    content = file.read_text(encoding="utf-8-sig")
    # Equations such as [J(T)](1-e^-tau) are not Markdown links.
    content = re.sub(r"\$\$.*?\$\$", "", content, flags=re.DOTALL)
    content = re.sub(r"```.*?```", "", content, flags=re.DOTALL)
    for match in MARKDOWN_LINK.finditer(content):
        destination = match.group(1).split(' "', 1)[0].strip("<>")
        if not destination or destination.startswith("#") or re.match(r"^[a-zA-Z][a-zA-Z\d+.-]*:", destination):
            continue
        pathname = unquote(destination.split("#", 1)[0].split("?", 1)[0])
        if not pathname:
            continue
        candidate = (file.parent / pathname).resolve()
        try:
            candidate.relative_to(root.resolve())
        except ValueError:
            problems.append({"file": file.relative_to(root).as_posix(), "target": destination, "reason": "outside repository"})
            continue
        if not candidate.exists():
            problems.append({"file": file.relative_to(root).as_posix(), "target": destination, "reason": "missing"})
    return problems


def safe_slug(prefix: str, identifier: str) -> str:
    return f"{prefix}-{identifier.lower()}"


def profile_files(root: Path, repo: str, commit: str, directory: str) -> list[dict[str, Any]]:
    folder = root / directory
    files = sorted(p for p in folder.rglob("*") if p.is_file() and p.suffix.lower() in SOURCE_SUFFIXES)
    return [file_ref(root, repo, commit, p.relative_to(root).as_posix()) for p in files]


def extract_atlas(root: Path, repo: str, commit: str) -> tuple[list[dict[str, Any]], list[dict[str, str]], list[dict[str, str]]]:
    with (root / "registry/project_index.csv").open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream))
    paths = read_json(root / "registry/project_paths.json")
    projects = read_json(root / "registry/projects.json")
    sessions = read_json(root / "registry/sessions.json")
    path_by_id = {entry["id"]: entry for entry in paths}
    project_by_id = {entry["id"]: entry for entry in projects}
    ids = [entry["id"] for entry in rows]
    fail_unless(len(ids) == 117 and len(set(ids)) == 117, "ATLAS must have 117 unique registry IDs")
    fail_unless(set(ids) == set(path_by_id) == set(project_by_id), "ATLAS registry/path/project IDs differ")
    records: list[dict[str, Any]] = []
    broken: list[dict[str, str]] = []
    for row in rows:
        identifier = row["id"]
        path_info = path_by_id[identifier]
        project = project_by_id[identifier]
        fail_unless(re.fullmatch(r"[A-I]\d{2}", identifier) is not None, f"Invalid ATLAS ID {identifier}")
        fail_unless(row["status"].strip().lower() == "proposed", f"Unexpected ATLAS status: {identifier}")
        fail_unless(row["original_title"] == project["original_title"], f"ATLAS title mismatch: {identifier}")
        fail_unless(path_info["session"] == row["session"], f"ATLAS session mismatch: {identifier}")
        directory = path_info["directory"]
        document = path_info["document"]
        fail_unless(document.startswith(directory + "/"), f"ATLAS document escapes profile: {identifier}")
        files = profile_files(root, repo, commit, directory)
        fail_unless(any(f["path"] == document for f in files), f"No profile document: {identifier}")
        for item in files:
            if item["kind"] in {"md", "mdx"}:
                broken.extend(valid_relative_links(root, root / item["path"]))
        figures = [item for item in files if item["kind"] == "svg"]
        record = {
            "id": identifier,
            "slug": safe_slug("atlas", identifier),
            "title": project["name"],
            "originalTitle": project["original_title"],
            "summary": project.get("summary", ""),
            "question": project.get("question", ""),
            "hypothesis": project.get("hypothesis", ""),
            "disciplineKey": row["session"],
            "discipline": sessions[row["session"]],
            "status": "proposed",
            "evidence": "PROPOSED",
            "source": {"repository": repo.split("/")[-1], "commit": commit, "path": document, "url": source_url(repo, commit, document)},
            "files": files,
            "assets": figures,
            "rights": "link-only-unverified",
        }
        records.append(record)
    connections = read_json(root / "registry/mission_connections.json")["projects"]
    edges: list[dict[str, str]] = []
    for entry in connections:
        source_id = entry["project_id"]
        fail_unless(source_id in path_by_id, f"Unknown connection source {source_id}")
        for link in entry["links"]:
            target_id = link["project_id"]
            fail_unless(target_id in path_by_id, f"Unknown connection target {target_id}")
            edges.append({"source": safe_slug("atlas", source_id), "target": safe_slug("atlas", target_id), "kind": "source-reading-connection", "basis": "; ".join(link.get("basis", []))})
    return records, edges, broken


def extract_helios(root: Path, repo: str, commit: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, str]]]:
    records: list[dict[str, Any]] = []
    frontier: list[dict[str, Any]] = []
    broken: list[dict[str, str]] = []
    current_discipline = ""
    current_key = ""
    for line in (root / "INDEX.md").read_text(encoding="utf-8-sig").splitlines():
        heading = HELIOS_HEADING.match(line)
        if heading:
            current_key, current_discipline = heading.groups()
            continue
        item = HELIOS_ITEM.match(line)
        if not item:
            continue
        identifier, title, proposal_link, thesis = item.groups()
        path = f"research/missions/{identifier}.md"
        proposal_path = proposal_link.split("#", 1)[0]
        fail_unless((root / proposal_path).is_file(), f"HELIOS proposal missing: {identifier} {proposal_path}")
        markdown = (root / path).read_text(encoding="utf-8-sig")
        fail_unless(markdown.startswith(f"# {identifier} · {title}"), f"HELIOS mission heading mismatch: {identifier}")
        fail_unless("Proposed research mission" in markdown or "proposed" in markdown[:500].lower(), f"HELIOS status unclear: {identifier}")
        files = [file_ref(root, repo, commit, path, "markdown"), file_ref(root, repo, commit, proposal_path, "proposal")]
        broken.extend(valid_relative_links(root, root / path))
        records.append({
            "id": identifier,
            "slug": safe_slug("helios", identifier),
            "title": title,
            "originalTitle": title,
            "summary": thesis,
            "question": "",
            "hypothesis": thesis,
            "disciplineKey": current_key,
            "discipline": current_discipline,
            "status": "proposed",
            "evidence": "PROPOSED",
            "source": {"repository": repo.split("/")[-1], "commit": commit, "path": path, "url": source_url(repo, commit, path)},
            "proposal": source_url(repo, commit, proposal_path) + ("#" + proposal_link.split("#", 1)[1] if "#" in proposal_link else ""),
            "files": files,
            "assets": [],
            "rights": "link-only-unverified",
        })
    ids = [r["id"] for r in records]
    fail_unless(ids == [f"{n:03d}" for n in range(1, 151)], "HELIOS index must enumerate missions 001–150 in order")
    for n in range(151, 181):
        path = f"research/frontier/{n:03d}.md"
        if (root / path).is_file():
            frontier.append({"id": f"{n:03d}", "status": "separate-frontier", "source": file_ref(root, repo, commit, path, "markdown")})
    broken.extend(valid_relative_links(root, root / "INDEX.md"))
    return records, frontier, broken


def dataset_profile(root: Path, repo: str, commit: str, path: Path) -> dict[str, Any]:
    relative = path.relative_to(root).as_posix()
    sidecar = path.with_suffix(".json")
    provenance = path.with_suffix(".provenance.json")
    metadata = read_json(sidecar) if sidecar.is_file() else {}
    if provenance.is_file():
        metadata = read_json(provenance)
    schema = metadata.get("schema", {}) if isinstance(metadata, dict) else {}
    columns: dict[str, dict[str, Any]] = {}
    explicit_units = {"s", "K", "day", "days", "mm", "mm/day", "m", "rad", "rad/s", "N m", "dimensionless", "mole fraction", "reflectance", "Earth radii", "a_ref", "sqrt(a_ref^3 / mu_ref)"}
    row_count = 0
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        fail_unless(reader.fieldnames is not None and len(reader.fieldnames) == len(set(reader.fieldnames)), f"CSV header invalid: {relative}")
        for name in reader.fieldnames:
            source_schema = str(schema.get(name, ""))
            unit = source_schema if source_schema in explicit_units else ("dimensionless" if source_schema.startswith("dimensionless;") else ("dex" if source_schema.startswith("dex relative") else "unspecified"))
            columns[name] = {"name": name, "unit": unit, "sourceSchema": source_schema, "missing": 0, "numeric": 0, "nonempty": 0}
        for row in reader:
            row_count += 1
            fail_unless(None not in row, f"CSV row width mismatch: {relative}:{row_count + 1}")
            for name, value in row.items():
                if value is None or value.strip() == "":
                    columns[name]["missing"] += 1
                else:
                    columns[name]["nonempty"] += 1
                    try:
                        if math.isfinite(float(value)):
                            columns[name]["numeric"] += 1
                    except ValueError:
                        pass
    for column in columns.values():
        column["type"] = "number" if column["numeric"] == column["nonempty"] and column["nonempty"] else ("string" if column["numeric"] == 0 and column["nonempty"] else "mixed-or-unknown")
        column["missingFraction"] = round(column["missing"] / row_count, 6) if row_count else 0.0
    kind = str(metadata.get("kind", metadata.get("evidence_class", "unspecified"))) if isinstance(metadata, dict) else "unspecified"
    # The repository's model foundry README explicitly classifies every
    # generated model table except the NASA catalog extract as synthetic.
    # CyberEngineering's hardware README explicitly calls timing.csv synthetic.
    if row_count == 0:
        evidence = "PROPOSED"
    elif relative.startswith("models/data/") and path.name != "exoplanet_sample.csv":
        evidence = "SYNTHETIC"
    elif relative == "data/hardware/timing.csv":
        evidence = "SYNTHETIC"
    elif "synthetic" in kind.lower() or "synthetic" in relative.lower():
        evidence = "SYNTHETIC"
    elif "real_public" in kind.lower():
        evidence = "OBSERVED"
    else:
        evidence = "SOURCE"
    return {
        "id": f"{repo.split('/')[-1].lower()}:{relative}",
        "repository": repo.split("/")[-1],
        "name": path.stem,
        "source": file_ref(root, repo, commit, relative, "csv"),
        "sidecar": file_ref(root, repo, commit, sidecar.relative_to(root).as_posix(), "schema") if sidecar.is_file() else (file_ref(root, repo, commit, provenance.relative_to(root).as_posix(), "provenance") if provenance.is_file() else None),
        "rows": row_count,
        "columns": list(columns.values()),
        "evidence": evidence,
        "description": kind,
        "rights": "link-only-unverified",
    }


def visual_assets(root: Path, repo: str, commit: str) -> list[dict[str, Any]]:
    # Archive is retained in the source corpus, but is not a current exhibit asset.
    files = sorted(p for p in root.rglob("*") if p.is_file() and p.suffix.lower() in VISUAL_SUFFIXES and "archive" not in p.relative_to(root).parts and ".git" not in p.parts)
    return [file_ref(root, repo, commit, p.relative_to(root).as_posix(), "visual") for p in files]


def stable_json(value: Any) -> bytes:
    return (json.dumps(value, ensure_ascii=False, sort_keys=True, indent=2) + "\n").encode("utf-8")


def validate_schema(instance: Any, schema: dict[str, Any], root_schema: dict[str, Any] | None = None, location: str = "$" ) -> None:
    """Validate the JSON Schema keywords used by this offline build.

    The generated schemas use a deliberately small Draft 2020-12 subset so
    validation remains available in a clean Python standard-library runtime.
    """
    root_schema = root_schema or schema
    if "$ref" in schema:
        ref = schema["$ref"]
        fail_unless(ref.startswith("#/$defs/"), f"Unsupported schema reference {ref}")
        validate_schema(instance, root_schema["$defs"][ref.removeprefix("#/$defs/")], root_schema, location)
    types = schema.get("type")
    if types is not None:
        types = [types] if isinstance(types, str) else types
        def matches(name: str) -> bool:
            return {
                "object": lambda: isinstance(instance, dict),
                "array": lambda: isinstance(instance, list),
                "string": lambda: isinstance(instance, str),
                "integer": lambda: isinstance(instance, int) and not isinstance(instance, bool),
                "number": lambda: isinstance(instance, (int, float)) and not isinstance(instance, bool),
                "null": lambda: instance is None,
            }[name]()
        fail_unless(any(matches(name) for name in types), f"Schema type mismatch at {location}: expected {types}")
    if "enum" in schema:
        fail_unless(instance in schema["enum"], f"Schema enum mismatch at {location}: {instance!r}")
    if isinstance(instance, str):
        if "pattern" in schema:
            fail_unless(re.search(schema["pattern"], instance) is not None, f"Schema pattern mismatch at {location}: {instance!r}")
        if "minLength" in schema:
            fail_unless(len(instance) >= schema["minLength"], f"Schema string too short at {location}")
    if isinstance(instance, (int, float)) and not isinstance(instance, bool) and "minimum" in schema:
        fail_unless(instance >= schema["minimum"], f"Schema number below minimum at {location}")
    if isinstance(instance, list):
        if "minItems" in schema:
            fail_unless(len(instance) >= schema["minItems"], f"Schema array too short at {location}")
        if "maxItems" in schema:
            fail_unless(len(instance) <= schema["maxItems"], f"Schema array too long at {location}")
        if "items" in schema:
            for index, value in enumerate(instance):
                validate_schema(value, schema["items"], root_schema, f"{location}[{index}]")
    if isinstance(instance, dict):
        for name in schema.get("required", []):
            fail_unless(name in instance, f"Schema required key missing at {location}.{name}")
        properties = schema.get("properties", {})
        for name, value in instance.items():
            if name in properties:
                validate_schema(value, properties[name], root_schema, f"{location}.{name}")
            elif schema.get("additionalProperties") is False:
                raise IngestError(f"Schema additional property at {location}.{name}")


def write_or_check(path: Path, content: bytes, check: bool) -> None:
    if check:
        fail_unless(path.is_file() and path.read_bytes() == content, f"Generated file differs: {path}")
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)


def generate(atlas_root: Path, helios_root: Path, output_dir: Path, check: bool = False) -> dict[str, Any]:
    lock = read_json(LOCK_PATH)
    atlas_lock, helios_lock = lock["sources"]
    for root, entry in ((atlas_root, atlas_lock), (helios_root, helios_lock)):
        fail_unless(root.is_dir(), f"Source checkout missing: {root}")
        fail_unless(git_head(root) == entry["commit"], f"Source revision differs from lock: {entry['repository']}")
        fail_unless(git_is_clean(root), f"Source checkout has tracked edits: {entry['repository']}")
    atlas, atlas_edges, atlas_broken = extract_atlas(atlas_root, atlas_lock["repository"], atlas_lock["commit"])
    helios, frontier, helios_broken = extract_helios(helios_root, helios_lock["repository"], helios_lock["commit"])
    broken = atlas_broken + helios_broken
    all_records = atlas + helios
    slugs = [item["slug"] for item in all_records]
    fail_unless(len(set(slugs)) == len(slugs), "Duplicate permanent slug")
    datasets = [dataset_profile(root, entry["repository"], entry["commit"], path)
                for root, entry, base in ((atlas_root, atlas_lock, "models/data"), (helios_root, helios_lock, "data"))
                for path in sorted((root / base).rglob("*.csv"))]
    assets = visual_assets(atlas_root, atlas_lock["repository"], atlas_lock["commit"]) + visual_assets(helios_root, helios_lock["repository"], helios_lock["commit"])
    nodes = [{"id": item["slug"], "kind": "investigation" if item in atlas else "mission", "label": item["title"], "evidence": item["evidence"]} for item in all_records]
    disciplines: dict[str, str] = {}
    membership: list[dict[str, str]] = []
    for item in all_records:
        domain = item["slug"].split("-", 1)[0]
        key = f"{domain}:{item['disciplineKey']}"
        disciplines[key] = item["discipline"]
        membership.append({"source": item["slug"], "target": key, "kind": "discipline-membership", "basis": "Source index grouping"})
    nodes.extend({"id": key, "kind": "discipline", "label": label, "evidence": "SOURCE"} for key, label in sorted(disciplines.items()))
    edges = atlas_edges + membership
    catalog = {
        "schemaVersion": 1,
        "generatedFrom": [{"key": e["key"], "repository": e["repository"].split("/")[-1], "fullName": e["repository"], "commit": e["commit"], "url": f"https://github.com/{e['repository']}/tree/{e['commit']}"} for e in lock["sources"]],
        "investigations": atlas,
        "missions": helios,
        "frontier": frontier,
        "datasets": datasets,
        "graph": {"nodes": nodes, "edges": edges},
        "integrity": {"investigations": len(atlas), "missions": len(helios), "frontier": len(frontier), "datasets": len(datasets), "visualAssets": len(assets), "brokenRelativeLinks": len(broken)},
    }
    # Asset manifest includes digest, provenance and rights for every source visual.
    asset_manifest = {"schemaVersion": 1, "generatedFrom": catalog["generatedFrom"], "assets": assets, "redistributionPolicy": "link-only-unverified"}
    search = [{"slug": item["slug"], "id": item["id"], "title": item["title"], "summary": item["summary"], "discipline": item["discipline"], "evidence": item["evidence"]} for item in all_records]
    report = {
        "sourceCommits": catalog["generatedFrom"],
        "counts": catalog["integrity"],
        "brokenLinks": broken,
        "rights": "No root redistribution license found in either source repository; source visuals and CSVs remain exact-commit links.",
        "graphEdgeKinds": dict(Counter(edge["kind"] for edge in edges)),
        "artifactSha256": {name: hashlib.sha256(stable_json(value)).hexdigest() for name, value in (("catalog.json", catalog), ("asset-manifest.json", asset_manifest), ("search-index.json", search))},
    }
    for filename, value in (("catalog.json", catalog), ("asset-manifest.json", asset_manifest), ("search-index.json", search), ("ingest-report.json", report)):
        schema_path = APP_ROOT / "schemas" / filename.replace(".json", ".schema.json")
        if schema_path.is_file():
            validate_schema(value, read_json(schema_path))
        write_or_check(output_dir / filename, stable_json(value), check)
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engineering", type=Path, default=APP_ROOT.parent / "sources" / "engineering")
    parser.add_argument("--cyber", type=Path, default=APP_ROOT.parent / "sources" / "CyberEngineering")
    parser.add_argument("--output-dir", type=Path, default=APP_ROOT / "src" / "data" / "generated")
    parser.add_argument("--check", action="store_true", help="Verify committed output is byte-for-byte reproducible")
    args = parser.parse_args()
    report = generate(args.engineering, args.cyber, args.output_dir, args.check)
    print(json.dumps(report["counts"], sort_keys=True))
    if report["brokenLinks"]:
        print(f"WARNING: {len(report['brokenLinks'])} broken relative Markdown links; inspect ingest-report.json")


if __name__ == "__main__":
    main()
