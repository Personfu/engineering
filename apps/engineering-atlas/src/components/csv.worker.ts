type CsvParseRequest = { csv: string; limit: number };
type CsvParseResponse = { header: string[]; rows: string[][]; total: number };

function parseCsv(text: string, limit: number): CsvParseResponse {
  const records: string[][] = [];
  let record: string[] = [];
  let cell = "";
  let quoted = false;
  let total = 0;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') { cell += '"'; index++; }
      else quoted = !quoted;
    } else if (character === "," && !quoted) { record.push(cell); cell = ""; }
    else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index++;
      record.push(cell); cell = "";
      if (record.some((value) => value !== "")) {
        total++;
        if (records.length < limit + 1) records.push(record);
      }
      record = [];
    } else cell += character;
  }
  if (cell || record.length) { record.push(cell); total++; if (records.length < limit + 1) records.push(record); }
  const [header = [], ...rows] = records;
  return { header, rows, total: Math.max(0, total - 1) };
}

self.onmessage = (event: MessageEvent<CsvParseRequest>) => {
  try { self.postMessage(parseCsv(event.data.csv, event.data.limit)); }
  catch (error) { self.postMessage({ error: error instanceof Error ? error.message : "CSV parse failed" }); }
};
