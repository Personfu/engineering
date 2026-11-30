"use client";

import { useState } from "react";
import { weeklyEdition } from "@/data/weekly";

export default function WeeklyPanel({ onOpenModel, onOpenScience }: { onOpenModel: () => void; onOpenScience: () => void }) {
  const [speed, setSpeed] = useState(20);
  const [answer, setAnswer] = useState<number | "">("");
  const reference = .5 * 1.225 * .47 * .5 * speed * speed;
  const doubled = .5 * 1.225 * .47 * .5 * (speed * 2) ** 2;
  return <div className="workspace-panel weekly-panel">
    <div className="panel-heading"><div><span className="eyebrow">WEEKLY EXHIBIT · {weeklyEdition.date}</span><h2>{weeklyEdition.title}</h2><p>{weeklyEdition.subtitle}</p></div><a href="/feed.xml" className="outline-button">Atom feed ↗</a></div>
    <div className="weekly-grid"><section className="weekly-feature"><span className="eyebrow">OBJECT × MODEL</span><h3>A museum scan meets a simplified force law</h3><p>{weeklyEdition.exhibit}</p><div className="weekly-feature-buttons"><button className="primary-button" onClick={onOpenModel}>Inspect the Flyer scan</button><button className="outline-button" onClick={onOpenScience}>Open the drag model</button></div><div className="weekly-source"><span>SCAN</span><strong>Smithsonian Institution · National Air and Space Museum</strong><small>CC0; distinct from fabrication CAD</small></div></section>
      <section className="challenge-panel"><span className="eyebrow">ORIGINAL INTERACTIVE CHALLENGE</span><h3>What happens when speed doubles?</h3><p>{weeklyEdition.challenge}</p><label className="slider-row"><span>START SPEED <b>{speed} m/s</b></span><input type="range" min="5" max="60" step="1" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} /></label><div className="challenge-values"><div><span>AT {speed} m/s</span><strong>{reference.toFixed(1)} N</strong></div><div><span>AT {speed * 2} m/s</span><strong>{doubled.toFixed(1)} N</strong></div></div><div className="challenge-answer"><label>Predict the ratio <input aria-label="Predicted force ratio" type="number" min="0" max="20" step=".1" value={answer} onChange={(event) => setAnswer(event.target.value === "" ? "" : Number(event.target.value))} /></label><span>{answer === "" ? "Enter your prediction" : Math.abs(answer - 4) < .05 ? "Correct · drag scales with speed squared" : "Compare your ratio with D ∝ v²"}</span></div><small>Illustrative inputs: ρ = 1.225 kg/m³, Cᴅ = 0.47, A = 0.5 m². These are not measured Wright Flyer values.</small></section></div>
    <div className="reading-release"><section><span className="eyebrow">OFFICIAL & PINNED READING</span>{weeklyEdition.reading.map((item) => <a key={item.url} href={item.url} target="_blank" rel="noreferrer"><span>{item.kind}</span><strong>{item.title}</strong><b>↗</b></a>)}</section><section><span className="eyebrow">THIS RELEASE · CHANGELOG</span><ul>{weeklyEdition.release.map((item) => <li key={item}>{item}</li>)}</ul><p>New editions are published only after source, rights and numerical review. The feed currently contains this released edition.</p></section></div>
  </div>;
}
