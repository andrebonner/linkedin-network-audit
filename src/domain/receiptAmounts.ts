export function receiptAmount(value: string) {
  return /^[+-]?\d+(?:\.\d+)?$/.test(value) ? value : null;
}

export function sumReceiptAmounts(amounts: string[]) {
  const parts = amounts.map((amount) => amount.split("."));
  const precision = parts.reduce(
    (max, [, fraction]) => Math.max(max, fraction?.length ?? 0),
    0,
  );
  const total = parts.reduce(
    (sum, [whole, fraction = ""]) =>
      sum + BigInt(whole + fraction.padEnd(precision, "0")),
    0n,
  );
  if (!precision) return total.toString();

  const digits = (total < 0n ? -total : total)
    .toString()
    .padStart(precision + 1, "0");
  return `${total < 0n ? "-" : ""}${digits.slice(0, -precision)}.${digits.slice(-precision)}`;
}
