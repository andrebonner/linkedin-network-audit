import type { EmailAddressRecord } from "../domain/types";

export default function EmailAddresses({
  records,
}: {
  records: EmailAddressRecord[];
}) {
  return (
    <ul className="dash-records" aria-label="Email addresses">
      {records.map(({ src, row, date, rawDate, maskedAddress, primary, confirmed }) => (
        <li key={JSON.stringify([src, row])}>
          <h3>{maskedAddress}</h3>
          <dl className="connection-fields">
            {([["Primary", primary], ["Confirmed", confirmed]] as const).map(([label, flag]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{flag === null ? "Not listed" : flag ? "Yes" : "No"}</dd>
              </div>
            ))}
            <div>
              <dt>Updated on</dt>
              <dd>
                {date ? (
                  <time dateTime={date}>{rawDate}</time>
                ) : (
                  rawDate || "Not listed"
                )}
              </dd>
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
