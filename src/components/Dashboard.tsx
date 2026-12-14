import { useEffect, useMemo, useRef, useState } from "react";
import { archiveDate } from "../domain/normalize";
import type {
  ArchiveMessage,
  ArchiveReceipt,
  ConnectionNote,
  Snapshot,
  SourceRow,
} from "../domain/types";
import AdTargeting from "./AdTargeting";
import ConnectionNoteDetails from "./ConnectionNoteDetails";
import EmailAddresses from "./EmailAddresses";
import JobsOverview, { type JobDataset } from "./JobsOverview";
import PhoneNumbers from "./PhoneNumbers";
import PrivateIdentityAssets from "./PrivateIdentityAssets";
import ReceiptTotals from "./ReceiptTotals";
import Registration from "./Registration";

const recordDatasets = {
  connections: "Connections",
  messages: "Messages",
  invitations: "Invitations",
  applications: "Job applications",
  savedJobs: "Saved jobs",
  companyFollows: "Company follows",
  richMedia: "Rich media",
  events: "Events",
  receipts: "Receipts",
  notes: "Notes",
  guideMessages: "Guide messages",
  learningCoachMessages: "Learning Coach messages",
  learningRolePlayMessages: "Learning role-play messages",
} as const;
const summaryDatasets = {
  adTargeting: "Ad targeting",
  registration: "Registration",
  emailAddresses: "Email addresses",
  phoneNumbers: "Phone numbers",
  whatsAppPhoneNumbers: "WhatsApp phone numbers",
  privateIdentityAssets: "Private identity assets",
} as const;
const datasets = { ...recordDatasets, ...summaryDatasets } as const;
type RecordDataset = keyof typeof recordDatasets;
type Dataset = keyof typeof datasets;
type SummaryDataset = keyof typeof summaryDatasets;

function isSummaryDataset(dataset: Dataset): dataset is SummaryDataset {
  return dataset in summaryDatasets;
}
const messageDatasets = new Set<Dataset>([
  "messages",
  "guideMessages",
  "learningCoachMessages",
  "learningRolePlayMessages",
]);
const optionalDatasetFiles = {
  richMedia: "Rich_Media.csv",
  events: "Events.csv",
  receipts: "Receipts_v2.csv",
  adTargeting: "Ad_Targeting.csv",
  registration: "Registration.csv",
  emailAddresses: "Email Addresses.csv",
  phoneNumbers: "PhoneNumbers.csv",
  whatsAppPhoneNumbers: "Whatsapp Phone Numbers.csv",
  privateIdentityAssets: "Private_identity_asset.csv",
  notes: "Notes.csv",
  guideMessages: "guide_messages.csv",
  learningCoachMessages: "learning_coach_messages.csv",
  learningRolePlayMessages: "learning_role_play_messages.csv",
} as const;
const datasetKeys = Object.keys(datasets) as Dataset[];
const recordDatasetKeys = Object.keys(recordDatasets) as RecordDataset[];
const jobDatasets: JobDataset[] = ["applications", "savedJobs"];
const trends = ["connections", "messages", "applications"] as const;
type Trend = (typeof trends)[number];
const pageSize = 25;
const numbers = new Intl.NumberFormat();
const monthFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const monthLabel = (month: string) =>
  monthFormat.format(new Date(month + "-01T00:00:00Z"));

const sortOptions = {
  newest: "Newest first",
  oldest: "Oldest first",
  alphabetical: "A–Z",
} as const;
type Sort = keyof typeof sortOptions;

const searchLabels: Record<RecordDataset, string> = {
  connections: "Search names, companies, and titles",
  messages: "Search participants, subjects, and message text",
  invitations: "Search names and invitation text",
  applications: "Search companies and job titles",
  savedJobs: "Search companies and job titles",
  companyFollows: "Search company names",
  richMedia: "Search descriptions or upload types",
  events: "Search event names or statuses",
  receipts: "Search descriptions or currency codes",
  notes: "Search connection names or notes",
  guideMessages: "Search participants, subjects, and message text",
  learningCoachMessages: "Search participants, subjects, and message text",
  learningRolePlayMessages: "Search participants, subjects, and message text",
};

