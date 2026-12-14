/** Parses CSV records and preserves the source line of each record. */
function parseCsv(text: string) {
  const rows: { values: string[]; row: number }[] = [];
  let values: string[] = [],
    field = "",
    quoted = false,
    line = 1,
    row = 1;

  function finishRow() {
    values.push(field);
    if (values.some((value) => value.trim())) rows.push({ values, row });
    values = [];
    field = "";
  }

  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === "\r" || char === "\n") {
      const newline = char === "\r" && text[i + 1] === "\n" ? "\r\n" : char;
      i += newline.length - 1;
      line++;
      if (quoted) field += newline;
      else {
        finishRow();
        row = line;
      }
    } else if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field === "") quoted = true;
    else if (char === ",") {
      values.push(field);
      field = "";
    } else field += char;
  }
  if (quoted) throw new Error("Unterminated quoted field.");
  finishRow();
  return rows;
}

export interface CsvRow {
  row: number;
  get: (key: string) => string;
  hasOnly: (key: string) => boolean;
  fields: () => { name: string; value: string; column: number }[];
}

export function table(
  text: string,
  required: string[],
): { rows: CsvRow[] } | null {
  const records = parseCsv(text);
  if (!records.length) return { rows: [] };
  for (let i = 0; i < Math.min(records.length, 10); i++) {
    const names = records[i].values.map((value) => value.trim());
    const headers = names.map((name) => name.toLowerCase());
    if (required.every((header) => headers.includes(header))) {
      return {
        rows: records.slice(i + 1).map(({ values, row }) => ({
          row,
          get: (key: string) => (values[headers.indexOf(key)] ?? "").trim(),
          hasOnly: (key: string) =>
            values.every(
              (value, index) => !value.trim() || headers[index] === key,
            ),
          fields: () =>
            names.map((name, index) => ({
              name,
              value: (values[index] ?? "").trim(),
              column: index + 1,
            })),
        })),
      };
    }
  }
  return null;
}
