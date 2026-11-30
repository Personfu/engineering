import { cp, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = [
  ["node_modules/pyodide/pyodide.js", "public/pyodide/pyodide.js"],
  ["node_modules/pyodide/pyodide.mjs", "public/pyodide/pyodide.mjs"],
  ["node_modules/pyodide/pyodide.asm.mjs", "public/pyodide/pyodide.asm.mjs"],
  ["node_modules/pyodide/pyodide.asm.wasm", "public/pyodide/pyodide.asm.wasm"],
  ["node_modules/pyodide/python_stdlib.zip", "public/pyodide/python_stdlib.zip"],
  ["node_modules/pyodide/pyodide-lock.json", "public/pyodide/pyodide-lock.json"],
  ["node_modules/three/examples/jsm/libs/draco/draco_decoder.js", "public/decoders/draco/draco_decoder.js"],
  ["node_modules/three/examples/jsm/libs/draco/draco_decoder.wasm", "public/decoders/draco/draco_decoder.wasm"],
  ["node_modules/three/examples/jsm/libs/draco/draco_wasm_wrapper.js", "public/decoders/draco/draco_wasm_wrapper.js"],
  ["node_modules/three/examples/jsm/libs/basis/basis_transcoder.js", "public/decoders/basis/basis_transcoder.js"],
  ["node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm", "public/decoders/basis/basis_transcoder.wasm"],
];

for (const [source, destination] of files) {
  await mkdir(dirname(join(root, destination)), { recursive: true });
  await cp(join(root, source), join(root, destination));
}
console.log(`Copied ${files.length} local model and Python runtime files.`);
