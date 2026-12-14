import JSZip from "jszip";
import { MAX_ZIP_BYTES } from "../domain/importLimits";
import { receiptAmount } from "../domain/receiptAmounts";
import { table, type CsvRow } from "./csv";
import { parseSavedJobAlert } from "./savedJobAlerts";
import {
  eventStart,
  mediaUploadDate,
  profileHref,
  skillKey,
  toIso,
  urlKey,
} from "../domain/normalize";
import type {
  AdTargetingRecord,
  ArchiveEvent,
  ArchiveJob,
  ArchiveMedia,
  ArchiveMessage,
  ArchiveReceipt,
  ArchiveRecords,
  CareerEducation,
  CareerPosition,
  CareerProject,
  CareerVolunteerRole,
  Certification,
  ConnectionNote,
  DatedRow,
  EmailAddressRecord,
  Evidence,
  JobFolder,
  JobPosting,
  JobSeekerPreferences,
  LearningItem,
  MaskedPhoneNumber,
  Person,
  PhoneNumberRecord,
  PrivateIdentityAsset,
  ProfileDetails,
  ProfileSkill,
  ProfileSummary,
  Recommendation,
  RegistrationRecord,
  ReportRow,
  SavedJobAlert,
  SkillsAndLearning,
  Snapshot,
  SupportedCause,
  WhatsAppPhoneNumberRecord,
} from "../domain/types";
const MAX_ENTRIES = 500,
  MAX_BYTES = 600e6;
const messageHeaders = ["conversation id", "from", "to", "content"];
const identityAssetFormats = new Map([
  ["pdf", "PDF"],
  ["doc", "Word"],
  ["docx", "Word"],
  ["odt", "OpenDocument"],
  ["rtf", "Rich text"],
  ["txt", "Plain text"],
  ["jpg", "JPEG"],
  ["jpeg", "JPEG"],
  ["png", "PNG"],
]);
const preferenceList = (value: string) =>
  value
    .split("|")
    .map((item) => item.trim())
    .filter(Boolean);

function yesNoFlag(value: string) {
  switch (value.toLowerCase()) {
    case "true":
    case "yes":
      return true;
    case "false":
    case "no":
      return false;
    default:
      return null;
  }
}

function readPhoneNumber(row: CsvRow, src: string): MaskedPhoneNumber | null {
  const number = row.get("number");
  if (!/^\+?[\d\s().-]+$/.test(number)) return null;
  const digits = number.replace(/\D/g, "");
  if (!digits) return null;
  return {
    src,
    row: row.row,
    maskedNumber: digits.length > 4 ? `•••• ${digits.slice(-4)}` : "••••",
    hasExtension: Boolean(row.get("extension")),
  };
}

