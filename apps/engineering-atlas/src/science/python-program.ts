/** Fixed, inspectable classroom experiment. Visitor input is numerical JSON only. */
export const THERMAL_PYTHON_SOURCE = `import json
import math

p = json.loads(input_json)
R, C = p["R"], p["C"]
T0, Ta = p["T0"], p["Ta"]
tau = R * C
samples = 128
dt = 5 * tau / (samples - 1)
time = []
temperature = []
analytic = []
T = T0
for i in range(samples):
    t = i * dt
    time.append(t)
    temperature.append(T)
    analytic.append(Ta + (T0 - Ta) * math.exp(-t / tau))
    T += dt * (Ta - T) / tau

output_json = json.dumps({
    "time": time,
    "temperature": temperature,
    "analytic": analytic,
    "tau": tau,
    "max_error": max(abs(a - b) for a, b in zip(temperature, analytic)),
})`;

export interface PythonThermalResult {
  time: Float64Array;
  temperature: Float64Array;
  analytic: Float64Array;
  tau: number;
  maxError: number;
}

export interface PythonThermalRequest {
  type: "run";
  requestId: string;
  parameters: Record<string, number>;
}

export type PythonThermalResponse =
  | { type: "result"; requestId: string; result: PythonThermalResult }
  | { type: "error"; requestId: string; message: string };
