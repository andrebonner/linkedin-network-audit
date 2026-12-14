import { useState } from "react";
import { BUCKETS, evidenceLabels, type AuditRow } from "../domain/audit";
import { profileHref } from "../domain/normalize";
import { recommendationKey } from "../domain/recommendations";
import type { ConnectionNote, Mark, Recommendation } from "../domain/types";
import ConnectionNoteDetails from "./ConnectionNoteDetails";
import { RecommendationDetails } from "./Recommendations";

export const markLabels: Record<Mark, string> = {
  keep: "Keep",
  review: "Review",
  remove: "Remove",
};

export default function ReviewTable({
  rows,
  linkedRecommendations,
  notesByProfile,
  marks,
  disabled,
  selected,
  onSelect,
  onMark,
}: {
  rows: AuditRow[];
  linkedRecommendations: ReadonlyMap<string, Recommendation[]>;
  notesByProfile: ReadonlyMap<string, ConnectionNote[]>;
  marks: Record<string, Mark>;
  disabled: boolean;
  selected: Set<string>;
  onSelect: (key: string, checked: boolean) => void;
  onMark: (key: string, mark: Mark | "") => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  if (!rows.length)
    return <p className="dash-empty">No connections match these filters.</p>;
  return (
    <div className="import-table audit-table">
      <table role="table" aria-label="Connection review list">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">
              Select
            </th>
            <th role="columnheader" scope="col">
              Connection
            </th>
            <th role="columnheader" scope="col">
              Activity category
            </th>
            <th role="columnheader" scope="col">
              Latest evidence
            </th>
            <th role="columnheader" scope="col">
              Review mark
            </th>
          </tr>
        </thead>
        {rows.map((row) => {
          const { person, evidence, counts } = row;
          const open = expanded === person.key;
          const profile = profileHref(person.key);
          const recommendations = linkedRecommendations.get(person.key);
          const notes = notesByProfile.get(person.key);
          const category = BUCKETS.find(({ k }) => k === row.bucket);
          const connectionSource =
            person.source ?? evidence.find(({ kind }) => kind === "connected");
          const source =
            evidence.find(
              ({ date, kind }) => date === row.last && kind !== "connected",
            ) ??
            (connectionSource?.date === row.last
              ? connectionSource
              : undefined);
          const activity = open
            ? evidence.filter(({ kind }) => kind !== "connected")
            : [];
          return (
            <tbody key={person.key} role="rowgroup">
              <tr
                role="row"
                className="audit-person"
                data-selected={selected.has(person.key)}
              >
                <td role="cell" className="select-person">
                  <input
                    type="checkbox"
                    aria-label={`Select ${person.name}`}
                    checked={selected.has(person.key)}
                    disabled={disabled}
                    onChange={(event) =>
                      onSelect(person.key, event.target.checked)
                    }
                  />
                </td>
                <th role="rowheader" scope="row" className="person-name">
                  {person.name}
                  <span className="audit-role">
                    {[person.title, person.company].filter(Boolean).join(" · ")}
                  </span>
                </th>
                <td role="cell" className="person-category">
                  <span className={`bucket-label bucket-${row.bucket}`}>
                    {category?.label}
                  </span>
                  {row.bucket === "stale" && (
                    <span className="audit-role">Evidence before cutoff</span>
                  )}
                </td>
                <td role="cell" className="person-evidence">
                  {row.last ? (
                    <time dateTime={row.last}>{row.last}</time>
                  ) : (
                    <span className="audit-role">No dated evidence</span>
                  )}
                  {source && (
                    <span className="audit-role">
                      {source.src}, line {source.row}
                    </span>
                  )}
                  <button
                    className="text-button"
                    aria-expanded={open}
                    aria-label={`${open ? "Hide" : "View"} evidence for ${person.name}`}
                    onClick={() => setExpanded(open ? null : person.key)}
                  >
                    {open ? "Hide evidence" : "View evidence"}
                  </button>
                </td>
                <td role="cell" className="person-mark">
                  <select
                    aria-label={`Mark ${person.name}`}
                    disabled={disabled}
                    value={marks[person.key] ?? ""}
                    onChange={(event) =>
                      onMark(person.key, event.target.value as Mark | "")
                    }
                  >
                    <option value="">Unmarked</option>
                    {(Object.keys(markLabels) as Mark[]).map((value) => (
                      <option key={value} value={value}>
                        {markLabels[value]}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
              {open && (
                <tr role="row">
                  <td role="cell" colSpan={5} className="audit-evidence">
                    {category && (
                      <p>
                        <strong>{category.label}.</strong>{" "}
                        {category.description}
                      </p>
                    )}
                    <p className="audit-activity-counts">
                      <span>
                        {counts.message}{" "}
                        {counts.message === 1 ? "message" : "messages"}
                      </span>
                      <span>
                        {counts.invite}{" "}
                        {counts.invite === 1 ? "invitation" : "invitations"}
                      </span>
                      <span>
                        {counts.endorsement}{" "}
                        {counts.endorsement === 1
                          ? "endorsement"
                          : "endorsements"}
                      </span>
                    </p>
                    {person.connectedOn && (
                      <p>
                        Connected on{" "}
                        <time dateTime={person.connectedOn}>
                          {person.connectedOn}
                        </time>
                        {connectionSource && (
                          <>
                            {" "}
                            · {connectionSource.src}, line{" "}
                            {connectionSource.row}
                          </>
                        )}
                      </p>
                    )}
                    {profile && (
                      <a
                        href={profile}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open LinkedIn profile
                      </a>
                    )}
                    {activity.length ? (
                      <ul>
                        {activity
                          .sort((a, b) => b.date.localeCompare(a.date))
                          .map((item, index) => (
                            <li key={index}>
                              <time dateTime={item.date}>{item.date}</time> ·{" "}
                              {evidenceLabels[item.kind]} · {item.src}, line{" "}
                              {item.row}
                            </li>
                          ))}
                      </ul>
                    ) : (
                      <p>
                        No matched activity records. Personal interactions and
                        activity outside this audit can still matter when you
                        decide.
                      </p>
                    )}
                    {recommendations?.length ? (
                      <section
                        className="audit-recommendations"
                        aria-label="Confirmed recommendations"
                      >
                        <h3>Confirmed recommendations</h3>
                        {recommendations.map((item) => (
                          <RecommendationDetails
                            key={recommendationKey(item)}
                            item={item}
                          />
                        ))}
                      </section>
                    ) : null}
                    {notes?.length ? (
                      <section className="audit-notes" aria-label="Connection notes">
                        <h3>Connection notes</h3>
                        {notes.map((note) => (
                          <ConnectionNoteDetails
                            key={JSON.stringify([note.src, note.row])}
                            note={note}
                          />
                        ))}
                      </section>
                    ) : null}
                  </td>
                </tr>
              )}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
