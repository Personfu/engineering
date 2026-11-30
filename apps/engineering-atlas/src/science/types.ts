export const MODEL_IDS = ["orbit", "thermal", "drag", "control", "beam"] as const;

export type ModelId = (typeof MODEL_IDS)[number];

export interface ParameterDefinition {
  key: string;
  label: string;
  symbol: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

export interface ModelDefinition {
  id: ModelId;
  title: string;
  discipline: string;
  description: string;
  equation: string;
  equationSource: string;
  sourceLabel: string;
  assumptions: string[];
  uncertainty: string;
  parameters: readonly ParameterDefinition[];
  xLabel: string;
  yLabel: string;
  xUnit: string;
  yUnit: string;
}

export interface ModelCheck {
  label: string;
  actual: number;
  expected: number;
  tolerance: number;
  passed: boolean;
  unit: string;
}

export interface ModelSummary {
  label: string;
  value: number;
  unit: string;
}

export interface SimulationResult {
  modelId: ModelId;
  parameters: Record<string, number>;
  x: Float64Array;
  y: Float64Array;
  /** Analytic reference curve, where a numerical integration is displayed. */
  reference?: Float64Array;
  /** xyz triples in the same order as x; synthetic geometry only. */
  scene?: Float64Array;
  xLabel: string;
  yLabel: string;
  xUnit: string;
  yUnit: string;
  summary: ModelSummary[];
  checks: ModelCheck[];
  method: string;
  limitations: string[];
}

export interface SimulationRequest {
  type: "simulate";
  requestId: string;
  modelId: ModelId;
  parameters: Record<string, number>;
  samples?: number;
}

export interface SensitivityRequest {
  type: "sweep";
  requestId: string;
  modelId: ModelId;
  parameters: Record<string, number>;
  parameterKey: string;
  points?: number;
}

export interface SensitivityResult {
  modelId: ModelId;
  parameterKey: string;
  parameterLabel: string;
  parameterUnit: string;
  metricLabel: string;
  metricUnit: string;
  values: Float64Array;
  response: Float64Array;
}

export interface SimulationSuccess {
  type: "result";
  requestId: string;
  result: SimulationResult;
}

export interface SensitivitySuccess {
  type: "sweep-result";
  requestId: string;
  result: SensitivityResult;
}

export interface SimulationFailure {
  type: "error";
  requestId: string;
  message: string;
}

export type WorkerRequest = SimulationRequest | SensitivityRequest;
export type SimulationResponse = SimulationSuccess | SensitivitySuccess | SimulationFailure;
