import type { PrivateIdentityAsset } from "../domain/types";

const numbers = new Intl.NumberFormat();

export default function PrivateIdentityAssets({
  records,
}: {
  records: PrivateIdentityAsset[];
}) {
  return (
    <ul className="dash-records" aria-label="Private identity assets">
      {records.map(({ src, row, format, extractedWordCount }) => (
        <li key={JSON.stringify([src, row])}>
          <h3>{format ? `${format} document` : "Document"}</h3>
          <dl className="connection-fields">
            <div>
              <dt>Extracted text</dt>
              <dd>
                {extractedWordCount === null
                  ? "None in export"
                  : `${numbers.format(extractedWordCount)} approximate ${extractedWordCount === 1 ? "word" : "words"}`}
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
