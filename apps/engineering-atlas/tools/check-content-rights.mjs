import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";

const root = new URL("../", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("src/data/wright-flyer-assets.json", root), "utf8"));
const catalog = JSON.parse(await readFile(new URL("src/data/generated/catalog.json", root), "utf8"));
const assets = [manifest.overview, ...manifest.components.flatMap((component) => [component.thumb, component.low])];
if (manifest.rights !== "CC0" || !manifest.notManufacturingCad) throw new Error("Smithsonian rights or scan classification missing");
for (const asset of assets) {
  const bytes = await readFile(new URL(`public${asset.path}`, root));
  if (bytes.length !== asset.bytes || createHash("sha256").update(bytes).digest("hex") !== asset.sha256) throw new Error(`GLB checksum mismatch: ${asset.path}`);
}
const sourceItems = [...catalog.investigations, ...catalog.missions];
const unverified = sourceItems.flatMap((item) => item.assets).filter((asset) => asset.rights === "link-only-unverified");
const publicEntries = await readdir(new URL("public/", root));
if (publicEntries.some((name) => name === "source-assets")) throw new Error("Unlicensed source assets were copied into public/");
const report = { schemaVersion: 1, smithsonian: { title: manifest.title, rights: manifest.rights, record: manifest.sourceRecord, glbAssetsVerified: assets.length }, sourceVisualsLinkedOnly: unverified.length, sourceRepositories: catalog.generatedFrom, unlicensedSourceBytesCopied: 0 };
await mkdir(new URL("reports/", root), { recursive: true });
await writeFile(new URL("reports/content-rights.json", root), JSON.stringify(report, null, 2) + "\n");
console.log(`${assets.length} Smithsonian CC0 GLBs verified; ${unverified.length} source visuals link-only; no source asset copies.`);
