import type { RegistrationRecord } from "../domain/types";

export default function Registration({
  records,
}: {
  records: RegistrationRecord[];
}) {
  return (
    <ul className="dash-records" aria-label="Registration records">
      {records.map(({ src, row, date, rawDate, subscriptionTypes }) => (
        <li key={JSON.stringify([src, row])}>
          <dl className="connection-fields">
            <div>
              <dt>Registered at</dt>
              <dd>
                {date ? (
                  <time dateTime={date}>{rawDate}</time>
                ) : (
                  rawDate || "No date recorded"
                )}
              </dd>
            </div>
            <div>
              <dt>Subscription types</dt>
              <dd>{subscriptionTypes || "None listed"}</dd>
            </div>
          </dl>
          <p className="audit-role">
            {src}, line {row}
          </p>
        </li>
      ))}
    </ul>
  );
}
