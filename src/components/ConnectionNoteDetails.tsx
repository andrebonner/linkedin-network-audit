import { archiveDate } from "../domain/normalize";
import type { ConnectionNote } from "../domain/types";

export default function ConnectionNoteDetails({
  note,
}: {
  note: ConnectionNote;
}) {
  const dates = [
    ["Created", note.createdAt],
    ["Edited", note.editedAt],
  ] as const;

  return (
    <details className="note-details">
      <summary>Read note</summary>
      <p className="record-body">{note.text}</p>
      {(note.createdAt || note.editedAt) && (
        <dl className="connection-fields">
          {dates
            .filter(([, value]) => value)
            .map(([label, value]) => {
              const date = archiveDate(value)?.date;
              return (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{date ? <time dateTime={date}>{value}</time> : value}</dd>
                </div>
              );
            })}
        </dl>
      )}
      <p className="audit-role">
        {note.src}, line {note.row}
      </p>
    </details>
  );
}
