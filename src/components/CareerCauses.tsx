import { useState } from "react";
import type { Snapshot } from "../domain/types";

const numbers = new Intl.NumberFormat();

export default function CareerCauses({ snapshot }: { snapshot: Snapshot }) {
  const [query, setQuery] = useState("");
  const { causes } = snapshot;
  if (!causes?.length) {
    const status = snapshot.report.find(
      ({ dataset }) => dataset === "Supported causes",
    )?.status;
    const message = !causes
      ? "Reimport your LinkedIn ZIP to include supported causes."
      : status === "missing"
        ? "The ZIP did not include Causes You Care About.csv."
        : status === "unreadable"
          ? "Causes You Care About.csv could not be read."
          : status === "empty"
            ? "Causes You Care About.csv contained headers only."
            : "No supported causes in this snapshot.";
    return <p className="dash-notice">{message}</p>;
  }

  const search = query.trim().toLowerCase();
  const shown = causes
    .filter(({ name }) => name.toLowerCase().includes(search))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <div className="dash-filters">
        <label>
          Search causes
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>
      <p className="dash-result" role="status">
        {numbers.format(shown.length)} of {numbers.format(causes.length)} causes
      </p>
      {shown.length ? (
        <ul className="dash-records" aria-label="Supported causes">
          {shown.map(({ name, row, src }) => (
            <li key={row}>
              <h3>{name}</h3>
              <p className="audit-role">
                {src}, line {row}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dash-empty">No causes match this search.</p>
      )}
    </>
  );
}
