import type { ReactNode, Ref } from "react";
import type { ArchiveJob, Snapshot } from "../domain/types";
import SavedJobAlerts from "./SavedJobAlerts";

export type JobDataset = "applications" | "savedJobs";

const number = new Intl.NumberFormat();
const dates = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeZone: "UTC",
});
const list = new Intl.ListFormat(undefined, { type: "conjunction" });
const labels = {
  applications: "Job applications",
  savedJobs: "Saved jobs",
} as const;

function linkedinListingId({ url }: ArchiveJob) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (
      parsed.hostname !== "linkedin.com" &&
      !parsed.hostname.endsWith(".linkedin.com")
    )
      return null;
    return (
      /^\/jobs\/view\/(?:[^/]+-)?(\d+)\/?$/i.exec(parsed.pathname)?.[1] ?? null
    );
  } catch {
    return null;
  }
}

function formatLabel(value: string) {
  if (!/^[A-Z][A-Z0-9_ -]*$/.test(value)) return value;
  return value[0] + value.slice(1).toLowerCase().replace(/_/g, " ");
}

function sourceSummary(snapshot: Snapshot, dataset: string) {
  const status = snapshot.report.find((row) => row.dataset === dataset)?.status;
  if (status === "missing") return "The export did not include this file.";
  if (status === "unreadable") return "The file could not be read.";
  if (status === "empty") return "The file contained headers only.";
  return "No usable records in this file.";
}