export async function importZip(
  file: File,
  progress?: (message: string) => void,
): Promise<Snapshot> {
  if (file.size > MAX_ZIP_BYTES)
    throw new Error("ZIP is larger than the 200 MB limit.");
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error(
      "This ZIP could not be opened. Choose an intact LinkedIn export ZIP or download a fresh copy.",
    );
  }
  progress?.("Checking archive contents…");
  const entries = Object.values(zip.files);
  const names = entries
    .filter((entry) => !entry.dir)
    .map((entry) => entry.name);
  if (entries.length > MAX_ENTRIES)
    throw new Error("ZIP has more than 500 entries.");
  let total = 0;
  for (const entry of entries) {
    const original = entry.unsafeOriginalName ?? entry.name;
    if (/(^|\/)\.\.(\/|$)|^\/|\\|^[a-z]:/i.test(original))
      throw new Error("Unsafe path in ZIP.");
    if (entry.dir) continue;
    if (/\.(zip|gz|7z|rar|tar)$/i.test(original))
      throw new Error("Nested archives are not supported.");
    const metadata = entry as typeof entry & {
      _data?: { uncompressedSize?: number };
    };
    total += metadata._data?.uncompressedSize ?? 0;
  }
  if (total > MAX_BYTES)
    throw new Error("Uncompressed content exceeds 600 MB.");
  const report: ReportRow[] = [],
    people: Person[] = [],
    evidence: Evidence[] = [];
  const dateOnlyConnectionsByMonth: Record<string, number> = {};
  const archive: ArchiveRecords = {
    messages: [],
    invitations: [],
    applications: [],
    savedJobs: [],
    companyFollows: [],
  };
  const handled = new Set<string>();
  const seen = new Set<string>();
  const find = (pattern: RegExp) => names.find((name) => pattern.test(name));
  async function read(
    name: string | undefined,
    required: string[],
    dataset: string,
  ) {
    if (!name) {
      report.push({ dataset, rows: 0, kept: 0, skipped: 0, status: "missing" });
      return null;
    }
    handled.add(name);
    progress?.(`Reading ${dataset.toLowerCase()}…`);
    try {
      const parsed = table(await zip.file(name)!.async("string"), required);
      if (parsed?.rows.length) return { n: name, t: parsed };
      report.push({
        dataset,
        src: name,
        rows: 0,
        kept: 0,
        skipped: 0,
        status: parsed ? "empty" : "unreadable",
        note: parsed ? undefined : "Expected headers: " + required.join(", "),
      });
    } catch {
      report.push({
        dataset,
        src: name,
        rows: 0,
        kept: 0,
        skipped: 0,
        status: "unreadable",
        note: "Could not read CSV records.",
      });
    }
    return null;
  }
  function dated(src: string, row: number, rawDate: string): DatedRow {
    return { src, row, rawDate, date: toIso(rawDate) };
  }

  function messageRecord(row: CsvRow, src: string): ArchiveMessage {
    return {
      ...dated(src, row.row, row.get("date")),
      conversationId: row.get("conversation id"),
      conversationTitle: row.get("conversation title"),
      sender: row.get("from"),
      recipients: row.get("to"),
      subject: row.get("subject"),
      content: row.get("content"),
    };
  }

  async function readRecords<T>(
    pattern: RegExp,
    required: string[],
    dataset: string,
    map: (row: CsvRow, src: string) => T | null,
  ): Promise<T[]> {
    const file = await read(find(pattern), required, dataset);
    if (!file) return [];
    const records: T[] = [];
    for (const row of file.t.rows) {
      const record = map(row, file.n);
      if (record !== null) records.push(record);
    }
    report.push({
      dataset,
      src: file.n,
      rows: file.t.rows.length,
      kept: records.length,
      skipped: file.t.rows.length - records.length,
      status: "ok",
    });
    return records;
  }

  function externalUrl(value: string) {
    try {
      const url = new URL(value);
      return (url.protocol === "https:" || url.protocol === "http:") &&
        !url.username &&
        !url.password
        ? url.href
        : "";
    } catch {
      return "";
    }
  }
  // Connections
  const c = await read(
    find(/(^|\/)Connections\.csv$/i),
    ["first name", "last name"],
    "Connections",
  );
  if (c) {
    let kept = 0,
      skipped = 0,
      duplicates = 0,
      dateOnly = 0;
    for (const r of c.t.rows) {
      const name = `${r.get("first name")} ${r.get("last name")}`.trim();
      if (!name) {
        const date = r.hasOnly("connected on")
          ? toIso(r.get("connected on"))
          : null;
        if (date) {
          const month = date.slice(0, 7);
          dateOnlyConnectionsByMonth[month] =
            (dateOnlyConnectionsByMonth[month] ?? 0) + 1;
          dateOnly++;
        } else {
          skipped++;
        }
        continue;
      }
      const key = urlKey(r.get("url")) || `unlinked:${r.row}`;
      if (seen.has(key)) {
        duplicates++;
        continue;
      }
      seen.add(key);
      const source = dated(c.n, r.row, r.get("connected on"));
      const iso = source.date;
      people.push({
        key,
        name,
        company: r.get("company"),
        title: r.get("position"),
        connectedOn: iso,
        source,
      });
      if (iso && !key.startsWith("unlinked:"))
        evidence.push({
          key,
          kind: "connected",
          date: iso,
          src: c.n,
          row: r.row,
        });
      kept++;
    }
    report.push({
      dataset: "Connections",
      src: c.n,
      rows: c.t.rows.length,
      kept: kept + dateOnly,
      skipped,
      duplicates,
      status: "ok",
      note: dateOnly
        ? `Includes ${dateOnly} date-only ${dateOnly === 1 ? "row" : "rows"} counted in connection growth.`
        : undefined,
    });
  }
  // Messages: 1:1 evidence for the other party; group evidence only for the sender
  const m = await read(
    find(/(^|\/)messages\.csv$/i),
    messageHeaders,
    "Messages",
  );
  if (m) {
    const cnt = new Map<string, number>();
    for (const r of m.t.rows) {
      const s = urlKey(r.get("sender profile url"));
      if (s) cnt.set(s, (cnt.get(s) || 0) + 1);
    }
    const self = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ""; // ASSUMPTION: most frequent sender is the user
    for (const r of m.t.rows) {
      const message = messageRecord(r, m.n);
      archive.messages.push(message);
      const sender = urlKey(r.get("sender profile url"));
      const recipients = r
        .get("recipient profile urls")
        .split(/[,\s]+/)
        .map(urlKey)
        .filter((key) => key && key !== self);
      const contacts =
        sender === self
          ? recipients.length === 1
            ? recipients
            : []
          : sender
            ? [sender]
            : [];
      if (message.date)
        for (const key of contacts)
          evidence.push({
            key,
            kind: "message",
            date: message.date,
            src: m.n,
            row: r.row,
          });
    }
    report.push({
      dataset: "Messages",
      src: m.n,
      rows: m.t.rows.length,
      kept: m.t.rows.length,
      skipped: 0,
      status: "ok",
    });
  }
  for (const [key, pattern, label] of [
    ["guideMessages", /(^|\/)guide_messages\.csv$/i, "Guide messages"],
    [
      "learningCoachMessages",
      /(^|\/)learning_coach_messages\.csv$/i,
      "Learning Coach messages",
    ],
    [
      "learningRolePlayMessages",
      /(^|\/)learning_role_play_messages\.csv$/i,
      "Learning role-play messages",
    ],
  ] as const) {
    archive[key] = await readRecords<ArchiveMessage>(
      pattern,
      messageHeaders,
      label,
      (row, src) => {
        const message = messageRecord(row, src);
        return message.content ||
          message.subject ||
          message.sender ||
          message.recipients
          ? message
          : null;
      },
    );
  }
  const invitations = await read(
    find(/(^|\/)Invitations\.csv$/i),
    ["from", "to", "direction"],
    "Invitations",
  );
  if (invitations) {
    for (const r of invitations.t.rows) {
      const source = dated(invitations.n, r.row, r.get("sent at"));
      const direction = r.get("direction").toUpperCase();
      archive.invitations.push({
        ...source,
        direction,
        from: r.get("from"),
        to: r.get("to"),
        message: r.get("message"),
      });
      const key = urlKey(
        r.get(
          direction === "OUTGOING" ? "inviteeprofileurl" : "inviterprofileurl",
        ),
      );
      if (
        source.date &&
        key &&
        (direction === "INCOMING" || direction === "OUTGOING")
      ) {
        evidence.push({
          key,
          kind: "invite",
          date: source.date,
          src: invitations.n,
          row: r.row,
        });
      }
    }
    report.push({
      dataset: "Invitations",
      src: invitations.n,
      rows: invitations.t.rows.length,
      kept: invitations.t.rows.length,
      skipped: 0,
      status: "ok",
    });
  }
  const recommendations: Recommendation[] = [];
  for (const [pattern, direction, dataset] of [
    [
      /(^|\/)Recommendations_Received\.csv$/i,
      "received",
      "Recommendations received",
    ],
    [/(^|\/)Recommendations_Given\.csv$/i, "given", "Recommendations given"],
  ] as const) {
    const records = await readRecords<Recommendation>(
      pattern,
      ["first name", "last name", "text"],
      dataset,
      (row, src) => {
        const name = `${row.get("first name")} ${row.get("last name")}`.trim();
        const text = row.get("text");
        if (!name && !text) return null;
        return {
          ...dated(src, row.row, row.get("creation date")),
          direction,
          name,
          company: row.get("company"),
          title: row.get("job title"),
          text,
          status: row.get("status"),
        };
      },
    );
    for (const record of records) recommendations.push(record);
  }
  const applicationPattern = /(^|\/)Job Applications(?:_(\d+))?\.csv$/i;
  const applicationFiles = names
    .flatMap((name) => {
      const match = applicationPattern.exec(name);
      return match ? [{ name, part: Number(match[2] ?? 0) }] : [];
    })
    .sort(
      (left, right) =>
        left.part - right.part || left.name.localeCompare(right.name, "en"),
    )
    .map(({ name }) => name);
  const applicationKeys = new Set<string>();
  async function readJobs(
    name: string | undefined,
    dataset: string,
    dateColumn: string,
    target: ArchiveJob[],
    keys?: Set<string>,
  ) {
    const file = await read(name, ["company name", "job title"], dataset);
    if (!file) return;
    let kept = 0,
      skipped = 0,
      duplicates = 0;
    for (const r of file.t.rows) {
      const source = dated(file.n, r.row, r.get(dateColumn));
      const company = r.get("company name"),
        title = r.get("job title"),
        url = externalUrl(r.get("job url"));
      if (!company && !title && !url) {
        skipped++;
        continue;
      }
      const key = JSON.stringify([company, title, url, source.rawDate]);
      if (keys?.has(key)) {
        duplicates++;
        continue;
      }
      keys?.add(key);
      target.push({ ...source, company, title, url });
      kept++;
    }
    report.push({
      dataset,
      src: file.n,
      rows: file.t.rows.length,
      kept,
      skipped,
      duplicates,
      status: "ok",
    });
  }
  for (const name of applicationFiles.length ? applicationFiles : [undefined]) {
    await readJobs(
      name,
      "Job applications",
      "application date",
      archive.applications,
      applicationKeys,
    );
  }
  await readJobs(
    find(/(^|\/)Saved Jobs\.csv$/i),
    "Saved jobs",
    "saved date",
    archive.savedJobs,
  );
  const alerts = await readRecords<SavedJobAlert>(
    /(^|\/)SavedJobAlerts\.csv$/i,
    ["alert_parameters", "query_context"],
    "Saved job alerts",
    (row, src) =>
      parseSavedJobAlert(
        row.get("alert_parameters"),
        row.get("query_context"),
        { src, row: row.row },
      ),
  );
  const preferences = await readRecords<JobSeekerPreferences>(
    /(^|\/)Job Seeker Preferences\.csv$/i,
    ["job titles", "locations"],
    "Job seeker preferences",
    (row, src) => {
      const titles = preferenceList(row.get("job titles"));
      const locations = preferenceList(row.get("locations"));
      const employmentTypes = preferenceList(row.get("preferred job types"));
      const industries = preferenceList(row.get("industries"));
      const companySizes = preferenceList(row.get("company employee count"));
      const openToRecruiters = yesNoFlag(row.get("open to recruiters"));
      if (
        ![titles, locations, employmentTypes, industries, companySizes].some(
          (items) => items.length,
        ) &&
        openToRecruiters === null
      )
        return null;
      return {
        titles,
        locations,
        employmentTypes,
        industries,
        companySizes,
        openToRecruiters,
        src,
        row: row.row,
      };
    },
  );
  const postings = await readRecords<JobPosting>(
    /(^|\/)Online Job Postings\.csv$/i,
    ["title", "company name"],
    "Online job postings",
    (row, src) => {
      const title = row.get("title");
      const company = row.get("company name");
      if (!title && !company) return null;
      return {
        title,
        company,
        state: row.get("job state"),
        employmentType: row.get("employment status"),
        location: row.get("location description"),
        industry: row.get("company industries"),
        seniority: row.get("seniority level"),
        createdOn: toIso(row.get("create date")),
        listedOn: toIso(row.get("list date")),
        closedOn: toIso(row.get("close date")),
        expiresOn: toIso(row.get("expiration date")),
        src,
        row: row.row,
      };
    },
  );
  const answers = await read(
    find(/(^|\/)Job Applicant Saved Answers\.csv$/i),
    ["question", "answer"],
    "Saved application answers",
  );
  let savedAnswers: JobFolder["savedAnswers"] = null;
  if (answers) {
    let questions = 0;
    let answered = 0;
    for (const row of answers.t.rows) {
      if (row.get("question")) {
        questions++;
        if (row.get("answer")) answered++;
      }
    }
    if (questions) savedAnswers = { questions, answered };
    report.push({
      dataset: "Saved application answers",
      src: answers.n,
      rows: answers.t.rows.length,
      kept: questions,
      skipped: answers.t.rows.length - questions,
      status: "ok",
      note: "Only question and answer counts are saved.",
    });
  }
  const follows = await read(
    find(/(^|\/)Company Follows\.csv$/i),
    ["organization"],
    "Company follows",
  );
  if (follows) {
    for (const r of follows.t.rows) {
      const company = r.get("organization");
      if (company)
        archive.companyFollows.push({
          ...dated(follows.n, r.row, r.get("followed on")),
          company,
        });
    }
    const kept = archive.companyFollows.length;
    report.push({
      dataset: "Company follows",
      src: follows.n,
      rows: follows.t.rows.length,
      kept,
      skipped: follows.t.rows.length - kept,
      status: "ok",
    });
  }
  // Endorsements (given and received)
  const receivedBySkill = new Map<
    string,
    SkillsAndLearning["receivedBySkill"][number]
  >();
  for (const [re, col, label, received] of [
    [
      /Endorsement_Received_Info\.csv$/i,
      "endorser public url",
      "Endorsements received",
      true,
    ],
    [
      /Endorsement_Given_Info\.csv$/i,
      "endorsee public url",
      "Endorsements given",
      false,
    ],
  ] as const) {
    const e = await read(find(re), ["endorsement date", col], label);
    if (!e) continue;
    let kept = 0,
      skipped = 0;
    for (const r of e.t.rows) {
      const date = toIso(r.get("endorsement date")),
        key = urlKey(r.get(col));
      if (!date || !key) {
        skipped++;
        continue;
      }
      evidence.push({ key, kind: "endorsement", date, src: e.n, row: r.row });
      const name = r.get("skill name");
      if (received && name) {
        const skill = skillKey(name);
        const existing = receivedBySkill.get(skill);
        if (existing) existing.count++;
        else receivedBySkill.set(skill, { name, count: 1 });
      }
      kept++;
    }
    report.push({
      dataset: label,
      src: e.n,
      rows: e.t.rows.length,
      kept,
      skipped,
      status: "ok",
    });
  }
  const skills = await readRecords<ProfileSkill>(
    /(^|\/)Skills\.csv$/i,
    ["name"],
    "Skills",
    (row, src) => {
      const name = row.get("name");
      return name ? { name, src, row: row.row } : null;
    },
  );
  const learning = await readRecords<LearningItem>(
    /(^|\/)Learning\.csv$/i,
    ["content title"],
    "Learning",
    (row, src) => {
      const title = row.get("content title");
      return title
        ? {
            title,
            type: row.get("content type"),
            lastWatched: toIso(
              row.get("content last watched date (if viewed)"),
            ),
            completed: toIso(row.get("content completed at (if completed)")),
            saved: row.get("content saved").toLowerCase() === "true",
            src,
            row: row.row,
          }
        : null;
    },
  );
  const certifications = await readRecords<Certification>(
    /(^|\/)Certifications\.csv$/i,
    ["name"],
    "Certifications",
    (row, src) => {
      const name = row.get("name");
      return name
        ? {
            name,
            authority: row.get("authority"),
            startedOn: toIso(row.get("started on")),
            finishedOn: toIso(row.get("finished on")),
            src,
            row: row.row,
          }
        : null;
    },
  );
  const positions = await readRecords<CareerPosition>(
    /(^|\/)Positions\.csv$/i,
    ["company name", "title"],
    "Positions",
    (row, src) => {
      const title = row.get("title");
      const company = row.get("company name");
      if (!title && !company) return null;
      return {
        title,
        company,
        location: row.get("location"),
        description: row.get("description"),
        startedOn: row.get("started on"),
        finishedOn: row.get("finished on"),
        src,
        row: row.row,
      };
    },
  );
  const projects = await readRecords<CareerProject>(
    /(^|\/)Projects\.csv$/i,
    ["title"],
    "Projects",
    (row, src) => {
      const title = row.get("title");
      const description = row.get("description");
      const url = externalUrl(row.get("url"));
      if (!title && !description && !url) return null;
      return {
        title,
        description,
        url,
        startedOn: row.get("started on"),
        finishedOn: row.get("finished on"),
        src,
        row: row.row,
      };
    },
  );
  const education = await readRecords<CareerEducation>(
    /(^|\/)Education\.csv$/i,
    ["school name"],
    "Education",
    (row, src) => {
      const school = row.get("school name");
      const title = row.get("degree name");
      if (!school && !title) return null;
      return {
        school,
        title,
        description: row.get("notes"),
        activities: row.get("activities"),
        startedOn: row.get("start date"),
        finishedOn: row.get("end date"),
        src,
        row: row.row,
      };
    },
  );
  const volunteering = await readRecords<CareerVolunteerRole>(
    /(^|\/)Volunteering\.csv$/i,
    ["company name", "role"],
    "Volunteering",
    (row, src) => {
      const organization = row.get("company name");
      const title = row.get("role");
      if (!organization && !title) return null;
      return {
        organization,
        title,
        cause: row.get("cause"),
        description: row.get("description"),
        startedOn: row.get("started on"),
        finishedOn: row.get("finished on"),
        src,
        row: row.row,
      };
    },
  );
  const causes = await readRecords<SupportedCause>(
    /(^|\/)Causes You Care About\.csv$/i,
    ["supported cause"],
    "Supported causes",
    (row, src) => {
      const name = row.get("supported cause");
      return name ? { name, src, row: row.row } : null;
    },
  );
  const profile = await readRecords<ProfileDetails>(
    /(^|\/)Profile\.csv$/i,
    ["first name", "last name"],
    "Profile",
    (row, src) => {
      const name = `${row.get("first name")} ${row.get("last name")}`.trim();
      const headline = row.get("headline");
      const summary = row.get("summary");
      const industry = row.get("industry");
      const location = row.get("geo location");
      const websites = [
        ...new Set(
          row.get("websites")
            .replace(/^\[([\s\S]*)\]$/, "$1")
            .split(/,\s*(?=(?:[a-z][\w -]*:\s*)?[a-z][a-z\d+.-]*:)|[|\r\n]+/i)
            .map((site) => externalUrl(
              site.trim().replace(/^[a-z][\w -]*:\s*(?=https?:\/\/)/i, ""),
            ))
            .filter(Boolean),
        ),
      ];
      if (![name, headline, summary, industry, location].some(Boolean) && !websites.length)
        return null;
      return {
        name, headline, summary, industry, location, websites, src, row: row.row,
      };
    },
  );
  const profileSummaries = await readRecords<ProfileSummary>(
    /(^|\/)Profile Summary\.csv$/i,
    ["profile summary"],
    "Profile summary",
    (row, src) => {
      const text = row.get("profile summary");
      return text ? { text, src, row: row.row } : null;
    },
  );
  archive.richMedia = await readRecords<ArchiveMedia>(
    /(^|\/)Rich_Media\.csv$/i,
    ["date/time"],
    "Rich media",
    (row, src) => {
      const upload = mediaUploadDate(row.get("date/time"));
      const exportedDescription = row.get("media description");
      const description =
        exportedDescription === "-" ? "" : exportedDescription;
      const url = externalUrl(row.get("media link"));
      if (!upload.parsed && !description && !url) return null;
      return {
        type: upload.type,
        date: upload.parsed?.date ?? null,
        rawDate: upload.rawDate,
        timestamp: upload.parsed?.time,
        description,
        url,
        src,
        row: row.row,
      };
    },
  );
  archive.events = await readRecords<ArchiveEvent>(
    /(^|\/)Events\.csv$/i,
    ["event name", "event time"],
    "Events",
    (row, src) => {
      const title = row.get("event name");
      const rawDate = row.get("event time");
      const start = eventStart(rawDate);
      const url = externalUrl(row.get("external url"));
      if (!title && !start && !url) return null;
      return {
        title,
        rawDate,
        date: start?.date ?? null,
        timestamp: start?.time,
        status: row.get("status"),
        url,
        src,
        row: row.row,
      };
    },
  );
  archive.receipts = await readRecords<ArchiveReceipt>(
    /(^|\/)Receipts_v2\.csv$/i,
    ["transaction made at", "currency code", "total amount"],
    "Receipts",
    (row, src) => {
      const source = dated(src, row.row, row.get("transaction made at"));
      const description = row.get("description");
      const code = row.get("currency code").toUpperCase();
      const currency = /^[A-Z]{3}$/.test(code) ? code : "";
      const subtotal = receiptAmount(row.get("sub total"));
      const tax = receiptAmount(row.get("tax amount"));
      const total = receiptAmount(row.get("total amount"));
      if (
        !source.date && !description && subtotal === null && tax === null && total === null
      ) return null;
      return { ...source, description, currency, subtotal, tax, total };
    },
  );
  archive.adTargeting = await readRecords<AdTargetingRecord>(
    /(^|\/)Ad_Targeting\.csv$/i,
    ["member age"],
    "Ad targeting",
    (row, src) => {
      const categories = new Map<
        string,
        { name: string; columns: number[]; values: Set<string> }
      >();
      for (const { name, value, column } of row.fields()) {
        if (!name || !value) continue;
        const entries = value
          .split(";")
          .map((entry) => entry.trim())
          .filter(Boolean);
        if (!entries.length) continue;
        const key = name.toLowerCase();
        const category = categories.get(key) ?? {
          name,
          columns: [],
          values: new Set<string>(),
        };
        category.columns.push(column);
        for (const item of entries) category.values.add(item);
        categories.set(key, category);
      }
      if (!categories.size) return null;
      return {
        src,
        row: row.row,
        categories: [...categories.values()].map(({ name, columns, values }) => ({
          name,
          columns,
          values: [...values],
        })),
      };
    },
  );
  archive.registration = await readRecords<RegistrationRecord>(
    /(^|\/)Registration\.csv$/i,
    ["registered at"],
    "Registration",
    (row, src) => {
      const source = dated(src, row.row, row.get("registered at"));
      const subscriptionTypes = row.get("subscription types");
      if (!source.date && !subscriptionTypes) return null;
      return { ...source, subscriptionTypes };
    },
  );
  archive.notes = await readRecords<ConnectionNote>(
    /(^|\/)Notes\.csv$/i,
    ["note"],
    "Notes",
    (row, src) => {
      const text = row.get("note");
      if (!text) return null;
      const name = `${row.get("connection first name")} ${row.get("connection last name")}`.trim();
      const key = urlKey(row.get("connection profile url"));
      return {
        name,
        text,
        profileKey: profileHref(key) ? key : "",
        createdAt: row.get("created on"),
        editedAt: row.get("edited on"),
        src,
        row: row.row,
      };
    },
  );
  archive.emailAddresses = await readRecords<EmailAddressRecord>(
    /(^|\/)Email Addresses\.csv$/i,
    ["email address"],
    "Email addresses",
    (row, src) => {
      const domain = /^[^@\s]+@([\p{L}\p{N}.-]+)$/u.exec(row.get("email address"))?.[1];
      if (!domain) return null;
      return {
        ...dated(src, row.row, row.get("updated on")),
        maskedAddress: `•••@${domain.toLowerCase()}`,
        primary: yesNoFlag(row.get("primary")),
        confirmed: yesNoFlag(row.get("confirmed")),
      };
    },
  );
  archive.phoneNumbers = await readRecords<PhoneNumberRecord>(
    /(^|\/)PhoneNumbers\.csv$/i,
    ["number"],
    "Phone numbers",
    (row, src) => {
      const phone = readPhoneNumber(row, src);
      return phone ? { ...phone, type: row.get("type") } : null;
    },
  );
  archive.whatsAppPhoneNumbers = await readRecords<WhatsAppPhoneNumberRecord>(
    /(^|\/)Whatsapp Phone Numbers\.csv$/i,
    ["number"],
    "WhatsApp phone numbers",
    (row, src) => {
      const phone = readPhoneNumber(row, src);
      return phone
        ? { ...phone, isWhatsAppNumber: yesNoFlag(row.get("is_whatsapp_number")) }
        : null;
    },
  );
  archive.privateIdentityAssets = await readRecords<PrivateIdentityAsset>(
    /(^|\/)Private_identity_asset\.csv$/i,
    ["private identity asset name", "private identity asset raw text"],
    "Private identity assets",
    (row, src) => {
      const filename = row.get("private identity asset name");
      const text = row.get("private identity asset raw text");
      if (!filename && !text) return null;
      const extension = /\.([a-z0-9]+)$/i.exec(filename)?.[1]?.toLowerCase();
      let words = 0;
      for (const [token] of text.matchAll(/\S+/gu)) {
        if (/[\p{L}\p{N}]/u.test(token)) words++;
      }
      return {
        src,
        row: row.row,
        format: extension ? identityAssetFormats.get(extension) ?? null : null,
        extractedWordCount: text ? words : null,
      };
    },
  );
  const ignoredFiles = names.filter((name) => !handled.has(name)).sort();
  if (ignoredFiles.length)
    report.push({
      dataset: "Other files",
      rows: 0,
      kept: 0,
      skipped: 0,
      status: "unsupported",
      ignoredFiles,
    });
  if (!report.some((row) => row.kept > 0)) {
    throw new Error(
      "No supported records could be imported. Check that the ZIP contains readable LinkedIn export CSVs. Your current snapshot is unchanged.",
    );
  }
  progress?.("Preparing the import report…");
  return {
    importedAt: new Date().toISOString(),
    people,
    evidence,
    report,
    archive,
    jobs: { preferences, postings, savedAnswers, alerts },
    recommendations,
    positions,
    projects,
    education,
    volunteering,
    causes,
    profile,
    profileSummaries,
    dateOnlyConnectionsByMonth,
    skillsAndLearning: {
      skills,
      receivedBySkill: [...receivedBySkill.values()],
      learning,
      certifications,
    },
  };
}