interface RecordRow {
  id: string;
  date: string | null;
  title: string;
  description?: string;
  company?: string;
  position?: string;
  timestamp?: number;
  rawDate?: string;
  subject?: string;
  conversationTitle?: string;
  body?: string;
  url?: string;
  direction?: string;
  conversation?: string;
  source?: SourceRow;
  exportedStatus?: string;
  receipt?: ArchiveReceipt;
  note?: ConnectionNote;
}

function compareDates(a: RecordRow, b: RecordRow, oldest: boolean) {
  if (!a.date || !b.date) return Number(!a.date) - Number(!b.date);
  const left = a.timestamp ?? Date.parse(a.date);
  const right = b.timestamp ?? Date.parse(b.date);
  return oldest ? left - right : right - left;
}

function directionLabel(value: string) {
  return value === "UNKNOWN"
    ? "Unknown direction"
    : value[0].toUpperCase() + value.slice(1).toLowerCase();
}

function recordsFor(snapshot: Snapshot): Record<RecordDataset, RecordRow[]> {
  const archive = snapshot.archive;
  const id = (row: { src: string; row: number }) =>
    JSON.stringify([row.src, row.row]);
  const job = (
    row: NonNullable<Snapshot["archive"]>["applications"][number],
  ) => ({
    id: id(row),
    date: row.date,
    title: row.title || row.company || "Untitled job",
    description: row.title ? row.company : undefined,
    company: row.company,
    url: row.url,
  });
  const message = (row: ArchiveMessage): RecordRow => ({
    id: id(row),
    date: row.date,
    title: row.sender || "Unknown sender",
    description: row.recipients ? `To ${row.recipients}` : undefined,
    subject: row.subject,
    conversationTitle: row.conversationTitle,
    timestamp: archiveDate(row.rawDate)?.time,
    rawDate: row.rawDate,
    body: row.content,
    conversation: row.conversationId,
  });
  const messageWithSource = (row: ArchiveMessage): RecordRow => ({
    ...message(row),
    source: row,
  });
  return {
    connections: snapshot.people.map((row) => ({
      id: row.key,
      date: row.connectedOn,
      title: row.name,
      company: row.company,
      position: row.title,
    })),
    messages: (archive?.messages ?? []).map(message),
    guideMessages: (archive?.guideMessages ?? []).map(messageWithSource),
    learningCoachMessages: (archive?.learningCoachMessages ?? []).map(
      messageWithSource,
    ),
    learningRolePlayMessages: (archive?.learningRolePlayMessages ?? []).map(
      messageWithSource,
    ),
    invitations: (archive?.invitations ?? []).map((row) => ({
      id: id(row),
      date: row.date,
      title: [row.from, row.to].filter(Boolean).join(" → ") || "Invitation",
      description: directionLabel(row.direction || "UNKNOWN"),
      direction: row.direction || "UNKNOWN",
      body: row.message,
    })),
    applications: (archive?.applications ?? []).map(job),
    savedJobs: (archive?.savedJobs ?? []).map(job),
    companyFollows: (archive?.companyFollows ?? []).map((row) => ({
      id: id(row),
      date: row.date,
      title: row.company,
    })),
    richMedia: (archive?.richMedia ?? []).map((row) => ({
      id: id(row),
      date: row.date,
      title: row.type || "Media upload",
      timestamp: row.timestamp,
      rawDate: row.rawDate,
      body: row.description,
      url: row.url,
      source: row,
    })),
    events: (archive?.events ?? []).map((row) => ({
      id: id(row),
      date: row.date,
      title: row.title || "Untitled event",
      timestamp: row.timestamp,
      rawDate: row.rawDate,
      exportedStatus: row.status,
      url: row.url,
      source: row,
    })),
    receipts: (archive?.receipts ?? []).map((row) => ({
      id: id(row),
      date: row.date,
      title: row.description || "Receipt",
      timestamp: archiveDate(row.rawDate)?.time,
      rawDate: row.rawDate,
      source: row,
      receipt: row,
    })),
    notes: (archive?.notes ?? []).map((row) => {
      const date = archiveDate(row.editedAt) ?? archiveDate(row.createdAt);
      return {
        id: id(row),
        date: date?.date ?? null,
        timestamp: date?.time,
        title: row.name || "Connection note",
        body: row.text,
        note: row,
      };
    }),
  };
}

