"use client";

import { Canvas } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import katex from "katex";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent } from "react";
import * as THREE from "three";
import { MODEL_DEFINITIONS, defaultParameters } from "./catalog";
import { resultToCsv, simulationHash, simulationManifest } from "./export";
import { runThermalPython } from "./python-client";
import { runSensitivitySweep, runSimulation } from "./worker-client";
import { VtkBeamField } from "./VtkBeamField";
import type { ModelId, SensitivityResult, SimulationResult } from "./types";
import { MODEL_IDS } from "./types";
import "katex/dist/katex.min.css";
import "./science.css";

const PLOT_WIDTH = 700;
const PLOT_HEIGHT = 260;
const LEFT = 46;
const RIGHT = 675;
const TOP = 18;
const BOTTOM = 222;

function format(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (value !== 0 && (Math.abs(value) >= 1e5 || Math.abs(value) < 0.001)) return value.toExponential(3);
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(value);
}

function download(filename: string, content: string, type: string): void {
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([content], { type }));
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function pathFor(x: Float64Array, y: Float64Array, minY: number, maxY: number): string {
  const minX = x[0];
  const maxX = x[x.length - 1];
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;
  let path = "";
  for (let index = 0; index < x.length; index += 1) {
    const px = LEFT + (x[index] - minX) / spanX * (RIGHT - LEFT);
    const py = BOTTOM - (y[index] - minY) / spanY * (BOTTOM - TOP);
    path += `${index ? "L" : "M"}${px.toFixed(2)},${py.toFixed(2)}`;
  }
  return path;
}

function Plot({ result, selected, onSelect }: {
  result: SimulationResult;
  selected: number;
  onSelect: (index: number) => void;
}) {
  const range = useMemo(() => {
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const series of [result.y, ...(result.reference ? [result.reference] : [])]) {
      for (const value of series) {
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
    }
    const padding = (max - min || 1) * 0.08;
    return [min - padding, max + padding] as const;
  }, [result]);
  const primary = useMemo(() => pathFor(result.x, result.y, ...range), [result, range]);
  const reference = useMemo(() => result.reference ? pathFor(result.x, result.reference, ...range) : "", [result, range]);
  const markerX = LEFT + selected / (result.x.length - 1) * (RIGHT - LEFT);
  const markerY = BOTTOM - (result.y[selected] - range[0]) / (range[1] - range[0]) * (BOTTOM - TOP);
  const handleMove = (event: MouseEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const pixelX = (event.clientX - bounds.left) / bounds.width * PLOT_WIDTH;
    const fraction = Math.max(0, Math.min(1, (pixelX - LEFT) / (RIGHT - LEFT)));
    onSelect(Math.round(fraction * (result.x.length - 1)));
  };
  return (
    <div className="science-plot-shell">
      <svg className="science-plot" viewBox={`0 0 ${PLOT_WIDTH} ${PLOT_HEIGHT}`} role="img"
        aria-label={`${result.yLabel} versus ${result.xLabel}; synthetic computed data`} onMouseMove={handleMove}>
        <rect x={LEFT} y={TOP} width={RIGHT - LEFT} height={BOTTOM - TOP} fill="#081421" />
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
          const lineY = TOP + fraction * (BOTTOM - TOP);
          return <g key={fraction}><line x1={LEFT} y1={lineY} x2={RIGHT} y2={lineY} stroke="#25465b" strokeWidth="1" />
            <text x={LEFT - 6} y={lineY + 4} fill="#9ab6c5" textAnchor="end" fontSize="11">{format(range[1] - fraction * (range[1] - range[0]))}</text></g>;
        })}
        {reference && <path d={reference} fill="none" stroke="#c7a86b" strokeWidth="2" strokeDasharray="6 5" />}
        <path d={primary} fill="none" stroke="#5de5d2" strokeWidth="2.5" />
        <line x1={markerX} y1={TOP} x2={markerX} y2={BOTTOM} stroke="#e0edf2" strokeOpacity=".5" strokeDasharray="3 4" />
        <circle cx={markerX} cy={markerY} r="5" fill="#5de5d2" stroke="#06212a" strokeWidth="2" />
        <text x={LEFT} y={PLOT_HEIGHT - 7} fill="#9ab6c5" fontSize="11">0</text>
        <text x={RIGHT} y={PLOT_HEIGHT - 7} fill="#9ab6c5" textAnchor="end" fontSize="11">{format(result.x.at(-1) ?? 0)} {result.xUnit}</text>
      </svg>
      <div className="science-plot-readout" aria-live="polite">
        <span>{result.xLabel}: <strong>{format(result.x[selected])} {result.xUnit}</strong></span>
        <span>{result.yLabel}: <strong>{format(result.y[selected])} {result.yUnit}</strong></span>
        {result.reference && <span>Analytic: <strong>{format(result.reference[selected])} {result.yUnit}</strong></span>}
      </div>
      <div className="science-legend"><span className="science-legend-computed">Computed</span>{reference && <span className="science-legend-reference">Analytic reference</span>}</div>
    </div>
  );
}

