import { MODEL_DEFINITIONS } from "./catalog";
import type { ModelCheck, ModelId, SimulationResult } from "./types";

const MIN_SAMPLES = 64;
const MAX_SAMPLES = 4096;

function readParameters(id: ModelId, values: Record<string, number>): Record<string, number> {
  const definitions = MODEL_DEFINITIONS[id].parameters;
  const allowed = new Set(definitions.map((parameter) => parameter.key));
  for (const key of Object.keys(values)) {
    if (!allowed.has(key)) throw new RangeError(`Unknown parameter ${key} for ${id}`);
  }
  const parsed: Record<string, number> = {};
  for (const parameter of definitions) {
    const value = values[parameter.key];
    if (!Number.isFinite(value) || value < parameter.min || value > parameter.max) {
      throw new RangeError(`${parameter.label} must be between ${parameter.min} and ${parameter.max} ${parameter.unit}`.trim());
    }
    parsed[parameter.key] = value;
  }
  return parsed;
}

function check(label: string, actual: number, expected: number, tolerance: number, unit = ""): ModelCheck {
  return { label, actual, expected, tolerance, passed: Math.abs(actual - expected) <= tolerance, unit };
}

function base(id: ModelId, parameters: Record<string, number>, x: Float64Array, y: Float64Array): SimulationResult {
  const definition = MODEL_DEFINITIONS[id];
  return {
    modelId: id, parameters, x, y,
    xLabel: definition.xLabel, yLabel: definition.yLabel,
    xUnit: definition.xUnit, yUnit: definition.yUnit,
    summary: [], checks: [], method: "", limitations: [...definition.assumptions],
  };
}

function acceleration(x: number, y: number): [number, number] {
  const radiusSquared = x * x + y * y;
  const factor = -1 / (radiusSquared * Math.sqrt(radiusSquared));
  return [factor * x, factor * y];
}

function keplerRadius(a: number, e: number, meanAnomaly: number): number {
  let eccentricAnomaly = meanAnomaly + e * Math.sin(meanAnomaly);
  for (let iteration = 0; iteration < 12; iteration += 1) {
    const update = (eccentricAnomaly - e * Math.sin(eccentricAnomaly) - meanAnomaly) / (1 - e * Math.cos(eccentricAnomaly));
    eccentricAnomaly -= update;
    if (Math.abs(update) < 1e-14) break;
  }
  return a * (1 - e * Math.cos(eccentricAnomaly));
}

function orbit(parameters: Record<string, number>, samples: number): SimulationResult {
  const a = parameters.a;
  const e = parameters.e;
  const period = 2 * Math.PI * Math.sqrt(a ** 3);
  const dt = period / (samples - 1);
  const x = new Float64Array(samples);
  const y = new Float64Array(samples);
  const reference = new Float64Array(samples);
  const scene = new Float64Array(samples * 3);
  let px = a * (1 - e);
  let py = 0;
  let vx = 0;
  let vy = Math.sqrt((1 + e) / (a * (1 - e)));
  const initialEnergy = 0.5 * (vx * vx + vy * vy) - 1 / px;
  let maxRelativeEnergyDrift = 0;
  for (let index = 0; index < samples; index += 1) {
    const time = index * dt;
    const radius = Math.hypot(px, py);
    x[index] = time;
    y[index] = radius;
    reference[index] = keplerRadius(a, e, 2 * Math.PI * index / (samples - 1));
    scene[index * 3] = px;
    scene[index * 3 + 1] = py;
    scene[index * 3 + 2] = 0;
    const energy = 0.5 * (vx * vx + vy * vy) - 1 / radius;
    maxRelativeEnergyDrift = Math.max(maxRelativeEnergyDrift, Math.abs((energy - initialEnergy) / initialEnergy));
    if (index === samples - 1) break;
    const [ax, ay] = acceleration(px, py);
    const nextX = px + vx * dt + 0.5 * ax * dt * dt;
    const nextY = py + vy * dt + 0.5 * ay * dt * dt;
    const [nextAx, nextAy] = acceleration(nextX, nextY);
    vx += 0.5 * (ax + nextAx) * dt;
    vy += 0.5 * (ay + nextAy) * dt;
    px = nextX;
    py = nextY;
  }
  const result = base("orbit", parameters, x, y);
  result.reference = reference;
  result.scene = scene;
  result.method = `Velocity Verlet, ${samples - 1} fixed steps; analytic Kepler reference`;
  result.summary = [
    { label: "Orbital period", value: period, unit: "time units" },
    { label: "Periapsis radius", value: a * (1 - e), unit: "orbital units" },
    { label: "Apoapsis radius", value: a * (1 + e), unit: "orbital units" },
    { label: "Maximum relative energy drift", value: maxRelativeEnergyDrift, unit: "fraction" },
  ];
  result.checks = [
    check("Energy conservation", maxRelativeEnergyDrift, 0, 0.02, "fraction"),
    check("One-period radial closure", y[samples - 1], a * (1 - e), 0.03 * a, "orbital units"),
  ];
  return result;
}

