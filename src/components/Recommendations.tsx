import { useState } from "react";
import { profileHref } from "../domain/normalize";
import {
  recommendationCandidates,
  recommendationKey,
} from "../domain/recommendations";
import type { Recommendation, Snapshot } from "../domain/types";

const dates = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeZone: "UTC",
});
const directions = { received: "Received", given: "Given" } as const;
type DirectionFilter = Recommendation["direction"] | "all";

export function RecommendationDetails({ item }: { item: Recommendation }) {
  const role = [item.title, item.company].filter(Boolean).join(" · ");
  return (
    <div className="recommendation-details">
      <p className="recommendation-meta">
        <span className="file-status">{directions[item.direction]}</span>
        {item.date && (
          <time dateTime={item.date}>{dates.format(new Date(item.date))}</time>
        )}
        {item.status && <span>{item.status}</span>}
      </p>
      {role && <p className="dash-subtitle">{role}</p>}
      <p className="audit-role">
        {item.src}, line {item.row}
      </p>
      {item.text && (
        <details>
          <summary>Read recommendation</summary>
          <p className="record-body">{item.text}</p>
        </details>
      )}
    </div>
  );
}

export default function Recommendations({
  snapshot,
  disabled,
  onLink,
}: {
  snapshot: Snapshot;
  disabled: boolean;
  onLink: (recommendation: string, profile: string | null) => void;
}) {
  const [filter, setFilter] = useState<DirectionFilter>("all");
  const records = snapshot.recommendations;
  const people = new Map(snapshot.people.map((person) => [person.key, person]));
  const shown = (records ?? [])
    .filter(({ direction }) => filter === "all" || filter === direction)
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  const unavailable = snapshot.report.filter(
    ({ dataset, status }) =>
      (dataset === "Recommendations received" ||
        dataset === "Recommendations given") &&
      (status === "missing" || status === "unreadable"),
  );
  function updateLink(
    button: HTMLButtonElement,
    key: string,
    profile: string | null,
  ) {
    button.closest<HTMLElement>(".recommendation-linking")?.focus();
    onLink(key, profile);
  }

  return (
    <section
      className="dash-panel audit-panel"
      aria-labelledby="recommendations-title"
    >
      <div className="audit-heading">
        <h2 id="recommendations-title">Recommendations</h2>
        <p className="dash-subtitle">
          Confirm a connection to show a recommendation in their review.
          Suggestions use exact names, so check the profile before confirming.
        </p>
      </div>
      {!records ? (
        <p className="dash-notice">
          Reimport your LinkedIn ZIP to include the recommendations in this
          snapshot.
        </p>
      ) : (
        <>
          {unavailable.length > 0 && (
            <p className="recommendation-warning import-warning">
              {unavailable
                .map(({ dataset, status }) => `${dataset} (${status})`)
                .join(" · ")}
            </p>
          )}
          <nav className="dataset-nav" aria-label="Filter recommendations">
            {(["all", "received", "given"] as const).map((direction) => (
              <button
                key={direction}
                aria-pressed={filter === direction}
                onClick={() => setFilter(direction)}
              >
                {direction === "all" ? "All" : directions[direction]} (
                {direction === "all"
                  ? records.length
                  : records.filter((item) => item.direction === direction)
                      .length}
                )
              </button>
            ))}
          </nav>
          {shown.length ? (
            <ul className="dash-records recommendation-list">
              {shown.map((item) => {
                const key = recommendationKey(item);
                const linked = item.linkedProfile
                  ? people.get(item.linkedProfile)
                  : undefined;
                const confirmedProfile = linked
                  ? profileHref(linked.key)
                  : null;
                const candidates = linked
                  ? []
                  : recommendationCandidates(item, snapshot.people);
                return (
                  <li key={key}>
                    <h3>{item.name || "Unnamed recommendation"}</h3>
                    <RecommendationDetails item={item} />
                    <div className="recommendation-linking" tabIndex={-1}>
                      <p role="status">
                        {linked
                          ? `Linked to ${linked.name}`
                          : candidates.length
                            ? `${candidates.length} possible ${candidates.length === 1 ? "connection" : "connections"}`
                            : "No connection with this exact name and a profile URL."}
                      </p>
                      {linked ? (
                        <div className="inline-actions">
                          {confirmedProfile && (
                            <a
                              href={confirmedProfile}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {linked.key}
                            </a>
                          )}
                          <button
                            disabled={disabled}
                            onClick={({ currentTarget }) =>
                              updateLink(currentTarget, key, null)
                            }
                          >
                            Remove link
                          </button>
                        </div>
                      ) : (
                        candidates.length > 0 && (
                          <ul className="recommendation-candidates">
                            {candidates.map((person) => {
                              const profile = profileHref(person.key);
                              const role = [person.title, person.company]
                                .filter(Boolean)
                                .join(" · ");
                              return (
                                <li key={person.key}>
                                  <div>
                                    <strong>{person.name}</strong>
                                    {role && (
                                      <p className="dash-subtitle">{role}</p>
                                    )}
                                    {profile && (
                                      <a
                                        href={profile}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                      >
                                        {person.key}
                                      </a>
                                    )}
                                  </div>
                                  <button
                                    disabled={disabled}
                                    aria-label={`Confirm ${person.name} (${person.key})`}
                                    onClick={({ currentTarget }) =>
                                      updateLink(currentTarget, key, person.key)
                                    }
                                  >
                                    Confirm connection
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="dash-empty">
              No {filter === "all" ? "" : `${filter} `}recommendations in this
              snapshot.
            </p>
          )}
        </>
      )}
    </section>
  );
}
