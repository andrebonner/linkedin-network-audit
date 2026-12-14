import type { SavedJobAlert, SourceRow } from "../domain/types";

// This export writes maps as {key=value} and collections as [item, item].
function readFields(text: string): Map<string, string> | null {
  if (!text.startsWith("{") || !text.endsWith("}")) return null;
  const end = text.length - 1;
  const fields = new Map<string, string>();
  const assignment = /\s*([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\s*=\s*/y;
  const nesting: string[] = [];
  let start = 1;
  let quoted = false;

  function addField(stop: number) {
    assignment.lastIndex = start;
    const match = assignment.exec(text);
    if (!match || assignment.lastIndex > stop) return false;
    fields.set(match[1], text.slice(assignment.lastIndex, stop).trim());
    return true;
  }

  for (let index = start; index < end; index++) {
    const char = text[index];
    if (quoted && char === "\\") {
      index++;
      continue;
    }
    if (char === '"') quoted = !quoted;
    if (quoted) continue;
    if (char === "{" || char === "[") nesting.push(char);
    if (char === "}" || char === "]") {
      if (nesting.pop() !== (char === "}" ? "{" : "[")) return null;
    }
    if (char === "," && !nesting.length) {
      assignment.lastIndex = index + 1;
      // Commas can also occur inside the search keywords.
      if (assignment.test(text)) {
        if (!addField(index)) return null;
        start = index + 1;
      }
    }
  }
  if (quoted || nesting.length) return null;
  if (text.slice(start, end).trim() && !addField(end)) return null;
  return fields;
}

function readList(text: string | undefined) {
  if (!text?.startsWith("[") || !text.endsWith("]")) return [];
  return [
    ...new Set(
      text
        .slice(1, -1)
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  ];
}

function label(value: string) {
  if (value === "INAPP_NOTIFICATION") return "In-app notification";
  if (value === "EMAIL") return "Email";
  if (value === "SMS") return "SMS";
  return /^[A-Z][A-Z0-9_]*$/.test(value)
    ? value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, " ")
    : "";
}

const workplaceLabels = new Map([
  ["urn:li:workplaceType:1", "On-site"],
  ["urn:li:workplaceType:2", "Remote"],
  ["urn:li:workplaceType:3", "Hybrid"],
]);

function workplaceLabel(value: string) {
  const id = /^urn:li:workplaceType:(\d+)$/.exec(value)?.[1];
  return (
    workplaceLabels.get(value) ?? (id ? `Workplace type ${id}` : label(value))
  );
}

export function parseSavedJobAlert(
  parameters: string,
  context: string,
  source: SourceRow,
): SavedJobAlert | null {
  const settings = readFields(parameters);
  const query = readFields(context);
  const facets = readFields(query?.get("facets") ?? "");
  const selected = (name: string) =>
    readList(readFields(facets?.get(name) ?? "")?.get("selectedValues"));
  const keywords = query?.get("keywords") ?? "";
  const locations = query?.get("searchLocation") ?? "";
  const locationIds = [
    ...new Set(
      [...locations.matchAll(/\bgeo\s*=\s*urn:li:geo:(\d+)\b/g)].map(
        (match) => match[1],
      ),
    ),
  ];
  const workplaceTypes = selected("workplaceTypes")
    .map(workplaceLabel)
    .filter(Boolean);
  const employmentTypes = selected("employmentStatuses")
    .map(label)
    .filter(Boolean);
  const experienceLevels = selected("experienceLevels")
    .map(label)
    .filter(Boolean);
  const frequency = label(settings?.get("frequency") ?? "");
  const channels = readList(settings?.get("channels"))
    .map(label)
    .filter(Boolean);
  const expansion = settings?.get("smartExpansionEnabled");
  const smartExpansion =
    expansion === "true" ? true : expansion === "false" ? false : null;
  if (
    !keywords &&
    !frequency &&
    smartExpansion === null &&
    ![
      locationIds,
      workplaceTypes,
      employmentTypes,
      experienceLevels,
      channels,
    ].some((values) => values.length)
  )
    return null;
  return {
    ...source,
    keywords,
    locationIds,
    workplaceTypes,
    employmentTypes,
    experienceLevels,
    frequency,
    channels,
    smartExpansion,
  };
}
