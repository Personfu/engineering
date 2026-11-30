"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { OnMount } from "@monaco-editor/react";
import { CatalogItem, shortRepo, sourceUrl } from "@/data/catalog";

const Monaco = dynamic(() => import("@monaco-editor/react"), { ssr: false, loading: () => <div className="empty-state">Loading source editor…</div> });

type FileRef = { path: string; kind?: string; sha256?: string; url?: string; bytes?: number };
type TestReport = { generatedAt?: string; tests?: { name: string; status: string; durationMs?: number }[]; summary?: { passed: number; failed: number; skipped?: number }; command?: string };

function extension(path: string) { return path.split(".").at(-1)?.toLowerCase() ?? ""; }
function language(path: string) {
  const ext = extension(path);
  return ({ md: "markdown", mdx: "markdown", mmd: "markdown", ts: "typescript", tsx: "typescript", js: "javascript", jsx: "javascript", py: "python", json: "json", csv: "plaintext", yml: "yaml", yaml: "yaml", svg: "xml" } as Record<string, string>)[ext] ?? "plaintext";
}

export default function SourcePanel({ item }: { item: CatalogItem }) {
  const files = useMemo(() => {
    const all = [item.source, ...(item.files ?? []), ...item.assets];
    return [...new Map(all.map((file) => [file.path, file])).values()].filter((file) => ["md", "mdx", "ts", "tsx", "js", "jsx", "py", "json", "csv", "mmd", "svg", "txt", "yml", "yaml"].includes(extension(file.path))) as FileRef[];
  }, [item]);
  const [file, setFile] = useState<FileRef>(files[0]);
  const [content, setContent] = useState("");
  const [error, setError] = useState<string>();
  const [mode, setMode] = useState<"reader" | "code">("reader");
  const [report, setReport] = useState<TestReport>();
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  useEffect(() => { setFile(files[0]); setMode("reader"); }, [files]);
  useEffect(() => {
    if (!file) return;
    const controller = new AbortController();
    setContent(""); setError(undefined);
    const params = new URLSearchParams({ repo: shortRepo(item.source.repository), path: file.path });
    fetch(`/api/source?${params}`, { signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error(`Source retrieval returned ${response.status}`); return response.text(); })
      .then(setContent)
      .catch((cause: unknown) => { if (!(cause instanceof DOMException && cause.name === "AbortError")) setError(cause instanceof Error ? cause.message : "Source unavailable"); });
    return () => controller.abort();
  }, [item, file]);
  useEffect(() => { fetch("/reports/tests.json").then((response) => response.ok ? response.json() : undefined).then(setReport).catch(() => undefined); }, []);
  const headings = useMemo(() => content.split("\n").flatMap((line, index) => /^(#{1,4})\s+(.+)/.test(line) ? [{ text: line.replace(/^#{1,4}\s+/, ""), line: index + 1 }] : []), [content]);
  const isMarkdown = file && ["md", "mdx"].includes(extension(file.path));
  const githubUrl = file ? sourceUrl(shortRepo(item.source.repository), item.source.commit, file.path) : item.source.url;
  function markdownHref(href?: string) {
    if (!href) return githubUrl;
    if (/^https?:\/\//.test(href)) return href;
    if (href.startsWith("#")) return githubUrl + href;
    const parent = file.path.split("/").slice(0, -1);
    const parts = [...parent, ...href.split("/")];
    const normalized: string[] = [];
    for (const part of parts) { if (part === "..") normalized.pop(); else if (part !== "." && part) normalized.push(part); }
    return sourceUrl(shortRepo(item.source.repository), item.source.commit, normalized.join("/"));
  }
  return <div className="workspace-panel source-panel">
    <div className="panel-heading"><div><span className="eyebrow">PINNED SOURCE WORKSPACE</span><h2>{item.title}</h2><p>{item.source.repository} · commit {item.source.commit.slice(0, 12)}</p></div><a href={githubUrl} target="_blank" rel="noreferrer" className="outline-button">Open at commit ↗</a></div>
    <div className="source-layout">
      <nav className="file-list" aria-label="Source files"><span className="eyebrow">FILES · {files.length}</span>{files.map((candidate) => <button key={candidate.path} className={file?.path === candidate.path ? "selected" : ""} onClick={() => { setFile(candidate); setMode("reader"); }}>{candidate.path.split("/").at(-1)}<small>{candidate.kind ?? extension(candidate.path)}</small></button>)}</nav>
      <section className="source-main">
        <div className="file-toolbar"><span title={file?.path}>{file?.path}</span><div>{isMarkdown && <><button className={mode === "reader" ? "active" : ""} onClick={() => setMode("reader")}>Reader</button><button className={mode === "code" ? "active" : ""} onClick={() => setMode("code")}>Source</button></>}<a href={githubUrl} target="_blank" rel="noreferrer">GitHub ↗</a></div></div>
        {error ? <div className="empty-state">{error}. <a href={githubUrl} target="_blank" rel="noreferrer">Open original file ↗</a></div> : !content ? <div className="empty-state">Loading pinned file…</div> : isMarkdown && mode === "reader" ? <article className="markdown-reader"><ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: ({ href, children }) => <a href={markdownHref(href)} target="_blank" rel="noreferrer">{children}</a>, img: ({ src, alt }) => <a href={markdownHref(typeof src === "string" ? src : undefined)} target="_blank" rel="noreferrer">[Source figure: {alt || (typeof src === "string" ? src : "image")}]</a> }}>{content}</ReactMarkdown></article> : <Monaco height="620px" language={language(file.path)} theme="vs-dark" value={content} options={{ readOnly: true, minimap: { enabled: false }, fontSize: 13, wordWrap: "on", scrollBeyondLastLine: false }} onMount={(editor) => { editorRef.current = editor; }} />}
      </section>
      <aside className="source-aside"><span className="eyebrow">METHODS & SECTIONS</span><div className="method-list">{headings.slice(0, 25).map((heading) => <button key={`${heading.line}-${heading.text}`} onClick={() => { setMode("code"); requestAnimationFrame(() => editorRef.current?.revealLineInCenter(heading.line)); }}><b>{heading.line}</b>{heading.text}</button>)}</div><div className="test-artifact"><span className="eyebrow">VERIFIED TEST ARTIFACT</span>{report ? <><strong>{report.summary?.passed ?? 0} passed · {report.summary?.failed ?? 0} failed</strong><small>{report.generatedAt ?? "Local run"}</small><p>{report.command}</p></> : <p>No test artifact has been published for this build.</p>}</div></aside>
    </div>
    <div className="evidence-note">SOURCE · This panel reads the public repository at the exact pinned commit. Source prose and figures remain credited to their repository; asset reuse rights have not been assumed.</div>
  </div>;
}