function thermal(parameters: Record<string, number>, samples: number): SimulationResult {
  const { R, C, T0, Ta } = parameters;
  const tau = R * C;
  const duration = 5 * tau;
  const dt = duration / (samples - 1);
  const x = new Float64Array(samples);
  const y = new Float64Array(samples);
  const reference = new Float64Array(samples);
  let temperature = T0;
  for (let index = 0; index < samples; index += 1) {
    const time = index * dt;
    x[index] = time;
    y[index] = temperature;
    reference[index] = Ta + (T0 - Ta) * Math.exp(-time / tau);
    temperature += dt * (Ta - temperature) / tau;
  }
  const result = base("thermal", parameters, x, y);
  result.reference = reference;
  result.method = `Forward Euler, ${samples - 1} fixed steps; analytic exponential reference`;
  result.summary = [
    { label: "Thermal time constant", value: tau, unit: "s" },
    { label: "Temperature at 5τ", value: y[samples - 1], unit: "°C" },
    { label: "Analytic temperature at 5τ", value: reference[samples - 1], unit: "°C" },
  ];
  result.checks = [
    check("Euler versus analytic at 5τ", y[samples - 1], reference[samples - 1], Math.max(0.05, 0.01 * Math.abs(T0 - Ta)), "°C"),
    check("Initial condition", y[0], T0, 1e-12, "°C"),
  ];
  return result;
}

function drag(parameters: Record<string, number>, samples: number): SimulationResult {
  const { rho, Cd, A, vMax } = parameters;
  const x = new Float64Array(samples);
  const y = new Float64Array(samples);
  for (let index = 0; index < samples; index += 1) {
    const speed = vMax * index / (samples - 1);
    x[index] = speed;
    y[index] = 0.5 * rho * Cd * A * speed * speed;
  }
  const result = base("drag", parameters, x, y);
  result.method = "Direct evaluation of the quadratic drag equation";
  result.summary = [
    { label: "Drag at maximum speed", value: y[samples - 1], unit: "N" },
    { label: "Dynamic pressure at maximum speed", value: 0.5 * rho * vMax ** 2, unit: "Pa" },
    { label: "Speed doubling factor", value: 4, unit: "× force" },
  ];
  const halfSpeedDrag = 0.5 * rho * Cd * A * (vMax / 2) ** 2;
  result.checks = [
    check("Zero-speed drag", y[0], 0, 1e-12, "N"),
    check("Quadratic speed scaling", y[samples - 1], 4 * halfSpeedDrag, 1e-9 * Math.max(1, y[samples - 1]), "N"),
  ];
  return result;
}

