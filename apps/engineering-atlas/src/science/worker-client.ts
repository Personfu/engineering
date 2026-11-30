import type {
  ModelId,
  SensitivityRequest,
  SensitivityResult,
  SimulationRequest,
  SimulationResponse,
  SimulationResult,
} from "./types";

let nextRequestId = 0;

/** Each run owns a worker, so abort always interrupts the computation. */
export function runSimulation(
  modelId: ModelId,
  parameters: Record<string, number>,
  signal?: AbortSignal,
  samples = 512,
): Promise<SimulationResult> {
  if (signal?.aborted) return Promise.reject(new DOMException("Simulation cancelled", "AbortError"));
  if (typeof Worker === "undefined") return Promise.reject(new Error("Web Workers are unavailable"));
  const worker = new Worker(new URL("./model.worker.ts", import.meta.url), { type: "module" });
  const requestId = `science-${++nextRequestId}`;
  const request: SimulationRequest = { type: "simulate", requestId, modelId, parameters, samples };
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = () => {
      if (settled) return false;
      settled = true;
      signal?.removeEventListener("abort", abort);
      worker.terminate();
      return true;
    };
    const abort = () => {
      if (finish()) reject(new DOMException("Simulation cancelled", "AbortError"));
    };
    signal?.addEventListener("abort", abort, { once: true });
    worker.onerror = (event) => {
      if (finish()) reject(new Error(event.message || "Simulation worker failed"));
    };
    worker.onmessage = (event: MessageEvent<SimulationResponse>) => {
      const response = event.data;
      if (response.requestId !== requestId || !finish()) return;
      if (response.type === "result") resolve(response.result);
      else if (response.type === "error") reject(new Error(response.message));
      else reject(new Error("Unexpected worker response"));
    };
    worker.postMessage(request);
  });
}

export function runSensitivitySweep(
  modelId: ModelId,
  parameters: Record<string, number>,
  parameterKey: string,
  signal?: AbortSignal,
  points = 21,
): Promise<SensitivityResult> {
  if (signal?.aborted) return Promise.reject(new DOMException("Sweep cancelled", "AbortError"));
  if (typeof Worker === "undefined") return Promise.reject(new Error("Web Workers are unavailable"));
  const worker = new Worker(new URL("./model.worker.ts", import.meta.url), { type: "module" });
  const requestId = `sweep-${++nextRequestId}`;
  const request: SensitivityRequest = { type: "sweep", requestId, modelId, parameters, parameterKey, points };
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = () => {
      if (settled) return false;
      settled = true;
      signal?.removeEventListener("abort", abort);
      worker.terminate();
      return true;
    };
    const abort = () => {
      if (finish()) reject(new DOMException("Sweep cancelled", "AbortError"));
    };
    signal?.addEventListener("abort", abort, { once: true });
    worker.onerror = (event) => {
      if (finish()) reject(new Error(event.message || "Sweep worker failed"));
    };
    worker.onmessage = (event: MessageEvent<SimulationResponse>) => {
      const response = event.data;
      if (response.requestId !== requestId || !finish()) return;
      if (response.type === "sweep-result") resolve(response.result);
      else if (response.type === "error") reject(new Error(response.message));
      else reject(new Error("Unexpected worker response"));
    };
    worker.postMessage(request);
  });
}
