export const weeklyEdition = {
  id: "2026-11-29-flight-and-force",
  date: "2026-11-29",
  title: "Flight & force",
  subtitle: "A historic aircraft scan beside a transparent drag model",
  exhibit: "The Smithsonian's CC0 digitization of the 1903 Wright Flyer is a scan of a surviving museum object. Our drag curve is an illustrative calculation, not a measurement of the Flyer.",
  challenge: "At fixed air density, drag coefficient and area, how much larger is drag when speed doubles?",
  reading: [
    { title: "Smithsonian · 1903 Wright Flyer 3D record", url: "https://www.si.edu/object/3d/1903-wright-flyer%3Ad8c62e5e-4ebc-11ea-b77f-2e728ce88125", kind: "Object record & CC0 rights" },
    { title: "NASA Glenn · Drag equation", url: "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/", kind: "Official equation reference" },
    { title: "NIST · SI base units", url: "https://www.nist.gov/pml/owm/metric-si/si-units", kind: "Unit reference" },
    { title: "ATLAS D04 · Glenn Sphere Standard", url: "https://github.com/Personfu/engineering/blob/3ac0dab9b3cb57731282d597b0d094c379cc69bf/research/D/D04-glenn-sphere-standard/README.md", kind: "Pinned proposed investigation" },
  ],
  release: [
    "Added the verified Smithsonian CC0 Wright Flyer scan as a whole-object Draco model and a three-part exploded inspection view.",
    "Published five worker-backed, explicitly synthetic scientific demonstrations with numerical checks.",
    "Pinned the ATLAS and HELIOS corpus to exact commits and generated a validated searchable catalog.",
  ],
} as const;
