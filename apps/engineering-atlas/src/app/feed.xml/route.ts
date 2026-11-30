import { weeklyEdition } from "@/data/weekly";

export function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const xml = `<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><title>Engineering Atlas weekly exhibit</title><id>${origin}/feed.xml</id><updated>${weeklyEdition.date}T12:00:00Z</updated><link href="${origin}/feed.xml" rel="self"/><link href="${origin}/"/><entry><title>${escape(weeklyEdition.title)}</title><id>${origin}/weekly/${weeklyEdition.id}</id><link href="${origin}/weekly/${weeklyEdition.id}"/><updated>${weeklyEdition.date}T12:00:00Z</updated><summary>${escape(weeklyEdition.subtitle)}</summary></entry></feed>`;
  return new Response(xml, { headers: { "Content-Type": "application/atom+xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
