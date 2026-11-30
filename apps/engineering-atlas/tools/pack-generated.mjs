import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const directory = join(dirname(fileURLToPath(import.meta.url)), "../src/data/generated");
const manifest = { schemaVersion: 1, files: {} };
for (const filename of (await readdir(directory)).filter((file) => file.endsWith(".json") && file !== "packed-manifest.json")) {
  const bytes = await readFile(join(directory, filename));
  const compressed = gzipSync(bytes, { level: 9, mtime: 0 });
  await writeFile(join(directory, `${filename}.gz.b64`), compressed.toString("base64") + "\n");
  manifest.files[filename] = { sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length };
}
await writeFile(join(directory, "packed-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`Packed ${Object.keys(manifest.files).length} generated JSON files for source control.`);
