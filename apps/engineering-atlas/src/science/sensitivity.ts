import { MODEL_DEFINITIONS } from "./catalog";
import { simulateModel } from "./solvers";
import type { ModelId, SensitivityResult, SimulationResult } from "./types";

function selectedMetric(id: ModelId, parameterKey: string, result: SimulationResult): { label: string; unit: string; value: number } {
  const summary = result.summary;
  let index = 0;
  if (id === "orbit" && parameterKey === "e") index = 1;
  if (id === "thermal" && (parameterKey === "T0" || parameterKey === "Ta")) index = 1;
  if (id === "control" && parameterKey !== "tau") index = 1;
  const item = summary[index];
  if (!item) throw new Error("Model metric unavailable");
  return item;
}

/** Sweeps one input over a bounded local range, producing a dimensioned response. */
export function sensitivitySweep(
  id: ModelId,
  parameters: Record<string, number>,
  parameterKey: string,
  points = 21,
): SensitivityResult {
  if (!Number.isInteger(points) || points < 3 || points > 101) throw new RangeError("Sweep points must be 3–101");
  const definition = MODEL_DEFINITIONS[id].parameters.find((item) => item.key === parameterKey);
  if (!definition) throw new RangeError(`Unknown sweep parameter ${parameterKey}`);
  // Validate all baseline values before deriving the local range.
  simulateModel(id, parameters, 64);
  const center = parameters[parameterKey];
  const span = definition.max - definition.min;
  const lower = Math.max(definition.min, center - span * 0.15);
  const upper = Math.min(definition.max, center + span * 0.15);
  const values = new Float64Array(points);
  const response = new Float64Array(points);
  let metricLabel = "";
  let metricUnit = "";
  for (let index = 0; index < points; index += 1) {
    const value = lower + (upper - lower) * index / (points - 1);
    const metric = selectedMetric(id, parameterKey, simulateModel(id, { ...parameters, [parameterKey]: value }, 128));
    values[index] = value;
    response[index] = metric.value;
    metricLabel = metric.label;
    metricUnit = metric.unit;
  }
  return {
    modelId: id,
    parameterKey,
    parameterLabel: definition.label,
    parameterUnit: definition.unit,
    metricLabel,
    metricUnit,
    values,
    response,
  };
}
