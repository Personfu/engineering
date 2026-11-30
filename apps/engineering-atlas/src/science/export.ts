import type { ModelId, SimulationResult } from "./types";

function csvCell(value: string | number): string {
  const content = String(value);
  return /[",\r\n]/.test(content) ? `"${content.replaceAll('"', '""')}"` : content;
}

export function resultToCsv(result: SimulationResult): string {
  const header = [
    `${result.xLabel} (${result.xUnit})`,
    `${result.yLabel} (${result.yUnit})`,
    ...(result.reference ? [`Analytic reference (${result.yUnit})`] : []),
  ];
  const rows = [header.map(csvCell).join(",")];
  for (let index = 0; index < result.x.length; index += 1) {
    rows.push([result.x[index], result.y[index], ...(result.reference ? [result.reference[index]] : [])].map(csvCell).join(","));
  }
  return `${rows.join("\n")}\n`;
}

/** Canonical UTF-8 JSON with sorted parameter keys for portable result identification. */
export function simulationManifest(result: SimulationResult): string {
  const parameters = Object.fromEntries(Object.entries(result.parameters).sort(([a], [b]) => a.localeCompare(b)));
  return JSON.stringify({ schemaVersion: 1, modelId: result.modelId as ModelId, parameters, samples: result.x.length, method: result.method });
}

export async function simulationHash(result: SimulationResult): Promise<string> {
  const encoded = new TextEncoder().encode(simulationManifest(result));
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
