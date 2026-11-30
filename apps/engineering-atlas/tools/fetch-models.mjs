import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(await readFile(join(root, "src/data/wright-flyer-assets.json"), "utf8"));
const assets = [manifest.overview, ...manifest.components.flatMap((component) => [component.thumb, component.low])];

function sha256(bytes) { return createHash("sha256").update(bytes).digest("hex"); }

for (const asset of assets) {
  const destination = join(root, "public", asset.path.replace(/^\//, ""));
  let bytes;
  try { bytes = await readFile(destination); } catch { /* Fetch below. */ }
  if (!bytes || bytes.length !== asset.bytes || sha256(bytes) !== asset.sha256) {
    const response = await fetch(asset.sourceUrl, { signal: AbortSignal.timeout(90_000) });
    if (!response.ok) throw new Error(`Smithsonian asset download failed (${response.status}): ${asset.sourceUrl}`);
    bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length !== asset.bytes || sha256(bytes) !== asset.sha256 || bytes.toString("ascii", 0, 4) !== "glTF") {
      throw new Error(`Smithsonian asset integrity mismatch: ${asset.path}`);
    }
    await mkdir(dirname(destination), { recursive: true });
    const temporary = `${destination}.partial`;
    try { await writeFile(temporary, bytes); await rename(temporary, destination); }
    finally { await rm(temporary, { force: true }); }
  }
}
console.log(`Verified ${assets.length} Smithsonian CC0 GLB assets against pinned SHA-256 hashes.`);
