import { NextRequest, NextResponse } from "next/server";
import { catalog, commits } from "@/data/catalog";

const ALLOWED = new Set(["md", "mdx", "ts", "tsx", "js", "jsx", "py", "json", "csv", "mmd", "svg", "txt", "yml", "yaml"]);
const MAX_BYTES = 3_000_000;
const permitted = new Set([
  ...catalog.investigations, ...catalog.missions,
].flatMap((item) => [item.source, ...(item.files ?? []), ...item.assets].map((file) => `${item.source.repository}:${file.path}`)).concat(catalog.datasets.map((dataset) => `${dataset.source.repository}:${dataset.source.path}`)));

export async function GET(request: NextRequest) {
  const repo = request.nextUrl.searchParams.get("repo") ?? "";
  const path = request.nextUrl.searchParams.get("path") ?? "";
  const commit = commits[repo];
  const ext = path.split(".").at(-1)?.toLowerCase() ?? "";
  if (!commit || !ALLOWED.has(ext) || !permitted.has(`${repo}:${path}`) || !path || path.startsWith("/") || path.includes("\\") || path.split("/").some((segment) => segment === ".." || segment === "." || !segment)) {
    return NextResponse.json({ error: "Source path is not available." }, { status: 400 });
  }
  const url = `https://raw.githubusercontent.com/Personfu/${encodeURIComponent(repo)}/${commit}/${path.split("/").map(encodeURIComponent).join("/")}`;
  try {
    const response = await fetch(url, { next: { revalidate: 86400 } });
    if (!response.ok) return NextResponse.json({ error: "Source file is unavailable.", source: url }, { status: 404 });
    if (Number(response.headers.get("content-length") ?? 0) > MAX_BYTES) return NextResponse.json({ error: "Source file exceeds the display limit." }, { status: 413 });
    const content = await response.text();
    if (new TextEncoder().encode(content).byteLength > MAX_BYTES) return NextResponse.json({ error: "Source file exceeds the display limit." }, { status: 413 });
    return new NextResponse(content, {
      headers: {
        "Content-Type": ext === "csv" ? "text/csv; charset=utf-8" : ext === "svg" ? "image/svg+xml; charset=utf-8" : "text/plain; charset=utf-8",
        "X-Source-Commit": commit,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
        ...(ext === "svg" ? { "Content-Security-Policy": "default-src 'none'; sandbox" } : {}),
      },
    });
  } catch {
    return NextResponse.json({ error: "Source service is unavailable.", source: url }, { status: 502 });
  }
}