function SweepPlot({ result }: { result: SensitivityResult }) {
  const min = Math.min(...result.response);
  const max = Math.max(...result.response);
  const padding = (max - min || 1) * 0.08;
  const path = pathFor(result.values, result.response, min - padding, max + padding);
  return <div className="science-sweep-plot">
    <svg viewBox={`0 0 ${PLOT_WIDTH} ${PLOT_HEIGHT}`} role="img" aria-label={`${result.metricLabel} sensitivity to ${result.parameterLabel}`}>
      <rect x={LEFT} y={TOP} width={RIGHT - LEFT} height={BOTTOM - TOP} fill="#081421" />
      <path d={path} fill="none" stroke="#d7ad6b" strokeWidth="3" />
      <text x={LEFT} y={PLOT_HEIGHT - 8} fill="#9ab6c5" fontSize="11">{format(result.values[0])} {result.parameterUnit}</text>
      <text x={RIGHT} y={PLOT_HEIGHT - 8} textAnchor="end" fill="#9ab6c5" fontSize="11">{format(result.values.at(-1) ?? 0)} {result.parameterUnit}</text>
    </svg>
    <p>{result.metricLabel}: {format(result.response[0])} → {format(result.response.at(-1) ?? 0)} {result.metricUnit}</p>
  </div>;
}

function VectorArrow({ position, length, color, reverse = false }: { position: [number, number, number]; length: number; color: string; reverse?: boolean }) {
  const safeLength = Math.max(0.03, length);
  return <group position={position} rotation={[0, 0, reverse ? Math.PI / 2 : -Math.PI / 2]}>
    <mesh position={[0, safeLength / 2, 0]}><cylinderGeometry args={[0.025, 0.025, safeLength, 8]} /><meshStandardMaterial color={color} /></mesh>
    <mesh position={[0, safeLength + 0.08, 0]}><coneGeometry args={[0.09, 0.16, 12]} /><meshStandardMaterial color={color} /></mesh>
  </group>;
}

