import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const directory = join(dirname(fileURLToPath(import.meta.url)), "../src/data/generated");
const manifest = JSON.parse(await readFile(join(directory, "packed-manifest.json"), "utf8"));
for (const [filename, expected] of Object.entries(manifest.files)) {
  let bytes;
  try { bytes = await readFile(join(directory, filename)); } catch { /* Restore below. */ }
  const valid = bytes && bytes.length === expected.bytes && createHash("sha256").update(bytes).digest("hex") === expected.sha256;
  if (!valid) {
    const packed = await readFile(join(directory, `${filename}.gz.b64`), "utf8");
    bytes = gunzipSync(Buffer.from(packed.trim(), "base64"));
    if (bytes.length !== expected.bytes || createHash("sha256").update(bytes).digest("hex") !== expected.sha256) throw new Error(`Generated manifest integrity mismatch: ${filename}`);
    await writeFile(join(directory, filename), bytes);
  }
}
console.log(`Verified ${Object.keys(manifest.files).length} generated catalog files.`);
