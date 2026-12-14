import { useState } from "react";
import { skillKey } from "../domain/normalize";
import type { Snapshot, SourceRow } from "../domain/types";

const sections = ["Skills", "Learning", "Certifications"] as const;
const numbers = new Intl.NumberFormat();
const dates = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeZone: "UTC",
});

function RecordDate({ date }: { date: string | null }) {
  return date ? (
    <time dateTime={date}>{dates.format(new Date(date))}</time>
  ) : (
    "—"
  );
}

function SourceLine({ src, row }: SourceRow) {
  return (
    <span className="audit-role">
      {src}, line {row}
    </span>
  );
}

export default function SkillsLearning({ snapshot }: { snapshot: Snapshot }) {
  const data = snapshot.skillsAndLearning;
  const [section, setSection] = useState<(typeof sections)[number]>(() => {
    if (data?.skills.length || data?.receivedBySkill.length) return "Skills";
    if (data?.learning.length) return "Learning";
    return data?.certifications.length ? "Certifications" : "Skills";
  });
  const [skillSearch, setSkillSearch] = useState("");
  if (!data) {
    return (
      <section
        className="dash-panel audit-panel"
        aria-labelledby="skills-learning-title"
      >
        <h2 id="skills-learning-title">Skills &amp; Learning</h2>
        <p className="dash-notice">
          Reimport your LinkedIn ZIP to include skills, learning history, and
          certifications in this snapshot.
        </p>
      </section>
    );
  }

  const sourceStatus = snapshot.report.find(
    ({ dataset }) => dataset === section,
  )?.status;
  const profileStatus = snapshot.report.find(
    ({ dataset }) => dataset === "Skills",
  )?.status;
  const profileAvailable = profileStatus === "ok" || profileStatus === "empty";
  const receivedStatus = snapshot.report.find(
    ({ dataset }) => dataset === "Endorsements received",
  )?.status;
  const endorsementsAvailable =
    receivedStatus === "empty" || data.receivedBySkill.length > 0;
  const profile = new Map<string, (typeof data.skills)[number]>();
  for (const skill of data.skills) {
    const key = skillKey(skill.name);
    if (!profile.has(key)) profile.set(key, skill);
  }
  const received = new Map(
    data.receivedBySkill.map((skill) => [skillKey(skill.name), skill]),
  );
  const endorsedProfileSkills = [...profile.keys()].filter((key) =>
    received.has(key),
  ).length;
  const filteredSkills = [...new Set([...profile.keys(), ...received.keys()])]
    .filter((key) => key.includes(skillKey(skillSearch)))
    .map((key) => ({
      key,
      skill: profile.get(key),
      endorsements: received.get(key),
    }))
    .sort(
      (left, right) =>
        (right.endorsements?.count ?? 0) - (left.endorsements?.count ?? 0) ||
        left.key.localeCompare(right.key),
    );
  const learning = [...data.learning].sort(
    (left, right) =>
      (right.lastWatched ?? "").localeCompare(left.lastWatched ?? "") ||
      left.title.localeCompare(right.title),
  );

  return (
    <section
      className="dash-panel audit-panel"
      aria-labelledby="skills-learning-title"
    >
      <div className="audit-heading">
        <h2 id="skills-learning-title">Skills &amp; Learning</h2>
        <p className="dash-subtitle">
          Compare your profile skills with received endorsements, then browse
          your learning history and certifications.
        </p>
      </div>
      <dl className="import-summary skills-summary">
        <div>
          <dt>Profile skills</dt>
          <dd>{profileAvailable ? numbers.format(profile.size) : "—"}</dd>
        </div>
        <div>
          <dt>Profile skills endorsed</dt>
          <dd>
            {endorsementsAvailable && profile.size
              ? `${numbers.format(endorsedProfileSkills)} of ${numbers.format(profile.size)}`
              : "—"}
          </dd>
        </div>
        <div>
          <dt>Learning items</dt>
          <dd>{numbers.format(data.learning.length)}</dd>
        </div>
        <div>
          <dt>Certifications</dt>
          <dd>{numbers.format(data.certifications.length)}</dd>
        </div>
      </dl>
      <nav className="dataset-nav" aria-label="Skills and learning datasets">
        {sections.map((name) => (
          <button
            key={name}
            aria-pressed={name === section}
            onClick={() => setSection(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      {(sourceStatus === "missing" || sourceStatus === "unreadable") && (
        <p className="import-warning">
          {section}.csv is {sourceStatus} in this archive.
        </p>
      )}
      {section === "Skills" && (
        <>
          <p className="dash-subtitle">
            {endorsementsAvailable
              ? "Counts use received endorsement records with a skill name, date, and profile URL."
              : "Received endorsement counts are unavailable in this snapshot."}
          </p>
          <div className="dash-filters skills-filters">
            <label>
              Search skills
              <input
                type="search"
                value={skillSearch}
                onChange={(event) => setSkillSearch(event.target.value)}
              />
            </label>
          </div>
          {filteredSkills.length ? (
            <div className="import-table skills-table">
              <table aria-label="Skills and received endorsement counts">
                <thead>
                  <tr>
                    <th scope="col">Skill</th>
                    <th scope="col">On profile</th>
                    <th scope="col">Received endorsements</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSkills.map(({ key, skill, endorsements }) => (
                    <tr key={key}>
                      <th scope="row">
                        {skill?.name ?? endorsements?.name}
                        {skill && (
                          <SourceLine src={skill.src} row={skill.row} />
                        )}
                      </th>
                      <td>{skill ? "Yes" : profileAvailable ? "No" : "—"}</td>
                      <td>
                        {endorsementsAvailable
                          ? numbers.format(endorsements?.count ?? 0)
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="dash-empty">
              {skillSearch.trim()
                ? "No matching skills."
                : "No skills in this snapshot."}
            </p>
          )}
        </>
      )}
      {section === "Learning" &&
        (learning.length ? (
          <>
            <p className="dash-subtitle">
              {numbers.format(
                learning.filter(({ lastWatched }) => lastWatched).length,
              )}{" "}
              with a watch date ·{" "}
              {numbers.format(
                learning.filter(({ completed }) => completed).length,
              )}{" "}
              with a completion date ·{" "}
              {numbers.format(learning.filter(({ saved }) => saved).length)}{" "}
              saved
            </p>
            <div
              className="import-table skills-table"
              tabIndex={0}
              role="region"
              aria-label="Learning history"
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">Title</th>
                    <th scope="col">Last watched</th>
                    <th scope="col">Completed</th>
                    <th scope="col">Saved</th>
                  </tr>
                </thead>
                <tbody>
                  {learning.map((item) => (
                    <tr key={item.row}>
                      <th scope="row">
                        {item.title}
                        {item.type && (
                          <span className="audit-role">{item.type}</span>
                        )}
                        <SourceLine src={item.src} row={item.row} />
                      </th>
                      <td>
                        <RecordDate date={item.lastWatched} />
                      </td>
                      <td>
                        <RecordDate date={item.completed} />
                      </td>
                      <td>{item.saved ? "Yes" : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="dash-empty">No learning history in this snapshot.</p>
        ))}
      {section === "Certifications" &&
        (data.certifications.length ? (
          <div
            className="import-table skills-table"
            tabIndex={0}
            role="region"
            aria-label="Certifications"
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">Certification</th>
                  <th scope="col">Issuer</th>
                  <th scope="col">Started on</th>
                  <th scope="col">Finished on</th>
                </tr>
              </thead>
              <tbody>
                {data.certifications.map((item) => (
                  <tr key={item.row}>
                    <th scope="row">
                      {item.name}
                      <SourceLine src={item.src} row={item.row} />
                    </th>
                    <td>{item.authority || "—"}</td>
                    <td>
                      <RecordDate date={item.startedOn} />
                    </td>
                    <td>
                      <RecordDate date={item.finishedOn} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="dash-empty">No certifications in this snapshot.</p>
        ))}
    </section>
  );
}
