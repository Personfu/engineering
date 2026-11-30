import { describe, expect, it } from "vitest";
import { loadPyodide } from "pyodide";
import { defaultParameters, simulateModel, THERMAL_PYTHON_SOURCE } from "../../src/science";

describe("fixed Pyodide educational experiment", () => {
  it("matches the typed thermal RC solver without accepting visitor code", async () => {
    const pyodide = await loadPyodide();
    const parameters = defaultParameters("thermal");
    pyodide.globals.set("input_json", JSON.stringify(parameters));
    await pyodide.runPythonAsync(THERMAL_PYTHON_SOURCE);
    const raw = pyodide.globals.get("output_json") as string;
    const result = JSON.parse(raw) as {
      time: number[];
      temperature: number[];
      analytic: number[];
      tau: number;
      max_error: number;
    };
    const typed = simulateModel("thermal", parameters, 128);
    expect(result.time).toHaveLength(128);
    expect(result.tau).toBe(parameters.R * parameters.C);
    expect(result.temperature[127]).toBeCloseTo(typed.y[127], 10);
    expect(result.analytic[127]).toBeCloseTo(typed.reference![127], 10);
    expect(result.max_error).toBeGreaterThan(0);
  }, 20_000);
});
