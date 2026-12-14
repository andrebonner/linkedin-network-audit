import type { Snapshot } from "../domain/types";

export default function CareerProfile({ snapshot }: { snapshot: Snapshot }) {
  const { profile = [], profileSummaries = [] } = snapshot;
  if (!profile.length && !profileSummaries.length) {
    const status = snapshot.report.find(
      ({ dataset }) => dataset === "Profile",
    )?.status;
    const message = !snapshot.profile
      ? "Reimport your LinkedIn ZIP to include profile details."
      : status === "missing"
        ? "The ZIP did not include Profile.csv."
        : status === "unreadable"
          ? "Profile.csv could not be read."
          : status === "empty"
            ? "Profile.csv contained headers only."
            : "No usable profile details in this snapshot.";
    return <p className="dash-notice">{message}</p>;
  }

  const extraSummaries = profileSummaries.filter(
    ({ text }) => !profile.some(({ summary }) => summary === text),
  );
  const details = profile.length ? (
    <ul className="dash-records career-profiles" aria-label="Profile records">
      {profile.map((entry) => (
        <li key={entry.row}>
          <h3>{entry.name || "Profile details"}</h3>
          {entry.headline && <p className="dash-subtitle">{entry.headline}</p>}
          {(entry.industry || entry.location) && (
            <dl className="connection-fields">
              {entry.industry && (
                <div><dt>Industry</dt><dd>{entry.industry}</dd></div>
              )}
              {entry.location && (
                <div><dt>Location</dt><dd>{entry.location}</dd></div>
              )}
            </dl>
          )}
          {entry.summary && (
            <div className="profile-field">
              <h4>About</h4>
              <p className="record-body">{entry.summary}</p>
              {profileSummaries
                .filter(({ text }) => text === entry.summary)
                .map(({ src, row }) => (
                  <p className="audit-role" key={row}>
                    {src}, line {row}
                  </p>
                ))}
            </div>
          )}
          {entry.websites.length > 0 && (
            <div className="profile-field">
              <h4>Websites</h4>
              <ul className="profile-websites">
                {entry.websites.map((url) => (
                  <li key={url}>
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      {url}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="audit-role">{entry.src}, line {entry.row}</p>
        </li>
      ))}
    </ul>
  ) : null;

  return (
    <>
      {details}
      {extraSummaries.length > 0 && (
        <section
          className="profile-field"
          aria-labelledby="profile-summary-title"
        >
          <h3 id="profile-summary-title">Profile summary</h3>
          <ul className="dash-records">
            {extraSummaries.map(({ text, src, row }) => (
              <li key={row}>
                <p className="record-body">{text}</p>
                <p className="audit-role">
                  {src}, line {row}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
