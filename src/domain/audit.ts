import type { Evidence, EvidenceKind, Person, Snapshot } from "./types";

export type Bucket = "never" | "endorsement" | "stale" | "recent" | "unlinked";
export const BUCKETS: { k: Bucket; label: string; description: string }[] = [
  {
    k: "never",
    label: "Never engaged",
    description:
      "No matched messages, invitations, or endorsements, and no recent connection date.",
  },
  {
    k: "endorsement",
    label: "Endorsement only",
    description: "Older endorsements and no matched messages or invitations.",
  },
  {
    k: "stale",
    label: "Stale",
    description:
      "Matched messages or invitations, with latest evidence before the cutoff.",
  },
  {
    k: "recent",
    label: "Recently active",
    description:
      "A connection date or matched activity on or after the cutoff.",
  },
  {
    k: "unlinked",
    label: "Unlinked",
    description: "No usable LinkedIn profile URL to match activity.",
  },
];
export const evidenceLabels: Record<EvidenceKind, string> = {
  connected: "Connection",
  message: "Message",
  invite: "Invitation",
  endorsement: "Endorsement",
};

export interface AuditRow {
  person: Person;
  last: string;
  counts: Record<EvidenceKind, number>;
  evidence: Evidence[];
  bucket: Bucket;
}

export function auditCutoff(importedAt: string, years: number) {
  const cutoff = new Date(importedAt);
  const month = cutoff.getUTCMonth();
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - years);
  if (cutoff.getUTCMonth() !== month) cutoff.setUTCDate(0);
  return cutoff.toISOString().slice(0, 10);
}

export function audit(snapshot: Snapshot, years = 3): AuditRow[] {
  const cutoff = auditCutoff(snapshot.importedAt, years);
  const byPerson = new Map<string, Evidence[]>();
  for (const item of snapshot.evidence) {
    const items = byPerson.get(item.key) ?? [];
    items.push(item);
    byPerson.set(item.key, items);
  }
  return snapshot.people.map((person) => {
    const evidence = byPerson.get(person.key) ?? [];
    const counts = { connected: 0, message: 0, invite: 0, endorsement: 0 };
    let last = person.connectedOn ?? "";
    for (const item of evidence) {
      counts[item.kind]++;
      if (item.date > last) last = item.date;
    }
    let bucket: Bucket;
    if (person.key.startsWith("unlinked:")) bucket = "unlinked";
    else if (last >= cutoff) bucket = "recent";
    else if (counts.message || counts.invite) bucket = "stale";
    else if (counts.endorsement) bucket = "endorsement";
    else bucket = "never";
    return { person, last, counts, evidence, bucket };
  });
}
