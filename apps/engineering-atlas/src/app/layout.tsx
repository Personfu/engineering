import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Engineering Atlas | FURULIE",
  description: "A source-linked interactive engineering workstation for the ATLAS investigations and HELIOS missions.",
  openGraph: { title: "Engineering Atlas | FURULIE", description: "Explore engineering models, data, source, and evidence." },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
