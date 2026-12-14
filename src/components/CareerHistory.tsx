import { useMemo, useState } from "react";
import { careerDate } from "../domain/normalize";
import type { Snapshot } from "../domain/types";
import CareerCauses from "./CareerCauses";
import CareerProfile from "./CareerProfile";

const numbers = new Intl.NumberFormat();
const days = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeZone: "UTC",
});
const months = new Intl.DateTimeFormat(undefined, {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const sections = {
  positions: {
    title: "Positions",
    item: "position",
    countLabel: "Positions",
    groupLabel: "Employers",
    search: "Search by title, company, or location",
    description: "Read role description",
  },
  projects: {
    title: "Projects",
    item: "project",
    countLabel: "Projects",
    groupLabel: "With a start date",
    search: "Search by project title or description",
    description: "Read project description",
  },
  education: {
    title: "Education",
    item: "education record",
    countLabel: "Education records",
    groupLabel: "Institutions",
    search: "Search by school, degree, or activity",
    description: "Read education notes",
  },
  volunteering: {
    title: "Volunteering",
    item: "volunteer role",
    countLabel: "Volunteer roles",
    groupLabel: "Organizations",
    search: "Search by role, organization, or cause",
    description: "Read volunteer role description",
  },
} as const;
type TimelineSection = keyof typeof sections;
type CareerSection = TimelineSection | "causes" | "profile";
type TimelineEntry = NonNullable<Snapshot[TimelineSection]>[number];
type TimelineOrder = "newest" | "oldest";
const sectionKeys: CareerSection[] = [
  ...(Object.keys(sections) as TimelineSection[]),
  "causes",
  "profile",
];

function entryDetails(entry: TimelineEntry) {
  if ("company" in entry) {
    return {
      heading: entry.title,
      subtitle: [entry.company, entry.location].filter(Boolean).join(" · "),
      affiliation: entry.company,
      searchFields: [entry.title, entry.company, entry.location],
    };
  }
  if ("school" in entry) {
    return {
      heading: entry.school || entry.title,
      subtitle: entry.school ? entry.title : "",
      affiliation: entry.school,
      searchFields: [entry.school, entry.title, entry.activities],
    };
  }
  if ("organization" in entry) {
    return {
      heading: entry.title || entry.organization,
      subtitle: [entry.title ? entry.organization : "", entry.cause]
        .filter(Boolean)
        .join(" · "),
      affiliation: entry.organization,
      searchFields: [entry.title, entry.organization, entry.cause],
    };
  }
  return {
    heading: entry.title,
    subtitle: "",
    affiliation: "",
    searchFields: [entry.title, entry.description],
  };
}

function RecordedDate({
  date,
  written,
  empty,
}: {
  date: string | null;
  written: string;
  empty: string;
}) {
  if (!date) return <>{written || empty}</>;
  if (date.length === 4) return <time dateTime={date}>{date}</time>;
  const label =
    date.length === 7
      ? months.format(new Date(`${date}-01T00:00:00Z`))
      : days.format(new Date(`${date}T00:00:00Z`));
  return <time dateTime={date}>{label}</time>;
}

export default function CareerHistory({ snapshot }: { snapshot: Snapshot }) {
  const [section, setSection] = useState<CareerSection>(
    () =>
      sectionKeys.find(
        (key) =>
          snapshot[key]?.length ||
          (key === "profile" && snapshot.profileSummaries?.length),
      ) ?? "positions",
  );
  const [order, setOrder] = useState<TimelineOrder>("newest");

  return (
    <section className="dash-panel audit-panel" aria-labelledby="career-title">
      <div className="audit-heading">
        <h2 id="career-title">Career history</h2>
        <p className="dash-subtitle">
          Browse profile details, career history, and supported causes from
          your LinkedIn export.
        </p>
      </div>
      <nav className="dataset-nav" aria-label="Career datasets">
        {sectionKeys.map((key) => (
          <button
            key={key}
            aria-pressed={section === key}
            onClick={() => setSection(key)}
          >
            {key === "causes"
              ? "Causes"
              : key === "profile"
                ? "Profile"
                : sections[key].title}
          </button>
        ))}
      </nav>
      {section === "causes" ? (
        <CareerCauses snapshot={snapshot} />
      ) : section === "profile" ? (
        <CareerProfile snapshot={snapshot} />
      ) : (
        <CareerTimeline
          key={section}
          snapshot={snapshot}
          section={section}
          order={order}
          onOrderChange={setOrder}
        />
      )}
    </section>
  );
}

function CareerTimeline({
  snapshot,
  section,
  order,
  onOrderChange,
}: {
  snapshot: Snapshot;
  section: TimelineSection;
  order: TimelineOrder;
  onOrderChange: (order: TimelineOrder) => void;
}) {
  const [query, setQuery] = useState("");
  const {
    title,
    item,
    countLabel,
    groupLabel,
    search: searchLabel,
    description,
  } = sections[section];
  const plural = `${item}s`;
  const entries = snapshot[section];
  const dated = useMemo(
    () =>
      (entries ?? []).map((entry) => ({
        entry,
        ...entryDetails(entry),
        start: careerDate(entry.startedOn),
        finish: careerDate(entry.finishedOn),
      })),
    [entries],
  );
  const search = query.trim().toLowerCase();
  const shown = dated
    .filter(({ searchFields }) =>
      searchFields.some((field) => field.toLowerCase().includes(search)),
    )
    .sort((a, b) => {
      if (!a.start || !b.start) return Number(!a.start) - Number(!b.start);
      return order === "newest"
        ? b.start.localeCompare(a.start)
        : a.start.localeCompare(b.start);
    });
  const affiliations = new Set(
    dated
      .map(({ affiliation }) => affiliation.toLowerCase().replace(/\s+/g, " "))
      .filter(Boolean),
  );
  const groupCount =
    section === "projects"
      ? dated.filter(({ start }) => !!start).length
      : affiliations.size;
  const withoutEnd =
    entries?.filter(
      ({ finishedOn }) => !finishedOn || /^present$/i.test(finishedOn),
    ).length ?? 0;
  const status = snapshot.report.find(
    ({ dataset }) => dataset === title,
  )?.status;
  const emptyMessage = !entries
    ? `Reimport your LinkedIn ZIP to include ${plural}.`
    : status === "missing"
      ? `The ZIP did not include ${title}.csv.`
      : status === "unreadable"
        ? `${title}.csv could not be read.`
        : status === "empty"
          ? `${title}.csv contained headers only.`
          : `No usable ${item} records in this snapshot.`;

  if (!entries?.length) return <p className="dash-notice">{emptyMessage}</p>;

  return (
    <>
      <dl className="import-summary career-summary">
        <div>
          <dt>{countLabel}</dt>
          <dd>{numbers.format(entries.length)}</dd>
        </div>
        <div>
          <dt>{groupLabel}</dt>
          <dd>{numbers.format(groupCount)}</dd>
        </div>
        <div>
          <dt>No end date</dt>
          <dd>{numbers.format(withoutEnd)}</dd>
        </div>
      </dl>
      <div className="dash-filters">
        <label>
          {searchLabel}
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label>
          Sort by start date
          <select
            value={order}
            onChange={(event) =>
              onOrderChange(
                event.target.value === "oldest" ? "oldest" : "newest",
              )
            }
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </label>
      </div>
      <p className="dash-result" role="status">
        {numbers.format(shown.length)} of {numbers.format(entries.length)}{" "}
        {plural}
      </p>
      {shown.length ? (
        <ol className="career-timeline">
          {shown.map(({ entry, heading, subtitle, start, finish }) => (
            <li className="career-entry" key={entry.row}>
              <h3>{heading || `Untitled ${item}`}</h3>
              {subtitle && <p className="dash-subtitle">{subtitle}</p>}
              <dl className="connection-fields">
                <div>
                  <dt>{section === "education" ? "Start date" : "Started"}</dt>
                  <dd>
                    <RecordedDate
                      date={start}
                      written={entry.startedOn}
                      empty="No start date recorded"
                    />
                  </dd>
                </div>
                <div>
                  <dt>{section === "education" ? "End date" : "Finished"}</dt>
                  <dd>
                    <RecordedDate
                      date={finish}
                      written={entry.finishedOn}
                      empty="No end date recorded"
                    />
                  </dd>
                </div>
              </dl>
              {"url" in entry && entry.url && (
                <a
                  className="career-project-link"
                  href={entry.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open project link
                </a>
              )}
              <p className="audit-role">
                {entry.src}, line {entry.row}
              </p>
              {entry.description && (
                <details className="career-description">
                  <summary>{description}</summary>
                  <p className="record-body">{entry.description}</p>
                </details>
              )}
              {"activities" in entry && entry.activities && (
                <details className="career-description">
                  <summary>Read education activities</summary>
                  <p className="record-body">{entry.activities}</p>
                </details>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="dash-empty">No {plural} match this search.</p>
      )}
    </>
  );
}
