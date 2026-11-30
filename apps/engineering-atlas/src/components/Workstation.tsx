"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Activity, Bookmark, Box, Braces, ChartNoAxesCombined, ChevronDown, Command, Database, ExternalLink, LibraryBig, Menu, Search, X } from "lucide-react";
import { catalog, CatalogItem, disciplineColors, disciplineNames, entries, entryById, itemDiscipline, searchCorpus } from "@/data/catalog";
import SourcePanel from "./SourcePanel";
import DataExplorer from "./DataExplorer";
import WeeklyPanel from "./WeeklyPanel";

const AtlasCanvas = dynamic(() => import("./AtlasCanvas"), { ssr: false, loading: () => <div className="canvas-loading">Preparing the spatial atlas…</div> });
const ModelInspector = dynamic(() => import("./ModelInspector"), { ssr: false, loading: () => <div className="canvas-loading">Preparing the Smithsonian model…</div> });
const ScienceCockpit = dynamic(() => import("@/science/ScienceCockpit").then((module) => module.ScienceCockpit), { ssr: false, loading: () => <div className="canvas-loading">Preparing the scientific models…</div> });

type Mode = "atlas" | "model" | "science" | "source" | "data" | "weekly";
type SavedPath = { name: string; ids: string[] };
const NAV: { id: Mode; label: string; icon: typeof Box; shortcut: string }[] = [
  { id: "atlas", label: "Spatial atlas", icon: Box, shortcut: "1" },
  { id: "model", label: "Model inspector", icon: Box, shortcut: "2" },
  { id: "science", label: "Scientific cockpit", icon: Activity, shortcut: "3" },
  { id: "source", label: "Source workspace", icon: Braces, shortcut: "4" },
  { id: "data", label: "Data explorer", icon: Database, shortcut: "5" },
  { id: "weekly", label: "Weekly exhibit", icon: LibraryBig, shortcut: "6" },
];

const localKey = "furulie.atlas.v1";
function useLocalCollection() {
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [paths, setPaths] = useState<SavedPath[]>([]);
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem(localKey) ?? "{}") as { bookmarks?: string[]; paths?: SavedPath[] };
      setBookmarks((data.bookmarks ?? []).filter((id) => entryById.has(id)));
      setPaths((data.paths ?? []).filter((path) => Array.isArray(path.ids)));
    } catch { /* Broken local data should not break the atlas. */ }
  }, []);
  useEffect(() => { localStorage.setItem(localKey, JSON.stringify({ bookmarks, paths })); }, [bookmarks, paths]);
  return { bookmarks, setBookmarks, paths, setPaths };
}

function EvidenceRibbon({ item, mode, dataEvidence }: { item: CatalogItem; mode: Mode; dataEvidence: string }) {
  const status = mode === "model" ? "SOURCE" : mode === "science" ? "SYNTHETIC · VALIDATED" : mode === "weekly" ? "SOURCE · SYNTHETIC" : mode === "source" ? "SOURCE" : mode === "data" ? dataEvidence : item.evidence;
  const description = mode === "model" ? "Museum object scan · Smithsonian CC0" : mode === "science" ? "Curated educational models · numerical checks" : mode === "weekly" ? "Official object record and an illustrative drag model" : mode === "source" ? "Pinned public repository file" : mode === "data" ? "Per-table evidence appears in the explorer" : `${item.source.repository} · ${item.source.commit.slice(0, 12)}`;
  return <div className="evidence-ribbon" role="status"><span className="evidence-label">EVIDENCE</span><strong>{status}</strong><span>{description}</span><a href={mode === "model" ? "https://www.si.edu/object/3d/1903-wright-flyer%3Ad8c62e5e-4ebc-11ea-b77f-2e728ce88125" : item.source.url} target="_blank" rel="noreferrer">Verify source <ExternalLink size={13} /></a></div>;
}

