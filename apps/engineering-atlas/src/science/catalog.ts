import type { ModelDefinition, ModelId } from "./types";

/** Source references establish the displayed equations; these are curated synthetic examples. */
export const MODEL_DEFINITIONS: Record<ModelId, ModelDefinition> = {
  orbit: {
    id: "orbit",
    title: "Two-body orbit",
    discipline: "Astrodynamics",
    description: "A test particle orbiting a fixed central mass in normalized units.",
    equation: String.raw`\ddot{\mathbf r}=-\mu\frac{\mathbf r}{\lVert\mathbf r\rVert^3},\qquad T=2\pi\sqrt{a^3/\mu}`,
    equationSource: "https://spsweb.fltops.jpl.nasa.gov/portaldataops/mpg/MPG_Docs/MPG%20Book/Release/Chapter7-OrbitalMechanics.pdf",
    sourceLabel: "JPL, Fundamentals of Orbital Mechanics, chapter 7",
    assumptions: ["Newtonian point masses", "Fixed central body", "No drag, thrust, oblateness, or third-body forces", "Normalized orbital units; μ = 1"],
    uncertainty: "The numerical integration has discretization error; no observation data or physical measurement uncertainty is represented.",
    parameters: [
      { key: "a", label: "Semi-major axis", symbol: "a", unit: "orbital units", min: 0.5, max: 3, step: 0.05, defaultValue: 1 },
      { key: "e", label: "Eccentricity", symbol: "e", unit: "", min: 0, max: 0.7, step: 0.01, defaultValue: 0.3 },
    ],
    xLabel: "Time", yLabel: "Radius", xUnit: "time units", yUnit: "orbital units",
  },
  thermal: {
    id: "thermal",
    title: "Thermal RC response",
    discipline: "Thermal systems",
    description: "A lumped body relaxing toward a constant ambient temperature.",
    equation: String.raw`C\frac{dT}{dt}=\frac{T_a-T}{R},\qquad T(t)=T_a+(T_0-T_a)e^{-t/(RC)}`,
    equationSource: "https://web.mit.edu/16.unified/www/SPRING/propulsion/notes/node129.html",
    sourceLabel: "MIT Unified Engineering, transient heat transfer",
    assumptions: ["Uniform temperature within the body", "Constant thermal resistance and capacitance", "Constant ambient temperature", "No radiation or phase change"],
    uncertainty: "R and C are illustrative inputs; no measured material properties or uncertainty intervals are supplied.",
    parameters: [
      { key: "R", label: "Thermal resistance", symbol: "R", unit: "K/W", min: 0.1, max: 10, step: 0.1, defaultValue: 2 },
      { key: "C", label: "Thermal capacitance", symbol: "C", unit: "J/K", min: 1, max: 100, step: 1, defaultValue: 10 },
      { key: "T0", label: "Initial temperature", symbol: "T₀", unit: "°C", min: -20, max: 150, step: 1, defaultValue: 80 },
      { key: "Ta", label: "Ambient temperature", symbol: "Tₐ", unit: "°C", min: -20, max: 100, step: 1, defaultValue: 20 },
    ],
    xLabel: "Time", yLabel: "Temperature", xUnit: "s", yUnit: "°C",
  },
  drag: {
    id: "drag",
    title: "Drag versus speed",
    discipline: "Fluid mechanics",
    description: "Quadratic drag for a fixed coefficient, area, and fluid density.",
    equation: String.raw`D=\tfrac12\rho C_D A v^2`,
    equationSource: "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/",
    sourceLabel: "NASA Glenn Research Center, Drag Equation",
    assumptions: ["Constant density, projected area, and drag coefficient", "Steady flow", "No compressibility or Reynolds-number correction"],
    uncertainty: "The chosen drag coefficient is illustrative; real coefficients depend on geometry and flow regime.",
    parameters: [
      { key: "rho", label: "Fluid density", symbol: "ρ", unit: "kg/m³", min: 0.1, max: 10, step: 0.1, defaultValue: 1.225 },
      { key: "Cd", label: "Drag coefficient", symbol: "Cᴅ", unit: "", min: 0.05, max: 2, step: 0.01, defaultValue: 0.47 },
      { key: "A", label: "Reference area", symbol: "A", unit: "m²", min: 0.01, max: 5, step: 0.01, defaultValue: 0.5 },
      { key: "vMax", label: "Maximum speed", symbol: "vₘₐₓ", unit: "m/s", min: 5, max: 150, step: 1, defaultValue: 60 },
    ],
    xLabel: "Speed", yLabel: "Drag force", xUnit: "m/s", yUnit: "N",
  },
  control: {
    id: "control",
    title: "Feedback step response",
    discipline: "Control systems",
    description: "A first-order plant with unity negative feedback and proportional control.",
    equation: String.raw`\tau\dot y+y=K K_p(r-y),\qquad y_\infty=\frac{K K_p}{1+K K_p}r`,
    equationSource: "https://introcontrol.mit.edu/spring23/labs/lab05",
    sourceLabel: "MIT Introduction to Control, closed-loop step response",
    assumptions: ["Linear first-order plant", "Proportional controller and unity negative feedback", "No saturation, delay, noise, or disturbance", "Zero initial output"],
    uncertainty: "Plant gain and time constant are synthetic; robustness to unmodeled dynamics is not assessed.",
    parameters: [
      { key: "tau", label: "Plant time constant", symbol: "τ", unit: "s", min: 0.2, max: 10, step: 0.1, defaultValue: 2 },
      { key: "K", label: "Plant gain", symbol: "K", unit: "", min: 0.1, max: 5, step: 0.1, defaultValue: 1 },
      { key: "Kp", label: "Controller gain", symbol: "Kₚ", unit: "", min: 0.1, max: 10, step: 0.1, defaultValue: 2 },
      { key: "setpoint", label: "Step setpoint", symbol: "r", unit: "", min: 0.1, max: 5, step: 0.1, defaultValue: 1 },
    ],
    xLabel: "Time", yLabel: "Output", xUnit: "s", yUnit: "normalized",
  },
  beam: {
    id: "beam",
    title: "Simply supported beam",
    discipline: "Solid mechanics",
    description: "Elastic deflection of an ideal prismatic beam with a centered point load.",
    equation: String.raw`\delta_{\max}=\frac{PL^3}{48EI},\qquad M_{\max}=\frac{PL}{4}`,
    equationSource: "https://engineering.purdue.edu/~aprakas/CE474/CE474-Ch1-IntroReview.pdf",
    sourceLabel: "Purdue Engineering, beam deflection example",
    assumptions: ["Euler–Bernoulli small-deflection theory", "Prismatic beam with constant E and I", "Ideal pin and roller supports", "Static centered point load; no strength or buckling check"],
    uncertainty: "Inputs are synthetic dimensions and stiffness; material variability, support compliance, and load uncertainty are excluded.",
    parameters: [
      { key: "L", label: "Span", symbol: "L", unit: "m", min: 0.5, max: 5, step: 0.1, defaultValue: 2 },
      { key: "P", label: "Centered load", symbol: "P", unit: "N", min: 100, max: 10000, step: 100, defaultValue: 1000 },
      { key: "E", label: "Elastic modulus", symbol: "E", unit: "GPa", min: 1, max: 250, step: 1, defaultValue: 200 },
      { key: "I", label: "Second moment of area", symbol: "I", unit: "cm⁴", min: 10, max: 5000, step: 10, defaultValue: 500 },
    ],
    xLabel: "Position", yLabel: "Deflection", xUnit: "m", yUnit: "mm",
  },
};

export function defaultParameters(id: ModelId): Record<string, number> {
  return Object.fromEntries(MODEL_DEFINITIONS[id].parameters.map((parameter) => [parameter.key, parameter.defaultValue]));
}
