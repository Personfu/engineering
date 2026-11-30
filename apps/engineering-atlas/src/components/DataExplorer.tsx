"use client";

import { useEffect, useMemo, useState } from "react";
import { catalog, commits, Dataset, shortRepo } from "@/data/catalog";

type Parsed = { header: string[]; rows: string[][]; total: number };
const DEFAULT = catalog.datasets.find((dataset) => dataset.name === "exoplanet_sample") ?? catalog.datasets[0];

function download(name: string, contents: string, mime = "text/csv") {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([contents], { type: mime }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function DataPlot({ data, xIndex, yIndex, onHover, hover }: { data: Parsed; xIndex: number; yIndex: number; onHover: (index: number) => void; hover: number }) {
  const points = useMemo(() => data.rows.flatMap((row, index) => {
    const x = Number(row[xIndex]); const y = Number(row[yIndex]);
    return Number.isFinite(x) && Number.isFinite(y) ? [{ x, y, index }] : [];
  }).filter((_, index) => index % Math.max(1, Math.ceil(data.rows.length / 1200)) === 0), [data, xIndex, yIndex]);
  if (!points.length) return <div className="empty-state">Choose two numeric columns to draw a plot.</div>;
  const xs = points.map((point) => point.x); const ys = points.map((point) => point.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const sx = (x: number) => 54 + (x - minX) / (maxX - minX || 1) * 640;
  const sy = (y: number) => 252 - (y - minY) / (maxY - minY || 1) * 210;
  const selected = points.find((point) => point.index === hover);
  return <div className="data-plot"><svg viewBox="0 0 730 290" role="img" aria-label={`${data.header[yIndex]} versus ${data.header[xIndex]} for ${points.length} stored rows`}>
    {[0, 1, 2, 3, 4].map((i) => <g key={i}><line x1={54} x2={694} y1={42 + i * 52.5} y2={42 + i * 52.5} stroke="#27485a" strokeWidth="1" /><text x={46} y={47 + i * 52.5} textAnchor="end" fill="#8ba8b6" fontSize="11">{(maxY - i * (maxY - minY) / 4).toPrecision(3)}</text></g>)}
    <line x1="54" x2="694" y1="252" y2="252" stroke="#88afbd" />
    {points.map((point) => <circle key={point.index} cx={sx(point.x)} cy={sy(point.y)} r={point.index === hover ? 5 : 2.25} fill={point.index === hover ? "#f4c484" : "#76d7ea"} opacity={point.index === hover ? 1 : .72} onMouseEnter={() => onHover(point.index)} />)}
    {selected && <><line x1={sx(selected.x)} x2={sx(selected.x)} y1="42" y2="252" stroke="#f4c484" strokeDasharray="3 3" /><text x="690" y="30" textAnchor="end" fill="#f4c484" fontSize="12">row {selected.index + 1}: {selected.y.toPrecision(4)}</text></>}
    <text x="54" y="277" fill="#8ba8b6" fontSize="11">{minX.toPrecision(3)}</text><text x="694" y="277" textAnchor="end" fill="#8ba8b6" fontSize="11">{maxX.toPrecision(3)}</text>
  </svg></div>;
}

export default function DataExplorer({ onEvidenceChange }: { onEvidenceChange?: (evidence: string) => void }) {
  const [dataset, setDataset] = useState<Dataset>(DEFAULT);
  const [parsed, setParsed] = useState<Parsed>();
  const [raw, setRaw] = useState("");
  const [error, setError] = useState<string>();
  const [xColumn, setXColumn] = useState("");
  const [yColumn, setYColumn] = useState("");
  const [hover, setHover] = useState(-1);
  useEffect(() => { onEvidenceChange?.(dataset.evidence); }, [dataset.evidence, onEvidenceChange]);
  useEffect(() => {
    const controller = new AbortController();
    setParsed(undefined); setRaw(""); setError(undefined); setHover(-1);
    const params = new URLSearchParams({ repo: shortRepo(dataset.source.repository), path: dataset.source.path });
    fetch(`/api/source?${params}`, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error(`Source retrieval returned ${response.status}`);
      return response.text();
    }).then((text) => {
      setRaw(text);
      const worker = new Worker(new URL("./csv.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<Parsed | { error: string }>) => {
        if ("error" in event.data) setError(event.data.error);
        else setParsed(event.data);
        worker.terminate();
      };
      worker.onerror = () => { setError("Unable to parse the CSV"); worker.terminate(); };
      worker.postMessage({ csv: text, limit: 1600 });
    }).catch((cause: unknown) => { if (!(cause instanceof DOMException && cause.name === "AbortError")) setError(cause instanceof Error ? cause.message : "Data unavailable"); });
    return () => controller.abort();
  }, [dataset]);
  useEffect(() => {
    if (!parsed) return;
    const numeric = dataset.columns.filter((column) => column.numeric > 0 && parsed.header.includes(column.name));
    setXColumn(numeric[0]?.name ?? parsed.header[0] ?? "");
    setYColumn(numeric[1]?.name ?? numeric[0]?.name ?? parsed.header[1] ?? "");
  }, [dataset, parsed]);
  const xIndex = parsed?.header.indexOf(xColumn) ?? -1;
  const yIndex = parsed?.header.indexOf(yColumn) ?? -1;
  const detail = dataset.columns.find((column) => column.name === yColumn);
  return <div className="workspace-panel data-explorer">
    <div className="panel-heading"><div><span className="eyebrow">SOURCE DATA EXPLORER</span><h2>Actual saved tables</h2><p>{catalog.datasets.length} source CSVs · unit schemas, row counts, and missing fields</p></div><span className={`evidence-badge ${dataset.evidence.toLowerCase()}`}>{dataset.evidence}</span></div>
    <div className="data-layout"><aside className="dataset-list"><span className="eyebrow">TABLES</span>{catalog.datasets.map((candidate) => <button key={candidate.id} className={candidate.id === dataset.id ? "selected" : ""} onClick={() => setDataset(candidate)}><strong>{candidate.name.replaceAll("_", " ")}</strong><small>{candidate.rows.toLocaleString()} rows · {candidate.evidence}</small></button>)}</aside>
      <section className="dataset-main"><div className="dataset-title"><div><h3>{dataset.name.replaceAll("_", " ")}</h3><p>{dataset.description?.replaceAll("_", " ") || "Saved source table. Evidence status follows its repository provenance."}</p></div><a className="outline-button" href={dataset.source.url} target="_blank" rel="noreferrer">Pinned CSV ↗</a></div>
        {error ? <div className="empty-state">{error}. <a href={dataset.source.url} target="_blank" rel="noreferrer">Open original CSV ↗</a></div> : !parsed ? <div className="empty-state">Loading source table in a worker…</div> : <><div className="data-stats"><div><span>STORED ROWS</span><strong>{dataset.rows.toLocaleString()}</strong></div><div><span>COLUMNS</span><strong>{dataset.columns.length}</strong></div><div><span>DISPLAYED</span><strong>{parsed.rows.length.toLocaleString()}</strong></div><div><span>Y MISSING</span><strong>{detail?.missing ?? 0}</strong></div></div>
          <div className="chart-controls"><label>X FIELD<select value={xColumn} onChange={(event) => setXColumn(event.target.value)}>{parsed.header.map((column) => <option key={column}>{column}</option>)}</select></label><label>Y FIELD<select value={yColumn} onChange={(event) => setYColumn(event.target.value)}>{parsed.header.map((column) => <option key={column}>{column}</option>)}</select></label><button className="outline-button" onClick={() => download(`${dataset.name}.csv`, raw)}>Export source CSV</button></div>
          {xIndex >= 0 && yIndex >= 0 && <DataPlot data={parsed} xIndex={xIndex} yIndex={yIndex} onHover={setHover} hover={hover} />}
          <p className="plot-caption">{yColumn}{detail?.unit ? ` (${detail.unit})` : ""} against {xColumn}{dataset.columns.find((column) => column.name === xColumn)?.unit ? ` (${dataset.columns.find((column) => column.name === xColumn)?.unit})` : ""}. Plot displays a capped preview of stored rows; hover a point to locate its table row.</p>
          <div className="column-schema"><span className="eyebrow">COLUMN SCHEMA & COMPLETENESS</span><div>{dataset.columns.map((column) => <button className={column.name === yColumn ? "selected" : ""} key={column.name} onClick={() => setYColumn(column.name)}><strong>{column.name}</strong><small>{column.unit || "unit unspecified"}</small><em>{column.missing} missing</em></button>)}</div></div>
          <div className="table-scroller"><table><thead><tr><th>ROW</th>{parsed.header.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{parsed.rows.map((row, index) => ({ row, index })).slice(Math.max(0, hover - 10), Math.max(40, hover + 30)).slice(0, 40).map(({ row, index }) => <tr key={index} className={hover === index ? "hover" : ""}><td>{index + 1}</td>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell || <span className="missing">missing</span>}</td>)}</tr>)}</tbody></table></div></>}
      </section></div>
    <div className="evidence-note">{dataset.evidence} · {dataset.source.repository} at {commits[shortRepo(dataset.source.repository)]?.slice(0, 12)} · SHA-256 recorded in the source manifest. Rows are stored model samples or source observations as labeled; row count alone does not imply independent measurements.</div>
  </div>;
}
