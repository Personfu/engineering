import { describe, expect, it } from "vitest";
import {
  MODEL_IDS,
  defaultParameters,
  resultToCsv,
  simulateModel,
  simulationHash,
  simulationManifest,
  sensitivitySweep,
} from "../../src/science";

describe("curated scientific models", () => {
  it.each(MODEL_IDS)("%s produces finite, checked samples", (id) => {
    const result = simulateModel(id, defaultParameters(id));
    expect(result.x).toHaveLength(512);
    expect(result.y).toHaveLength(512);
    expect(result.checks.length).toBeGreaterThan(0);
    expect(result.checks.every((item) => item.passed)).toBe(true);
    expect([...result.x, ...result.y].every(Number.isFinite)).toBe(true);
    expect(result.x[0]).toBe(0);
  });

  it("converges toward the Kepler reference as the Verlet step shrinks", () => {
    const parameters = { a: 1.5, e: 0.55 };
    const errors = [128, 256, 512].map((samples) => {
      const result = simulateModel("orbit", parameters, samples);
      expect(result.reference).toBeDefined();
      const reference = result.reference!;
      return Math.max(...result.y.map((radius, index) => Math.abs(radius - reference[index])));
    });
    expect(errors[1]).toBeLessThan(errors[0] * 0.4);
    expect(errors[2]).toBeLessThan(errors[1] * 0.4);
  });

  it.each(["thermal", "control"] as const)("%s Euler error decreases with step size", (id) => {
    const parameters = defaultParameters(id);
    const errors = [64, 128, 256].map((samples) => {
      const result = simulateModel(id, parameters, samples);
      return Math.abs(result.y.at(-1)! - result.reference!.at(-1)!);
    });
    expect(errors[1]).toBeLessThan(errors[0]);
    expect(errors[2]).toBeLessThan(errors[1]);
  });

  it("obeys the quadratic drag relation", () => {
    const parameters = defaultParameters("drag");
    const result = simulateModel("drag", parameters, 101);
    expect(result.y[100] / result.y[50]).toBeCloseTo(4, 12);
    expect(result.y[0]).toBe(0);
  });

  it("matches the beam center-deflection formula and zero support displacement", () => {
    const parameters = defaultParameters("beam");
    const result = simulateModel("beam", parameters, 101);
    const expectedMillimeters = parameters.P * parameters.L ** 3 / (48 * parameters.E * 1e9 * parameters.I * 1e-8) * 1000;
    expect(result.y[50]).toBeCloseTo(expectedMillimeters, 12);
    expect(result.y[0]).toBe(0);
    expect(result.y[100]).toBe(0);
    expect(result.y[25]).toBeCloseTo(result.y[75], 12);
  });

  it("flags beam inputs outside the small-deflection regime", () => {
    const result = simulateModel("beam", { L: 5, P: 10000, E: 1, I: 10 });
    const validity = result.checks.find((item) => item.label.startsWith("Small-deflection assumption"));
    expect(validity?.passed).toBe(false);
  });

  it("rejects invalid inputs and unbounded sample requests", () => {
    expect(() => simulateModel("orbit", { a: -1, e: 0.2 })).toThrow(RangeError);
    expect(() => simulateModel("drag", { ...defaultParameters("drag"), unexpected: 1 })).toThrow(RangeError);
    expect(() => simulateModel("thermal", defaultParameters("thermal"), 50000)).toThrow(RangeError);
  });

  it("runs a bounded sensitivity sweep with a dimensioned metric", () => {
    const sweep = sensitivitySweep("drag", defaultParameters("drag"), "vMax", 11);
    expect(sweep.values).toHaveLength(11);
    expect(sweep.metricUnit).toBe("N");
    expect(sweep.response[10]).toBeGreaterThan(sweep.response[0]);
    expect(() => sensitivitySweep("beam", defaultParameters("beam"), "not-a-parameter")).toThrow(RangeError);
  });

  it("exports reproducible CSV and a stable parameter manifest hash", async () => {
    const result = simulateModel("thermal", defaultParameters("thermal"), 64);
    const csv = resultToCsv(result);
    expect(csv.trim().split("\n")).toHaveLength(65);
    expect(csv.split("\n")[0]).toContain("Analytic reference");
    expect(simulationManifest(result)).toContain('"schemaVersion":1');
    expect(await simulationHash(result)).toMatch(/^[a-f0-9]{64}$/);
    expect(await simulationHash(result)).toBe(await simulationHash(result));
  });
});
