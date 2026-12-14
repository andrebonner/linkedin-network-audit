import { sumReceiptAmounts } from "../domain/receiptAmounts";
import type { ArchiveReceipt } from "../domain/types";

const numbers = new Intl.NumberFormat();

export default function ReceiptTotals({ receipts }: { receipts: ArchiveReceipt[] }) {
  if (!receipts.length) return null;

  const totals = new Map<string, string[]>();
  let incomplete = 0;
  for (const { currency, total } of receipts) {
    if (!currency || total === null) {
      incomplete++;
      continue;
    }
    const amounts = totals.get(currency) ?? [];
    amounts.push(total);
    totals.set(currency, amounts);
  }

  return (
    <section aria-labelledby="receipt-totals-title">
      <h3 id="receipt-totals-title">Totals for matching receipts</h3>
      {totals.size > 0 && (
        <dl className="import-summary" aria-label="Totals by currency">
          {[...totals]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([currency, amounts]) => (
              <div key={currency}>
                <dt>{currency}</dt>
                <dd>{sumReceiptAmounts(amounts)}</dd>
              </div>
            ))}
        </dl>
      )}
      {incomplete > 0 && (
        <p className="dash-subtitle">
          {numbers.format(incomplete)}{" "}
          {incomplete === 1 ? "receipt lacks" : "receipts lack"} a usable total
          or currency.
        </p>
      )}
    </section>
  );
}
