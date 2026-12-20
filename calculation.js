export function remaining(date, now) {
  const seconds = Math.ceil((Date.parse(date) - now) / 1000);
  if (!Number.isFinite(seconds)) return "Por definir";
  if (seconds <= 0) return "Por iniciar";
  if (seconds < 60) return "< 1 min";
  const minutes = Math.floor(seconds / 60);
  return minutes < 60
    ? minutes + " min"
    : Math.floor(minutes / 60) +
        "h " +
        String(minutes % 60).padStart(2, "0") +
        "m";
}

export function readNumber(input, places = 2) {
  const text = input.trim().replace(",", ".");
  if (
    !/^(?:\d+\.?\d*|\.\d+)$/.test(text) ||
    (text.split(".")[1] || "").length > places
  )
    return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

export function calculate(inputStake, inputPrice) {
  const stake = readNumber(inputStake);
  const price = readNumber(inputPrice, 3);
  const priceOK = price > 1 && price <= 100000;
  const stakeOK = stake > 0 && stake <= 1e7;
  const cents = Math.round(stake * 100);
  const total =
    priceOK && stakeOK
      ? Math.round((cents * Math.round(price * 1000)) / 1000)
      : null;
  return {
    priceOK,
    stakeOK,
    implied: priceOK ? 100 / price : null,
    payout: total === null ? null : total / 100,
    profit: total === null ? null : (total - cents) / 100,
  };
}

export const theoreticalPrice = (prob) => Math.round(100000 / prob) / 1000;

// Multiply decimal prices as integers, rounding only the final return.
export function combined(stakeText, legs) {
  const stake = readNumber(stakeText);
  if (!legs.length || legs.some((price) => !calculate("1", price).priceOK))
    return {};
  let numerator = 1n,
    denominator = 1n;
  for (const price of legs) {
    numerator *= BigInt(Math.round(readNumber(price, 3) * 1000));
    denominator *= 1000n;
  }
  const price = Number((numerator * 1000000n) / denominator) / 1e6;
  if (!Number.isFinite(price) || price > 1e10) return { overflow: true };
  const result = { price, implied: 100 / price };
  if (!(stake > 0 && stake <= 1e7)) return result;
  const cents = BigInt(Math.round(stake * 100));
  const payout = (cents * numerator + denominator / 2n) / denominator;
  if (payout > BigInt(Number.MAX_SAFE_INTEGER)) return { overflow: true };
  return {
    ...result,
    payout: Number(payout) / 100,
    profit: Number(payout - cents) / 100,
  };
}
