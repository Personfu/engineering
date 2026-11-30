import { simulateModel } from "./solvers";
import { sensitivitySweep } from "./sensitivity";
import type { SimulationResponse, WorkerRequest } from "./types";

interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: SimulationResponse, transfer?: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (event) => {
  const request = event.data;
  try {
    if (request.type === "sweep") {
      const result = sensitivitySweep(request.modelId, request.parameters, request.parameterKey, request.points);
      scope.postMessage({ type: "sweep-result", requestId: request.requestId, result }, [result.values.buffer, result.response.buffer]);
      return;
    }
    const result = simulateModel(request.modelId, request.parameters, request.samples);
    const transfer: Transferable[] = [result.x.buffer, result.y.buffer];
    if (result.reference) transfer.push(result.reference.buffer);
    if (result.scene) transfer.push(result.scene.buffer);
    scope.postMessage({ type: "result", requestId: request.requestId, result }, transfer);
  } catch (error) {
    scope.postMessage({
      type: "error",
      requestId: request.requestId,
      message: error instanceof Error ? error.message : "Unknown simulation error",
    });
  }
};