function control(parameters: Record<string, number>, samples: number): SimulationResult {
  const { tau, K, Kp, setpoint } = parameters;
  const loopGain = K * Kp;
  const closedLoopTau = tau / (1 + loopGain);
  const steadyState = loopGain * setpoint / (1 + loopGain);
  const duration = 6 * closedLoopTau;
  const dt = duration / (samples - 1);
  const x = new Float64Array(samples);
  const y = new Float64Array(samples);
  const reference = new Float64Array(samples);
  let output = 0;
  for (let index = 0; index < samples; index += 1) {
    const time = index * dt;
    x[index] = time;
    y[index] = output;
    reference[index] = steadyState * (1 - Math.exp(-time / closedLoopTau));
    output += dt * (loopGain * setpoint - (1 + loopGain) * output) / tau;
  }
  const result = base("control", parameters, x, y);
  result.reference = reference;
  result.method = `Forward Euler, ${samples - 1} fixed steps; analytic first-order reference`;
  result.summary = [
    { label: "Closed-loop time constant", value: closedLoopTau, unit: "s" },
    { label: "Steady-state output", value: steadyState, unit: "normalized" },
    { label: "Steady-state error", value: setpoint - steadyState, unit: "normalized" },
  ];
  result.checks = [
    check("Euler versus analytic at 6τ", y[samples - 1], reference[samples - 1], 0.01 * Math.max(1, steadyState), "normalized"),
    check("Zero initial output", y[0], 0, 1e-12, "normalized"),
  ];
  return result;
}

function beam(parameters: Record<string, number>, samples: number): SimulationResult {
  const { L, P } = parameters;
  const elasticModulus = parameters.E * 1e9;
  const secondMoment = parameters.I * 1e-8;
  const x = new Float64Array(samples);
  const y = new Float64Array(samples);
  const scene = new Float64Array(samples * 3);
  const maximumDeflectionMeters = P * L ** 3 / (48 * elasticModulus * secondMoment);
  for (let index = 0; index < samples; index += 1) {
    const position = L * index / (samples - 1);
    const symmetricPosition = Math.min(position, L - position);
    const deflectionMeters = P * symmetricPosition * (3 * L * L - 4 * symmetricPosition ** 2) / (48 * elasticModulus * secondMoment);
    x[index] = position;
    y[index] = deflectionMeters * 1000;
    scene[index * 3] = position;
    scene[index * 3 + 1] = -deflectionMeters;
    scene[index * 3 + 2] = 0;
  }
  const result = base("beam", parameters, x, y);
  result.scene = scene;
  result.method = "Closed-form Euler–Bernoulli elastic curve; plotted at true scale";
  result.summary = [
    { label: "Maximum center deflection", value: maximumDeflectionMeters * 1000, unit: "mm" },
    { label: "Maximum bending moment", value: P * L / 4, unit: "N·m" },
    { label: "Reaction at each support", value: P / 2, unit: "N" },
  ];
  const interpolatedMidpoint = P * (L / 2) * (3 * L * L - 4 * (L / 2) ** 2) / (48 * elasticModulus * secondMoment);
  result.checks = [
    check("Both supports have zero deflection", Math.max(Math.abs(y[0]), Math.abs(y[samples - 1])), 0, 1e-9, "mm"),
    check("Midspan equals textbook maximum", interpolatedMidpoint, maximumDeflectionMeters, 1e-12, "m"),
    check("Small-deflection assumption (δ/L ≤ 5%)", maximumDeflectionMeters / L, 0, 0.05, "span fraction"),
  ];
  return result;
}

export function simulateModel(id: ModelId, values: Record<string, number>, samples = 512): SimulationResult {
  if (!Number.isInteger(samples) || samples < MIN_SAMPLES || samples > MAX_SAMPLES) {
    throw new RangeError(`Sample count must be an integer from ${MIN_SAMPLES} to ${MAX_SAMPLES}`);
  }
  const parameters = readParameters(id, values);
  switch (id) {
    case "orbit": return orbit(parameters, samples);
    case "thermal": return thermal(parameters, samples);
    case "drag": return drag(parameters, samples);
    case "control": return control(parameters, samples);
    case "beam": return beam(parameters, samples);
  }
}