function EntryInspector({ item, onSource, bookmarked, onBookmark, onSavePath }: { item: CatalogItem; onSource: () => void; bookmarked: boolean; onBookmark: () => void; onSavePath: () => void }) {
  const sourceVisuals = item.assets.filter((asset) => asset.kind === "svg" && asset.rawUrl).slice(0, 3);
  return <aside className="entry-inspector" aria-label="Selected investigation details">
    <div className="inspector-topline"><span className="eyebrow">SELECTED RECORD · {item.id}</span><span className={`evidence-badge ${item.evidence.toLowerCase()}`}>{item.evidence}</span></div>
    <h2>{item.title}</h2><p className="original-title">{item.originalTitle}</p>
    <div className="inspector-rule" />
    <div className="inspector-metadata"><div><span>DISCIPLINE</span><strong>{item.discipline}</strong></div><div><span>SOURCE</span><strong>{item.source.repository}</strong></div><div><span>REVISION</span><strong title={item.source.commit}>{item.source.commit.slice(0, 12)}</strong></div></div>
    {item.question && <div className="inspector-section"><span className="eyebrow">INVESTIGATION QUESTION</span><p>{item.question}</p></div>}
    {item.hypothesis && <div className="inspector-section"><span className="eyebrow">PROPOSED HYPOTHESIS</span><p>{item.hypothesis}</p></div>}
    {!item.question && item.summary && <div className="inspector-section"><span className="eyebrow">SOURCE SUMMARY</span><p>{item.summary}</p></div>}
    <div className="inspector-actions"><button className="primary-button" onClick={onSource}>Inspect source</button><button aria-label={bookmarked ? "Remove bookmark" : "Bookmark record"} title={bookmarked ? "Remove bookmark" : "Bookmark record"} className={`icon-button ${bookmarked ? "bookmarked" : ""}`} onClick={onBookmark}><Bookmark size={18} fill={bookmarked ? "currentColor" : "none"} /></button><button className="outline-button" onClick={onSavePath}>Save to path</button></div>
    {sourceVisuals.length > 0 && <div className="source-visual-wall"><span className="eyebrow">PINNED SOURCE FIGURES</span>{sourceVisuals.map((asset) => <a key={asset.path} href={asset.url} target="_blank" rel="noreferrer" title={asset.path}><img src={`/api/source?${new URLSearchParams({ repo: item.source.repository, path: asset.path })}`} alt={`${item.id} source diagram: ${asset.path.split("/").at(-1)}`} loading="lazy" /><span>{asset.path.split("/").at(-1)} · source file ↗</span></a>)}<small>Figures are fetched from the pinned source repository. Rights remain with their source; no local copy is included.</small></div>}
    <a className="source-link" href={item.source.url} target="_blank" rel="noreferrer">Open original dossier at exact commit <ExternalLink size={14} /></a>
  </aside>;
}

function AtlasFallback({ items, onSelect }: { items: CatalogItem[]; onSelect: (id: string) => void }) {
  return <div className="atlas-fallback" role="list" aria-label="Accessible atlas record list"><div className="fallback-intro"><span className="eyebrow">CATALOG VIEW</span><h2>Explore by original ID</h2><p>The same pinned records are available without WebGL.</p></div><div className="fallback-list">{items.map((item) => <button role="listitem" key={`${item.source.repository}-${item.id}`} onClick={() => onSelect(item.id)}><span style={{ color: disciplineColors[itemDiscipline(item)] }}>{item.id}</span><strong>{item.title}</strong><small>{item.evidence}</small></button>)}</div></div>;
}

