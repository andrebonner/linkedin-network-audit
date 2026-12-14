import { useState } from "react";
import type { AdTargetingRecord } from "../domain/types";

const numbers = new Intl.NumberFormat();

export default function AdTargeting({ records }: { records: AdTargetingRecord[] }) {
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const categories = records.flatMap(({ src, row, categories }) =>
    categories.map((category) => ({ ...category, src, row })),
  );
  const shown = categories
    .map((category) => ({
      ...category,
      values: category.name.toLowerCase().includes(search)
        ? category.values
        : category.values.filter((value) => value.toLowerCase().includes(search)),
    }))
    .filter(({ values }) => values.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <p className="dash-subtitle">Review the categories and values listed in your LinkedIn ad targeting export.</p>
      <div className="dash-filters">
        <label>
          Search targeting categories or values
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      <p className="dash-result" role="status">
        {numbers.format(shown.length)} of {numbers.format(categories.length)} categories
      </p>
      {shown.length ? (
        <div className="ad-targeting-groups">
          {shown.map(({ name, values, src, row, columns }) => (
            <details className="ad-targeting-group" key={JSON.stringify([src, row, name])}>
              <summary>
                {name}{" "}
                <span className="ad-targeting-count">{numbers.format(values.length)} {values.length === 1 ? "value" : "values"}</span>
              </summary>
              <ul className="ad-targeting-values" aria-label={`${name} values`} tabIndex={0}>
                {values.map((value) => <li key={value}>{value}</li>)}
              </ul>
              <p className="audit-role">
                {src}, line {row} · {columns.length === 1 ? "column" : "columns"} {columns.join(", ")}
              </p>
            </details>
          ))}
        </div>
      ) : <p className="dash-empty">No categories or values match this search.</p>}
    </>
  );
}