function optionalDatasetNotice(
  snapshot: Snapshot,
  dataset: keyof typeof optionalDatasetFiles,
) {
  const label = datasets[dataset];
  const file = optionalDatasetFiles[dataset];
  if (!snapshot.archive?.[dataset])
    return `Reimport your LinkedIn ZIP to include ${label.toLowerCase()}.`;
  const status = snapshot.report.find((entry) => entry.dataset === label)?.status;
  if (status === "missing") return `The ZIP did not include ${file}.`;
  if (status === "unreadable") return `${file} could not be read.`;
  if (status === "empty") return `${file} contained headers only.`;
  return `No usable ${label.toLowerCase()} records in this snapshot.`;
}

function monthBucket(date: string | null) {
  return date ? date.slice(0, 7) : "undated";
}

function monthsFor(rows: RecordRow[]) {
  const months = new Map<string, number>();
  for (const { date } of rows) {
    if (!date) continue;
    const month = monthBucket(date);
    months.set(month, (months.get(month) ?? 0) + 1);
  }
  return months;
}

function TrendChart({
  dataset,
  counts,
  dateOnlyCounts,
  undated,
  open,
}: {
  dataset: Trend;
  counts: Map<string, number>;
  dateOnlyCounts?: Record<string, number>;
  undated: number;
  open: (dataset: Dataset, month: string) => void;
}) {
  const years = [
    ...new Set([...counts.keys()].map((month) => month.slice(0, 4))),
  ]
    .sort()
    .reverse();
  const [requestedYear, setYear] = useState("");
  const year = years.includes(requestedYear) ? requestedYear : years[0];
  const series = year
    ? Array.from({ length: 12 }, (_, index) => {
        const month = `${year}-${String(index + 1).padStart(2, "0")}`;
        return {
          month,
          count: counts.get(month) ?? 0,
          dateOnly: dateOnlyCounts?.[month] ?? 0,
        };
      })
    : [];
  const max = Math.max(
    1,
    ...series.map(({ count, dateOnly }) => count + dateOnly),
  );
  return (
    <section
      className="dash-panel trend"
      aria-label={`${datasets[dataset]} by month`}
    >
      <div className="panel-heading">
        <h3>{datasets[dataset]}</h3>
        {year && (
          <select
            aria-label={`${datasets[dataset]} chart year`}
            value={year}
            onChange={(event) => setYear(event.target.value)}
          >
            {years.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        )}
      </div>
      {year ? (
        <div className="bar-chart">
          {series.map(({ month, count, dateOnly }) => {
            const breakdown = dateOnly
              ? `${numbers.format(count)} person ${count === 1 ? "record" : "records"} and ${numbers.format(dateOnly)} date-only ${dateOnly === 1 ? "row" : "rows"}`
              : `${numbers.format(count)} records`;
            return (
              <button
                type="button"
                key={month}
                title={`${monthLabel(month)} · ${breakdown}`}
                aria-label={`${datasets[dataset]}, ${monthLabel(month)}, ${breakdown}`}
                onClick={() => open(dataset, month)}
              >
                <span className="bar-track" aria-hidden="true">
                  {dateOnly > 0 && (
                    <span
                      className="bar bar-date-only"
                      style={{ height: `${(dateOnly / max) * 100}%` }}
                    />
                  )}
                  <span
                    className="bar"
                    style={{ height: `${(count / max) * 100}%` }}
                  />
                </span>
                <span aria-hidden="true">{monthLabel(month).slice(0, 1)}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="dash-empty">No dated records.</p>
      )}
      {dateOnlyCounts && Object.keys(dateOnlyCounts).length > 0 && (
        <p className="growth-legend">
          <span>
            <i className="bar" aria-hidden="true" />
            Person records
          </span>
          <span>
            <i className="bar bar-date-only" aria-hidden="true" />
            Date-only rows
          </span>
        </p>
      )}
      <button
        className="text-button"
        type="button"
        onClick={() => open(dataset, "undated")}
      >
        {numbers.format(undated)} undated
      </button>
    </section>
  );
}

export default function Dashboard({
  snapshot,
  jobsOnly = false,
}: {
  snapshot: Snapshot;
  jobsOnly?: boolean;
}) {
  const records = useMemo(() => recordsFor(snapshot), [snapshot]);
  const targetingCount = (snapshot.archive?.adTargeting ?? []).reduce(
    (total, row) => total + row.categories.length,
    0,
  );
  const dateOnlyCounts = snapshot.dateOnlyConnectionsByMonth;
  const dateOnlyTotal = Object.values(dateOnlyCounts ?? {}).reduce(
    (total, count) => total + count,
    0,
  );
  const months = useMemo(() => {
    const byDataset = Object.fromEntries(
      recordDatasetKeys.map((key) => [key, monthsFor(records[key])]),
    ) as Record<RecordDataset, Map<string, number>>;
    for (const month of Object.keys(dateOnlyCounts ?? {})) {
      if (!byDataset.connections.has(month))
        byDataset.connections.set(month, 0);
    }
    return byDataset;
  }, [records, dateOnlyCounts]);
  const activity = useMemo(
    () => recordDatasetKeys.flatMap((key) => [...months[key].keys()]).sort(),
    [months],
  );
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [date, setDate] = useState("");
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState("");
  const [company, setCompany] = useState("");
  const [position, setPosition] = useState("");
  const [sort, setSort] = useState<Sort>("newest");
  const [page, setPage] = useState(0);
  const [conversation, setConversation] = useState<RecordRow | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef(false);
  const selected = dataset && !isSummaryDataset(dataset) ? records[dataset] : [];
  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return selected
      .filter((row) => {
        if (date && monthBucket(row.date) !== date) return false;
        if (direction && row.direction !== direction) return false;
        if (company && (row.company || "Unknown company") !== company)
          return false;
        if (position && row.position !== position) return false;
        return (
          !search ||
          [
            row.title,
            row.description,
            row.body,
            row.company,
            row.position,
            row.subject,
            row.conversationTitle,
            row.exportedStatus,
            row.receipt?.currency,
          ].some((value) => value?.toLowerCase().includes(search))
        );
      })
      .sort((a, b) =>
        sort === "alphabetical"
          ? a.title.localeCompare(b.title)
          : compareDates(a, b, sort === "oldest"),
      );
  }, [selected, date, direction, company, position, query, sort]);
  const messageDataset = dataset !== null && messageDatasets.has(dataset);
  const thread = useMemo(() => {
    if (!conversation) return [];
    if (!conversation.conversation) return [conversation];
    return selected
      .filter((row) => row.conversation === conversation.conversation)
      .sort((a, b) => compareDates(a, b, true));
  }, [conversation, selected]);
  const connectionCompanies = useMemo(
    () =>
      [
        ...new Set(
          records.connections.map(({ company }) => company).filter(Boolean),
        ),
      ].sort((a, b) => a!.localeCompare(b!)),
    [records.connections],
  );
  const connectionPositions = useMemo(
    () =>
      [
        ...new Set(
          records.connections.map(({ position }) => position).filter(Boolean),
        ),
      ].sort((a, b) => a!.localeCompare(b!)),
    [records.connections],
  );
  const applicationCompanies = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of records.applications) {
      const name = row.company || "Unknown company";
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts].sort(
      ([name, count], [other, total]) =>
        total - count || name.localeCompare(other),
    );
  }, [records.applications]);
  useEffect(() => {
    if (focusTarget.current) {
      heading.current?.focus();
      focusTarget.current = false;
    }
  });
  function open(key: Dataset | null, month = "") {
    focusTarget.current = true;
    setDataset(key);
    resetFilters(month);
    setConversation(null);
  }
  function resetFilters(month = "") {
    setDate(month);
    setQuery("");
    setDirection("");
    setCompany("");
    setPosition("");
    setSort("newest");
    setPage(0);
  }
  function showConversation(row: RecordRow | null) {
    focusTarget.current = true;
    setConversation(row);
  }

  const datasetNavigation = (
    <nav className="dataset-nav" aria-label="Archive datasets">
      {(jobsOnly ? jobDatasets : datasetKeys).map((key) => (
        <button
          key={key}
          aria-pressed={key === dataset}
          onClick={() => {
            if (key !== dataset) open(key);
          }}
        >
          {key === "applications" ? "Applications" : datasets[key]}
        </button>
      ))}
    </nav>
  );

  if (dataset && isSummaryDataset(dataset)) {
    const targeting = snapshot.archive?.adTargeting;
    const registration = snapshot.archive?.registration;
    const emailAddresses = snapshot.archive?.emailAddresses;
    const phoneNumbers = snapshot.archive?.phoneNumbers;
    const whatsAppPhoneNumbers = snapshot.archive?.whatsAppPhoneNumbers;
    const privateIdentityAssets = snapshot.archive?.privateIdentityAssets;
    const content = {
      adTargeting: targeting?.length && <AdTargeting records={targeting} />,
      registration: registration?.length && <Registration records={registration} />,
      emailAddresses: emailAddresses?.length && <EmailAddresses records={emailAddresses} />,
      phoneNumbers: phoneNumbers?.length && <PhoneNumbers records={phoneNumbers} />,
      whatsAppPhoneNumbers: whatsAppPhoneNumbers?.length && (
        <PhoneNumbers
          records={whatsAppPhoneNumbers}
          label={summaryDatasets.whatsAppPhoneNumbers}
        />
      ),
      privateIdentityAssets: privateIdentityAssets?.length && (
        <PrivateIdentityAssets records={privateIdentityAssets} />
      ),
    }[dataset];
    return (
      <section className="dash-panel detail">
        <button className="text-button" onClick={() => open(null)}>
          ← Back to overview
        </button>
        {datasetNavigation}
        <h2 ref={heading} tabIndex={-1}>
          {datasets[dataset]}
        </h2>
        {content || (
          <p className="dash-empty">{optionalDatasetNotice(snapshot, dataset)}</p>
        )}
      </section>
    );
  }

  if (dataset) {
    const dateOnlyForPeriod = date
      ? (dateOnlyCounts?.[date] ?? 0)
      : dateOnlyTotal;
    const directions = [
      ...new Set(
        selected.flatMap((row) => (row.direction ? [row.direction] : [])),
      ),
    ].sort();
    return (
      <section className="dash-panel detail">
        <button
          className="text-button"
          onClick={() => (conversation ? showConversation(null) : open(null))}
        >
          {conversation
            ? `← Back to ${datasets[dataset].toLowerCase()}`
            : jobsOnly
              ? "← Back to jobs"
              : "← Back to overview"}
        </button>
        {conversation === null && datasetNavigation}
        <h2 ref={heading} tabIndex={-1}>
          {conversation
            ? conversation.conversationTitle ||
              conversation.subject ||
              (conversation.conversation ? "Conversation" : "Message")
            : datasets[dataset]}
        </h2>
        {conversation ? (
          <p>
            {numbers.format(thread.length)}{" "}
            {thread.length === 1 ? "message" : "messages"}
          </p>
        ) : (
          <>
            {jobsOnly && dataset === "applications" && (
              <p className="dash-subtitle">
                Applications count submissions recorded in the export.
              </p>
            )}
            {dataset === "richMedia" && selected.length > 0 && (
              <p className="dash-subtitle">
                {numbers.format(selected.filter(({ url }) => !!url).length)}{" "}
                with links ·{" "}
                {numbers.format(selected.filter(({ body }) => !!body).length)}{" "}
                with descriptions
              </p>
            )}
            {dataset === "events" && selected.length > 0 && (
              <p className="dash-subtitle">
                Month filters use the event start date.
              </p>
            )}
            {dataset === "notes" && selected.length > 0 && (
              <p className="dash-subtitle">
                Month filters use the edit date when available, then the
                creation date.
              </p>
            )}
            {dataset === "applications" && applicationCompanies.length > 0 && (
              <details className="application-companies">
                <summary>Applications by company</summary>
                <ul>
                  {applicationCompanies.map(([name, count]) => (
                    <li key={name}>
                      <button
                        className="text-button"
                        onClick={() => {
                          resetFilters();
                          setCompany(name);
                        }}
                      >
                        {name} <strong>{numbers.format(count)}</strong>
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="dash-filters">
              <label>
                {searchLabels[dataset]}
                <input
                  type="search"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(0);
                  }}
                />
              </label>
              <label>
                Month
                <select
                  value={date}
                  onChange={(event) => {
                    setDate(event.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">All dates</option>
                  <option value="undated">Undated</option>
                  {[
                    ...new Set([
                      ...months[dataset].keys(),
                      ...(date && date !== "undated" ? [date] : []),
                    ]),
                  ]
                    .sort()
                    .reverse()
                    .map((month) => (
                      <option key={month} value={month}>
                        {monthLabel(month)}
                      </option>
                    ))}
                </select>
              </label>
              {dataset === "invitations" && (
                <label>
                  Direction
                  <select
                    value={direction}
                    onChange={(event) => {
                      setDirection(event.target.value);
                      setPage(0);
                    }}
                  >
                    <option value="">All directions</option>
                    {directions.map((value) => (
                      <option key={value} value={value}>
                        {directionLabel(value)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(dataset === "connections" || dataset === "applications") && (
                <label>
                  Company
                  <select
                    value={company}
                    onChange={(event) => {
                      setCompany(event.target.value);
                      setPage(0);
                    }}
                  >
                    <option value="">All companies</option>
                    {(dataset === "connections"
                      ? connectionCompanies
                      : applicationCompanies.map(([name]) => name)
                    ).map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
              )}
              {dataset === "connections" && (
                <label>
                  Job title
                  <select
                    value={position}
                    onChange={(event) => {
                      setPosition(event.target.value);
                      setPage(0);
                    }}
                  >
                    <option value="">All titles</option>
                    {connectionPositions.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Sort
                <select
                  value={sort}
                  onChange={(event) => {
                    setSort(event.target.value as Sort);
                    setPage(0);
                  }}
                >
                  {(Object.keys(sortOptions) as Sort[]).map((key) => (
                    <option key={key} value={key}>
                      {sortOptions[key]}
                    </option>
                  ))}
                </select>
              </label>
              {(date ||
                query ||
                direction ||
                company ||
                position ||
                sort !== "newest") && (
                <button onClick={() => resetFilters()}>Reset filters</button>
              )}
            </div>
            <p aria-live="polite" className="dash-result">
              {numbers.format(filtered.length)} of{" "}
              {numbers.format(selected.length)} records
            </p>
            {dataset === "connections" && dateOnlyForPeriod > 0 && (
              <p className="growth-note" role="status">
                The growth chart also counts {numbers.format(dateOnlyForPeriod)}{" "}
                {dateOnlyForPeriod === 1 ? "date-only row" : "date-only rows"}{" "}
                {date ? `in ${monthLabel(date)}` : "across all months"}. These
                rows have no person record to display.
              </p>
            )}
            {dataset === "receipts" && (
              <ReceiptTotals
                receipts={filtered.flatMap(({ receipt }) => receipt ? [receipt] : [])}
              />
            )}
          </>
        )}
        <ul className="dash-records">
          {(conversation
            ? thread
            : filtered.slice(page * pageSize, (page + 1) * pageSize)
          ).map((row) => (
            <li key={row.id}>
              <div className="record-heading">
                <h3>{row.title}</h3>
                {row.date ? (
                  <time dateTime={row.date}>
                    {(conversation ||
                      dataset === "richMedia" ||
                      dataset === "events" ||
                      dataset === "receipts") && row.rawDate
                      ? row.rawDate
                      : row.date}
                  </time>
                ) : (
                  <span>Undated</span>
                )}
              </div>
              {dataset === "connections" && (
                <dl className="connection-fields">
                  <div>
                    <dt>Company</dt>
                    <dd>{row.company || "—"}</dd>
                  </div>
                  <div>
                    <dt>Job title</dt>
                    <dd>{row.position || "—"}</dd>
                  </div>
                </dl>
              )}
              {row.exportedStatus && (
                <dl className="connection-fields">
                  <div>
                    <dt>Exported status</dt>
                    <dd>{row.exportedStatus}</dd>
                  </div>
                </dl>
              )}
              {row.receipt && (
                <dl className="connection-fields">
                  {([
                    ["Subtotal", row.receipt.subtotal],
                    ["Tax", row.receipt.tax],
                    ["Total", row.receipt.total],
                  ] as const).map(([label, amount]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>
                        {amount === null
                          ? "—"
                          : [row.receipt?.currency, amount].filter(Boolean).join(" ")}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {row.description && <p>{row.description}</p>}
              {row.subject && <p className="message-subject">{row.subject}</p>}
              {!row.subject && !conversation && row.conversationTitle && (
                <p className="message-subject">{row.conversationTitle}</p>
              )}
              {row.body && dataset === "richMedia" && (
                <details className="media-description">
                  <summary>Read media description</summary>
                  <p className="record-body">{row.body}</p>
                </details>
              )}
              {row.note && <ConnectionNoteDetails note={row.note} />}
              {row.body && dataset !== "richMedia" && dataset !== "notes" && (
                <p
                  className={
                    messageDataset && !conversation
                      ? "record-preview"
                      : "record-body"
                  }
                >
                  {row.body}
                </p>
              )}
              {row.url && (
                <a href={row.url} target="_blank" rel="noopener noreferrer">
                  {dataset === "richMedia"
                    ? "Open media link"
                    : dataset === "events"
                      ? "Open event link"
                      : "Open job listing"}
                </a>
              )}
              {row.source && (
                <p className="audit-role">
                  {row.source.src}, line {row.source.row}
                </p>
              )}
              {!conversation && messageDataset && (
                <button
                  className="text-button"
                  onClick={() => showConversation(row)}
                >
                  {row.conversation ? "Open conversation" : "Read message"}
                </button>
              )}
            </li>
          ))}
        </ul>
        {!conversation && !filtered.length && (
          <p className="dash-empty">
            {selected.length
              ? "No matching records."
              : dataset === "richMedia" ||
                  dataset === "events" ||
                  dataset === "receipts" ||
                  dataset === "notes" ||
                  dataset === "guideMessages" ||
                  dataset === "learningCoachMessages" ||
                  dataset === "learningRolePlayMessages"
                ? optionalDatasetNotice(snapshot, dataset)
                : `No ${datasets[dataset].toLowerCase()} in this snapshot.`}
          </p>
        )}
        {!conversation && filtered.length > pageSize && (
          <nav className="dash-pagination" aria-label="Record pages">
            <button disabled={page === 0} onClick={() => setPage(page - 1)}>
              Previous
            </button>
            <span>
              Page {page + 1} of {Math.ceil(filtered.length / pageSize)}
            </span>
            <button
              disabled={(page + 1) * pageSize >= filtered.length}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </nav>
        )}
      </section>
    );
  }

  if (jobsOnly) {
    return (
      <JobsOverview
        snapshot={snapshot}
        headingRef={heading}
        onBrowse={open}
        applicationTrend={
          <TrendChart
            dataset="applications"
            counts={months.applications}
            undated={records.applications.filter(({ date }) => !date).length}
            open={open}
          />
        }
      />
    );
  }

  return (
    <div className="archive-dashboard">
      <section aria-labelledby="overview-title">
        <div className="panel-heading overview-heading">
          <div>
            <h2 id="overview-title" ref={heading} tabIndex={-1}>
              Archive overview
            </h2>
            <p>
              Imported{" "}
              {new Date(snapshot.importedAt).toLocaleDateString(undefined, {
                dateStyle: "medium",
              })}
            </p>
          </div>
          {activity.length > 0 && (
            <p>
              {monthLabel(activity[0])} –{" "}
              {monthLabel(activity[activity.length - 1])}
            </p>
          )}
        </div>
        {!snapshot.archive && (
          <p className="dash-notice">
            Reimport your archive to see messages, invitations, jobs, and
            company follows.
          </p>
        )}
        <div className="dash-metrics">
          {datasetKeys.map((key) => (
            <button
              type="button"
              className="dash-panel metric"
              key={key}
              onClick={() => open(key)}
            >
              <span>{datasets[key]}</span>
              <strong>
                {key === "connections" || snapshot.archive?.[key]
                  ? numbers.format(
                      key === "adTargeting"
                        ? targetingCount
                        : isSummaryDataset(key)
                          ? snapshot.archive?.[key]?.length ?? 0
                          : records[key].length,
                    )
                  : "—"}
              </strong>
              {key === "adTargeting" && snapshot.archive?.adTargeting && (
                <small className="metric-note">Populated categories</small>
              )}
              {key === "connections" && dateOnlyTotal > 0 && (
                <small className="metric-note">
                  +{numbers.format(dateOnlyTotal)} date-only in growth chart
                </small>
              )}
              <span className="metric-arrow" aria-hidden="true">
                ↗
              </span>
            </button>
          ))}
        </div>
      </section>
      <section aria-labelledby="activity-title">
        <h2 id="activity-title">Monthly activity</h2>
        <p className="dash-subtitle">
          Timestamps with a timezone are grouped by UTC. Calendar dates are
          grouped as recorded, including timestamps without an offset.
        </p>
        <div className="dash-trends">
          {trends.map((key) => (
            <TrendChart
              key={key}
              dataset={key}
              counts={months[key]}
              dateOnlyCounts={
                key === "connections" ? dateOnlyCounts : undefined
              }
              undated={records[key].filter((row) => !row.date).length}
              open={open}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
