import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const root = new URL("../", import.meta.url);
const lock = JSON.parse(await readFile(new URL("package-lock.json", root), "utf8"));
const installed = [];
let optionalMissing = 0;
for (const packagePath of Object.keys(lock.packages)) {
  if (!packagePath.startsWith("node_modules/")) continue;
  try {
    const packageJson = JSON.parse(await readFile(new URL(`${packagePath}/package.json`, root), "utf8"));
    installed.push({ name: packageJson.name ?? packagePath, version: packageJson.version ?? "unknown", license: packageJson.license ?? "UNDECLARED" });
  } catch { optionalMissing++; }
}
const review = installed.filter((item) => /LGPL|MPL|CC-BY|UNDECLARED|Python-2\.0/.test(item.license));
const blocked = installed.filter((item) => /(^|\s|\()AGPL|(^|\s|\()GPL-[23]|SSPL/.test(item.license));
const counts = Object.fromEntries([...new Set(installed.map((item) => item.license))].sort().map((license) => [license, installed.filter((item) => item.license === license).length]));
const report = { schemaVersion: 1, installedPackages: installed.length, optionalPlatformPackagesAbsent: optionalMissing, counts, review, blocked };
await mkdir(new URL("reports/", root), { recursive: true });
await writeFile(new URL("reports/dependency-licenses.json", root), JSON.stringify(report, null, 2) + "\n");
console.log(`${installed.length} installed packages checked; ${review.length} notices/review candidates; ${blocked.length} restricted declarations.`);
if (blocked.length) process.exitCode = 1;