export default function Workstation({ initialItemId, initialMode = "atlas" }: { initialItemId?: string; initialMode?: Mode }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [selectedId, setSelectedId] = useState(initialItemId ?? "D04");
  const [discipline, setDiscipline] = useState("ALL");
  const [libraryView, setLibraryView] = useState<"all" | "bookmarks" | "path">("all");
  const [pathName, setPathName] = useState("");
  const [activePath, setActivePath] = useState(0);
  const [query, setQuery] = useState("");
  const [palette, setPalette] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [listMode, setListMode] = useState(false);
  const [webgl, setWebgl] = useState(true);
  const [fps, setFps] = useState<number>();
  const [dataEvidence, setDataEvidence] = useState("OBSERVED");
  const [reducedMotion, setReducedMotion] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const { bookmarks, setBookmarks, paths, setPaths } = useLocalCollection();
  const item = entryById.get(selectedId) ?? entries[0];
  const filtered = useMemo(() => (query ? searchCorpus(query) : entries).filter((entry) => (discipline === "ALL" || itemDiscipline(entry) === discipline) && (libraryView === "all" || (libraryView === "bookmarks" ? bookmarks.includes(entry.id) : paths[activePath]?.ids.includes(entry.id)))), [discipline, query, libraryView, bookmarks, paths, activePath]);
  const paletteResults = useMemo(() => searchCorpus(query, 12), [query]);
  useEffect(() => {
    const canvas = document.createElement("canvas");
    setWebgl(Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl")));
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(media.matches);
    const onChange = () => setReducedMotion(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  const select = useCallback((id: string) => {
    const target = entryById.get(id);
    if (!target) return;
    setSelectedId(id); setPalette(false); setSidebarOpen(false);
    const route = target.source.repository.toLowerCase().includes("cyber") ? "missions" : "investigations";
    history.replaceState({}, "", `/${route}/${target.slug}`);
  }, []);
  useEffect(() => {
    function keys(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setPalette((value) => !value); return; }
      if (event.key === "Escape") { setPalette(false); setSidebarOpen(false); return; }
      if (typing) return;
      const match = NAV.find((nav) => nav.shortcut === event.key);
      if (match) setMode(match.id);
      if (event.key.toLowerCase() === "b") setBookmarks((current) => current.includes(selectedId) ? current.filter((id) => id !== selectedId) : [...current, selectedId]);
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [selectedId, setBookmarks]);
  useEffect(() => { if (palette) searchRef.current?.focus(); }, [palette]);
  const toggleBookmark = () => setBookmarks((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]);
  function savePath() {
    setPaths((current) => {
      const first = current[activePath] ?? { name: "My engineering path", ids: [] };
      if (first.ids.includes(item.id)) return current;
      const next = [...current];
      next[activePath] = { ...first, ids: [...first.ids, item.id] };
      return next;
    });
  }
  function createPath() {
    const name = pathName.trim().slice(0, 60);
    if (!name) return;
    setPaths((current) => [...current, { name, ids: [] }]);
    setActivePath(paths.length);
    setPathName("");
  }
  return <div className="workstation">
    <header className="topbar"><button className="mobile-menu icon-button" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}><Menu size={19} /></button><a href="/" className="brand"><span className="brand-mark">F</span><span>FURULIE <i>/</i> ENGINEERING ATLAS</span></a><div className="topbar-center"><span className="signal-dot" /> <span>PINNED CORPUS</span><b>117 ATLAS</b><span>+</span><b>150 HELIOS</b></div><button className="search-trigger" onClick={() => { setPalette(true); setQuery(""); }}><Search size={16} /> Search investigations <kbd>⌘ K</kbd></button></header>
    <div className="main-shell"><nav className={`sidebar ${sidebarOpen ? "open" : ""}`} aria-label="Workstation navigation"><div className="sidebar-mobile"><span>ENGINEERING ATLAS</span><button className="icon-button" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}><X size={18} /></button></div><span className="sidebar-label">WORKSTATION</span>{NAV.map(({ id, icon: Icon, label, shortcut }) => <button key={id} className={`nav-item ${mode === id ? "active" : ""}`} onClick={() => { setMode(id); setSidebarOpen(false); }}><Icon size={17} /><span>{label}</span><kbd>{shortcut}</kbd></button>)}<div className="sidebar-divider" /><div className="sidebar-label">DISCIPLINES</div><button className={`discipline-button ${discipline === "ALL" && libraryView === "all" ? "active" : ""}`} onClick={() => { setDiscipline("ALL"); setLibraryView("all"); setMode("atlas"); }}>All source records <b>{entries.length}</b></button>{["A", "B", "C", "D", "E", "F", "G", "H", "I", "CYBER"].map((key) => { const count = entries.filter((entry) => itemDiscipline(entry) === key).length; return <button key={key} className={`discipline-button ${discipline === key && libraryView === "all" ? "active" : ""}`} onClick={() => { setDiscipline(key); setLibraryView("all"); setMode("atlas"); setSidebarOpen(false); }}><i style={{ background: disciplineColors[key] }} />{disciplineNames[key]}<b>{count}</b></button>; })}<div className="sidebar-divider" /><div className="sidebar-label">YOUR LIBRARY <span>LOCAL</span></div><button className={`library-summary ${libraryView === "bookmarks" ? "active" : ""}`} onClick={() => { setListMode(true); setLibraryView("bookmarks"); setMode("atlas"); setDiscipline("ALL"); setSidebarOpen(false); }}><Bookmark size={15} /> Bookmarks <b>{bookmarks.length}</b></button>{paths.map((path, index) => <button key={`${path.name}-${index}`} className={`library-summary ${libraryView === "path" && activePath === index ? "active" : ""}`} onClick={() => { setActivePath(index); setLibraryView("path"); setListMode(true); setMode("atlas"); setDiscipline("ALL"); setSidebarOpen(false); }}><LibraryBig size={15} /> {path.name} <b>{path.ids.length}</b></button>)}<form className="path-create" onSubmit={(event) => { event.preventDefault(); createPath(); }}><input aria-label="New learning path name" placeholder="New learning path" value={pathName} onChange={(event) => setPathName(event.target.value)} /><button aria-label="Create learning path" type="submit">+</button></form><div className="sidebar-footer"><span>Source revisions</span>{catalog.generatedFrom.map((source) => <small key={source.repository}>{source.repository} <code>{source.commit.slice(0, 8)}</code></small>)}<small>Storage stays on this device.</small></div></nav>
      <main className={`main-content mode-${mode}`}>
        {mode === "atlas" && <div className="atlas-workspace"><div className="atlas-header"><div><span className="eyebrow">SPATIAL CORPUS · ID-BASED MAP</span><h1>The engineering atlas</h1><p>Move through original investigations, proposed missions, and their evidence. Spatial proximity groups records by source discipline; it does not represent a physical measurement.</p></div><div className="atlas-tools"><button className="outline-button" onClick={() => setListMode((value) => !value)}>{listMode || !webgl ? "3D view" : "Accessible list"}</button><button className="outline-button" onClick={() => setPalette(true)}><Command size={15} /> Commands</button></div></div><div className="atlas-main"><div className="atlas-viewport">{webgl && !listMode ? <AtlasCanvas items={filtered} selectedId={selectedId} onSelect={select} onPerformance={setFps} reducedMotion={reducedMotion} /> : <AtlasFallback items={filtered} onSelect={select} />}{webgl && !listMode && <><div className="viewport-overlay top-left"><span>DISCIPLINE SPACE</span><strong>{filtered.length} published records</strong><small>{discipline === "ALL" ? "All disciplines" : disciplineNames[discipline]}</small></div><div className="viewport-overlay bottom-left"><span>CONVENTION</span><small>Position encodes discipline and stable ID. Links encode membership. No geometry here is measured hardware.</small></div><div className="viewport-overlay bottom-right"><span>FRAME BUDGET</span><strong>{fps ?? "—"} fps</strong><small>Device dependent · target ≥ 30</small></div></>}</div><EntryInspector item={item} onSource={() => setMode("source")} bookmarked={bookmarks.includes(item.id)} onBookmark={toggleBookmark} onSavePath={savePath} /></div><div className="atlas-bottom"><div className="atlas-bottom-title"><span className="eyebrow">FAST ACCESS</span><strong>Trace an original ID</strong></div><div className="record-strip">{["A01", "C02", "D04", "E06", "I12", "001", "150"].map((id) => { const entry = entryById.get(id); return entry && <button key={id} className={selectedId === id ? "active" : ""} onClick={() => select(id)}><span>{id}</span><strong>{entry.title}</strong></button>; })}</div></div></div>}
        {mode === "model" && <div className="full-panel"><div className="mode-header"><span className="eyebrow">OBJECT INSPECTOR · VERIFIED CC0 ASSET</span><h1>1903 Wright Flyer</h1><p>Inspect the Smithsonian digitization as a museum scan. The three component assets support a genuine exploded view; published dimensions come from the object record.</p></div><ModelInspector /></div>}
        {mode === "science" && <div className="full-panel"><div className="mode-header"><span className="eyebrow">NUMERICAL WORKSTATION · SYNTHETIC DEMONSTRATIONS</span><h1>Scientific model cockpit</h1><p>Change assumptions, inspect analytic checks, and export reproducible calculations. These models are educational reductions rather than validations of specific hardware.</p></div><ScienceCockpit /></div>}
        {mode === "source" && <SourcePanel item={item} />}
        {mode === "data" && <DataExplorer onEvidenceChange={setDataEvidence} />}
        {mode === "weekly" && <WeeklyPanel onOpenModel={() => setMode("model")} onOpenScience={() => setMode("science")} />}
      </main></div>
    <EvidenceRibbon item={item} mode={mode} dataEvidence={dataEvidence} />
    {palette && <div className="palette-shade" onMouseDown={() => setPalette(false)}><div role="dialog" aria-modal="true" aria-label="Command palette" className="command-palette" onMouseDown={(event) => event.stopPropagation()}><div className="palette-input"><Search size={18} /><input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search IDs, titles, and disciplines…" aria-label="Search catalog" /><button className="icon-button" onClick={() => setPalette(false)} aria-label="Close search"><X size={18} /></button></div><div className="palette-results"><span className="eyebrow">WORKSPACES</span>{NAV.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { setMode(id); setPalette(false); }}><Icon size={16} /><span>{label}</span><kbd>{NAV.find((nav) => nav.id === id)?.shortcut}</kbd></button>)}<span className="eyebrow">SOURCE RECORDS</span>{paletteResults.map((entry) => <button key={`${entry.source.repository}-${entry.id}`} onClick={() => select(entry.id)}><span className="result-id">{entry.id}</span><span>{entry.title}</span><small>{entry.evidence}</small></button>)}</div><div className="palette-footer">267 original records · Ctrl/⌘ K to toggle · Esc to close</div></div></div>}
  </div>;
}