function Scene({ result, selected, exaggeration }: { result: SimulationResult; selected: number; exaggeration: number }) {
  const id = result.modelId;
  const orbitPoints = useMemo(() => {
    if (id !== "orbit" || !result.scene) return [] as [number, number, number][];
    const points: [number, number, number][] = [];
    for (let index = 0; index < result.x.length; index += 1) points.push([
      result.scene[index * 3], result.scene[index * 3 + 1], 0,
    ]);
    return points;
  }, [id, result]);
  const beamPoints = useMemo(() => {
    if (id !== "beam" || !result.scene) return [] as [number, number, number][];
    const points: [number, number, number][] = [];
    for (let index = 0; index < result.x.length; index += 1) points.push([
      result.scene[index * 3] - result.parameters.L / 2,
      result.scene[index * 3 + 1] * exaggeration, 0,
    ]);
    return points;
  }, [id, result, exaggeration]);
  const thermalFraction = id === "thermal"
    ? Math.max(0, Math.min(1, (result.y[selected] - Math.min(result.parameters.T0, result.parameters.Ta)) / (Math.abs(result.parameters.T0 - result.parameters.Ta) || 1)))
    : 0;
  const thermalColor = useMemo(() => new THREE.Color("#337ac8").lerp(new THREE.Color("#e8764d"), thermalFraction), [thermalFraction]);
  const sceneMarker = result.scene ? [result.scene[selected * 3], result.scene[selected * 3 + 1], 0] as [number, number, number] : [0, 0, 0] as [number, number, number];
  return <Canvas className="science-canvas" camera={{ position: id === "beam" ? [0, 0.3, 5] : [0, 0, 6], fov: 45 }} frameloop="demand" dpr={[1, 1.5]}>
    <color attach="background" args={["#071320"]} />
    <ambientLight intensity={1.2} />
    <directionalLight position={[3, 4, 5]} intensity={1.8} />
    {id === "orbit" && <>
      <Line points={orbitPoints} color="#5de5d2" lineWidth={2} />
      <mesh><sphereGeometry args={[0.11, 20, 16]} /><meshStandardMaterial color="#e8bd72" emissive="#9d5b16" emissiveIntensity={0.35} /></mesh>
      <mesh position={sceneMarker}><sphereGeometry args={[0.065, 16, 12]} /><meshStandardMaterial color="#f4f8f6" /></mesh>
    </>}
    {id === "beam" && <>
      <Line points={[[ -result.parameters.L / 2, 0, 0 ], [ result.parameters.L / 2, 0, 0 ]]} color="#557887" lineWidth={1} />
      <Line points={beamPoints} color="#5de5d2" lineWidth={4} />
      <mesh position={[-result.parameters.L / 2, -0.08, 0]}><coneGeometry args={[0.08, 0.12, 3]} /><meshStandardMaterial color="#d7ad6b" /></mesh>
      <mesh position={[result.parameters.L / 2, -0.08, 0]}><coneGeometry args={[0.08, 0.12, 3]} /><meshStandardMaterial color="#d7ad6b" /></mesh>
      <mesh position={[sceneMarker[0] - result.parameters.L / 2, sceneMarker[1] * exaggeration, 0]}><sphereGeometry args={[0.05, 12, 10]} /><meshStandardMaterial color="white" /></mesh>
    </>}
    {id === "drag" && <>
      <mesh><sphereGeometry args={[0.46, 28, 20]} /><meshStandardMaterial color="#a7c9da" wireframe /></mesh>
      <VectorArrow position={[-1.8, 0.25, 0]} length={Math.max(0.08, result.x[selected] / result.parameters.vMax * 1.15)} color="#5de5d2" />
      <VectorArrow position={[1.8, -0.25, 0]} length={Math.max(0.08, result.y[selected] / (result.y.at(-1) || 1) * 1.15)} color="#d7ad6b" reverse />
    </>}
    {id === "thermal" && <>
      <mesh><boxGeometry args={[1.1, 1.1, 1.1]} /><meshStandardMaterial color={thermalColor} metalness={0.1} roughness={0.6} /></mesh>
      <mesh position={[0, -0.9, 0]}><boxGeometry args={[2.4, 0.02, 0.03]} /><meshStandardMaterial color="#557887" /></mesh>
    </>}
    {id === "control" && <>
      <Line points={[[-1.6, 0, 0], [1.6, 0, 0]]} color="#557887" lineWidth={2} />
      <mesh position={[-1.6 + 3.2 * result.y[selected] / Math.max(0.1, result.parameters.setpoint), 0, 0]}><sphereGeometry args={[0.12, 20, 16]} /><meshStandardMaterial color="#5de5d2" /></mesh>
      <mesh position={[1.6, 0, 0]}><boxGeometry args={[0.05, 0.5, 0.05]} /><meshStandardMaterial color="#d7ad6b" /></mesh>
    </>}
    <OrbitControls enablePan={false} enableZoom={false} autoRotate={false} />
  </Canvas>;
}

function canRenderWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export function ScienceCockpit({ initialModel = "orbit" }: { initialModel?: ModelId }) {
  const [modelId, setModelId] = useState<ModelId>(initialModel);
  const [parameters, setParameters] = useState<Record<string, number>>(() => defaultParameters(initialModel));
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(true);
  const [sweep, setSweep] = useState<SensitivityResult | null>(null);
  const [sweepKey, setSweepKey] = useState(MODEL_DEFINITIONS[initialModel].parameters[0].key);
  const [sweepBusy, setSweepBusy] = useState(false);
  const [python, setPython] = useState<{ maxError: number; tau: number } | null>(null);
  const [pythonBusy, setPythonBusy] = useState(false);
  const [exaggeration, setExaggeration] = useState(1000);
  const [webgl, setWebgl] = useState(false);
  const pythonAbort = useRef<AbortController | null>(null);
  const sweepAbort = useRef<AbortController | null>(null);
  const definition = MODEL_DEFINITIONS[modelId];

  useEffect(() => {
    setWebgl(canRenderWebGL());
    const search = new URLSearchParams(window.location.search);
    const requested = search.get("model");
    if (requested && MODEL_IDS.some((id) => id === requested)) {
      const id = requested as ModelId;
      const parsed = defaultParameters(id);
      for (const parameter of MODEL_DEFINITIONS[id].parameters) {
        const raw = search.get(`p_${parameter.key}`);
        if (raw === null) continue;
        const value = Number(raw);
        if (Number.isFinite(value) && value >= parameter.min && value <= parameter.max) parsed[parameter.key] = value;
      }
      setModelId(id);
      setParameters(parsed);
      setSweepKey(MODEL_DEFINITIONS[id].parameters[0].key);
    }
    return () => { pythonAbort.current?.abort(); sweepAbort.current?.abort(); };
  }, []);
  useEffect(() => {
    sweepAbort.current?.abort();
    pythonAbort.current?.abort();
    setSweep(null);
    setPython(null);
  }, [modelId, parameters]);
  useEffect(() => {
    const controller = new AbortController();
    setRunning(true);
    setResult(null);
    setError("");
    const timer = window.setTimeout(() => {
      runSimulation(modelId, parameters, controller.signal).then((next) => {
        setResult(next);
        setSelected(0);
      }).catch((failure: unknown) => {
        if (failure instanceof DOMException && failure.name === "AbortError") return;
        setError(failure instanceof Error ? failure.message : "Simulation failed");
      }).finally(() => { if (!controller.signal.aborted) setRunning(false); });
    }, 90);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [modelId, parameters]);

  const equationHtml = useMemo(() => katex.renderToString(definition.equation, { throwOnError: false, displayMode: true, trust: false }), [definition]);
  const selectModel = useCallback((id: ModelId) => {
    setModelId(id);
    setParameters(defaultParameters(id));
    setSweepKey(MODEL_DEFINITIONS[id].parameters[0].key);
    setSweep(null);
    setPython(null);
  }, []);
  const runSweep = async () => {
    const controller = new AbortController();
    sweepAbort.current?.abort();
    sweepAbort.current = controller;
    setSweepBusy(true);
    setSweep(null);
    try { setSweep(await runSensitivitySweep(modelId, parameters, sweepKey, controller.signal)); }
    catch (failure) { if (!(failure instanceof DOMException && failure.name === "AbortError")) setError(failure instanceof Error ? failure.message : "Sweep failed"); }
    finally { if (sweepAbort.current === controller) { sweepAbort.current = null; setSweepBusy(false); } }
  };
  const runPython = async () => {
    if (pythonBusy) { pythonAbort.current?.abort(); return; }
    const controller = new AbortController();
    pythonAbort.current = controller;
    setPythonBusy(true);
    setPython(null);
    try {
      const output = await runThermalPython(parameters, controller.signal);
      setPython({ maxError: output.maxError, tau: output.tau });
    } catch (failure) { if (!(failure instanceof DOMException && failure.name === "AbortError")) setError(failure instanceof Error ? failure.message : "Python experiment failed"); }
    finally { if (pythonAbort.current === controller) { pythonAbort.current = null; setPythonBusy(false); } }
  };
  const exportManifest = async () => {
    if (!result) return;
    const hash = await simulationHash(result);
    download(`${modelId}-manifest.json`, JSON.stringify({ ...JSON.parse(simulationManifest(result)), sha256: hash, checks: result.checks, limitations: result.limitations }, null, 2), "application/json");
  };
  const copyPreset = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set("model", modelId);
    for (const [key, value] of Object.entries(parameters)) url.searchParams.set(`p_${key}`, String(value));
    try { await navigator.clipboard.writeText(url.toString()); }
    catch { setError("Clipboard access is unavailable. Copy the address after setting your parameters."); }
  };
  return <section className="science-cockpit" aria-label="Scientific model cockpit">
    <header className="science-heading">
      <div><span className="science-eyebrow">SCIENTIFIC MODEL COCKPIT · SYNTHETIC</span><h2>Compute, inspect, verify.</h2><p>Fixed educational models with explicit assumptions and numerical checks.</p></div>
      <div className="science-heading-actions"><button type="button" onClick={copyPreset}>Copy parameter link</button><button type="button" onClick={() => { setParameters(defaultParameters(modelId)); setSweep(null); }}>Reset inputs</button></div>
    </header>
    <nav className="science-model-tabs" aria-label="Scientific models">
      {MODEL_IDS.map((id) => <button type="button" key={id} aria-current={modelId === id ? "page" : undefined} onClick={() => selectModel(id)}>{MODEL_DEFINITIONS[id].title}</button>)}
    </nav>
    <div className="science-workspace">
      <aside className="science-controls">
        <span className="science-overline">INPUT MANIFEST / {definition.discipline.toUpperCase()}</span>
        <h3>{definition.title}</h3><p>{definition.description}</p>
        {definition.parameters.map((parameter) => <label className="science-parameter" key={parameter.key}>
          <span><span>{parameter.label} <small>{parameter.symbol}</small></span><strong>{format(parameters[parameter.key])} {parameter.unit}</strong></span>
          <input type="range" min={parameter.min} max={parameter.max} step={parameter.step} value={parameters[parameter.key]}
            onChange={(event) => setParameters((current) => ({ ...current, [parameter.key]: Number(event.target.value) }))} />
          <span className="science-range"><small>{format(parameter.min)}</small><small>{format(parameter.max)}</small></span>
        </label>)}
        <div className="science-equation"><span className="science-overline">GOVERNING EQUATION</span><div className="science-equation-math" dangerouslySetInnerHTML={{ __html: equationHtml }} />
          <a href={definition.equationSource} target="_blank" rel="noopener noreferrer">Equation source: {definition.sourceLabel} ↗</a></div>
        <details className="science-limits"><summary>Model limits and uncertainty</summary><ul>{definition.assumptions.map((item) => <li key={item}>{item}</li>)}</ul><p>{definition.uncertainty}</p></details>
      </aside>
      <div className="science-main">
        <div className="science-view-row">
          <div className="science-scene-panel"><div className="science-panel-heading"><span>SPATIAL VIEW</span><span>SYNTHETIC MODEL</span></div>
            {webgl && result ? <Scene result={result} selected={selected} exaggeration={exaggeration} /> : <div className="science-scene-fallback" role="img" aria-label="3D visualization unavailable; numerical plot and data remain available">3D view unavailable in this browser. Use the plotted values below.</div>}
            <p className="science-scene-caption">{modelId === "orbit" ? "Computed point-mass trajectory; normalized units." : modelId === "beam" ? `Ideal elastic beam. Shape displayed at ${exaggeration}× deflection; numbers are true scale.` : modelId === "drag" ? "Conceptual opposed flow and drag vectors; arrow lengths are normalized to the selected speed range." : modelId === "thermal" ? "Conceptual lumped body; color follows the selected computed temperature." : "Conceptual output marker and setpoint; position follows the selected computed response."}</p>
            {modelId === "beam" && <label className="science-exaggeration">Shape amplification <input type="range" min="1" max="2000" step="1" value={exaggeration} onChange={(event) => setExaggeration(Number(event.target.value))} /><strong>{exaggeration}×</strong></label>}
          </div>
          <div className="science-chart-panel"><div className="science-panel-heading"><span>NUMERICAL TRACE</span><span>{running ? "COMPUTING" : "WORKER SOLVER"}</span></div>
            {result && !running ? <Plot result={result} selected={selected} onSelect={setSelected} /> : <div className="science-chart-loading">{error || "Computing model…"}</div>}
          </div>
        </div>
        {modelId === "beam" && result && webgl && <VtkBeamField result={result} selected={selected} exaggeration={exaggeration} />}
        {error && <p className="science-error" role="alert">{error}</p>}
        {result && <div className="science-result-grid">
          <div className="science-result-panel"><span className="science-overline">COMPUTED SUMMARY</span>{result.summary.map((item) => <div className="science-metric" key={item.label}><span>{item.label}</span><strong>{format(item.value)} <small>{item.unit}</small></strong></div>)}</div>
          <div className="science-result-panel"><span className="science-overline">LIVE NUMERICAL CHECKS</span>{result.checks.map((item) => <div className="science-check" key={item.label}><span className={item.passed ? "science-pass" : "science-fail"}>{item.passed ? "PASS" : "REVIEW"}</span><span>{item.label}</span><small>|Δ| ≤ {format(item.tolerance)} {item.unit}</small></div>)}<p className="science-method">{result.method}</p></div>
        </div>}
        <div className="science-tools">
          <div className="science-tool-panel"><span className="science-overline">LOCAL SENSITIVITY</span><div className="science-tool-controls"><select aria-label="Sweep parameter" value={sweepKey} onChange={(event) => setSweepKey(event.target.value)}>{definition.parameters.map((item) => <option value={item.key} key={item.key}>{item.label}</option>)}</select><button type="button" onClick={runSweep} disabled={sweepBusy || !result}>{sweepBusy ? "Sweeping…" : "Run sweep"}</button></div>{sweep && <SweepPlot result={sweep} />}</div>
          <div className="science-tool-panel"><span className="science-overline">REPRODUCIBILITY</span><p>Export the computed trace and a parameter manifest with SHA-256 hash.</p><div className="science-tool-controls"><button type="button" disabled={!result} onClick={() => result && download(`${modelId}-trace.csv`, resultToCsv(result), "text/csv")}>Download CSV</button><button type="button" disabled={!result} onClick={exportManifest}>Download manifest</button></div>
            {modelId === "thermal" && <div className="science-python"><button type="button" onClick={runPython}>{pythonBusy ? "Cancel Python run" : "Run fixed Python example"}</button>{python && <p>Pyodide: τ = {format(python.tau)} s; maximum numerical error = {format(python.maxError)} °C.</p>}<small>Runs one curated thermal RC script in a browser worker. No editable code is executed.</small></div>}
          </div>
        </div>
      </div>
    </div>
  </section>;
}
