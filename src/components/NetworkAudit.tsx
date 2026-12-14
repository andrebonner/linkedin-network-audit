import { useMemo, useRef, useState } from "react";
import { audit, auditCutoff, BUCKETS, type Bucket } from "../domain/audit";
import type {
  ConnectionNote,
  Mark,
  Recommendation,
  Snapshot,
} from "../domain/types";
import ReviewTable, { markLabels } from "./ReviewTable";

const pageSize = 25;
const numbers = new Intl.NumberFormat();
const dates = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const evidenceDatasets = new Set([
  "Connections",
  "Messages",
  "Invitations",
  "Endorsements received",
  "Endorsements given",
]);
const markOptions = Object.entries(markLabels) as [Mark, string][];
const csvCell = (value: string) => {
  const safe = /^[\s]*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return `"${safe.replace(/"/g, '""')}"`;
};

export default function NetworkAudit({
  snapshot,
  marks,
  disabled,
  onMark,
}: {
  snapshot: Snapshot;
  marks: Record<string, Mark>;
  disabled: boolean;
  onMark: (keys: string[], mark: Mark | "") => Promise<boolean>;
}) {
  const [bucket, setBucket] = useState<Bucket | "all">("all");
  const [years, setYears] = useState(3);
  const [query, setQuery] = useState("");
  const [markFilter, setMarkFilter] = useState<
    Mark | "unmarked" | "marked" | ""
  >("");
  const [sort, setSort] = useState("oldest");
  const [page, setPage] = useState(0);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [bulkMark, setBulkMark] = useState<Mark | "" | "clear">("");
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const rows = useMemo(() => audit(snapshot, years), [snapshot, years]);
  const linkedRecommendations = useMemo(() => {
    const byProfile = new Map<string, Recommendation[]>();
    for (const record of snapshot.recommendations ?? []) {
      if (!record.linkedProfile) continue;
      const items = byProfile.get(record.linkedProfile) ?? [];
      items.push(record);
      byProfile.set(record.linkedProfile, items);
    }
    return byProfile;
  }, [snapshot.recommendations]);
  const notes = snapshot.archive?.notes;
  const notesByProfile = useMemo(() => {
    const byProfile = new Map<string, ConnectionNote[]>();
    for (const note of notes ?? []) {
      if (!note.profileKey) continue;
      const entries = byProfile.get(note.profileKey) ?? [];
      entries.push(note);
      byProfile.set(note.profileKey, entries);
    }
    return byProfile;
  }, [notes]);
  const cutoff = auditCutoff(snapshot.importedAt, years);
  const counts = useMemo(() => {
    const totals = {
      never: 0,
      endorsement: 0,
      stale: 0,
      recent: 0,
      unlinked: 0,
    };
    for (const row of rows) totals[row.bucket]++;
    return totals;
  }, [rows]);
  const marked = useMemo(
    () => rows.filter(({ person }) => marks[person.key]),
    [rows, marks],
  );
  const markCounts = { keep: 0, review: 0, remove: 0 };
  for (const { person } of marked) markCounts[marks[person.key]]++;
  const unavailable = snapshot.report.filter(
    ({ dataset, status }) => evidenceDatasets.has(dataset) && status !== "ok",
  );
  const suggestedBucket = BUCKETS.find(
    ({ k }) =>
      (k === "never" || k === "endorsement" || k === "stale") && counts[k],
  );
  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return rows
      .filter(({ person, bucket: category }) => {
        if (bucket !== "all" && category !== bucket) return false;
        const mark = marks[person.key];
        if (
          markFilter === "marked"
            ? !mark
            : markFilter === "unmarked"
              ? !!mark
              : markFilter && mark !== markFilter
        )
          return false;
        return [person.name, person.company, person.title].some((value) =>
          value.toLowerCase().includes(search),
        );
      })
      .sort((a, b) => {
        const byName = a.person.name.localeCompare(b.person.name);
        if (sort === "name") return byName;
        if (!a.last || !b.last)
          return Number(!a.last) - Number(!b.last) || byName;
        return (
          (sort === "oldest"
            ? a.last.localeCompare(b.last)
            : b.last.localeCompare(a.last)) || byName
        );
      });
  }, [rows, bucket, query, markFilter, sort, marks]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages - 1);
  const pageRows = filtered.slice(
    currentPage * pageSize,
    (currentPage + 1) * pageSize,
  );
  const selectedKeys = pageRows
    .map(({ person }) => person.key)
    .filter((key) => selection.has(key));
  const pageSelected =
    pageRows.length > 0 && selectedKeys.length === pageRows.length;

  function goToPage(nextPage: number) {
    setPage(nextPage);
    setSelection(new Set());
    setBulkMark("");
  }

  function showReview(
    nextBucket: Bucket | "all",
    nextMarkFilter: typeof markFilter,
  ) {
    setBucket(nextBucket);
    setMarkFilter(nextMarkFilter);
    setQuery("");
    goToPage(0);
    reviewHeading.current?.focus();
  }

  async function applyBulkMark() {
    if (!selectedKeys.length || !bulkMark) return;
    if (await onMark(selectedKeys, bulkMark === "clear" ? "" : bulkMark)) {
      setSelection(new Set());
      setBulkMark("");
    }
  }

  function exportCsv() {
    const lines = marked.map(({ person, last }) =>
      [person.name, person.company, person.title, last, marks[person.key]]
        .map(csvCell)
        .join(","),
    );
    const url = URL.createObjectURL(
      new Blob(
        [["Name,Company,Title,Last evidence,Mark", ...lines].join("\r\n")],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "review-list.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="audit-flow">
      <section className="dash-panel audit-panel" aria-labelledby="audit-title">
        <div className="panel-heading audit-heading">
          <div>
            <h2 id="audit-title">Connection activity</h2>
            <p className="dash-subtitle">
              {numbers.format(rows.length)} connections across five categories ·
              Imported{" "}
              <time dateTime={snapshot.importedAt}>
                {dates.format(new Date(snapshot.importedAt))}
              </time>
            </p>
          </div>
          <label className="cutoff-control">
            Recent activity window
            <select
              value={years}
              onChange={(event) => {
                setYears(Number(event.target.value));
                goToPage(0);
              }}
              aria-describedby="audit-cutoff"
            >
              {Array.from({ length: 20 }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {index + 1} {index === 0 ? "year" : "years"}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="audit-context">
          <p id="audit-cutoff">
            Recent evidence starts on <time dateTime={cutoff}>{cutoff}</time>.
          </p>
          <p>
            This audit uses connection dates, messages, invitations, and
            endorsements. Profile views, reactions, and comments aren’t counted.
          </p>
          {unavailable.length > 0 && (
            <p className="evidence-warning">
              <strong>Evidence gaps.</strong>{" "}
              {unavailable
                .map(({ dataset, status }) => `${dataset} (${status})`)
                .join(", ")}
              .
            </p>
          )}
        </div>
        <nav className="audit-buckets" aria-label="Filter by activity category">
          {BUCKETS.map(({ k, label, description }) => (
            <button
              className="audit-bucket"
              key={k}
              aria-pressed={bucket === k}
              aria-controls={rows.length ? "connection-review" : undefined}
              disabled={!rows.length}
              onClick={() => {
                setBucket(k);
                goToPage(0);
              }}
            >
              <span className={`bucket-label bucket-${k}`}>{label}</span>
              <strong>{numbers.format(counts[k])}</strong>
              <span className="bucket-description">{description}</span>
            </button>
          ))}
        </nav>
        <details className="audit-method">
          <summary>How dates and matches are determined</summary>
          <p>
            The cutoff is calculated from the import date. The audit matches
            dated activity by profile URL and estimates the archive owner from
            the most frequent message sender.
          </p>
        </details>
        {suggestedBucket && (
          <div className="triage-start">
            <p>
              Review Never engaged, then Endorsement only, then Stale (evidence
              before the cutoff).
            </p>
            <button
              className="import-primary"
              onClick={() => showReview(suggestedBucket.k, "")}
            >
              Start with {suggestedBucket.label}
            </button>
          </div>
        )}
        {!rows.length && (
          <p className="dash-empty">
            No connections were imported. To start an audit, import an archive
            with a readable Connections.csv file.
          </p>
        )}
      </section>
      {rows.length > 0 && (
        <section
          className="dash-panel audit-panel"
          id="connection-review"
          aria-labelledby="review-title"
        >
          <div className="panel-heading review-heading">
            <div>
              <h2 id="review-title" ref={reviewHeading} tabIndex={-1}>
                Review connections
              </h2>
              <p className="dash-subtitle">
                Spot-check people you know, then mark connections as Keep,
                Review, or Remove.
              </p>
            </div>
          </div>
          <div className="audit-export">
            <div className="review-progress">
              <p aria-live="polite">
                <strong>
                  {numbers.format(marked.length)} of{" "}
                  {numbers.format(rows.length)}
                </strong>{" "}
                marked
              </p>
              <progress
                aria-label="Connections marked"
                value={marked.length}
                max={rows.length}
              />
              <p className="mark-counts">
                {markOptions.map(([value, label]) => (
                  <span key={value}>
                    {label} {numbers.format(markCounts[value])}
                  </span>
                ))}
              </p>
            </div>
            <div className="export-actions">
              <p>
                Review marks are saved here. Export your marked list and remove
                connections manually in LinkedIn.
              </p>
              <div className="inline-actions">
                <button
                  disabled={!marked.length}
                  onClick={() => showReview("all", "marked")}
                >
                  View marked
                </button>
                <button
                  className="import-primary"
                  disabled={disabled || !marked.length}
                  onClick={exportCsv}
                >
                  Export marked CSV ({numbers.format(marked.length)})
                </button>
              </div>
            </div>
          </div>
          <div className="dash-filters audit-filters">
            <label>
              Activity category
              <select
                value={bucket}
                onChange={(event) => {
                  setBucket(event.target.value as typeof bucket);
                  goToPage(0);
                }}
              >
                <option value="all">All connections</option>
                {BUCKETS.map(({ k, label }) => (
                  <option key={k} value={k}>
                    {k === "stale"
                      ? `${label} (evidence before cutoff)`
                      : label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Search connections
              <input
                type="search"
                placeholder="Name, company, or title"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  goToPage(0);
                }}
              />
            </label>
            <label>
              Review status
              <select
                value={markFilter}
                onChange={(event) => {
                  setMarkFilter(event.target.value as typeof markFilter);
                  goToPage(0);
                }}
              >
                <option value="">Any status</option>
                <option value="marked">Marked</option>
                <option value="unmarked">Unmarked</option>
                {markOptions.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Sort
              <select
                value={sort}
                onChange={(event) => {
                  setSort(event.target.value);
                  goToPage(0);
                }}
              >
                <option value="oldest">Oldest evidence first</option>
                <option value="newest">Newest evidence first</option>
                <option value="name">Name A–Z</option>
              </select>
            </label>
          </div>
          {bucket !== "all" && (
            <p className="dash-result">
              {BUCKETS.find(({ k }) => k === bucket)?.description}
            </p>
          )}
          <div className="review-toolbar">
            <p className="dash-result" aria-live="polite">
              {numbers.format(filtered.length)} of {numbers.format(rows.length)}{" "}
              connections
            </p>
            {pageRows.length > 0 && (
              <div className="inline-actions bulk-actions">
                <label>
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={pageSelected}
                    ref={(checkbox) => {
                      if (checkbox)
                        checkbox.indeterminate =
                          !!selectedKeys.length && !pageSelected;
                    }}
                    onChange={(event) =>
                      setSelection(
                        new Set(
                          event.target.checked
                            ? pageRows.map(({ person }) => person.key)
                            : [],
                        ),
                      )
                    }
                  />
                  Select this page
                </label>
                {selectedKeys.length > 0 && (
                  <>
                    <span role="status">{selectedKeys.length} selected</span>
                    <select
                      aria-label="Bulk review mark"
                      disabled={disabled}
                      value={bulkMark}
                      onChange={(event) =>
                        setBulkMark(event.target.value as typeof bulkMark)
                      }
                    >
                      <option value="">Mark selected…</option>
                      {markOptions.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                      <option value="clear">Clear marks</option>
                    </select>
                    <button
                      disabled={disabled || !bulkMark}
                      onClick={applyBulkMark}
                    >
                      Apply
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          <ReviewTable
            notesByProfile={notesByProfile}
            rows={pageRows}
            linkedRecommendations={linkedRecommendations}
            marks={marks}
            disabled={disabled}
            selected={selection}
            onSelect={(key, checked) => {
              setSelection((previous) => {
                const next = new Set(previous);
                if (checked) next.add(key);
                else next.delete(key);
                return next;
              });
            }}
            onMark={(key, value) => onMark([key], value)}
          />
          {pages > 1 && (
            <nav className="dash-pagination" aria-label="Connection pages">
              <button
                disabled={currentPage === 0}
                onClick={() => goToPage(currentPage - 1)}
              >
                Previous
              </button>
              <span>
                Page {currentPage + 1} of {pages}
              </span>
              <button
                disabled={currentPage + 1 >= pages}
                onClick={() => goToPage(currentPage + 1)}
              >
                Next
              </button>
            </nav>
          )}
        </section>
      )}
    </div>
  );
}