export default function JobsOverview({
  snapshot,
  onBrowse,
  applicationTrend,
  headingRef,
}: {
  snapshot: Snapshot;
  onBrowse: (dataset: JobDataset) => void;
  applicationTrend: ReactNode;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { archive, jobs } = snapshot;
  const applications = archive?.applications ?? [];
  const savedJobs = archive?.savedJobs ?? [];
  const appliedWithId = applications
    .map(linkedinListingId)
    .filter((id) => id !== null);
  const submitted = new Set(appliedWithId);
  const savedWithId = savedJobs
    .map(linkedinListingId)
    .filter((id) => id !== null);
  const overlap = savedWithId.filter((id) => submitted.has(id)).length;
  const canCompare = snapshot.report.some(
    ({ dataset, status }) =>
      dataset === "Job applications" && (status === "ok" || status === "empty"),
  );

  return (
    <div className="archive-dashboard">
      <section aria-labelledby="jobs-title">
        <div className="audit-heading">
          <h2 id="jobs-title" ref={headingRef} tabIndex={-1}>
            Jobs
          </h2>
          <p className="dash-subtitle">
            Review the jobs you applied to, the listings you saved, and your job
            seeker settings.
          </p>
        </div>
        <div className="dash-metrics job-metrics">
          {(["applications", "savedJobs"] as const).map((dataset) => (
            <button
              key={dataset}
              className="dash-panel metric"
              onClick={() => onBrowse(dataset)}
            >
              <span>{labels[dataset]}</span>
              <strong>
                {archive ? number.format(archive[dataset].length) : "—"}
              </strong>
              <span className="metric-arrow" aria-hidden="true">
                ↗
              </span>
            </button>
          ))}
        </div>
      </section>
      <div className="jobs-layout">
        {applicationTrend}
        <section
          className="dash-panel detail"
          aria-labelledby="saved-overlap-title"
        >
          <h3 id="saved-overlap-title">
            Saved listings in application history
          </h3>
          {savedWithId.length && canCompare ? (
            <>
              <p className="job-count">
                <strong>
                  {number.format(overlap)} of{" "}
                  {number.format(savedWithId.length)}
                </strong>{" "}
                saved listings with a LinkedIn job ID also appear in the
                imported applications.
              </p>
              <p className="dash-subtitle">
                The comparison uses the listing ID from the exported job links.
              </p>
              {savedWithId.length < savedJobs.length && (
                <p className="dash-subtitle">
                  {number.format(savedJobs.length - savedWithId.length)} saved
                  records have no comparable LinkedIn job ID.
                </p>
              )}
              {appliedWithId.length < applications.length && (
                <p className="dash-subtitle">
                  {number.format(appliedWithId.length)} of{" "}
                  {number.format(applications.length)} application records have
                  a comparable LinkedIn job ID.
                </p>
              )}
            </>
          ) : (
            <p className="dash-notice">
              {savedWithId.length
                ? "Application records are unavailable for comparison."
                : savedJobs.length
                  ? "The saved job links contain no LinkedIn job IDs."
                  : "No saved job records in this snapshot."}
            </p>
          )}
        </section>
      </div>
      {jobs ? (
        <>
          <SavedJobAlerts
            alerts={jobs.alerts}
            status={
              snapshot.report.find(
                ({ dataset }) => dataset === "Saved job alerts",
              )?.status
            }
          />
          <div className="jobs-layout">
            <section
              className="dash-panel detail"
              aria-labelledby="job-preferences-title"
            >
              <h3 id="job-preferences-title">Job seeker preferences</h3>
              {jobs.preferences.length ? (
                <ul className="dash-records job-records">
                  {jobs.preferences.map((item) => {
                    const preferences = [
                      ["Preferred titles", item.titles],
                      ["Locations", item.locations],
                      ["Job types", item.employmentTypes.map(formatLabel)],
                      ["Industries", item.industries],
                      ["Company sizes", item.companySizes],
                    ] as const;
                    return (
                      <li key={item.row}>
                        <dl className="job-fields">
                          {preferences
                            .filter(([, values]) => values.length)
                            .map(([label, values]) => (
                              <div key={label}>
                                <dt>{label}</dt>
                                <dd>{list.format(values)}</dd>
                              </div>
                            ))}
                          {item.openToRecruiters !== null && (
                            <div>
                              <dt>Open to recruiters</dt>
                              <dd>{item.openToRecruiters ? "Yes" : "No"}</dd>
                            </div>
                          )}
                        </dl>
                        <p className="audit-role">
                          {item.src}, line {item.row}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="dash-notice">
                  {sourceSummary(snapshot, "Job seeker preferences")}
                </p>
              )}
            </section>
            <section
              className="dash-panel detail"
              aria-labelledby="saved-answers-title"
            >
              <h3 id="saved-answers-title">Saved application answers</h3>
              {jobs.savedAnswers ? (
                <>
                  <p className="job-count">
                    <strong>
                      {number.format(jobs.savedAnswers.answered)} of{" "}
                      {number.format(jobs.savedAnswers.questions)}
                    </strong>{" "}
                    questions have a saved answer.
                  </p>
                  <p className="dash-subtitle">
                    The app saves only the counts from this file.
                  </p>
                </>
              ) : (
                <p className="dash-notice">
                  {sourceSummary(snapshot, "Saved application answers")}
                </p>
              )}
            </section>
          </div>
          <section
            className="dash-panel detail"
            aria-labelledby="job-postings-title"
          >
            <h3 id="job-postings-title">Your online job postings</h3>
            {jobs.postings.length ? (
              <ul className="dash-records job-records">
                {jobs.postings.map((item) => {
                  const details = [
                    formatLabel(item.employmentType),
                    item.location,
                    formatLabel(item.seniority),
                    item.industry,
                  ].filter(Boolean);
                  const postingDates = [
                    ["Created", item.createdOn],
                    ["Listed", item.listedOn],
                    ["Closed", item.closedOn],
                    ["Expires", item.expiresOn],
                  ] as const;
                  return (
                    <li key={item.row}>
                      <div className="record-heading">
                        <h4>{item.title || "Untitled job"}</h4>
                        {item.state && (
                          <span className="file-status">
                            {formatLabel(item.state)}
                          </span>
                        )}
                      </div>
                      {item.company && <p>{item.company}</p>}
                      {details.length > 0 && (
                        <p className="dash-subtitle">{details.join(" · ")}</p>
                      )}
                      <dl className="connection-fields">
                        {postingDates.map(
                          ([label, date]) =>
                            date && (
                              <div key={label}>
                                <dt>{label}</dt>
                                <dd>
                                  <time dateTime={date}>
                                    {dates.format(new Date(date))}
                                  </time>
                                </dd>
                              </div>
                            ),
                        )}
                      </dl>
                      <p className="audit-role">
                        {item.src}, line {item.row}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="dash-notice">
                {sourceSummary(snapshot, "Online job postings")}
              </p>
            )}
          </section>
        </>
      ) : (
        <p className="dash-notice">
          Reimport the LinkedIn ZIP to see job alerts, job seeker preferences,
          online postings, and saved answer counts.
        </p>
      )}
    </div>
  );
}
