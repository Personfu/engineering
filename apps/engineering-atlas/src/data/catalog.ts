import rawCatalog from "./generated/catalog.json";
import rawSearchIndex from "./generated/search-index.json";

export type Evidence = "SOURCE" | "OBSERVED" | "SYNTHETIC" | "PROPOSED" | "VALIDATED";
export type SourceRef = { repository: string; commit: string; path: string; url: string; sha256?: string; bytes?: number; kind?: string };
export type AssetRef = { path: string; sha256?: string; kind?: string; rights?: string; url?: string; rawUrl?: string; bytes?: number };
export type CatalogItem = {
  id: string;
  slug: string;
  title: string;
  originalTitle?: string;
  discipline: string;
  status?: string;
  evidence: Evidence | string;
  summary?: string;
  question?: string;
  hypothesis?: string;
  disciplineKey?: string;
  files?: AssetRef[];
  rights?: string;
  source: SourceRef;
  assets: AssetRef[];
};
export type Dataset = {
  id: string;
  name: string;
  description?: string;
  source: AssetRef & { repository: string; path: string; url: string };
  rows: number;
  columns: { name: string; unit?: string; missing: number; numeric: number; nonempty: number }[];
  evidence: string;
  rights?: string;
};
export type Catalog = {
  schemaVersion: string | number;
  generatedFrom: { repository: string; commit: string; key?: string; url?: string }[];
  investigations: CatalogItem[];
  missions: CatalogItem[];
  frontier?: { id: string; source: AssetRef; status: string }[];
  datasets: Dataset[];
  graph: { nodes: unknown[]; edges: unknown[] };
  integrity: { counts?: Record<string, number>; hash?: string };
};

export const catalog = rawCatalog as unknown as Catalog;
export const entries: CatalogItem[] = [...catalog.investigations, ...catalog.missions];
export const entryBySlug = new Map(entries.map((entry) => [entry.slug, entry]));
export const entryById = new Map(entries.map((entry) => [entry.id, entry]));
export const shortRepo = (repository: string) => repository.split("/").at(-1) ?? repository;
export const commits = Object.fromEntries(catalog.generatedFrom.map(({ repository, commit }) => [shortRepo(repository), commit]));
type SearchRecord = { id: string; slug: string; title: string; discipline: string; evidence: string; summary: string };
const searchIndex = rawSearchIndex as SearchRecord[];

export function searchCorpus(query: string, limit = entries.length): CatalogItem[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return entries.slice(0, limit);
  const terms = normalized.split(/\s+/).filter(Boolean);
  const scored = searchIndex.flatMap((record) => {
    const entry = entryBySlug.get(record.slug);
    if (!entry) return [];
    const id = record.id.toLowerCase(), title = record.title.toLowerCase(), discipline = record.discipline.toLowerCase(), summary = record.summary.toLowerCase();
    if (!terms.every((term) => `${id} ${title} ${discipline} ${summary}`.includes(term))) return [];
    const score = terms.reduce((total, term) => total + (id === term ? 10 : id.includes(term) ? 6 : 0) + (title.includes(term) ? 4 : 0) + (discipline.includes(term) ? 2 : 0) + (summary.includes(term) ? 1 : 0), 0);
    return [{ entry, score }];
  }).sort((a, b) => b.score - a.score || a.entry.slug.localeCompare(b.entry.slug));
  return scored.slice(0, limit).map(({ entry }) => entry);
}

export const disciplineNames: Record<string, string> = {
  A: "Math, Physics & Chemistry",
  B: "Earth & Environment",
  C: "Astronomy & Space Physics",
  D: "Aeronautics",
  E: "ASCEND",
  F: "Education & Outreach",
  G: "Exploration Systems",
  H: "Planetary Science",
  I: "Aerospace Technology",
  CYBER: "Cyber Resilience",
};

export const disciplineColors: Record<string, string> = {
  A: "#7ad0eb", B: "#66c9b3", C: "#a2a6ff", D: "#f0a96e", E: "#e5c678",
  F: "#d39ad9", G: "#a6c4e4", H: "#e6aa9d", I: "#81b1f2", CYBER: "#b2d0cc",
};

export function itemDiscipline(item: CatalogItem): string {
  if (item.source.repository.toLowerCase().includes("cyber")) return "CYBER";
  return item.id.match(/^[A-I]/)?.[0] ?? item.discipline;
}

export function sourceUrl(repository: string, commit: string, path: string): string {
  return `https://github.com/Personfu/${repository}/blob/${commit}/${path.split("/").map(encodeURIComponent).join("/")}`;
}
