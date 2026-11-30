import { loadPyodide } from "/pyodide/pyodide.mjs";

// Fixed educational program. Requests can change only the four bounded numbers below.
const program = `import json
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

const limits = { R: [0.1, 10], C: [1, 100], T0: [-20, 150], Ta: [-20, 100] };
let runtime;
function validate(parameters) {
  if (!parameters || typeof parameters !== "object" || Object.keys(parameters).sort().join(",") !== "C,R,T0,Ta") throw new Error("Invalid thermal parameters");
  for (const [key, [min, max]] of Object.entries(limits)) {
    const value = parameters[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw new Error(`Parameter ${key} is outside the curated range`);
  }
}

self.onmessage = async ({ data }) => {
  if (data?.type !== "run") return;
  const { requestId, parameters } = data;
  try {
    validate(parameters);
    runtime ??= loadPyodide({ indexURL: "/pyodide/" });
    const pyodide = await runtime;
    pyodide.globals.set("input_json", JSON.stringify(parameters));
    await pyodide.runPythonAsync(program);
    const parsed = JSON.parse(pyodide.globals.get("output_json"));
    if (parsed.time.length !== 128 || parsed.temperature.length !== 128 || parsed.analytic.length !== 128) throw new Error("Unexpected Python sample count");
    const result = {
      time: new Float64Array(parsed.time), temperature: new Float64Array(parsed.temperature), analytic: new Float64Array(parsed.analytic),
      tau: parsed.tau, maxError: parsed.max_error,
    };
    self.postMessage({ type: "result", requestId, result }, [result.time.buffer, result.temperature.buffer, result.analytic.buffer]);
  } catch (cause) {
    self.postMessage({ type: "error", requestId, message: cause instanceof Error ? cause.message : "Python experiment failed" });
  }
};
