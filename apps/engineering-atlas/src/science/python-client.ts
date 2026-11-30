import type { PythonThermalRequest, PythonThermalResponse, PythonThermalResult } from "./python-program";

let nextPythonRequestId = 0;

/** Lazy on-demand Pyodide execution in an isolated worker; abort terminates it. */
export function runThermalPython(parameters: Record<string, number>, signal?: AbortSignal): Promise<PythonThermalResult> {
  if (signal?.aborted) return Promise.reject(new DOMException("Experiment cancelled", "AbortError"));
  if (typeof Worker === "undefined") return Promise.reject(new Error("Web Workers are unavailable"));
  const worker = new Worker("/workers/thermal-python.mjs", { type: "module" });
  const requestId = `python-${++nextPythonRequestId}`;
  const request: PythonThermalRequest = { type: "run", requestId, parameters };
  return new Promise((resolve, reject) => {
    let finished = false;
    const close = () => {
      if (finished) return false;
      finished = true;
      signal?.removeEventListener("abort", abort);
      worker.terminate();
      return true;
    };
    const abort = () => {
      if (close()) reject(new DOMException("Experiment cancelled", "AbortError"));
    };
    signal?.addEventListener("abort", abort, { once: true });
    worker.onerror = (event) => {
      if (close()) reject(new Error(event.message || "Python worker failed"));
    };
    worker.onmessage = (event: MessageEvent<PythonThermalResponse>) => {
      const response = event.data;
      if (response.requestId !== requestId || !close()) return;
      if (response.type === "result") resolve(response.result);
      else reject(new Error(response.message));
    };
    worker.postMessage(request);
  });
}
