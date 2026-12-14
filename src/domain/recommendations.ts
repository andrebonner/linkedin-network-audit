import { profileHref } from "./normalize";
import type { Person, Recommendation } from "./types";

export const recommendationKey = ({ src, row }: Recommendation) =>
  JSON.stringify([src, row]);

const nameKey = (name: string) =>
  name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

export function recommendationCandidates(
  recommendation: Recommendation,
  people: Person[],
) {
  const name = nameKey(recommendation.name);
  return name
    ? people.filter(
        (person) => nameKey(person.name) === name && profileHref(person.key),
      )
    : [];
}
