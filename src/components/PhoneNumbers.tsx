import type {
  PhoneNumberRecord,
  WhatsAppPhoneNumberRecord,
} from "../domain/types";

export default function PhoneNumbers({
  records,
  label = "Phone numbers",
}: {
  records: (PhoneNumberRecord | WhatsAppPhoneNumberRecord)[];
  label?: string;
}) {
  return (
    <ul className="dash-records" aria-label={label}>
      {records.map((record) => {
        const { src, row, maskedNumber, hasExtension } = record;
        const details = "type" in record ? (
          <div>
            <dt>Type</dt>
            <dd>{record.type || "Not listed"}</dd>
          </div>
        ) : (
          <div>
            <dt>Listed as a WhatsApp number</dt>
            <dd>
              {record.isWhatsAppNumber === null
                ? "Not listed"
                : record.isWhatsAppNumber ? "Yes" : "No"}
            </dd>
          </div>
        );
        return (
          <li key={JSON.stringify([src, row])}>
            <h3>{maskedNumber}</h3>
            <dl className="connection-fields">
              {details}
              <div>
                <dt>Extension</dt>
                <dd>{hasExtension ? "On file" : "Not listed"}</dd>
              </div>
            </dl>
            <p className="audit-role">
              {src}, line {row}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
