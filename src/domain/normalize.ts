/** Profile URL -> stable key. Returns '' when not a usable /in/ profile URL (never fall back to names). */
export const urlKey = (u: string) => {
  const s = (u || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split(/[?#]/)[0]
    .replace(/\/+$/, "");
  return /^linkedin\.com\/in\/.+/.test(s) ? s : "";
};

export const skillKey = (name: string) =>
  name.trim().replace(/\s+/g, " ").toLowerCase();

export function profileHref(key: string) {
  return /^linkedin\.com\/in\/[a-z0-9%._-]+$/i.test(key)
    ? "https://www." + key
    : null;
}

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
].map((month) => month.toLowerCase());

function monthNumber(value: string) {
  const name = value.toLowerCase();
  return (
    months.findIndex((month) => name === month || name === month.slice(0, 3)) +
    1
  );
}

/** Calendar dates and clocks without an offset use the written day. Explicit offsets use UTC. */
export function archiveDate(
  raw: string,
): { date: string; time?: number } | null {
  const text = raw.trim();
  let year: number, month: number, day: number, clock: string;
  let match: RegExpExecArray | null;

  if (
    (match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T]+(.+))?$/i.exec(text))
  ) {
    year = Number(match[1]);
    month = Number(match[2]);
    day = Number(match[3]);
    clock = match[4] ?? "";
  } else if (
    (match = /^(\d{1,2})[ -]([a-z]+)[ ,-]+(\d{4})(?:[ ,]+(.+))?$/i.exec(text))
  ) {
    day = Number(match[1]);
    month = monthNumber(match[2]);
    year = Number(match[3]);
    clock = match[4] ?? "";
  } else if (
    (match = /^[a-z]{3} ([a-z]+) (\d{1,2}) (.+) (\d{4})$/i.exec(text))
  ) {
    month = monthNumber(match[1]);
    day = Number(match[2]);
    clock = match[3];
    year = Number(match[4]);
  } else if (
    (match = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?:[ ,]+(.+))?$/.exec(text))
  ) {
    month = Number(match[1]);
    day = Number(match[2]);
    year = Number(match[3]) + (match[3].length === 2 ? 2000 : 0);
    clock = match[4] ?? "";
  } else return null;

  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = [
    String(year).padStart(4, "0"),
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");
  const midnight = Date.parse(date + "T00:00:00Z");
  if (
    !Number.isFinite(midnight) ||
    new Date(midnight).toISOString().slice(0, 10) !== date
  )
    return null;
  if (!clock) return { date };

  const time =
    /^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(?:\s*(AM|PM))?(?:\s*(Z|UTC|GMT|(?:GMT)?[+-]\d{2}:?\d{2}))?$/i.exec(
      clock,
    );
  if (!time) return null;
  const [, hours, minutes, seconds = "0", fraction = "", meridiem, zone] = time;
  let hour = Number(hours);
  if (Number(minutes) > 59 || Number(seconds) > 59) return null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (meridiem.toUpperCase() === "PM" ? 12 : 0);
  } else if (hour > 23) return null;

  const offset = /([+-])(\d{2}):?(\d{2})$/.exec(zone ?? "");
  let offsetMinutes = 0;
  if (offset) {
    const hours = Number(offset[2]),
      minutes = Number(offset[3]);
    if (hours > 23 || minutes > 59) return null;
    offsetMinutes = (hours * 60 + minutes) * (offset[1] === "-" ? -1 : 1);
  }
  const timestamp =
    midnight +
    ((hour * 60 + Number(minutes) - offsetMinutes) * 60 + Number(seconds)) *
      1000 +
    Number(fraction.padEnd(3, "0").slice(0, 3));
  const utcDay = new Date(timestamp).toISOString().slice(0, 10);
  if (zone && !/^\d{4}-\d{2}-\d{2}$/.test(utcDay)) return null;
  return { date: zone ? utcDay : date, time: timestamp };
}

export function toIso(raw: string): string | null {
  return archiveDate(raw)?.date ?? null;
}

export function mediaUploadDate(raw: string) {
  const sentence =
    /^You uploaded (?:an? )?([a-z][a-z -]*?) on ([a-z]+) (\d{1,2}), (\d{4}) at ([^()]+?)(?:\s+\(([^()]+)\))?$/i.exec(
      raw,
    );
  if (!sentence) return { type: "", rawDate: raw, parsed: archiveDate(raw) };

  const [, type, month, day, year, clock, zone] = sentence;
  const rawDate = `${month} ${day}, ${year} at ${clock}${zone ? ` (${zone})` : ""}`;
  return {
    type: type[0].toUpperCase() + type.slice(1).toLowerCase(),
    rawDate,
    parsed: archiveDate(`${day} ${month} ${year} ${clock} ${zone ?? ""}`),
  };
}

export function eventStart(raw: string) {
  const start = raw.split(/\s+[-–—]\s+/, 1)[0].trim();
  const written =
    /^([a-z]+)\s+(\d{1,2}),\s+(\d{4})(?:[ ,]+(.+))?$/i.exec(start);
  if (!written) return archiveDate(start);
  const [, month, day, year, clock] = written;
  return archiveDate(`${day} ${month} ${year}${clock ? ` ${clock}` : ""}`);
}

/** Career dates can be recorded as a year or a month without a day. */
export function careerDate(raw: string): string | null {
  const value = raw.trim();
  const day = toIso(value);
  if (day) return day;
  if (/^\d{4}$/.test(value)) return Number(value) > 0 ? value : null;

  const numeric = /^(\d{4})[-/](\d{1,2})$/.exec(value);
  const named = /^([a-z]+)\.?,?\s+(\d{4})$/i.exec(value);
  const year = numeric?.[1] ?? named?.[2];
  const month = numeric
    ? Number(numeric[2])
    : named
      ? monthNumber(named[1])
      : 0;
  if (!year || Number(year) === 0 || month < 1 || month > 12) return null;
  return `${year}-${String(month).padStart(2, "0")}`;
}
