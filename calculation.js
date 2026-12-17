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
